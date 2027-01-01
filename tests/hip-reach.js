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
 // Include the stock lining by default. --fit=none exercises the
 // independent bare hip and adductor contact on the same grip paths.
 const fit=process.argv.find(v=>v.startsWith('--fit='))?.slice(6)||'none.none.blush.petal'
 function init(bed,outfit=fit){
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

 // Rasterise both medial surfaces in the same sagittal slices. A
 // negative clearance is penetration, even when the front view looks
 // closed. Also measure the silhouette's deviation from a short chord.
 function section(id){
  const stitch=new V().fromArray(P,3*pt.saddle[pt.saddle.length>>1])
  // Scan from 2 through 88 units below the seam. As contact rolls
  // onto the front face it can extend past the fitted panel.
  const I=g.index.array,local=[],w=188,h=172
  const layers=[new Float64Array(w*h).fill(Infinity),new Float64Array(w*h).fill(Infinity)]
  const point=t=>{
   if(local[t])return local[t]
   const q=new V().fromArray(P,3*t).sub(stitch)
   bodyVector(q,d,q.x,q.y,q.z,true,278)
   q.x*=side(reg[t]);q.y=2*q.y-4;q.z=2*q.z+84
   return local[t]=q
  }
  for(let j=0;j<g.drawRange.count;j+=3){
   const i=I[j],k=I[j+1],m=I[j+2],r=reg[i]
   if(r<5||r>6||r!==reg[k]||r!==reg[m]||B[3*i+1]<260||B[3*i+1]>395)continue
   const x=point(i),y=point(k),z=point(m)
   const lo=Math.max(0,Math.ceil(Math.min(x.y,y.y,z.y))),hi=Math.min(h-1,Math.max(x.y,y.y,z.y))
   const left=Math.max(0,Math.ceil(Math.min(x.z,y.z,z.z))),right=Math.min(w-1,Math.max(x.z,y.z,z.z))
   if(lo>hi||left>right)continue
   const u=y.y-x.y,v=y.z-x.z,l=z.y-x.y,n=z.z-x.z,det=u*n-l*v
   if(Math.abs(det)<1e-8)continue
   const surface=layers[r-5]
   for(let row=lo;row<=hi;row++)for(let col=left;col<=right;col++){
    const f=((row-x.y)*n-(col-x.z)*l)/det,t=((col-x.z)*u-(row-x.y)*v)/det
    if(f<0||t<0||f+t>1)continue
    const q=row*w+col
    surface[q]=Math.min(surface[q],x.x+f*(y.x-x.x)+t*(z.x-x.x))
   }
  }
  const contour=[]
  let overlap=0,bow=0,checked=0
  for(let i=0;i<h;i++){
   let edge=Infinity
   for(let j=i*w;j<(i+1)*w;j++){
    const gap=layers[0][j]+layers[1][j]
    if(Number.isFinite(gap))checked++
    overlap=Math.max(overlap,-gap)
    edge=Math.min(edge,layers[id-5][j])
   }
   contour.push(edge)
   // Only the first 32 units have a nearly straight inner contour.
   if(i>=20&&i<60){
    const first=contour[i-20],mid=contour[i-10]
    bow=Math.max(bow,Math.abs((first+edge)*.5-mid)/Math.hypot(1,(edge-first)/10))
   }
  }
  return [overlap,bow,checked]
 }
 // The quick check samples six crossed positions. The full replay
 // renders every step, reverses once more and lets go while loaded.
 const varied=process.argv.includes('--grip-range')
 const continuous=varied||process.argv.includes('--continuous'),steps=varied?6:8
 const path=[[6,0,0],[14,6,-2],[22,12,-3],[11,3,0],[3,2,0],[-6,2,2],[-13,3,3],
   [-18,5,4],[-21,7,4],[-27,10,5],[-33,12,5],[-18,4,4],[-12,3,3],[3,2,2]]
 if(continuous)path.push([-31,11,5])
 // A grip nearer the hip gives the same pointer movement a much
 // longer lever beyond the grip. Sweep four grip heights and vary
 // the lift independently, including a low pass over the mattress.
 const runs=varied?[[5,true,.27,.74,.5],[6,false,.375,.88,2.5],[5,false,.68,1.36,1.5],[6,true,.91,1.67,1]]:
  [[6,false],[5,false],[6,true],[5,true]]
 for(const [id,bed,grip=.43,travel=1,height=1] of runs){
  init(bed)
  const [root,knee]=rig[id].main.nodes
  const to=node(id,root).lerp(node(id,knee),grip)
  const q=pts.closest(to.add(new V(0,0,23)),32,k=>k===id,false)
  assert(q?.edge)
  const screen=project(q.world.clone())
  C.beginGrip(q,313.5+screen.x,313.5-screen.y,1)
  const origin=q.world.clone()
  let previous=new V(),peak=0,bow=0,count=0,released=0
  function sample(crossed,free=false){
   const [overlap,curve,checked]=section(id)
   assert(checked>3500,'too few common samples between the two surfaces')
   if(crossed){
    const axis=node(id,knee).sub(node(id,root)).normalize()
    assert(axis.x*side(id)<-.18&&axis.z>.16,'grab missed the raised crossing')
   }
   if(free)released=Math.max(released,overlap)
   peak=Math.max(peak,overlap);bow=Math.max(bow,curve);count++
  }
  for(const [x,y,z] of path){
   const target=new V(side(id)*x*travel,y*travel,z*height)
   for(let j=1;j<=steps;j++){
    const offset=previous.clone().lerp(target,j/steps),lift=offset.z
    offset.z=0
    const dest=project(origin.clone().add(offset))
    grab.raise=lift
    C.moveGrip(dest.x+313.5-grab.pointerX,313.5-dest.y-grab.pointerY)
    grab.raise+=lift-grab.height+grab.zero
    C.moveGrip(0,0);simulate()
    if(continuous||j===steps)render()
    const crossed=j===steps&&x<=-13
    if(continuous||crossed)sample(crossed)
   }
   previous=target
  }
  letGo(grab,false);grab=null
  if(continuous){
   for(let i=0;i<24;i++){simulate();render();sample(false,true)}
   console.log('release',id,bed?'bed':'floor','overlap',released.toFixed(3))
   assert(released<.3,'contact folded back after releasing the grip')
  }
  console.log('slide',id,bed?'bed':'floor',count,'overlap',peak.toFixed(3),'bow',bow.toFixed(3))
  assert(count===(continuous?path.length*steps+24:6)&&peak<.4&&bow<1,'penetration or a notch during the drag')
 }
}
