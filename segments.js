// Material points use bed coordinates (+Y towards the feet). A carrier
// translates its *own* centre and rotates about it. A second cut changes
// that centre but never changes the map of an existing material point.
function bodyFrame(d,mid){
 const old=d.frame
 if(!old){
  d.frame={q:new THREE.Quaternion(),cy:mid,m:new THREE.Matrix3(),turned:false,
   omega:new THREE.Vector3(),low:0,top:0,still:0,bow:null}
 }else if(old.cy!==mid){
  const h=mid-old.cy,E=old.m.elements
  d.x+=h*E[3];d.y+=h*(E[4]-1);d.z+=h*E[5]
  old.cy=mid
 }
 return d.frame
}
function refreshFrame(d){
 const f=d.frame
 f.q.normalize()
 const {x,y,z,w}=f.q
 f.turned=x*x+y*y+z*z>1e-12
 f.m.set(1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w),
  2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w),
  2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y))
}
function duplicateCarrier(d,mark){
 const next={mark,x:d.x,y:d.y,z:d.z,vx:d.vx,vy:d.vy,vz:d.vz}
 if(d.frame){
  const f=bodyFrame(next,d.frame.cy)
  if(d.frame.bow?.active)f.bow={...copyArc(d.frame.bow),loads:d.frame.bow.loads.map(n=>({...n}))}
  f.q.copy(d.frame.q);f.omega.copy(d.frame.omega)
  refreshFrame(next)
 }
 return next
}
function frameIntervals(){
 const bands=[trunk.upper,...trunk.parts]
 for(let j=0;j<bands.length;j++){
  const d=bands[j],lo=d.mark?.y??(neckJoint.mark?neckLine:12),hi=trunk.cuts[j]?.y??286
  const f=bodyFrame(d,(lo+hi)*.5)
  f.lo=lo;f.hi=hi
  carrierMass(d)
 }
 trunk.bands=bands
}
function limbBase(id){return id<3?trunk.upper:pelvisShift()}
function turned(d){return !!d?.frame?.turned}
// A deliberate turn frees the whole carrier. Otherwise completing a
// second half-turn far from the bed would restore the original drag
// limits in a single tick and pull the pelvis back through the rails.
function movableTorso(){
 return !!(!bedPresent()||trunk.cuts.length||neckJoint.mark||trunk.upper.frame?.released||turned(trunk.upper)||ids.some(i=>rig[i]?.mark))
}
function holdsBody(g){return !!g&&g.c===spine&&(g.n===trunk.upper||!!g.n.mark)}
// Sample a support field along the unloaded material axis. Broad faces
// provide a footprint. Local protrusions (tubes, grips, lips) constrain
// its contact envelope but cannot masquerade as a broad supporting face.
const supportPoint={}
function spineDeck(x,y,z){
 const base=belowBed(x,y,z)?wardFloorZ:mattressZ
 return simulation.fixtures?.deckHeight?.(x,y,z,base)??base
}
// Estimate the support carried by a cross section, not just the point
// under the centre of the spine. Seven parallel strips resolve the
// pressure footprint of an oblique or very narrow supporting face.
// A drop in deck height across an unloaded body generates no moment.
function sectionSupport(d){
 const f=d.frame,m=f.m.elements
 const lo=Math.max(111,f.lo),hi=Math.min(279,f.hi),slope=Math.abs(m[5])
 if(hi-lo<42||slope>=.65)return null
 const plan=f.patch??={}
 const x=314+d.x,y=f.cy+d.y
 const level=(t,u)=>spineDeck(x+m[3]*(t-f.cy)+m[0]*u,y+m[4]*(t-f.cy)+m[1]*u,d.z+m[5]*(t-f.cy)+m[2]*u)
 let coverage=0,centre=0,second=0,base=0,loading=0
 // The transverse extent of a contact pad decreases on a lateral roll.
 const half=22*Math.hypot(m[8],.77*m[2])
 for(let i=-3;i<=3;i++){
  const u=half*i/3,front=level(lo,u),back=level(hi,u),deck=Math.max(front,back)
  if(Math.abs(front-back)<24||d.z-deck>94)continue
  const head=front<back
  let a=lo,b=hi
  for(let j=0;j<13;j++){
   const t=.5*(a+b)
   if((deck-level(t,u)<22)!==head)a=t
   else b=t
  }
  const edge=.5*(a+b),sign=head?-1:1
  const width=head?edge-lo:hi-edge,support=hi-lo-width
  const w=(Math.abs(i)===3?.085:Math.abs(i)===2?.144:Math.abs(i)===1?.174:.194)*
   footSoft(1,19,width)*footSoft(0,4,support)
  const z=d.z+m[5]*(edge-f.cy)+m[2]*u
  // Load comes from the deck and the supported segment. A handle can
  // stop penetration but cannot supply a torque at a distance.
  const padX=x+m[3]*(edge-f.cy)+m[0]*u,padY=y+m[4]*(edge-f.cy)+m[1]*u
  let contact=deck
  const top=simulation.fixtures?.contactHeight
  if(top)for(let k=-7;k<=7;k+=3.5)
   contact=Math.max(contact,top(padX+m[3]*k,padY+m[4]*k,z))
  const load=Math.max(footSoft(10,1,z-deck-28),footSoft(5,-3,z-contact-27))
  coverage+=sign*w;centre+=sign*edge*w;second+=sign*edge*edge*w
  base+=sign*deck*w;loading+=sign*load*w
 }
 if(Math.abs(coverage)<.025)return null
 const edge=centre/coverage,sign=Math.sign(coverage),span=sign<0?edge-lo:hi-edge
 if(edge<=lo||edge>=hi)return null
 base/=coverage
 let support=hi-lo-span
 if(hi===279&&sign<0&&support<50){
  for(let id=5;id<=6;id++){
   const c=rig[id]?.main,thigh=c?.edges[0]
   if(!thigh||thigh.b.by<295||c.gone)continue
   let seat=0
   for(let j=1;j<c.nodes.length;j++){
    const n=c.nodes[j],z=nodeHeight(id,n),gap=z-spineDeck(n.x,n.y,z)
    seat=Math.max(seat,footSoft(95,48,gap)*footSoft(-18,0,gap))
   }
   support+=23*seat*footSoft(290,372,thigh.b.by)*footSoft(50,37,support)
  }
 }
 const spread=Math.sqrt(Math.max(0,second/coverage-edge*edge))
 const share=footSoft(.055,.94,Math.abs(coverage))*footSoft(57,11,spread)*
  footSoft(13,72,span)*footSoft(22,34,support)*footSoft(.65,.26,slope)
 if(share<.0001)return null
 const p=rigidBodyPoint(supportPoint,d,314,edge,0)
 const top=simulation.fixtures?.contactHeight
 let highest=base
 if(top)for(let k=-8;k<=8;k++)highest=Math.max(highest,top(p.x+m[3]*k,p.y+m[4]*k,p.z))
 plan.sign=sign;plan.edge=edge;plan.base=base;plan.height=highest
 plan.span=span;plan.support=support;plan.z=p.z
 plan.weight=share*clamp(loading/coverage,0,1)
 return plan
}
function hanging(d){return !!spineCurve(d)}
function localMount(d){return turned(d)||hanging(d)}
const arcRow={},arcPoint={},arcNormal={},arcQ=new THREE.Quaternion()
// Cross-section centre and unit tangent, in body coordinates. All
// consumers, including the web kernels, interpolate this same table.
const spineTableSize=127*6
function writeSpine(out,k,h){
 for(const r of h.rows){
  out[k++]=r.x;out[k++]=r.v;out[k++]=r.z
  out[k++]=r.tx;out[k++]=r.c;out[k++]=r.tz
 }
}
function arcAt(h,y){
 const i=y-132
 if(i<=0)return h.rows[0]
 if(i>=126)return h.rows[126]
 const j=i|0,k=i-j,r=h.rows[j],s=h.rows[j+1],a=arcRow
 a.y=y;a.x=lerp(r.x,s.x,k);a.v=lerp(r.v,s.v,k);a.z=lerp(r.z,s.z,k)
 a.kx=s.tx-r.tx;a.ky=s.c-r.c;a.kz=s.tz-r.tz
 const x=r.tx+a.kx*k,c=r.c+a.ky*k,z=r.tz+a.kz*k
 const norm=1/Math.sqrt(x*x+c*c+z*z)
 a.tx=x*norm;a.c=c*norm;a.tz=z*norm
 return a
}
function copyArc(h){
 return {...h,rows:h.rows.map(r=>({...r})),rotation:h.rotation?{...h.rotation}:null,
  joints:h.joints?.map(j=>({...j}))}
}
// A free span contributes a bending moment to the same elastic chain.
// Only the component perpendicular to gravity has a lever arm.
function spineMoment(d,beam,plan){
 const f=d.frame
 let h=beam.rotation
 const weight=plan?.weight||0
 if(!h&&weight<.0001)return 0
 const m=f.m.elements,r=Math.hypot(m[2],m[8])||1
 if(!h){
  h=beam.rotation={sign:plan.sign,pivot:plan.edge,angle:0,counter:0,w:0,wc:0,lift:0,extend:0,length:12}
 }
 let moment=0,inertia=0,counter=0,lift=0,extend=0
 if(weight&&plan.sign===h.sign){
  // The centre of pressure lies inside a compliant contact patch.
  const contact=plan.edge+h.sign*10
  let depth=22
  for(let i=1;i<bodyRings.length;i++){
   const a=bodyRings[i-1],b=bodyRings[i]
   if(b[0]<contact)continue
   const t=clamp((contact-a[0])/(b[0]-a[0]),0,1)
   depth=Math.hypot(m[2]*lerp(a[1],b[1],t),m[8]*lerp(a[2],b[2],t))-m[8]*lerp(a[3],b[3],t)
   break
  }
  const rise=clamp(plan.height+depth+1.24-plan.z,0,30)
  const pivot=clamp(plan.edge-h.sign*(13-13*footSoft(0,12,rise)),144,248)
  h.pivot+=clamp((pivot-h.pivot)*.30,-2.4,2.4)
  const span=h.sign<0?h.pivot-132:258-h.pivot
  h.length=Math.min(77,Math.max(12,span))
  // Integrate the weight moment of the unsupported cross sections
  // around the support. Use the current lever arm (it shortens as
  // the torso descends), not a target angle determined by the edge.
  const end=h.sign<0?Math.max(f.lo,111):Math.min(f.hi,279)
  const width=h.sign*(end-h.pivot)/10
  let lever=0
  for(let j=0;j<10;j++){
   const t=(j+.5)*width,y=h.pivot+h.sign*t
   const a=h.angle*Math.min(1,t/h.length)
   const dx=width*Math.min(1,t/h.length)*(r*Math.cos(a)-h.sign*m[5]*Math.sin(a))
   // Relative masses from the local section area.
   let i=1
   while(i+1<bodyRings.length&&bodyRings[i][0]<y)i++
   const p=bodyRings[i-1],q=bodyRings[i],b=clamp((y-p[0])/(q[0]-p[0]),0,1)
   const mass=width*lerp(p[1]*p[2],q[1]*q[2],b)/(21*770)
   moment+=mass*(lever+.5*dx)
   const arm=t<h.length?.5*t*t/h.length:t-.5*h.length
   inertia+=mass*arm*arm
   lever+=dx
  }
  moment*=-fallSpeed(0)*weight
  const supported=Math.max(0,100-span)
  counter=weight*Math.min(.377,rise/Math.max(30,supported))
  // Carry any remaining slope along the sacrum before lifting the
  // support. Its rigid socket extends 20 units past the lumbar curve,
  // and the fading angular blend contributes another 13 units.
  const extra=Math.max(0,weight*rise-counter*supported)
  if(h.sign<0&&counter>.001)extend=clamp(extra/(33*counter),0,1)
  lift=extra-13*counter*extend
 }
 // A second support (e.g. the cabinet under the shoulders) arrests
 // the bend. Its last vertical contact projection is measurable before
 // the next gravity step. Convert it to an angular stop at the lever
 // arm rather than repeatedly driving the carrier back into the shelf.
 const pushing=moment&&grab?.n!==d?h.reaction:0
 if(pushing>.018&&h.angle>.025){
  const lever=Math.max(26,(h.sign<0?h.pivot-128:278-h.pivot)-h.length*.48)
  h.limit=Math.max(.02,h.angle-Math.min(.084,pushing/lever))
  h.w=Math.min(0,h.w);h.clear=0
 }else if(h.limit!=null){
  // Small release steps at rest suppress chatter. Open up promptly
  // when the furniture moves out of reach.
  h.limit+=Math.min(.032,.00031*1.24**Math.min(23,h.clear++))
  if(h.limit>=1.24||grab?.n===d||!moment)h.limit=null
 }
 h.lastZ=d.z
 // Store angular velocity independently of the rigid carrier. Losing
 // support unloads the flexure without transferring a spin impulse.
 h.lift+=clamp((lift-h.lift)*.245,-1.8,1.8)
 h.extend+=(extend-h.extend)*.25
 // A damped torsion spring resolves the loaded mode. Only the
 // equilibrium is constrained, so the angular velocity is continuous
 // when a new support is intercepted or released.
 const stiffness=1590/h.length
 const equilibrium=clamp(moment/stiffness,0,Math.min(h.limit??1.24,1.24,h.length*.019))
 const response=clamp(stiffness/(.082*inertia+stiffness*12),.049,.081)
 h.w=clamp((h.w+(equilibrium-h.angle)*response)*.675,-.046,.051)
 h.wc=clamp((h.wc+(counter-h.counter)*.118)*.59,-.029,.029)
 h.angle=clamp(h.angle+h.w,0,1.29)
 h.counter=clamp(h.counter+h.wc,0,.44)
 if(!moment&&h.angle+h.counter<.0003&&h.lift<.006)beam.rotation=null
 return moment?weight:0
}
// Resolve the lower envelope of the deformed cross sections against
// the same support geometry from which we sampled the distributed load.
const supportProbe={}
// The anterior bearing pads are independent of the rigid rib ellipse.
// Their central displacement is shared with the oblique arm contacts.
function frontBearing(out,d,side,y,curved=false){
 const pad=bodyTissue.patches[side].pad
 const k=footSoft(132,148,y)*footSoft(172,156,y)
 const x=314+(side?18:-18)+k*pad.x
 const z=36-4*Math.abs((y-152)/15)+k*pad.bearing
 return (curved?bodyPoint:rigidBodyPoint)(out,d,x,y+k*pad.y,z)
}
// Paired posterior contact pads sit to either side of the spine. The
// central ellipses alone underestimate their depth by up to ten units.
const sacralPads=[[203,5,20,19],[220,7,22,24],[235,16,26,27],[252,20,33,30],
 [260,21,36,32],[268,21,35,33],[276,21,32,34],[286,21,30,35],[299,25,32,36],[306,25,31,36]]
function resolveSpineContacts(d,h){
 const top=simulation.fixtures?.contactHeight
 if(!top)return
 const f=d.frame,m=f.m.elements
 const lo=Math.max(101,f.lo),hi=f.hi
 let depth=0
 for(let i=1;i<bodyRings.length;i++){
  const a=bodyRings[i-1],b=bodyRings[i]
  if(b[0]<lo||a[0]>hi)continue
  const end=Math.min(hi,b[0])
  for(let y=Math.max(a[0],lo);y<=end;y+=2){
   const k=(y-a[0])/(b[0]-a[0]),w=lerp(a[1],b[1],k),r=lerp(a[2],b[2],k),z=lerp(a[3],b[3],k)
   const dx=w*m[2],dz=r*m[8],scale=1/Math.hypot(dx,dz)
   for(let j=-4;j<=4;j++){
    const t=j*.1875,u=Math.sqrt(1-t*t)
    const p=bodyPoint(supportProbe,d,314+w*(dz*t-dx*u)*scale,y,z-r*(dz*u+dx*t)*scale)
    if(p.z>d.z+12||p.z<d.z-60)continue
    const height=top(p.x,p.y,p.z+28)
    if(height>p.z)depth=Math.max(depth,height-p.z)
   }
  }
 }
 if(m[8]<-.1&&lo<165&&hi>134){
  for(let y=Math.max(134,lo);y<=Math.min(164,hi);y+=3)for(let side=0;side<2;side++){
   const p=frontBearing(supportProbe,d,side,y,true)
   depth=Math.max(depth,top(p.x,p.y,p.z+28)-p.z)
  }
 }
 if(m[8]>.12&&hi>203){
  const outfit=dressFit(s.outfit),supportEnd=hi===286?306:hi
  for(let i=1;i<sacralPads.length;i++){
   const a=sacralPads[i-1],b=sacralPads[i]
   if(a[0]>supportEnd||b[0]<lo)continue
   const end=Math.min(supportEnd,b[0])
   for(let y=Math.max(a[0],lo);y<=end;y+=2){
    const k=(y-a[0])/(b[0]-a[0]),dx=lerp(a[1],b[1],k)
    const z=outfit.skirt?lerp(a[3],b[3],k):lerp(a[2],b[2],k)+(outfit.down<3?1.6:0)
    for(let side=-1;side<=1;side+=2){
     const p=bodyPoint(supportProbe,d,314+side*dx,y,-z)
     if(p.z>d.z+12||p.z<d.z-60)continue
     depth=Math.max(depth,top(p.x,p.y,p.z+28)-p.z)
    }
   }
  }
 }
 if(depth>.075){
  const up=depth/Math.hypot(m[2],m[8])
  h.lift+=up
  if(h.rotation)h.rotation.lift+=up
  for(const r of h.rows){r.u-=up;r.x-=up*h.nx;r.z-=up*h.nz}
 }
}
function arcMap(out,h,a,x,y,z){
 // Shortest rotation from the rest axis to the tangent. Using the
 // tangent directly avoids a roll discontinuity at zero curvature.
 const r=a.tx*x+a.tz*z,b=y-a.y,t=b-r/(1+a.c)
 out.x=x+a.x+a.tx*t;out.y=a.v+a.c*b-r;out.z=z+a.z+a.tz*t
 return out
}
function arcDirection(out,h,a,x,y,z,inverse=false){
 const r=a.tx*x+a.tz*z,t=(inverse?-y:y)-r/(1+a.c)
 out.x=x+a.tx*t;out.y=a.c*y+(inverse?r:-r);out.z=z+a.tz*t
 return out
}
function undoArc(out,h,socketY){
 const x=out.x-314,y=out.y,z=out.z
 let a
 if(socketY!=null)a=arcAt(h,socketY)
 else{
  // Closest point on the inextensible axis. The derivative includes
  // curvature so inner and outer skin pick the same material section.
  let guess=y,lo=132,hi=258
  for(let j=0;j<28;j++){
   a=arcAt(h,guess)
   const dx=x-a.x,t=y-a.v,dz=z-a.z,along=dx*a.tx+t*a.c+dz*a.tz
   if(Math.abs(along)<1e-9||a.y===132&&along<=0||a.y===258&&along>=0)break
   if(along>0)lo=a.y
   else hi=a.y
   guess=a.y+along/Math.max(.15,1-(dx*a.kx+t*a.ky+dz*a.kz))
   if(guess<lo)guess=lo===132?lo:(lo+hi)*.5
   else if(guess>hi)guess=hi===258?hi:(lo+hi)*.5
  }
 }
 arcDirection(out,h,a,x-a.x,y-a.v,z-a.z,true)
 out.x+=314;out.y+=a.y
}
function orientSection(out,d,y){
 const h=spineCurve(d)
 if(h){
  const a=arcAt(h,y),c=Math.sqrt(.5*(1+a.c)),s=.5/c
  out.premultiply(arcQ.set(a.tz*s,0,-a.tx*s,c))
 }
 if(turned(d))out.premultiply(d.frame.q)
}
// Shoulder, lumbar and pelvic rows share a single moving frame. The
// grip constrains a material point independently of the mass centre.
function articulated(d){return !!(d?.frame?.turned||d?.frame?.bow?.active)}
// The same arc map drives the cross-sections, attachment points and hit
// tests on any support. In the body frame only transverse acceleration
// bends the spine. The axial component is carried by its fixed length.
const spineProbe={},spineWorld={}
// Compliance between shoulder girdle, ribs, floating ribs, lumbar spine
// and sacrum. Each joint integrates two angular DOFs. A broad attachment
// distributes a joint's rotation over adjacent cross-sections.
const vertebralCompliance=[.074,.127,.215,.26,.222,.102]
const vertebralShear=[.198,.189,.166,.145,.148,.193]
const vertebralBend=[0,.191,.152,.115,.111,.165,0]
// Relative area of the material station, shared by all carriers.
function spineSample(i){
 const y=132+i*21
 let k=1
 while(k+1<bodyRings.length&&bodyRings[k][0]<y)k++
 const p=bodyRings[k-1],q=bodyRings[k],t=(y-p[0])/(q[0]-p[0])
 return {y,u:0,v:0,room:0,mass:lerp(p[1]*p[2],q[1]*q[2],t)/770}
}
function flexFrame(){
 return {active:false,nx:0,nz:-1,angle:0,counter:0,pivot:195,lift:0,
  rows:Array.from({length:127},(_,i)=>({y:132+i,u:0,v:132+i,s:0,c:1,x:0,z:0,tx:0,tz:0,kx:0,ky:0,kz:0})),
  loads:Array.from({length:7},(_,i)=>spineSample(i)),
  joints:vertebralCompliance.map((give,i)=>({y:142.5+i*21,give,x:0,z:0,vx:0,vz:0})),
  turning:false,travel:0}
}
function spineCurve(d){
 const f=d?.frame
 return f?.bow?.active?f.bow:null
}
function sectionGap(d,h,y){
 const rows=bodyRings
 let i=1
 while(i+1<rows.length&&y>rows[i][0])i++
 const a=rows[i-1],b=rows[i],k=clamp((y-a[0])/(b[0]-a[0]),0,1)
 const w=lerp(a[1],b[1],k),r=lerp(a[2],b[2],k),z=lerp(a[3],b[3],k)
 const dx=w*h.nx,dz=r*h.nz,inv=1/Math.max(.001,Math.hypot(dx,dz))
 const x=314+w*dx*inv,depth=z+r*dz*inv
 const p=rigidBodyPoint(spineWorld,d,x,y,depth)
 let bottom=spineDeck(p.x,p.y,p.z)
 // Resolve a finite contact pad across the load direction as well.
 // A side passing over an edge can still bear weight on its other half.
 for(let j=1;j<=3;j++){
  const t=.21*j,extra=Math.min(26,(w+r)*.5)*(1-Math.sqrt(1-t*t))
  const side=w*dz*inv*t,up=-r*dx*inv*t,m=d.frame.m.elements
  const ax=side*m[0]+up*m[6],ay=side*m[1]+up*m[7]
  bottom=Math.max(bottom,spineDeck(p.x+ax,p.y+ay,p.z)-extra,
    spineDeck(p.x-ax,p.y-ay,p.z)-extra)
 }
 // The broad hip and the two shoulder pads extend below the central
 // ellipses. The fitted rest pose already includes mattress compression.
 const extra=footSoft(226,259,y)*Math.max(0,-h.nz)*5.6+
  footSoft(172,140,y)*Math.max(0,-h.nz)*2.3+footSoft(159,136,y)*Math.abs(h.nx)*3
 let gap=p.z-bottom-extra-.96
 if(h.nz>.1&&y>=134&&y<=164){
  for(let side=0;side<2;side++){
   const u=frontBearing(supportProbe,d,side,y)
   gap=Math.min(gap,u.z-spineDeck(u.x,u.y,u.z))
  }
 }
 if(!turned(d)&&bottom>wardFloorZ)gap=Math.min(gap,d.z-bottom+mattressZ)
 return Math.max(0,gap)
}
function upperGap(d,carrying){
 // Reserve the clearance already used by the dangling neck. Otherwise
 // the thoracic bend takes it all and pins the head to its rest angle.
 const pose=headPose(true,!carrying),pt=spineProbe
 let gap=Infinity
 for(const q of neckJoint.volume.points){
  placeHeadPoint(pt,pose,q.u,q.v,q.h)
  const w=rigidBodyPoint(spineWorld,d,pt.x-d.x,pt.y-d.y,pt.z-d.z)
  const pillow=bedPresent()?1.97*footSoft(118,68,Math.abs(w.x-314))*footSoft(83,34,Math.abs(w.y-65)):0
  const z=skullSeatZ(w.x,w.y,w.z,q.radius)+pillow
  gap=Math.min(gap,w.z-z)
 }
 return Math.max(0,gap)
}
// Integrate the slope of a quadratic spline as a unit tangent. Even a
// halfway grip between samples stays fixed and the two socket frames
// follow the end tangents. No stretch or shear is added at the waist.
function buildFlex(h,origin,pin,head,hip){
 const a=h.loads,rows=h.rows
 let up=(a[1].u-a[0].u)/21,down=(a[6].u-a[5].u)/21
 // A waist settling between two supports must not use the entire
 // contact-to-waist slope to lever the skull or the hips off the floor.
 up=Math.min(up,0)
 down=Math.max(down,0)
 up=Math.max(up,(a[0].u-head)/86)
 down=Math.min(down,(hip-a[6].u)/39)
 if(pin===132)up=0
 if(pin===258)down=0
 const start=a[1].u-42*up,end=a[5].u+42*down
 let u=a[0].u,v=132,last=null
 for(let i=0;i<127;i++){
  const r=rows[i],idx=Math.round(i/21),t=i/21-idx+.5
  const mid=a[idx].u,left=idx?a[idx-1].u:start,right=idx<6?a[idx+1].u:end
  const s=clamp(lerp(mid-left,right-mid,t)/21,-.58,.58)
  r.s=s;r.c=Math.sqrt(1-s*s)
  if(last){
   u+=.5*(last.s+r.s);v+=.5*(last.c+r.c)
  }
  r.u=u;r.v=v
  last=r
 }
 // Recover the solved endpoint separation after smoothing the
 // tangents. A sub-unit rounding error at the hip otherwise scales
 // the entire spine on first contact, bouncing the opposite shoulder.
 const error=a[6].u-rows[126].u
 if(Math.abs(error)>1e-6){
  for(let i=0;i<127;i++){
   const r=rows[i],t=i/126
   r.s+=error*t*(1-t)*(6*126/(126**2-1))
   r.c=Math.sqrt(1-r.s*r.s)
   if(i){
    const p=rows[i-1]
    r.u=p.u+.5*(p.s+r.s);r.v=p.v+.5*(p.c+r.c)
   }
  }
 }
 const k=clamp(origin-132,0,126),index=Math.min(k|0,125),t=k-index
 const x=pin!=null?lerp(rows[index].u,rows[index+1].u,t):0
 const y=lerp(rows[index].v,rows[index+1].v,t)-origin
 // Solved displacements are relative to the projected grip. Account
 // for its sub-link offset on the next contact iteration.
 h.offset=x
 let scale=1
 for(let i=0;i<7;i++){
  const q=rows[21*i],room=a[i].room
  if(q.u-x>room+.4)scale=Math.min(scale,(room+.4)/(q.u-x))
 }
 const dz=rows[0].u-x-83*rows[0].s
 if(dz>head+.15)scale=Math.min(scale,(head+.15)/dz)
 const leg=rows[126].u-x+32*rows[126].s
 if(leg>hip+.3)scale=Math.min(scale,(hip+.3)/leg)
 for(let i=0;i<127;i++){
  const r=rows[i]
  r.u=(r.u-x)*scale;r.v-=y
  if(scale<1){r.s*=scale;r.c=Math.sqrt(1-r.s*r.s)}
 }
 if(scale<1){
  const j=Math.round(origin-132)
  for(let dir=-1;dir<=1;dir+=2)for(let i=j+dir;i>=0&&i<127;i+=dir){
   const r=rows[i],q=rows[i-dir];r.v=q.v+.5*dir*(r.c+q.c)
  }
 }
 h.angle=rows[0].s;h.counter=rows[126].s;h.pivot=origin;h.lift=rows[63].u
 // Integrate both the local shear and the rotation due to distributed
 // weight as one unit tangent. The whole mesh uses these same rows.
 const mode=h.rotation
 if(mode){
  const d=mode.sign,j=d<0?126:0
  let u=rows[j].u-mode.lift,v=rows[j].v,last=null
  for(let i=j;i>=0&&i<=126;i+=d){
   const r=rows[i],t=d*(r.y-mode.pivot)
   const turn=mode.angle*clamp(t/mode.length,0,1)
   const reaction=mode.counter*footSoft(0,-26,t)*lerp(mode.extend,1,footSoft(0,26,Math.abs(i-j)))
   const angle=clamp(Math.asin(r.s)+d*(turn-reaction),-1.29,1.29)
   r.c=Math.cos(angle);r.s=Math.sin(angle)
   if(last){
    u+=d*.5*(last.s+r.s);v+=d*.5*(last.c+r.c)
   }
   r.u=u;r.v=v;last=r
  }
  h.angle=mode.angle;h.counter=mode.counter;h.pivot=mode.pivot;h.lift=mode.lift
 }
 h.vertical=h.nx===0
 for(const r of rows){
  r.tx=h.nx*r.s;r.tz=h.nz*r.s
  r.x=h.nx*r.u;r.z=h.nz*r.u
 }
}
// Implicit transverse dynamics on the material centreline. Unit timestep
// matches integrateTrunk. The two elastic terms are first differences
// (shear) and second differences (bending), not a prescribed deflection.
// Projecting each iterate onto the free clearance also gives the support
// reactions. Reuse the seven rows for the entire lifetime of the carrier.
function loadSpine(h,lo,hi,pin,gravity,carry){
 const a=h.loads,step=21
 const anchor=pin==null?-1:(pin-132)/step
 const offset=pin==null?0:h.offset||0
 for(let i=0;i<7;i++){
  const q=a[i],span=Math.min(hi+10.5,q.y+10.5)-Math.max(lo-10.5,q.y-10.5)
  const mass=clamp(span/step,0,1)
  const dist=pin==null?1:Math.abs(i-anchor)
  // A grip divides a link into two shorter elastic spans. As the grip
  // crosses a sample its compliance tends continuously to zero.
  const l=vertebralShear[i-1]||0,r=vertebralShear[i]||0
  const b=vertebralBend[i],prev=vertebralBend[i-1]||0,next=vertebralBend[i+1]||0
  const hold=dist<1?(anchor>i?r:l||r)*(1-dist)/Math.max(.0001,dist):0
  q.prev=q.u*carry
  q.u=Math.min(q.room+offset,q.prev)
  q.inertia=mass*(q.prev+(gravity?.82:.53)*carry*q.v+gravity)
  q.diag=mass+.006+hold+l+r+4*b+prev+next
  q.left=l+2*(b+prev);q.right=r+2*(b+next)
 }
 for(let pass=0;pass<12;pass++){
  for(let j=0;j<7;j++){
   const i=pass%2?6-j:j,q=a[i]
   let b=q.inertia
   if(i>0)b+=q.left*a[i-1].u
   if(i<6)b+=q.right*a[i+1].u
   if(i>1)b-=vertebralBend[i-1]*a[i-2].u
   if(i<5)b-=vertebralBend[i+1]*a[i+2].u
   q.u=clamp(b/q.diag,0,q.room+offset)
  }
 }
}
// A support resists compression at its own material station. Multiple
// contacts in a tick must survive until the next dynamics solve.
function spineBearing(d,y){
 const i=clamp(Math.round((y-132)/21),0,6)
 d.frame.bearings|=1<<i
}
// A localized reaction splits the spine into two loaded spans. Integrate
// the weight of each free cross section about the intervening joints.
// Project the current lever onto the horizontal plane so the torque
// decreases as the free end swings down. A support takes up its share.
function spineTorques(d,h,lo,hi,pin,g,weight){
 const m=d.frame.m.elements,loads=h.loads
 let free=0
 for(let i=0;i<7;i++){
  const q=loads[i],r=h.rows[i*21]
  const part=clamp((Math.min(q.y+10.5,hi+10.5)-Math.max(q.y-10.5,lo-10.5))/21,0,1)
  const room=footSoft(0,17,q.room*g)
  const head=i===0&&d===trunk.upper&&!neckJoint.mark
  const hip=i===6&&d.frame.hi>=279
  q.weight=room*part*(q.mass+(head?.9:hip?.57:0))
  const tilt=h.active?g*r.c+m[5]*(r.tx*h.nx+r.tz*h.nz):g
  q.arm=(h.active?g*r.v+m[5]*(r.x*h.nx+r.z*h.nz):g*q.y)+(head?-27:hip?10:0)*tilt
  free+=part*room
 }
 // Split the same load between transverse shear and joint rotation.
 const share=.72*clamp(free*21/(hi-lo+21),0,1)
 for(let k=0;k<6;k++){
  const j=h.joints[k],r=h.rows[21*k+10]
  const pivot=h.active?g*(r.v+.5*r.c)+m[5]*((r.x+.5*r.tx)*h.nx+(r.z+.5*r.tz)*h.nz):g*j.y
  let upper=0,lower=0
  for(let i=0;i<7;i++){
   const q=loads[i]
   if(i<=k)upper+=q.weight*(pivot-q.arm)
   else lower+=q.weight*(q.arm-pivot)
  }
  const moment=lerp(upper,lower,footSoft(-12,12,j.y-pin))
  // Progressive resistance at the end of the angular range keeps a
  // long loaded span from folding at the station nearest the hand.
  j.moment=.735*Math.tanh(moment*weight*share/98)
 }
 return share
}
// Integrate bending moments in anatomical axes. The axial component of
// a force cannot lengthen the spine. Weight in free flight produces no
// torque. When the pelvis is supported, the upper mass has a lever arm
// even on a nearly upright trunk with no support under the rib cage.
function jointLoads(d,h,pin,lo,hi,held,grounded,nearest,head,hip,loaded,seated){
 const f=d.frame,m=f.m.elements
 const ax=d.vx-(h.vx||0),ay=d.vy-(h.vy||0)
 h.vx=d.vx;h.vy=d.vy
 let x=0,z=0,origin=pin,point=null
 if(pin!=null){
  // Inertial lag when moving a grip across the surface. Friction
  // decreases continuously as the sections leave the ground.
  const drag=.042+.138*footSoft(21,0,nearest)
  const dx=-.36*ax-drag*d.vx,dy=-.36*ay-drag*d.vy
  x=m[0]*dx+m[1]*dy;z=m[6]*dx+m[7]*dy
 }else{
  const support=grounded?1:f.support||0
  const action=simulation.postures?.active
  const tone=d===trunk.upper?action?.tone||0:0
  const stand=footSoft(.70,.97,-m[5])*support*(1-.7*tone)
  if(stand&&f.hi>=252){
   origin=hi
   x=-m[2]*stand;z=-m[8]*stand
  }
  // A taut mounted limb transmits force through its socket. The
  // unsatisfied part of the pull dies away as the limb yields.
  const arm=grab?.c?.id<3,edge=grab?.edge
  if(edge&&!grab.c.free&&d===limbBase(grab.c.id)&&support){
   const k=grab.k??0,dx=grab.x-lerp(edge.a.x,edge.b.x,k),dy=grab.y-lerp(edge.a.y,edge.b.y,k)
   const force=footSoft(10,46,Math.hypot(dx,dy))*.0042*support
   if(force){
    point=arm?lo:hi;origin=arm?hi:lo
    x+=clamp((m[0]*dx+m[1]*dy)*force,-.4,.4)
    z+=clamp((m[6]*dx+m[7]*dy)*force,-.4,.4)
   }
  }else if(d===trunk.upper&&!neckJoint.mark&&support&&(grab?.n===spine.head||grab?.n===spine.neck)){
   point=lo;origin=hi
   x+=(spine.neck.x-314)*.017*support
  }
 }
 const inward=x*h.nx+z*h.nz
 if(inward>0&&Math.abs(m[5])<.75&&origin!=null){
  // A point grip against a supporting face cannot store an arbitrarily
  // large angular impulse. Keep the component along the contact plane.
  const free=origin>195?head:hip
  const limit=free/(origin>195?126:91)
  if(inward>limit){
   x-=h.nx*(inward-limit);z-=h.nz*(inward-limit)
  }
 }
 if(!loaded&&!h.turning&&Math.abs(x)+Math.abs(z)<.0004){h.travel=0;return false}
 // Joint compliance is lower in extension and lateral flexion.
 // A bounded force drives damped springs, never a prescribed pose.
 const mobility=clamp((s.mobility??100)*.01,.78,1.12)
 const norm=Math.hypot(x,z),gain=mobility*Math.tanh(norm)/(norm||1)
 x*=gain*.74;z*=gain*(z<0?.62:1.08)
 const target=pin??(norm>.0004?origin:null)??h.anchor??clamp(f.cy,lo,hi)
 const anchor=h.anchor=h.turning?clamp(h.anchor+clamp(target-h.anchor,-5,5),lo,hi):target
 let travel=0,peak=0
 for(const j of h.joints){
  const span=footSoft(-6,12,j.y-lo)*footSoft(-6,12,hi-j.y)
  let leverage
  if(point!=null){
   const length=Math.max(1,Math.abs(anchor-point))
   const arm=(point-j.y)*Math.sign(point-anchor)
   leverage=clamp(arm/length*2.35,0,1.42)*footSoft(length+9,length-12,arm)
  }else{
   // Distributed weight gives a quadratic moment about the joint.
   const free=lerp(j.y-lo,hi-j.y,footSoft(-12,12,j.y-anchor))
   leverage=Math.min(1.36,free*free/4100)
  }
  const amount=j.give*leverage*span
  const gravity=loaded?j.give*span*j.moment*mobility:0
  const driving=held&&norm>.001
  // In flight the long spans have to accelerate about their own
  // inertia. Restoring them at the rate of a driven grip can bounce
  // the head off the floor even before the pelvis has landed.
  const flight=!held&&!grounded
  const stiffness=flight?.015+.005*(1-j.give/.26):(driving?.149:.067)+.022*(1-j.give/.26)
  const damping=grounded?.64:driving?.71:.668
  j.vx=(j.vx+(x*amount+gravity*h.nx-j.x)*stiffness)*damping
  j.vz=(j.vz+(z*amount+gravity*h.nz-j.z)*stiffness)*damping
  j.x+=j.vx;j.z+=j.vz
  if(seated){
   // A closed contact across the whole span absorbs the remaining
   // compressive mode. Retain all motion parallel to the surface.
   const u=h.nx*j.x+h.nz*j.z,v=h.nx*j.vx+h.nz*j.vz
   if(u>0){
    j.x-=u*h.nx;j.z-=u*h.nz
    j.vx-=v*h.nx;j.vz-=v*h.nz
   }
  }
  travel+=Math.abs(j.vx)+Math.abs(j.vz)
  peak+=Math.abs(j.x)+Math.abs(j.z)
 }
 h.travel=travel
 h.turning=peak+travel>.00026
 if(!h.turning)for(const j of h.joints)j.x=j.z=j.vx=j.vz=0
 return h.turning
}
// Integrate the two joint axes together with the support flexure. We
// interpolate angle, then integrate a unit tangent, so bending in two
// directions never stretches the axis or rolls the transverse rings.
function articulateSpine(h,head,hip,g){
 const {rows,joints,anchor}=h
 let sx=0,sz=0
 for(const j of joints){
  const k=footSoft(j.y-19,j.y+19,anchor)
  sx-=j.x*k;sz-=j.z*k
 }
 const ref=arcAt(h,anchor),px=ref.x,py=ref.v,pz=ref.z
 let X=0,Y=0,Z=0,prev=null,rx=0,rz=0
 for(const r of rows){
  const a=r.s?Math.asin(r.s)/r.s:1
  let x=sx+r.tx*a,z=sz+r.tz*a
  for(const j of joints){
   if(j.y>=r.y+19)break
   const w=footSoft(j.y-19,j.y+19,r.y)
   x+=w*j.x;z+=w*j.z
  }
  // Bound the local strain on the inside of the curve, including a
  // side pull combined with a heavily loaded forward bend.
  if(prev){
   const dx=x-rx,dz=z-rz
   const strain=(dx*56)**2+(dz*46)**2
   if(strain>1){
    const t=1/Math.sqrt(strain)
    x=rx+dx*t;z=rz+dz*t
   }
  }
  rx=x;rz=z
  const angle=Math.sqrt(x*x+z*z),limit=Math.min(1.32,angle)
  const k=angle>0?Math.sin(limit)/angle:1
  r.tx=x*k;r.tz=z*k;r.c=Math.cos(limit)
  if(prev){
   X+=.5*(prev.tx+r.tx);Y+=.5*(prev.c+r.c);Z+=.5*(prev.tz+r.tz)
  }
  r.x=X;r.v=Y;r.z=Z
  prev=r
 }
 arcAt(h,anchor)
 const dx=px-ref.x,dy=py-ref.v,dz=pz-ref.z
 h.vertical=false
 for(const r of rows){r.x+=dx;r.v+=dy;r.z+=dz}
 if(g<.38)return
 // Limit only the additional normal displacement. The two axes share
 // one unit tangent, so re-integrate its longitudinal component after
 // clipping, leaving all tangential displacement intact.
 const {nx,nz}=h
 let scale=1
 for(let i=0;i<=6;i++){
  const r=rows[i*21],extension=i===0?-83:i===6?39:0
  const room=(i===0?head:i===6?hip:h.loads[i].room)+.22
  const u=r.u+extension*r.s
  const delta=(r.x+extension*r.tx)*nx+(r.z+extension*r.tz)*nz-u
  if(delta>.001&&u+delta>room)scale=Math.min(scale,Math.max(0,room-u)/delta)
 }
 if(scale<1){
  let x=0,v=0,z=0,last
  for(const r of rows){
   const drift=(1-scale)*(r.s-r.tx*nx-r.tz*nz)
   r.tx+=drift*nx;r.tz+=drift*nz
   const norm=r.tx*r.tx+r.tz*r.tz
   if(norm>.946){
    const k=Math.sqrt(.946/norm)
    r.tx*=k;r.tz*=k
   }
   r.c=Math.sqrt(1-Math.min(.946,norm))
   if(last){
    x+=.5*(last.tx+r.tx);v+=.5*(last.c+r.c);z+=.5*(last.tz+r.tz)
   }
   r.x=x;r.v=v;r.z=z;last=r
  }
  const q=arcAt(h,anchor),dx=px-q.x,dy=py-q.v,dz=pz-q.z
  for(const r of rows){r.x+=dx;r.v+=dy;r.z+=dz}
 }
}
function advanceBow(d,held){
 const f=d.frame
 const bearings=f.bearings||0
 f.bearings=0
 if(f.bow)f.bow.projected=false
 const patch=sectionSupport(d)
 const m=f.m.elements,g=Math.hypot(m[2],m[8])
 const lo=clamp(f.lo,132,258),hi=clamp(f.hi,132,258),span=hi-lo
 // Only a localized grab supplies a point reaction. A translation of
 // the entire rig has no concentrated force at its centre of mass.
 const grip=held?grab.pad?.y??grab.axialY:simulation.anchors?.body?simulation.anchors.axial(d):null
 const pin=grip==null?null:clamp(grip,lo,hi)
 const grounded=f.grounded||bearings!==0
 if(span<8){f.bow=null;return}
 if(!f.bow&&pin==null&&!grounded&&!patch&&!f.support)return
 const h=f.bow??=flexFrame()
 // When gravity is axial a horizontal acceleration can still bend either axis.
 const nx=g>.0001?-m[2]/g:h.nx,nz=g>.0001?-m[8]/g:h.nz
 const carry=nx*h.nx+nz*h.nz
 h.nx=nx;h.nz=nz
 // At a suspended grip only the material held beyond the grip is
 // unloaded. The grip itself is already constrained by loadSpine.
 if(patch&&pin!=null){
  const lever=patch.sign*(pin-patch.edge)
  patch.weight*=footSoft(24,-26,lever)*footSoft(7,1,patch.z-patch.base-28)
 }
 const momentShare=spineMoment(d,h,patch)
 const a=h.loads
 const head=g<.003?0:(d===trunk.upper&&!neckJoint.mark?upperGap(d,pin!=null||h.turning):sectionGap(d,h,Math.max(109,f.lo)))/g
 const hip=g<.003?0:sectionGap(d,h,Math.min(279,f.hi))/g
 let clear=0,nearest=Infinity
 for(let i=0;i<7;i++){
  const q=a[i],y=clamp(q.y,lo,hi)
  q.room=g<.003?0:sectionGap(d,h,y)/g
  if(bearings&(1<<i))q.room=Math.min(q.room,Math.max(0,q.u-(h.offset||0)))
  if(i===0)q.room=Math.min(q.room,head)
  if(i===6)q.room=Math.min(q.room,hip)
  clear=Math.max(clear,q.room);nearest=Math.min(nearest,q.room)
 }
 // A freely falling carrier and its contents accelerate together.
 // A change of grip speed alters apparent weight in its moving frame.
 const dv=held?clamp(d.vz-(h.speed??d.vz),fallSpeed(0),.78):0
 h.speed=d.vz
 const load=pin!=null?1:grounded?footSoft(15,1,nearest):0
 const weight=load*(-fallSpeed(0)+dv)*(1-momentShare)
 const share=pin!=null&&weight>0&&g>.003&&clear>.001?spineTorques(d,h,lo,hi,pin,g,weight):0
 const seated=clear<.0001&&!h.rotation
 const turning=jointLoads(d,h,pin,lo,hi,held,grounded,nearest,head,hip,share,seated&&grounded&&g>.38)
 if(seated){
  h.active=false;h.offset=0;h.speed=d.vz
  for(const q of a)q.u=q.v=0
  if(!turning){h.bend=0;return}
 }
 loadSpine(h,lo,hi,pin,weight*g*(1-share),carry)
 // Curvature and shear bounds are in material space. Only reduce
 // excess deflection; never push another row through its support.
 for(let pass=0;pass<6;pass++){
  a[1].u=Math.min(a[1].u,a[0].u+3.1)
  a[5].u=Math.min(a[5].u,a[6].u+3.1)
  for(let j=0;j<7;j++){
   const i=pass&1?6-j:j,q=a[i]
   if(i)q.u=Math.min(q.u,a[i-1].u+11.8)
   if(i<6)q.u=Math.min(q.u,a[i+1].u+11.8)
   if(!i||i===6)continue
   const p=a[i-1],r=a[i+1],diff=p.u+r.u-2*q.u
   if(diff< -4.35)q.u-=(-4.35-diff)*.5
   else if(diff>4.35){
    const over=diff-4.35,k=over/Math.max(.001,p.u+r.u)
    p.u*=1-k;r.u*=1-k
   }
  }
 }
 let active=0
 for(const q of a){
  q.v=q.u>=q.room+(pin==null?0:h.offset||0)?0:clamp(q.u-q.prev,-6.7,5.4)
  active=Math.max(active,q.u+Math.abs(q.v))
 }
 if(active<.0008&&!h.rotation&&!turning){h.active=false;h.bend=0;h.offset=0;return}
 h.active=true
 buildFlex(h,pin??clamp(f.cy,lo,hi),pin,head,hip)
 if(turning)articulateSpine(h,head,hip,g)
 const first=h.rows[0],last=h.rows[126]
 h.bend=Math.acos(clamp(first.tx*last.tx+first.c*last.c+first.tz*last.tz,-1,1))
 if(g>.1&&((patch&&patch.weight>.001)||bearings||h.rotation)){resolveSpineContacts(d,h);h.projected=true}
}
function bodyPoint(out,d,x,y,z){
 const h=spineCurve(d)
 if(h){
  arcMap(out,h,arcAt(h,y),x-314,y,z)
  x=out.x+314;y=out.y;z=out.z
 }
 return rigidBodyPoint(out,d,x,y,z)
}
function rigidBodyPoint(out,d,x,y,z){
 const f=d.frame
 if(f?.turned){
  const e=f.m.elements,u=x-314,v=y-f.cy
  out.x=314+d.x+e[0]*u+e[3]*v+e[6]*z
  out.y=f.cy+d.y+e[1]*u+e[4]*v+e[7]*z
  out.z=d.z+e[2]*u+e[5]*v+e[8]*z
 }else{out.x=x+d.x;out.y=y+d.y;out.z=z+d.z}
 return out
}
function bodyVector(out,d,x,y,z,inverse=false,rowY){
 const h=rowY==null?null:spineCurve(d)
 if(h&&!inverse){
  arcDirection(out,h,arcAt(h,rowY),x,y,z)
  x=out.x;y=out.y;z=out.z
 }
 const e=d.frame?.m.elements
 if(!e||!d.frame.turned){out.x=x;out.y=y;out.z=z}
 else if(inverse){
  out.x=e[0]*x+e[1]*y+e[2]*z
  out.y=e[3]*x+e[4]*y+e[5]*z
  out.z=e[6]*x+e[7]*y+e[8]*z
 }else{
  out.x=e[0]*x+e[3]*y+e[6]*z
  out.y=e[1]*x+e[4]*y+e[7]*z
  out.z=e[2]*x+e[5]*y+e[8]*z
 }
 if(h&&inverse)arcDirection(out,h,arcAt(h,rowY),out.x,out.y,out.z,true)
 return out
}
function undoBody(out,d,x,y,z,socketY){
 const cy=d.frame?.cy||0
 bodyVector(out,d,x-d.x-314,y-d.y-cy,z-d.z,true)
 out.x+=314;out.y+=cy
 const h=spineCurve(d)
 if(h)undoArc(out,h,socketY)
 return out
}
// Long vessels, the inner lining and the rib cage span more than one
// frame. Keep their independent source buffers intact for the anatomy
// view and for detached pieces. Only the live bent copy follows the arc.
const curvedInterior=new WeakMap()
function unbendInterior(mesh){
 const pool=curvedInterior.get(mesh)
 if(pool&&mesh.geometry===pool.shape)mesh.geometry=pool.source
}
// Dispose the bent position/normal buffers with the corresponding
// source slice, while preserving the uncurved geometry for other views.
function discardInterior(mesh){
 const pool=curvedInterior.get(mesh)
 if(!pool)return
 unbendInterior(mesh)
 pool.shape.dispose();curvedInterior.delete(mesh)
}
function interiorPoint(mesh,p){
 const pool=curvedInterior.get(mesh)
 if(!pool||mesh.geometry!==pool.shape)return p
 p.applyMatrix4(pool.carried)
 p.x+=314;undoArc(p,pool.h);p.x-=314
 return p.applyMatrix4(pool.inverse)
}
function curveInterior(mesh,d,x,y,z,bend){
 unbendInterior(mesh)
 const h=spineCurve(d)
 if(!h)return
 const source=mesh.geometry,attr=source.attributes
 let pool=curvedInterior.get(mesh)
 if(pool?.source!==source){
  if(pool)discardInterior(mesh)
  const shape=new THREE.BufferGeometry()
  shape.setIndex(source.index)
  for(const name in attr){
   const a=attr[name]
   shape.setAttribute(name,(name==='position'||name==='normal')?a.clone():a)
  }
  pool={source,shape,local:new THREE.Matrix4(),inverse:new THREE.Matrix4(),
   carried:new THREE.Matrix4(),back:new THREE.Matrix4(),na:new THREE.Matrix3(),nb:new THREE.Matrix3(),
   centre:new THREE.Vector3(),q:new THREE.Quaternion(),probe:new THREE.Vector3()}
  curvedInterior.set(mesh,pool)
 }
 const {local,inverse,carried,back,na,nb,centre,q,probe,shape}=pool
 pool.h=h
 local.compose(centre.set(x-314,y,z),mesh.quaternion,mesh.scale)
 // All coordinates here are carrier-local. A rigid move does not
 // require bending every vertex again. Compare all 127 spline rows,
 // including the end tangents used when extrapolating to long bones.
 if(simulation.webBudget){
  const cache=pool.spline??={rows:new Float64Array(spineTableSize),matrix:new Float64Array(16)}
  let same=cache.p===attr.position.version&&cache.n===attr.normal?.version
  if(same)for(let j=0;j<16;j++)if(cache.matrix[j]!==local.elements[j]){same=false;break}
  if(same){
   let j=0
   for(const r of h.rows)if(cache.rows[j++]!==r.x||cache.rows[j++]!==r.v||cache.rows[j++]!==r.z||
    cache.rows[j++]!==r.tx||cache.rows[j++]!==r.c||cache.rows[j++]!==r.tz){same=false;break}
  }
  if(same){
   mesh.geometry=shape
   if(simulation.profile)simulation.profile.cacheOrgans++
   return
  }
  cache.matrix.set(local.elements);cache.p=attr.position.version;cache.n=attr.normal?.version
  writeSpine(cache.rows,0,h)
 }
 inverse.copy(local).invert()
 arcMap(centre,h,arcAt(h,y),x-314,y,z)
 q.copy(mesh.quaternion)
 const a=arcAt(h,y),c=Math.sqrt(.5*(1+a.c)),s=.5/c
 q.premultiply(arcQ.set(a.tz*s,0,-a.tx*s,c))
 carried.compose(centre,q,mesh.scale)
 back.copy(carried).invert()
 na.getNormalMatrix(local);nb.getNormalMatrix(back)
 const P=shape.attributes.position,N=shape.attributes.normal
 if(simulation.profile){
  simulation.profile.bentMeshes++;simulation.profile.bentVertices+=P.count
 }
 const accelerated=simulation.webBudget&&bend?.(pool)
 if(!accelerated)for(let i=0;i<P.count;i++){
  probe.fromBufferAttribute(attr.position,i).applyMatrix4(local)
  const r=arcAt(h,probe.y)
  arcMap(probe,h,r,probe.x,probe.y,probe.z).applyMatrix4(back)
  P.setXYZ(i,probe.x,probe.y,probe.z)
  if(N){
   probe.fromBufferAttribute(attr.normal,i).applyMatrix3(na)
   arcDirection(probe,h,r,probe.x,probe.y,probe.z).applyMatrix3(nb).normalize()
   N.setXYZ(i,probe.x,probe.y,probe.z)
  }
 }
 P.needsUpdate=true
 if(N)N.needsUpdate=true
 if(!accelerated)shape.boundingSphere=null
 shape.boundingBox=null
 mesh.geometry=shape
}
function poseInsideMesh(mesh,d,x,y,z,bend){
 curveInterior(mesh,d,x,y,z,bend)
 bodyPoint(mesh.position,d,x,y,z)
 orientSection(mesh.quaternion,d,y)
}
// Store the actual surface pick relative to the rotation centre. This
// keeps even an eccentric grip under the fingers while the block rolls.
function startBodyTurn(g,camera){
 const freeHead=g.n===spine.head&&neckJoint.mark
 if(!freeHead&&!holdsBody(g))return
 const d=g.n,V=THREE.Vector3
 const pose=freeHead?headPose():null
 if(freeHead)orientHead(d,pose)
 else if(!d.frame)frameIntervals()
 const f=d.frame
 const x=pose?pose.x:314+d.x,y=pose?pose.y:f.cy+d.y
 const point=g.world||new V(x,-y,d.z)
 const pin=new V(point.x-x,-point.y-y,point.z-d.z)
 const basis=(x,y,z)=>{
  const v=new V(x,y,z).applyQuaternion(camera.quaternion)
  v.y=-v.y
  return v.normalize()
 }
 g.bodyTurn={pin,local:pin.clone().applyQuaternion(f.q.clone().invert()),goal:f.q.clone(),
  axis:basis(0,0,1),across:basis(1,0,0),up:basis(0,1,0),delta:new THREE.Quaternion(),temp:new V()}
 if(!freeHead&&g.world){
  const t=g.bodyTurn
  // Remember the material point under the finger, including its
  // distance from the axis. A new pick can start on an already bent
  // surface and the new anchor may be far from the previous one.
  t.material=undoBody(new V(),d,point.x,-point.y,point.z)
  t.offset=new V()
 }
}
// pinCorrection accounts for rigid rotation. This is only the change
// in that same pick relative to the carrier due to elastic bending.
function followSpineGrip(d,t){
 const p=t.material,u=t.offset,v=t.temp
 bodyPoint(v,d,p.x,p.y,p.z)
 v.set(314+d.x-v.x,d.frame.cy+d.y-v.y,d.z-v.z)
 const beforeX=u.x,beforeY=u.y,beforeZ=u.z
 u.copy(t.local).applyQuaternion(d.frame.q).add(v)
 // Apply the differential once. Retain contact limits and leave the
 // carrier's velocity to the drag spring rather than the skin.
 d.x=clamp(d.x+u.x-beforeX,-carrierRange,carrierRange)
 d.y=clamp(d.y+u.y-beforeY,313-carrierRange-d.frame.cy,313+carrierRange-d.frame.cy)
 d.z=clamp(d.z+u.z-beforeZ,d.frame.restZ,Math.max(wardCeilingZ,d.frame.restZ))
}
function turnBodyGrip(g,angle,axis='axis'){
 const t=g.bodyTurn
 if(!t||!angle)return
 if(g.n===trunk.upper)g.n.frame.released=true
 t.goal.premultiply(t.delta.setFromAxisAngle(t[axis],angle)).normalize()
 g.roll=(g.roll||0)+angle;g.twisting=true
}
function pinCorrection(g){
 const t=g.bodyTurn
 if(!t)return
 const error=t.temp.copy(t.local).applyQuaternion(t.goal).sub(t.pin)
 g.x-=error.x;g.y-=error.y;g.height-=error.z
}
// Angular impulses are integrated in world space. Only the last bit of
// momentum survives release, never an unconsumed full pointer movement.
const spinDelta=new THREE.Quaternion(),spinV=new THREE.Vector3()
// The body rotates about a material origin, not necessarily its centre of
// mass. Integrate the profile of the surviving piece and include the skull
// only while it is attached. Keep both the lever and inertia local to it.
function carrierMass(d){
 const f=d.frame,skull=d===trunk.upper&&!neckJoint.mark
 let mass=0,y=0,z=0,yy=0,xx=0
 function add(weight,row,depth,width,height){
  mass+=weight;y+=weight*row;z+=weight*depth
  yy+=weight*(row*row+height*height*.2)
  xx+=weight*(width*width+height*height)*.22
 }
 for(let i=1;i<bodyRings.length;i++){
  const a=bodyRings[i-1],b=bodyRings[i]
  const l=Math.max(f.lo,a[0]),h=Math.min(f.hi,b[0])
  if(h<=l)continue
  const row=(l+h)/2,t=(row-a[0])/(b[0]-a[0])
  const w=lerp(a[1],b[1],t),r=lerp(a[2],b[2],t)
  add((h-l)*w*r,row,lerp(a[3],b[3],t),w,r)
 }
 if(skull)add(28600,58,14,31,32)
 f.centerY=mass?y/mass:f.cy;f.centerZ=mass?z/mass:0
 f.axial=Math.max(270,yy/Math.max(1,mass)-f.centerY**2)
 f.radial=Math.max(250,xx/Math.max(1,mass))
 f.count=0;f.skullFloor=-Infinity;f.trunkFloor=-Infinity
}
// Stack contact planes in the carrier's translation coordinate. A new,
// higher contact (e.g. a trolley under the head) unloads earlier ones.
function noteBearing(f,x,y,height){
 const a=f.supports??=new Float64Array(1536)
 const k=f.count||0
 if(k+3>a.length)return
 a[k]=x;a[k+1]=y;a[k+2]=height;f.count=k+3
}
function fixtureBearing(d,hit,skull){
 const f=d.frame,{a,b,r}=hit.a
 const k=clamp((hit.k-a.k)/(b.k-a.k||1),0,1)
 const x=lerp(a.x,b.x,k)-hit.x*r,y=lerp(a.y,b.y,k)-hit.y*r
 noteBearing(f,x,y,d.z)
 if(skull)f.skullFloor=Math.max(f.skullFloor??-Infinity,d.z)
 else f.trunkFloor=Math.max(f.trunkFloor??-Infinity,d.z)
 f.grounded=true
}
// Find the closest point of the loaded support polygon to the centre of
// mass. Min/max X,Y alone can make an oblique line look like a rectangle.
// Project onto successive supporting segments without sorting the points.
function bearingMoment(d){
 const f=d.frame,p=f.supports,m=f.m.elements
 if(!f.count||!f.grounded)return false
 const center=bodyPoint(supportPoint,d,314,f.centerY,f.centerZ)
 const cx=center.x,cy=center.y
 let n=0,u=0,v=0,best=Infinity
 for(let j=0;j<f.count;j+=3){
  if(p[j+2]<d.z-1.08)continue
  const x=p[j]-cx,y=p[j+1]-cy,r=x*x+y*y
  if(r<best){u=x;v=y;best=r}
  p[n++]=x;p[n++]=y
 }
 f.count=0
 if(!n)return false
 for(let i=0;i<12&&best>1;i++){
  let min=best,a=u,b=v
  for(let j=0;j<n;j+=2){
   const dot=u*p[j]+v*p[j+1]
   if(dot<min){min=dot;a=p[j];b=p[j+1]}
  }
  if(best-min<.08)break
  a-=u;b-=v
  const t=clamp((best-min)/(a*a+b*b||1),0,1)
  u+=a*t;v+=b*t;best=u*u+v*v
 }
 const slack=2.65,r=Math.sqrt(best)
 f.loadX=f.loadY=0
 if(r<=slack)return false
 const k=1-slack/r
 f.loadX=u*k;f.loadY=v*k
 // Resolve the gravitational moment along and across the long axis.
 // Parallel-axis terms keep a tip contact from accelerating like a wheel.
 const along=m[3]*f.loadX+m[4]*f.loadY
 const pull=-fallSpeed(0),parallel=pull/(f.axial+best),side=pull/(f.radial+best)
 const dx=f.loadX*side+m[3]*along*(parallel-side)
 const dy=f.loadY*side+m[4]*along*(parallel-side)
 f.omega.x+=dy;f.omega.y-=dx
 return true
}

function advanceBodyTurn(d,held){
 const f=d.frame
 if(!f)return
 const guided=d===trunk.upper&&simulation.postures?.active
 const w=f.omega,q=f.q,goal=held?grab.bodyTurn?.goal:guided?.q
 const tone=!held&&guided?.tone||0
 const mode=f.bow?.rotation
 if(mode)mode.reaction=held||mode.lastZ==null?0:d.z-mode.lastZ
 if(goal){
  spinDelta.copy(q).invert().premultiply(goal)
  const n=Math.hypot(spinDelta.x,spinDelta.y,spinDelta.z)
  const angle=2*Math.atan2(n,Math.abs(spinDelta.w))*Math.sign(spinDelta.w||1)
  const k=clamp(angle,-.58,.58)/Math.max(n,1e-8)
  // A toppled trunk cannot right itself with a torque about its
  // centre. Limit the balance response to a loaded, viable stance.
  const brace=(f.grounded?1:f.support||0)*footSoft(.38,.83,-f.m.elements[5])
  const power=lerp(.248,.024*brace,tone)
  w.multiplyScalar(lerp(.46,.92-.21*brace,tone))
  // Gravity and a finite righting moment compete about the loaded
  // footprint. There is no righting torque without a support.
  if(tone&&f.grounded&&f.count&&!f.bow?.rotation)bearingMoment(d)
  w.addScaledVector(spinV.set(spinDelta.x,spinDelta.y,spinDelta.z),power*k)
 }else{
  // Angular momentum in flight, rolling friction at contact. A reaction
  // through an off-centre contact patch tips the fragment onto its side.
  // Multiple close samples span a support patch, not a single pivot.
  w.multiplyScalar(f.grounded?(f.still?.37:.69):.88)
  // A cut face balanced on a narrow end hoop has an off-centre
  // reaction even at exactly zero initial rotation. Start the roll
  // there; subsequent torques use the measured support footprint.
  if(!held&&f.grounded&&d.z>=-38&&d.z<46&&Math.abs(d.x)<105&&f.m.elements[4]>.64&&movableTorso()){
   const slip=f.hi+d.y<29?-1:f.lo+d.y>577?1:0
   if(slip&&!(sectionSupport(d)?.weight>.075)){
    if(!f.turned)w.x-=slip*.022
    // The centre also travels around the rounded rim. A rotation
    // about the centre alone would lower the cut face through the bar.
    d.vy+=slip*1.68
   }
  }
  if(!held&&f.grounded&&f.count&&!f.bow?.rotation){
   if(bearingMoment(d))f.still=0
   else f.still++
  }
 }
 if(held||!f.grounded)f.still=0
 const speed=w.length()
 if(speed<.000013){
  w.set(0,0,0)
  if(goal&&!tone){q.copy(goal);refreshFrame(d)}
  return
 }
 const step=Math.min(.17,speed)
 spinV.copy(w).multiplyScalar(1/speed)
 q.premultiply(spinDelta.setFromAxisAngle(spinV,step))
 refreshFrame(d)
}
// Profile samples for the bed, the rim and the room floor. The narrow
// contact layer is compliant. A rotated corner must not pass through
// the mattress merely because its centre is still over the side rail.
const bodyRings=[[101,12,14,6],[114,32,16,1],[126,48,20,-1],[141,37,26,4],[154,36,27,5],
 [171,33,20,2],[195,30,18,1],[216,34,21,0],[234,42,24,0],[252,46,26,-1],[269,49,26,-2],[286,46,25,-2]]
const bedSample={},headSeat={}
// Ground reactions travel back up a joint chain. The root of a mounted
// thigh has zero inverse mass in solveChain, so applying them to the legs
// alone pushes both knees out of the way of a falling pelvis.
const loadHip={},seatPoint={}
// A knee folded under the trunk can run out of downward travel as
// the pelvis descends. Project the flexion stop onto the actual
// support under the knee. The lever then carries a reaction into the
// pelvis, and the ordinary bearing moment can roll the trunk off it.
const socketVector={},socketStop={}
function flexedHipBearing(d,floor){
 const f=d.frame
 if(f.hi!==286||!localMount(d))return floor
 for(let id=5;id<=6;id++){
  const c=rig[id]?.main,e=c?.edges[0]
  if(!e||c.gone||c.free||e.len<36)continue
  const {a,b,len}=e
  const knee=nodeHeight(id,b)
  const v=bodyVector(socketVector,d,b.x-a.x,b.y-a.y,knee-nodeHeight(id,a),true,278)
  if(v.y>=0||!hipCone(socketStop,d,id,v,len,true)||socketStop.z>=0)continue
  const hip=bodyPoint(loadHip,d,a.bx,a.by,bindHeight(id,a))
  // Sample the whole shaft. A knee may already be over an edge
  // while the fleshy mid-thigh still transmits the reaction.
  for(const span of e.deckGroup.spans){
   if(!span.r)continue
   const t=span.b.k
   if(t*len<32)continue
   const x=lerp(hip.x,b.x,t),y=lerp(hip.y,b.y,t),z=lerp(hip.z,knee,t)
   const deck=spineDeck(x,y,z)
   const height=Math.min(d.z+4.5,deck+span.r-(hip.z-d.z)-t*socketStop.z)
   if(height<floor-1.08||height<d.z-12)continue
   if(height>floor+1.08)f.count=0
   noteBearing(f,x,y,height)
   floor=Math.max(floor,height)
  }
 }
 return floor
}
function legBearing(d,c,floor){
 const f=d.frame,{id,nodes}=c
 const [a,b,h]=nodes,[thigh,shin,foot]=c.edges
 const pad=c.bearing??={grip:0}
 pad.grip=0;pad.seated=pad.layer=pad.shin=pad.sole=pad.lap=false
 if(c.free||c.gone||!h||!shin.deckGroup||!thigh.deckGroup)return floor
 const hip=bodyPoint(loadHip,d,a.bx,a.by,bindHeight(id,a))
 const knee=nodeHeight(id,b),ankle=nodeHeight(id,h)
 // Read the last solved surfaces, but sample the deck again. A disappearing
 // bed, a pulled foot or a gap under a shin must immediately drop the load.
 let shank=Infinity,sole=Infinity,lap=Infinity,rear=Infinity
 for(let i=0;i<3;i++){
  const g=c.edges[i]?.deckGroup
  if(!g||g.off)continue
  let gap=Infinity
  for(const span of g.spans){
   if(!span.r||span.kind==='digit')continue
   const {a,b,r}=span
   const z=Math.min(a.z-r-spineDeck(a.x,a.y,a.z),b.z-r-spineDeck(b.x,b.y,b.z))
   gap=Math.min(gap,z)
   if(i===1&&a.k>.7||i===2&&(span.kind==='ankle'||span.kind==='heel'))rear=Math.min(rear,z)
  }
  if(!i)lap=gap
  else if(i===1)shank=gap
  else{
   sole=gap
   // The fitted sole can be several centimetres below the bare heel.
   // Read the actual pads even if the ankle capsule clears the deck.
   const pads=g.e.foot
   if(pads&&pads.deck===bedPresent()&&g.z0<=4)sole=Math.min(sole,Math.min(...pads.gaps))
  }
 }
 const grounded=shank<4.8,toes=sole<2.6
 const held=grab?.c===c||grab?.n===d
 const deck=spineDeck(hip.x,hip.y,hip.z)
 pad.seated=!held&&hip.z-deck<35&&hip.z-deck>16
 if(!grounded&&!toes&&lap>2.6&&!pad.seated)return floor
 const l=thigh.len,r=shin.len
 const dx=b.x-hip.x,dy=b.y-hip.y,ex=h.x-b.x,ey=h.y-b.y
 const za=hip.z-knee,zb=knee-ankle
 const column=za/l,vertical=zb/r
 const fold=(dx*ex+dy*ey+za*zb)/(l*r)
 const weight=footSoft(4,0,Math.min(shank,sole,lap))
 if(!held)f.support=Math.max(f.support,weight)
 pad.grip=held?0:weight
 pad.shin=grounded;pad.sole=toes;pad.lap=lap<2.6
 if(pad.seated&&lap<8&&knee<hip.z+8){pad.lap=true;pad.grip=1}
 pad.press=0;pad.pillar=0
 let high=-Infinity
 // A folded knee has a minimum hip-to-ankle separation set by the
 // thickness of the thigh and calf at the flexion stop. Resolve only
 // its upward component, allowing a leg to slide away to either side.
 if(fold<-.72&&hip.z>ankle&&(grounded||toes)){
  const stop=maxKneeFlex()-.038
  const width=l*l+r*r+2*l*r*Math.cos(stop)
  const gap=width-(dx+ex)**2-(dy+ey)**2
  if(gap>0){
   const rise=Math.sqrt(gap)
   high=ankle+rise*footSoft(.31,.67,rise/Math.sqrt(width))-Math.max(0,rear)
   pad.press=weight*footSoft(11,1,hip.z-high)
  }
 }
 // Compression through a nearly upright femur, or two stacked bones.
 // Beyond the friction cone the knee can buckle under the same load.
 if(column>.84){
  let z=-Infinity
  if(grounded)z=knee
  if(toes&&vertical>.84&&fold>.88){
   // A contact within the detection margin may still have air below
   // it. Deduct that clearance before propagating the reaction.
   z=Math.max(z,ankle-Math.max(0,sole)+Math.sqrt(Math.max(0,r*r-ex*ex-ey*ey)))
   pad.pillar=weight*footSoft(.88,.97,fold)
  }
  if(z>-Infinity)high=Math.max(high,z+Math.sqrt(Math.max(0,l*l-dx*dx-dy*dy)))
 }
 // A thigh lying on a supported shin adds the knee to the base of
 // support when its other end is seated. It cannot carry the pelvis
 // across a gap on its own.
 if((grounded||pad.lap)&&Math.abs(column)<.38&&hip.z>=knee&&d.z-floor<3.5)
  noteBearing(f,b.x,b.y,floor)
 if(high===-Infinity)return floor
 const height=d.z+Math.min(.12,high-hip.z)
 if(height>=floor-3.5){
  if(height>floor+3.5)f.count=0
  if(grounded){
   const dx=ex/r,dy=ey/r
   noteBearing(f,b.x-12*dx,b.y-12*dy,height)
   noteBearing(f,b.x+ex*.65,b.y+ey*.65,height)
  }
  if(toes){
   noteBearing(f,h.x,h.y,height)
   const tip=nodes[3]
   if(tip)noteBearing(f,lerp(h.x,tip.x,.78),lerp(h.y,tip.y,.78),height)
  }
 }
 return Math.max(floor,height)
}
// The last torso ring ends at the femur sockets. The tissue below
// those sockets is a pair of rounded pads. Project the ellipsoids in
// the direction of gravity, with a finite footprint under compression.
function pelvicBearing(d,floor){
 const f=d.frame,m=f.m.elements
 const motor=simulation.postures?.active
 if(f.hi!==286||m[5]>=-.28||motor&&motor.tone<.35)return floor
 const rx=20,ry=23.4,rz=18.2
 const r=Math.hypot(m[2]*rx,m[5]*ry,m[8]*rz)
 for(let id=5;id<=6;id++){
  const p=bodyPoint(seatPoint,d,314+side(id)*20-m[2]*rx*rx/r,284-m[5]*ry*ry/r,-6-m[8]*rz*rz/r)
  const height=spineDeck(p.x,p.y,p.z+5)+d.z-p.z
  f.support=Math.max(f.support,footSoft(4,0,d.z-height))
  if(height>=floor-1.08){
   if(height>floor+1.08)f.count=0
   for(let j=0;j<4;j++){
    const x=p.x+(j===0?10:j===1?-10:0),y=p.y+(j===2?13:j===3?-13:0)
    const z=spineDeck(x,y,p.z+5)+d.z-p.z
    if(z>=height-1.08)noteBearing(f,x,y,height)
   }
   floor=Math.max(floor,height)
  }
  const c=rig[id]?.main
  if(c)floor=legBearing(d,c,floor)
 }
 const a=rig[5]?.main,b=rig[6]?.main
 if(a?.bearing?.seated&&b?.bearing?.seated){
  const dz=nodeHeight(5,a.nodes[1])-nodeHeight(6,b.nodes[1])
  if(Math.abs(dz)>21){
   const high=dz>0?a:b,low=dz>0?b:a
   if(low.bearing.lap||low.bearing.shin)high.bearing.layer=true
  }
 }
 // Compliance at a loaded pad spreads pressure across nearby supports.
 for(let j=2;j<f.count;j+=3)if(f.supports[j]>=floor-3.5)f.supports[j]=floor
 return floor
}
function carrierBounds(d){
 const f=d.frame,E=f.m.elements
 let floor=-Infinity,top=-Infinity,base=Infinity,x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity
 f.count=0;f.skullFloor=-Infinity;f.support=0
 function sample(x,y,z,r=0,side=-1){
  const p=side<0?rigidBodyPoint(bedSample,d,x,y,z):frontBearing(bedSample,d,side,y)
  const over=overEdge(p.x,p.y)
  const surf=r>0?skullSeatZ(p.x,p.y,p.z,r)-r:over<0&&d.z>-64?mattressZ:wardFloorZ
  const bottom=p.z-d.z-r
  const depth=surf-bottom
  if(depth>floor+1.08)f.count=0
  if(depth>=floor-1.08)noteBearing(f,p.x,p.y,depth)
  if(r>0)f.skullFloor=Math.max(f.skullFloor,depth)
  floor=Math.max(floor,depth)
  top=Math.max(top,p.z-d.z+r);base=Math.min(base,bottom)
  x0=Math.min(x0,p.x-r);x1=Math.max(x1,p.x+r)
  y0=Math.min(y0,p.y-r);y1=Math.max(y1,p.y+r)
 }
 const first=Math.max(101,f.lo),last=f.hi
 for(let i=1;i<bodyRings.length;i++){
  const a=bodyRings[i-1],b=bodyRings[i]
  if(b[0]<first||a[0]>last)continue
  const lo=Math.max(first,a[0]),hi=Math.min(last,b[0])
  for(let y=lo;y<=hi;y+=Math.max(1,hi-lo)){
   const k=(y-a[0])/(b[0]-a[0])
   const w=lerp(a[1],b[1],k),z=lerp(a[3],b[3],k),h=lerp(a[2],b[2],k)
   const dz=Math.hypot(E[2]*w,E[8]*h)
   if(dz>.00001)sample(314-E[2]*w*w/dz,y,z-E[8]*h*h/dz)
   for(let j=0;j<16;j++)sample(314+w*Math.cos(j*Math.PI/8),y,z+h*Math.sin(j*Math.PI/8))
   // The shoulder pads have a posterior contact surface of their
   // own, even where the central rib ellipse is much narrower.
   if(y>=121&&y<=148)for(const sign of [-1,1])sample(314+sign*28,y,-25.94+Math.abs(y-132)*.073)
   if(y>=249&&y<=271)for(const sign of [-1,1])sample(314+sign*11,y,25.35)
   if(y>=136&&y<=163)for(let side=0;side<2;side++)sample(0,y,0,0,side)
  }
 }
 floor=pelvicBearing(d,floor)
 floor=flexedHipBearing(d,floor)
 f.trunkFloor=floor
 if(d===trunk.upper&&!neckJoint.mark){
  const pose=headPose(true)
  for(const p of neckJoint.volume.points){
   placeHeadPoint(headSeat,pose,p.u,p.v,p.h)
   sample(headSeat.x-d.x,headSeat.y-d.y,headSeat.z-d.z,p.radius)
  }
 }
 Object.assign(f,{top,low:base,x0,x1,y0,y1,floor})
 return floor
}

// A forearm hanging below the bed can straddle its outline. Blend
// compression out at the edge and below the contact layer. Pulling
// every vertex inside the outline to mattress height tore the wrist.
function armCushion(x,y,z){
 if(z>=-24||z<=-51)return z
 const w=footSoft(-51,-32,z)*footSoft(0,-9,overEdge(x,y))
 return lerp(z,-24-5*Math.tanh((-24-z)/5),w)
}
// The front pressure guides transfer load to the springs, but the
// lowest point can move between guides as the lower pole rolls. Resolve
// the remaining clearance against the actual sheet after the turn.
function makeChestContact(P,N,region,scanned,count,rest){
 const points=[]
 for(let i=scanned;i<count;i++){
  if(region[i]!==3)continue
  const k=3*i,x=Math.abs(rest[k]),y=rest[k+1],z=rest[k+2]
  const weight=footSoft(119,136,y)*footSoft(174,165,y)*footSoft(4,15,z)*footSoft(36,28,x)
  if(weight)points.push(k,weight)
 }
 const front=Float32Array.from(points)
 return function settleFront(){
  if(dressFit(s.outfit).visibleTop!=='none')return
  for(let j=0;j<front.length;j+=2){
   const k=front[j],z=P[k+2]
   if(z>=mattressZ+2||z<=mattressZ-24)continue
   const x=P[k],y=P[k+1],edge=-overEdge(x,y)
   if(edge<=0)continue
   const h=footBed(x,y)-z+.015,soft=.69
   if(h<=-soft)continue
   // A quadratic transition has zero slope on first contact. Use
   // the derivative to flatten the normal over the same footprint.
   const weight=front[j+1]*footSoft(0,8,edge)*footSoft(-24,-8,z-mattressZ)
   const load=h>=soft?1:(h+soft)/(2*soft)
   P[k+2]+=weight*(h>=soft?h:soft*load*load)
   const blend=weight*load*footSoft(-.05,-.6,N[k+2])
   if(!blend)continue
   const a=N[k]*(1-blend),b=N[k+1]*(1-blend),c=N[k+2]
   const inv=1/Math.sqrt(a*a+b*b+c*c)
   N[k]=a*inv;N[k+1]=b*inv;N[k+2]=c*inv
  }
 }
}
// The pelvis is posed without any assumption about what is below it.
// Project the final surface once, after the spine, pelvic roll and both
// thighs have been brought into the same world coordinates. Nothing here
// depends on the angle at which a player happens to sit the figure.
function seatMaterial(id,y){return y>=214&&(id===3||(id===5||id===6)&&y<=315)}
function makePelvicContact(P,N,B,region,scanned,count,rest,pool){
 const settleFront=makeChestContact(P,N,region,scanned,count,rest)
 const rows=[[],[]],decks=[]
 for(let i=0;i<count;i++){
  const id=region[i],y=B[i*3+1]
  // The original pleated scan has a lower ring connecting to the
  // thigh. Include the return under the hem in the same seat solve.
  if(seatMaterial(id,y)||i<scanned&&(id===5||id===6)&&y>315&&y<357)
   rows[+(i>=scanned)].push(3*i)
 }
 // Pack each material row once. The bind chart is immutable here.
 const raw=Int32Array.from(rows[0]),fit=Int32Array.from(rows[1])
 const chunk=pool?.ops&&pool.transfer
 const chart=chunk&&rows.map(a=>Float32Array.from(a,k=>B[k+1]))
 const heights=chunk&&new Float32Array(chunk.buffer,chunk.byteOffset,chunk.length)
 const tables=pool?.ops&&pool.take(Float64Array,14*96)
 const report=pool?.ops&&pool.take(Float64Array,4)
 // Positions at UV splits are welded even when normals differ.
 const seam=[],weld=new Map()
 for(const k of raw){
  const key=region[k/3]+'/'+rest[k]+'/'+rest[k+1]+'/'+rest[k+2]
  if(weld.has(key))seam.push(k,weld.get(key))
  else weld.set(key,k)
 }
 const paired=new Uint8Array(seam.length/2)
 const stats={points:0,peak:0,sideways:0}
 // Bound the spatial gradient of the pressure field, including the
 // back of a thin support during a turnover. A weight on the full
 // depth can otherwise separate neighbouring pleats by several times
 // their edge length. Blend the two available distances tangentially.
 function compression(depth,edge,back){
  const room=Math.min(.85*edge,back)
  if(room>=1.16*depth)return depth
  if(room<=.84*depth)return room
  const d=1.16*depth-room
  return depth-d*d/(.64*depth)
 }
 function settle(surface){
  const fixtures=simulation.fixtures,bed=bedPresent()
  decks.length=0
  let high=bed?mattressZ+2:wardFloorZ
  for(const a of fixtures?.items||[]){
   if(a.group?.visible===false)continue
   for(const v of a.volumes)if(v.type==='box'&&v.hx>=13&&v.hy>=13&&Math.abs(v.axis[8])>=.999){
    decks.push(v);high=Math.max(high,v.z1)
   }
  }
  if(bed)settleFront()
  const bareSeat=bed&&!surface&&!s.tights&&dressFit(s.outfit).visibleBottom==='none'
  const slots=surface?raw:fit
  const stance=simulation.postures?.active
  const loaded=stance&&stance.progress===1&&(stance.kind==='duck'||stance.kind==='cross')
  let low=Infinity
  // During a carrier turn only the displayed side of a UV split may
  // have been transformed. Never pull a visible corner to a dormant one.
  if(surface)for(let j=0;j<seam.length;j+=2){
   const i=seam[j],k=seam[j+1]
   paired[j>>1]=Math.abs(P[i]-P[k])+Math.abs(P[i+1]-P[k+1])+Math.abs(P[i+2]-P[k+2])<.0002
  }
  stats.points=stats.peak=stats.sideways=0
  const ops=pool?.ops
  if(ops&&slots.length*2<=chunk.length&&decks.length*14<=tables.length&&P.buffer===ops.memory.buffer&&N.buffer===P.buffer){
   let k=0
   for(const v of decks){
    tables[k++]=v.x0;tables[k++]=v.x1;tables[k++]=v.y0;tables[k++]=v.y1
    tables[k++]=v.z0;tables[k++]=v.z1;tables[k++]=v.cx;tables[k++]=v.cy
    tables[k++]=v.hx;tables[k++]=v.hy
    tables[k++]=v.axis[0];tables[k++]=v.axis[1];tables[k++]=v.axis[3];tables[k++]=v.axis[4]
   }
   chunk.set(slots)
   heights.set(chart[surface?0:1],slots.length)
   ops.seat(P.byteOffset,N.byteOffset,chunk.byteOffset,chunk.byteOffset+4*slots.length,slots.length,
    +surface,+bed,mattressZ,wardFloorZ,high,tables.byteOffset,decks.length,
    +!!loaded,loaded?stance.site.x:0,loaded?stance.site.y:0,report.byteOffset,+bareSeat)
   stats.points=report[0];stats.peak=report[1];stats.sideways=report[2];low=report[3]
  }else for(let j=0;j<slots.length;j++){
   const k=slots[j],z=P[k+2]
   // Measure clearance under the seat. Loose pleats below the pelvic
   // rim and hanging legs are not load-bearing landmarks.
   if(loaded&&z<low&&B[k+1]<313&&B[k+1]>236){
    const u=P[k]-stance.site.x,v=P[k+1]-stance.site.y
    if(u*u+v*v<43*43)low=z
   }
   if(z>=high)continue
   const x=P[k],y=P[k+1]
   // A top face can apply pressure only while the point is inside
   // its footprint and thickness. Transfer load continuously to the
   // side or underside instead of snapping to a fixed height cutoff.
   let level=wardFloorZ,soft=.018
   if(bed&&z>mattressZ-38){
    const edge=-overEdge(x,y)
    if(edge>0){
     const top=fixtures?.sheetHeight?.(x,y)??mattressZ
     if(z<top){
      const depth=top-z,back=z-mattressZ+38
      // A loose hem can fold at the edge. The fitted surface bears
      // the weight of the pelvis and compresses into the cushion.
      // A side-lying hip can sink 24 units before the torso settles.
      // Blend to the underside over the last 12 units of thickness,
      // keeping the edge and the underside free of upward traction.
      const room=bareSeat?back*(4/3):back
      const lift=surface?compression(depth,edge,.45*back):
       depth*footSoft(0,Math.min(16,depth+.08),Math.min(edge,room))
      level=z+lift;soft=.64
     }
    }
   }
   for(let i=0;i<decks.length;i++){
    const v=decks[i]
    if(v.z1<=level||z<=v.z0||z>=v.z1||x<v.x0||x>v.x1||y<v.y0||y>v.y1)continue
    const a=x-v.cx,b=y-v.cy
    const edge=Math.min(v.hx-Math.abs(a*v.axis[0]+b*v.axis[1]),v.hy-Math.abs(a*v.axis[3]+b*v.axis[4]))
    if(edge<=0)continue
    const top=z+compression(v.z1-z,edge,.9*(z-v.z0))
    if(top>level){level=top;soft=.068}
   }
   const depth=level-z
   if(depth<=0)continue
   // The substrate and tissue share penetration in series. Outward
   // displacement follows the tangential part of the surface normal.
   // Round off the load at the perimeter of each bare buttock.
   // A longer compression curve yields gradually into the thigh.
   // Keep the original contact on fabric, hard decks and the floor.
   let loss=soft*Math.tanh(depth/soft)
   if(bareSeat&&soft===.64){
    const row=B[k+1],weight=footSoft(224,245,row)*footSoft(300,276,row)
    loss+=weight*(depth/Math.sqrt(1+depth*depth/(.90*.90))-loss)
   }
   const indent=depth-loss
   const nx=N[k],ny=N[k+1],nz=N[k+2]
   const slide=1.85*Math.tanh(indent*.27)*footSoft(.18,-.35,nz)*footSoft(299,281,B[k+1])
   P[k]+=slide*nx;P[k+1]+=slide*ny;P[k+2]=z+indent
   const a=footSoft(0,3.6,indent)*footSoft(-.06,-.43,nz)
   if(a){
    const w=nz-.95*a,inv=1/Math.sqrt(nx*nx+ny*ny+w*w)
    N[k]=nx*inv;N[k+1]=ny*inv;N[k+2]=w*inv
   }
   stats.points++;stats.peak=Math.max(stats.peak,indent)
   stats.sideways=Math.max(stats.sideways,slide*slide*(nx*nx+ny*ny))
  }
  if(loaded&&low<Infinity)stance.seatGap=low-stance.site.z
  if(surface&&stats.points)for(let j=0;j<seam.length;j+=2){
   const i=seam[j],k=seam[j+1]
   if(paired[j>>1]){P[i]=P[k];P[i+1]=P[k+1];P[i+2]=P[k+2]}
  }
 }
 return {settle,stats}
}
// The solver keeps joints in world space. Pose the connected charts in
// the local carrier before fairing seams, then turn each chart once.
// Separate charts keep using their own world-space bones throughout.
function makeSegmentPose(T,sections,bind,rest,P,N,n,surface,skinRow,pool){
 // Build contact masks from the material chart only when the topology
 // changes. One small staging buffer serves all carriers and garments.
 const lane=pool?.ops&&pool.take(Uint32Array,3*2048)
 const mat=pool?.ops&&pool.take(Float64Array,32)
 const arcLUT=pool?.ops&&pool.take(Float64Array,spineTableSize)
 function carried(runs,vertical,arc,curved){
  const ops=pool?.ops
  if(!ops||P.buffer!==ops.memory.buffer||N.buffer!==P.buffer)return false
  let spans=runs.spans
  if(!spans){
   const list=[],ids=sections.regionAt
   for(let j=0;j<runs.length;j+=2){
    let flag=-1
    for(let k=runs[j];k<runs[j+1];k+=3){
     const id=ids[k/3],y=bind[k+1]
     const tag=+(id===1||id===2)+2*seatMaterial(id,y)+4*(id===3)+8*(y<310)
     if(tag!==flag){list.push(k,runs[j+1],tag);flag=tag}
     else continue
     if(k>runs[j])list[list.length-5]=k
    }
   }
   spans=runs.spans=Uint32Array.from(list)
  }
  for(let j=0;j<spans.length;j+=lane.length){
   const n=Math.min(lane.length,spans.length-j)
   lane.set(n===spans.length?spans:spans.subarray(j,j+n))
   if(curved)ops.carryCurve(P.byteOffset,N.byteOffset,lane.byteOffset,n,mat.byteOffset,
    arcLUT.byteOffset,+vertical,+bedPresent(),wardFloorZ)
   else ops.carryRigid(P.byteOffset,N.byteOffset,lane.byteOffset,n,mat.byteOffset,
    +vertical,+!!arc,+bedPresent(),wardFloorZ)
  }
  return true
 }
 const mapped=[],tables=[],u={},v={},localSkull=new T.Object3D()
 function frames(rows){
  if(!trunk.bands.some(articulated))return rows
  for(let i=0;i<rows.length;i++)mapped[i]=rows[i]
  for(const id of ids){
   const d=limbBase(id)
   if(!articulated(d))continue
   const a=rows[id],out=tables[id]??=[]
   mapped[id]=out
   const arc=spineCurve(d),f=d.frame
   const cy=f.cy,turned=f.turned,m=f.m.elements
   let last=null
   for(let j=0;j<a.length;j++){
    const r=a[j]
    if(!r){last=null;continue}
    // Keep the same layout as the world rows. Adding these fields
    // one at a time can turn the projected rows into dictionaries.
    const o=out[j]??=skinRow()
    // The socket row is common to the whole chart. Resolve the
    // affine part here, preserving the arithmetic of undoBody.
    const x=r.x-d.x-314,y=r.y-d.y-cy,z=r.z-d.z
    o.x=314+(turned?m[0]*x+m[1]*y+m[2]*z:x)
    o.y=cy+(turned?m[3]*x+m[4]*y+m[5]*z:y)
    o.z=turned?m[6]*x+m[7]*y+m[8]*z:z
    if(arc)undoArc(o,arc,id<3?128:278)
    o.x+=d.x;o.y+=d.y;o.z+=d.z
    o.vol=r.vol;o.left=r.left;o.right=r.right;o.squeeze=r.squeeze;o.sag=r.sag;o.foot=r.foot;o.arch=r.arch
    if(last&&last.yaw===r.yaw&&last.pitch===r.pitch&&last.twist===r.twist){
     const prev=out[j-1]
     o.yaw=prev.yaw;o.pitch=prev.pitch;o.twist=prev.twist
     o.c=prev.c;o.s=prev.s;o.cp=prev.cp;o.sp=prev.sp;o.ct=prev.ct;o.st=prev.st
     continue
    }
    last=r
    // Transform both the tangent and material lateral axis. The latter
    // measures twist independently of the current viewing direction.
    bodyVector(v,d,-r.s*r.cp,r.c*r.cp,r.sp,true,id<3?128:278)
    bodyVector(u,d,r.c*r.ct+r.s*r.sp*r.st,r.s*r.ct-r.c*r.sp*r.st,r.cp*r.st,true,id<3?128:278)
    o.yaw=Math.atan2(-v.x,v.y);o.pitch=Math.atan2(v.z,Math.hypot(v.x,v.y))
    o.c=Math.cos(o.yaw);o.s=Math.sin(o.yaw);o.cp=Math.cos(o.pitch);o.sp=Math.sin(o.pitch)
    const lateral=o.c*u.x+o.s*u.y,depth=o.sp*(o.s*u.x-o.c*u.y)+o.cp*u.z
    o.twist=Math.atan2(depth,lateral)
    o.ct=Math.cos(o.twist);o.st=Math.sin(o.twist)
   }
  }
  return mapped
 }
 function head(M){
  if(neckJoint.mark||!articulated(trunk.upper))return M
  const h=headPose(true)
  localSkull.position.set(h.x,h.y,h.z)
  localSkull.rotation.set(h.tilt,h.roll,h.turn,'ZXY');localSkull.updateMatrix()
  return localSkull.matrix.elements
 }
 let version=-1,batches=[]
 // The arc is rigid beyond each socket. Map its origin and three basis
 // directions through the carrier once, then transform contiguous runs.
 function rigid(d,arc,row,runs,region){
  if(!runs.length)return
  const m=d.frame.m.elements,cy=d.frame.cy
  const dx=d.x,dy=d.y,dz=d.z
  let ox=314+dx,oy=cy+dy,oz=dz,base=cy
  let xx=m[0],xy=m[3],xz=m[6],yx=m[1],yy=m[4],yz=m[7],zx=m[2],zy=m[5],zz=m[8]
  if(arc){
   const f=arc.rows[row],{tx:nx,tz:nz,c}=f
   const x=xx*nx+xz*nz,y=yx*nx+yz*nz,z=zx*nx+zz*nz
   base=f.y
   ox+=xx*f.x+xy*(f.v-cy)+xz*f.z
   oy+=yx*f.x+yy*(f.v-cy)+yz*f.z
   oz+=zx*f.x+zy*(f.v-cy)+zz*f.z
   const a=-x/(1+c)-xy,b=-y/(1+c)-yy,e=-z/(1+c)-zy
   xx+=a*nx;xz+=a*nz;xy=xy*c+x
   yx+=b*nx;yz+=b*nz;yy=yy*c+y
   zx+=e*nx;zz+=e*nz;zy=zy*c+z
  }
  // During a vertical lift the socket rotates only in YZ. Avoid a
  // general 3x3 transform for every finger, hair and footwear vertex.
  const vertical=arc?.vertical&&!d.frame.turned
  if(pool?.ops){
   mat.set([dx,dy,dz,base,ox,oy,oz,xx,xy,xz,yx,yy,yz,zx,zy,zz])
   if(arc&&!vertical){
    const f=arc.rows[row]
    mat.set(m,16);mat.set([cy,f.x,f.v,f.z,f.tx,f.c,f.tz],25)
   }
   if(carried(runs,vertical,arc,false))return
  }
  for(let j=0;j<runs.length;j+=2){
   if(vertical){
    for(let k=runs[j],end=runs[j+1];k<end;k+=3){
     const y=P[k+1]-dy-base,z=P[k+2]-dz
     const py=oy+yy*y+yz*z
     let h=oz+zy*y+zz*z
     if(h< -24&&h> -91&&overEdge(P[k],py)<0){
      const id=region[k/3]
      if(!seatMaterial(id,bind[k+1]))h=id===1||id===2?armCushion(P[k],py,h):-24-4.5*Math.tanh((-24-h)/4.5)
     }
     P[k+1]=py;P[k+2]=h<wardFloorZ+3&&!seatMaterial(region[k/3],bind[k+1])?floorContactZ(h):h
     const b=N[k+1],c=N[k+2]
     N[k+1]=yy*b+yz*c;N[k+2]=zy*b+zz*c
    }
    continue
   }
   for(let k=runs[j],end=runs[j+1];k<end;k+=3){
    const x=P[k]-314-dx,y=P[k+1]-dy-base,z=P[k+2]-dz
    let px=ox+xx*x+xy*y+xz*z,py=oy+yx*x+yy*y+yz*z,h=oz+zx*x+zy*y+zz*z
    if(h< -24&&h> -91-1e-8){
     let edge=overEdge(px,py)
     // At a discontinuous contact boundary, even a last-bit change
     // from regrouping the matrix can select the wrong support.
     if(arc&&(Math.abs(edge)<1e-8||h< -91+1e-8)){
      const p=arcMap(arcPoint,arc,arc.rows[row],x,P[k+1]-dy,z),b=p.y-cy
      px=314+dx+m[0]*p.x+m[3]*b+m[6]*p.z
      py=cy+dy+m[1]*p.x+m[4]*b+m[7]*p.z
      h=dz+m[2]*p.x+m[5]*b+m[8]*p.z
      edge=overEdge(px,py)
     }
     if(h< -24&&h> -91&&edge<0){
      const id=region[k/3]
      if(!seatMaterial(id,bind[k+1]))h=id===1||id===2?armCushion(px,py,h):-24-4.5*Math.tanh((-24-h)/4.5)
     }
    }
    P[k]=px;P[k+1]=py;P[k+2]=h<wardFloorZ+3&&!seatMaterial(region[k/3],bind[k+1])?floorContactZ(h):h
    const a=N[k],b=N[k+1],c=N[k+2]
    N[k]=xx*a+xy*b+xz*c;N[k+1]=yx*a+yy*b+yz*c;N[k+2]=zx*a+zy*b+zz*c
   }
  }
 }
 function finish(){
  const left=trunk.upper,right=pelvisShift(),region=sections.regionAt
  if(surface.version!==version){
   // Include the canonical parents of all refined or hidden triangles.
   // A visible index buffer alone misses the other ends of clipped edges.
   version=surface.version
   const seen=new Uint8Array(n+sections.stats.used),lists=trunk.bands.map(()=>[[],[],[]])
   function add(i){
    if(seen[i])return
    seen[i]=255
    const k=3*i,id=region[i],y=bind[k+1]
    let d
    if(id===3)d=bodyShift(y)
    else if(id===0){
     if(neckJoint.mark&&(y<neckLine||i<n&&rest[k+2]<-26))return
     d=left
    }else{
     d=id<3?left:right
     if(rig[id].mark&&y>=rig[id].mark.y)return
    }
    // Only the middle rows and potential rail contacts need the full
    // per-vertex frame when the spine curves.
    const section=id<3?0:id===3||y<310?2:1
    seen[i]=1+3*trunk.bands.indexOf(d)+section
   }
   const F=surface.triangles
   for(let j=0;j<F.length;j++)add(F[j])
   sections.fragments.include(add)
   for(let i=0;i<seen.length;){
    const first=i,tag=seen[i++]
    if(!tag||tag===255)continue
    while(seen[i]===tag)i++
    lists[Math.floor((tag-1)/3)][(tag-1)%3].push(3*first,3*i)
   }
   batches=lists.map(b=>b.map(list=>Uint32Array.from(list)))
  }
  for(let j=0;j<batches.length;j++){
   const d=trunk.bands[j]
   if(!articulated(d))continue
   const arc=spineCurve(d),m=d.frame.m.elements,runs=batches[j][2]
   rigid(d,arc,0,batches[j][0],region)
   rigid(d,arc,126,batches[j][1],region)
   if(!arc){rigid(d,null,0,runs,region);continue}
   const vertical=!d.frame.turned&&arc.vertical,cy=d.frame.cy
   if(pool?.ops){
    mat.set([d.x,d.y,d.z,cy]);mat.set(m,4)
    writeSpine(arcLUT,0,arc)
    if(carried(runs,vertical,arc,true))continue
   }
   const xx=m[0],xy=m[3],xz=m[6],yx=m[1],yy=m[4],yz=m[7],zx=m[2],zy=m[5],zz=m[8]
   const ox=314+d.x,oy=cy+d.y,oz=d.z
   for(let t=0;t<runs.length;t+=2){
    for(let k=runs[t],end=runs[t+1];k<end;k+=3){
     const y=P[k+1]-d.y,id=region[k/3],f=id===3?arcAt(arc,y):arc.rows[126]
     if(vertical){
      const b=y-f.y,z=P[k+2]-d.z,h=d.z+f.z+f.c*z+f.tz*b
      // Below the bed there is only the floor pad. There is no rail
      // or mattress edge to query and no additional rotation.
      if(h>=10||h< -91.000001){
       P[k+1]=d.y+f.v+f.c*b-f.tz*z;P[k+2]=h<wardFloorZ+3&&!seatMaterial(region[k/3],bind[k+1])?floorContactZ(h):h
       const ny=N[k+1],nz=N[k+2]
       N[k+1]=f.c*ny-f.tz*nz;N[k+2]=f.c*nz+f.tz*ny
       continue
      }
     }
     // Project the point and its normal in one pass. Round the same
     // intermediate normal as the original Float32 buffer, without
     // writing it back and immediately reading it again.
     const X=P[k]-314-d.x,Y=y-f.y,Z=P[k+2]-oz
     const r=f.tx*X+f.tz*Z,delta=Y-r/(1+f.c)
     const x=X+f.x+f.tx*delta,b=f.v+f.c*Y-r-cy,z=Z+f.z+f.tz*delta
     const px=ox+xx*x+xy*b+xz*z,py=oy+yx*x+yy*b+yz*z
     let h=oz+zx*x+zy*b+zz*z
     if(h< -24&&h> -91&&overEdge(px,py)<0&&!seatMaterial(id,bind[k+1]))h=-24-4.5*Math.tanh((-24-h)/4.5)
     const u=N[k],v=N[k+1],w=N[k+2]
     const radial=f.tx*u+f.tz*w,offset=v-radial/(1+f.c)
     const a=Math.fround(u+offset*f.tx),c=Math.fround(f.c*v-radial),e=Math.fround(w+offset*f.tz)
     const normalZ=zx*a+zy*c+zz*e
     if(h<10&&h> -21&&bind[k+1]<310&&Math.abs(overEdge(px,py))<14&&normalZ<.04){
      const top=simulation.fixtures?.railHeight?.(px,py,1.3)??-Infinity
      const load=top-1.2-h
      if(load>0&&load<8)h+=load*footSoft(8,5.9,load)*footSoft(.04,-.28,normalZ)
     }
     P[k]=px;P[k+1]=py;P[k+2]=h<wardFloorZ+3&&!seatMaterial(region[k/3],bind[k+1])?floorContactZ(h):h
     N[k]=xx*a+xy*c+xz*e
     N[k+1]=yx*a+yy*c+yz*e
     N[k+2]=normalZ
    }
   }
  }
 }
 return {frames,head,finish}
}

// A compound of short oriented boxes follows the torso taper. Testing
// the 3+3 face axes plus 9 edge cross-products prevents a high corner
// (including the skull) from supporting a distant, unrelated section.
const bandVolumes=[
 [100,116,15,5,13],[116,134,43,0,16.7],[134,153,34.5,4.8,23.8],
 [153,171,32.4,4.4,22.7],[171,205,28.7,1.2,17.9],
 [205,230,32.6,.3,20.9],[230,247,40.2,-.3,22.2],
 [247,270,44.6,-1.8,24.1],[270,286,44,-1.9,24]
]
function bandProxies(d){
 const f=d.frame
 const arc=spineCurve(d),boxes=f.boxes??=[]
 let used=0
 function add(x,y,z,w,h,r){
  const b=boxes[used++]??={}
  // Only a bent carrier needs more than one oriented box basis.
  // Otherwise the original three axes are shared by the whole band.
  if(arc){
   const basis=b.basis??=new Float64Array(9)
   for(let i=0;i<3;i++){
    const dir=bodyVector(arcNormal,d,+(i===0),+(i===1),+(i===2),false,y)
    basis[3*i]=dir.x;basis[3*i+1]=dir.y;basis[3*i+2]=dir.z
   }
  }
  if(arc){
   const v=arcMap(arcPoint,arc,arcAt(arc,y),x-314,y,z)
   x=v.x+314;y=v.y;z=v.z
  }
  const m=f.m.elements
  b.x=(x-314)*m[0]+(y-f.cy)*m[3]+z*m[6]+314
  b.y=(x-314)*m[1]+(y-f.cy)*m[4]+z*m[7]+f.cy
  b.z=(x-314)*m[2]+(y-f.cy)*m[5]+z*m[8]
  b.w=w;b.h=h;b.r=r;b.radius=Math.sqrt(w*w+h*h+r*r)
 }
 if(d===trunk.upper&&!neckJoint.mark){
  const p=headPose(true)
  add(p.x-d.x,p.y-d.y,p.z-d.z,31,35,30)
 }
 for(const row of bandVolumes){
  const a=Math.max(f.lo,row[0]),b=Math.min(f.hi,row[1])
  if(b-a<.6)continue
  add(314,(a+b)*.5,row[3],row[2],(b-a)*.5,row[4])
 }
 f.nbox=used
}
const bandAxes=Array.from({length:15},()=>new THREE.Vector3())
const bandSpanA=new Float64Array(45),bandSpanB=new Float64Array(45)
const contactDirection=new THREE.Vector3()
function bandAxesFor(a,b,A=a.frame.m.elements,B=b.frame.m.elements){
 for(let j=0;j<3;j++){
  bandAxes[j].fromArray(A,3*j)
  bandAxes[j+3].fromArray(B,3*j)
 }
 let count=6
 for(let j=0;j<3;j++)for(let k=3;k<6;k++){
  const axis=bandAxes[count].crossVectors(bandAxes[j],bandAxes[k])
  if(axis.lengthSq()>.000001){axis.normalize();count++}
 }
 for(let i=0;i<count;i++)for(let j=0;j<3;j++){
  bandSpanA[i*3+j]=Math.abs(bandAxes[i].dot(bandAxes[j]))
  bandSpanB[i*3+j]=Math.abs(bandAxes[i].dot(bandAxes[3+j]))
 }
 return count
}
function bandDepth(a,b,n){
 const x=a.frame.boxes,y=b.frame.boxes
 let worst=0,dir=null
 for(let i=0;i<a.frame.nbox;i++)for(let j=0;j<b.frame.nbox;j++){
  const A=x[i],B=y[j],u=B.x+b.x-A.x-a.x,v=B.y+b.y-A.y-a.y,w=B.z+b.z-A.z-a.z
  if(u*u+v*v+w*w>(A.radius+B.radius)**2)continue
  // Recompute the separating axes only after the sphere broad phase.
  const count=n||bandAxesFor(a,b,hanging(a)?A.basis:undefined,hanging(b)?B.basis:undefined)
  let depth=Infinity,sign=0,hit=null
  for(let k=0;k<count;k++){
   const m=bandAxes[k],p=3*k
   const r=A.w*bandSpanA[p]+A.h*bandSpanA[p+1]+A.r*bandSpanA[p+2]+
      B.w*bandSpanB[p]+B.h*bandSpanB[p+1]+B.r*bandSpanB[p+2]
   const d=u*m.x+v*m.y+w*m.z
   const h=r-Math.abs(d)-.37
   if(h<depth){
    depth=h;sign=d<0?-1:1;hit=m
    if(depth<=Math.abs(worst))break
   }
  }
  if(depth>Math.abs(worst)){worst=depth*sign;dir=contactDirection.copy(hit)}
 }
 if(!dir)return false
 const sign=Math.sign(worst),step=Math.min(8,Math.abs(worst))
 const dx=sign*dir.x,dy=sign*dir.y,dz=sign*dir.z
 let wa=grab?.n===a?.34:1,wb=grab?.n===b?.34:1
 if(dz>.31&&a.frame.grounded)wa=0
 if(dz<-.31&&b.frame.grounded)wb=0
 const ka=wa/(wa+wb),kb=1-ka
 const correction=(p,t)=>{
  p.x=clamp(p.x+t*dx*step,-carrierRange,carrierRange);p.y+=t*dy*step
  p.z=Math.max(p.frame.restZ,p.z+t*dz*step)
  // Remove only velocity into the contact. A held section can
  // slide or turn on the support without bouncing on release.
  const v=p.vx*dx+p.vy*dy+p.vz*dz
  if(v*t<0){
   p.vx-=v*dx;p.vy-=v*dy;p.vz-=v*dz
  }
  if(dz*t>.36&&p.vz<=.16){
   p.frame.grounded=true;p.vz=0
   p.vx*=.75;p.vy*=.75
  }
 }
 if(ka)correction(a,-ka)
 if(kb)correction(b,kb)
 return true
}
function collideBands(){
 const bands=trunk.bands
 for(const p of bands)bandProxies(p)
 for(let i=0;i<bands.length;i++)for(let j=0;j<i;j++){
  const a=bands[j],b=bands[i]
  if(a.gone||b.gone||!localMount(a)&&!localMount(b))continue
  const n=hanging(a)||hanging(b)?0:bandAxesFor(a,b)
  for(let pass=0;pass<3;pass++)if(!bandDepth(a,b,n))break
 }
}

// Rotate the upper joint's rest tangent onto its actual direction by
// the shortest swing. Transport a single lateral axis down the chain.
// Interpolating wrapped Euler angles separately for every ring would
// select opposite branches near pi and twist neighbouring skin rows.
const socketAlong={},socketAcross={}
// Tendons carry axial femoral rotation to the knee, but the broad
// proximal skin also shares the pelvic frame. Use the same gradient
// for the deformed skin, the garment roots and the contact pads.
function thighWind(c,y){
 return c.axial&&!c.free&&y<370?c.axial*c.mountWeight*footSoft(370,266,y):0
}
function mountRoll(c,recordAxes=false){
 // A raised femur crosses the pole of the bed-plane yaw even when
 // the pelvis itself lies flat. Its anatomical transverse direction
 // must reach the shin, ankle and collision pads in the same frame.
 const d=c.free?null:limbBase(c.id),leg=c.id>=5&&!c.free,row=leg?278:128
 let gain=localMount(d)?footSoft(0,.013,1-Math.abs(d.frame.q.w)+(hanging(d)?1-arcAt(spineCurve(d),row).c:0)):0
 // On the bed the sole has a load-bearing reference of its own.
 // Cross-fade out of it well before the pole, never across the pole.
 if(leg&&gain<1)for(const e of c.edges){
  const foot=e.a.by>=518
  const f=footSoft(foot?.33:.967,foot?.109:.51,(e.b.y-e.a.y)/e.len)
  gain=Math.max(gain,f)
 }
 // The projected humerus loses its yaw when it points along gravity.
 // Keep its anatomical lateral axis through that pole even when the
 // trunk is level. Contact capsules and skin use the same transport.
 if(!leg&&!c.free&&gain<1&&c.edges.length){
  const e=c.edges[0],x=e.b.x-e.a.x,y=e.b.y-e.a.y
  const projection=(x*x+y*y)/(e.len*e.len)
  gain=Math.max(gain,footSoft(.46,.07,projection))
 }
 if(!gain){
  if(c.mountWeight)for(const e of c.edges)e.mount=0
  c.mountWeight=0
  return
 }
 c.mountWeight=gain
 let prevYaw,prevPitch,spin=0
 for(const e of c.edges){
  const {a,b,id}=e,dx=b.x-a.x,dy=b.y-a.y,z=nodeHeight(id,a),dz=nodeHeight(id,b)-z
  const l=Math.max(.00001,Math.sqrt(dx*dx+dy*dy+dz*dz))
  const yaw=Math.atan2(-dx,dy),pitch=Math.atan2(dz,Math.hypot(dx,dy))
  if(recordAxes){
   e.axisHeight=z;e.axisRise=dz;e.axisPitch=pitch
   e.axisYaw=dx?yaw:downAngle(a,b)
  }
  if(prevYaw==null){
   const ct=Math.cos(e.rest),st=Math.sin(e.rest)
   const r=bodyVector(socketAlong,d,-st,ct,0,false,row),u=bodyVector(socketAcross,d,ct,st,0,false,row)
   const h=(u.x*dx+u.y*dy+u.z*dz)/Math.max(.00001,l+r.x*dx+r.y*dy+r.z*dz)
   const x=u.x-h*(r.x+dx/l),y=u.y-h*(r.y+dy/l),z=u.z-h*(r.z+dz/l)
   const cy=Math.cos(yaw),sy=Math.sin(yaw)
   spin=Math.atan2(Math.sin(pitch)*(sy*x-cy*y)+Math.cos(pitch)*z,cy*x+sy*y)
   if(leg&&c.axial)spin+=c.axial
  }else spin+=carryRoll(prevYaw,prevPitch,yaw,pitch)
  e.mount=gain*spin
  prevYaw=yaw;prevPitch=pitch
 }
}
