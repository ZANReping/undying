"""Real pointer tests for a clean sample and the manual awakening control."""
import argparse
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

from browser import launch_page, ROOT
from interactions import setup


def check(browser, data, mode):
    phone = mode == 'touch'
    page, errors = launch_page(browser, data, touch_gl=phone)
    setup(page)
    ev = page.evaluate
    client = page.context.new_cdp_session(page)

    def press(selector):
        button = page.locator(selector)
        button.tap() if phone else button.click()

    def touch(kind, *points):
        fingers = [dict(id=i+1, x=x, y=y) for i, (x, y) in enumerate(points)]
        client.send('Input.dispatchTouchEvent', dict(type='touch'+kind, touchPoints=fingers))

    ev("""()=>{
      window.testTime=4000
      window.stepSample=(n=1)=>{
        const f=organFocus,lab=f.study
        for(let i=1;i<n;i++)lab.update(testTime+=16.667)
        avatar.render(testTime+=16.667)
        const b=lab.item
        return {name:lab.label,rest:b.rest,held:!!lab.world.held,
                state:el('sampleState').textContent,pin:!el('samplePin').hidden,
                center:b.p.toArray(),height:b.cord?.enabled?Math.max(...b.cord.coords.map(p=>p.z)):b.p.z,
                deform:b.spring?.displacement,yaw:f.yaw,zoom:f.zoom,roll:f.roll}
      }
      // Search from the middle towards the silhouette. A folded loop
      // can contain gaps, so request a real triangle, not a box pick.
      window.screenSample=()=>{
        const f=organFocus,mesh=f.study.item.mesh
        const b=el('organView').getBoundingClientRect(),ray=new THREE.Raycaster()
        const hits=[]
        mesh.updateWorldMatrix(true,false)
        for(let i=0;i<200;i++){
          const r=.043*Math.sqrt(i),x=r*Math.sin(i*2.4),y=r*Math.cos(i*2.4)
          ray.setFromCamera({x,y},f.camera)
          mesh.raycast(ray,hits)
          if(hits.length)return [b.x+.5*(x+1)*b.width,b.y+.5*(1-y)*b.height]
        }
        throw new Error('No visible sample')
      }
      window.savedWard=()=>JSON.stringify([s,{...localStorage}])
      window.beforeLab=savedWard()
    }""")
    page.keyboard.press('b')
    press('#tryTissue')
    base = ev('stepSample()')
    assert base['name'] == '小肠' and base['rest'] and not base['pin'], base
    assert ev("organFocus.study.item.mesh.geometry !== organFocus.study.source.mesh.geometry")
    press('#sampleLift')
    lift = ev('stepSample(94)')
    assert lift['pin'] and lift['held'] and lift['height'] > base['height'] + 12, lift
    rest = ev('stepSample(245)')
    assert rest['rest'] and not rest['pin'] and not rest['held'], rest
    print('OK ', mode, 'demonstration lifted a real loop, released and settled', flush=True)
    press('#organHome')
    base = ev('stepSample()')
    view = page.locator('#organView').bounding_box()
    x, y = ev('screenSample()')
    empty = (view['x'] + view['width'] * .09, view['y'] + view['height'] * .32)
    if phone:
        # A camera gesture stays a camera gesture if the second finger
        # happens to land on the sample, and vice versa.
        touch('Start', empty)
        touch('Start', empty, (x, y))
        touch('Move', empty, (x+43, y-34))
        touch('End')
        page.wait_for_function('Math.abs(organFocus.roll)>.04', timeout=30000)
        rotated = ev('stepSample()')
        assert not rotated['held'] and rotated['rest'] and not rotated['pin'], rotated
        assert abs(rotated['roll']) > .04 and abs(rotated['zoom']-1) > .04, rotated
        press('#organHome')
        base = ev('stepSample()')
        x, y = ev('screenSample()')
        touch('Start', (x,y))
        touch('Move', (x+13,y-33))
        page.wait_for_function('organFocus.study.item.active', timeout=30000)
    else:
        page.mouse.move(*empty)
        page.mouse.down()
        page.mouse.move(empty[0]+36,empty[1]-12)
        page.mouse.up()
        rotated = ev('stepSample()')
        assert rotated['rest'] and abs(rotated['yaw']-base['yaw']) > .1
        press('#organHome')
        base = ev('stepSample()')
        x, y = ev('screenSample()')
        page.mouse.move(x,y)
        page.mouse.down()
        page.mouse.move(x+13,y-33,steps=4)
    raised = ev('stepSample(24)')
    assert raised['pin'] and raised['held'] and raised['height'] > base['height']+3, raised
    # Chromium coalesces pointer movement until the next animation frame.
    # Advance the physics only after delivery to the primary material pin.
    target = ev('organFocus.study.world.held.pin.target.z')
    if phone:
        second = (x-64,y+50)
        touch('Start', (x+13,y-33), second)
        touch('Move', (x+13,y-33), (second[0]-12,second[1]-46))
    else:
        page.mouse.wheel(0,-180)
    page.wait_for_function('z=>organFocus.study.world.held?.pin?.target.z > z+2', arg=target, timeout=30000)
    higher = ev('stepSample(29)')
    assert higher['height'] > raised['height']+2 and higher['zoom'] == raised['zoom'], (raised,higher)
    if phone:
        touch('Cancel')
        page.wait_for_function('!organFocus.study.world.held', timeout=30000)
        result = ev('stepSample(5)')
        assert result['rest'] and result['center'] == base['center'], result
    else:
        page.mouse.up()
        result = ev('stepSample(212)')
        assert result['rest'] and result['height'] < raised['height'], result
    assert not result['pin'] and not result['held']
    print('OK ', mode, 'orbit, material hit, independent height, release or cancel', flush=True)
    if phone:
        # The horizontal margins are part of the touch surface in
        # landscape. Moving there with the second finger still lifts.
        page.set_viewport_size(dict(width=740,height=355))
        press('#organHome')
        ev('stepSample()')
        border = page.locator('.organStage').bounding_box()
        canvas = page.locator('#organView').bounding_box()
        x,y = ev('screenSample()')
        margin = (border['x']+9,border['y']+.73*border['height'])
        assert margin[0]+4<canvas['x'], (border,canvas)
        assert ev('p=>document.elementFromPoint(...p).matches(".organStage")',margin)
        touch('Start',(x,y))
        touch('Start',(x,y),margin)
        prev = ev('organFocus.study.world.held.pin.target.z')
        touch('Move',(x,y),(margin[0],margin[1]-36))
        page.wait_for_function('z=>organFocus.study.world.held.pin.target.z>z+3',arg=prev,timeout=30000)
        touch('Cancel')
        page.wait_for_function('!organFocus.study.world.held',timeout=30000)
        page.set_viewport_size(dict(width=390,height=844))
        print('OK  second finger in landscape margins', flush=True)
    page.select_option('#organList','rightLung')
    # Immediate click before rendering the next camera.
    press('#sampleLift')
    ev('stepSample()')
    organ = ev('stepSample(92)')
    assert organ['pin'] and organ['held'] and organ['deform']>1, organ
    press('#sampleLift')
    end = ev('stepSample(210)')
    assert end['rest'] and not end['pin'] and end['deform'] == 0, end
    page.select_option('#organList','colon')
    ev('stepSample()')
    press('#sampleLift')
    ev('stepSample(46)')
    press('#tryTissue')
    assert ev("!organFocus.study && el('samplePin').hidden && el('sampleTools').hidden")
    ev("avatar.render(testTime+=100)")
    page.select_option('#organList','spine')
    assert page.locator('#tryTissue').is_disabled()
    press('#close')
    page.wait_for_function('!organFocus')
    assert ev("savedWard()===beforeLab && !avatar.model.children.some(o=>o.name==='Specimen study')")
    print('OK ', mode, 'solid response, switching, cleanup, untouched ward and saves', flush=True)

    def coma():
        ev("""()=>{
          Object.assign(s,{motion:true,health:83,mind:0,pain:46,coma:true,combo:2})
          drawWounds();hud()
          window.testCycles=s.cycles
          window.testArm=rig[1].main
          advance(20000)
          advance(80000)
        }""")
        assert ev("isDown()&&!el('recover').hidden&&s.cycles===testCycles")

    coma()
    press('#recover')
    assert ev("""s.health===100&&s.mind===100&&s.pain===0&&!isDown()&&s.cycles===testCycles+1&&
       el('recover').hidden&&waking.active&&rig[1].main===testArm&&faceState.blink===1&&
       !Object.keys(s.loose).length&&!JSON.parse(localStorage.getItem(key)).coma""")
    ev("""()=>{
      simulation.last=waking.start
      window.afterBed=ms=>{
        const t=waking.start+ms
        while(simulation.last<t-17)advance(simulation.last+16.667)
        advance(t)
        avatar.patient.update(t,s.outfit==='sailor')
        return {active:waking.active,eyes:avatar.patient.face.eyes.slice(),breath:faceState.breath,open:avatar.patient.face.open}
      }
    }""")
    first = ev('afterBed(625)')
    second = ev('afterBed(820)')
    last = ev('afterBed(1950)')
    assert first['breath']>1 and .21<min(first['eyes'])<.4 and first['open']>.16, first
    assert min(second['eyes'])>.62 and not last['active'] and max(last['eyes'])<.01, (second,last)
    page.emulate_media(reduced_motion='reduce')
    coma()
    press('#recover')
    assert ev("!isDown()&&!waking.active&&faceState.blink===0&&s.cycles===testCycles+1")
    print('OK ', mode, 'manual restoration, retained arm pose, awakening and reduced motion')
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
