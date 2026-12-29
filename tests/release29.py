"""Start the two bundled pages from the release ZIP with networking disabled."""
import argparse
import os
from pathlib import Path
from zipfile import ZipFile

from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parents[1]
BASE = 'http://localhost:3000/'
GAME = BASE + 'Undying.html'
PREVIEW = BASE + 'Undying-r29-preview.html'


def read_pages(archive):
    if archive.name=='Undying.html':
        archive=archive.with_name('Undying-R29.zip')
    with ZipFile(archive) as packed:
        assert packed.testzip() is None
        assert {'使用说明.txt', 'licenses/HUMANOIT-NOTICE.txt', 'licenses/THREE-LICENSE.txt',
                'models/Undying-anatomy-r29.glb', 'models/Undying-anatomy-r29-sailor.glb',
                'models/Undying-head-r29.glb', 'models/Undying-eye-section-r29.glb',
                'models/Undying-footwear-r29.glb', 'models/Undying-instruments-r29.glb'
                }.issubset(packed.namelist())
        assert '断离保留' in packed.read('使用说明.txt').decode()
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
    page.on('console',lambda m: errors.append(m.text[:300]) if m.type=='error' else None)
    page.route('**/*', local)
    # Render the initial frame on every load. A running simulation would
    # make before/after save comparisons depend on the host's frame time.
    page.add_init_script("""{
        const frame=window.requestAnimationFrame.bind(window)
        window.requestAnimationFrame=f=>f.name==='animate'?0:frame(f)
    }""")
    page.set_default_timeout(145000)
    ev = page.evaluate

    def ready():
        page.wait_for_url(GAME+'*')
        page.wait_for_function('()=>window.wardLoader?.failed || (typeof ready!=="undefined" && ready)')
        assert ev('ready&&!wardLoader.failed'), errors
        assert not errors, errors

    page.goto(PREVIEW)
    assert ev('scenes.length===37')
    for i in range(37):
        ev("i=>show(i)",i)
        assert ev("async()=>{await get('scene').decode();return get('scene').naturalWidth>=320&&get('scene').getAttribute('src').startsWith('data:image/webp;')}")
    page.tap('header a')
    ready()
    assert ev('!trial && s.coins===0 && !s.folded')
    page.tap('#toolFold')
    ev('s.coins=321;save()')
    before = ev("localStorage.getItem('undying-v2')")
    assert ev('s.folded && s.coins===321') and before

    # Select with the actual carousel and load each destination from the
    # two HTML files. A trial must not read or rewrite normal progress.
    for index,check in [
        (0, "s.footwear.every(p=>p.sock==='short'&&p.shoeTone===2&&p.sockTone===2)&&dialog.open"),
        (3, "s.footwear[0].sock==='black'&&s.footwear[1].sock==='white'&&!el('sockControls').hidden"),
        (4, "s.footwear.every(p=>p.sock==='fishnet'&&p.thickness===51)"),
        (8, "dragMode&&s.footwear.every(p=>p.shoe==='sneakers'&&p.sock==='short')"),
        (9, "dragMode&&!!avatar.patient.footwear.loose.live.size"),
        (10, "s.selected===24&&s.inks?.length>3&&!el('workClear').hidden"),
        (11,"s.selected===21&&!dragMode"),
        (17,"s.selected===0&&!dragMode"),
        (18,"s.selected===12&&!dragMode"),
        (20,"s.selected===14&&avatar.workshop.bonds"),
        (22,"dragMode&&s.clinic.rapid&&s.clinic.shock"),
        (23,"dragMode&&s.clinic.recycler&&avatar.ward.station.bin"),
        (25,"s.training.retain.active===1&&s.coins===25000"),
        (28,"dialog.open&&el('neuroView')"),
        (29,"dragMode&&s.outfit==='gym'"),
        (30,"dialog.open&&el('modelView')&&inspector.mode===3&&inspector.bones&&rig[1].main.edges.at(-1).handPose===3"),
        (31,"dialog.open&&el('modelView')&&inspector.mode===5&&inspector.bones&&rig[5].main.edges.at(-1).foot.pose===3"),
        (32,"dialog.open&&el('dressView')&&s.outfit==='tunic.indigo.blush.petal'"),
        (36,"dialog.open&&el('dressView')&&s.outfit==='ribbon.denim.blush.petal'"),
    ]:
        page.goto(PREVIEW)
        for _ in range(index):
            page.keyboard.press('ArrowRight')
        assert ev('at')==index
        page.tap('#try')
        ready()
        assert ev('!!(trial&&!s.folded&&s.coins!==321&&!s.marks.length&&'+check+')'),index
        assert before==ev("localStorage.getItem('undying-v2')")
        print("OK trial",index,flush=True)

    page.goto(PREVIEW)
    page.tap('a[href*="focus=training"]')
    ready()
    assert ev('trial && s.coins===25000')
    page.tap('#course-retain .tierBuy')
    assert ev('s.training.retain.active===1&&s.coins===23900')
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
                 !s.training.retain.active && s.health===100 && vitalCap('health')===100""")
    assert not errors, errors
    print('OK training trial, stored coins, drawer and limits restored without network access')
    # An old appearance selection may outlive the UI that wrote it. Exercise
    # normal loading, the first save, and the next launch in this isolated tab.
    ev("""() => {
        const key='undying-v2'
        const old=JSON.parse(localStorage.getItem(key))
        Object.assign(old,{adult:true,outfit:'gym',ownedGarments:['tee','denim'],
                           pinned:[7,1],power:456,total:987})
        localStorage.setItem(key,JSON.stringify(old))
    }""")
    for _ in range(2):
        page.reload()
        ready()
        assert ev("""!trial && !Object.hasOwn(s,'adult') && avatar.patient.mesh.name==='123.glb'
                     && s.coins===321 && s.power===456 && s.total===987 && s.folded
                     && s.outfit==='gym' && s.pinned.join() === '7,1'
                     && s.ownedGarments.join() === 'tee,denim'""")
        ev('save()')
        assert ev("!Object.hasOwn(JSON.parse(localStorage.getItem('undying-v2')),'adult')")
    page.tap('#settings')
    assert ev("dialog.open && !/成人模式|成人外观/.test(dialog.textContent)")
    print('OK legacy save migration, original mesh, purchases, coins, tools and settings')
    page.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive', type=Path, nargs='?', default=ROOT/'dist/Undying-R29.zip')
    pages = read_pages(parser.parse_args().archive)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),
                                     args=['--enable-unsafe-swiftshader'])
        exercise(browser, pages)
        browser.close()

