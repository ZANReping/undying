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
 part(read('physics.js'),'function setPhysicsSleep','function distantItem'),
 part(game,'const save=()=>','const unlocked='),
 `
 window.Blob=Blob;window.requestAnimationFrame=requestAnimationFrame
 Widget.prototype.select=function(){this.selected=true}
 Widget.prototype.after=function(w){this.parentNode.insertBefore(w,this.nextElementSibling)}
 const clamp=(v,a,b)=>Math.max(a,Math.min(v,b)),el=id=>document.getElementById(id)
 document.innerHTML='<main id="game"><div id="bay"></div><div id="unit"></div></main><dialog id="dialog"><div id="panel"></div></dialog>'
 document.dataset.version='test'
 const key='undying-v2',trial=false,storage=new Map()
 const localStorage={setItem(k,v){storage.set(k,v)},getItem(k){return storage.get(k)??null}}
 function reload(){
  const barePair=()=>[],baseTraining=()=>({})
  ${part(game,'const initial=','const key=')}
  const s=initial()
  try{${part(game,'const data=JSON.parse(localStorage.getItem(key))','}catch{}')}}catch{}
  return s
 }
 let s=reload(),canSave=true
 assert.equal(s.physicsSleep,true)
 assert.equal(s.sectionOrgans,true)
 // An old save lacks the new key and should keep its existing progress.
 localStorage.setItem(key,JSON.stringify({marks:['PRIVATE'],coins:19}))
 s=reload()
 const bay=el('bay'),actions={cancel(){},tick(){}},
  overlay={close(){}},reticle={style:{}},icon=()=>'',ready=true,waking={},atlasOpening=false,dirty=false,heal=false,
  hitAt=-1000,restIsland={steps:0,quiet:0,asleep:false,epoch:0},faceState={started:-1000,next:Infinity},
  avatar={controls:{state:{turn:.1,tilt:.2,distance:1234},place(){},cancel(){}},cadence(){},loose:{},patient:{footwear:{}}},
  growing={},simulation={dropped:0,steps:2,contacts:14,dynamic:[{parked:true,quietTicks:12}]},showTurns=()=>{},waveform=()=>{},sfx=()=>{},hud=()=>{}
 let grab=null
 function renderFigure(t,i,clock){
  const p=simulation.profile
  if(p){
   p.reset(0);p.mark('integrate',2);p.mark('constraints',90.7)
   p.mark('face',94.8);p.mark('clothing',110);p.mark('body',131.5)
   p.reason=!s.physicsSleep?'disabled':grab?'grip':'drift';p.local=s.physicsSleep?2:0;p.passes=12
   p.collisions.head=1.25;p.collisions.limbs=6.75;p.testedPairs=20;p.budgetDrops=1
   p.surfaces.headGrid=.47;p.surfaces.headSamples=.52
   p.headWindows++;p.batchCalls+=3;p.batchPoints+=125;p.prunedPoints+=79
   p.headSparse++;p.reusedArmRows+=39
   p.bentMeshes+=4;p.bentVertices+=1062;p.foldBatches++;p.regionReuses+=3
   p.submitted('room',139.7,{info:{render:{calls:14,triangles:280}}})
   if(t%200===0){
    p.portraitFrames++;p.shadowFrames++
    p.submitted('portrait',140.2,{info:{render:{calls:6,triangles:102}}})
    p.render.portraitCopy+=3
   }
   p.render.present+=.2
   p.cacheCaps=7;p.cacheOrgans=3;p.headPasses=2
   if(!grab)p.peak=18
   simulation.skin??={worker:{state:'ready',sent:0,completed:0,late:0}}
   simulation.skin.worker.sent++;simulation.skin.worker.completed++
  }
  if(clock)Object.assign(clock,{start:0,stepped:90.7,posed:131.5,width:981,height:2158,prior:simulation.dropped})
  if(!grab&&s.physicsSleep)restIsland.steps++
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
 assert.equal(auto.schema,'undying.web.performance.v2')
 assert.equal(simulation.profile,null)
 assert.equal(auto.summary.worker.completed,auto.summary.frames)
 assert.equal(auto.summary.localChains,auto.summary.frames*2)
 assert.equal(auto.summary.collisionPasses,auto.summary.frames*12)
 assert.equal(auto.summary.peakContacts,18,'intermediate contact peak')
 assert.equal(auto.summary.wake.drift,auto.summary.frames)
 assert.equal(auto.summary.partsMs.face,4.1)
 assert.equal(auto.summary.partsMs.clothing,15.2)
 for(const key of ['sections','organPose','cavityMap'])assert.equal(auto.summary.partsMs[key],0)
 assert('sole' in auto.summary.collisionMs)
 assert.equal(auto.summary.partsMs.body,21.5)
 assert.equal(auto.summary.timeCoveragePct,66.67)
 assert.equal(auto.summary.restSteps,auto.summary.frames)
 assert.equal(auto.summary.fullSteps,auto.summary.frames)
 assert.equal(auto.summary.compactSteps,0)
 assert.deepEqual(Object.keys(auto.phases),['baseline','orbit','recovery'])
 assert.equal(auto.settings.physicsBudgetMs,18)
 assert.equal(auto.settings.physicsSleep,true)
 assert.equal(auto.settings.sectionOrgans,true)
 assert.equal(auto.summary.collisionMs.head,1.25)
 assert.equal(auto.summary.collisionP95Ms.head,1.25)
 assert.equal(auto.summary.surfaceMs.headGrid,.47)
 assert.equal(auto.summary.surfaceP95Ms.headSamples,.52)
 assert.equal(auto.phases.recovery.surfaceMs.torsoSamples,0)
 assert.equal(auto.trace.frames[1][auto.trace.columns.indexOf('ms_headGrid')],.47)
 assert.equal(auto.timeline[0].surfaceP95Ms.headGrid,.47)
 assert.equal(auto.summary.work.headWindows,auto.summary.frames)
 assert.equal(auto.summary.work.headSparse,auto.summary.frames)
 assert.equal(auto.summary.work.reusedArmRows,auto.summary.frames*39)
 assert.equal(auto.summary.work.batchCalls,auto.summary.frames*3)
 assert.equal(auto.summary.work.batchPoints,auto.summary.frames*125)
 assert.equal(auto.summary.work.prunedPoints,auto.summary.frames*79)
 assert.equal(auto.summary.work.bentMeshes,auto.summary.frames*4)
 assert.equal(auto.summary.work.bentVertices,auto.summary.frames*1062)
 assert.equal(auto.summary.work.foldBatches,auto.summary.frames)
 assert.equal(auto.summary.work.regionReuses,auto.summary.frames*3)
 assert.equal(auto.summary.work.portraitFrames,60)
 assert.equal(auto.summary.work.shadowFrames,60)
 assert.equal(auto.summary.work.roomCalls,auto.summary.frames*14)
 assert.equal(auto.summary.work.roomTriangles,auto.summary.frames*280)
 assert.equal(auto.summary.work.portraitCalls,60*6)
 assert.equal(auto.summary.work.portraitTriangles,60*102)
 assert.equal(auto.summary.frameP95Ms.draw,10.2)
 assert.equal(auto.summary.frameP95Ms.physics,90.7)
 assert.equal(auto.summary.partsP95Ms.clothing,15.2)
 assert.equal(auto.summary.renderMs.roomDraw,2)
 assert.equal(auto.summary.renderMs.portraitCopy,.75)
 assert.equal(auto.summary.renderP95Ms.portraitDraw,1.5)
 assert.equal(auto.summary.renderP95Ms.portraitCopy,3)
 assert.equal(auto.phases.orbit.renderP95Ms.present,.2)
 assert.equal(auto.timeline[0].renderP95Ms.viewSetup,8)
 const col=k=>auto.trace.columns.indexOf(k)
 for(const row of auto.trace.frames){
  const portrait=row[col('portraitFrames')]
  assert.equal(row[col('ms_viewSetup')],portrait?3.5:8)
  assert.equal(row[col('ms_portraitCopy')],portrait?3:0)
  assert.equal(row[col('portraitCalls')],portrait?6:0)
 }
 assert.equal(auto.timeline[0].collisionP95Ms.limbs,6.75)
 assert.equal(auto.phases.orbit.collisionMs.limbs,6.75)
 assert.equal(auto.summary.work.testedPairs,auto.summary.frames*20)
 assert.equal(auto.summary.work.budgetDrops,auto.summary.droppedSteps)
 assert.equal(auto.summary.work.headPasses,auto.summary.frames*2)
 assert.equal(auto.summary.work.cacheOrgans,auto.summary.frames*3)
 assert.equal(auto.trace.frames[1][auto.trace.columns.indexOf('ms_head')],1.25)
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
 assert.equal(live.phases.drag.wake.grip,live.phases.drag.frames)
 assert.equal(live.phases.release.solvesPerFrame,1)
 assert.equal(live.phases.release.durationMs,3000)
 assert.equal(live.phases.release.fps,6.67)
 assert.equal(live.summary.p95Ms,150)
 assert.equal(live.summary.droppedSteps,live.summary.frames)
 assert.equal(live.phases.drag.peakContacts,14)
 assert.equal(live.summary.peakContacts,18)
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
 assert.equal(simulation.profile,null)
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
 settings()
 const bodySwitch=el('sectionOrgans')
 assert.equal(bodySwitch.getAttribute('role'),'switch')
 assert.equal(bodySwitch.getAttribute('aria-checked'),'true')
 bodySwitch.click()
 assert.equal(bodySwitch.getAttribute('aria-checked'),'false')
 assert.equal(reload().sectionOrgans,false)
 assert.equal(s.physicsSleep,true)
 const buttonSleep=el('physicsSleep')
 assert.equal(buttonSleep.getAttribute('role'),'switch')
 assert.equal(buttonSleep.getAttribute('aria-checked'),'true')
 restIsland.asleep=true
 buttonSleep.click()
 assert.equal(buttonSleep.getAttribute('aria-checked'),'false')
 assert.equal(buttonSleep.querySelector('b').textContent,'关闭')
 assert(!restIsland.asleep&&!simulation.dynamic[0].parked&&!simulation.dynamic[0].quietTicks)
 assert.equal(restIsland.epoch,1)
 s=reload()
 assert.equal(s.physicsSleep,false)
 assert.equal(s.coins,19)
 assert.equal(s.quality,'auto')
 assert.equal(s.far,true)
 settings()
 assert.equal(el('physicsSleep').getAttribute('aria-checked'),'false')
 el('quickBench').click();el('benchAuto').click()
 for(let t=95000;t<=107000;t+=50)tick(t)
 el('benchDownload').click()
 const awake=JSON.parse(await getBlob().text())
 assert.equal(awake.settings.physicsSleep,false)
 assert.equal(awake.settings.sectionOrgans,false)
 assert.equal(awake.summary.wake.disabled,awake.summary.frames)
 assert.equal(awake.summary.restSteps,0)
 assert.equal(awake.summary.localChains,0)
 settings();el('physicsSleep').click()
 assert.equal(el('physicsSleep').getAttribute('aria-checked'),'true')
 assert.equal(reload().physicsSleep,true)
 assert.equal(reload().sectionOrgans,false)
 el('sectionOrgans').click()
 assert.equal(reload().sectionOrgans,true)
 console.log('PASS web benchmark, sleep preference, reload, auto camera, live release, JSON, copy, visibility, menu and meter')
 })()`
].join(';\n')
let blob,copy
const mockURL={createObjectURL:file=>{blob=file;return 'local'},revokeObjectURL(){}}
vm.runInNewContext(program,{assert,console,Blob,URL:mockURL,URLSearchParams,
 location:{search:'?PRIVATE'},innerWidth:390,innerHeight:858,performance:{now:()=>141.7},
 navigator:{userAgent:'Android 14 PRIVATE Chrome/122.0',clipboard:{writeText:t=>{copy=t}}},
 getBlob:()=>blob,getCopy:()=>copy}).catch(e=>{console.error(e);process.exitCode=1})
