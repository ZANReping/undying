// node tests/continuity.cjs --sock-hit
// Compare against the posed skin hit, not the axis of an unposed leg.
{
 const T=THREE,V=T.Vector3,C=a.controls,patient=a.patient
 const {mesh,footwear,precision}=patient
 const bind=g.attributes.bindPoint,region=patient.sections.regionAt
 avatar=a
 Object.assign(s,{motion:true,pain:0,detail:true,outfit:'gym',footwear:barePair()})
 for(const side of s.footwear)side.sock='long'
 for(let i=0;i<65;i++)simulate()
 let t=1500
 function pose(){
  a.render(t+=37)
  a.scene.updateMatrixWorld(true)
  Object.assign(C.state,{turn:-.13,tilt:.21,distance:580})
  C.state.center.set(314,-460,0)
  C.place()
 }
 const at=(p)=>{
  const v=p.clone().project(C.camera)
  return [(1+v.x)*313.5,(1-v.y)*313.5]
 }
 const pick=(p,tool,intent='tool')=>{
  s.selected=tool
  return C.hit(...p,true,intent)
 }
 const bare=p=>{
  dragMode=true
  const q=pick(p,7)
  dragMode=false
  return q
 }
 function point(id,y,digit=-1){
  const candidates=[]
  for(let i=0;i<patient.vertexCount;i++){
   if(region[i]!==id)continue
   const dy=Math.abs(bind.getY(i)-y)
   if(digit<0?dy>6:precision.digitAt(id,i)!==digit)continue
   const score=dy+5*(1-normal.getZ(i))
   candidates.push({i,score})
  }
  candidates.sort((u,v)=>u.score-v.score)
  for(const {i} of candidates.slice(0,100)){
   const p=at(mesh.localToWorld(new V().fromBufferAttribute(position,i)))
   const q=bare(p)
   if(q?.region!==id||q.cap||(digit<0?Math.abs(q.y-y)>7:precision.digit(q)?.f!==digit))continue
   const item=pick(p,1)
   if(item?.attire?.kind!=='sock'||item.region!==id)continue
   assert(pick(p,12)?.attire===item.attire)
   assert(pick(p,7,'manual')?.attire===item.attire)
   for(const tool of [7,19]){
    const cut=pick(p,tool)
    assert(cut?.anchor&&cut.c===q.c&&cut.owner===mesh,[id,y,digit,tool])
    assert.deepEqual(cut.anchor,q.anchor)
    assert(cut.world.distanceTo(q.world)<1e-5)
    if(tool===7){assert(sawSite(cut));assert.deepEqual(sawSite(cut),sawSite(q))}
    if(tool===19&&digit>=0)assert.equal(digitSlice(cut,precision).f,digit)
   }
   return {p,q}
  }
  assert.fail('No covered point '+[id,y,digit,candidates.length])
 }
 pose()
 const calf=point(5,441)
 point(6,517)
 point(5,539)
 point(6,559,0)
 point(5,559,2)
 // An opaque piece of equipment between the camera and the leg wins.
 const obstacle=new T.Mesh(new T.BoxGeometry(8,8,8),new T.MeshBasicMaterial())
 a.ward.room.worldToLocal(obstacle.position.copy(calf.q.world).lerp(C.camera.position,.12))
 a.ward.room.add(obstacle);obstacle.updateMatrixWorld(true)
 assert(!pick(calf.p,7)&&!pick(calf.p,19))
 a.ward.room.remove(obstacle);obstacle.geometry.dispose();obstacle.material.dispose()
 // Move a sock into the line of sight of the other leg. A ray into
 // an empty sleeve must never select an unrelated limb behind it.
 const other=point(6,441),cloth=pick(calf.p,1)
 const sleeve=cloth.owner,original=sleeve.position.clone()
 const target=other.q.world.clone().lerp(C.camera.position,.007)
 footwear.sides[1].sock.mesh.visible=false
 sleeve.position.add(sleeve.parent.worldToLocal(target).sub(sleeve.parent.worldToLocal(cloth.world.clone())))
 sleeve.updateMatrixWorld(true)
 assert(bare(other.p)?.region===6&&pick(other.p,1)?.region===5)
 for(const tool of [7,19])assert(!pick(other.p,tool)?.anchor)
 sleeve.position.copy(original);sleeve.updateMatrixWorld(true)
 footwear.sides[1].sock.mesh.visible=true
 // At a slouch fold the centre ray can miss the leg entirely. The
 // correction must stay local and must disappear off the fabric.
 s.footwear[1].sock='slouch'
 pose()
 const fold=point(6,461)
 let helped=0
 for(const sign of [1,-1]){
  for(let i=1;i<=50;i++){
   const p=[fold.p[0]+sign*i,fold.p[1]]
   const over=pick(p,1)
   if(over?.attire?.kind!=='sock'||over.region!==6)continue
   if(bare(p)?.region===6)continue
   const q=pick(p,7)
   if(q?.anchor){
    assert(q.region===6&&q.c===over.c&&q.world.distanceTo(over.world)<12)
    assert.deepEqual(pick(p,19).anchor,q.anchor)
    helped++;break
   }
  }
 }
 assert(helped>0,'a shallow fold at the outer edge blocked the leg')
 // Move the ankle clear of the original silhouette.
 const c=rig[5].main,edge=c.edges[1],n=edge.b
 grab={c,edge,n,k:.99,x:n.x-55,y:n.y-26,startX:n.x,startY:n.y,raise:48,roll:0}
 for(let i=0;i<46;i++)simulate()
 pose()
 const moved=point(5,441)
 assert(moved.q.world.distanceTo(calf.q.world)>20)
 point(5,517)
 grab=null
 s.footwear[0].shoe='boots'
 pose()
 for(const tool of [7,19])assert.equal(pick(moved.p,tool)?.attire?.kind,'shoe')
 s.footwear[0].shoe='none'
 s.marks=[{id:5,p:5,i:7,cut:true,...cutSite(5,474)}]
 markRevision++;rebuildRig()
 pose()
 assert(point(5,441).q.c===rig[5].main)
 assert(point(5,517).q.c===rig[5].parts[1])
 console.log('OK posed sock hits, separate parts, folds, ankles, toes, shoes, drag, fabric grips and occlusion')
}
