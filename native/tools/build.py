"""Build the game library and pack its read-only data. No node, npm or browser.
See native/README.md for the pinned SDK layout and export steps.
"""
from pathlib import Path
import argparse, concurrent.futures as futures, hashlib, json, os, runpy, shutil, subprocess, sys

N = Path(__file__).resolve().parents[1]
P = N.parent
X = Path(os.environ.get('UNDYING_SDK', str(N/'build/sdk'))).resolve()
def run(*args,**kwargs):
    subprocess.run(list(map(str,args)),check=True,**kwargs)
def put(path,data):
    if isinstance(data,str):
        data=data.encode('utf-8')
    if path.exists() and path.read_bytes()==data:
        return
    path.parent.mkdir(exist_ok=True,parents=True)
    path.write_bytes(data)

def pack():
    data=N/'runtime'
    paths=[N/'licenses/NOTICE.txt',P/'ACTION-SOUNDS.txt',P/'HUMANOIT-NOTICE.txt',P/'THREE-LICENSE.txt',
           *sorted((N/'licenses').glob('*.txt'))]
    notices={p.stem:p.read_text(encoding='utf-8') for p in paths}
    put(data/'notices.bin',json.dumps(notices,ensure_ascii=False))
    for fname in ('core','gameplay'):
        result=runpy.run_path(str(N/fname/'bundle.py'))['build'](P)
        put(data/(fname+'.js.bin'),result)
    put(data/'three.js.bin',(P/'three.min.js').read_bytes())
    put(data/'calls.js.bin',(N/'host/gl_constants.js').read_text(encoding='utf-8')+'\nglobalThis.__names=GLSimple\n')
    for name in ('canvas.js','gl.js','bootstrap.js'):
        put(data/(name+'.bin'),(N/'host'/name).read_bytes())
    for name in ('mesh.bin','motion.bin','skin.png','face.png','color.jpg','normal.jpg'):
        key=Path('assets/scan')/name
        put(data/(str(key)+'.bin'),(P/key).read_bytes())
    runpy.run_path(str(N/'tools/font.py'))['build'](X,data/'font.ttf.bin')
    # Decode the licensed effects atlas once, outside of the game. Kept
    # in PCM for precise independent loop regions and tiny mobile mixer work.
    audio=P/'assets/action-r30.mp3'
    pcm=data/'action.pcm.bin'
    if not pcm.exists() or audio.stat().st_mtime>pcm.stat().st_mtime:
        run('ffmpeg','-v','error','-y','-i',audio,'-ar','44100','-ac','1','-f','s16le',pcm)
    print('Runtime size',sum(p.stat().st_size for p in data.rglob('*.bin')),'bytes')

def generate():
    out=N/'core/generated.inc'
    if not out.is_file() or any(p.stat().st_mtime>out.stat().st_mtime for p in
       [*P.glob('tools/mesh*.c'),*N.glob('core/*.py')]):
        run(sys.executable,N/'core/generate.py',cwd=P)

def prepare(sdk,platform,arch,jobs):
    folder='macos' if platform=='macos' else platform
    cppname='libgodot-cpp.'+folder+'.template_release.'+arch+'.a'
    lib=sdk/'cpp/bin'/cppname
    if lib.is_file() and lib.stat().st_mtime>(N/'host/profile.json').stat().st_mtime:
        return lib
    env=dict(os.environ)
    if platform=='android':
        from setup import ndk_paths
        env['ANDROID_HOME']=''
        env.pop('ANDROID_SDK_ROOT',None)
        env['ANDROID_NDK_ROOT']=str(ndk_paths(sdk)[0])
    run(sys.executable,'-m','SCons','api_version=4.7','target=template_release',
        'platform='+platform,'arch='+arch,'build_profile='+str(N/'host/profile.json'),
        'disable_exceptions=false','-j'+str(jobs),cwd=sdk/'cpp',env=env)
    if not lib.is_file():
        raise FileNotFoundError(lib)
    return lib

def compile_gnu(platform,arch,jobs,objects_only=False):
    compiler='g++'
    cc='gcc'
    bindings=X
    common=['-fPIC','-fvisibility=hidden','-ffunction-sections','-fdata-sections','-DPLUTOVG_BUILD_STATIC','-DTHREADS_ENABLED','-DNDEBUG']
    cxx=['-std=c++17','-DV8_COMPRESS_POINTERS','-fno-rtti','-fno-strict-aliasing','-fwrapv','-fexceptions','-ffp-contract=off','-fno-math-errno','-fvisibility-inlines-hidden']
    link=['-shared','-Wl,--gc-sections','-Wl,--exclude-libs,ALL','-Wl,-Bsymbolic','-Wl,-z,defs','-Wl,-z,relro,-z,now','-Wl,-s','-Wl,-z,noexecstack']
    libs=[]
    target=f'{platform}.{arch}'
    if platform=='android':
        # Both Android device and emulator monoliths in V8 pack 1.1 use
        # native-width pointers. Defining pointer compression here crashes
        # V8::Initialize before the first game script runs.
        cxx.remove('-DV8_COMPRESS_POINTERS')
        from setup import ndk_paths
        tools=ndk_paths(X)[1]/'bin'
        compiler=tools/'clang++'
        cc=tools/'clang'
        triple='--target='+('aarch64' if arch=='arm64' else arch)+'-linux-android24'
        common += ['-DANDROID_ENABLED','-DUNIX_ENABLED',triple]
        link += [triple,'-static-libstdc++','-Wl,-z,max-page-size=16384']
        libs+=['-llog','-landroid','-lm','-ldl']
    elif platform=='linux':
        from linux_toolchain import select
        bindings=select(X)
        # Include the tool path in each cached object's compile signature.
        compiler=shutil.which('g++') or compiler
        cc=shutil.which('gcc') or cc
        # Paths in Godot diagnostic strings should identify the source, not
        # the build machine or the SDK installation directory.
        cxx += [f'-ffile-prefix-map={bindings}/cpp=godot-cpp',f'-ffile-prefix-map={N}=native']
        common+=['-DLINUX_ENABLED','-DUNIX_ENABLED']
        libs+=['-ldl','-pthread','-lm']
        if arch=='x86_64':
            link+=['-Wl,--wrap=fmod,--wrap=fmodf']
    else:
        raise ValueError(platform)
    v8lib=X/'v8'/(target+'.release')/'libv8_monolith.a'
    out=N/'bin'/('libundying.'+target+'.so')
    work=N/'build'/target
    work.mkdir(parents=True,exist_ok=True)
    out.parent.mkdir(exist_ok=True)
    gdcpp=prepare(bindings,platform,arch,jobs)
    flags=common+['-I'+str(p) for p in [X/'v8/include',bindings/'cpp/include',
                 bindings/'cpp/gen/include',bindings/'cpp/gdextension',X/'vg/include']]
    sources=[*sorted((N/'host').glob('*.cpp')),N/'core/solver.cpp',*sorted((X/'vg/source').glob('*.c'))]
    if platform=='linux' and arch=='x86_64':
        sources.append(N/'platform/linux_math.c')
    def compile_one(src):
        o=work/(src.stem+'.o')
        deps=work/(src.stem+'.d')
        stamp=work/(src.stem+'.flags')
        cmd=([compiler,*cxx,'-O3' if src.stem=='solver' else '-O2'] if src.suffix=='.cpp' else [cc,'-std=c11','-O2'])
        if src.stem in ('runtime','graphics','canvas'): cmd+=['-frtti']
        cmd+=[*flags,'-MMD','-MF',deps,'-c',src,'-o',o]
        signature=hashlib.sha256(str(cmd).encode()).hexdigest()
        if o.exists() and stamp.exists() and deps.exists() and stamp.read_text()==signature:
            files=deps.read_text().replace('\\\n','').split(': ',1)[-1].split()
            if all(Path(f).exists() and Path(f).stat().st_mtime<=o.stat().st_mtime for f in files):
                return o
        print('Compile',src.name,flush=True)
        run(*cmd)
        stamp.write_text(signature)
        return o
    with futures.ThreadPoolExecutor(max_workers=jobs) as pool:
        obj=list(pool.map(compile_one,sources))
    if objects_only:
        return
    print('Link',out,flush=True)
    run(compiler,*link,'-Wl,-soname,'+out.name,*obj,gdcpp,v8lib,*libs,'-o',out)
    print(out.name, out.stat().st_size,'bytes')
def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('target',choices=['linux','android','pack','windows','macos','ios'])
    ap.add_argument('--arch',choices=['x86_64','arm64'])
    ap.add_argument('-j',type=int,default=min(4,os.cpu_count() or 2))
    ap.add_argument('--objects-only',action='store_true')
    ap.add_argument('--no-pack',action='store_true')
    args=ap.parse_args()
    if not args.no_pack:
        pack()
    if args.target!='pack':
        generate()
        arch = args.arch or ('x86_64' if args.target in ('windows','linux') else 'arm64')
        if args.target in ('macos','ios'):
            from apple import compile_apple
            compile_apple(N,X,args.j,args.objects_only,args.target,args.arch)
        elif args.target=='windows':
            from windows import compile_windows
            compile_windows(N,X,args.j,args.objects_only)
        else:
            compile_gnu(args.target,arch,args.j,args.objects_only)
if __name__=='__main__':
    main()

