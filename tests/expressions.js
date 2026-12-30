// Executed against the real skull mesh and shader uniforms in continuity.cjs.
{
 const {face,dentition}=a.patient
 const f=faceState
 Object.assign(s,{marks:[],health:100,mind:100,pain:0,motion:true,coma:false})
 grab=null;reaction.strength=reaction.pull=0
 Object.assign(f,{stress:0,jaw:0,flinch:0,blink:0,breath:0,biteAge:Infinity,clench:0,biteForce:0,next:Infinity,started:0})
 for(const slow of [false,true]){
  const end=slow?6450:290
  let last=0,n=0,movingUp=false
  for(let i=0;i<end;i++){
   const v=blinkAt(i,slow)
   assert(v>=0&&v<=1)
   if(v===1)n++
   if(v<last)movingUp=true
   if(movingUp)assert(v<=last+1e-7)
   last=v
  }
  assert.equal(last,0)
  assert(slow?n>=3999&&n<=4001:n>=33&&n<=35)
 }
 // The long blink uses the measured pace. These fractions come from
 // independent positions of the upper lash in the supplied recording.
 for(const [ms,point] of [[250,.135],[417,.4],[583,.746],[750,.95],[1500,1],[4800,1],[5417,.64],[5792,.19],[6300,0]]){
  assert(Math.abs(blinkAt(ms,true)-point)<.012,'Lash motion at '+ms)
 }
 for(const hz of [8,12,15,18,24,30,60,90,120]){
  Object.assign(f,{started:0,sealed:false,next:Infinity})
  let peak=0
  for(let t=0;t<=416;t+=1000/hz){
   updateExpression(t,1000/hz)
   peak=Math.max(peak,f.blink)
  }
  assert.equal(peak,1)
  assert.equal(f.blink,0)
 }
 let last
 for(let i=0;i<=20;i++){
  face.update(i*.05)
  const V=face.relief
  assert.equal(face.eyes[0],face.eyes[1])
  assert.equal(face.uniforms.lids.value.x,face.eyes[0])
  let jump=0
  for(let j=0;j<V.length;j++){
   if(!face.zone[j])continue
   assert(Number.isFinite(V[j]+face.surfaceNormals[3*j+1]))
   if(last)jump=Math.max(jump,Math.abs(V[j]-last[j]))
  }
  assert(jump<1.37,'Step in lid deformation '+i+': '+jump)
  last=V.slice()
 }
 assert.equal(f.blink,0)
 console.log('OK  blink timing at nine refresh rates, held contact, 21 steps of lid geometry')
 const {mesh,crowns}=dentition
 const {position:teeth,normal:normals}=mesh.geometry.attributes
 assert.equal(crowns.length,16)
 function contact(){
  const upper=crowns.filter(c=>!c.lower&&c.side===1)
  const lower=crowns.filter(c=>c.lower&&c.side===1)
  const count=crowns[1].first-crowns[0].first,ring=count/7
  for(const arch of [upper,lower]){
   const x=c=>Array.from({length:ring*4},(_,k)=>teeth.getX(c.first+k))
   for(let j=1;j<arch.length;j++){
    const gap=Math.min(...x(arch[j]))-Math.max(...x(arch[j-1]))
    assert(gap>=-.001&&gap<.012,'Interproximal gap '+gap)
   }
  }
  const edge=c=>c.first+ring/4
  const t=edge(upper[0]),b=edge(lower[0])
  assert(Math.abs(teeth.getY(t)-teeth.getY(b))<.14)
  assert(teeth.getZ(t)>teeth.getZ(b))
  assert(normals.array.every(Number.isFinite))
 }
 for(const strength of [.01,.2,1]){
  f.clench=f.biteForce=0;f.jaw=.79
  braceJaw(strength,-1)
  for(let t=0;t<730;t+=16){
   updateExpression(2000+t,16)
   face.update();dentition.pose(null)
   if(t<=128){
    assert(mesh.visible&&f.clench>=.64)
    assert.equal(face.open,0)
    contact()
   }
  }
  assert(!mesh.visible&&!f.clench)
 }
 const live=JSON.stringify([f,s])
 face.update(1,true);dentition.pose(null)
 assert(mesh.visible&&face.bite===1&&face.open===0)
 contact()
 face.update(null);dentition.pose(null)
 assert(!mesh.visible&&!face.bite)
 assert.equal(JSON.stringify([f,s]),live)
 s.coma=true;braceJaw(1,1);updateExpression(2800,16);face.update()
 assert.equal(f.clench,0)
 assert(face.eyes.every(v=>v<.94))
 updateExpression(3640,16);face.update()
 assert(face.eyes.every(v=>v>.5&&v<.9)&&face.open>.15&&face.blank>.8)
 console.log('OK  clench and release, paired arch contact, preview isolation and passive lids')
}
