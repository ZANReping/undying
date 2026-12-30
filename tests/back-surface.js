// node tests/continuity.cjs --back-surface
// Follow the posed index buffer, including the actual shoulder seams.
{
 const V=THREE.Vector3,d=trunk.upper
 const {sections,scanned,vertexCount}=a.patient,B=g.attributes.bindPoint.array,P=position.array,N=normal.array,reg=sections.regionAt,R=rest.array
 let tm=2000
 Object.assign(s,{motion:true,pain:0,loose:{},detail:true,marks:[],footwear:barePair(),physicsSleep:false,softness:100})
 simulation.webBudget=18;avatar=a
 function render(){a.render(tm+=73)}
 function step(n){while(n-->0)simulate()}
 function reset(bed=true,outfit='none.none.blush.petal'){
  grab=null;s.roomHidden={bed:!bed};a.ward.syncEquipment()
  resetCarrier()
  for(const id of ids){delete rig[id];delete growing[id]}
  spine.head=vec(314,56);spine.neck=vec(314,111)
  Object.assign(s,{cup:'C',outfit});markRevision++;rebuildRig();step(38);render()
 }
 function proneBack(){
  reset(false)
  d.z=195;d.frame.q.setFromAxisAngle(new V(0,1,0),Math.PI);refreshFrame(d)
  for(const id of ids)for(const n of rig[id].main.nodes){
   const x=bodyPoint(new V(),d,n.bx,n.by,bindHeight(id,n))
   n.x=n.px=x.x;n.y=n.py=x.y;n.lift=x.z-bindHeight(id,n);n.z=0
  }
  render()
 }
 function reach(id,angle,forward=0){
  const rad=Math.PI/180,v=new V(),c=rig[id].main
  const dir=bodyVector(new V(),d,side(id)*Math.sin(angle*rad)*Math.cos(forward*rad),Math.cos(angle*rad)*Math.cos(forward*rad),Math.sin(forward*rad),false,128)
  for(const [j,n] of c.nodes.entries()){
   if(j===0)bodyPoint(v,d,n.bx,n.by,bindHeight(id,n))
   else v.addScaledVector(dir,c.edges[j-1].len)
   n.x=v.x;n.y=v.y;n.lift=v.z-bindHeight(id,n);n.z=0
  }
  render()
 }
 proneBack()
 const mesh=g.index.array,L=[],Rgt=[],lumbar=[],all=[],near=[]
 function posterior(i){
  const k=i*3
  return i>=scanned&&reg[i]===3&&R[k+1]>114&&R[k+1]<258&&R[k+2]<-11&&Math.abs(R[k])<31
 }
 for(let i=scanned;i<vertexCount;i++){
  if(!posterior(i))continue
  const k=i*3,x=R[k],y=R[k+1],w=Math.abs(x)
  if(y>125&&y<158&&w>=8&&w<=23)(x<0?L:Rgt).push(k)
  if(y>189&&y<220&&w<12)lumbar.push(k)
  all.push(k)
 }
 const restP=P.slice(),X=new V(),Y=new V(),Z=new V(),ref=new V()
 for(let j=0;j<g.drawRange.count;j+=3){
  const a=mesh[j],b=mesh[j+1],c=mesh[j+2]
  if(posterior(a)&&posterior(b)&&posterior(c))near.push([3*a,3*b,3*c])
 }
 assert(near.length>6000&&L.length>100&&Rgt.length>100)
 function change(ids,ref=restP){
  let peak=0
  for(const k of ids)peak=Math.max(peak,Math.abs(P[k+2]-ref[k+2]))
  return peak
 }
 function align(){
  let min=1
  for(const [a,b,c] of near){
   X.fromArray(P,a)
   const face=Y.fromArray(P,b).sub(X).cross(Z.fromArray(P,c).sub(X)).normalize()
   ref.fromArray(N,a).add(X.fromArray(N,b)).add(Z.fromArray(N,c)).normalize()
   min=Math.min(min,face.dot(ref))
  }
  return min
 }
 const mean=keys=>keys.reduce((z,k)=>z+P[k+2]-d.z,0)/keys.length
 const groove=mean(lumbar.filter(k=>Math.abs(R[k])>=6&&Math.abs(R[k])<=8))-mean(lumbar.filter(k=>Math.abs(R[k])<=1.7))
 console.log('rear surface',near.length,'lumbar relief',groove.toFixed(2))
 assert(groove>.58&&groove<2.3,'missing or excessive lumbar relief')
 for(const id of [1,2]){
  let min=1
  const active=id===1?L:Rgt,other=id===1?Rgt:L
  for(const [angle,forward] of [[42,27],[90,0],[135,0],[165,12],[5,64],[4,-31]]){
   reach(id,angle,forward)
   const motion=change(active),drift=change(other),low=align()
   console.log('reach',id,angle,forward,motion.toFixed(2),drift.toFixed(2),'align',low.toFixed(2))
   assert(motion>.42&&drift<.12,'scapula did not move independently')
   const once=P.slice();render()
   assert(change(all,once)<.12)
   min=Math.min(min,low)
  }
  reach(id,6,-11)
  assert(min>.48&&change(active)<.4,'blade folding or permanent drift')
  proneBack()
 }
}
