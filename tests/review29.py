"""Check review card selection, layout and all trial routes without a network."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from urllib.parse import parse_qs, urlparse
import argparse
import os

ROOT=Path(__file__).resolve().parents[1]
base='http://localhost:3000/'


def check(browser, file, out):
    online=file.name=='changes-r29.html'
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
        assert query['trial']==['29']
        return {k:v[0] for k,v in query.items()}

    page=browser.new_page(has_touch=True,viewport={'width':1366,'height':960},offline=True)
    page.route('**/*',route)
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(base+file.name)
    ev=page.evaluate
    page.wait_for_function('[...document.images].every(e=>e.complete&&e.naturalWidth>0)')
    assert ev("document.querySelector('header a').href")==game
    links=ev("[...document.querySelectorAll('.quick a')].map(a=>a.href)")
    assert {params(link)['focus'] for link in links}=={'footwear','instruments','clinic','training'}
    sizes=[(w,844 if w<741 else 910) for w in [320,360,375,390,419,610,740,741,768,803,900,935,936,1024,1280,1440]]+[(844,390)]
    expected=['footwear']*8+['shoes','knit','erase','rope','clip','stitch','blade','lash','shoulder','leg','tweezers',
              'band','tape','color','station','recycler','pillow','retain','locks','drag','brain','turnover','hand','foot']+['wardrobe']*5
    for width,height in sizes:
        page.set_viewport_size({'width':width,'height':height})
        # Batch layout checks in one frame. The navigation loop below
        # decodes each image on its own, including intermediate frames.
        report=ev("""()=>{
          for(let i=scenes.length-1;i>=0;i--){
            show(i)
            const nodes=[...document.querySelectorAll('header,footer,main,.content,.stage,.categories,.switcher,a,button,p,h1,h2')]
            const failed=nodes.filter(e=>{
              const r=e.getBoundingClientRect()
              return r.right>innerWidth+.1||r.left<0||e.scrollWidth>e.clientWidth+1||r.height<1
            })
            if(failed.length||document.documentElement.scrollWidth!==innerWidth)
              return [i,document.documentElement.scrollWidth,...failed.map(e=>[e.className||e.textContent.slice(0,15),e.scrollWidth,e.clientWidth])]
          }
          return []
        }""")
        assert not report,(width,report)
        if out and width in (320,390,844,1280):
            ev('get("scene").decode()')
            page.screenshot(path=out/f'r29-{width}.png',full_page=True)
    page.set_viewport_size({'width':390,'height':844})
    ev('show(0)')
    for i,focus in enumerate(expected):
        report=ev("""async()=>{
           await get('scene').decode()
           return [at,get('scene').naturalWidth,get('scene').src.startsWith('data:'),
             get('try').href,document.querySelector('.switcher [aria-pressed=true]').textContent,
             get('scene').alt,get('count').textContent]
        }""")
        j,w,embedded,href,title,alt,count=report
        assert i==j and w>=480 and embedded!=online and title in alt and count==f'{i+1:02d} / {len(expected)}',report
        frames={'shoes':9,'knit':3,'rope':2,'turnover':9}.get(focus)
        assert ev("get('scrub').hidden")== (not frames)
        if frames:
            slider=page.locator('#motion')
            assert title in slider.get_attribute('aria-label')
            assert int(slider.get_attribute('max'))==frames-1
            start=int(slider.input_value())
            slider.press('ArrowRight')
            assert ev('at')==i and int(slider.input_value())==start+1
            labels=set()
            for frame in range(frames):
                slider.fill(str(frame))
                assert ev('''async()=>{await get('scene').decode()
                  return get('scene').src.endsWith(sequence[cards[at]].frames[get('motion').value][1])&&
                    get('scene').naturalWidth>=480&&get('scrub').getBoundingClientRect().right<=get('prev').getBoundingClientRect().left
                }''')
                labels.add(slider.get_attribute('aria-valuetext'))
            assert len(labels)==frames
        if out and (frames or focus=='wardrobe'):
            page.screenshot(path=out/f'r29-{i}.png',full_page=True)
        query=params(href)
        assert query['focus']==focus and query.get('tool')=={21:'17'}.get(i),query
        if focus in ('hand','foot'):
            assert query['joints']=='1' and query['pose']=='spread'
        if focus=='wardrobe':
            assert (query['dress'],query['edit'])==[
                ('tunic.indigo.blush.petal','outerTop'), ('storm.indigo.tank.none','outerBottom'),
                ('ribbon.denim.blush.petal','outerTop'), ('tee.denim.sun.biker','outerBottom'),
                ('ribbon.denim.blush.petal','innerTop')
            ][i-32]
        page.locator('#next').tap()
    assert ev('at===0')
    page.locator('#prev').press('Enter')
    assert ev('at')==len(expected)-1
    page.keyboard.press('ArrowRight')
    assert ev('at===0')
    page.locator('.categories button').nth(2).tap()
    page.locator('.switcher button').nth(2).tap()
    assert ev('at===21')
    page.locator('.stage').scroll_into_view_if_needed()
    box=page.locator('.stage').bounding_box()
    session=page.context.new_cdp_session(page)
    for action,x in [('Start',215),('Move',130),('End',None)]:
        session.send('Input.dispatchTouchEvent',dict(type='touch'+action,
            touchPoints=[dict(x=x,y=box['y']+115,id=1)] if x else []))
    assert ev('at===22'),ev('at')
    assert not errors,errors
    page.close()
    print('OK',file.name,'17 viewports, 37 scenes and 23 animation frames, arrows, swipe and routes')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('file',type=Path,nargs='*',default=[ROOT/'changes-r29.html'])
    parser.add_argument('--out',type=Path)
    args=parser.parse_args()
    if args.out:
        args.out.mkdir(exist_ok=True,parents=True)
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
        if len(args.file)==1 and args.file[0].name=='Undying.html':
            args.file=[ROOT/'changes-r29.html',args.file[0].with_name('Undying-r29-preview.html')]
        for file in args.file:
            check(b,file,args.out)
        b.close()
