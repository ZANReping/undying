"""Check R26 navigation, breakpoints, images and the portable preview page."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import argparse
import os
from urllib.parse import parse_qs, urlparse


ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('file', type=Path, nargs='?', default=ROOT/'changes-r26.html')
parser.add_argument('--out', type=Path)
args = parser.parse_args()
online = args.file.name == 'changes-r26.html'
base = 'http://localhost:3000/'
game = base + ('index.html' if online else 'Undying.html')


def route(r):
    url = r.request.url
    if url == base + args.file.name:
        return r.fulfill(content_type='text/html; charset=utf-8', body=args.file.read_bytes())
    if online and url.startswith(base+'assets/') and url.endswith('.webp'):
        path = (ROOT/url[len(base):]).resolve()
        assert path.is_relative_to(ROOT/'assets')
        return r.fulfill(path=path, content_type='image/webp')
    errors.append('unexpected request '+url[:96])
    return r.abort()


def focus(href):
    assert href.split('?')[0] == game
    args = parse_qs(urlparse(href).query)
    assert args['trial'] == ['26']
    return args['focus'][0]


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
    for w, h in [(1320, 850), (860, 810), (731, 850), (390, 844), (320, 640)]:
        errors = []
        page = browser.new_page(viewport=dict(width=w, height=h), has_touch=w<500,
                                is_mobile=w<500, service_workers='block')
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.route('**/*', route)
        page.goto(base+args.file.name)
        ev = page.evaluate
        ev("Promise.all([...document.images].map(x=>x.decode())).then(()=>true)")
        assert ev('!localStorage.length && [...document.images].every(x=>x.naturalWidth>650)')
        assert ev("document.querySelector('header a').href")==game
        assert set(map(focus, ev("Array.from(document.querySelectorAll('.tools a'),x=>x.href)"))) == {
            'leg', 'training', 'chest', 'fire', 'cloth', 'hair'}
        for i, key in enumerate(['wall', 'skull', 'brain', 'orbit', 'optic', 'jaw']):
            sel = '#models button:nth-child('+str(i+1)+')'
            (page.tap if w<500 else page.click)(sel)
            a, b = ev('[get("view").href,get("play").href]')
            assert focus(a) == key and focus(b) == ['chest','cranium','cranium','eyes','globe','bite'][i]
            assert ev("""i=>tabs[i].ariaPressed==='true'&&!shots[i].hidden&&
                document.querySelectorAll('figure img:not([hidden])').length===1""", i)
            assert ev('document.documentElement.scrollWidth<=innerWidth')
            assert ev("""Array.from(document.querySelectorAll('a,button')).every(x=>
                x.scrollWidth<=x.clientWidth+1 && x.getBoundingClientRect().height>=32)"""), (w,key)
            if args.out and i==0:
                args.out.mkdir(exist_ok=True, parents=True)
                page.screenshot(path=args.out/('review-'+str(w)+'.png'), full_page=True)
        page.keyboard.press('ArrowRight')
        assert focus(ev('get("view").href')) == 'wall'
        assert not errors,errors
        page.close()
        print('OK', w, 'six views, all trials and progress-free preview')
    browser.close()
