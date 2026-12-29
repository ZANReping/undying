{
 const data=new Float32Array(45*99*3)
 const pos={getZ:i=>data[i*3+2]},mattressTop=-32,sheetZ=-28,fixtures={}
 const bedPresent=()=>true
 // SAMPLER
 for(let i=2;i<data.length;i+=3)data[i]=Math.fround(Math.sin(i*.021)*5)
 const chart=[data,mattressTop,sheetZ]
 let queries=0,reads=0
 const sheet=(x,y)=>{reads++;return fixtures.sheetHeight(x,y)}
 const native=openAvatarSolver(sheet,()=>0,sheet,()=>{queries++;return chart})
 const original=openAvatarSolver(sheet,()=>0,sheet)
 const count=4096
 function seat(pool){
  const start=pool.__heap_base.value,buffer=pool.memory.buffer
  const p=new Float32Array(buffer,start,3*count),n=new Float32Array(buffer,start+12*count,3*count)
  const rows=new Uint32Array(buffer,start+24*count,count),material=new Float32Array(buffer,start+28*count,count)
  const out=new Float64Array(buffer,start+32*count,4)
  for(let j=0;j<count;j++){
   const k=rows[j]=j*3
   p[k]=314+100*Math.sin(j*.248)
   p[k+1]=303+295*Math.cos(j*.513)
   p[k+2]=-38
   n[k]=.1;n[k+1]=.2;n[k+2]=-.9;material[j]=270
  }
  pool.seat(start,n.byteOffset,rows.byteOffset,material.byteOffset,count,0,1,-28,-206,0,0,0,0,0,0,out.byteOffset)
  return new Uint32Array(buffer,start,6*count)
 }
 for(let pass=0;pass<2;pass++){
  const before=reads
  const actual=seat(native)
  assert.equal(queries,pass+1)
  assert.equal(reads,before)
  assert.deepEqual(actual,seat(original))
  assert.equal(reads-before,count)
  data.fill(-2.5)
 }
 print('OK 8192 sheet contacts, live mesh changes, sampler calls per batch',queries)
}
