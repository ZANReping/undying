// An occupied shoe has an empty interior. During withdrawal, resolve the
// original foot against the inside of the last. The opposite foot and the
// room still see the usual exterior body. All coordinates below are in the
// current foot frame (X across, Y towards the toes, Z above the insole).
function makeShoeContact(T,p,shoe,pivot,mesh,fit,origin,finish){
 const {id,key,tone}=shoe
 const V=T.Vector3,Q=T.Quaternion,slide=key==='slippers',open=key==='sandals',tall=key==='boots'
 const unit=new V(0,0,1),sideway=new V(0,1,0),axis=new V(1,0,0)
 const pose=new Q(),inv=new Q(),rot=new Q(),ankle=new V(),center=new V(),point=new V()
 const local=new V(),drive=new V(),force=new V(),impulse=new V(),velocity=new V()
 const edge=rig[id].parts.at(-1).edges.at(-1)
 const channel=shoeChannel(T,shoe,fit)
 const width=slide?2.05:open?1.75:1.42
 const exit=slide?tone===0?37:42:tall?channel.end+114:channel.end+6
 const pad=slide?.6:open?.75:1
 const pads=shoe.pads,projected=pads.map(pt=>pt.slice())
 const state={edge,mesh,channel,key,pads,projected,slide:0,step:0,speed:0,pressure:0,solve,clear}
 const tread=new T.Matrix4(),seatFrame=new T.Matrix4(),last=new Q().setFromAxisAngle(axis,sockBend)
 // Carry heel and ball supports across the change of ownership. Use
 // the predicted outsole before the room pushes the shoe off the bed.
 function projectTread(){
  state.step=state.slide+.001
  if(state.slide>25)return
  seatFrame.makeRotationFromQuaternion(rot.copy(last).multiply(inv))
  tread.makeRotationFromQuaternion(p.q).setPosition(point.copy(p.pos).sub(ankle))
   .premultiply(seatFrame).multiply(mesh.matrix)
  const sign=side(id)
  for(let j=0;j<pads.length;j++){
   const pt=pads[j],out=projected[j]
   point.set(sign*pt[0],pt[1]+34,pt[2]).applyMatrix4(tread)
   out[0]=point.x;out[1]=point.y-34;out[2]=point.z
  }
 }
 const leverage=tall?2.24:1
 const up=new V(),grip=new V()
 let previous=null,fromGrip=origin?.clone()
 function strain(){
  drive.copy(p.goal).sub(center).applyQuaternion(inv).sub(grip)
  const axial=Math.max(0,drive.y),shear=Math.hypot(drive.x,drive.z)
  const effort=Math.max(0,Math.hypot(axial,shear*(slide?.92:.81))+.49*Math.min(0,drive.y))
  // A compressed boot shaft can move the picked vertex several units.
  // Do not turn its own recovery into fresh input after a reversal.
  return leverage*(fromGrip?Math.min(effort,p.goal.distanceTo(fromGrip)):effort)
 }
 function release(){
  // Release the work stored in the pointer spring, including a quick
  // swipe whose down/up events arrived between two physics ticks.
  frame()
  if(previous!==p.grasp)grip.copy(p.grasp)
  const pull=strain()-state.slide
  const speed=state.speed
  state.speed=clamp(speed+clamp(pull*.175,-6,tall?16.4:12.5),-6,tall?16.4:12.5)
  previous=fromGrip=null
 }
 function clear(refit=false){
  p.ignore=p.fitting=p.released=null
  state.restore?.()
  if(state.hook&&p.held){
   const {face,weights}=state.hook,P=mesh.geometry.attributes.leather.array
   p.grasp.fromArray(P,face.a*3).multiplyScalar(weights.x)
    .addScaledVector(point.fromArray(P,face.b*3),weights.y)
    .addScaledVector(point.fromArray(P,face.c*3),weights.z).applyMatrix4(mesh.matrix)
  }
  finish(refit)
 }
 function frame(){
  const {a,b}=edge
  const z=nodeHeight(id,a),dz=nodeHeight(id,b)-z
  const pitch=Math.atan2(dz,dist(a,b)),yaw=downAngle(a,b),roll=(edge.roll||0)+(edge.mount||0)
  pose.setFromAxisAngle(unit,yaw)
   .multiply(rot.setFromAxisAngle(axis,pitch))
   .multiply(rot.setFromAxisAngle(sideway,-roll))
   .multiply(rot.setFromAxisAngle(axis,sockBend))
  inv.copy(pose).invert()
  const f=(518-a.by)/(b.by-a.by)
  ankle.set(lerp(a.x,b.x,f),lerp(a.y,b.y,f),z+dz*f)
  center.copy(pivot).applyQuaternion(pose).add(ankle)
 }
 function solve(dt){
  const owner=rig[id].parts.at(-1)
  if(owner.gone||owner.edges.at(-1)!==edge||p.fixed||s.footwear[id-5].shoe!=='none'){clear();return}
  frame()
  local.copy(p.pos).sub(center).applyQuaternion(inv)
  if(p.held&&p.grasp!==previous){
   previous=p.grasp
   grip.copy(p.grasp)
   if(state.slide>0){
    grip.copy(p.goal).sub(center).applyQuaternion(inv)
    grip.y-=state.slide/leverage
   }
  }
  const along=state.slide
  // A shear at a sloping sidewall has a tangent along the opening.
  // Limit the available work to the distance pulled: a still hand
  // cannot continue to feed the shoe towards the toes.
  if(p.held){
   const target=Math.min(exit+4,strain())
   const v=clamp((target-along)*.37,-5.7,9.3)
   state.speed=lerp(state.speed,v,1-Math.pow(.16,dt))
  }else{
   // Only momentum, gravity along the occupied shaft and the reaction
   // of its elastic lip act after release. A reversed pull can resettle.
   const angle=clamp(along/channel.end,0,1)*sockBend
   up.set(0,Math.sin(angle),-Math.cos(angle)).applyQuaternion(pose)
   const g=-.496*up.z-.6*footSoft(.74,.08,along/exit)
   state.speed=clamp((state.speed+g*dt)*(1-.005*dt),-9,17)
   drive.multiplyScalar(1-.55*dt)
  }
  state.slide=clamp(along+state.speed*dt,0,exit)
  channel.solve(state.slide)
  const bearing=footSoft(exit,exit-11,state.slide)
  const radius=width+(1-bearing)*8
  const angle=(tall?.022:.04)+(1-bearing)*.11
  const vx=clamp(drive.x,-radius,radius)
  const vz=clamp(drive.z,slide?-2:-1,.49)
  const k=1-Math.pow(.28,dt)
  // Transform the two constrained contacts back through the pivot of
  // this rigid body. Held orientation is free outside the lining.
  const slip=rot.setFromAxisAngle(axis,channel.pitch)
  point.copy(pivot).applyQuaternion(slip).sub(pivot)
  point.x=lerp(clamp(local.x,-radius,radius),vx,k)
  point.y+=channel.y;point.z+=channel.z+vz
  rot.premultiply(pose)
  const twist=rot.angleTo(p.q)
  if(twist>angle)p.q.slerp(rot,1-angle/twist)
  point.applyQuaternion(pose).add(center)
  velocity.subVectors(point,p.pos).multiplyScalar(1/dt).add(p.velocity).clampLength(0,14)
  p.velocity.copy(velocity)
  p.pos.copy(point)
  projectTread()
  // The normal impulse on the leather has an equal direction of
  // pressure against the foot. Bound the impulse per unit of time
  // independent of the number of overlapping toe capsules.
  force.set(drive.x-vx,Math.min(0,drive.y),drive.z-vz)
  state.pressure=pad*bearing*Math.min(1,force.length()/12)
  impulse.copy(force).clampLength(0,8).applyQuaternion(pose).multiplyScalar(.036*dt*pad*bearing)
  for(const node of [edge.a,edge.b]){
   if(!node.invMass)continue
   const share=node===edge.a?.44:.71
   node.px-=impulse.x*share;node.py-=impulse.y*share
   node.liftV=clamp((node.liftV||0)+impulse.z*share,-4,9)
  }
  if(!p.held&&state.slide<.02&&state.speed<=0){clear(true);return}
  if(state.slide>=exit-.42){
   // Free rotation starts at the release attitude. The user's next
   // twist must not snap the shaft back to its worn orientation.
   if(p.held){if(p.target.angleTo(p.homeQ)<.0001)p.target.copy(p.q)}
   else{p.velocity.clampLength(0,6);p.spin.clampLength(0,.11)}
   clear()
  }
 }
 p.ignore=g=>g.c?.id===id&&(g.e===edge||g.e?.b===edge.a)
 p.released=release
 return state
}

// Live inside surface for a shoe in contact with a foot. Slice the posed
// skin obliquely between shin and instep. Each slice is the intersection
// of supporting half planes, so the heel, toes and either ankle retain
// their actual asymmetric widths. Runs only for the shoe being pulled.
function shoeLining(T,pattern,id){
 const V=T.Vector3,M=T.Matrix4
 const c=Math.cos(sockBend*.5),sine=Math.sin(sockBend*.5)
 const dirs=20,stride=dirs,N=242,base=148
 const dx=new Float32Array(dirs),dz=new Float32Array(dirs)
 for(let i=0;i<dirs;i++){
  dx[i]=Math.cos(i*Math.PI*2/dirs);dz[i]=Math.sin(i*Math.PI*2/dirs)
 }
 const hull=new Float32Array(N*dirs),surface=hull.slice(),slope=hull.slice(),norm=hull.slice()
 const load=hull.slice(),patch=hull.slice(),mask=new Uint32Array(N)
 const upper=new V(),x=new V(),y=new V(),z=new V(),origin=new V(),q=new V()
 const frame=new M(),fromWorld=new M(),local=new M(),back=new M(),world=new M()
 const {contact,bind}=pattern,posed=new Float32Array(contact.length*3)
 const saved=[],correction=new V()
 let freeShaft=null
 let old=null,oldNormal=null,prior=null,source=null,smooth=null
 function upload(attr){
  attr.clearUpdateRanges()
  attr.addUpdateRange(0,attr.array.length)
  attr.needsUpdate=true
 }
 function restore(){
  if(old){
   const {array:P}=old
   for(let j=0;j<saved.length;j+=4){
    const k=saved[j];P[k]=saved[j+1];P[k+1]=saved[j+2];P[k+2]=saved[j+3]
   }
   if(oldNormal){
    P.set(freeShaft.position);oldNormal.array.set(freeShaft.normal)
    freeShaft=null
    upload(oldNormal);oldNormal=null
   }
   saved.length=0;upload(old);old=null
  }
  const changed=prior
  prior=false
  return changed
 }
 // Keep the picked barycentric location attached to the deforming
 // tongue or boot shaft, even after transfer to the rigid body.
 function locate(prop,seat,P){
  const {face,weights}=seat.hook
  prop.grasp.fromArray(P,face.a*3).multiplyScalar(weights.x)
   .addScaledVector(q.fromArray(P,face.b*3),weights.y)
   .addScaledVector(q.fromArray(P,face.c*3),weights.z)
   .applyMatrix4(seat.mesh.matrix)
 }
 function apply(P,marks,rows,item,prop){
  const r=rows?.[552]
  const seat=prop?.fitting
  if(!r)return false
  if(seat)seat.restore=restore
  const part=rig[id].parts.at(-1),low=Math.max(item.key==='boots'?382:463,part.nodes[0].by)
  const display=seat?seat.mesh:item.mesh
  const {position}=display.geometry.attributes
  const A=position.array
  const sideSign=side(id)
  x.set(r.c*r.ct+r.s*r.sp*r.st,r.s*r.ct-r.c*r.sp*r.st,r.cp*r.st).multiplyScalar(sideSign)
  y.set(-r.s*r.cp,r.c*r.cp,r.sp)
  z.set(-r.c*r.st+r.s*r.sp*r.ct,-r.s*r.st-r.c*r.sp*r.ct,r.cp*r.ct)
  origin.set(r.x,r.y,r.z).addScaledVector(y,-34)
  q.copy(y).multiplyScalar(c).addScaledVector(z,sine)
  z.multiplyScalar(c).addScaledVector(y,-sine)
  frame.makeBasis(x,q,z).setPosition(origin)
  fromWorld.copy(frame).invert()
  if(prop)world.makeRotationFromQuaternion(prop.q).setPosition(prop.pos).multiply(display.matrix)
  else world.copy(display.matrix)
  if(seat&&seat.channel.collar){
   oldNormal=display.geometry.attributes.normal
   freeShaft=seat.untouched??={position:display.geometry.attributes.leather.array,normal:oldNormal.array.slice()}
   followShaft(T,seat.channel,seat.slide,rows,sideSign,world,position,oldNormal.array)
   old=position;upload(old);upload(oldNormal)
  }
  local.multiplyMatrices(fromWorld,world)
  back.copy(local).invert()
  let begin=N,end=-1
  hull.fill(-1e4)
  for(let i=0,j=0;i<contact.length;i++,j+=3){
   const k=contact[i]
   if(bind[k+1]<low){posed[j+1]=-1;continue}
   q.fromArray(P,k).applyMatrix4(fromWorld)
   const v=q.y+base,h=Math.round(v)
   if(h<2||h>=N-2){posed[j+1]=-1;continue}
   posed[j]=q.x;posed[j+1]=v;posed[j+2]=q.z
   begin=Math.min(begin,h);end=Math.max(end,h)
   for(let t=0,a=h*stride;t<dirs;t++,a++){
    const d=q.x*dx[t]+q.z*dz[t]
    if(d>hull[a])hull[a]=d
   }
  }
  if(end-begin<6)return false
  // Fill empty slices in sparse parts of the shin. Smooth the support
  // distance before differentiating so pressure does not follow a
  // tessellation edge as the heel turns.
  for(let j=begin+1;j<end;j++){
   if(hull[j*stride]>-9999)continue
   let hi=j+1
   while(hull[hi*stride]<-9999)hi++
   for(let h=j;h<hi;h++)for(let t=0;t<dirs;t++){
    hull[h*stride+t]=lerp(hull[(j-1)*stride+t],hull[hi*stride+t],(h-j+1)/(hi-j+1))
   }
   j=hi
  }
  const start=begin*stride,stop=(end+1)*stride
  for(let i=start;i<stop;i++){
   const a=i<start+stride?i:i-stride,b=i>=stop-stride?i:i+stride
   surface[i]=hull[i]*.46+.27*(hull[a]+hull[b])
  }
  for(let i=start;i<stop;i++){
   const a=i<start+stride?i:i-stride,b=i>=stop-stride?i:i+stride
   const f=slope[i]=clamp(.5*(surface[b]-surface[a]),-2.9,2.9)
   norm[i]=1/Math.sqrt(1+f*f)
  }
  const supported=s.footwear?.[id-5]?.sock!=='none'
  const pad=supported?1.12:.46
  const pressure=seat?.pressure??(prop?.held?.72:Math.min(1,(item.step||0)*.082))
  const sharing=.14+.24*pressure
  load.fill(0)
  // All the laces, piping, straps and welt sample the same smooth
  // contact normal. Offset in shoe space without scaling the last.
  for(let k=0;k<A.length;k+=3){
   q.fromArray(A,k).applyMatrix4(local)
   const v=q.y+base
   if(v<begin||v>=end||Math.abs(q.x)>30)continue
   const h=Math.floor(v),f=v-h,at=h*stride
   let plane=-1,dist=1e4
   for(let t=0,i=at;t<dirs;t++,i++){
    const d=(surface[i]+f*(surface[i+stride]-surface[i])-q.x*dx[t]-q.z*dz[t])*lerp(norm[i],norm[i+stride],f)
    if(d<dist){dist=d;plane=i}
    if(dist<=-pad)break
   }
   if(plane<0||dist<=-pad)continue
   let u=0,w=0,l=0,m=0
   for(let t=0,i=at;t<dirs;t++,i++){
    const d=(surface[i]+f*(surface[i+stride]-surface[i])-q.x*dx[t]-q.z*dz[t])*lerp(norm[i],norm[i+stride],f)
    const weight=Math.max(0,1-(d-dist)*.64)
    const strength=weight*weight*lerp(norm[i],norm[i+stride],f)
    u+=dx[t]*strength;w+=dz[t]*strength;m+=weight*weight;l-=lerp(slope[i],slope[i+stride],f)*strength
   }
   const amount=Math.min(1.54,(dist+pad)*sharing)
   load[plane]=Math.max(load[plane],amount)
   load[plane+stride]=Math.max(load[plane+stride],amount)
   const shift=Math.min(6.2,dist+pad-.28*amount+.19*footSoft(0,1,dist+pad))*footSoft(end,end-3,v)*footSoft(begin,begin+3,v)
   correction.set(u,l,w)
   const balance=Math.min(1,correction.length()/(.72*m+.00001))
   correction.transformDirection(back).multiplyScalar(shift*balance)
   saved.push(k,A[k],A[k+1],A[k+2])
   A[k]+=correction.x;A[k+1]+=correction.y;A[k+2]+=correction.z
  }
  if(!saved.length){
   if(seat?.hook)locate(prop,seat,A)
   return false
  }
  const rest=display.geometry.attributes.leather
  if(rest!==source){source=rest;smooth=shoeCage(rest.array)}
  smooth(A,saved)
  if(seat?.hook)locate(prop,seat,A)
  old=position;upload(position);prior=true
  // Spread pressure over neighbouring sections. A copy on an adjacent
  // UV island follows exactly the same support planes, without using
  // the split shading normals as a source of displacement.
  patch.fill(0);mask.fill(0)
  for(let h=begin;h<=end;h++)for(let t=0;t<dirs;t++){
   const a=h*stride+t
   if(!load[a])continue
   for(let j=Math.max(begin,h-4);j<=Math.min(end,h+4);j++){
    const value=load[a]*footSoft(5,0,Math.abs(h-j))
    const i=j*stride+t
    patch[i]=Math.max(patch[i],value)
    mask[j]|=1<<t
   }
  }
  for(let i=0,j=0;i<contact.length;i++,j+=3){
   const v=posed[j+1]
   if(v<begin||v>=end)continue
   const h=Math.floor(v),at=h*stride,f=v-h
   let bits=mask[h]|mask[h+1]
   if(!bits)continue
   let u=0,l=0,w=0,mag=0
   for(;bits;bits&=bits-1){
    const t=31-Math.clz32(bits&-bits),a=at+t
    const p=patch[a]+f*(patch[a+stride]-patch[a])
    if(p<.005)continue
    const d=(surface[a]+f*(surface[a+stride]-surface[a])-posed[j]*dx[t]-posed[j+2]*dz[t])*norm[a]
    if(d>3.7)continue
    const force=p*footSoft(3.7,.1,d),gain=force*norm[a]
    u-=dx[t]*gain;l+=slope[a]*gain;w-=dz[t]*gain
    mag=Math.max(mag,force)
   }
   if(mag<.004)continue
   const k=contact[i]
   upper.set(u,l,w).transformDirection(frame).multiplyScalar(mag*footSoft(begin,begin+3,v)*footSoft(end,end-2,v))
   marks.push(k,P[k],P[k+1],P[k+2])
   P[k]+=upper.x;P[k+1]+=upper.y;P[k+2]=offsetFloorContact(P[k+2],upper.z)
  }
  return true
 }
 return {restore,apply}
}

// The back edge of a shoe bears on the heel until the heel clears
// the counter. The near end of the toe box bears in the opposite
// direction. Solve pitch at that pair of contacts in the sole plane.
// Use the fitted stocking sections as the inside centre line, including
// the turn from ankle to forefoot and the straight shaft on a boot.
function shoeChannel(T,item,fit){
 const {key}=item,flat=key==='slippers',boot=key==='boots',trainer=key==='sneakers'
 const {lines}=fit,end=lines.at(-1).d-1.9
 const first=-121,n=Math.ceil(end)-first+1
 const v=new Float32Array(n),w=v.slice(),mid=v.slice()
 for(let j=0;j<n;j++){
  const t=j+first,b=soleBasis(t)
  let sum=0,y=0,x=0
  for(const line of lines){
   const weight=Math.max(0,1-Math.abs(t-line.d)/13)
   sum+=line.h*weight;y+=weight;x+=line.x*weight
  }
  const m=sum/y;mid[j]=x/y
  v[j]=b.y-b.s*m;w[j]=b.z+b.c*m
 }
 const toe=new T.Vector3(),current=new T.Vector3()
 function sample(t,out){
  const x=clamp(t-first,0,n-1.0001),j=Math.floor(x),f=x-j
  const a=lerp(v[j],v[j+1],f),b=lerp(w[j],w[j+1],f)
  out.y=soleC*a+soleD*b;out.z=soleC*b-soleD*a
  return out
 }
 sample(end,toe)
 const heelT=trainer||boot?-8.9:-5.85
 const heelH=trainer||boot?7.2:15.2
 // Four independent radial clearances. A loaded ankle has much
 // more travel under the heel than at the sides of the arch.
 const collar=boot||key==='sandals'||trainer||key==='heels'&&item.tone===1
 const radii=new Float32Array(n*4)
 if(collar)for(let j=0;j<n;j++){
  const t=first+j
  let mass=0
  for(let k=0;k<lines.length;k++){
   const line=lines[k],g=Math.max(0,1-Math.abs(line.d-t)/6.4)
   if(!g)continue
   for(let a=0;a<4;a++){
    const r=fit.radii[k*sockColumns+a*(sockColumns>>2)]
    const offset=!a?line.h-w[j]:a===2?w[j]-line.h:0
    radii[4*j+a]+=g*(r+(t<14?offset:0))
   }
   mass+=g
  }
  for(let k=0;k<4;k++)radii[4*j+k]/=mass||1
 }
 const channel={end,v,w,mid,first,boot,collar,radii,solve,pitch:0,y:0,z:0}
 function solve(travel){
  if(flat){channel.y=travel;channel.z=0;return}
  const station=end-travel
  sample(station,current)
  const y=current.y-heelT,z=current.z+heelH
  // A rounded heel rolls on the backstay. The constraint is inactive
  // when the backstay is behind the heel or below the ball of the foot.
  const contact=t=>{
   const c=Math.cos(t),s=Math.sin(t)
   const a=toe.y-c*y+s*z,h=-toe.z+s*y+c*z
   const dx=Math.max(0,6-a),dh=Math.max(0,h-20-(boot?6:7.6)*footSoft(5,36,a))
   return dx*dx+dh*dh<13.4*13.4
  }
  const upper=sockBend
  let lo=0,hi=upper
  // The tangent of a finite toe pocket spans several sections.
  // Its mean normal sets the lower angular limit as the foot flexes.
  for(let d=-25;d<=25;d+=5)lo+=(upper-clamp((station+d-14)/sockRadius,0,upper))/11
  if(!boot)lo*=.76
  if(contact(lo)){
   for(let i=0;i<9;i++){
    const t=(lo+hi)*.5
    if(contact(t))lo=t;else hi=t
   }
  }
  const pitch=lo*footSoft(0,10,travel)
  const c=Math.cos(pitch),s=Math.sin(pitch)
  channel.pitch=pitch
  channel.y=toe.y-c*current.y+s*current.z
  channel.z=toe.z-s*current.y-c*current.z-(boot?.72:2.1)*footSoft(20,34,travel)*footSoft(73,57,travel)
 }
 return channel
}

// Contact rings along the soft shaft. Each ring that still surrounds
// the leg rides the actual neighbouring skin stations. Beyond the toes
// the same cuff recovers the free orientation of the leather.
function followShaft(T,channel,slide,rows,sign,world,attribute,N){
 const {first,end,v,w,mid,radii}=channel
 const inv=world.clone().invert()
 const origin=new T.Vector3(),X=new T.Vector3(),Y=new T.Vector3(),Z=new T.Vector3()
 const station=channel.station??=new Float32Array(148*10)
 const spread=channel.spread??=new Float32Array(148*4)
 const yFirst=channel.boot?-119:-24,yLast=channel.boot?26:22
 const fallback=rows[552]
 let near=518
 while(near>380&&rows[near-1])near--
 for(let d=yFirst;d<=yLast;d++){
  const t=d+slide,a=clamp(Math.floor(t)-first,7,v.length-8),i=d-first
  const k=(d-yFirst)*10
  const f=clamp(t-first-a,0,1)
  const v0=lerp(v[a],v[a+1],f),w0=lerp(w[a],w[a+1],f)
  const r=t<0?rows[Math.max(near,Math.floor(518+t))]||fallback:fallback
  X.set(r.c*r.ct+r.s*r.sp*r.st,r.s*r.ct-r.c*r.sp*r.st,r.cp*r.st).multiplyScalar(sign)
  Y.set(-r.s*r.cp,r.c*r.cp,r.sp)
  Z.set(-r.c*r.st+r.s*r.sp*r.ct,-r.s*r.st-r.c*r.sp*r.ct,r.cp*r.ct)
  const cx=lerp(mid[a],mid[a+1],f)
  origin.set(r.x,r.y,r.z).addScaledVector(X,cx).addScaledVector(Z,w0)
  origin.addScaledVector(Y,r===fallback?v0-34:t-Math.max(near-518,Math.floor(t)))
  // Rotate the section into the tangent of the posed arch instead of
  // stretching the front rim when it rounds the ankle.
  const angle=.48*Math.atan2(w[a+7]-w[a-7],v[a+7]-v[a-7])*footSoft(-6,13,t)+
   .52*clamp((t-14)/sockRadius,0,sockBend)
  const c=Math.cos(angle),s=Math.sin(angle)
  Z.multiplyScalar(c).addScaledVector(Y,-s)
  origin.addScaledVector(X,-mid[i]).addScaledVector(Z,-w[i])
  origin.applyMatrix4(inv)
  X.transformDirection(inv);Z.transformDirection(inv)
  X.toArray(station,k);Z.toArray(station,k+3);origin.toArray(station,k+6)
  station[k+9]=footSoft(yLast,channel.boot?-5:2,d)*footSoft(end+4,end-17,t)
  for(let b=0;b<4;b++){
   const r=lerp(radii[a*4+b],radii[(a+1)*4+b],f)
   spread[(d-yFirst)*4+b]=clamp(r-radii[i*4+b],-.35,b===2?10:6.2)
  }
 }
 const A=attribute.array
 for(let k=0;k<A.length;k+=3){
  const x=A[k],y=A[k+1],z=A[k+2]
  if(y>=yLast||y<yFirst)continue
  const l=Math.floor(y),j=(l-yFirst)*10,f=y-l
  const b=lerp(station[j+9],station[j+19],f)
  if(b<=.00001)continue
  const ux=x-mid[l-first],uz=z-w[l-first]
  const jx=4*(l-yFirst)+(ux>0?1:3),jz=4*(l-yFirst)+(uz>0?0:2)
  const span=Math.max(10.5,Math.sqrt(ux*ux+uz*uz))
  const px=x+ux*lerp(spread[jx],spread[jx+4],f)/span
  const pz=z+uz*lerp(spread[jz],spread[jz+4],f)/span
  const ux0=station[j]+f*(station[j+10]-station[j])
  const ux1=station[j+1]+f*(station[j+11]-station[j+1])
  const ux2=station[j+2]+f*(station[j+12]-station[j+2])
  const uz0=station[j+3]+f*(station[j+13]-station[j+3])
  const uz1=station[j+4]+f*(station[j+14]-station[j+4])
  const uz2=station[j+5]+f*(station[j+15]-station[j+5])
  A[k]=x+b*(ux0*px+uz0*pz+station[j+6]+f*(station[j+16]-station[j+6])-x)
  A[k+1]=y+b*(ux1*px+uz1*pz+station[j+7]+f*(station[j+17]-station[j+7])-y)
  A[k+2]=z+b*(ux2*px+uz2*pz+station[j+8]+f*(station[j+18]-station[j+8])-z)
  const nx=N[k],ny=N[k+1],nz=N[k+2]
  const sx=nx+b*(ux0*nx+(uz1*ux2-uz2*ux1)*ny+uz0*nz-nx)
  const sy=ny+b*(ux1*nx+(uz2*ux0-uz0*ux2)*ny+uz1*nz-ny)
  const sz=nz+b*(ux2*nx+(uz0*ux1-uz1*ux0)*ny+uz2*nz-nz)
  const length=1/(Math.sqrt(sx*sx+sy*sy+sz*sz)||1)
  N[k]=sx*length;N[k+1]=sy*length;N[k+2]=sz*length
 }
}

// Share the contact offset between neighbours, including separate trim
// and stitch strips. The cage is in rest space, so coincident vertices
// never get different offsets just because the UV chart changed.
function shoeCage(source){
 const interval=3.25
 const index=new Uint32Array(source.length/3)
 const frac=new Float32Array(source.length)
 const dims=[0,0,0],min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity]
 for(let k=0;k<source.length;k++){
  const a=k%3;min[a]=Math.min(min[a],source[k]);max[a]=Math.max(max[a],source[k])
 }
 for(let i=0;i<3;i++)dims[i]=Math.ceil((max[i]-min[i])/interval)+2
 const sy=dims[0],sz=sy*dims[1],cells=sz*dims[2]
 const offset=[0,1,sy,sy+1,sz,sz+1,sz+sy,sz+sy+1]
 const vectors=new Float32Array(cells*3),mass=new Float32Array(cells)
 for(let k=0,j=0;k<source.length;k+=3,j++){
  const x=(source[k]-min[0])/interval,y=(source[k+1]-min[1])/interval,z=(source[k+2]-min[2])/interval
  const u=Math.floor(x),v=Math.floor(y),w=Math.floor(z)
  frac[k]=x-u;frac[k+1]=y-v;frac[k+2]=z-w
  index[j]=u+v*sy+w*sz
  for(let n=0;n<8;n++){
   const h=index[j]+offset[n]
   mass[h]+=(n&1?frac[k]:1-frac[k])*(n&2?frac[k+1]:1-frac[k+1])*(n&4?frac[k+2]:1-frac[k+2])
  }
 }
 const delta=new Float32Array(source.length)
 return function relax(A,saved){
  // Scatter loads, then sample the resulting trilinear displacement.
  // Retain a small bounded local offset at very narrow leather edges.
  for(let i=0;i<saved.length;i+=4){
   const k=saved[i],j=k/3
   const x=delta[k]=A[k]-saved[i+1],y=delta[k+1]=A[k+1]-saved[i+2],z=delta[k+2]=A[k+2]-saved[i+3]
   A[k]=saved[i+1];A[k+1]=saved[i+2];A[k+2]=saved[i+3]
   for(let n=0;n<8;n++){
    const h=index[j]+offset[n],b=h*3
    const w=(n&1?frac[k]:1-frac[k])*(n&2?frac[k+1]:1-frac[k+1])*(n&4?frac[k+2]:1-frac[k+2])/(mass[h]+.0001)
    vectors[b]+=x*w;vectors[b+1]+=y*w;vectors[b+2]+=z*w
   }
  }
  saved.length=0
  for(let k=0,j=0;k<A.length;k+=3,j++){
   let x=0,y=0,z=0
   for(let n=0;n<8;n++){
    const h=(index[j]+offset[n])*3
    if(!(vectors[h]||vectors[h+1]||vectors[h+2]))continue
    const w=(n&1?frac[k]:1-frac[k])*(n&2?frac[k+1]:1-frac[k+1])*(n&4?frac[k+2]:1-frac[k+2])
    x+=w*vectors[h];y+=w*vectors[h+1];z+=w*vectors[h+2]
   }
   if(!(x||y||z||delta[k]||delta[k+1]||delta[k+2]))continue
   saved.push(k,A[k],A[k+1],A[k+2])
   A[k]+=x+clamp((delta[k]-x)*.43,-.28,.28)
   A[k+1]+=y+clamp((delta[k+1]-y)*.43,-.28,.28)
   A[k+2]+=z+clamp((delta[k+2]-z)*.43,-.28,.28)
  }
  vectors.fill(0);delta.fill(0)
 }
}
