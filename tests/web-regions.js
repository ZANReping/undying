// node tests/continuity.cjs --web-regions
// Exercise the real mobile solver and the geometry buffers, without a GPU.
// The CPU clock is deliberately excluded from these equivalence assertions.
var roomFrame={width:360,height:696,span:526,stretch:1.375,view:c=>c}
{
 avatar=a
 const sim=simulation,r=restIsland,p=sim.profile=webTrace()
 const {organs:O,tissue:T,sections:S,interior:I}=a.patient
 Object.assign(s,{detail:true,sectionOrgans:true,outfit:process.env.LOOK||'gym',motion:true,
  health:100,mind:100,pain:0,marks:[],loose:{},footwear:barePair(),training:{retain:{active:1}}})
 sim.webBudget=18;sim.last=5000
 setPhysicsSleep(true)
 let t=5000
 const reset=()=>p.reset(performance.now())
 const pose=()=>a.patient.update(t,s.outfit==='sailor')
 const step=n=>{while(n--)simulate(true)}
 const layout=marks=>{s.marks=marks;markRevision++;rebuildRig();reset();a.render(t+=550)}
 reset();markRevision++;rebuildRig(true);a.render(t)
 const cuts=[157,199].map(y=>({...trunkSite({region:3,y}),p:4,i:7,cut:true}))
 layout(cuts)
 step(125);a.render(t+=600)
 const count=()=>O.cavities.visible.filter(part=>part.mesh.visible).length
 const visible=count(),inside=I.stats.body
 assert(visible>5&&inside>0,'missing cut surfaces')
 console.log('sleep',r.steps,p.local,p.sleepBands,p.cacheSoft,'layers',visible,inside)
 assert(r.steps&&p.sleepBands&&p.cacheSoft)
 reset();pose();pose()
 console.log('cache',p.cacheCaps,p.cacheOrgans)
 assert(p.cacheCaps>0&&p.cacheOrgans>0&&p.cacheOffsets>0)
 s.sectionOrgans=false
 a.render(t+=1)
 assert(!count()&&I.stats.body===inside,'cut visibility changed the contact atlas')
 O.update(t,0,{cage:1},false)
 assert(O.group.visible&&O.parts.some(part=>part.mesh.visible),'inspector blocked')
 O.update(t,0,false,false)
 assert(!count()&&!O.group.visible)
 s.sectionOrgans=true
 a.render(t+=2)
 assert.equal(count(),visible)
 const c=rig[2].main,edge=c.edges.at(-1),n=edge.a
 grab={c,edge,n,k:0,x:n.x,y:n.y,raise:0,startX:n.x,startY:n.y,roll:0}
 // Compare the split-band accelerator to the original scalar path with
 // the exact same pose, input threshold, aperture chart and sample order.
 const original=sim.skin.test
 let calls=0,active=0
 sim.skin.test=function(g,b,q,...others){
  if(b.tag!=='trunk'||g.c?.id>2||g.c.free)return original(g,b,q,...others)
  const alt={...q},budget=sim.webBudget
  calls++
  original(g,b,q,...others)
  sim.webBudget=0
  try{original(g,b,alt,...others)}finally{sim.webBudget=budget}
  if(q.depth>.002)active++
  for(const key of ['depth','k','fromSkin','sensor'])assert.equal(q[key],alt[key],key+' at '+calls)
 }
 reset()
 for(let i=0;i<124;i++){
  if(i<99){
   grab.x=328+62*Math.sin(i*.14);grab.y=190+72*Math.cos(i*.088)
   grab.raise=38+30*Math.sin(i*.18);grab.roll=.38*Math.sin(i*.17)
  }else grab=null
  simulate(true)
  if(grab)assert(!r.asleep&&!c.skipAge)
  if(i%4===0)a.render(t+=66.67)
 }
 sim.skin.test=original
 console.log('equivalence',calls,active,'local',p.local,p.sleepBands)
 assert(active&&calls>100&&p.local&&p.sleepBands)
 assert(position.array.every(Number.isFinite)&&normal.array.every(Number.isFinite))
 setPhysicsSleep(false);reset();step(18)
 assert(!r.asleep&&!p.sleepBands&&!p.local&&!p.sleepHeads&&!p.cacheSoft)
 setPhysicsSleep(true)
 // Capture hidden layers without enabling them or changing the live meshes.
 const archive=new Map(),rem=a.remnants
 wardArchive.ok=()=>true
 wardArchive.put=async(key,v)=>archive.set(key,structuredClone(v))
 wardArchive.get=async key=>structuredClone(archive.get(key))
 wardArchive.forget=async()=>{}
 s.sectionOrgans=false;pose()
 assert(rem.capture(4)>=1)
 const hidden=[...rem.items.values()].flatMap(x=>x.group.children.filter(o=>!o.visible))
 assert(hidden.length&&!count(),'hidden interior was not retained')
 s.sectionOrgans=true;rem.refresh()
 assert(hidden.every(o=>o.visible))
 s.sectionOrgans=false;rem.refresh()
 assert(hidden.every(o=>!o.visible))
 rem.clear()
 s.sectionOrgans=true
 // A prop crossing one forearm must wake that arm, not the feet.
 layout([]);step(110);reset()
 const props=a.ward.props,item=props.items.get('vial0'),left=rig[1].main
 const hand=left.edges.at(-1).a
 props.begin(item,item.pos.clone())
 for(let i=0;i<45;i++){
  props.move(hand.x+6*Math.sin(i*.24),hand.y,nodeHeight(1,hand)+18)
  simulate(true)
 }
 assert(!r.asleep&&!left.skipAge&&p.local>0,'prop did not wake the nearby arm independently')
 props.release();step(20)
 console.log('prop',p.local)
 // A head correction must never send unrelated limbs to the narrow phase.
 // Only real contacts can seed the extra work.
 const pass=collisionPass,narrow=narrowPair
 let local=false,headPairs=0,checks=0
 collisionPass=function(again,headOnly){
  local=headOnly
  try{return pass(again,headOnly)}finally{local=false}
 }
 narrowPair=function(A,B,q){
  if(local){
   checks++
   assert(A.c?.headSweep===sim.sweep||B.c?.headSweep===sim.sweep)
  }
  narrow(A,B,q)
  if(A.e&&B.tag==='head'&&q.depth>.002)headPairs++
 }
 grab={c:left,edge:left.edges.at(-1),n:hand,k:0,x:310,y:76,raise:86,startX:hand.x,startY:hand.y,roll:0}
 reset()
 for(let j=0;j<82;j++){
  const before=headPairs,extra=p.headPasses
  grab.x=314+25*Math.sin(j*.147);grab.y=62+19*Math.cos(j*.087)
  grab.raise=62+16*Math.sin(j*.137);grab.roll=.56*Math.sin(j*.091)
  simulate(true)
  if(before===headPairs)assert.equal(extra,p.headPasses)
  assert(p.headPasses-extra<=3)
 }
 grab=null;collisionPass=pass;narrowPair=narrow
 console.log('head correction',headPairs,checks,p.headPasses)
 assert(p.headPasses&&checks&&headPairs)
 // Wounds have their own cache, even if the whole pose cannot sleep.
 layout([])
 const B=g.attributes.bindPoint,R=S.regionAt
 let b=-1
 for(let i=0;i<a.patient.vertexCount;i++)if(R[i]===1&&Math.abs(B.getY(i)-175)<3&&
    (b<0||B.getZ(i)>B.getZ(b)))b=i
 assert(b>=0)
 const x=B.getX(b),y=B.getY(b),z=B.getZ(b)
 layout([{i:0,p:1,region:1,x,y,spatial:true,cloth:false,trace:[[x-3,y-7,z,.97],[x,y,z,1],[x+3,y+7,z,.97]]}])
 step(25);t+=1000;pose();pose();reset();pose()
 const attr=T.patch.geometry.attributes.position,v=attr.version
 pose()
 console.log('wound',p.cacheWounds,attr.version,v)
 assert(T.patch.visible&&p.cacheWounds&&v===attr.version)
 const arm=rig[1].main,e=arm.edges.at(-1),end=e.a
 grab={c:arm,edge:e,n:end,k:0,x:341,y:125,raise:58,startX:end.x,startY:end.y,roll:.27}
 step(18);pose();grab=null
 assert(attr.version>v,'moving wound kept the previous pose')
 layout([{id:0,p:0,cut:true,i:7,neck:true,r:11.8,y:neckLine,x:314}])
 const h=spine.head
 h.x=h.px=670;h.y=h.py=110;h.z=25;h.vz=0;h.frame.omega.set(0,0,0);h.settle=0
 reset();step(240)
 console.log('head',h.z,h.supported,h.zone?.quiet,p.sleepHeads,h.spin,h.frame.omega.lengthSq())
 assert(h.supported&&p.sleepHeads)
 const before=h.x
 freeHeadImpulse(2,1);reset();step(1)
 assert(!r.asleep&&!p.sleepHeads&&Math.abs(h.x-before)>.05,'head ignored an impulse')
 sim.profile=null
 console.log('Independent sleep, cache invalidation, retained visibility and head wake OK')
}
