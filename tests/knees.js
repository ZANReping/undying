// node tests/continuity.cjs --knees
// The lower leg crosses vertical in carrier coordinates, but not world
// coordinates. This exercises both contact transport and the skin rows.
{
 const V=THREE.Vector3,P=position.array,B=g.attributes.bindPoint.array,R=a.patient.sections.regionAt
 s.outfit='gym';s.pain=0;s.motion=false;markRevision++;rebuildRig()
 for(let i=0;i<10;i++)simulate()
 const d=trunk.upper
 d.z=212;d.frame.q.setFromAxisAngle(new V(0,1,0),.27);refreshFrame(d)
 const read=(i,buf)=>new V().fromArray(buf,3*i)
 let t=2400
 for(const angle of [0,45,77,93,115,126,133,142]){
  for(const id of [5,6]){
   const c=rig[id].main,p=new V(bindX(id,278),278,209)
   for(let i=0;i<c.nodes.length;i++){
    const r=c.nodes[i]
    if(i){
     const pitch=(i>1?-angle:0)*Math.PI/180
     const v=new V(0,Math.cos(pitch),Math.sin(pitch)).applyQuaternion(d.frame.q)
     p.addScaledVector(v,c.edges[i-1].len)
    }
    r.x=p.x;r.y=p.y;r.lift=p.z-bindHeight(id,r);r.z=0
   }
  }
  a.render(t+=17);contactBounds()
  for(const id of [5,6]){
   const F=g.index.array,edges=new Map(),label='leg '+id+' at '+angle+' degrees'
   let faces=0,worst=1
   for(let j=0;j<g.drawRange.count;j+=3){
    const q=F[j],y=B[3*q+1]
    if(R[q]!==id||y<371||y>423)continue
    const I=[q,F[j+1],F[j+2]],p=read(q,P)
    const n=read(I[1],P).sub(p).cross(read(I[2],P).sub(p)).normalize()
    const ref=read(q,normal.array).add(read(I[1],normal.array)).add(read(I[2],normal.array))
    assert(n.dot(ref)>0,label+' inverted triangle at '+q)
    faces++
    for(let h=0;h<3;h++){
     const x=I[h],b=I[(h+1)%3],key=Math.min(x,b)*position.count+Math.max(x,b)
     if(edges.has(key))worst=Math.min(worst,edges.get(key).dot(n))
     else edges.set(key,n)
    }
   }
   assert(faces>1600&&worst>0,label+' folded or missing mesh')
   const pivot=a.patient.cuttingFrame(id,392)
   const centers=simulation.groups.filter(g=>g.c===rig[id].main)
    .flatMap(g=>g.points.filter(p=>p.section?.delta===0))
   assert(centers.length>=6,label+' missing collision pads')
   for(const p of centers){
    const expected=pivot.o.clone().addScaledVector(pivot.u,p.u).addScaledVector(pivot.n,p.v)
    const gap=expected.distanceTo(new V(p.x,-p.y,p.z))
    assert(gap<.1,label+' contact separated from skin by '+gap)
   }
   console.log(label,faces,'faces, minimum adjacent normal dot',worst.toFixed(3))
  }
 }
}
