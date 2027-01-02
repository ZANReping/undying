"""Exercise the toolbar, isolated longitudinal view, pointer capture and saves."""
import os
from pathlib import Path
import runpy
import sys

from playwright.sync_api import sync_playwright

from browser import launch_page

guard = runpy.run_path(str(Path(__file__).with_name('body-material.py')))
BodyOnly = guard['BodyOnly']
launch_site = guard['launch_site']


def check(browser, path, touch):
    if path.is_dir():
        page, errors = launch_site(BodyOnly(browser), path, touch, False)
    else:
        page, errors = launch_page(BodyOnly(browser), path.read_bytes(), touch)
    ev = page.evaluate
    tap = page.tap if touch else page.click
    client = page.context.new_cdp_session(page)
    page.set_default_timeout(30000)

    def drag(x, y, dx, dy):
        if not touch:
            page.mouse.move(x, y)
            page.mouse.down()
            page.mouse.move(x+dx, y+dy, steps=12)
            page.mouse.up()
            return
        for i in range(14):
            client.send('Input.dispatchTouchEvent', {
                'type': 'touchStart' if i == 0 else 'touchEnd' if i == 13 else 'touchMove',
                'touchPoints': [] if i == 13 else [dict(x=x+dx*i/12, y=y+dy*i/12, id=1)]})

    def slider(name, fraction):
        box = page.locator('[data-setting="'+name+'"]').bounding_box()
        assert box
        width = box['width']
        drag(box['x']+width*.5, box['y']+box['height']/2, width*(fraction-.5), 0)

    ev("""()=>{
      window.stateBefore=JSON.stringify([s.marks,s.health,s.mind,s.pain,s.power,s.coins])
      window.clockTest=2000
      window.stepTool=(n=1)=>{for(let j=0;j<n;j++)renderFigure(clockTest+=80)}
      window.control=avatar.workshop.silicone
    }""")
    tap('#allTools')
    tap('.tool[data-tool="25"]')
    assert ev('s.selected===25 && el("toolBoxPanel").hidden && s.workshop[25].auto')
    tap('#workFold')
    tap('[data-contact="vagina"]')
    assert ev('!control.current && el("workHint").textContent.includes("下装")')
    tap('[data-contact="hand1"]')
    ev('stepTool(2)')
    assert ev('control.current.key==="hand1" && !control.current.cfg.degree')
    slider('stroke', .94)
    assert ev('control.current.cfg.stroke>90 && control.current.cfg.degree>0')
    slider('degree', .76)
    manual = ev('control.current.cfg.degree')
    assert 70 < manual < 85 and ev('!control.current.cfg.auto'), manual
    for key in ['foot6', 'hand2', 'foot5']:
        tap('[data-contact="'+key+'"]')
        ev('stepTool()')
        slider('stroke', .04)
        assert ev('control.current.key') == key
        assert ev('control.current.cfg.degree') == manual
    tap('[data-contact="mouth"]')
    ev('stepTool(4)')
    slider('depth', .93)
    assert ev('control.current.key==="mouth" && control.current.travel>2 && control.current.travel<=12')
    tap('#contactRemove')
    assert ev('!control.current && !control.mesh.visible')
    ev("""()=>{
      s.outfit='none';s.tights=0;dirty=true;stepTool(3)
    }""")
    tap('[data-contact="vagina"]')
    ev('stepTool(2)')
    assert ev('control.current?.key==="vagina" && bodyTissue.inlet>0')
    # Keep identity checks in the page. Returning a mesh would make
    # Playwright serialize the scene reachable through its parent.
    ev('void(window.originalMould=control.mesh)')
    tap('#contactLook')
    assert ev('control.current.cfg.natural && originalMould!==control.mesh && !originalMould.parent')
    assert ev('control.current.cfg.degree') == manual
    tap('#contactAuto')
    slider('depth', .15)
    assert ev('control.current.cfg.degree') > manual
    tap('#contactManual')
    assert ev('!el("contactPeaks").hidden && !el("contactActor").disabled && !el("contactPump").disabled')
    tap('#contactActor')
    tap('#contactPump')
    ev('stepTool(3)')
    assert ev('contactResponse.level>0 && control.section.liquid>0 && control.cycle.active')
    assert ev('el("contactActor").disabled && el("contactPump").disabled')
    ev('stepTool(2)')
    slider('degree', 0)
    assert ev('!control.current.cfg.auto && !control.current.cfg.degree')
    tap('#contactAuto')
    slider('depth', .5)
    ev('stepTool()')
    assert ev('control.current.cfg.auto && control.current.cfg.depth>40 && control.current.cfg.depth<60')
    ev('for(let i=0;i<48;i++)control.advanceWall(clockTest+=130);stepTool()')
    assert ev('!control.cycle.active && !el("contactActor").disabled && !el("contactPump").disabled')
    tap('#workFold')
    assert ev('!el("canalMonitor").hidden && control.section.profile && control.section.natural')
    tap('#canalFold')
    assert ev('el("canalMini").hidden')
    tap('#canalFold')
    # Record only the isolated longitudinal view. Keep every ward and
    # character draw disabled, including during the real pointer drag.
    ev("""()=>{
      let previous
      window.previewDelta=()=>{
        const r=avatar.renderer,draw=r.render,view=el('canalMini')
        r.render=function(scene,camera){
          if(scene.name!=='CanalMonitor')return draw.apply(this,arguments)
          window.testTorso=true
          try{return draw.apply(this,arguments)}finally{window.testTorso=false}
        }
        try{stepTool()}finally{r.render=draw}
        const pixels=view.getContext('2d').getImageData(0,0,view.width,view.height).data
        let lit=0,delta=0
        for(let i=0;i<pixels.length;i+=4){
          if(pixels[i]>60&&pixels[i+3]>128)lit++
          if(previous&&Math.abs(pixels[i]-previous[i])>10)delta++
        }
        previous=pixels
        return [lit,delta]
      }
    }""")
    assert ev('previewDelta()[0]') > 4000
    mini = page.locator('#canalMini').bounding_box()
    assert mini and mini['height'] >= 75
    drag(mini['x']+mini['width']/2, mini['y']+mini['height']*.45, 0, mini['height']*.2)
    assert ev('control.current.cfg.depth<40 && control.section.depth===bodyTissue.canalDepth')
    lit, delta = ev('previewDelta()')
    assert lit > 4000 and delta > 800, (lit, delta)
    ev('delete window.previewDelta')
    drag(mini['x']+mini['width']/2, mini['y']+mini['height']*.67, 0, -mini['height']*.2)
    assert ev('control.current.cfg.depth>40')
    # Pick an actually visible point on the prop with the camera ray.
    xy = ev("""()=>{
      const ctl=avatar.controls,m=control.mesh,b=renderArea.getBoundingClientRect()
      const v=new THREE.Vector3(0,0,control.current.length*.77).applyQuaternion(m.quaternion).add(m.position)
      ctl.state.center.set(v.x,-v.y,v.z)
      Object.assign(ctl.state,{distance:133,turn:0,tilt:.28,roll:0});ctl.place()
      stepTool()
      for(let d=0;d<110;d+=4)for(let j=0;j<10;j++){
       const x=313.5+d*Math.cos(.628*j),y=313.5+d*Math.sin(.628*j)
       const u=b.left+x*b.width/627,w=b.top+y*b.height/627
       if(document.elementFromPoint(u,w)===target&&ctl.hit(x,y,true)?.silicone)return [u,w,b.height]
      }
      return null
    }""")
    assert xy, ('cannot pick visible tool', touch, errors)
    before = ev('control.current.cfg.degree')
    drag(xy[0], xy[1], 0, -xy[2]*.11)
    assert ev('control.current.cfg.depth>70 && !avatar.workshop.active')
    assert ev('control.current.cfg.degree') > before
    ev('stepTool(2)')
    assert ev('stateBefore===JSON.stringify([s.marks,s.health,s.mind,s.pain,s.power,s.coins])')
    # The atlas can drive the held tool or isolate a study from the ward.
    held = ev('[bodyTissue.canalDepth,bodyTissue.shaft,JSON.stringify(control.current.cfg)]')
    assert held[0] > 0
    tap('#vitals')
    page.select_option('#organList', 'uterus')
    assert ev('!el("canalTools").hidden')
    ev('organFocus.yaw=.29;organFocus.zoom=.84')
    tap('#canalCut')
    ev('stepTool()')
    assert abs(ev('organFocus.canal.depth')-held[0]) < .001
    assert ev('organFocus.single && el("canalCut").getAttribute("aria-pressed")==="true"')
    assert ev("""()=>{
      const p=avatar.patient.organs.part('uterus')
      return p.mesh.geometry!==p.geometry && p.mesh.geometry===p.section(organFocus.canal)
        && p.section.tool.mesh.visible && organFocus.canal.live===control.section
    }""")
    bar = page.locator('#canalDepth')
    if touch:
        for w, h in [(320,640), (568,320), (844,390), (768,1024), (390,844)]:
            page.set_viewport_size(dict(width=w,height=h))
            bar.scroll_into_view_if_needed()
            box = bar.bounding_box()
            assert box and box['width'] >= 116, (w, h, box)
            assert ev('el("canalTools").scrollWidth<=el("canalTools").clientWidth+1')
    bar.scroll_into_view_if_needed()
    box = bar.bounding_box()
    assert box and box['width'] >= 116
    drag(box['x']+box['width']*.65, box['y']+box['height']/2, -box['width']*.63, 0)
    ev('stepTool()')
    assert ev('organFocus.canal.depth<.2')
    assert ev('control.current.cfg.depth<20 && bodyTissue.canalDepth===organFocus.canal.depth')
    # The atlas keeps the wall clock running while the ward's fluid
    # particles are paused. Check recoil independently of the particles.
    assert ev('control.section.moving')
    ev('stepTool(15)')
    assert ev('!control.section.moving')
    drag(box['x']+box['width']*.13, box['y']+box['height']/2, box['width']*.57, 0)
    ev('stepTool()')
    held = ev('[bodyTissue.canalDepth,bodyTissue.shaft,JSON.stringify(control.current.cfg)]')
    assert held[0] > .4
    tap('#canalMode')
    ev('stepTool()')
    assert ev('!organFocus.canal.live')
    drag(box['x']+box['width']*.65, box['y']+box['height']/2, -box['width']*.63, 0)
    assert ev('organFocus.canal.depth<.2')
    assert ev('[bodyTissue.canalDepth,bodyTissue.shaft,JSON.stringify(control.current.cfg)]') == held
    tap('#canalMode')
    ev('stepTool()')
    assert ev('organFocus.canal.live && organFocus.canal.depth===bodyTissue.canalDepth')
    tap('#canalCut')
    ev('stepTool()')
    assert ev('!organFocus.canal && organFocus.yaw===.29 && organFocus.zoom===.84')
    assert ev("avatar.patient.organs.part('uterus').mesh.geometry===avatar.patient.organs.part('uterus').geometry")
    tap('#canalCut')
    page.select_option('#organList', 'bladder')
    assert ev('!organFocus.canal && el("canalTools").hidden && organFocus.pick==="bladder"')
    page.select_option('#organList', 'uterus')
    tap('#canalCut')
    tap('#tryTissue')
    assert ev('!organFocus.canal && organFocus.study!=null && el("canalTools").hidden')
    tap('#tryTissue')
    tap('#close')
    ev('stepTool()')
    assert ev('control.current?.key==="vagina"')
    assert ev('JSON.stringify(control.current.cfg)') == held[2]
    paused = ev("""()=>{
      const status=()=>[control.moving,control.section.liquid,control.mesh.visible,
        control.section.moving,control.cycle.active,control.fluid?.active.length,
        control.fluid?.sheet.films,control.section.depth,control.section.radius]
      const records=[status()]
      for(let j=0;j<120;j++)control.advanceWall(clockTest+=140)
      records.push(status())
      stepTool()
      records.push(status())
      return records
    }""")
    assert paused[1][:3] == [False, 0, True], paused
    assert paused[2][:3] == [False, 0, True], paused
    if touch:
        for w, h in [(320,640), (568,320), (844,390), (390,844)]:
            page.set_viewport_size(dict(width=w,height=h))
            if ev('el("workOptions").hidden'):
                tap('#workFold')
            # Allow the viewport, safe areas and ResizeObserver to settle
            # before checking the final panel, including both range inputs.
            bounds = ev("""async()=>{
              await document.fonts.ready
              stepTool()
              for(let j=0;j<3;j++)await new Promise(requestAnimationFrame)
              await Promise.allSettled(el('workOptions').getAnimations().map(a=>a.finished))
              const p=el('workOptions'),r=p.getBoundingClientRect()
              const m=el('canalMonitor').getBoundingClientRect()
              const mini=el('canalMini').getBoundingClientRect()
              const visible=node=>{
                const b=node.getBoundingClientRect()
                const hit=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)
                return hit && node.contains(hit)
              }
              const controls=[el('canalMini'),el('canalOpen'),el('contactActor'),el('contactPump'),
                p.querySelector('[data-setting=degree]'),p.querySelector('[data-setting=depth]')]
              return [r.left,r.top,innerWidth-r.right,innerHeight-r.bottom,
                      p.clientWidth-p.scrollWidth,p.clientHeight-p.scrollHeight,
                      m.left,m.top,innerWidth-m.right,innerHeight-m.bottom,
                      mini.width-76,mini.height-58,controls.every(visible)?0:-2]
            }""")
            assert min(bounds) >= -1 and not ev('el("workOptions").hidden'), (w,h,bounds)
        tap('#workFold')
    ev('void(window.retained=control.current)')
    page.keyboard.press('l')
    ev('stepTool(3)')
    assert ev('s.selected===18 && control.current===retained && control.mesh.visible && bodyTissue.inlet')
    assert ev('el("canalMonitor").hidden')
    page.keyboard.press(']')
    ev('stepTool()')
    assert ev('s.selected===25 && control.current===retained && !el("canalMonitor").hidden')
    tap('#canalOpen')
    ev('stepTool()')
    assert ev('organFocus.canal.live===control.section')
    tap('#close')
    ev('stepTool()')
    cfg = ev('s.workshop[25]')
    assert ev('JSON.parse(localStorage.getItem(key)).workshop[25]') == cfg
    page.reload()
    page.wait_for_function("wardLoader.failed || (typeof ready!=='undefined' && ready)", timeout=160000)
    assert ev('ready && s.selected===25 && !avatar.workshop.silicone.current')
    assert ev('s.workshop[25]') == cfg
    saved = ev('localStorage.getItem(key)')
    trial = page.url + '?trial=30&focus=silicone'
    entry = path / 'index.html' if path.is_dir() else path
    page.route(trial, lambda route: route.fulfill(content_type='text/html; charset=utf-8', path=entry))
    page.goto(trial)
    page.wait_for_function("wardLoader.failed || (typeof ready!=='undefined' && ready)", timeout=160000)
    assert ev('trial && s.selected===25 && s.workshop[25].auto && !avatar.workshop.silicone.current')
    tap('#workFold')
    tap('[data-contact="hand1"]')
    slider('degree', 1)
    assert ev('s.workshop[25].degree===100 && !s.workshop[25].auto')
    assert ev('localStorage.getItem(key)') == saved
    chart = trial.replace('focus=silicone','focus=canal')
    page.route(chart, lambda route: route.fulfill(content_type='text/html; charset=utf-8', path=entry))
    page.goto(chart)
    page.wait_for_function("typeof ready!=='undefined' && ready && !!organFocus?.canal", timeout=160000)
    assert ev("trial && organFocus.pick==='uterus' && !organFocus.canal.depth")
    assert ev('localStorage.getItem(key)') == saved
    assert not errors, errors
    page.close()
    print('OK', 'touch' if touch else 'desktop', 'six sites, limits, ranges, drag, release and reload', flush=True)


if __name__ == '__main__':
    with sync_playwright() as pw:
        client = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'), args=['--enable-unsafe-swiftshader'])
        for mobile in (True, False):
            check(client, Path(sys.argv[1]), mobile)
        client.close()
