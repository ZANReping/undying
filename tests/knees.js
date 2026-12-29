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
 // Probe the actual skin from outside the thigh through to the
 // opposite calf. A closed bend still has four distinct crossings.
 // Order by material as well as depth: an interpenetration can also
 // give a small apparent air gap when sorted by depth alone.
 function tissuePatch(id,angle){
  const c=rig[id].main
  const [a,m,b]=c.nodes.map(n=>new V(n.x,n.y,nodeHeight(id,n)))
  const u=m.clone().sub(a).normalize(),v=b.sub(m).normalize()
  const x=u.clone().add(v).normalize(),y=v.clone().sub(u).normalize()
  const z=x.clone().cross(y).normalize()
  const faces=g.index.array,point=new V(),p=new V(),q=new V(),r=new V()
  const slices=[33,41,49].map(depth=>({depth,lines:[]}))
  for(let k=0;k<g.drawRange.count;k+=3){
   const j=faces[k],by=B[3*j+1]
   if(R[j]!==id||by<313||by>469)continue
   const tri=[p,q,r]
   for(let h=0;h<3;h++){
    point.fromArray(P,faces[k+h]*3).sub(m)
    tri[h].set(x.dot(point),y.dot(point),z.dot(point))
   }
   for(const {depth,lines} of slices){
    const cut=[]
    for(let h=0;h<3;h++){
     const a=tri[h],b=tri[(h+1)%3]
     if((a.y<depth)!==(b.y<depth))cut.push(a.clone().lerp(b,(depth-a.y)/(b.y-a.y)))
    }
    if(cut.length===2)lines.push({a:cut[0],b:cut[1],thigh:by<392})
   }
  }
  const report=[]
  for(const {depth,lines} of slices){
   let width=0,gap=Infinity,closest=Infinity
   for(let side=-23;side<=23;side++){
    const thigh=[],calf=[]
    for(const {a,b,thigh:upper} of lines)if((a.z<side)!==(b.z<side))
     (upper?thigh:calf).push(lerp(a.x,b.x,(side-a.z)/(b.z-a.z)))
    if(thigh.length<2||calf.length<2)continue
    const space=Math.min(...calf)-Math.max(...thigh)
    if(!side)gap=space
    if(space<1.75)width++
    closest=Math.min(closest,space)
   }
   const label='leg '+id+', '+angle+' degrees, depth '+depth
   assert(closest>.12&&Number.isFinite(gap),label+' crossed through the opposing pad')
   if(angle>=153)assert(gap<1.8&&width>=8,label+' missing flattened contact')
   if(angle<=133)assert(gap>2.2&&width===0,label+' premature contact')
   report.push(width)
  }
  if(angle>=153)console.log('thigh/calf contact widths',id,angle,...report)
  return report
 }
 // Close the two open boundaries with the same material caps and
 // compare against the straight leg. This also includes the condyles.
 function volume(id){
  const c=rig[id].main,F=g.index.array
  // Avoid exact coincidences with an entire bind ring.
  const lo=315.125,hi=482.125
  const [u,m,v]=c.nodes.map(n=>new V(n.x,n.y,nodeHeight(id,n)))
  const p=u.lerp(m,(lo-278)/114),q=v.lerp(m,(518-hi)/126)
  let sum=0
  const by=i=>B[3*i+1]
  for(let k=0;k<g.drawRange.count;k+=3){
   const i=F[k]
   if(R[i]!==id||by(i)<lo-9||by(i)>hi+9)continue
   const row=[i,F[k+1],F[k+2]].map(by)
   if(row.every(y=>y<=lo)||row.every(y=>y>=hi))continue
   const points=[i,F[k+1],F[k+2]].map(j=>read(j,P).sub(m))
   const out=[]
   const lower=row.some(y=>y<=lo),boundary=lower?lo:hi
   for(let j=0;j<3;j++){
    const h=(j+1)%3,a=row[j],b=row[h]
    const keep=a>lo&&a<hi
    if(keep)out.push(points[j])
    if(keep!==(b>lo&&b<hi)){
     const where=points[j].clone().lerp(points[h],(boundary-a)/(b-a))
     out.push(where)
    }
   }
   const plane=lower?p:q
   for(let j=1;j+1<out.length;j++)
    sum+=out[0].dot(out[j].clone().cross(out[j+1]))
   if(row.some(y=>y<=lo||y>=hi)){
    const center=plane.clone().sub(m)
    for(let j=0;j<out.length;j++){
     const x=out[j],y=out[(j+1)%out.length]
     if(!points.includes(x)&&!points.includes(y))sum-=center.dot(x.clone().cross(y))
    }
   }
  }
  return Math.abs(sum)/6
 }
 const restVolumes=[]

 let t=2400
 for(const angle of [0,45,77,93,115,126,133,142,149,153,156,159]){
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
    if(R[q]!==id||y<335||y>477)continue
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
   assert(faces>1600&&worst>.05,label+' folded or missing mesh')
   if(angle>=115)tissuePatch(id,angle)
   const vol=volume(id)
   if(angle===0)restVolumes[id]=vol
   const delta=Math.abs(vol/restVolumes[id]-1)
   assert(delta<.036,label+' volume change '+(100*delta).toFixed(2)+'%')
   const pivot=a.patient.cuttingFrame(id,392),joint=rig[id].main.nodes[1]
   const glide=pivot.o.distanceTo(new V(joint.x,-joint.y,nodeHeight(id,joint)))
   assert(glide<9,label+' kneecap migrated '+glide+' from hinge')
   const centers=simulation.groups.filter(g=>g.c===rig[id].main)
    .flatMap(g=>g.points.filter(p=>p.arc?.m.by===392&&p.section?.delta===0))
   assert(centers.length>=6,label+' missing collision pads')
   for(const p of centers){
    const expected=pivot.o.clone().addScaledVector(pivot.u,p.u).addScaledVector(pivot.n,p.v)
    const gap=expected.distanceTo(new V(p.x,-p.y,p.z))
    assert(gap<.1,label+' contact separated from skin by '+gap)
   }
   console.log(label,faces,'faces, minimum adjacent normal dot',worst.toFixed(3))
  }
 }

 // The compliant reaction should separate a compressed thigh and
 // calf without displacing their common centre of mass when free.
 for(const id of [5,6]){
  const c=rig[id].main,test={...c,free:true}
  const nodes=c.nodes.map(n=>({...n,invMass:1}))
  test.edges=c.edges.map((e,i)=>({...e,a:nodes[i],b:nodes[i+1]}))
  const at=n=>new V(n.x,n.y,nodeHeight(id,n))
  const center=()=>nodes.reduce((p,n)=>p.add(at(n)),new V())
  const distance=()=>at(nodes[0]).distanceTo(at(nodes[2]))
  const before=center(),d=distance()
  kneeReaction(test)
  assert(distance()>d+.005&&distance()<d+1,'missing or abrupt knee restitution')
  assert(before.distanceTo(center())<1e-6,'floating knee gained momentum')
 }
}
