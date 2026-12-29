// Views into immutable, local packed buffers. Keep indices and vertex bytes
// paired with the exact table from this release.
const {patient:patientAsset,refine:scanRefinement,far:farIndices}=webTables
const wardStream=(()=>{
 const base='assets/scan/'
 function read(name,size){
  const data=globalThis.__readFile(base+name)
  if(data?.byteLength!==size)throw Error('Missing or incomplete '+name)
  return data
 }
 const mesh=read('mesh.bin',webTables.size)
 const [start,n]=patientAsset.patches
 patientAsset.patches=Array.from(new Uint16Array(mesh,start,n/2))
 for(const table of [patientAsset,scanRefinement]){
  for(const field of Object.values(table)){
   if(field?.codec==='lz4-delta8')for(const b of field.blocks)b[2]=new Uint8Array(mesh,...b[2])
  }
 }
 function bind(table,data){
  for(const entry of Object.values(table))for(const part of entry.parts)if(part)part[1]=new Uint8Array(data,...part[1])
 }
 bind(farIndices,mesh)
 if(webTables.moving){
  bind(webTables.moving,read('motion.bin',webTables.movingSize))
  Object.assign(farIndices,webTables.moving)
 }
 function load(key){
  const image=new Image()
  image.releaseAfterUpload=key==='color'||key==='normal'
  image.src=base+key+(['skin','face'].includes(key)?'.png':'.jpg')
  const map=new THREE.Texture(image)
  map.needsUpdate=true
  return map
 }
 return {load,motionIndices:()=>Promise.resolve(true)}
})()
