// node tests/continuity.cjs --neck-rest
// Separate the head's orientation from the motion of its support.
{
 const d=trunk.upper,V=THREE.Vector3,Q=THREE.Quaternion
 const tick=n=>{for(let j=0;j<n;j++)simulate()}
 const quat=p=>new Q().setFromEuler(new THREE.Euler(p.tilt,p.roll,p.turn,'ZXY'))
 const point=p=>new V(p.x,p.y,p.z)
 const axial=y=>bodyPoint(new V(),d,314,y,0)
 function lift(height){
  const p=axial(242)
  grab={c:spine,n:d,spatial:true,roll:0,height,zero:d.z,x:d.x,y:d.y,
   startX:d.x,startY:d.y,world:new V(p.x,-p.y,p.z)}
 }
 function read(label){
  const p={...headPose()},q={...headPose(false,true)},local=headPose(true)
  const drop=q.z-p.z,b=spine.head.cervical,tilt=local.tilt
  const pin=bodyPoint(new V(),d,spine.neck.x,spine.neck.y,c7Z)
  const socket=pose=>new V(0,atlasY,atlasZ).applyQuaternion(quat(pose)).add(point(pose))
  assert(pin.distanceTo(socket(p))<=pin.distanceTo(socket(q))+.0001,label+' neck stretch')
  assert(Math.abs(pin.distanceTo(socket(q))-cervicalLength)<.0001,label+' neutral length')
  const expected=quat(local);orientSection(expected,d,128)
  assert(expected.angleTo(quat(p))<1e-6,'world pose does not follow neck')
  const gap=skullGap(p),pitch=b?.pitch||0
  console.log(label,'pitch',pitch.toFixed(3),'face',tilt.toFixed(3),'drop',drop.toFixed(2),'gap',gap.toFixed(2))
  return {p,local,drop,pitch,tilt,gap}
 }
 s.motion=false;s.outfit='gym';s.pain=0
 tick(24)
 // Check the sewn shoulder boundary and the last two rows of the
 // UV-split scan together. A coherent vertex normal can otherwise
 // hide a locally inverted triangle in the nape under the hair.
 function collar(){
  a.render(120)
  const P=position.array,N=normal.array,F=g.index.array,R=rest.array,B=g.attributes.bindPoint.array
  let area=0,back=0,count=0,min=1
  for(let k=0;k<g.drawRange.count;k+=3){
   const i=3*F[k],j=3*F[k+1],l=3*F[k+2]
   if(B[i+1]<102||B[i+1]>=104||Math.abs(R[i])>15||R[i+2]>9||R[i+2]<-23)continue
   const a=new V().fromArray(P,i),b=new V().fromArray(P,j),c=new V().fromArray(P,l)
   const u=new V().fromArray(N,i),v=new V().fromArray(N,j),w=new V().fromArray(N,l)
   const cross=b.sub(a).cross(c.sub(a))
   min=Math.min(min,u.dot(v),u.dot(w),v.dot(w))
   const scale=cross.length()
   if(cross.dot(u)<0)back+=scale
   area+=scale;count++
  }
  console.log('nape count / inverted area / normal dot',count,(back/area).toFixed(5),min.toFixed(3))
  assert(count>250&&back/area<.004&&min>.85,'nape fold')
 }
 collar()
 const base=read('pillow')
 assert(base.tilt<-.045&&base.tilt>-.16&&Math.abs(base.gap)<1.2)
 gaze.y=-1
 assert(headPose().tilt<0,'eye tracking lifts chin')
 gaze.y=1
 assert(headPose().tilt>-.16,'gaze pushes chin into chest')
 gaze.y=0
 for(const roll of [0,Math.PI,Math.PI/2]){
  resetCarrier();d.frame.q.setFromAxisAngle(new V(0,1,0),roll);refreshFrame(d)
  lift(158);tick(47)
  const state=read('suspended '+roll.toFixed(2))
  assert(state.drop>8&&state.drop<16&&state.gap>33)
  if(roll===0){
   assert(state.pitch>.21&&state.tilt>0&&state.tilt<.127,'head locked to lower neck swing')
   grab=null
   let peak=0,low=Infinity,last=state.p.tilt
   for(let j=0;j<55;j++){
    simulate()
    const p=headPose()
    peak=Math.max(peak,Math.abs(p.tilt-last));last=p.tilt
    low=Math.min(low,skullGap(p))
   }
   const end=read('landing')
   console.log('release peak / min clearance',peak.toFixed(3),low.toFixed(2))
   assert(peak<.11&&low> -1.2&&Math.abs(end.tilt-base.tilt)<.001)
  }else if(roll===Math.PI){
   assert(state.pitch<-.23&&state.tilt<base.tilt-.09&&state.tilt>-.35)
  }else assert(Math.abs(state.tilt-base.tilt)<.01&&Math.abs(spine.head.cervical.yaw)>.17)
  grab=null
 }
 // Choose a real overhang without a hand on the skull. A distal
 // separation enables free torso travel with the neck still intact.
 s.marks=[{id:1,p:1,y:263,r:7,cut:true,i:7}]
 markRevision++;rebuildRig();resetCarrier();d.y=-180;d.frame.grounded=true
 tick(60)
 const bent=read('edge')
 assert(d.frame.bow?.rotation&&bent.drop>2&&bent.drop<12&&Math.abs(bent.tilt)<.11)
 const live=bent.p
 s.marks.push({id:0,p:0,cut:true,neck:true,r:11.8,y:neckLine,x:314})
 markRevision++;rebuildRig()
 const split=headPose()
 assert(point(split).distanceTo(point(live))<.001&&quat(live).angleTo(quat(split))<.001)
 assert(!spine.head.cervical)
 s.marks=[];markRevision++;resetCarrier();rebuildRig();tick(25)
 const restored=read('restored')
 assert(quat(restored.p).angleTo(quat(base.p))<.001&&Math.abs(restored.drop)<.03)
 assert(!spine.head.frame&&!spine.head.cervical)
}
