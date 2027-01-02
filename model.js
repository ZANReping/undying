// All dimensions are in table units. The scene graph converts +Y down to
// WebGL world coordinates once at the root. +Z points out of the bed.
let avatar=null
// Only schedule presentation here. All integrators use elapsed time,
// including droplets, periodic contact checks and the blink envelope.
function createFrameBudget(touch){
 let input=-Infinity,lastActive=-Infinity,activeSince=-1,immediate=false
 let cost=0,loaded=false,deadline=-1,previous=-1
 let pressureMs=0,lastGap=0
 // Active work and time waiting for vsync are different measurements.
 // Use the former to reduce secondary work before limiting presentation.
 const clock={period:0,cool:false,quiet:false,elapsed:0,limited:false,renderBound:false,sustained:false,
 sample(ms,scene){
  if(!touch||!Number.isFinite(ms))return
  // Estimate sustained main-thread occupancy, not device temperature.
  // Waiting for vsync, an isolated compilation or a background tab must
  // not activate this. Keep measuring even when the user locks quality.
  const span=clamp(lastGap,1000/60,150)
  const busy=ms>=16&&ms>span*.67
  pressureMs=clamp(pressureMs+(busy?span:-1.45*span),0,3200)
  clock.sustained=pressureMs>(clock.sustained?640:1800)
  cost+=.067*(clamp(ms,0,42)-cost)
  loaded=cost>(loaded?16.5:23.5)
  if(scene){
   const cpu=scene.posed-scene.start
   // A heavy contact or skinning step gets no cheaper at half resolution.
   clock.renderBound=!(cpu>15&&ms-cpu<Math.min(9,.45*cpu))
  }
 },request(t,urgent=false){
  input=t;immediate=immediate||urgent
 },due(t,last,panel,focus,settled,blink,auto,save,fast=false){
  const delta=t-last,reset=last<0||delta>480
  if(reset||panel){pressureMs=0;clock.sustained=false}
  if(reset||panel||!auto){
   cost=0;loaded=false;activeSince=-1
   clock.renderBound=false
  }
  if(last>=0&&delta<7)return false
  const busy=focus||t-input<670
  if(busy){
   if(t-lastActive>300||activeSince<0)activeSince=t
   lastActive=t
  }
  const idle=!panel&&!busy&&t-input>1550&&!blink
  const quiet=idle&&settled
  const sustained=touch&&auto&&busy&&t-activeSince>=3400
  const limited=!panel&&!fast&&!save&&sustained&&loaded
  const cool=!panel&&(save||auto&&touch&&(idle||busy&&cost>11))
  // Carry fractional vsync time forward. With a fixed minimum gap a
  // 90 Hz display discarded every second frame even on an empty scene.
  const period=panel||!auto&&!save?15:quiet?(save?98:fast?32:touch?82:65):
   idle?(save?48.5:fast?15:32):save||limited?32:15
  const span=period===15?1000/60:period===32?1000/30:period===48.5?50:
   period===65?1000/15:period===82?1000/12:100
  const changed=previous!==period||reset
  const target=changed?last+span:deadline
  if(!reset&&!immediate&&t+.01<target-1.55)return false
  deadline=(immediate||reset||t-target>span*.88||target>t+2?t:target)+span
  previous=period
  lastGap=reset?0:delta
  clock.elapsed=reset||panel?0:
   clock.period>15?Math.max(16.667,clock.limited?cost:0,delta-(clock.period-15)):delta
  clock.period=period;clock.cool=cool;clock.quiet=quiet;clock.limited=limited
  immediate=false
  return true
 }}
 return clock
}

// The long edge trades pixels with the short one; the square here is
// an *area* budget. A setting change may allocate once. Changing frame
// cost only affects the viewport and never reallocates the targets.
function wardBuffer(maxSize,software,quality,save){
 if(quality==='sharp')return software?maxSize:Math.min(1472,Math.ceil(maxSize*1.27))
 if(quality==='light')return Math.min(save?708:920,maxSize)
 return save?Math.min(708,maxSize):maxSize
}
function wardPixels(max,css,quality,software,adaptive,active,level,cpuBound){
 if(!adaptive||!active||quality==='sharp')return max
 if(software)return Math.min(max,level===3?380:level?416:488)
 if(!level)return max
 const light=quality==='light'
 const fraction=cpuBound?.94:level===3?(light?.68:.77):level===2?(light?.77:.86):(light?.88:.94)
 // A native phone should not drop below one rendered pixel per CSS
 // pixel, even in motion. Higher-density displays keep more detail.
 return Math.min(max,Math.max(Math.round(css*(light?1.08:1.43)),Math.round(max*fraction)))
}


// Only the small HUD portrait uses this budget. The enlarged face and
// inspection cameras keep their own full-resolution render targets.
function wardTargets(touch,software,density,adaptive,save){
 const mobile=touch&&adaptive
 const shadow=software||save?1024:mobile?1536:2048
 const inset=software?260:save?240:mobile?Math.min(420,Math.max(224,32*Math.ceil(108*density/32))):420
 return {shadow,inset}
}

// The room uses no character buffers. Build its meshes and collision
// volumes while the browser is receiving and decoding the scan.
function makeWardScene(){
 const T=THREE
 const renderer=new T.WebGLRenderer({antialias:true,alpha:true,stencil:true,preserveDrawingBuffer:true,powerPreference:s.economy?'low-power':'default'})
 const scene=new T.Scene(),model=new T.Group()
 model.scale.y=-1;scene.add(model)
 const cam=new T.OrthographicCamera(-314,314,314,-314,1,3000)
 const gl=renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info')
 const software=ext&&/swiftshader|llvmpipe|software/i.test(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL))
 const scale=software?1.15:1.85
 // Allocate color, depth, stencil and MSAA targets at the explicit
 // power-saving ceiling. A scissor alone keeps the large framebuffer.
 const maxSize=Math.round(627*scale),size=wardBuffer(maxSize,software,s.quality,s.economy)
 renderer.setSize(size,size,false)
 const display=makeWardDisplay(renderer,size)
 renderer.setClearColor(0,0)
 const ward=createWard(T,scene,renderer,software)
 return {renderer,scene,model,cam,software,maxSize,size,display,ward}
}
// The exporter and headless tests consume exactly the same construction
// sequence synchronously. The browser yields between expensive stages.
function createAvatar(stage){
 const work=assembleAvatar(stage)
 for(let part=work.next();;part=work.next())if(part.done)return part.value
}
function* assembleAvatar(stage=makeWardScene()){
 const T=THREE,pi=Math.PI,cos=Math.cos,sin=Math.sin
 const {renderer,scene,model,cam,software,display,ward,maxSize=stage.size}=stage
 let size=stage.size,bufferWidth=size,bufferHeight=size
 ward.location?.sync()
 const gl=renderer.getContext()
 const group=(p,x=0,y=0,z=0)=>{
  const obj=new T.Group();p.add(obj);obj.position.set(x,y,z);return obj
 }
 const controls=createControls(T,model,ward)
 simulation.controls=controls
 const light=(c,i,x,y,z)=>{
  const l=new T.DirectionalLight(c,i)
  l.target.position.set(314,-305,0);l.position.set(314+x,-305+y,z)
  scene.add(l,l.target);return l
 }
 const dome=new T.HemisphereLight(0xb4d3f4,0x76658a,.84);scene.add(dome)
 const keyLight=light(0xffdfba,2.26,-375,294,755)
 const rimLight=light(0x87dfff,1.48,530,212,265)
 const bounce=light(0xffe2d9,.61,25,-450,360)
 const pulse=new T.PointLight(0x54ffe6,12930,284,2)
 pulse.position.set(495,-156,75);scene.add(pulse)
 const warmth=new T.PointLight(0xff9853,13020,298,2)
 warmth.position.set(128,-332,108);scene.add(warmth)
 keyLight.castShadow=true
 Object.assign(keyLight.shadow.camera,{left:-480,right:480,bottom:-510,top:510,near:165,far:1610})
 keyLight.shadow.camera.updateProjectionMatrix()
 const touch=typeof window!=='undefined'&&!!window.matchMedia?.('(pointer:coarse)')?.matches
 simulation.touchDisplay=touch
 const density=typeof devicePixelRatio==='number'?devicePixelRatio:1
 let targets,adaptive,save,preset
 function configureTargets(){
  if(targets&&adaptive===s.far&&save===s.economy&&preset===s.quality)return
  adaptive=s.far;save=s.economy;preset=s.quality
  targets=wardTargets(touch,software,density,adaptive!==false,!!save)
  if(touch&&preset==='light'){
   targets.shadow=Math.min(targets.shadow,1152);targets.inset=Math.min(targets.inset,256)
  }
  const shadow=keyLight.shadow,r=targets.shadow
  if(shadow.mapSize.x===r)return
  shadow.mapSize.set(r,r)
  // Keep the render target and its texture identity across changes.
  // Only an explicit setting change can resize a live depth buffer.
  shadow.map?.setSize(r,r)
  renderer.shadowMap.needsUpdate=true
 }
 configureTargets()
 keyLight.shadow.normalBias=.48;keyLight.shadow.bias=-.00086;keyLight.shadow.radius=1.55
 // The room projection gives a finger or toe only a few shadow texels.
 function focusLight(center,room=false){
  const {shadow,target,position}=keyLight
  const view=controls.state
  const wide=room&&view.distance>1860
  // Keep the original texel size on the bed. A full-room view also
  // needs the cart shadows on the floor by the four outer walls.
  const shifted=room&&!wide&&(Math.abs(view.center.x-314)>250||Math.abs(view.center.y+305)>287)
  const x=center?center[0]:shifted?Math.round(view.center.x/128)*128:314
  const y=center?-center[1]:shifted?Math.round(view.center.y/128)*128:-305
  const high=room&&!wide&&view.center.z>200
  const z=center?center[2]:high?Math.round(view.center.z/96)*96:shifted||wide?-94:0
  const w=center?51:wide?1190:480,h=center?51:wide?1160:510
  const [dx,dy,dz]=room&&ward.location?.sun||[-375,294,755]
  if(shadow.camera.right===w&&target.position.x===x&&target.position.y===y&&target.position.z===z&&position.x===x+dx&&position.y===y+dy&&position.z===z+dz)return
  position.set(x+dx,y+dy,z+dz);target.position.set(x,y,z)
  Object.assign(shadow.camera,{left:-w,right:w,bottom:-h,top:h,near:wide?8:165,far:wide?2020:1610})
  shadow.camera.updateProjectionMatrix()
  shadow.normalBias=center?.078:.48
  shadow.bias=center?-.000113:-.00086
  renderer.shadowMap.needsUpdate=true
 }
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap
 renderer.shadowMap.autoUpdate=false
 const shadowColor=new T.Color('#101725')
 const haze=new T.Fog(0x132137,950,2650)
 // Reuse the existing bounce as a soft light grazing the foot of the
 // bed. Seen from underneath, the overhead sources light only the rim.
 // Keeping the light count constant avoids another shader variant.
 function footBounce(y,vy,vz){
  const f=footSoft(402,511,y)*footSoft(.075,.74,-.812*vy-.583*vz)
  bounce.position.set(339+f*431,-755+f*135,360-f*476)
  bounce.intensity=lerp(bounce.intensity,1.39,f)
 }
 let customLighting=false
 function roomLights(on){
  ward.room.visible=on
  if(customLighting){
   dome.color.set(0xb4d3f4);dome.groundColor.set(0x76658a)
   keyLight.color.set(0xffdfba);rimLight.color.set(0x87dfff);bounce.color.set(0xffe2d9)
   pulse.color.set(0x54ffe6);warmth.color.set(0xff9853);pulse.distance=284;warmth.distance=298
   haze.color.set(0x132137);customLighting=false
  }
  scene.background=on?shadowColor:null
  // Keep one shader variant for the portrait and the room. The inset
  // never reaches this distance, so its lighting remains fog-free.
  scene.fog=haze
  if(!on){haze.near=4000;haze.far=5000}
  dome.intensity=on?1.1:1.5
  bounce.position.set(339,-755,360)
  bounce.intensity=on?1.12:.61
  keyLight.intensity=on?2.52:1.97
  rimLight.intensity=on?1.5:.94
  pulse.intensity=on?12930:0;warmth.intensity=on?13020:0
 }
 const skull=group(model,314,60,11)
 skull.name='head'
 const patient=yield* bindPatient(T,model,skull)
 const headwear=typeof makeHeadwear==="function"?makeHeadwear(T,skull,ward):null
 patient.organs.attach(patient.tissue.patch,gl.getContextAttributes?.()?.stencil!==false)
 const distanceView=makeDistanceView(T,patient),closeView=makeCloseView(T,patient.mesh,patient.sections.regionAt)
 yield 'objects'
 const loose=makeLooseParts(T,model,patient)
 loose.hydrate()
 const remnants=makeRemnants(T,model,patient,loose,ward.props)
 const instruments=typeof actions!=="undefined"?makeInstrumentFX(T,scene,patient,controls.camera):null
 const workshop=typeof actions!=='undefined'?makeWorkshop(T,scene,model,patient,loose,ward,controls,renderer):null
 const field=workshop?makeFieldKit(T,model,patient,ward,controls,workshop,instruments.kit):null
 const coats=typeof makeOuterwear==="function"?makeOuterwear(T,model,ward,patient):null
 const anchors=simulation.anchors=typeof makeWorldPins==='function'?makeWorldPins(T,model,patient,loose,ward,
  workshop?.points||makeTouchPoints(T,model,patient,loose,ward),headwear,coats):null
 const waste=makeDisposal(T,ward,patient,loose,remnants,workshop,field,headwear,coats)
 patient.jewels?.connect(ward.props)
 let hairStudy=false,hatFit=null,poseTime=-Infinity,poseBlink=-1,poseJaw=0,poseBite=0,poseTone=0,poseStamp='',poseEpoch=-1,poseRoll=0,poseTilt=0,poseTurn=0
 // headPose returns scratch storage. Posing a carrier also requests a
 // head in *local* coordinates. Cache the world transform we actually
 // display, never that last request from inside the solver.
 const displayHead={}
 function update(t,lidPreview=null,inside=null,bitePreview=false){
  const f=Object.assign(displayHead,headPose())
  skull.position.set(f.x,f.y,f.z)
  skull.rotation.set(f.tilt,f.roll,f.turn,'ZXY')
  const studio=dialog.open&&el('dressView')
  const hideLocks=!!(studio?.salon?.bare&&!studio.pose.full)
  if(hideLocks!==hairStudy){
   hairStudy=hideLocks;patient.hair.setVisible(!hairStudy);poseStamp=''
  }
  headwear?.sync(studio?.headPreview,studio?.cloudPreview)
  const lining=headwear?.lining||null,wrap=headwear?.wrap
  const band=wrap&&headwear.get(wrap).wrap
  const fit=wrap?(lining?.stamp||'')+'/'+wrap+'/'+band.stamp:(lining?.stamp||null)
  if(fit!==hatFit){
   patient.fitCrown(lining,wrap,band)
   hatFit=fit
   poseStamp=''
  }
  workshop?.tick(t,!!inside)
  patient.ink.hydrate();patient.ink.flush(renderer)
  remnants.refresh()
  loose.alignGrip()
  // Props and the view stay at display rate. Reuse the *complete* posed
  // surface while the body solver sleeps, refreshing slow breathing and
  // hair motion independently. Never omit a blink or a contact frame.
  patient.dyes.refresh()
  // The outer layer has its own solver. A zipper step or a saved
  // cuff setting does not change the skin, shoes or underlying outfit.
  const stamp=fitToken(false)+'|'+(s.skinTone||'')+'|'+(s.lipstick? s.lipstick.color+'/'+s.lipstick.amount+'/'+s.lipstick.gloss+'/'+(s.lipstick.shape||''):'')+'|'+cupSize()+'|'+patient.dyes.version+'|'+s.detail+'|'+(s.sectionOrgans!==false)+'|'+markRevision+'|'+s.motion+'|'+(s.health<=0?2:+isDown())
  const face=faceState
  const tone=slackFace.active?slackFace.tone:0
  // A quiet island solves a periodic contact check, then goes back
  // to sleep. Refresh the slow pose on the first following display
  // frame rather than stacking a full upload on top of that check.
  // Cloth and hair can register motion from a fraction of a pixel of
  // breath. Refresh these with the quiet pose until a meaningful change
  // in their own velocities or head orientation needs a full upload.
  const strands=patient.hair.extra.motion,cloth=patient.fabric.stats
  const remote=touch&&s.far!==false&&restIsland.asleep&&restIsland.still&&restIsland.quiet>=16
  const calm=quietView||remote||simulation.webBudget&&touch&&restIsland.asleep&&restIsland.still&&restIsland.quiet>=16
  const flowing=patient.jewels?.moving||strands?.moving&&strands.gap>(remote?.008:.0049)||
   patient.fabric.moving&&(cloth.speed>(calm?.24:.115)||cloth.velocity>(calm?.055:.039))
  const drift=Math.abs(poseRoll-f.roll)+Math.abs(poseTilt-f.tilt)+Math.abs(poseTurn-f.turn)
  const wait=flowing?0:restIsland.quiet<8?32:s.motion?quietView?204:calm?177:economy?148:110:244
  const reuse=restIsland.asleep&&poseEpoch===restIsland.epoch&&stamp===poseStamp&&!patient.jewels?.changed()&&
   !dialog.open&&!inside&&!grab&&drift<.014&&!loose.moving&&!loose.held&&!patient.precision.current&&
   !patient.nails?.pulling&&!patient.footwear?.moving&&!patient.footwear?.hold&&!waking.active&&
   t>=poseTime&&t-poseTime<wait&&Math.abs(face.blink-poseBlink)<.035&&
   Math.abs(face.clench-poseBite)<.025&&Math.abs(face.jaw-poseJaw)<.025&&Math.abs(tone-poseTone)<.025
  if(!reuse){
   patient.update(t,s.outfit==='sailor',lidPreview,inside,bitePreview)
   poseTime=t;poseStamp=dialog.open?'':stamp;poseEpoch=restIsland.epoch
   poseBlink=face.blink;poseBite=face.clench;poseJaw=face.jaw;poseTone=tone
   poseRoll=f.roll;poseTilt=f.tilt;poseTurn=f.turn
  }else patient.face.trackGaze()
  const profile=simulation.profile
  if(profile){profile.cached=+!!reuse;profile.mark('otherPose')}
  coats?.update(t,studio,inside,reuse)
  profile?.mark('clothing')
  remnants.separate()
  loose.update(t,!!inside)
  workshop?.follow(t,!!inside)
  if(!inside&&!dialog.open&&anchors?.rows.length)anchors.pose()
  // Three r15x caches geometry uploads by render.frame. Its shadow pass
  // advances that counter before visiting meshes, so the next portrait
  // could draw the previous pose with the new index count. Start a fresh
  // upload epoch whenever the shared dynamic geometry has been posed.
  if(renderer.info?.render)renderer.info.render.frame++
 }
 function shot(g,x,y,z,span,yaw=0,pitch=0,clear=true,ratio=1,roll=0,isolate=0,basis=null){
  const w=g.canvas.width,h=g.canvas.height
  const res=g===closeup?targets.inset:Math.min(size,Math.max(w,h))
  const sw=Math.round(res*Math.min(ratio,1)),sh=Math.round(res/Math.max(ratio,1))
  renderer.setViewport(0,0,sw,sh)
  renderer.setScissor(0,0,sw+2,sh+2);renderer.setScissorTest(true)
  cam.left=-span*ratio/2;cam.right=-cam.left;cam.top=span/2;cam.bottom=-cam.top
  cam.position.set(x+sin(yaw)*cos(pitch)*950,-y+sin(pitch)*950,z+cos(yaw)*cos(pitch)*950)
  cam.lookAt(x,-y,z);cam.rotateZ(roll)
  if(basis){
   cam.position.sub(new T.Vector3(x,-y,z)).applyQuaternion(basis).add(new T.Vector3(x,-y,z))
   cam.quaternion.premultiply(basis);if(isolate)cam.near=926
  }
  cam.updateProjectionMatrix()
  if(y>402)footBounce(y,sin(pitch),cos(yaw)*cos(pitch))
  const previous=body.geometry
  if(span<360&&body.visible&&previous===source)body.geometry=closeView.begin(isolate)
  const profile=simulation.profile,started=profile?performance.now():0
  try{
   renderer.render(scene,cam)
  }finally{
   body.geometry=previous
   if(basis){cam.near=1;cam.updateProjectionMatrix()}
  }
  const submitted=profile?.submitted('portrait',started,renderer)
  if(profile)profile.portraitFrames++
  g.save();g.setTransform(1,0,0,1,0,0)
  if(clear)g.clearRect(0,0,w,h)
  else{g.fillStyle=grad(g,0,0,w,h,'#423945','#77636d','#322938');g.fillRect(0,0,w,h)}
  g.drawImage(renderer.domElement,0,renderer.domElement.height-sh,sw,sh,0,0,w,h)
  g.restore()
  if(profile)profile.render.portraitCopy+=performance.now()-submitted
 }
 // Reuse the light-space map when only the camera is moving.
 let shadowLayout=-1,lastShadow=-Infinity,shadowDress='',shadowRevision=-1,shadowRoom=null,shadowGear=-1,shadowProps=-1,shadowHats=-1,shadowCoat=-1
 function refreshShadow(t){
  const head=spine.head
  const gear=patient.footwear
  const moving=grab||coats?.moving||ward.props.casting||gear?.moving||loose.moving||trunk.bands.some(d=>d.frame.omega.lengthSq()>.000001)||Math.abs(trunk.upper.vz)>.02||trunk.parts.some(p=>Math.abs(p.vz)>.02)||neckJoint.mark&&(Math.abs(head.x-head.px)+Math.abs(head.y-head.py)+Math.abs(head.vz)+Math.abs(head.spin)>.02)||
   Object.keys(growing).length||simulation.chains.some(c=>c.nodes.some(n=>
   Math.abs(n.x-n.px)+Math.abs(n.y-n.py)+Math.abs(n.liftV||0)+Math.abs(n.vz||0)>.025))
  // Turning the inspection camera does not rotate the lights. Reuse
  // its map until the pose changes or we go back to the furnished ward.
  const layout=shadowCoat===coats?.revision&&shadowHats===headwear?.revision&&shadowRoom===ward.room.visible&&
   shadowLayout===ward.fixtures.revision&&shadowDress===s.outfit&&
   shadowRevision===markRevision&&shadowGear===gear?.revision
  if(layout&&t>=lastShadow&&!renderer.shadowMap.needsUpdate){
   const steady=shadowProps===ward.props.revision&&!dialog.open&&ward.room.visible
   if(steady&&simulation.webLoad&&t-lastShadow<(moving?94:284))return
   if(steady&&quietView&&t-lastShadow<(economy?490:315))return
   if(!moving&&shadowProps===ward.props.revision&&t-lastShadow<(software?450:economy?220:82))return
   if(!dialog.open&&ward.room.visible){
    // On phones, avoid a second full geometry pass for every pointer
    // event. Changes to lights, attachment or topology bypass this gate.
    if(economy&&t-lastShadow<62)return
    if(touch&&adaptive!==false&&t-lastShadow<(preset==='light'?51:32))return
   }
   // GPU pressure can outlast the pointer. Pace only the secondary
   // directional map, never the mattress contact mask or the pose.
   // A new topology or light frustum always refreshes immediately.
   if(slowScene&&s.far!==false&&!dialog.open&&ward.room.visible&&
      t-lastShadow<Math.min(82,Math.max(software?68:38,interval*1.22)))return
  }
  shadowCoat=coats?.revision;shadowHats=headwear?.revision;shadowRoom=ward.room.visible;shadowGear=gear?.revision
  shadowLayout=ward.fixtures.revision;shadowProps=ward.props.revision;lastShadow=t;shadowDress=s.outfit;shadowRevision=markRevision
  renderer.shadowMap.needsUpdate=true
 }
 function handView(id){
  // Follow the actual posed skin, even on the last of several pieces.
  const pos=patient.mesh.geometry.attributes.position.array
  const half=scanRefinement.handCount/2
  const begin=3*(scanRefinement.handStart+(id-1)*half)
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity,z0=Infinity,z1=-Infinity
  for(let i=begin;i<begin+3*half;i+=3){
   x0=Math.min(x0,pos[i]);x1=Math.max(x1,pos[i])
   y0=Math.min(y0,pos[i+1]);y1=Math.max(y1,pos[i+1])
   z0=Math.min(z0,pos[i+2]);z1=Math.max(z1,pos[i+2])
  }
  const e=rig[id].parts.at(-1).edges.at(-1),w=e.a
  const x=(x0+x1)*.5,y=(y0+y1)*.5,z=(z0+z1)*.5
  const reach=clamp(Math.hypot(x-w.x,y-w.y,z-nodeHeight(id,w)),16,31)
  return [x,y,z,Math.max(66,reach*2.72)]
 }
 // The extra forefoot rings would pull an arithmetic centroid up to
 // the nails. Centre the full view between heel and tips, then follow
 // the toe bounds on zoom, even if the ankle frame is moving.
 const footSamples={}
 function footView(id){
  const pos=patient.mesh.geometry.attributes.position.array
  const {start,end}=patient.feet
  if(!footSamples[id]){
   const points=footSamples[id]=[]
   for(let i=start;i<end;i++)if(patient.sections.regionAt[i]===id)points.push(i*3)
  }
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity,z0=Infinity,z1=-Infinity
  for(const i of footSamples[id]){
   x0=Math.min(x0,pos[i]);x1=Math.max(x1,pos[i])
   y0=Math.min(y0,pos[i+1]);y1=Math.max(y1,pos[i+1])
   z0=Math.min(z0,pos[i+2]);z1=Math.max(z1,pos[i+2])
  }
  if(inspector.plantar||inspector.medial){
   // Include the actual heel at full view. On zoom, ease the pivot
   // toward the bounds of the five individually articulated toes.
   const d=scanRefinement.soleCount/2
   const start=scanRefinement.soleStart+d*(id-5)
   const u=footSoft(.51,.94,inspector.zoom)
   let x=x0,y=y0,z=z0,X=x1,Y=y1,Z=z1
   for(let i=3*start;i<3*(start+d);i+=3){
    x=Math.min(x,pos[i]);X=Math.max(X,pos[i])
    y=Math.min(y,pos[i+1]);Y=Math.max(Y,pos[i+1])
    z=Math.min(z,pos[i+2]);Z=Math.max(Z,pos[i+2])
   }
   return [lerp(x0+x1,x+X,u)*.5,lerp(y0+y1,y+Y,u)*.5,lerp(z0+z1,z+Z,u)*.5,inspector.medial?86:74]
  }
  const ankle=rig[id].parts.at(-1).edges.at(-1).a
  const t=footSoft(.49,1,inspector.zoom)*.44
  const x=lerp(.5*(x0+x1),ankle.x,t)
  const y=lerp(.5*(y0+y1),ankle.y,t)
  const z=lerp(.5*(z0+z1),nodeHeight(id,ankle),t)
  return [x,y,z,93]
 }
 // The anatomy view shares the ward's instances but has a neutral
 // turntable, independent key light and its own picking camera.
 const fill=new T.DirectionalLight(0xffeded,1.24)
 fill.visible=false;scene.add(fill,fill.target)
 function inspectInside(t,view,f){
  // The chart owns its turntable and never displays the outer skin.
  // Keep the clock, internal meshes and loose items ticking without
  // re-skinning and re-uploading the hidden patient on every frame.
  const organs=patient.organs
  if(f.extra){
   refreshOrganReadings(f,organs)
   inspectNeuro(view,f);return
  }
  f.syncSection?.(t)
  organs.update(t,0,f,0)
  loose.update(t,true)
  refreshOrganReadings(f,organs)
  const study=f.study
  if(study)study.update(t)
  const center=study?study.camera():organCamera(f,organs)
  const still=study?!study.moving:!s.motion||isDown()
  const key=still?[view.width,view.height,...center,f.yaw,f.pitch,f.roll,f.cage,
   f.pick,f.single,f.system,f.wall?.spread,f.wall?.windowed,f.wall?.shown,markRevision,s.detail,study?.revision].join('/'):null
  if(still&&f.lastStill===key)return
  roomLights(false)
  const [x,y,z,span]=center
  if(study)study.root.visible=true
  const hide=model.children.filter(o=>o.visible&&o!==(study?study.root:patient.organs.group))
  for(const o of hide)o.visible=false
  focusLight(span<109?center:null)
  fill.visible=true;fill.target.position.set(x,-y,z)
  fill.position.set(x+sin(f.yaw-.46)*690,-y+sin(f.pitch+.45)*558,z+cos(f.yaw-.46)*690)
  renderer.shadowMap.needsUpdate=true;shadowDress=''
  try{
   shot(view.getContext('2d'),...center,f.yaw,f.pitch,true,view.width/view.height,f.roll)
   f.camera=cam;f.lastStill=key
   if(study)study.draw(cam)
  }finally{
   if(study)study.root.visible=false
   fill.visible=false
   for(const o of hide)o.visible=true
  }
 }
 // A detached preview uses only the round form and current surface
 // state. It never enters the physics collection or changes a socket.
 const eyeStudies=[]
 function inspectEye(t,view,i){
  loose.update(t,true)
  const eyes=patient.eyes,part=eyes.parts[i]
  const {zoom,yaw,pitch,roll}=inspector
  const stamp=[i,zoom,yaw,pitch,roll,view.width,view.height,markRevision,s.detail].join('/')
  if(view.eyeStamp===stamp)return
  eyes.update(true)
  let globe=eyeStudies[i]
  if(!globe){
   globe=eyeStudies[i]=eyes.makeLoose(part)
   globe.quaternion.setFromUnitVectors(part.axis,new T.Vector3(0,0,1))
   globe.position.set(314,70,33)
   globe.visible=false;globe.raycast=()=>{}
   model.add(globe)
  }
  eyes.style(part,globe)
  const hidden=model.children.filter(o=>o.visible)
  for(const o of hidden)o.visible=false
  roomLights(false);focusLight(null)
  globe.visible=true
  try{
   shot(view.getContext('2d'),314,70,33,29.7*zoom,yaw,pitch,true,view.width/view.height,roll)
   view.eyeStamp=stamp
  }finally{
   shadowDress='';globe.visible=false
   for(const o of hidden)o.visible=true
  }
 }
 // The inset shares the same live attributes and material as the ward.
 // Cache only an index buffer. Rebuild on changed cuts, not on blinks.
 const crop=new T.BufferGeometry(),body=patient.mesh,source=body.geometry
 for(const [k,field] of Object.entries(source.attributes))crop.setAttribute(k,field)
 const cropIndex=new T.BufferAttribute(new Uint32Array(source.attributes.position.count*4),1)
 crop.setIndex(cropIndex)
 let cropVersion=-1,lastPortrait=-Infinity,portraits=0
 let prevBite=0,prevLeft=-1,prevRight=-1,prevJaw=0,prevX=0,prevY=0,prevTurn=0,prevRevision=-1,prevPixel=false,prevStatus
 // The inset and its enlarged view are relative to the shoulders.
 // Preserve head movement within the neck's range. A larger tilt carries
 // the camera along too, so it cannot end up looking down on the crown.
 const faceBasis=new T.Quaternion(),faceCenter=new T.Vector3()
 function faceShot(ctx){
  if(neckJoint.mark)faceBasis.copy(skull.quaternion)
  else{
   const frame=trunk.upper.frame
   if(frame)faceBasis.copy(frame.q)
   else faceBasis.identity()
   const angle=faceBasis.angleTo(skull.quaternion)
   if(angle>.44)faceBasis.slerp(skull.quaternion,1-.44/angle)
  }
  faceCenter.set(0,neckJoint.mark?2:12,0).applyQuaternion(faceBasis).add(skull.position)
  // Y is inverted in the scene graph but not in the simulation.
  faceBasis.x*=-1;faceBasis.z*=-1
  shot(ctx,faceCenter.x,faceCenter.y,faceCenter.z,117,0,0,false,1,0,0,faceBasis)
 }
 function inset(t){
  // The tracking target may already be neutral while the displayed
  // eyes and expression are still moving. Sample the actual face.
  const {eyes,bite,jaw}=patient.face,age=t-lastPortrait
  const direction=slackFace.active?slackFace:slackFace.drawn
  const distant=controls.state.distance>2260||patient.footwear?.hold
  const status=s.health<=0?2:+isDown(),change=prevRevision!==markRevision||s.pixel!==prevPixel||status!==prevStatus
  const express=Math.abs(bite-prevBite)>.042||Math.abs(eyes[0]-prevLeft)>.055||Math.abs(eyes[1]-prevRight)>.055||Math.abs(jaw-prevJaw)>.06
  const move=Math.abs(direction.x-prevX)+Math.abs(direction.y-prevY)+Math.abs(faceState.orientation-prevTurn)*6
  const hauling=busyPose()
  const loaded=slowScene&&s.far!==false
  const mobile=touch&&s.far!==false
  // Cap readbacks independently of room presentation. Never delay a
  // changed status or topology. Keep at least two samples per blink.
  if(simulation.webLoad&&!change&&!express&&age>=0&&age<(move>.022?121:292))return
  if(mobile&&!change&&age>=0&&age<(loaded||economy?76:49))return
  const due=distant&&!(status&&move>.022)?360:move>.022?(loaded?122:hauling||economy?96:software?83:mobile?68:32):
   quietView?600:software?510:economy?320:loaded?252:164
  if(age>=0&&!change&&!express&&age<due)return
  const {x,y,z}=skull.position
  const isolated=!neckJoint.mark&&!trunk.parts.length&&!turned(trunk.upper)&&
   Math.abs(x-314-trunk.upper.x)<29&&y-trunk.upper.y<79&&!simulation.chains.some(c=>
   c.nodes.some(n=>n.by>153&&n.y<y+95&&Math.abs(n.x-x)<94))
  // Use the static head crop when nothing else can cover the face.
  // Otherwise the portrait camera culls against all moving triangles,
  // retaining hands and any other foreground occluder in the frame.
  if(isolated){
   if(cropVersion!==source.index.version){
    const indices=source.index.array,Y=source.attributes.bindPoint.array,dst=cropIndex.array
    let k=0
    for(let i=0;i<source.drawRange.count;i+=3){
     const a=indices[i],b=indices[i+1],c=indices[i+2]
     if(Y[3*a+1]>159&&Y[3*b+1]>159&&Y[3*c+1]>159)continue
     dst[k++]=a;dst[k++]=b;dst[k++]=c
    }
    cropVersion=source.index.version
    cropIndex.clearUpdateRanges();cropIndex.addUpdateRange(0,k);cropIndex.needsUpdate=true
    crop.setDrawRange(0,k)
   }
   body.geometry=crop
  }
  try{
   // Present directly at the inset's source resolution. Going through
   // another canvas can synchronously wait on the GPU a second time.
   // Only the pixel filter needs a separate unprocessed frame.
   const canvas=document.getElementById('face'),side=s.pixel?700:targets.inset
   if(canvas.width!==side)canvas.width=canvas.height=side
   closeup=s.pixel?portraitRaw:canvas.getContext('2d')
   faceShot(closeup)
   if(s.pixel)showFace(closeup.canvas)
  }finally{body.geometry=source}
  lastPortrait=t;portraits++
  prevBite=bite;prevLeft=eyes[0];prevRight=eyes[1];prevJaw=jaw
  prevTurn=faceState.orientation;prevX=direction.x;prevY=direction.y
  prevRevision=markRevision;prevPixel=s.pixel;prevStatus=status
 }
 const neuroStudies=[],midline=[new T.Plane(new T.Vector3(-1,0,0),314)]
 function inspectNeuro(view,f=view.study){
  const i=+(f.mode===3)
  const w=Math.max(1,view.clientWidth),h=Math.max(1,view.clientHeight)
  const stamp=[f.mode,f.yaw,f.pitch,f.roll,f.zoom,f.revision,w,h].join('/')
  if(f.last===stamp)return
  const scale=Math.min(2.4,(software?770:1200)/Math.max(w,h))
  view.width=Math.round(w*scale);view.height=Math.round(h*scale)
  if(!neuroStudies[i]){
   const asset=i?makeOpticalSection(T):makeNeuroModel(T,true)
   asset.root.visible=false;asset.root.position.set(314,60,0)
   model.add(asset.root);neuroStudies[i]=asset
  }
  f.assets=neuroStudies[i]
  const hidden=model.children.filter(o=>o.visible)
  for(const o of hidden)o.visible=false
  roomLights(false);focusLight(null);f.assets.root.visible=true
  const planes=renderer.clippingPlanes
  try{
   if(f.section)renderer.clippingPlanes=midline
   shot(view.getContext('2d'),...arrangeNeuro(view,f))
   f.last=stamp
  }finally{
   renderer.clippingPlanes=planes
   f.assets.root.visible=false;shadowDress=''
   for(const o of hidden)o.visible=true
  }
 }
 // Limit fill rate only during sustained slow manipulation. Isolated
 // long tasks and resuming a tab never trigger a quality change.
 let interval=16.67,samples=0,slowScene=false,pressure=0,quality=0,motionView=false,economy=false,quietView=false,computeHeavy=0
 function busyPose(){
  if(s.far===false)return false
  const d=trunk.upper
  return slowScene||holdsBody(grab)||!!(grab||controls.carrying||ward.props.held||loose.held)&&(articulated(d)||Math.abs(d.x)+Math.abs(d.y)+Math.abs(d.z)>2)||
   s.selected===7&&typeof actions!=='undefined'&&actions.active?.i===7
 }
 function cadence(dt,pacer){
  simulation.webLoad=!!(simulation.webBudget&&touch&&pacer?.sustained&&!dialog.open)
  economy=!!pacer?.cool
  quietView=!!pacer?.quiet
  simulation.idleBudget=quietView
  computeHeavy+=.22*((pacer?.renderBound===false?1:0)-computeHeavy)
  if(!Number.isFinite(dt)||dt<1||s.far===false||dialog.open){
   interval=16.67;computeHeavy=samples=pressure=quality=0;slowScene=motionView=false;return
  }
  interval+=.14*(Math.min(dt,70)-interval)
  samples++
  // A pile of colliders often costs the most just after release. Let
  // pressure decay through that settling phase, but restore full quality
  // once the solver sleeps even on displays capped to 30 Hz.
  const working=grab||controls.moving||controls.carrying||coats?.moving||ward.props.casting||loose.moving||loose.held||
   patient.footwear?.moving||patient.precision.current||simulation.hinge||workshop?.active||workshop?.bath?.moving||workshop?.blood?.moving||
   typeof actions!=='undefined'&&actions.active||
   !restIsland.asleep&&!restIsland.still&&(simulation.contacts>=4||
    simulation.compressed>.15||trunk.upper.vz||trunk.upper.frame.omega.lengthSq()>.000001)
  pressure=working?6:Math.max(0,pressure-1)
  slowScene=pressure>0&&samples>=6&&interval>(slowScene?20:27)
  // Time-based hysteresis also matters on a display alternating between
  // 30 and 60 Hz. Re-uploading the index buffer on each crossing and
  // changing raster scale every frame would defeat the savings.
  motionView=slowScene&&interval>(motionView?26:32)
  quality=!slowScene?0:interval>(quality===2?43:50)?2:interval>(quality?30:36)?1:0
 }
 function roomPixels(native,css){
  const max=Math.min(size,native)
  // Pacing secondary passes, waiting in the background or letting an
  // object settle never changes the resolution of the resting camera.
  const busy=controls.moving||busyPose()||slowScene
  const level=slowScene?quality+1:0
  return wardPixels(max,css,s.quality,software,s.far!==false,busy,level,computeHeavy>.5)
 }
 function render(t,initial=false,clock){
  configureTargets()
  // Redistribute the old square pixel budget along the long edge.
  // Allocate only on an aspect bucket / mode change. Transient motion,
  // heat and overload still change only the viewport and scissor.
  const frame=typeof roomFrame!=='undefined'&&roomFrame.width?roomFrame:null
  if(dialog.open)display.hold()
  const stretch=!frame||dialog.open?1:frame.stretch
  const next=wardBuffer(maxSize,software,s.quality,s.economy)
  const extent=Math.round(next*stretch),short=Math.floor(next/stretch)
  const wide=frame&&frame.width>frame.height
  const width=wide?extent:short,height=wide?short:extent
  if(bufferWidth!==width||bufferHeight!==height){
   renderer.setSize(width,height,false);display.resize(next)
   bufferWidth=width;bufferHeight=height
  }
  size=next
  if(dialog.open&&el('neuroView')){inspectNeuro(el('neuroView'));return}
  const inside=dialog.open&&el('organView')
  if(inside&&organFocus){inspectInside(t,inside,organFocus);return}
  const studio=dialog.open&&el('dressView')
  if(studio){
   const {full,zoom,yaw,pitch,roll}=studio.pose
   const w=studio.clientWidth,h=studio.clientHeight
   if(!w||!h)return
   const res=Math.min(size,software?720:1120,Math.ceil(Math.max(w,h)*Math.min(2.25,Math.max(1.5,window.devicePixelRatio||1))))
   const scale=res/Math.max(w,h)
   const W=Math.max(1,Math.round(scale*w)),H=Math.max(1,Math.round(scale*h))
   // A stationary fitting, especially a close-up of the shoe rack,
   // needs no repeated full-scene render or WebGL-to-canvas readback.
   const combing=studio.pose.macro==='hair'&&patient.hair.extra.motion?.moving
   const still=!combing&&!patient.jewels?.moving&&(!s.motion||(studio.pose.feet||studio.pose.macro)&&!full)
   const edit=[fitToken(),cupSize(),patient.dyes.version,studio.edit,markRevision,!!s.detail,full,!!studio.pose.feet,
    zoom,yaw,pitch,roll,W,H,s.motion].join('|')
   if(studio.lastEdit===edit&&t>=studio.lastDraw&&(still||t-studio.lastDraw<(software?83:38)))return
   // A locked preview or a temporary inner-layer view never becomes
   // the equipped outfit. Restore even if WebGL loses its context.
   const equipped=s.outfit,designs=s.designs,palette=s.palette
   try{
    if(studio.designs){s.designs=studio.designs;s.palette=0}
    if(studio.fitting)s.outfit=studio.fitting
    update(t);roomLights(false);focusLight(null);refreshShadow(t)
    studio.lastEdit=edit;studio.lastDraw=t
    if(studio.width!==W||studio.height!==H){studio.width=W;studio.height=H}
    const zoomNails=studio.pose.macro==='nails'&&!full&&nailPortrait(T,patient,studio,W/H)
    if(zoomNails){
     const {basis,center,id}=zoomNails
     const hidden=model.children.filter(o=>o.visible&&o!==body&&!o.userData.lacquer)
     for(const o of hidden)o.visible=false
     focusLight(center)
     const [x,y,z,span]=center
     const d=new T.Vector3(-.52,.59,1).applyQuaternion(basis)
     bounce.position.set(x+d.x*450,-y+d.y*450,z+d.z*450)
     bounce.target.position.set(x,-y,z);bounce.intensity=1.03
     try{shot(studio.getContext('2d'),x,y,z,span*zoom,yaw,pitch,true,W/H,roll,id,basis)}
     finally{
      bounce.target.position.set(314,-305,0)
      for(const o of hidden)o.visible=true
     }
    }else if(studio.salon&&!full){
     // The camera orbits the local head, even after a roll or a fall.
     const {dx=0,dy,dz,span,width}=studio.salon
     const center=new T.Vector3(dx,dy,dz).applyMatrix4(skull.matrix)
     const basis=skull.quaternion.clone()
     basis.x*=-1;basis.z*=-1
     const size=Math.max(span,width*H/W)*zoom
     if(size<130)focusLight([center.x,center.y,center.z,size])
     shot(studio.getContext('2d'),center.x,center.y,center.z,size,yaw,pitch,true,W/H,roll,0,basis)
    }else if(studio.pose.macro==='headwear'&&!full){
     const {x,y,z}=skull.position
     shot(studio.getContext('2d'),x,y-4,z,Math.max(157,145*H/W)*zoom,yaw,pitch,true,W/H,roll)
     studio.hatCamera=cam
    }else if(studio.jewelSlot&&!full&&patient.jewels){
     const {center,span,basis}=patient.jewels.focus(studio.jewelSlot,true)
     shot(studio.getContext('2d'),center.x,center.y,center.z,Math.max(span,span*.92*H/W)*zoom,yaw,pitch,true,W/H,roll,0,basis)
     // The same orthographic camera is reused for the portrait inset.
     if(studio.jewelCamera)studio.jewelCamera.copy(cam)
     else studio.jewelCamera=cam.clone()
    }else if(studio.coatView&&!full){
     const span=Math.max(353,220*H/W)*zoom
     shot(studio.getContext('2d'),314,150,5,span,yaw,pitch,true,W/H,roll)
    }else if(studio.stockingView&&!full){
     const span=Math.max(442,205*H/W)*zoom
     shot(studio.getContext('2d'),314,387,2,span,yaw,pitch,true,W/H,roll)
    }else if(studio.pose.feet&&!full){
     const {x,y,z,spread}=footwearFrame()
     const high=footwearRise()
     const span=Math.max(170+high*1.12,spread+94,(spread+87)*H/W)*zoom
     shot(studio.getContext('2d'),x,y-(high*.51+3),z,span,yaw,pitch,true,W/H,roll)
    }else{
     const span=Math.max(full?713:428,190*H/W)*zoom
     shot(studio.getContext('2d'),314,full?316:190,3,span,yaw,pitch,true,W/H,roll)
    }
   }finally{s.outfit=equipped;s.designs=designs;s.palette=palette}
   return
  }
  const viewer=dialog.open&&el('modelView'),zoom=dialog.open&&el('faceZoom')
  if(dialog.open&&!viewer&&!zoom){
   const view=el('instrumentView')
   if(view)instruments.present(t,renderer,view)
   return
  }
  if(viewer&&inspector.globe>=0){inspectEye(t,viewer,inspector.globe);return}
  const faceView=viewer&&inspector.mode===2
  update(t,faceView?previewLids(t):null,null,faceView&&inspector.bite)
  if(clock)clock.posed=performance.now()
  roomLights(false)
  const part=viewer&&inspector.mode>=3?
   inspector.mode>=5?footView(inspector.mode):handView(inspector.mode-2):null
  let portrait=null
  if(faceView){
   // Shift the pivot from the middle of the skull to the eye plane
   // on zoom. A close side view should keep both lids in the frame.
   const f=headPose(),p={},k=footSoft(.94,.53,inspector.zoom)
   placeHeadPoint(p,f,0,10,22*k)
   portrait=[p.x,p.y,p.z,143]
  }
  focusLight(part||(portrait&&inspector.zoom<.82?portrait:null),!viewer&&!zoom)
  if(viewer||zoom){
   refreshShadow(t)
   const mode=inspector.mode
   if(zoom)faceShot(zoom.getContext('2d'))
   else{
    const center=part||portrait||(mode===0?[314,299,0,614]:inspector.torso?[314,191,5,210]:[314,156,0,310])
    center[3]*=inspector.zoom
    shot(viewer.getContext('2d'),...center,inspector.yaw,inspector.pitch,false,viewer.width/viewer.height,inspector.roll,
     mode<3?0:mode<5?mode-2:mode)
    if(inspector.bones&&mode>=3)drawJointGuide(viewer.getContext('2d'),cam,mode<5?mode-2:mode)
   }
   return
  }
  // The portrait reads the WebGL canvas into a smaller one. Never force
  // this synchronous readback in front of the first playable room frame.
  if(initial)el('portrait').classList.add('awaiting')
  else if(!s.faceFolded&&el('showUI')?.hidden!==false){
   inset(t)
   if(portraits===1&&typeof window!=='undefined')el('portrait').classList.remove('awaiting')
  }
  ward.location?.sync()
  roomLights(true);controls.place()
  const state=controls.state,eye=controls.camera.position
  if(state.center.y< -402)footBounce(-state.center.y,(eye.y-state.center.y)/state.distance,
   (eye.z-state.center.z)/state.distance)
  haze.near=controls.state.distance-90;haze.far=haze.near+1590
  waste.tick(t)
  const view=frame?frame.view(controls.camera):controls.camera
  const machine=ward.machine,device=machine?.current
  if(device?.key==='wheel'||device?.axial||device?.pendingDoor)machine.present(patient)
  ward.update(t,view,patient.organs.state,patient.mesh,loose)
  const {monitor,supply}=ward.fixtures.byName
  pulse.visible=monitor.group.visible;warmth.visible=supply.group.visible
  pulse.position.set(monitor.x-43,-monitor.y+4,75)
  warmth.position.set(supply.x+25,-supply.y,108)
  if(ward.location?.active){
   customLighting=true
   ward.location.lights(t,scene,haze,dome,keyLight,rimLight,bounce,pulse,warmth)
  }
  refreshShadow(t)
  // Do not shade more pixels than the panel can display. Keep extra
  // coverage for antialiasing, especially at a high device pixel ratio.
  const long=frame?Math.max(frame.width,frame.height):size
  const ratio=typeof devicePixelRatio==='number'?devicePixelRatio:1
  const limit=frame?Math.min(width*long/frame.width,height*long/frame.height):size
  const res=Math.round(Math.min(limit,stretch*roomPixels(Math.max(576,Math.ceil(long*ratio*1.15/stretch)),frame?long/stretch:0)))
  const w=frame?Math.max(1,Math.round(res*frame.width/long)):res
  const h=frame?Math.max(1,Math.round(res*frame.height/long)):res
  renderer.setViewport(0,0,w,h);renderer.setScissor(0,0,w,h);renderer.setScissorTest(true)
  if(clock){clock.width=w;clock.height=h}
  instruments?.update(t)
  const pixels=frame?res*frame.span/long:res
  const geometry=distanceView.select(controls.state.distance,pixels,motionView)
  body.geometry=geometry===source&&controls.state.distance<610?closeView.begin():geometry
  const simpleShoes=distanceView.stats.distant&&!patient.footwear?.moving
  if(simpleShoes)patient.footwear?.distanceView(true)
  const profile=simulation.profile,started=profile?performance.now():0
  if(profile&&renderer.shadowMap.needsUpdate)profile.shadowFrames++
  if(anchors?.rows.length)anchors.show(typeof overlay==='undefined'||!overlay?.clearView?.active)
  try{
   renderer.render(scene,view)
   profile?.submitted('room',started,renderer)
  }finally{
   anchors?.show(false)
   if(simpleShoes)patient.footwear?.distanceView(false)
   body.geometry=source
   instruments?.hide()
  }
  const present=profile?performance.now():0
  display.show(w,h)
  if(profile)profile.render.present+=performance.now()-present

 }
 return {render,cadence,model,renderer,controls,ward,scene,patient,headwear,coats,instruments,loose,remnants,workshop,field,waste,anchors,distanceView,closeView,get portraitFrames(){return portraits}}
}
const samplePad=surface
const inspector={mode:0,palmar:false,bones:false,yaw:0,pitch:0,roll:0,zoom:1,lids:0,epoch:0,bite:false,globe:-1,torso:false,plantar:false,medial:false}
// Preview only affects the model-view pass. It never writes blink,
// injuries, consciousness or any other field of the simulation.
function previewLids(t){
 const i=inspector.lids
 if(!i)return null
 if(i<=2)return i*.5
 const u=Math.max(0,t-inspector.epoch)%7540
 return blinkAt(u-215,true)
}
// A browser can suppress the first synthetic click immediately after a
// fast swipe. Accept that tap on release, ignoring its duplicate click.
// Keep keyboard and mouse activation, drag-out and cancellation intact.
function viewerAction(button,action,whileHeld=null){
 let tap=null,last=-Infinity,consumed=false
 // Opening a dialog or hiding a progress button on pointerup changes
 // the element underneath the finger. Stop the subsequent emulated click
 // at its original touchend, before it can activate the new element.
 button.addEventListener('touchend',e=>{
  if(consumed&&e.cancelable)e.preventDefault()
  consumed=false
 },{passive:false})
 button.onpointerdown=e=>{
  consumed=false
  // While the primary touch is captured on the 3D surface, a second
  // finger can tap the camera controls without ending a fine grip.
  tap=e.pointerType==='touch'&&(e.isPrimary||whileHeld?.())?e:null
 }
 button.onpointercancel=()=>{tap=null}
 button.onpointerup=e=>{
  if(tap?.pointerId!==e.pointerId)return
  const start=tap;tap=null
  if(Math.hypot(e.clientX-start.clientX,e.clientY-start.clientY)>9)return
  if(!button.contains(document.elementFromPoint(e.clientX,e.clientY)))return
  last=e.timeStamp;consumed=true
  action()
 }
 button.onclick=e=>{
  if(e.detail&&e.timeStamp-last<400&&(e.pointerType==='touch'||e.sourceCapabilities?.firesTouchEvents))return
  action()
 }
}
function inspectionInput(view,state,onChange=()=>{},handles){
 const active=new Map()
 function cursor(e){return {x:e.clientX,y:e.clientY}}
 function scale(f){state.zoom=clamp(state.zoom*f,.42,1.6);onChange()}
 view.onwheel=e=>{
  e.preventDefault()
  if(handles?.adjust(0,0,-.23*e.deltaY*(e.deltaMode?16:1)))return
  scale(Math.exp(clamp(e.deltaY*(e.deltaMode?16:1)*.0013,-.42,.42)))
 }
 view.onpointerdown=e=>{
  view.setPointerCapture(e.pointerId);active.set(e.pointerId,cursor(e))
  if(active.size===1)handles?.start(e)
  else handles?.cancel()
 }
 view.onpointermove=e=>{
  const pos=active.get(e.pointerId)
  if(!pos)return
  const old=active.size===2?fingerPair(active):null
  active.set(e.pointerId,cursor(e))
  if(old){
   const now=fingerPair(active)
   state.roll=wrap(state.roll+pairTurn(old,now,7))
   scale(pairZoom(old,now,7));return
  }
  if(active.size!==1)return
  const x=e.clientX-pos.x,y=e.clientY-pos.y,c=Math.cos(state.roll),s=Math.sin(state.roll)
  if(handles?.adjust(x,y))return
  state.yaw+=(x*c+y*s)*.013
  state.pitch=clamp(state.pitch+(y*c-x*s)*.007,-1.48,1.48)
 }
 view.onlostpointercapture=view.onpointercancel=view.onpointerup=e=>{
  if(active.delete(e.pointerId))handles?.cancel(e.type!=='pointerup')
 }
 return active
}
// The viewer reuses the in-game grip and articulation solvers. Positions
// in the chart belong to the most recently rendered canvas, never to a
// camera that may already be drawing the ward or the face close-up.
const jointCharts=new WeakMap()
function jointHandles(view,title){
 let held=null
 const label=()=>inspector.mode>=3&&inspector.bones?'拖关节 · 空白处转动':'弥生 · 3D 模型'
 function cancel(){
  if(!held)return
  const {precision,grip,pin,hinge}=held
  if(hinge&&simulation.hinge===hinge)simulation.hinge=null
  if(grip&&precision.current===grip)precision.release(false)
  if(pin&&pin.e.arch.controls===pin)pin.e.arch.controls=null
  held=null
  view.style.cursor=''
  title.textContent=label()
 }
 function reset(){
  cancel()
  jointCharts.delete(view)
 }
 function start(ev){
  cancel()
  const chart=jointCharts.get(view)
  if(!inspector.bones||!chart||inspector.mode<3||ev.button!==0)return
  const {e,id,targets}=chart
  if(id!==(inspector.mode>=5?inspector.mode:inspector.mode-2)||e.pincer||e.arch.controls)return
  const area=view.getBoundingClientRect()
  const x=ev.clientX-area.left-view.clientLeft,y=ev.clientY-area.top-view.clientTop
  const sx=view.clientWidth/view.width,sy=view.clientHeight/view.height
  let best=ev.pointerType==='touch'?15:9,hit
  for(const item of targets){
   const p=item.p,d=Math.hypot(x-sx*p[0],y-sy*p[1])
   if(p[2]<-1||p[2]>1||d>best+.1)continue
   if(hit&&d>=best-.1&&hit.p[2]<p[2])continue
   hit=item;best=d
  }
  if(!hit)return
  const {f,j,length,along}=hit,hand=e.arch.hand
  const precision=avatar.patient.precision
  let pin=null,grip=null
  if(j===-1){
   if(!e.a.invMass||!e.b.invMass)return
   const hinge=simulation.hinge=articulation.hinge(e,chart.front)
   title.textContent=(side(id)>0?'左':'右')+(hand?'手腕':'脚踝')+' · 屈伸与侧偏'
   held={hinge,precision,chart,scale:chart.unit/sy,offset:new THREE.Vector3(),limit:.79*e.len}
   view.style.cursor='grabbing'
   return
  }
  if(j===0){
   const [u,v,w]=e.arch.base[f]
   pin=articulation.control(e,u,v,w)
   if(!pin)return
   pin.ray=f
  }else{
   const op={e,f,joint:j,length,along:along/length,chain:e.digits[f],zone:hand?'finger':'toe'}
   grip=precision.begin(op,{})
  }
  const ray=hand?['食指','中指','无名指','小指','拇指'][f]:['拇趾','第二趾','第三趾','第四趾','第五趾'][f]
  const part=hit.mid?'足弓':j?(j===1?'近节':j===e.digits[f].length?'末节':'中节'):hand?'掌骨':'跖骨'
  title.textContent=(side(id)>0?'左':'右')+ray+' · '+part
  held={grip,pin,precision,hit,chart,scale:chart.unit/sy,offset:new THREE.Vector3(),limit:grip?.range||15}
  view.style.cursor='grabbing'
 }
 function adjust(dx,dy,dz=0){
  if(!held)return false
  const {offset,scale,precision,chart,pin,grip,hinge,limit}=held
  if(!inspector.bones||grip&&precision.current!==grip){cancel();return false}
  // Incremental travel saturates at the joint stop. Pulling back after
  // overshooting the screen edge immediately reverses the force.
  offset.addScaledVector(chart.right,dx*scale).addScaledVector(chart.up,-dy*scale)
   .addScaledVector(chart.front,dz*scale).clampLength(0,limit)
  if(hinge)articulation.steer(hinge,offset)
  else if(pin)articulation.pull(pin,offset,0)
  else precision.move(offset,0,grip)
  return true
 }
 return {start,cancel,reset,adjust}
}
// Small inspection overlay, drawn only on the model canvas. Project the
// live joint coordinates through the exact orbit camera, including roll.
// Cool = palm / midfoot, gold = phalanx, orange = contact or pull.
function drawJointGuide(g,cam,id){
 const body=rig[id],c=body.parts.at(-1),e=c.edges.at(-1),q=e.arch
 if(!q||!e.volume||c.gone)return
 const {cy,sy,cp,sp,spin}=e.volume,a=e.a,o=nodeHeight(id,a)
 const roll=(c.free?spin:e.roll||0)+(e.mount||0),cr=Math.cos(roll),sr=Math.sin(roll)
 const W=g.canvas.width,H=g.canvas.height,d=side(id),V=THREE.Vector3
 const project=(x,y,z)=>{
  const p=new V(x,-y,z).project(cam)
  return [(1+p.x)*W*.5,(1-p.y)*H*.5,p.z]
 }
 function local(x,y,z){
  const u=d*x*cr-z*sr,v=d*x*sr+z*cr,t=y*cp-v*sp
  return project(a.x+cy*u-sy*t,a.y+sy*u+cy*t,o+y*sp+v*cp)
 }
 const lines=[],joints=[],targets=[],base=local(0,0,0),A=q.mat
 const axis=i=>new V().setFromMatrixColumn(cam.matrixWorld,i)
 jointCharts.set(g.canvas,{e,id,targets,unit:(cam.top-cam.bottom)/cam.zoom/H,right:axis(0),up:axis(1),front:axis(2)})
 const dark='rgba(25,29,41,.68)',cool='#95ebdc',gold='#ffdc94',hot='#ff8d66'
 const link=(u,v,ink,r=6)=>{
  lines.push({a:u,b:v,ink})
  joints.push({p:v,r,ink})
 }
 const distal=q.hand?null:e.foot?.points
 if(!e.contacts&&!distal)return
 targets.push({p:base,f:-1,j:-1})
 joints.push({p:base,r:9,ink:simulation.hinge?.e===e?hot:cool})
 for(let f=0;f<5;f++){
  const k=f*12,ray=q.ray[f],limit=body.limits?.[f]
  const contact=i=>{
   const t=ray.touch[i]
   if(i===0&&q.controls?.ray===f)return true
   if(i>0&&e.pincer?.op.f===f&&e.pincer.op.joint===i)return true
   return Math.max(Math.abs(t.normal),Math.abs(t.across),Math.abs(t.along))>.052
  }
  const helpers=[],active=q.controls?.ray===f?hot:cool
  let pivot
  if(q.hand&&f===4)pivot=local(-5.9,3.9,-.68)
  else{
   const [x,y,z]=q.pivots[f]
   const off=j=>A[j]*x+A[j+1]*y+A[j+2]*z+A[j+3]
   pivot=local(x+off(k),y+off(k+4),z+off(k+8))
  }
  if(q.hand)link(base,pivot,active,5)
  else{
   const arch=q.midfoot[f],neck=arch.neck
   let joint=local(arch.x,arch.y,arch.z)
   link(base,joint,active,4)
   helpers.push(joint)
   if(neck){
    const [x,y,z]=neck,M=q.proximal
    const off=j=>M[j]*x+M[j+1]*y+M[j+2]*z+M[j+3]
    const mid=local(x+off(k),y+off(k+4),z+off(k+8))
    link(joint,mid,active,4)
    joint=mid
    helpers.push(mid)
   }
   link(joint,pivot,active,5)
  }
  const row=q.hand?e.contacts[f]:distal[f],map=p=>q.hand?project(p.x,p.y,p.z):local(p.x,p.y,p.z)
  const root=q.hand?row.root:row[0]
  let from=map(root),along=0
  link(pivot,from,contact(0)?hot:cool,7)
  const baseTarget=targets.length
  targets.push({p:from,f,j:0})
  for(let j=0;j<e.digits[f].length;j++){
   const next=q.hand?row[j]:row[j+1],to=map(next)
   const length=q.hand?handBones[f][5][j]:Math.hypot(next.x-row[j].x,next.y-row[j].y,next.z-row[j].z)
   if(limit&&along+length>limit){
    const end=to.map((v,k)=>lerp(from[k],v,clamp((limit-along)/length,0,1)))
    link(from,end,contact(j+1)?hot:gold,3)
    if(limit-along>1)targets.push({p:end,f,j:j+1,along:limit})
    break
   }
   link(from,to,contact(j+1)?hot:gold,j+1===e.digits[f].length?3:5)
   along+=length;from=to
   targets.push({p:to,f,j:j+1,along})
  }
  // Keep the material distance to a cut, even in a foreshortened view.
  let total=0
  for(let j=0;j<e.digits[f].length;j++){
   const n=row[j],m=row[j+1]
   total+=q.hand?handBones[f][5][j]:Math.hypot(m.x-n.x,m.y-n.y,m.z-n.z)
  }
  for(let i=baseTarget+1;i<targets.length;i++)targets[i].length=total
  targets.push({p:pivot,f,j:0})
  for(const p of helpers)targets.push({p,f,j:0,mid:true})
 }
 g.save();g.setTransform(1,0,0,1,0,0)
 g.lineCap='round'
 lines.sort((l,r)=>r.a[2]+r.b[2]-l.a[2]-l.b[2])
 for(const line of lines){
  const {a,b,ink}=line
  g.beginPath();g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1])
  g.strokeStyle=dark;g.lineWidth=7;g.stroke()
  g.strokeStyle=ink;g.lineWidth=3.6;g.stroke()
 }
 joints.sort((l,r)=>r.p[2]-l.p[2])
 for(const {p,r,ink} of joints){
  g.beginPath();g.arc(p[0],p[1],r,0,Math.PI*2)
  g.fillStyle=ink;g.strokeStyle='#26313e';g.lineWidth=3;g.stroke();g.fill()
 }
 g.restore()
}
function openModel(start,returnView){
 openPanel('<span id="viewerName">弥生 · 3D 模型</span>',`
  <canvas id="modelView" width="740" height="900" aria-label="拖动旋转人物，双指可扭转或缩放，滚轮缩放"></canvas>
  <div class="views"><button>全身</button><button>上身</button><button>面部</button><button>右手</button><button>左手</button><button>右脚</button><button>左脚</button><button class="front">正面</button></div>
  <div class="hint">拖动旋转 · 双指扭转或缩放 · 正面复位</div>
  <div id="fitPoses" class="poseRow" role="group" aria-label="原位换装与躯干特写" hidden>
   <button title="切换上身与躯干构图" aria-pressed="false">躯干</button>
  </div>
  <div id="eyePoses" class="poseRow" role="group" aria-label="眼睑开合与特写" hidden>
   <button>自然</button><button>半闭</button><button>闭眼</button><button title="缓慢合眼、停留、再睁开">慢放</button><button>特写</button><button title="查看独立的左右眼球">眼球</button><button id="jawPose" title="预览咬紧牙齿" aria-pressed="false">咬牙</button>
  </div>
  <div id="globePoses" class="poseRow" role="group" aria-label="眼球检视" hidden>
   <button>右眼<small></small></button><button>左眼<small></small></button>
   <button title="从背面观察">背面</button><button>回面部</button><button id="opticalTab">剖面</button>
  </div>
  <div id="handPoses" class="poseRow" role="group" aria-label="手部动作与特写" hidden>
   <button>自然</button><button>伸展</button><button>拢掌</button><button>分指</button><button>对掌</button><button>特写</button><button aria-pressed="false" title="切换手背与掌心">掌心</button>
   <button aria-pressed="false" title="青色为掌骨，金色为指骨，橙色表示受力">骨架</button>
  </div>
  <div id="footPoses" class="poseRow" role="group" aria-label="脚趾动作与特写" hidden>
   <button>自然</button><button>伸展</button><button>蜷曲</button><button>分趾</button><button>特写</button><button aria-pressed="false" title="切换脚背与足底">足底</button><button aria-pressed="false" title="从内侧查看足弓与拇趾">内侧</button>
   <button aria-pressed="false" title="青色为跖骨，金色为趾骨，橙色表示受力">骨架</button>
  </div>`)
 const enter=document.createElement('button')
 enter.id='inspectOrgans';enter.textContent='器官 ↗'
 el('close').before(enter)
 viewerAction(enter,()=>{
  const {mode,torso,zoom,yaw,pitch,roll}=inspector
  releaseView()
  openOrgans(mode===1?{torso,zoom,yaw,pitch,roll}:null)
 })
 const view=el('modelView'),poses=el('footPoses'),hint=panel.querySelector('.hint')
 const hands=el('handPoses'),keys=hands.querySelectorAll('button')
 const choices=poses.querySelectorAll('button'),detail=choices[4]
 const eyes=el('eyePoses'),lids=eyes.querySelectorAll('button')
 const globes=el('globePoses'),sides=globes.querySelectorAll('button')
 const title=el('viewerName'),faceLabel=view.getAttribute('aria-label')
 Object.assign(inspector,{mode:0,palmar:false,bones:false,yaw:.28,pitch:0,roll:0,zoom:1,lids:0,bite:false,globe:-1,torso:false,plantar:false,medial:false})
 const fit=el('fitPoses'),crop=fit.lastElementChild
 const wardrobeButtons=new Map(),prefix=document.createElement('span')
 prefix.textContent='换装 · '
 function showOutfit(){
  title.replaceChildren(prefix,looks[s.outfit]?.label||(s.outfit==='none'?'人偶素体':'自由搭配'))
  for(const [name,b] of wardrobeButtons)b.setAttribute('aria-pressed',name===s.outfit&&designToken()==='0')
  mix.setAttribute('aria-pressed',!looks[s.outfit]||designToken()!=='0')
 }
 for(const [name,look] of Object.entries(looks)){
  const b=document.createElement('button')
  b.textContent=look.short
  b.title='换上'+look.label
  b.setAttribute('aria-label',b.title)
  wardrobeButtons.set(name,b)
  viewerAction(b,()=>{wearPreset(name);showOutfit()})
  fit.insertBefore(b,crop)
 }
 const mix=document.createElement('button')
 mix.textContent='混搭';mix.id='mixLook';mix.title='在衣橱中搭配单件与配色'
 viewerAction(mix,()=>{
  const {yaw,pitch,roll,zoom,torso}=inspector
  releaseView();openWardrobe({yaw,pitch,roll,zoom,torso})
 })
 fit.insertBefore(mix,crop)
 function frameTorso(on){
  inspector.torso=on
  crop.setAttribute('aria-pressed',on)
  crop.textContent=on?'拉远':'躯干'
  crop.title=on?'查看完整上身':'放大躯干'
 }
 viewerAction(crop,()=>{frameTorso(!inspector.torso);inspector.zoom=1})
 let facePose=null
 function showGlobe(i){
  if(!facePose){
   const {yaw,pitch,roll,zoom}=inspector
   facePose={yaw,pitch,roll,zoom}
   Object.assign(inspector,{yaw:0,pitch:0,roll:0,zoom:1})
  }
  inspector.globe=i
  eyes.hidden=true;globes.hidden=false
  const parts=avatar.patient.eyes.parts
  title.textContent='眼球 · '+parts[i].label
  view.setAttribute('aria-label',parts[i].label+'模型，拖动旋转，双指或滚轮缩放')
  for(const p of parts){
   const b=sides[p.index]
   b.setAttribute('aria-pressed',p.index===i)
   b.querySelector('small').textContent=outsideBody(p.key)?'已移出':'支撑 '+Math.round(100*(1-p.damage))+'%'
  }
 }
 function leaveGlobe(){
  if(!facePose)return
  Object.assign(inspector,facePose,{globe:-1})
  view.eyeStamp=null;facePose=null
  title.textContent='弥生 · 3D 模型'
  view.setAttribute('aria-label',faceLabel)
  globes.hidden=true;eyes.hidden=false
  showDetail()
 }
 for(let i=0;i<2;i++)viewerAction(sides[i],()=>showGlobe(i))
 viewerAction(sides[2],()=>Object.assign(inspector,{yaw:Math.PI,pitch:0,roll:0,zoom:1}))
 viewerAction(sides[3],leaveGlobe)
 viewerAction(el('opticalTab'),()=>{
  const side=inspector.globe
  releaseView()
  openNeuro(3,()=>openModel('globe',{side:side?'left':'right'}))
 })
 function setLids(i){
  setBite(false)
  inspector.lids=i;inspector.epoch=performance.now()
  for(let j=0;j<4;j++)lids[j].setAttribute('aria-pressed',i===j)
 }
 function setBite(enabled){
  inspector.bite=enabled;lids[6].setAttribute('aria-pressed',enabled)
  for(let j=0;j<4;j++)lids[j].setAttribute('aria-pressed',!enabled&&inspector.lids===j)
 }
 for(const i of [1,3,6])lids[i].disabled=isDown()
 lids.forEach((b,i)=>viewerAction(b,()=>{
  if(i<4)setLids(i)
  else if(i===6)setBite(!inspector.bite)
  else if(i===5)showGlobe(0)
  else{inspector.zoom=inspector.zoom<.72?1:.556;showDetail()}
 }))
 let foot=null,hand=null
 function setHandPose(i){
  if(hand)hand.handPose=i
  for(let j=0;j<5;j++)keys[j].setAttribute('aria-pressed',j===i)
 }
 function lookAtPalm(on){
  const {a,b,id}=hand
  const r=(hand.roll||0)+(hand.mount||0),yaw=downAngle(a,b)
  const s=Math.sin(yaw),c=Math.cos(yaw),p=Math.atan2(nodeHeight(id,b)-nodeHeight(id,a),dist(a,b))
  const h=Math.cos(r)*Math.sin(p),u=Math.sin(r),sign=on?-1:1
  inspector.yaw=Math.atan2(sign*(s*h-c*u),sign*Math.cos(r)*Math.cos(p))
  inspector.pitch=clamp(Math.asin(clamp(sign*(s*u+c*h),-1,1)),-1.53,1.53)
  inspector.palmar=on;inspector.roll=0
  keys[6].textContent=on?'手背':'掌心'
  keys[6].setAttribute('aria-pressed',on)
 }
 function showBones(on){
  handles.reset()
  inspector.bones=on
  if(inspector.mode>=3)title.textContent=on?'拖关节 · 空白处转动':'弥生 · 3D 模型'
  view.setAttribute('aria-label',on?'拖动关节，大圆点控制手腕或脚踝，拖动空白处转动，双指缩放':faceLabel)
  for(const button of [keys[7],choices[7]])button.setAttribute('aria-pressed',on)
 }
 keys.forEach((button,i)=>viewerAction(button,()=>{
  if(i<5)setHandPose(i)
  else if(i===5){inspector.zoom=inspector.zoom<.72?1:.56;showDetail()}
  else if(i===6)lookAtPalm(!inspector.palmar)
  else showBones(!inspector.bones)
 }))
 function footAngle(i,plantar,medial=false){
  const e=rig[i].parts.at(-1).edges.at(-1),a=e.a,b=e.b
  const yaw=downAngle(a,b),pitch=Math.atan2(nodeHeight(i,b)-nodeHeight(i,a),dist(a,b))
  const c=Math.cos(yaw),s=Math.sin(yaw),p=Math.sin(pitch),q=Math.cos(pitch)
  // Resolve the plantar normal in the *current* ankle frame, including
  // foot roll. No fixed camera angle or change to the simulation pose.
  const lateral=plantar?-.628:.55,along=plantar?.778:-.835
  const u=-lateral*Math.sin(e.roll||0),h=lateral*Math.cos(e.roll||0),v=along*q-h*p
  inspector.yaw=Math.atan2(u*c-s*v,h*q+along*p)
  inspector.pitch=clamp(Math.asin(clamp(-s*u-c*v,-1,1)),-1.48,1.48)
  inspector.roll=0
  if(medial){
   // Rotate into the live ankle frame rather than looking along a
   // fixed world axis. Level the heel-to-toe line for both sides.
   const V=THREE.Vector3,d=i===5?1:-1
   const x=new V(c,-s,0),y=new V(-s*q,-c*q,p),z=new V(s*p,c*p,q)
   const ca=Math.cos(e.roll||0),sa=Math.sin(e.roll||0)
   const top=z.clone().multiplyScalar(ca).addScaledVector(x,-sa)
   const axis=y.clone().multiplyScalar(soleC).addScaledVector(top,soleD)
   const normal=x.multiplyScalar(ca).addScaledVector(z,sa).multiplyScalar(d)
   normal.addScaledVector(y,.078*soleD).addScaledVector(top,-.078*soleC).normalize()
   const yaw=inspector.yaw=Math.atan2(normal.x,normal.z)
   const pitch=inspector.pitch=clamp(Math.asin(normal.y),-1.53,1.53)
   const dx=axis.x*Math.cos(yaw)-axis.z*Math.sin(yaw)
   const dy=axis.y*Math.cos(pitch)-(axis.x*Math.sin(yaw)+axis.z*Math.cos(yaw))*Math.sin(pitch)
   inspector.roll=Math.atan2(-d*dy,-d*dx)
  }
  inspector.medial=medial
  choices[6].setAttribute('aria-pressed',medial)
  inspector.plantar=plantar
  choices[5].setAttribute('aria-pressed',plantar)
  choices[5].textContent=plantar?'脚背':'足底'
 }
 function setPose(q){
  if(foot)foot.pose=q
  for(let j=0;j<4;j++)choices[j].setAttribute('aria-pressed',q===j)
 }
 function showDetail(){
  const on=inspector.zoom<.72
  detail.setAttribute('aria-pressed',on)
  detail.textContent=on?'整足':'特写'
  keys[5].setAttribute('aria-pressed',on)
  keys[5].textContent=on?'整手':'特写'
  lids[4].setAttribute('aria-pressed',on)
  lids[4].textContent=on?'全脸':'特写'
 }
 choices.forEach((b,j)=>viewerAction(b,()=>{
  if(j<4)setPose(j)
  else if(j===7)showBones(!inspector.bones)
  else if(j===5)footAngle(inspector.mode,!inspector.plantar)
  else if(j===6)footAngle(inspector.mode,false,!inspector.medial)
  else{inspector.zoom=inspector.zoom<.72?1:.465;showDetail()}
 }))
 function releaseView(event){
  // A queued close event may arrive after another view has opened.
  if(event&&dialog.open&&view.isConnected)return
  dialog.removeEventListener('close',releaseView)
  handles.reset()
  if(foot)foot.pose=0
  if(hand)hand.handPose=0
  if(event&&dialog.open)return
  inspector.palmar=inspector.bones=false
  inspector.plantar=inspector.medial=false
  inspector.lids=0;inspector.bite=false;inspector.globe=-1
 }
 dialog.addEventListener('close',releaseView)
 const handles=jointHandles(view,title)
 inspectionInput(view,inspector,showDetail,handles)
 const items=panel.querySelectorAll('.views button')
 function choose(i){
   handles.reset()
   if(items[i].classList.contains('front')){
    if(foot)footAngle(inspector.mode,false)
    if(hand)lookAtPalm(false)
    Object.assign(inspector,{yaw:0,pitch:0,roll:0,zoom:1})
    showDetail()
    return
   }
   leaveGlobe()
   inspector.roll=0;inspector.zoom=1;showDetail()
   const pose=foot?.pose||0,handPose=hand?.handPose||0
   if(hand)hand.handPose=0
   hand=i===3||i===4?rig[i-2].parts.at(-1).edges.at(-1):null
   hands.hidden=!hand
   if(hand)setHandPose(handPose)
   if(foot)foot.pose=0
   foot=i>=5?rig[i].parts.at(-1).edges.at(-1).foot:null
   poses.hidden=!foot;eyes.hidden=i!==2;fit.hidden=i!==1;hint.hidden=i!==0
   frameTorso(false)
   if(i===1)showOutfit()
   else title.textContent='弥生 · 3D 模型'
   if(i===2||inspector.lids)setLids(0)
   setBite(false)
   if(i>=5){
    setPose(pose)
    footAngle(i,!!inspector.plantar,inspector.medial)
   }else if(i>=3){
    lookAtPalm(inspector.palmar)
   }else if(inspector.mode>=3){inspector.yaw=.23;inspector.pitch=0}
   inspector.mode=i;showBones(i>=3&&inspector.bones);items.forEach((o,j)=>o.setAttribute('aria-pressed',i===j))
 }
 items.forEach((b,i)=>{
  b.setAttribute('aria-pressed',i===0)
  viewerAction(b,()=>choose(i))
 })
 if(['sole','arch','foot','hand'].includes(start)){
  const finger=start==='hand',i=(finger?3:5)+(returnView?.side==='left'?1:0)
  choose(i)
  const name=returnView?.pose
  if(finger){
   setHandPose(Math.max(0,['rest','extend','cup','spread','oppose'].indexOf(name)))
   if(returnView?.palm)lookAtPalm(true)
  }else{
   setPose(Math.max(0,['rest','extend','curl','spread'].indexOf(name)))
   footAngle(i,start==='sole',start==='arch')
  }
  if(Number.isFinite(returnView?.orbit))inspector.yaw+=clamp(returnView.orbit,-Math.PI,Math.PI)
  showBones(!!returnView?.bones)
 }
 if(start==='globe'){choose(2);showGlobe(returnView?.side==='left'?1:0)}
 if(start==='blink'||start==='bite'){
  choose(2);inspector.yaw=inspector.pitch=0
  inspector.zoom=start==='blink'?.646:.599;showDetail()
  if(start==='blink')setLids(3)
  else setBite(true)
 }
 if(start==='fit'){
  choose(1);frameTorso(returnView?.torso??true)
  if(returnView)Object.assign(inspector,returnView)
 }
}
function setupModel(sceneModel){
  avatar=sceneModel
  avatar.controls.install();el('bay').classList.add('spatial')
  const monitor=el('vitals')
  monitor.disabled=false;monitor.querySelector('span').hidden=false
  viewerAction(monitor,openOrgans)
  el('inspectTool').disabled=false
  viewerAction(el('inspectTool'),openInstrument)
  el('orbit').onclick=openModel
}
