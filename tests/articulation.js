// node tests/continuity.cjs --articulation
// Use actual picked mesh coordinates and a single small fixture. Keep
// the wrist/ankle frame still to isolate the local joint response.
{
 const {precision:pr,sections}=a.patient,B=g.attributes.bindPoint.array
 const {props,fixtures}=a.ward,V=THREE.Vector3
 const short=a=>a.map(x=>Number(x).toFixed(2)).join('/')
 Object.assign(s,{outfit:'gym',pain:0,motion:true,detail:true,footwear:barePair()})
 for(let i=0;i<30;i++)simulate()
 a.render(2010)
 let time=2200
 for(const id of [1,2,5,6]){
  const c=rig[id].main,e=c.edges.at(-1),hand=id<3,sg=side(id)
  const start=hand?263:518,q=e.arch
  const group=simulation.groups.find(g=>g.e===e)
  function pose(){
   for(const n of c.nodes){
    n.x=n.px=314+sg*65;n.y=n.py=n.by-(hand?0:140)
    n.z=n.liftV=0;n.lift=102-bindHeight(id,n)
   }
   e.roll=c.roll=0;e.mount=0
   if(!hand)c.roll=sg*.085
  }
  function step(n){
   for(let j=0;j<n;j++){
    e.live=false
    contactBounds();stepDigits(c,e)
   }
   contactBounds();a.render(time+=67)
  }
  function heads(){
   return hand?e.contacts.slice(0,4).map(a=>a.root.v):e.foot.points.map(a=>a[0].z*soleC-a[0].y*soleD)
  }
  pose();step(60)
  const root=heads()
  const ax=hand?8:6,ay=hand?16:41,az=hand?2:16
  let best=1e6,index,point
  for(let i=0;i<a.patient.scanned;i++){
   if(sections.regionAt[i]!==id)continue
   const k=i*3,py=B[k+1]-start
   if(Math.abs(py-ay)>7)continue
   const u=(B[k]-bindX(id,B[k+1]))*sg
   const dist=(u-ax)**2+(py-ay)**2+(B[k+2]-az)**2*.39
   if(dist>=best)continue
   const p={p:hand?id+8:id+2,anchor:[i,i,i,1,0,0],x:B[k],y:B[k+1],depthZ:B[k+2],region:id,c}
   if(pr.find(p)?.zone!=='skin')continue
   point=p;best=dist;index=i
  }
  assert(point,'No grippable outer surface on '+id)
  const orig=new V().fromBufferAttribute(position,index)
  pr.begin(pr.find(point),point)
  pr.move(new V(sg*4,hand?0:-9,-9),.31)
  step(30)
  const delta=()=>heads().map((h,i)=>h-root[i])
  const draw=new V().fromBufferAttribute(position,index)
  const response=delta(),stroke=orig.distanceTo(draw)
  assert(q.controls&&q.count===(hand?4:5))
  assert(stroke>2&&stroke<8,'Detached skin at grip '+id)
  assert(Math.abs(response.at(-1))>2&&Math.abs(response[0])<.44*Math.abs(response.at(-1)),
   'Palm or forefoot moved as a rigid plate '+short(response))
  // Every metacarpal or metatarsal must remain a rigid parent even
  // when the skin is shared. Check orthonormality and handedness.
  for(let k=0;k<q.mat.length;k+=12){
   const row=j=>new V(q.mat[k+j*4]+(j===0),q.mat[k+j*4+1]+(j===1),q.mat[k+j*4+2]+(j===2))
   const x=row(0),y=row(1),z=row(2)
   for(const v of [x,y,z])assert(Math.abs(v.lengthSq()-1)<1e-7)
   assert(x.cross(y).distanceTo(z)<1e-7)
  }
  if(!hand)for(let j=0;j<5;j++){
   const p=footBones[id][j],row=e.foot.points[j]
   for(let i=1;i<p.length;i++){
    const length=new V(...p[i]).distanceTo(new V(...p[i-1]))
    const actual=new V().copy(row[i]).distanceTo(row[i-1])
    assert(Math.abs(length-actual)<1e-6,'Metatarsal transform stretched a phalanx')
   }
  }
  pr.release(false);step(42)
  assert(!q.controls&&delta().every(x=>Math.abs(x)<.06),'Failed to settle on release '+id)
  const hit=group.spans.find(s=>hand?s.kind==='digit'&&s.digit===0&&s.startAt>18:s.kind==='toe'&&s.toe===0&&s.phalanx===1)
  const pt=hit.b
  const block=props.add('check-spacer','joint-test',new THREE.Group(),{shapes:[{size:[2.8,2.8,5],round:.29}],record:false})
  block.fixed=true;block.pos.set(pt.x,pt.y,pt.z-hit.r-2.5+1.62)
  block.sleep=true;block.grounded=true;props.sync(block)
  const origBend=e.digits[0].map(v=>v.bend)
  let strength=0,gap=Infinity
  for(let j=0;j<30;j++){
   pose();contactBounds()
   fixtures.solve(group)
   pose();contactBounds()
   stepDigits(c,e)
   contactBounds()
   strength=Math.max(strength,Math.abs(e.arch?.ray[0].load||0))
   if(j>20)gap=Math.min(gap,pt.z-block.z1-hit.r)
  }
  const reaction=e.digits[0].map((v,i)=>v.bend-origBend[i])
  assert(strength>.06&&gap>-.18&&gap<.23,'Pad missed a narrow support '+id+' '+gap)
  assert(Math.max(...reaction.map(Math.abs))>.05,'No joint reaction to local contact')
  console.log('OK  limb',id,'head displacements',short(response),'block gap',gap.toFixed(3),'reaction',short(reaction))
  props.remove(block)
  pose();step(30)
  // Grab skin using the regular drag mode. A pick spanning two
  // phalanges keeps its barycentric weight, not a whole-hand torque.
  const ft=a.patient.feet,h=scanRefinement
  const bottom=hand?h.handStart:ft.start,top=hand?bottom+h.handCount:ft.end
  const tips=Array(5).fill(null)
  for(let i=bottom;i<top;i++){
   if(sections.regionAt[i]!==id)continue
   const best=pr.digit({region:id,c,anchor:[i,i,i,1,0,0]})
   if(!best||tips[best.f]?.along>=best.along)continue
   tips[best.f]={i,along:best.along}
  }
  for(let f=0;f<5;f++){
   const {i}=tips[f],last=e.digits[f].length
   const contacts=simulation.skin.gripSensors(e,[i,i,index,.2,.55,.25])
   const key=q.ray[f].touch.indexOf(contacts[0].touch)
   const old=e.digits.map(row=>row.map(t=>t.bend))
   const k=.82,{a:m,b:n}=e,x=lerp(m.x,n.x,k),y=lerp(m.y,n.y,k)
   grab={c,edge:e,k,n,x,startX:x,y,startY:y,height:lerp(m.lift,n.lift,k)+8,spatial:true,contacts:contacts.slice(0,1)}
   if(!hand){grab.y-=9;grab.height-=11}
   for(let j=0;j<15;j++){
    solveGrab(true);pose();contactBounds();stepDigits(c,e)
   }
   grab=null
   const change=e.digits.map((row,j)=>Math.max(...row.map((t,k)=>Math.abs(t.bend-old[j][k]))))
   assert(key===last&&contacts.length===2&&contacts[0].weight===.75&&contacts[1].weight===.25,
    'Incorrect distal pickup '+[id,f,key,last])
   assert(change[f]>.055&&change.every((x,j)=>f===j||x<.046),
    'Drag pressure not local '+[id,f,short(change)])
   step(48)
  }
  console.log("OK  limb",id,"ordinary drag on 5 distal joints, mixed picks and release")
 }
}
