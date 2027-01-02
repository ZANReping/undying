// The thoracic damage mask uses stable numeric indices. Keep the cranial
// catalogue keyed by name so extending it cannot reinterpret an old wound.
const headOrgans={
 rightBrain:['右脑','神经',1,'rightBrain','右侧大脑半球。病房中可以分别移出和复原左右半球。'],
 leftBrain:['左脑','神经',1,'leftBrain','左侧大脑半球。两侧之间是大脑纵裂和大脑镰。'],
 hind:['小脑','神经',1,'hind','位于脑干后方，表面可见细密的叶片。'],
 core:['脑干','神经',1,'core','脑干位于小脑前方，向下与脊髓相接。'],
 falx:['大脑镰','神经',1,'falx','大脑镰是两侧大脑半球之间的硬脑膜褶。'],
 callosum:['胼胝体','神经',1,'callosum','两侧大脑半球之间的弓形结构由神经纤维组成。'],
 diencephalon:['间脑及脑室','神经',1,'diencephalon','间脑在大脑半球深部。这里同时显示邻近脑室的轮廓。'],
 circle:['脑底动脉环','神经',1,'circle','位于脑底的血管环连接前、后循环。'],
 rightEye:['右眼球','视觉',3,'','眼球剖面从角膜和晶状体延伸至视网膜与视神经。'],
 leftEye:['左眼球','视觉',3,'','点「一起看」查看眼球与眼外肌、视神经的空间关系。'],
 tract:['视神经与眼外肌','视觉',2,'tract','左右视神经向后汇合至视交叉。'],
 oral:['舌与上腭','口腔',4,'oral','舌背沿中线有浅沟，上方可见腭皱襞与悬雍垂。'],
 arches:['腭弓与扁桃体','口腔',4,'arches','两对腭弓之间是腭扁桃体，后方接入口咽。'],
 glands:['唾液腺','口腔',4,'glands','可分别辨认腮腺、下颌下腺、舌下腺及导管。'],
 maxilla:['上颌骨','口腔',4,'maxilla','上颌牙槽突包绕上牙根，腭突构成硬腭前部。'],
 jaw:['下颌骨','口腔',4,'jaw','下颌骨支撑下牙弓，左右髁突参与颞下颌关节。'],
 upper:['上牙弓','口腔',4,'upper','切牙、尖牙、前磨牙和磨牙沿牙弓分布。'],
 lower:['下牙弓','口腔',4,'lower','下牙弓随下颌活动，与上牙弓咬合。'],
 pharynx:['咽腔','咽喉',5,'pharynx','鼻咽、口咽和喉咽相连。气道和食道在这里分流。'],
 epiglottis:['会厌与声襞','咽喉',5,'epiglottis','会厌位于舌根后方。下方可以看到成对的声襞。'],
 larynx:['喉部与甲状腺','咽喉',5,'larynx','甲状软骨、环状软骨支撑喉腔，甲状腺两叶分居气管两侧。'],
 trachea:['颈段气管','咽喉',5,'trachea','软骨环向后开放。气管向下分成左右两支主支气管。'],
 cervicalEsophagus:['颈段食管','咽喉',5,'cervicalEsophagus','食管在气管后方。静止时内腔扁平，可见纵向皱襞。']
}
const headGroups={神经:'rightBrain',视觉:'rightEye',口腔:'oral',咽喉:'pharynx'}
function headOrganState(key){
 const gone=outsideBody(key)||key.endsWith('Brain')&&outsideBody('brain')
 const eye=key.endsWith('Eye')&&avatar.patient.eyes.part(key)
 const affected=s.marks.some(m=>m.cranial===key)
 return {gone,eye,affected:gone||affected||eye?.damage>.001}
}
// The inspection camera is read-only. Gestures never call a tool or
// mutate the live rig; all state in this panel is discarded on close.
const organSets=[
 ['全部系统',[]],
 ['循环',['heart','arteries','veins']],
 ['呼吸',['rightLung','leftLung','airway','diaphragm']],
 ['消化',['esophagus','liver','gall','stomach','pancreas','bowel','colon','rectum']],
 ['泌尿',['rightKidney','leftKidney','bladder']],
 ['骨骼',['ribs','spine','pelvis','sacrum']],
 ['淋巴',['spleen']],
 ['盆腔',['pelvis','sacrum','bladder','uterus','rightOvary','leftOvary','rectum']]
]
// Reframe a system using the actual combined mesh bounds. A click on
// an individual part can then isolate it and return to the same system.
function systemCrop(keys,organs){
 const box=new THREE.Box3()
 for(const key of keys){
  const {center,geometry}=organs.part(key)
  box.union(geometry.boundingBox.clone().translate(center))
 }
 const center=box.getCenter(new THREE.Vector3()),size=box.getSize(new THREE.Vector3())
 return [314+center.x,center.y,center.z,Math.max(size.y*1.23,size.x*1.54,size.z*1.52)]
}
function organCamera(f,organs){
 if(f.canal)return [314,254.58,1.05,26.4*f.zoom]
 if(f.wall)return [314,144.4,9+f.wall.spread*18,(100+f.wall.spread*18)*f.zoom]
 if(f.single&&f.pick){
  const part=organs.part(f.pick)
  const {center,geometry}=part
  const r=geometry.boundingSphere.radius
  return [314+center.x,center.y,center.z,Math.max(14,r*2.57)*f.zoom]
 }
 if(f.systemCrop){
  const [x,y,z,span]=f.systemCrop
  return [x,y,z,span*f.zoom]
 }
 const crop=[[189.2,168],[145.1,79.7],[217,109]][f.zone]
 return [314,crop[0],1,crop[1]*f.zoom]
}
function refreshOrganReadings(f,organs){
 const v=organs.state
 const rate=v.bpm?v.bpm+' / 分':'已停止'
 if(f.rate.textContent!==rate)f.rate.textContent=rate
 f.tick.style.setProperty('--impulse',v.bpm?(.58+.42*Math.max(0,1-7*Math.abs(v.pulse-.19))).toFixed(2):'.23')
 const breath=v.bpm?Math.round(v.ventilation*100)+'%':'—'
 if(breath!==f.air.textContent)f.air.textContent=breath
 const label='心率 '+(v.bpm||'—')+'　呼吸 '+breath
 if(f.compact.textContent!==label)f.compact.textContent=label
}
function openOrgans(returnView=null,studyKey=null){
 if(!avatar)return
 const organs=avatar.patient.organs
 openPanel('器官',`
  <div id="organPanel">
   <div class="organStage">
    <canvas width="706" height="856" id="organView" aria-label="旋转或点选器官，双指扭转和缩放，滚轮缩放"></canvas>
    <div class="organStageTop"><select id="organSystem" aria-label="按系统查看" title="按系统筛选"></select><span id="sliceName">整体</span></div>
    <span id="samplePin" hidden aria-hidden="true"></span>
    <span id="sampleState" hidden>可拖动</span>
    <button id="organHome" title="回到正面并重置缩放">↺ 正面</button>
    <div id="organCaption">拖动旋转 · 点选部位</div>
   </div>
   <div class="organConsole">
    <div id="organZones" class="capsules" role="group" aria-label="检视范围">
     <button>整体</button><button>胸腔</button><button>腹腔</button><button id="wallTab" aria-controls="wallTools">胸壁</button>
    </div>
    <div id="wallTools" hidden>
     <div class="wallTitle"><strong>胸壁分层</strong><button id="wallSlice">局部剖视</button><button id="wallAll">全部显示</button></div>
     <div id="wallKeys" class="capsules" role="group" aria-label="显示或隐藏组织层"></div>
     <label class="wallSlider" for="wallSpread"><span>层间距</span><output id="wallValue" for="wallSpread"></output></label>
     <input type="range" min="0" max="100" step="1" id="wallSpread" aria-label="展开胸壁各层">
     <p id="wallHint">点选组织名称可隐藏或显示该层。将层间距调到零可查看原位关系。</p>
    </div>
    <div class="organScope">
     <div><small><i id="pulseDot"></i>心率</small><strong id="organRate">—</strong></div>
     <div><small>呼吸幅度</small><strong id="organAir">—</strong></div>
    </div>
    <div class="organLayer">
     <span>胸廓</span>
     <div id="ribsMode" class="capsules" role="group" aria-label="胸廓外观">
      <button>隐藏</button><button>半透</button><button>显示</button>
     </div>
    </div>
    <label class="organChoose" for="organList">检视部位</label>
    <div class="organSelect">
     <select id="organList" aria-label="检视部位"></select>
     <button id="isolatePart" disabled>单独看</button>
     <button id="tryTissue" title="单独捏取并提起，试验不会改变病房状态" aria-pressed="false">试捏</button>
    </div>
    <div id="canalTools" hidden>
     <button id="canalCut" aria-pressed="false" aria-controls="canalPress">阴道剖面</button>
     <button id="canalMode" aria-pressed="false" hidden></button>
     <label id="canalPress" hidden><span id="canalLabel">受压范围</span><input id="canalDepth" type="range" min="0" max="100" step="1"><output id="canalValue" for="canalDepth"></output></label>
    </div>
    <div id="sampleTools" hidden>
     <div class="sampleKind"><strong id="sampleName"></strong><span id="sampleTexture"></span></div>
     <p id="sampleInfo"></p>
     <button id="sampleLift">轻提一次</button>
     <div class="sampleHint">拖动样本可提起，松手落下。拖动空白处转动视角，双指缩放。夹住时可用另一指上下滑动或滚轮调高度。</div>
    </div>
    <div id="organStatus" aria-live="polite">
     <div><strong></strong><span></span></div>
     <div id="organBar"><i></i></div>
     <p></p>
    </div>
    <div id="organChanges" hidden><small>受影响的部位</small><div></div></div>
    <button id="inspectBody">‹　返回人物模型</button>
   </div>
  </div>`)
 el('close').insertAdjacentHTML('beforebegin','<button id="inspectHead">头部结构 ↗</button><span id="quickVitals"></span>')
 organs.ensure();organs.sync()
 const f=organFocus={yaw:.13,pitch:.034,roll:0,zoom:1,zone:0,cage:0,system:0,visibleParts:null,systemCrop:null,pick:'',single:false,
  compact:el('quickVitals'),rate:el('organRate'),air:el('organAir'),tick:el('pulseDot')}
 // Re-use the exterior viewing angle when checking what lies below
 // the garment. The internal view has its own crop and can turn freely.
 if(returnView){
  const {yaw,pitch,roll}=returnView
  Object.assign(f,{yaw,pitch,roll})
  el('inspectBody').textContent='‹　返回上身视角'
 }
 const view=el('organView'),list=el('organList'),solo=el('isolatePart'),changes=el('organChanges')
 const status=el('organStatus'),bar=el('organBar'),zones=el('organZones').querySelectorAll('button:not(#wallTab)')
 const modes=el('ribsMode').querySelectorAll('button'),labels=['整体','胸腔','腹腔']
 const filter=el('organSystem'),bench=el('tryTissue'),home=el('organHome')
 for(const [i,[name]] of organSets.entries())filter.add(new Option(i&&name!=='盆腔'?name+'系统':name,i))
 for(const k of Object.keys(headGroups))filter.add(new Option(k+' · 头颈',k))
 const wallTab=el('wallTab'),spread=el('wallSpread')
 const wallKeys=wallNames.map((name,i)=>{
  const key=document.createElement('button')
  key.textContent=name
  el('wallKeys').append(key)
  viewerAction(key,()=>{
   if(!f.wall)return
   f.wall.shown^=1<<i
   if(!f.wall.shown&&!f.cage)f.cage=2
   update()
  })
  return key
 })
 const changed=organs.state.affected
 const buttons=[]
 const mark=(button,on)=>button.setAttribute('aria-pressed',String(!!on))
 const value=part=>Math.max(0,100-Math.round(100*part.damage))
 function fit(){f.roll=f.yaw=f.pitch=0;f.zoom=1}
 function leaveSection(){
  if(!f.canal)return
  Object.assign(f,f.canal.previous)
  f.canal=null;f.lastStill=null
 }
 const cut=el('canalCut'),depth=el('canalDepth'),mode=el('canalMode'),workshop=avatar.workshop
 const tool=workshop?.silicone
 function sectionControls(){
  const c=f.canal,live=c.live
  const value=Math.round(live?tool.current.cfg.depth:c.depth*100)
  depth.value=value
  el('canalValue').value=value+'%'
  el('canalLabel').textContent=live?'工具深度':'受压范围'
  el('sliceName').textContent=live?'实时纵剖 · 到达 '+Math.round(live.depth*100)+'%':'阴道纵剖 · 示意'
  el('organCaption').textContent=live?'拖动旋转 · 双指缩放 · 滑杆联动工具':'内壁 · 拖动旋转 · 双指缩放'
  mode.hidden=!tool?.section
  mark(mode,live)
  mode.textContent=live?'独立试调':'恢复联动'
 }
 f.syncSection=t=>{
  tool?.advanceWall(t,true)
  const c=f.canal
  if(!c?.live)return
  if(!tool.section){c.live=null;sectionControls();f.lastStill=null;return}
  c.live=tool.section
  if(c.version!==c.live.version){
   c.version=c.live.version;c.depth=c.live.depth;c.radius=c.live.radius
   sectionControls();f.lastStill=null
  }
 }
 function toggleSection(){
  if(f.canal)leaveSection()
  else if(f.pick==='uterus'&&!f.study){
   const {yaw,pitch,roll,zoom,single}=f
   const live=tool?.section
   f.canal={previous:{yaw,pitch,roll,zoom,single},live,depth:live?.depth??bodyTissue.canalDepth,radius:live?.radius||3*bodyTissue.shaft||2.46}
   f.single=true;fit();f.lastStill=null
  }
  update()
 }
 viewerAction(cut,toggleSection)
 viewerAction(mode,()=>{
  if(!f.canal||!tool?.section)return
  const c=f.canal
  c.live=c.live?null:tool.section
  c.depth=tool.section.depth;c.radius=tool.section.radius
  c.version=-1;f.lastStill=null
  sectionControls()
 })
 depth.oninput=()=>{
  if(!f.canal)return
  if(f.canal.live){
   workshop.adjustDepth(+depth.value)
   f.canal.depth=tool.section.depth;f.canal.radius=tool.section.radius
  }else f.canal.depth=+depth.value/100
  sectionControls()
  f.lastStill=null
 }
 depth.onchange=()=>{if(f.canal?.live)save()}
 function headView(){
  const key=f.extra,[name,family,mode,layer,note]=headOrgans[key]
  const {gone,affected,eye}=headOrganState(key)
  f.mode=eye&&!f.single?2:mode;f.revision=(f.revision||0)+1
  f.alone=f.single&&layer
  f.shown=new Set(f.alone?[layer]:headViews[f.mode][4])
  f.spread=f.alone?0:eye&&f.single?.15:.054
  filter.value=family;filter.disabled=false
  list.value=key
  for(const b of zones)mark(b,false)
  for(const [button,k] of buttons)mark(button,k===key)
  mark(wallTab,false);el('wallTools').hidden=true
  el('organPanel').classList.remove('wallStudy','testing')
  for(const id of ['sampleState','sampleTools'])el(id).hidden=true
  solo.disabled=false;mark(solo,f.single)
  solo.textContent=f.single?'一起看':'单独看'
  bench.disabled=false;bench.textContent='分层';bench.title='展开组织层';mark(bench,false)
  home.textContent='↺ 复位'
  el('sliceName').textContent=family+' · '+(eye&&f.single?'眼球剖面':f.single?'单独':'原位')
  el('organCaption').textContent=name+'　/　拖动旋转'
  status.querySelector('strong').textContent=name
  status.querySelector('span').textContent=gone?'已移出':eye?Math.max(0,100-Math.round(100*eye.damage))+'%':affected?'受损':'原位参考'
  status.classList.toggle('alert',!!affected)
  bar.hidden=!eye||gone
  if(eye)bar.firstElementChild.style.width=clamp(100-100*eye.damage,0,100)+'%'
  status.querySelector('p').textContent=gone?'此处显示原位参考。可在病房用再生针复原。':note
 }
 function setExtra(key,together=false){
  leaveStudy();system(0)
  f.pick='';f.extra=key;f.single=!together;f.camera=null;f.lastStill=null
  const mode=headOrgans[key][2]
  fit();f.yaw=headViews[mode][1];f.pitch=headViews[mode][2]
  update()
 }
 function update(){
  el('organPanel').querySelector('.organLayer').hidden=!!(f.extra||f.canal)
  el('canalTools').hidden=f.pick!=='uterus'||!!f.study
  mark(cut,f.canal)
  cut.textContent=f.canal?'退出剖面':'阴道剖面'
  el('canalPress').hidden=!f.canal
  mode.hidden=!f.canal||!tool?.section
  if(f.extra){headView();return}
  bench.title='单独捏取并提起，试验不会改变病房状态'
  const part=f.pick?organs.part(f.pick):null
  const one=!!part&&f.single
  const entry=part&&organLibrary[part.index]
  const percentage=part?value(part):100
  zones.forEach((b,j)=>mark(b,f.zone===j&&!one&&!f.system&&!f.wall))
  mark(wallTab,!!f.wall)
  el('organPanel').classList.toggle('wallStudy',!!f.wall)
  el('wallTools').hidden=!f.wall
  if(f.wall){
   const {spread:value,shown}=f.wall
   spread.value=Math.round(100*value)
   el('wallValue').textContent=value?spread.value+'%':'原位'
   mark(el('wallSlice'),f.wall.windowed)
   el('wallAll').disabled=shown===15&&f.cage===2&&!f.wall.windowed
   wallKeys.forEach((btn,i)=>{
    btn.style.setProperty('--swatch',(s.detail?wallTints:wallMuted)[i])
    mark(btn,shown&(1<<i))
   })
  }
  filter.value=f.system
  filter.disabled=one
  modes.forEach((b,j)=>{
   mark(b,f.cage===j)
   b.disabled=one||!!f.system||!!(f.wall&&!f.wall.shown&&!j)
  })
  buttons.forEach(([button,key])=>mark(button,key===f.pick))
  solo.disabled=!part;mark(solo,one)
  const study=!!f.study
  mark(bench,study)
  bench.disabled=!!part&&organBone(part.index)
  bench.textContent=study?'退出试捏':'试捏'
  solo.textContent=study?'单独看':one?'一起看':'单独看'
  mark(solo,one&&!study)
  home.textContent=study?'↺ 复位':'↺ 正面'
  home.title=study?'重置样本形态和角度':'回到正面并重置缩放'
  el('organPanel').classList.toggle('testing',study)
  for(const id of ['sampleState','sampleTools'])el(id).hidden=!study
  if(study){
   const {give,recoil}=part.response
   const material=give>.85?'很软':give>.65?'柔软':give>.45?'适中':'紧实'
   const recovery=recoil<.12?'舒缓回弹':recoil<.2?'自然回弹':'快速回弹'
   el('sampleName').textContent=entry[1]
   el('sampleTexture').textContent=material+' · '+recovery
   el('sampleInfo').textContent=part.wall?(part.key==='bowel'?
    '夹住一处，观察相邻的肠袢如何逐段展开。两端可以独立垂落。':part.key==='colon'?
    '管壁较厚，转弯更圆缓。提起横段，观察两端的下垂和褶皱。':'管壁有弹性，松手后沿长度逐段弯曲、贴合台面。'):
    ({lung:'表面细密多孔。提起时肺叶柔软下坠，落地时会摊开。',muscle:'纤维随拉力转向，解除受力后较快恢复原形。',
    capsule:'外膜平滑，整体较紧实，受力时表面有小幅形变。',ring:'软骨环保持管径，分叉处可以轻微弯曲。',
    vessel:'管壁有韧性，分支会随牵拉方向产生滞后。',gland:'细小分叶随周围组织移动，受压时轮廓轻微铺展。',
    sac:'柔软的囊壁在提起时向夹点聚拢，松手后会自然展开。'})[part.response.finish]
  }
  list.value=f.pick
  el('sliceName').textContent=f.wall?'胸壁 · 结构示意':study?'独立样本 · 不存档':one?'单独 · '+entry[1]:f.system?f.visibleParts.size+' 组结构':labels[f.zone]
  el('organCaption').textContent=f.wall?'拖动旋转 · 双指缩放':study?entry[1]+'　/　拖动试捏':part?entry[1]+'　/　'+entry[2]:'拖动旋转 · 点选部位'
  const subset=f.visibleParts?changed.filter(m=>f.visibleParts.has(m.key)):changed
  const n=f.visibleParts?.size??organLibrary.length
  status.querySelector('strong').textContent=part?(outsideBody(part.key)?'已移出':'完整度'):subset.length?'有局部损伤':'状态完整'
  status.querySelector('span').textContent=part?(outsideBody(part.key)?'离体':percentage+'%'):subset.length+' / '+n+' 受影响'
  status.classList.toggle('alert',part?percentage<100:!!subset.length)
  bar.hidden=!part;bar.firstElementChild.style.width=percentage+'%'
  status.querySelector('p').textContent=part?(outsideBody(part.key)?'此处显示原位参考。可在病房用再生针接回。':entry[3]):f.visibleParts?
   [...f.visibleParts].map(k=>organLibrary[organs.part(k).index][1]).join('、')+'。':
   '点选部位或用左上角菜单查看各系统。双指扭转或捏合，滚轮缩放。'
  if(f.canal){
   sectionControls()
   status.querySelector('p').textContent='下方为入口，上端围绕宫颈形成穹窿。拉动滑杆可观察横向皱襞随受压范围变化。剖面试调不影响场景和存档。'
  }
 }
 function system(i){
  leaveSection()
  if(f.extra){
   f.extra=null;f.alone=null;f.single=false;f.last=f.lastStill=null;f.camera=null
   view.width=706;view.height=856
  }
  if(f.wall){
   f.cage=f.wall.restore;f.wall=null
  }
  f.system=i
  const keys=organSets[i][1]
  f.visibleParts=i?new Set(keys):null
  f.systemCrop=i?systemCrop(keys,organs):null
  if(i){
   if(!f.restore)f.restore={cage:f.cage,zone:f.zone}
   f.cage=keys.includes('ribs')?2:0
   f.zone=0
  }else if(f.restore){
   Object.assign(f,f.restore);f.restore=null
  }
 }
 filter.onchange=()=>{
  if(headGroups[filter.value]){setExtra(headGroups[filter.value],true);return}
  system(+filter.value)
  f.pick='';f.single=false;fit();update()
 }
 function leaveStudy(){
  if(!f.study)return
  f.study.dispose();f.study=null;f.lastStill=null;fit()
 }
 function enterStudy(key){
  leaveSection()
  leaveStudy()
  const part=key&&organs.part(key)
  f.pick=part&&!organBone(part.index)?key:'bowel'
  system(0);f.single=true
  f.study=makeSpecimen(THREE,avatar,f,organs.part(f.pick),view)
  update()
 }
 function choose(key){
  leaveSection()
  if(Object.hasOwn(headOrgans,key)){setExtra(key);return}
  if(f.extra){system(0);fit()}
  if(f.study){
   leaveStudy()
   if(key&&!organBone(organs.part(key).index)){enterStudy(key);return}
  }
  if(key&&f.visibleParts&&!f.visibleParts.has(key)){system(0);fit()}
  f.pick=key||''
  if(!f.pick)f.single=false
  if(key==='ribs'&&!f.system)f.cage=2
  if(f.single)fit()
  if(!f.single&&key){
   // An item picked from outside the current crop must be visible.
   const {center}=organs.part(key)
   if(f.zone===1&&center.y>172||f.zone===2&&center.y<165){f.zone=0;fit()}
  }
  update()
 }
 list.add(new Option('全部结构',''))
 const families=new Map()
 for(const [key,name,family] of organLibrary){
  if(!families.has(family)){
   const group=document.createElement('optgroup')
   group.label=family;list.add(group);families.set(family,group)
  }
  const hit=organs.part(key).damage>0
  families.get(family).append(new Option((outsideBody(key)?'移出 · ':hit?'● ':'')+name,key))
 }
 for(const [key,[name,family]] of Object.entries(headOrgans)){
  const tag='头颈 · '+family
  if(!families.has(tag)){
   const group=document.createElement('optgroup')
   group.label=tag;list.add(group);families.set(tag,group)
  }
  const {gone,affected}=headOrganState(key)
  families.get(tag).append(new Option((gone?'移出 · ':affected?'● ':'')+name,key))
  if(affected){
   const b=document.createElement('button')
   b.textContent=name+(gone?' · 移出':' · 受损')
   viewerAction(b,()=>choose(key))
   changes.lastElementChild.append(b);buttons.push([b,key])
  }
 }
 list.onchange=()=>choose(list.value)
 for(const part of changed){
  const b=document.createElement('button')
  b.textContent=organLibrary[part.index][1]+(outsideBody(part.key)?' · 移出':' '+value(part)+'%')
  viewerAction(b,()=>choose(f.pick===part.key?'':part.key))
  changes.lastElementChild.append(b);buttons.push([b,part.key])
 }
 changes.hidden=!buttons.length
 function showWall(){
  leaveStudy();system(0)
  f.pick='';f.single=false;f.zone=1
  f.wall={spread:.8,shown:15,windowed:true,restore:f.cage};f.cage=2
  f.visibleParts=new Set(['ribs'])
  fit();f.yaw=-.98;f.pitch=.32
  update()
 }
 viewerAction(wallTab,showWall)
 spread.oninput=()=>{
  if(!f.wall)return
  f.wall.spread=+spread.value/100
  el('wallValue').textContent=+spread.value?spread.value+'%':'原位'
 }
 viewerAction(el('wallSlice'),()=>{if(f.wall){f.wall.windowed=!f.wall.windowed;f.wall.shown|=8;update()}})
 viewerAction(el('wallAll'),()=>{if(f.wall){f.wall.windowed=false;f.wall.shown=15;f.cage=2;update()}})
 zones.forEach((b,i)=>viewerAction(b,()=>{system(0);f.zone=i;fit();choose('')}))
 modes.forEach((b,i)=>viewerAction(b,()=>{f.cage=i;if(f.pick==='ribs'&&i!==2)f.pick='';update()}))
 viewerAction(solo,()=>{
  if(f.extra){setExtra(f.extra,f.single);return}
  if(!f.pick)return
  if(f.canal){leaveSection();f.single=false}
  else if(f.study)leaveStudy()
  else f.single=!f.single
  fit();update()
 })
 viewerAction(bench,()=>{if(f.extra){
  const key=f.extra
  releaseView();openNeuro(f.mode,()=>openOrgans(returnView,key),'器官');return
 }if(f.study){leaveStudy();update()}else enterStudy(f.pick)})
 viewerAction(el('sampleLift'),()=>f.study?.demonstrate())
 viewerAction(home,()=>{if(f.extra){setExtra(f.extra,!f.single);return}if(f.study)f.study.reset();else fit()})
 function releaseView(){
  leaveStudy()
  if(organFocus===f)organFocus=null
  dialog.removeEventListener('close',releaseView)
 }
 viewerAction(el('inspectHead'),()=>{releaseView();openNeuro()})
 viewerAction(el('inspectBody'),()=>{
  releaseView()
  if(returnView)openModel('fit',returnView)
  else openModel()
 })
 const orbitPointers=inspectionInput(view,f)
 specimenInput(view,f,orbitPointers)
 let start=null
 view.addEventListener('pointerdown',e=>{start=e.isPrimary?e:null})
 view.addEventListener('pointermove',e=>{
  if(start&&Math.hypot(start.clientX-e.clientX,start.clientY-e.clientY)>6)start=null
 })
 view.addEventListener('pointercancel',()=>{start=null})
 view.addEventListener('pointerup',e=>{
  if(!start||e.pointerId!==start.pointerId||!f.camera||f.single||f.wall)return
  start=null
  const {left,top,width,height}=view.getBoundingClientRect()
  const hit=organs.pick(f.camera,2*(e.clientX-left)/width-1,1-2*(e.clientY-top)/height)
  choose(hit===f.pick?'':hit)
 })
 dialog.addEventListener('close',releaseView)
 refreshOrganReadings(f,organs);update()
 if(Object.hasOwn(headOrgans,studyKey))setExtra(studyKey)
 else if(studyKey==='wall')showWall()
 else if(studyKey==='canal'){choose('uterus');toggleSection()}
 else if(studyKey)enterStudy(studyKey)
}
