"""Build a byte-exact package index. Reuse the actual ZIP payloads shared by
versions. Retain the ZIP directory, attributes and time stamps verbatim.
"""
import io, zipfile, struct, zlib
from restore import digest
class Inventory:
    def __init__(self, release, source, base=None, page_mb=12):
        self.limit = page_mb * (1<<20)
        self.idx = dict(format=1,release=release,source=source,files={},pieces={},blocks={})
        self.live = {}
        self.page = bytearray()
        self.pending = []
        self.members = {}
        self.base = base or dict(files={},pieces={},blocks={})
        for key,entry in self.base['files'].items():
            if key.startswith('history/'):
                if 'direct' in entry:
                    raise ValueError('An archived file cannot depend on a mutable download alias')
                self.idx['files'][key]=entry
        self.orig = {}
    def flush(self):
        if not self.page: return
        data = bytes(self.page)
        name = 'blocks/'+digest(data)+'.bin'
        self.live[name]=data
        self.idx['blocks'][name]=digest(data)
        for ref in self.pending:
            ref[0] = name
        self.pending.clear()
        self.page.clear()
    def store(self,data):
        k = digest(data)
        if k in self.idx['pieces'] or k in self.base['pieces']: return k
        compressed = False
        if len(data)>128:
            probe=zlib.compress(data[:8192],1)
            if len(probe)<min(8150,len(data)):
                trial=zlib.compress(data,4)
                if len(trial)+64<len(data): data=trial;compressed=True
        parts = []
        self.idx['pieces'][k]=[parts,compressed]
        i=0
        while i<len(data):
            if len(self.page)>=self.limit:self.flush()
            size=min(len(data)-i,self.limit-len(self.page))
            ref=[None,len(self.page),size]
            parts.append(ref)
            self.pending.append(ref)
            self.page.extend(data[i:i+size])
            i+=size
        return k
    def add(self, key, path, direct=None):
        data=path.read_bytes()
        sha = digest(data)
        if sha in self.orig:
            self.idx['files'][key]=self.orig[sha]
            return
        obj=self.orig[sha]=self.idx['files'][key]=dict(sha256=sha,bytes=len(data))
        if direct:
            obj['direct']=direct
            self.idx['blocks'][direct]=sha
            self.live[direct]=data
        elif sha in self.members:
            obj['alias']=self.members[sha]
        elif path.suffix=='.zip':
            parts=obj['parts']=[]
            prev=0
            with zipfile.ZipFile(io.BytesIO(data)) as z:
                for info in sorted(z.infolist(),key=lambda v:v.header_offset):
                    if info.compress_size<32768 or info.compress_type!=zipfile.ZIP_DEFLATED:continue
                    i=info.header_offset
                    name,ex=struct.unpack_from('<HH',data,i+26)
                    start=i+30+name+ex
                    end=start+info.compress_size
                    parts.append(self.store(data[prev:start]))
                    k=self.store(data[start:end])
                    parts.append(k)
                    if info.file_size>100000:
                        self.members[digest(z.read(info))]=k
                    prev=end
                parts.append(self.store(data[prev:]))
        else:obj['parts']=[self.store(data)]
    def complete(self):
        self.flush()
        for item in self.idx['files'].values():
            for k in ([item['alias']] if 'alias' in item else item.get('parts',[])):
                if k not in self.idx['pieces']:
                    self.idx['pieces'][k]=self.base['pieces'][k]
                for name,start,length in self.idx['pieces'][k][0]:
                    if name not in self.idx['blocks']:self.idx['blocks'][name]=self.base['blocks'][name]
        print('Snapshot',len(self.idx['files']),'files,',sum(i['bytes'] for i in self.idx['files'].values())>>20,'MiB;',len(self.live),'new blocks,',sum(map(len,self.live.values()))>>20,'MiB',flush=True)
        return self.idx
    def dist(self, root):
        for p in sorted(root.rglob('*'),key=lambda f:(f.suffix!='.zip',f.name)):
            if p.is_symlink() or any(n.startswith('.') for n in p.relative_to(root).parts):
                raise ValueError('Unexpected entry in distribution: '+str(p))
            if not p.is_file():continue
            key=p.relative_to(root).as_posix()
            direct='play/'+key if key in ('Undying.html','Undying-R30-lite.zip','SHA256SUMS.txt') else None
            self.add('dist/'+key,p,direct)
        self.flush()
