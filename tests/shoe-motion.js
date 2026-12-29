// node tests/continuity.cjs --shoe-motion
// Provide only the four UI callbacks normally installed by game.js.
var renderArea={clientWidth:396},say=()=>{},log=()=>{},save=()=>{},sfx=()=>{}
wardrobeTitle=()=>{}
{
 const {footwear:wear}=a.patient,V=THREE.Vector3,{loose}=wear
 Object.assign(s,{footwear:barePair(),pain:0,detail:true,motion:true})
 const cast=new THREE.Raycaster(),point=new V(),up=new V(0,0,1)
 let t=1090
 function tick(dt=33.333){
  simulate();a.patient.update(t+=dt,true);a.scene.updateMatrixWorld(true)
 }
 for(let i=0;i<48;i++)simulate()
 const press=(idx,local)=>{
  const item=wear.sides[idx].shoe,world=local.clone().applyMatrix4(item.mesh.matrixWorld)
  // Exercise the real accelerated triangle picker and track its barycentric
  // grab point through a pivot and (in boots) a deforming shaft.
  cast.set(point.copy(world).addScaledVector(up,160),new V(0,0,-1))
  const hit=cast.intersectObject(item.mesh,false)[0]
  assert(hit,item.key+' pickup missed')
  const origin={...item.mesh.userData.pick(hit),world:hit.point}
  const op=wear.find(origin,true)
  const c={op,origin,touch:!idx,scale:.31,roll:0,moved:false,closure:1}
  wear.begin(c)
  assert(wear.follow(c,new V()).distanceTo(hit.point)<.0001)
  return c
 }
 function move(c,dx,dy=0,dz=0){
  c.moved=true
  const [u,msg]=wear.move(c,new V(dx,-dy,dz))
  c.progress=u
  assert(Number.isFinite(u)&&u>=0&&u<=1&&msg)
  return u
 }
 function check(item,c){
  assert(item.mesh.matrix.elements.every(Number.isFinite))
  const geo=item.mesh.geometry,{position:P}=geo.attributes,idx=geo.index.array
  let gap=Infinity,scale=0
  const p=new V()
  for(let i=0;i<P.count;i++){
   p.fromBufferAttribute(P,i).applyMatrix4(item.mesh.matrix)
   gap=Math.min(gap,p.z+30.5)
  }
  const A=P.array,B=geo.attributes.leather.array
  for(let i=0;i<geo.drawRange.count;i+=3){
   let x=3*idx[i+2]
   for(let j=0;j<3;j++){
    const y=3*idx[i+j]
    const dist=(P)=>(P[x]-P[y])**2+(P[x+1]-P[y+1])**2+(P[x+2]-P[y+2])**2
    scale=Math.max(scale,dist(A)/Math.max(.25,dist(B)))
    x=y
   }
  }
  assert(gap> -6.5,item.key+' floor penetration '+gap)
  assert(scale<20,item.key+' overstretched shaft '+Math.sqrt(scale))
 }
 const piece=s.footwear[0],first=wear.sides[0],props=a.ward.props
 Object.assign(piece,{shoe:'sneakers',sock:'short',sockTone:1})
 tick()
 const gripPoint=new V(-2,31,3)
 let c=press(0,gripPoint)
 assert.equal(move(c,0,-54),0)
 tick()
 assert.equal(wear.hold.peel,0)
 const part=move(c,13,5)
 assert(part>.15&&part<.6)
 for(let n=0;n<9;n++)tick(n%2?200:20)
 assert.equal(wear.hold.peel,part)
 check(first.shoe,c)
 wear.finish(c,true)
 for(let n=0;n<6;n++)tick()
 assert(!wear.moving&&first.shoe?.key==='sneakers'&&!loose.live.size)
 c=press(0,gripPoint)
 move(c,90,20)
 assert(wear.hold.prop===props.held&&props.held&&piece.shoe==='none')
 // The first foot load can arrive before the loose shoe has been stepped.
 const liner=props.held.fitting
 assert(liner&&liner.step===0&&liner.projected.length===liner.pads.length)
 tick();tick()
 assert(liner.projected.every(p=>p.every(Number.isFinite)),'invalid outsole projection')
 wear.finish(c,false);tick()
 assert(first.shoe?.key==='sneakers'&&!wear.moving&&!loose.live.size&&!props.held)
 console.log('OK backward pressure, partial resistance without auto slide, cancellation')
 let index=0
 for(const shoe of Object.keys(shoeStyles)){
  // Supply input time explicitly. A few hundred solver ticks can
  // otherwise elapse within one pointer sample on a fast test host.
  gripEventTime=1000+index*2000
  const idx=index++%2,id=idx+5,piece=s.footwear[idx],slot=wear.sides[idx]
  if(idx)s.footwear[0].shoe='none'
  Object.assign(piece,{shoe,sock:shoe==='boots'?'slouch':'long',shoeTone:(index-1)%4})
  tick()
  const item=slot.shoe,edge=rig[id].parts.at(-1).edges.at(-1)
  const c=press(idx,shoe==='boots'?new V(2,-76,0):new V(-2,48,12))
  const sign=idx?1:-1
  assert(move(c,sign*9,5)<1)
  assert(edge.peelLoad>0&&Math.abs(edge.peelRoll)>.001)
  tick()
  assert(item.step>0&&item.projected.some((v,j)=>v.some((x,k)=>Math.abs(item.pads[j][k]-x)>.04)))
  const buf=[],probe=position.array.slice()
  item.squeeze(probe,buf)
  let pressure=0
  for(let i=0;i<buf.length;i+=4){
   const v=buf[i]
   pressure=Math.max(pressure,Math.hypot(buf[i+1]-probe[v],buf[i+2]-probe[v+1],buf[i+3]-probe[v+2]))
  }
  assert(buf.length>100&&pressure>.015&&pressure<2.4,[item.key,buf.length,pressure])
  const old=item.mesh.matrix.clone()
  assert.equal(move(c,sign*93,0,73),1)
  const p=props.held
  assert(p&&p===wear.hold.prop&&p.held&&props.active.has(p))
  assert(p.fitting)
  assert.equal(p.chase,0)
  assert.equal(edge.peelLoad+edge.peelRoll+edge.peelFree,0)
  assert(!slot.shoe&&piece.shoe==='none'&&piece.sock!=='none')
  const [{row,item:out}]=loose.live.values()
  assert(row.key===shoe&&row.shoeTone===(index-1)%4&&row.id===id)
  const M=new THREE.Matrix4().compose(p.pos,p.q,new V(1,1,1)).multiply(out.mesh.matrix)
  assert(old.elements.every((v,i)=>Math.abs(v-M.elements[i])<.00001),'handoff jump')
  assert.deepEqual(item.mesh.geometry.attributes.position.array,item.mesh.geometry.attributes.leather.array)
  const follow=()=>{
   const point=wear.follow(c,new V())
   point.y*=-1
   const anchor=p.grasp.clone().applyQuaternion(p.q).add(p.pos)
   assert(anchor.distanceTo(point)<.00001)
   return point.distanceTo(p.goal)
  }
  for(let j=0;j<37;j++)props.tick()
  const gap=follow()
  assert(gap<2,shoe+' free grab drift '+gap)
  const at=p.pos.clone(),q=p.q.clone()
  gripEventTime+=620
  c.roll=.8;move(c,sign*138,39,115)
  for(let j=0;j<16;j++)props.tick()
  assert(at.distanceTo(p.pos)>35&&q.angleTo(p.q)>.6)
  gripEventTime+=128
  c.roll=1.16;move(c,sign*179,110,122);props.tick()
  assert(follow()>8)
  gripEventTime+=38
  wear.finish(c,true)
  gripEventTime=undefined
  assert(!p.held&&!props.held&&!wear.moving&&!p.fitting)
  assert.equal(p.chase,0)
  assert(p.velocity.length()>.005&&p.velocity.length()<=4.601)
  assert(p.spin.length()>.005&&p.spin.length()<.089)
  const height=p.pos.z,initial=p.pos.clone()
  for(let j=0;j<32;j++)props.tick()
  assert(p.pos.distanceTo(initial)>5&&p.pos.z<height,'no free fall')
  loose.clear()
  console.log('OK',shoe,'direct pickup, rotation, release, inertia and gravity')
 }
}
