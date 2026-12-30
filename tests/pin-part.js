// node tests/continuity.cjs --pin-part
// Deform actual meshes, using a barycentric point just as the ray queries do.
{
 avatar=a;const {loose,patient,anchors:U}=a,{organs}=patient,V=THREE.Vector3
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
 const grabSurface=(key,t)=>{
  const part=organs.part(key)
  const {face,hit,world}=pin(part.mesh,t)
  const op={kind:'part',part,face,fine:true}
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
  return {b,world,move,grip}
 }

 let y=510
 for(const key of ['heart','bowel']){
  const {b,world,move,grip}=grabSurface(key,.284)
  const dest=new V(-10,-y,125).sub(world);y+=130
  for(let i=1;i<=26;i++){move(dest.clone().multiplyScalar(i/26),i/26,.1*i/26);advance(1)}
  advance(18)
  const data=U.capture(null,null,{op:{kind:'part'},progress:1,closure:1})
  const target=new V().fromArray(data.target);target.y*=-1
  assert(grip().distanceTo(target)<1)
  loose.release(true)
  assert(U.attach(data))
  const r=U.rows[0]
  for(const n of [1,8,22,58,113]){
   advance(n);U.pose()
   assert(grip().distanceTo(target)<1)
  }
  U.detach(r);advance(160)
  assert(b.p.z<-100)
  console.log('OK',key,'surface lock and gravity after removal')
 }
}
