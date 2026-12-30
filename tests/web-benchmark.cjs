// Exercise the actual scheduling, menu and report with deterministic input.
// Logical controls only. No WebGL, wall-clock performance claims or network.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm')
const read=file=>fs.readFileSync(require('node:path').join(__dirname,'..',file),'utf8')
const game=read('game.js'),model=read('model.js')
function part(text,from,to){
 const i=text.indexOf(from),j=text.indexOf(to,i+1)
 assert(i>=0&&j>i)
 return text.slice(i,j)
}
const program=[
 'const nativeTouch=true,nativeScale=3,nativeWidth=390,nativeHeight=858',
 read('native/gameplay/widgets.js'),read('benchmark.js'),
 part(model,'function createFrameBudget','function wardBuffer'),
 `
 window.Blob=Blob;window.requestAnimationFrame=requestAnimationFrame
 Widget.prototype.select=function(){this.selected=true}
 Widget.prototype.after=function(w){this.parentNode.insertBefore(w,this.nextElementSibling)}
 const clamp=(v,a,b)=>Math.max(a,Math.min(v,b)),el=id=>document.getElementById(id)
 document.innerHTML='<main id="game"><div id="bay"></div><div id="unit"></div></main><dialog id="dialog"><div id="panel"></div></dialog>'
 document.dataset.version='test'
 const bay=el('bay'),s={quality:'auto',far:true,selected:0,motion:true,marks:['PRIVATE']},actions={cancel(){},tick(){}},
  overlay={close(){}},reticle={style:{}},icon=()=>'',ready=true,waking={},atlasOpening=false,dirty=false,heal=false,
  hitAt=-1000,restIsland={steps:0,quiet:0,asleep:false},faceState={started:-1000,next:Infinity},
  avatar={controls:{state:{turn:.1,tilt:.2,distance:1234},place(){},cancel(){}},cadence(){},loose:{},patient:{footwear:{}}},
  growing={},simulation={dropped:0,steps:2,contacts:14},showTurns=()=>{},waveform=()=>{},sfx=()=>{},hud=()=>{},save=()=>{}
 let grab=null
 function renderFigure(t,i,clock){
  if(clock)Object.assign(clock,{start:0,stepped:90.7,posed:131.5,width:981,height:2158,prior:simulation.dropped})
  if(!grab)restIsland.steps++
  simulation.dropped++
 }
 function settings(){openPanel('设置','');displaySettings()}
 function tick(t){animate(t);timers.clear()}
 `,
 part(game,'function makeFrameMeter','function shop('),
 part(game,'function displaySettings','function settings()'),
 `(async()=>{
 const enter=()=>{settings();el('quickBench').click()}
 enter();el('benchAuto').click()
 const view=avatar.controls.state
 for(let t=0;t<=12000;t+=50){
  tick(t)
  if(t===4500)assert(view.turn>.6)
 }
 assert.equal(view.turn,.1);assert.equal(view.tilt,.2)
 assert.equal(el('benchRun'),null)
 el('benchDownload').click()
 const auto=JSON.parse(await getBlob().text())
 assert.equal(auto.reason,'complete')
 assert.deepEqual(Object.keys(auto.phases),['baseline','orbit','recovery'])
 assert.equal(auto.settings.physicsBudgetMs,18)
 assert.equal(auto.summary.solvesPerFrame,1)
 assert.equal(auto.summary.physicsMs,90.7)
 assert.equal(auto.summary.deformMs,40.8)
 assert.equal(auto.summary.drawSubmitMs,10.2)
 assert.equal(auto.summary.frames,auto.trace.frames.length)
 assert.equal(auto.summary.maxRender.join(),'981,2158')
 assert.equal(auto.summary.durationMs,12000)
 assert(!JSON.stringify(auto).includes('PRIVATE'))
 enter();el('benchManual').click()
 for(let t=0;t<=20100;t+=150){
  grab=t<3000||t>=19000?{}:null
  tick(15000+t)
 }
 assert(grab&&!dialog.open)
 grab=null
 el('benchRun').firstElementChild.click()
 el('benchDownload').click()
 const live=JSON.parse(await getBlob().text())
 assert.equal(live.phases.drag.solvesPerFrame,2)
 assert.equal(live.phases.release.solvesPerFrame,1)
 assert.equal(live.phases.release.durationMs,3000)
 assert.equal(live.phases.release.fps,6.67)
 assert.equal(live.summary.p95Ms,150)
 assert.equal(live.summary.droppedSteps,live.summary.frames)
 assert.equal(live.summary.peakContacts,14)
 assert.equal(live.withContacts.frames,live.summary.frames)
 await el('benchCopy').onclick()
 const summary=JSON.parse(getCopy())
 assert(!summary.trace&&summary.timeline.length>=20)
 assert.equal(summary.slowest.length,8)
 navigator.clipboard=undefined
 await el('benchCopy').onclick()
 const field=el('benchCopyText')
 assert(field.selected&&field.readOnly)
 assert.equal(JSON.parse(field.value).phases.release.fps,6.67)
 settings();el('showMeter').click();el('quickBench').click();el('benchAuto').click()
 for(let t=40000;t<44500;t+=100)tick(t)
 assert(view.turn>.5)
 document.hidden=true;dispatch(document,{type:'visibilitychange'})
 assert.equal(view.turn,.1);assert.equal(webBenchmark.active,false)
 document.hidden=false
 enter();el('benchPrevious').click();el('benchDownload').click()
 const partial=JSON.parse(await getBlob().text())
 assert.equal(partial.reason,'hidden')
 assert.equal(partial.settings.liveMeter,true)
 assert(partial.summary.maxMs<=100)
 enter();el('benchManual').click()
 tick(90000);tick(90100);settings()
 assert(!webBenchmark.active)
 el('quickBench').click();el('benchPrevious').click();el('benchDownload').click()
 assert.equal(JSON.parse(await getBlob().text()).reason,'menu')
 console.log('PASS web benchmark, auto camera, live release, JSON, copy, visibility, menu and meter')
 })()`
].join(';\n')
let blob,copy
const mockURL={createObjectURL:file=>{blob=file;return 'local'},revokeObjectURL(){}}
vm.runInNewContext(program,{assert,console,Blob,URL:mockURL,URLSearchParams,
 location:{search:'?PRIVATE'},innerWidth:390,innerHeight:858,performance:{now:()=>141.7},
 navigator:{userAgent:'Android 14 PRIVATE Chrome/122.0',clipboard:{writeText:t=>{copy=t}}},
 getBlob:()=>blob,getCopy:()=>copy}).catch(e=>{console.error(e);process.exitCode=1})
