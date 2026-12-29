// The fitted front and the round, free globe have identical latitude
// rings and iris coordinates. The +Y-down orientation is shared with
// the original head scan, including the slight offset of its midline.
function makeEyes(T,skull,face,showDetail){
 const V=T.Vector3,forward=new V(0,0,1),radius=opticalRadius
 const parts=[],absent=face.uniforms.absent.value
 const fit=(x,y)=>.935*(8.5+Math.sqrt(Math.max(8,22.6**2-(Math.abs(x-.46)-8.4)**2-(y-60.5)**2)))
 const keys=['rightEye','leftEye'],names=['右眼','左眼']
 const part=k=>parts[keys.indexOf(k)]
 function form(p,free){
  const {center,axis}=p
  const lon=free?80:56,lat=free?60:40
  const geo=new T.SphereGeometry(1,lon,lat)
  const rot=new T.Quaternion().setFromUnitVectors(forward,axis)
  const pts=geo.attributes.position
  const atlas=new Float32Array(pts.count*3),pole=new Float32Array(pts.count*3),v=new V()
  for(let i=0;i<pts.count;i++){
   v.fromBufferAttribute(pts,i)
   const X=v.x,Y=-v.z,Z=v.y,r=Math.sqrt(Math.max(0,1-Z*Z))*radius
   // Match the shallow 22.6-unit optical surface inside the eyelids.
   // The limbus rolls back into an almost round posterior hemisphere.
   const sag=21.2-Math.sqrt(21.2**2-r*r)
   const crown=.166*Math.exp(-((r/4.26)**2))
   const z=lerp(radius*Z,radius-sag,footSoft(.1,.62,Z))+crown*footSoft(0,.59,Z)
   v.set(X*radius,Y*radius,z).applyQuaternion(rot)
   const x=(v.x+center.x)/.956,y=(v.y+center.y)/.955+52
   v.z=Math.min(v.z,fit(x,y)-center.z-.32)
   atlas[3*i]=x;atlas[3*i+1]=y;atlas[3*i+2]=Z
   if(free){
    const pole=footSoft(-.92,-1,Z)
    const dimple=footSoft(-.985,-1,Z)
    v.set(X*radius,Y*radius,Z*radius+.924*crown*footSoft(0,.75,Z)-.39*pole+.205*dimple).applyQuaternion(rot)
   }
   pts.setXYZ(i,v.x,v.y,v.z)
   v.normalize().toArray(pole,3*i)
  }
  geo.setAttribute('poleDir',new T.BufferAttribute(pole,3))
  geo.setAttribute('polar',new T.BufferAttribute(atlas,3))
  eyeNormals(T,geo)
  geo.computeBoundingBox();geo.computeBoundingSphere()
  return geo
 }
 function material(p,free){
  const m=new T.MeshPhongMaterial({color:0xf5eeee,specular:0x61606c,shininess:166})
  const vars={eyeTint:face.uniforms.eyeTint,pupilTint:face.uniforms.pupilTint,irisSpec:face.uniforms.irisSpec,hitPole:{value:p.channels.location},hitStyle:{value:p.channels.effect},hitCount:{value:0},sideSign:{value:p.side},freeGlobe:{value:+free},source:face.uniforms.source,
   eyeRotation:free?{value:new T.Matrix3()}:face.uniforms.eyeRotation,
   defocus:face.uniforms.defocus,lidGrip:face.uniforms.lidGrip,pinAt:face.uniforms.pinAt,pinLoad:face.uniforms.pinLoad,lidPress:face.uniforms.lidPress,lids:face.uniforms.lids,clenched:face.uniforms.clenched,bruise:{value:0},showDetail}
  m.userData.optics=vars
  m.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,vars)
   shader.vertexShader='attribute vec3 poleDir;varying vec3 impactPole;attribute vec3 polar; varying vec3 eyeUV; varying float meridian;\n'+shader.vertexShader.replace(
    '#include <begin_vertex>','#include <begin_vertex>\n eyeUV=polar; impactPole=poleDir; meridian=6.2831853*uv.x;')
   shader.fragmentShader=globeShader+shader.fragmentShader.replace(
    '#include <map_fragment>','float glass=0.;diffuseColor.rgb*=eyeShade(eyeUV,glass);')
    .replace('#include <lights_phong_fragment>',`
     #include <lights_phong_fragment>
     float rim=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
     material.specularColor=vec3(.038,.036,.043)+vec3(.149,.148,.173)*(glass+.551*rim);
     material.specularShininess=111.+69.*glass;
    `)
  }
  return m
 }
 for(let i=0;i<2;i++){
  const side=i?1:-1,x=.43+side*14.72,y=64.35
  const axis=new V(side*.282,.17,.944).normalize()
  const center=new V(x*.956,(y-52)*.955,fit(x,y)-.525).addScaledVector(axis,-radius)
  const item={channels:ocularChannels(T),key:keys[i],label:names[i],eye:true,index:i,side,axis,center,radius,socket:face.sockets[i],orbitCenter:face.orbitCenters[i],
   x:314+x,y:60+(y-52)*.955,held:false,damage:0}
  const mesh=new T.Mesh(form(item,false),material(item,false))
  mesh.position.copy(center)
  mesh.name=item.label+' · '+item.key
  mesh.receiveShadow=true
  // Lids, wounds and contact all use the welded surface. An interior
  // sphere can never steal a click through the hair or a closed lid.
  mesh.raycast=()=>{}
  skull.add(mesh);item.mesh=mesh;parts.push(item)
 }
 function makeLoose(p){
  // The inspector and a free eye can share immutable vertex data.
  // Their transforms, shading, gaze and ownership remain independent.
  p.round??=form(p,true)
  return new T.Mesh(p.round,material(p,true))
 }
 function style(p,mesh){
  const vars=mesh.material.userData.optics
  vars.bruise.value=p.damage
  vars.hitCount.value=p.channels.count
  opticalRelief(T,mesh,p,!!s.detail)
 }
 function pick(q){
  if(q.globe||q.cranial||q.p!==0||q.back||q.cap||q.hair||q.depthZ<19)return
  const p=parts[+(q.x>314.46)]
  if(!p||outsideBody(p.key)||p.held)return
  const x=Math.abs(q.x-314.46),y=52+(q.y-60)/.955
  const u=clamp((x-15.18)/7.27,-1,1),a=1-u*u,edge=63.82-.76*u
  // Small assisted margin around the visible aperture, also usable
  // when the lid closes for a blink in the middle of a press.
  if(x<7.5||x>22.7||y<edge-2.53*a-1.01||y>edge+5.43*a**.66+1.1)return
  if(q.depthZ>38-.21*x)return
  return p
 }
 // Measure each new surface path along the rim, including the space
 // between two widely sampled points. A single drag contributes once.
 function score(p,m){
  if(m.p!==0||m.cut||m.cap||m.back||m.hair||m.cloth||m.cranial||m.region!==0||
     !m.trace?.length||m.orbits&(1<<p.index))return
  const base=[.54,.38,.653,.24,.815,.486,1.21,1.26][m.i]
  if(m.globe){
   if(m.globe!==p.key)return
   const t=m.trace,A=t[0],B=t.at(-1),v=t[t.length>>1]
   const normal=new V(v[0]-314,v[1]-60,v[2]).normalize()
   const tangent=new V(B[0]-A[0],B[1]-A[1],B[2]-A[2])
   const ux=(Math.abs(normal.y)<.93?new V(0,1,0):new V(0,0,1)).cross(normal).normalize()
   const uy=new V().crossVectors(normal,ux)
   const amount=clamp(v[3]*(m.i===5?1:.88)+.13,0,1)
   return {normal,i:m.i,amount,span:clamp(tangent.length()*.55,2.3,7),
    value:base*amount,angle:Math.atan2(tangent.dot(uy),tangent.dot(ux))}
  }
  if(!base)return
  let best=0,hit
  let a=m.trace[0]
  for(const b of m.trace){
   if(!a||!b){a=b;continue}
   const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2]
   const t=clamp(((p.x-a[0])*dx+(p.y-a[1])*dy*1.28)/(dx*dx+dy*dy*1.28||1),0,1)
   const x=a[0]+t*dx,y=a[1]+t*dy,z=a[2]+t*dz,depth=lerp(a[3],b[3],t)
   a=b
   if(z<18||z>38.5-.21*Math.abs(x-314.46))continue
   const r=Math.hypot((x-p.x)/7.6,(y-p.y)/5.8)
   const reach=m.i===2?2.22:m.i===5?2.03:1.81
   if(r>reach)continue
   const intensity=base*(1-footSoft(.76,reach,r))*footSoft(.11,.96,depth)
   if(intensity>best){
    best=intensity
    const power=clamp(depth*.89+.12,0,1)
    const span=m.i===7?6.3:clamp(Math.hypot(m.trace.at(-1)[0]-m.trace[0][0],m.trace.at(-1)[1]-m.trace[0][1])*.56,2.1,6.5)
    hit={i:m.i,amount:power*(1-footSoft(.68,1.31,r)),span,value:best,x:x-314,y:52+(y-60)/.955,angle:Math.atan2(dy,dx)}
   }
  }
  return hit
 }
 let revision=-1,marks,detail,count=-1
 function measure(p){
  p.damage=0
  const hits=[]
  for(const m of s.marks){
   const h=score(p,m)
   if(!h)continue
   if(h.amount>.033&&!(m.screened&(1<<p.index)))hits.push(h)
   if(h.i!==3)p.damage=Math.min(1,p.damage+h.value)
  }
  const free=s.loose?.[p.key],grip=free?.eyeGrip
  if(grip){
   const q=free.eyeNormal
   const n=Array.isArray(q)&&q.length===3&&q.every(Number.isFinite)?new V().fromArray(q).normalize():p.axis
   hits.push({i:1,amount:grip===12?.44:.76,normal:n.lengthSq()>.99?n:p.axis,span:2.2,angle:grip===12?.27:-.14})
  }
  ocularSamples(T,p,hits)
  p.effects=[...new Set(hits.map(h=>h.i))]
 }
 function impact(additions,loose){
  let report=''
  for(const p of parts){
   if(outsideBody(p.key)||!additions.some(m=>score(p,m)))continue
   measure(p)
   if(p.damage>=1){
    loose.spill(p,p.side)
    report+=p.label
   }
  }
  return report
 }
 function repair(p){
  s.marks=s.marks.filter(m=>m.globe!==p.key)
  for(const m of s.marks)if(score(p,m))m.orbits=(m.orbits||0)|(1<<p.index)
  measure(p)
 }
 function update(inside){
  const refresh=revision!==markRevision||marks!==s.marks||count!==s.marks.length||detail!==s.detail
  detail=s.detail
  revision=markRevision;marks=s.marks;count=s.marks.length
  for(const p of parts){
   const away=!!(p.held||outsideBody(p.key))
   absent.setComponent(p.index,away?1:0)
   p.mesh.visible=!inside&&!away
   if(refresh){
    measure(p)
    style(p,p.mesh)
   }
  }
 }
 // A wet inner rim turns back towards the cornea. It shares the skin's
 // actual leading vertices and stays outside the fixed optical cap.
 const U=68,rows=8,lining=marginSheet(T,skull,'睑缘 · 结膜',U,rows)
 const p=new V(),band={}
 const rims=[lining]
 function poseRim(inside){
  let used=0
  if(!inside&&face.pinCount)for(let k=0;k<4;k++){
   const held=face.lidSources[k],pin=face.pins[k]
   if(!held||pin.y<=.01||face.eyes[held.side]>=.973||
    (held.upper?-held.dy:held.dy)+.36*Math.abs(held.dz)<=.02)continue
   const strip=rims[used++]??=marginSheet(T,skull,'睑缘 · 结膜',U,rows)
   strip.mesh.visible=true
   if(strip.revision===face.eyeRevision&&strip.slot===k)continue
   strip.revision=face.eyeRevision;strip.slot=k
   shapeRim(strip,held,pin)
  }
  for(let k=used;k<rims.length;k++)rims[k].mesh.visible=false
 }
 function shapeRim(lining,held,pin){
  const side=held.side?1:-1,upper=held.upper,empty=absent.getComponent(held.side)
  for(let i=0;i<U;i++){
   const u=(i/(U-1)-.5)*1.937,x=.46+side*(15.18+7.27*u)
   lidSection(band,x,face)
   const y=upper?band.upper:band.lower,rise=upper?1:-1
   const local=1-u*u,stretch=pin.y*local*(.49+.58*Math.exp(-4.2*(u-pin.x)**2))
   const span=Math.min((band.lower-band.upper)*.43,stretch*(upper?.92:1.37))
   if(!face.margin(p,x,y-rise*.056))p.set(.956*x,.955*(y-52),fit(x,y))
   for(let j=0;j<rows;j++){
    const k=i*rows+j,v=j/(rows-1),s=footSoft(.09,.89,v),Y=y+rise*span*v
    const roll=Math.sin(Math.PI*v),height=fit(x,Y)-.39-.85*empty
    const z=lerp(p.z-.09,height,s)+.25*roll*stretch
    lining.position.setXYZ(k,lerp(p.x,.956*x,s),lerp(p.y,.955*(Y-52),s),z)
    const wet=Math.exp(-97*(v-.33)**2)
    const shade=(1-.46*v)*(.84+.14*local+.029*Math.sin(34*u+2*v))
    const tint=upper?.69:1
    lining.color.setXYZ(k,(.53+.16*wet)*tint*shade,(.16+.14*wet)*tint*shade,(.17+.14*wet)*tint*shade)
   }
  }
  lining.update()
 }
 return {parts,part,pick,update,impact,style,makeLoose,repair,lining,rims,poseRim}
}

const globeShader=`
uniform float sideSign,freeGlobe,showDetail,bruise,clenched,defocus;
uniform sampler2D source;
uniform vec2 lids;
uniform mat3 eyeRotation;
varying vec3 eyeUV; varying float meridian;
${opticalShader}
${irisShader}
${lidShader}
vec3 eyeShade(vec3 uvw, out float glass){
 vec2 p=uvw.xy;
 float x=abs(p.x-.46),y=p.y;
 float u=clamp((x-15.18)/7.27,-1.,1.);
 float a=max(0.,1.-u*u);
 float shut=sideSign<0.?lids.x:lids.y;
 vec3 margins=lidMargins(u,a,shut,smoothstep(.14,.77,clenched),sideSign);
 float h=y-margins.x,k=margins.y-y;
 if(freeGlobe<.5&&(shut>=.998||min(h,k)<-.21))discard;
 float v=clamp(uvw.z,-1.,1.);
 float iris;
 vec3 pigment=roseIris(p,sideSign,iris,freeGlobe>.5,max(0.,sideSign<0.?-lidGrip.x:-lidGrip.z));
 iris*=smoothstep(.19,.65,v);
 vec3 sclera=mix(vec3(.59,.486,.524),vec3(.937,.899,.912),smoothstep(.21,.849,v));
 // At grazing angles the sclera turns warm, with very fine vessels
 // that fade out into the limbus. No baked white glint in the iris.
 vec2 w=p-vec2(.43+sideSign*14.72,64.35);
 float theta=freeGlobe>.5?meridian:atan(w.y,w.x+.0001);
 float groove=6.*theta+sin(21.*v+theta)*.22+sin(9.*theta)*.23;
 float thread=1.-smoothstep(.014,.047+fwidth(groove)*.69,abs(sin(groove)));
 float capillary=thread*smoothstep(.12,.46,v)*(1.-smoothstep(.54,.851,v));
 // Branching pigment follows the globe around the rear pole.
 if(freeGlobe>.5&&showDetail>.5){
  float stepV=sin(v*27.+.54*sin(6.*theta));
  float branch=abs(sin(groove*2.+.29*stepV+sin(theta*9.)));
  float net=(1.-smoothstep(.012,.053+fwidth(branch)*.58,branch))*(.27+.24*stepV);
  float rear=(1.-smoothstep(-.81,.51,v));
  capillary+=rear*(thread+net);
  vec3 rearTint=mix(vec3(.549,.335,.386),vec3(.684,.573,.611),smoothstep(-1.,-.17,v));
  sclera=mix(sclera,rearTint,rear);
  // Longitude belongs to the sphere, not the face atlas. Taper the
  // branches before the pole and let them meet an irregular central rim.
  float r=sqrt(max(0.,2.+2.*v))*(1.+.06*sin(theta*3.)+.035*cos(theta*7.));
  float disc=1.-smoothstep(.104,.166,r);
  float rim=smoothstep(.062,.115,r)*(1.-smoothstep(.12,.21,r));
  capillary*=smoothstep(.079,.17,r);
  vec3 core=mix(vec3(.28,.078,.081),vec3(.58,.301,.257),smoothstep(.01,.079,r));
  sclera=mix(sclera,core,disc*(.72+.24*bruise))*(1.-.2*rim);
 }
 sclera*=mix(vec3(1.),vec3(.81,.31,.4),capillary*(.38+.24*bruise)*showDetail);
 sclera=mix(sclera,vec3(.68,.551,.615),.82*(1.-freeGlobe)*(1.-smoothstep(.08,2.5,h)));
 vec3 colour=mix(sclera,pigment,iris);
 glass=.46+.49*iris+.23*exp(-pow(abs(k-.18)*4.8,2.))*(1.-freeGlobe);
 float shade=(1.-.32*exp(-max(0.,h)*1.38))*(1.-.165*exp(-max(0.,k)*2.18));
 colour*=mix(shade,1.,freeGlobe);
 if(bruise>.001&&v>0.)colour.gb*=1.-.234*bruise*showDetail*(1.-iris)*smoothstep(.02,.67,v);
 colour=lensResponse(colour,glass);
 float unfocused=defocus*(1.-freeGlobe)*iris;
 float neutral=dot(colour,vec3(.24,.68,.08));
 colour=mix(colour,vec3(.75*neutral+.086,.65*neutral+.047,.78*neutral+.072),.46*unfocused);
 glass*=1.-.71*unfocused;
 return colour;
}
`
