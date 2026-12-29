"""Bake the live yarn shader into portable RGBA base-colour maps.

Run once after editing hosiery.js or the default cuff heights, before
tools/build.py --release. Serving or playing the game needs no baked socks.
"""
from pathlib import Path
import base64
import os
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).parent
dest = HERE / 'yarn'
dest.mkdir(exist_ok=True)

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),
                                 args=['--enable-unsafe-swiftshader'])
    page = browser.new_page(offline=True)
    for name in ['three.min.js', 'wardrobe.js', 'hosiery.js']:
        page.add_script_tag(path=str(ROOT / name))
    page.add_script_tag(path=str(HERE / 'bake-socks.js'))
    for name in page.evaluate('Object.keys(swatchBook)'):
        image = page.evaluate('bakeYarn', name)
        raw = base64.b64decode(image.split(',')[1])
        assert raw.startswith(b'\x89PNG') and len(raw) > 3000
        (dest / (name + '.png')).write_bytes(raw)
        print(name, len(raw))
    browser.close()
