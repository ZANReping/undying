"""Release DLL, using clang-cl and the Windows SDK. No MinGW/MSVC ABI mixing."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from pathlib import Path
from subprocess import run
import os,shutil

def sources(x):
    return sorted([*x.glob('cpp/src/**/*.cpp'),*x.glob('cpp/gen/src/**/*.cpp')])

def compile_windows(n,x,jobs,only):
    arch='x86_64'
    out=n/'bin/undying.windows.x86_64.dll'
    work=n/'build/windows.x86_64'
    out.parent.mkdir(parents=True,exist_ok=True)
    work.mkdir(parents=True,exist_ok=True)
    msvc=x/'msvc'
    clang=Path(os.environ.get('UNDYING_LLVM',x/'llvm/bin'))
    cc=[clang/'clang','--driver-mode=cl','--target=x86_64-pc-windows-msvc']
    linked=clang/'lld-link'
    sys_dirs=[msvc/'crt/include',*[msvc/'sdk/include'/j for j in ('ucrt','um','shared','winrt','cppwinrt')]]
    lib_dirs=[msvc/'crt/lib'/arch,msvc/'sdk/lib/ucrt'/arch,msvc/'sdk/lib/um'/arch]
    for d in [*lib_dirs,*sys_dirs[:4]]:
        if not d.exists():
            raise FileNotFoundError(d)
    settings=['/nologo','/MT','/O2','/DNDEBUG','/D_WINDOWS','/DUNICODE','/D_UNICODE',
              '/DWIN32','/D_WIN64','/D_WINDOWS','/DWIN32_LEAN_AND_MEAN','/DNOMINMAX',
              '/D_CRT_SECURE_NO_WARNINGS','/D_SILENCE_ALL_CXX17_DEPRECATION_WARNINGS',
              '/DWINDOWS_ENABLED','/DTHREADS_ENABLED','/DTYPED_METHOD_BIND','/DPLUTOVG_BUILD_STATIC',
              '/utf-8','/Gy','/Gw','/Zc:__cplusplus','/bigobj','-fms-compatibility-version=19.44',
              '/clang:-Wno-microsoft-enum-value','/clang:-Wno-deprecated-declarations']
    for d in sys_dirs:
        if d.exists(): settings+=['/imsvc'+str(d)]
    for d in ['cpp/include','cpp/gen/include','cpp/gdextension','v8/include','vg/include']:
        settings+=['/I'+str(x/d)]
    flags=['/EHsc','/std:c++17','/GR','/DV8_COMPRESS_POINTERS','/fp:precise',
           '/clang:-ffp-contract=off','/clang:-fno-strict-aliasing','/clang:-fwrapv','/clang:-fno-math-errno']
    cpp=sources(x)
    if not list((x/'cpp/gen/include').glob('**/image.hpp')) or len(cpp)<40:
        raise RuntimeError('Generate godot-cpp bindings via build.py linux first')
    files=[*sorted((n/'host').glob('*.cpp')),n/'core/solver.cpp',*cpp,*sorted((x/'vg/source').glob('*.c'))]
    def compile(src):
        output=work/(src.stem+'-'+sha256(str(src.parent).encode()).hexdigest()[:8]+'.obj')
        mark=output.with_suffix('.flags')
        cmd=cc+settings+(flags if src.suffix=='.cpp' else ['/std:c11'])
        stamp=sha256(str(cmd).encode()).hexdigest()
        deps=[src]
        if src.parent in (n/'host',n/'core'):
            deps.extend(p for p in src.parent.iterdir() if p.suffix in ['.inc','.hpp','.h'])
        if output.exists() and mark.exists() and mark.read_text()==stamp and all(p.stat().st_mtime<=output.stat().st_mtime for p in deps):
            return output
        print('Compile',src.name,flush=True)
        run(cmd+['/c','/Fo'+str(output),'--',str(src)],check=True)
        mark.write_text(stamp)
        return output
    with ThreadPoolExecutor(max_workers=jobs) as pool:
        obj=list(pool.map(compile,files))
    if only:return
    print('Link',out,flush=True)
    libs=['kernel32','user32','advapi32','shell32','ole32','oleaut32','uuid','version','shlwapi',
          'gdi32','opengl32','dbghelp','winmm','ws2_32','bcrypt','ntdll','psapi','secur32','iphlpapi','userenv']
    run([linked,'/DLL','/MACHINE:X64','/release','/Brepro','/NOLOGO','/NXCOMPAT','/DYNAMICBASE',
        '/OPT:REF','/OPT:ICF','/INCREMENTAL:NO','/OUT:'+str(out),'/IMPLIB:'+str(work/'undying.lib'),
        *['/LIBPATH:'+str(d) for d in lib_dirs],*obj,x/'v8/windows_x86_64_release/v8_monolith.lib',
        *[name+'.lib' for name in libs]],check=True)
    print(out.name,out.stat().st_size,'bytes')

