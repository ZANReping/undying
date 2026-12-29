"""Check face inspection and the real impact path, including storage isolation."""
import os
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright


def test(browser, data, pose):
    phone = pose == 'blink'
    entry = 'http://localhost:3000/Undying.html?trial=16&focus=' + pose
    tab = browser.new_page(viewport={'width': 390, 'height': 844} if phone else
                           {'width': 1280, 'height': 890}, has_touch=phone, is_mobile=phone)
    tab.set_default_timeout(160000)
    errors = []
    tab.on('pageerror', lambda e: errors.append(str(e)))
    tab.on('console', lambda e: errors.append(e.text[:500]) if e.type == 'error' else None)

    def route(req):
        if req.request.url == entry and req.request.is_navigation_request():
            return req.fulfill(content_type='text/html; charset=utf-8', body=data)
        errors.append(req.request.url[:140])
        req.abort()

    tab.route('**/*', route)
    tab.add_init_script("""{
     const frame=window.requestAnimationFrame.bind(window)
     window.requestAnimationFrame=f=>f.name==='animate'?0:frame(f)
    }""")
    tab.goto(entry)
    ev = tab.evaluate
    tab.wait_for_function('wardLoader.failed || (ready && dialog.open)', polling=100)
    assert ev("trial && inspector.mode===2 && !el('eyePoses').hidden && !localStorage.length")
    ev("""()=>{
      faceState.next=Infinity;faceState.started=-2000;s.sound=false
      window.beforePose=JSON.stringify(s)
      window.inspectNow=(ms=0)=>{
        avatar.render(inspector.epoch+ms)
        const {face,dentition}=avatar.patient
        return [face.eyes[0],face.eyes[1],face.open,face.bite,dentition.mesh.visible]
      }
    }""")
    if phone:
        assert ev('inspector.lids===3 && !inspector.bite')
        assert ev('inspectNow(1600)') == [1, 1, 0, 0, False]
        assert ev("previewLids(inspector.epoch+4910)===1 && previewLids(inspector.epoch+6800)===0")
        for w, h in [(320, 568), (568, 320), (480, 320), (390, 844)]:
            tab.set_viewport_size({'width': w, 'height': h})
            dims = ev("""()=>{
             const b=[...el('eyePoses').children]
             return [dialog.scrollWidth-dialog.clientWidth,dialog.scrollHeight-dialog.clientHeight,
                     ...b.map(q=>q.scrollWidth-q.clientWidth)]
            }""")
            assert all(d <= 1 for d in dims), (w, h, dims)
        tab.locator('#jawPose').tap()
    assert ev("inspector.bite && el('jawPose').getAttribute('aria-pressed')==='true'")
    assert ev('inspectNow()') == [1, 1, 0, 1, True]
    ev("inspector.yaw=1.1;inspector.pitch=-.13")
    assert ev('inspectNow(100)') == [1, 1, 0, 1, True]
    tab.locator('#eyePoses button').nth(1).click()
    assert ev('inspectNow()') == [.5, .5, 0, 0, False]
    assert ev("!inspector.bite && beforePose===JSON.stringify(s) && !faceState.clench && !faceState.blink")
    # HTMLDialogElement queues the close event. Wait for that event so
    # the assertion observes the same teardown on a fast or busy GPU.
    ev("() => {window.closedView = false; dialog.addEventListener('close', () => {closedView = true}, {once:true})}")
    tab.locator('#close').click()
    assert ev("!dialog.open")
    tab.wait_for_function("closedView", timeout=8000)
    assert ev("!inspector.bite && inspector.lids===0")
    if phone:
        print('OK  held blink, four narrow layouts, tap, half-open reset, untouched game state')
    else:
        state = ev("""()=>{
         s.selected=2
         apply(247,228,{p:1,x:247,y:228})
         const {face,dentition}=avatar.patient
         let out=[]
         for(let i=0;i<=45;i++){
          const t=hitAt+i*16
          updateExpression(t,16);face.update();dentition.pose(null)
          if(i===0||i===8||i===45)out.push([face.eyes[0],face.eyes[1],face.open,face.bite,dentition.mesh.visible])
         }
         return [s.taps,out]
        }""")
        assert state[0] == 1, state
        assert state[1][:2] == [[1, 1, 0, 1, True]]*2, state
        assert state[1][-1][3:] == [0, False], state
        print('OK  injury closes jaw and both lids immediately, holds at 128 ms and releases')
    assert ev('!localStorage.length')
    assert not errors, errors
    tab.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),
                                     args=['--enable-unsafe-swiftshader'])
        for mode in sys.argv[2:] or ('blink', 'bite'):
            test(browser, Path(sys.argv[1]).read_bytes(), mode)
        browser.close()
