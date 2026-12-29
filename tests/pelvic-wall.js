// Material coordinates must remain local after rotation and translation.
// Keep the pressure test separate from gravity and chest pad springs.
{
 const V=THREE.Vector3,wall=bodyTissue,d=trunk.upper
 Object.assign(s,{motion:true,marks:[],outfit:'gym',pain:0,loose:{},footwear:barePair()})
 markRevision++;rebuildRig();resetCarrier()
 const {cells,patches}=wall
 Object.assign(spine.neck,{x:314,y:111})
 let t=2400,slow=0,peak=0
 const pressTest={},q=new V(),p=new V()
 function load(x,y,z,amount){
  const body=bodyShift(y)
  bodyPoint(p,body,314+x,y,z)
  bodyVector(q,body,0,0,Math.sign(z),false,y)
  const b={a:p,x:0,y:0,z:0,r:0}
  const hit={b,basis:0,x:q.x,y:q.y,z:q.z,depth:amount}
  // A second weaker solve at a different location must not add load.
  wall.capture(pressTest,hit);wall.capture(pressTest,{...hit,depth:.03})
 }
 function step(n,x=0,z=0,force=0){
  while(n--){
   wall.startLoads()
   if(force)load(x,z>0?213:260,z,force)
   wall.resolveLoads();wall.advance()
  }
 }
 for(const rot of [[0,0,0],[1.24,.72,-.3],[.22,Math.PI,.55],[0,-1.56,-.64]]){
  wall.reset()
  Object.assign(d,{x:183,y:-78,z:253})
  d.frame.q.setFromEuler(new THREE.Euler(...rot));refreshFrame(d)
  step(28)
  const at=cells[3*7+4],other=cells[3*7+1]
  const a0=at.skin.clone(),b0=other.skin.clone()
  assert(a0.clone().applyQuaternion(d.frame.q).z<-.25)
  assert.equal(patches[2].load,0)
  step(20,16.3,19.6,4.9)
  const change=at.skin.distanceTo(a0)
  assert(change>1.1&&change<4.1,'localized pressure '+change)
  assert(other.skin.distanceTo(b0)<.25,'opposite side pressure')
  assert(wall.pressureAt(16.3,213)>3.3)
  assert(at.fascia.distanceTo(at.skin)>.7,'both layers collapsed together')
  peak=Math.max(peak,change)
  step(42)
  slow=Math.max(slow,at.skin.distanceTo(a0))
  assert(slow<.017,'failed to return '+slow)
  step(16,19.6,-35.1,5)
  assert(patches[3].load>.22&&patches[2].load<.061)
  step(8)
  assert(!patches[3].load)
 }
 console.log('OK abdomen and seat in four frames, peak response / residual',peak.toFixed(3),slow.toFixed(5))
 // Check the base wall chart at its real support height. The posterior
 // surface must lose all compressive load as soon as the gap is positive.
 resetCarrier()
 for(const k of [0,18,90]){
  d.z=k;step(24)
  for(const n of patches.slice(2))assert(k===0?n.load>.005:n.load===0)
 }
 const o=a.patient.organs
 a.render(t+=105)
 assert.deepEqual(organLibrary.filter((e,i)=>organBone(i)).map(e=>e[0]),['ribs','spine','pelvis','sacrum'])
 assert.deepEqual(organLibrary.filter(e=>e[2]==='盆腔').map(e=>e[0]),['bladder','uterus','rightOvary','leftOvary','rectum'])
 s.detail=true
 const g0=o.part('sacrum').geometry
 assert(g0.attributes.position.count>3200)
 for(const p of o.parts.slice(20)){
  const E=new Map(),g=p.geometry,I=g.index.array
  for(let j=0;j<I.length;j++){
   const u=I[j],v=I[j%3===2?j-2:j+1],k=Math.min(u,v)*g.attributes.position.count+Math.max(u,v)
   E.set(k,(E.get(k)||0)+(u<v?1:-1))
  }
  assert([...E.values()].every(v=>v===0),'open or inverted face on '+p.key)
 }
 console.log('OK original slots, separate rigid and deformable structures, oriented water-tight meshes')
}
