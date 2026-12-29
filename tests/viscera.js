// Deform actual meshes, using a barycentric point just as the ray queries do.
{
 const {loose,patient}=a,{organs}=patient,V=THREE.Vector3
 Object.assign(s,{outfit:'gym',health:100,mind:100,pain:0,motion:false,detail:true,coma:false,marks:[],loose:{},softness:100})
 organs.ensure()
 for(let i=0;i<5;i++)simulate()
 a.render(2000)
 let time=2100
 const advance=n=>{for(let i=0;i<n;i++)loose.update(time+=16.667,false)}
 const pin=(mesh,t)=>{
  const f=mesh.geometry.index.array,i=3*Math.min(f.length/3-1,Math.floor(t*f.length/3))
  const face={a:f[i],b:f[i+1],c:f[i+2]}
  const hit={...face,w:new V(.2,.38,.42)}
  const point=sampleVisceralContact(mesh.geometry.attributes.position.array,hit,new V())
  mesh.updateWorldMatrix(true,false)
  return {face,hit,world:point.applyMatrix4(mesh.matrixWorld)}
 }
 const grabSurface=(key,t,free=false)=>{
  const part=organs.part(key),obj=free?loose.pieces.get(key):null
  const {face,hit,world}=pin((obj||part).mesh,t)
  const op={kind:'part',part,face,fine:true,loose:obj}
  const b=loose.begin(op,world)
  const offset=new V(),move=(dest,f=1,roll=0)=>{
   op.roll=roll
   loose.move(op,dest,0,f,1,offset)
  }
  function grip(){
   const mesh=b.mesh
   mesh.updateWorldMatrix(true,false)
   const point=sampleVisceralContact(mesh.geometry.attributes.position.array,hit,new V())
   return point.applyMatrix4(mesh.matrixWorld)
  }
  const held=loose.held
  return {b,world,move,held,grip,error:()=>grip().distanceTo(offset.clone().add(world))}
 }
 const stats=b=>{
  const {coords:p,lengths:l,radii:r}=b.cord
  let max=0,low=Infinity,gap=1,minZ=Infinity,high=-Infinity,strain=0,bend=1
  for(let i=0;i<p.length;i++){
   if(i){
    const stretch=p[i].distanceTo(p[i-1])/l[i]
    max=Math.max(max,stretch);low=Math.min(low,stretch)
    strain+=stretch
    if(i>1)bend=Math.min(bend,p[i].distanceTo(p[i-2])/(l[i]+l[i-1]))
   }
   minZ=Math.min(minZ,p[i].z);high=Math.max(high,p[i].z)
   for(let j=0;j<i-2;j++)gap=Math.min(gap,p[j].distanceTo(p[i])/(r[i]+r[j]))
  }
  return {n:p.length,max,low,mean:strain/(p.length-1),minZ,high,gap,bend}
 }
 const sampleError=(b,before)=>{
  const pos=b.mesh.geometry.attributes.position.array
  let max=0
  for(let i=0;i<pos.length;i++)max=Math.max(max,Math.abs(pos[i]-before[i]))
  return max
 }
 function checkShape(b,limit,gap){
  const m=stats(b)
  assert(m.max<limit&&m.low>.932&&m.bend>.694,b.key+' excessive stretching, collapse or kink '+JSON.stringify(m))
  assert(m.gap>gap,b.key+' loop self contact '+m.gap)
  assert(b.mesh.geometry.attributes.normal.array.every(Number.isFinite))
  return m
 }
 function checkTube(key,t,x=126,y=513,z=94){
  const {b,world,move,error,grip,held}=grabSurface(key,t)
  assert(held.pin&&held.pin.hit,key+' material hit')
  const dest=new V(x,-y,z).sub(world)
  let err=0,drift=0
  for(let i=1;i<=26;i++){
   const f=i/26
   move(dest.clone().multiplyScalar(f),f,.75*f)
   advance(1)
   err=Math.max(err,error())
   drift=Math.max(drift,grip().distanceTo(world.clone().addScaledVector(dest,f)))
  }
  assert(err<.001&&drift<2,key+' tip drift during the pull')
  checkShape(b,1.088,.93)
  advance(145)
  const m=checkShape(b,1.075,.967)
  assert(error()<.001&&grip().distanceTo(world.clone().add(dest))<.83,key+' pin during suspension')
  assert(m.high-m.minZ>(key==='bowel'&&t===.425?135:29),key+' free gravity response')
  loose.release(true);advance(185)
  const rest=checkShape(b,1.022,.955)
  assert(b.rest&&s.loose[key]?.rest&&Math.abs(rest.mean-1)<.01,key+' settle')
  const before=b.mesh.geometry.attributes.position.array.slice()
  const old=JSON.stringify(s.loose)
  assert(old.length<2600,key+' save budget')
  s.loose=JSON.parse(old);advance(2)
  assert(b.rest&&b.cord.enabled&&sampleError(b,before)<.006,key+' restored curvature')
  const second=grabSurface(key,.76,true)
  second.move(new V(-46,20,52));advance(21)
  checkShape(b,1.095,.89)
  assert(second.error()<.001,key+' secondary grip')
  loose.release(false);advance(1)
  assert.equal(JSON.stringify(s.loose),old)
  assert(b.rest&&b.cord.enabled&&sampleError(b,before)<.006,key+' cancelled pickup')
  loose.restore(key);advance(1)
  assert(!b.mesh.visible&&!b.cord.enabled)
  console.log('OK ',key,t,m.n,'nodes, max suspended strain',+(m.max-1).toFixed(4))
 }
 for(const key of ['bowel','colon','esophagus'])checkTube(key,.425)
 checkTube('bowel',.169,363,199,71)
 checkTube('colon',.091,377,207,71)
 const results={}
 for(const [key] of organLibrary.filter((_,i)=>!organBone(i))){
   if(organs.part(key).wall)continue
   const {b,world,move,error,held,grip}=grabSurface(key,.284)
   let max=0,maxD=0
   const dest=new V(140,-500,100).sub(world)
   for(let i=1;i<=26;i++){
    const f=i/26
    move(dest.clone().multiplyScalar(f),f,.3*f);advance(1)
    max=Math.max(max,error());maxD=Math.max(maxD,b.spring.displacement)
   }
   advance(70)
   const sag=b.spring.displacement,diff=error(),ptr=grip().distanceTo(world.clone().add(dest)),height=b.p.z
   loose.release(true);advance(204)
   const rest=b.rest,v=b.spring.displacement,press=b.compression
   const p=b.mesh.geometry.attributes.position.array.slice()
   const old=JSON.stringify(s.loose)
   s.loose=JSON.parse(old);advance(3)
   const load=sampleError(b,p),second=grabSurface(key,.137,true)
   second.move(new V(-12,38,68));advance(30)
   assert(second.held.skinPin&&second.error()<.001,key+' relift')
   loose.release(false);advance(2)
   assert(held.skinPin&&max<.001&&diff<.001&&ptr<.001,key+' barycentric pin')
   assert(maxD>=sag&&sag>.45&&height>39,key+' soft sag')
   assert(rest&&v===0&&press>0&&press<.09,key+' elastic recovery')
   assert(load<.006&&sampleError(b,p)<.006&&old===JSON.stringify(s.loose),key+' save and cancel')
   assert(b.mesh.geometry.attributes.normal.array.every(Number.isFinite))
   results[key]={sag,press}
   loose.restore(key);advance(1)
   assert(!b.mesh.visible&&!b.spring.awake)
 }
 assert.equal(Object.keys(results).length,19)
 const {rightLung,heart,rightKidney,stomach,airway}=results
 assert(rightLung.sag>2*heart.sag&&stomach.sag>2*rightKidney.sag)
 assert(rightLung.press>3*airway.press&&stomach.press>rightKidney.press)
 console.log('OK  19 compliant solids, surface anchoring, pressure, rebound, save and cancellation')
 // The original chart is shared with the inspection camera. A travelling
 // pulse must not change it, accumulate residual strain or drift at wrap.
 for(const key of ['bowel','colon']){
  const part=organs.part(key),base=part.geometry.attributes.position.array
  const w=makeVisceralWave(THREE,part),mesh={mesh:{geometry:w.geometry}}
  assert.equal(w.rate,key==='bowel'?4:2)
  w.pose(0,1)
  const start=w.geometry.attributes.position.array.slice()
  assert(sampleError(mesh,base)>.044)
  w.pose(7500/w.rate,1)
  assert(sampleError(mesh,start)>.08)
  w.pose(15000/w.rate,1)
  assert(sampleError(mesh,start)<.0001)
  w.pose(20000,0)
  assert.equal(sampleError(mesh,base),0)
 }
 console.log('OK  travelling contractions, closed loops and motion disabled')
}

// Ray-pick all soft samples on the same independent table as the UI.
// Measure the rendered vertices after rotation and room-space squash.
{
 const V=THREE.Vector3,organs=a.patient.organs
 const saved=JSON.stringify(s.loose)
 let worst=0,largestDrift=0
 for(const [key] of organLibrary.filter((_,i)=>!organBone(i))){
  const root=new THREE.Group()
  a.model.add(root)
  const lab=makeLooseParts(THREE,root,a.patient,true)
  const source=organs.part(key),item=lab.specimen(source),mesh=item.mesh
  const scale=source.geometry.boundingSphere.radius
  let time=4100
  lab.update(time,false)
  mesh.updateWorldMatrix(true,false)
  const ray=new THREE.Raycaster(),v=new V(),offset=new V(),hits=[]
  for(let i=0;i<100&&!hits.length;i++){
   ray.set(new V(314+Math.sin(i)*.071*Math.sqrt(i)*scale,-220+Math.cos(i)*.071*Math.sqrt(i)*scale,200),new V(0,0,-1))
   mesh.raycast(ray,hits)
  }
  assert(hits.length,key+' visible surface')
  const {point,face}=hits[0],op={part:item.part,kind:'part',face,fine:true,loose:item}
  const geo=mesh.geometry,pos=geo.attributes.position.array
  const contact=visceralContact(THREE,geo.attributes.position,face,mesh.worldToLocal(point.clone()))
  assert(contact,key+' contact')
  function bottom(){
   mesh.updateMatrixWorld(true)
   const m=mesh.matrixWorld.elements
   let min=Infinity
   for(let i=0;i<pos.length;i+=3)min=Math.min(min,m[14]+pos[i]*m[2]+pos[i+1]*m[6]+pos[i+2]*m[10])
   worst=Math.max(worst,-min)
   assert(min>-.00005,key+' below table '+min)
   return min
  }
  const normalCheck=()=>{
   const n=geo.attributes.normal.array,check=n.slice()
   geo.computeVertexNormals()
   let error=0
   for(let j=0;j<n.length;j++)error=Math.max(error,Math.abs(check[j]-n[j]))
   assert(error<.00001,key+' normal mismatch '+error)
   const extent=geo.boundingBox.clone()
   geo.computeBoundingBox()
   assert(extent.equals(geo.boundingBox),key+' pick bounds')
  }
  assert(Math.abs(bottom())<.001)
  const step=()=>lab.update(time+=16.6667,false)
  lab.begin(op,point)
  const actual=new V(),expect=new V()
  for(let i=0;i<120;i++){
   const t=footSoft(1,72,i)
   op.roll=.53*footSoft(20,119,i)
   v.set(t*scale*.45,t*scale*.23,t*scale*1.55)
   lab.move(op,v,0,1,1,offset);step()
   bottom()
   sampleVisceralContact(pos,contact,actual).applyMatrix4(mesh.matrixWorld)
   expect.copy(point).add(offset)
   largestDrift=Math.max(largestDrift,actual.distanceTo(expect))
   assert(largestDrift<.001,key+' material left tip '+largestDrift)
   if(i===31)normalCheck()
  }
  lab.release(true)
  for(let f=0;f<360&&!item.rest;f++){step();bottom()}
  assert(item.rest&&Math.abs(bottom())<.001,key+' contact after release')
  normalCheck()
  root.removeFromParent()
 }
 assert.equal(JSON.stringify(s.loose),saved)
 console.log('OK  22 sample tables, lighting normals, bounds, worst penetration',worst,'anchor error',largestDrift)
}
