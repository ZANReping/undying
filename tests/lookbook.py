"""Offline smoke and layout tests for the R21 in-game comparison page."""
from argparse import ArgumentParser
from pathlib import Path
import os
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]

def test(browser, source, pictures=None, layout_only=False):
    page=browser.new_page(viewport={'width':1360,'height':845},has_touch=True,is_mobile=True,service_workers='block')
    page.context.set_offline(True)
    page.set_default_timeout(30000)
    data=source.read_bytes()
    errors=[]
    def serve(route):
        if route.request.is_navigation_request() and route.request.url.startswith('http://localhost:3000/'):
            route.fulfill(body=data,content_type='text/html; charset=utf-8')
        else:
            errors.append(route.request.url[:120])
            route.abort()
    page.route('**/*',serve)
    page.on('pageerror',lambda e:errors.append(str(e)[:200]))
    page.goto('http://localhost:3000/changes.html')
    assert not errors,errors
    ev=page.evaluate
    def shot(name):
        ev('Promise.all(Array.from(document.images).filter(i=>i.src).map(i=>i.decode()))')
        if pictures:
            pictures.mkdir(exist_ok=True,parents=True)
            page.screenshot(path=pictures/(name+'.png'),animations='disabled',full_page=True)
    for w,h in [(320,568),(390,844),(437,844),(536,720),(768,1024),(890,685),(891,676),(930,720),(1024,768),(1152,780),(1360,845)]:
        page.set_viewport_size({'width':w,'height':h})
        errs=ev("""()=>{
            const r=[],box=document.documentElement
            if(box.scrollWidth>innerWidth)r.push('viewport '+(box.scrollWidth-innerWidth))
            const nodes=Array.from(document.querySelectorAll('a,button,h1,h2,figcaption,.tags'))
            for(const el of nodes){
                if(!el.clientWidth)continue
                const b=el.getBoundingClientRect()
                if(b.right>innerWidth+1||el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+1)r.push([el.innerText,el.clientWidth,el.scrollWidth,el.clientHeight,el.scrollHeight])
            }
            return r
        }""")
        print('size',w,h,'display',ev('document.body.scrollHeight'),'layout',errs,flush=True)
        assert not errs
        if w in (390,891,1360):shot('catalog-'+str(w))
    if not layout_only:
        valid=ev("""async()=>{
          for(const src of Object.values(sprites)){
            const img=new Image();img.src=src;await img.decode()
            if(img.width!==510||img.height!==720)return false
          }
          return Object.keys(sprites).length===160&&new Set(Object.values(sprites)).size===160
        }""")
        assert valid
    click=lambda q:page.locator(q).tap()
    assert ev("a==='000'&&b==='023'&&turn==='0'")
    click('#set')
    click('#tops button:nth-child(2)');click('#bottoms button:first-child');click('#colors button:nth-child(3)')
    assert ev("a==='023'&&b==='102'")
    assert ev("document.getElementById('play').getAttribute('href')")== './?trial=21&focus=wardrobe&top=classic&bottom=sailor&palette=2'
    click('#swap');assert ev("a==='102'&&b==='023'")
    click('#overlay')
    page.locator('#slide').focus();page.keyboard.press('ArrowRight')
    assert ev("document.getElementById('compare').style.getPropertyValue('--pc')==='51%'")
    click('#rear')
    assert ev("turn==='1'&&location.hash==='#102-023-1'")
    shot('comparison')
    page.reload()
    assert ev("a==='102'&&b==='023'&&turn==='1'")
    page.goto('http://localhost:3000/Undying-r21-compare.html')
    assert ev("document.querySelector('#play').getAttribute('href').startsWith('Undying.html?trial=21&focus=wardrobe')")
    assert ev("document.querySelector('#previous').getAttribute('href')==='Undying-r20-compare.html'")
    assert not errors,errors
    page.close()
    print('OK compare, front/back, persistent link, game routes, compact screens')

if __name__=='__main__':
    args=ArgumentParser(description=__doc__)
    args.add_argument('source',nargs='?',type=Path,default=ROOT/'changes.html')
    args.add_argument('--pictures',type=Path)
    args.add_argument('--layout-only',action='store_true')
    options=args.parse_args()
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=['--disable-gpu'])
        test(browser,options.source,options.pictures,options.layout_only)
        browser.close()
