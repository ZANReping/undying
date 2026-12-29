// Add locally refined regions without indexing beyond the original
// 16-bit buffers, or overwriting the GLB-derived scan.
function scanBytes(s){
 if(s instanceof Uint8Array)return s
 if(Uint8Array.fromBase64)return Uint8Array.fromBase64(s)
 const bytes=atob(s),data=new Uint8Array(bytes.length)
 for(let i=0;i<data.length;i++)data[i]=bytes.charCodeAt(i)
 return data
}
// Raw LZ4 blocks containing the first differences of each byte lane.
// Reassemble the original vertex records without ever converting their
// floating point values. Works synchronously on mobile and offline.
function scanBuffer(field){
 if(typeof field==='string')return scanBytes(field).buffer
 const invalid=()=>{throw Error('Malformed geometry data')}
 if(field.codec!=='lz4-delta8'||!Array.isArray(field.blocks))invalid()
 let total=0,largest=0
 for(const [size,width] of field.blocks){
  if(!(size>0&&Number.isSafeInteger(size)&&Number.isSafeInteger(width)&&width>0&&width<256&&size%width===0))invalid()
  largest=Math.max(size,largest);total+=size
 }
 if(total>32*1024*1024)invalid()
 const bytes=new Uint8Array(total),work=new Uint8Array(largest)
 let start=0
 for(const [size,width,data] of field.blocks){
  const src=scanBytes(data)
  let i=0,k=0
  while(i<src.length){
   const token=src[i++]
   let n=token>>>4
   if(n===15){
    while(src[i]===255){i++;n+=255}
    n+=src[i++]
   }
   if(i+n>src.length||k+n>size)invalid()
   if(n>64){work.set(src.subarray(i,i+n),k);k+=n;i+=n}
   else for(let j=0;j<n;j++)work[k++]=src[i++]
   if(i===src.length)break
   const distance=src[i]|src[i+1]<<8
   i+=2
   n=4+(token&15)
   if(n===19){
    while(src[i]===255){i++;n+=255}
    n+=src[i++]
   }
   if(!distance||distance>k||k+n>size)invalid()
   // Byte-wise expansion is required for self-overlapping matches.
   for(let j=k+n;k<j;k++)work[k]=work[k-distance]
  }
  if(i!==src.length||k!==size)invalid()
  let read=0
  for(let lane=0;lane<width;lane++){
   let value=0
   for(let j=start+lane;j<start+size;j+=width){
    value=(value+work[read++])&255
    bytes[j]=value
   }
  }
  start+=size
 }
 return bytes.buffer
}
function unpackScan(){
 const raw=scanBuffer
 const {base,add,regions,tri,omit}=scanRefinement
 if(patientAsset.n!==base)throw Error('Refinement / source mesh mismatch')
 const bin=raw(patientAsset.geometry)
 const extra=new Float32Array(raw(add)),n=base+extra.length/8
 const src=new Float32Array(n*8),region=new Uint8Array(n)
 src.set(new Float32Array(bin,0,base*8));src.set(extra,base*8)
 region.set(new Uint8Array(bin,32*base,base));region.set(new Uint8Array(raw(regions)),base)
 const original=new Uint16Array(bin,33*base,patientAsset.indices)
 const removed=new Set(new Uint32Array(raw(omit))),added=new Uint32Array(raw(tri))
 const tris=new Uint32Array(original.length-3*removed.size+added.length)
 let t=0
 for(let i=0;i<original.length;i+=3){
  if(removed.has(i/3))continue
  tris[t++]=original[i];tris[t++]=original[i+1];tris[t++]=original[i+2]
 }
 tris.set(added,t)
 const replaced=new Set(scanRefinement.omitP)
 const patches=patientAsset.patches.filter((_,j)=>!replaced.has(Math.floor(j/3)))
 return {src,region,n,tris,raw,patches}
}
