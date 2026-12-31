// Hair and eyes share one snapshot. Editing a section never coerces the
// other temple or eye unless the paired control is explicitly selected.
function makeSalon(canvas,mode,original){
 const hair=mode==='hair',brow=mode==='brows',host=el(mode+'Editor')
 let field=mode,bareHair=brow
 const ear=()=>brow&&panel===2
 const targets=brow?['眉形','微调','耳朵','眉色','方案']:hair?['前发','中发','后发','染色','方案']:['瞳孔','虹膜','眼色','方案']
 const name=brow?'眉耳':hair?'发型':'眼睛',fallback=brow?'#563442':hair?'#c8b6ca':'#a34460'
 let panel=0,side=-1,channel=0,scope=0,bare=!hair,message=''
 const sideNames=brow?['双侧','右侧','左侧']:hair?['两侧','右侧','左侧']:['双眼','右眼','左眼']
 const zones=()=>hair?panel===0?[0]:panel===2?[3]:panel===3?[[0,1,2,3],[0],[1,2],[1],[2],[3]][scope]:side<0?[1,2]:[side+1]:
  side<0?[0,1]:[side]
 const restoreTitle=brow?'原生眉耳':hair?'原生发型':'原生眼睛'
 const bar=(items,kind,css='')=>'<div class="salonRow '+css+'" role="group">'+items.map((v,i)=>'<button data-'+kind+'="'+i+'">'+v+'</button>').join('')+'</div>'
 const slider=(key,title,min,max,suffix)=>'<label class="salonRange"><span>'+title+'</span><input type="range" min="'+min+'" max="'+max+'" data-meter="'+key+'" data-unit="'+suffix+'"><output></output></label>'
 const switches=bar(targets,'section','salonSections')
 const sides=bar(sideNames,'side','salonSides')
 const meter=hair?slider('length','长度',65,135,'%')+slider('volume','蓬松',70,130,'%')+slider('flow','偏移',-100,100,''):
  slider('size','瞳孔',50,150,'%')+slider('radius','虹膜',80,118,'%')
 const range=(key,title,max=100)=>slider(key,title,-100,max,'')
 const browMeters=[
  slider('length','长度',62,130,'%')+slider('width','粗细',40,175,'%')+slider('density','浓度',15,130,'%'),
  range('rise','高低')+range('spread','间距')+range('head','眉头')+range('peak','眉峰')+range('arch','峰位')+range('tail','眉尾'),
  slider('size','大小',82,116,'%')+range('height','高低')+range('angle','角度')+range('depth','外展')+slider('lobe','耳垂',50,145,'%')
 ]
 const controls=hair?bar(['全发','前发','中发','右鬓','左鬓','后发'],'zone','salonZones'):''
 const channels=brow?'<div class="salonRow"><button data-match="0">独立眉色</button><button data-match="1">跟随发色</button></div>':bar(hair?['主色','发梢渐变']:['虹膜颜色','瞳孔颜色'],'tone','salonTones')
 const wells=(brow?browColors:hair?dyeList:irisList).map((c,i)=>
  '<button data-well="'+c+'" style="--well:'+(c||'#2b2a38')+'" title="'+(c||'清除选区颜色')+'" aria-label="'+(c||'清除颜色')+'">'+(c?'':'↺')+'</button>').join('')
 host.innerHTML=switches+'<section class="salonStage"></section>'+
  '<div class="salonFoot"><span role="status"></span>'+(hair?'':'<button data-bare>隐去头发</button>')+'<button class="salonBare" aria-pressed="false">隐去头饰</button></div>'
 const frame=host.querySelector('.salonStage'),hint=host.querySelector('[role=status]'),hide=host.querySelector('.salonBare')
 const set=(b,on)=>b.setAttribute('aria-pressed',String(!!on))
 const find=sel=>host.querySelectorAll(sel)
 const each=(sel,fn)=>find(sel).forEach(fn)
 const press=(key,fn)=>each('[data-'+key+']',b=>viewerAction(b,()=>fn(b.dataset[key])))
 const show=(key,i)=>each('[data-'+key+']',b=>set(b,b.dataset[key]===String(i)))
 const current=()=>zones().map(i=>s.visage[field][i])
 const identical=(array,key)=>array.every(v=>v[key]===array[0][key])
 const tintKey=()=>hair?channel?'tip':'dye':channel?'pupil':'tint'
 const pigment=()=>current()[0][tintKey()]||''
 const stamp=(look=s.visage)=>JSON.stringify(brow?[look.brows,look.ears]:look[field])
 const isColor=()=>panel===targets.length-2
 const isBook=()=>panel===targets.length-1
 function camera(){
  const back=s.visage.hair[3],length=back.length*.01
  const long=['straight','wave','pony','twins','weave'].includes(back.cut)
  const veil=s.visage.hair.slice(1,3).some(p=>['veil','plait','curl'].includes(p.cut))
  const height=long?251+153*(length-1):veil?191:156
  // Keep the face visible while editing the fringe. Use the long
  // view for rear styles, fades and the complete saved combinations.
  const span=panel===0?148:panel===1?veil?195:157:height
  const width=panel>=2&&['weave','wave','twins'].includes(back.cut)?206:133
  canvas.salon=ear()?{dx:side===0?-29.5:30.4,dy:11,dz:-.45,span:34,width:38,bare:bareHair}:
   brow?{dy:5,dz:33,span:50,width:75,bare:bareHair}:hair?{dy:(span-148)*.426,dz:0,span,width}:{dy:10.5,dz:32,span:66,width:80,bare:bareHair}
  canvas.headPreview=bare?false:null
  canvas.edit=(canvas.edit||0)+1
  canvas.bookBadge?.()
 }
 function banner(){
  const label=el('closetCurrent'),list=current()
  const match=items=>items.find(([key])=>key===list[0].cut)?.[1]
  const part=ear()?'耳朵':brow?browShapes.find(([k])=>k===list[0].shape)?.[1]:hair?match(coiffureLibrary[coiffureZones[zones()[0]]]):pupilShapes.find(([k])=>k===list[0].shape)?.[1]
  const pair=identical(list,hair?'cut':'shape')
  label.textContent=name+' · '+(isBook()?'造型方案':isColor()?targets[panel]:pair?part:'左右不同')
  label.title=label.textContent
  el('resetFit').disabled=stamp()===stamp(original)
  el('removeFit').disabled=stamp()===stamp(salonLook())
  hide.hidden=!s.headwear?.worn?.length
  set(hide,bare)
  hide.textContent=bare?'显示头饰':'隐去头饰'
  each('[data-bare]',b=>{set(b,bareHair);b.textContent=bareHair?'显示头发':'隐去头发'})
  hint.textContent=message||(isBook()?'整套保存发型、双眼与眉耳':
   brow?(ear()?'拖动预览可旋转查看耳廓':isColor()?'跟随主发色，可分左右':'左右以角色自身为准'):isColor()?hair?'主色从发根铺开，渐变只染发梢':'虹膜和瞳孔可以分别调色':
   hair?panel===1?'左右以角色自身为准':'拖动预览可旋转，双指可缩放':'左右以角色自身为准，可搭配异色瞳')
  camera()
 }
 function select(){
  const list=current()
  show('section',panel);show('side',side+1);show('zone',scope);show('tone',channel)
  each('[data-card]',b=>set(b,list.every(v=>v[b.dataset.field]===b.dataset.card)))
  each('input[type=range]',b=>{
   const k=b.dataset.meter,match=identical(list,k)
   b.value=list[0][k]
   b.disabled=hair&&list.every(p=>p.cut==='off')
   b.nextElementSibling.textContent=match?b.value+b.dataset.unit:'混合'
   b.style.setProperty('--pct',100*(Number(b.value)-Number(b.min))/(Number(b.max)-Number(b.min))+'%')
  })
  if(isColor()){
   const linked=brow&&list[0].match
   if(brow)show('match',identical(list,'match')?+linked:'?')
   const color=linked?chosenBrow(s.visage,zones()[0]):pigment()
   const same=linked?zones().every(i=>chosenBrow(s.visage,i)===color):identical(list,tintKey())&&(!brow||identical(list,'match'))
   show('well',same?color:'?')
   const value=frame.querySelector('input[type=color]'),hex=frame.querySelector('input[type=text]')
   value.value=color||fallback
   value.parentNode.style.setProperty('--well',value.value)
   hex.value=color.toUpperCase();hex.placeholder=same?'未染色':'混合'
  }
  banner()
 }
 function change(apply,commit=true){
  const data=salonLook(s.visage)
  for(const zone of zones())apply(data[field][zone])
  s.visage=salonLook(data)
  message=''
  select()
  if(commit)save()
 }
 function cards(){
  if(brow)return '<div class="salonGrid pupil brows" data-kind="brows">'+browShapes.map(([key,name])=>
   '<button data-field="shape" data-card="'+key+'">'+browIcon(key)+'<span>'+name+'</span></button>').join('')+'</div>'
  const type=hair?coiffureZones[zones()[0]]:panel?'texture':'shape'
  const catalog=hair?coiffureLibrary[type]:panel?irisTextures:pupilShapes
  const offset=({fringe:0,temple:7,nape:14,shape:23,texture:32})[type]
  const prop=hair?'cut':type
  return '<div class="salonGrid '+(hair?'cuts':'pupil')+'" data-kind="'+type+'">'+catalog.map(([key,title],i)=>{
   const tile=i+offset
   return '<button data-field="'+prop+'" data-card="'+key+'" title="'+title+'"><i aria-hidden="true" style="--i:'+tile%6+';--j:'+Math.floor(tile/6)+'"></i><span>'+title+'</span></button>'
  }).join('')+'</div>'
 }
 function book(){
  const saved=Array.from({length:6},(_,i)=>{
   const look=s.styleBook[i]
   const locks=look?.hair,eyes=look?.eyes
   const label=look?coiffureLibrary.nape.find(([k])=>k===locks[3].cut)[1]:'空位'
   const tone=locks?.[3].dye||'#c8b6ca',end=locks?.[3].tip||tone
   const dot=i=>'<i style="--well:'+(eyes[i].tint||'#b07582')+'"></i>'
   return '<div class="salonSlot"><button data-apply="'+i+'" '+(look?'':'disabled')+'><span class="salonChip" style="--a:'+tone+';--b:'+end+'">'+(look?dot(0)+dot(1):'＋')+'</span><span>0'+(i+1)+' · '+label+'</span></button>'+
    '<button data-write="'+i+'">'+(look?'替换':'存入')+'</button></div>'
  }).join('')
  return '<div class="salonBook">'+saved+'</div><p>点击已保存的造型即可应用。衣物和头饰保持原样。</p>'
 }
 function draw(){
  host.scrollTop=0
  frame.innerHTML=isBook()?book():((!hair||panel===1)?sides:'')+(isColor()?controls+channels+
    '<div class="salonWells">'+wells+'</div><div class="salonPick"><label>自选颜色<input type="color" aria-label="自选颜色"></label>'+
    '<input type="text" inputmode="text" maxlength="7" spellcheck="false" aria-label="十六进制颜色">'+
    '<button data-wash>还原此色</button></div>':
    (brow&&panel?'':cards())+'<div class="salonMeters">'+(brow?browMeters[panel]:meter)+'</div>')
  press('side',i=>{side=i-1;if(ear())angle();message='';select()})
  press('zone',i=>{scope=+i;message='';select()})
  press('tone',i=>{channel=+i;message='';select()})
  press('card',key=>change(p=>p[hair?'cut':!brow&&panel?'texture':'shape']=key))
  press('match',k=>change(p=>{p.match=k==='1'}))
  const tint=(c,commit)=>change(p=>{p[tintKey()]=c;if(brow)p.match=false},commit)
  press('well',c=>tint(c))
  press('wash',()=>tint(''))
  each('input[type=color]',b=>{
   b.oninput=()=>tint(b.value,false);b.onchange=save
  })
  each('input[type=text]',b=>{
   b.onfocus=()=>b.select()
   b.onchange=()=>{
    const text=b.value.trim().replace(/^#/,'')
    if(!text)tint('')
    else if(/^[0-9a-f]{6}$/i.test(text))tint('#'+text)
    else{message='请输入 6 位色值，如 #E8AD96';select()}
   }
   b.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();b.blur()}}
  })
  each('input[type=range]',b=>{
   b.oninput=()=>change(p=>p[b.dataset.meter]=Number(b.value),false)
   b.onchange=save
  })
  press('apply',i=>{
   const saved=s.styleBook[i]
   if(!saved)return
   s.visage=salonLook(saved);message='已应用造型 0'+(+i+1);select();save()
  })
  press('write',i=>{
   s.styleBook[i]=salonLook(s.visage);message='造型 0'+(+i+1)+' 已保存';draw();save()
  })
  select()
  const card=frame.querySelector('[data-card][aria-pressed=true]')
  if(card&&card.parentElement.scrollWidth>card.parentElement.clientWidth)
   card.parentElement.scrollLeft=card.offsetLeft-card.parentElement.offsetLeft-8
 }
 function angle(){
  if(!canvas.pose.full)Object.assign(canvas.pose,{yaw:ear()?(side===0?-1.24:1.24):0,pitch:0,roll:0,zoom:1})
 }
 press('section',i=>{
  const was=ear()
  panel=+i;message=''
  if(brow){field=ear()?'ears':'brows';if(was!==ear())angle()}
  if(hair){
   if(panel===3)scope=previous===1?side<0?2:3+side:[1,2,5][previous]??scope
   if(panel<3){
    previous=panel
    if(!canvas.pose.full)Object.assign(canvas.pose,{yaw:[0,-.41,Math.PI-.65][panel],pitch:0,roll:0,zoom:1})
   }
  }
  draw()
 })
 let previous=-1
 press('bare',()=>{bareHair=!bareHair;banner()})
 viewerAction(hide,()=>{bare=!bare;banner()})
 function restore(snapshot){
  const next=salonLook(s.visage)
  const look=salonLook(snapshot)
  if(brow){next.brows=look.brows;next.ears=look.ears}
  else next[field]=look[field]
  s.visage=next;message='';select();save()
 }
 return {host,remove:restoreTitle,clear:()=>restore(),reset:()=>restore(original),sync(){if(ear())angle();draw()},
  leave(){canvas.headPreview=null;delete canvas.salon}}
}

function browIcon(key){
 const f=browProfile(salonLook({brows:[{shape:key}]}).brows[0])
 const edge=[]
 for(const d of [1,-1])for(let i=0;i<=24;i++){
  const t=d===1?i/24:1-i/24
  edge.push([(f.x+f.len*t-3).toFixed(2),(browLine(f,t)+d*browBreadth(f,t)-46).toFixed(2)].join(','))
 }
 const path=key==='off'?'<path d="M9 4l6 6m0-6-6 6" fill="none" stroke="currentColor" stroke-width=".75"/>':
  '<path d="M'+edge.join('L')+'Z" fill="currentColor"/>'
 return '<svg viewBox="0 0 24 14" aria-hidden="true">'+path+'</svg>'
}
