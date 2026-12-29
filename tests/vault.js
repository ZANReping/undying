// Real cranial picks, cancellation, independent mobility and saved slices.
{
 const {cranial,organs}=a.patient,{loose}=a,V=THREE.Vector3
 let t=1010
 const draw=()=>{a.render(t+=17);a.scene.updateMatrixWorld(true)}
 Object.assign(s,{motion:true,pain:0,detail:true,marks:[{p:0,id:0,y:vaultY,crown:true,cut:true}],loose:{}})
 markRevision++;rebuildRig();draw()
 const removed=[]
 for(const key of Object.keys(cranialParts)){
  const layer=cranial.fitted.layers[key]
  assert(layer.visible,key)
  const f=layer.geometry.index.array,triangle={a:f[0],b:f[1],c:f[2]}
  const hit=cranial.pick({cranial:key,triangle})
  assert(hit,key)
  const op={...hit,fine:true}
  const start=layer.localToWorld(new V().fromBufferAttribute(layer.geometry.attributes.position,f[0]))
  const b=loose.begin(op,start)
  loose.move(op,new V(-10,23,7),5,.49,1,new V());draw()
  assert(!layer.visible&&b.mesh.visible&&b.p.y<60+b.part.center.y,key+' start')
  loose.release(false);draw()
  assert(layer.visible&&!b.mesh.visible&&!outsideBody(key),key+' cancel')
  loose.begin(op,start)
  loose.move(op,new V(74-removed.length*26,110,10),8,1,1,new V());loose.release(true);draw()
  assert.equal(s.loose[key].region,0)
  assert(!layer.visible&&outsideBody(key)&&!cranial.pick({cranial:key,triangle}))
  removed.push(key)
  assert.equal(missingHemispheres(),Math.min(2,removed.length))
 }
 for(let j=0;j<205;j++)loose.update(t+=17,false)
 s.loose=JSON.parse(JSON.stringify(s.loose));loose.hydrate();draw()
 for(const key of removed){
  const part=loose.pieces.get(key)
  assert(part.mesh.visible&&part.mesh.geometry.attributes.position.array.every(Number.isFinite))
  assert(!cranial.fitted.layers[key].visible&&part.p.z>wardFloorZ-6)
  assert(loose.restore(key));draw()
  assert(cranial.fitted.layers[key].visible&&!outsideBody(key))
 }
 assert.equal(missingHemispheres(),0)
 console.log('OK',removed.length,'independent cranial attachments, cancelled picks, gravity, hydration and recovery')
 for(const key of ['leftBrain','hind','core','rightEye','leftEye','heart','bowel']){
  const part=cranialPart(key)?cranial.cerebrum(key):a.patient.eyes.part(key)||organs.part(key)
  assert(part,key)
  if(part.eye)loose.spill(part,1)
  else{
   const op={part,fine:false}
   loose.begin(op);loose.move(op,new V(100,80,12),8,1,1,new V());loose.release(true)
  }
  draw()
  const b=loose.pieces.get(key)
  const hit={loose:b,organ:loose.headSource(key),world:b.mesh.localToWorld(new V())}
  const site=organSawPlan(THREE,hit)
  assert(site&&loose.splitOrgan(hit,site),key+' split')
  draw()
  const keys=Object.keys(s.loose)
  assert.equal(keys.length,2)
  assert(outsideBody(key))
  s.loose=JSON.parse(JSON.stringify(s.loose));loose.hydrate();draw()
  for(const k of keys){
   const v=loose.pieces.get(k)
   assert(v.mesh.visible&&v.mesh.geometry.attributes.position.array.every(Number.isFinite),k)
   assert(v.part.slice.root===key&&v.mesh.geometry.index.array.length>6)
  }
  for(const k of keys)loose.restore(k)
  draw()
  assert(!outsideBody(key))
 }
 console.log('OK 7 loose organ splits and rejoin, including free eyes and cerebral parts')
}
