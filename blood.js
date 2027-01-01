// Extra blood is an opt-in, session-only visual simulation. Only committed
// marks can start a flow. Never replay a save, preview or cancelled gesture.
function makeBloodFX(T,model,patient,touch){
 const group=new T.Group()
 group.name='动态血液与血污';group.visible=false;model.add(group)
 const target=new T.Vector3(),pending=[],sources=[]
 const hits=new WeakMap()
 let seen,session,room,serial=0,flow=null,previous=-1,end=null,count=0,clock=0
 function enabled(){return s.detail===true&&s.bloodFX===true}
 function reset(){
  serial++;session=s;room=s.locations?.active;previous=-1
  seen=enabled()?new WeakSet(s.marks):null
  count=s.marks.length;end=s.marks.at(-1)
  group.visible=false;pending.length=sources.length=0;flow?.clear()
 }
 reset()
 function clear(){
  if(seen)observe()
  if(!flow?.active.length&&!flow?.sheet.films&&!pending.length&&!sources.length)return
  const old={serial,rows:flow?.sheet.snapshot()||[]}
  pending.length=sources.length=0;flow?.clear();group.visible=false
  return old
 }
 function restore(old){
  if(old?.serial===serial&&enabled()&&flow)flow.sheet.restore(old.rows)
 }
 function rinse(site,r){
  if(!flow||!enabled())return
  flow.sheet.rinse(site.pos,r)
  for(const d of flow.active)if(d.pos.distanceToSquared(site.pos)<r*r)d.mass=0
 }
 function record(entries,q){
  // For isolated taps use the exact picked triangle. Continuous strokes
  // can span several patches, so sample their material paths separately.
  if(!enabled()||entries.length!==1||!q?.anchor||!q.world||entries[0].cut)return
  const m=entries[0]
  if(m.cap||!m.trace||m.trace.length<=1){
   const data=touch.descriptor(q)
   if(data)hits.set(m,data)
  }
 }
 function strength(m,point){
  if(m.cut)return 1
  const depth=throughPower(m.i,point?.[3]??1,!!m.cloth)
  const volume=m.cleaver?.93:m.i===0?.68:m.i===1?.53:m.i===4?.62:m.i===6?.88:.95
  return volume*footSoft(.04,.88,depth)
 }
 function observe(){
  if(end===s.marks.at(-1)&&count===s.marks.length)return
  end=s.marks.at(-1);count=s.marks.length
  for(const m of s.marks){
   if(seen.has(m))continue
   seen.add(m)
   if(m.hair&&!m.cut||m.grasp||m.etch||m.globe||m.cranial||m.crown||m.stripe||
      ![0,1,4,6,7].includes(m.i)||m.sutures?.length)continue
   let first=null,peak=0
   for(const pt of m.trace||[]){
    const amount=strength(m,pt)
    if(amount>peak){first=pt;peak=amount}
   }
   if(!m.trace?.length)peak=strength(m)
   if(!peak)continue
   const add=(pt,load,free)=>{
    if(pending.length>=12)pending.shift()
    pending.push({m,pt,load,free})
   }
   add(first,peak,!!m.cap?.free)
   if(m.cut)add(null,.61,true)
   else if(m.trace?.length>2&&!m.cap){
    // A long trace can have two independent wet ends. Don't invent a
    // second source in a shallow portion which only reached clothing.
    const last=m.trace.at(-1),tail=strength(m,last)
    if(tail&&first&&Math.hypot(last[0]-first[0],last[1]-first[1],last[2]-first[2])>9)add(last,.63*tail,false)
   }
  }
 }
 function locate({m,pt,free}){
  if(hits.has(m)){
   const tap=touch.make(hits.get(m))
   if(touch.read(tap)&&!tap.chain?.gone)return tap
  }
  const id=m.cap?.torso||m.torso?3:m.id??m.region??(m.p===4?3:root(m.p))
  let tile=-1
  if(m.cut||m.cap){
   const i=cutsFor(id).findIndex(row=>row.y===(m.cap?.y??m.y))
   if(i<0)return
   tile=sectionTile(id,i,free)
  }
  const A=patient.mesh.geometry.attributes
  if(tile<0&&pt)target.fromArray(pt)
  else target.set(m.x,m.y,m.depthZ??(tile<0?(m.back?-15:15):0))
  if(!Number.isFinite(target.lengthSq()))return
  const q=touch.closest(target,tile>=0?54:pt?8:23,(region,j)=>region===id&&
   (tile<0?A.section.array[j*4+3]<=.5&&!(patient.locks.field[j]>.01):
    A.section.array[j*4+3]>.5&&Math.round(A.hitPage.array[2*j])===tile),true)
  if(!q||q.hair||q.c?.gone||tile>=0&&q.tile!==tile)return
  return touch.contact(q)
 }
 function live(m){return !m.sutures?.length&&s.marks.includes(m)&&(!m.cloth||!m.outfit||m.outfit===s.outfit)}
 function start(request){
  const {m,load}=request
  if(!live(m))return
  const site=locate(request)
  if(!site||site.normal.lengthSq()<.25)return
  if(!flow)flow=makeRunoff(T,patient,touch,group,null,null,{
   sheet:makeBloodLayer(T,group,touch,128,patient.mesh.geometry.attributes.position),
   capacity:28,queries:()=>s.economy?2:4,life:.25
  })
  const style={color:'#841120',mu:.61,opacity:100}
  const mass=.015+.167*load
  flow.emit(site,style,mass*.58)
  if(s.motion){
   const n=Math.ceil((s.economy?3:6)*load)
   for(let j=0;j<n;j++){
    const f=(j+.5)/n
    const bead=flow.emit(site,style,mass*(.025+.098*f),null,true)
    if(bead)bead.v.multiplyScalar(1.7+load*(4.6-2.8*f))
   }
  }
  // Finite, decaying feed. A sealed or healed source stops immediately.
  if(sources.length>=6)sources.shift()
  sources.push({m,site,style,mass,age:0,next:190,life:700+load*2670})
 }
 function update(t,hidden=false){
  if(session!==s||room!==s.locations?.active||!!seen!==enabled())reset()
  if(!seen)return
  if(hidden){group.visible=false;previous=-1;return}
  const ms=previous<0?16.67:clamp(t-previous,0,68)
  previous=t;clock+=ms
  observe()
  // Rebinding a split can be expensive. Pace even a large batch across
  // frames instead of repeating a global query for every new opening.
  if(pending.length)start(pending.shift())
  if(!flow)return
  for(let i=sources.length-1;i>=0;i--){
   const e=sources[i];e.age+=ms
   if(!live(e.m)||e.age>e.life||!touch.read(e.site)||e.site.chain?.gone){
    sources.splice(i,1);continue
   }
   if(e.age<e.next)continue
   const remaining=1-e.age/e.life
   const pulse=.84+.16*Math.sin(clock*.008)
   flow.emit(e.site,e.style,e.mass*remaining*(s.health>0?.55:.21)*pulse)
   e.next=e.age+246+230*(1-remaining)
  }
  flow.update(ms,null)
  group.visible=flow.drops.visible
 }
 return {group,update,reset,record,clear,restore,rinse,get flow(){return flow},
  get moving(){return !!(pending.length||sources.length||flow?.active.length)},
  get active(){return sources.length}}
}

// A thin, opaque centre and a ragged absorbent edge share one instanced
// draw with the liquid beads. Normals, highlights and shadows come from
// the actual room lighting. Bed coordinates use +Z up, like makeRunoff.
function makeBloodLayer(T,parent,touch,limit,positions){
 const V=T.Vector3,geo=new T.SphereGeometry(1,16,8)
 const film=new T.InstancedBufferAttribute(new Float32Array((limit+32)*4),4).setUsage(T.DynamicDrawUsage)
 geo.setAttribute('film',film)
 const mat=new T.MeshPhongMaterial({color:0xffffff,transparent:true,depthWrite:false,shininess:63,
  specular:0x614541,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
 mat.onBeforeCompile=shader=>{
  shader.vertexShader='attribute vec4 film; varying vec3 bead; varying vec4 spread;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   bead=position;spread=film;
   vec2 uvFilm=position.xy;
   float scallop=sin(uvFilm.x*8.1+film.z)*cos(uvFilm.y*7.4-film.z);
   scallop+=.48*sin(15.8*uvFilm.y+11.7*uvFilm.x+2.2*film.z);
   transformed.xy*=1.+scallop*film.y*dot(uvFilm,uvFilm);
  `)
  shader.fragmentShader='varying vec3 bead; varying vec4 spread;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   float edgeFilm=smoothstep(.49,1.,dot(bead.xy,bead.xy));
   float moisture=spread.x*(1.-.41*edgeFilm*spread.w);
   float fibre=sin(82.*bead.x+spread.z)*sin(95.*bead.y-spread.z);
   #if __VERSION__ >= 300
    fibre*=1.-smoothstep(.019,.075,max(fwidth(bead.x),fwidth(bead.y)));
   #endif
   vec3 freshFilm=mix(vec3(.118,.0018,.0042),vec3(.355,.009,.013),edgeFilm*.8);
   vec3 dryFilm=mix(vec3(.058,.0055,.0064),vec3(.166,.032,.021),edgeFilm*.75);
   diffuseColor.rgb*=mix(dryFilm,freshFilm,moisture)*(1.+.14*fibre*spread.w);
   diffuseColor.a*=1.-spread.w*(.10+.47*edgeFilm+.13*fibre*edgeFilm);
  `).replace('#include <lights_phong_fragment>',`
   #include <lights_phong_fragment>
   material.specularColor*=.02+.98*moisture*moisture;
   material.specularShininess=16.+73.*moisture;
  `)
 }
 const mesh=new T.InstancedMesh(geo,mat,limit+32)
 mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
 mesh.count=0;mesh.visible=false;mesh.frustumCulled=false;mesh.raycast=()=>{}
 mesh.name='血液 · 液滴与沉积';mesh.renderOrder=13;mesh.receiveShadow=true
 parent.add(mesh)
 const stains=[],x=new V(),y=new V(),n=new V(),z=new V(0,0,1),p=new V(),scale=new V(),matrix=new T.Matrix4()
 let phase=0,dirty=false,sleep=false,lastPose=-1,onBody=false,onBed=false
 function clear(){
  stains.length=0;mesh.visible=false;mesh.count=0;dirty=sleep=onBody=onBed=false
 }
 // Carry a streak's direction in a local surface frame. An anchor alone
 // moves the centre well, but would leave a long mark pointing at the floor
 // when a limb rotates. Rebase on a new edge after a topology change.
 function orient(b){
  const a=b.site?.anchor
  if(!a||!positions||b.aspect<1.03)return
  const {normal,dir}=b
  x.fromBufferAttribute(positions,a[1]).sub(y.fromBufferAttribute(positions,a[0])).projectOnPlane(normal)
  if(x.lengthSq()<.00001)return
  x.normalize();y.crossVectors(normal,x)
  if(b.u!==a[0]||b.v!==a[1]){
   b.u=a[0];b.v=a[1]
   const h=dir.dot(x),v=dir.dot(y),l=Math.hypot(h,v)
   b.cos=l>.00001?h/l:1;b.sin=l>.00001?v/l:0
  }
  dir.copy(x).multiplyScalar(b.cos).addScaledVector(y,b.sin)
 }
 function place(site,pos,normal,size,surface,direction,aspect){
  if(stains.length>=limit)stains.shift()
  phase=(phase+2.39996)%(2*Math.PI)
  const stain={site,pos:pos.clone(),normal:normal.clone(),size,surface,dir:direction.clone(),aspect,
   age:0,spread:0,cloth:site?.data.fabric?s.outfit:null,phase}
  if(site)orient(stain)
  stains.push(stain);dirty=true
  return stain
 }
 function leave(d){
  // A moving front leaves a narrow trail on its own material chart.
  // Throttle stamps by distance so stationary inflow soaks one patch.
  if(!d.site||!d.site.ok||d.mass<.0005)return
  const size=Math.min(2.55,Math.cbrt(d.mass)*(d.site.data.fabric?5.2:3.7))
  for(let k=stains.length-1;k>=Math.max(0,stains.length-28);k--){
   const b=stains[k]
   if(!b.site||b.site.data.region!==d.site.data.region||b.normal.dot(d.n)<.64)continue
   if(!!b.cloth!==!!d.site.data.fabric||b.site.data.tile!==d.site.data.tile)continue
   if(b.pos.distanceToSquared(d.pos)>Math.max(.35,.43*size*size))continue
   b.size=Math.min(3.05,Math.max(size,b.size)+.037);b.age=0;dirty=true
   return
  }
  place(d.site,d.pos,d.n,size,0,d.v,1+Math.min(.65,d.v.length()*.67))
 }
 function impact(d){
  if(d.mass<.00005)return
  const r=Math.cbrt(d.mass)*8.55
  // Repeated drips re-wet an existing pool. Grow its area without
  // restarting the absorbent front or stacking transparent surfaces.
  for(let k=stains.length-1;k>=0;k--){
   const b=stains[k]
   if(b.surface!==d.surface||b.pos.distanceToSquared(d.pos)>(.76*Math.max(r,b.size))**2)continue
   const share=r*r/(r*r+b.size*b.size)
   b.pos.lerp(d.pos,.52*share)
   b.size=Math.min(10,Math.hypot(b.size,.91*r))
   b.age=0;dirty=true
   return
  }
  const center=place(null,d.pos,z,r,d.surface,d.v,1+Math.min(.6,d.v.length()*.25))
  // Oblique impacts wick along the incoming tangent. Satellite spots
  // belong to the same support, never to free space beyond a mattress.
  const speed=d.v.length(),start=Math.atan2(d.v.y,d.v.x)
  for(let i=0;i<Math.min(5,Math.floor(r+speed));i++){
   const a=start+Math.sin(center.phase+2.4*i)*(speed>.5?1.28:3.14)
   const dist=r*(1.16+.44*i+.48*speed)
   x.set(Math.cos(a),Math.sin(a),0)
   p.copy(d.pos).addScaledVector(x,dist)
   if(d.surface===1&&overEdge(p.x,p.y)>=0)continue
   place(null,p,z,Math.max(.19,r*(.19-.023*i)),d.surface,x,1.38)
  }
 }
 function stamp(at,normal,dir,r,h,aspect,wet,wave,seed,soak){
  if(!(r>.018&&h>0&&Number.isFinite(at.lengthSq())))return
  n.copy(normal)
  if(n.lengthSq()<.5)n.copy(z)
  else n.normalize()
  x.copy(dir).projectOnPlane(n)
  if(x.lengthSq()<.0001){
   if(Math.abs(n.x)<.88)x.set(1,0,0)
   else x.set(0,1,0)
   x.projectOnPlane(n)
  }
  x.normalize();y.crossVectors(n,x)
  matrix.makeBasis(x,y,n).scale(scale.set(r*aspect,r,h)).setPosition(at)
  const k=mesh.count++
  mesh.setMatrixAt(k,matrix)
  film.setXYZW(k,wet,wave,seed,soak)
 }
 function draw(drops,ms){
  if(!dirty&&sleep&&!drops.length&&(!onBody||lastPose===positions.version)&&(!onBed||bedPresent()))return
  mesh.count=0;dirty=false;sleep=!drops.length
  lastPose=positions.version;onBody=onBed=false
  let count=0
  for(const b of stains){
   const {site,pos,normal,surface}=b
   if(site){
    if(b.cloth&&b.cloth!==s.outfit||!touch.read(site)||site.chain?.gone)continue
    pos.copy(site.pos);normal.copy(site.normal);orient(b);onBody=true
    if(site.data.item||site.data.loose)sleep=false
   }else if(surface===1){
    if(!bedPresent()||overEdge(pos.x,pos.y)>=0)continue
    const u=pos.x,v=pos.y
    pos.z=footBed(u,v)
    normal.set(footBed(u-1,v)-footBed(u+1,v),footBed(u,v-1)-footBed(u,v+1),2).normalize()
    onBed=true
   }
   stains[count++]=b
   const fabric=surface===1||b.cloth
   b.age=Math.min(30000,b.age+ms)
   const wet=1-footSoft(700,fabric?8200:22000,b.age)
   if(wet>0)sleep=false
   b.spread=Math.min(1380,b.spread+ms)
   const spread=footSoft(0,fabric?1380:660,b.spread)
   const r=b.size*(.61+spread*(fabric?.63:.42))
   const h=.041+Math.min(.34,r*.084)*wet*(fabric?.53:1)
   p.copy(pos).addScaledVector(normal,surface===1?.085:.031)
   stamp(p,normal,b.dir,r,h,b.aspect,wet*(fabric?.52:.86),fabric?.14:.097,b.phase,fabric?1:.64)
  }
  stains.length=count
  for(const d of drops){
   const r=d.radius*Math.sqrt(d.fade)
   if(!d.site&&!d.surface){
    const speed=d.v.length()
    n.copy(d.v).normalize()
    stamp(d.pos,n,z,r,r*(1+Math.min(1.9,speed*.19)),1,1,0,0,0)
   }else{
    const size=r*(d.surface?.74:.86)
    const h=Math.min(1.3,size*(d.surface?.16:.47))*(1+.52*d.shock)
    p.copy(d.pos).addScaledVector(d.n,.08)
    stamp(p,d.n,d.v,size,h,1+Math.min(.53,d.v.length()*.29),1,.062,d.mass*100,.12)
   }
  }
  mesh.visible=!!mesh.count
  if(mesh.count)mesh.instanceMatrix.needsUpdate=film.needsUpdate=true
 }
 function rinse(at,r){
  for(let i=stains.length-1;i>=0;i--){
   const b=stains[i]
   if(b.pos.distanceToSquared(at)<(r+b.size)**2){stains.splice(i,1);dirty=true}
  }
  if(!stains.length)mesh.visible=false
 }
 function snapshot(){
  return stains.map(({site,...rest})=>({...rest,data:site?.data}))
 }
 function restore(rows){
  for(const row of rows){
   if(stains.length>=limit)stains.shift()
   const {data,...rest}=row
   stains.push({...rest,site:data?touch.make(data):null})
  }
  dirty=true
 }
 return {mesh,stains,leave,impact,draw,clear,rinse,snapshot,restore,get films(){return stains.length}}
}
