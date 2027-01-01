// node tests/continuity.cjs --facepull
// Exercise the forceps and the fitted surfaces, including the solver
// that interpolates a moving margin through the original scan.
{
 const p=a.patient,{precision:pr,face,dentition,eyes}=p
 const skull=dentition.mesh.parent,V=THREE.Vector3
 Object.assign(s,{health:100,mind:100,marks:[],detail:true,pain:0,loose:{},motion:false,coma:false})
 Object.assign(faceState,{stress:0,flinch:0,blink:0,jaw:0,breath:0,clench:0})
 reaction.strength=reaction.pull=0
 function draw(){
  p.update(1040,true);a.scene.updateMatrixWorld(true)
 }
 draw()
 const clean=face.relief.slice(),base=face.pull.slice()
 let peak=0,maxStep=0,count=0,rays=0
 const tris=[],F=g.index.array
 for(let i=0;i<g.drawRange.count&&i<F.length;i+=3){
  const a=F[i],b=F[i+1],c=F[i+2]
  if(face.zone[a]&&face.zone[b]&&face.zone[c])tris.push([a,b,c])
 }
 assert(tris.length>240)
 const vertex=i=>new V().fromBufferAttribute(position,i)
 // Independently intersect the atlas in the index buffer actually
 // submitted for rendering, without using the new margin sampler.
 function sampled(x,y){
  let hit=null,depth=-Infinity
  for(const [a,b,c] of tris){
   const x0=rest.getX(a),y0=rest.getY(a)
   const ux=rest.getX(b)-x0,uy=rest.getY(b)-y0,vx=rest.getX(c)-x0,vy=rest.getY(c)-y0
   const det=ux*vy-uy*vx
   if(Math.abs(det)<1e-7)continue
   const k=((x-x0)*vy-(y-y0)*vx)/det,l=((y-y0)*ux-(x-x0)*uy)/det
   if(Math.min(k,l,1-k-l)<-.0001)continue
   const v=vertex(a).multiplyScalar(1-k-l).addScaledVector(vertex(b),k).addScaledVector(vertex(c),l)
   v.applyMatrix4(p.mesh.matrixWorld)
   const h=skull.worldToLocal(v.clone()).z
   if(h>depth){hit=v;depth=h}
  }
  return hit
 }
 function inspect(strip){
  assert(strip.mesh.visible)
  const attrs=strip.mesh.geometry.attributes
  for(const name of ['position','color','normal'])assert(attrs[name].array.every(Number.isFinite))
  const I=strip.mesh.geometry.index.array
  let m=0
  for(let k=0;k<I.length;k++){
   const left=new V().fromBufferAttribute(attrs.position,I[k]),right=new V().fromBufferAttribute(attrs.position,I[k%3===2?k-2:k+1])
   m=Math.max(m,left.distanceTo(right))
  }
  assert(m<3.1,'stretched return '+strip.mesh.name+' '+m)
 }
 function section(x,eye){
  const o={}
  if(eye)lidSection(o,x,face)
  else lipSection(o,x,face.open,face.tension,face.lip,face.bite,face.bias,face.blank,face.lipPin)
  return o
 }
 // After the skin shader discards the centre, the actual scene geometry
 // must cover every sampled ray, even when the view sweeps to the side.
 function oralCoverage(){
  const {mesh,lining,vestibule}=dentition
  const parts=[lining.lip.mesh,lining.gum.mesh,mesh,vestibule.cavity,vestibule.tongue]
  const ray=new THREE.Raycaster(),pt=new V(),hits=[]
  for(const m of parts)m.geometry.computeBoundingSphere()
  for(const x of [-2.61,-1,.57,2.27,3.64]){
   const band=section(x,false)
   for(const fraction of [.21,.51,.79]){
    const y=lerp(band.upper,band.lower,fraction)
    if(Math.min(band.lower-y,y-band.upper)<.33)continue
    assert(face.margin(pt,x,y))
    pt.applyMatrix4(skull.matrixWorld)
    for(const angle of [-.95,0,.95]){
     const dir=new V(Math.sin(angle),0,-Math.cos(angle)).transformDirection(skull.matrixWorld)
     ray.set(pt.clone().addScaledVector(dir,-6),dir)
     hits.length=0
     for(const m of parts){
      THREE.Mesh.prototype.raycast.call(m,ray,hits)
      if(hits.length)break
     }
     assert(hits.length,'open vestibule '+[x,y,angle])
     rays++
    }
   }
  }
 }
 function checkLipTone(){
  const {lip,gum}=dentition.lining,version=face.mouthRevision
  const initial=lip.color.array.slice(),geometry=lip.position.array.slice()
  const gums=gum.color.array.slice(),glow=lip.mesh.material.emissive.clone()
  const C=THREE.Color,ref=new C(skinOriginal)
  const depth=9,channels=lip.color.itemSize
  // Switch colour without moving the jaw, including a custom cool colour
  // and reset. Only the exposed margin follows the scan all the way.
  for(const tone of ['#50332e','#738ecc','#fff0e4','']){
   s.skinTone=tone
   draw()
   assert.equal(face.mouthRevision,version)
   assert.deepEqual(lip.position.array,geometry)
   assert.deepEqual(gum.color.array,gums)
   const selected=new C(tone||skinOriginal)
   for(const [k,key] of ['r','g','b'].entries()){
    const gain=selected[key]/ref[key]
    assert(Math.abs(lip.mesh.material.emissive[key]-glow[key]*gain)<1e-6)
    for(let i=k;i<initial.length;i+=depth*channels){
     const ratio=j=>lip.color.array[i+channels*j]/initial[i+channels*j]
     assert(Math.abs(ratio(0)-gain)<1e-6)
     assert(Math.abs(ratio(4)-1)<=Math.abs(gain-1)+1e-6)
     if(Math.abs(gain-1)>.01)assert(Math.abs(ratio(4)-gain)>.001)
     assert.equal(ratio(depth-1),1)
    }
   }
   if(!tone)assert.deepEqual(lip.color.array,initial)
  }
  const {vertexShader,fragmentShader}=THREE.ShaderLib.phong
  const shader={vertexShader,fragmentShader,uniforms:{}}
  p.mesh.material.onBeforeCompile(shader,{})
  const {lipPaint,lipFinish}=shader.uniforms
  assert.equal(lipPaint.value.w,0)
  const dye=new C('#1531dd')
  s.lipstick=cleanLipstick({color:'#1531dd',amount:95,gloss:83})
  draw()
  assert(Math.abs(lipPaint.value.w-.95)<1e-6&&Math.abs(lipFinish.value-.83)<1e-6)
  assert.deepEqual(lipPaint.value.toArray().slice(0,3),dye.toArray())
  assert.deepEqual(lip.position.array,geometry)
  assert.deepEqual(gum.color.array,gums)
  for(let i=0;i<initial.length;i+=depth*channels){
   assert(lip.color.array[i]<initial[i]&&lip.color.array[i+2]>initial[i+2])
   for(let j=4*channels;j<depth*channels;j++)assert.equal(lip.color.array[i+j],initial[i+j])
  }
  const pigment=lip.color.array.slice()
  s.lipstick={...s.lipstick,gloss:0}
  draw()
  assert.equal(lipFinish.value,0)
  assert.deepEqual(lip.color.array,pigment)
  for(const shape of lipShapes){
   s.lipstick=cleanLipstick({...s.lipstick,shape:shape.id})
   draw()
   assert.deepEqual(shader.uniforms.lipCurve.value.toArray(),shape.curve)
   assert.deepEqual(shader.uniforms.lipEdge.value.toArray(),shape.edge)
   assert.deepEqual(lip.position.array,geometry)
   assert.deepEqual(gum.color.array,gums)
   if(shape.edge[0]<.95)assert.deepEqual(lip.color.array.slice(0,3),initial.slice(0,3))
  }
  s.lipstick=null
  draw()
  assert.equal(lipPaint.value.w,0)
  assert.deepEqual(lip.color.array,initial)
  assert.deepEqual(gum.color.array,gums)
 }
 function grip(x,eye,upper,baseBlink=0,missing=false){
  if(missing)eyes.parts[0].held=true
  faceState.blink=baseBlink;draw()
  const edge=upper?'upper':'lower',dir=upper?-1:1
  const initial=section(x,eye)[edge]
  const q={p:0,x:314+.956*x,y:60+.955*(initial+dir*.31-52),depthZ:eye?29:31}
  const op=pr.facial(q,true)
  assert.equal(op?.zone,eye?'lid':'mouth')
  assert.equal(op.upper,upper)
  pr.begin(op,q)
  const first=new V();pr.follow(op,first)
  let last=first
  for(const f of [.26,.54,.83,1]){
   const world=new V(.84*f,dir*7.4*f,2.8*f).applyQuaternion(skull.quaternion)
   world.y*=-1
   pr.move(world,0);draw()
   const now=section(x,eye)[edge],tip=new V()
   pr.follow(op,tip)
   const hit=sampled(x,now+dir*.15)
   assert(hit,'missing rendered edge '+[x,now])
   const error=hit.distanceTo(tip)
   peak=Math.max(peak,error);maxStep=Math.max(maxStep,tip.distanceTo(last));count++
   assert(error<.21,'detached point '+[x,eye,upper,error])
   assert((now-initial)*dir>0)
   last=tip
  }
  if(eye){
   inspect(eyes.lining)
   assert.equal(face.eyes[1-op.side],baseBlink)
   assert(!dentition.lining.lip.mesh.visible)
   assert(face.uniforms.lidPin.value.y>.99)
   assert(!face.eyes[op.side])
   assert.equal(eyes.parts[op.side].mesh.visible,!missing)
  }else{
   assert(dentition.mesh.visible&&dentition.vestibule.tongue.visible)
   inspect(dentition.lining.lip);inspect(dentition.lining.gum)
   if(x===.57){oralCoverage();checkLipTone()}
   assert(face.open>.60&&face.jaw<face.open*(upper?.1:.39))
   assert(!eyes.lining.mesh.visible)
  }
  pr.release(false);faceState.blink=0
  if(missing)eyes.parts[0].held=false
  draw()
  assert(!face.pincer&&!eyes.lining.mesh.visible&&!dentition.lining.lip.mesh.visible)
  assert.deepEqual(face.relief,clean)
  assert.deepEqual(face.pull,base)
 }
 for(const upper of [true,false]){
  for(const x of [.57,2.64,-1.77])grip(x,false,upper)
  for(const x of [-14.27,15.29,-17.77,12.25])grip(x,true,upper)
 }
 grip(-14.45,true,true,1)
 grip(-14.43,true,false,0,true)
 grip(-15.51,true,true,0,true)
 assert(!s.marks.length&&!Object.keys(s.loose).length)
 console.log('OK',count,'samples across both lids, lip rolls, gums and closed eye. Largest tip gap',peak.toFixed(3),'max step',maxStep.toFixed(2))
 console.log('OK',rays,'front and oblique oral rays, independent jaw, opposite eye, finite inward walls and restoration')
 console.log('OK upper and lower lip tone on a stationary jaw, untinted gums and deep lining, reset')
}
