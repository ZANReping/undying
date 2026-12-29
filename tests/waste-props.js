// node tests/continuity.cjs --waste-props
{
 const {ward,remnants,patient}=a,{props,fixtures,station}=ward
 const {loose}=patient.footwear,bin=station.position
 const touch=makeTouchPoints(THREE,a.model,patient,a.loose,ward)
 const probes=makeProbes(THREE,a.model,patient,props,a.controls,touch)
 const workshop={probes}
 const baseline=props.list.length,archive=new Map(),V=THREE.Vector3
 wardArchive.ok=()=>true
 wardArchive.put=async(k,v)=>{archive.set(k,structuredClone(v))}
 wardArchive.get=async k=>structuredClone(archive.get(k))
 wardArchive.forget=async keys=>{for(const k of keys)archive.delete(k)}
 Object.assign(s,{clinic:{recycler:true},outfit:'gym',training:{retain:{active:1}},
  detail:true,motion:true,marks:[],loose:{},pain:0,footwear:barePair()})
 let t=500,waste=a.waste
 const wait=(n=1)=>{while(n-->0)waste.tick(t+=200)}
 const step=n=>{while(n-->0)props.tick()}
 const sync=marks=>{s.marks=marks;markRevision++;rebuildRig();for(let j=0;j<6;j++)simulate();a.render(t+=30)}
 const absent=p=>{
  assert(!props.items.has(p.key)&&!props.active.has(p)&&!props.list.includes(p),p.key)
  assert(!fixtures.parts.includes(p)&&!p.group.parent,p.key)
  assert(!waste.pending.has('p-'+p.key)&&!s.dissolving?.['p-'+p.key])
 }
 const lift=(p,point=p.pos,x=bin.x,y=bin.y)=>{
  const grip=props.begin(p,point)
  props.move(point.x,point.y,182);step(58)
  props.move(x,y,182);step(96)
  wait()
  assert(!waste.pending.has('p-'+p.key))
  return grip
 }
 const drop=(p,x=bin.x,y=bin.y)=>{
  lift(p,p.pos,x,y)
  props.release()
  wait()
  assert(!waste.pending.has('p-'+p.key),'still above rim')
  step(165);wait(17)
  const r=waste.pending.get('p-'+p.key)
  assert(r,p.key+' failed to enter bin '+p.pos.toArray()+' z0 '+p.z0)
  assert(r.time>=3000&&r.time<=3600&&r.meshes.length)
  return r
 }
 station.sync();sync([])
 const prev=barePair()
 Object.assign(prev[0],{shoe:'loafers',sock:'black'})
 s.footwear=prev;sync([])
 s.footwear=barePair();loose.fromCloset(prev);sync([])
 let [shoe,sock]=Array.from(loose.live.values(),a=>a.p)
 const r=drop(shoe,bin.x-43)
 const first=r.meshes[0]
 dialog.open=true;wait(62);dialog.open=false
 assert(r.time<4000)
 lift(shoe,shoe.pos,743,700)
 assert.equal(first.mesh.material,first.m)
 props.release();step(104);wait(64)
 assert(props.items.has(shoe.key)&&s.floorWear.length===2&&!s.dissolving)
 drop(shoe,bin.x-43)
 drop(sock,bin.x+44)
 wait(15)
 assert(waste.pending.size===2&&s.dissolving)
 // Simulate a reload mid-immersion, with fresh physical props.
 const saved=JSON.parse(JSON.stringify({floorWear:s.floorWear,dissolving:s.dissolving}))
 waste.reset();Object.assign(s,saved);loose.sync()
 waste=makeDisposal(THREE,ward,patient,a.loose,remnants,workshop,a.field)
 ;[shoe,sock]=Array.from(loose.live.values(),a=>a.p)
 wait()
 assert(waste.pending.get('p-'+shoe.key).time>=9000)
 wait(31);absent(shoe);absent(sock)
 loose.sync();fixtures.restore()
 assert(!s.floorWear?.length&&!loose.live.size&&props.list.length===baseline)
 assert(!s.recycled?.length&&s.footwear[0].shoe==='none'&&s.footwear[0].sock==='none')
 console.log('OK released shoes and stockings, pause, retrieve, concurrent progress, reload and removal')
 const rodConfig={length:45,diameter:13,color:'#298078',depth:0,yaw:1,pitch:0}
 const checkSupport=(rod,h)=>{
  const at=new V().fromArray(rod.recorded.plane.at)
  assert(Math.abs(at.z-h)<.001,'support height '+at.z)
  at.y*=-1;at.project(a.controls.camera)
  assert(Math.hypot((at.x+1)*313.5-310,(1-at.y)*313.5-330)<.01,'moved from pointer')
 }
 a.controls.reset()
 checkSupport(probes.place(310,330,null,rodConfig),-28.6)
 station.locate('recycler',a.controls)
 const rod=probes.place(310,330,null,rodConfig)
 checkSupport(rod,bin.z-1.5)
 assert(rod?.fixed&&probes.selected===rod)
 wait(65)
 assert(!waste.pending.size&&rod.z0>=bin.z-2&&rod.z0<bin.z+1)
 drop(rod);wait(45);absent(rod)
 assert(!probes.ids.size&&!probes.selected&&!s.rods.length)
 probes.hydrate();assert(!probes.ids.size)
 const bottle=props.items.get('reservoir')
 assert(bottle.fluid)
 drop(bottle);wait(45);absent(bottle)
 fixtures.restore();absent(bottle)
 assert.deepEqual(s.recycled,['reservoir'])
 console.log('OK release and dispose rubber rod and IV bottle, no return on layout reset')
 const cut=(id,y)=>({p:id,id,i:7,cut:true,...cutSite(id,y)})
 sync([cut(1,150),cut(5,324)])
 assert.equal(remnants.capture(),2)
 sync([])
 const [arm,leg]=remnants.items.values()
 assert(arm.articulation&&leg.articulation)
 const bodies=[...arm.articulation.bodies],tip=bodies.at(-1)
 drop(arm)
 assert(lift(arm,tip.pos)===tip)
 assert(!waste.pending.has('p-'+arm.key))
 props.release();step(165);wait(62)
 for(const b of bodies)absent(b)
 assert(!archive.has(arm.key)&&archive.has(leg.key))
 assert(s.remnants.length===1&&s.remnants[0].id===leg.key)
 assert(remnants.items.size===1&&remnants.items.has(leg.key))
 remnants.clear();waste.reset();fixtures.restore()
 assert(props.items.has(bottle.key)&&props.list.length===baseline)
 console.log('OK retained articulated prop, distal pickup, all colliders and archive gone, same-batch sibling survives')
}
