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
 let t=1500,queries=0,refits=0,changed=0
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
 faceState.orientation-=.21
 s.marks=[{...trunkSite({region:3,y:199}),p:4,i:7,cut:true}]
 layout()
 const original=skin.test
 skin.test=function(m,b,q,...other){
  const alt={...q}
  original(m,b,q,...other)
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
 skin.test=original
 const d=trunk.upper
 d.frame.q.setFromAxisAngle(new THREE.Vector3(1,0,0),.37);refreshFrame(d)
 a.render(t+=66.67)
 verifyEnvelope()
 console.log({queries,active,refits,changed,batches:stats.batchCalls,regions:stats.regionCalls,
  pruned:stats.prunedPoints,windows:stats.headWindows,expanded:stats.headExpanded})
 assert(queries>100&&Object.values(active).every(n=>n>0)&&refits&&changed)
 if(patient.accelerated)assert(stats.batchCalls&&stats.regionCalls&&stats.prunedPoints)
 assert(stats.surfaces.headGrid>0&&stats.surfaces.headSamples>0&&stats.surfaces.torsoSamples>0)
 assert(position.array.every(Number.isFinite)&&normal.array.every(Number.isFinite))
 sim.profile=null
}
