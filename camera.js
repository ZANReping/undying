// Orbit is measured about the room vertical, with an independent tilt.
// Euler angles also work at the two poles, where lookAt loses its up axis.
// Keep pointer order across the -PI/PI seam. Near coincidence, the
// axis is ill-conditioned, so leave angle and scale unchanged.
function fingerPair(active){
 const [a,b]=active.values(),dx=b.x-a.x,dy=b.y-a.y
 return {x:(a.x+b.x)*.5,y:(a.y+b.y)*.5,d:Math.hypot(dx,dy),angle:Math.atan2(dy,dx)}
}
function pairTurn(a,b,min=10){
 return a.d<min||b.d<min?0:wrap(b.angle-a.angle)
}
function pairZoom(a,b,min=10){
 return a.d<min||b.d<min?1:clamp(a.d/b.d,.5,2)
}
// Preserve fine control at the start of a lift. A long wheel or pinch
// stroke can then cover the full distance from floor to upper gallery.
function changeElevation(amount,delta){
 const gain=1+1.54*footSoft(89,264,Math.abs(amount))
 return clamp(amount+delta*gain,-wardRise,wardRise)
}
// A free item can turn through the seam, a connected joint cannot.
function rollGrip(g,step){
 if(!step)return
 if(g.bodyTurn){turnBodyGrip(g,step);return}
 if(g.line?.released){
  if(g.n===spine.head&&neckJoint.mark)g.roll=g.n.turn
  g.line=null
 }
 if(g.line?.quick){
  const v=g.line.goal
  g.line.lever.applyAxisAngle(new THREE.Vector3(v.x,-v.y,v.z),-step)
  g.line.turn+=step
 }
 g.twisting=true
 const free=g.c.free||g.n===spine.head&&neckJoint.mark
 const start=g.roll??(free?g.c.roll||0:0)
 const limit=g.c===spine?.66:g.c.id<3?1.41:.76
 g.roll=free?start+step:clamp(start+step,-limit,limit)
}
// A two-point grip rotates the projected link with the line between
// the touches. Keep its initial foreshortening and the angle between
// the link and the touch chord. No axial roll is added to the skin.
function beginGripLine(g,camera){
 const V=THREE.Vector3,p=new V(),q=new V()
 let heading
 if(g.bodyTurn||holdsBody(g)){
  g.line={turn:0,weight:0,liftOnly:!g.bodyTurn}
  return
 }
 if(g.edge){
  const {a,b,id}=g.edge
  p.set(a.x,-a.y,nodeHeight(id,a))
  q.set(b.x,-b.y,nodeHeight(id,b))
 }else if(g.n===spine.head){
  // This fallback drives yaw only. Project its tangent in the yaw
  // plane: pitching the reference point toward the lens introduces
  // a spurious turn that changes with distance from screen centre.
  const f=headPose()
  p.set(f.x,-f.y,f.z);q.set(f.x+18*f.s,-f.y+18*f.c,f.z)
  heading=f.turn
 }else return
 p.applyMatrix4(camera.matrixWorldInverse);q.applyMatrix4(camera.matrixWorldInverse)
 const u=q.clone().sub(p).normalize()
 const z=clamp(u.z,-.962,.962),f=313.5/Math.tan(camera.fov*Math.PI/360)
 let x=q.x/(-q.z)-p.x/(-p.z),y=q.y/(-q.z)-p.y/(-p.z)
 if(Math.hypot(x,y)<.00001){x=u.x;y=u.y}
 const angle=Math.atan2(y,x)
 const rx=(g.pointerX-313.5)/f,ry=(313.5-g.pointerY)/f
 const span=Math.max(.26,Math.hypot(u.x+rx*z,u.y+ry*z))
 g.line={angle,z,f,span,turn:0,goal:new V(),weight:0,heading,last:heading}
}
function twistLimb(g,a,b,camera){
 if(g.line?.quick)beginGripLine(g,camera)
 const turn=pairTurn(a,b)
 g.raise=changeElevation(g.raise||0,-Math.log(pairZoom(a,b))*69)
 if(!g.line){
  rollGrip(g,turn)
  return [b.x-a.x,b.y-a.y]
 }
 const r=g.line
 // Rotate the picked point about the moving midpoint. Opening the
 // fingers still controls vertical lift, independently of orientation.
 const x=g.pointerX-a.x,y=g.pointerY-a.y,c=Math.cos(turn),s=Math.sin(turn)
 const X=b.x+c*x-s*y,Y=b.y+s*x+c*y
 r.turn=wrap(r.turn+turn)
 if(g.bodyTurn||r.liftOnly){
  if(!r.liftOnly)turnBodyGrip(g,turn)
  return [X-g.pointerX,Y-g.pointerY]
 }
 if(Math.abs(r.turn)>.012)r.weight=1
 const phi=r.angle-r.turn
 const dx=r.span*Math.cos(phi)-(X-313.5)*r.z/r.f
 const dy=r.span*Math.sin(phi)-(313.5-Y)*r.z/r.f
 r.goal.set(dx,dy,r.z).normalize().applyQuaternion(camera.quaternion)
 // The head can follow the line up to the neck stop. Integrate
 // consecutive headings, so crossing the seam never flips the neck.
 if(r.heading!=null&&Math.hypot(r.goal.x,r.goal.y)>.14){
  const heading=Math.atan2(r.goal.x,r.goal.y)
  r.heading+=wrap(heading-r.last)
  if(!neckJoint.mark)r.heading=clamp(r.heading,-.535,.535)
  r.last=heading
 }
 return [X-g.pointerX,Y-g.pointerY]
}
function createControls(T,model,ward){
 const camera=new T.PerspectiveCamera(32,1,1,5900)
 // Picking uses the square chart, screen-space effects use the expanded frustum.
 const renderCamera=typeof roomFrame!=='undefined'&&roomFrame.lens||camera
 const roomFar=3650
 const camMin=new T.Vector3(wardWalk.x0,-wardWalk.y1,wardFloorZ),camMax=new T.Vector3(wardWalk.x1,-wardWalk.y0,wardPoseZ)
 const ray=new T.Raycaster(),base=new T.Vector3(314,-308,-5)
 const defaults={turn:-.095,tilt:.34,roll:0,distance:1194}
 const state={...defaults,center:base.clone()}
 const active=new Map()
 let last=null,gesture='',mode=false,ignoreClick=false,carrying=null
 const fixtures=ward.fixtures
 const turns=simulation.turnover=makeTurnover(T,camera,ward,()=>carrying)
 const postures=simulation.postures=createPostures(T,state,place,camera)
 function markLine(pair){
  const mark=el('gripLine')
  if(!pair){mark.hidden=true;return}
  mark.hidden=false
  const bar=mark.firstElementChild
  bar.style.left=(pair.x/6.27)+'%'
  bar.style.top=(pair.y/6.27)+'%'
  bar.style.width=(pair.d/6.27)+'%'
  bar.style.transform='translate(-50%,-50%) rotate('+pair.angle+'rad)'
 }
 function place(){
  // At 3,380 units a one-unit near plane quantizes a 24-bit depth
  // buffer into ~0.68-unit steps, larger than some fabric layers.
  // Tighten it in overview only, keeping true macro focus at the bed.
  const near=clamp((state.distance-490)*.074,1,96)
  if(camera.near!==near){camera.near=near;camera.updateProjectionMatrix()}
  camera.rotation.set(state.tilt,0,state.turn,'ZXY')
  camera.rotateZ(state.roll)
  camera.position.set(0,0,state.distance).applyQuaternion(camera.quaternion).add(state.center)
  camera.updateMatrixWorld()
 }
 // A phone held sideways has room for the long axis across the screen.
 // Reframe an untouched home view on rotation, never a player's orbit,
 // a held object, a pose camera or a deliberately chosen overview.
 let home=null
 function reset(overhead=false){
  Object.assign(state,defaults);state.center.copy(base)
  if(overhead){state.turn=state.tilt=0;state.distance=1120}
  else if(typeof roomFrame!=='undefined'&&roomFrame.height<=560&&roomFrame.width>roomFrame.height*1.32){
   state.turn=-Math.PI/2+.048
   state.tilt=.26
   state.distance=clamp(1180*roomFrame.span/(roomFrame.width*.943),419,1100)
  }
  home=overhead?null:{turn:state.turn,tilt:state.tilt,distance:state.distance}
  place()
 }
 function resize(){
  if(!active.size&&!carrying&&postures.active)postures.resize()
  else if(!active.size&&!carrying&&ward.machine?.current)ward.machine.resize({state,camera,place})
  if(home&&!active.size&&!carrying&&!grab&&state.center.equals(base)&&!state.roll&&
     state.turn===home.turn&&state.tilt===home.tilt&&state.distance===home.distance)reset()
 }
 function panorama(){
  toggle(false)
  state.center.set(314,-313,-119)
  Object.assign(state,{turn:0,tilt:.055,roll:0,distance:3380})
  place()
  say('场地全景 · 双指平移或滚轮靠近空地。点「回正」返回病床。')
 }
 function cast(x,y){
  ray.setFromCamera({x:x/313.5-1,y:1-y/313.5},camera)
  return ray.ray
 }
 const hitList=[],barriers=[],bodyHits=[],roomHits=[]
 // Keep world-space bounds for rigid furniture. A stroke over the bed
 // shouldn't invert and ray-test every cap, rail, tile and instrument.
 const occluders=new WeakMap()
 function inRay(o){
  const g=o.geometry,a=g.attributes.position
  if(o.userData.deforms||!a||a.usage!==T.StaticDrawUsage||g.morphAttributes.position)return true
  let box=occluders.get(o)
  if(!box){
   box={bounds:new T.Box3(),matrix:new T.Matrix4(),local:new T.Box3()}
   occluders.set(o,box)
  }
  const shape=box.attribute!==a||box.version!==a.version
  if(shape){
   box.local.setFromBufferAttribute(a)
   box.attribute=a;box.version=a.version
  }
  if(shape||!box.matrix.equals(o.matrixWorld)){
   box.matrix.copy(o.matrixWorld)
   box.bounds.copy(box.local).applyMatrix4(box.matrix).expandByScalar(.0001)
  }
  return ray.ray.intersectsBox(box.bounds)
 }
 // Only refit a ray at the edge of a sock. Probe just inside the
 // projected stitch normal, never a guessed bind-space foot position.
 // Re-run the ordinary room and shoe occlusion tests at that pixel.
 const hemNormal=new T.Vector3(),hemVertex=new T.Vector3()
 function insideHem(q,x,y,equipment){
  const {ids,weights}=q.needle
  const normal=q.owner.geometry.attributes.normal
  hemNormal.set(0,0,0)
  for(let j=0;j<3;j++)hemNormal.addScaledVector(hemVertex.fromBufferAttribute(normal,ids[j]),weights.getComponent(j))
  hemNormal.transformDirection(q.owner.matrixWorld)
  if(Math.abs(hemNormal.dot(ray.ray.direction))>.84)return
  const margin=q.attire.key==='slouch'?3.6:2.25
  const p=hemVertex.copy(q.world).addScaledVector(hemNormal,-margin).project(camera)
  const inner=hit((1+p.x)*313.5,(1-p.y)*313.5,equipment,'inset')
  cast(x,y)
  if(inner?.anchor&&!inner.cap&&inner.region===q.region&&inner.c===q.c&&inner.world.distanceToSquared(q.world)<144)return inner
 }
 function hit(x,y,equipment=false,intent='tool'){
  // The zipper has a touch-sized acquisition radius. Verify visibility
  // with a real second ray to the tab itself, never pick through a hand,
  // overlapping sleeve or a piece of furniture.
  if(equipment&&intent==='tool'&&s.selected===12&&!dragMode&&!mode&&typeof avatar!=='undefined'&&avatar?.coats?.zipAt){
   const size=clamp(16*627/(target.clientWidth||627),13,31)
   const pick=avatar.coats.zipAt(x,y,camera,size)
   if(pick){
    const seen=hit(pick.x,pick.y,true,'zipAim')
    if(seen?.item===pick.item&&seen.slider){cast(x,y);return pick}
   }
  }
  cast(x,y)
  const list=hitList
  list.length=barriers.length=bodyHits.length=roomHits.length=0
  model.traverseVisible(o=>{if(o.isMesh&&!o.userData.binding&&!(o.userData.sock&&dragMode)
   &&!(o.userData.silicone&&(dragMode||intent!=='tool'||s.selected!==25))
   &&!(o.userData.coat&&s.grabThroughCoat===true&&intent!=='zipAim')
   &&(!(o.userData.millinery||o.userData.coat||o.userData.jewel)||equipment&&(dragMode||intent==='manual'||intent==='zipAim'||s.selected===12&&s.tweezerDrag))
   &&!(o.userData.lacquer&&(s.selected!==1||dragMode||intent==='manual')))list.push(o)})
  let h=ray.intersectObjects(list,false,bodyHits)[0]
  if(h?.object.userData.sectionMask){
   const barrier=bodyHits.find(b=>!b.object.userData.sectionMask)
   const mask=barrier?.object.userData.windowAt?.(barrier.face)
   h=mask?bodyHits.find(b=>!b.object.userData.sectionMask||b.object.userData.sectionMask===mask):barrier
  }
  let picked=null,edge=false
  if(!dragMode&&intent!=='manual'&&(s.selected===7||s.selected===19)&&h?.object.userData.sock&&h.object.userData.pick){
   // The posed skin was already raycast with the rest of the model.
   // Accept only the next surface, on the same leg and the same piece.
   // In particular, don't step through a shoe or across a folded limb.
   picked=h.object.userData.pick(h)
   const below=bodyHits[bodyHits.indexOf(h)+1]
   if(below?.object.geometry.attributes.bindPoint&&below.object.userData.pick&&below.distance-h.distance<16){
    const q=below.object.userData.pick(below)
    if(q.anchor&&!q.cap&&q.region===picked.region&&q.c===picked.c){
     h=below;picked=q
    }
   }
   edge=intent==='tool'&&picked.attire?.kind==='sock'&&(!below||below.distance-h.distance>6)
  }
  const binding=typeof avatar!=='undefined'&&avatar?.field?.hit(ray.ray,h?.distance??Infinity)
  const cleaning=s.selected===24&&!dragMode&&typeof avatar!=='undefined'&&avatar?.workshop?.eraser
  if(!binding&&!h&&!equipment&&!cleaning)return null
  // Occluded surfaces are not valid targets, even when seen from below.
  ward.room.traverseVisible(o=>{
   if(o.isMesh&&!o.userData.nonPicking&&(o.userData.looseWear||o.userData.millinery||o.userData.movableSurface||
     !o.material.transparent||o.material.depthWrite===false&&o.geometry.type==='CylinderGeometry')&&inRay(o))barriers.push(o)
  })
  const front=ray.intersectObjects(barriers,false,roomHits)[0]
  if(equipment&&dragMode&&ward.machine?.current?.darts.length){
   const knife=ward.machine.pickDart(ray.ray,Math.min(h?.distance??Infinity,front?.distance??Infinity),camera)
   if(knife)return knife
  }
  if(cleaning){
   const drop=cleaning.hit(ray.ray,Math.min(h?.distance??Infinity,front?.distance??Infinity))
   if(drop)return drop
  }
  if(binding&&(!front||front.distance>binding.world.distanceTo(ray.ray.origin)-2.4))return binding
  if(front&&(!h||front.distance<h.distance-.2)){
   if(equipment&&s.selected===12&&!dragMode&&front.object.userData.pinch){
    return {patch:front.object,triangle:front.face,world:front.point,distance:front.distance,p:-1}
   }
   if(equipment&&dragMode&&front.object.userData.apparatus){
    return {machine:front.object.userData.apparatus,world:front.point,distance:front.distance}
   }
   const item=equipment&&fixtures.owner(front.object)
   if(item?.kind==='coat'&&intent==='zipAim'){
    const z=item.cloth?.fabric.zip
    return {item,slider:!!z&&front.faceIndex>=z.first&&front.faceIndex<z.end}
   }
   return item?{item,world:front.point,distance:front.distance,station:front.object.userData.station}:null
  }
  if(!h)return null
  const pt=h.point
  if(h.object.userData.jewel){
   const item=avatar.patient.jewels.worn.get(h.object.userData.jewel)
   return item?{item,world:pt,distance:h.distance}:null
  }
  if(h.object.userData.coat&&avatar?.coats?.item){
   const item=avatar.coats.item,z=item.fabric.zip
   return {item,world:pt,distance:h.distance,slider:!!z&&h.faceIndex>=z.first&&h.faceIndex<z.end}
  }
  const headpiece=h.object.userData.millinery
  if(headpiece&&avatar?.headwear)return {item:avatar.headwear.get(headpiece),world:pt,distance:h.distance}
  let o=h.object
  while(o.parent!==model)o=o.parent
  if(o.userData.pick){
   const q={...(picked??o.userData.pick(h)),world:pt,owner:o}
   if(edge&&q.needle)return insideHem(q,x,y,equipment)||q
   if(q.region===3&&s.selected===7){
    const d=ray.ray.direction
    q.approach=bodyVector({},bodyShift(q.y),d.x,-d.y,d.z,true,q.y)
   }
   if(equipment&&s.selected===12&&!dragMode&&q.region>=5&&o.userData.cuff){
    const tolerance=clamp(6*h.distance*Math.tan(camera.fov*Math.PI/360)/627,.44,2.8)
    const seam=o.userData.cuff(q,ray.ray.origin,tolerance)
    if(seam)return seam
   }
   return q.loose?.part.eye?globeContact(q,pt):q
  }
  const p=o.worldToLocal(pt.clone())
  let q
  if(o.userData.edge){
   const e=o.userData.edge,{a,b,id}=e
   const k=clamp(p.y/e.len,0,1),by=lerp(a.by,b.by,k)
   const c=e.part||segmentAt(id,by)
   const [cx,r]=profile(id,by)
   q={c,edge:e,k,n:k<.5&&(c.free||a!==c.nodes[0])?a:b,x:cx+clamp(p.x,-.75*r,.75*r),y:by,p:id<3?(by>265?id+8:id):(by>524?id+2:id)}
  }else if(o.name==='head'){
   q={c:spine,n:spine.head,p:0,x:p.x+314,y:p.y+60}
   if(h.object.userData.cranial)Object.assign(q,{cranial:h.object.userData.cranial,triangle:h.face,cranialLocal:p.clone(),localNormal:h.face.normal.clone(),region:0,
    depthZ:p.z/.935,skinZ:p.z/.935,x:p.x/.956+314,hair:false,fabric:false,back:p.z<0})
  }else if(o.name==='chest'){
   q={c:spine,n:spine.neck,x:314+p.x,y:230+p.y,p:p.y+230<174?3:4}
  }else{
   const id=p.x<0?5:6,e=rig[id].main.edges[0]
   q={x:314+p.x,y:p.y,p:id,c:rig[id].main,edge:e,k:clamp((p.y-e.a.by)/e.len,.15,1),n:e.b}
  }
  return {...q,world:pt,owner:o}
 }
 function blockedEntry(distance){
  barriers.length=roomHits.length=0
  ward.room.traverseVisible(o=>{
   if(o.isMesh&&!o.userData.apparatus&&!o.userData.nonPicking&&!o.material.transparent&&inRay(o))barriers.push(o)
  })
  const front=ray.intersectObjects(barriers,false,roomHits)[0]
  return !!front&&front.distance<distance
 }
 function offset(x,y,depth){
  const k=2*depth*Math.tan(camera.fov*Math.PI/360)/627
  return new T.Vector3(x*k,-y*k,0).applyQuaternion(camera.quaternion)
 }
 // A drag can span a close camera's entire depth. Back away along the
 // pick ray only as it nears the lens. Keep all user-set angles and the
 // original projection for ordinary lifts. Never push the lens forward
 // again while the body may still be descending behind the pointer.
 const back=new T.Vector3(),deltaView=new T.Vector3()
 function frameLift(g,x,y,X,Y,Z,radius){
  const view=g.liftView??={center:state.center.clone(),distance:state.distance,retreat:0}
  back.set(0,0,1).applyQuaternion(camera.quaternion)
  deltaView.set(X,Y,Z).sub(view.center)
  const along=deltaView.dot(back)
  const away=view.distance-along
  const side=Math.sqrt(Math.max(0,1-back.z*back.z))
  // From a side angle, follow only the portion of a high lift which
  // would otherwise leave the frame. Never pan for a small adjustment.
  let rise=0
  if(side>.67&&Z>204&&Z>(g.world||g.q?.world)?.z+64){
   const visible=Math.max(0,away)*.82*Math.tan(camera.fov*Math.PI/360)
   const excess=(deltaView.z-along*back.z)/side-visible
   rise=Math.min(Z-204,Math.max(0,excess/side))
  }
  const futureNear=clamp((view.distance+Math.max(0,-away)-450)*.074,1,96)
  const margin=Math.max(futureNear+12,camera.near+9,Math.min(g.depth-27,Math.max(99,radius+46)))
  const retreat=Math.min(roomFar-view.distance,Math.max(view.retreat,margin-away-rise*back.z))
  if(!retreat&&!rise&&!view.rise)return
  view.retreat=retreat;view.rise=rise
  state.distance=view.distance+retreat
  state.center.copy(view.center)
  if(retreat)state.center.sub(offset(x-313.5,y-313.5,retreat))
  state.center.z+=rise
  state.center.clamp(camMin,camMax)
  place()
 }
 function pan(x,y){
  state.center.sub(offset(x,y,state.distance))
  state.center.clamp(camMin,camMax)
 }
 // Rotate and zoom about the plane through the picked surface. Move
 // the pivot along the optical axis without moving the camera itself.
 // An empty midpoint keeps the last plane, including in room views.
 function focusDepth(x,y){
  const q=hit(x,y,true)
  if(!q?.world)return
  const z=-q.world.clone().applyMatrix4(camera.matrixWorldInverse).z
  if(z<86||z>roomFar||Math.abs(z-state.distance)<.25)return
  const next=camera.getWorldDirection(new T.Vector3()).multiplyScalar(z).add(camera.position)
  if(next.x<camMin.x||next.x>camMax.x||next.y<camMin.y||next.y>camMax.y||next.z<camMin.z||next.z>camMax.z)return
  state.center.copy(next);state.distance=z
 }
 function zoom(x,y,f){
  if(f<1)focusDepth(x,y)
  const old=state.distance
  state.distance=clamp(old*f,86,roomFar)
  state.center.add(offset(x-313.5,y-313.5,old-state.distance))
  pan(0,0);place()
 }
 function syncLayout(){
  s.layout=fixtures.layout()
  el('layoutHome').classList?.toggle('moved',Object.keys(s.layout).length>0)
 }
 function restoreLayout(){
  cancel()
  simulation.anchors?.clear('device')
  simulation.anchors?.clear('prop')
  fixtures.restore()
  syncLayout();save();sfx(-1)
  say('设备已归位。')
 }
 function hoverLabel(x,y,text,moving){
  reticle.classList.toggle('equipment',moving)
  reticle.style.display='block'
  const {x0,x1,y0,y1,span}=roomFrame,pad=627*82/span
  reticle.style.left=clamp(x,x0,x1)/6.27+'%'
  reticle.style.top=clamp(y,y0,y1)/6.27+'%'
  reticle.classList.toggle('fromLeft',x<x0+pad)
  reticle.classList.toggle('fromRight',x>x1-pad)
  reticle.classList.toggle('above',y>y1-pad||y>514)
  reticle.firstElementChild.textContent=text
 }
 const propAxis=new T.Vector3()
 function clothing(item){return item.jewel?avatar.patient.jewels:item.coat?avatar.coats:avatar.headwear}
 function grabHit(x,y,e){
  const intent=e.button===0?'tool':'manual'
  const q=hit(x,y,true,intent)
  if(q?.item||q?.machine||q?.binding||!dragMode&&e.button!==2&&!(s.selected===12&&s.tweezerDrag))return q
  const jewels=typeof avatar!=='undefined'&&avatar?.patient?.jewels
  if(!jewels||!jewels.worn.size&&!jewels.loose.size)return q
  const pad=(e.pointerType==='touch'?9:4)*627/(target.clientWidth||627)
  const snap=jewels.near(x,y,camera,pad)
  if(!snap)return q
  const seen=hit(snap.x,snap.y,true,intent)
  cast(x,y)
  return seen?.item===snap.item?seen:q
 }
 function beginProp(q,x,y){
  const pt=new T.Vector3(q.world.x,-q.world.y,q.world.z)
  const item=q.item.attached?q.item:ward.props.begin(q.item,pt)
  const depth=-q.world.clone().applyMatrix4(camera.matrixWorldInverse).z
  if(item.attached){
   if(item.jewel){
    const view=new T.Vector3(0,0,-1).applyQuaternion(camera.quaternion);view.y*=-1
    const vertical=new T.Vector3(0,-1,0).applyQuaternion(camera.quaternion);vertical.y*=-1
    const pixel=2*depth*Math.tan(camera.fov*Math.PI/360)/(target.clientWidth||627)
    if(!clothing(item).begin(item,pt,view,vertical,pixel))return
   }else if(item.coat){
    const view=new T.Vector3(0,0,-1).applyQuaternion(camera.quaternion);view.y*=-1
    clothing(item).begin(item,pt,view)
   }else clothing(item).begin(item,pt)
  }
  carrying={...q,item,x,y,px:x,py:y,bottom:item.z0,lift:0,raise:0,travel:0,pt,depth}
 }
 function unclasp(){
  if(!carrying?.item.jewel)return false
  const free=clothing(carrying.item).detach(true)
  if(!free)return false
  const p=carrying
  p.pt.copy(free.grasp).applyQuaternion(free.q).add(free.pos)
  p.depth=-new T.Vector3(p.pt.x,-p.pt.y,p.pt.z).applyMatrix4(camera.matrixWorldInverse).z
  p.x=p.px;p.y=p.py;p.travel=p.lift=p.raise=0
  p.item=free;p.bottom=free.z0
  hoverLabel(p.x,p.y,free.label+' · 已摘下',true)
  return true
 }
 function adjustProp(angle=0,height=0,around='roll'){
  const p=carrying
  if(!p?.item.mobile||p.zip)return
  if(angle){
   propAxis.set(+(around==='pitch'),+(around==='yaw'),+(around==='roll')).applyQuaternion(camera.quaternion)
   propAxis.y*=-1
   if(p.item.attached)p.turn=(p.turn||0)+angle
   else ward.props.turn(propAxis,angle)
  }
  p.raise=changeElevation(p.raise,height)
  moveItem(p.px,p.py)
 }
 function moveItem(x,y){
  if(carrying?.zip){
   const open=avatar.coats.pullZip(x,y)
   hoverLabel(x,y,'拉链 · '+(!open?'已合拢':open===100?'已拉开':'拉开 '+open+'%'),true)
   return
  }
  if(carrying?.item.mobile){
   const p=carrying
   p.travel+=Math.hypot(x-p.px,y-p.py);p.px=x;p.py=y
   const delta=offset(x-p.x,y-p.y,p.depth),r=cast(x,y)
   if(p.item.attached){
    const travel=Math.hypot(x-p.x,y-p.y)/627
    const free=clothing(p.item).move(delta,p.raise,p.turn||0,false,travel)
    p.turn=0
    if(!free){
     const grip=clothing(p.item).held,stretch=grip?.stress||0,coat=p.item.coat
     if(p.item.jewel&&grip){
      const msg=grip.ready?'松手摘下 · 回拖取消':stretch>.01?'继续拉动摘下 '+Math.min(99,Math.round(stretch*100))+'%':
       '位置 '+grip.value.height+'% · '+(grip.value.turn||0)+'°'
      hoverLabel(x,y,jewelKinds[p.item.slot.kind].name+' · '+msg,true)
      return
     }
     const cuff=grip?.slide
     const msg=coat?(cuff?.moved?(cuff.side?'左袖':'右袖')+' · '+coatSleeveLabel(cuff.length):'拉动衣料'):
      stretch>.22?'摘下 '+Math.round(stretch*100)+'%':'移位'
     hoverLabel(x,y,p.item.label+' · '+msg,true)
     return
    }
    p.item=free;p.bottom=free.z0
    say('已摘下'+free.label+'。可继续移动，也可从衣橱戴回。')
   }
   // Lift first, then traverse the cart. Along the sightline the same
   // material point stays below the pointer as its elevation changes.
   const lift=footSoft(2,42,p.travel)*(p.item.kind==='supply'?39:18)
   const rim=rimAssist(p.pt.x,p.pt.y,p.pt.x+delta.x,p.pt.y-delta.y,p.bottom+delta.z,p.travel,Math.abs(r.direction.z))
   const base=p.pt.z+delta.z
   p.lift=clamp(Math.max(lift,rim)+p.raise,wardFloorZ-base,wardCeilingZ-base)
   p.raise=clamp(p.lift-Math.max(lift,rim),Math.min(0,p.raise),Math.max(0,p.raise))
   const dz=Math.sign(r.direction.z||-1)*p.lift
   const factor=dz/Math.max(.44,Math.abs(r.direction.z))
   const X=p.pt.x+delta.x+r.direction.x*factor,Y=p.pt.y-delta.y-r.direction.y*factor
   ward.props.move(X,Y,base+p.lift)
   const goal=p.item.goal
   frameLift(p,x,y,goal.x,-goal.y,goal.z,p.item.radius)
   hoverLabel(x,y,p.item.label+' · '+Math.round(p.item.pos.z),true)
   return
  }
  const q=carrying,r=cast(x,y)
  let u,v
  // Drag in a horizontal plane through the original pick. At a grazing
  // camera angle project screen motion instead of dividing by zero.
  if(Math.abs(r.direction.z)>.14&&Math.abs(q.dz)>.14&&r.direction.z*q.dz>0){
   const pt=r.at((q.world.z-r.origin.z)/r.direction.z,new T.Vector3())
   u=pt.x-q.world.x;v=q.world.y-pt.y
  }else{
   const d=offset(x-q.x,y-q.y,q.distance)
   u=d.x-d.z*Math.sin(state.turn)
   v=-d.y-d.z*Math.cos(state.turn)
  }
  const goalX=q.px+u,goalY=q.py+v
  if(fixtures.move(q.item,goalX,goalY))syncLayout()
  const blocked=Math.abs(q.item.x-goalX)+Math.abs(q.item.y-goalY)>3
  hoverLabel(x,y,q.item.label+(blocked?' · 受阻':''),true)
 }
 function release(coast=false){
  if(carrying){
   if(carrying.zip)avatar.coats.endZip()
   else if(carrying.item.jewel){
    const free=clothing(carrying.item).finish(false,coast)
    if(free)say('已摘下'+free.label+'。可以捡起或用「投入服饰」回收。')
   }else if(carrying.item.attached)clothing(carrying.item).finish()
   else if(carrying.item.mobile)ward.props.release(coast)
   carrying=null;reticle.style.display='none'
   syncLayout();save()
  }
  markLine(null)
  if(el('camera').classList?.contains('gripView'))gripBadge(false)
  if(grab){
   letGo(grab,coast)
   reticle.style.display='none'
  }
  grab=null;target.style.cursor=mode?'move':dragMode?'grab':'crosshair'
 }
 function cancel(){
  ward.machine?.end(true)
  forgetGaze()
  avatar?.workshop?.end(false)
  if(carrying?.zip)avatar.coats.endZip(true)
  else if(carrying?.item.attached)clothing(carrying.item).finish(true)
  active.clear();last=null;gesture='';ignoreClick=true;release();actions.cancel()
 }
 function currentHandle(){return typeof actions==='undefined'?null:actions.handles.current}
 function canPin(){
  if(ward.machine?.loaded&&grab&&!grab.c?.free&&!grab.loose)return false
  return !!simulation.anchors?.available(grab,carrying,currentHandle())
 }
 function pinDrag(){
  if(!canPin())return false
  const h=currentHandle(),pins=simulation.anchors
  const data=pins?.capture(grab,carrying,h)
  if(!data)return false
  // Resolve the native gesture exactly once. Pointer capture can still
  // send both a lift and a lost-capture event after the button is used.
  if(h)actions.end(h.x,h.y,hit)
  forgetGaze()
  release(false)
  active.clear();gesture='';last=null;ignoreClick=true
  return pins.attach(data)
 }
 function toggle(on){
  mode=on
  el('camera').setAttribute('aria-pressed',mode)
  el('camera').classList.toggle('active',mode)
  if(mode&&dragMode)toggleDrag(false)
  cancel()
  if(mode)say('单指环绕，双指扭转、缩放或平移。再次点视角返回操作。')
 }
 // Convert a picked surface position to a relative joint target. Picking
 // a surface near the edge of a wrist must never jerk the wrist centre.
 function beginGrip(q,x,y,pointer){
  if(q.c?.socket||neckJoint.mark&&q.n===spine.neck)q={...q,c:spine,n:trunk.upper,edge:null}
  const {world,c,n,edge,k}=q
  const a=edge?.a,b=edge?.b,head=n===spine.head
  const sx=edge?lerp(a.x,b.x,k):n.x,sy=edge?lerp(a.y,b.y,k):n.y
  const z=edge?lerp(nodeHeight(c.id,a),nodeHeight(c.id,b),k):head?n.z||0:0
  const zero=edge?z-lerp(bindHeight(c.id,a),bindHeight(c.id,b),k):(n.mark||n.carrier)?n.z:0
  const depth=-world.clone().applyMatrix4(camera.matrixWorldInverse).z
  const roll=edge?c.roll||0:head&&neckJoint.mark?n.turn:0
  grab={c,n,edge,k,source:q,x:sx,y:sy,pointer,startX:sx,startY:sy,u:clamp((-world.y-109)/116,0,1),
   origin:{x,y},pointerX:x,pointerY:y,world:world.clone(),depth,zero,spatial:true,
   roll,baseRoll:roll,height:zero,raise:0,depthLift:0,assist:0,reach:0,travel:0,
   handleX:sx,handleY:sy,handleHeight:zero,twisting:false,line:null,pin:null,pad:null,contacts:null,
   bodyTurn:null,coupled:null,localHead:false,palmStart:undefined,axialY:undefined,
   headX:undefined,headY:undefined,headZ:undefined,neckPitch:undefined,neckYaw:undefined}
  if(head&&!neckJoint.mark&&localMount(trunk.upper))grab.localHead=true
  if(holdsBody(grab)&&q.region===3){
   grab.pad={x:q.x,y:q.y,rear:q.depthZ<0}
   if(n===trunk.upper)n.frame.released=true
  }
  trackGrip(grab)
  startBodyTurn(grab,camera)
  if(edge){
   const l=Math.max(.001,dist(a,b)),dx=(b.x-a.x)/l,dy=(b.y-a.y)/l
   const r=world.x-sx,t=-world.y-sy
   const h=world.z-z,along=r*dx+t*dy,pitch=Math.atan2(nodeHeight(c.id,b)-nodeHeight(c.id,a),l)
   const cos=Math.cos(pitch),sin=Math.sin(pitch)
   grab.pin={u:r*dy-t*dx,v:along*cos+h*sin,w:h*cos-along*sin,rx:r,ry:t,rz:h,carry:edge.transport||0}
   if(edge.arch&&q.anchor&&!q.cap&&q.region===edge.id)
    grab.contacts=simulation.skin?.gripSensors(edge,q.anchor)
   // Twisting from an existing pose is relative to this wrist contact.
   if(!c.free&&c.id<3)grab.palmStart=c.edges.at(-1).roll
  }else if(head){
   grab.headX=grab.headY=0
   grab.headZ=n.z||0
  }
 }
 // Follow a plane parallel to the screen through the picked point. At
 // oblique angles this already contains a signed height component. Move
 // along the same perspective ray for extra lift where it is well posed.
 function placeGrip(g){
  const x=g.pointerX,y=g.pointerY
  const shift=g.coupled?g.coupled.clone():offset(x-g.origin.x,y-g.origin.y,g.depth)
  const rayDir=cast(x,y).direction
  const facing=Math.abs(rayDir.z)
  const distance=Math.hypot(shift.x,shift.y)
  const carry=footSoft(.43,.97,facing)
  // On an overhead drag give the pads just enough room to slide. Lift
  // only as much as the real torso surface requires to cross it.
  let help=0
  if(g.edge){
   const {a,b}=g.edge
   const base=lerp(bindHeight(g.c.id,a),bindHeight(g.c.id,b),g.k)
   const top=simulation.skin?.at(g.startX+shift.x,g.startY-shift.y)??-Infinity
   help=Math.max(Math.min(9,distance*.24),top+9-base-g.zero-shift.z)
   // A hand can pass a rail before the wrist reaches it. Give the
   // entire reach clearance over the actual tubes as the arm extends.
   if(carry&&g.c.id<3&&!g.c.free&&bedPresent()&&base+g.zero>mattressZ-6){
    const root=g.c.nodes[0],z=nodeHeight(g.c.id,root)
    const dx=g.startX+shift.x-root.x,dy=g.startY-shift.y-root.y
    const span=Math.hypot(dx,dy)
    const reach=footSoft(56,109,span)*footSoft(mattressZ-5,mattressZ+9,z)
    if(reach)for(let i=5;i<=13;i++){
     const t=i*.1
     const rail=fixtures.railHeight(root.x+t*dx,root.y+t*dy,8.5)
     if(rail===-Infinity)continue
     const extra=z+(rail+1-z)/t-base-g.zero-shift.z
     const w=reach*footSoft(.4,.7,t)*footSoft(1.38,1.1,t)
     help+=Math.max(0,extra-help)*w
    }
    // A relaxed palm can hang well below a raised wrist. Sample its
    // leading edge before it reaches a tube, leaving the fingers free.
    const tip=g.c.edges.at(-1)
    const palm=tip.a.by===joints[g.c.id][2]
    const wrist=palm?(g.edge===tip?1-g.k:g.edge.b===tip.a?footSoft(.36,.89,g.k):0):0
    if(wrist&&reach){
     const drop=Math.max(0,nodeHeight(g.c.id,tip.a)-nodeHeight(g.c.id,tip.b))
     for(let i=1;i<=4;i++){
      const u=i*.25,t=1+u*tip.len*wrist/span
      const rail=fixtures.railHeight(root.x+t*dx,root.y+t*dy,10)
      if(rail===-Infinity)continue
      const extra=rail+3+drop*u*wrist-base-g.zero-shift.z
      help+=Math.max(0,extra-help)*reach*wrist
     }
    }
   }
   help=clamp(help,0,105)*footSoft(0,21,distance)*carry
  }else if(g.n.carrier||g.n.mark){
   const clearance=Math.max(0,-g.zero)
   help=footSoft(0,54,distance)*carry*(clearance+16)
  }else if(g.n===spine.head&&neckJoint.mark){
   help=footSoft(0,61,distance)*carry*39
  }
  if(installed('recycler')&&(g.c?.free||g.n.carrier||g.n.mark||g.n===spine.head&&neckJoint.mark)){
   const floor=g.edge?g.world.z-g.pin.rz-profile(g.c.id,lerp(g.edge.a.by,g.edge.b.by,g.k))[1]:
    g.n===spine.head?g.headZ-44:g.zero-35
   help=Math.max(help,rimAssist(g.startX,g.startY,g.startX+shift.x,g.startY-shift.y,floor+shift.z,distance,facing))
  }
  g.assist=help
  const head=g.n===spine.head&&neckJoint.mark
  const free=g.edge?(g.c.free||g.c.overhang):head||holdsBody(g)&&movableTorso()
  const z0=head?g.headZ:g.zero,base=z0+shift.z
  const lo=head?wardFloorZ+45:-215,hi=free?wardCeilingZ:177
  const lift=clamp(help+g.raise,lo-base,hi-base)
  g.raise=clamp(lift-help,Math.min(0,g.raise),Math.max(0,g.raise))
  const blend=footSoft(.24,.71,facing)
  if(blend>0){
   const dz=free?lift*blend/rayDir.z:clamp(lift*blend/rayDir.z,-g.depth*.72,345)
   shift.x+=rayDir.x*dz;shift.y+=rayDir.y*dz
  }
  shift.addScaledVector(rayDir,-g.reach)
  g.x=g.startX+shift.x;g.y=g.startY-shift.y
  g.depthLift=shift.z
  g.height=clamp(z0+shift.z+lift,lo,hi)-(head?g.headZ:0)
  if(free)frameLift(g,x,y,g.world.x+shift.x,g.world.y+shift.y,g.world.z+g.height-g.zero,head?70:g.edge?51:132)
  pinCorrection(g)
  if(g.localHead){
   // A still-attached neck is simulated in the shoulder frame.
   const v=bodyVector(shift,trunk.upper,g.x-g.startX,g.y-g.startY,g.height-g.zero,true,128)
   g.x=g.startX+v.x;g.y=g.startY+v.y;g.height=g.zero+v.z
  }
  g.trace?.point(g.x,g.y,g.height)
  if(!g.coupled&&(g.travel>1||g.raise||g.twisting)){
   const turn=Math.round((g.line?g.line.turn:g.roll-g.baseRoll)*180/Math.PI)
   const up=Math.round(g.height-g.zero)
   const hint=g.edge||g.n===spine.head||g.bodyTurn?
    '高度 '+(up>0?'+':'')+up+' · '+turn+'°':'躯干 · 高度 '+up
   hoverLabel(x,y,hint,true)
  }
 }
 // Keep the tweezers in control of the pointer. An orbit changes the
 // ray for new displacements, not the world target already accumulated.
 function linkGrip(c,delta){
  if(!c.bodyGrip){
   if(grab)return
   beginGrip(c.origin,c.fromX,c.fromY,c.pointer)
   c.bodyGrip=grab
   if(c.op.e)grab.contacts=null
  }
  const g=c.bodyGrip
  if(grab!==g)return
  g.coupled=delta
  g.travel=delta.length();g.pointerX=c.x;g.pointerY=c.y
  if(g.edge)g.roll=g.baseRoll+clamp(c.roll*.54,-1.4,1.4)
  placeGrip(g)
 }
 function unlinkGrip(c,coast=false){
  if(grab===c.bodyGrip){letGo(grab,coast);grab=null}
  c.bodyGrip=null
 }
 function moveGrip(dx,dy,e){
  const g=grab
  const travel=Math.hypot(dx,dy)
  g.travel+=travel
  if(g.line?.released){
   g.line.weight=Math.max(0,g.line.weight-travel/42)
   if(!g.line.weight)g.line=null
  }
  const scale=clamp(g.depth*.0012,.24,1.38)
  if(e?.shiftKey){
   g.raise=changeElevation(g.raise,-dy*scale)
   rollGrip(g,dx*.011)
  }else if(e?.altKey){
   g.reach=clamp(g.reach-dy*scale,-285,Math.min(g.depth*.72,285))
  }else{
   g.pointerX+=dx;g.pointerY+=dy
  }
  placeGrip(g)
 }
 // Integrate an orbit in the current view basis. A horizontal stroke at
 // the top pole should orbit, not spin the entire view in place. Convert
 // back to the saved heading / tilt / roll only after composition.
 const spin=new T.Quaternion(),axis=new T.Vector3(),basis=new T.Matrix4()
 function orbit(dx,dy){
  const d=Math.hypot(dx,dy)
  if(!d)return
  const speed=.0051*(.64+.36*footSoft(115,660,state.distance))
  spin.setFromAxisAngle(axis.set(-dy,-dx,0).normalize(),d*speed)
  const b=basis.makeRotationFromQuaternion(camera.quaternion.clone().multiply(spin)).elements
  const s=Math.hypot(b[8],b[9])
  if(s<.000001){
   state.tilt=b[10]>0?0:Math.PI
   state.turn=Math.atan2(b[1],b[0])-(b[10]>0?1:-1)*state.roll
  }else{
   const turn=Math.atan2(b[8],-b[9]),roll=Math.atan2(b[2],b[6])
   const invert=Math.abs(wrap(turn-state.turn))>Math.PI*.5
   state.turn=wrap(turn+(invert?Math.PI:0))
   state.tilt=Math.atan2(invert?-s:s,b[10])
   state.roll=wrap(roll+(invert?Math.PI:0))
  }
  place()
 }
 function moveView(now){
  const anchor=offset(last.x-313.5,last.y-313.5,state.distance)
  state.roll=wrap(state.roll+pairTurn(last,now))
  state.distance=clamp(state.distance*pairZoom(last,now),86,roomFar)
  place()
  state.center.add(anchor).sub(offset(now.x-313.5,now.y-313.5,state.distance))
  pan(0,0);place()
 }
 // In a fine grip the view can orbit around the actual deformed tip.
 // The constraint stores its pull in world space. Camera input is never
 // delivered as part of a pull, even when an object is close to release.
 function fineGrip(){
  const h=actions.handles.current
  return h?.op.fine?h:null
 }
 function gripPivot(h){
  return avatar.instruments.pinpoint(h,new T.Vector3())
 }
 function orbitGrip(h,dx,dy){
  if(!(dx||dy))return
  const pivot=gripPivot(h),before=pivot.clone().applyMatrix4(camera.matrixWorldInverse)
  orbit(dx,dy)
  state.center.add(pivot.sub(before.applyMatrix4(camera.matrixWorld)))
  place()
 }
 function gripZoom(h,delta){
  const pivot=gripPivot(h),v=pivot.clone().applyMatrix4(camera.matrixWorldInverse)
  const depth=-v.z
  if(depth<1)return
  const next=clamp(depth*Math.exp(clamp(delta*.00152,-.48,.48)),Math.min(70,depth),roomFar)
  const f=next/depth
  if(f===1)return
  state.distance=clamp(state.distance*f,70,roomFar)
  place()
  state.center.add(pivot.sub(v.multiplyScalar(f).applyMatrix4(camera.matrixWorld)))
  h.pixelScale=clamp((h.pixelScale||h.scale)*f,.043,2.18)
  place()
 }
 function gripBadge(on){
  const b=el('camera')
  b.classList.toggle('gripView',!!on)
  b.setAttribute('aria-pressed',mode||!!on)
 }
 function toggleCamera(){
  const h=fineGrip()
  if(!h)return toggle(!mode)
  h.look=!h.look
  gripBadge(h.look)
  say(h.look?'保持夹取并转动视角。再点「视角」继续牵拉。':'回到夹取。夹点已保留。')
 }
 let lookPointer
 function install(){
  window.addEventListener('blur',cancel)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel()})
  syncLayout()
  viewerAction(el('layoutHome'),restoreLayout)
  viewerAction(el('camera'),toggleCamera,fineGrip)
  viewerAction(el('roomView'),panorama)
  viewerAction(el('homeView'),()=>{reset();toggle(false)})
  viewerAction(el('drag'),()=>{toggle(false);toggleDrag(!dragMode)})
  target.onwheel=e=>{
   e.preventDefault()
   const wheel=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?target.clientHeight:1)
   const h=fineGrip()
   if(h&&(h.look||e.ctrlKey||e.altKey)){gripZoom(h,wheel);return}
   if(actions.bladeWheel(wheel))return
   if(carrying?.item.mobile){
    if(e.shiftKey)adjustProp(-wheel*.0035,0,'pitch')
    else adjustProp(0,-wheel*.148)
    return
   }
   if(carrying||actions.handles.wheel(wheel,e.shiftKey))return
   actions.leave()
   if(grab){
    if(e.shiftKey)rollGrip(grab,-wheel*.0032)
    else if(e.altKey)grab.reach=clamp(grab.reach-wheel*.16,-285,Math.min(grab.depth*.72,285))
    else grab.raise=changeElevation(grab.raise,-wheel*clamp(grab.depth*.00015,.061,.185))
    placeGrip(grab)
    return
   }
   zoom(...point(e),Math.exp(clamp(wheel*.00152,-.48,.48)))
   reticle.style.display='none'
  }
  target.onpointerdown=e=>{
   const [x,y]=point(e)
   active.set(e.pointerId,{x,y})
   aimGaze(camera,active,e,x,y)
   target.setPointerCapture(e.pointerId)
   reticle.style.display='none'
   if(active.size>=2){
    if(gesture==='machine')ward.machine.end(true)
    if(gesture==='work')avatar.workshop.end(true)
    if(gesture==='pickRod')beginProp(last.pick,last.x,last.y)
    const c=actions.handles.current
    if(active.size>2){
     if(active.size===3&&gesture==='gripOrbit'&&c?.op.fine){
      gesture='gripZoom'
      last=fingerPair(new Map([...active].slice(1)))
     }
     return
    }
    // An unsplit carrier has no rotational goal, but the second
    // finger must still lift it without handing control to the camera.
    if(carrying?.zip){release();gesture='pinch'}
    else if(carrying?.item.mobile)gesture='propTwist'
    else if(grab&&(grab.edge||grab.n===spine.head||holdsBody(grab))&&gesture==='drag')gesture='twist'
    else if(c?.op.fine&&(pinchCamera||c.look)){
     gesture='gripOrbit'
     lookPointer=e.pointerId;gripBadge(true)
    }
    // Heavy pliers still cancel an uncommitted extraction.
    // A free object or nondestructive fine grip can be turned in place.
    else if(c&&(c.op.fine||c.op.kind==='precision'||c.op.kind==='part'&&c.op.loose))gesture='adjust'
    else{actions.cancel();release();gesture='pinch'}
    last=fingerPair(active)
    if(gesture==='twist'){
     beginGripLine(grab,camera)
     markLine(last)
    }
    if(gesture==='pinch')focusDepth(last.x,last.y)
    ignoreClick=true;return
   }
   last={x,y}
   if(s.selected===0&&!mode&&!dragMode&&e.button===0&&!e.ctrlKey&&!e.altKey&&!e.shiftKey&&actions.bladePress(x,y,hit,e)){
    ignoreClick=true;gesture='tool';return
   }
   const q=mode?null:grabHit(x,y,e)
   if(e.button===1||e.shiftKey&&!(q&&(dragMode||e.button===2))||mode&&e.button===2)gesture='pan'
   else if(e.ctrlKey||e.altKey)gesture=e.ctrlKey?'roll':'orbit'
   else if(!mode&&dragMode&&e.button===0&&ward.machine?.current?.aiming&&!q?.machine?.startsWith('dart')&&
    (q?.machine||ward.machine.loaded&&q?.n&&!q.loose&&!q.c?.free)){
    gesture='machine';ward.machine.begin('throw',x,y,{camera})
   }
   else if(q?.machine){
    if(e.button===0){gesture='machine';ward.machine.begin(q.machine,x,y,{camera})}
    else gesture='orbit'
   }
   else if(!mode&&dragMode&&q?.station&&e.button===0){
    gesture='station';last.control=q
   }
   else if(!mode&&q?.binding&&e.button===0)gesture='tool'
   else if(!mode&&!dragMode&&s.selected===18&&e.button===0){
    // A tap selects a rod without releasing it. Delay placement until
    // lift, so the same finger can orbit over an empty patch of floor.
    if(q?.item?.kind==='rod'){
     avatar.workshop.begin(x,y,q,e)
     gesture='pickRod';last.pick=q
    }else gesture='placeRod'
   }
   else if(!mode&&!dragMode&&benchTool(s.selected)&&e.button===0&&avatar.workshop.begin(x,y,q,e))gesture='work'
   else if(!dragMode&&benchTool(s.selected)&&e.button===0&&(!q?.item||s.selected===24))gesture='orbit'
   else if(!dragMode&&s.selected===12&&e.button===2)gesture='orbit'
   else if(q?.zip&&e.button===0&&avatar.coats.beginZip(q,x,y,camera)){
    carrying=q;gesture='equipment'
    hoverLabel(x,y,'拉链 · 沿衣襟滑动',true)
   }
   else if(q?.item&&s.selected===12&&!dragMode&&e.button===0&&(!s.tweezerDrag||!q.item.mobile)){
    gesture='orbit'
    actions.leave()
   }else if(q?.item){
    gesture='equipment'
    const {item}=q
    if(item.mobile)beginProp(q,x,y)
    else carrying={...q,x,y,px:item.x,py:item.y,dz:ray.ray.direction.z}
    hoverLabel(x,y,item.jewel?'顺向移位 · 横拖转动 · 拉过边缘摘下':item.label,true)
   }else if(q?.patch&&e.button===0)gesture='tool'
   else if(q?.patch)gesture='orbit'
   else if(!mode&&q&&(dragMode||e.button===2)&&actions.gripAt(x,y,q,e,true)){
    gesture='handle'
   }else if(q?.attire&&(dragMode||e.button===2))gesture='orbit'
   else if(!mode&&q&&(dragMode||e.button===2)){
    beginGrip(q,x,y,e.pointerId)
    gesture='drag'
   }else if(!q||mode)gesture='orbit'
   else gesture='tool'
   ignoreClick=true
   if(gesture==='tool'){
    actions.begin(x,y,q,e)
    if(s.selected===12&&!actions.handles.current)gesture='orbit'
   }
   else if(gesture==='handle'||gesture==='work')target.style.cursor='grabbing'
   else{actions.cancel();target.style.cursor='grabbing'}
  }
  target.onpointermove=e=>{
   const [x,y]=point(e)
   aimGaze(camera,active,e,x,y)
   if(active.has(e.pointerId)){
    const prev=active.get(e.pointerId)
    active.set(e.pointerId,{x,y})
    const h=fineGrip()
    if(gesture==='gripZoom'){
     if(!h||active.size!==3)return
     const now=fingerPair(new Map([...active].slice(1)))
     gripZoom(h,Math.log(pairZoom(last,now))/.00152)
     last=now;return
    }
    if(gesture==='gripOrbit'){
     if(!h)return
     if(e.pointerId===lookPointer)orbitGrip(h,x-prev.x,y-prev.y)
     else actions.move(x,y,hit,e)
     return
    }
    if(gesture==='propTwist'&&carrying){
     const pair=fingerPair(active)
     moveItem(carrying.px+pair.x-last.x,carrying.py+pair.y-last.y)
     adjustProp(pairTurn(last,pair),-Math.log(pairZoom(last,pair))*81)
     last=pair;return
    }
    if(gesture==='pinch'||gesture==='twist'||gesture==='adjust'){
     if(active.size<2)return
     const now=fingerPair(active)
     if(gesture==='twist'&&grab){
      const offset=twistLimb(grab,last,now,camera)
      moveGrip(offset[0],offset[1])
      if(grab.line)markLine(now)
     }else if(gesture==='adjust'){
      actions.handles.adjust(now.x-last.x,now.y-last.y,-Math.log(pairZoom(last,now))*69,pairTurn(last,now))
     }else moveView(now)
     last=now;return
    }
    const dx=x-last.x,dy=y-last.y
    if(gesture==='machine'){ward.machine.move(x,y);return}
    if(gesture==='station'){
     if(dx*dx+dy*dy<49)return
     const pick=last.control
     gesture='equipment';carrying={...pick,x:last.x,y:last.y,px:pick.item.x,py:pick.item.y,dz:ray.ray.direction.z}
    }
    if(gesture==='pickRod'||gesture==='placeRod'){
     if(dx*dx+dy*dy<(e.pointerType==='touch'?64:12))return
     if(gesture==='pickRod'){
      beginProp(last.pick,last.x,last.y);gesture='equipment'
     }else gesture='orbit'
    }
    if(gesture==='work')avatar.workshop.move(x,y,s.selected<15||s.selected===25?null:hit(x,y,true),e)
    else if(gesture==='equipment'&&carrying)moveItem(x,y)
    else if(h&&(h.look||e.altKey||e.shiftKey||e.buttons&2||e.buttons&4)){
     if(e.shiftKey||e.buttons&4){pan(dx,dy);place()}
     else orbitGrip(h,dx,dy)
     actions.handles.rebase(x,y)
    }else if(gesture==='tool'||gesture==='handle')actions.move(x,y,hit,e)
    else if(gesture==='drag'&&grab){
     moveGrip(dx,dy,e)
     const device=ward.machine
     if(device?.current&&!device.loaded&&grab.c===spine){
      grab.mount=device.accepts(grab,cast(x,y),blockedEntry)?device.current:null
      if(grab.mount)hoverLabel(x,y,'松开放入'+apparatusCatalog[grab.mount.key].name,true)
     }
    }else if(gesture==='pan'){pan(dx,dy);place()}
    else if(gesture==='roll'){state.roll=wrap(state.roll+dx*.0075);place()}
    else if(gesture==='orbit')orbit(dx,dy)
    last={x,y};return
   }
   if(mode||e.pointerType==='touch'||active.size)return
   if(s.selected===0&&!dragMode&&actions.bladeHover(x,y,hit,e)){
    target.style.cursor='crosshair';reticle.style.display='none';return
   }
   const q=hit(x,y,true)
   if(dragMode&&ward.machine?.current?.aiming&&!q?.machine?.startsWith('dart')&&(q?.machine||q?.n&&ward.machine.loaded)){
    target.style.cursor='crosshair'
    hoverLabel(x,y,'轮盘 · 投刀',true)
    return
   }
   if(q?.machine){
    target.style.cursor='grab'
    hoverLabel(x,y,apparatusHint(q.machine,ward.machine.current),true)
    return
   }
   if(!dragMode&&benchTool(s.selected)){
    avatar.workshop.hover(x,y,q)
    target.style.cursor=q?'crosshair':'grab';reticle.style.display='none'
    return
   }
   const op=q&&!q.item?actions.handles.find(q,dragMode):null
   actions.hover(x,y,!dragMode&&!q?.item&&(!q?.loose||q.globe||op?.pliers||s.selected===11||(s.selected===7||s.selected===19)&&!q.loose.part.eye)?q:null)
   target.style.cursor=q&&!q.item&&!dragMode?'crosshair':'grab'
   if(op){hoverLabel(x,y,op.text,true);target.style.cursor=op.pliers?'crosshair':'grab'}
   else if(q?.station&&dragMode){
    hoverLabel(x,y,q.station==='recycler'?'投入全部保留部位':q.station==='recyclerWear'?'投入服饰':q.station==='recyclerOrgan'?'投入器官':roomKits[q.station].name+' · 单击',true);target.style.cursor='pointer'
   }
   else if(q?.zip){hoverLabel(x,y,'镊子 · 夹住拉链头',true);target.style.cursor='grab'}
   else if(q?.item)hoverLabel(x,y,q.item.label+(q.item.jewel?' · 拖动移位，拉过边缘摘下':q.item.coat?' · 拖动衣料，沿手臂推拉袖口':q.item.attached?' · 轻拖移位，拉远摘下':s.selected===12&&!dragMode&&(!s.tweezerDrag||!q.item.mobile)?' · 拖动转镜':' · 拖动'),true)
   else if(q?.attire)hoverLabel(x,y,q.attire.mesh.name+(q.attire.kind==='shoe'?' · 拖动脱下':
    s.selected===7||s.selected===19?' · 请移向袜面内侧':' · 镊子 / 尖嘴钳'),true)
   else if(q&&!dragMode)hoverLabel(x,y,contactLabel(q),false)
   else reticle.style.display='none'
  }
  target.onlostpointercapture=target.onpointerup=target.onpointercancel=e=>{
   if(!active.delete(e.pointerId))return
   if(e.type!=='pointerup'){cancel();return}
   liftGaze(camera,active,e,...point(e))
   if(active.size>=2){
    if(gesture==='gripZoom'&&active.size===2){
     gesture='gripOrbit'
     const [[,p],[id]]=active
     lookPointer=id;actions.handles.rebase(p.x,p.y)
    }
    last=fingerPair(active);return
   }
   if(active.size===1){
    // Either finger may lift first. Rebase screen coordinates only.
    const [pointer,pt]=active.entries().next().value
    last=pt
    if(carrying&&gesture==='propTwist'){
     carrying.x+=pt.x-carrying.px;carrying.y+=pt.y-carrying.py
     carrying.px=pt.x;carrying.py=pt.y;gesture='equipment'
    }else if(grab&&gesture==='twist'){
     gesture='drag';grab.pointer=pointer
     if(grab.line)grab.line.released=true
     markLine(null)
    }
    else if((gesture==='adjust'||gesture==='gripOrbit')&&actions.handles.current){
     actions.handles.rebase(pt.x,pt.y);gesture='handle'
     gripBadge(actions.handles.current.look)
    }else gesture='orbit'
    return
   }
   const h=fineGrip()
   if(h&&(h.look||e.altKey||e.shiftKey))actions.handles.rebase(...point(e))
   if(gesture==='machine')ward.machine.end()
   else if(gesture==='station'){
    const [x,y]=point(e),k=last.control.station
    if((x-last.x)**2+(y-last.y)**2<49&&hit(x,y,true)?.station===k)triggerStation(k)
   }
   else if(gesture==='work')avatar.workshop.end(true,...point(e))
   else if(gesture==='placeRod'){
    const [x,y]=point(e)
    avatar.workshop.begin(x,y,hit(x,y,true),e)
   }
   else if(gesture==='tool'||gesture==='handle')actions.end(...point(e),hit,e)
   const insert=gesture==='drag'&&grab?.mount&&grab.mount===ward.machine?.current&&
    ward.machine.accepts(grab,cast(...point(e)),blockedEntry)
   gesture='';last=null;release(!insert)
   if(insert&&ward.machine.load())ward.machine.focus({camera,state,place})
  }
  target.onclick=e=>{
   if(mode||dragMode||e.detail&&ignoreClick)return
   if(benchTool(s.selected)){if(!e.detail)avatar.workshop.center();return}
   if(!e.detail){actions.keyboard();return}
   const [x,y]=point(e),q=hit(x,y)
   if(q)actions.tap(x,y,q)
  }
  document.addEventListener('keydown',e=>{
   if(dialog.open||e.altKey||e.metaKey||e.ctrlKey)return
   if(!ready)return
   if(e.code==='Escape'){cancel();return}
   if(carrying?.item.mobile&&['KeyW','KeyS','KeyA','KeyD','KeyQ','KeyE','ArrowUp','ArrowDown'].includes(e.code)){
    const i=['KeyW','KeyS','KeyA','KeyD','KeyQ','KeyE','ArrowUp','ArrowDown'].indexOf(e.code)
    if(i>=6)adjustProp(0,i===6?8:-8)
    else adjustProp(i%2?.14:-.14,0,['pitch','yaw','roll'][i>>1])
    e.preventDefault();return
   }
   if(grab?.bodyTurn&&['KeyW','KeyS','KeyA','KeyD'].includes(e.code)){
    const horizontal=e.code==='KeyA'||e.code==='KeyD'
    turnBodyGrip(grab,['KeyS','KeyD'].includes(e.code)?.14:-.14,horizontal?'up':'across')
    placeGrip(grab);e.preventDefault();return
   }
   if((grab||actions.handles.current)&&(e.code==='KeyQ'||e.code==='KeyE')){
    const turn=e.code==='KeyQ'?-.14:.14
    if(grab&&!grab.coupled){rollGrip(grab,turn);placeGrip(grab)}
    else actions.handles.adjust(0,0,0,turn)
    e.preventDefault();return
   }
   if((actions.handles.current?.op.kind==='part'||actions.handles.current?.coupled)&&['ArrowUp','ArrowDown'].includes(e.code)){
    actions.handles.adjust(0,0,e.code==='ArrowUp'?7:-7,0);e.preventDefault();return
   }
   if(grab&&['ArrowUp','ArrowDown'].includes(e.code)){
    grab.raise=changeElevation(grab.raise,e.code==='ArrowUp'?7:-7)
    placeGrip(grab);e.preventDefault();return
   }
   if(e.code==='KeyR'&&e.shiftKey){restoreLayout();return}
   if(e.code==='KeyR'){reset();toggle(false)}
   if(e.code==='KeyM'&&!e.repeat)panorama()
   if(e.code==='KeyV'&&!e.repeat)toggleCamera()
   if(e.code==='ArrowLeft')state.turn+=.12
   if(e.code==='ArrowRight')state.turn-=.12
   if(e.code==='ArrowUp')state.tilt-=.09
   if(e.code==='ArrowDown')state.tilt+=.09
   if(e.code.startsWith('Arrow'))e.preventDefault()
  })
  for(const name of ['onpointerdown','onpointermove','onpointerup','onwheel'])target[name]=timedGrip(target[name])
  reset()
 }
 return {camera,renderCamera,place,resize,postures,frameLift,flip:turns.flip,canFlip:turns.canFlip,canPin,pinDrag,unclasp,install,toggle,hit,state,reset,panorama,beginGrip,linkGrip,unlinkGrip,moveGrip,orbit,cancel,restoreLayout,get carrying(){return carrying?.item},get mode(){return mode},get moving(){return !!active.size}}
}
