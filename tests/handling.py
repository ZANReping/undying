"""Live keyboard / touch flips and a brush stroke across the eye plane."""
from pathlib import Path
import sys
from session import run


def check(page,phone):
    ev=page.evaluate
    page.set_default_timeout(160000)
    folder=Path(sys.argv[1]).parent
    mode='touch' if phone else 'desktop'
    def shot(name):
        if '--shots' in sys.argv:
            page.locator('#bay').screenshot(path=folder/f'{mode}-{name}.png')
    if phone:
        c=page.context.new_cdp_session(page)
        def touch(kind,*pairs,first=1):
            c.send('Input.dispatchTouchEvent',dict(type='touch'+kind,
                touchPoints=[dict(x=x,y=y,id=i+first) for i,(x,y) in enumerate(pairs)]))
    def start(p):
        if phone:touch('Start',p)
        else:page.mouse.move(*p);page.mouse.down()
    def move(p):
        if phone:touch('Move',p)
        else:page.mouse.move(*p)
    def stop():
        if phone:touch('End')
        else:page.mouse.up()
    if '--eyes' not in sys.argv:
        pt=ev("""()=>{
          useTool(12);toggleDrag(true)
          window.bottle=avatar.ward.props.items.get('vial1')
          const p=bottle
          p.dock=null;p.pos.set(-275,715,63)
          p.q.setFromEuler(new THREE.Euler(.65,-.12,.19))
          avatar.ward.props.sync(p);avatar.ward.props.wake(p)
          const c=avatar.controls;c.reset(true)
          c.state.center.set(p.pos.x,-p.pos.y,p.pos.z)
          Object.assign(c.state,{distance:225,tilt:.66,turn:.22,roll:-.08});c.place()
          avatar.scene.updateMatrixWorld(true)
          window.lastTime=1450
          window.draw=()=>{avatar.render(lastTime+=16);avatar.scene.updateMatrixWorld(true)}
          window.stepFlip=(axis,old)=>{
           const aim=new THREE.Quaternion().fromArray(old)
           const v=new THREE.Vector3(+!!axis,+!axis,0).applyQuaternion(c.camera.quaternion);v.y*=-1
           aim.premultiply(new THREE.Quaternion().setFromAxisAngle(v,Math.PI))
           let n=0
           while(simulation.turnover.running||n<73){
            simulate()
            if(++n>200)throw Error('unfinished half turn')
           }
           draw()
           const p=bottle
           return [p.q.angleTo(aim),p.grasp.clone().applyQuaternion(p.q).add(p.pos).distanceTo(p.goal),n]
          }
          draw()
          return screenAt(...p.pos.toArray())
        }""")
        assert ev("turnPad.hidden")
        start(pt)
        assert ev("avatar.controls.carrying===bottle && avatar.controls.canFlip() && !turnPad.hidden"),ev("[avatar.controls.carrying?.key,turnPad.hidden]")
        shot('flip-start')
        for i,key in enumerate(('Space','Shift+Space')):
            old=ev('bottle.q.toArray()')
            if phone:
                q=ev("""i=>{const b=turnPad.children[i],r=b.getBoundingClientRect()
                  const x=r.x+r.width/2,y=r.y+r.height/2
                  return [x,y,b.contains(document.elementFromPoint(x,y)),r.width,r.height]}""",i)
                assert q[2] and min(q[3:])>34,q
                touch('Start',pt,q[:2])
                touch('End',q[:2],first=2)
            else:page.keyboard.press(key)
            assert ev('simulation.turnover.running && avatar.controls.carrying===bottle'),ev('[simulation.turnover.running,avatar.controls.carrying?.key,turnPad.hidden]')
            angle,drift,n=ev("a=>stepFlip(...a)",[i,old])
            assert angle<.003 and drift<.1,[angle,drift,n]
            print('OK',mode,key,'duration steps, angle and drift',n,angle,drift)
            if not i:shot('flip-end')
        move((pt[0]+22,pt[1]+10))
        assert ev('avatar.ward.props.held===bottle && avatar.controls.moving && gazePointer.down')
        stop()
        assert ev('turnPad.hidden && !avatar.ward.props.held && !avatar.controls.canFlip()')
    if '--flip' in sys.argv:return
    pts=ev("""()=>{
      useTool(15);toggleDrag(false)
      place(314,67,234);s.motion=false;s.health=100;s.mind=100;s.coma=false
      const r=el('unit').getBoundingClientRect()
      window.eyeT=performance.now()
      window.trackEyes=()=>{
       for(let j=0;j<17;j++)updateExpression(eyeT+=17,17)
       avatar.patient.update(eyeT,s.outfit==='sailor');avatar.render(eyeT+=10)
       return [gaze.tx,gaze.ty,gaze.x+faceState.leadX,gaze.y+faceState.leadY,gazePointer.down]
      }
      trackEyes()
      return [.36,.74,.27].map(x=>[r.x+x*r.width,r.y+.56*r.height])
    }""")
    start(pts[0])
    for point,side in zip(pts[1:],(1,-1)):
        move(point)
        page.wait_for_function("side=>(gazePointer.x-313.5)*side>100",arg=side,polling=25)
        result=ev("trackEyes()")
        print('eyes',mode,result)
        assert side*result[0]>.55 and side*result[2]>.55 and result[4],result
        shot('eyes-'+('left' if side<0 else 'right'))
    stop()
    assert ev('!gazePointer.down')
    print('OK',mode,'brush eye direction')


run(check)
