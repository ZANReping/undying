// node tests/continuity.cjs --palm-contact
// Exercise the whole predictor, both contact passes and velocity recovery.
// The terminal hand node is a guide. Measure clearance on the pad volumes.
{
 Object.assign(s,{motion:true,pain:0,outfit:'gym'})
 function reset(y){
  grab=null
  s.marks=y?[1,2].map(id=>({...cutSite(id,y),p:id,id,i:7,cut:true,seed:38103})):[]
  for(const id of ids)delete rig[id]
  markRevision++;rebuildRig()
  for(let i=0;i<36;i++)simulate()
 }
 function arch(c){
  const e=c.edges.at(-1),p=c.edges.at(-2)
  if(!p)return 0
  const z=n=>nodeHeight(c.id,n)
  return (z(e.a)-z(p.a))/p.len+(z(e.a)-z(e.b))/e.len
 }
 const fmt=values=>values.map(v=>+v.toFixed(3))
 for(const [cut,floor,turn,drop=125] of [[226,false,3.13],[226,false,0],[263,false,1.55],[263,true,0],[226,true,3.13],
  [263,false,1.55,260],[263,true,3.13,260]]){
  reset(cut)
  const ground=floor?wardFloorZ:mattressZ
  const hands=[1,2].map(id=>{
   const c=rig[id].detached,e=c.edges.at(-1)
   assert(c.free&&e.palm)
   c.roll=e.roll=side(id)*turn;c.rollV=e.rollV=0
   e.lastPalmYaw=null
   for(const n of c.nodes){
    const t=n.by-e.a.by
    n.x=n.px=314+side(id)*(floor?412:75)
    n.y=n.py=398+(t<0?t:t*Math.cos(1.57))
    n.z=n.vz=n.liftV=0
    n.lift=ground+drop+(t<0?-8:-Math.sin(1.57)*t)-bindHeight(id,n)
   }
   return {id,c,e,rise:0,rebound:0,arch:0,low:Infinity,gap:0}
  })
  for(let i=0;i<148;i++){
   simulate()
   for(const hand of hands){
    const {id,c,e}=hand,clearance=e.palm.z0-ground
    const wrist=nodeHeight(id,e.a)-ground,tip=nodeHeight(id,e.b)-ground
    const center=lerp(wrist,tip,.36)
    if(!hand.hit&&clearance<1){
     assert(center<hand.prev-1,'hand did not fall onto the support')
     hand.hit=i
    }
    if(hand.hit){
     hand.rise=Math.max(hand.rise,center-hand.prev)
     hand.low=Math.min(hand.low,center)
     hand.rebound=Math.max(hand.rebound,center-hand.low)
     hand.gap=Math.max(hand.gap,clearance)
    }
    if(i>119){
     hand.arch=Math.max(hand.arch,arch(c))
     assert(Math.abs(clearance)<1.2,'lost pad support '+[id,clearance])
     assert(wrist<16&&wrist>3,'carpus unsupported '+[id,wrist])
    }
    hand.prev=center
   }
  }
  const peak=key=>Math.max(...hands.map(h=>h[key]))
  const result=fmt(['rise','rebound','gap','arch'].map(peak))
  console.log('paired drop',cut,floor?'floor':'bed',turn,drop,'rise, rebound, clearance, wrist bend',result)
  assert(hands.every(h=>h.hit>8&&h.hit<45))
  assert(peak('rise')<.65&&peak('rebound')<1&&peak('gap')<2.8&&peak('arch')<.34)
 }
 // Also place the two attached hands independently on curved support.
 for(const id of [1,2]){
  reset(0)
  const c=rig[id].main,edge=c.edges.at(-1),n=edge.a
  grab={c,n,edge,k:.12,x:314,y:187,raise:53,roll:0,startX:n.x,startY:n.y}
  for(let i=0;i<38;i++)simulate()
  grab=null
  let lo=Infinity,hi=-Infinity
  for(let i=0;i<118;i++){
   simulate()
   if(i>90){
    lo=Math.min(lo,nodeHeight(id,n));hi=Math.max(hi,nodeHeight(id,n))
   }
  }
  console.log('placed',id,'wrist height, drift, bend',fmt([hi,hi-lo,arch(c)]))
  assert(c.resting&&hi>25&&hi-lo<1.4&&arch(c)<.87)
  // Releasing a support latch must not suppress the next intentional lift.
  grab={c,n,edge,k:.12,x:n.x,y:n.y,raise:86,roll:0,startX:n.x,startY:n.y}
  for(let i=0;i<22;i++)simulate()
  assert(!c.resting&&nodeHeight(id,n)>hi+10)
 }
}
