// node tests/continuity.cjs --prone
// A parent face hidden by refinement still drives the entire child grid.
// Pose twice without advancing physics, then include motion and cuts.
{
 const V=THREE.Vector3,Q=THREE.Quaternion,A=g.attributes,B=A.bindPoint,R=a.patient.sections.regionAt
 const pat=a.patient,d=trunk.upper
 Object.assign(s,{outfit:'underwear',motion:true,detail:true,pain:0,marks:[],footwear:barePair(),loose:{}})
 const tick=n=>{while(n--)simulate()}
 let time=2323
 const draw=()=>a.render(time+=121)
 const rebuild=()=>{markRevision++;rebuildRig();tick(4);draw()}
 function injury(id,y,i,side=1){
  let z=-Infinity,v
  for(let j=0;j<pat.vertexCount;j++)if(R[j]===id&&Math.abs(B.getY(j)-y)<3&&side*B.getZ(j)>z){v=j;z=side*B.getZ(j)}
  assert(v!==undefined)
  const x=B.getX(v)
  return {p:id,region:id,x,y,i,spatial:true,cloth:false,trace:[[x-2,y-5,z*side,.98],[x+2,y+6,z*side,.98]]}
 }
 const test=(label)=>{
  const T=pat.tissue,attrs=T.patch.geometry.attributes
  assert(T.patch.visible&&T.stats.vertices>50)
  let delta=0,peak=0,bad=0
  const before=attrs.position.array.slice(0,T.stats.vertices*3)
  draw()
  const p=attrs.position.array,I=T.patch.geometry.index.array
  for(let j=0;j<before.length;j+=3)delta=Math.max(delta,Math.hypot(p[j]-before[j],p[j+1]-before[j+1],p[j+2]-before[j+2]))
  for(let j=0;j<T.patch.geometry.drawRange.count;j+=3)for(let k=0;k<3;k++){
   const b=3*I[j+k],c=3*I[j+(k+1)%3]
   const span=Math.hypot(p[b]-p[c],p[b+1]-p[c+1],p[b+2]-p[c+2])
   if(span>16)bad++
   peak=Math.max(peak,span)
  }
  console.log(label,'delta',delta.toFixed(3),'edge',peak.toFixed(3),'torn',bad,'of',T.stats.triangles)
  assert(delta<.32&&peak<16&&!bad,'unstable wound while rotated '+label)
  return {delta,peak,bad}
 }
 tick(25);draw()
 const wounds=[injury(1,230,5),injury(2,213,2),injury(5,333,5,-1),injury(6,331,2,-1),injury(3,197,2,-1)]
 s.marks=wounds.slice()
 rebuild();test('original')
 d.frame.q.setFromAxisAngle(new V(0,1,0),Math.PI)
 d.z=47;refreshFrame(d)
 for(const id of ids)for(const n of rig[id].main.nodes){
  const z=nodeHeight(id,n)
  n.x=n.px=628-n.x
  n.lift+=d.z-2*z
 }
 draw();test('inverted')
 for(let i=0;i<3;i++){
  s.marks.push(injury(1,171+i*16,0,-1))
  markRevision++
  draw();test('added stroke '+i)
 }
 // Real controls, wrist separation and one absent shoe, holding a
 // rotated character, folding and returning to the bed on both axes.
 s.footwear[1].shoe='sneakers'
 s.marks.push({p:1,id:1,i:7,cut:true,...cutSite(1,263)})
 rebuild()
 const C=a.controls,hold=new V(314+d.x,-d.frame.cy-d.y,d.z)
 C.reset(true);C.beginGrip({n:d,c:spine,world:hold},313,313,2)
 for(const axis of [0,1,1,0]){
  assert(C.flip(axis))
  let i=0
  while(simulation.turnover.running){
   simulate()
   if(++i%10===0)draw()
   assert(i<220)
  }
  tick(18);draw()
  test('turn '+axis)
  assert(pat.sections.stats.boundaries===0)
 }
 grab=null;tick(104);draw();test('released')
 for(const outfit of ['sailor','gym','underwear']){
  s.outfit=outfit;rebuild();test(outfit)
 }
}
