// node tests/continuity.cjs --web-contacts
// Compare a cropped map to a full one and verify both ends of each
// batched contact against the same threshold and live pose.
var roomFrame={width:360,height:696,span:526,stretch:1.375,view:c=>c}
{
 avatar=a
 const sim=simulation,skin=sim.skin,patient=a.patient,stats=sim.profile=webTrace()
 const {organs,sections,surfaceIndex}=patient
 const fast=organs.envelope,scalar=makeTorsoEnvelope(THREE,g,sections,surfaceIndex)
 const vectors=['position','normal'],checks=['depth','k','px','py','fromSkin','sensor','layer']
 const active={arm:0,leg:0,head:0,torso:0}
 let t=1500,queries=0,refits=0,changed=0,bent=0,repeats=0
 Object.assign(s,{detail:true,sectionOrgans:true,outfit:'gym',pain:0,marks:[],loose:{},motion:true,physicsSleep:false})
 sim.webBudget=18;sim.webLoad=true
 stats.reset(performance.now())
 const layout=()=>{markRevision++;rebuildRig();a.render(t+=17)}
 const settle=n=>{while(n--)simulate();a.render(t+=17)}
 function move(id,x,y,raise){
  const c=rig[id].parts.at(-1),edge=c.edges.at(-1),n=edge.a
  grab={c,edge,n,x,y,raise,k:0,roll:0,startX:n.x,startY:n.y}
 }
 function verifyEnvelope(){
  fast.refresh(true);scalar.refresh(true)
  const colors=[0,.27,.94]
  for(let i=0;i<=108;i++)for(let j=0;j<72;j++){
   const angle=(j+colors[i%3])*Math.PI/36,x=Math.cos(angle),z=Math.sin(angle),y=105+i*1.5
   assert.equal(fast.radius(x,y,z),scalar.radius(x,y,z),'profile mismatch '+i+','+j)
  }
  for(const part of organs.cavities.visible){
   const source=part.geometry
   const l=new THREE.Mesh(source,part.mesh.material),r=new THREE.Mesh(source,part.mesh.material)
   const d=bodyShift((part.slice.lo+part.slice.hi)*.5)
   const {x,y,z}=part.center
   l.rotation.z=r.rotation.z=.14
   const origin=[d,322+x,y,z+3,1.8]
   fast.fit(l,...origin);scalar.fit(r,...origin)
   assert.equal(l.geometry===source,r.geometry===source)
   if(l.geometry!==source){
    for(const key of vectors)assert.deepEqual(l.geometry.attributes[key].array,r.geometry.attributes[key].array)
    assert(l.geometry.boundingBox.equals(r.geometry.boundingBox))
    assert(l.geometry.boundingSphere.equals(r.geometry.boundingSphere))
    changed++
   }
   if(hanging(d)){
    l.scale.set(.97,1.14,.91);r.scale.copy(l.scale)
    fast.pose(l,...origin);scalar.pose(r,...origin)
    if(!patient.accelerated)l.geometry.computeBoundingSphere()
    r.geometry.computeBoundingSphere()
    assert(l.geometry.boundingSphere?.equals(r.geometry.boundingSphere),'sorting bound on '+part.key)
    for(const key of vectors)assert(l.geometry.attributes[key].array.every((v,i)=>
     Object.is(v,r.geometry.attributes[key].array[i])),key+' on '+part.key)
    const version=l.geometry.attributes.position.version
    l.rotation.set(0,0,.14)
    fast.pose(l,...origin)
    assert.equal(l.geometry.attributes.position.version,version,'repeated curve')
    bent++
   }
   fast.discard(l);scalar.discard(r)
   refits++
  }
 }
 layout()
 // Move between the two sides in one tick. The second point escapes
 // the local patch. The first point must still have identical support.
 faceState.orientation+=.21;skin.begin()
 const {x,y,z}=headPose(),sample=u=>skin.skullPad(x+u,y,z+50,3.25)
 const left=sample(-23),right=sample(23)
 assert(Number.isFinite(left)&&Number.isFinite(right))
 assert.equal(left,sample(-23));assert.equal(right,sample(23))
 if(patient.accelerated)assert(stats.headWindows&&stats.headExpanded)
 // These two islands leave a hole inside their overall rectangle.
 // An item in that hole must request the full chart before sampling.
 faceState.orientation+=.19;skin.begin()
 const before=stats.headExpanded,island=sample(-23),other=sample(23)
 if(patient.accelerated)assert.equal(stats.headExpanded,before)
 const center=sample(0)
 if(patient.accelerated)assert.equal(stats.headExpanded,before+1)
 assert.equal(center,sample(0))
 assert.equal(island,sample(-23));assert.equal(other,sample(23))
 // A different solver pass may request the full map without predicting
 // tiles. Within the angular reuse tolerance, its sample must still be
 // taken from the same skull pose as the previously clipped map.
 const orientation=faceState.orientation
 faceState.orientation+=.07;skin.begin()
 const localPad=()=>{
  const f=headPose()
  return skin.skullPad(f.x-17,f.y+2,f.z+50,3.25)-f.z
 }
 const pad=localPad(),expansions=stats.headExpanded
 faceState.orientation+=.001;skin.begin();sim.webBudget=0
 assert(Number.isFinite(pad))
 assert.equal(localPad(),pad,'head surface changed during expansion')
 if(patient.accelerated)assert.equal(stats.headExpanded,expansions+1)
 sim.webBudget=18;faceState.orientation=orientation
 faceState.orientation-=.19
 faceState.orientation-=.21
 s.marks=[{...trunkSite({region:3,y:199}),p:4,i:7,cut:true}]
 layout()
 const original=skin.test
 skin.test=function(m,b,q,...other){
  const alt={...q}
  original(m,b,q,...other)
  if(m.c.free&&m.c.id<3&&q.depth>.002&&repeats<40){
   const again={...alt}
   original(m,b,again,...other)
   for(const key of checks)assert.equal(q[key],again[key],key+' on repeated arm query')
   repeats++
  }
  sim.webBudget=0;sim.profile=null
  try{original(m,b,alt,...other)}finally{sim.webBudget=18;sim.profile=stats}
  queries++
  for(const key of checks)assert.equal(q[key],alt[key],key+' at '+queries)
  if(q.depth>.002){
   if(m.c.free)active[m.c.id<3?'arm':'leg']++
   if(b.tag==='head')active.head++
   if(b.tag==='trunk')active.torso++
  }
 }
 settle(10)
 move(1,314,61,90);settle(35);grab=null;settle(12)
 move(2,314,163,70);settle(35);grab=null;settle(24)
 verifyEnvelope()
 const id=5
 s.marks.push({p:id,i:7,cut:true,...sawSite({p:id,region:id,x:314+42*side(id),y:325})})
 layout();settle(12)
 const foot=rig[id].parts.at(-1),tip=foot.nodes.at(-1)
 assert(foot.free)
 const dx=314-tip.x,dy=57-tip.y
 for(const n of foot.nodes){
  n.x=n.px+=dx;n.y=n.py+=dy;n.prevLift=n.lift=(n.lift||0)+91;n.liftV=0
 }
 settle(28)
 s.marks.push(...[1,2].map(p=>({p,cut:true,i:7,...sawSite({p,region:p,x:314+42*side(p),y:123})})))
 layout();settle(10)
 move(1,316,148,46)
 for(let i=0;i<52;i++){
  if(i===35)grab=null
  if(grab){
   grab.x=310+34*Math.sin(i*.147);grab.y=134+58*Math.cos(i*.089)
   grab.raise=52+19*Math.cos(i*.087);grab.roll=.45*Math.sin(i*.081)
  }
  simulate()
  if(!(i%4))a.render(t+=66.67)
 }
 // Exercise folded material rows over the crown and a cut surface
 // without requiring a fixed release or a particular landing angle.
 const group=tag=>sim.groups.find(g=>g.tag===tag)
 const leg=rig[6].main,pressed=stats.foldBatches
 a.patient.face.inlet=.76
 a.patient.eyes.parts[0].held=true
 for(const angle of [109,132,149,157]){
  const target=angle>140?headPose():{x:314,y:196,z:0}
  const v=new THREE.Vector3(target.x-8,target.y-leg.edges[0].len,target.z+12)
  for(let j=0;j<leg.nodes.length;j++){
   if(j){
    const pitch=j>1?angle*Math.PI/180:0
    v.addScaledVector(new THREE.Vector3(0,Math.cos(pitch),Math.sin(pitch)),leg.edges[j-1].len)
   }
   const n=leg.nodes[j]
   n.x=v.x;n.y=v.y;n.lift=v.z-bindHeight(leg.id,n);n.z=0
  }
  a.render(t+=17);contactBounds();skin.begin()
  for(const link of sim.groups)if(link.c===leg&&link.e){
   for(const surface of [group('head'),group('trunk')])skin.test(link,surface,{depth:0})
  }
 }
 if(patient.accelerated)assert(stats.foldBatches>pressed,'deep knees fell back to the serial chart')
 a.patient.face.inlet=0;a.patient.eyes.parts[0].held=false
 skin.test=original
 const d=trunk.upper
 d.frame.q.setFromAxisAngle(new THREE.Vector3(1,0,0),.37);refreshFrame(d)
 a.render(t+=66.67)
 verifyEnvelope()
 // A translated band and a tilted band bend independently. The same
 // material rows drive the inverse envelope and the forward organ pose.
 for(const piece of trunk.bands){
  const h=piece.frame.bow=flexFrame()
  h.nx=.6;h.nz=-.8;h.active=true
  for(let j=0;j<h.loads.length;j++){
   const q=h.loads[j]
   q.u=7*Math.sin(.73*j+(piece===d?0:.4));q.room=20
  }
  buildFlex(h,195,null,30,30)
 }
 a.render(t+=66.67)
 verifyEnvelope()
 // The lateral and sagittal components no longer have a fixed ratio.
 // Check the scalar and accelerated transforms under both together.
 for(const piece of trunk.bands){
  const h=piece.frame.bow
  h.turning=true;h.anchor=piece===d?237:159
  for(const j of h.joints){
   j.x=j.give*(piece===d?.61:-.45)
   j.z=j.give*(j.y<190?-.34:.73)
  }
  articulateSpine(h,60,60,1)
  assert(h.rows.some(r=>Math.abs(r.tx)>.06&&Math.abs(r.tz)>.06))
 }
 a.render(t+=66.67)
 verifyEnvelope()
 assert(bent>0&&repeats&&stats.reusedArmRows>0)
 console.log({queries,active,refits,changed,bent,batches:stats.batchCalls,regions:stats.regionCalls,
  pruned:stats.prunedPoints,windows:stats.headWindows,expanded:stats.headExpanded})
 assert(queries>100&&Object.values(active).every(n=>n>0)&&refits&&changed)
 if(patient.accelerated)assert(stats.batchCalls&&stats.regionCalls&&stats.prunedPoints&&stats.headSparse)
 assert(stats.surfaces.headGrid>0&&stats.surfaces.headSamples>0&&stats.surfaces.torsoSamples>0)
 assert(position.array.every(Number.isFinite)&&normal.array.every(Number.isFinite))
 sim.profile=null
}
