'use strict'
const $=s=>document.querySelector(s), el=id=>document.getElementById(id)
const tools=[
 // name, class, description, pain, sanity change, damage, charge, price
 ['手术刀','切割','选点调深度后按「下刀」，或直接拖动刀尖。单点刀尖短划。',10,-3,4,14,0],
 ['尖嘴钳','撕裂','按住夹紧，向外拖动目标或甲片。',17,-6,6,21,0],
 ['铁锤','钝击','造成挫伤，产生高额电力。',22,-7,11,32,0],
 ['电击器','电击','释放电弧，损伤小但消耗理智。',13,-12,3,27,0],
 ['电钻','穿刺','钻开伤口，露出内部组织。',28,-8,10,45,90],
 ['喷火器','灼烧','按住加热，接触中持续发电。',32,-12,12,56,160],
 ['手枪','贯穿','瞬间贯穿目标，产生大量电力。',36,-15,17,74,240],
 ['电锯','切断','可选肩根、胸腹、器官、颅盖。侧向可分离侧胸。',48,-17,26,108,380],
 ['绷带','修复','包扎一处损伤，恢复生命力。',-4,0,-14,0,0],
 ['冷却剂','冷却','快速降低痛觉，清除局部灼痕。',-48,5,0,0,0],
 ['镇静剂','镇静','恢复 45 点理智，缓解痛觉。',-24,45,0,0,0],
 ['再生针','再生','点选部位再生，或接回单个器官。',-12,10,-35,0,0],
 ['镊子','夹取','向掌心拖动指尖可弯曲手指，反向拉伸。',0,0,0,0,0],
 ['橡皮筋','牵引','点选两处指趾、四肢、颈部或小物件。连点颈部两次可单独套上。',0,0,0,0,0],
 ['双面胶','粘合','点选一处贴胶，拖动另一表面碰到胶面。',0,0,0,0,0],
 ['笔刷','涂色','按住涂绘。可吸色、调色，用溶液洗去。',0,0,0,0,0],
 ['刺青笔','纹饰','轻划细线。可写字，溶液不会洗去。',1,0,0,0,0],
 ['溶液瓶','倾倒 / 喷射','按住出液，切换滋水枪或冲洗。腐蚀液可在商店解锁。',0,0,0,0,0],
 ['橡胶棒','碰撞','点选放置或拖动，调整朝向、长度和直径。',0,0,0,0,0],
 ['砍刀','斩击','轻点砍一刀，划动可定方向。同一腕踝连续砍三次可分离。',24,-8,12,38,0],
 ['皮鞭','鞭击','轻点挥鞭，或划动选择鞭痕方向。',12,-4,3,19,0],
 ['绳索','牵拉','点一下系绳。切换拖动拉金色绳端，再点绳结解绑。',0,0,0,0,0],
 ['针线','缝合','依次点切口两侧或横跨切口划一针。尖嘴钳可拆线。',0,0,0,0,0],
 ['夹子','夹持','轻点夹住，可同时放置多个。再点夹子取下。',5,-1,0,4,0],
 ['橡皮擦','清除','轻点移除固定物，按住滑动擦去刺青和颜料。可调范围和擦除对象。',0,0,0,0,0],
 ['假阳具','柔性接触','点选接触部位，上下拖动。点「调节」可切换外观、调节勃起程度或触发反应。切换工具后仍会保留，点「取下」结束。',0,0,0,0,0]
]
const clamp=(n,a=0,b=100)=>Math.min(b,Math.max(a,n))
const initial=()=>({solvent:false,nailLoss:[],tweezerDrag:false,clinic:{},roomHidden:{},apparatus:{owned:[],active:''},coins:0,power:0,training:baseTraining(),folded:false,faceFolded:false,speechFolded:false,pain:0,mind:100,health:100,unlocked:[],pinned:[],marks:[],log:[],total:0,combo:0,last:-1,level:0,taps:0,ending:0,selected:0,sound:true,hurtVoice:true,economy:false,fastFrames:false,quality:'auto',showPerf:false,physicsSleep:true,sectionOrgans:true,motion:true,detail:true,bloodFX:false,coma:false,cycles:0,far:true,pixel:false,softness:100,mobility:100,cup:'C',outfit:'sailor',palette:0,designs:{},tights:0,footwear:barePair(),lookbook:[],blade:0,loose:{}})
const key='undying-v2'
// Optional test session for the release link. Do not read, overwrite
// or reset normal progress, including when the player changes equipment.
const trial=new URLSearchParams(location.search).get('trial')?.match(/^(?:14|15|16|17|18|19|20|21|22|23|24|25|26|27|28|29|30)$/)!=null
let s=initial(),canSave=true
if(trial){
 s.unlocked=[4,5,6,7];s.solvent=true
 const focus=new URLSearchParams(location.search).get('focus')
 const label=['wardrobe','coats','footwear','headwear','jewelry'].includes(focus)?'服装试穿':
  ['character','nails','hair','eyes','brows','skin','lipstick'].includes(focus)?'角色装扮':
  focus==='postures'?'姿势体验':focus==='apparatus'||apparatusKeys.includes(focus)?'刑具体验':
  focus==='scenes'||locationKeys.includes(focus)?'场景体验':'工具试用'
 document.title=label+' · 不死实验'
 $('#brand h1').textContent=label
 $('#brand b').textContent='R30 · 不存档'
}else try{
 const data=JSON.parse(localStorage.getItem(key))
 if(data&&Array.isArray(data.marks)){
  // Discard just the obsolete character override on the next normal save.
  delete data.adult
  // Discard the retired mixer without changing any other progress.
  if(Object.hasOwn(data,'mix')){delete data.mix;data.sound=false}
  Object.assign(s,data,{training:data.training})
 }
}catch{}
// Older saves can contain a pending wall-clock revival. Loading a save
// must never undo an injury or take an action on the player's behalf.
readTraining()
if(!s.clinic||typeof s.clinic!=='object'||Array.isArray(s.clinic))s.clinic={}
s.roomHidden=Object.fromEntries(roomKeys.filter(k=>s.roomHidden?.[k]===true).map(k=>[k,true]))
s.coma=isDown()
reassessFatality()
delete s.revive
readHeadwear()
readCloset()
readSalon()
readLacquer()
readDressing()
s.bloodFX=s.bloodFX===true
readLocations()
readApparatus()
const save=()=>{
 if(trial||!ready)return
 // Only a released trace belongs in a persisted session. Saving a UI
 // choice mid-drag cannot duplicate the provisional meter on reload.
 const delta=actions.earned
 try{localStorage.setItem(key,JSON.stringify(delta?{...s,power:s.power-delta,total:s.total-delta}:s))}
 catch{canSave=false}
}
const unlocked=i=>!tools[i][7]||s.unlocked.includes(i)
s.pinned=Array.isArray(s.pinned)?Array.from(new Set(s.pinned.filter(i=>Number.isInteger(i)&&i>=0&&i<tools.length))):[]
if(!Number.isInteger(s.selected)||!tools[s.selected]||!unlocked(s.selected))s.selected=0
const say=t=>el('line').textContent=t
const log=(t,v='')=>{s.log.unshift([t,v]);s.log.length=Math.min(s.log.length,40)}
const money=v=>v.toLocaleString('en-US')
let audio
function sfx(n,surface=null,event){
 const out=actionCues.wake()
 if(!out)return
 if(n!==-1&&n!==-2){
  if(actionCues.tool(n,surface,event))return
  // Keep the original lightweight contact sounds for audio load failures.
  if(n>=12&&n<19||n===24||n===25)return
 }
 const t=audio.currentTime
 function play(start,end,d,type='sine',vol=.08,wait=0){
  let a=audio.createGain(),o=audio.createOscillator()
  o.type=type;o.frequency.setValueAtTime(start,t+wait);o.frequency.exponentialRampToValueAtTime(end,t+wait+d)
  a.gain.setValueAtTime(vol,t+wait);a.gain.exponentialRampToValueAtTime(.0001,t+wait+d)
  o.connect(a).connect(out);o.start(t+wait);o.stop(t+d+wait)
 }
 function noise(d,f,v=.2){
  let b=audio.createBuffer(1,Math.ceil(audio.sampleRate*d),audio.sampleRate),q=b.getChannelData(0)
  for(let i=0;i<q.length;i++)q[i]=(Math.random()*2-1)*(1-i/q.length)**2
  let source=audio.createBufferSource(),filter=audio.createBiquadFilter(),a=audio.createGain()
  source.buffer=b;filter.frequency.value=f;a.gain.value=v;source.connect(filter).connect(a).connect(out);source.start()
 }
 // Hairs brush past one another in short high-frequency clusters. Woven
 // cloth responds lower and longer. Use shaped, filtered noise for both,
 // with an independent component for the tool itself.
 function brush(hz,d,v,wait=0,bend=.69){
  const b=audio.createBuffer(1,Math.ceil(audio.sampleRate*d),audio.sampleRate)
  const q=b.getChannelData(0),attack=.0035/d
  for(let j=0;j<q.length;j++){
   const u=j/q.length
   q[j]=(2*Math.random()-1)*Math.min(1,u/attack)*(1-u)**1.45
  }
  const src=audio.createBufferSource(),filter=audio.createBiquadFilter(),level=audio.createGain()
  src.buffer=b;filter.type='bandpass';filter.Q.value=.76
  filter.frequency.setValueAtTime(hz,t+wait)
  filter.frequency.exponentialRampToValueAtTime(hz*bend,t+wait+d)
  level.gain.value=v
  src.connect(filter).connect(level).connect(out);src.start(t+wait)
 }
 if(n>=19){
  if(n===19){brush(1210,.1,.38,0,.31);noise(.09,680,.18);play(173,53,.125,'triangle',.106)}
  if(n===20){brush(1350,.082,.23,0,3.41);brush(6950,.043,.33,.049,.28);play(640,121,.084,'triangle',.06,.054)}
  if(n===21){brush(1560,.136,.166);brush(910,.081,.105,.06,.59)}
  if(n===22){brush(3310,.048,.079,0,.82);brush(1780,.088,.072,.063,1.51)}
  if(n===23){brush(3850,.033,.142);play(2320,1090,.041,'sine',.04);brush(1320,.035,.19,.03)}
  return
 }
 if(n===-3){
  // The small jaw click signals a completed grip, before any pull.
  brush(4300,.028,.14);brush(2570,.024,.084,.012)
  return
 }
 if(n>=0&&(surface?.hair||surface?.cloth)){
  const hair=surface.hair
  const hz=hair?4560:2140,d=hair?.081:.148
  if(n===0||n===1||n===7){
   const stretch=n===1?1.4:n===7?.76:1
   brush(hz,d*stretch,.19)
   brush(hz*.78,d*.72,.12,n===1?.061:.029)
   if(!hair||n===1)brush(hz*1.14,d*.49,.08,.073)
   if(n===7)play(hair?124:98,39,.124,'sawtooth',.037)
  }else if(n===5){
   brush(hz*.87,.27,hair?.116:.17)
   for(let k=0;k<(hair?4:2);k++)brush(hz*(1+.12*k),.021,.1,.02+.034*k)
  }else if(n>=8){
   if(n===9)brush(hz*1.24,.32,.118,0,.38)
   else if(n===10){
    brush(hz,.029,.108);brush(hz*.61,.095,.08,.024,.48)
   }else{
    brush(hz*.72,d*1.8,.116)
    brush(hz*.98,d,.087,.086,1.23)
    if(n===11)brush(hz*.47,.213,.09,.128,1.86)
   }
   if(!hair)play(300,970,.4,'sine',.037)
  }else{
   // The motor, arc or percussive impact is still audible through a lock.
   brush(hz,d*1.3,.135)
   const weight=hair?.71:.91
   if(n===2||n===6){
    noise(n===6?.21:.116,n===6?1530:735,n===6?.53:.23)
    play(n===6?180:128,36,.206,'triangle',weight*.166)
   }else{
    brush(hz*1.28,.063,.09,.042)
    play(n===4?426:101,n===4?1030:59,.236,'sawtooth',weight*.046)
   }
  }
  return
 }
 if(n===-1)play(660,420,.09,'triangle')
 else if(n===-2){play(720,1200,.16);play(1380,1610,.28,'sine',.065,.08)}
 else if(n>=8){noise(.33,3800,.08);play(300,970,.4,'sine',.045)}
 else{noise([.18,.26,.19,.3,.36,.58,.25,.57][n],[7000,2900,1000,6000,3300,2100,9000,4000][n],n===6?.6:.22)
 play(n===2?140:260,32,.31,'triangle',.19)
 if([3,4,7].includes(n))play([0,0,0,92,480,0,0,116][n],n===4?980:60,.48,'sawtooth',.055)
 if(n===0)play(3300,1100,.18,'sine',.034)}
}
const actions=createActions()
const depthButtons=el('bladeDepth').querySelectorAll('button')
function bladeLevel(depth){
 s.blade=depth
 depthButtons.forEach((b,i)=>b.setAttribute('aria-pressed',i===depth))
}
depthButtons.forEach((b,i)=>viewerAction(b,()=>{
 if(!actions.pending)actions.cancel()
 bladeLevel(i);actions.bladePreset();save();sfx(-1)
 say(i?'已选'+['','浅层','中层','深层'][i]+'。从刀尖开始划动。':'沿同一处划过，切口会逐次加深。')
}))
// The mode only changes the secondary pointer. The original hand
// keeps the same material point when the player changes view.
let pinchCamera=true
const pinchModes=el('pinchMode').querySelectorAll('button')
const followPinch=el('pinchFollow')
s.tweezerDrag=followPinch.checked=s.tweezerDrag===true
followPinch.onchange=()=>{
 if(actions.handles.current?.op.fine)avatar.controls.cancel()
 s.tweezerDrag=followPinch.checked
 el('desc').textContent=pinchInstruction()
 say(s.tweezerDrag?'轻拉调整细节，继续拉动会带动所在部位。':'只调整夹住的细节。')
 save();sfx(-1)
}
function pinchInstruction(){
 if(s.coat&&s.coat.style!=='knit')return '夹住拉链头，往下拉开、往上合拢。'+(pinchCamera?'另一指转镜。':'双指开合调高度。')
 if(s.tweezerDrag)return pinchCamera?'夹取并拖动，第二指转镜。':'夹取并拖动，开合升降。'
 return pinchCamera?'夹住后用另一指或 Alt 拖动转镜。':'开合调高度，扭转调弯曲。'
}
pinchModes.forEach((button,i)=>viewerAction(button,()=>{
 pinchCamera=!i
 pinchModes.forEach((b,j)=>b.setAttribute('aria-pressed',i===j))
 el('desc').textContent=pinchInstruction()
 say(pinchCamera?'一指夹住，另一指转镜。也能点「视角」切换。':'双指开合调高度、扭转调弯曲。点「转镜」可切换。')
 sfx(-1)
},()=>actions.handles.current?.op.fine))
// Leaving a navigation mode must not reset zoom, select another tool
// or reposition a scrolled tool list. A held tweezer has its own view switch.
viewerAction(el('resumeTool'),()=>{
 avatar.controls.toggle(false)
 if(dragMode)toggleDrag(false)
 say('已返回'+tools[s.selected][0]+'。'+(s.selected===12?pinchInstruction():tools[s.selected][2]))
 sfx(-1)
})
function toolOptions(i){
 el('bladeDepth').hidden=i!==0
 followPinch.checked=s.tweezerDrag===true
 el('pinchMode').hidden=i!==12
 if(i!==12&&i!==14)avatar?.workshop?.releaseLid()
 el('toolType').hidden=i===0||i===12
}
function select(i,quiet=false){
 actions.cancel();avatar?.workshop?.end(false);avatar?.field?.cancel()
 toolOptions(i)
 bladeLevel(bladeStops[s.blade]===undefined?0:s.blade)
 if(avatar?.controls.mode)avatar.controls.toggle(false)
 if(dragMode){avatar?.controls.cancel();toggleDrag(false)}
 if(!quiet)sfx(-1)
 if(!unlocked(i)){toolOptions(s.selected);return shop(i)}
 s.selected=i
 if(i===7)avatar?.patient.organs.warm()
 avatar?.workshop?.show(i)
 document.querySelectorAll('.tool').forEach(b=>{
  const j=Number(b.dataset.tool)
  b.className='tool'+(j===i?' selected':'')+(unlocked(j)?'':' locked')
  b.setAttribute('aria-pressed',i===j)
  b.querySelector('i').hidden=unlocked(j)
  b.querySelector('i').style.display=unlocked(j)?'none':'flex'
  b.title=tools[j][0]+' · '+(unlocked(j)?tools[j][2]:'解锁需要 '+tools[j][7]+' 金币')
 })
 el('toolName').textContent=tools[i][0];el('toolType').textContent=tools[i][1]+' / '+(i===19||i===20?'损伤':i>=13?'操作':i===12?'精细操作':i<8?'损伤':'恢复')
 el('desc').textContent=i===12?pinchInstruction():tools[i][2]
 toolbox.pick(i,!quiet)
 if(!quiet){say(i===12?'放大后夹住细节。'+pinchInstruction():i>=13||[0,1,5,7].includes(i)?tools[i][2]:i<8?'已选择'+tools[i][0]+'。点击目标部位使用。':'点击需要'+tools[i][1]+'的部位。');save()}
}
// Save ids, not positions. The instrument atlas, shortcuts and old
// histories all refer to the original numbering even after pinning.
const toolbox=(()=>{
 const list=el('tools'),filter=el('pinFilter'),up=el('toolUp'),down=el('toolDown')
 const foldButton=el('toolFold')
 let pinnedOnly=false
 const order=[0,1,12,2,3,4,5,6,7,8,9,10,11,...tools.slice(13).map((_,k)=>k+13)]
 const quick=makeQuickTools(order)
 const slots=tools.map((a,i)=>{
  const slot=document.createElement('div'),b=document.createElement('button')
  const pin=document.createElement('button'),lock=document.createElement('i')
  slot.className='toolSlot'
  b.type=pin.type='button'
  b.dataset.tool=i;b.className='tool';b.append(sprite(i),a[0])
  lock.innerHTML=icon('lock');b.append(lock)
  pin.className='pin';pin.innerHTML=icon('star')
  viewerAction(b,()=>select(i))
  viewerAction(pin,()=>{
   const saved=s.pinned.includes(i)
   if(saved)s.pinned=s.pinned.filter(id=>id!==i)
   else s.pinned.unshift(i)
   sort();save();sfx(-1)
   say(a[0]+(saved?'已取消收藏。':'已收藏并置顶。'))
   if(!slot.hidden&&slot.offsetTop<list.clientHeight)pin.focus({preventScroll:true})
   else filter.focus({preventScroll:true})
  })
  slot.append(b,pin)
  return {slot,pin,b}
 })
 function arrows(){
  up.disabled=list.scrollTop<2
  down.disabled=list.scrollTop+list.clientHeight>=list.scrollHeight-2
 }
 function sort(){
  if(!s.pinned.length)pinnedOnly=false
  filter.setAttribute('aria-pressed',pinnedOnly)
  filter.title=pinnedOnly?'显示全部工具':'只看收藏'
  filter.setAttribute('aria-label',filter.title)
  el('pinCount').textContent=s.pinned.length
  for(const i of [...s.pinned,...order.filter(i=>!s.pinned.includes(i))]){
   const {slot,pin}=slots[i],saved=s.pinned.includes(i)
   pin.setAttribute('aria-pressed',saved)
   pin.title=(saved?'取消收藏':'收藏并置顶')+tools[i][0]
   pin.setAttribute('aria-label',pin.title)
   slot.hidden=pinnedOnly&&!saved
   list.append(slot)
  }
  list.scrollTop=0;arrows();quick.refresh()
 }
 function fold(value){
  quick.open(false)
  el('quickTools').inert=el('quickTools').hidden=s.folded=!!value
  el('game').classList.toggle('toolsFolded',s.folded)
  foldButton.setAttribute('aria-expanded',!s.folded)
  const title=s.folded?'展开':'收起'
  foldButton.setAttribute('aria-label',title+'工具栏')
  foldButton.title=title+'工具栏 · H'
  foldButton.querySelector('strong').textContent=title
  if(!value)quick.measure()
 }
 function toggle(){
  hudFold([el('rack'),el('portraitDock'),el('speech')],()=>fold(!s.folded))
  save();sfx(-1)
 }
 viewerAction(foldButton,toggle)
 function reveal(i){
  if(el('toolBoxPanel').hidden)return
  const {slot}=slots[i]
  // The 全部 button always starts with the complete catalogue.
  if(pinnedOnly){pinnedOnly=false;sort()}
  if(slot.offsetTop<list.scrollTop-1)list.scrollTop=slot.offsetTop
  else if(slot.offsetTop+slot.offsetHeight>list.scrollTop+list.clientHeight+1)
   list.scrollTop=slot.offsetTop+slot.offsetHeight-list.clientHeight
  arrows()
 }
 viewerAction(filter,()=>{
  if(!s.pinned.length){say('点工具右上角的星标，就能收藏并置顶。');return}
  pinnedOnly=!pinnedOnly;sort()
 })
 function scroll(step){
  const rows=[...list.children].filter(item=>!item.hidden)
  const next=rows.find(r=>r.offsetTop>rows[0].offsetTop)
  if(!next)return
  const pitch=next.offsetTop-rows[0].offsetTop
  list.scrollTop+=step*pitch*Math.max(1,Math.floor(list.clientHeight/pitch));arrows()
 }
 viewerAction(up,()=>scroll(-1));viewerAction(down,()=>scroll(1))
 list.addEventListener('scroll',arrows,{passive:true})
 list.addEventListener('keydown',e=>{
  if(e.code==='PageUp'||e.code==='PageDown'){e.preventDefault();scroll(e.code==='PageUp'?-1:1)}
 })
 window.addEventListener('resize',arrows)
 sort()
 function pick(i,smooth){
  el('toolDetails').hidden=true
  el('toolName').setAttribute('aria-expanded','false')
  quick.open(false);quick.refresh(smooth)
 }
 return {pick,reveal,sort,fold,toggle,quick}
})()
function updateEnergy(){
 const power=el('power'),value=money(s.power)
 power.textContent=power.title=value
 el('sell').title='出售 '+value+' kWh，获得 '+value+' 金币'
 el('sell').setAttribute('aria-label',el('sell').title)
 el('charge').classList.toggle('large',value.length>6)
 el('charge').classList.toggle('wideValue',value.length>9)
 el('income').textContent='+'+value
}
function hud(){
 const down=isDown()
 el('cleanBlood').hidden=!s.detail||!s.bloodFX
 el('game').classList.toggle('eco',!!s.economy)
 el('game').classList.toggle('adaptive',s.far!==false)
 el('game').classList.toggle('liteView',s.quality==='light')
 el('game').classList.toggle('still',!s.motion)
 el('speech').classList.toggle('unconscious',down)
 el('recover').hidden=!down
 el('speech').querySelector('.speaker b').textContent=down?'07':'No. 07'
 for(const k of ['pain','mind','health']){
  const row=el(k),max=vitalCap(k),num=row.querySelector('b')
  num.textContent=s[k]
  num.dataset.max=max>100?'/'+max:''
  row.style.setProperty('--val',100*s[k]/max+'%')
  row.setAttribute('role','meter');row.setAttribute('aria-valuemax',max)
  row.setAttribute('aria-valuenow',s[k]);row.setAttribute('aria-label',courses[k].name)
  row.title=s[k]+' / '+max
 }
 updateEnergy()
 const coins=el('coins')
 coins.title=coins.textContent=money(s.coins)
 coins.toggleAttribute('data-wide',s.coins>=1e6)
 el('count').textContent=tools.filter((_,i)=>unlocked(i)).length.toString().padStart(2,'0')+' / '+tools.length
 el('audio').innerHTML='<i>'+icon(s.sound?'sound':'mute')+'</i>'
 el('audio').title=s.sound?'静音':'开启音效'
 el('audio').setAttribute('aria-label',el('audio').title)
 el('audio').setAttribute('aria-pressed',s.sound)
}
let until=0,hitAt=-5000,heal=false,cooldown=0,flashPoint=[0,0]
const cut=p=>cutsFor(root(p))[0]
function recover(source){
 if(!isDown()&&source!=='monitor')return
 actions.cancel();avatar?.controls.cancel()
 grab=null
 const preserved=avatar?.remnants.capture()||0
 avatar?.workshop?.eraser.reset()
 avatar?.workshop?.bonds?.removeLids()
 avatar?.workshop?.bath?.clearSurface()
 avatar?.workshop?.silicone?.stop(true)
 avatar?.field?.reset()
 const now=performance.now()
 const mounted=avatar?.ward.machine?.loaded
 resetCarrier()
 if(mounted)avatar.controls.reset()
 legReflex.hold=legReflex.drive=legReflex.level=legReflex.previous=0
 const wakingUp=beginAwakening(now)
 // An apparatus can be metres from the bed. Rebuild those chains
 // instead of retaining remote wrist/ankle positions on recovery.
 const keepPose=!mounted&&bedPresent()&&wakingUp&&!neckJoint.mark
 for(const id of ids){
  const c=rig[id]?.main
  if(!keepPose||!c||rig[id].mark||growing[id]||(id>=5&&trunk.cuts.length))delete rig[id]
  else{
   c.dragged=null;c.rollV=0
   for(const n of c.nodes){n.px=n.x;n.py=n.y;n.vz=n.liftV=0}
  }
  delete growing[id]
 }
 if(!keepPose){
  spine.head=vec(314,56);spine.neck=vec(314,111)
  Object.assign(faceState,{hair:0,hairV:0,orientation:0})
 }else{
  for(const n of [spine.head,spine.neck]){n.px=n.x;n.py=n.y}
 }
 for(const pad of [trunkPadding.left,trunkPadding.right]){
  pad.d.fill(0);pad.load.fill(0);pad.v.fill(0)
 }
 for(const course of Object.values(s.training))course.held=0
 Object.assign(s,{health:vitalCap('health'),mind:vitalCap('mind'),pain:0,coma:false,marks:[],loose:{},combo:0,last:-1,collarMark:0})
 avatar?.workshop?.blood?.reset()
 delete s.radiant;delete s.heatedOutfit
 delete s.fatalReserve
 renewNails()
 s.cycles++
 Object.assign(reaction,{pull:0,strength:0})
 Object.assign(gaze,{x:0,y:0,tx:0,ty:0})
 hitAt=-5000;until=0;cooldown=0;heal=false
 el('float').replaceChildren()
 say('又醒了……这是第 '+s.cycles+' 次了。'+(preserved?'场内保留 '+preserved+' 件。':''))
 log(bedPresent()?'病床恢复':'原地复原','第 '+s.cycles+' 次')
 drawWounds();rebuildRig(true);hud();save();sfx(11)
 if(wakingUp)el('vitals').animate?.([
  {boxShadow:'0 0 0 transparent'},{boxShadow:'0 0 10px #66d9b257',offset:.27},{boxShadow:'0 0 0 transparent'}
 ],{duration:1160,easing:'ease-out'})
}
viewerAction(el('recover'),recover)
function nextCombo(i){
 return s.last===-1||s.last===i?0:Math.min(s.combo+1,4)
}
function outputRate(i,p){
 return tools[i][6]*(1+s.pain/170+nextCombo(i)*.1)*(1+s.level*.25)*[1.2,1,1,1.35,1.1,1,1,.8,.8,.85,.85][p]
}
function apply(mx,my,pick,traces=[],paid=null,held=false){
 const q=pick||avatar.controls.hit(mx,my)
 if(!q||q.p==null)return
 const {x,y,back,cap}=q
 const i=s.selected,a=tools[i],now=performance.now()
 if(i===12)return
 const nail=i===1&&q.nail!=null?avatar.patient.nails?.rows[q.nail]:null
 if(nail&&s.nailLoss.includes(nail.key))return
 const atNeck=neckTarget(q)
 const split=i===7?sawSite(q):null,separate=!!split?.neck
 const p=separate||i===11&&atNeck?0:split?.joint?split.id:split?.torso&&q.p>=5?4:q.p
 const label=nail?nail.label:q.globe?q.loose.label:split?.crown?'颅盖':q.cranial?(headLayerNames[q.cranial]||'颅腔'):hitName(q)
 if(now<cooldown)return
 if(p<0){say('这里是病床。请点击弥生的身体。');return}
 // Resolve the owner before a new split changes the chain. The lower
 // neck cap belongs to the torso, unlike the distal cap of a limb.
 const c=split?.joint?rig[p].main:q.c||q.edge?.part||segmentAt(root(p),y,cap)
 const local=!!q.globe||i<8&&isolatedSite(p,y,c,cap)
 // One gesture may cross the tips of the bob, a collar and exposed
 // skin. Combine the transmitted component once, independently of
 // which material happened to be under the pointer at the start.
 const locks=!split?.crown&&(traces.length?traces.every(m=>m.hair):contactHair(q))
 let strength=locks?lockTransfer(i,0):1
 if(traces.length){
  strength=0
  for(const m of traces){
   if(m.hair){
    const heat=i===5?m.trace.reduce((max,p)=>Math.max(max,p[3]),0):0
    strength=Math.max(strength,lockTransfer(i,heat))
   }else if(!m.cloth||m.trace.some(p=>throughPower(i,p[3],true)>0)){
    strength=1;break
   }
  }
 }
 const textile=!locks&&i<8&&strength===0
 const down=isDown()
 cooldown=now+195
 let struck='',rolled='',section=''
 let gain=0,amount='',line=''
 if(i<8){
  if(paid!==null)gain=paid
  else{
   gain=Math.round(outputRate(i,p))
   if(textile)gain=Math.max(1,Math.round(.25*gain))
   if(locks)gain=Math.max(1,Math.round((.085+.81*strength)*gain))
   s.power+=gain;s.total+=gain
  }
  s.combo=nextCombo(i);s.last=i;s.taps++
  const mark={...surfaceLayer(q),x,y,p,i,seed:Math.random()*100000,cut:!!split,time:Date.now()}
  if(!split&&!cap&&q.depthZ!==undefined&&!traces.length&&[1,2,3,4,6].includes(i)){
   // Fixed tools use the same real contact, including side and back
   // surfaces. Only older saves need stamp projection.
   const v=[x,y,q.depthZ,1]
   Object.assign(mark,{region:q.region,spatial:true,limits:traceLimits(q),trace:[v]})
   if(i===1)mark.trace=[[x-1.36,y-3.75,q.depthZ,1],v,[x+1.75,y-3.31,q.depthZ,1]]
  }
  if(split?.lateral){
   if(addLocalCut(split))section='soft'
  }else if(split){
   Object.assign(mark,split)
   if(split.crown)mark.hair=false
   section='break'
  }
  else if(cap)mark.cap=cap
  else if(back)mark.back=true
  if(nail){
   s.nailLoss.push(nail.key)
   avatar.workshop?.blood?.local({nailKey:nail.key},q)
  }
  const additions=nail||split?.lateral?[]:!split&&traces.length?traces.map(m=>({...mark,...m,cap:m.cap,back:m.back})): [mark]
  const absent=Object.keys(s.loose||{}).length?organLibrary.reduce((mask,[key],i)=>
   !organBone(i)&&outsideBody(key)?mask|(1<<i):mask,0):0
  const absentEyes=(outsideBody('rightEye')?1:0)|(outsideBody('leftEye')?2:0)
  for(const entry of additions){
   if(absent&&visceralStroke(entry))entry.absent=absent
   // A new impact on a vacant socket cannot follow a globe elsewhere.
   if(entry.p===0&&!entry.globe&&!entry.hair&&!entry.cranial){
    const lids=avatar.patient.face.eyes
    const screened=(lids[0]>.83?1:0)|(lids[1]>.83?2:0)
    if(screened&&[0,2,3,5].includes(i))entry.screened=screened
   }
   if(!entry.globe&&absentEyes&&entry.p===0)entry.orbits=(entry.orbits||0)|absentEyes
   if(s.marks.length>=96){
    const oldest=s.marks.findIndex(m=>!m.cut&&!m.sutures?.length)
    if(oldest>=0)s.marks.splice(oldest,1)
   }
   s.marks.push(entry)
  }
  avatar.workshop?.blood?.record(additions,q)
  if(split?.crown)avatar.loose.spill(avatar.patient.cranial.build(),q.x<314?-1:1)
  if(p===0&&!locks&&!split&&!cap&&!q.cranial&&!q.globe)rolled=avatar.patient.eyes.impact(additions,avatar.loose)
  if(!local&&additions.some(visceralStroke)){
   const parts=new Set()
   for(const m of additions)for(const h of avatar.patient.organs.contacts(m))parts.add(organLibrary[h.part.index][1])
   struck=[...parts].join('、')
  }
  amount='+'+gain+' kWh'
  line=['伤口又在流血……','好疼……松手！','骨头好像裂开了……','我眼前一片白……','那声音……我受不了！','好烫……像火在烧！','子弹穿过去了……','血止不住了……'][i]
  if(mark.crown)line='颅盖已分离。用「拖动」分别移出左脑或右脑，再生针可接回。'
  else if(split?.lateral)line=split.label+'已分离。用「拖动」移动分离片，再生针可复原。'
  else if(mark.rootJoint)line=regions[split.id]+'已从肩根分离。'
  else if(mark.cut)line='我感觉不到'+regions[p]+'了……还能接回来吗？'
  else if(s.combo>=2)line='连续反应 ×'+(s.combo+1)+'，输出提升了 '+(s.combo*10)+'%。'
  else if(vitalScale('pain')>=80&&s.taps%2===0)line='痛得快要昏过去了……'
 }else if(locks){
  const n=tendHair(i,q)
  line=n?lockResults[i]:'这里没有需要处理的发束。'
  amount=n?'发束修复 ×'+n:'发束完好'
 }else{
  s.combo=0;s.last=-1
  if(i===11){
   const preserved=avatar.remnants.capture(p)
   avatar.workshop?.eraser.reset()
   avatar.field?.reset(p)
   if(preserved&&p===0&&neckJoint.mark){
    resetCarrier()
    for(const id of ids)if(!rig[id].mark&&(id<3||!trunk.cuts.length))delete rig[id]
    spine.neck=vec(314,111)
   }
   coolApparatus(p)
   renewNails(p)
   avatar.loose.restoreRegion(p);startRegrowth(p)
   const torso=p===3||p===4
   if(torso&&trunk.cuts.length)avatar.loose.restoreRegion(p===3?4:3)
   s.marks=s.marks.filter(m=>(m.torso||m.cap?.torso)?!torso:root(m.p)!==root(p))
  }
  else if(i!==10){
   // Surface coordinates on opposite rims can coincide. Match the exact
   // side first, then use the local coordinates of that face for distance.
   let nearest=-1,min=Infinity
   for(let j=s.marks.length-1;j>=0;j--){
    const m=s.marks[j]
    if(m.cut||!traceMatch(m,q)||!markOnLayer(m,q)||(i===9&&m.i!==5))continue
    if(cap){
     if(m.cap.free!==cap.free||m.cap.y!==cap.y)continue
    }else if(c?.edges&&segmentAt(root(p),m.y)!==c)continue
    const d=traceDistance(m,q)
    if(d<min){nearest=j;min=d}
   }
   if(nearest>=0)clearContact(nearest,false)
   else if(i===9)coolApparatus(p,.36)
  }
  amount=['生命力 +'+Math.min(14,vitalCap('health')-s.health),'痛觉 −'+Math.min(48,s.pain),'理智 +'+Math.min(45,vitalCap('mind')-s.mind),'生命力 +'+Math.min(35,vitalCap('health')-s.health)][i-8]
  line=['伤口包扎好了，谢谢。','温度降下来了……舒服多了。','脑海里的杂音消失了。','再生完成。'+regions[p]+'又有知觉了。'][i-8]
 }
 if(locks&&i<8)line=lockResults[i]
 if(textile){
  line=i===5?'布面受热，留下了焦痕。':i===1?'钳口撕开了一小块衣料。':'刀尖划开了衣料。'
 }else if(local&&strength>0){
  line=label+'（已断离） · '+a[0]
 }else if(strength>0){
  s.pain=clamp(s.pain+Math.round(a[3]*strength),0,vitalCap('pain'))
  s.mind=clamp(s.mind+Math.round((a[4]-(p===0&&i<8?5:0))*strength),0,vitalCap('mind'))
  const lethal=fatalRequirement(split)
  chargeHealth(Math.round(a[5]*strength),lethal)
  if(lethal&&lethal<=s.training.fatal.active)line='致命伤耐受生效，已免除直接昏迷。' 
  if(s.coma)line=down?label+' · '+a[0]:'等待手动恢复。'
  else if(s.taps===1&&gain)line+=' 电量可以卖给电网。'
  heal=i>=8;until=now+680;hitAt=now;flashPoint=[x,y]
  // The saw deliberately imparts no launch impulse to the pieces.
  if(i===7&&!locks)startLegReflex(strength)
  if(!heal&&!locks)braceJaw(strength,x>=314?1:-1)
 }
 if(struck&&!isDown())line='内部受影响　'+struck+'。可点监护波形查看。'
 if(!q.globe&&!q.cranial&&i===0&&!locks&&traces.some(m=>m.spatial&&!m.hair)){
  line=traces.some(touchesWall)?'已触及胸壁。点「拖动」横向拉开，查看不同层次。':traces.some(visceralStroke)?'切口已达深层。切换「拖动」横向拉开，再拖出器官。':'点「拖动」或用尖嘴钳，横向拉开切口。'
 }
 if(q.globe){
  const result=ocularEffects[i]||tools[i][1]
  line=label+' · '+result+'。仅影响这只眼球。'
  if(i>=8)amount='局部处理'
 }
 if(nail&&!s.coma)line=nail.label+'已拔除。再生针可恢复。'
 if(rolled)line=rolled+'已脱离。可直接拖动，或用再生针接回。'
 // Contact feedback comes from the very last sample. A drag from a
 // cheek onto the fringe must finish with fine strands, even though
 // a different part of that stroke affected skin.
 const release=traces.at(-1)||surfaceLayer(q)
 const hurt=!down&&!local&&!locks&&i<8&&strength>0&&!split?.neck?Math.min(1,a[3]*strength/30):0
 say(line);log(a[0]+' · '+(textile?'衣料':struck||label),amount)
 sfx(i,release,{cut:section,hurt,held})
 hud();save()
 if(i<8&&i!==7&&!q.globe&&!separate&&!textile&&strength>0)hitImpulse(p===0&&cap?.free?3:p,x,y,i,c,strength,local,cap)
 drawWounds()
 if(dirty)rebuildRig()
 burst(mx,my,i,amount)
}
const bay=el('bay'),renderArea=el('aimFrame'),target=el('target'),reticle=el('reticle')
const roomFrame=makeRoomFrame(bay,renderArea)
// The free thumb presses these without starting a second scene gesture.
// Pointer capture keeps the original grip, even outside the viewport.
const turnPad=el('turnPad')
function installPostures(){
 const assist=avatar.controls.postures
 const open=el('poseButton'),list=el('poseList'),release=el('poseRelease'),swap=el('poseSwap')
 const options=list.querySelectorAll('[data-stance]')
 let mirror=false
 function expand(value){
  list.hidden=!value
  open.setAttribute('aria-expanded',value)
 }
 function indicate(kind){
  for(const b of options)b.setAttribute('aria-pressed',kind===b.dataset.stance)
  release.disabled=!kind
  open.querySelector('span').textContent=assist.names[kind]||'姿势'
  open.classList.toggle('holding',!!kind)
  swap.querySelector('span').textContent=mirror?'左腿在上':'右腿在上'
  swap.setAttribute('aria-pressed',mirror)
 }
 assist.observe((kind,side)=>{if(kind==='cross')mirror=side;indicate(kind)})
 function choose(kind){
  if(avatar.ward.machine?.loaded){
   say('请先在「刑具」里取下角色，再选择姿势。');expand(false);return false
  }
  if(!dragMode){avatar.controls.toggle(false);toggleDrag(true)}
  if(!assist.start(kind,mirror,true)){
   say(assist.available()?'周围空间不足，请移到开阔处再试。':'请等身体复原后再选择姿势。')
   expand(false);return false
  }
  expand(false)
  say((kind==='cross'?(mirror?'左腿':'右腿')+'在上':assist.names[kind])+'。松手后轻缓回位，点「放松」解除辅助。')
  return true
 }
 for(const b of options)b.onclick=()=>choose(b.dataset.stance)
 swap.onclick=()=>{
  mirror=!mirror
  if(assist.kind==='cross'&&!choose('cross'))mirror=!mirror
  indicate(assist.kind)
 }
 release.onclick=()=>{
  assist.release();expand(false)
  say('姿势辅助已解除。')
 }
 open.onclick=()=>expand(list.hidden)
 el('poseClose').onclick=()=>{expand(false);open.focus({preventScroll:true})}

 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!list.hidden){expand(false);open.focus({preventScroll:true})}
 })
}
function showTurns(){
 const keys=!dialog.open&&avatar?.controls
 const flip=!!keys?.canFlip?.(),pin=!!keys?.canPin?.()
 const jewel=!!keys?.carrying?.jewel
 const [across,over,fix,unclasp]=turnPad.children
 if(across.hidden===flip)across.hidden=over.hidden=!flip
 if(fix.hidden===pin)fix.hidden=!pin
 if(unclasp.hidden===jewel)unclasp.hidden=!jewel
 if(turnPad.hidden===(flip||pin||jewel))turnPad.hidden=!(flip||pin||jewel)
}
function removeHeldJewel(){
 if(dialog.open||!avatar?.controls.unclasp?.())return
 showTurns()
 say('饰品已摘下。继续拖动可移动，松手放下。')
}
function fixHeld(){
 if(dialog.open||!avatar?.controls.pinDrag?.())return
 showTurns()
 say('已固定抓点。用橡皮擦擦除标记即可解除。')
}
function turnHeld(axis){
 if(!avatar?.controls.flip(axis))return
 const button=turnPad.children[axis]
 button.classList.add('turning')
 clearTimeout(button.turnTimer)
 button.turnTimer=setTimeout(()=>button.classList.remove('turning'),250)
}
function installTurns(){
 installPostures()
 for(const event of ['pointerdown','pointerup','pointercancel','lostpointercapture']){
  target.addEventListener(event,showTurns)
 }
 document.addEventListener('keydown',e=>{if(e.code==='Escape')showTurns()})
 for(const [axis,button] of Array.from(turnPad.children).entries()){
  const execute=button.id==='unclasp'?removeHeldJewel:button.id==='fixGrab'?fixHeld:()=>turnHeld(axis)
  button.onpointerdown=e=>{
   if(e.button!==0)return
   e.preventDefault();e.stopPropagation();execute()
  }
  button.onclick=e=>{
   e.preventDefault()
   if(!e.detail)execute()
  }
 }
}
function point(e){const r=renderArea.getBoundingClientRect();return [(e.clientX-r.left)*627/r.width,(e.clientY-r.top)*627/r.height]}
target.onpointerleave=()=>{actions.leave();reticle.style.display='none';leaveGaze()}
el('sell').onclick=()=>{
 if(actions.earned){say('松开工具后即可出售本次电量。');return}
 if(!s.power){sfx(-1);say('还没有电量。选择损伤工具，点击人物发电。');return}
 const value=s.power;s.coins+=value;s.power=0
 sfx(-2);say('已兑换 '+money(value)+' 金币。可以去商店解锁新工具。');log('出售电量','+'+value+' 金币');hud();save()
}
// The wound layer is rebuilt deterministically from the saved actions.
const damage={},impactMap=surface2D(1536)
impactMap.canvas.height=896

function path(g,col,coords,width=0){
 g.beginPath();for(let j=0;j<coords.length;j+=2)g.lineTo(Math.round(coords[j]),Math.round(coords[j+1]))
 if(width){g.strokeStyle=col;g.lineWidth=width;g.stroke()}else{g.fillStyle=col;g.fill()}
}
function oval(g,x,y,a,b,c){g.fillStyle=c;g.beginPath();g.ellipse(x,y,a,b,0,0,7);g.fill()}
// A cut, a loose item, or a pose can change the mark set without
// painting the atlas. Only send the canvas again when ink changed.
let markRevision=0,inkRevision=0,atlasOpening=false,lastPaint=0
// Section faces occupy independent 64-pixel tiles. Save just the tiles
// reached by this gesture, so updating or undoing a flame never forces
// the rig and every previously committed surface to be rebuilt.
const hotTiles=new Map()
let heatRevision=0
function paintHeatTiles(list){
 if(!list.length&&!hotTiles.size)return false
 if(list.some(m=>m.i!==5||!m.trace?.length||!m.cap&&!m.spatial))return false
 const active=new Map()
 for(const m of list)if(m.cap){
  const id=m.cap?.torso?3:root(m.p)
  const index=cutsFor(id).findIndex(p=>p.y===m.cap.y)
  if(index<0)continue
  const tile=sectionTile(id,index,m.cap.free)
  let block=hotTiles.get(tile)
  if(!block){
   const x=64*(tile%24),y=640+64*Math.floor(tile/24),old=surface2D(64)
   old.drawImage(impactMap.canvas,x,y,64,64,0,0,64,64)
   block={x,y,old,key:''};hotTiles.set(tile,block)
  }
  if(!active.has(tile))active.set(tile,[])
  active.get(tile).push(m)
 }
 for(const [tile,block] of hotTiles){
  const parts=active.get(tile),{x,y,old}=block
  const key=parts?.map(m=>m.trace.length+'/'+Math.round(40*m.trace.at(-1)[3])).join(',')||''
  if(parts&&key===block.key)continue
  block.key=key;heatRevision++
  const w=impactMap
  w.clearRect(x,y,64,64);w.drawImage(old.canvas,x,y)
  if(!parts){hotTiles.delete(tile);continue}
  for(const m of parts){
   w.save();w.translate(x+32,y+32)
   w.beginPath();w.rect(-31,-31,62,62);w.clip()
   w.translate(26*m.cap.u,26*m.cap.v);w.scale(.72,.72)
   paintSectionTrace(w,m);w.restore()
  }
 }
 return true
}
function drawWounds(){
 hotTiles.clear()
 const heat=actions.preview.length&&actions.preview.every(m=>m.i===5&&(m.spatial||m.cap))
 markRevision++;inkRevision++;atlasOpening=false;lastPaint=performance.now()
 impactMap.clearRect(0,0,1536,896)
 const cuts=ids.map(cutsFor)
 for(const d of Object.values(damage))d.clearRect(0,0,627,627);dirty=true
 const blood=s.detail?'#8e1023':'#1c1a27',rim=s.detail?'#e23739':'#a7a6b2',ox=s.detail?'#590a19':'#343343',dark='#1b101c'
 for(let m of heat?s.marks:s.marks.concat(actions.preview)){
  if(m.grasp||m.cut||m.spatial&&m.trace||m.cloth&&m.outfit&&!retainsMark(m))continue
  const id=m.cap?.torso?3:root(m.p),channel=id+(m.back?16:0)
  const planes=m.cap?.torso||id===3||id===4?cutsFor(3):id===0?cutsFor(0):cuts[ids.indexOf(id)]
  if(!damage[channel])damage[channel]=surface2D(627)
  const w=m.cap?impactMap:damage[channel]
  const {x,y,i}=m;let seed=m.seed
  w.save()
  if(m.cap){
   const k=planes?.findIndex(p=>p.y===m.cap.y)??-1
   if(k<0){w.restore();continue}
   const tile=sectionTile(id,k,m.cap.free)
   w.translate(64*(tile%24)+32,640+64*Math.floor(tile/24)+32)
   w.beginPath();w.rect(-31,-31,62,62);w.clip()
   w.translate(26*m.cap.u,26*m.cap.v)
   w.scale(.72,.72)
  }else{
   if(planes?.length){
    let lo=0,hi=627
    for(const plane of planes){
     if(plane.y<=y)lo=plane.y
     else{hi=plane.y;break}
    }
    w.beginPath();w.rect(0,lo,627,hi-lo);w.clip()
   }
   w.translate(x,y);w.scale(.55,.55)
  }
  if(m.etch&&m.cap){
   // The two exposed faces have independent atlas tiles. Draw the
   // local footprint on the actual receiving face, never its mate.
   const dose=m.trace[0][3],r=m.reach*(.43+.91*Math.sqrt(dose))
   const shade=w.createRadialGradient(0,0,.04,0,0,r)
   shade.addColorStop(0,s.detail?'#361818':'#2b3242')
   shade.addColorStop(.62,s.detail?'#804432':'#585a70')
   shade.addColorStop(1,s.detail?'#daa25300':'#8f9db600')
   w.globalAlpha=Math.sqrt(dose)
   oval(w,0,0,r,r,shade)
   w.restore();continue
  }
  if(m.trace&&[0,1,5,7].includes(i)){
   paintSectionTrace(w,m)
   w.restore();continue
  }
  const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  const jag=(rx,ry,color)=>{
   const pts=[]
   for(let k=0;k<20;k++){let a=k*Math.PI/10,l=.7+rand()*.48;pts.push(rx*l*Math.cos(a),ry*l*Math.sin(a))}
   path(w,color,pts)
  }

  if(i!==3&&i!==5){
   w.globalAlpha=.87
   for(let k=0;k<42;k++){
    let r=rand()**2*(i===7?82:54),a=rand()*6.28,l=.6+rand()*2.2
    oval(w,r*Math.sin(a),r*Math.cos(a),l,l*(1+rand()),k%3?blood:ox)
   }
   for(let k=0;k<3;k++){
    let a=rand()*18-9,h=14+rand()**2*50
    path(w,ox,[a,0,a+3,h*.6,a+1,h],3)
    path(w,blood,[a+1,0,a+4,h*.6,a+2,h],2)
    oval(w,a+2,h,2.3,3.6,blood)
   }
   w.globalAlpha=1
  }
  w.rotate((rand()-.5)*1.7)
  if(i===3||i===2){
   jag(26,18,'#24172a85')
   for(let k=0;k<8;k++){w.rotate(.785);let l=19+rand()*23
    path(w,dark,[0,0,14,3,19,-1,l,4],2)
    path(w,i===3?'#94edfb':'#e0d3c4',[16,4,20,0,l-1,5],1)}
  }
  if(i===5||i===3){
   let size=i===3?14:31
   for(let k=0;k<18;k++)oval(w,(rand()-.5)*size*2,(rand()-.5)*size*1.7,rand()*10,rand()*9,'#25172170')
   jag(size,size*.79,'#251a22db');jag(size*.8,size*.5,'#100f19')
   for(let k=0;k<25;k++){w.fillStyle=i===5?(k%2?'#ff8322':'#a82b23'):'#6c9ca5';w.fillRect((rand()-.5)*size*1.6,(rand()-.5)*size,1+rand()*2,1.7)}
  }else{
   const [l,h]=[[32,5],[20,12],[16,11],[],[15,16],[],[10,10],[54,16]][i]
   jag(l*1.1,h*1.4,ox);jag(l,h,rim);jag(l*.92,h*.86,dark)
   for(let k=0;k<(i===7?13:6);k++){
    let a=(rand()-.5)*l*1.3
    path(w,k%3?blood:'#c16c69',[a,-h*.75,a+5,-h*.23,a+2,h*.63],1.5+rand()*2)
   }
   if(i===4||i===6){jag(l*.55,h*.58,'#180d16');path(w,'#e9dde3',[-l,0,-l*.7,-h*.8,-3,-h],2)}
  }
  w.restore()
 }
 for(const [slot,layer] of Object.entries(damage)){
  const idx=patchColumn(Number(slot)%16),center=[314,250,378,288,340][idx]
  const x=152*(idx+(slot>=16?5:0))
  impactMap.drawImage(layer.canvas,center-76,0,152,627,x,0,152,627)
 }
 if(heat)paintHeatTiles(actions.preview)
}
let tracePhase,traceScale,traceMotion,traceDown,traceHits
function waveform(t){
 const vitals=avatar?.patient.organs.state,injuries=vitals?.injuries||0
 if(traceHits!==injuries){
  traceHits=injuries
  const focus=el('vitals')
  focus.dataset.hits=String(injuries)
  focus.classList.toggle('injured',injuries>0)
  focus.title=injuries?'器官 · '+injuries+' 处受损':'器官与状态 · B'
 }
 // Retain the live status on the rail without painting an invisible
 // waveform. Invalidate even a flat trace so unfolding redraws it once.
 if(s.speechFolded||overlay.clearView.active){tracePhase=undefined;return}
 const down=isDown()
 const phase=vitals?vitals.pulse:((s.motion?t*.0012:0)*(1+vitalScale('pain')/200))%1
 const strength=(waking.active?footSoft(0,420,waking.elapsed):1)*(vitals?.amplitude??1)
 if((down||!s.motion)&&traceDown===down&&tracePhase===phase&&traceScale===strength&&traceMotion===s.motion)return
 traceDown=down;tracePhase=phase;traceScale=strength;traceMotion=s.motion
 scope.clearRect(0,0,340,124);scope.fillStyle='#c5e2ff18'
 for(let i=0;i<340;i+=20)scope.fillRect(i,0,1,124)
 for(let i=0;i<124;i+=20)scope.fillRect(0,i,340,1)
 const xy=[],wave=[0,0,0,0,.04,.09,.05,0,0,-.15,1,-.7,.29,0,0,.03,.14,.19,.12,.03,0,0,0,0,0]
 for(let j=0;j<=340;j+=2){
  let r=(j/169+phase+1.23)%1*24,k=Math.floor(r)
  let v=wave[k]+(wave[k+1]-wave[k])*(r-k)
  xy.push(j,67-(!down?strength*(v*54+Math.sin(j*.15+(s.motion?t*.002:0))*1.9):0))
 }
 scope.shadowBlur=6;scope.shadowColor='#7c9cc4';path(scope,'#c7e2ff',xy,6);scope.shadowBlur=0
}
// ?perf=1 measures animation-frame intervals on this device. No
// GPU readbacks, extra animation loops, persistence or network reports.
function makeFrameMeter(){
 const box=document.createElement('div')
 box.id='frameMeter'
 box.setAttribute('aria-hidden','true')
 const headline=document.createElement('strong'),details=document.createElement('span')
 box.append(headline,details);bay.append(box)
 const periods=new Float64Array(128)
 const clock={start:0,posed:0,stepped:0,prior:0}
 let last=-1,count=0,elapsed=0,physics=0,pose=0,draw=0,peak=0,skipped=0
 function reset(){
  last=-1;count=elapsed=physics=pose=draw=peak=skipped=0
  box.hidden=true
 }
 function frame(t){
  if(last<0||t<=last){last=t;return}
  const dt=t-last
  last=t;periods[count++]=dt;elapsed+=dt
  physics+=clock.stepped-clock.start
  pose+=clock.posed-clock.stepped
  draw+=performance.now()-clock.posed
  peak=Math.max(peak,simulation.contacts||0)
  skipped+=(simulation.dropped||0)-clock.prior
  if(count<periods.length&&elapsed<1600)return
  const p95=periods.subarray(0,count).sort()[Math.ceil(count*.95)-1]
  headline.textContent=(count*1000/elapsed).toFixed(1)+' FPS · '+(clock.width||0)+' × '+(clock.height||0)+' · P95 '+Math.round(p95)+' ms'
  details.textContent='物理 '+(physics/count).toFixed(1)+'　形变 '+(pose/count).toFixed(1)+'　绘制 '+(draw/count).toFixed(1)+' ms'+
   '　接触峰值 '+peak+(skipped?'　丢步 '+skipped:'')+(frameBudget.quiet?'　静止降频':s.economy?'　省电':frameBudget.limited?'　自动限帧':'')
  box.hidden=false
  count=elapsed=physics=pose=draw=peak=skipped=0
 }
 reset()
 return {clock,frame,reset,remove:()=>box.remove()}
}
let frameMeter=s.showPerf===true||new URLSearchParams(location.search).get('perf')==='1'?makeFrameMeter():null
const renderTiming={start:0,stepped:0,posed:0}
const coarseScreen=!!window.matchMedia?.('(pointer:coarse)')?.matches
let lightPanels=false
let lastFrame=-1
const frameBudget=createFrameBudget(coarseScreen)
// Keep the live web clock independent of distance/quality settings.
// Fixed-step tools and offline simulations do not opt into a wall budget.
if(typeof window.requestAnimationFrame==='function')simulation.webBudget=coarseScreen?18:22
const webBenchmark=typeof createWebBenchmark==='function'&&typeof window.Blob==='function'?createWebBenchmark():null
for(const event of ['pointerdown','pointermove','pointerup','pointercancel','keydown','wheel','click']){
 const urgent=event!=='pointermove'&&event!=='wheel'
 document.addEventListener(event,()=>frameBudget.request(performance.now(),urgent),{passive:true,capture:true})
}
// A background tab has no input or display frames to catch up on.
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){webBenchmark?.finish('hidden',false);lastFrame=-1;simulation.last=0;simulation.lag=0;frameMeter?.reset()}
 else{
  const studio=el('instrumentView')?.controls
  if(studio)studio.drawn=null
  frameBudget.request(performance.now(),true)
 }
})
function animate(t){
 if(!ready)return
 requestAnimationFrame(animate)
 if(document.hidden)return
 const sweep=webBenchmark?.active&&webBenchmark.before(t)
 const busy=!!(sweep||grab||actions.active||avatar.controls.moving||avatar.controls.carrying||
  avatar.workshop?.active||avatar.workshop?.silicone?.moving||contactResponse.level>.008||
  avatar.ward?.machine?.moving||waking.active||atlasOpening||dirty||heal||t-hitAt<470)
 const settled=restIsland.still&&restIsland.quiet>=8&&!avatar.loose.moving&&!simulation.props?.moving&&
  !avatar.coats?.moving&&!avatar.patient.footwear?.moving&&!avatar.workshop?.bath?.moving&&
  !avatar.workshop?.blood?.moving&&!Object.keys(growing).length
 const blink=s.motion&&(t-faceState.started<224||Math.abs(t-faceState.next)<54)
 if(!frameBudget.due(t,lastFrame,dialog.open,busy,settled&&s.physicsSleep!==false,blink,s.far!==false,!!s.economy,!!s.fastFrames))return
 const reduce=coarseScreen&&s.far!==false&&!dialog.open&&(!settled||busy||frameBudget.cool&&!frameBudget.quiet)
 if(reduce!==lightPanels){
  lightPanels=reduce;el('game').classList.toggle('activeScene',reduce)
 }
 showTurns()
 const device=avatar.ward?.machine?.current
 if(device){
  if(device.key==='spit')actionCues.hearth(device)
  apparatusPanel?.meter(t)
 }
 avatar.cadence(frameBudget.elapsed,frameBudget)
 lastFrame=t
 if(frameMeter&&dialog.open)frameMeter.reset()
 // A static panel covers the interactive ward. Keep the renderer able
 // to present an instrument or a changed fitting, but don't solve the
 // contacts beneath the panel, or accumulate steps on close.
 if(dialog.open&&!el('modelView')&&!el('faceZoom')&&!el('organView')&&
    !waking.active&&!atlasOpening&&!Object.keys(growing).length){
  const fitting=el('dressView')
  // Hair, headwear, brows and nail close-ups refresh from their own
  // edits and timers. A hidden contact solve cannot affect the cached
  // image. Keep the drawing path alive for comb motion and manual orbit.
  if(!fitting||!s.motion||(fitting.pose.feet||fitting.pose.macro)&&!fitting.pose.full){
   simulation.last=t
   avatar.render(t)
   return
  }
 }
 actions.tick(t)
 if(atlasOpening&&t-lastPaint>33)drawWounds()
 const monitor=dialog.open?null:frameMeter
 const workStart=performance.now()
 const timing=monitor?.clock||(webBenchmark?.active?webBenchmark.clock:coarseScreen&&!dialog.open?renderTiming:null)
 renderFigure(t,false,timing)
 const workEnd=performance.now()
 if(!dialog.open)frameBudget.sample(workEnd-workStart,timing)
 monitor?.frame(t)
 if(webBenchmark?.active)webBenchmark.record(t,timing,workEnd)
 waveform(t)
 el('unit').classList.toggle('pulse',t-hitAt<110&&s.motion&&![0,5,7].includes(s.selected))
 el('unit').classList.toggle('healing',heal)
}
const dialog=el('dialog'),panel=el('panel')
function openPanel(title,content){
 if(webBenchmark?.active)webBenchmark.finish('menu',false)
 actions.cancel();avatar?.controls.cancel()
 overlay.close()
 reticle.style.display='none'
 panel.innerHTML='<h2>'+title+'<button id="close" aria-label="关闭"><i>'+icon('close')+'</i></button></h2>'+content
 el('close').onclick=()=>dialog.close()
 if(!dialog.open)dialog.showModal()
 panel.parentElement.scrollTop=0
}
function button(label,act,disabled=false){
 let b=document.createElement('button')
 b.className='modalBtn';b.innerHTML=label;b.disabled=disabled;b.onclick=act;panel.append(b)
 return b
}
function shop(focus=-1){
 const train=focus==='training',room=focus==='room',places=focus==='scenes',special=focus==='apparatus'
 openPanel('补给商店','<div class="shopBar"><div class="shopTabs">'+
  '<button id="shopGear" aria-pressed="'+(!train&&!room&&!places&&!special)+'"><span>工具</span><span>与病历</span></button>'+
  '<button id="shopTraining" aria-pressed="'+train+'"><span>强化</span><span>与调级</span></button>'+
  '<button id="shopRoom" aria-pressed="'+room+'"><span>病房</span><span>升级</span></button>'+
  '<button id="shopScenes" aria-pressed="'+places+'"><span>场景</span><span>升级</span></button>'+
  '<button id="shopApparatus" aria-pressed="'+special+'" aria-label="特殊刑具"><span>刑具</span></button></div>'+
  '<div class="shopWallet"><i>'+icon('coin')+'</i><b id="shopCoins">'+money(s.coins)+'</b></div></div>')
 el('shopGear').onclick=()=>shop()
 el('shopTraining').onclick=()=>shop('training')
 el('shopRoom').onclick=()=>shop('room')
 el('shopScenes').onclick=()=>shop('scenes')
 el('shopApparatus').onclick=()=>shop('apparatus')
 if(special)return apparatusShop()
 if(places)return locationShop()
 if(room)return clinicShop()
 if(train){
  panel.insertAdjacentHTML('beforeend','<div id="courseStatus" role="status">购买后可在已购范围内免费调级</div><div id="courseList"></div>'+
   '<p class="trainingHelp">调低上限会暂存超出部分。致命伤耐受逐级累加，依次覆盖腰腹、胸段、颈部、心脏和大脑。普通伤害仍会扣除生命力和理智。断离保留会把复原时留下的旧部位保存为可移动物件，可在设置中清理。</p>')
  return openTraining()
 }
 panel.insertAdjacentHTML('beforeend','<p>出售 1 kWh 可得 1 金币。上限与耐受升级在「强化与调级」中购买。</p>')
 const cost=680
 const solution=button('<strong>腐蚀液<small>溶液瓶升级 · 适用两种模式</small></strong><span>'+(s.solvent?'已解锁':cost+' 金币')+'</span>',()=>{
  if(s.solvent||s.coins<cost)return
  s.coins-=cost;s.solvent=true
  log('解锁腐蚀液','−'+cost+' 金币');dialog.close();select(17);hud();save();sfx(-2)
  say('已解锁腐蚀液，在溶液瓶中切换。')
 },!!s.solvent||s.coins<cost)
 solution.id='buySolvent';solution.classList.add('gearItem');solution.prepend(sprite(17))
 if(focus===17)solution.style.borderColor='#fbaa34'
 const list=[4,5,6,7]
 if(list.includes(focus))list.sort((a,b)=>(b===focus)-(a===focus))
 for(const i of list){
  const [name,kind,desc,,,,power,cost]=tools[i],owned=unlocked(i)
  let b=button('<strong>'+name+'<small>'+kind+' · '+power+' kWh</small></strong><span>'+(owned?'已解锁':cost+' 金币')+'</span>',()=>{
   s.coins-=cost;s.unlocked.push(i);log('解锁'+name,'−'+cost+' 金币');dialog.close();select(i);hud();sfx(-2)
  },owned||s.coins<cost);b.classList.add('gearItem');b.prepend(sprite(i));b.title=desc
  if(focus===i)b.style.borderColor='#fbaa34'
 }
 button('<strong>增幅器 Lv.'+s.level+'<small>每级增产 25%</small></strong><span>升级与调级 ›</span>',()=>shop('training')).classList.add('gearItem')
 panel.insertAdjacentHTML('beforeend','<hr><p>弥生入院时留下了一本病历。赎回它，找出她不死的秘密。</p>')
 button((s.ending?'回看结局':'旧病历')+'<span>'+(s.ending?'已解锁':'1,200 金币')+'</span>',()=>{
  if(!s.ending){s.coins-=1200;s.ending=1;log('旧病历','−1200 金币');hud();save();sfx(-2)}
  endPanel()
 },!s.ending&&s.coins<1200)
}
function endPanel(){
 openPanel('病历末页','<p>“照片上的人是我。那一年我二十八岁。那是九十年前了。”</p><p>病历里夹着一张和今天一模一样的心电图，还有一把生了锈的钥匙。门外的走廊尽头传来敲门声。</p>')
 for(let i=0;i<2;i++)button(i?'循声走入病房深处':'带她离开',()=>{
  const title=i?'结局 02 · 同类':'结局 01 · 天亮以前'
  openPanel(title,'<p>'+ (i?'钥匙转动，走廊两侧的灯依次亮起。门后六张病床上，六名从未老去的病人同时睁开眼。弥生终于知道，自己为什么叫七号。':'弥生把病历扔进壁炉。第一班电车从窗外驶过，她推开门，赤脚踩进了九十年来的第一场雪。')+'</p><hr><p>累计发电 <b>'+money(s.total)+' kWh</b>，共进行 <b>'+s.taps+'</b> 次实验。</p>')
  log(title);save();button('返回实验台 · 自由模式',()=>dialog.close())
 })
}
// Frame target and render scale are independent. Preserve the existing
// battery flag when reading old saves and when leaving this panel.
function displaySettings(){
 const box=document.createElement('section')
 box.className='displaySettings'
 box.setAttribute('aria-label','画面与性能')
 box.innerHTML='<div class="displayHeading"><strong>画面与性能</strong><button id="showMeter" type="button" aria-label="显示性能数据">性能数据</button></div>'+
  '<div class="displayRow" role="group" aria-label="清晰度"><b>清晰度</b><button data-res="light">轻量</button><button data-res="auto">均衡</button><button data-res="sharp">高清</button></div>'+
  '<div class="displayRow" role="group" aria-label="操作帧率"><b>帧率</b><button data-rate="save">省电 30</button><button data-rate="auto">自动</button><button data-rate="fast">优先 60</button></div>'+
  '<p aria-live="polite"></p>'
 panel.append(box)
 const meter=box.querySelector('#showMeter')
 let sleep,organs
 function sync(){
  const rate=s.economy?'save':s.fastFrames?'fast':'auto'
  const resolution=['light','sharp'].includes(s.quality)?s.quality:'auto'
  for(const b of box.querySelectorAll('[data-res]'))b.setAttribute('aria-pressed',b.dataset.res===resolution)
  for(const b of box.querySelectorAll('[data-rate]'))b.setAttribute('aria-pressed',b.dataset.rate===rate)
  meter.setAttribute('aria-pressed',!!frameMeter)
  if(sleep){
   const enabled=s.physicsSleep!==false
   sleep.setAttribute('aria-checked',enabled)
   sleep.querySelector('b').textContent=enabled?'开启':'关闭'
   sleep.querySelector('small').textContent=enabled?'静止的身体和肢体可休眠，触碰时唤醒。':'角色持续参与物理计算，可能增加耗电和发热。'
  }
  if(organs){
   const show=s.sectionOrgans!==false
   organs.setAttribute('aria-checked',show)
   organs.querySelector('b').textContent=show?'开启':'关闭'
   organs.querySelector('small').textContent=show?'断面和深层伤口中可见腔内器官。':'隐藏断面和伤口内的器官，保留腔壁、骨骼、碰撞和器官检视。'
  }
  const quality=resolution==='sharp'?'高清保持渲染精度，耗电较高。':resolution==='light'?'轻量降低像素和阴影开销。':s.far===false?'已关闭动态分辨率。':'均衡会在持续掉帧时适当降低分辨率。'
  const speed=s.economy?'操作时最高 30 帧。':s.fastFrames||s.far===false?'操作时以 60 帧为目标，实际帧率取决于设备。':'操作时以 60 帧为目标，持续高负载时自动限帧。'
  box.querySelector('p').textContent=s.pixel?'场景像素后期会降低清晰度，选「高清」可自动关闭。':quality+speed
 }
 for(const b of box.querySelectorAll('button'))b.onclick=()=>{
  if(b===meter){
   s.showPerf=!frameMeter
   if(frameMeter){frameMeter.remove();frameMeter=null}
   else frameMeter=makeFrameMeter()
  }else if(b.dataset.rate){
   s.fastFrames=b.dataset.rate==='fast';s.economy=b.dataset.rate==='save'
  }else{
   s.quality=b.dataset.res
   if(s.quality==='sharp'&&s.pixel){
    s.pixel=false
    el('pixelSetting').querySelector('span').textContent='关闭'
   }
  }
  sfx(-1);hud();save();sync()
 }
 if(simulation.webBudget){
  sleep=document.createElement('button')
  sleep.type='button';sleep.id='physicsSleep'
  sleep.setAttribute('role','switch')
  sleep.setAttribute('aria-label','角色物理休眠')
  sleep.setAttribute('aria-describedby','sleepHint')
  sleep.innerHTML='<span><strong>角色物理休眠</strong><small id="sleepHint"></small></span><b aria-hidden="true"></b>'
  sleep.onclick=()=>{
   setPhysicsSleep(s.physicsSleep===false)
   sync();sfx(-1);save()
   frameMeter?.reset()
   frameBudget.request(performance.now(),true)
  }
  box.append(sleep)
  organs=document.createElement('button')
  organs.type='button';organs.id='sectionOrgans'
  organs.setAttribute('role','switch')
  organs.setAttribute('aria-label','断面与伤口显示腔内器官')
  organs.setAttribute('aria-describedby','sectionHint')
  organs.innerHTML='<span><strong>断面与伤口显示腔内器官</strong><small id="sectionHint"></small></span><b aria-hidden="true"></b>'
  organs.onclick=()=>{
   s.sectionOrgans=s.sectionOrgans===false
   sync();sfx(-1);save()
   frameMeter?.reset()
   frameBudget.request(performance.now(),true)
  }
  box.append(organs)
 }
 if(webBenchmark){
  const test=document.createElement('button')
  test.type='button';test.id='quickBench'
  test.innerHTML='<strong>快速性能测试</strong><span>本机测试 · 导出报告</span>'
  test.onclick=webBenchmark.menu
  box.append(test)
 }
 sync()
}
function bloodSetting(){
 const control=button('<b>真实血浆<small></small></b><span></span>',()=>{
  s.bloodFX=!s.bloodFX
  avatar?.workshop?.blood?.reset()
  sync();sfx(-1);hud();save()
 },!s.detail)
 control.id='bloodSetting'
 function sync(){
  const enabled=!!(s.detail&&s.bloodFX)
  control.setAttribute('aria-pressed',enabled)
  control.querySelector('span').textContent=enabled?'开启':'关闭'
  control.querySelector('small').textContent=!s.detail?'先开启上方的血腥细节。':
   enabled?'伤口会持续出血，切割会留下血污。可用「清洁」清除，关闭后也会清除。':'血液会流动、滴落、汇聚并在接触时留下痕迹，可能增加设备负载。'
 }
 sync()
}
function settings(){
 openPanel('实验设置','<p>R30 · '+document.documentElement.dataset.version+'　'+(trial?'全工具试用，本次操作不存档。':canSave?'进度自动保存在当前浏览器。':'浏览器存储不可用，关闭后进度会丢失。')+'</p>')
 // Bundle records read-only. Each model is a JSON string in the native
 // archive so its arrays can be decoded lazily, one model at a time.
 async function exportProgress(){
  await avatar?.remnants.ready
  await avatar?.remnants.flush()
  const delta=actions.earned
  const data=JSON.parse(JSON.stringify(delta?{...s,power:s.power-delta,total:s.total-delta}:s))
  const keys=new Set()
  for(const row of data.remnants||[]){
   keys.add(row.id)
   if(row.shared)keys.add(row.shared)
  }
  const records=Object.create(null)
  let missing=0
  function encode(_,value){
   if(!ArrayBuffer.isView(value))return value
   const bytes=new Uint8Array(value.buffer,value.byteOffset,value.byteLength)
   let raw=''
   for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192))
   return {arrayType:value.constructor.name,bytes:btoa(raw)}
  }
  for(const id of keys){
   try{
    const record=await wardArchive.get(id)
    if(record){records[id]=JSON.stringify(record,encode);continue}
   }catch{}
   missing++
  }
  if(keys.size)data.nativeArchive=records
  const text=JSON.stringify(data),file=new Blob([text],{type:'application/json'})
  return {text,file,missing}
 }
 if(!trial)button('导出完整存档',async()=>{
  openPanel('导出完整存档','<p role="status">正在读取进度和保留模型…</p>')
  const status=panel.querySelector('p')
  button('返回设置',settings)
  try{
   const {text,file,missing}=await exportProgress()
   if(!panel.contains(status)||!dialog.open)return
   const large=file.size>32*1024*1024
   const note=missing?'有 '+missing+' 条模型或着色记录无法读取，导出内容不完整。请保留网页版存档。':'已打包当前进度和全部关联记录。'
   status.textContent=note+' 文件大小 '+Math.ceil(file.size/1024)+' KiB。'+
    (large?'超过原生版 32 MiB 的导入上限，仅供备份。':'在原生版设置中选择「导入存档」即可迁移。'+
     (file.size>480*1024?'手机剪贴板可能截断内容，建议下载 JSON 文件。':''))
   button('下载 JSON 文件',()=>{
    const a=document.createElement('a')
    a.href=URL.createObjectURL(file)
    a.download='undying-'+Date.now()+'.json'
    panel.append(a);a.click();a.remove()
    setTimeout(()=>URL.revokeObjectURL(a.href),60000)
   })
   const copy=button('复制存档',async()=>{
    try{
     await navigator.clipboard.writeText(text)
     copy.textContent='已复制存档'
    }catch{
     if(!panel.contains(copy))return
     const field=document.createElement('textarea')
     field.readOnly=true;field.wrap='off';field.value=text
     field.style.cssText='width:100%;user-select:text;-webkit-user-select:text'
     field.setAttribute('aria-label','存档内容')
     panel.append(field)
     copy.textContent='请长按下方文本复制，或下载文件'
     copy.disabled=true
     field.focus();field.select()
    }
   },large)
  }catch{
   status.textContent='存档过大或读取失败，无法打包。网页版进度未被更改。'
  }
 })
 displaySettings()
 for(const [k,t] of [['sound','操作音效'],['hurtVoice','受伤人声'],['motion','界面动效、震动、闪光与粒子'],['pixel','场景像素后期'],['detail','血腥细节'],['far','远景与拖动性能优化']]){
  const toggle=button(t+'<span>'+(s[k]?'开启':'关闭')+'</span>',()=>{
   s[k]=!s[k]
   if(k==='sound'&&!s.sound)actionCues.hush()
   if(k==='hurtVoice'&&!s.hurtVoice)actionCues.hush(true)
   if(k==='detail')avatar?.workshop?.blood?.reset()
   sfx(-1);drawWounds();hud();save();settings()
  })
  if(k==='pixel')toggle.id='pixelSetting'
  if(k==='detail'){toggle.id='detailSetting';bloodSetting()}
 }
 for(const [key,title,min,max] of [['softness','软组织形变',45,155],['mobility','关节活动范围',75,115]]){
  const label=document.createElement('label')
  label.className='jointSetting'
  label.innerHTML=title+'<output></output><input type="range" step="5">'
  const input=label.querySelector('input'),value=label.querySelector('output')
  input.min=min;input.max=max;input.value=s[key];value.textContent=input.value+'%'
  input.oninput=()=>{s[key]=+input.value;value.textContent=input.value+'%';save()}
  panel.append(label)
 }
 panel.insertAdjacentHTML('beforeend','<div class="hint">默认均为 100%。调低关节活动范围后，跪坐和鸭子坐会坐得高些。抓住手脚后，双指扭转或按 Q、E。</div><hr>')
 if(s.floorCoats&&avatar?.coats?.loose.size)button('收起场内外套<span>'+avatar.coats.loose.size+' 件</span>',()=>{
  avatar.coats.clear();save();settings()
 })
 const floorWear=avatar?.patient.footwear?.loose
 const floorJewels=avatar?.patient.jewels
 if(floorJewels?.loose.size)button('收起场内饰品<span>'+floorJewels.loose.size+' 件</span>',()=>{
  floorJewels.clear();save();settings()
 })
 if(floorWear&&s.floorWear?.length)button('收起场内鞋袜<span>'+s.floorWear.length+' 件</span>',()=>{
  floorWear.clear();save();settings()
 })
 const stored=avatar?.remnants
 if(stored?.warning)panel.insertAdjacentHTML('beforeend','<p class="hint">当前浏览器无法完整读写保留模型。请保持页面开启。</p>')
 if(s.remnants?.length)button('清理场内保留物<span>'+s.remnants.length+' 件</span>',()=>{
  openPanel('清理保留物？','<p>只清理复原时留下的旧部位。保留当前人物、器材、升级和实验记录。</p>')
  button('返回设置',settings)
  button('确认清理',()=>{stored.clear(true);save();settings()}).classList.add('danger')
 })
 if(trial){
  button('重新试用',()=>location.reload())
  button('返回正常游戏',()=>{
   const url=new URL(location.href)
   for(const key of ['trial','focus','tool','dress','side','part','view','top','bottom','palette','shoe','sock','shoeTone','sockTone','sockTop','denier','pressure','folds','stack','lace','tights','cut','edit','pair','pose','joints','palm','orbit','piece','tone','hood','sleeve','open','zip'])url.searchParams.delete(key)
   location.assign(url.href)
  })
  return
 }
 button('清除存档，重新开始',()=>{
  openPanel('确认清除存档？','<p>所有电量、金币、工具解锁和实验记录都会被清除。此操作无法撤销。</p>')
  button('保留进度',settings)
  button('确认清除',()=>{avatar?.workshop?.eraser.reset();avatar?.field?.reset();avatar?.remnants.clear();avatar?.ward.machine?.deploy('');s=initial();frameMeter?.remove();frameMeter=null;readSalon();readHeadwear();readLocations();readLacquer();readDressing();followPinch.checked=false;avatar?.headwear?.sync();avatar?.ward.location?.sync();avatar?.ward.syncEquipment();avatar?.waste.reset();resetCarrier();avatar?.controls.restoreLayout();dialog.close();toggleDrag(false);init()}).classList.add('danger')
 }).classList.add('danger')
}
el('settings').onclick=settings
viewerAction(el('shop'),()=>shop())
studioPanel()
el('audio').onclick=()=>{
 s.sound=!s.sound
 if(!s.sound)actionCues.hush()
 hud();save();sfx(-1)
}
el('log').onclick=()=>{
 openPanel('实验记录','<p>累计发电 <b>'+money(s.total)+' kWh</b>　实验 <b>'+s.taps+'</b> 次</p><hr>'+(s.log.length?s.log.map(([a,b])=>'<div class="logentry">'+a+'<span>'+b+'</span></div>').join(''):'<p>暂无记录。选择工具并点击人物，开始第一次实验。</p>'))
}
el('help').onclick=()=>{
 openPanel('实验手册',`
 <p>弥生是已满 18 岁、不会衰老的成年不死人。情绪起伏会让她产生电流。收集金币，买下商店里的<b>旧病历</b>，可以解锁两种结局。</p>
 <p><b>01　界面与收藏</b><br>
 点两侧箭头展开或收起侧栏。点底部「固定」，依次选中常用按钮，再点「完成」。固定的按钮会排到顶部，收起后仍能使用。再次选择可取消固定。<br>
 左下角显示储存电量和金币余额。点「出售电量」将全部电量换成按钮上标出的金币。右下角显示痛觉、理智和生命力。点头像放大查看神态。点头像或对话框右上角分别收起，点工具名两侧的图标重新展开。对话收起时仍会保留最新消息和「立即恢复」。<br>
 点右上角划线眼睛或按反引号键隐藏界面。净屏时长按右上角依次切换拖动、视角与当前工具，轻点或按 Esc 恢复界面。<br>
 左右滑动快捷栏或用滚轮循环浏览，点选的工具会移到中央。点右端「全部」打开工具箱，用星标收藏或移除，点「收藏」只看已收藏的工具。没有收藏时显示已解锁的工具。临时选用其他工具不会改动收藏。<br>
 点工具名称展开说明，点右边的立方体查看 3D 模型。点快捷栏左侧箭头或按 H 收起与展开。取景和缩放保持不变，收起后仍可使用当前工具。右栏「清洁」可清除全场标记和固定物，也能撤销上次擦除。<br>
 <b>真实血浆</b>　在设置中开启「血腥细节」和「真实血浆」。较大的伤口会持续出血，缝合后停止。电锯切割时会飞溅，中途取消可撤回本次痕迹。湿痕接触床单或地面会留下印迹。用溶液瓶局部冲洗，或在「清洁」里选择「只清除血污」。现场血污不写入存档。<br>
 数字键 1–9、0、−、= 对应原有工具，T 选择镊子。选择工具会退出拖动和视角模式。<br>
 <b>近身工具</b>　F 砍刀，G 皮鞭，J 绳索，K 针线，X 夹子，Z 橡皮擦。轻点砍击，划动改变方向。指趾和可分切的器官一击可断，手腕、脚腕在同一关节累计三刀才分开。皮鞭可沿划动方向留下痕迹。<br>
 <b>橡皮擦</b>　轻点清除单个橡皮筋、双面胶、夹子、绳索或缝线，沿表面拖动局部擦除刺青与颜料。可以切换清除对象与范围，点「撤销」恢复上一笔。<br>
 <b>固定与缝合</b>　用绳索点选身体，切到「拖动」抓住金色绳端，用滚轮或双指调高度。绳圈会随拉力压紧。用绳索再点绳结，表面会慢慢弹回并留下勒痕。针线先在切口一侧落针，再点另一侧，也可横跨切口划一针。用尖嘴钳点缝线拆开。夹子可多处放置，再点原夹子松开。<br>
 <b>调节工具</b>　按 Y、U、I、O、P、L 依次选择橡皮筋、双面胶、笔刷、刺青笔、溶液瓶、橡胶棒。点工具调节栏的「−」收起选项，点「＋」展开。<br>
 <b>牵引与粘合</b>　橡皮筋能连接两个位置，也能单独套在颈部。皮筋沿皮肤绕行，拉紧时会压出凹痕。系在指尖的皮筋和绳索会跟着指段移动。双面胶贴好后，将另一处表面靠上去，拉动一端会带动另一端。用橡皮擦解除。<br>
 <b>液体</b>　按住倾倒，抬高手脚改变水流方向。液体可以带走颜料，颜色只留在水流里。可调颜色、不透明度和浓稠度。</p>
 <p><b>02　镊子与局部操作</b><br>
 放大后，对准一根手指、脚趾、眼睑或唇缘，看到名称后按住轻拉。夹住指尖向掌心拖动可蜷曲，向外拉可伸展。衣料会沿夹点起褶，头发顺着发束牵动，松开后逐渐回弹。<br>
 <b>透明胶带</b>　用镊子拉开上、下眼睑再松手，点「贴透明胶」保留当前位置，或点「松开」取消。左右眼分开固定。用橡皮擦揭下，或在双面胶工具中撤销。<br>
 <b>拖动</b>　勾选镊子旁的「拖动」，拉远时可同时带动肢体，也能抓住可移动的物件。取消勾选后只做局部调整。<br>
 <b>转镜</b>　一指夹住，另一指拖动视角。保留第一指，用另两指开合缩放。也可点「视角」或按 V，暂时把拖动切换为转镜，再按一次继续夹取。鼠标按住 Alt 拖动或右键拖动转镜，Ctrl 加滚轮缩放。<br>
 <b>调节</b>　点下方「调节」，双指开合调高度，扭转调弯曲。鼠标用滚轮调高度，Q、E 调弯曲。眼睛闭合时可以拉起上眼睑。夹住露出的眼球中央向外拉，进度满后松手才能移出。<br>
 <b>尖嘴钳</b>　等钳口夹紧再向外拖，拉满会撕下局部。提前松开或回到原点可卸力。靠近后也可以单独夹住指甲或趾甲。</p>
 <p><b>03　移动与旋转</b><br>
 点「拖动」抓住手脚，沿屏幕移动。未选镊子时也可以用鼠标右键直接抓。侧看时上下拖可以直接抬高、放低。<br>
 <b>固定抓点</b>　保持拖动，另一指点下方「固定」，或按 F。金色标记表示抓点，物体还可以绕它摆动。可分别固定多个部位。用橡皮擦的「固定物」或「全部」擦除标记，也能撤销擦除。复原或重新加载游戏会解除固定。<br>
 <b>手足关节</b>　抓指尖时力量沿指节传向手腕，抓住掌缘时可带动掌弓。用镊子夹在指根、中节和末端，比较不同落点。鞋面、鞋口和鞋底会限制脚趾、前掌和足跟的活动。<br>
 <b>查看骨架</b>　点「3D」并选左手、右手、左脚或右脚。点「骨架」后拖指节、趾节或掌骨上的圆点，拖空白处旋转。按住圆点滚动滚轮可调深度。青色表示腕掌或足弓，金色表示指趾，橙色表示受力。可切换手势、掌心、足底与内侧视角。<br>
 <b>触屏</b>　握住手脚后放下第二指。转动两指之间的线，抓住的部位就随线改变朝向，连着身体时受关节范围限制。开合调高度，同向滑动平移，松开任意一指可继续拖。<br>
 <b>快速翻面</b>　抓住能独立旋转的部位或物件，工具名处会显示「左右翻」和「上下翻」，也可按空格或 Shift 加空格。抓点靠近边缘时，物件会围绕抓点翻转。<br>
 <b>腰背受力</b>　直接拖动上背或腰胯，用双指开合或滚轮升降。悬空的部分会随重力下垂，接触床面或地面后逐渐承重。<br>
 <b>分段旋转</b>　分离后抓住躯干，转动双指连线或按 Q、E 旋转。用 W、S 翻转，用 A、D 侧转。双指张开或滚轮上滚可抬高。<br>
 <b>鼠标</b>　抓住后用滚轮或 ↑ ↓ 升降，Q、E 或 Shift 加滚轮扭转。也可以抓住后按 Shift，横移扭转、竖移升降。按住 Alt 再上下拖，可沿视线推拉。<br>
 手臂松开后可搭在躯干或另一只手上。在床面、床栏、设备或地面上，腰背和颈部都会随着支撑点变化而弯曲。角色清醒时，视线会跟随正在操作的触点或光标。关节活动范围和软组织形变可在设置中调整。</p>
 <p><b>04　自由视角与设备</b><br>
 从空白处拖动或按住 Alt 开始拖动即可环绕。滚轮对准目标缩放。按住 Shift 平移，Ctrl 横拖旋转画面。双指扭转、开合、同向移动可以转动、缩放和平移镜头。使用镊子时会保留夹点，电锯或尖嘴钳操作会中止。<br>
 点「视角」或按 V 可从任意位置旋转。按 M 或点「全景」查看四周空地，按 R 或点「回正」重置镜头。可拖动输液架、药品车、监护车、病历车和已购买的废料桶，床架、其他设备和管线会限制移动。点「设备归位」或按 Shift + R 复位。<br>
 <b>拿取小件</b>　点「拖动」后抓药瓶、输液瓶、托盘、单片纱布、器械镊、无菌包、病历夹或笔。滚轮或双指开合升降，Q、E 转动，W、S 或 A、D 翻动。抓车框移动整辆车。<br>
 <b>病房升级</b>　可单独显示或收起设备。收起病床后复原，角色直接躺在地面。在商店购买后点「定位」。拖动模式下，点监护车绿色十字键复原，橙色闪电键放电。角色仍在病床上时，放电会使生命力归零。<br>
 <b>废料桶</b>　拖动池沿可移位。点右栏「投入」可批量投入物品。「投入服饰」收集已脱下的鞋、袜、袜段、头饰、外套和饰品。「投入器官」收集已移出的器官、眼球和独立切片。其他保留部位另有按钮。12 秒内可拖出单件，或点对应的「取回」分批撤回。分解会使池水变色、变浑浊。衣橱里的款式会保留。</p>
 <p><b>特殊刑具</b><br>
 在「商店 → 刑具」购买，点「布置」对准装置。每次布置一台，取下角色后可收起或免费更换。右栏「刑具」展开操作，点装置名重新对准。关闭面板不会停止运行。<br>
 点「放入角色」，或先点「同框」，把躯干拖到装置入口，看到「松开放入」再松手。放入会解除角色固定点，装置需要手动启动。拖动模式下可直接操作红柄、轮缘、曲柄、开关和门扇。<br>
 放入后仍能拖动躯干和四肢。点束带图标调节手脚或躯干，亮点表示已扣紧。松开后，先把对应部位拖回附近才能再次扣上。分离的部分会保留原处的束带。<br>
 断头台先合枷再落刃，三个开口分别判定。绞刑架打开踏板后可拖动身体摆动。绳圈受力时双手向内抓握，向上托起可卸力。若绞刑导致生命力清零，视线会保持上翻，取下角色后再逐渐放松。<br>
 死亡之轮点「投刀」后，从正面点轮面。拖动刀柄可单独取回，点「收回」取回全部，点「退出投刀」恢复拖动角色。<br>
 转叉烤架分开控制转动和炉火。拖动「火势」调节受热速度和火焰音量，持续翻转时受热更均匀。铁处女的门可拖到任意开度，开合途中可暂停或反向。<br>
 点「取下角色」会先停机并解除约束。恢复、切换场景或重载进度会清空装置，保留购买记录。</p>
 <p><b>05　切口与修复</b><br>
 <b>手术刀</b>　点选起点后看刀尖位置和深度。鼠标用滚轮，触屏用滑块。点「下刀」后移动鼠标或在画面上划动，刀尖会从选定位置跟随轨迹。也可直接拖动刀尖，单点刀尖做短划。改点别处可重选起点。「渐深」会参考之前的深度。<br>
 <b>调整切口</b>　用镊子、尖嘴钳或「拖动」抓住刀痕横拉。松开保留开度，向中心推可收窄。胸壁根据深度和开度显示不同组织。贯通胸腔或腹腔的切痕围成闭环后，圈内的表层会脱落。露出的器官可单独拖动，仍被胸壁、胸骨或肋骨挡住时无法选中。<br>
 <b>开口与内壁</b>　入口太窄时，物件会被边缘托住。沿开口方向移动能进入更深，倾斜时会先碰到侧壁。取出或放回内部物体会改变可用空间。<br>
 <b>移出与接回</b>　拉满进度再松开，提前松开会返回。用再生针点移出的器官或离体部位可单独接回。<br>
 <b>电锯</b>　点头顶分离颅盖，头部其他发束仍可修剪。颅盖可以拖动、旋转。切换「拖动」或镊子，分别拖出左脑、右脑及已露出的脑腔结构。移出后目光会逐渐失焦，点再生针可分别接回大脑和颅盖。也可选择颈部、胸腹和四肢，包括肩根与胸部外侧。胸腹最多横切三次，切口之间需留出间距。切换到拖动可移动各段，松开后会下落。转到断面侧面可拖出或分切露出的器官。点一下开始，进度走完后切断。再点一次、点进度条的 × 或按 Esc 取消。<br>
 <b>喷火器</b>　按住升温，移动扫过，松开结束。冷却剂可清除一处灼痕。浅划和短时加热先影响衣物，持续作用才会影响下层。换装会保留原衣物上的痕迹。</p>
 <p><b>06　仪表与恢复</b><br>
 手术刀按实际划动距离、喷火器按持续接触时间计电。松手确认本次电量，主动取消会撤回本次操作。点「出售电量」换取金币。痛觉越高，发电越多。交替使用工具的连击加成最高为 40%。<br>
 <b>强化与调级</b>　在商店购买等级。痛觉与理智上限最高为 200，生命力最高为 300。用滑块或加减号免费调整已购等级。调低时暂存溢出值。致命伤耐受逐级免除腰腹横断、胸部横断、斩首、心脏缺失和大脑缺失造成的直接昏迷，改动等级立即重判。常规消耗仍会生效。<br>
 <b>断离保留</b>　在商店购买并开启，使用再生针或病床复原时，已分离的部位将作为可移动、可旋转的物件留在场内。复原以头部为核心。原件保留伤口、颜料与刺青，关节仍能活动。新长出的部位恢复底色。关闭只影响以后复原，已有物件可在设置里清理。<br>
 理智或生命力归零后会持续昏迷。仍可继续使用工具。再生针只修复局部，点对白下的恢复按钮才会苏醒并恢复全部部位与状态。</p>
 <p><b>07　服装、角色与场景</b><br>
 <b>搭配簿</b>　左栏「服装」和「角色」各有一本。点星标收藏，再点取消。使用一本的搭配时，另一本的设置会保留。<br>
 <b>角色</b>　按 V 可直接打开。可调整美甲、发型、瞳孔、眉耳、肤色和口红。肤色可选预设、调色器或输入六位十六进制色值。在「口红」中试涂八种轮廓，自选颜色、浓度与光泽度，点星标保存到角色搭配簿。卸除口红后唇色跟随肤色。<br>
 <b>饰品</b>　按 C 打开「服装」，进入「饰品」。腿环、脚环、手环、项链和戒指可叠戴。选单侧或双侧，戒指再选手指。可在试戴预览中拖动，也可调「位置」「转角」和软带的「松紧」。<br>
 <b>移动与摘取</b>　在场景中切到「拖动」，顺着佩戴部位拖动可移位，横拖可转动。拉到尽头后继续拉，看到「松手摘下」再松手。回拖可取消。也可按住饰品，用另一根手指点下方「摘下」或按 G。摘下后仍可捡起，点「投入服饰」可批量回收。<br>
 <b>罩杯</b>　在衣橱的「套装」或「搭配簿」下方选择 A 至 E，C 是原版尺寸。尺码单独保存，切换搭配不会改变它。<br>
 <b>美甲</b>　选择手指或脚趾，可改两侧或单侧的款式、颜色、甲型和长度。「特写」能查看单片，鞋袜会在趾甲特写时暂时隐藏。放大后用尖嘴钳夹住甲片，拉动后松开可拔除，使用再生针可恢复。<br>
 <b>头饰</b>　选中未购买的款式可试戴，点购买才会扣款。云朵帽一次解锁奶油白、驼棕、咖啡和曜黑四种配色。帽子、眼镜各选一件，饰品可叠戴。黑布和白棉蒙眼布在眼镜栏里，共用解锁。可直接拖动预览中的发卡或用滑杆调整。在场内选择「拖动」，小幅挪动调整佩戴位置，向外拉远即可摘下。<br>
 <b>场景</b>　在商店的「场景」页购买或切换。白盒免费，可点「布光」调整光线。点「回正」回到病床近景，点「定位」恢复场景全景。拖动各场景的小物件，位置会单独保存。</p>
 <p><b>08　查看模型</b><br>
 点「3D」旋转、缩放模型。在「面部」预览眨眼或咬牙，在「上身」原位换装，选择右脚或左脚，点「内侧」看足弓和拇趾，点「足底」看趾垫。<br>
 <b>分层衣橱</b>　按 C 或点「服装」，左右滑动选择外衣和内搭的上身、下身。选定单品后在「款式」里改剪裁和细节。点「单看内衣」隐藏外衣，点「查看叠穿」恢复。带锁单品可先试穿，点「购买并穿上」才扣金币，一次解锁该单品的四种款式。<br>
 <b>外套</b>　在衣橱叠穿一件外套。切到「拖动」，沿手臂把袖口推到手肘或上臂，反向拉到指尖。拉动衣料不会脱下外套。开启「隔衣拖动」可直接拖动角色。<br>
 <b>衣襟与收纳</b>　熊耳绒外套和拼色冲锋衣可用镊子夹住拉链头，朝下摆拉开，朝领口合拢。松手可停在中途。开衫的纽扣在衣橱调整。选「脱到场内」可将外套留在场景里，再选同款穿回。选「收回衣橱」直接收纳。<br>
 <b>鞋袜</b>　先选双脚或单脚，再选择种类和款式。黑丝、白丝和肉丝有四种蕾丝或素面，渔网独立调节。泡泡袜可调长度、层数和堆叠位置。连裤袜会同时穿到两腿。<br>
 <b>近景操作</b>　用「拖动」抓住鞋跟向外拉，继续沿脚掌拖过鞋尖。用镊子短拉袜面可起褶，顺腿拉动袜口可调高度，穿鞋时最低到鞋口。松手停住，反向拉回。脱鞋后把袜口拉过脚尖即可脱袜。袜段可分开夹取，两头开口的从任一端都能拉下。地上的袜子也能用镊子夹起、折叠或展开。尖嘴钳可撕开袜面，衣橱里的「换新袜」可修复所选侧。<br>
  点「脱下」移除单件，「还原」恢复刚打开衣橱时的搭配。服装搭配簿会一起保存套装、外套、左右鞋袜、头饰和饰品。整套快换会直接返回。<br>
 按 N 或点器官面板中的「头部结构」，可以切换颅腔、脑部、眼眶、眼球、口腔和咽喉。后两项可切换「侧剖」查看内部。关闭不同层或拉开层间距来查看内部。模型查看器的「面部」里也可以选择「眼球」和「剖面」。<br>
 点左栏「器官」或按 B 打开器官面板，可选择头颈、眼球、胸腹等结构、隐藏胸廓和观察状态。选择「胸壁」可分层查看，层间距调到零可观察原位结构。「全部显示」可恢复所有层并关闭局部剖视。点快捷栏左上方的头像可查看面部特写。设置中可以关闭像素后期和血腥细节。Esc 可以取消操作或关闭弹窗。</p>
 <p><b>09　连接与涂绘</b><br>
 <b>假阳具</b>　按 ] 或在「全部」里选取。点「调节」选择部位，点「硅胶款」切换外观。上下拖动或使用滑杆。默认随摩擦逐渐勃起，拖动勃起滑杆可切到手动。切换工具后仍保留，点「取下」结束。<br>
 <b>反应与剖面</b>　「角色高潮」和「模拟射精」各自按实际滑动距离累积，也可点按触发。离体部位保留接触，角色不联动。上下拖动剖面小窗可调节深度，点「放大剖面」可旋转查看。「独立试调」只改变剖面。<br>
 <b>橡皮筋</b>　依次点选两个位置，两端会互相拉近。点选颈部后，再点一次颈部就能单独套上。用「拉力」调节松紧，点「撤销」解开最近的一条。若固定位置随指节分离，连接会随对应部位一起移动。<br>
 <b>双面胶</b>　先点一个表面，再换到「拖动」，让另一表面接触贴片。若已经贴在一起，先分开再接触。调高粘力可加强局部牵拉。<br>
 <b>笔刷和刺青笔</b>　点色块或吸取画面颜色，调节笔宽和不透明度，按住拖动。刺青笔支持笔压、速度变化，落在皮肤上会增加痛觉。<br>
 <b>溶液瓶</b>　选择「倾倒」或「滋水枪」，按住出液，拖动改变落点。可调节流量、浓稠度、颜色和不透明度。对准开口可形成积液。普通溶液不会染色。「冲洗」能冲走残液和笔刷颜色，保留刺青。商店「工具与病历」可解锁腐蚀液，接触期间会逐渐侵蚀皮肤、衣物和头发。「收液」停止继续腐蚀，已产生的损伤需复原。<br>
 <b>橡胶棒</b>　点选放置，调节长度、直径、方向和仰角。在开口处可调深度，转过边缘会退出。点「释放」让它自由落下，点「新建」可再放一根。点选已有的棒可重新调整或移除。</p>`)
}
el('full').onclick=async()=>{
 try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
 catch{say('浏览器限制了全屏。可在浏览器菜单里开启全屏。')}
}
dialog.onclick=e=>{if(e.target===dialog)dialog.close()}
document.addEventListener('keydown',e=>{
 if(!ready||e.ctrlKey||e.metaKey||e.altKey||dialog.open||e.repeat)return
 if(e.code==='Escape'){actions.cancel();avatar?.workshop?.releaseLid();avatar?.workshop?.cancel();avatar?.field?.cancel();return}
 if(e.target.closest?.('input,textarea,select,[contenteditable]'))return
 if(e.code==='KeyG'&&avatar?.controls.carrying?.jewel){
  e.preventDefault();removeHeldJewel();return
 }
 if(e.code==='KeyF'&&avatar?.controls.canPin?.()){
  e.preventDefault();fixHeld();return
 }
 if(e.code==='Space'&&avatar?.controls.canFlip?.()){
  e.preventDefault();turnHeld(e.shiftKey?1:0);return
 }
 // Keep the equipped tool and the opened panels until the HUD returns.
 if(overlay.clearView.active&&e.code!=='Space')return
 if(e.code==='KeyH'){toolbox.toggle();return}
 if(e.code==='KeyC'){openWardrobe();return}
 if(e.code==='KeyV'){openCharacter();return}
 if(e.code==='KeyN'&&avatar){openNeuro();return}
 if(e.code==='KeyB'&&avatar){openOrgans();return}
 if(e.code==='BracketRight'){select(25);return}
 let n=e.code==='KeyT'?12:'YUIOPLFGJKXZ'.includes(e.key.toUpperCase())?13+'YUIOPLFGJKXZ'.indexOf(e.key.toUpperCase()):'1234567890-='.indexOf(e.key)
 if(n>=0)select(n)
 // Preserve native Space activation on the depth and cancel buttons.
 if(e.key===' '&&!e.target.closest?.('button:not(#target),input,textarea,select,[contenteditable]')){
  e.preventDefault()
  if(!dragMode&&!avatar?.controls.mode){if(benchTool(s.selected))avatar?.workshop.center();else actions.keyboard()}
 }
})
const overlay=makeInterface()
function init(){
 overlay.restore()
 wardrobeTitle()
 toolbox.sort();toolbox.fold(s.folded);hud();select(s.selected,true);drawWounds();save()
 say(trial?'全部工具可用，本次操作不存档。点左侧「器官」查看状态。':isDown()?'等待手动恢复。':s.taps?'又见面了。上次的实验数据还在。':'我是弥生。拖动空白处转动视角，推车和输液架也能移动。')
}
viewerAction(el('wardrobe'),()=>openWardrobe())
viewerAction(el('character'),()=>openCharacter())
el('portrait').onclick=()=>{
 openPanel('弥生 · 面部特写','<canvas id="faceZoom" width="1000" height="1000"></canvas>')
 const view=el('faceZoom')
 // Reuse the unfiltered 3D portrait until the first full-size frame is ready.
 view.getContext('2d').drawImage(closeup.canvas,0,0,view.width,view.height)
 view.onpointermove=view.onpointerdown=e=>{
  const box=view.getBoundingClientRect()
  gaze.tx=clamp(((e.clientX-box.left)/box.width-.46)*3,-1,1)
  gaze.ty=clamp(((e.clientY-box.top)/box.height-.57)*3,-1,1)
 }
 view.onpointerleave=()=>{gaze.tx=gaze.ty=0}
 dialog.addEventListener('close',view.onpointerleave,{once:true})
}
// Optional close-ups for the comparison page. Only a disposable trial
// may choose a tool, camera or garment from its URL. Never synthesize a
// gesture or replay a stored injury in order to set up a demonstration.
// A removable sample in the temporary session lets the four filters
// be tried independently, even if the regular save has blank layers.
function trialInk(){
 const ink=avatar.patient.ink
 const ray=new THREE.Raycaster(new THREE.Vector3(),new THREE.Vector3(0,0,-1))
 function sample(x,y){
  ray.ray.origin.set(x,-y,200)
  const hit=ray.intersectObject(avatar.patient.mesh,false)[0]
  return hit&&{...avatar.patient.mesh.userData.pick(hit),world:hit.point}
 }
 function trace(i,color,path){
  ink.begin(i,{color,opacity:95})
  for(const [x,y,r] of path){
   const pt=sample(x,y)
   if(pt)ink.strokeAt(pt,r)
  }
  ink.end(true)
 }
 trace(16,'#20505b',[[291,437,.76],[294,449,.88],[290,458,.47]])
 trace(15,'#28917d',[[294,450,.42],[300,446,2.1],[302,442,.47]])
 trace(15,'#29a395',[[293,454,.46],[288,451,1.65],[285,447,.52]])
 for(let i=0;i<7;i++){
  const a=2*Math.PI*i/7
  trace(15,i%2?'#4489ba':'#428dc7',[[291,434,1.7],[291+7*Math.cos(a),434+7*Math.sin(a),3]])
 }
 trace(15,'#eeab43',[[291,434,3.45]])
 trace(15,'#fff4d1',[[290,433,.91]])
 for(const [x,y] of [[285,420],[301,425],[282,444]]){
  trace(16,'#33304a',[[x-1.6,y,.33],[x+1.6,y,.33]])
  trace(16,'#33304a',[[x,y-1.9,.33],[x,y+1.9,.33]])
 }
 ink.flush()
 say('花瓣是颜料，茎和星号是刺青。选一层擦掉，再点「撤销」还原。')
}
function frameTrial(){
 if(!trial)return
 const query=new URLSearchParams(location.search)
 const focus=query.get('focus')
 if(query.get('trial')==='30'){
  s.coins=12000;hud()
  if(focus==='apparatus')return ()=>shop('apparatus')
  if(apparatusKeys.includes(focus))return ()=>{
   purchaseApparatus(focus);hud()
   if(apparatusPanel.place(focus)&&focus==='spit'&&query.get('mount')==='axle')avatar.ward.machine.command('axle')
  }
  if(focus==='scenes')return ()=>shop('scenes')
  if(focus==='coats'){
   const piece=query.get('piece')
   s.coat=readCoat({style:coatStyles.includes(piece)?piece:'knit',tone:Number(query.get('tone')),
    open:query.get('open')==='1',hood:query.get('hood')!=='0',sleeve:Number(query.get('sleeve')),zip:Number(query.get('zip'))})
   s.grabThroughCoat=false
   return ()=>{
    if(s.coat.style!=='knit')select(12,true)
    toggleDrag(true)
    openWardrobe({coats:true})
    say('点「完成」后沿手臂推拉袖口。'+(s.coat.style==='knit'?'拉动衣料不会脱下外套。':'退出拖动，换镊子夹住拉链头上下拉动。'))
   }
  }
  if(focus==='postures'){
   const kind=query.get('pose')
   s.outfit='gym';drawWounds()
   return ()=>{
    toggleDrag(true)
    const buttons=Array.from(el('poseList').querySelectorAll('[data-stance]'))
    const option=buttons.find(b=>b.dataset.stance===kind)||buttons.find(b=>b.dataset.stance==='seiza')
    option.click()
   }
  }
  if(locationKeys.includes(focus)){
   if(!s.locations.owned.includes(focus))s.locations.owned.push(focus)
   return ()=>enterLocation(focus)
  }
 }
 if(focus==='jewelry')return ()=>openWardrobe({jewelry:true})
 if(['character','nails','headwear','hair','eyes','brows','skin','lipstick'].includes(focus)){
  s.coins=6000;hud()
  return ()=>{
   const id=query.get('piece')
   // The comparison guide can lend headphones for a cap preview. Only
   // the disposable trial state is used, including on cancel and reset.
   if(focus==='headwear'&&id==='cloud'&&query.get('wear')==='headphones'){
    s.headwear={owned:['headphones'],worn:['headphones']}
    readHeadwear();avatar.headwear.sync()
   }
   if(focus==='headwear')openWardrobe({head:true})
   else openCharacter(focus)
   if(focus==='brows'&&query.get('part')==='ear')el('browsEditor').querySelector('[data-section="2"]').click()
   if(focus==='headwear'&&headItems.includes(id)){
    const menu=el('headEditor')
    menu.querySelector('[data-hats="'+headCatalog[id][2]+'"]').click()
    menu.querySelector('.headCards [value="'+id+'"]').click()
    if(id==='cloud'){
     const tint=bakerIndex(Number(query.get('tone')))
     menu.querySelector('[data-cap-style="'+tint+'"]').click()
    }
   }
  }
 }
 if(focus==='instruments'){
  const i=Number(query.get('tool'))
  select(Number.isInteger(i)&&tools[i]?i:19,true)
  return openInstrument
 }
 if(focus==='clinic'||focus==='room'&&['29','30'].includes(query.get('trial'))){s.coins=5000;hud();return ()=>shop('room')}
 if(focus==='station'||focus==='recycler'){
  Object.assign(s.clinic,{rapid:true,shock:true,recycler:true});avatar.ward.station.sync()
  return ()=>{toggleDrag(true);avatar.ward.station.locate(focus,avatar.controls)}
 }
 if(focus==='training'){s.coins=25000;hud();return ()=>shop('training')}
 const study=['skull','brain','orbit','optic','jaw','airway'].indexOf(focus)
 if(study!==-1)return ()=>openNeuro(study)
 if(focus==='wall')return ()=>openOrgans(null,'wall')
 if(focus==='canal')return ()=>openOrgans(null,'canal')
 if(focus==='organs')return openOrgans
 if(focus==='soft')return ()=>openOrgans(null,query.get('part')||'bowel')
 if(['globe','blink','bite','sole','arch','hand','foot'].includes(focus))
  return ()=>openModel(focus,{side:query.get('side'),pose:query.get('pose'),bones:query.get('joints')==='1',palm:query.get('palm')==='1',orbit:+query.get('orbit')})
 const wardrobe=query.get('dress')
 let garment=Object.hasOwn(outfitFits,wardrobe)?wardrobe:null
 const top=query.get('top'),bottom=query.get('bottom')
 if(Object.hasOwn(patternID,top)||Object.hasOwn(patternID,bottom)){
  const base=dressFit(garment||'sailor')
  garment=dressKey(Object.hasOwn(patternID,top)?top:base.top,Object.hasOwn(patternID,bottom)?bottom:base.bottom)
 }
 s.palette=garment==='none'?0:paletteId(Number(query.get('palette')))
 s.tights=paletteId(Number(query.get('tights')))
 if(/^[0-3]{4}$/.test(query.get('cut'))){selectDesigns(dressFit(garment||(focus==='wardrobe'?'classic-sailor':focus==='fit'?'classic':'sailor')),query.get('cut'),s.designs);s.palette=0}
 if(['footwear','shoes','socks'].includes(focus)){
  s.outfit=garment||'sailor';drawWounds()
  const shoe=shoeChoice(shoeNames,query.get('shoe')??(focus==='socks'?'none':'loafers'))
  const sock=shoeChoice(sockNames,query.get('sock')??'long')
  for(const piece of s.footwear){
   Object.assign(piece,{shoe,sock})
   for(const [field,param] of [['shoeTone','shoeTone'],['sockTone','sockTone'],['top','sockTop'],['thickness','denier'],['tightness','pressure'],['folds','folds'],['stack','stack'],['lace','lace']]){
    if(query.has(param))piece[field]=Number(query.get(param))
   }
   setFootStyle(piece,piece)
  }
  if(query.get('pair')==='contrast')s.footwear[1]={shoe:'sandals',shoeTone:2,sock:'white',top:394,thickness:76,wear:{}}
  if(query.get('pair')==='mix')s.footwear[1]={shoe:'sandals',shoeTone:1,sock:'short',sockTone:3,wear:{}}
  wardrobeTitle()
  if(focus==='footwear')return ()=>openWardrobe({feet:true,edit:query.get('edit')})
  viewFootwear(-1,focus==='socks'?(query.get('tool')==='1'?1:12):null)
  return
 }
 if(focus==='wardrobe'){
  s.outfit=garment||'classic-sailor';drawWounds()
  const edit=query.get('edit')
  return Object.hasOwn(layerSlots,edit)?()=>openWardrobe({edit}):openWardrobe
 }
 if(focus==='fit'){
  s.outfit=garment||'classic';drawWounds()
  const view=query.get('view')
  const angle=view==='side'?-1.39:view==='three'?-.66:view==='front'?0:null
  return ()=>openModel('fit',angle==null?null:{yaw:angle,pitch:0,roll:0,zoom:1.26})
 }
 if(focus==='room'||focus==='panorama')return ()=>avatar.controls.panorama()
 if(focus==='ward'){
  s.outfit=garment||'sailor';drawWounds()
  say('远景试用 · 在设置中切换远景网格优化。缩放至近处后自动恢复完整细节。')
  return
 }
 const liftTrial=focus==='pelvis'&&query.get('trial')==='25'
 const shots={
  // centre in bed coordinates, distance, tilt, turn, garment, tool.
  knit:[-176,751,-198,353,.23,-.31,'sailor',12],
  supply:[101,333,0,295,.34,0,'sailor',0],
  erase:[291,441,8,148,.1,0,'sailor',24],
  locks:[315,65,20,310,.31,-.52,'sailor',12],
  shoulder:[315,146,9,506,.1,-.16,garment||'gym',7],
  blade:[248,241,6,259,.09,-.13,garment||'gym',19],
  lash:[293,438,8,331,.07,.08,'sailor',20],
  rope:[247,242,6,313,0,0,garment||'gym',21],
  stitch:[248,225,6,205,0,0,garment||'gym',22],
  clip:[254,228,6,231,.15,-.21,garment||'gym',23],
  pillow:[314,63,18,375,.44,-.76,'sailor',12],
  band:[246,300,-14,138,0,0,'sailor',13],
  tape:[292,440,0,214,0,0,'sailor',14],
  color:[292,442,8,260,.058,.017,'sailor',15],
  probe:[314,438,-6,380,.42,-.13,'sailor',18],
  silicone:[246,283,-9,216,.24,-.14,'sailor',25],
  retain:[314,307,0,1152,.13,-.05,'sailor',7],
  torso:[314,202,6,441,.085,-.41,garment||'underwear',12],
  pelvis:liftTrial?[314,242,13,342,.84,1.571,garment||'gym',12]:[314,248,3,395,-.14,.285,garment||'underwear',12],
  wake:[314,91,29,287,.104,-.059,garment||'sailor',11],
  thighs:[314,337,-3,419,.136,-.186,garment||'gym',12],
  tweezers:[314,76,43,169,.055,0,'sailor',12],
  digits:[246,296,-14,107,1.32,-1.41,'sailor',12],
  toes:[283,567,17,92,.098,.028,'gym',12],
  navel:[314,204,20,111,.21,.43,'underwear',12],
  cranium:[314,35,12,310,-.91,.08,'sailor',7],
  brainplay:[314,35,12,310,-.91,.08,'sailor',7],
  fire:[307,184,22,242,.17,.045,'sailor',5],
  neck:[314,104,13,201,.41,1.571,garment||'gym',12],
  drag:[314,143,23,469,.135,-.035,'sailor',12],
  turnover:[314,282,3,1052,.045,0,garment||'gym',12],
  eyes:[314,73,43,196,.045,0,'sailor',1],
  trunk:[314,195,10,420,.33,-.11,garment||'gym',7],
  chest:[314,151,30,217,.082,-.04,garment||'gym',0],
  abdomen:[314,201,22,231,.058,0,'underwear',0],
  outfit:[314,210,12,555,.31,.175,garment||'classic',0],
  hair:[321,52,51,236,.135,-.08,'sailor',1],
  cloth:[313,190,21,248,.17,.07,garment||'classic',5],
  drape:[314,236,21,626,.127,-.088,garment||'sailor',12],
  leg:[289,437,5,206,.22,-.12,'gym',0],
  saw:[314,442,0,335,.37,-.22,'gym',7],
  stack:[314,182,26,343,.39,.06,'gym',0],
  bed:[270,435,-21,781,.85,-.48,'gym',0]
 }
 if(!Object.hasOwn(shots,focus))return
 const [x,y,z,distance,tilt,turn,dress,choice]=shots[focus]
 const key=query.get('tool'),i=key!==null&&/^(?:0|[1-9]\d*)$/.test(key)&&Number(key)<tools.length?Number(key):choice
 s.outfit=dress
 if(focus==='leg'&&i===0)s.blade=2
 if((focus==='chest'||focus==='abdomen')&&i===0)s.blade=3
 select(i,true);drawWounds()
 const {state,place}=avatar.controls
 state.center.set(x,-y,z)
 Object.assign(state,{distance,tilt,turn,roll:focus==='digits'?1.48:focus==='neck'||liftTrial?-1.571:0})
 place()
 if(focus==='knit'){
  toggleDrag(true)
  // The loose garment uses the same contacts as one taken off by hand.
  const props=avatar.ward.props,loose=avatar.patient.footwear.loose
  const style=footStyle({sock:'long',top:343,sockTone:2})
  const p=loose.drop({kind:'sock',id:5,key:'long',style})
  p.pos.set(-176,751,95);p.q.identity();props.sync(p);p.savePose()
  say('按住袜口，双指张开或滚轮上滚。提起后横拖，再松手看袜身落下。')
  return
 }
 if(focus==='erase')return trialInk
 if(focus==='locks'){
  toggleDrag(true)
  say('轻拖头部再松手，转到侧面观察发梢的下垂与回摆。')
 }else if(focus==='shoulder'){
  say('选择肩根可从肩部切割。再次点按可取消。')
 }else if(focus==='supply'){
  toggleDrag(true)
  say('抓住瓶身，张开双指或滚轮上滚抬高。转动瓶子看液面。')
 }else if(focus==='pillow'){
  toggleDrag(true)
  say('拖动头部，观察枕面回弹和接触阴影。')
 }else if(['band','tape','color','probe','silicone'].includes(focus)){
  say(tools[i][2])
 }else if(focus==='retain'){
  s.training.retain.bought=s.training.retain.active=1
  s.coins=25000;hud()
  say('已开启断离保留。再生针和病床复原后，旧部位仍可单独拖动。')
 }else if(focus==='brainplay'){
  s.training.fatal.bought=s.training.fatal.active=5
  say('已启用耐受 5 级。先用电锯分离颅盖，再用「拖动」分别移出左脑或右脑。')
 }else if(focus==='cranium'){
  say('用电锯点头顶可分离颅盖。视角朝上时点选更容易。')
 }else if(focus==='wake'){
  s.coma=true;s.mind=0;hud()
  say('点病床立即恢复。可观察眼睑、呼吸和视线的变化。')
 }else if(focus==='torso'||focus==='pelvis'){
  toggleDrag(true)
  say(liftTrial?'抓住腰胯，双指张开或滚轮上滚抬高，松手后观察回落。':focus==='torso'?'拖动手腕抬臂。拖空白处转动视角。':'拖动膝盖屈腿。拖空白处可查看侧面。')
 }else if(focus==='thighs'){
  toggleDrag(true)
  say('拖动小腿屈膝，拖动空白处可转到侧面。')
 }else if(focus==='neck'){
  toggleDrag(true)
  say('拖动头部，观察下颌到锁骨的衔接。拖空白处可转到侧面。')
 }else if(focus==='turnover'){
  toggleDrag(true)
  say('按住腰部，再用另一指点「左右翻」。电脑按空格，按住 Shift 加空格可上下翻。')
 }else if(focus==='drag'){
  trialFoldArms(true)
  toggleDrag(true)
  say('抓住手后再放下第二指。旋转两指连线调朝向，开合调高度。')
 }else if(focus==='navel'){
  avatar.controls.toggle(true)
  say('拖动旋转，观察脐窝和周围皮肤。双指或滚轮缩放。')
 }else if(focus==='tweezers'){
  say('按住眼睑或唇缘轻拉。另一指拖动转镜，松开会回弹。')
 }else if(focus==='digits'||focus==='toes'){
  say(focus==='digits'?'按住指尖，另一指转镜。点「调节」可控制弯曲和高度。':'按住一根脚趾，另一指转镜。点「3D」可查看足弓。')
 }else if(focus==='fire'){
  say('按住喷火器并扫过衣料，松开结束。试用不会改动存档。')
 }else if(focus==='stack'){
  trialFoldArms()
  toggleDrag(true)
  say('拖开下方的手腕，观察上方手掌怎样重新落下。拖动空白处可以转到侧面。')
 }else if(focus==='bed'){
  toggleDrag(true)
  say('抓住小腿，向床外拖动再松手。点「回正」看全身。')
 }else if(focus==='eyes'&&i===1){
  say('眼部试用 · 对准眼睛，按住尖嘴钳夹紧，向外拉满后松手。')
 }else if((focus==='chest'||focus==='abdomen')&&i===0){
  say(focus==='chest'?'胸壁试用 · 点选起点，调整深度，按住刀尖划线。切到「拖动」横拉切口查看内部层次。':
   '腹腔试用 · 先选起点和深度，再从刀尖划线。点「拖动」横拉切口。')
 }else if(focus==='trunk'&&i===7){
  say('分段后用「拖动」抓住躯干。双指扭转或按 Q、E 旋转，双指张开抬高。')
 }else if(focus==='saw'&&i===7){
  say('点选左右小腿查看进刀方向。再次点按即可停止。')
 }else if(focus==='drape'){
  toggleDrag(true)
  say('拖动前臂或膝盖，查看袖口和下摆的变化。双指开合可调高度。')
 }else if(focus==='cloth'&&(i===7||i===12)){
  say(i===12?'夹住领巾或衣料轻拉。保持夹点，用另一指拖动转镜。':'点击衣物，在不同角度观察锯尖沿表面推进。再次按下停止。')
 }else if(focus==='outfit'){
  avatar.controls.toggle(true)
  say('服装试用 · 拖动旋转，滚轮或双指缩放。点「服装」换装，点「视角」返回操作。')
 }else{
  const desc=focus==='hair'?'头发':focus==='cloth'?'衣料':'小腿'
  const action=i===1?'按住夹紧后往外拖，提前松开可回弹。':tools[i][2]
  say(desc+'试用 · '+action+'点「回正」看全身。')
 }
}


function burst(x,y,i,amount){
 const span=document.createElement('span');span.textContent=amount
 const {x0,x1,y0,y1,span:size}=roomFrame,pad=627*38/size
 span.style.left=clamp(x,x0+pad,x1-pad)/6.27+'%';span.style.top=clamp(y,y0+pad,y1-pad)/6.27+'%'
 if(i>=8)span.style.color='#79ffba'
 el('float').append(span);setTimeout(()=>span.remove(),1000)
}
const scope=el('scope').getContext('2d')

async function startWard(){
 if(wardLoader.failed)return
 // Give the browser a chance to paint each stage before the CPU-heavy work.
 const paint=()=>new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)))
 let reason='模型数据读取失败。请检查文件是否完整，或重新加载。'
 try{
  const stream=typeof wardStream==='undefined'?null:wardStream
  wardLoader.progress('room')
  await paint()
  if(wardLoader.failed)return
  reason='无法启动 3D 渲染。请启用硬件加速，使用支持 WebGL 的浏览器后重试。'
  const stage=makeWardScene(),{renderer}=stage
  const gl=renderer.getContext()
  renderer.domElement.addEventListener('webglcontextlost',e=>{
   e.preventDefault()
   ready=false;avatar?.controls.cancel()
   wardLoader.error('显卡连接中断。请关闭占用较多显存的应用后重新加载。')
  })
  wardLoader.progress('assets')
  if(stream){
   reason='模型或贴图载入失败。请检查网络连接后重新加载。'
   await stream.first
   if(wardLoader.failed)return
  }
  reason='模型数据读取失败。请检查文件是否完整，或重新加载。'
  wardLoader.progress('save')
  await paint()
  if(wardLoader.failed)return
  init();loadFigure()
  const manager=THREE.DefaultLoadingManager
  const materialReady=stream?stream.first:new Promise((resolve,reject)=>{
   manager.onLoad=resolve
   manager.onError=()=>reject(Error('Texture download or decode failed'))
  })
  reason='无法启动 3D 渲染。请启用硬件加速，使用支持 WebGL 的浏览器后重试。'
  // Failures can occur on a texture event between two construction
  // steps. Keep them handled until the material barrier below.
  materialReady.catch(()=>{})
  const work=assembleAvatar(stage)
  let lastPaint=-Infinity,part=work.next()
  while(!part.done){
   wardLoader.progress(part.value)
   if(performance.now()-lastPaint>10){
    await paint()
    if(wardLoader.failed)return
    lastPaint=performance.now()
   }
   part=work.next()
  }
  wardLoader.progress('input')
  setupModel(part.value);installTurns();installApparatus()
  wardLoader.progress('maps')
  reason='贴图载入失败。请检查资源文件，或刷新页面重试。'
  await materialReady
  manager.onLoad=manager.onError=undefined
  reason='3D 画面初始化失败。请更新浏览器或显卡驱动后重试。'
  wardLoader.progress('light')
  await paint()
  if(wardLoader.failed)return
  const failShader=renderer.debug.onShaderError
  renderer.debug.onShaderError=(ctx,program,vs,fs)=>{
   throw Error(ctx.getProgramInfoLog(program)||ctx.getShaderInfoLog(fs)||ctx.getShaderInfoLog(vs)||'WebGL shader error')
  }
  const afterLoad=frameTrial()
  if(trial)wardrobeTitle()
  wardLoader.progress('frame')
  await paint()
  if(wardLoader.failed)return
  const t=performance.now()
  renderFigure(t,true);waveform(t)
  renderer.debug.onShaderError=failShader
  if(gl.isContextLost()||wardLoader.failed)throw Error('WebGL context lost')
  wardLoader.progress('ready')
  await paint()
  if(wardLoader.failed)return
  wardLoader.finish();ready=true;save()
  actionCues.prepare()
  afterLoad?.()
  simulation.last=0
  // Reserve the first submitted frame for the live 3D ward. An empty
  // ward already has every index needed to pick tools immediately.
  window.requestIdleCallback?.(()=>avatar?.patient.tissue.warm())
  requestAnimationFrame(animate)
  if(stream){
   const refine=()=>stream.refineMaps()
   if(window.requestIdleCallback)window.requestIdleCallback(refine,{timeout:750})
   else setTimeout(refine,120)
  }
 }catch(error){
  ready=false
  console.error('3D 初始化失败',error)
  wardLoader.error(reason)
 }
}
startWard()
