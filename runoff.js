// A parcel carries fluid volume, momentum and dye. A wet parcel follows
// its triangle's three vertices between downhill transfers. On leaving
// an edge it inherits the motion of that surface, then falls freely.
function makeRunoff(T,patient,touch,root,etch,optics,medium=null){
 const V=T.Vector3,Z=new V(0,0,1),capacity=medium?.capacity||48
 const active=[],spare=[]
 // Different fluids share contact transport, never their reservoirs,
 // reactions, surface films or history.
 const sheet=medium?.sheet||makeWaterSheet(T,root,optics),drops=sheet.mesh
 const origin=new V(),delta=new V(),dir=new V(),target=new V()
 const ray=new T.Raycaster(),hits=[]
 let seed=0,cursor=0,budget=0,merged=0,landings=0,dripped=0
 function clear(){
  for(const d of active){d.site=d.ink=d.feed=null;spare.push(d)}
  active.length=cursor=merged=landings=dripped=0;sheet.clear()
 }
 function rinse(site,r){
  for(const d of active){
   if(!d.acid||d.pos.distanceToSquared(site.pos)>(r+1.8)**2)continue
   d.acid=0
  }
 }
 function mix(a,b){
  const f=b.mass/(a.mass+b.mass)
  a.rgb.lerp(b.rgb,f)
  a.acid=lerp(a.acid,b.acid,f)
  a.alpha=lerp(a.alpha,b.alpha,f);a.mu=lerp(a.mu,b.mu,f)
  a.v.lerp(b.v,f)
  if(!a.site)a.pos.lerp(b.pos,f)
  a.age=lerp(a.age,b.age,f)
  if(a.surface)a.shock=Math.min(1,a.shock+f)
  a.mass+=b.mass
  // Keep a brush or rinse gesture separate from earlier ink history.
  if(a.ink!==b.ink)a.ink=b.ink
  a.feed=b.feed
  merged++
 }
 function emit(site,style,mass,ink,splash=false){
  if(mass<.00005)return
  const d=spare.pop()||{pos:new V(),v:new V(),n:new V(),carry:new V(),step:new V(),mark:new V(),rgb:new T.Color()}
  const mu=d.mu=style.mu
  d.feed=style;d.air=0;d.ink=style.wash?ink:null;d.mass=mass;d.age=d.skip=d.surface=d.shock=0;d.site=site
  d.acid=style.acid?1:0
  d.rgb.set(style.wash?'#99d8e4':style.color)
  d.alpha=.01*style.opacity
  d.pos.copy(site.pos);d.mark.copy(d.pos);d.n.copy(site.normal)
  d.step.setScalar(0);d.carry.setScalar(0)
  const a=++seed*2.39996
  d.v.set(Math.sin(a),Math.cos(a),0).projectOnPlane(d.n).multiplyScalar((.67-.47*mu)*(splash?1.57:1))
  if(style.jet)d.v.multiplyScalar(splash?1.52:1.32)
  if(!splash){
   // A stable inlet feeds one downhill sheet. Momentum radiates
   // laterally only where the tangent is close to horizontal.
   const slope=dir.set(0,0,-1).projectOnPlane(d.n)
   if(slope.lengthSq()>.029)d.v.multiplyScalar(.22).addScaledVector(slope,.58-.41*mu)
   if(style.direction){
    dir.copy(style.direction).projectOnPlane(d.n)
    d.v.addScaledVector(dir,(style.jet?1.57:.51)*(1-.62*mu))
   }
   d.shock=(style.jet?1:.6)*(1-.63*mu)
   sheet.leave(d)
  }
  if(splash){
   d.site=null;d.skip=1.5
   d.pos.addScaledVector(d.n,.26)
   d.v.addScaledVector(d.n,(style.jet?1.63:1.06)-.66*mu)
   if(style.direction)d.v.addScaledVector(dir.copy(style.direction).projectOnPlane(d.n),style.jet?1.36:.23)
  }
  if(active.length>=capacity+(style.draft?medium?.reserve||0:0)){
   // Preserve nearby volume even at the particle budget. A remote, dry
   // trace can be retired without evicting a new stream or falling bead.
   let k=-1,r=-Infinity
   for(let i=0;i<active.length;i++){
    const b=active[i]
    if(!b.mass){k=i;break}
    if(style.draft&&!b.feed?.draft)continue
    if(!splash&&!!style.draft===!!b.feed?.draft&&b.site&&b.pos.distanceToSquared(d.pos)<6&&b.n.dot(d.n)>.6){
     mix(b,d);d.site=d.ink=d.feed=null;spare.push(d);return
    }
    const f=b.age*(b.surface?1.3:1)/(b.mass+.05)
    if(f>r){k=i;r=f}
   }
   if(k<0){d.site=d.ink=d.feed=null;spare.push(d);return}
   const old=active[k]
   old.site=old.ink=old.feed=null;spare.push(old);active[k]=d
  }else active.push(d)
  return d
 }
 function fall(d){
  if(d.site&&d.site.ok)sheet.leave(d)
  d.site=null;d.surface=0;d.skip=1.1;d.air=0
  d.pos.addScaledVector(d.n,.16)
  d.v.add(d.carry).clampLength(0,5.1)
  d.step.setScalar(0);dripped++
 }
 function stamp(d,current,q){
  if(d.acid>.06&&d.site)etch?.wet(d.site,Math.min(.085,d.mass)*d.acid*.54,Math.cbrt(d.mass)*5.4)
  if(d.feed?.wash&&d.site)etch?.neutralize(d.site,Math.cbrt(d.mass)*3.9)
  if(d.ink?.wash&&current?.ink===d.ink&&q?.anchor){
   const r=clamp(Math.cbrt(d.mass)*2.65,.48,3.8)
   if(d.pos.distanceToSquared(d.mark)<r*r*.51||current.hit&&d.pos.distanceToSquared(current.hit.pos)<Math.max(0,current.flow*.39-r)**2)return
   patient.ink.strokeAt(q,r,false,true)
   d.mark.copy(d.pos)
  }
 }
 function attached(d,dt,current){
  const site=d.site
  d.shock*=Math.exp(-dt/(5+5*d.mu))
  if(site.data.loose&&s.loose?.[site.data.loose]?.gone||!touch.read(site)||site.chain?.gone){fall(d);return}
  const n=d.n.copy(site.normal),v=d.v
  delta.subVectors(site.pos,d.pos)
  d.carry.lerp(delta.multiplyScalar(1/dt),.53)
  d.pos.copy(site.pos)
  // Capillary adhesion can carry a small bead farther around an
  // underside. A larger load or abrupt movement breaks the contact.
  if(d.carry.lengthSq()>17||n.z<-.14-.41*d.mu-.19/(1+9*d.mass)){fall(d);return}
  const mu=d.mu
  v.projectOnPlane(n)
  const slope=Math.max(0,1-n.z*n.z)
  if(slope>.0018+mu*.009){
   dir.copy(Z).projectOnPlane(n)
   v.addScaledVector(dir,-(.24-.154*mu)*dt)
  }
  v.multiplyScalar(Math.exp(-(.124+.31*mu)*dt)).clampLength(0,1.95-1.52*mu)
  d.step.addScaledVector(v,dt).projectOnPlane(n).clampLength(0,2.9)
  if(!budget||d.step.lengthSq()<.23)return
  // A short tangent prediction followed by nearest-triangle projection
  // handles UV seams and real folds. Don't jump between adjacent limbs.
  budget--
  target.copy(d.pos).add(d.step)
  const region=site.data.region
  const q=!site.knit&&touch.closest(target,1.79,region==null?null:id=>id===region)
  const next=site.knit?touch.followKnit(site,target):q&&touch.contact(q)
  if(!next||next.chain?.gone||next.normal.dot(n)<.24||
    dir.subVectors(next.pos,d.pos).dot(d.step)<.09*d.step.lengthSq()){
   fall(d);return
  }
  if(next.pos.z>d.pos.z+.14+.28*v.lengthSq()){
   v.multiplyScalar(.15);d.step.setScalar(0);return
  }
  d.site=next;d.step.setScalar(0)
  d.n.copy(next.normal);d.pos.copy(next.pos);sheet.leave(d)
  stamp(d,current,q)
 }
 function airborne(d,dt,current){
  const {pos,v}=d
  origin.copy(pos);d.air+=dt
  v.z=Math.max(-11.2,v.z-.526*dt)
  pos.addScaledVector(v,dt)
  d.skip-=dt
  // Swept rays prevent a fast drop from tunnelling through a finger.
  // Probe at most a few actual triangles per frame via the shared bins.
  if(budget&&d.skip<=0&&pos.z>=wardFloorZ){
   budget--
   delta.subVectors(pos,origin)
   ray.far=delta.length()+.18
   delta.y*=-1
   ray.set(target.copy(origin).setY(-origin.y),delta.normalize())
   hits.length=0;patient.mesh.raycast(ray,hits)
   if(hits.length){
    const h=hits[0],pick=patient.mesh.userData.pick(h)
    const q=pick&&{...pick,world:h.point,owner:patient.mesh}
    const site=q&&touch.contact(q)
    if(site&&!site.chain?.gone&&site.normal.dot(v)<0){
     d.site=site;d.n.copy(site.normal);pos.copy(site.pos)
     v.projectOnPlane(d.n).multiplyScalar(.64-.4*d.mu)
     d.carry.setScalar(0);d.shock=1-.63*d.mu;landings++;sheet.leave(d)
     stamp(d,current,q);return
    }
   }
  }
  // Resolve the bed at its actual stitched height and permit runoff
  // over its edge. Below the mattress only room supports can catch it.
  const bed=bedPresent()&&overEdge(pos.x,pos.y)<0?footBed(pos.x,pos.y):-Infinity
  if(pos.z<=wardFloorZ||pos.z<=bed&&origin.z>=bed-.74){
   d.surface=pos.z<=wardFloorZ?2:1;d.shock=1
   pos.z=d.surface===2?wardFloorZ:bed
   sheet.impact?.(d,Math.max(0,-v.z))
   v.z=0;v.multiplyScalar(.44-.32*d.mu)
   d.n.copy(Z);d.carry.setScalar(0);landings++
  }
 }
 function settled(d,dt){
  const p=d.pos,v=d.v
  d.shock*=Math.exp(-dt/(9+8*d.mu))
  if(d.surface===1){
   if(!bedPresent()||overEdge(p.x,p.y)>0){fall(d);return}
   p.z=footBed(p.x,p.y)
   const gx=footBed(p.x+1,p.y)-footBed(p.x-1,p.y),gy=footBed(p.x,p.y+1)-footBed(p.x,p.y-1)
   d.n.set(-gx,-gy,2).normalize()
   v.addScaledVector(d.n,(.09-.062*d.mu)*dt);v.z=0
  }
  v.multiplyScalar(Math.exp(-(.31+.5*d.mu)*dt))
  p.addScaledVector(v,dt)
 }
 function coalesce(){
  for(let i=0;i<active.length;i++){
   const a=active[i]
   if(!a.site&&!a.surface||!a.mass)continue
   for(let j=i+1;j<active.length;j++){
    const b=active[j]
    if(!b.mass||a.surface!==b.surface||!!a.site!==!!b.site||!!a.feed?.draft!==!!b.feed?.draft)continue
    if(a.site&&(a.site.data.region!==b.site.data.region||a.site.data.loose!==b.site.data.loose))continue
    const r2=a.pos.distanceToSquared(b.pos)
    if(r2>196||a.n.dot(b.n)<.72)continue
    const overlap=(a.radius+b.radius)*(a.surface?.78:.54)
    if(r2>overlap*overlap)continue
    // Excess head generates pressure along the local tangent. Share
    // the impulse by mass so overlapping fronts push one another apart.
    if(a.mass+b.mass>(a.surface?4.1:.17+.12*a.mu)){
     dir.subVectors(b.pos,a.pos).projectOnPlane(a.n)
     if(dir.lengthSq()<.001)dir.set(Math.cos(j),Math.sin(j),0).projectOnPlane(a.n)
     const force=(.31-.21*(a.mu+b.mu)*.5)*(1-Math.sqrt(r2)/overlap)
     dir.normalize().multiplyScalar(force/(a.mass+b.mass))
     b.v.addScaledVector(dir,a.mass);a.v.addScaledVector(dir,-b.mass)
    }else{mix(a,b);b.mass=0}
   }
  }
 }
 function update(ms,current){
  if(!active.length&&!sheet.films)return
  const dt=clamp(ms*.06,.06,4.3)
  const queries=medium?.queries?.()??(s.economy?4:7)
  budget=queries
  // Rotate the first query so long pours do not starve slow parcels.
  for(let j=0;j<active.length;j++){
   const d=active[(cursor+j)%active.length]
   if(!d.mass)continue
   d.age+=ms;d.acid=Math.max(0,d.acid-ms*.00042)
   if(d.site)attached(d,dt,current)
   else if(d.surface)settled(d,dt)
   else airborne(d,dt,current)
   d.radius=Math.cbrt(d.mass)*(d.surface?8.1:d.site?4.7:2.35)
  }
  cursor+=queries
  if(active.length>1)coalesce()
  let k=0
  for(const d of active){
   const fade=1-footSoft(5,12,d.age/((1000+830*d.mu)*(medium?.life||1)))
   if(!fade||!d.mass||!Number.isFinite(d.pos.lengthSq())){
    d.site=d.ink=d.feed=null;spare.push(d);continue
   }
   d.fade=fade
   d.radius=Math.cbrt(d.mass)*(d.surface?8.1:d.site?4.7:2.35)
   active[k++]=d
  }
  active.length=k
  sheet.draw(active,ms,touch)
 }
 return {drops,sheet,active,emit,rinse,update,clear,get merged(){return merged},get dripped(){return dripped},get landings(){return landings}}
}

// Share a small GPU-only copy of the already lit background between
// all visible liquids. No second scene traversal or CPU pixel read.
// Outside the copied area and in power saver, use direct transmission.
function makeWaterOptics(T,camera){
 const size=256,color=new T.FramebufferTexture(size,size)
 color.minFilter=color.magFilter=T.LinearFilter
 const coord=new T.Vector2(),viewport=new T.Vector4(),center=new T.Vector3()
 const screen=new T.Vector3(),box=new T.Vector3(),uniforms={waterView:{value:color},waterArea:{value:box}}
 let frame=-1,aimed=false
 function focus(p){
  aimed=!!p
  if(p)center.set(p.x,-p.y,p.z)
 }
 function capture(renderer,scene,cam){
  if(cam!==camera||s.economy||!aimed||!renderer.copyFramebufferToTexture||renderer.getRenderTarget()){
   box.z=0;frame=-1;return
  }
  const serial=renderer.info.render.frame
  if(frame===serial)return
  frame=serial;box.z=0
  const v=renderer.getCurrentViewport(viewport)
  if(v.z<size||v.w<size)return
  const p=screen.copy(center).project(camera)
  if(Math.abs(p.x)>1.33||Math.abs(p.y)>1.33||Math.abs(p.z)>1)return
  coord.set(Math.round(v.x+clamp((1+p.x)*v.z*.5-size*.5,0,v.z-size)),
   Math.round(v.y+clamp((1+p.y)*v.w*.5-size*.5,0,v.w-size)))
  renderer.copyFramebufferToTexture(coord,color)
  box.set(coord.x,coord.y,1/size)
 }
 return {focus,capture,uniforms}
}
function waterMaterial(T,film=false,optics=null){
 const mat=new T.MeshPhongMaterial({color:0xffffff,specular:0x9aadb8,shininess:118,
  transparent:true,depthWrite:false,vertexColors:film,side:T.FrontSide})
 mat.customProgramCacheKey=()=>'water-'+Number(film)+'-'+Number(!!optics)
 mat.onBeforeCompile=h=>{
  if(optics){
   Object.assign(h.uniforms,optics.uniforms)
   h.fragmentShader='uniform sampler2D waterView; uniform vec3 waterArea;\n'+h.fragmentShader
  }
  if(film){
   h.vertexShader='attribute float wetLevel; varying float vWetLevel;\n'+h.vertexShader.replace(
    '#include <begin_vertex>','#include <begin_vertex>\n vWetLevel=wetLevel;')
   h.fragmentShader='varying float vWetLevel;\n'+h.fragmentShader
  }
  h.fragmentShader=h.fragmentShader.replace('#include <opaque_fragment>',`
   vec3 look=normalize(vViewPosition);
   float fresnel=pow(max(0.,1.-abs(dot(look,normal))),3.);
   vec3 r=reflect(-look,normal);
   float strip=pow(max(0.,1.-abs(dot(r,vec3(.302,.949,.09))-.42)),29.);
   strip+=.68*pow(max(0.,1.-abs(dot(r,vec3(.761,-.42,.49))+.18)),48.);
   float reflection=.041+.48*fresnel+.33*strip;
   vec3 light=vec3(.77,.91,1.);
   vec3 base=outgoingLight*.56+diffuseColor.rgb*.27;
   float transmitted=0.;
   ${optics?`
    if(waterArea.z>0.){
     vec2 uv=(gl_FragCoord.xy-waterArea.xy)*waterArea.z;
     vec2 side=min(uv,1.-uv);
     float edge=smoothstep(.015,.115,min(side.x,side.y));
     vec2 displacement=normal.xy*waterArea.z*${film?'(1.53+3.48*vWetLevel)':'6.2'};
     vec3 behind=texture2D(waterView,clamp(uv-displacement,0.,1.)).rgb;
     vec3 transmittance=mix(vec3(1.),sqrt(diffuseColor.rgb),.71);
     transmitted=edge*(1.-.78*fresnel);
     base=mix(base,behind*behind*transmittance+.16*diffuseColor.rgb,.71*transmitted);
    }
   `:''}
   outgoingLight=mix(base,light,reflection);
   outgoingLight+=vec3(.37,.48,.56)*strip;
   diffuseColor.a*=min(1.,.61+.58*fresnel+.5*strip+.21*transmitted);
   ${film?`
    // Resolve a sharp meniscus from interpolated mass, rather than
    // fading an entire puddle into the background like a spray decal.
    float rimAA=clamp(.56*fwidth(vWetLevel),.01,.082);
    float cover=smoothstep(.14-rimAA,.14+rimAA,vWetLevel);
    if(cover<.003)discard;
    float band=1.-smoothstep(.146,.209+rimAA,vWetLevel);
    float gloss=(1.-smoothstep(.051,.084+rimAA,abs(vWetLevel-.239)));
    float glint=smoothstep(-.37,.28,dot(normal,normalize(vec3(.65,.58,.14))));
    outgoingLight*=1.-.31*band;
    outgoingLight+=light*gloss*(.025+.29*glint);
    diffuseColor.a*=cover;
   `:`
    float gleam=pow(max(0.,1.-abs(dot(r,vec3(.43,-.53,.73))-.42)),14.);
    outgoingLight+=vec3(.61,.79,.86)*gleam;
   `}
   #include <opaque_fragment>`)
 }
 return mat
}
// Reconstruct a continuous surface over the moving mass samples. Each
// chart is aligned to the receiving surface. It blends overlapping
// kernels first and emits one height, normal and colour at each point,
// so converging rivulets do not stack translucent sphere silhouettes.
function makeWaterSheet(T,root,optics){
 const V=T.Vector3,limit=14336,geo=new T.BufferGeometry()
 function buffer(name,n){
  const a=new T.BufferAttribute(new Float32Array(limit*n),n).setUsage(T.DynamicDrawUsage)
  geo.setAttribute(name,a)
  return a
 }
 const P=buffer('position',3),N=buffer('normal',3),C=buffer('color',4),D=buffer('wetLevel',1)
 const F=new T.BufferAttribute(new Uint16Array(6*limit),1).setUsage(T.DynamicDrawUsage)
 geo.setIndex(F);geo.setDrawRange(0,0)
 const mesh=new T.Mesh(geo,waterMaterial(T,true,optics))
 if(optics)mesh.onBeforeRender=optics.capture
 mesh.name='溶液 · 连续液膜与溢流'
 mesh.count=0;mesh.visible=false;mesh.frustumCulled=false;mesh.raycast=()=>{};mesh.renderOrder=18
 root.add(mesh)
 const X=new V(1,0,0),Y=new V(0,1,0),Z=new V(0,0,1)
 const up=new V(),right=new V(),front=new V(),v=new V(),o=new V(),edge=new V()
 const dir=new V(),across=new V(),slope=new V(),center=new V()
 const cells=33*33
 const field=new Float32Array(cells*7),height=new Float32Array(cells)
 const wave=new Float32Array(cells)
 const nodes=[],groups=[],trail=[],recycle=[]
 let used=0,written=0,charts=0,nodesUsed=0,time=0,filaments=0
 function clear(){
  while(trail.length){const p=trail.pop();p.site=null;recycle.push(p)}
  mesh.count=0;mesh.visible=false;geo.setDrawRange(0,0)
  charts=nodesUsed=filaments=0
 }
 // These are remnants of a moving wet front, with no independent
 // mass. Keep them on the original triangle and drain them quickly
 // after the supply stops. Reuse the same patch for repeated flow.
 function leave(d){
  if(!d.site||d.mass<.001)return
  let p
  for(let i=trail.length-1;i>=0;i--){
   const r=trail[i]
   if(r.site.data.region===d.site.data.region&&r.site.pos.distanceToSquared(d.pos)<1.65&&r.site.normal.dot(d.n)>.65){p=r;break}
  }
  const radius=clamp(Math.cbrt(d.mass)*4.7,1.33,3.25)
  if(!p){
   p=trail.length>=84?trail.shift():recycle.pop()||{color:new T.Color(),v:new V()}
   trail.push(p);p.color.copy(d.rgb);p.radius=radius
  }else{p.color.lerp(d.rgb,.37);p.radius=lerp(p.radius,radius,.33)}
  p.site=d.site;p.duration=510+1190*d.mu;p.time=0;p.alpha=d.alpha
  p.v.copy(d.v)
 }
 function record(pos,n,v,r,h,alpha,color,surface,region,shock=0){
  if(r<.075||alpha<.001)return
  const p=nodes[nodesUsed]??={}
  nodesUsed++
  p.pos=pos;p.n=n;p.v=v;p.r=r;p.h=h;p.alpha=alpha;p.color=color
  p.surface=surface;p.region=region;p.shock=shock
  // Adjacent charts also meet on a rounded side. Split before the
  // opposite face can project through the original contact surface.
  let g
  for(let i=0;i<charts;i++){
   const q=groups[i]
   if(q.surface!==surface||q.region!==region||q.up.dot(n)<.42)continue
   if(q.mid.distanceToSquared(pos)>q.span*q.span)continue
   if(Math.abs(vect(pos,q.mid,q.up))>12)continue
   g=q;break
  }
  if(!g){
   g=groups[charts]??={rows:[],mid:new V(),up:new V()}
   charts++
   g.rows.length=0;g.surface=surface;g.region=region
   g.mid.copy(pos);g.up.copy(surface?Z:n);g.span=surface?34:19
  }
  g.rows.push(p)
 }
 function vect(p,q,n){return (p.x-q.x)*n.x+(p.y-q.y)*n.y+(p.z-q.z)*n.z}
 function quad(i,j,k,l){
  const f=F.array
  f[written++]=i;f[written++]=j;f[written++]=k
  f[written++]=j;f[written++]=l;f[written++]=k
 }
 function surface(g,remaining){
  const {rows,mid}=g
  up.copy(g.up)
  right.copy(Math.abs(up.x)<.81?X:Y).projectOnPlane(up).normalize()
  front.crossVectors(up,right)
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity,average=0
  for(const p of rows){
   const speed=p.v.length(),stretch=1+Math.min(1.13,speed*.69)
   p.x=vect(p.pos,mid,right);p.y=vect(p.pos,mid,front);p.z=vect(p.pos,mid,up)
   p.sx=-p.n.dot(right)/p.n.dot(up);p.sy=-p.n.dot(front)/p.n.dot(up)
   const a=p.v.dot(right),b=p.v.dot(front),l=Math.sqrt(a*a+b*b)
   p.dx=l>.001?a/l:1;p.dy=l>.001?b/l:0
   const w=p.r*stretch,h=p.r/Math.sqrt(stretch)
   p.u=1/(w*w);p.vv=1/(h*h)
   const rx=p.rx=Math.sqrt((w*p.dx)**2+(h*p.dy)**2)*1.14
   const ry=p.ry=Math.sqrt((w*p.dy)**2+(h*p.dx)**2)*1.14
   x0=Math.min(x0,p.x-rx);x1=Math.max(x1,p.x+rx)
   y0=Math.min(y0,p.y-ry);y1=Math.max(y1,p.y+ry)
   average+=p.r
  }
  const step=clamp(average/rows.length*(g.surface?.122:.22),.39,1.66)
  // Reserve at least one coarse grid for every disconnected patch.
  // Small isolated pours should not disappear when another pool grows.
  const max=Math.min(33,Math.floor(Math.sqrt((limit-used)/remaining)))
  const cols=clamp(Math.ceil((x1-x0)/step)+1,8,max),lines=clamp(Math.ceil((y1-y0)/step)+1,8,max)
  const dx=(x1-x0)/(cols-1),dy=(y1-y0)/(lines-1)
  const total=cols*lines
  field.fill(0,0,7*total);wave.fill(0,0,total)
  for(const p of rows){
   const a=Math.max(0,Math.floor((p.x-p.rx-x0)/dx)),b=Math.min(cols-1,Math.ceil((p.x+p.rx-x0)/dx))
   const c=Math.max(0,Math.floor((p.y-p.ry-y0)/dy)),d=Math.min(lines-1,Math.ceil((p.y+p.ry-y0)/dy))
   for(let j=c;j<=d;j++)for(let i=a;i<=b;i++){
    const x=x0+i*dx-p.x,y=y0+j*dy-p.y
    const u=x*p.dx+y*p.dy,w=y*p.dx-x*p.dy
    let k=1-u*u*p.u-w*w*p.vv
    if(g.surface)k+=.088*Math.sin(p.pos.x*.47+x*.51)*Math.cos(p.pos.y*.86+y*.94)
    if(k<=0)continue
    const f=7*(j*cols+i),q=k*k
    field[f]+=q
    field[f+1]+=q*(p.z+x*p.sx+y*p.sy)
    field[f+2]+=q*p.h
    // Impact spreads out from each arrival. The rim runs ahead of
    // the mass peak, losing energy faster on a thin residual film.
    if(p.shock>.024){
     const rho=1-k,front=.13+.7*(1-p.shock)
     const wavelet=1-Math.min(1,Math.abs(rho-front)*4.9)
     wave[j*cols+i]+=q*p.h*p.shock*(1.29*wavelet-.41*(1-rho))
    }
    field[f+3]+=q*p.alpha
    field[f+4]+=q*p.color.r;field[f+5]+=q*p.color.g;field[f+6]+=q*p.color.b
   }
  }
  const start=used
  for(let j=0,l=0;j<lines;j++)for(let i=0;i<cols;i++,l++){
   const x=x0+i*dx,y=y0+j*dy,f=l*7,w=field[f],k=1/(w||1)
   let z=field[f+1]*k
   if(!w){
    // Avoid a wall at a dry cell where the normal has changed rapidly.
    for(const d of [-1,1,-cols,cols])if(field[f+7*d]>0&&l+d<total){
     z=field[f+7*d+1]/field[f+7*d];break
    }
   }
   v.copy(mid).addScaledVector(right,x).addScaledVector(front,y)
   const wet=footSoft(.00001,.003,w)
   if(g.surface===1)z=footBed(v.x,v.y)-mid.z
   const ripple=wave[l]*k+.021*Math.sin(1.36*x+.9*y-time*.013)*Math.sin(y*.85+time*.005)
   const h=height[l]=z+.064+(1-1/(1+6*w))*(field[f+2]*k+ripple)
   v.addScaledVector(up,h)
   P.setXYZ(used,v.x,v.y,v.z)
   D.setX(used,Math.min(1,Math.sqrt(w)))
   const alpha=g.surface===1&&overEdge(v.x,v.y)>.05?0:field[f+3]*k*wet
   C.setXYZW(used,field[f+4]*k,field[f+5]*k,field[f+6]*k,alpha)
   used++
  }
  for(let j=0,l=0;j<lines;j++)for(let i=0;i<cols;i++,l++){
   const idx=start+l
   const nx=(height[i?l-1:l]-height[i+1<cols?l+1:l])/(2*dx)
   const ny=(height[j?l-cols:l]-height[j+1<lines?l+cols:l])/(2*dy)
   v.copy(up).addScaledVector(right,nx).addScaledVector(front,ny).normalize()
   N.setXYZ(idx,v.x,v.y,v.z)
   if(i+1<cols&&j+1<lines&&(C.getW(idx)||C.getW(idx+1)||C.getW(idx+cols)||C.getW(idx+cols+1)))
    quad(idx,idx+1,idx+cols,idx+cols+1)
  }
 }
 // Follow instantaneous ballistic tangents upstream, narrowing the
 // column as it accelerates. Connect compatible samples in flight;
 // a break in supply leaves a narrowing neck and a rounded end.
 function strand(d,active){
  const speed=d.v.length(),r=clamp(Math.cbrt(d.mass)*1.72,.16,1.7)
  if(speed<.01||used+63>=limit)return
  dir.copy(d.v).normalize()
  let source=null,reach=Math.min(14+10*d.mu,speed*(4.1+1.2*d.mu))+1
  for(const b of active){
   if(b===d||!b.mass||b.surface||d.feed!==b.feed||b.age>=d.age)continue
   v.subVectors(d.pos,b.pos)
   const length=v.length()
   if(length<.16||length>=reach||v.dot(dir)<length*.86)continue
   if(b.site&&b.n.z>.2||v.cross(dir).length()>3.6)continue
   source=b;reach=length
  }
  const count=7,segments=source?6:8
  const span=Math.min(d.air,2.45+.66*d.mu,13/Math.max(.1,speed))
  const end=d.pos
  if(source)o.copy(source.pos)
  else o.copy(end).addScaledVector(d.v,-span).addScaledVector(Z,-.263*span*span)
  if(o.distanceToSquared(end)<r*r)o.copy(end).addScaledVector(dir,-r)
  slope.subVectors(end,o).normalize()
  across.crossVectors(Math.abs(slope.x)<.8?X:Y,slope).normalize()
  edge.crossVectors(slope,across)
  const base=used
  for(let j=0;j<=segments;j++){
   const u=j/segments
   center.lerpVectors(o,end,u)
   center.z+=u*(1-u)*Math.min(1.3,reach*.08)
   const pinch=source?.73+.22*Math.cos(2*Math.PI*u):(.04+.95*footSoft(0,.86,u))
   const width=r*pinch*(1-.73*footSoft(.86,1,u))
   for(let k=0;k<count;k++){
    const angle=k*(2*Math.PI/count)
    v.copy(across).multiplyScalar(Math.cos(angle)).addScaledVector(edge,Math.sin(angle))
    P.setXYZ(used,center.x+width*v.x,center.y+width*v.y,center.z+width*v.z)
    D.setX(used,1)
    if(j===segments)v.addScaledVector(dir,1.5).normalize()
    N.setXYZ(used,v.x,v.y,v.z)
    C.setXYZW(used,d.rgb.r,d.rgb.g,d.rgb.b,d.alpha*d.fade*(source?1:footSoft(0,.34,u)))
    if(j){
     const next=base+j*count+(k+1)%count
     quad(used-count,next-count,used,next)
    }
    used++
   }
  }
  filaments++
 }
 function draw(active,ms,touch){
  time+=ms;used=written=charts=nodesUsed=filaments=0
  let left=0
  for(const p of trail){
   p.time+=ms
   const f=1-footSoft(.06,1,p.time/p.duration)
   if(!f||!touch.read(p.site)||p.site.chain?.gone){p.site=null;recycle.push(p);continue}
   const {site}=p
   record(site.pos,site.normal,p.v,p.radius*(.72+.28*f),.2*f,p.alpha*f*.79,p.color,0,site.data.region)
   trail[left++]=p
  }
  trail.length=left
  for(const d of active){
   if(!d.surface&&!d.site){strand(d,active);continue}
   const splash=d.shock,settled=!!d.surface
   const r=d.radius*Math.sqrt(d.fade)*(settled?(.69+.53*footSoft(0,1,1-splash)):1)
   const h=clamp(r*(settled?.083:.21)+.16*d.mu,.15,1.32)*(1+.47*splash)
   record(d.pos,d.n,d.v,r,h,d.alpha*d.fade,d.rgb,d.surface,d.site?.data.region,splash)
  }
  for(let j=0;j<charts;j++)surface(groups[j],charts-j)
  mesh.count=active.length;mesh.visible=written>0
  geo.setDrawRange(0,written)
  if(written)for(const a of [P,N,C,D,F]){
   a.clearUpdateRanges();a.addUpdateRange(0,a===F?written:used*a.itemSize)
   a.needsUpdate=true
  }
 }
 return {mesh,draw,clear,leave,get films(){return trail.length},get charts(){return charts},
  get filaments(){return filaments},get vertices(){return used}}
}
