"""End-to-end operation of the R15 player with real pointer capture.

The bundle is served from memory. Time is stepped explicitly for the
contact solver and clamp delay so headless software GL and fast GPUs
use the same input sequence. No test-only hooks in the shipping game.
"""
import argparse
import os
from pathlib import Path

from playwright.sync_api import sync_playwright
from browser import launch_page, ROOT
from interactions import setup


def check(browser, data, device):
    phone = device == 'touch'
    page, errors = launch_page(browser, data, touch_gl=phone)
    setup(page)
    ev = page.evaluate
    cdp = page.context.new_cdp_session(page) if phone else None
    ev("""()=>{
      window.clockQA=1200
      window.settle=(n=0)=>{
        if(dirty)rebuildRig()
        const a=avatar
        for(let i=0;i<n;i++)a.loose.update(clockQA+=17,false)
        a.patient.update(clockQA+=17,s.outfit==='sailor')
        a.loose.update(clockQA,false)
        a.scene.updateMatrixWorld(true)
        return Object.keys(s.loose)
      }
      window.inspectPoint=(pt,manual=dragMode)=>{
        const r=renderArea.getBoundingClientRect(),x=(pt[0]-r.x)*627/r.width,y=(pt[1]-r.y)*627/r.height
        const q=avatar.controls.hit(x,y,true),op=actions.handles.find(q,manual)
        return [q?.p,q?.x,q?.y,q?.depthZ,op?.kind,op?.part?.key,op?.rib,q?.fabric,q?.loose?.key,q?.item?.label]
      }
      window.focusQA=(x,y,z,d,tilt=0,turn=0)=>{
        const c=avatar.controls
        c.reset(true)
        c.state.distance=d;c.state.center.set(x,-y,z)
        c.state.tilt=tilt;c.state.turn=turn;c.place()
        settle()
      }
      window.where=k=>{
        const a=avatar.loose.pieces.get(k)
        const {x,y,z}=a.p
        for(let j=0;j<21;j++){
          const pt=screenAt(x+(j?Math.sin(j*2.4)*j*.68:0),y+Math.cos(j*2.4)*j*.68,z)
          if(inspectPoint(pt)[8]===k)return pt
        }
        return null
      }
      window.orbitPoint=j=>{
        const p=avatar.patient.eyes.parts[j]
        return screenAt(314+(p.x-314)*.956,p.y+.3,46)
      }
      window.probe=(x,y,z)=>inspectPoint(screenAt(x,y,z),true)
      window.report=()=>[actions.active?.op?.kind,actions.active?.op?.part?.key,actions.active?.progress,s.marks.length,avatar.patient.tissue.stats.portals]
      window.vitals=()=>[s.health,s.mind,s.pain,s.taps,s.power]
      window.fresh=(outfit,x,y)=>{
        avatar.controls.cancel()
        s.motion=false;s.detail=true;s.coma=false;s.pain=0;s.health=s.mind=100
        s.loose={};s.marks=[];s.outfit=outfit
        drawWounds();rebuildRig();hud();useTool(0);bladeLevel(3)
        focusQA(x,y,21,236)
      }
      fresh('underwear',314,201)
    }""")
    print('Ready', device, flush=True)

    def point(x, y, z=21):
        return ev(f"screenAt({x},{y},{z})")

    def touch(kind, *points):
        fingers = [dict(id=i+1, x=x, y=y) for i, (x, y) in enumerate(points)]
        cdp.send('Input.dispatchTouchEvent', dict(type='touch'+kind, touchPoints=fingers))

    def press(a):
        if phone:
            touch('Start', a)
        else:
            page.mouse.move(*a)
            page.mouse.down()

    def move(a):
        if phone:
            touch('Move', a)
        else:
            page.mouse.move(*a)

    def release():
        if phone:
            touch('End')
        else:
            page.mouse.up()

    def cancel(a):
        if phone:
            touch('Start', a, (a[0]+41, a[1]+3))
            touch('End')
        else:
            page.keyboard.press('Escape')
            page.mouse.up()
        assert not ev("!!actions.active")

    def inspect(a):
        return ev("v=>inspectPoint(v)", a)

    def drag(a, b, kind, pliers=False, abort=False):
        press(a)
        assert ev("report()[0]") == kind, (a, inspect(a), ev("report()"), ev("el('line').textContent"))
        if pliers:
            assert ev("actions.active.closure < .05")
            ev("actions.tick(actions.active.start+310)")
            assert ev("actions.active.closure===1")
        move(b)
        report = ev("settle();report()")
        if abort:
            cancel(b)
        else:
            release()
        ev("settle()")
        return report

    def scalpel(x, top, bottom, depth=3):
        ev(f"useTool(0);bladeLevel({depth})")
        press(point(x, top))
        release()
        assert ev("!!actions.pending && !actions.active")
        press(point(x, top))
        assert ev("actions.active?.i===0")
        for i in range(1, 6):
            move(point(x, top+(bottom-top)*i/5))
        release()
        ev("settle()")
        assert ev("s.marks.some(m=>m.i===0&&m.trace.length>7)"), ev("s.marks.map(m=>m.trace?.length)")

    def repair(key):
        ev("useTool(11)")
        a = ev(f"where('{key}')")
        assert a, ev(f"s.loose.{key}")
        press(a)
        assert ev("report()[0]==='restore'"), inspect(a)
        release()
        ev("settle()")
        assert not ev(f"outsideBody('{key}')")

    # Draw, open, cancel, repeat. Cancelling must not write the preview.
    scalpel(314, 177, 224)
    page.locator('#drag').tap() if phone else page.locator('#drag').click()
    assert ev('dragMode')
    center, end = point(314, 203), point(352, 203)
    assert inspect(center)[4] == 'lip', inspect(center)
    old = ev("JSON.stringify(s)")
    part = drag(center, end, 'lip', abort=True)
    assert part[2] > .88, part
    assert ev("JSON.stringify(s)") == old
    assert ev("!avatar.patient.tissue.stats.portals")
    drag(center, end, 'lip')
    assert ev("avatar.patient.tissue.stats.portals>0&&s.marks.some(m=>m.spread>.9)"), ev("report()")
    center_info = inspect(center)
    assert center_info[4:6] == ['part', 'bowel'], center_info
    assert ev("JSON.parse(localStorage.getItem(key)).marks.some(m=>m.spread>.9&&m.peel?.length===4)")
    print('OK ', device, 'scalpel drag, cancellation, retained opening and live selection', flush=True)
    # Only the exposed object moves. A short pull or gesture change rolls back.
    old = ev("JSON.stringify(s)")
    drag(center, point(322, 208), 'part', abort=True)
    assert ev("JSON.stringify(s)") == old
    drag(center, point(322, 208), 'part')
    assert ev("JSON.stringify(s)") == old
    drag(center, point(360, 218), 'part')
    assert ev("outsideBody('bowel') && !avatar.patient.organs.part('bowel').mesh.visible")
    # A trailing loop may still cross the original aperture. Only
    # the transported external surface can now produce a bowel hit.
    origin_hit = inspect(center)
    assert origin_hit[5] != 'bowel' or origin_hit[8] == 'bowel', origin_hit
    assert ev("avatar.loose.pieces.get('bowel').cord.enabled")
    before = ev("vitals()")
    ev("settle(185)")
    assert ev("avatar.loose.pieces.get('bowel').rest")
    ev("focusQA(352,211,10,414)")
    contact = ev("where('bowel')")
    assert contact, ev("s.loose")
    drag(contact, point(392, 186), 'part')
    ev("settle(185)")
    assert ev("vitals()") == before
    assert ev("JSON.parse(localStorage.getItem(key)).loose.bowel.point[0] > 370")
    # A normal save/reload recreates the missing part at the saved transform.
    ev("""()=>{
      const cache=JSON.parse(localStorage.getItem(key))
      s.loose={};settle()
      s.loose=cache.loose;s.marks=cache.marks;drawWounds();settle(90)
    }""")
    assert ev("outsideBody('bowel') && avatar.loose.pieces.get('bowel').mesh.visible")
    repair("bowel")
    assert ev("s.marks.some(m=>m.spread>.9)&&avatar.patient.organs.part('bowel').mesh.visible")
    print('OK ', device, 'individual removal, second pickup, isolation, restore and save', flush=True)


    # Slide the right bank inward. Then open it with the pliers.
    ev("focusQA(314,201,21,236);useTool(1)")
    lip = ev("""()=>{
      for(let i=18;i<24;i+=.65){
        const pt=screenAt(314+i,203,21)
        if(inspectPoint(pt)[4]==='lip')return pt
      }
    }""")
    assert lip
    drag(lip, point(298,203), 'lip', pliers=True)
    assert ev("s.marks.every(m=>!m.spread)"), ev("s.marks.map(m=>m.spread)")
    old = ev("JSON.stringify(s)")
    press(center)
    release()
    assert ev("JSON.stringify(s)") == old
    drag(center, end, 'lip', pliers=True)
    assert inspect(center)[5] == 'bowel', inspect(center)
    drag(center, point(369,186), 'part', pliers=True)
    assert ev("outsideBody('bowel')")
    ev("settle(185);useTool(11)")
    # A length of bowel can lie across the abdomen. Confirm a regional
    # repair via visible abdominal skin, not through the loose surface.
    skin = ev("""()=>{
      for(const dy of [0,-5,5,-10,10,-14,14])for(const dx of [0,4,-4,8,-8,12,-12,16,-16,20,-20]){
        const p=screenAt(314+dx,203+dy,21),hit=inspectPoint(p)
        if(hit[0]===4&&!hit[8])return p
      }
    }""")
    assert skin, inspect(center)
    press(skin)
    release()
    ev("settle()")
    assert ev("Object.keys(s.loose).length===0 && !s.marks.length"), (inspect(skin), ev("report()"))
    print('OK ', device, 'push closed, plier opening and extraction, regional repair', flush=True)

    # A visible rib blocks the same pointer that can reach a part in a
    # nearby intercostal gap. Withdraw the heart and verify the bed reset.
    for level in (4, 3):
        ev(f"s.training.fatal.bought=5;setTraining('fatal',{level})")
        ev("fresh('gym',314,148)")
        scalpel(306,122,172)
        page.locator('#drag').tap() if phone else page.locator('#drag').click()
        assert ev('dragMode')
        drag(point(306,147),point(344,147),'lip')
        options = ev("""()=>{
          const found={}
          for(let y=135;y<166;y+=1.48){
            for(let x=315;x<325;x+=1.27){
              const p=screenAt(x,y,21),h=inspectPoint(p)
              if(h[6]&&!found.rib)found.rib=p
              if(h[5]==='heart'&&!found.heart){
                const safe=[[-.45,0],[.45,0],[0,-.45],[0,.45]].every(([u,v])=>
                 inspectPoint(screenAt(x+u,y+v,21))[5]==='heart')
                if(safe)found.heart=p
              }
            }
            if(found.heart&&found.rib)break
          }
          return found
        }""")
        assert options.get("rib") and options.get("heart"), (options,ev("report()"))
        assert inspect(options['rib'])[4]=='lip'
        before=ev('s.health')
        drag(options['heart'],point(363,157),'part')
        if level == 4:
            assert ev("outsideBody('heart')&&!isDown()&&!s.coma&&avatar.patient.organs.state.bpm===0")
            assert ev('s.health')==before-5
            print('OK ', device, 'heart at level four retains ordinary cost',flush=True)
    ev("setTraining('fatal',0)")
    assert ev("outsideBody('heart')&&isDown()&&s.coma&&avatar.patient.organs.state.bpm===0"),ev("s.loose")
    assert page.is_visible("#recover")
    ev("settle(215)")
    assert ev("isDown()&&outsideBody('heart')")
    if phone:
        page.locator('#recover').tap()
    else:
        page.locator('#recover').click()
    ev("settle()")
    assert ev("!isDown()&&!s.marks.length&&s.health===100&&Object.keys(s.loose).length===0"),ev("[vitals(),s.coma,s.cycles,s.loose]")
    print('OK ', device, 'rib occlusion, exposed heart, manual recovery and full restoration',flush=True)

    ev("fresh('classic',314,74);focusQA(314,72,43,243);useTool(1)")
    right = ev("orbitPoint(0)")
    left = ev("orbitPoint(1)")
    assert inspect(right)[5]=='rightEye' and inspect(left)[5]=='leftEye', (inspect(right),inspect(left))
    before = ev("vitals()")
    drag(right, point(261,89,43), 'part', pliers=True, abort=True)
    assert ev("vitals()")==before and not ev("Object.keys(s.loose).length")
    press(right)
    release()
    assert ev("vitals()")==before and not ev("Object.keys(s.loose).length")
    drag(right, point(265,86,43), 'part', pliers=True)
    assert ev("outsideBody('rightEye')&&!outsideBody('leftEye')")
    assert ev("!avatar.patient.eyes.parts[0].mesh.visible && avatar.patient.eyes.parts[1].mesh.visible")
    assert ev("avatar.patient.eyes.parts[1].mesh.geometry.index.count>6000")
    assert ev("avatar.patient.eyes.parts[0].effects.includes(1) && !avatar.patient.eyes.parts[1].effects.length")
    ev("settle(210)")
    assert ev("avatar.loose.pieces.get('rightEye').rest")
    assert ev("""()=>{
      const before=JSON.stringify(s),a=avatar.loose.pieces.get('rightEye'),p=a.p.clone()
      openModel('globe')
      const [right,left]=el('globePoses').querySelectorAll('small')
      const ok=right.textContent==='已移出'&&left.textContent==='支撑 100%'
      avatar.render(clockQA+=17)
      dialog.close();settle()
      return ok&&JSON.stringify(s)===before&&p.distanceTo(a.p)<.001&&a.mesh.visible
    }""")
    # Contacts at the old socket must not mark a globe resting elsewhere.
    ev("useTool(2)")
    press(right)
    release()
    ev("settle()")
    assert ev("s.marks.at(-1).orbits&1 && !avatar.patient.eyes.parts[0].damage")
    ev("focusQA(298,97,18,501)")
    repair("rightEye")
    assert ev("avatar.patient.eyes.parts.every(p=>p.mesh.visible)")
    print('OK ', device, 'independent eyes, cancelled pull, separation and individual repair', flush=True)

    ev("focusQA(314,72,43,243)")
    impact = point(334,74,46)
    for i in range(2):
        ev("useTool(2)")
        assert inspect(impact)[0] == 0, inspect(impact)
        press(impact)
        release()
        ev("settle()")
        assert ev("outsideBody('leftEye')") == bool(i), ev("avatar.patient.eyes.parts.map(p=>p.damage)")
    assert ev("!outsideBody('rightEye')")
    ev("settle(240)")
    assert ev("""()=>{
      const a=avatar.loose.pieces.get('leftEye')
      return a.rest && a.p.x>359 && a.p.z>=wardFloorZ+a.radius-.01
    }"""), ev("s.loose")
    ev("focusQA(342,122,18,552)")
    repair("leftEye")
    ev("settle(30)")
    assert ev("!outsideBody('leftEye') && avatar.patient.eyes.parts[1].damage===0")
    print('OK ', device, 'same-side support damage, rolling, finite rest and regeneration', flush=True)
    assert not errors, errors
    page.close()


if __name__ == '__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('file',nargs='?',type=Path,default=ROOT/'dist'/'Undying.html')
    p.add_argument('--only',choices=['mouse','touch'])
    args=p.parse_args()
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),
                                  args=['--enable-unsafe-swiftshader'])
        for mode in ([args.only] if args.only else ['mouse','touch']):
            check(browser,args.file.read_bytes(),mode)
        browser.close()

