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
 function mapPanel(){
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
   if(!t.every(i=>reg[i]>=3&&reg[i]<=6&&B[3*i+1]>258&&B[3*i+1]<351&&Math.abs(B[3*i]-314)<32))continue
   if(t.every(i=>i>=base&&Math.abs(R[3*i])<16&&R[3*i+1]<317)){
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
 function assess(profile=false){
  if(!points.length)mapPanel()
  const center=bodyPoint(new V(),d,314,278,0)
  for(const [i,v] of points)bodyVector(v,d,P[3*i]-center.x,P[3*i+1]-center.y,P[3*i+2]-center.z,true,278)
  const X=new V(),Y=new V(),Z=new V()
  for(const [i,j,k,n] of triangles){
   X.fromArray(P,i*3)
   n.crossVectors(Y.fromArray(P,j*3).sub(X),Z.fromArray(P,k*3).sub(X)).normalize()
  }
  let cosine=1
  for(const [n,m] of adjacent)cosine=Math.min(cosine,n.dot(m))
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
  }
 }
 console.log(checks,'contact views, max front gap',maxWidth.toFixed(3),'max area',maxArea.toFixed(3))
 console.log('Worst release slope',maxSlope.toFixed(3),'stationary thigh drift',maxDrift.toFixed(4))
}
