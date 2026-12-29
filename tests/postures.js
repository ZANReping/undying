// node tests/continuity.cjs --postures
// Drive the same motors as the touch panel. Sample the finished skin
// after gravity, collision, clothing, and any support corrections.
{
 const U=a.controls.postures,V=THREE.Vector3,up=new V(0,0,1)
 const R=a.patient.sections.regionAt,B=g.attributes.bindPoint.array,P=position.array,N=normal.array
 let t=1850
 function prepare(floor,outfit){
  U.release()
  Object.assign(s,{outfit,marks:[],health:100,pain:0,loose:{},footwear:barePair(),
   motion:true,roomHidden:{bed:floor}})
  markRevision++;a.ward.syncEquipment()
  for(const id of ids)delete rig[id]
  resetCarrier();rebuildRig(true);a.render(t+=70)
  assert.equal(bedPresent(),!floor)
 }
 function pose(kind,mirror=false){
  assert(U.start(kind,mirror,true),'missing supported stance: '+kind)
  const h=U.active,{site}=h,base=new V(site.x,site.y,site.z),d=trunk.upper
  const loc=p=>p.sub(base).applyAxisAngle(up,-site.turn)
  const leg=id=>rig[id].main.nodes.map(n=>loc(new V(n.x,n.y,nodeHeight(id,n))))
  for(let j=0;j<h.steps+65;j++){
   simulate()
   if(j%10===9)a.render(t+=100)
   assert.equal(U.active,h,'unexpected release in '+kind)
  }
  a.render(t+=49);a.render(t+=49)
  assert.equal(h.progress,1)
  const hip=loc(bodyPoint(new V(),d,314,278,-3))
  const right=leg(5),left=leg(6)
  const order=mirror?[left,right]:[right,left]
  if(kind==='stand'){
   assert(hip.z>250&&Math.abs(right[1].z-left[1].z)<10,'unstable upright stance')
   for(const id of [5,6]){
    const foot=rig[id].main.edges[2].foot
    assert(Math.min(...foot.gaps)<3,'floating sole '+id)
   }
  }else if(kind==='cross'){
   assert(hip.z>20&&hip.z<47,'lost seat')
   if(bedPresent())assert(site.ledge&&order[0][2].z<5&&order[1][2].z<0,'shins caught on seat')
   assert((order[0][1].x-order[1][1].x)*(mirror?-1:1)>5,'uncrossed knees')
   assert(order[0][1].z>order[1][1].z+24,'top knee passed through lower one')
  }else for(const pts of [right,left]){
   const [root,knee,ankle]=pts
   const bend=knee.clone().sub(root).angleTo(ankle.clone().sub(knee))*180/Math.PI
   assert(knee.z<31&&ankle.y<knee.y-99,'foot on wrong side of knee')
   if(kind==='kneel')assert(hip.z>105&&bend>81&&bend<113,'high kneel folded')
   if(kind==='duck')assert(hip.z<43&&Math.abs(ankle.x)>64&&bend>138,'missing hip rotation')
   if(kind==='seiza')assert(hip.z<78&&hip.z>48&&Math.abs(ankle.x)<50&&bend>140,'heel sit failed')
  }
  const F=g.index.array,center=new V(314+d.x,d.frame.cy+d.y,d.z)
  const inv=d.frame.q.clone().invert()
  const read=(i,p=P)=>new V().fromArray(p,3*i)
  let low=[Infinity,Infinity],deep=Infinity,front=0,faces=0,minDot=1
  const active=new Set()
  for(let j=0;j<g.drawRange.count;j+=3){
   const i=F[j],k=i*3,id=R[i],y=B[k+1]
   if(id!==3&&id!==5&&id!==6)continue
   if(id>4&&y>=335&&y<477){
    const q=F[j+1],r=F[j+2],p=read(i)
    if(y>362&&y<431){
     const gap=p.z-(belowBed(p.x,p.y,p.z)?wardFloorZ:footBed(p.x,p.y))
     low[id-5]=Math.min(low[id-5],gap)
    }
    const n=read(q).sub(p).cross(read(r).sub(p)).normalize()
    const ref=read(i,N).add(read(q,N)).add(read(r,N)).normalize()
    minDot=Math.min(minDot,n.dot(ref));faces++
   }else if(y>=249&&y<=258&&B[k+2]>12&&Math.abs(B[k]-314)<6&&!active.has(i)){
    const p=read(i).sub(center).applyQuaternion(inv)
    front++;active.add(i);deep=Math.min(deep,p.z)
   }
  }
  console.log(kind,mirror?'mirror':'',s.outfit,'hip',hip.z.toFixed(1),'support',low.map(x=>x.toFixed(2)),
   'abdomen',front,deep.toFixed(2),'knee faces',faces,'min normal',minDot.toFixed(3))
  assert(faces>5000&&minDot>0,'folded or missing knee faces in '+kind)
  if(kind!=='stand'&&kind!=='cross')
   assert(low.every(x=>x> -4&&x<4),'knee support '+low)
  if(kind==='duck'||kind==='seiza'||kind==='cross')
   assert(front>=24&&deep>13,'indented lower abdomen')
  if(kind==='seiza'&&s.outfit==='gym'){
   const before=restIsland.steps
   simulation.idleBudget=true
   for(let i=0;i<168;i++){
    simulate(true)
    if(i%5===4)a.render(t+=83)
   }
   simulation.idleBudget=false
   assert(U.active===h&&restIsland.steps-before>=60,'idle stance kept waking')
   const c=rig[5].main,e=c.edges[2],n=e.a
   grab={c,n,edge:e,k:0,x:n.x-18,y:n.y+25,raise:n.lift+25,startX:n.x,startY:n.y,roll:0}
   simulate(true)
   assert(!restIsland.asleep&&U.active===h&&!c.guide,'sleeping stance ignored grip')
   grab=null;simulate(true)
   assert(!restIsland.asleep&&c.guide?.returning,'returning leg went to sleep')
   console.log('OK quiet stance and immediate grip',restIsland.steps-before)
  }
  return h
 }
 prepare(false,'gym')
 for(const kind of ['stand','kneel','seiza','duck','cross'])pose(kind)
 pose('cross',true)
 // The grip suspends the motor on its own limb for the duration
 // of the gesture. A second grip during recovery has priority too.
 function adjust(id,reach){
  const h=U.active,c=rig[id]?.main,e=c?.edges[2],d=trunk.upper
  const n=id===3?d:e.a
  const position=()=>new V(n.x,n.y,id===3?n.z:nodeHeight(id,n))
  const step=n=>{for(let j=0;j<n;j++){simulate();if(j%18===16)a.render(t+=75)}}
  const start=position()
  function hold(){
   if(id===3){
    const p=bodyPoint(new V(),d,314,237,0)
    grab={n:d,c:spine,spatial:true,x:d.x+12,y:d.y+7,startX:d.x,startY:d.y,
     zero:d.z,roll:0,height:d.z+55,world:new V(p.x,-p.y,p.z)}
   }else grab={c,n,edge:e,k:0,x:n.x+reach,y:n.y+16,raise:n.lift+36,startX:n.x,startY:n.y,roll:0}
   step(24)
   assert(U.active===h&&(!c||!c.guide)&&rig[id===6?5:6].main.guide,'grip released the stance')
  }
  hold()
  const coast=position(),dist=coast.distanceTo(start)
  assert(dist>16,'rigid motor on held limb')
  grab=null;step(1)
  assert(U.active===h&&(!c||c.guide?.returning),'pose not resumed')
  assert(position().distanceTo(coast)<dist*.3,'snapped on release')
  if(id===1){step(17);hold();grab=null}
  step(171)
  const err=position().distanceTo(start)
  console.log(h.kind,id,'displaced',dist.toFixed(2),'return error',err.toFixed(2))
  assert(U.active===h&&err<dist*.48,'failed to recover after drag')
 }
 const upper=U.active.links.find(l=>l.above).c.id
 adjust(upper,upper===5?-54:54)
 adjust(1,-53)
 adjust(3)
 U.release()
 assert(!U.active&&ids.every(id=>!rig[id].main.guide))
 prepare(true,'sailor')
 for(const kind of ['duck','kneel','seiza','cross','stand'])pose(kind)
 adjust(5,-54)
 assert(U.start('kneel'))
 rebuildRig()
 assert(U.active,'a surface edit reset the pose')
 rebuildRig(true)
 assert(!U.active,'a full reset kept the pose')
 assert(U.start('kneel'))
 delete rig[5]
 rebuildRig()
 assert(!U.active,'replaced leg retained the old motor')
 console.log('OK supported poses, floor, mirror, free adjustment and release')
}
