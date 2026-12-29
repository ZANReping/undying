// One grab controller for a cut lip, a visible structure behind it, and
// items resting elsewhere in the ward. A pointer owns one target until
// release, even when it crosses other layers, props or the body.
function createHandles(indicator){
 const V=THREE.Vector3
 let current=null
 function nearest(q,touch){
  const tissue=avatar.patient.tissue
  let best=null
  const hit=strokePoint(q)
  for(let j=s.marks.length-1;j>=0;j--){
   const m=s.marks[j]
   if(m.i!==0||!m.spatial||m.hair||m.cap||!m.trace?.length||!traceMatch(m,q)||!markOnLayer(m,q))continue
   if(m.limits&&(q.y<m.limits[0]||q.y>m.limits[1]))continue
   const trace=tissue.onOutfit(m)
   if(!trace||trace.length<2)continue
   let dist=Infinity,loc=0,length=0,candidate
   for(let i=1;i<trace.length;i++){
    const a=trace[i-1],b=trace[i]
    if(!a||!b){
     const l=m.trace[i-1],r=m.trace[i]
     length+=Math.hypot(r[0]-l[0],r[1]-l[1],r[2]-l[2])
     continue
    }
    const u=b[0]-a[0],v=b[1]-a[1],w=b[2]-a[2],d2=u*u+v*v+w*w
    if(d2<.0001)continue
    const t=clamp(((hit[0]-a[0])*u+(hit[1]-a[1])*v+(hit[2]-a[2])*w)/d2,0,1)
    const x=a[0]+t*u,y=a[1]+t*v,z=a[2]+t*w
    const d=(hit[0]-x)**2+(hit[1]-y)**2+(hit[2]-z)**2,len=Math.sqrt(d2)
    if(d<dist&&(!q.c?.edges||segmentAt(root(q.p),y)===q.c)){
     dist=d;loc=length+len*t
     candidate={tangent:new V(u,v,w).normalize(),offset:new V(hit[0]-x,hit[1]-y,hit[2]-z),power:lerp(a[3],b[3],t)}
    }
    length+=len
   }
   if(!candidate||length<.01)continue
   if(stitchClosure(m,loc/length)>.66)continue
   const d=Math.sqrt(dist),level=candidate.power,old=tissue.openings.value(m)
   const span=spreadLimit(m,length,level),envelope=spreadEnvelope(loc/length)
   const v=candidate.offset
   const factor=spreadLoad(m.peel,old,loc/length,v.x,v.y,v.z,d)
   const radius=slitProfile(0,level,length,loc,...hit,q.p>=7)[0]*(m.cleaver?2.32:1)+old*span*envelope*factor
   const precision=q.p===0||q.p>=7
   const tolerance=(touch?5.22:3.14)*(precision?.64:1)
   if(d>radius+tolerance)continue
   // An open bank wins over duplicate strokes below it. Without an
   // opening, prefer the deepest stroke of a retraced line.
   const cost=d-radius*.93-.68*level
   if(!best||cost<best.cost){
    best={kind:'lip',mark:m,old,cost,radius,d,span,level,length,loc,...candidate}
   }
  }
  return best
 }
 function find(q,manual=false,touch=false){
  if(!q||q.item)return null
  const fine=!manual&&s.selected===12
  const op=resolve(q,manual,touch,fine)
  if(fine&&op){
   op.pliers=op.fine=true
   if(op.kind==='part')op.text=op.label+(op.loose?' · 夹取':' · 向外牵拉')
  }
  return op
 }
 function resolve(q,manual,touch,fine){
  const pliers=!manual&&(s.selected===1||fine)
  if(q.attire)return avatar.patient.footwear.find(q,manual)
  if(pliers&&!fine&&q.nail!=null)return null
  if(q.cranial&&(manual||pliers)){
   const tissue=avatar.patient.cranial.pick(q)
   if(tissue)return {kind:'part',...tissue,point:q.world,pliers,label:tissue.part.label,text:tissue.part.label+' · 向外拖动'}
  }
  if(q.cranial||q.globe&&!manual)return null
  if(q.organ){
   if(!manual&&!pliers)return null
   const label=organLibrary[q.organ.index][1]
   return {kind:'part',part:q.organ,face:q.triangle,point:q.world,label,text:label+' · 拖动',pliers}
  }
  if(fine&&q.patch?.userData.looseWear)return avatar.patient.footwear.loose.findPinch(q)
  if(fine&&(q.patch||q.cap))return avatar.patient.precision.find(q,touch)
  if(q.loose){
   if(!manual&&s.selected===7&&!q.loose.part.eye&&!q.loose.part.vault&&!q.loose.part.brain)return null
   const a=q.loose,repair=!manual&&s.selected===11
   return {kind:repair?'restore':'part',loose:a,part:a.part,face:q.triangle,label:a.label,
    text:a.label+(repair?' · 再生':' · 拖动'),pliers}
  }
  if(!manual&&!pliers||q.cap||q.p<0||q.depthZ==null)return null
  const {tissue,eyes,precision}=avatar.patient
  if(contactHair(q))return fine?precision.find(q,touch):null
  const lip=nearest(q,touch)
  if(fine&&q.p===0&&!lip){
   const edge=precision.facial(q,touch)
   if(edge)return edge
  }
  if(q.p===0&&pliers&&!(fine&&lip)){
   const part=eyes?.pick(q)
   if(part)return {kind:'part',part,pliers,label:part.label,text:part.label+' · 按住夹紧'}
  }
  if(!lip)return fine?precision.find(q,touch):null
  if(lip.old>.095&&q.region===3&&lip.d<lip.radius*.83){
   const h=tissue.through(q,avatar.controls.camera)
   if(h&&!h.rigid){
    const label=organLibrary[h.part.index][1]
    return {kind:'part',part:h.part,pliers,label,text:label+(pliers?' · 按住夹紧':' · 拖出'),point:h.point,face:h.face}
   }
   if(h?.rigid)lip.rib=true
  }
  lip.pliers=pliers
  lip.text=(lip.rib?'骨架 · ':'')+(pliers?'夹住切口边缘':lip.old?'调整开口':'横向拉开切口')
  return lip
 }
 function start(x,y,q,e={},manual=false){
  if(!manual&&s.selected!==1&&s.selected!==12&&!q?.loose)return false
  const touch=e.pointerType==='touch'
  const op=find(q,manual,touch)
  if(!op)return false
  if(avatar.patient.face.lidPreview)avatar.workshop?.releaseLid()
  const cam=avatar.controls.camera,start=performance.now()
  const origin=op.point||q.world
  const depth=Math.max(.1,-origin.clone().applyMatrix4(cam.matrixWorldInverse).z)
  const scale=Math.max(.061,2*depth*Math.tan(cam.fov*Math.PI/360)/627)
  const minimum=(touch?35:22)*627/Math.max(220,renderArea.clientWidth)
  current={op,origin:q,x,y,fromX:x,fromY:y,lockX:x,lockY:y,start,last:start,touch,depth,scale,
   threshold:0,progress:0,phase:'press',q:op.point?{...q,world:origin,anchor:null}:q,
   i:s.selected,manual:!op.pliers,duration:op.fine?(touch?74:52):op.pliers?touch?247:219:0,down:true,
   closure:op.pliers?0:1,offset:new V(),raise:0,roll:0,max:0,moved:false}
  if(op.fine){
   current.pull=new V()
   current.lastDX=current.lastDY=0
   current.axis=new V(0,0,1).applyQuaternion(cam.quaternion)
   // The same press can drive one surface constraint and its carrier.
   // Pins on loose textiles and shoes already have their own solver.
   current.coupled=s.tweezerDrag===true&&op.zone!=='hair'&&!!q.n&&!!q.c&&!q.patch&&
    (op.kind==='precision'||op.kind==='lip')
   current.pointer=e.pointerId
  }
  if(op.kind==='knit')avatar.patient.footwear.loose.beginPinch(current)
  else if(op.kind==='attire')avatar.patient.footwear.begin(current)
  else if(op.kind==='precision'){
   current.range=avatar.patient.precision.begin(op,q).range
  }else if(op.kind==='lip'){
   current.threshold=Math.max(minimum,op.span*1.14/scale)
   current.progress=op.old
  }else if(op.kind==='part'){
   if(op.pliers&&op.part.eye){
    const surface=op.loose?.mesh||op.part.mesh
    current.eyeNormal=surface.worldToLocal(origin.clone()).normalize().toArray()
   }
   const a=avatar.loose.begin(op,origin)
   const near=op.part.eye?14:op.part.brain?34:clamp(a.radius*2.6+13,18,38)
   current.threshold=Math.max(minimum,near/scale)
  }
  reticle.style.display='none'
  if(op.fine)indicator(op.label||'切口边缘',0)
  else if(op.pliers)indicator('夹紧　0%',0)
  else if(op.kind==='lip')indicator(op.rib?'骨架固定 · 拖动调整开口':'横向拖动切口边缘',op.old)
  else indicator(op.text,0)
  return true
 }
 function move(t,x=current.x,y=current.y){
  const c=current,{op}=c,cam=avatar.controls.camera
  c.x=x;c.y=y
  const u=c.duration?clamp((t-c.start)/c.duration,0,1):1
  if(c.closure<1){
   c.closure=u*u*(3-2*u)
   if(u<1){
    // Preserve the initial material point on a short, quick tweezer
    // stroke. Heavy pliers still wait for the full squeeze.
    if(!op.fine){c.lockX=x;c.lockY=y}
    if(!op.fine||Math.hypot(x-c.lockX,y-c.lockY)<2.1){
     indicator(op.fine?op.label||'夹住切口':'夹紧　'+Math.floor(u*100)+'%',u)
     return
    }
    c.closure=1
   }
   sfx(op.fine?12:-3)
  }
  const dx=x-c.lockX,dy=y-c.lockY
  let d=Math.hypot(dx,dy)
  // Integrate the new screen displacement in the current camera basis.
  // Reprojecting the full stroke on every move would also rotate the
  // portion that the player had already pulled before orbiting.
  if(c.pull){
   const scale=c.pixelScale||c.scale
   c.pull.add(new V((dx-c.lastDX)*scale,(c.lastDY-dy)*scale,0).applyQuaternion(cam.quaternion))
   if(c.coupled)c.pull.clampLength(0,wardHalf*2)
   else if(c.range)c.pull.clampLength(0,c.range)
   c.lastDX=dx;c.lastDY=dy
   d=c.pull.length()/c.scale
  }
  c.max=Math.max(c.max,d)
  if(op.kind==='restore')return
  if(d<(op.fine?.76:1.67)&&!c.moved&&!c.raise&&!c.roll){
   if(op.kind==='attire'||op.kind==='knit'){indicator(op.text,0);return}
   if(op.kind==='precision'){indicator(op.label+' · 轻拉',0);return}
   if(op.pliers)indicator(op.kind==='lip'?'已夹住切口 · 横向拉开':'已夹住'+op.label+' · 向外拖动',op.old||0)
   return
  }
  if(c.prevX===x&&c.prevY===y&&c.prevZ===c.raise&&c.prevTurn===c.roll)return
  c.prevX=x;c.prevY=y;c.prevZ=c.raise;c.prevTurn=c.roll;c.moved=true
  const ux=dx/(d||1),uy=dy/(d||1)
  const motion=c.pull?c.pull.clone():new V(dx*c.scale,-dy*c.scale,0).applyQuaternion(cam.quaternion)
  c.angle=Math.atan2(-dy,dx)
  if(c.coupled){
   const reach=op.kind==='lip'?clamp(op.span,4,16):clamp(c.range*.61,4,14)
   // Share the drag continuously. Tiny strokes stay at the grip. At
   // full extension, further travel goes to the real ragdoll target.
   const delta=motion.clone()
   delta.z+=c.raise
   const travel=delta.length()
   const share=travel>0?1-reach*Math.tanh(travel/reach)/travel:0
   if(c.bodyGrip||travel*share>.38)avatar.controls.linkGrip(c,delta.multiplyScalar(share))
   if(op.kind==='precision'){
    const l=motion.length()
    if(l>c.range)motion.multiplyScalar(c.range/l)
   }
  }
  if(op.kind==='knit'){
   c.progress=avatar.patient.footwear.loose.movePinch(c,motion,cam)
   if(c.progress<0){finish(false);return}
   const aim=c.offset
   avatar.controls.frameLift(c,x,y,aim.x,-aim.y,aim.z,12)
   indicator(op.label+' · 牵拉织点',c.progress)
  }else if(op.kind==='attire'){
   motion.z+=c.raise
   const [amount,label]=avatar.patient.footwear.move(c,motion)
   c.progress=amount;indicator(label,amount)
  }else if(op.kind==='precision'){
   motion.z+=c.raise
   const amount=c.progress=avatar.patient.precision.move(motion,c.roll)
   indicator(op.label+'　'+Math.round(100*amount)+'%',amount)
  }else if(op.kind==='lip'){
   const frame=avatar.patient.surfaceIndex.gripFrame(c.origin,cam,ux,uy,c.pull)
   const along=new V().fromArray(frame.along)
   const projection=along.dot(op.tangent)
   const reach=Math.sqrt(Math.max(0,1-projection*projection))
   const direction=op.old>.01&&op.d>.35&&op.offset.dot(along)<0?-1:1
   const gain=Math.max(0,d-1.3)*(.19+.81*reach)/c.threshold
   const amount=c.progress=clamp(op.old+gain*direction,0,1)
   c.offset.copy(motion).multiplyScalar(Math.min(1,op.span/(motion.length()||1)))
   let peel=op.mark.peel
   if(amount>op.old&&reach>.16){
    along.addScaledVector(op.tangent,-projection).normalize()
    const next=[along.x,along.y,along.z,op.loc/op.length]
    const mix=footSoft(0,.38,amount-op.old)
    peel=peel?next.map((x,k)=>lerp(peel[k],x,mix)):next
   }
   avatar.patient.tissue.openings.deform(op.mark,amount,peel)
   indicator('切口开度　'+Math.round(amount*100)+'%',amount)
  }else{
   const f=c.progress=clamp((Math.hypot(d,Math.max(0,c.raise)/c.scale)-1.28)/c.threshold,0,1)
   const side=dx<0?-1:1
   const a=avatar.loose.held.a
   const depth=op.part.eye?25:clamp(42+a.extent.z*1.59,41,73)
   // Picking an item up off the floor also clears the bed rail. This
   // keeps the same one-finger gesture usable on a touch screen.
   const floorRise=op.loose?Math.max(0,-avatar.loose.held.origin.z-25):0
   const height=op.loose?Math.min(59,2*a.radius+29)+floorRise:depth
   const rise=height*footSoft(0,op.loose?.46:1,f)+c.raise
   const v=c.axis||new V(0,0,1).applyQuaternion(cam.quaternion)
   // Lift normal to the table, compensating for foreshortening so
   // the grabbed material point tracks the cursor in oblique views.
   const lift=clamp((rise-motion.z)/Math.max(.42,Math.abs(v.z)),0,wardRise)
   if(!op.loose&&f<1)motion.multiplyScalar(.38+.62*f)
   if(op.loose){
    // Free objects follow the full camera plane, plus a signed manual
    // lift and a small overhead clearance. No fixed carry height.
    const auto=footSoft(.36,.95,Math.abs(v.z))*Math.min(height,(9+floorRise)*footSoft(0,.59,f))
    const p=avatar.loose.held.origin
    const rim=rimAssist(p.x,p.y,p.x+motion.x,p.y-motion.y,p.z+motion.z-Math.max(a.radius,-a.bottom||0),d*c.scale,Math.abs(v.z))
    const base=p.z+motion.z
    const delta=clamp(c.raise+Math.max(auto,rim),wardFloorZ+a.radius-base,wardCeilingZ-base)
    c.raise=clamp(delta-Math.max(auto,rim),Math.min(0,c.raise),Math.max(0,c.raise))
    if(Math.abs(v.z)>.51)motion.addScaledVector(v,delta/v.z)
    else motion.z+=delta
   }else if(v.z>.38)motion.addScaledVector(v,lift)
   else motion.z+=rise
   op.roll=c.roll
   c.offset.copy(motion)
   avatar.loose.move(op,motion,0,f,side,c.offset)
   const origin=c.q.world
   if(origin)avatar.controls.frameLift(c,x,y,origin.x+motion.x,origin.y+motion.y,origin.z+motion.z,a.radius)
   indicator(op.loose?op.label+' · 高度 '+Math.round(a.p.z):f<1?op.label+'　'+Math.round(f*100)+'%':op.label+' · 松手移出',op.loose?1:f)
  }
 }
 function finish(keep){
  const c=current
  if(!c)return
  current=null
  const op=c.op,success=keep&&c.closure===1
  if(c.bodyGrip)avatar.controls.unlinkGrip(c,success)
  if(op.kind==='knit'){avatar.patient.footwear.loose.endPinch(c,success);return}
  if(op.kind==='attire'){avatar.patient.footwear.finish(c,keep);return}
  if(op.kind==='precision'){
   const record=success&&c.moved&&op.zone==='lid'&&c.i===12&&avatar.patient.precision.captureLid()
   avatar.patient.precision.release(!record&&success&&c.moved)
   if(record)avatar.workshop?.offerLid(record)
   if(keep&&!c.moved)say('夹住'+op.label+'再轻拉。'+pinchInstruction())
   return
  }
  if(op.kind==='lip'){
   avatar.patient.tissue.openings.end(success&&c.moved)
   if(!keep)return
   if(!success||!c.moved){say(op.pliers?'等钳口夹紧后横向拖动。':'抓住刀痕边缘，向两侧拉开或向内收拢。');return}
   const amount=op.mark.spread||0
   if(amount!==op.old){
    log('调整切口 · '+regions[op.mark.p],Math.round(amount*100)+'%');save()
   }
   if(!amount)say('切口已收窄。')
   else if(wallStroke(op.mark))say('调整开度可以查看胸壁分层。内部结构露出后才可选中。')
   else if(visceralStroke(op.mark))say('拖动开口中的器官移出。抓住切口边缘可以继续调整。')
   else say('开口已保留。深层胸腹切口可露出器官。')
   return
  }
  if(op.kind==='restore'){
   if(!keep||c.max>9)return
   const kept=avatar.remnants.capture(null,op.part.key)
   if(avatar.loose.restore(op.part.key)){
    if(op.part.eye)avatar.patient.eyes.repair(op.part)
    if(op.part.vault)s.marks=s.marks.filter(m=>!m.crown&&!m.cranial)
    markRevision++;avatar.patient.organs.sync()
    say(kept?op.label+'已再生，原件留在场内。':op.label+'已接回。');log('再生针 · '+op.label,kept?'原件保留':'接回');hud();save();sfx(11)
   }
   return
  }
  const removed=success&&(c.moved||avatar.loose.held?.turned)&&(!!op.loose||c.progress>=1)
  avatar.loose.release(removed)
  if(!keep)return
  if(!removed){
   if(!op.loose)say(success?'拉伸不足，已回到原位。':'等钳口夹紧后，再向外拖动。')
   return
  }
  if(op.part.eye&&op.pliers&&s.loose[op.part.key]){
   const part=s.loose[op.part.key]
   part.eyeGrip=c.i;part.eyeNormal=c.eyeNormal
   if(op.loose)markRevision++
  }
  if(op.loose){save();return}
  // Only the initial removal can affect the owner. Moving an item on
  // the bed, or working on an already detached torso, never charges it.
  const attached=applyOrganLoss(op.part)
  if(attached){
   hitAt=performance.now();heal=false;flashPoint=[c.origin.x,c.origin.y]
   braceJaw(op.part.eye?.69:.89,c.origin.x>=314?1:-1)
   if(s.motion&&!s.coma)hitImpulse(c.origin.p,c.origin.x,c.origin.y,1,c.origin.c,op.part.eye?.64:.42)
  }
  markRevision++;avatar.patient.organs.sync()
  log('移出 · '+op.label,'已离体')
  const level=attached?fatalRequirement(op.part):0
  if(level&&!s.coma)say(op.label+'已移出，'+level+' 级耐受生效。'+(op.part.cortex?'目光失焦。':'')+'再生针可接回。')
  else if(op.part.cortex)say(op.label+'已移出，目光失焦。可用再生针接回。')
  else say(op.label+'已移出。可以继续拖动，或用再生针接回。')
  hud();save();sfx(op.fine?12:1,null,{cut:'soft',hurt:attached?.75:0})
 }
 function adjust(dx,dy,height,roll){
  const c=current
  if(!c)return false
  if(c.op.kind==='lip'&&c.op.fine&&(dx||dy)){
   move(performance.now(),c.x+dx,c.y+dy);return true
  }
  if(!['precision','part','attire','knit'].includes(c.op.kind))return false
  const fine=c.op.kind==='precision'||c.op.kind==='attire'
  const limit=c.coupled?wardCeilingZ:(c.range||44)
  c.raise=fine?clamp(c.raise+height*clamp(c.pixelScale||c.scale,.205,.85),-limit,limit):changeElevation(c.raise,height)
  const maxRoll=c.op.e?2:4*Math.PI
  c.roll=clamp(c.roll+roll,-maxRoll,maxRoll)
  move(performance.now(),c.x+dx,c.y+dy)
  return true
 }
 function rebase(x,y){
  const c=current
  if(!c)return
  c.liftView=null
  c.lockX+=x-c.x;c.lockY+=y-c.y
  c.x=x;c.y=y;c.prevX=x;c.prevY=y
 }
 function wheel(d,turn=false){
  return adjust(0,0,turn?0:-d*.16,turn?-d*.0035:0)
 }
 // Tension belongs to the exposed surface. Holding a free object,
 // a removed fragment or an already open cut at rest has no effect.
 function tension(){
  if(!current||!s.motion)return 0
  const {op,origin,progress,closure}=current
  if(op.kind==='knit'||op.loose||isolatedSite(origin.p,origin.y,origin.c,origin.cap))return 0
  if(op.kind==='part')return (op.pliers?.095*closure:0)+progress*(op.part.eye?.68:.53)
  return op.kind==='lip'?Math.max(0,progress-op.old)*(.15+.35*op.level):0
 }
 return {nearest,find,start,move,finish,wheel,adjust,rebase,tension,get current(){return current}}
}
