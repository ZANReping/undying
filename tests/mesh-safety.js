// node tests/continuity.cjs --mesh-safety
// Use the same tests on platforms that deliberately disable WebAssembly.
{
 const T=THREE,patient=a.patient,buffer=position.array.buffer
 function normals(geometry,checkLive=false){
  const expected=geometry.clone(),fresh=geometry.clone()
  expected.computeVertexNormals()
  updateSurfaceNormals(fresh)
  const ref=expected.attributes.normal.array
  assert.deepEqual(fresh.attributes.normal.array,ref)
  if(checkLive)assert.deepEqual(geometry.attributes.normal.array,ref)
  expected.dispose();fresh.dispose()
 }
 const triangle=new T.BufferGeometry()
 triangle.setAttribute('position',new T.BufferAttribute(new Float32Array([
  7.54,-3,8,.31,-5,6.2,-2.573,5,7.11,0,2.3,10,-14,12,73
 ]),3))
 triangle.setIndex([0,1,2,2,1,3,3,3,2])
 normals(triangle)
 triangle.computeVertexNormals()
 normals(triangle,true)
 normals(triangle.toNonIndexed())
 assert.equal(patient.accelerated,typeof WebAssembly==='object')
 if(patient.accelerated)assert.equal(buffer,normal.array.buffer)
 // Validate every material and current box from the canonical triangle
 // list without relying on offsets or on the acceleration structure.
 function checkBounds(){
  const surface=patient.surfaceIndex,tri=surface.triangles
  surface.updateBounds()
  const v=new T.Vector3(),current=new T.Box3(),material=new T.Box3()
  const points=position.array,bind=patient.mesh.geometry.attributes.bindPoint.array
  let tested=0
  for(const block of surface.bins()){
   current.makeEmpty();material.makeEmpty()
   for(const first of block.list){
    for(let i=first;i<first+3;i++){
     const k=3*tri[i]
     current.expandByPoint(v.fromArray(points,k))
     material.expandByPoint(v.fromArray(bind,k))
    }
    tested+=3
   }
   assert(current.equals(block.current),'posed picking bounds differ')
   assert(material.equals(block.material),'material picking bounds differ')
  }
  assert.equal(tested,tri.length)
 }
 let t=500,high
 readLacquer()
 for(let i=0;i<15;i++)simulate()
 a.render(t)
 for(const batch of patient.nails.batches)normals(batch.mesh.geometry,true)
 const d=trunk.upper,origin=bodyPoint(new T.Vector3(),d,314,253,0)
 grab={n:d,c:spine,spatial:true,x:d.x,y:d.y,startX:d.x,startY:d.y,zero:d.z,roll:0,height:179,
  world:new T.Vector3(origin.x,-origin.y,origin.z)}
 for(let i=0;i<26;i++)simulate()
 s.coat=readCoat({style:'bear',sleeve:100})
 const styles=['gym','classic','tee.denim.none.none','sailor','storm.indigo.none.none']
 // Deep flexion activates the skirt edge solver late in the third
 // rotation. Include a complete extra rotation after that cold path.
 for(let pass=0;pass<4;pass++){
  for(const style of styles){
   s.outfit=style
   markRevision++;rebuildRig()
   for(let i=0;i<3;i++){
    grab.x=54*Math.cos(t*.002);grab.y=70*Math.sin(t*.0013)
    simulate()
    a.render(t+=17)
   }
   checkBounds()
   // A cut can precede a complete wardrobe change. Rebuilding the
   // internal envelope must not consume the remaining fixed Wasm heap.
   const budget=simulation.webBudget,used=patient.meshBytes
   simulation.webBudget=18
   patient.organs.envelope.refresh(true)
   simulation.webBudget=budget
   assert.equal(patient.meshBytes,used,'new permanent envelope buffer')
   assert.equal(position.array.buffer,buffer)
   assert(position.array.every(Number.isFinite))
   assert(normal.array.every(Number.isFinite))
   assert.equal(patient.accelerated,typeof WebAssembly==='object')
   assert.equal(a.coats.accelerated,patient.accelerated)
  }
  if(pass===3)assert.equal(patient.meshBytes,high,'wardrobe repeatedly allocated kernel memory')
  high=patient.meshBytes
 }
 assert(high<=38*1024*1024)
 if(patient.accelerated)assert(high<=buffer.byteLength)
 if(patient.accelerated){
  const test=makeMeshPool()
  const sample=test.take(Float32Array,[1,2,3])
  assert(test.ops)
  test.take(Uint8Array,buffer.byteLength)
  assert(!test.ops&&!test.vector)
  assert.deepEqual([...sample],[1,2,3])
 }
 console.log('OK normals, live plate geometry, both picking charts, stable outfit memory, intact attributes',high)
 grab=null
}
