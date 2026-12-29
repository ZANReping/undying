"""Check review card selection, layout and all trial routes without a network."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from urllib.parse import parse_qs, urlparse
import argparse
import os

ROOT=Path(__file__).resolve().parents[1]
base='http://localhost:3000/'


def check(browser, file, out):
    online=file.name=='changes-r27.html'
    game=base+('index.html' if online else 'Undying.html')
    errors=[]
    def route(r):
        url=r.request.url
        if url==base+file.name:
            return r.fulfill(content_type='text/html; charset=utf-8',body=file.read_bytes())
        if online and url.startswith(base+'assets/') and url.endswith('.webp'):
            asset=(ROOT/url[len(base):]).resolve()
            assert asset.is_relative_to(ROOT/'assets')
            return r.fulfill(path=asset,content_type='image/webp')
        errors.append(url[:90])
        r.abort()
    def params(href):
        url=urlparse(href)
        assert href.split('?')[0]==game
        query=parse_qs(url.query)
        assert query['trial']==['27']
        return {k:v[0] for k,v in query.items()}

    page=browser.new_page(has_touch=True,viewport={'width':1366,'height':960},offline=True)
    page.route('**/*',route)
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(base+file.name)
    ev=page.evaluate
    page.wait_for_function('[...document.images].every(e=>e.complete&&e.naturalWidth>0)')
    assert ev("document.querySelector('header a').href")==game
    links=ev("[...document.querySelectorAll('main a,footer a')].map(a=>a.href)")
    assert {params(link)['focus'] for link in links}=={
        'room','training','brainplay','footwear','shoes','socks','cloth'}
    for width in [320,360,375,390,419,610,740,741,768,803,900,942,946,1024,1280,1440]:
        page.set_viewport_size({'width':width,'height':844 if width<741 else 980})
        assert ev("""()=>{
          const root=document.documentElement
          const nodes=[...document.querySelectorAll('main,a,button,p,.tools,.controls,h1,h2,h3,.rackTop')]
          return root.scrollWidth<=innerWidth&&nodes.every(e=>{
            const r=e.getBoundingClientRect()
            return r.right<=innerWidth&&r.left>=0&&e.scrollWidth<=e.clientWidth+1
          })
        }"""),width
        if out and width in (320,390,768,1280):
            page.screenshot(path=out/f'r27-{width}.png',full_page=True)
    for i,chosen in enumerate(['loafers.long','sneakers.short','boots.black','sandals.white']):
        page.locator('.choice').nth(i).tap()
        assert ev("document.querySelector('.choice[aria-pressed=true]').dataset.pair")==chosen
        assert ev("document.getElementById('number').textContent")=='0'+str(i+1)
        shoe,sock=chosen.split('.')
        for key in ('play','wear','remove','rip','pull'):
            q=params(ev("k=>document.getElementById(k).href",key))
            assert q['sock']==sock
            assert q.get('shoe')==(None if key in ('rip','pull') else shoe)
            assert q.get('tool')==('1' if key=='rip' else None)
    page.locator('#next').click()
    assert ev("document.getElementById('number').textContent")=='01'
    page.locator('#prev').press('Enter')
    assert ev("document.getElementById('number').textContent")=='04'
    assert not errors,errors
    page.close()
    print('OK',file.name,'16 widths, 4 pairs, pointer, keyboard and routes')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('file',type=Path,nargs='*',default=[ROOT/'changes-r27.html'])
    parser.add_argument('--out',type=Path)
    args=parser.parse_args()
    if args.out:
        args.out.mkdir(exist_ok=True,parents=True)
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
        for file in args.file:
            check(b,file,args.out)
        b.close()
