// Actual PBD contacts, not a copy of the activation curve.
{
 avatar=a
 const tick=n=>{while(n--)simulate()}
 const knees=()=>[5,6].map(id=>rig[id].main.nodes[1].x)
 const flex=()=>[5,6].flatMap(id=>rig[id].main.edges.at(-1).digits.map(row=>row.reduce((v,q)=>v+q.bend,0)))
 Object.assign(s,{outfit:'gym',marks:[],motion:true,health:100,mind:100,coma:false,pain:0,footwear:barePair(),loose:{}})
 for(const floor of [false,true]){
  s.roomHidden=floor?{bed:true}:{}
  for(const id of ids)delete rig[id]
  resetCarrier();rebuildRig(true);a.ward.syncEquipment();tick(150)
  const start=knees(),rest=flex()
  hitImpulse(3,317,187,2,null)
  let peak=0
  for(let i=0;i<76;i++){
   if(i<12)startLegReflex(.6)
   tick(1)
   assert(legReflex.level>=0&&legReflex.level<=1)
   const moved=knees().map((x,j)=>(x-start[j])*(j?-1:1))
   peak=Math.max(peak,...moved)
   if(i===10){
    assert(moved.every(x=>x>2.1&&x<5.6),'bilateral adduction '+moved)
    const toes=flex().map((x,j)=>x-rest[j])
    assert(toes.every(x=>x>.12&&x<.45),'ten simultaneous flexors '+toes)
   }
   if(i>=28)assert.equal(legReflex.level,0)
  }
  assert(peak<5.7)
  knees().forEach((x,j)=>assert(Math.abs(x-start[j])<.18))
  flex().forEach((x,j)=>assert(Math.abs(x-rest[j])<.018))
  console.log(floor?'floor':'mattress','peak knee travel',peak.toFixed(3),'all ten toes curled and relaxed')
 }
 // Rotate a posed leg freely in space. Its tangent must point inward
 // in the body's own frame. A held leg keeps the active grip.
 const V=THREE.Vector3,d=trunk.upper
 for(const roll of [0,.9,Math.PI,4.3]){
  d.frame.q.setFromAxisAngle(new V(0,1,0),roll);refreshFrame(d)
  const c=rig[6].main,e=c.edges[0],normal=bodyVector(new V(),d,1,0,0,false,278)
  const pos=q=>new V(q.x,q.y,nodeHeight(6,q))
  const root=bodyPoint(new V(),d,e.a.bx,e.a.by,bindHeight(6,e.a))
  for(const n of [e.a,e.b]){
   const p=n===e.a?root:root.clone().addScaledVector(bodyVector(new V(),d,0,.18,.984,false,278).normalize(),e.len)
   n.x=n.px=p.x;n.y=n.py=p.y;n.prevLift=n.lift=p.z-bindHeight(6,n);n.z=0
  }
  const prev=pos(e.b)
  c.overhang=true
  startLegReflex(.9)
  for(let i=0;i<8;i++){stepLegReflex();contractThigh(c)}
  assert(pos(e.b).sub(prev).dot(normal)<-3,'missed a seated hip after rotation')
  grab={c,n:e.b};const held=pos(e.b)
  for(let i=0;i<24;i++){stepLegReflex();contractThigh(c)}
  assert(held.equals(pos(e.b)))
  grab=null
 }
 console.log('OK seated, rolled, held and sustained stimuli')
}
