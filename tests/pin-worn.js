// node tests/continuity.cjs --pin-worn
var renderArea={clientWidth:396},say=()=>{},log=()=>{},save=()=>{},sfx=()=>{}
wardrobeTitle=()=>{}
{
 avatar=a
 const {anchors:U,patient:{footwear:wear}}=a,V=THREE.Vector3
 Object.assign(s,{selected:12,footwear:barePair(),motion:true,pain:0,detail:true})
 const slot=wear.sides[0],data=s.footwear[0],point=new V()
 let time=1200
 function tick(n=1){
  for(let i=1;i<=n;i++){simulate();if(i%4===1||i===n)a.render(time+i*17)}
  time+=n*17;a.scene.updateMatrixWorld(true)
 }
 const grabAt=(item,hit)=>{
  const q={...item.mesh.userData.pick(hit),world:hit.point}
  const op=wear.find(q,item.kind==='shoe')
  assert(op?.kind==='attire')
  const h={op,origin:q,i:12,touch:true,scale:.8,moved:true,closure:1,roll:0}
  wear.begin(h)
  return h
 }
 function mounted(h){
  const d=U.capture(null,null,h)
  assert(d)
  assert(d.y>389&&d.y<585)
  wear.finish(h,true)
  assert(U.attach(d))
  const row=U.rows[0]
  const err=()=>{
   const {a,b,c,u,v,w}=row.data.stitch||{}
   const item=row.obj?wear.loose.live.get(row.obj.key).item:h.op.item
   const m=item.mesh
   const A=m.geometry.attributes.position.array
   const k=row.obj?[a/3,b/3,c/3,u,v,w]:d.stitch
   const loc=new V()
   for(let i=0;i<3;i++)loc.addScaledVector(point.fromArray(A,3*k[i]),k[i+3])
   if(row.obj)loc.applyQuaternion(row.obj.q).add(row.obj.pos)
   else loc.applyMatrix4(m.matrix)
   return loc.distanceTo(row.target)
  }
  const readings=[]
  for(const n of [1,8,16,32,60]){tick(n);readings.push(+err().toFixed(2))}
  console.log('anchored',row.data.kind,row.edge?.b?.by,readings)
  assert(U.rows[0]===row&&readings.every(x=>x<4)&&readings.at(-1)<.22)
  U.clear()
  tick(24)
  return row
 }
 function pull(amount){
  const item=slot.sock,g=item.mesh.geometry
  const [a,b,c]=g.index.array
  const q=new V()
  for(const j of [a,b,c])q.addScaledVector(point.fromArray(item.pos,3*j),1/3)
  const h=grabAt(item,{face:{a,b,c},point:item.mesh.localToWorld(q)})
  const {path}=wear.hold,motion=new V()
  for(let i=0;i<amount*path.length;i+=2){
   const k=clamp(Math.round(wear.hold.arc*.25),0,path.dirs.length-1)
   motion.addScaledVector(path.dirs[k],2/path.scale[k])
   h.progress=wear.move(h,motion)[0]
  }
  tick(4)
  assert(amount>1?h.progress===1:h.progress>0&&h.progress<.35)
  return mounted(h)
 }
 Object.assign(data,{sock:'long',sockTone:1})
 tick(55)
 assert.equal(pull(.15).data.kind,'attire')
 assert.equal(pull(1.12).data.kind,'prop')
 Object.assign(data,{shoe:'sneakers',sock:'short'})
 tick(25)
 const shoe=slot.shoe,ray=new THREE.Raycaster()
 const seed=new V(-2,31,3).applyMatrix4(shoe.mesh.matrixWorld)
 ray.set(seed.add(new V(0,0,160)),new V(0,0,-1))
 const h=grabAt(shoe,ray.intersectObject(shoe.mesh,false)[0])
 h.progress=wear.move(h,new V(10,-4,0))[0]
 tick(4)
 assert.equal(mounted(h).data.kind,'attire')
 console.log('OK fitted shoe, rolled cuff and handoff to a separate cloth')
}
