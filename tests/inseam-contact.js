// node tests/continuity.cjs --inseam-contact
// Inspect the projected boundary of the actual leg triangles below
// the lowest point of the shared row. A horizontal sample that sees
// neither side is a view of the background, even on a watertight mesh.
{
 const V=THREE.Vector3,P=position.array,R=rest.array,reg=a.patient.sections.regionAt
 const base=a.patient.scanned,d=trunk.upper,deg=Math.PI/180
 const B=g.attributes.bindPoint.array
 let clock=2780,checks=0,maxWidth=0,maxArea=0,maxDrift=0,maxSlope=0
 const render=()=>a.render(clock+=83)
 function step(n){while(n--)simulate()}
 function init(outfit,bed){
  Object.assign(s,{outfit,marks:[],roomHidden:{bed:!bed},footwear:barePair(),motion:true,softness:100,physicsSleep:false,pain:0,health:100,mind:100,loose:{},detail:true})
  a.ward.syncEquipment();grab=null;resetCarrier()
  for(const id of ids){delete rig[id];delete growing[id]}
  spine.head=vec(314,56);spine.neck=vec(314,111)
  markRevision++;rebuildRig(true);step(25);render()
 }
 const points=[],crest=[],edges=[[],[]],triangles=[],adjacent=[]
 function mapPanel(wide=false){
  // Include both the patch and the original leg on the far side
  // of the weld in the wide sweep. The scan uses a different rest
  // frame, so classify it with the shared bind coordinates.
  const width=wide?38:32,end=wide?377:351
  const seen=new Map(),I=g.index.array
  const vertex=i=>{
   if(!seen.has(i)){
    if(reg[i]===3&&Math.abs(R[3*i])<.001&&R[3*i+1]>269.6)crest.push(points.length)
    seen.set(i,points.length);points.push([i,new V()])
   }
   return seen.get(i)
  }
  const neighbours=new Map()
  for(let j=0;j<g.drawRange.count;j+=3){
   const t=[I[j],I[j+1],I[j+2]]
   if(!t.every(i=>reg[i]>=3&&reg[i]<=6&&B[3*i+1]>258&&B[3*i+1]<end&&Math.abs(B[3*i]-314)<width))continue
   if(wide||t.every(i=>i>=base&&Math.abs(R[3*i])<16&&R[3*i+1]<317)){
    const norm=new V()
    triangles.push([...t,norm])
    for(let h=0;h<3;h++){
     const u=t[h],v=t[(h+1)%3],k=Math.min(u,v)*reg.length+Math.max(u,v)
     if(neighbours.has(k))adjacent.push([neighbours.get(k),norm])
     else neighbours.set(k,norm)
    }
   }
   for(let h=0;h<3;h++){
    const u=t[h],v=t[(h+1)%3],id=Math.max(reg[u],reg[v])
    if(id===5||id===6)edges[id-5].push([vertex(u),vertex(v)])
   }
  }
  assert(crest.length>12&&triangles.length>3000)
 }
 // The contact patch occupies the first 16 units. Continue through
 // the next 24 to catch a pinched tip even if the seam is closed.
 const envelope=[new Float64Array(320),new Float64Array(320)]
 function minCosine(){
  const X=new V(),Y=new V(),Z=new V()
  for(const [i,j,k,n] of triangles){
   X.fromArray(P,i*3)
   n.crossVectors(Y.fromArray(P,j*3).sub(X),Z.fromArray(P,k*3).sub(X)).normalize()
  }
  let cosine=1
  for(const [n,m] of adjacent)cosine=Math.min(cosine,n.dot(m))
  return cosine
 }
 function assess(profile=false){
  if(!points.length)mapPanel()
  const center=bodyPoint(new V(),d,314,278,0)
  for(const [i,v] of points)bodyVector(v,d,P[3*i]-center.x,P[3*i+1]-center.y,P[3*i+2]-center.z,true,278)
  const cosine=minCosine()
  function inspect(tilt,yaw){
   const rows=profile?320:128
   const u=Math.cos(tilt*deg),v=Math.sin(tilt*deg)
   const c=Math.cos(yaw*deg),b=Math.sin(yaw*deg)
   const x=q=>q.x*c+q.z*b
   const y=q=>q.y*u-v*(q.z*c-q.x*b)
   let start=-Infinity
   for(const i of crest)start=Math.max(start,y(points[i][1]))
   for(let j=0;j<2;j++){
    const face=envelope[j],sign=j?1:-1
    face.fill(Infinity)
    for(const [i,k] of edges[j]){
     const from=points[i][1],to=points[k][1]
     const a=(y(from)-start)*8-.5,h=(y(to)-start)*8-.5
     const lo=Math.max(0,Math.ceil(Math.min(a,h))),hi=Math.min(rows,Math.ceil(Math.max(a,h)))
     if(hi<=lo)continue
     const m=x(from),slope=(x(to)-m)/(h-a)
     for(let l=lo;l<hi;l++)face[l]=Math.min(face[l],sign*(m+slope*(l-a)))
    }
   }
   let peak=0,area=0
   for(let i=0;i<rows;i++){
    const gap=envelope[0][i]+envelope[1][i]
    if(profile&&i>=8){
     const prev=envelope[0][i-8]+envelope[1][i-8]
     const slope=Math.abs(Math.max(0,gap)-Math.max(0,prev))
     assert(slope<.8,'abrupt release of contact at row '+i+' '+slope)
     maxSlope=Math.max(maxSlope,slope)
    }
    peak=Math.max(peak,gap);area+=Math.max(0,gap)/8
   }
   return [peak,area]
  }
  if(profile)return inspect(0,0)
  return [...inspect(0,0),...inspect(6,0),...inspect(-6,0),...inspect(0,12),...inspect(0,-12),cosine]
 }
 function orient(l,r,f,h){
  d.z=130
  for(const limb of [5,6]){
   const chain=rig[limb].main,z=bodyPoint(new V(),d,bindX(limb,278),278,-3)
   const yaw=(limb===5?l:r)*deg,flex=(limb===5?f:h)*deg
   for(let j=0;j<chain.nodes.length;j++){
    const n=chain.nodes[j]
    if(j){
     const b=j===1?flex:.3*flex
     const axis=new V(Math.sin(yaw),Math.cos(yaw)*Math.cos(b),Math.cos(yaw)*Math.sin(b))
     z.addScaledVector(axis.applyQuaternion(d.frame.q),chain.edges[j-1].len)
    }
    n.x=n.px=z.x;n.y=n.py=z.y;n.lift=n.prevLift=z.z-bindHeight(limb,n);n.z=n.liftV=n.vz=0
   }
  }
  render()
 }
 const pressed=[[5,-5,0,0],[14,6,0,0],[20,13,0,0],[25,18,0,0],[26,12,0,0],
  [31,22,6,2],[24,12,9,0],[4,-31,0,23],[4,-29,0,28],[6,-31,0,39],
  // Both knees cross the midline and one rises above the other.
  // The axes diverge again beyond the proximal contact.
  [18,-21,-11,35],[15,-25,-12,26],[23,-23,-13,26],[14,-25,-8,43],
  [16,-27,-4,32],[20,-26,-9,19],[12,-18,-4,26],[14,-25,0,21]]
 avatar=a
 simulation.webBudget=18
 for(const [outfit,id,bed] of [['none.none.blush.petal',5,false],['none.none.sun.lemon',6,true]]){
  init(outfit,bed)
  function inspect(label){
   const data=assess(),name=outfit+' '+label
   assert(data.pop()>0,name+' reversed neighbouring faces')
   assert(data[0]<.28,name+' front opening '+data[0])
   maxWidth=Math.max(maxWidth,data[0])
   for(let i=0;i<data.length;i+=2){
    assert(data[i]<.66&&data[i+1]<.55,name+' gap at view '+i/2+' '+data.slice(i,i+2))
    maxArea=Math.max(maxArea,data[i+1]);checks++
   }
  }
  // The centre seam stays lined, but no material follows the
  // adjoining legs beyond the inner binding. Use the actual rows.
  let tested=0
  for(const i of a.patient.pattern.saddle){
   assert(panelEdges(R[3*i],R[3*i+1],R[3*i+2],3,outfit)>2.3)
  }
  for(const strip of a.patient.pattern.inseams)for(const i of strip.indices){
   const k=3*i,x=R[k],y=R[k+1],z=R[k+2]
   if(Math.abs(x)>5||z< -11||z>6||y<283||y>294)continue
   assert(panelEdges(x,y,z,reg[i],outfit)<0,'extra fabric on the inner leg')
   tested++
  }
  assert(tested>50)
  inspect('rest')
  assess(true)
  // Probe the posed mesh after a real grab and release as well as the
  // deterministic scans. The second leg is free throughout the drag.
  const c=rig[id].main,edge=c.edges[0],n=edge.b
  grab={c,n,edge,k:1,x:n.x,y:n.y,startX:n.x,startY:n.y,spatial:true,height:n.lift||0,zero:n.lift||0,roll:0,raise:0}
  trackGrip(grab)
  for(let j=0;j<=34;j++){
   grab.x=grab.startX-side(id)*.43*j
   simulate()
  }
  render();inspect('drag')
  letGo(grab,false);grab=null;step(23);render();inspect('release')
  for(const [x,y,f,h] of pressed)for(const args of [[x,y,f,h],[-y,-x,h,f]]){
   orient(...args);inspect(args.join(','))
  }
  orient(-8,9,3,0)
  assert(assess()[0]>4,'separated legs were drawn together')
  // Abduction can move the common stitch, but it must not tow the
  // neighbouring leg across empty space. Measure both directions.
  for(const fixed of [5,6]){
   orient(0,0,0,0);assess(true)
   const stationary=points.filter(([i])=>reg[i]===fixed&&Math.abs(B[3*i]-314)<20&&
    B[3*i+1]>268&&B[3*i+1]<319).map(([,v])=>[v,v.clone()])
   assert(stationary.length>1500)
   let opening=assess()[0]
   assert(opening>.25,'parallel thighs pulled together')
   const stationaryCheck=()=>{
    for(const [v,ref] of stationary)maxDrift=Math.max(maxDrift,v.distanceTo(ref))
    assert(maxDrift<.05,'opposite leg shifted by '+maxDrift)
   }
   for(const [angle,flex] of [[3,0],[10,0],[16,20],[28,0],[40,20],[45,0],[52,24],[55,0],[68,0]]){
    if(fixed===5)orient(0,angle,0,flex)
    else orient(-angle,0,flex,0)
    const data=assess()
    assert(data[0]>opening&&data.at(-1)>0,'asymmetric opening folded or stuck at '+angle)
    opening=data[0]
    stationaryCheck()
   }
   // Swing through horizontal with the knee above the support. Track
   // the moving side as well: the first strip must leave the seam
   // without dragging the stationary leg or sticking to its skin.
   const dir=fixed===5?1:-1,strip=a.patient.pattern.inseams.find(t=>t.side===dir&&t.u===0)
   const from=new V(),to=new V()
   for(const swing of [30,39,50,64])for(const pitch of [58,72,82,90,98,108]){
    if(fixed===5)orient(0,swing,0,pitch)
    else orient(-swing,0,pitch,0)
    assert(assess().at(-1)>0,'folded panel at '+[swing,pitch])
    stationaryCheck()
    from.fromArray(P,3*strip.root);to.fromArray(P,3*strip.indices[17]).sub(from)
    bodyVector(to,d,to.x,to.y,to.z,true,278)
    const opening=7.5*Math.min(1,(Math.sin(swing*deg)/Math.sin(50*deg))**2)
    assert(dir*to.x>opening,'inner thigh stayed on the seam at '+[swing,pitch]+' '+to.x)
   }
   // A tilted pair passes through equal angles while only one leg
   // moves. The stationary side must not jump at the contact threshold.
   const set=(left,right,flex,other)=>fixed===5?orient(left,right,flex,other):orient(-right,-left,other,flex)
   const inner=points.filter(([i])=>reg[i]===fixed&&Math.abs(R[i*3])<20&&R[i*3+1]>265&&R[i*3+1]<318)
   assert(inner.length>1500)
   const snapshot=()=>{
    const origin=bodyPoint(new V(),d,314,278,0)
    return inner.map(([i])=>{
     const v=new V().fromArray(P,3*i).sub(origin)
     return bodyVector(v,d,v.x,v.y,v.z,true,278)
    })
   }
   const drift=(u,v)=>u.reduce((n,x,j)=>Math.max(n,x.distanceTo(v[j])),0)
   let jump=0,pull=0
   for(const angle of [-15,-7,0,5]){
    set(angle,angle-1,0,0)
    const before=snapshot()
    set(angle,angle-.2,0,0)
    jump=Math.max(jump,drift(before,snapshot()))
   }
   // The other leg can swing out under an already raised thigh.
   // Hold its pitch in the socket and measure the actual surface.
   for(const pitch of [45,59,70,81,94]){
    set(0,0,pitch,4)
    const before=snapshot()
    for(const swing of [13,25,41,58]){
     set(0,swing,pitch,4)
     pull=Math.max(pull,drift(before,snapshot()))
     assert(assess().at(-1)>0,'fold when lifting and opening together '+[pitch,swing])
    }
   }
   console.log(outfit,fixed,'near contact step',jump.toFixed(3),'raised thigh drift',pull.toFixed(3))
   assert(jump<.55&&pull<.36,'unloaded inner thigh followed its neighbour')
  }
 }
 console.log(checks,'contact views, max front gap',maxWidth.toFixed(3),'max area',maxArea.toFixed(3))
 console.log('Worst release slope',maxSlope.toFixed(3),'stationary thigh drift',maxDrift.toFixed(4))

 // A lining can hide a gap between the underlying adductors. Exercise
 // the bare mesh in the same projections, including an ankle dragged
 // across a free knee and released on the mattress.
 {
  s.tights=0
  init('none',true);step(42);render()
  for(const list of [points,crest,...edges,triangles,adjacent])list.length=0
  mapPanel()
  let width=0,area=0,views=0
  function inspect(label,limit=.8){
   const fields=assess()
   assert(fields.pop()>.45,'bare medial fold '+label)
   assert(fields[0]<limit&&fields[1]<2,'bare opening '+label+' '+fields.slice(0,2))
   width=Math.max(width,fields[0])
   for(let j=0;j<fields.length;j+=2){
    assert(fields[j]<1.4&&fields[j+1]<2.65,'bare silhouette '+[label,j/2,...fields.slice(j,j+2)])
    area=Math.max(area,fields[j+1]);views++
   }
   return fields[0]
  }
  inspect('supine',.4)
  const c=rig[6].main,edge=c.edges[1],n=edge.b
  grab={c,n,edge,k:1,x:n.x,y:n.y,startX:n.x,startY:n.y,spatial:true,height:n.lift||0,zero:n.lift||0,roll:0,raise:0}
  for(let i=1;i<=60;i++){
   const t=Math.min(i/42,1)
   grab.x=grab.startX-65*t;grab.y=grab.startY-25*t
   grab.height=grab.zero+18*Math.min(1,3*t)
   simulate()
  }
  render();inspect('crossed',.4)
  grab=null;step(68);render()
  const released=inspect('released',.4)
  for(const [x,y,f,h] of pressed)for(const args of [[x,y,f,h],[-y,-x,h,f]]){
   orient(...args)
   for(let j=0;j<16;j++){bodyTissue.startLoads();bodyTissue.resolveLoads();bodyTissue.advance()}
   render();inspect(args.join(','),x===5?.1:.8)
  }
  orient(-22,22,0,0)
  assert(assess()[0]>10,'bare contact persisted after separating the legs')
  console.log(views,'bare views, max front gap',width.toFixed(3),'max area',area.toFixed(3),'release',released.toFixed(3))
 }

 // Optional broader sweep includes adjacent courses beyond the binding.
 // Run with --inseam-contact --sweep [--fit=tee.none.none.biker].
 if(process.argv.includes('--sweep')){
  const outfit=process.argv.find(v=>v.startsWith('--fit='))?.slice(6)||'none.none.blush.petal'
  init(outfit,false)
  for(const list of [points,crest,...edges,triangles,adjacent])list.length=0
  mapPanel(true)
  let min=1,count=0,bad=0,worst
  function check(...angles){
   orient(...angles)
   const value=minCosine()
   if(value<min){min=value;worst=angles}
   if(!(value>0))bad++
   count++
  }
  for(const pitch of [15,28,39,50,65,75,81,90,95,101,110,125]){
   for(const fixed of [-18,-10,0,12])for(const swing of [3,15,25,41,58,82])check(fixed,swing,pitch,3)
  }
  for(const pitch of [-4,0,8,15,24,35,46]){
   for(const fixed of [-25,-15,-9,2,12,20])for(const swing of [6,15,22,29,33,39])check(fixed,-swing,-3,pitch)
  }
  for(const pitch of [0,12,22,35,60,87,105]){
   for(const swing of [0,9,18,29,38,53,75,90])for(const fixed of [-18,-10,0,15])check(fixed,swing,0,pitch)
  }
  // Follow the boundary of the rolling contact over the original
  // scan. Long thin triangles can invert between coarse poses.
  if(process.argv.includes('--roll')){
   for(const pitch of [30,32,34,35,36,37,38,40,42]){
    for(const yaw of [-42,-41,-40,-39,-38,-37,-35])for(const fixed of [-2,2,5,8])check(fixed,yaw,-3,pitch)
   }
   // At shallow lift the front of the moving thigh rolls across
   // the join between short fitted courses and long scan triangles.
   // Cover the intermediate angles on both triangulations.
   if(outfit==='none')for(const pitch of [14,16,18,20,21,22,23,24,25,26,27]){
    for(const [fixed,yaw] of [[20,-39],[20,-41],[23,-41],[12,-33]]){
     check(fixed,yaw,-3,pitch)
     check(-yaw,-fixed,pitch,-3)
    }
   }
   // A difference in height also occurs in hip extension. Exercise
   // both directions so that folding one leg back does not activate
   // the forward crossing response or reverse the rear binding.
   for(const pitch of [-34,-31,-26,105,119,129]){
    for(const yaw of [-35,-30,-6,0])for(const fixed of [0,14]){
     check(fixed,yaw,-3,pitch)
     check(-yaw,-fixed,pitch,-3)
    }
   }
  }
  console.log(outfit,count,'poses, reversed',bad,'minimum adjacent face cosine',min.toFixed(3),'at',worst)
  assert.equal(bad,0)
 }
}
