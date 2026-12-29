// Loaded by continuity.cjs inside the same module scope as the game.
{
 const thorough=process.argv.includes('--sweep')
 const {bindPoint,feature}=g.attributes
 const v=position.array,sec=a.patient.sections
 const diff=(i,j)=>Math.hypot(v[3*i]-v[3*j],v[3*i+1]-v[3*j+1],v[3*i+2]-v[3*j+2])
 function step(count){
  for(let j=0;j<count;j++)simulate()
 }
 function reset(outfit='sailor'){
  s.outfit=outfit;grab=null;s.marks=[]
  for(const id of ids){delete growing[id];delete rig[id]}
  Object.assign(faceState,{blink:0,flinch:0,stress:0,jaw:0,clench:0,biteAge:Infinity,biteForce:0,biteSide:1,hair:0,breath:0,orientation:0})
  gaze.x=gaze.y=reaction.pull=0
  spine.head=vec(314,56);spine.neck=vec(314,111)
  rebuildRig();step(15)
 }
 function pull(id,x,y,raise,roll,k=0){
  const c=rig[id].main,edge=c.edges[2],{a,b}=edge
  grab={c,edge,k,n:k>.5?b:a,x,y,raise,roll,startX:lerp(a.bx,b.bx,k),startY:lerp(a.by,b.by,k)}
 }
 function finite(){
  assert(position.array.every(Number.isFinite),'Nonfinite vertex')
  assert(normal.array.every(Number.isFinite),'Nonfinite normal')
  assert(g.drawRange.count<=g.index.count,'Index overflow')
 }
 // Opposite faces of thin locks share positions. Smoothing a UV seam
 // must not reverse either face, or modify the coordinates or the atlas.
 {
  const scan=unpackScan(),src=scan.src,before=src.slice()
  combNormals(scan)
  let changed=0,least=1
  for(let i=0;i<scan.n;i++){
   const j=i*8
   for(let k=0;k<5;k++)assert.equal(src[j+k],before[j+k],'Hair treatment changed mesh or UV')
   const x=src[j+5],y=src[j+6],z=src[j+7]
   const u=before[j+5],v=before[j+6],w=before[j+7]
   if(x===u&&y===v&&z===w)continue
   assert.equal(scan.region[i],0,'Strand filter touched another part')
   assert(Math.abs(Math.hypot(x,y,z)-1)<.0001,'Invalid strand normal')
   least=Math.min(least,(x*u+y*v+z*w)/Math.hypot(u,v,w))
   changed++
  }
  assert(changed>1000&&least>0,'Missing or inverted lighting normals')
  console.log('OK  strand smoothing preserves both sides, original positions and UV coordinates')
 }
 // Count welded edges also for each of the three replacement patterns.
 for(const outfit of ['classic','gym','underwear']){
  reset(outfit);a.render(900);finite()
  const map=new Map(),F=g.index.array
  for(let j=0;j<g.drawRange.count;j++){
   const i=welded[F[j]],h=welded[F[j%3===2?j-2:j+1]]
   const key=Math.min(i,h)*rest.count+Math.max(i,h)
   map.set(key,(map.get(key)||0)+1)
  }
  for(const [edge,count] of map)if(count===1)assert(a.patient.locks.field[Math.floor(edge/rest.count)]>0&&a.patient.locks.field[edge%rest.count]>0,'Open skin seam on '+outfit+' at '+edge)
 }
 reset()
 a.render(1000)
 const start=v.slice(),originalCount=g.drawRange.count
 Object.assign(faceState,{blink:1,jaw:1})
 a.render(1010)
 let lid=0,depth=0
 for(let j=0;j<a.patient.scanned;j++){
  const d=start[3*j+2]-v[3*j+2]
  if(feature.getX(j)>.84)lid=Math.max(lid,Math.abs(d))
  if(feature.getX(j)<-.84)depth=Math.max(depth,d)
 }
 assert(lid>.25&&depth>2.65,'Face must move physically')
 assert.equal(g.drawRange.count,originalCount,'Blinking changed the topology')
 console.log('OK  closed garment seams, moving lids and recessed mouth')

 // Small triangles at the lashes used to stretch across the iris when
 // a UV copy was missed. Bound their extension throughout a full blink.
 const eyeEdges=[],edgeKeys=new Set()
 for(let j=0;j<g.drawRange.count;j++){
  const i=idx[j],h=idx[j%3===2?j-2:j+1]
  const key=Math.min(i,h)*rest.count+Math.max(i,h)
  const x=Math.abs(rest.getX(i)-.46),y=rest.getY(i),z=rest.getZ(i)
  if(x<19||x>30||y<55||y>70||z<25||z>38||edgeKeys.has(key))continue
  const length=Math.hypot(rest.getX(i)-rest.getX(h),rest.getY(i)-rest.getY(h),rest.getZ(i)-rest.getZ(h))
  if(length<.001||length>1.2)continue
  eyeEdges.push([i,h,length]);edgeKeys.add(key)
 }
 assert(eyeEdges.length>7000,'Missing eye refinement')
 let stretch=0
 faceState.jaw=0
 for(faceState.blink of [0,.17,.32,.48,.63,.8,1]){
  a.render(1040)
  for(const [i,h,length] of eyeEdges)stretch=Math.max(stretch,diff(i,h)/length)
 }
 assert(stretch<2.6,'Spike at an outer lash '+stretch)
 console.log('OK ',eyeEdges.length,'outer-eye edges at seven stages of a blink')

 // The opposite points of a finger ring must retain their base distance.
 // Also check the conservative gap between neighbouring finger envelopes.
 const meta=new Float32Array(scanBuffer(scanRefinement.handData))
 const diameters=[],rings=[null,[[],[],[],[],[]],[[],[],[],[],[]]]
 for(let i=0;i<scanRefinement.handCount;){
  const f=meta[i*7],along=meta[i*7+1]
  if(f<0){i++;continue}
  let end=i+1
  while(end<scanRefinement.handCount&&meta[end*7]===f&&meta[end*7+1]===along)end++
  const size=end-i,id=rest.getX(scanRefinement.handStart+i)<0?1:2
  let radius=0
  const root=scanRefinement.handStart+i
  for(let j=i;j<end;j++){
   radius=Math.max(radius,Math.hypot(meta[7*j+2],meta[7*j+3]))
   if(j-i>=size/2||size===1)continue
   const len=Math.hypot(...[2,3].map(k=>meta[7*j+k]-meta[7*(j+size/2)+k]))
   diameters.push([scanRefinement.handStart+j,scanRefinement.handStart+j+size/2,len])
  }
  rings[id][f].push({a:root,b:root+Math.floor(size/2),radius})
  i=end
 }
 let delta=0,gap=Infinity
 const webFaces=[]
 for(let i=0;i<g.drawRange.count;i+=3){
  const face=g.index.array.subarray(i,i+3)
  if(!face.every(j=>j>=scanRefinement.handStart&&j<scanRefinement.handStart+scanRefinement.handCount))continue
  if(face.some(j=>meta[(j-scanRefinement.handStart)*7]<-1))webFaces.push(Array.from(face,j=>j*3))
 }
 assert(webFaces.length>100,'Missing webs between fingers')
 function inspectFingers(id,measureWidth=false){
  a.render(1250)
  const N=normal.array
  for(const [i,j,k] of webFaces){
   const ax=v[j]-v[i],ay=v[j+1]-v[i+1],az=v[j+2]-v[i+2]
   const bx=v[k]-v[i],by=v[k+1]-v[i+1],bz=v[k+2]-v[i+2]
   const x=ay*bz-az*by,y=az*bx-ax*bz,z=ax*by-ay*bx
   const d=x*(N[i]+N[j]+N[k])+y*(N[i+1]+N[j+1]+N[k+1])+z*(N[i+2]+N[j+2]+N[k+2])
   assert(d>0,'Inverted or collapsed finger web at '+i/3)
  }
  if(measureWidth)for(const [i,j,r] of diameters)delta=Math.max(delta,Math.abs(diff(i,j)/r-1))
  for(const chain of rings[id])for(const ring of chain){
   const {a,b}=ring
   ring.x=.5*(v[3*a]+v[3*b])
   ring.y=.5*(v[3*a+1]+v[3*b+1])
   ring.z=.5*(v[3*a+2]+v[3*b+2])
  }
  for(const [f,h] of [[0,1],[1,2],[2,3],[0,4],[1,4],[2,4],[3,4]]){
   for(const i of rings[id][f])for(const j of rings[id][h]){
    const d=Math.hypot(i.x-j.x,i.y-j.y,i.z-j.z)-i.radius-j.radius
    gap=Math.min(gap,d)
   }
  }
 }
 reset()
 for(const [id,x,y,lift,roll,blink,frames] of [
  [1,0,0,null,0,0,45],[1,170,212,40,.44,0,38],[1,153,154,86,-1,1,40],
  [2,450,245,70,1.2,0,40],[2,338,300,4,-1.3,.6,30],[2,338,300,null,0,0,60]
 ]){
  if(lift==null)grab=null
  else pull(id,x,y,lift,roll)
  faceState.flinch=blink;step(frames)
  inspectFingers(id,true)
 }
 assert(delta<.003,'Finger diameter changed by '+delta)
 let seed=2718
 function random(){seed=seed*16807%2147483647;return seed/2147483647}
 const poses=thorough?54:8
 for(let i=0;i<poses;i++){
  reset()
  const id=1+i%2,x=130+random()*310,y=50+random()*230,roll=random()*3-1.5,raise=random()*85
  faceState.flinch=random()
  pull(id,x,y,raise,roll,random())
  step(32);inspectFingers(id)
 }
 assert(gap>0,'Intersecting finger rings')
 console.log('OK  six wrist movements, maximum diameter change '+(100*delta).toFixed(3)+'%, '+poses+' extra finger poses, minimum gap '+gap.toFixed(3))

 // No spin from a flat wrist on the first frame. Splitting a posed
 // limb must preserve the distal joint angles and instantaneous speeds.
 {
  const angles=id=>{
   const tip=rig[id].parts.at(-1).edges.at(-1)
   return [tip.roll,tip.rollV,...tip.digits.flatMap(f=>f.flatMap(j=>[j.bend,j.v]))]
  }
  reset()
  for(const id of [1,2])delete rig[id]
  rebuildRig();step(1)
  const first=[1,2].map(angles)
  step(64)
  for(const id of [1,2]){
   const settled=angles(id)
   assert(Math.abs(first[id-1][0]-settled[0])<.035,'Wrist opened at the wrong angle')
   assert(first[id-1].every((x,i)=>Math.abs(x-settled[i])<.12),'Finger popped on frame one')
  }
  for(const id of [1,2]){
   reset()
   pull(id,314+side(id)*145,183,66,-side(id)*1.02)
   faceState.flinch=.93;step(58);grab=null
   for(const y of [197,239]){
    const before=angles(id)
    s.marks.push({id,p:id,y,cut:true});rebuildRig()
    assert.deepEqual(angles(id),before,'Rebuilt limb lost distal motion')
    step(23);a.render(1300);finite()
   }
  }
  console.log('OK  neutral wrists on first frame, both hands retain motion over repeated splits')
 }

 // Inspect the transition through opposition, including strong flexion
 // and release. Check local movement so fast drags do not mask a snap.
 if(thorough){
  let jump=0
  for(const move of [[1,155,167,70,.64,0],[2,314,174,28,-.23,.53],[1,303,158,44,-1.1,0],
                     [2,338,300,4,-1.3,.95],[1,211,211,52,-.8,.7],[2,296,240,49,1.3,.3]]){
   reset();step(19);pull(...move)
   const id=move[0],e=rig[id].main.edges[2]
   let last
   for(let t=0;t<102;t++){
    faceState.flinch=t>=15&&t<43?1:0
    if(t===62)grab=null
    simulate();inspectFingers(id,true)
    const tip=e.tracks[4].slice(33*digitStride,33*digitStride+3)
    if(last)jump=Math.max(jump,Math.hypot(...tip.map((x,i)=>x-last[i])))
    last=tip
   }
  }
  assert(jump<4.5&&gap>0&&delta<.003,'Finger discontinuity '+[jump,gap,delta])
  console.log('OK  612 frames of thumb motion, max local step',jump.toFixed(3),'minimum finger gap',gap.toFixed(3))
 }
 // Change the pivot of the same loose segment. The unsupported end
 // must hang lower, with no side-on lock inherited from its bind pose.
 {
  let drop=1
  for(const id of [1,2])for(const y of [218,263,268])for(const k of [0,1]){
   reset()
   s.marks.push({id,p:id,y,cut:true});rebuildRig()
   const c=rig[id].detached,h=c.edges.at(-1)
   const edge=k?h:c.edges[0],n=k?edge.b:edge.a
   grab={c,edge,n,x:314+side(id)*83,y:221,raise:110,k,roll:0,startX:n.x,startY:n.y}
   step(100)
   const d=nodeHeight(id,h.b)-nodeHeight(id,h.a)
   drop=Math.min(drop,(k?d:-d)/h.len)
   assert(Math.abs(Math.cos(h.roll))>.42,'Side-locked wrist '+h.roll)
  }
  assert(drop>.55,'Unsupported hand did not swing down '+drop)
  console.log('OK  12 loose hand grips, minimum vertical fraction',drop.toFixed(3))
 }
 // A wrist and forearm can almost align with gravity while their bed
 // projections point in opposite directions. Inspect the actual wrist
 // triangles while that angle opens, closes and reverses.
 if(thorough){
  reset();step(41)
  s.marks=[{p:1,id:1,y:211,cut:true}];rebuildRig()
  const c=rig[1].detached,edge=c.edges[0],hand=c.edges.at(-1)
  for(const n of c.nodes){
   n.x=n.px=n.bx-20;n.y=n.py=n.by;n.z=n.vz=n.lift=n.liftV=0
  }
  grab={c,edge,n:edge.a,k:0,x:231,y:221,raise:110,roll:0,startX:edge.a.x,startY:edge.a.y}
  step(130);a.render(1000)
  const wrist=[],N=normal.array
  for(let j=0;j<g.drawRange.count;j+=3){
   const i=idx[j],h=bindPoint.getY(i)
   if(sec.regionAt[i]===1&&h>=250&&h<=274)wrist.push([3*i,3*idx[j+1],3*idx[j+2]])
  }
  let spread=0
  for(let frame=0;frame<=178;frame++){
   const t=Math.PI*frame/178
   grab.y=221+12*Math.sin(2*t)*Math.sin(t)**2
   grab.x=231+3.8*Math.sin(3*t)*Math.sin(t)
   grab.raise=110-5.5*Math.sin(2*t)*Math.sin(t)
   simulate()
   if(frame%5&&frame!==178)continue
   a.render(1010+frame*1000/60)
   spread=Math.max(spread,Math.abs(wrap(edge.yaw-hand.yaw)))
   for(const [i,j,k] of wrist){
    const x=v[j]-v[i],y=v[j+1]-v[i+1],z=v[j+2]-v[i+2]
    const u=v[k]-v[i],w=v[k+1]-v[i+1],h=v[k+2]-v[i+2]
    const d=(y*h-z*w)*(N[i]+N[j]+N[k])+(z*u-x*h)*(N[i+1]+N[j+1]+N[k+1])
          +(x*w-y*u)*(N[i+2]+N[j+2]+N[k+2])
    assert(d>=0,'Inverted wrist triangle at '+[frame,i/3])
   }
  }
  assert(spread>2.25&&wrist.length>450,'Missed the vertical wrist pose')
  console.log('OK ',wrist.length,'wrist triangles across a full pendulum swing')
 }

 // Contact residuals are measured on the full set of finite 3D spans.
 let peak=0,settled=0,lengthError=0
 function stress(id,x,y,lift,roll,k){
  reset();pull(id,x,y,lift,roll,k)
  for(let i=0;i<36;i++){
   simulate()
   const hit={depth:0}
   for(const [A,B] of simulation.pairs){
    if(A.off||B.off||disjoint(A,B))continue
    narrowPair(A,B,hit)
   }
   peak=Math.max(peak,hit.depth)
   if(i>=28)settled=Math.max(settled,hit.depth)
   for(const c of simulation.chains)for(const {id,a,b,len} of c.edges){
    const d=Math.hypot(b.x-a.x,b.y-a.y,nodeHeight(id,b)-nodeHeight(id,a))
    lengthError=Math.max(lengthError,Math.abs(d-len))
   }
  }
 }
 seed=1401
 const count=thorough?100:16
 for(let i=0;i<count;i++){
  const id=ids[i%4],arm=id<3
  const x=314+(random()*2-1)*(arm?188:230)
  const y=arm?random()*254+40:random()*253+314
  const roll=arm?random()*2.6-1.3:random()*1.2-.6
  stress(id,x,y,random()*96-10,roll,random())
 }
 assert(peak<3.1&&settled<.3,'Unresolved contact '+peak+'/'+settled)
 assert(lengthError<1e-5,'Bone stretch '+lengthError)
 console.log('OK  '+count+' pulls, peak / late contact depth '+peak.toFixed(3)+' / '+settled.toFixed(3))

 // Exercise all four cuts at once. For each cap check the outer ring
 // against both the UV copies and the actual width of its local outline.
 const armCuts=[135,135.2,137,137.15,139.99,140,145,149,151.7,152.2,160,165.5,171,182,188,190.1,192,193,195.1,202.4,211.1,214,221,232,242.4,255,261,263,266.7,268]
 const legCuts=[337,337.1,343,350,359,366.7,370,374,381.3,386,389,391.5,392,393,397,399.5,402,410,415,420,437,448,465,477,498,512,516.5,518,526,533]
 let maximum=0,groups=0,total=0
 function cutAt(arm,leg,pose){
  s.marks=ids.map(id=>({id,y:id<3?arm:leg,cut:true,r:10}))
  rebuildRig()
  a.patient.connect(s.outfit==='sailor')
  assert.equal(sec.stats.boundaries,0,'Open cap boundary at '+arm+'/'+leg)
  assert(sec.stats.used>0&&sec.stats.used<=sectionSlots)
  maximum=Math.max(maximum,sec.stats.used)
  groups++
  const sides=new Set()
  for(const piece of sec.pieces)if(piece.r>4.1)sides.add(piece.side.key)
  assert.equal(sides.size,8,'Missing main surface on a split limb')
  if(!pose)return
  step(12);a.render(2120);finite()
  total++
  for(const piece of sec.pieces)for(const p of piece.loop){
   const rim=p.rings[0].v
   for(const {v:i} of p.skin)assert.equal(diff(i,rim),0,'Skin-to-cap gap')
  }
  const F=g.index.array
  for(let j=0;j<g.drawRange.count;j++){
   const i=F[j],b=F[j%3===2?j-2:j+1]
   const x=v[3*i]-v[3*b],y=v[3*i+1]-v[3*b+1],z=v[3*i+2]-v[3*b+2]
   if(x*x+y*y+z*z>37*37)assert.fail('Tear at edge '+i+'/'+b)
  }
 }
 reset()
 for(let i=0;i<armCuts.length;i++){
  if(thorough||i%5===0||i===29)cutAt(armCuts[i],legCuts[i],true)
 }
 if(thorough)for(let j=0;j<395;j++)cutAt(135+141*j/394,306+238*j/394,false)
 for(const dress of ['classic','gym','underwear']){
  reset(dress)
  for(const h of [135,151,159.4,166,169,171.5,263]){
   cutAt(h,337+(h-135),true)
   if(Number.isInteger(h)&&h<170)for(const [p,q] of sec.segments){
    if(p.piece.side.id<3)assert(diff(p.rings[0].v,q.rings[0].v)>.001,'Degenerate sleeve cut')
   }
  }
 }
 console.log('OK  '+groups+' cut groups ('+4*groups+' cross-sections), '+total+' posed groups, peak extra vertices '+maximum)
 for(const dress of ['sailor','classic','gym','underwear']){
  reset(dress)
  cutAt(151,367,true)
  for(const m of s.marks)growing[m.id]={m,start:4000,endY:m.y}
  s.marks=[]
  rebuildRig()
  for(const t of [4000,4180,4620,4880,5125]){
   updateRegrowth(t);step(4);a.render(t);finite()
   assert.equal(sec.stats.used,0)
   const last={}
   // Inspect only vertices referenced by the garment currently being rendered.
   for(let i=0;i<g.drawRange.count;i++){
    const j=g.index.array[i],id=sec.regionAt[j],h=growing[id]
    if(!h||bindPoint.getY(j)<h.endY+14)continue
    if(last[id]!=null)assert.equal(diff(j,last[id]),0,'Visible tail on regrowing limb '+id+' in '+dress+' at '+t+' on '+j+' (near '+last[id]+')')
    last[id]=j
   }
   contactBounds()
   for(const group of simulation.groups){
    if(!group.e||group.off)continue
    const {a,b,id}=group.e
    const h=growing[id].endY
    assert(a.by<h,'Hidden bone still colliding')
    for(const v of group.spans)if(v.r){
     const end=lerp(a.by,b.by,Math.max(v.a.k,v.b.k))
     assert(end<h+.001,'Contact beyond regrowing surface')
    }
   }
  }
  updateRegrowth(5160);step(12);a.render(5160);finite()
  assert(!ids.some(id=>growing[id]),'Regrowth never finished')
 }
 console.log('OK  continuous regrowth for all four outfits')
 // A collapsed palm must disappear from ray picking and become pickable
 // again when the regrowth animation completes.
 for(const outfit of ['sailor','gym']){
  reset(outfit);step(30)
  const c=rig[1].main,e=c.edges.at(-1),mesh=a.patient.mesh
  const ray=new THREE.Raycaster()
  function palmHit(){
   const x=lerp(e.a.x,e.b.x,.45),y=lerp(e.a.y,e.b.y,.45)
   ray.set(new THREE.Vector3(x,-y,760),new THREE.Vector3(0,0,-1))
   return ray.intersectObject(mesh,false).some(p=>mesh.userData.pick(p).c===c)
  }
  a.render(900);assert(palmHit())
  growing[1]={m:{y:151},start:900,endY:151}
  for(const elapsed of [0,500,735,820,1135]){
   updateRegrowth(900+elapsed);a.render(900+elapsed)
   assert.equal(palmHit(),elapsed>1100,'Incorrect pick on regrowing hand')
  }
 }
 if(thorough){
  let trials=0,worst=0
  for(const id of ids)for(const h of (id<3?[135,151,190,191.2,193,195.1,199,258,260,261.3,262,263,265.2,268]:
   [337,365,388,390,393.8,394.2,400,515.8,516.9,518,520.1,528,533])){
   reset()
   s.marks=[{id,y:h,cut:true}]
   rebuildRig()
   const c=rig[id].detached,e=c.edges[0]
   for(let i=0;i<82;i++){
    if(i===14)grab={c,n:e.a,edge:e,k:0,x:350,y:191,raise:85,roll:1.1,startX:e.a.bx,startY:e.a.by}
    if(i===46)grab=null
    simulate()
    for(const chain of simulation.chains)for(const {id,a,b,len} of chain.edges){
     const error=Math.abs(Math.hypot(b.x-a.x,b.y-a.y,nodeHeight(id,b)-nodeHeight(id,a))-len)
     worst=Math.max(worst,error)
    }
   }
   a.render(940);finite()
   trials++
  }
  assert(worst<1e-5,'Free bone stretch '+worst)
  console.log('OK  ray picking during regrowth and '+trials+' detached lifts')
 }
 // Releasing a bent limb must not restore its bind pose through a support.
 // Measure planar displacement and rebound independently from gravity.
 {
  const poses=[
   [1,318,180,50],[2,300,193,30],[1,306,214,40,.6],[1,300,265,54,.53],
   [1,319,162,12,.45],[2,305,227,5,.7],[6,269,415,25],[5,355,452,7],
   [2,314,170,80],[2,314,163,90],[2,314,186,68],
   [1,315,191,65,.44,214],[5,318,164,65,.4,456],[2,331,220,79,.4,142]
  ]
  let drift=0,pop=0,late=0
  for(const [id,x,y,raise,k=0,split] of poses){
   reset();step(45)
   if(split){s.marks.push({p:id,id,y:split,cut:true});rebuildRig();step(65)}
   const c=split?rig[id].detached:rig[id].main,edge=c.edges[split?0:2],{a:start,b:end}=edge
   const n=k>.5?end:start
   const px=()=>lerp(start.x,end.x,k),py=()=>lerp(start.y,end.y,k)
   const pz=()=>lerp(nodeHeight(id,start),nodeHeight(id,end),k)
   grab={c,edge,n,x,y,raise,k,roll:0,startX:px(),startY:py()}
   step(78)
   const X=px(),Y=py(),Z=pz()
   grab=null
   for(let i=0;i<180;i++){
    const u=px(),v=py(),w=pz()
    simulate()
    pop=Math.max(pop,pz()-Z)
    if(i>154)late=Math.max(late,Math.hypot(px()-u,py()-v,pz()-w))
   }
   const shift=Math.hypot(px()-X,py()-Y)
   drift=Math.max(drift,shift)
   if(!split&&raise>=68)assert(pz()<Z-13,'A raised arm remained suspended')
   assert(c.resting&&shift<(split?14:9),'Lost support on '+id+' drift '+shift)
   a.render(1100);finite()
   grab={c,edge,n,x:X,y:Y,raise:16,k,startX:X,startY:Y}
   step(1);assert(!c.resting,'Re-grab retained friction')
  }
  assert(pop<8&&late<.85,'Unstable supported pose '+pop+'/'+late)
  console.log('OK ',poses.length,'placements, max planar shift / rebound / late motion',...[drift,pop,late].map(n=>n.toFixed(3)))
 }
 // Measure the actual air gap, independent of all collision proxies.
 // Sample the upper envelope and the underside of the forearm and hand
 // in the final indexed mesh using vertical rays at half-unit spacing.
 {
  function separation(arm,base){
   const width=392,height=680,index=g.index.array,region=sec.regionAt
   const lower=new Float32Array(width*height).fill(Infinity)
   const upper=new Float32Array(width*height).fill(-Infinity)
   for(let j=0;j<g.drawRange.count;j+=3){
    const i=index[j],h=index[j+1],k=index[j+2],id=region[i]
    if((id!==base&&id!==arm)||region[h]!==id||region[k]!==id)continue
    if(id===arm&&bindPoint.getY(i)<169)continue
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
    const u=position.getX(h)-x,w=position.getY(h)-y
    const m=position.getX(k)-x,n=position.getY(k)-y,det=u*n-w*m
    if(Math.abs(det)<1e-8)continue
    const x0=Math.max(0,Math.ceil(2*(x+Math.min(0,u,m)-216)))
    const y0=Math.max(0,Math.ceil(2*(y+Math.min(0,w,n)-10)))
    const x1=Math.min(width-1,2*(x+Math.max(0,u,m)-216))
    const y1=Math.min(height-1,2*(y+Math.max(0,w,n)-10))
    for(let row=y0;row<=y1;row++)for(let col=x0;col<=x1;col++){
     const dx=216+col*.5-x,dy=10+row*.5-y
     const b=(dx*n-dy*m)/det,c=(u*dy-w*dx)/det
     if(b<0||c<0||b+c>1)continue
     const hit=z*(1-b-c)+b*position.getZ(h)+c*position.getZ(k)
     const slot=row*width+col
     if(id===base)upper[slot]=Math.max(upper[slot],hit)
     else lower[slot]=Math.min(lower[slot],hit)
    }
   }
   let min=Infinity
   for(let j=0;j<upper.length;j++)min=Math.min(min,lower[j]-upper[j])
   return min
  }
  const gaps=[]
  for(const [id,x,y,lift,roll,k,turn] of [[1,304,66,90,0,.1],[2,313,62,85,.3,.27,true],
        [2,301,76,90,-.7,.7,true],[1,314,183,50,0,0],[1,314,215,50,0,0]]){
   const head=y<120
   for(const outfit of head?['sailor']:['sailor','classic','gym','underwear']){
    reset(outfit);step(41)
    if(turn){faceState.orientation=.24;faceState.hair=.1;gaze.x=-.78;gaze.y=.7}
    pull(id,x,y,lift,roll,k);step(65);grab=null;step(180);a.render(1450)
    const d=separation(id,head?0:3)
    assert(Math.abs(d)<1.5,'Bad surface clearance '+[id,x,y,outfit,d])
    gaps.push(d)
   }
  }
  console.log('OK ',gaps.length,'rendered contacts on head, fringe and torso, gap range',Math.min(...gaps).toFixed(3),Math.max(...gaps).toFixed(3))

  // Keep a fingertip across the edge of the fringe while gaze, hair,
  // blinking and breathing change. A sample that incorrectly averages
  // cheek and hair heights will put the middle finger inside the lock.
  reset();step(41)
  Object.assign(faceState,{next:Infinity,started:3290,breathPhase:0,hairV:0})
  const oldPain=s.pain
  s.pain=0
  pull(2,301,76,90,-.7,.7);step(65);grab=null;step(165)
  const wrist=rig[2].main.nodes[2]
  let largest=0,travel=0
  for(let i=0;i<200;i++){
   const {x,y}=wrist,z=nodeHeight(2,wrist)
   gaze.tx=.82*Math.sin(i*.031);gaze.ty=.69*Math.sin(i*.052)
   const t=1000+i*1000/60
   simulate();updateExpression(t,1000/60)
   travel=Math.max(travel,Math.hypot(wrist.x-x,wrist.y-y,nodeHeight(2,wrist)-z))
   a.render(t)
   largest=Math.max(largest,Math.abs(separation(2,0)))
  }
  gaze.tx=gaze.ty=0;s.pain=oldPain
  assert(largest<1.25&&travel<1.2,'Unstable contact with moving fringe '+largest+'/'+travel)
  console.log('OK  moving fringe, peak clearance error / wrist step',largest.toFixed(3),travel.toFixed(3))
 }

 // Resting on another arm is temporary. The upper wrist must settle
 // downwards when the other arm moves away, without springing sideways.
 {
  function place(id,x,y,raise){
   const c=rig[id].main,edge=c.edges[2],n=edge.a
   grab={c,edge,n,x,y,raise,k:0,roll:0,startX:n.x,startY:n.y}
   step(54);grab=null;step(135)
  }
  for(const outfit of ['sailor','classic','gym','underwear']){
   reset(outfit);step(45)
   place(1,312,180,38);place(2,276,168,55)
   const wrist=rig[2].main.nodes[2],{x,y}=wrist,high=nodeHeight(2,wrist)
   place(1,184,267,8)
   const low=nodeHeight(2,wrist)
   assert(high-low>4&&Math.hypot(wrist.x-x,wrist.y-y)<9,
    'Upper wrist did not follow changing support on '+outfit+' '+high+'/'+low)
   assert(!rig[1].main.resting,'Unsupported wrist stuck to empty space')
  }
  console.log('OK  stacked arms settle when the support is removed on all outfits')
 }
 {
  for(const outfit of ['sailor','classic','gym','underwear']){
   reset(outfit);step(18);a.render(1000)
   const old=g.drawRange.count
   const m={id:0,p:0,cut:true,neck:true,r:11.8,y:neckLine,x:314,dir:-1,time:Date.now()}
   s.marks=[m];rebuildRig()
   step(60);a.render(1100);finite()
   assert(neckJoint.mark&&sec.stats.loops===2&&sec.stats.boundaries===0)
   const rims=sec.pieces
   const n=spine.head
   const neckBottom=rims.find(p=>p.side.free).centre
   const location=()=>v.slice(3*neckBottom,3*neckBottom+3)
   const base=location()
   assert.equal(rims[0].loop.length,rims[1].loop.length)
   assert(rims[0].loop.length>=64)
   assert.notEqual(g.attributes.hitPage.getX(rims[0].centre),g.attributes.hitPage.getX(rims[1].centre))
   grab={c:spine,n,x:314,y:210,raise:48,startX:n.x,startY:n.y}
   step(60);a.render(1210);finite()
   assert(Math.hypot(n.x-314,n.y-210)<1,'Unstable head grab')
   assert(Math.hypot(...location().map((u,i)=>u-base[i]))<.6,'Collar moved with head')
   for(const piece of rims)for(const point of piece.loop)for(const {v:i} of point.skin)
    assert.equal(diff(i,point.rings[0].v),0,'Neck rim gap')
   for(let j=0;j<g.drawRange.count;j++)
    if(diff(idx[j],idx[j%3===2?j-2:j+1])>35)assert.fail('Stretched neck or hair')
   grab=null;step(75);a.render(1440);finite()
   assert(n.z>35&&n.z<100,'Head missed torso support')
   s.marks=[];rebuildRig();step(18);a.render(1700);finite()
   assert.equal(sec.stats.used,0);assert.equal(g.drawRange.count,old)
   assert(!neckJoint.mark&&Math.abs(n.x-314)<.05)
  }
  console.log('OK  moving head, independent collar, closed rims and restoration for all outfits')
 }
 // Colliders and their draw groups must stay in registration as props
 // move, including after layout restoration and large cursor jumps.
 {
  reset();step(33);a.render(1300)
  const F=a.ward.fixtures
  const {supply,monitor,chart,iv}=F.byName
  const span=F.parts.reduce((n,p)=>n+p.volumes.length,0)
  assert.equal(F.items.length,4)
  assert(span>400&&F.parts.some(p=>p.tag==='wire'))
  const cap=F.support(112,299,16,2)
  assert(cap>16&&cap<18,'Missing bottle support')
  const old=supply.volumes.map(v=>[v.x0-supply.x,v.y1-supply.y])
  function aligned(){
   for(const item of F.items){
    assert.equal(item.group.position.x,item.x);assert.equal(item.group.position.y,item.y)
    assert(F.penetration(item)<.05)
   }
   supply.volumes.forEach((v,i)=>{
    assert(Math.abs(v.x0-supply.x-old[i][0])<1e-5&&Math.abs(v.y1-supply.y-old[i][1])<1e-5)
   })
   const x=112+supply.x-supply.baseX,y=299+supply.y-supply.baseY
   assert(Math.abs(F.support(x,y,16,2)-cap)<1e-4)
  }
  assert(F.move(supply,368,346)&&supply.x<131,'Cart crossed bed')
  assert(F.move(supply,136,50)&&supply.y>217,'Cart crossed IV')
  assert(F.move(monitor,351,190)&&monitor.x>501)
  assert(F.move(chart,311,302)&&chart.x>483)
  assert(F.move(iv,-800,-500))
  const [tx,ty,len,ox,oy]=iv.tether
  assert(Math.hypot(iv.x+ox-tx,iv.y+oy-ty)<=len+.001)
  const layout=F.layout()
  aligned()
  assert(F.restore()&&Object.keys(F.layout()).length===0)
  assert(F.restore(layout));assert.deepEqual(F.layout(),layout)
  aligned()
  assert(!F.restore({iv:[314,314]}),'Invalid layout accepted')
  assert.deepEqual(F.layout(),{})
  assert(!F.move(monitor,NaN,333))
  // Check the contacts from real physics steps, not just the placement test.
  pull(2,493,166,0,0)
  let pressure=0,late=0
  for(let i=0;i<60;i++){
   step(1);pressure+=simulation.roomContacts
   if(i>=48)late=Math.max(late,F.penetration(monitor))
  }
  assert(pressure>0&&late<.4,'Monitor contact '+pressure+' / '+late)
  console.log('OK ',span,'ward colliders, prop sweeps, support, save and restore, wrist contact')
 }
 // Insert splits in non-spatial order. In particular, split the middle
 // of a free part, then test the fragment indices and picking atlas again.
 {
  const arms=[135,154,172,190.5,210,228,246,265],legs=[337,362,386,410,435,459,483,507,532]
  let peak=0
  for(const outfit of (thorough?['sailor','classic','gym','underwear']:['sailor'])){
   reset(outfit);step(16);a.render(1100)
   for(const j of [4,2,7,0,1,6,3,5,8]){
    for(const id of ids){
     const y=(id<3?arms:legs)[j]
     if(!y)continue
     const hit=nextCut(id,y,segmentAt(id,y))
     assert(hit&&hit.y===y,'Missed secondary cut '+id+' at '+y)
     s.marks.push({...hit,p:id,cut:true})
    }
    rebuildRig();step(12);a.render(1150);finite()
    assert.equal(sec.stats.boundaries,0)
    assert(sec.stats.used<=sectionSlots)
    peak=Math.max(peak,sec.stats.used)
    const tiles=new Set()
    for(const {side,centre} of sec.pieces){
     const {id,index,free}=side
     const tile=g.attributes.hitPage.getX(centre)
     assert.equal(tile,sectionTile(id,index,free))
     tiles.add(tile)
     const y=bindPoint.getY(centre)
     assert.equal(segmentAt(id,y),rig[id].parts[index+Number(free)])
     assert.equal(nextCut(id,y,segmentAt(id,y)),null)
    }
    assert.equal(tiles.size,s.marks.length*2,'Missing or shared cap')
    for(let k=0;k<g.drawRange.count;k++){
     const i=idx[k],b=idx[k%3===2?k-2:k+1]
     const x=v[3*i]-v[3*b],y=v[3*i+1]-v[3*b+1],z=v[3*i+2]-v[3*b+2]
     if(x*x+y*y+z*z>40*40)assert.fail('Stretched fragment edge')
    }
   }
   assert.equal(s.marks.length,34)
   // The neck must still work when all limb fragments already exist.
   // Verify its two atlas pages cannot overwrite a previous surface.
   const surfaces=()=>new Set(sec.pieces.map(p=>g.attributes.hitPage.getX(p.centre)))
   const before=surfaces()
   s.marks.push({id:0,p:0,cut:true,neck:true,r:11.8,y:neckLine,x:314,dir:1,time:0})
   rebuildRig();step(18);a.render(1200);finite()
   const after=surfaces()
   assert.equal(after.size,70)
   for(const tile of before)assert(after.has(tile))
   for(const free of [false,true])assert(after.has(sectionTile(0,0,free)))
   assert.equal(sec.stats.boundaries,0)
   assert(sec.stats.used<=sectionSlots)
   peak=Math.max(peak,sec.stats.used)
   s.marks.pop();rebuildRig();step(12);a.render(1400);finite()
   assert(!neckJoint.mark)
   assert.deepEqual(surfaces(),before)
  }
  console.log('OK  35 simultaneous planes, 70 independent faces, peak extra vertices',peak)
 }
 if(process.argv.includes('--surface')){
  // Validate the actual rendered triangles, independently of the cut
  // bookkeeping. Weld on exact posed positions, never within a tolerance.
  let total=0,poses=0
  function verifySurface(){
   finite()
   const n=position.count,seen=new Map(),edges=new Map(),ids=new Uint32Array(n)
   function vertex(i){
    if(ids[i])return ids[i]
    const k=v[3*i]+'/'+v[3*i+1]+'/'+v[3*i+2]
    if(!seen.has(k))seen.set(k,i+1)
    return ids[i]=seen.get(k)
   }
   function edge(u,w){
    const key=Math.min(u,w)*n+Math.max(u,w)
    edges.set(key,(edges.get(key)||0)+1)
   }
   for(let j=0;j<g.drawRange.count;j+=3){
    const p=vertex(idx[j]),q=vertex(idx[j+1]),r=vertex(idx[j+2])
    if(p===q||q===r||p===r)continue
    edge(p,q);edge(q,r);edge(r,p)
   }
   for(const count of edges.values())assert.notEqual(count,1,'Open edge on posed '+s.outfit)
   total+=edges.size;poses++
  }
  for(const dress of ['sailor','gym','classic','underwear']){
   for(const [arm,leg] of [[0,0],[135,337],[151,363],[159.4,387.9],[166,392],[189,393.8],
                            [193,427],[201.3,475],[245,518],[263,518.3],[268,533]]){
    reset(dress)
    if(arm){
     s.marks=ids.map(id=>({id,y:id<3?arm:leg,r:10,cut:true}))
     rebuildRig()
    }
    step(33);a.render(900);verifySurface()
    const c=rig[1].detached||rig[1].main,e=c.edges.at(-1)
    grab={c,edge:e,n:e.a,k:0,startX:e.a.bx,startY:e.a.by,x:158,y:184,raise:42,roll:.69}
    step(29);a.render(1300);verifySurface()
   }
  }
  for(const dress of ['sailor','classic','gym','underwear']){
   reset(dress)
   s.marks=[{p:0,id:0,neck:true,y:neckLine,cut:true,dir:1},
    ...ids.flatMap(id=>(id<3?[155,183,226]:[370,409,480]).map(y=>({p:id,id,y,cut:true})))]
   rebuildRig();step(35);a.render(900);verifySurface()
   const n=spine.head
   grab={c:spine,n,x:312,y:235,raise:33,startX:n.x,startY:n.y}
   step(40);a.render(1300);verifySurface()
  }
  console.log('OK ',total,'posed edges in',poses,'surface checks')
 }
}
