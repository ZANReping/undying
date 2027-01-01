'use strict'

// The input chart keeps a single world-to-pixel scale on both axes.
// Expand its frustum to the edges of the screen, including the area
// behind the controls. No crop or unequal scaling of the 3D image.
function makeRoomFrame(stage,chart){
 const lens=new THREE.PerspectiveCamera()
 const frame={width:0,height:0,span:0,left:0,top:0,lens,resize,view,
  fx:x=>(frame.left+frame.span*x/627)/frame.width,
  fy:y=>(frame.top+frame.span*y/627)/frame.height,
  contains:(x,y)=>x>=frame.x0&&x<=frame.x1&&y>=frame.y0&&y<=frame.y1}
 const bounds=el('viewBounds')
 let lensDirty=true
 function resize(){
  const rect=stage.getBoundingClientRect(),w=rect.width,h=rect.height
  if(!w||!h)return
  // Only the viewport and safe-area metrics set the frustum. Moving a
  // panel (even halfway through a transition) cannot refit a pose or
  // change the camera's projection, the pointer chart or the pick ray.
  const area=bounds.getBoundingClientRect()
  const reserve=parseFloat(getComputedStyle(bounds).paddingBottom)||0,stack=reserve>0
  const edge=area.top-rect.top,low=Math.max(h*.53,area.bottom-rect.top-reserve)
  const high=stack?Math.min(edge,h*.15):Math.min(edge*.43,h*.07)
  const span=Math.round(Math.min(w*1.52,Math.max(h*.46,(low-high)*(stack?1.045:1.09))))
  const x=(w-span)/2,y=Math.round((low+high-span)*.5-5)
  if(frame.width===w&&frame.height===h&&frame.left===x&&frame.top===y&&frame.span===span)return
  lensDirty=true
  Object.assign(frame,{width:w,height:h,span,left:x,top:y,
   x0:-x*627/span,x1:(w-x)*627/span,y0:-y*627/span,y1:(h-y)*627/span})
  Object.assign(chart.style,{left:x+'px',top:y+'px',width:span+'px',height:span+'px'})
  // Bucket allocations to avoid framebuffer churn when mobile chrome
  // or the onscreen keyboard changes the height by just a few pixels.
  frame.stretch=Math.min(1.5,Math.round(Math.sqrt(Math.max(w/h,h/w))*8)/8)
  if(typeof avatar!=='undefined')avatar?.controls?.resize?.()
 }
 function view(camera){
  if(!frame.width)return camera
  const {span,left,top,width,height}=frame
  if(lensDirty||lens.near!==camera.near||lens.far!==camera.far||lens.fov!==camera.fov||lens.zoom!==camera.zoom){
   lensDirty=false
   lens.near=camera.near;lens.far=camera.far;lens.fov=camera.fov;lens.zoom=camera.zoom
   lens.setViewOffset(span,span,-left,-top,width,height)
  }
  lens.position.copy(camera.position)
  lens.quaternion.copy(camera.quaternion)
  lens.updateMatrixWorld()
  return lens
 }
 resize()
 if(typeof ResizeObserver==='function'){
  const observer=new ResizeObserver(resize)
  observer.observe(stage);observer.observe(bounds)
 }
 window.addEventListener('resize',resize)
 window.visualViewport?.addEventListener('resize',resize)
 return frame
}

// Commit the UI state synchronously. Only the widgets involved in a fold
// have moving geometry. Interruptions start at the last *visible* position,
// without rebuilding the tool atlas, stealing focus or moving the camera.
const hudFold=(()=>{
 const reduced=window.matchMedia('(prefers-reduced-motion: reduce)')
 const running=new Map()
 function stop(node){
  const job=running.get(node)
  if(!job)return
  running.delete(node)
  job.cancel()
  node.classList.remove('morphing')
 }
 function reset(){
  for(const node of running.keys())stop(node)
 }
 window.addEventListener('resize',reset)
 reduced.addEventListener?.('change',reset)
 return function fold(nodes,apply){
  if(!s.motion||s.economy||reduced.matches||el('game').inert||!Element.prototype.animate){
   reset();apply();return
  }
  const before=nodes.map(e=>e.getBoundingClientRect())
  const copy=nodes.includes(el('speech'))&&el('line')
  const textWidth=copy&&copy.offsetWidth
  for(const node of nodes)stop(node)
  apply()
  const after=nodes.map(e=>e.getBoundingClientRect())
  const width=copy&&(copy.offsetWidth||textWidth)
  const duration=before[0].height>after[0].height||before[0].width>after[0].width?255:320
  nodes.forEach((node,i)=>{
   const a=before[i],b=after[i]
   if(!a.width||!b.width||!a.height||!b.height)return
   const dx=a.left-b.left,dy=a.top-b.top,dw=a.width-b.width,dh=a.height-b.height
   if(Math.max(Math.abs(dx),Math.abs(dy),Math.abs(dw),Math.abs(dh))<.1)return
   const shelf=node.id==='rack'||node.classList.contains('rail')
   const message=node.id==='speech'&&!node.classList.contains('unconscious')
   const card=node.id==='portraitDock'||message
   let frames
   if(shelf){
    // Clip real keys at the moving edge. The rail stays flush with the
    // screen, and the rack stays centred even with one favourite.
    frames=[{width:a.width+'px',height:a.height+'px'},{width:b.width+'px',height:b.height+'px'}]
    node.classList.add('morphing')
   }else{
    // Both cards are anchored at the bottom. Keep the text column
    // stable while the glass contracts, so individual lines never wrap
    // in the middle of the transition. Recovery stays outside the clip.
    if(card&&Math.abs(dw)>.1){
     if(message)node.style.setProperty('--copyWidth',width+'px')
     node.classList.add('morphing')
     const shape=(w,h,y)=>({width:w+'px',height:h+'px',translate:'0px '+y+'px',borderRadius:Math.min(21,h/2)+'px'})
     frames=[shape(a.width,a.height,dy+dh),shape(b.width,b.height,0)]
     // On phones, round the corner of the name row before the speech
     // card grows horizontally. Reverse the same path on its way back.
     if(message&&Math.abs(dy+dh)>28&&Math.abs(dw)>80){
      frames.splice(1,0,shape(Math.min(a.width,b.width)+6,Math.min(a.height,b.height)+4,Math.min(0,dy+dh)))
     }
    }else{
     const changing=Math.abs(dw)>2
     frames=[{translate:(dx+dw/2)+'px '+(dy+dh/2)+'px',opacity:changing?.4:1},
      {translate:'0px 0px',opacity:1}]
    }
   }
   const job=node.animate(frames,{duration,easing:'cubic-bezier(.2,.82,.24,1)'})
   running.set(node,job)
   job.oncancel=job.onfinish=()=>{
    if(running.get(node)!==job)return
    running.delete(node)
    node.classList.remove('morphing')
   }
  })
 }
})()

// One real button per tool. Only its signed distance from the centre
// wraps. Focus, selected state and the original atlas ids stay unique.
function makeQuickTools(order){
 const strip=el('quickTools'),drawer=el('toolBoxPanel')
 const buttons=new Map(),edges=new Map(),reduced=window.matchMedia('(prefers-reduced-motion: reduce)')
 let items=[],cursor=0,destination=0,handle=0,drag=null,step=54,half=0,tab=-1,direction=0
 const wrap=(x,n)=>x-n*Math.floor(x/n+.5)
 function paint(){
  const n=items.length
  if(!n)return
  let focus=-1
  const nearest=Math.round(cursor)
  for(let i=0;i<n;i++){
   const id=items[i],b=buttons.get(id),offset=wrap(i-cursor,n),x=offset*step
   // At the seam a short favourites list can expose the same icon at
   // both edges. A presentation-only fragment fills the far edge until
   // the real button wraps. Never duplicate focus or selected state.
   const mirror=(offset+(offset<0?n:-n))*step
   let edge=edges.get(id)
   if(n>1&&Math.abs(mirror)<half+step*.5-.1){
    if(!edge){
     edge=document.createElement('span');edge.dataset.edge=id;edge.setAttribute('aria-hidden','true')
     edge.append(sprite(id),b.lastElementChild.cloneNode(true))
     edges.set(id,edge);strip.append(edge)
    }
    edge.hidden=false;edge.lastElementChild.hidden=b.lastElementChild.hidden
    edge.style.setProperty('--x',mirror.toFixed(2)+'px')
   }else if(edge&&!edge.hidden)edge.hidden=true
   const visible=Math.abs(x)<half+step*.5-.1
   if(b.hidden===visible)b.hidden=!visible
   if(!visible)continue
   b.style.setProperty('--x',x.toFixed(2)+'px')
   if(Math.abs(wrap(i-nearest,n))<.01)focus=items[i]
  }
  if(focus!==tab){
   if(buttons.has(tab))buttons.get(tab).tabIndex=-1
   if(buttons.has(focus))buttons.get(focus).tabIndex=0
   tab=focus
  }
 }
 function measure(){
  if(s.folded||strip.parentNode.classList.contains('morphing'))return
  const w=strip.clientWidth
  if(!w)return
  half=w/2
  const preferred=strip.clientHeight+1
  const capacity=Math.min(items.length|1,Math.max(3,Math.round((w/preferred-1)/2)*2+1))
  step=Math.min(preferred*1.17,w/capacity)
  strip.style.setProperty('--step',step+'px')
  paint()
 }
 function stop(){
  if(handle)cancelAnimationFrame(handle)
  handle=0
 }
 function slide(index,smooth=true,sign=0){
  stop()
  const n=items.length
  if(!n)return
  const from=cursor
  let dist=wrap(index-from,n)
  if(sign&&Math.abs(dist)>n/2-.001)dist=Math.abs(dist)*sign
  destination=from+dist
  if(!smooth||!s.motion||reduced.matches||Math.abs(dist)<.005||s.folded){
   cursor=destination;paint();return
  }
  const t0=performance.now(),duration=185+Math.min(220,Math.abs(dist)*48)
  function tick(t){
   const k=clamp((t-t0)/duration,0,1)
   cursor=from+dist*(1-(1-k)**4)
   paint()
   handle=k<1?requestAnimationFrame(tick):0
  }
  handle=requestAnimationFrame(tick)
 }
 function refresh(smooth=false){
  const active=s.selected
  const ids=s.pinned.length?s.pinned.slice():order.filter(unlocked)
  // Selecting from All Tools never edits a player's favourites.
  if(!ids.includes(active))ids.push(active)
  const changed=ids.join()!==items.join()
  if(changed){
   stop();drag=null;items=ids;tab=-1;edges.clear()
   strip.classList.remove('sliding')
   el('rack').style.setProperty('--slots',items.length|1)
   const nodes=[]
   for(const id of items){
    let b=buttons.get(id)
    if(!b){
     b=document.createElement('button')
     b.type='button';b.tabIndex=-1;b.dataset.quick=id
     b.setAttribute('aria-label',tools[id][0])
     b.append(sprite(id))
     const lock=document.createElement('i');lock.innerHTML=icon('lock');b.append(lock)
     buttons.set(id,b)
    }
    b.tabIndex=-1;nodes.push(b)
   }
   strip.replaceChildren(...nodes)
  }
  for(const id of items){
   const b=buttons.get(id),locked=!unlocked(id)
   b.setAttribute('aria-pressed',id===active)
   b.title=tools[id][0]+(locked?' · 在商店解锁':'')
   b.lastElementChild.hidden=!locked
  }
  if(changed)measure()
  slide(items.indexOf(active),smooth&&!changed,direction)
  direction=0
 }
 function next(d){
  if(items.length<2)return
  slide(Math.round(handle?destination:cursor)+d,true,d)
 }
 strip.addEventListener('pointerdown',e=>{
  if(e.button!==0||drag)return
  stop()
  const b=e.target.closest('[data-quick],[data-edge]')
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,last:e.clientX,time:e.timeStamp,v:0,from:cursor,b}
  strip.setPointerCapture(e.pointerId)
 })
 strip.addEventListener('pointermove',e=>{
  const d=drag
  if(!d||e.pointerId!==d.id)return
  const dx=e.clientX-d.x
  if(!d.moved&&Math.hypot(dx,e.clientY-d.y)<5)return
  if(!d.moved){strip.classList.add('sliding');d.moved=true}
  const dt=e.timeStamp-d.time
  if(dt>0){
   d.v=(dt>88?0:d.v*.45)+.55*(e.clientX-d.last)/Math.max(8,dt)
   d.last=e.clientX;d.time=e.timeStamp
  }
  if(items.length>1){cursor=d.from-dx/step;paint()}
 })
 function end(e){
  const d=drag
  if(!d||d.id!==e.pointerId)return
  drag=null
  strip.classList.remove('sliding')
  if(e.type==='pointerup'&&!d.moved&&d.b&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<8){
   direction=Math.sign(parseFloat(d.b.style.getPropertyValue('--x')))
   select(Number(d.b.dataset.quick??d.b.dataset.edge));direction=0;return
  }
  const speed=e.type==='pointerup'&&e.timeStamp-d.time<95?d.v:0
  const limit=Math.min(4,(items.length-1)*.49)
  slide(Math.round(cursor-clamp(speed*110/step,-limit,limit)),true,Math.sign(d.x-e.clientX))
 }
 for(const event of ['pointerup','lostpointercapture','pointercancel'])strip.addEventListener(event,end)
 strip.addEventListener('click',e=>{
  const b=e.target.closest('[data-quick]')
  if(!e.detail&&b)select(Number(b.dataset.quick))
 })
 let wheelTime=-Infinity,scroll=0
 strip.addEventListener('wheel',e=>{
  if(e.ctrlKey||drag)return
  e.preventDefault()
  const dx=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY
  if(!dx)return
  if(e.timeStamp-wheelTime>120||scroll*dx<0)scroll=0
  wheelTime=e.timeStamp
  scroll+=dx*(e.deltaMode?22:1)
  if(Math.abs(scroll)<Math.min(24,.4*step))return
  next(Math.sign(scroll));scroll=0
 },{passive:false})
 strip.addEventListener('keydown',e=>{
  if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return
  e.preventDefault();e.stopPropagation()
  const pos=items.indexOf(Number(e.target.closest('[data-quick]')?.dataset.quick))
  const index=e.key==='Home'?0:e.key==='End'?items.length-1:pos+(e.key==='ArrowLeft'?-1:1)
  slide(index,false)
  buttons.get(tab)?.focus({preventScroll:true})
 })
 if(typeof ResizeObserver==='function')new ResizeObserver(measure).observe(strip)
 else window.addEventListener('resize',measure)
 function open(on){
  drawer.hidden=!on;el('allTools').setAttribute('aria-expanded',on)
  if(on){
   toolbox.reveal(s.selected)
   const active=el('tools').querySelector('.tool.selected')
   active?.focus({preventScroll:true})
  }
 }
 el('allTools').onclick=()=>open(drawer.hidden)
 el('closeTools').onclick=()=>{open(false);el('allTools').focus({preventScroll:true})}
 return {refresh,measure,open}
}

// Leave the projection ruler, canvas and original pointer target in place.
// Masking the chrome must never run any fold, dismiss, save or mode handler.
function makeClearView(){
 const hide=el('hideUI'),show=el('showUI'),badge=show.querySelector('span')
 let held=false,timer,press=null
 function badgeMode(){
  if(show.hidden)return
  const view=avatar?.controls.mode
  const name=view?'视角':dragMode?'拖动':tools[s.selected][0]
  badge.innerHTML=icon(view?'view':dragMode?'move':'case')
  show.setAttribute('aria-label','恢复界面，当前'+name+'，长按切换操作模式')
 }
 function stop(){clearTimeout(timer);press=null}
 function change(clear,keyboard){
  stop()
  bay.classList.toggle('clearView',clear)
  show.hidden=!clear
  badgeMode()
  if(keyboard)(clear?show:hide).focus({preventScroll:true})
  else target.focus({preventScroll:true})
 }
 hide.onclick=e=>change(true,e.detail===0)
 show.oncontextmenu=e=>e.preventDefault()
 show.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0)return
  held=false;press=e
  show.setPointerCapture(e.pointerId)
  timer=setTimeout(()=>{
   held=true
   if(dragMode)avatar.controls.toggle(true)
   else if(avatar.controls.mode)avatar.controls.toggle(false)
   else toggleDrag(true)
   badgeMode()
  },460)
 }
 show.onpointermove=e=>{
  if(press?.pointerId===e.pointerId&&Math.hypot(e.clientX-press.clientX,e.clientY-press.clientY)>14){
   held=true;stop()
  }
 }
 show.onpointerup=show.onpointercancel=show.onlostpointercapture=e=>{
  if(press?.pointerId===e.pointerId)stop()
 }
 window.addEventListener('blur',stop)
 show.onclick=e=>{
  if(!held||!e.detail)change(false,e.detail===0)
  held=false
 }
 new MutationObserver(badgeMode).observe(el('topControls'),{subtree:true,attributes:true,attributeFilter:['aria-pressed']})
 document.addEventListener('keydown',e=>{
  if(!ready||dialog.open||e.ctrlKey||e.metaKey||e.altKey||e.target.closest?.('input,textarea,select,[contenteditable]'))return
  if(e.code==='Backquote'||(!show.hidden&&e.key==='Escape')){
   e.preventDefault();e.stopImmediatePropagation()
   if(!e.repeat)change(show.hidden,true)
  }
 },true)
 return {get active(){return !show.hidden},isKey:node=>hide.contains(node)||show.contains(node)}
}

// Rail membership belongs to the save. Store ids rather than ordinals:
// scene changes can hide the light control without losing its pin.
function makeInterface(){
 const clearView=makeClearView()
 const rails=[],note=el('pinNote'),foot=el('hudFoot')
 const title=el('toolName'),description=el('toolDetails')
 // A captured pointer can travel behind either corner. Work in screen
 // space, even with a rotated, zoomed or panned camera. Measure on grip
 // rather than walking the physics rig or reading layout every frame.
 const face=el('portraitDock'),speech=el('speech'),corners=[face,speech]
 let under=null
 target.addEventListener('pointerdown',e=>{
  if(e.isPrimary)under=corners.map(node=>node.getBoundingClientRect())
 })
 target.addEventListener('pointermove',e=>{
  if(!under||!e.isPrimary)return
  under.forEach(({left,right,top,bottom},i)=>{
   corners[i].classList.toggle('recede',e.clientY>top-14&&e.clientY<bottom+14&&e.clientX>left-14&&e.clientX<right+14)
  })
 })
 for(const type of ['pointerup','pointercancel','lostpointercapture'])target.addEventListener(type,e=>{
  if(!under||!e.isPrimary)return
  under=null
  for(const node of corners)node.classList.remove('recede')
 })
 let edit=null
 const sheets=[['poseButton','poseList'],['lightToggle','whiteLights'],['deposit','binActions'],['clean','cleanPanel']]
  .map(([id,target])=>[el(id),el(target)])
 const drawer=el('toolBoxPanel'),menu=el('allTools')
 function details(show){
  description.hidden=!show
  title.setAttribute('aria-expanded',show)
  title.title=show?'收起工具说明':'展开工具说明'
 }
 function sheet(key,panel,on){
  panel.hidden=!on;key.setAttribute('aria-expanded',on)
  if(panel.id==='whiteLights'&&!on)save()
  if(panel.id==='binActions'&&on){
   avatar.waste.updateAction()
   const message=el('binHint')
   message.textContent=!ownsKit('recycler')?'可在商店的病房升级中安装废料桶。':
    !installed('recycler')?'请先在病房升级中开启废料桶。':'暂无可投入或取回的物品。'
  }
 }
 function close(except){
  for(const [key,panel] of sheets){
   if(panel.hidden||panel.contains(except)||key.contains(except))continue
   sheet(key,panel,false)
  }
  if(!drawer.hidden&&!drawer.contains(except)&&!menu.contains(except))toolbox.quick.open(false)
  if(!description.hidden&&!description.contains(except)&&!title.contains(except))details(false)
  if(edit&&!edit.node.contains(except))editing(null)
  const work=el('workFold')
  if(work&&work.getAttribute('aria-expanded')==='true'&&!el('workbench').contains(except)&&
     except!==target)work.click()
 }
 for(const [key,panel] of sheets.slice(2)){
  key.onclick=()=>{close(key);sheet(key,panel,panel.hidden)}
  panel.querySelector('.popClose').onclick=()=>{sheet(key,panel,false);key.focus({preventScroll:true})}
 }
 title.onclick=()=>{close(title);details(description.hidden)}
 // Dismissing a menu over the scene must not use the equipped tool.
 // Keep live work controls (paint, depth, etc.) usable with the scene.
 let dismiss=false
 document.addEventListener('pointerdown',e=>{
  if(dialog.open||!ready)return
  if(clearView.active||clearView.isKey(e.target)){dismiss=false;return}
  if(e.isPrimary){
   dismiss=e.target===target&&e.button===0&&
    (!!edit||!drawer.hidden||sheets.some(([,panel])=>!panel.hidden))
   if(dismiss){e.preventDefault();e.stopPropagation()}
  }
  close(e.target)
 },true)
 // Browsers may synthesize click even for a cancelled pointerdown.
 target.addEventListener('click',e=>{
  if(dismiss&&e.detail){dismiss=false;e.preventDefault();e.stopImmediatePropagation()}
 },true)
 document.addEventListener('keydown',e=>{
  if(dialog.open)return
  if(e.key==='Escape'){
   const active=sheets.find(([,p])=>!p.hidden)
   const back=edit?.fix||active?.[0]||(!drawer.hidden?menu:!description.hidden?title:null)
   if(back||el('workFold')?.getAttribute('aria-expanded')==='true'){
    close();back?.focus({preventScroll:true});e.stopImmediatePropagation();e.preventDefault()
   }
  }
 },true)
 for(const id of ['cleanAll','cleanBlood','cleanUndo']){
  el(id).onclick=()=>{
   const eraser=avatar.workshop.eraser
   if(!eraser)return
   const text=id==='cleanAll'?eraser.clearAll():id==='cleanBlood'?eraser.clearBlood():eraser.undo()?'已撤销上次擦除。':'尚无可撤销的擦除。'
   const b=el('workClear')
   if(b)b.textContent='清除全场 · '+eraser.layers[avatar.workshop.choice(24).layer]
   say(text||'请先结束当前操作。');close()
  }
 }
 // Reserve one control on each folded side of the live name row. One
 // folded button may nudge the name off centre, but only by what it needs.
 // Read layout dimensions, never a transform half-way through an animation.
 function alignKeys(){
  const bar=el('turnPad').hidden?el('toolBar'):el('turnPad')
  const w=foot.clientWidth
  if(!w||!bar.offsetWidth)return
  const space=(w-bar.offsetWidth)/2
  const slot=bar.offsetHeight+4
  const a=s.faceFolded?slot:0,b=s.speechFolded?slot:0
  const wrap=a+b>2*space
  const shift=wrap?0:clamp(0,a-space,space-b)
  foot.classList.toggle('keysFull',wrap)
  const dx=shift+'px'
  if(foot.style.getPropertyValue('--keyShift')!==dx)foot.style.setProperty('--keyShift',dx)
 }
 if(typeof ResizeObserver==='function'){
  const sizes=new ResizeObserver(alignKeys)
  for(const e of [foot,el('turnPad'),el('toolBar')])sizes.observe(e)
 }else window.addEventListener('resize',alignKeys)
 function corner(node,id,key,name,glyph){
  const button=el(id)
  function render(){
   const closed=s[key]=s[key]===true
   node.classList.toggle('mini',closed)
   if(node===face)el('portrait').inert=el('portrait').hidden=closed
   button.setAttribute('aria-expanded',!closed)
   const label=(closed?'展开':'收起')+name
   button.setAttribute('aria-label',label);button.title=label
   button.innerHTML='<i>'+icon(closed?glyph:'minimize')+'</i>'
  }
  button.onclick=()=>{
   hudFold([face,speech,el('toolBar'),el('turnPad')],()=>{
    s[key]=!s[key]
    render();alignKeys()
   })
   save()
  }
  return render
 }
 const portrait=corner(face,'foldFace','faceFolded','角色特写','face')
 const message=corner(speech,'foldSpeech','speechFolded','弥生对话','chat')
 function editing(rail){
  edit=rail;note.hidden=!rail
  for(const r of rails)r.render()
 }
 function side(id,name){
  const node=el(id),list=el(id+'List'),keys=Array.from(list.children)
  const toggle=node.querySelector('.railToggle'),fix=node.querySelector('.fixKeys')
  const rail={node,fix,render,read}
  // Give small screens a scroll cue without taking width from the labels.
  function progress(){
   const h=list.clientHeight,total=list.scrollHeight
   const scale=total>h+1?h/total:0
   node.style.setProperty('--thumb',h*scale+'px')
   node.style.setProperty('--drift',list.scrollTop*scale+'px')
  }
  list.addEventListener('scroll',progress,{passive:true})
  if(typeof ResizeObserver==='function')new ResizeObserver(progress).observe(list)
  // White-box lighting can appear without changing the height of the rail.
  if(id==='west')new MutationObserver(progress).observe(el('lightToggle'),{attributeFilter:['hidden']})
  let data
  function read(){
   const old=s.hud[id]
   data=s.hud[id]={closed:old?.closed===true,
    pins:Array.isArray(old?.pins)?[...new Set(old.pins.filter(k=>keys.some(b=>b.id===k)))]:[]}
   render()
  }
  function render(){
   const choosing=edit===rail,open=choosing||!data.closed
   const pins=data.pins
   node.classList.toggle('choosing',choosing)
   node.classList.toggle('folded',!open)
   fix.setAttribute('aria-pressed',choosing)
   fix.querySelector('span').textContent=choosing?'完成':'固定'
   fix.title=choosing?'完成固定':'选择固定在顶部的按钮'
   fix.setAttribute('aria-label',choosing?'完成固定':'固定'+name+'侧按钮')
   fix.hidden=!open
   toggle.title=(open?'收起':'展开')+name+'侧栏'
   toggle.setAttribute('aria-expanded',open);toggle.setAttribute('aria-label',toggle.title)
   for(const button of keys){
    const saved=pins.includes(button.id)
    button.inert=!open&&!saved
    button.classList.toggle('fixedKey',saved)
    if(choosing)button.setAttribute('aria-pressed',saved)
    else button.removeAttribute('aria-pressed')
   }
   const sorted=pins.map(el).concat(keys.filter(b=>!pins.includes(b.id)))
   sorted.forEach((b,i)=>{if(list.children[i]!==b)list.insertBefore(b,list.children[i])})
   list.scrollTop=0;progress()
  }
  toggle.onclick=()=>{
   const closing=edit===rail||!data.closed
   hudFold([node],()=>{
    data.closed=closing
    editing(null)
   })
   save()
  }
  fix.onclick=()=>{close(fix);editing(edit===rail?null:rail)}
  // Intercept the touch release handlers as well as normal clicks.
  // While pinning, selecting a scene action must have no side effects.
  for(const type of ['pointerdown','pointerup','pointercancel']){
   list.addEventListener(type,e=>{if(edit===rail)e.stopImmediatePropagation()},true)
  }
  list.addEventListener('click',e=>{
   const b=e.target.closest('button')
   if(!b)return
   if(edit!==rail){close(b);return}
   e.stopImmediatePropagation();e.preventDefault()
   const n=data.pins.indexOf(b.id)
   if(n<0)data.pins.push(b.id)
   else data.pins.splice(n,1)
   render();b.focus({preventScroll:true});save()
  },true)
  return rail
 }
 rails.push(side('west','左'),side('east','右'))
 function restore(){
  if(!s.hud||typeof s.hud!=='object'||Array.isArray(s.hud))s.hud={}
  for(const rail of rails)rail.read()
  portrait();message();alignKeys()
  close()
 }
 function screen(){
  const on=!!document.fullscreenElement,key=el('full')
  key.title=on?'退出全屏':'全屏'
  key.setAttribute('aria-label',key.title)
  key.setAttribute('aria-pressed',on)
  key.innerHTML='<i>'+icon(on?'minimize':'full')+'</i>'
  roomFrame.resize()
 }
 document.addEventListener('fullscreenchange',screen)
 return {close,restore,clearView}
}
