// Position-based dynamics in bed coordinates. A fixed timestep decouples the
// spring response and constraints from the refresh rate of the display.
const reaction={pull:0,strength:0,side:1}
// An interaction is not a hit. Excite a short motor response only from
// achieved motion. Leave the damage, reward and drag systems untouched.
const contactResponse={
 level:0,energy:0,site:'',id:0,surge:0,
 peak(c,force){
  if(!s.motion||isDown()||cut(0)||c.detached)return
  this.site=c.key;this.id=c.id;this.surge=force
  this.energy=Math.max(this.energy,1.35*force)
  if(!grab&&!trunk.cuts.length&&!simulation.postures?.active)startLegReflex(force*.48)
  restIsland.quiet=restIsland.slow=0
 },
 excite(c,distance){
  if(!s.motion||isDown()||c.detached||cut(0)||!(distance>0))return
  this.site=c.key;this.id=c.id
  const weight=c.key==='vagina'?1:c.key==='mouth'?.82:c.id<3?.66:.57
  const impulse=weight*(.42+.58*clamp(c.travel/(c.limit||1),0,1))
  this.energy=Math.max(this.energy,Math.min(weight,this.energy+impulse*(1-Math.exp(-distance*.31))))
  restIsland.quiet=restIsland.slow=0
 },
 reset(){this.level=this.energy=this.surge=0;this.site='';this.id=0},
 step(){
  if(!this.energy&&!this.level)return
  if(!s.motion||isDown()||cut(0)||this.id&&rig[this.id].detached||
     (this.site==='vagina'||this.id>=5)&&trunk.cuts.length){this.reset();return}
  this.level+=(this.energy-this.level)*(this.energy>this.level?.36:.174)
  this.surge*=.896
  this.energy*=.82
  if(this.level<.002&&this.energy<.002)this.reset()
 },
 express(){
  // Use the existing expression channels. Preserve a stronger response
  // from another interaction and let the ordinary easing restore rest.
  const k=this.level
  if(k&&s.motion&&!isDown()){
   faceState.flinch=Math.max(faceState.flinch,.44*k+.37*this.surge)
   faceState.stress=Math.max(faceState.stress,.66*k+.16*this.surge)
  }
 }
}
// One muscle activation, in fixed simulation ticks. A held tool may
// produce many samples within a single twitch, never add their forces.
const legReflex={level:0,drive:0,hold:0,previous:0,lateral:{},left:0,right:0}
function startLegReflex(amp){
 if(!(amp>0)||!s.motion||isDown()||neckJoint.mark||trunk.cuts.length)return
 const r=legReflex
 if(!r.hold){
  r.hold=28
  r.left=r.right=0
  restIsland.slow=restIsland.quiet=0
 }
 if(r.hold>=20)r.drive=Math.max(r.drive,.72+.28*Math.sqrt(Math.min(1,amp)))
}
function stepLegReflex(){
 const r=legReflex
 if(!r.hold||!s.motion||isDown()||neckJoint.mark||trunk.cuts.length){
  r.hold=r.drive=r.level=r.previous=0
  return
 }
 r.previous=r.level
 r.hold--
 const time=28-r.hold,t=Math.min(1,time/8,r.hold/18)
 r.level=r.drive*t*t*(3-2*t)
 if(!r.hold)r.drive=0
 const normal=bodyVector(r.lateral,pelvisShift(),1,0,0,false,278)
 if(time!==1)return
 // The femur rotates in the pelvic frame. Its available travel depends
 // on current separation, even when seated, side-lying or inverted.
 for(const id of [5,6]){
  const c=rig[id].main,e=c.edges[0],{a,b}=e
  if(b.by!==joints[id][1]||grab?.c===c)continue
  const spread=side(id)*((b.x-a.x)*normal.x+(b.y-a.y)*normal.y+
    (nodeHeight(id,b)-nodeHeight(id,a))*normal.z)
  const width=side(id)*(a.bx-314)+spread
  const travel=clamp((width-12)*.39,0,Math.min(5.8,4.02+.053*spread))
  r[id===5?'left':'right']=travel/e.len
 }
}
function contractThigh(c){
 const r=legReflex,id=c.id
 if(c.free||id<5||!(r.level||r.previous))return
 const key=id===5?'left':'right'
 if(grab?.c===c){r[key]=0;return}
 const scale=r[key]
 if(!scale)return
 const e=c.edges[0],{a,b}=e
 if(b.by!==joints[id][1])return
 const x=b.x-a.x,y=b.y-a.y,z=nodeHeight(id,b)-nodeHeight(id,a)
 const u=r.lateral,k=(x*u.x+y*u.y+z*u.z)/Math.max(1,x*x+y*y+z*z)
 // Apply just the change in activation along the femur's tangent.
 // Move the Verlet history too so releasing the muscle adds no kick.
 const relaxing=!c.resting&&!c.overhang
 // The resting-pose spring already acts on the unheld chain. Give
 // it a transient offset, without restoring a displaced leg by force.
 const drive=side(id)*e.len*scale
 const w=relaxing?clamp((b.bx-a.bx-x-drive*r.level)*.165,-.72,.72):-drive*(r.level-r.previous)
 const dx=w*(u.x-k*x),dy=w*(u.y-k*y),dz=w*(u.z-k*z)
 b.x+=dx;b.y+=dy
 const response=relaxing?.48:1
 b.px+=dx*response;b.py+=dy*response
 b.lift+=dz;b.prevLift+=dz
}
const simulation={last:0,lag:0,chains:[],dynamic:[],pairs:[],torso:[],contacts:0,compressed:0}
const lerp=(a,b,k)=>a+(b-a)*k
const samples=10
const padWeights=Float64Array.from({length:samples+1},(_,j)=>.35+.65*Math.sin(Math.PI*j/samples))
function tissue(){
 return {d:new Float32Array(samples+1),v:new Float32Array(samples+1),load:new Float32Array(samples+1)}
}
function padding(){return {left:tissue(),right:tissue()}}
const trunkPadding=padding()

// Elastic rows store displacement normal to a bone. A compressed area
// displaces the two neighboring rows. Springs and viscosity spread the load.
function press(pad,normal,k,depth){
 const row=normal<0?pad.left:pad.right
 const u=clamp(k,0,1)*samples
 const first=Math.floor(u),end=Math.min(samples,first+2)
 for(let j=Math.max(0,first-1);j<=end;j++){
  const d=Math.abs(j-u)
  if(d<1.8)row.load[j]=Math.max(row.load[j],depth*(1-d/1.8))
 }
}
function kick(pad,normal,k,energy){
 const row=normal<0?pad.left:pad.right
 for(let j=0;j<=samples;j++){
  const d=(k*samples-j)
  row.v[j]-=energy*Math.exp(-d*d*.45)
 }
}
function stepPadding(pad,radius,inertia){
 const softness=clamp((s.softness??100)*.01,.45,1.55)
 const limit=clamp(radius*.285,1.5,6.5)*Math.sqrt(softness)
 for(const row of [pad.left,pad.right]){
  const {d,v,load}=row
  for(let j=0;j<=samples;j++){
   const bulge=.2*((load[j-2]||0)+(load[j+2]||0))
   const neighbors=(d[j-1]??d[j])+(d[j+1]??d[j])-2*d[j]
   const weight=padWeights[j]
   const goal=(bulge-load[j]+(row===pad.left?-1:1)*inertia)*weight*softness
   v[j]=clamp((v[j]+(goal-d[j])*.24+neighbors*.123)*.745,-2.2,2.2)
  }
  for(let j=0;j<=samples;j++){
   d[j]=clamp(d[j]+v[j],-limit,limit*.8);load[j]=0
   simulation.compressed=Math.max(simulation.compressed,-d[j])
  }
 }
}
function surface(pad,dir,k){
 const d=dir<0?pad.left.d:pad.right.d,u=clamp(k,0,1)*samples,i=Math.floor(u)
 return lerp(d[i],d[Math.min(i+1,samples)],u-i)
}
// Each segment has its own translation, including the shoulder carrier.
// The bed cancels vertical speed, without pulling a released grip home.
function integrateTrunk(){
 const free=movableTorso()
 for(let id=5;id<=6;id++){
  const p=rig[id]?.main?.bearing
  if(p){p.grip=0;p.layer=false;p.seated=false}
 }
 for(const d of trunk.bands)if(!d.gone&&!d.parked)advanceBodyTurn(d,grab?.n===d)
 let prev=null
 for(let i=-1;i<trunk.parts.length;i++){
  const p=i<0?trunk.upper:trunk.parts[i],held=grab?.n===p
  if(p.gone){prev=null;continue}
  if(p.parked){prev=p;continue}
  const rotated=turned(p),cy=p.frame.cy
  const lo=free?313-carrierRange-cy:-18,hi=free?313+carrierRange-cy:48
  const offset=held&&grab.bodyTurn?.offset
  const x=held?clamp(grab.x+(offset?.x||0),free?-carrierRange:-66,free?carrierRange:66):p.x
  const y=held?clamp(grab.y+(offset?.y||0),lo,hi):p.y
  const z=held?clamp((grab.height||0)+(offset?.z||0),wardFloorZ+30,free?wardCeilingZ:76):0
  const motor=!held&&i===-1&&simulation.postures?.active
  const drag=held?.68:p.frame.grounded?.57:.969
  p.vx=clamp((p.vx+(x-p.x)*.22)*drag,-11,11)
  p.vy=clamp((p.vy+(y-p.y)*.22)*drag,-11,11)
  const approach=motor?1-motor.tone:0,vz=p.vz
  p.vz=held?clamp((p.vz+(z-p.z)*.21)*.66,-11,11):fallSpeed(vz)
  if(approach){
   // Only the initial transfer has a path in world space. After it
   // finishes, balance cannot translate the body back to that path.
   const goal=motor.root
   p.vx=lerp(p.vx,clamp(.5*p.vx+.32*(goal.x-p.x),-12,12),approach)
   p.vy=lerp(p.vy,clamp(.5*p.vy+.32*(goal.y-p.y),-12,12),approach)
   p.vz=lerp(p.vz,clamp(.5*vz+.32*(goal.z-p.z),-12,12),approach)
  }
  // Transfer the first landing impulse before the lifted end drops.
  // The opposite shoulder (or the pelvis) may already be supported
  // while the centre of the carrier is still in flight.
  if(!held&&p.vz< -4&&p.frame.bow?.active){
   const flex=p.frame.bow
   const head=p===trunk.upper&&!neckJoint.mark&&skullGap(headPose())<1.25
   const leg=flex.loads[6]
   if(head||leg.room-leg.u<1.1)p.vz=-4+(p.vz+4)*.31
  }
  if(held&&simulation.anchors?.body)simulation.anchors.constrainDrive(p)
  const oldX=p.x,oldY=p.y
  p.x=clamp(p.x+p.vx,-carrierRange,carrierRange)
  p.y=clamp(p.y+p.vy,lo,hi)
  // Use the support footprint of the individual piece. Once below
  // the rail it must clear the mattress before it can cross back.
  const lip=i<0?153:i===trunk.parts.length-1?157:138
  const first=p.mark?.y??(neckJoint.mark?101:10),last=trunk.cuts[i+1]?.y??286
  const low=-8-last,high=614-first
  const across=()=>p.y>low&&p.y<high
  if(!rotated&&bedPresent()&&p.z< -3&&Math.abs(p.x)<lip&&across()){
   if(Math.abs(oldX)>=lip)p.x=Math.sign(oldX)*lip
   else if(oldY<=low||oldY>=high)p.y=oldY<=low?low:high
  }
  // Test the current footprint instead of a cached angle. A residual
  // bend must not hold a body up once it has passed its last support.
  const nearMargin=free&&(Math.abs(p.x)>75||p.y< -18||p.y+last>574)
  const loaded=nearMargin&&sectionSupport(p)?.weight>.004
  if(!held&&free&&bedPresent()&&across()&&p.z<=1&&Math.abs(p.x)>111&&Math.abs(p.x)<lip&&!loaded){
   // A narrow rim of mattress cannot hold a piece with its centre of
   // mass outside the rail. Let it slide clear before falling.
   p.vx+=Math.sign(p.x)*1.18
  }
  p.frame.count=0
  const sampling=rotated||!bedPresent()||nearMargin&&!loaded
  let floor=sampling?carrierBounds(p):Math.abs(p.x)>=lip||!across()?wardFloorZ+(i<0?36:32):0
  if(!sampling){p.frame.support=0;p.frame.trunkFloor=floor;p.frame.skullFloor=-Infinity}
  const supportPlane=floor
  const start=(p.mark?.y??10)+p.y,end=(trunk.cuts[i+1]?.y??286)+p.y
  for(let j=-1;j<trunk.parts.length;j++){
   const q=j<0?trunk.upper:trunk.parts[j]
   if(q===p||q.gone)continue
   if(rotated||hanging(p)||localMount(q))continue
   if(p.z-q.z<37||Math.abs(p.x-q.x)>57)continue
   const top=(q.mark?.y??10)+q.y,bottom=(trunk.cuts[j+1]?.y??286)+q.y
   if(Math.min(end,bottom)-Math.max(start,top)>4)floor=Math.max(floor,q.z+45)
  }
  if(motor?.tone&&p.frame.support){
   // The thighs can push, never pull, through a bearing leg. They
   // have no reaction force in flight. The spring acts on extension
   // above the deck and yields to momentum instead of erasing it.
   const extension=motor.root.z-p.z
   const push=clamp(-fallSpeed(0)+.057*extension-.32*vz,0,1.24)
   p.vz+=motor.tone*p.frame.support*push
  }
  p.z=clamp(p.z+p.vz,floor,Math.max(free?wardCeilingZ:184,floor))
  p.frame.restZ=floor
  p.frame.stacked=floor>supportPlane
  p.frame.grounded=p.z<=floor+.001
  if(p.z<=floor){
   p.vz=p.vz< -6&&!held?-p.vz*.074:0
   if(!held){p.vx*=.72;p.vy*=.72}
  }
  if(prev&&!rotated&&!hanging(p)&&!localMount(prev)&&start<(prev.frame.hi+prev.y+7)&&end>prev.frame.lo+prev.y&&Math.abs(p.x-prev.x)<62&&Math.abs(p.z-prev.z)<41){
   const gap=prev.y+7-p.y
   if(gap>0){
    if(grab?.n===prev)prev.y-=gap
    else p.y+=gap
   }
  }
  if(Math.abs(p.vx)<.0001)p.vx=0
  if(Math.abs(p.vy)<.0001)p.vy=0
  prev=p
 }
 if(trunk.parts.length&&trunk.bands.some(localMount))collideBands()
}
function integrateSpine(){
 for(const d of trunk.bands)if(!d.gone&&!d.parked){
  const held=grab?.n===d
  advanceBow(d,held)
  if(held&&grab.bodyTurn?.material)followSpineGrip(d,grab.bodyTurn)
 }
 let anchor=spine.base,parent=0
 const pulling=grab?.c&&!grab.c.free&&grab.c.id<3
 const load=pulling?clamp((grab.x-grab.n.x)*.135,-8,8):0
 for(const n of [spine.neck,spine.head]){
  if(neckJoint.mark&&n===spine.head){if(!neckJoint.body.gone&&!n.parked)stepHead();break}
  const neck=n===spine.neck,L=neck?119:55,limit=neck?.145:.39
  if(!neck){
   const g=grab?.n===n&&grab.spatial?grab:null
   const angle=g?clamp(g.roll||0,-.44,.44):0
   n.elev=lerp(n.elev||0,0,.14)
   n.twist=lerp(n.twist||0,angle,g?.26:.16)
  }
  const vx=(n.x-n.px)*(neck?.81:.84),vy=(n.y-n.py)*.76
  n.px=n.x;n.py=n.y;n.x+=vx;n.y+=vy
  if(grab?.n===n){
   n.x+=clamp(grab.x-n.x,-36,36)*.19
   n.y+=clamp(grab.y-n.y,-36,36)*.12
  }else{
   const sway=waking.active&&!grab?waking.turn:0
   const targetX=neck?314+load-1.34*sway+(!neckJoint.mark&&grab?.n===spine.head?(spine.head.x-314)*.27:0):anchor.x+Math.sin(parent)*19-2.73*sway
   n.x+=(targetX-n.x)*(neck?.055:.067)
  }
  let yaw=wrap(Math.atan2(n.x-anchor.x,anchor.y-n.y)-parent)
  const line=!neck&&grab?.n===n?grab.line:null
  if(line?.weight&&line.heading!=null){
   const target=clamp(line.heading-parent,-limit,limit)
   yaw+=clamp((target-yaw)*.64*line.weight,-.092,.092)
  }
  const theta=parent+clamp(yaw,-limit,limit)
  n.x=anchor.x+Math.sin(theta)*L;n.y=anchor.y-Math.cos(theta)*L
  parent=theta;anchor=n
 }
 if(!neckJoint.mark)advanceCervical()
}
// Heights are in the same units as the bed. Resting centers follow
// the taper from upper arm to wrist and shin to ankle.
const mattressZ=-28,wardFloorZ=-206
// The ceiling limits the point being held. Leave room for a rotated
// object's centre and attached links to extend above that point.
const wardCeilingZ=620,wardRise=wardCeilingZ-wardFloorZ,wardPoseZ=wardCeilingZ+155
// The 627-unit square is the pointer chart of the canvas. Room-space
// motion, contact and save coordinates extend to the inside of the walls.
const wardHalf=890,roomSpan=wardHalf*2
function wardBounds(clearance=0){
 const r=wardHalf-64-clearance
 return {x0:314-r,x1:314+r,y0:313-r,y1:313+r}
}
const wardWalk=wardBounds(),wardLoose=wardBounds(33),wardNodes=wardBounds(15),wardHead=wardBounds(45)
const carrierRange=wardHalf-202
const armHeights=[-3,-17,-19.4,-17.94],legHeights=[-3,-14,-19.6,-15]
function bindHeight(id,n){
 const h=joints[id],support=id<3?armHeights:legHeights
 const i=n.by<h[1]?0:n.by<h[2]?1:2
 return lerp(support[i],support[i+1],(n.by-h[i])/(h[i+1]-h[i]))
}
function nodeHeight(id,n){
 return bindHeight(id,n)+(n.lift||0)+(n.z||0)
}
// Lateral and longitudinal base offsets, depth, radius, abduction, segment
// lengths and natural extension. The mesh and contact solver share these.
const handBones=scanRefinement.bones
// The middle finger has the longest arc. Allocate two guard samples for
// tip interpolation, even if future hand shapes have integer arc lengths.
const trackSize=2+Math.ceil(2*Math.max(...handBones.map(row=>row[5].reduce((a,b)=>a+b))))
const relaxedBend=[
 [.114,.284,.042],[.161,.302,.062],[.184,.354,.098],[.193,.321,.118],[.045,.123]
]
// Handle topology changes once, outside the solver. Removing the bed
// releases sleeping contacts. When the mattress is put back, translate
// overlapping connected components as units before restoring gravity.
// This preserves rotations and joint lengths, even across disjoint cuts.
function changeBedSupport(added){
 const box=(x0,x1,y0,y1)=>x1>200&&x0<428&&y1>-7&&y0<613
 const vertical=new Map()
 const lift=(host,z)=>vertical.set(host,Math.max(vertical.get(host)||0,z))
 restIsland.quiet=restIsland.slow=0;restIsland.asleep=false
 for(const d of trunk.bands){
  if(d.gone)continue
  const f=d.frame
  f.grounded=false;f.count=f.still=0
  if(!added)continue
  carrierBounds(d)
  if(box(f.x0,f.x1,f.y0,f.y1))lift(d,mattressZ+5-(d.z+f.low))
 }
 for(const c of simulation.chains){
  c.resting=null;c.above=null
  for(const n of c.nodes){
   n.supported=false;n.floorLoad=0
   if(!added)continue
   const r=profile(c.id,n.by)[1]
   if(!box(n.x-r,n.x+r,n.y-r,n.y+r))continue
   const high=Math.max(mattressZ+r,simulation.fixtures.railHeight(n.x,n.y,r))
   lift(c.free?c:limbBase(c.id),high+1-nodeHeight(c.id,n))
  }
 }
 if(!added)return
 for(const [d,dz] of vertical){
  if(dz<=0||!d.frame)continue
  d.z+=dz;d.vz=Math.max(0,d.vz)
 }
 for(const c of simulation.chains){
  const dz=vertical.get(c.free?c:limbBase(c.id))
  if(!dz)continue
  for(const n of c.nodes){
   n.lift=(n.lift||0)+dz;n.prevLift=n.lift;n.liftV=0
  }
 }
 if(neckJoint.mark&&!neckJoint.body.gone){
  const n=spine.head
  if(box(n.x-39,n.x+39,n.y-45,n.y+45)&&n.z<16){
   n.z=16;n.vz=0;n.supported=false
  }
 }
}
function bedPresent(){return s.roomHidden?.bed!==true}
const mattressBounds={x:314,y:303,w:102,h:296}
function overEdge(x,y){
 if(!bedPresent())return roomSpan
 const b=mattressBounds
 return Math.max(Math.abs(x-b.x)-b.w,Math.abs(y-b.y)-b.h)
}
// Each sample carries a centre, transverse axis and dorsal axis. A thumb
// cannot be described by the same plane of flexion as the four fingers.
// Its saddle joint moves the thenar pad, then MCP and IP flex towards
// the opposing fingers. The nail plate turns with the whole frame.
const digitStride=9
function thumbBase(e,out,swing=e.swing||0){
 const finger=e.digits?.[4],index=e.digits?.[0]
 const closing=index?clamp((index[0].bend+index[1].bend+index[2].bend-.68)/1.36,0,1):0
 const q=Math.max(closing,clamp(((e.fingers?.[4]??.09)-.09)/.91,0,1))
 const [x,y,z]=handBones[4]
 const carp=e.arch?.hinge
 const splay=(finger?finger.splay*side(e.id):handBones[4][4])-out+(carp?.[3]||0)
 const ca=Math.cos(splay),sa=Math.sin(splay)
 const adduct=.242*q-.12*out,co=Math.cos(adduct),si=Math.sin(adduct)
 const plane=.864+.138*q+(carp?.[4]||0),c=Math.cos(plane),s=Math.sin(plane)
 const rock=.709*q+swing+(carp?.[2]||0),cp=Math.cos(rock),sp=Math.sin(rock)
 const b=e.baseFrame??={}
 b.x=-5.9+co*(x+5.9)-si*(z+.68)-6.3*out
 b.y=y-1.86*q-2.3*out
 b.z=-.68+si*(x+5.9)+co*(z+.68)-1.28*q
 if(carp){
  // Oppose about the trapezium instead of spinning the thumb in its web.
  b.x+=7.1*carp[3];b.y+=1.63*carp[3]-2.98*carp[2];b.z-=7.3*carp[2]
 }
 b.roll=adduct
 // Unit vectors along the bone, across the hinge and normal to the nail.
 const wx=sa*sp*co-cp*si,wy=ca*sp,wz=sa*sp*si+cp*co
 b.fx=sa*cp*co+sp*si;b.fy=ca*cp;b.fz=sa*cp*si-sp*co
 b.ux=c*ca*co+s*wx;b.uy=-c*sa+s*wy;b.uz=c*ca*si+s*wz
 b.nx=-s*ca*co+c*wx;b.ny=s*sa+c*wy;b.nz=-s*ca*si+c*wz
 b.c=c;b.s=s
 return b
}
// The articulated palm owns the centre AND orientation of each MCP.
// Rendering and the world-space contact predictor use the same basis.
function fingerBase(e,j,sa,ca){
 const q=e.arch
 if(!q?.active)return null
 const t=q.ray[j],A=q.mat,k=j*12,[x,y,z]=handBones[j]
 t.x=x+A[k]*x+A[k+1]*y+A[k+2]*z+A[k+3]
 t.y=y+A[k+4]*x+A[k+5]*y+A[k+6]*z+A[k+7]
 t.z=z+A[k+8]*x+A[k+9]*y+A[k+10]*z+A[k+11]
 t.fx=(1+A[k])*sa+A[k+1]*ca;t.fy=A[k+4]*sa+(1+A[k+5])*ca;t.fz=A[k+8]*sa+A[k+9]*ca
 t.ux=(1+A[k])*ca-A[k+1]*sa;t.uy=A[k+4]*ca-(1+A[k+5])*sa;t.uz=A[k+8]*ca-A[k+9]*sa
 t.nx=A[k+2];t.ny=A[k+6];t.nz=1+A[k+10]
 t.c=1;t.s=0
 return t
}
function handTracks(e){
 const sign=side(e.id),stride=digitStride
 const tracks=e.tracks??=handBones.map(()=>new Float32Array(stride*trackSize))
 function bend(j,abduct=0,swing=0){
  const [x,h,z,r,spread,lens,pitch]=handBones[j],chain=e.digits?.[j]
  const profile=tracks[j],splay=chain?chain.splay*sign:spread
  const sa=Math.sin(splay),ca=Math.cos(splay),t=j===4?thumbBase(e,abduct,swing):fingerBase(e,j,sa,ca)
  const fx=t?t.fx:sa,fy=t?t.fy:ca,fz=t?t.fz:0
  const ux=t?t.ux:ca,uy=t?t.uy:-sa,uz=t?t.uz:0
  const nx=t?t.nx:0,ny=t?t.ny:0,nz=t?t.nz:1
  const c=t?t.c:1,s=t?t.s:0
  let X=t?t.x:x,Y=t?t.y:h,Z=t?t.z:z,prevA=0
  for(let i=0;i<trackSize;i++){
   let angle=-pitch,along=0
   for(let k=0;k<lens.length;k++){
    const delta=chain?.[k].bend||0
    const radius=2.44+1.39*Math.abs(delta)
    const v=clamp(.5+(i*.5-along)/(.001+2*radius),0,1)
    angle+=delta*v*v*(3-2*v)
    along+=lens[k]
   }
   if(i){
    const f=.5*Math.cos((angle+prevA)*.5),n=-.5*Math.sin((angle+prevA)*.5)
    X+=fx*f+nx*n;Y+=fy*f+ny*n;Z+=fz*f+nz*n
   }
   prevA=angle
   const sn=Math.sin(angle),cs=Math.cos(angle),m=i*stride
   const vx=fx*sn+nx*cs,vy=fy*sn+ny*cs,vz=fz*sn+nz*cs
   profile[m]=X;profile[m+1]=Y;profile[m+2]=Z
   profile[m+3]=ux*c-vx*s;profile[m+4]=uy*c-vy*s;profile[m+5]=uz*c-vz*s
   profile[m+6]=ux*s+vx*c;profile[m+7]=uy*s+vy*c;profile[m+8]=uz*s+vz*c
  }
 }
 for(let j=0;j<4;j++)bend(j)
 if(e.digits)articulation.fingers(e,bend)
 else bend(4)
 return tracks
}
// Parallel transport of a transverse axis between two 3D directions.
// The frame consists of a yaw in the bed plane and a pitch above it.
// Changing yaw on a nearly vertical bone must not turn into a twist.
function carryRoll(yaw,pitch,nextYaw,nextPitch){
 return carryArc(nextYaw-yaw,Math.sin(pitch),Math.sin(nextPitch),Math.cos(pitch),Math.cos(nextPitch))
}
function carryArc(d,a,b,ca,cb){
 return Math.atan2(Math.sin(d)*(a+b),Math.cos(d)*(1+a*b)+ca*cb)
}
// Protraction uses a spatial direction. The same weight drives the
// shoulder anchor, axillary contact and the soft fold in the sleeve.
function shoulderReach(forward,medial,down){
 return footSoft(.27,.825,forward)*footSoft(-.36,.035,medial)*footSoft(-.29,.16,down)
}
// Roll about the wrist-to-knuckle axis. The scan supplies the initial
// orientation only. A displaced hand carries angular velocity between
// frames, including across a split. The lever of each lower pad supplies
// the moment of its reaction force about the same axis.
// Attached forearms have hard stops. Keep their joint coordinate on
// one interval, not on a circle: multiple turns describe the same palm
// direction but would wind all interpolated forearm rings around the ulna.
function wristAngle(c,angle){
 const arm=clamp(c.roll||0,-1.41,1.41)*.37
 const lo=Math.max(-1.98,arm-1.675),hi=Math.min(1.98,arm+1.675)
 return clamp(angle,lo,hi)
}
function rollPalm(c,e,yaw,pitch,cp){
 const d=side(c.id),held=grab?.c===c
 e.roll??=-1.492*d
 e.rollV??=0
 // Preserve the orientation of a hanging palm as its projected axis
 // swings through the vertical. Torque acts in this transported frame.
 if(c.free&&e.lastPalmYaw!=null){
  e.roll=wrap(e.roll+carryRoll(e.lastPalmYaw,e.lastPalmPitch,yaw,pitch))
 }
 e.lastPalmYaw=yaw;e.lastPalmPitch=pitch
 if(!c.free){
  if(Math.abs(e.roll)>Math.PI)e.roll=wrap(e.roll)
  e.roll=wristAngle(c,e.roll)
 }
 const guide=c.guide
 if(!e.live&&!c.free&&!held&&!c.resting&&!guide)return
 e.live=true
 const sn=Math.sin(e.roll+(e.mount||0)),cs=Math.cos(e.roll+(e.mount||0))
 // Wrist-relative mass bias of the thenar pad and the curled fingers.
 let u=-1.05*d,v=-2.65,load=0,moment=0
 for(const span of e.palm.spans){
  if(!span.r)continue
  const p=span.b
  if(span.kind==='digit'){
   u+=.019*p.u;v+=.019*p.v
  }
  const h=digitSupport(c,p.x,p.y,p.z,span.r)
  const force=clamp(h+1.28-p.z,0,3)
  load+=force
  moment+=force*(cs*p.u-sn*p.v)
 }
 const torque=cp*(.0068*(sn*v-cs*u)+.011*moment/Math.max(1,load))
 const manual=held&&(!c.free&&grab.palmStart!=null?grab.twisting:grab.line?.quick||Math.abs(grab.roll||0)>.001)
 // At a near-vertical suspension the lever for gravity tends to zero.
 // The two sides of a grip still bear against the broad faces of the
 // palm. Allow either face to lead and relinquish that torque on release.
 // A hand suspended from a forearm has a wider support lever than
 // one held at the wrist. Distribute that moment onto either palm
 // face, without choosing a fixed side or pulling on a released hand.
 const leverage=c.edges.length>1?.077:.036
 const bearing=held&&c.free&&!load?-leverage*(1-cp)*sn*cs:0
 const goal=manual&&grab.palmStart!=null?grab.palmStart+c.roll-grab.baseRoll:c.roll
 let drive=manual?.23*(c.free?wrap(goal-e.roll):wristAngle(c,goal)-e.roll):bearing
 if(guide?.palm&&!manual&&!e.pincer&&!e.handPose){
  const p=guide.palm,u=bodyVector(relativeBone,trunk.upper,p.x,p.y,p.z,false,128)
  const s=Math.sin(yaw),c0=Math.cos(yaw),r=Math.sin(pitch)
  const across=c0*u.x+s*u.y,down=r*(c0*u.y-s*u.x)-cp*u.z
  // The forearm pronates to present its palm, rather than bending
  // the wrist sideways. Ease out near a singularity or blocked palm.
  const angle=wrap(Math.atan2(across,down)-(e.mount||0))
  const power=guide.weight*footSoft(.05,.42,across*across+down*down)
  drive+=power*clamp(.082*(wristAngle(c,angle)-e.roll),-.043,.043)/(1+.105*load)
 }
 const damp=manual?.71:guide?.palm?.67:load>0?.72:.857
 // Static friction at a loaded palm balances small changes of moment
 // when the point of support alternates between neighbouring fingers.
 // An unloaded wrist always retains its full gravitational torque.
 const rest=c.resting?clamp((c.resting.age-26)/44,0,1):
  !held&&!guide&&(e.a.lapLoad||e.b.lapLoad)?.82:0
 const friction=.033*Math.min(1,load)*rest
 const force=torque-clamp(torque,-friction,friction)
 e.rollV=clamp((e.rollV+force+drive)*lerp(damp,.48,rest),-.159,.159)
 const next=e.roll+e.rollV
 e.roll=c.free?next:wristAngle(c,next)
 if(next!==e.roll)e.rollV=0
}
// Estimate the acceleration of the metacarpal heads, including the
// rotation of the palm about its wrist. A translated pose or a rebuilt
// chain is not an impulse. Use the same fixed time step as the joints.
function palmLoad(e,z,tip){
 const {a,b}=e,x=lerp(a.x,b.x,.43),y=lerp(a.y,b.y,.43),h=lerp(z,tip,.43)
 const m=e.inertia??={x,y,h,vx:0,vy:0,vz:0,ax:0,ay:0,az:0}
 const dx=x-m.x,dy=y-m.y,dz=h-m.h
 if(dx*dx+dy*dy+dz*dz>24*24){
  m.ax=m.ay=m.az=m.vx=m.vy=m.vz=0
 }else{
  // Smooth tiny changes of supporting triangle without flattening the
  // short counter-swing at the end of a pull.
  m.ax+=.39*(clamp((dx-m.vx)*.67,-1.55,1.55)-m.ax)
  m.ay+=.39*(clamp((dy-m.vy)*.67,-1.55,1.55)-m.ay)
  m.az+=.39*(clamp((dz-m.vz)*.67,-1.55,1.55)-m.az)
  m.vx=dx;m.vy=dy;m.vz=dz
 }
 m.x=x;m.y=y;m.h=h
 return m
}
const phalanxLoad=[.331,.238,.102],phalanxExtension=[.465,.287,.134]
const phalanxFlex=[.412,.691,.38],phalanxStep=[.061,.091,.111]
// Optional contractions in the model viewer. Only the motor targets
// change. Support, pad pressure, limits and self-contact stay enabled.
const handTargets=[
 null,
 {flex:0,bend:[-.112,.056,.029],thumb:[-.051,.081],spread:.031},
 {flex:.95,bend:[.97,1.14,.65],thumb:[.69,.72],spread:0},
 {flex:0,bend:[-.056,.103,.037],thumb:[-.075,.12],spread:.144},
 {flex:.705,bend:[.731,1.006,.226],thumb:[-.075,.234],spread:0,pinch:true}
]
const handFan=[-1.22,-.34,.67,1.37,-1.41]
function stepDigits(c,e){
 if(e.id>2){
  if(e.foot?.sweep)e.foot.sweep.tick=-1
  return stepToes(c,e)
 }
 const {id,a,b}=e,mirror=side(id),spec=handBones
 const z=nodeHeight(id,a),tip=nodeHeight(id,b),pitch=Math.atan2(tip-z,dist(a,b)),yaw=downAngle(a,b)
 const sp=Math.sin(pitch),cp=Math.cos(pitch),cs=Math.cos(yaw),sn=Math.sin(yaw)
 const motion=palmLoad(e,z,tip)
 const clearance=motion.h-digitSupport(c,motion.x,motion.y,motion.h,0)
 const air=footSoft(9,23,clearance)
 const fresh=!e.digits,pose=handTargets[e.handPose]
 rollPalm(c,e,yaw,pitch,cp)
 const sr=Math.sin(e.roll+(e.mount||0)),cr=Math.cos(e.roll+(e.mount||0))
 e.digits??=spec.map(row=>row[5].map(()=>({bend:0,v:0})))
 // Resolve world gravity and inertial load into the *rolled* palm.
 // The palm-up normal reverses the flexion moment. On edge, gravity
 // instead acts about the knuckles' lateral axes. Ligaments couple
 // that movement, while a pinched finger keeps its individual drive.
 const gx=cs*motion.ax+sn*motion.ay,gy=cs*motion.ay-sn*motion.ax,gz=1+motion.az
 const along=cp*gy+sp*gz,normal=cp*gz-sp*gy
 const transverse=cr*gx+sr*normal,dorsal=cr*normal-sr*gx
 articulation.hand(c,e,cp,sp,cr,sr,air,dorsal,transverse)
 const fan=-.187*air*clamp(transverse,-1.23,1.23)*(1-.49*e.flex)
 const palm=e.digits
 palm.fan??=fan
 palm.speed=clamp(((palm.speed||0)+.127*(fan-palm.fan))*.66,-.031,.031)
 palm.fan+=palm.speed
 for(let i=0;i<5;i++){
  const chain=e.digits[i],[dx,dy,dz,r,spread,lengths,extension]=spec[i]
  const thumb=i===4
  const pressure=e.fingers[i],pull=e.pincer?.op.f===i?e.pincer:e.bonded?.[i]
  chain.splay=mirror*spread*(1-(thumb?.16:.33)*pressure)+.011*(i-1.5)*sr
  if(i===3)chain.splay+=mirror*.039*clamp(air+pressure-.1,0,1)
  if(thumb)chain.splay-=mirror*(.025+.054*air-.034*pressure)
  chain.splay+=palm.fan*(thumb?.38:1)
  if(c.guide?.palm&&!pose&&!pull)chain.splay+=mirror*handFan[i]*(c.guide.lap?.041:.017)*c.guide.weight
  if(pose||chain.previewFan){
   const aim=pose?.pinch?(i===0?.181:i===4?-.186:0):(pose?.spread||0)*handFan[i]
   chain.previewFan=lerp(chain.previewFan||0,aim,.24)
   if(Math.abs(chain.previewFan)<.00001)chain.previewFan=0
   chain.splay+=mirror*chain.previewFan
  }
  // A fine grip drives a single digit. The splay spring decays into the
  // regular hand pose and only moves away from its neighbours.
  if(pull||chain.bias){
   const aim=pull?pull.fan-chain.splay:0
   chain.bias=lerp(chain.bias||0,aim,pull?.32:.204)
   if(!pull&&Math.abs(chain.bias)<.00008)chain.bias=0
   const delta=chain.bias*mirror
   // An isolated finger has room to move sideways when it is
   // lifted clear of the adjacent fingers. Keep contacts narrow
   // while the knuckles still share the same plane.
   const reach=neighbour=>.045+.103*footSoft(.16,.64,Math.abs(chain[0].bend-(e.digits[neighbour]?.[0].bend??0)))
   chain.splay+=mirror*(thumb?delta:clamp(delta,i===0?-.315:-reach(i-1),i===3?.318:reach(i+1)))
  }
  const ray=e.arch?.ray[i]
  if(ray){
   const tip=ray.side*mirror*(thumb?.23:.192)
   // Permit contact to fan a free finger even when no tool is active.
   chain.splay+=clamp(tip,thumb||i===0?-.24:-.071,thumb||i===3?.24:.071)
  }
  const ca=Math.cos(chain.splay),sa=Math.sin(chain.splay)
  const hinge=thumb?thumbBase(e,e.opposition||0):fingerBase(e,i,sa*mirror,ca)
  const ox=hinge?hinge.x:dx,oy=hinge?hinge.y:dy,oz=hinge?hinge.z:dz
  const x=mirror*ox*cr-oz*sr,y=oy*cp-(mirror*ox*sr+oz*cr)*sp
  let X=a.x+cs*x-sn*y,Y=a.y+sn*x+cs*y,H=z+sp*oy+cp*(ox*mirror*sr+oz*cr)
  const fx=hinge?mirror*hinge.fx:sa,fy=hinge?hinge.fy:ca,fz=hinge?hinge.fz:0
  const nx=hinge?mirror*hinge.nx:0,ny=hinge?hinge.ny:0,nz=hinge?hinge.nz:1
  const forward=sp*fy+cp*(sr*fx+cr*fz),down=sp*ny+cp*(sr*nx+cr*nz)
  const axial=fx*transverse+fy*along+fz*dorsal
  const across=nx*transverse+ny*along+nz*dorsal
  const passive=(.34+.66*air)*(1-pressure*.52)*(thumb?.56:1)
  let curl=-extension
  let reach=lengths[0]+lengths[1]+(lengths[2]||0)
  for(let j=0;j<lengths.length;j++){
   const seg=chain[j],L=lengths[j],radius=r*(1-.13*j)
   // The centre of mass lies beyond this joint. Include part of the
   // next segment's rotation in its lever, so a vertical hanging finger
   // straightens under load without flattening the other knuckles.
   const lever=curl+seg.bend+.26*(chain[j+1]?.bend||0)
   const torque=clamp(across*Math.cos(lever)+axial*Math.sin(lever),-1.35,1.45)
   const rest=relaxedBend[i]
   const relaxed=rest[j]+(!thumb?.014*(1-air):0)+pressure*phalanxFlex[j]*(thumb?.64:i<2?.74:1)
     +passive*torque*(torque>0?phalanxLoad[j]:phalanxExtension[j])
   // Relax a placed palm instead of balancing it on one curled digit.
   const contact=c.resting||c.guide?.lap?clamp((digitSupport(c,X,Y,H,r)+17-H)/15,0,1):0
   const reaction=(ray?.bend[j]||0)*(j===0?.31:j===1?.52:.37)
   let aim=relaxed*(1-contact*(thumb?.28:.68))
   if(c.guide?.palm&&!pose&&!pull){
    // Separate resting tension at each knuckle. The outer fingers
    // curl progressively. A bearing fingertip opens its own chain.
    const onLap=c.guide.lap
    const flex=thumb?(onLap?.032:.115):onLap?.02+i*.019:.12+i*.058
    const tone=rest[j]*(onLap?.36:.82)+phalanxFlex[j]*flex+.065*torque
    aim=lerp(aim,tone*(1-.69*contact),.78*c.guide.weight)
   }
   if(pose&&(!pose.pinch||i===0||thumb))
    aim=(thumb?pose.thumb:pose.bend)[j]+.055*torque
   if(e.toolGrip&&!pose&&!pull){
    // Give the thumb and three finger joints distinct closing moments.
    // Leave the existing floor stop and individual fingertip drives live.
    const wrap=thumb?(j?.72:.67):j===0?.76+.034*i:j===1?1.31:.76
    const pad=e.toolGrip.pads[i]
    aim=lerp(aim,wrap*(pad+.08*contactResponse.level),(.92-.32*contact)*footSoft(0,.35,pad))
   }
   const target=(pull?pull.angles[j]:aim)+reaction*(pull?.54:1)
   const spring=pull?.339:.185-.017*j-.009*i
   if(fresh)seg.bend=j===2?(target*spring+.095*.58*chain[1].bend)/(spring+.095):target
   const couple=j===2?(pull?.027:.095)*(.58*chain[1].bend-seg.bend):0
   seg.v=(seg.v+(target-seg.bend)*spring+couple)*(.715+.014*j)
   const hi=pull?(j===0?(thumb?1.05:1.39):j===1?(thumb?1.273:1.62):1.08):j===1?1.48:1.15
   let bend=clamp(seg.bend+seg.v,pull&&j===0?-.485:-.29,hi)
   // Evaluate the fingertip in world space after palm roll and spread.
   // Correct only the flexion needed to stay above the local support.
   const sample=angle=>{
    const f=Math.cos(angle),g=Math.sin(angle)
    const u=fx*f-nx*g,v=fz*f-nz*g
    const vx=cr*u-sr*v,vy=cp*(fy*f-ny*g)-sp*(sr*u+cr*v)
    seg.x=X+L*(cs*vx-sn*vy);seg.y=Y+L*(sn*vx+cs*vy)
    seg.z=H+L*(forward*f-down*g)
    return down*f+forward*g
   }
   if(e.toolGrip&&!pose&&!pull)bend=e.toolGrip.stop(X,Y,H,seg,radius,bend,curl,sample)
   const moment=sample(curl+bend)
   const floor=digitSupport(c,seg.x,seg.y,seg.z,radius,seg)
   // A strand can support part of a fingertip without lifting all
   // distal segments in line. Let the next hinge settle into the
   // neighbouring gap. The mesh test supplies the final stop.
   const soft=seg.fibre&&c.resting&&!pull&&!c.free
   const leverArm=soft?L+.23*(reach-L):reach
   const depth=floor-H-(seg.z-H)*leverArm/L-(soft?.195*radius:0)
   if(depth>0&&Math.abs(moment)>.15){
    const correction=clamp(depth/(leverArm*moment),-.46,.46)
    bend=clamp(bend-correction,thumb?-.18:-.48,hi)
    if(seg.v*correction>0)seg.v=0
   }
   if(!fresh){
    const limit=thumb?.068:phalanxStep[j]
    let step=clamp(bend-seg.bend,-limit,limit)
    if(Math.abs(step)>=limit)seg.v=step*.74
    // Dampen alternating flexion and extension as the pads settle on
    // a fold. Lifting the wrist immediately releases this resistance.
    if(c.resting&&!pull&&!pose&&!e.toolGrip){
     const response=1-.73*clamp((c.resting.age-23)/31,0,1)
     step*=response;seg.v*=response
    }
    bend=seg.bend+step
   }
   seg.bend=bend;curl+=bend
   sample(curl)
   X=seg.x;Y=seg.y;H=seg.z
   reach-=L
  }
  chain.tipZ=H
 }
 if(e.contacts)fingerVolumes(e)
}
function smoothPull(u){return clamp(u*10,0,1)}
// Dry friction starts only after a real placement. A dropped part still
// falls under gravity, and loses its grip when the support is removed.
function placement(c,held){
 if(held){
  if(!c.dragged){
   // A limb already carrying another one can slide out from underneath
   // without the crossing being reclassified on the first pointer move.
   c.above=simulation.chains.filter(o=>o!==c&&o.resting&&!o.above?.includes(c))
  }
  c.dragged=grab.n;c.resting=null;return
 }
 if(c.dragged){
  const aim=c.dragged;c.dragged=null
  if(!overSupport(c)){c.above=null;return}
  c.resting={aim,roll:c.roll||0,age:0,miss:0}
  for(const n of c.nodes){
   n.restX=n.x;n.restY=n.y;n.loadAge=0;n.locked=false
   n.px=lerp(n.x,n.px,.22);n.py=lerp(n.y,n.py,.22)
   n.liftV=Math.min(0,n.liftV||0)*.35
  }
 }
 const r=c.resting
 if(!r)return
 r.age++
 // A leg can slide to a new prop. For a palm the contact moves
 // between the carpus, knuckles and fingertips. Rely on the local
 // load latches below so pulling the lower arm away does not also
 // haul the upper wrist sideways for another 38 steps.
 if(c.id>=5&&r.support){
  if(grab?.c===r.support||!simulation.chains.includes(r.support))r.slide=38
  if(r.age-r.supportAge>6&&grab?.c!==r.support)r.support=null
 }
 if(r.slide&&--r.slide===0){
  const n=r.aim,x=n.x-n.restX,y=n.y-n.restY
  const k=Math.min(1,5.5/Math.max(.001,Math.hypot(x,y)))
  n.restX+=x*k;n.restY+=y*k
 }
 // The selected joint sets the landing point. The other joints can slide
 // as their height changes. Anchor each one where it actually bears a
 // load, releasing it independently when that support moves away.
 for(const n of c.nodes){
  if(!n.invMass||c.free)continue
  const loaded=n.loadAge>0
  if(loaded&&!n.locked&&n!==r.aim){n.restX=n.x;n.restY=n.y}
  if(loaded)n.loadAge--
  n.locked=loaded
 }
 if(r.age%5===0){
  r.miss=overSupport(c)?0:r.miss+1
  if(r.miss>=3){c.resting=null;c.above=null}
 }
}
// On a common Z axis a dangling shin and a detached foot see the same
// gravity and floor. Once below the bed frame, the mattress cannot catch
// them from above. The solid rails and undercarriage still participate.
function belowBed(x,y,z){
 return z< -91||overEdge(x,y)>0
}
function floorContactZ(z){
 if(z>=wardFloorZ+3)return z
 const gap=z-wardFloorZ
 const pad=.5*(gap+Math.sqrt(gap*gap+.024))
 return wardFloorZ+pad*(1-.002/3)
}
// A moving cuff is applied after the legs have been projected. Undo
// the rounded contact pad locally before applying its normal offset.
// For p=(g+sqrt(g*g+.024))/2 the original gap is p-.006/p.
function offsetFloorContact(z,amount){
 if(z>=wardFloorZ+3)return floorContactZ(z+amount)
 const p=(z-wardFloorZ)/(1-.002/3)
 if(p<=.0001)return wardFloorZ
 return floorContactZ(wardFloorZ+p-.006/p+amount)
}
function onLegFloor(c){
 return c.id>=5&&(c.free||c.overhang)
}
// Keep the hip attached when a leg hangs over the side. A small dead
// band at the rim avoids switching the rest servo on and off at contact.
function updateOverhang(c,held){
 if(c.free||c.id<5)return
 const atEdge=c.nodes.some(n=>n.invMass&&overEdge(n.x,n.y)>(c.overhang?-7:2))
 const below=c.nodes.some(n=>n.invMass&&nodeHeight(c.id,n)< -37)
 c.overhang=below||atEdge&&!held
}

// Shared acceleration in bed units at 60 Hz. Air resistance is weak;
// large damping belongs at a supported patch, never in mid-air.
function fallSpeed(v){return clamp(v*.985-.526,-10.8,10.8)}
function freeFall(c,n){
 const vx=n.x-n.px,vy=n.y-n.py
 const ground=n.prevLift< -130&&(n.supported||n.floorLoad>0)
 const swinging=grab?.c===c&&c.free&&(c.id<3||c.edges.at(-1).foot)
 const returning=c.guide?.returning
 const lap=n.lapLoad>0&&!c.guide&&grab?.c!==c
 if(n.lapLoad>0)n.lapLoad--
 const drag=c.resting?.37:lap?.32:ground?.57:n.supported?.7:returning?.74:swinging?.927:c.overhang?.927:.967
 if(n.floorLoad>0)n.floorLoad--
 n.supported=false
 n.px=n.x;n.py=n.y
 n.x+=clamp(vx*drag,-11,11);n.y+=clamp(vy*drag,-11,11)
 n.lift=(n.lift||0)+(n.z||0)
 n.prevLift=n.lift
 const vz=(n.liftV||0)+(n.vz||0)
 n.liftV=c.resting||ground?clamp((vz-.48)*(ground?.73:.868),-3.8,9.6):fallSpeed(returning?vz*.77:vz)
 n.z=n.vz=0
 n.lower=wardFloorZ-bindHeight(c.id,n)
 if(c.id>=5&&n.by===joints[c.id][3]&&n.lift< -117)n.lower-=footGuideClearance(c,n)
 n.lift=Math.max(n.lower,n.lift+n.liftV)
}
// Use the same shoulder frame for a supported and a hanging arm.
const anchorPoint={},relativeBone={}
// The shoulder blade turns on the ribs and carries the outer end of
// the clavicle. Measure elevation in chest coordinates. Only the
// unsupported hanging load uses world gravity. Contacts and pins use
// this origin. A detached shoulder has no leverage on the girdle.
function shoulderPlane(forward){return footSoft(.67,.32,Math.abs(forward))}
function overheadReach(down,forward){
 // Reaching forward protracts the shoulder. Only the remaining
 // motion towards the head needs superior and lateral travel.
 return footSoft(.12,-.98,down)*shoulderPlane(forward)
}
function bladeTravel(down,lift){return lift*footSoft(-.19,-.95,down)}
// Sample the shoulder once at integration. Four successive pin passes
// can rotate the carrier, but must not advance the joint four times.
const nextGirdle={}
function sampleGirdle(out,c,n,shift){
 const previous=Math.min(0,c.clavicle||0)
 out.clavicle=out.bladeSlide=out.protraction=0
 // A split through the shoulder blade interrupts the glide surface,
 // just as it does for the armhole. The upper fragment owns the socket.
 if(c.free||c.socket||!c.edges.length||trunk.cuts[0]?.y<166)return
 const {b,len}=c.edges[0],id=c.id
 if(len<8)return
 const v=bodyVector(relativeBone,shift,b.x-n.x,b.y-n.y,nodeHeight(id,b)-nodeHeight(id,n),true,128)
 const length=Math.hypot(v.x,v.y,v.z)
 if(length<1)return
 const down=v.y/length
 // The upper arm drives most of the rotation. A straight elbow
 // transmits the last part of an overhead reach or a downward pull.
 let extension=0
 if(c.edges[1]&&(down>.54||down<-.19)){
  const fore=c.edges[1],w=fore.b,z=nodeHeight(id,b)
  const line=(b.x-n.x)*(w.x-b.x)+(b.y-n.y)*(w.y-b.y)+(z-nodeHeight(id,n))*(nodeHeight(id,w)-z)
  extension=footSoft(.86,.997,line/Math.max(length*fore.len,.01))
 }
 if(down>=.12){
  // Only a trailing, extended arm loads the shoulder downwards.
  // Let the load fade when the elbow or wrist comes to rest.
  const w=c.edges[1]?.b
  const free=c.overhang&&!b.supported&&!b.floorLoad&&!w?.supported&&!w?.floorLoad
  const gravity=free?footSoft(.46,.95,(nodeHeight(id,n)-nodeHeight(id,b))/length):0
  const pull=Math.max(c.traction||0,.38*gravity)
  const target=-.055*pull*extension*footSoft(.54,.97,down)*footSoft(8,32,len)
  const angle=lerp(previous,target,.38)
  out.clavicle=angle<-.0002?angle:0
  return
 }
 const lift=overheadReach(down,v.z/length)*footSoft(8,32,len)
 const rotation=bladeTravel(down,lift)
 out.clavicle=.28*lift+.122*rotation*(.72+.28*extension)
 // The scapula initially glides out, then turns upward around the
 // ribs. Continuing the lateral slide to full elevation leaves the
 // humerus too far from the ear even with a straight elbow.
 out.bladeSlide=rotation*(7.8-5.1*footSoft(.16,1,rotation))
 out.protraction=12.3*rotation*footSoft(.015,.29,v.z/length)
}
function limbOrigin(out,c,n,shift,joint=c){
 const id=c.id,d=side(id),sway=id<3?spine.neck.x-314:0
 bodyPoint(out,shift,n.bx+sway*.91,n.by+sway*d*.36,bindHeight(id,n))
 if(id>2||!joint.clavicle)return out
 // Preserve the clavicle length as the blade slides and the outer
 // end of the shoulder girdle comes up and around the ribs.
 const rise=32*Math.sin(joint.clavicle),forward=joint.protraction
 const glide=joint.bladeSlide+Math.sqrt(32*32-rise*rise-forward*forward)-32
 const v=bodyVector(relativeBone,shift,d*glide,-rise,forward,false,128)
 out.x+=v.x;out.y+=v.y;out.z+=v.z
 return out
}
function anchorRoot(c,n,shift){
 const h=bindHeight(c.id,n)
 if(c.id<3){sampleGirdle(c,c,n,shift);c.traction=0}
 limbOrigin(anchorPoint,c,n,shift)
 n.px=n.x=anchorPoint.x
 n.py=n.y=anchorPoint.y
 n.prevLift=n.lift=anchorPoint.z-h
 n.liftV=n.z=n.vz=0
}
function poseSocket(c){
 // Keep both ends in the chest frame. A tiny free lever turns a single
 // contact correction into a large change in angle at the cut surface.
 const {id}=c,e=c.edges[0],{a,b,len}=e
 anchorRoot(c,a,trunk.upper)
 const tilt=Math.atan2(spine.neck.x-314,230-spine.neck.y)
 const dz=bindHeight(id,b)-bindHeight(id,a)
 const span=Math.sqrt(Math.max(0,len*len-dz*dz))
 const yaw=tilt-side(id)*Math.atan2(7.2,65)
 const delta=bodyVector(relativeBone,trunk.upper,-Math.sin(yaw)*span,Math.cos(yaw)*span,dz,false,128)
 b.px=b.x=a.x+delta.x
 b.py=b.y=a.y+delta.y
 b.prevLift=b.lift=a.lift+delta.z-dz
 b.z=b.vz=b.liftV=c.roll=c.rollV=e.soft=e.softV=0
}
function predict(c){
 const arm=c.id<3,shift=c.free?fixedBase:arm?trunk.upper:pelvisShift()
 const heldChain=grab?.c===c
 const pinned=simulation.anchors?.body&&simulation.anchors.mounted(c)
 if(arm)c.edges.at(-1).palmLoaded=false
 if(pinned)c.dragged=c.resting=null
 else placement(c,heldChain)
 updateOverhang(c,heldChain)
 if(!c.free){
  if(arm)c.overhang=!bedPresent()||shift.z< -1||Math.abs(shift.x)>145
  else if(shift.z< -1)c.overhang=true
  if(pinned||c.guide||localMount(shift)||shift.mark||neckJoint.mark)c.overhang=true
  if(c.resting&&c.overhang&&(shift.z< -1||localMount(shift))){
   // A leg supported by its mate on the floor has the same static
   // friction as on the mattress. Release as soon as the carrier lifts.
   const base=arm?null:rig[11-c.id]?.main
   if(!base||!base.nodes.some(n=>n.floorLoad>0))c.resting=null
  }
 }
 if(c.axial&&!c.guide&&!c.bearing?.grip&&!c.bearing?.layer){c.axial*=.949;if(Math.abs(c.axial)<.0001)c.axial=0}
 const rest=c.resting,loose=c.free
 const twist=heldChain&&grab.spatial?grab.roll:loose?(heldChain&&grab.roll?grab.roll:c.roll):
  heldChain?clamp((grab.roll||0)+(grab.x-grab.startX)*.003,arm?-1.41:-.74,arm?1.41:.74):rest?.roll||0
 c.rollV=((c.rollV||0)+(twist-(c.roll||0))*.18)*.76
 if(arm&&!loose)c.rollV=clamp(c.rollV,-.254,.254)
 const roll=(c.roll||0)+c.rollV
 c.roll=loose?roll:clamp(roll,arm?-1.41:-.76,arm?1.41:.76)
 if(c.roll!==roll)c.rollV=0
 if(loose||c.overhang){
  const palm=c.edges.at(-1)
  if(arm&&palm.b.by===joints[c.id][3]){
   // Release the initial forearm pronation over several ticks.
   c.twistLag=(c.twistLag??wrap(c.roll-(palm.roll??c.roll)))*.904
  }
  for(const n of c.nodes){
   if(!n.invMass){anchorRoot(c,n,shift);continue}
   freeFall(c,n)
   if(!c.guide&&c.bearing?.grip&&n===c.nodes[2])n.lift=Math.max(n.lower,n.lift-1.45*c.bearing.press)
   // Static friction belongs to the support contact, even when the
   // chain is outside the bed chart. Limit only tangential slip while
   // the bearing is active. A falling or lifted foot is always free.
   if(rest&&rest.aim===n&&!rest.slide&&(n.locked||rest.support)){
    const dx=n.restX-n.x,dy=n.restY-n.y
    const k=Math.min(.62,.81/Math.max(.01,Math.hypot(dx,dy)))
    n.x+=k*dx;n.y+=k*dy
   }
  }
  return
 }
 for(let i=0;i<c.nodes.length;i++){
  const n=c.nodes[i]
  n.lower=undefined
  n.prevLift=n.lift||0
  const held=grab?.c===c&&n.invMass
  const j=held?c.nodes.indexOf(grab.n):0
  const weight=held?Math.max(0,1-Math.abs(i-j)*(i<j?.29:.43)):0
  const lift=held?clamp(grab.spatial?grab.height:
   Math.hypot(grab.x-grab.startX,grab.y-grab.startY)*.3+(grab.raise||0)+(grab.depthLift||0),0,arm?124:134):0
  let height=weight*lift
  if(held&&!c.free&&i===1&&j>1){
   // The knee leads as the heel moves toward the hips. A pulled wrist
   // leaves the elbow lower, so the forearm can flex out of the bed plane.
   const shortened=clamp((grab.startY-grab.y)/(arm?110:165),0,1)
   if(arm)height=lift*.48
   else{
    const hip=c.nodes[0],ankle=c.nodes[2]
    const dx=ankle.bx+grab.x-grab.startX-hip.x,dy=ankle.by+grab.y-grab.startY-hip.y
    const planar=Math.hypot(dx,dy),dz=lift-16
    const reach=Math.max(1,Math.hypot(planar,dz))
    const peak=Math.sqrt(Math.max(0,120*120-.25*reach*reach))
    height=Math.max(lift*.68,Math.min(111,10+dz*.5+peak*planar/reach)*smoothPull(shortened))
   }
  }
  if(n.by===joints[c.id][3]&&i>0&&j<i){
   const joint=c.nodes[i-1],high=joint.lift||0
   const drop=arm?articulation.hang(c,joint):ankleDrop(c,joint)
   height=Math.max(0,high-drop-clamp((joint.liftV||0)*.53,-5,5))
  }
  const end=n.by===joints[c.id][3]
  if(waking.active&&arm&&!rest&&!grab&&!loose){
   const flex=waking.curl*(c.id===1?1:.74)
   height+=flex*(i===1?.96:i===2?3.46:1.24)
  }
  if(contactResponse.level&&!loose&&!grab&&!c.guide&&!rest&&!n.locked&&!localMount(limbBase(c.id))){
   const centre=contactResponse.site==='vagina'||contactResponse.site==='mouth'
   const strength=contactResponse.id===c.id?1:centre?(arm?.69:1):.32
   height+=contactResponse.level*strength*(arm?(i===2?3.7:1.32):(i===1?5.73:1.43))
  }
  if(end&&j===i&&i>0)height=Math.min(height,(c.nodes[i-1].lift||0)+18)
  // A hanging hand or foot can rotate below the mattress plane. The
  // wrist/ankle retains its own support and the digits curl independently.
  const sag=end?clamp(overEdge(n.x,n.y)/30,0,1)*(arm?17:14):0
  height-=sag*(1-clamp(height/26,0,1))
  // Load is concentrated near the carpus, not at the tips. A pair of
  // touching mid-shafts must still allow the wrist to rotate downwards.
  const gravity=arm&&!c.free&&rest?(n.by===263?.62:n.by===311?.27:.226):.34
  // Warm-start only a measurable support load. Without this, the wrist
  // falls through the moving surface on every tick and the next contact
  // projection kicks it back up. The latch expires in five free steps.
  const support=arm&&rest&&n.locked&&!rest.slide?footSoft(12,36,rest.age):0
  n.liftV=rest&&n.invMass?Math.max(-3.5,Math.min(0,n.liftV||0)*(.88-.42*support)-gravity*(1-.719*support)):
   ((n.liftV||0)+(height-(n.lift||0))*(held?.18:.09))*(held?.72:.79)
  n.lift=clamp((n.lift||0)+n.liftV,-sag,140)
  if(n.lift<=-sag)n.liftV=0
  if(!n.invMass){
   anchorRoot(c,n,shift)
   continue
  }
  const drag=rest?.34:c.free?(n.z>0?.973:.887):(i===3?.851:.87)
  const vx=clamp((n.x-n.px)*drag,-11,11),vy=clamp((n.y-n.py)*drag,-11,11)
  n.px=n.x;n.py=n.y
  n.x+=vx;n.y+=vy
  if(c.free){
   if(n.z||n.vz){n.z+=n.vz;n.vz-=.38}
   if(n.z<0){n.z=0;n.vz=Math.abs(n.vz)>1.45?-n.vz*.26:0}
  }else if(!rest){
   const stiffness=grab?.c===c?.003:(arm?.021:.018)
   n.x+=(n.bx+shift.x-n.x)*stiffness
   n.y+=(n.by+shift.y-n.y)*stiffness
  }
  if(rest&&!c.free&&(rest.aim===n||n.locked&&(!arm||!end))){
   const dx=n.restX-n.x,dy=n.restY-n.y
   const k=Math.min(arm&&n!==rest.aim?.043:rest.slide?.09:.26,1.3/Math.max(.01,Math.hypot(dx,dy)))
   n.x+=k*dx;n.y+=k*dy
  }
 }
}
// When the wrist crosses in front of the chest, the elbow should swing
// out of the way. Bias it toward the outward half of the two-bone IK
// circle. The grab, contact and joint constraints still get the final say.
function guideElbow(c){
 if(c.free||c.id>=3||c.nodes.length<3||localMount(trunk.upper))return
 const [a,b,w]=c.nodes,d=side(c.id)
 if(c.resting){
  const r=c.resting
  // With two fixed endpoints the elbow is free to swivel around the
  // shoulder-wrist axis. Project gravity onto that tangent. Near the top
  // of the arc a tiny outward bias avoids a motionless inverted hinge.
  if(r.foreLoad>0){r.foreLoad--;return}
  if(r.aim===b||w.by<250||!b.lift)return
  const za=nodeHeight(c.id,a),zb=nodeHeight(c.id,b),zw=nodeHeight(c.id,w)
  const strength=clamp((zb+11)/18,0,1)*clamp((zb-zw+17)/22,0,1)
  if(!strength)return
  const x=w.x-a.x,y=w.y-a.y,z=zw-za
  const u=b.x-a.x,v=b.y-a.y,h=zb-za
  const tx=y*h-z*v,ty=z*u-x*h,tz=x*v-y*u
  const l=Math.hypot(tx,ty,tz)
  if(l<.05)return
  const sense=Math.abs(tz)>.14*l?-Math.sign(tz):d*Math.sign(tx)
  const amount=(.84+.76*Math.abs(tz)/l)*sense*strength/l
  b.x+=tx*amount;b.y+=ty*amount;b.lift=Math.max(0,b.lift+tz*amount)
  return
 }
 if(c!==grab?.c||grab.n.by<250)return
 const L=c.edges[0].len,M=c.edges[1].len
 const reach=grab.edge===c.edges[2]?grab.k:0
 const x=grab.x-a.x+reach*(w.x-grab.edge.b.x)
 const y=grab.y-a.y+reach*(w.y-grab.edge.b.y)
 const z=nodeHeight(c.id,w)-nodeHeight(c.id,a)
 const len=Math.max(.1,Math.sqrt(x*x+y*y+z*z))
 const q=clamp(len,38,L+M-.01)
 const u=(L*L-M*M+q*q)/(2*q)
 const v=Math.sqrt(Math.max(0,L*L-u*u))
 const nx=x/len,ny=y/len,nz=z/len
 const angle=clamp(.0035*(grab.startY-grab.y),0,.55)
 const dot=d*nx+angle*ny-.26*nz
 const px=d-dot*nx,py=angle-dot*ny,pz=-.26-dot*nz
 const scale=v/Math.max(.01,Math.hypot(px,py,pz))
 const weight=clamp((135-len)/72,.1,1)*.183
 b.x+=clamp(a.x+nx*u+px*scale-b.x,-32,32)*weight
 b.y+=clamp(a.y+ny*u+py*scale-b.y,-32,32)*weight
}
// Passive hip resistance rises at deep flexion. With a lifted heel,
// the extension moment at the knee alone can keep a thigh balanced
// against its stop and feed an endless lateral swing into the foot.
// Turn the complete unsupported leg about the pelvic axis once per tick.
// A planted shin, crossed leg or grip takes over before this runs.
function relaxHip(c){
 if(c.guide||c.resting||c.bearing?.grip||c.bearing?.layer||grab?.c===c||c.nodes.length<3)return
 const {id,nodes}=c,[a,b]=nodes,base=limbBase(id)
 if(b.by!==joints[id][1]||base.gone)return
 for(let i=1;i<nodes.length;i++)if(nodes[i].floorLoad>0||nodes[i].supported||nodes[i].lapLoad>0)return
 const h=nodeHeight(id,a)
 const v=bodyVector(relativeBone,base,b.x-a.x,b.y-a.y,nodeHeight(id,b)-h,true,278)
 if(v.z<=0)return
 const pitch=Math.atan2(v.z,v.y)
 const range=clamp((s.mobility??100)*.01,.8,1.07)
 let twist=.015*footSoft(1.52*range,2.12*range,pitch)
 if(!base.frame.grounded){
  // With the pelvis suspended, a straight knee tensions the hamstrings
  // before the hip reaches its stop. Let the leg trail the pelvis so
  // the first toe contact can slide forward. A bent knee unloads it.
  const ankle=nodes[2],x=ankle.x-b.x,y=ankle.y-b.y,z=nodeHeight(id,ankle)-nodeHeight(id,b)
  const dot=(x*(b.x-a.x)+y*(b.y-a.y)+z*(nodeHeight(id,b)-h))/
   (Math.hypot(v.x,v.y,v.z)*Math.hypot(x,y,z)||1)
  twist=.0055*footSoft(.82*range,1.52*range,pitch)*footSoft(.6,.98,dot)
 }
 if(!twist)return
 const axis=bodyVector(relativeBone,base,1,0,0,false,278)
 for(let i=1;i<nodes.length;i++){
  const n=nodes[i],x=n.x-a.x,y=n.y-a.y,z=nodeHeight(id,n)-h
  n.x+=twist*(axis.z*y-axis.y*z)
  n.y+=twist*(axis.x*z-axis.z*x)
  n.lift=Math.max(n.lower??0,n.lift+twist*(axis.y*x-axis.x*y))
 }
}
// At deep flexion gravity pulls a raised heel further past the knee.
// Passive extension from the front of the thigh keeps the leg from
// balancing indefinitely at the angular stop. Rotate the *whole* distal
// chain by the same small impulse, leaving the ankle's own angle intact.
function relaxKnee(c){
 if(c.nodes.length<3||grab?.c===c||c.bearing?.grip||c.bearing?.layer)return
 const {id,nodes}=c,[a,b,h]=nodes,z=nodeHeight(id,b)
 const ax=b.x-a.x,ay=b.y-a.y,az=z-nodeHeight(id,a)
 const bx=h.x-b.x,by=h.y-b.y,bz=nodeHeight(id,h)-z
 const scale=Math.hypot(ax,ay,az)*Math.hypot(bx,by,bz)
 if(scale<1)return
 const dot=(ax*bx+ay*by+az*bz)/scale
 if(dot>.78)return
 const x=by*az-bz*ay,y=bz*ax-bx*az,w=bx*ay-by*ax
 // The hamstrings and calf meet at high flexion. Their passive
 // resistance increases smoothly, especially when the foot is hanging
 // beyond vertical with no supporting surface to balance its weight.
 const braced=h.supported||h.floorLoad>0||nodes[3]?.supported||nodes[3]?.floorLoad>0
 const recoil=.0078+footSoft(.12,-.73,dot)*(braced?.0038:.0124)
 const torque=recoil*footSoft(.78,-.24,dot)/Math.max(.22*scale,Math.hypot(x,y,w))
 for(let j=2;j<nodes.length;j++){
  const n=nodes[j],u=n.x-b.x,v=n.y-b.y,r=nodeHeight(id,n)-z
  n.x+=torque*(y*r-w*v)
  n.y+=torque*(w*u-x*r)
  n.lift=Math.max(n.lower??0,n.lift+torque*(x*v-y*u))
 }
}
// A damped return torque lets the hand or foot lag behind the parent
// bone. Apply once per fixed step, independent of constraint iterations.
function relaxJoint(c){
 if(c.id>=5&&c.overhang&&!c.free&&(trunk.parts.length||neckJoint.mark||turned(trunk.upper))){
  relaxHip(c);relaxKnee(c)
 }
 const e=c.edges.at(-1),prev=c.edges.at(-2)
 if(!prev||e.a.by!==joints[c.id][2])return
 // A hanging wrist has no stable azimuth. A planar return torque can
 // pump it through a full turn every time the hand passes the plumb line.
 if(c.id<3&&(c.free||simulation.machine?.loaded&&localMount(limbBase(c.id))))
  return articulation.freeWrist(c,e,prev)
 if(c.resting){
  if(c.free||c.id>=3)return
  const wrist=nodeHeight(c.id,e.a)
  const slope=(wrist-nodeHeight(c.id,e.b))/e.len
  const hinge=(wrist-nodeHeight(c.id,prev.a))/prev.len+slope
  // Once unloaded, let a raised carpus settle between its neighbours.
  // This is a one-sided moment. Gravity and contact determine height.
  const flex=clamp((hinge-.12)*1.54,0,1)
  // A forearm may rest on a lower support after the carrier moves.
  // Respect the current world limit rather than raising it to bed height.
  e.a.lift=Math.max(e.a.lower??0,e.a.lift-flex)
  if(prev.a.invMass)prev.a.lift+=flex*.42
  // A palm braced on another arm can take the counter-moment there.
  // Once the same short load latch as the wrist has expired, return
  // it to the hand as well. Otherwise the fingers dive and lever the
  // wrist upwards when a supporting arm slips out from underneath.
  const last=c.resting.palmAge
  if(last!=null&&c.resting.age-last>5)e.b.lift+=flex*.64*footSoft(.1,.54,slope)
  return
 }
 if(!c.free&&c.id>=5&&e.foot&&c.edges.length===3&&localMount(limbBase(c.id))){
  if(grab?.c!==c)mountedAnkle(c,e,prev,false,true)
  return
 }
 const {a,b}=e,angle=downAngle(a,b)
 const delta=wrap(angle-downAngle(prev.a,a)-e.rest+prev.rest)
 const speed=wrap(delta-(e.lastBend??delta))
 e.lastBend=delta
 const k=grab?.edge===e?.017:c.id<3?.048:.078
 const turn=clamp(k*delta+speed*.145,-.09,.09)*e.len
 b.x+=Math.cos(angle)*turn;b.y+=Math.sin(angle)*turn
}
// Bound the displacement in each fixed step. Projecting a large cursor
// jump all at once can move a hand across the centre of an obstacle and
// flip the bend direction by 180 degrees in the next iteration.
function limitTravel(c){
 for(const n of c.nodes){
  if(!n.invMass)continue
  const x=n.x-n.px,y=n.y-n.py,z=(n.lift||0)-n.prevLift
  const d=x*x+y*y+z*z
  const limit=c.free?17:n.by===joints[c.id][3]?17.5:13.8
  if(d<=limit*limit)continue
  const k=limit/Math.sqrt(d)
  n.x=n.px+x*k;n.y=n.py+y*k;n.lift=n.prevLift+z*k
 }
}
// The angular gradient acts on all three nodes, including the parent.
// Applying a yaw correction only to the last bone can invert the hinge
// and feed energy back into it when the joint is close to fully flexed.
function bendLimit(p,e,angle){
 const {a,b}=e,anchor=p?.a
 const ax=anchor?a.x-anchor.x:0,ay=anchor?a.y-anchor.y:0
 const bx=b.x-a.x,by=b.y-a.y
 const ll=Math.max(.1,ax*ax+ay*ay),rr=Math.max(.1,bx*bx+by*by)
 const g1=-ay/ll,g2=ax/ll,h1=-by/rr,h2=bx/rr
 const w1=anchor?.invMass||0,w2=a.invMass,w3=b.invMass
 const den=w1*(g1*g1+g2*g2)+w2*((g1+h1)**2+(g2+h2)**2)+w3*(h1*h1+h2*h2)
 const f=clamp(angle,-.125,.125)*.66/Math.max(.000001,den)
 if(w1){anchor.x+=f*w1*g1;anchor.y+=f*w1*g2}
 a.x-=f*w2*(g1+h1);a.y-=f*w2*(g2+h2)
 b.x+=f*w3*h1;b.y+=f*w3*h2
}
function planarWeight(c,n){
 if(c.free)return .88
 if(c.overhang)return n.supported?.17:.63
 if(c.resting.aim===n)return c.resting.slide?.20:.065
 if(c.id<3)return n.by===311?1.6:n.locked?.36:1
 return n.locked ? .14 : .59
}
function freeElbowLimit(e){
 // Active flexion can bring the forearm closer to the biceps. The
 // player, detached chains and the ordinary hanging limit are unchanged.
 const reach=e&&e.id<3&&rig[e.id]?.main?.edges[1]===e&&grab?.c!==rig[e.id].main?
  simulation.machine?.current?.effort||0:0
 const factor=clamp((s.mobility??100)*.01,.75,1.15)
 return Math.min(2.67,2.28*factor+.35*footSoft(0,.38,reach))
}
// The angle between two projections is unreliable when the hand hangs
// almost vertically. Constrain the 3D angle at the carpus and elbow
// using the gradients of the two unit directions.
function spaceBend(p,e,attached=false){
 const {a,b,id}=p,c=e.b
 const z=nodeHeight(id,b)
 const x=a.x-b.x,y=a.y-b.y,h=nodeHeight(id,a)-z
 const u=c.x-b.x,v=c.y-b.y,w=nodeHeight(id,c)-z
 const l=Math.max(.01,Math.hypot(x,y,h)),m=Math.max(.01,Math.hypot(u,v,w))
 const t=clamp((x*u+y*v+h*w)/(l*m),-1,1)
 if(t<-.943)return
 const limit=b.by===263?articulation.wristLimit(e,x,y,h,u,v,w,attached,m,t):
  attached?2.39*clamp((s.mobility??100)*.01,.76,1.075):freeElbowLimit(e)
 const err=t+Math.cos(limit)
 if(err<=0)return
 let ax=(u/m-t*x/l)/l,ay=(v/m-t*y/l)/l,az=(w/m-t*h/l)/l
 let cx=(x/l-t*u/m)/m,cy=(y/l-t*v/m)/m,cz=(h/l-t*w/m)/m
 if(b.by===263){
  const n=e.wristNormal
  ax+=n.x/l;ay+=n.y/l;az+=n.z/l
  cx-=t*n.x/m;cy-=t*n.y/m;cz-=t*n.z/m
 }
 const bx=-ax-cx,by=-ay-cy,bz=-az-cz
 const wa=attached?a.invMass:a.invMass?1:0,wb=attached?b.invMass:1,wc=attached?c.invMass:1
 const mag=wa*(ax*ax+ay*ay+az*az)+wb*(bx*bx+by*by+bz*bz)+wc*(cx*cx+cy*cy+cz*cz)
 const s1=Math.min(.82*err/Math.max(mag,.000001),3/Math.sqrt(mag+.000001))
 if(wa){a.x-=s1*ax*wa;a.y-=s1*ay*wa;a.lift-=s1*az*wa}
 b.x-=s1*bx*wb;b.y-=s1*by*wb;b.lift-=s1*bz*wb
 c.x-=s1*cx*wc;c.y-=s1*cy*wc;c.lift-=s1*cz*wc
 if(attached){
  if(wa)a.lift=Math.max(0,a.lift)
  b.lift=Math.max(0,b.lift)
  c.lift=Math.max(c.by===311?-17:0,c.lift)
 }
}
// The pelvis can roll freely. Transport the anatomical knee axis with
// the thigh so a turn of the pelvis does not turn a lateral bend into
// ordinary flexion. Use the same shortest swing as the skinning frame.
const kneeRest={},kneeSide={}
function maxKneeFlex(range=clamp((s.mobility??100)*.01,.76,1.13)){
 return Math.min(2.78,2.715*range)
}
function mountedKnee(mount,p,e,twist){
 const {a,b,id}=p,c=e.b,h=nodeHeight(id,b)
 const ax=b.x-a.x,ay=b.y-a.y,az=h-nodeHeight(id,a)
 const bx=c.x-b.x,by=c.y-b.y,bz=nodeHeight(id,c)-h
 const l=Math.hypot(ax,ay,az),m=Math.hypot(bx,by,bz)
 if(l<.01||m<.01)return
 const x=ax/l,y=ay/l,z=az/l
 const ct=Math.cos(p.rest),st=Math.sin(p.rest)
 const r=bodyVector(kneeRest,mount,-st,ct,0,false,278),u=bodyVector(kneeSide,mount,ct,st,0,false,278)
 const k=(u.x*x+u.y*y+u.z*z)/Math.max(.00001,1+r.x*x+r.y*y+r.z*z)
 let i=u.x-k*(r.x+x),j=u.y-k*(r.y+y),w=u.z-k*(r.z+z)
 // In the anatomical local frame, anterior is side x along.
 let nx=j*z-w*y,ny=w*x-i*z,nz=i*y-j*x
 if(twist){
  const cos=Math.cos(twist),sin=Math.sin(twist)
  const rx=i*cos+nx*sin,ry=j*cos+ny*sin,rz=w*cos+nz*sin
  nx=nx*cos-i*sin;ny=ny*cos-j*sin;nz=nz*cos-w*sin
  i=rx;j=ry;w=rz
 }
 const flex=Math.atan2(-(bx*nx+by*ny+bz*nz),bx*x+by*y+bz*z)
 const lateral=(bx*i+by*j+bz*w)/m
 const range=clamp((s.mobility??100)*.01,.76,1.13)
 const angle=clamp(flex,-.092*range,maxKneeFlex(range))
 const neutral=Math.sin(p.rest-e.rest)
 const room=(.118+.062*clamp(flex,0,1))*range
 const side=clamp(lateral,neutral-room,neutral+room)
 if(angle===flex&&side===lateral)return
 const span=Math.sqrt(Math.max(0,1-side*side))
 const f=span*Math.cos(angle),n=-span*Math.sin(angle)
 const dx=m*(x*f+nx*n+i*side)-bx,dy=m*(y*f+ny*n+j*side)-by,dz=m*(z*f+nz*n+w*side)-bz
 // Share the projection with the thigh. A bent knee still slides under
 // load and the final contact pass remains responsible for the floor.
 const share=grab?.edge===e?.52:.32
 const gain=Math.min(.76/(1+share*m/l),6/Math.max(.01,Math.hypot(dx,dy,dz)))
 const lower=gain*(1-share),upper=gain*share
 b.x-=upper*dx;b.y-=upper*dy;b.lift=Math.max(b.lower??0,b.lift-upper*dz)
 c.x+=lower*dx;c.y+=lower*dy;c.lift=Math.max(c.lower??0,c.lift+lower*dz)
}
// Contact of two points a short distance up the thigh and down the
// shank. The capsules of neighbours normally ignore each other. Here
// the opposing pads do meet: return a compliant impulse to all three
// nodes in proportion to their inverse masses and actual lever arms.
function kneeReaction(c){
 const p=c.edges[0],q=c.edges[1]
 if(!q||q.a.by!==392)return
 const a=p.a,m=q.a,b=q.b,id=c.id,z=nodeHeight(id,m)
 const u=m.x-a.x,v=m.y-a.y,w=z-nodeHeight(id,a)
 const r=b.x-m.x,t=b.y-m.y,h=nodeHeight(id,b)-z
 const ij=u*r+v*t+w*h
 if(ij>=0)return
 const left=Math.sqrt(u*u+v*v+w*w),right=Math.sqrt(r*r+t*t+h*h)
 if(!(left>.05&&right>.05))return
 const cos=clamp(ij/(left*right),-1,1)
 if(cos>=-.68)return
 const span=hingeSpan(false,false,m.by-a.by,b.by-m.by)
 const weight=footSoft(42,85,span)
 const open=Math.sqrt(2+2*cos)
 const back=Math.sqrt(.5-.5*cos),y=41
 const load=weight*kneeOverlap(y,.5*open/back)
 // Loose knees also need a spatial stop. Clamping screen yaw alone
 // locks a free leg sideways when the player rolls the thigh over.
 const stop=2*Math.cos(.5*maxKneeFlex())
 if(load<=0&&open>=stop)return
 const soft=clamp((s.softness??100)*.01,.45,1.55)
 const bias=Math.min(1.65,(c.bearing?.grip?0:.0022*load/soft)+Math.max(0,stop-open)*4.1)
 const l=y/left,d=y/right
 const k=bias/Math.max(.001,(l*l*a.invMass+(l-d)**2*m.invMass+d*d*b.invMass)*open)
 if(open<.001)return
 const dx=(u/left+r/right)*k,dy=(v/left+t/right)*k,dz=(w/left+h/right)*k
 const upper=l*a.invMass,joint=(l-d)*m.invMass,lower=d*b.invMass
 if(upper){a.x-=dx*upper;a.y-=dy*upper;a.lift=Math.max(a.lower??0,a.lift-dz*upper)}
 m.x+=dx*joint;m.y+=dy*joint;m.lift=Math.max(m.lower??0,m.lift+dz*joint)
 b.x+=dx*lower;b.y+=dy*lower;b.lift=Math.max(b.lower??0,b.lift+dz*lower)
}
// The hip is a ball joint in the last lumbar frame. Resolve the
// axial freedom separately from flexion and side swing. A femur
// pushed just past the negative Y axis must use the nearer stop,
// not flip suddenly between maximum flexion and extension.
function hipCone(out,d,id,v,len,atStop=false){
 const sign=side(id),range=clamp((s.mobility??100)*.01,.8,1.13)
 const spread=Math.atan2(v.x*sign,Math.hypot(v.y,v.z))
 const yaw=clamp(spread,-.53*range,.87*range)
 const low=-.56*range,high=Math.min(2.38,2.22*range)
 let lift=Math.atan2(v.z,v.y)
 if(lift<(low+high)*.5-Math.PI)lift+=Math.PI*2
 if(atStop&&lift<high-.28)return false
 const pitch=atStop?high:clamp(lift,low,high)
 if(!atStop&&pitch===lift&&yaw===spread)return false
 const r=len*Math.cos(yaw)
 bodyVector(out,d,sign*len*Math.sin(yaw),Math.cos(pitch)*r,Math.sin(pitch)*r,false,278)
 return true
}
// Both free space and mattress contact use the same arc in the rib
// frame. Measure the overhead stop from vertical, allowing for the
// outward angle already present in the bind pose. Choose the branch
// around the allowed interval so passing the ear cannot flip the arm.
function shoulderCorrection(e,yaw,forward){
 const mirror=-side(e.id),range=clamp((s.mobility??100)*.01,.75,1.15)
 const top=Math.PI-e.rest*mirror
 // In forward flexion the humerus tracks slightly out from the ribs.
 // The cone opens continuously as the arm comes alongside the ear.
 const hi=Math.min(top+.14,(top+.105-.19*(1-shoulderPlane(forward)))*range)
 const lo=(-.38-.76*footSoft(.08,.87,forward))*range
 let delta=wrap(yaw-e.rest)*mirror
 if(delta<(lo+hi)*.5-Math.PI)delta+=Math.PI*2
 return (clamp(delta,lo,hi)-delta)*mirror
}
function solveChain(c){
 const {edges,id,free}=c,loose=free||c.overhang
 if(id>=5)kneeReaction(c)
 const mount=!free&&(localMount(limbBase(id))||id>=5&&c.overhang&&(neckJoint.mark||trunk.parts.length))?limbBase(id):null
 for(let j=0;j<edges.length;j++){
  const e=edges[j],{a,b,len}=e
  let angle=downAngle(a,b)
  if(mount&&!j){
   // The shoulder/hip cone is measured in the carrier frame, even if
   // the whole trunk has been turned over or is standing on its side.
   const h=nodeHeight(id,a)
   const v=bodyVector(relativeBone,mount,b.x-a.x,b.y-a.y,nodeHeight(id,b)-h,true,id<3?128:278)
   if(id>=5){
    if(hipCone(v,mount,id,v,len)){
     const x=a.x+v.x-b.x,y=a.y+v.y-b.y,z=h+v.z-nodeHeight(id,b)
     const gain=Math.min(.78,7/Math.max(.01,Math.hypot(x,y,z)))
     b.x+=gain*x;b.y+=gain*y;b.lift=Math.max(b.lower??0,b.lift+gain*z)
    }
   }else{
    const phi=Math.atan2(-v.x,v.y)
    const fix=shoulderCorrection(e,phi,v.z/len)
    if(fix){
     const yaw=phi+fix,r=Math.hypot(v.x,v.y)
     bodyVector(v,mount,-Math.sin(yaw)*r,Math.cos(yaw)*r,v.z,false,128)
     b.x=a.x+v.x;b.y=a.y+v.y;b.lift=h+v.z-bindHeight(id,b)
    }
   }
  }else if(mount&&id>=5&&j===1)mountedKnee(mount,edges[0],e,c.axial)
  else if(j&&(mount||loose&&id<3))spaceBend(edges[j-1],e)
  else if(!j&&!free&&id<3){
   // A free-falling chain already inherits its socket from anchorRoot.
   // Applying the flat-bed reach offset again separates the two charts.
   if(!loose&&!dressFit(s.outfit).blouse&&len>55){
    // The shoulder follows the ribs forward without widening the
    // clavicle span. Moving the socket outwards steals wrist reach
    // and can keep the wrist suspended when a supporting arm leaves.
    const d=side(id)
    const load=shoulderReach((nodeHeight(id,b)-nodeHeight(id,a))/len,-d*(b.x-a.x)/len,(b.y-a.y)/len)
    a.lift=trunk.upper.z+6*load+(c.protraction||0)
    a.liftV=0
   }
   const fix=shoulderCorrection(e,angle,(nodeHeight(id,b)-nodeHeight(id,a))/len)
   if(Math.abs(fix)>.0001){
    bendLimit(null,e,fix)
    angle=downAngle(a,b)
   }
  }else if((j||!free)&&!(free&&id>=5&&a.by===392)){
   const ref=j?downAngle(edges[j-1].a,a)+e.rest-edges[j-1].rest:e.rest
   // Use the anatomical joint even if an edge has been split off.
   const arm=id<3,distal=a.by===joints[id][2],mirror=-side(id)
   const [lo,hi]=!j?[-1.04,1.04]:
    distal?(arm?[-1.07,1.14]:[-.62,.73]):arm?[-2.32,1.75]:[-1.03,1.04]
   let delta=wrap(angle-ref)*mirror
   if(Math.abs(delta)>2.7&&Math.abs(e.preferred||0)>2.2&&e.preferred*delta<0){
    delta+=Math.sign(e.preferred)*2*Math.PI
   }
   e.preferred=delta
   const range=clamp((s.mobility??100)*.01,.75,1.15)
   const wanted=ref+clamp(delta,lo*range,hi*range)*mirror
   // A nearly vertical bone has no well-defined projected yaw. Fade
   // out the planar limit there to avoid flips around the vertical.
   const q=clamp((dist(a,b)/len-.34)*2.6,.09,1)
   if(!(distal&&arm)&&Math.abs(wanted-angle)>.0001){
    bendLimit(edges[j-1],e,wrap(wanted-angle)*q)
    angle=downAngle(a,b)
   }
  }
  // Planar checks alone allow a simultaneous pitch and yaw to fold
  // a loaded wrist through itself. Protect the anchored shoulder mass.
  if(!loose&&j&&id<3){
   spaceBend(edges[j-1],e,true)
   angle=downAngle(a,b)
  }
  // Bound the height difference before solving projected bone length.
  const diff=nodeHeight(id,b)-nodeHeight(id,a)
  if(loose){
   const reach=mount&&(id>=5||simulation.machine?.loaded)?len:len*.987
   const overflow=diff-clamp(diff,-reach,reach)
   const share=a.invMass/(a.invMass+b.invMass)
   if(a.invMass)a.lift+=overflow*share
   b.lift-=overflow*(1-share)
  }else{
   if(diff>len*.9)b.lift=Math.max(0,b.lift+len*.9-diff)
   if(diff<-len*.9){
    if(a.invMass)a.lift=Math.max(0,a.lift+len*.9+diff)
    else b.lift-=len*.9+diff
   }
  }
  const dz=nodeHeight(id,b)-nodeHeight(id,a)
  // A load-bearing joint must be able to flex in the third axis. The
  // horizontal projection alone would straighten it and expel the hand.
  if(c.resting||loose){
   const x=b.x-a.x,y=b.y-a.y,xy=x*x+y*y
   const d=Math.sqrt(xy+dz*dz)
   if(d<.001)continue
   const wa=a.invMass,wb=b.invMass
   const za=dz*(d-len)<0&&!(a.lift>(a.lower??0))?0:wa
   const zb=dz*(d-len)>0&&!(b.lift>(b.lower??0))?0:wb
   const ua=planarWeight(c,a),ub=planarWeight(c,b)
   const w=xy*(ua*wa+ub*wb)+dz*dz*(za+zb)
   const f=clamp((d-len)*d/Math.max(.01,w),-.25,.25)
   a.x+=x*ua*wa*f;a.y+=y*ua*wa*f
   b.x-=x*ub*wb*f;b.y-=y*ub*wb*f
   if(za)a.lift=Math.max(a.lower??0,a.lift+dz*za*f)
   if(zb)b.lift=Math.max(b.lower??0,b.lift-dz*zb*f)
   continue
  }
  const reach=Math.sqrt(Math.max(len*len*.18,len*len-dz*dz))
  const dx=b.x-a.x+Math.sin(angle)*reach,dy=b.y-a.y-Math.cos(angle)*reach
  const t=a.invMass/(a.invMass+b.invMass)
  a.x+=dx*t;a.y+=dy*t;b.x-=dx*(1-t);b.y-=dy*(1-t)
 }
 if(id>=5)limitAnkle(c)
 for(const n of c.nodes){
  if(!n.invMass)continue
  n.x=clamp(n.x,wardNodes.x0,wardNodes.x1);n.y=clamp(n.y,wardNodes.y0,wardNodes.y1)
 }
}
// Close the chain once, from root to tip, to prevent a visible stretch
// if the last contact in the Gauss-Seidel pass moved a joint.
// The final contact passes can see a new supporting surface after
// integration. Conserve the passive arm's per-tick travel budget across
// all of them. A wrist and forearm sharing one support were otherwise
// able to gain the full correction twice per pass. Pin length last.
// Static friction is measured against the previous integration sample,
// never a pose target. Cap the tangential correction so a sliding contact
// dissipates energy instead of becoming a pin.
function groundFriction(c){
 const p=c.bearing
 if(!p?.grip||c.free||c.guide)return
 const n=c.nodes
 for(let i=1;i<n.length;i++){
  if(i===1?!p.shin&&!p.lap&&!p.pillar&&!p.layer:i===2?!p.shin&&!p.sole:!p.sole)continue
  const a=n[i],x=a.x-a.px,y=a.y-a.py
  const slip=Math.sqrt(x*x+y*y)
  if(!slip)continue
  const support=i===1&&!p.shin&&!p.lap&&!p.layer?p.pillar:1
  const k=p.grip*support*(slip<1.35?1:.41/slip)
  a.x-=k*x;a.y-=k*y
 }
}
function finishContacts(c){
 if(c.bearing?.grip)groundFriction(c)
 if(c.id<3&&c.overhang&&grab?.c!==c)limitTravel(c)
 fixLength(c)
}
function fixLength(c){
 for(const {a,b,len} of c.edges){
  const height=nodeHeight(c.id,a)
  let dz=nodeHeight(c.id,b)-height,lower=b.lower??0
  // Closing a shortened femur can put the knee back below a deck
  // just resolved by bedSupport. Keep the joint core above that
  // plane and use the remaining length in the plane of contact.
  if(c.id>=5&&!c.free&&c.overhang&&b.by===392&&a.by===278&&dz<0){
   const deck=belowBed(b.x,b.y,height+dz)?wardFloorZ:mattressZ-2.1
   lower=Math.max(lower,deck+12.5-bindHeight(c.id,b)-(b.z||0))
   if(b.lift<lower){dz+=lower-b.lift;b.lift=lower}
  }
  const dx=b.x-a.x,dy=b.y-a.y
  const d=Math.sqrt(dx*dx+dy*dy+dz*dz)
  if(d<.01)continue
  const k=len/d
  const t=(b.lift||0)+dz*(k-1)
  if(t>=lower){
   b.x=a.x+dx*k;b.y=a.y+dy*k;b.lift=t
  }else{
   const r=Math.sqrt(Math.max(0,len*len-dz*dz)/Math.max(.0001,dx*dx+dy*dy))
   b.x=a.x+dx*r;b.y=a.y+dy*r
  }
 }
 if(c.id>=5)limitAnkle(c,true)
}
// Project an orientation constraint at the two endpoints, preserving
// their barycentric grasp position. The normal joint and contact passes
// follow, so turning the touch chord cannot bypass the anatomical stops.
function alignGripLine(g){
 const r=g.line
 if(!r?.weight)return
 const {edge:e,k}=g,{a,b,len,id}=e
 const h=r.goal
 const x=h.x*len-(b.x-a.x),y=-h.y*len-(b.y-a.y)
 const z=h.z*len-nodeHeight(id,b)+nodeHeight(id,a)
 const step=r.weight*Math.min(.36,5.1/(Math.hypot(x,y,z)+.001))
 const wa=a.invMass?(b.invMass?k:1)*step:0,wb=b.invMass?(a.invMass?1-k:1)*step:0
 if(wa){a.x-=x*wa;a.y-=y*wa;a.lift-=z*wa}
 if(wb){b.x+=x*wb;b.y+=y*wb;b.lift+=z*wb}
}
// Pull through the elbow only when a grip or an anchor has used up
// the slack in the arm. The tension vanishes with the external load.
// This handles a wrist passing directly over its shoulder in projection.
function armTension(c,e,k,x,y,z){
 if(c.free||c.id>=3||e===c.edges[0]||!c.edges[1])return
 const upper=c.edges[0],{a,b}=upper
 const length=upper.len+(e===c.edges[1]?0:c.edges[1].len)+k*e.len
 const base=nodeHeight(c.id,a)
 x-=a.x;y-=a.y;z-=base
 const span=Math.hypot(x,y,z)
 const stretch=footSoft(.84,1.02,span/length)
 if(!stretch)return
 const v=bodyVector(relativeBone,limbBase(c.id),x,y,z,true,128)
 // Accumulate a peak for the next integration, independent of how
 // many constraint projections the grip and pins require this tick.
 const drawn=stretch*footSoft(.51,.95,v.y/span)
 if(drawn)c.traction=Math.max(c.traction||0,drawn)
 const load=stretch*footSoft(.07,.82,-v.y/span)+.72*drawn
 if(!load)return
 const r=upper.len/span
 const dx=a.x+r*x-b.x,dy=a.y+r*y-b.y,dz=base+r*z-nodeHeight(c.id,b)
 const w=load*Math.min(.22,2/Math.max(.1,Math.hypot(dx,dy,dz)))
 b.x+=dx*w;b.y+=dy*w;b.lift=Math.max(b.lower??0,b.lift+dz*w)
}
function solveGrab(transfer=false){
 if(!grab||grab.c===spine)return
 alignGripLine(grab)
 const {edge:e,k}=grab
 const {a,b}=e
 const x=lerp(a.x,b.x,k),y=lerp(a.y,b.y,k)
 let dx=grab.x-x,dy=grab.y-y,z=grab.height
 if(grab.pin&&grab.line?.lever){
  const p=grab.pin,r=grab.line.lever
  dx+=p.rx-r.x;dy+=p.ry-r.y;z+=p.rz-r.z
 }else if(grab.pin){
  // Rotate the offset with the bone. This includes surface picks on
  // the near or far side and near a seam between two textured islands.
  const p=grab.pin
  let r=grab.c.roll-grab.baseRoll
  if(e.free&&e.foot){
   // Contact projections can change the axis several times per tick.
   // Use its current frame here, never the previous rendered azimuth.
   const pitch=Math.atan2(nodeHeight(e.id,b)-nodeHeight(e.id,a),dist(a,b))
   p.carry??=e.transport||0
   transportFoot(e,downAngle(a,b),pitch)
   r+=(e.transport||0)-p.carry
  }
  const co=Math.cos(r),sn=Math.sin(r),u=p.u*co-p.w*sn,w=p.w*co+p.u*sn
  const l=Math.max(.001,dist(a,b)),ax=(b.x-a.x)/l,ay=(b.y-a.y)/l
  const h=nodeHeight(e.id,b)-nodeHeight(e.id,a),length=Math.hypot(l,h)
  const v=(p.v*l-w*h)/length
  dx+=p.rx-ay*u-ax*v;dy+=p.ry+ax*u-ay*v
  z+=p.rz-(p.v*h+w*l)/length
 }
 // A straight pointer path can cross the shoulder. Inside the elbow's
 // minimum reach, slide the wrist around the flexion cone. Ease off for
 // a reach across the chest. Reachable targets get no steering.
 if(grab.spatial&&e.id<3&&!grab.c.free&&grab.c.edges.length>=2){
  const c=grab.c,upper=c.edges[0],lower=c.edges[1]
  const wrist=e===lower?footSoft(.54,.93,k):e.a===lower.b?footSoft(.65,.04,k):0
  if(wrist){
   const root=upper.a,rz=nodeHeight(e.id,root)
   const hh=z+lerp(bindHeight(e.id,a),bindHeight(e.id,b),k)-rz
   const tx=x+dx-root.x,ty=y+dy-root.y
   const bend=freeElbowLimit()
   const l=upper.len,u=lower.len
   const min2=l*l+u*u+2*l*u*Math.cos(bend)
   const gap=min2-tx*tx-ty*ty-hh*hh
   if(gap>0){
    const q=limbBase(e.id),d=side(e.id)
    const v=bodyVector(relativeBone,q,tx,ty,hh,true,128)
    const sideX=d*v.x
    const weight=wrist*footSoft(-15,4,sideX)*footSoft(56,20,Math.abs(v.z))
    const shift=weight*gap/(Math.sqrt(gap+sideX*sideX)+Math.abs(sideX))
    bodyVector(v,q,d*shift,0,0,false,128)
    dx+=v.x;dy+=v.y;z+=v.z
   }
  }
 }
 if(grab.spatial&&e.id<3)armTension(grab.c,e,k,x+dx,y+dy,z+lerp(bindHeight(e.id,a),bindHeight(e.id,b),k))
 const d=Math.hypot(dx,dy)
 if(transfer&&grab.contacts){
  // Convert the unresolved pick displacement to a bounded pressure
  // once per tick. External contacts can still win against the pull.
  // No positional or rotational constraint is attached to a fingertip.
  const dz=grab.spatial?z-lerp(a.lift,b.lift,k):0
  const length=Math.hypot(d,dz)
  if(length>.32){
   const depth=2.13*Math.tanh((length-.32)/6.8)
   for(const p of grab.contacts)
    articulation.pressure(p.touch,dx/length,dy/length,dz/length,depth*Math.sqrt(p.weight))
  }
 }
 const w=(1-k)**2*a.invMass+k*k*b.invMass
 const scale=Math.min(.28,3/(d+.001))/Math.max(.45,w)
 a.x+=dx*scale*(1-k)*a.invMass;a.y+=dy*scale*(1-k)*a.invMass
 b.x+=dx*scale*k*b.invMass;b.y+=dy*scale*k*b.invMass
 if(grab.spatial||e.free||e.part.overhang){
  const hanging=e.free||e.part.overhang
  const carry=Math.hypot(grab.x-grab.startX,grab.y-grab.startY)*.3
  const target=grab.spatial?clamp(z,hanging?wardFloorZ+1:-6,hanging?wardCeilingZ:136):
   clamp(carry+(grab.raise||0)+(grab.depthLift||0),0,110)
  const dz=clamp((target-lerp(a.lift,b.lift,k))*(hanging?.33:.215),-3.2,3.2)/Math.max(.25,w)
  a.lift+=dz*(1-k)*a.invMass;b.lift+=dz*k*b.invMass
 }
 const dir=(grab.startX-x)*(b.y-a.y)-(grab.startY-y)*(b.x-a.x)
 press(e.pad,dir||1,k,Math.min(6,1.3+d*.08))
 press(e.pad,-dir||-1,k,Math.min(4,.85+d*.04))
}
// Evaluate the finger springs once within the constraint loop, using
// the predicted wrist pose. The remaining passes project the new finger
// volumes as well, so a sudden curl cannot skip through a nearby surface.
function advanceDigits(refit=false){
 contactBounds(refit)
 for(const c of simulation.chains){
  if(c.parked)continue
  const e=c.edges.at(-1)
  if(e.b.by!==joints[c.id][3])continue
  const effort=grab?.c===c?.26+.54*reaction.pull:0
  const rigging=simulation.machine?.current
  const grip=!c.free&&grab?.c!==c&&!isDown()&&s.motion&&rigging?.engaged&&rigging.key==='gallows'?rigging.gripDrive?.[c.id]||0:0
  const flex=c.id<3&&!grab?waking.curl*(c.id===1?.32:.26):0
  const flinch=c.id<3?faceState.flinch*.79:0
  const pose=c.id<3&&handTargets[e.handPose]
  const tone=!c.free?contactResponse.level*(c.id===contactResponse.id?.52:.31):0
  const target=pose?pose.flex:e.toolGrip?clamp(.19+.39*e.toolGrip.curl+tone,0,1):
   c.free?0:clamp(.09+effort+flex+flinch+tone+Math.abs(e.lastSpeed)*.045,0,1)
  if(c.id<3&&!e.digits){
   e.flex=target;e.flexSpeed=0
   e.fingers=new Float32Array(5).fill(target)
  }
  e.flexSpeed=(e.flexSpeed+(target-e.flex)*.15)*.67
  e.flex=clamp(e.flex+e.flexSpeed,0,1)
  e.fingers??=new Float32Array(5)
  for(let j=0;j<5;j++){
   let drive=pose?.pinch?(j===0||j===4?.97:.08):e.flex
   if(grip&&!pose){
    // The palm closes from the outer fingers in, then the thumb
    // opposes them. Toe rays follow the load of their own ankle.
    const hand=c.id<3
    const delay=hand?(j===4?-.43:.21*j):-.18*j
    const pulse=footSoft(-.66,.55,Math.sin(rigging.gripPhase[c.id]+delay))
    const flexion=hand?.07+.93*pulse:.11+(.89-.05*j)*pulse
    drive=lerp(drive,flexion,Math.min(1,grip*1.36))
   }
   const delta=(drive-e.fingers[j])*(.27+.11*j)
   e.fingers[j]+=j===4?clamp(delta,-.078,.078):delta
  }
  stepDigits(c,e)
 }
}
// A settled patient and a distant cart/bottle are independent islands.
// Use the last solved world bounds (including overhanging fingers), never
// the original bed. Allow a full 19-unit prop step plus rotational reach.
const restIsland={quiet:0,slow:0,age:0,asleep:false,steps:0,epoch:0,cursor:0}
// Changing the preference invalidates both the whole pose and individual
// sleeping chains. Never interrupt a joint drive or reset the time step.
function setPhysicsSleep(enabled){
 s.physicsSleep=!!enabled
 const r=restIsland
 r.quiet=r.slow=r.age=0
 r.still=r.asleep=false
 r.epoch++
 simulation.coasting=null
 if(typeof trunk!=='undefined')for(const d of [...trunk.bands,spine.head]){
  d.parked=false;d.zone=null
 }
 for(const c of simulation.dynamic){
  c.parked=false
  c.quietTicks=c.skipAge=0
 }
}
function reachesItem(g,p,margin){
 return !(g.off||g.x1+margin<p.x0||g.x0-margin>p.x1||
  g.y1+margin<p.y0||g.y0-margin>p.y1||
  g.z1+margin<p.z0||g.z0-margin>p.z1)
}
function distantItem(p,margin){
 for(const g of simulation.groups)if(reachesItem(g,p,margin))return false
 return true
}
// An assisted stance can be quiet away from the floor. Both the
// motor and the actual body must have settled. Release, support loss
// or a hand drag immediately returns to the full contact solve.
function balancedPose(d){
 // A stopped fixture supports the carrier even above the floor. Keep
 // the normal per-node drift, skin revision and collision wake tests.
 if(simulation.machine?.loaded&&d===trunk.upper)return !simulation.machine.moving
 const h=simulation.postures?.active
 if(!h||h.body!==d||h.refitStep!=null||h.rebalance||h.tick<h.steps+13||h.links.some(l=>l.free||l.returning))return false
 // Use the same bearing test as the balance motor. A load distributed
 // between a hip and two feet can reach equilibrium at ~0.8 support.
 return h.tone===1&&(d.frame.grounded||d.frame.support>(simulation.webBudget ? .77 : .88))&&
  Math.abs(d.vx)+Math.abs(d.vy)+Math.abs(d.vz)<.033&&
  d.frame.omega.lengthSq()<.000001
}
// Alternating contacts on opposite sides of a belt can exchange a
// subpixel correction each solve. Check both displacement and rotation
// over eight complete solves before considering the support at rest.
function quietFixture(r,d,m){
 const f=d.frame,q=f.q
 if(grab||!m.loaded||m.moving||d.gone||trunk.parts.length||neckJoint.mark||
    !(m.current.buckled||m.current.inStock||m.current.key==='gallows'||ids.some(id=>m.current.cuffs[id]))){
  r.supportSamples=0;return false
 }
 const hist=r.supportPath??=new Float64Array(56)
 const i=r.cursor/3*7
 const drift=Math.hypot(d.x-hist[i],d.y-hist[i+1],d.z-hist[i+2])
 const spin=Math.abs(q.x*hist[i+3]+q.y*hist[i+4]+q.z*hist[i+5]+q.w*hist[i+6])
 hist[i]=d.x;hist[i+1]=d.y;hist[i+2]=d.z
 hist[i+3]=q.x;hist[i+4]=q.y;hist[i+5]=q.z;hist[i+6]=q.w
 if(r.fixture!==m.current||r.room!==simulation.fixtures?.revision||r.revision!==markRevision){
  r.fixture=m.current;r.supportSamples=0
 }
 r.supportSamples=Math.min(9,(r.supportSamples||0)+1)
 return r.supportSamples===9&&drift<.5&&spin>.999997&&f.omega.lengthSq()<.000012&&
  Math.abs(d.x-r.x)+Math.abs(d.y-r.y)+Math.abs(d.z-r.z)<.32&&Math.abs(q.dot(r.q))>.999998
}
// A chain with two supported nodes can settle independently of
// the torso. Avoid caching a slow slide or a brief ballistic apex.
// Whole-island motion history and broad-phase tests still apply.
function restingChain(c,r,idle){
 if(!idle||!r.still||r.quiet<16||c.gone||c.overhang)return false
 let supports=0
 for(const n of c.nodes){
  if(Math.abs(n.x-n.px)+Math.abs(n.y-n.py)>.065||Math.abs(n.liftV||0)>.29)return false
  if(n.supported)supports++
 }
 return supports>=2
}
function independentDrag(idle=false){return !sleepBlocker(idle)}
// The wrist or ankle can already be on the ground while the digits
// continue to settle. Read actual flexion, not a spring's residual
// velocity against a hard angular stop. Keep the history on the chain.
function digitTravel(c){
 const rows=c.edges.at(-1)?.digits
 if(!rows)return 0
 const state=c.quietDigits??=new Float64Array(32)
 let i=0,peak=0
 for(const row of rows){
  const spread=row.splay||0
  let angle=Math.abs(spread-state[i])
  state[i++]=spread
  for(const joint of row){
   angle+=Math.abs(joint.bend-state[i])
   state[i++]=joint.bend
  }
  peak=Math.max(peak,angle)
 }
 return peak*(c.id<3?13:8)
}
// Bound *accumulated* skin error against the last displayed geometry.
// Tighter than a quarter pixel in a normal room view. Inspection, new
// contacts, play on the joint itself and any cut bypass the tolerance.
function remoteSkinTolerance(c){
 const sim=simulation
 if(!sim.webBudget||s.physicsSleep===false||dialog.open||sim.hinge||sim.field?.loaded||sim.bonds?.mask||
    sim.anchors?.body&&sim.anchors.mounted(c)||
    c===grab?.c||c.free||c.after||c.externalLoad||!(c.quietTicks>=4)||
    legReflex.level||trunk.parts.length||!grab&&!restIsland.still&&(!sim.coasting||c===sim.coasting)||
    grab&&!grab.c?.id||typeof avatar==='undefined'||!avatar||
    avatar.patient.precision.current||avatar.patient.footwear?.hold)return 0
 const distance=sim.controls?.state.distance??0
 return distance<425?0:Math.min(.085,distance*.0001)
}
// One source for both wake decisions and the web benchmark. A diagnostic
// must never report sleep eligibility using different physics thresholds.
function sleepBlocker(idle){
 const sim=simulation,r=restIsland,d=trunk.upper
 if(s.physicsSleep===false)return 'disabled'
 if(sim.machine?.moving)return 'motor'
 if(grab||sim.hinge)return 'grip'
 const carried=sim.machine?.loaded&&r.carried
 if(d.frame.bow?.travel>(carried?.001:.00025))return 'trunk'
 const balanced=balancedPose(d)
 if(sim.postures?.active&&!balanced)return 'motor'
 if(dirty||s.softness!==r.softness||r.cup!==s.cup||r.layout!==sim.groups||
    r.outfit!==s.outfit||r.revision!==markRevision||!r.q)return 'layout'
 if(waking.active||legReflex.level>.001||legReflex.hold||contactResponse.level>.008)return 'reflex'
 if(sim.bonds?.mask||sim.bonds?.pins?.length||sim.field?.loaded||sim.anchors?.body)return 'constraint'
 if(Object.keys(growing).length)return 'separate'
 if(neckJoint.mark||trunk.parts.length||d.gone){
  if(!sim.webBudget||!idle||neckJoint.mark&&!neckJoint.body.gone&&!readySegment(spine.head,true)||
     trunk.bands.some(b=>!b.gone&&!readySegment(b)))return 'separate'
 }
 if(typeof actions!=='undefined'&&actions.active)return 'tool'
 if(!d.gone&&((!balanced&&(d.vx||d.vy||d.vz||d.z&&!d.frame.grounded))||
    (balanced?Math.abs(d.x-r.x)+Math.abs(d.y-r.y)+Math.abs(d.z-r.z)>.08:
     d.x!==r.x||d.y!==r.y||d.z!==r.z)||Math.abs(d.frame.q.dot(r.q))<.9999999||
    d.frame.omega.lengthSq()>(carried?.000012:.000001)))return 'trunk'
 if(sim.dynamic.some(c=>c.settle||Math.abs(c.rollV)>.004||c.free&&!restingChain(c,r,idle)||
    idle&&sim.webBudget&&shiftedChain(c,r)))return 'limb'
 // The gaze rotates the head against the floor. Small shifts of
 // the pressure centre can wait for the periodic support check.
 if(r.floor&&(Math.abs(gaze.x-r.gazeX)>.29||Math.abs(gaze.y-r.gazeY)>.45))return 'gaze'
 const item=sim.controls?.carrying
 if(!sim.props?.moving&&!item){
  if(!idle||!sim.props||dialog.open)return 'viewer'
  if(r.mobility!==s.mobility||r.motion!==s.motion||sim.fixtures?.revision!==r.room)return 'layout'
  if(r.quiet<12||!r.still)return r.unsteady||'settling'
  if(faceState.flinch>.015||reaction.pull>.025)return 'reflex'
  if(Math.abs(gaze.x-r.gazeX)+Math.abs(gaze.y-r.gazeY)>.09)return 'gaze'
  if(typeof avatar!=='undefined'&&avatar&&(avatar.loose?.moving||avatar.loose?.held||
     avatar.patient.footwear?.moving||avatar.patient.footwear?.hold||
     avatar.patient.nails?.pulling||avatar.patient.precision.current))return 'accessory'
  return null
 }
 if(sim.fixtures?.revision!==r.room){
  if(!item||item.mobile||!distantItem(item,32))return 'fixture'
  for(const p of sim.fixtures.parts)if(p.item===item&&!distantItem(p,18))return 'fixture'
 }
 for(const p of sim.props.active)if(!distantItem(p,22+p.radius))return 'prop'
 return null
}
// A live hand need not wake a supported foot. Keep supported limbs in
// the broad phase at the same coordinates as their rendered geometry.
// A moving body, a new fixture, a load from another body, or a change of
// grip bypasses this fast path before the first constraint projection.
function canParkRegions(sim,r){
 return sim.webBudget&&s.physicsSleep!==false&&!dialog.open&&!sim.postures?.active&&!sim.hinge&&
  !dirty&&!waking.active&&!Object.keys(growing).length&&legReflex.level<=.001&&!legReflex.hold&&sim.last-hitAt>=550&&
  !sim.bonds?.mask&&!sim.bonds?.pins?.length&&!sim.field?.loaded&&
  (!sim.controls?.carrying||sim.controls.carrying.mobile)&&sim.fixtures?.revision===r.room&&sim.groups===r.layout&&
  r.revision===markRevision&&r.outfit===s.outfit&&r.cup===s.cup&&r.motion===s.motion&&r.mobility===s.mobility&&
  r.softness===s.softness&&!(typeof actions!=='undefined'&&actions.active)&&
  !(typeof avatar!=='undefined'&&avatar&&(avatar.loose?.moving||avatar.loose?.held||
    avatar.patient.footwear?.moving||avatar.patient.footwear?.hold||avatar.patient.nails?.pulling||avatar.patient.precision.current))
}
// A supported piece must remain inside the same *cumulative* tolerance
// before it can skip integration. Inspect live velocities every tick so
// a small impulse or lost support never waits for the periodic recheck.
function stillSegment(d,head=false){
 const f=d.frame,z=d.zone
 if(!f||!z||z.layout!==simulation.groups||z.revision!==markRevision||
    grab?.n===d||f.omega.lengthSq()>1e-8||Math.abs(d.vz)>.003||
    Math.abs(z.x-d.x)+Math.abs(z.y-d.y)+Math.abs(z.z-d.z)>.056||
    Math.abs(f.q.dot(z.q))<.99999997)return false
 if(head)return d.supported&&!d.settle&&!d.bearing?.weight&&Math.abs(d.spin)<.0003&&
   Math.abs(d.x-d.px)+Math.abs(d.y-d.py)<.003
 return f.grounded&&!f.bearings&&!f.bow?.rotation&&!(f.bow?.travel>.00025)&&Math.abs(d.vx)+Math.abs(d.vy)<.004&&
  Math.abs((f.bow?.angle||0)-z.bend)<.0003&&Math.abs((f.bow?.lift||0)-z.lift)<.025
}
function trackSegment(d,head=false){
 const z=d.zone??={q:new THREE.Quaternion()}
 if(!stillSegment(d,head)){
  z.quiet=0;z.x=d.x;z.y=d.y;z.z=d.z;z.q.copy(d.frame.q)
  z.bend=d.frame.bow?.angle||0;z.lift=d.frame.bow?.lift||0
  z.layout=simulation.groups;z.revision=markRevision
 }else if(!d.parked)z.quiet=Math.min(16,z.quiet+1)
 if(d.parked&&simulation.profile)simulation.profile[head?'sleepHeads':'sleepBands']++
 z.age=d.parked?(z.age||0)+1:0
 d.parked=false
}
function readySegment(d,head=false){
 return d.zone?.quiet>=10&&stillSegment(d,head)
}
// Held and falling props have swept padding for their next translation
// and rotation. Wake just the volumes they approach. Layout edits are
// handled separately and invalidate every previous support.
function wakeNearProps(sim,segments=false){
 if(!sim.props?.moving)return
 for(const p of sim.props.active){
  const margin=22+p.radius
  const end=segments?sim.groups.length:sim.limbCount
  for(let i=segments?sim.limbCount:0;i<end;i++){
   const g=sim.groups[i]
   if(!reachesItem(g,p,margin))continue
   if(g.e)g.c.parked=false
   else if(g.tag==='head')spine.head.parked=false
   else if(g.tag==='trunk'){
    for(const v of g.spans)if(v.r&&reachesItem(v,p,margin))bodyShift(v.start.v).parked=false
   }else if(g.tag==='skirt')pelvisShift().parked=false
  }
 }
}
function parkSegments(sim,allowed){
 // Coarse sleep is safe only for independently supported flat pieces.
 // Keep every surface registered, including the support of a live limb.
 const split=trunk.parts.length>0
 const h=spine.head
 const fixed=sim.anchors?.body?sim.anchors:null
 h.parked=!!(allowed&&neckJoint.mark&&!neckJoint.body.gone&&readySegment(h,true)&&h.zone.age<6&&!fixed?.loaded(h))
 for(const d of trunk.bands){
  d.parked=!!(allowed&&split&&!d.gone&&!articulated(d)&&readySegment(d)&&d.zone.age<6&&
   !d.frame.stacked&&Math.abs(d.z-d.frame.restZ)<.002&&!fixed?.loaded(d)&&
   !(grab?.c?.id&&!grab.c.free&&limbBase(grab.c.id)===d))
 }
}
// Measurements are sampled at the end of the last solve. A direct
// edit or an impulse between ticks invalidates local and group sleep.
function shiftedChain(c,r){
 const i=(r.cursor+21)%24
 for(const n of c.nodes){
  const a=n.quietPath
  if(!a||Math.abs(n.x-a[i])+Math.abs(n.y-a[i+1])+Math.abs(nodeHeight(c.id,n)-a[i+2])>.025||
     Math.abs(n.x-n.px)+Math.abs(n.y-n.py)>.35||Math.abs(n.liftV||0)>.44)return true
 }
 return false
}
function parkRemoteChains(sim,r){
 const held=grab?.c||sim.coasting
 const fixed=sim.anchors?.body?sim.anchors:null
 for(const c of sim.dynamic){
  if(c===held||c.gone||c.settle||growing[c.id]||!(c.quietTicks>=6)||c.skipAge>=5||fixed?.mounted(c)||
     c.externalLoad||c.resting?.slide||c.edges.at(-1)?.pincer||
     Math.abs(c.rollV)>.002||Math.abs(c.axial||0)>.002||shiftedChain(c,r))continue
  if(c.free){
   let supports=0,stable=true
   for(const n of c.nodes){
    if(n.supported)supports++
    if(Math.abs(n.x-n.px)+Math.abs(n.y-n.py)>.065||Math.abs(n.liftV||0)>.29)stable=false
   }
   if(stable&&supports>=2)c.parked=true
   continue
  }
  const d=limbBase(c.id)
  if(d.gone||d.vx||d.vy||d.vz||d.z&&!d.frame.grounded||d.frame.omega.lengthSq()>.000001||
     grab?.n===d||trunk.parts.length&&!readySegment(d))continue
  const n=c.nodes[0]
  if(c.id<3)sampleGirdle(nextGirdle,c,n,d)
  limbOrigin(anchorPoint,c,n,d,nextGirdle)
  if(Math.abs(n.x-anchorPoint.x)+Math.abs(n.y-anchorPoint.y)+
     Math.abs(nodeHeight(c.id,n)-anchorPoint.z)>.21)continue
  if(!c.nodes.some(v=>v.invMass&&(v.supported||v.floorLoad>0||!c.overhang&&v.lift<1)))continue
  c.parked=true
 }
 if(!held)return
 // Wake neighbours along the live drag first. An AABB overlap alone
 // must not propagate through both proximal thighs and both forearms.
 // Actual transferred loads still wake a parked chain in collisionPass.
 for(const [a,b] of sim.pairs){
  if(!b.e||a.off||b.off||!(a.c===held&&b.c.parked||b.c===held&&a.c.parked))continue
  const margin=12
  if(a.x1+margin<b.x0||a.y1+margin<b.y0||a.z1+margin<b.z0||
     b.x1+margin<a.x0||b.y1+margin<a.y0||b.z1+margin<a.z0)continue
  a.c.parked=b.c.parked=false
 }
}
function sampleRestIsland(){
 const r=restIsland,d=trunk.upper,sim=simulation
 // In a grounded inverted pose the face is part of the support
 // footprint. Its small gaze-driven change in height is not a fall.
 // Require an unchanged horizontal position, no velocity or tumbling
 // and two consecutive grounded samples. Test travel over the full
 // history even when idle presentation is paced below 30 Hz.
 const floor=d.frame.grounded&&d.z< -120&&turned(d)&&!d.vx&&!d.vy&&!d.vz&&
  d.frame.omega.lengthSq()<1e-10
 const balanced=balancedPose(d)
 const seated=r.z===d.z||(floor&&r.floor||balanced)&&Math.abs(r.z-d.z)<.14&&Math.abs(r.q.dot(d.frame.q))>.99999999
 r.floor=floor;r.gazeX=gaze.x;r.gazeY=gaze.y
 const aligned=balanced?Math.abs(r.x-d.x)+Math.abs(r.y-d.y)<.02:r.x===d.x&&r.y===d.y
 r.carried=!!sim.machine?.loaded&&quietFixture(r,d,sim.machine)
 if(!sim.machine?.loaded){r.fixture=null;r.supportSamples=0}
 const fixed=r.layout===sim.groups&&(aligned&&seated||r.carried)&&
  r.revision===markRevision&&r.outfit===s.outfit&&!grab
 // Fixed contacts (floor and bed rails) can oscillate about equilibrium.
 // Check both the single-tick motion and net travel over eight solves.
 if(sim.webBudget&&(trunk.parts.length||neckJoint.mark)){
  for(const b of trunk.bands)if(!b.gone)trackSegment(b)
  if(neckJoint.mark&&!neckJoint.body.gone)trackSegment(spine.head,true)
 }
 const frame=r.cursor
 r.cursor=(frame+3)%24
 let speed=0,travel=0
 for(const c of sim.dynamic){
  let velocity=0,drift=0
  for(const n of c.nodes){
   const z=nodeHeight(c.id,n)
   const samples=n.quietPath??=new Float32Array(24),j=(frame+21)%24
   velocity=Math.max(velocity,Math.abs(n.x-samples[j]),Math.abs(n.y-samples[j+1]),Math.abs(z-samples[j+2]))
   drift=Math.max(drift,Math.abs(n.x-samples[frame]),Math.abs(n.y-samples[frame+1]),Math.abs(z-samples[frame+2]))
   samples[frame]=n.x;samples[frame+1]=n.y;samples[frame+2]=z
  }
  const flex=sim.webBudget?digitTravel(c):0
  speed=Math.max(speed,velocity,flex);travel=Math.max(travel,drift)
  if(sim.webBudget){
   if(c.parked){
    c.skipAge++;c.parked=false
    if(sim.profile)sim.profile.local++
   }else{
    c.skipAge=0
    c.quietTicks=c!==grab?.c&&velocity<.28&&drift<1.05&&flex<.05?Math.min(12,(c.quietTicks||0)+1):0
   }
  }
 }
 r.q??=new THREE.Quaternion()
 r.q.copy(d.frame.q)
 const h=spine.head
 const stable=fixed&&Math.abs(h.x-r.hx)+Math.abs(h.y-r.hy)<.11
 r.hx=h.x;r.hy=h.y
 r.x=d.x;r.y=d.y;r.z=d.z;r.layout=sim.groups;r.revision=markRevision
 r.outfit=s.outfit;r.cup=s.cup;r.softness=s.softness;r.room=sim.fixtures?.revision
 // Isolated ripples in supporting tissue can exceed the entry speed.
 // A well-settled body may hold its pose only while cumulative motion
 // is still below one world unit over the full history.
 // A fully balanced motor pressing against padding can oscillate a
 // little more than a resting limb. Require the unchanging target and
 // twelve slow readings. Gripping, blending back or changing support
 // disables the larger tolerance on the very next step.
 const posed=balanced&&r.slow>=12
 r.still=stable&&(speed<.21&&travel<.61||r.quiet>=12&&speed<(posed?.58:.4)&&travel<(posed?2.08:1))
 if(sim.profile){
  r.unsteady=!fixed?'trunk':!stable?'head':!r.still?'drift':'settling'
  r.speed=speed;r.travel=travel
 }
 r.mobility=s.mobility;r.motion=s.motion
 r.quiet=stable&&speed<1&&travel<(posed?2.72:2)?Math.min(20,r.quiet+1):0
 // Slow sliding on a rail still needs every contact iteration. Only
 // the display mesh can be reused briefly between two such solves.
 r.slow=stable&&speed<1.35&&travel<6.5?Math.min(20,r.slow+1):0
 r.age=0
}
// Release is measured in world units per physics tick. Mouse, pen and
// touch can each deliver several events between ticks (or none at all).
// Use their original timestamps only inside the input callback.
let gripEventTime
function timedGrip(fn){
 return function(e){
  const previous=gripEventTime
  gripEventTime=Number.isFinite(e.timeStamp)&&e.timeStamp>0?e.timeStamp:undefined
  try{return fn.call(this,e)}finally{gripEventTime=previous}
 }
}
function gripTime(){return gripEventTime??performance.now()}
function dragTrace(x,y,z,time=gripTime()){
 const buffer=new Float64Array(24*4)
 let end=-4,count=0
 function point(x,y,z,t=gripTime()){
  if(!Number.isFinite(x+y+z+t))return
  if(count){
   const dt=t-buffer[end+3]
   if(dt<0||dt>164){count=0;end=-4}
   else if(Math.abs(x-buffer[end])+Math.abs(y-buffer[end+1])+Math.abs(z-buffer[end+2])<.018)return
   else if(count>1&&dt<1.5){count--;end-=4}
  }
  end=(end+4)%buffer.length;count=Math.min(count+1,24)
  buffer[end]=x;buffer[end+1]=y;buffer[end+2]=z;buffer[end+3]=t
 }
 point(x,y,z,time)
 function velocity(cap=10,now=gripTime()){
  const v=new THREE.Vector3(),span=88
  // A single jump during pick setup (e.g. snapping to a surface)
  // has no meaningful time derivative, even when released a tick later.
  const oldest=(end+buffer.length-4*(count-1))%buffer.length
  if(count<2||buffer[end+3]-buffer[oldest+3]<6||now-buffer[end+3]>=span)return v
  // Integrate the piecewise-linear path with a triangular time weight.
  // The interval since the last move is a real zero-velocity segment.
  // Repeated coordinates and a final touch-up do not renew the throw.
  let elapsed=0
  for(let i=1,b=end;i<count;i++){
   const a=b?b-4:buffer.length-4
   const far=Math.min(span,Math.max(0,now-buffer[a+3]))
   const near=Math.max(0,now-buffer[b+3])
   const dt=Math.max(2,buffer[b+3]-buffer[a+3])
   const w=(far-near)*(1-(far+near)/span*.5)/dt
   v.x+=(buffer[b]-buffer[a])*w
   v.y+=(buffer[b+1]-buffer[a+1])*w
   v.z+=(buffer[b+2]-buffer[a+2])*w
   elapsed=far
   if(far>=span)break
   b=a
  }
  const h=Math.max(24,elapsed)
  v.multiplyScalar((1000/60)/(h*(1-h/(2*span))))
  const speed=v.length()
  if(speed<.13)return v.setScalar(0)
  // A soft limit preserves differences in ordinary, deliberate throws.
  return v.multiplyScalar(footSoft(.13,.59,speed)*cap*Math.tanh(speed/cap)/speed)
 }
 return {point,velocity}
}
// Observe the body after joint limits and contact projection, including
// the actual angular change rather than the requested orientation.
function carriedMotion(x,y,z,q=null){
 const position=new THREE.Vector3(x,y,z),v=new THREE.Vector3(),step=new THREE.Vector3()
 const rot=q?.clone(),delta=q?.clone(),spin=new THREE.Vector3(),axis=new THREE.Vector3()
 let ticks=0
 function sample(x,y,z,q){
  step.set(x,y,z).sub(position).clampLength(0,15)
  position.set(x,y,z)
  const w=ticks++ ? .51 : 1
  v.lerp(step,w)
  if(rot&&q){
   delta.copy(rot).invert().premultiply(q).normalize()
   const n=Math.hypot(delta.x,delta.y,delta.z)
   const angle=Math.min(.25,2*Math.atan2(n,Math.abs(delta.w)))
   axis.set(delta.x,delta.y,delta.z).multiplyScalar(Math.sign(delta.w||1)*angle/Math.max(n,1e-8))
   spin.lerp(axis,w);rot.copy(q)
  }
 }
 function release(trace,cap){
  const target=trace.velocity(cap),speed=target.length()
  if(!ticks||speed<.06)return target
  // No stored spring energy at a blocked target. Keep motion along a
  // wall and allow a genuine reversal without firing through the wall.
  const actual=v.clone().lerp(step,.29),along=actual.dot(target)/speed
  const travel=actual.length()
  if(travel<.08)return target.setScalar(0)
  const share=footSoft(.0,.65,along/(travel+.01))
  const allowed=Math.max(0,along)*1.35+.21
  target.clampLength(0,allowed)
  actual.multiplyScalar(.68+.04*share).addScaledVector(target,.28*share)
  return actual.clampLength(0,Math.min(speed*1.24,cap))
 }
 return {sample,release,v,step,spin,get ticks(){return ticks}}
}
function trackGrip(g){
 if(!g.edge&&!holdsBody(g)&&!(neckJoint.mark&&g.n===spine.head))return
 const n=g.n,edge=g.edge,k=g.k
 g.trace=dragTrace(g.x,g.y,g.height)
 if(edge){
  const {a,b}=edge
  g.motion=carriedMotion(lerp(a.x,b.x,k),lerp(a.y,b.y,k),lerp(nodeHeight(g.c.id,a),nodeHeight(g.c.id,b),k))
 }else g.motion=carriedMotion(n.x,n.y,n.z,n.frame?.q)
}
function sampleGrip(g){
 const {edge:e,k,n}=g
 if(e){
  const {a,b}=e
  g.motion.sample(lerp(a.x,b.x,k),lerp(a.y,b.y,k),lerp(nodeHeight(g.c.id,a),nodeHeight(g.c.id,b),k))
 }else g.motion.sample(n.x,n.y,n.z,n.frame?.q)
}
function letGo(g,coast){
 if(!g?.motion)return
 const {c,n,edge:e,k,motion:m}=g
 const body=!e&&holdsBody(g)
 const cap=body?7.6:e&&!c.free?6.1:9.75
 const v=coast?m.release(g.trace,cap):new THREE.Vector3()
 if(e){
  const {a,b}=e
  const dx=v.x-lerp(a.x-a.px,b.x-b.px,k),dy=v.y-lerp(a.y-a.py,b.y-b.py,k)
  const dz=v.z-lerp(a.liftV||0,b.liftV||0,k)
  // Correct the velocity at the selected material point. A shared
  // translation preserves relative joint motion and pendulum swing.
  const at=c.nodes.indexOf(a)+k
  for(let i=0;i<c.nodes.length;i++){
   const p=c.nodes[i]
   if(!p.invMass)continue
   const blend=p===a||p===b?1:Math.max(0,1-Math.abs(i-at)*(c.free?.32:.57))
   if(!blend)continue
   p.px=p.x-clamp(p.x-p.px+dx*blend,-10.8,10.8)
   p.py=p.y-clamp(p.y-p.py+dy*blend,-10.8,10.8)
   p.liftV=clamp((p.liftV||0)+dz*blend,p.supported?0:-10.8,10.8)
  }
  if(c.free&&m.ticks>=4)c.settle=0
  c.rollV=coast?clamp(c.rollV||0,-.16,.16):0
 }else{
  if(body){n.vx=v.x;n.vy=v.y}
  else{n.px=n.x-v.x;n.py=n.y-v.y}
  n.vz=n.frame?.grounded||n.supported?Math.max(0,v.z):v.z
  if(n.frame?.omega){
   if(coast)n.frame.omega.lerp(m.spin,.39).clampLength(0,body?.125:.19)
   else n.frame.omega.setScalar(0)
  }
 }
 g.motion=g.trace=null
}

function simulate(idle=false,intermediate=false){
 const sim=simulation,profiler=sim.profile
 contactResponse.step()
 const machine=sim.machine
 if(machine?.active)machine.advance()
 const mounted=machine?.loaded
 let stamp=0
 sim.turnover?.step()
 sim.postures?.advance()
 const r=restIsland
 const independent=r.slow>=4&&independentDrag(idle)
 // Extend the heartbeat only for a quiet live display. Check for
 // input, a moving prop and a support or appearance change every
 // simulation step, even during the longer interval between solves.
 const quiet=idle&&sim.idleBudget&&r.still&&r.quiet>=16&&!sim.props?.moving&&!sim.controls?.carrying
 // Dragging cloth or a distant prop on a phone can use the same
 // support heartbeat. independentDrag still checks the moving bounds
 // every fixed step, including the first step back into contact range.
 const remote=idle&&sim.touchDisplay&&r.still&&r.quiet>=16&&!dialog.open
 // Distance only decouples the prop. A wrist or foot still settling
 // between checks needs another solve even during a remote drag.
 r.asleep=independent&&r.still&&!sim.predicted&&r.quiet>=8&&r.age<(quiet?16:remote?11:6)
 if(r.asleep){
  r.age++;r.steps++
  if(profiler)stamp=performance.now()
  sim.props.tick()
  if(profiler)profiler.timed('props',stamp)
  reaction.pull*=.88
  sim.profile?.mark('settle')
  return
 }
 // Only iterations *between* two presentations may use the shorter
 // contact sweep. Always resolve a periodic support check in full.
 const settlingDown=!grab&&r.slow>=4&&!neckJoint.mark&&!trunk.parts.length&&
  !sim.props?.moving&&!sim.controls?.carrying&&!sim.bonds?.pins?.length&&!sim.field?.loaded
 const compact=intermediate&&!independent&&!settlingDown&&!sim.hinge
 sim.predicted=compact
 if(compact)sim.compactSteps++
 // Interpolate large pointer events in simulation time. A fast motion
 // still follows the whole path instead of skipping intermediate contacts.
 const raw=grab
 const h=spine.head,settling=neckJoint.mark&&h.settle&&raw?.n!==h
 const hx=h.x,hy=h.y,hz=h.z
 if(raw){
  if(!neckJoint.mark&&raw.n===h){
   if(raw.neckNod==null)captureCervicalGrip(raw)
  }
  if(holdsBody(raw)&&raw.axialY==null&&raw.world){
   if(raw.n===trunk.upper)raw.n.frame.released=true
   raw.axialY=undoBody(anchorPoint,raw.n,raw.world.x,-raw.world.y,raw.world.z).y
  }
  if(neckJoint.mark&&raw.n===spine.head){
   // Store these on the persistent grab, before interpolation creates a
   // short-lived copy for a large pointer jump.
   raw.headX??=raw.n.x-raw.startX;raw.headY??=raw.n.y-raw.startY
   raw.headZ??=raw.n.z
  }
  const dx=raw.x-(raw.handleX??raw.startX),dy=raw.y-(raw.handleY??raw.startY)
  const dz=raw.spatial?raw.height-(raw.handleHeight??raw.zero):0
  const k=Math.min(1,10.5/Math.max(.001,Math.hypot(dx,dy,dz)))
  raw.handleX=raw.x-dx*(1-k);raw.handleY=raw.y-dy*(1-k)
  if(raw.spatial)raw.handleHeight=raw.height-dz*(1-k)
  if(k<1)grab={...raw,x:raw.handleX,y:raw.handleY,height:raw.handleHeight}
  if(sim.bonds?.mask&1)grab=sim.bonds.limitGrip(grab)
 }
 const zones=!mounted&&idle&&canParkRegions(sim,r)
 if(sim.webBudget&&(trunk.parts.length||neckJoint.mark)){
  parkSegments(sim,zones)
  if(zones)wakeNearProps(sim,true)
 }
 if(profiler)stamp=performance.now()
 if(mounted||sim.postures?.active||!bedPresent()||trunk.parts.length||neckJoint.mark||grab?.n===trunk.upper||trunk.upper.z||trunk.upper.vz||trunk.upper.vx||trunk.upper.vy||turned(trunk.upper))integrateTrunk()
 sim.compressed=0;sim.contacts=0;sim.roomContacts=0;sim.skullContact=false
 bodyTissue.startLoads()
 integrateSpine()
 const supports=sim.anchors?.body?sim.anchors:null
 if(supports)supports.begin()
 if(trunk.parts.length||trunk.upper.z< -3||turned(trunk.upper)||Math.abs(trunk.upper.x)>46||trunk.upper.y< -2||trunk.upper.y>75)sim.fixtures?.carriers()
 if(mounted)machine.prepare()
 if(profiler)profiler.timed('carriers',stamp)
 stepLegReflex()
 for(const c of sim.chains)if(c.socket){
  poseSocket(c)
  stepPadding(c.edges[0].pad,11,0)
 }
 sim.skin?.begin()
 if(sim.hinge)articulation.damp(sim.hinge)
 if(zones){
  parkRemoteChains(sim,r)
  wakeNearProps(sim)
 }
 for(const c of sim.dynamic){
  if(c.parked)continue
  if(sim.webBudget)c.externalLoad=false
  predict(c);contractThigh(c)
  if(c.guide)sim.postures.prepare(c)
  else {guideElbow(c);relaxJoint(c)}
 }
 sim.bonds?.step()
 sim.field?.step()
 const transfer=sim.postures?.active?.tone<1
 sim.profile?.mark('integrate')
 sim.sweep=(sim.sweep||0)+1
 sim.sweeping=!!sim.webBudget
 const linked=(sim.bonds?.mask&1)||supports?.links
 const short=compact&&!linked
 const iterations=short?(grab&&grab.c!==spine||transfer?7:4):grab?16:12
 const digits=short?iterations-2:5
 const pace=idle&&sim.webLoad&&!settlingDown&&!linked&&!sim.hinge&&!transfer
 for(let i=0;i<iterations;i++){
  if(i<7)solveGrab(i===0)
  if(sim.hinge&&i<4)articulation.torque(sim.hinge)
  else if(i<12&&grab?.edge&&grab.line?.weight)alignGripLine(grab)
  if((sim.bonds?.mask&1)&&!(i%2))sim.bonds.project(1,grab?.125:1/6)
  for(const c of sim.dynamic){
   if(c.parked)continue
   if(transfer&&c.guide)sim.postures.drive(c,i)
   solveChain(c);limitTravel(c)
  }
  if(supports)supports.limbs()
  if(mounted)machine.project()
  if(i===digits){
   if(profiler)stamp=performance.now()
   advanceDigits('exact')
   if(profiler)profiler.timed('digits',stamp)
  }
  if(short){
   // Test the predicted pose and the new finger/toe pads. Retain an
   // additional sweep in the middle of a grip or a motor transition.
   if(!i||i===iterations-1||i===3&&iterations>4)collisionPass(i===3&&iterations>4)
  }else if(i%2===0||i>=7&&(!pace||i===iterations-1)){
   collisionPass(i!==0&&i!==6)
  }
 }
 for(const c of sim.dynamic)if(!c.parked){limitTravel(c);if(c.bearing?.grip)groundFriction(c);fixLength(c)}
 // Restoring lengths can reintroduce a small penetration after a fast
 // pull. Reproject active contacts only, stopping as soon as they clear.
 if(sim.contacts){
  for(let p=0;p<(compact?1:5);p++){
   const depth=collisionPass('exact')
   for(const c of sim.dynamic)if(!c.parked)finishContacts(c)
   if(mounted)machine.project(true)
   if(depth<.04)break
  }
 }
 if(supports)supports.limbs(true)
 if(mounted)machine.project(true,true)
 sim.profile?.mark('constraints')
 if(profiler)stamp=performance.now()
 contactBounds('exact')
 if(profiler)stamp=profiler.timed('bounds',stamp)
 if(sim.skin)for(let i=0;i<sim.limbCount;i++){
  const g=sim.groups[i]
  if(!g.e.foot||g.c.parked)continue
  footLoad(g)
 }
 if(profiler)profiler.timed('sole',stamp)
 for(const c of sim.dynamic){
  if(c.parked)continue
  if(c.settle&&grab?.c!==c){
   // A contact projection at a newly opened joint is not an impulse.
   // Fade in the ordinary velocity solver while preserving gravity.
   const drag=.16+.68*(1-c.settle/12)
   for(const n of c.nodes){
    n.px=lerp(n.x,n.px,drag);n.py=lerp(n.y,n.py,drag)
    n.liftV=Math.min(n.liftV||0,0)
    if(n.supported)n.liftV=0
   }
   c.settle--
  }else if(c.free||c.overhang){
   for(const n of c.nodes)n.liftV=clamp(n.lift-n.prevLift,-10.8,c.resting?.62:10.8)
   const tip=c.edges.at(-1)
   if(tip.foot&&!c.free&&grab?.c!==c&&!c.guide){
    // A mounted ankle feeds the sole correction back into the shin.
    // Absorb that recoil in proportion to pad compression. A free
    // chain balances on its own pads. Damping its two ends unequally
    // would apply an artificial pitch torque to the whole fragment.
    const damp=.46*ankleBearing(tip.foot)
    tip.a.liftV*=1-.67*damp
    tip.b.liftV*=1-damp
   }
   // A landing on curled fingers displaces the palm twice: first
   // against the old pads, then against the new phalanx pose. Only
   // damp positive recoil from a static support, not the downward
   // swing, a moving support lifting the hand or a live grip.
   if(tip.palmLoaded&&grab?.c!==c){
    if(tip.a.liftV>0)tip.a.liftV*=.2
    if(tip.b.liftV>0)tip.b.liftV*=.2
   }
  }else if(c.resting){
   for(const n of c.nodes){
    if(!n.invMass)continue
    const dz=(n.lift||0)-n.prevLift
    n.liftV=clamp(dz,-3.7,.45)
   }
  }
  for(const e of c.edges){
   const {a,b}=e
   const speed=((a.x-a.px+b.x-b.px)*(b.y-a.y)-(a.y-a.py+b.y-b.py)*(b.x-a.x))/(2*e.len)
   const inertia=clamp((e.lastSpeed-speed)*.8,-3,3)
   // Transverse soft tissue lags the vertical acceleration of the bone.
   const vertical=((a.liftV||0)+(b.liftV||0))*.5
   const accel=clamp(vertical-(e.vertical||0),-6,6)
   e.vertical=vertical
   const sag=clamp(((a.lift||0)+(b.lift||0))/60,0,1)*(c.id<3?1.25:2.15)
   e.softV=((e.softV||0)-((e.soft||0)+sag)*.17-accel*.29)*.76
   e.soft=clamp((e.soft||0)+e.softV,-4,3)
   stepPadding(e.pad,profile(c.id,(a.by+b.by)/2)[1],inertia)
   e.lastSpeed=speed
  }
 }
 // A collision from above may lower the cranium after free fall.
 // Enforce the unilateral deck contact without a second impact impulse.
 if(neckJoint.mark&&h.recheckDeck&&!neckJoint.body.gone){
  h.recheckDeck=false
  headDeck(h,grab?.n===h,true)
 }
 if(settling){
  // Settle into the pillow over the first few ticks. The attached
  // pose compresses the pillow further than a free rigid collider can.
  const f=Math.min(1,1.8/Math.max(.01,Math.hypot(h.x-hx,h.y-hy,h.z-hz)))
  h.px=h.x=lerp(hx,h.x,f);h.py=h.y=lerp(hy,h.y,f);h.z=lerp(hz,h.z,f)
  h.vz=Math.min(0,h.vz);h.spin*=.33;h.settle--
 }
 if(grab?.c===spine&&grab.n===spine.neck)press(trunkPadding,grab.x-314,grab.u,4.5)
 if(profiler)stamp=performance.now()
 bodyTissue.resolveLoads()
 stepPadding(trunkPadding,34,(spine.neck.px-spine.neck.x)*.65)
 bodyTissue.advance()
 if(profiler)profiler.timed('soft',stamp)
 // The silhouette of a lock or the chin may cross the underside of a
 // compressible arm after the padding springs have advanced. Resolve
 // that contact with the final skin before displaying the frame.
 if(sim.skullContact){
  for(let i=0;i<(compact?1:3);i++){
   const depth=collisionPass('exact',true)
   for(const c of sim.dynamic)if(c.headSweep===sim.sweep&&!c.parked)finishContacts(c)
   if(depth<.04)break
  }
  if(profiler)stamp=performance.now()
  contactBounds('exact')
  if(profiler)profiler.timed('bounds',stamp)
 }
 if(mounted&&sim.skullContact){machine.project(true);contactBounds('exact')}
 sim.sweeping=false
 if(profiler)stamp=performance.now()
 simulation.props?.tick()
 if(profiler)profiler.timed('props',stamp)
 const load=connectedGrip(grab)?clamp(Math.hypot(grab.x-grab.n.x,grab.y-grab.n.y)/110,0,1):
  typeof actions!=='undefined'&&actions.handles.current?actions.handles.tension():0
 reaction.pull+=(load-reaction.pull)*.12
 sampleRestIsland()
 // A quiet periodic check need not cause a mesh upload on the same
 // frame. Any actual wake invalidates all render-side reuse immediately.
 r.asleep=independent&&r.still&&r.slow>=4&&independentDrag(idle)
 if(!r.asleep)r.epoch++
 if(raw?.motion)sampleGrip(raw)
 grab=raw
 sim.profile?.mark('settle')
}
// Spend only this frame's physics budget. Preserve fractional time, not
// whole overdue ticks. Springs always get 1/60 s, even after a long stall.
// A full contact solve on the last live tick is mandatory. Sleeping polls
// are cheap and have a separate ceiling so idle frames don't run in slow motion.
function advanceWeb(t,sim,step){
 const dt=sim.last?Math.max(0,t-sim.last):step
 sim.last=t
 const total=sim.lag+dt
 const due=Math.floor(total/step+1e-9)
 const ticks=Math.min(12,due)
 sim.lag=Math.max(0,total-due*step)
 sim.steps=sim.compactSteps=0
 sim.stallDrops=due-ticks
 // Keep the released limb fully live while its supported neighbours
 // finish coasting. New grabs, topology changes and a settled carrier
 // immediately end the local optimization. No velocity is clamped.
 if(s.physicsSleep===false)sim.coasting=null
 else if(grab){
  sim.coasting=grab.c?.id&&!grab.c.free?grab.c:null
  sim.localUntil=t+1200
 }else if(sim.coasting&&(t>sim.localUntil||restIsland.still||!sim.dynamic.includes(sim.coasting))){
  sim.coasting=null
 }
 let full=sim.solveCost||0,partial=sim.shortCost||0,live=0,spent=0
 const budget=sim.webBudget
 let start=performance.now()
 while(sim.steps<ticks){
  const polls=restIsland.steps
  const left=ticks-sim.steps
  // Recheck the real elapsed time after each step. A new impact may
  // suddenly be much more expensive than the preceding quiet frame.
  const reserve=Math.max(.2,full)
  const next=Math.max(.1,Math.min(partial||reserve,reserve))
  const final=left===1||live>=5||spent+reserve+next>budget
  const compact=!final&&(sim.webLoad||spent+reserve*left>budget||!full&&left>2)
  simulate(true,compact)
  sim.steps++
  const now=performance.now(),cost=Math.max(0,now-start)
  start=now;spent+=cost
  if(polls===restIsland.steps){
   live++
   if(sim.profile)sim.profile.peak=Math.max(sim.profile.peak,sim.contacts)
   const sample=Math.min(budget*2,Math.max(.05,cost))
   if(sim.predicted)partial=partial?partial+.38*(sample-partial):sample
   else full=full?full+.38*(sample-full):sample
   if(!sim.predicted&&(final||live>=6||spent+full>budget))break
  }else if(spent>=budget)break
 }
 sim.solveCost=full;sim.shortCost=partial
 sim.budgetDrops=ticks-sim.steps
 if(due>sim.steps)sim.dropped=(sim.dropped||0)+due-sim.steps
 if(sim.profile){
  sim.profile.budgetDrops=sim.budgetDrops;sim.profile.stallDrops=sim.stallDrops
 }
 if(sim.profile)sim.profile.reason=restIsland.asleep?'sleep':sleepBlocker(true)||'settling'
 updateExpression(t,Math.min(dt,200))
 contactResponse.express()
}
// Contact springs were tuned for 60 Hz. Never combine steps into a
// longer integration. At 30/60 Hz or on fast devices process the usual
// queue. A long pose or GC pause must not trigger an endless series of
// six expensive contact solves *before* each next pointer/display frame.
function advance(t){
 const sim=simulation,step=1000/60
 if(sim.webBudget)return advanceWeb(t,sim,step)
 const dt=sim.last?clamp(t-sim.last,0,100):16.67
 sim.last=t;sim.lag+=dt
 const adaptive=s.far!==false
 const catching=adaptive&&sim.lag>=2*step
 const start=catching?performance.now():0
 let done=0
 while(sim.lag>=step){
  simulate(adaptive)
  sim.lag-=step;done++
  if(!catching||sim.lag<step)continue
  // Leave room for skinning and rendering. Ignore cheap sleeping
  // steps. A single ordinary missed vsync still gets both full steps.
  const spent=performance.now()-start
  if(spent>step||done>1&&spent*(1+.85/done)>22){
   const stale=Math.floor(sim.lag/step)
   sim.dropped=(sim.dropped||0)+stale
   sim.lag-=stale*step
   break
  }
 }
 sim.steps=done
 updateExpression(t,dt)
 contactResponse.express()
}
function hitImpulse(p,x,y,tool,part,transmission=1,local=isolatedSite(p,y,part),cap){
 restIsland.slow=restIsland.quiet=0
 if(tool===7)return
 const id=root(p)
 const amp=[.081,.58,1.3,.96,.69,.19,1.18,0][tool]*transmission
 if(neckJoint.mark&&p===0){
  if(s.motion)freeHeadImpulse(amp,x>314?-1:1)
  return
 }
 if(part?.free){
  // A loose section reacts locally and never kicks the connected body.
  if(s.motion)for(const n of part.nodes){
   const falloff=Math.exp(-Math.abs(n.by-y)/46)
   n.px-=side(id)*amp*5.5*falloff
   n.py+=amp*2.1*falloff
   n.vz=(n.vz||0)+amp*1.85*falloff
  }
  return
 }
 const band=local?((id>=5?pelvisShift():id>=3&&trunkPart(y,cap))||trunk.upper):null
 if(band){
  if(s.motion){band.vx+=(x>=314?1:-1)*amp*.9;band.vz+=amp*1.2}
  return
 }
 reaction.side=x>=314?1:-1
 reaction.strength=amp
 if(!s.motion)return
 startLegReflex(amp)
 const dir=-reaction.side
 if(!neckJoint.mark)spine.head.px-=dir*amp*(p===0?5.2:p<5?1.8:.7)
 spine.neck.px-=dir*amp*(p===3||p===4?3:1)
 if(id===3||id===4)kick(trunkPadding,-dir,(y-109)/116,amp*6)
 for(const idx of ids){
  const c=rig[idx].main
  if(c.socket)continue
  for(const e of c.edges)if(idx===id&&y>=e.a.by&&y<=e.b.by){
   const k=(y-e.a.by)/(e.b.by-e.a.by)
   kick(e.pad,x-bindX(id,y),k,amp*5.1)
   kick(e.pad,bindX(id,y)-x,k,amp*1.7)
  }
  for(let i=1;i<c.nodes.length;i++){
   const n=c.nodes[i],near=idx===id?Math.exp(-Math.abs(n.by-y)/71):0
   const knee=idx>=5&&n.by===joints[idx][1]
   n.px-=side(idx)*amp*(knee?near*.18:.48+near*6.7)
   n.py+=amp*(near*2.2+.18*i)
  }
 }
}
