// Exercise the real display clock with deterministic synthetic CPU costs.
// Test the catch-up guard independently of how fast the host machine is.
{
 s.pain=0;s.far=s.motion=true;faceState.next=Infinity
 markRevision++;rebuildRig()
 const sim=simulation,step=1000/60
 // At a hard stop a spring can retain velocity while the joint itself
 // has stopped. Only an actual change of angle should count as travel.
 const digit={bend:.16,v:.05},row=[digit],chain={id:5,edges:[{digits:[row]}]}
 digitTravel(chain)
 assert.equal(digitTravel(chain),0)
 digit.bend+=.12
 assert(digitTravel(chain)>.8)
 row.splay=.06
 assert(digitTravel(chain)>.4)
 // Phone portraits stay above their CSS pixel footprint. The enlarged
 // inspection shot is independent of this budget.
 assert.deepEqual(wardTargets(false,false,2,true,false),{inset:420,shadow:2048})
 assert.deepEqual(wardTargets(true,false,3,true,false),{inset:352,shadow:1536})
 assert.deepEqual(wardTargets(true,false,3,false,false),{inset:420,shadow:2048})
 assert.deepEqual(wardTargets(true,false,3,true,true),{inset:240,shadow:1024})
 assert.equal(wardTargets(true,false,5,true,false).inset,420)
 // Count accepted 60Hz display slots. A tap after a pause must wake
 // the renderer immediately and not register as an overloaded frame.
 for(const touch of [true,false]){
  const p=createFrameBudget(touch)
  let last=-1,shown=0
  for(let i=0;i<600;i++){
   const t=i*step
   if(p.due(t,last,false,false,true,false,true,false)){
    shown++;last=t
   }
  }
  assert(shown===(touch?120:150),'idle pacing '+shown)
  p.request(last+step,true)
  assert(p.due(last+step,last,false,true,false,false,true,false)&&p.elapsed<18)
  last+=step;shown=0
  for(let i=1,t=last;i<=120;i++){
   t+=step
   if(p.due(t,last,false,true,false,false,true,true)){shown++;last=t}
  }
  assert(shown===60&&p.cool,'battery setting')
  assert(p.due(last+step,last,true,false,false,false,true,true),'paused dialog')
 }
 // The automatic touch cap only responds to sustained expensive
 // interaction. A light scene or turning off adaptive rendering clears it.
 {
  const pacer=createFrameBudget(true)
  let last=-1,t=0
  const run=(ms,n,auto=true,fast=false)=>{
   let count=0
   while(n-->0){
    t+=step
    if(!pacer.due(t,last,false,true,false,false,auto,false,fast))continue
    last=t;pacer.sample(ms);count++
   }
   return count
  }
  assert.equal(run(3,278),278)
  run(1800,1)
  assert(!pacer.limited&&run(4,36)===36)
  run(17,150)
  assert(!pacer.limited&&run(17,120)===120,'17ms should not lock to half rate')
  run(27,140)
  assert(pacer.limited&&run(27,120)===60)
  assert(run(27,120,true,true)===120&&!pacer.limited,'explicit high rate')
  run(2,90)
  assert(!pacer.limited&&run(2,120)===120)
  assert.equal(run(24,188,false),188)
  assert(pacer.sustained&&!pacer.limited,'measure sustained CPU load with adaptive quality disabled')
  run(4,130,false)
  assert(!pacer.sustained,'secondary work must recover after the load stops')
  run(50,1,false)
  assert(!pacer.sustained,'one spike is not a sustained workload')
  run(25,142,true,true)
  assert(pacer.sustained&&!pacer.limited)
  run(4,130,true,true)
  assert(!pacer.limited)
 }
 // A 90 Hz panel used to present 45 Hz regardless of render cost.
 for(const hz of [60,90,120,144]){
  const p=createFrameBudget(true)
  let last=-1,n=0
  for(let i=0;i<hz*10;i++){
   const t=i*1000/hz
   if(p.due(t,last,false,true,false,false,true,false)){
    p.sample(5);last=t;n++
   }
  }
  assert(Math.abs(n-600)<=1,'unloaded '+hz+' Hz displayed '+n)
  assert(!p.limited&&!p.cool,'long, light gestures must keep full detail')
 }
 const css=844/1.5
 assert.equal(wardBuffer(1160,false,'sharp',false),1472)
 assert.equal(wardBuffer(1160,false,'sharp',true),1472)
 assert.equal(wardBuffer(1160,false,'auto',true),708)
 for(const level of [0,1,2,3]){
  assert.equal(wardPixels(1472,css,'sharp',false,true,true,level,false),1472)
  assert.equal(wardPixels(1160,css,'auto',false,true,false,level,false),1160)
  assert(wardPixels(1160,css,'auto',false,true,true,level,true)>1085)
  assert(wardPixels(1160,css,'auto',false,true,true,level,false)>=890)
 }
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
   if(sim.webBudget)assert(sim.compactSteps<sim.steps,'missing final contact solve')
  }
  draw(1,1);draw(2,2);draw(6,6)
  cost=11;draw(2,2);draw(6,2,4)
  cost=25;draw(6,1,5)
  s.far=false;draw(6,6)
  sim.webBudget=18
  setPhysicsSleep(false)
  for(const far of [true,false]){
   s.far=far
   function atCost(ms){
    cost=ms;sim.solveCost=sim.shortCost=0;draw(1,1)
   }
   atCost(25);draw(6,1,5)
   atCost(10);draw(6,1,5)
   atCost(7);draw(6,2,4)
   atCost(1);draw(6,6)
   draw(12,6,6)
   draw(30,6,24)
   assert.equal(sim.stallDrops,18);assert.equal(sim.budgetDrops,6)
   // A single cheap frame after a stall must not inherit a backlog.
   draw(1,1)
   atCost(8);draw(2,2);draw(1,1)
   sim.lag=0
   const begin=wall,dropped=sim.dropped
   let ticks=0
   for(let i=0;i<175;i++){
    cost=i%3?26:8
    advance(wall+=[66.4,67.1,77.6,33,132.8,50.6,16.2][i%7])
    ticks+=sim.steps
    assert(sim.steps>=0&&sim.steps<=3&&!sim.predicted)
    assert(sim.lag>=0&&sim.lag<step)
    assert(Math.abs((ticks+sim.dropped-dropped)*step+sim.lag-(wall-begin))<1e-6,'lost time accounting')
   }
   assert(sim.dropped>dropped)
   atCost(1);draw(4,4)
  }
  setPhysicsSleep(true)
  s.far=false;cost=2;draw(1,1)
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
 assert(!s.far&&restIsland.asleep,"full resolution display must allow sleep")
 // A live switch wakes the rig immediately, without rewinding the
 // current position, accumulated fractional time or saved display mode.
 const restCount=restIsland.steps,lag=sim.lag,location=trunk.upper.z
 setPhysicsSleep(false)
 assert(!restIsland.asleep&&!restIsland.still&&!sim.coasting)
 assert.equal(sim.lag,lag)
 assert.equal(trunk.upper.z,location)
 assert.equal(sleepBlocker(true),'disabled')
 for(let i=0;i<38;i++){
  tick()
  assert(!restIsland.asleep)
 }
 assert.equal(restIsland.steps,restCount,'continued sleeping after switch off')
 setPhysicsSleep(true)
 assert(!restIsland.asleep,'slept before checking support')
 settle()
 const before=restIsland.steps
 for(let i=0;i<45;i++){
  tick()
  assert(restIsland.age<=6)
 }
 assert(restIsland.steps-before>16)
 a.cadence(step,{quiet:true,cool:true})
 let longest=0
 for(let i=0;i<50;i++){
  tick();longest=Math.max(longest,restIsland.age)
 }
 assert(longest>6&&longest<=16,'periodic support check in low power mode')
 s.softness=65;tick();assert(!restIsland.asleep,'softness must wake the rig')
 a.cadence(step)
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
 console.log('Frame budget, bounded catch-up, fractional ticks, sleep, wake and wrist drag OK',restIsland.steps)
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
 delete sim.webBudget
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
 // The manual switch changes the backing store once. A transient
 // cadence change never reallocates depth and multisampling buffers.
 const allocated=[],shadowResizes=[]
 const shadow=a.scene.children.find(o=>o.isDirectionalLight&&o.castShadow).shadow
 shadow.map={setSize(w,h){assert.equal(w,h);shadowResizes.push(w)}}
 r.setSize=(w,h,style)=>{assert(w===h&&style===false);allocated.push(w)}
 s.economy=true
 for(const dt of [17,33,110,26,15]){
  frame(dt);assert(viewport<=708)
 }
 s.economy=false
 for(let i=0;i<3;i++)frame(20)
 assert.deepStrictEqual(allocated,[708,high])
 assert.deepEqual(shadowResizes,[1024,2048],'temporary cadence resized the shadow target')
 shadow.map=null
 assert.equal(viewport,high)
 console.log('Adaptive frame pacing, invalidation, material switches and release OK',high,samples,shadows)
}
