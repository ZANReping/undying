// World-space point constraints. Keep the attachment on the picked
// material, independent of the screen ray, camera and input device.
// Eraser history owns only compact addresses, never whole scene graphs.
function makeWorldPins(T,model,patient,loose,ward,points,headwear,coats){
 const V=T.Vector3,Q=T.Quaternion,{props,fixtures}=ward
 const rows=[],objects=new Map(),root=new T.Group()
 const arm=new V(),at=new V(),axis=new V(),tmp=new V(),delta=new V(),spin=new Q(),angle=new T.Euler()
 let mask=0,material,epoch=0
 root.name='固定点';root.visible=false
 model.add(root)
 // All markers use one small texture and one material. A screen-space
 // mark stays selectable when zoomed out. Only the main view shows it.
 function marker(target){
  if(!material){
   const n=48,rgba=new Uint8Array(n*n*4)
   for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const r=Math.hypot(x-23.5,y-23.5)
    const w=clamp(Math.max(6-r,2.1-Math.abs(r-15)),0,1)
    const alpha=clamp(21-r,0,1)*(r>10||r<8?.9:.43)
    const i=4*(x+n*y)
    rgba[i]=24+231*w;rgba[i+1]=32+182*w;rgba[i+2]=45+90*w;rgba[i+3]=255*alpha
   }
   const map=new T.DataTexture(rgba,n,n)
   map.magFilter=map.minFilter=T.LinearFilter
   map.colorSpace=T.SRGBColorSpace;map.needsUpdate=true
   material=new T.SpriteMaterial({map,sizeAttenuation:false,depthTest:false,depthWrite:false,
    transparent:true,fog:false,toneMapped:false})
  }
  const m=new T.Sprite(material)
  m.position.copy(target);m.scale.setScalar(.022);m.renderOrder=1200
  root.add(m)
  return m
 }
 function radius(depth){return Math.max(.55,depth*.011)}
 function show(on){
  root.visible=!!(on&&rows.length)
 }
 function wake(){
  restIsland.quiet=restIsland.slow=0;restIsland.asleep=false
  restIsland.epoch++
 }
 function refresh(){
  mask=0
  for(const r of rows)mask|=r.mask
 }
 function release(row){
  const i=rows.indexOf(row)
  if(i<0)return
  const o=row.obj
  rows.splice(i,1);root.remove(row.mark)
  if(o){
   objects.delete(o)
   if(row.mask===2&&props.items.get(o.key)===o)props.wake(o)
   if(row.mask===4){o.rest=o.settling=false;o.idle=0}
   if(row.data.kind==='coat')o.motion.wake()
   if(row.lock){o.fixedPoint=null;patient.hair.extra.motion?.wake()}
  }
  if(row.mask===1)wake()
  if(!rows.length)show(false)
  refresh()
  return {worldPin:true,data:row.data,epoch}
 }
 function forget(o){
  if(objects.has(o))release(objects.get(o))
 }
 function clear(kind){
  for(let i=rows.length-1;i>=0;i--)if(!kind||rows[i].data.kind===kind)release(rows[i])
  if(!kind)epoch++
 }
 function current(h){
  const op=h?.op
  if(!op||op.kind==='restore'||h.closure<1)return false
  if(op.kind==='part')return !!op.loose||h.progress>=1
  if(op.kind==='attire'||op.kind==='knit')return !!props.held||!!h.origin?.attire
  return !!(h.origin?.anchor||h.origin?.patch&&fixtures.owner(h.origin.patch))
 }
 function available(g,c,h){
  return !c?.zip&&!!(g||c?.item||current(h))
 }
 function world(p){return new V(p.x,-p.y,p.z)}
 function rigid(p,h){
  if(!p?.grasp)return
  const local=p.grasp.clone()
  const data={kind:'prop',key:p.key,local:local.toArray(),target:local.applyQuaternion(p.q).add(p.pos).toArray()}
  if(p.kind==='sock'&&h?.stitch){
   const {a,b,c,u,v,w}=h.stitch
   data.stitch={a,b,c,u,v,w}
   const point=world(patient.footwear.loose.followPinch(h,at))
   data.target=point.toArray()
   data.local=point.sub(p.pos).applyQuaternion(spin.copy(p.q).invert()).toArray()
  }
  return data
 }
 function capture(g,c,h){
  if(!available(g,c,h))return
  if(props.held)return rigid(props.held,h)
  if(c?.item){
   const p=c.item
   if(!p.mobile){
    const goal=world(c.world)
    goal.x+=p.x-c.px;goal.y+=p.y-c.py
    return {kind:'device',key:p.key,target:goal.toArray(),x:p.x,y:p.y}
   }
   if(p.coat&&coats?.held){
    const {node,point}=coats.held
    const offset=c.pt.clone().sub(point)
    return {kind:'coat',key:p.config.style,index:node.k,offset:offset.toArray(),target:offset.add(node).toArray()}
   }
   if(p.jewel&&patient.jewels?.held){
    const local=patient.jewels.held.local.clone()
    const goal=local.clone().applyQuaternion(p.group.quaternion).add(p.center)
    return {kind:'jewel',key:p.key,style:p.style,id:p.slot.id,y:p.y,local:local.toArray(),target:goal.toArray()}
   }
   if(p.attached&&headwear?.held){
    const local=headwear.held.grip.clone().add(p.origin)
    const goal=local.clone().applyQuaternion(p.root.quaternion).add(p.root.position)
    return {kind:'hat',key:p.id,local:local.toArray(),target:goal.applyQuaternion(p.root.parent.quaternion).add(p.root.parent.position).toArray()}
   }
  }
  if(!g&&h?.op.kind==='part'){
   const hold=loose.held
   if(!hold)return
   const {a}=hold
   const point=hold.pin?.target||hold.sling?.target||hold.contact
   const local=point.clone().sub(a.p).applyQuaternion(spin.copy(a.mesh.quaternion).invert())
   return {kind:'part',key:a.key,local:local.toArray(),target:point.toArray(),
    cord:hold.pin?{radial:hold.pin.radial.toArray(),fine:hold.pin.fine}:null}
  }
  const q=g?.source||h?.origin
  if(q?.tuft&&patient.hair.extra.anchor(q.tuft,at,axis)){
   return {kind:'lock',tuft:q.tuft,target:at.toArray()}
  }
  if(!g&&h?.op.kind==='attire'){
   const {item,shoe,section}=h.op,wear=patient.footwear
   const v=wear.follow(h,new V());v.y*=-1
   const {needle}=q,contact=wear.hold?.contact
   const stitch=needle?[...needle.ids,...needle.weights.toArray()]:
    contact?[contact.face.a,contact.face.b,contact.face.c,...contact.weights.toArray()]:null
   // Hosiery courses start at the ankle, not the top of the skeleton.
   // When a band is rolled onto the foot, use its current bearing link.
   let y=needle?518+soleBasis(needle.d).y:536,best=Infinity
   if(q.c)for(const e of q.c.edges){
    const k=clamp(delta.subVectors(v,along(at,e,0)).dot(direction(axis,e))/Math.max(e.len,.001),0,1)
    const dist=along(at,e,k).distanceToSquared(v)
    if(dist<best){best=dist;y=lerp(e.a.by,e.b.by,k)}
   }
   return {kind:'attire',key:item.key,id:item.id,shoe:!!shoe,y,stitch,target:v.toArray(),
    band:section&&[section.low,section.high],tone:item.tone??item.style?.sockTone??0}
  }
  if(!g&&q?.patch){
   const p=fixtures.owner(q.patch)
   if(p){
    const contact=q.world.clone()
    patient.precision.follow(h.op,contact)
    const goal=world(contact)
    if(!p.mobile)return {kind:'device',key:p.key,target:goal.toArray(),x:p.x,y:p.y}
    return {kind:'prop',key:p.key,target:goal.toArray(),local:goal.sub(p.pos).applyQuaternion(spin.copy(p.q).invert()).toArray()}
   }
  }
  const site=q?.anchor&&points.contact(q)
  const e=g?.edge||q?.edge,n=g?.n||q?.n
  const id=e?.id??q?.region??(n===spine.head?0:3)
  const y=e?lerp(e.a.by,e.b.by,g?.k??q.k??.5):q?.y??(id===0?60:n?.frame?.cy??180)
  const d={kind:'body',id,y,head:n===spine.head||id===0&&y<neckLine,site:site?.data}
  if(site)d.target=site.pos.toArray()
  else if(g?.bodyTurn?.material){
   const m=g.bodyTurn.material
   d.target=bodyPoint(at,n,m.x,m.y,m.z).toArray()
  }else if(e){
   along(at,e,g?.k??q.k??.5)
   if(g?.pin)at.add(tmp.set(g.pin.rx,g.pin.ry,g.pin.rz))
   d.target=at.toArray()
  }else if(g?.world||q?.world)d.target=world(g?.world||q.world).toArray()
  if(d.target)return d
 }
 function along(v,e,k){
  const {a,b,id}=e
  return v.set(lerp(a.x,b.x,k),lerp(a.y,b.y,k),lerp(nodeHeight(id,a),nodeHeight(id,b),k))
 }
 function direction(v,e){
  const {a,b,id}=e
  return v.set(b.x-a.x,b.y-a.y,nodeHeight(id,b)-nodeHeight(id,a)).normalize()
 }
 function headTurn(f){
  return spin.setFromEuler(angle.set(f.tilt,f.roll,f.turn,'ZXY'))
 }
 // On the last pull a cuff is still on the leg at pointer-down but
 // becomes a separate cloth before the pointer-up handler returns.
 // Preserve the same three stitches, including partial stockings.
 function unseat(r){
  const d=r.data
  for(const {row,p,item} of patient.footwear.loose.live.values()){
   if(row.id!==d.id||row.key!==d.key||row.kind!==(d.shoe?'shoe':'sock')||
    (row[d.shoe?'shoeTone':'sockTone']||0)!==d.tone||
    row.band?.low!==d.band?.[0]||row.band?.high!==d.band?.[1])continue
   const t=d.stitch
   const stitch=t&&!d.shoe&&Math.max(...t.slice(0,3))*3<item.pos.length?
    {a:3*t[0],b:3*t[1],c:3*t[2],u:t[3],v:t[4],w:t[5]}:null
   return migrate(r,p,r.target,stitch)
  }
  return false
 }
 // Re-sample only when there is a rendered surface. A section or
 // remesh may change which link owns the point. Between presentations
 // transport the last lever with the actual bone and its axial roll.
 function sample(r,initial=false){
  const {data:d,site,local}=r
  let point=initial?r.target:null
  if(site){
   if(!points.read(site))return false
   if(site.obj?.q)return migrate(r,site.obj,site.pos)
   point=site.pos
  }
  if(d.kind==='hat'){
   const item=headwear?.stock.get(d.key)
   if(!s.headwear?.worn?.includes(d.key)){
    const p=props.items.get('head-'+d.key)
    return p&&migrate(r,p,r.target)
   }
   if(!item?.root.parent)return false
   local.fromArray(d.local).applyQuaternion(item.root.quaternion).add(item.root.position)
   r.head=true;r.edge=r.chain=null
   return true
  }
  if(d.kind==='jewel'){
   const band=patient.jewels.worn.get(d.key)
   if(!band?.group.visible||band.style!==d.style){
    const p=props.items.get('jewel-'+d.key+'-'+d.style)
    return p&&migrate(r,p,r.target)
   }
   d.y=band.y
   point=at.fromArray(d.local).applyQuaternion(band.group.quaternion).add(band.center)
  }
  let c=segmentAt(d.id,d.y,site?.data.cap)
  if(d.kind==='attire'){
   const side=patient.footwear.sides[d.id-5],item=side[d.shoe?'shoe':'sock']
   if(!item||item.key!==d.key||d.band&&s.footwear[d.id-5].bands?.some(
    ([key,low,high,f])=>key===d.key&&low===d.band[0]&&high===d.band[1]&&Math.abs(f)===1))return unseat(r)
   if(d.stitch&&!d.shoe){
    const i=item.partitions?.[d.stitch[0]]
    c=i==null?rig[d.id]?.parts.at(-1):rig[d.id]?.parts[i]
    if(!item.pos||3*Math.max(d.stitch[0],d.stitch[1],d.stitch[2])>=item.pos.length)return false
    point=points.place(d.stitch,item.pos,at)
   }else{
    c=rig[d.id]?.parts.at(-1)
    if(d.stitch){
     const {mesh}=item
     point=points.place(d.stitch,mesh.geometry.attributes.position.array,at).applyMatrix4(mesh.matrix)
    }
   }
   if(!c||point&&!Number.isFinite(point.lengthSq()))return false
  }
  if(c?.gone)return false
  const prev=r.chain
  r.chain=c&&!c.socket?c:null
  if(r.chain){
   const e=c.edges.find(e=>d.y<=e.b.by)||c.edges.at(-1)
   if(!e)return false
   if(r.edge!==e||d.kind==='jewel'&&r.y!==d.y){
    if(d.kind==='jewel')r.y=d.y
    r.edge=e;r.k=clamp((d.y-e.a.by)/Math.max(.0001,e.b.by-e.a.by),0,1)
    c.parked=false;c.resting=null
   }
   if(point||prev!==r.chain){
    r.baseRoll=c.roll||0
    direction(r.axis,e)
    local.copy(point||r.target).sub(along(tmp,e,r.k))
   }
   return true
  }
  r.edge=null
  r.head=d.head&&(!neckJoint.mark||d.y<neckLine)
  const o=r.head?spine.head:d.id===3?bodyShift(d.y):trunk.upper
  if(o.gone||r.head&&neckJoint.body?.gone)return false
  if(point||o!==r.host){
   point=point||r.target
   if(r.head){
    const f=headPose()
    local.copy(point).sub(tmp.set(f.x,f.y,f.z)).applyQuaternion(headTurn(f).invert())
   }else undoBody(local,o,point.x,point.y,point.z)
  }
  r.host=o
  return true
 }
 function migrate(r,p,point,stitch){
  const data={kind:'prop',key:p.key,target:r.data.target,stitch,
   local:tmp.copy(point).sub(p.pos).applyQuaternion(spin.copy(p.q).invert()).toArray()}
  r.migrated=attach(data)
  return false
 }
 function attach(data){
  if(!data||!data.target?.every(Number.isFinite))return false
  const {kind,key}=data
  const r={worldPin:true,data,target:new V().fromArray(data.target),local:new V(),axis:new V(),mask:0,still:0}
  let o
  if(kind==='prop'||kind==='part'){
   const part=kind==='part'
   o=part?loose.pieces.get(key):props.items.get(key)
   if(!o||o.stowed||part&&(!s.loose?.[key]||s.loose[key].gone))return false
   r.local.fromArray(data.local)
   if(part&&data.cord&&o.cord?.enabled){
    r.cord={fixed:true,free:true,level:1,pin:{target:r.target,goal:new V(),
     radial:new V().fromArray(data.cord.radial),fine:data.cord.fine}}
   }
   r.mask=part?4:2
   o.velocity.setScalar(0);o.spin.setScalar(0)
   if(part){o.liftOff=null;o.rest=o.settling=false;o.idle=0}
   else{props.wake(o);o.chase=0;o.pendingThrow=null}
  }else if(kind==='device'){
   o=fixtures.byName[key]
   if(!o||!o.group.visible)return false
   if(o.x!==data.x||o.y!==data.y){
    fixtures.move(o,data.x,data.y)
    if(Math.abs(o.x-data.x)+Math.abs(o.y-data.y)>.01)return false
   }
  }else if(kind==='lock'){
   const {tuft}=data,{extra}=patient.hair
   if(!extra.anchor(tuft,at,axis))return false
   o=extra.sculpt.guides[tuft.id]
   const t=tuft.u*o.count,i=Math.min(o.count-1,t|0),k=t-i
   r.lock={i,k,goal:new V(),target:r.target,radial:new V(),inverse:new T.Matrix4()}
   sampleLock(r.lock,o,at)
   r.mask=8
   extra.motion.wake()
  }else if(kind==='coat'){
   o=coats?.item
   if(!o||o.config.style!==key)return false
   const node=o.cage.grid[data.index]
   if(!node)return false
   r.cloth=o.motion.grasp(node)
   r.cloth.goal.copy(r.target).sub(tmp.fromArray(data.offset))
   o.motion.wake()
  }else{
   r.mask=1
   if(data.site)r.site=points.make(data.site)
   if(!sample(r,true))return !!r.migrated
   // A repeated grab of one link moves its support. Different links
   // retain independent pins (e.g. both wrists and a torso point).
   for(const old of rows)if(old.mask===1&&(r.edge?r.edge===old.edge:
    !old.edge&&(r.head?old.head:!old.head&&r.host===old.host))){
    release(old);break
   }
   wake()
  }
  if(o){
   forget(o);objects.set(o,r);r.obj=o
   if(r.lock)o.fixedPoint=r.lock
  }
  r.mark=marker(r.target)
  rows.push(r);mask|=r.mask
  return true
 }
 function sampleLock(pin,g,p){
  const {i,k,radial,inverse}=pin
  inverse.copy(patient.hair.extra.mesh.matrix).invert()
  radial.copy(p).applyMatrix4(inverse).sub(tmp.lerpVectors(g.nodes[i].p,g.nodes[i+1].p,k))
 }
 function pose(){
  for(let i=rows.length-1;i>=0;i--){
   const r=rows[i],o=r.obj
   const {kind,key}=r.data
   if(r.lock){
    const {extra}=patient.hair,t=r.data.tuft
    if(o!==extra.sculpt?.guides[t.id]||!extra.anchor(t,at,axis))release(r)
    else sampleLock(r.lock,o,at)
    continue
   }
   if(!(r.mask===1?sample(r):r.mask===2?props.items.get(key)===o&&!o.stowed:
     r.mask===4?s.loose?.[key]&&!s.loose[key].gone&&loose.pieces.get(key)===o:
     kind==='coat'?coats?.item===o:fixtures.byName[key]===o&&o.group.visible))release(r)
  }
 }
 // Project the velocity at the constraint, including motion of an
 // off-centre pick. Tangential velocity is free to turn about the pin.
 function pivot(r,pos,q,dt){
  const o=r.obj,v=o.velocity,w=o.spin
  arm.copy(r.local).applyQuaternion(q)
  pos.copy(r.target).sub(arm)
  const inertia=Math.max(1,o.inertia||o.radius*o.radius*.4||1)
  tmp.crossVectors(w,arm).add(v)
  w.addScaledVector(axis.crossVectors(arm,tmp),-1/(inertia+arm.lengthSq()))
   .multiplyScalar(1-.045*dt).clampLength(0,.18)
  v.crossVectors(arm,w)
 }
 function propStep(dt){
  for(const r of rows)if(r.mask===2&&!r.obj.sleep){
   const o=r.obj
   pivot(r,o.pos,o.q,dt)
   if(o.kind==='sock'&&!o.held){
    if(o.grasp!==r.local){
     o.grasp=r.local;o.initial=o.pos.clone()
     o.pincer=r.data.stitch?{...r.data.stitch,grasp:r.local,pad:new V(),offset:new V(),engaged:1,roll:0}:null
    }
    o.goal.copy(r.target)
   }
   props.sync(o)
  }
 }
 function partStep(){
  for(const r of rows)if(r.mask===4&&!r.cord){
   const a=r.obj
   if(a.active||a.rest)continue
   pivot(r,a.p,a.mesh.quaternion,1)
   if(a.velocity.lengthSq()<.00025&&a.spin.lengthSq()<.00001){
    if(++r.still>=18)a.settling=true
   }else r.still=0
  }
 }
 function cloth(o){
  const held=objects.get(o)?.cloth
  if(held){
   held.delta.copy(held.goal).sub(held.node.ref).clampLength(0,58)
   held.stress=held.delta.length()/63
  }
  return held
 }
 // The neck is solved in the upper carrier's coordinates while it
 // is attached. Once released its own centre carries the same point.
 function carrier(r){
  return r.head?(neckJoint.mark?spine.head:trunk.upper):r.host
 }
 function axial(o){
  for(const r of rows)if(r.mask===1&&!r.edge&&carrier(r)===o)return r.head?128:r.local.y
 }
 // Only carriers bearing a fixed point or the load of an attached
 // link need to keep solving. Unrelated supported pieces can rest.
 function loaded(d){
  for(const r of rows)if(r.mask===1&&(r.chain?!r.chain.free&&limbBase(r.chain.id)===d:carrier(r)===d))return true
  return false
 }
 function mounted(c){
  for(const r of rows)if(r.chain===c)return true
  return false
 }
 function position(r,d){
  const p=r.local
  if(r.head){
   const f=headPose()
   at.copy(p).applyQuaternion(headTurn(f)).add(tmp.set(f.x,f.y,f.z))
  }else bodyPoint(at,d,p.x,p.y,p.z)
  return at
 }
 function mount(r,d){
  const head=d===spine.head
  position(r,d)
  delta.subVectors(r.target,at)
  if(!Number.isFinite(delta.lengthSq()))return
  const f=d.frame
  if(head){
   d.x+=delta.x;d.y+=delta.y;d.z+=delta.z
   d.px=d.x;d.py=d.y;d.vz=d.settle=0
  }else{
   d.x+=delta.x;d.y+=delta.y;d.z+=delta.z
   d.vx=d.vy=d.vz=0
  }
  if(!f)return
  // Stable pendulum moment of gravity around an off-axis support.
  // No angular target or stored orientation is imposed on the body.
  const x=r.target.x-(head?d.x:314+d.x),y=r.target.y-d.y-(head?0:f.cy)
  const z=r.target.z-d.z
  const grounded=head?d.supported:f.grounded
  if(!grounded){
   const k=.46/((head?680:Math.max(420,(f.hi-f.lo)**2/12))+x*x+y*y+z*z)
   f.omega.x+=k*y;f.omega.y-=k*x
  }
 }
 // Multiple anchors share a finite reach. Resolve that range before
 // predicting the links, while the sockets are still in carrier space.
 // With one support already satisfied rotate about it rather than
 // pulling the first point off its target to satisfy the second.
 const pivotA=new V(),pivotB=new V(),turn=new Q(),partial=new Q()
 function adjust(d,centre,source,goal){
  pivotA.subVectors(source,centre);pivotB.subVectors(goal,centre)
  if(pivotA.lengthSq()<.001||pivotB.lengthSq()<.001)return
  turn.setFromUnitVectors(pivotA.normalize(),pivotB.normalize())
  if(turn.w<.998)turn.copy(partial.identity().slerp(turn,.126/Math.max(.126,2*Math.acos(turn.w))))
  const f=d.frame
  tmp.set(314+d.x,d.y+f.cy,d.z).sub(centre).applyQuaternion(turn).add(centre)
  d.x=tmp.x-314;d.y=tmp.y-f.cy;d.z=tmp.z
  f.q.premultiply(turn);refreshFrame(d)
 }
 // If both a head point and a trunk point are fixed, their separation
 // constrains cervical flexion. Resolve the chord error in pitch, yaw
 // and nod, preserving the arc length and the ordinary joint limits.
 function neckSpan(d,fixed,r){
  const b=spine.head.cervical
  if(!b)return
  const goal=fixed.target.distanceTo(r.target)
  const chord=()=>position(r,d).distanceTo(fixed.target)
  for(let i=0;i<3;i++){
   const l=chord(),diff=goal-l
   if(Math.abs(diff)<.035)break
   const {pitch,yaw,nod}=b
   // Use upper-joint rotation relative to the lower joint. At the
   // extension stop a further rotation can only move both together.
   b.pitch+=.002;b.nod+=.002;const x=(chord()-l)*500;b.pitch=pitch;b.nod=nod
   b.yaw+=.002;const y=(chord()-l)*500;b.yaw=yaw
   b.nod+=.002;const z=(chord()-l)*500;b.nod=nod
   const stop=diff*z<0?nod<=Math.max(-.72,pitch-.59)+.001:nod>=Math.min(1.014,pitch+.835)-.001
   const f=diff/(.2+x*x+y*y+(stop?0:z*z))
   b.pitch=clamp(pitch+clamp(f*x,-.058,.058),-.355,.52)
   b.yaw=clamp(yaw+clamp(f*y,-.048,.048),-.286,.286)
   b.nod=clamp(nod+b.pitch-pitch+clamp(f*z,-.069,.069),Math.max(-.72,b.pitch-.59),Math.min(1.014,b.pitch+.835))
   b.vn*=.56;b.vp*=.56;b.vy*=.56
  }
 }
 function reach(r,d,fixed){
  const c=r.chain
  limbOrigin(at,c,c.nodes[0],d)
  delta.subVectors(r.target,at)
  const gap=delta.length()
  if(gap<.001)return
  // Keep the radial lever. A grip on the side of a knee is a little
  // farther from its socket than one on the axis of the same femur.
  let far=arm.copy(r.local).addScaledVector(r.axis,r.edge.len*r.k).length()
  let longest=far
  for(const e of c.edges){
   if(e===r.edge)break
   far+=e.len;longest=Math.max(longest,e.len)
  }
  const slip=gap-clamp(gap,Math.max(0,2*longest-far),far)
  if(Math.abs(slip)<.02)return
  delta.multiplyScalar(slip/gap)
  if(fixed)adjust(d,fixed.target,at,axis.addVectors(at,delta))
  else{
   delta.clampLength(0,13)
   if(d.frame.grounded&&delta.z<0)delta.z=Math.max(delta.z,Math.min(0,d.frame.restZ-d.z))
   translate(d)
  }
 }
 function translate(d){
  d.x+=delta.x;d.y+=delta.y;d.z+=delta.z
  // Constraint projection is not an impact. Dampen the normal
  // velocity instead of feeding the correction back as a launch.
  const normal=tmp.copy(delta).normalize()
  const approach=Math.min(0,d.vx*normal.x+d.vy*normal.y+d.vz*normal.z)
  d.vx-=normal.x*approach;d.vy-=normal.y*approach;d.vz-=normal.z*approach
 }
 function begin(){
  for(const r of rows)if(r.mask===1&&!r.edge&&carrier(r)===spine.head&&!spine.head.gone)mount(r,spine.head)
  for(const d of trunk.bands){
   if(d.gone)continue
   let fixed,other,links=0
   for(const r of rows)if(r.mask===1){
    if(r.chain){
     if(!r.chain.free&&limbBase(r.chain.id)===d)links++
    }else if(carrier(r)===d){
     if(!fixed)fixed=r
     else if(r.head)other=r
     else{other=fixed;fixed=r}
    }
   }
   if(fixed)mount(fixed,d)
   if(other){
    neckSpan(d,fixed,other)
    adjust(d,fixed.target,position(other,d),other.target)
    d.frame.omega.multiplyScalar(.5)
    spineBearing(d,128)
   }
   if(links)for(let i=0;i<(links>1||fixed?4:1);i++){
    for(const r of rows)if(r.chain&&!r.chain.free&&limbBase(r.chain.id)===d)reach(r,d,fixed)
   }
   if(links&&fixed)for(const r of rows){
    if(!r.chain||r.chain.free||limbBase(r.chain.id)!==d||!r.reaction)continue
    // A joint at its angular stop transmits the remaining moment
    // even when the target is inside the radial reach of the link.
    if(r.reaction.lengthSq()>.04){
     adjust(d,fixed.target,at.copy(r.target).addScaledVector(r.reaction,-.65),r.target)
     spineBearing(d,r.chain.id<3?128:258)
     d.frame.omega.multiplyScalar(.57)
    }
   }
  }
 }
 function constrainDrive(d){
  let slip=0
  for(const r of rows)if(r.chain&&!r.chain.free&&limbBase(r.chain.id)===d)slip=Math.max(slip,r.slip||0)
  // A driven torso must yield at a constrained wrist, including when
  // its path sweeps across the loaded link inside its radial reach.
  const m=Math.hypot(d.vx,d.vy,d.vz)
  const k=Math.min(1,3.6/(1+slip*slip*.23)/Math.max(.00001,m))
  d.vx*=k;d.vy*=k;d.vz*=k
 }
 function lever(r){
  const {edge:e,chain:c,k}=r
  direction(axis,e)
  spin.setFromUnitVectors(r.axis,axis)
  arm.copy(r.local).applyQuaternion(spin)
  const twist=(c.roll||0)-r.baseRoll
  if(twist)arm.applyAxisAngle(axis,twist)
  delta.subVectors(r.target,along(at,e,k)).sub(arm)
  return delta.lengthSq()>.00000001
 }
 function shift(n,w,retain=false){
  const x=delta.x*w,y=delta.y*w,z=delta.z*w
  n.x+=x;n.y+=y;n.lift=(n.lift||0)+z
  if(retain){n.px+=x;n.py+=y;n.prevLift=(n.prevLift||0)+z}
 }
 // Interleave each attachment with the ordinary joint and contact
 // projections. Transfer only the residual that a non-free root cannot
 // absorb. No segment is stretched to bridge an unreachable target.
 function limbs(final=false){
  for(const r of rows){
   const c=r.chain,e=r.edge
   if(!c||!e||c.gone||c.parked)continue
   if(final){r.slip=0;r.reaction?.setScalar(0)}
   if(!lever(r))continue
   const {a,b}=e,k=r.k
   if(!final){
    if(c.id<3)armTension(c,e,k,at.x+delta.x,at.y+delta.y,at.z+delta.z)
    const u=(1-k)*a.invMass,v=k*b.invMass,w=u*(1-k)+v*k
    const gain=.79/Math.max(.17,w)
    delta.clampLength(0,7)
    if(u)shift(a,u*gain)
    if(v)shift(b,v*gain)
    continue
   }
   // Preserve the final link lengths. A correction at a split moves
   // only that fragment. A mounted edge shares the residual load with
   // the carrier unless the latter has its own independent support.
   if(c.free){
    for(const n of c.nodes)shift(n,1)
    continue
   }
   const d=limbBase(c.id)
   r.slip=delta.length()
   if(axial(d)!=null){(r.reaction??=new V()).copy(delta);continue}
   let count=0
   for(const p of rows)if(p.chain&&!p.chain.free&&limbBase(p.chain.id)===d)count++
   delta.clampLength(0,14).multiplyScalar(1/count)
   if(d.frame.grounded&&delta.z<0){
    // A grounded carrier has no downward travel left. The pin still
    // applies a moment around the contact patch, so the free side can
    // roll towards the pin without pushing the support through the deck.
    const floor=Math.min(0,d.frame.restZ-d.z)
    // Only a direct lever is rigid here. A wrist or ankle can still
    // turn at intermediate joints and should not rock the whole body.
    if(e===c.edges[0]){
     const x=r.target.x-314-d.x,y=r.target.y-d.frame.cy-d.y
     const load=2*clamp(delta.z-floor,-3,0)/((d.frame.axial||900)+x*x+y*y)
     d.frame.omega.x+=load*y;d.frame.omega.y-=load*x
    }
    delta.z=Math.max(delta.z,floor)
   }
   translate(d)
   for(const link of simulation.chains)if(!link.free&&limbBase(link.id)===d)
    for(const n of link.nodes)shift(n,1,true)
  }
 }
 return {rows,show,radius,available,capture,attach,detach:release,clear,forget,pose,cloth,
  reattach(edit){if(edit.epoch===epoch)return attach(edit.data)},
  mounted,loaded,
  get links(){for(const r of rows)if(r.edge)return true;return false},
  get(o){return objects.get(o)},get mask(){return mask},get body(){return !!(mask&1)},
  begin,axial,limbs,propStep,partStep,constrainDrive}
}
