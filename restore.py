"""Restore a checked Undying backup from a checkout of the backups branch.
Requires Python 3.9 or newer. Files are recreated without recompressing ZIPs.
"""
from pathlib import Path, PurePosixPath
import argparse, hashlib, json, os, sys, zlib, tempfile
from functools import lru_cache

def digest(data):
    return hashlib.sha256(data).hexdigest()

def safe(name):
    p = PurePosixPath(name)
    if not p.parts or p.is_absolute() or '\\' in name or ':' in name or '..' in p.parts:
        raise ValueError('unsafe path ' + name)
    return p

def restore(index, fetch, dest=None, selector=''):
    @lru_cache(maxsize=7)
    def pack(name):
        expected = index['blocks'][name]
        data = fetch(str(safe(name)))
        if digest(data) != expected:
            raise ValueError('Damaged block ' + name)
        return data
    def piece(key):
        parts, compressed = index['pieces'][key]
        src = b''.join(pack(n)[i:i+size] for n, i, size in parts)
        data = zlib.decompress(src) if compressed else src
        if digest(data) != key:
            raise ValueError('Damaged piece ' + key)
        return data
    if dest is not None:
        dest = Path(dest).resolve()
    total = count = 0
    for name, item in sorted(index['files'].items()):
        if selector and not (name == selector or name.startswith(selector.rstrip('/')+'/')):
            continue
        location = safe(name)
        if dest:
            path = dest / location
            if (dest not in path.resolve().parents or path.is_symlink()):
                raise ValueError('unsafe path ' + name)
            if path.exists():
                if digest(path.read_bytes()) != item['sha256']:
                    raise FileExistsError('Refusing to replace ' + name)
                count += 1
                total += item['bytes']
                continue
        if 'alias' in item:
            data = zlib.decompress(piece(item['alias']), -15)
        elif 'direct' in item:
            data = pack(item['direct'])
        else:
            data = b''.join(piece(k) for k in item['parts'])
        if len(data)!=item['bytes'] or digest(data)!=item['sha256']:
            raise ValueError('Damaged file ' + name)
        if dest:
            path.parent.mkdir(parents=True, exist_ok=True)
            with path.open('xb') as out:
                out.write(data)
        count += 1
        total += len(data)
    if not count:
        raise ValueError('No matches for ' + selector)
    print('Verified', count, 'files,', total, 'bytes')
    return count, total

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, help='Destination directory, omit for verification only')
    parser.add_argument('--only', default='', help='A file or directory, e.g. dist or dist/Undying-R30.zip')
    args = parser.parse_args()
    root = Path(__file__).resolve().parent
    restore(json.loads((root/'snapshot.json').read_text(encoding='utf8')),
            lambda name: (root/name).read_bytes(), args.output, args.only)

