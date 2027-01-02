// Extra tools use the original camera hit test, including occlusion,
// live section charts and the scene's +Y-down coordinate transform.
const benchTool=i=>i>=13&&i<=18||i===24||i===25
const workDefaults={
 25:{auto:true,degree:0,depth:20,stroke:50,natural:false},
 24:{layer:'all',size:15},
 13:{strength:56,color:'#e89155'},14:{strength:78},
 15:{color:'#348ad1',size:12,opacity:80},16:{color:'#282447',size:1.8,opacity:95},
 17:{color:'#38b3ce',size:11,opacity:58,viscosity:37,wash:false,jet:false,acid:false},
 18:{length:56,diameter:7,pitch:22,yaw:40,depth:54,color:'#508c86'}
}
function makeWorkshop(T,scene,model,patient,loose,ward,controls,renderer){
 const panel=el('workbench'),guide=el('brushGuide'),ink=patient.ink
 const points=makeTouchPoints(T,model,patient,loose,ward)
 const bonds=typeof makeBonds==='function'?makeBonds(T,model,patient,loose,ward.props,points):null
 const blood=typeof makeBloodFX==='function'?makeBloodFX(T,model,patient,points):null
 const bath=typeof makeSolutions==='function'?makeSolutions(T,model,patient,loose,controls,points,blood):null
 const probes=typeof makeProbes==='function'?makeProbes(T,model,patient,ward.props,controls,points):null
 const silicone=makeSilicone(T,model,patient,points,loose)
 const monitor=makeCanalMonitor(T,renderer,patient,silicone,adjustDepth)
 const eraser=makeEraser(T,ink,bonds,controls)
 const V=T.Vector3
 let i=-1,a=null,active=null,effect=null,picking=false,closed=true,flowOnly=null
 function choice(key){
  if(!s.workshop||typeof s.workshop!=='object'||Array.isArray(s.workshop))s.workshop={}
  const rows=s.workshop
  if(!rows[key]||typeof rows[key]!=='object'||Array.isArray(rows[key]))rows[key]={}
  const row=rows[key]
  for(const [k,x] of Object.entries(workDefaults[key]||{})){
   if(typeof row[k]!==typeof x||typeof x==='number'&&!Number.isFinite(row[k])||k==='color'&&!/^#[a-f0-9]{6}$/i.test(row[k]))row[k]=x
   if(key===25&&typeof x==='number')row[k]=clamp(row[k])
  }
  return row
 }
 function hint(t){
  const msg=el('workHint')
  if(msg)msg.textContent=t
  say(t)
 }
 const lidTools=el('lidTape')
 function releaseLid(){
  patient.face.lidPreview=null
  lidTools.hidden=true
 }
 function offerLid(record){
  if(!bonds||!record||neckJoint.body.gone)return
  patient.face.lidPreview=record
  lidTools.hidden=false
  say('点「贴透明胶」固定'+(record.side?'左':'右')+(record.upper?'上':'下')+'眼睑，或松开。')
 }
 viewerAction(el('lidStick'),()=>{
  const msg=bonds?.fixLid()
  releaseLid()
  if(msg){hint(msg);save()}
 })
 viewerAction(el('lidFree'),()=>{releaseLid();say('已松开眼睑。')})
 function show(id){
  // A different selection only changes the active pointer handler.
  // Replacing the entire save invalidates the old material anchors.
  if(silicone.current&&silicone.current.cfg!==s.workshop?.[25]){
   silicone.remove();silicone.stop(true)
  }
  monitor(false)
  if(id!==12&&id!==14)releaseLid()
  if(id!==i)bonds?.cancel()
  i=id;picking=false;effect=null;guide.hidden=true
  panel.hidden=!benchTool(i)
  if(panel.hidden){panel.replaceChildren();return}
  a=choice(i)
  if(i===24)eraser.set(a)
  if(i===18&&probes?.selected)probes.choose(probes.selected,a)
  const color=!!workDefaults[i].color,stroke=i>=15&&i<=17,paint=i===15||i===16,fluid=i===17
  let html='<div class="workRow"><button id="workFold" aria-controls="workOptions" title="收展工具调节"></button>'
  if(color)html+='<label class="colorWell" title="自定义颜色"><input id="workColor" type="color" aria-label="自定义颜色" value="'+a.color+'"></label>'
  if(stroke)html+='<button id="workPick" aria-pressed="false" title="从场景取色">吸色</button>'
  if(i===25)html+='<output id="siliconeLevel" aria-live="off" aria-label="当前程度与反应"></output>'
  else if(i!==18)html+='<button id="workUndo" aria-label="撤销上一次'+tools[i][0]+'操作">撤销</button>'
  html+='</div><div id="workOptions">'
  function slider(key,label,lo,hi,step=1,unit=''){
   a[key]=clamp(a[key],lo,hi)
   html+='<label class="workSlide">'+label+'<input type="range" data-setting="'+key+'" aria-label="'+label+
    '" min="'+lo+'" max="'+hi+'" step="'+step+'" value="'+a[key]+'"><output>'+a[key]+unit+'</output></label>'
  }
  if(color){
   html+='<div class="toneRow" role="group" aria-label="快速选色">'
   for(const tone of ['#282643','#b64e58','#ff8b45','#f6ce6f','#4ca991','#378dd8','#896bc6','#fff9eb']){
    html+='<button data-tone="'+tone+'" style="--tone:'+tone+'" aria-label="颜色 '+tone+'"></button>'
   }
   html+='</div>'
  }
  if(i===25){
   html+='<div class="contactSites" role="group" aria-label="接触部位">'
   for(const key of ['vagina','hand2','hand1','mouth','foot6','foot5'])
    html+='<button data-contact="'+key+'">'+siliconeSites[key]+'</button>'
   html+='</div><div class="workModes" role="group" aria-label="勃起模式">'+
    '<button id="contactAuto">摩擦自动</button><button id="contactManual">手动</button>'+
    '<button id="contactLook" title="切换硅胶款或男性款"></button><button id="contactRemove">取下</button></div>'
   slider('degree','勃起',0,100,1,'%')
   slider('depth','深度',0,100,1,'%')
   slider('stroke','行程',0,100,1,'%')
   html+='<div id="contactPeaks" role="group" aria-label="滑动累积或点按直接触发" hidden>'+
    '<button id="contactActor" title="滑动累积或点按触发角色高潮">角色高潮<output></output></button>'+
    '<button id="contactPump" title="滑动累积或点按触发模拟射精">模拟射精<output></output></button></div>'
  }else if(i===24){
   slider('size','直径',2,48)
   html+='<div class="eraseLayers" role="group" aria-label="擦除对象">'
   for(const [id,name] of Object.entries(eraser.layers))
    html+='<button data-layer="'+id+'" aria-pressed="'+(a.layer===id)+'">'+name+'</button>'
   html+='</div><button id="workClear">清除全场 · '+eraser.layers[a.layer]+'</button>'
  }
  if(i<15)slider('strength',i===13?'拉力':'粘力',10,100,1,'%')
  if(stroke){
   slider('size',fluid?'流量':'笔宽',i===16?.7:1,i===16?6:36,i===16?.1:1)
   slider('opacity','不透明',1,100,1,'%')
   if(fluid){
    slider('viscosity','浓稠',0,100,1,'%')
    html+='<div class="workModes" role="group" aria-label="出液方式"><button id="workPour">倾倒</button><button id="workJet">滋水枪</button></div>'+
     '<div class="workModes reagents" role="group" aria-label="溶液类型"><button id="workWater">普通</button><button id="workWash">冲洗</button>'+
     '<button id="workAcid"'+(s.solvent?'':' aria-label="前往商店解锁腐蚀液"')+'>'+(s.solvent?'腐蚀液':'腐蚀液 ↗')+'</button></div>'
   }
  }else if(i===18){
   slider('length','长度',12,138);slider('diameter','直径',.6,19,.2)
   slider('yaw','方向',-180,180,1,'°');slider('pitch','仰角',-90,90,1,'°')
   slider('depth','深度',0,100,1,'%')
   html+='<div class="workModes"><button id="workNew">新建</button><button id="workLock">固定</button><button id="workRemove">移除</button></div>'
  }
  html+='<small id="workHint" role="status"></small></div>'
  panel.innerHTML=html;panel.dataset.active=i
  panel.querySelectorAll('[data-setting]').forEach(input=>{
   const k=input.dataset.setting,unit=input.nextElementSibling.textContent.replace(/[0-9.\-]/g,'')
   input.oninput=()=>{
    if(i===25){
     if(k==='degree'){a.auto=false;a.degree=+input.value;silicone.resize()}
     else silicone.stroke(+input.value)
     syncContact()
     return
    }
    a[k]=+input.value;input.nextElementSibling.value=a[k]+unit
    if(i===18)probes?.adjust(a,k)
    if(i<15)bonds?.adjust(i,a)
   }
   input.onchange=save
  })
  function fold(){
   el('workFold').setAttribute('aria-expanded',!closed)
   el('workFold').textContent=closed?'调节':'收起'
   el('workOptions').hidden=closed
   if(i===25)monitor.dock()
  }
  el('workFold').onclick=()=>{closed=!closed;fold()}
  fold()
  if(i===25){
   for(const b of panel.querySelectorAll('[data-contact]'))b.onclick=()=>contactAt(b.dataset.contact)
   el('contactAuto').onclick=()=>{a.auto=true;syncContact();save()}
   el('contactManual').onclick=()=>{a.auto=false;syncContact();save()}
   el('contactLook').onclick=()=>{a.natural=!a.natural;silicone.resize();syncContact();save()}
   for(const [id,q] of [['contactActor',silicone.cycle.actor],['contactPump',silicone.cycle.pump]])
    el(id).onclick=()=>{if(silicone.trigger(q))syncPeaks()}
   el('contactRemove').onclick=()=>{silicone.remove();monitor(false);syncContact();say('已取下假阳具。');save()}
   syncContact()
   return
  }
  if(color){
   el('workColor').oninput=e=>colorTo(e.target.value)
   panel.querySelectorAll('[data-tone]').forEach(b=>b.onclick=()=>colorTo(b.dataset.tone))
  }
  if(stroke){
   el('workPick').onclick=()=>{picking=!picking;el('workPick').setAttribute('aria-pressed',picking)
    hint(picking?'点选场景中的颜色。':tools[i][2])}
  }
  if(fluid){
   const modes=()=>{
    a.acid=!!(a.acid&&s.solvent&&!a.wash)
    for(const [key,on] of [['Pour',!a.jet],['Jet',a.jet],['Water',!a.wash&&!a.acid],['Wash',a.wash],['Acid',a.acid]])
     el('work'+key).setAttribute('aria-pressed',on)
    el('workUndo').textContent=a.acid?'收液':'撤销'
    el('workUndo').setAttribute('aria-label',a.acid?'收走液体，保留已产生的损伤':'撤销上一次溶液操作')
    el('workHint').textContent=a.acid?'冲洗可中止，复原可修复。':
     a.wash?'洗去残液、颜料，保留刺青。':a.jet?'按住喷射，拖动瞄准。':'按住倾倒，表面不染色。'
   }
   for(const key of ['Pour','Jet','Water','Wash','Acid'])el('work'+key).onclick=()=>{
    // A second finger may choose a mode while the first is pouring.
    // Finalize the old feed before modifying its persistent controls.
    if(active)end(true)
    if(key==='Acid'&&!s.solvent){shop(17);return}
    if(key==='Jet'||key==='Pour')a.jet=key==='Jet'
    else{a.wash=key==='Wash';a.acid=key==='Acid'}
    modes();save()
   }
   modes()
  }else el('workHint').textContent=i===16?'按住书写。笔压和速度改变线宽。':tools[i][2]
  if(i===24){
   const clear=el('workClear')
   const buttons=panel.querySelectorAll('[data-layer]')
   for(const b of buttons)b.onclick=()=>{
    a.layer=b.dataset.layer;eraser.set(a)
    for(const other of buttons)other.setAttribute('aria-pressed',b===other)
    clear.textContent='清除全场 · '+eraser.layers[a.layer]
    hint(a.layer==='items'?'点选或划过固定物，保留刺青和颜料。':a.layer==='tattoo'?'只擦刺青，保留表面的颜料。':
     a.layer==='brush'?'只擦颜料，保留下层的刺青。':tools[24][2])
    save()
   }
   clear.onclick=()=>{
    const msg=eraser.clear()
    if(msg)hint(msg)
    if(eraser.armed){
     clear.textContent='再次点击确认'
     const stamp=eraser.armed
     setTimeout(()=>{
      if(i===24&&clear.isConnected&&eraser.armed===stamp)clear.textContent='清除全场 · '+eraser.layers[a.layer]
     },4600)
    }else clear.textContent='清除全场 · '+eraser.layers[a.layer]
   }
   el('workUndo').onclick=()=>{
    hint(eraser.undo()?'已恢复上一次擦除的内容。':'尚无可撤销的擦除。')
    clear.textContent='清除全场 · '+eraser.layers[a.layer]
   }
  }else if(i===18){
   el('workNew').onclick=()=>{probes?.choose(null);syncRod();hint('点选场景放置新的橡胶棒。')}
   el('workLock').onclick=()=>{probes?.toggle();syncRod();save()}
   el('workRemove').onclick=()=>{probes?.remove();syncRod();save()}
   syncRod()
  }else el('workUndo').onclick=()=>{
   // A free pour has no paint stroke. Clearing it must not undo an
   // earlier wash, or an unrelated channel fill.
   if(i===17&&active)end(true)
   if(i===17&&a.acid){
    bath?.clearSurface();hint('已收走流动的液体。已造成的损伤会保留。');save();return
   }
   const ok=i===17&&flowOnly===s.inks|| (stroke?ink.undo(i):bonds?.undo(i))
   if(i===17){flowOnly=null;bath?.undo()}
   hint(ok?'已撤销上一笔操作。':'尚无可撤销的操作。')
   save()
  }
 }
 function contactAt(key){
  const changed=key!==silicone.current?.key
  const ok=silicone.attach(key,a)
  if(ok&&changed)sfx(25)
  syncContact()
  if(changed)say(ok?siliconeSites[key]+' · 上下拖动，或点「调节」使用滑杆。':silicone.error)
  return ok
 }
 function adjustDepth(value){
  if(!silicone.section)return
  silicone.stroke(value)
  if(i===25)syncContact()
 }
 function syncPeaks(){
  const c=silicone.current,{actor,pump,allowed}=silicone.cycle
  const active=q=>q.age>=0&&!q.cool
  const level=el('siliconeLevel')
  const label=active(actor)?active(pump)?'同步高潮':'角色高潮':
   active(pump)?'模拟射精':(a.auto?'自动 ':'手动 ')+Math.round(a.degree)+'%'
  if(level.value!==label)level.value=label
  const row=el('contactPeaks')
  if(row.hidden)return
  for(const b of row.children){
   const q=b.id==='contactActor'?actor:pump,enabled=allowed(c,q)
   const pct=Math.round(q.value*100)+'%'
   const reason=c?.detached?'离体':!s.motion?'已关闭':'未联动'
   const key=!enabled?reason:q.cool?'恢复中':active(q)?'进行中':pct
   if(b.dataset.phase===key+pct)continue
   b.dataset.phase=key+pct
   b.disabled=!enabled||q.age>=0
   b.title=!enabled?(c?.detached?'离体部位仅保留局部接触':!s.motion?'在设置中开启界面动效后可用':'当前无法触发角色反应'):
    '滑动累积或点按触发'+(q===actor?'角色高潮':'模拟射精')
   b.firstElementChild.value=key
   b.style.setProperty('--amount',pct)
   b.classList.toggle('pulsing',active(q))
  }
 }
 function syncContact(){
  const c=silicone.current
  const pct=c?.limit?Math.round(100*c.travel/c.limit):0
  const field=el('workHint'),slider=c?.id?'stroke':'depth'
  const status=silicone.error||(!c?'点选部位开始。拖动勃起滑杆可切到手动。':
   !c.limit?'正在对准入口…':siliconeSites[c.key]+(c.detached?'（离体）':'')+' · '+
   (c.id?'上下拖动工具，或调节行程。':pct<Math.round(a.depth)?'实际深度 '+pct+'% · 已到达内壁。':'上下拖动工具，或调节深度。'))
  if(field.textContent!==status){
   field.textContent=status
   if(silicone.error)say(status)
  }
  for(const b of panel.querySelectorAll('[data-contact]'))b.setAttribute('aria-pressed',b.dataset.contact===c?.key)
  el('contactAuto').setAttribute('aria-pressed',a.auto)
  el('contactManual').setAttribute('aria-pressed',!a.auto)
  const look=el('contactLook')
  look.textContent=a.natural?'男性款':'硅胶款'
  look.setAttribute('aria-pressed',a.natural)
  look.setAttribute('aria-label','外观为'+look.textContent+'，切换到'+(a.natural?'硅胶款':'男性款'))
  el('contactRemove').disabled=!c
  const peaks=!!(c?.limit&&!silicone.error)
  el('contactPeaks').hidden=!peaks
  field.hidden=peaks
  if(peaks)el('contactPeaks').title=status
  syncPeaks()
  for(const input of panel.querySelectorAll('[data-setting]')){
   const key=input.dataset.setting,value=Math.round(a[key])
   input.parentElement.hidden=key!=='degree'&&key!==slider
   input.disabled=key!=='degree'&&(!c||!c.limit)
   if(+input.value!==value)input.value=value
   const limited=key==='depth'&&c?.limit&&pct<value
   if(key==='depth')input.parentElement.firstChild.nodeValue=limited?'到达':'深度'
   input.nextElementSibling.value=(limited?pct:value)+'%'
   input.setAttribute('aria-valuetext',limited?'请求 '+value+'%，实际到达 '+pct+'%':value+'%')
  }
 }
 function colorTo(c){
  a.color=c;el('workColor').value=c
  if(i===18)probes?.adjust(a,'color')
  if(i===13)bonds?.adjust(i,a)
  if(i===17&&a.wash)el('workWater').click()
  save()
 }
 function reportDepth(){
  const p=probes?.selected
  if(i!==18||!p?.socket||p.reach==null)return
  const field=el('workHint')
  const note=p.blocked?'实际 '+p.reach+'% · 已抵内壁，可调角度或直径。':
   p.socket.label+' · 已进入 '+p.reach+'%'
  if(field&&field.textContent!==note)field.textContent=note
 }
 function syncRod(){
  if(i!==18||!probes)return
  panel.querySelector('[data-setting="depth"]').parentElement.hidden=!probes.selected?.socket
  el('workLock').textContent=probes.selected?.fixed?'释放':'固定'
  el('workLock').disabled=el('workRemove').disabled=!probes.selected
  for(const field of panel.querySelectorAll('[data-setting]')){
   const name=field.dataset.setting
   field.value=a[name];field.nextElementSibling.value=a[name]+(['pitch','yaw'].includes(name)?'°':name==='depth'?'%':'')
  }
  el('workColor').value=a.color
  if(probes.selected?.socket)reportDepth()
  else if(el('workHint'))el('workHint').textContent=tools[18][2]
 }
 function sample(x,y,q){
  const gl=renderer.getContext(),col=new Uint8Array(4),viewport=renderer.getViewport(new T.Vector4())
  const pixel=(fraction,w)=>clamp(Math.floor(fraction*w),0,w-1)
  gl.readPixels(viewport.x+pixel(roomFrame.fx(x),viewport.z),viewport.y+pixel(1-roomFrame.fy(y),viewport.w),1,1,gl.RGBA,gl.UNSIGNED_BYTE,col)
  const inked=ink.read(q)
  const val=inked[3]===255?inked:col
  const color='#'+[0,1,2].map(k=>val[k].toString(16).padStart(2,'0')).join('')
  colorTo(color);picking=false;el('workPick').setAttribute('aria-pressed','false')
  hint('已取色 '+color.toUpperCase())
 }
 function guideAt(x,y,q){
  if(!q?.world||!a||i<15||i===17&&active||i>17&&i!==24||picking){guide.hidden=true;return}
  const cam=controls.camera
  const depth=cam.position.distanceTo(q.world)
  const width=clamp(a.size*50/(Math.tan(cam.fov*Math.PI/360)*depth),.72,52)
  Object.assign(guide.style,{left:x/6.27+'%',top:y/6.27+'%',width:width+'%',color:i===24?q.erasable?'#ffe08b':'#7de8dd':a.color})
  guide.hidden=false
 }
 function hover(x,y,q){
  guideAt(x,y,q)
  effect=!picking&&(q?.anchor&&i>=15&&i<17||i===24&&q?.world&&(q.erasable||q.anchor))?{q,i,phase:'hover',progress:0}:null
 }
 function dab(x,y,q,e,link){
  const now=performance.now()
  const speed=Math.hypot(x-active.x,y-active.y)/Math.max(8,now-active.time)
  active.x=x;active.y=y;active.time=now
  if(!q?.anchor&&!(i===17&&q)){
   effect=null;active.last=null;guide.hidden=true
   if(i===17)bath?.pause()
   active.sound?.stop();active.sound=null
   return
  }
  const pressure=e.pointerType==='pen'?clamp(e.pressure,.08,1):.66
  const r=a.size*.5*(i===16?(.49+.78*pressure)*clamp(1.06-.19*speed,.54,1):1)
  active.q=q;active.radius=r
  effect=active
  if(i===17){
   if(bath)bath.pour(active,a,now,link)
   else if(a.wash)ink.strokeAt(q,r,link&&!!active.last)
  }else if(ink.strokeAt(q,r,!!active.last&&link)){
   if(i===16&&!q.hair&&!q.fabric&&!isolatedSite(q.p,q.y,q.c,q.cap)){
    active.length+=active.last?Math.min(36,active.last.world.distanceTo(q.world)):1
    if(!active.skin)active.skin=q
   }
  }
  if(i===16||i===17){
   if(!active.sound&&s.sound)active.sound=continuousSound(i,q)
   active.sound?.drive(i===16?pressure:.65,q)
  }else if(i===15&&(!active.last||speed>.012))sfx(15)
  active.last=q
  guideAt(x,y,q)
 }
 function begin(x,y,q,e={}){
  if(i!==s.selected)show(s.selected)
  if(picking){sample(x,y,q);return true}
  if(i===25){
   const key=silicone.locate(q)
   if(!key||!contactAt(key))return false
   active={i,x,y,contact:silicone.current,depth:a.depth,stroke:a.stroke,degree:a.degree}
   return true
  }
  if(i===18){
   if(q?.item?.kind==='rod'){probes?.choose(q.item,a);syncRod();return false}
   const p=probes?.place(x,y,q,a)
   if(p){sfx(18);syncRod();save();hint(p.socket?p.socket.label+' · 可调深度和方向。':'已定位。拖动移动，点释放启用重力。')}
   return !!p
  }
  if(!q)return false
  if(i<=14&&!(q.anchor||q.item||q.loose))return false
  if(i>14&&!q.anchor&&!(i===24&&q.erasable)&&!(i===17&&bath?.accept(q)))return false
  const time=performance.now()
  active={i,q,x,y,time,start:time,phase:'press',progress:0,length:0,startX:x,startY:y}
  if(i===24){
   eraser.start();eraser.dab(q);sfx(24)
   el('workClear').textContent='清除全场 · '+eraser.layers[a.layer]
   effect=active;guideAt(x,y,q)
  }else if(i>=15){
   if(i===17)hint(a.wash?'正在冲洗表面。':(a.jet?'正在喷射':'正在倾倒')+(a.acid?'腐蚀液。':'溶液。'))
   active.ink=ink.begin(i,a)
   dab(x,y,q,e,false)
  }
  return true
 }
 function move(x,y,q,e={}){
  if(!active)return
  if(i===25){
   const c=silicone.current
   if(!c||active.contact!==c)return
   const dy=active.y-y
   if(!active.moved&&Math.abs(dy)<3)return
   active.moved=true;active.y=y
   silicone.stroke(a[c.id?'stroke':'depth']+dy*.56)
   syncContact()
   return
  }
  if(i===24){
   if(q?.anchor||q?.erasable)sfx(24)
   eraser.stroke(active.x,active.y,x,y,q)
   active.q=q;active.x=x;active.y=y;effect=q?.world&&(q.anchor||q.erasable)?active:null
   guideAt(x,y,q)
   return
  }
  if(i<15){
   const d=Math.hypot(x-active.startX,y-active.startY)
   if(active.look||d>12){
    active.look=true;controls.orbit(x-active.x,y-active.y)
    active.x=x;active.y=y
   }
   return
  }
  if(q&&i===17&&!q.anchor&&!bath?.accept(q))q=null
  dab(x,y,q,e,true)
 }
 function end(ok,x,y){
  effect=null;guide.hidden=true
  const op=active
  if(!op)return
  active=null
  op.sound?.stop(ok)
  if(op.i===25){
   if(ok)save()
   else if(op.contact===silicone.current){
    a.depth=op.depth;a.stroke=op.stroke;a.degree=op.degree
    silicone.pose();syncContact()
   }
   return
  }
  if(i===24){
   if(ok&&Number.isFinite(x+y)&&Math.hypot(x-op.x,y-op.y)>1.5)eraser.stroke(op.x,op.y,x,y,controls.hit(x,y,true))
   const msg=eraser.finish(ok)
   if(msg)hint(msg)
   return
  }
  if(i<=14){
   if(ok&&!op.look){hint(bonds?.put(i,op.q,a)||tools[i][2]);save()}
   return
  }
  if(i===17){
   bath?.end(ok,op)
   if(ok&&op.ink){
    const dest=op.channel?.label
    hint((dest?dest+' · ':'')+(a.wash?'冲洗完成，刺青会保留。':a.acid?'残液仍在起效，可用冲洗中止。':a.jet?'已停止喷射。':'已停止倾倒。'))
   }
  }
  const recorded=ink.end(ok)
  if(i===17&&ok&&op.pourTip)flowOnly=recorded?null:s.inks
  if(!recorded){if(ok&&i===17&&op.ink?.pools?.length)save();return}
  if(i===16&&op.skin&&!isDown()){
   const pain=clamp(Math.ceil(op.length/28),1,8)
   s.pain=clamp(s.pain+pain,0,vitalCap('pain'))
   sfx(i,op.skin,{hurt:.12+pain*.02})
   hitAt=performance.now();heal=false;flashPoint=[op.skin.x,op.skin.y];braceJaw(.18,op.skin.x>=314?1:-1)
   if(!isolatedSite(op.skin.p,op.skin.y,op.skin.c,op.skin.cap))startLegReflex(.18)
   hud()
  }
  log(tools[i][0],i===17&&a.wash?'冲洗':a.color.toUpperCase())
  save()
 }
 function tick(t,inside){
  if(i!==s.selected)show(s.selected)
  if(patient.face.lidPreview&&(dragMode||inside||neckJoint.body.gone))releaseLid()
  const hidden=!patient.face.lidPreview||controls.mode||dialog.open
  if(lidTools.hidden!==!!hidden)lidTools.hidden=!!hidden
  if(dragMode||controls.mode||inside||dialog.open){guide.hidden=true;effect=null}
  patient.face.inlet=0
  if(i===17&&active?.last)bath?.pour(active,a,performance.now(),true)
  probes?.hydrate()
  if(silicone.current){
   if(silicone.current.cfg!==s.workshop?.[25])show(i)
   if(!inside)silicone.prepare()
  }
 }
 function follow(t,inside){
  probes?.follow()
  silicone.advanceWall(t)
  if(!inside&&silicone.current){
   const c=silicone.current,span=c.limit,amount=c.travel,detached=c.detached
   silicone.follow()
   if(i===25){
    if(!silicone.current||!!span!==!!c.limit||detached!==c.detached||
       c.key==='mouth'&&Math.abs(c.travel-amount)>.01)syncContact()
    else syncPeaks()
   }
  }
  monitor(!inside&&!dialog.open&&i===25)
  if(i===18&&!dragMode&&!inside&&!dialog.open)reportDepth()
  bath?.update(t,inside)
  blood?.update(t,inside||dialog.open,typeof actions==='undefined'?null:actions.active)
 }
 function cancel(){
  end(false);bonds?.cancel()
  if(picking){picking=false;el('workPick').setAttribute('aria-pressed','false')}
 }
 function center(){
  const p=313.5
  if(begin(p,p,controls.hit(p,p,true)))end(true,p,p)
 }
 show(s.selected)
 return {begin,move,end,cancel,hover,tick,follow,center,show,choice,syncRod,offerLid,releaseLid,eraser,bonds,bath,blood,probes,silicone,points,adjustDepth,
  get effect(){return effect},get active(){return active}}
}
