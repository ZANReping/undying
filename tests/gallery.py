"""Verify the packaged gallery, projected poses, clothing links and frame playback."""
import argparse
import os
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
import browser as fixture

ROOT = Path(__file__).resolve().parents[1]


def check(browser, folder, out):
    gallery = folder / 'gallery.html'
    page = browser.new_page(has_touch=True, offline=True)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    # Serve the packaged bytes directly to the offline browser context.
    address = 'http://localhost:3000/review/gallery.html'
    def local(route):
        if route.request.url == address:
            return route.fulfill(body=gallery.read_bytes(), content_type='text/html; charset=utf-8')
        errors.append(route.request.url[:100])
        route.abort()
    page.route('**/*', local)
    page.goto(address)
    ev = page.evaluate
    assert ev('groups.map(t=>t[1].length)') == [5, 6, 7, 7]
    assert ev('document.querySelector("footer a").href.endsWith("Undying-r29-preview.html")')
    links = []
    for i, size in enumerate([5, 6, 7, 7]):
        page.locator('#tabs button').nth(i).tap()
        for j in range(size):
            page.locator('#picks button').nth(j).tap()
            assert ev('[group,index]') == [i, j]
            link = ev('$("enter").href')
            assert urlsplit(link).path.endswith('/Undying.html')
            links.append([i, j, urlsplit(link).query])
            if i == 2:
                page.wait_for_function('film && film.complete && film.naturalWidth>0')
                assert ev('film.naturalWidth===2720 && film.naturalHeight===1530')
                assert ev("""()=>{
                    const ids=new Set()
                    for(let k=0;k<12;k++){
                      $('phase').value=k
                      frame()
                      ids.add($('sequence').toDataURL('image/jpeg',.6))
                    }
                    return ids.size>=10 && $('contact').textContent==='完全脱离'
                }""")
            else:
                ev('$("shot").decode()')
                assert ev('$("shot").src.startsWith("data:image/")')
                if i < 2:
                    before = ev('$("shot").src.length')
                    page.tap('#switch')
                    ev('$("shot").decode()')
                    assert ev('!bones && $("shot").naturalWidth===740 && !$("enter").href.includes("joints")')
                    assert ev('$("shot").src.length') != before
                    page.keyboard.press('b')
                    assert ev('bones&&$("enter").href.includes("joints=1")')
        if i == 2:
            page.tap('#auto')
            page.wait_for_function('timer===null&&$("phase").value==="11"')
    page.keyboard.press('ArrowRight')
    assert ev('group===3&&index===0')
    page.keyboard.press('ArrowLeft')
    assert ev('group===3&&index===6')
    for w,h in [(320,640),(390,844),(420,926),(570,733),(740,700),(844,390),(1280,820)]:
        page.set_viewport_size(dict(width=w, height=h))
        for i,j in [(0,4),(1,1),(2,0),(3,0)]:
            ev('([g,i])=>display(g,i)', [i,j])
            if i==2:
                page.wait_for_function('film && film.complete && film.naturalWidth>0')
                page.locator('#phase').fill("6")
            else:
                ev('$("shot").decode()')
            layout = ev("""()=>{
                const a=$("display").getBoundingClientRect()
                const b=$(group===2?"sequence":"shot").getBoundingClientRect()
                const c=$("enter").getBoundingClientRect()
                const labels=[...document.querySelectorAll('button,a')].filter(n=>n.offsetWidth)
                return [document.documentElement.scrollWidth-window.innerWidth,
                     a.left-b.left,b.right-a.right,a.top-b.top,b.bottom-a.bottom,c.right-innerWidth,
                     Math.max(...labels.map(n=>n.scrollWidth-n.clientWidth))]
            }""")
            assert max(layout)<=2, (w,i,layout)
            if out and w in (390,1280):
                out.mkdir(exist_ok=True, parents=True)
                page.screenshot(path=out/f'study-{w}-{i}.png', full_page=True)
    assert not errors, errors
    page.close()
    print('OK gallery, 7 viewports, 25 selections, 11 skeleton switches and 84 shoe frames', flush=True)
    return links


def targets(browser, folder, links):
    base = fixture.ENTRY
    fixture.ENTRY = base+'?trial=29&focus=drag'
    page, errors = fixture.launch_page(browser,(folder/'Undying.html').read_bytes())
    fixture.ENTRY = base
    ev = page.evaluate
    assert ev("trial&&!localStorage.length")
    for i,j,query in links:
        result = ev("""([i,j,query])=>{
          history.replaceState(null,'','?'+query)
          const p=new URLSearchParams(query)
          const run=frameTrial()
          run?.()
          let ok=false
          if(i<2){
            const id=(i?5:1)+(p.get('side')==='left'?1:0)
            const e=rig[id].main.edges.at(-1)
            const mode=i?id:id+2
            const pose=(i?['rest','extend','curl','spread']:['rest','extend','cup','spread','oppose']).indexOf(p.get('pose'))
            ok=dialog.open&&!!el('modelView')&&inspector.mode===mode&&inspector.bones&&
                (i?e.foot.pose:e.handPose)===pose
          }else if(i===2){
            ok=dragMode&&s.footwear.every(f=>f.shoe===p.get('shoe')&&footStyle(f).shoeTone===+p.get('shoeTone')&&f.sock==='none')
          }else{
            const look=dressFit(s.outfit), code=p.get('cut')
            const choice=layer=>+(s.designs[layer+'.'+look[layer]]||0)
            ok=dialog.open&&!!el('dressView')&&s.outfit===p.get('dress')&&
               choice('outerTop')===+code[0]&&choice('outerBottom')===+code[1]
          }
          if(dialog.open)el('close').click()
          return [ok,s.outfit]
        }""",[i,j,query])
        assert result[0] and not errors, (query,result,errors)
        if i < 2:
            page.wait_for_function('!dialog.open&&!inspector.bones')
    assert ev('!localStorage.length')
    page.close()
    print('OK 25 offline routes verified in the running game without writes to the save')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder', type=Path, nargs='?', default=ROOT/'dist')
    parser.add_argument('--out',type=Path)
    parser.add_argument('--routes',action='store_true')
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),
                                     args=['--enable-unsafe-swiftshader'])
        urls = check(browser,args.folder,args.out)
        if args.routes:
            targets(browser,args.folder,urls)
        browser.close()
