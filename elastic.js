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
   reaction:new V(),settled:false,contacts:0,travel:0,peak:0}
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
    p.z=Math.max(p.z,floor+g.radius)
   }
   if(!candidates.length)break
   for(const v of g.spans){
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
 function fit(row,path,axis,gauge,A,C,r,h){
  const g=row.cable||cable(row),points=g.points,n=path.length
  let total=0
  for(let i=0;i<n;i++){
   total+=path[i].distanceTo(path[(i+1)%n]);lengths[i+1]=total
  }
  const span=A.distanceTo(C),reset=!g.settled||g.normal.dot(axis)<.04
  let shifted=reset||g.radius!==gauge
  g.normal.copy(axis);g.radius=gauge;g.length=total
  g.give=clamp(3+span*.29,3.24,28)
  g.slack=(1-row.tension)*footSoft(4,27,span)
  const lo=Math.max(1,r+gauge),hi=Math.max(1,h+gauge)
  for(let i=0,k=0;i<size;i++){
   const p=points[i],s=i*total/size
   while(k<n-1&&s>lengths[k+1])k++
   tmp.lerpVectors(path[k],path[(k+1)%n],(s-lengths[k])/Math.max(.00001,lengths[k+1]-lengths[k]))
   shift.subVectors(tmp,p.home)
   if(shift.lengthSq()>1e-9)shifted=true
   if(reset||shift.lengthSq()>1600){
    p.copy(tmp);p.speed.setScalar(0)
   }else{
    p.add(shift)
    // Residual inertia about the moving resting path. An exactly
    // repeated render does not advance gravity or inject momentum.
    if(shift.lengthSq()>.0001)p.speed.addScaledVector(shift,-.041*p.weight).clampLength(0,2.5)
   }
   p.home.copy(tmp)
   p.weight=.12+.88*footSoft(0,Math.min(5,.23*span+.81),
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
  attr.needsUpdate=true;updateSurfaceNormals(geometry)
 }
 return {size,step,fit,draw,stats}
}
