// node tests/tool-sprites.cjs
// Use the live menu builders with a deliberately late image decoder.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm')
const load=name=>fs.readFileSync(require('node:path').join(__dirname,'..',name))
const read=name=>load(name).toString()
const game=read('game.js'),hud=read('hud.js')
const section=(src,start,end)=>{
 const a=src.indexOf(start),b=src.indexOf(end,a+start.length)
 assert(a>=0&&b>a,start)
 return src.slice(a,b)
}
const init=[
 "const nativeTouch=true,nativeScale=3,nativeWidth=390,nativeHeight=850",
 read('native/gameplay/widgets.js'),
 `
 document.innerHTML='<main id="game"><div id="rack"><div id="quickTools"></div></div>'+
 '<section id="toolBoxPanel" hidden><div id="tools"></div></section>'+
 '<button id="toolFold"><strong></strong></button></main><dialog id="dialog"><div id="panel"></div></dialog>'
 const el=id=>document.getElementById(id)
 for(const id of ['pinFilter','toolUp','toolDown','closeTools','allTools','pinCount','toolDetails','toolName']){
  const b=new Widget('button');b.id=id;document.append(b)
 }
 // naturalWidth can be known long before pixels can be painted.
 class Image extends Widget{
  constructor(){super('img');this.complete=false;this.naturalWidth=164}
  decode(){return new Promise(resolve=>{this.finish=resolve})}
 }
 const s={motion:false,coins:600,pinned:[7,12,13,23],selected:7},avatar=null
 const money=String,webBenchmark=null,actions={cancel(){}},overlay={close(){}},reticle={style:{}}
 const unlocked=i=>i!==6,inspectionInput=()=>{},viewerAction=(b,fn)=>b.onclick=fn
 const frameBudget={request(){}}
 function select(i){s.selected=i;toolbox.pick(i,false)}
 `,
 read('icons.js'),
 section(game,'const tools=[','const clamp='),
 'const clamp=(v,a=0,b=100)=>Math.max(a,Math.min(b,v))',
 section(hud,'function makeQuickTools','function makeClearView'),
 section(game,'const toolbox=','function updateEnergy'),
 section(game,"const dialog=el('dialog')",'function endPanel'),
 section(game,"document.addEventListener('visibilitychange'","function animate(t)"),
 read('instruments.js'),
 '({toolbox,s,tools,sprite,toolSheets,el,select,shop,openInstrument,dispatch,document,makeToolStudio,makeInstruments})'
]
const env=vm.runInNewContext(init.join('\n;\n'),{performance,assert})
const {toolbox,s,tools,sprite,toolSheets,el,select,shop,openInstrument,dispatch,document}=env
assert.equal(tools.length,26)
for(const [i,name] of ['assets/instruments.webp','assets/tweezers.webp','native/ui/art/extra.webp'].entries()){
 const sheet=toolSheets[i]
 assert(sheet.src.startsWith('data:image/webp;base64,'))
 const data=Buffer.from(sheet.src.split(',')[1],'base64')
 assert(data.equals(load(name)),name)
 assert.equal(data.readUIntLE(24,3)+1,164*sheet.cols)
 assert.equal(data.readUIntLE(27,3)+1,164*sheet.rows)
}
const web=Buffer.from(toolSheets[3].src.split(',')[1],'base64')
assert.equal(web.readUIntLE(24,3)+1,164)
assert.equal(web.readUIntLE(27,3)+1,164)
function check(parent,id){
 const tile=parent.firstElementChild
 assert.equal(tile.className,'toolSprite')
 assert.equal(tile.getAttribute('aria-hidden'),'true')
 const img=tile.firstElementChild,{cols,rows,first,src}=toolSheets[id<12?0:id===12?1:id<25?2:3]
 assert.equal(img.tag,'img')
 assert.equal(img.draggable,false)
 assert(img.src===src)
 const k=id-first
 assert(k>=0&&k<cols*rows)
 assert.equal(img.style.left,-100*(k%cols)+'%')
 assert.equal(img.style.top,-100*Math.floor(k/cols)+'%')
 assert.equal(img.style.width,cols*100+'%')
 assert.equal(img.style.height,rows*100+'%')
 assert(tile.isConnected&&img.isConnected)
 return img
}
function strip(){
 let selected=0
 for(const b of el('quickTools').children){
  const i=+(b.dataset.quick??b.dataset.edge)
  check(b,i)
  if(!b.hidden&&b.getAttribute('aria-pressed')==='true'){
   assert.equal(i,s.selected);assert(Math.abs(parseFloat(b.style.getPropertyValue('--x')))<.05)
   selected++
  }
 }
 assert.equal(selected,1)
}
const drawer=el('tools').querySelectorAll('.tool')
assert.equal(drawer.length,26)
const original=drawer.map(b=>check(b,+b.dataset.tool))
for(let i=0;i<tools.length;i++){
 select(i);strip()
 toolbox.fold(true);toolbox.fold(false)
 toolbox.quick.open(true);toolbox.quick.open(false)
}
s.pinned=[2,12];toolbox.sort();select(12);strip()
assert(el('quickTools').children.some(b=>!b.hidden&&b.dataset.edge!=null))
s.pinned=[];toolbox.sort()
for(const img of original){img.complete=true;dispatch(img,{type:'load'})}
for(const b of drawer)assert(check(b,+b.dataset.tool)===original[drawer.indexOf(b)])
for(let i=tools.length-1;i>=0;i--){select(i);strip()}
const failed=sprite(4)
failed.firstElementChild.onerror()
assert.equal(failed.dataset.fallback,tools[4][0])
assert(!failed.children.length)
shop()
const merchandise=el('panel').querySelectorAll('.gearItem').filter(b=>b.firstElementChild?.className==='toolSprite')
assert.equal(merchandise.length,5)
merchandise.forEach((b,k)=>check(b,[17,4,5,6,7][k]))
openInstrument()
assert.equal(el('inventoryList').children.length,26)
el('inventoryList').children.forEach((b,i)=>check(b,i))
console.log('OK 26 tools, all crops, slow image load, folds, pins, wrap, shop, catalogue and fallback')
const view=el('instrumentView')
view.width=854;view.height=550
const T=require('../three.min.js'),show=env.makeToolStudio(T,env.makeInstruments(T))
let lost=false,frames=0
const r={domElement:{width:730,height:315},setScissor(){},setScissorTest(){},setViewport(){},render(){}}
view.getContext=()=>({isContextLost:()=>lost,clearRect(){},drawImage(source,x,y,w,h){
 assert(x>=0&&y>=0&&w>0&&h>0&&w+x<=source.width&&y+h<=source.height)
 assert(Math.abs(w/h-view.width/view.height)<.01)
 frames++
}})
let now=0
function paint(){show(now+=20,r,view)}
paint();paint()
assert.equal(frames,1)
dispatch(view,{type:'contextrestored'});paint();paint()
assert.equal(frames,2)
dispatch(document,{type:'visibilitychange'});paint();paint()
assert.equal(frames,3)
lost=true;view.controls.yaw+=.05;paint()
assert.equal(frames,3)
lost=false;paint();paint()
assert.equal(frames,4)
for(const b of el('inventoryList').children){b.click();paint();paint()}
assert.equal(frames,4+tools.length)
console.log('OK 26 model previews, landscape bounds, paused frame, 2D context recovery and tab return')
