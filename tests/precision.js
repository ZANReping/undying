// node tests/continuity.cjs --precision
// Evaluate the posed full-resolution mesh, not a surrogate skeleton.
{
 const {precision:pr,feet,sections}=a.patient
 const H=new Float32Array(typeof scanBuffer==='function'?scanBuffer(scanRefinement.handData):
  Uint8Array.from(atob(scanRefinement.handData),c=>c.charCodeAt(0)).buffer)
 const step=n=>{for(let j=0;j<n;j++)simulate()}
 const reset=()=>{
  grab=null;s.marks=[];s.loose={};s.outfit='sailor'
  s.motion=true;s.detail=true;s.health=s.mind=100;s.pain=0;s.coma=false
  for(const id of ids){delete rig[id];delete growing[id]}
  spine.head=vec(314,56);spine.neck=vec(314,111)
  for(const p of [trunkPadding.left,trunkPadding.right]){p.d.fill(0);p.load.fill(0);p.v.fill(0)}
  markRevision++;rebuildRig();a.render(0);step(52);a.render(850)
 }
 reset()
 const V=THREE.Vector3,B=g.attributes.bindPoint.array
 let maxNeighbour=0,minChange=Infinity,checked=0
 for(const id of [1,2,5,6]){
  const hand=id<3,start=hand?scanRefinement.handStart:feet.start
  const stop=hand?start+scanRefinement.handCount:feet.end
  const pf=hand?H:feet.field,stride=hand?7:6
  const c=rig[id].main,rows=c.edges.at(-1).digits
  for(let f=0;f<5;f++){
   let best=null
   for(let i=start;i<stop;i++){
    const k=i*3,h=(i-start)*stride
    if(sections.regionAt[i]!==id||Math.round(pf[h])!==f)continue
    const d=hand?pf[h+1]:feet.points[(i-start)*3+2]
    if(best&&d<=best.d)continue
    const q={p:hand?id+8:id+2,anchor:[i,i,i,1,0,0],x:B[k],y:B[k+1],depthZ:B[k+2],region:id,c}
    const op=pr.find(q)
    if(op?.f===f)best={i,op,d,q}
   }
   assert(best,'unselectable joint '+[id,f])
   const {i,op,q}=best
   assert.equal(op.zone,hand?'finger':'toe')
   const p=new V().fromBufferAttribute(position,i)
   const before=rows.map(r=>r.map(o=>o.bend))
   const root={x:c.nodes[0].x,y:c.nodes[0].y}
   pr.begin(op,q)
   pr.move(new V(-1,8,5),.18)
   step(25);a.render(1820)
   const angles=rows.map((r,l)=>Math.max(...r.map((o,j)=>Math.abs(o.bend-before[l][j]))))
   const change=p.distanceTo(new V().fromBufferAttribute(position,i))
   assert(change>.25&&angles[f]>.02,op.label+' did not move '+[change,angles[f]])
   assert(Math.hypot(c.nodes[0].x-root.x,c.nodes[0].y-root.y)<.05)
   maxNeighbour=Math.max(maxNeighbour,...angles.filter((v,i)=>i!==f))
   minChange=Math.min(minChange,change)
   pr.release(true)
   assert(!c.edges.at(-1).pincer&&!pr.current)
   step(48);a.render(2550)
   checked++
  }
 }
 assert(maxNeighbour<.015,'neighbour was driven '+maxNeighbour)
 console.log('OK ',checked,'independent digits, min tip travel',minChange.toFixed(2),'max adjacent rotation',maxNeighbour.toFixed(5))
 // Exercise both full panels and rounded seams. A local pinch must
 // preserve the fixture transform and allow exact, lossless cancellation.
 const props=new Map()
 a.ward.room.traverse(o=>{if(o.userData.pinch)props.set(o.userData.pinch,o)})
 assert.deepEqual([...props.keys()],['纱布'])
 a.scene.updateMatrixWorld(true)
 for(const [label,obj] of props){
  const geom=obj.geometry,pos=geom.attributes.position,nor=geom.attributes.normal
  const saved=pos.array.slice(),norm=nor.array.slice(),matrix=obj.matrixWorld.clone()
  const F=geom.index.array
  geom.computeBoundingBox()
  const half=geom.boundingBox.max
  for(const corner of [0,.92]){
   const target=new V(half.x*corner,half.y*corner,half.z)
   let dist=Infinity,triangle,world
   for(let j=0;j<F.length;j+=3){
    const [a,b,c]=[F[j],F[j+1],F[j+2]]
    const t=new THREE.Triangle().setFromAttributeAndIndices(pos,a,b,c).getMidpoint(new V())
    const d=t.distanceTo(target)
    if(d>=dist)continue
    triangle={a,b,c};world=t.applyMatrix4(matrix);dist=d
   }
   const q={patch:obj,triangle,world,p:-1},op=pr.find(q)
   assert.equal(op.label,label)
   const grip=pr.begin(op,q)
   const v=new V(5,3,8)
   pr.move(v,0);pr.step(100);pr.apply()
   const tip=new V()
   pr.follow(op,tip)
   const d=tip.distanceTo(world)
   assert(d>2.5&&d<grip.patch.R*.538,label+' tip distance '+d)
   const n=grip.patch.count
   assert(n>=3&&n<.65*pos.count,[label,corner,n,pos.count])
   assert(obj.matrixWorld.equals(matrix))
   assert(pos.array.every(Number.isFinite)&&nor.array.every(Number.isFinite))
   assert.notDeepEqual(pos.array,saved)
   pr.release(false);pr.restore()
   assert.deepEqual(pos.array,saved);assert.deepEqual(nor.array,norm)
  }
 }
 console.log('OK  local grips on the centre and corner of gauze, exact rollback')


 // Rotate a chord through +/- PI in an oblique view. Check the
 // projected posed link itself and ensure there is no axial spin.
 {
  const cc=a.controls,cam=cc.camera
  const point=(id,v)=>new V(v.x,-v.y,nodeHeight(id,v)).project(cam)
  const pairs=(t,angle,m)=>{
   const x=t.pointerX=313.5*(1+m.x),y=t.pointerY=313.5*(1-m.y)
   const start=Math.sign(angle)*(Math.PI-.068)
   beginGripLine(t,cam)
   const p={x,y,d:121,angle:start},q={x,y,d:121,angle:wrap(start+angle)}
   const delta=twistLimb(t,p,q,cam)
   assert(Math.hypot(...delta)<1e-6&&Math.abs(t.line.turn-angle)<1e-6)
  }
  let worst=0,least=1
  for(const [id,idx,free] of [[1,2,true],[2,1,true],[1,2,false],[5,2,false],[2,1,false]])for(const turn of [-.45,.45]){
   reset()
   if(free){
    s.marks.push({p:id,i:7,cut:true,time:0,seed:99,...cutSite(id,172)})
    rebuildRig();step(4)
   }
   cc.reset(true)
   Object.assign(cc.state,{turn:turn*.58,tilt:.42,roll:.37})
   cc.place()
   const c=rig[id].parts.at(-1),edge=c.edges[idx],{a:u,b:v}=edge,k=.5
   const x=lerp(u.x,v.x,k),y=lerp(u.y,v.y,k)
   const t=grab={c,edge,n:v,k,x,y,startX:x,startY:y,raise:0,baseRoll:c.roll,roll:c.roll,spatial:true,height:60}
   step(47)
   const angle=()=>{
    const p=point(id,u),q=point(id,v)
    return Math.atan2(p.y-q.y,q.x-p.x)
   }
   const orig=angle()
   pairs(t,turn,point(id,u).lerp(point(id,v),k))
   step(40)
   const delta=wrap(angle()-orig)
   assert(t.roll===t.baseRoll)
   if(free)worst=Math.max(worst,Math.abs(delta-turn))
   else least=Math.min(least,delta/turn)
   if(!free&&id<3)assert(delta/turn>.7,'projected arm rotation '+[id,delta,turn])
  }
  for(const free of [false,true])for(const turn of [-.28,.28]){
   reset()
   if(free){
    s.marks.push({id:0,p:0,cut:true,neck:true,r:11.8,y:neckLine,x:314,dir:1,time:0})
    rebuildRig();step(12)
   }
   cc.reset(true);cc.place();a.render(1060)
   const n=spine.head,f=headPose(),initial=f.turn
   const t=grab={c:spine,n,x:n.x,y:n.y,startX:n.x,startY:n.y,raise:0,baseRoll:initial,
    roll:0,spatial:true,height:0,zero:0}
   pairs(t,turn,new V(f.x,-f.y,f.z).project(cam))
   step(38)
   const theta=free?n.turn:Math.atan2(n.x-spine.neck.x,spine.neck.y-n.y)
   assert(Math.abs(wrap(theta-initial-turn))<(free?.005:.06),'head yaw '+[turn,theta,initial])
  }
  assert(worst<.015&&least>.31,'chord following '+[worst,least])
  console.log('OK  projected turn. Free error (rad)',worst.toFixed(4),'constrained follow',least.toFixed(2))
  cc.reset(true);cc.place()
 }

 let peak=0,stepPeak=0,inward=0,elbow=0,wrist=0
 const dir=e=>new V(e.b.x-e.a.x,e.b.y-e.a.y,nodeHeight(e.id,e.b)-nodeHeight(e.id,e.a))
 const degree=v=>+(v*180/Math.PI).toFixed(1)
 for(const id of [1,2]){
  reset()
  const sign=-side(id),c=rig[id].main,[u,f,e]=c.edges
  // An old unbounded value is equivalent to its principal angle, even
  // on the first render before the next simulation step.
  e.roll=.35*sign;a.render(901)
  const orig=position.array.slice()
  e.roll+=10*Math.PI*sign;a.render(901)
  let diff=0
  for(let i=0;i<sections.regionAt.length;i++){
   if(sections.regionAt[i]!==id||B[3*i+1]<175||B[3*i+1]>250)continue
   for(let j=i*3;j<i*3+3;j++)diff=Math.max(diff,Math.abs(position.array[j]-orig[j]))
  }
  assert(diff<.001,'full turns wound the skin '+diff)
  step(20)
  for(const mode of [0,1,2,3]){
   grab={c,edge:e,k:.24,n:e.a,x:314+sign*47,y:102,roll:0,startX:e.a.x,startY:e.a.y,
    spatial:true,raise:58,zero:0,height:58,baseRoll:c.roll}
   for(let i=0;i<244;i++){
    if(i===224)grab=null
    if(grab){
     const turn=mode===0?(i%34<17?1:-1):mode===1?(i%22<11?1:-1):mode===2?(i%43)/21.5-1:0
     grab.roll=turn*1.41*sign
     grab.height=grab.raise=46+33*Math.sin(i/11.2)
     grab.x=314+sign*(2+67*Math.cos(i/17));grab.y=146+88*Math.sin(i/17)
    }
    const prev=e.roll
    simulate()
    peak=Math.max(peak,Math.abs(e.roll))
    stepPeak=Math.max(stepPeak,Math.abs(prev-e.roll))
    inward=Math.max(inward,-sign*wrap(downAngle(u.a,u.b)-u.rest))
    elbow=Math.max(elbow,dir(u).angleTo(dir(f)))
    wrist=Math.max(wrist,dir(f).angleTo(dir(e)))
    assert(Math.abs(e.roll-wristAngle(c,e.roll))<1e-7)
    if(i%55===0){
     a.render(2200+i)
     assert(position.array.every(Number.isFinite)&&normal.array.every(Number.isFinite))
    }
   }
  }
 }
 const angles=[peak,stepPeak,inward,elbow,wrist].map(degree)
 console.log('Arms: max absolute palm rotation, step, adduction, elbow and wrist angles in degrees',angles)
 assert(peak<=1.981&&stepPeak<.35&&inward<1.36&&elbow<2.51&&wrist<1.43)
 console.log('OK  mirrored cross-body drags, alternating twists, release and correction of old multi-turn wrist poses')
}
