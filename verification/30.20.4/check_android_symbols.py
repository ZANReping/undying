"""Check static native imports on Android 7 (API 24), using GNU readelf and an NDK.

Usage: python3 check_android_symbols.py Undying-Android.apk /path/to/NDK
Looks at DT_NEEDED and strong/weak dynamic symbols, not runtime dlopen(),
Java API usage or GPU capabilities. No APK code is executed.
"""
from pathlib import Path
import hashlib, os, re, subprocess, sys, tempfile, zipfile

TARGETS={'arm64-v8a':'aarch64-linux-android','x86_64':'x86_64-linux-android'}

def inspect(path):
    env=dict(os.environ,LC_ALL='C')
    output=subprocess.check_output(['readelf','--dyn-syms','--dynamic','--wide',path],
                                   text=True,env=env)
    needed=re.findall(r'\(NEEDED\).*?Shared library: \[([^\]]+)\]',output)
    strong,weak,provided=set(),set(),set()
    for line in output.splitlines():
        fields=line.split()
        if len(fields)<8 or not re.fullmatch(r'\d+:',fields[0]) or fields[4] not in ('GLOBAL','WEAK','UNIQUE'):
            continue
        symbol=fields[7]
        if fields[6]=='UND':
            (weak if fields[4]=='WEAK' else strong).add(symbol)
        elif fields[5] in ('DEFAULT','PROTECTED'):
            provided.add(symbol.replace('@@','@'))
            if '@@' in symbol:
                provided.add(symbol.split('@@',1)[0])
    if not provided:raise RuntimeError(f'No exports found in {path.name}')
    return needed,strong,weak,provided

def audit(apk,ndk):
    base=ndk/'toolchains/llvm/prebuilt/linux-x86_64'
    if not base.is_dir():base=ndk
    with apk.open('rb') as f:print('APK SHA-256',hashlib.file_digest(f,'sha256').hexdigest())
    with zipfile.ZipFile(apk) as z,tempfile.TemporaryDirectory() as temp:
        paths=[p for p in z.namelist() if p.startswith('lib/') and p.endswith('.so')]
        assert {p.split('/')[1] for p in paths}==set(TARGETS)
        for abi,target in TARGETS.items():
            root=base/'sysroot/usr/lib'/target/'24'
            if not root.is_dir():raise FileNotFoundError('Required NDK API 24 directory for '+target)
            folder=Path(temp)/abi
            folder.mkdir()
            items={}
            for p in paths:
                if not p.startswith('lib/'+abi+'/'):continue
                name=Path(p).name
                assert re.fullmatch(r'lib[a-zA-Z0-9_+.]+\.so',name) and name not in items
                path=folder/name
                path.write_bytes(z.read(p))
                items[name]=inspect(path)
            assert len(items)==3
            print(abi,'API 24')
            cached={}
            for lib,(deps,strong,weak,provided) in sorted(items.items()):
                seen=set()
                pending=deps.copy()
                available=set()
                while pending:
                    name=pending.pop()
                    if name in seen:continue
                    seen.add(name)
                    if name in items:
                        next_deps,_,_,symbols=items[name]
                        pending.extend(next_deps)
                    else:
                        assert re.fullmatch(r'lib[a-zA-Z0-9_+.]+\.so',name)
                        if name not in cached:cached[name]=inspect(root/name)[3]
                        symbols=cached[name]
                    available.update(symbols)
                assert strong and len(seen)>0
                missing=strong-available
                optional=weak-available
                print(' ',lib,len(strong),'strong,',len(weak),'weak,',len(missing),'missing required,',len(optional),'unresolved optional')
                print('   dependencies:',', '.join(sorted(seen)))
                if optional:print('   weak references:',', '.join(sorted(optional)))
                if missing:raise RuntimeError('Missing required symbols: '+', '.join(sorted(missing)))
    print('PASS: all strong dynamic imports found in the API 24 stubs or packaged dependencies.')

if __name__=='__main__':
    if not __debug__:raise RuntimeError('Run Python with assertions enabled')
    audit(Path(sys.argv[1]),Path(sys.argv[2]))
