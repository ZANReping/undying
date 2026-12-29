// Executed by continuity.cjs in the runtime's scope. Exercise the same
// rig, contacts and final skinned triangles used by the WebGL renderer.
{
 const {start,end,field,joints:bone,weights}=a.patient.feet
 const index=g.index.array,p=position.array,n=normal.array,region=a.patient.sections.regionAt
 const edges=[],nail=[],active=new Set(),front=[],ankles=[],heels={5:[],6:[]}
 const sole=[],border=[]
 const {soleStart:first,soleCount:count}=scanRefinement
 assert(count>3600&&first+count===start,'Missing independent plantar loft')
 const tick=n=>{for(let i=0;i<n;i++)simulate()}
 const measured=(u,v)=>Math.hypot(p[u]-p[v],p[u+1]-p[v+1],p[u+2]-p[v+2])
 const plate=i=>{
  const k=(i-start)*6
  return field[k+1]>.99&&Math.abs(field[k+2])**3+Math.abs(field[k+3])**3<.97
 }
 const edge=id=>rig[id].parts.at(-1).edges.at(-1)
 s.marks=[];grab=null
 for(const id of ids){delete growing[id];delete rig[id]}
 rebuildRig();tick(48);a.render(1200)
 for(let i=0;i<g.drawRange.count;i+=3){
  const a=index[i],b=index[i+1],c=index[i+2]
  if(region[a]<5)continue
  for(const j of [a,b,c])active.add(j)
  const points=[a,b,c],bind=g.attributes.bindPoint
  if(points.every(j=>bind.getY(j)>=497&&bind.getY(j)<=529))ankles.push(a*3,b*3,c*3)
  if(points.some(j=>j>=first&&j<start))sole.push(a*3,b*3,c*3)
  else if(points.some(j=>j>=start&&j<end)&&points.some(j=>j<start))border.push(a*3,b*3,c*3)
  if(points.some(j=>j<start||j>=end))continue
  front.push(a*3,b*3,c*3)
  for(const [u,v] of [[a,b],[b,c],[c,a]])if(u<v){
   const record=[3*u,3*v,measured(3*u,3*v)]
   edges.push(record)
   if(plate(u)&&plate(v))nail.push(record)
  }
 }
 assert(front.length>80000&&nail.length>1400,'Missing toe charts')
 assert(sole.length>24000&&border.length>300,'Missing plantar perimeter')
 for(const i of active)if(g.attributes.bindPoint.getY(i)>526&&g.attributes.bindPoint.getY(i)<548)heels[region[i]].push(3*i)
 // Picking the ankle from the end of the shin or the start of the
 // foot selects the same material point. Compare both sides of that
 // boundary at a fixed instant, before the body can move.
 const ankleIndices={5:[],6:[]}
 for(const i of active){
  const id=region[i]
  if(Math.abs(g.attributes.bindPoint.getY(i)-joints[id][2])<16)
   ankleIndices[id].push(3*i,3*i+1,3*i+2)
 }
 function checkGrip(id,c,e){
  const shin=c.edges.at(-2),original=grab,indices=ankleIndices[id]
  assert.equal(shin.b,e.a)
  assert(indices.length>150,'Missing ankle skin')
  const before=indices.map(i=>p[i])
  grab={...original,edge:shin,k:1}
  a.render(2200)
  for(let j=0;j<indices.length;j++){
   assert(Math.abs(p[indices[j]]-before[j])<.0001,'Pinch at shared ankle joint')
  }
  grab=original
 }
 const len=end-start
 const mass=[new Float32Array(15),new Float32Array(15)]
 for(let j=0;j<len;j++){
  let total=0
  for(let k=4*j;k<4*j+4;k++){
   assert(weights[k]>=0&&bone[k]<15&&bone[k]!==2)
   total+=weights[k]
   mass[region[start+j]-5][bone[k]]+=weights[k]
  }
  assert(total<=1.000001)
 }
 for(const row of mass)assert(row.every((w,j)=>j===2?w===0:w>10))
 function checkHeel(id,held){
  const e=edge(id),{loads}=e.foot
  assert.equal(loads.length,12)
  assert.equal(e.digits.map(r=>r.length).join('/'),'2/3/3/3/3')
  const floor=Math.min(...heels[id].map(k=>p[k+2]-footBed(p[k],p[k+1])))
  if(held){
   assert(floor>15&&Math.max(...loads)<.05,'Foot retained pressure while aloft')
  }else{
   assert(floor>=-.02&&floor<.32,'Heel is floating or below the sheet at '+floor)
   assert(Math.max(loads[0],loads[1])>.7&&Math.max(...loads.slice(7))<.01)
  }
 }
 let minRatio=Infinity,maxRatio=0,nailError=0
 function checkToes(){
  for(const [a,b,c] of edges){
   const ratio=measured(a,b)/c
   minRatio=Math.min(minRatio,ratio);maxRatio=Math.max(maxRatio,ratio)
  }
  for(const [a,b,c] of nail)nailError=Math.max(nailError,Math.abs(measured(a,b)/c-1))
  checkFaces(front)
  checkFaces(ankles)
  checkFaces(sole)
  checkFaces(border)
 }
 function checkFaces(faces){
  // Compare the active index buffer to the posed normals. This test
  // remains valid when the entire foot has been lifted or rolled.
  for(let i=0;i<faces.length;i+=3){
   const a=faces[i],b=faces[i+1],c=faces[i+2]
   const u=p[b]-p[a],v=p[b+1]-p[a+1],w=p[b+2]-p[a+2]
   const x=p[c]-p[a],y=p[c+1]-p[a+1],z=p[c+2]-p[a+2]
   const dot=(v*z-w*y)*(n[a]+n[b]+n[c])+(w*x-u*z)*(n[a+1]+n[b+1]+n[c+1])+
    (u*y-v*x)*(n[a+2]+n[b+2]+n[c+2])
   assert(dot>1e-8,'Reversed or empty foot face at '+a/3)
  }
 }
 for(const id of [5,6])checkHeel(id,false)
 for(const target of [1,2,3,0]){
  for(const id of [5,6])edge(id).foot.pose=target
  for(const frames of [6,8,26]){
   tick(frames);a.render(1750);checkToes()
  }
  for(const id of [5,6]){
   const e=edge(id),r=e.digits
   if(target===1)assert(r.every(row=>row[0].bend<-.16))
   if(target===2)assert(r.every(row=>row[1].bend>.28))
   if(target===3)assert(r[4].splay-r[0].splay>.245)
   if(!target)assert(r.every(row=>Math.abs(row.splay)<.02&&row[1].bend<.22))
  }
 }
 for(const id of [5,6]){
  const c=rig[id].main,e=edge(id)
  grab={c,edge:e,k:0,n:e.a,x:e.a.x+side(id)*20,y:466,raise:58,roll:side(id)*.45,startX:e.a.x,startY:e.a.y}
  tick(50);a.render(2200)
  checkHeel(id,true);checkToes();checkGrip(id,c,e)
  assert(nodeHeight(id,e.b)<nodeHeight(id,e.a)-6,'Hanging foot lost gravity')
  assert(e.digits[2][1].bend>.23)
  grab=null;tick(135);a.render(3150)
  checkHeel(id,false)
 }
 // The thin rings around each ankle see the largest gradient just
 // after release. Lift from either side of the ball and catch that
 // intermediate frame rather than testing only the two end poses.
 assert(ankles.length>5000)
 for(const id of [5,6]){
  const c=rig[id].main,e=edge(id),d=side(id)
  for(const [dx,y,raise,roll,k] of [[55,496,84,.94,.8],[75,451,74,-.71,.03]]){
   grab={c,edge:e,k,n:k>.5?e.b:e.a,x:314+d*dx,y,raise,roll:d*roll,
    startX:lerp(e.a.x,e.b.x,k),startY:lerp(e.a.y,e.b.y,k)}
   tick(34);a.render(3290);checkFaces(ankles)
   grab=null
   for(const count of [5,18,67]){tick(count);a.render(3510);checkFaces(ankles)}
  }
 }
 // Probe a rolling foot at progressively steeper angles. The first
 // contact must move from heel to ball to toes, never attach the
 // whole sole to an imaginary support at ankle height.
 const group=simulation.groups.find(g=>g.e===edge(5))
 const {a:ankle,b:tip,len:reach}=group.e
 const before=[ankle.lift,tip.lift,tip.x,tip.y,group.e.roll]
 for(const [angle,low,high] of [[-.78,0,1],[-.92,4,6],[-1.18,7,11]]){
  group.e.roll=0
  ankle.lift=16
  tip.x=ankle.x;tip.y=ankle.y+reach*Math.cos(angle)
  tip.lift=nodeHeight(5,ankle)+reach*Math.sin(angle)-bindHeight(5,tip)
  contactBounds()
  const {gaps}=simulation.skin.sole(group,true)
  const start=Math.min(...gaps)
  ankle.lift-=start+.32;tip.lift-=start+.32
  contactBounds();simulation.skin.sole(group,true)
  const nearest=Math.min(...gaps),cell=gaps.indexOf(nearest)
  assert(cell>=low&&cell<=high&&Math.abs(nearest+.32)<.04,'Incorrect pressure region '+cell)
 }
 ;[ankle.lift,tip.lift,tip.x,tip.y,group.e.roll]=before
 contactBounds();simulation.skin.sole(group,true)
 assert(minRatio>.19&&maxRatio<1.88,'Unstable web stretch')
 assert(nailError<.006,'Nail stretching in active flexion')
 console.log('OK ',sole.length/3,'plantar faces,',front.length/3,'toe faces,',ankles.length/3,'ankle faces, grips, lifts, four poses, largest nail edge error',
  (100*nailError).toFixed(3)+'%')
}
