// Closed elastic loop in bed coordinates. Keep the smooth envelope of
// both pins as a moving rest frame. Divide by arc length, not by angle:
// two opposite edges of a stretched loop can be hundreds of units long.
function makeElastic(T,props,loose){
 const V=T.Vector3,size=72,hit={depth:0},tmp=new V(),dir=new V(),shift=new V(),avg=new V()
 const basis=new V(),radial=new V(),candidates=[],lengths=new Float64Array(129)
 const bounds={x0:0,x1:0,y0:0,y1:0,z0:0,z1:0}
 const stats={loops:0,tests:0,contacts:0,deflection:0}
 function cable(row){
  const points=Array.from({length:size},(_,i)=>{
   const p=new V();p.k=i;p.home=new V();p.speed=new V();p.last=new V();p.weight=0
   return p
  })
  const g={tag:'elastic',c:{id:1},i:-1,row,points,spans:[],normal:new V(),width:new V(),
   reaction:new V(),planes:[],settled:false,contacts:0,travel:0,peak:0}
  for(let i=0;i<size;i++){
   const a=points[i],b=points[(i+1)%size]
   g.spans.push({a,b,g,type:'tube',k:i,r:1,x:0,y:0,z:0,l2:0,rest:1})
  }
  return row.cable=g
 }
 // Each deformed edge is a finite capsule shared by both sides of the
 // contact. The impulses below are accumulated once per simulation tick.
 function box(v){
  const {a,b,r}=v
  const x=v.x=b.x-a.x,y=v.y=b.y-a.y,z=v.z=b.z-a.z
  v.l2=x*x+y*y+z*z
  v.x0=Math.min(a.x,b.x)-r;v.y0=Math.min(a.y,b.y)-r;v.z0=Math.min(a.z,b.z)-r
  v.x1=Math.max(a.x,b.x)+r;v.y1=Math.max(a.y,b.y)+r;v.z1=Math.max(a.z,b.z)+r
 }
 function fitBox(g){
  let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity,arc=0,max=0
  for(const v of g.spans){
   box(v);arc+=Math.sqrt(v.l2)
   x0=Math.min(x0,v.x0);y0=Math.min(y0,v.y0);z0=Math.min(z0,v.z0)
   x1=Math.max(x1,v.x1);y1=Math.max(y1,v.y1);z1=Math.max(z1,v.z1)
   max=Math.max(max,v.a.distanceToSquared(v.a.home))
  }
  g.x0=x0;g.y0=y0;g.z0=z0;g.x1=x1;g.y1=y1;g.z1=z1
  g.arc=arc;g.peak=Math.sqrt(max)
 }
 function own(site,g,v){
  if(!site)return false
  if(site.obj)return g===site.obj
  if(site.neck&&(g===neckJoint.volume||g.c===spine))return true
  if(!g.c||g.c!==site.chain)return false
  if(!site.pin){
   // Ignore only the short host interval encircled by the band.
   // A distant folded part of the very same limb is still an obstacle.
   const y=site.data.bind?.[1],edge=g.e
   if(!edge||y==null)return true
   const margin=1.4*site.radius+v.r
   const a=lerp(edge.a.by,edge.b.by,v.a.k),b=lerp(edge.a.by,edge.b.by,v.b.k)
   return y>=Math.min(a,b)-margin&&y<=Math.max(a,b)+margin
  }
  // The measured hoop already accounts for the two host digits.
  // Neighbouring digits may indent or carry the free spans.
  const finger=v.digit??v.toe
  return finger==null?v.kind==='palm'||!!v.kind&&v.kind!=='digit':finger===site.pin.op.f
 }
 function gather(g){
  const {a,b}=g.row,e=2.3
  candidates.length=0
  bounds.x0=g.x0-e;bounds.y0=g.y0-e;bounds.z0=g.z0-e
  bounds.x1=g.x1+e;bounds.y1=g.y1+e;bounds.z1=g.z1+e
  for(const group of simulation.groups){
   if(group.off||disjoint(group,bounds))continue
   for(const v of group.spans)if(v.r&&!disjoint(v,bounds)&&!own(a,group,v)&&!own(b,group,v)){
    // Intermediate fingers are already integrated from their actual
    // mesh vertices in the grip plane. Keep the outside digits live.
    if(a.pin&&b?.pin&&a.chain===group.c&&b.chain===group.c){
     const i=v.digit??v.toe
     if(i!==undefined&&(i-a.pin.op.f)*(i-b.pin.op.f)<0)continue
    }
    candidates.push(v)
   }
  }
  for(const item of simulation.fixtures?.parts||[]){
   if(item===a.obj||item===b?.obj||disjoint(item,bounds))continue
   for(const v of item.volumes)if(!disjoint(v,bounds))candidates.push(v)
  }
  for(const p of loose.pieces.values()){
   if(p===a.obj||p===b?.obj||!s.loose?.[p.key]||s.loose[p.key].gone)continue
   const c=p.p,r=p.radius
   if(c.x+r<bounds.x0||c.x-r>bounds.x1||c.y+r<bounds.y0||c.y-r>bounds.y1||c.z+r<bounds.z0||c.z-r>bounds.z1)continue
   const v=p.loopProbe??={a:{k:0},b:{k:0},g:{tag:'loose',piece:p},type:'tube'}
   v.a.x=v.b.x=c.x;v.a.y=v.b.y=c.y;v.a.z=v.b.z=c.z;v.r=r;box(v)
   candidates.push(v)
  }
 }
 function limit(p,f){
  const dx=p.x-p.home.x,dy=p.y-p.home.y,dz=p.z-p.home.z,d=dx*dx+dy*dy+dz*dz
  if(d<=f*f)return
  const k=f/Math.sqrt(d)
  p.set(p.home.x+dx*k,p.home.y+dy*k,p.home.z+dz*k)
 }
 function respond(g,v,force){
  const b=v.g
  // No position correction on a mouse-held prop. Anchor force, slip
  // and skin motion still respond to the pressure of that prop.
  g.reaction.addScaledVector(dir,force)
  if(b.mobile){
   if(b.held||b.fixed||b.cord?.enabled||force<.003)return
   if(b.sleep&&force>.024)props.wake(b)
   if(b.sleep)return
   const f=force/Math.max(.45,b.mass)
   b.velocity.addScaledVector(dir,-f).clampLength(0,12)
   b.spin.addScaledVector(tmp.subVectors(hit.a.a,b.pos).cross(dir),-f/Math.max(1,b.inertia)).clampLength(0,.17)
  }else if(b.e&&!b.c.socket&&b.c!==grab?.c){
   const k=hit.h
   displaceNode(b.e.a,force*(1-k),-dir.x,-dir.y,-dir.z)
   displaceNode(b.e.b,force*k,-dir.x,-dir.y,-dir.z)
  }else if(b.piece&&!b.piece.active&&!b.piece.held&&b.piece.velocity){
   const p=b.piece
   p.rest=p.settling=false;p.velocity.addScaledVector(dir,-force).clampLength(0,12)
  }
 }
 function solve(g,live){
  const points=g.points,{row}=g,t=row.tension
  g.contacts=0;g.reaction.setScalar(0)
  fitBox(g);gather(g)
  // Limit stretch, redistribute local deflection, then project contacts.
  // Alternate the traversal so an impact does not drift around the loop.
  for(let pass=0;pass<5;pass++){
   for(let i=0;i<size;i++){
    const j=pass%2?size-i-1:i,v=g.spans[j],{a,b}=v
    const l=tmp.subVectors(b,a).length()
    if(l>.0001){
     const dx=(l-v.rest)/l*(l>v.rest?.79:.34)/(a.weight+b.weight)
     a.addScaledVector(tmp,dx*a.weight);b.addScaledVector(tmp,-dx*b.weight)
    }
   }
   for(let j=0;j<size;j++){
    const p=points[j],left=points[j?j-1:size-1],right=points[(j+1)%size]
    // Curvature relative to the measured envelope preserves the rounded
    // ends even if a long, highly tensioned straight run is nearby.
    avg.subVectors(left,left.home).add(right).sub(right.home).multiplyScalar(.5).add(p.home)
    p.lerp(avg,.14+.18*t).lerp(p.home,.017+.084*(1-p.weight))
    const floor=p.z>mattressZ-9&&overEdge(p.x,p.y)<0?mattressZ:wardFloorZ
    // The fitted route can be pinched between skin and upholstery.
    // Applying the coarse deck a second time would lift it into skin.
    const deck=floor+g.radius
    p.z=Math.max(p.z,g.fitted?Math.min(p.home.z,deck):deck)
   }
   if(g.fitted)for(const p of points)if(p.fixed)p.copy(p.home)
   if(!candidates.length)break
   for(const v of g.spans){
    if(v.a.fixed&&v.b.fixed)continue
    box(v);hit.depth=.0005;hit.h=0;hit.a=null
    for(const b of candidates){
     if(disjoint(v,b))continue
     if(live)stats.tests++
     if(b.type==='tube'||b.g.e||b.g.spans)closestContact(v,b,hit)
     else simulation.fixtures.pair(v,b,hit)
    }
    if(!hit.a)continue
    const {a,b}=v,d=Math.min(hit.depth,3.2)
    const u=clamp((hit.k-a.k)/(b.k-a.k),0,1),wa=(1-u)*a.weight,wb=u*b.weight
    const f=d/(wa*(1-u)+wb*u+.045)
    dir.set(hit.x,hit.y,hit.z)
    if(!Number.isFinite(f+dir.lengthSq()))continue
    a.addScaledVector(dir,f*wa);b.addScaledVector(dir,f*wb)
    limit(a,g.give*a.weight);limit(b,g.give*b.weight)
    g.contacts++
    if(live&&pass===0)respond(g,hit.b,Math.min(.11,d*(.021+t*.036)))
   }
   if(g.fitted)for(const p of points)if(p.fixed)p.copy(p.home)
  }
  fitBox(g)
  if(live){
   g.reaction.clampLength(0,.46)
   stats.contacts+=g.contacts;stats.deflection=Math.max(stats.deflection,g.peak)
  }
 }
 function step(pins,impulse){
  stats.loops=stats.tests=stats.contacts=stats.deflection=0
  for(const row of pins){
   const g=row.cable
   if(!row.active||!g?.settled||s.binLoads&&(s.binLoads[row.data.a.item]||s.binLoads[row.data.b?.item]))continue
   stats.loops++
   const tension=row.tension
   for(const p of g.points){
    p.last.copy(p)
    p.speed.addScaledVector(tmp.subVectors(p.home,p),.115+.19*tension).multiplyScalar(.80)
    p.speed.z-=(.018+.043*g.slack)*p.weight
    p.add(p.speed);limit(p,g.give*p.weight)
   }
   solve(g,true)
   for(const p of g.points)p.speed.subVectors(p,p.last).clampLength(0,2.25)
   if(g.reaction.lengthSq()>.000001){
    impulse(row.a,g.reaction);impulse(row.b,g.reaction)
   }
  }
 }
 function fit(row,path,axis,gauge,A,C,r,h,fitted=false){
  const g=row.cable||cable(row),points=g.points,n=path.length
  let total=0
  for(let i=0;i<n;i++){
   total+=path[i].distanceTo(path[(i+1)%n]);lengths[i+1]=total
  }
  const span=A.distanceTo(C),reset=!g.settled||g.normal.dot(axis)<.04||g.fitted!==fitted
  g.fitted=fitted
  let shifted=reset||g.radius!==gauge
  g.planes.length=0
  g.normal.copy(axis);g.radius=gauge;g.length=total
  g.give=clamp(3+span*.29,3.24,28)
  g.slack=(1-row.tension)*footSoft(4,27,span)
  const lo=Math.max(1,r+gauge),hi=Math.max(1,h+gauge)
  for(let i=0,k=0;i<size;i++){
   const p=points[i],s=i*total/size
   p.fixed=fitted&&path[i].fixed
   if(fitted)tmp.copy(path[i])
   else{
    while(k<n-1&&s>lengths[k+1])k++
    tmp.lerpVectors(path[k],path[(k+1)%n],(s-lengths[k])/Math.max(.00001,lengths[k+1]-lengths[k]))
   }
   shift.subVectors(tmp,p.home)
   if(shift.lengthSq()>1e-9)shifted=true
   if(reset||p.fixed||shift.lengthSq()>1600){
    p.copy(tmp);p.speed.setScalar(0)
   }else{
    p.add(shift)
    // Residual inertia about the moving resting path. An exactly
    // repeated render does not advance gravity or inject momentum.
    if(shift.lengthSq()>.0001)p.speed.addScaledVector(shift,-.041*p.weight).clampLength(0,2.5)
   }
   p.home.copy(tmp)
   p.weight=p.fixed?.001:.12+.88*footSoft(0,Math.min(5,.23*span+.81),
    Math.min(tmp.distanceTo(A)-lo,tmp.distanceTo(C)-hi))
   const v=g.spans[i]
   v.r=gauge
  }
  for(const v of g.spans)v.rest=Math.max(.0001,v.a.home.distanceTo(v.b.home))
  g.settled=!!row.b
  if(g.settled&&shifted)solve(g,false)
  else if(!g.settled)fitBox(g)
  return g
 }
 // Transport a normal round the deformed cable. Contact changes the
 // local cross-section; stretch thins it without changing the two pins.
 function draw(g,geometry,cs,sn){
  const p=g.points,attr=geometry.attributes.position,n=cs.length
  for(let j=0;j<size;j++){
   const here=p[j],prev=p[(j+size-1)%size],next=p[(j+1)%size]
   tmp.subVectors(next,prev).normalize()
   if(tmp.lengthSq()<.1)tmp.subVectors(next.home,prev.home).normalize()
   basis.copy(g.normal).projectOnPlane(tmp)
   if(basis.lengthSq()<.06)basis.copy(g.width).projectOnPlane(tmp)
   basis.normalize()
   if(j&&basis.dot(g.width)<0)basis.negate()
   g.width.copy(basis)
   radial.crossVectors(tmp,basis).normalize()
   const ratio=(next.distanceTo(here)+prev.distanceTo(here))/(g.spans[j].rest+g.spans[(j+size-1)%size].rest)
   const radius=g.radius/Math.sqrt(clamp(ratio,.71,1.72))
   for(let l=0;l<n;l++){
    shift.copy(here).addScaledVector(basis,radius*cs[l]).addScaledVector(radial,radius*.86*sn[l])
    attr.setXYZ(j*n+l,shift.x,shift.y,shift.z)
   }
  }
  // A taut cord flattens on its contact side. Keep the opposite side
  // round and the load-bearing centreline unchanged. All vertices of
  // a span must stay outside the same supporting surface.
  const cut=g.planes
  for(let i=0;i<cut.length;i+=5){
   const k=cut[i],here=p[k],gap=cut[i+4]
   for(let j=k*n;j<(k+1)*n;j++){
    shift.fromBufferAttribute(attr,j).sub(here)
    const h=shift.x*cut[i+1]+shift.y*cut[i+2]+shift.z*cut[i+3]
    if(h>=-gap)continue
    shift.multiplyScalar(-gap/h).add(here)
    attr.setXYZ(j,shift.x,shift.y,shift.z)
   }
  }
  attr.needsUpdate=true;updateSurfaceNormals(geometry)
 }
 return {size,step,fit,draw,stats}
}

// A contact with the chin pushes the front arc towards the shoulders.
// Describe that displacement in cylindrical coordinates so the rear
// arc can stay on the nape. The pressure stencil uses the same curve.
function collarSlip(h,x,y,z,t){
 const a=h.aim,r=Math.sqrt(Math.max(1,x*x+y*y+z*z-t*t))
 return h.dip*footSoft(-.71,1.16,(x*a.x+y*a.y+z*a.z)/r)
}

// Each contact has its own cutting plane. A single plane through both
// hosts is only correct when the two limb axes happen to be parallel.
// Keep the two rounded ends fully sampled even across a very long span.
function makeBandFitter(T,patient,layers,elastic,hoop){
 const V=T.Vector3,size=elastic.size,half=size/2,turn=half/2
 const attributes=patient.mesh.geometry.attributes
 const P=attributes.position.array,bind=attributes.bindPoint.array
 const seat=makeBandSeat(T,patient,layers)
 const path=Array.from({length:size},()=>new V())
 const temp=new V(),D=new V(),up=new V(0,0,1),front=new V(0,1,0)
 const cs=new Float64Array(half+2),sn=cs.slice(),support=cs.slice()
 function frame(a){
  let h=a.wrap
  if(!h||h.contact&&h.contact.version!==patient.surfaceIndex.version){
   h=a.wrap={c:new V(),axis:new V(),u:new V(),v:new V()}
   if((a.neck||a.chain)&&!a.data.cap)h.contact=makeRopeContact(patient,layers,a)
  }
  const {c,axis}=h
  let r=hoop(a,c,axis)
  h.dip=0
  if(a.neck){
   const M=patient.skull.matrix.elements,y=a.data.bind[1]
   if(neckJoint.mark&&a.node===spine.head){
    axis.set(M[4],M[5],M[6])
    c.set(0,Math.min(neckLine-2,y)-60,-9).applyMatrix4(patient.skull.matrix)
   }else{
    // Use the same C7 and atlas reference points as the cervical skin.
    const n=spine.neck
    bodyPoint(c,trunk.upper,n.x,n.y,c7Z)
    if(neckJoint.mark)bodyVector(axis,trunk.upper,0,1,0,false,110)
    else axis.set(0,atlasY,atlasZ).applyMatrix4(patient.skull.matrix).sub(c).normalize().negate()
    const collar=dressFit(s.outfit).blouse?102:105.5
    c.addScaledVector(axis,clamp(y,neckJoint.mark?neckLine+2:99.7,neckJoint.mark?Math.max(neckLine+2,collar):collar)-110.7)
    if(!neckJoint.mark){
     // The collar at C7 follows the shoulders more than the skull.
     // Measure the chin landmark in the moving frame of that collar.
     bodyVector(temp,trunk.upper,0,1,0,false,110)
     axis.lerp(temp,.88)
     axis.lerp(temp.set(M[4],M[5],M[6]),.14).normalize()
     const aim=h.aim??=new V()
     aim.set(0,39,25).applyMatrix4(patient.skull.matrix).sub(c)
     h.dip=clamp(aim.dot(axis)+2,0,1.82*r)
     aim.projectOnPlane(axis).normalize()
    }
   }
  }else if(a.chain&&!a.pin){
   const y=a.data.bind[1],e=a.chain.edges.find(e=>y<=e.b.by)||a.chain.edges.at(-1)
   const k=clamp((y-e.a.by)/(e.b.by-e.a.by||1),0,1)
   c.set(e.a.x,e.a.y,nodeHeight(e.id,e.a))
   temp.set(e.b.x,e.b.y,nodeHeight(e.id,e.b))
   const length=temp.distanceTo(c)
   axis.subVectors(temp,c).normalize();c.lerp(temp,k)
   const offset=temp.subVectors(a.pos,c).dot(axis)
   c.addScaledVector(axis,offset)
   h.before=Math.max(0,k*length+offset)
   h.after=Math.max(0,(1-k)*length-offset)
   r=clamp(c.distanceTo(a.pos),a.radius*.68,a.radius*1.66)
  }
  h.r=r
  return h
 }
 // Where a limb touches the trunk or drapes over a skirt, the band
 // rolls a short distance along the limb. Blend nearby low-pressure
 // sections instead of jumping between two almost equal minima. Stop
 // at the joint, and keep finger and toe grips on the chosen phalanx.
 const lane=new Float32Array(17)
 function slip(a,h,gauge){
  if(!a.chain||a.pin||a.data.cap)return
  const {axis,c,r}=h,F=patient.surfaceIndex,offsets=F.vertexOffsets
  const limit=r*1.65,reach=2.7*r,wide=1.11*r+gauge*2.1,narrow=wide-r*.29
  lane.fill(0)
  for(const block of F.bins()){
   if(block.id!==3||block.current.distanceToPoint(c)>reach)continue
   for(let k=block.start;k<block.end;k++){
    const j=offsets[k],x=P[j]-c.x,y=P[j+1]-c.y,z=P[j+2]-c.z
    const t=x*axis.x+y*axis.y+z*axis.z
    if(Math.abs(t)>limit+.5*r)continue
    const rr=x*x+y*y+z*z-t*t
    if(rr>wide*wide)continue
    const load=footSoft(wide*wide,narrow*narrow,rr),center=8+8*t/limit
    for(let l=Math.max(0,Math.ceil(center-2.35));l<=Math.min(16,center+2.35);l++){
     lane[l]=Math.max(lane[l],load*footSoft(2.35,.48,Math.abs(l-center)))
    }
   }
  }
  if(lane[8]<.02)return
  let shift=0,best=lane[8],sum=0
  for(let j=0;j<17;j++){
   const f=j*.125-1
   if(f*limit< -h.before||f*limit>h.after)continue
   const score=lane[j]+f*f*.19,weight=Math.exp(-score*27)
   sum+=weight;shift+=weight*f;best=Math.min(best,score)
  }
  c.addScaledVector(axis,limit*shift/sum*footSoft(.02,.43,lane[8]-best))
 }
 function basis(a,h,to,other){
  const {c,axis,u,v}=h
  h.lead=0
  h.rise=0
  if(axis.lengthSq()<.5){
   if(other?.axis.lengthSq()>.5)axis.copy(other.axis).projectOnPlane(to)
   if(axis.lengthSq()<.05)axis.crossVectors(a.normal,to)
   if(axis.lengthSq()<.05)axis.copy(Math.abs(to.z)<.88?up:front).projectOnPlane(to)
  }
  axis.normalize()
  if(h.contact&&!a.neck&&other&&!other.contact){
   // Both exits follow the exposed side of the limb. A prop pulled
   // well underneath can pass below instead. A small dead band keeps
   // surface jitter from repeatedly flipping the route.
   const clearance=Math.max(22,h.r*1.6)
   h.side=c.z-other.c.z>clearance*(h.side===-1?.82:1.12)?-1:1
   h.rise=footSoft(1.5*h.r,4*h.r,c.distanceTo(other.c))
   h.tip=h.r*Math.max(0,to.dot(axis))
  }else h.side=1
  const along=other?Math.abs(to.dot(axis)):0
  if(other)u.copy(to).addScaledVector(up,1.38*h.rise*h.side).projectOnPlane(axis)
  if(!other||u.lengthSq()<.003)u.subVectors(a.pos,c).projectOnPlane(axis)
  if(u.lengthSq()<.001)u.copy(Math.abs(axis.z)<.88?up:front).projectOnPlane(axis)
  u.normalize()
  v.crossVectors(axis,u).normalize()
  h.closed=!other||a.neck
  // Increase the wrap when a strand leaves obliquely. Two closely
  // spaced exits hold a neck loop even when pulled almost lengthwise.
  h.gate=a.neck?.86:.85*along**2
  if(h.rise)h.gate=lerp(h.gate,.95,h.rise)
  h.open=other?Math.acos(h.gate):0
 }
 // A neighbouring finger may cover the entire top of a loop. Pick a
 // clear radial exit in the moving cross-section before routing the
 // two long strands. Check both sides of the opening together.
 const sectors=24,room=new Float32Array(sectors)
 const dx=Float64Array.from(room,(_,i)=>Math.cos(i*(2*Math.PI/sectors)))
 const dy=Float64Array.from(room,(_,i)=>Math.sin(i*(2*Math.PI/sectors)))
 function fingerExit(a,h,gauge){
  if(!a.pin||h.rise<.95)return
  const {c,r,axis,u,v}=h,F=patient.surfaceIndex,offsets=F.vertexOffsets
  const id=a.data.region,lane=gauge+.45*r+.39,reach=4.2*r
  room.fill(1)
  for(const block of F.bins()){
   if(block.id!==id||block.current.distanceToPoint(c)>reach)continue
   for(let k=block.start;k<block.end;k++){
    const i=offsets[k],x=P[i]-c.x,y=P[i+1]-c.y,z=P[i+2]-c.z
    if(x*x+y*y+z*z>reach*reach||Math.abs(x*axis.x+y*axis.y+z*axis.z)>lane)continue
    if(patient.precision.digitAt(id,i/3)===a.pin.op.f)continue
    const l=x*u.x+y*u.y+z*u.z,t=x*v.x+y*v.y+z*v.z
    for(let j=0;j<sectors;j++){
     const d=l*dx[j]+t*dy[j]
     if(d<.6*r)continue
     room[j]=Math.min(room[j],Math.abs(t*dx[j]-l*dy[j])/lane)
    }
   }
  }
  if(room[0]>.99)return
  let best=-Infinity,s=0
  for(let j=0;j<sectors;j++){
   const score=room[j]*2+dx[j]*.41+.33*(room[(j+1)%sectors]+room[(j+sectors-1)%sectors])
   if(score>best){best=score;s=j}
  }
  u.multiplyScalar(dx[s]).addScaledVector(v,dy[s])
  v.crossVectors(axis,u).normalize()
  h.lead=2.25*r
 }
 // Intersect the current skin with a slab as thick as the elastic.
 // Its supporting lines enclose the whole triangle, including long
 // edges with both endpoints outside the slab and the UV duplicates.
 function boundary(h,gauge,n){
  const {c,axis,u,v,r,open,contact}=h
  // Account for the obliquity of the contact slab under a moving chin.
  const angle=(2*Math.PI-2*open)/n,pad=gauge*Math.hypot(1,h.dip/r)+.085,range=(r*(h.aim?2.54:1.97)+1.25)**2
  for(let j=0;j<n+2;j++){
   const t=open+(j-.5)*angle
   cs[j]=Math.cos(t);sn[j]=Math.sin(t)
   support[j]=contact?r*.37:r
  }
  if(contact){
   const faces=contact.faces,base=c.dot(axis)
   function height(i){
    const t=P[i]*axis.x+P[i+1]*axis.y+P[i+2]*axis.z-base
    return h.dip?t-collarSlip(h,P[i]-c.x,P[i+1]-c.y,P[i+2]-c.z,t):t
   }
   function include(i,j,t){
    const x=P[i]+t*(P[j]-P[i])-c.x,y=P[i+1]+t*(P[j+1]-P[i+1])-c.y,z=P[i+2]+t*(P[j+2]-P[i+2])-c.z
    const a=x*u.x+y*u.y+z*u.z,b=x*v.x+y*v.y+z*v.z
    if(a*a+b*b>range)return
    for(let l=0;l<n+2;l++){
     const s=a*cs[l]+b*sn[l]
     if(s>support[l])support[l]=s
    }
   }
   function edge(i,j,a,b){
    if(a>=-pad&&a<=pad)include(i,i,0)
    if((a< -pad)!==(b< -pad))include(i,j,(-pad-a)/(b-a))
    if((a>pad)!==(b>pad))include(i,j,(pad-a)/(b-a))
   }
   for(let k=0;k<faces.length;k+=3){
    const i=faces[k],j=faces[k+1],l=faces[k+2]
    const a=height(i),b=height(j),d=height(l)
    if(Math.min(a,b,d)>pad||Math.max(a,b,d)<-pad)continue
    edge(i,j,a,b);edge(j,l,b,d);edge(l,i,d,a)
   }
  }
  for(let j=0;j<n+2;j++)support[j]+=pad
  return 1/Math.sin(angle)
 }
 function arc(h,gauge,start,closed){
  const n=closed?half:h.lead?turn-2:turn,stride=closed?2:1
  if(h.lead)start++
  const inv=boundary(h,gauge,n)
  for(let j=0;j<=(closed?n-1:n);j++){
   const dx=(support[j]*sn[j+1]-support[j+1]*sn[j])*inv
   const dy=(support[j+1]*cs[j]-support[j]*cs[j+1])*inv
   const p=path[start+stride*j]
   p.copy(h.c).addScaledVector(h.u,dx).addScaledVector(h.v,dy);p.fixed=true
   if(h.dip)p.addScaledVector(h.axis,collarSlip(h,p.x-h.c.x,p.y-h.c.y,p.z-h.c.z,0))
  }
  if(h.lead){
   // A pull towards the fingertip moves the two strands distally as
   // they clear the neighbouring digit. Keep the loop itself seated.
   path[start-1].copy(path[start]).addScaledVector(h.u,h.lead).addScaledVector(h.axis,h.tip)
   path[start+n+1].copy(path[start+n]).addScaledVector(h.u,h.lead).addScaledVector(h.axis,h.tip)
   path[start-1].fixed=path[start+n+1].fixed=true
  }
  if(closed)for(let i=1;i<size;i+=2){
   path[i].lerpVectors(path[i-1],path[(i+1)%size],.5)
   path[i].fixed=true
  }
 }
 // Find the taut path over intervening skin in each of the two
 // departure planes. Keep the outward envelope of the crossed parts
 // only. A disconnected hand above the string must not lift it.
 const bins=turn*4,high=new Float64Array(bins*36),low=new Float64Array(36),peak=low.slice()
 const bottom=high.slice(),profile=new Float64Array(bins)
 const roof=new Float64Array(turn+1),line=roof.slice(),stack=new Uint8Array(turn+1)
 // Cluster samples at the departures. The first contact may be only
 // one radius from the hoop even if the opposite pin is very far away.
 const fraction=Float64Array.from(roof,(_,i)=>.5-.5*Math.cos(Math.PI*i/turn))
 const X=new V(),Y=new V(),Z=new V(),m=new V(),e=new V(),lift=new V()
 // The least concave majorant lets the cable bridge space between
 // two contact ridges without following every wrinkle in between.
 function bridge(){
  let n=0
  for(let j=0;j<=turn;j++){
   while(n>1){
    const i=stack[n-2],k=stack[n-1]
    if((roof[k]-roof[i])*(fraction[j]-fraction[k])>(roof[j]-roof[k])*(fraction[k]-fraction[i]))break
    n--
   }
   stack[n++]=j
  }
  for(let j=1,k=1;j<turn;j++){
   if(j>stack[k])k++
   const i=stack[k-1],l=stack[k]
   line[j]=lerp(roof[i],roof[l],(fraction[j]-fraction[i])/(fraction[l]-fraction[i]))
  }
 }
 function join(start,A,B,gauge){
  const a=path[start],b=path[(start+turn)%size]
  const span=X.subVectors(b,a).length(),pad=gauge+.14
  X.normalize()
  Y.subVectors(a,A.c).projectOnPlane(X).normalize()
  temp.subVectors(b,B.c).projectOnPlane(X).normalize()
  Y.add(temp)
  // Facing normals can cancel on a steep pull. Continue on the side
  // of both exits, not radially through one of the two hosts.
  if(Y.lengthSq()<.003){
   Y.crossVectors(X,temp)
   if(Y.dot(B.v)<Y.dot(A.v))Y.negate()
  }
  if(Y.lengthSq()<.01)Y.copy(Math.abs(X.z)<.8?up:front).projectOnPlane(X)
  Y.normalize();Z.crossVectors(X,Y)
  lift.copy(Y)
  // A cord pulled across a body must clear the near side before it
  // can cross the crest. Use the dual basis to measure progress along
  // the chord and height along the (possibly oblique) escape direction.
  const betweenProps=!A.contact&&!B.contact
  const rise=betweenProps?1:A.rise||B.rise
  if(rise){
   if(betweenProps)temp.copy(up)
   else temp.copy(X).projectOnPlane(up).normalize().multiplyScalar(A.rise?-.29:.29)
    .addScaledVector(up,(A.rise?A:B).side).normalize()
   temp.lerp(Y,1-rise).normalize()
   const dot=temp.dot(X)
   if(Math.abs(dot)<.994&&temp.lengthSq()>.99){
    lift.copy(temp)
    Z.crossVectors(X,lift).normalize()
    const inv=1/(1-dot*dot)
    Y.copy(lift).addScaledVector(X,-dot).multiplyScalar(inv)
    X.addScaledVector(lift,-dot).multiplyScalar(inv)
   }
  }
  high.fill(-Infinity);bottom.fill(Infinity);peak.fill(-Infinity);low.fill(Infinity)
  roof.fill(0);line.fill(0);profile.fill(-Infinity)
  const index=patient.surfaceIndex,F=index.triangles,origin=a.dot(Z),limit=Math.min(85,span*.95+5)
  const count=2/Math.max(span,.01)
  const margin=rise&&lift.z<-.6?Math.max(pad,9):pad
  const extent=v=>Math.abs(e.x*v.x)+Math.abs(e.y*v.y)+Math.abs(e.z*v.z)
  const plane=i=>P[i]*Z.x+P[i+1]*Z.y+P[i+2]*Z.z-origin
  let id
  function add(i,j,t){
   const x=P[i]+t*(P[j]-P[i])-a.x,y=P[i+1]+t*(P[j+1]-P[i+1])-a.y,z=P[i+2]+t*(P[j+2]-P[i+2])-a.z
   const s=x*X.x+y*X.y+z*X.z
   if(s<=0||s>=span)return
   const h=x*Y.x+y*Y.y+z*Y.z
   if(h>limit)return
   if(h<low[id])low[id]=h
   if(h>peak[id])peak[id]=h
   const k=id*bins+Math.min(bins-1,Math.floor(Math.acos(1-s*count)*(bins/Math.PI)))
   if(h>high[k])high[k]=h
   if(h<bottom[k])bottom[k]=h
  }
  function edge(i,j,d,f){
   if(Math.abs(d)<=pad)add(i,i,0)
   if((d< -pad)!==(f< -pad))add(i,j,(-pad-d)/(f-d))
   if((d>pad)!==(f>pad))add(i,j,(pad-d)/(f-d))
  }
  for(const block of index.bins()){
   const box=block.current
   box.getCenter(m).sub(a);box.getSize(e).multiplyScalar(.5)
   if(Math.abs(m.dot(Z))>pad+extent(Z)||Math.abs(m.dot(X)-span*.5)>span*.5+extent(X))continue
   if(m.dot(Y)+extent(Y)<-Math.max(pad*2,margin)||m.dot(Y)-extent(Y)>limit)continue
   for(const k of block.list){
    const i=3*F[k],j=3*F[k+1],l=3*F[k+2]
    const u=plane(i),v=plane(j),w=plane(l)
    if(Math.min(u,v,w)>pad||Math.max(u,v,w)<-pad)continue
    id=block.id
    if(id===0&&patient.locks.field[F[k]]>0)continue
    if(id===1||id===2||id===5||id===6){
     // One hand can have digits on both sides of a short run.
     // Do not wrap all five because a single one crossed the run.
     const f=patient.precision.digitAt(id,F[k]),y=bind[i+1]
     const link=f>=0?3+f:y<joints[id][1]?0:y<joints[id][2]?1:2
     id=4+8*(id<3?id-1:id-3)+link
    }
    edge(i,j,u,v);edge(j,l,v,w);edge(l,i,w,u)
   }
  }
  // In a narrow gap a much larger object can bear on the outside
  // of both anchors. The short run presses into that bearing surface,
  // it should not instantly jump over the far side of the object.
  for(let r=0;r<low.length;r++)if(peak[r]>Math.max(.44*span,-low[r]*2.25+pad*2)&&
   (low[r]>-5.2||peak[r]>.68*span))low[r]=Infinity
  // Lifting the cable over one surface may make it hit another one
  // that was clear of the original chord. Reuse the measured slices
  // for these contacts. No further mesh traversals are needed.
  for(let pass=0;pass<3;pass++){
   let lifted=false
   for(let r=0;r<low.length;r++){
    if(low[r]===Infinity)continue
    const base=r*bins
    if(low[r]>pad){
     if(!pass)continue
     let hit=false
     for(let j=0;j<bins;j++){
      const k=j>>2,x=line[k],y=line[k+1]
      if(bottom[base+j]<=Math.max(x,y)+pad&&high[base+j]>=Math.min(x,y)-pad){hit=true;break}
     }
     if(!hit)continue
    }
    low[r]=Infinity
    for(let j=0;j<bins;j++){
     const h=high[base+j]+pad
     if(h<=profile[j])continue
     profile[j]=h
     if(h<=0)continue
     const k=j>>2
     if(k)roof[k]=Math.max(roof[k],h)
     if(k+1<turn)roof[k+1]=Math.max(roof[k+1],h)
     lifted=true
    }
   }
   if(!lifted)break
   bridge()
  }
  for(let j=1;j<turn;j++){
   const p=path[start+j]
   p.lerpVectors(a,b,fraction[j]).addScaledVector(lift,line[j])
   let top=-Infinity
   for(let s=4*(j-1);s<4*(j+1);s++)top=Math.max(top,profile[s])
   p.fixed=top>line[j]-margin
  }
 }
 // Compare against the last full solve, never against the last render.
 // Slow drift therefore cannot accumulate unnoticed. Include entering
 // skin blocks and every deflected span, not just the two anchor points.
 function unchanged(row,A,B,gauge,load){
  const g=row.cable,c=row.cache,F=patient.surfaceIndex
  if(!g?.fitted||!c||c.version!==F.version||c.a!==A||c.b!==B||
    Math.abs(gauge-g.radius)>.0005||Math.abs(load-c.load)>.001)return false
  if(c.left.distanceToSquared(A.c)>.0004||c.right.distanceToSquared(B.c)>.0004||
     A.axis.dot(c.start)<.999999||B.axis.dot(c.end)<.999999)return false
  for(let i=0;i<size;i++)if(temp.fromArray(c.points,i*3).distanceToSquared(g.points[i])>.0009)return false
  let j=0
  for(const block of F.bins()){
   const b=block.current
   if(!c.box.intersectsBox(b))continue
   if(c.bounds[j++]!==block.start||temp.fromArray(c.bounds,j).distanceToSquared(b.min)>.0016||
      temp.fromArray(c.bounds,j+3).distanceToSquared(b.max)>.0016)return false
   j+=6
  }
  if(j!==c.count)return false
  row.seat?.apply()
  return true
 }
 function capture(row,A,B,load){
  const g=row.cable,c=row.cache??={box:new T.Box3(),bounds:[],start:new V(),end:new V(),
   left:new V(),right:new V(),points:new Float32Array(3*size)}
  c.version=patient.surfaceIndex.version;c.load=load;c.a=A;c.b=B
  c.start.copy(A.axis);c.end.copy(B.axis);c.left.copy(A.c);c.right.copy(B.c)
  for(let i=0;i<size;i++)g.points[i].toArray(c.points,i*3)
  c.box.min.set(g.x0-9,g.y0-9,g.z0-9);c.box.max.set(g.x1+9,g.y1+9,g.z1+9)
  let j=0
  for(const b of patient.surfaceIndex.bins())if(c.box.intersectsBox(b.current)){
   c.bounds[j++]=b.start
   b.current.min.toArray(c.bounds,j);b.current.max.toArray(c.bounds,j+3);j+=6
  }
  c.count=j
 }
 return row=>{
  const {a,b}=row,A=frame(a),B=b?frame(b):A
  const gauge=clamp(Math.min(A.r,B.r)*.135,.47,1.31)/(1+row.tension*.28)
  if(b||a.pin)patient.surfaceIndex.updateBounds()
  if(b){slip(a,A,gauge);slip(b,B,gauge)}
  D.subVectors(B.c,A.c).normalize()
  basis(a,A,D,b&&B)
  if(b){
   basis(b,B,D.negate(),A)
   fingerExit(a,A,gauge);fingerExit(b,B,gauge)
   if(B.v.dot(A.v)>0)B.v.negate()
  }
  const load=row.tension*(.47+.53*(row.data.strength??65)*.01)
  A.contact?.press(A.c,A.axis,A.r,gauge,load,A.u,false,1,A)
  if(b)B.contact?.press(B.c,B.axis,B.r,gauge,load,B.u,false,1,B)
  if((b||a.pin)&&unchanged(row,A,B,gauge,load))return row.cable
  arc(A,gauge,0,!b)
  if(b){
   arc(B,gauge,half,false)
   join(turn,A,B,gauge);join(half+turn,B,A,gauge)
  }
  const cable=elastic.fit(row,path,A.axis,gauge,A.c,B.c,A.r,B.r,true)
  if(b||a.pin){seat(cable);capture(row,A,B,load)}
  return cable
 }
}

// A loop around a finger can be sandwiched against the next finger
// or a supporting thigh. In that case there is no open route for the
// band. Give just the contacting skin a reversible normal displacement.
function makeBandSeat(T,patient,layers){
 const F=patient.surfaceIndex,{position,normal,section}=patient.mesh.geometry.attributes
 const P=position.array,N=normal.array,R=patient.sections.regionAt
 const box=new T.Box3(),fine=new T.Box3(),ids=[],near=[],patches=[]
 const ray=new T.Ray(),triangle=new T.Triangle(),q=new T.Vector3(),surface=new T.Vector3()
 const n=new T.Vector3(),at=new T.Vector3()
 let relief
 // Only test skin triangles already under pressure. For a disjoint
 // segment/triangle pair the closest feature is a segment endpoint
 // against the face, or the segment against a triangle edge.
 function clearance(g,e,tri){
  const radius=e.r*1.16
  let best=radius*radius
  function check(p,t){
   const d=p.distanceToSquared(t)
   if(d>=best)return
   best=d;at.copy(t);n.subVectors(p,t)
  }
  function edge(a,b){
   if(ray.distanceSqToSegment(a,b,q,surface)<best&&q.distanceToSquared(e.a)<=e.l2)check(q,surface)
  }
  check(e.a,tri.closestPointToPoint(e.a,surface))
  check(e.b,tri.closestPointToPoint(e.b,surface))
  ray.origin.copy(e.a);ray.direction.subVectors(e.b,e.a).normalize()
  edge(tri.a,tri.b);edge(tri.b,tri.c);edge(tri.c,tri.a)
  if(best>=radius*radius||best<1e-10)return
  n.normalize()
  function clip(p){
   const gap=n.dot(q.subVectors(p,at))
   if(gap<radius)g.planes.push(p.k,n.x,n.y,n.z,Math.max(.01,gap-.014))
  }
  clip(e.a);clip(e.b)
 }
 function fitEdges(g){
  const ix=F.triangles,tri=triangle
  for(let j=0;j<patches.length;j+=3){
   const block=patches[j],start=patches[j+1],mask=patches[j+2]
   for(const k of block.list){
    const u=ix[k],v=ix[k+1],w=ix[k+2]
    if(!relief[u]&&!relief[v]&&!relief[w])continue
    tri.a.fromArray(P,3*u);tri.b.fromArray(P,3*v);tri.c.fromArray(P,3*w)
    fine.makeEmpty().expandByPoint(tri.a).expandByPoint(tri.b).expandByPoint(tri.c)
    fine.expandByScalar(g.radius*.16)
    for(let m=mask;m;m&=m-1){
     const e=g.spans[start+31-Math.clz32(m&-m)]
     if(e.x1<fine.min.x||e.x0>fine.max.x||e.y1<fine.min.y||e.y0>fine.max.y||e.z1<fine.min.z||e.z0>fine.max.z)continue
     clearance(g,e,tri)
    }
   }
  }
  patches.length=0
 }
 return g=>{
  const locations=F.vertexOffsets,blocks=F.bins(),{row,spans,radius}=g
  // A thin loop around a digit barely displaces a second, coarser
  // surface. A deep stamp there can pull fabric into a free span.
  const trunkDepth=Math.min(5.7,8*radius**3)
  relief??=new Float32Array(position.count)
  let count=0
  box.min.set(g.x0-7,g.y0-7,g.z0-7);box.max.set(g.x1+7,g.y1+7,g.z1+7)
  for(const b of blocks)if(box.intersectsBox(b.current))near[count++]=b
  near.length=count
  for(let index=0;index<spans.length;index+=6){
   box.makeEmpty()
   for(let i=index;i<index+6;i++)box.expandByPoint(spans[i].a)
   box.expandByPoint(spans[index+5].b)
   fine.copy(box).expandByScalar(.96+radius)
   box.expandByScalar(6.5+radius)
   for(const block of near){
    if(!box.intersectsBox(block.current))continue
    let mask=0
    for(let k=block.start;k<block.end;k++){
     const j=locations[k],i=j/3
     const px=P[j],py=P[j+1],pz=P[j+2]
     if(px<box.min.x||px>box.max.x||py<box.min.y||py>box.max.y||pz<box.min.z||pz>box.max.z)continue
     if(section.array[4*i+3]>.5)continue
     const id=R[i]
     if(id===0&&patient.locks.field[i]>0)continue
     const small=patient.precision.digitAt(id,i)>=0
     if(small&&(px<fine.min.x||px>fine.max.x||py<fine.min.y||py>fine.max.y||pz<fine.min.z||pz>fine.max.z))continue
     const depth=small?.55:id===3?trunkDepth:4.25+radius
     const width=small?radius+.84:radius+(id===3?4.75:4.15)
     for(let l=index;l<index+6;l++){
      const e=spans[l],p=e.a
      const x=px-p.x,y=py-p.y,z=pz-p.z
      const f=clamp((x*e.x+y*e.y+z*e.z)/(e.l2||1),0,1)
      const dx=x-f*e.x,dy=y-f*e.y,dz=z-f*e.z
      const dist=dx*dx+dy*dy+dz*dz
      if(dist>depth*depth+width*width)continue
      const h=dx*N[j]+dy*N[j+1]+dz*N[j+2]
      if(h< -radius||h>depth)continue
      const lateral=(dist-h*h)/(width*width)
      if(lateral>=1)continue
      const push=Math.min(depth,h+radius*(small?1.21:1.32))*footSoft(1,.28,lateral)*footSoft(depth,.72*depth,h)
      if(push>.12*radius)mask|=1<<(l-index)
      if(push<=relief[i])continue
      if(!relief[i])ids.push(i)
      relief[i]=push
     }
    }
    if(mask)patches.push(block,index,mask)
   }
  }
  const patch=row.seat??={n:0,saved:[],active:false,
   apply(){
    if(!this.n||this.active)return
    const s=this.saved
    for(let k=0;k<this.n;k+=5){
     const j=s[k],r=s[k+1]
     s[k+2]=P[j];s[k+3]=P[j+1];s[k+4]=P[j+2]
     P[j]-=N[j]*r;P[j+1]-=N[j+1]*r;P[j+2]-=N[j+2]*r
    }
    this.active=true;layers.remember(this)
   },
   revert(){
    const s=this.saved
    for(let k=0;k<this.n;k+=5){
     const j=s[k]
     P[j]=s[k+2];P[j+1]=s[k+3];P[j+2]=s[k+4]
    }
    this.active=false
   }
  }
  if(!patch.active){
   patch.n=0
   for(const i of ids){
    patch.saved[patch.n]=3*i;patch.saved[patch.n+1]=relief[i];patch.n+=5
   }
   patch.apply()
  }
  fitEdges(g)
  for(const i of ids)relief[i]=0
  ids.length=0
 }
}
