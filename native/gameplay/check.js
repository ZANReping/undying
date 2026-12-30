// Headless drawing targets. Keep all procedural texture dimensions, mesh
// computations, and the same clock for animation, control events and deadlines.
let gameClock=0
{
 const auto={quality:'auto'},pick=sampleController(true)
 for(let j=0;j<40;j++){
  assert.equal(pick(auto,40,false,true),2)
  assert.equal(pick(auto,40,true,false),2)
 }
 for(let j=0;j<11;j++)assert.equal(pick(auto,35,true,true),2)
 assert.equal(pick(auto,35,true,true),1)
 for(let j=0;j<89;j++)assert.equal(pick(auto,17,true,true),1)
 assert.equal(pick(auto,17,true,true),2)
 assert.equal(pick({quality:'sharp'},50,true,true),4)
 assert.equal(pick({economy:true},17,true,true),1)
 assert.equal(sampleController(false)(auto,35,true,true),4)
}
const passes=new Set(),requests=[],sounds=[]
if(typeof NativeCanvas==='undefined'){
globalThis.Image=class{constructor(){this.width=this.height=this.naturalWidth=256}}
globalThis.Path2D=class{}
globalThis.NativeCanvas=class{
 constructor(w=300,h=150){this.width=w;this.height=h}
 getContext(){
  return this.ctx??=new Proxy({
   canvas:this,measureText:s=>({width:s.length*6}),
   createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4)}},
   getImageData(x,y,w,h){return this.createImageData(w,h)}
  },{get:(o,k)=>k in o?o[k]:()=>({addColorStop(){}})})
 }
}
globalThis.__readFile=k=>Uint8Array.from(atob(assets[k]),c=>c.charCodeAt(0)).buffer
}
globalThis.__platform=name=>requests.push(name)
globalThis.__audio=message=>sounds.push(JSON.parse(message))
globalThis.submitScene=(scene,camera,pass,options)=>{
 assert(camera.projectionMatrix.elements.every(Number.isFinite))
 assert(options.width>0&&options.height>0)
 assert(scene.children.length>0)
 passes.add(options.id)
}
let lastHud
function state(){
 const truth=JSON.parse(nativeState()),next=JSON.parse(nativeHud())
 if(lastHud){
  if(!next.tools)next.tools=lastHud.tools
  if(next.dialog&&!next.panel)next.panel=lastHud.panel
  const ui={...lastHud.ui}
  for(const [key,value] of Object.entries(next.ui)){
   if(value===null)delete ui[key]
   else ui[key]=value
  }
  next.ui=ui
 }
 assert(Object.keys(next.ui).length===Object.keys(truth.ui).length)
 for(const id in truth.ui)assert(JSON.stringify(next.ui[id])===JSON.stringify(truth.ui[id]),id)
 for(const key of ['panel','tools'])assert(JSON.stringify(next[key])===JSON.stringify(truth[key]),key)
 lastHud=next
 return truth
}
const saved=()=>JSON.parse(nativeSave())
function event(type,data={}){nativeEvent(JSON.stringify({type,...data}))}
function frame(dt=34){nativeTick(gameClock+=dt)}
function* walk(node){
 if(!node)return
 yield node
 for(const child of node.children||[])yield*walk(child)
}
function title(n){return n.text||n.children?.map(title).join('')||''}
function press(id,draw=false){
 event('click',typeof id==='number'?{uid:id}:{id})
 if(draw)frame()
}
function button(text){
 const b=[...walk(state().panel)].find(n=>n.tag==='button'&&!n.disabled&&!n.hidden&&(title(n)===text||n.label===text))
 assert(b,'Missing button '+text)
 return b.uid
}
function boot(json,touch){
 lastHud=null
 nativeBoot(1280,720,touch,json)
 assert(nativeReady())
 frame()
 assert.equal(state().tools.length,25)
}
boot(JSON.stringify({marks:[],coins:100000}),false)
for(const index of [4,5,6,7]){
 event('tool',{index})
 assert(state().dialog)
 const item=[...walk(state().panel)].find(n=>n.cls?.includes('gearItem')&&title(n).startsWith(state().tools[index].name))
 press(item.uid)
 assert.equal(state().selected,index)
 assert(!state().tools[index].locked)
}
press('shop');press('buySolvent');assert(saved().solvent)
press('shop');press('shopTraining')
for(const key of ['pain','mind','health','retain','amp','fatal']){
 const course=[...walk(state().panel)].find(n=>n.id==='course-'+key)
 for(const [cls,expected] of [['tierBuy',1],['tierDown',0],['tierUp',1]]){
  const node=[...walk(course)].find(n=>n.cls===cls)
  press(node.uid)
  assert.equal(saved().training[key].active,expected)
 }
}
press('shopRoom')
for(const kit of ['购买废料桶','购买快速康复','购买电刑'])press(button(kit))
assert.equal(Object.keys(saved().clinic).length,3)
event('close')
for(const [label,id] of [['购买密室','cellar'],['购买卧室','bedroom'],['购买餐厅','dining'],
 ['购买森林','forest'],['前往白盒','whitebox'],['前往原病房','ward']]){
 press('shop');press('shopScenes');press(button(label),true)
 assert.equal(saved().locations.active,id)
}
print('Shop, training, equipment and six locations passed')
for(const group of [['settings'],['help'],['log'],['portrait'],['inspectTool'],
 ['wardrobe','useFeet','useCoats','useNails','useHair','useHead','useEyes','useBrows','useBook'],
 ['vitals','wallTab','inspectHead','headSplit','headBack']]){
 for(const id of group){press(id,true);assert(state().dialog,id)}
 event('close')
}
press('orbit',true)
for(const name of ['右手','左手','右脚','左脚']){
 press(button(name),true)
 if(!state().guide)press(button('骨架'),true)
 const {joints,width,height,lines}=state().guide
 assert(lines.length>10)
 const [x,y]=joints.find(j=>j.r===9).p
 const grip={id:'modelView',x,y,rect:[0,0,width,height]}
 event('pointerdown',grip)
 assert(title(state().panel).includes('屈伸与侧偏'))
 grip.y+=16;event('pointermove',grip);frame();event('pointerup',grip)
}
event('close')
for(const id of ['figure','face','dressView','organView','neuroView','modelView','faceZoom','instrumentView'])assert(passes.has(id),id)
print('Eight views, four limb guides and wardrobe tabs passed')
const {left,top,span}=state().frame
const startPoint={x:left+314*span/627,y:top+220*span/627,button:0,pointerType:'mouse'}
const endPoint={...startPoint,x:startPoint.x+11,y:startPoint.y+5}
for(let index=0;index<25;index++){
 if(state().down)press('recover',true)
 event('tool',{index});assert.equal(state().selected,index)
 if(!state().ui.workbench.hidden){
  press('workFold')
  for(const field of walk(state().ui.workbench))if(field.type==='range'){
   const change={uid:field.uid,value:field.value}
   event('input',change);event('change',change)
  }
 }
 gameClock+=500
 event('pointerdown',startPoint);gameClock+=45
 event('pointermove',endPoint)
 if([0,1,4,5,7,12,15,16,17,18,20].includes(index))frame(96)
 event('pointerup',endPoint);frame(110)
}
event('pin',{index:14})
assert(saved().pinned.includes(14))
const {coins,power}=state()
assert(power>0)
press('sell');assert.equal(state().coins,coins+power)
assert(sounds.some(m=>m.type==='play'))
assert(requests.includes('save'))
print('25 tool gestures, favorites, audio cues and electricity sale passed')
const before=saved()
boot(nativeSave(),true)
for(const k of ['power','coins','selected','total','taps','health','mind','pain'])assert.equal(saved()[k],before[k],k)
assert.deepEqual(saved().pinned,before.pinned)
assert.equal(saved().marks.length,before.marks.length)
press('camera')
event('pointerdown',{x:500,y:200,pointerId:1})
event('pointerdown',{x:600,y:200,pointerId:2})
event('pointermove',{x:650,y:220,pointerId:2})
event('pointerup',{x:650,y:220,pointerId:2})
event('pointerup',{x:500,y:200,pointerId:1})
event('resize',{width:480,height:900});frame()
assert.equal(state().frame.width,480)
press('settings')
press(button('清除存档，重新开始'));press(button('保留进度'))
assert.equal(saved().coins,before.coins)
press(button('清除存档，重新开始'));press(button('确认清除'));frame()
assert.equal(saved().coins,0)
assert.equal(saved().marks.length,0)
assert.equal(saved().pinned.length,0)
print('Reload, multi-touch camera, resize and reset passed')
