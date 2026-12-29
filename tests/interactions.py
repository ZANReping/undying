"""Offline integration checks for pointer input, real surface hits and cancellation."""
import argparse
import math
import os
from pathlib import Path

from playwright.sync_api import sync_playwright
from browser import launch_page, ROOT


def setup(page):
    page.evaluate("""()=>{
      s.unlocked=[4,5,6,7];s.sound=false;s.motion=false;s.detail=true
      window.useTool=i=>{cooldown=0;select(i,true)}
      window.place=(x=314,y=308,d=1120)=>{
        const c=avatar.controls
        c.reset(true)
        c.state.distance=d;c.state.center.set(x,-y,0);c.place()
        avatar.patient.update(1100,s.outfit==='sailor')
        avatar.scene.updateMatrixWorld(true)
      }
      window.screenAt=(x,y,z=0)=>{
        let dx=x,dy=y
        {
          const v=new THREE.Vector3(x,-y,z).project(avatar.controls.camera)
          dx=(v.x+1)*313.5;dy=(1-v.y)*313.5
        }
        const r=renderArea.getBoundingClientRect()
        return [r.x+r.width*dx/627,r.y+r.height*dy/627]
      }
      window.refresh=()=>{
        avatar.patient.update(1100,s.outfit==='sailor')
        avatar.scene.updateMatrixWorld(true)
        return {...avatar.patient.tissue.stats}
      }
      place();useTool(0)
    }""")


def phone(browser, data):
    page, errors = launch_page(browser, data, touch_gl=True)
    setup(page)
    ev = page.evaluate
    client = page.context.new_cdp_session(page)

    def touch(kind, *points):
        fingers = [dict(id=i+1, x=x, y=y) for i, (x, y) in enumerate(points)]
        client.send('Input.dispatchTouchEvent', dict(type='touch'+kind, touchPoints=fingers))

    # Finger two must cancel the pending operation. The combined transform
    # of the camera keeps the point under the initial midpoint in view.
    x, y = ev('screenAt(286,434)')
    touch('Start', (x, y))
    assert ev("actions.pending?.i===0 && !actions.active && !actions.preview.length")
    touch('Start', (x, y), (x+48, y))
    assert ev('!actions.pending && !actions.active && !actions.preview.length')
    touch('Move', (x-12, y-27), (x+60, y+27))
    touch('End')
    assert ev("!s.taps && !s.marks.length && !actions.active")
    roll, dist, px, py = ev("""()=>{
      const {roll,distance}=avatar.controls.state
      return [roll,distance,...screenAt(286,434)]
    }""")
    assert abs(roll-math.atan2(54,72)) < .025, (roll, dist)
    assert abs(dist-1120*48/90) < 12, (roll, dist)
    # The finger midpoint stays fixed but the first end moves.
    assert math.hypot(px-(x-12), py-(y-27)) < 2.2, [x, y, px, py]
    ev("place()")
    page.locator('#drag').tap()
    x, y = ev('screenAt(243,263,-16)')
    touch('Start', (x, y))
    assert ev("grab?.c?.id===1 && !!grab.edge"), ev("grab?.c?.id")
    touch('Start', (x, y), (x+58, y))
    touch('Move', (x-2, y-31), (x+64, y+38))
    angle, roll, lift = ev('[grab.line.turn,grab.roll-grab.baseRoll,grab.raise]')
    assert .76 < angle < .85 and abs(roll)<1e-5 and 32 < lift < 38, [angle,roll,lift]
    assert ev("!el('gripLine').hidden && grab.line.weight===1")
    assert ev("!avatar.controls.state.roll && avatar.controls.state.distance===1120")
    touch('End')
    assert ev("!grab && !s.taps && !s.marks.length && !actions.active")
    page.locator('#drag').tap()
    # Touch dragging must create just one operation. A subsequent touch
    # on a different button must not send another compatibility click.
    x, y = ev('screenAt(286,433)')
    touch('Start', (x,y-12))
    touch('End')
    assert ev('!!actions.pending && !s.taps && !s.power')
    touch('Start', (x,y-12))
    touch('Move', (x,y+11))
    touch('End')
    assert ev('s.taps===1 && s.marks[0].trace.length>4')
    page.locator('#bladeDepth button').nth(2).tap()
    page.wait_for_function('s.blade===2',polling=30,timeout=2400)
    assert ev('s.taps===1')
    previous = ev("JSON.stringify(s)")
    page.locator('#inspectTool').tap()
    assert ev("dialog.open && el('inventoryList').children.length===25")
    for i in range(19):
        page.locator("#inventoryList button").nth(i).tap()
        assert ev(f"el('instrumentView').controls.i==={i}")
        ev(f"avatar.render({1700+i*130})")
        assert ev("""()=>{
            const c=el('instrumentView'),g=c.getContext('2d')
            return g.getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4===3&&v>0)
        }""")
    box=page.locator('#instrumentView').bounding_box()
    x=box['x']+box['width']/2
    y=box['y']+box['height']/2
    touch('Start',(x-24,y),(x+24,y))
    touch('Move',(x-32,y-33),(x+32,y+33))
    touch('End')
    assert ev("el('instrumentView').controls.roll>.31 && el('instrumentView').controls.zoom<.55")
    page.locator('#studioHome').tap()
    assert ev("el('instrumentView').controls.zoom===1")
    page.locator('#studioPlay').tap()
    assert ev("el('instrumentView').controls.play")
    page.locator('#close').tap()
    assert previous==ev("JSON.stringify(s)")
    print('OK  19 freely inspectable models, studio twist, zoom, playback and state isolation')
    # A compatibility click must not land on the backdrop of the shop
    # or a newly exposed part of the scene when the meter disappears.
    ev("s.unlocked=[];s.coins=500;cooldown=0")
    page.tap('#allTools')
    page.locator('#tools [data-tool="7"]').tap()
    assert ev("dialog.open && !s.unlocked.length && s.coins===500")
    page.locator('#close').tap()
    ev("s.unlocked=[7];useTool(7)")
    page.touchscreen.tap(*ev("screenAt(286,435)"))
    assert ev("!!actions.active && !el('toolProgress').hidden")
    page.locator('#toolProgress').tap()
    assert ev("!actions.active && !actions.preview.length && s.taps===1")
    assert not errors, errors
    page.close()
    print('OK  touch grip, roll, lift, stroke and second-finger cancellation', 'WebGL')


def desktop(browser, data):
    page, errors = launch_page(browser, data)
    setup(page)
    ev = page.evaluate
    ev("place(291,433,284)")
    # Use browser mouse events and the real deformed surface picker. Keep
    # animation still so all three passes follow exactly the same path.
    paths = []
    for level in range(3):
        ev("cooldown=0")
        for j in range(-26,27,4):
            x,y = ev(f"screenAt(288+Math.sin({j}*.112)*3.3,438+{j})")
            page.mouse.move(x,y)
            if j == -26:
                page.mouse.click(x,y)
                assert ev("!!actions.pending && !actions.active && !actions.preview.length")
                page.mouse.down()
            if j == 2:
                ev("actions.tick(actions.active.start+500)")
                assert ev("!el('toolProgress').hidden && actions.preview[0].trace.length>=7")
        page.mouse.up()
        stats = ev("refresh()")
        trace = ev("s.marks.at(-1)?.trace")
        assert ev("s.taps") == level+1
        assert len(trace) >= 14 and max(p[0] for p in trace)-min(p[0] for p in trace) > 4
        assert all(abs(p[3]-[.32,.661,1][level])<.01 for p in trace)
        assert not paths or stats['depth']>paths[-1]['depth']
        paths.append(stats)
    assert paths[0]['cortex']==0 and paths[1]['cortex']==0 and paths[2]['cortex']>0,paths
    print('OK  continuous mouse strokes and increasing depth', [round(o['depth'],2) for o in paths])
    xy = ev("screenAt(288,438)")
    ev("useTool(8)")
    page.mouse.click(*xy)
    healed = ev("refresh()")
    assert ev("s.marks.length===2") and not healed['cortex']
    ev("useTool(0)")
    page.locator('#bladeDepth button').nth(3).focus()
    page.keyboard.press("Space")
    assert ev('s.blade===3 && s.taps===3')
    start = ev("screenAt(288,419)")
    page.mouse.click(*start)
    assert ev("!!actions.pending && s.taps===3")
    page.click("#bladeStart")
    assert ev("actions.pending?.phase==='ready'&&!actions.active&&!actions.preview.length&&s.taps===3")
    page.mouse.click(*start)
    assert ev("s.marks.at(-1).trace[1][3]===1 && s.taps===4")
    ev("useTool(5)")
    page.mouse.move(*xy)
    page.mouse.down()
    heat = []
    for dt in [100,800,1900]:
        heat.append(ev(f"()=>{{actions.tick(actions.active.start+{dt});return refresh().heat}}"))
    assert 0 < heat[0] < heat[1] < heat[2] <= 1, heat
    page.mouse.up()
    assert ev("s.taps===5 && s.marks.at(-1).trace[0][3]===1")
    ev("useTool(9)")
    page.mouse.click(*xy)
    assert ev("!s.marks.some(m=>m.i===5)")
    print('OK  depth buttons, keyboard control, repair and progressive heating')
    ev("useTool(7)")
    for cancel in ["escape","meter","switch","blur","complete"]:
        page.mouse.click(*xy)
        assert ev('!actions.active.down && actions.active.duration>1500 && !rig[5].mark')
        ev('actions.tick(actions.active.start+actions.active.duration*.6)')
        assert ev("actions.preview[0].plane.f>.5 && !rig[5].mark && s.taps===5")
        if cancel=='escape':
            page.keyboard.press('Escape')
        elif cancel=='meter':
            page.locator('#toolProgress').click()
        elif cancel=='switch':
            ev("useTool(0);useTool(7)")
        elif cancel=='blur':
            ev("window.dispatchEvent(new Event('blur'))")
        else:
            assert ev("""()=>{
              const fx=avatar.instruments,c=actions.active,end=c.start+c.duration+1
              const axis=()=>new THREE.Vector3(1,0,0).applyQuaternion(fx.rack.children[0].quaternion)
              actions.tick(end-40);fx.update(end-40)
              const before=axis()
              actions.tick(end);fx.update(end+35)
              const same=axis().dot(before)
              actions.tick(1e8);fx.hide()
              return same>.995
            }""")
            assert ev('!!rig[5].mark && s.taps===6 && s.marks.filter(m=>m.cut).length===1')
            break
        assert ev("!actions.active && !actions.preview.length && !rig[5].mark && s.taps===5 && el('toolProgress').hidden")
    assert not errors, errors
    page.close()
    print('OK  timed saw, four cancellation routes, one committed operation')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('file',nargs='?',type=Path,default=ROOT/'dist'/'Undying.html')
    parser.add_argument('--only', choices=['desktop','touch'])
    args=parser.parse_args()
    content=args.file.read_bytes()
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),
                                   args=['--enable-unsafe-swiftshader'])
        if args.only in [None,'touch']:
            phone(browser,content)
        if args.only in [None,'desktop']:
            desktop(browser,content)
        browser.close()
