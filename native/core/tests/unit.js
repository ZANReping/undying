{
 const a=openAvatarSolver(()=>1,()=>2,()=>3), b=openAvatarSolver(()=>4,()=>5,()=>6)
 const coat=openCoatSolver()
 assert(a.memory.buffer!==b.memory.buffer)
 assert.equal(a.memory.buffer.byteLength,38*1024*1024)
 assert.equal(coat.memory.buffer.byteLength,2*1024*1024)
 const start=a.__heap_base.value, end=a.memory.buffer.byteLength
 const p=new Float32Array(a.memory.buffer,start,7)
 const v=new Uint32Array(a.memory.buffer,start+32,2)
 const r=new Uint32Array(a.memory.buffer,start+40,3)
 const box=new Float32Array(a.memory.buffer,start+56,6)
 p.set([1,4,-0,3,-2,0,9]);v.set([0,3]);r.set([0,2,1])
 const bounds=(pool,mask=1,offset=start)=>pool.surfaceBounds(offset,start+32,start+40,start+56,1,mask)
 bounds(a.vector,2)
 assert.deepEqual(box,[0,0,0,0,0,0])
 bounds(a.vector)
 assert.deepEqual(box,[1,-2,-0,3,4,-0])
 assert.equal(new Float32Array(b.memory.buffer,start,1)[0],0)
 function traps(run){
  try{run()}catch(error){assert(error instanceof RangeError);return}
  throw Error('invalid call succeeded')
 }
 traps(()=>bounds(a,1,3))
 traps(()=>bounds(a,1,end-4))
 traps(()=>bounds(a.vector,1,end-12)) // SIMD reads the padding lane, too.
 v[0]=start/4
 traps(()=>bounds(a,1,0)) // An index cannot turn an absent buffer into a live one.
 v[0]=0
 v[1]=end/4
 traps(()=>bounds(a.vector))
 traps(()=>bounds(a))
 v[1]=0x40000000
 traps(()=>bounds(a.vector))
 traps(()=>bounds(a))
 traps(()=>a.normalizePanels(start,0,end))
 traps(()=>coat.coatSurface())
 print('OK independent stores, signed zeros, dirty flags, invalid offsets and nested reads')
}
{
 const pool=openAvatarSolver(()=>0,()=>0,()=>0)
 const buf=pool.memory.buffer,b=pool.__heap_base.value,end=buf.byteLength
 const point=new Float32Array(buf,end-12,3),from=new Uint32Array(buf,b,1)
 const map=new Uint16Array(buf,b+12,1),edge=new Float32Array(buf,b+88,5)
 point.set([316,210,4])
 new Uint32Array(buf,b+4,2).set([0,1])
 new Float32Array(buf,b+16,4).set([1,1,1,1])
 edge.set([0,3,1,0,0])
 function fit(nodes=2,length=5,position=end-12){
  pool.panelFit(position,b,1,b+4,b+12,b+16,b+20,b+24,nodes,b+32,b+56,b+88,length,.2,1,1)
 }
 function rejects(run){
  try{run()}catch(error){assert(error instanceof RangeError);return}
  throw Error('invalid panel accepted')
 }
 fit()
 assert.deepEqual(point,[316,210,4])
 assert.deepEqual(new Float32Array(buf,b+32,6),[2,3,4,0,0,0])
 rejects(()=>fit(-1))
 rejects(()=>fit(0x7fffffff))
 rejects(()=>fit(2,4))
 rejects(()=>fit(2,5,end-8))
 from[0]=0xffffffff
 rejects(()=>fit())
 from[0]=0
 map[0]=4
 rejects(()=>fit())
 map[0]=0
 for(const index of [-1,4,NaN,Infinity]){
  edge[1]=index
  rejects(()=>fit())
 }
 edge[1]=3
 fit()
 assert.deepEqual(point,[316,210,4])
 print('OK panel XYZ bounds, invalid edge records and recovery')
}
{
 let visits=0
 const failure=new Error('test callback')
 const pool=openAvatarSolver(()=>0,()=>0,(x,y)=>{
  assert.equal(x,314);assert.equal(y,303)
  if(visits++)throw failure
  pool.normalizePanels(start+16,0,3)
  return -28.5
 })
 const start=pool.__heap_base.value, buf=pool.memory.buffer
 const p=new Float32Array(buf,start,3), n=new Float32Array(buf,start+16,3)
 p.set([314,303,-30]);n.set([0,0,-1])
 const out=new Float64Array(buf,start+48,4)
 function seat(){
  pool.seat(start,start+16,start+32,start+36,1,0,1,-30,-100,0,0,0,0,0,0,start+48)
 }
 seat()
 assert.equal(visits,1)
 assert.equal(out[0],1)
 assert.equal(out[1],1.5-.64*Math.tanh(1.5/.64))
 let caught
 try{seat()}catch(e){caught=e}
 assert(caught===failure)
 print('OK reentrant callback, math rounding and callback error propagation')
}
