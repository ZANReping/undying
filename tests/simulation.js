// R14. Loaded via node tests/continuity.cjs --simulation
// Exercise real surface picks, a cold rebuild after reload and the
// complete 3D release path. No synthetic collision boxes or copied poses.
{
 const {mesh,tissue,organs,sections}=a.patient
 const geo=mesh.geometry,drive=n=>{for(let j=0;j<n;j++)simulate()}
 function refresh(t=1150){markRevision++;a.render(t)}
 function reset(dress='sailor'){
  grab=null;s.marks=[];s.outfit=dress
  s.coma=false;s.detail=s.motion=true;s.health=s.mind=100;s.pain=0
  for(const id of ids){delete rig[id];delete growing[id]}
  for(const p of [trunkPadding.left,trunkPadding.right]){p.d.fill(0);p.load.fill(0);p.v.fill(0)}
  Object.assign(faceState,{blink:0,flinch:0,stress:0,jaw:0,hair:0,breath:0,orientation:0})
  gaze.x=gaze.y=reaction.pull=0
  spine.head=vec(314,56);spine.neck=vec(314,111)
  rebuildRig();drive(20);a.controls.reset(true);refresh()
 }
 function ray(x,y){
  const screen=new THREE.Vector3(x,-y,0).project(a.controls.camera)
  return a.controls.hit((screen.x+1)*313.5,(1-screen.y)*313.5)
 }
 function line(i,x,y,range,power){
  const q=ray(x,y),list=[]
  for(let j=-range;j<=range;j++){
   const p=ray(x+.31*Math.sin(j*.72),y+j)
   assert.equal(p.region,q.region)
   assert.equal(p.fabric,q.fabric)
   list.push([p.x,p.y,p.depthZ,power])
  }
  return {i,p:q.p,x:q.x,y:q.y,region:q.region,spatial:true,trace:list,...surfaceLayer(q)}
 }
 function painted(){
  const count=tissue.stats.vertices
  const lesion=tissue.patch.geometry.attributes.lesion.array
  let vertices=0,depth=0
  for(let i=0;i<count;i++){
   if(lesion[4*i]>.5)vertices++
   depth=Math.max(depth,lesion[4*i+1])
  }
  return [vertices,depth]
 }
 reset('gym')
 for(const i of [0,7]){
  const m=line(i,288,438,21,.95)
  s.marks=[m];openStroke(m,2100)
  refresh(2100)
  const closed=painted()
  a.render(2250)
  const mid=painted()
  a.render(2700)
  const open=painted()
  assert(closed[0]<mid[0]&&mid[0]<open[0]&&closed[1]<.25&&open[1]>4,
   'Stroke should open after contact '+[i,closed,mid,open])
  assert(tissue.stats.opening<4.25)
  const widths=[0,5,10,15,20,25,30,35,40].map(t=>slitProfile(i,.9,40,t,288,420+t,14)[0])
  assert(Math.max(widths[0],widths[8])<.23*widths[4])
  assert(new Set(widths.slice(1,-1).map(x=>x.toFixed(2))).size>=5)
 }
 console.log('OK  narrow first contact, progressive opening, varying width and tapered ends on both tools')
 // With many narrow strokes the first visible symptom of an
 // undersampled brush is a gap at a tip or in a high-curvature span.
 // Check distances in material space after applying the mesh budget.
 {
  const paths=[]
  for(const [id,x,y,h,z] of [[5,289,426,86,12],[6,340,422,83,12],[1,259,192,33,14],[2,370,194,33,14],[3,314,177,61,25]]){
   for(let band=-4;band<=4;band++){
    const trace=[]
    for(let j=-h/2;j<h/2;j+=1.7){
     const hit=a.patient.surfaceIndex.refitPoint(id,[x+band*2.31,j+y,z])
     if(hit)trace.push([...hit.point,.32])
    }
    if(trace.length>5)paths.push({p:id,i:0,cloth:id===3,hair:false,region:id,x,y,spatial:true,outfit:'gym',trace})
   }
  }
  assert.equal(paths.length,45)
  s.marks=paths;refresh()
  const w=tissue.patch.geometry.attributes,count=tissue.stats.vertices
  const cloud=new Map(),cell=(x,y,z)=>(Math.floor(x)*1000+Math.floor(y))*1000+Math.floor(z)
  for(let j=0;j<count;j++)if(w.lesion.getX(j)>.38){
   const p=new THREE.Vector3().fromBufferAttribute(w.bindPoint,j)
   const key=cell(p.x,p.y,p.z)
   if(!cloud.has(key))cloud.set(key,[])
   cloud.get(key).push(p)
  }
  let gap=0
  for(const m of paths)for(const [x,y,z] of m.trace.slice(1,-1)){
   let d=Infinity
   const at=new THREE.Vector3(x,y,z)
   for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++){
    const near=cloud.get(cell(x+i,y+j,z+k))
    if(near)for(const v of near)d=Math.min(d,v.distanceToSquared(at))
   }
   gap=Math.max(gap,Math.sqrt(d))
  }
  assert(gap<.48&&count<80000,'Fine path sampling under load '+gap+'/'+count)
  console.log('OK  45 narrow strokes, peak sample gap',gap.toFixed(3),'on',count,'local vertices')
 }
 const gear=['sailor','classic','gym','underwear']
 for(const dress of gear){
  reset(dress)
  for(const [i,power] of [[0,.32],[5,.61],[0,1],[5,.96]]){
   const mark=line(i,304,194,i?0:10,power)
   s.marks=[mark];refresh()
   assert.equal(mark.cloth,dress!=='underwear')
   assert.equal(tissue.stats.cloth>0,mark.cloth)
   assert.equal(tissue.stats.windows>0,i===0&&power===1)
   s.outfit=dress==='underwear'?'gym':'underwear';refresh()
   const passed=throughPower(i,power,true)>0
   assert.equal(tissue.patch.visible,dress!=='underwear'&&passed,'Garment transfer '+[dress,i,power])
   assert.equal(tissue.stats.cloth,0)
   s.outfit=dress;refresh()
   assert(tissue.patch.visible)
  }
 }
 console.log('OK  separate cloth / exposed skin, thermal insulation and cut-through on all four outfits')
 reset('gym')
 const lung=line(0,299,149,12,1),abdomen=line(0,313,205,12,1)
 s.marks=[lung,abdomen];refresh()
 assert(tissue.stats.windows>0&&organs.group.visible)
 assert.equal(organs.parts.length,26)
 for(const o of organs.parts){
  const geo=o.geometry
  assert(geo.attributes.position.array.every(Number.isFinite)&&geo.attributes.normal.array.every(Number.isFinite))
  assert(geo.boundingSphere.radius>0)
  assert(geo.index.array.every(i=>i<geo.attributes.position.count))
 }
 assert(organs.part('bowel').damage>0&&organs.part('rightLung').damage>0)
 const status=()=>organs.parts.map(p=>p.damage)
 const start=status(),first=organs.part('rightLung').damage
 // A line through the right lung can meet lung and rib on *both*
 // sides. A mid-sternum sample has unambiguous different occluders.
 const at=z=>organs.contacts({...lung,trace:[[314,143,z,1]]}).map(h=>h.part.key)
 assert.deepEqual(at(23),['ribs'])
 assert.deepEqual(at(-20),['spine'])
 // Both signed depth columns must agree with the fast visibility map.
 // Test material gating, opaque bone stops and diminishing energy.
 const layers=organs.atlas,visited=new Set()
 let stacks=0,samples=0
 for(let x=276;x<353;x+=2)for(let y=115;y<267;y+=2)for(const front of [true,false]){
  const j=layers.at(x,y,front)
  if(j<0)continue
  const stack=layers.column(j)
  assert.equal(stack[0].part.index,layers.ids[j]-1)
  assert.equal(stack[0].at,layers.z[j])
  assert(stack.every((m,i)=>m.span>=0&&(!i||((m.at-stack[i-1].at)*(front?1:-1)<=0))))
  const q=a.patient.surfaceIndex.refitPoint(3,[x,y,front?24:-24])
  if(!q)continue
  const touch=(d,i=4)=>organs.contacts({p:y<174?3:4,region:3,i,spatial:true,cloth:false,trace:[[...q.point,d]]})
  assert.equal(touch(.65).length,0)
  // A longer contact can reach beyond the shorter probe's depth.
  const shallow=touch(1),deep=touch(1,6)
  assert(deep.length>=shallow.length)
  samples++
  if(deep.length>1)stacks++
  assert(deep.length<=3)
  for(let i=0;i<deep.length;i++){
   const r=deep[i]
   assert.equal(r.part,stack[i].part)
   if(i>0)assert(r.amount<deep[i-1].amount)
   if(organBone(r.part.index))assert.equal(i,deep.length-1)
   visited.add(r.part.key)
  }
 }
 assert(stacks>100&&visited.size===organs.parts.length,'Depth coverage '+stacks+'/'+visited.size+' missing '+organs.parts.filter(p=>!visited.has(p.key)).map(p=>p.key))
 console.log('OK  ordered depths, bone occlusion, shallow stop, all',visited.size,'parts on',samples,'front and rear contacts')
 s.marks=JSON.parse(JSON.stringify(s.marks));refresh()
 assert.deepEqual(status(),start)
 s.marks.pop();refresh()
 assert.equal(organs.part('bowel').damage,0)
 assert.equal(organs.part('rightLung').damage,first)
 s.detail=false;refresh();assert(!organs.group.visible)
 s.detail=true;s.marks=[];refresh()
 assert(!tissue.patch.visible&&!organs.group.visible&&!status().some(Boolean))
 assert.equal(organs.state.ventilation,1)
 console.log('OK  26 internal meshes, front/back contact, hidden detail, local recovery and restored state')
 function pull(c,x,y,k,count){
  const edge=c.edges.at(-1),{a,b}=edge
  grab={c,n:k>.5?b:a,edge,k,x,y,raise:70,roll:.04,startX:lerp(a.x,b.x,k),startY:lerp(a.y,b.y,k)}
  drive(count)
 }
 function lowest(c){
  const idx=geo.index.array,P=geo.attributes.position.array,B=geo.attributes.bindPoint.array
  let z=Infinity
  for(let j=0;j<geo.drawRange.count;j++){
   const i=idx[j]
   if(sections.regionAt[i]!==c.id||B[3*i+1]<c.start+.02||B[3*i+1]>c.end-.02)continue
   z=Math.min(z,P[3*i+2])
  }
  return z
 }
 let gap=0
 for(const [id,site,x,y,k,extra] of [[5,431,104,544,.35],[6,435,566,521,.76],
  [6,510,515,526,.75],[6,524,504,542,.64],[6,366,520,515,.2,420],[5,342,71,480,.81,477],
  [5,0,150,510,.12],[6,0,490,516,.67]]){
  reset('gym')
  for(const h of [site,extra].filter(Boolean))s.marks.push({p:id,id,x:bindX(id,h),y:h,i:7,cut:true})
  rebuildRig();drive(20)
  const c=rig[id].parts[site?1:0]
  pull(c,x,y,k,54)
  const height=()=>Math.min(...c.nodes.map(n=>nodeHeight(id,n)))
  const held=height()
  grab=null;drive(115);refresh()
  assert(height()<held-72,'Limb did not descend '+[id,site,held,height()])
  if(site){
   const clearance=lowest(c)-wardFloorZ
   assert(clearance>=-.002&&clearance<.48,'Floor gap '+[id,site,clearance])
   gap=Math.max(gap,clearance)
  }else{
   assert(c.overhang&&height()< -96)
   const hip=c.nodes[0]
   assert.equal(hip.x,hip.bx);assert.equal(hip.y,hip.by)
  }
  for(const e of c.edges){
   const {a,b}=e,h=nodeHeight(id,b)-nodeHeight(id,a)
   assert(Math.abs(Math.hypot(b.x-a.x,b.y-a.y,h)-e.len)<.002,'Extended bone')
  }
  pull(c,site?155:bindX(id,510),490,k,60)
  assert(Math.max(...c.nodes.map(n=>nodeHeight(id,n)))>24,'Unresponsive re-grab')
  grab=null
 }
 console.log('OK  six loose drops and two attached legs on both sides, re-grab, peak floor gap',gap.toFixed(3))
}
