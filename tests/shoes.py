"""Closet layout, persistence, shoe removal and sock layer ownership."""
from session import run, shot
from wardrobe import layout
from interactions import setup


def check(page, phone):
    label = 'phone' if phone else 'desktop'
    ev=page.evaluate
    user=page.context.new_cdp_session(page)
    click=page.tap if phone else page.click
    page.set_default_timeout(60000)

    def pointer(cmd, p=None):
        if phone:
            user.send('Input.dispatchTouchEvent',dict(type='touch'+cmd,touchPoints=[
                dict(x=p[0],y=p[1],id=1)] if p else []))
        elif cmd=='Start':
            page.mouse.move(*p)
            page.mouse.down()
        elif cmd=='End':
            page.mouse.up()
        elif cmd=='Cancel':
            page.keyboard.press('Escape')
            page.mouse.up()
        else:
            page.mouse.move(*p)

    click('#wardrobe')
    click('#useFeet')
    click('#pairOptions button[value=loafers]')
    assert ev("pairCode()===':loafers.long.loafers.long'")
    ev('avatar.render(1020)')
    shot(page,label+'-footwear')
    before=page.viewport_size
    for w,h in [(320,568),(375,667),(390,844),(430,932),(568,320),(740,360),
                (844,390),(660,501),(536,303),(453,304),(443,468),
                (680,690),(768,1024),(1024,768),(1360,800)]:
        page.set_viewport_size(dict(width=w,height=h))
        layout(page)
    page.set_viewport_size(before)
    print('OK',label,'shoe and sock tab at 15 viewport sizes')
    click('#pairSide [value="1"]')
    click('#shoes [value=sandals]')
    click('#socks [value=silk]')
    click('#footTones [value=white]')
    assert ev("s.footwear[1].lace===1")
    click('#laceOptions [value="0"]')
    click('#saveFit')
    token = ev("fitToken()")
    assert token=='sailor:0:loafers.long.sandals.white',token
    click('#pairSide [value="-1"]')
    assert ev('el("socks").querySelectorAll("button[aria-pressed=mixed]").length===2')
    click('#removeFit')
    assert ev("!pairCode()&&s.outfit==='sailor'")
    click('#useBook')
    click('#outfitPins button')
    assert ev('fitToken()')==token
    click('#useFeet')
    click('#resetFit')
    assert ev('!pairCode()')
    click('#pairOptions [value=loafers]')
    click('#focusFeet')
    assert ev('dragMode&&!dialog.open&&avatar.controls.state.center.y< -450&&!avatar.controls.mode')
    ev("""()=>{
     window.H=avatar.patient.footwear
     window.clock=2000
     window.fit=()=>{avatar.patient.update(clock+=30,true);renderFigure(clock);avatar.scene.updateMatrixWorld(true)}
     window.advanceSlip=(idx=0,frames=44)=>{
      const log=[],slot=H.sides[idx]
      for(let j=0;j<frames&&H.hold;j++){
       simulate()
       avatar.patient.update(clock+=30,s.outfit==='sailor')
       log.push(H.hold?.prop?.pos.z)
      }
      avatar.scene.updateMatrixWorld(true)
      return log
     }
     window.cost=()=>[s.pain,s.health,s.mind,s.power,s.marks.length,s.total]
     window.seekShoe=(idx=0)=>{
      const r=el('unit').getBoundingClientRect()
      // A previous pull can move the foot and the camera. Sample a
      // visible pick on the current shoe instead of a fixed bed point.
      const shoe=H.sides[idx].shoe,m=shoe?.mesh
      if(!m)return null
      const v=new THREE.Vector3(),pos=m.geometry.attributes.position
      for(let j=0;j<123;j++){
       v.fromBufferAttribute(pos,Math.floor(pos.count*((.318+j*.618033989)%1))).applyMatrix4(m.matrixWorld)
       const p=screenAt(v.x,-v.y,v.z)
       if(p[0]<=r.x+4||p[0]>=r.right-4||p[1]<=r.y+4||p[1]>=r.bottom-4)continue
       const q=avatar.controls.hit((p[0]-r.x)*627/r.width,(p[1]-r.y)*627/r.height)
       if(q?.attire===shoe&&document.elementFromPoint(...p)?.closest('#target'))return p
      }
     }
     fit()
    }""")
    shot(page,label+'-shoe-camera')
    before=ev("cost()")
    width=ev('el("unit").getBoundingClientRect().width')
    for i,(shoe,sock,_) in enumerate(ev('shoePairs')):
        if i:
            ev("s.footwear.forEach(p=>{p.shoe='%s';p.sock='%s'});viewFootwear();fit()"%(shoe,sock))
        start=ev('seekShoe()')
        assert start,shoe
        far=[start[0]+.357*width,start[1]-.09*width]
        if not i:
            pointer('Start',start)
            pointer('End')
            assert ev("s.footwear.every(p=>p.shoe==='loafers')")
            pointer('Start',start)
            pointer('Move',far)
            page.wait_for_function('actions.handles.current?.progress===1',polling=25)
            ev('advanceSlip(0,4);fit()')
            assert ev('H.hold.prop.held&&!H.sides[0].shoe')
            shot(page,label+'-lifting-shoe')
            pointer('Cancel')
            ev('fit()')
            assert ev("!H.hold&&s.footwear.every(p=>p.shoe==='loafers')")
            start=ev('seekShoe()')
            assert start,ev('[!!H.sides[0].shoe, H.loose.live.size, s.footwear, dragMode]')
            far=[start[0]+.357*width,start[1]-.09*width]
        pointer('Start',start)
        assert ev("H.hold?.item.kind==='shoe'&&H.hold.item.id===5"),shoe
        pointer('Move',far)
        page.wait_for_function("actions.handles.current?.progress>=1",polling=25)
        progress=ev("advanceSlip(0,6)")
        assert ev("H.hold.prop.held&&H.hold.prop===avatar.ward.props.held")
        assert len(progress)==6 and all(z is not None for z in progress),progress
        pointer('End')
        assert ev("!H.hold&&!avatar.ward.props.held")
        ev("fit()")
        assert ev("!H.sides[0].shoe&&!!H.sides[0].sock&&H.sides[1].shoe.key")==shoe
        assert ev("s.footwear.map(p=>p.sock)")==[sock,sock]
        assert ev("cost()")==before
        assert ev("s.floorWear.at(-1).key===H.sides[1].shoe.key&&H.loose.live.size===s.floorWear.length")
        print('OK',label,shoe,'removed independently')
    ev("s.footwear[0].wear.white=[[-50,0,8,0]];save();fit()")
    saved=ev('JSON.stringify(s.footwear)')
    loose=ev('s.floorWear.map(o=>o.key)')
    page.reload()
    page.wait_for_function("ready",polling=100,timeout=100000)
    setup(page)
    assert ev("JSON.stringify(s.footwear)") == saved
    assert ev("s.floorWear.map(o=>o.key)")==loose
    assert ev("avatar.patient.footwear.loose.live.size")==len(loose)
    click('#wardrobe')
    click('#useFeet')
    click('#mendSocks')
    assert ev('!s.footwear[0].wear.white&&el("mendSocks").disabled')
    click('#resetFit')
    assert ev("JSON.stringify(s.footwear)")==saved
    click('#useBook')
    click('#outfitPins button')
    assert ev('fitToken()')==token
    print('OK',label,'asymmetry, closet pins, reload, replace and undo')


run(check)
