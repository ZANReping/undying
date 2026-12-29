// Material coordinates for a continuous stocking. Follow the shin in Y,
// turn about a virtual centre just above the instep, then go towards the
// toes in the plantar plane. H stays normal to each cross section.
const sockRadius=21.5,sockBend=Math.acos(soleC),sockEnd=14+sockRadius*sockBend
const sockColumns=48
function soleBasis(d){
 const a=clamp((d-14)/sockRadius,0,sockBend),c=Math.cos(a),s=Math.sin(a)
 const t=d-14-a*sockRadius
 return {s,c,y:14+s*sockRadius+c*t,z:sockRadius*(1-c)+s*t}
}
function sockCourse(y,z,x){
 const a=clamp(Math.atan2(y-14,sockRadius-z),0,sockBend)
 const d=14+sockRadius*a+(y-14)*Math.cos(a)+(z-sockRadius)*Math.sin(a)
 return d+.342*x*footSoft(49,65,d)
}
// Cross sections come from the very same rest triangles as the leg.
// Intersections retain barycentric coordinates on the posed mesh. Taking
// the convex envelope bridges the toe gaps without painting over the skin.
function sockPattern(id,scan,skin,bind,local,copies){
 const sign=side(id),start=343-518
 const {region,tris}=scan,n=skin.end
 const D=new Float32Array(n),X=new Float32Array(n),Y=new Float32Array(n),Z=new Float32Array(n)
 const lines=[]
 let end=0
 for(let i=0;i<n;i++){
  if(region[i]!==id||bind[3*i+1]<332)continue
  const k=(i-skin.start)*3,inset=k>=0
  const x=X[i]=inset?skin.points[k]:sign*local[i*3]
  const y=Y[i]=inset?skin.points[k+1]:bind[i*3+1]-518
  const z=Z[i]=inset?skin.points[k+2]:local[i*3+2]
  const d=D[i]=sockCourse(y,z,x)
  end=Math.max(end,d)
 }
 // Only a few fine courses are needed at the welt and toe. Cuff starts
 // are shared across all four patterns to keep changing socks cheap.
 const special=[...new Set([...Object.values(sockTop),484,494,498])].map(y=>y-518)
 for(let d=start;d<end-.4;){
  lines.push({d,...soleBasis(d),pts:[]})
  d+=d>=48||special.some(y=>d>=y-1&&d<y+3)?.75:d<-22?2:1.28
 }
 lines.push({d:end-.18,...soleBasis(end-.18),pts:[]})
 const count=lines.length,seen=new Set()
 function slice(a,b){
  if(a>=n||b>=n||region[a]!==id||region[b]!==id||Y[a]===0&&X[a]===0&&Z[a]===0||Y[b]===0&&X[b]===0&&Z[b]===0)return
  if(D[a]>D[b]){const tmp=a;a=b;b=tmp}
  const u=D[a],v=D[b]
  if(v<start||v<=u||seen.has(a*n+b))return
  seen.add(a*n+b)
  let j=0,hi=count
  while(j<hi){
   const k=j+hi>>1
   if(lines[k].d<u)j=k+1
   else hi=k
  }
  for(;j<count;j++){
   const row=lines[j]
   if(row.d>v)break
   const t=(row.d-u)/(v-u)
   const x=lerp(X[a],X[b],t),y=lerp(Y[a],Y[b],t),z=lerp(Z[a],Z[b],t)
   row.pts.push({x,h:(z-row.z)*row.c-(y-row.y)*row.s,a:3*a,b:3*b,t})
  }
 }
 // The medial knee was reconnected with supplemental triangles. They
 // contribute to the envelope just like the main scan's triangle list.
 for(const faces of [tris,scan.patches])for(let j=0;j<faces.length;j+=3){
  const a=faces[j],b=faces[j+1],c=faces[j+2]
  if(region[a]!==id||bind[a*3+1]<331)continue
  slice(a,b);slice(b,c);slice(c,a)
 }
 const m=sockColumns
 const refs=new Uint32Array(count*m*4),w=new Float32Array(refs.length)
 const radii=new Float32Array(count*m)
 const area=(p,q,r)=>(q.x-p.x)*(r.h-p.h)-(q.h-p.h)*(r.x-p.x)
 function half(points){
  const out=[]
  for(const pt of points){
   while(out.length>1&&area(out[out.length-2],out[out.length-1],pt)<.000001)out.pop()
   out.push(pt)
  }
  out.pop()
  return out
 }
 for(let j=0;j<count;j++){
  const row=lines[j],points=row.pts
  delete row.pts
  points.sort((p,q)=>p.x-q.x||p.h-q.h)
  const hull=half(points).concat(half(points.reverse()))
  if(hull.length<3)return null
  let x=0,h=0,z=0
  for(let i=0;i<hull.length;i++){
   const a=hull[i],b=hull[(i+1)%hull.length]
   const r=a.x*b.h-b.x*a.h
   z+=r;x+=r*(a.x+b.x);h+=r*(a.h+b.h)
  }
  x/=3*z;h/=3*z;row.x=x;row.h=h
  for(let k=0;k<m;k++){
   const u=Math.sin(2*Math.PI*k/m),v=Math.cos(2*Math.PI*k/m)
   for(let i=0;i<hull.length;i++){
    const p=hull[i],q=hull[(i+1)%hull.length]
    const ex=q.x-p.x,ey=q.h-p.h,den=ex*v-ey*u
    if(den>=-1e-10)continue
    const t=((x-p.x)*v-(h-p.h)*u)/den
    if(t< -1e-6||t>1.000001)continue
    const key=j*m+k,l=key*4
    refs[l]=p.a;refs[l+1]=p.b;refs[l+2]=q.a;refs[l+3]=q.b
    w[l]=(1-p.t)*(1-t);w[l+1]=p.t*(1-t);w[l+2]=(1-q.t)*t;w[l+3]=q.t*t
    radii[key]=(p.x+ex*t-x)*u+(p.h+ey*t-h)*v
    break
   }
  }
 }
 // Sort the skin vertices by their distance along the stocking. A
 // physical vertex may have several normals on different UV islands.
 // Keep all its copies in one span so they get exactly one displacement.
 const roots=[],offsets=[],contact=[]
 for(let i=0;i<n;i++){
  if(region[i]!==id||bind[3*i+1]<332)continue
  if(bind[3*i+1]>=382)contact.push(i*3)
  if(D[i]<=-190||D[i]>62)continue
  const group=copies(i)
  if(!group||group[0]===i)roots.push(i)
 }
 roots.sort((a,b)=>D[a]-D[b])
 const cuff=new Float32Array(3*roots.length),slot=new Int32Array(n).fill(-1)
 for(let j=0;j<roots.length;j++){
  const i=roots[j],group=copies(i)
  cuff[3*j]=D[i];cuff[3*j+1]=offsets.length
  if(group)for(const v of group){offsets.push(v*3);slot[v]=3*j}
  else{offsets.push(i*3);slot[i]=3*j}
  cuff[3*j+2]=offsets.length
 }
 // Narrow triangles can turn over when a raised welt presses one end.
 // Store just these faces in order along the leg, in welded coordinates.
 const thin=[]
 function edge2(a,b){
  return (X[a]-X[b])**2+(Y[a]-Y[b])**2+(Z[a]-Z[b])**2
 }
 for(const F of [tris,scan.patches])for(let j=0;j<F.length;j+=3){
  const a=F[j],b=F[j+1],c=F[j+2]
  if(a>=n||b>=n||c>=n||slot[a]<0||slot[b]<0||slot[c]<0)continue
  const u=edge2(a,b),v=edge2(b,c),q=edge2(c,a),longest=Math.max(u,v,q)
  const area2=u*v-.25*(u+v-q)**2
  if(area2<.29*.29*longest*longest)thin.push([slot[a],slot[b],slot[c]].sort((x,y)=>x-y))
 }
 thin.sort((a,b)=>a[1]-b[1])
 return {lines,refs,w,radii,end,bind,cuff,contact:new Uint32Array(contact),offsets:new Uint32Array(offsets),
  thin:new Uint32Array(thin.flat()),delta:new Float32Array(cuff.length)}
}
function makeFootwear(T,parent,scan,skin,bind,local,P,copies){
 const patterns=[],sides=[{},{}]
 const query=makeTriangleQuery(T),bounds=new T.Sphere()
 const pattern=id=>patterns[id]??=sockPattern(id,scan,skin,bind,local,copies)
 const loose=typeof makeLooseWear==='function'?makeLooseWear(T,pattern):null
 let hold=null,revision=0
 function clear(slot,kind){
  const item=slot[kind]
  if(!item)return
  if(kind==='shoe')item.resetPull()
  parent.remove(item.mesh)
  item.dispose?.()
  if(!item.transferred){item.mesh.geometry.dispose();item.mesh.material.dispose()}
  slot[kind]=null;revision++
  if(hold?.item===item)hold=null
  if(slot.release?.item===item)slot.release=null
 }
 function equip(slot,kind,id,item){
  const mesh=item.mesh
  // Use the contact-resolution mesh, even in the distant view. A
  // missed foot should never trigger a scan of its detailed stitching.
  mesh.raycast=function(rc,hits){
   if(!this.visible)return
   const b=this.geometry.boundingSphere
   if(b&&!rc.ray.intersectsSphere(bounds.copy(b).applyMatrix4(this.matrixWorld)))return
   query.cast(this,rc,hits)
  }
  mesh.userData.sock=kind==='sock'
  mesh.userData.pick=h=>({p:id+2,region:id,c:item.partitions?rig[id].parts[item.partitions[h.face.a]]:rig[id].parts.at(-1),fabric:true,hair:false,
   attire:item,triangle:h.face,needle:kind==='sock'?item.grabPoint(h):null,distance:h.distance})
  slot[kind]=item;parent.add(mesh);revision++
 }
 // The knit and leather charts share an ankle origin. Read the
 // highest point of each particular upper once (including straps).
 // Leave the leading rib outside the shoe so it can be picked again.
 function shoeLip(shoe){
  if(!shoe)return Infinity
  if(shoe.lip===undefined){
   const a=shoe.mesh.geometry.attributes.leather.array
   let top=Infinity
   for(let i=1;i<a.length;i+=3)top=Math.min(top,a[i])
   shoe.lip=top-3.2
  }
  return shoe.lip
 }
 // Resume a partially rolled cuff even on the last subpixel of its
 // outline. Test only living boundary edges, on the contacted leg.
 // The fabric interior and torn openings retain their exact hit test.
 function cuff(q,origin,radius){
  const slot=sides[q.region-5],sock=slot?.sock
  if(!sock||!sock.stopped&&!sock.bands||q.fabric||q.cap&&!sock.bands||!sock.mesh.visible)return
  const hit=sock.edgeHit(q.world,radius,q.c)
  if(!hit)return
  hit.distance=origin.distanceTo(hit.point)
  if(slot.shoe){
   const ray=new T.Raycaster(origin,hit.point.clone().sub(origin).normalize(),0,hit.distance)
   if(ray.intersectObject(slot.shoe.mesh,false).length)return
  }
  return {...sock.mesh.userData.pick(hit),world:hit.point,owner:sock.mesh}
 }
 function find(q,manual){
  const item=q.attire,shoe=item.kind==='shoe',rip=!manual&&s.selected===1
  if(!item.mesh.visible||q.c?.gone)return null
  const label=item.mesh.name
  if(shoe?!manual:manual||!rip&&s.selected!==12)return null
  const band=!shoe&&item.bands?.[item.partitions[q.needle?.ids?.[0]??0]]
  if(band&&!rip){
   const lip=band.cap?shoeLip(sides[item.id-5].shoe):Infinity
   const blocked=lip<=band.top
   const text=blocked?'短拉起褶':band.open?'沿任一端拉下袜段':lip<Infinity?'沿袜段调至鞋口':'沿袜段拉至末端'
   return {kind:'attire',item,section:band,lip,limited:lip<Infinity,blocked,pliers:true,label,text:label+' · '+text}
  }
  const limited=!shoe&&!rip&&!!sides[item.id-5].shoe
  const blocked=limited&&shoeLip(sides[item.id-5].shoe)<=item.top
  const text=shoe?'沿脚尖或向外拉':rip?'夹紧后撕扯':blocked?'局部夹取 · 袜口已低于鞋口':limited?'沿腿调节袜口 · 最低到鞋口':'轻拉起褶 · 顺脚脱下'
  return {kind:'attire',item,shoe,rip,blocked,limited,pliers:!manual,label,text:label+' · '+text}
 }
 function begin(c){
  const {op,origin}=c,{item}=op,needle=origin.needle
  const e=rig[item.id].parts.at(-1).edges.at(-1),p=e.a,q=e.b
  const axis=new T.Vector3(q.x-p.x,p.y-q.y,nodeHeight(item.id,q)-nodeHeight(item.id,p)).normalize()
  const near=needle&&(needle.d-item.top<15||needle.d>item.end-12)
  const unit=627/Math.max(220,renderArea.clientWidth),px=c.touch?40:29
  const distance=op.shoe?item.travel:op.rip?16:near?29:39
  c.threshold=Math.max(px*unit*c.scale,Math.min(distance,137*unit*c.scale))
  if(op.shoe)c.threshold=clamp(c.threshold*.85,14,item.travel)
  c.range=op.shoe?Math.max(wardWalk.x1-wardWalk.x0,wardWalk.y1-wardWalk.y0):op.rip||op.blocked?2.4*c.threshold:item.end-item.top+93
  if(!op.shoe)sides[item.id-5].release=null
  const base=op.section?Math.abs(op.section.progress):op.shoe?0:s.footwear[item.id-5].peel||0
  hold={item,needle,axis,vector:new T.Vector3(),lastMotion:new T.Vector3(),roll:0,tool:c.i,peel:base,base,power:0,near}
  if(op.section){
   const b=hold.section=op.section
   hold.reverse=b.progress<0
   hold.near=needle.d-b.top<15||b.end-needle.d<15
   if(op.blocked)return
   const path=hold.path=item.path(avatar.controls.camera,b)
   if(op.lip<Infinity)hold.maxArc=clamp(op.lip-b.top,0,path.length-.1)
   hold.arc=Math.min(base*path.length,hold.maxArc??path.length)
   hold.startArc=hold.arc
   hold.axis.copy(path.tangents[0])
   return
  }
  if(op.shoe){
   item.grip(hold,origin)
   hold.direct=true
   hold.anchor=origin.world.clone()
   hold.anchor.y*=-1
   hold.twist=0
  }else if(!op.rip&&!op.blocked){
   const path=item.path(avatar.controls.camera)
   hold.path=path
   if(op.limited)hold.maxArc=Math.max(0,shoeLip(sides[item.id-5].shoe)-item.top)
   hold.arc=Math.min(base*path.length,hold.maxArc??path.length)
   hold.startArc=hold.arc
  }
 }
 function move(c,motion){
  if(!hold)return [0,'']
  const h=hold,{op}=c
  // Input may arrive in one burst between two rendered poses. Save
  // the last pull separately, so the throw never uses its total length.
  ;(h.flick??=new T.Vector3()).subVectors(motion,h.vector)
  h.vector.copy(motion);h.roll=c.roll
  const len=motion.length()
  const progress=clamp((len-1.1)/c.threshold,0,1)
  h.power=progress
  if(op.shoe){
   const {item,anchor}=h,props=simulation.props
   if(!h.prop){
    const u=item.pull(h,c.threshold)
    if(u<1)return [u,(u<.1?'沿脚尖或向外拉':'鞋口受力')+'　'+Math.floor(u*100)+'%']
    const slot=sides[item.id-5],piece=s.footwear[item.id-5]
    linings[item.id-5]?.restore()
    const p=loose?.drop(item,h)
    if(!p)return [0,'调整抓取位置']
    // The boot shaft straightens as its anchor is released. Keep the
    // actual picked triangle, even when the ankle changed pose mid-drag.
    const grip=item.follow(c.origin.world,new T.Vector3())
    grip.y*=-1
    piece.shoe='none'
    clear(slot,'shoe')
    hold=h
    h.prop=props.begin(p,grip)
    if(p.fitting)p.fitting.hook=h.contact
    revision++
   }
   if(props.held===h.prop){
    if(c.roll!==h.twist){
     const axis=new T.Vector3(0,0,1)
     if(typeof avatar!=='undefined'&&avatar?.controls?.camera)axis.applyQuaternion(avatar.controls.camera.quaternion)
     axis.y*=-1
     props.turn(axis,c.roll-h.twist)
     h.twist=c.roll
    }
    props.move(anchor.x+motion.x,anchor.y-motion.y,anchor.z+motion.z)
   }
   return [1,'自由拖动 · 松手放下']
  }
  if(h.path){
   const path=h.path
   // Integrate the component parallel to the posed leg. The tangent
   // follows the knee, ankle and toes, including a rotated lower body.
   // A transverse grip only draws up a local pleat.
   const delta=motion.clone().sub(h.lastMotion)
   h.lastMotion.copy(motion)
   if(h.section?.open&&!h.startArc&&!h.tracking){
    const dir=motion.dot(path.dirs[0])
    if(Math.abs(dir)>1.1)h.reverse=dir<0
   }
   const n=Math.max(1,Math.ceil(delta.length()/3))
   for(let step=0;step<n;step++){
    const j=clamp(Math.round((h.reverse?path.length-h.arc:h.arc)*.25),0,path.dirs.length-1)
    const axis=path.dirs[j],sg=h.reverse?-1:1
    if(h.section)h.axis.copy(path.tangents[j]).multiplyScalar(sg)
    let ds=sg*delta.dot(axis)/n
    const dot=Math.abs(ds)*n/(delta.length()||1)
    ds*=footSoft(h.near?.15:.34,h.near?.58:.72,dot)*path.scale[j]
    h.arc=clamp(h.arc+ds,0,h.maxArc??path.length)
   }
   const dx=h.arc-h.startArc
   const dead=Math.min(h.near?1.4:4.8,(h.maxArc??path.length)*.28)
   if(Math.abs(dx)>dead||h.tracking){
    h.peel=clamp(h.arc/path.length,0,1)
    h.tracking=true
   }
  }
  if(h.maxArc!==undefined){
   const atRim=h.arc>=h.maxArc-.02
   return [h.peel,atRim?'已到鞋口 · 反向拉回':h.peel?'调节袜口 · 松手固定':'沿腿向鞋口拉']
  }
  if(h.section){
   const text=op.blocked?'局部夹取 · 已到鞋口':h.peel>=.999?'松手脱下这段':h.peel?'松手保留 · 反向拉回':'顺着袜段拉动'
   return [h.peel,text+(h.peel&&h.peel<.999?'　'+Math.floor(h.peel*100)+'%':'')]
  }
  const ripe=op.rip?progress:h.peel
  const loosened=ripe>=.999
  const msg=op.rip?(loosened?'松手撕开':'拉扯袜面'):
   op.blocked?'揪住袜面 · 先脱鞋再脱袜':loosened?'松手脱袜':h.peel>0?'松手可停 · 反向拉回':'揪住袜面 · 向脚尖拉'
  return [ripe,msg+(loosened||!op.rip&&!h.peel?'':'　'+Math.floor(ripe*100)+'%')]
 }
 function follow(c,out){
  const h=hold
  if(!h||h.item!==c.op.item)return out.copy(c.origin.world)
  const {item,needle}=h
  if(h.prop){
   out.copy(h.prop.grasp).applyQuaternion(h.prop.q).add(h.prop.pos)
   out.y*=-1
   return out
  }
  if(!needle)return item.follow(c.origin.world,out)
  const F=item.pos,k=needle.ids
  out.set(0,0,0)
  for(let j=0;j<3;j++){
   const i=k[j]*3,weight=needle.weights.getComponent(j)
   out.x+=F[i]*weight;out.y-=F[i+1]*weight;out.z+=F[i+2]*weight
  }
  return out
 }
 function finish(c,keep){
  if(!hold)return
  const h=hold,{item,needle}=h,{op}=c
  hold=null
  const data=s.footwear[item.id-5]
  if(op.shoe){
   if(!h.prop){
    item.resetPull();item.deformed=true
    return
   }
   const p=h.prop,props=simulation.props
   if(props.held===p){
    // Unlike a tap-to-place gesture this is a continuous grab. On
    // release keep measured velocity, never chase a stale target.
    props.release();p.chase=0
   }
   if(!keep){
    if(loose.discard(p))data.shoe=item.key
   }else{
    p.savePose()
    say('已脱下'+item.mesh.name+'。可拖动或旋转，衣橱里可穿回。')
    log('衣橱 · '+item.mesh.name,'脱下')
    sfx(-1)
   }
   revision++;wardrobeTitle();save()
   return
  }
  const done=!op.limited&&keep&&c.moved&&c.closure===1&&c.progress>=.999
  if(h.section){
   const b=h.section,slot=sides[item.id-5]
   item.deformed=true
   if(!keep||!c.moved||c.closure!==1||!item.bands?.includes(b))return
   if(!h.tracking){
    if(s.motion)slot.release={...h,base:h.vector.clone().clampLength(0,14),amount:h.peel,rest:h.peel,
     angle:h.roll,start:performance.now(),rate:item.yarn.rate,drag:.87}
    return
   }
   if(done){
    // Snapshot the released patch only. Other sections can already
    // be in different parts of the room or absent altogether.
    item.update(h,null,false)
    loose?.drop(item,h)
   }
   const bands=(data.bands||[]).filter(([key,lo,hi])=>key!==item.key||lo!==b.low||hi!==b.high)
   if(h.peel>.002)bands.push([item.key,b.low,b.high,(h.reverse?-1:1)*(done?1:Math.min(h.peel,.998))])
   if(bands.length)data.bands=bands
   else delete data.bands
   item.damage(item.holes||[])
   if(!item.mesh.visible){
    data.sock='none';delete data.peel;delete data.bands
    clear(slot,'sock');wardrobeTitle()
   }
   if(done){log('衣橱 · '+item.mesh.name,'脱下袜段');sfx(-1)}
   say(done?'已脱下这段袜子，可用镊子继续夹取。':h.peel?'这段袜口已固定，沿原方向拉动可继续。':'这段袜子已拉回原位。')
   revision++;save()
   return
  }
  if(!done){
   const stop=keep&&c.moved&&c.closure===1&&h.path&&h.tracking
   if(stop){
    if(op.limited&&h.peel>0)data.peel=h.peel
    else if(h.peel>.005)data.peel=Math.round(h.peel*10000)/10000
    else delete data.peel
    revision++;save()
   }
   if(c.moved&&s.motion&&keep){
    const {stretch,rate}=item.yarn
    sides[item.id-5].release={...h,base:h.vector.clone().clampLength(0,Math.max(17*stretch,14)),amount:h.peel,rest:data.peel||0,
     angle:h.roll,start:performance.now(),rate,drag:1.18-.37*stretch}
   }
   if(stop){
    say(!data.peel?'袜子已拉回原位。':op.limited?'袜口高度已固定。可向上拉回，脱鞋后可继续脱袜。':'袜口已固定在 '+Math.round(h.peel*100)+'%。继续向脚尖拉可脱下，反向拉回可穿好。')
    return
   }
   if(keep)say(op.rip?'按住至钳口夹紧，再拉动袜面到满格。':
    op.limited?'沿腿移动袜口，最低到鞋口。短拉可以揪起袜面。':op.blocked?'可以局部牵拉。要脱下袜子，请先脱掉同侧的鞋。':'短拉可以揪起袜面。夹住袜口向脚尖拉，满格后松手。')
   return
  }
  if(op.rip){
   const holes=data.wear[item.key]??=[]
   // Hole dimensions follow the material chart. Repeated pulls merge
   // into an existing opening and undo never leaks into a skin mark.
   const d=needle.d,angle=needle.angle
   const width=9.7+1.7*Math.sin(angle*2.74+d)+.7*footSoft(27,44,d)
   const close=holes.find(h=>Math.hypot(d-h[0],wrap(angle-h[1])*11)<width*.91)
   const dir=wrap(Math.asin(clamp(h.vector.dot(h.axis)/(h.vector.length()||1),-1,1))+h.roll)
   if(close){
    close[0]=lerp(close[0],d,.34)
    close[1]=wrap(close[1]+wrap(angle-close[1])*.34)
    close[2]=Math.min(close[2]+4.2,24)
   }else{
    holes.push([d,angle,width,dir])
    if(holes.length>24)holes.shift()
   }
   item.damage(holes);item.wear=holes.length;item.holes=holes;item.deformed=true
   say(op.label+'已撕开。可以继续撕扯，在衣橱中换新袜子。')
   log('尖嘴钳 · '+op.label,'撕开')
  }else{
   // Refresh at the release coordinates even if pointerup beat the next frame.
   item.update(h,null,false)
   data[item.kind]='none'
   delete data.peel
   loose?.drop(item,h)
   say('已脱下'+op.label+'。可拖动或旋转，衣橱里可穿回。')
   log('衣橱 · '+op.label,'脱下')
   clear(sides[item.id-5],item.kind)
   wardrobeTitle()
  }
  revision++;save();sfx(-1)
 }
 function pose(t,frames,still){
  loose?.sync()
  // Independent material springs. Starting a pull on the opposite side
  // must not zero a returning fold. Closed form keeps the rebound stable
  // even with a low, irregular mobile frame rate.
  for(const slot of sides)if(slot.release){
   const h=slot.release,u=Math.max(0,performance.now()-h.start)*.001*h.rate
   if(u>=7||!s.motion){slot.release=null;continue}
   const gain=Math.exp(-u*h.drag)*(Math.cos(u)+h.drag*Math.sin(u))
   h.peel=lerp(h.rest,h.amount,(1+u)*Math.exp(-u))
   h.roll=h.angle*gain
   h.vector.copy(h.base).multiplyScalar(gain)
  }
  for(let i=0;i<2;i++){
   const slot=sides[i],id=5+i,piece=s.footwear?.[i]
   const parts=rig[id].parts
   const shoe=parts.at(-1).gone?'none':piece?.shoe||'none'
   const sock=parts.every(c=>c.gone)?'none':piece?.sock||'none'
   const style=shoe==='none'&&sock==='none'?null:footStyle(piece)
   const snug=(shoe==='sandals'||shoe==='slippers')&&sock==='none'
   if(slot.shoe&&(slot.shoe.key!==shoe||slot.shoe.tone!==style.shoeTone||slot.shoe.snug!==snug))clear(slot,'shoe')
   if(slot.sock?.key!==sock&&slot.sock)clear(slot,'sock')
   if(shoe==='none'&&sock==='none')continue
   const list=piece.wear?.[sock]
   const cuts=rig[id].cuts.map((m,k)=>(parts[k].gone?'x':'')+m.y).join('/')+(parts.at(-1).gone?'x':'')
   if(!rig[id].cuts.length&&piece?.bands)delete piece.bands
   if(!slot.sock&&sock!=='none'){
    const fit=pattern(id)
    if(fit){
     const item=makeStocking(T,id,fit,sock,list||[],P,false,style)
     item.holes=list;item.wear=list?.length;item.cuts=cuts
     equip(slot,'sock',id,item)
    }
   }
   if(!slot.shoe&&shoe!=='none')equip(slot,'shoe',id,makeShoe(T,id,shoe,pattern(id),style.shoeTone,snug))
   for(const item of [slot.sock,slot.shoe]){
    if(!item)continue
    const active=hold?.item===item?hold:slot.release?.item===item?slot.release:null
    const bare=item===slot.sock
    const refit=bare&&item.fit(style,shoe,slot.shoe?.cuff)
    // A strap height can change even on a dye switch. Save progress
    // in full-stocking units so removing the shoe never moves the cuff.
    if(bare&&slot.shoe&&piece.peel&&!item.bands){
     const limit=Math.max(0,shoeLip(slot.shoe)-item.top)/(item.end-item.top+11)
     if(piece.peel>limit)piece.peel=limit
    }
    const progress=bare&&!item.bands?piece.peel||0:0
    const slid=bare&&progress!==item.stopped
    const dirty=bare&&(refit||item.holes!==list||item.wear!==list?.length||item.bandData!==piece.bands)
    if(bare)item.bandData=piece.bands
    if(!active&&still&&item.posed&&!item.deformed&&item.cuts===cuts&&!dirty&&!slid)continue
    if(dirty||item.cuts!==cuts){
     item.damage?.(list||[])
     item.holes=list;item.wear=list?.length;item.cuts=cuts;revision++
    }
    let display=active
    if(bare){
     item.stopped=progress
     if(!display&&progress){
      display=item.resting??={paused:true,needle:{d:item.top,angle:0,ids:[0]},axis:new T.Vector3(),vector:new T.Vector3(),roll:0,tool:12}
      display.peel=progress
     }
    }
    if(bare&&item.bands){
     const toe=item.bands.at(-1)
     if(slot.shoe&&toe.progress>0&&!toe.off){
      const limit=Math.max(0,(shoeLip(slot.shoe)-toe.top)/toe.travel)
      if(toe.progress>limit){
       toe.progress=toe.idle.peel=limit
       const row=piece.bands?.find(([key,lo,hi])=>key===item.key&&lo===toe.low&&hi===toe.high)
       if(row)row[3]=limit
       item.deformed=true
      }
     }
    }
    if(bare||!active)item.update(display,frames[rig[id].parts.at(-1).row],!still||slid||!!active||item.deformed,t)
    item.deformed=!!active
    item.posed=true
   }
  }
 }
 // Restore the sparse pre-pressure sample before the leg pose cache is
 // read. A stationary leg can be fitted and refitted without drift.
 const cuffMarks=[[],[]],lastBand=[null,null]
 // Like the pressure welt, heel alignment is temporary. Keep a sparse
 // copy of positions and normals before bending, so changing footwear
 // on an otherwise sleeping rig does not accumulate offsets.
 const heelCache=[null,null],shoeMarks=[],linings=[]
 let releasedPressure=false
 function restore(){
  releasedPressure=false
  for(const liner of linings)if(liner?.restore())releasedPressure=true
  for(let i=shoeMarks.length-4;i>=0;i-=4){
   const k=shoeMarks[i]
   P[k]=shoeMarks[i+1];P[k+1]=shoeMarks[i+2];P[k+2]=shoeMarks[i+3]
  }
  shoeMarks.length=0
  for(const cache of heelCache){
   if(!cache?.applied)continue
   const {base,keys,norm}=cache
   for(let j=0,k=0;j<keys.length;j++,k+=6){
    const i=keys[j]
    P[i]=base[k];P[i+1]=base[k+1];P[i+2]=base[k+2]
    norm[i]=base[k+3];norm[i+1]=base[k+4];norm[i+2]=base[k+5]
   }
   cache.applied=false
  }
  for(const buf of cuffMarks){
   for(let i=0;i<buf.length;i+=4){
    const k=buf[i]
    P[k]=buf[i+1];P[k+1]=buf[i+2];P[k+2]=buf[i+3]
   }
   buf.length=0
  }
 }
 // Project signed triangle area onto the original, currently posed
 // plane. The gradients sum to zero so a correction adds no translation.
 const u=new T.Vector3(),v=new T.Vector3(),n=new T.Vector3(),r=new T.Vector3()
 const ga=new T.Vector3(),gb=new T.Vector3(),gc=new T.Vector3()
 function preserveWinding(fit,begin,stop,cuts){
  const {thin,cuff,offsets,delta}=fit
  let left=0,right=thin.length/3
  while(left<right){
   const j=(left+right)>>1
   if(thin[3*j+1]<begin)left=j+1
   else right=j
  }
  // Full tension can require a few more passes where very thin UV
  // triangles meet. Already stable rows still exit on the first pass.
  for(let pass=0;pass<11;pass++){
   let moved=false
   for(let i=3*left;i<thin.length&&thin[i+1]<stop;i+=3){
    const a=thin[i],b=thin[i+1],c=thin[i+2]
    if(a<begin||c>=stop)continue
    const x=offsets[cuff[a+1]],y=offsets[cuff[b+1]],z=offsets[cuff[c+1]]
    if(cuts.length&&cuts.some(k=>Math.abs(k.y-bind[x+1])<8||Math.abs(k.y-bind[y+1])<8||Math.abs(k.y-bind[z+1])<8))continue
    r.fromArray(P,x)
    u.fromArray(P,y).sub(r);v.fromArray(P,z).sub(r)
    n.crossVectors(u,v)
    ga.fromArray(delta,a);gb.fromArray(delta,b);gc.fromArray(delta,c)
    u.add(gb).sub(ga);v.add(gc).sub(ga)
    const area=n.lengthSq(),dot=r.crossVectors(u,v).dot(n)
    if(area<1e-12)continue
    let target=.32*area
    if(dot>=.25*area){
     // A face can show its dark back even before its winding flips.
     // Limit normal rotation as well, on either side of the calf.
     const size=r.lengthSq()
     if(dot*dot>=.92*area*size)continue
     target=.97*Math.sqrt(area*size)
     n.addScaledVector(r,-target/size)
    }
    gb.crossVectors(v,n);gc.crossVectors(n,u);ga.addVectors(gb,gc).negate()
    const scale=(target-dot)/(ga.lengthSq()+gb.lengthSq()+gc.lengthSq()+1e-14)
    r.fromArray(delta,a).addScaledVector(ga,scale).toArray(delta,a)
    r.fromArray(delta,b).addScaledVector(gb,scale).toArray(delta,b)
    r.fromArray(delta,c).addScaledVector(gc,scale).toArray(delta,c)
    moved=true
   }
   if(!moved)break
  }
 }
 function alignHeels(norm,rows){
  let changed=false
  for(let side=0;side<2;side++){
   const id=side+5,data=s.footwear?.[side],part=rig[id].parts.at(-1)
   let cache=heelCache[side]
   const last=loose?.occupied.get(id)
   const rising=last?.item.key==='heels'?last.p.fitting:null
   if(!rising&&data?.shoe!=='heels'||part.gone||!rows?.[part.row]?.[552]){
    if(cache?.rise){changed=true;cache.rise=0}
    continue
   }
   if(!cache){
    const indices=[]
    for(let i=0;i<skin.end;i++)if(scan.region[i]===id&&bind[i*3+1]>=510)indices.push(i*3)
    const keys=Uint32Array.from(indices)
    cache=heelCache[side]={keys,base:new Float32Array(6*keys.length)}
   }
   const rise=(heelPosts[rising?last.item.tone:footStyle(data).shoeTone]-6.43)*
    (rising?footSoft(33,0,rising.slide):1-.06*(part.edges.at(-1).peelFree||0))
   if(cache.rise!==rise)changed=true
   cache.rise=rise;cache.norm=norm;cache.applied=true
   const {keys,base}=cache,r=rows[part.row][552]
   // Local longitudinal and plantar axes transformed by the same
   // ankle basis as the rigid outsole, including a turned carrier.
   const yx=-r.s*r.cp,yy=r.c*r.cp,yz=r.sp
   const zx=-r.c*r.st+r.s*r.sp*r.ct,zy=-r.s*r.st-r.c*r.sp*r.ct,zz=r.cp*r.ct
   const tx=yx*soleC+zx*soleD,ty=yy*soleC+zy*soleD,tz=yz*soleC+zz*soleD
   const hx=yx*soleD-zx*soleC,hy=yy*soleD-zy*soleC,hz=yz*soleD-zz*soleC
   const bottom=part.nodes[0].by
   for(let j=0,k=0;j<keys.length;j++,k+=6){
    const i=keys[j]
    const x=base[k]=P[i],y=base[k+1]=P[i+1],z=base[k+2]=P[i+2]
    const nx=base[k+3]=norm[i],ny=base[k+4]=norm[i+1],nz=base[k+5]=norm[i+2]
    if(bind[i+1]<bottom)continue
    const dx=x-r.x,dy=y-r.y,dz=z-r.z
    const t=dx*tx+dy*ty+dz*tz+34*soleC,h=dx*hx+dy*hy+dz*hz+34*soleD
    const drop=archDrop(rise,t,h)
    P[i]+=hx*drop;P[i+1]+=hy*drop;P[i+2]+=hz*drop
    // Inverse transpose of the ramp shear. The shoe covers the flat
    // part, but the steepest arch is visible beside the instep.
    if(t>8&&t<43){
     const u=(t-8)/35,slope=6*rise*u*(1-u)/35
     const amount=slope*(hx*nx+hy*ny+hz*nz)
     const a=nx-tx*amount,b=ny-ty*amount,c=nz-tz*amount
     const m=1/(Math.sqrt(a*a+b*b+c*c)||1)
     norm[i]=a*m;norm[i+1]=b*m;norm[i+2]=c*m
    }
   }
  }
  return changed
 }
 function pressCuffs(norm,rows){
  let changed=false
  for(let side=0;side<2;side++){
   const id=side+5,data=s.footwear?.[side],key=data?.sock
   if(!sockTop[key]||key==='liner'){if(lastBand[side]!==null)changed=true;lastBand[side]=null;continue}
   const fit=pattern(id)
   if(!fit)continue
   const active=hold?.item===sides[side].sock?hold:sides[side].release||null
   const style=footStyle(data),top=style.top-518
   const patch=sides[side].sock?.bands?.find(b=>b.first===0)
   const peel=patch?(active?.section===patch?active.peel:Math.abs(patch.progress)):active?.peel??data.peel??0
   const y=patch?.off?Infinity:top+peel*(patch?.travel??(fit.end-top+11))
   const code=key+y+'/'+style.tightness+'/'+style.thickness
   if(code!==lastBand[side])changed=true
   lastBand[side]=code
   if(y>47)continue
   const cuts=rig[id].cuts
   const force=style.tightness*.02
   const woven=key==='short'?.72:key==='slouch'?.55:key==='long'?.96:1.08
   const tension=footSoft(47,28,y)*woven*(1+peel*.25)*Math.min(force,1+(force-1)*.44)
   if(tension===0)continue
   const buf=cuffMarks[side],rows=fit.cuff,{offsets,delta}=fit
   let lo=0,hi=rows.length/3
   while(lo<hi){
    const j=(lo+hi)>>1
    if(rows[j*3]<y-16)lo=j+1
    else hi=j
   }
   const begin=lo*3
   let stop=begin
   while(stop<rows.length&&rows[stop]<=y+21)stop+=3
   if(stop===begin)continue
   // Reuse a settled cuff only while every affected position and
   // normal (including the UV seam copies) is still exactly the same.
   const span=6*(rows[stop-1]-rows[begin+1])
   if(!fit.sample||fit.sample.length<span)fit.sample=new Float32Array(span)
   const sample=fit.sample
   let cached=fit.band===code&&fit.squeeze===tension&&!cuts.length
   for(let j=rows[begin+1],h=0;j<rows[stop-1];j++){
    const k=offsets[j]
    for(let d=k;d<k+3;d++,h+=2){
     if(sample[h]!==P[d]||sample[h+1]!==norm[d]){
      cached=false;sample[h]=P[d];sample[h+1]=norm[d]
     }
    }
   }
   fit.band=cuts.length?null:code;fit.squeeze=tension
   if(!cached)delta.fill(0,begin,stop)
   for(let i=begin;!cached&&i<stop;i+=3){
    const d=rows[i]-y
    if(d< -10||d>15)continue
    const first=rows[i+1],last=rows[i+2],k=offsets[first]
    if(cuts.length&&cuts.some(c=>Math.abs(bind[k+1]-c.y)<7))continue
    // The rolled band squeezes under its leading edge. Displaced
    // volume returns above the welt, never under the toes.
    const band=footSoft(-4.7,1.8,d)*footSoft(13.5,6.3,d)
    const lip=.24*footSoft(-10,-5.7,d)*footSoft(-1.1,-5.2,d)
    // The bony ankle and the narrow rim of the sole yield much less
    // than the calf. Limit the strain before the welt rounds the heel.
    const yieldScale=1-.62*footSoft(-20,17,rows[i])
    const amount=(lip-band)*tension*yieldScale/(last-first)
    let nx=norm[k],ny=norm[k+1],nz=norm[k+2]
    for(let j=first+1;j<last;j++){
     const v=offsets[j]
     nx+=norm[v];ny+=norm[v+1];nz+=norm[v+2]
    }
    delta[i]=nx*amount;delta[i+1]=ny*amount;delta[i+2]=nz*amount
   }
   if(!cached)preserveWinding(fit,begin,stop,cuts)
   for(let i=begin;i<stop;i+=3){
    if(!(delta[i]||delta[i+1]||delta[i+2]))continue
    const first=rows[i+1],last=rows[i+2],k=offsets[first]
    const x=P[k]+delta[i],y1=P[k+1]+delta[i+1],z=offsetFloorContact(P[k+2],delta[i+2])
    for(let j=first;j<last;j++){
     const v=offsets[j]
     buf.push(v,P[v],P[v+1],P[v+2])
     P[v]=x;P[v+1]=y1;P[v+2]=z
    }
   }
  }
  const aligned=alignHeels(norm,rows)
  const shoe=hold?.direct&&!hold.prop&&hold.item
  if(shoe&&rows&&shoe===sides[shoe.id-5].shoe){
   shoe.update(hold,rows[rig[shoe.id].parts.at(-1).row])
   shoe.squeeze(P,shoeMarks)
   const {id}=shoe,liner=linings[id-5]??=shoeLining(T,pattern(id),id)
   liner.apply(P,shoeMarks,rows[rig[id].parts.at(-1).row],shoe,null)
   changed=true
  }
  if(rows&&loose?.occupied.size)for(const [id,{p,item}] of loose.occupied){
   const liner=linings[id-5]??=shoeLining(T,pattern(id),id)
   liner.apply(P,shoeMarks,rows[rig[id].parts.at(-1).row],item,p)
   changed=true
  }
  // Once outside the shoe the foot meets the exterior, including a
  // loose shoe grabbed a second time. The rigid solver has already
  // projected its hull, leaving only local surface compliance here.
  const external=simulation.props?.held
  if(rows&&external?.kind==='shoe'&&!external.fitting&&loose){
   const entry=loose.live.get(external.key)
   if(entry)for(const g of simulation.groups||[]){
    if(!g.e?.foot||g.off||disjoint(g,external))continue
    const id=g.e.id
    if(loose.occupied.has(id))continue
    const liner=linings[id-5]??=shoeLining(T,pattern(id),id)
    changed=liner.apply(P,shoeMarks,rows[g.c.row],entry.item,external)||changed
   }
  }
  return aligned||changed||releasedPressure
 }
 function distanceView(on){
  loose?.distanceView(on)
  for(const slot of sides){
   slot.shoe?.distanceView(on)
   slot.sock?.distanceView(on,slot.shoe&&['loafers','boots','sneakers'].includes(slot.shoe.key))
  }
 }
 function discard(p){
  if(!loose?.discard(p))return false
  revision++;return true
 }
 return {pattern,pose,restore,pressCuffs,sides,cuff,find,begin,move,follow,finish,distanceView,loose,discard,get hold(){return hold},get revision(){return revision},get moving(){return !!(hold||sides[0].release||sides[1].release)}}
}
// Each surviving tubular patch has a separate pair of boundaries and
// a material coordinate for its rolled edge. Ignore the current world
// positions when assigning rows, so moving an adjacent patch cannot
// change this patch's grip, support or selection.
function sockBands(T,key,owner,cuts,field,col,count,fit){
 const m=col-1,tip=count-1
 const out=Array.from({length:cuts.length+1},(_,part)=>{
  const low=cuts[part-1]?.y||0,high=cuts[part]?.y||610
  const row=fit?.bands?.find(([name,a,b])=>name===key&&a<=low&&b>=high)
  const progress=row?.[3]||0
  return {part,low,high,top:Infinity,end:-Infinity,progress,off:Math.abs(progress)>=1,runs:[],
   start:new Int16Array(col).fill(32767),stop:new Int16Array(col).fill(-1),
   cap:part===owner[tip],first:-1,last:-1,open:low!==0&&high!==610}
 })
 for(let i=0;i<tip;i++){
  const band=out[owner[i]],k=i%col,j=i/col|0
  if(band.first<0)band.first=i
  band.last=i
  if(j===0||owner[i-col]!==band.part){
   // Around the heel the same wale can leave and re-enter a part.
   // Keep the runs separate so no pull ever samples across the gap.
   let last=j
   while((last+1)*col+k<tip&&owner[(last+1)*col+k]===band.part)last++
   band.runs.push(k,j,last)
   // Use the longest connected run to measure the drag direction.
   if(last-j>band.stop[k]-band.start[k]){band.start[k]=j;band.stop[k]=last}
  }
  const d=field[3*i+1]
  if(d<band.top)band.top=d
  if(d>band.end)band.end=d
 }
 for(const b of out)if(b.first!==-1){
  b.runs=Uint16Array.from(b.runs)
  if(b.cap)b.end=field[3*tip+1]
  b.span=Math.max(1.5,b.end-b.top)
  b.travel=b.span+Math.min(11,.24*b.span+4)
  b.idle={section:b,paused:true,needle:{d:b.top,angle:0,ids:[b.first]},
    vector:new T.Vector3(),axis:new T.Vector3(),roll:0,peel:Math.abs(b.progress),reverse:b.progress<0,tool:12}
 }
 return out
}

// Roll the real columns of a section. At the ankle an oblique cut can
// reach the instep twenty courses before the heel. Clamp *each* column
// to its own last stitch rather than sampling across this gap.
function rollBand(h,band,P,N,F,m,rings,tmp,pleat,yarn){
 const {needle,vector,peel,reverse}=h
 const col=m+1,stride=3*col,tip=P.length-3,sg=reverse?-1:1
 const norm=vector.length(),reach=clamp(norm*.6,0,11*yarn.stretch)
 const amount=peel*band.travel,unload=footSoft(band.span*.75,band.travel,amount)
 const sway=norm?reach/norm:0
 const tug=unload*(1+Math.min(.35,norm/328))
 const slack=footSoft(0,Math.min(24,band.span*.54),amount)
 const length=Math.min(10,band.span*.37)
 const pull=h.tracking&&h.maxArc!=null?footSoft(0,5,h.maxArc-amount):1
 if(amount>0)tmp.set(P)
 for(let run=0;run<band.runs.length;run+=3){
  const l=band.runs[run],start=band.runs[run+1],stop=band.runs[run+2]
  let k=reverse?stop:start
  const ref=F[k*stride+3*l+1],end=F[(reverse?start:stop)*stride+3*l+1]
  const span=Math.max(.1,(end-ref)*sg)
  const head=Math.min(amount,span-Math.min(length,span*.6))
  const roll=Math.min(span-head,3+Math.sqrt(head)*1.43)
  const arc=wrap(F[3*l]-needle.angle)*(needle.d>45?7:10.5)
  for(let j=reverse?stop:start;reverse?j>=start:j<=stop;j+=sg){
   const a=j*col+l,i=a*3,d=F[i+1],distance=(d-ref)*sg
   if(amount>0&&distance<head+roll){
    const b=clamp(distance/(head+roll),0,1)
    const ridge=Math.min(.46*roll,2.5)*slack
    const next=ref+sg*(head+b*(roll-ridge)+ridge*footSoft(0,Math.min(span*.6,10),distance))
    while(k+sg>=start&&k+sg<=stop&&sg*(next-F[(k+sg)*stride+3*l+1])>0)k+=sg
    const ix=k*stride+3*l,to=clamp(k+sg,start,stop)*stride+3*l
    const t=clamp((next-F[ix+1])/(F[to+1]-F[ix+1]||1),0,1)
    const fold=slack*(.48+.33*pleat[a]+.4*Math.cos(11*b+pleat[a])+.74*Math.sin(6.28*b)**2)
    for(let v=0;v<3;v++)P[i+v]=lerp(tmp[ix+v],tmp[to+v],t)+lerp(N[ix+v],N[to+v],t)*fold
   }
   const w=pull*(1-.78*slack)*sway*footSoft(yarn.width*12,.5,Math.hypot(arc,.67*(d-needle.d)))
   if(w>0){
    const dx=vector.x,dy=-vector.y,dz=vector.z
    const push=Math.max(0,-(dx*N[i]+dy*N[i+1]+dz*N[i+2]))+.19*norm
    P[i]+=w*(dx+N[i]*push);P[i+1]+=w*(dy+N[i+1]*push);P[i+2]+=w*(dz+N[i+2]*push)
   }
   if(tug){
    P[i]+=tug*h.axis.x*11;P[i+1]-=tug*h.axis.y*11;P[i+2]+=tug*h.axis.z*11
   }
  }
 }
 if(band.cap){
  for(let v=0;v<3;v++){
   let sum=0,n=0
   for(let i=0;i<band.runs.length;i+=3)if(band.runs[i+2]===rings-1&&band.runs[i]!==m){
    sum+=P[tip-stride+3*band.runs[i]+v];n++
   }
   if(n)P[tip+v]=sum/n+N[tip+v]*.76
  }
 }
}

function makeStocking(T,id,pattern,key,tears,skinPositions,loose=false,style=footStyle({sock:key}),clip=null){
 const {lines,refs,w,radii,end,bind}=pattern,sign=side(id)
 const m=sockColumns,col=m+1,stride=col*3
 const sheer=sheerSock(key),slouch=key==='slouch',short=key==='short',liner=key==='liner'
 // Select the last reference course *before* the requested height.
 // The first few rings then interpolate their anchors to the exact hem.
 function start(y){
  let lo=0,hi=lines.length
  while(hi>lo+1){
   const i=(hi+lo)>>1
   if(lines[i].d<=y+.00001)lo=i
   else hi=i
  }
  return lo
 }
 let top=style.top-518,first=start(top),rings=lines.length-first,count=col*rings+1
 let shoe=loose?'none':s.footwear[id-5].shoe,cuffTravel=0
 const geo=new T.BufferGeometry(),mat=knitMaterial(T,key,top,style,end+.3)
 const mesh=new T.Mesh(geo,mat)
 mesh.name=(id===5?'右':'左')+sockNames[key]
 mesh.receiveShadow=true;mesh.castShadow=true;mesh.renderOrder=sheer?4:0
 // The slider only changes the live prefix of each stream. WebGL keeps
 // a single allocation and the mesh, material and hit target are stable.
 const capacity=loose||liner?rings:short?lines.length-start(484-518):lines.length
 const maxCount=capacity*col+1
 const buffers=geo.attributes,work=new Float32Array(maxCount*3)
 for(const name of ['position','normal','course']){
  geo.setAttribute(name,new T.BufferAttribute(new Float32Array(maxCount*3),3).setUsage(T.DynamicDrawUsage))
 }
 let pos,norm,src,field
 const fullCapacity=capacity*m*6
 const index=new T.BufferAttribute(new Uint16Array(fullCapacity*(loose?1.5:2.4)),1)
 geo.setIndex(index)
 const courses=new Float32Array(capacity),width=new Float32Array(capacity)
 const smoothing=new Float64Array(capacity),lift=new Float64Array(maxCount)
 const pleat=new Float64Array(maxCount),arcs=new Float64Array(col),shift=new Float32Array(capacity)
 const hemShift=new Float32Array(m)
 const yarn={stretch:1,rate:24,width:1}
 const radial=slouch||short||liner||sheer?new Float32Array(maxCount):null
 const axial=radial?new Float32Array(maxCount):null
 // A liner has a continuous low opening, high at the heel and cut
 // almost to the toes over the instep. Each wale slides along its own
 // profile. The material coordinates survive peeling and reattachment.
 const cut=liner&&!loose?new Float32Array(maxCount):null
 let tiers
 let simple=true,fullCount=0,farCount=0,coveredCount=0,owner=null,weights=w,fray=null,bands=null,gripEdges=[]
 let inputs,snapshot
 // The tongue of a sneaker and the tall boot shaft compress soft knit.
 // Taper this allowance at the opening, not over the whole visible leg.
 function layers(d){
  if(shoe==='boots')return footSoft(-104,-114,d-cuffTravel)
  if(shoe==='sneakers')return footSoft(-6,-17,d)
  return footSoft(-1,-9,d)
 }
 function relief(j,k,x,d,tone){
  const i=j*col+k,angle=k===m?0:k*2*Math.PI/m,a=angle*sign
  if(liner){
   const band=footSoft(7,0,x)
   if(cut){
    const instep=footSoft(-.76,.91,Math.cos(a))
    const depth=[39,34,36,31][tone]*instep+(tone===3?2*Math.cos(5*a):0)
    const to=d+Math.max(0,depth)*clamp((60-d)/(60-top),0,1)
    const row=Math.min(rings-2,start(to)-first)
    cut[i]=row+clamp((to-courses[row])/(courses[row+1]-courses[row]),0,1)
   }
   radial[i]=.17*band+.33*footSoft(2,0,Math.abs(x-1.9))
   axial[i]=tone===2?-.42*band*Math.cos(8*a):0
   return
  }
  if(sheer){
   const raised=style.lace?footSoft(8,0,x):0
   radial[i]=raised*(.13+.18*Math.cos(8*a))
   axial[i]=-raised*.83*Math.cos(8*a)
   return
  }
  const room=layers(d),edge=footSoft(8,1,x)
  let h=0,v=0
  if(slouch){
   // Individual lobes lie on a bias. Offset the leading wall as well
   // as the outside ridge; short socks physically compress the stack.
   const body=footSoft(3,8,x)*footSoft(-1,-7,d)
   const b=a+.39*sign,{start,step,count}=tiers
   const scale=clamp(step/11,.65,1.2)
   let swell=0,sag=0
   const near=Math.floor((x-start)/step)
   for(let n=Math.max(0,near-2);n<Math.min(count,near+3);n++){
    const bend=.195*Math.sin(b+2.57*n)-.074*Math.sin(2*b-1.37*n)
    const z=((x-start)/step-.5-n-bend)/(.293+.031*Math.cos(n+b))
    const u=z*(1+.19*clamp(z,-1,1)),w=1/(1+u*u*(.81+.51*u*u))
    swell+=scale*(2.48-.54*Math.cos(b+1.47*n))*w
    sag+=scale*w*(.73-.12*z)
   }
   h=footSoft(0,2.4,x)*(.69+.87*edge+.28*footSoft(2.2,.17,Math.abs(x-7.7)))
    +body*(.52+swell+.18*Math.sin(3*b-.06*x))
   v=body*(sag+.53*Math.cos(2*a+.057*x))-.51*edge*Math.cos(a)
  }else if(tone===1){
   // Twin reinforced ribs of the sports cuff.
   h=(.49*footSoft(1.4,.16,Math.abs(x-2.3))+.46*footSoft(1.4,.12,Math.abs(x-6.2))+.19*edge)
  }else if(tone===2){
   // The repeating scallop continues around the back seam.
   const scallop=.5+.5*Math.cos(8*a)
   h=(.42+.88*scallop)*edge*footSoft(0,1.4,x)
   v=(.63-1.51*scallop)*edge
  }else if(tone===3){
   // Scoop out the instep and turn up a padded tab at the heel.
   const heel=footSoft(-.57,-.96,Math.cos(a))
   h=heel*.8*edge*footSoft(0,1.9,x)
   v=(2.06*Math.cos(a)-1.19*heel)*footSoft(12,.3,x)
  }
  radial[i]=h*room
  axial[i]=v*room
 }
 function chart(){
  pos=buffers.position.array.subarray(0,3*count);norm=buffers.normal.array.subarray(0,3*count)
  field=buffers.course.array.subarray(0,3*count);src=work.subarray(0,3*count)
  for(const attr of Object.values(buffers))attr.count=count
  const span=top-lines[first].d,denier=sheer?style.thickness:40
  const strand=.67+(denier-40)*(denier<40?.0029:.0047)
  const ease=(50-style.tightness)*.0039
  // More elastic along a wale, firmer across a rib. The denier and
  // tension determine both resistance and recovery of the fabric.
  yarn.stretch=(liner?.96:slouch?1.19:short?.87:sheer?1.27-(denier-8)*.0035:1.04)+ease*.48
  yarn.width=sheer?.9+.0019*denier:slouch?1.13:1
  yarn.rate=(liner?28:slouch?17:short?25:sheer?26.5-.048*denier:21.8)*(1-ease*.49)
  for(let j=0;j<rings;j++){
   const line=lines[first+j],delta=span*footSoft(12,0,line.d-lines[first].d)
   const d=courses[j]=line.d+delta,x=d-top
   shift[j]=delta>0?delta/(lines[first+j+1].d-line.d):0
   smoothing[j]=.042+.196*footSoft(33,55,d)
   const room=layers(d)
   const base=sheer?strand:liner?.7:.86
   const edge=.38*footSoft(11,9,x)+.28*footSoft(0,1.3,x)*footSoft(3,1.5,x)
    +.21*footSoft(1.15,0,Math.abs(x-9.88))
   // A raised kneecap can cross a sparse chord between two rows even
   // when both anchors are outside it. Local ease protects thin yarns.
   const patella=footSoft(-152,-132,d)*footSoft(-88,-107,d)
   width[j]=base+Math.max(0,base-.86)*(room-1)+edge*(.55+.45*room)+.415*patella
    +1.01*footSoft(40,61,d)+.23*footSoft(56,69,d)
    +ease*footSoft(26,4,x)*room
   if(j===0)width[j]=.085+.23*patella
   for(let k=0;k<=m;k++){
    const i=(j*col+k)*3
    field[i]=k*2*Math.PI/m;field[i+1]=d
    pleat[j*col+k]=.65*Math.sin(3*field[i]+x*.096)+.26*Math.sin(7*field[i]-.14*x)

   }
  }
  if(slouch)tiers=puffCourses(top,style)
  if(radial)for(let j=0;j<rings;j++)for(let k=0;k<=m;k++)relief(j,k,courses[j]-top,courses[j],style.sockTone)
  field[field.length-2]=end+.3
 }
 function configure(){
  first=start(top);rings=lines.length-first;count=col*rings+1
  chart()
  farCount=0;lod(true)
  coveredCount=farCount
  if(!loose)lod(false)
  if(!loose){
   const cache=pattern.inputSets??=new Map()
   // A small LRU is enough for two legs and quick changes. Never cache
   // an array per millimetre while scrubbing the entire length range.
   const bucket=first-first%12
   inputs=cache.get(bucket)
   if(!inputs){
    inputs=Int32Array.from(new Set(refs.subarray(4*bucket*m)))
    if(cache.size>=3)cache.delete(cache.keys().next().value)
    cache.set(bucket,inputs)
   }
   if(!snapshot||snapshot.length<inputs.length*3)snapshot=new Float32Array(inputs.length*3)
  }
 }
 // The four barycentric anchors can be on different sections after a
 // split. Retain the section with most weight, then renormalize. This
 // is a material-space decision: coincident fresh rims stay separate.
 function partition(cuts){
  weights=w;owner=null
  if(!cuts.length)return
  const group=new Uint8Array(4),load=new Float32Array(cuts.length+1)
  weights=w.slice();owner=new Uint8Array(count)
  for(let j=0;j<rings;j++){
   for(let k=0;k<m;k++){
    const i=4*((first+j)*m+k)
    load.fill(0)
    let best=0
    for(let l=0;l<4;l++){
     const y=bind[refs[i+l]+1]
     let p=0
     while(p<cuts.length&&y>=cuts[p].y)p++
     group[l]=p;load[p]+=w[i+l]
     if(load[p]>load[best])best=p
    }
    owner[j*col+k]=best
    for(let l=0;l<4;l++)weights[i+l]=group[l]===best?w[i+l]/(load[best]||1):0
   }
   owner[j*col+m]=owner[j*col]
  }
  // Bind the toe pole to the largest surviving arc. An average
  // across different fragments would make a spike after separation.
  load.fill(0)
  let best=0
  for(let k=0;k<m;k++){
   const b=owner[count-1-col+k]
   if(++load[b]>load[best])best=b
  }
  owner[count-1]=best
 }
 function distant(a,b,c){
  const i=fullCapacity+farCount
  index.array[i]=a;index.array[i+1]=sign<0?c:b;index.array[i+2]=sign<0?b:c;farCount+=3
 }
 // Keep the curvature of uncovered toes, ankle and knee. Stitch the
 // denser bands into the sparse leg with a fan, without T-junctions.
 function lod(covered){
  const fine=j=>!covered&&(courses[j]>=6||courses[j]>-136&&courses[j]<-113)
  for(let j=0;j<rings;){
   const step=j<9?1:fine(j)?2:3
   const next=Math.min(rings-1,j+step),a=fine(j),b=fine(next)
   for(let k=0;k<m;k+=2){
    const u=j*col+k,v=next*col+k
    if(j===rings-1){
     if(a){distant(u,u+1,count-1);distant(u+1,u+2,count-1)}
     else distant(u,u+2,count-1)
    }else if(a&&b){
     distant(u,u+1,v);distant(u+1,v+1,v)
     distant(u+1,u+2,v+1);distant(u+2,v+2,v+1)
    }else{
     if(a)distant(u,u+1,v)
     if(b)distant(u,v+1,v)
     distant(u+(a?1:0),u+2,v+(b?1:0))
     distant(u+2,v+2,v+(b?1:0))
    }
   }
   if(next===j)break
   j=next
  }
 }
 configure()
 function distanceView(on,covered){
  if(fray)fray.mesh.visible=!on
  if(!on||!simple||pulled)geo.setDrawRange(0,fullCount)
  else if(loose||covered)geo.setDrawRange(fullCapacity,coveredCount)
  else geo.setDrawRange(fullCapacity+coveredCount,farCount-coveredCount)
 }
 // A copy of the last set of input vertices lets each sock sleep
 // independently. Compare the actual positions, including the toes.
 function fit(next,cover,offset=0){
  const travel=cover==='boots'&&slouch?Math.min(110,Math.round(offset)):0
  if(shoe===cover&&travel===cuffTravel&&top===next.top-518&&style.sockTone===next.sockTone&&
     style.thickness===next.thickness&&style.tightness===next.tightness&&style.lace===next.lace&&style.folds===next.folds&&style.stack===next.stack)return false
  const resized=top!==next.top-518
  style=next;shoe=cover;top=style.top-518;cuffTravel=travel
  if(resized){
   configure()
   posed=shading=null
  }else chart()
  saved=fitted=false
  mat.userData.fitSock(top,style)
  return true
 }
 let fitted=false,pulled=false,saved=false,posed=null,shading=null,nearFloor=false,paused=-1
 function sameLeg(eps){
  for(let i=0,k=0;i<inputs.length;i++,k+=3){
   const v=inputs[i]
   if(Math.abs(snapshot[k]-skinPositions[v])>eps||Math.abs(snapshot[k+1]-skinPositions[v+1])>eps||
      Math.abs(snapshot[k+2]-skinPositions[v+2])>eps)return false
  }
  return true
 }
 function damage(holes){
  fitted=false
  const cuts=clip?clip.cuts.map(y=>({y})):loose?[]:rig[id]?.cuts||[]
  simple=!holes.length&&!cuts.length
  partition(cuts)
  bands=null
  if(owner&&!clip){
   const parts=sockBands(T,key,owner,cuts,field,col,count,s.footwear[id-5])
   if(parts.filter(b=>b.first!==-1).length>1)bands=parts
  }
  dispose()
  const cutEdge=holes.length||owner?new Map():null
  // The angular distance repeats on each course. Precompute its wrap
  // once per column, including the duplicated vertex at the seam.
  const spans=holes.map(([d,a,len,turn])=>{
   const delta=new Float64Array(col)
   for(let j=0;j<col;j++)delta[j]=wrap(field[3*j]-a)
   return {d,delta,len,c:Math.cos(turn),sn:Math.sin(turn)}
  })
  for(let i=0;i<field.length;i+=3){
   const angle=field[i],s=field[i+1],row=(i/stride)|0,column=(i/3)%col
   const radius=spans.length?Math.max(6,radii[(first+Math.min(rings-1,row))*m+column%m]):0
   let worst=0
   for(const hole of spans){
    const v=s-hole.d,{c,sn,len}=hole
    // Outside this box the normalized distance is at least 1.71,
    // even before anisotropy. 1.71 - .12 - .087 - .074 > 1.85 / 1.31.
    if(Math.abs(v)>1.71*len)continue
    const u=hole.delta[column]*radius
    if(Math.abs(u)>1.71*len)continue
    const x=(c*u+sn*v)/len,y=(-sn*u+c*v)/(.54*len)
    const distance=Math.hypot(x,y+.12*Math.sin(u*.74))+.087*Math.sin(v*3.481+angle*13)+.074*Math.cos(u*1.3+v)
    worst=Math.max(worst,1.85-1.31*distance)
   }
   field[i+2]=Math.min(1,worst)
   lift[i/3]=(width[row]||0)+(radial?radial[i/3]:0)
   if(worst>0)lift[i/3]+=field[i+2]*(.26+.55*Math.cos(27*angle+s*3.4))
  }
  let size=0
  gripEdges=[]
  function boundary(a,b,c){
   const id=a<b?a*count+b:b*count+a
   if(cutEdge.has(id))cutEdge.delete(id)
   else cutEdge.set(id,[a,b,c])
  }
  function face(a,b,c){
   if(owner){
    if(owner[a]!==owner[b]||owner[a]!==owner[c]){
     // Only a pair on the same side can be a surviving course.
     // Never leave a strand bound to a vertex across the gap.
     if(owner[a]===owner[b])boundary(a,b,c)
     if(owner[b]===owner[c])boundary(b,c,a)
     if(owner[c]===owner[a])boundary(c,a,b)
     return
    }
    if(clip?owner[a]!==clip.part:rig[id].parts[owner[a]]?.gone||bands?.[owner[a]].off)return
   }
   if(field[3*a+2]+field[3*b+2]+field[3*c+2]>1.64){
    boundary(a,b,c);boundary(b,c,a);boundary(c,a,b)
    return
   }
   if(a<col&&b<col)gripEdges.push(a,b,c)
   index.array[size++]=a;index.array[size++]=sign<0?c:b;index.array[size++]=sign<0?b:c
  }
  for(let j=0;j<rings;j++)for(let k=0;k<m;k++){
   const i=j*col+k
   if(j===rings-1)face(i,i+1,count-1)
   else{face(i,i+1,i+col);face(i+1,i+1+col,i+col)}
  }
  if(cutEdge?.size){
   // Only include edges sharing a surviving triangle. This excludes
   // the cuff and the UV seam. The third corner gives a local
   // reference direction, inward for separations, outward for tears.
   const rim=[]
   for(let j=0;j<size;j+=3)for(let k=0;k<3;k++){
    const a=index.array[j+k],b=index.array[j+(k+1)%3]
    const edge=cutEdge.get(a<b?a*count+b:b*count+a)
    if(!edge)continue
    if(owner&&owner[edge[2]]!==owner[a]){
     const c=index.array[j+(k+2)%3]
     rim.push([a,b,c,true])
     if(bands)gripEdges.push(a,b,c)
    }
    else rim.push(edge)
   }
   if(rim.length)fray=makeSockFray(T,mesh,key,pos,norm,rim,col,style,field,owner)
  }
  mesh.visible=size>0
  fullCount=size;distanceView(false);index.needsUpdate=true;geo.attributes.course.needsUpdate=true
 }
 function dispose(){
  if(!fray)return
  mesh.remove(fray.mesh);fray.mesh.geometry.dispose();fray.mesh.material.dispose()
  fray=null
 }
 damage(tears)
 const E=new T.Vector3(),F=new T.Vector3(),N=new T.Vector3()
 function form(A,offset){
  const nodes=rings*col
  const tip=3*nodes
  for(let j=0;j<rings;j++)for(let k=0;k<m;k++){
   const l=3*(j*col+k)
   const prev=k?l-3:l+(m-1)*3,next=l+3
   let up=j===0?l:l-stride,down=j===rings-1?tip:l+stride
   if(owner){
    const group=owner[l/3]
    if(owner[up/3]!==group)up=l
    if(owner[down/3]!==group)down=l
   }
   const a=owner&&owner[prev/3]!==owner[l/3]?l:prev,b=owner&&owner[next/3]!==owner[l/3]?l:next
   E.set(A[b]-A[a],A[b+1]-A[a+1],A[b+2]-A[a+2])
   F.set(A[down]-A[up],A[down+1]-A[up+1],A[down+2]-A[up+2])
   N.crossVectors(E,F).normalize().multiplyScalar(sign)
   N.toArray(norm,l)
   if(offset){
    const h=lift[l/3]
    pos[l]=A[l]+N.x*h;pos[l+1]=A[l+1]+N.y*h;pos[l+2]=A[l+2]+N.z*h
    if(axial&&axial[l/3]){
     const f=axial[l/3]/(F.length()||1)
     pos[l]+=F.x*f;pos[l+1]+=F.y*f;pos[l+2]+=F.z*f
    }
   }
   if(k===0){
    const b=l+3*m
    norm[b]=N.x;norm[b+1]=N.y;norm[b+2]=N.z
    if(offset){pos[b]=pos[l];pos[b+1]=pos[l+1];pos[b+2]=pos[l+2]}
   }
  }
  N.set(0,0,0)
  for(let k=0;k<m;k++)if(!owner||owner[tip/3-col+k]===owner[tip/3])N.add(E.fromArray(norm,tip-stride+3*k))
  N.normalize().toArray(norm,tip)
  if(offset)E.fromArray(A,tip).addScaledVector(N,1.39).toArray(pos,tip)
 }
 function follow(){
  const A=skinPositions,w=weights
  for(let j=0;j<rings;j++){
   for(let k=0;k<m;k++){
    const i=((first+j)*m+k)*4,p=(j*col+k)*3
    const a=refs[i],b=refs[i+1],c=refs[i+2],d=refs[i+3]
    for(let h=0;h<3;h++)src[p+h]=A[a+h]*w[i]+A[b+h]*w[i+1]+A[c+h]*w[i+2]+A[d+h]*w[i+3]
   }
   const l=j*stride
   src[l+stride-3]=src[l];src[l+stride-2]=src[l+1];src[l+stride-1]=src[l+2]
  }
  // Interpolate only the first few courses. The untouched vertices
  // below this transition keep their material coordinates and tears.
  for(let j=0;j<rings&&shift[j]>0;j++){
   for(let k=j*col;k<(j+1)*col;k++){
    if(owner&&owner[k]!==owner[k+col])continue
    for(let i=3*k;i<3*k+3;i++)src[i]+=shift[j]*(src[i+stride]-src[i])
   }
  }
  const tip=src.length-3
  for(let h=0;h<3;h++){
   let val=0,n=0
   for(let k=0;k<m;k++)if(!owner||owner[tip/3-col+k]===owner[tip/3]){
    val+=src[tip-stride+3*k+h];n++
   }
   src[tip+h]=val/n
  }
  // Fine changes between neighbours follow the skin. At the end of
  // the foot the yarn bridges the individual moving phalanges.
  for(let pass=0;pass<4;pass++){
   const out=pass%2?src:pos,input=pass%2?pos:src
   out.set(input)
   for(let j=1;j<rings-1;j++){
    const weight=smoothing[j]
    if(pass>1&&weight<.047)continue
    for(let k=0;k<m;k++){
     const i=j*stride+3*k,a=k===0?i+3*(m-1):i-3
     if(owner){
      const q=i/3,b=owner[q]
      if(b!==owner[q+col]||b!==owner[q-col]||b!==owner[a/3]||b!==owner[q+1])continue
     }
     for(let h=i;h<i+3;h++)out[h]=input[h]+weight*(input[h+stride]+input[h-stride]+.62*(input[a+h-i]+input[h+3])-3.24*input[h])
    }
    const o=j*stride
    for(let h=0;h<3;h++)out[o+h+3*m]=out[o+h]
   }
  }
  if(cut){
   // All destinations precede their source along the wale. No extra
   // pose buffer or per-frame ray casts are needed for the low edge.
   for(let i=0;i<rings*col;i++){
    const r=cut[i],j=Math.min(rings-2,Math.floor(r)),f=r-j,k=j*col+i%col
    if(owner&&(owner[i]!==owner[k]||owner[i]!==owner[k+col]))continue
    for(let c=0;c<3;c++)src[3*i+c]=lerp(src[3*k+c],src[3*(k+col)+c],f)
   }
  }
  form(src,true)
  // The scan has a sharp fan at the front of each knee. Relax the
  // edge along the leg, keeping the radial skin clearance unchanged.
  if(!owner&&top>=-151&&top<=-90){
   for(let k=0;k<m;k++){
    const i=3*k
    E.fromArray(pos,i)
    F.fromArray(pos,i+3*stride).sub(E).normalize()
    let offset=0
    for(let n=1;n<=3;n++){
     offset+=N.fromArray(pos,3*((k+n)%m)).sub(E).dot(F)
     offset+=N.fromArray(pos,3*((k+m-n)%m)).sub(E).dot(F)
    }
    hemShift[k]=clamp(offset/6,-.81,.81)
   }
   for(let j=0;j<rings&&courses[j]<top+11;j++){
    const gain=footSoft(11,0,courses[j]-top)
    for(let k=0;k<=m;k++){
     const i=j*stride+3*k
     E.fromArray(pos,i)
     F.fromArray(pos,i+stride).sub(E).normalize()
     E.addScaledVector(F,gain*hemShift[k%m]).toArray(pos,i)
    }
   }
  }
 }
 function update(hold,rows,moving=true){
  // Compare with the last completed fit, not the previous frame. A
  // remote, settled foot often jitters by a few Float32 units after
  // a carrier translation. Direct manipulation always samples exactly.
  const eps=!owner&&(!hold||hold.paused)&&grab?.c?.id!==id&&s.far!==false&&
   (trunk.upper.x||trunk.upper.y||trunk.upper.z)?.009:0
  const cached=fitted&&(!moving||sameLeg(eps))
  if(!cached){
   nearFloor=false
   for(let i=0,k=0;i<inputs.length;i++,k+=3){
    const v=inputs[i]
    snapshot[k]=skinPositions[v];snapshot[k+1]=skinPositions[v+1];snapshot[k+2]=skinPositions[v+2]
    if(snapshot[k+2]<wardFloorZ+44)nearFloor=true
   }
   follow()
   fitted=true;saved=false
  }else if(!hold&&!pulled||hold?.paused&&paused===hold.peel)return
  else if(saved){
   pos.set(posed);norm.set(shading)
  }
  // Both pulling and curling a frayed edge displace the fitted mesh.
  // Save the original fit on demand so repeated grips never accumulate.
  if(!saved&&(hold||fray||bands)){
   posed??=new Float32Array(pos.length);shading??=new Float32Array(norm.length)
   posed.set(pos);shading.set(norm);saved=true
  }
  paused=hold?.paused?hold.peel:-1
  let rolled=false
  if(bands){
   for(const b of bands){
    if(b.first<0||b.off)continue
    const grip=hold?.section===b?hold:b.progress?b.idle:null
    if(grip){
     rollBand(grip,b,pos,norm,field,m,rings,src,pleat,yarn)
     rolled=true
    }
   }
  }
  if(hold&&!hold.section)pullSock(hold,top,end,pos,norm,field,courses,m,rings,src,owner,pleat,arcs,yarn)
  // Only compress knit thickness after the whole limb has turned.
  if(nearFloor)settleYarn(pos)
  if(hold||rolled||nearFloor||radial)form(pos,false)
  pulled=!!hold
  fray?.update(nearFloor)
  geo.attributes.position.needsUpdate=geo.attributes.normal.needsUpdate=true
  geo.computeBoundingSphere()
 }
 function edgeHit(world,radius,chain){
  const hit=mesh.worldToLocal(world.clone()),best=new T.Vector3()
  const line=new T.Line3(E,F)
  let face,limit=radius*radius
  for(let j=0;j<gripEdges.length;j+=3){
   const a=gripEdges[j],b=gripEdges[j+1],c=gripEdges[j+2]
   if(chain&&bands&&rig[id].parts[owner[a]]!==chain)continue
   E.fromArray(pos,3*a);F.fromArray(pos,3*b)
   if(E.distanceToSquared(F)<1e-7)continue
   line.closestPointToPoint(hit,true,N)
   const d=N.distanceToSquared(hit)
   if(d<limit){
    limit=d;face={a,b,c};best.copy(N)
   }
  }
  if(face)return {point:mesh.localToWorld(best),face}
 }
 function grabPoint(hit){
  const p=mesh.worldToLocal(hit.point.clone())
  const {a,b,c}=hit.face
  const weights=T.Triangle.getBarycoord(p,N.fromArray(pos,3*a),E.fromArray(pos,3*b),F.fromArray(pos,3*c),new T.Vector3())
  const point=k=>weights.x*field[3*a+k]+weights.y*field[3*b+k]+weights.z*field[3*c+k]
  return {d:point(1),angle:point(0),ids:[a,b,c],weights}
 }
 // Snapshot the unrolled centre line at grip time. Direction and the
 // scale of a screen-space pull change as the cuff goes around the heel.
 function path(camera,band){
  const A=saved?posed:pos,inv=camera.quaternion.clone().invert()
  const dirs=[],scale=[],length=band?.travel||end-top+11,centres=[],tangents=[]
  const v=new T.Vector3(),last=new T.Vector3(0,-1,0).applyQuaternion(camera.quaternion)
  // For a partial patch, sample each wale at the same relative
  // distance between the two oblique rims. Never average across cuts.
  if(band){
   const last=Math.max(2,Math.ceil(band.span/3))
   for(let j=0;j<=last;j++){
    const p=new T.Vector3()
    let n=0
    for(let k=0;k<m;k++)if(band.stop[k]>=0){
     const row=lerp(band.start[k],band.stop[k],j/last),r=Math.min(band.stop[k],Math.floor(row))
     p.addScaledVector(v.fromArray(A,r*stride+3*k),1-(row-r))
     p.addScaledVector(v.fromArray(A,Math.min(r+1,band.stop[k])*stride+3*k),row-r)
     n++
    }
    p.multiplyScalar(1/n);p.y=-p.y
    centres.push(p)
   }
  }else for(let j=0;j<rings;j++){
   const p=new T.Vector3()
   for(let i=0;i<m;i+=4)p.add(v.fromArray(A,j*stride+i*3))
   p.multiplyScalar(4/m);p.y=-p.y
   centres.push(p)
  }
  const point=d=>{
   if(band){
    const n=centres.length-1,x=clamp((d-band.top)/band.span,0,1)*n,j=Math.min(n-1,Math.floor(x))
    return centres[j].clone().lerp(centres[j+1],x-j)
   }
   let i=0
   while(i<rings-2&&courses[i+1]<d)i++
   const t=clamp((d-courses[i])/(courses[i+1]-courses[i]),0,1)
   return centres[i].clone().lerp(centres[i+1],t)
  }
  for(let i=0;i<=Math.ceil(length*.25);i++){
   const d=band?band.top+Math.min(4*i,band.span):Math.min(end-6,top+4*i)
   const axis=point(d+6).sub(point(d-6))
   if(band){
    if(axis.lengthSq()<.01)axis.copy(tangents.at(-1)||last)
    tangents.push(axis.clone().normalize())
   }
   axis.normalize().applyQuaternion(inv)
   const mag=Math.hypot(axis.x,axis.y)
   axis.z=0;axis.normalize().applyQuaternion(camera.quaternion)
   if(mag>.22)last.lerp(axis,footSoft(.22,.76,mag)).normalize()
   dirs.push(last.clone());scale.push(1/Math.max(.52,mag))
  }
  return {dirs,scale,length,tangents}
 }
 function finishLoose(){
  form(pos,false)
  fray?.update(false)
  geo.attributes.position.needsUpdate=geo.attributes.normal.needsUpdate=true
  geo.computeBoundingSphere()
 }
 return {id,mesh,key,end,fit,finishLoose,damage,dispose,update,edgeHit,grabPoint,distanceView,path,yarn,kind:'sock',
  get bands(){return bands},get partitions(){return owner},get top(){return top},get style(){return style},
  get pos(){return pos},get norm(){return norm},get field(){return field}}
}
// The grip is attached to a material stitch. Local pulls have a soft
// limit and can never move the leg. Peeling advances the elastic band
// along the original, posed rows and gathers the slack just below it.
function pullSock(hold,top,end,P,N,F,courses,m,rings,tmp,owner,pleat,arcs,yarn){
 const {needle,vector,roll,peel}=hold
 const col=m+1,stride=3*col,tip=P.length-3
 const len=vector.length(),power=footSoft(.5,14,len)
 const rib=footSoft(1,14,needle.d-top)
 const give=lerp(.79,yarn.stretch,rib)
 const travel=Math.min(1,(hold.tool===1?17:12)*give/Math.max(.01,len))
 const dx=vector.x*travel,dy=-vector.y*travel,dz=vector.z*travel
 const distance=peel*(end-top+11),advance=Math.min(distance,end-top-10)
 const slip=footSoft(0,28,advance)
 const head=top+advance
 const slack=Math.min(end-head-1,4.9+Math.sqrt(advance)*1.63)
 const welt=slip*Math.min(slack*.41,6.65)
 // Bending the gathered knit around the heel consumes some of its
 // length. Leave a little fabric behind the lip through that turn,
 // tapering back to the untouched courses before the toe box.
 const turnEase=Math.min(welt*.2,advance*.15)*footSoft(14,sockEnd,head)*footSoft(sockEnd+sockRadius,sockEnd,head)
 const stop=hold.tracking&&hold.maxArc!==undefined?footSoft(0,6,hold.maxArc-distance):1
 const retreat=stop*(1-.76*footSoft(4,37,advance))
 const away=footSoft(end-13,end+11,top+distance)
 const range=(needle.d>45?10:14)*yarn.width,along=.66/Math.sqrt(give)
 const hasStep=advance>.00001
 if(hasStep)tmp.set(P)
 for(let l=0;l<col;l++)arcs[l]=wrap(F[3*l]-needle.angle)*(needle.d>48?7:11)
 let k=0
 for(let j=0;j<rings;j++){
  const d=courses[j],dist=d-needle.d
  // Preserve the fit and stitch positions beyond the gathered band.
  // Only the consumed courses pack into a roll behind the leading lip.
  const packed=hasStep&&d<head+slack
  const b=clamp((d-top)/(advance+slack),0,1)
  // Keep the ribbed opening readable even after most courses have
  // gathered. A uniform scale turns the cuff into a thin floating disc.
  const edge=footSoft(-1,13.6,d-top)
  const rise=(slack-welt)*b+welt*edge-turnEase*(1-b)*(1-b)
  const next=packed?head+rise:d
  if(!hasStep&&Math.abs(dist)*along>=range)continue
  while(k<rings-2&&courses[k+1]<next)k++
  const t=clamp((next-courses[k])/(courses[k+1]-courses[k]),0,1)
  for(let l=0;l<col;l++){
   if(owner&&owner[j*col+l]!==owner[needle.ids?.[0]||0])continue
   const i=j*stride+l*3,arc=arcs[l]
   const dist2=len&&Math.abs(dist)*along<range?Math.sqrt(arc*arc+dist*dist*along*along):range
   const w=len>.0001&&dist2<range?(1-footSoft(.72,range,dist2))*retreat:0
   const ix=k*stride+3*l
   if(packed&&(!owner||owner[j*col+l]===owner[k*col+l]&&owner[j*col+l]===owner[k*col+l+col])){
    const wave=pleat[j*col+l],h=d-top
    const bead=footSoft(0,2.6,h)*footSoft(14.5,5.3,h)
    const pocket=footSoft(9.3,19,h)*footSoft(1,.69,b)
    const roll=1.22+wave*.27+.73*Math.sin(rise*1.27+wave)
    const fold=slip*(bead*(1.12+.21*wave)+pocket*roll-.13*footSoft(3.5,0,h))
    for(let v=0;v<3;v++){
     const n=lerp(N[ix+v],N[ix+stride+v],t)
     P[i+v]=lerp(tmp[ix+v],tmp[ix+stride+v],t)+n*fold
    }
   }
   if(w>0){
    const x=packed?lerp(N[ix],N[ix+stride],t):N[i]
    const y=packed?lerp(N[ix+1],N[ix+stride+1],t):N[i+1]
    const z=packed?lerp(N[ix+2],N[ix+stride+2],t):N[i+2]
    const off=dx*x+dy*y+dz*z
    // Keep the stretch on the outside, even when the cursor passes
    // over the leg. More yarn is available along a course than across it.
    const cradle=power*(.52+.38*Math.cos(arc*1.28)+.1*Math.sin(dist))+.22*Math.min(14*give,len)
    const turn=clamp(roll,-1,1)*arc
    const bias=w*(cradle-.43*off+Math.max(0,-off)+turn*.26)
    P[i]+=dx*w*.57+x*bias
    P[i+1]+=dy*w*.57+y*bias
    P[i+2]+=dz*w*.57+z*bias
   }
   if(away>0){
    P[i]+=away*(dx*.38+hold.axis.x*16)
    P[i+1]-=away*(dy*-.38+hold.axis.y*16)
    P[i+2]+=away*(dz*.38+hold.axis.z*16+5)
   }
  }
 }
 if(needle.d>end-22||hasStep){
  for(let j=0;j<3;j++){
   let v=0,n=0
   for(let k=0;k<m;k++)if(!owner||owner[tip/3-col+k]===owner[tip/3]){
    v+=P[tip-stride+3*k+j];n++
   }
   P[tip+j]=v/n+N[tip+j]*.76
  }
 }
}

function settleYarn(pos){
 for(let i=2;i<pos.length;i+=3){
  if(pos[i]<wardFloorZ+3)pos[i]=floorContactZ(pos[i]-.016)+.016
 }
}
// A broken course curls toward the opening and leaves short yarn ends.
// One small non-pickable ribbon mesh per damaged sock. Use the adjacent
// missing triangle to find the inside, even at the heel or on a fold.
function makeSockFray(T,parent,key,P,N,edge,col,style,field,owner){
 const g=new T.BufferGeometry(),A=new Float32Array(edge.length*26*3)
 const pos=new T.BufferAttribute(A,3).setUsage(T.DynamicDrawUsage)
 const tint=new Float32Array(A.length),index=[],course=new Float32Array(A.length)
 const groups=owner?new Uint8Array(A.length/3):null
 const mat=new T.MeshPhongMaterial({side:T.DoubleSide,vertexColors:true,shininess:19,specular:0x353341})
 const mesh=new T.Mesh(g,mat)
 mesh.name='松开的线圈';mesh.userData.sock=true;mesh.raycast=()=>{}
 mesh.renderOrder=parent.renderOrder+1;mesh.receiveShadow=true
 mesh.frustumCulled=false
 const shade=new T.Color(sockYarn(key,style.sockTone))
 mesh.userData.partitions=groups
 const noise=i=>.5+.5*Math.sin(774.7*i+11.3)
 // Two local Jacobi passes follow the actual boundary. The first
 // and last stitch of a row share a position despite the angular UV seam.
 const ends=[],borders=new Map(),m=col-1,tip=P.length/3-1
 function link(a,b){
  const canonical=i=>i%col===m?i-m:i
  a=canonical(a);b=canonical(b)
  if(!borders.has(a))borders.set(a,new Set())
  borders.get(a).add(b)
 }
 for(const [a,b] of edge){link(a,b);link(b,a)}
 const rim=[]
 for(const [i,to] of borders){
  if(i===tip||to.size!==2)continue
  const [a,b]=to
  rim.push({j:i*3,a:a*3,b:b*3,twinned:i%col===0,gain:.53+.16*noise(i)})
 }
 const smooth=new Float32Array(3*rim.length)
 function fair(f){
  let j=0
  for(const r of rim)for(let k=0;k<3;k++){
   const v=P[r.j+k],u=.5*(P[r.a+k]+P[r.b+k])
   smooth[j++]=lerp(v,u,r.gain*f)
  }
  j=0
  for(const r of rim)for(let k=0;k<3;k++){
   const v=smooth[j++]
   P[r.j+k]=v
   if(r.twinned)P[r.j+k+3*m]=v
  }
 }
 for(let i=0;i<edge.length;i++){
  const [a,b,c,seam]=edge[i],k=26*i,h=noise(a+b*3),t=noise(c-a)
  const thread=(sheerSock(key)?.064*(.74+style.thickness*.0065):.1)*(.68+t*.46)
  if(groups)groups.fill(owner[a],k,k+26)
  ends.push({a:3*a,b:3*b,c:3*c,h,t,thread,seam,len:seam?.25+h*h*1.76:.59+h*h*3.2})
  for(let j=0;j<26;j++){
   const ref=3*(j<6&&j%2?b:a)
   course[3*(k+j)]=field[ref]
   course[3*(k+j)+1]=field[ref+1]
   const gain=(j<2?.56:j<4?1.28:j<6?seam?.39:.68:j<10?1.32:1.04)*(.72+.47*t)
   shade.toArray(tint,3*(k+j))
   for(let m=0;m<3;m++)tint[3*(k+j)+m]*=gain
  }
  for(const j of [k,k+2,k+6,k+8,k+12,k+14,k+16,k+18,k+20,k+22])index.push(j,j+2,j+1,j+1,j+2,j+3)
 }
 g.setAttribute('position',pos)
 g.setAttribute('color',new T.BufferAttribute(tint,3));g.setIndex(index)
 g.setAttribute('course',new T.BufferAttribute(course,3))
 parent.add(mesh)
 const u=new T.Vector3(),v=u.clone(),p=u.clone(),n=u.clone(),d=u.clone(),y=u.clone(),q=u.clone()
 function update(nearFloor){
  fair(1);fair(.66)
  let i=0
  function strand(l,r,z){
   q.copy(p).addScaledVector(d,l-r).addScaledVector(n,z).toArray(A,i)
   q.copy(p).addScaledVector(d,l+r).addScaledVector(n,z).toArray(A,i+3)
   i+=6
  }
  for(const e of ends){
   u.fromArray(P,e.a);v.fromArray(P,e.b)
   d.copy(v).sub(u).normalize()
   n.fromArray(N,e.a).add(y.fromArray(N,e.b)).normalize()
   y.crossVectors(d,n).normalize()
   p.fromArray(P,e.c).sub(u)
   if(e.seam?p.dot(y)>0:p.dot(y)<0)y.negate()
   for(let j=0;j<3;j++){
    // A compressed inside band and a curled outer lip give the
    // section thickness. Torn holes keep a thinner, ragged ladder.
    const lift=e.seam?(j===0?.032:j===1?.268:-.19):j===1?.187:.045
    const r=e.seam?(j===0?-.5:j===1?.02:.285+.11*e.t):(j-1)*(.125+.16*e.t)
    q.copy(u).addScaledVector(n,lift).addScaledVector(y,r).toArray(A,i)
    q.copy(v).addScaledVector(n,lift).addScaledVector(y,r).toArray(A,i+3)
    i+=6
   }
   p.copy(u).lerp(v,.23+.58*e.t)
   strand(0,e.thread,.2)
   p.addScaledVector(y,.52*e.len);p.z-=e.len*.046
   strand(.49-e.t*.86,e.thread*.83,.245+e.h*.21)
   p.addScaledVector(y,.48*e.len);p.z-=e.len*.136
   strand(.69-e.t*1.6+(e.h-.5)*1.1,.013,.07+e.t*.21)
   // A ladder ends at a surviving loop. Knit that loop between the
   // adjacent courses. Some ends break short and curl back independently.
   const broken=e.t<(e.seam?.53:.26)
   for(let j=0;j<=6;j++){
    const f=j/6,uplift=Math.sin(f*Math.PI)
    const curl=Math.sin(f*Math.PI*1.35+e.h)*.23
    p.copy(u).lerp(v,.085+.83*f)
    p.addScaledVector(y,(e.seam?.62:1)*(broken?f*(.7+e.h*1.7):uplift*(.39+e.t*.86)))
    p.z-=uplift*(.15+.24*e.h)
    const thick=e.thread*(broken?1-f*.92:.83+.2*uplift)
    const z=.127+uplift*(.21+e.h*.26)
    // Side vectors turn with the loop even at its outermost point.
    const c=Math.cos(f*Math.PI)
    for(const sign of [-1,1]){
     q.copy(p).addScaledVector(d,curl+sign*thick*c)
      .addScaledVector(y,-sign*thick*uplift).addScaledVector(n,z).toArray(A,i)
     i+=3
    }
   }
  }
  if(nearFloor)settleYarn(A)
  pos.needsUpdate=true
  g.computeVertexNormals()
 }
 return {mesh,update}
}
