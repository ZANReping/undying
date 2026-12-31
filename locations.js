// New rooms are installed around the common bed, controls and supplies.
// Save props per location and build only the selected set of meshes.
const locationImages={
 ward:'assets/r30/card-ward.webp',
 cellar:'assets/r30/card-cellar.webp',
 bedroom:'assets/r30/card-bedroom.webp',
 dining:'assets/r30/card-dining.webp',
 forest:'assets/r30/card-forest.webp',
 whitebox:'assets/r30/card-whitebox.webp'
}
const settingsCatalog={
 ward:{name:'原病房',price:0,tag:'冷白灯',tone:'#78cbd7',desc:'中央病床与监护车，保留原有设备和布局。',view:[314,308,-5,-.095,.34,1194]},
 cellar:{name:'密室',price:980,tag:'潮湿 · 钨丝灯',tone:'#d2a263',desc:'锈管、积水、铁栅与检修台。试着拿起提灯或扳手。',view:[293,208,-64,-.23,.79,2240]},
 bedroom:{name:'卧室',price:1080,tag:'暖阳 · 薄纱窗',tone:'#f3b9b1',desc:'铺着软毯的床、书架与梳妆台，桌上有香水、书和茶杯。',view:[256,184,-57,.31,.79,2270]},
 dining:{name:'餐厅',price:1380,tag:'暮色 · 烛光',tone:'#f3cb80',desc:'胡桃木墙板、绒面餐椅和烛光圆桌。两桌上的杯盘、刀叉都可拿起。',view:[296,178,-45,-.16,.84,2420]},
 forest:{name:'森林',price:1580,tag:'晴日 · 树影',tone:'#b1da8e',desc:'针阔混交林中的野餐地。树梢漏下阳光，蕨叶间有落叶和松果。',view:[309,197,-76,.27,.94,2300]},
 whitebox:{name:'白盒',price:0,tag:'自由布光',tone:'#d7e5fa',desc:'纯白摄影空间。点画面上的「布光」调节光线，可在病房升级中收起设备。',view:[314,307,-26,-.115,.49,1320]}
}
const locationKeys=Object.keys(settingsCatalog)
function readLocations(){
 const prior=s.locations
 const owned=locationKeys.filter(k=>k==='ward'||(Array.isArray(prior?.owned)&&prior.owned.includes(k)))
 const decor={}
 for(const key of owned){
  decor[key]={}
  const poses=prior?.decor?.[key]
  if(!poses||typeof poses!=='object')continue
  for(const [k,d] of Object.entries(poses)){
   if(!/^[a-z][a-z0-9-]{0,29}$/i.test(k))continue
   if(d===false||Array.isArray(d)&&d.length===7&&d.every(Number.isFinite))decor[key][k]=d
  }
 }
 s.locations={owned,active:owned.includes(prior?.active)?prior.active:'ward',decor}
}
function enterLocation(id,moveCamera=true){
 if(!locationKeys.includes(id)||!s.locations?.owned||!s.locations.owned.includes(id)&&settingsCatalog[id].price)return false
 if(!s.locations.owned.includes(id))s.locations.owned.push(id)
 const controls=avatar.controls
 controls.cancel()
 s.locations.active=id
 avatar.ward.location.sync()
 if(avatar.ward.machine?.current)avatar.ward.machine.restore()
 if(moveCamera){
  const [x,y,z,turn,tilt,distance]=settingsCatalog[id].view
  controls.toggle(false)
  Object.assign(controls.state,{distance,tilt,turn,roll:0})
  controls.state.center.set(x,-y,z);controls.place()
 }
 save()
 return true
}
function locationShop(){
 panel.insertAdjacentHTML('beforeend','<div id="placeHint" role="status">场景解锁后可随时切换，小物件的位置会分别保存。</div><div id="places"></div>')
 const own=s.locations.owned,list=el('places')
 for(const [id,d] of Object.entries(settingsCatalog)){
  const using=s.locations.active===id,unlocked=own.includes(id)||!d.price
  const row=document.createElement('section'),enough=s.coins>=d.price
  row.id='place-'+id;row.className='placeCard';row.style.setProperty('--tone',d.tone)
  row.dataset.active=using;row.dataset.owned=unlocked
  const picture=locationImages[id]
  row.innerHTML=`<div class="placeArt"><img src="${picture}" alt=""></div>
   <div class="placeDetail"><b>${d.name}</b><span>${d.tag}</span><p>${d.desc}</p>
    <div><small>${using?'当前场景':id==='whitebox'?'免费':unlocked?'已解锁':money(d.price)+' 金币'}</small>
    <button ${!unlocked&&!enough?'disabled':''}>${using?'定位':unlocked?'前往':enough?'购买并前往':'还差 '+money(d.price-s.coins)}</button></div>
   </div>`
  list.append(row)
  const b=row.querySelector('button')
  b.setAttribute('aria-label',(using?'定位':unlocked?'前往':'购买')+d.name)
  b.onclick=()=>{
   if(!dialog.open||s.locations.owned!==own)return
   if(!unlocked){
    if(!(s.coins>=d.price))return
    s.coins-=d.price;own.push(id)
    log('解锁场景 · '+d.name,'−'+d.price+' 金币')
    hud();sfx(-1)
   }
   dialog.close()
   enterLocation(id)
   say(d.name+' · 拖动空白处环绕，点「回正」返回病床。')
  }
 }
}
const locationPalette={
 // sky / ground / key / edge / fill / fog / distance / fabric
 cellar:[0x83a997,0x453b36,0xbcdaca,0xe37c3b,0x6a9098,0x0e1819,1430,0xb7b6a3, .58,1.52,.72,.63,[-487,277,695]],
 bedroom:[0xffeedc,0xcd95a2,0xffe1b4,0xffc1cc,0xb8d7ff,0x9f838d,2160,0xffe2da, 1.32,2.47,1.09,.89,[-670,234,712]],
 dining:[0xb7b1cc,0x765050,0xffdaa3,0xd98754,0xc6d0ff,0x292132,1850,0xf4dec6, .9,2.22,1.36,.8,[516,250,826]],
 whitebox:[0xf8fbff,0xd2dbe9,0xffffff,0xe1ebff,0xffede0,0xf7f9fc,1910,0xeceef4,1.24,2.1,.83,.56],
 forest:[0xeaf9ff,0xa9ae8b,0xfff1c7,0xf3f2a3,0xa2d9ff,0xb8dfde,1960,0xfff3db, 1.5,3.05,1.18,.86,[-339,258,984]]
}
// White studio uses the main key, hemisphere, rim and bounce so switching
// scenes doesn't compile another set of lighting shaders on a phone.
const whiteControls=[
 ['power','主光',0,180,1,'%'],['fill','环境光',0,180,1,'%'],
 ['angle','方位',-180,180,1,'°'],['height','仰角',12,90,1,'°'],
 ['kelvin','色温',2800,9000,100,' K'],['edge','轮廓光',0,180,1,'%']
]
const whiteLooks=[
 ['柔光',100,108,-48,53,5700,75],['暖侧光',128,59,78,32,3800,82],['冷逆光',94,78,-147,43,8000,135]
]
function readWhiteLight(preset){
 const row=whiteLooks[preset??0],old=s.whiteLight,values={}
 for(let i=0;i<whiteControls.length;i++){
  const [id,,min,max,step]=whiteControls[i],v=old?.[id]
  values[id]=preset==null&&Number.isFinite(v)?clamp(Math.round(v/step)*step,min,max):row[i+1]
 }
 s.whiteLight=values
}
function studioPanel(){
 const panel=el('whiteLights'),toggle=el('lightToggle'),looks=el('whitePresets')
 function expand(on){
  panel.hidden=!on;toggle.setAttribute('aria-expanded',on)
  if(!on)save()
 }
 function reflect(){
  const cfg=s.whiteLight
  for(const [key,,,,,unit] of whiteControls){
   const id='light-'+key
   el(id).value=cfg[key]
   el(id+'-read').textContent=cfg[key]+unit
  }
  for(let j=0;j<whiteLooks.length;j++){
   looks.children[j].setAttribute('aria-pressed',whiteControls.every(([key],i)=>cfg[key]===whiteLooks[j][i+1]))
  }
 }
 function changed(){
  avatar?.ward.location.adjust()
  reflect()
 }
 for(const [key,text,min,max,step] of whiteControls){
  const label=document.createElement('label'),id='light-'+key
  label.htmlFor=id
  label.innerHTML=text+'<input id="'+id+'" type="range" min="'+min+'" max="'+max+'" step="'+step+'"><output id="'+id+'-read" for="'+id+'"></output>'
  const range=label.querySelector('input')
  range.oninput=()=>{s.whiteLight[key]=range.valueAsNumber;changed()}
  range.onchange=save
  panel.append(label)
 }
 whiteLooks.forEach(([name],index)=>{
  const b=document.createElement('button')
  b.textContent=name
  b.onclick=()=>{readWhiteLight(index);changed();save()}
  looks.append(b)
 })
 for(const [id,fn] of [['lightDone',()=>expand(false)],['lightReset',()=>{readWhiteLight(0);changed();save()}]]){
  el(id).onclick=fn
 }
 toggle.onclick=()=>{
  if(panel.hidden){avatar.controls.cancel();actions.cancel();reflect()}
  expand(panel.hidden)
 }
 for(const e of ['wheel','pointerdown','touchstart'])panel.addEventListener(e,event=>event.stopPropagation(),{passive:true})
 panel.addEventListener('keydown',e=>{
  if(e.key==='Escape'){expand(false);toggle.focus()}
  e.stopPropagation()
 })
}
// A white cyclorama fades into four lightly shaded, camera-cut walls.
// The floor retains a small neutral emission so dark shadows keep detail.
function buildWhiteBox(T,env){
 const root=new T.Group(),walls=[],sky=new T.Color(0xf7f9fc),sun=[0,0,0]
 const {room,floorMat,texture}=env
 const map=texture(256,256,(g,w,h)=>{
  const wash=g.createRadialGradient(w/2,h/2,0,w/2,h/2,.65*w)
  wash.addColorStop(0,'#ffffff');wash.addColorStop(.65,'#f2f5fa');wash.addColorStop(1,'#c7d0dc')
  g.fillStyle=wash;g.fillRect(0,0,w,h)
 })
 const geo=new T.PlaneGeometry(roomSpan,wardRise+240,1,16)
 const mat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
 const colors=[],tint=new T.Color(),toe=new T.Color(0xcdd4df)
 for(let j=0;j<geo.attributes.position.count;j++){
  const v=geo.attributes.uv.getY(j)
  tint.copy(toe).lerp(sky,1-Math.pow(1-v,8))
  colors.push(tint.r,tint.g,tint.b)
 }
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 root.name='白盒'
 room.add(root)
 for(let i=0;i<4;i++){
  const a=Math.PI*i/2,wall=new T.Mesh(geo,mat)
  wall.position.set(314+Math.sin(a)*wardHalf,313-Math.cos(a)*wardHalf,wardFloorZ+(wardRise+240)*.5)
  wall.rotation.set(Math.PI/2,0,a,'ZXY');wall.raycast=()=>{}
  walls.push(wall);root.add(wall)
 }
 const before=floorMat.emissive.clone(),spec=floorMat.specular.clone(),floor=floorMat.color.clone()
 floorMat.specular.set(0x0b0c0c)
 const warm=new T.Color(0xffb078),cool=new T.Color(0xa5cfff),white=new T.Color(0xfffdf9),keyColor=new T.Color()
 function adjust(){
  const {height,angle,power,kelvin,fill,edge}=s.whiteLight
  const angleRad=angle*Math.PI/180,alt=height*Math.PI/180,span=875*Math.cos(alt)
  sun[0]=Math.sin(angleRad)*span;sun[1]=Math.cos(angleRad)*span;sun[2]=875*Math.sin(alt)
  keyColor.copy(white).lerp(kelvin<5700?warm:cool,Math.abs(kelvin-5700)/(kelvin<5700?2900:3300))
  // Set a soft floor exposure independently of the subject.
  const energy=.012*fill+.021*power*Math.sin(alt)+.004*edge
  floorMat.color.setScalar(2.04/(energy+1.42))
  floorMat.emissive.setScalar(.421)
 }
 function light(dome,key,rim,bounce,pulse,warmth){
  const {power,fill,edge}=s.whiteLight
  dome.intensity=fill*.012
  key.intensity=power*.021;key.color.copy(keyColor)
  rim.intensity=edge*.012
  bounce.intensity=fill*.0055
  pulse.intensity=warmth.intensity=0
 }
 function dispose(){
  root.removeFromParent()
  floorMat.color.copy(floor);floorMat.emissive.copy(before);floorMat.specular.copy(spec)
  geo.dispose();mat.dispose();map.dispose()
 }
 readWhiteLight()
 adjust()
 return {id:'whitebox',root,map,sky,walls,sun,light,adjust,dispose,update(){},bodies:[],still:[],lamps:[]}
}

function makeLocationManager(T,env){
 const {room,props,fixtures,floorMat,floorTex,cloth,linen,steel,walls}=env
 const base=[cloth,linen,steel].map(m=>m.color.clone())
 let installed=null,record=null,revision=0
 function sync(){
  if(!s.locations)readLocations()
  const state=s.locations,id=state.active
  if(record===state&&id===(installed?.id||'ward'))return
  const prior=installed
  if(prior){
   prior.dispose()
   floorMat.map=floorTex
   ;[cloth,linen,steel].forEach((m,i)=>m.color.copy(base[i]))
   walls.forEach(p=>p.visible=true)
  }
  installed=null;record=state
  if(id!=='ward'){
   const data=state.decor[id]??={}
   installed=id==='whitebox'?buildWhiteBox(T,env):buildPlace(T,env,id,data)
   floorMat.map=installed.map
   cloth.color.set(locationPalette[id][7])
   linen.color.set(id==='bedroom'?0xf7cfc6:id==='cellar'?0xabaf9f:0xf3ebd5)
   steel.color.set(id==='dining'?0x98744f:id==='cellar'?0x657166:id==='forest'?0x63695b:0x998c90)
  }
  if(typeof document!=='undefined'&&document.querySelector){
   const toggle=el('lightToggle')
   toggle.hidden=id!=='whitebox'
   if(toggle.hidden){el('whiteLights').hidden=true;toggle.setAttribute('aria-expanded','false')}
  }
  revision++
  if(prior){
   // Furniture can disappear from underneath an unrelated object.
   for(const p of props.list)if(p.changed&&!p.fixed&&!p.dock)props.wake(p)
  }
  if(prior||installed)simulation.roomContacts++
 }
 function update(t,camera){
  if(!installed)return
  const pos=camera.position
  for(const w of walls)w.visible=false
  for(const w of installed.walls){
   const x=w.position.x-314,y=w.position.y-313
   w.visible=x*(pos.x-314)+y*(-pos.y-313)<(wardHalf-8)*(wardHalf-98)
  }
  installed.update(t,camera)
 }
 function lights(t,scene,haze,dome,key,rim,bounce,pulse,warmth){
  if(!installed)return
  const [sky,ground,sun,edge,fill,fog,distance,,ambient,main,r,k]=locationPalette[installed.id]
  scene.background=installed.sky
  haze.color.set(fog);haze.far=haze.near+distance
  dome.color.set(sky);dome.groundColor.set(ground);dome.intensity=ambient
  key.color.set(sun);key.intensity=main
  rim.color.set(edge);rim.intensity=r
  bounce.color.set(fill);bounce.intensity=k
  if(installed.light){installed.light(dome,key,rim,bounce,pulse,warmth);return}
  const j=installed.lamps
  for(let i=0;i<2;i++){
   const l=i?warmth:pulse
   const [x,y,z,color,intensity,range]=j[i]
   l.color.set(color);l.position.set(x,-y,z);l.intensity=intensity;l.distance=range
  }
  if(installed.id==='cellar'&&s.motion)pulse.intensity*=.92+.057*Math.sin(.009*t)+.04*Math.sin(.072*t)
 }
 function adjust(){if(installed?.adjust){installed.adjust();revision++}}
 return {sync,update,lights,adjust,get active(){return installed},get revision(){return revision},get sun(){return installed?.sun??(installed?locationPalette[installed.id][12]:null)}}
}


function buildPlace(T,env,id,archive){
 const {room,props,fixtures,texture,contact}=env
 const kit=createCraft(T,3801+locationKeys.indexOf(id))
 const {V,tau,rng,group,oval,box,rod,tube,ring,patch,lathe,finish}=kit
 const root=group(room),stage=group(root),walls=[],bodies=[],still=[],lights=[],shades=[]
 const lamps=[],time=[],maps=[],mats=[],hosts=[],footprints=[]
 const floor=wardFloorZ,sky=new T.Color(locationPalette[id][5])
 const {sin,cos,PI}=Math,art=makeTriangleQuery(T)
 root.name=settingsCatalog[id].name
 function baked(o,shadow=true,solid=true){
  finish(o)
  for(const m of o.children)if(m.isMesh){
   m.castShadow=m.castShadow&&shadow
   if(!solid){m.userData.nonPicking=true;m.raycast=()=>{}}
   else if(m.geometry.index?.count>168)m.raycast=art.raycast
  }
  return o
 }
 // Furniture coordinates use floor-relative Z. Keep a safe path for
 // devices that may already have been moved in an older save.
 function place(x,y,hx,hy){
  const test=(x,y)=>fixtures.items.every(i=>!i.group.visible||Math.abs(i.x-x)>=i.hx+hx+4||Math.abs(i.y-y)>=i.hy+hy+4)
  if(test(x,y))return [x,y]
  for(let r=24;r<=620;r+=24)for(let i=0;i<24;i++){
   const X=x+r*cos(i*tau/24),Y=y+r*sin(i*tau/24)
   if(X-hx<wardWalk.x0||X+hx>wardWalk.x1||Y-hy<wardWalk.y0||Y+hy>wardWalk.y1)continue
   if((Math.abs(X-314)>118+hx||Math.abs(Y-303)>313+hy)&&test(X,Y)&&
    footprints.every(p=>Math.abs(p.x-X)>p.hx+hx||Math.abs(p.y-Y)>p.hy+hy))return [X,Y]
  }
  return [x,y]
 }
 function furnishing(label,x,y,w,d,angle=0,free=true){
  const halfX=(Math.abs(w*cos(angle))+Math.abs(d*sin(angle)))*.5
  const halfY=(Math.abs(w*sin(angle))+Math.abs(d*cos(angle)))*.5
  if(free)[x,y]=place(x,y,halfX,halfY)
  footprints.push({x,y,hx:halfX,hy:halfY})
  const o=group(stage,x,y,floor)
  o.rotation.z=angle;o.name=label;o.volumes=[]
  const a=contact(root,x,y,floor+.71,w*1.71,d*1.76,.74)
  a.rotation.z=angle;shades.push(a)
  hosts.push(o)
  return o
 }
 function block(o,x,y,z,w,h,d,round=0,cylinder=false){
  o.volumes.push({center:[x,y,z],size:[w,h,d],round,cylinder})
 }
 function global(o,x,y,z){
  return new V(x,y,z).applyQuaternion(o.quaternion).add(o.position)
 }
 function thing(key,label,base,x,y,z,mass,shapes,model,turn=0){
  if(archive[key]===false)return
  const g=group(null),a=archive[key]
  g.position.copy(global(base,x,y,z));g.rotation.z=base.rotation.z+turn
  model(g)
  baked(g)
  for(const m of g.children)if(m.isMesh)m.userData.movableSurface=true
  const p=props.add(id+'-'+key,label,g,{mass,kind:'scenic',record:false,shapes})
  p.savePose=()=>{archive[key]=[...p.pos.toArray(),...p.q.toArray()]}
  p.recycle=()=>{
   archive[key]=false;p.removed=true
   props.remove(p);kit.dispose(g,false);return true
  }
  bodies.push(p)
  if(a){
   p.pos.fromArray(a).clamp(new V(wardWalk.x0,wardWalk.y0,floor),new V(wardWalk.x1,wardWalk.y1,wardCeilingZ))
   p.q.fromArray(a,3).normalize()
   props.sync(p);props.shade(p);props.wake(p)
  }
  return p
 }
 function wallSet(make){
  for(let j=0;j<4;j++){
   const a=j*PI/2,w=group(root,314+(wardHalf-8)*sin(a),313-(wardHalf-8)*cos(a))
   w.rotation.z=a;walls.push(w)
   make(w,j)
   baked(w,false)
  }
 }
 function canvas(w,h,paint){
  const map=texture(w,h,paint);maps.push(map);return map
 }
 // Decals and light pools have their own materials. They never intercept
 // a ray or supply hidden collision geometry above the visible surface.
 function decal(parent,map,x,y,z,w,h,unlit=false,vertical=false,opacity=1){
  const m=new (unlit?T.MeshBasicMaterial:T.MeshPhongMaterial)({map,transparent:opacity<1,opacity,
   side:T.DoubleSide,depthWrite:opacity>=1})
  mats.push(m)
  const obj=new T.Mesh(new T.PlaneGeometry(w,h),m)
  obj.position.set(x,y,z);parent.add(obj)
  if(vertical)obj.rotation.x=PI/2
  else obj.scale.y=-1
  obj.receiveShadow=!unlit;obj.userData.nonPicking=true;obj.raycast=()=>{}
  return obj
 }
 let haloMap
 function glow(p,x,y,z,color,size,alpha=.46){
  haloMap??=canvas(128,128,g=>{
   const gradient=g.createRadialGradient(64,64,0,64,64,64)
   for(const [t,c] of [[0,1],[.18,.54],[.51,.165],[1,0]])gradient.addColorStop(t,'rgba(255,255,255,'+c+')')
   g.fillStyle=gradient;g.fillRect(0,0,128,128)
  })
  const m=new T.SpriteMaterial({map:haloMap,color,transparent:true,opacity:alpha,depthWrite:false,blending:T.AdditiveBlending})
  const sprite=new T.Sprite(m)
  sprite.position.set(x,y,z);sprite.scale.set(size,size,1)
  sprite.raycast=()=>{};p.add(sprite);mats.push(m);lights.push(sprite)
  return sprite
 }
 function pool(p,x,y,z,rx,ry,color,alpha=.33){
  if(!haloMap)glow(p,x,y,z,color,1,0)
  const o=decal(p,haloMap,x,y,z,rx,ry,true,false,alpha)
  o.material.color.set(color);o.material.blending=T.AdditiveBlending
  return o
 }
 function keep(m){mats.push(m);return m}
 const D={...kit,T,id,root,stage,sky,floor,time,lamps,keep,contact,canvas,decal,baked,block,furnishing,thing,wallSet,glow,pool,global}
 const map=canvas(1536,1536,(g,w,h)=>paintGround(D,g,w,h))
 if(id==='cellar')furnishCellar(D)
 else if(id==='bedroom')furnishBedroom(D)
 else if(id==='dining')furnishDining(D)
 else furnishForest(D)
 for(const o of hosts)if(o.volumes.length){
  const h=fixtures.installFurniture(o,o.volumes);still.push(h)
 }
 baked(stage)
 root.updateWorldMatrix(true,true)
 function update(t,camera){
  for(const fn of time)fn(s.motion?t:0,camera)
 }
 function dispose(){
  for(const o of still)fixtures.removeFurniture(o)
  for(const p of bodies)if(!p.removed){
   props.remove(p);kit.dispose(p.group,false)
  }
  for(const a of shades)a.dispose()
  for(const m of mats)m.dispose()
  for(const tex of maps)tex.dispose()
  kit.dispose(root)
 }
 return {id,root,stage,map,sky,walls,lamps,bodies,still,dispose,update}
}

