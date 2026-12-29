// Loaded in continuity.cjs. No browser, GPU or remote model is required.
{
 const step=n=>{for(let j=0;j<n;j++)simulate()}
 const patient=a.patient,tool=patient.tissue
 function reset(outfit='sailor'){
  s.outfit=outfit;s.marks=[];s.motion=true;s.detail=true
  s.health=s.mind=100;s.pain=0;grab=null;markRevision++
  for(const id of ids){delete rig[id];delete growing[id]}
  for(const p of [trunkPadding.left,trunkPadding.right]){p.d.fill(0);p.load.fill(0);p.v.fill(0)}
  Object.assign(faceState,{blink:0,flinch:0,stress:0,jaw:0,hair:0,breath:0,orientation:0})
  gaze.x=gaze.y=reaction.pull=0
  spine.head=vec(314,56);spine.neck=vec(314,111)
  rebuildRig();step(38);a.controls.reset(true);a.render(1100)
 }
 const turn=pairTurn({d:100,angle:Math.PI-.11},{d:112,angle:-Math.PI+.15})
 assert(Math.abs(turn-.26)<1e-6)
 assert.equal(pairTurn({d:9,angle:0},{d:19,angle:.8}),0)
 assert.equal(pairZoom({d:19},{d:0}),1)
 console.log('OK  stable two-finger angle at the wrap and at coincident touches')
 function ray(x,y){
  const v=new THREE.Vector3(x,-y,0).project(a.controls.camera)
  return a.controls.hit((v.x+1)*313.5,(1-v.y)*313.5)
 }
 // The scan has a closed skin and separate hair ribbons with free
 // tips. Record the exact tip edges on the intact mesh. A new free
 // edge in either layer, including a cut patch, must fail the test.
 let originalTips
 function verifyEdges(){
  const map=new Map(),E=new Map(),locks=[]
  for(const geo of tool.patch.visible?[g,tool.patch.geometry]:[g]){
   const T=geo.index.array,P=geo.attributes.position.array
   const I=new Int32Array(P.length/3).fill(-1)
   for(let j=0;j<geo.drawRange.count;j++){
    const v=T[j],i=3*v
    if(I[v]!==-1)continue
    const hair=geo===g&&patient.locks.field[v]>0
    const k=(hair?'hair:':'skin:')+[P[i],P[i+1],P[i+2]].join('/')
    if(!map.has(k))map.set(k,map.size)
    I[v]=map.get(k)
    if(hair)locks[I[v]]=Math.min(locks[I[v]]??Infinity,v)
   }
   for(let j=0;j<geo.drawRange.count;j++){
    const a=I[T[j]],b=I[T[j%3===2?j-2:j+1]],k=Math.min(a,b)*1e6+Math.max(a,b)
    E.set(k,(E.get(k)||0)+1)
   }
  }
  const tips=new Set()
  let open=0
  for(const [edge,count] of E)if(count===1){
   const i=locks[Math.floor(edge/1e6)],j=locks[edge%1e6]
   if(i===undefined||j===undefined)open++
   else tips.add(Math.min(i,j)*1e6+Math.max(i,j))
  }
  if(!originalTips){
   assert(tips.size>0,'Missing independent hair ribbons')
   originalTips=tips
  }else assert.deepEqual(tips,originalTips,'Unexpected change to free hair edges')
  return open
 }
 function repaint(){markRevision++;a.render(1100)}
 function snapshot(){
  const G=tool.patch.geometry,data={}
  for(const [key,attr] of Object.entries(G.attributes)){
   data[key]=attr.array.slice(0,tool.stats.vertices*attr.itemSize)
  }
  data.patch=G.index.array.slice(0,G.drawRange.count)
  data.main=g.index.array.slice(0,g.drawRange.count)
  return data
 }
 function verifyRefresh(){
  const marks=s.marks,prior=snapshot()
  s.marks=[];repaint()
  assert(!tool.patch.visible)
  assert.equal(g.drawRange.count,patient.surfaceIndex.triangles.length)
  s.marks=marks;repaint()
  const rebuilt=snapshot()
  for(const [key,field] of Object.entries(prior)){
   const next=rebuilt[key]
   assert.equal(field.length,next.length,key)
   const discrepancy=field.findIndex((x,i)=>!(Math.abs(x-next[i])<.00001))
   assert.equal(discrepancy,-1,'Stale '+key+' data at '+discrepancy)
  }
 }
 reset('underwear')
 assert.equal(verifyEdges(),0,'Open skin before the first inset')
 const trace=[]
 for(let j=-31;j<=31;j+=2){
  const hit=ray(288+Math.sin(j*.1)*2.8,437+j)
  assert.equal(hit.region,5)
  trace.push([hit.x,hit.y,hit.depthZ,.32])
 }
 const m={p:5,i:0,x:trace[0][0],y:trace[0][1],trace:trace.slice(0,13),region:5,spatial:true}
 s.marks=[m];repaint()
 m.trace.push(...trace.slice(13));repaint();verifyRefresh()
 const depths=[tool.stats.depth]
 assert.equal(tool.stats.cortex,0)
 for(const f of [.66,1]){
  for(const p of trace)p[3]=f
  repaint();depths.push(tool.stats.depth)
 }
 assert(depths[0]<1&&depths[1]>2&&depths[1]<4.5&&depths[2]>7)
 assert(tool.stats.cortex>100)
 assert.equal(verifyEdges(),0,'Discontinuity at an inset edge')
 const hit=ray(288,437)
 assert.equal(hit.region,5)
 const fire={i:5,x:hit.x,y:hit.y,p:5,region:5,spatial:true,trace:[[hit.x,hit.y,hit.depthZ,.48]]}
 s.marks.push(fire);repaint()
 fire.trace[0][3]=.94;repaint();verifyRefresh()
 assert(tool.stats.heat>.9)
 s.detail=false;repaint();verifyRefresh()
 s.detail=true;s.outfit='sailor';repaint();verifyRefresh()
 s.marks.splice(0,1);repaint();verifyRefresh()
 const K=cutAnatomy(3,314,205,25,314,25)
 assert.equal(K.cortex,Infinity,'Unwanted bone across abdomen')
 console.log('OK  three depths, welded outline, targeting, heating, setting and outfit changes, cold rebuild parity')
 // Rims, folded sleeves and overlapping UV charts must remain welded
 // even when the tip of a path just grazes the interior of a long edge.
 function stamp(q,i){
  return {i,p:q.p,x:q.x,y:q.y,spatial:true,region:q.region,trace:[[q.x,q.y,q.depthZ,1]]}
 }
 for(const [id,y] of [[5,437],[1,181],[2,218],[0,neckLine]]){
  reset()
  const x=bindX(id,y),q=ray(x,y)
  assert.equal(q.region,id)
  const cut={p:id,id,x,y,cut:true,i:7,neck:!id}
  s.marks=[cut];rebuildRig()
  for(const i of [5,0,7]){
   s.marks=[cut,stamp(q,i)];repaint()
   assert(tool.stats.vertices>0)
   // A clipped triangle references vertices added *after* the raw
   // hair samples. Also catch invalid shader fields on an intact seam.
   for(const name of ['position','normal','lesion','trim']){
    const attr=tool.patch.geometry.attributes[name]
    assert(attr.array.subarray(0,attr.itemSize*tool.stats.vertices).every(Number.isFinite),
     'Non-finite '+name+' on section '+[id,y,i])
   }
   assert.equal(verifyEdges(),0,'Open edge at section '+[id,y,i])
  }
 }
 for(const outfit of ['sailor','underwear']){
  reset(outfit)
  const points=[[268,184],[308,221],[314,271],[313,105],[281,133],[244,287]]
  for(const i of [0,5]){
   s.marks=points.map(([x,y])=>stamp(ray(x,y),i));repaint()
   assert.equal(verifyEdges(),0,'Joint or garment boundary '+[outfit,i])
   step(8);a.render(1275)
   assert.equal(verifyEdges(),0,'Moving surface '+[outfit,i])
  }
 }
 console.log('OK  three tools on four rims and six joint or garment locations per outfit')
 let peak=0,drift=0
 for(const [id,y] of [[1,181],[2,218],[5,337],[5,437],[6,514],[0,neckLine]]){
  reset()
  const before=id?rig[id].main.nodes.at(-1):spine.head
  const initial={x:before.x,y:before.y}
  s.marks=[{p:id,id,x:bindX(id,y),y,cut:true,i:7,neck:id===0}]
  rebuildRig()
  const end=id?rig[id].detached.nodes.at(-1):spine.head
  let last=initial
  for(let j=0;j<=38;j++){
   peak=Math.max(peak,Math.hypot(end.x-last.x,end.y-last.y))
   drift=Math.max(drift,Math.hypot(end.x-initial.x,end.y-initial.y))
   last={x:end.x,y:end.y};simulate()
  }
 }
 assert(peak<5&&drift<13,'Impulse on release '+peak+'/'+drift)
 console.log('OK  six splits, maximum planar displacement per tick',peak.toFixed(2))
 let cone=0,err=0,ellipse=0,loaded=0,bearing=0
 for(const id of [5,6]){
  reset()
  const c=rig[id].main,e=c.edges.at(-1),shin=c.edges.at(-2)
  const vector=e=>new THREE.Vector3(e.b.x-e.a.x,e.b.y-e.a.y,nodeHeight(id,e.b)-nodeHeight(id,e.a))
  for(const [x,y,raise,k] of [[336,425,92,1],[232,324,61,.01],[300,295,129,.44],[251,401,28,0],[269,455,105,0]]){
   const startX=lerp(e.a.bx,e.b.bx,k),startY=lerp(e.a.by,e.b.by,k)
   grab={c,edge:e,n:k>.5?e.b:e.a,k,x:id===5?x:628-x,y,raise,roll:id===5?.85:-.85,startX,startY}
   for(let j=0;j<95;j++){
    if(j===51)grab=null
    // footLoad writes the pressure for the NEXT step. An unloaded
    // forefoot has a longer plantar arc than a foot on the sheet.
    const load=e.foot.loads
    const free=1-Math.max(load[0],load[1],load[4],load[5],load[6])
    const plantar=.505+.079*free,dorsal=.343+.063*free
    simulate()
    const u=vector(e),v=vector(shin)
    const angle=u.angleTo(v)*180/Math.PI
    const pitch=Math.atan2(u.z,Math.hypot(u.x,u.y))-Math.atan2(v.z,Math.hypot(v.x,v.y))
    const yaw=wrap(Math.atan2(-u.x,u.y)-Math.atan2(-v.x,v.y)-(e.rest-shin.rest))
    ellipse=Math.max(ellipse,Math.hypot(pitch/(pitch<0?plantar:dorsal),yaw/.385))
    if(plantar*180/Math.PI<=30.5){loaded=Math.max(loaded,angle);bearing++}
    cone=Math.max(cone,angle)
    err=Math.max(err,Math.abs(u.length()-e.len))
   }
  }
 }
 assert(bearing>0&&bearing<950,'exercise both supported and suspended ankle motion')
 assert(loaded<30.5&&ellipse<=1+1e-8&&err<.0001,'Ankle excursion / stretching '+[loaded,ellipse,err])
 console.log('OK  950 ankle steps at default mobility, peak angle',cone.toFixed(2),'supported',loaded.toFixed(2),'peak ellipse',ellipse.toFixed(6))
}
