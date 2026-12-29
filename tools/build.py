"""Build the standalone game, offline packages and download page."""
import argparse
import base64
from hashlib import sha256
import json
from pathlib import Path
import re
import subprocess
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
PORTABLE = ROOT / 'tools' / 'portable'
GAME = 'Undying.html'
GUIDE = 'Undying-r30-preview.html'
HISTORY = 'Undying-r29-preview.html'
COMPARE = 'Undying-fit.html'
GALLERY = 'gallery.html'
RIGGED = '123-Rigged-r29.glb'
LIGHT = 'Undying-R30-lite.zip'
FULL = 'Undying-R30.zip'
SOURCE = 'Undying-source.zip'


def write_text(path, value):
    # Keep byte-identical HTML on Windows and Unix.
    with tempfile.TemporaryDirectory(dir=path.parent) as tmp:
        file = Path(tmp) / path.name
        file.write_bytes(value.encode('utf-8'))
        file.replace(path)


def package(dest, entries):
    # A failed export must not leave a partially written download.
    with tempfile.TemporaryDirectory(dir=dest.parent) as tmp:
        staged = Path(tmp) / dest.name
        with zipfile.ZipFile(staged, 'w', zipfile.ZIP_DEFLATED) as out:
            for path, name in entries:
                out.write(path, name)
        with zipfile.ZipFile(staged) as packed:
            if packed.testzip() is not None:
                raise RuntimeError('Archive integrity check failed: ' + dest.name)
            count = len(packed.namelist())
        staged.replace(dest)
    print(f'{count} files in {dest} ({dest.stat().st_size:,} bytes)')


def game_files(dest):
    yield dest / GAME, GAME
    yield dest / GUIDE, GUIDE
    for name in ('start.py', '开始游戏.txt'):
        yield PORTABLE / name, name
    for name in ('HUMANOIT-NOTICE.txt', 'THREE-LICENSE.txt', 'ACTION-SOUNDS.txt'):
        yield ROOT / name, 'licenses/' + name


def compare_page():
    frames = {}
    for style in ('classic', 'denim', 'gym'):
        for pose in ('0', '1'):
            key = style + pose
            frames[key] = [
                'data:image/png;base64,' + base64.b64encode(
                    (PORTABLE / variant / (key + '.png')).read_bytes()).decode('ascii')
                for variant in ('before', 'render')
            ]
    template = (PORTABLE / 'fit.html').read_text(encoding='utf-8')
    return template.replace('__SHOTS__', json.dumps(frames, separators=(',', ':')))


def download_page(dest, full, rigged=False):
    files = [
        (LIGHT, 'lite', 'ZIP', '轻量包', '含完整游戏、新版实机指南和启动说明，适合手机下载。'),
        (GAME, '', 'HTML', '单文件游戏', '已内嵌游戏所需的全部模型和素材。'),
    ]
    if full:
        files.append((FULL, 'zip', 'ZIP', '完整便携包', '含游戏、动作对照、实机指南、试穿对比和 7 份可编辑的 GLB 模型。'))
    files.append((SOURCE, 'src', 'SRC', '开发工程', '含网页版和原生客户端源码、模型数据、素材、构建工具和测试。'))
    if rigged:
        files.append((RIGGED, 'src', 'GLB', '可动角色模型', '97 根骨骼，含收掌、伸趾、蜷趾、分趾和踝部落下动作。独立下载。'))
    if full:
        files.append(('models/Undying-atelier-r30.glb', 'src', 'GLB', '衣橱模型', '3 件外套、17 件头饰和 20 枚甲片。外套含 22 个袖长和拉链形态键。'))
    rows = []
    for name, css, badge, title, detail in files:
        size = (dest / name).stat().st_size / 1_000_000
        rows.append(
            f'<a class="row" href="{name}" download="{Path(name).name}"><span class="type {css}">{badge}</span>'
            f'<div><b>{title}</b><p>{detail}</p></div><span class="size">{size:.1f} MB</span>'
            '<svg aria-hidden="true"><use href="#down"/></svg></a>')
    template = (PORTABLE / 'downloads.html').read_text(encoding='utf-8')
    # The default project server also serves the smaller, streamed build.
    entry = '../' if dest == ROOT / 'dist' else GAME
    page = template.replace('__GAME__', entry).replace('__DOWNLOADS__', '\n'.join(rows))
    names = [f[0] for f in files] + [GUIDE, HISTORY, COMPARE, GALLERY]
    hashes = ''.join(sha256((dest / name).read_bytes()).hexdigest() + '  ' + name + '\n'
                     for name in names)
    write_text(dest / 'SHA256SUMS.txt', hashes)
    write_text(dest / 'index.html', page)


def source_files(dest):
    for path in sorted(ROOT.rglob('*')):
        relative = path.relative_to(ROOT)
        if dest in path.parents or not path.is_file() or path.is_symlink():
            continue
        if path.suffix.lower() in ('.p12', '.pfx', '.jks', '.keystore', '.pass', '.pem', '.mobileprovision'):
            continue
        if relative.parts[0] == 'native':
            # Only portable sources and checked-in assets. In particular the
            # private SDK, signing credentials, native libraries and caches
            # must never follow a developer into the public source archive.
            parts = relative.parts[1:]
            if parts[0] in ('out','build','bin','runtime','.godot') and parts[1:] != ('.gdignore',):
                continue
            if any(n.startswith('.') or n=='__pycache__' for n in parts[:-1]):
                continue
            allowed={'.js','.gd','.uid','.txt','.py','.import','.webp','.cpp','.inc','.hpp','.md',
                     '.tscn','.svg','.mm','.h','.godot','.gdshader','.gdextension','.c','.sh'}
            if path.name == 'generated.inc':
                continue
            if path.suffix in allowed or path.name in ('.gdignore','.gitignore','export_presets.cfg','profile.json'):
                yield path, relative.as_posix()
            continue
        if any(name.startswith('.') for name in relative.parts):
            continue
        if len(relative.parts) > 1 and relative.parts[0] not in ('assets', 'tools', 'tests'):
            continue
        if path.suffix not in ('.pyc', '.zip') and path.name != GAME:
            yield path, relative.as_posix()


def bundle(dest, *, game_only=False):
    dest.mkdir(parents=True, exist_ok=True)
    read = lambda name: (ROOT / name).read_text(encoding='utf-8')
    from web_assets import build as check_web
    check_web(verify=True)
    html = read('index.html')
    start = html.index('<!-- scan:start -->')
    end = html.index('<!-- scan:end -->', start) + len('<!-- scan:end -->')
    data = ''.join('<script src="' + name + '.js"></script>\n'
                   for name in ('rigdata', 'refinements', 'loddata'))
    html = html[:start] + data + html[end:]
    # The standalone file embeds the same sources as the versioned web page.
    html = re.sub(r'<link rel="stylesheet" href="(style|hud)\.css(?:\?v=\d+)?">',
                  lambda m: '<style>' + read(m[1]+'.css') + '</style>', html)
    html = re.sub(r'<script src="([\w.\-]+\.js)(?:\?v=\d+)?"></script>',
                  lambda m: '<script>' + read(m[1]) + '</script>', html)
    # The web version defers the small action bank. A file:// launch must
    # never depend on a decoder being able to fetch local or remote URLs.
    bank = (ROOT / 'assets/action-r30.mp3').read_bytes()
    url = 'assets/action-r30.mp3?v=' + sha256(bank).hexdigest()[:12]
    if html.count(url) != 1:
        raise RuntimeError('Mismatched cue-bank.js and assets/action-r30.mp3')
    html = html.replace(url, 'data:audio/mpeg;base64,' + base64.b64encode(bank).decode('ascii'))
    for asset in sorted((ROOT / 'assets').iterdir()) + sorted((ROOT / 'assets' / 'r30').glob('card-*.webp')):
        if not asset.is_file() or asset.suffix not in ('.png', '.webp'):
            continue
        uri = 'data:image/' + asset.suffix[1:] + ';base64,'
        uri += base64.b64encode(asset.read_bytes()).decode('ascii')
        html = html.replace(asset.relative_to(ROOT).as_posix(), uri)
    if re.search(r'<script\s+src=|<link rel="stylesheet"|[\x27"]assets/', html):
        raise RuntimeError('Unbundled assets')
    page = dest / GAME
    write_text(page, html)
    if game_only:
        print(f'{page} ({page.stat().st_size:,} bytes)')
        return

    # Keep the review directory beside the game. It can be opened
    # offline and all trial links target the same standalone build.
    for source, target in [('changes-r30.html', GUIDE), ('changes-r29.html', HISTORY)]:
        preview = read(source).replace('index.html', GAME)
        for name in set(re.findall(r'assets/[a-zA-Z0-9/_-]+\.webp', preview)):
            image = base64.b64encode((ROOT / name).read_bytes()).decode('ascii')
            preview = preview.replace(name, 'data:image/webp;base64,' + image)
        if 'assets/' in preview:
            raise RuntimeError('Unbundled preview asset in '+source)
        write_text(dest / target, preview)
    write_text(dest / COMPARE, compare_page())
    gallery = read(GALLERY).replace('index.html', GAME).replace('changes-r29.html', HISTORY)
    def embed(match):
        path = ROOT / match.group()
        mime = 'jpeg' if path.suffix == '.jpg' else 'webp'
        return 'data:image/' + mime + ';base64,' + base64.b64encode(path.read_bytes()).decode('ascii')
    gallery = re.sub(r'assets/r29/[a-zA-Z0-9/_.-]+\.(?:webp|jpg)', embed, gallery)
    if 'assets/' in gallery:
        raise RuntimeError('Unbundled gallery asset')
    write_text(dest / GALLERY, gallery)
    package(dest / LIGHT, game_files(dest))
    package(dest / SOURCE, source_files(dest))
    print(f'{page} ({page.stat().st_size:,} bytes)')


def release(dest):
    """Build the portable edition with separately editable glTF models."""
    models = dest / 'models'
    models.mkdir(exist_ok=True)
    names = ['Undying-anatomy-r29.glb', 'Undying-anatomy-r29-sailor.glb',
             'Undying-head-r29.glb', 'Undying-eye-section-r29.glb',
             'Undying-footwear-r29.glb', 'Undying-instruments-r29.glb',
             'Undying-atelier-r30.glb']
    for file, mode in zip(names[:2], (['--fitted'], [])):
        subprocess.run(['node', 'tools/export-organs.cjs', str(models/file), '--wall', *mode],
                       cwd=ROOT, check=True)
    subprocess.run(['node', 'tools/export-neuro.cjs', str(models)], cwd=ROOT, check=True)
    subprocess.run(['node', 'tools/export-footwear.cjs', str(models/names[4])], cwd=ROOT, check=True)
    subprocess.run(['node', 'tools/export-instruments.cjs', str(models/names[5])], cwd=ROOT, check=True)
    subprocess.run(['node', 'tools/export-atelier.cjs', str(models/names[6])], cwd=ROOT, check=True)
    package(dest / FULL, [
        *game_files(dest), (dest / HISTORY, HISTORY), (dest / COMPARE, COMPARE),
        (dest / GALLERY, GALLERY), (ROOT / '使用说明.txt', '使用说明.txt'),
        *((models / name, 'models/' + name) for name in names),
    ])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', nargs='?', type=Path, default=ROOT / 'dist')
    kind = parser.add_mutually_exclusive_group()
    kind.add_argument('--game-only', action='store_true', help='Build just the standalone game for local tests.')
    kind.add_argument('--release', action='store_true', help='Include the portable ZIP with seven GLB files (requires Node.js).')
    parser.add_argument('--rigged', type=Path, help='Offer an exported 97-joint GLB as a separate download.')
    options = parser.parse_args()
    if options.rigged and options.game_only:
        parser.error('--rigged requires the downloads page')
    output = options.output.resolve()
    if not options.game_only and (output == ROOT or output in ROOT.parents):
        parser.error('Choose a separate output directory to keep project files intact.')
    bundle(output, game_only=options.game_only)
    if options.release:
        release(output)
    if not options.game_only:
        if options.rigged:
            # Export is optional so that routine builds need no Blender.
            model = options.rigged.read_bytes()
            size = int.from_bytes(model[12:16], 'little')
            if model[:4] != b'glTF' or model[16:20] != b'JSON' or len(model) != int.from_bytes(model[8:12], 'little'):
                parser.error('Expected a complete binary glTF file')
            data = json.loads(model[20:20+size])
            if not any(len(s['joints']) == 97 for s in data.get('skins', [])):
                parser.error('Expected the R29 skeleton')
            if options.rigged.resolve() != output / RIGGED:
                with tempfile.TemporaryDirectory(dir=output) as tmp:
                    path = Path(tmp) / RIGGED
                    path.write_bytes(model)
                    path.replace(output / RIGGED)
        download_page(output, options.release, bool(options.rigged))
