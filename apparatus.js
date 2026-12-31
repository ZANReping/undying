// A single interchangeable fixture bay. Coordinates are in the ward's
// right/down/up chart. The device looks along +Y and stands on local Z=0.
// No scene-space transforms, active mechanisms or injuries are replayed
// from the shop record when loading a saved game.
const apparatusCatalog=Object.freeze({
 guillotine:{name:'断头台',price:1680,accent:'#efad7a',kind:'三孔枷板',action:'落刃',
  hint:'放入后，头和双手对准三个开口。合枷，再拉下红柄。',span:[175,488,171],view:[506,655,-60,288,.46,1.15]},
 gallows:{name:'绞刑架',price:1380,accent:'#e8c285',kind:'活动踏板',action:'开踏板',
  hint:'扳动侧柄开合踏板。悬挂时拖动身体，松手后会摆动。',span:[200,155,160],view:[404,799,0,390,.19,1.41]},
 wheel:{name:'死亡之轮',price:2280,accent:'#f2c471',kind:'惯性转盘',action:'转动',
  hint:'拨动轮缘或点转动。开启投刀后点轮面瞄准，飞刀随轮转动。',span:[356,136,142],view:[686,752,0,368,.22,1.36]},
 spit:{name:'转叉烤架',price:1980,accent:'#ff9871',kind:'旋转支架',action:'转动',
  hint:'拖动曲柄手动翻转。转动和炉火可以分别开关。',span:[394,150,158],view:[794,578,0,203,.38,.84]},
 maiden:{name:'铁处女',price:2080,accent:'#a4c8da',kind:'双扇铁门',action:'合门',
  hint:'拖动左右门扇控制开度，或点合门。移动途中可暂停或反向。',span:[245,88,208],view:[409,700,27,337,.13,1.38]}
})
const apparatusKeys=Object.keys(apparatusCatalog)
const wheelCapacity=6
function readApparatus(){
 const prior=s.apparatus
 const owned=apparatusKeys.filter(k=>Array.isArray(prior?.owned)&&prior.owned.includes(k))
 s.apparatus={owned,active:owned.includes(prior?.active)?prior.active:''}
}
function purchaseApparatus(key){
 const stock=s.apparatus
 if(!apparatusKeys.includes(key)||stock.owned.includes(key))return false
 const {price}=apparatusCatalog[key]
 if(!Number.isFinite(s.coins)||s.coins<price)return false
 s.coins-=price
 stock.owned.push(key)
 return true
}

// Find a free patch *before* displacing the current fixture. Include the
// moving door/counterweight envelope, the bed, the live cart positions
// and local scenery. Keep the front open towards the play area.
function apparatusBay(spec,fixtures,ignore){
 const [w,back,front]=spec.span
 const obstacles=[...fixtures.items,...fixtures.furniture]
 if(bedPresent())obstacles.push({x0:183,x1:445,y0:-16,y1:636,z1:65})
 const map=wardWalk,midX=(map.x0+map.x1)/2,midY=(map.y0+map.y1)/2
 let best=null,score=Infinity
 for(const quarter of [0,1,-1,2]){
  const turn=quarter*Math.PI/2,xAxis=Math.round(Math.cos(turn)),yAxis=Math.round(Math.sin(turn))
  const maxDepth=Math.min(carrierRange-8,812-back)
  const minDepth=-Math.min(carrierRange-8,812-front)
  for(let depth=maxDepth;depth>=minDepth;depth-=19){
   if(.08*(carrierRange-depth)>=score)break
   for(let lane=0;lane<=70;lane++){
    const across=(lane%2?-1:1)*Math.ceil(lane/2)*19
    if(.029*Math.abs(across)+.08*(carrierRange-depth)>=score)break
    const x=midX+depth*yAxis+across*xAxis,y=midY-depth*xAxis+across*yAxis
    const cx=x-(front-back)*.5*yAxis,cy=y+(front-back)*.5*xAxis
    const hx=xAxis?w:(back+front)/2,hy=yAxis?w:(back+front)/2
    if(cx-hx<map.x0+8||cy-hy<map.y0+8||cx+hx>map.x1-8||cy+hy>map.y1-8)continue
    const sign=across<0?-1:1,yaw=spec.view[4]*sign
    const slope=Math.tan(yaw),rise=1/(Math.tan(spec.view[5])*Math.cos(yaw))
    let cost=.029*Math.abs(across)+.08*(carrierRange-depth)
    for(const o of obstacles){
     if((ignore&&o.machine===ignore)||o.group?.visible===false||o.stowed)continue
     const dx=Math.max(o.x0-cx-hx,cx-hx-o.x1),dy=Math.max(o.y0-cy-hy,cy-hy-o.y1)
     if(dx<12&&dy<12){
      // The long support bed is narrower than the stock and its feet.
      // A rectangular swept hull would needlessly reject corners.
      let fits=false
      if(spec===apparatusCatalog.guillotine){
       const nearX=(o.x0+o.x1)*.5-x,nearY=(o.y0+o.y1)*.5-y
       const offset=nearY*xAxis-nearX*yAxis+(xAxis?o.y1-o.y0:o.x1-o.x0)*.5
       const clearance=Math.abs(nearX*xAxis+nearY*yAxis)-(xAxis?o.x1-o.x0:o.y1-o.y0)*.5
       fits=offset< -148&&clearance>90
      }
      if(!fits){cost=Infinity;break}
     }
     if(dx<60&&dy<60)cost+=2
     // Penalise objects that project in front of the apparatus,
     // including an IV stand or monitor just beyond its footprint.
     const px=(o.x0+o.x1)*.5-x,py=(o.y0+o.y1)*.5-y
     const halfX=(o.x1-o.x0)*.5,halfY=(o.y1-o.y0)*.5
     const near=py*xAxis-px*yAxis-(xAxis?halfY:halfX)
     if(near<0)continue
     const visible=(o.z1??50)-wardFloorZ-near*rise
     const gap=Math.abs(px*xAxis+py*yAxis-near*slope)-(xAxis?halfX:halfY)
     if(visible>0&&gap<w)cost+=Math.min(1,visible/84)*(w-gap)*.29
    }
    if(cost<score){best={x,y,turn,yaw};score=cost}
   }
  }
 }
 return best
}

// The carrier is constrained to a support frame. Cuffs constrain just the
// wrist or ankle. The bend plane still responds to gravity and a grab.
// The gallows leaves all limbs loose, and no guide survives release.
function apparatusHarness(T){
 const V=T.Vector3,Q=T.Quaternion
 const origin=new V(),basis=new Q(),pivot=new V(),axis=new V(),rest=new V(),bend=new V(),goal=new V(),elbow=new V(),tip=new V()
 const last=new V(),prev=new V(),spin=new Q(),sample=new V(),pull=new V()
 const up=new V(0,0,1)
 let state,body
 const position=(v,c,n)=>v.set(n.x,n.y,nodeHeight(c.id,n))
 function place(c,n,v,init=false){
  if(!init){
   n.px+=v.x-n.x;n.py+=v.y-n.y
   n.prevLift+=v.z-nodeHeight(c.id,n)
  }
  n.x=v.x;n.y=v.y;n.lift=v.z-bindHeight(c.id,n);n.z=n.vz=0
  if(init){
   n.px=n.x;n.py=n.y;n.prevLift=n.lift;n.liftV=0
  }
 }
 function wake(){
  restIsland.slow=restIsland.age=restIsland.quiet=0
  restIsland.asleep=restIsland.still=false
  for(const c of simulation.chains)c.parked=false
  for(const d of trunk.bands)d.parked=false
 }
 function world(out,x,y,z){
  return out.set(x,y,z).applyQuaternion(state.root.quaternion).add(state.root.position)
 }
 function align(first=false){
  if(!state)return
  const d=body,f=d.frame,m=state
  prev.set(d.x,d.y,d.z);spin.copy(f.q).invert()
  // Locate the same material row even after the upper segment's
  // centre of rotation changes (e.g. after a cut at the neckline).
  const row=m.row
  world(origin,m.center.x,m.center.y,m.center.z)
  basis.multiplyQuaternions(m.root.quaternion,m.rotation)
  pivot.set(0,f.cy-row,-m.depth).applyQuaternion(basis).add(origin)
  d.x=pivot.x-314;d.y=pivot.y-f.cy;d.z=pivot.z
  f.q.copy(basis);refreshFrame(d)
  f.bow=null;f.released=true;f.grounded=false;f.omega.set(0,0,0)
  d.vx=d.vy=d.vz=0
  spin.premultiply(basis)
  if(!first&&Math.abs(spin.w)>1-1e-12&&Math.abs(prev.x-d.x)+Math.abs(prev.y-d.y)+Math.abs(prev.z-d.z)<1e-6)return
  // Move only the constrained chains with a rotating support. A loose
  // hand keeps its world velocity and a detached part has no motor.
  if(!first)for(const id of ids){
   const c=rig[id].main
   if(!m.cuffs[id]||c.free||c.gone)continue
   for(const n of c.nodes){
    position(sample,c,n).sub(prev).sub(last.set(314,f.cy,0)).applyQuaternion(spin).add(pivot)
    place(c,n,sample)
   }
  }
 }
 function ready(){
  return !state&&!trunk.cuts.length&&!neckJoint.mark&&!trunk.upper.gone&&!waking.active&&
   ids.every(id=>rig[id]?.main?.nodes.length===4&&!rig[id].mark&&!rig[id].main.gone&&!growing[id])
 }
 function mount(m){
  if(!ready())return false
  simulation.postures?.release()
  if(simulation.anchors?.body)simulation.anchors.clear('body')
  wake();state=m;body=trunk.upper
  for(const n of [spine.head,spine.neck]){
   n.x=n.px=314;n.y=n.py=n===spine.head?56:111;n.elev=n.twist=0
  }
  spine.head.cervical=null
  align(true)
  for(const id of ids){
   const c=rig[id].main
   c.resting=c.dragged=c.above=null
   c.overhang=true;c.roll=c.rollV=0
   c.clavicle=c.traction=0
   const n=c.nodes[0]
   for(let j=0;j<c.nodes.length;j++){
    const p=c.nodes[j],arm=id<3
    bodyPoint(sample,body,314+side(id)*(Math.abs(n.bx-314)+(arm?j*8:j*1.6)),p.by,arm?2:-3)
    if(!arm&&j===3&&m.upright)bodyPoint(sample,body,n.bx,534,45)
    place(c,p,sample,true)
   }
   // Sample the scapula again with the posed humerus.
   for(let pass=0;pass<3;pass++){
    anchorRoot(c,n,body)
    if(m.cuffs[id])fasten(c,true)
   }
  }
  contactBounds('exact')
  return true
 }
 function fasten(c,init=false){
  const id=c.id,arm=id<3,m=state,h=m.targets[id],sign=side(id)
  if(!h||!m.cuffs[id]||c.gone||c.nodes.length<4)return
  const [root,joint,end,finger]=c.nodes,[a,b,last]=c.edges
  const A=a.len,B=b.len
  bodyPoint(goal,body,314+sign*h.x,h.y,h.z)
  position(rest,c,root)
  axis.subVectors(goal,rest)
  const dist=clamp(axis.length(),Math.abs(A-B)+.04,A+B-.02)
  axis.normalize()
  goal.copy(rest).addScaledVector(axis,dist)
  const t=(dist*dist+A*A-B*B)/(2*dist)
  const radius=Math.sqrt(Math.max(0,A*A-t*t))
  elbow.copy(rest).addScaledVector(axis,t)
  bend.set(sign*h.pole.x,h.pole.y,h.pole.z).applyQuaternion(basis)
  // A little slack is visible when a limb rotates against gravity.
  bend.addScaledVector(up,arm?-.23:-.14)
  if(!init&&grab?.c===c){
   pull.set(grab.x,grab.y,grab.spatial?grab.height:nodeHeight(id,joint)).sub(elbow)
   bend.addScaledVector(pull,.013)
  }
  bend.addScaledVector(axis,-axis.dot(bend))
  if(bend.lengthSq()<.0001)bend.set(0,0,1).cross(axis)
  elbow.addScaledVector(bend.normalize(),radius)
  // IK removes relative motion at the two supports. Do not preserve
  // a blocked gravity impulse in Verlet history. On release the frame
  // supplies tangential velocity exactly once, even after long idles.
  place(c,joint,elbow,true)
  place(c,end,goal,true)
  tip.set(sign*h.tip.x,h.tip.y,h.tip.z).applyQuaternion(basis).normalize()
  if(!init&&!h.plant){
   position(sample,c,finger).sub(goal).normalize()
   const weight=grab?.c===c ? .74 : m.key==='maiden' ? 0 : .33
   tip.lerp(sample,weight).normalize()
  }
  place(c,finger,tip.multiplyScalar(last.len).add(goal),true)
 }
 function project(){
  for(const id of ids)if(state.cuffs[id])fasten(rig[id].main)
 }
 function drift(c){
  const m=state
  worldDirection(axis,m,m.key==='spit'?m.speed:0,m.key==='wheel'?m.speed:0,0)
  for(const n of c.nodes){
   const v=sample.crossVectors(axis,position(last,c,n).sub(origin)).clampLength(0,8)
   n.px=n.x-v.x;n.py=n.y-v.y;n.liftV=v.z
  }
 }
 function release(push=0){
  if(!state)return
  const m=state,d=body
  state=null;body=null
  wake()
  // Restore velocity at each support, including the tangential component
  // of the wheel or rotisserie. Never fling pieces cut loose beforehand.
  worldDirection(pull,m,0,push,0)
  worldDirection(axis,m,m.key==='spit'?m.speed:0,m.key==='wheel'?m.speed:0,0)
  d.frame.omega.copy(axis)
  pivot.set(314+d.x,d.frame.cy+d.y,d.z)
  const velocity=at=>sample.crossVectors(axis,at.sub(origin)).add(pull).clampLength(0,8)
  const u=velocity(pivot);d.vx=u.x;d.vy=u.y;d.vz=u.z+Math.min(0,m.fall)
  if(m.key==='gallows'){
   worldDirection(last,m,m.swingV*310,m.swayV*310,0)
   d.vx+=last.x;d.vy+=last.y
  }
  for(const id of ids){
   if(!m.cuffs[id])continue
   const c=rig[id].main
   for(const n of c.nodes){
    const v=velocity(position(last,c,n))
    n.px=n.x-v.x;n.py=n.y-v.y;n.liftV=v.z
   }
  }
 }
 function worldDirection(out,m,x,y,z){return out.set(x,y,z).applyQuaternion(m.root.quaternion)}
 return {mount,align,project,release,drift,ready,wake,world,get loaded(){return !!state}}
}

function makeApparatusState(T,key,bay){
 const V=T.Vector3,q=new T.Quaternion()
 const root=new T.Group()
 root.name=apparatusCatalog[key].name
 root.position.set(bay.x,bay.y,wardFloorZ)
 root.rotation.z=bay.turn
 const m={key,bay,root,rotation:q,row:neckLine,depth:0,center:new V(),
  targets:{},cuffs:{},aiming:false,flight:null,darts:[],angle:0,speed:0,brake:false,drive:false,
  fire:false,heat:0,ticks:0,elapsed:0,ember:0,tension:0,swing:0,sway:0,
  swingV:0,swayV:0,fall:0,drop:0,gate:0,goal:0,opening:false,
  blade:0,bladeV:0,lever:0,struck:false,waiting:false,engaged:false,release:false,
  // An open door, a cocked carriage and a closed trapdoor are all idle.
  upright:['maiden','gallows','wheel'].includes(key)}
 function support(id,x,y,z,pole,tip){
  m.targets[id]={x,y,z,pole:new V(...pole).normalize(),tip:new V(...tip).normalize()}
 }
 if(key==='guillotine'){
  q.setFromAxisAngle(new V(1,0,0),Math.PI)
  m.center.z=242;m.depth=4
  for(const id of [1,2])support(id,96,neckLine,4,[.42,1,-.35],[.07,-1,.18])
 }else if(key==='wheel'){
  m.center.z=365;m.row=279
  for(const id of [1,2])support(id,149,42,-2,[.82,1,.21],[.54,-1,.1])
  for(const id of [5,6])support(id,131,492,-3,[.12,0,1],[.32,.58,.8])
 }else if(key==='spit'){
  m.center.z=241;m.row=284
  for(const id of [1,2])support(id,72,261,-5,[.7,.1,-.55],[.05,1,.04])
  for(const id of [5,6])support(id,39,517,-4,[0,0,1],[.02,.7,1])
 }else{
  m.center.z=key==='gallows'?620:491
  m.depth=3
  if(key==='maiden')for(const id of [1,2])support(id,67,260,15,[1,.1,-.16],[.15,1,.18])
 }
 return m
}

function makeApparatus(T,room,fixtures){
 const V=T.Vector3,Q=T.Quaternion,pi=Math.PI
 const harness=apparatusHarness(T)
 const x=new V(1,0,0),y=new V(0,1,0),z=new V(0,0,1),turn=new Q()
 const vec=new V(),delta=new V(),dropRay=new T.Ray(),inv=new T.Matrix4()
 let m=null,art=null,listener=null,emit=null,drag=null,view=null
 const awake=()=>harness.wake()
 function inform(reason){
  if(listener)listener(reason||'')
 }
 function poseFrame(){
  const q=m.rotation
  if(m.key==='wheel')q.setFromAxisAngle(y,m.angle).multiply(turn.setFromAxisAngle(x,-pi/2))
  if(m.key==='spit')q.setFromAxisAngle(x,m.angle).multiply(turn.setFromAxisAngle(z,-pi/2))
  if(m.key==='maiden'||m.key==='gallows'){
   q.setFromAxisAngle(x,-pi/2)
   if(m.key==='gallows'){
    const a=m.swing,b=m.sway,h=(m.length||135)+m.drop
    m.center.set(h*Math.sin(a)*Math.cos(b),h*Math.sin(b),755-h*Math.cos(a)*Math.cos(b))
    q.premultiply(turn.setFromAxisAngle(x,b*.69))
    q.premultiply(turn.setFromAxisAngle(y,-a*.69))
   }
  }
 }
 function draw(){
  poseFrame()
  art.update()
 }
 function moving(){
  return !!(m&&(drag||m.drive||m.fire||m.heat||m.speed||m.brake||m.drop||m.bladeV||m.flight||
   m.opening||m.release||!m.waiting&&m.gate!==m.goal))
 }
 function busy(){return m?.engaged||moving()}
 function abandon(){
  if(!m)return
  drag=null;view=null
  if(m.engaged)harness.release()
  m.engaged=false
  art.dispose()
  m=art=null
  awake()
 }
 function deploy(key,replace=false){
  if(!key){
   abandon();s.apparatus.active='';inform('stow');return true
  }
  if(!apparatusKeys.includes(key)||!s.apparatus.owned.includes(key))return false
  if(m?.key===key&&!replace)return true
  const bay=apparatusBay(apparatusCatalog[key],fixtures,m)
  if(!bay)return false
  abandon()
  m=makeApparatusState(T,key,bay)
  // A deliberate drag of the torso through the fixture's opening
  // can seat it without a second finger. The ray is evaluated in
  // device space, so the threshold works from oblique views too.
  const [w,b,h,z]={
   guillotine:[118,74,74,244],gallows:[90,65,182,456],
   wheel:[184,55,197,366],spit:[224,55,64,241],maiden:[83,48,199,302]
  }[key]
  m.entry=new T.Box3(new V(-w,-b,z-h),new V(w,b,z+h))
  poseFrame()
  room.add(m.root)
  art=makeApparatusModel(T,m,fixtures)
  s.apparatus.active=key
  draw();awake();inform('deploy')
  return true
 }
 function accepts(g,ray,blocked){
  if(!m||m.engaged||m.release||m.bladeV||g?.n!==trunk.upper||g.c!==spine||g.travel<20||g.line&&!g.line.released||!harness.ready())return false
  // Raycasting behind the held character is intentional. A solid
  // foreground obstacle, however, should never trigger a drop.
  dropRay.copy(ray).applyMatrix4(inv.copy(m.root.matrixWorld).invert())
  if(!dropRay.intersectBox(m.entry,vec))return false
  return !blocked||!blocked(vec.applyMatrix4(m.root.matrixWorld).distanceTo(ray.origin))
 }
 function restore(){
  const key=s.apparatus?.active||''
  if(!deploy(key,true))deploy('')
 }
 function clearDarts(){
  m.aiming=false;m.flight=null;m.darts.length=0
 }
 function clearMotion(){
  drag=null
  clearDarts()
  m.lever=m.speed=m.bladeV=m.goal=m.gate=m.swing=m.swingV=m.sway=m.swayV=m.drop=m.fall=0
  m.ticks=m.heat=m.tension=m.elapsed=m.angle=m.blade=m.ember=0
  m.drive=m.brake=m.waiting=m.opening=m.struck=m.fire=m.release=false
 }
 function reset(){
  if(!m)return
  if(m.engaged)harness.release()
  clearMotion();m.engaged=false;m.cuffs={}
  draw();awake();inform('reset')
 }
 // Match the actual soles, including shoe heels, to the platform.
 // As the hatch opens both feet regain their own inertia and contacts.
 function plant(){
  const floor=m.key==='maiden'?45:176
  const feet=[5,6].map(id=>simulation.postures.sole(id))
  const stance=415.3+Math.min(feet[0].height,feet[1].height)
  m.center.z=stance+floor
  m.length=755-m.center.z
  for(const id of [5,6]){
   const {angle,height}=feet[id-5]
   m.targets[id]={x:33,y:neckLine+stance-height,z:-6,plant:true,
    pole:new V(0,0,1),tip:new V(.062,Math.cos(angle),Math.sin(angle))}
  }
 }
 function load(){
  if(!m||!harness.ready()||m.engaged||m.release||m.bladeV)return false
  clearMotion()
  if(m.key==='gallows'||m.key==='maiden')plant()
  for(const id in m.targets)m.cuffs[id]=true
  poseFrame()
  if(!harness.mount(m))return false
  m.engaged=true
  draw();inform('load')
  return true
 }
 function letOut(){
  const speed=m.key==='guillotine'?0:m.key==='gallows'?.9:2.8
  harness.release(speed)
  clearDarts()
  m.cuffs={};m.release=m.engaged=false
  m.drive=m.fire=m.brake=false
  m.speed=0
  m.tension=m.ticks=0
  draw();awake();inform('release')
 }
 function unload(){
  if(!m?.engaged||m.release)return false
  drag=null;m.lever=0;m.release=true
  m.drive=m.fire=false
  if(m.key==='guillotine'){
   m.bladeV=0;m.opening=true
   m.goal=0
  }else if(m.key==='maiden'){
   m.goal=0;m.waiting=false
  }else letOut()
  if(m.release)inform()
  return true
 }
 function hit(type,contact){
  if(!m.engaged||m.release)return
  emit?.(type,contact)
 }
 function pivotPoint(out,point){
  out.copy(point).sub(m.root.position)
  const t=m.bay.turn,c=Math.cos(t),s=Math.sin(t),a=out.x,b=out.y
  return out.set(a*c+b*s,b*c-a*s,out.z)
 }
 function swing(){
  const down=m.goal===1&&m.gate>.52
  const released=down||m.drop>0
  if(!m.engaged){
   m.fall=0;m.drop=Math.max(0,m.drop-4)
   m.swing*=.82;m.sway*=.82
   return
  }
  for(const id of [5,6]){
   m.cuffs[id]=!down&&m.drop<3&&m.gate<.25&&!rig[id].mark&&!rig[id].main.gone
  }
  if(down){
   // A rope pulls only in extension. The hatch contributes no support
   // once it clears the feet. Integrate and damp in fixed simulation time.
   const pull=Math.max(0,m.drop-101)
   m.fall=fallSpeed(m.fall)
   if(pull)m.fall+=pull*.125-m.fall*.42
   m.drop=clamp(m.drop-m.fall,0,123)
  }else{
   m.fall=0
   m.drop=Math.max(0,m.drop-3.8)
  }
  m.tension=down?footSoft(101,105,m.drop):0
  if(released){
   const L=m.length+m.drop+129
   const pin=grab&&(grab.n===trunk.upper||grab.c===spine||ids.includes(grab.c?.id)&&!grab.c.free)
   if(pin){
    const n=grab.n
    delta.set(grab.x-n.x,grab.y-n.y,0)
    delta.applyAxisAngle(z,-m.bay.turn)
    m.swingV+=clamp(delta.x/L,-.45,.45)*.016
    m.swayV+=clamp(delta.y/L,-.4,.4)*.016
   }
   for(const k of ['swing','sway']){
    const v=k+'V',limit=k==='swing'?.33:.29
    m[v]=clamp((m[v]-.526*Math.sin(m[k])/L)*(down?.985:.82),-.026,.026)
    m[k]=clamp(m[k]+m[v],-limit,limit)
    if(Math.abs(m[k])===limit)m[v]*=-.24
   }
   if((m.ticks+=m.tension)>=36){m.ticks-=36;hit('tension')}
  }else m.swing=m.sway=m.swingV=m.swayV=m.ticks=0
 }
 function cancelAim(){
  if(m?.aiming){m.aiming=false;inform()}
 }
 // Launch along the tapped screen ray. The disc keeps turning during
 // flight. Resolve at presentation time so the pick mesh agrees with
 // the displayed pose even after multiple simulation substeps.
 const aimRay=new T.Raycaster(),bladeHits=[]
 function toss(px,py,camera){
  if(!m?.aiming||m.flight||m.darts.length>=wheelCapacity)return false
  aimRay.setFromCamera({x:px/313.5-1,y:1-py/313.5},camera)
  const r=dropRay.copy(aimRay.ray).applyMatrix4(inv.copy(m.root.matrixWorld).invert())
  if(r.direction.y>-.28)return false
  const distance=(-30-r.origin.y)/r.direction.y
  if(distance<0)return false
  const goal=r.at(distance,new V())
  if(Math.hypot(goal.x,goal.z-m.center.z)>308)return false
  const from=r.at(Math.max(0,distance-342),new V())
  m.flight={from,goal,pos:from.clone(),tick:0}
  awake();draw()
  return true
 }
 function present({mesh,surfaceIndex}){
  const shot=m?.flight
  if(!shot&&!m?.darts.length)return
  let changed=false
  // A hit on a free arm follows its actual triangle, not the projection
  // of its wrist cuff on the wheel. Rebind only on a topology change.
  for(const dart of m.darts){
   if(!dart.anchor)continue
   if(dart.anchor[6]!==surfaceIndex.version){
    dart.anchor=surfaceIndex.refitPoint(dart.anchor[8],dart.bind)?.anchor
    if(!dart.anchor){
     dart.at.y=-30;changed=true
     continue
    }
   }
   if(!surfaceIndex.anchor(dart,vec))continue
   m.root.worldToLocal(vec).sub(m.center).applyAxisAngle(y,-m.angle)
   if(vec.distanceToSquared(dart.at)>.0001){
    dart.at.copy(vec);changed=true
   }
  }
  if(!shot||shot.tick<12){
   if(changed)art.refreshDarts()
   return
  }
  m.flight=null
  const p=shot.goal,dart={at:p,turn:-m.angle}
  if(m.engaged){
   const ray=aimRay.ray
   ray.origin.copy(shot.from).applyMatrix4(m.root.matrixWorld)
   ray.direction.copy(p).applyMatrix4(m.root.matrixWorld).sub(ray.origin)
   aimRay.far=ray.direction.length()
   ray.direction.normalize()
   mesh.updateWorldMatrix(true,false)
   bladeHits.length=0
   mesh.raycast(aimRay,bladeHits)
   const h=bladeHits[0]
   if(h&&h.distance<=aimRay.far){
    const q=mesh.userData.pick(h)
    if(!q.cap&&!q.c?.free&&Number.isFinite(q.depthZ)){
     p.copy(h.point).applyMatrix4(inv.copy(m.root.matrixWorld).invert())
     dart.anchor=q.anchor;dart.bind=[q.x,q.y,q.depthZ]
     hit('dart',q)
    }
   }
  }
  // Board hits stay in wheel space and cost nothing while parked.
  p.sub(m.center).applyAxisAngle(y,-m.angle)
  m.darts.push(dart)
  art.refreshDarts();inform('land')
 }
 function rotate(){
  if(drag?.part!=='rotor'&&drag?.part!=='crank'){
   if(m.brake){
    m.speed*=.842
    if(Math.abs(m.speed)<.001){m.speed=0;m.brake=false;inform()}
   }else if(m.drive)m.speed=lerp(m.speed,.026,.075)
   else if(m.speed){
    m.speed*=m.key==='wheel'?.994:.946
    if(Math.abs(m.speed)<.0009){m.speed=0;inform()}
   }
   m.angle=wrap(m.angle+m.speed)
  }
  if(m.flight){
   const f=m.flight,t=Math.min(1,++f.tick/12)
   f.pos.lerpVectors(f.from,f.goal,t)
   f.pos.z+=68*t*(1-t)
  }
  if(m.key==='spit'){
   m.heat=clamp(m.heat+(m.fire?.014:-.024),0,1)
   if(m.engaged&&m.fire&&(m.ticks+=m.heat)>=47){
    m.ticks-=47
    hit('heat')
   }
  }
 }
 function advance(){
  if(!busy())return
  let changed=false
  if(m.engaged){
   if(trunk.cuts.length||trunk.upper.gone||neckJoint.mark&&m.key!=='guillotine'||simulation.postures?.active){
    reset();return
   }
   for(const id of ids)if(m.cuffs[id]&&(rig[id].mark||rig[id].main.gone)){
    m.cuffs[id]=false;changed=true
   }
   if(changed)inform()
  }
  if(!changed&&!moving()){
   if(m.engaged)harness.align()
   return
  }
  const before=m.gate
  if(!m.waiting&&m.gate!==m.goal){
   // Raise the suspension before the floor closes under it.
   const speed=m.key==='gallows'?.04:m.key==='maiden'?.019:.037
   if(m.key!=='gallows'||m.goal||m.drop<10)
    m.gate+=clamp(m.goal-m.gate,-speed,speed)
   if(Math.abs(m.gate-m.goal)<1e-6){m.gate=m.goal;inform()}
  }
  m.elapsed++
  switch(m.key){
   case 'wheel':case 'spit':rotate();break
   case 'gallows':
    if(before<.52&&m.gate>=.52)m.swingV=.006
    swing();break
   case 'guillotine':
    if(m.opening){
     m.blade=Math.max(0,m.blade-8)
     if(!m.blade){m.opening=false;inform()}
    }else if(m.bladeV){
     m.bladeV=Math.min(24,m.bladeV+.98)
     const last=m.blade
     m.blade=Math.min(238,last+m.bladeV)
     if(last<196&&m.blade>=196&&!m.struck){
      m.struck=true
      if(!neckJoint.mark)hit('blade')
     }
     if(m.blade===238){m.bladeV=0;inform('stop')}
    }
    break

  }
  if(m.release&&!m.gate&&!m.opening){letOut();return}
  draw()
  if(m.key==='maiden')checkDoor()
  if(m.engaged)harness.align()
 }
 function checkDoor(){
  if(m.gate<.41)m.struck=false
  if(m.gate>.99&&!m.struck){
   m.struck=true;hit('door')
  }
 }
 function command(action){
  if(!m||m.release)return false
  if(action==='load')return load()
  if(action==='release')return unload()
  if(action==='reset'){reset();return true}
  if(action.startsWith('band')){
   const id=Number(action.slice(4))
   if(!m.engaged||!m.targets[id]||!['wheel','spit'].includes(m.key)||rig[id].mark||rig[id].main.gone)return false
   if(m.cuffs[id])harness.drift(rig[id].main)
   m.cuffs[id]=!m.cuffs[id]
  }else if(m.key==='wheel'||m.key==='spit'){
   if(action==='aim'&&m.key==='wheel')m.aiming=!m.aiming
   else if(action==='clear'&&m.key==='wheel'){
    if(m.flight)return false
    m.darts.length=0
   }
   else if(action==='heat'&&m.key==='spit')m.fire=!m.fire
   else if(action==='brake'||action==='primary'&&(m.drive||Math.abs(m.speed)>.001)&&!m.brake){
    m.drive=false;m.brake=true
   }else if(action==='primary'){
    m.brake=false
    if(m.key==='wheel')m.speed=.069
    else m.drive=true
   }else if(action==='reverse'){
    m.brake=m.drive=false;m.speed=m.key==='wheel'?-.064:-.031
   }else return false
  }else if(m.key==='guillotine'){
   if(m.opening||m.bladeV||m.gate!==m.goal)return false
   if(action==='gate'||action==='primary'&&m.gate===0){
    if(m.blade)return false
    m.goal=1-m.gate
   }else if(action==='primary'){
    if(m.blade){m.opening=true;m.struck=false}
    else if(m.gate===1)m.bladeV=.1
    else return false
   }else return false
  }else if(m.key==='gallows'&&action==='swing'){
   if(!m.engaged||m.gate<.6||!m.goal)return false
   m.swingV=clamp(m.swingV+(m.swing>0?-.013:.013),-.026,.026)
  }else if(action==='pause'&&m.key==='maiden'&&m.gate!==m.goal){
   m.waiting=!m.waiting
  }else if(action==='primary'){
   m.waiting=false
   m.goal=m.goal?0:1
  }else return false
  draw();awake();inform('operate')
  return true
 }
 function focus(controls,overview=false){
  if(!m)return
  const [width,height,depth,lift,,inclination]=apparatusCatalog[m.key].view
  const room=typeof roomFrame==='undefined'?null:roomFrame
  const span=room?.span||627,w=room?.width||627,h=room?.height||627
  const compact=w>540&&h<621
  const dock=typeof el==='function'&&el('apparatusDock')
  const bounds=typeof el==='function'&&el('viewBounds')?.getBoundingClientRect?.()
  const top=dock?.offsetHeight?dock.offsetTop+dock.offsetHeight+8:compact?89:w<940?161:118
  const bottom=bounds?.bottom?bounds.bottom-10:h-(compact?113:w<=760?222:234)
  const visible=Math.max(h*.34,bottom-top)
  const focal=.5*span/Math.tan(controls.camera.fov*pi/360)
  const pad=w<375?109:w<761?124:165
  const across=Math.max(w*.61,w-pad),state=controls.state
  overview=overview&&!m.engaged&&!m.aiming
  let distance
  if(overview){
   // Fit the two grip targets along the longer usable screen axis.
   // An overhead view avoids putting the empty frame in front of
   // the patient, even if the device sits behind the bed.
   bodyPoint(vec,trunk.upper,314,199,0)
   vec.y*=-1
   m.root.localToWorld(m.entry.getCenter(delta))
   state.center.lerpVectors(vec,delta,.5)
   delta.sub(vec)
   const wide=across>visible
   state.turn=Math.atan2(delta.y,delta.x)-pi/2
   state.tilt=.29
   state.roll=wide?-pi/2:0
   const forward=Math.hypot(delta.x,delta.y)
   const space=forward*Math.cos(state.tilt)+delta.z*Math.sin(state.tilt)
   const reach=forward*Math.sin(state.tilt)-delta.z*Math.cos(state.tilt)
   distance=focal*Math.max((Math.abs(space)+282)/Math.max(across,visible),308/Math.min(across,visible))+.5*Math.abs(reach)
  }else{
   state.turn=-m.bay.turn+m.bay.yaw;state.tilt=inclination;state.roll=0
   state.center.set(0,depth,lift).applyQuaternion(m.root.quaternion).add(m.root.position)
   state.center.y*=-1
   distance=Math.max(width/across,height/visible)*focal+68
  }
  state.distance=distance=clamp(distance,440,3610)
  controls.place()
  if(room?.height){
   const shift=(top+visible*.5-room.top-span*.5)*distance/focal
   state.center.addScaledVector(vec.set(0,1,0).applyQuaternion(controls.camera.quaternion),shift)
   controls.place()
  }
  view={...state,center:state.center.clone(),overview}
 }
 function resize(controls){
  const c=controls.state
  if(view&&view.turn===c.turn&&view.tilt===c.tilt&&view.roll===c.roll&&
   c.distance===view.distance&&view.center.equals(c.center))focus(controls,view.overview)
 }
 function begin(part,x,y,controls){
  if(!m||m.release)return
  const pos=m.root.localToWorld(vec.copy(m.center))
  pos.project(controls.camera)
  const cx=313.5*(1+pos.x),cy=313.5*(1-pos.y)
  const carrier=part==='carrier'
  if(carrier)part=m.key==='wheel'?'rotor':m.key==='spit'?'crank':'body'
  drag={part,carrier,camera:controls.camera,x,y,cx,cy,dir:Math.atan2(y-cy,x-cx),gate:m.gate,slid:false,stamp:performance.now()}
 }
 function move(x,y){
  const p=drag
  if(!p)return
  if(p.part==='throw'){p.x=x;p.y=y;return}
  if(!p.slid&&Math.hypot(x-p.x,y-p.y)<4)return
  const wheel=m.key==='wheel',part=p.part
  if(part==='rotor'||part==='crank'){
   const dir=Math.atan2(y-p.cy,x-p.cx)
   const d=clamp(wheel?wrap(dir-p.dir):.016*(y-p.y),-.52,.52)
   const time=performance.now()
   m.angle=wrap(m.angle+d)
   m.speed=lerp(m.speed,clamp(d*16.67/Math.max(8,time-p.stamp),-.085,.085),p.slid?.52:1)
   m.drive=m.brake=false
   p.dir=dir;p.y=y;p.stamp=time
  }else if(m.key==='maiden'&&part.startsWith('door')){
   m.gate=clamp(p.gate+(part==='doorL'?1:-1)*(x-p.x)/98,0,1)
   m.waiting=true
   m.goal=m.gate<.5?0:1
  }else if(part==='lever'){
   // Preview travel while held. A pinch, lost capture or releasing
   // the handle above the detent must not start the mechanism.
   m.lever=clamp((y-p.y)/24,0,1)
  }else if(part==='body'&&m.key==='gallows'&&m.engaged){
   m.swingV=clamp((x-p.x)*.00025,-.02,.02)
  }else return
  p.slid=true;draw();awake()
  if(m.key==='maiden')checkDoor()
 }
 function end(cancel=false){
  const p=drag
  drag=null
  if(!p||!m)return
  if(p.part==='lever'){
   const trigger=!p.slid||m.lever>=.42
   m.lever=0
   if(cancel||!trigger||!command('primary'))draw()
   return
  }
  if(m.key==='maiden'&&p.slid){
   m.goal=m.gate<.5?0:1
   if(m.gate===m.goal)m.waiting=false
   inform()
  }
  if(cancel)return
  if(p.part==='throw'){
   if(!toss(p.x,p.y,p.camera))inform('miss')
   return
  }
  if(p.slid){
   if(performance.now()-p.stamp>110&&(p.part==='rotor'||p.part==='crank'))m.speed=0
   inform();return
  }
  const k=p.part
  if(p.carrier||k==='body')inform('panel')
  else command(k==='rotor'||k==='crank'||k.startsWith('door')?'primary':k)
 }
 return {command,deploy,restore,load,unload,reset,advance,focus,resize,begin,move,end,accepts,present,cancelAim,
  onChange(fn){listener=fn},onImpact(fn){emit=fn},
  project:harness.project,get current(){return m},get loaded(){return !!m?.engaged},
  get active(){return busy()},get ready(){return harness.ready()},get dragging(){return !!drag},
  get moving(){return moving()}}
}

// Contact lives in the original material chart, so turning a support
// changes the exposed surface. Hits use the same pick mesh and saved
// marks as the tools and never need to change the equipped tool.
function apparatusImpact(T,patient,m,type,contact){
 if(!m?.engaged||m.release)return null
 const marks=[]
 const down=isDown()
 let harm=0,pain=0,shock=0,power=0,lethal=0
 const mark=(q,i)=>({...surfaceLayer(q),p:q.p,x:q.x,y:q.y,back:q.back,i,
  time:Date.now(),seed:Math.random()*100000})
 if(type==='blade'){
  if(m.key!=='guillotine'||neckJoint.mark||!m.struck||m.gate!==1)return null
  const q={p:0,region:0,x:314,y:neckLine,skinZ:0,hair:false}
  const split=sawSite(q)
  if(!split?.neck)return null
  marks.push({...mark(q,7),...split,cut:true})
  lethal=fatalRequirement(split)
  harm=30;pain=54;shock=16;power=95
 }else if(type==='dart'){
  if(m.key!=='wheel'||!contact)return null
  const q=contact
  marks.push({...mark(q,0),spatial:true,region:q.region,trace:[[q.x,q.y,q.depthZ,.74]]})
  harm=q.hair?0:12;pain=harm;shock=harm?4:0;power=harm?20:0
 }else if(type==='tension'){
  if(m.key!=='gallows'||down||!m.tension||neckJoint.mark)return null
  harm=6;pain=5;shock=3;power=9
 }else if(type==='door'||type==='heat'){
  const heat=type==='heat'
  if(heat?m.key!=='spit'||down||!m.fire||!m.heat:m.key!=='maiden'||m.gate<.99)return null
  const {mesh}=patient
  mesh.updateWorldMatrix(true,false)
  const ray=new T.Raycaster(),hits=[]
  function cast(node,x,y,z,dy,dz,range){
   const r=ray.ray
   r.origin.set(x,y,z).applyMatrix4(node.matrixWorld)
   r.direction.set(0,dy,dz).transformDirection(node.matrixWorld)
   ray.far=range;hits.length=0
   mesh.raycast(ray,hits)
   if(!hits.length)return
   let h=hits[0]
   for(const other of hits)if(other.distance<h.distance)h=other
   if(h.distance>range)return
   const q=mesh.userData.pick(h)
   if(q.cap||q.c?.free||q.hair||!Number.isFinite(q.depthZ))return
   const entry=mark(q,heat?5:0)
   entry.region=q.region;entry.spatial=true
   entry.trace=[[q.x,q.y,q.depthZ,heat?.91:.66]]
   if(heat)entry.reach=9
   marks.push(entry)
  }
  if(heat){
   // Probe the underside only. A second sample slightly off-axis
   // catches separated limbs when the first ray passes through a gap.
   const lane=m.ember++%6
   const x=[-118,-61,-6,52,115,173][lane]
   cast(m.root,x,0,102,0,1,169)
   if(!marks.length)cast(m.root,x,m.ember%2?29:-29,102,0,1,169)
   harm=8;pain=10;shock=3;power=14
  }else{
   for(const p of m.contacts)cast(p.leaf,p.x,-6,p.z,-1,0,p.length-6)
   harm=Math.min(48,marks.length*7);pain=harm;shock=Math.ceil(harm*.34);power=harm*2
  }
  if(!marks.length)return null
 }else return null
 for(const entry of marks){
  if(s.marks.length>=96){
   const i=s.marks.findIndex(o=>!o.cut&&!o.sutures?.length)
   if(i<0&&!entry.cut)continue
   if(i>=0)s.marks.splice(i,1)
  }
  s.marks.push(entry)
 }
 if(!down){
  s.pain=clamp(s.pain+pain,0,vitalCap('pain'))
  s.mind=clamp(s.mind-shock,0,vitalCap('mind'))
  chargeHealth(harm,lethal)
  power=Math.round(power*(1+.25*s.level))
  s.power+=power;s.total+=power;s.taps++
 }else power=0
 if(lethal)rebuildRig()
 return {type,marks,power,down,harm}
}
