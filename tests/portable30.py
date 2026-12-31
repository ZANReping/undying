"""Verify the packages, archive paths, checksums and local-only launcher."""
from base64 import b64encode
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile
import argparse
import json
import re
from portable29 import launch, request, check_browser, ROOT, RIGGED, GAME, FIT, GALLERY, SOURCE
from portable29 import GUIDE as HISTORY

LIGHT = 'Undying-R30-lite.zip'
FULL = 'Undying-R30.zip'
GUIDE = 'Undying-r30-preview.html'
SHEET = 'models/Undying-atelier-r30.glb'


def verify_native_sources(src):
    members = set(src.namelist())
    native = {p for p in members if p.startswith('native/')}
    assert {'native/'+p for p in (
        'project.godot', 'export_presets.cfg', 'main.gd', 'main.tscn', 'INSTALL.md',
        'undying.gdextension', 'tools/release.py', 'tools/setup.py', 'tools/build.py',
        'tools/apple.py', 'tools/xcode.py', 'tools/windows.py', 'tools/distribute.py',
        'core/bundle.py', 'core/solver.cpp', 'core/shoulders.inc', 'core/shadow.inc',
        'host/runtime.cpp', 'host/shared_fence.hpp', 'host/eagl.mm', 'gameplay/bundle.py',
        'ui/form.gd', 'ui/transfer.gd', 'progress.gd', 'tests/android_smoke.py'
    )} <= native
    assert 'tests/export_save.py' in members
    forbidden = ('.p12','.pfx','.jks','.keystore','.pass','.pem','.mobileprovision')
    assert not any(p.lower().endswith(forbidden) for p in members)
    for name in native:
        assert not name.startswith(('native/.godot/','native/bin/', 'native/runtime/'))
        assert not name.startswith(('native/build/', 'native/out/')) or name.endswith('/.gdignore')
        assert name != 'native/core/generated.inc'
        assert src.read(name) == (ROOT/name).read_bytes(), name


def confirm(folder, browser=False):
    paths = set()
    for line in (folder / 'SHA256SUMS.txt').read_text().splitlines():
        digest, name = line.split('  ')
        assert name not in paths and digest == sha256((folder / name).read_bytes()).hexdigest(), name
        paths.add(name)
    full = FULL in paths
    extras = {GUIDE, HISTORY, GALLERY, FIT}
    assert paths - {RIGGED} == extras | {GAME, LIGHT, SOURCE} | ({FULL, SHEET} if full else set())
    listing = (folder / 'index.html').read_text()
    assert not re.search(r'__[A-Z]+__', listing)
    assert set(re.findall(r'href="([^"]+)" download', listing)) == paths - extras | {'SHA256SUMS.txt'}
    assert all('href="'+name+'"' in listing for name in paths)
    if RIGGED in paths:
        raw = (folder / RIGGED).read_bytes()
        data = json.loads(raw[20:20+int.from_bytes(raw[12:16], 'little')])
        assert len(data['skins'][0]['joints']) == 97
    with ZipFile(folder / SOURCE) as src:
        assert src.testzip() is None
        if (ROOT/'native/project.godot').exists():
            verify_native_sources(src)
        # The illustrated guide must also work without the assets directory.
        guide = (folder / GUIDE).read_bytes()
        for style in ('knit', 'bear', 'shell'):
            for mode in range(5):
                card = f'assets/r30/{style}{mode}.webp'
                assert b'data:image/webp;base64,' + b64encode(src.read(card)) in guide, card
        assert b'Undying.html?trial=30&focus=coats&piece=' in guide
        assert b'Undying.html?trial=30&amp;focus=jewelry' in guide
        assert b'Undying.html?trial=30&amp;focus=skin' in guide
        assert {'jewelry.js','dressing.js','tests/jewelry.js','tests/dressing.cjs'} <= set(src.namelist())
        assert {'tests/coats.js', 'tests/cuffs.js', 'tests/coat-contact.js', 'tests/coat-folds.js',
                'tests/mobile-view.js', 'tests/coat-standby.js', 'coat-room.js', 'coat-pattern.js', 'coat.js', 'millinery.js', 'lacquer.js', 'woodland.js', 'interiors.js', 'atelier.js',
                'tools/build.py', 'tools/export-atelier.cjs', 'tests/portable30.py',
                'assets/r30/card-cellar.webp', 'changes-r30.html', 'tests/cap.py',
                'interior-contact.js', 'cue-bank.js', 'tools/action_foley.py', 'assets/action-r30.mp3',
                'tests/inner-walls.js', 'tests/skin-islands.js', 'tests/seat-contact.js',
                'assets/salon.webp', 'auricle.js', 'salon.js', 'salon-ui.js', 'posture.js',
                'comb-mesh.js', 'coiffe.js', 'lock-physics.js', 'tools/salon_tiles.py',
                'tests/brows.js', 'tests/salon.js', 'tests/salon.py', 'tests/postures.py',
                'tools/knee_sequence.py', 'assets/r30/flex-11.webp', 'tests/knee-motion.js',
                'tests/knees.js', 'tests/postures.js', 'tests/pelvic-wall.js',
                'tools/backup/release.py', 'tools/backup/restore.py',
                'assets/r30/whitebox.webp', 'assets/r30/card-whitebox.webp',
                'assets/r30/cloud.webp', 'assets/r30/cap-3.webp', 'assets/r30/pair-3.webp'} <= set(src.namelist())
        if 'kernels.js' in (ROOT / 'index.html').read_text():
            assert {'kernels.js', 'tools/mesh-kernels.c', 'tools/mesh-simd.c', 'tools/mesh-coat.c',
                    'tools/compile-kernels.py', 'assets/scan/motion.bin', 'tests/mesh-equivalence.py',
                    'tests/mesh-safety.js', 'tests/frame-browser.py', 'tests/frame-cost.js',
                    'tests/frame-clock.js', 'tests/material-browser.py'} <= set(src.namelist())
        for name in src.namelist():
            assert not name.startswith(('dist/', '/', '.')) and '..' not in Path(name).parts
            assert src.read(name) == (ROOT / name).read_bytes(), name
    print('OK sources, checksums and download targets', flush=True)
    for name in [LIGHT, FULL] if full else [LIGHT]:
        complete = name == FULL
        pages = {GAME, GUIDE} | ({HISTORY, FIT, GALLERY} if complete else set())
        with ZipFile(folder / name) as packed, TemporaryDirectory() as tmp:
            assert packed.testzip() is None
            members = set(packed.namelist())
            assert members >= pages | {'start.py', '开始游戏.txt', 'licenses/HUMANOIT-NOTICE.txt', 'licenses/THREE-LICENSE.txt', 'licenses/ACTION-SOUNDS.txt'}
            assert complete == ('使用说明.txt' in members) == (SHEET in members)
            assert packed.read('start.py') == (ROOT/'tools/portable/start.py').read_bytes()
            models = [m for m in members if m.endswith('.glb')]
            assert len(models) == (7 if complete else 0)
            for f in pages | set(models):
                assert packed.read(f) == (folder / f).read_bytes()
            root = Path(tmp)/'R30 离线'
            for f in pages | {'start.py'}:
                packed.extract(f, root)
            (root/'unrelated.txt').write_text('not a game resource')
            with launch(root) as url:
                for page in pages:
                    code, size, doc = request(url, '/'+page+'?trial=30&focus=scenes')
                    assert code == 200 and len(doc) == int(size) and doc == packed.read(page)
                for page in {GAME} | extras:
                    status, size, raw = request(url, '/'+page, 'HEAD')
                    assert raw == b'' and status == (200 if page in pages else 404)
                for other in ['/unrelated.txt', '/start.py', '/SHA256SUMS.txt', '/models/']:
                    assert request(url, other)[0] == 404
                assert request(url, '/', headers={'Host': 'example.invalid'})[0] == 400
                if browser:
                    check_browser(url, complete)
            print('OK', name, 'local launch and archive contents', flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory', type=Path, nargs='?', default=ROOT/'dist')
    parser.add_argument('--browser', action='store_true')
    opts = parser.parse_args()
    confirm(opts.directory.resolve(), opts.browser)
