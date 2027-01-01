// A gesture is a transaction. The transient surface, instrument and audio
// are discarded together on a camera gesture or a cancelled pointer. Only
// a completed operation persists a trace, even for a multi-segment path.
const bladeStops=[0,.32,.65,1]
function strokePoint(q){
 return q.cap?[26*q.cap.u,26*q.cap.v,0]:[q.x,q.y,q.depthZ??0]
}
function traceLimits(q){
 // Retain the original component when the user hits an existing
 // fragment. Earlier strokes still travel with both halves of a split.
 if(q.cap)return
 if(q.region===3&&trunk.cuts.length){
  const i=trunk.parts.indexOf(trunkPart(q.y))
  return [trunk.cuts[i]?.y??0,trunk.cuts[i+1]?.y??627]
 }
 if(q.c?.edges&&(q.c.before||q.c.after))return [q.c.before?.y??0,q.c.after?.y??627]
 if(q.region===0&&neckJoint.mark&&q.depthZ>-26)return q.p===0?[0,neckLine]:[neckLine,627]
}
function traceDistance(m,q){
 if(!m.trace)return q.cap?Math.hypot(q.cap.u-m.cap.u,q.cap.v-m.cap.v)*26:Math.hypot(q.x-m.x,q.y-m.y)
 const [x,y,z]=strokePoint(q)
 let best=Infinity,a=m.trace[0]
 for(const b of m.trace){
  const u=b[0]-a[0],v=b[1]-a[1],w=b[2]-a[2]
  const k=clamp(((x-a[0])*u+(y-a[1])*v+(z-a[2])*w)/(u*u+v*v+w*w||1),0,1)
  const d=(x-a[0]-k*u)**2+(y-a[1]-k*v)**2+(z-a[2]-k*w)**2
  if(d<best)best=d
  a=b
 }
 return Math.sqrt(best)
}
function traceMatch(m,q){
 if(m.globe!==q.globe||m.cranial!==q.cranial)return false
 // Chest and abdomen share a chart. A continuous stroke crossing the
 // UI label at the waist must have one pair of ends, not two extra tips.
 const shared=m.region===3&&q.region===3&&[3,4].includes(q.p)&&[3,4].includes(m.p)
 if(!!m.cap!==!!q.cap||m.p!==q.p&&!shared)return false
 if(q.cap)return q.cap.free===m.cap.free&&q.cap.y===m.cap.y
 if(!m.spatial||q.depthZ===undefined)return !!m.back===!!q.back
 return m.region===q.region
}
function previousDepth(i,q){
 let previous=0
 for(let j=s.marks.length-1;j>=0;j--){
  const m=s.marks[j]
  if(m.i!==i||!m.trace||!traceMatch(m,q)||!markOnLayer(m,q))continue
  if(q.region===3&&trunkPart(m.y,m.cap)!==trunkPart(q.y,q.cap))continue
  if(q.c?.edges&&segmentAt(root(m.p),m.y)!==q.c)continue
  const d=traceDistance(m,q),r=i===0?2.95:18
  if(d>=r)continue
  let nearest=Infinity,value=0
  const [x,y,z]=strokePoint(q)
  for(const p of m.trace){
   const distance=(p[0]-x)**2+(p[1]-y)**2+(p[2]-z)**2
   if(distance<nearest){nearest=distance;value=p[3]}
  }
  if(m.cloth&&!contactFabric(q))value=throughPower(i,value,true)
  previous=Math.max(previous,value*clamp((r-d)/(.58*r),0,1))
 }
 return previous
}
function createActions(){
 const progress=el('toolProgress'),label=progress.querySelector('span'),meter=progress.querySelector('i')
 const handles=createHandles(indicator)
 const names=['渐深','浅层','中层','深层']
 let contact=null,after=null,hovering=null,revision=0,preview=[],atlasPreview=false,sound=null
 const quant=v=>Math.round(v*100)/100
 const roundDepth=d=>Math.round(clamp(d,0,1)*1000)/1000
 // A pick and a stroke have separate lifetimes. Preview the blade at
 // the same material point throughout depth changes and breathing.
 let plan=null
 const setup=el('bladeSetup'),pin=el('bladePin'),range=el('bladeRange')
 const hint=el('bladeHint'),depthTag=pin.querySelector('b')
 const cursor=new THREE.Vector3()
 function clearPlan(){
  plan=null;setup.hidden=pin.hidden=true;setup.classList.remove('ready')
 }
 function follow(c=plan){
  if(!c?.q){pin.hidden=true;return}
  const a=avatar.patient.surfaceIndex.anchor(c.q,cursor)
  if(!a){pin.hidden=true;return}
  a.project(avatar.controls.camera)
  const x=(a.x+1)*313.5,y=(1-a.y)*313.5
  if(c===plan){
   c.x=x;c.y=y
   setup.classList.toggle('below',y<310)
  }
  pin.hidden=Math.abs(a.z)>1||!roomFrame.contains(x,y)
  pin.style.left=x/6.27+'%';pin.style.top=y/6.27+'%'
  pin.classList.toggle('left',roomFrame.fx(x)>.58)
  pin.classList.toggle('above',y>426)
  const text=Math.round(c.progress*100)+'%'
  if(depthTag.textContent!==text){
   depthTag.textContent=text
   pin.style.setProperty('--depth',text)
  }
 }
 function depth(value){
  if(!plan)return
  plan.value=clamp(value,1,100)
  range.value=Math.round(plan.value)
  plan.progress=+range.value*.01
  el('bladeValue').value=range.value+'%'
  range.setAttribute('aria-valuetext',range.value+'%')
  follow()
 }
 function bladePreset(){
  if(!plan)return
  depth((bladeStops[s.blade]||.32+previousDepth(0,plan.q)*1.065)*100)
 }
 function bladeWheel(wheel){
  if(!plan)return contact?.i===0
  depth(plan.value-clamp(wheel*.05,-16,16))
  return true
 }
 function aim(x,y,q,e){
  const touch=e.pointerType==='touch'
  plan={x,y,q,touch,down:true,i:0,phase:'depth',owner:owned(q)}
  bladePreset()
  hint.textContent=touch?'滑动调深度 · 可直接拖刀尖':'滚轮调深度 · 可直接拖刀尖'
  setup.hidden=false
  say('调好深度后拖动刀尖，或按「下刀」。单点刀尖可短划。')
 }
 range.oninput=()=>depth(+range.value)
 setup.onwheel=e=>{
  e.preventDefault()
  bladeWheel(e.deltaY*(e.deltaMode?16:1))
 }
 viewerAction(el('bladeCancel'),()=>{clearPlan();say('已取消选点。')})
 function shortStroke(){
  if(!plan||plan.down||s.selected!==0||dialog.open)return
  const {x,y,q}=plan
  begin(x,y,q,{confirmed:true});end(x,y,()=>q)
 }
 viewerAction(el('bladeStart'),()=>{
  if(!plan||plan.down||s.selected!==0||dialog.open)return
  plan.phase='ready'
  setup.classList.add('ready')
  hint.textContent=plan.touch?'场内滑动操刀，松手结束':'移回刀尖开始，单击结束'
  say(plan.touch?'在场内滑动即可从刀尖开始，松手结束。':'先把鼠标移回刀尖，再移动划线。单击结束，Esc 取消。')
 })
 function startGuided(e,offset=null){
  const {x,y,q}=plan
  begin(x,y,q,{confirmed:true,pointerType:e.pointerType})
  if(contact?.i!==0)return false
  contact.guided=true
  contact.pad=offset
  return true
 }
 function bladePress(x,y,hit,e){
  if(contact?.guided){
   // The click terminates a hover stroke at its last sampled point.
   // A synthesized click or a jump to a different surface adds no line.
   contact.finishing=true
   return true
  }
  if(plan?.phase!=='ready'||e.pointerType!=='touch')return false
  follow()
  const dx=plan.x-x,dy=plan.y-y
  // A remote touch works like a trackpad; no chord from the fingertip
  // to the chosen point. Only an intentional tap at the tip short-cuts.
  const offset={dx,dy,x,y}
  if(Math.hypot(dx,dy)<=20*627/Math.max(1,renderArea.clientWidth)){
   startGuided(e,offset)
  }else{
   plan.pad=offset;plan.down=true
  }
  return true
 }
 function bladeHover(x,y,hit,e){
  if(contact?.guided){
   if(contact.skip){
    contact.skip=false;contact.x=x;contact.y=y;contact.run=null;contact.q=null
   }else move(x,y,hit,e)
   return true
  }
  if(!plan)return false
  if(plan.phase!=='ready'||e.buttons)return true
  follow()
  // The pointer travels from a button, often over the model. Arm only
  // at the tip and wait for the cursor to move away from it.
  const d=Math.hypot(x-plan.x,y-plan.y)
  const px=627/Math.max(1,renderArea.clientWidth)
  if(plan.nearest==null){
   if(d<=10*px){
    plan.nearest=d
    hint.textContent='移动划线，单击结束'
   }
  }else if(d<=plan.nearest+2.2*px)plan.nearest=Math.min(d,plan.nearest)
  else if(startGuided(e))move(x,y,hit,e)
  return true
 }
 // Credit distance for the blade, contact time for the burner. Sub-kWh
 // fractions stay on the gesture. No per-frame rounding or idle blade pay.
 function credit(c){
  if(!c.work)return
  const next=Math.max(1,Math.round(c.work)),delta=next-c.earned
  if(delta>0){
   c.earned=next;s.power+=delta;s.total+=delta;updateEnergy()
  }
 }
 function undo(c){
  if(!c?.earned)return
  s.power-=c.earned;s.total-=c.earned;c.earned=0;updateEnergy()
 }
 function bladeWork(m,d,length){
  const rate=m.hair?.085:m.cloth&&!throughPower(0,d,true)?.25:1
  return outputRate(0,m.p)*rate*(.64+.56*d)*length/24
 }
 // Heat transmission changes at material thresholds. Integrate the
 // fraction of each time interval past that threshold, even on slow GPUs.
 function heatWork(c,m,d,dt){
  const light=m.hair?.085:m.cloth?.25:1
  const hot=m.hair?.085+.81*.39:1
  const cold=clamp(((m.hair?.76:.71)-d)*2190,0,dt)
  c.work+=outputRate(5,m.p)*(light*cold+hot*(dt-cold))/1300
 }
 function streamLabel(c){
  indicator(c.status+(c.earned?'　+'+money(c.earned)+' kWh':''),c.progress)
 }
 function changed(list){
  // Caps have their own UV chart. Include that
  // chart during the gesture and erase it on a cancelled pointer.
  const paint=list.some(mark=>!mark.spatial)
  preview=list;revision++
  if((paint||atlasPreview)&&!paintHeatTiles(list))drawWounds()
  atlasPreview=paint
 }
 function indicator(title,f){
  progress.hidden=false
  if(label.textContent!==title)label.textContent=title
  meter.style.transform='scaleX('+clamp(f,0,1)+')'
 }
 function soundOff(){
  sound?.stop();sound=null
 }
 function cancel(){
  if(contact?.i===7)avatar?.workshop?.blood?.finishSaw(contact,false)
  if(contact?.nail)avatar.patient.nails.tension(contact.nail.key,null)
  undo(contact);clearPlan()
  handles.finish(false)
  contact=hovering=after=null
  soundOff();progress.hidden=true
  if(preview.length)changed([])
 }
 function sawPlan(c,q){
  if(q.globe){
   Object.assign(c,{region:0,site:null,cut:false,dir:1,edgeFraction:0,duration:1180,bucket:-1,
    sawLabel:q.loose.label+' · 局部锯痕'})
   return true
  }
  if(q.loose?.part.vault)return false
  if(q.organ||q.loose){
   const site=organSawPlan(THREE,q)
   if(!site)return false
   Object.assign(c,{site,cut:true,cutFrame:site.frame(),dir:1,edgeFraction:0,
    duration:1180+site.r*46,bucket:-1,sawLabel:'切割 · '+(site.part.label||organLibrary[site.part.index][1])})
   return true
  }
  const site=sawSite(q),id=root(q.p)
  if(site?.torso&&c.i===7&&c.origin){
   c.contour=avatar.patient.surfaceIndex.guideContour(site.y)
   if(c.contour)site.r=c.contour.radius
  }
  if(site?.rootJoint){site.r=18.2;site.depth=15.5}
  if(site?.lateral)site.depth=20.4
  c.site=site;c.duration=site?1440+site.r*51:1650
  c.cut=!!site
  c.region=site?.id??(site?id:q.region??id)
  c.dir=site?.rootJoint?-1:site?.lateral?site.dir:site?.crown?(q.x<314?1:-1):site?.neck?-1:site?.torso?(q.x<314?-1:1):side(id)
  c.edgeFraction=0
  if(site)c.cutFrame=avatar.patient.cuttingFrame(c.region,site.y,site)
  c.bucket=-1
  c.sawLabel=site?.rootJoint?'肩根切割':site?.armJoint?'肩臂连接处切割':site?.lateral?site.label+' · 分离':site?.crown?'颅盖切割':site?.joint?(site.id<3?'肩部切割':'髋部切割'):site?.torso?'躯干横切':contactHair(q)?'修剪发束':site?'切割':contactFabric(q)?'锯切衣料':'锯切'
 }
 function hover(x,y,q){
  if(q?.attire&&(![1,12].includes(s.selected)||q.attire.kind==='shoe'))q=null
  hovering=q?{x,y,q,i:s.selected,phase:'hover',progress:0}:null
  if(hovering?.i===7)sawPlan(hovering,q)
 }
 function leave(){
  hovering=null
  if(contact?.guided&&!contact.touch)contact.skip=true
  if(plan?.nearest!=null){
   delete plan.nearest
   hint.textContent='移回刀尖开始，单击结束'
  }
 }
 function current(t){
  if(plan)return plan
  if(handles.current)return handles.current
  if(contact)return contact
  if(after){
   if(after.phase==='relax')return after
   after.progress=clamp((t-after.end)/after.duration,0,1)
   if(after.progress<1)return after
   after=null
  }
  return hovering
 }
 function pathFor(q,i){
  const m={...surfaceLayer(q),p:q.p,x:q.x,y:q.y,i,trace:[],cut:false,region:q.region,spatial:q.depthZ!==undefined&&!q.cap}
  if(q.back)m.back=true
  if(q.cap)m.cap=q.cap
  m.limits=traceLimits(q)
  return m
 }
 function owned(q){
  if(q?.attire)return false
  if(q?.globe)return q.loose
  if(q?.loose?.part.vault)return false
  if(s.selected===7&&(q?.organ||q?.loose&&!q.loose.part.eye))return q.organ||q.loose
  if(!q||q.p<0||q.item||q.organ)return false
  // A stroke on a loose component must not continue onto the body
  // underneath it, even when the silhouettes overlap in the camera.
  if(q.p===0&&neckJoint.mark&&!q.cap?.free)return 'head'
  if(q.region===3)return trunkPart(q.y,q.cap)||spine
  return q.c?.free?q.c:spine
 }
 function append(c,q,e,force=false){
  if(owned(q)!==c.owner){c.run=null;return}
  if(c.count>=384)return
  const p=strokePoint(q).map(quant)
  let m=c.run,prev=m?.trace.at(-1)
  const distance=prev?Math.hypot(p[0]-prev[0],p[1]-prev[1],p[2]-prev[2]):Infinity
  if(!m||m.hair!==contactHair(q)||m.cloth!==contactFabric(q)||!traceMatch(m,q)||distance>(q.cap?20:15)){
   if(c.list.length>=16)return
   m=c.run=pathFor(q,c.i)
   c.list.push(m);prev=null
  }
  if(prev&&distance<(force?.27:c.i===0?1.05:2.4))return
  const pen=e?.pointerType==='pen'?(e.pressure||0):0
  const preset=c.depth||bladeStops[s.blade]||0
  const depth=c.i===0?preset||Math.max(.32+previousDepth(0,q)*1.065,pen*1.28):
   .34+.78*previousDepth(5,q)
  p.push(roundDepth(depth))
  if(prev){
   c.length+=distance
   if(c.i===0){
    c.work+=bladeWork(m,p[3],distance)
    if(c.length>=(c.nextSound||5)){
     c.nextSound=c.length+5
     if(s.sound)actionCues.stroke(0,m)
    }
   }
  }
  if(c.i===0&&s.motion){
   let ages=incisionClock.get(m.trace)
   if(!ages){ages=[];incisionClock.set(m.trace,ages)}
   ages.push(performance.now())
  }
  m.trace.push(p);c.count++;c.progress=p[3]
  c.dirty=true
 }
 function showStroke(c){
  const d=c.progress
  const hair=c.run?.hair,fabric=c.run?.cloth,heat=c.i===5
  const stage=d<.48?0:d<.776?1:2
  const title=hair?(heat?['发梢升温','卷曲','焦化']:['划开发束','剪断发丝','削短发束'])[stage]:
   fabric?(heat?['衣料升温','焦边','烧蚀']:['划开衣料','割穿衣料','深入内层'])[stage]:
   heat?['升温','焦化','炭化'][stage]:names[d<.49?1:d<.84?2:3]
  c.status=title+'　'+Math.round(100*d)+'%'
  streamLabel(c)
  changed(c.list);c.dirty=false
 }
 // Closing the jaws only establishes a reversible constraint. A
 // successful tear is the sole path from here to apply(). Keep
 // displacement (not accumulated travel) so easing back really works.
 function pinchStart(c){
  const q=c.origin,cloth=contactFabric(q),hair=contactHair(q)
  c.nail=q.nail!=null?avatar.patient.nails?.rows[q.nail]:null
  const fine=q.cap||q.p>=7||q.p===0
  const cam=avatar.controls.camera
  const range=q.world&&cam?cam.position.distanceTo(q.world):0
  const scale=range?clamp(2*range*Math.tan(cam.fov*Math.PI/360)/627,.44,1.4):1
  const pixels=renderArea.getBoundingClientRect().width/627
  c.threshold=Math.max((hair?27:cloth?34:fine?22:28)/scale,(c.touch?33:23)/Math.max(.25,pixels))
  c.reach=hair?12.6:cloth?16.4:q.cap?3.8:fine?5.8:11.7
  if(c.nail){
   c.threshold=Math.max(8/scale,(c.touch?22:15)/Math.max(.3,pixels))
   c.reach=2.85
  }
  c.duration=c.touch?247:219
  c.offset={x:0,y:0,z:0}
  c.closure=0;c.cloth=cloth;c.hair=hair
  c.lockX=c.x;c.lockY=c.y
  indicator('夹紧　0%',0)
 }
 function pinchMove(c,t,x,y){
  const locked=c.closure===1
  const u=locked?1:clamp((t-c.start)/c.duration,0,1)
  c.closure=u*u*(3-2*u)
  c.x=x;c.y=y
  if(u<1){
   // Motion before the lock is never charged to a later pull.
   c.lockX=x;c.lockY=y
   indicator('夹紧　'+Math.floor(u*100)+'%',u)
   return
  }
  const q=c.origin,dx=x-c.lockX,dy=y-c.lockY,d=Math.hypot(dx,dy)
  const force=c.progress=clamp((d-2)/(c.threshold-2),0,1)
  if(!locked){
   sfx(-3)
   if(!c.nail){
   const m=pathFor(q,1)
   m.grasp=true;m.trace=[[...strokePoint(q),1]];m.reach=c.reach
   changed([m])
   }
  }
  const X=d>0?dx/d:0,Y=d>0?dy/d:0
  const frame=q.world?avatar.patient.surfaceIndex.gripFrame(q,avatar.controls.camera,X,Y):null
  const dir=frame?.dir||{x:X,y:-Y,z:0}
  // Resistance rises near the elastic limit.
  const stretch=c.reach*force*(1.32-.32*force)
  c.offset={x:dir.x*stretch,y:dir.y*stretch,z:dir.z*stretch}
  c.angle=Math.atan2(-Y,X)
  if(c.nail){
   avatar.patient.nails.tension(c.nail.key,force,dir)
   indicator(c.nail.label+(force?'　'+Math.floor(force*100)+'%':' · 向外拉'),force)
   if(force>=1){avatar.patient.nails.tension(c.nail.key,null);complete(t)}
   return
  }
  indicator(force?(c.hair?'牵拉发束　':'拉伸　')+Math.floor(force*100)+'%':c.hair?'已夹住发束　向外拖动':'已夹紧　向外拖动',force)
  if(force<1)return
  const m=pathFor(q,1),p=strokePoint(q)
  const axis=frame?.along||[X,Y,0]
  let cross=m.spatial?avatar.patient.surfaceIndex.tangent(q,-axis[1],axis[0]):[-Y,X,0]
  if(Math.hypot(...cross)<.2)cross=[-Y,X,0]
  const size=q.cap?1.13:c.reach/11.7
  const locus=(a,b)=>[...p.map((v,j)=>quant(v+size*(axis[j]*a+cross[j]*b))),1]
  m.tear=true
  m.trace=[locus(-1.9,-2.7),locus(-.86,-1.34),locus(.84,-.57),locus(0,.64),locus(-1.8,2.32)]
  c.list=[m]
  complete(t)
 }
 function relax(c,t){
  if(c.nail)avatar.patient.nails.tension(c.nail.key,null)
  contact=null;progress.hidden=true
  if(c.closure<1||!c.progress||!s.motion){
   if(preview.length)changed([])
   if(c.closure<1)say('按住，等钳口夹紧后再向外拖动。')
   return
  }
  after={...c,phase:'relax',end:t,progress:0,duration:192,rebound:c.offset}
 }
 function gripAt(x,y,q,e,manual){
  if(!q||q.item||!manual&&!q.loose&&s.selected!==1&&s.selected!==12)return false
  if(!manual&&!q.loose&&!unlocked(s.selected))return false
  cancel()
  return handles.start(x,y,q,e,manual)
 }
 function begin(x,y,q,e={}){
  if(contact?.i===7){cancel();say('切割已停止。');return}
  let selectedDepth=null,selected
  if(s.selected===0&&unlocked(0)&&owned(q)&&(!q.loose||q.globe)&&performance.now()>=cooldown){
   const tolerance=(e.pointerType==='touch'?24:12)*627/Math.max(1,renderArea.clientWidth)
   if(!plan||!e.confirmed&&Math.hypot(x-plan.x,y-plan.y)>tolerance){
    cancel();aim(x,y,q,e);return
   }
   selected=plan
   x=plan.x;y=plan.y;q=plan.q;selectedDepth=+range.value*.01
  }
  cancel()
  if((s.selected===7||s.selected===19)&&q?.attire?.kind==='sock'){
   say('只碰到了袜面，请移向袜面内侧再试。')
   return
  }
  if((s.selected===7||s.selected===19)&&q?.region===3&&!q.organ&&!q.cap){
   const hit=avatar.patient.tissue.through(q,avatar.controls.camera)
   if(hit&&!hit.rigid)q={...q,organ:hit.part,world:hit.point,triangle:hit.face,anchor:null}
  }
  if(s.selected===1&&q?.anchor){
   const nail=avatar.patient.nails?.find(q,e.pointerType==='touch')
   if(nail)q={...q,nail:nail.key}
  }
  if(avatar?.field&&(s.selected>=19||s.selected===1)){
   const field=avatar.field.accept(x,y,q,e)
   if(field){contact=field;reticle.style.display='none';return}
   if(field===false||s.selected>=19)return
  }
  if(((q?.loose&&!q.globe&&(s.selected!==7||q.loose.part.vault||q.loose.part.brain))||s.selected===1||s.selected===12)&&unlocked(s.selected)&&handles.start(x,y,q,e,false))return
  if(q?.attire){say(q.attire.kind==='shoe'?'切换「拖动」后，抓住鞋子向外拉即可脱下。':'用镊子牵拉或脱下袜子，尖嘴钳可撕开袜面。');return}
  if(s.selected===12){say('请点在要夹取的细节上，放大后更容易选中。');return}
  if(!owned(q)||performance.now()<cooldown||!unlocked(s.selected))return
  const t=performance.now(),i=s.selected
  const c=contact={x,y,q,i,start:t,last:t,origin:q,owner:owned(q),phase:'press',progress:0,
   count:0,length:0,work:0,earned:0,depth:selectedDepth,list:[],run:null,down:true,fromX:x,fromY:y,touch:e.pointerType==='touch'}
  reticle.style.display='none'
  if(i===0||i===5){
   append(c,q,e)
   if(i===0){
    c.gripSide=selected?.gripSide;c.gripLift=selected?.gripLift
    follow(c)
   }
   if(!c.touch)showStroke(c)
  }else if(i===1)pinchStart(c)
  else if(i===7){
   if(sawPlan(c,q)===false){cancel();say('这块组织太小，无法继续分切。');return}
   indicator(c.sawLabel+'　0%',0)
  }
  if(!c.touch&&(i===4||i===5||i===7))sound=continuousSound(i,q)
 }
 function move(x,y,hit,e={}){
  if(handles.current){handles.move(performance.now(),x,y);return}
  if(plan?.pad){
   const pad=plan.pad
   if(Math.hypot(pad.x-x,pad.y-y)*renderArea.clientWidth/627<3.2)return
   if(!startGuided(e,pad))return
  }
  if(plan?.down){
   const q=hit(x,y)
   if(q&&owned(q)===plan.owner&&(!q.loose||q.globe)){
    Object.assign(plan,{x,y,q});follow()
   }
   return
  }
  const c=contact
  if(!c||c.i===7||!c.down||c.finishing)return
  if(c.pad){x+=c.pad.dx;y+=c.pad.dy}
  if(c.field){
   c.x=x;c.y=y;c.angle=Math.atan2(c.fromY-y,x-c.fromX)
   c.travel=Math.hypot(x-c.fromX,y-c.fromY)
   c.progress=clamp(c.travel/130,0,1)
   if(c.i===22)c.q=hit(x,y)||c.origin
   return
  }
  if(c.i===1){pinchMove(c,performance.now(),x,y);return}
  const dx=x-c.x,dy=y-c.y
  if(Math.abs(dx)+Math.abs(dy)<.12)return
  if(c.i!==0&&c.i!==5){c.x=x;c.y=y;c.q=hit(x,y);return}
  // Fill gaps between sparse pointer events with actual ray intersections.
  // A miss breaks the polyline; never draw a connector across empty air.
  const scale=avatar.controls.state.distance/1080
  // The thermal footprint is much wider than a blade. Keep at least
  // two hits across its narrowest diameter, including at full zoom.
  const spacing=c.i===5&&!c.q?.cap?5.1:3.1
  const count=Math.min(72,Math.max(1,Math.ceil(Math.hypot(dx,dy)*scale/spacing)))
  for(let k=1;k<=count;k++){
   const q=hit(c.x+dx*k/count,c.y+dy*k/count)
   append(c,q,e,k===count&&e.type==='pointerup')
   c.q=owned(q)===c.owner?q:null
  }
  if(c.i===0&&(!c.touch||c.length>=5))credit(c)
  c.angle=Math.atan2(-dy,dx)
  c.x=x;c.y=y
  if(c.i===0)follow(c)
 }
 function tapStroke(c){
  // A tap makes a short tangent slit. A drag keeps its actual ends.
  const m=c.list[0]
  if(c.i!==0||c.count!==1||!m)return
  const p=m.trace[0],q=c.origin
  const d=m.cap?5.5:m.hair?5.9:q.p===0?4.7:5.5
  const start=p.slice(),end=p.slice()
  const x=m.hair?.995:limbs[root(q.p)]?-.17:.77
  const y=Math.sqrt(1-x*x)
  const delta=m.spatial?avatar.patient.surfaceIndex.tangent(q,x,y):[x,y,0]
  for(let j=0;j<3;j++){
   start[j]-=d*delta[j];end[j]+=d*delta[j]
  }
  m.trace=[start,p,end]
  if(s.motion)openStroke(m,performance.now())
 }
 function complete(t){
  const c=contact
  if(!c)return
  const q=c.origin
  const held=!!sound&&t-c.start>180
  contact=null;soundOff();progress.hidden=true
  if(c.i===0)pin.hidden=true
  if(preview.length)changed([])
  if(s.selected!==c.i||dialog.open||!owned(q)||performance.now()<cooldown){undo(c);return}
  const live=c.i===0||c.i===5
  if(c.i===0){
   tapStroke(c)
   const m=c.list[0]
   if(m&&c.count===1)c.work+=bladeWork(m,m.trace[0][3],10)
  }
  if(c.i===5&&!c.work&&c.list[0])heatWork(c,c.list[0],c.progress,65)
  if(live)credit(c)
  if(c.i===7&&!c.cut)c.list=sawPreview(c,1)
  const times=[360,560,460,620,690,470,405,485,640,720,660,860]
  after={...c,phase:'release',progress:0,end:t,q:c.q||q,duration:times[c.i]}
  if(c.site?.organ){
   const label=c.site.part.label||organLibrary[c.site.part.index][1]
   if(!avatar.loose.splitOrgan(q,c.site)){say('此处未能分开，请换个位置。');return}
   avatar.workshop?.blood?.finishSaw(c,true)
   const attached=!q.loose&&!isolatedSite(q.p,q.y,q.c,q.cap)
   if(!q.loose&&fatalRequirement(c.site.part))applyOrganLoss(c.site.part)
   markRevision++;s.taps++;cooldown=performance.now()+195
   avatar.patient.organs.sync()
   say(label+'已分开。切换「拖动」可以分别移动。')
   log('电锯 · '+label,'分切');hud();save();sfx(7,null,{cut:'soft',hurt:attached?.76:0,held});return
  }
  const previous=s.taps
  apply(c.x,c.y,q,c.list,live?c.earned:null,held)
  if(c.i===7)avatar.workshop?.blood?.finishSaw(c,s.taps!==previous)
 }
 function end(x,y,hit,e={}){
  if(plan){plan.down=false;plan.pad=null;return}
  if(handles.current){
   handles.move(performance.now(),x,y);handles.finish(true)
   progress.hidden=true;return
  }
  const c=contact
  if(!c||!c.down)return
  if(c.field){
   contact=null;progress.hidden=true
   after=avatar.field.commit(c,x,y,hit)||null
   return
  }
  if(c.i===7){c.down=false;return}
  move(x,y,hit,e)
  if(c.i===1){if(contact===c)relax(c,performance.now());return}
  if(c.i!==0&&c.i!==5){
   const q=hit(x,y)
   if(!owned(q)){cancel();return}
   c.q=c.origin=q
  }
  tick(performance.now())
  complete(performance.now())
 }
 // On an unsectioned trunk the teeth travel along the actual
 // current panel, not a chord that disappears under a curved shirt.
 function surfaceSaw(c,f,radius){
  const q=c.origin
  if(!c.track){
   const index=avatar.patient.surfaceIndex,line=[],steps=20
   // A screen-space sweep over a rotated head follows the bob as well
   // as its side profile. Stop at the hairline or an occluding object.
   const face=q.region===0,cam=avatar.controls.camera
   const factor=face&&q.world?313.5/(q.world.distanceTo(cam.position)*Math.tan(cam.fov*Math.PI/360)):1
   for(let j=0;j<=steps;j++){
    const offset=c.dir*radius*(1-2*j/steps)
    let hit
    if(face){
     const p=j===steps/2?q:avatar.controls.hit(c.fromX+offset*factor,c.fromY)
     if(p&&!p.cap&&p.p===q.p&&p.region===0&&contactHair(p)===contactHair(q)&&Math.hypot(p.x-q.x,p.y-q.y,p.depthZ-q.depthZ)<radius*1.64){
      hit={point:strokePoint(p),anchor:p.anchor,fabric:false}
     }
    }else hit=index.refitPoint(q.region,[q.x+offset,q.y,q.depthZ])
    if(!hit||!face&&Math.abs(hit.point[2]-q.depthZ)>13||hit.fabric!==contactFabric(q)){
     if(j<steps/2){line.length=0;continue}
     if(j>steps/2)break
     line.push({point:strokePoint(q),anchor:q.anchor})
    }else line.push(hit)
   }
   // A narrow tie or collar can occlude most of a horizontal ray in
   // the bind chart. Trace only its visible span from the contact.
   if(!face&&line.length<4&&q.world){
    const scale=313.5/(q.world.distanceTo(cam.position)*Math.tan(cam.fov*Math.PI/360))
    const sampled=[{point:strokePoint(q),anchor:q.anchor}]
    for(const sign of [-1,1])for(let j=1;j<=steps;j++){
     const p=avatar.controls.hit(c.fromX+sign*c.dir*radius*j*scale/(steps*5),c.fromY)
     if(!p||p.cap||p.region!==q.region||contactFabric(p)!==contactFabric(q)||
       Math.hypot(p.x-q.x,p.y-q.y,p.depthZ-q.depthZ)>radius*1.6)break
     const mark={point:strokePoint(p),anchor:p.anchor}
     if(sign>0)sampled.unshift(mark)
     else sampled.push(mark)
    }
    if(sampled.length>line.length)line.splice(0,line.length,...sampled)
   }
   c.track=line
  }
  if(c.track.length<2){
   if(!contactHair(q))return
   const short=pathFor(q,7);short.trace=[[...strokePoint(q),f]];return [short]
  }
  const m=pathFor(q,7),n=c.track.length-1,up=f*n
  const times=[]
  for(let j=0;j<=Math.ceil(up);j++){
   const a=c.track[Math.max(0,j-1)],b=c.track[j]
   const k=clamp(up-j+1,0,1)
   const p=b.point.map((v,i)=>lerp(a.point[i],v,k))
   const progress=Math.min(j,up)/n
   const force=f>=1?1:.32+.68*footSoft(0,.21,f-progress)
   m.trace.push([...p,force])
   times.push(c.start+c.duration*progress-82)
  }
  if(s.motion)incisionClock.set(m.trace,times)
  c.guide=c.track[Math.round(up)].anchor
  return [m]
 }
 function sawPreview(c,f){
  c.edgeFraction=f
  const q=c.origin,site=c.site||q,m=pathFor(q,7)
  m.region=c.region;m.y=site.y;m.x=site.x
  const radius=c.site?.r??(q.cap?17:12)
  if(q.globe){
   const p=strokePoint(q),v=q.eyeLocal
   const d=new THREE.Vector3(1,0,0).projectOnPlane(v.clone().normalize()).normalize()
   const offset=u=>[p[0]+d.x*u,p[1]+d.y*u,p[2]+d.z*u,f]
   m.trace=[offset(-4.5),offset(4.5*(f-1)),offset(9*f-4.5)]
   return [m]
  }
  if(site.rootJoint||site.lateral){
   const root=!!site.rootJoint,d=root?side(site.id):site.dir
   const samples=22
   m.region=3;m.p=3;m.trace=[];m.spatial=true;delete m.limits
   for(let j=0;j<=Math.ceil(f*samples);j++){
    const t=Math.min(f,j/samples),a=t*Math.PI*2
    const y=root?126-16*Math.cos(a):151+21*Math.sin(a)
    const x=root?31.8+.202*(y-116)+.8*Math.max(0,y-134):19.5+18*Math.cos(a)
    const z=root?3+14*Math.sin(a):23.7-.175*(x-18)+.005*(y-151)**2
    const hit=avatar.patient.surfaceIndex.refitPoint(3,[314+x*d,y,z])
    if(hit)m.trace.push([...hit.point,Math.min(1,.33+(f-t)*4)])
   }
   return m.trace.length?[m]:[]
  }
  if(!c.site&&!q.cranial&&m.spatial&&(q.region===3||q.region===0)){
   const trace=surfaceSaw(c,f,radius)
   if(trace)return trace
  }
  const left=site.x-radius,right=site.x+radius
  const [x0,y0,z]=strokePoint(q)
  // A partial kerf wraps around the same local section as the final
  // cut. On unsupported targets, leave a permanent shallow groove.
  if(c.site&&!q.cap&&m.spatial){
   m.plane={radius,f,dir:c.dir}
   m.trace=[[left,site.y,z,f],[lerp(left,right,f),site.y,z,f]]
  }else{
   m.trace=[[x0-radius,y0,z,f],[x0-radius+2*radius*f,y0,z,f]]
  }
  if(s.motion){
   const ages=openStroke(m,c.start)
   ages[1]=c.start+f*c.duration-130
  }
  return [m]
 }
 function tick(t){
  if(plan){
   if(s.selected!==0||dialog.open||!owned(plan.q)){cancel();return}
   follow();return
  }
  if(handles.current){
   if(dialog.open||handles.current.i!==s.selected){cancel();return}
   handles.move(t);return
  }
  if(after?.phase==='relax'){
   const u=clamp((t-after.end)/after.duration,0,1)
   const w=(1-u)**2*Math.cos(u*3.2),v=after.rebound
   after.offset={x:v.x*w,y:v.y*w,z:v.z*w};after.progress=u;after.closure=1-u
   if(u>=1){after=null;changed([])}
  }
  const c=contact
  if(!c)return
  if(c.i!==s.selected||dialog.open){cancel();return}
  const elapsed=Math.max(0,t-c.start)
  if(c.field){c.closure=clamp(elapsed/124,0,1);return}
  if(c.i===1){pinchMove(c,t,c.x,c.y);return}
  // Wait for a possible second finger without losing the dwell time
  // of a confirmed one-finger hold on high-refresh displays.
  if(c.touch&&elapsed<74&&c.length<5)return
  if(c.touch&&!sound&&s.sound&&(c.i===4||c.i===5||c.i===7))sound=continuousSound(c.i,c.q||c.origin)
  const dt=Math.max(0,t-c.last)
  c.last=Math.max(c.last,t)
  if(c.i===7){
   const f=c.progress=clamp(elapsed/c.duration,0,1)
   if(f>=1){complete(t);return}
   const k=Math.floor(f*32)
   if(c.bucket!==k){
    c.bucket=k
    indicator(c.sawLabel+'　'+Math.round(100*f)+'%',f)
    if(c.site?.organ||c.site?.crown)c.edgeFraction=f
    else changed(sawPreview(c,.05+.95*f))
   }
  }else if(c.i===0||c.i===5){
   if(c.i===0)follow(c)
   if(c.i===5&&c.q&&c.run&&dt>0){
    const p=c.run.trace.at(-1)
    if(p)heatWork(c,c.run,c.hotPoint===p?c.energy:p[3],dt)
    if(p&&p[3]<1){
     // Integrate the unrounded dwell. Rounding every frame made low-
     // and high-refresh devices deliver different heat at the same time.
     if(c.hotPoint!==p){c.hotPoint=p;c.energy=p[3]}
     c.energy=Math.min(1,c.energy+Math.min(2400,dt)/2190)
     c.progress=p[3]=roundDepth(c.energy)
     c.dirty=true
    }
   }
   const last=c.earned;credit(c)
   if(c.dirty)showStroke(c)
   else if(c.status&&last!==c.earned)streamLabel(c)
  }
  sound?.drive(c.progress,c.q)
 }
 function tap(x,y,q){begin(x,y,q);end(x,y,()=>q)}
 function keyboard(){
  if(contact?.guided){complete(performance.now());return}
  if(plan){shortStroke();return}
  if(s.selected===12){say('对准指尖、眼睑、嘴唇或切口，按住镊子轻轻拖动。');return}
  if(s.selected===1){say('按住目标，等钳口夹紧后向外拖动。');return}
  const a=avatar.controls
  const pt=new THREE.Vector3(314,-150,33).project(a.camera)
  const x=(pt.x+1)*313.5,y=(1-pt.y)*313.5
  const q=a.hit(x,y)
  if(q&&(q.p===3||q.p===4))tap(x,y,q)
  else say('当前角度看不到躯干，请回正或转动视角。')
 }
 viewerAction(progress,()=>{cancel();say('操作已取消。')})
 return {begin,move,end,tap,keyboard,cancel,leave,hover,current,tick,handles,gripAt,bladePress,bladeHover,
  get grip(){return contact?.i===1&&!contact.field?contact:after?.phase==='relax'?after:null},
  get tension(){return this.grip?.offset},
  get preview(){return preview},get revision(){return revision},get active(){return handles.current||contact},
  get pending(){return plan},get earned(){return contact?.earned||0},bladePreset,bladeWheel}
}

// Brush the UV atlas of a section cap or an old saved mark.
function paintSectionTrace(g,m){
 const cap=!!m.cap,scale=cap?.72:.55
 g.scale(1/scale,1/scale)
 if(cap)g.translate(-26*m.cap.u,-26*m.cap.v)
 else g.translate(-m.x,-m.y)
 g.lineJoin=g.lineCap='round'
 const burn=m.i===5,saw=m.i===7,cloth=m.cloth,tear=m.i===1
 const arcs=strokeArc(m),len=arcs.at(-1),ages=s.motion&&incisionClock.get(m.trace)
 const t=performance.now()
 if(ages?.length&&ages.at(-1)+(saw?243:341)>t)atlasOpening=true
 function line(a,b,r,color){
  g.beginPath();g.moveTo(a[0],a[1]);g.lineTo(b[0]+.001,b[1]+.001)
  g.strokeStyle=color;g.lineWidth=r;g.stroke()
 }
 const heat=cloth?['#78604369','#74492e','#51342a','#231e23','#453c34']:
  ['#ad453879','#94322c','#7a3524','#512419','#231a21']
 const inks=cloth?['#675c55','#bda990','#36303a','#1a1721','#93817c']:
  ['#a0524b','#a1433d','#69242a','#390d19','#d6b98c']
 const samples=[]
 for(let i=m.trace.length===1?0:1;i<m.trace.length;i++){
  let j=i?i-1:0,a=m.trace[j],b=m.trace[i]
  const n=burn?1:Math.max(1,Math.ceil((arcs[i]-arcs[j])/1.23))
  let prev=a
  for(let h=1;h<=n;h++){
   const f=h/n,mid=(h-.5)/n
   const next=a.map((v,k)=>lerp(v,b[k],f))
   const k=lerp(a[3],b[3],mid),p=lerp(arcs[j],arcs[i],mid)
   const grow=ages?.[i]?footSoft(0,1,(t-lerp(ages[j],ages[i],mid))/(saw?243:341)):1
   const w=tear?2.65+.49*Math.sin(p*2.4):2*slitProfile(m.i,k,len,p,...next.slice(0,3),cap)[0]*(.21+.79*grow)
   samples.push([prev,next,k,Math.max(.34,w)])
   prev=next
  }
 }
 for(let pass=0;pass<5;pass++)for(const [a,b,k,w] of samples){
  if(!s.detail){
   if(pass===0)line(a,b,burn?15+8*k:w*1.07,'#3b3445')
   if(pass===1)line(a,b,burn?8+4*k:w*.31,'#938694')
  }else if(burn){
   if(pass<2||k>.18*pass)line(a,b,(18+14*k)*(1-pass*.165),heat[pass])
  }else if(pass<4||!cloth&&!tear&&k>.83&&limbs[root(m.p)]){
   line(a,b,w*[1.24,1.08,.92,.62,.23][pass],inks[pass])
  }
 }
 if(cloth&&s.detail&&burn)for(let i=0;i<samples.length;i++){
  const [a,b,k]=samples[i]
  for(let j=0;j<16;j++){
   const d=(6+5.3*k)*(1+.12*Math.cos(j*5.8+i))
   const x=b[0]+Math.cos(j*2.4)*d,y=b[1]+Math.sin(j*2.4)*d
   line([x,y],[x+(j%2)*1.63,y+(1-j%2)*1.76],.41,j%3?'#ac8862':'#372c29')
  }
 }
}
