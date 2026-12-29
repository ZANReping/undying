"""Check the R29 archives and run their real loopback launcher, without a public server."""
import argparse
from contextlib import contextmanager
from hashlib import sha256
from http.client import HTTPConnection
import os
from pathlib import Path
import re
import subprocess
import sys
from tempfile import TemporaryDirectory
from zipfile import ZipFile


ROOT = Path(__file__).resolve().parents[1]
GAME = 'Undying.html'
GUIDE = 'Undying-r29-preview.html'
FIT = 'Undying-fit.html'
GALLERY = 'gallery.html'
RIGGED = '123-Rigged-r29.glb'
LIGHT = 'Undying-R29-lite.zip'
FULL = 'Undying-R29.zip'
SOURCE = 'Undying-source.zip'


def release_files(folder):
    listing = (folder / 'index.html').read_text(encoding='utf-8')
    manifest = (folder / 'SHA256SUMS.txt').read_text(encoding='utf-8')
    files = set()
    for line in manifest.splitlines():
        checksum, name = line.split('  ')
        assert sha256((folder / name).read_bytes()).hexdigest() == checksum, name
        files.add(name)
    assert files - {RIGGED} in ({LIGHT, SOURCE, GAME, FIT, GUIDE, GALLERY},
                               {LIGHT, SOURCE, GAME, FIT, GUIDE, GALLERY, FULL})
    if RIGGED in files:
        import json
        blob = (folder / RIGGED).read_bytes()
        assert blob[:4] == b'glTF' and int.from_bytes(blob[8:12], 'little') == len(blob)
        gltf = json.loads(blob[20:20 + int.from_bytes(blob[12:16], 'little')])
        assert len(gltf['skins'][0]['joints']) == 97
        names = {anim['name'] for anim in gltf['animations']}
        assert {'Hands_Cup','Toes_Curl','Toes_Spread','Toes_Extend','Ankle_Release'} <= names
    downloads = set(re.findall(r'href="([^"]+)" download', listing))
    assert downloads == files - {FIT, GUIDE, GALLERY} | {'SHA256SUMS.txt'}, downloads
    assert '__DOWNLOADS__' not in listing and '__GAME__' not in listing
    assert all(f'href="{name}"' in listing for name in files)
    with ZipFile(folder / SOURCE) as archive:
        assert archive.testzip() is None
        assert {'tools/portable/fit.html', 'tools/portable/downloads.html',
                'tools/portable/start.py', 'tests/portable29.py'}.issubset(archive.namelist())
        assert not any(name.startswith('dist/') for name in archive.namelist())
        for name in archive.namelist():
            assert archive.read(name) == (ROOT / name).read_bytes(), name
    print('OK source, checksums and download targets')
    return files


@contextmanager
def launch(folder):
    # Launch from another directory to catch accidental dependencies on cwd.
    process = subprocess.Popen(
        [sys.executable, '-B', '-X', 'utf8', '-u', str(folder / 'start.py'),
         '--port', '0', '--no-browser'], cwd=folder.parent, stdout=subprocess.PIPE,
        encoding='utf-8')
    try:
        url = process.stdout.readline().strip().split()[-1]
        assert re.fullmatch(r'http://127\.0\.0\.1:[0-9]+/', url), url
        yield url
    finally:
        process.terminate()
        process.wait(timeout=8)
        process.stdout.close()


def request(url, path, method='GET', headers=None):
    port = int(url.rstrip('/').rsplit(':', 1)[1])
    conn = HTTPConnection('127.0.0.1', port, timeout=12)
    try:
        conn.request(method, path, headers=headers or {})
        resp = conn.getresponse()
        return resp.status, resp.getheader('Content-Length'), resp.read()
    finally:
        conn.close()


def check_browser(url, full):
    from playwright.sync_api import sync_playwright
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),
                                     args=['--enable-unsafe-swiftshader'])
        page = browser.new_page(is_mobile=True, has_touch=True, service_workers='block',
                                viewport=dict(width=390, height=844))
        page.set_default_timeout(120000)
        errors = []
        page.on('pageerror', lambda err: errors.append(str(err)))
        page.on('console', lambda m: errors.append(m.text[:200]) if m.type == 'error' else None)

        def only_here(route):
            if route.request.url.startswith(url):
                return route.continue_()
            errors.append(route.request.url[:80])
            return route.abort()

        page.route('**/*', only_here)
        page.add_init_script("""{
            const frame=window.requestAnimationFrame.bind(window)
            window.requestAnimationFrame=f=>f.name==='animate'?0:frame(f)
        }""")
        if full:
            page.goto(url + GALLERY)
            assert page.evaluate("groups.map(g=>g[1].length)") == [5,6,7,7]
            page.tap('#switch')
            page.evaluate("document.getElementById('shot').decode()")
            assert page.evaluate("!bones && document.getElementById('shot').naturalWidth===740")
            page.goto(url + FIT)
            page.tap('[data-look="denim"]')
            page.tap('[data-pose="1"]')
            page.tap('[data-value="0"]')
            page.evaluate('async()=>Promise.all([...document.images].map(i=>i.decode()))')
            assert page.evaluate("document.images.length===2 && document.getElementById('split').value==='0'")
            page.goto(url + GUIDE)
            assert page.evaluate("scenes.length===37 && ['hand','foot'].every(k=>cards.includes(k))")
            page.locator('header a').tap()
            page.wait_for_url(url + GAME)
        else:
            page.goto(url)
        page.wait_for_function("wardLoader.failed || (typeof ready!=='undefined' && ready)")
        assert page.evaluate("ready&&!wardLoader.failed&&!trial&&avatar.patient.mesh.name==='123.glb'"), errors
        page.tap('#wardrobe')
        assert page.evaluate("dialog.open && !!el('dressView') && s.outfit==='sailor'")
        page.tap('#finishFit')
        assert not page.evaluate('dialog.open')
        page.tap('#toolFold')
        page.reload()
        page.wait_for_function("wardLoader.failed || (typeof ready!=='undefined' && ready)")
        assert page.evaluate("ready && !wardLoader.failed && s.folded")
        assert not errors, errors
        browser.close()
    print('OK mobile WebGL, wardrobe and saved drawer state')


def run(folder, browser):
    files = release_files(folder)
    for name in (LIGHT, FULL):
        if name not in files:
            continue
        full = name == FULL
        with TemporaryDirectory() as work, ZipFile(folder / name) as archive:
            assert archive.testzip() is None
            members = set(archive.namelist())
            assert {'licenses/THREE-LICENSE.txt', 'licenses/HUMANOIT-NOTICE.txt',
                    '开始游戏.txt', 'start.py', GAME}.issubset(members)
            models = [file for file in members if file.endswith('.glb')]
            assert len(models) == (6 if full else 0)
            for model in models:
                assert archive.read(model) == (folder / model).read_bytes()
            assert archive.read('start.py') == (ROOT / 'tools/portable/start.py').read_bytes()
            assert (FIT in members) == (GUIDE in members) == (GALLERY in members) == full
            unpacked = Path(work) / 'R29 离线'
            for file in [GAME, 'start.py'] + ([FIT, GUIDE, GALLERY] if full else []):
                archive.extract(file, unpacked)
            (unpacked / 'unrelated.txt').write_text('private')
            with launch(unpacked) as url:
                for path in ['/', '/' + GAME + '?trial=29&focus=wardrobe']:
                    status, size, raw = request(url, path)
                    assert status == 200 and len(raw) == int(size)
                    assert raw == (folder / GAME).read_bytes()
                for file in (FIT, GUIDE, GALLERY):
                    status, size, raw = request(url, '/' + file, 'HEAD')
                    assert raw == b'' and status == (200 if full else 404)
                    if full:
                        assert int(size) == (folder / file).stat().st_size
                        assert (unpacked / file).read_bytes() == (folder / file).read_bytes()
                for path in ['/start.py', '/unrelated.txt', '/models/', '/SHA256SUMS.txt']:
                    assert request(url, path)[0] == 404
                assert request(url, '/', headers={'Host': 'example.invalid'})[0] == 400
                print('OK', name, 'launcher and file boundaries')
                if browser:
                    check_browser(url, full)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', nargs='?', type=Path, default=ROOT / 'dist')
    parser.add_argument('--browser', action='store_true', help='Also check Chromium touch and rendering')
    args = parser.parse_args()
    run(args.output.resolve(), args.browser)
