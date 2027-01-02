// node tests/continuity.cjs --silicone [--mobile-view]
// Only contact data, skin anchors on the limbs and the new mould are
// examined. The renderer is stubbed by the continuity harness.
{
 const V=THREE.Vector3,group=new THREE.Group(),patient=a.patient
 const points=makeTouchPoints(THREE,group,patient,a.loose,a.ward)
 const tool=makeSilicone(THREE,group,patient,points,a.loose)
 const cfg={...workDefaults[25]}
 if(process.argv.includes('--mobile-view'))simulation.webBudget=18
 const stamp=JSON.stringify([s.health,s.mind,s.marks,s.power])
 assert(benchTool(25)&&cfg.auto&&cfg.degree===0)
 Object.assign(s,{footwear:barePair(),outfit:'none',loose:{},motion:true,softness:100,tights:0})
 a.ward.syncEquipment();resetCarrier();rebuildRig(true)
 let time=1000
 function step(count=1){
  for(let j=0;j<count;j++){
   simulate()
   tool.prepare()
   a.render(time+=68)
   tool.follow(time)
  }
 }
 step(8)
 const q=new V(),delta=new V()
 function checkMesh(){
  const m=tool.mesh,g=m.geometry
  const {position,normal}=g.attributes
  assert(m.visible&&m.position.toArray().every(Number.isFinite))
  assert(Math.abs(1-m.quaternion.lengthSq())<1e-6)
  assert(position.array.every(Number.isFinite))
  assert(g.boundingSphere.radius>=15&&g.boundingSphere.radius<30)
  for(let i=0;i<normal.count;i++)assert(Math.abs(q.fromBufferAttribute(normal,i).lengthSq()-1)<1e-4)
  for(let i=0;i<g.index.count;i+=3){
   const k=g.index.array
   const a=q.fromBufferAttribute(position,k[i])
   const b=delta.fromBufferAttribute(position,k[i+1]).sub(a)
   const d=new V().fromBufferAttribute(position,k[i+2]).sub(a)
   assert(b.cross(d).lengthSq()>1e-10,'collapsed triangle '+i/3)
  }
 }
 const records=[]
 for(const key of Object.keys(siliconeSites)){
  const id=+key.slice(-1)||0
  const range=id?'stroke':'depth'
  Object.assign(cfg,{degree:0,auto:true,depth:25,stroke:50})
  assert(tool.attach(key,cfg),key+' '+tool.error)
  step(3)
  const c=tool.current,geometry=tool.mesh.geometry
  assert.equal(c.key,key)
  assert(c.limit>1&&c.travel>0&&c.travel<=c.limit)
  assert.equal(tool.locate({silicone:true}),key)
  if(c.anchor)assert.equal(tool.locate(points.asHit(c.anchor)),key)
  assert.equal(cfg.degree,0,'stationary pressure generated friction')
  tool.stroke(cfg[range]);tool.stroke(NaN)
  assert.equal(cfg.degree,0)
  tool.stroke(100)
  assert(cfg.degree>0&&cfg.degree<20,'first stroke '+key)
  const degree=cfg.degree
  for(let i=0;i<16;i++)tool.stroke(120)
  step(3)
  assert.equal(cfg.degree,degree,'holding at the limit generated friction')
  for(let i=0;i<40;i++)tool.stroke(i%2?100:0)
  assert.equal(cfg.degree,100)
  const stop=c.travel
  assert(stop>0&&stop<=c.limit&&stop<c.length-2*c.radius)
  if(!id){
   assert(stop<=(key==='vagina'?28:12))
   assert.equal(!!bodyTissue.inlet,key==='vagina')
  }
  records.push([key,+stop.toFixed(2)])
  cfg.auto=false
  for(let value of [100,67,35,0]){
   cfg.degree=value;tool.pose()
   const length=c.length
   assert(Math.abs(length-32-.14*value)<1e-6)
   tool.stroke(0);assert(c.travel===0)
   tool.stroke(50);step()
   assert.equal(cfg.degree,value,'manual value moved')
   checkMesh()
   assert.equal(tool.mesh.geometry,geometry)
   if(id){
    for(const at of [0,50,100]){
     tool.stroke(at)
     const box=new THREE.Box3().setFromObject(tool.mesh,true)
     assert(box.min.z>mattressZ-.7,key+' below support '+[value,at,box.min.z])
    }
   }
  }
  if(id&&id<3)assert(rig[id].main.edges.at(-1).toolGrip)
  if(key==='vagina'){
   tool.stroke(100)
   assert(bodyTissue.inlet>0&&bodyTissue.shaft>0&&bodyTissue.canalDepth>0)
   assert(bodyTissue.canalDepth<.92,'short mould ignored its flared base')
   const reach=bodyTissue.canalDepth
   tool.stroke(50)
   assert(Math.abs(bodyTissue.canalDepth-.5*reach)<.002)
  }
  tool.remove()
  assert(!tool.current&&!tool.mesh.visible&&!bodyTissue.inlet&&!bodyTissue.shaft&&!bodyTissue.canalDepth)
  for(const i of [1,2])assert(!rig[i].main.edges.at(-1).toolGrip)
  assert.equal(group.children.filter(o=>o.userData.silicone).length,1)
 }
 // No path length is transferred between unrelated contacts.
 Object.assign(cfg,{degree:36,auto:true,depth:85,stroke:15})
 for(const k of ['hand1','foot6','vagina','hand2','mouth','foot5']){
  assert(tool.attach(k,cfg))
  step(2)
  assert.equal(cfg.degree,36)
 }
 s.footwear[0].shoe='loafers';tool.follow()
 assert(!tool.current&&tool.error.includes('鞋'))
 s.footwear=barePair()
 assert(tool.attach('vagina',cfg))
 s.tights=1;tool.follow()
 assert(!tool.current&&tool.error.includes('连裤袜')&&!bodyTissue.inlet&&!bodyTissue.shaft)
 s.tights=0;s.outfit='sailor'
 assert(!tool.attach('vagina',cfg)&&tool.error.includes('下装'))
 // A palm turned into the mattress cannot hold the mould below it.
 const wrist=rig[1].main.edges.at(-1),roll=wrist.roll
 Object.assign(cfg,{degree:100,auto:false,stroke:50})
 assert(tool.attach('hand1',cfg))
 wrist.roll=0
 a.render(time+=150);tool.follow()
 assert(tool.current&&wrist.toolGrip&&tool.mesh.visible)
 assert(new THREE.Box3().setFromObject(tool.mesh,true).min.z>=mattressZ-.001)
 tool.remove()
 wrist.roll=roll
 s.outfit='none';s.motion=false
 step(2)
 for(const k of ['vagina','mouth','hand1','foot5']){
  assert(tool.attach(k,cfg),k+' without motion')
  step(3)
  assert(tool.current?.travel>0&&tool.mesh.visible)
  tool.remove()
 }
 assert.equal(tool.locate(null),'')
 assert.equal(tool.locate({item:{},p:5}),'')
 assert.equal(tool.locate({region:3,x:314,y:170,depthZ:8}),'')
 // Sleep can reuse the pose while a stationary contact is held.
 Object.assign(s,{physicsSleep:true,far:true,motion:true})
 Object.assign(cfg,{auto:true,degree:36,depth:44,stroke:50})
 simulation.idleBudget=true
 for(const k of Object.keys(siliconeSites)){
  assert(tool.attach(k,cfg))
  let quiet=0
  for(let i=0;i<60;i++){
   simulate(true)
   if(i%3===0){tool.prepare();a.render(time+=50);tool.follow()}
   if(i>=40&&restIsland.asleep)quiet++
  }
  assert(tool.current&&quiet>=8&&cfg.degree===36,k+' did not rest')
  tool.remove()
 }
 assert.equal(JSON.stringify([s.health,s.mind,s.marks,s.power]),stamp)
 console.log('OK six contact sites, travel limits, friction, manual settings, shape, release and layers',records)
}
