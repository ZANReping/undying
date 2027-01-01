// In-world bindings and hand-operated tools. Endpoints are stored in
// material coordinates. The live shape can follow pose, dress and cuts
// without resampling the screen or serializing mesh buffers.
function makeFieldKit(T,model,patient,ward,controls,workshop,kit){
 const V=T.Vector3,Q=T.Quaternion,props=ward.props
 const {points:touch,bonds}=workshop
 const root=new T.Group(),live=new Map(),threads=new Map(),targets=[]
 const forward=new V(1,0,0),zAxis=new V(0,0,1)
 const temp=new V(),v=new V(),u=new V(),w=new V(),diff=new V(),arm=new V()
 const normal=new V(),axis=new V(),mid=new V(),aim=new V(),o=new V()
 const matrices=new T.Matrix4()
 const yarn=new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,shininess:16})
 const flax=new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,shininess:13,specular:0x554438})
 // Keep the helical lay in arc length, even on a tapered coil. The
 // circular coordinates cross the UV seam without a wide dark stripe.
 flax.onBeforeCompile=shader=>{
  shader.vertexShader='attribute vec3 strand;varying vec3 yarnPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   yarnPoint=strand;
  `)
  shader.fragmentShader='varying vec3 yarnPoint;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   float turnAngle=atan(yarnPoint.y,yarnPoint.x);
   float lay=3.*turnAngle-yarnPoint.z*2.29;
   float dist=length(fwidth(yarnPoint));
   float relief=1.-smoothstep(.88,2.18,dist);
   float ridges=.5+.5*cos(lay);
   float groove=(1.-smoothstep(.04,.41,ridges))*relief;
   float nap=sin(13.*turnAngle+yarnPoint.z*7.+.48*sin(5.*lay));
   float fine=1.-smoothstep(.13,.43,dist);
   float height=.065*relief*ridges+.005*fine*nap;
   diffuseColor.rgb*=(1.-.39*groove+.06*nap*fine+relief*.075*cos(lay+1.33));
  `).replace('#include <normal_fragment_maps>',`
   #include <normal_fragment_maps>
   vec3 ddx=dFdx(-vViewPosition),ddy=dFdy(-vViewPosition);
   vec3 ua=cross(ddy,normal),ub=cross(normal,ddx);
   float vol=dot(ddx,ua);
   vec3 roughnessSlope=sign(vol)*(dFdx(height)*ua+dFdy(height)*ub)/max(1.e-8,abs(vol));
   normal=normalize(normal-roughnessSlope/max(1.,length(roughnessSlope)*2.72));
  `)
 }
 const gold=new T.MeshPhongMaterial({color:0xedb25a,shininess:64,specular:0xdcc6aa})
 const dark=new T.MeshPhongMaterial({color:0x613a26,shininess:11})
 const cyan=new T.MeshPhongMaterial({color:0x25545d,shininess:28})
 const mint=new T.MeshPhongMaterial({color:0x79e9d4,shininess:48,emissive:0x194647})
 const shell=new T.SphereGeometry(1,16,11),tire=new T.TorusGeometry(1,.22,8,22)
 let serial=0,book=null,revision=-1,draft=null
 root.name='固定与缝合';model.add(root)
 const plain=(geo,mat,parent=root)=>{
  const obj=new T.Mesh(geo,mat)
  obj.receiveShadow=obj.castShadow=true;obj.userData.binding=true;parent.add(obj)
  return obj
 }
 const marker=plain(shell,mint)
 marker.visible=false;marker.scale.setScalar(.93)
 const relaxing=new Set()
 function label(o){
  return o.data.kind===21?'绳结':o.data.kind===22?'缝线':'夹子'
 }
 // Shared strand renderer for thread, binding and free length. Transport
 // a single normal between rings to avoid jumps at a vertical tangent.
 function line(n,r,color,braid=false){
  const W=braid?12:6,g=new T.BufferGeometry(),index=[]
  const P=new T.BufferAttribute(new Float32Array(3*W*n),3).setUsage(T.DynamicDrawUsage)
  const N=new T.BufferAttribute(new Float32Array(3*W*n),3).setUsage(T.DynamicDrawUsage)
  const C=new T.BufferAttribute(new Float32Array(3*W*n),3)
  const col=new T.Color(color),points=Array.from({length:n},()=>new V())
  const X=new V(),Y=new V(),Z=new V(),last=new V(1,0,0),q=new V()
  const strand=braid?new T.BufferAttribute(new Float32Array(3*W*n),3).setUsage(T.DynamicDrawUsage):null
  if(strand)g.setAttribute('strand',strand)
  const Xs=[],Ys=[]
  for(let i=0;i<n;i++)for(let j=0;j<W;j++){
   const k=i*W+j,next=i*W+(j+1)%W
   if(i)index.push(k-W,next-W,k,k,next-W,next)
   const t=2*Math.PI*j/W
   Xs.push(Math.cos(t));Ys.push(Math.sin(t))
   const f=braid?(.93+.06*Math.cos(j*1.571)+.04*Math.sin(.73*i+j*1.7)):1
   C.setXYZ(k,col.r*f,col.g*f,col.b*f)
  }
  g.setAttribute('position',P);g.setAttribute('normal',N);g.setAttribute('color',C);g.setIndex(index)
  const obj=plain(g,braid?flax:yarn)
  obj.frustumCulled=false
  function update(radius=r){
   X.copy(last)
   let arc=0
   for(let i=0;i<n;i++){
    const p=points[i]
    if(braid&&i)arc+=p.distanceTo(points[i-1])/radius
    Z.subVectors(points[Math.min(n-1,i+1)],points[Math.max(i-1,0)]).normalize()
    if(Z.lengthSq()<.1)Z.set(0,1,0)
    if(Math.abs(X.dot(Z))>.98)X.copy(Math.abs(Z.z)>.8?forward:zAxis)
    Y.crossVectors(Z,X).normalize();X.crossVectors(Y,Z).normalize()
    if(i===0)last.copy(X)
    for(let j=0;j<W;j++){
     const k=i*W+j
     q.copy(X).multiplyScalar(Xs[k]).addScaledVector(Y,Ys[k])
     N.setXYZ(k,q.x,q.y,q.z)
     if(strand)strand.setXYZ(k,Xs[k],Ys[k],arc)
     const size=radius*(braid?.977+.023*Math.cos(j*Math.PI*.5-arc*2.29):1)
     P.setXYZ(k,p.x+q.x*size,p.y+q.y*size,p.z+q.z*size)
    }
   }
   P.needsUpdate=N.needsUpdate=true
   if(strand)strand.needsUpdate=true
  }
  return {obj,points,update,dispose(){obj.removeFromParent();g.dispose()}}
 }
 function remove(row){
  row.active=false
  for(const p of row.lines)p.dispose()
  for(const p of row.meshes)p.removeFromParent()
  if(row.end)props.remove(row.end)
  live.delete(row.data);threads.delete(row.data)
 }
 function make(data,m){
  const row={data,mark:m,active:false,a:touch.make(data.a),b:touch.make(data.b),
   lines:[],meshes:[],spots:[],pull:new V(),direction:new V(),position:new V(),heat:0}
  const cord=(...args)=>{const o=line(...args);row.lines.push(o);return o}
  const bead=(geo,mat,scale)=>{
   const o=plain(geo,mat);o.scale.setScalar(scale);row.meshes.push(o);return o
  }
  if(data.kind===22){
   row.thread=cord(13,.202,0x144951)
   row.lace=cord(8,.131,0x366d77)
   row.knot=bead(tire,cyan,.49)
   threads.set(data,row)
  }else if(data.kind===21){
   row.tie=cord(51,.99,0xe4ad69,true)
   row.string=cord(28,1.08,0xd79e5b,true)
   row.knot=bead(tire,dark,2.06);row.top=bead(shell,gold,1.47)
   row.last=row.string.points.map(x=>x.clone())
   row.drift=new V();row.axis=new V()
   row.half=0;row.tension=0;row.load=0
   live.set(data,row)
  }else{
   const item=kit.get(23)
   item.animate(0,1)
   const clip=row.clip=item.root.clone()
   clip.rotation.set(0,0,0);clip.position.setScalar(0);clip.scale.setScalar(.69)
   clip.traverse(o=>{o.castShadow=o.receiveShadow=true;o.userData.binding=true})
   root.add(clip);row.meshes.push(clip)
   row.swing=.15;row.omega=0
   live.set(data,row)
  }
  return row
 }
 function needleOff(){draft=null;marker.visible=false}
 function reset(region=null){
  needleOff()
  const hit=d=>!d.item&&(region===null||d.region===rootRegion(region))
  const rootRegion=p=>p===4?3:p===7||p===8?p-2:p===9||p===10?p-8:p
  for(const row of relaxing)if(hit(row.data.a))relaxing.delete(row)
  for(const row of live.values())if(hit(row.data.a))remove(row)
  if(s.fixings)s.fixings=s.fixings.filter(d=>!hit(d.a))
  if(s.chops)for(const k of Object.keys(s.chops))if(hit({region:+k}))delete s.chops[k]
  for(const row of threads.values())if(hit(row.data.a))remove(row)
  book=s.fixings;revision=-1
 }
 function sync(){
  if(book!==s.fixings){
   relaxing.clear()
   for(const row of live.values())remove(row)
   book=s.fixings
   if(Array.isArray(book))for(const d of book)if(d.a?.bind&&[21,23].includes(d.kind))make(d)
  }
  if(markRevision===revision)return
  revision=markRevision
  for(const row of threads.values())if(!s.marks.includes(row.mark)||!row.mark.sutures?.includes(row.data))remove(row)
  for(const m of s.marks)if(m.sutures)for(const d of m.sutures)if(!threads.has(d))make(d,m)
  if(draft&&!s.marks.includes(draft.mark))needleOff()
 }
 function midpoint(a,b,at){
  return at.copy(a.pos).add(b.pos).multiplyScalar(.5)
 }
 function thread(row){
  const {a,b,knot,thread,lace,spots}=row
  if(!touch.read(a)||!touch.read(b)||a.pos.distanceToSquared(b.pos)>52*52)return false
  normal.addVectors(a.normal,b.normal).normalize()
  axis.subVectors(b.pos,a.pos).normalize();arm.crossVectors(normal,axis).normalize()
  const l=a.pos.distanceTo(b.pos)
  const arc=clamp(l*.091,.37,1.39)
  for(let i=0;i<thread.points.length;i++){
   const t=i/(thread.points.length-1),f=Math.sin(t*Math.PI)
   thread.points[i].lerpVectors(a.pos,b.pos,t).addScaledVector(normal,-.13+f*arc+.29*footSoft(0,.22,f))
    .addScaledVector(arm,.28*Math.sin(t*Math.PI*2))
  }
  thread.update()
  const pt=thread.points[4]
  knot.position.copy(pt);knot.quaternion.setFromUnitVectors(zAxis,axis)
  for(let i=0;i<8;i++){
   const t=i/7
   lace.points[i].copy(pt).addScaledVector(arm,1.6*t).addScaledVector(axis,-.62*t)
    .addScaledVector(normal,.21+.48*Math.sin(Math.PI*t))
  }
  lace.update()
  spots[0]=thread.points[2];spots[1]=thread.points[6];spots[2]=thread.points[10]
  return true
 }
 function clip(row){
  const {a,clip,spots}=row
  if(!bonds.prepare(a,false))return false
  const r=clamp(a.radius*.27,1.29,3.72)
  normal.copy(a.normal)
  if(normal.lengthSq()<.3)normal.copy(zAxis)
  const t=clamp(.08+row.heat*.27,.08,.33)
  row.heat+=(1-row.heat)*.23
  row.pull.copy(normal).multiplyScalar(r*(.7+t))
  // Apply the soft patch before locating the new jaw contact.
  if(a.patch)bonds.strain(a,row.pull,false)
  touch.read(a)
  const size=(a.pin||a.obj?.digit) ? .37 : .71
  clip.scale.setScalar(size)
  clip.position.copy(a.pos).addScaledVector(normal,-.68)
  row.omega=(row.omega+(.41*(1-normal.z*normal.z)-row.swing)*.16)*.81
  row.swing+=row.omega
  v.copy(normal).addScaledVector(zAxis,-row.swing).normalize()
  if(v.lengthSq()<.1)v.copy(normal)
  u.copy(Math.abs(v.z)>.93?forward:zAxis).projectOnPlane(v).normalize()
  w.crossVectors(v,u).normalize()
  clip.quaternion.setFromRotationMatrix(matrices.makeBasis(v,u,w))
  spots[0]=a.pos
  for(let j=1;j<5;j++)(spots[j]??=new V()).copy(a.pos).addScaledVector(v,size*j*4.88)
  return true
 }
 // Keep the free end within reach on a narrow or rolled view. Check the
 // projected clearance around the portrait, caption and top buttons.
 function placeEnd(a,out){
  const side=a.pos.x<314?-1:1,camera=controls.camera
  const span=clamp(camera.position.distanceTo(temp.set(a.pos.x,-a.pos.y,a.pos.z))*.15,15,48)
  let best=-Infinity
  for(let j=0;j<16;j++){
   const t=(j%2?1:-1)*Math.ceil(j/2)*Math.PI/8
   u.copy(a.pos).addScaledVector(a.normal,5)
   u.x+=side*span*Math.cos(t);u.y-=span*Math.sin(t);u.z+=10
   temp.set(u.x,-u.y,u.z).project(camera)
   const x=Math.abs(temp.x),y=temp.y
   let score=Math.min(.86-x,.72-y,.86+y,Math.max(.36-x,.33+y))
   score=Math.min(score,.14)-.017*j
   if(!belowBed(a.pos.x,a.pos.y,a.pos.z)&&belowBed(u.x,u.y,-35))score-=.17
   if(score>best){best=score;out.copy(u)}
   if(score>.13)break
  }
 }
 function makeEnd(row){
  const {a,data}=row
  const group=new T.Group()
  plain(shell,dark,group).scale.set(3.59,3.59,4.64)
  const ring=plain(tire,gold,group);ring.scale.setScalar(4.05);ring.position.z=.53
  const button=plain(shell,gold,group);button.position.z=3.12;button.scale.set(2.9,2.9,2.06)
  if(data.tip)group.position.fromArray(data.tip)
  else placeEnd(a,group.position)
  if(data.q)group.quaternion.fromArray(data.q).normalize()
  const p=row.end=props.add(data.key,'绳端 · 拖动',group,{kind:'tether',record:false,mass:.48,
   shapes:[{size:[9,9,9.7],round:4.3}]})
  p.savePose=()=>{data.tip=p.pos.toArray();data.q=p.q.toArray();props.saveRest(p,data)}
  if(data.tip)props.readRest(p,data)
  else props.wake(p)
  p.savePose()
  const P=row.string.points
  for(let i=0;i<P.length;i++){
   const t=i/(P.length-1)
   P[i].lerpVectors(a.pos,p.pos,t);P[i].z+=8*Math.sin(Math.PI*t)
   row.last[i].copy(P[i])
  }
 }
 function centerRing(row,fade=1){
  const {a,tie}=row
  let r=bonds.hoop(a,mid,axis)
  if(a.chain&&!a.pin){
   const d=a.data.bind[1],e=a.chain.edges.find(e=>d<=e.b.by)||a.chain.edges.at(-1)
   const t=clamp((d-e.a.by)/(e.b.by-e.a.by),0,1)
   u.set(e.a.x,e.a.y,nodeHeight(e.id,e.a))
   w.set(e.b.x,e.b.y,nodeHeight(e.id,e.b))
   axis.subVectors(w,u).normalize();mid.lerpVectors(u,w,t)
   mid.addScaledVector(axis,temp.subVectors(a.pos,mid).dot(axis))
   r=clamp(mid.distanceTo(a.pos),a.radius*.61,a.radius*1.42)
  }
  const flat=axis.lengthSq()<.5
  if(flat){
   // On a broad surface the bite is a short hitch around a skin fold.
   axis.copy(a.normal);mid.copy(a.pos).addScaledVector(axis,-.41);r=3.1
  }
  const size=clamp(r*.12,.43,1.09)*(1-.052*row.load)
  u.subVectors(a.pos,mid).projectOnPlane(axis).normalize()
  if(u.lengthSq()<.3)u.copy(Math.abs(axis.z)<.8?zAxis:forward).projectOnPlane(axis).normalize()
  w.crossVectors(axis,u).normalize()
  const line=tie.points
  const skin=!a.obj&&!a.data.cap&&!a.data.hair
  if(skin){
   const old=row.contact
   if(!old||old.chain!==a.chain||old.version!==patient.surfaceIndex.version||old.finger!==a.pin?.op.f){
    row.contact=makeRopeContact(patient,bonds,a)
   }
   row.contact.press(mid,axis,r,size,row.load,row.direction,flat,fade)
   if(fade<1)return
   touch.read(a)
  }
  if(skin&&!flat)row.contact.fit(mid,axis,u,w,r,size,line)
  else for(let i=0;i<line.length;i++){
   const t=i/(line.length-1),angle=4*Math.PI*t,radius=r+size*.5
   line[i].copy(mid).addScaledVector(u,Math.cos(angle)*radius).addScaledVector(w,Math.sin(angle)*radius)
    .addScaledVector(axis,(t-.5)*3.56*size)
  }
  tie.update(size)
  if(skin&&!flat)row.position.copy(line[25]).addScaledVector(u,.34*size)
  else row.position.copy(a.pos).addScaledVector(a.normal,1.04)
  row.knot.position.copy(row.position);row.knot.quaternion.setFromUnitVectors(zAxis,w)
  row.top.position.copy(row.position).addScaledVector(a.normal,1.13)
  row.spots[0]=row.position;row.spots[1]=row.top.position
 }
 const shadow={free:true,id:4,fitted:true}
 function cable(row){
  const {string,last,end,position}=row
  const P=string.points,n=P.length-1
  const span=Math.max(64,position.distanceTo(end.pos))/n
  P[0].copy(position);P[n].copy(end.pos)
  for(let i=1;i<n;i++){
   const x=P[i],old=last[i]
   diff.subVectors(x,old).multiplyScalar(.94).clampLength(0,12)
   old.copy(x);x.add(diff);x.z-=.47
  }
  for(let pass=0;pass<8;pass++){
   const odd=pass%2
   for(let j=0;j<n;j++){
    const i=odd?n-1-j:j,a=P[i],b=P[i+1]
    diff.subVectors(b,a)
    const l=diff.length(),amount=(l-span)/Math.max(l,.001)
    if(i>0)a.addScaledVector(diff,amount*(i===n-1?1:.5))
    if(i<n-1)b.addScaledVector(diff,-amount*(i===0?1:.5))
   }
   // A soft bending resistance keeps slack strands from crimping into
   // sharp zigzags, without constraining the player's free endpoint.
   if(pass%2)for(let j=1;j<n;j++){
    const i=pass===1||pass===5?j:n-j,p=P[i]
    diff.lerpVectors(P[i-1],P[i+1],.5).sub(p)
    p.addScaledVector(diff,.084+Math.min(.45,diff.lengthSq()/(span*span)*.98))
   }
   if(pass===3||pass===7)for(let i=2;i<n;i++){
    const p=P[i],z=digitSupport(shadow,p.x,p.y,p.z,.88)
    if(p.z<z){p.z+=Math.min(4,z-p.z);last[i].z=p.z}
   }
  }
  string.update()
 }
 function rope(row){
  if(!bonds.prepare(row.a,true))return false
  if(!row.end)makeEnd(row)
  if(row.tension>.01&&!s.binLoads?.[row.data.a.item]){
   row.pull.copy(row.direction).multiplyScalar(Math.min(5.6,row.tension*.25))
   bonds.strain(row.a,row.pull,true);touch.read(row.a)
  }
  centerRing(row)
  cable(row)
  return true
 }
 function step(){
  for(const row of live.values()){
   if(!row.active||!row.end)continue
   if(s.binLoads?.[row.data.a.item]){row.tension=0;continue}
   const e=row.end
   const l=row.direction.subVectors(e.pos,row.position).length()
   row.tension=Math.max(0,l-64)
   const demand=row.tension/(row.tension+8.5)
   row.load+=(demand-row.load)*(demand>row.load?.37:.135)
   if(l>1e-6)row.direction.multiplyScalar(1/l)
   if(!row.tension)continue
   const stretch=row.tension,gain=clamp(stretch*.108,0,4.5)
   // Limit stretch with a mass-weighted impulse. A slack cord never
   // pushes the anchor apart or transmits the full pointer delta.
   if(!e.held&&!e.chase){
    if(e.sleep&&stretch>1.2)props.wake(e)
    if(!e.sleep)e.velocity.addScaledVector(row.direction,-Math.min(5,.23*stretch+.23*e.velocity.dot(row.direction)))
   }
   diff.copy(row.direction).multiplyScalar(gain*(e.held||e.chase?1:.15))
   bonds.impulse(row.a,diff)
   const p=row.a.node
   if(p===trunk.upper&&!movableTorso()&&Math.abs(p.x)<65&&Math.abs(p.y)<47){
    p.vx+=diff.x*.27;p.vy+=diff.y*.27;p.vz+=diff.z*.29
   }
  }
 }
 function forget(key){
  sync()
  for(const row of live.values())if(row.data.a.item===key)detach(row)
  for(const row of threads.values())if(row.data.a.item===key||row.data.b?.item===key)detach(row)
 }
 function inherit(){
  sync()
  pose(!root.visible,true)
 }
 function pose(inside,rebind=false){
  if(!rebind){
   sync()
   root.visible=!inside
   targets.length=0
  }
  if(inside&&!rebind)return false
  let deformed=false
  if(!rebind)for(const row of relaxing){
   const t=(performance.now()-row.released)/470
   if(t>=1||!s.motion||!bonds.prepare(row.a,true)||row.a.obj){relaxing.delete(row);continue}
   centerRing(row,.99*(1-t)*(1-t));deformed=true
  }
  for(const row of live.values()){
   if(rebind&&(!touch.inherit(row.a)||inside))continue
   row.active=row.data.kind===21?rope(row):clip(row)
   for(const o of row.meshes)o.visible=row.active
   for(const o of row.lines)o.obj.visible=row.active
   if(row.active){targets.push(row);deformed=true}
  }
  for(const row of threads.values()){
   if(rebind){
    const a=touch.inherit(row.a),b=touch.inherit(row.b)
    if(!a&&!b||inside)continue
   }
   row.active=thread(row)
   for(const o of row.lines)o.obj.visible=row.active
   row.knot.visible=row.active
   if(row.active)targets.push(row)
  }
  marker.visible=!!draft&&s.selected===22&&touch.read(draft.site)
  if(marker.visible)marker.position.copy(draft.site.pos).addScaledVector(draft.site.normal,.54)
  return deformed
 }
 function hit(ray,limit){
  const i=s.selected
  if(!targets.length||dragMode&&i!==21||![1,21,23].includes(i))return
  let best=Infinity,match=null,spot
  for(const target of targets){
   if(!target.active||target.data.kind!==(i===1?22:i))continue
   for(const v of target.spots){
    temp.set(v.x,-v.y,v.z)
    const depth=ray.origin.distanceTo(temp)
    const pad=clamp(depth*.007,1.43,7.18)+(i===23?1.14:.29)
    if(depth>limit+pad+1.6)continue
    const d=ray.distanceSqToPoint(temp)
    if(d<pad*pad&&d<best){match=target;spot=v;best=d}
   }
  }
  if(!match)return
  let q=touch.asHit(match.a)
  if(!q&&match.a.obj?.digit){
   const {data}=match.a,[x,y,depthZ]=data.bind
   q={x,y,depthZ,p:data.p,region:data.region,world:new V(spot.x,-spot.y,spot.z)}
  }
  if(!q)return
  q.binding=match
  return q
 }
 function cancel(){needleOff()}
 function record(data){
  ;(s.fixings??=[]).push(data)
  book=s.fixings
  return make(data)
 }
 function find(q,tool){
  if(q?.binding)return q.binding
  if(tool!==1&&tool!==21&&tool!==23||!q?.anchor)return
  sync()
  const loc=q.world
  let best=tool===1?2.57:tool===23?3.63:4.96,match
  for(const row of (tool===1?threads:live).values()){
   if(tool!==1&&row.data.kind!==tool||!touch.read(row.a))continue
   temp.copy(row.a.pos)
   if(row.b&&touch.read(row.b))midpoint(row.a,row.b,temp)
   temp.y*=-1
   const d=temp.distanceTo(loc)
   if(d<best){best=d;match=row}
  }
  return match
 }
 function trace(q,type,path,extra={}){
  const m={...surfaceLayer(q),x:q.x,y:q.y,p:q.p,region:q.region,i:type,trace:path,spatial:!q.cap,
   back:q.back,cap:q.cap,limits:traceLimits(q),seed:Math.random()*100000,time:Date.now(),...extra}
  if(s.marks.length>=96){
   const oldest=s.marks.findIndex(m=>!m.cut&&!m.sutures?.length)
   if(oldest>=0)s.marks.splice(oldest,1)
  }
  s.marks.push(m)
  return m
 }
 function imprint(row){
  const site=row.a
  if(!touch.read(site))return
  const q=touch.asHit(site)
  const points=[]
  if(!q||q.hair||q.cap)return
  if(row.tie){
   const line=row.tie.points
   for(let i=0;i<=24;i++){
    const a=line[i]
    const h=touch.closest(a,4.6,k=>k===q.region)
    if(h&&h.anchor)points.push([...strokePoint(h),.63])
   }
  }
  if(points.length<2||points.some((p,k)=>k&&Math.hypot(...p.slice(0,3).map((x,j)=>x-points[k-1][j]))>10)){
   const [x,y,z]=strokePoint(q)
   points.length=0
   for(let k=-4;k<=4;k++)points.push([x+k,y+.03*k*k,z,.58])
  }
  trace(q,2,points,{stripe:'rope'})
 }
 // Cleanup is a reversible edit. Taking a rope off with the eraser
 // must not create a fresh pressure mark or award energy.
 function detach(row){
  const {data,mark}=row
  const list=mark?mark.sutures:s.fixings
  const i=list?.indexOf(data)??-1
  if(i<0)return
  list.splice(i,1)
  if(mark&&!list.length)delete mark.sutures
  remove(row)
  return {data,mark,i}
 }
 function reattach(edit){
  const {data,mark,i}=edit
  if(mark&&!s.marks.includes(mark)||!touch.available(data.a)||!touch.available(data.b))return
  const list=mark?(mark.sutures??=[]):(s.fixings??=[])
  if(list.includes(data))return
  list.splice(i,0,data);make(data,mark)
 }
 function release(row){
  if(row.mark){
   const m=row.mark
   m.sutures=m.sutures.filter(t=>t!==row.data)
   if(!m.sutures.length)delete m.sutures
   remove(row)
   return '缝线已崩开，原切口重新张开。'
  }
  if(row.tie){
   imprint(row)
   if(row.contact&&!row.a.obj&&s.motion){
    row.released=performance.now()
    relaxing.add(row)
   }
  }
  s.fixings.splice(s.fixings.indexOf(row.data),1)
  remove(row)
  return row.tie?row.a.obj?'绳结已解开。':'绳结已解开，留下一圈勒痕。':'已松开夹子。'
 }
 function fasten(q,i,c){
  const a=touch.descriptor(q)
  if(!a?.bind)return '请在角色表面选择位置。'
  c.cued=true
  const key='fix-'+Date.now().toString(36)+'-'+(++serial)
  const data={kind:i,key,a}
  const row=record(data)
  if(i===21){row.active=rope(row);return '已系绳。切换「拖动」，拉住金色绳端。'}
  row.active=clip(row)
  return '夹子已固定。再次点它即可松开。'
 }

 // A stitch remembers arc length along the original cut. Opening or
 // removing a neighbouring stitch never destroys the original profile.
 function wound(q,prefer){
  if(!q?.anchor||q.hair||q.cap)return
  const p=strokePoint(q)
  let best=Infinity,result
  for(const m of s.marks){
   if((prefer&&prefer!==m)||m.cut||m.hair||m.globe||m.cranial||m.cap||m.stripe||m.grasp||
     !m.spatial||!m.trace?.length||![0,1,4,6,7].includes(m.i)||!traceMatch(m,q)||!markOnLayer(m,q))continue
   if(m.limits&&(q.y<m.limits[0]||q.y>m.limits[1]))continue
   const path=patient.tissue.onOutfit(m)
   if(!path?.length)continue
   let length=0,closest=Infinity,at,center,tangent
   for(let i=path.length>1?1:0;i<path.length;i++){
    const a=path[i?i-1:0],b=path[i]
    if(!a||!b)continue
    u.fromArray(a);v.fromArray(b).sub(u)
    const l=v.length()
    const k=l?clamp(temp.fromArray(p).sub(u).dot(v)/(l*l),0,1):0
    u.addScaledVector(v,k)
    const d=temp.fromArray(p).distanceTo(u)
    if(d<closest){
     closest=d;at=length+k*l;center=u.clone()
     tangent=l?v.clone().normalize():null
    }
    length+=l
   }
   if(closest>Math.max(10.9,(m.spread||0)*19+5)||closest>=best||!center)continue
   if(q.c?.edges&&segmentAt(q.region,center.y)!==q.c)continue
   const site=touch.contact(q)
   if(!site)continue
   const offset=new V().fromArray(p).sub(center)
   if(tangent)offset.projectOnPlane(tangent)
   best=closest;result={mark:m,site,center,at,length,tangent,offset}
  }
  return result
 }
 function sew(c,q){
  const start=draft||wound(c.origin)
  if(!start){needleOff();return '请选择切口一侧的边缘。'}
  const end=wound(q,start.mark)
  if(!draft&&(!end||!c.travel||c.travel<4)){
   draft=start;c.first=c.cued=true
   return '第一针已定位。点切口另一侧收紧缝线。'
  }
  if(!end){draft=start;return '第二针需落在同一切口的另一侧。'}
  const dist=start.site.pos.distanceTo(end.site.pos)
  const d=start.offset.dot(end.offset)
  if(dist<.85||dist>46||Math.abs(start.at-end.at)>Math.max(7.6,.82*dist)||d>.07*dist){
   draft=start
   return dist>46?'两点距离太远。请在同一段切口两侧落针。':'请跨过切口，在相对的边缘落针。'
  }
  const m=start.mark,length=Math.max(.01,start.length)
  const t=(start.at+end.at)*.5/length
  const row={kind:22,a:start.site.data,b:end.site.data,t,span:clamp(5.6+dist*.45,6,13)/length}
  ;(m.sutures??=[]).push(row)
  needleOff();make(row,m);c.cued=true
  return '缝合第 '+m.sutures.length+' 针。可继续缝合，或用尖嘴钳拆线。'
 }
 // Sweep a single blade at release. Screen samples are mapped back to
 // the same component, so a stroke cannot jump to the opposite limb.
 function sweep(c,chop){
  const q=c.origin,angle=c.travel>5?Math.atan2(c.y-c.fromY,c.x-c.fromX):chop?-.19:.33
  const dx=Math.cos(angle),dy=Math.sin(angle)
  c.angle=-angle
  const path=[strokePoint(q)],cam=controls.camera
  const scale=313.5/(q.world.distanceTo(cam.position)*Math.tan(cam.fov*Math.PI/360))
  const reach=chop?16.5:clamp(c.travel/scale*.63,23.5,46)
  const points=chop?8:12
  const a=strokePoint(q)
  for(const sign of [-1,1])for(let j=1;j<=points;j++){
   const t=j/points,h=t*reach*sign,bend=chop?.67*t*t:3.26*t*t
   const hit=controls.hit(c.fromX+scale*(dx*h-dy*bend),c.fromY+scale*(dy*h+dx*bend))
   if(!hit||!hit.anchor||hit.region!==q.region||hit.c!==q.c||!!q.cap!==!!hit.cap||!!hit.hair!==!!q.hair||
    q.region===3&&bodyShift(hit.y)!==bodyShift(q.y))break
   const p=strokePoint(hit),last=path[sign===1?path.length-1:0]
   if(Math.hypot(last[0]-p[0],last[1]-p[1],last[2]-p[2])>8.65)break
   if(sign===1)path.push(p);else path.unshift(p)
  }
  if(path.length<3){
   const d=q.cap?[dx,dy,0]:patient.surfaceIndex.tangent(q,dx,dy)
   path.length=0
   for(let i=-4;i<=4;i++)path.push(a.map((v,k)=>v+i*.91*(d?.[k]||0)))
  }
  const n=path.length-1
  for(let j=0;j<=n;j++){
   const t=j/n
   path[j].push(chop?.83+.17*Math.sin(Math.PI*t):.29+.67*Math.sin(Math.PI*t)**.63)
  }
  return path
 }
 function pay(c,q,multiplier=1,separate=false){
  const i=c.i,tool=tools[i],p=q.p
  const local=q.loose||q.globe||isolatedSite(p,q.y,q.c,q.cap)
  if(local||!multiplier||p<0)return 0
  const gain=Math.round(outputRate(i,p)*multiplier)
  s.power+=gain;s.total+=gain;s.combo=nextCombo(i);s.last=i;s.taps++
  s.pain=clamp(s.pain+Math.round(tool[3]*multiplier),0,vitalCap('pain'))
  s.mind=clamp(s.mind+Math.round(tool[4]*multiplier),0,vitalCap('mind'))
  chargeHealth(Math.round(tool[5]*multiplier),0)
  hitAt=performance.now();until=hitAt+530;heal=false;flashPoint=[q.x,q.y]
  if(!isDown()){
   c.hurt=(i===23?.16:i===20?.47:.81)*multiplier
   braceJaw((i===23?.22:i===20?.54:.82)*multiplier,q.x>=314?1:-1)
   if(!separate)hitImpulse(p,q.x,q.y,i===19?2:1,q.c,(i===23?.09:i===20?.27:.41)*multiplier,false,q.cap)
   else startLegReflex(.53)
  }
  return gain
 }
 function blade(c,q){
  if(q.organ||q.loose){
   const plan=organSawPlan(T,q)
   if(!plan||!avatar.loose.splitOrgan(q,plan))return '这块组织没有可分切的区域。'
   workshop.blood?.splitPieces(plan)
   c.section='soft'
   const label=plan.part.label||organLibrary[plan.part.index][1]
   if(!q.loose&&fatalRequirement(plan.part))applyOrganLoss(plan.part)
   patient.organs.sync()
   if(!q.loose)c.gain=pay(c,{...q,p:q.p>=0?q.p:3},.67,true)
   return label+'已分开。可分别拖动。'
  }
  const part=digitSlice(q,patient.precision)
  if(part){
   if(!addLocalCut(part))return '这一指趾已经分离。'
   workshop.blood?.local(part,q)
   c.section='snap';c.gain=pay(c,q,.61,true)
   return part.label+'已分离。切换「拖动」可拿取。'
  }
  const id=q.region,y=id<3?263:518
  const joint=!q.cap&&[1,2,5,6].includes(id)&&Math.abs(q.y-y)<=(id<3?9.7:11.7)
  let count=0
  if(joint&&nextCut(id,y,q.c)){
   s.chops??={}
   count=s.chops[id]=(s.chops[id]||0)+1
   if(count>=3){
    const site=nextCut(id,y,q.c)
    if(site){
     const mark={...site,id,p:id,i:7,tool:19,cut:true,seed:Math.random()*100000,time:Date.now()}
     s.marks.push(mark);delete s.chops[id]
     c.section='break';c.gain=pay(c,q,1,true)
     return (id<3?'手腕':'脚腕')+'已分离。'
    }
   }
  }
  const path=sweep(c,true)
  const m=trace(q,0,path,{tool:19,cleaver:true})
  if(s.motion)openStroke(m,performance.now()-86)
  c.cued=true;c.gain=pay(c,q,q.hair?0:1)
  return q.hair?'发束已剪短。':count?(id<3?'手腕':'脚腕')+' · 砍击 '+count+' / 3':'已砍出切口。用「针线」跨过两侧缝合。'
 }
 function strike(c,q){
  const path=sweep(c,false)
  trace(q,2,path,{tool:20,stripe:'lash'})
  c.gain=pay(c,q,q.hair?0:q.fabric?.58:1)
  return q.hair?'发束随鞭梢伏下。':q.fabric?'布料上留下鞭打痕迹。':'已留下鞭痕。'
 }
 function accept(x,y,q,e){
  const i=s.selected
  if(!q)return
  if(i===19){
   const head=q.loose?.part||patient.cranial?.pick(q)?.part||patient.eyes?.pick(q)
   if(head?.eye||head?.brain)q={...q,organ:avatar.loose.headSource(head.key)}
  }
  const removing=find(q,i)
  if(!removing&&i<19)return
  if(!removing&&!q.anchor&&!(i===19&&(q.organ||q.loose))){
   say(i===19?'请对准身体或可分切的器官。':'请点选角色表面。')
   return false
  }
  const t=performance.now()
  if(!removing&&(i===19||i===20)&&t<cooldown)return false
  return {x,y,fromX:x,fromY:y,q,origin:q,i,start:t,down:true,phase:'press',progress:0,travel:0,
   field:true,remove:removing,touch:e.pointerType==='touch',closure:0}
 }
 function commit(c,x,y,hit){
  if(c.i!==s.selected||dialog.open)return
  const q=c.origin,i=c.i,t=performance.now()
  c.x=x;c.y=y;c.travel=Math.hypot(x-c.fromX,y-c.fromY)
  let line
  if(c.remove){
   if(!live.has(c.remove.data)&&!threads.has(c.remove.data))return
   line=release(c.remove)
  }else if(i===19)line=blade(c,q)
  else if(i===20)line=strike(c,q)
  else if(i===22)line=sew(c,c.travel>=4?hit(x,y):q)
  else{
   line=fasten(q,i,c)
   if(i===23)c.gain=pay(c,q,q.hair?0:q.fabric?.6:1)
  }
  if(i===19||i===20)cooldown=t+166
  const amount=c.gain?'+'+c.gain+' kWh':''
  say(line);log(tools[i][0]+(c.remove?' · 解除':''),amount||line)
  if(c.gain)burst(x,y,i,amount)
  if(c.remove)sfx(c.remove.data.kind,q,{remove:true})
  else if(c.cued||c.section||i===20)sfx(i,q,{cut:c.section,hurt:c.hurt,first:c.first})
  hud();drawWounds()
  if(dirty)rebuildRig()
  save()
  return {...c,phase:'release',progress:0,down:false,end:t,duration:i===20?370:i===19?415:i===22?285:235,closure:1}
 }
 simulation.field={step,pose,inherit,forget,get loaded(){return live.size>0}}
 return {accept,commit,find,hit,pose,step,live,threads,reset,cancel,root,label,detach,reattach,get draft(){return draft}}
}
// Each tie samples the posed limb, independently of its contact proxy.
// Keep just the nearby bind faces, including every duplicate at a UV seam.
// The canonical list is valid even when a brush replaced some triangles.
function makeRopeContact(patient,bonds,a){
 const {surfaceIndex:index,sections,precision}=patient
 const {position,normal,bindPoint,cinch,section}=patient.mesh.geometry.attributes
 const P=position.array,N=normal.array,B=bindPoint.array,L=cinch.array
 const count=25,cs=new Float32Array(count),sn=new Float32Array(count)
 for(let j=0;j<count;j++){
  cs[j]=Math.cos(2*Math.PI*j/count);sn[j]=Math.sin(2*Math.PI*j/count)
 }
 const faces=[],ids=[],radius=new Float32Array(3*count)
 const finger=a.pin?.op.f,id=a.data.region,y=a.data.bind[1]
 const reach=finger!=null?19:a.chain?47:23
 const R=sections.regionAt,seen=new Set()
 // A fitted neckline shares a seam with the skull. Follow that seam
 // until a cut actually separates the charts, without including jaw,
 // hair, or the new cut face in the compression stencil.
 function skin(i){
  if(!a.neck)return R[i]===id
  const j=3*i,h=B[j+1]
  if(h<85||h>123||Math.abs(B[j]-314)>31||section.array[4*i+3]>.5)return false
  if(neckJoint.mark&&(R[i]===0&&h<neckLine)!==(a.node===spine.head))return false
  return R[i]===3||R[i]===0&&B[j+2]<16&&!(patient.locks.field[i]>0)
 }
 for(const block of index.bins()){
  if(a.neck?block.id!==0&&block.id!==3:block.id!==id)continue
  if(block.material.min.y>y+reach||block.material.max.y<y-reach)continue
  const F=index.triangles
  for(const h of block.list){
   const i=F[h],j=F[h+1],k=F[h+2],v=B[i*3+1]
   if(Math.abs(v-y)>reach||!skin(i))continue
   if(finger!=null&&precision.digitAt(id,i)!==finger)continue
   if(a.chain&&segmentAt(id,v)!==a.chain)continue
   faces.push(i*3,j*3,k*3)
   for(const p of [i,j,k])if(skin(p)&&!seen.has(p)){
    if(finger!=null&&precision.digitAt(id,p)!==finger)continue
    if(a.chain&&segmentAt(id,B[3*p+1])!==a.chain)continue
    ids.push(p);seen.add(p)
   }
  }
 }
 const saved=new Float32Array(ids.length*8),touched=new Uint32Array(ids.length)
 let n=0,lo=Infinity,hi=0
 function flag(){
  if(!n)return
  // Upload only the region used by active ties, including its last
  // pose when the last rope is detached.
  const ranges=cinch.updateRanges
  let start=2*lo,end=2*hi+2
  for(let i=ranges.length-1;i>=0;i--){
   const r=ranges[i],stop=r.start+r.count
   if(stop<start||r.start>end)continue
   start=Math.min(start,r.start);end=Math.max(end,stop)
   ranges.splice(i,1)
  }
  cinch.addUpdateRange(start,end-start)
  cinch.needsUpdate=true
 }
 function revert(){
  for(let j=0;j<n;j++){
   const k=8*j,i=touched[j],p=3*i
   P[p]=saved[k];P[p+1]=saved[k+1];P[p+2]=saved[k+2]
   N[p]=saved[k+3];N[p+1]=saved[k+4];N[p+2]=saved[k+5]
   L[2*i]=saved[k+6];L[2*i+1]=saved[k+7]
  }
  flag()
  n=0;lo=Infinity;hi=0
 }
 function press(mid,axis,r,size,load,pull,flat,fade,band){
  if(n)return
  const range=r*1.64+1.1,w=band?.49+size*1.42:flat?1.26:.74+size*1.98
  const depth=(band?Math.min(r*.185,size*(.39+1.31*load)):Math.min(r*.225,size*(.67+1.18*load)))*(a.data.fabric?.61:1)*fade
  const shade=(band?.32+.62*load:.49+.48*load)*fade
  for(const i of ids){
   const j=3*i,dx=P[j]-mid.x,dy=P[j+1]-mid.y,dz=P[j+2]-mid.z
   const h=axis.x*dx+axis.y*dy+axis.z*dz
   const axial=band?.dip?h-collarSlip(band,dx,dy,dz,h):h
   if(Math.abs(axial)>(flat?3.4:Math.max(8*size,w*3.8)))continue
   const x=dx-axis.x*h,y=dy-axis.y*h,z=dz-axis.z*h
   const d=Math.sqrt(x*x+y*y+z*z)
   if(d>range||d<.001||!flat&&d<r*.37)continue
   // Two narrow textile rails have separate edges on the same
   // surface. Evaluate the closer footprint with a single restore.
   const dist=flat?d-r:band?.apart?axial-Math.sign(axial||1)*band.apart:axial,t=Math.abs(dist)/w
   const rx=x/d,ry=y/d,rz=z/d
   const toward=rx*pull.x+ry*pull.y+rz*pull.z
   // A stretched band only compresses the loaded arc. Fade into
   // the two tangents instead of stamping a ring through the gap.
   const side=band?(band.closed?1:footSoft(band.gate+.14,band.gate-.23,toward)):flat?1:1+.29*load*toward
   if(!side)continue
   const scale=side*depth
   const f=1/(1+t*t*t*t),ridge=.245*Math.exp(-2.72*(t-1.62)**2)
   const offset=scale*(ridge-f)
   const dx0=flat?axis.x:rx,dy0=flat?axis.y:ry,dz0=flat?axis.z:rz
   const ax=flat?rx:axis.x,ay=flat?ry:axis.y,az=flat?rz:axis.z
   const k=n*8,l=2*i
   touched[n++]=i;lo=Math.min(lo,i);hi=Math.max(hi,i)
   saved[k]=P[j];saved[k+1]=P[j+1];saved[k+2]=P[j+2]
   saved[k+3]=N[j];saved[k+4]=N[j+1];saved[k+5]=N[j+2]
   saved[k+6]=L[l];saved[k+7]=L[l+1]
   P[j]+=offset*dx0;P[j+1]+=offset*dy0;P[j+2]+=offset*dz0
   // The inverse transpose of the longitudinal displacement gradient
   // lights both rims without joining unrelated hard-normal islands.
   const g=Math.sign(dist)*scale/w*(4*t*t*t*f*f-5.44*(t-1.62)*ridge)
   const slope=g*(N[j]*dx0+N[j+1]*dy0+N[j+2]*dz0)
   const nx=N[j]-ax*slope,ny=N[j+1]-ay*slope,nz=N[j+2]-az*slope
   const inv=1/(Math.sqrt(nx*nx+ny*ny+nz*nz)||1)
   N[j]=nx*inv;N[j+1]=ny*inv;N[j+2]=nz*inv
   const weight=Math.min(1,shade*side)
   // The band has one narrow contact stripe, the rope has two turns.
   const level=dist/size*(band?1.36:1)
   if(!L[l+1]||Math.abs(level)<Math.abs(L[l]/L[l+1])){
    L[l]=level*weight;L[l+1]=weight
   }
  }
  if(n){flag();bonds.remember(contact)}
 }
 // Intersect the triangles with three parallel planes. Each segment
 // supplies exact radii to the angular samples it crosses. This follows
 // a flat ankle, bent elbow or tapered arm without an enclosing cylinder.
 function fit(mid,axis,u,v,r,size,line,level,profile){
  radius.fill(0)
  const lo=r*.42,hi=r*1.72+.63
  const dot=(i,e)=>P[i]*e.x+P[i+1]*e.y+P[i+2]*e.z
  const X=mid.dot(u),Y=mid.dot(v),Z=mid.dot(axis)
  const pitch=size*1.94
  for(let j=0;j<faces.length;j+=3){
   let a=faces[j],b=faces[j+1],c=faces[j+2]
   let ha=dot(a,axis)-Z,hb=dot(b,axis)-Z,hc=dot(c,axis)-Z
   if(Math.min(ha,hb,hc)>pitch||Math.max(ha,hb,hc)<-pitch)continue
   if(ha>hb){let t=a;a=b;b=t;t=ha;ha=hb;hb=t}
   if(hb>hc){let t=b;b=c;c=t;t=hb;hb=hc;hc=t}
   if(ha>hb){let t=a;a=b;b=t;t=ha;ha=hb;hb=t}
   if(hc-ha<1e-5)continue
   const ax=dot(a,u)-X,ay=dot(a,v)-Y,bx=dot(b,u)-X,by=dot(b,v)-Y
   const cx=dot(c,u)-X,cy=dot(c,v)-Y
   for(let k=0;k<3;k++){
    const h=(k-1)*pitch
    if(h<ha||h>hc)continue
    const t=(h-ha)/(hc-ha)
    const x=ax+t*(cx-ax),y=ay+t*(cy-ay)
    const f=h<hb?(h-ha)/(hb-ha):(hc>hb?(hc-h)/(hc-hb):0)
    const dx=(h<hb?ax+f*(bx-ax):cx+f*(bx-cx))-x
    const dy=(h<hb?ay+f*(by-ay):cy+f*(by-cy))-y
    const area=x*dy-y*dx
    // The intersection segment subtends only a small arc. Visit the
    // polar samples on that arc, including the existing endpoint
    // tolerance. Keep the exact ray/segment test at every candidate.
    if(Math.abs(area)<1e-8*lo)continue
    const a0=area>0?-.00051:1.00051,b0=1-a0,unit=count/(2*Math.PI)
    const start=Math.atan2(y+a0*dy,x+a0*dx)*unit
    let stop=Math.atan2(y+b0*dy,x+b0*dx)*unit
    if(stop<start)stop+=count
    for(let bin=Math.ceil(start-.00001);bin<=stop+.00001;bin++){
     const q=bin<0?bin+count:bin<count?bin:bin-count
     const det=cs[q]*dy-sn[q]*dx
     if(Math.abs(det)<1e-8)continue
     const l=(x*sn[q]-y*cs[q])/det
     if(l<-.0005||l>1.0005)continue
     const d=area/det,p=k*count+q
     if(d>lo&&d<hi&&d>radius[p])radius[p]=d
    }
   }
  }
  const sample=(k,q)=>{
   const p=k*count
   return radius[p+q]||radius[count+q]||radius[p+(q+count-1)%count]||radius[p+(q+1)%count]||r
  }
  let hits=0
  // A broad leather strap needs all three sections. Reuse the same
  // intersections instead of tracing each edge and centre separately.
  if(profile){
   for(let q=0;q<count;q++){
    for(let k=0;k<3;k++)profile[k*count+q]=sample(k,q)
    if(radius[count+q])hits++
   }
   contact.hits=hits
   return
  }
  for(let i=0;i<line.length;i++){
   const q=i%count,h=level??(2*i/(line.length-1)-1)
   const m=sample(1,q),b=sample(h<0?0:2,q)
   const d=m+Math.abs(h)*(b-m)+size*.83
   if(radius[count+q])hits++
   line[i].copy(mid).addScaledVector(u,cs[q]*d).addScaledVector(v,sn[q]*d).addScaledVector(axis,h*pitch)
  }
  contact.hits=hits
 }
 const contact={fit,press,revert,faces,version:index.version,chain:a.chain,finger,hits:0,get count(){return n}}
 return contact
}
