// The wardrobe and in-room tools share both models and persisted settings.
// Only the turntable, temporary fitting and camera framing live on the canvas.
function makeManicure(canvas,before=s.lacquer){
 if(!s.lacquer)readLacquer()
 const host=el('nailEditor'),badge=el('closetCurrent')
 const tabs=(names,group,start=0)=>names.map((n,i)=>`<button type="button" value="${i+start}" data-field="${group}">${n}</button>`).join('')
 const palette=['蔷薇','珊瑚','蜜桃','杏仁','粉霞','丁香','紫罗兰','雾蓝','松石','薄荷','琥珀','烟梅','酒红','墨黑','珍珠']
 host.innerHTML=`
  <div class="nailTargets"><div role="group" aria-label="美甲部位">${tabs(['手指甲','脚趾甲'],'part')}</div>
    <div role="group" aria-label="美甲范围" id="paintSides">${tabs(['双手','右手','左手'],'side')}</div></div>
  <div class="enamels" role="group" aria-label="美甲类型">${tabs(nailFinishes.map((name,i)=>'<i class="coat'+i+'"></i>'+name),'finish')}</div>
  <div class="paintWells" role="group" aria-label="指甲油配色">
    ${nailColors.map((c,i)=>`<button value="${c}" data-field="color" style="--paint:${c}" aria-label="${palette[i]}" title="${palette[i]}"></button>`).join('')}
    <label title="自定义甲油颜色"><input type="color" id="polishColor" aria-label="自定义甲油颜色"><span>＋</span></label>
  </div>
  <div class="studioLine" role="group" aria-label="甲型"><strong>甲型</strong>${tabs(nailShapes,'shape')}</div>
  <label class="studioLine"><strong>长度</strong><input type="range" id="nailLength" min="0" max="100" aria-label="甲片长度"><output for="nailLength"></output></label>
  <div class="studioLine fingerFocus" role="group" aria-label="特写位置"><strong>特写</strong>${tabs(['全部','食','中','无名','小','拇'],'finger',-1)}</div>`
 let foot=0,side=0,finger=-1
 const buttons=[...host.querySelectorAll('button')],target=el('paintSides').children
 const focus=host.querySelectorAll('[data-field=finger]')
 const slider=el('nailLength'),picker=el('polishColor')
 const ids=()=>foot?(side?[4+side]:[5,6]):(side?[side]:[1,2])
 const selected=()=>s.lacquer[ids()[0]]
 function sync(){
  const group=ids(),design=selected()
  Object.assign(canvas,{previewId:group[0],finger})
  for(const b of buttons){
   const field=b.dataset.field
   const v=field==='side'?side:field==='part'?foot:field==='finger'?finger:design[field]
   const mixed=group.length>1&&s.lacquer[group[0]][field]!==s.lacquer[group[1]][field]
   b.setAttribute('aria-pressed',!mixed&&String(v)===b.value)
  }
  const parts=foot?['双脚','右脚','左脚']:['双手','右手','左手']
  const names=foot?['全部','拇','二','三','四','小']:['全部','食','中','无名','小','拇']
  Array.from(target).forEach((b,i)=>b.textContent=parts[i])
  focus.forEach((b,i)=>b.textContent=names[i])
  slider.value=design.length;slider.nextElementSibling.textContent=slider.value
  slider.title=foot?'趾甲长度':'指甲长度'
  picker.value=design.color;host.style.setProperty('--lacquer',design.color)
  badge.textContent=parts[side]+' · '+nailFinishes[design.finish]+' · '+nailShapes[design.shape]+(side?'':' · 联动')
  badge.title=badge.textContent
  el('resetFit').disabled=group.every(i=>JSON.stringify(s.lacquer[i])===JSON.stringify(before[i]))
  canvas.edit=(canvas.edit||0)+1
  canvas.bookBadge?.()
 }
 function apply(change){
  for(const i of ids())s.lacquer[i]=cleanLacquer(change(s.lacquer[i],i))
  sync();save()
 }
 function set(key,value){
  if(key==='part'||key==='side'||key==='finger'){
   if(key==='part'){foot=+value;finger=-1}
   if(key==='side')side=+value
   if(key==='finger')finger=+value
   if(canvas.pose.full)el('dressFrame').click()
   Object.assign(canvas.pose,{yaw:0,pitch:0,roll:0,zoom:1})
   sync()
  }else if(key==='color')apply(d=>({...d,color:value,finish:d.finish||1}))
  else apply(d=>({...d,[key]:+value}))
 }
 for(const b of buttons)viewerAction(b,()=>set(b.dataset.field,b.value))
 slider.oninput=()=>set('length',slider.value)
 picker.oninput=()=>set('color',picker.value)
 before={...(before||s.lacquer)}
 return {host,sync,reset:()=>apply((d,i)=>before[i]),clear:()=>apply(()=>cleanLacquer()),remove:'恢复原甲'}
}

// Frame the current posed nail bed, including flipped or flexed digits.
// The camera basis lives in Three's Y-up space, unlike the scan.
function nailPortrait(T,patient,canvas,aspect){
 const batch=patient.nails.batches.find(b=>b.id===canvas.previewId)
 if(!batch?.mesh.visible)return null
 const mask=rig[batch.id]?.limits,hand=batch.id<3
 const visible=batch.records.filter(r=>!mask?.[r.f])
 const single=visible.find(r=>r.f===canvas.finger)
 const rows=single?[single]:visible
 if(!rows.length)return null
 const normal=new T.Vector3(),axis=new T.Vector3(),center=new T.Vector3()
 for(const r of rows){
  center.add(r.center)
  if(!hand||single||r.f!==4){
   normal.add(r.normal)
   axis.add(r.axis.clone().normalize())
  }
 }
 center.divideScalar(rows.length)
 normal.y*=-1;axis.y*=-1;normal.normalize()
 const tangent=axis.clone().cross(normal).normalize()
 if(!tangent.lengthSq())return null
 axis.crossVectors(normal,tangent)
 const basis=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(tangent,axis,normal))
 const design=s.lacquer[batch.id]
 if(single)center.addScaledVector(single.axis,design.length*(hand?.009:.005))
 // The label strip and rotation control occupy the outside of the studio.
 const span=single?Math.max(9,9/aspect)*Math.max(.92,single.axis.length()*.42):
  hand?Math.max(34,33/aspect):Math.max(24,32/aspect)
 return {basis,center:[center.x,center.y,center.z,span],id:batch.id}
}


// Small vector silhouettes keep the picker light on mobile. The turntable
// always shows the actual assembled mesh, including unowned fittings.
function headIcon(id){
 const paths={
  beret:'<path fill="#7e2d47" d="M9 32 46 26 51 32 14 40Z"/><path fill="#c04f67" d="M5 31C-1 17 17 9 35 7S61 14 57 21S10 41 5 31Z"/><path d="M24 10 21 6M13 26Q17 14 34 10" stroke="#ee93a0"/><circle fill="#ffd488" cx="17" cy="27" r="4"/>',
  beanie:'<path fill="#d57878" d="M11 34Q10 10 30 8T51 34Z"/><circle fill="#ffe4d1" cx="32" cy="7" r="6"/><path stroke="#ffb09a" d="M17 27Q20 13 26 12M24 27 28 13M33 27 33 12M40 26 36 13"/><rect fill="#fbe1c9" x="8" y="26" width="45" height="12" rx="4"/><path stroke="#ad6262" d="M10 34H50M39 30h6"/>',
  cloud:'<path fill="var(--cap-band)" stroke="var(--cap-seam)" d="M10 23Q25 16 53 29L52 35Q33 31 10 30Z"/><path fill="var(--cap-felt)" d="M9 26C1 23 6 12 12 9Q25 2 37 7C48 9 59 21 54 31Q36 23 9 26Z"/><path fill="var(--cap-bill)" stroke="var(--cap-edge)" d="M10 28Q21 25 42 31Q33 41 21 36Q14 32 2 34Q3 31 10 28Z"/><path stroke="var(--cap-seam)" d="M31 6Q18 10 15 24M33 6Q38 11 35 26M34 6Q50 14 49 28"/><path stroke="var(--cap-tip)" stroke-width="1.2" d="M11 26Q30 23 52 31M42 27v6m3-5v6"/><ellipse fill="var(--cap-seam)" cx="32" cy="6" rx="3" ry="1.6"/>',
  naval:'<path fill="#f9eeeb" d="M11 26C-9 8 15 5 30 5S70 9 49 26Z"/><path fill="#252c49" d="M10 21Q30 18 50 21V31Q29 47 10 31Z"/><path stroke="#f7cc83" d="M10 24Q32 33 50 24M14 32Q30 42 46 32"/><circle fill="#283347" stroke="#c99a58" cx="30" cy="18" r="8"/><path stroke="#ffce79" d="M30 13V22M26 18Q30 26 34 18M28 15H32"/>',
  ears:'<path d="M12 33Q31 6 49 33" stroke="#b08799" stroke-width="3"/><path fill="#24263c" stroke="#a5a3bd" d="M8 33Q4 8 13 4Q24 8 28 21ZM52 33Q56 8 47 4Q36 8 32 21Z"/><path fill="#eb9bac" d="M13 27Q10 18 15 11L23 21ZM47 27Q50 18 45 11L37 21Z"/>',
  headphones:'<path d="M10 28V21C10 -4 50 -4 50 21V28" stroke="#d2945e" stroke-width="5"/><path d="M10 22A20 19 0 1 1 50 22" stroke="#38394b" stroke-width="4"/><g fill="#232537" stroke="#807789"><rect x="11" y="21" width="9" height="19" rx="4"/><rect x="40" y="21" width="9" height="19" rx="4"/></g><g stroke="#f3b678" fill="#ffe9d2"><rect x="5" y="22" width="8" height="16" rx="4"/><rect x="47" y="22" width="8" height="16" rx="4"/></g><path stroke="#c58c5a" d="M9 26V34M51 26V34"/>',
  ribbon:'<path fill="#b53d57" d="M29 21 20 41 16 36 12 37 25 18ZM31 21 40 41 44 36 48 37 35 18Z"/><path fill="#ea7882" stroke="#ffbdac" d="M29 17Q5-2 8 18T30 21Q54 39 52 18T31 17Z"/><circle fill="#ffdba7" cx="30" cy="19" r="5"/>',
  camellia:Array.from({length:6},(_,i)=>`<ellipse fill="#e3717b" stroke="#ffbaab" cx="30" cy="11" rx="7.5" ry="9.5" transform="rotate(${60*i} 30 21)"/>`).join('')+'<circle fill="#ffe8b2" cx="30" cy="21" r="7"/>',
  crescent:'<path fill="#f1c167" d="M33 3C3 0 5 42 35 32C11 30 18 3 33 3Z"/><path fill="#ffde97" d="m38 6 3 9 9 2-8 5v9l-6-6-9 2 4-8-5-8 9 2Z"/>',
  crosspin:'<path stroke-width="5" stroke="#e2ae65" d="M11 32 50 11"/><path stroke="#ffeed9" stroke-width="5" d="M11 11 50 32"/>',
  pearls:Array.from({length:14},(_,i)=>`<circle cx="${9+i%7*7}" cy="${i<7?16:25}" r="${i<7?3.45:4.38}" fill="${i===10?'#ffc5c1':'#fbe9da'}" stroke="#ae8e70"/>`).join(''),
  butterfly:'<path fill="#bc97e4" stroke="#fbd795" d="M30 19Q2-12 7 12Q8 22 18 24Q12 28 17 34Q23 37 30 24Q37 37 43 34Q48 28 42 24Q52 22 53 12Q58-12 30 19Z"/><path stroke="#ffd191" d="M30 16V28M12 10 30 22 48 10"/>',
  gauze:'<path d="M9 20L3 34L9 31L13 35L16 20M13 22L21 36L22 32L28 31L18 17" fill="#cec8c7"/><path d="M4 13Q27 7 56 13L54 30Q27 25 6 30Z" fill="#f5f3ed" stroke="#b8b4bd"/><path d="M6 15Q27 10 54 15M7 28Q27 23 53 28" fill="none" stroke="#b7aa9e" stroke-width=".9" stroke-dasharray="1.5 1"/>',
  blindfold:'<path d="M13 20Q5 23 3 36L9 32L13 36L17 21M14 21Q18 31 25 36L24 31L28 30L18 19" fill="#625c78"/><path d="M5 13Q26 7 55 14L54 29Q27 22 6 28Z" fill="#262438" stroke="#a29bb1"/><path d="M8 16Q27 11 51 17M9 25Q28 20 51 25" stroke="#625d72"/><path d="M6 16Q16 15 13 25L8 26Z" fill="#49435e"/>',
  round:'<g stroke="#e9bd87" fill="#9ad1fb2b" stroke-width="2.3"><circle cx="16" cy="22" r="11.4"/><circle cx="44" cy="22" r="11.4"/><path d="M28 21Q30 18 32 21M4 19 1 18M56 19 59 18"/></g>'
 }
 const black=id==='black'
 const spec=`<path stroke="${black?'#10111c':'#e4bd89'}" fill="${black?'#ced9e630':'#352b42'}" stroke-width="${black?4:2}" d="M3 14Q12 12 27 15L25 26Q23 34 10 31Q4 30 3 14ZM57 14Q48 12 33 15L35 26Q37 34 50 31Q56 30 57 14ZM27 19Q30 17 33 19"/><path stroke="#f9dfcb" d="M6 16h3M51 16h3"/>`
 return `<svg viewBox="0 0 60 43" aria-hidden="true" fill="none" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${paths[id]||spec}</svg>`
}

function makeMillinery(canvas,original){
 const host=el('headEditor'),state=s.headwear
 const before=original||{cloudTone:state.cloudTone,mounts:{...state.mounts},worn:state.worn.slice(),dropped:{...state.dropped},band:state.band}
 const editor=el('closetCurrent')
 const hex=c=>'#'+c.toString(16).padStart(6,'0')
 const slots={hat:'帽子',extra:'饰品',eyes:'眼镜'}
 host.innerHTML=`
  <div class="studioLine" role="group" aria-label="头饰类型">
   ${Object.entries(slots).map(([id,title])=>`<button data-hats="${id}">${title}${id==='extra'?'<small>可叠戴</small>':''}</button>`).join('')}
   <span class="hatGold"><i>${icon('coin')}</i><b id="hatBalance"></b></span>
  </div>
  <div class="headCards" role="group" aria-label="选择头饰">
   ${headItems.map(id=>`<button value="${id}" data-slot="${headCatalog[id][2]}" aria-label="${headCatalog[id][0]}">${headIcon(id)}<span>${headCatalog[id][0]}</span><small></small></button>`).join('')}
  </div>
  <div id="capStyles" hidden role="group" aria-label="云朵帽配色">
   ${bakerStyles.map(([name,wool,,,peak],i)=>`<button data-cap-style="${i}" style="--felt:${hex(wool)};--peak:${hex(peak)}"><i></i>${name}</button>`).join('')}
  </div>
  <div id="hatStatus">
   <span id="hatHint"></span><button id="cancelHead" hidden>取消</button><button id="buyHead" hidden></button>
  </div>
  <div id="hatMount" hidden>${[['x','左右'],['y','高低'],['roll','旋转']].map(([k,label])=>`
   <label class="studioLine"><strong>${label}</strong><input id="hat-${k}" type="range" step="1" aria-label="头饰${label}位置"><output for="hat-${k}"></output></label>`).join('')}
   <button id="straightenHat" title="重置当前头饰的位置">回正</button>
  </div>
  <span id="hatHelp">在场景中用「拖动」移动头饰，拉远可摘下。</span>`
 const tabs=host.querySelectorAll('[data-hats]'),cards=host.querySelectorAll('.headCards button')
 const cancel=el('cancelHead'),buy=el('buyHead'),sliders=el('hatMount')
 const fields=['x','y','roll'],status=el('hatHint')
 const options=el('capStyles'),chip=host.querySelector('.headCards [value=cloud]')
 let draft=bakerIndex(state.cloudTone)
 function palette(on,pending){
  options.hidden=!on
  const key=on&&pending?draft:bakerIndex(state.cloudTone)
  canvas.cloudPreview=on&&pending?key:null
  const colors=bakerStyles[key]
  if(chip.dataset.tone!==String(key)){
   chip.dataset.tone=key
   for(const [i,id] of ['felt','seam','band','bill','edge','tip'].entries())chip.style.setProperty('--cap-'+id,hex(colors[i+1]))
   chip.title='云朵帽 · '+colors[0]
   for(const b of options.children)b.setAttribute('aria-pressed',Number(b.dataset.capStyle)===key)
  }
 }
 let selected=state.worn.at(-1)||null,slot=headCatalog[selected]?.[2]||'hat'
 const own=id=>state.owned.includes(id),wearing=id=>state.worn.includes(id)
 const pinned=()=>selected&&!own(selected)
 const current=()=>state.worn.filter(k=>headCatalog[k][2]===slot)
 function sync(){
  const pending=!!pinned(),active=selected&&wearing(selected)
  const [title,cost]=headCatalog[selected]||[]
  canvas.headPreview=pending?selected:null
  palette(selected==='cloud',pending)
  canvas.edit=(canvas.edit||0)+1
  canvas.bookBadge?.(pending)
  el('hatBalance').textContent=money(s.coins)
  el('resetFit').disabled=!pending&&before.cloudTone===state.cloudTone&&JSON.stringify(state.worn)===JSON.stringify(before.worn)&&!state.worn.some(k=>JSON.stringify(state.mounts[k])!==JSON.stringify(before.mounts[k]))
  el('removeFit').disabled=!state.worn.length&&!pending
  editor.textContent=pending?'试戴 · '+title:state.worn.map(k=>headCatalog[k][0]).join(' · ')||'未佩戴头饰'
  editor.title=editor.textContent
  for(const b of tabs)b.setAttribute('aria-pressed',b.dataset.hats===slot)
  for(const b of cards){
   const id=b.value,on=wearing(id)
   b.hidden=b.dataset.slot!==slot
   if(b.hidden)continue
   b.setAttribute('aria-pressed',on)
   b.classList.toggle('chosen',id===selected)
   b.querySelector('small').textContent=on?'✓ 已佩戴':own(id)?'可佩戴':'◉ '+headCatalog[id][1]
  }
  sliders.hidden=!active
  cancel.hidden=!pending;buy.hidden=!pending&&!active
  if(pending){
   status.textContent=title+' · 试戴'
   buy.disabled=s.coins<cost
   buy.textContent=buy.disabled?'还差 '+money(cost-s.coins):'购买并戴上'
   buy.title='花费 '+cost+' 金币购买'+title
   el('hatHelp').textContent=eyeWrap(selected)?'购买一次即可解锁黑布和白棉两款。':'试戴不会扣款。购买后可调整位置，摘下后可从衣橱戴回。'
  }else if(active){
   status.textContent=title+' · 调整位置'
   buy.textContent='摘下';buy.disabled=false;buy.title='摘下'+title
   const clip=clipItem(selected),adj=state.mounts[selected]
   const low=headPosition(selected,{x:-500,y:-500,roll:-500}),high=headPosition(selected,{x:500,y:500,roll:500})
   for(const key of fields){
    const input=el('hat-'+key)
    input.min=low[key];input.max=high[key];input.value=Math.round(adj[key])
    input.nextElementSibling.textContent=Math.round(adj[key])+(key==='roll'||clip&&key==='x'?'°':'')
   }
   el('hatHelp').textContent=selected==='headphones'?'调节高低可伸缩头梁。叠戴时，头梁贴着头发收在帽子内。':clip?'拖动发卡或用滑块调整位置。场景中拉远可摘下。':'拖动头饰可移位，空白处转镜。场景中拉远可摘下。'
  }else{
   status.textContent=slot==='extra'?'耳机、猫耳和发卡可以叠戴。':'点击款式试戴或换上。'
   el('hatHelp').textContent='已购买的头饰可在场景中拖动。轻拖移位，拉远摘下。'
  }
  if(selected==='cloud'){
   status.textContent=title+' · '+bakerStyles[pending?draft:bakerIndex(state.cloudTone)][0]
   el('hatHelp').textContent=pending?'一次购买包含四款配色。试戴不扣金币。':'可随时切换四款配色。轻拖调整帽子，拉远可摘下。'
  }
  host.dataset.slot=slot
 }
 function change(id,on){
  state.worn=wearHead(state.worn,id,on)
  if(on){state.mounts[id]??=headPosition(id);delete state.dropped[id]}
  selected=on?id:current().at(-1)
  avatar.headwear.sync()
  sync();save()
 }
 function place(next){
  state.mounts[selected]=headPosition(selected,next)
  sync();save()
 }
 for(const tab of tabs)viewerAction(tab,()=>{
  slot=tab.dataset.hats;selected=current().at(-1);sync()
 })
 for(const b of cards)viewerAction(b,()=>{
  const id=b.value
  if(!own(id)){
   selected=selected===id?current().at(-1):id
   sync()
  }else if(wearing(id)&&selected!==id){selected=id;sync()}
  else change(id,!wearing(id))
 })
 for(const b of options.children)viewerAction(b,()=>{
  if(selected!=='cloud')return
  draft=bakerIndex(Number(b.dataset.capStyle))
  if(wearing('cloud')){state.cloudTone=draft;avatar.headwear.sync();save()}
  sync()
 })
 viewerAction(cancel,()=>{draft=bakerIndex(state.cloudTone);selected=current().at(-1);sync()})
 viewerAction(buy,()=>{
  if(!selected)return
  if(own(selected)){change(selected,false);return}
  const [name,cost]=headCatalog[selected]
  if(!(s.coins>=cost))return
  if(selected==='cloud')state.cloudTone=draft
  s.coins-=cost
  for(const id of eyeWrap(selected)?headItems.filter(eyeWrap):[selected]){
   if(!own(id))state.owned.push(id)
   state.mounts[id]??=headPosition(id)
  }
  hud();sfx(-1);log('解锁'+name,'−'+cost+' 金币')
  change(selected,true)
 })
 for(const k of fields)el('hat-'+k).oninput=e=>{
  if(wearing(selected))place({...state.mounts[selected],[k]:+e.target.value})
 }
 viewerAction(el('straightenHat'),()=>place({}))
 function reset(){
  const mounts={...before.mounts}
  for(const id of state.owned)mounts[id]??=headPosition(id)
  draft=bakerIndex(before.cloudTone)
  Object.assign(state,{cloudTone:draft,mounts,worn:before.worn.slice(),dropped:{...before.dropped},band:before.band})
  avatar.headwear.restore()
  selected=current().at(-1)
  sync();save()
 }
 function clear(){
  state.worn=[];selected=null;sync();save()
 }
 let held=null
 function start(e){
  if(canvas.pose.full||!canvas.hatCamera||pinned()||!state.worn.length)return
  const rect=canvas.getBoundingClientRect(),ray=new THREE.Raycaster(),cam=canvas.hatCamera
  ray.setFromCamera({x:(e.clientX-rect.left)*2/rect.width-1,y:1-(e.clientY-rect.top)*2/rect.height},cam)
  const hit=ray.intersectObjects([avatar.patient.mesh,...state.worn.map(id=>avatar.headwear.get(id).root)],true)[0]
  const id=hit?.object.userData.millinery
  if(!id)return
  selected=id;slot=headCatalog[id][2]
  held={scale:(cam.top-cam.bottom)/rect.height,move:new THREE.Vector3(),q:cam.quaternion.clone()}
  avatar.headwear.begin(avatar.headwear.get(id),new THREE.Vector3(hit.point.x,-hit.point.y,hit.point.z))
  canvas.style.cursor='grabbing';sync()
 }
 function adjust(dx,dy,dz){
  if(!held||!avatar.headwear.held)return false
  held.move.add(new THREE.Vector3(dx*held.scale,-dy*held.scale,0).applyQuaternion(held.q))
  avatar.headwear.move(held.move,0,(dz||0)*.003,true)
  state.mounts[selected]=avatar.headwear.held.adj
  sync();return true
 }
 function cancelDrag(){
  if(!held)return
  avatar.headwear.finish();held=null
  canvas.style.cursor='';save()
 }
 dialog.addEventListener('close',cancelDrag,{once:true})
 function leave(){cancelDrag();selected=current().at(-1);canvas.headPreview=null;canvas.cloudPreview=null}
 return {host,sync,leave,start,adjust,cancel:cancelDrag,reset,clear,remove:'摘下全部'}
}

