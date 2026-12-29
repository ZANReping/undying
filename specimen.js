// An independent sample on a horizontal illuminated measuring mat.
// Same mesh, material and gravity as the ward. No extraction, healing,
// player-state mutations, saves or scripted damage are needed here.
function makeSpecimen(T,avatar,f,source,view){
 const V=T.Vector3,root=new T.Group()
 root.visible=false;root.name='Specimen study';avatar.model.add(root)
 const world=makeLooseParts(T,root,avatar.patient,true)
 const item=world.specimen(source),part=item.part,mesh=item.mesh
 const label=organLibrary[part.index][1]
 const grid=document.createElement('canvas');grid.width=grid.height=512
 const g=grid.getContext('2d')
 g.fillStyle='#323c48';g.fillRect(0,0,512,512)
 for(let i=0;i<8;i++){
  const x=i*64
  g.fillStyle=i%4?'#3a4552':'#414d59'
  g.fillRect(0,x,512,1);g.fillRect(x,0,1,512)
  for(let j=0;j<8;j++){
   const y=64*j
   g.fillStyle='#51606a';g.fillRect(x-3,y,7,1);g.fillRect(x,y-3,1,7)
  }
 }
 const map=new T.CanvasTexture(grid)
 map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.setScalar(6)
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=2
 const span=Math.max(21,source.geometry.boundingSphere.radius*(item.cord?3.95:3.81))
 const board=new T.Mesh(new T.PlaneGeometry(span*4,span*4),
  new T.MeshStandardMaterial({map,roughness:.96,metalness:.07}))
 board.receiveShadow=true;board.position.set(314,220,0);root.add(board)
 const ray=new T.Raycaster(),normal=new V(),motion=new V(),temp=new V()
 const reticle=el('samplePin'),readout=el('sampleState'),stepper=el('sampleLift')
 const startZ=item.p.z,center=[314,220,startZ+.045*span,span]
 let grab=null,second=null,demo=null,queued=false,revision=1,stamp=0,status=''
 const setLabel=value=>{
  if(status===value)return
  readout.textContent=value;status=value
 }
 function camera(){
  center[3]=span*f.zoom
  return center
 }
 function update(t){
  stamp=t
  if(demo)lift(t)
  world.update(t,false)
  setLabel(demo?'提拉演示':grab?'夹持中':!item.rest?'回落中':'可拖动')
 }
 function pick(x,y,cam=f.camera){
  if(!cam)return null
  mesh.updateWorldMatrix(true,false)
  ray.setFromCamera({x,y},cam)
  const hits=[]
  mesh.raycast(ray,hits)
  return hits[0]
 }
 function begin(hit,id,x,y){
  const op={kind:'part',part,loose:item,face:hit.face,fine:true}
  world.begin(op,hit.point)
  grab={id,x,y,toX:x,toY:y,origin:hit.point.clone(),op,offset:new V(),rise:0,roll:0,moved:false}
  revision++
 }
 function down(e){
  queued=false
  if(demo)end(false)
  if(grab){
   if(!second)second={id:e.pointerId,x:e.clientX,y:e.clientY,height:grab.rise,roll:grab.roll}
   return true
  }
  if(e.target!==view||e.button>0||e.altKey||e.shiftKey)return false
  const b=view.getBoundingClientRect()
  const hit=pick(2*(e.clientX-b.left)/b.width-1,1-2*(e.clientY-b.top)/b.height)
  if(!hit)return false
  begin(hit,e.pointerId,e.clientX,e.clientY)
  return true
 }
 function move(e){
  if(!grab||demo)return false
  const b=view.getBoundingClientRect(),unit=center[3]/b.height
  if(e?.pointerId===second?.id&&second){
   grab.rise=clamp(second.height+(second.y-e.clientY)*unit,-span*.33,span*.59)
   grab.roll=second.roll+(e.clientX-second.x)*.013
  }else if(!e||e.pointerId===grab.id){
   if(e){grab.toX=e.clientX;grab.toY=e.clientY}
  }else return false
  const dx=grab.toX-grab.x,dy=grab.toY-grab.y,d=Math.hypot(dx,dy)
  if(!grab.moved&&d<1.3&&!grab.rise&&!grab.roll)return true
  grab.moved=true
  const q=f.camera.quaternion
  motion.set(dx*unit,-dy*unit,0).applyQuaternion(q)
  normal.set(0,0,1).applyQuaternion(q)
  const f0=footSoft(0,.187*span,d*unit)
  // Lift normal to the viewing plane so one finger remains on the
  // chosen surface. At grazing angles the upward drag does the lifting.
  motion.addScaledVector(normal,.196*span*f0*normal.z)
  if(Math.abs(normal.z)>.55)motion.addScaledVector(normal,grab.rise/normal.z)
  else motion.z+=grab.rise
  grab.op.roll=grab.roll
  world.move(grab.op,motion.clampLength(0,span*.83),0,1,dx>=0?1:-1,grab.offset)
  return true
 }
 function wheel(e){
  if(!grab||demo)return false
  grab.rise=clamp(grab.rise-e.deltaY*(e.deltaMode?16:1)*span*.00067,-span*.33,span*.59)
  move();return true
 }
 function end(ok,id){
  if(second&&second.id===id){second=null;return true}
  if(!grab||id!=null&&id!==grab.id)return false
  world.release(ok&&grab.moved)
  grab=second=demo=null;revision++
  reticle.hidden=true;stepper.textContent='轻提一次'
  return true
 }
 function reset(){
  end(false);world.specimen(source)
  f.camera=null;queued=false
  f.zoom=1;f.yaw=-.126;f.pitch=-.616;f.roll=0;f.lastStill=null
  revision++
 }
 // Use a true ray hit in the current view. A central gap in a folded
 // loop is empty, so follow a short spiral to the nearest surface.
 function demonstrate(reframed=false){
  if(demo){end(true);return}
  if(grab)return
  // Changing samples and immediately requesting a demonstration may
  // precede the first rendered frame. Never use the previous camera.
  if(!f.camera){queued=true;return}
  let hit
  for(let j=0;j<195&&!hit;j++){
   const d=Math.sqrt(j)*.061
   hit=pick(.085+Math.sin(2.4*j)*d,.025+Math.cos(2.4*j)*d)
  }
  if(!hit){
   // A previously dropped specimen can be outside the crop. Recenter
   // once and run on the next rendered camera from the same button tap.
   reset();if(!reframed)queued=2
   return
  }
  begin(hit,-1,0,0)
  demo={start:stamp}
  stepper.textContent='松开'
 }
 function lift(t){
  const u=(t-demo.start)/1000
  if(u>2.17){end(true);return}
  const raise=footSoft(0,1.12,u),side=footSoft(.54,1.92,u)
  motion.set(span*.103*side,span*.041*raise,span*.383*raise)
  grab.op.roll=.51*side;grab.moved=raise>.003
  world.move(grab.op,motion,0,1,1,grab.offset)
 }
 function draw(cam){
  if(queued){const reframed=queued===2;queued=false;demonstrate(reframed)}
  if(!grab){reticle.hidden=true;return}
  const p=temp.copy(grab.origin).add(grab.offset).project(cam)
  reticle.style.left=view.offsetLeft+view.offsetWidth*(p.x+1)*.5+'px'
  reticle.style.top=view.offsetTop+view.offsetHeight*(1-p.y)*.5+'px'
  reticle.hidden=Math.abs(p.x)>1||Math.abs(p.y)>1
 }
 function dispose(){
  end(false);root.removeFromParent()
  map.dispose();board.geometry.dispose();board.material.dispose()
  // The inspection source still owns the index, colour and material
  // coordinates. Dispose only the per-instance dynamic buffers.
  mesh.geometry.setIndex(null)
  for(const k of Object.keys(mesh.geometry.attributes))if(k!=='position'&&k!=='normal')mesh.geometry.deleteAttribute(k)
  mesh.geometry.dispose();mesh.material.dispose()
  reticle.hidden=true
 }
 reset()
 return {root,item,world,source,label,update,camera,down,move,end,wheel,reset,draw,demonstrate,dispose,
  get revision(){return revision},get moving(){return queued||!!grab||!item.rest||item.settling}}
}
// Capture only an actual material hit. All background gestures pass
// through to the same camera used by the normal organ turntable.
function specimenInput(view,f,orbitPointers){
 const handled=e=>{e.preventDefault();e.stopImmediatePropagation()}
 const field=view.parentElement
 field.addEventListener('pointerdown',e=>{
  if(!f.study||e.target!==view&&e.target!==field)return
  // The first finger decides whether this gesture orbits the camera
  // or lifts tissue. Crossing the sample with a pinch cannot grab it.
  if(orbitPointers.size||!f.study.down(e)){
   // Landscape tablets can have wide gutters around the portrait
   // canvas. A second finger there still belongs to the active turn.
   if(e.target===field)view.onpointerdown(e)
   return
  }
  view.setPointerCapture(e.pointerId);handled(e)
 },true)
 view.addEventListener('pointermove',e=>{if(f.study?.move(e))handled(e)},true)
 for(const type of ['pointerup','pointercancel','lostpointercapture']){
  view.addEventListener(type,e=>{if(f.study?.end(type==='pointerup',e.pointerId))handled(e)},true)
 }
 field.addEventListener('wheel',e=>{
  if(!f.study||e.target!==view&&e.target!==field)return
  if(f.study.wheel(e))handled(e)
  else if(e.target===field)view.onwheel(e)
 },{capture:true,passive:false})
}
