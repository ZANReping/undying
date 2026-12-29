"""End-to-end checks for the tool drawer, local grips and three-axis motion."""
import argparse
import math
import os
from pathlib import Path

from playwright.sync_api import sync_playwright
from browser import launch_page, ROOT
from interactions import setup


def check(browser, data, device):
    phone = device == "touch"
    page, errors = launch_page(browser, data, touch_gl=phone)
    setup(page)
    page.set_default_timeout(9000)
    ev = page.evaluate
    cdp = page.context.new_cdp_session(page)

    def touch(kind, *samples, first=1):
        points = [dict(id=i+first, x=x, y=y) for i, (x, y) in enumerate(samples)]
        cdp.send('Input.dispatchTouchEvent', dict(type='touch'+kind, touchPoints=points))

    def press(point):
        if phone:
            touch('Start', point)
        else:
            page.mouse.move(*point)
            page.mouse.down()

    def move(point):
        if phone:
            count=ev("eventsQA.length")
            touch('Move', point)
            page.wait_for_function("n=>eventsQA.length>n",arg=count,polling=16,timeout=2000)
        else:
            page.mouse.move(*point)

    def release():
        if phone:
            touch('End')
        else:
            page.mouse.up()

    def abort():
        if phone:
            # Touch dispatch can return before Chromium delivers pointercancel.
            count=ev("eventsQA.filter(e=>e[0]==='pointercancel').length")
            touch('Cancel')
            page.wait_for_function("n=>eventsQA.filter(e=>e[0]==='pointercancel').length>n",arg=count,polling=16,timeout=3000)
        else:
            page.keyboard.press('Escape')
            release()
        assert ev("!actions.active && !grab && !actions.preview.length")

    def tap(selector):
        el = page.locator(selector)
        el.tap() if phone else el.click()

    ev("""()=>{
      window.visibleTools=()=>{
        const r=el('tools').getBoundingClientRect()
        return [...document.querySelectorAll('#tools .tool')].filter(b=>{
          const p=b.getBoundingClientRect()
          return p.height>0&&p.top>=r.top-1&&p.bottom<=r.bottom+1
        }).map(b=>+b.dataset.tool)
      }
    }""")
    tap('#allTools')
    assert ev("visibleTools()[0]===0 && el('toolUp').disabled && !el('toolDown').disabled")
    assert ev("document.documentElement.scrollWidth<=innerWidth")
    page.keyboard.press('PageDown')
    assert ev("el('tools').scrollTop>1 && !el('toolUp').disabled"), ev("visibleTools()")
    for _ in range(8):
        if ev("el('toolDown').disabled"):
            break
        page.keyboard.press('PageDown')
    assert ev("visibleTools().includes(24) && el('toolDown').disabled"),ev("visibleTools()")
    tap('[data-tool="11"] + .pin')
    assert ev("s.selected===0 && visibleTools()[0]===11 && el('toolUp').disabled")
    tap('[data-tool="12"] + .pin')
    tap('#pinFilter')
    assert ev("visibleTools()") == [12, 11]
    assert ev("JSON.parse(localStorage.getItem(key)).pinned.join(',')==='12,11'")
    tap('[data-tool="12"]')
    assert ev('s.selected===12 && !dragMode')
    assert ev("el('toolBoxPanel').hidden")
    tap('#allTools')
    assert ev("el('pinFilter').getAttribute('aria-pressed')==='false'&&visibleTools().length>=4")
    if phone:
        for width in [320, 360, 390]:
            page.set_viewport_size(dict(width=width, height=844))
            page.wait_for_function('visibleTools().length>=4&&document.documentElement.scrollWidth<=innerWidth')
        # A scroll starting on a card must neither select it nor hit the star.
        r = page.locator('#tools').bounding_box()
        start = (r['x']+.36*r['width'], r['y']+.81*r['height'])
        touch('Start', start)
        for t in range(1, 7):
            touch('Move', (start[0], start[1]-r['height']*.115*t))
        touch('End')
        page.wait_for_function("el('tools').scrollTop>15", timeout=3500)
        assert ev("s.selected===12 && s.pinned.length===2 && !dialog.open")
    else:
        page.keyboard.press('1')
        assert ev("s.selected===0")
        page.keyboard.press('t')
        assert ev("s.selected===12")
    if not ev("el('toolBoxPanel').hidden"):
        tap('#closeTools')
    print('OK ', device, 'tool drawer, independent stars, pin-only view, scroll and saved order', flush=True)

    ev("""()=>{
      window.eventsQA=[]
      for(const type of ['pointerdown','pointermove','pointerup','pointercancel']){
        document.addEventListener(type,e=>eventsQA.push([type,e.pointerId,e.target.id,Math.round(e.clientX),Math.round(e.clientY)]))
      }
      window.preciseView=(x,y,z,d=165,tilt=0,turn=0)=>{
        avatar.controls.cancel()
        const c=avatar.controls
        c.reset(true)
        Object.assign(c.state,{distance:d,tilt,turn});c.state.center.set(x,-y,z)
        c.place()
        avatar.patient.update(1500,true)
        avatar.scene.updateMatrixWorld(true)
      }
      window.rayQA=(x,y)=>{
        const r=renderArea.getBoundingClientRect(),dx=(x-r.x)*627/r.width,dy=(y-r.y)*627/r.height
        return avatar.controls.hit(dx,dy,true)
      }
      window.pickQA=(label,x,y,z=40)=>{
        const phone=navigator.maxTouchPoints>0
        const center=screenAt(x,y,z)
        for(let k=0;k<=200;k++){
          const angle=k*2.4,r=Math.sqrt(k)*(phone?1.76:2.87)
          const pt=[center[0]+r*Math.cos(angle),center[1]+r*Math.sin(angle)]
          const q=rayQA(...pt),op=q&&actions.handles.find(q,false,phone)
          if(op?.label?.includes(label)||op?.zone===label||op?.part?.key===label||op?.kind===label)return pt
        }
        throw Error('Missing grip '+[label,x,y,z,center])
      }
      window.stateQA=()=>[actions.active?.op?.kind,actions.active?.op?.label,actions.active?.op?.zone,actions.active?.progress]
      window.poseQA=(n=0)=>{
        for(let j=0;j<n;j++)simulate()
        avatar.patient.update(1995,true);avatar.scene.updateMatrixWorld(true)
        avatar.instruments.update(performance.now()+325)
        return avatar.instruments.contact.toArray()
      }
      window.pure=()=>[s.health,s.mind,s.pain,s.taps,s.power,s.marks.length,Object.keys(s.loose).length]
      window.tips=()=>{
        const op=actions.active.op
        return op.e.digits.map(row=>row.map(o=>o.bend))
      }
      for(let i=0;i<62;i++)simulate()
      Object.assign(faceState,{blink:0,flinch:0,stress:0,jaw:0,clench:0})
      useTool(12)
    }""")
    base = ev("pure()")

    def grip(label, x, y, z=40, kind='precision'):
        pt = ev('([s,x,y,z])=>pickQA(s,x,y,z)', [label,x,y,z])
        press(pt)
        assert ev('stateQA()[0]') == kind, (pt,label,ev('stateQA()'))
        ev("actions.tick(actions.active.start+310)")
        return pt

    if phone:
        tap('#pinchMode button:nth-of-type(2)')
        assert ev('!pinchCamera')
    for label,x,y,z,zone in [('finger',246,304,-9,'finger'),('右大脚趾',291,568,26,'toe')]:
        ev(f'preciseView({x},{y-5},{z},132)')
        px,py = grip(label,x,y,z)
        assert ev('stateQA()[2]') == zone
        start = ev("tips()")
        f = ev("actions.active.op.f")
        move((px-8,py-27))
        if phone:
            touch('Start',(px-8,py-27),(px+36,py-27))
            touch('Move',(px-18,py-38),(px+57,py-5))
            # The compositor may coalesce moves until the next frame.
            page.wait_for_function("actions.active?.raise>0 && actions.active?.roll>.15 && !grab",
                                   polling=24, timeout=2400)
            touch('End',(px+57,py-5),first=2)
            move((px-10,py-33))
            assert ev("actions.active?.op.f") == f,ev("eventsQA.slice(-12)")
        else:
            page.mouse.wheel(0,-78)
            page.wait_for_function("actions.active.raise>1",timeout=3500)
            page.keyboard.press('e')
            assert ev("actions.active.roll>.05")
        ev("poseQA(26)")
        end = ev("tips()")
        angles = [max(abs(u-v) for u,v in zip(a,b)) for a,b in zip(start,end)]
        assert angles[f] > .02 and max(angles[:f]+angles[f+1:]) < .045, (label, angles)
        release()
        ev("poseQA(52)")
        assert ev("!actions.active && !avatar.patient.precision.current && !grab")
    if phone:
        tap('#pinchMode button:nth-of-type(1)')
        assert ev('pinchCamera')
    assert ev("pure()") == base
    print('OK ', device, 'finger and toe, rotation, height adjustment and continued grip', flush=True)

    ev("preciseView(314,76,43,174)")
    x,y=grip('下唇',314,91)
    x+=7
    y+=24
    move((x,y))
    ev('poseQA()')
    initial=ev('''()=>{
        const h=actions.active,c=avatar.controls.camera
        window.fixedHandle=h
        window.pivotQA=avatar.instruments.contact.clone()
        avatar.instruments.hide()
        window.viewQA=c.quaternion.clone()
        window.tipQA=()=>pivotQA.clone().project(c).toArray().slice(0,2)
        window.gripQA=()=>[...h.pull.toArray(),h.progress,h.raise,h.roll]
        return [gripQA(),tipQA()]
    }''')
    if phone:
        touch('Start',(x,y),(x-43,y-38))
        touch('Move',(x,y),(x+42,y-81))
        page.wait_for_function("avatar.controls.camera.quaternion.angleTo(viewQA)>.12",polling=18)
        touch('Start',(x,y),(x+42,y-81),(x-16,y-84))
        touch('Move',(x,y),(x+42,y-81),(x-59,y-84))
        page.wait_for_function("actions.active.pixelScale<actions.active.scale",polling=16)
        touch('End',(x-59,y-84),first=3)
        touch('End',(x+42,y-81),first=2)
        # The second touch can also tap a control while the first
        # remains captured. It has no emulated primary mouse click.
        def tap_while_held(selector):
            b=page.locator(selector).bounding_box()
            inside=(b['x']+b['width']/2,b['y']+b['height']/2)
            touch('Start',(x,y),inside)
            touch('End',inside,first=2)
        tap_while_held('#pinchMode button:nth-of-type(2)')
        assert ev('!pinchCamera && fixedHandle===actions.active')
        tap_while_held('#pinchMode button:first-of-type')
        assert ev('pinchCamera && fixedHandle===actions.active')
        tap_while_held('#camera')
        assert ev("actions.active.look && el('camera').classList.contains('gripView')")
        move((x-50,y+13))
        x-=50
        y+=13
        tap_while_held('#camera')
        assert ev("!actions.active.look && !avatar.controls.mode")
    else:
        page.keyboard.down('Alt')
        move((x+82,y-36))
        assert ev("avatar.controls.camera.quaternion.angleTo(viewQA)>.12")
        page.mouse.wheel(0,-91)
        page.wait_for_function("actions.active.pixelScale<actions.active.scale",polling=16)
        page.keyboard.up('Alt')
        x+=82
        y-=36
        page.keyboard.press("v")
        assert ev("actions.active.look && el('camera').classList.contains('gripView')")
        move((x-49,y+32))
        x-=49
        y+=32
        page.keyboard.press("v")
        assert ev("!actions.active.look && !avatar.controls.mode")
    ev('poseQA()')
    assert ev("fixedHandle===actions.active")
    result=ev("[gripQA(),tipQA()]")
    assert math.dist(result[0],initial[0])<1e-5,(initial,result)
    assert math.dist(result[1],initial[1])<.001,(initial,result)
    move((x-18,y-13))
    assert ev("fixedHandle===actions.active")
    assert math.dist(ev("gripQA()"),initial[0])>.21
    release()
    assert ev("!actions.active && !grab")
    ev("poseQA()")
    print('OK ',device,'orbit around tweezer tip without transferring the accumulated pull',flush=True)
    ev("preciseView(314,76,43,161)")
    for label,x,y,dy in [('上眼睑',300,69,49),('下眼睑',300,75,40),('上唇',314,90,-34),('下唇',314,92,38)]:
        px,py=grip(label,x,y)
        assert label in ev('stateQA()[1]')
        a=ev("poseQA()")
        move((px,py+dy))
        b=ev("poseQA()")
        assert math.dist(a,b)>.5 and (a[1]-b[1])*dy>0, (label,a,b)
        if '眼' in label:
            assert ev("avatar.patient.face.eyes[1]<.05 && !outsideBody('rightEye')")
        else:
            assert ev("avatar.patient.face.open>.2 && Math.abs(avatar.patient.face.bias)>.25")
        release()
        ev("poseQA()")
        assert ev("!avatar.patient.face.pincer && !avatar.patient.face.bias && !actions.active")
    # A shut eye is surface, not a target behind a closed eyelid.
    ev("faceState.blink=1;poseQA()")
    px,py=grip('上眼睑',300,73)
    move((px,py-45))
    ev("poseQA()")
    assert ev("avatar.patient.face.eyes[0]<.4 && avatar.patient.face.eyes[1]>.99")
    abort()
    ev("faceState.blink=0;poseQA()")
    assert ev("pure()") == base
    print('OK ', device, 'upper/lower lids, shut eye, lip edges and moving tip', flush=True)


    # A long stroke brings in neighbours from the picked material.
    # Returning by a few pixels must work without first undoing the excess.
    for label,x,y,z,minimum in [('cloth',314,203,27,12.9),('hair',311,36,44,10.9),('skin',287,436,0,8.5)]:
        # Convert the physical travel limit to screen pixels at this
        # magnification. A fixed 125 px no longer reaches it on tall phones.
        ev(f'preciseView({x},{y},{z},{720 if label == "hair" else 319})')
        px,py=grip(label,x,y,z)
        travel=ev('''()=>{
          const c=actions.active
          return Math.ceil(c.range/(c.pixelScale||c.scale)*roomFrame.span/627)+12
        }''')
        move((px+travel,py))
        ev("poseQA()")
        far=ev("[actions.active.pull.length(),actions.active.range,avatar.patient.precision.current.vector.length()]")
        assert abs(far[0]-far[1])<.001 and far[2]>minimum,(label,far)
        move((px+travel-6,py))
        ev("poseQA()")
        near=ev("[actions.active.pull.length(),avatar.patient.precision.current.vector.length()]")
        assert near[0]<far[0]-.4 and near[1]<far[2]-.01,(label,near,far)
        abort()
        ev("poseQA()")
    assert ev("pure()")==base
    print('OK ',device,'progressive support and immediate pull reversal on cloth, hair and skin',flush=True)

    for label,x,y,z in [('纱布',56,300,-3)]:
        ev(f'preciseView({x},{y},{z},222)')
        a=ev('JSON.stringify(avatar.ward.fixtures.layout())')
        px,py=grip(label,x,y,z)
        ev("""()=>{
         const obj=actions.active.origin.patch
         window.clothQA=obj.geometry.attributes.position.array
         window.originalQA=clothQA.slice()
        }""")
        move((px+24,py-38))
        ev("poseQA()")
        assert ev("clothQA.some((x,k)=>Math.abs(x-originalQA[k])>.35)")
        assert ev("JSON.stringify(avatar.ward.fixtures.layout())") == a
        abort()
        ev("poseQA()")
        assert ev("clothQA.every((x,k)=>x===originalQA[k])")
    for x,y,z in [(246,83,-13),(237,383,-31)]:
        ev(f'preciseView({x},{y},{z},222)')
        assert ev("()=>{const p=avatar.controls.hit(313.5,313.5,true);return !p?.patch}")
    print('OK ',device,'gauze grip, bedding excluded and cancel',flush=True)

    # The projected point stays fixed when zooming an angled close-up.
    ev('preciseView(314,76,43,195,.60,.21)')
    if not phone:
        pt = ev('screenAt(300,74,46)')
        q = ev('pt=>window.worldQA=rayQA(...pt).world.toArray()',pt)
        page.mouse.move(*pt)
        page.mouse.wheel(0,-121)
        page.wait_for_function('avatar.controls.state.distance<185',timeout=3500)
        after = ev('screenAt(worldQA[0],-worldQA[1],worldQA[2])')
        assert math.dist(pt,after)<.8,(pt,q,after)
        ev('preciseView(237,383,-31,222)')
        x,y=ev("screenAt(237,383,-31)")
        page.keyboard.down("Alt")
        press((x,y))
        move((x+36,y-22))
        release()
        page.keyboard.up("Alt")
        assert ev("!actions.active && Math.abs(avatar.controls.state.tilt)>.07")
    ev('preciseView(243,263,-10,291,.84,-.28)')
    tap('#drag')
    px,py=ev('screenAt(243,263,-16)')
    press((px,py))
    assert ev("!!grab?.edge && grab.spatial")
    move((px+8,py-50))
    assert ev("Math.abs(grab.depthLift)>4"),ev("[grab.height,grab.depthLift]")
    if not phone:
        y0=ev('grab.height')
        page.keyboard.down('Alt')
        move((px+8,py-87))
        page.keyboard.up('Alt')
        assert ev("grab.reach>4 && grab.height>"+str(y0))
        page.keyboard.down('Shift')
        move((px+57,py-101))
        page.keyboard.up('Shift')
        assert ev("grab.twisting && grab.roll-grab.baseRoll>.37 && grab.raise>1")
    release()
    assert ev('pure()') == base
    tap('#drag')
    print('OK ',device,'surface-centred zoom, orbit, oblique grip and signed height',flush=True)

    # Selecting a visible iris or an open slit must still be possible
    # with the fine tip. A cancellation cannot leak game state.
    ev('useTool(12);preciseView(314,72,43,243)')
    for cancel in [True,False]:
        px,py=grip('rightEye',300,72,46,'part')
        move((px-80,py+57))
        assert ev("actions.active.progress>.97")
        if cancel:
            abort()
            ev("poseQA()")
            assert ev("pure()")==base
        else:
            release()
            ev("poseQA()")
            assert ev("outsideBody('rightEye')&&!outsideBody('leftEye')")
    ev("""()=>{
      s.health=s.mind=100;s.pain=0;s.coma=false;s.loose={};s.marks=[];s.outfit='underwear'
      drawWounds();rebuildRig();useTool(0);bladeLevel(3)
      preciseView(314,201,21,236)
    }""")
    press(ev('screenAt(314,177,21)'))
    release()
    assert ev("!!actions.pending && !actions.active")
    press(ev('screenAt(314,177,21)'))
    for k in range(1,7):
        move(ev(f'screenAt(314,{177+47*k/6},21)'))
    release()
    ev("useTool(12);poseQA()")
    assert ev("s.marks.some(m=>m.i===0&&m.trace.length>7)")
    px,py=grip('lip',314,203,21,'lip')
    move(ev('screenAt(352,203,21)'))
    assert ev("actions.active.progress>.88")
    release()
    ev("poseQA()")
    assert ev("s.marks.some(m=>m.spread>.88)")
    print('OK ',device,'tweezers on exposed eye, cancelled extraction, retained opening',flush=True)
    assert not errors,errors
    page.close()


if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('file',nargs='?',type=Path,default=ROOT/'dist'/'Undying.html')
    parser.add_argument('--only',choices=['desktop','touch'])
    args=parser.parse_args()
    content=args.file.read_bytes()
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),
                                   args=['--enable-unsafe-swiftshader'])
        for mode in ([args.only] if args.only else ['desktop','touch']):
            check(browser,content,mode)
        browser.close()
