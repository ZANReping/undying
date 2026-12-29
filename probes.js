// A rod owns one rounded capsule for the fixture solver and an
// equivalent swept centreline for free motion. The tip is the pivot
// while adjusting a seated rod; the centre is the pivot in free space.
function makeProbes(T,model,patient,props,controls,touch){
 const V=T.Vector3,Q=T.Quaternion,Z=new V(0,0,1),deg=Math.PI/180
 const tmp=new V(),dir=new V(),normal=new V(),base=new V(),pivot=new V(),view=new V(),aim=new V(),last=new V()
 const angle=new Q(),ray=new T.Raycaster()
 const ids=new Map(),root='probe-'
 let book=null,selected=null,serial=0
 const fields=['length','diameter','color','depth','yaw','pitch']
 function align(q,v){return q.setFromUnitVectors(Z,v)}
 function angles(cfg,v){
  cfg.yaw=Math.round(Math.atan2(v.y,v.x)/deg)
  cfg.pitch=Math.round(Math.asin(clamp(v.z,-1,1))/deg)
 }
 function axis(c){
  const p=c.pitch*deg,h=c.yaw*deg
  return dir.set(Math.cos(h)*Math.cos(p),Math.sin(h)*Math.cos(p),Math.sin(p))
 }
 function shape(row){
  const d=row.diameter
  return [{size:[d,d,row.length],capsule:true}]
 }
 function geometry(row){
  const g=new T.CapsuleGeometry(row.diameter*.5,Math.max(.01,row.length-row.diameter),9,32)
  g.rotateX(Math.PI/2)
  g.computeBoundingSphere()
  return g
 }
 function polymer(row){
  const m=new T.MeshPhongMaterial({color:row.color,specular:0x3a4248,shininess:22})
  const span=m.userData.rodSize={value:new T.Vector2(row.length,row.diameter)}
  m.onBeforeCompile=h=>{
   h.uniforms.rodSize=span
   h.vertexShader='varying vec3 mold;\n'+h.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\n mold=position;')
   h.fragmentShader='varying vec3 mold;uniform vec2 rodSize;\n'+h.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   float end=.5*(rodSize.x-rodSize.y);
   float u=abs(mold.z);
   float t=atan(mold.y,mold.x);
   float fw=clamp(fwidth(mold.z),.014,2.);
   float fine=1.-smoothstep(.08,.54,fw);
   float grain=sin(mold.x*56.+sin(mold.z*44.))*sin(mold.y*37.+mold.z*11.);
   float ridges=1.-smoothstep(.08,.24+fw*.2,abs(fract((end-u)*.66)-.5));
   float cuff=smoothstep(.07,.55,end-u)*(1.-smoothstep(3.1,4.7,end-u));
   diffuseColor.rgb*=1.+fine*.045*grain-.13*cuff*ridges;
   float tick=1.-smoothstep(.062,.12+.44*fw,abs(fract((mold.z+end)*.25)-.5)*4.);
   float rule=1.-smoothstep(.14,.21,abs(sin(t)));
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.64,.8,.78),.79*tick*rule*smoothstep(4.1,4.5,end-u));
   diffuseColor.rgb+=.14*(1.-smoothstep(.15,.31+fw,abs(u-end+5.3)));
   `)
  }
  return m
 }
 function savePose(p){
  const row=p.recorded
  p.pos.toArray(row.p);p.q.toArray(row.q)
  row.fixed=p.fixed;props.saveRest(p,row)
  if(!p.fixed&&!p.held)angles(row,dir.copy(Z).applyQuaternion(p.q))
 }
 function update(p){
  props.sync(p);props.shade(p)
  p.group.updateWorldMatrix(true,true)
  savePose(p)
 }
 function notify(p){
  if(p!==selected||s.selected!==18||!avatar?.workshop)return
  const cfg=avatar.workshop.choice(18)
  for(const key of fields)cfg[key]=p.recorded[key]
  avatar.workshop.syncRod()
 }
 function releaseSite(p){
  p.socket=p.site=null;p.reach=null;p.blocked=false
  delete p.recorded.seat;delete p.recorded.plane
 }
 function attach(row){
  const group=new T.Group(),mesh=new T.Mesh(geometry(row),polymer(row))
  mesh.castShadow=mesh.receiveShadow=true
  group.add(mesh);group.position.fromArray(row.p);group.quaternion.fromArray(row.q).normalize()
  const p=props.add(row.id,'橡胶棒',group,{kind:'rod',shapes:shape(row),record:false,mass:clamp(row.length*row.diameter*row.diameter*.00045,.23,3.8)})
  p.rubber=true;p.mesh=mesh;p.recorded=row;p.fixed=!!row.fixed
  p.socket=row.seat||null;p.site=touch.make(row.seat?.data)
  p.savePose=()=>savePose(p)
  p.ignore=g=>!!p.socket&&(p.socket.head?g.tag==='head':g.tag==='trunk'||
   (g.tag==='limb'&&g.c?.id===p.socket.data.region))
  p.beforeGrab=()=>{
   releaseSite(p);p.fixed=false
   p.recorded.fixed=false;notify(p)
  }
  p.released=()=>{savePose(p);notify(p)}
  p.dispose=()=>{mesh.geometry.dispose();mesh.material.dispose();ids.delete(row.id)}
  props.readRest(p,row)
  ids.set(row.id,p)
  return p
 }
 function seat(p){
  const ch=p.socket
  const valid=ch&&touch.read(p.site)
  const port=valid&&patient.interior?.follow(ch.key,p.site.pos)
  if(!valid||!port&&(ch.key.startsWith('window-')||!touch.exists(ch.key))){
   releaseSite(p);props.fixed(p,false);notify(p);return
  }
  if(port?.cell)ch.key=port.key
  const row=p.recorded
  if(port)normal.copy(port.n)
  else normal.copy(p.site.normal).multiplyScalar(ch.sign)
  if(normal.lengthSq()<.1)normal.fromArray(ch.out)
  // The inlet is driven before facial skinning, this anchor afterward.
  // Rotate relative to the local opening as it moves. Oblique contact
  // reaches the wall earlier. The tip never passes the back surface.
  axis(row)
  if(port&&ch.tangent){
   // Preserve roll as well as tilt of a turning section.
   const dx=dir.dot(tmp.fromArray(ch.tangent)),dz=dir.dot(base.fromArray(ch.out))
   const dy=dir.dot(base.cross(tmp))
   dir.copy(port.n).multiplyScalar(dz).addScaledVector(port.x,dx).addScaledVector(port.y,dy).normalize()
  }else dir.applyQuaternion(angle.setFromUnitVectors(tmp.fromArray(ch.out),normal)).normalize()
  const signed=dir.dot(normal),radius=row.diameter*.5
  if(signed<=0){
   // Once the shaft crosses the tangent the near end is no longer the
   // seated end. Unseat it and support both end caps on the exterior.
   const at=p.site.pos.toArray()
   angles(row,dir);p.depth=0;releaseSite(p)
   row.plane={at,n:normal.toArray()}
   restOnPlane(p);update(p);notify(p)
   return
  }
  const cos=clamp(signed,0,1)
  const lateral=Math.sqrt(Math.max(0,1-cos*cos))
  const stop=(ch.r-radius)*cos/Math.max(.022,lateral)
  const length=port?Math.min(port.limit/Math.max(.55,cos),row.length-radius):
   Math.max(0,Math.min(ch.depth,row.length-radius,stop+radius))
  let depth=length*row.depth*.01*footSoft(0,.31,cos)
  p.pos.copy(p.site.pos)
  if(port){
   // A cap pick may be anchored on the deep lining. Measure the
   // insertion at the moving inlet, not at the bottom of the recess.
   if(port.kind==='mouth'&&ch.data.bind){
    // The original pick on two closed lips moves onto one lip as
    // the jaw opens. Keep the transverse material coordinate, using
    // the actual mid-gap for the contacting end.
    const dx=(ch.data.bind[0]-314.57)*.956
    p.pos.copy(port.o).addScaledVector(port.x,dx)
   }
   patient.interior.guide(port,p.pos,radius)
   depth=patient.interior.travel(port,p.pos,dir,radius,depth)
   if(port.kind==='vault'||port.kind==='mouth'){
    const h=patient.interior.sample(p.pos.x,p.pos.y,p.pos.z,0,true,port.key)
    if(h?.limit<0)p.pos.addScaledVector(port.n,-h.limit)
   }
  }
  p.depth=depth
  // The slider holds the requested depth. Preserve it while showing
  // how far the tip can actually travel in this orientation.
  p.reach=length>0?Math.round(100*depth/length):0
  p.blocked=length*row.depth*.01-depth>.08||length<=0&&row.depth>0
  p.pos.addScaledVector(dir,row.length*.5-depth)
  if(cos<.48)p.pos.addScaledVector(normal,radius*(1-cos)*(1-footSoft(0,.48,cos)))
  align(p.q,dir)
  update(p)
 }
 function choose(p,cfg){
  selected=p
  if(!p)return
  if(cfg)for(const key of fields)cfg[key]=p.recorded[key]
 }
 function place(x,y,q,cfg){
  hydrate()
  let site=null,ch=null
  const camera=controls.camera
  if(q?.world){
   pivot.copy(q.world);pivot.y*=-1
   site=touch.contact(q)
   view.copy(camera.position);view.y*=-1;view.sub(pivot).normalize()
   if(site)normal.copy(site.normal)
   else normal.copy(view)
   if(normal.dot(view)<0)normal.negate()
   if(normal.lengthSq()<.04)normal.copy(view)
   if(site)ch=touch.passage(q)
   const port=ch&&patient.interior?.find(ch.key)
   if(port){
    normal.copy(port.n)
    const room=patient.interior.guide(port,tmp.copy(site.pos),cfg.diameter*.5,aim)
    ch.r=Math.max(.3,Math.min(ch.r,room))
    ch.tangent=port.x.toArray()
   }
  }else{
   ray.setFromCamera({x:x/313.5-1,y:1-y/313.5},camera)
   const r=ray.ray
   if(r.direction.z>-.06)return
   // Resolve each support at the corresponding ray depth. Reusing
   // floor coordinates moves a placed object off the pointer in an
   // inclined view and can put a new probe inside the disposal cart.
   const at=h=>{
    const t=(h-r.origin.z)/r.direction.z
    if(t<0)return false
    r.at(t,pivot);pivot.y*=-1;return true
   }
   const z=recyclerPosition
   if(at(-28.6)&&!belowBed(pivot.x,pivot.y,0)){
    // The visible mattress lies in front of the floor.
   }else if(installed('recycler')&&at(-26.5)&&Math.abs(pivot.x-z.x)<z.rx+14&&Math.abs(pivot.y-z.y)<z.ry+12){
    const axisDir=axis(cfg),r=cfg.diameter*.5,len=.5*Math.max(0,cfg.length-cfg.diameter)
    const rim=()=>Math.abs(pivot.x-z.x)+r+len*Math.abs(axisDir.x)>=z.rx||
     Math.abs(pivot.y-z.y)+r+len*Math.abs(axisDir.y)>=z.ry
    if(!rim()&&at(z.z-1.5)&&rim())at(-26.5)
   }else if(!at(wardFloorZ))return
   if(pivot.x<wardWalk.x0||pivot.x>wardWalk.x1||pivot.y<wardWalk.y0||pivot.y>wardWalk.y1)return
   normal.copy(Z)
  }
  if(ch){
   cfg.diameter=clamp(Math.min(cfg.diameter,Math.floor(ch.r*8.6)*.2),.6,19)
   angles(cfg,ch.tangent?aim:normal)
  }
  cfg.length=Math.max(cfg.length,Math.ceil(cfg.diameter)+1)
  if(!selected){
   const row={id:root+Date.now().toString(36)+'-'+(++serial).toString(36),
    p:pivot.toArray(),q:[0,0,0,1],fixed:true,sleep:true}
   for(const key of fields)row[key]=cfg[key]
   book.push(row)
   choose(attach(row))
  }
  const p=selected,row=p.recorded
  props.fixed(p,true);releaseSite(p)
  for(const key of fields)row[key]=cfg[key]
  resize(p)
  if(ch){
   const head=ch.key==='vault'||site.data.region===0&&!(q.cap?.free)
   p.socket=row.seat={key:ch.key,label:ch.label,head,out:normal.toArray(),tangent:ch.tangent,data:site.data,
    sign:site.normal.dot(normal)<0?-1:1,depth:ch.depth,r:ch.r}
   p.site=site
   seat(p)
  }else{
   row.plane={at:pivot.toArray(),n:normal.toArray()}
   restOnPlane(p);update(p)
  }
  return p
 }
 // Re-evaluate the tangent support after a size or orientation change.
 // A tilted capsule rests on an end cap, a horizontal one on its side.
 function restOnPlane(p){
  const row=p.recorded,h=axis(row),plane=row.plane
  if(plane){
   normal.fromArray(plane.n)
   const space=.5*row.diameter+.5*(row.length-row.diameter)*Math.abs(h.dot(normal))
   p.pos.fromArray(plane.at).addScaledVector(normal,space+.42)
  }
  align(p.q,h)
  p.pos.z=Math.max(p.pos.z,wardFloorZ+.5*(row.diameter+(row.length-row.diameter)*Math.abs(h.z)))
 }
 function resize(p){
  const r=p.recorded
  const span=p.mesh.material.userData.rodSize.value
  if(span.x!==r.length||span.y!==r.diameter){
   span.set(r.length,r.diameter)
   p.mesh.geometry.dispose();p.mesh.geometry=geometry(r)
   props.reshape(p,shape(r))
   p.mass=clamp(r.length*r.diameter*r.diameter*.00045,.23,3.8)
  }
  p.mesh.material.color.set(r.color)
 }
 function adjust(cfg,key){
  const p=selected
  if(!p)return
  const row=p.recorded
  cfg.length=Math.max(Math.ceil(cfg.diameter)+1,cfg.length)
  if(p.socket)cfg.diameter=Math.max(.6,Math.min(cfg.diameter,Math.floor(p.socket.r*9.5)*.2))
  if(key!=='color'&&!p.fixed)props.fixed(p,true)
  for(const k of fields)row[k]=cfg[k]
  resize(p)
  if(p.socket)seat(p)
  else{
   if(key!=='color')restOnPlane(p)
   update(p)
  }
  notify(p)
 }
 function toggle(){
  const p=selected
  if(!p)return
  releaseSite(p);props.fixed(p,!p.fixed)
  notify(p)
 }
 function discard(p){
  const i=book.indexOf(p.recorded)
  if(i<0)return false
  props.remove(p);book.splice(i,1)
  if(p===selected)selected=null
  return true
 }
 function remove(){if(selected)discard(selected)}
 function hydrate(){
  if(!book||book!==s.rods){
   for(const p of ids.values())props.remove(p)
   selected=null
   book=s.rods=Array.isArray(s.rods)?s.rods:[]
   for(const row of book)if(row.id?.startsWith(root))selected=attach(row)
  }
  for(const p of ids.values())if(p.socket?.key==='mouth')
   patient.face.inlet=Math.max(patient.face.inlet||0,clamp(.23+p.recorded.diameter*.133,.42,1))
 }
 // The first pose after loading must rebuild active cap geometry and
 // organ anchors before deciding whether a saved opening has closed.
 function follow(){
  for(const p of ids.values()){
   if(p.socket)seat(p)
   const load=Math.min(1,p.load||0);p.load=0
   const delta=load-(p.compression||0)
   if(load||Math.abs(delta)>.0001){
    const k=p.compression=(p.compression||0)+delta*(delta>0?.49:.21)
    p.mesh.scale.set(1+.016*k,1+.016*k,1-.031*k)
   }
   if(p.wasMoving&&p.sleep)notify(p)
   p.wasMoving=!p.sleep
  }
 }
 hydrate()
 return {place,choose,toggle,remove,discard,adjust,hydrate,follow,ids,get selected(){return selected}}
}
