"""Start the two bundled pages from the release ZIP with networking disabled."""
import argparse
import os
from pathlib import Path
from zipfile import ZipFile

from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parents[1]
BASE = 'http://localhost:3000/'
GAME = BASE + 'Undying.html'
PREVIEW = BASE + 'Undying-r26-preview.html'


def read_pages(archive):
    with ZipFile(archive) as packed:
        assert packed.testzip() is None
        assert {'使用说明.txt', 'licenses/HUMANOIT-NOTICE.txt', 'licenses/THREE-LICENSE.txt',
                'models/Undying-anatomy-r26.glb', 'models/Undying-anatomy-r26-sailor.glb',
                'models/Undying-head-r26.glb', 'models/Undying-eye-section-r26.glb'
                }.issubset(packed.namelist())
        return {link: packed.read(link.removeprefix(BASE)) for link in (GAME, PREVIEW)}


def exercise(browser, pages):
    errors = []

    def local(route):
        url = route.request.url.split('?')[0]
        if url in pages:
            return route.fulfill(content_type='text/html; charset=utf-8', body=pages[url])
        errors.append('Resource outside the two portable pages ' + url[:100])
        return route.abort()

    page = browser.new_page(is_mobile=True, has_touch=True, viewport=dict(width=390, height=844),
                            service_workers='block', offline=True)
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('**/*', local)
    # Render the initial frame on every load. A running simulation would
    # make before/after save comparisons depend on the host's frame time.
    page.add_init_script("""{
        const frame=window.requestAnimationFrame.bind(window)
        window.requestAnimationFrame=f=>f.name==='animate'?0:frame(f)
    }""")
    page.set_default_timeout(100000)
    ev = page.evaluate

    def ready():
        page.wait_for_url(GAME+'*')
        page.wait_for_function('()=>window.wardLoader?.failed || (typeof ready!=="undefined" && ready)')
        assert ev('ready&&!wardLoader.failed'), errors
        assert not errors, errors

    page.goto(PREVIEW)
    page.tap('header a')
    ready()
    assert ev('!trial && s.coins===0 && !s.folded')
    page.tap('#toolFold')
    ev('s.coins=321;save()')
    before = ev("localStorage.getItem('undying-v2')")
    assert ev('s.folded && s.coins===321') and before

    page.goto(PREVIEW)
    page.tap('#play')
    ready()
    assert ev("""trial && s.outfit==='sailor' && s.blade===3 && !s.marks.length &&
                 !s.folded && !s.coins""")
    assert before == ev("localStorage.getItem('undying-v2')")
    print('OK portable start and isolated chest trial')

    page.goto(PREVIEW)
    page.tap('a[href*="focus=training"]')
    ready()
    assert ev('trial && s.coins===25000')
    page.tap('#course-health .tierBuy')
    assert ev('s.health===140 && vitalCap("health")===140')
    page.tap('#close')
    page.tap('#toolFold')
    page.tap('#toolFold')
    page.tap('#settings')
    assert before == ev("localStorage.getItem('undying-v2')")
    page.get_by_text("返回正常游戏", exact=True).tap()
    page.wait_for_url(GAME)
    ready()
    assert ev("""!trial && s.coins===321 && s.folded &&
                 s.health===100 && vitalCap('health')===100""")
    assert not errors, errors
    print('OK training trial, stored coins, drawer and limits restored without network access')
    page.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive', type=Path, nargs='?', default=ROOT/'dist/Undying-R26.zip')
    pages = read_pages(parser.parse_args().archive)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),
                                     args=['--enable-unsafe-swiftshader'])
        exercise(browser, pages)
        browser.close()

