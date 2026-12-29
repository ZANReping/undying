"""R14 offline controls. Use real pointer capture and explicit simulation time."""
import argparse
import os
from pathlib import Path

from playwright.sync_api import sync_playwright
from browser import launch_page, ROOT
from interactions import setup


def check(browser, data, device):
    phone = device != 'mouse'
    page, errors = launch_page(browser, data, touch_gl=device == 'touch')
    setup(page)
    ev = page.evaluate
    cdp = page.context.new_cdp_session(page) if phone else None

    def touch(phase, *points):
        cdp.send('Input.dispatchTouchEvent', dict(type='touch' + phase,
                 touchPoints=[dict(id=i+1, x=p[0], y=p[1]) for i, p in enumerate(points)]))

    def press(xy):
        if phone:
            touch('Start', xy)
        else:
            page.mouse.move(*xy)
            page.mouse.down()

    def drag(xy):
        if phone:
            touch('Move', xy)
        else:
            page.mouse.move(*xy)

    def release():
        if phone:
            touch('End')
        else:
            page.mouse.up()

    def activate(target):
        item = page.locator(target)
        item.tap() if phone else item.click()

    ev("""()=>{
      window.gripState=()=>JSON.stringify([s.health,s.pain,s.mind,s.total,s.taps,s.marks,s.log])
      window.lockGrip=()=>{
       let c=actions.active
       c.start-=448;actions.tick(performance.now())
       if(!c||c.closure!==1||!actions.preview[0]?.grasp)throw Error('Grip not reversible')
       if(avatar)refresh()
       return c.threshold*renderArea.getBoundingClientRect().width/627
      }
      window.isClear=()=>!actions.active&&!actions.preview.length&&el('toolProgress').hidden
      window.wear=dress=>{s.outfit=dress;drawWounds();refresh()}
      place(287,438,341);useTool(1)
    }""")
    x,y = ev("screenAt(287,438)")
    base = ev("gripState()")
    # Taps, holding still, and early pulls cannot write a transient stroke.
    press((x,y))
    release()
    assert ev("gripState()") == base and ev("isClear()")
    press((x,y))
    distance = ev("lockGrip()")
    release()
    assert ev("gripState()") == base and ev("isClear()")
    for scenario in ['return','cancel','relax']:
        ev('s.motion=true')
        press((x,y))
        distance = ev("lockGrip()")
        drag((x+distance*.8,y))
        if phone:
            page.wait_for_function('actions.active?.progress>.5',polling=20,timeout=2600)
        assert ev("actions.active.progress>.5 && actions.active.progress<1 && actions.active.origin===actions.active.q")
        assert ev("refresh().stretch>2 && s.marks.length===0")
        if scenario == 'return':
            drag((x+distance*.18,y))
            if phone:
                # A mobile compositor can coalesce two moves in one frame.
                # Wait for the new coordinate to reach the gesture listener.
                page.wait_for_function('actions.active?.progress<.32',polling=20,timeout=2600)
            assert ev("actions.active.progress<.32")
        elif scenario == 'cancel':
            if phone:
                touch('Start',(x+distance*.8,y),(x+distance*.8-58,y-37))
            else:
                page.keyboard.press('Escape')
        release()
        if scenario == 'relax':
            assert ev("actions.current(performance.now()).phase==='relax'")
        ev("actions.tick(performance.now()+500)")
        assert ev('gripState()') == base and ev('isClear()')
        assert not ev('refresh().stretch || avatar.patient.tissue.patch.visible')
    ev("s.motion=false")
    press((x,y))
    distance = ev("lockGrip()")
    drag((x+distance*1.41,y+3))
    drag((x+distance*1.72,y-21))
    release()
    assert ev("isClear()&&s.taps===1&&s.marks.length===1&&s.marks[0].tear&&s.health===94")
    assert ev("s.marks[0].trace.length>=4 && !s.marks[0].grasp")
    print('OK ',device,'press, release, cancel, retreat, rebound, one tear beyond the threshold')

    ev("wear('gym');place(314,192,340);useTool(1)")
    x,y = ev("screenAt(303,195)")
    press((x,y))
    distance = ev("lockGrip()")
    drag((x+distance*1.37,y+6))
    release()
    assert ev("s.health===94&&s.marks.at(-1).cloth&&s.marks.at(-1).outfit==='gym'")
    assert ev("refresh().cloth>0")
    ev("wear('classic')")
    assert not ev("refresh().cloth")
    ev("wear('gym')")
    assert ev("refresh().cloth>0")
    print('OK ',device,'cloth tear, no body damage, changing and restoring the garment')

    # A complete stroke crosses the UI region boundary at the waist.
    ev("useTool(0);bladeLevel(1)")
    press(ev("screenAt(306,163)"))
    release()
    assert ev("!!actions.pending && !actions.active")
    press(ev("screenAt(306,163)"))
    for h in [168,174,180,186,190]:
        drag(ev("screenAt(306,"+str(h)+")"))
    release()
    assert ev("s.taps===3 && s.marks.length===3 && s.health===94 && s.marks.at(-1).cloth")
    assert ev("refresh().windows===0")
    ev("useTool(5)")
    press(ev("screenAt(324,191)"))
    release()
    assert ev("s.health===94 && s.marks.at(-1).cloth && refresh().heat>0")
    ev("useTool(7)")
    xy = ev("screenAt(310,203)")
    press(xy)
    release()
    ev("actions.tick(actions.active.start+actions.active.duration*.73)")
    assert ev("actions.preview[0].plane.f>.7 && actions.active.contour.radius>25")
    assert ev("s.taps===4 && actions.preview[0].cloth")
    # The saw now partitions the whole torso. Cancel that transaction
    # and create a local opening for the following inspection tests.
    ev("actions.cancel();useTool(0);bladeLevel(3)")
    assert ev("!trunk.cuts.length && s.taps===4 && !actions.preview.length")
    press(ev("screenAt(300,203)"))
    release()
    assert ev("!!actions.pending && !actions.active")
    press(ev("screenAt(300,203)"))
    for x in [305,310,315,320]:
        drag(ev("screenAt("+str(x)+",203)"))
    release()
    assert ev("s.taps===5 && !actions.active && refresh().windows>0 && avatar.patient.organs.group.visible")
    assert ev("avatar.patient.organs.state.injuries>0 && avatar.patient.organs.part('bowel').damage>0")
    print('OK ',device,'waist continuity, cloth heat and curved saw guide, deep layer access')

    # Open real interactive inspection with the monitor. Click/tap a
    # visible organ using the actual orthographic camera framing.
    ev("avatar.render(1650);waveform(1650)")
    original = ev("gripState()")
    serial = ev('avatar.patient.mesh.geometry.attributes.position.version')
    activate('#vitals')
    ev("avatar.render(1820)")
    assert ev('avatar.patient.mesh.geometry.attributes.position.version') == serial
    assert ev("""()=>{
      const active=s.motion
      s.motion=false
      avatar.render(1830)
      const frame=avatar.renderer.info.render.frame
      avatar.render(1875)
      s.motion=active
      return avatar.renderer.info.render.frame===frame && !el('figure').hidden
    }""")
    assert ev("dialog.open && organFocus && !el('organChanges').hidden && el('organList').options.length===21+Object.keys(headOrgans).length")
    assert ev("""()=>{
      const b=el('organView').getBoundingClientRect()
      return Math.abs(b.width/b.height-706/856)<.01&&b.width>160&&dialog.scrollWidth<=dialog.clientWidth
    }""")
    xy = ev("""()=>{
      const b=el('organView').getBoundingClientRect()
      const u=new THREE.Vector3(299,-142,13).project(organFocus.camera)
      return [b.x+b.width*(1+u.x)/2,b.y+b.height*(1-u.y)/2]
    }""")
    press(xy)
    release()
    assert ev("organFocus.pick==='rightLung' && !el('isolatePart').disabled")
    activate('#isolatePart')
    ev("avatar.render(1960)")
    assert ev("organFocus.single && avatar.patient.organs.parts.filter(o=>o.mesh.visible).length===1")
    if phone:
        b = page.locator('#organView').bounding_box()
        x, y = b['x']+b['width']/2,b['y']+b['height']/2
        touch('Start',(x-24,y),(x+24,y))
        touch('Move',(x-35,y-16),(x+35,y+16))
        touch('End')
        assert ev('organFocus.zoom<.88 && Math.abs(organFocus.roll)>.25')
    else:
        b = page.locator('#organView').bounding_box()
        page.mouse.move(b['x']+b['width']*.5,b['y']+b['height']*.5)
        page.mouse.wheel(0,-390)
        page.wait_for_function("organFocus.zoom<1",polling=20,timeout=4000)
    activate('#organHome')
    assert ev('!organFocus.yaw&&!organFocus.pitch&&!organFocus.roll&&organFocus.zoom===1')
    activate('#isolatePart')
    activate('#ribsMode button:nth-child(2)')
    ev("avatar.render(2090)")
    assert ev("avatar.patient.organs.part('ribs').mesh.material.transparent")
    # Groups must show their real collection, and leaving the filter
    # restores the previous rib overlay. These state changes are view-only.
    assert ev("""()=>{
      const dropdown=el('organSystem'),all=new Set(),o=avatar.patient.organs
      for(let i=1;i<organSets.length;i++){
       dropdown.value=String(i);dropdown.onchange()
       o.update(2100+i,0,organFocus,false)
       const display=o.parts.filter(p=>p.mesh.visible)
       if(!display.length||display.length!==organFocus.visibleParts.size)return false
       const crop=organCamera(organFocus,o)
       if(!crop.every(Number.isFinite)||crop[3]<=10)return false
       for(const part of display){
        if(!organFocus.visibleParts.has(part.key))return false
        all.add(part.key)
       }
      }
      dropdown.value='0';dropdown.onchange()
      o.update(2110,0,organFocus,false)
      return all.size===26&&!organFocus.system&&organFocus.cage===1&&
        o.part('ribs').mesh.material.transparent&&el('quickVitals').textContent.includes('呼吸')
    }""")
    activate('#inspectBody')
    assert ev("!organFocus && !!el('modelView')")
    activate('#inspectOrgans')
    activate('#close')
    assert ev("gripState()")==original
    assert ev("!dialog.open && refresh().windows>0 && avatar.patient.organs.group.visible")
    print('OK ',device,'live picker, isolation, zoom, rotation, translucent ribs, no persistent UI edits')
    # Switching detail must keep gameplay but remove the internal pass.
    assert ev("""()=>{
      s.detail=false;drawWounds();refresh()
      const hidden=!avatar.patient.organs.group.visible
      s.detail=true;drawWounds();refresh()
      return hidden&&avatar.patient.organs.group.visible
    }""")
    ev("place(314,192,340);useTool(8)")
    press(ev("screenAt(310,203)"))
    release()
    assert ev("!refresh().windows&&!avatar.patient.organs.state.injuries")
    assert not errors,errors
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

