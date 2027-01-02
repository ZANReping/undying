"""End-to-end input, projection and save checks for the full-screen HUD."""
from session import run, shot


def landscape_render(page):
    """Probe both hands in the actual landscape framebuffer, before any pose edits."""
    page.set_viewport_size({'width':844,'height':390})
    visible, black = page.evaluate("""()=>{
      roomFrame.resize()
      avatar.controls.reset()
      avatar.render(110)
      const gl=avatar.renderer.getContext(), [x,y,w,h]=gl.getParameter(gl.VIEWPORT)
      const bytes=new Uint8Array(4*w*h), p=new THREE.Vector3()
      gl.readPixels(x,y,w,h,gl.RGBA,gl.UNSIGNED_BYTE,bytes)
      if(gl.getError())throw Error('frame read failed')
      const {mesh}=avatar.patient,{position,finger}=mesh.geometry.attributes
      let visible=0,black=0
      for(let i=0;i<finger.count;i+=13){
        if(finger.getX(i)<.75)continue
        p.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld).project(roomFrame.lens)
        if(Math.abs(p.x)>=1||Math.abs(p.y)>=1)continue
        const j=4*(Math.floor((1+p.y)*h*.5)*w+Math.floor((1+p.x)*w*.5))
        if(bytes[j+3]<200)continue
        visible++
        if(Math.max(bytes[j],bytes[j+1],bytes[j+2])<5)black++
      }
      return [visible,black]
    }""")
    assert visible > 100 and black < .05*visible, (visible,black)
    print('OK landscape surface samples',visible,'black',black,flush=True)
    page.set_viewport_size({'width':390,'height':844})
    page.evaluate("roomFrame.resize();avatar.controls.reset();avatar.render(120)")


def check(page, phone):
    page.set_default_timeout(65000)
    if phone:
        landscape_render(page)
    tap = page.tap if phone else page.click
    ev = page.evaluate
    label = 'phone' if phone else 'wide'
    client = page.context.new_cdp_session(page)

    def touch(kind, *pts):
        client.send('Input.dispatchTouchEvent', {
            'type': 'touch' + kind,
            'touchPoints': [dict(x=x, y=y, id=k + 1) for k, (x, y) in enumerate(pts)]
        })

    def point(selector):
        box = page.locator(selector).bounding_box()
        assert box
        return box['x'] + box['width'] / 2, box['y'] + box['height'] / 2

    def centered():
        return ev("""()=>{
          const a=el('quickTools').getBoundingClientRect()
          const b=document.elementFromPoint(a.left+a.width/2,a.top+a.height/2)
          return Number(b?.closest('[data-quick]')?.dataset.quick??-1)
        }""")

    # No tool should activate when a side button changes its pin.
    ev("""()=>{
      s.coins=127425;s.power=12049;s.sound=false;s.pinned=[7,0,12,11,2,5,1]
      toolbox.sort();hud();useTool(0);avatar.controls.reset()
    }""")
    assert centered() == 0
    assert ev("el('income').textContent==='+12,049'&&el('power').textContent==='12,049'")
    tap('#sell')
    assert ev('s.power===0&&s.coins===139474')
    tap('#audio')
    assert ev('s.sound')
    tap('#audio')
    for side, keys in [('west', ['shop', 'log']), ('east', ['roomView', 'clean'])]:
        root = '#' + side
        assert ev("el('lightToggle').hidden")
        tap(root + ' .fixKeys')
        for key in keys:
            tap('#' + key)
        assert ev('!dialog.open&&el("cleanPanel").hidden&&avatar.controls.state.distance<2000')
        tap(root + ' .fixKeys')
        assert ev("k=>Array.from(el(k+'List').children).slice(0,2).map(b=>b.id)", side) == keys
        tap(root + ' .railToggle')
        assert ev("""k=>Array.from(el(k+'List').children)
              .filter(b=>b.offsetWidth).map(b=>b.id)""", side) == keys
        assert ev("k=>JSON.parse(localStorage.getItem(key)).hud[k].closed", side)
    tap('#log')
    assert ev("dialog.open")
    tap('#close')
    tap('#clean')
    assert ev("!el('cleanPanel').hidden")
    x, y = ev("""()=>{
      window.leaks=0
      for(const type of ['pointerdown','click'])target.addEventListener(type,()=>leaks++)
      for(let y=innerHeight*.25;y<innerHeight*.68;y+=10){
       if(document.elementFromPoint(innerWidth*.40,y)===target)return [innerWidth*.40,y]
      }
    }""")
    if phone:
        page.touchscreen.tap(x,y)
    else:
        page.mouse.click(x,y)
    assert ev("el('cleanPanel').hidden && !leaks && !actions.pending")
    tap('#clean')
    tap('#cleanAll')
    assert ev("el('cleanPanel').hidden && s.selected===0")
    shot(page,label+'-pins')
    for side in ('west','east'):
        tap('#'+side+' .railToggle')
    print('OK', label, 'balance, mute, pin mode, collapse, persistent order, actions',flush=True)

    # One notch must move past either end; clicking always re-centres.
    assert centered() == 0
    xy = point('#quickTools')
    if phone:
        x,y=xy
        for sign in (1,-1):
            touch('Start',(x,y))
            touch('Move',(x+42*sign,y+1))
            touch('Move',(x+95*sign,y+2))
            touch('End')
            assert ev("s.selected===0 && !actions.active")
            assert centered() != 0,centered()
            tap('#quickTools [data-quick="'+str(centered())+'"]')
            assert centered()==ev('s.selected')
            ev('useTool(0)')
    else:
        page.mouse.move(*xy)
        for dy in [-90,-90,90,90]:
            page.mouse.wheel(0,dy)
            page.wait_for_function('true')
            page.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
            assert ev("!actions.active")
        assert centered()==0
        page.mouse.down()
        page.mouse.move(xy[0]-99,xy[1],steps=6)
        page.mouse.up()
        assert centered()!=0 and ev('s.selected===0')
    assert ev('s.pinned') == [7,0,12,11,2,5,1]
    tap('#allTools')
    assert ev("!el('toolBoxPanel').hidden&&document.querySelectorAll('#tools .tool').length===26")
    tap('[data-tool="12"]+.pin')
    assert 12 not in ev('s.pinned')
    tap('[data-tool="12"]+.pin')
    assert ev("s.pinned[0]===12 && !el('toolBoxPanel').hidden")
    tap('#pinFilter')
    assert ev('document.querySelectorAll(".toolSlot:not([hidden])").length===s.pinned.length')
    tap('#closeTools')
    tap('#allTools')
    assert ev('document.querySelectorAll(".toolSlot:not([hidden])").length===26')
    shot(page,label+'-drawer')
    tap('.tool[data-tool="12"]')
    assert centered()==12 and ev("el('toolBoxPanel').hidden&&!el('pinchMode').hidden")
    tap('#toolName')
    assert ev("!el('toolDetails').hidden && el('desc').innerText.length>0")
    tap('#toolName')
    assert ev("el('toolDetails').hidden")
    tap('#allTools')
    tap('.tool[data-tool="17"]')
    assert centered()==17 and 17 not in ev("s.pinned")
    tap('#workFold')
    assert ev('''()=>{
       const r=el('workOptions').getBoundingClientRect()
       const swatches=[...document.querySelectorAll('#workOptions [data-tone]')]
       return swatches.length===8&&swatches.every(x=>{
        const b=x.getBoundingClientRect()
        return b.width>=21&&Math.abs(b.width-b.height)<1&&b.left>r.left&&b.right<r.right&&
         document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)===x
       })
    }''')
    tap('[data-tone="#378dd8"]')
    assert ev("avatar.workshop.choice(17).color==='#378dd8'")
    tap('#workJet')
    assert ev("avatar.workshop.choice(17).jet")
    shot(page,label+'-options')
    tap('#workFold')
    tap('#toolFold')
    assert ev("s.folded && el('quickTools').hidden && el('allTools').offsetWidth")
    tap('#toolFold')
    assert centered()==17
    for n in (1,2,3,4,8,25):
        ev("n=>{s.pinned=Array.from({length:n},(_,i)=>i);toolbox.sort();useTool(0)}",n)
        assert centered()==0
        assert ev("document.querySelectorAll('[data-quick][aria-pressed=true]').length===1")
        if n>1:
            page.locator('[data-quick="0"]').focus()
            page.keyboard.press('ArrowLeft')
            assert centered()==n-1, [n,centered()]
            page.keyboard.press('Enter')
            assert ev('s.selected')==n-1
            page.keyboard.press('ArrowRight')
            assert centered()==0
    print('OK',label,'cyclic scrolling, selection, temporary tool, options and keyboard',flush=True)

    tap('#foldFace')
    assert ev("el('portrait').hidden && s.faceFolded")
    assert ev("JSON.parse(localStorage.getItem(key)).faceFolded")
    tap('#foldFace')
    tap('#portrait')
    assert ev("dialog.open&&!!el('faceZoom')")
    tap('#close')
    tap('#camera')
    assert ev('avatar.controls.mode')
    tap('#drag')
    assert ev("dragMode&&!avatar.controls.mode")
    ev("""()=>{place(314,209,638);avatar.render(1250)}""")
    x,y=ev('screenAt(314,209,0)')
    if phone:
        touch('Start',(x,y))
    else:
        page.mouse.move(x,y);page.mouse.down()
    assert ev("""()=>{showTurns();return !!grab&&!turnPad.hidden&&!el('toolBar').offsetWidth&&
               el('turnAcross').offsetWidth>0}"""),ev("[!!grab,grab?.c?.id,grab?.n===trunk.upper,turnPad.hidden]")
    shot(page,label+'-flip')
    if phone:
        touch('Start',(x,y),point('#turnAcross'))
        touch('End')
    else:
        page.keyboard.press('Space')
        page.mouse.up()
    assert ev("!grab && turnPad.hidden && el('toolBar').offsetWidth>0")
    tap('#drag')
    tap('#poseButton')
    assert ev("!el('poseList').hidden")
    tap('#poseClose')
    tap('#deposit')
    assert ev("!el('binActions').hidden&&el('binHint').innerText.length>0")
    tap('#binActions .popClose')
    print('OK',label,'portrait, gaze, drag, flip strip, poses and disposal',flush=True)
    for w,h in [(390,844),(844,390),(1440,900),(1024,768),(320,568),(568,320)]:
        page.set_viewport_size({'width':w,'height':h})
        assert ev("""()=>{
         const rect=k=>el(k).getBoundingClientRect()
         roomFrame.resize()
         avatar.controls.reset()
         const core=avatar.controls.camera,view=roomFrame.view(core)
         const b=rect('unit'),r=rect('aimFrame')
         if(b.left!==0||b.top!==0||b.width!==innerWidth||b.height!==innerHeight)return false
         s.coins=1987654;s.power=1298745
         for(const down of [false,true]){
          s.coma=down;s.health=down?0:100;hud()
          say('握住物体翻面。用「视角」旋转场景，再点「回正」重置当前取景。')
          if(rect('east').bottom>rect('speech').top+1||rect('west').bottom>rect('portraitDock').top+1)return false
          for(const id of ['westList','eastList']){
           const list=el(id),item=[...list.children].find(q=>q.offsetWidth)
           if(!item||list.clientHeight<item.offsetHeight-1)return false
          }
          for(const id of ['charge','coins','income','sell','power','signals','toolBar','speech']){
           if(el(id).scrollWidth>el(id).clientWidth+1)return false
          }
          if(down&&!el('recover').offsetWidth)return false
         }
         for(const [x,y] of [[1,2],[.82*innerWidth,.31*innerHeight],[innerWidth/2,innerHeight/2],
                              [.06*innerWidth,.93*innerHeight],[innerWidth-2,innerHeight-1]]){
          const [a,d]=point({clientX:x,clientY:y})
          const v=new THREE.Vector3(a/313.5-1,1-d/313.5,.1).unproject(core).project(view)
          if(Math.hypot((v.x+1)*b.width*.5-x,(1-v.y)*b.height*.5-y)>.05)return false
          if(Math.abs(roomFrame.fx(a)*b.width-x)>.05||Math.abs(roomFrame.fy(d)*b.height-y)>.05)return false
         }
         return Math.abs(r.width-r.height)<.1
        }"""), (w,h)
    print('OK',label,'full viewport, projection and colour sampler in six aspect ratios',flush=True)


if __name__=='__main__':
    run(check)
