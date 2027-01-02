// node tests/continuity.cjs --silicone-live [--mobile-view]
// No scene capture. Exercise only the controller, its mould, the moving
// limb anchors, the chart and the public response channels.
{
 const T=THREE,group=new T.Group(),patient=a.patient
 const points=makeTouchPoints(T,group,patient,a.loose,a.ward)
 const tool=makeSilicone(T,group,patient,points,a.loose)
 const cfg={...workDefaults[25],natural:true,depth:71,stroke:57,degree:87,auto:false}
 const {actor,pump}=tool.cycle
 if(process.argv.includes('--mobile-view'))simulation.webBudget=18
 Object.assign(s,{outfit:'none',tights:0,footwear:barePair(),motion:true,loose:{},marks:[]})
 const stamp=()=>JSON.stringify([s.health,s.mind,s.pain,s.power,s.coins,s.inks,s.marks])
 const before=stamp()
 a.ward.syncEquipment();resetCarrier()
 let time=1000,tracked=0
 function step(n=1){
  for(let i=0;i<n;i++){
   simulate();tool.prepare();a.render(time+=71);tool.follow(time)
  }
 }
 function apply(marks){
  s.marks=marks;markRevision++;rebuildRig();step(3)
 }
 function wait(n){
  for(let i=0;i<n;i++)tool.advanceWall(time+=125)
 }
 function valid(key,detached){
  const c=tool.current
  assert(c?.key===key&&c.detached===detached&&c.limit>0,key+' contact')
  assert(c.travel>0&&c.travel<=c.limit&&tool.mesh.visible,key+' travel')
  assert.equal(group.children.filter(o=>o.userData.silicone).length,1)
  const p=tool.mesh.geometry.attributes.position
  assert(p.array.every(Number.isFinite))
  if(c.id)assert.equal(c.anchor.chain,rig[c.id].parts.at(-1))
 }
 apply([])
 assert(!tool.trigger(actor)&&!tool.trigger(pump))
 for(const k of Object.keys(siliconeSites)){
  const id=Number(k.at(-1))||0
  const cutA=id?{p:id,id,i:7,cut:true,...cutSite(id,joints[id][2])}:
   k==='vagina'?{p:4,i:7,cut:true,...trunkSite({region:3,y:186})}:
    {p:0,id:0,i:7,cut:true,...sawSite({p:0,region:0,y:100,x:314})}
  cfg.stroke=cfg.depth=54
  assert(tool.attach(k,cfg));step(3);valid(k,false)
  const initial=tool.current,m=tool.mesh
  cfg.natural=!cfg.natural;tool.resize()
  assert(!m.visible&&!m.parent&&tool.mesh!==m&&tool.current===initial)
  assert(!actor.value&&!pump.value)
  assert(tool.trigger(actor))
  apply([cutA]);valid(k,true)
  assert(!tool.trigger(actor)&&actor.age===-1)
  assert(tool.current===initial)
  const travel=initial.travel
  tool.stroke(90);step(2);valid(k,true)
  assert(initial.travel>travel&&pump.value>0&&!actor.value)
  tool.remove();step(2)
  assert(tool.attach(k,cfg));step(2);valid(k,true)
  assert(tool.trigger(pump)&&!tool.trigger(actor))
  if(id){
   const chain=rig[id].parts.at(-1),origin=tool.mesh.position.clone()
   for(const n of chain.nodes){n.x+=70*side(id);n.px=n.x;n.lift+=48;n.prevLift=n.lift;n.liftV=0}
   restIsland.epoch++;a.render(time+=120);tool.follow(time);valid(k,true)
   assert(origin.distanceTo(tool.mesh.position)>60,k+' lost detached anchor')
   tracked++
  }
  apply([]);valid(k,false)
  tool.remove();step(2)
  assert(!tool.cycle.active&&!actor.value&&!pump.value)
 }
 s.loose={uterus:{point:[456,285,31],rotation:[0,0,0,1]}}
 step(3);assert(tool.attach('vagina',cfg));step(3);valid('vagina',true)
 tool.stroke(100);step(2)
 assert(tool.section.loose&&tool.section.depth>.99&&!bodyTissue.inlet&&!tool.trigger(actor))
 assert(tool.trigger(pump))
 step(3);assert(tool.section.liquid>0)
 tool.remove();s.loose={};step(3);wait(120)
 assert(!tool.moving)

 // Actual travel charges each channel. Re-posing a parked tool, changing
 // appearance, and requested motion beyond the stop must not add energy.
 cfg.natural=true;cfg.stroke=cfg.depth=100;cfg.degree=94
 assert(tool.attach('vagina',cfg));step(4)
 for(let i=0;i<40;i++){tool.stroke(130);tool.pose()}
 assert.equal(actor.value+pump.value,0)
 for(let i=0;i<18&&(actor.age<0||pump.age<0);i++)tool.stroke(i%2?100:23)
 assert(actor.age===0&&pump.age===0&&!tool.trigger(actor)&&!tool.trigger(pump))
 let hits=0,jets=0,surge=0,contract=Infinity
 const radius=tool.current.radius
 for(let i=0;i<44;i++){
  const a0=actor.next,p0=pump.next
  tool.advanceWall(time+=70,true)
  if(actor.next>a0)hits++
  if(pump.next>p0)jets++
  contactResponse.step();contactResponse.express()
  surge=Math.max(surge,contactResponse.surge)
  contract=Math.min(contract,tool.current.radius)
  assert(actor.wave>=0&&pump.wave>=0&&actor.wave<=1&&pump.wave<=1)
 }
 assert(hits===5&&jets===5&&surge>.7&&contract<radius)
 assert(faceState.flinch>0&&faceState.stress>0)
 assert(actor.cool&&pump.cool&&tool.section.liquid>.25)
 assert(!tool.trigger(actor)&&!tool.trigger(pump))
 wait(14);step(2)
 assert(!tool.cycle.active&&Math.abs(tool.current.radius-radius)<.002)
 assert(!tool.fluid?.active.length)
 tool.stroke(0);step(2)
 assert(tool.fluid?.active.length>0,'withdrawal did not drain')
 tool.remove();wait(130)
 assert(!tool.moving&&!tool.fluid.drops.visible)
 s.motion=false
 assert(tool.attach('hand1',cfg));step(2)
 assert(!tool.trigger(actor)&&tool.trigger(pump))
 step(3)
 assert(!contactResponse.level&&!actor.value&&tool.fluid.active.length>0)
 for(const p of tool.fluid.active)assert(Number.isFinite(p.v.lengthSq()+p.pos.lengthSq())&&!p.acid)
 tool.stop(true)
 assert(!tool.cycle.active&&!tool.moving&&tool.current&&tool.mesh.visible)
 tool.remove();s.motion=true
 assert.equal(stamp(),before)
 console.log('Six retained contacts, %d moved anchors, loose section, %d responses, %d pulses, recoil and rest OK',tracked,hits,jets)
}
