// Run with node tests/continuity.cjs --loose-wear
{
 const {props,fixtures}=a.ward,wear=a.patient.footwear,V=THREE.Vector3
 const {loose}=wear
 const tick=n=>{while(n--)props.tick()}
 const inspect=(o)=>{
  const {p,item}=o,{mesh}=item,geo=mesh.geometry,P=geo.attributes.position
  const v=new V(),M=new THREE.Matrix4().compose(p.pos,p.q,new V(1,1,1)).multiply(mesh.matrix)
  let min=1e6,max=-1e6
  for(let i=0;i<P.count;i++){
   v.fromBufferAttribute(P,i).applyMatrix4(M)
   min=Math.min(min,v.z);max=Math.max(max,v.z)
  }
  assert(Number.isFinite(min+max))
  return [p.sleep,+(p.z0-wardFloorZ).toFixed(2),+(min-wardFloorZ).toFixed(2),+(max-min).toFixed(2)]
 }
 s.footwear=barePair();s.pain=0;s.detail=true
 for(let i=0;i<64;i++)simulate()
 let n=0
 for(const [shoe,sock] of shoePairs){
  const side=n%2,id=5+side,data=s.footwear[side]
  Object.assign(data,{shoe,sock})
  if(!n)data.wear[sock]=[[-57,.11,11,-.12]]
  a.render(500+40*n);a.scene.updateMatrixWorld(true)
  for(const kind of ['shoe','sock']){
   const item=wear.sides[side][kind],key=data[kind]
   const h={item,direct:kind==='shoe',peel:1,axis:new V(0,-1,.03),vector:new V(-50,0,5),roll:.17,tool:12,needle:{d:item.top,angle:0,ids:[0]}}
   if(kind==='shoe')item.detach(h)
   else item.update(h,null,false)
   data[kind]='none'
   const p=loose.drop(item,h),o=loose.live.get(p.key)
   assert(p&&o&&fixtures.owner(o.item.mesh)===p)
   if(kind==='shoe'){
    const M=new THREE.Matrix4().compose(p.pos,p.q,new V(1,1,1)).multiply(o.item.mesh.matrix)
    const err=Math.max(...M.elements.map((v,j)=>Math.abs(v-item.mesh.matrix.elements[j])))
    assert(err<.00001,'release jump '+err)
   }
   assert(!!props.active.has(p)&&!p.sleep)
   a.render(520+40*n)
   const old=p.pos.clone(),q=p.q.clone()
   props.begin(p,p.pos.clone())
   props.turn(new V(1,.5,.2).normalize(),1.35)
   props.move(-200,715,100)
   tick(90);props.release()
   assert(old.distanceTo(p.pos)>120)
   assert(p.pos.distanceTo(new V(-200,715,100))<.8)
   assert(Math.abs(p.q.angleTo(q)-1.35)<.01)
   tick(280)
   // Actual mesh clearance matters here. The bounding box includes empty
   // space above the instep and a conservative margin at the tip.
   const [sleep,,gap,size]=inspect(o)
   assert(sleep&&p.velocity.length()<.01&&p.spin.length()<.01)
   assert(gap>=-.31&&gap<.71&&size>6,p.label+' floor clearance '+gap)
   console.log(p.label,'floor clearance',gap)
   const pose=p.pos.clone(),saved=p.q.clone()
   s.floorWear=JSON.parse(JSON.stringify(s.floorWear))
   loose.sync()
   const r=loose.live.get(p.key)
   assert.equal(loose.live.size,1)
   assert(pose.distanceTo(r.p.pos)<.0001&&saved.angleTo(r.p.q)<.0001,'restore')
   assert.equal(r.item.mesh.children.length,item.kind==='sock'&&!n?1:0)
   data[kind]=key
   loose.sync()
   assert.equal(loose.live.size,0)
   data[kind]='none'
  }
  n++
 }
 console.log('OK detach, rotate, drop, reload and redress, both sides')
 const data=s.footwear[0]
 Object.assign(data,{sock:'white',shoe:'loafers'})
 s.marks=[{p:5,id:5,y:443,x:287,r:15,i:7,cut:true}]
 markRevision++;rebuildRig();a.render(880)
 const slot=wear.sides[0],part=rig[5].parts.at(-1),mesh=slot.sock.mesh
 const total=mesh.geometry.drawRange.count
 assert(slot.shoe&&total>0&&slot.sock.partitions)
 part.gone=true
 a.render(920)
 assert(!slot.shoe&&mesh.geometry.drawRange.count<total&&mesh.visible)
 const idx=mesh.geometry.index.array
 for(let j=0;j<mesh.geometry.drawRange.count;j++)assert.equal(slot.sock.partitions[idx[j]],0)
 part.gone=false;s.marks=[];markRevision++;rebuildRig();a.render(960)
 assert(slot.shoe&&mesh.geometry.drawRange.count>=total)
 const previous=readPair(s.footwear)
 data.shoe=data.sock='none'
 loose.fromCloset(previous);a.render(1000)
 assert.equal(loose.live.size,2)
 const removed=Array.from(loose.live.values(),item=>item.p)
 for(const p of removed){
  assert(wear.discard(p)&&!wear.discard(p))
  assert(!props.items.has(p.key)&&!props.active.has(p)&&!p.group.parent)
 }
 assert(!s.floorWear?.length&&!loose.live.size)
 a.render(1040)
 assert(!slot.shoe&&!slot.sock&&!loose.live.size)
 console.log('OK discard, hide affected garment sections, then restore')
 s.footwear=barePair()
 s.footwear[0].sock='black'
 s.motion=true;s.detail=true;s.pain=0
 const ray=new THREE.Raycaster()
 // Probe the exposed toe area from four directions. Ignore the cuff
 // opening where the underlying leg is intentionally visible.
 const {start,end,points}=a.patient.feet
 const u=new V(),b=new V()
 const axes=[new V(0,0,1),new V(-1,0,0),new V(1,0,0),new V(0,0,-1)]
 let clock=1460,samples=0
 for(let i=0;i<80;i++)simulate()
 for(const raised of [false,true]){
  if(raised){
   const c=rig[5].main,edge=c.edges[1],n=edge.b
   grab={c,edge,n,k:1,x:283,y:350,raise:125,roll:.44,startX:n.x,startY:n.y}
   for(let i=0;i<84;i++)simulate()
  }
  for(const peel of [0,.51,.78,.812,.825,.83]){
   s.footwear[0].peel=peel
   a.render(clock+=50);a.scene.updateMatrixWorld(true)
   const item=wear.sides[0].sock
   for(const far of [false,true]){
    item.distanceView(far)
    let checked=0,miss=0
    for(let i=start;i<end;i+=47){
     if(a.patient.sections.regionAt[i]!==5)continue
     const j=(i-start)*3,d=sockCourse(points[j+1],points[j+2],points[j])
     if(d<Math.max(2,item.top+peel*(item.end-item.top+11)+14))continue
     u.fromBufferAttribute(position,i);u.y*=-1
     for(const dir of axes){
      ray.set(b.copy(u).addScaledVector(dir,-64),dir)
      const result=[]
      item.mesh.raycast(ray,result)
      if(!result.length||result[0].distance>64.02)miss++
      checked++
     }
    }
    assert(checked>320&&!miss,JSON.stringify({raised,peel,far,checked,miss}))
    samples+=checked
   }
  }
 }
 grab=null
 console.log('OK',samples,'toe rays through intact and partially removed stockings')
}
