// Shared glTF 2.0 binary accessors, four-byte alignment and file framing.
'use strict'
const assert=require('node:assert/strict')
module.exports=function binary(doc){
 const blocks=[]
 let size=0
 function blob(block,target){
  const view=doc.bufferViews.push({buffer:0,byteOffset:size,byteLength:block.length,target})-1
  blocks.push(block);size+=block.length
  if(size%4){const padding=4-size%4;blocks.push(Buffer.alloc(padding));size+=padding}
  return view
 }
 function add(array,type,target,bounds=false){
  const dims={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[type],count=array.length/dims
  assert(Number.isInteger(count)&&count>0&&array.every(Number.isFinite))
  const view=blob(Buffer.from(array.buffer,array.byteOffset,array.byteLength),target)
  const acc={bufferView:view,componentType:array instanceof Uint16Array?5123:array instanceof Uint32Array?5125:5126,count,type}
  if(bounds){
   acc.min=Array(dims).fill(Infinity);acc.max=Array(dims).fill(-Infinity)
   for(let i=0;i<array.length;i++){
    const k=i%dims
    acc.min[k]=Math.min(acc.min[k],array[i]);acc.max[k]=Math.max(acc.max[k],array[i])
   }
  }
  return doc.accessors.push(acc)-1
 }
 function finish(){
  doc.buffers.push({byteLength:size})
  const json=Buffer.from(JSON.stringify(doc))
  const header=Buffer.alloc(12)
  function chunk(tag,bytes,pad=0){
   const len=(bytes.length+3)&~3,b=Buffer.alloc(8+len,pad)
   b.writeUInt32LE(len,0);b.write(tag,4,4,'ascii');bytes.copy(b,8);return b
  }
  const glb=Buffer.concat([header,chunk('JSON',json,32),chunk('BIN\0',Buffer.concat(blocks))])
  glb.write('glTF');glb.writeUInt32LE(2,4);glb.writeUInt32LE(glb.length,8)
  return glb
 }
 return {add,blob,finish}
}
