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
 readApparatus()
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
  if(e)effects.push(e)
 })
 function restore(){
  m.deploy('')
  s.marks=[];s.coma=false;s.health=s.mind=100;s.pain=0
  s.training=baseTraining()
  delete s.fatalReserve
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
  const gap=q.distanceTo(local(c.nodes[2],id))
  assert(gap<1.85,'cuff slip '+d.key+' '+id+' '+gap)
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
 m.command('primary')
 assert(!m.command('primary'),'unlatched operation')
 step(29);m.command('primary');step(32)
 assert(!s.marks.length&&guillotine.blade>200,'empty mechanism affected player')
 m.reset();seat()
 for(const id of [1,2]){
  const v=local(rig[id].main.nodes[2],id)
  assert(v.distanceTo(new V(side(id)*96,0,242))<.1)
 }
 m.command('gate');step(30)
 assert.equal(apparatusCommands(guillotine).extra[1],'落刃')
 m.begin('lever',310,310,C);m.move(310,337);step(2)
 assert(guillotine.lever>0&&!guillotine.bladeV)
 m.end(true);step(3)
 assert(!guillotine.lever&&!guillotine.blade&&!effects.length)
 m.begin('lever',310,310,C);m.move(310,337);m.move(310,309);m.end()
 assert(!guillotine.bladeV)
 m.begin('lever',310,310,C);m.move(310,337);m.end();step(30)
 assert(neckJoint.mark&&isDown()&&effects.length===1)
 assert(!m.command('gate'))
 m.command('primary');step(31)
 assert.equal(guillotine.blade,0)
 release()

 const gallows=open('gallows');seat()
 m.command('primary');step(112)
 assert(gallows.tension&&gallows.drop>101&&gallows.drop<110)
 assert(effects.some(e=>e.type==='tension'))
 const before=gallows.swing
 assert(m.command('swing'));step(9)
 assert(Math.abs(gallows.swing-before)>.005)
 m.command('primary');step(65)
 assert(!gallows.tension&&!gallows.drop&&!gallows.gate)
 release()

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
 seat();step(60)
 assert(restIsland.asleep,'static wheel never slept')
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
 m.command('band1');step(3);paint()
 m.command('clear');throwAt(0,87)
 assert(wheel.darts[0].anchor)
 m.command('primary')
 for(let k=1;k<wheelCapacity;k++)throwAt(k%2?226:-230,30)
 assert.equal(wheel.darts.length,wheelCapacity)
 m.begin('throw',...at(0,-30,345),C);m.end()
 assert(!wheel.flight)
 m.command('clear')
 assert(!wheel.darts.length)
 release()


 const spit=open('spit');seat()
 m.begin('crank',340,300,C);m.move(340,319);m.end()
 assert(spit.angle>.2)
 m.command('brake');step(32)
 m.command('primary');step(12)
 assert(spit.drive&&spit.speed>0&&!spit.heat&&!effects.length)
 m.command('heat')
 step(207,true)
 assert(effects.filter(e=>e.type==='heat').length>=2)
 const contacts=effects.flatMap(e=>e.marks)
 assert(contacts.every(e=>e.i===5&&e.trace[0].every(Number.isFinite)))
 assert(new Set(contacts.map(q=>q.p)).size>=2)
 m.command('heat')
 const score=s.power
 step(82);assert(!spit.heat&&!spit.fire&&score===s.power)
 assert(m.command('heat'))
 release()

 const maiden=open('maiden');seat();step(60)
 assert(restIsland.asleep,'still hands kept the cabinet awake')
 m.begin('doorL',200,350,C);m.move(242,349);m.end()
 assert(maiden.gate>.35&&maiden.gate<.5&&maiden.waiting)
 const held=maiden.gate
 step(15);assert.equal(maiden.gate,held)
 m.command('primary');step(12)
 assert(m.command('pause'));const positionBefore=maiden.gate
 step(15);assert.equal(maiden.gate,positionBefore)
 m.command('pause');step(30)
 const contact=effects.at(-1)
 assert.equal(contact?.type,'door')
 assert(contact.marks.length>1&&contact.marks.every(q=>q.spatial&&q.trace[0].every(Number.isFinite)))
 step(32);assert.equal(effects.length,1)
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
   if(key==='wheel'){
    m.command('aim')
    const targetAt=at(0,-30,370)
    touch('down',targetAt);touch('up',targetAt)
    assert(d.flight)
   }
  }
  console.log('PASS pointer input and framing',width,height)
 }
 delete globalThis.roomFrame
 restore()
 s.apparatus={owned:[],active:''}
 s.coins=0
 require('./apparatus-panel.cjs')(m,s,rig,step)
 console.log('PASS apparatus, 5 purchases, '+layouts+' room layouts, controls, release, mesh contact and restore')
}
