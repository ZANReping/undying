// node tests/continuity.cjs --axial. Exercise support changes in the
// fixed-step solver and measure the indexed skin, not a camera projection.
{
 const T=trunk.upper,V=THREE.Vector3,sec=a.patient.sections
 const P=position.array,N=normal.array,B=g.attributes.bindPoint.array
 const near=(u,v,e,label)=>assert(Math.abs(u-v)<e,label+' '+u+' / '+v)
 const tick=n=>{for(let i=0;i<n;i++)simulate()}
 const at=(d,y)=>bodyPoint(new V(),d,314,y,0)
 function grip(d,y,height){
  const p=at(d,y)
  grab={n:d,c:spine,spatial:true,x:d.x,y:d.y,startX:d.x,startY:d.y,zero:d.z,roll:0,
   height,world:new V(p.x,-p.y,p.z)}
 }
 const point=i=>new V().fromArray(P,3*i)
 let drawn=0
 function checkMesh(){
  a.render(++drawn*60)
  assert(P.every(Number.isFinite)&&N.every(Number.isFinite))
  assert.equal(sec.stats.boundaries,0)
  for(const pc of sec.pieces)for(const edge of pc.loop){
   const rim=point(edge.rings[0].v)
   for(const link of edge.skin)assert(rim.distanceTo(point(link.v))<.0002,'rim opened')
  }
  for(const d of trunk.bands){
   for(let j=0;j<=14;j++){
    const y=lerp(d.frame.lo,d.frame.hi,j/14)
    const p=bodyPoint(new V(),d,291,y,14)
    const q=undoBody(new V(),d,p.x,p.y,p.z)
    assert(q.distanceTo(new V(291,y,14))<1e-7,'pick inverse')
   }
  }
  // Monitor both sides of the collar, including the fitted zipper.
  if(neckJoint.mark||dressFit(s.outfit).blouse)return
  const F=g.index.array
  let n=0,area=Infinity,dot=1
  for(let k=0;k<g.drawRange.count;k+=3){
   const i=F[k],j=F[k+1],l=F[k+2],r=sec.regionAt
   if(B[3*i+1]<89||B[3*i+1]>117)continue
   if(!(r[i]===0||r[j]===0||r[l]===0)||!(r[i]===3||r[j]===3||r[l]===3))continue
   const u=new V().fromArray(N,3*i),v=new V().fromArray(N,3*j),w=new V().fromArray(N,3*l)
   dot=Math.min(dot,u.dot(v),v.dot(w),u.dot(w))
   const p=point(i)
   area=Math.min(area,point(j).sub(p).cross(point(l).sub(p)).length());n++
  }
  assert(n>170&&area>.01&&dot>.63,'collar area / normal dot / count '+[area,dot,n])
  return dot
 }
 function skull(){
  const p={...headPose()},r=headPose(false,true)
  const centre=bodyPoint(new V(),T,spine.neck.x,spine.neck.y,c7Z)
  const v=new V(),u=new V()
  placeHeadPoint(v,p,0,atlasY,atlasZ);placeHeadPoint(u,r,0,atlasY,atlasZ)
  const bend=spine.head.cervical?.nod||0
  near(v.distanceTo(centre),u.distanceTo(centre)*cervicalSpan(bend),.00001,'C7 to occiput')
  return {drop:r.z-p.z,gap:skullGap(p),z:p.z,side:Math.hypot(p.x-r.x,p.y-r.y)}
 }
 function root(id){
  const node=rig[id].main.nodes[0],d=limbBase(id)
  const p=bodyPoint(new V(),d,node.bx,node.by,bindHeight(id,node))
  // The mobile scapula can advance up to six units when an elevated
  // elbow pulls forward. The clavicle still fixes both planar axes.
  const h=nodeHeight(id,node)
  if(id<3&&!turned(d)&&!dressFit(s.outfit).blouse)p.z+=clamp(h-p.z,0,6)
  return p.distanceTo(new V(node.x,node.y,h))
 }
 s.pain=0;s.motion=true
 tick(16);checkMesh()
 const neutral=skull()
 near(neutral.drop,0,.001,'supported')
 grip(T,255,68);tick(48);checkMesh()
 near(grab.axialY,255,.0001,'grip material coordinate')
 const v=skull(),bow=at(T,258).z-at(T,134).z
 assert(bow>16&&bow<44&&v.drop>7&&v.drop<16&&v.gap>1,'suspended '+[v.drop,v.gap,bow])
 for(const id of ids)assert(root(id)<.01,'floating socket '+id)
 grab=null
 let h=v.z,up=0,gap=Infinity
 for(let i=0;i<38;i++){
  simulate()
  const p=skull()
  up=Math.max(up,p.z-h);gap=Math.min(gap,p.gap);h=p.z
 }
 assert(gap> -1&&up<1,'bounce or penetration '+[up,gap])
 near(h,neutral.z,.01,'resettled on pillow')
 assert(!articulated(T))
 console.log('OK held pelvis, shoulder drop',bow.toFixed(2),'head drop',v.drop.toFixed(2),'landing rebound',up.toFixed(3))
 const head=spine.head
 grab={n:head,c:spine,x:314,y:56,startX:314,startY:56,zero:0,roll:0,spatial:true,height:128}
 tick(32);checkMesh()
 const lifted=skull()
 assert(lifted.drop< -12&&lifted.drop> -17,'head lift '+lifted.drop)
 grab=null;tick(45)
 near(skull().z,neutral.z,.02,'head release')
 console.log('OK bounded head grip and pillow release',lifted.drop.toFixed(2))
 // Isolate each roll at the same height. The same world gravity must
 // bend towards the floor, including on the side and face down.
 s.outfit=dressKey('gym','sailor')
 for(const angle of [0,Math.PI/2,-Math.PI/2,Math.PI]){
  T.frame.q.setFromAxisAngle(new V(0,1,0),angle);refreshFrame(T)
  grip(T,134,72);tick(48);checkMesh()
  const p=skull(),drop=at(T,134).z-at(T,258).z
  assert(p.drop>8&&p.drop<16&&p.side<6&&drop>15&&drop<42,[angle,p.drop,p.side,drop])
  for(const id of [5,6])assert(root(id)<.01,'hip '+id)
  // Reusing final world-space feet as if they were local rows would
  // accumulate another copy of the hip deflection on each render.
  const snapshot=P.slice()
  checkMesh()
  let peak=0
  for(let i=0;i<g.drawRange.count;i++){
   const v=g.index.array[i],k=3*v
   if(sec.regionAt[v]>=5&&B[k+1]>518)
    peak=Math.max(peak,Math.hypot(P[k]-snapshot[k],P[k+1]-snapshot[k+1],P[k+2]-snapshot[k+2]))
  }
  assert(peak<.01,'repeated foot translation '+peak)
  console.log('OK roll',angle.toFixed(2),'head / hips',p.drop.toFixed(2),drop.toFixed(2))
 }
 // Split an already flexed carrier. Neither half should jump when the
 // material pivot changes, and subsequent loads must remain independent.
 const before=[144,181,223,253].map(y=>at(T,y))
 s.marks=[{...trunkSite({region:3,y:201}),p:4,cut:true,i:7}]
 markRevision++;rebuildRig()
 for(const [j,y] of [144,181,223,253].entries())
  assert(at(bodyShift(y),y).distanceTo(before[j])<1e-6,'rebind jump')
 const d=pelvisShift()
 assert.notEqual(d.frame.bow,T.frame.bow)
 s.outfit='gym';grab=null;tick(65);checkMesh()
 grip(d,254,108);tick(45);checkMesh()
 assert(d.z>T.z+36&&Math.abs(at(d,258).z-at(d,208).z)>.5,'lower section')
 const saved={...headPose()}
 s.marks.push({id:0,p:0,cut:true,neck:true,r:11.8,y:neckLine,x:314,dir:1})
 markRevision++;rebuildRig()
 assert(!spine.head.cervical)
 near(headPose().z,saved.z,.001,'neck release')
 grab=null;tick(35);checkMesh()
 console.log('OK independent supports, continuous rebind, detached head and closed rims')

 // A distal separation enables free body travel. Move the shoulders
 // past the end of the mattress, leaving the pelvis supported.
 s.marks=[{id:1,p:1,y:263,r:7,cut:true,i:7}]
 markRevision++;rebuildRig();resetCarrier()
 // Use a slightly longer overhang here. The end rail now supports
 // the upper back higher than the sheet. Measure the skull drop along
 // the gravity component perpendicular to the tilted shoulder.
 T.y=-180;T.frame.grounded=true
 tick(45);checkMesh()
 const rim=at(T,187),free=skull(),line=bodyVector(new V(),T,0,1,0,false,128)
 const component=(Math.sqrt(1-line.z*line.z)+.19*line.z)**2
 assert(rim.z-at(T,134).z>20&&Math.abs(at(T,278).z)<1.5,'overhanging shoulders '+[rim.z,at(T,134).z,at(T,278).z])
 assert(free.drop>11*component&&free.drop<18*component,'head load along sloping back '+[free.drop,component])
 console.log('OK free overhang and supported hips')
 // Test the far side of the room without a cabinet under the shoulders.
 resetCarrier()
 T.x=481;T.y=84;T.z=93
 grip(T,253,93)
 tick(60)
 const upDot=checkMesh(),raised=skull()
 assert(raised.drop>12&&raised.gap>120&&root(2)<.01)
 // In a raised, folded pose the knee can already be above the old
 // bed-relative contact limit. Check a small upward correction and
 // a deliberately excessive one without disturbing the landing.
 const knee={...rig[5].main.nodes[1],lift:210}
 assert(Number.isFinite(knee.lower))
 displaceNode(knee,1,0,0,.25)
 near(knee.lift,210+knee.invMass*.25,.0001,'raised knee displaced by contact')
 displaceNode(knee,3000,0,0,1)
 near(knee.lift,knee.lower+wardHalf,.0001,'room travel bound')
 grab=null
 let lowest=Infinity,least=1
 for(let i=0;i<90;i++){
  simulate()
  const q=skull()
  lowest=Math.min(lowest,q.gap)
  if(i%10===0)least=Math.min(least,checkMesh())
 }
 const down=skull()
 assert(T.z< -150&&T.frame.grounded&&down.gap<3&&lowest> -1,'floor contact '+[T.z,down.gap,lowest])
 assert(root(2)<.01)
 console.log('OK off-bed neck / collar normal dots',upDot.toFixed(3),least.toFixed(3),'min clearance',lowest.toFixed(3))
}
