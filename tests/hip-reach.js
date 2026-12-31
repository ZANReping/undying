// Follow a knee pulled sideways from the floor or mattress. Measure
// both the shared stitch and the volume at the loaded hip, in the
// pelvis frame. Checking the femur alone misses a collapsed fold.
{
 const V=THREE.Vector3,d=trunk.upper,C=a.controls
 const pts=makeTouchPoints(THREE,a.model,a.patient,a.loose,a.ward)
 const wait=n=>{while(n--)simulate()}
 let time=3300
 const render=()=>a.render(time+=90)
 Object.assign(globalThis,{target:{style:{}},roomFrame:{x0:0,x1:627,y0:0,y1:627,width:627,height:627,
  span:627,view:c=>c,contains:()=>true,fx:x=>x,fy:y=>y},reticle:{style:{},classList:{toggle(){}},firstElementChild:{}}})
 avatar=a
 simulation.webBudget=18
 function init(bed,outfit='none.none.blush.petal'){
  a.anchors.clear()
  Object.assign(s,{outfit,marks:[],roomHidden:{bed:!bed},footwear:barePair(),
   motion:true,softness:100,mobility:100,physicsSleep:false,pain:0,health:100,mind:100,loose:{},detail:true})
  a.ward.syncEquipment();grab=null;resetCarrier()
  for(const id of ids){delete rig[id];delete growing[id]}
  spine.head=vec(314,56);spine.neck=vec(314,111)
  markRevision++;rebuildRig(true);wait(30);render()
  C.reset(true);C.state.distance=1380;C.state.center.z=d.z;C.state.center.y=-202;C.place()
 }
 const P=position.array,B=g.attributes.bindPoint.array,reg=a.patient.sections.regionAt
 const pt=a.patient.pattern,project=v=>v.project(C.camera).multiplyScalar(313.5)
 const node=(id,n)=>new V(n.x,n.y,nodeHeight(id,n))
 let peak=0,allowance=0
 // A loose outer garment already stands proud of the 23-unit body
 // radius at rest. Measure that excess before moving the knee. Only
 // the upper bound gains this allowance, never the crease depth.
 function outerEase(id){
  if(dressFit(s.outfit).outerBottom==='none')return 0
  const hip=node(id,rig[id].main.nodes[0]),v=new V()
  let radius=0
  for(let i=a.patient.scanned;i<reg.length;i++){
   if((reg[i]!==3&&reg[i]!==id)||Math.abs(B[3*i+1]-278)>17)continue
   v.fromArray(P,3*i).sub(hip)
   bodyVector(v,d,v.x,v.y,v.z,true,278)
   if(Math.abs(v.y)<3&&Math.abs(v.z)<5)radius=Math.max(radius,side(id)*v.x)
  }
  assert(radius>23&&radius<37,'unexpected garment width before the drag')
  return radius-23
 }
 function measure(id,stage){
  const dir=side(id),[root,knee]=rig[id].main.nodes
  const origin=bodyPoint(new V(),d,314,278,0),hip=node(id,root)
  const local=v=>bodyVector(v,d,v.x,v.y,v.z,true,278)
  const femur=local(node(id,knee).sub(hip)).normalize()
  const strip=pt.inseams.find(row=>row.side===dir&&row.u===0)
  const stitch=new V().fromArray(P,3*strip.root)
  const travel=dir*local(new V().fromArray(P,3*strip.indices[17]).sub(stitch)).x
  const drift=Math.abs(local(stitch.sub(origin)).x)
  // Section normal bisects the rotated and unflexed femur.
  const vertical=new V(0,1,0)
  const across=femur.clone().sub(vertical).normalize()
  const normal=femur.clone().add(vertical).normalize()
  const tangent=new V().crossVectors(normal,across)
  const v=new V(),radius=[]
  for(let i=a.patient.scanned;i<reg.length;i++){
   if(reg[i]!==3&&reg[i]!==id||B[3*i+1]<242||B[3*i+1]>318)continue
   local(v.fromArray(P,3*i).sub(hip))
   if(Math.abs(v.dot(normal))>2.8||Math.abs(v.dot(tangent))>4.5||v.dot(across)<9)continue
   radius.push(v.dot(across))
  }
  const lift=Math.acos(clamp(femur.y,-1,1))*180/Math.PI
  peak=Math.max(peak,lift)
  const mid=23/Math.cos(lift*Math.PI/360)
  assert(radius.length>15&&Math.min(...radius)>.81*mid&&Math.max(...radius)<1.15*mid+allowance,
   'lateral crease collapsed or inflated '+[s.outfit,lift,Math.min(...radius),Math.max(...radius),mid,allowance])
  assert(drift<.05,'the seam followed the swinging leg '+drift)
  assert(travel>Math.min(8,.13*lift),'the medial panel stayed behind at '+lift)
  if(stage!=='drag')console.log(s.outfit,id,stage,'angle',lift.toFixed(1),'inner panel',travel.toFixed(2),'seam drift',drift.toFixed(3))
 }
 for(const [id,bed,look] of [[6,false],[5,false],[6,true],[5,true],
   [6,false,'tee.none.tank.none'],[6,false,'tee.none.none.biker'],[6,false,'classic']]){
  init(bed,look)
  allowance=outerEase(id)
  const c=rig[id].main,to=node(id,c.nodes[1])
  const q=pts.closest(to.add(new V(0,0,10)),35,k=>k===id,false)
  assert(q?.n&&q.edge)
  const screen=project(q.world.clone())
  C.beginGrip(q,313.5+screen.x,313.5-screen.y,1)
  for(let i=1;i<=50;i++){
   const t=footSoft(0,45,i),dest=project(q.world.clone().add(new V(side(id)*91*t,125*t,0)))
   grab.raise=4*t
   C.moveGrip(dest.x+313.5-grab.pointerX,313.5-dest.y-grab.pointerY)
   simulate()
   if(i%10===0){render();measure(id,'drag')}
  }
  wait(14);render();measure(id,'held')
  assert(C.pinDrag())
  wait(24);render();measure(id,'pinned')
  a.anchors.clear()
 }
 assert(peak>90,'drag did not exercise the deep lateral fold')
}
