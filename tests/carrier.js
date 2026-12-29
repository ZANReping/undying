// node tests/continuity.cjs --carrier
{
 const P=position.array,R=rest.array,sec=a.patient.sections,t=trunk.upper
 const tick=n=>{while(n-->0)simulate()}
 const render=()=>{a.render(900);assert(P.every(Number.isFinite)&&normal.array.every(Number.isFinite))}
 const near=(x,y,tol,label)=>assert(Math.abs(x-y)<=tol,label+' '+x+' vs '+y)
 const grip=(x,y,height)=>({c:spine,n:t,spatial:true,x,y,height,startX:t.x,startY:t.y,zero:t.z,roll:0})
 function reset(outfit){
  grab=null;resetCarrier()
  Object.assign(s,{outfit,marks:[],motion:true,health:100,mind:100,coma:false})
  for(const id of ids)delete rig[id]
  spine.head=vec(314,56);spine.neck=vec(314,111)
  Object.assign(faceState,{orientation:0,breath:0,hair:0,flinch:0})
  for(const pad of [trunkPadding.left,trunkPadding.right])for(const ar of [pad.d,pad.v,pad.load])ar.fill(0)
  markRevision++;rebuildRig();tick(45);render()
 }
 let worst=0,checks=0
 for(const style of ['sailor','gym','classic','underwear']){
  reset(style)
  // Twist the head, then translate the entire pose with no relative
  // motion. Every visible collar/neck vertex must move exactly once.
  spine.head.x+=12;spine.head.elev=7;spine.head.twist=.35;faceState.orientation=.22
  render()
  const before=P.slice(),delta=[46,22,56]
  ;[t.x,t.y,t.z]=delta
  for(const id of ids)for(const n of rig[id].main.nodes){
   n.x+=t.x;n.y+=t.y;n.px+=t.x;n.py+=t.y;n.lift+=t.z
  }
  render()
  for(const i of new Set(g.index.array.subarray(0,g.drawRange.count))){
   const k=3*i
   if(i>=a.patient.vertexCount||R[k+1]<81||R[k+1]>141||Math.abs(R[k])>56||before[k+2]<-23.99)continue
   for(let j=0;j<3;j++)worst=Math.max(worst,Math.abs(P[k+j]-before[k+j]-delta[j]))
   checks++
  }
  assert(worst<.02,style+' neck/shoulder translation error '+worst)
  grab=grip(-60,30,73)
  for(let i=0;i<49;i++){
   simulate()
   for(const id of [1,2]){
    const [root,b]=rig[id].main.nodes
    near(root.x-root.bx,t.x+.91*(spine.neck.x-314),1e-5,'shoulder x')
    near(root.y-root.by,t.y+side(id)*.36*(spine.neck.x-314),1e-5,'shoulder y')
    assert(root.lift>=t.z-.001&&root.lift<=t.z+6.001)
    near(Math.hypot(root.x-b.x,root.y-b.y,nodeHeight(id,root)-nodeHeight(id,b)),rig[id].main.edges[0].len,.1,'arm span')
   }
  }
  render()
 }
 console.log('OK translated vertices',checks,'max error',worst)
 for(const style of ['sailor','gym']){
  reset(style)
  s.marks=[1,2].map(id=>({...sawSite({region:3,x:314+side(id)*40,y:125}),p:id,cut:true,i:7}))
  markRevision++;rebuildRig();tick(40);render()
  assert.equal(sec.stats.boundaries,0)
  const tips=()=>[1,2].flatMap(id=>{
   const c=rig[id].main,n=c.nodes[1]
   assert(c.socket&&!rig[id].detached.socket)
   const p=undoBody(new THREE.Vector3(),t,n.x,n.y,nodeHeight(id,n),128)
   return [p.x,p.y,p.z]
  })
  for(const id of [1,2]){
   const group=simulation.groups.find(g=>g.c===rig[id].main)
   assert(group.hiddenSocket&&group.off&&contactMass(group,.5,1)===0)
   const proximal=simulation.groups.find(g=>g.c===rig[id].detached&&g.i===0)
   assert(!proximal.off&&proximal.spans.some(v=>v.kind==='shoulder'&&v.r>0))
   assert(simulation.pairs.some(([x,y])=>x===group&&y.c===rig[id].detached))
  }
  // The drop lane at x=499 is normally occupied by the two carts.
  // Clear their real colliders, preserving all other room contacts.
  const fixtures=simulation.fixtures
  fixtures.restore()
  assert(fixtures.move(fixtures.byName.monitor,760,110))
  assert(fixtures.move(fixtures.byName.chart,706,418))
  const baseline=tips()
  for(const target of [null,grip(98,58,89),grip(185,70,48),null]){
   grab=target
   for(let i=0;i<60;i++){
    simulate()
    tips().forEach((v,j)=>near(v,baseline[j],.001,'shoulder vibration'))
   }
   render()
   assert.equal(sec.stats.boundaries,0)
  }
  assert(t.z< -100)
  assert(Math.abs(rig[1].detached.nodes[0].x-rig[1].main.nodes[0].x)>40)
  console.log('OK shoulder remnants on bed, held, unsupported and on floor',style)
 }
 // A short visible remnant below the shoulder is still a kinematic
 // obstacle. Move the matching cut surface into it and resolve the actual
 // narrow-phase contact. Only the detached endpoint should be displaced.
 simulation.fixtures.restore()
 reset('gym')
 s.marks=[1,2].map(id=>({id,p:id,y:139,r:13,cut:true,i:7}))
 markRevision++;rebuildRig()
 for(const id of [1,2]){
  const part=rig[id],A=simulation.groups.find(g=>g.c===part.main)
  const B=simulation.groups.find(g=>g.c===part.detached&&g.i===0)
  assert(A.c.socket&&!A.hiddenSocket&&!A.off&&A.spans.length&&contactMass(A,.5,1)===0)
  assert(simulation.pairs.some(([x,y])=>x===A&&y===B))
  const u=A.e.b,v=B.e.a
  v.x=u.x;v.y=u.y;v.lift=u.lift;v.z=0
  contactBounds()
  const hit={depth:0},origin=[u.x,u.y,nodeHeight(id,u)]
  narrowPair(A,B,hit)
  assert(hit.depth>.1,'short remnant missed its matching surface')
  applyContact(A,B,hit)
  assert.deepEqual([u.x,u.y,nodeHeight(id,u)],origin)
  assert(Math.hypot(u.x-v.x,u.y-v.y,nodeHeight(id,u)-nodeHeight(id,v))>.1)
 }
 console.log('OK short visible stumps resist contact independently of hidden shoulder roots')
 reset('sailor');tick(55)
 const knees=()=>[5,6].map(id=>rig[id].main.nodes[1].x)
 const toes=()=>[5,6].flatMap(id=>rig[id].main.edges.at(-1).digits.map(row=>row.reduce((s,q)=>s+q.bend,0)))
 for(const tool of [0,2]){
  const start=knees(),angles=toes()
  hitImpulse(3,317,187,tool,null);tick(10)
  knees().forEach((v,i)=>{const inward=(v-start[i])*(i?-1:1);assert(inward>1&&inward<4)})
  toes().forEach((v,i)=>assert(v-angles[i]>.035&&v-angles[i]<.32))
  tick(80)
  knees().forEach((v,i)=>near(v,start[i],.04,'knee relax'))
  toes().forEach((v,i)=>near(v,angles[i],.002,'toe relax'))
 }
 for(const state of [{motion:false},{motion:true,coma:true}]){
  Object.assign(s,state);hitImpulse(3,317,187,2,null);tick(2);assert.equal(legReflex.level,0)
 }
 s.coma=false
 hitImpulse(1,270,152,1,{free:true,nodes:[]});tick(2)
 assert.equal(legReflex.level,0)
 console.log('OK mild bilateral response, release and detached/disabled states')
}
