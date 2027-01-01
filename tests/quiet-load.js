// node tests/continuity.cjs --quiet-load
// Drop beside the equipment cart. A shin can catch the flat notepad,
// or swing onto the hip limit. Neither should drive an endless solve.
{
 const props=a.ward.props,step=1000/60,d=trunk.upper
 Object.assign(s,{outfit:'gym',motion:true,pain:0,far:true})
 markRevision++;rebuildRig()
 for(let i=0;i<24;i++)simulate()
 let time=1500
 a.render(time)
 Object.assign(d,{x:335,y:66,z:12})
 d.frame.released=true;refreshFrame(d)
 for(let i=0;i<80;i++){simulate();simulate();a.render(time+=2*step)}
 assert(d.z< -120&&d.frame.grounded)
 avatar=a
 faceState.started=-1e4;faceState.next=Infinity
 simulation.lag=0;simulation.last=time
 function frame(){
  const quiet=restIsland.still&&restIsland.quiet>=8&&!props.moving
  a.cadence(step,{quiet,cool:quiet})
  advance(time+=step+.0001)
  a.render(time)
 }
 const note=props.items.get('notes'),vial=props.items.get('vial0'),pt=vial.pos.clone()
 const report=[]
 for(let pass=0;pass<2;pass++){
  if(pass)props.begin(vial,pt)
  let asleep=0,still=0,uploads=0,reach=0,quiet=0
  for(let i=0;i<195;i++){
   if(pass){
    gaze.x=.8*Math.sin((i+195)*.043)
    props.move(pt.x+44*gaze.x,pt.y+16*Math.sin((i%65)*.069),pt.z+54)
   }
   const version=position.version
   frame()
   if(restIsland.asleep)assert(restIsland.still,'distant drag froze an unsettled limb')
   asleep+=+restIsland.asleep;quiet+=+restIsland.still
   still+=+note.sleep;uploads+=+(position.version!==version)
   reach=Math.max(reach,vial.pos.distanceTo(pt))
   assert.equal(simulation.steps,1)
   for(const c of simulation.dynamic)for(const n of c.nodes)
    assert(Number.isFinite(n.x+n.y+nodeHeight(c.id,n)))
  }
  report.push({asleep,quiet,still,uploads})
  if(pass)assert(reach>35,'the held prop must still move at display cadence')
  assert(quiet>120&&asleep>95&&still>90,'a stationary contact kept the character awake '+JSON.stringify(report))
  assert(uploads<128,'an independent prop forced a full mesh upload every frame')
 }
 props.release()
 // Even a light ambient contact must release on an explicit grip.
 props.begin(note,note.pos.clone())
 assert(!note.sleep&&props.active.has(note))
 const goal=note.pos.clone()
 props.move(goal.x,goal.y,goal.z+40)
 for(let i=0;i<15;i++)frame()
 assert(note.pos.distanceTo(goal)>3)
 props.release()
 // A sleeping leg is supported by the cart, not pinned in space.
 // Removing the cart must invalidate the rest island on the next tick.
 const ankle=rig[5].main.nodes[2]
 for(let i=0;i<90&&!restIsland.asleep;i++)frame()
 const high=nodeHeight(5,ankle)
 assert(restIsland.asleep&&high>wardFloorZ+100,'expected a supported shin')
 s.roomHidden={...s.roomHidden,chart:true}
 a.ward.syncEquipment()
 frame()
 assert(!restIsland.asleep&&nodeHeight(5,ankle)<high,'missing support did not wake the limb')
 for(let i=0;i<85;i++)frame()
 assert(nodeHeight(5,ankle)<high-80,'leg suspended after cart removal')
 assert(position.array.every(Number.isFinite)&&normal.array.every(Number.isFinite))
 console.log('OK passive flexion, supported prop, remote motion, pickup',JSON.stringify(report))
}
