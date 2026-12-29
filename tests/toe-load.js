// node tests/continuity.cjs --toe-load
// Exercise the fitted toes in a real drop and measure the moment about
// each ray separately. A heel contact must not pin the front five pads.
{
 avatar=a
 Object.assign(s,{motion:true,detail:true,pain:0,loose:{},footwear:barePair()})
 let time=0
 const tick=n=>{for(let i=0;i<n;i++)simulate();a.render(time+=95);contactBounds()}
 for(const id of [5,6]){
  grab=null
  s.marks=[{id,p:id,i:7,cut:true,...cutSite(id,518)}]
  markRevision++;rebuildRig();tick(8)
  const c=rig[id].parts.at(-1),e=c.edges.at(-1),foot=e.foot
  assert(c.free)
  for(const n of c.nodes){n.px=n.x+=41*side(id);n.py=n.y-=4;n.lift=0;n.liftV=n.vz=0}
  tick(75)
  const relative=()=>foot.contacts.map(ray=>ray.at(-1).z-ray[0].z)
  const rest=relative(),bend=()=>e.digits.map(r=>r[0].bend)
  const support=Array.from(foot.loads)
  assert(Math.max(...support.slice(0,2))>.18)
  assert(e.digits.some(r=>r.load<.1&&r[0].bend>.23),'toe glued to supported heel')
  assert(rest[0]<.9,'loose great toe lifted on landing '+rest)
  grab={c,edge:e,k:.05,n:e.a,x:e.a.x+10*side(id),y:e.a.y-10,raise:73,roll:0,startX:e.a.x,startY:e.a.y}
  tick(46)
  const free=relative()
  assert(free.every(v=>v<-.65),'released rays did not hang '+free)
  assert(Math.max(...foot.loads)<.05)
  grab=null
  tick(92)
  const after=relative()
  assert(after[0]<1.1,'lifted toe stayed rigid on second landing')
  // Remove contacts and rotate the carrier without changing the
  // ankle height. The equilibrium must reverse even after a full turn.
  e.a.lift=95
  e.b.lift=nodeHeight(id,e.a)-bindHeight(id,e.b)
  e.b.x=e.a.x;e.b.y=e.a.y+e.len
  foot.gaps.fill(Infinity);foot.loads.fill(0)
  // The previous drop has a transported roll. Start the controlled
  // sweep in the neutral ankle frame, not its arbitrary landing yaw.
  e.frameYaw=e.framePitch=e.transport=e.roll=e.rollV=0
  const poses=[]
  for(const turn of [0,Math.PI/2,Math.PI,2*Math.PI]){
   c.roll=turn
   for(let t=0;t<112;t++){contactBounds();stepToes(c,e)}
   poses.push(bend())
   for(const row of e.digits)for(const q of row)assert(Number.isFinite(q.bend)&&Math.abs(q.v)<.003)
  }
  for(let j=0;j<5;j++){
   assert(poses[0][j]>.11&&poses[2][j]<-.043,'gravity did not change sign '+JSON.stringify(poses))
   assert(Math.abs(poses[1][j])<.11)
   assert(Math.abs(poses[0][j]-poses[3][j])<.003)
  }
  console.log(id,'great toe delta z on release, lift, landing',...[rest[0],free[0],after[0]].map(v=>v.toFixed(2)),
   'roll',poses.map(p=>p[0].toFixed(2)))
 }
}
