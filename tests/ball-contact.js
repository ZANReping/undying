// node tests/continuity.cjs --ball-contact
// Compare live vertices with the actual supporting plane. The distal
// steering point is deliberately allowed to pass through that plane.
{
 avatar=a
 Object.assign(s,{motion:true,detail:true,pain:0,loose:{},footwear:barePair()})
 let time=0
 const tick=n=>{for(let i=0;i<n;i++)simulate();a.render(time+=95);contactBounds()}
 const T=THREE
 tick(2)
 for(const id of [5,6]){
  grab=null
  s.marks=[{id,p:id,i:7,cut:true,...cutSite(id,518)}]
  markRevision++;rebuildRig();tick(2)
  const c=rig[id].parts.at(-1),e=c.edges.at(-1),foot=e.foot
  const g=simulation.groups.find(g=>g.e===e),{a:p,b:q}=e
  const V=a.patient.mesh.geometry
  assert(c.free)
  // Open the metatarsophalangeal joints a little for a repeatable
  // transition from the heel to the ball before the toes land.
  e.digits.forEach((row,j)=>{
   row.forEach((q,i)=>{q.bend=i?0:-.076;q.v=0})
   placeRay(e,j)
  })
  setFootVolumes(e)
  const act=new Set()
  for(let j=0;j<V.drawRange.count;j++){
   const i=V.index.array[j]
   if(a.patient.sections.regionAt[i]===id&&V.attributes.bindPoint.getY(i)>=518)act.add(i)
  }
  const verts=Array.from(act)
  function pose(x,y,z,t,r){
   p.px=p.x=x;p.py=p.y=y;p.lift=z-bindHeight(id,p)
   q.px=q.x=x;q.py=q.y=y+e.len*Math.cos(t);q.lift=z+e.len*Math.sin(t)-bindHeight(id,q)
   q.prevLift=q.lift;p.prevLift=p.lift
   p.liftV=q.liftV=e.frameYaw=e.transport=e.rollV=0
   e.framePitch=t
   e.roll=r;c.roll=r+side(id)*.085
   contactBounds()
  }
  const A=V.attributes.position,R=V.attributes.rest
  const pads=[[],[],[]]
  for(const j of verts){
   const y=R.getY(j),z=R.getZ(j),x=R.getX(j)
   const v=(y-540)*59/57,w=(z+4+5*clamp((y-540)/18,0,1))*.94
   const u=(Math.abs(x)-14-clamp((y-570)/26,0,1))*.97-1.07*(id-5)
   const h=(v-43)*soleC+(w-19)*soleD+1.7438*(id-5)
   const height=-(v-43)*soleD+(w-19)*soleC+1.33*(id-5)+.215*h+10
   if(y>550&&height<3&&h+.34*u>-.5&&h+.34*u<6.7)pads[u< -5.5?0:u<3.4?1:2].push(j)
  }
  assert(pads.every(row=>row.length>50))
  const low=arr=>arr.reduce((i,j)=>A.getZ(j)<A.getZ(i)?j:i)
  const {fixtures,props}=a.ward
  let air=0,through=0
  for(const bed of [true,false])for(const [t,r] of [[-.76,0],[-.938,0],[-1.18,0],[.29,Math.PI],[-1.06,Math.PI]]){
   const x=bed?314+side(id)*74:-195,y=bed?388:722
   pose(x,y,94,t,r);simulation.skin.begin();a.render(time+=27);contactBounds()
   const surface=j=>bed?footBed(A.getX(j),A.getY(j)):wardFloorZ
   let z=Infinity
   for(const j of verts)z=Math.min(z,A.getZ(j)-surface(j))
   pose(x,y,94-z-1.62,t,r)
   freeFall(c,q)
   const lo=q.lower
   pose(x,y,94-z-1.62,t,r)
   q.lift=Math.max(q.lift,lo)
   contactBounds();simulation.skin.begin()
   for(let j=0;j<8;j++){bedSupport(g);contactBounds()}
   simulation.skin.sole(g,true);a.render(time+=27);contactBounds()
   let measured=Infinity
   for(const j of verts)measured=Math.min(measured,A.getZ(j)-surface(j))
   const gap=Math.min(...foot.gaps),cell=foot.gaps.indexOf(gap)
   air=Math.max(air,measured)
   through=Math.max(through,-measured)
   assert(gap>-.72&&gap<.16,'lost a pressure sample '+[id,t,r,gap])
   if(r)assert(cell>=7,'inverted contact must move to the dorsal toes')
   else if(t===-.76)assert(cell<2,'heel strike missing')
   else assert(cell>=4&&cell<=6,'weight not on forefoot')
   if(!r&&t===-.938){
    assert(Math.min(...foot.gaps.slice(2,4))>1,'flattened arch')
    if(!bed)assert(nodeHeight(id,q)<wardFloorZ-4,'steering point propped the foot up')
   }
  }
  // Translate a narrow contact under each metatarsal sector. Check
  // both rigid supports and loose articles resting directly on the floor.
  const block=props.add('test-step','step',new T.Group(),{shapes:[{size:[4,4,8],round:.22}],record:false})
  let objectError=0,loaded=0
  for(const fixed of [true,false])for(let j=0;j<3;j++){
   const t=-.92,r=0
   pose(-200,710,130,t,r);simulation.skin.begin();a.render(time+=25)
   const i=low(pads[j])
   const shift=fixed?0:wardFloorZ+8-A.getZ(i)-1.32
   pose(-200,710,130+shift,t,r)
   freeFall(c,q);pose(-200,710,130+shift,t,r)
   block.fixed=fixed;block.pos.set(A.getX(i),A.getY(i),A.getZ(i)-4+1.32+shift)
   block.sleep=true;block.grounded=true
   props.sync(block)
   contactBounds()
   for(let step=0;step<9;step++){fixtures.solve(g);contactBounds()}
   simulation.skin.begin();foot.loads.fill(0);footLoad(g)
   a.render(time+=25)
   objectError=Math.max(objectError,Math.abs(A.getZ(i)-block.z1))
   if(foot.loads[4+j]>.16)loaded++
   block.pos.x-=42;props.sync(block)
   footLoad(g)
   assert(foot.gaps[4+j]>3,'stale support')
   const z=nodeHeight(id,q)
   freeFall(c,q)
   assert(nodeHeight(id,q)<z-.23,'foot stuck after removing object')
  }
  props.remove(block)
  assert(air<.2&&through<.05,'floor or sheet gap '+[air,through])
  assert(objectError<.23&&loaded===6,'lost a supported sector '+[objectError,loaded])
  console.log('foot',id,'air / through / object gap / loaded',air,through,objectError,loaded)
 }
}
