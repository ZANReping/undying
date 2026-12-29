// node tests/continuity.cjs --hinge
// Six axial drives on the same limb, followed by a full circle and
// reversal with no release. Test both sides at startup, in the real rig.
{
 const V=THREE.Vector3
 const front=new V(0,0,1)
 const axes=[new V(22,0,0),new V(-22,0,0),new V(0,25,0),
  new V(0,-25,0),new V(0,0,25),new V(0,0,-25)]
 function pt(n,id){return new V(n.x,-n.y,nodeHeight(id,n))}
 const deg=t=>(t*180/Math.PI).toFixed(2)
 for(let t=0;t<45;t++)simulate()
 for(const id of [1,2,5,6]){
  const c=rig[id].main,e=c.edges.at(-1),{a,b}=e
  let peak=0,delta=0,settled=0,step=0,late=0,lerr=0
  const angles=[]
  for(let i=0;i<=axes.length;i++){
   const h=simulation.hinge=articulation.hinge(e,front)
   const axis=()=>pt(b,id).sub(pt(a,id)).normalize()
   let changed=0
   const drive=t=>{
    const v=pt(b,id),u=pt(a,id)
    simulate()
    const speed=Math.max(pt(b,id).distanceTo(v),pt(a,id).distanceTo(u))
    const r=h.axis.angleTo(axis())
    peak=Math.max(peak,r)
    delta=Math.max(delta,pt(a,id).distanceTo(h.start))
    step=Math.max(step,speed)
    if(t>=36){
     late=Math.max(late,speed)
     changed+=r
    }
    lerr=Math.max(lerr,Math.abs(pt(a,id).distanceTo(pt(b,id))-e.len))
   }
   if(i<axes.length){
    articulation.steer(h,axes[i])
    for(let t=0;t<50;t++)drive(t)
    angles.push(changed/14)
   }else{
    for(let t=0;t<208;t++){
     const angle=Math.PI*(t<104?t:208-t)/52
     articulation.steer(h,new V(30*Math.cos(angle),18*Math.sin(angle),14*Math.sin(angle*2)))
     drive(-1)
    }
   }
   simulation.hinge=null
   for(let t=0;t<52;t++)simulate()
   settled=Math.max(settled,h.axis.angleTo(axis()))
  }
  assert(angles.every(v=>v>.033&&v<.76),'Inactive or overdriven hinge '+id)
  assert(peak<.8&&step<6.8&&delta<9,'Root drift '+id)
  assert(settled<.026&&late<.35,'Hinge jitter '+id)
  assert(lerr<.001,'Bone length changed '+id)
  console.log('OK  hinge',id,'degrees',angles.map(deg).join('/'),'peak',deg(peak),'residual',
    deg(settled),'step, drift, late, length error',...[step,delta,late,lerr].map(a=>a.toFixed(4)))
 }
}

{
 // On a loose hand or foot the levering stop is absent. Pressing
 // the proximal handle must use that piece, without a stale parent.
 const V=THREE.Vector3
 for(const id of [1,2,5,6]){
  const height=id<3?263:518
  s.marks=[{p:id,id,i:7,cut:true,...cutSite(id,height)}]
  delete rig[id];markRevision++;rebuildRig()
  const c=rig[id].parts.at(-1),e=c.edges.at(-1)
  for(const n of c.nodes){n.px=n.x+=side(id)*79;n.lift=n.prevLift=33;n.liftV=0}
  contactBounds()
  for(let i=0;i<36;i++)simulate()
  const h=simulation.hinge=articulation.hinge(e,new V(0,0,1))
  assert(!h.parent&&c.free)
  articulation.steer(h,new V(19,0,0))
  const axis=()=>new V(e.b.x-e.a.x,e.a.y-e.b.y,nodeHeight(id,e.b)-nodeHeight(id,e.a)).normalize()
  let maximum=0,late=0,angle=0
  for(let i=0;i<118;i++){
   const before=axis()
   simulate()
   const step=axis().angleTo(before)
   maximum=Math.max(maximum,step)
   if(i>76)late=Math.max(late,step)
   angle=Math.max(angle,h.axis.angleTo(axis()))
  }
  simulation.hinge=null
  assert(angle>.10&&angle<.91&&maximum<.205&&late<.018,'Loose joint instability '+id)
  console.log('OK  loose',id,'angular motion, step and late swing',angle.toFixed(4),maximum.toFixed(4),late.toFixed(4))
 }
}
