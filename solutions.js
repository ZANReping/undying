// Bed coordinates, +Z upward. The nozzle supplies a curved falling
// column. Its impact wets the moving chart, or feeds a finite reservoir
// behind an opening. The liquid is drawn separately from the ink atlas.
function makeSolutions(T,model,patient,loose,controls,touch,blood=null){
 const V=T.Vector3
 const root=new T.Group(),channels=new Map()
 root.name='溶液 · 液柱和液面';model.add(root)
 const optics=makeWaterOptics(T,controls.renderCamera||controls.camera)
 const wet=()=>waterMaterial(T,false,optics)
 const jet=makeLiquidColumn(T,root,controls.camera,optics),{tube}=jet
 const etch=makeEtching(touch)
 // An almost flat free surface with a raised meniscus at the rim.
 // All receptacles share this mould; fill and tilt belong to the pool.
 const section=[[0,-.7],[.76,-.6],[.95,-.43],[1,-.09],[1,.06],[.978,.21],
  [.938,.245],[.891,.148],[.83,.071],[.69,.025],[.46,.005],[0,0]]
 const poolGeo=new T.LatheGeometry(section.map(p=>new T.Vector2(...p)),40)
 poolGeo.rotateX(Math.PI*.5)
 const flow=makeRunoff(T,patient,touch,root,etch,optics),{drops}=flow,film=drops
 const Z=new V(0,0,1)
 const a=new V(),b=new V(),c=new V(),normal=new V()
 const tint=new T.Color(),ink=patient.ink
 let current=null,last=-1,old=null,n=-1,volume=0
 function accept(q){
  if(!q||q.c?.gone||q.loose&&s.loose?.[q.loose.key]?.gone)return false
  return !!(q.anchor||q.cranial||q.organ||q.loose||q.attire?.kind==='sock'&&q.needle)
 }
 function build(row){
  const mesh=new T.Mesh(poolGeo,wet())
  mesh.onBeforeRender=optics.capture
  mesh.renderOrder=15;mesh.raycast=()=>{};mesh.name='积液 · '+row.label
  root.add(mesh)
  const obj={mesh,amount:0,site:touch.make(row.data),row,spill:0,potency:0,slope:new V(),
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
  p.potency=row.wash?0:lerp(p.potency,!replay&&row.acid?1:0,f)
  // On replay apply net volume before clamping. A tilted inlet can
  // admit more than one full basin over the course of a single pour.
  const change=(row.wash?-1.58:1)*(replay?amount:accepted)
  p.amount=clamp(p.amount+change-(replay?row.drained||0:0),0,1)
  if(!replay)row.volume+=accepted
  p.reactive=p.amount>0&&(!!p.reactive||!!row.acid&&amount>0)
  p.row=row
  // Subsequent pours can enter at a different point on the rim.
  if(p.site?.data!==row.data)p.site=touch.make(row.data)
  return row.wash?amount:amount-accepted
 }
 function reset(){
  for(const p of channels.values()){
   p.mesh.removeFromParent();p.mesh.material.dispose()
  }
  channels.clear();flow.clear();jet.clear();etch.clear()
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
   op.jet=!!cfg.jet
   op.tint={color:cfg.color,opacity:cfg.opacity,mu:v,wash:cfg.wash,jet:op.jet,
    acid:!!(s.solvent&&cfg.acid&&!cfg.wash),direction:jet.direction}
   op.sprayAt=now
   op.feed=0;op.total=0
  }
  if(op.channel?.key==='mouth')patient.face.inlet=.62
  current=op
  const pulse=op.jet?.81+.18*Math.sin(now*.043):1
  const amount=step*.00135*(.43+r*.14)*(1.52-v)*pulse
  op.mu=v;op.flow=r;op.total+=amount
  const splash=!op.channel&&now>=op.sprayAt
  if(splash)op.sprayAt=now+(op.jet?68:170)*(1+.8*v)
  const spray=first&&op.channel?Math.min(.004,amount*.09):splash?amount*(op.jet?.15:.058)*(1-.71*v):0
  let out=amount-spray
  const ch=op.channel
  if(ch){
   const items=op.ink.pools??=[]
   let row=items.find(x=>x.key===ch.key)
   if(!row){
    row={key:ch.key,label:ch.label,r:ch.r,depth:ch.depth,volume:0,color:cfg.color,opacity:cfg.opacity,
     wash:cfg.wash,acid:op.tint.acid,mu:v,data:op.hit.data}
    items.push(row)
    if(typeof say==='function')say(ch.label+(cfg.wash?' · 冲洗中':' · 液面上升中'))
   }
   const unit=Math.max(.31,ch.r*.136)
   out=unit*add(row,out/unit)
  }
  if(op.tint.acid)etch.wet(op.hit,amount,1.54+r*(op.jet?.53:.82),true)
  if(cfg.wash){
   etch.neutralize(op.hit,1.7+r)
   flow.rinse(op.hit,r)
   blood?.rinse(op.hit,1.75+r)
  }
  // Ordinary pours never enter the paint atlas. A rinse is a
  // subtractive mask on the brush layer, separate from tattoo ink.
  if(q.anchor&&cfg.wash){
   const width=r*(.89+.36*(1-v)*Math.min(1,op.total))
   ink.strokeAt(q,width,link&&!!op.last)
  }
  op.feed+=out
  if(spray){
   const n=op.jet&&spray>.002?2:1
   for(let k=0;k<n;k++)flow.emit(op.hit,op.tint,spray/n,op.ink,true)
  }
  if(op.feed>.025||first&&op.feed>0){
   const pieces=Math.min(3,Math.ceil(op.feed/.08))
   for(let k=0;k<pieces;k++)flow.emit(op.hit,op.tint,op.feed/pieces,op.ink)
   op.feed=0
  }
 }
 function pause(){current=null}
 function clearSurface(){
  pause();jet.clear();flow.clear();etch.clear()
  // A previous fill is inert on reload. Record the remaining amount
  // as drained so that clearing residual solution survives hydration.
  for(const p of channels.values())if(p.reactive){
   p.reactive=false
   p.row.drained=(p.row.drained||0)+p.amount;p.amount=p.potency=p.spill=0;p.mesh.visible=false
  }
 }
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
  if(inside)return
  jet.update(current&&accept(current.q)&&touch.read(current.hit)?current:null,t,dt)
  for(const p of channels.values()){
   const {row,mesh,site,mu}=p
   p.potency=Math.max(0,p.potency-dt*.00052)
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
     flow.emit(site,{mu,color:mesh.material.color,opacity:mesh.material.opacity*100,acid:p.potency>.15},p.spill,null)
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
  flow.update(dt,current);etch.update(dt)
  const point=current?.hit?.pos||flow.active[0]?.pos
  optics.focus(point||channels.values().next().value?.mesh.position)
 }
 return {pour,update,accept,pause,undo:reset,clearSurface,end,channels,root,tube,drops,film,flow,jet,etch,optics,
  get moving(){return !!(current||tube.visible||flow.active.length||flow.sheet.films||etch.active)},
  get volume(){return current?.total??volume}}
}
