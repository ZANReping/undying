// node tests/continuity.cjs --web-projection
// Run the actual Blob source on a second thread, including transferable
// buffers, use the game's own posed meshes and compare every depth cell.
;(async()=>{
 const {Worker:Thread}=require('node:worker_threads')
 const {resolveObjectURL}=require('node:buffer')
 const {once}=require('node:events')
 Object.defineProperty(globalThis,'navigator',{value:{hardwareConcurrency:4},configurable:true})
 let thread,ready
 globalThis.Worker=class{
  constructor(url){
   const blob=resolveObjectURL(url)
   this.started=blob.text().then(src=>{
    thread=new Thread("const {parentPort}=require('node:worker_threads');globalThis.self={postMessage:(...args)=>parentPort.postMessage(...args)};parentPort.on('message',data=>self.onmessage({data}));"+src,{eval:true})
    thread.on('message',data=>this.onmessage({data}))
    ready=once(thread,'message')
   })
  }
  postMessage(data,list){this.started.then(()=>thread.postMessage(data,list))}
  terminate(){thread?.terminate()}
 }
 const sim=simulation,d=trunk.upper
 let t=2500
 avatar=a
 Object.assign(s,{roomHidden:{bed:true},outfit:'gym',pain:0,footwear:barePair()})
 a.ward.syncEquipment()
 for(const id of ids)delete rig[id]
 resetCarrier();rebuildRig(true)
 sim.webBudget=18;sim.webLoad=true
 try{
  for(let i=0;i<15;i++)simulate()
  a.render(t)
  const skin=sim.skin,stats=skin.worker
  assert.equal(stats.state,'warming')
  await new Promise(resolve=>setImmediate(resolve))
  await ready
  assert.equal(stats.state,'ready')
  const capture=()=>{
   const grid=d.frame.surface
   grid.version=-1
   skin.capture(g,a.patient.sections,a.patient.surfaceIndex)
   return grid
  }
  const snapshot=({top,bottom,grid,W,H})=>[top,grid.slice(0,W*H),bottom.slice(0,W*H)]
  const results=[]
  for(const style of ['gym','sailor','tee.denim.none.none','gym']){
   sim.webLoad=false
   s.outfit=style;markRevision++;rebuildRig()
   d.frame.q.setFromAxisAngle(new THREE.Vector3(0,1,0),.19+.21*results.length)
   refreshFrame(d)
   for(let i=0;i<5;i++)simulate()
   a.render(t+=85)
   const ref=snapshot(capture())
   const sent=stats.sent
   sim.webLoad=true
   const grid=capture()
   assert.equal(stats.sent,sent+1,'projection not submitted')
   await once(thread,'message')
   assert.equal(stats.completed,results.length+1)
   assert.deepEqual(snapshot(grid),ref)
   results.push(grid.W*grid.H)
  }
  // Exercise the actual renderer before the next physics tick. A later
  // layer of the same frame must not immediately flush all worker jobs.
  for(let i=0;i<4;i++){
   const previous=stats.completed
   for(let j=0;j<4;j++)simulate(true,j!==3)
   d.frame.surface.version=-1
   a.render(t+=69)
   assert.equal(stats.sent,previous+1)
   assert.equal(stats.late,0,'projection synchronously consumed by rendering')
   await once(thread,'message')
   assert.equal(stats.completed,previous+1)
   const done=snapshot(d.frame.surface)
   sim.webLoad=false
   assert.deepEqual(done,snapshot(capture()))
   sim.webLoad=true
  }
  // No waiting when a new grip, probe or physics tick arrives early.
  const previous=stats.sent
  const grid=capture()
  assert.equal(stats.sent,previous+1)
  skin.at(314,264)
  assert.equal(stats.late,1)
  grid.top=9999
  await once(thread,'message')
  assert.equal(grid.top,9999,'late map replaced a newer generation')
  assert.equal(stats.completed,previous)
  for(let i=0;i<2;i++){
   capture();skin.flush()
   if(!i)await once(thread,'message')
  }
  assert.equal(stats.state,'slow')
  assert(Number.isFinite(capture().top))
  globalThis.Worker=class{constructor(){throw Error('Policy denied')}}
  const blocked=makeContactProjector()
  assert(!blocked.submit())
  assert.equal(blocked.stats.state,'unavailable')
  let created=false
  globalThis.Worker=class{constructor(){created=true}}
  navigator.hardwareConcurrency=2
  const small=makeContactProjector()
  assert(!small.submit())
  assert(!created&&small.stats.state==='unavailable','unexpected worker on a two-core device')
  console.log('PASS worker vs live solver, front and underside, late, overload and policy fallback',results)
 }finally{await thread?.terminate()}
})().catch(e=>{console.error(e);process.exitCode=1})
