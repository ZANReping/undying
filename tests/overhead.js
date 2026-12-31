// Exercise the real surface pick, camera ray, drag and pin paths. A
// wrist can reach the head with the humerus still stuck out to one side.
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
 function angles(id){
  const [root,e,w]=rig[id].main.nodes
  return [e,w].map(n=>{
   const v=bodyVector(new V(),d,n.x-root.x,n.y-root.y,nodeHeight(id,n)-nodeHeight(id,root),true,128)
   return Math.acos(clamp(v.normalize().y,-1,1))*180/Math.PI
  })
 }
 const toWorld=v=>new V(v.x,-v.y,v.z)
 // Check the rendered shoulder independently of the bones. The first
 // ring used to turn edge-on, leaving a hook even at 180 degrees.
 let minSpan=Infinity,maxHook=0,maxFlare=0
 function contour(id){
  if(dressFit(s.outfit).blouse)return
  const P=position.array,[r,e]=rig[id].main.nodes,h=nodeHeight(id,r)
  const local=(x,y,z)=>bodyVector(new V(),d,x-r.x,y-r.y,z-h,true,128)
  const axis=local(e.x,e.y,nodeHeight(id,e))
  const out=new V(-axis.y,axis.x,0).normalize().multiplyScalar(side(id))
  const band=i=>a.patient.pattern.armholes.arms[id].bands[i].map(j=>
   local(P[3*j],P[3*j+1],P[3*j+2]).dot(out))
  const first=band(0),rim=Math.max(...first)
  minSpan=Math.min(minSpan,rim-Math.min(...first))
  maxHook=Math.max(maxHook,Math.abs(rim-Math.max(...band(20))))
  assert(minSpan>15&&maxHook<5,'upper arm collapsed or hooked '+[minSpan,maxHook])
  // A straight arm can still have a nearly horizontal shelf below it.
  // Track the outer rib contour from the lifted fold towards the waist.
  const wall=a.patient.pattern.armholes.sides
  const lateral=ring=>Math.max(...ring.map(j=>side(id)*local(P[3*j],P[3*j+1],P[3*j+2]).x))
  maxFlare=Math.max(maxFlare,Math.abs(lateral(wall[0])-lateral(wall[12])))
  assert(maxFlare<6.5,'underarm flares away from the rib cage '+maxFlare)
 }
 const project=v=>v.project(C.camera).multiplyScalar(313.5)
 function pick(id,hand,depth){
  const c=rig[id].main,node=c.nodes[hand?3:2]
  const to=new V(node.x,node.y,nodeHeight(id,node)+depth)
  const q=pts.closest(to,35,k=>k===id,false)
  assert(q?.n,'wrist or palm should be pickable')
  const screen=project(q.world.clone())
  C.beginGrip(q,313.5+screen.x,313.5-screen.y,1)
  const distance=c.edges.slice(0,c.edges.indexOf(grab.edge)).reduce((sum,e)=>sum+e.len,0)+grab.edge.len*grab.k
  return {c,q,to,distance}
 }
 function reach(id,arc,hand,upright=false,width=54){
  const {q,to,distance}=pick(id,hand,upright?0:8)
  const ox=314+d.x,oy=128+d.y
  const offset=q.world.clone().sub(toWorld(to))
  const stop=bodyPoint(new V(),d,314+side(id)*width,128-distance-13,-3)
  for(let i=1;i<=(upright?66:60);i++){
   const t=footSoft(0,upright?60:57,i)
   const x=lerp(grab.startX,ox+side(id)*width,t)+side(id)*Math.sin(Math.PI*t)*(arc?distance*.86:0)
   const y=lerp(grab.startY,oy-distance-14,t)
   const dest=project(upright?toWorld(to.clone().lerp(stop,t)).add(offset):
    new V(q.world.x+x-grab.startX,q.world.y-(y-grab.startY),q.world.z+9*t))
   C.moveGrip(dest.x+313.5-grab.pointerX,313.5-dest.y-grab.pointerY)
   simulate()
   if(i%(upright?18:30)===0)render()
  }
  wait(30);render()
  assert(angles(id).every(deg=>deg>(upright?160:164)),'arm stopped short while dragging '+id+' '+angles(id))
  contour(id)
  assert(C.pinDrag())
 }
 function inspectSleeves(){
  const I=g.index.array,R=a.patient.sections.regionAt,B=g.attributes.bindPoint.array
  const x=new V(),y=new V()
  for(const id of [1,2]){
   let sewn=0,length=0,peak=0
   for(let j=0;j<g.drawRange.count;j+=3)for(let k=0;k<3;k++){
    const a=I[j+k],b=I[j+(k+1)%3]
    if(R[a]!==id||R[b]!==3||B[a*3+1]<106||B[a*3+1]>182)continue
    const edge=buf=>x.fromArray(buf,a*3).distanceTo(y.fromArray(buf,b*3))
    sewn+=edge(rest.array)
    const moved=edge(position.array)
    length+=moved;peak=Math.max(peak,moved)
   }
   console.log('sleeve',id,'seam ratio',length/sewn,'longest join',peak)
   assert(sewn>0&&length/sewn<1.8&&length/sewn>.75&&peak<20,'blouse pulled apart')
  }
 }
 for(const [bed,arc,hand,outfit] of [[true,false,false],[false,false,false],[true,true,false],
                                   [true,false,true],[true,false,false,'sailor']]){
  init(bed,outfit)
  reach(1,arc,hand);wait(8);render()
  reach(2,arc,hand);wait(25);render()
  const lift=[...angles(1),...angles(2)],slip=a.anchors.rows.map(r=>r.target.distanceTo(r.site.pos))
  const show=xs=>xs.map(x=>+x.toFixed(2))
  console.log({bed,arc,hand,lift:show(lift),slip:show(slip)})
  assert(lift.every(deg=>deg>164),'elbow folded after raising the other arm')
  assert(slip.length===2&&slip.every(v=>v<3.5),'pin drift')
  contour(1);contour(2)
  if(outfit==='sailor')inspectSleeves()
  a.anchors.clear();wait(15);render()
  assert(!a.anchors.rows.length&&!grab)
 }
 // Drag each wrist straight up through the projected shoulder, while
 // a living pose is still trying to retain its resting arm positions.
 const U=C.postures
 for(const kind of ['stand','seiza']){
  U.release();init(false)
  assert(U.start(kind,false,true))
  wait(U.active.steps+64);render()
  const front=bodyVector(new V(),d,0,0,1,false,128)
  C.reset(true);C.state.distance=1690
  C.state.center.copy(toWorld(bodyPoint(new V(),d,314,145,1)))
  C.state.tilt=Math.acos(front.z);C.state.turn=Math.atan2(front.x,front.y);C.place()
  for(const id of [1,2]){reach(id,false,false,true);wait(12);render()}
  wait(20);render()
  const lift=[...angles(1),...angles(2)]
  console.log(kind,'lift',lift.map(v=>+v.toFixed(2)))
  assert(lift.every(deg=>deg>164),'wrist stuck below head in '+kind)
  contour(1);contour(2)
  assert(a.anchors.rows.length===2)
  a.anchors.clear();U.release();wait(15);render()
 }
 // A nearly vertical arm has no reliable azimuth in the screen plane.
 // Set up a straight chain, then let the joint constraints act in each
 // orientation of the chest, including through the vertical singularity.
 init(false)
 const base=new V(),axis=new V(),world=new V(),sideAxis=new V(1,0,0)
 Object.assign(d,{x:0,y:0,z:0})
 d.frame.bow=null
 for(const pitch of [0,-60,-84,-89,-90,-91,-96,180]){
  d.frame.q.setFromAxisAngle(sideAxis,pitch*Math.PI/180)
  refreshFrame(d)
  for(const id of [1,2]){
   const c=rig[id].main,root=c.nodes[0]
   c.overhang=true;c.resting=false
   bodyVector(axis,d,.0003*side(id),-1,0,false,128).normalize()
   for(let j=0;j<3;j++){
    anchorRoot(c,root,d)
    base.set(root.x,root.y,nodeHeight(id,root))
    for(const {b,len} of c.edges){
     base.addScaledVector(axis,len)
     b.x=b.px=base.x;b.y=b.py=base.y
     b.prevLift=b.lift=base.z-bindHeight(id,b)
     b.liftV=b.z=b.vz=0;b.lower=wardFloorZ-bindHeight(id,b)
    }
   }
   for(let j=0;j<30;j++){anchorRoot(c,root,d);solveChain(c)}
   fixLength(c)
   // Measure the resulting socket, not just the slide of the scapula.
   const lateral=side(id)*(root.x-314)
   assert(c.clavicle>.36&&c.clavicle<.42&&lateral>39&&lateral<46,'girdle stopped wide at full extension '+lateral)
   assert(angles(id).every(deg=>deg>179.5),'shoulder limited by camera coordinates at '+pitch)
   for(const {a,b,len} of c.edges){
    world.set(a.x-b.x,a.y-b.y,nodeHeight(id,a)-nodeHeight(id,b))
    assert(Math.abs(world.length()-len)<1e-4,'bone stretched near vertical')
   }
  }
 }
 console.log('OK  bilateral overhead reach in eight chest orientations')
 console.log('Minimum shoulder span',minSpan.toFixed(2),'outer edge offset',maxHook.toFixed(2),'rib flare',maxFlare.toFixed(2))
 // Reverse the direction. An outstretched arm can pull the shoulder
 // down, but support at the elbow and slack in the grip remove load.
 for(const id of [1,2]){
  const c=rig[id].main,[root,e,w]=c.nodes
  c.overhang=true
  const down=(pitch,tension,bent=false)=>{
   d.frame.q.setFromAxisAngle(sideAxis,pitch*Math.PI/180);refreshFrame(d)
   bodyVector(axis,d,0,1,0,false,128)
   base.set(root.x,root.y,nodeHeight(id,root))
   for(const edge of c.edges){
    const n=edge.b
    base.addScaledVector(bent&&n===w?sideAxis:axis,edge.len)
    n.x=base.x;n.y=base.y;n.lift=base.z-bindHeight(id,n);n.z=0;n.floorLoad=0
   }
   if(tension){
    const target=world.set(w.x,w.y,nodeHeight(id,w)).addScaledVector(axis,6)
    armTension(c,c.edges[1],1,target.x,target.y,target.z)
   }
   anchorRoot(c,root,d)
   assert(!c.bladeSlide&&c.clavicle>=-.0551&&c.clavicle<=0)
   return -c.clavicle
  }
  e.supported=w.supported=false
  for(let j=0;j<16;j++)down(-90,false)
  assert(-c.clavicle>.018,'no depression under gravity')
  w.supported=true
  for(let j=0;j<16;j++)down(-90,false)
  assert(!c.clavicle,'load persisted on a supported wrist')
  w.supported=false
  for(let j=0;j<16;j++)down(0,true)
  const loaded=-c.clavicle,released=down(0,false)
  assert(loaded>.05&&released>0&&released<loaded,'grip failed to load or unload gradually')
  for(let j=0;j<16;j++)down(-90,false,true)
  assert(!c.clavicle,'bent elbow transmitted the full hanging load')
 }
 // Repeat the downward stretch through the real camera, first at
 // the wrist on the floor, then on a palm over the mattress.
 for(const bed of [false,true])for(const id of [1,2]){
  init(bed)
  const {c,q,distance}=pick(id,bed,7)
  const dx=c.nodes[0].x+side(id)*6-grab.startX,dy=c.nodes[0].y+distance+27-grab.startY
  for(let i=1;i<=70;i++){
   const t=footSoft(0,48,i),pos=q.world
   const dst=project(new V(pos.x+dx*t,pos.y-dy*t,pos.z+8*t))
   C.moveGrip(dst.x+313.5-grab.pointerX,313.5-dst.y-grab.pointerY)
   const prev=c.clavicle
   simulate()
   assert(Math.abs(prev-c.clavicle)<.025,'sudden shoulder drop')
   if(i%12===0)render()
  }
  render()
  assert(c.clavicle<-.04&&angles(id).every(deg=>deg<12),'arm did not straighten at side')
  assert(!rig[3-id].main.clavicle,'other shoulder pulled down')
  assert(C.pinDrag());wait(16);render()
  assert(c.clavicle<-.03,'wrist pin lost the pull')
  a.anchors.clear();wait(16);render()
  assert(!c.clavicle,'shoulder remained depressed after release')
 }
 console.log('OK  downward grip, pin and release on floor and bed')
 // Lift close to the ear. An arm sliding under the hair used to hit
 // the entire hair envelope and buckle, particularly on the pillow.
 for(const [bed,id,width] of [[false,2,42],[false,2,30],[false,1,20],[true,2,32],[true,1,36]]){
  init(bed)
  reach(id,false,false,false,width);wait(23);render()
  const [o,e,w]=rig[id].main.nodes.map(n=>new V(n.x,n.y,nodeHeight(id,n)))
  const bent=e.clone().sub(o).angleTo(w.sub(e))*180/Math.PI
  const [lift]=angles(id),pin=a.anchors.rows[0],slip=pin.target.distanceTo(pin.site.pos)
  console.log('ear reach',bed,id,width,'elevation',lift.toFixed(2),'elbow',bent.toFixed(2),'slip',slip.toFixed(2))
  assert(lift>170&&bent<14&&slip<3.5,'elbow or pin displaced beside the head')
  contour(id)
  a.anchors.clear()
 }
}
