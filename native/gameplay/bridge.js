// Each view takes a snapshot before model.js restores the temporary dress,
// visibility mask and camera. A preview never advances the world simulation.
class SceneOutput{
 constructor(){
  if(typeof globalThis.createNativeRenderer==='function'){
   const budget=sampleController(nativeTouch)
   let count=budget(s)
   const renderer=globalThis.createNativeRenderer({antialias:true,alpha:true,stencil:true,
    preserveDrawingBuffer:true,powerPreference:s.economy?'low-power':'default',
    sampleBudget:()=>count})
   renderer.updateSamples=(interval,active,gpu)=>{
    if(renderer.softwareRaster)return
    const next=budget(s,interval,active,gpu)
    if(count===next)return
    count=next
    renderer.refreshSamples()
   }
   const render=renderer.render.bind(renderer),v=new THREE.Vector4()
   renderer.render=(scene,camera,id='figure')=>{
    renderer.getViewport(v)
    const pass=id==='figure'?'world':id==='face'?'portrait':'studio'
    globalThis.__beginPass(pass,v.z,v.w,v.x,v.y)
    render(scene,camera)
    globalThis.__present(pass,v.z,v.w,id,!!s.pixel,v.x,v.y)
   }
   return renderer
  }
  this.capabilities={isWebGL2:true}
  this.shadowMap={};this.info={render:{frame:0}}
  this.domElement={};this.viewport=new THREE.Vector4()
  this.clippingPlanes=[]
 }
 setSize(width,height){Object.assign(this.domElement,{width,height})}
 setClearColor(){}
 setScissor(){}
 setScissorTest(){}
 setViewport(...args){this.viewport.set(...args)}
 getViewport(dst){return dst.copy(this.viewport)}
 getContext(){
  return {getContextAttributes:()=>({stencil:true}),
   readPixels:(x,y,w,h,fmt,kind,col)=>{
    const v=this.viewport
    col.set(globalThis.__readPixel?.((x-v.x+.5)/v.z,1-(y-v.y+.5)/v.w)||[0,0,0])
    col[3]=255
   }}
 }
 render(scene,camera,id='figure'){
  scene.updateMatrixWorld()
  camera.updateMatrixWorld()
  this.info.render.frame++
  const body=avatar.patient.mesh
  if(body.visible)body.onBeforeRender(this,scene,camera,body.geometry,body.material,null)
  const pass=id==='figure'?'world':id==='face'?'portrait':'studio'
  globalThis.submitScene(scene,camera,pass,{id,width:this.viewport.z,height:this.viewport.w,
   clippingPlanes:this.clippingPlanes,pixel:s.pixel,quality:s.quality})
  this.shadowMap.needsUpdate=false
 }
}
const activeTouches=new Set()
function handleInput(data){
 const {type,id,uid,index,pointerId=1}=data
 if(type==='resize'){
  if(data.width>0&&data.height>0){nativeWidth=data.width;nativeHeight=data.height}
  if(Number.isFinite(data.density)&&data.density>0)window.devicePixelRatio=devicePixelRatio=Math.max(.5,Math.min(6,data.density))
  viewInsets=data.insets||null
  dispatch(window,{type});return
 }
 if(type==='fullscreen'){
  document.fullscreenElement=data.value?document.documentElement:null
  dispatch(document,{type:'fullscreenchange'});return
 }
 if(type==='saveStatus'){canSave=!!data.value;return}
 if(type==='visibility'||type==='blur'||type==='focus'){
  document.hidden=type==='visibility'?!!data.hidden:type==='blur'
  if(document.hidden){activeTouches.clear();captures.clear();dispatch(window,{type:'blur'})}
  dispatch(document,{type:'visibilitychange'});return
 }
 if(type==='keydown'||type==='keyup'){
  if(dialog.open&&type==='keydown'&&data.code==='Escape'){dialog.close();return}
  dispatch(dialog.open?(el(id)||dialog):target,{key:'',code:'',...data});return
 }
 if(type==='close'){dialog.close();return}
 if(type==='tool'||type==='pin'){
  const row=toolbox.slots[index]
  if(row&&!dialog.open)handleInput({type:'click',uid:(type==='tool'?row.b:row.pin).uid})
  return
 }
 const control=uid?widgets.get(uid):id?el(id):target
 const node=type.startsWith('pointer')?captures.get(pointerId)||control:control
 if(!node||node.disabled||dialog.open&&!dialog.contains(node))return
 if(data.rect&&node!==target)node.rect=data.rect
 if(type==='rect')return
 if(type==='change'||type==='input'){
  if(data.value!=null)node.value=data.value
  if(data.checked!=null)node.checked=!!data.checked
  if(type==='change'&&node.oninput&&!node.onchange)dispatch(node,{type:'input'})
  dispatch(node,{type});return
 }
 if(type==='click'){
  if(node.type==='checkbox'){
   node.checked=!node.checked;dispatch(node,{type:'change'});return
  }
  if(node!==el('showUI'))dispatch(node,{type:'pointerdown',pointerType:'mouse',pointerId:-1,isPrimary:true,button:0})
  dispatch(node,{type:'click',pointerType:'mouse',detail:1})
  return
 }
 if(type==='pointerdown')activeTouches.add(pointerId)
 const evt={button:0,buttons:type==='pointerup'?0:1,pointerType:nativeTouch?'touch':'mouse',pointerId,
  isPrimary:!activeTouches.size||activeTouches.values().next().value===pointerId,deltaMode:0,
  clientX:data.x,clientY:data.y,pressure:.5,...data}
 dispatch(node,evt)
 if(type==='pointerup'||type==='pointercancel'){activeTouches.delete(pointerId);captures.delete(pointerId)}
}
function controlState(w){
 const item={tag:w.tag,uid:w.uid}
 if(w.tag==='text')return {tag:'text',text:w.textContent}
 if(w.svg)return {tag:'svg',svg:w.svg}
 if(w.id)item.id=w.id
 if(w.className)item.cls=w.className
 if(w.onclick)item.click=true
 for(const k of ['checked','disabled','hidden','title','type','width','height','src','alt','label']){
  if(w[k])item[k]=w[k]
 }
 for(const k of ['value','min','max','step'])if(w[k]!=null&&w[k]!=='')item[k]=String(w[k])
 if(w.tag==='option'||w.tag==='select')item.value=w.value
 if(w.dataset.sprite!=null)item.sprite=+w.dataset.sprite
 if(Object.keys(w.dataset).length)item.data=w.dataset
 if(Object.keys(w.style).length)item.style=w.style
 for(const key of ['pressed','expanded']){
  const a=w.attrs['aria-'+key]
  if(a!=null)item[key]=a==='true'
 }
 if(w.attrs['aria-label'])item.label=w.attrs['aria-label']
 if(!w.hidden&&w._nodes.length&&w.id!=='toolBoxPanel'){
  if(w.tag==='select'){
   item.children=w.querySelectorAll('option').map(option=>{
    const opt=controlState(option),category=option.parentNode.label
    if(category)opt.text=category+' · '+opt.text
    return opt
   })
  }else if(w._nodes.every(n=>n.tag==='text'))item.text=w.textContent
  else item.children=w._nodes.map(controlState)
 }
 return item
}
const hudIds=('west east topControls showUI pinNote poseList binActions cleanPanel whiteLights lidTape bladeSetup toolProgress turnPad workbench pinchMode bladeDepth toolBoxPanel pinFilter toolDetails toolName inspectTool resumeTool recover sell reticle gripLine bladePin brushGuide float frameMeter').split(' ')
// Keep the full snapshot API for tools. Only the persistent Godot HUD reads
// patches. Serialized comparisons also catch in-place style/dataset changes.
const sent=new Map()
function changed(key,value){
 const json=JSON.stringify(value)
 if(sent.get(key)===json)return undefined
 sent.set(key,json)
 return value
}
function snapshot(patch=false){
 const {width,height,left,top,span,x0,x1,y0,y1}=roomFrame
 const ui={}
 for(const id of hudIds){
  const node=el(id)
  if(node){
   const item=controlState(node)
   ui[id]=patch?changed(id,item):item
  }else if(patch&&sent.delete(id))ui[id]=null
 }
 const available=tools.map(([name,kind,desc,,,,,price],id)=>({id,name,kind,desc,price,locked:!unlocked(id)}))
 const menu=dialog.open?controlState(panel):undefined
 if(patch&&!dialog.open)sent.delete('$panel')
 const {pain,mind,health,coins,power,selected,pinned,folded,faceFolded,speechFolded,sound,quality,motion,detail,pixel,showPerf,economy,fastFrames}=s
 return JSON.stringify({pain,mind,health,coins,power,selected,pinned,folded,faceFolded,speechFolded,sound,quality,motion,detail,pixel,showPerf,economy,fastFrames,
  quiet:frameBudget.quiet&&frameBudget.period>32,
  hud:s.hud,order:toolbox.order,version:document.documentElement.dataset.version,
  drag:dragMode,move:!!avatar.controls.mode,down:isDown(),line:el('line').textContent,
  maxPain:vitalCap('pain'),maxMind:vitalCap('mind'),maxHealth:vitalCap('health'),
  pulse:tracePhase??0,amplitude:traceScale??1,frame:{width,height,left,top,span,x0,x1,y0,y1},
  tools:patch?changed('$tools',available):available,
  guide:dialog.open?el('modelView')?.guide||undefined:undefined,
  ui,dialog:!!dialog.open,panel:patch&&dialog.open?changed('$panel',menu):menu})
}
// Both boot paths use the same generator. In the application Godot presents
// a loading screen between the original model construction phases.
function* startGame(){
yield 'room'
const stage=makeWardScene()
init()
loadFigure()
const figure=yield* assembleAvatar(stage)
setupModel(figure)
installTurns()
yield 'light'
const initialFrame=performance.now()
renderFigure(initialFrame,true)
waveform(initialFrame)
ready=true
simulation.last=0
Object.assign(globalThis,{
 nativeReady:()=>ready,nativeSave:writeProgress,nativeState:snapshot,
 nativeHud:()=>snapshot(true),
 nativeEvent:message=>handleInput(typeof message==='string'?JSON.parse(message):message),
 nativeTick(ms){
  for(const [id,task] of [...timers]){
   if(ms>=task.due&&timers.delete(id))task.fn(ms)
  }
 }
})
save()
requestAnimationFrame(animate)
}
const setup=startGame()
globalThis.nativeAdvance=()=>{
 const next=setup.next()
 return next.done?'ready':next.value
}
if(!globalThis.__stepLoad)while(globalThis.nativeAdvance()!=='ready'){}

