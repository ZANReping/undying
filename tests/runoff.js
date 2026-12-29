// node tests/continuity.cjs --runoff
{
 const T=THREE,V=T.Vector3
 const {model,patient,loose,ward,controls}=a
 s.motion=false;s.detail=true;s.footwear=barePair()
 for(let k=0;k<75;k++)simulate()
 a.render(1100);a.scene.updateMatrixWorld(true)
 const touch=makeTouchPoints(T,model,patient,loose,ward)
 const bath=makeSolutions(T,model,patient,loose,controls,touch),{flow}=bath
 let t=1100
 bath.update(t,false)
 const tick=(count=1)=>{while(count--)bath.update(t+=1000/60,false)}
 const mass=()=>flow.active.reduce((sum,d)=>sum+d.mass,0)
 function hit(x,y){
  const ray=new T.Raycaster(new V(x,-y,140),new V(0,0,-1)),hits=[]
  patient.mesh.raycast(ray,hits)
  assert(hits.length)
  return {...patient.mesh.userData.pick(hits[0]),world:hits[0].point}
 }
 const cpu=process.threadCpuUsage?.bind(process)??process.cpuUsage.bind(process)
 const clock=()=>{const c=cpu();return (c.user+c.system)*.001}
 const q=hit(296,453)
 const cfg={opacity:72,size:8,color:'#32b3ef',wash:false}
 assert(touch.contact(q).normal.x>.5)
 let thin
 for(const viscosity of [10,95]){
  cfg.viscosity=viscosity
  const op={q,ink:patient.ink.begin(17,cfg)}
  flow.clear()
  const start=clock()
  for(let j=0;j<102;j++){
   bath.pour(op,cfg,t,true);tick()
   op.last=q
   assert(flow.active.length<=48&&bath.drops.visible)
  }
  console.log(viscosity+'%',((clock()-start)/102).toFixed(3),'CPU ms/frame',
   flow.merged,'merges',flow.dripped,'drips',flow.landings,'impacts')
  const inContact=flow.active.reduce((total,d)=>total+(d.site?d.mass:0),0)/op.total
  if(viscosity===10)thin=inContact
  else assert(inContact>thin+.32,'viscosity should slow the slide')
  assert(flow.merged>0&&bath.tube.visible&&flow.sheet.charts)
  bath.end(true,op)
  assert(!patient.ink.end(true),'an ordinary pour must not create paint')
  assert(!op.ink.path.length&&!op.ink.dots&&!s.inks.length)
  assert(Math.abs(mass()-op.total)<.0001)
  tick()
  assert(bath.tube.geometry.drawRange.start>0,'tail in flight')
  tick(179)
  assert(!bath.tube.visible&&flow.dripped>0&&flow.landings>0)
  assert(Math.abs(mass()-op.total)<.0001,'lost volume on coalescence')
  assert(flow.active.some(d=>d.surface===1&&Math.abs(d.pos.z-footBed(d.pos.x,d.pos.y))<.2))
  assert(bath.drops.geometry.attributes.position.array.every(Number.isFinite))
  tick(1430)
  assert(!flow.active.length&&!bath.drops.visible)
 }
 // A horizontal test basin receives a known amount on the same chart.
 // Tilt its inlet after the pour and check for delayed outflow on replay.
 const vessel=touch.contact(q),inlet=new V(0,0,1),originalRead=touch.read
 const originalPassage=touch.passage
 touch.passage=()=>({key:'cup',label:'test',depth:9,r:3})
 touch.read=x=>{
  const ok=originalRead(x)
  if(ok&&x.data===vessel.data)x.normal.copy(inlet)
  return ok
 }
 const op={q,ink:patient.ink.begin(17,cfg)}
 bath.pour(op,cfg,t,true)
 const cup=bath.channels.get('cup')
 vessel.data=cup.row.data
 for(let j=0;j<30;j++)bath.pour(op,cfg,t+=50,true)
 bath.end(true,op);patient.ink.end(true);tick()
 assert.equal(cup.amount,1)
 assert(mass()>.26,'full inlet must overflow')
 inlet.set(1,0,0);tick(24)
 assert(cup.amount>.05&&cup.amount<.8&&cup.row.drained>0)
 const remaining=cup.amount
 bath.undo()
 assert(Math.abs(bath.channels.get('cup').amount-remaining)<.0001)
 touch.read=originalRead;touch.passage=originalPassage
 assert(patient.ink.undo(17));bath.undo()
 assert(!bath.channels.size)
 s.solvent=true
 touch.passage=()=>({key:'cup',label:'test',depth:9,r:3})
 const caustic={...cfg,acid:true},squirt={q,ink:patient.ink.begin(17,caustic)}
 bath.pour(squirt,caustic,t+=50,false)
 bath.end(true,squirt);patient.ink.end(true)
 bath.undo()
 const pool=bath.channels.get('cup')
 assert(pool.amount>0&&pool.potency===0,'saved liquid should be inert on reload')
 bath.clearSurface();bath.undo()
 assert.equal(bath.channels.get('cup').amount,0,'collected reservoir returned')
 assert(patient.ink.undo(17));bath.undo()
 s.solvent=false
 touch.passage=originalPassage
 // Distinct dyes and viscosities mix at a shared surface. Existing
 // liquid must not take on the settings of a later stroke elsewhere.
 const style={...cfg,color:'#ff0000',mu:.25}
 flow.emit(vessel,style,.04,null)
 flow.emit(vessel,{...style,color:'#0000ff',mu:.75},.04,null)
 tick()
 assert.equal(flow.active.length,1)
 const d=flow.active[0]
 assert(Math.abs(d.rgb.r-.5)<1e-5&&Math.abs(d.rgb.b-.5)<1e-5&&Math.abs(d.mu-.5)<1e-5)
 flow.clear()
 // Beyond the edge, the floor is the next receiving surface.
 flow.emit({pos:new V(86,505,12),normal:new V(0,0,1)},style,.04,null,true)
 tick(60)
 assert(flow.active[0].surface===2&&flow.active[0].pos.z===wardFloorZ)
 console.log('OK volume, viscosity, transport, coalescence, overflow, replay and floor')
}
