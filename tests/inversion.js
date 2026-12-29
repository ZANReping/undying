{
s.motion=false;s.detail=true;s.pain=0;a.render(1);a.scene.updateMatrixWorld(true)
for(let i=-200;i<=200;i++)for(const dz of [-1,-.4,0,.3,1.35]){
 const z=wardFloorZ+i*.02
 const h=offsetFloorContact(Math.fround(floorContactZ(z)),dz)
 assert(Math.abs(floorContactZ(z+dz)-h)<.003,'cuff lifted projected skin')
}
s.outfit='gym'
s.motion=true;s.footwear=barePair();for(const x of s.footwear)x.sock='white'
s.marks=[{p:4,cut:true,i:7,...trunkSite({region:3,y:192})}]
markRevision++;rebuildRig()
const d=trunk.parts.at(-1),V=THREE.Vector3,P=position.array,B=g.attributes.bindPoint.array,R=a.patient.sections.regionAt
grab={c:spine,n:d,spatial:true,x:-486,y:315,height:48,startX:d.x,startY:d.y,zero:d.z,roll:0}
startBodyTurn(grab,{quaternion:new THREE.Quaternion()})
let time=0
const step=n=>{for(let i=0;i<n;i++)simulate();a.render(time+=n*17)}
step(65)
let worstSide=0,leastBend=Math.PI,mostBend=-Math.PI
function measureKnee(id){
 const c=rig[id].main,[thigh,shin]=c.edges
 const [hip,knee,ankle]=c.nodes.map(v=>new V(v.x,v.y,nodeHeight(id,v)))
 const u=knee.clone().sub(hip).normalize(),v=ankle.clone().sub(knee).normalize()
 const f=new V(-Math.sin(thigh.rest),Math.cos(thigh.rest),0).applyQuaternion(d.frame.q)
 const side=new V(Math.cos(thigh.rest),Math.sin(thigh.rest),0).applyQuaternion(d.frame.q)
 side.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(f,u))
 const front=side.clone().cross(u)
 const lateral=Math.abs(Math.asin(clamp(side.dot(v),-1,1))-thigh.rest+shin.rest)
 const flex=Math.atan2(-front.dot(v),u.dot(v))
 worstSide=Math.max(worstSide,lateral)
 mostBend=Math.max(mostBend,flex);leastBend=Math.min(leastBend,flex)
 assert(lateral<.265&&flex>-.18&&flex<2.32,'knee '+id+' sideways '+lateral+' flex '+flex)
}
const stats=label=>{
 for(const id of [5,6])measureKnee(id)
 const snapshot=P.slice()
 const minimum=array=>{
  let low=Infinity
  for(let k=2;k<array.length;k+=3)low=Math.min(low,array[k])
  return low
 }
 for(const {sock} of a.patient.footwear.sides){
  assert(minimum(sock.pos)>=wardFloorZ,'stocking went through floor')
  for(const child of sock.mesh.children)assert(minimum(child.geometry.attributes.position.array)>=wardFloorZ,'frayed edge went through floor')
 }
 const bones=rig[5].main.nodes.map(v=>[v.x,v.y,nodeHeight(5,v)].map(Math.round))
 d.z+=160
 for(const id of [5,6])for(const n of rig[id].main.nodes)n.lift+=160
 a.render(time+=15)
 let err=0,bad=0,under=0,all=0
 let peak=0
 for(const i of new Set(g.index.array.subarray(0,g.drawRange.count))){
  if(R[i]<5||B[3*i+1]<340)continue
  all++
  assert(snapshot[3*i+2]>=wardFloorZ-.005,'leg went through floor')
  const k=i*3,h=P[k+2]-160
  if(h<wardFloorZ-.4)under++
  peak=Math.min(peak,h-wardFloorZ)
  const delta=Math.hypot(P[k]-snapshot[k],P[k+1]-snapshot[k+1],Math.max(wardFloorZ,h)-snapshot[k+2])
  if(delta>.12)bad++
  err=Math.max(err,delta)
 }
 d.z-=160
 for(const id of [5,6])for(const n of rig[id].main.nodes)n.lift-=160
 a.render(time+=10)
 assert(all>20000&&err<.15&&bad===0,"double projection: "+label+" "+err)
 console.log(label,JSON.stringify(bones),Math.round(d.z),'floor pen',under,peak.toFixed(1),'distorted',bad,all,err.toFixed(2))
}
for(const i of [1.45,2.3,2.76,2.98,Math.PI,3.57,4.77,Math.PI]){
 grab.height=-174;grab.bodyTurn.goal.setFromEuler(new THREE.Euler(.26,i,.03))
 step(62);stats(i)
}
grab=null;step(250);stats('settled')
s.footwear[0].wear.white=[[-68,0,9,.2]]
for(const peel of [.1,.32,.54,.73,.9]){
 s.footwear[0].peel=peel
 step(5)
 stats('rolled '+peel)
}
assert(a.patient.footwear.sides[0].sock.mesh.children.length>0)
const ankles=()=>[5,6].map(id=>{
 const v=rig[id].main.nodes[2]
 return new V(v.x,v.y,nodeHeight(id,v))
})
const landed=ankles()
step(180)
const drift=Math.max(...ankles().map((v,i)=>v.distanceTo(landed[i])))
console.log('floor drift in three seconds',drift)
assert(drift<2.5,'contact drift '+drift)
// Release a calf after carrying it past vertical. Gravity alone would
// pull the shin into its mechanical stop and leave the foot in the air.
for(const id of [5,6]){
 const [hip,knee,ankle,tip]=rig[id].main.nodes
 const axis=new V(knee.x-hip.x,knee.y-hip.y,nodeHeight(id,knee)-nodeHeight(id,hip)).normalize()
 const nn=axis.applyAxisAngle(new V(1,0,0).applyQuaternion(d.frame.q),-Math.PI*(id===5?120:106)/180)
 for(const [n,reach] of [[ankle,126],[tip,185]]){
  n.px=n.x=knee.x+reach*nn.x
  n.py=n.y=knee.y+reach*nn.y
  n.prevLift=n.lift=nodeHeight(id,knee)+reach*nn.z-bindHeight(id,n)
  n.z=n.vz=n.liftV=n.floorLoad=0
 }
}
step(150)
assert(ankles().every(p=>p.z<wardFloorZ+52),'knee remained stuck in flexion')
grab={c:spine,n:d,spatial:true,x:d.x,y:d.y,height:-174,startX:d.x,startY:d.y,zero:d.z,roll:0}
startBodyTurn(grab,{quaternion:new THREE.Quaternion()})
for(let i=36;i>=0;i--){
 grab.bodyTurn.goal.setFromEuler(new THREE.Euler(.26*i/36,i*Math.PI/36,.03*i/36))
 for(let k=0;k<4;k++)simulate()
}
step(70)
assert(!turned(d),'failed to return to neutral')
for(const id of [5,6])measureKnee(id)
grab.height=98
step(96)
assert(d.z>91&&ankles().every(p=>p.z>wardFloorZ+24),'leg stuck to floor after lift')
for(const id of [5,6])measureKnee(id)
grab=null
step(240)
assert(d.frame.grounded&&d.z< -125,'carrier failed to fall')
for(const id of [5,6])measureKnee(id)
console.log('OK controlled lateral bend, flexion limits and re-lift',worstSide,leastBend,mostBend)

}
