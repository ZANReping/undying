// Ownership is attached to the existing split plane, so a reload or
// another cut cannot resurrect a removed piece. Replacing the plane
// during recovery clears that state together with the missing interval.
function wasteOwners(){
 const main=neckJoint.mark
 const keys=[]
 neckJoint.body.gone=!!main?.headGone
 if(neckJoint.body.gone)keys.push('head')
 for(const d of trunk.bands){
  d.gone=!!(d.mark||main)?.gone
  if(d.gone)keys.push('body'+(d.mark?.y||0))
 }
 for(const id of ids)for(const c of rig[id].parts){
  c.gone=c.free?!!c.before?.gone:limbBase(id).gone
  if(c.gone)keys.push(id+'-'+c.start)
 }
 simulation.gone=keys.join('.')
}
function wastePart(id,y,depth,i,n,fragments){
 if(id===0)return neckJoint.mark&&y>=neckLine&&(i>=n||depth>=-26)?trunk.upper:neckJoint.body
 if(id===3)return bodyShift(y)
 if(!rig[id])return
 return fragments.raised.has(i)?rig[id].parts[1]:segmentAt(id,y)
}
// Remove the same faces from rendering, shadows and the pointer index.
// A crossing triangle can still contain a vertex whose *bind* row
// falls on the opposite face. Require a majority of its three corners.
function wasteFilter(indices,region,bind,rest,n,fragments){
 if(!simulation.gone)return indices
 const stamp=new Uint8Array(region.length)
 function gone(i){
  if(!stamp[i])stamp[i]=wastePart(region[i],bind[3*i+1],rest[3*i+2],i,n,fragments)?.gone?2:1
  return stamp[i]===2
 }
 let k=0
 for(let j=0;j<indices.length;j+=3){
  const a=indices[j],b=indices[j+1],c=indices[j+2]
  if((gone(a)===gone(b)?gone(a):gone(c)))continue
  indices[k++]=a;indices[k++]=b;indices[k++]=c
 }
 indices.length=k
 return indices
}
function wasteAt(id,y,cap){
 if(!simulation.gone)return false
 if(id===0)return !!(cap?.free||!cap&&y>=neckLine?trunk.upper:neckJoint.body).gone
 if(id===3)return !!(trunkPart(y,cap)||trunk.upper).gone
 return !!segmentAt(id,y,cap)?.gone
}
// Per-object uniforms keep the effect reversible. Shared materials are
// never modified when only one of a set of identical vials is immersed.
function meltShader(shader,value,skin=false){
 const part=skin?'attribute float melt;':'uniform float melt;'
 shader.vertexShader=part+' varying vec4 vMelt;\n'+shader.vertexShader.replace('#include <project_vertex>',`
  vMelt=vec4(transformed,melt);
  #include <project_vertex>`)
 if(!skin)shader.uniforms.melt=value
 shader.fragmentShader='varying vec4 vMelt;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
  if(vMelt.w>.001){
   vec3 sampleP=vMelt.xyz;
   vec3 cell=floor(sampleP*.86);
   float grain=fract(sin(dot(cell,vec3(41.41,289.9,119.2)))*457.233);
   float veins=.5+.20*sin(.31*sampleP.x+.48*sampleP.y)+.20*cos(sampleP.z*.84+.27*sampleP.x);
   float mask=.62*grain+.38*veins;
   if(mask<vMelt.w*.927)discard;
   float edge=1.-smoothstep(.0,.092,mask-vMelt.w*.927);
   outgoingLight=mix(outgoingLight,vec3(.026,.191,.162),.38*vMelt.w);
   outgoingLight+=vec3(.083,.46,.34)*edge;
  }
  #include <opaque_fragment>`)
}
function makeDisposal(T,ward,patient,loose,remnants,workshop,field,headwear,coats){
 const {props,station}=ward,zone=station.position
 const pending=new Map(),stored=new Map(),target=new T.Vector3()
 const geo=patient.mesh.geometry,A=geo.attributes,R=patient.sections.regionAt
 const duration=12000,mix=makeBathMix(T)
 let prior=-1,stamp=0,dirty=false,revision=0,lastSave=-Infinity
 function park(p){
  if(!p||!p.record||stored.has(p.key))return false
  stored.set(p.key,p)
  props.shelve(p,true)
  return true
 }
 function reset(){
  for(const r of pending.values())clear(r)
  pending.clear();prior=-1;dirty=false
  for(const p of stored.values())props.shelve(p,false)
  stored.clear();delete s.binLoads;updateAction()
 }
 for(const key of Array.isArray(s.recycled)?s.recycled:[])park(props.items.get(key))
 function saveChanges(){
  s.layout=ward.fixtures.layout()
  if(typeof save==='function')save()
 }
 function hint(text){
  if(typeof say==='function')say(text)
 }
 function effect(r,o){
  if(!o)return
  o.traverse(mesh=>{
   const m=mesh.material
   if(!mesh.isMesh||!m||Array.isArray(m)||m.isShaderMaterial||m.userData?.melting||m.transparent&&m.opacity<.21)return
   const copy=m.clone()
   copy.userData={...m.userData,melting:true}
   copy.onBeforeCompile=(sh,gl)=>{m.onBeforeCompile(sh,gl);meltShader(sh,r.uniform)}
   const key=m.customProgramCacheKey()
   copy.customProgramCacheKey=()=>key+'-dissolve'
   mesh.material=copy
   r.meshes.push({mesh,m,copy})
  })
 }
 function clear(r){
  for(const {mesh,m,copy} of r.meshes){
   if(mesh.material===copy)mesh.material=m
   copy.dispose()
  }
  r.meshes.length=0
  if(r.subject?.melt)delete r.subject.melt
  if(r.corners){
   const attr=A.melt
   for(const id of r.corners)attr.array[id]=0
   attr.needsUpdate=true
  }
  pending.delete(r.key)
  if(r.subject?.leaveBin===r.leaveBin&&r.leaveBin)delete r.subject.leaveBin
  if(r.kind==='prop')freeLoad(r.subject.key)
  if(r.kind==='organ')freeLoad(r.key)
  if(s.dissolving)delete s.dissolving[r.key]
  dirty=true
 }
 function fadeSkin(r,amount){
  const attr=A.melt,src=attr.array
  if(!r.corners||r.generation!==patient.surfaceIndex.version){
   if(r.corners)for(const i of r.corners)src[i]=0
   const solid=[],n=patient.vertexCount,end=n+patient.sections.stats.used
   const raw=A.rest.array,bind=A.bindPoint.array
   for(let i=0;i<end;i++){
    const d=wastePart(R[i],bind[i*3+1],raw[i*3+2],i,n,patient.fragments)
    if(d===r.subject||d&&!d.free&&d.edges&&limbBase(d.id)===r.subject)solid.push(i)
   }
   r.generation=patient.surfaceIndex.version;r.corners=Uint32Array.from(solid)
  }
  for(const i of r.corners)src[i]=amount
  attr.needsUpdate=true
 }
 function offer(key,label,subject,kind,held,x,y,z,object){
  // A grab cancels the timer immediately. A new timer starts only on a
  // fresh release. A piece carried high over the opening cannot vanish.
  if(held||Math.abs(x-zone.x)>zone.rx-3||Math.abs(y-zone.y)>zone.ry-3||z> -14||z<zone.z-16)return
  let r=pending.get(key)
  if(r&&r.subject!==subject){clear(r);r=null}
  if(!r){
   const elapsed=Number(s.dissolving?.[key])
   r={key,label,subject,kind,meshes:[],uniform:{value:0},time:Number.isFinite(elapsed)?clamp(elapsed,0,duration-1200):0}
   pending.set(key,r)
   // A loose accessory can be worn again before the timer expires.
   // Restore its materials and cancel this exact transfer immediately.
   if(kind==='prop'&&subject.kind==='jewel')subject.leaveBin=r.leaveBin=()=>clear(r)
   if(kind==='prop')for(const b of subject.articulation?.bodies||[subject])effect(r,b.group)
   if(kind==='organ')effect(r,object)
   bathTint(T,r,patient)
   dirty=true
   hint(label+'已入桶。分解完成前可拖出取回。')
  }
  r.x=x;r.y=y;r.visit=stamp
 }
 // Use the same receivers for manual drops and for the transfer key.
 // A whole articulated remnant counts once. Its relative posture is
 // preserved for travel, retrieval and the optional batch return.
 const center=new T.Vector3()
 function extent(p){
  const bodies=p.articulation?.bodies||[p]
  let mass=0,x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity,low=Infinity,high=-Infinity,held=false
  center.setScalar(0)
  for(const b of bodies){
   center.addScaledVector(b.pos,b.mass);mass+=b.mass
   if(b.held||b.fixed)held=true
   x0=Math.min(x0,b.x0);x1=Math.max(x1,b.x1)
   y0=Math.min(y0,b.y0);y1=Math.max(y1,b.y1)
   low=Math.min(low,b.z0);high=Math.max(high,b.z1)
  }
  center.divideScalar(mass||1)
  return {bodies,x:center.x,y:center.y,low,high,w:x1-x0,h:y1-y0,held}
 }
 // Enumerate live receivers. Only a loose item owns a transfer key.
 // In particular the eye still inside its socket, a hat on the head,
 // and an organ visible through an opening never enter these lists.
 function inventory(category,visit){
  if(category===true){
   const wear=patient.footwear?.loose?.live
   if(wear)for(const row of wear.values())visit(row.p,false)
   if(headwear)for(const p of headwear.loose.values())visit(p,false)
   if(coats)for(const p of coats.loose.values())visit(p,false)
   if(patient.jewels)for(const p of patient.jewels.loose.values())visit(p,false)
   return
  }
  const organs=category==='organ'
  for(const p of remnants.items.values())if(!!p.organRecord===organs)visit(p,false)
  if(organs)for(const p of loose.pieces.values()){
   const item=s.loose?.[p.key]
   if(item&&!item.gone&&!p.part.vault)visit(p,true)
  }
 }
 function held(p,organ){
  if(organ)return p.active||loose.held?.a===p
  if(p.held||p.fixed||props.items.get(p.key)!==p)return true
  if(p.articulation)for(const b of p.articulation.bodies)if(b.held||b.fixed)return true
  return false
 }
 function ready(p,organ){
  const key=organ?'o-'+p.key:p.key
  return !held(p,organ)&&!s.binLoads?.[key]&&!pending.has(organ?key:'p-'+key)
 }
 function numberReady(category=false){
  let n=0
  inventory(category,(p,organ)=>{if(ready(p,organ))n++})
  return n
 }
 function freeLoad(key){
  if(!s.binLoads?.[key])return
  delete s.binLoads[key]
  if(!Object.keys(s.binLoads).length)delete s.binLoads
  dirty=true
 }
 function sendAll(category=false){
  if(!installed('recycler')||!station.cart||!station.bin.visible)return 0
  const pack=[]
  inventory(category,(p,organ)=>{
   if(!ready(p,organ))return
   if(organ){
    const r=Math.max(3,p.reach||p.radius)
    pack.push({p,organ,w:2*r,h:2*r})
   }else pack.push({p,...extent(p)})
  })
  if(!pack.length)return 0
  // Space large pieces first. The actual collision volumes, contacts
  // with the rim and fluid resistance handle their fall into the bath.
  pack.sort((a,b)=>b.h*b.w-a.h*a.w)
  const cols=Math.min(pack.length,Math.max(1,Math.min(4,Math.round(Math.sqrt(pack.length*.89)))))
  const rows=Math.ceil(pack.length/cols)
  let count=0
  for(let i=0;i<pack.length;i++){
   const {p,x,y,w,h,low,bodies,organ}=pack[i]
   const col=i%cols,row=Math.floor(i/cols)
   const across=Math.min(cols,pack.length-row*cols)
   const dx=clamp(((col+.5)/across-.5)*(zone.rx*2-9),-Math.max(0,zone.rx-w*.5-3),Math.max(0,zone.rx-w*.5-3))
   const dy=clamp(((row+.5)/rows-.5)*(zone.ry*2-9),-Math.max(0,zone.ry-h*.5-3),Math.max(0,zone.ry-h*.5-3))
   const tx=zone.x+dx,ty=zone.y+dy
   if(organ){
    const pose=loose.pack(p,tx,ty,-19+Math.max(1,-p.bottom||p.radius*.6))
    if(!pose)continue
    const key='o-'+p.key
    ;(s.binLoads??={})[key]=pose
    offer(key,p.label,p,'organ',false,tx,ty,-19,p.mesh)
   }else{
    const pose=bodies.map(b=>[...b.pos.toArray(),...b.q.toArray()])
    if(!props.transport(p,tx-x,ty-y,-19-low,true))continue
    ;(s.binLoads??={})[p.key]=pose
    offer('p-'+p.key,p.label,p,'prop',false,tx,ty,-19)
   }
   count++
  }
  if(count){saveChanges();updateAction()}
  return count
 }
 function takeBack(category=false){
  let count=0
  inventory(category,(p,organ)=>{
   const key=organ?'o-'+p.key:p.key
   const poses=s.binLoads?.[key]
   if(!poses||held(p,organ))return
   if(organ){
    if(!loose.unpack(p,poses))return
   }else{
    const bodies=p.articulation?.bodies||[p]
    if(!Array.isArray(poses)||poses.length!==bodies.length||
     !poses.every(v=>Array.isArray(v)&&v.length===7&&v.every(Number.isFinite)))return
    for(const [i,b] of bodies.entries()){
     b.pos.fromArray(poses[i]);b.q.fromArray(poses[i],3).normalize()
    }
    props.transport(p,0,0,0,true)
    p.articulation?.pose()
   }
   const r=pending.get(organ?key:'p-'+key)
   if(r)clear(r)
   else freeLoad(key)
   count++
  })
  if(count){saveChanges();updateAction()}
  return count
 }
 // Translate occupied volumes along with the cart. Move Verlet history
 // and positions together so the next step does not add a false impulse.
 function slide(n,x,y){
  n.x+=x;n.y+=y
  if(Number.isFinite(n.px))n.px+=x
  if(Number.isFinite(n.py))n.py+=y
 }
 function chain(c,x,y){for(const n of c.nodes)slide(n,x,y)}
 station.cargo.carries=g=>{
  for(const r of pending.values()){
   if(g.c&&g.c===r.subject)return true
   if(r.kind==='body'&&(g.tag==='trunk'||g.tag==='skirt'&&r.subject===pelvisShift()||
      g.c?.edges&&!g.c.free&&limbBase(g.c.id)===r.subject))return true
  }
  return false
 }
 station.cargo.ride=(x,y)=>{
  let changed=false
  for(const r of pending.values()){
   const p=r.subject
   if(r.kind==='prop')props.transport(p,x,y)
   else if(r.kind==='organ')loose.transport(p,x,y)
   else if(r.kind==='limb')chain(p,x,y)
   else if(r.kind==='head')slide(spine.head,x,y)
   else if(r.kind==='body'){
    p.x+=x;p.y+=y
    for(const c of simulation.chains)if(!c.free&&limbBase(c.id)===p)chain(c,x,y)
   }
   if(r.kind!=='prop'&&r.kind!=='organ')changed=true
  }
  if(changed)contactBounds()
  dirty=true
 }
 const controls=[
  [false,'binAction','保留部位'],
  [true,'binWearAction','服饰'],
  ['organ','binOrganAction','器官']
 ].map(([category,key,subject])=>({
  category,button:typeof document!=='undefined'&&document.getElementById?.(key),subject,prompt:''
 }))
 function updateAction(){
  // There is no reason to scan loose items for a closed menu.
  if(controls[0].button?.parentNode?.hidden!==false)return
  const show=installed('recycler')
  for(const control of controls){
   const {button,category,subject}=control
   if(!button)continue
   let n=0,loaded=0
   if(show)inventory(category,(p,organ)=>{
    if(ready(p,organ))n++
    else if(s.binLoads?.[organ?'o-'+p.key:p.key]&&!held(p,organ))loaded++
   })
   const text=(!n&&loaded?'取回':category?'投入':'投入全部')+subject
   const label=text+' · '+(n||loaded)
   if(control.prompt===label)continue
   control.prompt=label;button.hidden=false;button.disabled=!n&&!loaded;button.textContent=label
   button.classList?.toggle('undo',!n&&!!loaded)
  }
 }
 for(const {button,category,subject} of controls)if(button)button.onclick=()=>{
  if(numberReady(category)){
   avatar.controls.cancel()
   avatar.controls.toggle(false)
   station.locate('recycler',avatar.controls)
   sendBatchToBin(category)
  }else{
   const n=takeBack(category)
   if(n)hint('已取回 '+n+' 件'+subject+'。')
  }
 }
 function collect(){
  for(const p of props.list){
   if(p.dock||p.fixed||p.articulation&&p.articulation.bodies[0]!==p)continue
   if(p.kind==='tether')continue
   let x=p.pos.x,y=p.pos.y,z=p.z0,held=p.held
   if(p.articulation){
    let mass=0
    target.setScalar(0)
    for(const q of p.articulation.bodies){
     target.addScaledVector(q.pos,q.mass);mass+=q.mass
     if(q.held)held=true
     z=Math.min(q.z0,z)
    }
    x=target.x/mass;y=target.y/mass
   }
   if(s.binLoads?.[p.key]){
    // If a larger component comes to rest across the rim the batch
    // still owns it. Grabbing any link immediately returns control.
    if(held||Math.abs(x-zone.x)>zone.rx+8||Math.abs(y-zone.y)>zone.ry+8||z<zone.z-24)freeLoad(p.key)
    else {x=clamp(x,zone.x-zone.rx+4,zone.x+zone.rx-4);y=clamp(y,zone.y-zone.ry+4,zone.y+zone.ry-4);z=zone.z}
   }
   offer('p-'+p.key,p.label,p,'prop',held,x,y,z)
  }
  for(const p of loose.pieces.values()){
   const data=s.loose?.[p.key]
   const key='o-'+p.key
   if(!data||data.gone){freeLoad(key);continue}
   const pos=p.p,busy=held(p,true)
   let x=pos.x,y=pos.y,z=pos.z-Math.max(1,-p.bottom||p.radius*.6)
   if(s.binLoads?.[key]){
    if(busy||Math.abs(x-zone.x)>zone.rx+8||Math.abs(y-zone.y)>zone.ry+8||z<zone.z-24)freeLoad(key)
    else{
     x=clamp(x,zone.x-zone.rx+4,zone.x+zone.rx-4)
     y=clamp(y,zone.y-zone.ry+4,zone.y+zone.ry-4)
     z=zone.z
    }
   }
   offer(key,p.label||'离体器官',p,'organ',busy,x,y,z,p.mesh)
  }
  for(const c of simulation.chains)if(c.free&&!c.gone){
   let length=0,low=Infinity
   target.setScalar(0)
   for(const e of c.edges){
    const l=e.b.by-e.a.by
    for(const n of [e.a,e.b]){
     const z=nodeHeight(c.id,n)
     target.x+=l*n.x;target.y+=l*n.y;target.z+=l*z
     low=Math.min(low,z-profile(c.id,n.by)[1])
     length+=l
    }
   }
   target.divideScalar(length||1)
   offer('limb-'+c.id+'-'+c.start,regions[c.id],c,'limb',grab?.c===c,target.x,target.y,low)
  }
  for(const d of trunk.bands){
   if(d.gone||!d.mark&&!neckJoint.mark)continue
   const y=d.frame.cy
   bodyPoint(target,d,314,y,0)
   const held=grab&&(grab.n===d||grab.c?.edges&&!grab.c.free&&limbBase(grab.c.id)===d)
   offer('body-'+(d.mark?.y||'upper'),d===trunk.upper?'上躯干':d===pelvisShift()?'下躯干':'躯干段',d,'body',held,
    target.x,target.y,target.z-23)
  }
  if(neckJoint.mark&&!neckJoint.body.gone){
   const f=headPose()
   offer('head','头部',neckJoint.body,'head',grab?.n===spine.head,f.x,f.y,f.z-39)
  }
 }
 function destroy(r){
  const a=r.subject
  if(r.kind==='prop'){
   if(remnants.discard(a)||patient.footwear?.discard(a))return true
   if(a.recycle)return a.recycle()
   if(a.kind==='rod')return !!workshop?.probes?.discard(a)
   if(!park(a))return false
   s.recycled=Array.from(stored.keys())
  }else if(r.kind==='organ'){
   return loose.discard(a.key)
  }else{
   if(r.kind==='head'){
    if(!neckJoint.mark)return false
    neckJoint.mark.headGone=true
    s.health=0;s.coma=true;delete s.fatalReserve
    if(typeof hud==='function')hud()
   }else{
    const mark=r.kind==='limb'?a.before:a.mark||neckJoint.mark
    if(!mark)return false
    mark.gone=true
   }
   wasteOwners();createContacts();contactBounds()
   markRevision++
   patient.connect(s.outfit==='sailor')
  }
  return true
 }
 function tick(t){
  if(!installed('recycler')){
   prior=-1;updateAction()
   if(installed('rapid')||installed('shock'))station.tick(t)
   return
  }
  const paused=typeof dialog!=='undefined'&&dialog.open||typeof document!=='undefined'&&document.hidden
  const dt=paused||prior<0?0:clamp(t-prior,0,250)
  prior=t
  let show=0,n=0,finished=false
  mix.reset()
  stamp++
  if(!paused)collect()
  for(const r of pending.values()){
   if(!paused&&r.visit!==stamp){
    clear(r);hint(r.label+'已取回，分解中断。')
    continue
   }
   r.time+=dt
   if(r.time>=duration){
    clear(r)
    if(destroy(r)){
     mix.add(r);finished=true
     hint(r.label+'已分解。')
     if(typeof log==='function')log('废料桶',r.label+'已分解')
     revision++
    }
    continue
   }
   const progress=r.time/duration
   const value=Math.round(255*progress)
   r.uniform.value=progress
   if(!paused&&r.kind!=='prop'&&r.kind!=='organ'&&(value!==r.last||r.generation!==patient.surfaceIndex.version))fadeSkin(r,value)
   r.last=value
   ;(s.dissolving??={})[r.key]=Math.round(r.time)
   show=Math.max(show,progress);n++
  }
  if(finished)mix.commit()
  mix.preview(pending)
  if(dirty||n&&t-lastSave>2300){
   if(!n)delete s.dissolving
   saveChanges();lastSave=t;dirty=false
  }
  station.tick(t,show,n,mix);updateAction()
 }
 return {tick,reset,pending,stored,numberReady,sendAll,takeBack,updateAction,duration,get revision(){return revision}}
}

// Sample pigment once on entry. Values in the scene are linear RGB, so red
// and blue doses keep their relative brightness regardless of insertion order.
// Never read back a GPU render or traverse all triangles on an animation tick.
function bathTint(T,r,patient){
 const {subject:a,kind}=r,tint=new T.Color(0),probe=new T.Color(),dye=new T.Color()
 let weight=0
 function take(c,n){
  if(!(n>0))return
  tint.r+=c.r*n;tint.g+=c.g*n;tint.b+=c.b*n;weight+=n
 }
 function skin(y,fit,region){
  if(y<99)return probe.setHex(y<69?0xc7b9d1:0xe1b5ae)
  const k=y<218.5?fit.up:fit.down
  probe.setHex(0xdea59b)
  if(k===4||y>343||region===1||region===2)return probe
  const cloth=y<218.5?(k===3?.34:.84):y<286?(k===3?.39:.71):(k===0?.74:0)
  const tone=fit.dye??s.palette??0
  const base=[0xbab4c4,0x584759,0xd9b9b7,0x297575][k]
  const color=tone&&typeof swatches!=='undefined'?swatches[tone]?.[1]:null
  return probe.lerp(dye.set(color||base||0xada6b9),cloth)
 }
 if(kind==='limb'||kind==='body'||kind==='head'){
  const fit=dressFit(s.outfit),l=kind==='limb',h=kind==='head'
  const id=l?a.id:h?0:3,lo=l?a.start:h?4:a.frame.lo,hi=l?a.end:h?98:a.frame.hi
  const point={anchor:true,region:id,x:[314,250,378,314,314,288,340][id],y:0}
  for(let i=0;i<15;i++){
   point.y=lerp(lo,hi,(i+.5)/15);point.back=i%2===1;point.hair=h&&point.y<70
   const c=skin(point.y,fit,id)
   if(patient.ink.stats.total){
    const rgba=patient.ink.read(point)
    if(rgba?.[3])c.lerp(dye.setRGB(rgba[0]/255,rgba[1]/255,rgba[2]/255,T.SRGBColorSpace),rgba[3]/255)
   }
   take(c,1)
  }
  const foot=l&&id>=5&&s.footwear?.[id-5]
  if(foot&&foot.sock!=='none'&&hi>420)take(probe.setHex(sockYarn(foot.sock,foot.sockTone)),11)
 }else if(kind==='prop'&&a.fluid?.mesh?.material?.color){
  take(a.fluid.mesh.material.color,1)
 }else for(const {m,mesh} of r.meshes){
  const g=mesh.geometry,ix=g.index,attr=g.attributes,verts=attr.position
  if(!verts||!verts.count)continue
  const N=Math.min(ix?.count||verts.count,g.drawRange.count)
  if(!N)continue
  if(!g.boundingSphere)g.computeBoundingSphere()
  // Approximate projected area, with a floor for long thin meshes.
  const w=Math.max(1,(g.boundingSphere?.radius||1)**2)*(m.transparent?.65:1)
  if(m.userData?.yarn!==undefined){take(probe.setHex(m.userData.yarn),w);continue}
  const fit=m.userData?.fabric
  if(fit&&attr.bindPoint||m.vertexColors&&attr.color){
   const count=Math.min(120,N)
   for(let j=0;j<count;j++){
    const i=Math.floor((j+.5)*N/count),k=ix?ix.getX(i):i
    if(fit&&attr.bindPoint)take(skin(attr.bindPoint.getY(k),fit,3),w/count)
    else{
     probe.fromBufferAttribute(attr.color,k)
     if(m.color)probe.multiply(m.color)
     take(probe,w/count)
    }
   }
  }else if(m.color)take(m.color,w)
 }
 if(!weight||!Number.isFinite(tint.r+tint.g+tint.b))tint.setHex(0xb38886)
 else tint.multiplyScalar(1/weight)
 const mass=kind==='prop'?(a.articulation?.bodies||[a]).reduce((sum,b)=>sum+(b.mass||0),0):
  kind==='organ'?Math.max(.2,(a.radius||14)/13):kind==='head'?3.3:kind==='body'?4.7:Math.max(.27,(a.end-a.start)/54)
 r.dose=clamp(.29+.71*Math.sqrt(mass||1),.39,2.35);r.tint=tint
}
// Only fully processed material becomes permanent. Suspended items still
// contribute to the visible tint, but lifting one restores the prior bath.
// Saturating the stored dose lets subsequent colors remain distinguishable.
function makeBathMix(T){
 const color=new T.Color(),sum=new T.Color(),spots=[]
 let load=0
 function reset(){
  const a=s.bathMix
  if(Array.isArray(a)&&a.length===4&&a.every(Number.isFinite)){
   load=clamp(a[3],0,4.2)
   sum.setRGB(clamp(a[0],0,1),clamp(a[1],0,1),clamp(a[2],0,1)).multiplyScalar(load)
  }else{load=0;sum.setHex(0)}
  spots.length=0
 }
 function add(r,k=1){
  const m=k*r.dose,c=r.tint
  sum.r+=c.r*m;sum.g+=c.g*m;sum.b+=c.b*m;load+=m
 }
 function commit(){
  s.bathMix=[sum.r/load,sum.g/load,sum.b/load,Math.min(load,4.2)]
  reset()
 }
 function preview(list){
  for(const r of list.values()){
   add(r,.09+.91*footSoft(0,1,r.uniform.value))
   if(spots.length<3)spots.push(r)
  }
  color.copy(sum).multiplyScalar(1/Math.max(load,.00001))
 }
 return {reset,commit,preview,add,color,spots,get load(){return load}}
}
