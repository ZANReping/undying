const regions=['头部','右臂','左臂','躯干','腹部','右腿','左腿','右脚','左脚','右手','左手']
// Coordinates use the 627-unit examination table. Each limb has a centerline,
// width profile, articulation points and its own procedural geometry.
const limbs={
 1:[[276,112,7],[270.7,128,10.9],[266.4,145,11.2],[266,168,9.8],[263.5,193,9.25],[256,212,10.3],[250.35,233,8.3],[243,263,6.62],[241,284,10],[238,312,6]],
 2:[[352,112,7],[357.3,128,10.9],[361.6,145,11.2],[362,168,9.8],[364.5,193,9.25],[372,212,10.3],[377.65,233,8.3],[385,263,6.62],[387,284,10],[390,312,6]],
 5:[[288,280,23],[290,320,19],[291,345,16.4],[292,373,13.9],[292,389,13.6],[289,403,12.7],[288,429,15.1],[287,448,13.8],[285,480,9.8],[284,506,8.3],[284,518,8.65],[284,528,9],[285,564,14],[285,575,10]],
 6:[[340,280,23],[338,320,19],[337,345,16.4],[336,373,13.9],[336,389,13.6],[339,403,12.7],[340,429,15.1],[341,448,13.8],[343,480,9.8],[344,506,8.3],[344,518,8.65],[344,528,9],[343,564,14],[343,575,10]]
}
const root=p=>({7:5,8:6,9:1,10:2})[p]||p
// The rig can also run without a shop, e.g. in the neutral GLB exporter.
function vitalCap(k){
 const l=s.training?.[k]?.active||0
 return 100+l*(k==='health'?40:20)
}
function vitalScale(k){return 100*(s[k]||0)/vitalCap(k)}
const isDown=()=>!!s.coma||!s.health||!s.mind
// Sensation follows the connected component containing the head. The
// proximal and distal faces occupy the same bind coordinates, so check
// their address as well as the chain. A leg inherits the pelvis even
// when the rig was reached via a shoe or toe.
function isolatedSite(p,y,c,cap){
 if(c?.free)return true
 if(p===0)return !!neckJoint.mark&&!!cap?.free
 if(neckJoint.mark)return true
 const id=root(p)
 if(id===5||id===6)return !!trunk.cuts.length
 return (id===3||id===4)&&!!trunkPart(y,cap)
}
function connectedGrip(g){
 if(!g||g.c?.free)return false
 if(g.n===spine.head)return true
 if(neckJoint.mark)return false
 if(g.c===spine)return !g.n?.mark
 return g.c?.id<5||!trunk.cuts.length
}
function missingHemispheres(){
 if(!s.loose)return 0
 return outsideBody('brain')?2:+outsideBody('leftBrain') + +outsideBody('rightBrain')
}
function profile(id,y){
 const points=limbs[id]
 let k=1
 while(k<points.length-1&&points[k][1]<y)k++
 let [x0,y0,r0]=points[k-1],[x1,y1,r1]=points[k],f=clamp((y-y0)/(y1-y0),0,1)
 return [x0+(x1-x0)*f,r0+(r1-r0)*f]
}
function cutSite(p,y){
 let id=root(p)
 y=clamp(y,id<3?131:286,id<3?276:544)
 const [x,r]=profile(id,y)
 return {x,y,r}
}
// Keep the last unfiltered frame for opening the full-size inspector.
const portraitRaw=surface2D(420)
let closeup=portraitRaw
const gaze={x:0,y:0,tx:0,ty:0}
let ready=false,dirty=true,dragMode=false,grab=null
const growing={},rig={},ids=[1,2,5,6],joints={1:[128,193,263,311],2:[128,193,263,311],5:[278,392,518,577],6:[278,392,518,577]}
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
const vec=(x,y)=>({x,y,px:x,py:y,bx:x,by:y})
const downAngle=(a,b)=>Math.atan2(a.x-b.x,b.y-a.y)
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
const side=id=>id%2?-1:1
function bindX(id,y){return id===0||id===3?314:profile(id,y)[0]}
// Keep the partition in bind coordinates. Every visible fragment owns
// its own pose, end stops and collision chain. Reordering impacts never
// transfers a detached piece to the other side of an existing joint.
// A 1536 x 896 stamp atlas stores front and rear projections for five
// distinct regions and a 24 x 4 bank of independent 64 px section tiles.
function patchColumn(id){
 return id===1||id===2?id:id===5||id===6?id-2:0
}
function sectionTile(id,index,free){
 if(index===10&&id>=5)return 88+2*(id-5)+Number(free)
 return (id===0?80:id===3?82:(patchColumn(id)-1)*20)+index*2+Number(free)
}
function cutsFor(id){
 return s.marks.filter(m=>m.cut&&!m.crown&&(m.id??root(m.p))===id).sort((a,b)=>a.y-b.y)
}
function segmentAt(id,y,cap){
 const r=rig[id]
 if(!r)return null
 // The two faces share a bind height, but belong to adjacent pieces.
 // Both pieces can already be loose after a second split.
 if(cap){
  const k=r.cuts.findIndex(m=>m.y===cap.y)
  if(k>=0)return r.parts[k+(cap.free?1:0)]
 }
 for(let i=r.cuts.length-1;i>=0;i--)if(y>=r.cuts[i].y)return r.parts[i+1]
 return r.main
}
function nextCut(p,y,hit){
 const id=root(p),q=cutSite(p,y),r=rig[id]
 if(!r||!r.mark)return q
 const c=hit?.id===id?hit:segmentAt(id,y)
 // Avoid a zero-length bone, coincident caps or a split outside the
 // touched fragment. A second strike there still changes its surface.
 if(segmentAt(id,q.y)!==c)return null
 if(r.cuts.some(t=>Math.abs(t.y-q.y)<(id<3?18:24)))return null
 return q
}
function chain(id,ys,free,prev,fragment=0){
 const start=ys[0],end=ys.at(-1)
 const release=free&&prev&&prev.nodes[0].by!==start
 const nodes=ys.map((y,i)=>{
  const x=bindX(id,y),n=vec(x,y)
  n.restX=n.restY=undefined;n.locked=false;n.loadAge=0;n.floorLoad=0;n.supported=false
  if(prev){
   const edge=prev.edges.find(e=>e.a.by<=y&&e.b.by>=y)
   if(edge){
    const k=(y-edge.a.by)/(edge.b.by-edge.a.by)
    for(const key of ['x','y','px','py','lift','liftV','z','vz'])n[key]=(edge.a[key]||0)*(1-k)+(edge.b[key]||0)*k
   }else if(y>prev.end&&prev.edges.length){
    // Regeneration can be drawn before the next physics tick. Extend
    // along the last posed shaft, not towards the old bed coordinates.
    // Use the endpoint's velocity without extrapolating its angular kick.
    const {a,b}=prev.edges.at(-1)
    let dx=b.x-a.x,dy=b.y-a.y,dz=nodeHeight(id,b)-nodeHeight(id,a)
    if(Math.abs(dx)+Math.abs(dy)+Math.abs(dz)<.001){dx=b.bx-a.bx;dy=b.by-a.by;dz=0}
    const k=Math.hypot(x-b.bx,y-b.by)/Math.hypot(dx,dy,dz)
    n.x=b.x+k*dx;n.y=b.y+k*dy
    n.px=b.px+k*dx;n.py=b.py+k*dy
    n.lift=nodeHeight(id,b)+k*dz-bindHeight(id,n)
    n.liftV=(b.liftV||0)+(b.vz||0)
    n.z=n.vz=0
   }
  }
  if(!prev&&!bedPresent())n.lift=n.prevLift=limbBase(id).z
  if(free){
   const dx=side(id)
   if(!prev){
    // Saved cuts do not include transient velocities. Lay them out on
    // the appropriate side and leave room for the two adjacent rims.
    n.x=n.px=x+dx*((id<3?40:47)+i*2+(fragment%2)*15)
    n.y=n.py=y+12+6*Math.min(fragment,4)
    n.z=0;n.vz=0
   }
  }
  return n
 })
 const edges=nodes.slice(1).map((b,i)=>{
  const a=nodes[i],A={x:a.bx,y:a.by},B={x:b.bx,y:b.by}
  return {a,b,len:dist(A,B),rest:downAngle(A,B),id,free}
 })
 // A cut removes the constraint, not the velocity of the material.
 // Leave a small kerf along the shaft without injecting energy into
 // either chain. Keep all the interpolated pose and angular velocities.
 if(release){
  const a=nodes[0],b=nodes[1],k=1.8/Math.max(2,Math.hypot(b.x-a.x,b.y-a.y,b.by-a.by))
  const dx=(b.x-a.x)*k,dy=(b.y-a.y)*k
  for(const n of nodes){n.x+=dx;n.px+=dx;n.y+=dy;n.py+=dy}
 }
 // Dragging a new piece must not add properties to a hot solver object.
 // These links change during placement, stacking and release.
 const part={nodes,edges,free,id,start,end,settle:release?12:0,roll:prev?.roll||0,rollV:prev?.rollV||0,
  above:null,dragged:null,resting:null,overhang:false}
 // Only the new chain containing the original tip inherits its live
 // fingers. Rebuild contact volumes on the new bones, retaining the
 // roll, bend and spring velocities instead of reopening the hand.
 if(prev&&end===joints[id][3]&&prev.end===end){
  const old=prev.edges.at(-1),tip=edges.at(-1)
  for(const key of ['roll','rollV','lastPalmYaw','lastPalmPitch','frameYaw','framePitch','transport','live','digits','fingers','arch','flex','flexSpeed','opposition','swing','lastLift','lastSpeed']){
   if(old[key]!==undefined)tip[key]=old[key]
  }
  if(release&&old.mount&&tip.roll!=null)tip.roll+=old.mount
 }
 if(release&&prev.mountWeight){
  // Carry the transverse axis into world space when the old parent
  // was turned. The new fragment no longer receives its mount roll.
  const e=prev.edges.find(p=>p.a.by<=end&&p.b.by>=end)||prev.edges.at(-1)
  part.roll=wrap(part.roll+(e.mount||0))
 }
 for(const e of edges)e.part=part
 return part
}
function rebuildRig(home=false){
 // The presence of a posed rig distinguishes live input from boot.
 // This must not depend on the frame rate or the age of a saved mark.
 const previousHead=neckJoint.mark
 syncNeck(ids.some(id=>rig[id]))
 let rebind=syncTrunk()||previousHead!==neckJoint.mark
 for(const id of ids){
  const cuts=cutsFor(id),old=rig[id],list=joints[id]
  if(old&&old.cuts.length===cuts.length&&cuts.every((m,i)=>old.cuts[i]===m))continue
  rebind=true
  const limits=[list[0],...cuts.map(m=>m.y),list.at(-1)]
  const parts=[]
  for(let i=0;i<limits.length-1;i++){
   const a=limits[i],b=limits[i+1]
   const ys=[a,...list.filter(y=>y>a+2&&y<b-2),b]
   const source=old?.parts.find(c=>a>=c.start&&b<=c.end)??(i===0?old?.main:null)
   const c=source&&source.start===a&&source.end===b?source:chain(id,ys,i>0,source,i)
   // A remnant shorter than the socket radius belongs to the clavicle.
   c.socket=id<3&&i===0&&b-a<=12
   if(c.socket)poseSocket(c)
   c.row=id+i*7;c.before=cuts[i-1];c.after=cuts[i]
   parts.push(c)
  }
  rig[id]={main:parts[0],detached:cuts.length?parts.at(-1):null,mark:cuts[0],cuts,parts}
 }
 // A new mark usually changes only the surface. New collision
 // segments must be valid even before the next fixed physics step.
 // A surface-only edit can keep the stance. Release goals immediately
 // if the carrier or a driven chain was replaced, even before simulate().
 if(home||rebind)simulation.postures?.release()
 if(rebind){frameIntervals();updateDigitLimits()}
 const prior=simulation.gone
 wasteOwners()
 if(rebind||prior!==simulation.gone)createContacts()
 if(home&&!bedPresent())seatFigureOnFloor()
 contactBounds()
 dirty=false
}
// Only called for a full reset or first load. A live change of the
// room layout releases the body under gravity instead. Use the same
// support envelope as the solver before the first pose is uploaded.
function seatFigureOnFloor(){
 restIsland.quiet=restIsland.slow=0;restIsland.asleep=false
 for(const d of trunk.bands){
  carrierBounds(d)
  d.z=wardFloorZ-d.frame.low;d.vz=0
  d.frame.count=d.frame.still=0;d.frame.grounded=true
 }
 for(const c of simulation.chains){
  const z=limbBase(c.id).z
  for(const n of c.nodes){
   n.lift=n.prevLift=z;n.z=n.vz=n.liftV=0
  }
 }
 if(neckJoint.mark){
  const n=spine.head
  n.z-=skullGap(headPose());n.vz=0
 }
}
function startRegrowth(p){
 const m=cut(p)
 if(m&&!m.neck&&!m.torso&&s.motion)growing[root(p)]={m,start:performance.now(),endY:m.y}
}
// Keep visibility, picking and contact lengths on the same clock.
function updateRegrowth(t){
 for(const id of ids){
  const g=growing[id]
  if(!g)continue
  const f=clamp((t-g.start)/1130,0,1)
  if(f>=1||rig[id].mark||!s.motion)delete growing[id]
  else g.endY=lerp(g.m.y,joints[id][3],f)
 }
}
// The upper anchor carries the head and attached shoulder chains.
// Cuts use the unposed longitudinal coordinate, even after a piece moves.
// Each plane owns the interval immediately below it, never the upper rim.
const trunk={cuts:[],parts:[],upper:{x:0,y:0,z:0,vx:0,vy:0,vz:0,carrier:true}},fixedBase={x:0,y:0,z:0}
function trunkPart(y,cap){
 for(let i=trunk.cuts.length-1;i>=0;i--){
  const h=trunk.cuts[i].y
  if(cap?.torso?cap.y>h||cap.y===h&&cap.free:y>=h)return trunk.parts[i]
 }
 return null
}
function bodyShift(y){return trunkPart(y)||trunk.upper}
function pelvisShift(){return trunk.parts.at(-1)||trunk.upper}
function resetCarrier(){
 simulation.postures?.release()
 bodyTissue.reset()
 if(!neckJoint.mark)spine.head.cervical=null
 Object.assign(trunk.upper,{x:0,y:0,z:bedPresent()?0:wardFloorZ-mattressZ,vx:0,vy:0,vz:0,frame:null})
 frameIntervals()
 }
function syncTrunk(){
 const cuts=cutsFor(3)
 if(cuts.length===trunk.cuts.length&&cuts.every((m,i)=>m===trunk.cuts[i]))return false
 const parts=cuts.map(m=>{
  const old=trunkPart(m.y)
  if(old?.mark===m)return old
  return duplicateCarrier(old||trunk.upper,m)
 })
 Object.assign(trunk,{parts,cuts})
 return true
}
function trunkSite(q){
 if(q.cap||q.region!==3||q.y<146||q.y>235||trunk.cuts.length>=3)return null
 const y=Math.round(clamp(q.y,155,235)*2)/2+.073
 if(trunk.cuts.some(m=>Math.abs(m.y-y)<26)||trunkPart(q.y)!==trunkPart(y))return null
 const r=35+Math.max(0,190-y)*.26+Math.max(0,y-204)*.42
 return {id:3,x:314,y,r,depth:24+Math.max(0,185-y)*.35,torso:true}
}
function sawSite(q){
 if(q.cap||q.globe||q.cranial)return null
 if(crownSite(q))return {id:0,crown:true,x:314,y:vaultY,r:40.6,depth:42.7}
 if(neckTarget(q)&&!neckJoint.mark)return {id:0,x:314,y:neckLine,r:11.8,neck:true,dir:q.x>314?1:-1}
 // The upper sleeve and the hem can be assigned to the trunk by
 // the clothing mesh. Resolve their nearest anatomical joint explicitly.
 const dist=Math.abs(q.x-314),left=q.x<314
 // The oblique shoulder patch belongs to the free arm. Its pick rows
 // start at the socket, where the normal minimum cut spacing would
 // otherwise reject the entire junction. Snap within that band only.
 // Keep this a limb cut so the owner is the free chain, not the torso.
 const arm=q.region===1||q.region===2?q.region:0
 if(arm){
  const chain=q.c||q.edge?.part||segmentAt(arm,q.y)
  if(chain?.before?.rootJoint&&chain===rig[arm].parts[1]&&q.y<=chain.start+18){
   const site=nextCut(arm,chain.start+18,chain)
   return site&&{...site,id:arm,armJoint:true}
  }
 }
 const lateral=sliceSide(q)
 if(lateral)return localCuts().some(p=>p.key===lateral.key)?null:lateral
 const shoulder=(q.region===3&&dist>27&&q.y>=107&&q.y<(dist>32?146:138)||q.region>0&&q.region<3&&q.y<=136&&!q.c?.free)
 const hip=q.region===3&&dist>=9&&dist<=48&&q.y>=261&&q.y<=293
 if(shoulder||hip){
  const id=(left?1:2)+(hip?4:0),y=hip?286:131
  const site=nextCut(id,y,rig[id].main)
  return site&&{...site,id,joint:true,rootJoint:shoulder}
 }
 if(q.region===3&&q.y<=235)return trunkSite(q)
 return limbs[root(q.p)]?nextCut(q.p,q.y,q.c):null
}
const spine={neck:vec(314,111),head:vec(314,56),base:vec(314,230)}
function toggleDrag(on){
 actions.cancel()
 dragMode=on;grab=null
 el('drag').classList.toggle('active',on)
 el('drag').setAttribute('aria-pressed',on)
 target.style.cursor=on?'grab':'crosshair';reticle.style.display='none'
 if(on)say('双指开合升降，扭转调角度。鼠标用滚轮、Q / E。抓住可翻面，点「姿势」可摆动作。')
 else say('已切换到'+tools[s.selected][0]+'。')
}
// Optional trial pose. Start at a settled elbow, wrist and fingertip
// recorded with both hands resting, then use ordinary contacts and gravity.
// No grab is created. Releasing either support can move both arms.
function trialFoldArms(reach=false){
 function place(id,roll,palm,points){
  const c=rig[id].main,e=c.edges[2]
  c.roll=roll;e.roll=palm
  c.resting={age:96,aim:c.nodes[2],roll,miss:0}
  c.above=id===2?[rig[1].main]:[]
  points.forEach(([x,y,z],i)=>{
   const n=c.nodes[i+1]
   n.x=n.px=n.restX=x;n.y=n.py=n.restY=y
   n.lift=n.prevLift=z-bindHeight(id,n)
  })
 }
 if(reach){
  // Settled cross-body pose after reaching towards the other shoulder.
  place(1,.3056,-.0643,[[265.51,160.28,53.64],[331.34,131.07,42.08],[357.6,105.48,10.72]])
 }else{
  place(1,.344,.161,[[241.05,185.93,3.5],[307.28,190.61,33.69],[350.38,206.23,18.65]])
  place(2,-.227,-.55,[[378.9,189.4,3.5],[320.3,175.3,44.6],[278.1,159.9,27]])
 }
 contactBounds()
}
function loadFigure(){
 rebuildRig(true)
 target.oncontextmenu=e=>e.preventDefault()
}

function renderFigure(t,initial=false,clock){
 const cover=grab?.n?.y>408,prop=avatar?.controls.carrying
 const cam=avatar?.controls.state,far=(cam?.distance||0)>2260
 const attire=!!avatar?.patient.footwear?.hold
 const inspecting=attire||!!(cam&&cam.center.y< -392&&cam.distance<512&&
   avatar?.patient.footwear?.sides.some(p=>p.shoe||p.sock))
 el('bay').classList.toggle('roomMap',far)
 el('bay').classList.toggle('closeFit',inspecting)
 const obstructed=far||inspecting||!!neckJoint.mark&&spine.head.x<190&&spine.head.y>430||
  simulation.chains.some(c=>c.free&&c.nodes.some(n=>n.x<172&&n.y>455))
 el('portrait').classList.toggle('blocked',obstructed)
 el('portrait').classList.toggle('recede',obstructed||!!(cover&&grab.n.x<207)||!!(prop&&prop.x<209&&prop.y>395))
 el('speech').classList.toggle('recede',far&&!isDown()||attire||!!(cover&&grab.n.x>417)||!!(prop&&prop.x>417&&prop.y>395))
 if(dirty)rebuildRig()
 updateRegrowth(t)
 if(clock){clock.start=performance.now();clock.prior=simulation.dropped||0}
 advance(t)
 if(clock)clock.stepped=performance.now()
 avatar.render(t,initial,clock)
}
