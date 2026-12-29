// node tests/continuity.cjs --heat
// The timer is diagnostic only. It covers tissue.update (incl. old
// strokes) on the rendering thread, not rasterisation or overall FPS.
{
 const patient=a.patient,tissue=patient.tissue
 const action=globalThis.actions={preview:[],revision:0,handles:{current:null},current:()=>null}
 const paint=tissue.update
 const V=THREE.Vector3,info=()=>g.attributes.warmth
 // Use the monotonic high-resolution clock. Linux threadCpuUsage
 // rounds some sub-millisecond calls to a full scheduling quantum.
 const now=()=>performance.now()
 let cpu=0,t=1000
 tissue.update=(...args)=>{
  const start=now()
  paint(...args)
  cpu+=now()-start
 }
 function reset(){
  s.outfit='sailor';s.detail=s.motion=true;s.marks=[];s.loose={}
  s.health=s.mind=100;s.coma=false;s.pain=0;grab=null
  markRevision++;action.preview=[];action.revision++
  for(const id of ids){delete rig[id];delete growing[id]}
  spine.head=vec(314,56);spine.neck=vec(314,111)
  rebuildRig()
  for(let i=0;i<32;i++)simulate()
  a.controls.reset(true);a.render(t+=32)
  a.scene.updateMatrixWorld(true)
 }
 function cast(x,y){
  const v=new V(x,-y,0).project(a.controls.camera)
  return a.controls.hit((1+v.x)*313.5,(1-v.y)*313.5)
 }
 const layers=['skin','cloth','hair']
 const brush=q=>({...surfaceLayer(q),x:q.x,y:q.y,p:q.p,i:5,region:q.region,spatial:true,trace:[]})
 function sample(mark,hit){
  const p=[hit.x,hit.y,hit.depthZ],prev=mark.trace.at(-1)
  if(!prev||Math.hypot(...p.map((v,i)=>v-prev[i]))>=2.4)mark.trace.push([...p,.34])
  const end=mark.trace.at(-1)
  end[3]=Math.min(1,end[3]+.01665)
 }
 function render(list){
  action.preview=list;action.revision++
  cpu=0;a.render(t+=36)
  return cpu
 }
 function state(){
  if(!info())return
  const H=info().array
  let n=0,peak=0
  for(let j=0;j<H.length;j+=2)if(H[j]){
   n++;peak=Math.max(peak,H[j])
   assert(Number.isFinite(H[j+1])&&Math.abs(H[j+1])<=H[j])
  }
  return {n,peak}
 }
 const trials=[[287,437,0],[314,160,0],[311,35,0],[284,424,1],[308,207,1],[305,38,1]]
 // Measure the same motions twice to avoid including shader-independent
 // JS warmup in the second pass. Set PASSES for longer comparisons.
 const passes=clamp(Number(process.env.PASSES)||2,1,12)
 const stats=trials.map(()=>[])
 reset()
 for(let pass=0;pass<passes;pass++){
  for(const [index,[x,y,move]] of trials.entries()){
   render([])
   const q=cast(x,y)
   assert(q,'no surface at '+[x,y])
   const m=brush(q)
   assert.equal(m.hair?2:m.cloth?1:0,index%3)
   const samples=stats[index]
   for(let i=0;i<39;i++){
    const hit=move?cast(x+Math.sin(i*.282)*6,y+Math.sin(i*.214)*16):q
    if(!hit||!traceMatch(m,hit)||m.hair!==contactHair(hit)||m.cloth!==contactFabric(hit))continue
    sample(m,hit)
    const elapsed=render([m])
    if(i>=4&&(pass>0||passes===1))samples.push(elapsed)
   }
   const heat=tissue.stats.heat
   assert(heat>.33&&heat<=1)
   if(info()){
    const field=state()
    assert(field.n>8&&Math.abs(field.peak-heat)<1e-5)
    assert.equal(tissue.stats.vertices,0,'preview invoked the final tessellator')
    const saved=info().array.slice()
    render([])
    assert.equal(state().n,0);assert.equal(tissue.stats.heat,0)
    render([m])
    assert.deepEqual(info().array,saved,'progressive preview and full replay differ')
   }
   render([])
  }
 }
 for(const [i,values] of stats.entries()){
  values.sort((a,b)=>a-b)
  console.log('elapsed',layers[i%3],trials[i][2]?'sweep':'hold','n',values.length,'mean ms',
   (values.reduce((a,b)=>a+b,0)/values.length).toFixed(3),'p95 ms',values[Math.floor(values.length*.95)].toFixed(3))
 }
 if(info()){
  // Begin on an already tessellated face. Both surfaces must heat up,
  // then roll back together on cancel, without losing the original cut.
  const q=cast(287,437),m=brush(q)
  sample(m,q)
  s.marks=[{...m,i:0,trace:[[q.x,q.y-7,q.depthZ,.65],[q.x,q.y+7,q.depthZ,.65]]}]
  markRevision++
  render([])
  assert(tissue.patch.visible&&tissue.stats.vertices>10)
  const count=tissue.stats.vertices
  const old=tissue.patch.geometry.attributes.lesion.array.slice(0,4*count)
  m.trace[0][3]=.83
  render([m])
  const warmth=tissue.patch.geometry.attributes.warmth.array
  assert.equal(count,tissue.stats.vertices)
  assert(warmth.subarray(0,count*2).some(v=>v>.42))
  render([])
  assert.equal(state().n,0)
  assert(!warmth.subarray(0,count*2).some(Boolean))
  assert.deepEqual(tissue.patch.geometry.attributes.lesion.array.subarray(0,4*count),old)
  render([m])
  s.marks.push(m);markRevision++;render([])
  assert(!state().n&&tissue.stats.vertices>count&&tissue.stats.heat>.8)
  console.log('OK  thermal fields on three surfaces, incremental replay, overlap, cancellation and commit')
 }
 tissue.update=paint
 delete globalThis.actions
}
