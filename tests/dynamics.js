// Mechanical checks for extraction, cancellation and detached motion.
// Loaded in the same scope as the live rig, never in the shipped page.
{
 const {loose,patient}=a,{eyes,face}=patient,V=THREE.Vector3
 const skull=eyes.parts[0].mesh.parent
 Object.assign(s,{health:100,mind:100,pain:0,coma:false,marks:[],loose:{}})
 Object.assign(faceState,{blink:0,clench:0,flinch:0,jaw:0,stress:0})
 grab=null;reaction.pull=0;gaze.x=gaze.y=0
 a.render(900)
 let peak=0,tests=0
 for(const part of eyes.parts)for(const pose of [[0,0,0],[.25,-.51,.18],[-.32,.72,-.37],[.45,1.13,.38]]){
  skull.rotation.set(...pose,'ZXY')
  const anchor=part.center.clone().addScaledVector(part.axis,part.radius)
  anchor.applyQuaternion(skull.quaternion).add(skull.position);anchor.y=-anchor.y
  for(const [dx,dy] of [[24,0],[-24,0],[0,20],[0,-22],[19,-14]]){
   const baseline=JSON.stringify(s)
   const op={kind:'part',part},item=loose.begin(op,anchor)
   const h=loose.held,g=h.guide,dest=new V(),offset=new V()
   let last=0
   for(let i=0;i<=36;i++){
    const f=i/36
    loose.move(op,dest.set(dx*f,-dy*f,25*f*f*(3-2*f)),0,f,dx>=0?1:-1,offset)
    if(!i)continue
    const u=item.p.clone().sub(g.center),advance=u.dot(g.n)
    const side=u.addScaledVector(g.n,-advance).length()
    if(f<=.56){
     assert(advance>=last-.02)
     assert(side<2.96,'Premature side escape at '+f)
     peak=Math.max(peak,side)
    }
    last=advance
    assert(Number.isFinite(side+advance+part.socket.z))
    assert(part.socket.z>=0&&part.socket.z<=1&&Math.abs(item.mesh.quaternion.length()-1)<1e-6)
    const point=g.grip.clone().multiply(item.mesh.scale).applyQuaternion(item.mesh.quaternion).add(item.p)
    point.y=-point.y
    assert(point.distanceTo(anchor.clone().add(offset))<.001,'Forceps lost grip')
    if(i===15){
     assert(part.socket.z>.9)
     // Rotate the skull with the pointer still. The held centre
     // remains in the new socket, not the previous world-space one.
     skull.rotateX(.17);loose.alignGrip()
     const delta=item.p.clone().sub(g.center)
     assert(delta.addScaledVector(g.n,-delta.dot(g.n)).length()<2.92)
     skull.rotateX(-.17);loose.alignGrip()
    }
   }
   assert(g.exit>.998&&part.socket.z===0)
   loose.move(op,dest.set(dx*.34,-dy*.34,6),0,.34,-1,offset)
   assert(g.exit===0&&part.socket.z>.78)
   eyes.update(false);face.update()
   assert(!part.mesh.visible&&item.mesh.visible)
   assert(face.eyes[part.index]<.01)
   loose.release(false);eyes.update(false);face.update()
   assert(part.mesh.visible&&!item.mesh.visible&&!part.held)
   assert(part.socket.lengthSq()===0&&JSON.stringify(s)===baseline)
   tests++
  }
 }
 a.render(940)
 console.log('OK ',tests,'left/right orbital sweeps, moving head, forceps alignment and rollback. Early lateral maximum',peak.toFixed(3))
}

{
 const {loose,patient}=a,{organs}=patient,V=THREE.Vector3
 const mood=s.motion,look=s.outfit
 s.outfit='gym';s.marks=[];s.loose={};s.motion=false
 organs.ensure()
 for(let i=0;i<4;i++)simulate()
 a.render(2210)
 let time=2400
 const advance=n=>{for(let i=0;i<n;i++)loose.update(time+=16.667,false)}
 let peak=0,count=0
 for(const part of organs.parts.filter(p=>!organBone(p.index))){
  const op={kind:'part',part}
  let b=loose.begin(op)
  const anchor=b.p.clone()
  // An off-axis material point, converted to scene coordinates.
  const grip=b.bounds.reduce((p,q)=>p.x>q.x?p:q)
  anchor.add(grip.clone().multiply(b.mesh.scale).applyQuaternion(b.mesh.quaternion))
  anchor.y*=-1
  loose.release(false)
  b=loose.begin(op,anchor)
  const h=loose.held.sling
  assert(h)
  const dest=new V(135-b.p.x,b.p.y-490,92-b.p.z),tip=new V()
  loose.move(op,dest,0,1,1,tip)
  const arc=()=>-h.arm.clone().normalize().applyQuaternion(b.mesh.quaternion).z
  for(let i=0;i<120;i++){
   advance(1)
   const grab=h.grip.clone().multiply(b.mesh.scale).applyQuaternion(b.mesh.quaternion).add(b.p)
   peak=Math.max(peak,grab.distanceTo(h.target))
  }
  assert(arc()>.99,part.key+' not hanging under the grip')
  loose.release(true)
  const com=()=>b.com.clone().add(b.p)
  let pos=com()
  advance(1)
  assert(Math.abs(pos.z-com().z-.504)<.01)
  let strain=0
  for(let j=0;j<175;j++){advance(1);strain=Math.max(strain,b.compression)}
  assert(b.rest&&com().z< -115&&Math.abs(b.p.z+b.bottom-wardFloorZ)<.2)
  assert(strain<=b.soft&&strain>b.compression&&b.compression>0,part.key+' strain')
  count++
  loose.restore(part.key)
  advance(1)
 }
 assert(peak<.001)
 assert.equal(count,22)
 console.log('OK  22 contact pivots, gravity at centre of mass, compression and recovery')
 // Check a stationary pair separately from the crowded drop test. The
 // upper body has to wake as soon as the lower one is taken away.
 const place=(key,x=130,y=510)=>{
  const op={kind:'part',part:organs.part(key)},b=loose.begin(op)
  loose.move(op,new V(x-b.p.x,b.p.y-y,40-b.p.z),0,1,1)
  advance(40);loose.release(true);advance(175)
  assert(b.rest)
  return b
 }
 const base=place('liver'),up=place('rightKidney',base.p.x+base.com.x,base.p.y+base.com.y)
 assert(up.on===base.key&&up.p.z+up.bottom>wardFloorZ+15)
 const saved=JSON.stringify(s.loose)
 s.loose=JSON.parse(saved);advance(65)
 assert.equal(saved,JSON.stringify(s.loose))
 // Carrying the torso elsewhere should not wake a stationary floor stack.
 // Its upper piece still needs to wake immediately if support disappears.
 grab={n:trunk.upper,c:spine,spatial:true,height:179}
 advance(3)
 assert(base.rest&&up.rest&&JSON.stringify(s.loose)===saved,'unrelated grab disturbed stack')
 loose.restore(base.key);advance(2)
 grab=null
 assert(!up.rest&&up.velocity.z<-.45&&!up.on)
 advance(120)
 assert(up.rest&&Math.abs(up.p.z+up.bottom-wardFloorZ)<.2)
 loose.restore(up.key)
 console.log('OK  stacked support, reload and collapse after removal')
 s.motion=mood;s.outfit=look
}
