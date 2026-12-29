"""Check the actual shader, camera, outfit switches and isolated R20 trial links."""
import os
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

entry = 'http://localhost:3000/Undying.html'
bundle = Path(sys.argv[1]).read_bytes()
shots = Path(sys.argv[2]) if len(sys.argv)>2 else None
if shots:
    shots.mkdir(exist_ok=True, parents=True)

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),
                                 args=['--enable-unsafe-swiftshader'])
    tab = browser.new_page(viewport={'width':390, 'height':844}, has_touch=True,
                           is_mobile=True, service_workers='block')
    tab.set_default_timeout(180000)
    errors = []
    tab.on('pageerror', lambda error: errors.append(str(error)))
    tab.on('console',lambda message: errors.append(message.text[:500]) if message.type=='error' else None)

    def serve(route):
        if route.request.is_navigation_request() and route.request.url.split('?')[0]==entry:
            return route.fulfill(body=bundle, content_type='text/html; charset=utf-8')
        errors.append(route.request.url[:128])
        route.abort()

    tab.route('**/*',serve)
    tab.add_init_script("""{
        const raf=requestAnimationFrame.bind(window)
        window.requestAnimationFrame=f=>f.name==='animate'?0:raf(f)
        window.writes=[]
        for (const key of ['getItem','setItem','removeItem','clear']){
          const run=Storage.prototype[key]
          Storage.prototype[key]=function(...args){
            window.writes.push([key,args[0]])
            return run.call(this,...args)
          }
        }
    }""")
    ev = tab.evaluate

    def open_trial(focus):
        tab.goto(entry+'?trial=20&focus='+focus)
        tab.wait_for_function('ready||wardLoader.failed',polling=150)
        assert ev('ready&&trial&&!writes.length&&!s.marks.length'),errors

    def shot(name):
        if shots:
            tab.screenshot(path=shots/(name+'.png'))

    for view,angle in [('front',0),('side',-1.39),('three',-.66)]:
        open_trial('fit&dress=underwear&view='+view)
        assert ev("dialog.open&&inspector.mode===1&&inspector.torso&&s.outfit==='underwear'")
        state = ev('inspector')
        assert state['yaw']==angle and state['zoom']==1.26
        ev('avatar.render(1220)')
        shot(view)
        # In the front view, sample two areas well inside the two fabric
        # panels. On drivers with a broken tanh expansion these turned black.
        if view=='front':
            counts = ev("""()=>{
              const v=el('modelView'),g=v.getContext('2d')
              return [-1,1].map(side=>{
                const cx=v.width/2+side*18*v.height/(210*inspector.zoom)
                const cy=v.height/2-40*v.height/(210*inspector.zoom)
                const pixels=g.getImageData(Math.round(cx)-12,Math.round(cy)-12,24,24).data
                let teal=0
                for(let i=0;i<pixels.length;i+=4){
                  if(pixels[i+3]>240&&pixels[i+1]>20&&pixels[i+1]>pixels[i]+7&&pixels[i+2]>pixels[i]+10)teal++
                }
                return teal
              })
            }""")
            assert min(counts)>430,counts
            print('OK  coloured fabric on both panels',counts,flush=True)
        if view=='three':
            for i,look in [(1,'classic'),(2,'gym'),(3,'underwear')]:
                tab.locator('#fitPoses button').nth(i).tap()
                assert ev('s.outfit')==look and ev('inspector')==state
                assert ev('!writes.length&&dialog.scrollWidth<=dialog.clientWidth')
                ev('avatar.render(1450)')
                shot('switch-'+look)
        assert not errors,errors
        print('OK ',view,flush=True)
    for focus,outfit in [('pelvis&dress=gym','gym'),('torso','underwear')]:
        open_trial(focus)
        assert ev('s.outfit')==outfit
        assert ev('dragMode&&!grab&&!dialog.open&&!writes.length')
        ev('avatar.render(1510)')
        shot(focus.split('&')[0])
    assert not errors,errors
    print('OK  moving fit, handheld layout, trial sessions isolated')
    browser.close()
