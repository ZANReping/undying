// Movable ward contents. Each object owns its contact shapes in local
// space. The furniture, character and all free bodies use the same bed
// coordinates, so a moved object leaves no collider at its starting point.
function makeProps(T,room,fixtures,contact){
 const V=T.Vector3,Q=T.Quaternion
 const list=[],items=new Map(),active=new Set(),liquids=new Set(),supported=new Set(),bearings=new Map()
 const delta=new V(),offset=new V(),lever=new V(),normal=new V(),ang=new V(),arm=new V()
 const dir=new V(),spin=new Q(),basis=new T.Matrix3(),rotation=new T.Matrix4()
 const h={depth:0},origin={x:0,y:0,z:0,k:0}
 const probe={a:origin,b:origin,l2:0,x:0,y:0,z:0,r:1,g:{c:{id:1}}}
 const zAxis=new V(0,0,1),assemblies=new Set(),rimReaction=new V()
 let handMotion=null,handTrace=null,lastTurn=-Infinity
 let held=null,settled=0,pending=false,revision=0
 const settleSteps=19
 const finite=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(Number.isFinite)
 function solid(p,b){
  const [w,d,height]=b.size,r=Math.min(b.round||0,w*.49,d*.49,height*.49)
  const m=new V(...(b.center||[0,0,0])),q=b.q?.clone()||new Q()
  const v={axis:new Array(9),hx:w/2-r,hy:d/2-r,hz:height/2-r,r,type:'box',g:p,center:m,q}
  const sample=(x,y,z,r)=>{
   const s=new V(x,y,z).applyQuaternion(q).add(m)
   p.samples.push({local:s,r,at:new V()})
  }
  if(b.capsule){
   const sr=Math.min(w,height)*.5
   const steps=clamp(Math.ceil(height/Math.max(1.55,sr*1.07)),3,74)
   v.hx=v.hy=0;v.hz=height*.5-sr;v.r=sr
   for(let i=0;i<=steps;i++)sample(0,0,lerp(-v.hz,v.hz,i/steps),sr)
  }else if(b.cylinder){
   // The collision library uses the local Y axis for a cylinder.
   const radius=w/2,half=height/2
   Object.assign(v,{hx:radius,hy:half,hz:radius,r:0,type:'cylinder'})
   const steps=clamp(Math.ceil(height/Math.max(3,radius*1.16)),2,36)
   const sr=Math.min(radius,half)
   for(let i=0;i<=steps;i++)sample(0,0,lerp(-half+sr,half-sr,i/steps),sr)
   if(!b.capsule){
    const rt=Math.min(radius*.29,half)
    for(let j=0;j<8;j++){
     const t=Math.PI*j*.25
     for(const side of [-1,1])sample((radius-rt)*Math.cos(t),(radius-rt)*Math.sin(t),side*(half-rt),rt)
    }
   }
   q.multiply(new Q().setFromAxisAngle(new V(1,0,0),Math.PI/2))
  }else{
   const sr=Math.min(w,d,height)*.49
   const nx=clamp(Math.ceil(w/Math.max(2*sr,12)),1,6),ny=clamp(Math.ceil(d/Math.max(2*sr,12)),1,6)
   const nz=height>4*sr?2:1
   for(let i=0;i<=nx;i++)for(let j=0;j<=ny;j++)for(let k=0;k<=nz;k++){
    if(i===0||j===0||i===nx||j===ny||k===0||k===nz)
     sample((w-2*sr)*(i/nx-.5),(d-2*sr)*(j/ny-.5),(height-2*sr)*(k/nz-.5),sr)
   }
  }
  p.volumes.push(v)
 }
 function sync(p){
  for(const b of p.volumes){
   const m=b.axis
   basis.setFromMatrix4(rotation.makeRotationFromQuaternion(spin.copy(p.q).multiply(b.q))).toArray(m)
   const pos=delta.copy(b.center).applyQuaternion(p.q).add(p.pos)
   b.cx=pos.x;b.cy=pos.y;b.cz=pos.z
   const size=i=>Math.abs(m[i])*b.hx+Math.abs(m[i+3])*b.hy+Math.abs(m[i+6])*b.hz+b.r
   const x=size(0),y=size(1),z=size(2)
   b.x0=pos.x-x;b.x1=pos.x+x;b.y0=pos.y-y;b.y1=pos.y+y;b.z0=pos.z-z;b.z1=pos.z+z
  }
  fixtures.bounds(p)
  for(const s of p.samples)s.at.copy(s.local).applyQuaternion(p.q).add(p.pos)
  p.sampleBounds?.()
  p.x=p.pos.x;p.y=p.pos.y
 }
 function reshape(p,shapes){
  p.samples.length=p.volumes.length=0
  for(const b of shapes)solid(p,b)
  sync(p)
  let radius=0
  for(const s of p.samples)radius=Math.max(radius,s.local.length()+s.r)
  p.radius=radius;p.inertia=.36*radius*radius+1
  if(p.placed&&!p.fixed)wake(p)
 }
 function add(key,label,group,options){
  const {dock=null,mass=1,fluid=null,record=true,kind='supply'}=options
  const pos=group.position,q=group.quaternion
  room.add(group);group.name=label
  const home=pos.clone()
  if(dock){pos.x+=dock.x;pos.y+=dock.y;pos.z+=dock.group.position.z}
  const p={group,pos,q,key,label,kind,home,homeQ:q.clone(),base:dock,dock,local:home.clone(),mass,
   velocity:new V(),spin:new V(),last:new V(),drive:new V(),goal:new V(),target:new Q(),fluid,record,
   mobile:true,samples:[],volumes:[],sleep:true,still:0,held:false,placed:false,changed:false}
  reshape(p,options.shapes)
  p.shadow=contact(room,pos.x,pos.y,0,1,1,.6)
  p.shadow.visible=false
  list.push(p);items.set(key,p)
  fixtures.track(p)
  p.placed=true
  if(fluid)fluid.update(p,0,0,true)
  shade(p)
  return p
 }
 // Original supply objects are kept off-scene only for a full
 // new-game reset. A layout reset must not undo a disposal.
 function shelve(p,off){
  if(off){
   simulation.anchors?.forget(p)
   if(held===p)release()
   active.delete(p);liquids.delete(p);supported.delete(p);bearings.delete(p)
   fixtures.forget(p);items.delete(p.key);list.splice(list.indexOf(p),1)
   p.group.removeFromParent();p.shadow.visible=false
  }else{
   room.add(p.group);items.set(p.key,p);list.push(p);fixtures.track(p)
  }
  revision++
 }
 function remove(p){
  if(!items.has(p.key))return
  simulation.anchors?.forget(p)
  if(held===p)held=handMotion=handTrace=null
  active.delete(p);liquids.delete(p);supported.delete(p);bearings.delete(p)
  fixtures.forget(p);items.delete(p.key);list.splice(list.indexOf(p),1)
  p.group.removeFromParent();p.shadow.dispose()
  p.dispose?.()
  revision++
 }
 function shade(p){
  const {pos,shadow:o}=p
  if(p.stowed){o.visible=false;return}
  const cart=p.dock?.key!=='iv'&&p.dock
  const level=cart?cart.group.position.z+1.2:!belowBed(pos.x,pos.y,pos.z)?-28.7:wardFloorZ+.37
  const height=Math.max(0,p.z0-level)
  o.position.set(pos.x,pos.y,level)
  o.visible=height<95&&(!!cart||belowBed(pos.x,pos.y,pos.z))
  if(o.visible){
   o.scale.set((p.x1-p.x0)*1.75+height*.3,(p.y1-p.y0)*1.7+height*.3,1)
   o.opacity=.63/(1+.068*height)
  }
 }
 function wake(p){
  if(p.fixed||p.stowed)return
  awaken(p)
  if(p.articulation)for(const b of p.articulation.bodies)if(b.sleep)awaken(b)
 }
 function awaken(p){
  supported.delete(p);bearings.delete(p);p.support=null
  p.still=0;p.sleep=false;p.dock=null;p.changed=true;p.contactRest=null
  active.add(p)
 }
 // A rigid prop can be squeezed against the same support throughout
 // every limb iteration. Waking it on each pass resets its rest timer.
 // Retain a shallow contact only if the prop actually settled through
 // a full set of rigid substeps. Compare with the sleeping witness, not
 // the previous frame, so even a very slow push will wake it.
 function press(p,h){
  const span=h.a
  if(p.articulation||grab&&span.g?.c===grab.c||h.depth>Math.min(2,p.radius*.18)){
   wake(p)
   return
  }
  const entry=p.contactRest?.get(span)
  if(p.sleep){
   // Pressure growth wakes even under the sliding tolerance. A large
   // flat object tolerates more tangential skin motion than a vial cap.
   const slip=Math.min(1.12,.055*p.radius)
   if(entry&&entry.other===h.b&&h.depth<=entry.depth+.16&&
      Math.abs(h.x-entry.x)+Math.abs(h.y-entry.y)+Math.abs(h.z-entry.z)<.06&&
      entry.a.distanceToSquared(span.a)<slip*slip&&entry.b.distanceToSquared(span.b)<slip*slip&&
      entry.at.distanceToSquared(p.pos)<.04)return
   wake(p)
   return
  }
  if(p.still!==settleSteps-1||entry&&entry.depth>=h.depth)return
  p.contactRest??=new WeakMap()
  p.contactRest.set(span,{a:new V().copy(span.a),b:new V().copy(span.b),at:p.pos.clone(),
   other:h.b,x:h.x,y:h.y,z:h.z,depth:h.depth})
 }
 function shake(p,x,y){
  if(!p.fluid||p.stowed)return
  p.drive.x+=clamp(x,-14,14);p.drive.y+=clamp(y,-14,14)
  liquids.add(p)
 }
 // Move all links in one operation. A retained limb has only one
 // drawable mesh, but every link owns a separate centre of mass.
 function transport(root,dx,dy,dz=0,drop=false){
  const bodies=root.articulation?.bodies||[root]
  if(bodies.some(p=>p.held||p.fixed||!items.has(p.key)))return false
  for(const p of bodies){
   if(drop)simulation.anchors?.forget(p)
   p.fitting?.clear()
   p.pos.x+=dx;p.pos.y+=dy;p.pos.z+=dz
   if(drop){
    p.velocity.setScalar(0);p.spin.setScalar(0);p.last.setScalar(0)
    p.chase=0;p.on=null;p.supportShape=null
   }
   p.changed=true
   sync(p);shade(p);p.group.updateWorldMatrix(true,true)
   if(p.fluid)shake(p,dx,dy)
  }
  if(drop)wake(root)
  for(const p of bodies)p.savePose?.()
  revision++
  return true
 }
 // A recovery may shift a whole saved pose sideways out of the way
 // of the replacement model. Don't let this slip a wrist underneath
 // the upper tube of the guard, inside the frame. Translate every joint
 // by the same amount so the constraints start with zero added strain.
 function clearBed(root){
  const bodies=root.articulation?.bodies||[root]
  let rise=0
  for(const p of bodies)for(const {at:{x,y,z},r} of p.samples){
   if(z+r<mattressZ-28||z-r>6||overEdge(x,y)>r+12)continue
   let high=fixtures.railHeight(x,y,r)
   for(const g of fixtures.parts)if(g.tag==='frame')for(const v of g.volumes){
    if(v.z1+r<=z+rise||z+r<v.z0||v.z1<mattressZ-28)continue
    const dx=Math.max(v.x0+v.r-x,x-v.x1+v.r,0),dy=Math.max(v.y0+v.r-y,y-v.y1+v.r,0)
    const d=(r+v.r)**2-dx*dx-dy*dy
    if(d>=0)high=Math.max(high,v.z1-v.r+Math.sqrt(d))
   }
   rise=Math.max(rise,high-z)
  }
  if(rise<=.02)return 0
  return transport(root,0,0,rise+.6)?rise+.6:0
 }
 // Accessories still docked to their own cart travel with it.
 // Loose objects that have been taken away remain in the scene.
 function syncEquipment(changed){
  for(const p of list){
   const hide=p.dock&&p.dock===p.base&&!p.dock.group.visible
   if(hide){
    if(p===held)release()
    p.stowed=true;p.group.visible=p.shadow.visible=false
    active.delete(p);supported.delete(p);liquids.delete(p);bearings.delete(p)
    p.sleep=true;p.support=null
   }else{
    if(p.stowed){
     p.stowed=false;p.group.visible=true
     sync(p);shade(p)
    }
    if(changed&&!p.fixed&&!p.held){
     if(p.dock?!p.dock.group.visible:p.sleep&&p.z0>wardFloorZ+1.5)wake(p)
     if(bedPresent()&&!p.dock&&p.z0<0&&p.z1>mattressZ-28&&clearBed(p))wake(p)
    }
   }
  }
  revision++
 }
 function moved(owner){
  for(const p of list){
   if(p.dock===owner){
    const x=p.local.x+owner.x,y=p.local.y+owner.y
    shake(p,x-p.pos.x,y-p.pos.y)
    p.pos.x=x;p.pos.y=y
    sync(p);shade(p);p.group.updateWorldMatrix(true,true);p.savePose?.()
   }else if(!p.fixed&&!disjoint(p,owner))wake(p)
  }
 }
 function begin(p,point){
  if(p.stowed)return
  if(held)release(false)
  // An archived component has one visible mesh but several contact
  // bodies. Hold the one beneath the pointer, not the root of the rig.
  if(p.articulation)p=p.articulation.pick(point)
  p.beforeGrab?.(point)
  held=p;p.held=true;p.chase=0;p.flipGrip=null;p.startedGrounded=p.sleep
  p.grasp=point.clone().sub(p.pos).applyQuaternion(spin.copy(p.q).invert())
  p.initial=p.pos.clone();p.goal.copy(point);p.target.copy(p.q)
  handTrace=dragTrace(point.x,point.y,point.z)
  handMotion=carriedMotion(p.pos.x,p.pos.y,p.pos.z,p.q)
  lastTurn=-Infinity;p.pendingThrow=null
  p.velocity.setScalar(0);p.spin.setScalar(0)
  wake(p)
  // Recheck the support of a stack when a lower layer moves.
  for(const a of list)if(p!==a&&a.z0>=p.z0&&a.z0<=p.z1+.67&&
   a.x1>p.x0&&a.x0<p.x1&&a.y1>p.y0&&a.y0<p.y1)wake(a)
  return p
 }
 function move(x,y,z){
  if(!held)return
  const goal=held.goal.set(clamp(x,wardWalk.x0,wardWalk.x1),clamp(y,wardWalk.y0,wardWalk.y1),clamp(z,wardFloorZ,wardCeilingZ))
  handTrace.point(goal.x,goal.y,goal.z)
 }
 function turn(axis,angle){
  if(!held)return
  held.articulation?.orient()
  held.target.premultiply(spin.setFromAxisAngle(axis,angle)).normalize()
  if(Math.abs(angle)>.0005)lastTurn=gripTime()
 }
 function release(coast=true){
  if(!held)return
  const p=held;held=null;p.held=false
  const goal=delta.copy(p.grasp).applyQuaternion(p.q).add(p.pos)
  const gap=goal.distanceTo(p.goal)
  const v=coast?handMotion.release(handTrace,10.35):new V()
  // Only complete input which arrived entirely between solver ticks.
  // A body already moving freely never seeks the old grab point.
  p.chase=coast&&handMotion.ticks<2&&gap>3?Math.min(18,Math.ceil(gap/14)+3):0
  p.pendingThrow=p.chase?v:null
  if(!p.chase)p.velocity.copy(v)
  if(p.grounded)p.velocity.z=Math.max(0,p.velocity.z)
  const rotation=coast?footSoft(106,17,gripTime()-lastTurn):0
  p.spin.copy(handMotion.spin).multiplyScalar(rotation).clampLength(0,.19)
  handTrace=handMotion=null
  p.still=0;pending=true;p.released?.()
 }
 function predict(p,dt){
  const field=simulation.skin?.interior
  p.tracing=field?.active&&(field.near(p,false)||field.near(p,true))
  if(p.tracing)for(const s of p.samples)(s.previous??=new V()).copy(s.at)
  if(p.held||p.chase>0){
   const turning=p.flipGrip&&p.flipGrip===p.grasp
   if(turning)lever.copy(p.grasp).applyQuaternion(p.q)
   p.q.slerp(p.target,1-Math.pow(.58,dt))
   delta.copy(p.grasp).applyQuaternion(p.q)
   // Transport the picked point through each angular substep. The
   // translation spring only needs to chase actual pointer motion.
   if(turning)p.pos.add(lever.sub(delta))
   offset.copy(p.goal).sub(delta).sub(p.pos)
   if(simulation.bonds?.mask&2)simulation.bonds.resist(p,offset)
   p.velocity.addScaledVector(offset,.265*dt).multiplyScalar(Math.pow(.52,dt)).clampLength(0,19)
   p.spin.setScalar(0)
  }else{
   p.velocity.z-=.526*dt
   if(p.z0<recyclerPosition.level)bathResistance(p.pos,p.z0,p.velocity,p.spin,dt)
   p.velocity.multiplyScalar(1-.013*dt).clampLength(0,11.2)
   p.spin.multiplyScalar(1-(p.grounded?.2:.018)*dt).clampLength(0,.234)
   const speed=p.spin.length()
   if(speed>.000017)p.q.premultiply(spin.setFromAxisAngle(dir.copy(p.spin).multiplyScalar(1/speed),speed*dt)).normalize()
  }
  p.pos.addScaledVector(p.velocity,dt)
  p.fitting?.solve(dt)
  p.grounded=false;p.on=p.supportShape=null
  sync(p)
 }
 // Average simultaneous supports before computing the lever. Eight
 // level rim contacts on an upright bottle must not produce a net torque.
 function collision(p,b,group=false,fitted=false,field=null){
  const r=p.samples
  let max=.002,n=0,nx=0,ny=0,nz=0,x=0,y=0,z=0
  for(let i=0;i<r.length;i++){
   const s=r[i],v=s.at,R=s.r
   h.depth=0
   if(b){
    if(v.x+R<b.x0||v.x-R>b.x1||v.y+R<b.y0||v.y-R>b.y1||v.z+R<b.z0||v.z-R>b.z1)continue
    if(field&&field.sample(v.x,v.y,v.z,R,b.g.tag==='head',null,b.g.tag==='trunk'?bodyShift(b.start.v):null))continue
    origin.x=v.x;origin.y=v.y;origin.z=v.z;probe.r=R
    if(group)closestContact(probe,b,h)
    else fixtures.pair(probe,b,h)
    if(fitted&&h.depth>0){
     if(h.z>.34&&Number.isFinite(simulation.skin.at(v.x,v.y,v.z)))continue
     if(h.z<0&&p.z0+h.depth*h.z<wardFloorZ){
      const lateral=Math.hypot(h.x,h.y)
      if(lateral<.001)continue
      h.x/=lateral;h.y/=lateral;h.z=0
      h.depth=Math.min(5,h.depth/lateral)
     }
    }
   }else{
    h.depth=wardFloorZ-v.z+R;h.x=h.y=0;h.z=1
   }
   if(!(h.depth>=.002)||h.depth<max-.19)continue
   if(h.depth>max+.19)n=nx=ny=nz=x=y=z=0
   max=Math.max(max,h.depth)
   x+=v.x-R*h.x;y+=v.y-R*h.y;z+=v.z-R*h.z
   nx+=h.x;ny+=h.y;nz+=h.z;n++
  }
  if(!n)return false
  normal.set(nx,ny,nz).normalize()
  if(normal.lengthSq()<.4)return false
  arm.set(x/n,y/n,z/n)
  resolve(p,b,normal,arm,max)
  return true
 }
 function resolve(p,shape,u,point,depth){
  const other=shape?.g
  const b=other?.mobile&&other!==p?other:null
  // Two sloping surfaces can cradle a small rim even when neither
  // normal supports it on its own. Use their combined upward reaction
  // for settling, but keep each impulse on its actual contact.
  const rim=p.kind==='jewel'&&u.z>0
  if(rim)rimReaction.add(u)
  const support=u.z>.51||rim&&rimReaction.z>.51*rimReaction.length()
  if(support){if(p.seat)p.seat.index=-1;p.grounded=true;p.supportShape=shape;p.on=b?.dock||(other?.group&&!b?other:null)}
  if(b?.sleep&&!b.fixed&&(depth>.21||p.held)&&(!support||depth>.62))wake(b)
  const share=b&&!b.held&&!b.sleep&&!b.fixed?(p.held?.12:b.mass/(p.mass+b.mass)):1
  if(p.rubber)p.load=Math.max(p.load||0,depth)
  const penetration=Math.min(6,depth+.001)
  p.pos.addScaledVector(u,penetration*share)
  if(share<1)b.pos.addScaledVector(u,-penetration*(1-share))
  lever.copy(point).sub(p.pos)
  ang.crossVectors(lever,u)
  const approach=delta.copy(p.velocity)
  if(b)approach.sub(b.velocity)
  const speed=approach.dot(u)+p.spin.dot(ang)
  const denom=p.held?1:1+ang.lengthSq()/p.inertia
  if(speed<0){
   const impulse=-speed*(1+(speed< -2.2?(p.rubber?.26:.083):0))/denom
   p.velocity.addScaledVector(u,impulse*share)
   if(!p.held)p.spin.addScaledVector(ang,impulse*share/p.inertia)
   if(share<1){
    b.velocity.addScaledVector(u,-impulse*(1-share))
    b.spin.addScaledVector(ang.crossVectors(offset.copy(point).sub(b.pos),u),-impulse*(1-share)/b.inertia)
   }
  }
  if(support&&!p.held){
   if(p.digit||p.kind==='jewel'){
    // The thin rim of a ring and a fingertip both roll on a small
    // curved contact. Centre damping alone leaves a spin at the rim.
    // Apply an opposing tangential impulse at the same lever arm.
    delta.crossVectors(p.spin,lever).add(p.velocity)
    if(b)delta.sub(b.velocity)
    delta.projectOnPlane(u)
    ang.crossVectors(lever,delta)
    const slip=delta.lengthSq(),denom=1+ang.lengthSq()/(p.inertia*(slip||1))
    const gain=Math.min(.72/denom,(.043+.33*Math.max(0,-speed))/(Math.sqrt(slip)||1))*share
    p.velocity.addScaledVector(delta,-gain)
    p.spin.addScaledVector(ang,-gain/p.inertia)
    if(share<1)b.velocity.addScaledVector(delta,gain*p.mass/b.mass)
    const resting=p.velocity.lengthSq()<.067&&p.spin.lengthSq()<.0022&&!p.chase
    p.spin.multiplyScalar(resting?.28:.953)
    p.velocity.multiplyScalar(resting?.59:.977)
   }else{
    p.velocity.x*=.873;p.velocity.y*=.873
    p.spin.multiplyScalar(.91)
   }
  }
  sync(p)
  if(share<1)sync(b)
 }
 // Rounded side contacts and fitted upper contacts use a common
 // support reference. A prop can then go to sleep on a moving carrier.
 function surfaceContact(p,g,field){
  const skin=simulation.skin
  let max=.001,px=0,py=0,pz=0,n=0
  for(const s of p.samples){
   const {x,y,z}=s.at
   if(z-s.r>g.z1||z+s.r<g.z0)continue
   if(field&&field.sample(x,y,z,s.r,false))continue
   if(p.z0<wardFloorZ+6){
    const bottom=skin.underside(x,y,z,s.r)
    const overlap=z+s.r-bottom
    if(overlap>Math.max(.02,p.z0-wardFloorZ)){
     // Probe for the nearest opening on the ground plane. This also
     // covers tipped carriers with a flat, hollow edge between spans.
     let dx=0,dy=0,step=0
     for(let k=1;k<=6&&!step;k++){
      const reach=k*k*.64
      for(let j=0;j<8;j++){
       const a=j*Math.PI*.25
       dx=Math.cos(a);dy=Math.sin(a)
       if(skin.underside(x+dx*reach,y+dy*reach,z,s.r)>=z+s.r){step=reach;break}
      }
     }
     if(step){
      resolve(p,null,normal.set(dx,dy,0),arm.set(x,y,z),Math.min(step,4.6))
      return
     }
    }
   }
   const top=skin.pad(x,y,z,s.r)
   if(!Number.isFinite(top)||top<z+max-.08)continue
   if(top>z+max+.08)n=px=py=pz=0
   max=Math.max(max,top-z)
   px+=x;py+=y;pz+=z-s.r;n++
  }
  if(!n||max<=.001)return
  arm.set(px/n,py/n,pz/n)
  let dist=Infinity,support=null
  for(const v of g.spans)if(v.r){
   const t=v.l2?clamp(((arm.x-v.a.x)*v.x+(arm.y-v.a.y)*v.y+(arm.z-v.a.z)*v.z)/v.l2,0,1):0
   const d=(arm.x-v.a.x-v.x*t)**2+(arm.y-v.a.y-v.y*t)**2+(arm.z-v.a.z-v.z*t)**2
   if(d<dist){dist=d;support=v}
  }
  resolve(p,support,zAxis,arm,max)
 }
 // Work from all the actual support spheres, even if none intersects
 // a broad bone capsule at the end of this step. Resolve the deepest
 // wall once, preserving the torque and restitution of the item.
 function innerContact(p,g,field){
  let max=.001,index=-1,limit,port
  for(let i=0;i<p.samples.length;i++){
   const s=p.samples[i],v=s.at
   const h=field.sweep(p.tracing?s.previous:null,v,s.r,g.tag==='head')
   if(!h||h.depth<=max)continue
   max=h.depth;normal.copy(h.normal)
   arm.copy(v).addScaledVector(normal,-s.r)
   index=i;limit=h.limit;port=h.port
  }
  if(index<0)return
  let dist=Infinity,span=null
  for(const v of g.spans)if(v.r&&(g.tag==='head'||bodyShift(v.start.v)===port.owner)){
   const d=arm.distanceToSquared(v.a)
   if(d<dist){dist=d;span=v}
  }
  resolve(p,span,normal,arm,max)
  if(normal.z>.51&&span){
   const seat=p.seat??={}
   seat.index=index;seat.limit=limit;seat.key=port.key
   // If repair closes an occupied recess, the old entry is the
   // shortest known clear route out of the rebuilt solid. Remember it
   // in the supporting frame, independent of the pooled port object.
   const s=p.samples[index],n=port.n
   seat.nx=n.x;seat.ny=n.y;seat.nz=n.z
   seat.lift=clamp(delta.subVectors(port.o,s.at).dot(n)+s.r,0,55)
  }
 }
 function project(p){
  if(p.kind==='jewel')rimReaction.setScalar(0)
  if(p.z0<wardFloorZ)collision(p,null)
  const wall=wardWalk
  let dx=Math.max(0,wall.x0-p.x0)-Math.max(0,p.x1-wall.x1)
  let dy=Math.max(0,wall.y0-p.y0)-Math.max(0,p.y1-wall.y1)
  if(dx||dy){p.pos.x+=dx;p.pos.y+=dy;if(dx)p.velocity.x=0;if(dy)p.velocity.y=0;sync(p)}
  for(const a of fixtures.parts){
   if(a===p||disjoint(a,p)||p.articulation&&p.articulation===a.articulation&&p.articulation.linked(p,a))continue
   for(const v of a.volumes)if(!disjoint(v,p))collision(p,v)
  }
  for(const g of simulation.groups||[]){
   if(g.off||!Number.isFinite(g.x0)||disjoint(g,p)||p.ignore?.(g))continue
   const fitted=simulation.skin&&(g.tag==='trunk'||g.tag==='skirt')&&(p.z0< -6||trunk.parts.length||trunk.upper.z)
   const field=simulation.skin?.interior
   const open=field?.active&&(g.tag==='head'||g.tag==='trunk')&&field.near(p,g.tag==='head')?field:null
   if(open)innerContact(p,g,open)
   if(fitted&&g.tag==='trunk')surfaceContact(p,g,open)
   for(const v of g.spans)if(v.r&&!disjoint(v,p))collision(p,v,true,fitted,open)
  }
  if(p.z0<wardFloorZ-.002)collision(p,null)
 }
 // A resting item can be carried by a wrist, a loose piece or a
 // movable prop. If its support leaves, it must not sleep in midair.
 function rest(p){
  const v=p.supportShape
  if(!v||p.fixed)return
  if(v.g?.spans){
   p.support={v,a:new V().copy(v.a),b:new V().copy(v.b),
    layout:layoutOf(simulation.skin?.interior,v.g)}
  }else if(v.g?.mobile){
   p.support={v,at:v.g.pos.clone().sub(p.pos),rot:v.g.q.clone()}
  }else return
  supported.add(p)
 }
 function layoutOf(field,g){
  if(!field)return
  if(g.tag==='trunk')return field.stats.bodyShape
  if(g.tag==='head')return field.stats.headShape
 }
 function movedSupport(p){
  const {v,a,b,at,rot}=p.support,g=v.g
  if(at)return !items.has(g.key)||!g.volumes.includes(v)||delta.subVectors(g.pos,p.pos).distanceToSquared(at)>.26||Math.abs(rot.dot(g.q))<.9998
  if(!simulation.groups.includes(g)||g.off||!v.r||a.distanceToSquared(v.a)>.39||b.distanceToSquared(v.b)>.39)return true
  const field=simulation.skin?.interior,head=g.tag==='head'
  if(p.seat?.index>=0){
   const {key,index,limit}=p.seat
   const sample=p.samples[index],pt=sample?.at
   const h=pt&&field?.sample(pt.x,pt.y,pt.z,sample.r,head,key)
   if(!h&&field&&pt&&p.seat.lift>0&&!p.articulation&&!field.find(key)&&!field.sample(pt.x,pt.y,pt.z,sample.r,head)){
    // Only project out of a closed hole on a stationary support.
    // A moving carrier has already been released above. No impulse.
    const {nx,ny,nz,lift}=p.seat
    p.pos.addScaledVector(normal.set(nx,ny,nz),lift)
    sync(p)
   }
   if(!h||Math.abs(h.limit-limit)>.24||h.depth>.42)return true
   if(h.layer==='interior'&&Math.min(h.limit-h.inward,h.clearance)>sample.r+.24)return true
  }else if(field?.active&&(head||g.tag==='trunk')){
   const layout=layoutOf(field,g)
   if(layout!==p.support.layout){
    p.support.layout=layout
    if(field.near(p,head))for(const {at:v,r} of p.samples){
     if(field.sample(v.x,v.y,v.z,r,head))return true
    }
   }
  }
  return false
 }
 // Restore the contact after the rest of the scene has loaded. Replaying
 // gravity to rediscover a support can topple a delicately balanced stack.
 function bearing(p){
  const {v,at,rot,a,b}=p.support,g=v.g
  if(at)return {key:g.key,i:g.volumes.indexOf(v),at:at.toArray(),q:rot.toArray()}
  const saved={tag:g.tag,n:simulation.groups.indexOf(g),i:g.spans.indexOf(v),a:a.toArray(),b:b.toArray()}
  if(p.seat?.index>=0)saved.seat={...p.seat}
  return saved
 }
 function restoreBearing(p,b){
  const g=b.key?items.get(b.key):simulation.groups?.[b.n]
  const v=g&&g!==p&&Number.isInteger(b.i)&&(b.key?g.volumes:g.spans)?.[b.i]
  if(!v)return wake(p)
  if(b.key&&finite(b.at,3)&&finite(b.q,4)){
   p.support={v,at:new V().fromArray(b.at),rot:new Q().fromArray(b.q).normalize()}
  }else if(!b.key&&g.tag===b.tag&&finite(b.a,3)&&finite(b.b,3)){
   p.support={v,a:new V().fromArray(b.a),b:new V().fromArray(b.b)}
   const seat=b.seat
   p.seat=seat&&typeof seat.key==='string'&&Number.isInteger(seat.index)&&p.samples[seat.index]&&
    Number.isFinite(seat.limit)?{key:seat.key,index:seat.index,limit:seat.limit}:null
   if(p.seat&&Number.isFinite(seat.lift)&&seat.lift>0&&seat.lift<=55&&
      Math.abs(Math.hypot(seat.nx,seat.ny,seat.nz)-1)<.001){
    p.seat.lift=seat.lift;p.seat.nx=seat.nx;p.seat.ny=seat.ny;p.seat.nz=seat.nz
   }
  }else return wake(p)
  p.supportShape=v
  supported.add(p)
 }
 function tick(){
  if(bearings.size){
   for(const [p,b] of bearings)restoreBearing(p,b)
   bearings.clear()
  }
  for(const p of supported)if(movedSupport(p))wake(p)
  if(!active.size&&!liquids.size)return
  if(active.size){
   // Steps are shorter than a bottle cap even for a fast pointer. A
   // sleeping stack costs no collision pass until its support changes.
   const steps=held?6:3,dt=1/steps
   assemblies.clear()
   for(const p of active)if(p.articulation)assemblies.add(p.articulation)
   for(let i=0;i<steps;i++){
    for(const a of assemblies)a.prepare(dt)
    for(const p of active)predict(p,dt)
    if(simulation.bonds?.mask&2)simulation.bonds.project(2,dt)
    for(const a of assemblies)a.solve(dt)
    for(const p of active)project(p)
    for(const a of assemblies)a.finish(dt)
    if(simulation.anchors?.mask&2)simulation.anchors.propStep(dt)
   }
   for(const a of assemblies)a.pose()
   for(const p of active){
    if(p.held&&held===p)handMotion.sample(p.pos.x,p.pos.y,p.pos.z,p.q)
    if(p.chase&&--p.chase===0){
     const arrival=delta.copy(p.grasp).applyQuaternion(p.q).add(p.pos).distanceTo(p.goal)
     if(p.pendingThrow&&arrival<6)p.velocity.copy(p.pendingThrow)
     else p.velocity.clampLength(0,2.3)
     p.pendingThrow=null;p.spin.clampLength(0,.07)
    }
    revision++;shade(p);p.savePose?.()
    if(p.fluid)shake(p,p.velocity.x-p.last.x,p.velocity.y-p.last.y)
    p.last.copy(p.velocity)
    if(p.articulation)continue
    if(!p.held&&!p.chase&&!p.fitting&&(p.grounded||simulation.anchors?.get(p))&&p.velocity.lengthSq()<.12&&p.spin.lengthSq()<.00012)p.still++
    else {p.still=0;p.contactRest=null}
    if(p.still>=settleSteps){
     p.sleep=true;p.velocity.setScalar(0);p.spin.setScalar(0)
     if(p.on&&!p.on.zone&&fixtures.items.includes(p.on)){
      p.dock=p.on;p.local.copy(p.pos).sub(p.on.group.position)
     }
     active.delete(p);rest(p);pending=true;p.savePose?.()
    }
   }
   // Sleep a joint chain as a unit. No segment may be left suspended
   // because an adjacent link happened to settle a frame earlier.
   for(const a of assemblies)if(a.settled())for(const p of a.bodies){
    p.sleep=true;p.velocity.setScalar(0);p.spin.setScalar(0)
    active.delete(p);rest(p);pending=true;p.savePose?.()
   }
   assemblies.clear()
   if(!held&&pending&&(active.size===0||++settled>40)){
    settled=0;pending=false
    if(typeof save==='function'&&ready){s.layout=fixtures.layout();save()}
   }
  }
  for(const p of liquids){
   if(!p.fluid.update(p,p.drive.x,p.drive.y))liquids.delete(p)
   p.drive.setScalar(0)
  }
 }
 // Small layout rows and archive-backed pieces share the same support
 // information. An unseated moving body resumes under gravity.
 function saveRest(p,row){
  // A session-only suspension must not turn into an invisible support
  // when the room reloads without the active pose and its constraints.
  row.sleep=p.sleep&&!simulation.anchors?.get(p)
  if(row.sleep&&(p.support||bearings.has(p)))row.bearing=p.support?bearing(p):bearings.get(p)
  else if(row.bearing)delete row.bearing
 }
 function readRest(p,row){
  if(p.fixed)return
  if(!row.sleep)wake(p)
  else if(row.bearing)bearings.set(p,row.bearing)
 }
 function write(data){
  for(const p of list){
   if(!p.changed||!p.record)continue
   const row={p:p.pos.toArray(),q:p.q.toArray()}
   if(p.dock)row.d=p.dock.key
   if(p.sleep&&!simulation.anchors?.get(p)){
    row.still=true
    if(p.support)row.bearing=bearing(p)
    else if(bearings.has(p))row.bearing=bearings.get(p)
   }
   ;(data.contents??={})[p.key]=row
  }
 }
 function read(data){
  for(const p of list){
   if(!p.record)continue
   const row=data?.contents?.[p.key]
   const ok=finite(row?.p,3)&&finite(row?.q,4)
   p.changed=ok;p.dock=ok?fixtures.byName[row.d]||null:p.base
   p.velocity.setScalar(0);p.spin.setScalar(0);p.last.setScalar(0);p.drive.setScalar(0)
   p.held=false;p.still=0;p.chase=0;p.on=p.supportShape=p.contactRest=null
   if(ok){
    p.pos.fromArray(row.p).clamp(new V(wardWalk.x0,wardWalk.y0,wardFloorZ),new V(wardWalk.x1,wardWalk.y1,wardPoseZ))
    p.q.fromArray(row.q).normalize()
    if(p.dock)p.local.copy(p.pos).sub(p.dock.group.position)
   }else{
    p.local.copy(p.home);p.pos.copy(p.local);p.q.copy(p.homeQ)
    if(p.base)p.pos.add(p.base.group.position)
   }
   p.sleep=true;active.delete(p);supported.delete(p);bearings.delete(p);p.support=null
   if(ok&&!row.still)wake(p)
   else if(ok&&row.bearing)bearings.set(p,row.bearing)
   sync(p);shade(p)
   if(p.fluid){liquids.delete(p);p.fluid.update(p,0,0,true)}
   p.group.updateWorldMatrix(true,true)
  }
  revision++
 }
 function fixed(p,on){
  if(p===held)release()
  p.fixed=on
  if(on){
   p.velocity.setScalar(0);p.spin.setScalar(0);p.chase=0
   p.sleep=true;active.delete(p);supported.delete(p);bearings.delete(p);p.support=null
   p.dock=null;sync(p);shade(p)
  }else wake(p)
  p.savePose?.();revision++
 }
 const api={syncEquipment,items,list,active,add,remove,shelve,begin,move,turn,release,wake,press,tick,read,write,saveRest,readRest,moved,transport,clearBed,sync,reshape,shake,fixed,shade,
  get held(){return held},get casting(){return active.size>0},get moving(){return active.size>0||liquids.size>0},get revision(){return revision}}
 fixtures.connect(api)
 return api
}
