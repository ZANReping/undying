// A flexible centreline drives the original, closed intestinal surface.
// All simulation coordinates are local to the bed (+Y downwards, +Z up).
function isVisceralTube(part){return !!part.wall}

function makeIntestinalCord(T,a,shadow){
 const area=a.bench?{x0:22,x1:605,y0:22,y1:600}:wardLoose
 const {part,mesh,key}=a,w=part.wall,{rings,first,sides}=w
 const V=T.Vector3,Q=T.Quaternion
 const bowel=key==='bowel',colon=key==='colon'
 const spacing=bowel?3.24:colon?3.79:2.24
 const end=Math.ceil(w.length/spacing),n=end+1,last=rings-1,cap=first+sides*rings,stop=cap+w.lip*sides
 const geo=mesh.geometry,attr=geo.attributes.position,pos=attr.array,rest=geo.attributes.tissueHome.array
 const fill=(count,make)=>Array.from({length:count},make)
 const vectors=count=>fill(count,()=>new V())
 const coords=vectors(n),prior=vectors(n),velocity=vectors(n),start=vectors(n)
 const contacts=new Float32Array(n),priorContacts=new Float32Array(n)
 const r=new Float32Array(n),length=new Float32Array(n),arc=new Float32Array(n)
 const press=new Float32Array(n),bed=new Float32Array(n),load=new Float32Array(n)
 const room=new Float32Array(n),inertia=new Float32Array(n),carry=new Float32Array(n)
 const axis=new V(0,0,1),tangent=new V(),tmp=new V(),next=new V(),slope=new V()
 const turn=new Q(),frame=new Q(),seed=new Q()
 const inv=fill(rings,()=>new Q()),offsets=new Float32Array(rest.length)
 const centers=vectors(rings),tangents=vectors(rings)
 const soft=part.response.give
 let active=false,dirty=false,ref=0,anchor=0,backup=null,quiet=0,age=0
 let nearby=[]
 // Non-consecutive folds nearly touch in the resting mesh. Use the
 // cyclic ring IDs even when the two strands are millimetres apart.
 function index(vertex){
  if(vertex>=cap&&vertex<=stop)return last
  if(vertex>stop||vertex<first)return 0
  return Math.floor((vertex-first)/sides)
 }
 function along(v,out){
  const i=Math.min(last-1,Math.floor(v))
  return out.fromArray(w.axis,i*3).lerp(next.fromArray(w.axis,i*3+3),v-i)
 }
 function prepare(){
  const scale=a.baseScale,width=(scale.x+scale.y+scale.z)/3
  for(let j=0;j<rings;j++)centers[j].fromArray(w.axis,3*j).multiply(scale)
  // Rotation-minimising material frames. Perfectly straight segments
  // have no Frenet normal, so transport the last normal across them.
  frame.identity();slope.copy(axis)
  for(let j=0;j<rings;j++){
   tangent.subVectors(centers[Math.min(j+1,last)],centers[Math.max(0,j-1)]).normalize()
   frame.premultiply(turn.setFromUnitVectors(slope,tangent)).normalize()
   slope.copy(tangent);inv[j].copy(frame).invert()
  }
  for(let k=0;k<rest.length;k+=3){
   const i=index(k/3)
   tmp.fromArray(rest,k).multiply(scale).sub(centers[i]).applyQuaternion(inv[i]).toArray(offsets,k)
  }
  for(let i=0;i<n;i++){
   const phase=i*last/end,u=Math.round(phase)
   along(phase,start[i]).multiply(scale)
   // Radius averaged over one small fold, with yielding contact skin.
   let sum=0
   for(let d=-2;d<=2;d++)sum+=w.radius[clamp(u+d,0,last)]
   r[i]=width*sum*.2*(colon?.967:.957)
   if(i){
    const dist=start[i].distanceTo(start[i-1])
    length[i]=clamp(dist,spacing*.77,spacing*1.12)
    arc[i]=arc[i-1]+length[i]
   }
  }
 }
 function unroll(){
  prepare()
  const wide=1+.36*a.compression
  for(let i=0;i<n;i++){
   const x=coords[i].copy(start[i]).applyQuaternion(mesh.quaternion)
   x.x*=wide;x.y*=wide;x.z*=1-a.compression;x.add(a.p)
   velocity[i].copy(a.velocity);press[i]=a.compression
  }
  active=true;dirty=true;quiet=age=0
 }
 function identity(){
  a.compression=a.compressionV=0;a.projected=-1
  mesh.scale.setScalar(1);mesh.quaternion.identity()
 }
 function setRef(i){
  const j=clamp(Math.round(i),0,last)
  if(active&&ref!==j)transport(ref,j,seed)
  ref=j
 }
 function begin(h,op,contact){
  const saved=active
  backup=saved?{anchor,ref,seed:seed.clone(),coordinates:coords.map(p=>p.clone()),
   speed:velocity.map(p=>p.clone()),press:press.slice(),age,quiet}:null
  const tip=contact?new V(contact.x,-contact.y,contact.z):a.p.clone()
  const local=tip.clone().sub(a.p)
  if(!saved){
   const wide=1+.36*a.compression
   local.x/=wide;local.y/=wide;local.z/=1-a.compression
   local.applyQuaternion(h.rot.clone().invert()).divide(a.baseScale)
  }
  const hit=visceralContact(T,h.free?attr:part.mesh.geometry.attributes.position,op.face,local)
  if(!saved)unroll()
  let u
  if(hit)u=hit.w.x*index(hit.a)+hit.w.y*index(hit.b)+hit.w.z*index(hit.c)
  else if(op.face)u=(index(op.face.a)+index(op.face.b)+index(op.face.c))/3
  else{
   let best=Infinity
   for(let i=0;i<n;i++){
    const d=coords[i].distanceToSquared(tip)
    if(d<best){best=d;u=i*last/end}
   }
  }
  if(saved)setRef(u)
  else{
   ref=clamp(Math.round(u),0,last)
   seed.copy(inv[ref]).invert().premultiply(h.rot)
  }
  anchor=clamp(Math.round(u*end/last),0,end)
  for(let i=0;i<n;i++){
   start[i].copy(coords[i])
   inertia[i]=Math.exp(-Math.abs(arc[i]-arc[anchor])/(op.fine?7.3:12.1))
  }
  const delta=tip.clone().sub(coords[anchor])
  h.pin={hit,tip,target:tip.clone(),goal:coords[anchor].clone(),offset:null,roll:0,
   radial:delta.applyQuaternion(turn.copy(seed).invert()),point:new V(),fine:!!op.fine}
  quiet=age=0
  // Do not move a mesh just because a pointer touched it. The aperture
  // can still cancel the gesture before the first real displacement.
 }
 function target(h,motion,lift,roll,offset){
  const q=h.pin,p=q.target.copy(q.tip)
  p.x=clamp(p.x+motion.x,area.x0,area.x1);p.y=clamp(p.y-motion.y,area.y0,area.y1)
  p.z=clamp(p.z+motion.z+lift,wardFloorZ,wardCeilingZ)
  q.offset=offset
  if(roll&&roll!==q.roll||!roll&&q.roll){
   const d=(roll||0)-q.roll
   q.roll=roll||0
   for(let i=0;i<n;i++){
    const t=d*(.16+.84*inertia[i]),c=Math.cos(t),s=Math.sin(t)
    const x=coords[i].x-coords[anchor].x,y=coords[i].y-coords[anchor].y
    coords[i].x+=x*(c-1)-y*s;coords[i].y+=x*s+y*(c-1)
   }
   seed.premultiply(turn.setFromAxisAngle(axis,d))
  }
  q.goal.copy(q.target).sub(tmp.copy(q.radial).applyQuaternion(seed))
 }
 // Support is evaluated along the tube, never against the old convex
 // hull. Two ends can hang off opposite sides of the bed independently.
 function support(i,sweep,at=coords[i]){
  const {x,y,z}=at,d=r[i],top=sweep?Math.max(z,prior[i].z):z
  if(shadow.bench)return d
  let high=(belowBed(x,y,top)?wardFloorZ:mattressZ)+d
  if(simulation.skin){
   high=Math.max(high,simulation.skin.pad(x,y,top,d))
   if(y<151||neckJoint.mark||trunk.upper.y)high=Math.max(high,simulation.skin.skullPad(x,y,top,d))
  }
  return Math.max(high,simulation.fixtures?.support(x,y,top,d)??-Infinity)
 }
 // At a vertical edge the nearest separating motion is horizontal.
 // Reprojecting a side contact onto the very top of the arm injects
 // energy into the whole strand whenever it crosses the silhouette.
 function limbs(check=false){
  if(shadow.bench)return false
  for(let i=0;i<n;i++){
   if(!check&&(!carry[i]||!load[i]))continue
   const p=coords[i],d=r[i]
   for(let j=0;j<simulation.limbCount;j++){
    const g=simulation.groups[j]
    if(g.off||!Number.isFinite(g.x0)||p.x<g.x0-d||p.x>g.x1+d||p.y<g.y0-d||p.y>g.y1+d||
       p.z<g.z0-d||p.z>g.z1+d)continue
    for(const v of g.spans){
     if(!v.r)continue
     const R=v.r+d,x=p.x-v.a.x,y=p.y-v.a.y,z=p.z-v.a.z
     const t=v.l2>1e-7?clamp((x*v.x+y*v.y+z*v.z)/v.l2,0,1):0
     const u=x-t*v.x,b=y-t*v.y,c=z-t*v.z,l=u*u+b*b+c*c
     if(l>=R*R||l<1e-10)continue
     if(check){if(l<(R-.54)**2)return true;continue}
     const inv=1/Math.sqrt(l),k=(R*inv-1)*load[i]
     p.x+=k*u;p.y+=k*b;p.z+=k*c
     contacts[i]=Math.max(contacts[i],c*inv)
    }
   }
  }
  return false
 }
 function edge(i,h,preview){
  const p=coords[i],old=prior[i]
  let z=support(i,true)
  if(preview||load[i]<1||h&&i===anchor||z<=p.z+.72)return z
  // Choose a point along the swept path on the near side of a steep
  // seam. The solver can still climb it if an external force lifts it.
  const dz=old.z-p.z,top=Math.max(p.z+.48,old.z+.32)
  if(z<=top||support(i,false,old)>top)return z
  const dx=p.x-old.x,dy=p.y-old.y
  if(dx*dx+dy*dy<1e-10)return z
  let lo=0,hi=1
  for(let j=0;j<5;j++){
   const t=(lo+hi)*.5
   tmp.set(old.x+t*dx,old.y+t*dy,p.z+t*dz)
   if(support(i,true,tmp)>top)hi=t
   else lo=t
  }
  p.x=old.x+lo*dx;p.y=old.y+lo*dy
  return support(i,true)
 }
 function limits(h,preview){
  const f=!h||h.free?1:h.level
  for(let i=0;i<n;i++){
   const far=Math.min(1,Math.abs(arc[i]-arc[anchor])/82)
   const free=f>=1?1:footSoft(.016+.31*far,.55+.45*far,f)
   load[i]=free
   const floor=room[i]=edge(i,h,preview)
   bed[i]=lerp(Math.min(start[i].z-.25,floor),floor,free)
   carry[i]=i===anchor&&h?0:.17+.83*free
  }
 }
 function barriers(){
  for(let i=0;i<n;i++){
   const p=coords[i]
   p.x=clamp(p.x,area.x0,area.x1);p.y=clamp(p.y,area.y0,area.y1)
   p.z=clamp(p.z,bed[i],wardPoseZ)
  }
 }
 function separate(i,j,lo,hi,strength){
  const p=coords[i],q=coords[j],x=q.x-p.x,y=q.y-p.y,z=q.z-p.z
  const d=x*x+y*y+z*z
  if(d>=lo*lo&&d<=hi*hi)return
  const sum=carry[i]+carry[j]
  if(!sum||d<1e-10)return
  const k=strength*(1-(d<lo*lo?lo:hi)/Math.sqrt(d))/sum
  const a=carry[i]*k,b=carry[j]*k
  p.x+=a*x;p.y+=a*y;p.z+=a*z
  q.x-=b*x;q.y-=b*y;q.z-=b*z
 }
 function knots(strength){
  // Adjacent rings share a bend constraint. For separate folds test a
  // cheap slab first; the wide-phase loop is bounded by the recipe.
  for(let i=0;i<n-3;i++){
   const p=coords[i],rad=r[i]
   for(let j=i+3;j<n;j++){
    const q=coords[j],d=rad+r[j]
    if(Math.abs(p.x-q.x)>d||Math.abs(p.y-q.y)>d||Math.abs(p.z-q.z)>d)continue
    separate(i,j,d,Infinity,strength*Math.min(load[i],load[j]))
   }
  }
 }
 function obstacles(others){
  for(const b of others){
   if(b===a)continue
   const cord=b.cord?.enabled?b.cord:null
   for(let i=0;i<n;i++){
    if(!carry[i]||!load[i])continue
    const p=coords[i]
    if(cord){
     const points=cord.coords,radius=cord.radii
     for(let j=0;j<points.length;j++){
      const q=points[j],d=radius[j]+r[i]
      if(Math.abs(q.x-p.x)>d||Math.abs(q.y-p.y)>d||Math.abs(q.z-p.z)>d)continue
      const l=tmp.subVectors(p,q).length()
      if(l>1e-6&&l<d)p.addScaledVector(tmp,load[i]*(d/l-1)*(b.rest?.93:.46))
     }
    }else{
     if(Math.abs(b.p.x-p.x)>b.reach+r[i]||Math.abs(b.p.y-p.y)>b.reach+r[i])continue
     // Anisotropic support in the item's own principal axes. A kidney
     // and a broad liver should deflect an approaching loop differently.
     const e=b.extent,scale=b.mesh.scale
     tmp.subVectors(p,b.p).sub(b.com).applyQuaternion(turn.copy(b.mesh.quaternion).invert())
     const rx=r[i]+(b.part.eye?b.radius:.866*e.x*scale.x)
     const ry=r[i]+(b.part.eye?b.radius:.866*e.y*scale.y)
     const rz=r[i]+(b.part.eye?b.radius:.866*e.z*scale.z)
     const u=tmp.x/rx,v=tmp.y/ry,w=tmp.z/rz,d=u*u+v*v+w*w
     if(d<1&&d>.000001)p.addScaledVector(tmp.applyQuaternion(b.mesh.quaternion),load[i]*(1/Math.sqrt(d)-1)*.86)
    }
   }
  }
 }

 // Shock propagation from a point grip. A quick pointer event can skip
 // several frames. Limit extension from that point outwards, leaving
 // slack distal loops and both free ends untouched wherever possible.
 function tension(i,j,ratio){
  const p=coords[i],q=coords[j],max=length[Math.max(i,j)]*ratio
  const d=tmp.subVectors(q,p).lengthSq()
  if(d>max*max)q.copy(p).addScaledVector(tmp,max/Math.sqrt(d))
 }
 function solve(h,others,preview){
  const k=visceralSoftness(),soften=clamp(.5+(soft-.76)*1.08+.55*(k-1),0,1)
  const bend=(colon?.917:bowel?.842:.901)-.067*soften
  const max=1.014+.051*soften
  if(h){
   const pin=h.pin
   pin.goal.copy(pin.target).sub(tmp.copy(pin.radial).applyQuaternion(seed))
   const shift=next.subVectors(pin.goal,coords[anchor]),size=shift.length()
   if(size>0){
    // Preserve fine local drags. Larger displacements progressively
    // engage the adjoining arc instead of stretching a single triangle.
    for(let i=0;i<n;i++){
     const d=Math.abs(arc[i]-arc[anchor])
     const factor=Math.max(inertia[i]*.52,1-d*(pin.fine?.98:.79)/(size+.001))
     coords[i].addScaledVector(shift,factor)
    }
   }
  }
  limits(h,preview)
  priorContacts.set(contacts);contacts.fill(0)
  if(h){
   const p=coords[anchor].copy(h.pin.goal)
   p.z=Math.max(bed[anchor],p.z)
   if(!h.free&&h.level<1){
    for(let i=0;i<n;i++)if(i!==anchor){
     const pull=(1-load[i])*(1-inertia[i])
     coords[i].lerp(start[i],pull*(preview?.88:.46))
    }
   }
   for(let i=anchor+1;i<n;i++)tension(i-1,i,1.116)
   for(let i=anchor-1;i>=0;i--)tension(i+1,i,1.116)
  }
  barriers()
  const rounds=preview?12:h?8:7
  for(let pass=0;pass<rounds;pass++){
   if(pass%3===1)knots(.86)
   if(pass%2===0)limbs()
   if(others.length>1&&(pass===2||pass===rounds-2))obstacles(others)
   for(let j=1;j<end;j++){
    const i=pass&1?n-1-j:j
    const span=length[i]+length[i+1]
    const free=Math.min(load[i-1],load[i+1])
    if(!free)continue
    // A weak bending moment rounds the tube. The separate hard limit
    // protects the inside of a turn against collapsed or inverted rings.
    separate(i-1,i+1,span*.993,Infinity,(.003+.021*(1-soften))*free)
    separate(i-1,i+1,span*bend,Infinity,.74*free)
   }
   for(let j=1;j<n;j++){
    const i=pass&1?n-j:j,d=length[i]
    separate(i-1,i,d*.985,d*1.002,.96)
   }
   barriers()
  }
  if(h){
   for(let i=anchor+1;i<n;i++)tension(i-1,i,max)
   for(let i=anchor-1;i>=0;i--)tension(i+1,i,max)
  }
  limbs()
  // The final projection may cross a rail or a mattress edge. Sample
  // there again rather than holding a floating strand on the old side.
  for(let i=0;i<n;i++){
   const floor=room[i]=edge(i,h,preview)
   bed[i]=lerp(Math.min(start[i].z-.25,floor),floor,load[i])
  }
  barriers()
  dirty=true
 }
 function commit(){
  a.p.copy(coords[anchor])
  identity()
 }
 function flipAround(h,q,rise){
  const pivot=h.pin.target
  for(let i=0;i<n;i++){
   const v=coords[i].sub(pivot).applyQuaternion(q).add(pivot)
   v.z+=rise
   velocity[i].applyQuaternion(q)
  }
  pivot.z+=rise
  seed.premultiply(q).normalize()
  preview(h)
 }
 function preview(h){
  for(let i=0;i<n;i++)prior[i].copy(coords[i])
  solve(h,nearby,true)
  for(let i=0;i<n;i++){
   const dx=tmp.subVectors(coords[i],prior[i])
   if(dx.lengthSq()>.001)velocity[i].lerp(dx.clampLength(0,3.35),.36)
  }
  commit();render(h);mesh.updateMatrix()
 }
 function step(h,others){
  nearby=others
  if(h&&!h.fixed&&!a.active)return false
  a.settling=false
  if(a.rest){
   const fixture=simulation.fixtures?.revision||0
   if(!grab&&a.fixtures===fixture&&++a.idle%13!==0)return false
   let wake=limbs(true)
   for(let i=0;i<n;i++){
    const floor=support(i,false)
    if(coords[i].z<floor-.42||room[i]>floor+.48&&coords[i].z-room[i]<.28){wake=true;break}
   }
   if(!wake&&grab)wake=priorContacts.some(x=>x>.16)
   if(!wake){a.fixtures=fixture;return false}
   a.rest=false;quiet=age=0
  }
  a.fixtures=simulation.fixtures?.revision||0
  // Shorter integration steps make the gravitational displacement
  // small compared with the radius of a fold. Cold, supported loops
  // need more damping than a tail that is still falling freely.
  const calm=h?0:footSoft(40,132,age)
  const steps=h?2:3,dt=1/steps
  let energy=0,maximum=0,supported=0
  for(let sub=0;sub<steps;sub++){
   for(let i=0;i<n;i++){
    const p=coords[i],v=velocity[i]
    prior[i].copy(p)
    if(h&&i===anchor)continue
    const contact=press[i]/part.response.squash
    const slow=calm*footSoft(2.7,.15,v.lengthSq())*footSoft(1,n*.22,a.contacts)
    const damping=.985-.38*Math.min(1,contact*3)-.41*slow
    v.multiplyScalar(Math.pow(damping,dt))
    v.z=Math.max(-10.5,v.z-.504*dt*(1-.88*slow))
    p.addScaledVector(v,dt)
   }
   solve(h,others,false)
   energy=maximum=supported=0
   for(let i=0;i<n;i++){
    const v=velocity[i],p=coords[i],stop=p.z<=bed[i]+.014||contacts[i]>.24
    const impact=Math.max(0,-v.z)
    v.subVectors(p,prior[i]).multiplyScalar(steps).clampLength(0,10.6)
    if(stop){
     const grip=Math.pow(a.drag,dt)
     v.x*=grip;v.y*=grip;v.z=clamp(v.z,-.63,.63)*.29
     supported++
    }
    const contact=stop?(.372+.55*footSoft(.7,7.4,impact))*visceralSoftness():0
    press[i]=lerp(press[i],Math.min(1,contact)*part.response.squash,.41*dt)
    if(!h)v.z=Math.min(v.z,1.8)
    const e=v.lengthSq()
    energy+=e;maximum=Math.max(maximum,e)
   }
   a.contacts=supported
  }
  commit()
  a.velocity.copy(velocity[anchor])
  if(!h){
   ++age
   // Rigid motion is a poor sleep metric for a slack loop: the middle
   // can already rest on a shelf while the tail is still falling.
   quiet=supported&&energy/n<.0025+.016*calm&&maximum<.09+.21*calm?quiet+1:0
   if(quiet>=11){
    for(const v of velocity)v.setScalar(0)
    a.settling=true
   }
  }
  return true
 }
 // Cubic ring centres with a continuous first derivative. Transport the
 // material frame away from the grip in both directions, including past
 // inflections, and remap all original vertices, their cap fans and cecum.
 function spline(){
  for(let j=0;j<rings;j++){
   const u=j*end/last,i=Math.min(end-1,Math.floor(u)),t=u-i,s=1-t
   const a=coords[Math.max(0,i-1)],b=coords[i],c=coords[i+1],d=coords[Math.min(end,i+2)]
   const m=tmp.subVectors(c,a).multiplyScalar(i===0?1:.5)
   const k=next.subVectors(d,b).multiplyScalar(i+1===end?1:.5)
   centers[j].copy(b).lerp(c,t*t*(3-2*t)).addScaledVector(m,t*s*s).addScaledVector(k,-s*t*t)
   const tan=tangents[j].subVectors(c,b).multiplyScalar(6*t*s).addScaledVector(m,s*(1-3*t)).addScaledVector(k,t*(3*t-2))
   if(tan.lengthSq()<.0001)tan.copy(j?tangents[j-1]:axis)
   tan.normalize()
  }
 }
 function transport(from,to,q){
  if(from===to)return
  const inc=from>to?-1:1
  for(let i=from;i!==to;i+=inc)q.premultiply(turn.setFromUnitVectors(tangents[i],tangents[i+inc]))
  q.normalize()
 }
 function writeRing(j,q,h){
  const u=j*end/last,i=Math.min(end-1,Math.floor(u)),t=u-i
  const center=centers[j],x=center.x-a.p.x,y=center.y-a.p.y,z=center.z-a.p.z
  const stretch=clamp(coords[i+1].distanceTo(coords[i])/length[i+1],.91,1.13)
  const from=first+j*sides,to=from+sides
  const local=lerp(press[i],press[i+1],t)
  const pin=h?Math.exp(-Math.abs(j-ref)*w.length/last/(h.pin.fine?2.54:4.21)):0
  const wide=(1+.367*local-.133*pin*soft)/Math.sqrt(stretch)
  const depth=1-local
  const xq=q.x,yq=q.y,zq=q.z,wq=q.w
  const ax=(1-2*(yq*yq+zq*zq))*wide,ay=2*(xq*yq-zq*wq)*wide,az=2*(xq*zq+yq*wq)
  const bx=2*(yq*xq+zq*wq)*wide,by=(1-2*(xq*xq+zq*zq))*wide,bz=2*(yq*zq-xq*wq)
  const cx=2*(zq*xq-yq*wq)*wide,cy=2*(zq*yq+xq*wq)*wide,cz=1-2*(xq*xq+yq*yq)
  for(let k=from*3;k<to*3;k+=3){
   const X=offsets[k],Y=offsets[k+1],Z=offsets[k+2]
   pos[k]=x+ax*X+ay*Y+az*Z
   pos[k+1]=y+bx*X+by*Y+bz*Z
   pos[k+2]=z+depth*(cx*X+cy*Y+cz*Z)
  }
  if(j===last||j===0){
   // End rings, lumen and short appendix follow the same material
   // basis as their wall. Keep their inset depth along the tangent.
   const left=j===0?0:cap*3,right=j===0?3*first:3*(stop+1)
   for(let k=left;k<right;k+=3){
    tmp.fromArray(offsets,k);tmp.x*=wide;tmp.y*=wide;tmp.applyQuaternion(q)
    pos[k]=x+tmp.x;pos[k+1]=y+tmp.y;pos[k+2]=z+tmp.z*depth
   }
   if(!j)for(let k=3*(stop+1);k<pos.length;k+=3){
    tmp.fromArray(offsets,k).applyQuaternion(q)
    pos[k]=x+tmp.x;pos[k+1]=y+tmp.y;pos[k+2]=z+tmp.z*depth
   }
  }
 }
 function render(h){
  if(!dirty||!active||h&&!h.fixed&&!a.active)return
  dirty=false;spline()
  tangent.copy(axis).applyQuaternion(seed)
  seed.premultiply(turn.setFromUnitVectors(tangent,tangents[ref])).normalize()
  writeRing(ref,seed,h)
  for(let inc=-1;inc<=1;inc+=2){
   frame.copy(seed)
   for(let j=ref+inc;j>=0&&j<rings;j+=inc){
    frame.premultiply(turn.setFromUnitVectors(tangents[j-inc],tangents[j]))
    writeRing(j,frame,h)
   }
  }
  // The control radius is averaged over several folds. Keep each
  // thicker bulge and both lips above the support after skinning.
  let base=shadow.bench?0:mattressZ,min=Infinity
  for(let i=0;i<n;i++){
   const p=coords[i]
   if(!shadow.bench&&(p.z< -91||overEdge(p.x,p.y)>-r[i]))base=wardFloorZ
   if(p.z-r[i]<min)min=p.z-r[i]
  }
  if(min<base+6)fitVisceralContact(pos,base-a.p.z,0,0,1,0,0,1)
  finishVisceralSkin(geo)
  const grip=h?.pin
  if(grip?.offset){
   if(grip.hit)sampleVisceralContact(pos,grip.hit,grip.point).add(a.p)
   else grip.point.copy(grip.radial).applyQuaternion(seed).add(a.p)
   grip.offset.subVectors(grip.point,grip.tip)
   grip.offset.y=-grip.offset.y
  }
 }

 function write(data){
  // Store the compact controls, not thousands of vertices. Offsets in
  // thousandths of one game unit survive a save/load without jitter.
  const xyz=[],pressure=[]
  for(let i=0;i<n;i++){
   const d=tmp.subVectors(coords[i],a.p)
   xyz.push(Math.round(d.x*1000),Math.round(d.y*1000),Math.round(d.z*1000))
   pressure.push(Math.round(press[i]*10000))
  }
  data.line={anchor,ref,frame:seed.toArray().map(x=>+x.toFixed(7)),xyz,pressure}
 }
 function loadData(item){
  const line=item.line,valid=(v,m)=>Array.isArray(v)&&v.length===m&&v.every(Number.isFinite)
  reset()
  if(!line||!valid(line.xyz,n*3)||!valid(line.frame,4)||!Number.isInteger(line.anchor)||
   line.anchor<0||line.anchor>end||!Number.isInteger(line.ref)||line.ref<0||line.ref>last)return
  if(!line.xyz.every(x=>Math.abs(x)<700000)||!line.frame.every(x=>Math.abs(x)<1.001))return
  prepare()
  seed.fromArray(line.frame).normalize();anchor=line.anchor;ref=line.ref
  const hasPressure=valid(line.pressure,n)
  for(let i=0;i<n;i++){
   const p=coords[i].fromArray(line.xyz,i*3).multiplyScalar(.001).add(a.p)
   if(p.x<area.x0-1||p.x>area.x1+1||p.y<area.y0-1||p.y>area.y1+1||p.z<wardFloorZ||p.z>wardPoseZ+1||
     i&&p.distanceTo(coords[i-1])>Math.max(length[i]*4,17))return
   velocity[i].setScalar(0);start[i].copy(p)
   press[i]=hasPressure?clamp(line.pressure[i]*.0001,0,part.response.squash):0
   room[i]=support(i,false)
  }
  active=true;dirty=true;commit();render(null)
 }
 function release(h,keep){
  if(!h.pin)return
  if(!keep&&!backup){reset();return}
  if(!keep){
   anchor=backup.anchor;ref=backup.ref;seed.copy(backup.seed)
   for(let i=0;i<n;i++){
    coords[i].copy(backup.coordinates[i]);velocity[i].copy(backup.speed[i])
    room[i]=support(i,false)
   }
   press.set(backup.press);age=backup.age;quiet=backup.quiet
  }else{
   for(const v of velocity)v.multiplyScalar(.75)
   age=quiet=0
  }
  backup=null;dirty=true;commit();render(null)
 }
 function relocate(x,y,z,drop){
  for(let i=0;i<n;i++){
   const p=coords[i]
   p.x+=x;p.y+=y;p.z+=z
   start[i].copy(p)
   if(drop)velocity[i].setScalar(0)
   room[i]=support(i,false)
  }
  age=quiet=0;dirty=true;nearby=[]
  render(null)
 }
 function reset(){
  if(active){pos.set(rest);finishVisceralSkin(geo)}
  active=dirty=false;backup=null;age=quiet=0;nearby=[]
 }
 return {begin,target,turn:flipAround,preview,step,render,release,reset,write,relocate,load:loadData,
  get enabled(){return active},coords,room,press,radii:r,lengths:length,get anchor(){return anchor}}
}
