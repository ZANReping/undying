"""Check the normal drag tool at the actual WebGL pick, on touch and mouse."""
from session import run


def check(page, phone):
    ev = page.evaluate
    page.set_default_timeout(120000)
    session = page.context.new_cdp_session(page)

    def touch(kind, *points):
        session.send('Input.dispatchTouchEvent', dict(type='touch'+kind,
            touchPoints=[dict(x=x, y=y, id=1) for x, y in points]))

    ev("""()=>{
      Object.assign(s,{motion:true,detail:true,sound:false,footwear:barePair()})
      useTool(12);toggleDrag(true)
      for(let j=0;j<27;j++)simulate()
      let time=2220
      window.aimAtTip=([id,f])=>{
        const hand=id<3,c=rig[id].main,e=c.edges.at(-1),m=avatar.patient
        const V=THREE.Vector3,sg=side(id),B=m.mesh.geometry.attributes.position
        const pr=m.precision,feet=m.feet
        const begin=hand?scanRefinement.handStart:feet.start,end=hand?begin+scanRefinement.handCount:feet.end
        // Give the camera a clear view without changing the picking mesh.
        for(const n of c.nodes){
          n.x=n.px=314+sg*100;n.y=n.py=n.by-(hand?0:125)
          n.z=n.liftV=0;n.lift=n.prevLift=102-bindHeight(id,n)
        }
        e.roll=e.mount=0;c.roll=hand?0:sg*.085
        for(let j=0;j<50;j++){e.live=false;contactBounds();stepDigits(c,e)}
        contactBounds()
        m.update(time+=1530,true);avatar.scene.updateMatrixWorld(true)
        let pts=[],mid=new V()
        for(let i=begin;i<end;i++){
          if(m.sections.regionAt[i]!==id)continue
          const d=pr.digit({region:id,c,anchor:[i,i,i,1,0,0]})
          if(d?.f!==f||d.along<.78)continue
          const v=new V().fromBufferAttribute(B,i).applyMatrix4(m.mesh.matrixWorld)
          mid.add(v);pts.push(v)
        }
        if(!pts.length)return
        mid.divideScalar(pts.length)
        const C=avatar.controls;C.reset(true)
        C.state.distance=148;C.state.center.copy(mid);C.place()
        const r=el('unit').getBoundingClientRect()
        pts.unshift(mid)
        // Require a visible, distal hit in screen space, not just a
        // projected vertex which may be occluded by its neighbour.
        for(let j=0;j<pts.length;j+=Math.ceil(pts.length/30)){
          const v=pts[j],p=screenAt(v.x,-v.y,v.z).map(Math.round)
          if(document.elementFromPoint(...p)?.id!=='target')continue
          const q=C.hit((p[0]-r.x)*627/r.width,(p[1]-r.y)*627/r.height,true)
          if(q?.c!==c||q.edge!==e||q.cap||!q.anchor)continue
          const touch=e.arch.ray[f].touch[e.digits[f].length]
          const cells=simulation.skin.gripSensors(e,q.anchor)
          if(!cells?.some(a=>a.touch===touch&&a.weight>.65))continue
          window.want={touch,f,e}
          return [...p,r.width]
        }
        return null
      }
      window.readLoad=()=>{
        const {touch,f,e}=want
        return [touch.normal,touch.across,touch.along,e.digits[f].map(b=>b.bend)]
      }
    }""")
    for limb, digit in [(1, 0), (2, 4), (5, 0), (6, 2)]:
        pos=ev('q=>aimAtTip(q)', [limb, digit])
        assert pos, (phone, limb, digit, 'no hit')
        x, y, size = pos
        if phone:
            touch('Start',(x,y))
        else:
            page.mouse.move(x,y)
            page.mouse.down()
        assert ev("grab?.edge===want.e && grab.contacts?.some(p=>p.touch===want.touch)"), (limb, digit, pos)
        strength = 0
        for i in range(1, 5):
            point = (x+i*size*.037, y-i*size*.028)
            if phone:
                touch('Move',point)
            else:
                page.mouse.move(*point)
            state = ev("()=>{simulate(); return readLoad()}")
            strength = max(strength, *(abs(v) for v in state[:3]))
        assert strength > .01, (limb, digit, state)
        if phone:
            touch('End')
        else:
            page.mouse.up()
        assert ev('!grab')
        print('OK', 'touch' if phone else 'mouse', 'limb', limb, 'digit', digit, 'peak load', round(strength, 4))


if __name__ == '__main__':
    run(check)
