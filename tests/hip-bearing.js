// node tests/continuity.cjs --hip-bearing
// Release a flexed leg above a load-bearing surface. Also recover
// severe interpenetrations that can exist when resuming an older pose.
{
 const V=THREE.Vector3,d=trunk.upper
 const B=g.attributes.bindPoint.array,P=position.array,reg=a.patient.sections.regionAt
 let tm=2000
 Object.assign(s,{motion:true,pain:0,loose:{},detail:true,marks:[],footwear:barePair(),physicsSleep:false,softness:100})
 simulation.webBudget=18;avatar=a
 function render(){a.render(tm+=73)}
 function step(n){while(n-->0)simulate()}
 function reset(bed,outfit='none.none.blush.petal'){
  grab=null;s.roomHidden={bed:!bed};a.ward.syncEquipment()
  resetCarrier()
  for(const id of ids){delete rig[id];delete growing[id]}
  spine.head=vec(314,56);spine.neck=vec(314,111)
  Object.assign(s,{cup:'C',outfit});markRevision++;rebuildRig();step(38);render()
 }
 const D=Math.PI/180
 const vb=(id,n)=>new V(n.x,n.y,nodeHeight(id,n))
 const pointAt=(id,n)=>bodyPoint(new V(),d,n.bx,n.by,bindHeight(id,n))
 function setn(id,n,v){
  n.px=n.x=v.x;n.py=n.y=v.y;n.lift=n.prevLift=v.z-bindHeight(id,n)
  n.z=n.liftV=n.vz=0
 }
 function folded(id,flex,abduction,bend){
  const c=rig[id].main,o=pointAt(id,c.nodes[0])
  setn(id,c.nodes[0],o)
  for(const [j,e] of c.edges.entries()){
   const yaw=D*(j?.2:1)*abduction,b=D*(j?bend:flex)
   const v=bodyVector(new V(),d,side(id)*Math.sin(yaw),Math.cos(b)*Math.cos(yaw),Math.sin(b)*Math.cos(yaw),false,278)
   o.addScaledVector(v,e.len)
   setn(id,e.b,o)
  }
 }
 function prepare(flex,abduction,roll,id,bed,h,bend){
  reset(bed)
  d.z=(bed?mattressZ:wardFloorZ)+h
  d.frame.q.setFromAxisAngle(new V(0,1,0),roll*D)
  refreshFrame(d)
  for(const arm of [1,2])for(const n of rig[arm].main.nodes)setn(arm,n,pointAt(arm,n))
  folded(id,flex,abduction,bend)
  folded(11-id,46,42,5)
  contactBounds()
 }
 function faces(id){
  const I=g.index.array,tri=[],watch=new Map(),pairs=[]
  const ok=i=>B[i*3+1]>238&&B[i*3+1]<346&&(B[i*3]-314)*side(id)>5&&(reg[i]===id||reg[i]===3)
  for(let j=0;j<g.drawRange.count;j+=3){
   if(!ok(I[j])||!ok(I[j+1])||!ok(I[j+2]))continue
   const normal=new V()
   tri.push([I[j],I[j+1],I[j+2],normal])
   for(let q=0;q<3;q++){
    const x=I[j+q],y=I[j+(q+1)%3],prev=watch.get(y*P.length+x)
    if(prev)pairs.push([prev,normal])
    watch.set(x*P.length+y,normal)
   }
  }
  assert(pairs.length>6000)
  const X=new V(),Y=new V(),Z=new V()
  return ()=>{
   for(const [i,j,k,n] of tri){
    X.fromArray(P,3*i)
    n.crossVectors(Y.fromArray(P,3*j).sub(X),Z.fromArray(P,3*k).sub(X)).normalize()
   }
   let reverse=0
   for(const [u,v] of pairs)if(u.dot(v)<0)reverse++
   return reverse
  }
 }
 Object.assign(globalThis,{target:{style:{}},reticle:{style:{},classList:{toggle(){}}}})
 for(const args of [[112,0,180,5,false,135,2],[122,5,180,6,true,134,5],
  [150,0,180,5,false,84,177],[168,8,180,5,true,44,170],[130,6,207,6,true,111,4],[112,-10,155,5,false,131,3],
  [112,0,180,5,false,135,2,true],[168,8,180,5,true,44,170,true]]){
  const id=args[3]
  const fixed=!!args[7]
  prepare(...args)
  const check=faces(id)
  const c=rig[id].main,edge=c.edges[0],{a:root,b:n,len}=edge
  if(args[0]===112){
   grab={c,n,edge,k:1,x:n.x,y:n.y,startX:n.x,startY:n.y,spatial:true,height:n.lift,zero:n.lift,roll:0,raise:0}
   trackGrip(grab)
  }
  let peak=0,slip=0,clear=Infinity,reverse=0,error=0
  for(let i=0;i<122;i++){
   if(grab&&i<57){
    const f=bodyPoint(new V(),d,n.bx,167,8),w=Math.min(1,i/25)
    grab.x=lerp(grab.startX,f.x,w);grab.y=lerp(grab.startY,f.y,w)
    grab.height=lerp(grab.zero,f.z-bindHeight(id,n),w)
   }else if(grab){letGo(grab,false);grab=null}
   if(fixed&&i===49){
    grab??={c,n,edge,k:1,x:n.x,y:n.y,startX:n.x,startY:n.y,spatial:true,height:n.lift,zero:n.lift,roll:0,raise:0}
    assert(a.controls.pinDrag())
   }
   simulate(fixed,fixed&&!!(i%2))
   if(i%15===0)render()
   if(i<11)continue
   const hip=vb(id,root),knee=vb(id,n)
   const v=bodyVector(new V(),d,knee.x-hip.x,knee.y-hip.y,knee.z-hip.z,true,278)
   peak=Math.max(peak,Math.acos(clamp(v.y/v.length(),-1,1))/D)
   slip=Math.max(slip,hip.distanceTo(pointAt(id,root)),Math.abs(v.length()-len))
   clear=Math.min(clear,knee.z-spineDeck(knee.x,knee.y,knee.z))
   if(fixed&&i>=49){
    error=a.anchors.rows[0].target.distanceTo(knee)
    assert(error<3,'pin fought a supporting contact')
   }
   if(i%15===0)reverse=Math.max(reverse,check())
  }
  console.log(args.join('/'),'peak',peak.toFixed(1),'clearance',clear.toFixed(1),'socket error',slip.toFixed(3),'folds',reverse)
  assert(peak<135&&slip<.2&&clear>9.9)
  assert(error<1.3)
  assert.equal(reverse,0)
 }
}
