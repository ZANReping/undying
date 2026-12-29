"""Publish a tested distribution for an existing, immutable source tag.
Only the selected release directory is uploaded. Requires the GitHub CLI
signed in with permission to write to ZANReping/undying.
"""
from concurrent.futures import ThreadPoolExecutor, as_completed
import argparse, json, re, subprocess
from pathlib import Path
from ghdata import api, send, oid, readblob, REPO
from restore import restore,digest
from inventory import Inventory
def tree(tip):
    if not tip:return {}
    obj=api('git/trees/'+tip+'?recursive=1')
    if obj['truncated']:raise RuntimeError('tree listing is incomplete')
    return {n['path']:n['sha'] for n in obj['tree'] if n['type']=='blob'}
def current():
    ref=api('git/ref/heads/backups',missing=True)
    return ref['object']['sha'] if ref else None
def doc(index):
    return f"""# 不死实验 · 游戏文件备份

**{index['release']}**　[工程源码](https://github.com/{REPO}/tree/{index['source']}) · [直接下载单文件离线版](https://github.com/{REPO}/raw/backup-{index['release']}/play/Undying.html) · [轻量包](https://github.com/{REPO}/raw/backup-{index['release']}/play/Undying-R30-lite.zip)

本分支保存可还原的全部发布文件。为避免重复保存相同的模型和素材，`blocks` 中的内容由不同版本共用。
如果只需要开发工程，请单独克隆 `main` 分支。只想玩游戏，下载上方 HTML 或轻量包即可。

## 还原

在新目录执行以下命令。需要 Git 及 Python 3.9 或更高版本，无其他依赖。

```sh
git clone --depth=1 --single-branch --branch backup-{index['release']} https://github.com/{REPO}.git undying-backup
cd undying-backup
python3 restore.py --only dist --output ../restored
```

去掉 `--only dist` 可还原全部发布历史和原始模型。运行 `python3 restore.py` 只做完整性验证。脚本会核对 SHA-256 并拒绝覆盖不同内容的文件。
主工程可用 `git clone --single-branch --branch main https://github.com/{REPO}.git` 下载。各版的完整备份使用 `backup-版本号` 标签。
个人浏览器进度及临时测试缓存不在公开备份中。
"""
def required(idx):
    # Old timestamped tags remain immutable. Validate this entire dist
    # and compare all reused archive paths and blob IDs with their parent.
    names=set()
    for key,item in idx['files'].items():
        if not key.startswith('dist/'):continue
        if 'direct' in item:names.add(item['direct'])
        for v in ([item['alias']] if 'alias' in item else item.get('parts',[])):
            names.update(name for name,_,_ in idx['pieces'][v][0])
    return names

def transact(stock,tip,previous):
    idx=stock.idx
    tag=idx['release']
    label='backup-'+tag
    records=dict(stock.live)
    records.update({'restore.py':Path(__file__).with_name('restore.py').read_bytes(),
                    'README.md':doc(idx).encode(),
                    'snapshot.json':(json.dumps(idx,sort_keys=True,ensure_ascii=False,separators=(',',':'))+'\n').encode()})
    nexttree={name:previous[name] for name in idx['blocks'] if name not in records}
    old=set(previous.values())
    todo={}
    for name, data in records.items():
        sha=oid(data)
        nexttree[name]=sha
        if sha not in old:todo[sha]=data
    print('Uploading',len(todo),'new objects',sum(map(len,todo.values()))>>20,'MiB',flush=True)
    with ThreadPoolExecutor(3) as pool:
        jobs={pool.submit(send,data):sha for sha,data in todo.items()}
        for i,job in enumerate(as_completed(jobs),1):
            sha=job.result()
            if sha!=jobs[job]:raise ValueError('Wrong object')
            print('sent',i,len(todo),sha[:9],flush=True)
    if tip and previous==nexttree:
        commit=tip
    else:
        nodes=[dict(path=k,mode='100644',type='blob',sha=v) for k,v in sorted(nexttree.items())]
        sha=api('git/trees',dict(tree=nodes))['sha']
        commit=api('git/commits',dict(tree=sha,message='Back up '+tag+' release files and recovery index',parents=[tip] if tip else []))['sha']
    actual=tree(commit)
    if actual!=nexttree: raise RuntimeError('Remote paths or object IDs differ')
    source=readblob(actual['snapshot.json'])
    if source!=records['snapshot.json']:raise ValueError('Remote manifest mismatch')
    if readblob(actual['restore.py'])!=records['restore.py']:raise ValueError('Restore program mismatch')
    verify=required(idx)
    print('Reading remote objects for the release',len(verify),flush=True)
    mirror={}
    with ThreadPoolExecutor(3) as pool:
        jobs={pool.submit(readblob,actual[name]):name for name in verify}
        for i,job in enumerate(as_completed(jobs),1):
            name=jobs[job]
            mirror[name]=job.result()
            if digest(mirror[name])!=idx['blocks'][name]:raise ValueError('Different block on server')
            if i%5==0:print('read',i,len(jobs),flush=True)
    restore(json.loads(source),mirror.__getitem__,selector='dist')
    if not tip:api('git/refs',dict(ref='refs/heads/backups',sha=commit))
    elif tip!=commit:api('git/refs/heads/backups',dict(sha=commit,force=False),patch=True)
    fixed=api('git/ref/tags/'+label,missing=True)
    if fixed is None:api('git/refs',dict(ref='refs/tags/'+label,sha=commit))
    if current()!=commit or api('git/ref/tags/'+label)['object']['sha']!=commit:
        raise RuntimeError('Commit ID differs, check for a concurrent update')
    print('VERIFIED',commit,tag,idx['source'],flush=True)
    return commit

def verify_dist(root):
    if not (root/'Undying.html').is_file() or not (root/'Undying-R30-lite.zip').is_file():
        raise ValueError('Expected an R30 distribution directory')
    for line in (root/'SHA256SUMS.txt').read_text(encoding='utf-8').splitlines():
        sha, name = line.split(None, 1)
        path = root/name
        if root not in path.resolve().parents or digest(path.read_bytes()) != sha:
            raise ValueError('Invalid or damaged release file '+name)

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('tag', help='Source tag already on GitHub, e.g. r30-3019.6')
    parser.add_argument('distribution', type=Path, nargs='?', default=Path('dist'))
    parser.add_argument('--verify-local',action='store_true',help='Test restore locally without GitHub')
    args=parser.parse_args()
    if not re.fullmatch('r[0-9]+-[0-9]+([.][0-9]+)*',args.tag):
        parser.error('expected a version tag')
    root=args.distribution.resolve(strict=True)
    verify_dist(root)
    source=subprocess.check_output(['git','rev-parse','HEAD'],text=True).strip()
    if args.verify_local:
        stock=Inventory(args.tag,source)
        stock.dist(root)
        restore(stock.complete(),stock.live.__getitem__)
        return
    if api('git/ref/tags/'+args.tag)['object']['sha']!=source:
        raise ValueError('The immutable source tag must match local HEAD')
    tip=current()
    previous=tree(tip)
    if not tip or 'snapshot.json' not in previous:
        raise ValueError('Cannot locate the preceding archive')
    original=json.loads(readblob(previous['snapshot.json']))
    if original['format']!=1:raise ValueError('Unsupported archive format')
    fixed=api('git/ref/tags/backup-'+args.tag,missing=True)
    stock=Inventory(args.tag,source,original)
    stock.dist(root)
    idx=stock.complete()
    if fixed is not None and (tip!=fixed['object']['sha'] or idx!=original):
        raise ValueError('The release number has already been used')
    if fixed is None and original['release']==args.tag and idx!=original:
        raise ValueError('A different distribution has already been published for this version')
    transact(stock,tip,previous)

if __name__=='__main__':
    main()
