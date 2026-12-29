// node tests/continuity.cjs --saw-cost. Main thread CPU with a stub renderer.
{
 const cpu=process.threadCpuUsage?.bind(process)??process.cpuUsage.bind(process)
 const clock=()=>{const t=cpu();return .001*(t.user+t.system)}
 s.outfit='gym';s.detail=true;s.motion=true;s.pain=0;markRevision++;rebuildRig()
 for(let i=0;i<15;i++)simulate()
 a.render(1500)
 // Prepare both materials before timing the changing preview.
 a.patient.tissue.warm()
 a.patient.organs.ensure()
 assert(a.patient.organs.atlas)
 globalThis.actions={preview:[],revision:0}
 let n=0,peak=0,sum=0
 for(const id of [5,3]){
  const y=id===5?438:199,x=id===5?bindX(id,y):314,z=id===5?10:18,r=id===5?17:40
  n=peak=sum=0
  for(let i=1;i<=32;i++){
   const f=i/32
   const m={p:id,region:id,i:7,x,y,spatial:true,cloth:id===3,plane:{radius:r,f,dir:1},trace:[[x-r,y,z,f],[x-r+2*r*f,y,z,f]]}
   openStroke(m,2000)[1]=2000+f*3200-130
   actions.preview=[m];actions.revision++
   const t=clock();a.render(2000+f*3200);const cost=clock()-t
   const k=a.patient.tissue.stats
   if(i>=4)assert(k.vertices&&k.triangles)
   assert(g.drawRange.count>0&&g.drawRange.count<=a.patient.surfaceIndex.triangles.length)
   if(i%4===0)console.log(id,i,cost.toFixed(2),k.vertices,k.triangles,k.depth.toFixed(3),k.windows)
   if(i>3){n++;sum+=cost;peak=Math.max(peak,cost)}
  }
  console.log({id,avg:sum/n,peak})
  const visible=g.drawRange.count,stats={...a.patient.tissue.stats}
  const preview=actions.preview
  actions.preview=[];actions.revision++;a.render(5500)
  assert.equal(g.drawRange.count,a.patient.surfaceIndex.triangles.length)
  actions.preview=preview;actions.revision++;a.render(5600)
  assert.equal(g.drawRange.count,visible)
  for(const name of ['triangles','vertices','depth','windows','cortex'])assert.equal(a.patient.tissue.stats[name],stats[name],name)
  actions.preview=[];actions.revision++;a.render(5700)
 }
}
