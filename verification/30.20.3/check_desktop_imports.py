"""Read the Windows and macOS 30.20.3 packages. No application code is run.

python3 check_desktop_imports.py DIRECTORY_WITH_ZIPS LLVM_ABI_DIR /path/to/llvm-nm
Requires GNU objdump. For LLVM_ABI_DIR use the two reference files pinned
below from llvm/llvm-project, tag llvmorg-13.0.0, directory libcxx/lib/abi.
Use their original names. This is an ABI comparison, not an OS launch test.
"""
import ast,hashlib,os,plistlib,re,subprocess,sys,tempfile,zipfile
from pathlib import Path
from struct import unpack_from

LLVM_FILES={
 'arm64':'f2dbb6e660915a93cef01ea584fbf9a8d5b11edd',
 'x86_64':'17739ea6ded824611d0a87a694db57037aed8110'
}

def inspect_windows(folder,work):
    file=folder/'Undying-Windows.zip'
    print(file.name,hashlib.sha256(file.read_bytes()).hexdigest())
    with zipfile.ZipFile(file) as z:
        for name in ('Undying.exe','undying.windows.x86_64.dll'):
            p=work/name
            raw=z.read('Undying/'+name)
            p.write_bytes(raw)
            offset=unpack_from('<I',raw,60)[0]
            assert raw[:2]==b'MZ' and raw[offset:offset+4]==b'PE\x00\x00'
            assert unpack_from('<H',raw,offset+4)[0]==0x8664
            assert unpack_from('<H',raw,offset+24)[0]==0x20b
            headers=subprocess.check_output(['objdump','-p',p],text=True,env=dict(os.environ,LC_ALL='C'))
            links={library.lower() for library in re.findall(r'DLL Name:\s*(\S+)',headers)}
            assert 'kernel32.dll' in links
            assert not any(n.startswith(('msvcp1','vcruntime','libgcc','libwinpthread','libstdc++','v8','node.')) for n in links)
            print(' ',name,'x86_64 PE32+,',len(links),'DLL names')
            if name.endswith('.dll'):
                assert re.search(r'\bundying_library_init$',headers,re.M)
                assert links=={'kernel32.dll','opengl32.dll','winmm.dll','advapi32.dll','dbghelp.dll'}
                print('  undying_library_init export present')
            print('  '+', '.join(sorted(links)))

def inspect_mac(folder,abi_dir,nm,work):
    file=folder/'Undying-macOS.zip'
    print(file.name,hashlib.sha256(file.read_bytes()).hexdigest())
    with zipfile.ZipFile(file) as z:
        info=plistlib.loads(z.read(next(k for k in z.namelist() if k.endswith('/Info.plist'))))
        lib=work/'client.dylib'
        lib.write_bytes(z.read(next(k for k in z.namelist() if k.endswith('/libundying.macos.universal.dylib'))))
    assert set(info['LSMinimumSystemVersionByArchitecture'])==set(LLVM_FILES)
    for cpu,expected in LLVM_FILES.items():
        filename=cpu+'-apple-darwin.libcxxabi.v1.stable.exceptions.no_new_in_libcxx.abilist'
        raw=(abi_dir/filename).read_bytes()
        actual=hashlib.sha1(b'blob '+str(len(raw)).encode()+b'\0'+raw).hexdigest()
        assert actual==expected,(cpu,actual)
        lines=[ast.literal_eval(s) for s in raw.decode('utf8').splitlines()]
        defined={s['name'] for s in lines if s['is_defined']}
        args=[nm,'--arch='+cpu]
        symbols=subprocess.check_output([*args,'-um',lib],text=True)
        exports=subprocess.check_output([*args,'-gUj',lib],text=True).splitlines()
        assert '_undying_library_init' in exports
        refs=re.findall(r'external (\S+) \(from ([^)]+)\)',symbols)
        assert len(refs)==len(symbols.strip().splitlines())
        assert {name for _,name in refs}=={'libc++','libSystem','OpenGL'}
        cxx={k for k,source in refs if source=='libc++'}
        cgl={k for k,source in refs if source=='OpenGL'}
        assert len(cxx)==148 and cxx<=defined,sorted(cxx-defined)
        assert len(cgl)==7 and all(sym.startswith('_CGL') for sym in cgl)
        print(' ',cpu,'deployment target',info['LSMinimumSystemVersionByArchitecture'][cpu])
        print('  _undying_library_init export present')
        print(' ',len(cxx),'of',len(cxx),'libc++ references defined in',filename)
        print('  LLVM reference blob ID',actual)
        print('  OpenGL names:',', '.join(sorted(cgl)))
        print('  libSystem names:',sum(1 for _,source in refs if source=='libSystem'))
    print('PASS: both native entry points and Darwin C++ reference exports checked.')
    print('This does not verify installed system libraries, GPU drivers or code notarization.')

if __name__=='__main__':
    if not __debug__:raise RuntimeError('Run Python with assertions enabled')
    with tempfile.TemporaryDirectory() as d:
        inspect_windows(Path(sys.argv[1]),Path(d))
        inspect_mac(Path(sys.argv[1]),Path(sys.argv[2]),sys.argv[3],Path(d))
