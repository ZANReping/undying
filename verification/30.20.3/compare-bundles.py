"""Check the four 30.20.3 build outputs against the download files in detail.

Python 3.11 or later, with assertions enabled. Arguments in order:
directory containing published archives, rebuilt native/out, output folder.
Requires SHA256SUMS.txt in each input. Does not modify either input.
For signatures also run apksigner and native/tests/macos_bundle.py.
"""
from pathlib import Path
from zipfile import ZipFile
from collections import Counter
from struct import unpack_from
from hashlib import sha256, file_digest
import base64, csv, hashlib, plistlib, re, sys

def digest(p):
    with p.open('rb') as f:
        return file_digest(f,'sha256').hexdigest()

def pck(blob,archive):
    magic,version,major,minor,patch,flags,base,offset=unpack_from('<4s5IQQ',blob)
    assert (magic,version,major,minor,patch)==(b'GDPC',4,4,7,2)
    sparse=flags==6
    assert sparse==archive.filename.endswith('.apk')
    assert flags in (2,6)
    assert (base,offset)==((0,104) if sparse else (112,18221248))
    count=unpack_from('<I',blob,offset)[0]
    assert count==85
    cursor=offset+4
    entries={}
    regions=[]
    for i in range(count):
        length=unpack_from('<I',blob,cursor)[0]
        cursor+=4
        field=blob[cursor:cursor+length]
        name=field.rstrip(b'\0').decode('utf-8')
        cursor+=length
        start,size,expected,flags=unpack_from('<QQ16sI',blob,cursor)
        cursor+=36
        assert not flags and name not in entries and b'\0' not in name.encode()
        if sparse:
            assert not start
            data=archive.read('assets/'+name)
        else:
            here=base+start
            assert here+size<=offset
            regions.append((here,here+size))
            data=blob[here:here+size]
        # MD5 is a field in the Godot 4.7 PCK format. Compare actual bytes as well.
        assert len(data)==size and hashlib.md5(data,usedforsecurity=False).digest()==expected
        entries[name]=(data,i,start)
    assert cursor==len(blob)
    if not sparse:
        cursor=base
        for here,end in sorted(regions):
            assert here>=cursor and here-cursor<16 and not any(blob[cursor:here])
            cursor=end
        assert cursor<=offset and offset-cursor<16 and not any(blob[cursor:offset])
    return entries

def compare_pck(a,b,z1,z2,report,archive):
    left,right=pck(a,z1),pck(b,z2)
    assert left.keys()==right.keys()
    assert a[:104]==b[:104]
    for path in sorted(left):
        data,i,offset=left[path]
        fresh,j,offset2=right[path]
        assert data==fresh,path
        report.append([archive,path,'identical',len(data),sha256(data).hexdigest(),i,j,offset,offset2])
    return 'PCK entry order' if archive.endswith('.apk') else 'PCK resource offsets'

def pe_fields(blob):
    pe=unpack_from('<I',blob,0x3c)[0]
    assert blob[pe:pe+4]==b'PE\0\0'
    size=unpack_from('<H',blob,pe+20)[0]
    optional=pe+24
    assert unpack_from('<H',blob,optional)[0]==0x20b
    debug,num=unpack_from('<II',blob,optional+112+6*8)
    assert num==28
    sections={}
    for n in range(unpack_from('<H',blob,pe+6)[0]):
        k=optional+size+40*n
        label=blob[k:k+8].rstrip(b'\0').decode()
        addr,count,start=unpack_from('<III',blob,k+12)
        assert label not in sections and start+count<=len(blob)
        sections[label]=(addr,start,count)
    rva,off,n=sections['.rdata']
    assert rva<=debug<=rva+n-28
    record=off+debug-rva
    assert unpack_from('<I',blob,record+12)[0]==16  # IMAGE_DEBUG_TYPE_REPRO
    assert blob[record+4:record+8]==blob[pe+8:pe+12]
    # These are the only fields allowed to vary, including the two RTTI names.
    fields=[(pe+8,4),(optional+64,4),(record+4,4)]
    _,off,n=sections['.data']
    ids=[]
    for typ in (b'Bounds', b'PendingException'):
        pattern=rb'\.\?AU'+typ+rb'@\?A0x([a-fA-F0-9]{8})@@\x00'
        found=list(re.finditer(pattern,blob[off:off+n]))
        assert len(found)==1
        fields.append((off+found[0].start(1),8))
        ids.append(found[0].group(1))
    assert ids[0]==ids[1]
    return fields

def compare_pe(a,b):
    assert len(a)==len(b)
    fields=pe_fields(a)
    assert pe_fields(b)==fields
    for x,size in fields:
        a,b=a[:x]+bytes(size)+a[x+size:],b[:x]+bytes(size)+b[x+size:]
    assert a==b
    return 'PE checksum, build stamps and two internal RTTI identifiers'


def mach_sections(image):
    magic,count=unpack_from('>II',image)
    assert magic==0xcafebabe and count==2
    sections=[]
    cpus=set()
    for i in range(count):
        cpu,_,start,size,_=unpack_from('>IIIII',image,8+i*20)
        cpus.add(cpu)
        assert start+size<=len(image)
        n=unpack_from('<I',image,start+16)[0]
        p=start+32
        for _ in range(n):
            tag,length=unpack_from('<II',image,p)
            assert length>=8
            if tag==0x1d:  # LC_CODE_SIGNATURE
                offset,num=unpack_from('<II',image,p+8)
                assert offset+num<=size and offset>32
                sections.append((start+offset,start+offset+num))
            p+=length
    assert len(sections)==2 and cpus=={0x0100000c,0x01000007}
    return sorted(sections)

def compare_mach(a,b):
    assert len(a)==len(b)
    sigs=mach_sections(a)
    assert mach_sections(b)==sigs
    start=0
    for pos,end in sigs:
        assert a[start:pos]==b[start:pos]
        start=end
    assert a[start:]==b[start:]
    return 'Mach-O code signature'

def seal_check(blob,z):
    plist=plistlib.loads(blob)
    prefix='不死实验.app/Contents/'
    for key in ('files','files2'):
        for path,details in plist[key].items():
            raw=z.read(prefix+path)
            if key=='files':
                assert details==hashlib.sha1(raw).digest()
            elif isinstance(details,dict) and 'hash2' in details:
                assert details['hash2']==sha256(raw).digest()
                if 'hash' in details:assert details['hash']==hashlib.sha1(raw).digest()
            elif 'cdhash' in details:
                assert path=='Frameworks/libundying.macos.universal.dylib'
            else:
                raise ValueError((path,details))
    return plist

def compare_seals(a,b,z1,z2):
    left,right=seal_check(a,z1),seal_check(b,z2)
    for section in ('files','files2'):
        assert left[section].keys()==right[section].keys()
        for path in left[section]:
            if left[section][path]!=right[section][path]:
                assert path in ('Resources/不死实验.pck','Frameworks/libundying.macos.universal.dylib')
        del left[section],right[section]
    assert left==right
    return 'macOS resource seal'

def compare_manifest(a,b,z1,z2):
    def normalize(data,z):
        old=base64.b64encode(sha256(z.read('assets/assets.sparsepck')).digest())
        label=b'Name: assets/assets.sparsepck\r\nSHA-256-Digest: '+old
        assert data.count(label)==1
        return data.replace(label,b'PCK seal')
    assert normalize(a,z1)==normalize(b,z2)
    return 'APK manifest seal for sparsepck'

def write_table(report,name,header,rows):
    with (report/name).open('w',encoding='utf8',newline='') as f:
        writer=csv.writer(f,lineterminator='\n')
        writer.writerow(header)
        writer.writerows(rows)


def main(base,new,report):
    if not __debug__:raise RuntimeError('Enable Python assertions')
    report.mkdir(parents=True,exist_ok=True)
    names=['Undying-'+s for s in ('Linux.zip','Windows.zip','macOS.zip','Android.apk')]
    rows=[]
    totals=[]
    resources=[]
    for folder in (base,new):
        checks={name:sha for sha,name in (line.split() for line in (folder/'SHA256SUMS.txt').read_text().splitlines())}
        assert sorted(names)==sorted(checks)
        for name in names:assert digest(folder/name)==checks[name]
    for name in names:
        counts=Counter()
        print(name,flush=True)
        with ZipFile(base/name) as original,ZipFile(new/name) as built:
            nameset=[x for x in original.namelist() if not x.endswith('/')]
            assert len(set(original.namelist()))==len(original.namelist())
            assert sorted(original.namelist())==sorted(built.namelist())
            for path in sorted(nameset):
                a=original.read(path)
                b=built.read(path)
                h,k=sha256(a).hexdigest(),sha256(b).hexdigest()
                if path.endswith(('.pck','.sparsepck')):
                    kind=compare_pck(a,b,original,built,resources,name)
                    if a==b:kind='identical'
                elif a==b:
                    kind='identical'
                elif path=='Undying/undying.windows.x86_64.dll':
                    kind=compare_pe(a,b)
                elif path.endswith(('/MacOS/不死实验','/libundying.macos.universal.dylib')):
                    kind=compare_mach(a,b)
                elif path.endswith('/_CodeSignature/CodeResources'):
                    kind=compare_seals(a,b,original,built)
                elif path=='META-INF/MANIFEST.MF':
                    kind=compare_manifest(a,b,original,built)
                elif path in ('META-INF/UNDYING.SF','META-INF/UNDYING.RSA'):
                    kind='APK signature'
                else:
                    raise ValueError('Unaccounted change in '+path)
                counts[kind]+=1
                rows.append([name,path,kind,len(a),len(b),h,k])
            totals.append([name,len(nameset),counts['identical'],len(nameset)-counts['identical'],
                           sum(1 for r in resources if r[0]==name),digest(base/name)==digest(new/name)])
        print(name,dict(counts),flush=True)
    assert len(resources)==340
    write_table(report,'rebuild-files.csv',['archive','path','comparison','release_size','rebuild_size','release_sha256','rebuild_sha256'],rows)
    write_table(report,'rebuild-summary.csv',['archive','files','identical','layout_metadata_or_signature','matching_pck_resources','same_archive_hash'],totals)
    write_table(report,'rebuild-pck.csv',['archive','path','comparison','size','sha256_both','release_index','rebuild_index','release_offset','rebuild_offset'],resources)
    print('Checked',len(rows),'archive entries')
    print('Verified',len(resources),'PCK resources')
if __name__=='__main__':
    main(*map(Path,sys.argv[1:]))
