"""Render the inverted legs on the ward floor and pick each stocking again."""
from session import run, shot


def check(page, phone):
    page.set_default_timeout(90000)
    ev = page.evaluate
    mode = 'phone' if phone else 'desktop'
    result = ev("""()=>{
      s.motion=true;s.detail=false;s.pain=0;s.outfit='gym'
      s.footwear=barePair()
      for(const pair of s.footwear)pair.sock='white'
      useTool(12)
      s.marks=[{p:4,cut:true,i:7,...trunkSite({region:3,y:192})}]
      markRevision++;rebuildRig()
      const d=trunk.parts.at(-1),ctrl=avatar.controls,cam=ctrl.camera,V=THREE.Vector3
      const step=n=>{for(let j=0;j<n;j++)simulate()}
      avatar.render(1250)
      grab={c:spine,n:d,spatial:true,x:-486,y:315,height:48,startX:d.x,startY:d.y,zero:d.z,roll:0}
      startBodyTurn(grab,cam)
      step(65)
      for(const turn of [1.45,2.3,2.76,2.98,Math.PI]){
        grab.height=-174
        grab.bodyTurn.goal.setFromEuler(new THREE.Euler(.26,turn,.03))
        step(62)
      }
      grab=null
      step(250)
      const q=d.frame.q.clone()
      const height=d.z
      const pos=(i,j)=>{
        const n=rig[i].main.nodes[j]
        return new V(n.x,n.y,nodeHeight(i,n))
      }
      const bones=[5,6].map(i=>[0,1,2,3].map(j=>pos(i,j)))
      const box=new THREE.Box3().setFromPoints(bones.flat())
      const mid=box.getCenter(new V()),span=box.getSize(new V())
      const rotation=.05
      place(mid.x,mid.y,Math.max(span.x,span.y,225)*2.38)
      ctrl.state.center.z=mid.z
      Object.assign(ctrl.state,{turn:rotation,tilt:.31})
      ctrl.place()
      window.viewLegs=t=>{
        avatar.render(t);avatar.scene.updateMatrixWorld(true)
        const hits=[]
        for(const {sock} of avatar.patient.footwear.sides){
          const attr=sock.mesh.geometry.attributes.position,v=new V()
          const r=renderArea.getBoundingClientRect()
          let onScreen=0,point=null,low=Infinity
          for(let j=0;j<attr.count;j+=7){
            v.fromBufferAttribute(attr,j)
            low=Math.min(low,v.z)
            v.y=-v.y;v.project(cam)
            if(Math.abs(v.x)>.9||Math.abs(v.y)>.9)continue
            onScreen++
            if(point)continue
            const u=(1+v.x)*313.5,w=(1-v.y)*313.5
            const x=r.x+u*r.width/627,y=r.y+w*r.height/627
            if(document.elementFromPoint(x,y)!==target)continue
            const hit=ctrl.hit(u,w,true)
            if(hit?.attire!==sock||!hit.needle)continue
            const delta=627/r.width
            if([[1,0],[-1,0],[0,1],[0,-1]].every(([a,b])=>
                ctrl.hit(u+delta*a,w+delta*b,true)?.attire===sock))point=[x,y]
          }
          if(low<wardFloorZ-.01||!point||onScreen<80)throw Error('stocking '+JSON.stringify([sock.id,low,onScreen,point]))
          hits.push({id:sock.id,point,low,onScreen})
        }
        return hits
      }
      return {angle:2*Math.acos(Math.abs(q.w)),height,hits:viewLegs(15000),
          bones:bones.map(leg=>leg.map(v=>v.toArray().map(Math.round)))}
    }""")
    assert result['angle'] > 2.4 and result['height'] < -130, result
    assert [v['id'] for v in result['hits']] == [5, 6]
    assert all(leg[2][2] < -138 for leg in result['bones']),result
    shot(page,mode+'-inverted')
    points = ev("""()=>{
       s.footwear[0].peel=.37
       s.footwear[1].wear.white=[[-68,0,9,.2]]
       return viewLegs(15150)
    }""")
    shot(page,mode+'-inverted-peel')
    client=page.context.new_cdp_session(page)
    for point in points:
        x,y=point['point']
        if phone:
            client.send('Input.dispatchTouchEvent',dict(type='touchStart',touchPoints=[dict(id=1,x=x,y=y)]))
        else:
            page.mouse.move(x,y)
            page.mouse.down()
        assert ev('avatar.patient.footwear.hold?.item.id') == point['id'], point
        if phone:
            client.send('Input.dispatchTouchEvent',dict(type='touchEnd',touchPoints=[]))
        else:
            page.mouse.up()
    print('OK', mode, 'inverted and settled, both stockings picked after asymmetric peel',result)


run(check)
