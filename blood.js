// Opt-in and session-only. Observe committed marks exactly once. A moving
// saw has its own reversible deposits until the action is accepted.
function makeBloodFX(T,model,patient,touch){
 const group=new T.Group()
 group.name='动态血液与血污';group.visible=false;model.add(group)
 const V=T.Vector3,target=new V(),axis=new V(),edge=new V(),sideways=new V()
 const A=patient.mesh.geometry.attributes,P=A.position
 const pending=[],sources=[],hits=new WeakMap(),capacity=32,reserve=6
 const fluid={color:'#841120',mu:.54,opacity:100}
 let barLoad=0,barTime=0
 function coating(){
  if(!enabled())return 0
  return Math.min(1,barLoad+(saw?.load||0))
 }
 let seen,session,room,serial=0,flow=null,previous=-1,end=null,count=0,clock=0,saw=null
 function enabled(){return s.detail===true&&s.bloodFX===true}
 function transport(){
  if(!flow)flow=makeRunoff(T,patient,touch,group,null,null,{
   sheet:makeBloodLayer(T,group,touch,176,P,capacity+reserve),
   capacity,reserve,queries:()=>s.economy?2:4,life:.24
  })
  return flow
 }
 function reset(){
  serial++;session=s;room=s.locations?.active;previous=-1;saw=null;barLoad=barTime=0
  seen=enabled()?new WeakSet(s.marks):null
  count=s.marks.length;end=s.marks.at(-1)
  group.visible=false;pending.length=sources.length=0;flow?.clear()
 }
 reset()
 function clear(){
  if(seen)observe()
  if(!barLoad&&!flow?.active.length&&!flow?.sheet.films&&!pending.length&&!sources.length)return
  const old={serial,rows:flow?.sheet.snapshot()||[],barLoad,barTime}
  saw=null;barLoad=0;pending.length=sources.length=0;flow?.clear();group.visible=false
  return old
 }
 function restore(old){
  if(old?.serial===serial&&enabled()&&flow){
   flow.sheet.restore(old.rows)
   barLoad=old.barLoad;barTime=old.barTime
  }
 }
 function rinse(site,r){
  if(!flow||!enabled())return
  flow.sheet.rinse(site.pos,r)
  for(const d of flow.active)if(d.pos.distanceToSquared(site.pos)<r*r)d.mass=0
 }
 function record(entries,q){
  if(!enabled()||entries.length!==1||!q?.anchor||!q.world)return
  // Keep the entry point even when a cut replaces the triangles under it.
  // Prefer the final section, but never lose an unsectioned contact.
  const m=entries[0]
  const data=touch.descriptor(q)
  if(data)hits.set(m,data)
 }
 function strength(m,point){
  if(m.cut)return 1
  const depth=throughPower(m.i,point?.[3]??1,!!m.cloth)
  const volume=m.cleaver?.93:m.i===0?.78:m.i===1?.62:m.i===4?.78:m.i===6?.95:1
  return volume*footSoft(.04,.88,depth)
 }
 // Integrate exposed length in material coordinates, independently of
 // sampling rate. Fabric-only sections contribute no open length.
 function measure(m){
  let first=null,peak=0,length=0,prev=null,last=0
  const trace=m.trace
  for(const pt of trace||[]){
   const amount=strength(m,pt)
   if(amount>peak){first=pt;peak=amount}
   if(prev&&amount&&last)length+=Math.hypot(pt[0]-prev[0],pt[1]-prev[1],(pt[2]||0)-(prev[2]||0))*Math.sqrt(last*amount)
   prev=pt;last=amount
  }
  if(!trace?.length)peak=strength(m)
  if(!peak)return
  if(m.cut)length=2*Math.sqrt((m.r||10)*(m.depth||m.r||10))
  const width=1-Math.exp(-length/29)
  const area=peak*(.38+.62*width)
  const life=1350+peak*(5300+width*23800)+(m.cut?9500:0)
  return {first,peak,width,area,life}
 }
 function queue(m,measure,free){
  if(pending.length>=12){
   const index=pending.findIndex(v=>v.area<=measure.area)
   if(index<0)return
   pending.splice(index,1)
  }
  pending.push({m,...measure,free})
 }
 function observe(){
  if(end===s.marks.at(-1)&&count===s.marks.length)return
  end=s.marks.at(-1);count=s.marks.length
  for(const m of s.marks){
   if(seen.has(m))continue
   seen.add(m)
   if(m.hair&&!m.cut||m.grasp||m.etch||m.globe||m.cranial||m.stripe||
      ![0,1,4,6,7].includes(m.i)||m.sutures?.length)continue
   const profile=measure(m)
   if(!profile)continue
   queue(m,profile,!!m.cap?.free)
   if(m.cut&&!m.crown)queue(m,profile,true)
  }
 }
 function region(m){return m.cap?.torso||m.torso?3:m.id??m.region??(m.p===4?3:root(m.p))}
 function tap(m){
  const site=touch.make(hits.get(m))
  if(site&&touch.read(site)&&!site.chain?.gone&&!site.data.hair)return site
 }
 function locate(m,pt){
  if(!pt&&!m.cap){
   const direct=tap(m)
   if(direct)return direct
  }
  if(m.piece)return
  const id=region(m)
  let tile=-1
  if(m.cap){
   const i=cutsFor(id).findIndex(row=>row.y===m.cap.y)
   if(i<0)return
   tile=sectionTile(id,i,m.cap.free)
  }
  if(tile<0&&pt)target.fromArray(pt)
  else target.set(m.x,m.y,m.depthZ??(tile<0?(m.back?-15:15):0))
  if(!Number.isFinite(target.lengthSq()))return
  const q=touch.closest(target,tile>=0?54:pt?10:25,(part,j)=>part===id&&
   (tile<0?A.section.array[j*4+3]<=.5&&!(patient.locks.field[j]>.01):
    A.section.array[j*4+3]>.5&&Math.round(A.hitPage.array[2*j])===tile),true)
  if(!q||q.hair||q.c?.gone||tile>=0&&q.tile!==tile)return
  return touch.contact(q)
 }
 // On a section, the centre may be inside a hollow wall or behind the
 // opposite face. Use a triangle of the actual outer annulus on each
 // piece. Re-evaluate the lowest point as the piece turns under gravity.
 function rim(e,low){
  const {m,free}=e,id=region(m)
  let piece
  for(const p of patient.sections.pieces){
   if(p.side.id!==id||p.side.free!==free||Math.abs(p.side.y-m.y)>.005)continue
   if(!piece||p.rx*p.rz>piece.rx*piece.rz)piece=p
  }
  if(!piece)return
  let best=-Infinity,node
  for(const pt of piece.loop){
   const i=pt.rings[0].v
   const score=low?-P.getZ(i):(m.back?-1:1)*pt.z
   if(score>best){best=score;node=pt}
  }
  if(!node?.adj.length)return
  const a=node.rings[0].v,b=node.adj[0].rings[0].v,c=node.rings[1]?.v??piece.centre
  if(low&&e.drain?.anchor?.[0]===a&&touch.read(e.drain)&&!e.drain.chain?.gone)return e.drain
  const face={a,b,c}
  target.fromBufferAttribute(P,a).multiplyScalar(.58)
   .addScaledVector(edge.fromBufferAttribute(P,b),.24)
   .addScaledVector(edge.fromBufferAttribute(P,c),.18)
  const world=target.clone();world.y*=-1
  const q=patient.mesh.userData.pick({point:world,face})
  if(!q?.cap||q.cap.free!==free||q.region!==id||q.c?.gone)return
  const site=touch.make(touch.descriptor({...q,world}))
  if(!site)return
  site.v=patient.surfaceIndex.version;site.anchor=q.anchor
  if(touch.read(site)&&!site.chain?.gone)return site
 }
 function live(m){
  if(m.piece)return !!s.loose?.[m.piece]&&!s.loose[m.piece].gone
  if(m.nailKey!=null)return s.nailLoss.includes(m.nailKey)
  if(m.lateral||m.digit)return localCuts().some(p=>p.key===m.key)
  return !m.sutures?.length&&s.marks.includes(m)&&(m.cut||!m.cloth||!m.outfit||m.outfit===s.outfit)
 }
 function spray(site,style,amount,n,energy,along=null){
  if(!s.motion)return
  for(let j=0;j<n;j++){
   const f=(j+.5)/n
   const drop=flow.emit(site,style,amount*(.036+.127*f),null,true)
   if(!drop)break
   drop.v.multiplyScalar(energy*(1.19-.66*f))
   if(along)drop.v.addScaledVector(along,energy*(.32+.41*f))
  }
 }
 // Map a few inlets along a long cut. Sample material length rather than
 // taking the last pointer position, which could be on the other side of
 // a sleeve. Never sample a segment that didn't reach the skin.
 function outlets(m,width){
  if(!m.trace?.length||m.cap||width<.28)return
  const trace=m.trace,points=[]
  const n=Math.ceil(width*4),weights=[]
  let sum=0
  for(let j=1;j<trace.length;j++){
   const a=trace[j-1],b=trace[j]
   sum+=Math.hypot(a[0]-b[0],a[1]-b[1],(a[2]||0)-(b[2]||0))*Math.min(strength(m,a),strength(m,b))
   weights.push(sum)
  }
  if(!sum)return
  let k=0
  for(let i=0;i<n;i++){
   const at=(i+.62)*sum/n
   while(k<weights.length-1&&weights[k]<at)k++
   const lo=weights[k-1]||0,f=(at-lo)/Math.max(.001,weights[k]-lo)
   const a=trace[k],b=trace[k+1]
   points.push([lerp(a[0],b[0],f),lerp(a[1],b[1],f),lerp(a[2]||0,b[2]||0,f)])
  }
  return points
 }
 function start(e){
  const {m,area,peak,width}=e
  if(!live(m))return
  const section=m.cut&&!m.crown&&!m.lateral
  let site=section?rim(e,false):locate(m,e.first)
  if(!site&&section){
   // The atlas can finish a frame after the action. Do not attach the
   // free end to a pre-split pointer hit while the second chart loads.
   if((e.retries=(e.retries||0)+1)<=3){pending.push(e);return}
   if(e.free)return
  }
  if(!site&&m.crown){
   target.set(m.x,m.y+1,m.back?-29:29)
   const hit=touch.closest(target,37,(id,j)=>id===0&&!(patient.locks.field[j]>.01),true)
   if(hit&&!hit.hair&&!hit.c?.gone)site=touch.contact(hit)
  }
  if(!site)site=tap(m)
  if(!site||site.normal.lengthSq()<.25)return
  transport()
  const mass=.028+.125*peak+.21*area
  flow.emit(site,fluid,mass*.68)
  spray(site,fluid,mass,Math.ceil((s.economy?3:6)*peak),2.4+4.6*area)
  Object.assign(e,{site,section,mass,age:0,next:145,tick:0,ports:[site],
   extra:section?null:outlets(m,width),drain:null})
  if(section){
   e.drain=rim(e,true)
   if(e.drain&&e.drain.pos.distanceToSquared(site.pos)>5)flow.emit(e.drain,fluid,mass*.45)
  }
  // A few small subsequent taps must not silence the largest open cut.
  if(sources.length>=8){
   let k=-1,least=area
   for(let j=0;j<sources.length;j++){
    const b=sources[j],weight=b.area*(1-b.age/b.life)
    if(weight<=least){k=j;least=weight}
   }
   if(k<0)return
   sources.splice(k,1)
  }
  sources.push(e)
 }
 function feed(e){
  const {m,site,area,section}=e
  const f=e.age/e.life
  // A fast initial flow, followed by a much longer taper and separated
  // drops. Pressure falls smoothly without extending simulated lifetime.
  const pulse=.91+.09*Math.sin(clock*.0083)
  const tail=(1-.6*f)*(1-footSoft(.63,1,f))
  const pressure=(s.health>0?1:.48)*pulse*tail
  const amount=e.mass*pressure*(.65+.23*Math.exp(-f*8))
  e.tick++
  const interval=(154+257*f+530*f*f)*(1.16-.43*area)*(.91+.16*Math.sin(e.tick*2.4))
  e.next=Math.max(e.age+16,e.next+interval)
  if(amount<.001)return
  let port=site
  if(section){
   if(e.tick%3===1)e.drain=rim(e,true)
   if(e.drain&&touch.read(e.drain)&&!e.drain.chain?.gone&&e.tick%3)port=e.drain
  }else if(e.ports.length>1){
   const other=e.ports[e.tick%e.ports.length]
   if(touch.read(other)&&!other.chain?.gone)port=other
  }
  flow.emit(port,fluid,amount)
  // Release accumulated liquid from the underside, and a small fraction
  // of the fast initial inflow along a rim. Most volume stays attached.
  if((section&&port===e.drain&&e.tick%2===0)||(s.motion&&area>.47&&e.tick%4===1&&f<.48)){
   const bead=flow.emit(port,fluid,amount*.54,null,true)
   if(bead){
   const speed=port===e.drain?.55:1.63*pressure
    bead.v.multiplyScalar(.35).addScaledVector(port.normal,speed)
    bead.v.z-=.39
   }
  }
 }
 // The tool renderer tracks the contact of the guide bar on the actual
 // posed mesh. Sample only new progress, never hover, dwell or release.
 function sawPass(c){
  if(!enabled()||!seen||c?.i!==7||c.phase!=='press'||!c.bar?.point)return
  const q=c.origin||c.q,f=c.progress
  if(!q||f<.075||f>.976||q.globe||!c.cut&&contactHair(q))return
  if(!c.cut&&contactFabric(q)&&throughPower(7,f,true)<.08)return
  if(saw&&saw.action!==c)finishSaw(saw.action,false)
  if(!saw)saw={action:c,style:{...fluid,draft:true},progress:0,load:0}
  if(f-saw.progress<(s.economy?.104:.065))return
  saw.progress=f
  const {point,x,n}=c.bar
  target.set(point.x,-point.y,point.z)
  if(!Number.isFinite(target.lengthSq()))return
  const id=c.site?.lateral?3:c.region??q.region
  let site
  if(!c.site?.organ){
   const hit=touch.closest(target,clamp((c.site?.r||9)*.57,6,19),(part,k)=>
    (part===id||c.site?.rootJoint&&part===3)&&!(patient.locks.field[k]>.01))
   if(hit&&!hit.hair&&!hit.c?.gone)site=touch.contact(hit)
  }
  if(!site&&!c.site?.crown)site=touch.contact(q)
  const style=saw.style
  transport()
  if(site&&!site.chain?.gone&&!site.data.hair){
   flow.emit(site,style,.068+.057*Math.sin(Math.PI*f))
   saw.last=site
  }else if(c.site){
   // Inside a cavity a surface point may not exist. Only generate free
   // beads here, never stick a decal in space or to the nearest hair.
   site={pos:target,normal:axis.set(n.x,-n.y,n.z).normalize()}
  }else return
  sideways.set(-x.x,x.y,-x.z).normalize()
  spray(site,style,.221,s.economy?1:2,3.72+1.08*Math.sin(29*f),sideways)
  saw.load=.09+f*(c.cut?.65:.32)
 }
 // Local removals do not create ordinary stroke records. Keep their
 // material anchors out of the save and stop when their owner is gone.
 function local(site,q){
  if(!enabled()||!seen||!q?.anchor||q.hair)return
  const m={...site,i:0,p:q.p,region:q.region,x:q.x,y:q.y,depthZ:q.depthZ}
  record([m],q)
  const amount=m.digit?.42:.19
  queue(m,{area:amount*.46,peak:amount,life:1200+amount*8700},false)
 }
 // A cut piece has its own local coordinates. Pick a triangle of the
 // new planar face, not the bounding-box centre of the original object.
 function splitPieces(plan){
  if(!enabled()||!seen||!plan.pieces)return
  const {axis,value}=plan
  for(const part of plan.pieces){
   const attr=part.geometry.attributes.tissueHome,index=part.geometry.index.array
   const h=value-part.pivot.getComponent(axis),src=attr.array
   let best=-1,total=0,largest=0
   for(let i=0;i<index.length;i+=3){
    const a=index[i],b=index[i+1],c=index[i+2]
    if(Math.abs(src[3*a+axis]-h)>.002||Math.abs(src[3*b+axis]-h)>.002||Math.abs(src[3*c+axis]-h)>.002)continue
    target.fromBufferAttribute(attr,a)
    const area=edge.fromBufferAttribute(attr,b).sub(target).cross(sideways.fromBufferAttribute(attr,c).sub(target)).length()*.5
    total+=area
    if(area>largest){largest=area;best=i}
   }
   if(best<0)continue
   target.fromBufferAttribute(attr,index[best]).add(edge.fromBufferAttribute(attr,index[best+1]))
    .add(edge.fromBufferAttribute(attr,index[best+2])).multiplyScalar(1/3)
   const sign=part.slice.path.at(-1)[2]
   edge.setScalar(0).setComponent(axis,-sign)
   const m={piece:part.key},amount=1-Math.exp(-Math.sqrt(total)/12)
   hits.set(m,{loose:part.key,local:target.toArray(),outward:edge.toArray()})
   queue(m,{area:amount*.53,peak:.21+.43*amount,life:2200+12000*amount},false)
  }
 }
 function finishSaw(c,commit){
  if(commit&&c.site?.organ)splitPieces(c.site)
  if(commit&&enabled()&&seen&&c.site?.lateral){
   const m={...c.site,i:7,p:3,cut:true,depthZ:c.origin.depthZ}
   const data=(saw?.action===c&&saw.last?.data)||touch.descriptor(c.origin)
   if(data)hits.set(m,data)
   queue(m,measure(m),false)
  }
  if(!saw||saw.action!==c)return
  const {style,load}=saw
  if(commit&&load){barLoad=coating();barTime=clock}
  saw=null
  if(flow){
   let excess=flow.active.length-capacity
   for(const d of flow.active){
    if(!commit&&d.feed===style)d.mass=0
    else if(commit&&excess>0&&d.feed!==style){d.mass=0;excess--}
   }
   flow.sheet.finishTrial(commit)
   style.draft=false
  }
 }
 function update(t,hidden=false,action=null){
  if(session!==s||room!==s.locations?.active||!!seen!==enabled())reset()
  if(!seen)return
  if(saw&&saw.action!==action)finishSaw(saw.action,false)
  if(hidden){group.visible=false;previous=-1;return}
  const ms=previous<0?16.67:clamp(t-previous,0,84)
  previous=t;clock+=ms
  observe()
  // One new binding per frame even for a long gesture on many panels.
  if(pending.length)start(pending.shift())
  else if(action?.i===7)sawPass(action)
  else for(const e of sources)if(e.extra?.length){
   if(live(e.m)){
    const site=locate(e.m,e.extra.shift())
    if(site&&e.ports.every(old=>old.pos.distanceToSquared(site.pos)>4)){
     e.ports.push(site);flow.emit(site,fluid,e.mass*.46)
    }
   }
   break
  }
  if(!flow)return
  for(let i=sources.length-1;i>=0;i--){
   const e=sources[i];e.age+=ms
   if(!live(e.m)||e.age>e.life||!touch.read(e.site)||e.site.chain?.gone){
    sources.splice(i,1);continue
   }
   if(e.age>=e.next)feed(e)
  }
  flow.update(ms,null)
  group.visible=flow.drops.visible
 }
 return {group,update,reset,record,finishSaw,splitPieces,local,clear,restore,rinse,get flow(){return flow},
  get moving(){return !!(pending.length||sources.length||flow?.active.length)},
  get active(){return sources.length},get barLoad(){return coating()},
  get barWet(){return saw?.load?1:1-footSoft(800,22500,clock-barTime)}}
}

// A thin, opaque centre and a ragged absorbent edge share one instanced
// draw with the liquid beads. Normals, highlights and shadows come from
// the actual room lighting. Bed coordinates use +Z up, like makeRunoff.
function makeBloodLayer(T,parent,touch,limit,positions,dropLimit=32){
 // Preview stains may be rolled back. A full room must still show the
 // cutting pass, and cancelling must leave earlier deposits intact.
 const maxStains=limit+24,slots=maxStains+dropLimit
 const V=T.Vector3,geo=new T.SphereGeometry(1,16,8)
 const film=new T.InstancedBufferAttribute(new Float32Array(slots*4),4).setUsage(T.DynamicDrawUsage)
 geo.setAttribute('film',film)
 const mat=new T.MeshPhongMaterial({color:0xffffff,transparent:true,depthWrite:false,shininess:63,
  specular:0x614541,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
 // A tangent disk floats at the sides of a fold and vanishes in its
 // middle. Reuse the collision surface as a small height field. Sample
 // the unloaded sheet once, even when the first spill is on the floor.
 function sheetField(renderer){
  const b=mattressBounds,w=b.w+1,h=b.h+1
  const pixels=new Uint8Array(w*h)
  const base=mattressZ-18
  const read=simulation.fixtures?.sheetHeight
  for(let i=0,j=0;j<h;j++)for(let k=0;k<w;k++){
   const z=read?.(b.x-b.w+2*k,b.y-b.h+2*j,true)??mattressZ
   pixels[i++]=clamp(Math.round((z-base)*12),0,255)
  }
  const format=renderer?.capabilities?.isWebGL2===false?T.LuminanceFormat:T.RedFormat
  const map=new T.DataTexture(pixels,w,h,format)
  map.minFilter=map.magFilter=T.LinearFilter;map.needsUpdate=true
  mat.addEventListener('dispose',()=>map.dispose())
  return {stainHeight:{value:map},stainBase:{value:base},
   stainBounds:{value:new T.Vector4(b.x,b.y,b.w,b.h)}}
 }
 let sheetUniforms
 mat.onBeforeCompile=(shader,renderer)=>{
  sheetUniforms??=sheetField(renderer)
  Object.assign(shader.uniforms,sheetUniforms)
  const vary='varying vec3 bead; varying vec4 spread; varying vec2 sheetPoint;\n'
  const map=renderer?.capabilities?.maxVertexTextures===0?'':'#define STAIN_MAP\n'
  shader.vertexShader=map+vary+`
   attribute vec4 film;
   uniform sampler2D stainHeight;
   uniform vec4 stainBounds;
   uniform float stainBase;
  `+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   bead=position;spread=film;sheetPoint=vec2(0.);
   vec2 uvFilm=position.xy;
   float scallop=sin(uvFilm.x*8.1+film.z)*cos(uvFilm.y*7.4-film.z);
   scallop+=.48*sin(15.8*uvFilm.y+11.7*uvFilm.x+2.2*film.z);
   transformed.xy*=1.+scallop*film.y*dot(uvFilm,uvFilm);
   if(film.w>.96){
    vec2 point=(instanceMatrix*vec4(transformed,1.)).xy;
    sheetPoint=(point-stainBounds.xy)/stainBounds.zw;
    vec2 uvBed=.5+.5*sheetPoint*stainBounds.zw/(stainBounds.zw+1.);
    #ifdef STAIN_MAP
     float height=stainBase+21.25*texture2D(stainHeight,uvBed).r;
    #else
     float height=instanceMatrix[3].z;
    #endif
    transformed.z+=(height+.17-instanceMatrix[3].z)/max(.0001,instanceMatrix[2].z);
   }
  `)
  // spread.w separates liquid, skin, hard floors and absorbent fabric.
  // The darker tide line stays at the old edge as the wet centre recedes.
  shader.fragmentShader=vary+shader.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   float fixedFilm=step(.3,spread.w)*(1.-step(1.1,spread.w));
   float absorb=step(.8,spread.w)*fixedFilm;
   float tone=spread.z;
   vec2 qFilm=bead.xy;
   float mottle=sin(qFilm.x*16.+tone+3.*qFilm.y)*cos(12.*qFilm.y-tone);
   float fleck=sin(dot(qFilm,vec2(47.,19.))-tone)*cos(dot(qFilm,vec2(20.,-66.))+tone);
   float fibre=sin(134.*qFilm.x+tone)*sin(157.*qFilm.y-tone);
   #if __VERSION__ >= 300
    float pixel=max(fwidth(qFilm.x),fwidth(qFilm.y));
    fibre*=1.-smoothstep(.009,.035,pixel);
    fleck*=1.-smoothstep(.026,.087,pixel);
   #endif
   float dFilm=length(qFilm)*(1.+fixedFilm*(.041*mottle+.027*fleck+.023*absorb*fibre));
   float edgeFilm=smoothstep(.41,1.,dFilm);
   float wetFront=.58+.35*spread.x-.13*absorb+.035*mottle;
   float margin=smoothstep(wetFront-.17,wetFront+.04,dFilm);
   float moisture=spread.x*(1.-fixedFilm*margin*.85);
   float tide=smoothstep(.68,.81,dFilm)*(1.-smoothstep(.81,.95,dFilm));
   vec3 freshFilm=mix(vec3(.106,.0017,.0039),vec3(.39,.009,.013),edgeFilm*.84);
   vec3 dryFilm=mix(vec3(.053,.0048,.0042),vec3(.195,.032,.017),edgeFilm*.85);
   float density=1.+fixedFilm*(.085*mottle+.07*fleck+.14*fibre*absorb-.39*tide*(1.-moisture));
   diffuseColor.rgb*=mix(dryFilm,freshFilm,moisture)*density;
   float fadeEdge=1.-smoothstep(.86-.12*absorb,1.,dFilm);
   float coverage=.97-.19*absorb-.14*(1.-moisture)-(.25+.12*absorb)*edgeFilm+.09*mottle+.08*fibre*absorb;
   diffuseColor.a*=mix(1.,clamp(coverage,0.,1.)*fadeEdge,fixedFilm);
   if(max(abs(sheetPoint.x),abs(sheetPoint.y))>1.||diffuseColor.a<.008)discard;
  `).replace('#include <lights_phong_fragment>',`
   #include <lights_phong_fragment>
   material.specularColor*=.012+moisture*moisture*(1.-.81*absorb)*(.94+.07*mottle);
   material.specularShininess=14.+76.*moisture;
  `)
 }
 const mesh=new T.InstancedMesh(geo,mat,slots)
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
 // Sacrifice small, dry droplets first. A burst of spray should not
 // suddenly erase an established pool at the other end of the room.
 function retire(draft){
  let target=-1,score=Infinity
  for(let i=0;i<stains.length;i++){
   const b=stains[i]
   if(b.draft!==draft)continue
   const value=b.size*(b.surface?1.3:1)/(1+b.age*.00019)
   if(value<score){score=value;target=i}
   if(value<.036)break
  }
  if(target>=0)stains.splice(target,1)
  else stains.shift()
 }
 function place(site,pos,normal,size,surface,direction,aspect,draft){
  if(stains.length>=(draft?maxStains:limit))retire(draft)
  if(stains.length>=maxStains)return
  phase=(phase+2.39996)%(2*Math.PI)
  const stain={site,pos:pos.clone(),normal:normal.clone(),size,surface,dir:direction.clone(),aspect,draft,
   age:0,spread:0,cloth:site?.data.fabric?s.outfit:null,phase}
  if(site)orient(stain)
  stains.push(stain);dirty=true
  return stain
 }
 function leave(d){
  if(!d.site||!d.site.ok||d.mass<.0005)return
  const draft=!!d.feed?.draft,cloth=d.site.data.fabric,speed=d.v.length()
  const size=Math.min(cloth?4.1:3.15,Math.cbrt(d.mass)*(cloth?6.7:4.92))/
   (1+Math.min(1.1,speed*.62))
  for(let k=stains.length-1;k>=0;k--){
   const b=stains[k]
   if(!b.site||b.draft!==draft||b.site.data.region!==d.site.data.region||b.normal.dot(d.n)<.64)continue
   if(!!b.cloth!==!!cloth||b.site.data.tile!==d.site.data.tile||b.site.data.loose!==d.site.data.loose)continue
   if(b.pos.distanceToSquared(d.pos)>Math.max(.32,.49*Math.max(b.size,size)**2))continue
   b.size=Math.min(cloth?5.8:3.9,Math.max(size,Math.hypot(b.size,size*.29)))
   b.age=0;dirty=true
   return
  }
  place(d.site,d.pos,d.n,size,0,d.v,1+Math.min(1.3,speed*1.14),draft)
 }
 function impact(d,down=0){
  if(d.mass<.00005)return
  const draft=!!d.feed?.draft,velocity=Math.hypot(d.v.x,d.v.y)
  const r=Math.cbrt(d.mass)*(d.surface===1?6.15:7.4)*(1+.12*footSoft(1,9,down))
  // Re-wet and grow the old footprint by area. Keep recent inflow
  // glossy at the centre without shrinking an already absorbed edge.
  for(let k=stains.length-1;k>=0;k--){
   const b=stains[k]
   if(b.draft!==draft||b.surface!==d.surface||b.pos.distanceToSquared(d.pos)>(.83*Math.max(r,b.size))**2)continue
   const share=r*r/(r*r+b.size*b.size)
   b.pos.lerp(d.pos,.43*share)
   b.size=Math.min(24,Math.hypot(b.size,.88*r/Math.sqrt(1+(b.size/13)**2)))
   b.aspect=lerp(b.aspect,1,.28*share)
   b.age=0;dirty=true
   return
  }
  const speed=Math.hypot(velocity,down),start=Math.atan2(d.v.y,d.v.x)
  const grazing=velocity/(.5+speed)
  const center=place(null,d.pos,z,r,d.surface,d.v,1+.93*grazing,draft)
  if(!center||speed<1.2)return
  // Impacts at a shallow angle produce a forward fan. Vertical falls
  // scatter radially. Keep the velocity distribution stable across FPS.
  const n=Math.min(s.economy?3:6,Math.ceil(.36*speed+.14*r))
  for(let i=0;i<n;i++){
   const spin=center.phase+2.4*i,u=.5+.5*Math.cos(spin*4.58)
   const a=start+Math.sin(spin)*(3.14-2.19*grazing)
   const dist=r*(1.17+.38*u)+speed*(.34+1.47*u)
   x.set(Math.cos(a),Math.sin(a),0)
   p.copy(d.pos).addScaledVector(x,dist)
   if(d.surface===1&&overEdge(p.x,p.y)>=0)continue
   place(null,p,z,Math.max(.25,r*(.24-.16*u)),d.surface,x,1.09+.63*u,draft)
  }
 }
 function finishTrial(commit){
  for(let i=stains.length-1;i>=0;i--){
   if(!stains[i].draft)continue
   if(commit)stains[i].draft=false
   else stains.splice(i,1)
  }
  if(commit)while(stains.length>limit)retire(false)
  dirty=true
  if(!stains.length)mesh.visible=false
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
 // Transfer wet material only at actual contact. Queue the prints until
 // after compaction, otherwise removing an old speck could skip a source.
 const prints=Array.from({length:3},()=>({pos:new V(),dir:new V()}))
 let queued=0
 function transfer(b,r,wet){
  const at=b.pos
  if(queued===prints.length||wet<.21||r<.61||b.normal.z>.13)return
  const bed=at.z>mattressZ-24&&overEdge(at.x,at.y)<0
  const level=bed?footBed(at.x,at.y):wardFloorZ
  const gap=at.z-level
  if(gap< -Math.min(3.8,1.2+r)||gap>.28+Math.min(1.18,r*.31))return
  const out=prints[queued],surface=bed?1:2
  const dx=at.x-b.printX,dy=at.y-b.printY
  const moved=b.printSurface===surface?Math.hypot(dx,dy):0
  if(b.printSurface===surface&&moved<Math.max(1.07,.82*r))return
  // A large jump means lifted and set down, not a long stroke in air.
  const drag=moved<r*3.4?moved:0
  if(drag)out.dir.set(dx/drag,dy/drag,0)
  else out.dir.copy(b.dir)
  out.pos.set(at.x,at.y,level).addScaledVector(out.dir,-.38*drag)
  out.size=r*(.54+.28*wet)*footSoft(1.9,.2,gap)
  out.aspect=drag?1+Math.min(1.65,.5*drag/out.size):1
  out.surface=surface;out.draft=b.draft
  b.printX=at.x;b.printY=at.y;b.printSurface=surface
  queued++
 }
 function draw(drops,ms){
  if(!dirty&&sleep&&!drops.length&&(!onBody||lastPose===positions.version)&&(!onBed||bedPresent()))return
  queued=0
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
    pos.z=footBed(pos.x,pos.y)
    normal.copy(z)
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
   if(site)transfer(b,r,wet)
   p.copy(pos).addScaledVector(normal,surface===1?.085:.031)
   const material=surface===1?1:b.cloth?.88:surface===2?.68:.47
   stamp(p,normal,b.dir,r,h,b.aspect,wet,fabric?.14:.097,b.phase,material)
  }
  stains.length=count
  for(let i=0;i<queued;i++){
   const b=prints[i]
   place(null,b.pos,z,b.size,b.surface,b.dir,b.aspect,b.draft)
  }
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
    const bed=d.surface===1
    stamp(p,bed?z:d.n,d.v,size,h,1+Math.min(.53,d.v.length()*.29),1,.062,d.mass*100,bed?1.2:.12)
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
  return stains.filter(b=>!b.draft).map(({site,...rest})=>({...rest,data:site?.data}))
 }
 function restore(rows){
  for(const row of rows){
   if(stains.length>=limit)stains.shift()
   const {data,...rest}=row
   stains.push({...rest,site:data?touch.make(data):null})
  }
  dirty=true
 }
 return {mesh,stains,leave,impact,draw,clear,rinse,snapshot,restore,finishTrial,get films(){return stains.length}}
}
