// node tests/continuity.cjs --apparatus
// Use the game's scene, pick geometry, rigs, collisions and fixed clock.
// The renderer is stubbed. None of these checks depend on pixels or FPS.
{
 avatar=a
 const T=THREE,V=T.Vector3,C=a.controls,ward=a.ward,f=ward.fixtures,m=ward.machine
 const station=key=>apparatusCatalog[key]
 assert.equal(m,simulation.machine)
 assert.equal(apparatusKeys.length,5)
 Object.assign(s,{coins:0,power:0,total:0,taps:0,level:0,pain:0,loose:{},outfit:'sailor',marks:[],
  selected:8,health:100,mind:100,training:baseTraining(),motion:true,physicsSleep:true,softness:100,mobility:100})
 simulation.webBudget=18
 s.collarTint=.93
 readApparatus()
 assert(!('collarTint' in s)&&s.hearthLevel===75)
 assert.deepEqual(s.apparatus,{owned:[],active:''})
 assert(!m.deploy('wheel')&&!purchaseApparatus('wheel'))
 s.apparatus={owned:['unknown','wheel','wheel'],active:'maiden',engaged:true,fire:true}
 readApparatus()
 assert.deepEqual(s.apparatus,{owned:['wheel'],active:''})
 s.apparatus.owned.length=0
 s.coins=apparatusKeys.reduce((sum,k)=>sum+station(k).price,0)
 for(const key of apparatusKeys){
  const before=s.coins
  assert(purchaseApparatus(key))
  assert(!purchaseApparatus(key))
  assert.equal(s.coins,before-station(key).price)
  assert(apparatusPicture(key).includes('<svg'))
 }
 assert(!s.coins&&!purchaseApparatus('__proto__'))
 let now=1800
 const paint=()=>{
  a.render(now+=58)
  assert(position.array.every(Number.isFinite)&&normal.array.every(Number.isFinite))
 }
 const step=(ticks=1,draw=false)=>{
  for(let j=0;j<ticks;j++){
   simulate(true)
   assert(Number.isFinite(trunk.upper.z))
   if(draw&&j%12===11)paint()
  }
 }
 const effects=[]
 m.onImpact((type,contact)=>{
  const e=apparatusImpact(T,a.patient,m.current,type,contact)
  if(e){
   if(e.marks.length)markRevision++
   effects.push(e)
  }
 })
 function restore(){
  m.deploy('')
  s.marks=[];s.coma=false;s.health=s.mind=100;s.pain=0
  s.training=baseTraining()
  delete s.fatalReserve;delete s.radiant;delete s.collarMark;delete s.collarTint
  markRevision++
  resetCarrier()
  for(const id of ids)delete rig[id]
  rebuildRig(true);step(6);paint()
  effects.length=0
 }
 restore()
 s.clinic={rapid:true,shock:true,recycler:true}
 let layouts=0
 // A populated room can be a much tighter fit than the default ward.
 for(const bed of [true,false]){
  s.roomHidden={bed:!bed}
  ward.syncEquipment()
  for(const active of locationKeys){
   s.locations={owned:locationKeys,active,decor:{}}
   ward.location.sync()
   const initial=f.furniture.size
   for(const key of apparatusKeys){
    const old=m.current
    assert(m.deploy(key),active+' '+key)
    const d=m.current
    assert(!old||old.root.parent===null)
    assert(d.root.parent===ward.room&&!d.engaged)
    const hosts=[...f.furniture].filter(o=>o.machine)
    assert(hosts.length>0&&hosts.every(h=>h.machine===d&&h.volumes.length))
    let vertices=0
    d.root.traverse(o=>{
     if(!o.isMesh)return
     assert(o.userData.apparatus||o.userData.nonPicking)
     const p=o.geometry.attributes.position
     assert(p.array.every(Number.isFinite))
     vertices+=p.count
    })
    assert(vertices>1000)
    assert.equal(s.apparatus.active,key)
    layouts++
   }
   m.deploy('')
   assert.equal(f.furniture.size,initial)
   assert(!f.parts.some(p=>p.machine),'stowed collision host')
  }
 }
 console.log('Equipment layouts',layouts)
 s.roomHidden={};s.locations.active='ward'
 ward.location.sync();ward.syncEquipment();restore()
 const cleanCount=f.parts.length
 globalThis.roomFrame={width:390,height:844,left:-90.5,top:-4,span:571,stretch:1.2,view(cam){return cam}}
 const at=(x,y,z)=>{
  const p=m.current.root.localToWorld(new V(x,y,z)).project(C.camera)
  return [313.5*(1+p.x),313.5*(1-p.y)]
 }
 const local=(n,id)=>m.current.root.worldToLocal(new V(n.x,-n.y,nodeHeight(id,n)))
 const restrained=id=>{
  const c=rig[id].main
  const d=m.current,h=d.targets[id]
  const q=new V(side(id)*h.x,h.y-d.row,h.z-d.depth).applyQuaternion(d.rotation).add(d.center)
  const off=local(c.nodes[2],id).sub(q)
  if(d.key==='guillotine'){
   assert(Math.hypot(off.x,off.z)<2.55&&Math.abs(off.y)<5.4,'outside slot '+off.toArray())
  }else assert(off.length()<1.85,'cuff slip '+d.key+' '+id+' '+off.length())
  for(const e of c.edges)assert(Math.abs(local(e.a,id).distanceTo(local(e.b,id))-e.len)<.01)
 }
 function open(key){
  assert(m.deploy(key))
  m.focus(C)
  const d=m.current
  assert(!m.loaded&&m.ready&&!m.moving&&!m.active)
  const v=d.entry.getCenter(new V())
  const [x,y]=at(v.x,v.y,v.z)
  const ray=new T.Raycaster()
  ray.setFromCamera({x:x/313.5-1,y:1-y/313.5},C.camera)
  const grasp={travel:26,c:spine,n:trunk.upper}
  assert(m.accepts(grasp,ray.ray))
  assert(!m.accepts(grasp,ray.ray,()=>true))
  assert(!m.accepts({...grasp,travel:1},ray.ray))
  assert(!m.accepts({...grasp,n:spine.head},ray.ray))
  assert(!m.accepts({travel:88,c:rig[1].main},ray.ray))
  const ref=C.state.distance
  C.state.distance+=47
  m.resize(C)
  assert.equal(C.state.distance,ref+47,'manual zoom lost')
  m.focus(C)
  return d
 }
 function seat(){
  assert(m.command('load')&&m.loaded)
  assert(!C.postures.start('stand',false,true))
  assert(!m.load())
  step(15);paint()
  const d=m.current
  for(const id of ids)if(d.cuffs[id])restrained(id)
  dragMode=true
  // Actual view rays, including foreground equipment, reach every
  // enabled part. Test picks from distributed vertices on each link.
  const seen=new Set(),picked=new Set()
  d.root.traverseVisible(o=>{
   const action=o.userData.apparatus
   if(!o.isMesh||!action||picked.has(action))return
   seen.add(action)
   const pos=o.geometry.attributes.position
   for(let j=0;j<pos.count;j+=Math.ceil(pos.count/24)){
    const p=new V().fromBufferAttribute(pos,j).applyMatrix4(o.matrixWorld).project(C.camera)
    if(Math.abs(p.x)>.67||p.y>1||p.y< -1.16)continue
    const hit=C.hit(313.5*(1+p.x),313.5*(1-p.y),true)
    if(hit?.machine===action){picked.add(action);break}
   }
  })
  assert.deepEqual(picked,seen,d.key+' inaccessible link')
  assert.equal(s.health,100)
  assert.equal(effects.length,0)
  console.log(d.key,'reachable links',picked.size)
 }
 function release(){
  assert(m.unload())
  if(m.loaded)assert(!m.command('primary'))
  step(70)
  assert(!m.loaded&&!m.current.fire)
  assert.equal(s.selected,8,'selected tool changed')
  const hits=effects.length
  step(20);paint()
  assert.equal(effects.length,hits)
  restore()
  assert.equal(f.parts.length,cleanCount)
 }
 const guillotine=open('guillotine')
 assert(!m.command('axle')&&stock.wristRadius<12)
 m.command('primary')
 assert(!m.command('primary'),'unlatched operation')
 step(29);m.command('primary');step(32)
 assert(!s.marks.length&&guillotine.blade>200,'empty mechanism affected player')
 m.reset();seat()
 for(const id of [1,2]){
  const v=local(rig[id].main.nodes[2],id)
  assert(Math.abs(v.x-side(id)*96)<2.55&&Math.abs(v.z-242)<2.55)
 }
 for(const id of [5,6]){
  const [hip,knee,ankle,toe]=rig[id].main.nodes.map(n=>local(n,id))
  assert(hip.z>120&&hip.z<195&&hip.y< -100,'inclined torso')
  const slope=Math.atan2(ankle.z-knee.z,knee.y-ankle.y)
  assert(knee.z>33&&knee.z<56&&Math.abs(slope)<.19&&toe.y<ankle.y&&ankle.y<knee.y,'kneeling')
 }
 m.command('gate');step(30)
 {
  assert(lookingThroughStock())
  const v=new V(),p=headPose()
  placeHeadPoint(v,p,0,0,1)
  v.sub(p).applyQuaternion(guillotine.root.quaternion.clone().invert())
  assert(v.y>.982&&Math.abs(v.z)<.13,'head not facing forward '+v.toArray())
  const samples=[]
  for(let j=0;j<140;j++){
   updateExpression(now+=46,46);samples.push(gaze.y)
  }
  assert(Math.min(...samples)<-.38&&Math.max(...samples)>-.16,'missing glances')
  assert(faceState.alarm>.53&&faceState.jaw>.08,'closed gate had no effect on expression')
  paint()
  const R=a.patient.sections.regionAt,P=g.attributes.position
  const frame=guillotine.root.matrix.clone().invert()
  let overlap=0
  for(const i of new Set(g.index.array.subarray(0,g.drawRange.count))){
   if(R[i]!==0&&R[i]!==1&&R[i]!==2)continue
   v.fromBufferAttribute(P,i).applyMatrix4(frame)
   const {x,y}=v,z=v.z-stock.height
   if(Math.abs(z)>48||Math.abs(x)>130||y<=stockBack(x,z)||y>=stockFace(x,z))continue
   if(Math.hypot(x,z)>stock.neckRadius&&Math.hypot(Math.abs(x)-stock.wrist,z)>stock.wristRadius)overlap++
  }
  assert(overlap<4,'head or wrists in closed stock '+overlap)
 }
 assert.equal(apparatusCommands(guillotine).extra[1],'落刃')
 m.begin('lever',310,310,C);m.move(310,337);step(2)
 assert(guillotine.lever>0&&!guillotine.bladeV)
 m.end(true);step(3)
 assert(!guillotine.lever&&!guillotine.blade&&!effects.length)
 m.begin('lever',310,310,C);m.move(310,337);m.move(310,309);m.end()
 assert(!guillotine.bladeV)
 const chartKeys=['rest','uv','repair','fillWeight','bindPoint','section','hitPage']
 for(const key of chartKeys)g.attributes[key].clearUpdateRanges()
 const beforeStrike=a.patient.surfaceIndex.version
 m.begin('lever',310,310,C);m.move(310,337);m.end();step(30)
 assert(neckJoint.mark&&isDown())
 assert(!lookingThroughStock())
 assert.equal(effects.filter(e=>e.type==='blade').length,1,'rebuilt topology twice during one pass')
 const swept=effects.flatMap(e=>e.marks)
 assert.deepEqual(swept.map(q=>q.id),[2,0,1])
 for(const id of [1,2]){
  assert(!guillotine.cuffs[id]&&rig[id].detached?.free)
  assert.equal(rig[id].main.end,joints[id][2])
  assert.equal(rig[id].detached.start,joints[id][2])
 }
 step(42);paint()
 assert.equal(a.patient.surfaceIndex.partitionOf,beforeStrike)
 const added=a.patient.sections.stats.used
 for(const key of chartKeys){
  const b=g.attributes[key],start=(b.count-sectionSlots)*b.itemSize
  assert(added>0&&b.updateRanges.some(r=>r.start===start&&r.count===added*b.itemSize),'missing split upload '+key)
 }
 for(const id of [1,2])assert(local(rig[id].detached.nodes[0],id).z<stock.height-30)
 assert.equal(s.marks.length,3)
 assert(!m.command('gate'))
 m.command('primary');step(31)
 assert.equal(guillotine.blade,0)
 m.command('primary');step(33)
 assert.equal(s.marks.length,3,'duplicate cut on second stroke')
 release()

 // Raising a single wrist clear of the open stock must not cause a
 // remote recapture or a phantom hit as either board passes its height.
 const second=open('guillotine')
 assert(m.load());step(40)
 {
  const c=rig[1].main,n=c.nodes[2],v=new V(14,-104,0).applyQuaternion(second.root.quaternion)
  grab={c,n,edge:c.edges[1],k:1,x:n.x,y:n.y,startX:n.x,startY:n.y,spatial:true,
   zero:n.lift,height:n.lift+60,roll:0,raise:0}
  step(18);assert(!second.targets[1].inStock)
  grab.x+=v.x;grab.y+=v.y;step(25)
  m.command('gate');step(33);m.command('primary');step(33)
  assert.deepEqual(s.marks.map(q=>q.id),[2,0])
  assert(!rig[1].detached&&local(n,1).y< -70)
  grab=null
 }
 release()

 const gallows=open('gallows');seat()
 m.command('primary')
 {
  const travel=Object.fromEntries(ids.map(id=>[id,{heights:[],bend:[],drive:[]}]))
  const span=a=>Math.max(...a)-Math.min(...a)
  for(let tick=0;tick<112;tick++){
   step()
   if(tick<54)continue
   for(const id of ids){
    const c=rig[id].main,track=travel[id]
    track.heights.push(nodeHeight(id,c.nodes[2]))
    track.bend.push(c.edges[2].digits[id<3?1:0][1].bend)
    track.drive.push(gallows.gripDrive[id])
    if(id<3&&gallows.gripDrive[id]>.15){
     // The flexor side of the metacarpals must face the centre of the
     // loop. Both a rolled-over hand and a missed reach can curl fingers.
     const point=p=>new V(p.x,p.y,nodeHeight(id,p))
     const e=c.edges[2],axis=point(e.b).sub(point(e.a)).normalize()
     const lateral=new V(axis.y,-axis.x,0).normalize(),roll=e.roll+e.mount
     const palm=new V().crossVectors(lateral,axis).multiplyScalar(-Math.cos(roll))
      .addScaledVector(lateral,Math.sin(roll))
     const inward=bodyPoint(new V(),trunk.upper,spine.neck.x,spine.neck.y-5,c7Z)
      .sub(point(e.a).lerp(point(e.b),.75)).normalize()
     assert(palm.dot(inward)>.2,'outward palm '+id+' at tick '+tick)
    }
   }
  }
  for(const id of ids){
   const track=travel[id]
   assert(Math.max(...track.drive)>.18&&span(track.bend)>.087,'missing digit response '+id)
   if(id>4)assert(span(track.heights)>22,'stationary ankle '+id)
  }
 }
 paint()
 assert(gallows.tension&&gallows.drop>101&&gallows.drop<110)
 assert(effects.filter(e=>e.type==='tension').length===2)
 assert(gallows.effort>0&&gallows.distress>.8&&s.collarMark>.1)
 assert(!('collarTint' in s))
 for(const id of [1,2]){
  const c=rig[id].main
  const inShoulders=n=>undoBody(new V(),trunk.upper,n.x,n.y,nodeHeight(id,n),128)
  const hand=inShoulders(c.nodes[2]).lerp(inShoulders(c.nodes[3]),.84)
  assert(hand.distanceTo(new V(314+14*side(id),102,16))<24,'hand missed collar '+id)
 }
 assert(gallows.collar.contact.hits>=20&&gallows.collar.contact.count>0)
 assert(a.patient.face.uniforms.eyeRotation.value.elements[5]<-.32)
 const cinch=a.patient.mesh.geometry.getAttribute('cinch')
 assert(cinch.array.some(v=>v>0))
 const bind=g.attributes.bindPoint
 for(let i=0;i<cinch.count;i++)if(cinch.getY(i)&&a.patient.sections.regionAt[i]===0)
  assert(bind.getZ(i)<16,'chin in collar')
 const before=gallows.swing
 assert(m.command('swing'));step(9)
 assert(Math.abs(gallows.swing-before)>.005)
 {
  const d=trunk.upper,base=d.z
  grab={c:spine,n:d,spatial:true,x:d.x,y:d.y,height:base+66,zero:base,startX:d.x,startY:d.y,roll:0}
  step(21)
  const hp=s.health
  step(51);paint()
  assert(d.z>base+45&&gallows.slack>45&&!gallows.tension&&gallows.load<.01&&m.loaded)
  assert(gallows.gripDrive.every(v=>v===0),'reach persisted under no load')
  updateExpression(now+=120,120)
  assert(!cinch.array.some(v=>v>0))
  assert.equal(s.health,hp,'slack rope caused damage')
  grab=null;step(47);paint()
  assert(gallows.tension&&gallows.slack<.1&&s.health<hp)
 }
 m.command('primary');step(65);paint()
 assert(!gallows.tension&&gallows.drop<2&&!gallows.gate)
 s.health=12
 m.command('primary');step(78);paint()
 assert(gallows.rigid>.5&&!gallows.effort&&!isDown())
 // Physics can drop the motor contribution before the next presentation.
 // The last rendered angles, lids and jaw must still be the starting pose.
 const expression=()=>{
  const f=a.patient.face
  return [f.uniforms.eyeRotation.value.elements[5],...f.eyes,f.open,f.jaw,f.tension]
 }
 const strained=expression()
 assert(strained[0]<-.32&&strained[3]>.3)
 step(70);updateExpression(now+58,58);paint()
 assert(isDown()&&!gallows.effort&&!gallows.distress&&!gallows.rigid)
 expression().forEach((v,i)=>assert(Math.abs(v-strained[i])<1e-6,'lost expression '+i))
 assert(gallows.suspendedGaze)
 updateExpression(now+130,130);paint()
 assert(expression()[0]<-.32)
 const last=effects.length;step(45);assert.equal(effects.length,last)
 m.command('primary');step(65)
 updateExpression(now+=1600,1600);paint()
 assert(m.loaded&&!gallows.tension&&expression()[0]<-.46)
 assert(expression().slice(1,3).every(lid=>lid<.18)&&!a.patient.face.tension)
 assert(!('collarTint' in s))
 coolApparatus(0);assert(!s.collarTint&&!s.collarMark)
 assert(m.unload()&&!gallows.suspendedGaze)
 updateExpression(now+=17,17);paint()
 assert(expression()[0]<-.44,'gaze snapped on release')
 step(25);updateExpression(now+=1500,1500);paint()
 assert(Math.abs(expression()[0])<.12&&expression()[1]>.45)
 restore()
 updateExpression(now,0)
 assert(!cinch.array.some(v=>v>0),'residual compression')
 function idleSleep(){
  for(let j=0;j<360&&!restIsland.asleep;j++)step()
  assert(restIsland.asleep,m.current.key+' never slept: '+sleepBlocker(true))
 }

 const wheel=open('wheel')
 function throwAt(x,z,cancel=false){
  m.begin('throw',...at(x,-30,wheel.center.z+z),C);m.end(cancel)
  if(cancel){assert(!wheel.flight);return}
  assert(wheel.flight)
  step(14);paint()
  assert(!wheel.flight)
 }
 m.command('aim');throwAt(0,0,true);throwAt(0,0)
 assert.equal(wheel.darts.length,1)
 assert(!effects.length)
 m.command('clear');assert(!wheel.darts.length)
 seat();idleSleep()
 // Inspect only the referenced skin. The scan also contains unused
 // vertices in the bind pose, including alternate sleeve seams.
 function checkWristFit(){
  paint();a.scene.updateMatrixWorld(true)
  const active=new Set(g.index.array.subarray(0,g.drawRange.count))
  const R=a.patient.sections.regionAt,v=new V()
  let checked=0
  wheel.root.traverseVisible(o=>{
   const id=Number(o.userData.apparatus?.slice(4))
   if(o.material?.name!=='leather'||![1,2].includes(id)||o.userData.apparatus!=='band'+id)return
   const P=o.geometry.attributes.position,iv=o.matrixWorld.clone().invert().multiply(a.patient.mesh.matrixWorld)
   const radius=i=>Math.hypot(P.getX(i),P.getZ(i))
   let count=0,excess=0
   for(const j of active){
    if(R[j]!==id||Math.abs(bind.getY(j)-joints[id][2])>26)continue
    v.fromBufferAttribute(position,j).applyMatrix4(iv)
    if(Math.abs(v.y)>6.4)continue
    const azimuth=(1+Math.atan2(v.z,v.x)/(2*Math.PI))*25
    const x=Math.floor(azimuth)%25,frac=azimuth%1
    const ring=i=>lerp(radius(25*i+x),radius(25*i+(x+1)%25),frac)
    let k=0
    while(k<7&&P.getY(25*(k+1))<v.y)k++
    const t=(v.y-P.getY(25*k))/(P.getY(25*(k+1))-P.getY(25*k))
    excess=Math.max(excess,Math.hypot(v.x,v.z)-lerp(ring(k),ring(k+1),t))
    count++
   }
   assert(count>75&&excess<.12,'wrist '+id+' under strap: '+count+' samples, protrusion '+excess)
   checked++
  })
  assert.equal(checked,2)
 }
 checkWristFit()
 {
  const fitted=[]
  wheel.root.traverseVisible(o=>{
   if(o.material?.name!=='leather'||!o.userData.apparatus?.startsWith('band'))return
   const P=o.geometry.attributes.position,radii=[]
   for(let i=0;i<P.count;i++)if(Math.abs(P.getY(i))<.01)radii.push(Math.hypot(P.getX(i),P.getZ(i)))
   assert(radii.length>=20&&Math.max(...radii)-Math.min(...radii)>.4,'rigid circular cuff')
   assert(radii.reduce((a,b)=>a+b)/radii.length<11.3,'loose cuff')
   fitted.push(o)
  })
  assert.equal(fitted.length,4)
 }
 const center=at(0,0,365)
 m.begin('rotor',center[0]+114,center[1],C)
 m.move(center[0]+102,center[1]+45);m.end();step()
 assert(!restIsland.asleep&&wheel.speed>0)
 const angle=wheel.angle
 step(10)
 assert.notEqual(angle,wheel.angle)
 for(const id of ids)restrained(id)
 assert(m.command('band1')&&!wheel.cuffs[1])
 step(4)
 assert(m.command('band1'));step(3);restrained(1)
 m.command('brake');step(32);assert.equal(wheel.speed,0)
 m.command('reverse');step();assert(wheel.speed<0)
 // Two touch packets per solve, then a direction reversal. The reel
 // must advance in fixed time instead of integrating each DOM event.
 const packet=angle=>[center[0]+85*Math.cos(angle),center[1]+85*Math.sin(angle)]
 for(const speed of [.18,-.29]){
  m.begin('rotor',...packet(0),C)
  for(let tick=0;tick<47;tick++){
   const before=wheel.angle
   m.move(...packet(speed*(tick*2+1)));m.move(...packet(speed*(tick*2+2)))
   assert.equal(wheel.angle,before)
   step()
   assert(Math.abs(wrap(wheel.angle-before))<=.079)
   for(const id of ids)restrained(id)
   if(tick%14===0)checkWristFit()
  }
  m.end();step(17)
 }
 m.reset();assert(m.load());step(8);paint()
 m.command('aim')
 const arm=rig[1].main.nodes
 const aim=local(arm[1],1).lerp(local(arm[2],1),.45)
 m.begin('throw',...at(aim.x,aim.y,aim.z),C);m.end()
 step(15);paint()
 assert.equal(effects[0]?.type,'dart')
 const dart=wheel.darts[0],start=dart.at.clone()
 assert.equal(dart.anchor[8],1)
 m.command('band1');step(20);paint()
 assert(dart.at.distanceTo(start)>2,'hit floats after unbuckling a wrist')
 const live=a.patient.surfaceIndex.anchor(dart,new V())
 const plotted=wheel.root.localToWorld(dart.at.clone().applyAxisAngle(new V(0,1,0),wheel.angle).add(wheel.center))
 assert(live.distanceTo(plotted)<.02,'dart lost surface')
 m.command('clear')
 assert(m.command('reset')&&m.load());step(40);paint()
 m.command('aim');throwAt(0,87)
 assert(wheel.darts[0].anchor)
 const slit=effects.at(-1).marks[0],count=s.marks.length
 assert(slit.spatial&&slit.trace.length>=3&&strokeArc(slit).at(-1)>2)
 assert(slit.trace.every(p=>p.length===4&&p.every(Number.isFinite)))
 assert(Math.max(...slit.trace.map(p=>p[3]))>Math.max(slit.trace[0][3],slit.trace.at(-1)[3]))
 throwAt(210,70)
 assert(!wheel.darts[1].anchor)
 function pull(i,cancel,travel){
  let knife
  wheel.root.traverse(o=>{if(o.isInstancedMesh)knife=o})
  const matrix=new T.Matrix4()
  knife.getMatrixAt(i,matrix)
  const tip=new V(0,0,46).applyMatrix4(matrix).applyMatrix4(knife.matrixWorld).project(C.camera)
  const x=313.5*(1+tip.x),y=313.5*(1-tip.y),picked=C.hit(x,y,true)
  assert.equal(picked?.machine,'dart'+i)
  m.begin(picked.machine,x,y,C);m.move(x+travel,y+1);m.end(cancel)
 }
 pull(0,true,64);pull(1,false,3)
 assert.equal(wheel.darts.length,2,'cancel or tap removed a knife')
 const remaining=wheel.darts[1]
 pull(0,false,50)
 assert.deepEqual(wheel.darts,[remaining])
 assert(s.marks.includes(slit)&&s.marks.length===count)
 m.command('aim');pull(0,false,33)
 assert(!wheel.darts.length)
 m.command('aim');throwAt(0,87)
 m.command('primary')
 for(let k=1;k<wheelCapacity;k++)throwAt(k%2?226:-230,30)
 assert.equal(wheel.darts.length,wheelCapacity)
 m.begin('throw',...at(0,-30,345),C);m.end()
 assert(!wheel.flight)
 m.command('clear')
 assert(!wheel.darts.length)
 // Split two loaded chains, then split the loose forearm a second time.
 // Only the material site in each cuff is constrained.
 function splitAt(id,y){
  const q=nextCut(id,y,segmentAt(id,y))
  assert(q)
  s.marks.push({...q,cut:true,id,p:id,i:7,time:Date.now(),seed:.13})
  markRevision++;rebuildRig()
 }
 function fragment(id){
  const c=m.link(id),h=wheel.targets[id]
  assert(m.loaded&&wheel.cuffs[id]&&c.free&&h.chain===c)
  const n=c.nodes.find(p=>p.by===joints[id][2])
  assert(new V(n.x,n.y,nodeHeight(id,n)).distanceTo(h.at)<1.55)
 }
 splitAt(1,208);splitAt(5,352)
 for(const n of [1,10,20]){step(n);paint();fragment(1);fragment(5)}
 splitAt(1,242);step(20);paint();fragment(1)
 assert.equal(m.link(1),rig[1].parts[2])
 assert(m.command('band1'));step(35)
 assert(!wheel.cuffs[1]&&!m.command('band1'),'distant recapture')
 fragment(5)
 release()

 // A board behind the back only contacts in the normal direction.
 // Once every cuff is loose the occupant must fall under gravity.
 open('wheel');assert(m.load());step(35)
 const mountedZ=trunk.upper.z
 for(const id of ids)assert(m.command('band'+id))
 step(28)
 assert(m.loaded&&trunk.upper.z<mountedZ-42,'unsupported occupant still held in pose')
 release()


 const spit=open('spit');seat()
 assert(!spit.axial&&spit.buckled&&!m.command('axle'))
 m.begin('crank',340,300,C);m.move(340,319);step(4);m.end()
 assert(spit.angle>.2)
 m.command('brake');step(32)
 m.command('primary');step(12)
 assert(spit.drive&&spit.speed>0&&!spit.heat&&!effects.length)
 assert(m.command('belt')&&!spit.buckled)
 assert(m.command('belt')&&spit.buckled)
 m.command('brake');step(32)
 m.command('heat')
 step(210,true)
 assert.equal(effects.filter(e=>e.type==='heat').length,1)
 assert.equal(s.health,95)
 assert(s.radiant[6]<.04&&s.radiant[6]>.01)
 assert.equal(s.heatedOutfit,s.outfit)
 function contrast(){
  const a=s.radiant
  assert(a.length===36&&a.every(Number.isFinite)&&!s.marks.length)
  return Array.from({length:12},(_,i)=>{
   const k=i*3
   assert(a[k]>0)
   return Math.hypot(a[k+1],a[k+2])/a[k]
  })
 }
 assert(Math.max(...contrast())>.4)
 delete s.radiant
 m.command('primary');step(257,true)
 assert(Math.max(...contrast())<.14,'one turn did not even out heat')
 m.command('heat')
 const score=s.power,dose=s.radiant.slice()
 step(82);assert(!spit.heat&&!spit.fire&&score===s.power)
 assert.deepEqual(s.radiant,dose)
 for(const id of [0,3,...ids])coolApparatus(id)
 assert(!s.radiant&&!s.heatedOutfit)
 s.radiant=[NaN];readApparatusHeat();assert(!s.radiant)
 assert(m.command('heat'))
 {
  // The heater integrates fixed-time intensity. Run it independently
  // of the renderer and compare equal vitality budgets at two levels.
  let duration=0
  for(const power of [100,25]){
   assert(m.command('flame',power))
   spit.heat=spit.ticks=0
   s.health=s.mind=100;s.pain=0;s.coma=false;delete s.radiant
   let n=0
   while(!isDown()&&n<8300){m.advance();n++}
   assert.equal(s.health,0)
   assert(s.radiant.every((v,i)=>i%3||v>.29&&v<.35),'heat must follow vitality spent')
   if(duration)assert(n>3.5*duration&&n<4.25*duration)
   duration=n
  }
  m.command('flame',75)
 }
 release()

 const driven=open('spit')
 assert(m.command('axle')&&driven.axial);seat()
 assert(!driven.buckled&&!m.command('belt')&&!m.command('straps'))
 const axle=driven.root.getObjectByName('axle')
 assert(axle.visible&&axle.getObjectByName('shaftTip').parent.visible)
 for(const id of ids)assert(m.command('band'+id)&&!driven.cuffs[id])
 m.command('primary')
 for(let i=0;i<12;i++){
  step(23);paint()
  const inverse=driven.root.quaternion.clone().multiply(driven.rotation).invert()
  const upright=bodyVector(new V(),trunk.upper,1,0,0,false,196).applyQuaternion(inverse)
  assert(upright.x>.949,'shaft lost the body with open cuffs '+upright.toArray())
  const face=a.patient.face,band={},lip=new V()
  assert(face.open>=.85&&axleInPlace())
  lipSection(band,.57,face.open,face.tension,face.lip,face.bite,face.bias,face.blank,face.lipPin)
  assert(face.margin(lip,.57,.5*(band.upper+band.lower)))
  lip.applyMatrix4(a.patient.skull.matrixWorld)
  assert(axle.getObjectByName('shaftTip').getWorldPosition(new V()).distanceTo(lip)<.12,'slipping shaft')
 }
 assert(m.unload()&&!axleInPlace()&&!axle.getObjectByName('shaftTip').parent.visible)
 assert(m.command('straps')&&!axle.visible&&m.load()&&driven.buckled)
 release()

 const maiden=open('maiden');seat();idleSleep()
 assert.equal(maiden.contacts.length,100)
 assert.equal(maiden.contacts.filter(p=>p.hood).length,16)
 assert.equal(new Set(maiden.contacts.map(p=>p.z)).size,38)
 m.begin('doorL',200,350,C);m.move(242,349);m.end()
 assert(maiden.gate>.35&&maiden.gate<.5&&maiden.waiting)
 const held=maiden.gate
 step(15);assert.equal(maiden.gate,held)
 m.command('primary');step(12)
 assert(m.command('pause'));const positionBefore=maiden.gate
 step(15);assert.equal(maiden.gate,positionBefore)
 m.command('pause');step(30,true);paint()
 const contacts=effects.flatMap(e=>e.marks)
 assert(effects.every(q=>q.type==='door'))
 assert(contacts.length>1&&contacts.every(q=>q.spatial&&q.trace[0].every(Number.isFinite)))
 assert.equal(maiden.contacts.filter(q=>q.touched).length,contacts.length)
 assert(maiden.contacts.some(p=>p.hood&&p.touched)&&contacts.some(c=>c.region===0),'hood missed head')
 assert(maiden.gate===1&&maiden.doorCost>0&&maiden.doorCost<=48)
 const strikes=effects.length
 step(32);paint();assert.equal(effects.length,strikes)
 m.command('primary');step(42);paint()
 assert(!maiden.contacts.some(p=>p.touched)&&!maiden.doorCost)
 release()
 // Only ownership and placement are persisted. A reload cannot restart
 // a fire, reapply restraints or duplicate a pending effect.
 open('spit');seat();m.command('primary');m.command('heat');step(4)
 const prior=JSON.stringify(s.apparatus)
 assert.deepEqual(Object.keys(s.apparatus).sort(),['active','owned'])
 m.restore()
 assert(!m.active&&!m.loaded&&m.current.key==='spit')
 assert.equal(prior,JSON.stringify(s.apparatus))
 m.load();resetCarrier()
 assert(!m.loaded&&!m.current.fire)
 m.deploy('')
 assert.equal(f.parts.length,cleanCount)
 // Feed actual pointer handlers, not a synthetic call to load().
 // Chart coordinates are in the original 627 square, and may lie
 // outside it on a landscape phone. Check the visible CSS pixels.
 globalThis.window={addEventListener(){}}
 document.addEventListener=()=>{}
 globalThis.reticle={style:{},firstElementChild:{},classList:{toggle(){}}}
 globalThis.actions={handles:{current:null},gripAt:()=>false,cancel(){},leave(){}}
 globalThis.point=e=>[e.clientX,e.clientY]
 Object.assign(target,{style:{},setPointerCapture(){}})
 s.faceFolded=true;dragMode=true
 C.install()
 const touch=(kind,[clientX,clientY])=>target['onpointer'+kind]({
  pointerId:1,clientX,clientY,type:'pointer'+kind,pointerType:'touch',button:0,isPrimary:true,preventDefault(){}
 })
 for(const [width,height,span,top] of [[390,850,571,-4],[844,390,260,22]]){
  const left=(width-span)*.5
  const x0=-left*627/span,x1=(width-left)*627/span,y0=-top*627/span,y1=(height-top)*627/span
  globalThis.roomFrame={width,height,span,left,top,stretch:1.2,x0,x1,y0,y1,
   contains(x,y){return x>=x0&&x<=x1&&y>=y0&&y<=y1},view(c){return c}}
  for(const key of apparatusKeys){
   restore()
   assert(m.deploy(key))
   const d=m.current
   m.focus(C,true);paint()
   const start=new V(314,-199,0).project(C.camera)
   const from=[(1+start.x)*313.5,(1-start.y)*313.5]
   const to=at(...d.entry.getCenter(new V()).toArray())
   for(const [u,v] of [from,to]){
    const x=u*span/627+left,y=v*span/627+top
    assert(x>58&&x<width-58)
    assert(width<height?y>161&&y<height-222:y>89&&y<height-113)
   }
   touch('down',from);assert.equal(grab?.n,trunk.upper)
   touch('move',to);assert.equal(grab.mount,d)
   touch('cancel',to);assert(!m.loaded&&!grab)
   touch('down',from);touch('move',to);touch('up',to)
   assert(m.loaded&&!grab)
   step(6);paint()
   m.focus(C);paint()
   const b=trunk.upper
   const project=(row,x=0)=>{
    const pos=bodyPoint(new V(),b,314+x,row,0)
    pos.y*=-1;pos.project(C.camera)
    return [313.5*(1+pos.x),313.5*(1-pos.y)]
   }
   // A loaded body is still under the ordinary one-finger gesture.
   const point=[205,215,180,231,244,152,185,265,197,252,124].flatMap(row=>[0,17,-17].map(x=>project(row,x))).find(p=>C.hit(...p,true)?.n===b)
   assert(point,'torso inaccessible '+key+' '+width)
   const [mx,my]=point
   touch('down',point);assert.equal(grab?.n,b)
   const before=new V(b.x,b.y,b.z)
   const end=[mx+29,my-20]
   touch('move',end);step(16)
   const travel=before.distanceTo(new V(b.x,b.y,b.z))
   assert(m.loaded&&travel>1&&travel<120,'load did not yield to grip '+key+' '+width+' '+travel)
   touch('up',end)
   assert(!grab&&m.loaded)
   step(12);paint()
   if(key==='wheel'){
    m.command('aim')
    const targetAt=at(0,-30,370)
    touch('down',targetAt);touch('up',targetAt)
    assert(d.flight)
   }
  }
  console.log('PASS pointer input and framing',width,height)
 }
 restore()
 // Ordinary health loss while still loaded must use the passive face.
 updateExpression(now,0)
 const control=open('gallows');seat();m.command('primary');step(71);paint()
 chargeHealth(s.health);step(2);updateExpression(now+=17,17);paint()
 updateExpression(now+=1600,1600);paint()
 assert(!control.suspendedGaze&&Math.abs(expression()[0])<.12)
 release()
 updateExpression(now,0)
 delete globalThis.roomFrame
 restore()
 s.apparatus={owned:[],active:''}
 s.coins=0
 require('./apparatus-panel.cjs')(m,s,rig,step)
 console.log('PASS apparatus, 5 purchases, '+layouts+' room layouts, controls, release, mesh contact and restore')
}
