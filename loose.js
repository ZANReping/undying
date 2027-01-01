// Separate items live in the same +Y-down coordinates as the patient.
// The sockets and internal anatomy retain ownership of the meshes and
// materials. Long hollow parts can also carry a compact centreline.
function outsideBody(key){
 if(s.loose?.[key])return true
 for(const k in s.loose){
  const slice=s.loose[k]?.slice
  if(slice?.origin===key||slice&&slice.root===key&&slice.lo===100&&(slice.hi===organSliceEnd||slice.hi===246))return true
 }
 return false
}
function makeLooseParts(T,model,patient,bench=false){
 // Anatomy studies own a private simulation and never read or write
 // the player's loose items. Both paths share the same contact solver.
 // Resetting normal progress can replace the entire save object.
 const book=bench?{loose:{}}:{get loose(){return s.loose},set loose(v){s.loose=v}}
 const placed=k=>!!book.loose?.[k]&&!book.loose[k].gone
 const V=T.Vector3,Q=T.Quaternion,pieces=new Map()
 const shadow={free:true,id:4,fitted:true,bench}
 const area=bench?{x0:22,x1:605,y0:22,y1:600}:wardLoose
 const tmp=new V(),gripArm=new V(),axis=new V(),spin=new Q()
 const directions=Array.from({length:8},(_,i)=>new V(Math.cos(Math.PI*i/8),Math.sin(Math.PI*i/8),0))
 let held=null,last=-1,lag=0,pending=false,changed=false,previous=null
 const label=part=>part.label||organLibrary[part.index][1]
 // Use the same material-plane representation as other organs. The head
 // has a different coordinate origin and no transverse torso intervals.
 const headSources=new Map()
 function headSource(key){
  if(headSources.has(key))return headSources.get(key)
  const eye=patient.eyes?.part(key),brain=!eye&&cranialPart(key)&&patient.cranial?.cerebrum(key)
  if(!eye&&!brain)return
  const source=eye||brain
  let geometry
  if(eye){
   // Sample the free globe's polar coordinates once. Sclera and iris
   // remain in material space when the two pieces rotate independently.
   geometry=(eye.round||patient.eyes.makeLoose(eye).geometry).clone()
   const {polar:p}=geometry.attributes,C=new T.Float32BufferAttribute(new Float32Array(3*p.count),3)
   const iris=new T.Color(),sclera=new T.Color()
   for(let i=0;i<p.count;i++){
    const z=p.getZ(i),r=Math.sqrt(Math.max(0,1-z*z))*eye.radius
    const light=clamp((p.getY(i)-60)*.13,0,1)
    sclera.setRGB(.65+.27*z,.58+.29*z,.61+.29*z)
    iris.setRGB(.23+light*.42,.051+light*.19,.093+light*.23).multiplyScalar(.27+.73*footSoft(1.02,1.61,r))
    sclera.lerp(iris,z>0?footSoft(4.45,3.86,r):0)
    C.setXYZ(i,sclera.r,sclera.g,sclera.b)
   }
   geometry.setAttribute('color',C)
  }else{brain.refresh();geometry=brain.geometry}
  const part={...source,head:true,index:eye?90+eye.index:brain.index,eye:false,geometry,
   safe:new T.Color(0x90929d),response:eye?{give:.21,squash:.064,drag:.87,recoil:.18,finish:'sac',family:7,gloss:.18,grain:1}:
   {...brain.response,gloss:.123,grain:1.29,family:3}}
  headSources.set(key,part)
  return part
 }
 if(!bench)patient.organs?.cavities?.setHeadSource(headSource)
 const find=k=>cranialPart(k)?patient.cranial?.cerebrum(k):k==='cranialCap'?(patient.cranial?.ready()?patient.cranial.build():null):book.loose?.[k]?.slice?patient.organs.cavities.build(book.loose[k].slice):patient.eyes?.part(k)||(!organLibrary.some((v,i)=>!organBone(i)&&v[0]===k)?null:patient.organs.part(k))
 // Dimensionless material response for this stylised rig. The acceleration
 // due to gravity stays the same for all pieces. Mass affects contacts,
 // the moment arm and tissue compliance affect rotation and compression.
 function massProperties(part,geometry,extent){
  const center=new V()
  if(part.eye)return {center,mass:.57,inertia:.4*part.radius**2,soft:0,drag:.952,restitution:.203}
  const {position:p}=geometry.attributes,tri=geometry.index.array
  const A=new V(),B=new V(),C=new V(),cross=new V(),centroid=new V()
  let area=0,volume=0
  for(let j=0;j<tri.length;j+=3){
   A.fromBufferAttribute(p,tri[j]);B.fromBufferAttribute(p,tri[j+1]);C.fromBufferAttribute(p,tri[j+2])
   const v=A.dot(cross.crossVectors(B,C))
   center.addScaledVector(A,v).addScaledVector(B,v).addScaledVector(C,v)
   const w=cross.crossVectors(B.sub(A),C.sub(A)).length()
   centroid.addScaledVector(A,w*3).addScaledVector(B,w).addScaledVector(C,w)
   volume+=v;area+=w
  }
  const box=extent.x*extent.y*extent.z*8
  if(Math.abs(volume)>.013*box)center.divideScalar(4*volume)
  if(Math.abs(volume)<=.013*box||center.lengthSq()>extent.lengthSq()*.79)
   center.copy(centroid).divideScalar(Math.max(1,area*3))
  const id=part.index,tubes=(id>=3&&id<=6)||id===17,lung=id===1||id===2
  const {squash:soft,drag}=part.response
  const size=Math.max(.024*box,Math.min(box,Math.abs(volume)/6))
  const mass=clamp((size/1980)**.7*(lung?.44:tubes?.86:1),.24,5.4)
  return {center,mass,soft,inertia:Math.max(9,extent.lengthSq()*(tubes?.172:.219)),
   drag,
   restitution:lung?.103:soft>.09?.035:.063}
 }
 // Grip is a material point, not a pivot at the centre of the bounding
 // box. Tilting around that point lets an off-centre mass hang and swing.
 function suspend(h,contact){
  const {a,origin,rot}=h
  const grab=new V(contact.x,-contact.y,contact.z)
  const grip=grab.clone().sub(origin)
  const width=1+a.compression*.36
  grip.x/=width;grip.y/=width;grip.z/=1-a.compression
  grip.applyQuaternion(rot.clone().invert()).divide(a.baseScale)
  if(grip.length()>a.extent.length()*1.7)return
  const arm=a.center.clone().sub(grip).multiply(a.baseScale)
  if(arm.length()<.28)return
  h.sling={grip,arm,anchor:grab,target:grab.clone(),base:new Q(),filtered:new V(),swing:new Q(),
   lever:new V(),torque:new V(),angular:new V(),down:new V(0,0,-1),previous:origin.clone(),
   axis:new V(),turn:new Q(),delta:new V(),startLen:arm.length()}
 }
 function swingItem(h,integrate,from=wallStart.copy(h.a.p)){
  const {a,sling:s,level:f,free}=h
  const {mesh,p}=a
  const load=h.exitAxis?footSoft(.72,1,f):footSoft(free?.018:.13,free?.56:.94,f)
  if(integrate&&!h.manual){
   s.lever.copy(s.arm).applyQuaternion(mesh.quaternion)
   const factor=load*.493/(a.inertia+s.startLen*s.startLen*.57)
   s.down.set(-.172*s.filtered.x,-.172*s.filtered.y,-1).normalize()
   s.angular.addScaledVector(s.torque.crossVectors(s.lever,s.down),factor)
   s.angular.multiplyScalar(.893-.053*(1-load)).clampLength(0,.113)
   const turn=s.angular.length()
   if(turn>1e-5){
    const q=s.turn.setFromAxisAngle(s.axis.copy(s.angular).normalize(),turn)
    s.swing.premultiply(q).normalize()
   }
   s.filtered.multiplyScalar(.744)
  }
  mesh.quaternion.copy(s.swing).multiply(s.base).normalize()
  if(!free&&load<1)mesh.quaternion.slerp(s.base,1-load)
  s.delta.copy(s.grip).multiply(mesh.scale).applyQuaternion(mesh.quaternion)
  if(a.compression){
   s.delta.x*=1+a.compression*.36;s.delta.y*=1+a.compression*.36;s.delta.z*=1-a.compression
  }
  p.copy(s.target).sub(s.delta)
  p.x=clamp(p.x,area.x0,area.x1);p.y=clamp(p.y,area.y0,area.y1)
  if(free||f>.96){
   if(free&&!bench&&(simulation.bonds?.mask&4))simulation.bonds.limitLoose(a)
   if(free)insideWall(a,from)
   const floor=ground(a)
   p.z=Math.max(floor,p.z)
  }
  if(s.offset){
   s.offset.copy(s.delta).add(p).sub(s.anchor)
   s.offset.y=-s.offset.y
  }
 }
 // Compress in room coordinates. Local scaling alone can flatten a
 // long axis sideways once a part has rolled through ninety degrees.
 function showPose(a){
  const m=a.mesh
  m.updateMatrix()
  const z=a.compression
  if(!z)return
  const gain=1+z*.36,v=m.matrix.elements
  for(let j=0;j<12;j+=4){
   v[j]*=gain;v[j+1]*=gain;v[j+2]*=1-z
  }
 }

 function create(part){
  if(pieces.has(part.key))return pieces.get(part.key)
  const mesh=part.brain?part.loose():part.vault?part.mesh.clone():part.eye?patient.eyes.makeLoose(part):patient.organs.makeLoose(part)
  const box=mesh.geometry.boundingBox
  const extent=box.getSize(new V()).multiplyScalar(.5)
  const radius=part.eye?part.radius:clamp(Math.min(extent.x,extent.y,extent.z)*.87,2.1,10.2)
  // Sparse supporting points preserve the asymmetric lower profile of
  // a lung, stomach or liver as it rotates. Spheres need only one.
  const bounds=[]
  if(!part.eye){
   const pos=mesh.geometry.getAttribute('position'),use=new Set()
   for(let i=0;i<66;i++){
    const z=2*i/65-1,u=Math.sqrt(Math.max(0,1-z*z))
    const x=u*Math.cos(i*2.39996),y=u*Math.sin(i*2.39996)
    let max=-Infinity,index=0
    for(let k=0;k<pos.count;k++){
     const d=x*pos.getX(k)+y*pos.getY(k)+z*pos.getZ(k)
     if(d>max){index=k;max=d}
    }
    if(!use.has(index)){use.add(index);bounds.push(new V().fromBufferAttribute(pos,index))}
   }
  }
  const dynamics=massProperties(part,mesh.geometry,extent)
  if(part.vault)dynamics.inertia*=1.54
  if(!part.eye)mesh.matrixAutoUpdate=false
  const a={...dynamics,key:part.key,label:label(part),bench,part,mesh,radius,extent,bounds,velocity:new V(),
   com:new V(),previousCenter:new V(),compression:0,compressionV:0,projected:-1,
   on:null,heights:new Float32Array(bounds.length),settling:false,
   slopes:new Float32Array(64),inclined:false,slopeX:0,slopeY:0,
   spin:new V(),baseScale:new V(1,1,1),p:mesh.position,idle:0,fixtures:-1,rest:false,
   contacts:0,lever:new V(),worldBounds:bounds.map(()=>new V()),orientation:new Q(0,0,0,0),size:new V(),
   span:new Float32Array(16),reach:radius,bottom:-radius,top:radius}
  if(part.eye)a.span.fill(radius)
  else if(isVisceralTube(part))a.cord=makeIntestinalCord(T,a,shadow)
  else if(!part.vault)a.spring=makeVisceralSpring(T,a)
  mesh.name='Loose '+part.key;mesh.visible=false
  mesh.castShadow=mesh.receiveShadow=true;mesh.renderOrder=10
  mesh.userData.pick=hit=>({loose:a,triangle:hit?.face,p:-1,x:a.p.x,y:a.p.y})
  model.add(mesh);pieces.set(part.key,a)
  return a
 }
 function pose(a){
  const v=a.part.mesh
  v.updateWorldMatrix(true,false)
  const local=new T.Matrix4().copy(model.matrixWorld).invert().multiply(v.matrixWorld)
  local.decompose(a.p,a.mesh.quaternion,a.baseScale)
  if(a.part.eye){
   a.baseScale.setScalar(1)
   a.mesh.material.userData.optics.eyeRotation.value.copy(v.material.userData.optics.eyeRotation.value)
  }
  a.mesh.scale.copy(a.baseScale)
 }
 function record(a){
  const round=n=>Math.round(n*10000)*.0001
  const data={point:a.p.toArray().map(round),rotation:a.mesh.quaternion.toArray().map(round),
   scale:a.baseScale.toArray().map(round),rest:a.rest&&!simulation.anchors?.get(a),region:a.part.eye||a.part.vault||a.part.brain||a.part.slice?.head?0:a.part.center.y<174?3:4}
  if(a.removedAt)data.removedAt=a.removedAt
  if(a.part.eye&&book.loose?.[a.key]?.eyeGrip){
   data.eyeGrip=book.loose[a.key].eyeGrip
   data.eyeNormal=book.loose[a.key].eyeNormal
  }
  if(a.liftOff)data.liftOff={side:a.liftOff.side,base:a.liftOff.base.toArray(),turn:a.liftOff.turn.toArray(),step:a.liftOff.step}
  if(a.part.slice)data.slice=a.part.slice
  if(a.compression)data.compression=round(a.compression)
  if(a.on)data.on=a.on
  if(a.cord?.enabled)a.cord.write(data)
  book.loose??={};book.loose[a.key]=data;previous=book.loose
 }
 function hydrate(){
  if(book.loose===previous)return
  previous=book.loose
  if(!book.loose||typeof book.loose!=='object'||Array.isArray(book.loose))book.loose={}
  for(const a of pieces.values())if(!placed(a.key)&&!a.active&&held?.a!==a){
   a.cord?.reset();a.spring?.reset()
   a.mesh.visible=false;a.part.held=false
  }
  for(const [key,item] of Object.entries(book.loose)){
   if(item?.gone)continue
   const part=find(key)
   const valid=(x,n)=>Array.isArray(x)&&x.length===n&&x.every(Number.isFinite)
   if(!part||!valid(item?.point,3)||!valid(item?.rotation,4)){delete book.loose[key];continue}
   const a=create(part)
   restorePose(a,item,valid)
  }
  previous=book.loose
 }
 function restorePose(a,item,valid){
  const {part,key}=a
  const flight=item.liftOff
  a.liftOff=part.vault&&valid(flight?.base,3)&&valid(flight.turn,4)?{
   base:new V().fromArray(flight.base),turn:new Q().fromArray(flight.turn).normalize(),side:flight.side<0?-1:1,
   step:clamp(flight.step||0,0,36)}:null
  a.removedAt=Number.isFinite(item.removedAt)?Math.min(Date.now(),item.removedAt):0
  a.pulse=0;a.flexing=false
  a.p.fromArray(item.point)
  a.p.clamp(new V(area.x0,area.y0,wardFloorZ),new V(area.x1,area.y1,wardPoseZ))
  a.mesh.quaternion.fromArray(item.rotation).normalize()
  item.region=part.eye||part.vault||part.brain||part.slice?.head?0:part.center.y<174?3:4
  a.baseScale.setScalar(1)
  if(!part.eye&&valid(item.scale,3))a.baseScale.fromArray(item.scale).clampScalar(.66,1.34)
  a.velocity.setScalar(0);a.spin.setScalar(0)
  a.compression=Number.isFinite(item.compression)?clamp(item.compression,0,a.soft):0
  a.compressionV=0;a.on=typeof item.on==='string'&&item.on!==key?item.on:null
  a.rest=item.rest===true;a.idle=0;a.contacts=a.rest?35:0
  a.fixtures=simulation.fixtures?.revision||0
  a.mesh.scale.copy(a.baseScale)
  a.cord?.load(item);a.spring?.reset();a.spring?.update(null)
  project(a);showPose(a)
 }
 // The optical axis is not parallel to the bed normal. Keep an
 // orthonormal rim frame attached to the posed skull, including roll.
 function guideEye(h){
  const {a,level:f,guide:g}=h,{part,mesh,p,radius:r}=a
  const head=part.mesh.parent,R=head.quaternion
  const {center,n,u,v,delta,tangent,target,turn}=g
  center.copy(part.center).applyQuaternion(R).add(head.position)
  n.copy(part.axis).applyQuaternion(R)
  u.set(1,0,0).applyQuaternion(R)
  u.addScaledVector(n,-u.dot(n)).normalize()
  v.crossVectors(n,u)
  delta.subVectors(target,center)
  const x=delta.dot(u),y=delta.dot(v),z=delta.dot(n)
  // Sweep the sphere through the rim plane. Its current section sets
  // the clearance in the long and short axes of the compliant opening.
  const travel=r*(.48*f+1.78*footSoft(.0,.94,f))
  const section=Math.sqrt(Math.max(0,1-(travel/r-.884)**2))
  const pressure=section*footSoft(.006,.285,f)
  const open=footSoft(.001,.12,f)*(1-footSoft(1.38,2.13,travel/r))
  const exit=footSoft(1.41,2.26,travel/r)
  const w=r*(.277-.15*pressure),b=r*(.186-.116*pressure)
  const radial=1/Math.sqrt(1+x*x/(w*w)+y*y/(b*b))
  const gain=lerp(radial,1,exit)
  const clear=exit*footSoft(1.56,3.38,Math.hypot(x,y)/r)
  const depth=lerp(travel,lerp(Math.max(z,travel),z,clear),footSoft(.57,1,f))
  tangent.copy(u).multiplyScalar(x*gain).addScaledVector(v,y*gain)
  p.copy(center).addScaledVector(n,depth).add(tangent)
  // A sideways pull near the bridge or brow must first clear the
  // rolled margin. Sample the real cheek after the equator is outside.
  if(exit>0){
   const h=digitSupport(shadow,p.x,p.y,p.z+r,r)
   if(h>p.z)p.z=lerp(p.z,h,exit)
  }
  part.socket.set(x*radial*pressure,y*radial*pressure,pressure,open)
  part.orbitCenter.subVectors(p,head.position).applyQuaternion(turn.copy(R).invert())
  const angle=Math.atan2(tangent.length(),1.62*r)*(.176+.21*f)
  mesh.quaternion.copy(R)
  if(angle>1e-6){
   delta.crossVectors(n,tangent).normalize()
   mesh.quaternion.premultiply(turn.setFromAxisAngle(delta,angle))
  }
  mesh.scale.set(1-.032*pressure,1-.116*pressure,1+.063*pressure)
  g.depth=depth;g.exit=exit
  if(g.offset){
   // Transport the actual point held by the forceps. Instrument space
   // is +Y up, unlike the simulation. Also account for globe rotation.
   const tip=g.offset.copy(g.grip).multiply(mesh.scale).applyQuaternion(mesh.quaternion)
   tip.add(p).sub(g.start)
   tip.y=-tip.y
  }
 }
 function begin(op,contact){
  const a=op.loose||create(op.part)
  // A cancelled grab during the short release animation must resume
  // the same motion, including its remaining clearance from the rim.
  const flight=a.liftOff
  a.liftOff=null
  if(!op.loose){
   if(a.part.brain){
    a.part.refresh()
    a.spring.reset()
   }
   if(a.cord?.enabled)a.cord.reset()
   a.compression=a.compressionV=0;a.on=null;pose(a)
  }
  held={a,flight,free:!!op.loose,origin:a.p.clone(),rot:a.mesh.quaternion.clone(),
   fine:!!op.fine,contact:contact?new V(contact.x,-contact.y,contact.z):a.p.clone(),
   motion:a.velocity.clone(),spin:a.spin.clone(),asleep:a.rest,contacts:a.contacts,level:0,direction:1,
   compressed:a.compression,strain:a.compressionV,trace:dragTrace(a.p.x,a.p.y,a.p.z),movedAt:last,stack:a.on}
  a.compressionV=0;a.on=null
  // A placement with no surface address (e.g. an older save) still
  // has a valid rigid pose until its first material point is picked.
  if(a.cord&&(a.cord.enabled||contact&&op.face)){
   a.cord.begin(held,op,contact)
  }else{
   if(contact&&!a.part.eye)suspend(held,contact)
   a.spring?.begin(held,op.face,op.fine)
  }
  if(!op.loose&&a.part.brain){
   // Coordinates here are relative to the mirrored model. Follow the
   // opening in the posed skull, including a rotated, detached head.
   held.exitAxis=new V(0,-1,0).applyQuaternion(held.rot)
   held.clearance=Math.max(0,a.part.center.y+a.extent.y-cranialLip)+5
   held.transverse=new V()
  }
  if(!op.loose&&a.part.eye){
   const start=contact?new V(contact.x,-contact.y,contact.z):a.p.clone()
   const grip=start.clone().sub(a.p).applyQuaternion(held.rot.clone().invert())
   held.guide={grip,start,target:a.p.clone(),turn:new Q(),n:new V(),u:new V(),v:new V(),
    center:new V(),tangent:new V(),delta:new V(),depth:0,exit:0}
   a.part.socket.set(0,0,0,0)
  }
  a.rest=false;a.idle=0;a.contacts=0
  return a
 }
 function move(op,motion,lift,f,side,offset){
  if(!held)return
  const {a,origin,rot,free}=held
  held.level=f;held.direction=side;held.roll=op.roll||0
  lift+=held.flipLift||0
  const {mesh,p,part}=a
  if(held.pin){
   a.active=part.held=mesh.visible=free||f>.003
   if(!free)part.mesh.visible=!a.active
   a.cord.target(held,motion,lift,op.roll,offset)
   if(a.active)a.cord.preview(held)
   changed=true;return
  }
  const weight=free?1:footSoft(0,1,f)
  const old=wallStart.copy(p)
  a.compression=held.compressed*(1-footSoft(0,.43,f))
  p.copy(origin)
  p.x+=motion.x;p.y-=motion.y;p.z+=motion.z+lift
  if(held.exitAxis){
   // Start along the normal. Permit side travel, rotation and pendulum
   // motion progressively as the lower surface clears the bone.
   const {exitAxis:n,clearance,transverse:r}=held
   const axial=r.copy(p).sub(origin).dot(n)
   r.addScaledVector(n,-axial)
   const out=footSoft(0,.71,f),steer=footSoft(.58,1,f)
   const gap=clearance*out,goal=Math.max(gap,axial)
   const slide=.042+.958*steer
   p.copy(origin).addScaledVector(n,lerp(gap,goal,steer)).addScaledVector(r,slide)
   // After clearing the rim, the pointer can cross the plane again
   // outside the head. Avoid a jump at the end of the first pull.
   p.addScaledVector(n,Math.min(0,axial-gap)*steer*footSoft(60,92,r.length()*slide))
  }
  p.x=clamp(p.x,area.x0,area.x1);p.y=clamp(p.y,area.y0,area.y1);p.z=clamp(p.z,wardFloorZ+a.radius,wardCeilingZ)
  mesh.quaternion.copy(rot)
  if(held.guide){
   const g=held.guide
   g.target.copy(p);g.offset=offset
   if(f>.003)guideEye(held)
   else{part.socket.set(0,0,0,0);mesh.scale.copy(a.baseScale)}
  }else if(!free){
   const squeeze=Math.sin(Math.PI*weight)
   const v=.047+.086*(part.response?.give||0)
   mesh.scale.copy(a.baseScale).multiply(axis.set(1-v*squeeze,1-v*.46*squeeze,1+v*squeeze))
   spin.setFromAxisAngle(axis.set(0,1,.3).normalize(),side*(held.exitAxis?footSoft(.65,1,f):weight)*.36)
   mesh.quaternion.premultiply(spin)
  }
  if(held.manual)mesh.quaternion.copy(held.manual)
  const roll=(op.roll||0)-(held.turnRoll||0)
  if(roll&&free)mesh.quaternion.premultiply(spin.setFromAxisAngle(axis.set(0,0,1),roll))
  if(free&&!held.sling){
   held.contact.copy(held.localContact??=held.contact.clone().sub(origin).applyQuaternion(rot.clone().invert()))
   if(held.manual){
    p.add(gripArm.copy(held.contact).applyQuaternion(rot)).sub(held.contact.applyQuaternion(mesh.quaternion))
   }else held.contact.applyQuaternion(mesh.quaternion)
   held.contact.add(p)
  }
  if(held.sling){
   const s=held.sling
   s.offset=offset
   s.filtered.copy(p).sub(s.previous).clampLength(0,2.87)
   s.previous.copy(p)
   s.target.copy(p).sub(origin).add(s.anchor)
   s.base.copy(mesh.quaternion)
   swingItem(held,false,old)
  }else if(free){
   if(!bench&&(simulation.bonds?.mask&4))simulation.bonds.limitLoose(a)
   insideWall(a,old)
   p.z=Math.max(p.z,ground(a))
  }
  held.movedAt=last;held.trace.point(p.x,p.y,p.z)
  a.velocity.copy(p).sub(old).clampLength(0,1.35)
  a.spring?.update(held);showPose(a)
  a.active=free||f>.003
  part.held=a.active
  if(a.active&&!free)part.mesh.visible=false
  mesh.visible=a.active
  changed=true
 }
 // A controlled half-turn temporarily replaces the pendulum torque.
 // Keep the original rotation untouched for pointer-cancel rollback.
 function turn(q,rise){
  const h=held
  if(!h?.free)return
  const {a,sling}=h
  const {mesh,p}=a
  h.turned=true;h.flipLift=(h.flipLift||0)+rise
  a.active=a.part.held=mesh.visible=true
  a.velocity.setScalar(0)
  if(h.pin){a.cord.turn(h,q,rise);return}
  h.turnRoll=h.roll||0
  h.manual??=new Q()
  h.manual.copy(mesh.quaternion).premultiply(q).normalize()
  mesh.quaternion.copy(h.manual)
  if(sling){
   sling.angular.setScalar(0);sling.swing.identity();sling.base.copy(h.manual)
   sling.target.z+=rise;swingItem(h,false)
  }else{
   h.localContact??=h.contact.clone().sub(h.origin).applyQuaternion(h.rot.clone().invert())
   p.sub(h.contact).applyQuaternion(q).add(h.contact)
   p.z+=rise;h.contact.z+=rise
   p.z=Math.max(p.z,ground(a))
  }
  a.spring?.update(h);showPose(a)
 }
 function alignGrip(){
  if(held?.guide&&held.a.active)guideEye(held)
 }
 function release(keep){
  if(!held)return
  const {a,flight,free,origin,rot,motion,spin,asleep,contacts,compressed,strain,stack,trace,movedAt,sling,pin}=held
  a.cord?.release(held,keep)
  a.spring?.release(keep)
  held=null
  a.active=a.part.held=false
  a.part.socket?.set(0,0,0,0)
  if(!a.cord?.enabled)a.mesh.scale.copy(a.baseScale)
  if(!keep){
   a.liftOff=flight;a.p.copy(origin);a.mesh.quaternion.copy(rot)
   a.velocity.copy(motion);a.spin.copy(spin);a.rest=asleep;a.contacts=contacts
   a.compression=compressed;a.compressionV=strain;a.on=stack
   a.mesh.visible=free
   if(!free)a.part.mesh.visible=true
  }else{
   a.mesh.visible=true
   // The articulated cord already owns individual node velocities.
   // Other loose articles use the same time window as the world props.
   if(!pin){
    if(last-movedAt>88)a.velocity.setScalar(0)
    else a.velocity.copy(trace.velocity(free?8.5:4.7))
    a.spin.set(0,0,0)
   }
   if(sling){
    // A swinging object keeps tangential velocity as the tip lets go.
    a.spin.addScaledVector(sling.angular,.803)
    const arm=sling.lever.copy(sling.arm).applyQuaternion(a.mesh.quaternion)
    a.velocity.addScaledVector(tmp.crossVectors(sling.angular,arm).clampLength(0,2.07),.68)
   }
   if(!free&&!bench)a.removedAt=Date.now()
   a.rest=false;record(a);pending=true
  }
  a.spring?.update(null);project(a);showPose(a)
  changed=true
  return a
 }
 function spill(part,side){
  if(placed(part.key))return
  const a=create(part);a.on=null;a.removedAt=Date.now();pose(a)
  if(part.vault){
   // Release the rim at the painted plane, ease it clear of the hair
   // and let the regular convex contact solver take over under gravity.
   const direction=a.p.x<124?1:a.p.x>501?-1:side
   a.liftOff={base:a.p.clone(),turn:a.mesh.quaternion.clone(),side:direction,step:s.motion?0:35}
   a.rest=false;a.idle=0;a.contacts=0;a.mesh.visible=true
   a.compression=a.compressionV=0;a.velocity.setScalar(0);a.spin.setScalar(0)
   showPose(a);record(a);pending=changed=true;return
  }
  // Use the head's current orientation even after a neck split.
  const rot=a.mesh.quaternion
  axis.copy(part.axis).applyQuaternion(rot)
  a.p.addScaledVector(axis,a.radius*2.13)
  const outward=tmp.set(side,.32,.04).applyQuaternion(rot).normalize()
  a.p.addScaledVector(outward,a.radius*.61)
  a.p.z=Math.max(a.p.z,ground(a)+.35)
  a.velocity.copy(outward).multiplyScalar(1.115).addScaledVector(axis,.138)
  a.spin.set(-a.velocity.y/a.radius,a.velocity.x/a.radius,.014)
  a.rest=false;a.idle=0;a.contacts=0;a.mesh.visible=true;part.mesh.visible=false
  record(a);pending=changed=true
 }
 // Project a sparse convex shell, once per rotation. It is shared by
 // the pressure points and the lateral sliding contacts between items.
 function project(a){
  const {mesh,orientation,size,span,radius}=a
  if(a.part.eye||a.cord?.enabled||a.projected===a.compression&&orientation.equals(mesh.quaternion)&&size.equals(mesh.scale))return
  a.projected=a.compression;a.inclined=false
  const stretch=1+a.compression*.36,depth=1-a.compression
  const com=a.com.copy(a.center).multiply(mesh.scale).applyQuaternion(mesh.quaternion)
  com.x*=stretch;com.y*=stretch;com.z*=depth
  orientation.copy(mesh.quaternion);size.copy(mesh.scale)
  span.fill(0);a.reach=0;a.bottom=Infinity;a.top=-Infinity
  for(let i=0;i<a.bounds.length;i++){
   const q=a.worldBounds[i].copy(a.bounds[i]).multiply(size).applyQuaternion(orientation)
   q.x*=stretch;q.y*=stretch;q.z*=depth
   a.bottom=Math.min(a.bottom,q.z);a.top=Math.max(a.top,q.z)
   a.reach=Math.max(a.reach,q.x*q.x+q.y*q.y)
   for(let j=0;j<8;j++){
    const d=q.dot(directions[j])
    span[j]=Math.max(span[j],d);span[j+8]=Math.max(span[j+8],-d)
   }
  }
  // Broad, yielding surfaces can compress slightly on contact.
  a.reach=Math.sqrt(a.reach)
  for(let j=0;j<16;j++)span[j]=Math.max(radius*.67,span[j]*.96)
 }
 // Find the vertical support and a pressure-weighted contact patch.
 // A hull on the floor bears on its lowest points, independent of the
 // enclosing sphere. This also works for a flat or asymmetric outline.
 const cavityNormal=new V(),wallStart=new V()
 // The rounded core and the support hull share gravity. For an
 // oblique passage resolve only the missing normal component here;
 // ground() still owns the vertical support and pressure lever.
 function insideWall(a,from){
  const field=!bench&&simulation.skin?.interior
  if(!field?.active)return
  const {p,radius,velocity}=a
  const r=a.part.eye?radius:Math.min(radius*.64,Math.max(1.1,(a.top-a.bottom)*.37))
  let peak=.002,swept=false
  for(let i=0;i<2;i++){
   const h=field.sweep(from,p,r,!!i)
   if(!h||h.depth<=peak||!h.swept&&h.normal.z>.97)continue
   peak=h.depth;swept=h.swept;cavityNormal.copy(h.normal)
  }
  if(peak<=.002)return
  p.addScaledVector(cavityNormal,swept?peak:Math.min(peak,4.5))
  velocity.addScaledVector(cavityNormal,-Math.min(0,velocity.dot(cavityNormal)))
 }
 function roomSupport(a){
  project(a)
  const {p,radius,lever,worldBounds:hull,com,heights}=a
  lever.setScalar(0)
  if(a.part.eye)return digitSupport(shadow,p.x,p.y,p.z,radius)
  const base=bench?0:belowBed(p.x,p.y,p.z)?wardFloorZ:mattressZ
  const probe=Math.min(4.5,.72*radius,Math.max(1.4,-a.bottom))
  let support=bench?-Infinity:digitSupport(shadow,p.x,p.y,p.z,probe)
  if(support<=base+probe+.01)support=-Infinity
  const headVolume=neckJoint.volume
  const broad=!bench&&(p.z+a.bottom<mattressZ+125||simulation.skin?.height>=p.z+a.bottom||headVolume&&headVolume.z1>=p.z+a.bottom)
  for(let i=0;i<hull.length;i++){
   const q=hull[i]
   if(q.z>a.bottom+Math.max(4,radius*1.7)&&!broad){heights[i]=-Infinity;continue}
   const x=p.x+q.x,y=p.y+q.y,z=p.z+q.z
   let top=bench?0:belowBed(x,y,p.z)?wardFloorZ:mattressZ
   if(broad){
    const skin=simulation.skin?.interior?.height(x,y,z,0,false)??simulation.skin?.at(x,y,p.z)
    if(skin>top)top=Math.max(top,skin)
    if(headVolume&&x>=headVolume.x0-3&&x<=headVolume.x1+3&&y>=headVolume.y0-3&&y<=headVolume.y1+3){
     const head=simulation.skin?.interior?.height(x,y,z,1.2,true)??simulation.skin?.skullPad(x,y,p.z,1.2)
     if(head>top)top=Math.max(top,head-1.2)
    }
   }
   const prop=bench?null:simulation.fixtures?.support(x,y,z,1.32)
   if(prop!=null)top=Math.max(top,prop-1.32)
   const h=heights[i]=top-q.z
   support=Math.max(support,h)
  }
  if(support===-Infinity)support=base-a.bottom
  const band=.67+radius*a.soft*1.49
  let mass=0
  for(let i=0;i<hull.length;i++){
   const t=1-(support-heights[i])/band
   if(t<=0)continue
   lever.addScaledVector(hull[i],t*t)
   mass+=t*t
  }
  if(mass>0)lever.divideScalar(mass)
  lever.sub(com)
  return support
 }
 // A second piece can land on a stable, broad surface. Project both
 // hulls on oblique planes in addition to the upright one. Their minimum
 // separation gives a local support height and the slope for sliding.
 function incline(a){
  if(a.inclined)return
  const h=a.slopes
  for(let i=0;i<8;i++){
   const {x,y}=directions[i]
   for(let k=0;k<2;k++){
    const t=k?1.19:.414,j=4*(8*k+i)
    let u=-Infinity,v=-Infinity,l=-Infinity,m=-Infinity
    if(a.part.eye)u=v=l=m=a.radius*Math.sqrt(1+t*t)
    else for(const q of a.worldBounds){
     const d=t*(x*q.x+y*q.y)
     u=Math.max(u,q.z+d);v=Math.max(v,q.z-d)
     l=Math.max(l,-q.z-d);m=Math.max(m,-q.z+d)
    }
    h[j]=u;h[j+1]=v;h[j+2]=l;h[j+3]=m
   }
  }
  a.inclined=true
 }
 function shelf(a,b){
  if(!b||!b.rest||b.cord?.enabled||held?.a===b||!placed(b.key)||b.part.eye||
     b.mass<1.36||b.mass*1.37<a.mass||b.part.index===16||a.p.z<=b.p.z)return -Infinity
  const dx=a.p.x-b.p.x,dy=a.p.y-b.p.y
  const x=dx+a.com.x,y=dy+a.com.y
  for(let i=0;i<8;i++){
   const d=x*directions[i].x+y*directions[i].y
   if(d>b.span[i]*.83||-d>b.span[i+8]*.83)return -Infinity
  }
  incline(a);incline(b)
  let height=b.top-a.bottom,sx=0,sy=0
  for(let i=0;i<8;i++){
   const {x,y}=directions[i],d=x*dx+y*dy
   for(let k=0;k<2;k++){
    const t=k?1.19:.414,j=4*(8*k+i)
    const u=b.slopes[j]+a.slopes[j+2]-t*d,v=b.slopes[j+1]+a.slopes[j+3]+t*d
    if(u<height){height=u;sx=t*x;sy=t*y}
    if(v<height){height=v;sx=-t*x;sy=-t*y}
   }
  }
  a.slopeX=sx;a.slopeY=sy
  return b.p.z+height-Math.min(.87,.24+b.soft*3)
 }
 function ground(a){
  const base=roomSupport(a)
  if(!a.on)return base
  const z=shelf(a,pieces.get(a.on))
  if(z<=base+.02){a.on=null;return base}
  a.lever.set(-a.slopeX*a.radius*.79,-a.slopeY*a.radius*.79,a.bottom-a.com.z)
  return z
 }
 function land(a,b){
  if(a.on===b.key&&b.rest)return true
  if(a.rest||a.velocity.z>.21)return false
  const z=shelf(a,b)
  if(z===-Infinity||a.p.z<z-12)return false
  if(a.p.z<=z){
   a.p.z=z;a.on=b.key;a.settling=false
  }
  return true
 }
 function integrate(a){
  const {p,velocity:v,mesh,spin:w,part,radius:r}=a
  if(a.liftOff){
   const f=a.liftOff,u=clamp(++f.step/36,0,1),sweep=footSoft(.16,1,u)
   const clear=footSoft(0,.44,u)
   p.copy(f.base)
   p.x+=f.side*79*sweep;p.y+=24*sweep
   p.z+=53*clear+11*Math.sin(u*Math.PI)
   mesh.quaternion.copy(f.turn).premultiply(spin.setFromAxisAngle(axis.set(1,0,0),-1.36*sweep))
   if(u>=1){a.liftOff=null;v.set(f.side*.055,.01,-.19);w.set(-.005,0,.002)}
   changed=true;record(a);return
  }
  const eye=!!part.eye
  const fixture=simulation.fixtures?.revision||0
  a.settling=false
  const field=!bench&&simulation.skin?.interior
  const changedSupport=a.rest&&field?.active&&
   (field.stats.body&&a.bodyShape!==field.stats.bodyShape&&field.nearBall(p,1.7*r,false)||
    field.stats.head&&a.headShape!==field.stats.headShape&&field.nearBall(p,1.7*r,true))
  if(field){a.bodyShape=field.stats.bodyShape;a.headShape=field.stats.headShape}
  if(a.rest&&a.fixtures===fixture&&(!a.on||placed(a.on)&&pieces.get(a.on)?.rest)){
   // An unrelated drag is not an impulse. Recheck support immediately
   // during movement, but leave a resting hull asleep on stable ground.
   // Pair contacts below still wake both objects on a real collision.
   if(changedSupport||grab||Object.keys(growing).length){
    if(Math.abs(ground(a)-p.z)<.015)return
   }else if(++a.idle%9!==0||Math.abs(ground(a)-p.z)<.22)return
  }
  a.fixtures=fixture;a.rest=false;changed=true
  // All material classes share one acceleration. Sweep fast impacts so
  // thin trolley shelves or the edge of a rail cannot be tunnelled through.
  v.z=Math.max(-11.3,v.z*.997-.504)
  if(p.z+a.bottom<recyclerPosition.level)bathResistance(p,p.z+a.bottom,v,w,1)
  const passes=Math.max(1,Math.ceil(Math.max(-v.z,Math.abs(v.x),Math.abs(v.y))/2.39)),inv=1/passes
  let contact=false,height=wardFloorZ
  for(let j=0;j<passes;j++){
   if(field?.active)wallStart.copy(p)
   p.addScaledVector(v,inv)
   if(p.x<area.x0||p.x>area.x1||p.y<area.y0||p.y>area.y1){
    if(p.x<area.x0||p.x>area.x1)v.x*=-.19
    if(p.y<area.y0||p.y>area.y1)v.y*=-.19
    p.x=clamp(p.x,area.x0,area.x1);p.y=clamp(p.y,area.y0,area.y1)
   }
   insideWall(a,wallStart)
   height=ground(a)
   if(p.z<=height){
    p.z=height;contact=true;break
   }
  }
  const impact=contact?Math.max(0,-v.z):0
  if(contact){
   const age=a.contacts++
   v.z=impact>2.07?impact*a.restitution:0
   if(a.on){
    const slope=Math.hypot(a.slopeX,a.slopeY)
    const slide=eye?.287:slope>.68?.271:.017
    v.x+=slide*a.slopeX;v.y+=slide*a.slopeY
   }
   if(eye){
    // A sphere follows the downhill component. Local averaging and a
    // rolling threshold let it sleep on the broad, nearly flat mattress.
    if(!a.on&&p.z>mattressZ+r+.35&&p.z>0){
     const h=(x,y)=>digitSupport(shadow,x,y,p.z+1,r)
     const dx=h(p.x-1.3,p.y)-h(p.x+1.3,p.y)
     const dy=h(p.x,p.y-1.3)-h(p.x,p.y+1.3)
     const slope=Math.hypot(dx,dy)
     if(slope>.146&&age<105){
      const downhill=Math.min(.217/slope,.092)*(1-footSoft(60,105,age))
      v.x+=dx*downhill;v.y+=dy*downhill
     }
    }
    v.x*=a.drag;v.y*=a.drag
    w.x=lerp(w.x,-v.y/r,.797);w.y=lerp(w.y,v.x/r,.797)
    w.multiplyScalar(.957)
   }else{
    // Force from the whole contact patch, about the actual centre of mass.
    // Use rotational inertia and distance from the support, not the visual
    // bounding box as a lever. The equivalent impulse is speed limited.
    const arm=a.lever,torque=(1-footSoft(14,49,age))*(.588+Math.min(1.08,.155*impact))
     /(a.inertia+.54*(arm.x*arm.x+arm.y*arm.y))
    w.x+=arm.y*torque;w.y-=arm.x*torque
    w.multiplyScalar(.703+.045*footSoft(0,2,a.mass)).clampLength(0,.147)
    const drag=a.drag*(1-.13*footSoft(0,9,impact))
    v.x=(v.x+clamp(-arm.z*w.y*.21,-.092,.092))*drag
    v.y=(v.y+clamp(arm.z*w.x*.21,-.092,.092))*drag
   }
  }else{w.multiplyScalar(.991);a.contacts=0}
  const angle=w.length()
  if(!eye){
   a.previousCenter.copy(a.com)
   const target=contact?a.soft*(.236+.08*footSoft(.25,3.8,a.mass))*visceralSoftness():0
   const impulse=a.soft*footSoft(.81,9.94,impact)*.775*Math.sqrt(visceralSoftness())
   a.compressionV=(a.compressionV+.391*(target-a.compression)+impulse)*.635
   a.compression=clamp(a.compression+a.compressionV,0,a.soft)
  }
  if(angle>.00001)mesh.quaternion.premultiply(spin.setFromAxisAngle(axis.copy(w).normalize(),angle)).normalize()
  if(!eye){
   // Conserve the world centre as an asymmetric object tumbles in flight.
   project(a);p.add(a.previousCenter).sub(a.com)
   if(contact){
    const next=ground(a)
    if(next>=p.z-1.35)p.z=next
    else contact=false
   }
  }
  a.settling=contact&&v.lengthSq()<.00071&&angle<.00375&&Math.abs(a.compressionV)<.00041
 }

 function collide(a,b){
  if(a.rest&&b.rest||held?.a===a||held?.a===b||a.cord?.enabled||b.cord?.enabled)return
  // Resolve the shortest separating axis of the two projected hulls.
  // A long, thin piece must not share a small circular footprint with
  // a round one, nor push a second item before it has actually landed.
  const dx=a.p.x-b.p.x,dy=a.p.y-b.p.y,sum=a.reach+b.reach
  if(dx*dx+dy*dy>=sum*sum)return
  const vertical=Math.min(a.p.z+a.top-b.p.z-b.bottom,b.p.z+b.top-a.p.z-a.bottom)
  if(vertical<=.05)return
  let depth=Infinity,ox=0,oy=0
  if(a.part.eye&&b.part.eye){
   const d=Math.hypot(dx,dy)||.00001
   depth=Math.sqrt(Math.max(0,sum*sum-(a.p.z-b.p.z)**2))-d;ox=d>.0001?dx/d:1;oy=dy/d
  }else for(let i=0;i<8;i++){
   const {x,y}=directions[i],d=x*dx+y*dy
   const u=a.span[i+8]+b.span[i]-d,v=b.span[i+8]+a.span[i]+d
   if(u<.05||v<.05)return
   if(u<depth){ox=x;oy=y;depth=u}
   if(v<depth){ox=-x;oy=-y;depth=v}
  }
  if(depth<.05)return
  if(a.p.z>b.p.z?land(a,b):land(b,a))return
  const correction=Math.min(4.32,depth*.985,vertical*.89)
  const relative=ox*(a.velocity.x-b.velocity.x)+oy*(a.velocity.y-b.velocity.y)
  const kick=clamp(-relative*1.06+Math.min(.19,correction*.057),0,.52)
  for(let i=0;i<2;i++){
   const p=i?b:a,x=i?-ox:ox,y=i?-oy:oy
   const share=clamp((i?a:b).mass/(a.mass+b.mass),.126,.874)
   const motion=correction*share
   p.p.x=clamp(p.p.x+x*motion,area.x0,area.x1);p.p.y=clamp(p.p.y+y*motion,area.y0,area.y1)
   p.velocity.x+=x*kick*share;p.velocity.y+=y*kick*share
   p.rest=false;p.settling=false;p.idle=0
  }
 }
 // A re-grip, pause or reload cannot restart the transient response.
 function relaxation(a,now){
  const age=a.removedAt?(now-a.removedAt)*.001:100
  const fresh=a.active&&!placed(a.key)?1:footSoft(24,0,age)
  const old=a.pulse
  a.pulse=0
  if(!a.active&&a.spring&&s.motion&&age>=0&&age<4.3){
   const key=a.part.slice?.origin||a.key,heart=key==='heart',lung=key.endsWith('Lung')
   const t=age*(heart?1.43:lung?.61:.94)
   const envelope=Math.exp(-(heart?.69:1.16)*age)*footSoft(4.3,3.6,age)
   const beat=heart?.044*Math.max(0,Math.sin(t*6.283))**3:(lung?.026:.012)*Math.sin(t*6.283)
   a.pulse=beat*envelope
  }
  a.flexing=!!(old||a.pulse)
  return fresh
 }
 function update(t,view){
  hydrate();changed=!!held
  if(!pieces.size)return
  const dt=last<0?0:clamp(t-last,0,100)
  last=t;lag+=dt
  const visible=[],now=Date.now()
  for(const a of pieces.values()){
   const out=placed(a.key)
   if(!out&&!a.active){a.mesh.visible=false;continue}
   const fresh=relaxation(a,now)
   a.mesh.visible=!view
   if(!a.active&&!a.cord?.enabled)a.mesh.scale.copy(a.baseScale)
   if(!view){
    if(a.part.eye)patient.eyes.style(a.part,a.mesh)
    else if(a.part.brain)a.part.style(a.mesh,fresh)
    else if(a.part.vault)a.part.frame.value.setFromMatrix4(a.mesh.matrix)
    else patient.organs.looseStyle(a.part,a.mesh,fresh)
   }
   if(out||a.active)visible.push(a)
  }
  while(lag>=1000/60){
   lag-=1000/60
   if(held?.sling&&held.a.active)swingItem(held,true)
   for(const a of visible){
    const grip=held?.a===a?held:null
    if(a.cord?.enabled){
     if(a.cord.step(grip||(!bench&&simulation.anchors?.get(a)?.cord),visible))changed=true
    }else{
     if(!grip)integrate(a)
     a.spring?.step(grip)
    }
   }
   if(!bench&&(simulation.bonds?.mask&4))simulation.bonds.project(4,1)
   // Integrate all bodies at the same time before resolving pairs.
   // Only a body which survived the solver unperturbed can go to sleep.
   if(visible.length>1&&visible.some(a=>!a.rest&&!a.cord?.enabled&&held?.a!==a)){
    for(let pass=0;pass<2;pass++)for(let i=1;i<visible.length;i++)
     for(let j=0;j<i;j++)collide(visible[i],visible[j])
   }
   if(!bench&&(simulation.anchors?.mask&4))simulation.anchors.partStep()
   for(const a of visible)if(a.settling&&!a.rest&&!a.spring?.awake&&held?.a!==a){
    a.rest=true;a.idle=0;a.velocity.setScalar(0);a.spin.setScalar(0);a.compressionV=0
    record(a);pending=true
   }
  }
  for(const a of visible)if(!a.part.eye&&(!a.rest||a.settling||a.flexing)){
   const grip=held?.a===a?held:null
   if(a.cord?.enabled)a.cord.render(grip||(!bench&&simulation.anchors?.get(a)?.cord))
   else a.spring?.update(grip)
   showPose(a)
   if(a.rest)a.settling=false
  }
  if(!held&&pending&&visible.every(a=>a.rest)){
   pending=false
   if(!bench&&typeof save!=='undefined')save()
  }
 }
 // Reconstruct both halves from the saved material planes. Transfer
 // the exact pose of their picked parent, including any live rotation.
 function splitOrgan(q,site){
  const {part,d,mesh,axis,value}=site
  if(!mesh.visible||part.held)return false
  const origin=d.origin||part.key
  const pair=[-1,1].map(sign=>patient.organs.cavities.build({...d,origin,path:[...d.path,[axis,value,sign]]}))
  if(pair.some(p=>!p))return false
  mesh.updateWorldMatrix(true,false)
  const transform=new T.Matrix4().copy(model.matrixWorld).invert().multiply(mesh.matrixWorld)
  const old=q.loose
  if(old)restore(old.key)
  mesh.visible=false
  const pivot=part.pivot||new V()
  for(let j=0;j<2;j++){
   const child=pair[j],a=create(child)
   a.removedAt=old?old.removedAt:Date.now()
   transform.decompose(a.p,a.mesh.quaternion,a.baseScale)
   a.p.copy(child.pivot).sub(pivot).applyMatrix4(transform)
   const dir=new V().setComponent(axis,j?1:-1).applyQuaternion(a.mesh.quaternion)
   a.p.addScaledVector(dir,.82)
   a.mesh.scale.copy(a.baseScale);a.mesh.visible=true
   a.velocity.copy(old?.velocity||new V()).multiplyScalar(.5).addScaledVector(dir,.27)
   a.spin.setScalar(0);a.rest=a.active=a.settling=false
   a.on=null;a.idle=a.contacts=a.compression=a.compressionV=0
   a.spring?.reset();a.spring?.update(null)
   project(a);showPose(a);record(a)
  }
  site.pieces=pair
  changed=pending=true
  return true
 }
 function discard(key){
  const item=book.loose?.[key]
  if(!item||item.gone||held?.a.key===key)return false
  const a=pieces.get(key)
  if(a){
   a.mesh.visible=false;a.active=false;a.part.held=false;a.rest=true;a.pulse=0;a.flexing=false
   a.velocity.setScalar(0);a.spin.setScalar(0);a.cord?.reset();a.spring?.reset()
  }
  // A missing marker still belongs to its socket. It no longer owns a
  // rigid body, and cannot be picked or gathered by the archive.
  book.loose[key]={gone:true,region:item.region,slice:item.slice}
  changed=true
  return true
 }
 function restore(key){
  if(!book.loose?.[key])return false
  delete book.loose[key]
  const a=pieces.get(key)
  if(a){
   a.mesh.visible=false;a.active=false;a.part.held=false;a.pulse=0;a.flexing=false
   a.cord?.reset();a.spring?.reset()
  }
  changed=true;return true
 }
 function restoreRegion(p){
  for(const [k,item] of Object.entries(book.loose||{}))if(item.region===p)restore(k)
 }
 function specimen(source){
  if(!bench||organBone(source.index))return
  const a=create({...source,damage:0,localDamage:0,held:false})
  a.cord?.reset();a.spring?.reset()
  a.mesh.scale.setScalar(1);a.baseScale.setScalar(1);a.mesh.quaternion.identity()
  a.compression=a.compressionV=0;a.velocity.setScalar(0);a.spin.setScalar(0)
  a.rest=true;a.settling=false;a.contacts=0;a.fixtures=simulation.fixtures?.revision||0
  a.mesh.visible=true
  project(a);a.p.set(314,220,-a.bottom);a.spring?.update(null);showPose(a)
  record(a)
  return a
 }
 // Batch transfers use the same simulation state as a normal drop.
 // Preserve the rotation and the shape of a flexible tube for undo.
 function pack(a,x,y,z){
  if(held?.a===a||a.active||!placed(a.key)||a.part.vault)return
  record(a)
  const pose=book.loose[a.key]
  transport(a,x-a.p.x,y-a.p.y,z-a.p.z,true)
  return pose
 }
 function unpack(a,pose){
  const valid=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(Number.isFinite)
  if(held?.a===a||a.active||!placed(a.key)||!valid(pose?.point,3)||!valid(pose.rotation,4))return false
  restorePose(a,pose,valid)
  a.rest=false;a.contacts=0
  record(a);changed=true
  return true
 }
 function transport(a,x,y,z=0,drop=false){
  if(held?.a===a||a.active||!placed(a.key))return
  if(drop&&!bench)simulation.anchors?.forget(a)
  a.p.x+=x;a.p.y+=y;a.p.z+=z
  if(a.liftOff){a.liftOff.base.x+=x;a.liftOff.base.y+=y;a.liftOff.base.z+=z}
  if(drop){
   a.velocity.setScalar(0);a.spin.setScalar(0);a.on=null
   a.compression=a.compressionV=a.contacts=a.idle=0
   a.settling=a.rest=false
   a.spring?.reset();a.spring?.update(null)
  }
  if(a.cord?.enabled)a.cord.relocate(x,y,z,drop)
  showPose(a);record(a);changed=true
 }
 return {begin,move,turn,alignGrip,release,transport,pack,unpack,spill,update,headSource,splitOrgan,discard,restore,restoreRegion,hydrate,pieces,specimen,
  get moving(){return changed},get held(){return held}}
}
