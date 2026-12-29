// node tests/continuity.cjs --passive-load
// Drive real pose transitions, contact volumes and the rendered scan.
// None of these scenarios teleports a limb to its final pose.
{
 const U=a.controls.postures,V=THREE.Vector3,up=new V(0,0,1)
 const d=trunk.upper,P=position.array,R=a.patient.sections.regionAt
 let t=1650,tick=0
 function run(n){
  for(let i=0;i<n;i++){
   simulate()
   if(++tick%15===0)a.render(t+=120)
  }
 }
 function start(kind,floor=false,mirror=false,outfit='gym'){
  U.release()
  Object.assign(s,{outfit,marks:[],health:100,mind:100,coma:false,pain:0,loose:{},
   footwear:barePair(),motion:true,roomHidden:{bed:floor}})
  markRevision++;a.ward.syncEquipment()
  for(const id of ids)delete rig[id]
  resetCarrier();rebuildRig(true);a.render(t+=80)
  assert.equal(bedPresent(),!floor)
  assert(U.start(kind,mirror))
  const h=U.active
  run(h.steps+65)
  a.render(t+=80)
  assert.equal(U.active,h)
  assert.equal(h.tone,1)
  assert(h.links.every(l=>l.effort<.033),'unbounded joint torque')
  return h
 }
 function joint(id,i){
  const n=rig[id].main.nodes[i]
  return new V(n.x,n.y,nodeHeight(id,n))
 }
 function pelvis(){return bodyPoint(new V(),d,314,278,-3)}
 function palms(h){
  for(const id of [1,2]){
   const c=rig[id].main,e=c.edges[2],hand=joint(id,3).sub(joint(id,2)).normalize()
   const down=Math.hypot(hand.x,hand.y)*Math.cos(e.roll+(e.mount||0))
   const bend=e.digits.flatMap(row=>row.map(n=>n.bend))
   assert(bend.every(Number.isFinite))
   const lap=h.kind==='seiza'||h.kind==='duck'||h.kind==='cross'&&id===(h.mirror?2:1)
   if(lap){
    assert(down>.57,h.kind+' palm turned away from thigh '+id+' '+down)
    assert(Math.min(...bend)>-.44&&Math.max(...bend)<.84,h.kind+' locked finger '+id+' '+bend)
   }else if(h.kind!=='cross'){
    const inward=hand.clone().applyAxisAngle(up,-h.site.turn)
    assert(inward.z<-.8,h.kind+' hand not hanging')
    const curl=e.digits.slice(0,4).map(row=>row[1].bend)
    assert(curl[3]>curl[0]+.013&&curl[0]>.035,'no relaxed finger cascade '+curl)
   }
  }
 }
 function unloaded(h,death){
  const before=pelvis(),{site,kind,mirror}=h
  palms(h)
  if(death)s.health=0
  else U.release()
  run(1)
  assert(!U.active&&h.links.every(l=>!l.c.guide),'pose still bound after release')
  run(219)
  const hips=pelvis(),height=hips.z-site.z
  const a=joint(5,1),b=joint(6,1)
  const ankles=joint(5,2).distanceTo(joint(6,2))
  console.log(kind,death?'zero health':'relaxed','hip',height.toFixed(1),'ankle span',ankles.toFixed(1))
  assert(hips.distanceTo(before)<13,kind+' trunk sank onto legs')
  if(kind==='seiza'||kind==='duck'){
   assert(a.distanceTo(b)<88,'knees spread under gravity')
   assert(kind==='seiza'?height>45&&ankles<98:height>19&&ankles>120&&ankles<185,'lost folded support')
  }else if(kind==='cross'){
   // Mirroring changes the upper knee. In either orientation the
   // right knee must still be to the left knee's opposite side.
   const delta=a.sub(b).applyAxisAngle(up,-site.turn)
   assert((mirror?-delta.z:delta.z)>24&&delta.x>2,'lost thigh contact order '+delta.toArray())
  }else assert(height>(kind==='stand'?243:113),'lost column load')
 }
 unloaded(start('seiza'),true)
 unloaded(start('duck',true,true),false)
 unloaded(start('kneel'),true)
 unloaded(start('stand',true),false)
 unloaded(start('cross',false,true),true)
 // Cloth lies across the thighs even when the torso is vertical.
 for(const kind of ['seiza','duck','cross']){
  const h=start(kind,true,true,'sailor')
  run(48);palms(h)
 }
 // Move in the air on a single grip. Torques may hold joint angles,
 // but a floating limb cannot supply an external reaction force.
 function carry(dx,dz,steps){
  const p=bodyPoint(new V(),d,314,237,0)
  grab={n:d,c:spine,spatial:true,x:d.x+dx,y:d.y+5,startX:d.x,startY:d.y,
   zero:d.z,roll:0,height:d.z+dz,world:new V(p.x,-p.y,p.z)}
  run(steps)
  grab=null
 }
 const h=start('seiza'),home=pelvis()
 carry(21,70,30)
 const high=pelvis()
 assert(high.z>home.z+56)
 const v=d.vz
 run(1)
 assert.equal(U.active,h)
 assert(!d.frame.support&&Math.abs(d.vz-fallSpeed(v))<.02,'unsupported motor lifted trunk')
 run(120)
 const delta=pelvis().sub(home)
 assert(delta.x>15&&Math.abs(delta.z)<13,'world-space snap after carrying '+delta.toArray())
 console.log('carried',delta.toArray().map(n=>n.toFixed(1)))
 // Remove the support after settling. Previously sampled soles may
 // not carry weight once the floor has changed.
 U.release();s.roomHidden.bed=true;a.ward.syncEquipment()
 run(16)
 assert(pelvis().z<home.z-35,'ghost support after hiding bed')
 // Fall to a second level, away from carts. A damper using global
 // velocity can fold both knees up, leaving the load on the toes.
 const transfer=start('seiza')
 const origin=pelvis()
 s.roomHidden={iv:true,supply:true,monitor:true,chart:true}
 a.ward.syncEquipment()
 carry(265,104,58)
 run(130)
 const foot=pelvis()
 assert(U.active===transfer&&foot.x>origin.x+235,'replayed pose path across decks')
 assert(foot.z-wardFloorZ>45&&foot.z-wardFloorZ<79,'missed floor')
 const knees=[5,6].map(id=>joint(id,1).z-wardFloorZ)
 console.log('lower deck knee heights',knees.map(v=>v.toFixed(1)))
 assert(knees.every(h=>h>12&&h<45),'knees rose in free fall '+knees)
 // Measure gravity-driven rolling from rest, with no manual impulses.
 for(const floor of [false,true]){
  const h=start(floor?'duck':'seiza',floor)
  const initial=headPose(),p=new V(initial.x,initial.y,initial.z)
  s.marks=[{id:0,p:0,neck:true,cut:true,y:neckLine,x:314,r:11.8}]
  markRevision++;rebuildRig()
  let peak=0
  for(let j=0;j<238;j++){
   run(1)
   peak=Math.max(peak,spine.head.frame.omega.length())
  }
  assert(!U.active)
  const end=headPose(),travel=Math.hypot(p.x-end.x,p.y-end.y)
  const base=belowBed(end.x,end.y,end.z)?wardFloorZ:mattressZ
  const low=neckJoint.volume.z0-base
  console.log(floor?'floor':'bed','head travel',travel.toFixed(1),'rotation',peak.toFixed(3),'clearance',low.toFixed(2))
  assert(peak>.012&&travel>48&&end.z<p.z-125,'head balanced on cut or hair')
  assert(low> -2&&low<4,'skull missed support')
  a.render(t+=80)
  let hair=0,depth=0
  for(let j=0;j<a.patient.scanned;j++)if(R[j]===0&&a.patient.locks.field[j]>.2){
   const k=j*3,z=P[k+2]
   const surface=belowBed(P[k],P[k+1],z)?wardFloorZ:mattressZ
   depth=Math.max(depth,surface-z);hair++
  }
  assert(hair>10000&&depth<1.1,'hair penetrated surface '+depth)
  assert(pelvis().z>h.site.z+18,'torso lost seat')
 }
 // Release during translation, before any impact can apply torque.
 const moving=start('kneel',true)
 d.vx=2.75;d.vy=-1.25;d.vz=-2;d.frame.omega.set(0,0,0)
 s.marks=[{id:0,p:0,neck:true,cut:true,y:neckLine,x:314,r:11.8}]
 markRevision++;rebuildRig()
 const n=spine.head
 assert(Math.abs(n.x-n.px-2.75)<.01&&Math.abs(n.y-n.py+1.25)<.01&&n.vz===-2,'lost head momentum')
 assert(!U.active&&n.z>moving.site.z+200)
 console.log('OK passive support, palms, finite torques, carrying and loose head')
}
