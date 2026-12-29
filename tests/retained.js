// node tests/continuity.cjs --retained
{
 const V=THREE.Vector3,props=a.ward.props,r=a.remnants,baseline=props.list.length
 const active=new Set(props.active),archive=new Map()
 wardArchive.ok=()=>true
 wardArchive.put=async(key,value)=>{archive.set(key,structuredClone(value))}
 wardArchive.get=async key=>structuredClone(archive.get(key))
 wardArchive.forget=async()=>{}
 Object.assign(s,{outfit:'gym',training:{retain:{active:1}},marks:[],loose:{},motion:true,pain:0,detail:true,footwear:barePair()})
 const tick=count=>{while(count--)simulate();a.render(1000)}
 const move=count=>{while(count--)props.tick()}
 const settle=art=>{
  props.release()
  let ticks=0
  while(ticks++<450&&!art.bodies.every(b=>b.sleep))props.tick()
  return ticks-1
 }
 const apply=marks=>{s.marks=marks;markRevision++;rebuildRig();tick(6)}
 const cut=(id,y)=>({p:id,id,i:7,cut:true,...cutSite(id,y)})
 const gap=art=>{
  let max=0
  for(const {parent:{p:a},child:{p:b},a:av,b:bv} of art.links){
   const x=av.clone().applyQuaternion(a.q).add(a.pos),y=bv.clone().applyQuaternion(b.q).add(b.pos)
   max=Math.max(max,x.distanceTo(y))
  }
  return max
 }
 const clean=()=>{
  r.clear()
  assert.equal(props.list.length,baseline,'invisible joint proxy left in room')
  assert(!props.list.some(p=>p.articulation))
  assert(!props.held)
 }
 const finite=p=>{
  for(const o of p.group.children){
   const attrs=o.geometry.attributes
   assert(attrs.position.array.every(Number.isFinite),o.name+' position')
   assert(attrs.normal.array.every(Number.isFinite),o.name+' normal')
  }
  for(const b of p.articulation.bodies){
   assert(Math.abs(b.q.length()-1)<.0001)
   assert(Number.isFinite(b.pos.length()+b.velocity.length()+b.spin.length()))
   assert(b.z0>wardFloorZ-.15,'floor penetration '+b.z0)
  }
 }
 tick(26)
 apply([cut(1,150),cut(5,324)])
 assert.equal(r.capture(),2)
 apply([])
 const [arm,leg]=r.items.values()
 const legacyRow=structuredClone(s.remnants[0])
 delete legacyRow.links;delete legacyRow.v;delete legacyRow.w
 const legacy=archive.get(legacyRow.id)
 delete legacy.bones
 for(const e of legacy.meshes)delete e.links
 for(const p of [arm,leg])assert.equal(p.articulation.bodies.length,3)
 move(85)
 for(const [j,p] of [arm,leg].entries()){
  const art=p.articulation,tip=art.bodies.at(-1)
  props.begin(p,tip.pos)
  assert.equal(props.held,tip)
  const goal=new V(j?912:-230,785,164)
  props.move(goal.x,goal.y,goal.z)
  props.turn(new V(0,1,0),1.4)
  move(146)
  assert(tip.pos.distanceTo(goal)<.55)
  assert(tip.pos.z-p.pos.z>(j?124:58),p.label+' did not hang from grip')
  assert(Math.abs(tip.q.dot(p.q))<.97,'rigid snapshot')
  assert(gap(art)<.43,p.label+' open joint '+gap(art))
  finite(p)
  const ticks=settle(art)
  finite(p)
  assert(art.bodies.every(b=>b.sleep),p.label+' failed to settle')
  assert(art.bodies.every(b=>b.z0<wardFloorZ+.8),p.label+' hover '+art.bodies.map(b=>b.z0-wardFloorZ))
  assert(gap(art)<.49,'resting gap '+gap(art))
  props.begin(p,tip.pos)
  assert(art.bodies.every(b=>!b.sleep))
  props.release()
  console.log('OK',p.label,'distal drag, gravity, floor, sleep and wake. Settled in',ticks,'ticks, maximum gap',gap(art).toFixed(3))
 }
 clean()
 // A complete separated torso must preserve both arms, both legs and
 // their skin seams. Hold its central segment above the empty room.
 s.footwear[0].sock='long';s.footwear[0].shoe='loafers'
 apply([{id:0,p:0,i:7,neck:true,y:neckLine,cut:true}])
 assert.equal(r.capture(),1)
 apply([])
 const body=r.items.values().next().value,art=body.articulation
 assert.equal(art.bodies.length,15)
 props.begin(body,body.pos);assert.equal(props.held,body)
 props.move(658,692,182);props.turn(new V(0,1,0),1.63)
 move(105)
 finite(body)
 assert(gap(art)<1.35,'held body gap '+gap(art))
 const tips=art.links.map(link=>link.child.p)
 assert(tips.some(b=>b.pos.z<body.pos.z-70))
 assert(tips.every(b=>b.volumes.length>0))
 assert(body.group.children.some(o=>!!o.geometry.attributes.course))
 const ticks=settle(art)
 finite(body)
 assert(art.bodies.filter(b=>b.z0<wardFloorZ+.8).length>=4,'too few contacts')
 assert(gap(art)<1.21,'body gap '+gap(art))
 assert(art.bodies.every(b=>b.sleep),'body did not go to sleep')
 clean()
 assert.equal([...props.active].filter(p=>!active.has(p)&&p.articulation).length,0)
 console.log('OK 15-link body, moving garment, retained shoe and sock, sleep and cleanup in',ticks,'ticks')
 s.remnants=[legacyRow]
 const old=makeRemnants(THREE,a.model,a.patient,a.loose,props)
 old.ready.then(()=>{
  assert(!old.warning,'legacy snapshot failed to load')
  const arm=old.items.get(legacyRow.id)
  assert.equal(arm.articulation.bodies.length,3)
  const hand=arm.articulation.bodies[2]
  props.begin(arm,hand.pos);props.move(705,284,134)
  move(117)
  assert(hand.pos.z>arm.pos.z+54)
  assert(gap(arm.articulation)<.32)
  props.release();old.clear()
  assert.equal(props.list.length,baseline)
  console.log('OK pre-R29 archived limb, migrated, posed and removed')
 })
}
