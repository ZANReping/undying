// node tests/continuity.cjs --jewel-drag
// Exercise fitted and dropped items through the live skin and room solvers.
var renderArea={clientWidth:390},say=()=>{},log=()=>{},save=()=>{},sfx=()=>{}
{
 avatar=a
 const {ward,patient,waste,controls:C}=a,{props,station}=ward
 const J=patient.jewels,V=THREE.Vector3
 Object.assign(s,{motion:true,pain:0,outfit:'gym',selected:8,softness:100,roomHidden:{},
  clinic:{recycler:true},loose:{},footwear:barePair(),physicsSleep:true})
 readHeadwear();readCloset();readSalon();readLacquer();readDressing()
 station.sync();resetCarrier();rebuildRig(true)
 let time=1600
 function render(ticks=0){
  for(let i=0;i<ticks;i++)simulate(true)
  a.render(time+=36);a.scene.updateMatrixWorld(true)
 }
 function wear(styles){
  s.jewels={}
  for(const [key,style] of Object.entries(styles))s.jewels[key]=jewelValue(style,{tone:'#ce8dd5'})
  render(2)
 }
 function begin(key){
  const item=J.worn.get(key)
  assert(item.group.visible,key)
  const point=item.center.clone().addScaledVector(item.normal,item.surface[25])
  assert(J.begin(item,point,item.normal.clone().negate(),item.axis,.24))
  return J.held
 }
 function move(guide,position,sideways=0){
  const v=guide.guide.clone().multiplyScalar(position).addScaledVector(guide.across,sideways)
  v.y*=-1;J.move(v)
 }
 render(8)
 const size=props.list.length
 const keys=Object.entries(jewelSlots)
 for(let k=0;k<4;k++){
  const designs=Object.fromEntries(keys.map(([key,{kind}])=>[key,Object.keys(jewelStyles).filter(id=>jewelStyles[id].kind===kind)[k]]))
  wear(designs)
  assert.equal(waste.numberReady(true),0)
  for(const [key] of keys){
   const guide=begin(key),row=guide.item
   move(guide,guide.span*.24,5)
   assert.equal(J.held.value.height,74)
   assert(J.held.value.turn&&!J.held.ready)
   J.finish(false,true)
   assert.equal(s.jewels[key].height,74)
   assert.equal(s.jewels[key].tone,'#ce8dd5')
   const sideways=begin(key)
   move(sideways,0,70);move(sideways,0,115)
   assert(!sideways.ready&&sideways.value.height===74)
   J.finish(true)
   const edge=begin(key)
   // One anomalous event, even over a stop, cannot detach an item.
   move(edge,edge.span+edge.slack*3);assert(!edge.ready)
   J.finish(false,true)
   assert.equal(s.jewels[key].height,100)
   const end=begin(key)
   move(end,end.slack*.5);move(end,end.slack*1.18)
   assert(end.ready&&!J.loose.size)
   move(end,-.23*end.span);assert(!end.ready)
   J.finish(false,true)
   assert.equal(s.jewels[key].height,77)
   assert.equal(J.worn.get(key),row)
  }
  render()
  for(const [key] of keys){
   const row=J.worn.get(key)
   assert(row.group.visible&&row.contact.hits>=5&&row.turn===s.jewels[key].turn,key)
   assert(row.surface.every(x=>x>0&&Number.isFinite(x)))
   const hand=begin(key)
   move(hand,-hand.span-.4*hand.slack)
   move(hand,-hand.span-1.16*hand.slack)
   assert(hand.ready)
   const p=J.finish(false,true)
   assert(p&&!p.held&&p.volumes.length>=8&&p.kind==='jewel')
   assert(!s.jewels[key]&&!J.worn.has(key))
   assert(p.group.parent===ward.room&&p.pos.toArray().every(Number.isFinite))
   assert.equal(p.jewelRow.tone,'#ce8dd5')
  }
  assert.equal(J.loose.size,keys.length)
  assert.equal(waste.numberReady(true),keys.length)
  assert.equal(waste.numberReady(),0)
  J.clear()
  assert.equal(props.list.length,size)
  assert.equal(Object.keys(s.floorJewels).length,0)
 }
 console.log('PASS slide, rotate, cancel, both stops, deliberate removal across all designs and mounts')
 const styles={thigh5:'garter',wrist2:'bracelet',ring13:'haloRing',neck0:'pearlChoker',ankle6:'ankleCord',thigh6:'rosie'}
 wear(styles)
 const grip=begin('thigh5'),start=grip.item.center.clone()
 move(grip,.23*grip.span);render()
 assert(grip.item.center.distanceTo(start)>3)
 const first=J.detach(true)
 assert(first.held&&props.held===first&&first.grasp.distanceTo(grip.local)<.0001)
 assert(!waste.sendAll(true),'collected a held item')
 props.release(false);first.pos.set(-80,556,127);props.sync(first)
 for(let i=0;i<10;i++)props.tick()
 assert(first.pos.z<125&&first.velocity.z<0)
 for(let i=0;i<115;i++)props.tick()
 assert(first.z0>wardFloorZ-2&&first.pos.z<0)
 assert(s.floorJewels['thigh5-garter'].pose.every(Number.isFinite))
 const previous=cleanJewels(s.jewels)
 dialog.open=true
 delete s.jewels.wrist2
 J.restore();J.pose(time+=36,false)
 assert.equal(J.loose.size,1)
 s.jewels=cleanJewels(previous);J.restore();J.pose(time+=36,false)
 dialog.open=false;J.fromCloset(previous)
 assert.equal(J.loose.size,1,'cancelled fitting created a duplicate')
 delete s.jewels.wrist2;delete s.jewels.neck0;delete s.jewels.ring13
 J.fromCloset(previous);render()
 assert.equal(J.loose.size,4)
 // Restoring a save reconciles the loose inventory with the clothing.
 const restore=JSON.parse(JSON.stringify(s.floorJewels))
 s.floorJewels={...restore,'ring14-haloRing':{...restore['ring13-haloRing'],slot:['ring14']},
  'neck0-cuff':{slot:'neck0',value:{style:'cuff'},pose:[0,0,0,0,0,0,1]},
  'ankle6-ankleCord':{slot:'ankle6',value:{style:'ankleCord'},pose:[0,0,0,0,0,0,1]}}
 readDressing();assert.deepEqual(s.floorJewels,restore)
 render()
 assert.equal(props.list.length,size+4)
 const old=J.loose.get('ring13-haloRing'),at=old.pos.clone()
 assert.equal(waste.sendAll(true),4)
 assert(!waste.sendAll(true)&&waste.pending.size===4)
 waste.tick(time+=35)
 assert.equal(waste.takeBack(true),4)
 assert(old.pos.distanceTo(at)<.001&&!s.binLoads&&!waste.pending.size)
 assert.equal(waste.sendAll(true),4)
 waste.tick(time+=35)
 s.jewels.ring13=previous.ring13;render()
 assert(!J.loose.has('ring13-haloRing')&&J.worn.has('ring13'))
 assert(!waste.pending.has('p-'+old.key)&&!s.binLoads?.[old.key]&&!s.dissolving?.['p-'+old.key])
 for(let k=0;k<52;k++)waste.tick(time+=250)
 assert(!s.binLoads&&!waste.pending.size&&!J.loose.size&&!Object.keys(s.floorJewels).length)
 assert.deepEqual(Object.keys(s.jewels).sort(),['ankle6','ring13','thigh6'])
 assert.equal(props.list.length,size)
 console.log('PASS physical drop, wardrobe rollback, save/reload, batch and individual returns, disposal')
 // Real input and scene raycasts, in the game's 627-unit virtual square.
 globalThis.window={addEventListener(){}}
 document.addEventListener=()=>{}
 globalThis.reticle={style:{},firstElementChild:{},classList:{toggle(){}}}
 globalThis.actions={handles:{current:null},gripAt:()=>false,cancel(){},leave(){}}
 globalThis.point=e=>[e.clientX,e.clientY]
 globalThis.roomFrame={width:390,height:844,left:0,top:0,span:390,stretch:1.2,
  x0:0,x1:627,y0:0,y1:1357,contains:()=>true,view(c){return c}}
 Object.assign(target,{style:{},setPointerCapture(){}})
 s.faceFolded=true;dragMode=true;C.install()
 const touch=(kind,[clientX,clientY],pointerId=1)=>target['onpointer'+kind]({
  pointerId,clientX,clientY,type:'pointer'+kind,pointerType:'touch',button:0,isPrimary:pointerId===1,preventDefault(){}
 })
 const project=v=>{
  const p=v.project(C.camera)
  return [313.5*(1+p.x),313.5*(1-p.y)]
 }
 function focus(row,distance=365){
  C.reset(true)
  C.state.center.copy(row.group.getWorldPosition(new V()))
  C.state.distance=distance;C.place()
 }
 function hit(item){
  const row=item.jewelRow||item
  focus(row)
  const p=new V()
  for(let i=0;i<25;i++){
   const t=i*2*Math.PI/25,r=row.surface[25+i]
   p.set(Math.sin(t)*r,0,Math.cos(t)*r).applyMatrix4(row.group.matrixWorld)
   const xy=project(p)
   const q=C.hit(...xy,true)
   if(q?.item===item)return xy
  }
  assert.fail('no accurate hit on '+item.key)
 }
 function screen(guide,x,y,dist,cross=0){
  const v=guide.guide.clone().multiplyScalar(dist).addScaledVector(guide.across,cross)
  v.y*=-1
  v.applyQuaternion(C.camera.quaternion.clone().invert())
  const k=627/(target.clientWidth*guide.pixel)
  return [x+v.x*k,y-v.y*k]
 }
 wear(styles)
 for(const key of Object.keys(styles)){
  const row=J.worn.get(key)
  const point=hit(row)
  assert.notEqual(C.hit(...point,false)?.item,row,'tool consumed by decoration')
  touch('down',point);assert(C.carrying===row&&J.held,key)
  const p=screen(J.held,...point,J.held.span*.27,6*J.held.pixel)
  touch('move',p);touch('up',p)
  assert(!C.carrying&&!J.held&&s.jewels[key].height===77&&s.jewels[key].turn,key)
  render()
  const old=s.jewels[key],again=hit(row)
  touch('down',again)
  const g=J.held
  touch('move',screen(g,...again,g.span+g.slack*.4))
  touch('move',screen(g,...again,g.span+g.slack*1.5))
  assert(g.ready&&reticle.firstElementChild.textContent.includes('松手摘下'))
  touch('cancel',again)
  assert.equal(s.jewels[key],old)
  assert(!J.held&&!J.loose.size)
 }
 const main=J.worn.get('thigh5'),on=hit(main)
 touch('down',on)
 assert(C.canPin()&&C.pinDrag()&&!J.held&&!C.carrying)
 assert.equal(a.anchors.rows[0].data.kind,'jewel')
 render(3)
 const press=hit(main)
 touch('down',press)
 assert(C.unclasp()&&props.held===C.carrying&&props.held.kind==='jewel')
 const free=props.held
 assert(!C.unclasp()&&!s.jewels.thigh5&&!J.held)
 render(2)
 assert.equal(a.anchors.rows[0].obj,free)
 a.anchors.clear()
 touch('move',[press[0]+65,press[1]-8]);touch('up',press)
 assert(!props.held&&waste.numberReady(true)===1)
 render(3)
 const drop=hit(free)
 touch('down',drop);assert(props.held===free)
 touch('up',drop)
 const ring=J.worn.get('ring13'),ringAt=hit(ring)
 // Pick several CSS pixels off the thin metal. A regular tool ray
 // misses, but a finger can still grab a visible point on the band.
 const pad=627/target.clientWidth
 let close
 for(let i=0;i<16&&!close;i++){
  const a=i*Math.PI/8,x=ringAt[0]+pad*5*Math.cos(a),y=ringAt[1]+pad*5*Math.sin(a)
  if(C.hit(x,y,true)?.item)continue
  const near=J.near(x,y,C.camera,pad*9)
  if(near?.item===ring&&C.hit(near.x,near.y,true)?.item===ring)close=[x,y]
 }
 assert(close)
 touch('down',close);assert(C.carrying===ring&&J.held)
 touch('cancel',close);assert(!J.held&&s.jewels.ring13)
 touch('down',ringAt)
 const guide=J.held
 touch('move',screen(guide,...ringAt,guide.span*.3+.6*guide.slack))
 const far=screen(guide,...ringAt,guide.span*.3+1.3*guide.slack)
 touch('move',far);touch('up',far)
 assert(!s.jewels.ring13&&J.loose.size===2&&waste.numberReady(true)===2)
 J.clear()
 console.log('PASS touch projection, release vs cancellation, worn and free picks, fixed grip migration')

 // The wardrobe uses an orthographic close-up with its own yaw. Moving
 // the selected band must not rotate the camera or unfasten the clasp.
 wear({thigh5:'garter',thigh6:'rosie'})
 const slot='thigh5',original=s.jewels[slot],other=s.jewels.thigh6
 const row=J.worn.get(slot)
 const {span,basis,center}=J.focus(slot,true)
 const cam=new THREE.OrthographicCamera(-span/2,span/2,span/2,-span/2,1,3000)
 const origin=new V(center.x,-center.y,center.z)
 cam.position.set(0,0,950).applyQuaternion(basis).add(origin)
 cam.quaternion.copy(basis)
 cam.updateProjectionMatrix();cam.updateMatrixWorld()
 const canvas={jewelCamera:cam,jewelSlot:slot,pose:{yaw:0,roll:0,pitch:0},style:{},
  getBoundingClientRect(){return {width:310,height:310,left:0,top:0}},setPointerCapture(){}}
 const keypoint=()=>{
  const p=new V(0,0,row.surface[25]+.4).applyMatrix4(row.group.matrixWorld).project(cam)
  return {clientX:155*(1+p.x),clientY:155*(1-p.y),pointerId:1}
 }
 let preview,commits=0
 const edit=jewelInspection(canvas,value=>assert.equal(value.id,5),v=>preview=v,abort=>{if(!abort)commits++})
 inspectionInput(canvas,canvas.pose,()=>{},edit)
 const startAt=keypoint()
 canvas.onpointerdown(startAt)
 assert(J.held?.fitting)
 canvas.onpointermove({...startAt,clientX:startAt.clientX+32,clientY:startAt.clientY+165})
 assert(preview.height===100&&preview.turn>0&&!J.held.ready&&!J.held.pull)
 canvas.onpointercancel({...startAt,type:'pointercancel'})
 assert(!J.held&&s.jewels[slot]===original&&!commits)
 canvas.onpointerdown(startAt)
 canvas.onpointermove({...startAt,clientX:startAt.clientX+22,clientY:startAt.clientY-30})
 canvas.onpointerup({...startAt,type:'pointerup'})
 assert(s.jewels[slot].height<50&&s.jewels[slot].turn>0&&!J.loose.size&&commits===1)
 assert.equal(s.jewels.thigh6,other)
 assert(!canvas.pose.yaw&&!canvas.pose.roll&&!canvas.pose.pitch)
 console.log('PASS wardrobe drag and cancellation without moving the other band or camera')

 // One clothing batch can contain every mount, two hats and two pairs
 // of footwear. Resting jewellery must also stop waking the room.
 const pair=barePair()
 Object.assign(pair[0],{shoe:'loafers',sock:'slouch'});Object.assign(pair[1],{shoe:'heels',sock:'short'})
 s.headwear={owned:['round','beret','black'],worn:['black'],dropped:{
  round:[502,18,0,0,0,0,1],beret:[549,181,0,0,0,0,1]}}
 readHeadwear();a.headwear.sync()
 s.footwear=pair;render()
 s.footwear=barePair();patient.footwear.loose.fromCloset(pair);render()
 wear(Object.fromEntries(keys.map(([key,{kind}],i)=>[key,Object.keys(jewelStyles).filter(id=>jewelStyles[id].kind===kind)[i%4]])))
 const worn=cleanJewels(s.jewels)
 s.jewels={};J.fromCloset(worn);render()
 const tick=n=>{for(let i=0;i<n;i++){props.tick();waste.tick(time+=17)}}
 tick(270)
 assert.equal(J.loose.size,keys.length)
 assert([...J.loose.values()].every(p=>p.sleep),'idle jewellery still moving')
 const total=keys.length+6
 assert.equal(waste.sendAll(true),total)
 tick(60)
 assert.equal(waste.pending.size,total)
 assert.equal(waste.takeBack(true),total)
 tick(8)
 assert.equal(waste.sendAll(true),total)
 tick(Math.ceil(waste.duration/17)+24)
 assert(!waste.pending.size&&!J.loose.size&&!waste.numberReady(true)&&!a.headwear.loose.size)
 assert.deepEqual(s.headwear.worn,['black'])
 console.log('PASS mixed clothing disposal and retrieval, idle contacts and worn item exclusion')
}
