// node tests/continuity.cjs --retained-joints
// Throw a deliberately over-flexed material frame into the regular joint
// projection. A rigid turn of the entire component must leave all stops
// and both left/right anatomical directions unchanged.
{
 const V=THREE.Vector3,Q=THREE.Quaternion,P=a.ward.props,R=a.remnants
 const archive=new Map(),count=P.list.length
 wardArchive.ok=()=>true
 wardArchive.put=async(k,v)=>archive.set(k,structuredClone(v))
 wardArchive.get=async k=>structuredClone(archive.get(k))
 wardArchive.forget=async()=>{}
 Object.assign(s,{outfit:'gym',training:{retain:{active:1}},marks:[],loose:{},motion:true,pain:0,detail:true,footwear:barePair(),mobility:100})
 const tick=n=>{while(n--)simulate();a.render(1020)}
 const apply=marks=>{s.marks=marks;markRevision++;rebuildRig();tick(6)}
 const cut=(id,y)=>({p:id,id,i:7,cut:true,...cutSite(id,y)})
 tick(26)
 apply([cut(1,150),cut(2,150),cut(5,324),cut(6,324)])
 assert.equal(R.capture(),4);apply([])
 const Z=new V(0,0,1),X=new V(1,0,0)
 const close=(x,y,e=.004)=>assert(Math.abs(x-y)<e,x+' vs '+y)
 function force(root,j,kind,angle,rot=0){
  const {bones}=archive.get(root.key),art=root.articulation,{bodies,links}=art
  const l=links[j],a=l.parent,b=l.child
  const q=new Q().setFromAxisAngle(X,rot).multiply(new Q().setFromAxisAngle(Z,rot*.38))
  for(const [i,p] of bodies.entries()){
   p.q.copy(q);p.spin.setScalar(0);p.velocity.setScalar(0)
   p.pos.fromArray(bones[i].center).sub(new V().fromArray(bones[0].center)).applyQuaternion(q).add(new V(740,110,300))
  }
  const right=a.right,front=new V().crossVectors(right,a.forward)
  const target=a.forward.clone().applyAxisAngle(kind==='side'?front:right,angle)
  const around=new Q().setFromUnitVectors(b.forward,target).premultiply(q).multiply(q.clone().invert())
  const pivot=l.a.clone().applyQuaternion(q).add(a.p.pos)
  for(const p of bodies.slice(j+1)){
   let ancestor=p.slot
   while(ancestor>j+1)ancestor=bones[ancestor].parent
   if(ancestor!==j+1)continue
   p.q.premultiply(around)
   p.pos.sub(pivot).applyQuaternion(around).add(pivot)
  }
  // No external gravity or scenery. Isolate the actual substep solver.
  const steps=bodies.length>3?180:50
  for(let n=0;n<steps;n++){art.prepare(1/3);art.solve(1/3);art.finish(1/3)}
  const actual=b.forward.clone().applyQuaternion(b.p.q).applyQuaternion(a.p.q.clone().invert())
  const u=actual.dot(right),v=actual.dot(a.forward),w=actual.dot(front)
  const gap=l.a.clone().applyQuaternion(a.p.q).add(a.p.pos).distanceTo(l.b.clone().applyQuaternion(b.p.q).add(b.p.pos))
  assert(gap<.02,'joint opened '+gap)
  return {swing:a.forward.angleTo(actual),pitch:Math.atan2(w,v),up:Math.asin(w),yaw:wrap(Math.atan2(-u,v)-l.neutral),u}
 }
 for(const [key,root] of R.items){
  const {bones}=archive.get(key),id=bones[0].id,leg=id>=5
  const [proximal,distal]=root.articulation.links
  for(const [i,b] of bones.entries()){
   const n=i?root.articulation.links[i-1].child:proximal.parent
   close(n.right.length(),1);close(n.forward.dot(n.right),0)
   assert(n.right.dot(new V().fromArray(b.right))>.9999)
  }
  const push=(j,k,t)=>{
   const level=force(root,j,k,t),turned=force(root,j,k,t,Math.PI)
   for(const name in level)close(level[name],turned[name],.00001)
   return level
  }
  const bend=push(0,'pitch',2.55),reverse=push(0,'pitch',-2.59),sideways=push(0,'side',1.47)
  const tip=push(1,'pitch',1.5),down=push(1,'pitch',-1.49),sideTip=push(1,'side',1.33)
  if(leg){
   assert(bend.pitch<=.095&&reverse.pitch>=-2.21&&reverse.pitch<-1.45)
   for(const m of [bend,reverse,sideways]){
    const room=.118+.062*clamp(-m.pitch,0,1)
    assert(Math.abs(m.u+Math.sin(proximal.neutral))<=room+.004)
   }
   for(const m of [tip,down,sideTip]){
    const ellipse=(m.up/(m.up<0?.505:.343))**2+(m.yaw/.385)**2
    assert(ellipse<1.025,'ankle passed stop '+ellipse)
   }
   assert(tip.up>.28&&down.up<-.42)
  }else{
   assert(bend.swing<2.29&&reverse.swing<2.29&&reverse.up>=-.425)
   for(const m of [tip,down,sideTip]){
    const yaw=m.yaw*-side(id)
    assert(m.swing<1.365&&yaw>=-1.075&&yaw<=1.145)
   }
  }
  s.mobility=75
  const stiff=push(1,'pitch',1.50)
  assert(stiff.up<tip.up-.04,'mobility setting ignored')
  s.mobility=100
  console.log('OK retained joints',id,'turnover and hard stops',...[leg?bend.pitch:bend.swing,leg?reverse.pitch:reverse.swing,tip.up,down.up,stiff.up].map(v=>v.toFixed(3)))
  assert(distal.child.p.q.toArray().every(Number.isFinite))
 }
 // A legacy frame may have its material chart and link centres, but
 // lack all transverse axes. Verify recovery without using the live rig.
 const rows=structuredClone(s.remnants),old=archive.get(rows[0].id)
 const saved=new V().fromArray(old.bones[0].right)
 for(const b of old.bones){delete b.right;delete b.rest}
 R.clear();s.remnants=rows
 const recovered=makeRemnants(THREE,a.model,a.patient,a.loose,P)
 recovered.ready.then(()=>{
  assert(!recovered.warning)
  const root=recovered.items.get(rows[0].id)
  assert(root.articulation.links[0].parent.right.dot(saved)>.90)
  const m=force(root,1,'pitch',1.52,Math.PI)
  assert(m.swing<1.37)
  for(const part of [...recovered.items.values()])assert(recovered.discard(part.articulation.bodies[1]))
  assert.equal(P.list.length,count);assert.equal(s.remnants.length,0)
  console.log('OK archived frame migration and removal via interior link')
  apply([{id:0,p:0,i:7,neck:true,cut:true,y:neckLine,x:314}])
  assert.equal(R.capture(),1)
  const body=[...R.items.values()][0],{links}=body.articulation
  assert.equal(links.length,14)
  for(const [j,link] of links.entries()){
   if(!link.spine&&!(link.leg&&link.key===0))continue
   const lateral=force(body,j,'side',1.29,Math.PI)
   const back=force(body,j,'pitch',-1.22)
   if(link.spine){
    assert(Math.abs(lateral.u)<.32&&Math.abs(back.pitch)<link.maxBend+.01)
   }else{
    const spread=Math.asin(lateral.u)*link.sign
    assert(spread<.88&&spread>-.43&&back.pitch>-.575)
   }
   console.log('OK material-frame spine or hip',j,lateral.u.toFixed(3),back.pitch.toFixed(3))
  }
  R.clear()
  assert.equal(P.list.length,count)
 })
}
