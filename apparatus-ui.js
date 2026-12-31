// Miniatures are self-contained so the shop doesn't start a second
// WebGL context or keep five unused scenes alive on a phone.
function apparatusPicture(key){
 const gold='#ecc67e',iron='#5b697c',dark='#1a273a',wood='#ac6d49',edge='#e39c65',red='#eb6b50'
 const box=(x,y,w,h,c,r=1)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+c+'" rx="'+r+'"/>'
 const dot=(x,y,r,c)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>'
 const line=(d,c,w=2,fill='none')=>'<path d="'+d+'" fill="'+fill+'" stroke="'+c+'" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round"/>'
 let image=''
 if(key==='wheel'){
  const palette=['#dc5858','#efb64d','#438f9c','#805bac','#db7768','#e7ad46','#557cb1','#6aafac']
  image=line('M16 56l16-30 16 30',iron,5)+dot(32,28,24,dark)+dot(32,28,23,gold)
  for(let i=0;i<8;i++)image+='<g transform="rotate('+45*i+' 32 28)">'+
   line('M32 28l-8.3-20a21.65 21.65 0 0 1 16.6 0Z',dark,.85,palette[i])+
   line('M32 7l1 2 2.5.3-1.8 1.7.5 2.4-2.2-1.1-2.2 1.1.5-2.4-1.8-1.7L31 9Z','#ffe79c',.25,'#fff0b6')+'</g>'
  image+=dot(32,28,4,dark)+dot(32,28,2.4,gold)+line('M28 3h8l-4 7z',gold,1.1,red)
 }else if(key==='guillotine'||key==='gallows'){
  image=box(13,9,6,46,wood)+box(45,9,6,46,wood)+line('M14 10v43m32-43v43',edge,1.5)+box(10,6,44,6,edge)
  for(const x of [16,48])image+=dot(x,9,1.65,dark)+box(x-8,53,16,4,iron)
  if(key==='guillotine'){
   image+=line('M19 16H45V29L19 24Z','#e1edf2',.85,'#97a6bd')+box(18,14,28,4,iron)+box(12,32,40,13,wood)+line('M13 38.5H51',dark,1)
   for(const x of [20,32,44])image+=dot(x,38.5,x===32?5.4:3.3,gold)+dot(x,38.5,x===32?4.45:2.5,dark)
  }else{
   image+=line('M14 23l12-12m24 12L38 11',wood,3)+line('M31 12v13c0 3-6 6-6 11a7 6 0 1 0 14 0c0-4-6-8-6-11',gold,2.4)+
    box(28,21,8,6,edge)+line('M28 24h8',gold,1.4)+box(10,45,44,5,wood)+box(23,45,18,4,gold)
  }
  image+=line('M49 37l6-9',iron,3)+dot(55,27,3,red)
 }else if(key==='spit'){
  image=line('M8 53l4-36 6 36m28 0 5-36 5 36',iron,4)+line('M7 23h51v-7h3',gold,2.8)+dot(60,15,2.6,red)
  image+=line('M10 41h43l-4 10H14Z',edge,1.4,'#495265')+box(15,40,34,4,red)
  for(let i=0;i<4;i++)image+='<g transform="translate('+i*8+' '+i%2*2+')">'+line('M19 42q-5-4 1-13c-1 5 7 7 3 13',red,1,'#ffbb4f')+'</g>'
  image+=box(16,19,28,8,wood,3)+box(21,17,3,12,gold)+box(38,17,3,12,gold)+dot(50,23,6,iron)+dot(50,23,3,gold)
 }else{
  image=dot(32,16,12,'#4a3e38')
  for(let i=-4;i<=4;i++)image+='<g transform="rotate('+i*19+' 32 16)">'+line('M30.7 5l1.3-4 1.3 4',edge,.6,gold)+'</g>'
  image+=line('M20 54Q24 44 18 32Q14 25 23 21L24 13Q32 0 40 13L41 21Q50 25 46 32Q40 44 44 54Z','#c49367',1.5,'#25212b')+
   line('M32 8Q43 10 39 19L35 24H29L25 19Q21 10 32 8Z',gold,.7,'#a48160')
  for(const flip of ['', 'translate(64 0) scale(-1 1)']){
   image+='<g transform="'+flip+'">'+line('M26 14L31 16L28 17Z',dark,.8,dark)+line('M28 17L29 20',dark,.8)+
    line('M27 25Q21 30 26 39L25 53M22 26Q18 29 23 39',iron,1.5)
   for(const z of [27,37,49])image+=box(17,z,4,6,'#916347')+dot(24,z+2,1,edge)
   image+='</g>'
  }
  for(const z of [29,39,50])image+=line('M20 '+z+'H44','#b88554',1.3)
  image+=line('M32 8V54M30 21Q32 20 34 21',dark,.9)+box(16,54,32,4,iron)+box(17,54,30,1,gold)
 }
 return '<svg viewBox="0 0 64 64" aria-hidden="true">'+image+'</svg>'
}

function apparatusShop(){
 const machine=avatar.ward.machine
 panel.insertAdjacentHTML('beforeend','<div id="apparatusNotice" role="status"></div><div id="apparatusList"></div>')
 const list=el('apparatusList'),status=el('apparatusNotice')
 status.textContent=machine.loaded?'收起时会自动取下角色。要更换装置，请先收起当前装置。':'一次布置一台。已购装置可免费更换，放入角色后手动启动。'
 function refresh(){
  el('shopCoins').textContent=money(s.coins)
  for(const item of list.children){
   const key=item.dataset.apparatus,{name,price}=apparatusCatalog[key]
   const current=machine.current?.key===key,owned=s.apparatus.owned.includes(key)
   const use=item.querySelector('button'),stow=item.querySelector('.stow')
   item.classList.toggle('inPlace',current)
   use.textContent=current?'定位':owned?'布置':'购买'
   use.disabled=owned?!current&&machine.loaded:s.coins<price
   use.setAttribute('aria-label',use.textContent+name)
   item.querySelector('.value').innerHTML=current?'已布置':owned?'已购':'<i>'+icon('coin')+'</i>'+money(price)
   stow.hidden=!current
   stow.setAttribute('aria-label',(machine.loaded?'取下角色并收起':'收起')+name)
  }
 }
 for(const key of apparatusKeys){
  const {name,hint,kind,price,accent}=apparatusCatalog[key]
  const row=document.createElement('article')
  row.dataset.apparatus=key;row.style.setProperty('--accent',accent)
  row.innerHTML='<div class="engraving">'+apparatusPicture(key)+'</div>'+
   '<div class="apparatusText"><strong>'+name+'</strong><small>'+kind+'</small><p>'+hint+'</p></div>'+
   '<div class="apparatusBuy"><span class="value"></span><button></button>'+
   '<button class="stow" hidden aria-label="收起'+name+'">收起</button></div>'
  list.append(row)
  row.querySelector('button').onclick=()=>{
   if(!s.apparatus.owned.includes(key)){
    if(!purchaseApparatus(key))return
    log('购入'+name,'−'+money(price)+' 金币')
    status.textContent='已购入'+name+'。点「布置」放到场地内。'
    hud();save();sfx(-2);refresh()
   }else if(!apparatusPanel.place(key))status.textContent=machine.loaded?'请先取下角色。':'附近空间不足。请将可移动设备归位或收起部分设备。'
  }
  row.querySelector('.stow').onclick=()=>{
   if(machine.current?.key!==key)return
   const occupied=machine.loaded
   avatar.controls.cancel()
   machine.deploy('')
   // Keep the released character in frame, even in a distant bay.
   if(!occupied)avatar.controls.reset()
   status.textContent=(occupied?'已取下角色并收起':'已收起')+name+'。'
   refresh();save();sfx(-1)
  }
 }
 refresh()
}


// Text and actions are derived from the same state used by the
// mechanism. This keeps touches on the 3D links and HUD in sync.
function apparatusHint(part,m){
 const words={rotor:'拨动轮缘 · 松手惯性旋转',crank:'拖动曲柄 · 上下翻转',heat:m.fire?'熄火':'点火',
  doorL:'拖动门扇 · 左门',doorR:'拖动门扇 · 右门',gate:m.goal?'开枷':'合枷',
  lever:'向下拉动手柄',primary:apparatusCatalog[m.key].action}
 if(part.startsWith('dart'))return '拖动刀柄 · 取回这把飞刀'
 if(part==='belt')return m.buckled?'松开躯干束带':'扣紧躯干束带'
 if(part.startsWith('band'))return m.engaged?(m.cuffs[part.slice(4)]?'松开':'扣紧')+'束带':'请先放入角色'
 return words[part]||apparatusCatalog[m.key].name+' · 打开操作栏'
}
function apparatusCommands(m){
 const busy=m.gate!==m.goal
 let op,extra,message=m.engaged?'已放入':'空载'
 if(m.key==='guillotine'){
  const working=m.opening||m.bladeV||busy
  op=['gate',m.goal?'开枷':'合枷',!!(working||m.blade)]
  extra=['primary',m.blade?'升刃':'落刃',!!working||!m.gate]
  if(m.opening||m.bladeV||m.blade||busy||m.gate)
   message=m.opening?'回升中':m.bladeV?'下落中':m.blade?'已落刃':busy?(m.goal?'合枷中':'开枷中'):'已合枷'
 }else if(m.key==='gallows'){
  op=['primary',m.goal?'合踏板':'开踏板']
  extra=['swing','摆动',!m.engaged||!m.goal||m.gate<.6]
  if(busy||m.gate)message=busy?(m.goal?'开启中':'回收中'):!m.engaged?'已打开':
   m.stage==='stiff'?'僵直':m.stage==='motion'&&m.effort?'挣扎中':m.tension?'受力中':'绳圈松弛'
 }else if(m.key==='maiden'){
  op=['primary',m.goal?'开门':'合门']
  extra=['pause',m.waiting?'继续':'暂停',!busy]
  if(busy||m.gate)message=m.waiting?'暂停中':busy?(m.goal?'合门中':'开门中'):'已合拢'
 }else{
  const wheel=m.key==='wheel',turning=m.drive||Math.abs(m.speed)>.001
  op=['primary',!m.brake&&turning?(wheel?'刹车':'停转'):'转动']
  extra=wheel?['aim',m.aiming?'退出投刀':'投刀']:['heat',m.fire?'熄火':'点火']
  if(m.brake||turning||m.fire)message=m.fire?(turning?'翻转加热':'加热中'):m.brake?'减速中':m.speed<0?'反转中':'转动中'
  else if(!wheel&&m.engaged)message=m.axial?'穿轴固定':'束带固定'
 }
 if(m.release)message='取下中'
 return {op,extra,message}
}

let apparatusPanel=null
function installApparatus(){
 const machine=avatar.ward.machine,controls=avatar.controls
 const dock=el('apparatusDock'),rail=el('apparatusButton')
 const focus=el('apparatusFocus'),name=focus.querySelector('strong'),status=el('apparatusStatus')
 const seat=el('apparatusOccupant'),op=el('apparatusOperate'),option=el('apparatusOption')
 const track=el('apparatusTrack').firstElementChild
 const volley=el('apparatusVolley'),[reverse,ammo,clear]=volley.children
 const straps=el('apparatusBands'),keys=Array.from(straps.children)
 const mount=el('apparatusMount'),modes=Array.from(mount.children)
 const flame=el('hearthControl'),power=el('hearthPower'),percent=el('hearthPercent')
 function showLevel(m){
  power.value=String(m.level);percent.textContent=m.level+'%'
  power.setAttribute('aria-valuetext',m.level+'%')
 }
 power.oninput=()=>{if(machine.command('flame',Number(power.value)))showLevel(machine.current)}
 power.onchange=()=>{if(machine.current?.key==='spit')save()}
 let lastMeter=-Infinity,bar=-1
 function visible(show){
  dock.hidden=!(show&&machine.current)
  rail.setAttribute('aria-expanded',!dock.hidden)
  if(dock.hidden){straps.hidden=true;machine.cancelAim()}
 }
 function bind(b,[action,text,disabled=false]){
  b.dataset.action=action
  b.textContent=text
  b.disabled=disabled||machine.current.release
 }
 function update(reason){
  const m=machine.current
  rail.classList.toggle('holding',!!m)
  if(typeof actionCues!=='undefined')actionCues.hearth(m)
  if(!m){visible(false);return}
  const spec=apparatusCatalog[m.key],cmd=apparatusCommands(m)
  dock.style.setProperty('--accent',spec.accent)
  name.textContent=spec.name
  focus.setAttribute('aria-label','对准'+spec.name)
  const supported=m.engaged&&(m.key==='wheel'||m.belts.length>0)
  if(!supported||m.aiming)straps.hidden=true
  flame.hidden=m.key!=='spit'
  if(!flame.hidden)showLevel(m)
  mount.hidden=m.key!=='spit'||m.engaged
  if(!mount.hidden)for(const b of modes)b.setAttribute('aria-pressed',(b.dataset.action==='axle')===m.axial)
  volley.hidden=!m.aiming
  if(m.aiming){
   ammo.textContent='余 '+(wheelCapacity-m.darts.length)+' 把'
   clear.disabled=!m.darts.length||!!m.flight
  }
  if(reason==='miss')say(m.darts.length>=wheelCapacity?'拖动刀柄取回单把，或点「收回」全部取回。':m.flight?'请等飞刀落定。':'请从正面点选轮面。')
  if(reason==='far')say('距离太远，请先将对应部位拖回束带旁。')
  if(reason==='land'||reason==='pluck')sfx(-1)
  if(reason==='pluck')say('已取回一把飞刀。')
  el('apparatusOverview').hidden=m.engaged||m.aiming
  el('apparatusBuckle').hidden=!supported||m.aiming
  el('apparatusBuckle').setAttribute('aria-expanded',!straps.hidden)
  if(supported)for(const b of keys){
   if(b.dataset.action==='belt'){
    b.hidden=!m.belts.length||m.axial
    b.setAttribute('aria-pressed',!!m.buckled)
    b.disabled=!!m.release
    continue
   }
   const id=b.dataset.action.slice(4)
   b.hidden=m.key==='guillotine'
   b.setAttribute('aria-pressed',!!m.cuffs[id])
   const owner=machine.link(+id)
   b.disabled=!owner||!!owner.gone||m.release
  }
  status.textContent=cmd.message
  bind(seat,m.engaged?['release','取下角色']:['load','放入角色',!!m.bladeV])
  bind(op,cmd.op);bind(option,cmd.extra)
  if(reason==='release')say('已取下角色。点装置名可重新对准。')
  if(reason==='deploy'||reason==='reset')visible(false)
  if(reason==='panel'||reason==='load'||reason==='operate')visible(true)
  if(reason==='operate'||reason==='load')sfx(-1)
  lastMeter=-Infinity
 }
 function meter(t){
  const m=machine.current
  if(!m||dock.hidden||t-lastMeter<55)return
  lastMeter=t
  const value=m.key==='wheel'?Math.abs(m.speed)/.085:m.key==='spit'?m.heat:
   m.key==='guillotine'?.38*m.gate+.62*m.blade/stock.stop:m.gate
  const scale=Math.round(clamp(value,0,1)*100)
  if(scale!==bar){track.style.transform='scaleX('+scale/100+')';bar=scale}
 }
 function frame(overview=false){
  controls.toggle(false)
  if(!dragMode)toggleDrag(true)
  visible(true)
  machine.focus(controls,overview)
 }
 function place(key){
  if(machine.loaded&&machine.current.key!==key||!machine.deploy(key))return false
  if(dialog.open)dialog.close()
  frame();update();hud();save()
  say(apparatusCatalog[key].hint)
  return true
 }
 function act(e){
  const action=e.currentTarget.dataset.action
  if(action==='load'||action==='release')controls.cancel()
  if(action==='aim'&&!machine.current.aiming){
   controls.toggle(false)
   if(!dragMode)toggleDrag(true)
  }
  if(!machine.command(action)){
   if(action==='load')say(waking.active?'请等角色恢复后再放入。':'请先复原头部、躯干和四肢。')
   return
  }
  if(action==='aim'){
   machine.resize(controls)
   say(machine.current.aiming?'点轮面投刀，拖动刀柄逐把拔回，点「收回」全部取回。':'已退出投刀，可拖动轮缘和束带。')
  }
  if(action==='axle'||action==='straps')say(machine.current.axial?'已选择穿轴固定。手脚束带仍可单独松开。':'已选择束带固定。')
  if(action==='load'){
   frame()
   say(machine.current.key==='spit'?'拖动曲柄或点「转动」翻转。取下角色后可更换固定方式。':apparatusCatalog[machine.current.key].hint)
  }
  if(action==='belt')say(machine.current.buckled?'已扣上躯干束带。':'已松开躯干束带。')
  if(action.startsWith('band'))say(machine.current.cuffs[action.slice(4)]?'已扣紧束带。':'已松开束带，可自由拖动。')
 }
 for(const b of [seat,op,option,reverse,clear,...keys,...modes])b.onclick=act
 focus.onclick=()=>frame()
 el('apparatusOverview').onclick=()=>{
  frame(true)
  say('拖住躯干移到装置中心，出现「松开放入」再松手。')
 }
 el('apparatusShop').onclick=()=>shop('apparatus')
 el('apparatusHide').onclick=()=>visible(false)
 el('apparatusBuckle').onclick=()=>{
  straps.hidden=!straps.hidden
  el('apparatusBuckle').setAttribute('aria-expanded',!straps.hidden)
  machine.resize(controls)
 }
 rail.onclick=()=>{
  if(!machine.current)return shop('apparatus')
  if(dock.hidden){frame();update()}
  else visible(false)
 }
 machine.onChange(update)
 machine.onImpact((type,contact)=>{
  const m=machine.current
  // Inserting a mark may evict the last painted one from a full log.
  // Decide whether the atlas was empty before that eviction.
  const bare=type==='blade'&&!actions.preview?.length&&s.marks.every(entry=>entry.cut)
  const effect=apparatusImpact(THREE,avatar.patient,m,type,contact)
  if(!effect)return
  const {marks,power,down}=effect
  // Cuts change section topology but have no atlas ink of their own.
  // Preserve any painted previews and reproject old marks when needed.
  if(bare&&marks.length)markRevision++
  else if(marks.length)drawWounds()
  if(!down){
   heal=false;hitAt=performance.now();until=hitAt+640
   flashPoint=marks.length?[marks[0].x,marks[0].y]:[314,type==='heat'?200:neckLine]
   if(isDown())say('等待手动恢复。')
  }
  if(type==='blade'||type==='door')sfx(2,marks[0],{cut:type==='blade'?'break':'',hurt:0})
  if(type==='dart')sfx(0,marks[0],{hurt:0})
  log(apparatusCatalog[m.key].name,power?'+'+power+' kWh':'已触发')
  hud();save()
 })
 apparatusPanel={place,meter}
 machine.restore()
}
