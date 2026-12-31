// The same unbroken skin loop on all four outfits lies just above the
// collar. One narrow strand of hair extends below it, behind the neck.
// Keep that entire strand on the head, including its lowest triangle.
const neckLine=60+(95.12-52)*.955
const neckJoint={mark:null,planes:[],body:{id:0,free:true},volume:null}
// The visible skull and its colliders share the same centre and ZXY
// orientation in table coordinates.
const skullFrame={}
const headAngles=new THREE.Euler(0,0,0,'ZXY'),headQ=new THREE.Quaternion()
// The head pivot lives near the middle of the face scan. Attach the
// top of the spine at the occipital joint inside it instead. Relative
// to C7, the seven intervals in the cervical arc keep their rest length.
// The head centre moves as the chin tilts around this socket.
const atlasY=22,atlasZ=-7,c7Z=5.2
const neckRise=50.7-atlasY*Math.cos(.102)-atlasZ*Math.sin(.102)
const neckDepth=19-c7Z-atlasY*Math.sin(.102)+atlasZ*Math.cos(.102)
const cervicalLength=Math.hypot(neckRise,neckDepth)
const headLoad={},headProbe={},socketProbe={}
function cervicalSpan(bend){
 // Length of the chord through the seven equal-length links.
 const a=bend/14
 return Math.abs(a)<1e-5?1:Math.sin(7*a)/(7*Math.sin(a))
}
function bendHead(p,pitch,yaw,nod){
 const d=trunk.upper,n=spine.neck,h=spine.head
 // Compensate the eccentric skull pivot. Pitch describes the motion
 // of the skull's mass, nod its rotation. They need not coincide.
 const swing=pitch+.684*(pitch-nod)-.007*faceState.breath-(waking.active?.018*waking.nod:0)
 const span=cervicalSpan(nod)
 const C=Math.cos(swing)*span,S=Math.sin(swing)*span
 const reach=neckRise*C+neckDepth*S
 const theta=Math.atan2(h.x-n.x,n.y-h.y)+yaw
 p.tilt+=nod;p.turn+=yaw
 const u=atlasZ*Math.sin(p.roll),w=atlasZ*Math.cos(p.roll)
 const c=Math.cos(p.tilt),s=Math.sin(p.tilt),v=atlasY*c-w*s
 const ct=Math.cos(p.turn),st=Math.sin(p.turn)
 p.x=n.x+d.x+reach*Math.sin(theta)-ct*u+st*v
 p.y=n.y+d.y-reach*Math.cos(theta)-st*u-ct*v
 p.z=c7Z+d.z+neckDepth*C-neckRise*S-atlasY*s-w*c
}
// Height of the centre of a contacting skull sphere. The same contact
// envelope is used for clearance, angular reaction and translation.
function skullSeatZ(x,y,z,r){
 let seat=spineDeck(x,y,z)+r
 if(bedPresent()&&z> -14&&z<r+20){
  const rail=simulation.fixtures?.railHeight?.(x,y,r)
  if(rail>seat)seat=rail
 }
 return seat
}
function skullGap(p){
 const v=headProbe
 let gap=Infinity
 for(const q of neckJoint.volume.points){
  placeHeadPoint(v,p,q.u,q.v,q.h)
  gap=Math.min(gap,v.z-skullSeatZ(v.x,v.y,v.z,q.radius))
 }
 // On the compressed pillow the nape rests a little above mattress
 // height. Fade out over the same rim as the linen load field.
 if(bedPresent()&&p.z> -64&&gap<28)gap-=1.97*footSoft(118,68,Math.abs(p.x-314))*footSoft(83,34,Math.abs(p.y-65))
 return gap
}
// Retain the lever of the picked point relative to the occipital
// joint. In particular, sliding the forehead along the head-to-foot
// axis applies a moment even if the back of the skull is supported.
function captureCervicalGrip(g){
 const n=spine.head.cervical,p=headPose(),w=g.world
 g.neckPitch??=n?.pitch||0;g.neckYaw??=n?.yaw||0;g.neckNod=n?.nod||0
 let y=-23,z=34
 if(w){
  const v=bodyVector(headProbe,trunk.upper,w.x-p.x,-w.y-p.y,w.z-p.z,true,128)
  const probe=socketProbe
  placeHeadPoint(probe,p,0,atlasY,atlasZ)
  bodyVector(probe,trunk.upper,probe.x-p.x,probe.y-p.y,probe.z-p.z,true,128)
  y=v.y-probe.y;z=v.z-probe.z
 }
 const k=1/Math.max(28,Math.hypot(y,z))
 g.neckForward=clamp(z*k,-1,1)
 g.neckRise=clamp(y*k,-1,1)
}
// The angular contact normal lives in the shoulder frame. Project
// closing velocity and penetration on that normal, retaining tangential
// motion and rotation at the upper joint on a supporting surface.
function seatCervical(b,g,lever,restGap){
 // A lateral spinal bend can sweep the skull from a pillow onto a
 // different support. Its neutral depth is no longer a safe lower bound.
 const pad=Math.min(0,trunk.upper.frame.bow?.turning?Math.max(-.62,restGap):restGap)-.045
 let into=pad-skullGap(headPose())
 if(into<=0)return
 const normal=g.x*g.x+g.z*g.z
 if(normal>.075){
  const speed=(b.vp*g.z-b.vy*g.x)/normal
  if(speed<0){b.vp-=speed*g.z;b.vy+=speed*g.x}
  for(let i=0;i<3&&into>.002;i++){
   const gain=clamp(into/(lever*normal),0,.145)
   const x=b.pitch,y=b.yaw
   b.pitch=clamp(x+g.z*gain,-.49,.52)
   b.yaw=clamp(y-g.x*gain,-.286,.286)
   const next=pad-skullGap(headPose())
   if(next>=into){b.pitch=x;b.yaw=y;break}
   into=next
  }
 }
 if(into<=.06||restGap<pad)return
 // At a sharp obstacle the support can change during the swing.
 // Find the largest safe fraction of this same joint motion.
 const pitch=b.pitch,yaw=b.yaw,nod=b.nod
 let lo=0,hi=1
 for(let i=0;i<7;i++){
  const k=(hi+lo)*.5
  b.pitch=pitch*k;b.yaw=yaw*k;b.nod=nod*k
  if(skullGap(headPose())>=pad)lo=k
  else hi=k
 }
 b.pitch=pitch*lo;b.yaw=yaw*lo;b.nod=nod*lo
 b.vp*=.45*lo;b.vy*=.45*lo;b.vn*=.45*lo
}
// Voluntary extension only while the neck rests in the open or closed
// stock. Manual input and loss of muscle tone take priority.
function lookingThroughStock(){
 const m=simulation.machine?.current
 return m?.key==='guillotine'&&m.engaged&&m.inStock&&!m.release&&!neckJoint.mark&&
  !isDown()&&grab?.n!==spine.head&&missingHemispheres()<2
}
function axleInPlace(){
 const m=simulation.machine?.current
 return !!(m?.axial&&m.engaged&&!neckJoint.mark&&!trunk.upper.gone)
}
function advanceCervical(){
 const h=spine.head,d=trunk.upper,f=d.frame
 const held=grab?.n===h&&grab.spatial
 if(!held&&!h.cervical&&!f.turned&&!f.bow?.active&&!d.z&&Math.abs(d.x)<39&&Math.abs(d.y)<24)return
 const b=h.cervical??={pitch:0,yaw:0,vp:0,vy:0,nod:0,vn:0}
 const g=bodyVector(headLoad,d,0,0,-1,true,128)
 const p=headPose(false,true),restGap=skullGap(p),gap=Math.max(0,restGap)
 const carried=grab?.n===d||f.grounded||!d.vz
 // The support and head accelerate together during free fall. Gravity
 // produces torque only to the extent the shoulder resists that fall.
 const arm=carried?1:clamp(.08-Math.min(0,d.vz)*.011,0,.23)
 const freedom=footSoft(0,17,gap)
 // Project a supporting force into the two cervical degrees of freedom.
 // Compare the loaded skull with the trunk's own support, then convert
 // linear clearance into an angle about the actual neck-to-skull lever.
 // A displaced platform can push the skull up as well as let it hang.
 const excess=f.grounded?Math.max(0,f.skullFloor-f.trunkFloor||0):0
 const lever=Math.max(25,Math.hypot(h.x-spine.neck.x,h.y-spine.neck.y))
 const yieldAngle=clamp((Math.max(0,-restGap-1.05)+.58*excess)/lever,0,.3)
 const push=yieldAngle*footSoft(11,0,gap)
 // A bending thorax already contributes the axial component. Keep
 // more of the free swing transverse to the cervical column.
 let pitch=(-.30*g.z-.034*g.y)*arm*freedom+g.z*push
 let yaw=g.x*(.228*arm*freedom-push),aim
 const watching=lookingThroughStock(),guided=axleInPlace()
 if(watching){
  // Resolve the front of the moving stock in the shoulder frame.
  // Split elevation across the lower arc and occipital joint so the
  // upper neck stays in its aperture even as the chest settles.
  const a=simulation.machine.current.bay.turn
  const forward=bodyVector(headProbe,d,-Math.sin(a),Math.cos(a),0,true,128)
  aim=clamp(Math.atan2(-forward.y,forward.z)+.102,-.48,1.115)
  pitch=.46*aim
  yaw=clamp(forward.x*.35,-.12,.12)
 }else if(guided){
  const a=simulation.machine.current.bay.turn
  const shaft=bodyVector(headProbe,d,-Math.cos(a),-Math.sin(a),0,true,128)
  // Small radial play at the swivel allows the neck to deflect
  // without locking the skull to a world-space pose.
  aim=clamp(Math.atan2(-shaft.y,shaft.z)+.102,.52,1.105)
  pitch=.43*aim+.055*pitch
  yaw=clamp(.46*shaft.x+.095*yaw,-.22,.22)
 }
 if(held){
  if(grab.neckNod==null)captureCervicalGrip(grab)
  const along=grab.y-(grab.startY??h.y),up=grab.height-(grab.zero||0)
  const moment=(up*grab.neckRise-along*grab.neckForward)/35
  const swing=Math.atan2(-up,lever)
  pitch=grab.neckPitch+swing+.245*moment
  yaw=grab.neckYaw
  aim=grab.neckNod+.58*swing+moment
 }
 const drag=held?.59:.46+.13*freedom,k=held?.234:watching?.139:carried?.171:.017
 b.vp=clamp((b.vp+(clamp(pitch,-.336,.49)-b.pitch)*k)*drag,-.052,.052)
 b.vy=clamp((b.vy+(clamp(yaw,-.263,.263)-b.yaw)*k)*drag,-.048,.048)
 b.pitch=clamp(b.pitch+b.vp,-.355,.52);b.yaw=clamp(b.yaw+b.vy,-.286,.286)
 // Distinguish a drag on the face from passive hanging. Under loading,
 // the upper joint can extend even when the lower link cannot descend.
 const target=aim??(.48*b.pitch-.046*g.z*arm*freedom)
 const limit=watching||guided?1.115:.994
 const nodTarget=clamp(clamp(target,b.pitch-.59,b.pitch+.835),-.694,limit)
 b.vn=clamp((b.vn+(nodTarget-b.nod)*(held?.233:.153))*(held?.55:.60),-.066,.066)
 b.nod=clamp(b.nod+b.vn,-.72,Math.max(b.nod,limit+.02))
 if(gap<38)seatCervical(b,g,lever,restGap)
 if(!held&&Math.abs(b.pitch)+Math.abs(b.yaw)+Math.abs(b.vp)+Math.abs(b.vy)+Math.abs(b.nod)+Math.abs(b.vn)<.00001)h.cervical=null
}
function headPose(local=false,neutral=false){
 const h=spine.head,f=faceState,p=skullFrame,free=neckJoint.mark
 if(free){p.x=h.x;p.y=h.y+4.3+f.breath*.36;p.z=h.z}
 // A slight chin tuck rests the nape on the compressed pillow. Keep
 // the eye target separate so looking upward cannot hold the neck up.
 p.tilt=free?h.tilt:-.102-gaze.y*.035-(h.elev||0)*.008
 p.roll=free?h.roll:gaze.x*.14+(h.twist||0)
 p.turn=free?h.turn:f.orientation
 if(waking.active&&!free){
  p.tilt-=.055*waking.nod;p.roll-=.047*waking.turn
 }
 if(!free){
  const b=neutral?null:h.cervical
  bendHead(p,b?.pitch||0,b?.yaw||0,b?.nod||0)
 }
 if(!local&&!free&&articulated(trunk.upper)){
  const d=trunk.upper
  bodyPoint(p,d,p.x-d.x,p.y-d.y,p.z-d.z)
  headQ.setFromEuler(headAngles.set(p.tilt,p.roll,p.turn,'ZXY'))
  orientSection(headQ,d,128)
  headAngles.setFromQuaternion(headQ,'ZXY')
  p.tilt=headAngles.x;p.roll=headAngles.y;p.turn=headAngles.z
 }
 p.lag=clamp(f.hair-f.orientation,-.25,.25)
 p.ct=Math.cos(p.tilt);p.st=Math.sin(p.tilt)
 p.cr=Math.cos(p.roll);p.sr=Math.sin(p.roll)
 p.c=Math.cos(p.turn);p.s=Math.sin(p.turn)
 return p
}
function placeHeadPoint(p,f,x,y,z){
 const u=f.cr*x+f.sr*z,w=f.cr*z-f.sr*x,v=f.ct*y-f.st*w
 p.x=f.x+f.c*u-f.s*v;p.y=f.y+f.s*u+f.c*v;p.z=f.z+f.st*y+f.ct*w
}
function neckTarget(q){
 if(q.globe||q.cranial||contactHair(q))return false
 if(q.cap)return q.p===0
 if(q.p!==0&&q.p!==3)return false
 const depth=q.skinZ??0
 return Math.abs(q.x-314)<15.8&&q.y>=96&&q.y<=114.8&&depth>-26&&depth<16
}
// The fitted neckline straddles two material charts. Only the upper
// chart also contains the jaw. Restored contacts have no skinZ field.
function neckBandTarget(q){
 return !q.cap&&neckTarget(q)&&(q.region===3||q.region===0&&q.depthZ> -26&&q.depthZ<16)
}
function hitName(q){
 if(contactHair(q))return "头发"
 if(s.selected===13&&neckBandTarget(q))return '颈部'
 return (s.selected===7||s.selected===11)&&neckTarget(q)?'颈部':regions[q.p]
}
function orientHead(n,p){
 if(n.frame)return
 const f=bodyFrame(n,0)
 f.q.setFromEuler(headAngles.set(p.tilt,p.roll,p.turn,'ZXY'))
 refreshFrame(n)
}
function syncNeck(live){
 const m=s.marks.find(m=>m.cut&&m.neck)??null
 if(m===neckJoint.mark)return
 const placed=m&&live?headPose():null
 neckJoint.mark=m;neckJoint.planes=m?[m]:[]
 const n=spine.head
 n.frame=null;n.cervical=null;n.bearing=null;n.elev=n.twist=0
 if(!m){
  const x=spine.neck.x,y=spine.neck.y-55
  Object.assign(n,{x,y,px:x,py:y,z:0,vz:0,turn:0,spin:0,tilt:0,roll:0})
  Object.assign(faceState,{orientation:0,hair:0,hairV:0})
  return
 }
 const sign=m.dir===1?1:-1
 // The socket lets go at the current pose. Keep a saved, unposed head
 // accessible beside the pillow when restoring an older game.
 const x=live?placed.x:314+sign*52,y=live?placed.y-4.3:54
 faceState.breath=faceState.breathPhase=0
 Object.assign(n,{x,y,px:x,py:y,z:live?placed.z:33,vz:0,turn:live?placed.turn:-sign*.76,
   spin:0,tilt:live?placed.tilt:0,roll:live?placed.roll:0,settle:placed&&neckJoint.volume&&skullGap(placed)<5?12:0})
 n.supported=false;n.rollRadius=42
 orientHead(n,n)
 if(live&&!n.settle){
  // Rigid point velocity at release, including the tangential speed
  // inherited from the moving shoulders. Never inject a side impulse.
  const d=trunk.upper,w=d.frame.omega
  const x=placed.x-d.x-314,y=placed.y-d.y-d.frame.cy,z=placed.z-d.z
  n.px-=clamp(d.vx+w.y*z-w.z*y,-10,10)
  n.py-=clamp(d.vy+w.z*x-w.x*z,-10,10)
  n.vz=clamp(d.vz+w.x*y-w.y*x,-10,10)
  n.frame.omega.copy(w)
 }
}
function freeHeadImpulse(amp,dir){
 const n=spine.head
 n.px-=dir*amp*3.7;n.py+=amp*1.55
 n.vz+=amp*1.47;n.spin-=dir*amp*.054
}
const skullContactPoint={}
function spinHead(n,held,contact,dx,dy){
 if(!n.frame)orientHead(n,n)
 const f=n.frame,w=f.omega
 const load=n.bearing
 if(load?.weight){
  // Integrate the pressure centroid once per time step, regardless
  // of the number of solver iterations. About that point the head's
  // weight has an eccentric moment and parallel-axis inertia.
  if(!held&&contact&&!n.settle){
   const x=load.x/load.weight,y=load.y/load.weight,r=Math.hypot(x,y)
   const radius=clamp(load.z/load.weight,20,44)
   n.rollRadius=radius
   if(r>2.3){
    const spin=-fallSpeed(0)*(1-2.3/r)/(470+radius*radius+r*r)
    w.x+=y*spin;w.y-=x*spin
   }
  }
  load.x=load.y=load.z=load.weight=0
 }
 f.grounded=contact
 if(held&&grab.bodyTurn)advanceBodyTurn(n,true)
 else{
  // No-slip would require vx = R wy, vy = -R wx. Transfer the
  // tangential slip to both bodies of motion. Static friction cuts
  // in only on support, preserving angular momentum in free flight.
  const radius=n.rollRadius||42
  if(!held&&contact&&!n.settle){
   const slipX=dx-w.y*radius,slipY=dy+w.x*radius
   const k=Math.min(.285,1.14/Math.max(.01,Math.hypot(slipX,slipY)))
   const friction=clamp(.91+.004*Math.hypot(dx,dy),.91,.95)
   n.x-=k*slipX;n.y-=k*slipY
   w.x=(w.x-2.27*k*slipY/radius)*friction
   w.y=(w.y+2.27*k*slipX/radius)*friction
   w.z*=.83
  }else w.multiplyScalar(held?.63:n.settle?.19:.992)
  w.z+=n.spin*(held?.34:.22)
  if(held&&!grab.bodyTurn){
   w.x=lerp(w.x,-dy*.004,.16)
   w.y=lerp(w.y,dx*.004,.16)
  }
  const speed=w.length()
  if(speed>.00016){
   spinV.copy(w).multiplyScalar(1/speed)
   f.q.premultiply(spinDelta.setFromAxisAngle(spinV,Math.min(speed,.204)))
   refreshFrame(n)
  }else w.setScalar(0)
 }
 headAngles.setFromQuaternion(f.q,'ZXY')
 n.tilt=headAngles.x;n.roll=headAngles.y;n.turn+=wrap(headAngles.z-n.turn)
}
function stepHead(){
 const n=spine.head,held=grab?.n===n,contact=n.supported
 n.supported=false
 const drag=held?.58:contact?.898:.987
 const dx=clamp((n.x-n.px)*drag,-10,10),dy=clamp((n.y-n.py)*drag,-10,10)
 n.px=n.x;n.py=n.y
 if(held){
  // Retain the original surface offset, including side and cap grabs.
  const move=Math.hypot(grab.x-grab.startX,grab.y-grab.startY)
  const h=clamp(grab.headZ+(grab.spatial?grab.height:clamp(move*.27,0,63)+(grab.raise||0)+(grab.depthLift||0)),wardFloorZ+45,wardCeilingZ)
  n.x+=dx+clamp((grab.x+grab.headX-n.x)*.245,-5.4,5.4)
  n.y+=dy+clamp((grab.y+grab.headY-n.y)*.245,-5.4,5.4)
  n.vz=clamp((n.vz+(h-n.z)*.21)*.7,-8,8)
  const line=grab.line
  if(grab.bodyTurn)n.spin=0
  else if(line?.weight&&line.heading!=null){
   n.spin=n.spin*.51+clamp(wrap(line.heading-n.turn)*.22,-.09,.09)*line.weight
  }else if(grab.twisting)n.spin=n.spin*.51+clamp(wrap(grab.roll-n.turn)*.22,-.09,.09)
  else n.spin+=clamp((grab.headY*dx-grab.headX*dy)*.000047,-.012,.012)
 }else{
  n.x+=dx;n.y+=dy
  n.vz=fallSpeed(n.vz)
  if(contact&&Math.abs(dx)+Math.abs(dy)<.026){n.px=n.x;n.py=n.y}
 }
 n.z+=n.vz;n.spin=clamp(n.spin*(held?.82:contact?.75:.947),-.14,.14)
 spinHead(n,held,contact,dx,dy)
 n.x=clamp(n.x,wardHead.x0,wardHead.x1);n.y=clamp(n.y,wardHead.y0,wardHead.y1)
 headDeck(n,held,contact)
}
// Use the rotated occiput when resting on the bed or floor.
// The raised pillow and equipment have their own contact surfaces.
function headDeck(n,held,contact){
 const f=headPose(),v=skullContactPoint
 let floor=-Infinity,rx=0,ry=0,depth=42
 for(const p of neckJoint.volume.points){
  placeHeadPoint(v,f,p.u,p.v,p.h)
  const radius=f.z-v.z+p.radius
  const h=(belowBed(v.x,v.y,n.z)?wardFloorZ:mattressZ)+radius
  if(h<=floor)continue
  floor=h;rx=v.x-f.x;ry=v.y-f.y;depth=radius
 }
 if(n.z<=floor+.002){
  const landing=Math.max(0,-n.vz)
  n.z=floor;n.vz=Math.max(n.vz,0);n.supported=true;n.rollRadius=clamp(depth,29,52)
  if(!held&&!contact&&!n.settle&&landing>1.2){
   // The actual supporting cheek, nape or crown supplies the moment
   // arm. A flat landing contributes very little rotation.
   const k=Math.min(.00069,landing*.000103)
   const moment=Math.min(k,.007/Math.max(1,Math.hypot(rx,ry)))
   n.frame.omega.x+=ry*moment;n.frame.omega.y-=rx*moment
   if(landing>5.8)n.vz=landing*.083
  }
 }
}
function moveHeadContact(x,y,z,w,span){
 const n=spine.head
 const m=grab?.n===n?.22:.61
 if(span?.g===neckJoint.volume&&z>.35&&grab?.n!==n){
  const b=n.bearing??={x:0,y:0,z:0,weight:0}
  const {a,r}=span,f=headPose(),load=w*m*z
  b.x+=(a.x-f.x-x*r)*load;b.y+=(a.y-f.y-y*r)*load
  b.z+=(f.z-a.z+z*r)*load;b.weight+=load
 }
 n.x+=x*w*m;n.y+=y*w*m;n.z+=z*w*m
 if(z>.35){n.vz=Math.max(0,n.vz)*.55;n.supported=true}
 if(z<-.35)n.vz=Math.min(0,n.vz)
 if(z<0)n.recheckDeck=true
}

// Exclude the jaw and the hair tips. The coordinates here are the scan
// coordinates, not an axis-aligned test on the already turned head.
function neckSkinWeight(x,y,z){
 if(y<=82||y>=111||z<=-26||z>=16||x>=24)return 0
 return footSoft(82,91.5,y)*footSoft(24,14,x)*footSoft(-26,-18,z)*footSoft(16,8,z)
}

function cervicalProfile(angle,y,blend){
  const a=Math.sin(angle),b=Math.cos(angle),h=Math.max(0,y-105)
  const c=1/(1+Math.exp((y-103.78)/5.17)),size=11.89+.038*h*h
  // Continue the fuller upper nape into the neck. Include the
  // derivatives so the highlight follows the same surface.
  const cap=clamp((y-87)/18,0,1),rim=clamp((.28-b)/1.1,0,1)
  const crest=4.42*(1-cap*cap*(3-2*cap)),rear=rim*rim*(3-2*rim)
  const centre=crest*rear+1.88+10.16*c,w=12.09+.029*(y-102)+.203*h*h
  const t=clamp((y-89)/26.2,0,1)
  return {angle,x:w*a,y,z:centre+size*b,blend,q:1-t*t*(3-2*t),dq:-6*t*(1-t)/26.2,
   tx:w*b,tz:(6*rim*(1-rim)*crest/1.1-size)*a,sx:(.029+.406*h)*a,sz:-4.42*rear*cap*(1-cap)/3-10.16*c*(1-c)/5.17+.076*h*b,
   nx:0,ny:0,nz:0}
 }
// The clipper measures a loop on the original scan. Use the
// adjoining material profile for both rims, relative to the skull pivot.
function neckContour(x,z){
 const c=cervicalProfile(Math.atan2(x/.956,z/.935+5.5),neckLine,1)
 return {x:c.x,z:c.z-19}
}

// The scan ends at a sparse ring with several texture islands. The
// fitted shoulder starts at a denser one. Both remain indexed as before.
// Build one normal stencil from the visible triangles of the active fit.
function makeNeckSurface(surface,pattern,rest,bind,P,N,region,hair){
 let version=-1,groups,tri,sum
 // Dense vertex lookup keeps the cost of a topology edit proportional
 // to the local work. Most of the scan is well outside the neckline.
 const offset=new Int32Array(region.length)
 const bell=x=>Math.exp(-x*x)
 // Use a shared analytic neck profile for the two very different
 // tessellations of a fitted collar. Store both tangents at rest so
 // the posed normal can include the derivative of the bend weight.
 function column(i,y,x,z,upper,fitted){
  const rim=fitted?pattern.neckPhase.get(i):null
  let angle,blend
  if(upper){
   angle=rim??Math.atan2(x,z+5.5)
   const rear=footSoft(6,-12,z)
   const ramp=footSoft(95.35-9.6*rear,100.65-1.7*rear,y)
   blend=rim!=null?1:ramp*neckSkinWeight(Math.abs(x),rest[i*3+1],z)
   if(!fitted)blend*=footSoft(108.4,102.1,y)
   if(rim!=null)y=103.14
   else if(fitted&&y>neckLine)y=neckLine+.52*(y-neckLine)
  }else{
   angle=pattern.rows[i-pattern.base]?.neckAngle
   blend=footSoft(111.75,107,y)
  }
  if(angle==null||blend<=0)return null
  const c=cervicalProfile(angle,y,blend)
  c.adjust=upper&&rim==null&&y>99&&blend>.25
  return c
 }
 // A few folded islands in the last two scan rows would otherwise
 // cross the fitted ring. Solve only their cylindrical coordinates in
 // the unposed chart. Keep the sewn boundary and its topology fixed.
 function settleCollar(){
  const rows=[]
  for(let i=0;i<tri.length;i+=6){
   for(let j=0;j<3;j++){
    const c=groups[tri[i+3+j]/3]?.curve
    if(!c?.adjust)continue
    if(!c.adjacent){c.adjacent=new Set();rows.push(c)}
    for(let k=0;k<3;k++)if(k!==j){
     const n=groups[tri[i+3+k]/3]?.curve
     if(n)c.adjacent.add(n)
    }
   }
  }
  for(let pass=0;pass<18;pass++)for(const c of rows){
   if(c.adjacent.size<3)continue
   let delta=0,height=0
   for(const n of c.adjacent){
    const da=n.angle-c.angle
    delta+=da>Math.PI?da-2*Math.PI:da< -Math.PI?da+2*Math.PI:da
    height+=n.y-c.y
   }
   const weight=.8/c.adjacent.size
   c.angle+=weight*delta;c.y+=weight*height
  }
  for(const c of rows){
   Object.assign(c,cervicalProfile(c.angle,c.y,c.blend))
   delete c.adjacent
  }
 }
 function setup(){
  // The display buffer omits triangles under live strokes. The collar
  // is rigged to their parents, which change only on a topology edit.
  version=surface.version
  const F=surface.triangles,count=F.length
  const map=new Map(),faces=[],fitted=!dressFit(s.outfit).blouse
  offset.fill(-1)
  groups=[]
  for(let j=0;j<count;j++){
   const i=F[j],k=i*3,id=region[i]
   if(hair?.[i]>0||(id!==0&&id!==3)||i>=pattern.end||bind[k+1]<69||bind[k+1]>125||Math.abs(rest[k])>29||offset[i]>=0)continue
   const x=rest[k],w=Math.abs(x),y=bind[k+1],z=rest[k+2],graded=i>=pattern.base
   const curve=fitted||id===0?column(i,y,x,z,id===0,fitted):null
   const mask=curve?.blend===1?1:id===0?neckSkinWeight(w,rest[k+1],z):footSoft(29,15,w)*footSoft(125,113,y)*footSoft(-29,-21,z)
   const pad=footSoft(70,88,y)*footSoft(119,100,y)*footSoft(25,13,w)*
    (id===0?footSoft(-29,-18,z)*footSoft(17,9,z):footSoft(-24,-13,z))
   if(mask<.0001&&pad<.0001)continue
   const code=id+'/'+x+'/'+rest[k+1]+'/'+z
   let h=map.get(code)
   if(h==null){
    h=groups.length;map.set(code,h)
    // At the sternum the paired tendons diverge and fade into the
    // clavicles. At the back the trapezius broadens into both shoulders.
    const front=graded?footSoft(-2,15,z):footSoft(-12,4,z)
    const path=11.15-.303*(y-95)
    const belly=bell((w-path)/2.3)*bell((y-107.4)/11.6)
    const head=bell((w-path-3.9)/2.95)*bell((y-113.3)/7.16)
    const tendon=.66*belly+.37*head
    const hollow=.64*bell(x/3.46)*bell((y-118.5)/3.32)
    const trap=.86*bell((w-10-.55*(y-106))/6.66)*bell((y-111)/9.8)
    const relief=graded?1:footSoft(117,108,y)
    // Spread the top of the nape into the shoulder over a longer
    // section on both the fitted and the original scanned collar.
    const nape=!fitted&&id===0?(1-(curve?.blend||0))*1.16*footSoft(88,99,y)*footSoft(111,101,y):0
    const dz=mask*relief*(front*(tendon-hollow)-(1-front)*trap-nape)
    const dx=mask*Math.sign(x)*relief*(.29*belly+.24*trap)
    // On the scan the inner lip of the collar shares a few vertices
    // with the base of the neck. Keep its inward normals off the skin.
    const height=rest[k+1]
    const lip=!fitted&&w>8&&w<18?footSoft(8,13,w)*footSoft(18,15.8,w)*
     footSoft(100,104,height)*footSoft(114,108,height)*footSoft(-6,0,z)*footSoft(14,5,z):0
    const theta=Math.atan2(x,z+(graded?-4:5.5))
    const s=Math.sin(theta),c=Math.cos(theta),v=y
    groups.push({all:[],dx,dz,lip,pad,s,c,v,shade:mask*(graded?.93:.77),tension:mask*front*belly,
     curve,x,upper:id===0&&y<neckLine})
   }
   // A material island can list its UV duplicate before the
   // representative used in the seam. Use the same fixed rim angle.
   if(fitted&&pattern.neckPhase.has(i))groups[h].curve=curve
   groups[h].all.push(k);offset[i]=h*3
  }
  // The exported scan keeps unused twins for UV islands. A fitted
  // neckline may reference only their representative this frame.
  for(let i=0;i<pattern.base;i++){
   const k=3*i
   if(hair?.[i]>0||region[i]!==0||bind[k+1]<69||bind[k+1]>111||offset[i]>=0)continue
   const h=map.get('0/'+rest[k]+'/'+rest[k+1]+'/'+rest[k+2])
   if(h!=null)groups[h].all.push(k)
  }
  for(let j=0;j<count;j+=3){
   const a=F[j],b=F[j+1],c=F[j+2],u=offset[a]??-1,v=offset[b]??-1,w=offset[c]??-1
   if(u<0&&v<0&&w<0)continue
   // The clipper writes new rim samples after posing. Their old
   // positions must never enter a neighbour stencil on either side.
   if(neckJoint.mark&&(a>=pattern.end||b>=pattern.end||c>=pattern.end))continue
   faces.push(3*a,3*b,3*c,u,v,w)
  }
  tri=Int32Array.from(faces);sum=new Float32Array(groups.length*3)
  if(fitted&&!neckJoint.mark)settleCollar()
  for(const r of groups)if(r.curve){
   const c=r.curve
   r.s=Math.sin(c.angle);r.c=Math.cos(c.angle);r.v=c.y
   r.pad=lerp(r.pad,footSoft(80,91,c.y)*footSoft(118,104,c.y),c.blend)
  }
 }
 // A distal split cannot affect the collar stencil. After a neck split
 // retain the welded groups at their last fitted shape and exclude just
 // those faces replaced by the two new rims. This avoids a jump in
 // shape when the two transforms become independent.
 pose.partition=()=>{
  if(!groups||version!==surface.version-1)return
  version=surface.version
  if(!neckJoint.mark)return
  let to=0
  for(let i=0;i<tri.length;i+=6){
   const a=tri[i],b=tri[i+1],c=tri[i+2]
   if(region[a/3]===0&&region[b/3]===0&&region[c/3]===0&&
      Math.max(rest[a+2],rest[b+2],rest[c+2])>=-26&&
      Math.min(bind[a+1],bind[b+1],bind[c+1])<neckLine&&
      Math.max(bind[a+1],bind[b+1],bind[c+1])>=neckLine)continue
   if(to!==i)for(let k=0;k<6;k++)tri[to+k]=tri[i+k]
   to+=6
  }
  tri=tri.subarray(0,to)
 }
 return pose
 function pose(M,tc,ts){
  const split=!!neckJoint.mark
  if(version!==surface.version)setup()
  const d=trunk.upper,turn=split?0:faceState.orientation-Math.atan2(ts,tc)
  for(let i=0;i<groups.length;i++){
   const r=groups[i],side=Math.sign(r.x)
   let dx=tc*r.dx,dy=ts*r.dx,dz=r.dz+r.tension*(.33*Math.abs(turn)-side*.52*turn)
   if(split&&r.upper){
    dx=M[0]*r.dx+M[8]*r.dz;dy=M[1]*r.dx+M[9]*r.dz;dz=M[2]*r.dx+M[10]*r.dz
   }
   const c=r.curve
   if(!c){
    for(const k of r.all){P[k]+=dx;P[k+1]+=dy;P[k+2]+=dz}
    continue
   }
   const {x,y,z,tx,tz,sx,sz}=c,u=y-(split?60:60.3),h=z-19
   const q=split?+r.upper:c.q,dq=split?0:c.dq
   const X=314+d.x+tc*x-ts*(y-230),Y=230+d.y+ts*x+tc*(y-230),Z=z+d.z
   const hx=M[12]+M[0]*x+M[4]*u+M[8]*h-X,hy=M[13]+M[1]*x+M[5]*u+M[9]*h-Y,hz=M[14]+M[2]*x+M[6]*u+M[10]*h-Z
   const a=lerp(tc*tx,M[0]*tx+M[8]*tz,q),b=lerp(ts*tx,M[1]*tx+M[9]*tz,q)
   const w=lerp(tz,M[2]*tx+M[10]*tz,q)
   const ax=lerp(tc*sx-ts,M[0]*sx+M[4]+M[8]*sz,q)+dq*hx
   const ay=lerp(ts*sx+tc,M[1]*sx+M[5]+M[9]*sz,q)+dq*hy
   const az=lerp(sz,M[2]*sx+M[6]+M[10]*sz,q)+dq*hz
   const nx=b*az-w*ay,ny=w*ax-a*az,nz=a*ay-b*ax
   const inv=1/Math.max(.001,Math.sqrt(nx*nx+ny*ny+nz*nz))
   c.nx=nx*inv;c.ny=ny*inv;c.nz=nz*inv
   const breath=(1-q)*faceState.breath*.91*(split?footSoft(neckLine,109,y):1)
   for(const k of r.all){
    P[k]=lerp(P[k],X+q*hx,c.blend)+dx
    P[k+1]=lerp(P[k+1],Y+q*hy,c.blend)+dy
    P[k+2]=lerp(P[k+2],Z+q*hz+breath,c.blend)+dz
   }
  }
  // Build a rolling cross-section between the base of the skull and
  // the centre of C7. The neck can slide over this line while bending.
  // Only lost radial thickness is restored, never the height of a ring.
  const bx=spine.neck.x+d.x,by=spine.neck.y+d.y,bz=c7Z+d.z
  const ax=bx-(M[12]+atlasY*M[4]+atlasZ*M[8]),ay=by-(M[13]+atlasY*M[5]+atlasZ*M[9]),az=bz-(M[14]+atlasY*M[6]+atlasZ*M[10])
  const flat=Math.max(1,Math.hypot(ax,ay)),span=Math.hypot(flat,az)
  const rx=ay/flat,ry=-ax/flat,nx=ry*az/span,ny=-rx*az/span,nz=flat/span
  const bend=M[4]*nx+M[5]*ny+M[6]*nz
  const flex=split?0:footSoft(.24,.77,bend)
  if(flex>0)for(const r of groups){
   if(!r.pad)continue
   const j=r.all[0]
   const X=P[j]-bx,Y=P[j+1]-by,Z=P[j+2]-bz
   const z=X*nx+Y*ny+Z*nz
   const along=(X*ax+Y*ay+Z*az)/span
   const rear=footSoft(.5,-.68,r.c)
   const a=flex*r.pad*rear
   const h=r.v-111,arc=footSoft(77,94,r.v)*footSoft(112,96,r.v)
   const shift=lerp(h*.92*span/cervicalLength,h-.32,footSoft(97,113,r.v))-along
   const t=(r.c*(13.15-2.56*arc)-z)*a
   const lateral=(r.s*12.08-X*rx-Y*ry)*a
   const dx=rx*lateral+t*nx+a*shift*ax/span,dy=ry*lateral+t*ny+a*shift*ay/span,dz=t*nz+a*shift*az/span
   for(const k of r.all){P[k]+=dx;P[k+1]+=dy;P[k+2]+=dz}
  }
  sum.fill(0)
  for(let i=0;i<tri.length;i+=6){
   const a=tri[i],b=tri[i+1],c=tri[i+2]
   const x=P[b]-P[a],y=P[b+1]-P[a+1],z=P[b+2]-P[a+2]
   const u=P[c]-P[a],v=P[c+1]-P[a+1],w=P[c+2]-P[a+2]
   const A=y*w-z*v,B=z*u-x*w,C=x*v-y*u
   // Weight by the square root of area. Long zipper triangles should
   // not overwhelm the dense rows immediately under them.
   const f=1/Math.sqrt(Math.sqrt(A*A+B*B+C*C+.000001))
   for(let j=i+3;j<i+6;j++){
    const h=tri[j]
    if(h>=0){sum[h]+=A*f;sum[h+1]+=B*f;sum[h+2]+=C*f}
   }
  }
  for(let i=0;i<groups.length;i++){
   const j=3*i,r=groups[i],x=sum[j],y=sum[j+1],z=sum[j+2],l=Math.sqrt(x*x+y*y+z*z)
   if(l<1e-6)continue
   const first=r.all[0],f=(N[first]*x+N[first+1]*y+N[first+2]*z<0?-1:1)/l
   const shine=Math.max(r.shade,r.pad*flex)
   let A=lerp(N[first],x*f,shine),B=lerp(N[first+1],y*f,shine),C=lerp(N[first+2],z*f,shine)
   if(r.lip){
    const lateral=.034*r.x,t=r.lip*.89
    A=lerp(A,lateral*tc+.39*ts,t)
    B=lerp(B,lateral*ts-.39*tc,t)
    C=lerp(C,.794,t)
   }
   if(r.curve){
    const c=r.curve,w=c.blend*.92*(1-flex*r.pad)
    A=lerp(A,c.nx,w);B=lerp(B,c.ny,w);C=lerp(C,c.nz,w)
   }
   if(flex*r.pad>0){
    const weight=flex*r.pad*.75*footSoft(.91,-.04,r.c)
    A=lerp(A,r.s*rx+r.c*nx,weight);B=lerp(B,r.s*ry+r.c*ny,weight);C=lerp(C,r.c*nz,weight)
   }
   const inv=1/Math.max(.00001,Math.sqrt(A*A+B*B+C*C))
   for(const k of r.all){
    N[k]=A*inv;N[k+1]=B*inv;N[k+2]=C*inv
    if(k!==first){P[k]=P[first];P[k+1]=P[first+1];P[k+2]=P[first+2]}
   }
  }
 }
}
