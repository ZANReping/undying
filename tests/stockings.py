"""Touch and mouse checks for stockings, pliers and recovery to wardrobe."""
from session import run, shot


def check(page, phone):
    ev = page.evaluate
    label = 'phone' if phone else 'desktop'
    user = page.context.new_cdp_session(page)
    page.set_default_timeout(55000)

    def pointer(cmd, p=None):
        if phone:
            user.send('Input.dispatchTouchEvent', dict(type='touch'+cmd, touchPoints=[
                dict(x=p[0], y=p[1], id=1)] if p else []))
        elif cmd == 'Start':
            page.mouse.move(*p)
            page.mouse.down()
        elif cmd == 'End':
            page.mouse.up()
        else:
            page.mouse.move(*p)

    ev("""()=>{
      s.footwear=barePair()
      for(const p of s.footwear)p.sock='long'
      place(314,486,390)
      window.H=avatar.patient.footwear
      window.drawFit=()=>{avatar.render(performance.now());avatar.scene.updateMatrixWorld(true)}
      window.cost=()=>[s.pain,s.health,s.mind,s.power,s.marks.length,s.total]
      useTool(12)
      drawFit()
    }""")
    rightTotal=ev("H.sides[0].sock.mesh.geometry.drawRange.count")
    before = ev("cost()")
    pos = ev("screenAt(287,450)")
    pointer('Start', pos)
    assert ev("H.hold?.item.id===5")
    pointer('Move', ev("screenAt(263,453)"))
    page.wait_for_function("H.hold?.power>.1 && H.hold?.peel===0",polling=25)
    ev("drawFit()")
    shot(page, label+'-sock-lift')
    pointer('End')
    assert ev("!H.hold && s.footwear[0].sock==='long'")
    ev("drawFit()")

    # A tap leaves the knit intact. A deliberate pull commits on release.
    ev("useTool(1)")
    pointer('Start', pos)
    pointer('End')
    assert ev("!s.footwear[0].wear.long")
    pointer('Start', pos)
    ev("actions.tick(performance.now()+360)")
    pointer('Move', ev("screenAt(248,458)"))
    page.wait_for_function("actions.handles.current?.progress===1 && !s.footwear[0].wear.long",polling=25)
    page.keyboard.press('Escape') if not phone else pointer('Cancel')
    if not phone:
        page.mouse.up()
    assert ev("!H.hold && !s.footwear[0].wear.long")
    pointer('Start', pos)
    ev("actions.tick(performance.now()+360)")
    pointer('Move', ev("screenAt(248,453)"))
    page.wait_for_function('actions.handles.current?.progress===1',polling=25)
    pointer('End')
    assert ev("""n=>{
      drawFit()
      return s.footwear[0].wear.long.length===1 && !s.footwear[1].wear.long &&
        H.sides[0].sock.mesh.geometry.drawRange.count<n-30
    }""",rightTotal)
    shot(page, label+'-sock-tear')
    assert ev("""xy=>{
      const q=avatar.controls.hit(...xy)
      return q?.region===5&&!q.attire
    }""", ev("()=>{const v=new THREE.Vector3(287,-450,0).project(avatar.controls.camera);return [(1+v.x)*313.5,(1-v.y)*313.5]}"))
    print('OK',label,'local pull, tap, cancel and open hole')
    ev('useTool(12)')
    cuff=ev('screenAt(338,406)')
    pointer('Start',cuff)
    assert ev('H.hold?.item.id===6')
    pointer('Move',ev('screenAt(340,465)'))
    page.wait_for_function('H.hold?.peel>.18&&H.hold?.peel<.48',polling=25)
    pointer('End')
    mid=ev('drawFit();s.footwear[1].peel')
    assert .18 < mid < .48
    assert ev('readPair(JSON.parse(localStorage.getItem(key)).footwear)[1].peel')==mid
    ev('drawFit()')
    shot(page, label+'-sock-peel')
    start=ev("""()=>{
     const item=H.sides[1].sock,v=new THREE.Vector3()
     for(let i=0;i<500;i++){
      v.fromArray(item.pos,i*3)
      const p=v.clone();p.y=-p.y;p.project(avatar.controls.camera)
      const q=avatar.controls.hit((1+p.x)*313.5,(1-p.y)*313.5,true)
      if(q?.attire===item&&q.needle.d<item.top+16)return screenAt(...v.toArray())
     }
    }""")
    assert start
    ev("""()=>window.addEventListener('pointerdown',e=>{
      const p=point(e), q=avatar.controls.hit(...p,true)
      window.seam=[e.target.id,...p,q?.region,q?.attire?.id,q?.needle?.d,q?.world.toArray()]
    },{once:true,capture:true})""")
    pointer('Start',start)
    assert ev('H.hold?.base')==mid,(start,mid,ev('[window.seam,H.hold?.base,actions.handles.current?.op.kind]'))
    pointer('Move',ev('screenAt(340,427)'))
    page.wait_for_function('H.hold?.peel<s.footwear[1].peel-.06',polling=25)
    pointer('Move',ev('screenAt(340,557)'))
    page.wait_for_function('H.hold?.peel>.65',polling=30)
    ev('drawFit()')
    pointer('Move',ev('screenAt(340,595)'))
    page.wait_for_function('actions.handles.current?.progress===1', polling=35, timeout=4000)
    pointer('End')
    ev("drawFit()")
    assert ev("!H.sides[1].sock && s.footwear[1].sock==='none' && !!H.sides[0].sock")
    assert ev("cost()")==before
    print('OK',label,'asymmetric removal, no skin or meter changes')
    point=ev("""()=>{
      toggleDrag(true)
      window.bundle=H.loose.live.get('wear-6-sock-long')
      const p=bundle.p
      place(p.pos.x,p.pos.y,232)
      const c=avatar.controls
      c.state.center.z=p.pos.z;c.place()
      drawFit()
      if(c.hit(313.5,313.5,true)?.item===p)return screenAt(...p.pos.toArray())
    }""")
    assert point,ev('[bundle.p.pos.toArray(),s.floorWear]')
    shot(page,label+'-rolled-sock')
    pointer('Start',point)
    assert ev('bundle.p.held')
    pointer('Move',[point[0]+40,point[1]-25])
    pointer('End')
    assert ev('!bundle.p.held&&s.floorWear.length===1&&bundle.row.key==="long"')
    print('OK',label,'dragging the dropped stocking')


run(check)
