// Room purchases have their own save keys. They never consume or
// silently alter the equipped levels of the older training courses.
const roomKits={
 recycler:{name:'废料桶',price:680,where:'床尾右侧',tint:'#82d9cb',
  desc:'可移动的废料池。可分类投入保留部位、已脱下的外套、鞋袜、头饰和饰品，以及已移出的器官。12 秒内可取回。池水会随投入物变色、变浑。',
  art:'<path d="M7 11h26l-2 23H9zM5 7h30M15 6V3h10v3M14 17l1 11m5-11v11m6-11-1 11"/>'},
 rapid:{name:'快速康复',price:940,where:'监护车 · 绿键',tint:'#8fe5ae',
  desc:'拖动模式下，单击监护车上的绿色十字键。清醒时也能立即复原，沿用当前的断离保留设置。',
  art:'<path d="M15 5h10v10h10v10H25v10H15V25H5V15h10z"/>'},
 shock:{name:'电刑',price:1280,where:'监护车 · 放电键',tint:'#ffbb71',
  desc:'拖动模式下，单击橙色闪电键放电。角色仍在病床上时，生命力直接归零。设备独立供电。',
  art:'<path d="M24 3 9 22h10l-3 15 16-21H21z"/>'}
}
const roomBasics={bed:'病床',iv:'输液架',supply:'药品车',monitor:'监护车',chart:'病历车'}
const roomKeys=[...Object.keys(roomBasics),...Object.keys(roomKits)]
const ownsKit=k=>s.clinic?.[k]===true
const needsMonitor=k=>k==='rapid'||k==='shock'
const enabledInRoom=k=>s.roomHidden?.[k]!==true
const installed=k=>ownsKit(k)&&enabledInRoom(k)&&(!needsMonitor(k)||enabledInRoom('monitor'))
function configureRoom(keys,on){
 const ward=avatar.ward
 avatar.controls.cancel()
 const hidden={...s.roomHidden}
 for(const k of keys){
  if(!roomKeys.includes(k)||!(roomBasics[k]||ownsKit(k)))continue
  if(on){
   delete hidden[k]
   if(needsMonitor(k))delete hidden.monitor
  }else hidden[k]=true
 }
 const prev=ward.fixtures.layout()
 s.layout=prev
 s.roomHidden=hidden
 ward.syncEquipment()
 s.layout=ward.fixtures.layout()
 el('layoutHome').classList?.toggle('moved',Object.keys(s.layout).length>0)
 save()
}
const recyclerHome=Object.freeze({x:582,y:666,z:-153,level:-62,rim:-26.5,rx:102,ry:139})
const recyclerPosition={...recyclerHome}
// Integrate drag relative to the cart only over the submerged fraction.
// Start from the lowest contact sample, so large objects slow smoothly.
// Gravity always wins over buoyancy. A released piece will reach the grate.
function bathResistance(p,low,v,w,dt){
 const r=recyclerPosition
 if(low>r.level||low<r.z-9||Math.abs(p.x-r.x)>r.rx||Math.abs(p.y-r.y)>r.ry||!installed('recycler'))return
 const immersion=footSoft(0,clamp((p.z-low)*1.33,5,55),r.level-low)
 const q=immersion*dt
 v.z+=q*.135
 v.multiplyScalar(1/(1+q*(.187+.016*v.length())))
 w.multiplyScalar(1/(1+.225*q))
}
// Clear the actual rim (-26.5) on entry and retrieval. Start the
// lift well before contact so even objects picked up off the floor
// can pass. Keep manual height and side-view motion independent.
function rimAssist(x,y,u,v,floor,travel,face){
 if(!installed('recycler')||floor>=-12||face<=.33)return 0
 const r=recyclerPosition
 const near=(a,b)=>Math.max(Math.abs(a-r.x)-r.rx,Math.abs(b-r.y)-r.ry)
 const dist=Math.min(near(x,y),near(u,v))
 if(dist>=147)return 0
 return (-12-floor)*(1-footSoft(29,147,dist))*footSoft(1,33,travel)*footSoft(.33,.76,face)
}
function clinicShop(){
 panel.insertAdjacentHTML('beforeend',`
  <section class="roomSetup" aria-label="病房布置">
   <div class="roomSetupHead"><strong>病房布置</strong>
    <button id="roomOff">全部收起</button><button id="roomOn">全部显示</button></div>
   <div id="roomSwitches"></div>
   <div id="roomStatus" role="status">各场景共用布置。收起病床后，角色和物品会自然落下。</div>
  </section><div id="roomList"></div>`)
 const rows=el('roomList'),switches=el('roomSwitches'),status=el('roomStatus')
 function change(keys,on){
  const restore=on&&!enabledInRoom('monitor')&&keys.length===1&&needsMonitor(keys[0])
  configureRoom(keys,on)
  refresh()
  const name=keys.length===1?(roomBasics[keys[0]]||roomKits[keys[0]].name):'全部设备'
  status.textContent=(!on?'已收起':'已显示')+name+(restore?'和监护车。':
   !on&&keys.includes('monitor')?'。车上的按钮随车收起，已购项目保留。':'。布置已保存。')
  sfx(-1)
 }
 for(const k of roomKeys){
  const b=document.createElement('button')
  b.type='button';b.id='show-'+k
  b.textContent=roomBasics[k]||roomKits[k].name
  b.onclick=()=>change([k],b.getAttribute('aria-pressed')!=='true')
  switches.append(b)
 }
 el('roomOn').onclick=()=>change(roomKeys,true)
 el('roomOff').onclick=()=>change(roomKeys,false)
 function refresh(){
  let visible=0,total=0
  for(const k of roomKeys){
   const b=el('show-'+k)
   b.hidden=!roomBasics[k]&&!ownsKit(k)
   if(b.hidden)continue
   const on=roomBasics[k]?enabledInRoom(k):installed(k)
   b.setAttribute('aria-pressed',String(on))
   b.title=(on?'收起':'显示')+b.textContent
   total++;visible+=+on
  }
  el('roomOn').disabled=visible===total
  el('roomOff').disabled=!visible
  el('shopCoins').textContent=money(s.coins)
  for(const [key,kit] of Object.entries(roomKits)){
   const item=el('room-'+key),button=item.querySelector('button'),owned=ownsKit(key),on=installed(key)
   item.classList.toggle('purchased',owned)
   item.querySelector('small').textContent=owned?(on?'已安装':'已收起'):money(kit.price)+' 金币'
   button.disabled=!owned&&kit.price>s.coins
   button.textContent=owned?(on?'定位 ›':'显示'):'购买'
   button.setAttribute('aria-label',(owned?(on?'定位':'显示'):'购买')+kit.name)
  }
 }
 for(const [key,kit] of Object.entries(roomKits)){
  const item=document.createElement('section')
  item.className='roomKit';item.id='room-'+key;item.style.setProperty('--kit',kit.tint)
  item.innerHTML='<div class="kitArt" aria-hidden="true"><svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">'+kit.art+'</svg></div>'+
   '<div class="kitTitle"><strong>'+kit.name+'</strong><span>'+kit.where+'</span></div><div class="kitAction"><small></small><button></button></div><p>'+kit.desc+'</p>'
  rows.append(item)
  item.querySelector('button').onclick=()=>{
   if(ownsKit(key)&&!installed(key)){change([key],true);return}
   if(installed(key)){
    dialog.close();avatar.controls.toggle(false)
    toggleDrag(true);avatar.ward.station.locate(key,avatar.controls)
    say(key==='recycler'?'拖动桶沿可移位。上沿三个按钮可分别投入保留部位、服饰和器官。':
     key==='rapid'?'单击绿色十字键，立即复原。':'单击橙色闪电键放电。角色在床上时生命力归零。')
    return
   }
   if(s.coins<kit.price)return
   s.coins-=kit.price
   ;(s.clinic??={})[key]=true
   configureRoom([key],true)
   log('安装'+kit.name,'−'+kit.price+' 金币')
   hud();save();sfx(-2);refresh()
   el('roomStatus').textContent=kit.name+'已安装在'+kit.where+'。'
  }
 }
 refresh()
}
function sendBatchToBin(category=false){
 if(!installed('recycler')||!avatar?.waste)return false
 const n=avatar.waste.sendAll(category),label=category==='organ'?'离体器官':category?'已脱下的服饰':'保留部位'
 if(n){
  log('废料桶','投入'+label+' × '+n)
  say('已投入 '+n+' 件'+label+'。12 秒内可整批取回，也可逐件拖出。')
  sfx(-1)
 }else say('场内没有可以投放的'+label+'。')
 return n>0
}
function patientOnBed(){
 if(!bedPresent())return false
 // A separated limb, old remnant or abandoned trunk must never trip
 // the electrical contact on behalf of the head-bearing component.
 const h=headPose()
 if(!neckJoint.body.gone&&overEdge(h.x,h.y)<=3&&h.z>-47&&h.z<48)return true
 if(neckJoint.mark||trunk.upper.gone)return false
 const d=trunk.upper
 const p={}
 for(const y of [123,148,183,217,249]){
  if(bodyShift(y)!==d)break
  bodyPoint(p,d,314,y,-17)
  if(overEdge(p.x,p.y)<0&&p.z>=-58&&p.z<6)return true
 }
 return false
}
function triggerStation(key){
 const batch=key==='recycler'||key==='recyclerWear'||key==='recyclerOrgan'
 if(!dragMode||!installed(batch?'recycler':key)||dialog.open)return false
 const station=avatar.ward.station,t=performance.now()
 if(batch)return sendBatchToBin(key==='recyclerOrgan'?'organ':key==='recyclerWear')
 if(!station.fire(key,t))return false
 if(key==='rapid'){
  recover('monitor')
  say('快速康复完成。');return true
 }
 if(key!=='shock')return false
 const on=patientOnBed()
 if(on){
  s.coma=true;s.health=0;delete s.fatalReserve
  s.training.health.held=0
  s.combo=0;s.last=-1
  hitAt=t;flashPoint=[314,168];heal=false;until=t+430
  hud()
 }
 sfx(3)
 log('监护车放电',on?'生命力归零':'病床空置')
 say(on?'放电完成。可点击病床图标复原。':'放电完成，病床上没有角色。')
 save();return true
}
// Geometry is installed on demand. The station follows the real ECG cart
// when the player relocates it. Only the raised caps accept a press.
function makeWardStation(T,kit){
 const {room,cart,fixtures,box,add,print,cylinder,material,glow,batch,steel,rubber,trim,dark,enamel,brass}=kit
 const buttons={},position=Object.assign(recyclerPosition,recyclerHome),cargo={}
 let bin,solid,screen,display,bath,trace,blink,energy,blinkAt=-1e6,old=''
 function panelButton(key){
  const rapid=key==='rapid',color=rapid?0x64e5b2:0xf8a442
  const group=add(cart,rapid?-32.8:32.8,65,16)
  group.rotation.x=-.28
  box(group,trim,0,0,-5,66,41,14,4)
  box(group,steel,0,0,1,64,39,8,3)
  box(group,rubber,0,0,5,58,33,5,3)
  const cap=add(group,0,0,7)
  const face=material(color,39,0x64777c,{emissive:color,emissiveIntensity:.13})
  box(cap,face,0,0,0,53,28,7,3.4)
  const plate=print(cap,0,0,3.62,48,23,(ctx,w,h)=>{
   ctx.fillStyle=rapid?'#6ae1b1':'#ffac4f';ctx.fillRect(0,0,w,h)
   ctx.fillStyle='#16292f'
   if(rapid){ctx.fillRect(29,96,132,48);ctx.fillRect(71,54,48,132)}
   else{
    ctx.beginPath();ctx.moveTo(123,21);ctx.lineTo(33,145);ctx.lineTo(87,145)
    ctx.lineTo(65,232);ctx.lineTo(157,107);ctx.lineTo(103,107);ctx.closePath();ctx.fill()
   }
   ctx.font='900 119px sans-serif';ctx.fillText(rapid?'康复':'放电',211,154)
   ctx.font='bold 39px monospace';ctx.fillText(rapid?'RESTORE':'DISCHARGE',215,213)
  },true)
  cap.traverse(o=>{if(o.isMesh)o.userData.station=key})
  buttons[key]={group,cap,face,plate,time:-1e6}
  const light=cylinder(group,glow(color),-29,0,5.3,1.5,2)
  light.castShadow=false
 }
 function markings(g,w,h,text,color){
  g.fillStyle=color;g.fillRect(0,0,w,h)
  g.save();g.scale(w/(text.length===4?546:676),h/172)
  g.strokeStyle=g.fillStyle='#10343b';g.lineWidth=12;g.lineJoin=g.lineCap='round'
  g.beginPath();g.moveTo(36,99);g.lineTo(36,124);g.lineTo(132,124);g.lineTo(132,99)
  g.moveTo(84,31);g.lineTo(84,94);g.moveTo(50,64);g.lineTo(84,94);g.lineTo(118,64);g.stroke()
  g.font='900 84px sans-serif';g.fillText(text,163,115,text.length===4?356:484)
  g.restore()
 }
 function buildBin(){
  const {x,y,z,rim}=position
  bin=add(room,x,y,0);bin.name='废料桶'
  // Capture only the shell, tray and four lips. Tiny embossed marks,
  // gauges, lamps and rivets never act as invisible collision obstacles.
  const body=add(bin,0,0,0)
  box(body,dark,0,0,-184,225,302,33,12)
  box(body,enamel,0,0,z-14,226,301,25,11)
  const depth=rim-(z-10),wall=rim-depth*.5
  for(const d of [-1,1]){
   box(body,steel,d*109,0,wall,14,302,depth,5)
   box(body,steel,0,d*145,wall,214,12,depth,4.5)
  }
  solid=fixtures.mount(body,bin,position)
  solid.ride=(x,y)=>{bath?.nudge(x,y);cargo.ride?.(x,y)}
  solid.carries=g=>cargo.carries?.(g)
  const amber=material(0xe89440,21),blue=material(0x235056,26,0x82b4c1),signal=glow(0x7cdaba)
  // The grate is flush with the collision floor. Keep its ribs visible
  // through fresh solvent as a cue for the real depth of the well.
  box(bin,blue,0,0,z-1.2,203,277,.5)
  for(let i=-5;i<=5;i++)box(bin,dark,i*16,0,z-.91,5.5,235,.6)
  for(let i=-1;i<=1;i++)box(bin,steel,0,i*92,z-.6,196,3,.85)
  for(const d of [-1,1]){
   for(const u of [-1,1]){
    cylinder(bin,rubber,d*82,u*123,-196,13,18)
    cylinder(bin,brass,d*108,u*144,-27,3.25,2)
    cylinder(bin,trim,d*108,u*144,-25.9,1.4,1)
   }
   box(bin,trim,d*107,0,-31,17,283,8,3)
   box(bin,amber,d*107,0,-26.9,5,260,1.2,.49)
   box(bin,blue,d*101.9,0,wall-6,1.2,278,depth-15)
   box(bin,blue,0,d*138.9,wall-6,204,1,depth-15)
   box(bin,trim,0,d*151.4,-113,208,3,92,1.2)
   box(bin,blue,0,d*153,-113,188,2.5,73,1.2)
   box(bin,trim,d*116,0,-110,3,281,104,1.2)
   for(let j=0;j<10;j++){
    const h=-53-j*10
    box(bin,j%5?enamel:amber,d*101,d*68,h,1,j%5?9:18,1.45)
    box(bin,j%5?enamel:amber,d*62,d*138,h,j%5?9:18,1,1.45)
   }
   box(bin,steel,0,d*137.5,-48,196,2,3)
   box(bin,signal,0,d*137.8,-51,192,2,1.5)
   for(let i=-3;i<=3;i++)box(bin,steel,d*118,31*i,-112,5,10,91,2)
   box(bin,trim,0,d*144,-30,202,19,9,3.6)
   box(bin,signal,d*101,0,-42,2,269,1.6)
   box(bin,trim,0,d*154,-110,196,5,13,2)
   box(bin,amber,0,d*157,-110,185,2,4,.9)
  }
  const key=add(bin,0,-144,-24)
  box(key,rubber,0,0,0,198,36,13,4.75)
  for(const [station,x,width,text,edge,tone] of [
   ['recycler',-60,72,'投入保留部位',0x3e9e93,'#88e3ca'],
   ['recyclerWear',7,58,'投入服饰',0x486e99,'#a4cff7'],
   ['recyclerOrgan',67,56,'投入器官',0x715392,'#dbbafa']
  ]){
   const cap=box(key,material(edge,24),x,0,6.5,width,31,5,2.2)
   const button=print(key,x,0,9.08,width-3,27,(g,w,h)=>markings(g,w,h,text,tone),true)
   cap.userData.station=button.userData.station=station
   button.material.map.needsUpdate=true
  }
  box(bin,rubber,0,142,-24,163,32,13,4.8)
  screen=print(bin,0,142,-17.32,152,25,()=>{},true)
  display=screen.material.map.image.getContext('2d')
  blink=glow(0x79efca)
  for(const d of [-1,1])cylinder(bin,blink,90*d,143,-23,4,6)
  batch(bin);draw(0,0)
  bath=makeRecyclerBath(T,bin,position,material)
 }
 function draw(progress,count){
  if(!display)return
  const text=count?count+' 件   '+Math.ceil((1-progress)*12)+' s':'废 料 桶'
  if(text===old)return
  old=text;const c=display
  c.fillStyle='#0f2127';c.fillRect(0,0,512,256)
  c.fillStyle=count?'#ffc270':'#8feccd'
  c.save();c.scale(1,2.5);c.font='bold 68px sans-serif';c.textAlign='center';c.fillText(text,256,68);c.restore()
  c.fillStyle='#25565b';c.fillRect(18,211,476,26)
  c.fillStyle=count?'#ffb452':'#63dbb9'
  c.fillRect(18,211,count?476*(1-progress):476,26)
  blink.color.set(count?0xffb452:0x79efca)
  screen.material.map.needsUpdate=true
 }
 function sync(){
  for(const k of ['rapid','shock']){
   if(installed(k)&&!buttons[k])panelButton(k)
   if(buttons[k])buttons[k].group.visible=installed(k)
  }
  if(trace&&(!bedPresent()||!installed('shock')))energy.panel.visible=trace.visible=false
  if(installed('recycler')&&!bin)buildBin()
  if(bin&&bin.visible!==installed('recycler')){
   bin.visible=installed('recycler')
   if(bin.visible)solid=fixtures.mount(null,bin,position,solid)
   else fixtures.forget(solid)
  }
 }
 function flash(){
  const points=new Float32Array(4*30*2*3),g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(points,3).setUsage(T.DynamicDrawUsage))
  trace=new T.LineSegments(g,new T.LineBasicMaterial({color:0xb5edff,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
  trace.frustumCulled=false;trace.visible=false;room.add(trace)
  energy=new T.MeshBasicMaterial({color:0x43bbff,transparent:true,depthWrite:false,blending:T.AdditiveBlending})
  const panel=new T.Mesh(new T.PlaneGeometry(197,563),energy)
  panel.position.set(314,302,-21);room.add(panel);energy.panel=panel
 }
 function fire(k,t){
  if(!buttons[k]?.group.visible||t-buttons[k].time<740)return false
  buttons[k].time=t
  if(k==='shock'){
   if(!trace)flash()
   blinkAt=t
  }
  return true
 }
 function tick(t,p=0,n=0,mix){
  for(const k in buttons){
   const b=buttons[k],v=1-footSoft(37,395,t-b.time)
   b.cap.position.z=7-v*2.8;b.face.emissiveIntensity=.13+v*.82
  }
  if(trace){
   const f=clamp((t-blinkAt)/670,0,1)
   energy.panel.visible=trace.visible=bedPresent()&&installed('shock')&&f<1
   if(f<1){
    const v=trace.geometry.attributes.position
    const w=Math.round(f*21)*.2
    const size=typeof s==='undefined'||s.motion?1:.38
    energy.opacity=.26*(1-f)*size
    trace.material.opacity=(1-f)*.93*size
    for(let i=0,k=0;i<4;i++){
     let x=221,y=82+145*i,z=-22
     for(let j=1;j<=30;j++){
      v.setXYZ(k++,x,y,z)
      const u=Math.sin(Math.PI*j/30)
      x=221+j*6.2;y=82+145*i+26*u*Math.sin(54.341*j+123.26*i+8.322*w)
      z=-22+u*(34+30*Math.cos(445.7*j+3.9*i+13.713*w))
      v.setXYZ(k++,x,y,z)
     }
    }
    v.needsUpdate=true
   }
  }
  if(!bin?.visible)return
  draw(p,n)
  bath.tick(t,n,mix)
 }
 function locate(k,controls){
  const p=k==='recycler'?position:fixtures.byName.monitor,view=controls.state
  controls.reset(true)
  view.center.set(p.x,-p.y-(k==='recycler'?19:41),k==='recycler'?-56:-6)
  Object.assign(view,{distance:k==='recycler'?978:426,tilt:.24,turn:0,roll:0})
  controls.place()
 }
 sync()
 return {buttons,sync,tick,fire,locate,position,cargo,get bath(){return bath},get cart(){return solid},get bin(){return bin}}
}

// One deformed surface and one instanced bubble draw. The bubbles have a
// rising, doming and collapsing phase. Local plumes use the same pigments
// and positions as the timed receiver, including after the cart moves.
function makeRecyclerBath(T,bin,zone,material){
 const {rx,ry,level}=zone
 const base=new T.Color(0x216870),shine=new T.Color(0xa0ebce)
 const liquid=material(base,93,0x4a7178,{transparent:true,opacity:.53,depthWrite:false})
 const clock={value:0},action={value:0},slope={value:new T.Vector2()}
 const stains=Array.from({length:3},()=>new T.Vector4()),colors=stains.map(()=>new T.Color())
 const pattern=Array.from({length:4},()=>new T.Vector4())
 const uniforms={bathClock:clock,bathAction:action,bathTilt:slope,
  bathSource:{value:stains},bathPigment:{value:colors},bathBlips:{value:pattern}}
 const plane=new T.Mesh(new T.PlaneGeometry(2*rx+.6,2*ry+.6,46,62),liquid)
 plane.name='分解液 · 黏性液面';plane.position.z=level;plane.receiveShadow=true
 plane.renderOrder=4;plane.raycast=()=>{};bin.add(plane)
 liquid.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,uniforms)
  const common=`
   uniform float bathClock,bathAction;
   varying vec2 poolPos;
   varying vec3 cloud;
   varying float raised;
  `
  shader.vertexShader=common+`
   uniform vec2 bathTilt;
   uniform vec4 bathSource[3],bathBlips[4];
   uniform vec3 bathPigment[3];
  `+shader.vertexShader.replace('#include <beginnormal_vertex>',`
   #include <beginnormal_vertex>
   poolPos=position.xy;
   vec2 p=poolPos;
   vec2 wall=vec2(102.,139.)-abs(p);
   vec2 edge=exp(-.24*wall);
   float t=bathClock;
   float a=.048*p.x+.016*p.y+t*.76;
   float b=.041*p.y-.027*p.x-t*.68;
   float c=.077*p.y+t+sin(a*1.37);
   float power=.98+.41*bathAction;
   float h=power*(.72*sin(a)+.68*cos(b)+.25*sin(c));
   vec2 d=power*((.72*cos(a)+.3425*cos(c)*cos(1.37*a))*vec2(.048,.016)
             -.68*sin(b)*vec2(-.027,.041)+.25*cos(c)*vec2(0.,.077));
   h+=dot(bathTilt,p)+2.33*(edge.x+edge.y);
   d+=bathTilt+.56*edge*sign(p);
   for(int i=0;i<4;i++){
    vec4 puff=bathBlips[i];
    vec2 dp=p-puff.xy;
    float r=max(.01,length(dp));
    float u=r-puff.z;
    float k=puff.w*exp(-.017*u*u);
    h+=k;
    d-=.034*u*k*dp/r;
   }
   cloud=vec3(0.);
   if(bathAction>0.){
    for(int i=0;i<3;i++){
     vec4 stain=bathSource[i];
     vec2 v=p-stain.xy;
     float r=length(v);
     float shape=r+sin(b*2.+t)*4.+3.2*cos(a*2.8+t);
     float u=shape/max(1.,stain.z);
     float f=exp(-u*u)*stain.w;
     cloud+=bathPigment[i]*f;
     h+=1.6*f;
     d-=3.2*f*u*v/(max(1.,r)*max(1.,stain.z));
    }
   }
   raised=h;
   objectNormal=normalize(vec3(-d,1.));
  `).replace('#include <begin_vertex>',`
   #include <begin_vertex>
   transformed.z+=raised;
  `)
  shader.fragmentShader=common+shader.fragmentShader.replace('#include <normal_fragment_maps>',`
   #include <normal_fragment_maps>
   vec2 p=poolPos;
   vec2 wall=vec2(102.,139.)-abs(p);
   float t=bathClock;
   float a=p.x*.077+t*.93+1.36*cos(.051*p.y-t*.66);
   float b=p.y*.065-t*.51+1.24*sin(.044*p.x+t*.72);
   float flow=sin(a+.84*cos(b))*cos(1.6*b+.55*sin(a));
   float film=pow(max(0.,1.-abs(flow+.12*cos(3.*a-b))),7.);
   // A wet lip climbing the liner and a soft, grazing reflection.
   float rim=exp(-.39*max(0.,min(wall.x,wall.y)));
   normal=normalize(normal+vec3(.042*cos(a*1.4+b),.046*flow,0.));
   float f=pow(1.-max(0.,dot(normal,normalize(vViewPosition))),3.);
   diffuseColor.rgb=max(vec3(.002),diffuseColor.rgb+cloud);
   diffuseColor.rgb*=.92+.21*flow+.025*raised;
   diffuseColor.rgb+=vec3(.046,.071,.071)*(.09+.72*film+2.7*rim+1.3*f);
   diffuseColor.a=min(.997,diffuseColor.a+.08*rim+.085*f+.027*film);
  `)
 }
 const pearl=material(0x70bdb8,108,0xebfaff,{transparent:true,opacity:.8,depthWrite:false})
 pearl.onBeforeCompile=sh=>{
  sh.fragmentShader=sh.fragmentShader.replace('#include <normal_fragment_maps>',`
   #include <normal_fragment_maps>
   float fres=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.);
   float glint=smoothstep(.87,.994,dot(normal,vec3(-.376,.563,.737)));
   diffuseColor.rgb+=vec3(.79,.97,1.)*(fres*.75+glint*.81);
   diffuseColor.a*=.54+.46*max(fres,glint);
  `)
 }
 const bubbles=new T.InstancedMesh(new T.SphereGeometry(1,12,8),pearl,54)
 bubbles.name='分解液 · 气泡';bubbles.raycast=()=>{};bubbles.position.z=level
 bubbles.instanceMatrix.setUsage(T.DynamicDrawUsage)
 bubbles.boundingSphere=new T.Sphere(new T.Vector3(0,0,-24),197)
 bubbles.renderOrder=5;bin.add(bubbles)
 const temp=new T.Matrix4(),tilt=slope.value,rate=new T.Vector2()
 let last=-1,prev=-1,prior=-1,amount=-1,wasBusy=-1,emission=0
 function nudge(dx,dy){
  rate.x=clamp(rate.x-.00046*dx,-.016,.016)
  rate.y=clamp(rate.y-.00046*dy,-.016,.016)
 }
 function tick(now,n=0,mix){
  const busy=n>0,water=mix?.load??0
  // Wall-clock motion stays independent of the number of physics steps.
  const dt=prev<0?0:clamp((now-prev)*.001,0,.08)
  prev=now
  if(tilt.lengthSq()+rate.lengthSq()>1e-12){
   const k=dt*36
   rate.addScaledVector(tilt,-.046*k).multiplyScalar(Math.exp(-.19*k))
   tilt.addScaledVector(rate,k).clampLength(0,.072)
  }
  if(mix){
   const opacity=1-Math.exp(-water*1.26)
   liquid.color.copy(base).lerp(mix.color,opacity)
   liquid.opacity=.53+.465*(1-Math.exp(-water*1.02))
   liquid.emissive.copy(liquid.color).multiplyScalar(.127)
   pearl.color.copy(liquid.color).lerp(shine,.26)
   for(let i=0;i<3;i++){
    const v=stains[i],r=mix.spots[i]
    if(!r){v.w=0;continue}
    v.set(r.x-zone.x,r.y-zone.y,16+Math.min(58,r.time*.006),
     (.59-.34*r.time/12000)/Math.min(n,2))
    colors[i].copy(r.tint).sub(liquid.color)
   }
  }
  clock.value=now*.001
  action.value=busy?1:0
  if(last>=0&&now>=last&&now-last<(busy?26:48)&&wasBusy===n&&Math.abs(amount-water)<.06)return
  const t=clock.value,step=prior<0?0:clamp(t-prior,0,.17)
  emission+=step*(busy?1.46:1)
  prior=t;last=now;wasBusy=n;amount=water
  const count=busy?54:32
  for(let i=0;i<count;i++){
   const phase=emission*(.273+(i%7)*.034)+i*.618034
   const f=phase%1,id=Math.floor(phase),seed=i*72.193+id*3.89
   let x=Math.sin(seed)*80+Math.cos(t+seed)*3.4
   let y=Math.cos(seed*1.926)*117+Math.sin(t*.8-seed)*4.3
   if(busy&&i%3===1){
    const v=stains[Math.floor(i/3)%Math.min(3,n)]
    x=clamp(v.x+x*.42,-88,88);y=clamp(v.y+y*.32,-124,124)
   }
   const a=.048*x+.016*y+t*.76,b=.041*y-.027*x-t*.68
   const h=(busy?1.39:.98)*(.72*Math.sin(a)+.68*Math.cos(b)+.25*Math.sin(.077*y+t+Math.sin(a*1.37)))+tilt.x*x+tilt.y*y
   const size=i<4?7.4+i*1.25:1.3+(i*4.635)%4.13
   const emerge=footSoft(.19,.56,f),burst=footSoft(.79,.94,f)
   const r=Math.max(.001,size*(.45+.55*emerge)*(1-burst)*footSoft(0,.19,f))
   const z=h-(1-emerge)*27+size*(.41*emerge-.48*burst)
   temp.makeScale(r,r,r*(1.27-.72*emerge+.32*burst)).setPosition(x,y,z)
   bubbles.setMatrixAt(i,temp)
   if(i<4)pattern[i].set(x,y,size*(.65+1.45*burst),emerge*(1.1-.5*burst)*
    (.24+.75*footSoft(.7,.84,f))*(1-footSoft(.84,1,f)))
  }
  bubbles.count=count;bubbles.instanceMatrix.needsUpdate=true
 }
 tick(0)
 return {tick,nudge,liquid,plane,bubbles,tilt,stains}
}
