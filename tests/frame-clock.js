// Exercise the real display clock with deterministic synthetic CPU costs.
// Test the catch-up guard independently of how fast the host machine is.
{
 s.pain=0;s.far=s.motion=true;faceState.next=Infinity
 markRevision++;rebuildRig()
 const sim=simulation,step=1000/60
 let wall=1000,cost=1,elapsed=0
 sim.lag=0;sim.last=wall
 const descriptor=Object.getOwnPropertyDescriptor(performance,'now')
 Object.defineProperty(performance,'now',{configurable:true,value:()=>elapsed+=cost})
 try{
  function draw(n,expected,discarded=0){
   const lost=sim.dropped||0
   sim.lag=2
   advance(wall+=step*n)
   assert.equal(sim.steps,expected)
   assert.equal((sim.dropped||0)-lost,discarded)
   assert(Math.abs(sim.lag-2)<.00001,'lost fractional time')
  }
  draw(1,1);draw(2,2);draw(6,6)
  cost=11;draw(2,2);draw(6,2,4)
  cost=25;draw(6,1,5)
  s.far=false;draw(6,6)
  s.far=true;cost=2;draw(1,1)
 }finally{
  if(descriptor)Object.defineProperty(performance,'now',descriptor)
  else delete performance.now
 }
 sim.lag=1
 const tick=()=>advance(wall+=step)
 const settle=()=>{
  for(let i=0;i<220;i++){
   tick()
   if(restIsland.asleep&&restIsland.age===1)return
  }
  assert.fail('body did not settle')
 }
 a.render(wall)
 settle()
 const before=restIsland.steps
 for(let i=0;i<45;i++){
  tick()
  assert(restIsland.age<=6)
 }
 assert(restIsland.steps-before>16)
 s.softness=65;tick();assert(!restIsland.asleep,'softness must wake the rig')
 settle()
 s.mobility=90;tick();assert(!restIsland.asleep,'joint limits must wake the rig')
 settle()
 const c=rig[2].main,edge=c.edges.at(-1),n=edge.a
 grab={c,edge,k:0,n,x:315,y:180,raise:36,startX:n.x,startY:n.y,roll:0}
 tick();assert(!restIsland.asleep,'local grab must wake the rig')
 for(let i=0;i<28;i++)tick()
 assert(n.y<245,'wrist did not follow the grab')
 a.render(wall)
 assert(position.array.every(Number.isFinite)&&normal.array.every(Number.isFinite))
 console.log('Frame budget, unthrottled catch-up, fractional ticks, sleep, wake and wrist drag OK',restIsland.steps)
 // Mock the renderer's consumption of a shadow update. Keep camera,
 // pose, pressure and inset scheduling on the real paths.
 const r=a.renderer
 let samples=0,shadows=0,size=0,viewport=0
 r.setViewport=(x,y,w)=>{size=w}
 r.render=(scene,cam)=>{
  if(cam===a.controls.camera){samples++;shadows+=+!!r.shadowMap.needsUpdate;viewport=size}
  r.shadowMap.needsUpdate=false
 }
 const frame=(dt=40)=>{a.cadence(dt);a.render(wall+=dt)}
 s.far=false
 for(let i=0;i<8;i++)frame()
 const high=viewport
 assert.equal(samples,8);assert.equal(shadows,8)
 s.far=true
 for(let i=0;i<14;i++)frame()
 samples=shadows=0
 for(let i=0;i<24;i++)frame()
 assert.equal(samples,24)
 assert(shadows>0&&shadows<16,'overload did not pace the shadow map')
 assert(viewport>0&&viewport<high,'resolution budget inactive')
 const moving=a.distanceView.stats.moving
 for(let i=0;i<32;i++){
  frame(i%2?29:35)
  assert.equal(a.distanceView.stats.moving,moving,'jitter repeatedly changed the distance mesh')
 }
 for(let i=0;i<10;i++)frame(280)
 assert(viewport<high,'sustained stalls disabled pacing')
 for(const outfit of ['gym','tee.denim.none.none','sailor']){
  const before=shadows
  s.outfit=outfit;frame()
  assert.equal(shadows,before+1,'stale shadows after changing outfit')
  assert.equal(a.patient.mesh.material.customProgramCacheKey(),'patient/'+(
   outfit==='gym'?'pattern':outfit==='sailor'?'scan':'layers'))
 }
 const invalidated=shadows
 markRevision++;frame()
 assert.equal(shadows,invalidated+1,'stale shadows after changing topology')
 grab=null
 settle()
 for(let i=0;i<9;i++)frame(40)
 assert.equal(viewport,high,'quality was not restored after release')
 assert.equal(a.patient.mesh.geometry,g)
 console.log('Adaptive frame pacing, invalidation, material switches and release OK',high,samples,shadows)
}
