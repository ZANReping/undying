// node tests/continuity.cjs --freed-digits
{
 const T=THREE,V=T.Vector3,{props}=a.ward,initial=props.list.length
 const {precision,fragments}=a.patient,r=a.remnants
 const archive=new Map(),copy=d=>JSON.parse(JSON.stringify(d))
 wardArchive.ok=()=>true
 wardArchive.get=async k=>structuredClone(archive.get(k))
 wardArchive.put=async(k,v)=>archive.set(k,structuredClone(v))
 wardArchive.forget=async keys=>{for(const k of keys)archive.delete(k)}
 Object.assign(s,{motion:true,pain:0,detail:true,loose:{},bonds:[],fixings:[],fragments:[],
   footwear:barePair(),training:{retain:{active:1}}})
 const points=makeTouchPoints(T,a.model,a.patient,a.loose,a.ward)
 const bonds=makeBonds(T,a.model,a.patient,a.loose,props,points)
 const kit=new Map([[23,{animate(){},root:new T.Group()}]])
 const field=makeFieldKit(T,a.model,a.patient,a.ward,a.controls,{points,bonds},kit)
 avatar=a;a.field=field
 Object.assign(globalThis,{dragMode:false,save(){},log(){}})
 const eraser=makeEraser(T,a.patient.ink,bonds,a.controls)
 eraser.set({layer:'items',size:5})
 let frame=1130
 const draw=()=>a.render(frame+=16)
 const reload=()=>{markRevision++;rebuildRig();draw()}
 for(let i=0;i<20;i++)simulate()
 draw()
 const at=(region,f,along)=>{
  let index,dist=Infinity
  const c=rig[region].main
  for(let i=0;i<a.patient.vertexCount;i++){
   if(a.patient.sections.regionAt[i]!==region||precision.digitAt(region,i)!==f)continue
   const op=precision.digit({c,region,anchor:[i,i,i,1,0,0]})
   if(op?.f!==f)continue
   const score=Math.abs(along-op.along)+.06*(1-normal.getZ(i))
   if(score<dist){index=i;dist=score}
  }
  assert(index>0)
  const q=points.closest(new V().fromBufferAttribute(position,index),2,
    (id,i,j,k)=>id===region&&[i,j,k].every(n=>precision.digitAt(id,n)===f))
  assert.equal(precision.digit(q)?.f,f)
  return q
 }
 const x=at(1,1,.79),y=at(1,3,.76),base=at(1,1,.23)
 const z=at(6,0,.82),other=at(6,2,.8)
 const put=(u,v)=>{
  const config={strength:82,color:'#eda248'}
  bonds.put(13,u,config);bonds.put(13,v,config)
  return bonds.pins.at(-1)
 }
 const row=put(x,y),small=put(z,other),stay=put(base,at(1,0,.35))
 bonds.put(14,x,{strength:74})
 const tape=bonds.pins.at(-1)
 const rope={kind:21,key:'fix-rope',a:points.descriptor(z),tip:[367,592,54]}
 const clip={kind:23,key:'fix-clip',a:points.descriptor(x)}
 s.fixings=[rope,clip]
 draw()
 assert(row.a.pin&&row.b.pin&&small.a.pin&&small.b.pin)
 assert(tape.a.film&&field.live.get(clip).active)
 const free=q=>{
  const part=digitSlice(q,precision)
  assert(addLocalCut(part))
  const f=s.fragments.at(-1)
  reload()
  const p=props.items.get(f.uid)
  assert(p?.digit&&p.fragment===f)
  assert(p.volumes.every(v=>v.r>0))
  return p
 }
 const dormant=copy(row.a.data)
 const p=free(x)
 assert(row.a.obj===p&&row.b.pin&&row.active)
 assert(!row.a.chain&&!row.a.pin&&!row.a.node&&!row.a.patch)
 assert(stay.a.pin&&stay.a.pin.op.f===1&&!stay.a.obj,'proximal grip moved')
 assert(field.live.get(clip).a.obj===p&&field.live.get(clip).active)
 assert(tape.a.obj===p&&tape.a.film.object===p.group&&tape.mesh.visible)
 assert(tape.mesh.geometry.attributes.position.array.every(Number.isFinite))
 const local=new V().fromArray(row.a.data.local)
 assert(Math.abs(tape.a.film.points[58].distanceTo(local)-.084)<.001)
 const clampRow=field.live.get(clip),end=clampRow.spots.at(-1)
 s.selected=23
 const point=new V(end.x,-end.y,end.z)
 const ray=new T.Ray(point.clone().add(new V(0,0,50)),new V(0,0,-1))
 const hit=field.hit(ray,100)
 assert(hit.binding===clampRow&&hit.world.distanceTo(point)<.001)
 assert(local.clone().applyQuaternion(p.q).add(p.pos).distanceTo(row.a.pos)<.0001)
 const move=(object,x,y,z)=>{
  props.wake(object);object.pos.set(x,y,z)
  object.spin.setScalar(0);object.velocity.setScalar(0);props.sync(object)
 }
 const anchored=new V().copy(row.b.pos)
 move(p,anchored.x-18,anchored.y+6,anchored.z+31)
 draw()
 const n=row.b.node,prior=new V(n.x,n.y,n.lift||0)
 bonds.step()
 assert(p.velocity.dot(row.axis)>.1,'missing recoil')
 assert(new V(n.x,n.y,n.lift||0).sub(prior).dot(row.axis)<0,'missing hand response')
 const restored=points.make(dormant)
 assert(points.read(restored)&&restored.obj===p)
 assert(new V().fromArray(restored.data.local).distanceTo(local)<.0001)
 const b=free(y),toe=free(z)
 assert(row.b.obj===b&&small.a.obj===toe&&small.b.pin)
 assert(field.live.get(rope).a.obj===toe&&field.live.get(rope).active)
 move(toe,-221,701,5);draw()
 field.step()
 assert(toe.velocity.length()>.3,'rope pulls only the living foot')
 console.log('OK finger, toe, proximal grip, tape, rope, clip and two-way force')
 const erase=(...rows)=>{
  eraser.start()
  for(const row of rows)eraser.dab({erasable:row})
  eraser.finish(true)
 }
 erase(tape,field.live.get(clip))
 assert(!bonds.pins.includes(tape)&&!field.live.has(clip))
 assert(eraser.undo());draw()
 assert(field.live.get(clip).a.obj===p&&bonds.pins.at(-1).a.obj===p)
 // Exercise the opposite ends of one free band with no force from a
 // support, then re-grip the rotating end by the original surface point.
 move(p,-406,713,45);move(b,-358,717,45)
 p.q.setFromAxisAngle(new V(1,2,0).normalize(),1.18)
 props.sync(p)
 bonds.pose(false);bonds.step()
 assert(p.velocity.dot(row.axis)>.1&&b.velocity.dot(row.axis)<-.1)
 assert(p.spin.length()+b.spin.length()>.001)
 assert(row.a.pos.distanceTo(local.clone().applyQuaternion(p.q).add(p.pos))<.0001)
 assert(row.mesh.geometry.attributes.position.array.every(Number.isFinite))
 s.binLoads={[p.key]:[],[toe.key]:[]}
 for(const q of [p,b,toe])q.velocity.setScalar(0)
 bonds.pose(false);bonds.step();field.step()
 assert(!row.active&&!p.velocity.lengthSq()&&!b.velocity.lengthSq()&&!toe.velocity.lengthSq())
 delete s.binLoads
 bonds.pose(false);bonds.step();field.step()
 assert(row.active&&p.velocity.lengthSq()&&b.velocity.lengthSq()&&toe.velocity.lengthSq())
 const old=p.q.clone()
 props.begin(p,row.a.pos)
 props.turn(new V(0,1,0),.97)
 props.move(-389,675,51)
 const travel=b.pos.clone()
 for(let i=0;i<17;i++){bonds.pose(false);bonds.step();props.tick()}
 props.release()
 assert(p.q.angleTo(old)>.6&&b.pos.distanceTo(travel)>7)
 assert(row.cable.points.every(v=>Number.isFinite(v.lengthSq())))
 console.log('OK two free ends, spin, drag, erase and undo')
 const spool=field.live.get(rope).end
 const before=copy({fragments:s.fragments,bonds:s.bonds,fixings:s.fixings})
 r.clear()
 assert(!s.fixings.length&&!props.items.has(spool.key)&&s.bonds.length===1)
 reload()
 Object.assign(s,before)
 reload()
 const live=bonds.pins[0],x2=props.items.get(p.key),y2=props.items.get(b.key),z2=props.items.get(toe.key)
 assert(live.active&&live.a.obj===x2&&live.b.obj===y2)
 assert(x2.q.angleTo(p.q)<.0001&&p.pos.distanceTo(x2.pos)<.0001)
 assert(p.velocity.distanceTo(x2.velocity)<.0001)
 assert(p.spin.distanceTo(x2.spin)<.0001)
 assert([...field.live.values()].every(row=>row.active&&row.a.obj?.digit))
 assert.equal(r.capture(9),2)
 field.reset(9);reload()
 assert(!x2.fragment&&r.items.get(x2.key)===x2&&live.a.obj===x2)
 assert(field.live.size===2)
 assert.equal(r.fragments.size,1)
 const snapshot=copy({remnants:s.remnants,bonds:s.bonds,fixings:s.fixings})
 props.remove(x2);props.remove(y2)
 Object.assign(s,snapshot)
 const loaded=makeRemnants(T,a.model,a.patient,a.loose,props)
 loaded.ready.then(async()=>{
  draw()
  const obj=loaded.items.get(p.key)
  assert(obj?.digit&&bonds.pins[0].a.obj===obj&&bonds.pins[0].active)
  assert([...field.live.values()].some(row=>row.clip&&row.a.obj===obj))
  loaded.clear(true)
  assert(z2.fragment&&!z2.fragment.gone&&props.items.has(z2.key))
  assert(s.fragments.length===1&&s.fixings.length===1&&s.bonds.length===2)
  assert(s.fixings[0].kind===21)
  const tip=field.live.get(s.fixings[0]).end
  erase(bonds.pins[0]);assert(r.discard(z2))
  assert(!props.items.has(tip.key)&&!s.fixings.length)
  assert(eraser.undo());draw()
  assert(!bonds.pins.some(row=>row.a.obj===z2)&&s.bonds.length===1)
  assert.equal(r.capture(),0)
  assert(!s.fragments.length)
  assert(!archive.size)
  console.log('OK live and archive reload, preservation, independent cleanup, recycling and stale undo')
  s.training.retain.active=0
  reload()
  const loose=free(at(1,2,.62)),wall=wardFloorZ
  move(loose,-383,647,39);loose.velocity.set(2,.5,0)
  const initialRotation=loose.q.clone()
  let peak=0
  for(let i=0;i<210&&!loose.sleep;i++){
   props.tick()
   peak=Math.max(peak,loose.q.angleTo(initialRotation))
  }
  assert(loose.sleep&&peak>.05,'slide failed to roll and settle '+peak)
  const mesh=loose.group.children[0],attr=mesh.geometry.attributes.position,v=new V()
  let low=Infinity
  for(let j=0;j<attr.count;j++)low=Math.min(low,v.fromBufferAttribute(attr,j).applyMatrix4(mesh.matrix).applyQuaternion(loose.q).add(loose.pos).z)
  assert(Math.abs(low-wall)<.43,'floor skin clearance '+(low-wall))
  assert.equal(r.capture(),0)
  assert.equal(props.list.length,initial)
  console.log('OK contact friction, gravity, roll, sleep, regrowth and no leaked props; clearance',(low-wall).toFixed(3))
 })
}
