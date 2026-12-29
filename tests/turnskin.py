"""Exercise wound parents, real GPU rendering, contact shadows and IndexedDB."""
from base64 import b64decode
from pathlib import Path
import sys
from session import run


def check(page, phone):
    ev = page.evaluate
    page.set_default_timeout(120000)
    out = Path(sys.argv[1]).parent
    label = 'touch' if phone else 'mouse'
    ev("""()=>{
      Object.assign(s,{motion:true,detail:true,pixel:false,outfit:'gym',marks:[],loose:{},fixings:[],footwear:barePair()})
      s.training.retain={level:1,active:1}
      let clock=2098
      const a=avatar,c=a.controls,m=a.patient,A=m.mesh.geometry.attributes,
        B=A.bindPoint,R=m.sections.regionAt,V=THREE.Vector3,P=a.ward.props
      window.renderPose=(ticks=0,render=false)=>{
        while(ticks-->0)simulate()
        if(render)a.render(clock+=187)
        else m.update(clock+=56,false)
        a.scene.updateMatrixWorld(true)
      }
      window.poseView=(p,dist,tilt=0,yaw=0,roll=0)=>{
        c.state.center.set(p.x,-p.y,p.z)
        Object.assign(c.state,{distance:dist,tilt,turn:yaw,roll})
        c.place();renderPose(0,true)
        const org=a.renderer.domElement,res=a.renderer.getViewport(new THREE.Vector4()).z
        const g=surface2D(res)
        g.drawImage(org,0,org.height-res,res,res,0,0,res,res)
        return g.canvas.toDataURL('image/webp',.97).split(',')[1]
      }
      window.injury=(id,y,i,side=1)=>{
        let z=-Infinity,v
        for(let j=0;j<m.vertexCount;j++)if(R[j]===id&&Math.abs(B.getY(j)-y)<3&&side*B.getZ(j)>z){v=j;z=side*B.getZ(j)}
        const x=B.getX(v)
        return {p:id,region:id,x,y,i,spatial:true,cloth:false,trace:[[x-2,y-5,z*side,.96],[x+2,y+6,z*side,.94]]}
      }
      window.edges=geo=>{
        const I=geo.index.array,p=geo.attributes.position.array
        let max=0
        for(let j=0;j<Math.min(geo.drawRange.count,I.length);j+=3)for(let k=0;k<3;k++){
          const b=3*I[j+k],d=3*I[j+(k+1)%3]
          const v=(p[b]-p[d])**2+(p[b+1]-p[d+1])**2+(p[b+2]-p[d+2])**2
          max=Math.max(max,v)
        }
        return Math.sqrt(max)
      }
      rebuildRig();renderPose(44)
      const q=a.workshop.points.closest(new V(bindX(1,240),240,19),26,r=>r===1,true)
      s.fixings=[{key:'fix-29',kind:21,a:a.workshop.points.descriptor(q)}]
      renderPose()
      window.rope=[...a.field.live.values()][0]
      rope.direction.set(0,0,1)
      window.observeRope=load=>{
        rope.load=load;renderPose()
        const p=rope.position
        return poseView(p,119,.65,-1.39,1.52)
      }
    }""")
    def picture(name, expression):
        data = ev(expression)
        assert data
        if '--shots' in sys.argv:
            (out / (label+'-'+name+'.webp')).write_bytes(b64decode(data))

    for item, tension in [('tied', 0), ('pulled', .93)]:
        picture(item, f'observeRope({tension})')
        assert ev("rope.contact.hits===51&&rope.contact.count>50")
    print('OK',label,'two load levels rendered',ev("rope.contact.count"),flush=True)
    stats=ev("""()=>{
      avatar.field.detach(rope);renderPose()
      const m=avatar.patient,c=avatar.controls,d=trunk.upper
      if(m.mesh.geometry.attributes.cinch.array.some(Boolean))throw Error('unreleased pressure')
      s.marks=[injury(1,238,5),injury(1,171,0),injury(2,193,2),injury(5,355,2,-1),injury(6,323,2,-1),
         {p:1,id:1,i:7,cut:true,...cutSite(1,263)}]
      markRevision++;rebuildRig();renderPose(8)
      c.reset(true)
      c.beginGrip({n:d,c:spine,world:new THREE.Vector3(314+d.x,-d.frame.cy-d.y,d.z)},313,313,2)
      if(!c.flip(0))throw Error('failed to start turnover')
      let n=0,high=0
      while(simulation.turnover.running){
       renderPose(6);high=Math.max(high,edges(m.tissue.patch.geometry))
       if(++n>48)throw Error('unfinished flip')
      }
      renderPose(23)
      const g=m.tissue.patch.geometry,p=g.attributes.position.array.slice()
      renderPose()
      let jump=0
      for(let k=0;k<3*m.tissue.stats.vertices;k++)jump=Math.max(jump,Math.abs(p[k]-g.attributes.position.array[k]))
      window.flipTarget=new THREE.Vector3(314+d.x,d.frame.cy+d.y,d.z)
      return [n,high,jump,m.tissue.stats.triangles,d.frame.q.w]
    }""")
    assert stats[0]>1 and stats[1]<17 and stats[2]<.4 and stats[3]>100 and abs(stats[4])<.03, stats
    picture('turned','poseView(flipTarget,863,.14,-.03)')
    print('OK',label,'flip, max edge and displacement',stats,flush=True)
    state=ev("""async()=>{
      grab=null
      const a=avatar,p=a.ward.props
      s.marks.push({p:1,id:1,i:7,cut:true,...cutSite(1,148)})
      markRevision++;rebuildRig();renderPose(4)
      recover('monitor')
      await a.remnants.flush()
      let preserved=0,marked=0,peaks=[],routes=[]
      for(const [key,part] of a.remnants.items){
       const arch=await wardArchive.get(key)
       if(!arch||!part.articulation)throw Error('missing saved physics')
       const attr=arch.meshes[0].attrs
       if(!attr.lesion.array.some(Boolean))continue
       const tip=part.articulation.bodies.at(-1)
       const held=p.begin(part,tip.pos),route=[]
       p.move(-85,375,184)
       for(let j=0;j<92;j++){
        p.tick()
        if(j%10===0)route.push([j,held.slot,...held.pos.toArray().map(Math.round),held.on?.key||held.supportShape?.g?.tag||held.supportShape?.g?.key||''])
       }
       routes.push(route)
       const high=tip.pos.z
       p.release()
       for(let j=0;j<63;j++)p.tick()
       peaks.push([high,tip.pos.z])
       marked+=attr.lesion.array.length/4
       preserved++
      }
      renderPose(0,true)
      return [preserved,marked,peaks,a.remnants.warning,routes]
    }""")
    print('load path',state[4],flush=True)
    assert state[0] and state[1]>200 and all(h>155 and z<95 for h,z in state[2]) and not state[3],state
    print('OK',label,'recovered wound stored to IndexedDB with a moving joint group',state[:4],flush=True)


if __name__=='__main__':
    run(check)
