// Quick half-turn in the current camera frame. Work in the same
// right-handed, positive-Y-down coordinates as the contact solver.
function makeTurnover(T,camera,ward,carrying){
 const V=T.Vector3,Q=T.Quaternion,{props}=ward
 const d=new V(),across=new V(),normal=new V(),orient=new Q()
 let job=null
 function owner(){
  const p=props.held
  if(p)return p.mobile&&!p.fixed?p:null
  if(grab)return grab.bodyTurn||grab.edge&&grab.c.free&&!grab.c.gone?grab:null
  const h=avatar?.loose?.held
  return h?.free&&!h.fine&&!h.a.part.gone?h:null
 }
 const canFlip=()=>!!owner()
 function frame(edge,axis,width){
  const {a,b,id}=edge
  axis.set(b.x-a.x,b.y-a.y,nodeHeight(id,b)-nodeHeight(id,a)).normalize()
  width.set(axis.y,-axis.x,0)
  if(width.lengthSq()<1e-8)width.set(1,0,0)
  else width.normalize()
  width.applyAxisAngle(axis,-(edge.volume?.spin??edge.roll??0))
 }
 // Sample both arcs. Prefer the direction which lifts a long free end
 // rather than attempting to swing it down through the support surface.
 function plan(j,pts){
  const {at,axis}=j
  let best=Infinity,reach=0
  for(const s of pts)reach=Math.max(reach,s.p.length()+s.r)
  for(const sign of [1,-1]){
   let rise=0,rest=0
   for(let k=0;k<=16;k++){
    orient.setFromAxisAngle(axis,sign*Math.PI*k/16)
    for(const s of pts){
     d.copy(s.p).applyQuaternion(orient).add(at)
     let floor=belowBed(d.x,d.y,at.z)?wardFloorZ:mattressZ
     if(j.kind!=='body'){
      const top=simulation.skin?.at(d.x,d.y,at.z)
      if(Number.isFinite(top))floor=Math.max(floor,top)
     }
     if(j.support!=null)floor=Math.max(floor,j.support)
     const h=floor+s.r+2.4-d.z
     rise=Math.max(rise,h)
     if(k===16)rest=Math.max(rest,h)
    }
   }
   if(rise<best){
    best=rise;j.sign=sign
    j.rise=Math.min(rise+Math.min(3,rise*.1),Math.max(0,wardCeilingZ-at.z))
    j.rest=Math.min(rest,j.rise)
   }
  }
  j.span=clamp(Math.ceil(22+reach*.21),24,63)
  j.lead=j.rise>.05?clamp(Math.ceil(j.rise*.165)+4,5,31):0
  j.tail=j.rise-j.rest>.05?clamp(Math.ceil((j.rise-j.rest)*.18)+3,6,26):0
 }
 function flip(axis=0){
  const g=owner()
  if(!g)return false
  const stamp=g.grasp||g
  if(job?.stamp===stamp){job.next=axis;return true}
  const u=new V(+(axis===1),+(axis!==1),0).applyQuaternion(camera.quaternion)
  u.y*=-1
  const at=new V(),samples=[]
  const point=(p,r)=>samples.push({p:new V().copy(p).sub(at),r})
  const j={g,stamp,axis:u,at,age:0,last:0,lift:0}
  if(g.mobile){
   j.kind='prop'
   at.copy(g.grasp).applyQuaternion(g.q).add(g.pos)
   if(g.grounded||g.pos.distanceToSquared(g.initial)<.25&&g.startedGrounded)j.support=g.z0
   for(const s of g.samples)point(s.at,s.r)
   g.articulation?.orient()
  }else if(g.bodyTurn){
   j.kind='body'
   const n=g.n,f=n.frame,head=n===spine.head
   if(n===trunk.upper)f.released=true
   if(head)at.copy(headPose())
   else at.set(314+n.x,f.cy+n.y,n.z)
   at.add(d.copy(g.bodyTurn.local).applyQuaternion(f.q))
   for(const group of simulation.groups){
    if(group.off||group.tag!==(head?'head':'trunk'))continue
    for(const v of group.spans)if(v.r){
     if(head||bodyShift(v.start.v)===n)point(v.a,v.r)
     if(head||bodyShift(v.end.v)===n)point(v.b,v.r)
    }
   }
   if(!samples.length)point(at,head?46:61)
  }else if(g.edge){
   j.kind='limb'
   const {a,b,id}=g.edge,k=g.k
   at.set(lerp(a.x,b.x,k),lerp(a.y,b.y,k),lerp(nodeHeight(id,a),nodeHeight(id,b),k))
   j.forward=new V();j.width=new V()
   frame(g.edge,j.forward,j.width)
   const pin=g.pin
   j.arm=g.line?.lever?.clone()||new V()
   if(pin&&!g.line?.lever){
    across.set(j.forward.y,-j.forward.x,0).normalize().applyAxisAngle(j.forward,(g.baseRoll||0)-(g.c.roll||0)+(pin.carry||0)-(g.edge.transport||0))
    j.arm.copy(across).multiplyScalar(pin.u).addScaledVector(j.forward,pin.v)
     .addScaledVector(normal.crossVectors(across,j.forward),pin.w)
   }
   at.add(j.arm)
   for(const n of [a,b])point(d.set(n.x,n.y,nodeHeight(id,n)),profile(id,n.by)[1])
   j.line=g.line={weight:1,goal:j.forward.clone(),lever:j.arm.clone(),turn:0,quick:true}
   j.line.goal.y*=-1
   g.twisting=true
  }else{
   j.kind='loose'
   at.copy(g.pin?.target||g.sling?.target||g.contact||g.a.p)
   if(g.pin){
    const {coords,radii}=g.a.cord
    for(let i=0;i<coords.length;i++)point(coords[i],radii[i])
   }else{
    point(g.a.p,g.a.extent.length())
   }
  }
  plan(j,samples)
  job=j
  return true
 }
 function step(){
  if(!job)return
  const j=job,g=j.g
  if(owner()!==g||j.stamp!==(g.grasp||g)||j.line&&j.line!==g.line){
   job=null;return
  }
  const t=++j.age,progress=footSoft(j.lead,j.lead+j.span,t)
  const f=progress*j.sign*Math.PI,angle=f-j.last
  const lift=j.lead?j.rise*footSoft(0,j.lead,t)-(j.tail?(j.rise-j.rest)*footSoft(j.lead+j.span,j.lead+j.span+j.tail,t):0):0
  const rise=lift-j.lift
  orient.setFromAxisAngle(j.axis,angle)
  if(j.kind==='prop'){
   const p=carrying()
   if(p?.item===g)p.raise+=rise
   g.goal.z+=rise
   g.flipGrip=g.grasp
   props.turn(j.axis,angle)
  }else if(j.kind==='body'){
   const {local,goal}=g.bodyTurn
   const old=d.copy(local).applyQuaternion(goal)
   goal.premultiply(orient).normalize()
   old.sub(across.copy(local).applyQuaternion(goal))
   g.x+=old.x;g.y+=old.y;g.height+=old.z+rise
   g.raise=(g.raise||0)+rise;g.twisting=true
  }else if(j.kind==='limb'){
   const line=j.line
   orient.setFromAxisAngle(j.axis,f)
   const forward=line.goal.copy(j.forward).applyQuaternion(orient)
   const width=d.copy(j.width).applyQuaternion(orient)
   across.set(forward.y,-forward.x,0)
   if(across.lengthSq()<1e-8)across.set(1,0,0)
   else across.normalize()
   normal.crossVectors(across,forward)
   const spin=Math.atan2(width.dot(normal),width.dot(across))
   const end=g.c.edges.at(-1)
   const ref=end.roll??g.c.roll??0,relative=(g.edge.volume?.spin??ref)-ref
   const bias=end.foot?-side(g.c.id)*.085+(end.peelRoll||0)+(end.transport||0):0
   g.roll+=wrap(spin-relative-bias-g.roll)
   forward.y*=-1
   line.lever.copy(j.arm).applyQuaternion(orient)
   line.turn=f;g.height+=rise;g.raise=(g.raise||0)+rise
  }else avatar.loose.turn(orient,rise)
  j.last=f;j.lift=lift
  if(t>=j.lead+j.span+j.tail){
   job=null
   if(j.next!=null)flip(j.next)
  }
 }
 return {canFlip,flip,step,get running(){return !!job}}
}
