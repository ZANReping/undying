// The wrist/ankle is the root, NOT the anchor of each finger/toe.
// A moving metacarpal or metatarsal supplies the parent frame of the
// corresponding MCP or MTP. U is radial to ulnar (medial to lateral for
// a foot), V along the limb, W dorsal. Left/right use the same equations.
// Angles are in radians; stiffnesses are tuned for the fixed rig step.
const articulation=(()=>{
 const palmFlex=[.042,.048,.147,.25],palmFan=[.046,.026,.045,.095]
 const tarsalFlex=[.092,.044,.052,.10,.137],tarsalFan=[.042,.023,.023,.032,.06]
 const columns=[0,.08,.34,.82,1]
 const press=()=>({x:0,y:0,z:0,depth:0,normal:0,across:0,along:0})
 // Bind weights depend only on the neutral anatomical axes.
 function layout(id){
  const hand=id<3
  return {hand,count:hand?4:5,base:hand?handBones:footBones[id].map(b=>b[0])}
 }
 function make(e){
  const {hand,count,base}=layout(e.id)
  const q=e.arch??={hand,id:e.id,count,mat:new Float64Array(count*12),temp:new Float64Array(12),
   base,controls:null,revision:0,
   hinge:new Float64Array(hand?6:9),vel:new Float64Array(hand?6:9),parent:new Float64Array(12),
   ray:Array.from({length:5},()=>({flex:0,spread:0,twist:0,v:0,s:0,w:0,
    touch:Array.from({length:4},press),bend:new Float64Array(3),side:0,pad:0,load:0})),
   shape:[],active:false,heel:0}
  q.pivots??=q.base.slice(0,count).map((b,j)=>hand?
   [.61*b[0],4.4+.46*j,.34*b[2]]:[b[0]*.65,34+.98*j,b[2]-13])
  if(!hand&&!q.midfoot){
   // Transverse tarsal joint. The three medial rays pass through the
   // cuneiforms. The two lateral ones share the shorter cuboid column.
   const cx=e.id===5?-.8:.28,cz=e.id===5?1.66:.15
   q.midfoot=columns.map((mix,j)=>{
    const x=cx+4*(mix-.5),y=22+3*mix,z=cz
    const t=q.pivots[j]
    return {x,y,z,neck:j<3?[lerp(x,t[0],.57),lerp(y,t[1],.6),lerp(z,t[2],.55)]:null}
   })
   q.proximal=new Float64Array(3*12)
  }
  q.shape.length=0
  return q
 }
 // Store the strongest normal per *segment*, once per simulation step.
 // Adding every constraint projection would make the same contact stiffer
 // on slow frames or during a grab. Pressure is kept in material axes.
 function load(span,x,y,z,depth){
  pressure(span?.sense,x,y,z,depth)
 }
 function pressure(v,x,y,z,depth){
  if(!v||!Number.isFinite(depth)||depth<=v.depth)return
  v.depth=Math.min(depth,4);v.x=x;v.y=y;v.z=z
 }
 function sense(span,q,j,i=0){
  span.sense=q.ray[j].touch[i]
  return span
 }
 function sample(e,q,cp,sp,cr,sr){
  const yaw=downAngle(e.a,e.b),c=Math.cos(yaw),s=Math.sin(yaw),d=side(e.id)
  const U=q.hand?1:soleC,V=q.hand?0:soleD
  for(let j=0;j<5;j++){
   const r=q.ray[j],thumb=q.hand&&j===4
   const sw=(e.digits?.[j]?.splay||0)*(q.hand?d:1),sy=Math.sin(sw),cy=Math.cos(sw)
   let across=0,normal=0,pad=0,lever=0,angle=0
   for(let i=0;i<4;i++){
    const p=r.touch[i],amount=footSoft(0,2.8,p.depth)
    // Rotate the world normal into the *current* material basis before
    // filtering it so that a turnover cannot invert a stored compression.
    const h=c*p.x+s*p.y,f=c*p.y-s*p.x,t=cp*p.z-sp*f
    const a=d*(cr*h+sr*t),b=sp*p.z+cp*f,w=cr*t-sr*h
    let u=a,y=U*b+V*w,n=U*w-V*b
    if(thumb&&e.baseFrame){
     const m=e.baseFrame
     u=a*m.ux+b*m.uy+w*m.uz;y=a*m.fx+b*m.fy+w*m.fz;n=a*m.nx+b*m.ny+w*m.nz
    }
    const gain=p.depth>0?.58:.29
    p.normal+=gain*(amount*n-p.normal)
    p.across+=gain*(amount*u-p.across)
    p.along+=gain*(amount*y-p.along)
    p.depth=0
    normal+=p.normal*(i?.34:.95);across+=p.across*(i?.39:1)
    pad=Math.max(pad,Math.abs(p.normal))
   }
   // Torque about every hinge between the contact and wrist. A push on
   // the middle phalanx has no lever about the free distal hinge.
   const chain=e.digits?.[j]
   if(chain)for(let k=0;k<chain.length;k++){
    angle+=chain[k].bend
    let torque=0
    for(let i=k+1;i<=chain.length;i++){
     const p=r.touch[i],along=thumb?p.along:cy*p.along+sy*p.across
     torque-=(p.normal*Math.cos(angle)+along*Math.sin(angle))*(i===k+1?.66:1)
    }
    r.bend[k]=clamp(torque,-1,1)
    const p=r.touch[k+1]
    lever+=(thumb?p.across:cy*p.across-sy*p.along)*(.54+.21*k)
   }
   r.side=clamp(lever,-1,1);r.pad=pad
   r.load=clamp(normal,-1,1);r.shear=clamp(across,-1,1)
  }
 }
 // Delta of a rigid transformation about the proximal end of a ray.
 // Splay in its tangent plane, flex about that transverse axis, then
 // pronate around the new long axis. Offsets never scale a bone.
 function rotate(M,k,x,y,z,U,V,bend,spread,twist){
  const c=Math.cos(bend),s=Math.sin(bend),a=Math.cos(spread),b=Math.sin(spread)
  const t=Math.cos(twist),r=Math.sin(twist)
  const fx=c*b,fy=c*a*U+s*V,fz=c*a*V-s*U
  const dx=s*b,dy=s*a*U-c*V,dz=s*a*V+c*U
  const nx=r*a+t*dx,ny=-r*b*U+t*dy,nz=-r*b*V+t*dz
  M[k]=t*a-r*dx-1;M[k+1]=U*fx-V*nx;M[k+2]=V*fx+U*nx
  M[k+4]=-t*b*U-r*dy;M[k+5]=U*fy-V*ny-1;M[k+6]=V*fy+U*ny
  M[k+8]=-t*b*V-r*dz;M[k+9]=U*fz-V*nz;M[k+10]=V*fz+U*nz-1
  for(let i=k;i<k+12;i+=4)M[i+3]=-x*M[i]-y*M[i+1]-z*M[i+2]
 }
 function compose(out,k,P,p,D,m){
  for(let i=0;i<12;i+=4)for(let j=0;j<4;j++){
   out[k+i+j]=P[p+i+j]+D[m+i+j]+P[p+i]*D[m+j]+P[p+i+1]*D[m+4+j]+P[p+i+2]*D[m+8+j]
  }
 }
 const smooth=(x,rate,goal,k=.189,d=.67,cap=.034)=>clamp(((goal-x)*k+rate)*d,-cap,cap)
 function joint(r,flex,spread,twist,b,s,t){
  r.v=smooth(r.flex,r.v,clamp(flex,-b,b))
  r.s=smooth(r.spread,r.s,clamp(spread,-s,s),.179,.69,.017)
  r.w=smooth(r.twist,r.w,clamp(twist,-t,t),.155,.71,.024)
  r.flex=clamp(r.flex+r.v,-b,b);r.spread=clamp(r.spread+r.s,-s,s);r.twist=clamp(r.twist+r.w,-t,t)
 }
 function follow(q,i,target,limit){
  const p=q.hinge,v=q.vel
  v[i]=smooth(p[i],v[i],clamp(target,-limit,limit),.191,.675,.017)
  return p[i]=clamp(p[i]+v[i],-limit,limit)
 }
 // Spring coupling by the intermetacarpal/transverse metatarsal ligament.
 // Clamp the *difference* at adjacent heads rather than giving every ray
 // identical limits. The little/ring side can cup into a grip.
 function link(q,limit){
  for(let pass=0;pass<2;pass++)for(let i=0;i<q.count-1;i++){
   const j=pass?q.count-2-i:i,a=q.ray[j],b=q.ray[j+1]
   const delta=b.flex-a.flex,v=delta-clamp(delta,-limit,limit)
   if(v){
    a.flex+=.39*v;b.flex-=.61*v
    const speed=b.v-a.v
    if(v*speed>0){a.v+=speed*.39;b.v-=speed*.61}
   }
   const s=b.spread-a.spread,t=s-clamp(s,-.021,q.hand?.063:.043)
   a.spread+=.5*t;b.spread-=.5*t
  }
 }
 function manual(e,j){
  const grip=e.pincer?.op.f===j?e.pincer:e.bonded?.[j]
  if(!grip&&handTargets[e.handPose]?.pinch&&(j===4||j===0))return j===4?.91:.42
  return grip?.angles?clamp((grip.angles[0]-(grip.base?.[0]??0))*(e.id<3?1.32:1.71),-1,1):0
 }
 function hand(c,e,cp,sp,cr,sr,air,dorsal,transverse){
  const q=e.arch,d=side(e.id)
  if(!q)return
  sample(e,q,cp,sp,cr,sr)
  // The scanned resting palm already has a transverse arch.
  // Additional cupping starts above the motor's idle tone.
  const held=grab?.edge===e,grip=clamp(e.flex-.09+(held?.19:0),0,1)
  const pin=q.controls,wr=q.ray[4]
  const opposition=manual(e,4)
  const fine=handTargets[e.handPose]?.pinch||e.pincer?.op.f===4||e.pincer?.op.f===0||
   e.bonded?.[4]||e.bonded?.[0]
  q.pinch=clamp((q.pinch||0)+(fine?.145:-.104),0,1)
  const close=clamp(grip+.25*opposition+.16*manual(e,0),0,1)
  // Two carpal rows yield under eccentric compression. The second and
  // third CMC form the stable column; the fourth and fifth rotate into
  // opposition to the thumb. Their rotations feed the entire finger.
  const middle=q.ray[1].load+q.ray[2].load
  // The palm bridges the bed on the pads at low clearances. As it
  // leaves support, transfer the residual moment onto the wrist.
  const free=footSoft(.09,.9,air)
  const cup=follow(q,0,.026*free*dorsal+.032*close-.028*middle+.067*(pin?.bend||0),.091)
  const roll=follow(q,1,.026*(q.ray[0].load-q.ray[3].load)+.046*(pin?.roll||0),.073)
  const lateral=transverse*d
  for(let j=0;j<4;j++){
   const r=q.ray[j],b=palmFlex[j],s=palmFan[j]
   const f=manual(e,j),weight=pin?.weights[j]||0
   const up=r.load
   const flex=b*(close*.928+free*(.19*dorsal+.113)+.66*f+.99*weight*(pin?.bend||0)-.81*up)
   const fan=s*(-.21*free*lateral+.59*r.shear+.86*weight*(pin?.side||0)-close*(j-1)*.19)
   const turn=(j<2?-.024:.046*(j-1))*(close+.16*free+.7*f-.4*up)
   joint(r,flex,fan,turn,b,s,.124)
  }
  link(q,.114)
  const t=q.temp
  rotate(t,0,0,1.8,.24,1,0,cup,0,roll)
  for(let j=0;j<4;j++){
   const r=q.ray[j],p=q.pivots[j]
   rotate(q.parent,0,p[0],p[1],p[2],1,0,r.flex,r.spread,r.twist)
   compose(q.mat,j*12,t,0,q.parent,0)
  }
  // Thumb CMC has separate opposition, abduction and axial rotation.
  // Keep the original saddle and its collision-safe path around the index.
  const pinBase=pin?.thenar||0
  follow(q,2,.121*opposition+.163*pinBase*(pin?.bend||0)-.124*wr.load+.059*dorsal*air,.208)
  follow(q,3,.069*wr.shear+.116*pinBase*(pin?.side||0)-.052*lateral*air,.175)
  follow(q,4,.184*opposition+.124*pinBase*(pin?.roll||0)-.07*wr.load,.23)
  q.active=true
  updateSpans(e,q)
 }
 // The heel anchors an oblique subtalar hinge. Medial and lateral
 // columns share arch extension but may twist relative to each other.
 // Five short TMT levers in turn carry the five MTP joints. This is a
 // compliant animation model, not a measurement of ligament stiffness.
 function foot(c,e,cp,sp,cr,sr,free,clearance,inertia){
  const q=e.arch,f=e.foot,{loads}=f
  if(!q)return
  sample(e,q,cp,sp,cr,sr)
  const pin=q.controls,grip=grab?.edge===e?grab.k:0
  // Gravity along the sole normal and across the sole, signed on a roll.
  const down=soleC*cp*cr-soleD*sp,across=side(e.id)*cp*sr
  // An anchored heel tensions the plantar fascia. Its neutral scan
  // already includes that preload, so only add the unloaded sag here.
  const air=footSoft(1,18,Math.min(f.gaps[0],f.gaps[1]))
  const active=clamp(free*(.26+.74*air)+.42*air,0,1)
  const box=clearance*(1-.46*(e.peelLoad||0))
  let pressure=0,moment=0,shear=0
  for(let j=0;j<5;j++){
   const r=q.ray[j],near=lerp(loads[4+Math.floor(.5*j)],loads[4+Math.ceil(.5*j)],.5)
   const toes=Math.max(e.digits[j].load||0,loads[7+j])
   const support=down*(.63*near+.41*toes)
   r.bearing=clamp(support+r.load,-1,1)
   pressure+=r.bearing*.2;moment+=r.bearing*(2-j)*.19
   shear+=r.shear*.2
  }
  const p=pin?.bend||0,turn=pin?.roll||0
  const tilt=pin?p*(pin.weights[0]+.58*pin.weights[1]-.58*pin.weights[3]-pin.weights[4]):0
  const neutral=down*active*(1+inertia*.56)
  const arch=follow(q,0,box*(.087*neutral-.104*pressure+.079*p+.008*grip),.135)
  const subtalar=follow(q,1,box*(.069*moment+.049*across*active+.079*turn-.043*tilt),.105)
  const drift=follow(q,2,box*(.046*shear-.027*across*active+.057*(pin?.side||0)),.064)
  const torsion=follow(q,3,box*(-.042*moment-.026*turn+.025*tilt),.061)
  const bow=follow(q,4,box*(.046*pressure-.026*neutral-.018*p),.052)
  const heel=follow(q,5,box*(.079*moment+.039*across*active+.039*turn),.087)
  q.heel=heel
  const R=q.parent
  for(let j=0;j<5;j++){
   const r=q.ray[j],b=tarsalFlex[j],s=tarsalFan[j],n=pin?.weights[j]||0
   const pull=manual(e,j),bend=e.digits[j][0].bend
   // An extended toe tensions the corresponding plantar band. Do not
   // let a single lifted toe pull all five metatarsals off a support.
   const toe=clamp(bend-.095,-.6,.64)
   const load=r.bearing
   const flex=box*b*(.43*neutral+.32*toe+.81*pull+1.04*p*n-.95*load)
   const spread=box*s*(-.36*active*across+.94*r.shear+.82*(pin?.side||0)*n+.18*(j-2)*Math.abs(pressure))
   joint(r,flex,spread,.61*spread+b*.25*load,b,s,.068)
  }
  link(q,.072)
  for(let j=0;j<5;j++){
   const r=q.ray[j],k=12*j,base=q.pivots[j],mix=columns[j]
   const m=q.temp
   // A column is a rigid parent even at the middle three rays.
   // Interpolate angles, not rotations, for constant phalanx length.
   const parent=q.midfoot[j]
   rotate(R,0,parent.x,parent.y,parent.z,soleC,soleD,
    (1-.24*mix)*arch+(1-2*mix)*torsion,drift,subtalar)
   if(parent.neck){
    // Toe extension tensions the plantar band, particularly under
    // the hallux. The middle cuneiform is recessed and stiffer. Use
    // the actual local reaction rather than compressing every ray.
    const unwind=footSoft(-.06,-.43,e.digits[j][0].bend)
    const lever=j===0?.037:j===1?.016:.024
    const motion=.33*neutral+.64*p*(pin?.weights[j]||0)-.82*r.bearing-.57*unwind
    const hinge=follow(q,6+j,box*lever*motion,lever)
    const neck=parent.neck
    rotate(m,0,neck[0],neck[1],neck[2],soleC,soleD,hinge,0,hinge*(j-1)*.21)
    compose(q.proximal,k,R,0,m,0)
   }
   rotate(m,0,base[0],base[1],base[2],soleC,soleD,r.flex+bow,r.spread,r.twist)
   if(parent.neck)compose(q.mat,k,q.proximal,k,m,0)
   else compose(q.mat,k,R,0,m,0)
  }
  q.active=true
  updateSpans(e,q)
 }
 // The shared field moves material points on the scan, its plantar
 // loft, picking probes and capsule endpoints. Fully weighted phalanges
 // bypass it; their parent rotation is already in their joint frames.
 function weights(q,u){
  let j=0
  while(j<q.count-2&&u>q.base[j+1][0])j++
  const b=q.base[j],a=q.base[j+1],t=footSoft(b[0],a[0],u)
  return j+t
 }
 function influence(q,u,v,w){
  return q.hand?footSoft(1,15.8,v)*(1-.76*footSoft(-6,-12,u)*footSoft(2,-4,w)):
   footSoft(19,40,v)*footSoft(-7,12,w+.15*(v-26))
 }
 function delta(out,M,j,t,weight,u,v,w){
  const k=j*12,a=weight*(1-t),b=weight*t
  const x=M[k]*u+M[k+1]*v+M[k+2]*w+M[k+3]
  const y=M[k+4]*u+M[k+5]*v+M[k+6]*w+M[k+7]
  const z=M[k+8]*u+M[k+9]*v+M[k+10]*w+M[k+11]
  out.x=a*x+b*(M[k+12]*u+M[k+13]*v+M[k+14]*w+M[k+15])
  out.y=a*y+b*(M[k+16]*u+M[k+17]*v+M[k+18]*w+M[k+19])
  out.z=a*z+b*(M[k+20]*u+M[k+21]*v+M[k+22]*w+M[k+23])
  return out
 }
 function warp(out,q,u,v,w,amp=1){
  const g=amp*influence(q,u,v,w)
  if(!g){out.x=out.y=out.z=0;return out}
  const f=weights(q,u),j=Math.min(q.count-2,Math.floor(f))
  return delta(out,q.mat,j,f-j,g,u,v,w)
 }
 const off={}
 function mount(q,span){
  const dir=side(q.id),start=q.hand?263:518
  const edge=span.g.e
  for(const p of [span.a,span.b]){
   const u=dir*p.u,v=lerp(edge.a.by,edge.b.by,p.k)-start,w=p.v
   q.shape.push({p,u,v,w,radius:span.r})
  }
  if(!span.sense){
   const j=Math.round(weights(q,span.b.u*dir))
   sense(span,q,j)
  }
 }
 let poseRevision=0
 function updateSpans(e,q){
  // A unique stamp also invalidates samples after a chain rebuild.
  q.revision=++poseRevision
  const d=side(e.id),start=(q.hand?263:518)-e.a.by,range=e.b.by-e.a.by
  for(let i=0;i<q.shape.length;i++){
   const {p,u,v,w}=q.shape[i]
   warp(off,q,u,v,w)
   p.u=d*(u+off.x);p.v=w+off.z
   const h=start+v+off.y
   p.k=clamp(h/range,0,1);p.extra=h-range*p.k
  }
 }
 // A local skin pinch also drives its underlying row of bones, with
 // a falloff away from the picked ray. Ordinary surface pinches elsewhere
 // and all previously exposed material handles keep their behaviour.
 function control(e,u,v,w){
  const q=e?.arch
  if(!q||q.hand&&(v<1.5||v>26)||!q.hand&&(v<20||v>55))return null
  const at=weights(q,u),amount=footSoft(q.hand?1:19,q.hand?11:34,v)
  const weightsAt=Array.from({length:q.count},(_,i)=>amount*Math.exp(-((at-i)**2)*.91))
  const thenar=q.hand?footSoft(-4,-11,u)*footSoft(3,-3,w):0
  const pin=q.controls={e,u,v,w,weights:weightsAt,amount,thenar,side:0,bend:0,roll:0}
  return pin
 }
 function pull(pin,vector,turn){
  const {e}=pin,p=downAngle(e.a,e.b),t=Math.atan2(nodeHeight(e.id,e.b)-nodeHeight(e.id,e.a),dist(e.a,e.b))
  const angle=(e.roll||0)+(e.mount||0),cr=Math.cos(angle),sr=Math.sin(angle)
  const x=Math.cos(p)*vector.x-Math.sin(p)*vector.y,y=-Math.sin(p)*vector.x-Math.cos(p)*vector.y
  const d=vector.z*Math.cos(t)-y*Math.sin(t),n=d*cr-x*sr,f=vector.z*Math.sin(t)+y*Math.cos(t)
  const arm=e.id<3,scale=pin.amount/(arm?6.6:7.8)
  pin.side=Math.tanh(scale*side(e.id)*(x*cr+d*sr))
  pin.bend=Math.tanh(scale*(arm?-n-.22*f:soleD*f-soleC*n))
  pin.roll=clamp(turn+.54*pin.bend*pin.u/10,-1,1)
 }
 // Fit circular cross sections once to the actual ring radii of the
 // scan. This is also the envelope of the nails and joint creases. Work
 // in the wrist frame, so the solver works after a flip or a separation.
 const rings=Array.from({length:5},()=>[]),pair={}
 function handProfile(metadata){
  if(rings[4].length)return
  for(let j=0;j<metadata.length/2;j+=7){
   const f=metadata[j]
   if(f<0)continue
   const h=2*metadata[j+1],row=rings[f],r=Math.hypot(metadata[j+2],metadata[j+3])
   const a=row.at(-1)
   if(a?.h===h){a.r=Math.max(a.r,r);a.end=j+7}
   else row.push({i:Math.floor(h)*9,t:h%1,h,r,x:0,y:0,z:0,start:j,end:j+7,u:0,w:0})
  }
  for(const j of [0,4]){
   const row=rings[j]
   row.first=row.findIndex(a=>a.h>=(j?14:34))
   row.meta=metadata
   row.pad=new Float32Array(3*(row.at(-1).end-row[row.first].start)/7)
  }
  // A rounded fingertip and a rotated thumb do not have a symmetric
  // section about the centreline. Keep the measured pad centre too.
  for(const row of rings)for(const p of row){
   const m=p.start,n=m+7*Math.floor((p.end-m)/14)
   p.u=.5*(metadata[m+2]+metadata[n+2]);p.w=.5*(metadata[m+3]+metadata[n+3])
  }
 }
 function locate(p,M){
  const k=p.i,u=p.t
  p.x=lerp(M[k],M[k+9],u)+p.u*lerp(M[k+3],M[k+12],u)+p.w*lerp(M[k+6],M[k+15],u)
  p.y=lerp(M[k+1],M[k+10],u)+p.u*lerp(M[k+4],M[k+13],u)+p.w*lerp(M[k+7],M[k+16],u)
  p.z=lerp(M[k+2],M[k+11],u)+p.u*lerp(M[k+5],M[k+14],u)+p.w*lerp(M[k+8],M[k+17],u)
 }
 function ringsAt(j,M){
  const row=rings[j]
  let lo=Infinity,hi=-Infinity
  for(let i=0;i<row.live;i++){
   const b=row[i]
   locate(b,M)
   lo=Math.min(lo,b.x-b.r);hi=Math.max(hi,b.x+b.r)
  }
  row.lo=lo;row.hi=hi
 }
 // Distal contact in a precision grip. A circumscribed sphere occupies
 // empty space in front of a rounded nail, especially when two tips
 // approach end-on. Keep the broad pass at the web, but test separating
 // planes of the two measured pads before opposing the final approach.
 const padFrame=new Float64Array(9),coarse={}
 function padPoints(row,T,id){
  const M=row.meta,points=row.pad
  // The two hands have identical vertex order, but slightly different
  // pad widths and a different thumbnail angle.
  const offset=id===2?M.length/2:0
  let at=0
  for(let i=row.first;i<row.live;i++){
   const r=row[i],k=r.i,s=padFrame
   for(let j=0;j<9;j++)s[j]=lerp(T[k+j],T[k+j+9],r.t)
   // Use the same orthonormal frame as makeHandSkin.
   const u=1/Math.hypot(s[3],s[4],s[5])
   s[3]*=u;s[4]*=u;s[5]*=u
   const p=s[6]*s[3]+s[7]*s[4]+s[8]*s[5]
   s[6]-=p*s[3];s[7]-=p*s[4];s[8]-=p*s[5]
   const w=1/Math.hypot(s[6],s[7],s[8])
   for(let j=r.start;j<r.end;j+=7){
    const a=M[offset+j+2],b=M[offset+j+3]*w
    points[at++]=s[0]+a*s[3]+b*s[6]
    points[at++]=s[1]+a*s[4]+b*s[7]
    points[at++]=s[2]+a*s[5]+b*s[8]
   }
  }
  row.used=at
 }
 function extreme(row,x,y,z){
  const p=row.pad
  let peak=-Infinity,id=0
  for(let j=0;j<row.used;j+=3){
   const score=x*p[j]+y*p[j+1]+z*p[j+2]
   if(score>peak){peak=score;id=j}
  }
  return id
 }
 // Gilbert distance iteration. Any positive projection gap is already
 // a certificate for both convex hulls, including the triangles between
 // sampled sections. Stopping early leaves a conservative contact.
 function tipDistance(T,margin,id){
  const A=rings[0],B=rings[4],P=A.pad,Q=B.pad
  padPoints(A,T[0],id);padPoints(B,T[4],id)
  let x=pair.dx,y=pair.dy,z=pair.dz,gap=-Infinity
  for(let k=0;k<11;k++){
   const a=extreme(A,x,y,z),b=extreme(B,-x,-y,-z)
   const u=Q[b]-P[a],v=Q[b+1]-P[a+1],w=Q[b+2]-P[a+2]
   const r=x*x+y*y+z*z
   if(r<1e-9)break
   const dot=x*u+y*v+z*w,l=Math.sqrt(r)
   gap=Math.max(gap,dot/l)
   if(gap>=margin||l-gap<.004)break
   const dx=u-x,dy=v-y,dz=w-z
   const step=clamp((r-dot)/(dx*dx+dy*dy+dz*dz+1e-9),0,1)
   x+=dx*step;y+=dy*step;z+=dz*step
  }
  return gap
 }
 function touchesThumb(T,e,j){
  const margin=.12
  if(!inside(j,4,margin))return false
  const weight=e.arch?.pinch
  if(j!==0||!weight||pair.a.h<38||pair.b.h<17)return true
  const gap=tipDistance(T,margin,e.id)
  const precise=Math.max(0,margin-gap)
  if(precise>=pair.overlap)return true
  pair.overlap=lerp(pair.overlap,precise,weight)
  // A second, proximal contact still has to stop the thumb.
  Object.assign(coarse,pair)
  if(inside(0,4,margin,true)&&pair.overlap>coarse.overlap)return true
  Object.assign(pair,coarse)
  return pair.overlap>.0006
 }
 function inside(i,j,margin,proximal=false){
  const A=rings[i],B=rings[j]
  if(A.hi+margin<B.lo||B.hi+margin<A.lo)return false
  let overlap=.0006
  for(let a=0;a<A.live;a++){
   const v=A[a]
   if(v.x+v.r+margin<B.lo||v.x-v.r-margin>B.hi)continue
   for(let b=0;b<B.live;b++){
    if(proximal&&v.h>=38&&B[b].h>=17)continue
    const w=B[b],r=v.r+w.r+margin,dx=w.x-v.x,dy=w.y-v.y,dz=w.z-v.z
    const q=dx*dx+dy*dy+dz*dz
    if(q>=(r-overlap)*(r-overlap))continue
    const d=Math.sqrt(q)
    if(r-d<=overlap)continue
    overlap=r-d
    pair.a=v;pair.b=w;pair.d=d;pair.dx=dx;pair.dy=dy;pair.dz=dz
   }
  }
  pair.overlap=overlap
  return overlap>.0006
 }
 // Project an inward normal through the flexors in front of the point
 // of contact. At a closed grip a fingertip can touch the palm or thumb
 // while the MCP stays mobile. Keep the uncontacted joints free.
 const gradients=new Float64Array(3)
 function resist(e,j,pt,x,y,z,depth){
  const T=e.tracks[j],chain=e.digits[j],lengths=handBones[j][5]
  const norm=Math.max(.001,Math.hypot(x,y,z))
  x/=norm;y/=norm;z/=norm
  let sum=.65,k=0
  for(let i=0;i<3;i++){
   const m=9*Math.round(k)
   const u=T[m+3],v=T[m+4],w=T[m+5]
   const a=pt.x-T[m],b=pt.y-T[m+1],c=pt.z-T[m+2]
   const turn=(b*w-c*v)*x+(c*u-a*w)*y+(a*v-b*u)*z
   const gradient=k+1<pt.h&&chain[i].bend>0?Math.min(0,turn):0
   gradients[i]=gradient;sum+=gradient*gradient;k+=2*lengths[i]
  }
  if(sum<1)return false
  for(let i=0;i<3;i++)if(gradients[i]<0){
   const link=chain[i]
   link.bend=Math.max(0,link.bend+Math.max(-.097,1.09*depth*gradients[i]/sum))
   link.v=Math.min(0,link.v)
  }
  return true
 }
 function brace(e,j,bend){
  const q=e.arch,r=e.digits[j]
  if(!q||r[0].bend+r[1].bend+r[2].bend<1.85)return
  const pads=q.shape,sign=side(e.id),row=rings[j]
  for(let iter=0;iter<4;iter++){
   let worst=.004,deep=null,dx,dy,dz
   for(let i=row.live-1;i>=0;i--){
    const p=row[i]
    if(p.h<handBones[j][5][0]*2)break
    if(p.y>25)continue
    for(let t=0;t<pads.length;t+=2){
     const a=pads[t].p,b=pads[t+1].p
     const u=sign*(b.u-a.u),v=e.len*(b.k-a.k),w=b.v-a.v
     const x=p.x-a.u*sign,y=p.y-e.len*a.k-(e.a.by-263),z=p.z-a.v
     const h=clamp((x*u+y*v+z*w)/(u*u+v*v+w*w+.01),0,1)
     const l=x-h*u,m=y-h*v,n=z-h*w
     // Only the palmar face is a stop for curling fingers.
     if(n>=0)continue
     const overlap=p.r+pads[t].radius-.32-Math.sqrt(l*l+m*m+n*n)
     if(overlap>worst){worst=overlap;deep=p;dx=l;dy=m;dz=n}
    }
   }
   if(!deep||!resist(e,j,deep,dx,dy,dz,worst))break
   bend(j);ringsAt(j,e.tracks[j])
  }
 }
 // Rotation about the transported MCP normal. The transverse lever
 // shrinks when a finger curls into the palm. Using its full length
 // under-corrects collisions between several tightly folded fingers.
 function lateralLever(q,j,p,T){
  const M=q.mat,k=12*j,u=M[k+2],v=M[k+6],w=1+M[k+10]
  const x=p.x-T[0],y=p.y-T[1],z=p.z-T[2]
  const a=(y*w-z*v)*pair.dx+(z*u-x*w)*pair.dy+(x*v-y*u)*pair.dz
  return a/Math.max(.01,pair.d)
 }
 function fingers(e,bend){
  if(!rings[0].length||!e.digits){bend(4);return}
  const dir=side(e.id),T=e.tracks,limits=rig[e.id]?.limits
  // Keep the same active material length as the external colliders.
  // Rings are sampled every half unit from the corresponding MCP.
  for(let j=0;j<5;j++){
   const row=rings[j],cut=limits?.[j]*2
   let n=row.length
   if(cut)while(n&&row[n-1].h>cut)n--
   row.live=n
  }
  for(let j=0;j<4;j++){ringsAt(j,T[j]);brace(e,j,bend)}
  // Project the nearest pair in the lateral MCP axes. The Jacobian of
  // the contact uses the actual lever to each section. A fingertip can
  // pass above another one, but cannot slide through it when released.
  for(let pass=0;pass<12;pass++){
   let changed=false
   for(let w=0;w<3;w++){
    const i=pass%2?2-w:w,j=i+1
    if(!inside(i,j,.057))continue
    const {a,b,overlap}=pair
    const la=lateralLever(e.arch,i,a,T[i]),lb=lateralLever(e.arch,j,b,T[j])
    const grip=e.pincer?.op.f
    const ma=grip===j?.21:1,mb=grip===i?.21:1
    // A fingertip hooked behind its MCP has a negative lateral arm.
    // Near zero leverage, open the affected flexors rather than
    // forcing the proximal phalanges apart.
    if(Math.min(la,lb)<1.9){
     const {dx,dy,dz}=pair
     if(la<1.9)resist(e,i,a,-dx,-dy,-dz,overlap*.82)
     if(lb<1.9)resist(e,j,b,dx,dy,dz,overlap*.82)
    }
    const advance=overlap*1.08/(la*la*ma+lb*lb*mb+2.5)
    e.digits[i].splay-=dir*clamp(advance*la*ma,-.052,.058)
    e.digits[j].splay+=dir*clamp(advance*lb*mb,-.052,.058)
    bend(i);bend(j);ringsAt(i,T[i]);ringsAt(j,T[j])
    changed=true
   }
   if(!changed)break
  }
  let out=Math.max(0,(e.opposition||0)-.025),swing=Math.max(0,(e.swing||0)-.031)
  const thumb=T[4]
  for(let iter=0;iter<8;iter++){
   bend(4,out,swing)
   ringsAt(4,thumb)
   let peer=0
   while(peer<4&&!touchesThumb(T,e,peer))peer++
   if(peer===4)break
   // Solve opposition and abduction together. Switching discontinuously
   // between the two solutions can throw the thumb across the index.
   const {a,b,d,overlap}=pair,x=a.x,y=a.y,z=a.z
   if((out>.17||swing>.58)&&resist(e,peer,a,x-b.x,y-b.y,z-b.z,overlap)){
    bend(peer);ringsAt(peer,T[peer])
    continue
   }
   bend(4,out+.01,swing);locate(b,thumb)
   const dx=Math.max(0,(Math.hypot(x-b.x,y-b.y,z-b.z)-d)*100)
   bend(4,out,swing+.01);locate(b,thumb)
   const dz=Math.max(0,(Math.hypot(x-b.x,y-b.y,z-b.z)-d)*100)
   const wx=out<.65?.48:0,wz=swing<.79?1:0
   const step=Math.min(.4,1.14*overlap/(.5+wx*dx*dx+wz*dz*dz))
   out+=Math.min(.119,step*wx*dx+(dx+dz<.6?.082:0))
   swing+=Math.min(.114,step*wz*dz)
   out=Math.min(out,.68);swing=Math.min(swing,.82)
   if(iter===7)bend(4,out,swing)
  }
  e.opposition=out;e.swing=swing
 }
 // Resolve radial/ulnar deviation in the palm's anatomical frame.
 // A world-space yaw clamp otherwise treats a hand on its edge as a
 // flat one. The inside radius is shorter on the thumb side. Near
 // neutral there is no angular restriction, and no preferred roll.
 function wristLimit(e,x,y,h,u,v,w,attached,span,dot){
  const xy=Math.hypot(u,v)
  const sn=xy>.001?-u/xy:0,cs=xy>.001?v/xy:1
  const roll=(e.roll||0)+(e.mount||0)
  const cr=Math.cos(roll),sr=Math.sin(roll)
  const a=cs*x+sn*y,b=(xy*h-(cs*y-sn*x)*w)/span
  const dev=(cr*a+sr*b)*side(e.id),normal=cr*b-sr*a
  // The flexion arc is wider than extension. Boundary is an ellipse in
  // angular space. Shoulder, elbow and axial twist retain their stops.
  const lateral=dev>0?.666:.457,flex=normal>0?1.222:1.385
  const t=(dev*dev+normal*normal)
  const limit=t<1e-8?flex:Math.sqrt(t/((dev/lateral)**2+(normal/flex)**2))
  const cap=limit*(attached?1:1.028)*clamp((s.mobility??100)*.01,.81,1.13)
  const angular=e.wristNormal??={x:0,y:0,z:0}
  angular.x=angular.y=angular.z=0
  // Gradient of the elliptical stop along its azimuth. The usual
  // ball-joint gradient only shortens the swing, so a radial limit
  // would also straighten a freely hanging wrist. Parallel transport
  // the transverse correction with the hand, keeping axial roll free.
  if(cap<1.392&&t>.00001&&dot> -Math.cos(cap)){
   const len=Math.sqrt(t),p=dev/len,q=normal/len
   const gain=clamp(Math.acos(-dot)*p*q*limit*limit*
    (1/(flex*flex)-1/(lateral*lateral)),-1.1,1.1)
   const X=gain*(-q*side(e.id)*cr-p*sr),Y=gain*(p*cr-q*side(e.id)*sr)
   angular.x=cs*X+sn*w/span*Y
   angular.y=sn*X-cs*w/span*Y
   angular.z=xy/span*Y
  }
  return Math.min(1.392,cap)
 }
 function hang(c,n){
  const e=c.edges.at(-1),prev=c.edges.at(-2)
  if(!e.palm||!prev)return 13
  const delta=nodeHeight(c.id,n)-nodeHeight(c.id,prev.a)
  const tilt=Math.atan2(delta,Math.max(.01,dist(prev.a,n)))
  const face=Math.cos((e.roll||0)+(e.mount||0))
  // A relaxed hanging wrist experiences a moment from the actual distal
  // mass. As the forearm descends toward vertical the lever disappears.
  // Flexion of all four fingers shortens the gravity arm.
  const motion=footSoft(1,26,n.lift||0)
  const lever=lerp(.259,.541,face*face)*(1-.27*(e.flex||0))
  const slope=clamp(tilt*.73-lever*Math.cos(tilt),-.97,.63)
  const tip=bindHeight(c.id,e.b)-bindHeight(c.id,e.a)-e.len*Math.sin(slope)
  return lerp(13,tip,motion)
 }
 function freeWrist(c,e,prev){
  // On a detached forearm neither end is fixed. Transfer a small angular
  // restoring impulse through all three masses without creating lift.
  const p=prev.a,a=e.a,b=e.b,len=prev.len+e.len
  if(!p.invMass||!a.invMass||!b.invMass||prev.len<10||a.supported||b.supported)return
  const u=prev.len/len,t=1-u
  const dx=lerp(p.x,b.x,u)-a.x,dy=lerp(p.y,b.y,u)-a.y
  const z=nodeHeight(c.id,a),dz=lerp(nodeHeight(c.id,p),nodeHeight(c.id,b),u)-z
  const clearance=z-digitSupport(c,a.x,a.y,z,7)
  const bend=Math.hypot(dx,dy,dz),angle=bend*len/(prev.len*e.len)
  // A relaxed, nearly straight wrist swings without a return motor.
  // Only tension the ligaments beyond the central slack interval.
  const k=footSoft(1,14,clearance)*footSoft(.34,.96,angle)*Math.min(.013,.48/(bend+.0001))
  if(!k)return
  const w=k/(a.invMass+t*t*p.invMass+u*u*b.invMass)
  for(const n of c.nodes){
   if(n!==a&&n!==p&&n!==b)continue
   const f=(n===p?-t:n===b?-u:1)*w*n.invMass
   n.x+=dx*f;n.y+=dy*f;n.lift=Math.max(n.lower??0,n.lift+dz*f)
  }
 }
 // The large wrist / ankle handle pulls the proximal end of a
 // lever. Apply a couple, never a position override. The normal
 // contact and joint limits are projected after this short spring.
 function hinge(e,front){
  const {a,b,id}=e
  const axis=new THREE.Vector3(b.x-a.x,a.y-b.y,nodeHeight(id,b)-nodeHeight(id,a)).normalize()
  const depth=front.clone().addScaledVector(axis,-front.dot(axis))
  const c=rig[id].parts.at(-1),root=c.edges.at(-2)?.a,V=THREE.Vector3
  const parent=root?new V(a.x-root.x,root.y-a.y,nodeHeight(id,a)-nodeHeight(id,root)).normalize():null
  return {e,axis,depth,goal:new V(),root,parent,q:new THREE.Quaternion(),
   start:new V(a.x,-a.y,nodeHeight(id,a)),shaft:new V(),base:new V(),wanted:new V(),
   moment:new V(),direction:new V(),offset:new V(),active:false,reaction:0}
 }
 function steer(h,offset){
  const {e,axis,depth,goal}=h
  // A pull along the projected shaft shortens it in the image.
  // Transfer that component into flexion instead of scaling the bone.
  const t=offset.dot(axis)
  goal.copy(offset).addScaledVector(axis,-t).addScaledVector(depth,.84*t)
  const u=goal.length(),limit=e.palm ? .81 : .47
  h.active=u>.01
  if(!h.active)return
  const angle=limit*Math.tanh(u/(e.len*limit*.56))
  goal.multiplyScalar(-Math.sin(angle)/u).addScaledVector(axis,Math.cos(angle))
 }
 function damp(h){
  if(!h.active)return
  // On a sustained contact the load can alternate between two
  // neighbouring pads. Yield to the shared reaction while pushing
  // into the surface. An outward stroke immediately frees the hinge.
  const {a,b,id,arch}=h.e
  const u=h.shaft.set(b.x-a.x,a.y-b.y,nodeHeight(id,b)-nodeHeight(id,a)).normalize()
  const w=h.moment.copy(h.goal).addScaledVector(u,-h.goal.dot(u))
  let load=0
  for(const r of arch.ray)for(const p of r.touch){
   if(p.depth>0){
    const toward=-w.x*p.x+w.y*p.y-w.z*p.z
    load=Math.max(load,p.depth*footSoft(.01,.13,toward))
   }
  }
  // Keep a small residual compression. Integrating the excess force
  // avoids changing the grip stiffness as the deepest finger changes.
  h.reaction=clamp(h.reaction+.152*(Math.min(.73,load)-.084),0,.5)
  if(w.dot(h.direction)<0)h.reaction=0
  h.direction.copy(w)
  for(const n of [a,b]){
   // Use the velocity that survived the contact projections. In
   // particular, don't accumulate downward speed against the grip.
   n.px=lerp(n.x,n.px,.45)
   n.py=lerp(n.y,n.py,.45)
   n.liftV=.45*(n.lift-(n.prevLift??n.lift))
  }
 }
 function torque(h){
  if(!h.active)return
  const {e,goal,shaft,base,root,parent,q,wanted,moment,offset}=h,{a,b,id}=e
  const z=nodeHeight(id,a)
  shaft.set(b.x-a.x,a.y-b.y,nodeHeight(id,b)-z).normalize()
  wanted.copy(goal)
  let ratio=0
  if(root){
   base.set(a.x-root.x,root.y-a.y,z-nodeHeight(id,root))
   ratio=Math.min(1,e.len/Math.max(.01,base.length()))
   base.normalize()
   // Transport the desired angle with the parent. A swing of the
   // lower leg cannot apply a second impulse about the ankle.
   wanted.applyQuaternion(q.setFromUnitVectors(parent,base))
  }
  moment.crossVectors(shaft,wanted)
  const norm=Math.max(.0001,moment.length())
  const w=root?.invMass||0
  // Include the inertia of the forearm/shin, braced by the user.
  const brace=root ? .32 : .77
  const k=Math.min(.191*e.len,1.68/norm)/(1+5*h.reaction)/(b.invMass+brace*(a.invMass*(1+ratio)**2+w*ratio*ratio))
  const apply=(p,u,t)=>{
   offset.crossVectors(moment,u).multiplyScalar(t*k*p.invMass*(p===b?1:brace))
   p.x+=offset.x;p.y-=offset.y;p.lift=Math.max(p.lower??0,p.lift+offset.z)
  }
  apply(b,shaft,1)
  apply(a,shaft,-1)
  if(root){
   apply(a,base,-ratio)
   if(w)apply(root,base,ratio)
  }
  // Brace against the other side of the palm. A lateral pull close
  // to a stop should not wind the whole arm around the shoulder.
  const limit=e.palm?9:11
  offset.set(a.x-h.start.x,-a.y-h.start.y,nodeHeight(id,a)-h.start.z)
  const t=offset.length()
  if(t>.005){
   const k=Math.min(1.21/t,.083+.18*footSoft(.4*limit,limit,t))
   a.x-=offset.x*k;a.y+=offset.y*k
   a.lift=Math.max(a.lower??0,a.lift-offset.z*k)
  }
 }
 // Damped Jacobian solve in a ray's own flexion plane. The endpoint
 // is a material distance down the picked phalanx, not always the tip.
 // Only hinges upstream of that point have a moment arm. A twist adds
 // a distal bias while a pull back down a straight digit seeds flexion.
 function grasp(c,along,normal,roll){
  const {op,angles,base}=c,{e,f}=op,hand=e.id<3,n=angles.length
  const a=c.ik??=new Float64Array(18)
  const lengths=hand?handBones[f][5]:footBones[e.id][f]
  let far=0
  for(let i=0;i<n;i++){
   const p=lengths[i],b=lengths[i+1]
   const v=hand?0:b[1]-p[1],w=hand?0:b[2]-p[2]
   a[i]=hand?p:Math.hypot(v,w)
   a[3+i]=hand?-handBones[f][6]:Math.atan2(soleD*v-soleC*w,soleC*v+soleD*w)
   far+=a[i]
  }
  const L=Math.max(1,far*op.along)
  let left=L,sum=0,y=0,z=0,claw=0
  for(let i=0;i<n;i++){
   const len=a[i],part=a[i]=clamp(left,0,len)
   const w=footSoft(.015,.32,part/len),angle=(sum+=base[i])+a[3+i]
   y+=part*Math.cos(angle);z+=part*Math.sin(angle)
   a[6+i]=w*(hand?(i===0?.69:i===1?1.15:.79):(i===0?.82:i===1?1:.65))
   claw+=a[6+i];left-=part
  }
  // Forward motion straightens; shortening is also reachable through
  // flexion at the interphalangeal joints. Avoid a singular straight ray.
  const aim=clamp(Math.atan2(normal-Math.min(0,along)*.53,Math.max(L*.31,L+.65*along))*1.63,-1.32,2.1)
  const x=y+clamp(along,-L*1.32,L),h=z+clamp(normal,-L*1.45,L*1.45)
  const farStop=hand?(f===4?1.05:1.39):(f===0?.647:.556)
  for(let i=0;i<n;i++)angles[i]=base[i]+aim*a[6+i]/Math.max(.41,claw)
  for(let pass=0;pass<5;pass++){
   let angle=0,u=0,v=0
   for(let i=0;i<n;i++){
    angle+=angles[i]
    a[9+i]=u;a[12+i]=v
    u+=a[i]*Math.cos(angle+a[3+i]);v+=a[i]*Math.sin(angle+a[3+i])
   }
   let A=.035*L*L+.09,B=0,C=A
   for(let i=0;i<n;i++){
    const da=a[9+i]=u-a[9+i],db=a[12+i]=v-a[12+i],k=a[6+i]
    A+=db*db*k;B-=da*db*k;C+=da*da*k
   }
   const inv=1/(A*C-B*B),dy=(C*(x-u)-B*(h-v))*inv,dz=(A*(h-v)-B*(x-u))*inv
   for(let i=0;i<n;i++){
    const q=a[6+i],step=clamp(q*(a[9+i]*dz-a[12+i]*dy),-.27,.27)
    const tilt=roll*q*(i===0?.53:i===1?.77:.89)
    const low=hand?(i===0?-.485:-.21):i===0?-.702:-.122
    const high=i===0?farStop:hand?(i===1?f===4?1.273:1.62:1.08):i===1?.814:.49
    angles[i]=clamp(angles[i]+step+(pass===4?tilt:0),low,high)
   }
  }
  return Math.max(...angles.map((v,i)=>Math.abs(v-base[i])))
 }
 return {pressure,layout,weights,influence,grasp,hinge,steer,damp,torque,wristLimit,hang,freeWrist,handProfile,fingers,make,sense,mount,hand,foot,load,delta,warp,compose,control,pull}
})()
