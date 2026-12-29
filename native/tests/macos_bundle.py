"""Validate the universal Mach-O layout and per-page code seals of the macOS ZIP.

This is a structural and integrity test. Not a substitute for Apple's code
signing tools, notarization or launching the program on a Mac.
"""
from pathlib import Path
from struct import unpack_from
from zipfile import ZipFile
import argparse, hashlib, plistlib, stat

CPUS={0x0100000c:'arm64',0x01000007:'x86_64'}

def inspect(image,driver):
    magic,count=unpack_from('>II',image)
    assert magic==0xcafebabe and count==2
    remaining=set(CPUS)
    for i in range(count):
        cpu,sub,offset,size,alignment=unpack_from('>IIIII',image,8+20*i)
        assert alignment<=30 and offset%(1<<alignment)==0 and offset+size<=len(image)
        remaining.remove(cpu)
        blob=memoryview(image)[offset:offset+size]
        signature=None
        name=None
        libraries=[]
        m,cpu2,_,kind,n,length=unpack_from('<6I',blob)
        assert m==0xfeedfacf and cpu2==cpu and kind==(6 if driver else 2)
        pos=32
        for _ in range(n):
            tag,length_cmd=unpack_from('<II',blob,pos)
            assert length_cmd>0 and pos+length_cmd<=len(blob)
            if tag==0x1d:
                addr,nbytes=unpack_from('<II',blob,pos+8)
                signature=blob[addr:addr+nbytes]
            if tag in (0xc,0xd):
                start=unpack_from('<I',blob,pos+8)[0]+pos
                install=bytes(blob[start:pos+length_cmd]).split(b'\0')[0].decode('utf-8')
                if tag==0xd:name=install
                else:libraries.append(install)
            if tag==0x32:
                platform,version=unpack_from('<II',blob,pos+8)
                assert platform==1 and version<=0xc0000
            pos+=length_cmd
        assert pos==32+length and signature
        if driver:
            assert name=='@rpath/libundying.macos.universal.dylib'
            assert any('OpenGL.framework' in s for s in libraries)
        assert not any('/workspace/' in s for s in libraries)
        magic,total,nb=unpack_from('>III',signature)
        assert magic==0xfade0cc0 and total<=len(signature)
        seals=0
        entitlements={}
        for j in range(nb):
            slot,begin=unpack_from('>II',signature,12+8*j)
            magic,rawsize=unpack_from('>II',signature,begin)
            entry=signature[begin:begin+rawsize]
            if magic==0xfade7171:
                entitlements=plistlib.loads(bytes(entry[8:]).rstrip(b'\0'))
            if magic!=0xfade0c02:
                continue
            hashpos,_,special,pages,limit,hs,alg,_,ps=unpack_from('>5I4B',entry,16)
            assert alg in [1,2,3] and hs>=20 and ps in [12,14]
            page_size=1<<ps
            assert limit==addr and pages==(limit+page_size-1)//page_size
            assert hashpos+hs*pages<=len(entry)
            digest=hashlib.sha1 if alg==1 else hashlib.sha256
            for k in range(pages):
                value=digest(blob[k*page_size:min((k+1)*page_size,limit)]).digest()[:hs]
                assert value==entry[hashpos+k*hs:hashpos+(k+1)*hs],(CPUS[cpu],name,k)
            seals+=1
        assert seals
        if not driver:
            assert entitlements.get('com.apple.security.cs.allow-jit'),entitlements
        print(CPUS[cpu],name or 'main',pages,'pages verified')
    assert not remaining

def verify(file):
    with ZipFile(file) as z:
        assert z.testzip() is None
        plist=next(p for p in z.namelist() if p.endswith('/Contents/Info.plist'))
        base=plist[:-len('Info.plist')]
        info=plistlib.loads(z.read(plist))
        assert info['CFBundleIdentifier']=='com.zanreping.undying'
        assert set(info['LSMinimumSystemVersionByArchitecture'])==set(CPUS.values())
        main=base+'MacOS/'+info['CFBundleExecutable']
        assert z.getinfo(main).external_attr>>(16)&stat.S_IXUSR
        inspect(z.read(main),False)
        inspect(z.read(base+'Frameworks/libundying.macos.universal.dylib'),True)
        assert z.getinfo(base+'Resources/'+info['CFBundleExecutable']+'.pck').file_size>15000000
        print('macOS ZIP',info['CFBundleShortVersionString'],'PASS')

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive',type=Path)
    verify(parser.parse_args().archive)
