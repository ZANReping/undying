"""Verify native exports against the current game resources, then make offline archives.

Use after the official Godot exports, xcode.py and sign.py. Reads only an
explicit allowlist. Build tools, logs and signing credentials are never added.
"""
import argparse
import hashlib
import json
import os
import plistlib
from pathlib import Path
import stat
import struct
import tempfile
from zipfile import ZipFile, ZIP_DEFLATED

N=Path(__file__).resolve().parents[1]
OUT=N/'out'
PRODUCT='Undying'
RUNTIME=['action.pcm','font.ttf','notices','bootstrap.js','calls.js','canvas.js','core.js',
         'gameplay.js','gl.js','three.js',*('assets/scan/'+p for p in
          ('mesh.bin','motion.bin','color.jpg','normal.jpg','face.png','skin.png'))]
ASSETS=['runtime/'+p+'.bin' for p in RUNTIME]
DESKTOP={
    'Windows':('Undying.exe','undying.windows.x86_64.dll'),
    'Linux':('Undying.x86_64','libundying.linux.x86_64.so')
}
APKS={'arm64-v8a':'libundying.android.arm64.so','x86_64':'libundying.android.x86_64.so'}

def digest(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f,'sha256').hexdigest()

def check_data(read):
    assert b'res://undying.gdextension' in read('.godot/extension_list.cfg')
    assert b'undying_library_init' in read('undying.gdextension')
    assert len(read('project.binary'))>200
    for name in ASSETS:
        body=read(name)
        if body!=(N/name).read_bytes():
            raise ValueError('Stale or incomplete runtime data: '+name)
    notices=json.loads(read('runtime/notices.bin'))
    assert 'V8' in notices and 'godot' in notices and 'HUMANOIT-NOTICE' in notices
    print('Matched',len(ASSETS),'runtime files and',len(notices),'credits')

def verify_pck(blob):
    magic,version,major,minor,patch,flags,base,offset=struct.unpack_from('<4s5IQQ',blob)
    assert magic==b'GDPC' and (version,major,minor)==(4,4,7) and flags==2
    count,=struct.unpack_from('<I',blob,offset)
    offset+=4
    files={}
    for _ in range(count):
        length,=struct.unpack_from('<I',blob,offset)
        offset+=4
        filename=blob[offset:offset+length].rstrip(b'\0').decode('utf-8')
        offset+=length
        start,size,expected,flags=struct.unpack_from('<QQ16sI',blob,offset)
        offset+=36
        assert not flags and filename not in files
        data=blob[base+start:base+start+size]
        # This is the checksum field specified by the Godot PCK file format.
        assert len(data)==size and hashlib.md5(data,usedforsecurity=False).digest()==expected,filename
        files[filename]=data
    assert offset==len(blob)
    check_data(files.__getitem__)

def verify_android(file):
    with ZipFile(file) as z:
        assert z.testzip() is None
        check_data(lambda name:z.read('assets/'+name))
        for abi,library in APKS.items():
            data=z.read('lib/'+abi+'/'+library)
            assert data==(N/'bin'/library).read_bytes() and data[:4]==b'\x7fELF'
            assert struct.unpack_from('<H',data,18)[0]==(183 if abi=='arm64-v8a' else 62)
            for lib in ('libc++_shared.so','libgodot_android.so',library):
                raw=z.read('lib/'+abi+'/'+lib)
                headers,=struct.unpack_from('<Q',raw,32)
                step,n=struct.unpack_from('<HH',raw,54)
                for index in range(n):
                    loc=headers+index*step
                    if struct.unpack_from('<I',raw,loc)[0]==1:
                        assert struct.unpack_from('<Q',raw,loc+48)[0]>=16384,(abi,lib)
        assert {p.split('/')[1] for p in z.namelist() if p.startswith('lib/')}==set(APKS)
    print('Android ARM64 + x86-64, 16 KiB ELF segments PASS')

def archive(file,entries):
    with tempfile.TemporaryDirectory(dir=OUT) as td:
        temp=Path(td)/file.name
        with ZipFile(temp,'w',ZIP_DEFLATED,compresslevel=6) as z:
            for path,name in entries:
                assert path.is_file() and not path.is_symlink() and '..' not in Path(name).parts
                assert not name.lower().endswith(('.p12','.jks','.keystore','.pass','.mobileprovision','.key'))
                z.write(path,name)
        with ZipFile(temp) as z:
            assert z.testzip() is None
            if file.name=='Undying-Linux.zip':
                assert (z.getinfo('Undying/Undying.x86_64').external_attr>>16)&stat.S_IXUSR
        os.replace(temp,file)
    print('Packaged',file.name,file.stat().st_size,'bytes',flush=True)

def ios_project(folder,work):
    # V8 only targets physical ARM64 devices. Ship exactly the slices Xcode
    # can select, including the matching xcframework metadata.
    entries=[(N/'INSTALL.md','Undying-iOS/README.md')]
    roots={'Undying.xcodeproj','Undying','Undying.pck','PrivacyInfo.xcprivacy'}
    for f in sorted(folder.rglob('*')):
        path=f.relative_to(folder)
        if not f.is_file() or path.parts[0] not in roots:continue
        if any(p.startswith('.') or p=='xcuserdata' for p in path.parts):continue
        entries.append((f,'Undying-iOS/'+path.as_posix()))
    for name in ('Undying.xcframework','MoltenVK.xcframework'):
        xc=folder/name
        data=plistlib.loads((xc/'Info.plist').read_bytes())
        device=[lib for lib in data['AvailableLibraries'] if lib['LibraryIdentifier']=='ios-arm64']
        assert len(device)==1 and device[0]['SupportedPlatform']=='ios'
        data['AvailableLibraries']=device
        info=work/(name+'.plist')
        info.write_bytes(plistlib.dumps(data))
        prefix='Undying-iOS/'+name+'/'
        entries.append((info,prefix+'Info.plist'))
        for f in sorted((xc/'ios-arm64').rglob('*')):
            if f.is_file() and not f.name.startswith('.'):
                entries.append((f,prefix+f.relative_to(xc).as_posix()))
    return entries

def build(name,create):
    print('Verifying',name,flush=True)
    if name=='Android':
        out=OUT/'Undying-Android.apk'
        verify_android(out)
    elif name=='macOS':
        out=OUT/'Undying-macOS.zip'
        with ZipFile(out) as z:
            verify_pck(z.read(next(n for n in z.namelist() if n.endswith('.pck'))))
        import runpy
        runpy.run_path(str(N/'tests/macos_bundle.py'))['verify'](out)
    elif name=='iOS':
        from xcode import check
        folder=OUT/'ios'
        check(folder)
        verify_pck((folder/'Undying.pck').read_bytes())
        assert digest(folder/'Undying/bin/libundying.ios.arm64.a')==digest(N/'bin/libundying.ios.arm64.a')
        out=OUT/'Undying-iOS-Xcode.zip'
        if create:
            with tempfile.TemporaryDirectory(dir=OUT) as work:
                archive(out,ios_project(folder,Path(work)))
        if create or out.exists():
            with ZipFile(out) as z:
                for framework in ('Undying','MoltenVK'):
                    prefix='Undying-iOS/'+framework+'.xcframework/'
                    lib,=plistlib.loads(z.read(prefix+'Info.plist'))['AvailableLibraries']
                    assert lib['LibraryIdentifier']=='ios-arm64'
                    relative=framework+'.xcframework/ios-arm64/'+lib['LibraryPath']
                    with z.open('Undying-iOS/'+relative) as stream:
                        assert hashlib.file_digest(stream,'sha256').hexdigest()==digest(folder/relative)
                assert not any('-simulator/' in m for m in z.namelist())
                for relative in ('Undying.pck','Undying.xcodeproj/project.pbxproj','Undying/bin/libundying.ios.arm64.a'):
                    with z.open('Undying-iOS/'+relative) as stream:
                        assert hashlib.file_digest(stream,'sha256').hexdigest()==digest(folder/relative)
    else:
        folder=OUT/name
        executable,lib=DESKTOP[name]
        out=OUT/('Undying-'+name+'.zip')
        verify_pck((folder/'Undying.pck').read_bytes())
        assert digest(folder/lib)==digest(N/'bin'/lib)
        with (folder/executable).open('rb') as binary:
            assert binary.read(4).startswith(b'MZ' if name=='Windows' else b'\x7fELF')
        if create:
            entries=[(folder/f,'Undying/'+f) for f in (executable,lib,'Undying.pck')]
            entries.append((N/'INSTALL.md','Undying/README.md'))
            archive(out,entries)
    print(name,'PASS',flush=True)
    return out

if __name__=='__main__':
    platforms=['Android','Windows','Linux','macOS','iOS']
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('targets',nargs='+',choices=['all',*platforms])
    parser.add_argument('--check',action='store_true',help='Validate exports without creating ZIPs')
    options=parser.parse_args()
    files=[build(target,not options.check) for target in (platforms if 'all' in options.targets else options.targets)]
    if not options.check and 'all' in options.targets:
        (OUT/'SHA256SUMS.txt').write_text(''.join(digest(f)+'  '+f.name+'\n' for f in files),encoding='ascii')
