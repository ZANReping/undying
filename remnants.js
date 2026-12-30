// Archive each detached interval before regrowth. The immutable snapshot
// is a posed bind mesh. Its own joint rig and contact shapes remain live
// independently of later equipment changes on the restored character.
function makeRemnants(T,model,patient,loose,props){
 const V=T.Vector3,Q=T.Quaternion,M=T.Matrix4
 const fragments=new Map(),items=new Map(),finishes=new Map(),pending=new Set(),tmp=new V(),identity=new M()
 const labels=['颈部','右臂','左臂','躯干','腹部','右腿','左腿','右脚','左脚','右手','左手']
 let counter=0,epoch=0,warning=false
 const enabled=()=>!!s.training?.retain?.active
 function track(task){
  pending.add(task)
  task.then(()=>pending.delete(task),()=>{pending.delete(task);warning=true})
  return task
 }
 function subset(mesh,src,style,part,frame,overlay=null){
  const g=mesh.geometry,{start,count}=g.drawRange
  const ix=src||g.index?.array.subarray(start,start+count)
  if(!ix?.length)return
  const base=g.attributes.position.count
  const map=new Int32Array(base+(overlay?.attributes.position.count||0)),order=[],attrs={}
  const indices=new Uint32Array(ix.length)
  for(let j=0;j<ix.length;j++){
   const k=ix[j]
   if(!map[k])map[k]=order.push(k)
   indices[j]=map[k]-1
  }
  for(const [key,attr] of Object.entries(g.attributes)){
   const n=attr.itemSize,ar=attr.array,to=new ar.constructor(order.length*n)
   const fine=overlay?.attributes[key]?.array
   for(let j=0;j<order.length;j++){
    const k=order[j],extra=k>=base,src=extra?fine:ar,offset=(extra?k-base:k)*n
    for(let a=0;a<n;a++)to[j*n+a]=src[offset+a]
   }
   attrs[key]={array:to,n,unit:attr.normalized}
  }
  // Each inserted vertex has its own bind coordinate, but its region
  // comes from the same chart as the coarse face that it replaces.
  if(overlay)for(let j=0;j<order.length;j++)if(order[j]>=base)order[j]=patient.tissue.sourceCorner(order[j]-base)
  part.meshes.push({attrs,links:bindLinks(part.bones,style,attrs,order),indices:order.length<65536?new Uint16Array(indices):indices,style,frame:frame.toArray()})
 }
 function matrix(mesh){
  mesh.updateWorldMatrix(true,false)
  return new M().copy(model.matrixWorld).invert().multiply(mesh.matrixWorld)
 }
 function pack(label){
  return {label,meshes:[],clouds:new Map(),box:new T.Box3(),shapes:[]}
 }
 function point(pack,index,p){
  pack.box.expandByPoint(p)
  let cloud=pack.clouds.get(index)
  if(!cloud)pack.clouds.set(index,cloud=[])
  cloud.push(p.x,p.y,p.z)
 }
 function addMesh(pack,mesh,style,contact=false){
  const frame=matrix(mesh)
  subset(mesh,null,style,pack,frame)
  if(contact){
   const attr=mesh.geometry.attributes.position
   for(let i=0;i<attr.count;i++)point(pack,0,tmp.fromBufferAttribute(attr,i).applyMatrix4(frame))
  }
 }
 // Fit an oriented, rounded hull to a span of the frozen skin. Use its
 // principal direction so an oblique forearm doesn't fill an entire box.
 function hull(pack,cloud,mid,level=0){
  const length=cloud.length
  if(length<9)return
  const axes=new T.Box3(),m=new V()
  for(let i=0;i<length;i+=3){tmp.fromArray(cloud,i);axes.expandByPoint(tmp);m.add(tmp)}
  m.multiplyScalar(3/length)
  const span=axes.getSize(new V()),n=span.x>span.y&&span.x>span.z?0:span.y>span.z?1:2
  const d=new V().setComponent(n,1),v=new V()
  let xx=0,xy=0,xz=0,yy=0,yz=0,zz=0
  for(let i=0;i<length;i+=3){
   const x=cloud[i]-m.x,y=cloud[i+1]-m.y,z=cloud[i+2]-m.z
   xx+=x*x;xy+=x*y;xz+=x*z;yy+=y*y;yz+=y*z;zz+=z*z
  }
  for(let i=0;i<7;i++){
   const {x,y,z}=d
   d.set(xx*x+xy*y+xz*z,xy*x+yy*y+yz*z,xz*x+yz*y+zz*z).normalize()
  }
  if(!d.lengthSq())return
  const q=new Q().setFromUnitVectors(d,new V(0,1,0))
  axes.makeEmpty()
  for(let i=0;i<length;i+=3)axes.expandByPoint(v.fromArray(cloud,i).sub(mid).applyQuaternion(q))
  const size=axes.getSize(new V()),center=axes.getCenter(new V())
  if(level<2&&size.y>94&&length>135&&size.y>2.3*Math.min(size.x,size.z)){
   const a=[],b=[]
   for(let i=0;i<length;i+=3){
    const side=v.fromArray(cloud,i).sub(mid).dot(d)<center.y?a:b
    side.push(cloud[i],cloud[i+1],cloud[i+2])
   }
   hull(pack,a,mid,level+1);hull(pack,b,mid,level+1);return
  }
  size.multiplyScalar(.95).max(new V(1,1,1))
  q.invert()
  pack.shapes.push({center:center.applyQuaternion(q).toArray(),size:size.toArray(),
   round:Math.min(size.x,size.y,size.z)*.37,rotation:q.toArray()})
 }
 // Each saved component owns a small forest of physical links rooted
 // in the proximal span (or trunk). Joint coordinates are captured in
 // the posed frame, so a bent arm starts exactly where it was left.
 function skeleton(c){
  const bones=[]
  const at=(id,n)=>[n.x,n.y,nodeHeight(id,n)]
  let hips=0
  function limb(chain){
   const id=chain.id
   let parent=chain.free?-1:id<3?0:hips
   for(const e of chain.edges){
    const a=e.a,b=e.b,mid=.5*(a.by+b.by)
    const zone=mid<joints[id][1]?0:mid<joints[id][2]?1:2
    const mass=(id<3?[1.38,.94,.47]:[3.1,1.82,.79])[zone]
    const ratio=clamp((b.by-a.by)/(joints[id][zone+1]-joints[id][zone]),.17,1)
    const v=n=>[n.x-n.px,n.y-n.py,(n.liftV||0)+(n.vz||0)]
    const va=v(a),vb=v(b)
    // Preserve the transverse axis used to pose the skin, including
    // roll. Two joint centres alone leave its bending plane ambiguous.
    const yaw=downAngle(a,b),pitch=Math.atan2(nodeHeight(id,b)-nodeHeight(id,a),dist(a,b))
    const lag=chain.twistLag||0,terminal=footSoft(joints[id][2]-(id<3?56:19),joints[id][2]+7,mid)
    const spin=chain.free?(e.spin??e.volume?.spin??e.roll??chain.roll??0)+lag*(1-terminal):(e.roll??0)+(e.mount||0)
    const cy=Math.cos(yaw),sy=Math.sin(yaw),cr=Math.cos(spin),sr=Math.sin(spin)
    const right=[cy*cr+sy*Math.sin(pitch)*sr,sy*cr-cy*Math.sin(pitch)*sr,Math.cos(pitch)*sr]
    bones.push({id,zone,from:at(id,a),to:at(id,b),right,rest:e.rest,low:a.by,high:b.by,parent,mass:mass*ratio,
     speed:va.map((x,j)=>clamp(.5*(x+vb[j]),-4,4))})
    parent=bones.length-1
   }
  }
  if(c.free)limb(c)
  else{
   // A full trunk can straddle the rail. Its weight must load the
   // unsupported chest even while the hips and legs remain on the bed.
   // Only split at anatomical rows with enough material on both sides.
   const lo=Math.max(c.frame.lo,neckLine),hi=c.frame.hi
   const rows=[lo,...[175,222].filter(y=>y-lo>32&&hi-y>32),hi]
   const at=y=>bodyPoint(new V(),c,314,y,0).toArray()
   for(let j=1;j<rows.length;j++){
    const low=rows[j-1],high=rows[j],mid=(low+high)/2
    const axis=bodyVector(new V(),c,0,1,0,false,mid)
    const mass=Math.max(.52,(high-low)*(mid<175?.049:mid<222?.029:.043))
    const right=bodyVector(new V(),c,1,0,0,false,mid).toArray()
    bones.push({id:3,spine:true,low,high,parent:j-2,mass,from:at(low),to:at(high),axis:axis.toArray(),right,
      speed:[c.vx||0,c.vy||0,c.vz||0]})
   }
   hips=bones.length-1
   for(const id of ids)if(limbBase(id)===c&&!rig[id].main.socket)limb(rig[id].main)
  }
  return bones
 }
 function spanFor(bones,id,y){
  let found=0
  for(let j=0;j<bones.length;j++){
   const b=bones[j]
   if(b.id!==id)continue
   found=j
   if(y<=b.high)break
  }
  return found
 }
 // The original chart is shared across all UV seams. Keep both sides
 // on exactly the same rotation blend, including the skin around a cap.
 function bindLinks(bones,style,attrs,src,regions=null){
  if(!bones||bones.length===1)return
  if(style.type==='shoe'||style.type==='tights')return {follow:spanFor(bones,style.id,600)}
  if(style.type!=='skin'&&style.type!=='sock'&&style.type!=='fringe')return
  const R=patient.sections.regionAt,B=attrs.bindPoint?.array,C=attrs.course?.array
  const n=attrs.position.array.length/3,blend=new Uint8Array(n*2)
  for(let i=0;i<n;i++){
   const id=style.id??regions?.[i]??R[src[i]],y=B?B[3*i+1]:518+C[3*i+1]
   let b=spanFor(bones,id,y)
   const next=bones[b+1]
   if(next?.id===id&&next.parent===b&&y>next.low-(next.zone===2?9:id<3?14:18))b++
   const bone=bones[b],joint=bone.low,d=bone.zone===2?9:id<3?14:18
   const t=bone.parent<0?1:bone.zone===0?footSoft(joint+2,joint+2+d*1.3,y):footSoft(joint-d,joint+d,y)
   blend[2*i]=b;blend[2*i+1]=Math.round(255*t)
  }
  return {blend}
 }
 function bindShapes(p,mid){
  // A tiny proximal span sometimes contains only one face after a
  // shoulder or hip cut. Give that joint a small round contact rather
  // than leaving a zero-volume collision proxy.
  for(const [section,bone] of p.bones.entries()){
   const cloud=p.clouds.get(section)||[]
   const bounds=new T.Box3()
   for(let j=0;j<cloud.length;j+=3)bounds.expandByPoint(tmp.fromArray(cloud,j))
   const center=bounds.isEmpty()?new V().fromArray(bone.from||[0,0,0]).lerp(tmp.fromArray(bone.to||[0,0,0]),.5):
    bounds.getCenter(new V())
   bone.center=center.toArray()
   bone.shapes=[]
   hull(bone,cloud,center)
   if(!bone.shapes.length)bone.shapes.push({center:[0,0,0],rotation:[0,0,0,1],size:[3,3,3],round:1.47})
  }
  const root=p.bones[0]
  mid.fromArray(root.center)
  p.shapes=root.shapes;p.mass=root.mass
 }
 function organs(take,packs){
  loose.hydrate()
  for(const [key,item] of Object.entries(s.loose||{})){
   if(item.gone||!take(item,key))continue
   const a=loose.pieces.get(key)
   if(!a)continue
   const p=pack(a.label),mesh=a.mesh,part=a.part
   const type=part.vault?'vault':part.eye?'eye':part.brain?'brain':'organ'
   const style={type,key,response:part.response,damage:part.damage||0}
   if(part.eye){
    const o=mesh.material.userData.optics
    style.rotation=o.eyeRotation.value.toArray()
    style.dots=o.hitPole.value.map(v=>v.toArray())
    style.effects=o.hitStyle.value.map(v=>v.toArray())
    style.count=o.hitCount.value
   }
   addMesh(p,mesh,style,true)
   for(const child of mesh.children)if(child.isMesh&&child.visible)addMesh(p,child,{type:'plain'})
   packs.push(p)
  }
 }
 function skin(take,packs){
  const mesh=patient.mesh,g=mesh.geometry,A=g.attributes,R=patient.sections.regionAt
  const bind=A.bindPoint.array,rest=A.rest.array,P=A.position.array
  const pieces=new Map()
  const owner=(r,y,i)=>{
   if(r===0)return neckJoint.mark&&y>=neckLine&&(i>=patient.vertexCount||rest[3*i+2]>-26)?trunk.upper:null
   if(r===3)return bodyShift(y)
   if(!rig[r])return null
   const c=patient.fragments.raised.has(i)?rig[r].parts[1]:segmentAt(r,y)
   return c.free?c:limbBase(r)
  }
  function bucket(c){
   if(!c||c.gone)return null
   if(pieces.has(c))return pieces.get(c)
   if(!take(c)){pieces.set(c,null);return null}
   const label=c.free?(c.start>=joints[c.id][2]?labels[c.id<3?c.id+8:c.id+2]:labels[c.id]):
    c===trunk.upper?(trunk.parts.length?'上躯干':'躯体'):c===pelvisShift()?'下躯干':'躯干段'
   const p=pack(label)
   p.bones=skeleton(c)
   p.faces=[];pieces.set(c,p);packs.push(p)
   return p
  }
  for(const id of ids)for(const c of rig[id].parts)if(c.free)bucket(c)
  for(const c of trunk.bands)bucket(c)
  if(![...pieces.values()].some(Boolean))return
  const seen=new Uint8Array(A.position.count)
  // Rendering a wound removes whole faces from g and inserts a refined
  // patch. Derive ownership and solid contact from the intact outer shell,
  // then copy only the actual visible triangles into the posed snapshot.
  const F=patient.surfaceIndex.triangles,limit=F.length
  const tissue=patient.tissue,detail=tissue.patch.visible?tissue.patch.geometry:null
  const chain=new Array(A.position.count)
  function which(i){
   return chain[i]===undefined?chain[i]=bucket(owner(R[i],bind[3*i+1],i)):chain[i]
  }
  for(let j=0;j<limit;j+=3){
   const a=F[j],b=F[j+1],c=F[j+2]
   const p=which(a)===which(b)?which(a):which(c)
   if(!p)continue
   const rec=detail&&tissue.replacement(j)
   if(rec){
    const I=detail.index.array
    for(let h=rec.offset,end=h+rec.faces.length;h<end;h++)p.faces.push(A.position.count+I[h])
    p.refined=true
   }else p.faces.push(a,b,c)
   for(let l=j;l<j+3;l++){
    const i=F[l],r=R[i]
    if(seen[i])continue
    seen[i]=1
    const y=bind[3*i+1]
    point(p,spanFor(p.bones,r,y),tmp.fromArray(P,i*3))
   }
  }
  const fit=dressFit(s.outfit)
  for(const p of pieces.values())if(p){
   subset(mesh,p.faces,{type:'skin',top:fit.up,bottom:fit.down,layers:fit.layers,key:fit.key,pattern:patternTag(fit),tights:patient.tights?.style.value||0,dye:s.palette||0},p,identity,p.refined?detail:null)
   delete p.faces;delete p.refined
  }
  if(patient.footwear)for(const id of [5,6]){
   const entries=rig[id].parts.map(c=>bucket(c.free?c:limbBase(id)))
   const {sock,shoe}=patient.footwear.sides[id-5]
   const bridge=entries.at(-1)&&patient.tights?.toeFaces(id)
   if(bridge)subset(patient.tights.mesh,bridge,{type:'tights',id,tights:patient.tights.style.value},entries.at(-1),matrix(patient.tights.mesh))
   if(shoe&&entries.at(-1))addMesh(entries.at(-1),shoe.mesh,{type:'shoe',id})
   if(sock){
    const style={type:'sock',id,key:sock.key,top:sock.top,knit:{...sock.style}},owners=sock.partitions
    if(!owners){if(entries[0])addMesh(entries[0],sock.mesh,style)}
    else{
     const geo=sock.mesh.geometry,ix=geo.index.array,lists=entries.map(()=>[])
     for(let j=0;j<geo.drawRange.count;j+=3)lists[owners[ix[j]]].push(ix[j],ix[j+1],ix[j+2])
     entries.forEach((p,i)=>{if(p)subset(sock.mesh,lists[i],style,p,matrix(sock.mesh))})
    }
    for(const edge of sock.mesh.children){
     if(!edge.userData.sock)continue
     const rim={type:'fringe',id},owner=edge.userData.partitions
     if(!owner){if(entries[0])addMesh(entries[0],edge,rim);continue}
     const ix=edge.geometry.index.array,lists=entries.map(()=>[])
     for(let j=0;j<ix.length;j+=3)lists[owner[ix[j]]].push(ix[j],ix[j+1],ix[j+2])
     entries.forEach((p,i)=>{if(p)subset(edge,lists[i],rim,p,matrix(edge))})
    }
   }
  }
  // The cross section can contain several clipped organs. They travel
  // with their original carrier, except those already lifted out.
  if(patient.organs.cavities.visible.length&&s.sectionOrgans===false)patient.organs.envelope?.refresh()
  for(const part of patient.organs.cavities.visible){
   const d=part.slice,p=pieces.get(bodyShift((d.lo+d.hi)*.5))
   if(p&&(part.mesh.visible||s.detail&&s.sectionOrgans===false&&patient.organs.cavities.capture(part)))addMesh(p,part.mesh,{type:'organ',response:part.response})
  }
 }
 // Save only the non-empty stamp blocks, shared by all faces on the
 // same piece. Never share the live impact canvas with a frozen copy.
 function stampBlocks(){
  if(typeof impactMap==='undefined')return []
  const data=impactMap.getImageData(0,0,1536,896).data
  const blocks=[]
  for(let y=0;y<896;y+=64)for(let x=0;x<1536;x+=64){
   let used=false
   for(let j=0;j<64&&!used;j++){
    const start=4*((y+j)*1536+x)
    for(let i=start+3;i<start+256;i+=4)if(data[i]){used=true;break}
   }
   if(used)blocks.push({x,y,d:impactMap.getImageData(x,y,64,64).data})
  }
  return blocks
 }
 const empty=new T.DataTexture(new Uint8Array(4),1,1)
 empty.needsUpdate=true
 function frozenMarks(blocks){
  if(!blocks?.length)return empty
  const canvas=document.createElement('canvas')
  canvas.width=1536;canvas.height=896
  const ctx=canvas.getContext('2d')
  for(const b of blocks)ctx.putImageData(new ImageData(b.d,64,64),b.x,b.y)
  const t=new T.CanvasTexture(canvas)
  t.flipY=false;t.colorSpace=T.SRGBColorSpace;t.generateMipmaps=false;t.minFilter=T.LinearFilter
  return t
 }
 // All pieces captured in one restoration share the same immutable
 // atlas. The first archived piece owns its data. Subsequent pieces
 // reference that key and retain the GPU resources until the last use.
 function surfaces(pack,clean){
  let f=finishes.get(pack.batch)
  if(!f){
   const assets=[],stamp=frozenMarks(pack.marks)
   if(stamp!==empty)assets.push(stamp)
   const inks=patient.ink.freeze(pack.colors,assets)
   f={stamp,inks,assets,uses:0}
   finishes.set(pack.batch,f)
  }
  f.uses++
  clean.push({dispose(){
   if(--f.uses)return
   for(const a of f.assets)a.dispose()
   finishes.delete(pack.batch)
  }})
  return f
 }
 function finish(style,pack,clean,detail){
  const {type}=style
  if(type==='skin'){
   const source=patient.mesh.material,m=source.clone()
   const threads=textileUniforms(T)
   threads.update(dressFit(style.key),style.pattern||0)
   m.userData.fabric={up:style.top,down:style.bottom,dye:style.dye}
   const {stamp,inks}=surfaces(pack,clean)
   // The saved fabric is independent of the live wardrobe. Dissolve,
   // if enabled, is supplied by the per-object waste wrapper.
   m.customProgramCacheKey=()=>'patient/retained'
   m.onBeforeCompile=h=>{
    source.onBeforeCompile(h)
    Object.assign(h.uniforms,{...threads.uniforms,tightsStyle:{value:style.tights||0},stamp:{value:stamp},customDress:{value:style.top},lowerDress:{value:style.bottom},
     garmentLayers:{value:new T.Vector4().fromArray(style.layers||[style.top,style.bottom,4,4])},wardPalette:{value:style.dye},cranialPlane:{value:new V()},recoveryTint:{value:new T.Vector2()},...inks})
   }
   m.stencilWrite=false
   return m
  }
  if(type==='tights'&&typeof tightsFootMaterial==='function')return tightsFootMaterial(T,{value:style.tights})
  if(type==='shoe')return shoeMaterial(T)
  if(type==='fringe')return new T.MeshPhongMaterial({side:T.DoubleSide,vertexColors:true,shininess:19,specular:0x353341})
  if(type==='sock')return knitMaterial(T,style.key,style.top,style.knit)
  if(type==='eye'){
   const p=patient.eyes.part(style.key),m=patient.eyes.makeLoose(p).material
   const u=m.userData.optics
   u.eyeRotation.value.fromArray(style.rotation);u.bruise.value=style.damage
   u.hitPole={value:style.dots.map(v=>new T.Vector4().fromArray(v))}
   u.hitStyle={value:style.effects.map(v=>new T.Vector4().fromArray(v))}
   u.hitCount.value=style.count
   return m
  }
  if(type==='vault'){
   const base=patient.cranial.build().mesh.material,m=base.clone()
   m.onBeforeCompile=base.onBeforeCompile;return m
  }
  if(type==='organ'&&style.response){
   const part={response:style.response},m=patient.organs.makeMaterial(part)
   m.emissive.setHex(0x140709)
   detail.push(on=>part.flags.set(style.damage||0,0,on?1:0,0))
   return m
  }
  const m=new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,shininess:59,specular:0x665155})
  if(type==='brain')detail.push(on=>{
   m.vertexColors=!!on;m.color.setHex(on?0xffffff:0x787889);m.needsUpdate=true
  })
  return m
 }
 // Resolve one connected component in the same fixed substeps as all
 // other props. The root owns the drawable meshes. Its descendants own
 // independent mass, contact shapes and momentum, but no duplicate mesh.
 function articulate(root,data,row){
  const bones=data.bones,bodies=[root],links=[],jointStates=row.links??=[]
  const origin=new V().fromArray(bones[0].center)
  const up=new V(0,0,1),delta=new V(),av=new V(),bv=new V(),x=new V(),y=new V()
  const inv=new Q(),dq=new Q(),rot=new Q(),cross=new V(),axis=new V(),turn=new V()
  const frame=new M(),basis=new T.Matrix3(),relative=new Q()
  const finite=(v,n)=>v?.length===n&&v.every(Number.isFinite)
  const nodes=[]
  // Old saves have no roll axis. Recover it from the immutable arm
  // or leg chart, which survives even a fully inverted capture. The
  // two correlations point along width and depth respectively.
  function chartAxis(bone,forward,out){
   const skin=data.meshes[0],B=skin.attrs.bindPoint?.array,P=skin.attrs.position.array
   const weights=skin.links?.blend
   if(!B||!weights)return
   const mean=new V(),depth=new V(),span=bone.high-bone.low
   let count=0,width=0,height=0
   for(let i=0,k=0;i<weights.length;i+=2,k+=3){
    if(weights[i]||weights[i+1]<200||Math.abs((B[k+1]-bone.low)/span-.5)>.32)continue
    const u=B[k]-bindX(bone.id,B[k+1]),v=B[k+2]
    tmp.fromArray(P,k)
    mean.add(tmp);width+=u;height+=v;count++
    out.addScaledVector(tmp,u);depth.addScaledVector(tmp,v)
   }
   if(count<8){out.setScalar(0);return}
   out.addScaledVector(mean,-width/count)
   depth.addScaledVector(mean,-height/count)
   out.add(tmp.crossVectors(forward,depth))
  }
  function transverse(bone,forward){
   const u=new V()
   if(finite(bone.right,3))u.fromArray(bone.right)
   else if(bone.parent>=0){
    const a=nodes[bone.parent]
    u.copy(a.right).applyQuaternion(rot.setFromUnitVectors(a.forward,forward))
   }else if(bone.id===3){
    for(const id of [1,5]){
     const l=bones.find(b=>b.id===id),r=bones.find(b=>b.id===id+1)
     if(l&&r){u.fromArray(r.from).sub(tmp.fromArray(l.from));break}
    }
   }else chartAxis(bone,forward,u)
   u.addScaledVector(forward,-u.dot(forward))
   if(u.lengthSq()<1e-7)u.crossVectors(forward,up)
   if(u.lengthSq()<1e-7)u.set(1,0,0).addScaledVector(forward,-forward.x)
   return u.normalize()
  }
  for(let i=0;i<bones.length;i++){
   const bone=bones[i],bind=new V().fromArray(bone.center)
   const state=i?(jointStates[i-1]??={}):row
   let p=root
   if(i){
    const group=new T.Group()
    const shapes=bone.shapes.map(h=>({...h,q:new Q().fromArray(h.rotation)}))
    if(finite(state.p,3)&&finite(state.q,4)){
     group.position.fromArray(state.p);group.quaternion.fromArray(state.q).normalize()
    }else{
     group.position.copy(bind).sub(origin).applyQuaternion(root.q).add(root.pos)
     group.quaternion.copy(root.q)
    }
    p=props.add(row.id+'.'+i,root.label,group,{kind:'remnantLink',record:false,mass:bone.mass,shapes})
    bodies.push(p);props.readRest(p,state)
   }
   p.mass=bone.mass
   p.slot=i
   if(!p.sleep){
    if(finite(state.v,3))p.velocity.fromArray(state.v).clampLength(0,15)
    else if(finite(bone.speed,3))p.velocity.fromArray(bone.speed).clampLength(0,4)
    if(finite(state.w,3))p.spin.fromArray(state.w).clampLength(0,.224)
   }
   p.savePose=()=>{
    state.p=p.pos.toArray(state.p);state.q=p.q.toArray(state.q)
    props.saveRest(p,state)
    if(p.sleep){delete state.v;delete state.w}
    else{state.v=p.velocity.toArray(state.v);state.w=p.spin.toArray(state.w)}
   }
   // The release impulse replaces the held velocity after the last tick.
   // Persist it before a save, undo or pause can read the previous sample.
   p.released=p.savePose
   p.savePose()
   const forward=bone.axis?new V().fromArray(bone.axis):new V().fromArray(bone.to).sub(x.fromArray(bone.from)).normalize()
   if(forward.lengthSq()<1e-7)forward.set(0,1,0)
   const right=transverse(bone,forward)
   const rest=bone.id===3?0:bone.rest??Math.atan2(bindX(bone.id,bone.low)-bindX(bone.id,bone.high),bone.high-bone.low)
   const node={p,bind,forward,right,rest,predicted:new V(),orientation:new Q(),inv:1/p.mass,
    center:bind.clone().sub(origin),local:new V(),q:new Q(),matrix:new M(),joint:new V(),pivot:new V()}
   nodes.push(node)
   if(bone.parent<0)continue
   const parent=nodes[bone.parent],key=bone.zone,leg=bone.id>=5
   const joint=new V().fromArray(bone.from)
   const neutral=rest-parent.rest
   x.copy(parent.right).applyQuaternion(rot.setFromUnitVectors(parent.forward,forward))
   const roll=Math.atan2(cross.crossVectors(x,right).dot(forward),x.dot(right))
   const link={parent,child:node,a:joint.clone().sub(parent.bind),b:joint.clone().sub(bind),
    key,leg,spine:!!bone.spine,sign:side(bone.id),neutral,roll,
    target:parent.forward.clone().applyAxisAngle(cross.crossVectors(parent.right,parent.forward),neutral),
    maxBend:bone.spine?(bone.low<200?.51:.61):key===0?(leg?1.84:2.85):key===1?(leg?2.20:2.28):leg?.505:1.36,
    maxTwist:bone.spine?.32:key===0?(leg?.65:1.41):key===1?(leg?.24:.73):leg?.45:1.03,
    softBend:bone.spine?.24:key===1&&leg?.71:null}
   node.pivot.copy(joint).sub(origin);node.link=link
   links.push(link)
  }
  const skins=[]
  for(let j=0;j<data.meshes.length;j++){
   const entry=data.meshes[j],o=root.group.children[j],link=entry.links
   if(!link)continue
   const base=new M().fromArray(entry.frame)
   if(link.follow!==undefined){skins.push({o,base,follow:link.follow});continue}
   const g=o.geometry,attr=g.attributes
   const P=attr.position.clone().setUsage(T.DynamicDrawUsage),N=attr.normal.clone().setUsage(T.DynamicDrawUsage)
   g.setAttribute('position',P);g.setAttribute('normal',N)
   const rest=attr.position.clone().applyMatrix4(base)
   const norm=attr.normal.clone().applyNormalMatrix(basis.getNormalMatrix(base))
   o.matrix.identity();o.matrixWorldNeedsUpdate=true
   skins.push({o,P,N,rest:rest.array,norm:norm.array,weights:link.blend})
  }
  // The skin uses 8-bit joint weights. Build just the distinct
  // interpolated frames once per pose, never one slerp per vertex.
  const palette=new Float32Array(256*12*nodes.length),used=[],seen=new Uint8Array(256*nodes.length)
  for(const skin of skins)if(skin.weights){
   const weights=skin.weights,frameIndex=skin.frameIndex=new Uint16Array(weights.length/2)
   for(let j=0;j<weights.length;j+=2){
    const slot=weights[j]*256+weights[j+1]
    frameIndex[j/2]=slot*12
    if(!seen[slot]){seen[slot]=1;used.push(slot)}
   }
  }
  const motion=new V(),swing=new Q(),shift=new V(),orientedAt=new V()
  let still=0,manual=false,budget=0,held=false
  function pick(point){
   let best=Infinity,choice=root
   for(const p of bodies){
    for(const b of p.volumes){
     const m=b.axis,x=point.x-b.cx,y=point.y-b.cy,z=point.z-b.cz
     const dx=Math.abs(m[0]*x+m[1]*y+m[2]*z)-b.hx
     const dy=Math.abs(m[3]*x+m[4]*y+m[5]*z)-b.hy
     const dz=Math.abs(m[6]*x+m[7]*y+m[8]*z)-b.hz
     const distance=Math.hypot(Math.max(0,dx),Math.max(0,dy),Math.max(0,dz))+Math.min(0,Math.max(dx,dy,dz))-b.r
     if(distance<best){best=distance;choice=p}
    }
   }
   manual=false;motion.setScalar(0);still=0
   return choice
  }
  const linked=(a,b)=>bones[a.slot].parent===b.slot||bones[b.slot].parent===a.slot
  function prepare(dt){
   held=false
   for(const node of nodes){
    const p=node.p
    node.predicted.copy(p.pos);node.orientation.copy(p.q)
    held||=!!(p.held||p.chase)
    node.weight=p.held||p.chase?0:node.inv
    node.angle=node.weight/p.inertia
    if(!p.held)continue
    // A suspended leg loads a grip on the foot through the ankle. Let
    // that lever tip under gravity rather than folding the ankle. Keep
    // the player's axial turn and lock a deliberate in-place rotation.
    const foot=node.link?.leg&&node.link.key===2
    if(foot&&!p.flipGrip&&(!manual||orientedAt.distanceToSquared(p.pos)>64**2)){
     delta.copy(node.link.b).sub(p.grasp).applyQuaternion(p.target)
     axis.copy(node.forward).applyQuaternion(p.target)
     cross.crossVectors(up,delta).multiplyScalar(.34*dt/Math.max(15,delta.length()*56))
     cross.addScaledVector(axis,-axis.dot(cross))
    }else{
     if(manual||p.grasp.lengthSq()<4)continue
     // An eccentric grip supports one point, not an orientation.
     delta.copy(p.grasp).applyQuaternion(p.target)
     cross.crossVectors(delta,up).multiplyScalar(.47*dt/Math.max(p.inertia,delta.lengthSq()*.56))
    }
    motion.add(cross).multiplyScalar(Math.pow(.86,dt)).clampLength(0,.071)
    const speed=motion.length()
    if(speed>1e-6)p.target.premultiply(swing.setFromAxisAngle(axis.copy(motion).divideScalar(speed),speed*dt)).normalize()
   }
   // Dissipate relative spin, not the angular motion of the whole
   // assembly. Spring torques run once per substep, outside projection.
   const mobility=(s.mobility??100)*.01
   for(const l of links){
    const a=l.parent,b=l.child,A=a.p,B=b.p,sum=a.angle+b.angle
    l.range=l.spine?clamp(mobility,.8,1.1):!l.leg?clamp(mobility,.75,1.15):
     clamp(mobility,l.key===0?.8:l.key===1?.76:.83,1.13)
    if(sum<1e-9)continue
    delta.subVectors(B.spin,A.spin).multiplyScalar((l.key===2?.145:l.spine?.16:.088)*dt)
    if(l.key===2&&!B.grounded){
     x.copy(l.target).applyQuaternion(A.q);y.copy(b.forward).applyQuaternion(B.q)
     const k=B.held?.017:l.leg?.078:.048
     delta.addScaledVector(cross.crossVectors(x,y),k*dt)
    }else if(l.leg&&l.key===1&&!held){
     x.copy(a.forward).applyQuaternion(A.q);y.copy(b.forward).applyQuaternion(B.q)
     const dot=x.dot(y)
     if(dot<.78)delta.addScaledVector(cross.crossVectors(x,y).normalize(),.0078*dt*footSoft(.78,-.24,dot))
    }
    A.spin.addScaledVector(delta,a.angle/sum);B.spin.addScaledVector(delta,-b.angle/sum)
   }
  }
  function rotate(p,vector,amount){
   const len=vector.length()
   if(len<1e-8||!amount)return
   p.q.premultiply(rot.setFromAxisAngle(axis.copy(vector).divideScalar(len),clamp(len*amount,-.17,.17))).normalize()
  }
  const lateral=new V(),front=new V(),wanted=new V(),transverseChild=new V()
  // Project in the parent material frame. x is its longitudinal axis,
  // y the child's. A world-space yaw clamp changes sides on a turnover.
  function swingTarget(l,u,v,w){
   const {range:r,sign,neutral,key,leg}=l
   if(l.spine||leg&&key!==2){
    const flex=Math.atan2(w,v),spread=Math.asin(clamp(u,-1,1))
    let angle,off
    if(l.spine){
     angle=clamp(flex,-l.maxBend*r,l.maxBend*r)
     const room=.31*r*Math.sqrt(Math.max(0,1-(angle/(l.maxBend*r))**2))
     off=clamp(spread,-room,room)
    }else if(key===0){
     angle=clamp(flex,-.56*r,1.84*r)
     off=sign*clamp(spread*sign,-.412*r,.87*r)
    }else{
     angle=clamp(flex,-2.20*r,.092*r)
     const center=-Math.sin(neutral),room=(.118+.062*clamp(-flex,0,1))*r
     off=Math.asin(clamp(u,center-room,center+room))
    }
    if(angle===flex&&spread===off)return false
    const f=Math.cos(off)
    wanted.copy(x).multiplyScalar(f*Math.cos(angle)).addScaledVector(front,f*Math.sin(angle)).addScaledVector(lateral,Math.sin(off))
   }else{
    const yaw=Math.atan2(-u,v),pitch=Math.asin(clamp(w,-1,1))
    let turn=yaw,lift=pitch
    if(leg){
     // Same asymmetric ellipse as limitAnkle, around bind yaw.
     const d=wrap(yaw-neutral),m=(d/(.385*r))**2+(pitch/((pitch<0?.505:.343)*r))**2
     if(m<=1)return false
     const k=1/Math.sqrt(m)
     turn=neutral+d*k;lift=pitch*k
    }else{
     const delta=wrap(yaw-neutral)*-sign,f=Math.max(0,w)
     const lo=key===0?-.4-.76*f:key===1?-2.32*r:-1.07*r
     const hi=key===0?2.23+.23*f:key===1?1.75*r:1.14*r
     const limit=clamp(delta,lo,hi)
     if(limit!==delta)turn=neutral-sign*limit
     if(key===1)lift=Math.max(-.42*r,pitch)
     if(turn===yaw&&lift===pitch&&v>=Math.cos(l.maxBend*r))return false
    }
    const f=Math.cos(lift)
    wanted.copy(x).multiplyScalar(f*Math.cos(turn)).addScaledVector(front,Math.sin(lift)).addScaledVector(lateral,-f*Math.sin(turn))
    if(!leg&&wanted.dot(x)<Math.cos(l.maxBend*r)){
     const c=Math.cos(l.maxBend*r)
     wanted.addScaledVector(x,-wanted.dot(x)).normalize().multiplyScalar(Math.sqrt(1-c*c)).addScaledVector(x,c)
    }
   }
   return true
  }
  function constrain(link,angles){
   const {parent:a,child:b}=link,A=a.p,B=b.p
   if(angles){
    const ia=a.angle,ib=b.angle,denom=ia+ib
    if(denom>1e-9){
     x.copy(a.forward).applyQuaternion(A.q);y.copy(b.forward).applyQuaternion(B.q)
     lateral.copy(a.right).applyQuaternion(A.q);front.crossVectors(lateral,x)
     const dot=clamp(x.dot(y),-1,1)
     const hard=swingTarget(link,y.dot(lateral),dot,y.dot(front))
     const soft=link.softBend&&dot<Math.cos(link.softBend)
     if(hard||soft){
      const goal=hard?wanted:x
      cross.crossVectors(goal,y)
      const len=cross.length(),angle=Math.atan2(len,goal.dot(y))
      if(len>1e-8)cross.divideScalar(len)
      else cross.copy(lateral)
      const err=(hard?.78*angle:(angle-link.softBend)*(held?.00013:link.leg?.0025:.00082))/denom
      rotate(A,cross,ia*err);rotate(B,cross,-ib*err)
      x.copy(a.forward).applyQuaternion(A.q);y.copy(b.forward).applyQuaternion(B.q)
      lateral.copy(a.right).applyQuaternion(A.q)
     }
     // Remove the entire swing before measuring twist relative to the
     // archived frame. This remains stable through the vertical pole.
     lateral.applyQuaternion(rot.setFromUnitVectors(x,y))
     transverseChild.copy(b.right).applyQuaternion(B.q)
     const twist=wrap(Math.atan2(cross.crossVectors(lateral,transverseChild).dot(y),lateral.dot(transverseChild))-link.roll)
     if(Math.abs(twist)>link.maxTwist){
      const excess=(twist-clamp(twist,-link.maxTwist,link.maxTwist))*.68/denom
      rotate(A,y,ia*excess);rotate(B,y,-ib*excess)
     }
    }
   }
   av.copy(link.a).applyQuaternion(A.q);bv.copy(link.b).applyQuaternion(B.q)
   delta.copy(B.pos).add(bv).sub(A.pos).sub(av)
   const error=delta.length()
   if(error<.0005)return
   delta.divideScalar(error)
   x.crossVectors(av,delta);y.crossVectors(bv,delta)
   const weight=a.weight+b.weight+a.angle*x.lengthSq()+b.angle*y.lengthSq()
   if(weight<=1e-10)return
   const impulse=Math.min(error,8.4)/weight
   A.pos.addScaledVector(delta,impulse*a.weight);B.pos.addScaledVector(delta,-impulse*b.weight)
   rotate(A,x,impulse*a.angle);rotate(B,y,-impulse*b.angle)
  }
  function project(rounds){
   for(let j=0;j<rounds;j++)for(let i=0;i<links.length;i++){
    const l=links[j%2?links.length-1-i:i]
    constrain(l,j<2)
   }
  }
  const energy=()=>{
   let sum=0
   for(const p of bodies)sum+=p.mass*(p.velocity.lengthSq()+p.inertia*p.spin.lengthSq())
   return sum
  }
  function solve(dt){
   budget=held?Infinity:energy()
   project(5)
   for(const p of bodies)props.sync(p)
  }
  function finish(dt){
   // Recover motion from the *whole* contact step. Rotational limit
   // projection by itself must not add energy on each iteration.
   if(!held)budget=Math.max(budget,energy())
   project(5)
   // A penetrating rounded-box corner supports only its own link.
   // Translating every link together would balance an entire upright
   // chain on a fingertip. Solve its lever and share the reaction.
   for(let pass=0;pass<4;pass++){
    let contact=false
    for(const n of nodes){
     const p=n.p
     props.sync(p)
     if(p.z0>wardFloorZ+.002)continue
     p.grounded=true
     if(p.z0>=wardFloorZ-.0001)continue
     contact=true
     let h=p.volumes[0]
     for(const candidate of p.volumes)if(candidate.z0<h.z0)h=candidate
     const m=h.axis
     const sx=Math.sign(m[2])*h.hx,sy=Math.sign(m[5])*h.hy,sz=Math.sign(m[8])*h.hz
     const x=h.cx-p.pos.x-m[0]*sx-m[3]*sy-m[6]*sz
     const y=h.cy-p.pos.y-m[1]*sx-m[4]*sy-m[7]*sz
     const inertia=n.weight?p.inertia:Infinity
     const amount=(wardFloorZ-p.z0)/(1+(x*x+y*y)/inertia)
     rotate(p,cross.set(y,-x,0),amount/inertia)
     p.pos.z+=amount
    }
    if(!contact)break
    if(pass<3)project(3)
    else for(const p of bodies)props.sync(p)
   }
   for(const n of nodes){
    if(!n.weight)continue
    const p=n.p
    const drag=p.grounded?.41:.029
    delta.subVectors(p.pos,n.predicted).multiplyScalar(1/dt)
    p.velocity.lerp(delta,.78).multiplyScalar(1-drag*dt).clampLength(0,17)
    dq.copy(p.q).multiply(n.orientation.invert())
    turn.set(dq.x,dq.y,dq.z).multiplyScalar((dq.w<0?-2:2)/dt)
    p.spin.lerp(turn,.59).multiplyScalar(1-(drag+.056)*dt).clampLength(0,.147)
   }
   const used=energy()
   if(used>budget){
    const scale=Math.sqrt(budget/used)
    for(const p of bodies){p.velocity.multiplyScalar(scale);p.spin.multiplyScalar(scale)}
   }
  }
  function settled(){
   let contact=false
   for(const p of bodies){
    contact||=p.grounded
    if(p.held||p.chase||p.velocity.lengthSq()>.17||p.spin.lengthSq()>.00026){
     still=0;return false
    }
   }
   if(!contact){still=0;return false}
   // Static friction can slow an unsupported joint well below the
   // velocity threshold before it has reached the floor. Measure the
   // accumulated displacement and tilt over the same sleep window.
   for(const n of nodes){
    const p=n.p
    if(!still){(n.restPos??=new V()).copy(p.pos);(n.restQ??=new Q()).copy(p.q)}
    else if(!p.grounded){
     const spin=1-Math.abs(p.q.dot(n.restQ))
     if(n.restPos.distanceToSquared(p.pos)+8*p.inertia*spin>.54**2){still=0;return false}
    }
   }
   return ++still>=25
  }
  function pose(){
   inv.copy(root.q).invert()
   for(const n of nodes){
    n.q.copy(inv).multiply(n.p.q)
    n.local.subVectors(n.p.pos,root.pos).applyQuaternion(inv)
    n.matrix.makeRotationFromQuaternion(n.q)
    n.matrix.setPosition(shift.copy(n.center).applyQuaternion(n.q).negate().add(n.local))
   }
   for(const link of links){
    const {parent:a,child:b}=link
    b.joint.copy(b.pivot).applyMatrix4(b.matrix).lerp(x.copy(b.pivot).applyMatrix4(a.matrix),.5)
   }
   for(const slot of used){
    const n=nodes[slot>>8],w=slot&255
    let m=n.matrix
    if(n.link&&w!==255){
     if(w===0)m=n.link.parent.matrix
     else{
      relative.copy(n.link.parent.q).slerp(n.q,w/255)
      m=frame.makeRotationFromQuaternion(relative)
      m.setPosition(shift.copy(n.pivot).applyQuaternion(relative).negate().add(n.joint))
     }
    }
    const M=m.elements,j=slot*12
    for(let k=0;k<3;k++){
     palette[j+k]=M[k];palette[j+k+3]=M[k+4]
     palette[j+k+6]=M[k+8];palette[j+k+9]=M[k+12]
    }
   }
   for(const skin of skins){
    const {o,follow,P,N,rest,norm,frameIndex}=skin
    if(follow!==undefined){
     o.matrix.multiplyMatrices(nodes[follow].matrix,skin.base);o.matrixWorldNeedsUpdate=true
     continue
    }
    // Interpolate rotations around a common pivot instead of averaging
    // positions. This keeps a folded elbow from losing its diameter.
    const dst=P.array,normal=N.array,g=o.geometry,m=palette
    let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity,z0=Infinity,z1=-Infinity
    for(let i=0,k=0;i<frameIndex.length;i++,k+=3){
     const j=frameIndex[i],a=rest[k],b=rest[k+1],c=rest[k+2]
     const x=dst[k]=a*m[j]+b*m[j+3]+c*m[j+6]+m[j+9]
     const y=dst[k+1]=a*m[j+1]+b*m[j+4]+c*m[j+7]+m[j+10]
     const z=dst[k+2]=a*m[j+2]+b*m[j+5]+c*m[j+8]+m[j+11]
     x0=Math.min(x,x0);x1=Math.max(x,x1)
     y0=Math.min(y,y0);y1=Math.max(y,y1)
     z0=Math.min(z,z0);z1=Math.max(z,z1)
     const u=norm[k],v=norm[k+1],w=norm[k+2]
     normal[k]=u*m[j]+v*m[j+3]+w*m[j+6]
     normal[k+1]=u*m[j+1]+v*m[j+4]+w*m[j+7]
     normal[k+2]=u*m[j+2]+v*m[j+5]+w*m[j+8]
    }
    P.needsUpdate=N.needsUpdate=true
    g.boundingBox.min.set(x0,y0,z0);g.boundingBox.max.set(x1,y1,z1)
    g.boundingBox.getBoundingSphere(g.boundingSphere)
   }
   root.group.updateWorldMatrix(true,true)
  }
  const controller={bodies,links,linked,pick,prepare,solve,finish,pose,settled,orient(){
   manual=true;motion.setScalar(0)
   if(props.held)orientedAt.copy(props.held.pos)
  },
   dispose(){for(let i=1;i<bodies.length;i++)props.remove(bodies[i])}}
  for(const b of bodies)b.articulation=controller
  if(bodies.some(b=>!b.sleep))props.wake(root)
  pose()
 }
 // R28 stored the same immutable charts but no skeletal metadata.
 // Recover joint centres from their posed cross sections, never from
 // today's character pose. This runs only for an older archive and
 // does not rewrite its original IndexedDB snapshot.
 function restoreLegacy(data,row){
  const skin=data.meshes[0],A=skin?.attrs
  if(data.bones||!row.id.startsWith('remnant-')||skin?.style.type!=='skin'||
   !A?.bindPoint||!A.hitPage||!A.section)return
  const P=A.position.array,B=A.bindPoint.array,H=A.hitPage.array,S=A.section.array
  const R=new Uint8Array(P.length/3),segments=new Map()
  const id=root(labels.indexOf(row.label)),limb=ids.includes(id)
  for(let i=0;i<R.length;i++){
   const y=B[3*i+1],col=Math.round(H[2*i])
   const label=S[4*i+3]>.5?(col<80?Math.floor(col/20)+1:col>=88&&col<92?3+Math.floor((col-88)/2):0):col
   const r=R[i]=limb?id:y<278&&label>=3?3:[3,1,2,5,6][label]??3
   const zone=r===3?0:y<joints[r][1]?0:y<joints[r][2]?1:2
   const slot=r*4+zone
   let s=segments.get(slot)
   if(!s){s={id:r,zone,low:Infinity,high:-Infinity,list:[]};segments.set(slot,s)}
   s.low=Math.min(s.low,y);s.high=Math.max(s.high,y);s.list.push(i)
  }
  const order=[...segments.values()].sort((a,b)=>a.id===b.id?a.zone-b.zone:a.id===3?-1:b.id===3?1:a.id-b.id)
  const bones=[],clouds=new Map()
  for(const stage of order){
   const {id,zone,low,high,list}=stage
   if(list.length<4||high-low<.5)continue
   const cloud=[],first=new T.Box3(),last=new T.Box3()
   for(const i of list){
    const y=B[3*i+1]
    tmp.fromArray(P,3*i);cloud.push(tmp.x,tmp.y,tmp.z)
    if(y<low+2.15)first.expandByPoint(tmp)
    if(y>high-2.15)last.expandByPoint(tmp)
   }
   const a=first.getCenter(new V()),b=last.getCenter(new V())
   const parent=bones.at(-1)?.id===id?bones.length-1:bones[0]?.id===3?0:-1
   if(parent<0&&bones.length)continue
   if(parent>=0&&bones[parent].id===id)a.lerp(tmp.fromArray(bones[parent].to),.5)
   const mass=id===3?7.6:(id<3?[1.38,.94,.47]:[3.1,1.82,.79])[zone]
   clouds.set(bones.length,cloud)
   bones.push({id,zone,low,high,parent,from:a.toArray(),to:b.toArray(),mass})
  }
  if(!bones.length)return
  data.bones=bones;data.clouds=clouds
  const mid=new V(),old=new V().fromArray(skin.frame,12).negate()
  bindShapes(data,mid)
  delete data.clouds
  const shift=old.sub(mid)
  for(const entry of data.meshes){
   const {style,attrs,frame}=entry
   frame[12]+=shift.x;frame[13]+=shift.y;frame[14]+=shift.z
   if(style.type==='shoe'||style.type==='sock'){
    const p=attrs.position.array
    let best=Infinity
    for(const bone of bones)if(bone.id>=5){
     const point=new V().fromArray(p).applyMatrix4(new M().fromArray(frame)).add(mid)
     const d=point.distanceTo(tmp.fromArray(bone.center))
     if(d<best){best=d;style.id=bone.id}
    }
    if(!style.id)continue
   }
   entry.links=bindLinks(bones,style,attrs,null,R)
  }
  if(!row.links){
   shift.applyQuaternion(new Q().fromArray(row.q).normalize())
   new V().fromArray(row.p).sub(shift).toArray(row.p)
   row.sleep=false;delete row.bearing
  }
 }
 // Narrow capsules are cheap for the other bodies to query. When the
 // fragment itself falls use the actual contour, including the flat end
 // and the wider sides of a short toe, to locate its supports and torque.
 function digitContacts(p,mesh){
  const P=mesh.geometry.attributes.position.array,seen=new Set(),axis=new V()
  for(const s of p.samples)s.r*=.65
  for(let j=0;j<52;j++){
   const z=1-2*j/51,u=Math.sqrt(1-z*z),a=j*2.399963
   axis.set(u*Math.cos(a),u*Math.sin(a),z)
   let best=-Infinity,index=0
   for(let k=0;k<P.length;k+=3){
    const d=axis.x*P[k]+axis.y*P[k+1]+z*P[k+2]
    if(d>best){best=d;index=k}
   }
   if(seen.has(index))continue
   seen.add(index)
   const local=new V().fromArray(P,index).applyMatrix4(mesh.matrix).addScaledVector(axis,-.34)
   p.samples.push({local,r:.34,at:new V()})
   p.radius=Math.max(p.radius,local.length()+.34)
  }
  p.sampleBounds=()=>{
   for(const {at,r} of p.samples){
    p.x0=Math.min(p.x0,at.x-r);p.x1=Math.max(p.x1,at.x+r)
    p.y0=Math.min(p.y0,at.y-r);p.y1=Math.max(p.y1,at.y+r)
    p.z0=Math.min(p.z0,at.z-r);p.z1=Math.max(p.z1,at.z+r)
   }
  }
  props.sync(p)
 }
 function restore(data,row,local=false){
  if(!local){refresh();restoreLegacy(data,row)}
  data.batch??=row.id
  const group=new T.Group(),clean=[],detail=[]
  const tissue=data.meshes.some(entry=>entry.style.type==='skin')
  for(const entry of data.meshes){
   const geo=new T.BufferGeometry(),mat=finish(entry.style,data,clean,detail)
   for(const [name,{array,n,unit}] of Object.entries(entry.attrs))geo.setAttribute(name,new T.BufferAttribute(array,n,unit))
   if(entry.style.type==='skin'&&!geo.attributes.cinch)geo.setAttribute('cinch',new T.BufferAttribute(new Float32Array(geo.attributes.position.count*2),2))
   geo.setIndex(new T.BufferAttribute(entry.indices,1))
   geo.computeBoundingBox();geo.computeBoundingSphere()
   const o=new T.Mesh(geo,mat)
   if(tissue&&entry.style.type==='organ')detail.push(on=>{o.visible=!!on&&s.sectionOrgans!==false})
   o.matrix.fromArray(entry.frame);o.matrixAutoUpdate=false
   o.name=row.label;o.receiveShadow=o.castShadow=true
   group.add(o);clean.push(geo,mat)
  }
  for(const fn of detail)fn(s.detail)
  group.position.fromArray(row.p);group.quaternion.fromArray(row.q).normalize()
  const shapes=data.shapes.map(b=>({...b,q:new Q().fromArray(b.rotation)}))
  const p=props.add(row.id,(local?'':'保留 · ')+row.label,group,{kind:local?'fragment':'remnant',record:false,shapes,mass:data.digit?.mass||clamp(data.mass,.6,12)})
  // Only independent organ records qualify. Tissue stored inside a
  // retained torso remains part of its original articulated assembly.
  p.organRecord=['eye','brain','organ'].includes(data.meshes[0]?.style.type)&&!tissue
  if(data.digit){
   p.digit=data.digit
   digitContacts(p,group.children[0])
   p.inertia=.3*p.radius*p.radius+.23
   if(!row.sleep&&row.velocity&&row.spin){
    p.velocity.fromArray(row.velocity).clampLength(0,11.2)
    p.spin.fromArray(row.spin).clampLength(0,.23)
   }
  }
  p.detail=detail;p.savePose=()=>{
   p.pos.toArray(row.p);p.q.toArray(row.q);props.saveRest(p,row)
   if(!p.digit)return
   if(p.sleep){delete row.velocity;delete row.spin}
   else{row.velocity=p.velocity.toArray(row.velocity);row.spin=p.spin.toArray(row.spin)}
  }
  if(p.digit)p.released=p.savePose
  p.dispose=()=>{
   if(p.digit){
    simulation.bonds?.forget?.(p.key)
    simulation.field?.forget?.(p.key)
   }
   p.articulation?.dispose();for(const x of clean)x.dispose();items.delete(row.id);fragments.delete(row.id)
  }
  if(data.meshes[0]?.style.type==='skin'){
   row.batch=data.batch
   if(!row.shared&&data.marks)p.pigment={marks:data.marks,colors:data.colors}
  }
  if(local)fragments.set(row.id,{p,data,row});else items.set(row.id,p)
  props.readRest(p,row)
  if(data.bones?.length)articulate(p,data,row)
  group.updateWorldMatrix(true,true)
  return p
 }
 function keep(p,marks,batch,local=null,group=null){
  if(!p.meshes.length||p.box.isEmpty())return
  const mid=p.box.getCenter(new V()),original=mid.clone()
  if(local?.digit)p.digit=patient.fragments.fitDigit(group,mid,p.shapes)
  if(p.bones)bindShapes(p,mid)
  else if(!p.digit)for(const cloud of p.clouds.values())hull(p,cloud,mid)
  if(!p.shapes.length)return
  const size=p.box.getSize(new V())
  p.mass??=Math.cbrt(size.x*size.y*size.z)*.092
  for(const entry of p.meshes){
   const a=entry.frame
   a[12]-=mid.x;a[13]-=mid.y;a[14]-=mid.z
  }
  if(p.meshes[0].style.type==='skin'){
   p.batch=batch
   if(!finishes.has(batch)){
    p.marks=marks
    p.colors=patient.ink.snapshot()
   }
   // If the new body would materialise inside this copy, lay the
   // old segment to the nearer side with a narrow clearance first.
   if(!local&&p.box.max.z>-45&&p.box.min.z<46&&p.box.max.y>100&&p.box.min.y<610){
    const w=p.box.min.y<316?85:50
    if(Math.abs(original.x-314)<w+size.x*.5)mid.x+=314+(original.x<314?-1:1)*(w+size.x*.5+8)-original.x
   }
  }
  delete p.box;delete p.clouds
  if(local){
   if(!local.pose&&p.digit){
    // The tip starts with its parent's velocity, not at rest or with
    // an arbitrary kick. Limit inherited speed during fast pointer input.
    const node=segmentAt(local.id,local.y)?.nodes.at(-1)
    if(node){
     const v=new V(node.x-node.px,node.y-node.py,(node.liftV||0)+(node.vz||0))
     local.pose={id:local.uid,label:p.label,p:mid.toArray(),q:[0,0,0,1],sleep:false,velocity:v.clampLength(0,5.4).toArray(),spin:[0,0,0]}
    }
   }
   const row=local.pose??={id:local.uid,label:p.label,p:mid.toArray(),q:[0,0,0,1],sleep:false}
   return restore(p,row,true)
  }
  const id='remnant-'+Date.now().toString(36)+'-'+(++counter).toString(36)
  const row={id,label:p.label,p:mid.toArray(),q:[0,0,0,1],sleep:false}
  const part=restore(p,row)
  if(p.bones&&mid.x!==original.x)props.clearBed(part)
  ;(s.remnants??=[]).push(row)
  if(wardArchive.ok())track(wardArchive.put(id,p))
  else if(typeof trial!=='undefined'&&!trial)warning=true
 }
 let observed=-1
 // Keep the original material and pose of a small piece independent
 // of its owner. Its compact descriptor is enough to rebuild on load.
 function separate(){
  const parts=patient.fragments
  if(observed===parts.generation||!parts.ready)return
  observed=parts.generation
  let freed=false
  for(const g of parts.groups){
   const f=g.f
   if(g.shoulder||f.gone||fragments.has(f.uid)||!localCuts().includes(f))continue
   const p=pack(f.label),mesh=patient.mesh,A=mesh.geometry.attributes
   const fit=dressFit(f.outfit||s.outfit)
   subset(mesh,g.inside,{type:'skin',top:fit.up,bottom:fit.down,layers:fit.layers,key:fit.key,pattern:patternTag(fit),tights:patient.tights?.style.value||0,dye:f.dye||0},p,identity)
   const seen=new Set(g.inside)
   for(const i of seen)point(p,0,tmp.fromArray(A.position.array,i*3))
   const attrs=p.meshes[0].attrs
   for(let i=0;i<attrs.section.array.length/4;i++)if(attrs.section.array[4*i+3]>6.99){
    for(let j=0;j<3;j++)attrs.normal.array[3*i+j]*=-1
   }
   const live=keep(p,[],f.uid,f,g)
   if(!live)continue
   live.fragment=f
   if(live.digit){
    live.digitPoint=parts.digitPoints(g,seen,attrs,live.digit.origin)
    freed=true
   }
  }
  if(freed){
   simulation.bonds?.inherit?.()
   simulation.field?.inherit?.()
  }
 }
 function rejoin(region=null){
  if(!localCuts().length)return 0
  const remain=[]
  let preserved=0
  for(const f of localCuts()){
   if(region!==null&&root(region)!==f.id&&!(f.lateral&&region===4)){remain.push(f);continue}
   const frozen=fragments.get(f.uid)
   if(f.gone||!frozen)continue
   const {p,data,row}=frozen
   if(!enabled()){props.remove(p);continue}
   // Conserve the rigid body, current velocities and lift. Only its
   // ownership changes when the living chart returns.
   fragments.delete(f.uid);items.set(row.id,p)
   p.kind='remnant';p.label=p.group.name='保留 · '+f.label;delete p.fragment;delete p.digitPoint
   ;(s.remnants??=[]).push(row)
   if(wardArchive.ok())track(wardArchive.put(row.id,data))
   else if(typeof trial!=='undefined'&&!trial)warning=true
   preserved++
  }
  s.fragments=remain;updateDigitLimits()
  return preserved
 }
 // Locate the part being replaced in the *original* material atlas.
 // Use the same side tests and longitudinal split as the renderer.
 // A hand and a leg each own a separate column, with two projections.
 function regrownAreas(region){
  if(!s.inks?.length)return []
  const out=[],limb=root(region),full=region===null
  const upper=!!neckJoint.mark&&(full||region===0)
  const lower=!!trunk.cuts.length&&(full||region===3||region===4)
  const rect=(x,y,w,h)=>out.push(Math.round(4*x),Math.round(4*y),Math.round(4*(x+w)),Math.round(4*(y+h)))
  const band=(col,a,b)=>{
   if(!(b>a))return
   for(const back of [0,760])rect(152*col+back,a,152,b-a)
  }
  const cap=k=>rect(64*(k%24),640+64*Math.floor(k/24),64,64)
  if(upper){cap(80);cap(81)}
  if(lower)for(let j=0;j<trunk.cuts.length;j++){cap(82+2*j);cap(83+2*j)}
  const lo=upper?neckLine:lower?trunk.cuts[0].y:640,hi=lower?640:trunk.cuts[0]?.y??640
  if(lo<hi){
   band(0,lo,hi)
   // The skirts and the hip transition project across both leg charts.
   for(const col of [3,4])band(col,Math.max(221,lo),Math.min(278,hi))
  }
  for(const id of ids){
   const {mark,cuts}=rig[id],free=!!mark&&(full||limb===id)
   const attached=id<3?upper:lower||upper&&!trunk.cuts.length
   if(attached||free)band(patchColumn(id),attached?(id<3?0:221):mark.y,free?640:mark?.y??640)
   if(free)for(let j=0;j<cuts.length;j++){
    cap(sectionTile(id,j,false));cap(sectionTile(id,j,true))
   }
  }
  // A digit, lateral slice or an oblique shoulder is not a chart-wide
  // interval. Scan-convert only its owned triangles into short horizontal
  // spans. Material on the neighbour and the opposite face stays intact.
  const A=patient.mesh.geometry.attributes,B=A.bindPoint.array,H=A.hitPage.array,S=A.section.array
  const rows=new Map(),centers=[314,250,378,288,340]
  for(const group of patient.fragments.groups){
   const {f,inside}=group
   if(!full&&f.id!==limb&&!(f.lateral&&region===4))continue
   cap(94)
   for(let j=0;j<inside.length;j+=3){
    const a=inside[j],b=inside[j+1],c=inside[j+2]
    if(S[4*a+3]>.5||S[4*b+3]>.5||S[4*c+3]>.5)continue
    const col=Math.round((H[2*a]+H[2*b]+H[2*c])/3)
    if(col<0||col>4)continue
    const u=76+152*col-centers[col]
    const x0=(u+B[a*3])*4,x1=(u+B[b*3])*4,x2=(u+B[c*3])*4
    const y0=B[a*3+1]*4,y1=B[b*3+1]*4,y2=B[c*3+1]*4
    const front=Math.max(H[2*a+1],H[2*b+1],H[2*c+1])>=0
    const back=Math.min(H[2*a+1],H[2*b+1],H[2*c+1])<=0
    const low=Math.floor(Math.min(y0,y1,y2)),high=Math.ceil(Math.max(y0,y1,y2))
    for(let y=low;y<high;y++){
     let min=Infinity,max=-Infinity
     const edge=(a,b,c,d)=>{
      if(y>Math.max(b,d)||y+1<Math.min(b,d))return
      if(b===d){min=Math.min(min,a,c);max=Math.max(max,a,c);return}
      const l=lerp(a,c,clamp((y-b)/(d-b),0,1)),h=lerp(a,c,clamp((y+1-b)/(d-b),0,1))
      min=Math.min(min,l,h);max=Math.max(max,l,h)
     }
     edge(x0,y0,x1,y1);edge(x1,y1,x2,y2);edge(x2,y2,x0,y0)
     if(min>max)continue
     let spans=rows.get(y)
     if(!spans){spans=[];rows.set(y,spans)}
     if(front)spans.push([Math.floor(min),Math.ceil(max)])
     if(back)spans.push([3040+Math.floor(min),3040+Math.ceil(max)])
    }
   }
  }
  for(const [y,spans] of rows){
   spans.sort((a,b)=>a[0]-b[0])
   let lo=-1,hi=-1
   for(const [u,v] of spans){
    if(u>hi+1){
     if(lo>=0)out.push(lo,y,hi,y+1)
     lo=u;hi=v
    }else hi=Math.max(hi,v)
   }
   if(lo>=0)out.push(lo,y,hi,y+1)
  }
  return out
 }
 function capture(region=null,key=null){
  const pending=localCuts().some(f=>!f.gone&&!fragments.has(f.uid))
  const pendingShoulder=s.inks?.length&&[1,2].some(id=>rig[id]?.mark?.rootJoint&&!patient.fragments.groups.some(g=>g.shoulder&&g.f.id===id))
  if(key===null&&(pending||pendingShoulder)){
   patient.update(performance.now(),s.outfit==='sailor')
   separate()
  }
  if(s.inks?.length)patient.ink.hydrate()
  const remove=key===null?regrownAreas(region):[]
  const preserved=key===null?rejoin(region):0
  if(!enabled()){patient.ink.clearRegions(remove);return 0}
  const packs=[],full=region===null,torso=region===3||region===4
  const limb=root(region)
  if(key===null&&(neckJoint.mark||trunk.cuts.length||ids.some(i=>rig[i].mark))){
   // Re-evaluate the detailed mesh if a keyboard action follows a cut
   // before the next animation frame or after a distant view.
   if(patient.lastRevision!==markRevision||patient.sections.stats.loops===0)patient.update(performance.now(),s.outfit==='sailor')
   skin(c=>c.free?full||c.id===limb:c===trunk.upper?!!neckJoint.mark&&(full||region===0):full||torso,packs)
  }
  organs((item,k)=>key!==null?key===k:full||item.region===region||torso&&trunk.cuts.length&&[3,4].includes(item.region),packs)
  const stamp=packs.some(p=>p.meshes[0]?.style.type==='skin')?stampBlocks():null
  const start=items.size
  const batch='finish-'+Date.now().toString(36)+'-'+(++counter).toString(36)
  for(const p of packs)keep(p,stamp,batch)
  patient.ink.clearRegions(remove)
  const count=items.size-start+preserved
  if(count&&typeof log==='function')log('断离保留',count+' 件')
  return count
 }
 // Only the first skin in a batch normally owns a copy of the pigments.
 // If that particular piece is recycled, split off a tiny finish record,
 // leaving the other (potentially large) archived meshes untouched.
 const transfers=new Map()
 let reading=true
 function share(row,pigment){
  const key='ink-'+row.batch
  if(wardArchive.ok())track(wardArchive.put(key,pigment))
  for(const r of s.remnants)if(r.batch===row.batch)r.shared=key
 }
 function discard(part){
  const p=part?.articulation?.bodies[0]||part
  if(!p)return false
  if(p.kind==='fragment'&&p.fragment&&fragments.get(p.key)?.p===p){
   // Keep the contour and the reduced digit collider until regrowth.
   // No new loose object may appear after a reload or an outfit change.
   p.fragment.gone=true
   delete p.fragment.pose
   props.remove(p)
   return true
  }
  if(items.get(p.key)!==p)return false
  const rows=s.remnants,index=rows?.findIndex(row=>row.id===p.key)??-1
  if(index<0)return false
  const [row]=rows.splice(index,1),keys=[row.id]
  const survivor=row.batch&&rows.find(r=>r.batch===row.batch)
  if(p.pigment){
   if(survivor)share(survivor,p.pigment)
   // An older save may not have populated its batch ids yet.
   else if(reading)transfers.set(row.batch,p.pigment)
  }else if(row.shared&&!survivor)keys.push(row.shared)
  props.remove(p)
  if(wardArchive.ok())track(wardArchive.forget(keys))
  return true
 }
 function clear(archivedOnly=false){
  epoch++
  const keys=[...new Set((s.remnants||[]).flatMap(r=>r.shared?[r.id,r.shared]:[r.id]))]
  for(const p of items.values())props.remove(p)
  if(!archivedOnly){
   for(const {p} of fragments.values())props.remove(p)
   s.fragments=[];updateDigitLimits()
  }
  s.remnants=[]
  if(keys.length)track(wardArchive.forget(keys))
 }
 let detail=s.detail,sectionOrgans=s.sectionOrgans
 function refresh(){
  if(s.detail!==detail||s.sectionOrgans!==sectionOrgans){
   detail=s.detail;sectionOrgans=s.sectionOrgans
   for(const p of items.values())for(const fn of p.detail)fn(detail)
  }
 }
 const version=epoch
 async function load(){
  if(!Array.isArray(s.remnants))return
  for(const row of s.remnants.slice()){
   if(!/^(remnant|chip)-/.test(row?.id)||!Array.isArray(row.p)||!Array.isArray(row.q))continue
   try{
    const p=await wardArchive.get(row.id)
    if(epoch!==version)return
    if(!p){warning=true;continue}
    if(items.has(row.id))continue
    if(p.batch&&transfers.has(p.batch)){
     row.batch=p.batch
     const f=transfers.get(p.batch)
     share(row,f);Object.assign(p,f)
     transfers.delete(p.batch)
    }
    if(!row.shared&&p.batch&&finishes.has(p.batch)){
     const ref=s.remnants.find(r=>r.batch===p.batch&&r.shared)
     if(ref)row.shared=ref.shared
    }
    if(row.shared&&!finishes.has(p.batch)&&!p.marks){
     const f=await wardArchive.get(row.shared)
     if(epoch!==version)return
     if(f){p.marks=f.marks;p.colors=f.colors}
     else warning=true
    }
    restore(p,row)
   }catch{warning=true}
  }
 }
 const ready=load().finally(()=>{reading=false;transfers.clear()})
 return {capture,clear,discard,items,fragments,separate,finishes,refresh,enabled,ready,flush:()=>Promise.allSettled([...pending]),get warning(){return warning}}
}
