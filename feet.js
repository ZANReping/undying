// Per-foot joints in the scan's ankle frame. The U axis points outwards
// on either side, V down the shin and W away from the bed. Segment ends
// carry the same frame in the renderer, the glTF rig and the solver.
const footBones=scanRefinement.feet
const soleC=.46,soleD=Math.sqrt(1-soleC*soleC)
const footSoft=(a,b,x)=>{const f=clamp((x-a)/(b-a),0,1);return f*f*(3-2*f)}
// The plantar disks and the individual digit pads are baked by
// tools/plantar.py before the foot is weighted or exported.
function makeFootRig(e){
 const rays=footBones[e.id]
 const arch=articulation.make(e)
 const foot=e.foot={arch,
  matrices:new Float64Array(15*12),points:rays.map(ray=>ray.map(([x,y,z,r])=>({x,y,z,r}))),
  loads:new Float32Array(12),gaps:new Float32Array(12).fill(Infinity),pose:0
 }
 e.digits??=rays.map(a=>a.slice(1).map(()=>({bend:0,v:0})))
 for(let j=0;j<5;j++){
  const row=e.digits[j]
  row.splay??=0;row.twistV??=0;row.load??=0
  // Volume of a tapered phalanx. Its relative inertia stays constant
  // as the foot turns. The distal pad acts on every preceding hinge.
  for(let k=0;k<row.length;k++){
   const a=rays[j][k],b=rays[j][k+1],u=a[3],v=b[3]
   row[k].mass=Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])*(u*u+u*v+v*v)
  }
  // The rest first moment, not the current compressed span, is the
  // reference spring load. A curled ray progressively loses leverage.
  let mass=0,mY=0,mZ=0
  for(let k=row.length-1;k>=0;k--){
   const a=rays[j][k],b=rays[j][k+1],q=row[k]
   mass+=q.mass
   mY+=q.mass*.5*(a[1]+b[1]);mZ+=q.mass*.5*(a[2]+b[2])
   q.first=Math.max(.01,Math.hypot(mY-mass*a[1],mZ-mass*a[2]))
  }
  placeRay(e,j)
 }
 return foot
}
let toeRevision=0
function placeRay(e,j){
 e.foot.revision=++toeRevision
 const {matrices:A,points}=e.foot,bones=footBones[e.id][j],chain=e.digits[j]
 const a=chain.splay,c=Math.cos(a),s=Math.sin(a)
 const U=soleC,V=soleD,q=1-c
 // First abduct in the sole plane, then flex about the moving transverse
 // axis. The translation maps each hinge back to the previous bone end.
 const xy=s*U,xz=s*V,yy=1-q*U*U,yz=-q*U*V,zz=1-q*V*V
 const tips=points[j],arch=e.arch
 if(arch.active){
  const [x,y,z]=bones[0],p=tips[0],M=arch.mat,k=j*12
  p.x=x+M[k]*x+M[k+1]*y+M[k+2]*z+M[k+3]
  p.y=y+M[k+4]*x+M[k+5]*y+M[k+6]*z+M[k+7]
  p.z=z+M[k+8]*x+M[k+9]*y+M[k+10]*z+M[k+11]
 }
 let bend=0
 for(let i=0;i<chain.length;i++){
  const k=(j*3+i)*12,p=bones[i],tip=tips[i],t=tips[i+1]
  bend+=chain[i].bend
  const C=Math.cos(bend),S=Math.sin(bend)
  A[k]=c-1;A[k+1]=xy*C-xz*S;A[k+2]=xy*S+xz*C
  A[k+4]=-xy;A[k+5]=yy*C-yz*S-1;A[k+6]=yy*S+yz*C
  A[k+8]=-xz;A[k+9]=yz*C-zz*S;A[k+10]=yz*S+zz*C-1
  if(arch.active){
   // The new toe axis is transported with its own metatarsal head.
   for(let l=0;l<12;l++)arch.temp[l]=A[k+l]
   articulation.compose(A,k,arch.mat,j*12,arch.temp,0)
  }
  const x=p[0],y=p[1],z=p[2]
  A[k+3]=tip.x-x-(A[k]*x+A[k+1]*y+A[k+2]*z)
  A[k+7]=tip.y-y-(A[k+4]*x+A[k+5]*y+A[k+6]*z)
  A[k+11]=tip.z-z-(A[k+8]*x+A[k+9]*y+A[k+10]*z)
  const next=bones[i+1],u=next[0],v=next[1],w=next[2]
  t.x=u+A[k]*u+A[k+1]*v+A[k+2]*w+A[k+3]
  t.y=v+A[k+4]*u+A[k+5]*v+A[k+6]*w+A[k+7]
  t.z=w+A[k+8]*u+A[k+9]*v+A[k+10]*w+A[k+11]
 }
}
// Ankle-space capsules fitted to the new plantar surface. Each foot
// retains its own hindfoot alignment. Rows give two endpoints and a
// radius, in local U, V, W coordinates.
// Along each metatarsal, a long dorsal capsule follows the instep.
// Three shorter transverse capsules fit the oblique plantar arc under
// those shafts. A narrow support can reach between two longitudinal
// capsules without reaching the ankle or the end of a toe.
const footShapes={
 5:[
  [-0.09,0.11,0.28,1.14,14.92,1.71,7.85],
  [-0.75,18.97,-2.45,-1.58,25.5,-5.62,8.45],
  [-1.95,12.0,4.57,-2.83,30.21,10.99,8.77],
  [0.45,26.21,-0.87,1.08,36.09,11.52,8.04],
  [-4.03,33.22,13.8,-6.57,49.98,21.55,6.86],
  [-2.69,35.31,11.56,-0.09,48.0,19.52,6.71],
  [5.31,37.96,9.03,7.66,49.97,19.18,5.16],
  [-8.094,52.621,18.931,-7.385,51.501,17.960,3.440],
  [-3.935,50.671,18.478,2.238,49.812,17.850,4.101],
  [4.650,48.991,15.778,7.710,48.222,14.244,3.664]
 ],
 6:[
  [-0.16,0.27,-0.83,1.39,14.88,0.33,7.89],
  [0.05,17.96,-5.06,-0.22,25.58,-7.91,8.39],
  [-2.14,11.38,3.63,-2.06,30.19,9.54,8.68],
  [2.26,25.27,-1.24,1.45,36.36,10.75,7.92],
  [-3.52,33.62,12.39,-5.6,49.87,19.74,6.74],
  [-2.2,35.63,10.09,0.74,48.58,18.47,6.59],
  [6.6,37.91,7.95,8.76,49.25,17.0,5.23],
  [-7.020,52.394,17.004,-6.111,50.788,15.758,3.408],
  [-2.889,50.242,16.871,3.370,49.229,15.987,4.408],
  [5.460,48.515,14.219,8.780,47.605,12.509,4.023]
 ]
}
// The terminal pad is rounded below the nail-bearing shaft. Offsets
// are expressed along the last phalanx and towards the sole.
const toePads=[
 [ .00,.00,.75,.86,-.05],
 [ .01,.33,.51,.58, .90],
 [ .01,.31,.53,.33,-.07],
 [-.10,.34,.47,.45,1.01],
 [-.20,.29,.55,.50, .95]
]
function setFootVolumes(e){
 const sign=side(e.id),base=518-e.a.by,range=e.b.by-e.a.by
 const {points,contacts}=e.foot
 for(let j=0;j<5;j++){
  const row=points[j],h=contacts[j]
  for(let i=0;i<row.length;i++){
   const a=row[i],b=i?row[i-1]:a
   // A joint's last endpoint denotes the tip, not a sphere centre.
   const t=i===row.length-1?1/Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z):0
   const pad=toePads[j],move=t*(a.r+pad[3]),down=t*pad[4]
   const p=h[i],along=base+lerp(a.y,b.y,move)+(a.z-b.z)*down
   p.u=sign*lerp(a.x,b.x,move);p.v=lerp(a.z,b.z,move)-(a.y-b.y)*down
   p.k=clamp(along/range,0,1)
   p.extra=along-range*p.k
  }
 }
}
// The heel, arch and ball attach to the foot frame. Each pad of the
// distal row follows a particular ray, including the short little toe.
function fitFootVolumes(e,along,link){
 const labels=['ankle','heel','instep','arch','ball','ball','ball','ball','ball','ball']
 const foot=makeFootRig(e)
 foot.ball=[]
 footShapes[e.id].forEach(([x,y,z,u,v,w,r],i)=>{
  const span=link(along(518+y,x,z),along(518+v,u,w),r,labels[i])
  if(i>=2)articulation.mount(foot.arch,span)
  if(i>=4)foot.ball.push(span)
 })
 foot.contacts=foot.points.map((row,j)=>{
  const path=row.map(()=>along(563))
  for(let i=1;i<row.length;i++){
   const r=row[i].r+toePads[j][i===row.length-1?2:i-1]
   path[i].radius=r
   const volume=link(path[i-1],path[i],r,'toe')
   articulation.sense(volume,foot.arch,j,i)
   volume.toe=j;volume.phalanx=i-1
  }
  return path
 })
 setFootVolumes(e)
}
// Approximate the centroid of the heel, midfoot and metatarsals with
// the same short capsules used for collision. The three transverse
// probes are duplicate coverage of the ball, not additional mass.
const footBalance=[5,6].map(id=>{
 let y=0,z=0
 for(let i=0;i<7;i++){
  const [x,a,b,u,c,d,r]=footShapes[id][i]
  const mass=r*r*(Math.hypot(x-u,c-a,d-b)+.68*r)
  y+=mass*(a+c);z+=mass*(b+d)
 }
 return Math.atan2(z,y)
})
function ankleBearing(f){
 const p=f.loads
 return Math.max(p[0],p[1],p[2],p[3],p[4],p[5],p[6],.74*Math.max(p[7],p[8],p[9],p[10],p[11]))
}
// Equilibrium for an unloaded ankle. Gravity pulls on the forefoot
// relative to the shin. As soon as the heel or ball bears weight, the
// lever gets shorter. predict() integrates the damped return velocity.
function ankleDrop(c,joint){
 const e=c.edges.at(-1),parent=c.edges.at(-2),foot=e.foot
 if(!foot)return 15
 const shin=parent?Math.atan2(nodeHeight(c.id,joint)-nodeHeight(c.id,parent.a),dist(parent.a,joint)):0
 const loads=foot.loads,heel=Math.max(loads[0],loads[1])
 const ball=Math.max(loads[4],loads[5],loads[6])
 const roll=Math.cos((e.roll||0)+(e.mount||0))
 const lever=footBalance[c.id-5]
 const gravity=Math.cos(shin)*Math.cos(lever)-Math.sin(shin)*Math.sin(lever)*roll
 // The toes and instep already rise away from the heel in the scan.
 // Gravity acts on that lever; its torque falls as the foot hangs down.
 const relative=clamp(-.12*shin-.314*gravity-.014,-.474,.165)
 const pitch=clamp(shin+relative,-.58,.65)
 const free=footSoft(1.4,23,joint.lift||0)
 const weight=1-.66*ball-.26*heel
 const rise=bindHeight(c.id,e.b)-bindHeight(c.id,e.a)
 return lerp(12.3,(rise-e.len*Math.sin(pitch))*weight,free)
}

// Transport the local transverse axis from the pelvis to the shin.
// World pitch/yaw become singular for a vertical leg. The inherited
// knee plane continues smoothly through either pole and deep flexion.
let ankleFrame
function mountedAnkle(c,e,shin,finish,resting=false){
 const {a,b,id}=e,thigh=c.edges[0],d=limbBase(id)
 if(!ankleFrame)ankleFrame={
  r:new THREE.Vector3(),u:new THREE.Vector3(),front:new THREE.Vector3(),
  t:new THREE.Vector3(),v:new THREE.Vector3(),w:new THREE.Vector3(),q:new THREE.Quaternion()
 }
 const {r,u,front,t,v,w,q}=ankleFrame
 const h=nodeHeight(id,a),k=nodeHeight(id,shin.a)
 t.set(shin.a.x-thigh.a.x,shin.a.y-thigh.a.y,k-nodeHeight(id,thigh.a)).normalize()
 v.set(a.x-shin.a.x,a.y-shin.a.y,h-k).normalize()
 const dz=nodeHeight(id,b)-h
 w.set(b.x-a.x,b.y-a.y,dz).normalize()
 if(t.lengthSq()<.5||w.lengthSq()<.5||v.lengthSq()<.5)return
 const cs=Math.cos(thigh.rest),sn=Math.sin(thigh.rest)
 bodyVector(r,d,-sn,cs,0,false,278)
 bodyVector(u,d,cs,sn,0,false,278)
 u.applyQuaternion(q.setFromUnitVectors(r,t))
 if(c.axial)u.applyAxisAngle(t,-c.axial)
 u.applyQuaternion(q.setFromUnitVectors(t,v))
 front.crossVectors(u,v)
 const pitch=Math.atan2(w.dot(front),w.dot(v)),yaw=Math.asin(clamp(w.dot(u),-1,1))
 // The guide ray in this scan is oblique to the sole. A fully loaded
 // foot is almost at right angles to the shin at its neutral pitch.
 const scale=clamp((s.mobility??100)*.01,.83,1.13)
 const ratio=(pitch/(pitch<0?.59:1.045))**2+(yaw/.47)**2
 if(!resting&&ratio<=scale*scale)return
 const f=resting?1:scale/Math.sqrt(ratio)
 // Return torque around the actual shin, not a yaw in the room.
 // On landing let the metatarsal pads rotate the ankle toward the heel.
 let bend=pitch*f,side=yaw*f
 if(resting){
  // Moment of the offset foot about the transported malleolar axis.
  // Gravity can reverse at a roll. A planted foot moves by pressure
  // and friction, with only a small residual passive ligament torque.
  const center=footBalance[id-5],roll=e.roll||0
  const phase=pitch+Math.atan(Math.tan(center)*Math.cos(roll))
  const lift=v.z*Math.sin(phase)-front.z*Math.cos(phase)
  const along=v.z*Math.cos(pitch)+front.z*Math.sin(pitch)
  const lateral=along*Math.sin(yaw)-u.z*Math.cos(yaw)
  const support=ankleBearing(e.foot),air=1-.94*support
  const rate=clamp(wrap(pitch-(e.anklePitch??pitch)),-.21,.21)
  const swivel=clamp(yaw-(e.ankleYaw??yaw),-.16,.16)
  e.anklePitch=pitch;e.ankleYaw=yaw
  bend-=clamp((pitch+.036-.276*lift)*.089*air+rate*(.184+.184*support),-.069,.069)
  side-=clamp((yaw-.126*lateral)*.096*air+swivel*(.155+.13248*support),-.053,.053)
 }
 const length=resting?Math.hypot(b.x-a.x,b.y-a.y,dz):e.len,reach=length*Math.cos(side)
 w.copy(v).multiplyScalar(reach*Math.cos(bend)).addScaledVector(front,reach*Math.sin(bend)).addScaledVector(u,length*Math.sin(side))
 const min=(b.lower??0)-b.lift+dz
 if(finish&&w.z<min){
  const z=clamp(min,-e.len,e.len)
  const l=Math.sqrt(Math.max(0,e.len*e.len-z*z))/Math.max(.00001,Math.hypot(w.x,w.y))
  w.set(w.x*l,w.y*l,z)
 }
 const dx=a.x+w.x-b.x,dy=a.y+w.y-b.y,dh=w.z-dz
 const share=finish?0:.1+.51*(grab?.edge===e?grab.k:0)
 a.x-=dx*share;a.y-=dy*share
 b.x+=dx*(1-share);b.y+=dy*(1-share)
 const up=finish?0:Math.max((a.lower??0)-a.lift,-dh*share,(b.lower??0)-b.lift-dh)
 a.lift+=up;b.lift+=dh+up
}
// Project the end of the ankle into one elliptical cone about the shin.
// Independent pitch/yaw clamps would still allow an implausible combined
// fold under an oblique pull. A toe grip shares correction with the ankle.
function limitAnkle(c,finish=false){
 const e=c.edges.at(-1),shin=c.edges.at(-2)
 if(!shin||!e.foot||e.a.by!==518)return
 if(!c.free&&c.edges.length===3&&(c.guide||localMount(limbBase(c.id))))return mountedAnkle(c,e,shin,finish)
 const a=e.a,b=e.b,id=c.id,Z=nodeHeight(id,a)
 const sh=Z-nodeHeight(id,shin.a),dz=nodeHeight(id,b)-Z
 const axis=Math.atan2(sh,dist(shin.a,a)),turn=downAngle(shin.a,a)
 const yaw=wrap(downAngle(a,b)-turn-(e.rest-shin.rest)),pitch=Math.atan2(dz,dist(a,b))-axis
 const scale=clamp((s.mobility??100)*.01,.83,1.13)
 // In suspension the midfoot is free. On landing let the loaded
 // columns take up the last part of the arc rather than folding both
 // the ankle and forefoot against the same support.
 const loads=e.foot.loads
 const freedom=1-Math.max(loads[0],loads[1],loads[4],loads[5],loads[6])
 const plantar=.505+.079*freedom,dorsal=.343+.063*freedom
 const tilt=(pitch<0?plantar:dorsal)*scale,side=.385*scale
 const m=(pitch/tilt)**2+(yaw/side)**2
 if(m<=1)return
 const k=1/Math.sqrt(m)
 let delta=yaw*k,up=clamp(axis+pitch*k,-1.462,1.462)
 if(finish){
  const floor=bindHeight(id,b)+(b.z||0)+(b.lower??0)
  if(Z+e.len*Math.sin(up)<floor){
   up=Math.asin(clamp((floor-Z)/e.len,-1,1))
   const ry=(up-axis)/((up>axis?dorsal:plantar)*scale)
   const range=side*Math.sqrt(Math.max(0,1-ry*ry))
   delta=clamp(delta,-range,range)
  }
 }
 const angle=turn+e.rest-shin.rest+delta
 const span=e.len*Math.cos(up)
 const dx=a.x-Math.sin(angle)*span-b.x,dy=a.y+Math.cos(angle)*span-b.y
 const dh=e.len*Math.sin(up)-dz
 const pull=grab?.edge===e?grab.k:0
 if(c.free&&!finish){
  // A short segment left above the ankle has very little leverage.
  // Project the relative angle into all three masses. Pushing on the
  // foot alone magnifies small heel corrections into large rebounds.
  const k=e.len/shin.len,root=shin.a,d=1+k
  const f=.92/(1+d*d+k*k)
  const move=(n,w)=>{
   n.x+=dx*w;n.y+=dy*w
   n.lift=Math.max(n.lower??0,n.lift+dh*w)
  }
  move(root,k*f);move(a,-d*f);move(b,f)
  return
 }
 const share=finish?0:.13+.54*pull
 a.x-=dx*share;a.y-=dy*share
 b.x+=dx*(1-share);b.y+=dy*(1-share)
 const minA=a.lower??0,minB=b.lower??0
 if(!finish){
  // If the tip would go through the sheet, take the correction up
  // the shin instead of pushing the forefoot through a support.
  const adjust=Math.max(minA-a.lift,-dh*share)
  const lift=Math.max(adjust,minB-b.lift-dh)
  a.lift+=lift;b.lift=Math.max(minB,b.lift+dh+lift)
 }else b.lift+=dh
}
// The poses in the inspector drive the normal, damped joint targets.
// Keep nail-bearing distal links comparatively stiff during flexion.
const toePoseTargets=[
 null,
 [[-.212,-.046],[-.204,-.061,-.022]],
 [[.143,.341],[.162,.394,.177]],
 [[-.066,.034],[-.082,.054,.034]]
]
// A suspended foot can pass through either vertical pole. Carry the
// transverse direction by the shortest rotation of the axis. The
// azimuth of its bed projection is not the user's twist command.
function transportFoot(e,yaw,pitch){
 if(e.frameYaw!=null){
  const angle=carryRoll(e.frameYaw,e.framePitch,yaw,pitch)
  e.transport=wrap((e.transport||0)+angle)
  if(e.roll!=null)e.roll=wrap(e.roll+angle)
 }
 e.frameYaw=yaw;e.framePitch=pitch
}
function stepToes(c,e){
 const foot=e.foot,d=side(e.id)
 const h=nodeHeight(c.id,e.a),z=nodeHeight(c.id,e.b)
 const pitch=Math.atan2(z-h,dist(e.a,e.b))
 const air=footSoft(0,32,h+17.9+Math.max(0,overEdge(e.a.x,e.a.y)))
 // A loose ankle has no shin to untwist it on landing. Attenuating
 // accumulated turns by bed clearance would unwind each full revolution.
 if(c.free)transportFoot(e,downAngle(e.a,e.b),pitch)
 // Transfer the heel reaction back to the ankle, but never impose an
 // anatomical roll on an isolated foot without a lower leg.
 const subtalar=c.edges.length>1?(e.arch.heel||0)*d:0
 const target=(c.roll||0)*(c.free?1:.69+.31*air)-d*.085+subtalar+(e.peelRoll||0)+(e.transport||0)
 e.roll??=target
 const error=c.free?wrap(target-e.roll):target-e.roll
 e.rollV=clamp(((e.rollV||0)+error*.185)*.72,-.105,.105)
 e.roll+=e.rollV
 const cr=Math.cos(e.roll+(e.mount||0))
 const w=Math.sin(pitch),up=Math.cos(pitch)*cr
 const acc=clamp((e.a.liftV||0)-(e.lastLift||0),-3,3)
 e.lastLift=e.a.liftV||0
 const heel=Math.max(foot.loads[0],foot.loads[1])
 const free=clamp(air+.45*footSoft(.06,-.31,pitch),0,1)*(1-.72*heel)
 // Effective gravity in the moving ankle frame. Include tangential
 // acceleration, without treating landing impulses as a permanent load.
 const angular=pitch-(foot.pitch??pitch),swing=angular-(foot.speed||0)
 foot.pitch=pitch;foot.speed=angular
 const inertia=clamp(acc*.23+swing*6.2,-.92,.94)
 const lateralPull=-Math.sin(e.roll+(e.mount||0))*Math.cos(pitch)*d
 // The heel resists ankle rotation, but it cannot hold a toe up.
 // Each ray bears its own distributed weight even on a planted foot.
 // The ball still tensions the plantar aponeurosis across its own ray.
 const unsupported=c.free?1:free
 const shoe=s.footwear?.[c.id-5]?.shoe
 // A closed toe box limits the available flexion. Keep the articulations
 // live inside it, then release them smoothly under the usual springs.
 const open=shoe==='sandals'||shoe==='slippers'&&s.footwear?.[c.id-5]?.shoeTone!==1
 const box=!shoe||shoe==='none'?1:open?.56:shoe==='sneakers'?.28:.18
 const clearance=lerp(box,1,e.peelFree||0)
 articulation.foot(c,e,Math.cos(pitch),w,cr,Math.sin(e.roll+(e.mount||0)),unsupported,clearance,inertia)
 for(let j=0;j<5;j++){
  const row=e.digits[j],rays=foot.contacts[j]
  const last=rays.at(-1),rad=last.radius
  const gap=last.z-digitSupport(c,last.x,last.y,last.z,rad)
  const ball=foot.loads[j<1?4:j<3?5:6]
  const padGap=Math.min(gap,foot.gaps[7+j])
  const load=Math.max(footSoft(1.27,-.24,padGap),foot.loads[7+j])
  const release=unsupported*(1-.39*ball)
  row.load+=.42*(load-row.load)
  const muscle=c.free?0:clamp(e.fingers[j]-.09,0,1)
  const relax=free*(.018+.007*j)
  const reflex=c.free||grab?.c===c?0:legReflex.level
  // A contact is local to this ray, even if the foot is no longer
  // driven by the shin. A planted toe still has support priority.
  const pad=(e.toolGrip?.pads[j]||0)*(1-.74*load)
  const curl=relax+.61*muscle+reflex*(j===0?.38:.217+.003*j)+pad*(j===0?.69:.51)
  // Sum the moments of the phalanges distal to each joint, using
  // their posed centroids. Torque reverses as the foot turns over.
  const p=foot.points[j]
  let mass=0,my=0,mz=0
  for(let i=row.length-1;i>=0;i--){
   const q=row[i],a=p[i],b=p[i+1]
   mass+=q.mass
   my+=.5*q.mass*(a.y+b.y);mz+=.5*q.mass*(a.z+b.z)
   const dy=my-a.y*mass,dz=mz-a.z*mass
   q.moment=clamp((up*dy-w*dz)/q.first,-1,1)
  }
  // The hallux has an MTP and one IP joint. The lesser toes have
  // coupled PIP/DIP motion. Place the pad before stretching the shaft.
  for(let i=0;i<row.length;i++){
   const q=row[i],big=!j
   const neutral=big?(i===0?.008:.074):(i===0?.019:i===1?.096:.042)*(.8+j*.075)
   const ext=big?(i===0?.24:.31):(i===0?.268:i===1?.54:.263)
   const posed=toePoseTargets[foot.pose]
   // Gravity can have either sign after a roll. Resolve the restoring
   // moment at that pad, instead of always extending towards the nail.
   const compliance=i===0?(big?.115:.118)+.295*release:
     i===1?(big?.052:.066)+(big?.092:.154)*release:.029+.065*release
   const force=q.moment*compliance*(1-.23*ball)
   const settle=row.load*q.moment*(i===0?.121:.052)
   const drag=(e.peelLoad||0)*(i===0?-.081:.066)*(1-.65*row.load)
   let desired=posed?posed[big?0:1][i]*(big?1:.94+.038*j):neutral+curl*ext+force+drag
   // At the end of MTP flexion the plantar plate stiffens. Transfer
   // additional closing moment to the next hinge instead of inverting
   // the web between adjacent metatarsals.
   if(!posed&&i===0){
    const target=desired
    if(target>.246){
     const range=big&&c.free?.135:.096
     desired=.246+range*Math.tanh((target-.246)/range)
    }
    q.excess=target-desired
   }else if(!posed&&i===1)desired+=.46*(row[0].excess||0)
   const pull=e.pincer?.op.f===j?e.pincer:e.bonded?.[j]
   const goal=pull?pull.angles[i]*(1-(pull.angles[i]>0?.6:.15)*row.load)-.5*settle:
     lerp(neutral,desired*(1-.79*row.load)-settle,posed?1:clearance)
   const reaction=e.arch.ray[j].bend[i]*(i===0?.34:i===1?.38:.24)*(pull?.51:clearance)
   const stiffness=pull?.311:(big?.191:.167)-.019*i-.005*j
   const coupling=i===2?.071*(.54*row[1].bend-q.bend):0
   // Account for the acceleration of the ankle. A landing shock is
   // brief and higher-frequency than the natural flexion of the pad.
   const impulse=posed||pull?0:(i===0?.042:.024)*clearance*inertia*q.moment*(1-.88*row.load)
   const damping=pull?.641:lerp(.712+.012*i,.485,row.load)
   q.v=clamp((q.v+(goal+reaction-q.bend)*stiffness+impulse+coupling)*damping,-.069,.069)
   const limit=i===0?pull?(big?.647:.556):big&&c.free?.386:.358:pull?(i===1?.814:.49):big?.53:i===1?.76:.49
   q.bend=clamp(q.bend+q.v,i===0?(pull?-.702:-.36):-.122,limit)
   if(q.bend>=limit&&q.v>0)q.v=0
  }
  const tether=e.pincer?.op.f===j?e.pincer:e.bonded?.[j]
  const spread=tether?tether.fan:foot.pose===3?[-.145,-.051,.021,.094,.152][j]:
   (.002+.031*row.load+.013*free)*(j-2)*.49+.019*lateralPull*free*(1-row.load)
  row.twistV=((row.twistV||0)+((spread+.106*e.arch.ray[j].side)*(foot.pose||e.pincer||tether?1:clearance)-row.splay)*.126)*.68
  const fan=tether?.215:.178
  row.splay=clamp(row.splay+row.twistV,-fan,fan)
 }
 // Limit relative abduction, not the absolute angle of a whole ray.
 // Preserve the fitted clearance when adjacent pads carry unequal load.
 for(let pass=0;pass<2;pass++)for(let j=1;j<5;j++){
  const a=e.digits[j-1],b=e.digits[j]
  // A lifted pad has a little more side room. When pinching a
  // single toe, never solve this by displacing its neighbour.
  const clearance=e.pincer?.op.f===j||e.pincer?.op.f===j-1?
   .023+.029*footSoft(.18,.46,Math.abs(a[0].bend-b[0].bend)):.002
  const delta=a.splay-b.splay-clearance
  if(delta<=0)continue
  if(e.pincer){
   if(e.pincer.op.f===j-1){a.splay-=delta;a.twistV=Math.min(a.twistV,0);continue}
   if(e.pincer.op.f===j){b.splay+=delta;b.twistV=Math.max(b.twistV,0);continue}
  }
  const t=.5*delta,velocity=Math.max(0,a.twistV-b.twistV)*.5
  a.splay-=t;b.splay+=t;a.twistV-=velocity;b.twistV+=velocity
 }
 for(let j=0;j<5;j++)placeRay(e,j)
 simulation.skin?.toeContact?.(e)
 setFootVolumes(e)
}

// Downsample the material surface by retaining the extreme points of
// each region viewed from different directions. Keep both heel pads,
// both edges of the arch, three metatarsal pads and each toe separate.
// Even a twisted ankle or a curled tip then has support on its side.
function soleProbes(used,region,bind,local,feet){
 const dirs=[]
 for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
  dirs.push([i,j,-2])
  if(!i||!j)dirs.push([i,j,2])
  if(Math.abs(i)===2||Math.abs(j)===2)dirs.push([i,j,0])
 }
 // Around forefoot strike the loaded tangent lies between the axial
 // and diagonal views. Include both flanks and the inverted instep.
 const padViews=dirs.concat([[-1,-4,3],[0,-4,3],[1,-4,3],[-2,-5,3],[2,-5,3],
  [-1,3,-4],[1,3,-4],[0,4,-3],[-1,4,-3],[1,4,-3]])
 const hull=Array.from({length:24},(_,i)=>{
  const ball=i%12>=4&&i%12<=6
  return (ball?padViews:dirs).map(()=>({dist:Infinity}))
 })
 for(let i=0;i<used.length;i++){
  const id=region[i],k=i*3,h=bind[k+1]
  if(!used[i]||id<5||h<518)continue
  const toe=i>=feet.start&&i<feet.end,m=(i-feet.start)*3
  const u=side(id)*local[k],v=toe?feet.points[m+1]:h-518,w=local[k+2]
  const s=(v-43)*soleC+(w-19)*soleD+.34*u+1.38*(id-5)
  const cell=s< -26?(u<0?0:1):s< -9?(u<0?2:3):
   toe&&s>6.75?7+Math.round(feet.field[m*2]):u< -4?4:u<4?5:6
  const bucket=hull[(id-5)*12+cell]
  for(let j=0;j<bucket.length;j++){
   const d=padViews[j],b=bucket[j],dist=d[0]*u+d[1]*v+d[2]*w
   if(dist<b.dist){b.dist=dist;b.index=i;b.h=h;b.cell=cell}
  }
 }
 const result={5:[],6:[]},seen=new Set()
 for(let i=0;i<hull.length;i++)for(const p of hull[i]){
  if(!Number.isFinite(p.dist)||seen.has(p.index))continue
  seen.add(p.index)
  result[i<12?5:6].push(p)
 }
 return result
}
// The distal guide lies on the extension of the shin, behind the
// toes. At forefoot strike the guide itself can lie below the floor.
// Give only this virtual point clearance from the last fitted hull.
// The posed surface probes, not the guide, stop the actual foot.
function footGuideClearance(c,n){
 const foot=c.edges.at(-1)?.foot
 if(!foot)return 0
 const g=foot.ball[0].g
 return g.off||!Number.isFinite(g.z0)?0:clamp(g.z0-nodeHeight(c.id,n)+1.25,0,23)
}
// Keep the measured mattress and floor depths independent of the
// equipment contacts. Merge their pressures only for the next toe step.
function footLoad(g){
 const {loads,gaps}=simulation.skin.sole(g,true)
 const shoe=s.footwear?.[g.e.id-5]?.shoe
 if(!g.off&&(!shoe||shoe==='none'))simulation.fixtures?.footPressure?.(g)
 for(let j=0;j<12;j++)loads[j]+=(footSoft(.95,-.26,gaps[j])-loads[j])*.46
}
function footBed(x,y){
 return simulation.fixtures?.sheetHeight?.(x,y)??-30.5
}
// Bind the toes once, before the first simulation step. Four sparse
// influences per vertex are also the weights exported to the GLB.
function makeFootSkin(scan,local,pigment,bind,pool){
 const {footStart:start,footCount:count,footData}=scanRefinement
 const field=pool.take(Float32Array,new Float32Array(scan.raw(footData)))
 const end=start+count,{region,tris,src}=scan
 // Both the scan and the heel loft meet at the ankle. Offset the welded
 // rest coordinates together, including the points used for picking and
 // clothing. The lateral malleolus sits lower and further back.
 for(let i=0;i<start;i++){
  const id=region[i],y=src[8*i+1]
  if(id<5||id>6||y<534||y>563)continue
  const k=i*3,d=side(id),u=d*local[k],v=(y-540)*59/57,w=local[k+2]
  const outer=u>0,center=outer?8.4:4.6
  const z=(w-(outer?-.5:3.66))/(outer?4.67:4.5)
  const h=(v-center)/(outer?4.82:4.3)
  const rim=footSoft(3.5,8.4,Math.abs(u))*footSoft(534,540,y)*footSoft(563,556,y)
  const delta=rim*((outer?.53:-.47)*Math.exp(-h*h-z*z))
  local[k]+=d*delta
  bind[k]+=d*delta
 }

 const joints=pool.take(Uint8Array,4*count),weights=pool.take(Float32Array,4*count)
 const points=pool.take(Float32Array,3*count),parents=pool.take(Float32Array,3*count)
 const baseDelta={}
 function bindFoot(i){
  const k=i*3,idx=i-start,m=idx*6,key=idx*4
  const id=region[i],u=side(id)*local[k],v=(src[8*i+1]-540)*59/57,w=local[k+2]
  points[idx*3]=u;points[idx*3+1]=v;points[idx*3+2]=w
  const rays=footBones[id],ray=field[m]
  const mix=field[m+1]
  const s=4*i
  pigment[s]=-3;pigment[s+1]=field[m+2];pigment[s+2]=field[m+3]
  pigment[s+3]=field[m+4]
  let j=0
  while(j<3&&u>rays[j+1][0][0])j++
  const t=footSoft(rays[j][0][0],rays[j+1][0][0],u)
  // The shared web opens into independent toe sheaths. Blend by the
  // original distance on the digit, as the rows on each side of the
  // web are not at the same station. Finish just before the nail bed.
  const separate=mix>0?footSoft(9,ray===4?13.5:14.08,field[m+5]):0
  const f=lerp(j+t,ray,separate),base=clamp(Math.floor(f),0,3)
  const influence=[]
  for(let r=base;r<=base+1;r++){
   const amount=1-Math.abs(f-r)
   if(amount<.00001)continue
   const bone=rays[r]
   let remain=0
   for(let h=bone.length-2;h>=0;h--){
    const a=bone[h],d=soleC*(v-a[1])+soleD*(w-a[2])
    const span=h===0?8.5:h===1?(r===0?4.08:3.29):2.47
    let k=footSoft(-span,h===2?(r===4?.92:1.49):span,d)
    if(h===0)k*=footSoft(3.33,11,(v-43)*soleC+(w-19)*soleD+.34*u+1.38*(id-5))
    if(h===bone.length-2&&Math.abs(field[m+2])<1.28&&field[m+3]>-1.18&&mix===1)k=1
    k=Math.max(remain,k)
    if(k-remain>1e-6)influence.push([r*3+h,amount*(k-remain)])
    remain=k
   }
  }
  influence.sort((a,b)=>b[1]-a[1])
  let residual=1
  for(let v=0;v<4&&v<influence.length;v++){
   residual-=influence[v][1]
   joints[key+v]=influence[v][0]
   weights[key+v]=influence[v][1]
  }
  // The unassigned fraction belongs to the two neighbouring metatarsals.
  // Keep the original toe weights and the rigid nail beds unchanged.
  parents[idx*3]=base;parents[idx*3+1]=f-base
  parents[idx*3+2]=Math.max(0,residual)*footSoft(19,40,v)*footSoft(-7,12,w+.15*(v-26))
 }
 for(let i=start;i<end;i++)bindFoot(i)
 // Many collision passes visit the same pad before the next phalanx
 // step. Only cache its local coordinates. Ankle, pressure, and floor
 // response are evaluated with live solver values on every pass.
 const sparse=new Float64Array(5*count)
 function skin(out,i,foot){
  const idx=i-start,offset=4*idx,k=3*idx,M=foot.matrices
  const at=idx*5,key=foot.revision
  if(key&&sparse[at]===key&&sparse[at+1]===foot.arch.revision){
   out.x=sparse[at+2];out.y=sparse[at+3];out.z=sparse[at+4];return
  }
  const u=points[k],v=points[k+1],w=points[k+2]
  let x=u,y=v,z=w
  if(parents[k+2]){
   const h=articulation.delta(baseDelta,foot.arch.mat,parents[k],parents[k+1],parents[k+2],u,v,w)
   x+=h.x;y+=h.y;z+=h.z
  }
  for(let t=offset;t<offset+4;t++){
   const a=weights[t]
   if(!a)break
   const j=joints[t]*12
   x+=a*(M[j]*u+M[j+1]*v+M[j+2]*w+M[j+3])
   y+=a*(M[j+4]*u+M[j+5]*v+M[j+6]*w+M[j+7])
   z+=a*(M[j+8]*u+M[j+9]*v+M[j+10]*w+M[j+11])
  }
  out.x=side(region[i])*x;out.y=y;out.z=z
  if(key){
   sparse[at]=key;sparse[at+1]=foot.arch.revision
   sparse[at+2]=out.x;sparse[at+3]=out.y;sparse[at+4]=out.z
  }
 }
 // The round volumes used for the floor are intentionally deeper
 // than the space between toes. For self-contact fit opposing strips
 // directly to each toe's medial and lateral surface. Sample once in
 // material space so the nail, pad and skin share their actual weights.
 const banks=[[],[]]
 for(let id=5;id<=6;id++)for(let j=0;j<5;j++){
  const lo=new Map(),hi=new Map(),b=footBones[id][j][0]
  const center=(b[1]*soleD-b[2]*soleC)
  for(let i=start;i<end;i++){
   if(region[i]!==id)continue
   const k=(i-start)*3,m=2*k
   if(field[m]!==j||field[m+1]<.63)continue
   const u=points[k],v=points[k+1],w=points[k+2]
   const along=(v-b[1])*soleC+(w-b[2])*soleD,depth=v*soleD-w*soleC-center
   const bin=Math.floor(along*.69)*32+Math.floor(depth*.78)
   if(!lo.has(bin)||u<lo.get(bin).u)lo.set(bin,{u,i,along})
   if(!hi.has(bin)||u>hi.get(bin).u)hi.set(bin,{u,i,along})
  }
  // A trimmed ray keeps a prefix of each strip. Do not pass a
  // placeholder position into the distance test for the missing tip.
  const order=strip=>[...strip.values()].sort((a,b)=>a.along-b.along)
  banks[id-5].push({lo:j?order(lo):[],hi:j<4?order(hi):[]})
 }
 function locateBank(row,foot,id,j,limit){
  const root=foot.points[j][0],sign=side(id)
  let low=Infinity,high=-Infinity
  let count=row.length
  if(limit)while(count&&row[count-1].along>limit)count--
  row.live=count
  for(let i=0;i<count;i++){
   const p=row[i]
   skin(p,p.i,foot)
   p.x*=sign
   low=Math.min(low,p.x);high=Math.max(high,p.x)
   p.lever=Math.max(3,(p.y-root.y)*soleC+(p.z-root.z)*soleD)
  }
  row.low=low;row.high=high
 }
 function separate(e){
  const {foot,id}=e,bank=banks[id-5],limits=rig[id]?.limits
  const held=e.pincer?.op.f
  for(let j=0;j<5;j++){
   locateBank(bank[j].lo,foot,id,j,limits?.[j])
   locateBank(bank[j].hi,foot,id,j,limits?.[j])
  }
  for(let pass=0;pass<4;pass++){
   let changed=false
   for(let t=0;t<4;t++){
    const i=pass%2?3-t:t,j=i+1
    const A=bank[i].hi,B=bank[j].lo
    if(A.high+.1<B.low)continue
    let worst=.002,a,b
    for(let m=0;m<A.live;m++){
     const p=A[m]
     if(p.x+.1<B.low)continue
     for(let n=0;n<B.live;n++){
      const q=B[n],dx=p.x-q.x+.097
      if(dx<=worst)continue
      // A tip may cross ABOVE a neighbour, but must clear its pad as
      // it settles. Approximate the local profile between samples.
      const dy=p.y-q.y,dz=p.z-q.z
      const overlap=dx-.098*(dy*dy+dz*dz)
      if(overlap>worst){worst=overlap;a=p;b=q}
     }
    }
    if(!a)continue
    const left=e.digits[i],right=e.digits[j]
    const u=held===j?0:a.lever,v=held===i?0:b.lever
    const impulse=1.13*worst/(u*u+v*v)
    if(u>0){
     left.splay=Math.max(-.218,left.splay-Math.min(.044,u*impulse))
     left.twistV=Math.min(0,left.twistV)
     placeRay(e,i)
     locateBank(bank[i].lo,foot,id,i,limits?.[i])
     locateBank(A,foot,id,i,limits?.[i])
    }
    if(v>0){
     right.splay=Math.min(.218,right.splay+Math.min(.044,v*impulse))
     right.twistV=Math.max(0,right.twistV)
     placeRay(e,j)
     locateBank(bank[j].hi,foot,id,j,limits?.[j])
     locateBank(B,foot,id,j,limits?.[j])
    }
    changed=true
   }
   if(!changed)break
  }
 }
 // Rows distal to the ball share the same angular frame. Only the
 // centreline, pad sag and compression vary along it. A split or a
 // twist gradient falls back to the general section evaluator.
 const toe={}
 // Only the last 20 shared rows and the 20 bone transforms change.
 // Keep the full precision result until the bed and floor have been
 // applied. Partial and twisted ranges still have a scalar path.
 const pad=pool.ops&&pool.take(Float32Array,local.subarray(3*start,3*end))
 if(pad)for(let j=1;j<pad.length;j+=3)pad[j]=bind[3*start+j]
 const bones=pool.ops&&pool.take(Float64Array,15*12),arches=pool.ops&&pool.take(Float64Array,5*12)
 const tips=pool.ops&&pool.take(Float64Array,3*count),bands=pool.ops&&pool.take(Float64Array,20*8)
 function project(p,bind,first,end,id,table,localPose,cushion){
  const base=table[559]
  if(!base?.foot)return false
  const {foot,ct,st,c,s,cp,sp}=base,sign=side(id)
  for(let h=560;h<=578;h++){
   const r=table[h]
   if(!r||r.foot!==foot||r.pitch!==base.pitch||r.twist!==base.twist||r.yaw!==base.yaw)return false
  }
  if(pool.ops&&first>=start&&end<=start+count){
   bones.set(foot.matrices);arches.set(foot.arch.mat)
   for(let j=0,h=559;h<=578;h++){
    const r=table[h]
    bands[j++]=r.x;bands[j++]=r.y;bands[j++]=r.z;bands[j++]=r.left;bands[j++]=r.right
    bands[j++]=r.vol;bands[j++]=r.squeeze;bands[j++]=r.sag
   }
   if(!pool.ops.footPose(tips.byteOffset,points.byteOffset,parents.byteOffset,weights.byteOffset,
      joints.byteOffset,pad.byteOffset,bones.byteOffset,arches.byteOffset,bands.byteOffset,
      first-start,end-start,ct,st,c,s,cp,sp,soleC,soleD,sign))return false
   for(let k=first*3,j=(first-start)*3;k<3*end;k+=3,j+=3){
    const x=tips[j],y=tips[j+1]
    let z=tips[j+2]
    if(!localPose){
     if(z< -24&&z> -91&&overEdge(x,y)<0)z=cushion(x,y,z,bind[k+1])
     z=floorContactZ(z)
    }
    p[k]=x;p[k+1]=y;p[k+2]=z
   }
   return true
  }
  for(let i=first,k=i*3;i<end;i++,k+=3){
   const by=bind[k+1],h=Math.floor(by),u=by-h
   if(h<559||h>577)return false
   const row=table[h],v=table[h+1]
   skin(toe,i,foot)
   const keep=1-footSoft(4.29,8.71,(toe.y-43)*soleC+(toe.z-19)*soleD+.34*toe.x*sign+1.38*(id-5))
   let lx=toe.x,lz=toe.z
   if(keep){
    const x=local[k],z=local[k+2],sgn=Math.sign(x)
    const pad=x<0?lerp(row.left,v.left,u):lerp(row.right,v.right,u)
    const pressure=pad*Math.min(1,Math.abs(x)/17)
    const vol=lerp(row.vol,v.vol,u),squeeze=lerp(row.squeeze,v.squeeze,u)
    lx+=keep*((x*vol+sgn*pressure)*(1+squeeze*.38)-x)
    lz+=keep*(z*(vol-squeeze-.025*pressure)+lerp(row.sag,v.sag,u)-z)
   }
   const dy=toe.y+518-by,dx=lx*ct-lz*st,dz=lx*st+lz*ct,tilt=sp*dz-cp*dy
   const X=lerp(row.x,v.x,u)+c*dx+s*tilt,Y=lerp(row.y,v.y,u)+s*dx-c*tilt
   let z=lerp(row.z,v.z,u)+cp*dz+sp*dy
   if(!localPose){
    if(z< -24&&z> -91&&overEdge(X,Y)<0)z=cushion(X,Y,z,by)
    z=floorContactZ(z)
   }
   p[k]=X;p[k+1]=Y;p[k+2]=z
  }
  return true
 }
 // Weld UV copies for normal accumulation. The source seam follows
 // the original arch and the ball of the foot on the scan.
 const welded=new Map(),canonical=new Int32Array(start),edges=[],faces=[]
 for(let i=0;i<start;i++){
  if(region[i]<5||src[8*i+1]<547)continue
  const k=i*8,key=src[k]+'/'+src[k+1]+'/'+src[k+2]
  if(!welded.has(key))welded.set(key,i)
  const v=welded.get(key)
  canonical[i]=v
  edges.push([3*i,3*v,footSoft(550,565,src[k+1])])
 }
 const k=i=>3*(i>=start?i:canonical[i]||i)
 for(let j=0;j<tris.length;j+=3){
  const a=tris[j],b=tris[j+1],c=tris[j+2]
  if(region[a]<5||Math.min(src[8*a+1],src[8*b+1],src[8*c+1])<547)continue
  faces.push(k(a),k(c),k(b))
 }
 const N=pool.take(Float32Array,3*end)
 // The contacts on each side feed only that foot. Never rebuild the
 // other side's toe skin, arch normals or interdigit shadows just because
 // one heel moved. Each side compares with its last rendered state.
 const halves=[5,6].map(id=>{
  const triangles=[],rim=[],vertices=[]
  for(let i=0;i<faces.length;i+=3)if(region[faces[i]/3]===id)triangles.push(faces[i],faces[i+1],faces[i+2])
  for(const [a,b,f] of edges)if(region[a/3]===id)rim.push(a,b,f)
  for(let i=start;i<end;i++)if(region[i]===id)vertices.push(3*i)
  return {id,triangles:pool.take(Int32Array,triangles),rim:pool.take(Float64Array,rim),vertices:pool.take(Int32Array,vertices),
   xyz:new Float32Array(3*vertices.length),normal:new Float32Array(3*vertices.length),rotating:false,
   prev:new Float64Array(1024),now:new Float64Array(1024),flush:pool.take(Float64Array,5),chain:null,still:false}
 })
 function unchanged(rows,world){
  const rotating=articulated(pelvisShift())
  for(const part of halves){
   const {id,now,prev}=part,c=rig[id].main,t=rows[c.row],e=c.edges.at(-1),f=e.foot
   part.still=false
   if(rig[id].mark||growing[id]||grab?.c?.id===id||!f||!t?.[578]){
    part.chain=null;continue
   }
   // Include the ankle rows used by the welded normal stencil.
   let k=0
   for(let h=524;h<=578;h++){
    const r=t[h]
    now[k++]=r.x;now[k++]=r.y;now[k++]=r.z;now[k++]=r.pitch
    now[k++]=r.yaw;now[k++]=r.twist;now[k++]=r.vol;now[k++]=r.sag
    now[k++]=r.squeeze;now[k++]=r.left;now[k++]=r.right
   }
   const matrix=k
   now.set(f.matrices,k);k+=f.matrices.length
   now.set(f.arch.mat,k);k+=f.arch.mat.length
   const pressure=k
   now.set(f.loads,k);k+=f.loads.length
   for(const q of e.digits)now[k++]=q.load
   // Local rows can stay fixed while the pelvis turns. Include the
   // world-space pad frame used by the interdigit contact shadows.
   if(rotating){
    const r=world[c.row][567]
    now[k++]=r.x;now[k++]=r.y;now[k++]=r.z;now[k++]=r.yaw;now[k++]=r.pitch;now[k++]=r.twist
   }
   if(part.chain===c&&part.rotating===rotating){
    let j=0
    const tolerance=remoteSkinTolerance(c)
    const remote=!rotating&&!trunk.parts.length&&grab?.c?.id!==id&&grab?.c?.id>0&&
     s.far!==false&&!legReflex.level&&!c.free&&!c.after
    if(tolerance){
     for(;j<k;j++){
      const row=j<matrix?j%11:rotating&&j>=k-6?j-(k-6):-1
      const weight=row>=0?row<3?1:row<6?.018:row===6||row===8?.023:.33:
       j<pressure?(j-matrix)%4===3?.54:.015:.45
      if(Math.abs(now[j]-prev[j])>=tolerance*weight)break
     }
    }else if(rotating||trunk.parts.length||remote){
     // Compare with the last rendered rows, not the previous tick.
     // Allow sub-pixel support jitter, but keep tighter bounds on
     // radians and the linear terms in the toe rotation matrices.
     // While manipulating a remote object or an arm on the floor,
     // the light tremor of a grounded foot need not rebuild every toe.
     // This only gates mesh updates. Sole contacts still use live rows.
     const floor=rotating&&!trunk.parts.length&&trunk.upper.z< -120&&
      trunk.upper.frame.grounded&&s.far!==false&&!legReflex.level&&
      (grab?.c?.id<3||!grab&&restIsland.asleep)&&!c.free&&!c.after
     const scale=floor?14:remote?4:1
     for(;j<k;j++){
      const eps=j<matrix?j%11<3?.0038:j%11<6?.00012:.000045:
       j<pressure?(j-matrix)%4===3?.00045:.000013:
       rotating&&j>=k-6?j<k-3?.0038:.00012:.000035
      if(Math.abs(now[j]-prev[j])>=eps*scale)break
     }
    }else while(j<k&&Math.abs(now[j]-prev[j])<.000035)j++
    if(j===k){part.still=true;continue}
   }
   part.prev=now;part.now=prev;part.chain=c;part.rotating=rotating
  }
  return halves[0].still&&halves[1].still
 }
 function accumulate(p,part){
  const {vertices,rim,triangles:F}=part
  for(let j=1;j<rim.length;j+=3){
   const k=rim[j];N[k]=N[k+1]=N[k+2]=0
  }
  for(let j=0;j<vertices.length;j++){
   const k=vertices[j];N[k]=N[k+1]=N[k+2]=0
  }
  for(let j=0;j<F.length;j+=3){
   const a=F[j],b=F[j+1],c=F[j+2]
   const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2]
   const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2]
   const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u
   N[a]+=nx;N[a+1]+=ny;N[a+2]+=nz
   N[b]+=nx;N[b+1]+=ny;N[b+2]+=nz
   N[c]+=nx;N[c+1]+=ny;N[c+2]+=nz
  }
 }
 function normals(p,normal){
  for(const part of halves){
   const {vertices,rim,triangles}=part
   const baked=pool.ops&&!part.still
   if(baked)pool.ops.footNormals(p.byteOffset,N.byteOffset,normal.byteOffset,vertices.byteOffset,
    vertices.length,rim.byteOffset,rim.length,triangles.byteOffset,triangles.length)
   else if(!part.still)accumulate(p,part)
   for(let h=0;h<rim.length;h+=3){
    const i=rim[h],j=rim[h+1],f=rim[h+2]
    const length=Math.sqrt(N[j]**2+N[j+1]**2+N[j+2]**2)
    if(!length)continue
    const scale=1/length
    for(let t=0;t<3;t++)normal[i+t]=lerp(normal[i+t],N[j+t]*scale,f)
   }
   // A turned carrier overwrites P and N with its world projection.
   // Save only the unprojected toes, then restore those values before
   // the next turn. Seam normals on the scan still blend every frame.
   const {xyz,normal:directions}=part
   if(part.still){
    if(part.rotating)for(let h=0,j=0;h<vertices.length;h++,j+=3){
     const i=vertices[h]
     p[i]=xyz[j];p[i+1]=xyz[j+1];p[i+2]=xyz[j+2]
     normal[i]=directions[j];normal[i+1]=directions[j+1];normal[i+2]=directions[j+2]
    }
    continue
   }
   if(!baked)for(let h=0;h<vertices.length;h++){
    const i=vertices[h]
    const scale=1/(Math.sqrt(N[i]**2+N[i+1]**2+N[i+2]**2)||1)
    normal[i]=N[i]*scale;normal[i+1]=N[i+1]*scale;normal[i+2]=N[i+2]*scale
   }
   if(part.rotating&&part.chain)for(let h=0,j=0;h<vertices.length;h++,j+=3){
    const i=vertices[h]
    xyz[j]=p[i];xyz[j+1]=p[i+1];xyz[j+2]=p[i+2]
    directions[j]=normal[i];directions[j+1]=normal[i+1];directions[j+2]=normal[i+2]
   }
  }
 }
 // Estimate the amount of light obscured by the closest opposing pad.
 // The opposing capsule is evaluated after skinning, so splaying the
 // toes or lifting just one of them also opens up its contact shadow.
 // Bake the segment vectors once per foot. A rendered ray casts on
 // thousands of nearby surface samples, all using the same endpoints.
 const occluders=[],offsets=pool.take(Uint32Array,6)
 let shadows
 function packShadows(points){
  for(let j=0;j<5;j++)offsets[j+1]=offsets[j]+9*(points[j].length-1)
  shadows=pool.take(Float64Array,offsets[5])
  for(let j=0;j<5;j++)occluders[j]=shadows.subarray(offsets[j],offsets[j+1])
 }
 function prepareShadow(row,j){
  const a=occluders[j]
  for(let i=1,k=0;i<row.length;i++,k+=9){
   const u=row[i-1],v=row[i],x=v.x-u.x,y=v.y-u.y,z=v.z-u.z
   a[k]=u.x;a[k+1]=u.y;a[k+2]=u.z
   a[k+3]=x;a[k+4]=y;a[k+5]=z
   a[k+6]=1/(x*x+y*y+z*z+.00001);a[k+7]=v.radius
   a[k+8]=(v.radius+3.68)**2
  }
 }
 function shadow(i,row,p,n){
  let closest=0
  const u=p[i],v=p[i+1],w=p[i+2]
  const nx=n[i],ny=n[i+1],nz=n[i+2]
  for(let j=0;j<row.length;j+=9){
   const x=row[j+3],y=row[j+4],z=row[j+5]
   const dx=u-row[j],dy=v-row[j+1],dz=w-row[j+2]
   const t=clamp((dx*x+dy*y+dz*z)*row[j+6],0,1)
   const X=x*t-dx,Y=y*t-dy,Z=z*t-dz
   const dot=X*nx+Y*ny+Z*nz
   if(dot<=-.94)continue
   const d2=X*X+Y*Y+Z*Z+.06
   if(d2>=row[j+8])continue
   const r=row[j+7],dist=Math.sqrt(d2)
   const facing=clamp((dot+1.02)/(dist+.96),0,1)
   const strength=.664*footSoft(r+3.68,r-.06,dist)*facing
   closest=Math.max(closest,strength)
  }
  return closest
 }
 function strain(edge,tone){
  const f=edge.foot
  if(!f){tone.set(0,0,0,0);return f}
  let curl=0,lift=0
  for(const row of edge.digits){
   curl+=row[1].bend
   lift+=row[0].bend
  }
  const pressure=f.loads
  tone.set(footSoft(-.04,.41,curl*.2),footSoft(.035,-.238,lift*.2),
   Math.max(pressure[0],pressure[1]),Math.max(pressure[4],pressure[5],pressure[6]))
  return f
 }
 function shade(p,n,attr,right,left){
  for(const part of halves){
   if(part.still)continue
   const {id,vertices,flush}=part,e=rig[id].parts.at(-1).edges.at(-1)
   const f=strain(e,id===5?right:left)
   if(!f)continue
   if(!shadows)packShadows(f.contacts)
   for(let j=0;j<5;j++){
    const row=e.digits[j]
    prepareShadow(f.contacts[j],j)
    flush[j]=row?clamp(.12*(row[1].bend-.125)-.16*row.load,-.18,.064):0
   }
   if(pool.ops&&attr.array===pigment){
    pool.ops.footShade(p.byteOffset,n.byteOffset,pigment.byteOffset,vertices.byteOffset,vertices.length,
     field.byteOffset,start,flush.byteOffset,shadows.byteOffset,offsets.byteOffset)
    continue
   }
   for(let h=0;h<vertices.length;h++){
    const i=vertices[h],idx=i/3,k=6*(idx-start)
    const j=Math.round(field[k]),weight=field[k+1]
    let q=0
    if(weight>0){
     if(j>0)q+=shadow(i,occluders[j-1],p,n)
     if(j<4)q+=shadow(i,occluders[j+1],p,n)
    }
    attr.array[4*idx+3]=field[k+4]+weight*(flush[j]||0)
    attr.array[4*idx]=-3-Math.min(.71,q*weight+.34*field[k+4]*(1-weight))
   }
  }
 }
 return {skin,project,separate,normals,shade,unchanged,still:id=>halves[id-5].still,start,end,weights,joints,field,points,parents}
}

// The bed below the separate plate shares the toe chart. Material space
// runs from the cuticle (-V) to the free edge. Normal gradients provide
// the thin fold, with the large curvature supplied by the mesh.
const toeShader=`
uniform vec4 footR,footL;
void footFinish(vec3 p,vec4 ray,vec2 chart,inout vec3 skin,inout float gloss,out float relief){
 relief=0.;
 float left=step(0.,p.x);
 vec4 state=mix(footR,footL,left);
 float flex=state.x,lift=state.y;
 float u=(abs(p.x)-14.-clamp((p.y-570.)/26.,0.,1.))*.97;
 float v=(p.y-540.)*(59./57.);
 float w=(p.z+4.+5.*clamp((p.y-540.)/18.,0.,1.))*.94;
 float s=(v-43.)*.46+(w-19.)*.888+.34*u+1.38*left;
 float h=-(v-43.)*.888+(w-19.)*.46+.215*u+1.10*left;
 float sole=1.-smoothstep(-9.,-3.,h);
 float heat=clamp(ray.w,0.,1.);
 vec3 tissue=mix(vec3(.786,.547,.562),vec3(.741,.416,.435),.32*sole+heat);
 float under=bell((s-4.9)/4.34)*sole;
 float arch=bell((v-34.)/5.)*bell((w-6.)/6.);
 vec3 tint=mix(vec3(.795,.57,.58),vec3(.767,.464,.482),.49*under+.24*arch);
 float detail=smoothstep(-8.,-.15,s);
 skin=mix(skin,mix(tint,tissue,smoothstep(1.5,8.,s)),detail);
 // Detail stays in rest coordinates throughout ankle roll. A heel
 // cushion, a higher medial arch and shallow extensor slips break up
 // broad, otherwise flat lighting at the instep.
 float rear=1.-smoothstep(-6.8,1.0,w);
 float heel=bell((v-23.)/9.)*rear;
 float instep=smoothstep(1.2,9.8,w)*(1.-smoothstep(42.,53.,v));
 float renderFoot=smoothstep(536.,544.,p.y);
 float f=clamp((v-5.)*.026,0.,1.);
 float k=u+2.8-1.8*left;
 float archLine=bell((v-34.)/5.8)*(1.-smoothstep(5.,11.,w));
 float tendon=0.;
 for(int i=0;i<5;i++){
  float j=float(i);
  float end=i==0?-7.13:-4.49+4.7*(j-1.);
  float center=mix((j-2.)*1.34,end,f)+.49*sin(f*3.14+.54*j);
  float strand=(k-center)/(i==0?1.83:1.35);
  float intensity=mix(.69,.93,f)*(i==0?1.:.59);
  tendon+=intensity*(bell(strand)-.36*bell(strand*.45));
 }
 float crest=instep*bell((v-25.)/18.)*tendon*(1.+.54*lift-.21*flex);
 // Sparse subsurface colour and a pair of narrow curved lines beside
 // the extensor tendons. These follow the instep as the ankle rotates.
 float delta=k+.37+.79*sin(v*.252+.37)+1.38*sin(.119*v-1.5)+.105*v;
 float vein=bell(delta/.71)+.70*bell((delta-.39*(v-22.)-.11*sin(v))/.54)*smoothstep(22.,29.,v);
 vein*=instep*bell((v-26.)/16.);
 float achilles=bell((u+.6)/3.64)*bell((w+8.7)/3.7)*bell((v-8.)/10.);
 float cup=bell((u+1.23)/6.7)*bell((v-21.)/7.3)*rear;
 float pressure=state.z*cup+state.w*under;
 float med=bell((u+8.8)/2.87)*bell((v-4.6)/4.3)*bell((w-3.66)/4.5);
 float lat=bell((u-8.54)/2.89)*bell((v-8.4)/4.82)*bell((w+.5)/4.67);
 float malleolus=med+lat;
 float groove=v-33.9-.32*u-.064*u*u;
 float folds=archLine*(.74*bell(groove/.42)+.36*bell((groove+1.46+.15*u)/.34));
 float instepLine=bell((h+8.3)/4.)*bell((s+1.)/9.)*bell((u+7.)/5.4);
 float ballFold=instepLine*bell((s-.073*u*u-1.7-.34*sin(.55*u))/.4);
 skin*=1.-vec3(.022,.089,.067)*renderFoot*(heel+.68*malleolus+.55*folds+.62*ballFold);
 skin+=vec3(.012,.008,.009)*crest-vec3(.034,.009,-.006)*vein;
 skin+=vec3(.023,.049,.03)*pressure;
 relief=renderFoot*(.234*crest+.247*malleolus-.061*folds+.034*vein+
  .216*achilles+.12*cup-.037*ballFold);
 // Longitudinal and transverse coordinates in the plantar plane.
 // Visible load compresses the ball and blanches its centre. Use
 // material-space derivatives to filter the fine ridges at distance.
 float tr=u-1.07*left;
 float along=s-.34*tr;
 // The last uses one tilted ground plane. A generous blend extends
 // past the stitch onto the instep, so neither the previous UV islands
 // nor their baked shading can bleed through the new sole.
 float archH=h-.215*tr+.215*along+10.;
 float baseMask=(1.-smoothstep(7.55,11.61,archH))*smoothstep(550.,559.,p.y);
 float padMask=1.-smoothstep(-8.31,-5.13,h);
 float underside=mix(baseMask,padMask,smoothstep(5.6,10.1,s));
 float edge=1.-smoothstep(2.2,7.2,archH);
 if(underside>.001){
  float inside=bell((tr+3.12+.14*(along+16.))/5.85)*bell((along+15.64)/8.93);
  float heelPad=bell((tr+2.13)/6.09)*bell((along+30.66)/7.19);
  float headA=bell((tr+8.49)/4.21)*bell((s-.43)/4.54);
  float headB=bell((tr+.82)/5.31)*bell((s-1.52)/4.1);
  float headC=bell((tr-7.71)/4.33)*bell((s-1.16)/4.28);
  float ball=min(1.,headA+.87*headB+.83*headC);
  float tipPad=bell((s-17.95+.14*tr+.018*tr*tr)/3.45);
  float lateral=bell((tr-5.45+.13*(along+16.))/3.)*bell((along+14.57)/9.57);
  float cushion=min(1.,(.60+.4*edge)*(ball+heelPad+.39*lateral)+.8*tipPad);
  float tension=clamp(.77*flex+.35*state.w-.44*lift,0.,1.);
  float waveA=sin(.32*tr+.12*s)+.26*sin(.81*tr+.41*s);
  float scale=1.-smoothstep(.45,1.13,fwidth(s)+.2*fwidth(tr));
  float gap=s-7.91-.079*tr-.47*sin(tr*.51)-.32*tension;
  float flexLine=(bell(gap/.34)+.41*bell((gap-1.35+.06*tr)/.216))*bell(tr/12.85);
  float foldA=s+3.95-.23*tr-.033*tr*tr+.22*waveA;
  float foldB=along+12.53+.16*tr-.041*tr*tr+.18*waveA;
  float fineA=(bell(foldA/.255)+.45*bell((foldA+.83+.071*tr)/.18))*bell((tr+4.08)/7.51);
  float fineB=bell(foldB/.211)*bell((tr+5.52)/4.6)+.62*bell((foldB+2.54-.17*tr)/.28)*bell((tr+6.)/5.14);
  float fan=along+24.23+.074*(tr+1.04)*(tr+1.04)+.33*waveA;
  float foldC=bell(fan/.232)*bell((tr+2.)/5.76);
  float fan2=fan+.97+.093*tr-.042*tr*tr;
  foldC+=.41*bell(fan2/.172)*bell((tr+3.)/3.56);
  float innerRim=tr+3.52-.036*(along+17.34)*(along+17.34)+.26*waveA;
  float medial=bell(innerRim/.26)*bell((along+14.78)/5.24);
  float lines=(.82*flexLine+.68*fineA+.61*fineB+.46*foldC+.43*medial)*(.23+.77*scale)*(.86+.38*tension);
  vec2 grainUV=vec2(tr,along);
  float fleck=mottling(2.32*grainUV)-.5;
  float rough=mottling(.52*grainUV)-.5;
  float rings=mix(length(vec2(tr+1.41,(along+32.)*.8)),s+.032*tr*tr+.38*waveA,smoothstep(-24.,-13.,along));
  float ridges=sin(18.51*rings+1.17*rough+fleck*.27)*(1.-smoothstep(.145,.376,fwidth(rings)));
  float resting=clamp(heelPad*state.z+state.w*ball,0.,1.);
  vec3 soleSkin=mix(vec3(.812,.569,.551),vec3(.827,.410,.405),.04+.87*cushion);
  // Soft occlusion under the vault fades into reflected light along
  // the rim. Keep the pressure response independent of this falloff.
  float vault=inside*smoothstep(3.1,8.5,archH)*(1.-.34*state.w);
  soleSkin+=vec3(.039,.065,.059)*inside+vec3(.038,.095,.078)*resting;
  soleSkin-=vec3(.084,.078,.052)*vault;
  soleSkin+=vec3(.048,.074,.051)*(.49*rough+.34*fleck*scale+.086*ridges);
  skin=mix(skin,soleSkin,underside);
  skin*=1.-vec3(.105,.168,.16)*lines*underside;
  relief+=underside*(.087*cushion-.087*lines+.012*fleck*scale+.0034*ridges);
 }
 gloss=max(gloss,.05*renderFoot+.047*underside);
 // The nail chart starts on the forefoot stitch. Crossfade the
 // chart-specific bump and highlight, avoiding a derivative step on
 // triangles shared with the plantar loft.
 if(ray.x> -2.98)return;
 float chartMix=smoothstep(.95,5.43,s);
 vec3 soleBase=skin;
 float soleGloss=gloss,soleHeight=relief;
 vec2 coord=ray.yz;
 float shade=clamp(-ray.x-3.,0.,.9);
 skin*=1.-shade*vec3(.85,.98,.978);
 float q=(chart.x-.5)/.47,y0=(chart.y-.5)/.049;
 float up=smoothstep(.31,.95,q);
 float down=smoothstep(.02,.87,-q);
 float fine=1.-smoothstep(.21,.86,fwidth(y0));
 // Slightly oblique, incomplete creases with a wide knuckle rather
 // than a full ring around the toe. The outer folds fade earlier.
 float wave=.135*sin(1.12*u+.29*w)+.052*sin(2.73*u+.43*w);
 float y1=y0+wave;
 float fleck=.62+.25*sin(.895*u+.43)+.116*cos(u*2.3-w*.13);
 float ridge=bell((y1+.42)/.94);
 float crease=fleck*(bell((y1+.18)/.171)+.44*bell((y0-.39-wave*.79)/.125))*(.33+.67*fine);
 float padline=bell((y1+.25)/.34)+.42*bell((y1+.91)/.185);
 float flesh=down*bell((y0-2.25)/1.66);
 // Stretch removes the creases under a curled pad. Proximal and
 // distal folds on the four smaller rays follow separate joint axes.
 float small=smoothstep(-6.33,-4.94,u-1.12*left);
 // Locate the proximal ridge in continuous material space, including
 // vertices shared by two rays at the web.
 float y2=(s-10.82)*.81+.072*u-.13*sin(.72*u+.4)+.54*wave;
 float proximal=small*bell((y2+.19)/.94);
 float line=small*fleck*(bell((y2+.14)/.172)+.38*bell((y2-.37)/.12))*(.18+.82*fine);
 float upperFold=(.62+.43*lift+.22*(1.-flex))*(crease+.69*line);
 float lowerFold=(.83+.67*flex-.32*lift)*(padline+.71*line);
 float warmth=up*(ridge+.69*proximal)+.28*down*lowerFold+flesh;
 skin=mix(skin,skin*vec3(1.025,.858,.873),warmth*.63);
 skin*=1.-vec3(.093,.137,.151)*(up*upperFold+down*lowerFold*.73);
 relief+=up*((.072+.021*flex)*(ridge+.83*proximal)-.036*upperFold)-.046*down*lowerFold;
 float dorsal=smoothstep(.1,.53,q);
 float x=coord.x*(1.+.067*coord.y),y=coord.y;
 float power=mix(2.46,3.75,smoothstep(-.49,.37,y));
 float d=pow(pow(abs(x),power)+pow(abs(y),power),1./power);
 float aa=clamp(.72*fwidth(d),.058,.81);
 float plate=(1.-smoothstep(1.-aa,1.+aa,d))*dorsal;
 float wall=bell((d-1.067)/(.100+.42*aa))*dorsal;
 float tip=smoothstep(.701-aa,.793+aa,y-.09*x*x-.015*sin(x*6.));
 float crescent=1.-smoothstep(-.885-aa,-.636+aa,y+.23*x*x);
 float glow=bell((y+.1)/.82)*bell(x/.72)+.028*sin(x*18.+1.1*y);
 vec3 base=mix(vec3(.739,.411,.423),vec3(.939,.712,.679),.377*glow+.52*crescent);
 base=mix(base,vec3(.948,.779,.728),.78*tip);
 skin=mix(skin,base*(1.-.073*min(1.,x*x))*(1.-shade*.86),plate*.167);
 skin*=1.-wall*vec3(.052,.123,.103);
 float root=bell((d-1.15)/(.145+aa))*(1.-smoothstep(-.69,.56,y))*dorsal;
 gloss=plate*(.111-.018*tip)+.057*root;
 relief+=plate*(.038+.066*max(0.,1.-x*x))-.019*wall+.017*root;
 skin=mix(soleBase,skin,chartMix);
 gloss=mix(soleGloss,gloss,chartMix);
 relief=mix(soleHeight,relief,chartMix);
}
`
