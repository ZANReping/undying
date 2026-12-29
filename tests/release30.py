"""Test the guide, all R30 trials, and the isolation of an older save."""
import argparse
import os
from pathlib import Path
from zipfile import ZipFile
from playwright.sync_api import sync_playwright
from browser import ROOT

HOME = 'http://localhost:3000/'
GAME = 'Undying.html'
GUIDE = 'Undying-r30-preview.html'


def exercise(browser, folder, captures=None, guide_only=False):
    names = (GAME, GUIDE)
    if folder.is_file():
        with ZipFile(folder) as src:
            pages = {HOME+name: src.read(name) for name in names}
    else:
        pages = {HOME+name: (folder/name).read_bytes() for name in names}
    errors = []
    def local(route):
        base = route.request.url.partition('?')[0]
        if base in pages:
            return route.fulfill(content_type='text/html; charset=utf-8',body=pages[base])
        errors.append(route.request.url[:120])
        return route.abort()

    page = browser.new_page(viewport=dict(width=390,height=844),is_mobile=True,
                            has_touch=True,service_workers='block')
    page.route('**/*', local)
    page.on('pageerror',lambda err: errors.append(str(err)))
    page.on('console',lambda msg: errors.append(msg.text[:300]) if msg.type=='error' else None)
    page.add_init_script("""{
       const raf=requestAnimationFrame.bind(window)
       window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)
    }""")
    page.set_default_timeout(160000)
    ev=page.evaluate
    page.goto(HOME+GUIDE)
    assert ev('spots.length===6')
    for selector,total in [('#hudChoice',3),('#places',6),('#postures .choose',5),('#studio',4),('#head',6),('#nails',3),('#capMode',2)]:
        choices=page.locator(selector+' button')
        assert choices.count()==total
        for i in range(total):
            choices.nth(i).tap()
            ev('async()=>Promise.all([...document.images].map(el=>el.decode()))')
            assert ev("Array.from(document.images).every(el=>el.src.startsWith('data:image/webp;')&&el.naturalWidth>=288)")
            assert choices.nth(i).get_attribute('aria-pressed')=='true'
            if selector=='#hudChoice':
                assert ev("i=>Array.from(document.querySelectorAll('#hudShots picture')).every((e,j)=>e.ariaHidden===String(i!==j))",i)
            if selector=='#capMode':
                assert ev('''i=>{
                  const looks=Array.from(document.querySelectorAll('#caps a'))
                  return looks.length===4&&looks.every((a,n)=>{
                    const opts=new URL(a.href).searchParams
                    const image=a.querySelector('img')
                    return image.naturalHeight===(i?456:460)&&image.naturalWidth>(i?500:590)&&
                      opts.get('tone')===String(n)&&opts.get('piece')==='cloud'&&
                      opts.get('wear')===(i?'headphones':'solo')
                  })
                }''',i)
            if selector=='#places':
                assert ev('i=>document.querySelector("#visit").href.endsWith("focus="+spots[i][0])',i)
        choices.first.tap()
    snap=page.locator('#stanceShot')
    full=snap.get_attribute('src')
    page.tap('#flexView')
    positions=[]
    for i in range(12):
        page.locator('#flexPos').fill(str(i))
        ev('()=>document.querySelector("#stanceShot").decode()')
        assert ev('document.querySelector("#stanceShot").naturalWidth>=480')
        positions.append((snap.get_attribute('src'),int(page.locator('#flexAngle').inner_text()[2:-1])))
    assert len({p for p,_ in positions})==12
    assert all(a[1]<b[1] for a,b in zip(positions,positions[1:]))
    assert 84<=positions[0][1]<=90 and 152<=positions[-1][1]<=160
    assert max(b[1]-a[1] for a,b in zip(positions,positions[1:]))<=11
    if captures:
        page.locator('#postures').screenshot(path=str(captures/'bent.png'))
    page.locator('#flexPos').press('Escape')
    assert snap.get_attribute('src')==full
    page.locator('#postures .choose button').nth(2).tap()
    page.tap('#flexView')
    assert snap.get_attribute('src')==positions[0][0]
    page.locator('#postures .choose button').nth(1).tap()
    assert not page.is_visible('#flexBar') and not page.is_visible('#flexView')
    page.locator('#postures .choose button').first.tap()
    ev('window.scrollTo(0,0)')
    for w,h in [(320,640),(390,844),(840,390),(1100,880)]:
        page.set_viewport_size(dict(width=w,height=h))
        assert ev('document.documentElement.scrollWidth===innerWidth')
        assert ev('Array.from(document.querySelectorAll("button")).every(b=>b.scrollWidth<=b.clientWidth+1)')
        if captures:
            page.screenshot(path=str(captures/f'guide{w}.png'),full_page=True)
    page.set_viewport_size(dict(width=390,height=844))
    assert not errors,errors
    print('OK guide, 27 game views, 4 cap renders, sizing and spotlight links',flush=True)
    if guide_only:return
    saved=ev("""()=>{
        const data=JSON.stringify({marks:[],coins:341,folded:true,outfit:'gym',pinned:[0,1]})
        localStorage.setItem('undying-v2',data)
        return data
    }""")
    def opened():
        page.wait_for_url(HOME+GAME+'*')
        page.wait_for_function("()=>window.wardLoader?.failed || (typeof ready!=='undefined' && ready)")
        assert ev('ready&&!wardLoader.failed'),errors
        assert not errors,errors
    checks=[
        ('headwear','dialog.open&&!el("headEditor").hidden&&s.coins===6000&&el("dressView").headPreview==="headphones"&&!s.headwear.owned.length'),
        ('cloud', '''dialog.open && el('dressView').headPreview==='cloud' &&
           el('dressView').cloudPreview===2 && s.headwear.owned.join()==='headphones' &&
           s.headwear.worn.join()==='headphones' && s.coins===6000'''),
        ('nails','dialog.open&&!el("nailEditor").hidden&&s.coins===6000'),
        ('digits','s.selected===12&&!el("pinchMode").hidden&&!s.tweezerDrag'),
        ('postures','dragMode && s.outfit==="gym" && avatar.controls.postures.kind==="seiza"'),
        ('hair','dialog.open&&!el("hairEditor").hidden'),
        ('eyes','dialog.open&&!el("eyesEditor").hidden'),
        ('brows','dialog.open&&!el("browsEditor").hidden'),
        ('thighs','dragMode&&s.outfit==="gym"'),
        ('scenes','s.coins===12000&&dialog.open&&el("place-forest")!==null')
    ]
    destinations=('forest','bedroom','dining','cellar','whitebox','ward')
    for place in destinations:
        checks.append((place,"(avatar.ward.location.active?.id||'ward')==='"+place+"'&&s.locations.active==='"+place+"'"))
    for focus,expr in checks:
        page.goto(HOME+GUIDE)
        if focus=='headwear':
            page.get_by_role('button',name='耳机',exact=True).tap()
        if focus in ('eyes','brows'):
            page.locator('#studio button').nth(1 if focus=='eyes' else 3).tap()
        if focus in destinations:
            ev("id=>document.querySelectorAll('#places button')[spots.findIndex(s=>s[0]===id)].click()",focus)
        if focus=='cloud':
            page.tap('#capMode button:nth-child(2)')
            page.tap('#caps a:nth-child(3)')
        else:
            page.tap(f'a[href$="focus={focus}"]')
        opened()
        assert ev("!!(trial&&!s.folded&&("+expr+"))"),focus
        assert ev("el('coins').textContent===money(s.coins) && el('coins').scrollWidth<=el('coins').clientWidth"),focus
        ev("()=>{s.coins=221;save();avatar.render(1801)}")
        assert ev("localStorage.getItem(key)")==saved,focus
        assert not errors,errors
        print('OK isolated trial',focus,flush=True)
    page.goto(HOME+GUIDE)
    page.tap('header nav a')
    opened()
    assert ev("""!trial && s.coins===341 && s.folded && s.outfit==='gym' && s.pinned[0]===0 &&
       s.locations.active==='ward' && s.headwear.owned.length===0 && !s.nailLoss.length && !s.tweezerDrag""")
    assert not errors,errors
    print('OK previous progress, no external browser resources')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive',nargs='?',type=Path,default=ROOT/'dist/Undying-R30-lite.zip')
    parser.add_argument('--screens',type=Path)
    parser.add_argument('--guide-only',action='store_true')
    args=parser.parse_args()
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--enable-unsafe-swiftshader','--disable-dev-shm-usage'])
        exercise(b,args.archive,args.screens,args.guide_only)
        b.close()
