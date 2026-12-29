"""Build macOS (Universal 2) or iOS (arm64 device) game extensions.
Use the host's Xcode SDK when available. A Linux builder can instead use
Zig's Darwin headers, LLVM and the pinned V8 and godot-cpp dependencies.
"""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from pathlib import Path
from subprocess import run, check_output
import json, os, platform, struct
from windows import sources
from setup import ndk_paths

def utility(x,llvm,name,variable):
    if os.environ.get(variable):
        return Path(os.environ[variable])
    tool=llvm/name
    return tool if tool.is_file() else ndk_paths(x)[1]/'bin'/name

def universal(destination, libraries):
    """Fat binaries use a big-endian header and 16 KiB aligned Mach-O slices."""
    offset=16384
    with destination.open('wb') as f:
        f.write(struct.pack('>II',0xcafebabe,len(libraries)))
        for idx,lib in enumerate(libraries):
            image=lib.read_bytes()
            magic,cpu,sub=struct.unpack_from('<III',image)
            assert magic==0xfeedfacf
            f.seek(8+idx*20)
            f.write(struct.pack('>IIIII',cpu,sub,offset,len(image),14))
            f.seek(offset)
            f.write(image)
            offset=(f.tell()+16383)&~16383

def framework_stub(work,name,install,symbols):
    # The Linux cross-linker only needs import names. No Apple code or
    # framework binaries are copied into the extension.
    out=work/(name+'.tbd')
    out.write_text('--- !tapi-tbd\ntbd-version: 4\ntargets: [ arm64-macos, x86_64-macos ]\n'
        f"install-name: '{install}'\nexports:\n"
        '  - targets: [ arm64-macos, x86_64-macos ]\n'
        f'    symbols: {json.dumps(sorted(symbols))}\n...\n')
    return out

def cross_link(x,llvm,work,arch,objects,lib,dst):
    nm=utility(x,llvm,'llvm-nm','UNDYING_NM')
    imports=set(check_output([nm,'-u','-j',*objects,lib],text=True).splitlines())
    cxx={s for s in imports if s.startswith(('__ZNSt3__1','__ZNKSt3__1','__ZNSt','__ZNKSt',
        '__ZSt','__ZTINSt','__ZTVNSt','__ZTTNSt','__ZTISt','__ZTVSt','__ZTTSt','__ZTv0_n24_NSt','__ZThn16_NSt','___cxa_demangle',
        '__ZTIN10__cxxabiv1','__ZTVN10__cxxabiv1','__Zdl','__Zda','__Znw','__Zna',
        '___cxa_guard','___cxa_throw','___cxa_begin_catch','___cxa_end_catch','___cxa_rethrow',
        '___cxa_allocate_exception','___cxa_free_exception','___cxa_bad','___cxa_pure','___dynamic_cast',
        '___gxx_personality','__ZSt','__ZNKSt','__ZNSo','__ZNSi','__ZNSa'))}
    cxx.update(s for s in imports if s in ('__ZTIPv','__ZTIPKc','__ZTIi','__ZTIb','__ZTId','__ZTIf'))
    cgl={s for s in imports if s.startswith('_CGL')}
    additions=[x/'zig/lib/libc/darwin/libSystem.tbd',
               framework_stub(work,'libc++','/usr/lib/libc++.1.dylib',cxx),
               framework_stub(work,'OpenGL','/System/Library/Frameworks/OpenGL.framework/Versions/A/OpenGL',cgl)]
    run([llvm/'ld64.lld','-dylib','-arch',arch,'-platform_version','macos','12.0','14.0',
         '-install_name','@rpath/libundying.macos.universal.dylib','-dead_strip',
         '-exported_symbol','_undying_library_init','-adhoc_codesign','-o',dst,*objects,lib,*additions],check=True)

def build_slice(n,x,jobs,only,target,arch):
    mobile=target=='ios'
    work=n/'build'/(target+'.'+arch)
    work.mkdir(parents=True,exist_ok=True)
    triple=arch+'-apple-'+('ios15.0' if mobile else 'macos12.0')
    apple=platform.system()=='Darwin'
    llvm=Path(os.environ.get('UNDYING_LLVM',x/'llvm/bin'))
    sdk='iphoneos' if mobile else 'macosx'
    v8=x/'v8'/(target+'.'+arch+'.release')/'libv8_monolith.a'
    cpp=sources(x)
    if not list((x/'cpp/gen/include').glob('**/image.hpp')) or len(cpp)<40:
        raise RuntimeError('Generate godot-cpp bindings with tools/build.py linux or tools/setup.py first')
    files=[*cpp,*sorted((x/'vg/source').glob('*.c')),n/'core/solver.cpp',*sorted((n/'host').glob('*.cpp'))]
    if mobile:
        files.append(n/'host/eagl.mm')
    flags=['--target='+triple,'-O2','-fPIC','-fvisibility=hidden','-fno-strict-aliasing','-ffp-contract=off',
           '-ffunction-sections','-fdata-sections','-fwrapv','-fno-math-errno','-DNDEBUG',
           '-DPLUTOVG_BUILD_STATIC','-DTHREADS_ENABLED','-DUNIX_ENABLED','-DTYPED_METHOD_BIND',
           '-DIOS_ENABLED' if mobile else '-DMACOS_ENABLED','-Wno-deprecated-declarations']
    cxxflags=['-std=c++17','-fvisibility-inlines-hidden','-fexceptions','-frtti']
    # GodotJS standalone V8 12.4 uses compressed pointers on macOS. The
    # non-JIT device build uses 64-bit pointers and 32-bit small integers.
    if not mobile:
        cxxflags.append('-DV8_COMPRESS_POINTERS')
    if apple:
        cc=['xcrun','--sdk',sdk,'clang']
        sysroot=check_output(['xcrun','--sdk',sdk,'--show-sdk-path'],text=True).strip()
        flags+=['-isysroot',sysroot]
    else:
        cc=[llvm/'clang']
        zig=x/'zig/lib'
        cxxflags+=['-isystem',zig/'libcxx/include','-isystem',zig/'libcxxabi/include',
            '-D_LIBCPP_HAS_NO_VENDOR_AVAILABILITY_ANNOTATIONS','-D_LIBCPP_PSTL_BACKEND_SERIAL',
            '-D_LIBCPP_ABI_VERSION=1','-D_LIBCPP_ABI_NAMESPACE=__1',
            '-D_LIBCPP_HARDENING_MODE=_LIBCPP_HARDENING_MODE_NONE']
        # Intrinsic numbers in arm_neon.h are tied to the exact Clang release.
        # Zig provides the Darwin sysroot, Clang provides the builtins.
        builtins=Path(check_output([*cc,'-print-resource-dir'],text=True).strip())/'include'
        if not (builtins/'arm_neon.h').is_file():
            raise RuntimeError(f'Install the resource headers for {cc[0]} at {builtins}')
        flags+=['-nostdinc','-isystem',builtins,'-isystem',zig/'libc/include/any-macos-any']
    flags+=['-I'+str(x/d) for d in ['cpp/include','cpp/gen/include','cpp/gdextension','v8/include','vg/include']]
    def compile(src):
        output=work/(src.stem+'-'+sha256(str(src.parent).encode()).hexdigest()[:8]+'.o')
        mark=output.with_suffix('.flags')
        deps=output.with_suffix('.d')
        cmd=cc+(cxxflags if src.suffix!='.c' else ['-std=c11'])+flags
        if src.suffix=='.mm':
            cmd+=['-fno-objc-arc']
        if src.stem=='solver':
            cmd+=['-O3']
        stamp=sha256(str(cmd).encode()).hexdigest()
        if output.exists() and mark.exists() and deps.exists() and mark.read_text()==stamp:
            inputs=deps.read_text().replace('\\\n','').split(': ',1)[-1].split()
            if all(Path(f).exists() and Path(f).stat().st_mtime<=output.stat().st_mtime for f in inputs):
                return output
        print('Compile',triple,src.name,flush=True)
        run(cmd+['-MMD','-MF',deps,'-c',src,'-o',output],check=True)
        mark.write_text(stamp)
        return output
    with ThreadPoolExecutor(max_workers=jobs) as pool:
        obj=list(pool.map(compile,files))
    if only:
        return
    if mobile:
        out=n/'bin/libundying.ios.arm64.a'
        if apple:
            run(['xcrun','--sdk',sdk,'libtool','-static','-o',out,*obj,v8],check=True)
        else:
            ar=utility(x,llvm,'llvm-ar','UNDYING_AR')
            # Keep archive members independent. The Xcode linker strips
            # unreferenced code, including most of the optional V8 internals.
            data=f'CREATE "{out}"\nADDLIB "{v8}"\n'+''.join(f'ADDMOD "{p}"\n' for p in obj)+'SAVE\nEND\n'
            run([ar,'-M'],input=data,text=True,check=True)
    else:
        out=work/'libundying.dylib'
        if apple:
            run([*cc,'--target='+triple,'-isysroot',sysroot,'-dynamiclib','-Wl,-dead_strip',
                 '-Wl,-install_name,@rpath/libundying.macos.universal.dylib',
                 '-Wl,-exported_symbol,_undying_library_init',*obj,v8,'-lc++','-framework','OpenGL','-o',out],check=True)
        else:
            cross_link(x,llvm,work,arch,obj,v8,out)
    print(out.name,out.stat().st_size,'bytes',flush=True)
    return out

def compile_apple(n,x,jobs,only,target,arch):
    (n/'bin').mkdir(parents=True,exist_ok=True)
    if target=='ios' and arch=='x86_64':
        raise ValueError('iOS device builds require arm64')
    arches=[arch] if arch else (['arm64'] if target=='ios' else ['arm64','x86_64'])
    libs=[build_slice(n,x,jobs,only,target,a) for a in arches]
    if not only and target=='macos':
        dst=n/'bin/libundying.macos.universal.dylib'
        universal(dst,libs)
        print(dst.name,dst.stat().st_size,'bytes')
