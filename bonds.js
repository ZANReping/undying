// Both contact tools attach to a material point, even on a moving
// finger. The rigid-body impulse and local tissue response are separate.
function makeBonds(T,model,patient,loose,props,touch){
 const V=T.Vector3,Q=T.Quaternion
 const pins=[],undoPose=[],bent=[],root=new T.Group()
 const d=new V(),x=new V(),y=new V(),z=new V(),world=new V(),local=new V(),pull=new V()
 const B=patient.mesh.geometry.attributes.bindPoint.array
 const Z=new V(0,0,1),Y=new V(0,1,0)
 const elastic=makeElastic(T,props,loose)
 const {precision}=patient
 const label=a=>a.data.name||'接触点'
 model.add(root);root.name='橡皮筋与双面胶'
 let first=null,book=null
 function prepare(site,tie,rubber=false){
  if(!touch.read(site))return false
  if(site.data.local){
   if(site.wrap?.contact)site.wrap=null
   site.neck=false
   site.tied=tie
   site.radius=site.data.joint?.r||Math.min(15,Math.max(1.4,(site.obj.radius||8)*.48))
   return true
  }
  // Knitted stitches and interior-only picks have no body chart.
  if(!site.data.bind)return false
  if(site.anchor!==site.at||site.chain!==site.c){
   site.at=site.anchor;site.c=site.chain
   const q=touch.asHit(site)
   site.pin=null;site.patch=null;site.wrap=null
   site.neck=rubber&&neckBandTarget(q)
   const digit=precision.digit(q)
   const limb=!!q.c?.edges
   if(digit){
    const {chain}=digit
    const base=chain.map(b=>b.bend)
    site.pin={op:digit,vector:new V(),base,angles:base.slice(),splay:chain.splay,fan:chain.splay}
    site.radius=digit.zone==='toe'?(digit.f===0?3.18:2.26):(digit.f===4?2.52:1.99)
    if(tie)site.pin.ring=precision.loop(digit)
    site.data.name=digit.label
   }else if(site.neck){
    site.radius=12
    site.data.name='颈部'
   }else{
    site.radius=limb?clamp(profile(q.region,q.y)[1]*.81,3,20):5
    if(!site.data.name)site.data.name=regions[q.p]
   }
   if(!rubber&&(!tie||!digit)){
    const op={zone:q.hair?'hair':q.fabric?'cloth':'skin'}
    site.patch=precision.patch(q,op)
   }
  }
  return true
 }
 function make(data){
  const tie=data.type===13
  const row={data,tie,a:touch.make(data.a),b:touch.make(data.b),axis:new V(),tension:0,
   old:0,frame:0,rest:data.rest||0,stretch:0,active:false}
  row.mesh=tie?bandMesh():tapeMesh(!!data.lid)
  if(data.lid)patient.face.fixedLids[data.lid.slot]=data.lid
  if(tie)row.mesh.material.color.set(data.color||'#ffde9a')
  root.add(row.mesh);pins.push(row)
  return row
 }
 function discard(row){
  const {lid}=row.data
  if(lid&&patient.face.fixedLids[lid.slot]===lid)patient.face.fixedLids[lid.slot]=null
  row.active=false
  row.mesh.removeFromParent()
  row.mesh.geometry.dispose();row.mesh.material.dispose()
  pins.splice(pins.indexOf(row),1)
 }
 function cancel(){
  if(first){discard(first);first=null}
 }
 function clear(){
  cancel()
  for(const row of pins.slice())discard(row)
  resetDigits()
  for(const patch of undoPose.reverse())patch.revert()
  undoPose.length=0
 }
 function hydrate(){
  if(book===s.bonds&&book)return
  clear();patient.face.lidPreview=null;book=s.bonds=Array.isArray(s.bonds)?s.bonds:[]
  for(const data of book)if(data.a&&(data.type===13?data.b||data.loop:data.type===14)){
   if(data.lid){
    const r=data.lid
    if(data.type!==14||r.side!==0&&r.side!==1||typeof r.upper!=='boolean'||
     r.slot!==r.side*2+Number(!r.upper)||patient.face.fixedLids[r.slot]||
     ![r.dx,r.dy,r.dz,r.x,r.grip,r.shut,r.press].every(Number.isFinite))continue
   }
   make(data)
  }
 }
 function fixLid(){
  const lid=patient.face.lidPreview
  if(!lid||neckJoint.body.gone)return
  hydrate()
  const previous=pins.find(r=>r.data.lid?.slot===lid.slot)
  if(previous)detach(previous)
  const name=(lid.side?'左':'右')+(lid.upper?'上眼睑':'下眼睑')
  const data={type:14,a:{name,p:0},lid}
  book.push(data);make(data);patient.face.lidPreview=null
  if(s.sound)sfx(14,null,{bond:true})
  return name+'已用透明胶带固定。橡皮擦可以揭下。'
 }
 function removeLids(){
  patient.face.lidPreview=null
  for(const row of pins.slice())if(row.data.lid)detach(row)
 }
 function put(type,q,cfg){
  hydrate()
  const preview=patient.face.lidPreview
  if(type===14&&preview){
   const x=(q.x-314)/.956,d=Math.abs(x-.46),y=52+(q.y-60)/.955
   if(q.p===0&&!q.hair&&!q.back&&q.depthZ>18&&y>=54&&y<=77&&d>6&&d<24&&+(x>.46)===preview.side)return fixLid()
   patient.face.lidPreview=null
  }
  const site=touch.contact(q),tie=type===13
  if(!site||!prepare(site,tie,tie))return '此处无法固定。'
  if(tie&&!site.chain&&!site.neck&&!site.obj?.mobile&&!site.data.loose)return '请选择指趾、四肢、颈部或小物件。'
  const data=site.data
  data.name??=site.obj?.label
  const info={type,color:cfg.color,strength:cfg.strength,a:data}
  if(!tie){
   const row=make(info);row.a=site
   // Already touching is not the next contact. A surface that was
   // present at placement must leave before it may engage the adhesive.
   const found=meet(site)
   if(found)info.block=key(found)
   book.push(info)
   if(s.sound)sfx(14)
   return '已贴在'+label(site)+'。让另一表面碰到透明胶面。'
  }
  if(!first){
   first=make(info);first.a=site
   if(s.sound)sfx(13,null,{first:true})
   return site.neck?'再次点颈部可单独套上，也可以点选另一端。':'已套住'+label(site)+'，请点选另一端。'
  }
  const a=first.a
  if(!prepare(a,true,true)){cancel();return '起点已改变，请重新选择。'}
  if(a.neck&&site.neck&&(!neckJoint.mark||a.node===site.node)){
   first.data.loop=true
   book.push(first.data);first=null
   if(s.sound)sfx(13)
   return '橡皮筋已套在颈部。'
  }
  if(a.pos.distanceTo(site.pos)<1.18||a.pin&&site.pin&&a.pin.op.chain===site.pin.op.chain||
    a.obj&&a.obj===site.obj)return '请选择不同的两个位置。'
  const row=first
  row.b=site;row.data.b=data
  row.rest=row.data.rest=clamp(a.pos.distanceTo(site.pos)*.29,1,13.6)
  book.push(row.data);first=null
  if(s.sound)sfx(13)
  return label(a)+'和'+label(site)+'已连接。'
 }
 // Detach only the selected row. Rebuilding the whole list would
 // reset the velocity of every other stretched band in the room.
 function detach(row){
  const i=book.indexOf(row.data)
  if(i<0||!pins.includes(row))return
  discard(row);book.splice(i,1)
  return {data:row.data,i}
 }
 function reattach(edit){
  hydrate()
  if(book.includes(edit.data))return
  if(edit.data.lid){
   if(patient.face.fixedLids[edit.data.lid.slot]||neckJoint.body.gone)return
  }else if(!touch.available(edit.data.a)||!touch.available(edit.data.b))return
  book.splice(edit.i,0,edit.data)
  const restored=make(edit.data)
  // Eraser undo restores the original stack position. Tool undo
  // should still remove whichever piece the player placed last.
  pins.pop();pins.splice(edit.i,0,restored)
 }
 function forget(key){
  hydrate()
  for(const row of pins.slice())if(row.data.a.item===key||row.data.b?.item===key){
   if(row===first)cancel()
   else detach(row)
  }
 }
 function undo(type){
  if(first&&type===13){cancel();return true}
  const row=pins.findLast(r=>r.data.type===type)
  if(!row)return false
  detach(row)
  return true
 }
 function adjust(type,cfg){
  const row=pins.findLast(r=>r.data.type===type)
  if(!row)return
  row.data.strength=cfg.strength
  if(type===13)row.mesh.material.color.set(row.data.color=cfg.color)
 }
 function key(site){
  const d=site.data
  if(d.item||d.loose)return d.item||d.loose
  const finger=precision.digit(touch.asHit(site))
  return ['skin',d.region,d.cap?.y??'',d.cap?.free?'b':'a',finger?.f??''].join('-')
 }
 function meet(a){
  // Test actual triangles and oriented prop shapes. Skip near neighbours
  // in material space, including both copies of a UV seam.
  const p=local.copy(a.pos).addScaledVector(a.normal,1.11),d=a.data
  const close=touch.closest(p,3.44,(id,i,j,k)=>{
   if(d.item||id!==d.region||!d.bind)return true
   if(a.pin){
    const finger=a.pin.op.f
    const u=precision.digitAt(id,i),v=precision.digitAt(id,j),w=precision.digitAt(id,k)
    if(u===finger||v===finger||w===finger)return false
    if(u>=0&&v>=0&&w>=0)return true
   }
   if(d.cap&&patient.mesh.geometry.attributes.section.getW(i)>.5&&
    patient.mesh.geometry.attributes.hitPage.getX(i)!==d.tile)return true
   for(const v of [i,j,k]){
    const dx=B[v*3]-d.bind[0],dy=B[v*3+1]-d.bind[1],dz=B[v*3+2]-d.bind[2]
    if(dx*dx+dy*dy+dz*dz<=15*15)return false
   }
   return true
  })
  if(close){
   const b=touch.contact(close)
   if(b&&b.pos.distanceToSquared(a.pos)<22&&b.normal.dot(a.normal)<.44)return b
  }
  let best=3.58,nearest=null
  for(const item of props.list){
   if(item===a.obj||p.x<item.x0-best||p.x>item.x1+best||p.y<item.y0-best||p.y>item.y1+best||
    p.z<item.z0-best||p.z>item.z1+best)continue
   for(const v of item.volumes){
    const u=v.axis
    const rx=p.x-v.cx,ry=p.y-v.cy,rz=p.z-v.cz
    let sx=rx*u[0]+ry*u[1]+rz*u[2],sy=rx*u[3]+ry*u[4]+rz*u[5],sz=rx*u[6]+ry*u[7]+rz*u[8]
    sy=clamp(sy,-v.hy,v.hy)
    if(v.type==='cylinder'){
     const f=Math.min(1,v.hx/(Math.hypot(sx,sz)||1))
     sx*=f;sz*=f
    }else{sx=clamp(sx,-v.hx,v.hx);sz=clamp(sz,-v.hz,v.hz)}
    x.set(v.cx+u[0]*sx+u[3]*sy+u[6]*sz,v.cy+u[1]*sx+u[4]*sy+u[7]*sz,v.cz+u[2]*sx+u[5]*sy+u[8]*sz)
    const l=x.distanceTo(p)-v.r
    if(l<best){
     best=l
     x.addScaledVector(y.subVectors(p,x).normalize(),v.r);x.y*=-1
     nearest=touch.contact({item,world:x})
    }
   }
  }
  if(nearest)return nearest
  for(const b of loose.pieces.values())if(b!==a.obj&&s.loose?.[b.key]&&!s.loose[b.key].gone&&p.distanceTo(b.p)<b.radius+3){
   x.subVectors(p,b.p).normalize().multiplyScalar(b.radius).add(b.p);x.y*=-1
   return touch.contact({loose:b,world:x})
  }
 }
 function resetDigits(){
  for(const [e,f] of bent)e.bonded[f]=null
  bent.length=0
 }
 function strain(site,dir,tie){
  if(site.pin){
   const c=site.pin,{e,f,length}=c.op
   d.copy(dir).clampLength(0,length*.91)
   const active=e.bonded??=[]
   d.y*=-1
   // The resultant of several loops must not depend on which loop
   // happened to be drawn last.
   if(active[f]){
    const prior=active[f]
    d.add(prior.vector).clampLength(0,length*.91)
    precision.move(d,0,prior)
   }else{
    precision.move(d,0,c)
    active[f]=c;bent.push([e,f])
   }
  }
  if(site.patch&&dir.lengthSq()>.0001){
   const r=site.patch.R*(tie?.21:.5)
   world.copy(dir).clampLength(0,r);world.y*=-1
   site.patch.deform(world,0)
   undoPose.push(site.patch)
  }
 }
 function impulse(a,v){
  const obj=a.obj,n=a.node,c=a.chain
  if(obj){
   if(obj.fixed||obj.held||obj.active||!obj.velocity||obj.cord?.enabled||v.lengthSq()<.00001)return
   if(obj.mobile&&obj.sleep)props.wake(obj)
   if(a.data.loose){obj.rest=false;obj.settling=false}
   obj.velocity.addScaledVector(v,.88/Math.max(.85,Math.sqrt(obj.mass||1))).clampLength(0,12)
   if(obj.mobile){
    if(a.tied&&a.data.joint)d.fromArray(a.data.joint.c).applyQuaternion(obj.q)
    else d.subVectors(a.pos,obj.pos)
    d.cross(v).multiplyScalar(.53/obj.inertia)
    obj.spin.add(d).clampLength(0,.17)
   }
  }else if(n&&n!==grab?.n){
   if(a.neck&&!neckJoint.mark){
    // Resolve the head's share in the moving shoulder frame. Apply
    // vertical load as a bounded angular impulse, never a longer neck.
    const h=spine.head,t=trunk.upper
    if(h!==grab?.n){
     bodyVector(d,t,v.x,v.y,v.z,true,128)
     h.x+=d.x*.19;h.y+=d.y*.19
     const b=h.cervical??={pitch:0,yaw:0,vp:0,vy:0,nod:0,vn:0}
     b.vp=clamp(b.vp-d.z*.008,-.052,.052)
    }
    if(t!==grab?.n&&movableTorso()){
     t.vx+=v.x*.13;t.vy+=v.y*.13;t.vz+=v.z*.14
    }
   }else if(c){
    c.resting=null
    const y=a.data.bind[1],e=c.edges.find(b=>y<=b.b.by)||c.edges.at(-1)
    const t=clamp((y-e.a.by)/(e.b.by-e.a.by||1),0,1)
    for(const p of [e.a,e.b]){
     if(!p.invMass||p===grab?.n)continue
     const k=p===e.b?Math.max(t,!e.a.invMass?1:0):1-t
     p.x+=v.x*k;p.y+=v.y*k;p.lift=(p.lift||0)+v.z*k
    }
   }else if(n===spine.head){
    n.x+=v.x*.37;n.y+=v.y*.37
    if(neckJoint.mark)n.vz+=v.z*.43
   }else if(n===trunk.upper||n.mark){
    if(n!==trunk.upper||movableTorso()){n.vx+=v.x*.26;n.vy+=v.y*.26;n.vz+=v.z*.28}
   }
  }
 }
 function shipping(row){
  const loads=s.binLoads
  return loads&&(loads[row.data.a.item]||loads[row.data.b?.item])
 }
 // Reconstruct undeformed material contacts between render frames. The
 // visible patch may stretch to meet the other end; using that patch as
 // the rest point would make each display refresh lengthen the adhesive.
 const tapes=[],separation=new V(),relative=new V(),twist=new V()
 function locate(site,bind=false){
  const h=site.lock??={point:new V(),delta:new V(),speed:new V()}
  const {obj:o,node:n,chain:c}=site,d=site.data
  const p=h.point,v=h.speed.setScalar(0)
  h.kind=h.weight=0;h.held=false
  if(o){
   const loose=!!d.loose
   if(loose||o.mobile){
    const mesh=loose?o.mesh:o.group
    p.fromArray(d.local).multiply(mesh.scale).applyQuaternion(mesh.quaternion)
    if(loose&&o.compression){
     p.x*=1+o.compression*.36;p.y*=1+o.compression*.36;p.z*=1-o.compression
    }
    p.add(mesh.position)
    if(!o.fixed&&o.velocity&&!o.cord?.enabled){
     h.kind=loose?4:2
     h.held=loose?o.active:o.held
     h.weight=h.held?.22:1/Math.max(.85,Math.sqrt(o.mass||1))
     v.copy(o.velocity)
    }
   }else p.copy(site.pos)
  }else if(c&&n){
   if(bind){
    const y=d.bind[1],e=h.edge=c.edges.find(e=>y<=e.b.by)||c.edges.at(-1)
    h.k=clamp((y-e.a.by)/(e.b.by-e.a.by||1),0,1)
   }
   const {a,b}=h.edge,k=h.k
   p.set(lerp(a.x,b.x,k),lerp(a.y,b.y,k),lerp(nodeHeight(c.id,a),nodeHeight(c.id,b),k))
   v.set(lerp(a.x-a.px,b.x-b.px,k),lerp(a.y-a.py,b.y-b.py,k),lerp(a.liftV||0,b.liftV||0,k))
   h.denom=(a.invMass?(1-k)**2:0)+(b.invMass?k*k:0)
   if(h.denom>.008){
    h.kind=1;h.held=c===grab?.c;h.weight=h.held?.19:.79
   }
  }else if(n){
   p.set(n.x,n.y,n.z||0)
   if(n===spine.head||n.mark||movableTorso()){
    h.kind=1;h.held=grab?.n===n;h.weight=h.held?.17:.43
    v.set(n.vx||0,n.vy||0,n.vz||0)
   }
  }else p.copy(site.pos)
  if(n&&!o){
   if(bind)h.delta.subVectors(site.pos,p)
   p.add(h.delta)
  }
  return h
 }
 function usable(row){
  if(!row.active||row.tie||shipping(row))return false
  const {a,b}=row
  if(a.obj&&a.obj===b.obj||a.chain&&a.chain===b.chain&&a.lock.edge===b.lock.edge)return false
  if(a.obj?.mobile&&props.items.get(a.obj.key)!==a.obj||b.obj?.mobile&&props.items.get(b.obj.key)!==b.obj)return false
  if(a.data.loose&&loose.pieces.get(a.data.loose)!==a.obj||b.data.loose&&loose.pieces.get(b.data.loose)!==b.obj)return false
  return true
 }
 function push(site,amount,kick,phase){
  const o=site.obj,h=site.lock,n=site.node
  if(o){
   if(phase===2){
    if(o.sleep)props.wake(o)
    o.pos.addScaledVector(separation,amount)
    props.sync(o)
   }else{
    o.rest=o.settling=false;o.idle=0
    o.p.addScaledVector(separation,amount)
   }
   o.velocity.addScaledVector(separation,kick).clampLength(0,10)
  }else if(site.chain){
   site.chain.resting=null
   const {a,b}=h.edge
   shift(a,(1-h.k)/h.denom)
   shift(b,h.k/h.denom)
   function shift(v,w){
    if(!v.invMass)return
    const s=clamp(amount*w,-3.5,3.5),q=s-clamp(kick*w,-1.7,1.7)
    v.x+=separation.x*s;v.y+=separation.y*s;v.lift=(v.lift||0)+separation.z*s
    // Move the previous sample too. Positional stabilization is not
    // stored kinetic energy and must not launch the limb on release.
    v.px+=separation.x*q;v.py+=separation.y*q
    if(v.prevLift!=null)v.prevLift+=separation.z*q
   }
  }else if(n){
   n.x+=separation.x*amount;n.y+=separation.y*amount
   if(n===spine.head){
    n.px+=separation.x*(amount-kick);n.py+=separation.y*(amount-kick)
   }else{
    n.vx+=separation.x*kick;n.vy+=separation.y*kick
   }
   if(n!==spine.head||neckJoint.mark){n.z+=separation.z*amount;n.vz+=separation.z*kick}
  }
 }
 // Project the short bond inside the corresponding collision pass. A
 // grip itself has finite compliance, so dragging against a fixed point
 // is limited even though neither end accepts a normal external impulse.
 function project(phase,dt){
  for(const row of tapes){
   if(!(row.mask&phase)||!usable(row))continue
   const a=locate(row.a),b=locate(row.b)
   const u=row.adhesion,dist=separation.subVectors(b.point,a.point).length()
   // A film also resists shear across its contact area. Reduce relative
   // spin, leaving common tumbling motion unaffected.
   if(phase===2&&row.a.obj?.mobile&&row.b.obj?.mobile){
    const l=row.a.obj,r=row.b.obj
    const wl=l.held||l.fixed||l.sleep?0:a.weight,wr=r.held||r.fixed||r.sleep?0:b.weight
    if(wl+wr){
     twist.subVectors(r.spin,l.spin).multiplyScalar((1-Math.exp(-dt*(.87+1.9*u)))/(wl+wr))
     l.spin.addScaledVector(twist,wl);r.spin.addScaledVector(twist,-wr)
    }
   }
   const gap=dist-row.slack
   if(gap<.002||!(a.weight+b.weight))continue
   separation.multiplyScalar(1/dist)
   const motion=relative.subVectors(b.speed,a.speed).dot(separation)
   const gain=1-Math.exp(-(1.9+5.7*u)*dt)
   const move=Math.min(gap*gain,phase===4?11:19*dt)
   const damp=clamp(Math.max(0,motion)*gain+Math.min(.2,move*.055),0,6.5)
   const w=a.weight/(a.weight+b.weight)
   if(a.kind===phase)push(row.a,move*w,damp*w,phase)
   if(b.kind===phase)push(row.b,move*(w-1),damp*(w-1),phase)
  }
 }
 // Limit the pulling spring, not the cursor. A constrained drag remains
 // reversible even after the pointer has moved far beyond the joint.
 function limitGrip(g){
  // The pointer interpolation stores its goal across ticks. Restrict a
  // temporary solver copy so an immovable end cannot wind up that spring.
  if(!g.spatial)return g
  const grip=g
  for(const row of tapes){
   if(!(row.mask&1)||!usable(row))continue
   const contact=s=>s.chain?s.chain===g.c:s.node===g.n
   const first=contact(row.a)
   if(!first&&!contact(row.b))continue
   const a=locate(first?row.a:row.b),b=locate(first?row.b:row.a)
   if(!a.kind||a.held&&b.held)continue
   const v=separation.subVectors(a.point,b.point)
   let x,y,z,l=0
   if(g.edge){
    const {edge:e,k}=g
    x=lerp(e.a.x,e.b.x,k)
    y=lerp(e.a.y,e.b.y,k)
    z=lerp(e.a.lift||0,e.b.lift||0,k)
    l=Math.abs(lerp(e.a.by,e.b.by,k)-lerp(a.edge.a.by,a.edge.b.by,a.k))
   }else{
    x=g.n.x;y=g.n.y
    z=g.n===spine.head?g.n.z-g.headZ:g.n.z
   }
   const limit=row.slack+(b.weight?13:1.5)+Math.min(l*.24,26)
   v.x+=g.x-x;v.y+=g.y-y;v.z+=g.height-z
   if(v.lengthSq()<=limit*limit)continue
   v.setLength(limit).add(b.point).sub(a.point)
   if(g===grip)g={...grip}
   g.x=x+v.x;g.y=y+v.y;g.height=z+v.z
  }
  return g
 }
 function limitLoose(o){
  // A pendulum uses the instantaneous pointer position, not the spring
  // used for props. Constrain its target before transmitting the load.
  for(const row of tapes){
   if(!(row.mask&4)||!usable(row))continue
   const first=row.a.obj===o
   if(!first&&row.b.obj!==o)continue
   const a=locate(first?row.a:row.b),b=locate(first?row.b:row.a)
   const r=row.slack+(b.weight?9:.22+.76*(1-row.adhesion))
   const d=separation.subVectors(b.point,a.point),l=d.length()
   if(l>r)o.p.addScaledVector(d,(l-r)/l)
  }
 }
 function resist(p,offset){
  for(const row of tapes){
   if(!(row.mask&2)||!usable(row))continue
   const first=row.a.obj===p
   if(!first&&row.b.obj!==p)continue
   const a=locate(first?row.a:row.b),b=locate(first?row.b:row.a)
   const d=separation.subVectors(a.point,b.point)
   const range=b.weight?lerp(33,3,footSoft(1,6,d.length())):.37+2.8*(1-row.adhesion)
   const limit=row.slack+range
   if(d.add(offset).lengthSq()>limit*limit){
    offset.copy(d.setLength(limit)).add(b.point).sub(a.point)
    if(p.chase)p.chase=0
   }
  }
 }
 function step(){
  tapes.length=api.mask=0
  if(!pins.length)return
  elastic.step(pins,impulse)
  for(const row of pins){
   if(!row.tie){
    if(!usable(row))continue
    const a=locate(row.a),b=locate(row.b)
    row.mask=a.kind|b.kind
    if(!row.mask)continue
    const u=row.adhesion=clamp((row.data.strength??65)*.01,0,1)
    row.slack=.55+1.37*(1-u)**2
    if(a.point.distanceTo(b.point)>row.slack+.13){
     if(a.kind===2&&row.a.obj.sleep)props.wake(row.a.obj)
     if(b.kind===2&&row.b.obj.sleep)props.wake(row.b.obj)
    }
    api.mask|=row.mask
    tapes.push(row)
    continue
   }
   if(!row.active||row.tension<=.001||shipping(row))continue
   const same=row.a.chain&&row.a.chain===row.b.chain||row.a.obj&&row.a.obj===row.b.obj
   if(same)continue
   // Each endpoint can yield. Clamp the impulse, not the separation:
   // collapsing a wide gap in one solver step injects angular energy.
   const f=row.tension
   pull.copy(row.axis).multiplyScalar(f)
   impulse(row.a,pull);impulse(row.b,pull.negate())
  }
 }
 function restore(){
  if(book!==s.bonds||!book)hydrate()
  const any=!!undoPose.length
  for(let j=undoPose.length-1;j>=0;j--)undoPose[j].revert()
  undoPose.length=0
  return any
 }
 function inherit(){
  hydrate()
  pose(!root.visible,true)
 }
 function pose(inside,rebind=false){
  if(!rebind){
   hydrate();resetDigits()
   root.visible=!inside&&!!pins.length
  }
  if(!pins.length||inside&&!rebind)return false
  const F=patient.surfaceIndex
  let refit=false
  for(const row of pins){
   const {a,mesh,tie,data}=row
   if(data.lid){
    mesh.visible=!inside&&!neckJoint.body.gone&&shapeLid(row)
    continue
   }
   if(rebind){
    const changed=touch.inherit(a),other=touch.inherit(row.b)
    if(!changed&&!other)continue
    if(inside){row.active=mesh.visible=false;continue}
   }
   row.active=mesh.visible=false
   if(!prepare(a,tie,tie))continue
   if(!row.b&&!tie){
    if(!refit){F.moved(false,false);refit=true}
    const m=meet(a)
    if(!m&&data.block){delete data.block;if(typeof save==='function')save()}
    if(m&&key(m)!==data.block){
     delete data.block
     row.b=m;data.b=m.data
     if(s.sound)sfx(14,null,{bond:true})
     if(typeof save==='function')save()
     if(typeof say==='function')say('胶面已粘合，拖动可拉伸。')
    }
   }
   const b=row.b
   if(b&&!prepare(b,tie,tie))continue
   mesh.visible=true
   if(b&&shipping(row)){
    // A temporary transfer to the recycler is reversible. Show the
    // connection but don't pull the load or the other end out of place.
    row.old=row.tension=row.stretch=0
   }else if(b){
    row.active=true
    if(!tie){locate(a,true);locate(b,true)}
    row.axis.subVectors(b.pos,a.pos)
    const len=row.axis.length(),u=(data.strength??65)*.01
    row.axis.normalize()
    const stretch=Math.max(0,len-(tie?row.rest:.56))
    const change=row.old?clamp(len-row.old,-5,5):0
    row.old=len;row.stretch=stretch
    // Keep the strength control effective even at the force ceiling.
    row.tension=clamp((stretch*(tie?.096:.184)+change*.12)*(.12+.88*u),0,tie?.88+.12*u:1)
    const k=stretch*(tie?.59:.71)*u
    pull.copy(row.axis).multiplyScalar(k)
    strain(a,pull,tie);strain(b,pull.negate(),tie)
    touch.read(a);touch.read(b)
   }
   if(data.loop)row.tension=clamp((data.strength??65)*.01,0,1)
   if(tie){
    row.drape=!!(a.chain||a.neck||b&&(b.chain||b.neck||overSkin(a,b,row.cable)))
    if(!refit&&(a.pin||b&&row.drape)){F.moved(false,false);refit=true}
    shapeBand(row)
   }
   else shapeTape(row)
  }
  return !!undoPose.length
 }
 function surface(count,indices,material){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage))
  g.setIndex(indices)
  const o=new T.Mesh(g,material)
  o.raycast=()=>{};o.frustumCulled=false;o.receiveShadow=true
  return o
 }
 const samples=40,turns=8
 const path=Array.from({length:samples},()=>new V())
 const ca=Array.from({length:turns},(_,i)=>Math.cos(2*Math.PI*i/turns))
 const sa=Array.from({length:turns},(_,i)=>Math.sin(2*Math.PI*i/turns))
 function bandMesh(){
  const idx=[]
  for(let i=0;i<elastic.size;i++)for(let j=0;j<turns;j++){
   const k=i*turns,m=(i+1)%elastic.size*turns,n=(j+1)%turns
   idx.push(k+j,k+n,m+j,k+n,m+n,m+j)
  }
  const m=surface(elastic.size*turns,idx,new T.MeshPhongMaterial({shininess:26,specular:0x373132,side:T.DoubleSide}))
  m.castShadow=true;m.name='橡皮筋'
  return m
 }
 const A=new V(),C=new V(),direction=new V(),perp=new V(),normal=new V()
 const boundary=new Float64Array(samples)
 const cx=Array.from({length:samples},(_,i)=>Math.cos(2*Math.PI*i/samples))
 const cy=Array.from({length:samples},(_,i)=>Math.sin(2*Math.PI*i/samples))
 const invSin=1/cy[1]
 const forward=new V(),back=new V(),across=new V()
 function hoop(site,center,axis){
  const r=site.radius,joint=site.data.joint
  if(joint&&site.obj){
   center.fromArray(joint.c).applyQuaternion(site.obj.q).add(site.obj.pos)
   axis.fromArray(joint.axis).applyQuaternion(site.obj.q)
   return r
  }
  if(site.pin?.ring){
   const measured=site.pin.ring(center,axis)
   if(measured>.61&&axis.lengthSq()>.5)return clamp(measured,r*.62,r*1.72)
  }
  axis.setScalar(0)
  center.copy(site.pos).addScaledVector(site.normal,-r+.45)
  return r
 }
 let wrap
 // Keep bands between distant props cheap. Enter skin fitting only
 // when their swept bounds reach a live part of the character.
 function overSkin(a,b,cable){
  const p=a.pos,q=b.pos,r=Math.max(a.radius,b.radius)+6+(cable?.peak||0)
  const x0=Math.min(p.x,q.x)-r,x1=Math.max(p.x,q.x)+r
  const y0=Math.min(p.y,q.y)-r,y1=Math.max(p.y,q.y)+r
  const z0=Math.min(p.z,q.z)-r,z1=Math.max(p.z,q.z)+r
  for(const part of simulation.groups){
   if(!part.off&&part.x1>=x0&&part.x0<=x1&&part.y1>=y0&&part.y0<=y1&&
      part.z1>=z0&&part.z0<=z1)return true
  }
  return false
 }
 function shapeBand(row){
  const {a,b,mesh}=row,g=mesh.geometry
  if(row.drape){
   wrap??=makeBandFitter(T,patient,{remember(layer){undoPose.push(layer)}},elastic,hoop)
   elastic.draw(wrap(row),g,ca,sa)
   return
  }
  row.cache=row.seat=null
  const r=hoop(a,A,forward),h=b?hoop(b,C,back):r
  if(!b){C.copy(A);back.copy(forward)}
  normal.copy(a.normal)
  if(b&&normal.dot(b.normal)>-.1)normal.add(b.normal).normalize()
  direction.subVectors(C,A)
  if(forward.dot(back)<0)back.negate()
  across.addVectors(forward,back).normalize()
  const span=direction.length()
  if(span<.28){
   direction.crossVectors(normal,across)
   if(direction.lengthSq()<.03)direction.set(1,0,0)
  }
  direction.normalize()
  perp.crossVectors(across,direction)
  if(perp.lengthSq()<.18)perp.copy(normal).projectOnPlane(direction)
  else if(perp.dot(normal)<0)perp.negate()
  if(perp.lengthSq()<.05)perp.copy(Math.abs(direction.z)>.85?Y:Z).projectOnPlane(direction)
  perp.normalize()
  const gauge=clamp(Math.min(r,h)*.135,.47,1.31)/(1+row.tension*.28)
  // Far from skin, use the original round-pin envelope.
  z.crossVectors(perp,direction).normalize()
  for(let j=0;j<samples;j++)boundary[j]=Math.max(r,h+cx[j]*span)+gauge*.62
  for(let j=0;j<samples;j++){
   const k=(j+1)%samples
   const dx=(boundary[j]*cy[k]-boundary[k]*cy[j])*invSin
   const dy=(boundary[k]*cx[j]-boundary[j]*cx[k])*invSin
   path[j].copy(A).addScaledVector(direction,dx).addScaledVector(perp,dy)
  }
  const cable=elastic.fit(row,path,z,gauge,A,C,r,h)
  elastic.draw(cable,g,ca,sa)
 }
 const {tapeMesh,shapeTape,shapeLid}=makeAdhesive(T,patient,touch,surface)
 hydrate()
 const api=simulation.bonds={pins,restore,pose,step,inherit,forget,project,resist,limitGrip,limitLoose,mask:0}
 return {pins,elastic,put,fixLid,removeLids,cancel,clear,undo,detach,reattach,adjust,step,pose,restore,hydrate,prepare,impulse,strain,hoop,
  // A compression and a localized pull may overlap. Unwind both in
  // exact reverse order before posing the underlying scan again.
  remember(layer){undoPose.push(layer)},get first(){return first}}
}
