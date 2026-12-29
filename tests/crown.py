"""Check cutter targeting, pick-through, persistence and cap contact physics."""
from session import run, shot


def check(page, phone):
    ev = page.evaluate
    label = 'phone' if phone else 'desktop'
    tap = page.touchscreen.tap if phone else page.mouse.click
    xy = ev("""()=>{
     window.aimCap=(distance=310,tilt=-.91,x=314,y=35,z=12)=>{
       const c=avatar.controls
       Object.assign(c.state,{distance,tilt,turn:.08,roll:0});c.state.center.set(x,-y,z);c.place()
       avatar.render(995);avatar.scene.updateMatrixWorld(true)
     }
     window.capFind=(test)=>{
       const r=renderArea.getBoundingClientRect()
       for(let d=0;d<22;d++)for(let j=0;j<(d?18:1);j++){
         const a=Math.PI*j/9,x=313.5+12*d*Math.sin(a),y=313.5+12*d*Math.cos(a)
         const q=avatar.controls.hit(x,y)
         if(q&&test(q))return [r.x+r.width*x/627,r.y+r.height*y/627]
       }
       return null
     }
     useTool(7);aimCap()
     return capFind(q=>crownSite(q))
    }""")
    assert xy
    shot(page,label+'-crown-start')
    tap(*xy)
    assert ev("actions.active?.site?.crown && !neckJoint.mark && !s.marks.length")
    assert ev("""()=>{
      const c=actions.active,t=c.start+c.duration*.5
      actions.tick(t);avatar.render(t)
      return c.progress>.49 && avatar.patient.cranial.plane.value.y>.49 && !s.taps
    }""")
    ev("actions.cancel();avatar.render(1250)")
    assert ev("!s.marks.length&&!s.taps&&!avatar.patient.cranial.plane.value.y")
    tap(*xy)
    ev("""()=>{
      const c=actions.active,t=c.start+c.duration+1
      actions.tick(t)
      window.afterCap=t
      avatar.render(t+20)
      for(let j=1;j<186;j++)avatar.loose.update(t+20+j*17,false)
      avatar.render(t+3240);avatar.scene.updateMatrixWorld(true)
      window.lid=avatar.loose.pieces.get('cranialCap')
    }""")
    print(label, ev("""[s.taps,s.health,lid?.p.toArray(),lid?.rest,s.marks.map(m=>[m.crown,m.neck]),avatar.patient.cranial.fitted?.root.visible]"""))
    assert ev("s.marks[0]?.crown && s.taps===1 && s.health===74 && !isDown() && !neckJoint.mark && !cutsFor(0).length")
    assert ev("lid.rest && lid.p.z<40 && lid.p.z> -40 && !lid.compression && !lid.spring")
    shot(page,label+'-crown-open')
    assert ev("""()=>{
     const q=avatar.controls.hit(313.5,313.5)
     return !!capFind(q=>q.cranial?.includes('Brain'))&&(!q?.hair||q.y>=vaultY)
    }""")
    xy = ev("""()=>{
       useTool(4)
       return capFind(q=>q.cranial?.includes('Brain'))
    }""")
    assert xy
    tap(*xy)
    trauma = ev("""()=>{
       aimCap()
       const q=s.marks.at(-1)
       const g=avatar.patient.cranial.fitted.layers[q.cranial].geometry
       const base=g.userData.origin
       const changed=g.attributes.position.array.reduce((n,x,i)=>n+(Math.abs(x-base.p[i])>.04),0)
       return [q.cranial,q.i,changed,avatar.patient.face.contacts.load[0],
         avatar.patient.eyes.parts[0].damage,avatar.patient.tissue.stats.vertices]
    }""")
    assert 'Brain' in trauma[0] and trauma[1]==4 and trauma[2]>2 and trauma[3:]==[0,0,0],trauma
    ev("aimCap(405,-.35,314,62,8)")
    shot(page,label+'-crown-rest')
    xy = ev("""()=>{
      useTool(12)
      window.cap0=lid.p.clone();window.capQ=lid.mesh.quaternion.clone()
      place(cap0.x,cap0.y,315)
      return capFind(q=>q.loose?.part.vault)
    }""")
    assert xy
    client=page.context.new_cdp_session(page)
    def press(stage, point=None):
        if phone:
            client.send('Input.dispatchTouchEvent',dict(type='touch'+stage,touchPoints=[
                dict(x=point[0],y=point[1],id=1)] if point else []))
        elif stage=='Start':
            page.mouse.move(*point)
            page.mouse.down()
        elif stage=='Move':
            page.mouse.move(*point)
        else:
            page.mouse.up()
    for cancel in [True,False]:
        press('Start',xy)
        assert ev("actions.active?.op?.part?.vault")
        ev("actions.tick(actions.active.start+371)")
        press('Move',[xy[0]+17,xy[1]+53])
        page.keyboard.press('e')
        ev("actions.tick(actions.active.start+430)")
        assert ev("lid.p.distanceTo(cap0)>6&&lid.mesh.quaternion.angleTo(capQ)>.08")
        if cancel:
            page.keyboard.press('Escape')
        press('End')
        if cancel:
            assert ev("lid.p.distanceTo(cap0)<.001&&lid.mesh.quaternion.angleTo(capQ)<.001")
    ev("""()=>{
      for(let j=1;j<325;j++)avatar.loose.update(afterCap+3350+j*17,false)
      avatar.render(afterCap+8900);avatar.scene.updateMatrixWorld(true)
    }""")
    assert ev("lid.rest && lid.p.distanceTo(cap0)>5 && !lid.compression")
    before = ev("save();JSON.parse(localStorage.getItem(key)).loose.cranialCap.point")
    assert len(before)==3
    page.reload()
    page.wait_for_function("ready", polling=100, timeout=100000)
    from interactions import setup
    setup(page)
    current = ev("""()=>{
       avatar.render(2000);avatar.scene.updateMatrixWorld(true)
       const a=avatar.loose.pieces.get('cranialCap')
       if(!a.mesh.visible||!avatar.patient.cranial.fitted.root.visible||!a.rest)throw Error('reloaded cap missing')
       const part=s.marks.find(m=>m.cranial)?.cranial
       if(!avatar.patient.cranial.fitted.layers[part]?.geometry.userData.origin?.active)throw Error('lost local response')
       return a.p.toArray()
    }""")
    assert max(abs(x-y) for x,y in zip(before,current))<.001
    xy=ev("""p=>{
      place(p[0],p[1],301);useTool(11)
      const q=avatar.controls.hit(313.5,313.5)
      if(!q?.loose?.part.vault)throw Error('unpickable shell')
      return screenAt(p[0],p[1])
    }""",current)
    tap(*xy)
    assert ev("""()=>{
     avatar.render(2500)
     return !s.marks.length&&!outsideBody('cranialCap')&&!avatar.patient.cranial.fitted.root.visible&&
       !avatar.patient.mesh.userData.vault
    }""")
    print('OK',label,'crown-only acquisition, cancel, opening, contact, grip cancellation, rotation, fall, reload and repair')


if __name__ == '__main__':
    run(check)

