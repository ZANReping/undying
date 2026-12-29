// node tests/continuity.cjs --retained-wounds
// Saving the draw range of the main mesh alone loses every refined face.
// Use a real incision and heat on both sides of the elbow, and a separate
// cut on the live torso. Skin, texture, and broad contact must stay separate.
{
 const V=THREE.Vector3,props=a.ward.props,r=a.remnants,archive=new Map()
 const T=a.patient.tissue,A=g.attributes,R=a.patient.sections.regionAt
 wardArchive.ok=()=>true
 wardArchive.put=async(key,value)=>archive.set(key,structuredClone(value))
 wardArchive.get=async key=>structuredClone(archive.get(key))
 wardArchive.forget=async()=>{}
 Object.assign(s,{outfit:'gym',training:{retain:{active:1}},marks:[],loose:{},motion:true,pain:0,detail:true,footwear:barePair()})
 let now=3002
 const apply=(marks,ticks=3)=>{
  s.marks=marks;markRevision++;rebuildRig()
  while(ticks--)simulate()
  a.render(now+=712)
 }
 const run=ticks=>{while(ticks--)props.tick()}
 const cut=(id,y)=>({p:id,id,i:7,cut:true,...cutSite(id,y)})
 function wound(id,y0,i=0,length=14){
  const B=A.bindPoint
  let top=-Infinity,b=-1
  for(let j=0;j<a.patient.vertexCount;j++)if(R[j]===id&&Math.abs(B.getY(j)-y0)<3&&B.getZ(j)>top){top=B.getZ(j);b=j}
  assert(b>=0,'missing landmark '+id+' '+y0)
  const x=B.getX(b),y=B.getY(b),z=B.getZ(b)
  return {i,p:id,region:id,x,y,spatial:true,cloth:false,trace:[[x-3,y-length/2,z,.97],[x,y,z,1],[x+3,y+length/2,z,.97]]}
 }
 function expected(id){
  let count=0,patch=0,depth=0,heat=0
  for(const m of [g,T.patch.geometry]){
   const B=m.attributes.bindPoint,L=m.attributes.lesion,I=m.index.array
   for(let k=0;k<m.drawRange.count;k+=3){
    const v=I[k],j=m===g?v:T.sourceCorner(v)
    if(R[j]!==id||B.getY(v)<143)continue
    count+=3
    if(m!==g)patch+=3
    for(let l=k;l<k+3;l++){depth=Math.max(depth,L.getY(I[l]));heat=Math.max(heat,L.getW(I[l]))}
   }
  }
  return {count,patch,depth,heat}
 }
 function railTrial(p,side){
  const art=p.articulation,hand=art.bodies.at(-1)
  const center=hand.samples[Math.floor(hand.samples.length/2)].at
  props.transport(p,314+side*111-center.x,186-center.y,-28-center.z)
  const before=art.bodies.map(b=>[b.pos.clone(),b.velocity.clone(),b.q.clone()])
  const lift=props.clearBed(p)
  assert(lift>6,'arm placed inside guard')
  assert.equal(props.clearBed(p),0,'placement has to be idempotent')
  for(const [j,b] of art.bodies.entries()){
   const [pos,v,q]=before[j]
   assert(pos.add(new V(0,0,lift)).distanceTo(b.pos)<1e-5)
   assert(b.velocity.equals(v)&&b.q.equals(q),'change of momentum or rotation')
   for(const {at,r} of b.samples)assert(at.z+.01>=a.ward.fixtures.railHeight(at.x,at.y,r),'guard not cleared')
  }
  props.begin(p,hand.pos)
  props.move(314-side*399,375,184)
  run(92)
  assert(hand.pos.z>155,'arm trapped by frame after recovery '+hand.pos.toArray())
  console.log('OK rail side',side,'clearance',lift.toFixed(1),'lift',hand.pos.z.toFixed(1))
  props.release()
  run(58)
 }
 function check(p,stats,side){
  const art=p.articulation
  assert.equal(art.bodies.length,3)
  for(const b of art.bodies)assert(b.volumes.length&&b.radius>2&&Number.isFinite(b.pos.length()))
  const m=p.group.children[0].geometry,L=m.attributes.lesion
  let depth=0,heat=0
  for(let j=0;j<L.count;j++){depth=Math.max(depth,L.getY(j));heat=Math.max(heat,L.getW(j))}
  assert.equal(depth,stats.depth)
  assert.equal(heat,stats.heat)
  assert.equal(m.index.count,stats.count,'retained arm triangle count')
  assert(m.attributes.position.array.every(Number.isFinite))
  assert(m.attributes.normal.array.every(Number.isFinite))
  const hand=art.bodies.at(-1)
  railTrial(p,side)
  props.begin(p,hand.pos)
  assert.equal(props.held,hand)
  // The two rail trials end on opposite sides of the bed, on the floor.
  // Lift clear of the underside before crossing it. Otherwise the restored
  // hand catches on the frame and the elbow test measures an obstruction.
  props.move(hand.pos.x,hand.pos.y,172)
  run(46)
  assert(hand.pos.z>160,'re-gripped hand did not lift from the floor')
  props.move(-172,793,172)
  props.turn(new V(1,0,0),1.53)
  run(132)
  assert(hand.pos.z>p.pos.z+53,'load did not reach elbow')
  assert(m.attributes.position.array.every(Number.isFinite))
  props.release()
  run(52)
  assert(hand.pos.z<90,'released arm does not fall')
  run(340)
  assert(art.bodies.every(b=>b.z0<wardFloorZ+1),'floating while resting')
  console.log('OK',p.label,stats.count/3,'faces including',stats.patch/3,'refined, drag, flex, fall and settle',+depth.toFixed(2),+heat.toFixed(2))
 }
 apply([],26)
 const strokes=[wound(1,175),wound(1,211,5),wound(1,243),wound(2,211)]
 apply([cut(1,143),...strokes])
 assert(T.patch.visible)
 const stats=expected(1)
 console.log('arm only',stats)
 assert(stats.depth>.1&&stats.heat>.1&&stats.patch>100)
 assert.equal(r.capture(),1)
 apply([])
 check([...r.items.values()][0],stats,1)
 const rows=structuredClone(s.remnants)
 r.clear()
 s.remnants=rows
 const old=makeRemnants(THREE,a.model,a.patient,a.loose,props)
 old.ready.then(()=>{
  assert(!old.warning)
  check(old.items.get(rows[0].id),stats,-1)
  old.clear()
 })
}
