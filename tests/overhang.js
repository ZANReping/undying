// node tests/continuity.cjs --overhang. Test a real rotated carrier,
// including the socket tables, rendered seams and internal pick surfaces.
{
 const d=trunk.upper,V=THREE.Vector3,P=position.array,N=normal.array
 const sections=a.patient.sections,B=g.attributes.bindPoint.array
 const tick=n=>{for(let i=0;i<n;i++)simulate()}
 const at=(y,x=314,z=0)=>bodyPoint(new V(),d,x,y,z)
 const place=(x,y,turn,roll=0)=>{
  resetCarrier();Object.assign(d,{x,y,z:0})
  d.frame.q.setFromEuler(new THREE.Euler(0,roll*Math.PI/2,turn*Math.PI/2,'ZXY'))
  refreshFrame(d);d.frame.grounded=true
  // Place the entire rig as in the ledge test. Keeping the hands in
  // their previous world positions injects an impulse on each turn.
  for(const id of ids){
   const c=rig[id].main;c.resting=null
   for(const n of c.nodes){
    const p=bodyPoint(new V(),limbBase(id),n.bx,n.by,bindHeight(id,n))
    n.x=n.px=p.x;n.y=n.py=p.y;n.lift=n.prevLift=p.z-bindHeight(id,n)
    n.liftV=n.z=n.vz=0
   }
  }
  contactBounds()
 }
 s.motion=false;s.outfit='gym';s.detail=true;s.pain=0
 tick(46)
 s.marks=[{id:0,p:0,neck:true,cut:true,y:neckLine,x:314}]
 markRevision++;rebuildRig()
 let time=0
 function skin(){
  a.render(time+=250)
  assert(P.every(Number.isFinite)&&N.every(Number.isFinite))
  assert.equal(sections.stats.boundaries,0)
  const point=i=>new V().fromArray(P,3*i)
  for(const pc of sections.pieces)for(const edge of pc.loop){
   const rim=point(edge.rings[0].v)
   for(const link of edge.skin)assert(rim.distanceTo(point(link.v))<.0003,'rim separated')
  }
  for(const id of ids){
   const n=rig[id].main.nodes[0],r=bodyPoint(new V(),limbBase(id),n.bx,n.by,bindHeight(id,n))
   if(id<3){
    // Measure from the animated end of the clavicle. Still require
    // an exact attachment, including the depth of the chest frame.
    const {clavicle,bladeSlide,protraction}=rig[id].main
    assert(clavicle>=-.0551&&clavicle<=.42&&bladeSlide>=0&&bladeSlide<=11.4)
    assert(protraction>=0&&protraction<=9.2)
    const horizontal=32*Math.cos(clavicle)
    const x=side(id)*(bladeSlide+Math.sqrt(horizontal**2-protraction**2)-32)
    r.add(bodyVector(new V(),d,x,-32*Math.sin(clavicle),protraction,false,128))
   }
   const gap=r.distanceTo(new V(n.x,n.y,nodeHeight(id,n)))
   assert(gap<.03,'detached socket '+[id,gap])
  }
 }
 function measure(name,head=true){
  skin()
  const edge=d.frame.bow?.rotation
  assert(edge)
  let length=0,err=0,last=at(111)
  for(let i=1;i<=168;i++){
   const y=111+i,p=at(y)
   length+=p.distanceTo(last);last=p
   for(const sign of [-1,1]){
    const u=at(y+.31,314+30*sign,24*sign)
    const v=undoBody(new V(),d,u.x,u.y,u.z)
    err=Math.max(err,v.distanceTo(new V(314+30*sign,y+.31,24*sign)))
   }
  }
  const load=at(edge.pivot),free=at(head?128:278),support=at(head?258:134)
  const drop=load.z-free.z,angle=edge.angle
  console.log(name,'arc',length.toFixed(4),'inverse',err.toExponential(1),'drop',drop.toFixed(1),'support',support.z.toFixed(1),'angle',angle.toFixed(2))
  assert(Math.abs(length-168)<.009,'axial stretching')
  assert(err<.00001,'inverse pick')
  assert(drop>14&&angle>.58&&angle<1.32)
  assert(support.z> -3,'support below bed')
  return drop
 }
 place(126,110,1)
 tick(5);const mid=at(128).z
 tick(81)
 assert(measure('right edge')>56&&mid>at(128).z+16)
 const grid=d.frame.surface
 assert(grid.angle>1.1&&grid.low< -55,'support raster did not follow the bend')
 const prev=at(128)
 // measure() published the first tilted skin raster. Its correction and
 // the wrist capsule must share a single integration step.
 const wrist=rig[2].main.nodes[2]
 const before=nodeHeight(2,wrist)
 tick(1)
 const rise=nodeHeight(2,wrist)-before
 console.log('wrist step after delayed skin',rise.toFixed(3))
 assert(Math.abs(rise)<16,'late wrist correction '+rise)
 tick(17);assert(prev.distanceTo(at(128))<.02,'unstable shoulder')
 // The sleeve must form a continuous cap in the lateral view. Project
 // the actual indexed vertices onto the same camera as fit29 --gravity.
 const c=a.controls;c.reset(true);c.state.center.set(431,-304,-38)
 Object.assign(c.state,{distance:481,tilt:1.31,turn:0,roll:0});c.place()
 const v=new V(),crest=new Float64Array(21)
 // The hand can now slide off the rail. In that case the old fixed
 // horizontal strip was measuring empty pixels beside a hanging sleeve.
 // Keep the same 21 cuts, camera and clearance, measured along the actual
 // projected upper arm. Intersect edges so atlas density cannot hide a gap.
 const project=n=>new V(n.x,-n.y,nodeHeight(2,n)).project(c.camera)
 const [shoulder,elbow]=rig[2].main.nodes
 const pivot=project(shoulder),axis=project(elbow).sub(pivot)
 axis.z=0;axis.normalize()
 const screen=new Map()
 function coords(j){
  if(screen.has(j))return screen.get(j)
  v.fromArray(P,3*j);v.y*=-1;v.project(c.camera).sub(pivot)
  const x=356*(1+pivot.x+v.dot(axis)),y=356*(1-pivot.y+axis.y*v.x-axis.x*v.y)
  const point={x,y};screen.set(j,point)
  return point
 }
 for(let i=0;i<g.drawRange.count;i++){
  const j=g.index.array[i],id=sections.regionAt[j]
  if(id!==2&&id!==3||B[3*j+1]>172||B[3*j]<334)continue
  const a=coords(j),b=coords(g.index.array[i%3===2?i-2:i+1])
  if(a.x===b.x)continue
  const lo=Math.max(0,Math.ceil((Math.min(a.x,b.x)-466)/3))
  const hi=Math.min(crest.length-1,Math.floor((Math.max(a.x,b.x)-466)/3))
  for(let k=lo;k<=hi;k++)crest[k]=Math.max(crest[k],lerp(a.y,b.y,(466+3*k-a.x)/(b.x-a.x)))
 }
 const notch=500-Math.min(...crest)
 console.log('sleeve crest loss',notch.toFixed(1))
 assert(notch<14,'folded sleeve '+notch)
 const tissue=a.patient.tissue.patch,live=tissue.visible,organs=a.patient.organs
 organs.ensure();tissue.visible=true;organs.update(15,0,null,true);tissue.visible=live
 let probes=0
 for(const mesh of [...organs.linings,...organs.parts.map(r=>r.mesh)]){
  const pool=curvedInterior.get(mesh)
  if(!pool||pool.shape!==mesh.geometry)continue
  const p=mesh.geometry.attributes.position,q=pool.source.attributes.position
  assert.notEqual(p.array,q.array)
  for(let j=0;j<p.count;j+=127){
   const u=interiorPoint(mesh,new V().fromBufferAttribute(p,j))
   assert(u.distanceTo(new V().fromBufferAttribute(q,j))<.0001,'interior pick')
   probes++
  }
 }
 assert(probes>100,'no curved organ samples')
 console.log('OK curved lining and interior samples',probes)
 place(126,110,-1);tick(76);assert(measure('pelvis',false)>53)
 place(126,110,1,2);tick(76);assert(measure('inverted')>47)
 place(0,-177,0);tick(76);measure('head rail')
 const aRailHeight=simulation.fixtures.railHeight
 let gap=Infinity
 for(let y=138;y<205;y+=.5){
  const x=bodyRings.findIndex(r=>r[0]>y),a=bodyRings[x-1],b=bodyRings[x]
  const p=at(y,314,lerp(a[3]-a[2],b[3]-b[2],(y-a[0])/(b[0]-a[0]))-1)
  gap=Math.min(gap,p.z-aRailHeight(p.x,p.y))
 }
 console.log('rail gap',gap.toFixed(2))
 assert(Math.abs(gap)<2.5)
 // A cabinet intercepts a neighbouring part of the same edge. Use its
 // ordinary collision response and keep a smaller residual deflection.
 place(126,236,1);tick(78)
 assert(measure('cabinet')<64&&simulation.roomContacts>0)
 // Lifting off the edge releases the arc and resumes the suspended bow.
 const p=at(249)
 grab={c:spine,n:d,spatial:true,x:d.x,y:d.y,startX:d.x,startY:d.y,
  height:123,zero:d.z,roll:0,world:new V(p.x,-p.y,p.z)}
 tick(95)
 assert(!d.frame.bow?.rotation&&d.frame.bow.active&&d.z>110,'stale support arc')
 skin();grab=null
 place(0,0,0);tick(79);skin()
 assert(!d.frame.bow?.rotation)
 console.log('OK released edge and returned to bed')
 // A newly separated interval inherits the instantaneous curve, then
 // acquires its own contacts. Its box axes must follow the local row.
 place(126,110,1);tick(38)
 const sample=[118,144,176,193,218,246,260].map(y=>at(y))
 s.marks.push({...trunkSite({region:3,y:216}),p:4,cut:true,i:7})
 markRevision++;rebuildRig()
 for(const [j,y] of [118,144,176,193,218,246,260].entries()){
  const q=bodyPoint(new V(),bodyShift(y),314,y,0)
  assert(q.distanceTo(sample[j])<1e-6,'rebind discontinuity')
 }
 const part=pelvisShift()
 assert.notEqual(part.frame.bow?.rotation,d.frame.bow?.rotation)
 bandProxies(d)
 const b=d.frame.boxes[1],tangent=bodyVector(new V(),d,0,1,0,false,125)
 assert(b.basis&&new V().fromArray(b.basis,3).distanceTo(tangent)<.0001&&Math.abs(tangent.z)>.8)
 tick(42);skin()
 assert(!part.frame.bow?.rotation&&Number.isFinite(part.z))
 console.log('OK separation while flexed, collision axes and released support')
}
