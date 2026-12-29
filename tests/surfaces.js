// R15 collision, picking and view invariants. This runs against the same
// live CPU vertex buffers as the browser, without needing a display.
{
 const patient=a.patient,view=a.distanceView,tissue=patient.tissue,loose=a.loose
 const pose=(n=0)=>{
  for(let i=0;i<n;i++)simulate()
  a.render(1500);a.scene.updateMatrixWorld(true)
 }
 function reset(outfit='gym'){
  grab=null;s.outfit=outfit;s.marks=[];s.loose={};s.motion=false;s.detail=true;s.far=true
  s.health=s.mind=100;s.coma=false;s.pain=0;markRevision++
  for(const id of ids){delete rig[id];delete growing[id]}
  Object.assign(faceState,{blink:0,flinch:0,stress:0,jaw:0,hair:0,breath:0,orientation:0})
  spine.head=vec(314,56);spine.neck=vec(314,111)
  gaze.x=gaze.y=reaction.pull=0
  rebuildRig();a.controls.reset(true);pose(32)
 }
 // Reconstruct the GPU copy from only the submitted ranges. Leave some
 // poses unconsumed to model an open inspector or a skipped shadow pass.
 {
  const buffers=['position','normal','finger'].map(name=>{
   const field=g.attributes[name]
   return {name,field,data:field.array.slice(),version:-1}
  })
  let submitted=0,all=0,draws=0
  function consume(){
   const used=patient.sections.stats.used?patient.vertexCount+patient.sections.stats.used:
    s.outfit==='sailor'?patient.scanned:patient.vertexCount
   for(const b of buffers){
    const {name,field,data}=b
    const n=field.itemSize*used
    if(name!=='finger')all+=n
    if(b.version!==field.version){
     const ranges=field.updateRanges
     assert(ranges.length<=2,name+' submission accumulated')
     if(!ranges.length)data.set(field.array)
     for(const {start,count} of ranges){
      data.set(field.array.subarray(start,start+count),start)
      if(name!=='finger')submitted+=count
     }
     field.clearUpdateRanges()
     b.version=field.version
    }
    for(let i=0;i<n;i++)if(data[i]!==field.array[i])
     assert.fail('Stale '+name+' at '+Math.floor(i/field.itemSize)+' after draw '+draws)
   }
   draws++
  }
  for(const garment of ['sailor','gym','underwear','classic']){
   reset(garment)
   consume()
   for(let i=0;i<12;i++){
    faceState.breath=Math.sin(i*.471);faceState.blink=1-(i%4)*.325
    if(i===3||i===8){
     const id=i===3?1:6,c=rig[id].main,edge=c.edges.at(-1)
     grab={c,n:edge.b,edge,k:1,x:edge.b.x-21,y:edge.b.y-42,startX:edge.b.x,startY:edge.b.y,raise:55,roll:.31}
    }
    pose(grab?6:0)
    if(i!==3&&i!==4&&i!==8)consume()
    if(i===5||i===10)grab=null
   }
   s.marks=[{p:1,id:1,i:7,cut:true,y:192}]
   markRevision++;rebuildRig();pose(9);consume()
  }
  assert(submitted<all*.98)
  console.log('OK ',draws,'GPU buffer mirrors, skipped draws, outfit and cut changes')
 }
 // Compute reference half-spaces independently using Three's frustum.
 // No triangle omitted by the colour pass may cross the frame. The
 // original index and every shadow caster must survive the test.
 {
  const close=a.closeView,mesh=patient.mesh,M=new THREE.Matrix4(),frustum=new THREE.Frustum()
  const p=g.attributes.position.array,cam=new THREE.PerspectiveCamera(32,1,1,4600)
  const lens=new THREE.OrthographicCamera(-74,74,90,-90,1,3000)
  const flags=new Uint8Array(p.length/3)
  let checks=0,culled=0
  function verify(camera){
   const full=g.index,n=g.drawRange.count,F=full.array
   camera.updateMatrixWorld()
   M.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(mesh.matrixWorld)
   frustum.setFromProjectionMatrix(M)
   const selected=close.begin()
   assert(selected!==g&&selected.index===full&&selected.drawRange.count===n)
   mesh.onBeforeRender(a.renderer,a.scene,camera,selected,mesh.material)
   assert(g.index===full&&g.drawRange.count===n&&selected.index!==full)
   const visible=selected.index.array,total=selected.drawRange.count
   flags.fill(0)
   for(let plane=0;plane<4;plane++){
    const {normal:{x,y,z},constant}=frustum.planes[plane]
    for(let j=0,k=0;j<flags.length;j++,k+=3){
     if(p[k]*x+p[k+1]*y+p[k+2]*z+constant<0)flags[j]|=1<<plane
    }
   }
   let k=0
   for(let i=0;i<n;i+=3){
    const x=F[i],y=F[i+1],z=F[i+2]
    if(k<total&&visible[k]===x&&visible[k+1]===y&&visible[k+2]===z)k+=3
    else if(!(flags[x]&flags[y]&flags[z]))throw Error('Visible face missing at '+i)
   }
   assert.equal(k,total)
   checks++;culled+=(n-total)/3
  }
  for(const outfit of ['sailor','gym','underwear','classic']){
   reset(outfit)
   cam.position.set(363,-262,195)
   cam.lookAt(314,-194,0);cam.rotateZ(.31)
   verify(cam)
   const hits=close.stats.hits
   verify(cam);assert(close.stats.hits===hits+1)
   lens.position.set(97,-80,900);lens.lookAt(314,-63,0)
   verify(lens)
   s.marks=[{p:1,id:1,cut:true,i:7,y:202}]
   markRevision++;rebuildRig();pose(11)
   verify(lens);verify(cam)
   const h=rig[1].detached.nodes[0]
   h.x+=20;h.lift=(h.lift||0)+14;pose();verify(cam)
   cam.position.set(589,-542,290);cam.lookAt(604,-548,41)
   verify(cam);assert(!close.stats.triangles)
  }
  console.log('OK ',checks,'near views, shadow source, cache hits,',culled,'off-frame triangles safely skipped')
 }
 function checkEdges(geo){
  const count=geo.drawRange.count,idx=geo.index.array,E=new Map()
  for(let i=0;i<count;i++){
   const a=welded[idx[i]],b=welded[idx[i%3===2?i-2:i+1]]
   assert(a!=null&&b!=null,'Index overflow')
   const key=Math.min(a,b)*patient.vertexCount+Math.max(a,b)
   E.set(key,(E.get(key)||0)+1)
  }
  for(const [edge,n] of E)if(n===1)assert(patient.locks.field[Math.floor(edge/patient.vertexCount)]>0&&patient.locks.field[edge%patient.vertexCount]>0,'Exposed seam in far view '+edge)
 }
 function cast(x,y,z=0){
  const cam=a.controls.camera
  const pt=new THREE.Vector3(x,-y,z).project(cam)
  return a.controls.hit(313.5*(1+pt.x),313.5*(1-pt.y))
 }
 for(const outfit of ['gym','sailor','underwear','classic']){
  reset(outfit)
  const model=view.select(1180,880)
  assert(model!==g&&model.attributes.position===g.attributes.position)
  assert(model.drawRange.count<g.drawRange.count*.51)
  checkEdges(model)
  const original=model.index.array.slice(0,model.drawRange.count)
  const coarse=view.select(1194,392,true)
  assert(view.stats.moving&&coarse.drawRange.count<original.length*.85)
  assert.equal(coarse.attributes.position,g.attributes.position)
  checkEdges(coarse)
  const count=farIndices[outfit==='sailor'?'sailor':'classic'].parts[0][0]
  assert.deepEqual(coarse.index.array.subarray(0,count),original.subarray(0,count),'face was decimated')
  view.select(1194,710,true)
  assert(!view.stats.moving)
  assert.deepEqual(model.index.array.subarray(0,model.drawRange.count),original)
  assert.equal(view.select(356,940,true),g)
  s.far=false;assert.equal(view.select(1180,727),g);s.far=true
  const q=cast(287,431),trace=[]
  for(let y=412;y<457;y+=1.7){
   const p=cast(287,y)
   trace.push([p.x,p.y,p.depthZ,1])
  }
  const m={i:0,p:q.p,x:q.x,y:q.y,region:q.region,trace,cloth:q.fabric,spatial:true,outfit}
  s.marks=[m];markRevision++;pose()
  const prev=view.select(1111,820)
  assert(view.stats.fullRegions&(1<<q.region),'A far index covered an active patch')
  assert(prev.drawRange.count<g.drawRange.count)
  const marked=prev.index.array.slice(0,prev.drawRange.count)
  view.select(1194,392,true)
  assert(view.stats.moving&&view.stats.fullRegions&(1<<q.region),'active patch in pressure tier')
  view.select(1194,392,false)
  assert.deepEqual(prev.index.array.subarray(0,prev.drawRange.count),marked)
  const t=tissue.stats.opening
  tissue.openings.deform(m,.87,[1,0,0,.34]);pose()
  assert(tissue.stats.spread>t&&tissue.stats.portals===0)
  tissue.openings.end(false);pose()
  assert(!m.peel&&!m.spread&&!tissue.stats.spread)
  s.marks=[{p:1,id:1,cut:true,i:7,y:202}];markRevision++;rebuildRig();pose(18)
  view.select(1211,820)
  assert(view.stats.fullRegions&2,'A moving cap was simplified')
 }
 console.log('OK  four closed distance meshes, full vertices on wounds, caps and close-ups')
 reset('underwear')
 const trace=[]
 for(let y=177;y<225;y+=1.5){
  const q=cast(314,y)
  trace.push([q.x,q.y,q.depthZ,1])
 }
 const slit={i:0,p:4,trace,region:3,x:314,y:177,spatial:true,cloth:false,outfit:s.outfit}
 s.marks=[slit];markRevision++
 tissue.openings.deform(slit,.96,[1,0,0,.41]);pose()
 const patch=tissue.patch
 assert(tissue.stats.portals>50&&tissue.stats.windows>0&&patch.visible)
 tissue.openings.end(true);pose()
 const saved=JSON.stringify(s.marks),aperture=tissue.stats.spread
 assert(slit.peel&&aperture>29)
 s.outfit='classic';pose()
 assert(!tissue.stats.portals,'A shirt did not cover the opening')
 s.outfit='underwear';s.marks=JSON.parse(saved);markRevision++;pose()
 assert(Math.abs(tissue.stats.spread-aperture)<.01)
 const query=makeTriangleQuery(THREE),ray=new THREE.Raycaster(),cam=a.controls.camera
 const standard=THREE.Mesh.prototype.raycast
 let n=0,positives=0
 function compare(mesh){
  const fast=[],slow=[]
  query.cast(mesh,ray,fast)
  standard.call(mesh,ray,slow)
  const first=slow.reduce((best,h)=>Math.min(best,h.distance),Infinity)
  assert.equal(!!fast.length,!!slow.length,mesh.name)
  if(fast.length){
   assert(Math.abs(first-fast[0].distance)<1e-4,'Depth '+mesh.name)
   positives++
  }
  n++
 }
 const anatomy=patient.organs
 for(let i=0;i<47;i++){
  const x=314+Math.sin(.53*i)*21,y=203+Math.sin(.19*i)*24
  cam.rotation.set(Math.cos(.2*i)*.3,Math.sin(.145*i)*.4,.41,'ZXY')
  cam.position.set(0,0,208).applyQuaternion(cam.quaternion).add(new THREE.Vector3(x,-y,20))
  cam.updateMatrixWorld(true);ray.setFromCamera({x:0,y:0},cam)
  compare(patch)
  for(const part of anatomy.parts)compare(part.mesh)
  if(i%6===0)a.ward.room.traverseVisible(o=>{
   if(o.isMesh&&!o.material.transparent&&o.geometry.index)compare(o)
  })
  if(i===21){
   tissue.openings.deform(s.marks[0],.53,[-1,0,0,.63]);pose()
  }
 }
 assert(positives>112)
 console.log('OK ',n,'ordinary / accelerated ray pairs,',positives,'hits including rolled lips')
 tissue.openings.end(false)
 // Hit the actual visible surface. A whole group of picks must pass
 // before we move it aside, so occluded structures cannot leak through.
 reset()
 {
  const before=avatar
  avatar=a
  const handles=createHandles(()=>{}),ctrl=a.controls
  ctrl.state.center.set(314,-174,19)
  ctrl.state.distance=260
  ctrl.place()
  pose()
  for(const x of [302,326]){
   const trace=[]
   for(let y=123;y<256;y+=2){
    const q=cast(x,y,22)
    if(q?.region===3&&q.fabric)trace.push([q.x,q.y,q.depthZ,1])
   }
   assert(trace.length>30)
   s.marks.push({i:0,p:3,x,y:123,trace,region:3,spatial:true,cloth:true,outfit:s.outfit,
    spread:1,peel:[x>314?1:-1,0,0,.5]})
  }
  markRevision++;pose()
  const needed=new Set(anatomy.parts.filter(p=>!organBone(p.index)).map(p=>p.key))
  let blocked=false
  const layers=[]
  for(let i=0;i<6&&needed.size;i++){
   const visible=new Map()
   for(let x=287.1;x<342;x+=2.62)for(let y=128.1;y<253;y+=2.22){
    const op=handles.find(cast(x,y,22),true)
    if(op?.rib)blocked=true
    if(op?.kind==='part')visible.set(op.part.key,op)
   }
   assert(visible.size>0,'Unreachable through open surface '+[...needed])
   if(!i)assert(visible.has('heart')&&visible.has('bowel')&&!visible.has('airway'))
   for(const [key,op] of visible){
    assert(needed.delete(key),'Duplicate or rigid selection '+key)
    loose.begin(op)
    loose.move(op,new THREE.Vector3(-245,0,110),0,1,1)
    loose.release(true)
    markRevision++
   }
   layers.push(visible.size)
   pose()
  }
  assert.equal(needed.size,0)
  assert(blocked&&layers.length>1,'Rigid or soft occlusion was ignored')
  console.log('OK  22 distinct targets through real apertures, occluded layers',layers.join(' + '))
  avatar=before
 }
 reset()
 const V=THREE.Vector3,move=new V(),items=anatomy.parts.filter(p=>!organBone(p.index)).concat(patient.eyes.parts)
 let time=2400
 for(const p of items){
  const op={kind:'part',part:p}
  const origin=loose.begin(op).p.clone()
  loose.move(op,move.set(.5,0,.4),0,.2,1)
  loose.release(false)
  const body=loose.pieces.get(p.key)
  assert(body.p.distanceTo(origin)<1e-6&&!outsideBody(p.key))
  if(p.key==='heart'){
   // The chart trolley occupies the original release site. Test that it
   // supports the object, then check another drop over bare floor.
   loose.begin(op)
   loose.move(op,move.set(509-origin.x,origin.y-408,112-origin.z),0,1,1)
   loose.release(true)
   for(let k=0;k<180;k++)loose.update(time+=17,false)
   assert(body.rest&&body.p.z> -64&&body.p.z< -22,'Missed chart trolley '+body.p.toArray())
   loose.restore(p.key)
  }
  loose.begin(op)
  loose.move(op,move.set(509-origin.x,origin.y-536,112-origin.z),0,1,1)
  loose.release(true)
  for(let k=0;k<240;k++)loose.update(time+=17,false)
  const saved=s.loose[p.key]
  assert(saved&&body.rest&&body.p.z>=wardFloorZ&&body.p.z< -119,p.key+' did not reach floor '+body.p.toArray())
  assert(saved.rotation.every(Number.isFinite))
  assert(loose.restore(p.key)&&!loose.restore(p.key))
  loose.update(time+=19,false)
 }
 assert.equal(items.length,24)
 console.log('OK  sequential rollback, floor, rest, saved rotation and repair of 22 soft parts plus both eyes')
 // Deposit the entire set on the same spot. Contact must wake a
 // neighbour, but a pile must not generate perpetual impulses or saves.
 for(const part of items){
  const op={kind:'part',part}
  const a=loose.begin(op),from=a.p.clone()
  loose.move(op,move.set(130-from.x,from.y-520,80-from.z),0,1,1)
  loose.release(true)
  for(let j=0;j<19;j++)loose.update(time+=17,false)
 }
 const settle=()=>{for(let j=0;j<320;j++)loose.update(time+=17,false)}
 settle()
 function atRest(){
  const all=[...loose.pieces.values()]
  for(const a of all){
   assert(a.rest&&s.loose[a.key].rest,a.key+' still moving')
   assert(a.p.distanceTo(new V().fromArray(s.loose[a.key].point))<.001)
   assert(Number.isFinite(a.bottom)&&a.p.z+a.bottom>wardFloorZ-1.15)
   for(const b of all)if(b!==a&&Math.abs(b.p.z-a.p.z)<8){
    assert(a.p.distanceTo(b.p)>Math.min(a.radius,b.radius)*1.05,'Overlap '+a.key+' '+b.key)
   }
  }
 }
 atRest()
 const stored=JSON.stringify(s.loose)
 s.loose=JSON.parse(stored)
 settle();atRest()
 const item=loose.pieces.get('heart'),op={kind:'part',part:item.part,loose:item}
 loose.begin(op);loose.move(op,new V(55,0,70),25,.85,-1)
 loose.release(false);settle();atRest()
 assert.equal(JSON.stringify(s.loose),stored)
 console.log('OK  24 simultaneous pieces, quiet contacts, reload and cancelled re-grip')
}
