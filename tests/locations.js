{
 const P=a.ward.props,F=a.ward.fixtures,M=a.ward.location
 const n=P.list.length,colliders=F.parts.length,sets=[...F.items]
 const t=new THREE.Vector3(),axis=new THREE.Vector3(1,0,0)
 const counts={cellar:3,bedroom:6,dining:16,forest:5}
 const steps=n=>{for(let j=0;j<n;j++)P.tick()}
 for(let j=0;j<10;j++)simulate()
 a.render(654)
 assert.equal(M.active,null)
 s.locations={active:'forest',owned:['foo','ward','bedroom','ward'],decor:{bedroom:{bad:[null],empty:false},forest:{fake:[1,2,3,4,5,6,7]}}}
 readLocations()
 assert.deepEqual(s.locations,{active:'ward',owned:['ward','bedroom'],decor:{ward:{},bedroom:{empty:false}}})
 assert(!enterLocation('dining'))
 s.locations={owned:[...locationKeys]};readLocations()
 let serial=0
 const enter=id=>{
  const old=M.active
  s.locations.active=id
  M.sync()
  const v=M.revision,now=M.active
  M.sync()
  assert.equal(M.revision,v)
  if(old){
   assert(!old.root.parent)
   assert(!old.bodies.some(p=>P.list.includes(p)))
   assert(!old.still.some(h=>F.furniture.has(h)||F.parts.includes(h)))
  }
  assert.deepEqual(sets,F.items)
  a.render(1100+serial++*76)
  assert.equal(P.list.length,n+(now?.bodies.length||0))
  assert.equal(F.furniture.size,now?.still.length||0)
  assert.equal(F.parts.length,colliders+(now?.bodies.length||0)+(now?.still.length||0))
  return now
 }
 const white=enter('whitebox')
 assert.equal(white.id,'whitebox')
 assert.equal(white.bodies.length,0)
 assert.equal(white.still.length,0)
 for(let i=0;i<3;i++){
  readWhiteLight(i)
  white.adjust()
  assert.equal(s.whiteLight.kelvin,whiteLooks[i][5])
 }
 s.whiteLight={power:-20,edge:245,kelvin:7201}
 readWhiteLight()
 assert.deepEqual(s.whiteLight,{power:0,fill:108,angle:-48,height:53,kelvin:7200,edge:180})
 enter('ward')
 console.log('OK white studio lighting, clamping, disposal and ward transition')
 for(const [id,count] of Object.entries(counts)){
  const scene=enter(id)
  assert.equal(scene.id,id)
  assert.equal(scene.bodies.length,count)
  assert(scene.still.length>0)
  assert.equal(scene.lamps.length,2)
  assert.equal(scene.walls.length,id==='forest'?0:4)
  for(const q of scene.still){
   assert(q&&q.volumes.length>0)
   assert([q.x0,q.y0,q.z0,q.x1,q.y1,q.z1].every(Number.isFinite))
  }
  for(const o of [scene.root,...scene.bodies.map(p=>p.group)])o.traverse(m=>{
   if(m.geometry)for(const a of Object.values(m.geometry.attributes))assert(a.array.every(Number.isFinite))
  })
  const list=scene.bodies
  // Shoot through the centre of every standalone glass and plate.
  // A subpixel hole in a lathe cap used to select the table below.
  for(const p of list){
   const c=a.controls
   c.reset(true)
   c.state.center.set(p.pos.x,-p.pos.y,0);c.state.distance=418;c.place()
   let found=false
   const exact=id==='dining'&&/glass|plate/.test(p.key)
   for(const r of (exact?[0]:[0,3,8,19,33]))for(let j=0;j<8&&!found;j++){
    const t=j*Math.PI/4
    found=c.hit(313.5+r*Math.cos(t),313.5+r*Math.sin(t),true)?.item===p
   }
   assert(found,p.key+' cannot be picked')
   P.wake(p)
  }
  steps(159)
  for(const p of list){
   assert(p.sleep&&p.pos.distanceTo(p.home)<5,p.key+' slipped off its stand')
   assert(p.z0>=wardFloorZ-1)
  }
  const p=list.find(p=>p.key==='dining-glassa1')||list[0]
  const before=p.pos.clone()
  P.begin(p,t.copy(p.pos));P.move(before.x,before.y,before.z+113)
  steps(34)
  assert(p.pos.z-before.z>49,p.key+' cannot be picked up')
  P.release()
  steps(180)
  assert(p.sleep&&p.z0>=wardFloorZ-2,p.key+' did not settle')
  // A detached glass has a foot and bowl of different radii. Drop it on
  // its side and verify that its real contact hulls support both ends.
  P.wake(p)
  p.pos.set(171,792,81);p.q.setFromAxisAngle(axis,1.45)
  P.sync(p);steps(340)
  const key=p.key.slice(id.length+1),archive=s.locations.decor[id]
  console.log(id,list.length,'objects',scene.still.length,'pieces',p.label,'fell to',p.pos.toArray().map(Math.round),'asleep',p.sleep)
  assert(p.pos.z< -95&&p.z0>=wardFloorZ-2&&p.sleep)
  assert(archive[key]?.every(Number.isFinite))
  if(id==='dining')assert(Math.abs(t.set(0,0,1).applyQuaternion(p.q).z)<.39)
  const pose=p.pos.clone(),rotation=p.q.clone()
  const gone=list.at(-1)
  assert(gone.recycle());assert(!P.items.has(gone.key))
  assert.equal(archive[gone.key.slice(id.length+1)],false)
  enter('ward')
  s.locations=JSON.parse(JSON.stringify(s.locations))
  readLocations()
  const reloaded=enter(id)
  assert.equal(reloaded.bodies.length,count-1)
  assert(!P.items.has(gone.key))
  const moved=P.items.get(p.key)
  assert(moved.pos.distanceTo(pose)<.001&&moved.q.angleTo(rotation)<.001)
  steps(118);assert(moved.sleep&&moved.pos.distanceTo(pose)<2)
  enter('ward')
  assert.equal(P.list.length,n)
  assert.equal(F.parts.length,colliders)
 }
 console.log('OK 4 locations, table setting, suspension, loose props, inventory, archive and disposal')
}
