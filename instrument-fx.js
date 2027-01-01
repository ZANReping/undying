// Instrument pass belongs to the ward only. It never enters the portrait,
// isolated model viewer, shadow casters of the patient, or ray targets.
function makeInstrumentFX(T,scene,patient,camera){
 const kit=makeInstruments(T),rack=new T.Group(),local=new T.Group()
 const contact=new T.Vector3(),forward=new T.Vector3(),right=new T.Vector3(),up=new T.Vector3()
 const lamp=new T.PointLight(0xffb063,0,105,2)
 scene.add(rack,lamp);rack.add(local);rack.visible=false
 const time={value:0},power={value:0},cold={value:0},length={value:0}
 // The scrolling flame used to evaluate sixteen floating-point hashes
 // per fragment. A tiny repeatable value field moves interpolation to
 // the texture unit. Allocate it only when the first jet is displayed.
 const turbulence={value:null}
 function makeNoise(){
  const data=new Uint8Array(128*128*4)
  let seed=18321
  for(let i=0;i<data.length;i+=4){
   seed=(Math.imul(seed,1664525)+1013904223)>>>0
   data[i]=seed>>>24;data[i+3]=255
  }
  const map=new T.DataTexture(data,128,128,T.RGBAFormat)
  map.magFilter=map.minFilter=T.LinearFilter
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.generateMipmaps=false;map.needsUpdate=true
  return map
 }
 const plume=new T.Mesh(new T.CylinderGeometry(1,1,1,24,27,true),new T.ShaderMaterial({
  side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true,
  uniforms:{clock:time,drive:power,cold,reach:length,turbulence},
  vertexShader:`
   uniform float clock,drive,cold,reach;
   varying vec2 surface;
   varying vec3 viewRay,sideNormal;
   void main(){
    surface=uv;
    float u=uv.y,k=1.-u;
    float width=mix(4.6+6.5*k+1.2*sin(9.*k-clock*11.),1.+10.*k,cold);
    float wave=sin(9.*k-clock*8.)+sin(18.*k-clock*13.);
    float radius=width*(.76+.24*drive)*(.94+.09*wave*k+.073*sin(25.132741*uv.x+clock*9.+25.*k));
    vec3 p=vec3(u*reach,(position.x*radius+wave*k*1.26),(position.z*radius));
    vec4 v=modelViewMatrix*vec4(p,1.);
    viewRay=-v.xyz;
    sideNormal=normalMatrix*vec3(0.,normal.x,normal.z);
    gl_Position=projectionMatrix*v;
   }`,
  fragmentShader:`
   varying vec2 surface;
   varying vec3 viewRay,sideNormal;
   uniform float clock,drive,cold;
   uniform sampler2D turbulence;
   float fnoise(vec2 p){
    vec2 a=fract(p);
    return texture2D(turbulence,(floor(p)+.5+a*a*(3.-2.*a))/128.).r;
   }
   void main(){
    float k=1.-surface.y;
    vec2 p=vec2(9.*surface.x,3.43*k-clock*4.36);
    float w=fnoise(p+.75*fnoise(1.6*p))*.61+.26*fnoise(p*2.8+1.4)+.13*fnoise(6.9*p-.7);
    float facing=abs(dot(normalize(viewRay),normalize(sideNormal)));
    float hot=clamp(w+.55*facing-.23*k,0.,1.);
    float a=smoothstep(.24,.78,hot)*(1.-smoothstep(.68,1.22,k-.26*w))*
     smoothstep(.018,.84,facing)*(.46+.53*drive);
    vec3 fire=mix(vec3(1.,.053,.001),vec3(1.,.44,.024),smoothstep(.25,.83,hot));
    fire=mix(fire,vec3(1.,.92,.46),smoothstep(.78,.978,hot));
    fire=mix(vec3(.247,.69,1.),fire,smoothstep(.02,.24,k+w*.06));
    vec3 tone=mix(fire,vec3(.53,.85,.92)+.067*w,cold);
    gl_FragColor=vec4(tone,a*mix(1.,.53,cold));
    #include <colorspace_fragment>
   }`
 }))
 plume.frustumCulled=false;plume.renderOrder=34;local.add(plume)
 const arcData=new Float32Array(3*3*20)
 const line=new T.BufferGeometry()
 line.setAttribute('position',new T.BufferAttribute(arcData,3).setUsage(T.DynamicDrawUsage))
 const arc=new T.LineSegments(line,new T.LineBasicMaterial({color:0xb6efff,transparent:true,depthWrite:false}))
 arc.frustumCulled=false;arc.renderOrder=36;local.add(arc)
 function spark(t){
  let n=0
  for(let branch=-1;branch<=1;branch++){
   let a=[1.56,5.67*(branch===1?1:-1),0]
   for(let j=1;j<=10;j++){
    const f=j/10,k=Math.sin(f*Math.PI),angle=Math.floor(t/29)*7.53+21*j+branch*34.74
    const b=[1.56*(1-f)+k*Math.sin(angle)*1.34,
     branch===0?5.68*(2*f-1)+k*.69*Math.cos(angle):5.68*branch*(1-f)+k*.88*Math.cos(angle),
     k*(.31+1.79*Math.sin(angle*1.75))]
    arcData.set(a,n);arcData.set(b,n+3);n+=6;a=b
   }
  }
  line.attributes.position.needsUpdate=true
 }
 const N=56,g=new T.BufferGeometry()
 const pos=new Float32Array(N*3),tint=new Float32Array(N*3),size=new Float32Array(N*2)
 for(const [name,data,width] of [['position',pos,3],['tint',tint,3],['sizeOpacity',size,2]]){
  g.setAttribute(name,new T.BufferAttribute(data,width).setUsage(T.DynamicDrawUsage))
 }
 const particles=new T.Points(g,new T.ShaderMaterial({
  depthWrite:false,transparent:true,
  vertexShader:`
   attribute vec3 tint;attribute vec2 sizeOpacity;
   varying vec4 colour;
   void main(){
    colour=vec4(tint,sizeOpacity.y);
    vec4 p=modelViewMatrix*vec4(position,1.);
    gl_Position=projectionMatrix*p;
    gl_PointSize=clamp(sizeOpacity.x*1180./max(.1,-p.z),.56,82.);
   }`,
  fragmentShader:`
   varying vec4 colour;
   void main(){
    vec2 q=gl_PointCoord-.5;
    float d=dot(q,q);
    if(d>.25)discard;
    float a=colour.a<0.?-colour.a*pow(max(0.,1.-4.*d),2.):colour.a*(1.-smoothstep(.05,.245,d));
    gl_FragColor=vec4(colour.rgb,a);
    #include <colorspace_fragment>
   }`
 }))
 particles.renderOrder=37;particles.frustumCulled=false;rack.add(particles)
 const aura=new T.Mesh(new T.RingGeometry(.91,1,52),
  new T.MeshBasicMaterial({color:mintColour(),transparent:true,opacity:.7,side:T.DoubleSide,depthWrite:false}))
 rack.add(aura);aura.renderOrder=35
 function mintColour(){return 0x81f8dc}
 function rand(j){const k=Math.sin(83.79*j+46.68)*957.124;return k-Math.floor(k)}
 const seeds=Array.from({length:N},(_,j)=>[rand(j),rand(j+88),rand(j+193),rand(j+490)])
 const col=new T.Color()
 function scatter(i,t,f,fade,k,cloth,hair){
  let count=0
  const heat=i===5,ice=i===9,arc=i===3
  const rotary=i===4||i===7,med=i>=8
  for(let j=0;j<N;j++){
   const [a,b,c,d]=seeds[j]
   const smoke=heat&&j<27||ice&&j<21
   if(!heat&&!rotary&&!ice&&j>17)break
   const life=(smoke?.93:rotary?.43:ice?.57:.36)*(.46+.54*d)
   let u=(t*.001/life+a)%1
   if(i===1||i===2||i===6||med&&!ice)u=f*(1.27+d*.61)-a*.08
   if(u<0||u>=1)continue
   const angle=b*Math.PI*2
   const radius=smoke?(4+u*19)*c:((heat?4:0)+u*(8+22*c))
   const x=Math.cos(angle)*radius,y=Math.sin(angle)*radius
   const z=smoke?4+(13+33*d)*u:2+(5+60*d)*u-43*u*u
   const base=3*count,h=2*count
   const drift=rotary?7*u:0
   pos[base]=contact.x+k*(x+drift);pos[base+1]=contact.y+k*(y+drift)
   pos[base+2]=contact.z+k*z
   if(smoke)col.setHex(ice?0xcef6ff:j%3?0x675554:0x453d43)
   else if(hair&&!med&&!arc)col.setHex(heat?(a>.87?0xee9c54:0x5d4b49):j%2?0xe1cfdf:0x998795)
   else if(cloth&&!med&&!arc)col.setHex(heat?(j%3?0x504940:0xc8af89):j%2?0xe0c9a2:0x787586)
   else if(heat||rotary&&j%3===1)col.setHex(d>.51?0xff711c:0xffdb75)
   else if(arc||ice)col.setHex(d>.7?0xffffff:0x6feaff)
   else if(med)col.setHex(i===10?0xc8b2ff:0x93ffdd)
   else if(i===6&&d>.45)col.setHex(0xffd586)
   // A physical spill already carries the red particles to a surface.
   // Keep sparks, clippings and smoke without a second fading red burst.
   else if(s.detail&&s.bloodFX&&(i===7||i===6||i===0||i===1))continue
   else col.setHex(s.detail?j%2?0x802023:0x591120:0x978ea4)
   col.toArray(tint,base)
   size[h]=smoke?(9+32*u)*k:(.98+2.81*c)*k*(hair&&!med?.48:1)
   size[h+1]=fade*(1-u)*(smoke?-.31:.97)
   count++
  }
  g.setDrawRange(0,count)
  for(const attr of Object.values(g.attributes))attr.needsUpdate=true
 }
 // A short cut of silvery hair scatters and falls towards the floor.
 // For a pluck, the locks initially stay together, following the jaws.
 const lintGeometry=new T.BufferGeometry()
 const segments=6,limit=23,fly=new Float32Array(limit*segments*6),shine=new Float32Array(fly.length)
 lintGeometry.setAttribute('position',new T.BufferAttribute(fly,3).setUsage(T.DynamicDrawUsage))
 lintGeometry.setAttribute('color',new T.BufferAttribute(shine,3).setUsage(T.DynamicDrawUsage))
 const lint=new T.LineSegments(lintGeometry,new T.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.85,depthWrite:false}))
 lint.visible=false;lint.frustumCulled=false;lint.renderOrder=38;rack.add(lint)
 const start=new T.Vector3(),end=new T.Vector3()
 function clippings(i,t,progress,fade,k,done,gap){
  if(i===2||i===3||i>=8||i===1&&!done)return
  const bundle=i===1,hot=i===5
  const count=bundle?17:i===7?23:hot?8:11
  let ptr=0
  for(let j=0;j<count;j++){
   const [a,b,c,d]=seeds[j]
   const f=done?clamp((progress-.19*b)*1.33,0,1):((t*.001*(1.45+c)+a)%1)
   const drop=bundle?Math.max(0,f-.39):f
   const drift=(bundle?11:i===7?26:17)*(b-.5)*drop
   const theta=bundle?.26+.54*d:6.283*d+2.32*f*(b-.5)
   const spread=bundle?.91:2.16
   const length=k*(bundle?8.6+9*a:hot?1.31+c*1.44:2.59+4.67*c)*(1-.76*f)
   if(bundle)start.set(gap-.29,spread*(a-.5),.47+c).applyMatrix4(local.matrix)
   else start.copy(contact).addScaledVector(forward,k*(1.54+11*c*drop))
   start.addScaledVector(right,k*(drift+spread*(d-.5)))
   start.addScaledVector(up,k*((a-.52)*(spread+13*drop)))
   start.z+=k*(hot?17*drop:(bundle?3.6:6.8)*drop-24*drop*drop)
   col.setHex(hot?(j%2?0xac805c:0x5d4434):j%3?0xe2cedf:0x877386)
   for(let m=0;m<segments;m++){
    const u=(m+1)/segments
    if(m===0)end.copy(start)
    end.toArray(fly,ptr)
    const turn=theta+(a-.5)*u*(hot?4.7:2.77)
    end.addScaledVector(up,length*Math.cos(turn)/segments)
    end.addScaledVector(right,length*Math.sin(turn)/segments)
    end.z-=k*(.16+.24*b)*u
    end.toArray(fly,ptr+3)
    col.toArray(shine,ptr);col.toArray(shine,ptr+3)
    ptr+=6
   }
  }
  lintGeometry.setDrawRange(0,ptr/3)
  lintGeometry.attributes.position.needsUpdate=lintGeometry.attributes.color.needsUpdate=true
  lint.material.opacity=.93*fade;lint.visible=true
 }
 // A small irregular clipping follows the closed jaws after release.
 // Shared between all grasps, including the lightweight cloth swatch.
 const flake=new T.Mesh(new T.IcosahedronGeometry(1,1),new T.MeshPhongMaterial({shininess:19}))
 const bits=flake.geometry.attributes.position
 for(let j=0;j<bits.count;j++){
  const x=bits.getX(j),y=bits.getY(j),z=bits.getZ(j)
  const r=.9+.24*Math.sin(x*5+y*3-z*7)
  bits.setXYZ(j,x*r+.24*y*y,y*r,z*r)
 }
 flake.geometry.computeVertexNormals();local.add(flake);flake.visible=false
 // Query the deformed material point even between draws. The renderer
 // hides the rack after each room pass, but a live pointer must still
 // revolve about the jaws rather than the original, stationary pick.
 function pinpoint(h,out){
  if(h.op.kind==='knit')return patient.footwear.loose.followPinch(h,out)
  if(h.op.kind==='attire')return patient.footwear.follow(h,out)
  if(!patient.surfaceIndex.anchor(h.q,out))out.copy(h.q.world)
  if(h.op.kind==='precision')patient.precision.follow(h.op,out)
  else if(h.offset)out.add(h.offset)
  return out
 }
 // The edge runs from the tip along local +X. The handle has its own
 // camera-facing bevel, while the edge is inclined to the actual picked
 // surface. A depth of 100% seats the blade just short of the ferrule.
 const nozzleFrame=new T.Matrix4()
 const bladeN=new T.Vector3(),bladeX=new T.Vector3(),bladeY=new T.Vector3(),bladeZ=new T.Vector3()
 const bladeBasis=new T.Matrix4(),bladeTurn=new T.Quaternion()
 let gauge,notch
 function placeBlade(state,k,sign,lift,gap,dt){
  const {q}=state,p=q.anchor
  if(p&&p[6]===patient.surfaceIndex.version){
   const normals=patient.mesh.geometry.attributes.normal
   bladeN.setScalar(0)
   for(let i=0;i<3;i++)bladeN.addScaledVector(bladeZ.fromBufferAttribute(normals,p[i]),p[3+i])
   bladeN.transformDirection(patient.mesh.matrixWorld)
  }else if(q.eyeLocal&&q.loose)bladeN.copy(q.eyeLocal).transformDirection(q.loose.mesh.matrixWorld)
  else if(q.localNormal&&q.owner)bladeN.copy(q.localNormal).transformDirection(q.owner.matrixWorld)
  else bladeN.copy(forward)
  if(bladeN.lengthSq()<.01)bladeN.copy(forward)
  if(bladeN.dot(forward)<0)bladeN.negate()
  // Keep the same side of the grip as the path reverses. Take the
  // tangent from the real stroke rather than the trip from a UI button.
  bladeX.copy(right).multiplyScalar(.77*sign).addScaledVector(up,.64*lift)
  if(state.angle!=null){
   bladeY.copy(right).multiplyScalar(Math.cos(state.angle)).addScaledVector(up,Math.sin(state.angle))
   if(bladeY.dot(bladeX)<0)bladeY.negate()
   bladeX.lerp(bladeY,.82)
  }
  bladeX.projectOnPlane(bladeN)
  if(bladeX.lengthSq()<.01)bladeX.crossVectors(bladeN,right)
  if(bladeX.lengthSq()<.01)bladeX.crossVectors(bladeN,up)
  bladeX.normalize()
  if(bladeX.dot(forward)<-.34)bladeX.negate()
  // At a glancing view, looking down the handle would hide the tip.
  // Ease the angle towards the screen, keeping the cutting edge seated.
  bladeX.addScaledVector(bladeN,.61+.16*(state.depth??state.progress)).normalize()
  if(bladeX.dot(forward)>.733){
   bladeY.copy(bladeX).projectOnPlane(forward)
   if(bladeY.lengthSq()<.003)bladeY.copy(right).multiplyScalar(.77*sign).addScaledVector(up,.64*lift)
   bladeY.setLength(.68).addScaledVector(forward,.733).normalize()
   if(bladeY.dot(bladeN)>.28)bladeX.copy(bladeY)
  }
  bladeY.crossVectors(forward,bladeX)
  if(bladeY.lengthSq()<.01)bladeY.copy(up).projectOnPlane(bladeX)
  bladeY.normalize()
  bladeZ.crossVectors(bladeX,bladeY).normalize()
  bladeTurn.setFromRotationMatrix(bladeBasis.makeBasis(bladeX,bladeY,bladeZ))
  if(state.phase==='press'&&state.bladeTurn)state.bladeTurn.slerp(bladeTurn,1-Math.exp(-dt/43))
  else (state.bladeTurn??=new T.Quaternion()).copy(bladeTurn)
  local.quaternion.copy(state.bladeTurn);local.scale.setScalar(k)
  if(state.phase==='hover'||state.phase==='release')return
  if(!gauge){
   const pts=[]
   for(let j=1;j<=10;j++){
    const x=1.1+1.84*j
    pts.push(x,.23,.56,x,j%5?.96:1.69,.56)
   }
   const geo=new T.BufferGeometry()
   geo.setAttribute('position',new T.Float32BufferAttribute(pts,3))
   gauge=new T.LineSegments(geo,new T.LineBasicMaterial({color:0x243d54}))
   notch=new T.Mesh(new T.BoxGeometry(.78,1,.11),new T.MeshBasicMaterial({color:0xffc359}))
   local.add(gauge,notch)
  }
  gauge.visible=notch.visible=true
  gauge.position.x=gap
  notch.scale.y=clamp(-gap*.422,.55,4.29)
  notch.position.set(.24,.5*notch.scale.y,.67)
 }
 let current=null,last=0
 // A single draw on the two faces of the guide. Keep this layer next to
 // the shaft, so borrowing the tool for its icon never borrows the spill.
 let smears
 function makeSmears(guide){
  const g=new T.CircleGeometry(1,12),p=g.attributes.position
  for(let j=1;j<p.count;j++){
   const r=.67+.46*rand(j%12)
   p.setXY(j,p.getX(j)*r,p.getY(j)*r)
  }
  const mat=new T.MeshPhongMaterial({color:0x690815,shininess:74,specular:0x614340,
   transparent:true,opacity:.91,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
  const spots=new T.InstancedMesh(g,mat,84),o=new T.Object3D(),tint=new T.Color()
  spots.name='锯条 · 溅痕';spots.raycast=()=>{};spots.frustumCulled=false
  for(let j=0;j<spots.instanceMatrix.count;j++){
   const face=j%2?-1:1,d=rand(300+j)>.5?1:-1
   const width=.13+.81*rand(800+j)**2
   o.position.set(lerp(guide.start,guide.end-3,rand(j+5)**1.57),d*guide.half*(.39+.43*rand(j+39)),face*(guide.z+.034))
   o.rotation.set(face<0?Math.PI:0,0,(rand(j+4)-.5)*.55)
   o.scale.set((1+3.5*rand(j+7))*width,width,1)
   o.updateMatrix();spots.setMatrixAt(j,o.matrix)
   spots.setColorAt(j,tint.setScalar(.59+.73*rand(j+50)))
  }
  local.add(spots)
  return spots
 }
 function coatBar(i,shaft){
  const blood=i===7&&avatar?.workshop?.blood
  const load=blood?.barLoad
  if(!load){if(smears)smears.visible=false;return}
  smears??=makeSmears(shaft.userData.guide)
  smears.visible=true;smears.position.copy(shaft.position)
  smears.count=Math.ceil(smears.instanceMatrix.count*load*.5)*2
  const wet=blood.barWet
  smears.material.color.setRGB(.05+.156*wet,.0048-.003*wet,.003+.004*wet)
  smears.material.specular.setScalar(.006+.16*wet)
 }
 function hide(){
  rack.visible=false;lamp.intensity=0
 }
 function update(t){
  const state=benchTool(s.selected)?avatar?.workshop?.effect:actions.current(t)
  const dt=clamp(t-last,0,60);last=t
  hide()
  if(gauge)gauge.visible=notch.visible=false
  if(!state?.q?.world||state.manual||dragMode||dialog.open)return
  const hair=state.hair??contactHair(state.q)
  const {i,phase,q}=state,held=phase==='press',done=phase==='release'
  const hover=phase==='hover',progress=state.progress,retreat=done||phase==='relax'?progress:0
  const elapsed=Math.max(0,t-(state.start||t))
  const inst=kit.get(i===17&&state.jet?'jet':i)
  if(current!==inst){
   if(current)local.remove(current.root)
   current=inst;local.add(inst.root)
  }
  const shaft=inst.root
  const holding=held&&(i===12&&state.op||state.op?.kind==='attire')
  if(i===24&&!q.anchor)contact.copy(q.world)
  else if(holding)pinpoint(state,contact)
  else patient.surfaceIndex.anchor(i===7&&state.guide?{anchor:state.guide,world:q.world}:q,contact)
  forward.set(0,0,1).applyQuaternion(camera.quaternion)
  right.set(1,0,0).applyQuaternion(camera.quaternion)
  up.set(0,1,0).applyQuaternion(camera.quaternion)
  const depth=camera.position.distanceTo(contact),k=i===0?clamp(depth/(state.touch?482:573),.238,1.87):
   i===12?clamp(depth/789,.188,.9):clamp(depth/895,.54,1.34)
  // Follow the same section or actual interpolated path as the mark.
  // Never rotate the cutting plane to face the observing camera.
  let cutFrame,bar
  if(i===7){
   const f=done?1:state.edgeFraction||0
   if(state.site){
    cutFrame=done?state.cutFrame:state.site.organ?state.site.frame():patient.cuttingFrame(state.region,state.site.y,state.site)
    if(cutFrame){
     state.cutFrame=cutFrame
     const x=sawFront(f)*state.dir
     const n=cutFrame.n.clone().multiplyScalar(q.back?-1:1)
     if(!hover){
      const across=x*state.site.r
      const depth=state.contour?.sample(across,cutFrame.o,n)??
       Math.sqrt(Math.max(0,1-x*x))*(state.site.depth??state.site.r)
      contact.copy(cutFrame.o).addScaledVector(cutFrame.u,across).addScaledVector(n,depth)
     }
     bar={x:cutFrame.u.clone().multiplyScalar(state.dir),n}
    }
   }else{
    const entry=state.track?.length>1||!q.cap&&(q.region===3||q.region===0)?state.dir:-1
    bar=patient.surfaceIndex.barFrame(q,state.track,f,entry,state.bar?.n||forward)
    if(bar){
     contact.copy(bar.o)
     if(!hover&&!(state.track?.length>1)&&!state.track)
      contact.addScaledVector(bar.x,(1-2*f)*(q.cap?17:12))
    }else if(done&&state.bar){
     bar=state.bar;contact.copy(bar.point)
    }
   }
   if(bar){
    bar.point=contact.clone()
    state.bar=bar
   }
  }
  if(!holding&&i===12&&state.op?.kind==='precision')patient.precision.follow(state.op,contact)
  else if(!holding&&(i===1||i===12)&&state.offset&&(!q.cap||done)){
   const v=state.offset
   const f=done?1+Math.sin(Math.min(1,progress*2)*Math.PI)*.23:1
   contact.x+=v.x*f;contact.y+=v.y*f;contact.z+=v.z*f
  }
  const screen=contact.clone().project(camera)
  const left=screen.x>.58||screen.x<-.085&&screen.x>-.67
  // Keep the same grip while a continuous stroke crosses the centre.
  const sign=state.gripSide??(state.gripSide=left?-1:1)
  const lift=state.gripLift??(state.gripLift=screen.y>.61?-1:1)
  const force=hover||phase==='depth'||phase==='ready'?0:held?clamp(elapsed/142,0,1):1-retreat
  const moving=s.motion&&force>0
  const snap=done?Math.sin(Math.PI*Math.min(1,retreat*1.39)):0
  let drive=force,angle=.48*lift,depthAngle=.45
  let gap=hover?6.8:retreat*14
  if(i===0){
   const entry=1.1+18.4*(state.depth??progress)
   gap=hover?2:retreat*14-entry*(1-retreat)
  }
  if(i===1){
   drive=hover?0:done?1-smoothRelease(retreat):state.closure
   depthAngle=.53
   angle+=.23*clamp(Math.sin(state.angle||0),-1,1)*sign
   if(done)gap=retreat*17
  }
  if(i===2){angle=-.51+(moving?.32*snap:0);depthAngle=.66;gap=hover?9:retreat*13+(moving?snap*16:0)}
  if(i===3)gap=hover?10:4+retreat*9
  if(i===4){angle=.57*lift;depthAngle=.63;gap=hover?7:-3.7*drive+retreat*8}
  if(i===5){angle=.43*lift;gap=44+5*retreat;depthAngle=.51;drive=hover?0:held?.73+.27*progress:1-retreat}
  if(i===6){angle=.52*lift+(moving?snap*.24:0);depthAngle=.67;gap=23+8*snap;drive=done?snap:0}
  if(i===7){
   angle=lift*(.11+(moving?.025*Math.sin(t*.132):0));depthAngle=.31
   gap=-shaft.userData.nose+(hover?5:retreat*(16+(cutFrame?2.38*state.site.r/k:0)))
   drive=hover?0:held?.77+.23*progress:1-retreat
  }
  if(i===8){angle=.14*lift;gap=hover?4:retreat*5}
  if(i===9){angle=.94;gap=34;drive=hover?0:held?.62:1-retreat}
  if(i===12){
   drive=hover?0:state.closure??1
   depthAngle=.63;angle=.64*lift;gap=hover?2.6:0
   if(held&&state.op?.zone==='lid'&&state.op.upper){
    // Approach the upper lid from just below the outer corner. Using
    // head rather than screen axes keeps the handle out of the fringe
    // while orbiting or rolling the head. The tips stay on the margin.
    const M=patient.eyes.parts[state.op.side].mesh.parent.matrixWorld
    bladeX.setFromMatrixColumn(M,0).multiplyScalar(state.op.side?1:-1)
    bladeX.addScaledVector(bladeY.setFromMatrixColumn(M,1),.31)
    angle=Math.atan2(bladeX.dot(up),bladeX.dot(right)*sign)
    depthAngle=.76
   }
  }
  if(i>=13){
   angle=lift*(i===17?.63:.76);depthAngle=i===17?.44:.75;gap=hover?6:i===17?24:0
   if(i===17&&state.pourTip){contact.copy(state.pourTip);gap=0}
   if(i===15||i===16)depthAngle=.66
  }
  if(i===19||i===20){
   const slash=i===19,travel=state.travel||0
   angle=travel>5?(state.angle||0)*sign:slash?.19*sign:-.33*sign
   const snap=done?footSoft(0,.22,retreat):0
   depthAngle=hover?.35:done?.71*(1-snap)+.43*retreat:.51+.19*force
   gap=0;drive=hover?.2:done?1-retreat:force*.38
   const lift=hover?9:held?14+6*force:18*(1-snap)+28*retreat**2
   contact.addScaledVector(forward,lift*k)
  }else if(i===21){angle=.29*lift;gap=hover?4:8+14*retreat}
  else if(i===22){angle=.74*lift;depthAngle=.24;gap=hover?2:3*retreat}
  else if(i===24){angle=.62*lift;depthAngle=.58;gap=hover?6:1.8;drive=held?.88:0}
  else if(i===23){angle=.57*lift;gap=hover?4:retreat*24;drive=hover?.27:held?force:1}
  if(i===10||i===11){angle=.71*lift;depthAngle=.57;gap=hover?5:retreat*15-3.1*force;drive=done?Math.min(1,retreat*2.87):0}
  if(!s.motion){if(i!==1&&i!==12)drive=0;if(i!==0)gap=Math.max(0,gap)}
  local.position.copy(contact)
  local.quaternion.copy(camera.quaternion)
  local.rotateZ(angle*sign);local.rotateY(-depthAngle*sign);local.rotateX(.193)
  local.scale.set(sign*k,k,k)
  if(i===0)placeBlade(state,k,sign,lift,gap,dt)
  if(i===17&&state.nozzleAxis){
   if(state.jet)local.scale.multiplyScalar(clamp(depth/330,.61,1))
   bladeX.copy(state.nozzleAxis).multiplyScalar(sign)
   bladeY.copy(up).projectOnPlane(bladeX)
   if(bladeY.lengthSq()<.01)bladeY.copy(forward).projectOnPlane(bladeX)
   bladeZ.crossVectors(bladeX,bladeY.normalize())
   local.quaternion.setFromRotationMatrix(nozzleFrame.makeBasis(bladeX,bladeY,bladeZ))
  }
  if(bar){
   // The guide bar lies in local XY. Its thin Z direction must be
   // perpendicular to the kerf for both left and right approaches.
   const z=new T.Vector3().crossVectors(bar.x,bar.n).normalize()
   const y=new T.Vector3().crossVectors(z,bar.x).normalize()
   local.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(bar.x,y,z))
   local.scale.setScalar(k)
  }
  shaft.position.set(gap,0,i===7?0:hover?1.8:.02)
  if(i===4&&moving)shaft.position.y+=.18*Math.sin(t*.33)
  shaft.rotation.z=i===2&&moving?.15*snap:0
  inst.animate(t,drive,dt)
  coatBar(i,shaft)
  rack.visible=true;plume.visible=arc.visible=particles.visible=aura.visible=false
  lint.visible=false
  flake.visible=!hair&&i===1&&done&&moving&&retreat<.8
  if(flake.visible){
   const k=state.reach/11.7,release=smoothRelease(retreat)
   flake.material.color.setHex(!s.detail?0x868190:state.cloth?0xaba092:0x943c40)
   flake.scale.set(2.14,1.62,state.cloth?.46:1.34).multiplyScalar(k*(1-release*.91))
   flake.position.set(gap-.35,-.22,1.56-3*release)
   flake.rotation.set(.31,1.05+.76*release,-.38+release*2.48)
  }
  if(!moving||i>=12)return
  if(hair){
   local.updateMatrix()
   clippings(i,t,retreat,force,k,done,gap)
  }
  time.value=t*.001;power.value=drive;cold.value=i===9?1:0;length.value=gap
  if(i===5||i===9){
   plume.visible=drive>.11
   if(plume.visible&&!turbulence.value)turbulence.value=makeNoise()
  }
  if(i===3&&force>.07){arc.visible=true;spark(t)}
  const flash=i===6&&done?Math.max(0,1-retreat*6.8):0
  if(i===5||i===3||flash||i===9||i>=10){
   const energy=i===5?951:i===3?468:flash?1750:i===9?279:169
   lamp.color.setHex(i===5?0xff7635:flash?0xffbc74:i===10?0xc995ff:i===11?0x76ffd2:0x6fcbff)
   lamp.position.copy(contact).addScaledVector(forward,11*k)
   lamp.intensity=energy*(flash||force)*k*k*(.92+.08*Math.sin(.081*t))
  }
  if(i>=8&&done){
   aura.visible=true;aura.position.copy(contact).addScaledVector(forward,1.7)
   aura.quaternion.copy(camera.quaternion)
   aura.scale.setScalar((3+22*retreat)*k)
   aura.material.color.setHex(i===10?0xc7a6ff:i===9?0x98efff:mintColour())
   aura.material.opacity=.57*(1-retreat)
  }
  if((!hair||i===3||i===5||i>=8)&&(i===3||i===4||i===5||i===7||i===9||done&&i!==0)){
   scatter(i,t,retreat,force,k,state.cloth??contactFabric(q),hair)
   particles.visible=true
  }
 }
 function smoothRelease(u){
  const k=clamp((u-.19)/.62,0,1)
  return k*k*(3-2*k)
 }
 let studio
 function present(t,renderer,view){
  studio??=makeToolStudio(T,kit)
  studio(t,renderer,view)
 }
 return {kit,update,hide,rack,lamp,contact,pinpoint,present}
}
