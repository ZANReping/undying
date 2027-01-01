// Table coordinates: +Y points down the bed, +Z points up from it.
// Capture collision shapes from the scene before batching its draw calls.
// Boxes preserve the complete orientation, including the tilted CRT.
// Cylinders have flat end caps. Tubes are chains of overlapping capsules.
function createFixtures(T,room){
 const parts=[],items=[],cables=[],rails=[],recipes=new WeakMap()
 const anchors=new Map(),byName=Object.create(null),furniture=new Set()
 const ground={x:314,y:303,hx:114,hy:310,r:12}
 const wall=wardWalk
 let revision=0,objects=null,spatialVersion=0
 const finite=Number.isFinite
 function shape(mesh,spec){
  recipes.set(mesh,spec)
  return mesh
 }
 // The raised handles and the two end hoops have their own broad-phase
 // bounds. The empty reaches between handles are deliberately passable.
 function guard(...meshes){
  const rail={tag:'rail',volumes:[]}
  for(const mesh of meshes)recipes.get(mesh).guard=rail
  rails.push(rail)
 }
 function register(key,label,group,hx,hy,r,tether){
  const {x,y}=group.position
  const item={key,label,group,baseX:x,baseY:y,x,y,hx,hy,r,tether,volumes:[]}
  group.name=label
  anchors.set(group,item)
  byName[key]=item;items.push(item)
  return item
 }
 function owner(object){
  for(let p=object;p&&p!==room;p=p.parent)if(anchors.has(p))return anchors.get(p)
  return null
 }
 function bounds(g){
  spatialVersion++
  g.x0=g.y0=g.z0=Infinity;g.x1=g.y1=g.z1=-Infinity
  for(const v of g.volumes){
   g.x0=Math.min(g.x0,v.x0);g.x1=Math.max(g.x1,v.x1)
   g.y0=Math.min(g.y0,v.y0);g.y1=Math.max(g.y1,v.y1)
   g.z0=Math.min(g.z0,v.z0);g.z1=Math.max(g.z1,v.z1)
  }
 }
 function tube(g,a,b,r){
  const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z
  a.k=b.k=0
  g.volumes.push({type:'tube',a,b,x,y,z,r,l2:x*x+y*y+z*z,g,
   x0:Math.min(a.x,b.x)-r,x1:Math.max(a.x,b.x)+r,
   y0:Math.min(a.y,b.y)-r,y1:Math.max(a.y,b.y)+r,
   z0:Math.min(a.z,b.z)-r,z1:Math.max(a.z,b.z)+r})
 }
 function sample(g,path,r,matrix=null){
  // Curves are sampled in the same parameterisation as TubeGeometry.
  const count=path.points.length*4
  let prev=path.getPointAt(0)
  if(matrix)prev.applyMatrix4(matrix)
  let tangent=null
  for(let i=1;i<=count;i++){
   const q=path.getPointAt(i/count)
   if(matrix)q.applyMatrix4(matrix)
   if(i<count){
    const next=path.getPointAt((i+1)/count)
    if(matrix)next.applyMatrix4(matrix)
    tangent=next.clone().sub(q).normalize()
    const axis=q.clone().sub(prev).normalize()
    if(g.tag!=='rail'&&tangent.dot(axis)>.9994)continue
   }
   tube(g,prev,q,r)
   prev=q
  }
 }
 function capture(group,item){
  const host=item||{tag:'frame',volumes:[]}
  const inv=room.matrixWorld.clone().invert()
  group.traverse(mesh=>{
   const spec=recipes.get(mesh)
   if(!spec)return
   const g=spec.guard||host
   const matrix=inv.clone().multiply(mesh.matrixWorld)
   if(spec.type==='tube'){sample(g,spec.path,spec.r,matrix);return}
   const {type}=spec
   const q=new T.Vector3(),rot=new T.Quaternion(),scale=new T.Vector3()
   matrix.decompose(q,rot,scale)
   const axis=new T.Matrix3().setFromMatrix4(new T.Matrix4().makeRotationFromQuaternion(rot)).elements
   const hx=spec.w*.5,hy=spec.h*.5,hz=spec.d*.5
   const extent=i=>Math.abs(axis[i])*hx+Math.abs(axis[3+i])*hy+Math.abs(axis[6+i])*hz
   const w=extent(0),h=extent(1),d=extent(2),r=spec.r||0
   g.volumes.push({type,axis,cx:q.x,cy:q.y,cz:q.z,hx:hx-r,hy:hy-r,hz:hz-r,r,g,
    x0:q.x-w,x1:q.x+w,y0:q.y-h,y1:q.y+h,z0:q.z-d,z1:q.z+d})
  })
  if(host.volumes.length){bounds(host);parts.push(host)}
 }
 // The near point of a finite segment on a rounded box or a capped
 // cylinder minimises a convex signed distance. Bracket its zero slope
 // in the object's own basis. This also handles long, thin shelves and
 // short clipped segments that would fall between discrete samples.
 function closestSolid(a,b,hit){
  const m=b.axis,u=a.a.x-b.cx,v=a.a.y-b.cy,w=a.a.z-b.cz
  const x=u*m[0]+v*m[1]+w*m[2],y=u*m[3]+v*m[4]+w*m[5],z=u*m[6]+v*m[7]+w*m[8]
  const dx=a.x*m[0]+a.y*m[1]+a.z*m[2],dy=a.x*m[3]+a.y*m[4]+a.z*m[5],dz=a.x*m[6]+a.y*m[7]+a.z*m[8]
  const cylinder=b.type==='cylinder'
  let lo=0,hi=1,t=0,nx=0,ny=0,nz=0,d=0
  const rounds=a.l2<.00001?0:10
  for(let k=0;k<=rounds;k++){
   const px=x+dx*t,py=y+dy*t,pz=z+dz*t
   const sy=py>=0?1:-1
   const fy=Math.abs(py)-b.hy
   if(cylinder){
    const radial=Math.sqrt(px*px+pz*pz)
    const fx=radial-b.hx,ex=Math.max(0,fx),ey=Math.max(0,fy)
    let r=0
    if(ex+ey>.00001){
     d=Math.sqrt(ex*ex+ey*ey);r=ex/d;ny=sy*ey/d
    }else if(fy>fx){d=fy;ny=sy}
    else{d=fx;ny=0;r=1}
    nx=radial>.00001?r*px/radial:r;nz=radial>.00001?r*pz/radial:0
   }else{
    const fx=Math.abs(px)-b.hx,fz=Math.abs(pz)-b.hz
    const ex=Math.max(0,fx),ey=Math.max(0,fy),ez=Math.max(0,fz)
    const sx=px>=0?1:-1,sz=pz>=0?1:-1
    if(ex+ey+ez>.00001){
     d=Math.sqrt(ex*ex+ey*ey+ez*ez)
     nx=sx*ex/d;ny=sy*ey/d;nz=sz*ez/d
    }else if(fx>fy&&fx>fz){d=fx;nx=sx;ny=nz=0}
    else if(fy>fz){d=fy;ny=sy;nx=nz=0}
    else{d=fz;nz=sz;nx=ny=0}
   }
   if(k===rounds)break
   const slope=nx*dx+ny*dy+nz*dz
   if(Math.abs(slope)<.00001||(t===0&&slope>0)||(t===1&&slope<0))break
   if(slope>0)hi=t;else lo=t
   t=k===0?1:(lo+hi)*.5
  }
  const depth=a.r+b.r-d
  if(depth<=hit.depth)return
  hit.depth=depth;hit.k=lerp(a.a.k,a.b.k,t)
  hit.x=m[0]*nx+m[3]*ny+m[6]*nz
  hit.y=m[1]*nx+m[4]*ny+m[7]*nz
  hit.z=m[2]*nx+m[5]*ny+m[8]*nz
  hit.a=a;hit.b=b
 }
 function pair(a,b,hit){
  if(b.type==='tube')closestContact(a,b,hit)
  else closestSolid(a,b,hit)
 }
 function overlap(g,p,h){
  if(g.off||disjoint(g,p))return
  for(const b of p.volumes){
   if(disjoint(g,b))continue
   for(const a of g.spans)if(a.r&&!disjoint(a,b))pair(a,b,h)
  }
 }
 // The solver revisits the same spans up to 18 times per step. Retain
 // only objects within an expanded envelope. This is a broad phase, so
 // all overlaps and contacts still use the current, unexpanded volumes.
 const candidates=new WeakMap()
 function nearby(g){
  let box=candidates.get(g)
  if(!box){
   box={version:-1,list:[]}
   candidates.set(g,box)
  }
  if(box.version===spatialVersion&&g.x0>=box.x0&&g.x1<=box.x1&&g.y0>=box.y0&&g.y1<=box.y1&&g.z0>=box.z0&&g.z1<=box.z1)return box.list
  box.x0=g.x0-9;box.x1=g.x1+9;box.y0=g.y0-9;box.y1=g.y1+9;box.z0=g.z0-9;box.z1=g.z1+9
  box.list.length=0;box.version=spatialVersion
  for(let i=0;i<parts.length;i++)if(!disjoint(box,parts[i]))box.list.push(parts[i])
  return box.list
 }
 // A shin resting on a rounded cart edge can slide along it under
 // passive joint tension. Resolve slip in the tangent plane at the
 // measured contact. Use only the current normal impulse, so there
 // is no anchor to release when the support moves away.
 function legFriction(g,hit,w,force){
  const {c,e}=g
  if(!e||c.id<5||c.free||!c.overhang||c.guide||c.resting||grab?.c===c||
     hit.z<=.15||!trunk.upper.frame.grounded)return
  const {a,b}=e,{x,y,z,k}=hit
  const dx=lerp(a.x-a.px,b.x-b.px,k),dy=lerp(a.y-a.py,b.y-b.py,k)
  const dz=lerp(a.lift-a.prevLift,b.lift-b.prevLift,k)
  const normal=dx*x+dy*y+dz*z
  const u=dx-x*normal,v=dy-y*normal,t=dz-z*normal,slip=Math.hypot(u,v,t)
  if(!(slip>.00001&&slip<2.6))return
  const drag=Math.min(1/w,.45*force/slip)*footSoft(2.6,.96,slip)
  const m=a.invMass*(1-k)*drag,n=b.invMass*k*drag
  // Tangential motion carries no new vertical support impulse.
  if(m){a.x-=u*m;a.y-=v*m;a.lift=Math.max(a.lower??0,a.lift-t*m)}
  if(n){b.x-=u*n;b.y-=v*n;b.lift=Math.max(b.lower??0,b.lift-t*n)}
 }
 const h={depth:0}
 function solve(g){
  if(g.off)return 0
  let peak=0
  const near=nearby(g)
  for(let i=0;i<near.length;i++){
   const p=near[i]
   if(disjoint(g,p)||p.machine&&p.ignore(g))continue
   h.depth=0
   overlap(g,p,h)
   if(h.depth<=.002)continue
   const {k,x,y,z,depth}=h
   if(p.mobile&&p.ignore?.(g))continue
   const loose=p.mobile&&!p.fixed&&!p.held&&!(g.e?.foot&&footBearing(p,h))
   if(h.a?.sense)articulation.load(h.a,x,y,z,loose?.26*depth:depth)
   if(loose){
    // The lightweight item yields to a hand. Resolve its surface once
    // in the rigid step, not on every pass of the limb solver.
    if(depth>.27&&(!p.dock||depth>.54))objects?.press(p,h)
    continue
   }
   const w=contactMass(g,k,z)
   if(w<.015)continue
   const force=Math.min(6,depth*.89/w)
   resolveVolume(g,k,x,y,z,force,Math.min(6.2,depth),h.a)
   if(p.key&&!p.mobile&&!p.machine)legFriction(g,h,w,force)
   simulation.contacts++;simulation.roomContacts++
   peak=Math.max(peak,depth)
  }
  return peak
 }
 // Upper envelope of the actual bent tubes and grips, dilated by the
 // radius of a support sample. On a sloping capsule, the highest tangent
 // lies slightly uphill from the closest point in horizontal projection.
 function railHeight(x,y,r=0){
  if(!bedPresent())return -Infinity
  if(x<201-r||x>427+r||y< -3-r||y>609+r)return -Infinity
  let high=-Infinity
  for(let i=0;i<rails.length;i++){
   const p=rails[i]
   if(x<p.x0-r||x>p.x1+r||y<p.y0-r||y>p.y1+r)continue
   const volumes=p.volumes
   for(let j=0;j<volumes.length;j++){
    const b=volumes[j]
    if(x<b.x0-r||x>b.x1+r||y<b.y0-r||y>b.y1+r||high>=b.z1+r)continue
    if(b.type==='tube'){
     const u=x-b.a.x,v=y-b.a.y,w=b.x*b.x+b.y*b.y,rr=(b.r+r)**2
     let k=b.z>0?1:0
     if(w>.000001){
      const mid=(u*b.x+v*b.y)/w,s=rr-(u-mid*b.x)**2-(v-mid*b.y)**2
      if(s<0)continue
      k=clamp(mid+b.z*Math.sqrt(s/(w*b.l2)),0,1)
     }
     const h=rr-(u-k*b.x)**2-(v-k*b.y)**2
     if(h>=0)high=Math.max(high,b.a.z+k*b.z+Math.sqrt(h))
    }else{
     // The grips are axis-aligned and the four collars face upward.
     const pole=b.type==='cylinder',dx=x-b.cx,dy=y-b.cy
     const x0=pole?Math.max(0,Math.hypot(dx,dy)-b.hx):Math.max(0,Math.abs(dx)-b.hx)
     const y0=pole?0:Math.max(0,Math.abs(dy)-b.hy)
     const h=(r+b.r)**2-x0*x0-y0*y0
     if(h>=0)high=Math.max(high,b.z1-b.r+Math.sqrt(h))
    }
   }
  }
  return high
 }
 // Upward-facing platforms supply load to the spine. Ignore side
 // panels, loose items and round posts. Tangential collisions still
 // use the full 3D shape in carriers().
 function deckHeight(x,y,z,base){
  for(const item of items){
   if(item.group?.visible===false||x<item.x0||x>item.x1||y<item.y0||y>item.y1||item.z1<=base)continue
   for(const v of item.volumes){
    if(v.type!=='box'||v.hx<13||v.hy<13||Math.abs(v.axis[8])<.999||
       v.z1<=base||v.z1>z+3||x<v.x0||x>v.x1||y<v.y0||y>v.y1)continue
    const a=x-v.cx,b=y-v.cy
    if(Math.abs(a*v.axis[0]+b*v.axis[1])<=v.hx&&Math.abs(a*v.axis[3]+b*v.axis[4])<=v.hy)base=v.z1
   }
  }
  return base
 }
 function contactHeight(x,y,z){
  return deckHeight(x,y,z,railHeight(x,y))
 }
 const tip={x:0,y:0,z:0,l2:0,a:{k:0},b:{k:0},g:{c:{id:1}}}
 function support(x,y,z,r){
  // A falling small item can cross a narrow grip in one step. Use
  // its continuous upper surface through the last few units of descent.
  let top=z>=-26-r&&z<r+9?railHeight(x,y,r):-Infinity
  for(const p of parts){
   if(x<p.x0-r||x>p.x1+r||y<p.y0-r||y>p.y1+r||z<p.z0-r||z>p.z1+r+3)continue
   tip.a.x=x;tip.a.y=y;tip.a.z=z;tip.r=r+2.5
   for(const b of p.volumes){
    if(x<b.x0-r||x>b.x1+r||y<b.y0-r||y>b.y1+r||z<b.z0-r||z>b.z1+r+3)continue
    h.depth=0;pair(tip,b,h)
    if(h.depth>0&&h.z>.35)top=Math.max(top,z+(h.depth-2.5)/h.z)
   }
  }
  return top
 }
 // The large carriers are integrated once per tick. Project them
 // against equipment before anchoring the limbs, even with no active
 // props. A floor item hit from the side must first be woken.
 function carriers(){
  if(!simulation.groups?.length)return
  for(let pass=0;pass<3;pass++){
   contactBounds()
   let shift=false
   for(let j=simulation.limbCount;j<simulation.groups.length;j++){
    const g=simulation.groups[j]
    if(g.off||g.tag==='head'&&neckJoint.mark)continue
    const near=nearby(g)
    for(const p of near){
     if(disjoint(g,p)||p.tag==='frame'||p.tag==='wire'||p.tag==='rail'&&g.tag==='skirt'||p.ignore?.(g))continue
     h.depth=0;overlap(g,p,h)
     if(!pass&&g.tag==='trunk'&&p.mobile&&!p.fixed&&p.sleep&&p.z0<wardFloorZ+6&&simulation.skin){
      for(const s of p.samples){
       const {x,y,z}=s.at
       if(simulation.skin.underside(x,y,z,s.r)<z+s.r-.02){objects?.wake(p);break}
      }
     }
     if(h.depth<.015)continue
     if(p.mobile&&!p.fixed){
      if(!pass&&p.sleep&&h.depth>.36&&p.support?.v.g!==g)objects?.wake(p)
      continue
     }
     const d=g.tag==='head'?trunk.upper:bodyShift(h.a.a.v)
     if(p.machine&&simulation.machine?.contact(p.machine,d,h)){
      shift=true;simulation.roomContacts++
      break
     }
     if(p.tag==='rail'){
      // Do not apply the same normal impulse twice after the deformed
      // support envelope has already been resolved this step.
      if(d.gone||g.tag==='trunk'&&d.frame.bow?.projected)continue
      // On the upper face project vertically. A lateral push here would
      // turn the handle into a spring and slide a resting torso off it.
      if(h.z>.21&&d.z> -48){
       const rise=Math.min(11,(h.depth+.003)/Math.max(.51,h.z))
       d.z+=rise
       d.frame.restZ=Math.max(d.frame.restZ??wardFloorZ,d.z)
       fixtureBearing(d,h,g.tag==='head')
       d.vz=Math.max(0,d.vz)
       shift=true;simulation.roomContacts++
       break
      }
     }else if(d.z>= -3&&Math.abs(d.x)<85&&Math.abs(d.y)<75)continue
     if(h.z>.35)spineBearing(d,g.tag==='head'?111:(h.a.a.v+h.a.b.v)*.5)
     const k=Math.min(10,h.depth+.015)
     d.x+=k*h.x;d.y+=k*h.y;d.z=Math.max(d.frame.restZ??wardFloorZ,d.z+k*h.z)
     if(h.z>.35)fixtureBearing(d,h,g.tag==='head')
     const speed=Math.min(0,d.vx*h.x+d.vy*h.y+d.vz*h.z)
     d.vx-=speed*h.x;d.vy-=speed*h.y;d.vz-=speed*h.z
     shift=true;simulation.roomContacts++
     break
    }
    if(shift)break
   }
   if(!shift)break
  }
 }
 function penetration(p){
  h.depth=0
  for(let k=0;k<simulation.groups.length;k++){
   const g=simulation.groups[k]
   if(!g.off&&!p.carries?.(g))overlap(g,p,h)
  }
  return h.depth
 }
 // Clamp equipment on the floor plane. Minkowski sums of rounded
 // footprints let castors slide past corners without clipping the bed.
 function separation(a,b){
  const r=a.r+b.r
  const dx=Math.abs(a.x-b.x)-a.hx-b.hx+r,dy=Math.abs(a.y-b.y)-a.hy-b.hy+r
  return Math.sqrt(Math.max(0,dx)**2+Math.max(0,dy)**2)+Math.min(0,Math.max(dx,dy))-r
 }
 function allowed(item){
  if(!enabledInRoom(item.key))return true
  const {x,y,hx,hy,tether}=item
  if(x-hx<wall.x0||x+hx>wall.x1||y-hy<wall.y0||y+hy>wall.y1)return false
  if(tether&&bedPresent()){
   const [tx,ty,len,ox,oy]=tether
   if((x+ox-tx)**2+(y+oy-ty)**2>len*len+.0001)return false
  }
  if(bedPresent()&&separation(item,ground)<.9)return false
  for(const p of furniture)if(separation(item,p)<.9)return false
  for(const other of items)if(other!==item&&enabledInRoom(other.key)&&separation(item,other)<1.4)return false
  return true
 }
 function translate(p,x,y){
  const dx=x-p.x,dy=y-p.y
  if(!dx&&!dy)return
  spatialVersion++
  p.x=x;p.y=y
  p.x0+=dx;p.x1+=dx;p.y0+=dy;p.y1+=dy
  for(const v of p.volumes){
   v.x0+=dx;v.x1+=dx;v.y0+=dy;v.y1+=dy
   // Tube samples share end points. Translate their unique vertices once.
   if(v.type!=='tube'){v.cx+=dx;v.cy+=dy}
  }
  for(const v of p.ends){v.x+=dx;v.y+=dy}
 }
 function link(item,mat,r,points){
  const wire={item,points,r,volumes:[],tag:'wire',mesh:new T.Mesh(new T.BufferGeometry(),mat)}
  wire.mesh.castShadow=true;wire.mesh.receiveShadow=true
  room.add(wire.mesh)
  parts.push(wire);cables.push(wire)
  redraw(wire)
 }
 function redraw(wire){
  const {item,points,r,mesh}=wire,dx=item.x-item.baseX,dy=item.y-item.baseY
  // Preserve the attachment and the short strain relief, and hold the
  // other end fixed to the bed. A taut lead hangs less than a slack one.
  const from=points[0],to=points.at(-1)
  const length=Math.hypot(from[0]+dx-to[0],from[1]+dy-to[1])
  const lift=clamp((length-Math.hypot(from[0]-to[0],from[1]-to[1]))*.36,-19,61)
  const path=new T.CatmullRomCurve3(points.map(([x,y,z],i)=>{
   const t=i/(points.length-1),u=1-t*t*(3-2*t)
   if(i===0||i===points.length-1)return new T.Vector3(x+u*dx,y+u*dy,z)
   const k=i===1&&item.key==='iv'?1:u
   const X=x+k*dx
   const side=item.key==='iv'?Math.min(199,X):Math.max(429,X)
   return new T.Vector3(side,y+k*dy,z+Math.sin(Math.PI*t)*lift)
  }))
  mesh.geometry.dispose()
  mesh.geometry=new T.TubeGeometry(path,points.length*4,r,8,false)
  mesh.updateWorldMatrix(true,false)
  wire.volumes.length=0;sample(wire,path,r);bounds(wire)
 }
 function moved(p){
  const x=p.group.position.x,y=p.group.position.y
  p.group.position.x=p.x;p.group.position.y=p.y
  if(p.zone){
   p.zone.x=p.x;p.zone.y=p.y
   if(x!==p.x||y!==p.y)p.ride?.(p.x-x,p.y-y)
  }
  p.group.updateWorldMatrix(true,true)
  for(const wire of cables)if(wire.item===p)redraw(wire)
  objects?.moved(p)
  revision++
 }
 function move(p,x,y){
  if(simulation.anchors?.get(p))return false
  if(!items.includes(p)||!p.group.visible||!finite(x)||!finite(y))return false
  x=clamp(x,wall.x0+p.hx,wall.x1-p.hx)
  y=clamp(y,wall.y0+p.hy,wall.y1-p.hy)
  if(p.tether&&bedPresent()){
   const [tx,ty,len,ox,oy]=p.tether,dx=x+ox-tx,dy=y+oy-ty
   const d=Math.hypot(dx,dy)
   if(d>len){x=tx-ox+dx*len/d;y=ty-oy+dy*len/d}
  }
  const u=p.x,v=p.y,steps=Math.ceil(Math.max(Math.abs(x-u),Math.abs(y-v))/2.35)
  if(!steps)return false
  const dx=(x-u)/steps,dy=(y-v)/steps
  let depth=penetration(p)
  function attempt(dx,dy){
   if(!dx&&!dy)return false
   const a=p.x,b=p.y
   p.x=a+dx;p.y=b+dy
   const ok=allowed(p)
   p.x=a;p.y=b
   if(!ok)return false
   translate(p,a+dx,b+dy)
   const margin=penetration(p)
   // Do not let a fast pointer teleport through a hand or a free piece.
   if(margin>Math.max(.03,depth+.00001)){
    translate(p,a,b)
    return false
   }
   depth=margin
   return true
  }
  for(let i=0;i<steps;i++){
   if(attempt(dx,dy))continue
   const a=Math.abs(dx)>=Math.abs(dy)
   if(!attempt(a?dx:0,a?0:dy)&&!attempt(a?0:dx,a?dy:0))break
  }
  if(Math.abs(p.x-u)+Math.abs(p.y-v)<.0001)return false
  moved(p)
  return true
 }
 // Keep a single set of authored shapes. Parking removes the shape
 // from broad phase, ray tests and support queries without losing the
 // saved transform, a cart's contents or its purchase.
 const parked=new Set(),ordinal=new WeakMap()
 let nextOrdinal=0
 function syncEquipment(changed=false){
  const bed=bedPresent()
  for(const p of items){
   if(!p.zone)p.group.visible=enabledInRoom(p.key)
  }
  for(const line of cables)line.mesh.visible=bed&&line.item.group.visible
  // An object may have moved into a space while its owner was off.
  // Relocate just that cart to a legal nearby footprint when possible.
  if(changed)for(const p of items){
   if(!p.group.visible||allowed(p))continue
   const x=p.x,y=p.y
   let px=p.baseX,py=p.baseY,found=false
   const tryAt=(u,v)=>{
    p.x=u;p.y=v
    const ok=allowed(p)
    p.x=x;p.y=y
    if(ok){px=u;py=v;found=true}
   }
   for(let r=10;r<roomSpan&&!found;r+=10){
    const n=Math.ceil(r*.42)
    for(let i=0;i<n&&!found;i++)tryAt(x+r*Math.cos(i*2*Math.PI/n),y+r*Math.sin(i*2*Math.PI/n))
   }
   if(found){translate(p,px,py);moved(p)}
  }
  objects?.syncEquipment(changed)
  let write=0
  for(const p of parts){
   if(!ordinal.has(p))ordinal.set(p,++nextOrdinal)
   if(offline(p))parked.add(p)
   else parts[write++]=p
  }
  parts.length=write
  const size=parts.length
  for(const p of parked)if(!offline(p)){parked.delete(p);parts.push(p)}
  if(parts.length>size)parts.sort((a,b)=>ordinal.get(a)-ordinal.get(b))
  revision++;spatialVersion++
 }
 function offline(p){
  if(p.tag==='frame'||p.tag==='rail')return !bedPresent()
  if(p.tag==='wire')return !p.mesh.visible
  return p.stowed||(!p.mobile&&items.includes(p)&&!p.group.visible)
 }
 function layout(){
  const out={}
  for(const p of items)if(Math.abs(p.x-p.baseX)+Math.abs(p.y-p.baseY)>.01)out[p.key]=[p.x,p.y]
  if(!byName.recycler&&ownsKit('recycler')&&s.layout?.recycler)out.recycler=s.layout.recycler
  if(objects)objects.write(out)
  return out
 }
 function restore(data={}){
  for(const p of items){
   const q=data?.[p.key]
   if(Array.isArray(q)&&q.length===2&&q.every(finite)&&
      q[0]>=wall.x0&&q[0]<=wall.x1&&q[1]>=wall.y0&&q[1]<=wall.y1)translate(p,q[0],q[1])
   else translate(p,p.baseX,p.baseY)
  }
  const ok=items.every(allowed)
  if(!ok)for(const p of items)translate(p,p.baseX,p.baseY)
  for(const p of items)moved(p)
  objects?.read(data)
  syncEquipment()
  return ok
 }
 function attach(fixed){
  room.updateWorldMatrix(true,true)
  capture(fixed)
  for(const p of rails){bounds(p);parts.push(p)}
  for(const item of items){
   capture(item.group,item)
   item.ends=new Set()
   for(const v of item.volumes)if(v.type==='tube'){item.ends.add(v.a);item.ends.add(v.b)}
  }
  restore(s.layout)
  simulation.fixtures=api
  if(simulation.chains.length)createContacts()
 }
 function track(p){
  anchors.set(p.group,p)
  if(p.volumes.length)parts.push(p)
  revision++
 }
 function forget(p){
  spatialVersion++;parked.delete(p);ordinal.delete(p)
  const i=parts.indexOf(p)
  if(i>=0)parts.splice(i,1)
  anchors.delete(p.group);revision++
  if(p.zone){
   const j=items.indexOf(p)
   if(j>=0)items.splice(j,1)
   delete byName[p.key]
  }
 }
 // This cart can be installed after the rest of the room has moved.
 // Capture just its shell before material batching, retain that set of
 // volumes for reinstalls and map its whole visible group to the handle.
 function mount(group,outer,zone,former){
  let p=former
  if(!p){
   group.updateWorldMatrix(true,true)
   p=register('recycler','废料桶',outer,118,157,9)
   p.tag='recycler';p.zone=zone;p.ends=[]
   capture(group,p)
  }else{
   items.push(p);parts.push(p);anchors.set(outer,p);byName[p.key]=p
  }
  const row=s.layout?.[p.key]
  let x=p.baseX,y=p.baseY
  if(Array.isArray(row)&&row.length===2&&row.every(finite)){x=row[0];y=row[1]}
  const test={...p,x,y}
  function vacant(){
   // Allowed uses the original object identity to exclude the cart.
   const a=p.x,b=p.y
   p.x=test.x;p.y=test.y
   const valid=allowed(p)
   p.x=a;p.y=b
   return valid
  }
  if(!vacant()){
   x=p.baseX;y=p.baseY
   let closest=Infinity
   for(let a=wall.x0+p.hx;a<=wall.x1-p.hx;a+=31){
    for(let b=wall.y0+p.hy;b<=wall.y1-p.hy;b+=31){
     const d=(a-p.baseX)**2+(b-p.baseY)**2
     if(d>=closest)continue
     test.x=a;test.y=b
     if(vacant()){x=a;y=b;closest=d}
    }
   }
  }
  translate(p,x,y);moved(p)
  spatialVersion++
  return p
 }
 // A location owns its fixed objects. Use the same collision primitives
 // and cell invalidation as the movable equipment, without registering
 // a second floor or adding these objects to the equipment layout.
 function installFurniture(group,shapes){
  const host={tag:'furniture',group,volumes:[]},probe=new T.Group()
  group.add(probe)
  for(const a of shapes){
   const o=new T.Object3D()
   probe.add(o);o.position.fromArray(a.center||[0,0,0])
   if(a.q)o.quaternion.copy(a.q)
   const [w,h,d]=a.size
   if(a.cylinder)o.rotateX(Math.PI/2)
   shape(o,a.cylinder?{type:'cylinder',w,h:d,d:w}:{type:'box',w,h,d,r:a.round||0})
  }
  probe.updateWorldMatrix(true,true)
  capture(probe,host)
  probe.removeFromParent()
  if(!host.volumes.length)return null
  host.x=(host.x1+host.x0)/2;host.y=(host.y1+host.y0)/2
  host.hx=(host.x1-host.x0)*.5;host.hy=(host.y1-host.y0)*.5
  host.r=shapes[0].cylinder?Math.min(host.hx,host.hy):Math.min(8,host.hx,host.hy)
  furniture.add(host)
  spatialVersion++;revision++
  return host
 }
 function removeFurniture(host){
  if(!host||!furniture.delete(host))return
  forget(host)
 }
 const api={syncEquipment,installFurniture,removeFurniture,furniture,track,forget,mount,pair,bounds,rails,guard,railHeight,connect(controller){objects=controller},shape,register,attach,items,byName,parts,owner,move,layout,restore,link,
  footPressure(g){footObjectLoads(g,nearby(g),pair)},
  solve,support,deckHeight,contactHeight,carriers,penetration,get revision(){return revision}}
 return api
}
