"""R29 material ownership on regrowth, replay, local contours and ink layers."""
from session import run


def check(page, phone):
    page.set_default_timeout(160000)
    ev=page.evaluate
    ev("""()=>{
      s.outfit='gym';s.motion=false;s.detail=true
      s.inks=[];s.training.retain.bought=1;setTraining('retain',1)
      window.qa=(region,x,y,z=8)=>({anchor:[],region,p:region,x,y,depthZ:z,back:z<0})
      const ink=avatar.patient.ink
      window.traceInk=(tool,...points)=>{
        ink.begin(tool,{opacity:100,wash:tool===17,color:tool===16?'#3150ea':'#dd1508'})
        for(const q of points)ink.strokeAt(q,q.radius||3,true)
        ink.end(true);ink.flush(avatar.renderer)
      }
      window.sample=q=>{ink.flush(avatar.renderer);return ink.read(q)}
      window.cutAt=(id,y)=>{
        s.marks.push({i:7,p:id,id,cut:true,...cutSite(id,y)})
        markRevision++;rebuildRig();drawWounds();avatar.render(1020)
      }
      window.revivePartial=region=>{
        const n=avatar.remnants.capture(region)
        s.marks=s.marks.filter(m=>root(m.p)!==root(region))
        markRevision++;rebuildRig();drawWounds();avatar.render(1100)
        return n
      }
      window.fullRestore=()=>{
        Object.assign(s,{health:0,coma:true})
        recover();avatar.render(1300)
      }
    }""")
    assert ev("""()=>{
      const a=qa(1,250,182),b=qa(1,250,210),c=qa(1,250,235)
      window.first=a;window.second=b;window.other=qa(2,368,223)
      traceInk(16,a,b,c)
      traceInk(15,a,b,c)
      traceInk(16,qa(1,250,224,-8))
      traceInk(15,other)
      const rim={...qa(1,252,196),cap:{u:.25,v:-.41},tile:1}
      cutAt(1,196)
      traceInk(16,rim)
      if(sample(rim)[3]<245||sample(a)[0]<200||sample(b)[0]<200)throw Error('invalid test pigment')
      if(revivePartial(1)!==1)throw Error('forearm not retained')
      if(sample(rim)[3]||sample(b)[3]||sample(c)[3]||sample(qa(1,250,224,-8))[3])throw Error('paint retained by regrown arm')
      if(sample(a)[0]<200||sample(other)[0]<200||sample(qa(1,250,194))[0]<200)throw Error('stump or other arm lost paint')
      traceInk(17,a)
      if(sample(a)[2]<210)throw Error('intact tattoo lost')
      traceInk(16,c)
      if(sample(c)[2]<210||sample(b)[3])throw Error('cannot draw on regrown interval')
      avatar.patient.ink.undo(16)
      if(sample(c)[3]||sample(b)[3])throw Error('undo restored detached ink')
      save()
      return true
    }""")
    assert ev("""async()=>{
      const archived=avatar.remnants
      await archived.flush()
      if(archived.warning)throw Error('archive')
      window.frozenPigment=(q,slot=0)=>{
        const {inks}=[...avatar.remnants.finishes.values()][slot]
        const {u,v}=avatar.patient.ink.uv(q),box=inks.inkBox.value
        const ctx=inks.inkMap.value.image.getContext('2d')
        const [x,y,,alpha]=ctx.getImageData(Math.floor(u/64),Math.floor(v/64),1,1).data
        if(!alpha)return [0,0,0,0]
        return [...ctx.getImageData(1+x*box.w+Math.floor(u%64*box.z/64),17+y*box.w+Math.floor(v%64*box.z/64),1,1).data]
      }
      return frozenPigment(second)[0]>200
    }""")
    old=ev("frozenPigment.toString()")
    print("OK partial restoration, both sides, adjacent skin, cap, wash, undo, archived surface")
    saved=ev("""()=>{
      const p=[...avatar.remnants.items.values()][0],props=avatar.ward.props
      const links=p.articulation?.bodies
      if(links?.length!==2)throw Error('missing wrist')
      const hand=links.at(-1)
      props.begin(p,hand.pos)
      if(props.held!==hand)throw Error('wrong link')
      props.move(-143,764,171)
      props.turn(new THREE.Vector3(0,1,0),1.05)
      for(let j=0;j<86;j++)props.tick()
      if(hand.pos.z-p.pos.z<19)throw Error('wrist stayed rigid')
      props.release()
      for(let j=0;j<220;j++)props.tick()
      if(!p.sleep||!hand.sleep)throw Error('wrist never settled')
      save()
      return [first,second,other,links.map(b=>[b.pos.toArray(),b.q.toArray()])]
    }""")
    assert ev("""async()=>{
      const r=avatar.remnants
      cutAt(1,184);cutAt(2,185)
      fullRestore()
      await r.flush()
      const [prior,right,left]=r.items.values()
      if(!right||!left||r.items.size!==3||frozenPigment(other,1)[0]<200)throw Error('shared atlas setup')
      if(!r.discard(right.articulation.bodies.at(-1)))throw Error('discard')
      save();await r.flush()
      return r.items.size===2&&r.items.has(left.key)&&!await wardArchive.get(right.key)
        &&!!s.remnants[1].shared&&!!await wardArchive.get(s.remnants[1].shared)
    }""")
    page.reload()
    page.wait_for_function('ready',polling=100)
    ev("()=>{window.frozenPigment="+old+"}")
    assert ev("""async([first,second,other,poses])=>{
      await avatar.remnants.ready
      avatar.patient.ink.hydrate();avatar.patient.ink.flush(avatar.renderer)
      const p=[...avatar.remnants.items.values()][0],links=p.articulation?.bodies
      if(links.length!==poses.length)throw Error('missing reloaded joint')
      links.forEach((b,j)=>{
        const [x,q]=poses[j]
        if(b.pos.distanceTo(new THREE.Vector3(...x))>.005||Math.abs(b.q.dot(new THREE.Quaternion(...q)))<.99999)
         throw Error('incorrect reloaded pose')
      })
      const sample=q=>avatar.patient.ink.read(q)
      if(!s.remnants[1]?.shared||frozenPigment(other,1)[0]<200)throw Error('pigment lost with removed sibling')
      const key=s.remnants[1].shared,last=[...avatar.remnants.items.values()][1]
      if(!avatar.remnants.discard(last))throw Error('final removal')
      await avatar.remnants.flush()
      if(await wardArchive.get(key))throw Error('unused texture in storage')
      return sample(first)[2]>210&&!sample(second)[3]&&!sample(other)[3]&&frozenPigment(second)[0]>200
    }""",saved)
    print('OK replay after reload, shared colors survive removal, final image cleaned')
    assert ev("""()=>{
      const ink=avatar.patient.ink
      function paint(q){
        ink.begin(16,{color:'#4433fd',opacity:100});ink.strokeAt(q,1.24);ink.end(true);ink.flush(avatar.renderer)
      }
      function restore(){
        Object.assign(s,{health:0,coma:true});recover();avatar.render(1800)
        ink.flush(avatar.renderer)
      }
      const head={anchor:[],region:0,x:308,y:39,hair:true,depthZ:25}
      const chest={anchor:[],region:3,x:296,y:151,depthZ:30}
      const opposite={...chest,back:true,depthZ:-11}
      const other={...chest,x:333}
      paint(chest);paint(opposite);paint(other);paint(head)
      if(!addLocalCut({id:3,lateral:true,dir:-1,key:'panel-1',label:'side'}))throw Error('local cut')
      markRevision++;rebuildRig();avatar.render(1590)
      restore()
      if(ink.read(chest)[3]||ink.read(other)[2]<210||ink.read(opposite)[2]<210)throw Error('wrong lateral ownership')
      const A=avatar.patient.mesh.geometry.attributes,B=A.bindPoint.array,H=A.hitPage.array
      addLocalCut({id:1,digit:true,f:1,line:7,key:'digit1-1',label:'finger'})
      markRevision++;rebuildRig();avatar.render(1600)
      const g=avatar.patient.fragments.groups.find(g=>g.f.digit)
      const tips=[...new Set(g.inside)].filter(i=>A.section.getW(i)<.5)
      const k=tips.reduce((a,b)=>B[3*a+1]>B[3*b+1]?a:b)
      const q={anchor:[],region:1,x:B[3*k],y:B[3*k+1]-1,back:H[2*k+1]<0,depthZ:B[3*k+2]}
      const adjacent={...q,x:q.x+7}
      setTraining('retain',0);paint(q);paint(adjacent)
      restore()
      if(ink.read(q)[3]||ink.read(adjacent)[2]<210)throw Error('digit footprint '+JSON.stringify([q,ink.read(q),ink.read(adjacent)]))
      s.marks=[{id:0,p:0,neck:true,i:7,cut:true,y:neckLine}]
      markRevision++;rebuildRig();avatar.render(1700)
      restore()
      if(ink.read(other)[3]||ink.read(opposite)[3]||ink.read(adjacent)[3]||ink.read(head)[2]<210)throw Error('head core')
      return true
    }""")
    print('OK lateral cut, neighbouring digit, head core and disabled retention')


run(check)
