'use strict'
// Sequential spans on the main thread. Keep the collectors detached
// outside a run. No per-vertex or per-triangle timers.
const webSpans=['integrate','constraints','settle','expression','body','limbs','face','hair','clothing','wounds','sections','organPose','cavityMap','projection','otherPose']
const webSpanNames=['运动积分','碰撞与约束','接触收尾','表情驱动','身体表面','四肢与指趾','面部','头发','衣物鞋袜','伤口','断面与碎片','器官与腔壁','腔体碰撞面更新','接触面投影','其他形变']
// Non-overlapping subspans within the physics totals above. Timers are
// allocated only for an explicit test. No timers inside a mesh/span loop.
const collisionKeys=['bounds','bed','sole','fixtures','head','torso','limbs','skirt','digits','soft','props','carriers']
const collisionLabels=['碰撞体更新','床面与地面','足底支撑','设备与栏杆','头部接触','躯干接触','肢体互撞','裙摆接触','指趾支撑','软组织响应','物件运动与碰撞','躯干支撑与分段']
// A second view into the same work, never added to physics or collisionMs.
// For instance the digit and object solvers can also request a skull map.
const surfaceKeys=['headGrid','headSamples','torsoSamples','limbSamples']
const surfaceLabels=['生成头部接触面','头部表面采样','躯干表面采样','肢体间表面采样']
// CPU submission intervals only. A driver wait can be included in
// any interval. Do not issue a GPU flush to obtain benchmark data.
const renderKeys=['portraitDraw','portraitCopy','roomDraw','present','viewSetup']
const renderLabels=['神态窗口绘制','神态画面复制','场景绘制与阴影','主画面显示','镜头与场景准备']
const workKeys=['headPasses','testedPairs','reusedPairs','sleepBands','sleepHeads','cacheWounds','cacheCaps','cacheOrgans','cacheSoft','cacheOffsets','budgetDrops','stallDrops',
 'headWindows','headFull','headExpanded','batchCalls','regionCalls','batchPoints','scalarPoints','prunedPoints','interiorProbes',
 'headSparse','reusedArmRows','foldBatches','regionReuses','bentMeshes','bentVertices','curvedBands','turnedBands',
 'portraitFrames','shadowFrames','roomCalls','roomTriangles','portraitCalls','portraitTriangles']
function webTrace(){
 const collisions=Object.fromEntries(collisionKeys.map(key=>[key,0]))
 const surfaces=Object.fromEntries(surfaceKeys.map(key=>[key,0]))
 const render=Object.fromEntries(renderKeys.map(key=>[key,0]))
 const values=Object.fromEntries(webSpans.map(key=>[key,0]))
 return {values,collisions,surfaces,render,at:0,cached:0,reason:'',
  reset(t){
   for(const key of webSpans)values[key]=0
   for(const key of collisionKeys)collisions[key]=0
   for(const key of surfaceKeys)surfaces[key]=0
   for(const key of renderKeys)render[key]=0
   for(const key of workKeys)this[key]=0
   this.at=t;this.cached=0;this.reason=''
   this.local=0;this.reused=0;this.passes=0;this.peak=0
  },
  timed(key,start){
   const now=performance.now()
   collisions[key]+=now-start
   return now
  },
  submitted(pass,start,renderer){
   const end=performance.now(),info=renderer.info?.render
   render[pass+'Draw']+=end-start
   this[pass+'Calls']+=info?.calls||0
   this[pass+'Triangles']+=info?.triangles||0
   return end
  },
  mark(key,t=performance.now()){
   values[key]+=t-this.at;this.at=t
  }
 }
}
// One record per presented game frame. Attribute the interval until the
// next frame to the work that preceded it, even across phase changes.
function webBenchStats(rows){
 if(!rows.length)return null
 const dt=rows.map(r=>r.ms).sort((a,b)=>a-b)
 const round=x=>Math.round(x*100)/100
 const sum=key=>rows.reduce((n,r)=>n+(r[key]||0),0)
 const mean=key=>round(sum(key)/rows.length)
 const percentile=q=>round(dt[Math.ceil(q*dt.length)-1])
 const averages=keys=>Object.fromEntries(keys.map(k=>[k,mean('ms_'+k)]))
 const peaks=(keys,prefix='ms_')=>Object.fromEntries(keys.map(k=>{
  const samples=rows.map(row=>row[prefix+k]||0).sort((a,b)=>a-b)
  return [k,samples[Math.ceil(.95*samples.length)-1]]
 }))
 const duration=sum('ms')
 const steps=sum('steps'),total=steps+sum('dropped')
 const wake={}
 for(const r of rows)wake[r.wake]=(wake[r.wake]||0)+1
 const sizes=rows.map(r=>[r.width,r.height]).sort((a,b)=>a[0]*a[1]-b[0]*b[1])
 return {frames:rows.length,durationMs:round(duration),fps:round(rows.length*1000/duration),
  p50Ms:percentile(.5),p95Ms:percentile(.95),p99Ms:percentile(.99),maxMs:percentile(1),
  over50:dt.filter(v=>v>50).length,over100:dt.filter(v=>v>100).length,
  physicsMs:mean('physics'),deformMs:mean('deform'),drawSubmitMs:mean('draw'),
  minRender:sizes[0],maxRender:sizes[sizes.length-1],
  solvesPerFrame:mean('solves'),maxSolves:Math.max(...rows.map(r=>r.solves)),
  stepsPerFrame:mean('steps'),droppedSteps:sum('dropped'),peakContacts:Math.max(...rows.map(r=>r.contacts)),
  quietFrames:sum('quiet'),limitedFrames:sum('limited'),sleepFrames:sum('sleep'),
  simulatedMs:round(steps*1000/60),timeCoveragePct:total?round(100*steps/total):null,
  fullSteps:sum('solves')-sum('compact'),compactSteps:sum('compact'),restSteps:steps-sum('solves'),
  cachedPoseFrames:sum('cached'),sustainedFrames:sum('sustained'),collisionPasses:sum('passes'),
  localChains:sum('local'),reusedLimbs:sum('reused'),wake,
  worker:{state:rows.at(-1).workerState,sent:sum('queued'),completed:sum('completed'),late:sum('late')},
  collisionMs:averages(collisionKeys),collisionP95Ms:peaks(collisionKeys),
  surfaceMs:averages(surfaceKeys),surfaceP95Ms:peaks(surfaceKeys),
  renderMs:averages(renderKeys),renderP95Ms:peaks(renderKeys),
  frameP95Ms:peaks(['physics','deform','draw'],''),partsP95Ms:peaks(webSpans,''),
  work:Object.fromEntries(workKeys.map(k=>[k,sum(k)])),
  partsMs:Object.fromEntries(webSpans.map(k=>[k,mean(k)]))}
}
function webBenchReport(session,reason){
 const rows=session.rows,phases={},timeline=[]
 if(!rows.length)return null
 for(const phase of new Set(rows.map(r=>r.phase))){
  phases[phase]=webBenchStats(rows.filter(r=>r.phase===phase))
 }
 const seconds=new Map()
 for(const r of rows){
  const t=Math.floor(r.at/1000)
  if(!seconds.has(t))seconds.set(t,[])
  seconds.get(t).push(r)
 }
 for(const [second,frames] of seconds)timeline.push({second,...webBenchStats(frames)})
 const columns=Object.keys(rows[0])
 return {schema:'undying.web.performance.v2',...session.meta,reason,summary:webBenchStats(rows),
  phases,withContacts:webBenchStats(rows.filter(r=>r.contacts>0)),timeline,
  slowest:[...rows].sort((a,b)=>b.ms-a.ms).slice(0,8),
  trace:{columns,frames:rows.map(r=>columns.map(k=>r[k]))}}
}
function createWebBenchmark(){
 const labels={baseline:'静置',orbit:'转动镜头',recovery:'回稳',drag:'拖动',release:'松手后 3 秒',tool:'使用工具',view:'视角操作',free:'其他时间'}
 const causes={grip:'拖动或转动关节',motor:'姿势调整',layout:'模型或场景变化',reflex:'动作反应',constraint:'约束或外力',
  separate:'独立部件运动',tool:'工具操作',trunk:'躯干移动',limb:'肢体移动',gaze:'视线变化',head:'头部移动',
  drift:'关节仍在移动',settling:'等待接触稳定',accessory:'服饰移动',fixture:'附近设备移动',prop:'附近物品移动'}
 const clock={}
 let run=null,last=null,badge=null
 const round=v=>Math.round(v*100)/100
 function device(){
  // Family and major version only. Do not include raw UA, saved data,
  // pointer coordinates, GPU identifiers or page URLs in shared files.
  const ua=navigator.userAgent||''
  const browser=ua.match(/(?:EdgA?|OPR|Firefox|FxiOS|SamsungBrowser|CriOS)\/\d+/)||ua.match(/(?:Chrome|Version)\/\d+/)
  const platform=ua.match(/Android \d+|(?:iPhone )?OS \d+_|Windows NT|Macintosh|Linux/)
  return {platform:platform?.[0].replace('_','')||'unknown',browser:browser?.[0]||'unknown',
   viewport:[innerWidth,innerHeight],pixelRatio:round(devicePixelRatio),touch:coarseScreen}
 }
 function options(){
  return {scene:s.locations?.active||'ward',quality:s.quality,rate:s.economy?'save':s.fastFrames?'fast':'auto',
   adaptive:s.far!==false,motion:!!s.motion,pixel:!!s.pixel,liveMeter:!!frameMeter,
   physicsBudgetMs:simulation.webBudget||null,meshWasm:!!avatar.patient.accelerated,
   cameraDistance:Math.round(avatar.controls.state.distance),bed:!s.roomHidden?.bed,
   posture:simulation.postures?.kind||null,physicsSleep:s.physicsSleep!==false,sectionOrgans:s.sectionOrgans!==false,
   freeChains:simulation.dynamic.filter(c=>c.free).length,bodyBands:typeof trunk==='undefined'?null:trunk.bands.length}
 }
 function menu(){
  openPanel('快速性能测试','<p>使用当前场景和画质。请保持页面在前台，切换应用或打开菜单会提前结束。</p>')
  const auto=button('自动测试 <span>12 秒</span>',()=>start('auto'))
  auto.id='benchAuto'
  auto.insertAdjacentHTML('afterend','<p>静置 3 秒，转动镜头 6 秒，再回稳 3 秒。结束时恢复视角。触碰画面可中止。</p>')
  const live=button('实操测试 <span>20 秒</span>',()=>start('manual'))
  live.id='benchManual'
  live.insertAdjacentHTML('afterend','<p>可正常操作游戏。建议切到拖动，抬起角色再松手，等 3 秒后重复。操作照常生效。</p>')
  if(last)button('查看上次报告',()=>result(last)).id='benchPrevious'
  button('返回设置',settings)
  panel.insertAdjacentHTML('beforeend','<p>报告只保留在本页，刷新后清除。仅含性能、画质、场景及基础设备信息，不含存档，不自动上传。</p>')
 }
 function start(mode){
  clearBadge()
  dialog.close()
  const auto=mode==='auto',state=avatar.controls.state
  run={auto,limit:auto?12000:20000,begin:null,phase:'',previous:null,rows:[],held:false,until:-1,
   origin:{turn:state.turn,tilt:state.tilt},meta:{mode,version:document.documentElement.dataset.version,
    createdAt:new Date().toISOString(),device:device(),settings:options()}}
  simulation.profile=webTrace()
  simulation.profile.reset(performance.now())
  run.worker={...simulation.skin?.worker}
  badge=document.createElement('div')
  badge.id='benchRun'
  badge.innerHTML='<span>准备中</span><button type="button">结束</button><i></i>'
  badge.querySelector('button').onclick=()=>finish('stopped',true)
  el('game').append(badge)
  if(auto)for(const event of ['pointerdown','wheel','keydown'])document.addEventListener(event,interrupt,true)
  frameBudget.request(performance.now(),true)
 }
 function interrupt(e){
  if(!badge?.contains(e.target))finish('interaction',false)
 }
 function clearBadge(){badge?.remove();badge=null}
 function finish(reason,show){
  if(!run)return
  const done=run
  run=null
  simulation.profile=null
  if(done.auto){
   for(const event of ['pointerdown','wheel','keydown'])document.removeEventListener(event,interrupt,true)
   Object.assign(avatar.controls.state,done.origin)
   avatar.controls.place()
   frameBudget.request(performance.now(),true)
  }
  clearBadge()
  const report=webBenchReport(done,reason)
  if(!report){if(show)menu();return}
  last=report
  if(show&&!dialog.open){result(report);return}
  // Never release an ongoing grip by opening a modal at the time limit.
  if(!dialog.open&&!document.hidden){
   badge=document.createElement('div')
   badge.id='benchRun'
   badge.innerHTML='<button type="button">查看报告</button><button type="button" aria-label="收起报告">收起</button>'
   badge.firstElementChild.onclick=()=>result(report)
   badge.lastElementChild.onclick=clearBadge
   el('game').append(badge)
  }
 }
 function before(t){
  if(!run)return false
  if(dialog.open){finish('menu',false);return false}
  run.sleepChecks=restIsland.steps||0
  const elapsed=t-(run.begin??t)
  if(run.auto){
   const sweep=elapsed>=3000&&elapsed<9000
   const angle=sweep?(elapsed-3000)*Math.PI/3000:0
   const state=avatar.controls.state
   state.turn=run.origin.turn+.58*Math.sin(angle)
   state.tilt=run.origin.tilt+.21*(1-Math.cos(angle))
   run.phase=sweep?'orbit':elapsed<3000?'baseline':'recovery'
   return sweep
  }
  const held=!!(grab||avatar.controls.carrying)
  if(!held&&run.held)run.until=t+3000
  run.held=held
  run.phase=held?'drag':t<run.until?'release':actions.active||avatar.workshop?.active?'tool':avatar.controls.moving?'view':'free'
  return false
 }
 function record(t,timing,end){
  if(!run)return
  const a=run
  a.begin??=t
  const at=t-a.begin,prev=a.previous
  if(prev&&round(at)>prev.at){
   prev.ms=round(at-prev.at)
   a.rows.push(prev)
  }
  if(at>=a.limit){
   finish('complete',a.auto||!(a.held||avatar.controls.moving||actions.active||avatar.workshop?.active))
   return
  }
  const p=simulation.profile
  const solves=Math.max(0,(simulation.steps||0)-((restIsland.steps||0)-a.sleepChecks))
  const row=a.previous={at:round(at),ms:0,phase:a.phase,physics:round(timing.stepped-timing.start),
   deform:round(timing.posed-timing.stepped),draw:round(end-timing.posed),
   width:timing.width,height:timing.height,tool:a.phase==='tool'?s.selected:null,
   contacts:solves?Math.max(p.peak,simulation.contacts||0):0,steps:simulation.steps||0,
   solves,
   dropped:(simulation.dropped||0)-timing.prior,quiet:+frameBudget.quiet,limited:+frameBudget.limited,sleep:+!!restIsland.asleep,
   compact:simulation.compactSteps||0,wake:p.reason||'none',cached:p.cached,sustained:+!!simulation.webLoad,
   speed:round(restIsland.speed||0),travel:round(restIsland.travel||0),passes:p.passes,local:p.local,reused:p.reused}
  for(const key of webSpans)row[key]=round(p.values[key])
  for(const key of collisionKeys)row['ms_'+key]=round(p.collisions[key])
  for(const key of surfaceKeys)row['ms_'+key]=round(p.surfaces[key])
  let submitted=0
  for(const key of renderKeys){
   if(key==='viewSetup')continue
   submitted+=p.render[key]
   row['ms_'+key]=round(p.render[key])
  }
  row.ms_viewSetup=round(Math.max(0,end-timing.posed-submitted))
  if(typeof trunk!=='undefined')for(const d of trunk.bands||[]){
   if(d.frame?.bow?.active)p.curvedBands++
   if(d.frame?.turned)p.turnedBands++
  }
  for(const key of workKeys)row[key]=p[key]||0
  const worker=simulation.skin?.worker
  row.workerState=worker?.state||'idle'
  for(const key of ['sent','completed','late']){
   const now=worker?.[key]||0
   row[key==='sent'?'queued':key]=Math.max(0,now-(a.worker[key]||0))
   a.worker[key]=now
  }
  const second=Math.floor(at/1000)
  if(a.second!==second||a.label!==a.phase){
   a.second=second;a.label=a.phase
   badge.querySelector('span').textContent=(a.auto?labels[a.phase]:'实操')+' · '+(a.limit/1000-second)+' 秒'
   badge.style.setProperty('--done',100*at/a.limit+'%')
  }
 }
 function result(report){
  clearBadge()
  const {summary:m,phases,settings:config}=report
  const tag=report.mode==='auto'?'自动':'实操'
  const details=Object.entries(phases).map(([id,v])=>'<tr><th scope="row">'+labels[id]+'</th><td>'+v.fps.toFixed(1)+'</td><td>'+Math.round(v.p95Ms)+'</td><td>'+v.physicsMs.toFixed(1)+'</td><td>'+v.deformMs.toFixed(1)+'</td></tr>').join('')
  const name={auto:'均衡',light:'轻量',sharp:'高清'}[config.quality]||'默认'
  const title=tag+' · '+name+' · '+(m.durationMs/1000).toFixed(1)+' 秒'+(report.reason==='complete'?'':' · 提前结束')
  const size=m.minRender.join('×')+(m.minRender.join()===m.maxRender.join()?'':' 至 '+m.maxRender.join('×'))
  const parts=webSpans.map((k,i)=>[webSpanNames[i],m.partsMs[k]]).sort((a,b)=>b[1]-a[1])
  const top=parts.filter(p=>p[1]>=.01).slice(0,4).map(([k,v])=>k+' '+v.toFixed(2)+' ms').join('、')
  function costs(keys,labels,mean,peak){
   return keys.map((k,i)=>[labels[i],mean[k],peak[k]]).filter(v=>v[1]||v[2]).sort((a,b)=>b[1]-a[1])
    .map(([label,v,p95])=>'<tr><td>'+label+'</td><td>'+v.toFixed(2)+'</td><td>'+p95.toFixed(2)+'</td></tr>').join('')
  }
  const breakdown=costs(collisionKeys,collisionLabels,m.collisionMs,m.collisionP95Ms)
  const surfaces=costs(surfaceKeys,surfaceLabels,m.surfaceMs,m.surfaceP95Ms)
  const render=costs(renderKeys,renderLabels,m.renderMs,m.renderP95Ms)
  const shape=costs(webSpans.slice(4),webSpanNames.slice(4),m.partsMs,m.partsP95Ms)
  const w=m.work
  const calm=phases.recovery||phases.release||phases.free
  const why=calm&&Object.keys(calm.wake).filter(k=>causes[k]).sort((a,b)=>calm.wake[b]-calm.wake[a])[0]
  const stage=phases.recovery?'回稳':phases.release?'松手后':'其他时间'
  openPanel('性能报告','<section id="benchReport"><p>'+title+'</p>'+
   '<div class="benchStats"><div>平均 FPS<b>'+m.fps.toFixed(1)+'</b></div><div>P95 帧时<b>'+Math.round(m.p95Ms)+' ms</b></div><div>接触峰值<b>'+m.peakContacts+'</b></div></div>'+
   '<table aria-label="分阶段性能，时间单位毫秒"><thead><tr><th>阶段</th><th>FPS</th><th>P95</th><th>物理</th><th>形变</th></tr></thead><tbody>'+details+'</tbody></table>'+
   '<p>物理时间覆盖率 '+(m.timeCoveragePct==null?'暂无数据':m.timeCoveragePct+'%')+'，累计丢步 '+m.droppedSteps+'。完整求解 '+m.fullSteps+' 步，帧间简化求解 '+m.compactSteps+' 步，休眠 '+m.restSteps+' 步。</p>'+
   (config.physicsSleep===false?'<p>本次测试已关闭角色物理休眠。</p>':
    calm?'<p>'+stage+'阶段有 '+calm.sleepFrames+' / '+calm.frames+' 帧处于休眠'+(why?'，未休眠的常见原因是'+causes[why]:'')+'。</p>':'')+
   (m.droppedSteps?'<p>超出计算预算 '+m.work.budgetDrops+' 步，长帧超限 '+m.work.stallDrops+' 步。跳过的步数会使模拟时间变慢。</p>':'')+
   (config.physicsSleep!==false?'<p>累计分区休眠步数为四肢 '+m.localChains+'、躯干分段 '+m.work.sleepBands+'、头部 '+m.work.sleepHeads+'。</p>':'')+
   (breakdown?'<details><summary>碰撞耗时明细 · 每帧毫秒</summary><table><thead><tr><th>类别</th><th>平均</th><th>P95</th></tr></thead><tbody>'+breakdown+'</tbody></table><p>这些耗时已包含在物理时间内。共检测 '+m.work.testedPairs+' 对，局部头部复查 '+m.work.headPasses+' 轮。</p></details>':'')+
   (surfaces?'<details><summary>接触面计算明细 · 每帧毫秒</summary><table><thead><tr><th>类别</th><th>平均</th><th>P95</th></tr></thead><tbody>'+surfaces+'</tbody></table>'+
    '<p>以上耗时已计入各阶段，无需与碰撞耗时相加。头部局部生成 '+w.headWindows+' 次，其中分区计算 '+w.headSparse+' 次。完整生成 '+w.headFull+' 次，其中越界补全 '+w.headExpanded+' 次。</p>'+
    '<p>批量提交 '+w.batchPoints+' 个采样点，逐点路径收到 '+w.scalarPoints+' 个，提前排除 '+w.prunedPoints+' 个。重复提交按次计数。</p></details>':'')+
   (shape?'<details><summary>形变耗时明细 · 每帧毫秒</summary><table><thead><tr><th>部位</th><th>平均</th><th>P95</th></tr></thead><tbody>'+shape+'</tbody></table>'+
    '<p>屈膝接触批量求解 '+w.foldBatches+' 次，复用接触候选列表 '+w.regionReuses+' 次，复用手臂采样行 '+w.reusedArmRows+' 次。器官和腔壁弯曲累计更新 '+w.bentVertices+' 个顶点。</p></details>':'')+
   (render?'<details><summary>绘制提交明细 · 每帧毫秒</summary><table><thead><tr><th>阶段</th><th>平均</th><th>P95</th></tr></thead><tbody>'+render+'</tbody></table>'+
    '<p>共更新神态 '+w.portraitFrames+' 帧、阴影 '+w.shadowFrames+' 帧。这里记录主线程提交与等待时间，无法直接测量 GPU 执行时间。</p></details>':'')+
   (top?'<p>每帧主要耗时为'+top+'。</p>':'')+
   '<p>渲染尺寸 '+size+'。时间单位为毫秒。P95 表示 95% 的帧间隔不超过该值。平均绘制提交 '+m.drawSubmitMs.toFixed(1)+' 毫秒，复用形变 '+m.cachedPoseFrames+' 帧。</p>'+
   (m.quietFrames?'<p>有 '+m.quietFrames+' 帧处于静止降频，建议对比操作阶段。</p>':'')+
   (report.mode==='manual'&&!phases.release?'<p>未采集到松手阶段。可再测一次，拖动角色后松手并等待 3 秒。</p>':'')+
   '<p role="status">下载 JSON 发到对话，或复制报告粘贴。数据只在本机生成。</p></section>')
  const status=panel.querySelector('[role="status"]')
  const text=JSON.stringify(report)
  const filename='undying-perf-'+report.createdAt.replace(/[^0-9]/g,'').slice(0,14)+'.json'
  const file=new Blob([text],{type:'application/json'})
  button('下载报告 <span>JSON · '+Math.ceil(file.size/1024)+' KB</span>',()=>{
   try{
    const link=document.createElement('a')
    link.href=URL.createObjectURL(file);link.download=filename
    panel.append(link);link.click();link.remove()
    setTimeout(()=>URL.revokeObjectURL(link.href),60000)
    status.textContent='已请求下载。如果没有保存提示，可复制报告。'
   }catch{status.textContent='此浏览器未能下载，请复制报告。'}
  }).id='benchDownload'
  const {trace,...compact}=report
  const copy=button('复制精简报告',async()=>{
   const summary=JSON.stringify(compact)
   try{await navigator.clipboard.writeText(summary);status.textContent='已复制，可粘贴到对话中。'}
   catch{
    if(!panel.contains(copy))return
    const field=document.createElement('textarea')
    field.value=summary;field.readOnly=true;field.id='benchCopyText'
    field.setAttribute('aria-label','精简性能报告')
    copy.after(field);copy.disabled=true;field.focus();field.select()
    status.textContent='请长按下方文本复制。'
   }
  })
  copy.id='benchCopy'
  button('重新测试',menu)
  button('返回设置',settings)
 }
 return {clock,get active(){return !!run},before,record,finish,menu}
}
