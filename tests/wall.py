"""Check the wall study, rib restoration and the real WebGL shader offline."""
import argparse
import os
from pathlib import Path

from playwright.sync_api import sync_playwright
import browser as fixture


def check(browser, data, phone, out):
    previous = fixture.ENTRY
    try:
        fixture.ENTRY += '?trial=25&focus=wall'
        page, errors = fixture.launch_page(browser, data, touch_gl=phone)
    finally:
        fixture.ENTRY = previous
    ev = page.evaluate
    assert not errors, errors

    def activate(selector):
        item = page.locator(selector)
        if phone:
            item.tap()
        else:
            item.click()

    def render():
        ev("()=>{avatar.render(1200);return true}")

    def image(label):
        if out:
            out.mkdir(exist_ok=True, parents=True)
            name = ('phone' if phone else 'desktop') + '-' + label + '.png'
            page.locator('#organPanel').screenshot(path=out / name)

    page.wait_for_selector('#wallTools:visible')
    render()
    image('study')
    assert ev("""()=>{
      const w=avatar.patient.organs.wall
      return w.layers.length===4&&w.layers.every(l=>l.mesh.visible||l.section?.mesh.visible)&&w.display.visible&&
        organFocus.wall.shown===15&&s.marks.length===0&&
        el('organPanel').scrollWidth<=el('organPanel').clientWidth+1
    }""")
    ev("s.detail=false")
    activate('#wallTab')
    render()
    assert ev('avatar.patient.organs.wall.layers.every(l=>!(l.mesh.visible?l:l.section).mesh.material.userData.wallDetail.value)')
    assert ev("""el('wallKeys').firstChild.style.getPropertyValue('--swatch')===wallMuted[0]""")
    image('muted')
    ev("s.detail=true")
    activate('#wallTab')
    render()
    assert ev('avatar.patient.organs.wall.layers.every(l=>(l.mesh.visible?l:l.section).mesh.material.userData.wallDetail.value===1)')
    activate('#wallKeys button:nth-child(4)')
    render()
    assert ev("!avatar.patient.organs.wall.layers[3].section.mesh.visible")
    ev("()=>{el('wallSpread').value=0;el('wallSpread').oninput()}")
    activate('#organHome')
    render()
    image('deep')
    assert ev("organFocus.wall.spread===0&&organFocus.yaw===0&&avatar.patient.organs.wall.layers.every(l=>l.mesh.position.z===0)")
    activate('#wallAll')
    activate('#organZones button:first-child')
    render()
    assert ev("!organFocus.wall&&!avatar.patient.organs.wall.display.visible&&organFocus.cage===0&&!organFocus.visibleParts")
    activate('#ribsMode button:nth-child(2)')
    activate('#wallTab')
    render()
    activate('#organZones button:nth-child(2)')
    render()
    assert ev("organFocus.cage===1&&organFocus.zone===1&&!avatar.patient.organs.wall.display.visible")
    assert not errors, errors
    print('OK', 'phone' if phone else 'desktop', 'study, toggles, depth, restored cage')
    page.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('file', nargs='?', type=Path, default=fixture.ROOT / 'dist' / 'Undying.html')
    parser.add_argument('--out', type=Path)
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),
                                     args=['--enable-unsafe-swiftshader'])
        for touch in (True, False):
            check(browser, args.file.read_bytes(), touch, args.out)
        browser.close()
