"""Play an offline build with real pointer/touch controls, including save & reload."""
import argparse
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
from browser import launch_page, ROOT


def check(page, mobile):
    ev = page.evaluate
    def hit(selector):
        button = page.locator(selector)
        button.tap() if mobile else button.click()
    def choose(key, value):
        hit(f'.salon:not([hidden]) [data-{key}="{value}"]')
    def meter(key, value):
        item = page.locator(f'.salon:not([hidden]) [data-meter="{key}"]')
        item.fill(str(value))
        item.dispatch_event('change')
    def frame():
        return ev("""()=>{avatar.render(window.tickClock+=168);return avatar.patient.hair.visible}""")
    ev("()=>{window.tickClock=2611;s.sound=s.motion=false}")
    hit('#character')
    assert not page.locator('#useSets').count()
    hit('#useHair')
    choose('card', 'line')
    choose('section', 1)
    choose('side', 1)
    choose('card', 'plait')
    choose('side', 2)
    choose('card', 'curl')
    meter('flow', 66)
    choose('section', 2)
    choose('card', 'wave')
    meter('length', 127)
    choose('section', 3)
    choose('zone', 0)
    choose('well', '#405789')
    choose('tone', 1)
    choose('zone', 5)
    choose('well', '#eb8d92')
    assert frame()
    assert ev('s.visage.hair.map(p=>p.cut)') == ['line','plait','curl','wave']
    assert ev('s.visage.hair.map(p=>p.tip)') == ['','','','#eb8d92']
    assert ev('s.visage.hair[2].flow')==66
    assert ev('avatar.patient.hair.extra.mesh.visible')
    print('OK  four independently chosen hair sections, layer geometry and dye')
    hit('#useEyes')
    choose('side', 2)
    choose('card', 'heart')
    meter('size', 73)
    choose('section', 1)
    choose('card', 'nebula')
    choose('section', 2)
    choose('well', '#37b4bc')
    choose('tone', 1)
    page.locator('#eyesEditor input[type=text]').fill('9b2533')
    page.locator('#eyesEditor input[type=text]').press('Enter')
    assert ev("s.visage.eyes[1].pupil")=='#9b2533'
    assert ev('s.visage.eyes[0].shape')=='scan'
    hit('#useBrows')
    assert not frame()
    assert not ev("avatar.patient.hair.extra.mesh.visible")
    choose('side',1)
    choose('card','soft')
    meter('density',77)
    choose('section',1)
    meter('spread',-40)
    meter('peak',57)
    choose('section',2)
    meter('lobe',126)
    meter('depth',33)
    assert not frame()
    choose('section',3)
    choose('match',1)
    choose('side',2)
    choose('well','#a6734e')
    assert ev('chosenBrow(s.visage,0)')=='#405789'
    assert ev('chosenBrow(s.visage,1)')=='#a6734e'
    assert ev('s.visage.ears[0].depth')==33 and ev('s.visage.ears[1].depth')==0
    hit('#browsEditor [data-bare]')
    assert frame()
    choose('section',4)
    choose('write',3)
    original=ev('s.visage')
    hit('#removeFit')
    assert ev('s.visage.brows[0].shape')=='scan'
    choose('apply',3)
    assert ev('s.visage')==original
    hit('#useSkin')
    page.locator('#skinHex').fill('AC7050')
    assert ev('s.skinTone')=='#ac7050'
    hit('#useLipstick')
    assert ev('s.lipstick') is None
    hit('.lipSwatches [value="#85234f"]')
    assert page.locator('.lipShapes button').count()==8
    hit('.lipShapes [value=heart]')
    page.locator('#lipHex').fill('BA324A')
    page.locator('#lipAmount').fill('52')
    page.locator('#lipGloss').fill('85')
    tint={'color':'#ba324a','amount':52,'gloss':85,'shape':'heart'}
    assert ev('s.lipstick')==tint
    frame()
    hit('#saveFit')
    hit('#removeFit')
    assert ev('s.lipstick') is None
    hit('#useSkin')
    hit('#removeFit')
    assert not ev('s.skinTone')
    hit('#useBook')
    hit('#bookEditor .bookShelf button:first-child')
    assert ev('s.skinTone')=='#ac7050'
    assert ev('s.lipstick')==tint
    hit('#useLipstick')
    assert page.locator('.lipShapes [value=heart]').get_attribute('aria-pressed')=='true'
    page.locator('#lipAmount').fill('0')
    assert ev('s.lipstick') is None and ev('s.characterBook[0].lipstick')==tint
    hit('#useBook')
    hit('#bookEditor .bookShelf button:first-child')
    hit('#finishFit')
    hit('#wardrobe')
    assert not page.locator('#useNails').count()
    hit('#useJewels')
    hit('#jewelEditor [value=garter]')
    hit('#jewelEditor [data-scope][value="1"]')
    hit('#jewelEditor [value=medallion]')
    hit('#saveFit')
    hit('#clearJewels')
    hit('#useBook')
    hit('#outfitPins button:first-child')
    assert ev('s.jewels.thigh5.style')=='medallion'
    assert ev('s.jewels.thigh6.style')=='garter'
    assert ev('s.visage')==original and ev('s.skinTone')=='#ac7050'
    assert ev('s.lipstick')==tint
    hit('#finishFit')
    assert frame()
    print('OK  eye controls, brow shaping, ear camera, preview isolation, style book')
    assert ev('JSON.parse(localStorage.getItem(key)).visage')==original
    page.reload()
    page.wait_for_function('ready', polling=120)
    assert ev('s.visage')==original and ev('s.styleBook[3]')==original
    assert ev('s.skinTone')==ev('s.characterBook[0].skinTone')=='#ac7050'
    assert ev('s.jewels.thigh5.style')=='medallion'
    assert ev('avatar.patient.hair.visible')
    print('OK  persisted through offline reload', 'touch' if mobile else 'desktop')


if __name__ == '__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('document',type=Path,nargs='?',default=ROOT/'dist'/'Undying.html')
    cli.add_argument('--desktop',action='store_true')
    args=cli.parse_args()
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),headless=True,
                             args=['--enable-unsafe-swiftshader','--disable-dev-shm-usage'])
        page,errors=launch_page(b,args.document.read_bytes(),touch_gl=not args.desktop)
        check(page,not args.desktop)
        assert not errors,errors
        b.close()
