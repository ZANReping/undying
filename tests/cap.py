"""Preview, buy, recolour and reload a newsboy cap on mouse and touch."""
from pathlib import Path
import argparse
import os

from playwright.sync_api import sync_playwright
from atelier import Viewer
from browser import launch_page, ROOT


def exercise(browser, document, phone):
    page, errors = launch_page(browser, document, touch_gl=phone)
    viewer = Viewer(page, phone)
    call, tap, ev = viewer.call, viewer.tap, viewer.ev
    choose = '.headCards [value=cloud]'

    def tone(i):
        tap(f'[data-cap-style="{i}"]')
        assert call(f"el('capStyles').children[{i}].getAttribute('aria-pressed')==='true'")

    ev("s.coins=2650;hud();save()")
    saved = call("localStorage.getItem(key)")
    tap('#wardrobe')
    tap('#useHead')
    tap(choose)
    tone(3)
    viewer.frame()
    assert call("el('dressView').cloudPreview===3 && !s.headwear.owned.includes('cloud')")
    assert call("s.headwear.cloudTone===0 && s.coins===2650")
    tap('#cancelHead')
    assert call("el('capStyles').hidden && !el('dressView').headPreview")
    assert call("localStorage.getItem(key)") == saved
    tap(choose)
    tone(1)
    tap('#buyHead')
    viewer.frame()
    assert call("s.coins===1990 && s.headwear.cloudTone===1 && !el('hatMount').hidden")
    ev("""el('hat-roll').value=14;el('hat-roll').dispatchEvent(new Event('input'))""")
    for i in [0, 2, 1, 3]:
        tone(i)
        assert call(f"s.coins===1990 && s.headwear.cloudTone==={i} && s.headwear.mounts.cloud.roll===14")
    assert call("JSON.parse(localStorage.getItem(key)).headwear.cloudTone===3")
    print('OK four finishes, preview cancellation and a single charge', phone, flush=True)
    sizes = ([(320,480), (320,540), (320,568), (360,720), (360,740), (390,844), (740,360), (844,390)] if phone
             else [(844,740), (1000,780), (1320,900)])
    for w, h in sizes:
        page.set_viewport_size(dict(width=w, height=h))
        viewer.fit()
        box = ev("""const r=el('capStyles'),a=Array.from(r.children)
            return [document.documentElement.scrollWidth-innerWidth,r.scrollWidth-r.clientWidth,
                    Math.max(...a.map(b=>b.scrollWidth-b.clientWidth)),
                    Math.min(...a.map(b=>b.clientHeight))]""")
        assert max(box[:3]) <= 1 and box[3] >= 26, (w,h,box)
    page.set_viewport_size(dict(width=390,height=844) if phone else dict(width=1320,height=900))
    tap('[data-hats=extra]')
    tap('.headCards [value=headphones]')
    tap('#buyHead')
    viewer.frame()
    assert call("avatar.headwear.get('headphones').band.hat==='cloud' && s.coins===1450")
    tap('#finishFit')
    page.reload()
    page.wait_for_function("window.wardLoader?.failed || typeof ready!=='undefined' && ready")
    assert call("ready && s.headwear.cloudTone===3 && s.headwear.mounts.cloud.roll===14")
    assert call("s.headwear.worn.includes('cloud') && s.coins===1450")
    tap('#wardrobe')
    tap('#useHead')
    tap('[data-hats=hat]')
    assert call("el('capStyles').children[3].getAttribute('aria-pressed')==='true'")
    tone(1)
    tap('#resetFit')
    assert call("s.headwear.cloudTone===3 && s.coins===1450")
    tap(choose)
    assert call("!s.headwear.worn.includes('cloud') && el('capStyles').hidden")
    tap(choose)
    assert call("s.headwear.worn.includes('cloud') && s.headwear.cloudTone===3 && s.coins===1450")
    assert not errors, errors
    print('OK', len(sizes), 'viewports, headphones, saved finish, undo and rewear', phone)
    page.close()


if __name__ == '__main__':
    cmd = argparse.ArgumentParser(description=__doc__)
    cmd.add_argument('document', type=Path, nargs='?', default=ROOT/'dist'/'Undying.html')
    cmd.add_argument('--desktop', action='store_true')
    args = cmd.parse_args()
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'), headless=True,
                               args=['--enable-unsafe-swiftshader', '--disable-dev-shm-usage'])
        exercise(b, args.document.read_bytes(), not args.desktop)
        b.close()
