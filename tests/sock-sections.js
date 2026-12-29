// node tests/continuity.cjs --sock-sections
// Separate the fitted mesh, grab a cut edge, roll in either direction,
// and transfer just one patch to a sleeping, pickable cloth body.
{
 avatar=a
 const {footwear:wear}=a.patient,{loose}=wear,C=a.controls,T=THREE,V=T.Vector3
 Object.assign(globalThis,{renderArea:{clientWidth:390},reticle:{style:{}},save(){},sfx(){},say(){},log(){}})
 Object.assign(s,{motion:false,selected:12,detail:true,pain:0,loose:{},footwear:barePair()})
 for(const side of s.footwear)side.sock='long'
 let time=0
 const pose=()=>{a.render(time+=125);a.scene.updateMatrixWorld(true)}
 C.reset(true)
 for(let i=0;i<25;i++)simulate()
 pose()
 const item=wear.sides[0].sock,whole=item.mesh.geometry.drawRange.count
 function partition(ys){
  s.marks=ys.map(y=>({p:5,id:5,i:7,cut:true,...cutSite(5,y)}))
  markRevision++;rebuildRig();pose()
  for(const [j,c] of rig[5].parts.entries())for(const n of c.nodes){
   n.px=n.x=n.bx-j*86;n.py=n.y=n.by-j*36
   n.prevLift=n.lift=12
  }
  pose()
 }
 function measure(item,looseBand=false){
  const rows=new Set(),rim=new Set()
  assert.equal(item.mesh.children.length,1)
  for(const [l,m] of [item.mesh,...item.mesh.children].entries()){
   const g=m.geometry,mt=l?m.userData.partitions:item.partitions
   const p=g.attributes.position,ix=g.index.array
   let longest=0
   for(let j=0;j<Math.min(ix.length,g.drawRange.count);j+=3){
    for(let z=0;z<3;z++){
     const i=ix[j+z],n=ix[j+(z+1)%3]
     assert.equal(mt[i],mt[n],'edge crosses parts')
     const len=Math.hypot(p.getX(i)-p.getX(n),p.getY(i)-p.getY(n),p.getZ(i)-p.getZ(n))
     longest=Math.max(longest,len)
     ;(l?rim:rows).add(mt[i])
    }
   }
   assert(longest<(looseBand?24:l?9:15),'long edge '+[l,longest])
  }
  for(const b of rows)assert(rim.has(b),'missing rolled seam '+b)
  item.distanceView(true);assert(!item.mesh.children[0].visible)
  item.distanceView(false);assert(item.mesh.children[0].visible)
  return rows
 }
 for(const ys of [[440],[518],[542],[391,465,535],[401,431,484,524],[423,518]]){
  partition(ys)
  const parts=measure(item)
  assert(parts.has(ys.length)&&parts.size>=2)
  // A subpixel miss at a sloping cut edge should land on the same
  // fragment, and should never pick its neighbour through the opening.
  for(const k of parts){
   const b=item.bands[k],chain=rig[5].parts[k]
   let found=false
   for(let j=0;j<b.runs.length;j+=3){
    const [column,from,to]=b.runs.subarray(j,j+3)
    const index=(k?from:to)*b.start.length+column
    const world=item.mesh.localToWorld(new V().fromArray(item.pos,3*index))
    const edge=item.edgeHit(world,.01,chain)
    if(!edge)continue
    assert.equal(item.partitions[edge.face.a],k)
    assert(Number.isFinite(item.grabPoint(edge).d))
    assert(!item.edgeHit(world,.01,rig[5].parts[k?0:1]))
    found=true;break
   }
   assert(found,'could not grip cut edge '+[ys,k])
  }
 }
 const stationary=wear.sides[1].sock.pos.slice()
 function drag(part,amount,keep=true,back=false){
  const g=item.mesh.geometry,ix=g.index.array,b=item.bands[part]
  let pick
  for(let j=0;j<g.drawRange.count;j+=3){
   if(item.partitions[ix[j]]!==part)continue
   const ids=Array.from(ix.subarray(j,j+3)),p=new V()
   for(const i of ids)p.add(new V().fromArray(item.pos,3*i))
   const point=item.mesh.localToWorld(p.multiplyScalar(1/3))
   const q={...item.mesh.userData.pick({point,face:{a:ids[0],b:ids[1],c:ids[2]}}),world:point}
   if(Number.isFinite(q.needle.d)&&q.needle.weights?.length()<1){pick=q;if(!back)break}
  }
  assert(pick,'missing pick '+part)
  const op=wear.find(pick,false)
  assert(op.section===b&&!op.blocked)
  const c={op,origin:pick,i:12,touch:true,scale:.8,moved:true,closure:1,roll:0}
  wear.begin(c)
  const h=wear.hold,total=h.path.length
  const motion=new V(),start=item.pos.slice()
  for(let i=0;i<Math.abs(amount)*total;i+=2){
   const d=back?total-h.arc:h.arc
   const k=clamp(Math.round(d*.25),0,h.path.dirs.length-1)
   motion.addScaledVector(h.path.dirs[k],2*Math.sign(amount)*(back?-1:1)/h.path.scale[k])
   c.progress=wear.move(c,motion)[0]
  }
  pose()
  let same=0,local=0
  for(let i=0;i<item.partitions.length;i++){
   const d=Math.abs(item.pos[3*i+1]-start[3*i+1])
   if(item.partitions[i]===part)local=Math.max(local,d)
   else same=Math.max(same,d)
  }
  assert(local>.72&&same<.015,'motion leaked outside the patch '+[local,same])
  assert.deepEqual(stationary,wear.sides[1].sock.pos)
  assert.equal(!!h.reverse,back)
  wear.finish(c,keep);pose()
  return c.progress
 }
 const halfway=drag(1,.33,true,true)
 assert(halfway>.29&&halfway<.4)
 const first=item.pos.slice(),progress=item.bands[1].progress
 assert(progress<0&&Math.abs(progress+halfway)<.001)
 s.footwear=readPair(JSON.parse(JSON.stringify(s.footwear)))
 pose()
 assert.equal(item.bands[1].progress,progress)
 drag(1,.33,false,true)
 assert.equal(item.bands[1].progress,progress)
 assert(first.every((v,i)=>Math.abs(v-item.pos[i])<.002),'cancel changed the parked edge')
 assert.equal(drag(1,1.16,true,true),1)
 assert.deepEqual([...measure(item)],[0,2])
 assert.equal(loose.live.size,1)
 assert.equal(drag(2,1.15),1)
 assert.deepEqual([...measure(item)],[0])
 assert.equal(loose.live.size,2)
 const reload=JSON.parse(JSON.stringify(s.floorWear))
 s.floorWear=reload;loose.sync()
 assert.equal(loose.live.size,2,'restored only one part of one sock')
 for(const {p,item,row} of loose.live.values()){
  assert(item.mesh.userData.pinch&&p.mass>0&&Number.isFinite(p.pos.z))
  assert.deepEqual([...measure(item,true)],[row.band.part])
  console.log('released band',row.band.low,row.band.high,'at',p.pos.toArray().map(Math.round))
 }
 for(let i=0;i<190;i++)a.ward.props.tick()
 for(const {item,p} of loose.live.values()){
  assert(item.pos.every(Number.isFinite)&&p.pos.z<30)
  measure(item,true)
 }
 s.clinic={recycler:true}
 a.ward.station.sync()
 assert.equal(a.waste.numberReady(true),2)
 assert.equal(a.waste.sendAll(true),2)
 assert(!a.waste.takeBack())
 assert.equal(a.waste.takeBack(true),2)
 assert.equal(item.mesh.visible,true)
 loose.clear()
 s.footwear[0]=barePair()[0];s.footwear[0].sock='long'
 partition([])
 assert.equal(item.mesh.geometry.drawRange.count,whole)
 assert(!item.mesh.children.length)
 console.log('OK independent rolls, both directions, release, reload, gravity and replacement')
}
