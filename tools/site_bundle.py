"""Build or compare only the hosted static files from one committed web revision.

The full offline release has different asset handling. Never copy that entire
directory to Sites. The hosting manifest belongs to the existing Site checkout.
"""
import argparse
from hashlib import sha256
from pathlib import Path
import re
import subprocess

ROOT = Path(__file__).resolve().parents[1]
# These files are also loaded via generated names and the streaming tables.
EXTRAS = (
    'ACTION-SOUNDS.txt', 'HUMANOIT-NOTICE.txt', 'THREE-LICENSE.txt',
    'assets/instruments.webp', 'assets/tweezers.webp',
    'assets/scan/color-mip.webp', 'assets/scan/normal-mip.webp',
    'assets/scan/color.jpg', 'assets/scan/normal.jpg', 'assets/scan/face.png',
    'assets/scan/skin.png', 'assets/scan/mesh.bin', 'assets/scan/motion.bin',
)


def git(*args):
    return subprocess.check_output(['git', '-C', str(ROOT), *args])


def bundle(commit):
    def read(name):
        if not re.fullmatch(r'[\w./-]+', name) or name.startswith('/') or '..' in name:
            raise ValueError(f'Invalid asset name {name}')
        return git('show', commit + ':' + name)

    def inline(match, tag):
        return '<' + tag + '>' + read(match[1]).decode() + '</' + tag + '>'

    html = read('index.html').decode()
    html = re.sub(r'<link rel="stylesheet" href="([\w./-]+\.css)(?:\?v=\d+)?">',
                  lambda m: inline(m, 'style'), html)
    html = re.sub(r'<script src="([\w./-]+\.js)(?:\?v=\d+)?"></script>',
                  lambda m: inline(m, 'script'), html)
    # The file:// fallback inside stream.js contains a literal script tag.
    markup = re.sub(r'(<script\b[^>]*>).*?</script>', r'\1', html, flags=re.I | re.S)
    if re.search(r'<script\b[^>]*\bsrc=|<link\b[^>]*rel="stylesheet"', markup, re.I):
        raise ValueError('Unbundled script or stylesheet')
    version = re.search(r'<html\b[^>]*data-version="([\d.]+)"', html)[1]
    names = set(EXTRAS)
    names.update(re.findall(r'assets/[\w./-]+\.(?:webp|png|mp3|jpg|bin)\b', html))
    data = {name: read(name) for name in sorted(names)}
    data['index.html'] = html.encode()
    return version, data


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory', type=Path, help='empty staging dist/ or existing dist/ for --check')
    parser.add_argument('--ref', default='HEAD', help='commit or release tag')
    parser.add_argument('--check', action='store_true', help='read only, compare every path and byte')
    args = parser.parse_args()
    commit = git('rev-parse', '--verify', '--end-of-options', args.ref + '^{commit}').decode().strip()
    version, files = bundle(commit)
    dest = args.directory
    if not args.check:
        dest.mkdir(parents=True, exist_ok=True)
        if any(dest.iterdir()):
            raise ValueError('Use an empty staging folder or pass --check')
        for name, data in files.items():
            path = dest / name
            path.parent.mkdir(parents=True, exist_ok=True)
            with path.open('xb') as out:
                out.write(data)
    actual = set()
    for path in dest.rglob('*'):
        if path.is_symlink():
            raise ValueError(f'Unexpected link {path}')
        if not path.is_dir():
            actual.add(path.relative_to(dest).as_posix())
    if actual != files.keys():
        raise ValueError(f'Different asset list {actual ^ files.keys()}')
    for name, data in files.items():
        if (dest / name).read_bytes() != data:
            raise ValueError(f'Different content in {name}')
    print('Verified', version, commit, len(files), 'static files')
    print(sha256(files['index.html']).hexdigest(), 'index.html')


if __name__ == '__main__':
    main()
