// Guided silicone tool. Store controls in the workbench and retain
// physical anchors only for the current interaction.
const siliconeSites={vagina:'阴道',mouth:'口腔',hand2:'左手',hand1:'右手',foot6:'左足',foot5:'右足'}
function makeSilicone(T,model,patient,points){
 const V=T.Vector3,axis=new V(),normal=new V(),cross=new V(),centre=new V()
 const up=new V(),along=new V(),target=new V(),basis=new T.Matrix4()
 let mould=null,contact=null,hand=null,error=''
 const unavailable='此部位当前无法接触。'
 function wake(){
  // Re-pose the affected area once. A parked grip must still allow
  // normal sleep, especially on a phone.
  restIsland.quiet=restIsland.slow=0
  restIsland.asleep=restIsland.still=false
  restIsland.epoch++
 }
 function tissue(k,r=0,depth=0){
  if(bodyTissue.inlet===k&&bodyTissue.shaft===r&&bodyTissue.canalDepth===depth)return
  bodyTissue.setInlet(k,r,depth)
  restIsland.epoch++
 }
 function hold(edge){
  if(hand===edge)return
  if(hand)delete hand.toolGrip
  hand=edge
  if(edge)edge.toolGrip={curl:.56,stop:fingerStop}
  wake()
 }
 function fingerStop(X,Y,Z,seg,r,bend,curl,sample){
  if(!contact||bend<=-.1)return bend
  const {amount,length,radius}=contact
  function clearance(angle){
   sample(curl+angle)
   let nearest=Infinity
   // Test both the pad and its phalanx. An endpoint alone can pass
   // to the far side of the shaft while the bone crosses its centre.
   for(let f=.45;f<=1.01;f+=.55){
    const x=lerp(X,seg.x,f)-centre.x,y=lerp(Y,seg.y,f)-centre.y,z=lerp(Z,seg.z,f)-centre.z
    const d=clamp(x*axis.x+y*axis.y+z*axis.z,radius-amount,length-amount-radius)
    const w=d>length-amount-1.5*radius?1.42:1
    nearest=Math.min(nearest,Math.hypot(x-d*axis.x,y-d*axis.y,z-d*axis.z)-w*radius-.94*r)
   }
   return nearest
  }
  const gap=clearance(bend)
  if(gap>=0)return bend
  const open=Math.max(-.1,bend-.48)
  const free=clearance(open)
  if(free<=gap)return bend
  let lo=open,hi=bend
  if(free>0)for(let i=0;i<6;i++){
   const mid=.5*(lo+hi)
   if(clearance(mid)<0)hi=mid;else lo=mid
  }
  seg.v=Math.min(0,seg.v)
  return lo
 }
 function remove(reason=''){
  if(contact){
   if(contact.key==='vagina')tissue(0)
   if(contact.key==='mouth')wake()
   if(hand)hold(null)
   if(mould)mould.mesh.visible=false
  }
  contact=null;error=reason
 }
 function locate(q){
  if(!q||q.item||q.loose||q.cap)return ''
  if(q.silicone)return contact?.key||''
  const {x,y,region:id}=q
  if((id===1||id===2)&&y>=joints[id][2]-1)return 'hand'+id
  if((id===5||id===6)&&y>=joints[id][2]-1)return 'foot'+id
  if([3,5,6].includes(id)&&Math.abs(x-314)<12&&y>=264&&y<295&&q.depthZ> -7)return 'vagina'
  if((id===0||q.p===0)&&points.passage(q)?.key==='mouth')return 'mouth'
  return ''
 }
 function blocked(key,id){
  if(key==='vagina'){
   if(dressFit(s.outfit).visibleBottom!=='none'||s.tights)return '请先在「服装」中脱下下装、内裤和连裤袜。'
   const d=bodyShift(278)
   if(!d||d.gone||bodyShift(252)!==d||outsideBody('uterus'))return unavailable
  }else if(id){
   const c=rig[id]?.main
   if(!c||c.free||c.gone||c.nodes.at(-1)?.by!==joints[id][3])return unavailable
   const piece=s.footwear?.[id-5]
   if(id>=5&&piece?.shoe&&piece.shoe!=='none')return '请先在「服装」中脱下这只脚的鞋。'
  }
  return ''
 }
 function attach(key,cfg){
  if(!Object.hasOwn(siliconeSites,key))return false
  const id=Number(key.slice(-1))||0,reason=blocked(key,id)
  if(reason){remove(reason);return false}
  if(contact?.key===key)return true
  remove()
  let anchor
  if(key!=='mouth'){
   // Acquire the pad in the bind atlas once. Keep using the material
   // triangle as the palm, metatarsals or pelvis turn in world space.
   if(!id)target.set(314,280,3.24)
   else{
    const w=rig[id].main.edges.at(-1).a
    if(id<3)target.set(w.bx+side(id),w.by+22,-5)
    else target.set(w.bx,w.by+54,13)
   }
   const q=points.closest(target,9,region=>region===(id||3),true)
   anchor=q&&points.contact(q)
   if(!anchor){remove(unavailable);return false}
  }
  if(!mould){
   mould=makeSiliconeMesh(T)
   mould.mesh.userData.silicone=true
   mould.mesh.userData.pick=()=>({silicone:true})
   mould.mesh.name='假阳具'
   mould.mesh.visible=false
   model.add(mould.mesh)
  }
  contact={key,id,anchor,cfg,amount:0,limit:0,travel:0,waiting:0}
  if(key==='mouth')wake()
  pose()
  return !!contact
 }
 function prepare(){
  if(contact?.key==='mouth'){
   // Use the same opening request as a seated probe. The live interior
   // supplies its frame, clearance and the first solid along this path.
   const size=.88+.12*contact.cfg.degree/100
   patient.face.inlet=Math.max(patient.face.inlet||0,size)
  }
 }
 function oral(c,radius){
  const I=patient.interior,p=I?.find('mouth')
  if(!p){
   mould.mesh.visible=false
   c.travel=c.amount=c.limit=0
   return false
  }
  c.waiting=0
  centre.copy(p.o)
  const cap=I.guide(p,centre,radius,axis)
  normal.copy(p.y)
  // Allow a small radial compression. Never ignore the actual stop
  // when the opening narrows or the moving interior obstructs it.
  c.radius=Math.max(radius*.86,Math.min(radius,cap-.075))
  c.limit=Math.min(12,p.limit)
  c.travel=I.travel(p,centre,axis,c.radius,c.limit*c.cfg.depth/100)
  c.amount=c.travel
  return true
 }
 function pelvic(c,radius){
  const d=bodyShift(278),[left,right]=bodyTissue.pelvic
  centre.copy(c.anchor.pos)
  // The inner end follows the muscular canal in organ-model.js. Stop
  // short of the cervix. The external portion can bend at the rim.
  const shift=.16*(left.offset.x+right.offset.x)+.24*(left.pinch-right.pinch)
  bodyPoint(target,d,314+shift,255.5,.66+.2*(left.offset.z+right.offset.z))
  axis.subVectors(centre,target)
  const span=axis.length()
  c.limit=clamp(span,0,Math.min(28,c.length-5.4*radius))
  axis.normalize()
  bodyVector(normal,d,0,0,1,false,278)
  const pinch=.5*(left.pinch+right.pinch)
  c.radius=Math.min(radius,2.88-.23*pinch)
  c.travel=c.amount=c.limit*c.cfg.depth/100
  tissue(c.radius/3*footSoft(0,3.1,c.travel),c.radius/3,c.travel/Math.max(.01,span))
 }

 function pad(c,length,radius){
  const id=c.id,isHand=id<3,edge=rig[id].main.edges.at(-1)
  const {a,b}=edge
  normal.copy(c.anchor.normal)
  along.set(b.x-a.x,b.y-a.y,nodeHeight(id,b)-nodeHeight(id,a)).normalize()
  if(!isHand){
   // The virtual ankle axis runs obliquely through the sole. Use
   // the axis of the metatarsal row even at full ankle extension.
   const support=edge.foot?.ball
   if(support?.length>1){
    const l=support[0],r=support.at(-1)
    if(l.a&&r.a)along.subVectors(r.a,l.a).cross(normal).normalize()
   }
  }
  axis.crossVectors(along,normal).normalize()
  if(axis.lengthSq()<.9)axis.set(1,0,0).projectOnPlane(normal).normalize()
  // Pick the end once. Reversing it at every zero crossing of the
  // vertical component would flip the grip when the wrist turns.
  c.sign??=axis.z<0?-1:1
  axis.multiplyScalar(c.sign)
  c.radius=radius
  // The thumb web and finger pads have a shorter useful stroke than
  // the ball of the foot. Keep the flare clear of the wrist.
  const start=(isHand?1.6:2.6)*radius
  c.limit=isHand?Math.min(16-start,length-10*radius):length-5.6*radius
  c.travel=c.limit*c.cfg.stroke/100
  c.amount=start+c.travel
  const sock=s.footwear?.[id-5]?.sock
  const cloth=isHand?0:sock&&sock!=='none'?.54:s.tights?.21:0
  centre.copy(c.anchor.pos).addScaledVector(normal,.9*radius+cloth)
  // Roll the tangent away from the mattress before the tip can slip
  // below it. The contact remains on the original material point.
  const level=belowBed(centre.x,centre.y,centre.z)?wardFloorZ:Math.max(mattressZ,footBed(centre.x,centre.y))
  const gap=c.gap=centre.z-level
  // Keep the same tangent through the whole stroke. Reserve space
  // for the rounded flared base when it is the lower end.
  const room=Math.max(0,gap-(axis.z<0?2:1.16)*3.08)
  const reach=isHand&&axis.z>0?16:38
  if(Math.abs(axis.z)*reach>room){
   up.set(0,0,1).projectOnPlane(normal).normalize()
   along.crossVectors(normal,up).normalize()
   if(along.dot(axis)<0)along.negate()
   const k=Math.sign(axis.z)*clamp(room/Math.max(.001,reach*up.z),0,1)
   axis.copy(up).multiplyScalar(k).addScaledVector(along,Math.sqrt(1-k*k)).normalize()
  }
  if(isHand)hold(edge)
 }
 // A tangent through the middle of a cupped palm can pass through a
 // knuckle or the heel of the hand. Find the outer support of the
 // posed pad along the contact normal, including the flared stop.
 function palmSupport(c,bx,by){
  const {handStart,handCount}=scanRefinement
  const start=handStart+(c.id-1)*handCount/2
  const P=patient.mesh.geometry.attributes.position.array
  const B=patient.mesh.geometry.attributes.bindPoint.array
  const length=c.length,r=c.radius
  let support=0
  for(let j=3*start,end=j+1.5*handCount;j<end;j+=3){
   if(B[j+1]>297)continue // leave the distal joints free to curl around the shaft
   const dx=P[j]-centre.x,dy=P[j+1]-centre.y,dz=P[j+2]-centre.z
   const t=axis.x*dx+axis.y*dy+axis.z*dz,h=c.amount+t
   if(h<0||h>length)continue
   const bend=.5*t*t/length
   const y=cross.x*dx+cross.y*dy+cross.z*dz-by*bend
   const stop=footSoft(1.19,.28,(length-h)/r)
   const width=r*(.9+.93*stop)*Math.sqrt(footSoft(0,1,h/r))
   if(Math.abs(y)>=width)continue
   const x=normal.x*dx+normal.y*dy+normal.z*dz-bx*bend
   const depth=x+Math.sqrt(width*width-y*y)
   if(depth>support)support=depth
  }
  centre.addScaledVector(normal,clamp(support-.21,0,2.9*r))
 }
 function onSupport(mesh,c){
  // Check the actual bent surface, including the wider base. A small
  // clearance error is taken up by the pad. Release a trapped tool
  // instead of displacing the whole hand or passing through a bed.
  const p=mesh.position,vertices=mesh.geometry.attributes.position.array
  if(c.gap>c.length+3*c.radius)return true
  let lift=0
  for(let i=0;i<vertices.length;i+=3){
   const a=vertices[i],b=vertices[i+1],d=vertices[i+2]
   const z=p.z+normal.z*a+cross.z*b+axis.z*d
   if(z>=mattressZ)continue
   const x=p.x+normal.x*a+cross.x*b+axis.x*d
   const y=p.y+normal.y*a+cross.y*b+axis.y*d
   const need=(belowBed(x,y,z)?wardFloorZ:mattressZ)-z
   if(need>1.6)return false
   lift=Math.max(lift,need)
  }
  p.z+=lift;centre.z+=lift
  return true
 }
 function pose(){
  const c=contact
  if(!c)return
  const {key,id,cfg,anchor}=c,why=blocked(key,id)
  if(why||anchor&&!points.read(anchor)){remove(why||unavailable);return}
  const k=cfg.degree/100,length=c.length=32+14*k,radius=2.13+.95*k
  if(id)pad(c,length,radius)
  else if(key==='vagina')pelvic(c,radius)
  else if(!oral(c,radius))return
  normal.projectOnPlane(axis).normalize()
  cross.crossVectors(axis,normal).normalize()
  if(!Number.isFinite(centre.lengthSq()+c.amount+axis.lengthSq())||cross.lengthSq()<.9){remove(unavailable);return}
  const {mesh}=mould
  mesh.quaternion.setFromRotationMatrix(basis.makeBasis(normal,cross,axis))
  // Gravity acts only on the unsupported span. The pad acts as a
  // transverse support, while an interior guide keeps the tip coaxial.
  const palm=id===1||id===2
  const flex=palm?.13+.34*(1-k)**2:.1+.65*(1-k)**2
  let x=-normal.z*flex,y=-cross.z*flex
  if(id){
   x=Math.max(.09,x+(palm?.28:.16))
   // Circular deflection is bounded by curvature * arcLength² / 2.
   // Cancel only the downward component if it exceeds the support.
   const drop=-x*normal.z-y*cross.z
   const free=Math.max(0,Math.min(c.gap-c.amount*axis.z-1.11*radius,
    c.gap+(length-c.amount)*axis.z-1.93*radius))
   const limit=2*length*free/Math.max(c.amount,length-c.amount)**2
   if(drop>limit){
    const d=(drop-limit)/Math.max(.001,1-axis.z*axis.z)
    x+=d*normal.z;y+=d*cross.z
   }
  }
  if(key==='vagina')x=Math.max(.11,x+.47)
  if(palm)palmSupport(c,x,y)
  mesh.position.copy(centre).addScaledVector(axis,-c.amount)
  const press=id?.085:footSoft(0,3,c.amount)*.055
  mould.shape(length,c.radius,c.amount,x,y,press,!!id)
  if(id&&!onSupport(mesh,c)){
   remove('空间不足，请用「拖动」抬起'+siliconeSites[key]+'再试。')
   return
  }
  mesh.visible=true
  mesh.updateWorldMatrix(true,false)
 }
 function stroke(value){
  const c=contact
  if(!c?.limit||!Number.isFinite(value))return
  const cfg=c.cfg,name=c.id?'stroke':'depth',prev=c.travel
  const v=clamp(value)
  if(cfg[name]===v)return
  cfg[name]=v
  pose()
  // Integrate only the achieved relative travel in this input step.
  // Reposing, attachment, changes of size and stationary pressure do
  // not contribute. Keeping the unrounded value preserves fine input.
  if(!cfg.auto||!contact||!mould.mesh.visible)return
  const distance=Math.abs(c.travel-prev)
  if(distance>0&&cfg.degree<100){
   cfg.degree=clamp(cfg.degree+distance*(!c.id?.47:c.id<3?.61:.38))
   pose()
  }
 }
 function follow(){
  if(!contact)return
  pose()
  if(contact&&!mould.mesh.visible&&++contact.waiting>12)remove(unavailable)
 }
 return {attach,remove,locate,prepare,pose,stroke,follow,
  get mesh(){return mould?.mesh},get current(){return contact},get error(){return error}}
}
