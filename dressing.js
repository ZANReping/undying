// Each book captures one side of a look. Keep the existing outfit and
// footwear keys valid and keep accessory data out of the renderer key.
const skinPalette=[
 ['原生',''],['瓷白','#fff0e4'],['樱粉','#ffd5d1'],['暖杏','#f7caaa'],['柔沙','#e6b691'],
 ['蜜桃','#e7a388'],['暖褐','#ca906a'],['橄榄','#b98c63'],['焦糖','#aa6947'],['红棕','#884e39'],
 ['可可','#704536'],['深棕','#50332e']
]
const skinOriginal='#ffe0d8'
// The scan, moving lip lining and book swatch all start in the original
// complexion. Compute a linear multiplier once per change, never cumulatively.
function complexionGain(T,tone){
 if(!tone)return new T.Color()
 const ref=new T.Color(skinOriginal),color=new T.Color(tone)
 return color.setRGB(color.r/ref.r,color.g/ref.g,color.b/ref.b)
}
function dressHex(value,fallback=''){
 return typeof value==='string'&&/^#[\da-f]{6}$/i.test(value)?value.toLowerCase():fallback
}
const lipstickPalette=[
 ['豆沙','#ad5865'],['裸杏','#c67c69'],['珊瑚','#ed6656'],['玫瑰','#c43762'],
 ['正红','#c61f32'],['枫叶','#a33a2c'],['莓果','#85234f'],['葡萄','#57244c']
]
const lipstickBase={color:lipstickPalette[0][1],amount:68,gloss:42}
// [upper roll, bow peaks, centre notch, lower roll] in scan units.
// [relative width, taper power, feathering, lower centre cleft].
// Both previews and the animated material evaluate the same profile.
const lipShapes=[
 {id:'natural',name:'自然',curve:[.87,.33,.14,1.34],edge:[1,.59,0,0]},
 {id:'full',name:'丰润',curve:[1.39,.28,.10,1.98],edge:[1,.43,.04,0]},
 {id:'slim',name:'薄唇',curve:[.51,.14,.08,.68],edge:[.99,.64,0,0]},
 {id:'bow',name:'唇峰',curve:[.90,.88,.48,1.19],edge:[1,1.03,0,0]},
 {id:'heart',name:'心形',curve:[1.44,.72,.70,1.96],edge:[.74,1.08,.02,0]},
 {id:'round',name:'圆唇',curve:[1.37,.025,0,1.66],edge:[.82,.48,.09,0]},
 {id:'petal',name:'花瓣',curve:[.99,.79,.37,1.79],edge:[.92,.93,.10,.44]},
 {id:'blur',name:'咬唇',curve:[.99,.33,.14,1.39],edge:[.91,.92,.92,0]}
]
function lipProfile(paint){
 return lipShapes.find(shape=>shape.id===paint?.shape)||lipShapes[0]
}
function lipSilhouette(shape){
 const [base,arch,notch,lower]=shape.curve,[width,power,feather,cleft]=shape.edge
 const upper=[],bottom=[],bell=u=>Math.exp(-u*u)
 for(let i=-16;i<=16;i++){
  const u=i/16,a=Math.abs(u),x=(4.41*u*width).toFixed(2),y=-.62*u*u
  const span=(1-u*u)**power*(1-.31*feather)
  const top=base+arch*bell((a-.31)/.22)-notch*bell(a/.16)
  upper.push(x+','+(y-top*span).toFixed(2))
  bottom.push(x+','+(y+(lower-cleft*bell(a/.22))*span).toFixed(2))
 }
 return 'M'+upper.join(' ')+' '+bottom.reverse().join(' ')+'Z'
}
function cleanLipstick(v){
 const color=dressHex(v?.color)
 const percent=(x,fallback)=>Number.isFinite(x)?clamp(Math.round(x),0,100):fallback
 const amount=percent(v?.amount,lipstickBase.amount)
 if(!color||!amount)return null
 const paint={color,amount,gloss:percent(v.gloss,lipstickBase.gloss)}
 // Preserve the previous natural look and its book key byte for byte.
 const shape=lipProfile(v)
 if(shape!==lipShapes[0])paint.shape=shape.id
 return paint
}
function characterLook(v=s){
 const lacquer={}
 for(const id of nailSides)lacquer[id]=cleanLacquer(v?.lacquer?.[id])
 return {visage:salonLook(v?.visage),lacquer,skinTone:dressHex(v?.skinTone),lipstick:cleanLipstick(v?.lipstick)}
}
function readDressing(){
 s.skinTone=dressHex(s.skinTone)
 s.lipstick=cleanLipstick(s.lipstick)
 s.jewels=cleanJewels(s.jewels)
 readLooseJewels()
 // Previous face-only slots remain independently available in the salon.
 const rows=Array.isArray(s.characterBook)?s.characterBook:
  (s.styleBook||[]).filter(Boolean).map(visage=>({visage,skinTone:s.skinTone,lacquer:s.lacquer}))
 const unique=new Map()
 for(const row of rows)if(Array.isArray(row?.visage?.hair)){
  const entry=characterLook(row)
  unique.set(JSON.stringify(entry),entry)
 }
 s.characterBook=[...unique.values()]
}
function hatSnapshot(){
 const {cloudTone,worn,mounts,dropped,band}=s.headwear
 return {cloudTone,worn:worn.slice(),mounts:{...mounts},dropped:{...dropped},band}
}
function restoreHats(snapshot){
 const mounts={...snapshot.mounts}
 for(const id of s.headwear.owned)mounts[id]??=headPosition(id)
 Object.assign(s.headwear,{...snapshot,worn:snapshot.worn.slice(),mounts,dropped:{...snapshot.dropped}})
 avatar?.headwear?.restore()
}
function dressExtras(v=s){
 const h=v?.headwear||{}
 const allowed=s.headwear.owned
 const mounts={}
 let worn=[]
 for(const id of headItems)if(allowed.includes(id)&&Array.isArray(h.worn)&&h.worn.includes(id)){
  worn=wearHead(worn,id)
 }
 for(const id of worn)mounts[id]=headPosition(id,h.mounts?.[id])
 return {headwear:{worn,mounts,cloudTone:worn.includes('cloud')?bakerIndex(h.cloudTone):0},jewels:cleanJewels(v?.jewels)}
}
function extraCode(extra){
 return extra.headwear.worn.length||Object.keys(extra.jewels).length?'|'+JSON.stringify(extra):''
}
function outfitBookKey(){return fitToken()+extraCode(dressExtras())}
function validDressKey(key){
 if(typeof key!=='string'||key.length>6144)return false
 const split=key.indexOf('|')
 if(split<0)return pinValid(key)
 if(!pinValid(key.slice(0,split)))return false
 try{return key.slice(split)===extraCode(dressExtras(JSON.parse(key.slice(split+1))))}catch{return false}
}
function wearExtras(v){
 const {headwear:h,jewels}=dressExtras(v)
 const state=s.headwear
 for(const id of h.worn){
  state.mounts[id]=h.mounts[id]
  delete state.dropped[id]
  if(id==='headphones')delete state.band
 }
 if(h.worn.includes('cloud'))state.cloudTone=h.cloudTone
 state.worn=h.worn
 s.jewels=jewels
 avatar?.headwear?.restore()
}
function applyDressKey(key){
 if(!validDressKey(key))return false
 const [outfit,extras]=key.split('|')
 wearExtras(extras?JSON.parse(extras):{})
 applyPinnedLook(outfit)
 return true
}
function dressExtrasName(value){
 const {headwear,jewels}=JSON.parse(value)
 const names=headwear.worn.map(id=>headCatalog[id][0])
 for(const v of Object.values(jewels))names.push(jewelStyles[v.style].name)
 return [...new Set(names)].join(' · ')
}
function tagDressPin(button,value){
 const {headwear,jewels}=JSON.parse(value),tag=document.createElement('span')
 const n=Object.keys(jewels).length+headwear.worn.length
 tag.className='extraCount';tag.textContent='+'+n
 tag.style.setProperty('--jewel',Object.values(jewels)[0]?.tone||'#ffd398')
 button.append(tag)
}
function openCharacter(start='hair'){
 const initialLook=characterLook()
 const tabs={nails:['Nails','美甲'],hair:['Hair','发型'],eyes:['Eyes','瞳孔'],brows:['Brows','眉耳'],skin:['Skin','肤色'],lipstick:['Lipstick','口红'],book:['Book','搭配簿']}
 openPanel('<i>'+icon('persona')+'</i>角色<span id="closetCurrent" aria-live="polite"></span>',`
  <div id="closet" data-character>
   ${dressStage()}
   <div class="dressOptions">
    <div class="quick">
     <div class="closetTabs" role="group" aria-label="角色装扮">
      ${Object.values(tabs).map(([key,name])=>`<button id="use${key}" aria-pressed="false">${name}${key==='Book'?'<small></small>':''}</button>`).join('')}
      <button id="saveFit" aria-pressed="false"><i>${icon('star')}</i><span>收藏</span></button>
     </div>
    </div>
    ${Object.keys(tabs).map(k=>`<div class="decorStudio ${['hair','eyes','brows'].includes(k)?'salon':''}" id="${k==='nails'?'nail':k}Editor" hidden></div>`).join('')}
    <div class="dressActions">
     <button id="resetFit" title="还原打开角色界面时的设置">还原</button>
     <button id="removeFit"></button>
     <button id="finishFit">完成<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 10 4 4L17 4"/></svg></button>
    </div>
   </div>
  </div>`)
 const canvas=el('dressView'),closet=el('closet'),fav=el('saveFit'),remove=el('removeFit')
 const pose=canvas.pose={yaw:0,pitch:0,roll:0,zoom:1,full:false}
 const editors={},buttons=Object.fromEntries(Object.entries(tabs).map(([id,[key]])=>[id,el('use'+key)]))
 let editor
 const {face,setFull}=bindDressStage(canvas,()=>editor)
 const idOf=(look=characterLook())=>{
  const token=JSON.stringify(look)
  return s.characterBook.findIndex(entry=>JSON.stringify(entry)===token)
 }
 canvas.bookBadge=()=>{
  const saved=idOf()>=0
  fav.setAttribute('aria-pressed',saved)
  fav.title=saved?'从角色搭配簿移除当前造型':trial?'在本次试用中收藏角色造型':'收藏当前角色造型'
  fav.setAttribute('aria-label',fav.title)
  fav.querySelector('span').textContent=saved?'已收藏':'收藏'
  buttons.book.querySelector('small').textContent=s.characterBook.length
 }
 function tab(mode){
  editor?.leave?.()
  if(editor)editor.host.hidden=true
  for(const [key,b] of Object.entries(buttons))b.setAttribute('aria-pressed',key===mode)
  pose.macro=closet.dataset.macro=mode
  face(0);setFull(false)
  editor=editors[mode]??=(mode==='nails'?makeManicure(canvas,initialLook.lacquer):
   mode==='skin'?makeSkinEditor(canvas,initialLook.skinTone):
   mode==='lipstick'?makeLipstickEditor(canvas,initialLook.lipstick):
   mode==='book'?makeCharacterBook(canvas,initialLook,idOf):makeSalon(canvas,mode,initialLook.visage))
  editor.host.hidden=false
  remove.disabled=false;remove.title=remove.textContent=editor.remove
  editor.sync()
 }
 for(const [key,b] of Object.entries(buttons))viewerAction(b,()=>tab(key))
 fav.onclick=()=>{
  const look=characterLook(),i=idOf(look)
  if(i>=0)s.characterBook.splice(i,1)
  else s.characterBook.unshift(look)
  if(editor===editors.book)editor.sync(true)
  else canvas.bookBadge()
  save()
 }
 el('resetFit').onclick=()=>editor.reset()
 remove.onclick=()=>editor.clear()
 el('close').onclick=el('finishFit').onclick=()=>dialog.close()
 dialog.addEventListener('close',()=>{editor.leave?.();save()},{once:true})
 tab(Object.hasOwn(tabs,start)?start:'hair')
}
function makeSkinEditor(canvas,original){
 const host=el('skinEditor'),label=el('closetCurrent')
 host.innerHTML=`
  <div class="skinGrid" role="group" aria-label="肤色预设">
   ${skinPalette.map(([name,color])=>`<button value="${color}" style="--pigment:${color||skinOriginal}"><i></i>${name}</button>`).join('')}
  </div>
  <div class="pigment">
   <label><input type="color" id="skinPicker" aria-label="自定义肤色">自定义</label>
   <label class="hexField"><span>#</span><input id="skinHex" type="text" maxlength="7" autocomplete="off" spellcheck="false" aria-label="肤色十六进制值" placeholder="RRGGBB"></label>
  </div>
  <p class="dressNote">可直接输入六位色值。未涂口红时唇色随肤色变化。</p>`
 const picker=el('skinPicker'),hex=el('skinHex'),buttons=[...host.querySelectorAll('button')]
 function sync(){
  const color=s.skinTone||skinOriginal
  const name=skinPalette.find(v=>v[1]===s.skinTone)?.[0]||'自定义'
  picker.value=color;hex.value=color.slice(1).toUpperCase()
  label.title=label.textContent='肤色 · '+name
  for(const b of buttons)b.setAttribute('aria-pressed',b.value===s.skinTone)
  el('resetFit').disabled=s.skinTone===original
  el('removeFit').disabled=!s.skinTone
  canvas.salon={dy:27,dz:1,span:191,width:168}
  canvas.edit=(canvas.edit||0)+1;canvas.bookBadge()
 }
 function set(value,commit=true){
  s.skinTone=dressHex(value);sync()
  if(commit)save()
 }
 for(const b of buttons)viewerAction(b,()=>set(b.value))
 picker.oninput=()=>set(picker.value,false)
 picker.onchange=()=>set(picker.value)
 hex.oninput=()=>{
  const v=dressHex('#'+hex.value.replace(/^#/,''))
  if(v)set(v)
 }
 hex.onblur=()=>sync()
 hex.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();hex.blur()}}
 return {host,sync,remove:'原生肤色',clear:()=>set(''),reset:()=>set(original),leave(){delete canvas.salon}}
}

function makeLipstickEditor(canvas,original){
 const host=el('lipstickEditor'),label=el('closetCurrent')
 host.innerHTML=`
  <div class="lipShapes" role="group" aria-label="口红形状">
   ${lipShapes.map(shape=>`<button value="${shape.id}" aria-label="${shape.name}唇妆"><svg viewBox="-4.8 -2.35 9.6 4.7" aria-hidden="true">
    ${shape.id==='blur'?'<defs><radialGradient id="lipTintFade"><stop offset=".22" stop-color="var(--lip)"/><stop offset="1" stop-color="var(--lip)" stop-opacity=".23"/></radialGradient></defs>':''}
    <path fill="${shape.id==='blur'?'url(#lipTintFade)':'var(--lip)'}" stroke="#ffe5e6" stroke-width=".16" d="${lipSilhouette(shape)}"/>
    <path d="M-3 -.33Q0 .39 3 -.33" stroke="#4a081673" stroke-width=".19" fill="none"/>
   </svg>${shape.name}</button>`).join('')}
  </div>
  <div class="lipSwatches" role="group" aria-label="口红色号">
   ${lipstickPalette.map(([name,color])=>`<button value="${color}" style="--pigment:${color}"><i></i>${name}</button>`).join('')}
  </div>
  <div class="pigment">
   <label><input type="color" id="lipPicker" aria-label="自定义唇色">自定义唇色</label>
   <label class="hexField">#<input id="lipHex" type="text" maxlength="7" autocomplete="off" spellcheck="false" aria-label="唇色十六进制值" placeholder="RRGGBB"></label>
  </div>
  <div class="lipSliders">
   <label>浓度<input id="lipAmount" type="range" min="0" max="100" step="1"><output for="lipAmount"></output></label>
   <label>光泽度<input id="lipGloss" type="range" min="0" max="100" step="1"><output for="lipGloss"></output></label>
  </div>
  <p class="dressNote">浓度为 0 时唇色跟随肤色。点星标收藏唇妆。</p>`
 const shapes=host.querySelectorAll('.lipShapes button')
 const buttons=host.querySelectorAll('.lipSwatches button')
 const picker=el('lipPicker'),hex=el('lipHex'),amount=el('lipAmount'),gloss=el('lipGloss')
 let draft={...lipstickBase}
 function sync(){
  const paint=s.lipstick
  if(paint)draft={...paint}
  const name=paint?(lipstickPalette.find(row=>row[1]===paint.color)?.[0]||'自定义'):'自然唇色'
  const profile=lipProfile(draft)
  label.title=label.textContent=paint?'口红 · '+profile.name+' · '+name:'口红 · '+name
  for(const b of shapes)b.setAttribute('aria-pressed',profile.id===b.value)
  picker.value=draft.color;hex.value=draft.color.slice(1).toUpperCase()
  for(const b of buttons)b.setAttribute('aria-pressed',paint?.color===b.value)
  host.style.setProperty('--lip',draft.color)
  amount.value=paint?.amount||0;gloss.value=draft.gloss
  for(const control of [amount,gloss]){
   control.nextElementSibling.textContent=control.value+'%'
   control.setAttribute('aria-valuetext',control.value+'%')
  }
  el('resetFit').disabled=JSON.stringify(paint)===JSON.stringify(original)
  el('removeFit').disabled=!paint
  canvas.salon={dx:.57,dy:27,dz:30,span:44,width:47}
  canvas.edit=(canvas.edit||0)+1;canvas.bookBadge()
 }
 function set(value,commit=true){
  s.lipstick=cleanLipstick(value)
  sync()
  if(commit)save()
 }
 function tint(color,commit){set({...draft,color},commit)}
 for(const b of shapes)viewerAction(b,()=>set({...draft,shape:b.value}))
 for(const b of buttons)viewerAction(b,()=>tint(b.value))
 picker.oninput=()=>tint(picker.value,false)
 picker.onchange=()=>tint(picker.value)
 hex.oninput=()=>{
  const color=dressHex('#'+hex.value.replace(/^#/,''))
  if(color)tint(color)
 }
 hex.onblur=sync
 hex.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();hex.blur()}}
 amount.oninput=()=>set({...draft,amount:+amount.value},false)
 gloss.oninput=()=>{
  draft.gloss=+gloss.value
  set(s.lipstick&&draft,false)
 }
 amount.onchange=gloss.onchange=()=>save()
 return {host,sync,remove:'卸除口红',clear:()=>set(null),reset:()=>set(original),leave(){delete canvas.salon}}
}

function makeCharacterBook(canvas,before,idOf){
 const host=el('bookEditor')
 host.innerHTML=`<div class="bookShelf"></div>
  <div class="bookNav"><button aria-label="上一页">‹</button><span></span><button aria-label="下一页">›</button></div>
  <p class="dressNote">只切换美甲、发型、瞳孔、眉耳、肤色和口红，保留当前服装。</p>`
 const list=host.querySelector('.bookShelf'),nav=host.querySelector('.bookNav')
 const [prev,count,next]=nav.children
 let page=0
 function apply(look){
  Object.assign(s,characterLook(look))
  sync();save()
 }
 function sync(first=false){
  if(first)page=0
  const items=s.characterBook,n=items.length,selected=idOf()
  const pages=Math.max(1,Math.ceil(n/4))
  page=clamp(page,0,pages-1)
  nav.hidden=pages===1;prev.disabled=!page;next.disabled=page+1===pages
  count.textContent=(page+1)+' / '+pages
  list.replaceChildren()
  if(!n)list.innerHTML=`<div class="bookEmpty"><i>${icon('star')}</i><b>保存你的第一套造型</b><span>调好造型后，点右上角的星标即可收藏。</span></div>`
  for(let j=4*page;j<Math.min(4*page+4,n);j++){
   const entry=items[j],b=document.createElement('button')
   const {hair,eyes,brows}=entry.visage
   const name=coiffureLibrary.nape.find(([k])=>k===hair[3].cut)[1]
   const pupil=pupilShapes.find(([k])=>k===eyes[0].shape)[1]
   const tone=entry.skinTone||skinOriginal
   const lip=new THREE.Color(0x914f5f).multiply(complexionGain(THREE,entry.skinTone))
   const paint=entry.lipstick
   if(paint)lip.lerp(new THREE.Color(paint.color),paint.amount*.01)
   const nail=entry.lacquer[1]
   const ribbon=[hair[0].dye||'#d0bccc',eyes[0].tint||'#bc7791',tone,nail.finish?nail.color:'#f8c7bd']
   if(paint)ribbon.push(paint.color)
   const shade=hair[3].dye||'#98829c'
   b.innerHTML=`<svg viewBox="0 0 80 76" aria-hidden="true">
    <circle cx="40" cy="37" r="36" fill="${tone}" opacity=".19"/>
    <path fill="${shade}" d="M13 55Q6 4 40 4T67 55L53 63H27Z"/>
    <path fill="${tone}" d="M21 27Q21 14 40 14T59 27V42Q58 56 40 63Q22 57 21 42Z"/>
    <path fill="${ribbon[0]}" d="M16 36Q13 5 40 5T64 36Q49 33 44 22L43 35L34 24Q27 33 16 36"/>
    <g stroke="${brows[0].tint||'#654657'}" stroke-width="2" fill="none"><path d="M25 37q5-3 10 0m10 0q5-3 10 0"/></g>
    ${eyes.map((eye,i)=>`<ellipse cx="${30+20*i}" cy="43" rx="3.4" ry="4.6" fill="${eye.tint||'#bc7791'}" stroke="#3d3044"/><circle cx="${29+20*i}" cy="41" r="1.35" fill="#fff"/>`).join('')}
    ${paint?`<g transform="translate(40 52.8) scale(1.32 1.22)"><path d="${lipSilhouette(lipProfile(paint))}" fill="#${lip.getHexString()}"/>
     <path d="M-3 -.35Q0 .5 3 -.35" stroke="#39071177" stroke-width=".38" fill="none"/>
     <path d="M-.67 .43h1.34" stroke="#fff" stroke-width=".42" opacity="${paint.gloss*.008}" stroke-linecap="round"/></g>`:
     `<path d="M36 52q4 3 8 0" fill="none" stroke="#${lip.getHexString()}" stroke-width="1.7" stroke-linecap="round"/>`}
   </svg><span>${name}</span><div>${ribbon.map(color=>`<i style="background:${color}"></i>`).join('')}</div>`
   b.title='造型 '+(j+1)+' · '+name+' · '+pupil+' · '+(entry.skinTone||'原生肤色')
   if(paint)b.title+=' · '+lipProfile(paint).name+'口红 '+paint.color+' · 浓度 '+paint.amount+'% · 光泽度 '+paint.gloss+'%'
   b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed',selected===j)
   viewerAction(b,()=>apply(entry));list.append(b)
  }
  const label=el('closetCurrent')
  label.title=label.textContent=selected>=0?'角色搭配簿 · 造型 '+(selected+1):'角色搭配簿 · '+n+' 套'
  const current=JSON.stringify(characterLook())
  el('resetFit').disabled=current===JSON.stringify(before)
  el('removeFit').disabled=current===JSON.stringify(characterLook({}))
  canvas.salon={dy:18,dz:1,span:158,width:137}
  canvas.edit=(canvas.edit||0)+1;canvas.bookBadge()
 }
 prev.onclick=()=>{page--;sync()};next.onclick=()=>{page++;sync()}
 return {host,sync,remove:'原生造型',clear:()=>apply({}),reset:()=>apply(before),leave(){delete canvas.salon}}
}

// Rack illustrations use the same form, colour and charm as the fitted
// piece. SVG has no shared ids, so previews can be shown side by side.
function jewelIcon(def){
 const ring=def.kind==='ring',pendant=!!def.swing
 const main=ring?'M19 23a15 17 0 1 0 30 0a15 17 0 1 0-30 0':
  'M7 15a27 10 0 1 0 54 0a27 10 0 1 0-54 0'
 const trim='#f8d490',stone='#99e0d9'
 const charms={
  bow:'<path d="M0 0L-5 11l-1-4-4 1 6-10M0 0L5 11l1-4 4 1-6-10M0 0Q-15-12-11 2Q-10 6 0 0Q14 7 12-2Q11-9 0 0"/><circle r="3" fill="#ffcb87"/>',
  rose:Array.from({length:6},(_,i)=>`<ellipse transform="rotate(${60*i})" cy="-4" rx="3.9" ry="5"/>`).join('')+'<circle fill="#fff1a1" r="3"/>',
  clasp:'<rect x="-7" y="-6" width="14" height="12" rx="4" fill="none" stroke-width="2.5"/><path d="M-8 0h9" stroke-width="2"/>',
  heart:'<path d="M0 8C-16-3-5-11 0-6C6-12 16-3 0 8Z"/>',
  star:'<path d="M0-9L2-3L9-3L4 1L6 8L0 4L-6 8L-4 1L-9-3L-2-3Z"/>',
  seal:'<path d="M-7-4L-3-7H3L7-4V4L3 7H-3L-7 4Z"/><path d="M-4 0H4M0-4V4" stroke-width="1.6"/>',
  jewel:`<path fill="${stone}" d="M-9-2L-5-7H5L9-2L0 7Z"/><path d="M-9-2H9M-4-2L0 7L4-2"/>`,
  bead:'<circle r="5"/><path d="M-2-2l3-1" stroke="#fff" stroke-width="2"/>',
  bell:'<circle r="6"/><path d="M-5 2H5M0 2V6" stroke="#542f22" stroke-width="1.4"/>',
  drop:`<path fill="${stone}" d="M0-8Q12 6 0 8Q-12 6 0-8Z"/>`
 }
 const pearl=def.form==='pearls',chain=def.form==='chain',twin=def.form==='double'
 const w=pearl?6.6:chain?3.3:twin?2.9:def.press?8.3:4.4
 const loop=`<path d="${main}" stroke="currentColor" stroke-width="${w}" ${pearl||chain?`stroke-dasharray=".4 ${pearl?7.42:4.5}"`:''}/>
 <path d="${main}" stroke="white" opacity=".49" stroke-width="1.14" transform="translate(0,-1)" ${pearl?'stroke-dasharray="1 6.82"':''}/>`
 return `<svg viewBox="0 0 68 48" aria-hidden="true" style="color:${def.tone}" fill="none" stroke-linecap="round" stroke-linejoin="round">
   <g transform="translate(0 ${ring?1:pendant?0:6})">
    ${loop}${twin?`<g transform="translate(0 6)">${loop}</g>`:''}
    ${pendant?`<path stroke="${trim}" stroke-width="1.8" d="M34 25v9"/>`:''}
    <g transform="translate(34 ${ring?8:pendant?36:twin?28:25})" fill="currentColor" stroke="${trim}" stroke-width="1">${charms[def.ornament]||''}</g>
   </g></svg>`
}
// The close-up is orthographic. Use the same slide and twist coordinates
// as the room, but fitting does not open a clasp or create floor items.
function jewelInspection(canvas,select,preview,commit){
 let held=null
 function start(e){
  const cam=canvas.jewelCamera,key=canvas.jewelSlot,system=avatar?.patient.jewels
  if(!cam||canvas.pose.full||!system?.root.visible||!system.worn.has(key))return
  const r=canvas.getBoundingClientRect(),ray=new THREE.Raycaster()
  if(!r.width||!r.height)return
  ray.setFromCamera({x:(e.clientX-r.left)*2/r.width-1,y:1-(e.clientY-r.top)*2/r.height},cam)
  const meshes=[avatar.patient.mesh]
  system.root.traverseVisible(o=>{if(o.isMesh)meshes.push(o)})
  const hit=ray.intersectObjects(meshes,false)[0]
  if(hit?.object.userData.jewel!==key)return
  const scale=(cam.top-cam.bottom)/r.height,q=cam.quaternion.clone()
  const axis=(y,z)=>{
   const v=new THREE.Vector3(0,y,z).applyQuaternion(q)
   v.y*=-1;return v
  }
  const pt=hit.point.clone();pt.y*=-1
  if(!system.begin(system.worn.get(key),pt,axis(0,-1),axis(-1,0),scale,true))return
  held={system,scale,q,offset:new THREE.Vector3(),step:new THREE.Vector3()}
  canvas.style.cursor='grabbing'
  select(jewelSlots[key])
 }
 function adjust(x,y,wheel=0){
  if(!held?.system.held?.fitting)return false
  const {system,scale,q,offset,step}=held
  offset.add(step.set(x*scale,-y*scale,0).applyQuaternion(q))
  system.move(offset,0,wheel*.004)
  preview(system.held.value)
  return true
 }
 function cancel(abort=false){
  if(!held)return
  if(held.system.held?.fitting)held.system.finish(abort)
  held=null;canvas.style.cursor=''
  commit(abort)
 }
 return {start,adjust,cancel}
}
function makeJeweler(canvas,before){
 const host=el('jewelEditor'),badge=el('closetCurrent'),remove=el('removeFit')
 const tones=['#f1c571','#cdddef','#eaa68c','#fff0d8','#df8192','#9b2f51','#765986','#375566','#498c82','#292833']
 const fingers=['食指','中指','无名指','小指','拇指']
 const tabs=(list,k)=>list.map(([id,name])=>`<button data-${k} value="${id}" aria-pressed="false">${name}</button>`).join('')
 const choices=names=>names.map((v,i)=>[i,v])
 host.innerHTML=`
  <div class="studioLine jewelKinds" role="group" aria-label="饰品部位">
   ${tabs(Object.entries(jewelKinds).map(([id,k])=>[id,k.name]),'kind')}
  </div>
  <div class="jewelRack" role="group" aria-label="款式">
   ${Object.entries(jewelStyles).map(([id,d])=>`<button data-jewel="${d.kind}" value="${id}">${jewelIcon(d)}<span>${d.name}</span></button>`).join('')}
  </div>
  <div class="studioLine jewelSide" role="group" aria-label="佩戴范围">${tabs(choices(['双侧','右侧','左侧']),'scope')}</div>
  <div class="studioLine jewelDigits" role="group" aria-label="戴戒指的手指">${tabs(choices(fingers),'digit')}</div>
  <div class="jewelOptions">
   <div class="paintWells" role="group" aria-label="饰品配色">
    ${tones.map((c,i)=>`<button style="--paint:${c}" data-dye value="${c}" aria-label="${['金色','银色','玫瑰金','象牙白','桃粉','酒红','紫罗兰','靛蓝','青瓷','黑色'][i]}"></button>`).join('')}
    <label title="自定义饰品颜色"><input type="color" id="jewelColor" aria-label="自定义饰品颜色"><span>＋</span></label>
   </div>
   <label class="studioLine"><strong>位置</strong><input id="jewelHeight" type="range" min="0" max="100"><output for="jewelHeight"></output></label>
   <label class="studioLine"><strong>转角</strong><input id="jewelTurn" type="range" min="-180" max="179"><output for="jewelTurn"></output></label>
   <label class="studioLine"><strong>松紧</strong><input id="jewelPressure" type="range" min="0" max="100"><output for="jewelPressure"></output></label>
  </div>
  <div class="jewelSummary"><span></span><button id="clearJewels">全部摘下</button></div>`
 const $=sel=>host.querySelector(sel),all=sel=>Array.from(host.querySelectorAll(sel))
 const slider=el('jewelHeight'),turn=el('jewelTurn'),tension=el('jewelPressure'),picker=el('jewelColor')
 const cards=all('[data-jewel]'),kinds=all('[data-kind]'),sides=all('[data-scope]'),digits=all('[data-digit]'),colors=all('[data-dye]')
 const initial=Object.keys(s.jewels)[0]
 let kind=jewelSlots[initial]?.kind||'thigh',scope=0,finger=jewelSlots[initial]?.f??2
 function keys(){
  const seq=jewelKinds[kind].ids
  const ids=seq.length===1||!scope?seq:[seq[scope-1]]
  return ids.map(id=>kind+id+(kind==='ring'?finger:''))
 }
 function sync(){
  const items=keys(),values=items.map(id=>s.jewels[id]),one=values.find(Boolean)
  const selected=(list,value)=>{for(const b of list)b.setAttribute('aria-pressed',String(value)===b.value)}
  const common=k=>values.every(v=>v?.[k]===one?.[k])
  const ring=kind==='ring',neck=kind==='neck'
  for(const b of kinds){
   b.toggleAttribute('data-worn',Object.keys(s.jewels).some(k=>jewelSlots[k].kind===b.value))
  }
  selected(kinds,kind);selected(sides,scope);selected(digits,finger)
  $('.jewelSide').hidden=neck;$('.jewelDigits').hidden=!ring
  for(const b of digits)b.toggleAttribute('data-worn',items.some(k=>s.jewels[k.slice(0,-1)+b.value]))
  for(const b of cards){
   b.hidden=b.dataset.jewel!==kind
   const active=values.filter(v=>v?.style===b.value).length
   const tone=active?values.find(v=>v?.style===b.value).tone:jewelStyles[b.value].tone
   b.querySelector('svg').style.color=tone
   b.setAttribute('aria-pressed',active===items.length?'true':active?'mixed':'false')
  }
  selected(colors,common('tone')?one?.tone:null)
  const target=items.find(id=>s.jewels[id])||items[0]
  if(canvas.jewelSlot!==target)Object.assign(canvas.pose,{pitch:0,roll:0,zoom:1,yaw:0})
  canvas.jewelSlot=target;canvas.edit=(canvas.edit||0)+1
  const title=jewelKinds[kind].name
  const part=neck?title:['双侧','右侧','左侧'][scope]+(ring?fingers[finger]:title)
  const text=!one?'未佩戴':!common('style')?'左右不同':jewelStyles[one.style].name
  badge.title=badge.textContent=part+' · '+text
  $('.jewelOptions').hidden=!one
  if(one){
   picker.value=one.tone;host.style.setProperty('--lacquer',one.tone)
   display(slider,one.height,'%',common('height'))
   display(turn,one.turn||0,'°',common('turn'))
   const soft=values.find(v=>jewelStyles[v?.style]?.press)
   tension.parentNode.hidden=!soft
   if(soft)display(tension,soft.pressure,'%',common('pressure'))
  }
  const total=Object.keys(s.jewels).length
  el('clearJewels').disabled=!total
  $('.jewelSummary span').textContent=total?'已佩戴 '+total+' 件 · 拖动移位，横拖旋转':'选择款式试戴，可叠戴不同部位'
  remove.disabled=!one
  el('resetFit').disabled=JSON.stringify(cleanJewels(s.jewels))===JSON.stringify(before)
  canvas.bookBadge()
 }
 function display(input,value,suffix,same=true){
  input.value=value
  input.nextElementSibling.textContent=same?value+suffix:'各异'
 }
 const drag=jewelInspection(canvas,slot=>{
  // Direct manipulation addresses just the piece under the pointer.
  scope=slot.id?jewelKinds[kind].ids.indexOf(slot.id)+1:0
  sync()
 },value=>{
  display(slider,value.height,'%')
  display(turn,value.turn||0,'°')
  canvas.edit++
 },abort=>{sync();if(!abort)save()})
 dialog.addEventListener('close',()=>drag.cancel(),{once:true})
 function edit(fn,commit=true){
  for(const key of keys()){
   const next=fn(s.jewels[key],key)
   if(next)s.jewels[key]=next
   else delete s.jewels[key]
  }
  sync();if(commit)save()
 }
 function set(field,value,commit=true){
  edit(v=>v&&jewelValue(v.style,{...v,[field]:value}),commit)
 }
 for(const b of kinds)viewerAction(b,()=>{kind=b.value;sync()})
 for(const b of sides)viewerAction(b,()=>{scope=+b.value;sync()})
 for(const b of digits)viewerAction(b,()=>{finger=+b.value;sync()})
 for(const b of cards)viewerAction(b,()=>edit((v,key)=>v?.style===b.value?v:
  jewelValue(b.value,s.floorJewels?.[key+'-'+b.value]?.value)))
 for(const b of colors)viewerAction(b,()=>set('tone',b.value))
 for(const [el,property] of [[slider,'height'],[turn,'turn'],[tension,'pressure'],[picker,'tone']]){
  const value=()=>property==='tone'?el.value:+el.value
  el.oninput=()=>set(property,value(),false)
  el.onchange=()=>set(property,value())
 }
 el('clearJewels').onclick=()=>{s.jewels={};sync();save()}
 return {host,sync,...drag,remove:'摘下所选',clear:()=>edit(()=>null),reset(){s.jewels=cleanJewels(before);sync();save()},
  leave(){drag.cancel();delete canvas.jewelSlot;delete canvas.jewelCamera}}
}
