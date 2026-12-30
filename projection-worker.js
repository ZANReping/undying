'use strict'
// Only immutable snapshots cross the thread boundary. The renderer and
// physics engine retain ownership of the live mesh and their Wasm arena.
function projectionWorkerMain(){
 let ops,base,points,count
 self.onmessage=({data:m})=>{
  if(m.binary){
   const bytes=Uint8Array.from(atob(m.binary),c=>c.charCodeAt(0))
   ops=new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports
   base=ops.__heap_base.value
   self.postMessage({room:ops.memory.buffer.byteLength-base})
   return
  }
  const {id,indices,vertices,top,low,w,h,x,y,offset}=m
  const buffer=ops.memory.buffer
  if(indices){
   count=indices.length
   new Uint32Array(buffer,base,count).set(indices)
   points=base+indices.byteLength
  }
  new Float32Array(buffer,points,vertices.length).set(vertices)
  const cells=w*h,a=points+vertices.byteLength,b=a+4*cells
  const front=new Float32Array(buffer,a,cells),back=new Float32Array(buffer,b,cells)
  front.fill(-48);back.fill(Infinity)
  const peak=ops.raster(base,count,points,vertices.length,a,b,w,h,0,-48,1,offset,x,y,0)
  top.set(front);low.set(back)
  self.postMessage({id,vertices,top,low,peak},[vertices.buffer,top.buffer,low.buffer])
 }
}
function makeContactProjector(){
 const stats={state:'idle',sent:0,completed:0,late:0}
 let worker=null,room=0,busy=false,pending=null,layout=null,buffers=null,misses=0
 function stop(state){
  worker?.terminate()
  worker=null;room=0;busy=false;layout=buffers=null
  stats.state=state
 }
 function start(){
  if(typeof Worker!=='function'||typeof Blob!=='function'||typeof projectionBinary!=='function'||
     typeof navigator==='undefined'||(navigator.hardwareConcurrency||0)<4){
   stop('unavailable');return
  }
  let url
  try{
   url=URL.createObjectURL(new Blob(['('+projectionWorkerMain.toString()+')()'],{type:'text/javascript'}))
   worker=new Worker(url)
   stats.state='warming'
   worker.onerror=worker.onmessageerror=e=>{e.preventDefault?.();stop('unavailable')}
   worker.onmessage=({data:m})=>{
    if(!worker)return
    if(m.room){room=m.room;stats.state='ready';return}
    busy=false
    buffers=m
    // A late result cannot overwrite a newer pose, including a reset
    // that created a new topology or reused the same surface object.
    if(!pending||pending.id!==m.id)return
    const {grid,cells}=pending
    grid.grid.set(m.top.subarray(0,cells))
    grid.bottom.set(m.low.subarray(0,cells))
    grid.top=m.peak-160
    pending=null;misses=0;stats.completed++
   }
   worker.postMessage({binary:projectionBinary()})
  }catch{stop('unavailable')}
  finally{if(url)URL.revokeObjectURL(url)}
 }
 // Never wait or use a stale map for a touch, a prop or a new tick.
 // A slow / suspended worker costs at most one outstanding packet.
 function flush(){
  if(!pending)return
  const job=pending
  pending=null;stats.late++
  job.exact()
  if(++misses>=3)stop('slow')
 }
 function submit(chart,grid,capacity,exact){
  if(stats.state==='idle')start()
  if(!room||busy||pending)return false
  const {tri,vertices:keys,last}=chart,{W:w,H:h,x,y,zOffset:offset}=grid,cells=w*h
  if(tri.byteLength+last.byteLength+cells*8>room)return false
  let indices
  if(layout!==chart){
   const mapping=new Uint32Array(capacity)
   for(let i=0;i<keys.length;i++)mapping[keys[i]/3]=3*i
   indices=new Uint32Array(tri.length)
   for(let i=0;i<tri.length;i++)indices[i]=mapping[tri[i]/3]
   layout=chart
  }
  const vertices=buffers?.vertices.length===last.length?buffers.vertices:new Float32Array(last.length)
  vertices.set(last)
  const size=Math.ceil(cells/8192)*8192
  const top=buffers?.top.length>=cells?buffers.top:new Float32Array(size)
  const low=buffers?.low.length>=cells?buffers.low:new Float32Array(size)
  buffers=null
  const transfer=[vertices.buffer,top.buffer,low.buffer]
  if(indices)transfer.push(indices.buffer)
  const id=stats.sent+1
  try{worker.postMessage({id,indices,vertices,top,low,w,h,x,y,offset},transfer)}
  catch{stop('unavailable');return false}
  pending={id,grid,cells,exact};busy=true;stats.sent=id
  return true
 }
 return {submit,flush,stats}
}
