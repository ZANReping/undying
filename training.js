// Acquired levels never decrease. Equipped levels are a reversible setting,
// not another purchase or a refill. Keep temporary overflow out of the HUD.
const courses={
 pain:{name:'痛觉耐受性',step:20,prices:[120,240,380,560,800],tone:'#ff8b8e'},
 mind:{name:'理智训练',step:20,prices:[150,260,420,600,820],tone:'#c8afff'},
 health:{name:'生命突破',step:40,prices:[190,330,510,750,1050],tone:'#67e4b1'},
 fatal:{name:'致命伤耐受性',prices:[420,900,1500,2100,2800],tone:'#ffcc77',
  stages:['未启用','腰腹横断','胸腹横断','胸腹横断、斩首','含心脏缺失','含心脏、大脑缺失']},
 retain:{name:'断离保留',prices:[1100],tone:'#9de0dc',stages:['关闭','再生、复原时保留离体部位']},
 amp:{name:'增幅器',prices:[225,450,675],tone:'#71e5f3'}
}
function baseTraining(){
 const data={}
 for(const key of Object.keys(courses))data[key]={bought:0,active:0,held:0}
 return data
}
function readTraining(){
 const n=(v,d,max)=>Number.isFinite(v)?clamp(Math.floor(v),0,max):d
 const previous=s.training
 s.training=baseTraining()
 for(const [k,course] of Object.entries(courses)){
  const src=previous?.[k],out=s.training[k],limit=course.prices.length
  const legacy=k==='amp'?n(s.level,0,limit):0
  out.bought=n(src?.bought,legacy,limit)
  out.active=n(src?.active,out.bought,out.bought)
  if(course.step){
   s[k]=n(s[k],k==='pain'?0:vitalCap(k),vitalCap(k))
   out.held=n(src?.held,0,(out.bought-out.active)*course.step)
  }
 }
 s.level=s.training.amp.active
 s.folded=s.folded===true
}
function setTraining(k,next){
 const rule=courses[k],course=s.training[k]
 if(!rule||!Number.isInteger(next)||next<0||next>course.bought)return false
 course.active=next
 if(rule.step){
  // Changing the health cap while a fatal override is active changes
  // its reserve, never the visible zero or the reason for collapse.
  const reserved=k==='health'&&s.coma&&s.fatalReserve>0
  const value=(reserved?s.fatalReserve:s[k])+course.held
  const shown=Math.min(vitalCap(k),value)
  if(reserved)s.fatalReserve=shown
  else s[k]=shown
  course.held=value-shown
 }
 if(k==='amp')s.level=next
 if(k==='fatal')reassessFatality()
 return true
}
function buyTraining(k){
 const rule=courses[k],course=s.training[k]
 if(!rule||course.bought>=rule.prices.length)return false
 const price=rule.prices[course.bought]
 if(s.coins<price)return false
 s.coins-=price
 course.bought++
 // A new capacity grant applies once, never on equipping a level.
 if((k==='mind'||k==='health')&&!isDown())course.held+=rule.step
 setTraining(k,course.bought)
 return true
}
// Tolerance prevents the immediate fatal event, never ordinary costs.
function fatalRequirement(site){
 const key=site?.slice?.root||site?.key
 if(key==='brain'||key==='leftBrain'||key==='rightBrain')return 5
 if(key==='heart')return 4
 if(site?.neck)return 3
 if(site?.torso)return site.y>=174?1:2
 return 0
}
// Keep the ordinary charge separate from a reversible fatal override.
// A change in tolerance may remove the override, never refill lost HP
// or reverse a collapse due to exhausted health or sanity.
function currentFatalLevel(){
 if(missingHemispheres())return 5
 let level=0
 for(const m of s.marks)if(m.cut){
  if(m.neck)return 3
  if(m.torso)level=Math.max(level,fatalRequirement(m))
 }
 if(outsideBody('heart'))return 4
 // A heart exposed by a transverse cut has a separate slice key. Only
 // the uppermost interval remains connected to the head. Never count a
 // fragment taken from an already detached interval as a second injury.
 for(const k in s.loose){
  const d=s.loose[k]?.slice
  if(d?.root==='heart'&&d.lo===100)return 4
 }
 return level
}
function chargeHealth(cost,required=0){
 const cap=vitalCap('health')
 if(!s.coma)delete s.fatalReserve
 if(s.fatalReserve>0){
  s.fatalReserve=clamp(s.fatalReserve-cost,0,cap)
  if(!s.fatalReserve||!s.mind)delete s.fatalReserve
 }else s.health=clamp(s.health-cost,0,cap)
 if(required>s.training.fatal.active){
  if(!s.coma&&s.health&&s.mind)s.fatalReserve=s.health
  s.health=0
 }
 s.coma=isDown()
}
function reassessFatality(){
 const required=currentFatalLevel()
 if(required>s.training.fatal.active)chargeHealth(0,required)
 else if(s.fatalReserve>0&&s.coma&&s.mind){
  s.health=clamp(s.fatalReserve,0,vitalCap('health'))
  s.coma=!s.health
  delete s.fatalReserve
 }else if(!s.coma||!s.mind)delete s.fatalReserve
 return required
}
function applyOrganLoss(part){
 if(!part.eye&&!part.brain&&isolatedSite(3,part.center.y))return false
 const required=fatalRequirement(part)
 s.pain=clamp(s.pain+(part.eye?10:13),0,vitalCap('pain'))
 s.mind=clamp(s.mind-5,0,vitalCap('mind'))
 chargeHealth(5,required)
 return true
}
function courseBenefit(k,l){
 const spec=courses[k]
 if(spec.step)return '上限 '+(100+spec.step*l)
 if(k==='amp')return '发电 +'+(25*l)+'%'
 return spec.stages[l]
}
function openTraining(){
 const grid=el('courseList')
 function update(){
  el('shopCoins').textContent=money(s.coins)
  for(const [k,spec] of Object.entries(courses)){
   const {bought,active}=s.training[k],max=spec.prices.length,full=bought===max
   const item=el('course-'+k)
   const value=courseBenefit(k,active)
   item.querySelector('output').textContent=value
   item.querySelector('.ownedLv').textContent='已购 '+bought+' / '+max
   item.querySelector('.tierNow').textContent='Lv.'+active
   const slider=item.querySelector('input')
   slider.max=bought||1;slider.value=active;slider.disabled=!bought
   slider.setAttribute('aria-valuetext',active+' 级 · '+value)
   slider.style.setProperty('--filled',(bought?active/bought:0)*100+'%')
   item.querySelector('.tierDown').disabled=!active
   item.querySelector('.tierUp').disabled=active===bought
   const buy=item.querySelector('.tierBuy'),price=spec.prices[bought]
   buy.disabled=full||price>s.coins
   buy.textContent=full?'已满级':'升级　'+money(price)+' 金币'
   buy.setAttribute('aria-label',spec.name+' · '+buy.textContent)
   const hint=item.querySelector('.tierNext')
   hint.textContent=full?'已解锁全部等级':'下级　'+courseBenefit(k,bought+1)
  }
 }
 for(const [k,spec] of Object.entries(courses)){
  const item=document.createElement('section')
  item.id='course-'+k;item.className='course'
  item.style.setProperty('--tint',spec.tone)
  item.innerHTML='<div><strong>'+spec.name+'</strong><output></output></div>'+
   '<div class="tierSetting"><b class="tierNow"></b><button class="tierDown" aria-label="调低'+spec.name+'">−</button>'+
   '<input type="range" step="1" min="0" aria-label="'+spec.name+'使用等级"><button class="tierUp" aria-label="调高'+spec.name+'">＋</button><span class="ownedLv"></span></div>'+
   '<div><span class="tierNext"></span><button class="tierBuy"></button></div>'
  grid.append(item)
  function adjust(value){
   if(!setTraining(k,value))return
   update();hud();save()
   el('courseStatus').textContent=spec.name+'　Lv.'+value+' · '+courseBenefit(k,value)+(k==='fatal'&&currentFatalLevel()?'　'+(isDown()?'已昏迷':'清醒'):'')
  }
  item.querySelector('input').oninput=e=>adjust(+e.target.value)
  for(const [sel,inc] of [['.tierUp',1],['.tierDown',-1]]){
   item.querySelector(sel).onclick=()=>adjust(s.training[k].active+inc)
  }
  item.querySelector('.tierBuy').onclick=()=>{
   const old=s.coins
   if(!buyTraining(k))return
   const label=spec.name+' Lv.'+s.training[k].active
   log(label,'−'+money(old-s.coins)+' 金币');sfx(-2);hud();save();update()
   el('courseStatus').textContent=label+'　已启用'
  }
 }
 update()
}
