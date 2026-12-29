{
 const V=THREE.Vector3,Q=THREE.Quaternion
 const step=n=>{for(let i=0;i<n;i++)simulate()}
 s.detail=true;s.motion=true;s.pain=0;s.mind=s.health=100
 s.training={fatal:{active:5,bought:5}}
 const f=faceState,h=spine.head
 f.breath=.83;f.breathPhase=1
 s.marks=[{id:0,p:0,neck:true,cut:true,y:neckLine,x:314}]
 rebuildRig()
 assert.equal(f.breath,0)
 for(let j=0;j<6;j++){step(6);updateExpression(1000+100*j,100);a.render(1000+100*j)}
 assert.equal(f.breath,0)
 assert.equal(f.breathPhase,0)
 assert.equal(a.patient.organs.state.breath,0)
 assert.equal(!!s.coma,false)
 console.log('OK ventilation stops independently of tolerance')
 const orientations=new Set()
 for(const [u,v] of [[7,0],[0,7],[-7,0],[0,-7]]){
  Object.assign(h,{x:786,y:812,px:786-u,py:812-v,z:42,vz:0,settle:0,spin:0,roll:0,tilt:0,turn:0,
   frame:null,supported:false})
  step(7)
  const before=h.frame.q.clone()
  step(83)
  const angle=before.angleTo(h.frame.q)
  const moved=Math.hypot(h.x-786,h.y-812)
  assert(angle>.21&&moved>55&&h.z>wardFloorZ+20&&h.z<wardFloorZ+65,[angle,h.x,h.y,h.z])
  orientations.add(h.frame.q.toArray().map(x=>Math.round(10*x)).join())
  step(88)
  const q=h.frame.q.clone(),p=new V(h.x,h.y,h.z)
  step(53)
  assert(q.angleTo(h.frame.q)<.004&&p.distanceTo(new V(h.x,h.y,h.z))<.14,'never settles')
  const world=new Q().setFromEuler(new THREE.Euler(h.tilt,h.roll,h.turn,'ZXY'))
  assert(world.angleTo(h.frame.q)<.0001,'rotation discontinuity')
  console.log('roll',u,v,'turn',angle.toFixed(3),'travel',moved.toFixed(2),'height',(h.z-wardFloorZ).toFixed(1))
 }
 assert.equal(orientations.size,4)
 s.marks=[];rebuildRig();updateExpression(2000,40);step(30);a.render(2320)
 assert(!spine.head.frame&&f.breathPhase>0&&f.breath!==0)
 console.log('OK four rolling directions, gravity, rest and reattachment')
}
