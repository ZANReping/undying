// node tests/continuity.cjs --tape
{
 Object.assign(s,{motion:true,pain:0,detail:true,loose:{},bonds:[],footwear:barePair()})
 const V=THREE.Vector3,T=THREE,{props}=a.ward
 const points=makeTouchPoints(T,a.model,a.patient,a.loose,a.ward)
 const bonds=makeBonds(T,a.model,a.patient,a.loose,props,points)
 const block=(name,x,y,z)=>{
  const g=new T.Group()
  g.position.set(x,y,z)
  return props.add(name,name,g,{kind:'supply',mass:.72,shapes:[{size:[10,10,10],round:1}]})
 }
 const tick=()=>{bonds.step();props.tick();bonds.pose(false)}
 const attach=(left,right,strength)=>{
  bonds.put(14,{item:left,world:new V(left.pos.x+5,-left.pos.y,left.pos.z)},{strength})
  bonds.pose(false)
  let row=bonds.pins.at(-1)
  assert(!row.b)
  right.pos.copy(left.pos).add(new V(10.58,0,0))
  props.sync(right);bonds.pose(false)
  assert(row.active&&row.b.obj===right)
  return row
 }
 function pull(strength,fixed){
  const left=block('start',-130,790,115),right=block('stop',-80,790,115)
  if(fixed)props.fixed(left,true)
  let row=attach(left,right,strength)
  const old=left.pos.clone(),start=right.pos.clone()
  props.begin(right,start)
  let gap=0,after=0,speed=0,max=0
  for(let i=0;i<35;i++){
   props.move(start.x+Math.min(106,i*6),start.y,start.z+Math.min(50,i*3.5))
   tick()
   gap=Math.max(gap,row.a.pos.distanceTo(row.b.pos))
   if(i===5)after=left.pos.distanceTo(old)
   max=Math.max(max,Math.abs(right.velocity.z),Math.abs(left.velocity.z))
  }
  const travel=left.pos.distanceTo(old),stretch=row.a.pos.distanceTo(row.b.pos)
  props.release()
  for(let j=0;j<11;j++){
   tick()
   speed=Math.max(speed,Math.abs(left.velocity.x),Math.abs(right.velocity.x))
  }
  console.log('pull',strength,fixed,{gap,after,travel,stretch,speed,max})
  assert(gap<(strength>80?3:8)&&speed<2.6)
  if(fixed)assert(travel===0&&right.pos.distanceTo(start)<5)
  else assert(after>5&&travel>94)
  s.bonds=JSON.parse(JSON.stringify(s.bonds));bonds.pose(false)
  row=bonds.pins[0]
  assert(row.active&&row.b.obj===right)
  const edit=bonds.detach(row)
  props.begin(right,right.pos.clone())
  props.move(20,810,184)
  for(let i=0;i<6;i++)tick()
  assert(row.a.pos.distanceTo(right.pos)>23)
  props.release();bonds.reattach(edit);bonds.pose(false)
  assert(bonds.pins[0]?.active&&bonds.undo(14))
  props.remove(left);props.remove(right)
  return gap
 }
 const hard=pull(96,true),soft=pull(12,true)
 assert(hard<soft*.74,'adjustment has no effect')
 pull(96,false);pull(12,false)
 // Drag the held side of a real skin-to-prop bond, then drive the
 // articulated side against a fixed object. Neither direction bypasses
 // the glue merely because the grip is kinematic.
 let time=1000
 const render=()=>{simulate();a.render(time+=1000/60)}
 for(let i=0;i<10;i++)simulate()
 a.render(time)
 const q=points.closest(new V(244,257,18),18,r=>r===1,true)
 bonds.put(14,q,{strength:94});bonds.pose(false)
 const row=bonds.pins[0],base=row.a.pos.clone()
 const o=block('tab',base.x-5.62,base.y,base.z)
 props.sync(o);bonds.pose(false)
 assert(row.b?.obj===o&&row.active)
 const start=o.pos.clone()
 props.begin(o,start)
 let gap=0
 for(let i=0;i<20;i++){
  props.move(start.x-3.8*i,start.y,start.z+2.9*i)
  render()
  gap=Math.max(gap,row.a.pos.distanceTo(row.b.pos))
 }
 const motion=row.a.pos.distanceTo(base)
 console.log('arm and tab',motion,gap,row.stretch)
 assert(motion>15&&gap<15)
 props.release();props.fixed(o,true)
 const c=rig[1].main,e=c.edges.at(-1),n=e.a
 const p=new V(n.x,-n.y,nodeHeight(1,n))
 a.controls.beginGrip({edge:e,c,n,k:0,world:p},313,313,3)
 grab.x+=110;grab.height+=76
 gap=0
 for(let i=0;i<18;i++){
  render();gap=Math.max(gap,row.a.pos.distanceTo(row.b.pos))
 }
 grab=null
 const at=row.a.pos.clone()
 render()
 console.log('held wrist against fixed tab',gap,row.stretch,at.distanceTo(row.a.pos))
 assert(gap<13&&at.distanceTo(row.a.pos)<5)
 assert(bonds.undo(14));props.remove(o)
 // Suspended objects use an instantaneous pointer target. Verify a
 // single large event and that transport suspends both ends together.
 const left=block('loose-anchor',-180,742,94)
 props.fixed(left,true)
 bonds.put(14,{item:left,world:new V(-175,-742,94)},{strength:96})
 bonds.pose(false)
 s.loose={leftEye:{point:[-167,742,94],rotation:[0,0,0,1]}}
 const {loose}=a
 loose.hydrate()
 const item=loose.pieces.get('leftEye')
 item.p.x=-174.4+item.radius
 const itemAt=item.p.clone()
 const op={kind:'part',part:item.part,loose:item}
 bonds.pose(false)
 const tape=bonds.pins[0]
 assert(tape.active&&tape.b.obj===item)
 bonds.step()
 const far=new V(186,0,90),offset=new V()
 loose.begin(op)
 loose.move(op,far,0,1,1,offset)
 assert(item.p.distanceTo(itemAt)<2)
 s.binLoads={[left.key]:{}};bonds.pose(false);bonds.step()
 loose.move(op,far,0,1,1,offset)
 assert(item.p.distanceTo(itemAt)>145)
 delete s.binLoads[left.key];bonds.pose(false);bonds.step()
 loose.move(op,far,0,1,1,offset)
 assert(item.p.distanceTo(itemAt)<2)
 loose.release(false)
 assert(bonds.undo(14));props.remove(left)
 console.log('OK tape limit, entrainment, release damping, reload and undo')
}
