// Run via node tests/continuity.cjs --turn. Exercise the actual material
// surfaces, not just the solver's pivot positions.
{
 const V=THREE.Vector3,Q=THREE.Quaternion
 const {sections,organs,scanned,vertexCount,pattern}=a.patient
 const P=position.array,R=rest.array,B=g.attributes.bindPoint.array,N=normal.array
 const region=sections.regionAt,wall=organs.wall
 const dot=(q,p)=>new V().fromArray(q,3*p)
 const steps=n=>{for(let i=0;i<n;i++)simulate()}
 function render(n=0){
  steps(n);a.render(900);a.scene.updateMatrixWorld(true)
  assert(P.every(Number.isFinite)&&N.every(Number.isFinite))
  assert.equal(sections.stats.boundaries,0)
 }
 function reset(outfit='gym'){
  grab=null;resetCarrier()
  Object.assign(s,{outfit,motion:true,detail:true,marks:[],loose:{},health:100,mind:100,coma:false})
  for(const id of ids)delete rig[id]
  spine.head=vec(314,56);spine.neck=vec(314,111)
  gaze.x=gaze.y=0
  Object.assign(faceState,{orientation:0,breath:0,flinch:0,hair:0})
  markRevision++;rebuildRig();render(43)
 }
 const mark=y=>({...trunkSite({y,region:3}),p:3,i:7,cut:true})
 const hold=(d,x,y,height)=>{
  grab={n:d,c:spine,x,y,height,startX:d.x,startY:d.y,zero:d.z,spatial:true,roll:0}
  startBodyTurn(grab,{quaternion:new Q()})
 }
 const finiteMesh=mesh=>{
  const g=mesh.geometry
  assert(g.attributes.position.array.every(Number.isFinite))
  assert(g.attributes.normal.array.every(Number.isFinite))
  assert(g.index.array.every(i=>i<g.attributes.position.count))
 }
 reset()
 assert(!wall.layers,'unopened wall study must be lazy')
 const neckFaces=[],F=g.index.array
 for(let j=0;j<g.drawRange.count;j+=3){
  const tri=[F[j],F[j+1],F[j+2]]
  if(tri.some(i=>region[i]===0)&&tri.some(i=>region[i]===3))neckFaces.push(tri)
 }
 assert(neckFaces.length>220)
 let worst=1
 for(const angle of [0,-.46,.46]){
  const phi=.22*angle,head=spine.head,n=spine.neck
  n.x=314+119*Math.sin(phi);n.y=230-119*Math.cos(phi)
  head.x=n.x+55*Math.sin(angle);head.y=n.y-55*Math.cos(angle)
  head.twist=.84*angle;head.elev=angle?14:0
  faceState.orientation=faceState.hair=angle
  render()
  for(const tri of neckFaces){
   const [u,v,w]=tri.map(i=>dot(P,i))
   const normal=v.sub(u).cross(w.sub(u))
   assert(normal.length()>.013,'neck edge collapsed')
   const normals=tri.map(i=>dot(N,i))
   for(let i=0;i<3;i++)worst=Math.min(worst,normals[i].dot(normals[(i+1)%3]))
  }
 }
 assert(worst>.63,'neck highlight break '+worst)
 console.log('OK neck zipper',pattern.rim[0].length,'to',neckFaces.length-pattern.rim[0].length,'minimum normal dot',worst.toFixed(3))
 reset()
 const pads=[]
 for(let i=scanned;i<vertexCount;i++){
  const k=3*i
  if(region[i]===3&&Math.abs(B[k+1]-261)<1.5&&Math.abs(Math.abs(B[k]-314)-20)<3&&B[k+2]<-15)pads.push(k)
 }
 assert(pads.length>=4)
 const rearDepth=()=>Math.min(...pads.map(k=>P[k+2]-trunk.upper.z))
 const restDepth=rearDepth()
 hold(trunk.upper,0,0,57)
 render(58)
 const up=rearDepth()
 assert(up<restDepth-4&&up>-44,'posterior release '+[restDepth,up])
 assert(bodyTissue.patches.slice(2).every(p=>p.load<.002))
 function verifyBezier(){
  const times=[.13,.63,.92]
  for(const {rear,sign,nodes} of bodyTissue.patches)for(const u of times)for(const v of times)for(const k of [0,.56,1]){
   const x=sign*((rear?20.2:18.25)+(u-.5)*(rear?39:29)),y=(rear?260.2:150.9)+(v-.5)*(rear?44:31)
   const a=bodyTissue.sample(new V(),x,y,rear,k),b=new V()
   const weights=t=>[(1-t)*(1-t),2*t*(1-t),t*t]
   for(const n of nodes)b.addScaledVector(n.disp,(n.l?k:1-k)*weights(u)[n.i+1]*weights(v)[n.j+1])
   assert(a.distanceTo(b)<1e-8,'incorrect material interpolation')
  }
 }
 verifyBezier()
 grab=null;render(110)
 assert(Math.abs(restDepth-rearDepth())<.3,'residual flattening or drift')
 console.log('OK unloaded/loaded posterior depth',up.toFixed(2),restDepth.toFixed(2))
 // Use the same material points in a prone pose. The two pressure
 // fields must swap sides, and both unload away from the bed.
 const support=trunk.upper
 support.frame.q.setFromAxisAngle(new V(0,1,0),Math.PI)
 refreshFrame(support)
 const prone=z=>{
  support.z=z
  for(let i=0;i<40;i++)bodyTissue.advance()
  return bodyTissue.patches.map(p=>p.load)
 }
 const down=prone(6),lifted=prone(64)
 assert(down[0]>.15&&down[1]>.15&&down[2]===0&&down[3]===0,'contact on the wrong side '+down)
 assert(lifted.every(v=>v<.01),'front load persisted in air '+lifted)
 console.log('OK prone support swaps sides, lift unloads both patches')
 reset()
 const f={wall:{spread:.82,shown:15,windowed:true},cage:2,single:false,visibleParts:new Set(['ribs'])}
 organs.update(1050,0,f,false)
 assert.equal(wall.layers.length,4);assert(wall.display.visible)
 assert(wall.layers[3].section.mesh.visible&&!wall.layers[3].mesh.visible)
 for(const {geometry:geo,mesh,name} of wall.layers){
  finiteMesh(mesh)
  const edges=new Map(),F=geo.index.array,P=geo.attributes.position.array
  let volume=0
  for(let j=0;j<F.length;j+=3){
   const u=dot(P,F[j]),v=dot(P,F[j+1]),w=dot(P,F[j+2])
   const cross=v.sub(u).cross(w.sub(u))
   assert(cross.length()>1e-7,name+' collapsed face')
   volume+=u.dot(cross)/6
   for(let k=0;k<3;k++){
    const x=F[j+k],y=F[j+(k+1)%3],code=Math.min(x,y)*P.length+Math.max(x,y)
    edges.set(code,(edges.get(code)||0)+(x<y?1:-1))
   }
  }
  assert([...edges.values()].every(v=>v===0)&&volume>0,'non-watertight '+name)
 }
 assert(wallExtra(332,150,18)>8&&!wallExtra(332,150,-18)&&!wallExtra(314,150,18))
 console.log('OK closed oriented muscle, fascia, gland and fat volumes')
 s.marks=[mark(155),mark(220)];markRevision++;rebuildRig();render(32)
 assert(!wall.display.visible&&wall.cutaway.visible&&wall.slices.length===8)
 const [upper,mid,pelvis]=trunk.bands
 const turnAxis=new V(.43,.81,-.38).normalize()
 function checkFit(){
  for(const pc of sections.pieces)for(const v of pc.loop){
   const a=dot(P,v.rings[0].v)
   for(const pair of v.skin)assert(a.equals(dot(P,pair.v)),'cap and skin separated')
  }
  for(const part of wall.slices){
   assert(part.mesh.visible);finiteMesh(part.mesh)
   const box=new THREE.Box3()
   for(const p of part.piece.loop)box.expandByPoint(dot(P,p.rings[0].v))
   const g=part.mesh.geometry
   g.computeBoundingBox()
   assert(box.expandByScalar(10).containsBox(g.boundingBox),'wall left its own section')
  }
  for(const id of ids){
   const r=rig[id].main.nodes[0],p=bodyPoint(new V(),limbBase(id),r.bx,r.by,bindHeight(id,r))
   assert(p.distanceTo(new V(r.x,r.y,nodeHeight(id,r)))<.01,'rotated root '+id)
  }
 }
 for(const [j,d] of [mid,pelvis,upper].entries()){
  hold(d,[-31,50,21][j],[13,47,81][j],137);render(44)
  for(let k=1;k<=20;k++){
   const q=grab.bodyTurn.goal.setFromAxisAngle(turnAxis,k*.319)
   render(8)
   assert(d.frame.q.angleTo(q)<.13)
   const p=bodyPoint(new V(),d,323,d.frame.cy,16)
   const back=undoBody(new V(),d,p.x,p.y,p.z)
   assert(back.distanceTo(new V(323,d.frame.cy,16))<1e-6)
   checkFit()
   assert(d.frame.surface?.grid&&Number.isFinite(d.frame.surface.top))
  }
  verifyBezier()
  grab=null;render(88);checkFit()
  assert(d.frame.omega.length()<.0001)
 }
 console.log('OK 60 multi-axis turns, contacts, mounted roots, welded caps, anchored layers')
 hold(mid,58,26,113);grab.bodyTurn.goal.setFromAxisAngle(turnAxis,1.36);render(55)
 grab=null
 const locations=[161,188,216].map(y=>bodyPoint(new V(),mid,322,y,16))
 s.marks.push(mark(188));markRevision++;rebuildRig()
 for(const [i,y] of [161,188,216].entries()){
  const p=bodyPoint(new V(),bodyShift(y),322,y,16)
  assert(p.distanceTo(locations[i])<1e-6,'pivot jumped when adding a second plane')
 }
 render();checkFit()
 s.detail=false;render()
 assert(!wall.cutaway.visible&&!wall.slices.length)
 reset()
 assert(!trunk.bands.some(turned)&&trunk.bands.length===1)
 console.log('OK resection preserves world position, detail switch and reset')
 // Rotation does not rely on the presence of a palm or an ankle.
 s.marks=[1,5].flatMap(id=>(id===1?[148,179]:[305,354]).map(y=>({id,p:id,cut:true,y})))
 markRevision++;rebuildRig();render(35)
 for(const id of [1,5]){
  const c=rig[id].parts[1],e=c.edges[0],group=[]
  assert(c.free&&c.after&&c.edges.length===1)
  // Measure pure axial roll in free space. At mattress level the
  // outer surface also responds to contact along the world Z axis.
  for(const n of c.nodes)n.lift+=66
  render()
  for(const i of new Set(g.index.array.subarray(0,g.drawRange.count))){
   if(region[i]===id&&B[3*i+1]>c.start+2&&B[3*i+1]<c.end-2)group.push(i)
  }
  assert(group.length>20)
  const before=group.map(i=>dot(P,i))
  c.roll+=Math.PI*.5;render()
  const k=new V(e.b.x-e.a.x,e.b.y-e.a.y,nodeHeight(id,e.b)-nodeHeight(id,e.a)).normalize()
  let sum=0,maxAxial=0
  for(const [j,i] of group.entries()){
   const delta=dot(P,i).sub(before[j])
   sum+=delta.length()
   maxAxial=Math.max(maxAxial,Math.abs(delta.dot(k)))
  }
  console.log('Short piece',id,group.length,(sum/group.length).toFixed(2),maxAxial.toFixed(4))
  assert(sum/group.length>4,'short piece has no visible rotation')
  assert(maxAxial<.15,'short piece should roll about its own bone '+maxAxial)
 }
 reset()
 s.marks=[{id:0,p:0,cut:true,neck:true,y:neckLine,r:11.8,x:314}]
 markRevision++;rebuildRig();render(16)
 const h=spine.head
 hold(h,245,68,65);grab.zero=0;grab.headZ=0
 const goal=grab.bodyTurn.goal.setFromAxisAngle(turnAxis,1.54).clone()
 render(67)
 assert(goal.angleTo(h.frame.q)<.002)
 // Releasing a stationary grip conserves orientation in free fall.
 // After touchdown the off-centre contact is allowed to torque it.
 grab=null
 const prior=h.frame.q.clone(),world=new Q(),angles=new THREE.Euler()
 let flight=0,contact=false
 for(let i=0;i<93;i++){
  steps(1)
  const f2=headPose()
  world.setFromEuler(angles.set(f2.tilt,f2.roll,f2.turn,'ZXY'))
  assert(world.angleTo(h.frame.q)<.0001,'head rendering lost the rigid frame')
  assert(world.angleTo(prior)<.12,'head snapped on release or contact')
  if(!contact){
   assert(world.angleTo(goal)<.04,'released head reset itself before landing')
   if(h.supported)contact=true
   else flight++
  }
  prior.copy(world)
 }
 render()
 assert(flight>3&&contact,'release must include free fall and touchdown')
 assert(world.angleTo(goal)>.2,'landing should allow the head to roll')
 reset()
 assert(!spine.head.frame)
 console.log('OK axial roll on two short pieces, free head tilt and contact rotation')
}
