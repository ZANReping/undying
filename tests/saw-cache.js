// node tests/continuity.cjs --saw-cache
// A warm moving plane and a cold render of the last preview must
// submit the same active buffers. Exercise the two blade directions,
// cloth masks, the first window, rewinding, and an overlapping trace.
{
 s.outfit='gym';s.detail=true;s.motion=true;s.pain=0
 markRevision++;rebuildRig()
 for(let i=0;i<16;i++)simulate()
 a.render(1500)
 const O=a.patient.organs,C=a.patient.tissue
 globalThis.actions={preview:[],revision:0}
 O.ensure()
 O.primeSaw()
 const tiles=O.atlas
 assert(tiles&&O.atlas===tiles,'query completes a partly warmed atlas')
 let t=2000,checks=0
 const select=(preview,time)=>{
  actions.preview=preview;actions.revision++
  a.patient.update(time,false)
 }
 for(const [id,dir,y,r] of [[5,-1,438,17],[3,1,199,40],[3,-1,159,37]]){
  const x=id===5?bindX(id,y):314,z=id===5?10:18
  const start=t
  if(id===3&&dir===-1){
   s.marks=[{i:0,p:3,region:3,cloth:true,x,y,spatial:true,trace:[[x+12,y-6,z,.67],[x+12,y+6,z,.8]]}]
   markRevision++
  }
  for(const f of [.05,.33,.51,.6875,.78,.85,.94,1,.68,.96]){
   t+=180
   const m={p:id,region:id,i:7,x,y,spatial:true,cloth:id===3,outfit:'gym',
    plane:{radius:r,f,dir},trace:[[x-r,y,z,f],[x-r+2*r*f,y,z,f]]}
   openStroke(m,start)[1]=t-130
   select([m],t)
   if(![.85,1,.68,.96].includes(f))continue
   const geo=C.patch.geometry,n=C.stats.vertices
   assert(C.patch.visible&&n>0)
   const before=Object.entries(geo.attributes).map(([k,v])=>[k,v.array.slice(0,n*v.itemSize)])
   const indices=geo.index.array.slice(0,geo.drawRange.count)
   const stats={...C.stats}
   select([],t)
   if(s.marks.length){const marks=s.marks;s.marks=[];markRevision++;select([],t);s.marks=marks;markRevision++}
   select([m],t)
   assert.deepEqual(C.stats,stats,'stats '+id+'/'+dir+'/'+f)
   const patch=C.patch.geometry
   assert.deepEqual(patch.index.array.subarray(0,patch.drawRange.count),indices)
   for(const [k,values] of before){
    const array=patch.attributes[k].array
    let error=0
    for(let i=0;i<values.length;i++)error=Math.max(error,Math.abs(array[i]-values[i]))
    assert(error<.0001,k+' mismatch '+error+' at '+id+'/'+dir+'/'+f)
   }
   checks++
  }
  s.marks=[];markRevision++;select([],t)
 }
 console.log('OK',checks,'warm/cold index, attribute and contact checks')
}
