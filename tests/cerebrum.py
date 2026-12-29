"""Surface picking, two-stage tolerance, independent recovery and saved dynamics."""
from session import run, shot
from interactions import setup


def check(page, phone):
    ev = page.evaluate
    label = 'phone' if phone else 'desktop'
    user = page.context.new_cdp_session(page)
    page.set_default_timeout(60000)
    tap = page.touchscreen.tap if phone else page.mouse.click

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

    # Exact damage and tier boundaries with ordinary costs retained.
    assert ev("""()=>{
      const result=[]
      s.training.fatal.bought=5
      for(const [key,tier] of [['heart',4],['brain',5]]){
       for(const level of [tier-1,tier,5]){
        Object.assign(s,{health:74,mind:68,pain:19,coma:false})
        setTraining('fatal',level)
        applyOrganLoss({key,brain:key==='brain',center:{y:147}})
        if(s.health!==(level<tier?0:69)||s.coma!==(level<tier)||s.mind!==63||s.pain!==32)return false
       }
      }
      Object.assign(s,{health:100,mind:100,pain:0,coma:false})
      return true
    }""")
    point=ev("""()=>{
      window.seekLobe=(key='leftBrain')=>{
       const r=renderArea.getBoundingClientRect()
       for(let i=0;i<17;i++)for(const sign of [1,-1]){
        const x=313.5+i*6*sign,y=313.5,q=avatar.controls.hit(x,y)
        if(q?.cranial===key&&avatar.patient.cranial.pick(q))
         return [r.x+x*r.width/627,r.y+y*r.height/627]
       }
      }
      const c=avatar.controls
      Object.assign(c.state,{tilt:-.91,turn:.08,roll:0,distance:310});c.state.center.set(314,-35,12);c.place()
      window.draw=t=>{avatar.render(t);avatar.scene.updateMatrixWorld(true)}
      useTool(7);draw(995)
      if(seekLobe())throw Error('through a closed vault')
      const r=renderArea.getBoundingClientRect()
      for(let i=0;i<20;i++){
       const q=c.hit(313.5,313.5-i*6)
       if(crownSite(q))return [r.x+r.width/2,r.y+r.height*(.5-i*6/627)]
      }
    }""")
    assert point
    tap(*point)
    start = ev("""()=>{
      const c=actions.active
      actions.tick(c.start+c.duration+1);draw(2500)
      for(let j=1;j<186;j++)avatar.loose.update(2500+j*17,false)
      useTool(12);draw(5800)
      return seekLobe()
    }""")
    assert start
    width=ev('renderArea.getBoundingClientRect().width')
    pointer('Start',start)
    assert ev("actions.handles.current?.op.part?.brain")
    ev("actions.tick(performance.now()+380)")
    pointer('Move',[start[0]+width*.09,start[1]])
    page.wait_for_function('actions.handles.current?.progress>0', polling=25)
    assert ev("""()=>{
     draw(5830)
     return !s.loose.leftBrain && avatar.loose.held.a.active && !avatar.patient.cranial.fitted.layers.leftBrain.visible
    }""")
    pointer('End')
    assert ev("""()=>{
     draw(5870)
     return !s.loose.leftBrain&&seekLobe()&&s.health===74&&!isDown()
    }""")
    print('OK',label,'partial pull rolls back both hemispheres')
    if phone:
        page.tap('#drag')
    else:
        page.click('#drag')
    pointer('Start', start)
    assert ev("actions.handles.current?.op.part?.brain")
    pointer('Move',[start[0]+width*.346,start[1]+width*.09])
    page.wait_for_function('actions.handles.current?.progress>=1',polling=25)
    ev('draw(5900)')
    shot(page,label+'-held-brain')
    pointer('End')
    assert ev("""()=>{
      window.B=avatar.loose.pieces.get('leftBrain')
      window.cr=avatar.patient.cranial
      draw(5940)
      return B.mesh.visible&&!cr.fitted.layers.leftBrain.visible&&cr.fitted.layers.rightBrain.visible&&
        s.loose.leftBrain?.region===0&&s.health===69&&!isDown()&&s.training.fatal.active===5
    }"""),ev('[s.health,s.mind,s.coma,s.training.fatal,s.loose.leftBrain]')
    second=ev("""()=>{
     for(let j=1;j<82;j++)avatar.loose.update(5940+j*17,false)
     draw(7350); return seekLobe('rightBrain')
    }""")
    assert second
    pointer('Start', second)
    assert ev("actions.handles.current?.op.part?.key==='rightBrain'")
    pointer('Move',[second[0]-width*.35,second[1]+width*.1])
    page.wait_for_function('actions.handles.current?.progress>=1',polling=25)
    ev('draw(7470)')
    pointer('End')
    assert ev("""()=>{
      draw(7500)
      if(!s.loose.rightBrain||s.health!==64||isDown()||cr.fitted.layers.rightBrain.visible)return false
      setTraining('fatal',4)
      if(!isDown()||s.health!==0||s.fatalReserve!==64)return false
      setTraining('fatal',5)
      if(isDown()||s.health!==64)return false
      const f=avatar.patient.face
      s.motion=true
      for(let j=1;j<231;j++){
       const t=7500+j*17
       gaze.tx=1;gaze.ty=-1
       updateExpression(t,17);avatar.loose.update(t,false)
      }
      place(314,65,237);draw(11430)
      save()
      return B.rest&&B.p.z<60&&B.p.z>wardFloorZ && f.tension===0&&faceState.vacant===1&&
       f.open>.17&&f.open<.31&&f.eyes.every(v=>v>.12&&v<.30)&&Math.abs(gaze.x)<.012
    }"""),ev('[B.p.toArray(),B.rest,avatar.patient.face.tension,faceState.vacant,avatar.patient.face.open,avatar.patient.face.eyes,gaze.x]')
    shot(page,label+'-vacant')
    print('OK',label,'manual grip, gravity, absent gaze, Lv.5 health cost')
    old=ev('s.loose.leftBrain.point')
    page.reload()
    page.wait_for_function("ready", polling=100, timeout=100000)
    setup(page)
    pos=ev("""()=>{
      s.training.retain.bought=1;setTraining('retain',1)
      window.B=avatar.loose.pieces.get('leftBrain')
      if(!B?.mesh.visible||avatar.patient.cranial.fitted.layers.leftBrain.visible)throw Error('duplicated brain')
      const p=B.p
      place(p.x,p.y,290);avatar.controls.state.center.z=p.z;avatar.controls.place()
      useTool(11);avatar.render(1022);avatar.scene.updateMatrixWorld(true)
      if(!avatar.controls.hit(313.5,313.5)?.loose?.part.brain)throw Error('unpickable on reload')
      return screenAt(p.x,p.y,p.z)
    }""")
    assert ev('s.loose.leftBrain.point')==old
    tap(*pos)
    assert ev("""()=>{
     updateExpression(2000,30);avatar.render(2000)
     const cr=avatar.patient.cranial
     if(!(!s.loose.leftBrain&&s.loose.rightBrain&&s.loose.cranialCap&&cr.fitted.layers.leftBrain.visible&&
       !cr.fitted.layers.rightBrain.visible&&!B.mesh.visible&&faceState.vacant===.34))return false
     const objects=avatar.remnants.items
     if(objects.size!==1||![...objects.values()][0].label.includes('左脑'))return false
     const hp=s.health
     setTraining('fatal',4);hud()
     return isDown()&&!el('recover').hidden&&s.fatalReserve===hp
    }""")
    (page.tap if phone else page.click)('#recover')
    assert ev("""async()=>{
     updateExpression(2100,20);avatar.render(2100)
     const r=avatar.remnants
     await r.flush()
     const all=[...r.items.values()]
     if(all.length!==3||r.warning||missingHemispheres()||isDown()||faceState.vacant)return false
     for(const label of ['左脑','右脑','颅盖']){
      const obj=all.find(q=>q.label.includes(label))
      if(!obj||!obj.volumes.length||!obj.group.children.length)throw Error(label+' missing '+all.map(q=>q.label))
     }
     return !s.marks.length&&!Object.keys(s.loose).length
    }""")
    print('OK',label,'reload, independent return, restored gaze, separate retained hemispheres and vault')


run(check)
