{
 const T=THREE,V=T.Vector3,system=a.headwear,props=a.ward.props,original=props.list.length
 s.headwear={owned:['invalid','round'],worn:['other','black','round','round','beret'],mounts:{round:{x:400}}}
 readHeadwear();assert.deepEqual(s.headwear.worn,['round']);assert.equal(s.headwear.mounts.round.x,5)
 s.headwear={owned:headItems.slice(),worn:headItems.slice()}
 readHeadwear();system.sync()
 assert.equal(s.headwear.worn.length,10)
 for(let j=0;j<6;j++)simulate()
 a.render(591)
 const keys=Object.entries(headCatalog)
 for(const [id,[label,price,slot]] of keys){
  const item=system.get(id),o=item.root
  s.headwear.worn=wearHead(s.headwear.worn,id)
  system.sync()
  assert(o.parent.name==='head')
  assert.equal(item.label,label)
  assert(o.children.length&&o.children.length<8)
  assert(s.headwear.worn.filter(k=>headCatalog[k][2]===slot).length===(slot==='extra'?8:1))
  for(const m of o.children){
   for(const attr of Object.values(m.geometry.attributes))assert(attr.array.every(Number.isFinite))
   assert.equal(m.userData.millinery,id)
  }
  const before=o.position.clone(),pose=s.headwear.mounts[id]
  const point=before.clone().applyQuaternion(o.parent.quaternion).add(o.parent.position)
  system.begin(item,point)
  assert(!system.move(new V(2,1,0),0,.04))
  system.finish(true)
  assert(o.position.distanceTo(before)<.001)
  system.begin(item,point)
  assert(!system.move(new V(3.5,-1,0),0,.05))
  system.finish()
  assert.notDeepEqual(s.headwear.mounts[id],pose)
  const local=new V(1,2,3)
  const grip=local.clone().applyQuaternion(o.quaternion).add(o.position)
   .applyQuaternion(o.parent.quaternion).add(o.parent.position)
  system.begin(item,grip)
  assert(!system.move(new V(3,0,0),0,.02,false,.11))
  const p=id==='beret'?system.move(new V(6,0,0),0,.2,false,.33):system.move(new V(145,0,0),0,0)
  assert(p&&p.mobile&&!p.sleep&&p.held&&p.volumes.length&&p.group.parent===a.ward.room)
  assert(p.grasp.distanceTo(local.sub(item.origin))<1e-5, 'physical grip drift '+id)
  assert(!s.headwear.worn.includes(id))
  // Clear drop path tests the free-body solver independently of the rig.
  props.release();p.chase=0;p.pos.set(-80,556,127);props.sync(p)
  for(let t=0;t<9;t++)props.tick()
  assert(p.pos.z<125&&p.velocity.z<0)
  assert(s.headwear.dropped[id].every(Number.isFinite))
  for(let t=0;t<84;t++)props.tick()
  assert(p.z0>=wardFloorZ-2&&p.pos.z<0)
  if(id==='round')p.recycle()
  s.headwear.worn=wearHead(s.headwear.worn,id)
  system.sync()
  assert(!system.loose.has(id)&&props.list.length===original)
  assert(!s.headwear.dropped[id])
 }
 // Seat the arch below the hat and keep both ear cushions rigid.
 const phones=system.get('headphones'),base=phones.shapes[0].center.slice()
 const crown=()=>Math.min(...phones.shapes.map(b=>b.center[1]))
 assert(phones.shapes.length>=10&&!clipItem('headphones'))
 const fitted=s.headwear.worn.slice()
 // Start the fitting sweep at neutral. The earlier drag cycle has
 // intentionally left each piece at a different rotation and height.
 for(const id of headItems)s.headwear.mounts[id]=headPosition(id)
 s.headwear.worn=['headphones','round'];system.sync()
 const low=crown(),head=phones.root.parent,probe=new T.Raycaster()
 const start=head.localToWorld(new V())
 let checked=0,margin=Infinity
 for(const hat of headItems.filter(k=>headCatalog[k][2]==='hat')){
  const rest=[]
  for(const worn of [[hat,'headphones','round'],['headphones','round',hat]]){
   s.headwear.worn=worn;system.sync()
   assert(crown()>low+3,hat+' pressed arch '+crown()+' vs '+low)
   const arch=phones.shapes.slice(2)
   assert(arch.every(c=>Math.abs(c.center[0])<46))
   rest.push(arch.flatMap(c=>c.center))
  }
  assert.deepEqual(rest[0],rest[1])
  // A band peeking through a hat must also fail when viewed from the
  // side, regardless of which accessory was equipped first.
  const cap=system.get(hat).root,previous=s.headwear.mounts.headphones
  for(const [y,roll,x] of [[0,0,0],[-7,0,0],[9,0,0],[0,8,6],[-6,-8,-7],[9,9,8]]){
   s.headwear.mounts.headphones=headPosition('headphones',{x,y,roll})
   system.sync();head.updateWorldMatrix(true,true)
   let hits=0
   for(let i=-72;i<=72;i+=6){
    const t=i*Math.PI/180
    const axis=head.localToWorld(new V(Math.sin(t),-Math.cos(t),-.07)).sub(start).normalize()
    probe.set(start.clone().addScaledVector(axis,125),axis.negate())
    const h=probe.intersectObject(cap,true)[0],b=probe.intersectObject(phones.root,true)[0]
    if(!h||!b||head.worldToLocal(b.point).y>-10)continue
    assert(b.distance>h.distance,'outside '+hat+' at '+[y,roll,x,i])
    margin=Math.min(margin,b.distance-h.distance)
    checked++;hits++
   }
   assert(hits>=11,'no arch under '+hat)
  }
  s.headwear.mounts.headphones=previous;system.sync()
  const mounts=s.headwear.mounts,neutral=mounts[hat]
  const rigid=()=>phones.shapes.slice(0,2).flatMap(p=>p.center.concat(p.size))
  const band=()=>phones.shapes.slice(2).flatMap(p=>p.center)
  const pads=rigid(),arc=band(),pivot=phones.root.position.clone()
  // Move the hat alone. The earpieces must stay on the ears throughout
  // the gesture, including a cancellation that restores the same state.
  system.begin(system.get(hat),head.localToWorld(cap.position.clone()))
  system.move(new V(14,0,7),0,.39,true)
  assert.notDeepEqual(band(),arc)
  assert.deepEqual(rigid(),pads)
  assert.deepEqual(phones.root.position,pivot)
  system.finish(true)
  assert.deepEqual(band(),arc)
  for(const [y,roll,x] of [[6,9,4],[9,31,12],[9,-31,-12],[9,31,-12]]){
   mounts[hat]=headPosition(hat,{x,y,roll})
   system.sync();head.updateWorldMatrix(true,true)
   assert.deepEqual(rigid(),pads)
   assert.deepEqual(phones.root.position,pivot)
   let samples=0
   for(const i of [-60,-42,-36,-30,0,30,36,42,60]){
    const t=i*Math.PI/180
    const axis=head.localToWorld(new V(Math.sin(t),-Math.cos(t),i?-.07:0)).sub(start).normalize()
    probe.set(start.clone().addScaledVector(axis,125),axis.negate())
    const h=probe.intersectObject(cap,true)[0],b=probe.intersectObject(phones.root,true)[0]
    if(!h||!b||head.worldToLocal(b.point).y>-16)continue
    assert(b.distance>h.distance,'tilted brim '+hat+' at '+[y,roll,x,i])
    samples++
   }
   assert(samples>=4,hat+' missing tilted sections')
  }
  mounts[hat]=neutral;system.sync()
  assert.deepEqual(band(),arc)
 }
 s.headwear.worn=['headphones','round','cloud','ears','ribbon'];system.sync()
 assert.deepEqual(phones.shapes[0].center,base)
 assert(phones.shapes.every(b=>b.size.every(t=>Number.isFinite(t)&&t>0)))
 console.log('Headband below four brims',checked,'rays. Minimum clearance',margin.toFixed(3))
 const center=phones.root.position.clone().applyQuaternion(phones.root.parent.quaternion).add(phones.root.parent.position)
 system.begin(phones,center)
 const off=system.move(new V(80,0,0),0,0)
 assert(off&&off.volumes.length===phones.shapes.length)
 props.release()
 const band=s.headwear.band,raised=crown()
 assert.equal(band.hat,null)
 assert(raised<low+2)
 const dropped={...s.headwear.dropped}
 s.headwear.worn.push('headphones');system.sync()
 assert(!s.headwear.band&&!s.headwear.dropped.headphones)
 s.headwear={...s.headwear,band,dropped,worn:['round']}
 readHeadwear();system.restore()
 assert(!!system.loose.get('headphones')&&Math.abs(raised-crown())<.001)
 s.headwear.worn=fitted;system.sync()
 const worn=s.headwear.worn.slice()
 system.sync('beanie')
 assert.deepEqual(worn,s.headwear.worn)
 system.sync(null)
 assert(!system.get('beanie').root.parent)
 // Upgrade a pre-colour save without replacing the owned cap or pose.
 const anchor={x:4,y:6,roll:9}
 s.headwear={owned:['cloud','headphones'],worn:['cloud','headphones'],mounts:{cloud:anchor}}
 readHeadwear();system.sync()
 assert.equal(s.headwear.cloudTone,0)
 assert.deepEqual(s.headwear.mounts.cloud,anchor)
 const baker=system.get('cloud'),batches=baker.root.children.map(m=>m.geometry.attributes)
 const signature=()=>batches.map(b=>b.color.getX(0)).join('|')
 const shades=new Set()
 for(let i=0;i<4;i++){
  s.headwear.cloudTone=i;system.sync()
  shades.add(signature())
  assert.deepEqual(s.headwear.mounts.cloud,anchor)
  baker.root.children.forEach((m,j)=>assert.equal(m.geometry.attributes.position,batches[j].position))
 }
 assert.equal(shades.size,4)
 const black=signature()
 system.begin(baker,head.localToWorld(baker.root.position.clone()))
 const hatProp=system.move(new V(147,0,0),0,0)
 assert(hatProp?.volumes.length>=3)
 props.release();props.tick()
 assert(s.headwear.dropped.cloud)
 s.headwear=JSON.parse(JSON.stringify(s.headwear))
 readHeadwear();system.restore()
 assert(system.loose.has('cloud'))
 assert.equal(signature(),black)
 s.headwear.worn.push('cloud');system.sync()
 assert.equal(signature(),black)
 assert(!system.loose.has('cloud'))
 // A tilted brim can flatten the crown. Removing it must restore the
 // original hair from the reference vertices with no accumulated drift.
 const hair=a.patient.locks.field,geo=a.patient.mesh.geometry.attributes
 const top=[]
 for(let i=0;i<a.patient.scanned;i++)if(hair[i]>.8&&geo.rest.getY(i)<32)top.push(i)
 assert(top.length>50)
 function sample(t,ids){
  s.headwear.worn=ids;system.sync();a.render(t)
  return top.map(i=>head.worldToLocal(new V().fromBufferAttribute(geo.position,i)))
 }
 const bare=sample(8000,[]),pressed=sample(10000,['cloud'])
 const undo=sample(12000,[])
 const moved=set=>Math.max(...set.map((v,i)=>v.distanceTo(bare[i])))
 console.log('Crown sample',bare.length,'vertices, fit',moved(pressed),'undo',moved(undo))
 assert(moved(pressed)>.1&&moved(undo)<.05)
 assert(!system.lining)
 s.headwear.cloudTone=100;readHeadwear();system.sync()
 assert.equal(s.headwear.cloudTone,0)
 console.log('OK 4 cap styles, legacy save, drop, reload and rewear')
 console.log('OK',keys.length,'head pieces • slide / rollback / rotate / drop / settle / wear again')
}

