// Run with node tests/continuity.cjs --footwear
{
 s.motion=true;s.detail=true;s.pain=0;s.footwear=barePair()
 const wear=a.patient.footwear,V=THREE.Vector3
 const point=new V(),ray=new THREE.Raycaster()
 // The normal on a UV seam can change sharply without opening the skin
 // under the cuff. Include the shin, ankle and raised instep.
 for(let i=0;i<98;i++)simulate()
 a.render(170)
 const bare=position.array.slice(),ix=g.index.array
 const anchor=new V(),p1=new V(),p2=new V(),winding=new V()
 function area(out,arr,k){
  anchor.fromArray(arr,3*ix[k])
  p1.fromArray(arr,3*ix[k+1]).sub(anchor)
  p2.fromArray(arr,3*ix[k+2]).sub(anchor)
  return out.crossVectors(p1,p2)
 }
 const faces=[]
 for(let k=0;k<g.drawRange.count;k+=3){
  if(a.patient.sections.regionAt[ix[k]]<5||g.attributes.bindPoint.getY(ix[k])<332)continue
  const n=area(new V(),bare,k)
  if(n.lengthSq()>1e-12)faces.push({n,k})
 }
 assert(faces.length>30000)
 for(let i=0;i<a.patient.vertexCount;i++){
  if(a.patient.sections.regionAt[i]<5||g.attributes.bindPoint.getY(i)<323)continue
  const p=Array.from(rest.array.subarray(3*i,3*i+3)).join('/')
  if(idsByPosition.has(p))seams.push([idsByPosition.get(p),i])
  else idsByPosition.set(p,i)
 }
 assert(seams.length>1100)
 // Include the previously failing crease above the rolled cuff, the
 // inner knee and the heel. Keep the reference pose fixed for all fits.
 const stages=[.328,...Array.from({length:31},(_,i)=>i/33)]
 for(const sock of ['long','white','black','short']){
  for(const p of s.footwear)p.sock=sock
  for(const peel of stages){
   for(const p of s.footwear)p.peel=peel
   a.render(190)
   for(const {n,k} of faces){
    const dot=area(winding,position.array,k).dot(n)
    if(!(dot>0&&dot*dot>=.16*winding.lengthSq()*n.lengthSq()))assert.fail('folded skin '+sock+' '+peel+' '+ix[k])
   }
   for(const [i,j] of seams)for(let k=0;k<3;k++){
    if(position.array[i*3+k]!==position.array[j*3+k])assert.fail('open UV seam '+sock+' '+peel+' '+i+' '+j)
   }
  }
 }
 s.footwear=barePair();a.render(470)
 console.log('OK',stages.length*4,'cuff fits on',seams.length,'seams and',faces.length,'triangles')
 // Compare the accelerated pick against Three's complete triangle walk,
 // including near misses in projection and the raised cuffs of the boots.
 let picks=0,checks=0
 const compare=(mesh,x,y)=>{
  ray.set(point.set(x,-y,128),new V(.08,-.03,-1).normalize())
  const expected=[],actual=[]
  THREE.Mesh.prototype.raycast.call(mesh,ray,expected)
  mesh.raycast(ray,actual)
  assert.equal(!!actual.length,!!expected.length)
  if(actual.length){
   const distance=Math.min(...expected.map(h=>h.distance))
   assert(Math.abs(actual[0].distance-distance)<1e-5)
   picks++
  }
  checks++
 }
 const counts=far=>{
  wear.distanceView(far)
  let n=0
  for(const f of wear.sides)for(const item of [f.shoe,f.sock]){
   const g=item.mesh.geometry,r=g.drawRange,A=g.attributes
   assert(Number.isFinite(r.count)&&r.start+r.count<=g.index.count)
   assert(A.position.array.every(Number.isFinite)&&A.normal.array.every(Number.isFinite))
   for(let j=r.start;j<r.start+r.count;j++)assert(g.index.array[j]<A.position.count)
   n+=r.count/3
  }
  return n
 }
 let time=0
 for(const [shoe,sock] of shoePairs){
  for(const f of s.footwear)Object.assign(f,{shoe,sock})
  a.render(time+=55)
  for(let i=0;i<117;i++)simulate()
  a.render(time+=2000);a.scene.updateMatrixWorld(true)
  const full=counts(false),low=counts(true)
  assert(low<full*.32);assert.equal(counts(false),full)
  const gaps=[]
  for(const slot of wear.sides){
   const {mesh}=slot.shoe,pos=mesh.geometry.attributes.position
   let gap=Infinity
   for(let j=0;j<pos.count;j++){
    point.fromBufferAttribute(pos,j).applyMatrix4(mesh.matrix)
    gap=Math.min(gap,point.z-footBed(point.x,point.y))
   }
   assert(gap>-3&&gap<2.2,shoe+' sole clearance '+gap)
   gaps.push(gap.toFixed(2))
   const x=slot.shoe.id===5?284:344
   for(const y of [394,427,459,506,531,544,561,582]){
    for(const dx of [-23,-13,-5,4,19])for(const item of [slot.shoe,slot.sock])compare(item.mesh,x+dx,y)
   }
  }
  console.log(shoe,sock,'triangles',full,low,'heel gaps',...gaps)
 }
 console.log(picks,'hits in',checks,'picker comparisons')
 assert(picks>80&&picks<checks)
 s.motion=false
 for(const p of s.footwear){p.sock='black';p.shoe='none'}
 a.render(time+=100);a.scene.updateMatrixWorld(true)
 for(const [i,f] of wear.sides.entries()){
  const x=i?337:291
  let contacts=0
  for(const y of [384,390,393,396,400,403,406,410]){
   for(let dx=-10;dx<=10;dx+=2){
    ray.set(point.set(x+dx,-y,52),new V(0,0,-1))
    const skin=ray.intersectObject(a.patient.mesh,false)[0]
    const cloth=ray.intersectObject(f.sock.mesh,false)[0]
    if(skin&&cloth){
     assert(skin.distance-cloth.distance>-.08,'Knee pierces sock '+[i,x+dx,y,skin.distance-cloth.distance])
     contacts++
    }
   }
  }
  assert(contacts>50)
 }
 const item=wear.sides[0].sock,geo=item.mesh.geometry,base=geo.drawRange.count
 s.footwear[0].wear.black=[[-68,0,10,.04],[-61,.1,11,-.07]]
 a.render(time+=100)
 assert(item.mesh.children.length===1&&geo.drawRange.count<base)
 const edge=item.mesh.children[0]
 assert(edge.geometry.attributes.position.array.every(Number.isFinite))
 item.distanceView(true);assert(geo.drawRange.start===0&&!edge.visible)
 item.distanceView(false);assert(edge.visible)
 // Grip and release an already frayed cuff many times. The same point
 // must agree with a fresh binding even after alternating other grips.
 const original=item.pos.slice(),shading=item.norm.slice(),fibres=edge.geometry.attributes.position.array.slice()
 const path={needle:{d:-59,angle:.21},axis:new V(.2,-.98,.07).normalize(),
  vector:new V(11,6,2),tool:12,roll:.2,peel:0}
 const fresh=makeStocking(THREE,5,wear.pattern(5),'black',s.footwear[0].wear.black,position.array)
 const version=geo.attributes.position.version
 item.update(null,null,true)
 assert.equal(geo.attributes.position.version,version,'Unchanged sock caused another vertex upload')
 for(const peel of [0,.08,.51,.99,.29,0]){
  path.peel=peel
  item.update(path,null,false)
  fresh.damage(s.footwear[0].wear.black)
  fresh.update(path,null,true)
  assert.deepEqual(item.pos,fresh.pos)
  assert.deepEqual(item.norm,fresh.norm)
  assert.deepEqual(edge.geometry.attributes.position.array,fresh.mesh.children[0].geometry.attributes.position.array)
 }
 item.update(null,null,false)
 assert.deepEqual(item.pos,original)
 assert.deepEqual(item.norm,shading)
 assert.deepEqual(edge.geometry.attributes.position.array,fibres)
 const refs=wear.pattern(5).refs,v=refs[refs.length-5],value=position.array[v]
 position.array[v]+=2
 const revision=geo.attributes.position.version
 item.update(null,null,true)
 assert(geo.attributes.position.version>revision,'Missed a changed toe anchor')
 position.array[v]=value
 item.update(null,null,true)
 assert.deepEqual(item.pos,original)
 fresh.dispose();fresh.mesh.geometry.dispose();fresh.mesh.material.dispose()
 console.log('OK independent sleep, toe refresh, frayed grip and release against a new fitting')
 delete s.footwear[0].wear.black
 a.render(time+=50)
 assert(!item.mesh.children.length&&geo.drawRange.count===base)
 // Split after dressing, separate only after topology has been cached.
 // No fabric edge may bridge the two stationary pieces.
 s.marks=[{p:5,id:5,y:443,x:287,r:15,i:7,cut:true}]
 markRevision++;rebuildRig();a.render(time+=50)
 for(const n of rig[5].parts.at(-1).nodes){n.x-=165;n.px-=165}
 a.render(time+=100)
 const p=geo.attributes.position
 let longest=0,min=500,max=0
 for(let i=0;i<geo.drawRange.count;i+=3){
  for(let h=0;h<3;h++){
   const x=p.getX(geo.index.array[i+h])
   min=Math.min(min,x);max=Math.max(max,x)
   longest=Math.max(longest,Math.abs(x-p.getX(geo.index.array[i+(h+1)%3])))
  }
 }
 assert(min<155&&max>274&&longest<14,JSON.stringify({min,max,longest}))
 s.marks=[];markRevision++;rebuildRig();a.render(time+=50)
 assert(geo.drawRange.count===base)
 console.log('OK knee envelope, local damage, repair and separated sections')
}
