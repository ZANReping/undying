"""Contact and repair on a rotated loose eye, with no socket cross-talk."""
from session import run, shot


def check(page, phone):
    ev = page.evaluate
    label = 'phone' if phone else 'desktop'
    tap = page.touchscreen.tap if phone else page.mouse.click
    xy = ev("""()=>{
     s.pain=39;s.mind=85;s.health=80
     const p=avatar.patient.eyes.parts[0]
     const rot=new THREE.Quaternion().setFromUnitVectors(p.axis,new THREE.Vector3(0,0,1))
     s.loose={rightEye:{point:[371,422,-15],rotation:rot.toArray(),rest:true,region:0}}
     s.marks=[];markRevision++;rebuildRig()
     place(371,422,96)
     avatar.loose.hydrate()
     window.eyeA=avatar.loose.pieces.get('rightEye')
     window.metrics=()=>[s.pain,s.mind,s.health,s.coma,hitAt]
     window.centre=()=>{
      const c=avatar.controls
      c.state.distance=96;c.state.center.set(eyeA.p.x,-eyeA.p.y,eyeA.p.z)
      c.place();avatar.render(1850);avatar.scene.updateMatrixWorld(true)
      return c.hit(313.5,313.5)
     }
     window.glance=()=>{
       const q=centre()
       return [q?.p,q?.globe,q?.loose?.key,q?.depthZ,eyeA.p.toArray(),eyeA.part.effects]
     }
     useTool(2);centre()
     return screenAt(eyeA.p.x,eyeA.p.y,eyeA.p.z)
    }""")
    before = ev("metrics()")
    assert ev('glance()[1]') == 'rightEye', ev("glance()")
    for i in [0, 2, 3, 4, 5, 6, 7]:
        ev("i=>{useTool(i);bladeLevel(3);glance()}",i)
        tap(*xy)
        if i==0:
            assert ev("!!actions.pending && !s.taps")
            page.tap('#bladeStart') if phone else page.click('#bladeStart')
            assert ev("actions.pending?.phase==='ready'&&!actions.active&&!s.taps")
            tap(*xy)
        if i==7:
            ev('actions.tick(actions.active.start+actions.active.duration+2)')
        report=ev("""()=>{
         const state=glance()
         const p=eyeA.part,c=eyeA.mesh.material.userData.optics
         return [state,p.channels.count,c.hitCount.value,s.marks.at(-1)?.globe,
         s.marks.at(-1)?.i,avatar.patient.eyes.parts[1].damage,avatar.patient.tissue.stats.vertices]
        }""")
        assert report[1]==report[2] and report[3:6]==['rightEye',i,0] and i in report[0][-1],report
        assert report[6]==0, report
        assert ev('metrics()')==before
        if i in [0,4,7]:
            shot(page,label+'-globe-'+str(i))
    assert ev("""()=>{
      const f=eyeA.mesh.geometry
      const n=eyeA.part.channels.location[0].clone()
      eyeA.mesh.quaternion.setFromAxisAngle(new THREE.Vector3(1,0,0),1.1)
      centre()
      return s.taps===7&&s.marks.length===7&&eyeA.part.channels.location[0].equals(n)&&
       f.attributes.position.array.every(Number.isFinite)&&
       f.attributes.position.array.some((v,i)=>Math.abs(v-f.userData.original[i])>.23)
    }""")
    ev("useTool(9);void centre()")
    tap(*xy)
    assert ev('!s.marks.some(m=>m.i===5) && s.marks.length===6 && s.marks.every(m=>m.globe==="rightEye")')
    assert ev('metrics()')==before
    ev("useTool(11);void centre()")
    tap(*xy)
    assert ev("""()=>{
      refresh()
      return !outsideBody('rightEye')&&!s.marks.length&&avatar.patient.eyes.parts[0].channels.count===0
    }""")
    assert ev('metrics()')==before
    ev("""()=>{
      useTool(3);place(314,72,185)
      const p=avatar.patient.eyes.parts[1]
      const q={p:0,region:0,x:p.x,y:p.y,depthZ:30,skinZ:30,hair:false}
      apply(314,73,q);refresh()
    }""")
    assert ev("avatar.patient.eyes.parts[0].channels.count===0&&avatar.patient.eyes.parts[1].effects.includes(3)")
    print('OK', label, 'seven contact tools, signal isolation, cooling and independent regeneration')


if __name__ == '__main__':
    run(check)

