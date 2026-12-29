// This inspection is isolated from gameplay. Poses, visibility choices and
// exploded views never become saved injuries or alter a loose object's pose.
const headViews=[
 ['颅腔',.47,.73,104,['cap','base','rim','tract','rightBrain','leftBrain','falx','callosum','diencephalon','circle','core','hind','maxilla','jaw','upper','lower','oral']],
 ['脑部',.75,.51,88,['rightBrain','leftBrain','callosum','diencephalon','circle','core','hind','falx']],
 ['眼眶',.79,.26,64,['rim','tract','eyes']],
 ['眼球',1.12,.28,29,['shell','retina','optic','cornea','iris','lens','ciliary','gel']],
 ['口腔',.53,.22,52,['upper','lower','oral','arches','glands','maxilla','jaw','pharynx','epiglottis']],
 ['咽喉',1.12,.07,99,['oral','arches','pharynx','epiglottis','larynx','trachea','cervicalEsophagus']]
]
const headLayerNames={scalp:'头皮边缘',cap:'颅盖',base:'颅底',rim:'眶壁',tract:'视神经',rightBrain:'右半球',leftBrain:'左半球',falx:'大脑镰',callosum:'胼胝体',diencephalon:'间脑',circle:'动脉环',core:'脑干',hind:'小脑',maxilla:'上颌',jaw:'下颌',upper:'上牙弓',lower:'下牙弓',oral:'舌与腭',eyes:'眼球',
 arches:'腭弓',glands:'唾液腺',pharynx:'咽腔',epiglottis:'会厌',larynx:'喉部',trachea:'气管',cervicalEsophagus:'食管',
 shell:'巩膜',retina:'视网膜',optic:'视神经',cornea:'角膜',iris:'虹膜',lens:'晶状体',ciliary:'睫状体',gel:'玻璃体'}
function openNeuro(initial=0,back=null,returnLabel='眼球特写'){
 if(!avatar)return
 openPanel('头部结构',`
   <section id="headStage">
    <canvas id="neuroView" width="880" height="960" aria-label="三维头部剖视，拖动旋转，双指或滚轮缩放"></canvas>
    <div class="headCaption"><span id="headTitle"></span><span class="headActions"><button id="headSplit" aria-pressed="false" hidden>侧剖</button><button id="headReset">↺ 复位</button></span></div>
    <div class="headGesture">拖动旋转　·　双指或滚轮缩放</div>
   </section>
   <div id="headConsole">
    <div id="headTabs" role="group" aria-label="选择结构"></div>
    <div class="headRule"><strong>可见层</strong><button id="headAll">全显</button></div>
    <div id="headLayers" role="group" aria-label="显示或隐藏各层"></div>
    <label for="headSpread">层间距 <output id="headGap"></output></label>
    <input type="range" id="headSpread" min="0" max="100" value="0" step="1" aria-label="展开各层">
    <p id="headInfo" aria-live="polite"></p>
    <button id="headBack"></button>
   </div>`)
 const view=el('neuroView'),tabs=el('headTabs'),list=el('headLayers'),spread=el('headSpread'),all=el('headAll')
 const f=view.study={mode:0,shown:new Set(),revision:0}
 const on=(b,x)=>b.setAttribute('aria-pressed',!!x)
 const defaults=[
  '颅盖已隐藏。展开各层，可从上方查看脑膜和颅底。',
  '左右半球之间是大脑镰。调大层间距可见脑室、脑干和小脑。',
  '眼外肌绕过眼球，视神经从眶后向内延伸，在颅内交叉。',
  '从剖面查看角膜、虹膜和晶状体。半透明的玻璃体后方是视网膜。',
  '隐藏上颌或下颌查看牙根，调整层间距观察舌与上腭。',
  '气管在前，食管在后。转到侧面并展开各层，可查看会厌、声襞及 C 形软骨环。']
 function update(){
  f.spread=Number(spread.value)/100;f.revision++
  el('headGap').value=f.spread?spread.value+'%':'原位'
  for(const b of list.children){
   on(b,f.shown.has(b.dataset.part))
   b.disabled=f.shown.size===1&&f.shown.has(b.dataset.part)
  }
  all.disabled=f.shown.size===list.children.length
 }
 function reset(){
  const [,yaw,pitch]=headViews[f.mode]
  Object.assign(f,{yaw,pitch,roll:0,zoom:1,section:false})
  el('headSplit').hidden=f.mode<4;on(el('headSplit'),false)
  spread.value=[0,15,26,14,7,0][f.mode]
  f.shown=new Set(headViews[f.mode][4])
  if(!f.mode)f.shown.delete('cap')
  el('headInfo').textContent=defaults[f.mode]
  update()
 }
 function selectMode(i){
  f.mode=i
  Array.from(tabs.children).forEach((b,j)=>on(b,j===i))
  el('headTitle').textContent='0'+(i+1)+'　'+headViews[i][0]+' · 结构示意'
  list.replaceChildren()
  for(const key of headViews[i][4]){
   const b=document.createElement('button')
   b.textContent=headLayerNames[key];b.dataset.part=key
   viewerAction(b,()=>{
    if(f.shown.has(key))f.shown.delete(key)
    else f.shown.add(key)
    const name=f.assets?.layers[key]?.name||headLayerNames[key]
    el('headInfo').textContent=(f.shown.has(key)?'显示　':'隐藏　')+name
    update()
   })
   list.append(b)
  }
  reset()
 }
 for(const [i,[title]] of headViews.entries()){
  const b=document.createElement('button')
  b.textContent=title;viewerAction(b,()=>selectMode(i));tabs.append(b)
 }
 spread.oninput=update
 viewerAction(el('headReset'),reset)
 viewerAction(el('headSplit'),()=>{
  if(f.section){
   Object.assign(f,f.back);spread.value=f.gap;f.section=false
   el('headInfo').textContent=defaults[f.mode]
  }else{
   f.back={yaw:f.yaw,pitch:f.pitch,roll:f.roll,zoom:f.zoom}
   f.gap=spread.value;spread.value=0
   Object.assign(f,{yaw:1.49,pitch:-.012,roll:0,zoom:1,section:true})
   el('headInfo').textContent=f.mode===4?'正中矢状剖面，可观察舌背、硬腭、软腭和咽峡。':'正中矢状剖面，沿会厌的前后两侧分别查看喉腔和食管入口。'
  }
  on(el('headSplit'),f.section);update()
 })
 viewerAction(all,()=>{f.shown=new Set(headViews[f.mode][4]);update();el('headInfo').textContent='已显示当前视图的全部组织层。'})
 el('headBack').textContent=back?'‹　返回'+returnLabel:'‹　返回器官'
 viewerAction(el('headBack'),back||(()=>openOrgans()))
 inspectionInput(view,f)
 selectMode(initial)
}
function arrangeNeuro(view,f){
 const {mode,spread:k}=f
 const shifts={
  cap:[0,-42,0],base:[0,2,-3],rim:[0,0,8],tract:[0,-1,-5],eyes:[0,0,24],
  rightBrain:[-14,-12,0],leftBrain:[14,-12,0],core:[0,5,0],hind:[0,12,-10],
  falx:[0,-26,0],callosum:[0,-15,0],diencephalon:[0,-5,1],circle:[0,0,8],maxilla:[0,-12,0],jaw:[0,12,0],lower:[0,9,2],upper:[0,-8,0],oral:[0,1,8],
  arches:[0,-1,2],glands:[0,1,-5],pharynx:[0,-2,-14],epiglottis:[0,-6,7],larynx:[0,3,14],trachea:[0,2,7],cervicalEsophagus:[0,0,-14],
  optic:[0,0,-4],cornea:[0,0,11],iris:[0,0,7],lens:[0,0,4],ciliary:[0,0,1],gel:[0,0,-.54]
 }
 for(const [key,part] of Object.entries(f.assets.layers)){
  part.visible=f.shown.has(key)
  if(f.section&&part.visible&&part.crossSection===undefined)part.crossSection=medianLayer(THREE,part,key)
  if(part.crossSection)part.crossSection.visible=!!f.section
  if(!part.visible)continue
  part.position.set(...(shifts[key]||[0,0,0])).multiplyScalar(k)
  if(mode===4&&['jaw','lower'].includes(key)){
   part.rotation.x=-.43*k;part.position.add(new THREE.Vector3(0,-1,11).multiplyScalar(k))
  }else part.rotation.set(0,0,0)
 }
 if(f.alone&&f.assets.layers[f.alone]){
  const {center,radius}=f.assets.layers[f.alone].geometry.boundingSphere
  const ratio=view.width/view.height
  return [314+center.x,60+center.y,center.z,2.45*radius*f.zoom/Math.min(1,ratio),f.yaw,f.pitch,true,ratio,f.roll]
 }
 const [y,z]=[[0,0],[-5,-4],[9,12+11*k],[0,-2.6+3.5*k],[26,5.4+5*k],[49.5,-.8]][mode]
 const ratio=view.width/view.height
 const span=headViews[mode][3]*(1+[.54,.47,.36,.51,.59,.4][mode]*k)*f.zoom
 return [314,60+y,z,span/Math.min(1,ratio),f.yaw,f.pitch,true,ratio,f.roll]
}
