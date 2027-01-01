// The CLI and the self-contained HTML use the original embedded buffers.
// The hosted page fetches the exact same blocks without a base64 envelope.
const wardStream=(()=>{
 if(location.protocol==='file:'){
  // A folder opened directly has no same-origin fetch on most browsers.
  // Keep the synchronous script order needed by the hand rig in physics.js.
  for(const name of ['rigdata','refinements','loddata'])
   document.write('<script src="'+name+'.js"><\/script>')
  return null
 }
 const {size,patient,refine,far}=webTables
 Object.assign(window,{patientAsset:patient,scanRefinement:refine,farIndices:far})
 const root='assets/scan/'
 const maps=['color','normal']
 const focus=new URLSearchParams(location.search).get('focus')
 const full=window.wardFullQuality===true||['blink','bite','eyes','globe','fit'].includes(focus)
 let received=0,decoded=0
 const report=()=>wardLoader.resources(received,size,decoded,maps.length+2)
 report()
 const files={skin:'skin.png',face:'face.png'},images={},targets={}
 function read(key,name){
  const image=new Image()
  image.crossOrigin='anonymous'
  image.src=root+name
  return image.decode().then(()=>{
   if(!image.naturalWidth)throw Error('Empty image '+name)
   if(!images[key]){decoded++;report()}
   images[key]=image;files[key]=name
   return image
  })
 }
 // Decode the initial textures in parallel with script parsing. Hold on
 // to the image objects so a no-cache host never re-downloads a map.
 const loading=Promise.all([
  read('skin',files.skin),read('face',files.face),
  ...maps.map(k=>{
   const jpg=k+'.jpg',mip=k+'-mip.webp'
   return read(k,full?jpg:mip).catch(()=>read(k,full?mip:jpg))
  })
 ])
 // Keep table offsets and mesh bytes from the same release together
 // across navigations, even with a host that caches plain filenames.
 const mesh=fetch(root+'mesh.bin?v='+webTables.digests['mesh.bin'].slice(0,12)).then(async r=>{
  if(!r.ok)throw Error('Mesh HTTP '+r.status)
  if(!r.body?.getReader){const buf=await r.arrayBuffer();received=buf.byteLength;return buf}
  const reader=r.body.getReader(),data=new Uint8Array(size)
  let reported=0
  try{
   for(;;){
    const {value,done}=await reader.read()
    if(done)break
    if(received+value.length>size)throw Error('Invalid mesh size')
    data.set(value,received)
    received+=value.length
    if(received-reported>=65536){reported=received;report()}
   }
  }finally{reader.releaseLock()}
  return data.buffer
 }).then(buf=>{
  if(buf.byteLength!==size||received!==size)throw Error('Incomplete mesh')
  received=buf.byteLength;report()
  const bytes=([begin,length])=>new Uint8Array(buf,begin,length)
  const [start,count]=patient.patches
  const offsets=new DataView(buf,start,count)
  patient.patches=Array.from({length:count/2},(_,i)=>offsets.getUint16(i*2,true))
  for(const obj of [patient,refine])for(const v of Object.values(obj)){
   if(v?.codec==='lz4-delta8')for(const b of v.blocks)b[2]=bytes(b[2])
  }
  for(const level of Object.values(far))for(const part of level.parts)if(part)part[1]=bytes(part[1])
 })
 // Keep a rejection handled even if a cached asset fails before game.js
 // runs. The boot screen reports it when it reaches the corresponding step.
 const first=Promise.all([mesh,loading])
 first.catch(()=>{})
 function load(key){
  const map=new THREE.Texture(images[key])
  map.needsUpdate=true
  if(maps.includes(key))targets[key]=map
  return map
 }
 // These indices share the original head, all attributes, and every
 // contact surface. A stale/missing optional file leaves the regular
 // distance level in place. Publish only after loading the entire table.
 let motion
 function motionIndices(){
  if(motion)return motion
  const {moving,movingSize,digests}=webTables
  if(!moving||!digests['motion.bin'])return Promise.resolve(false)
  motion=fetch(root+'motion.bin?v='+digests['motion.bin'].slice(0,12),{priority:'low'}).then(async response=>{
   if(!response.ok)return false
   const data=await response.arrayBuffer()
   if(data.byteLength!==movingSize)return false
   for(const level of Object.values(moving))for(const part of level.parts)if(part){
    const [offset,length]=part[1]
    part[1]=new Uint8Array(data,offset,length)
   }
   Object.assign(far,moving)
   return true
  }).catch(()=>false)
  return motion
 }
 let complete,upload=Promise.resolve()
 function refineMaps(){
  if(complete)return complete
  motionIndices()
  complete=Promise.all(maps.map(async key=>{
   if(files[key]===key+'.jpg')return true
   // A full-resolution failure must never tear down a playable frame.
   try{
    const image=await read(key,key+'.jpg'),texture=targets[key]
    // Upload one large texture per frame when both decode together.
    const other=upload
    let done
    upload=new Promise(resolve=>{done=resolve})
    await other
    if(texture){
     // Three.js allocates immutable WebGL2 storage for the first mip.
     // Release it before uploading a larger image on the same texture.
     // Keep the texture reference and sampling settings on all materials.
     const old=texture.image
     if(old.width!==image.width||old.height!==image.height)texture.dispose()
     texture.image=image
     texture.needsUpdate=true
    }
    requestAnimationFrame(done)
    return true
   }catch{return false}
  })).then(v=>v.every(Boolean))
  return complete
 }
 return {first,load,refineMaps,motionIndices}
})()
