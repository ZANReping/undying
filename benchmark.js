'use strict'
// One record per presented game frame. Attribute the interval until the
// next frame to the work that preceded it, even across phase changes.
function webBenchStats(rows){
 if(!rows.length)return null
 const dt=rows.map(r=>r.ms).sort((a,b)=>a-b)
 const round=x=>Math.round(x*100)/100
 const sum=key=>rows.reduce((n,r)=>n+r[key],0)
 const mean=key=>round(sum(key)/rows.length)
 const percentile=q=>round(dt[Math.ceil(q*dt.length)-1])
 const duration=sum('ms')
 const sizes=rows.map(r=>[r.width,r.height]).sort((a,b)=>a[0]*a[1]-b[0]*b[1])
 return {frames:rows.length,durationMs:round(duration),fps:round(rows.length*1000/duration),
  p50Ms:percentile(.5),p95Ms:percentile(.95),p99Ms:percentile(.99),maxMs:percentile(1),
  over50:dt.filter(v=>v>50).length,over100:dt.filter(v=>v>100).length,
  physicsMs:mean('physics'),deformMs:mean('deform'),drawSubmitMs:mean('draw'),
  minRender:sizes[0],maxRender:sizes[sizes.length-1],
  solvesPerFrame:mean('solves'),maxSolves:Math.max(...rows.map(r=>r.solves)),
  stepsPerFrame:mean('steps'),droppedSteps:sum('dropped'),peakContacts:Math.max(...rows.map(r=>r.contacts)),
  quietFrames:sum('quiet'),limitedFrames:sum('limited'),sleepFrames:sum('sleep')}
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
 return {schema:'undying.web.performance.v1',...session.meta,reason,summary:webBenchStats(rows),
  phases,withContacts:webBenchStats(rows.filter(r=>r.contacts>0)),timeline,
  slowest:[...rows].sort((a,b)=>b.ms-a.ms).slice(0,8),
  trace:{columns,frames:rows.map(r=>columns.map(k=>r[k]))}}
}
function createWebBenchmark(){
 const labels={baseline:'静置',orbit:'转动镜头',recovery:'回稳',drag:'拖动',release:'松手后 3 秒',tool:'使用工具',view:'视角操作',free:'其他时间'}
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
   cameraDistance:Math.round(avatar.controls.state.distance)}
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
  a.previous={at:round(at),ms:0,phase:a.phase,physics:round(timing.stepped-timing.start),
   deform:round(timing.posed-timing.stepped),draw:round(end-timing.posed),
   width:timing.width,height:timing.height,tool:a.phase==='tool'?s.selected:null,
   contacts:simulation.contacts||0,steps:simulation.steps||0,
   solves:Math.max(0,(simulation.steps||0)-((restIsland.steps||0)-a.sleepChecks)),
   dropped:(simulation.dropped||0)-timing.prior,quiet:+frameBudget.quiet,limited:+frameBudget.limited,sleep:+!!restIsland.asleep}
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
  openPanel('性能报告','<section id="benchReport"><p>'+title+'</p>'+
   '<div class="benchStats"><div>平均 FPS<b>'+m.fps.toFixed(1)+'</b></div><div>P95 帧时<b>'+Math.round(m.p95Ms)+' ms</b></div><div>接触峰值<b>'+m.peakContacts+'</b></div></div>'+
   '<table aria-label="分阶段性能，时间单位毫秒"><thead><tr><th>阶段</th><th>FPS</th><th>P95</th><th>物理</th><th>形变</th></tr></thead><tbody>'+details+'</tbody></table>'+
   '<p>渲染尺寸 '+size+'。时间单位为毫秒。P95 表示 95% 的帧间隔不超过该值。平均绘制提交 '+m.drawSubmitMs.toFixed(1)+' 毫秒，平均每帧 '+m.stepsPerFrame+' 步，其中完整物理求解 '+m.solvesPerFrame+' 次，累计丢步 '+m.droppedSteps+'。</p>'+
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
