// PERF_INPUT=... node tests/continuity.cjs --web-replay
// Read intervals, phase labels, camera distance and the sleep preference.
// Reports contain no input coordinates, so use a repeatable trajectory.
// Stub renderer. CPU profile and simulation correctness, not device FPS.
var roomFrame={width:360,height:696,span:526,stretch:1.375,view:c=>c}
{
 avatar=a
 const sim=simulation,r=restIsland,d=trunk.upper,U=a.controls.postures
 const input=process.env.PERF_INPUT&&JSON.parse(fs.readFileSync(process.env.PERF_INPUT,'utf8'))
 const trace=input?.trace
 if(trace)assert(trace.columns.includes('ms')&&trace.columns.includes('phase')&&trace.frames.length)
 const sequence=trace?trace.frames.map(row=>[row[trace.columns.indexOf('ms')],row[trace.columns.indexOf('phase')]]):
  Array.from({length:180},(_,i)=>[[67.1,68.6,73,66.4,50.3,79.4][i%6],i<36?'baseline':i<88?'drag':i<136?'release':'recovery'])
 const path=process.env.MOVE||'wrist',pose=process.env.POSE||''
 const floor=process.env.FLOOR==null?!input?.settings?.bed:process.env.FLOOR!=='0'
 Object.assign(s,{far:false,motion:true,fastFrames:true,quality:'sharp',pain:0,coma:false,marks:[],loose:{},
  outfit:process.env.LOOK||'gym',footwear:barePair(),roomHidden:{bed:floor}})
 s.locations={active:'whitebox',owned:['whitebox'],decor:{whitebox:{}}}
 markRevision++;a.ward.syncEquipment()
 for(const id of ids)delete rig[id]
 resetCarrier();rebuildRig(true)
 let t=5100
 a.controls.state.distance=input?.settings?.cameraDistance||604
 a.render(t)
 if(process.env.SPLIT){
  s.detail=true
  s.sectionOrgans=process.env.ORGANS==null?input?.settings?.sectionOrgans!==false:process.env.ORGANS!=='0'
  s.marks=process.env.SPLIT.split(',').map(y=>({...trunkSite({region:3,y:+y}),p:4,i:7,cut:true}))
  markRevision++;rebuildRig()
  for(let i=0;i<105;i++)simulate()
  a.render(t)
 }
 // Optional mixed load. The report supplies the frame intervals and
 // phase boundaries, not this arrangement or any touch coordinates.
 if(path==='contact'){
  sim.webBudget=18
  setPhysicsSleep(input?.settings?.physicsSleep!==false)
  for(const [id,y,z] of [[1,61,90],[2,163,70]]){
   const c=rig[id].main,edge=c.edges.at(-1),n=edge.a
   grab={c,edge,n,x:314,y,raise:z,k:0,roll:0,startX:n.x,startY:n.y}
   for(let i=0;i<35;i++)simulate()
   grab=null
   for(let i=0;i<12;i++)simulate()
   a.render(t+=17)
  }
 }
 if(pose)assert(U.start(pose))
 if(process.env.DROP){d.frame.released=true;d.x=335;d.y=66;d.z=12;refreshFrame(d)}
 // Keep the synthetic pose assertions independent of host CPU load.
 // Report replays always run at the real web budget. frame-clock.js
 // exercises the cutoffs with deterministic, injected wall times.
 sim.last=t;sim.lag=0;sim.webBudget=trace?18:1000000
 const sleep=process.env.SLEEP==null?input?.settings?.physicsSleep!==false:process.env.SLEEP!=='0'
 setPhysicsSleep(sleep)
 faceState.started=-1e4;faceState.next=Infinity
 const report={},p=sim.profile=webTrace(),timing={},pac=createFrameBudget(true)
 const t0=t
 let steps=0,done=0,grabs=0,highest=-Infinity,missing=0,maxError=0,after=0
 const start=d.z
 for(const [dt,phase] of sequence){
  assert(dt>0&&Number.isFinite(dt))
  if(phase==='drag'){
   if(!grab){
    grabs++
    if(path==='lift'){
     const q=bodyPoint(new THREE.Vector3(),d,314,243,0)
     grab={n:d,c:spine,spatial:true,x:d.x,y:d.y,startX:d.x,startY:d.y,zero:d.z,roll:0,height:d.z,world:new THREE.Vector3(q.x,-q.y,q.z)}
    }else{
     const c=rig[2].main,edge=c.edges.at(-1),n=edge.a
     grab={c,edge,n,k:0,x:n.x,y:n.y,raise:0,startX:n.x,startY:n.y,roll:0}
    }
   }
   if(path==='lift'){
    grab.x=grab.startX+86*Math.sin(t*.0023);grab.y=grab.startY+35*Math.cos(t*.0031)
    grab.height=118+48*Math.cos(t*.0026)
   }else if(path==='contact'){
    grab.x=310+d.x+34*Math.sin(t*.0031);grab.y=122+d.y+57*Math.cos(t*.0027)
    grab.raise=52+19*Math.cos(t*.0025);grab.roll=.45*Math.sin(t*.0021)
   }else{
    grab.x=330+d.x+62*Math.sin(t*.0035);grab.y=205+d.y+56*Math.cos(t*.0046)
    grab.raise=48+20*Math.sin(t*.0034);grab.roll=.38*Math.sin(t*.0029)
   }
  }else grab=null
  if(phase==='orbit'||phase==='view')a.controls.state.turn=.58*Math.sin((t-t0-3000)*Math.PI/3000)
  const prior=r.steps,dropped=sim.dropped||0
  t+=dt
  pac.due(t,t-dt,false,!!grab||phase==='orbit',r.still,false,false,false,true)
  a.cadence(dt,pac)
  renderFigure(t,false,timing)
  const end=performance.now()
  pac.sample(end-timing.start,timing)
  assert.equal(timing.width,1047,'unexpected viewport width')
  assert.equal(timing.height,2024,'unexpected viewport height')
  const sum=Object.values(p.values).reduce((u,v)=>u+v,0)
  assert(Math.abs(sum-(timing.posed-timing.start))<1e-4,'unaccounted CPU time')
  assert(Object.values(p.values).every(n=>n>=0))
  steps+=sim.steps;missing+=(sim.dropped||0)-dropped
  assert(Math.abs((steps+missing)*1000/60+sim.lag-(t-t0))<1e-5)
  assert.equal(sim.budgetDrops+sim.stallDrops,(sim.dropped||0)-dropped)
  assert(sim.steps-(r.steps-prior)<=6&&sim.steps<=12)
  assert(Object.values(p.collisions).every(x=>x>=0&&Number.isFinite(x)))
  assert(Object.values(p.surfaces).every(x=>x>=0&&Number.isFinite(x)))
  assert(Object.values(p.surfaces).reduce((u,v)=>u+v,0)<=timing.posed-timing.start+.0001,'overlapping surface timers')
  assert(Object.values(p.render).every(x=>x>=0&&Number.isFinite(x)))
  assert(Object.values(p.render).reduce((u,v)=>u+v,0)<=end-timing.posed+.0001,'overlapping draw timers')
  assert(p.headSparse<=p.headWindows&&p.foldBatches<=p.regionCalls)
  assert(p.headExpanded<=p.headFull&&p.regionCalls<=p.batchCalls)
  for(const k of workKeys)assert(Number.isSafeInteger(p[k])&&p[k]>=0,'invalid counter '+k)
  assert(Object.values(p.collisions).reduce((u,v)=>u+v,0)<=timing.stepped-timing.start+.0001,'overlapping timers')
  assert(p.headPasses<=sim.steps*3)
  if(grab&&sim.steps)assert(!r.asleep&&!p.cached)
  if(sim.steps)assert(!sim.predicted,'unfinished contact sweep')
  if(!sleep)assert(!r.asleep&&r.steps===prior&&!p.local&&!p.cached&&p.reason==='disabled','disabled sleep bypassed work')
  assert(sim.compactSteps+r.steps-prior<=sim.steps,'miscounted budgeted work')
  assert(!sim.dynamic.some(c=>c.parked),'stale parked chain')
  // A recording may contain many short lift/release cycles. Count
  // only the physics ticks since the most recent grip was released.
  if(grab)after=0
  else if(grabs)after+=sim.steps
  highest=Math.max(highest,d.z)
  const b=report[phase]??={frames:0,physics:0,pose:0,max:0,steps:0,compact:0,asleep:0,cached:0,local:0,reused:0,wake:{},profile:{}}
  b.collision??={}
  b.surface??={}
  for(const k in p.surfaces)b.surface[k]=(b.surface[k]||0)+p.surfaces[k]
  for(const k in p.collisions)b.collision[k]=(b.collision[k]||0)+p.collisions[k]
  for(const k of ['passes',...workKeys])b[k]=(b[k]||0)+p[k]
  b.frames++;b.steps+=sim.steps;b.compact+=sim.compactSteps;b.asleep+=r.steps-prior;b.local+=p.local;b.cached+=p.cached;b.reused+=p.reused
  b.physics+=timing.stepped-timing.start;b.pose+=timing.posed-timing.stepped
  b.max=Math.max(b.max,timing.posed-timing.start)
  b.wake[p.reason]=(b.wake[p.reason]||0)+1
  for(const k in p.values)b.profile[k]=(b.profile[k]||0)+p.values[k]
  for(const c of sim.dynamic)for(const e of c.edges){
   const length=Math.hypot(e.b.x-e.a.x,e.b.y-e.a.y,nodeHeight(c.id,e.b)-nodeHeight(c.id,e.a))
   assert(Number.isFinite(length)&&length>0)
   maxError=Math.max(maxError,Math.abs(length-e.len)/e.len)
  }
  if((++done%31)===0)assert(position.array.every(Number.isFinite)&&normal.array.every(Number.isFinite))
 }
 assert(maxError<.05,'bone length drift '+maxError)
 const round=x=>Math.round(x*100)/100
 for(const b of Object.values(report)){
  b.physics=round(b.physics/b.frames);b.pose=round(b.pose/b.frames);b.max=round(b.max)
  for(const k in b.collision)b.collision[k]=round(b.collision[k]/b.frames)
  for(const k in b.surface)b.surface[k]=round(b.surface[k]/b.frames)
  for(const k in b.profile)b.profile[k]=round(b.profile[k]/b.frames)
 }
 const result={frames:done,steps,missing,maxError:round(maxError),highest:round(highest),end:round(d.z),report}
 if(path==='lift'&&!pose&&grabs&&!grab){
  // The last frame can be in the upward part of a throw. Give short
  // captures the same fall time as a full release. Keep these checks
  // out of the measured frame count, timing and end position.
  if(trace&&after<60){
   for(let j=after;j<60;j++)simulate()
   result.releaseCheck={recordedSteps:after,extraSteps:60-after,z:round(d.z)}
  }
  assert(highest>start+44,'lift missed')
  assert(d.z<highest-35,'suspended after release')
 }
 console.log(JSON.stringify(result))
 assert(position.array.every(Number.isFinite)&&normal.array.every(Number.isFinite))
 if(sleep&&!trace&&!pose&&!process.env.DROP&&!process.env.SPLIT&&path!=='contact'){
  assert(report.baseline.asleep>22,'stationary rig did not sleep')
  if(path==='wrist'&&floor&&!process.env.LOOK){
   assert(report.drag.local>50&&report.drag.reused>10,'remote limbs stayed fully active')
   assert(report.recovery.asleep>20,'failed to recover from drag')
  }
 }
 grab=null;sim.profile=null
}
