// node tests/continuity.cjs --rails
{
 const {fixtures:F,props:P}=a.ward,{rails,railHeight:top}=F
 const V=THREE.Vector3,step=n=>{while(n-->0)simulate()}
 const tick=n=>{while(n-->0)P.tick()}
 const near=(a,b,e=.04)=>assert(Math.abs(a-b)<e,[a,b])
 assert.equal(rails.length,6)
 assert(rails.every(p=>p.tag==='rail'&&F.parts.includes(p)&&p.volumes.some(v=>v.type==='tube')))
 const path=(points,r)=>{
  const t=new THREE.CatmullRomCurve3(points.map(p=>new V(...p)))
  for(let i=0;i<=24;i++){
   const p=t.getPointAt(i/24)
   assert(top(p.x,p.y)>=p.z+r-.01,'uncovered tube '+p.toArray()+' '+top(p.x,p.y))
  }
 }
 for(const y of [4,602]){
  path([[212,y,-71],[212,y,-22],[224,y,-8],[404,y,-8],[416,y,-22],[416,y,-71]],4.7)
  assert(top(314,y)>-3.4)
  assert(!Number.isFinite(top(314,y+7)))
 }
 for(const x of [208,420]){
  for(const y of [118,393]){
   path([[x,y,-64],[x,y,-25],[x,y+9,-15],[x,y+72,-15],[x,y+82,-25],[x,y+82,-64]],2.65)
   near(top(x,y+41),-8.71,.08)
   near(top(x,y+40,3)-top(x,y+40),3)
  }
  for(const y of [80,110,209,255,321,384,486,574])assert(!Number.isFinite(top(x,y)))
 }
 console.log('OK six independent guard shapes, grip openings and curved crown',top(314,4),top(314,602),top(420,158))
 s.outfit='gym';s.motion=false;s.pain=0;s.footwear=barePair()
 step(34);a.render(1200)
 // A bottle should settle on the handgrip and then fall clear when
 // released in the open stretch, not on a solid invisible side wall.
 const vial=P.items.get('vial0')
 const place=(x,y,z)=>{
  vial.pos.set(x,y,z);vial.q.identity();P.sync(vial);P.wake(vial)
  tick(145)
  return vial.z0
 }
 const z=place(420,158,70)
 console.log('vial on handle',vial.pos.toArray(),z,top(420,158))
 near(z,top(420,158),1.3)
 const mid=place(420,308,56)
 console.log('vial at opening',mid)
 assert(mid< -26)
 // Move the live carrier past the right and left handgrips at mattress
 // level. Resolve upper contact without adding velocity along the edge.
 s.marks=[{id:0,p:0,neck:true,cut:true,y:neckLine,x:314}]
 markRevision++;rebuildRig()
 const d=trunk.upper
 const at=(x,y,z=0)=>{
  resetCarrier();Object.assign(d,{x,y,z})
  refreshFrame(d);d.frame.grounded=true
  step(108)
  const v=new V()
  const out=[d.x,d.y,d.z,d.vx,d.vy,d.vz,...[124,150,197,256].map(y=>bodyPoint(v,d,314,y,0).z)]
  console.log('carrier',x,y,out.map(q=>q.toFixed(2)).join(' '))
  return out
 }
 for(const k of [1,-1]){
  const b=at(k*101,0,29)
  assert(b[2]>4&&b[2]<27&&Math.abs(b[0]-101*k)<4&&Math.abs(b[5])<.1)
  step(50);near(d.z,b[2],.6)
 }
 const gap=at(100,102,23)
 assert(gap[2]<4,'side gap had a phantom wall')
 const head=at(0,-177)
 assert(head.at(-1)<10&&head[6]<0,'head end overhang lost')
 console.log('OK torso on handles, gap and articulated overhang')
}
