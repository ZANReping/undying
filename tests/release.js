// Re-sample the same gesture at four pointer rates and a fixed solver
// frequency. Simulate its collision-limited velocity and a real vial.
{
 const V=THREE.Vector3,Q=THREE.Quaternion
 const speeds=[]
 const P=a.ward.props,p=P.items.get('vial0'),traceOrigin=1000
 let clock=traceOrigin
 for(const hz of [30,60,120,240]){
  const trace=dragTrace(0,0,0,clock),slope=new V(.22,-.11,.05)
  const t0=clock
  for(let i=1;i<=hz/3;i++){
   clock=t0+1000*i/hz
   const pt=slope.clone().multiplyScalar(clock-t0)
   trace.point(pt.x,pt.y,pt.z,clock)
  }
  const v=trace.velocity(10,clock)
  assert(v.clone().normalize().dot(slope.normalize())>.99999)
  assert(v.length()>3.8&&v.length()<4.2)
  assert(trace.velocity(10,clock+44).length()<v.length()*.29)
  assert.equal(trace.velocity(10,clock+115).length(),0)
  speeds.push(v.length())
  clock+=1000
 }
 assert(Math.max(...speeds)-Math.min(...speeds)<1e-6)
 const held=carriedMotion(0,0,0),fast=dragTrace(0,0,0,clock)
 for(let i=1;i<8;i++){held.sample(0,0,0);fast.point(9*i,0,0,clock+=16)}
 gripEventTime=clock
 assert.equal(held.release(fast,9).length(),0,'throw stored while blocked')
 const q=new Q(),carried=carriedMotion(0,0,0,q)
 for(let i=1;i<=12;i++){
  q.setFromAxisAngle(new V(0,1,0),.104*i)
  if(i%2)q.set(-q.x,-q.y,-q.z,-q.w)
  carried.sample(2*i,0,0,q)
 }
 assert(Math.abs(carried.spin.y-.104)<1e-5,'rotation sign change')
 const speed=[]
 for(const [pause,coast] of [[0,true],[130,true],[0,false]]){
  p.pos.set(43,308,170);p.q.identity()
  P.sync(p);P.begin(p,p.pos)
  for(let i=1;i<=19;i++){
   gripEventTime=clock+=1000/60
   P.move(43+3.4*i,308,170+.63*i)
   P.turn(new V(0,0,1),.075)
   P.tick()
  }
  gripEventTime=clock+=pause
  P.release(coast)
  const at=p.pos.clone(),vx=p.velocity.x
  speed.push(vx)
  if(coast&&!pause){
   assert(vx>2.5&&vx<4&&p.spin.z>.01&&p.velocity.z>0,'free release')
   P.tick();assert(p.pos.x-at.x>2)
  }else assert(p.velocity.length()<.001&&p.spin.length()<.001,'pause or cancel launched the prop')
  clock+=1000
 }
 gripEventTime=undefined
 console.log('OK 30–240Hz speed spread',Math.max(...speeds)-Math.min(...speeds),'release / hold / cancel',speed)
}
