// Bed coordinates, +Z upward. The nozzle supplies a curved falling
// column. Its impact wets the moving chart, or feeds a finite reservoir
// behind an opening. The liquid is drawn separately from the ink atlas.
function makeSolutions(T,model,patient,loose,controls,touch){
 const V=T.Vector3
 const root=new T.Group(),channels=new Map()
 root.name='溶液 · 液柱和液面';model.add(root)
 const wet=()=>waterMaterial(T)
 const size=34,ring=14,count=(size+1)*ring
 const streamGeo=new T.BufferGeometry(),xyz=new T.BufferAttribute(new Float32Array(3*count),3)
 xyz.setUsage(T.DynamicDrawUsage)
 streamGeo.setAttribute('position',xyz)
 const ix=[]
 for(let j=0;j<size;j++)for(let k=0;k<ring;k++){
  const i=j*ring+k,l=j*ring+(k+1)%ring
  ix.push(i,i+ring,l,i+ring,l+ring,l)
 }
 streamGeo.setIndex(ix)
 const tube=new T.Mesh(streamGeo,wet())
 // An almost flat free surface with a raised meniscus at the rim.
 // All receptacles share this mould; fill and tilt belong to the pool.
 const section=[[0,-.7],[.76,-.6],[.95,-.43],[1,-.09],[1,.06],[.978,.21],
  [.938,.245],[.891,.148],[.83,.071],[.69,.025],[.46,.005],[0,0]]
 const poolGeo=new T.LatheGeometry(section.map(p=>new T.Vector2(...p)),40)
 poolGeo.rotateX(Math.PI*.5)
 const flow=makeRunoff(T,patient,touch,root),{drops}=flow,film=drops
 tube.visible=false;tube.raycast=()=>{};tube.frustumCulled=false;tube.renderOrder=19;root.add(tube)
 const Z=new V(0,0,1),X=new V(1,0,0),Y=new V(0,1,0)
 const a=new V(),b=new V(),c=new V(),d=new V(),up=new V(),normal=new V(),side=new V(),front=new V()
 const tint=new T.Color(),ink=patient.ink
 let current=null,last=-1,old=null,n=-1,volume=0,tail=0,flight=0
 function accept(q){
  if(!q||q.c?.gone||q.loose&&s.loose?.[q.loose.key]?.gone)return false
  return !!(q.anchor||q.cranial||q.organ||q.loose)
 }
 function build(row){
  const mesh=new T.Mesh(poolGeo,wet())
  mesh.renderOrder=15;mesh.raycast=()=>{};mesh.name='积液 · '+row.label
  root.add(mesh)
  const obj={mesh,amount:0,site:touch.make(row.data),row,spill:0,slope:new V(),
   drift:new V(),at:new V(),moving:false}
  channels.set(row.key,obj)
  return obj
 }
 function add(row,amount,replay=false){
  const p=channels.get(row.key)||build(row)
  const accepted=row.wash?Math.min(p.amount/1.58,amount):Math.min(1-p.amount,amount)
  const f=clamp(accepted/(p.amount+accepted||1),0,1)
  const mat=p.mesh.material
  mat.color.lerp(tint.set(row.wash?'#99d8e4':row.color),f)
  mat.opacity=lerp(mat.opacity,.01*row.opacity,f)
  p.mu=lerp(p.mu??row.mu,row.mu,f)
  // On replay apply net volume before clamping. A tilted inlet can
  // admit more than one full basin over the course of a single pour.
  const change=(row.wash?-1.58:1)*(replay?amount:accepted)
  p.amount=clamp(p.amount+change-(replay?row.drained||0:0),0,1)
  if(!replay)row.volume+=accepted
  p.row=row
  // Subsequent pours can enter at a different point on the rim.
  if(p.site?.data!==row.data)p.site=touch.make(row.data)
  return row.wash?amount:amount-accepted
 }
 function reset(){
  for(const p of channels.values()){
   p.mesh.removeFromParent();p.mesh.material.dispose()
  }
  channels.clear();flow.clear();tail=0
  old=s.inks;n=old?.length||0
  for(const entry of old||[])if(entry.pools)for(const row of entry.pools)add(row,row.volume,true)
 }
 function pour(op,cfg,now,link){
  const q=op.q
  if(!accept(q))return
  if(old!==s.inks)reset()
  if(op.source!==q){
   if(op.hit&&op.feed>0&&op.q.world.distanceToSquared(op.source.world)>9){
    flow.emit(op.hit,op.tint,op.feed,op.ink);op.feed=0
   }
   op.source=q;op.hit=touch.contact(q)
   op.channel=touch.passage(q)
   if(q.loose)op.channel={key:'loose-'+q.loose.key,label:q.loose.label,r:Math.min(8,q.loose.radius),depth:.42}
   if(!op.hit)return
  }
  if(!op.hit||!touch.read(op.hit))return
  const v=cfg.viscosity*.01,r=cfg.size*.5,first=!op.pourTip
  const step=first?32:clamp(now-op.lastPour,0,60)
  op.lastPour=now
  if(!op.pourTip)op.pourTip=new V()
  if(first){
   tube.material.color.set(cfg.wash?'#99d8e4':cfg.color)
   tube.material.opacity=.01*cfg.opacity
   op.tint={color:cfg.color,opacity:cfg.opacity,mu:v,wash:cfg.wash}
   op.feed=0;op.total=0
  }
  if(op.channel?.key==='mouth')patient.face.inlet=.62
  current=op;tail=0
  const amount=step*.00135*(.43+r*.14)*(1.52-v)
  op.mu=v;op.flow=r;op.total+=amount
  const spray=first&&op.channel?Math.min(.004,amount*.09):0
  let out=amount-spray
  const ch=op.channel
  if(ch){
   const items=op.ink.pools??=[]
   let row=items.find(x=>x.key===ch.key)
   if(!row){
    row={key:ch.key,label:ch.label,r:ch.r,depth:ch.depth,volume:0,color:cfg.color,opacity:cfg.opacity,
     wash:cfg.wash,mu:v,data:op.hit.data}
    items.push(row)
    if(typeof say==='function')say(ch.label+(cfg.wash?' · 冲洗中':' · 液面上升中'))
   }
   const unit=Math.max(.31,ch.r*.136)
   out=unit*add(row,out/unit)
  }
  // Ordinary pours never enter the paint atlas. A rinse is a
  // subtractive mask on the brush layer, separate from tattoo ink.
  if(q.anchor&&cfg.wash){
   const width=r*(.89+.36*(1-v)*Math.min(1,op.total))
   ink.strokeAt(q,width,link&&!!op.last)
  }
  op.feed+=out
  if(spray)flow.emit(op.hit,op.tint,spray,op.ink,true)
  if(op.feed>.025||first&&op.feed>0){
   const pieces=Math.min(3,Math.ceil(op.feed/.08))
   for(let k=0;k<pieces;k++)flow.emit(op.hit,op.tint,op.feed/pieces,op.ink)
   op.feed=0
  }
 }
 function trace(op,t){
  const s=op.hit,mu=op.mu,r=op.flow
  // Deflect the nozzle to one side of the aim point while the stream
  // accelerates vertically. Its tip and the bottle share the endpoint.
  const cam=controls.camera
  const reach=clamp(cam.position.distanceTo(op.q.world)*.117,11,58)
  side.copy(X).applyQuaternion(cam.quaternion);side.y*=-1
  up.copy(Y).applyQuaternion(cam.quaternion);up.y*=-1
  const v=op.gripSide??1
  const target=s.pos
  normal.copy(s.normal)
  if(normal.dot(a.copy(cam.position).multiply(b.set(1,-1,1)).sub(target))<0)normal.negate()
  const tip=a.copy(target).addScaledVector(Z,reach*.79).addScaledVector(side,reach*.41*v)
   .addScaledVector(up,reach*.32).addScaledVector(normal,reach*.21)
  op.pourTip.copy(tip);op.pourTip.y*=-1
  const speed=t*.018*(1.13-.81*mu),radius=.31+Math.sqrt(r)*(.494+.162*mu)
  const bend=reach*(.62-.36*mu)
  const velocity=front.subVectors(target,tip).addScaledVector(Z,bend).length()
  for(let j=0;j<=size;j++){
   const u=j/size,h=Math.sin(u*Math.PI),fall=u*(1-u)*bend
   b.lerpVectors(tip,target,u).addScaledVector(Z,fall).addScaledVector(side,h*Math.sin(speed-6*u)*(.24-.15*mu))
   c.subVectors(target,tip).addScaledVector(Z,(1-2*u)*bend)
   // A conserved flux narrows the accelerating stream. Transport the
   // cross section continuously along the arc without a frame flip.
   const neck=Math.sqrt(velocity/Math.max(.01,c.length()))
   c.normalize()
   if(!j)d.crossVectors(c,Math.abs(c.x)<.92?X:Y).normalize()
   else d.projectOnPlane(c).normalize()
   front.crossVectors(c,d)
   const w=radius*neck*(1+.036*Math.sin(u*16-speed)+1.46*footSoft(.87,1,u))
   for(let k=0;k<ring;k++){
    const x=k*2*Math.PI/ring
    const f=w*Math.sin(x),l=w*Math.cos(x)
    xyz.setXYZ(j*ring+k,b.x+d.x*f+front.x*l,b.y+d.y*f+front.y*l,b.z+d.z*f+front.z*l)
   }
  }
  xyz.needsUpdate=true;updateSurfaceNormals(streamGeo)
  tube.visible=true
  flight=clamp(Math.sqrt(reach*(.62-.36*mu)*2/.526)*16.67,65,196)
  streamGeo.setDrawRange(0,ix.length)
 }
 function pause(){if(current)tail=flight;current=null}
 function end(keep,op){
  if(keep&&op.hit&&op.feed>0)flow.emit(op.hit,op.tint,op.feed,op.ink)
  if(keep)n=(s.inks?.length||0)+Number(!!(op.ink?.pools?.length||op.ink?.path?.length||op.ink?.dots?.length))
  volume=op.total||0;pause()
  if(!keep)reset()
 }
 function update(t,inside){
  if(old!==s.inks)reset()
  else if(!current&&n!==(s.inks?.length||0)){
   // Painting a separate stroke need not evaporate a moving puddle.
   if(n<s.inks.length&&s.inks.slice(n).every(row=>row.tool!==17))n=s.inks.length
   else reset()
  }
  root.visible=!inside
  const dt=last<0?16.67:clamp(t-last,1,76)
  last=t
  tube.visible=false
  if(inside)return
  if(current&&accept(current.q)&&touch.read(current.hit))trace(current,t)
  else if(tail>0){
   // The last part of the stream continues along the same ballistic
   // path after the nozzle closes.
   tail=Math.max(0,tail-dt)
   const from=ring*6*Math.floor(size*(1-tail/flight))
   streamGeo.setDrawRange(from,ix.length-from);tube.visible=tail>0
  }
  for(const p of channels.values()){
   const {row,mesh,site,mu}=p
   mesh.visible=p.amount>.001&&touch.read(site)&&!site.chain?.gone&&(!row.data.loose||!!s.loose?.[row.data.loose]&&!s.loose[row.data.loose].gone)
   if(!mesh.visible)continue
   // A pick on an internal surface can be well below the rim. Let
   // the same inlet as rigid contact define the liquid's free plane.
   const port=patient.interior?.follow(row.key,site.pos)
   if(!port&&(row.key.startsWith('window-')||!touch.exists(row.key))){mesh.visible=false;continue}
   let depth=row.depth,radius=row.r
   normal.copy(site.normal)
   if(port){
    normal.copy(port.n)
    const point=site.pos
    point.addScaledVector(normal,c.subVectors(port.o,point).dot(normal))
    const h=patient.interior.sample(point.x,point.y,point.z,0,port.head,port.key)
    if(!h&&port.lids){mesh.visible=false;continue}
    if(h){
     if(h.limit<0)point.addScaledVector(normal,-h.limit)
     depth=Math.max(0,Math.min(depth,h.limit))
     radius=Math.min(row.r,Math.max(.18,h.clearance))
    }
   }
   // The lower lip limits fill height. Incline the opening and its
   // contents drain, faster for a thin solution and a wide mouth.
   const lip=row.key==='mouth',closed=lip&&patient.face.open<.21
   const slope=Math.sqrt(Math.max(0,1-normal.z*normal.z))
   const ratio=radius/Math.max(1,depth)
   const cap=normal.z<=0||depth<=0?0:clamp(1-slope*ratio/normal.z,0,1)
   if(!closed&&p.amount>cap+.0001){
    const loss=(p.amount-cap)*(1-Math.exp(-dt/(132+mu*532)))
    p.amount-=loss;row.drained=(row.drained||0)+loss
    p.spill+=loss*Math.max(.31,row.r*.136)
    if(p.spill>.015||p.amount<=cap+.001){
     flow.emit(site,{mu,color:mesh.material.color,opacity:mesh.material.opacity*100},p.spill,null)
     p.spill=0
    }
   }
   const amount=p.amount
   const height=(amount-1)*Math.min(depth*.83,radius*.79)
   const f=1-Math.exp(-dt/(63+mu*173))
   p.h=lerp(p.h??height,height,f)
   mesh.position.copy(site.pos).addScaledVector(normal,p.h+.054)
   // A free liquid surface seeks horizontal. Capillary retention is
   // stronger in a narrow neck, so it follows the opening farther.
   if(normal.z>0)normal.lerp(Z,.82-.34*mu).normalize()
   // A change of contact velocity tilts the surface transiently.
   // Viscous contents recover more slowly and suppress the overshoot.
   if(!p.moving){p.moving=true;p.slope.copy(normal);p.at.copy(site.pos)}
   a.subVectors(site.pos,p.at).multiplyScalar(16.67/dt).clampLength(0,3)
   b.subVectors(a,p.drift).projectOnPlane(normal).multiplyScalar(.105-.055*mu)
   p.drift.lerp(a,.32);p.at.copy(site.pos)
   p.slope.lerp(normal,f).addScaledVector(b,f*1.7).normalize()
   mesh.quaternion.setFromUnitVectors(Z,p.slope)
   const wave=current?.channel?.key===row.key?.071*Math.sin(.022*t):0
   const r=radius*(.58+.32*Math.sqrt(amount))*(1+wave)
   mesh.scale.set(lip?r*1.7:r,lip?r*.54:r,.21+r*(.081+mu*.103))
   if(closed)mesh.visible=false
  }
  flow.update(dt,current)
 }
 return {pour,update,accept,pause,undo:reset,end,channels,root,tube,drops,film,flow,get volume(){return current?.total??volume}}
}
