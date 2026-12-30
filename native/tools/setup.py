"""Install the pinned source dependencies of the Undying native game.

Does not install licensed toolchains, change system paths, or run downloaded
installers. Archives are verified before extraction. Existing source trees and
private SDK installations are left intact. See ../README.md.
"""
import argparse
import hashlib
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tarfile
import tempfile
import urllib.request
import zipfile

ROOT=Path(__file__).resolve().parents[1]
SDK=Path(os.environ.get('UNDYING_SDK',ROOT/'build/sdk')).resolve()
SOURCES={
    'cpp':('godot-cpp-10.0.1.tar.gz','https://codeload.github.com/godotengine/godot-cpp/tar.gz/refs/tags/10.0.1-stable',
           'c9add3f7bc69b3f893071a30179553e59b3f150c5c589a925830ee36c2daa239'),
    'vg':('plutovg-1.3.3.tar.gz','https://codeload.github.com/sammycage/plutovg/tar.gz/refs/tags/v1.3.3',
          '2b0d17a6e016f47b86f9c00e2cb82600041b1ea1f7d2a00c2d46ae542cbfed3c'),
    'v8':('v8_12.4.254.21.zip','https://github.com/godotjs/GodotJS-Dependencies/releases/download/1.1/v8_12.4.254.21.zip',
          '533aa4ccdc21c8fbf3ae89f0fd7b4752b6a7f2fabcaab87f9e1ad9d3e550226d'),
    'noto.ttf':('NotoSansSC.ttf','https://raw.githubusercontent.com/google/fonts/main/ofl/notosanssc/NotoSansSC%5Bwght%5D.ttf',
                'a3041811a78c361b1de50f953c805e0244951c21c5bd412f7232ef0d899af0da'),
    'zig':('zig-x86_64-linux-0.14.1.tar.xz','https://ziglang.org/download/0.14.1/zig-x86_64-linux-0.14.1.tar.xz',
           '24aeeec8af16c381934a6cd7d95c807a8cb2cf7df9fa40d359aa884195c4716c'),
}
MONOLITHS={
    'linux.x86_64.release':'76288545eb774616c08ee003a77318b801efc24ffb060b2ce6c1459d801fcdf3',
    'android.x86_64.release':'4fadf15dbd46785f2cc4fdcbbe68bc041f892c8dabdbdaa680f9f8c3baefab7c',
    'android.arm64.release':'25b68ddb47898a6d7c382d57862d7faeffb7424f555df7459851e2aba0ae3349',
    'windows_x86_64_release':'ca0c7e8831c7fc898798d10bc006e53bded0f8dc5aae3e6f05ce259f9bb1f611',
    'macos.x86_64.release':'b755c3c672ae425abe504e70f2b1506517327bcd88c4682d6ad19d2d0cf4bcaa',
    'macos.arm64.release':'d9c20b85e60794a50d2f72ecdbefa0a14bca89ee1b93c48f50f5a4d94a5d750e',
    'ios.arm64.release':'309867d8217ddcf8bc9e2698e9c1bdd1069f63c2f829585e3fbc7acf40688995',
}

def validate(path,digest):
    with path.open('rb') as f:
        if hashlib.file_digest(f,'sha256').hexdigest()!=digest:
            raise ValueError('Unexpected checksum, refusing to use '+str(path))

def archive(name,cache,offline):
    return fetch(*SOURCES[name],cache,offline)

def fetch(filename,url,sha,cache,offline):
    dest=cache/filename
    if not dest.is_file():
        if offline:
            raise FileNotFoundError(dest)
        print('Downloading',url,flush=True)
        cache.mkdir(parents=True,exist_ok=True)
        with tempfile.TemporaryDirectory(dir=cache) as td:
            partial=Path(td)/filename
            request=urllib.request.Request(url,headers={'User-Agent':'Undying-native-builder'})
            with urllib.request.urlopen(request,timeout=120) as data,partial.open('wb') as f:
                shutil.copyfileobj(data,f,1024*1024)
            validate(partial,sha)
            partial.replace(dest)
    else:
        validate(dest,sha)
    return dest

def setup_tree(name,cache,offline):
    dest=SDK/name
    if dest.exists():
        if name=='noto.ttf':
            validate(dest,SOURCES[name][2])
        return
    source=archive(name,cache,offline)
    with tempfile.TemporaryDirectory(dir=SDK) as td:
        work=Path(td)
        if name=='noto.ttf':
            shutil.copyfile(source,work/name)
            (work/name).replace(dest)
            return
        with tarfile.open(source) as tar:
            members=tar.getmembers()
            # Only the SDK headers are needed from Zig.
            if name=='zig':
                members=[m for m in members if m.name.partition('/')[2].startswith(
                    ('lib/include/','lib/libcxx/include/','lib/libcxxabi/include/','lib/libc/include/any-macos-any/','lib/libc/darwin/libSystem.tbd'))]
            tar.extractall(path=work,members=members,filter='data')
        top=list(work.iterdir())
        if len(top)!=1 or not top[0].is_dir():
            raise ValueError('Unexpected layout in '+source.name)
        top[0].replace(dest)

def setup_v8(targets,cache,offline):
    requested={name for name in MONOLITHS if any(name.startswith(t) for t in targets)}
    dest=SDK/'v8'
    dest.mkdir(exist_ok=True)
    missing={folder for folder in requested|{'include'} if not (dest/folder).exists()}
    if missing:
        with zipfile.ZipFile(archive('v8',cache,offline)) as z,tempfile.TemporaryDirectory(dir=SDK) as td:
            for entry in z.infolist():
                parts=Path(entry.filename).parts
                if len(parts)>1 and parts[0]=='v8' and parts[1] in missing and '..' not in parts:
                    z.extract(entry,td)
            for folder in sorted(missing):
                (Path(td)/'v8'/folder).replace(dest/folder)
    for folder in sorted(requested):
        lib='v8_monolith.lib' if folder.startswith('windows') else 'libv8_monolith.a'
        validate(dest/folder/lib,MONOLITHS[folder])
        print('Verified',folder)

def ndk_paths(sdk):
    # Use the standard NDK layout for a new SDK. The original compact
    # development SDK keeps just the Linux prebuilt in SDK/ndk.
    base=Path(os.environ.get('ANDROID_NDK_ROOT') or os.environ.get('ANDROID_NDK_HOME') or sdk/'android-ndk').resolve()
    directory=base/'toolchains/llvm/prebuilt/linux-x86_64'
    if not directory.exists() and (sdk/'ndk/bin/clang++').exists():
        directory=sdk/'ndk'
    return base,directory

def bindings(sdk):
    root=sdk/'cpp'
    header=root/'gen/include/godot_cpp/classes/image.hpp'
    if header.exists() and header.stat().st_mtime>=(ROOT/'host/profile.json').stat().st_mtime:
        return
    # Cross-compiling only needs the release bindings. Avoid forcing a
    # local engine or platform compiler on the developer to generate them.
    code="""
from build_profile import generate_trimmed_api
from binding_generator import _generate_bindings
import sys
path='gdextension/extension_api-4-7.json'
api=generate_trimmed_api(path,sys.argv[1])
_generate_bindings(api,path,'gdextension/gdextension_interface.json',True,'64','single','.')
"""
    subprocess.run([sys.executable,'-c',code,str(ROOT/'host/profile.json')],cwd=root,check=True)
    if not header.is_file():
        raise FileNotFoundError(header)

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('targets',nargs='+',choices=['linux','windows','android','macos','ios','all'])
    parser.add_argument('--cache',type=Path,default=SDK/'cache')
    parser.add_argument('--offline',action='store_true',help='Use preinstalled SDK or verified archives from --cache')
    args=parser.parse_args()
    targets={'linux','windows','android','macos'} if 'all' in args.targets else set(args.targets)
    SDK.mkdir(parents=True,exist_ok=True)
    components=['cpp','vg','noto.ttf']
    if sys.platform=='linux' and targets & {'macos','ios'}:
        components.append('zig')
    for name in components:
        setup_tree(name,args.cache,args.offline)
    setup_v8(targets,args.cache,args.offline)
    for header in ['cpp/gdextension/extension_api-4-7.json','vg/include/plutovg.h','v8/include/v8.h']:
        if not (SDK/header).is_file():
            raise FileNotFoundError(SDK/header)
    bindings(SDK)
    if 'android' in targets:
        base,tools=ndk_paths(SDK)
        if not (tools/'bin/clang++').is_file():
            print('Set ANDROID_NDK_ROOT to the NDK r28c installation before the Android build.')
    if 'windows' in targets and not (SDK/'msvc/crt/include').is_dir():
        print('Install the Windows SDK and C++ CRT under',SDK/'msvc','before the Windows build.')
    print('Game dependencies ready in',SDK)

if __name__=='__main__':
    main()
