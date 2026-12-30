// node tests/continuity.cjs --pin-sock
// Pick through the real room occlusion pass, then drive the fine grip
// used by the pointer, two-finger and keyboard control paths.
{
 avatar=a
 Object.assign(globalThis,{reticle:{style:{}},renderArea:{clientWidth:627},sfx:()=>{}})
 Object.assign(s,{selected:12,footwear:barePair(),motion:true})
 const {loose}=a.patient.footwear,{props}=a.ward,{controls}=a
 const handles=createHandles(()=>{}),V=THREE.Vector3
 const tick=n=>{while(n--)props.tick()}
 const aim=(x,y,z)=>{
  Object.assign(controls.state,{turn:0,tilt:0,roll:0,distance:178})
  controls.state.center.set(x,-y,z)
  controls.place()
  a.scene.updateMatrixWorld(true)
 }
 for(let i=0;i<12;i++)simulate()
 a.render(1430)
 for(const [j,key] of ['long','liner','fishnet','slouch'].entries()){
  const id=5+j%2,style=footStyle({sock:key,sockTone:1,top:394,thickness:40})
  const p=loose.drop({kind:'sock',key,id,style,holes:j===2?[[-33,.2,7,.1]]:[]})
  const {item}=loose.live.get(p.key),P=item.pos
  p.pos.set(-154,754,wardFloorZ+15);p.q.identity();props.sync(p);p.savePose()
  tick(130)
  assert(p.sleep,'failed to settle '+key)
  const col=3*(sockColumns+1),tip=P.length-3
  const world=k=>{const pt=new V().fromArray(P,k).applyQuaternion(p.q).add(p.pos);pt.y=-pt.y;return pt}
  const pick=world(Math.floor(tip/col*(j===0?.11:j===2?.91:.51))*col+3*4)
  aim(pick.x,-pick.y,pick.z)
  const x=313.5,y=313.5
  const q=controls.hit(x,y,true)
  assert(q?.patch===item.mesh&&q.triangle,'unselectable '+key)
  dragMode=true;assert.equal(controls.hit(x,y,true)?.item,p);dragMode=false
  assert(handles.start(x,y,q,{pointerType:'touch'}))
  handles.finish(false)
  assert(!props.held&&p.sleep,'tap disturbed the cloth')
  assert(handles.start(x,y,q,{pointerType:j%2?'mouse':'touch'}))
  const h=handles.current
  assert.equal(h.op.kind,'knit')
  const follow=()=>loose.followPinch(h,new V())
  assert(follow().distanceTo(q.world)<.001,'initial pick shifted')
  const distal=j===2?0:tip,rest=world(distal)
  const now=h.start+94
  handles.move(now,x+6/h.scale,y)
  tick(5)
  assert.equal(props.held,p)
  assert.equal(handles.tension(),0)
  const near=follow().x-q.world.x,tail=world(distal).x-rest.x
  console.log(key,'short pull',near.toFixed(2),'tail',tail.toFixed(2))
  assert(near>4&&tail<near*.76,'no local compliance')
  handles.move(now+35,x+39/h.scale,y+11/h.scale)
  handles.adjust(0,0,138,.29)
  tick(53)
  const target=h.offset.clone();target.y=-target.y
  const error=follow().distanceTo(target)
  console.log(key,'held error',error.toFixed(3),'lift',(follow().z-q.world.z).toFixed(2))

  const pins=a.anchors
  const data=pins.capture(null,null,h)
  const heldPoint=follow()
  const dist=()=>follow().distanceTo(heldPoint)
  handles.finish(true)
  assert(pins.attach(data))
  for(const n of [1,7,24,52,110]){tick(n);assert(dist()<.05)}
  assert(p.sleep)
  pins.clear()
  tick(166)
  assert(p.sleep&&dist()>100)
  console.log('OK',key,'suspended stitch and release')
 }
}
