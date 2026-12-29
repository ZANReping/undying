// node tests/continuity.cjs --foot-grip
// Grab off-axis, carry across the screen, then hold the cursor still.
// Count the world rotation of the sole, not an Euler angle at the pole.
{
 avatar=a;Object.assign(s,{motion:true,detail:true,pain:0,loose:{},footwear:barePair()})
 const V=THREE.Vector3
 a.controls.reset(true)
 for(const id of [5,6])for(const k of [.1,.32,.52,.79,.96]){
  grab=null;s.marks=[{p:id,id,i:7,cut:true,...cutSite(id,518)}]
  delete rig[id];markRevision++;rebuildRig()
  const c=rig[id].parts.at(-1),e=c.edges.at(-1),{a:p,b:q}=e,d=side(id)
  for(const n of c.nodes){n.px=n.x+=72*d;n.lift=n.prevLift=75;n.liftV=0}
  contactBounds()
  const x=lerp(p.x,q.x,k),y=lerp(p.y,q.y,k),h=lerp(p.lift,q.lift,k)
  const l=dist(p,q),ax=(q.x-p.x)/l,ay=(q.y-p.y)/l
  const pitch=Math.atan2(nodeHeight(id,q)-nodeHeight(id,p),l)
  const u=-5*d,v=0,w=15
  const along=v*Math.cos(pitch)-w*Math.sin(pitch)
  const pin={u,v,w,rx:ay*u+ax*along,ry:-ax*u+ay*along,rz:v*Math.sin(pitch)+w*Math.cos(pitch)}
  grab={c,edge:e,k,n:k<.5?p:q,spatial:true,pin,x,y,startX:x,startY:y,zero:h,height:116,roll:c.roll,baseRoll:c.roll,raise:0}
  function basis(){
   const dir=new V(q.x-p.x,q.y-p.y,nodeHeight(id,q)-nodeHeight(id,p)).normalize()
   const width=new V(dir.y,-dir.x,0).normalize().applyAxisAngle(dir,-e.volume.spin)
   return [dir,width]
  }
  let prev=basis(),late=0,peak=0,move=0,orig=0,maxGrip=0
  for(let i=0;i<220;i++){
   if(i<32){grab.x+=1.34*d;grab.y-=.56}
   simulate()
   const next=basis()
   const delta=prev[1].angleTo(next[1])
   if(i>=100){
    late+=delta;peak=Math.max(peak,delta);move+=prev[0].angleTo(next[0])
    const R=next[1].clone().multiplyScalar(u).addScaledVector(next[0],v).addScaledVector(new V().crossVectors(next[1],next[0]),w)
    maxGrip=Math.max(maxGrip,Math.hypot(lerp(p.x,q.x,k)+R.x-grab.x-pin.rx,lerp(p.y,q.y,k)+R.y-grab.y-pin.ry,lerp(p.lift,q.lift,k)+R.z-grab.height-pin.rz))
   }else orig=Math.max(orig,delta)
   prev=next
  }
  assert(late<.13&&peak<.01&&move<.5,'unstable offset grab '+[id,k,late,peak,move])
  assert(maxGrip<2.1&&orig<.25,'surface lost the grasp '+[id,k,maxGrip,orig])
  if(k===.1){
   const before=basis()[1]
   rollGrip(grab,Math.PI/2)
   for(let i=0;i<75;i++)simulate()
   assert(before.angleTo(basis()[1])>1.25,'manual rotation suppressed')
   assert(a.controls.flip(0))
   let steps=0
   const turn=basis()[0]
   while(simulation.turnover.running||steps<85){simulate();assert(++steps<300)}
   const goal=grab.line.goal.clone();goal.y*=-1
   assert(goal.angleTo(basis()[0])<.13,'flip diverged')
   assert(turn.angleTo(basis()[0])>1.9)
  }
  console.log(id,k,'rotation, peak, axis travel, grip error, pitch, transient',...[late,peak,move,maxGrip,e.volume.pitch,orig].map(x=>x.toFixed(3)))
 }
}
