// node tests/continuity.cjs --ledge. Load the hip line onto the
// exposed hoops in the real room. Measure only indexed surface points.
{
 const d=trunk.upper,V=THREE.Vector3
 const at=y=>bodyPoint(new V(),d,314,y,0)
 const tick=n=>{while(n-->0)simulate()}
 Object.assign(s,{motion:false,outfit:'gym',detail:true,pain:0})
 tick(19)
 assert(!d.frame.bow?.rotation&&d.z===0)
 let clock=0
 function place(edge,yaw,cut,roll=0,split=0,sideY=433){
  s.marks=cut?[{id:0,p:0,neck:true,cut:true,y:neckLine,x:314}]:[{id:1,p:1,y:263,r:7,cut:true,i:7}]
  if(split)s.marks.push({...trunkSite({region:3,y:split}),p:4,cut:true,i:7})
  markRevision++;rebuildRig();resetCarrier()
  if(split)Object.assign(pelvisShift(),{x:521,y:150,z:1,vx:0,vy:0,vz:0})
  const side=Math.abs(yaw)>48
  d.frame.q.setFromEuler(new THREE.Euler(0,roll,yaw*Math.PI/180,'ZXY'))
  refreshFrame(d)
  const v=at(edge)
  d.x=314+(side?Math.sign(yaw)*102:0)-v.x;d.y=(side?sideY:7)-v.y;d.z=28
  if(cut)Object.assign(spine.head,{x:-200,y:130,z:45,px:-200,py:130,vz:0})
  // Move the knee and foot rows as well: they must come down on the
  // mattress, not be left in their default positions across the rail.
  for(const id of ids){
   const c=rig[id].main;c.resting=null
   for(const n of c.nodes){
    const p=bodyPoint(new V(),limbBase(id),n.bx,n.by,bindHeight(id,n))
    n.x=n.px=p.x;n.y=n.py=p.y;n.lift=n.prevLift=p.z-bindHeight(id,n)
    n.liftV=n.z=n.vz=0
   }
  }
  contactBounds()
 }
 function clearance(arms=false){
  a.render(clock+=110)
  const pos=g.attributes.position,bind=g.attributes.bindPoint
  const v=new V(),r=a.patient.sections.regionAt
  let gap=Infinity
  for(let t=0;t<g.drawRange.count;t++){
   const i=g.index.array[t]
   const supported=arms?r[i]===1||r[i]===2:r[i]===3||r[i]===5||r[i]===6
   if(!supported||bind.getY(i)>322)continue
   v.fromBufferAttribute(pos,i)
   assert(Number.isFinite(v.z))
   gap=Math.min(gap,v.z-simulation.fixtures.railHeight(v.x,v.y))
  }
  return gap
 }
 function check(edge,angle,cut,roll=0,split=0){
  place(edge,angle,cut,roll,split)
  let previous=at(128),peak=0
  for(let i=0;i<52;i++){
   simulate()
   const v=at(128)
   peak=Math.max(peak,v.distanceTo(previous))
   previous=v
  }
  tick(10)
  const settle=previous.distanceTo(at(128)),gap=clearance()
  const drop=at(split?196:278).z-at(128).z
  console.log('ledge',edge,angle,cut,roll,split,'drop / surface gap / peak / drift',[drop,gap,peak,settle].map(n=>n.toFixed(2)).join(' '))
  assert(drop>(split?22:64)&&at(165).z>at(128).z+14)
  assert(gap> -1.1&&gap<2.3&&peak<13&&settle<.55)
  if(!cut){
   assert(headPose().z<at(128).z-50)
   for(const id of [5,6]){
    const ankle=rig[id].main.nodes[2],z=nodeHeight(id,ankle)
    console.log('leg',id,'ankle',ankle.x,ankle.y,z)
    assert(overEdge(ankle.x,ankle.y)<0&&z<12&&z>mattressZ)
   }
  }
 }
 check(266,0,false)
 check(266,24,true)
 check(275,-90,true)
 check(266,0,true,Math.PI)
 // The side rail begins at y=393. At 382 the forearm catches the
 // handle and the hip clears it. Turning diagonally over the center
 // of the grip places the hip on it. Check the actual loaded skin in
 // both configurations while the cabinet supports the shoulder.
 function twoSupports(y,yaw,arms){
  place(266,yaw,true,0,0,y)
  tick(70)
  const seat=at(258),upper=at(128)
  let jitter=0
  for(let i=0;i<27;i++){
   simulate()
   jitter=Math.max(jitter,seat.distanceTo(at(258)),upper.distanceTo(at(128)))
  }
  const gap=clearance(arms),drop=seat.z-upper.z
  console.log('two supports',arms?'forearm':'seat',drop,gap,jitter)
  assert(drop>18&&drop<52&&jitter<.4&&gap> -1&&gap<2)
 }
 twoSupports(382,-90,true)
 twoSupports(424,-76,false)
 // A lateral placement beyond the cabinet has no second bearing.
 // The center of mass is outside the rail. It must be able to tip.
 place(266,-90,true,0,0,412)
 tick(260)
 assert(at(128).z< -140&&at(258).z< -120,'unsupported carrier held up by rail')

 check(200,0,true,0,228)
 // Leave only a narrow cut edge on the hoop. There are no loaded
 // legs under this section; releasing the grip must let it tip and fall.
 const p=at(181)
 grab={n:d,c:spine,spatial:true,x:d.x,y:d.y-20,startX:d.x,startY:d.y,zero:d.z,
  height:27,world:new V(p.x,-p.y,p.z),roll:0}
 tick(27)
 grab=null
 let previous=at(128),peak=0
 for(let j=0;j<110;j++){
  simulate()
  const v=at(128)
  peak=Math.max(peak,v.distanceTo(previous));previous=v
 }
 console.log('release',d.y,d.z,peak)
 assert(d.z< -142&&peak<17&&d.frame.grounded)
 console.log('OK end hoop, both legs loaded, diagonal, lateral rail, inverted and separate torso')
}

