"""Export the six review images from the game's own 3D viewer canvases."""
from base64 import b64decode
from pathlib import Path
import argparse
import os
import sys

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests'))
import browser as fixture


def capture(bundle, out):
    out.mkdir(exist_ok=True, parents=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),
                                     args=['--enable-unsafe-swiftshader'])
        fixture.ENTRY += '?trial=26&focus=wall'
        page, errors = fixture.launch_page(browser, bundle.read_bytes())

        def export(name, view):
            data = page.evaluate("""id=>{
                avatar.render(1600)
                const canvas=el(id)
                return canvas.toDataURL('image/webp', .956)
            }""", view)
            assert data.startswith('data:image/webp;base64,')
            p = out / (name+'.webp')
            p.write_bytes(b64decode(data.split(',', 1)[1]))
            print(p.name, p.stat().st_size)

        export('wall', 'organView')
        page.click('#inspectHead')
        for k, label in enumerate(('skull', 'brain', 'orbit', 'optic', 'jaw'), 1):
            page.click('#headTabs button:nth-child('+str(k)+')')
            export(label, 'neuroView')
        assert page.evaluate('trial && !s.marks.length && !localStorage.length')
        assert not errors, errors
        browser.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('file', type=Path, nargs='?', default=ROOT/'dist'/'Undying.html')
    parser.add_argument('--out', type=Path, default=ROOT/'assets'/'review26')
    options = parser.parse_args()
    capture(options.file, options.out)
