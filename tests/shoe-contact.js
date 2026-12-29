// node tests/continuity.cjs --shoe-contact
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
 // Sample the real posed mesh, without using the pressure field to
 // estimate its own accuracy. Use the nearest skin normal to tell an
 // interior point from an exterior one, excluding grazing directions.
 const {normal}=g.attributes
 const {props}=a.ward,ref=new V(),v=new V(),q=new V(),M=new THREE.Matrix4(),unit=new V(1,1,1)
 function sample(id,item,prop){
  const {mesh}=item,{position:upper}=mesh.geometry.attributes
  const {contact}=wear.pattern(id)
  M.copy(mesh.matrix)
  if(prop)M.premultiply(new THREE.Matrix4().compose(prop.pos,prop.q,unit))
  const cells=new Map(),P=position.array,N=normal.array
  const hash=(x,y,z)=>x+512*(y+512*z)
  for(const k of contact){
   const h=hash(Math.floor(P[k]/7),Math.floor(P[k+1]/7),Math.floor(P[k+2]/7))
   if(!cells.has(h))cells.set(h,[])
   cells.get(h).push(k)
  }
  let seen=0,bad=0,peak=0
  for(let i=0;i<upper.count;i+=29){
   v.fromBufferAttribute(upper,i).applyMatrix4(M)
   const {x,y,z}=v
   assert(Number.isFinite(x+y+z))
   const h=hash(Math.floor(x/7),Math.floor(y/7),Math.floor(z/7))
   let distance=81,index=-1
   for(let l=-1;l<=1;l++)for(let m=-1;m<=1;m++)for(let n=-1;n<=1;n++){
    const data=cells.get(h+hash(l,m,n))
    if(data)for(const k of data){
     const ds=(P[k]-x)**2+(P[k+1]-y)**2+(P[k+2]-z)**2
     if(ds<distance){distance=ds;index=k}
    }
   }
   if(index>=0){
    const depth=q.fromArray(P,index).sub(v).dot(ref.fromArray(N,index))
    if(depth>.45*Math.sqrt(distance)){
     peak=Math.max(peak,depth)
     if(depth>3)bad++
    }
   }
   seen++
  }
  return [seen,bad,peak]
 }
 let i=0
 for(const key of Object.keys(shoeStyles)){
  const idx=i%2,id=idx+5,piece=s.footwear[idx],slot=wear.sides[idx],sign=idx?1:-1
  Object.assign(piece,{shoe:key,sock:'none',shoeTone:i++%4})
  tick();tick();tick()
  const item=slot.shoe,edge=rig[id].parts.at(-1).edges.at(-1),root=edge.a
  const grabAt=()=>press(idx,key==='boots'?new V(2,-76,0):new V(-2,48,12))
  const c=grabAt()
  let seen=0,bad=0,peak=0,maxKick=0,pressed=0,progress=0
  const ankle=()=>new V(root.x,root.y,nodeHeight(id,root))
  const pose=()=>{
   const old=ankle()
   tick()
   maxKick=Math.max(maxKick,old.distanceTo(ankle()))
  }
  for(let j=1;j<=36;j++){
   const k=Math.min(1,j/21)
   move(c,sign*108*k,28*k,67*k)
   pose()
   const {prop,contact}=wear.hold
   const current=prop?loose.live.get(prop.key).item:item
   if(prop?.fitting){
    assert(!!prop.ignore&&prop.held&&props.held===prop)
    const {weights,face}=contact,A=current.mesh.geometry.attributes.position.array
    v.fromArray(A,3*face.a).multiplyScalar(weights.x)
     .addScaledVector(ref.fromArray(A,3*face.b),weights.y)
     .addScaledVector(ref.fromArray(A,3*face.c),weights.z)
     .applyMatrix4(current.mesh.matrix)
    assert(v.distanceTo(prop.grasp)<.0001,'grip left the selected triangle')
    pressed=Math.max(pressed,prop.fitting.pressure)
    progress=Math.max(progress,prop.fitting.slide)
   }else if(prop)assert.equal(prop.ignore,null)
   if(!prop||prop.fitting){
    const [n,b,m]=sample(id,current,prop)
    seen+=n;bad+=b;peak=Math.max(peak,m)
   }
  }
  const p=wear.hold.prop
  assert(p&&!p.fitting&&!loose.occupied.size&&piece.shoe==='none')
  assert(pressed>.14&&progress>15)
  assert(maxKick<7.5,key+' pushed ankle '+maxKick)
  console.log(key,'sampled',seen,'deep',bad,'peak',peak.toFixed(2),'ankle max',maxKick.toFixed(2))
  assert(bad/seen<.012,key+' upper inside the sole')
  wear.finish(c,true)
  assert(!p.held&&!props.held)
  assert.deepEqual(item.mesh.geometry.attributes.position.array,item.mesh.geometry.attributes.leather.array)
  loose.clear()
  if(key==='boots'||key==='loafers'){
   piece.shoe=key;piece.sock='short'
   tick();tick()
   const undo=grabAt()
   move(undo,sign*84,22,51)
   pose();pose()
   const prop=wear.hold.prop
   assert(prop?.fitting)
   move(undo,0)
   for(let t=0;t<16;t++)simulate()
   wear.finish(undo,true)
   for(let t=0;t<12;t++)simulate()
   tick()
   assert.equal(piece.shoe,key)
   assert(!loose.live.size&&!loose.occupied.size&&!props.items.has(prop.key))
   // A fast swipe can arrive in the same physics step as the release.
   const fast=grabAt()
   move(fast,sign*140,34,97)
   wear.finish(fast,true)
   const row=s.floorWear[0]
   assert(row.seat&&piece.shoe==='none'&&piece.sock==='short')
   for(let j=0;j<3;j++)simulate()
   s.floorWear=JSON.parse(JSON.stringify(s.floorWear));loose.sync()
   assert.equal(loose.occupied.size,1)
   for(let j=0;j<42;j++)simulate()
   assert.equal(loose.occupied.size,0)
   assert(!s.floorWear[0].seat&&loose.live.size===1&&piece.shoe==='none')
   loose.clear();piece.sock='none'
   console.log('OK',key,'return stroke, quick release, reload mid-contact and detach')
  }
  for(let j=0;j<62;j++)simulate()
 }
}
