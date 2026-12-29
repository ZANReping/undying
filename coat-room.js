// Painted pattern cards share the actual thread colours. No thumbnails
// need to be fetched before a saved look can be inspected offline.
function coatIcon({style,tone,open,hood}){
 const [,base,trim,accent,patch]=coatRack[style].tones[tone]
 const sport=style==='shell',knit=style==='knit',fur=style==='bear'
 let svg='<svg viewBox="0 0 100 94" aria-hidden="true" stroke-linecap="round" stroke-linejoin="round" stroke="#251d3538" stroke-width=".8">'
 const path=(d,fill,stroke,w=1)=>'<path d="'+d+'" fill="'+fill+'"'+(stroke?' stroke="'+stroke+'" stroke-width="'+w+'"':'')+'/>'
 const disc=(x,y,r,c)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>'
 if(!knit){
  if(fur&&hood)for(const x of [36,64])svg+=disc(x,12,7.2,base)+disc(x,12,3.7,accent)
  svg+=path(hood?'M31 30Q26 3 50 3Q74 3 69 30Z':'M26 27Q30 12 50 16Q70 12 74 27Z',base)
  svg+=path(hood?'M35 24C35 3 65 3 65 24L50 35Z':'M33 23Q50 16 67 23L50 35Z',trim)+path('M37 24Q50 17 63 24L50 34Z','#271f334c')
 }else svg+=path('M34 20L41 17Q50 20 59 17L66 20Z',trim)
 for(const right of [false,true]){
  svg+='<g'+(right?' transform="translate(100) scale(-1 1)"':'')+'>'
  svg+=path('M35 21Q16 22 12 43L5 65Q4 73 14 75L21 76L34 45Z',sport?trim:base)
  svg+=path('M6 70L19 74L16 81L4 77Z',trim)+path('M25 39L14 70Q25 65 29 57Z','#40385225')
  const mid=open?42:50.3
  svg+=path('M25 33L28 23L40 18L'+(knit?'50 44':'50 31')+'L'+mid+' 86Q37 89 22 84L26 56Z',base)
  if(sport)svg+=path('M34 21L29 38L21 46L16 37Q17 25 34 21Z',trim)+path('M25 59L36 68','none',trim,3.3)
  else svg+=path('M26 60Q32 62 39 60L39 72Q32 77 26 72Z',base)+path('M26 60H39','none',trim,2)
  if(knit){
   svg+=path('M39 19L48 44L'+(mid-2)+' 86','none',trim,4)+path('M24 82L'+(mid-3)+' 84','none',trim,5)
   for(let x=27;x<39;x+=3)svg+=path('M'+x+' 33v24','none','#5b475529',1.1)
   for(const y of [56,68]){
    svg+=path('M15 '+y+'l-4 -5q-2 5 -1 6l5 -1l6 -1q0 -7 -6 1l-4 6m4 -6l2 7',accent,accent,1.3)
   }
  }else{
   svg+=path('M39 19L49 30L'+(mid-1)+' 85','none',sport?accent:trim,sport?2.4:4)
   if(sport)svg+=path('M37 23L40 41','none',accent,1.4)+disc(40,41,1.6,accent)
  }
  svg+='</g>'
 }
 if(knit){
  for(let i=0;i<4;i++)svg+=disc(open?41:50,46+i*11,2.15,accent)
  svg+=disc(59,39,2.9,patch)+disc(68,39,2.9,patch)+disc(63.5,42,5,patch)+disc(62,42,.7,'#56445c')+disc(65,42,.7,'#56445c')
 }
 return svg+'</svg>'
}
function makeCoatRack(panel,choose){
 const buttons=new Map(),tones=[],memory={}
 panel.innerHTML='<div class="coatCuts"></div><div class="coatChoices"><div class="coatHeading"><strong id="coatDetail"></strong><button id="coatGrip" aria-label="隔衣拖动角色"></button></div><div class="coatSwatches" role="group" aria-label="外套颜色"></div><div class="coatFasten"><button id="coatFront"></button><button id="coatHood"></button><button id="coatCover"></button></div><div class="cuffRange"><button id="cuffSide" title="切换双袖、左袖或右袖"></button><label for="cuffLength">袖长</label><input id="cuffLength" type="range" min="-100" max="100" step="1"><output id="cuffValue" for="cuffLength"></output></div><div class="coatStow"><div class="cuffStops" role="group" aria-label="袖口位置"><button data-sleeve="-100">上臂</button><button data-sleeve="-70">手肘</button><button data-sleeve="0">手腕</button></div><button id="coatDrop">脱到场内</button></div></div><p></p>'
 const detail=el('coatDetail'),front=el('coatFront'),hood=el('coatHood'),grip=el('coatGrip'),help=panel.querySelector('p')
 const length=el('cuffLength'),side=el('cuffSide'),cover=el('coatCover'),value=el('cuffValue')
 const stow=panel.querySelector('.coatStow'),stops=stow.querySelectorAll('[data-sleeve]')
 let sleeve=-1
 function cuffText(item){
  const [r,l]=item.cuffs
  const both=sleeve<0
  const mixed=both&&r!==l
  const names=['双袖','右袖','左袖'],name=names[sleeve+1]
  const n=both?Math.round((r+l)/2):item.cuffs[sleeve]
  const tag=mixed?'分侧':!n?'及腕':n===100?'盖手':n>0?n+'%':n===-70?'手肘':n===-100?'上臂':'↑'+(-n)+'%'
  for(const b of stops)b.setAttribute('aria-pressed',!mixed&&Number(b.dataset.sleeve)===n)
  side.textContent=name
  side.setAttribute('aria-label','当前调节'+name+'，点击切换')
  length.setAttribute('aria-label',name+'长度')
  length.setAttribute('aria-valuetext',mixed?'左袖'+coatSleeveLabel(l)+'，右袖'+coatSleeveLabel(r):coatSleeveLabel(n))
  value.textContent=tag
  if(length.value!==String(n))length.value=String(n)
  const long=!mixed&&n===100
  cover.textContent=long?'收至手腕':'盖过指尖'
  cover.setAttribute('aria-label',name+(long?'收至手腕':'延长至盖过指尖'))
  cover.setAttribute('aria-pressed',long)
 }
 function setLength(n,sliding=false){
  if(!s.coat)return
  const cuffs=s.coat.cuffs.map((v,i)=>sleeve<0||sleeve===i?n:v)
  choose({...s.coat,cuffs},sliding)
  if(sliding)cuffText(s.coat)
 }
 viewerAction(side,()=>{
  sleeve=sleeve===-1?1:sleeve===1?0:-1
  if(s.coat)cuffText(s.coat)
 })
 for(const b of stops)viewerAction(b,()=>setLength(+b.dataset.sleeve))
 viewerAction(cover,()=>setLength(cover.getAttribute('aria-pressed')==='true'?0:100))
 length.oninput=()=>setLength(+length.value,true)
 length.onchange=()=>setLength(+length.value)
 function button(host,fn){
  const b=document.createElement('button')
  host.append(b);viewerAction(b,fn)
  return b
 }
 for(const style of coatStyles){
  const loose=readCoat(s.floorCoats?.[style])
  memory[style]=loose?.style===style?loose:readCoat({style})
  const b=button(panel.querySelector('.coatCuts'),()=>choose(memory[style]))
  b.value=style;b.setAttribute('aria-label',coatRack[style].name)
  buttons.set(style,b)
 }
 for(let k=0;k<3;k++)tones.push(button(panel.querySelector('.coatSwatches'),()=>{if(s.coat)choose({...s.coat,tone:k})}))
 viewerAction(grip,()=>{
  s.grabThroughCoat=!s.grabThroughCoat
  save();sync()
 })
 viewerAction(front,()=>{if(s.coat)choose({...s.coat,zip:0,open:!(s.coat.open||s.coat.zip)})})
 viewerAction(hood,()=>{if(s.coat)choose({...s.coat,hood:!s.coat.hood})})
 function sync(){
  const now=s.coat
  if(now)memory[now.style]=now
  for(const [style,b] of buttons){
   b.setAttribute('aria-pressed',now?.style===style)
   const key=coatCode(memory[style]).split(/[~z]/)[0]
   if(b.dataset.thread!==key){
    b.dataset.thread=key;b.innerHTML=coatIcon(memory[style])+'<span>'+coatRack[style].name+'</span>'
   }
  }
  panel.querySelector('.coatSwatches').hidden=panel.querySelector('.coatFasten').hidden=panel.querySelector('.cuffRange').hidden=stow.hidden=grip.hidden=!now
  const through=s.grabThroughCoat===true
  grip.textContent='隔衣拖动'+(through?' · 开':' · 关')
  grip.setAttribute('aria-pressed',through)
  help.textContent=(through&&now?'关闭「隔衣拖动」可抓住外套。':'抓住袖口，沿手臂上推或下拉。')+
   (now&&now.style!=='knit'?'选镊子夹住拉链头，向下拉开、向上合拢。':'拉动衣料不会脱下外套。')
  if(!now){detail.textContent='选一件外套叠穿在当前衣装上';return}
  cuffText(now)
  const info=coatRack[now.style]
  detail.textContent=info.detail
  for(let i=0;i<tones.length;i++){
   const [name,a,b]=info.tones[i]
   tones[i].innerHTML='<i style="background:linear-gradient(120deg,'+a+' 63%,'+b+' 63%)"></i>'+name
   tones[i].setAttribute('aria-pressed',now.tone===i)
  }
  front.textContent=info.front+(now.zip?' · '+now.zip+'%':now.open?' · 敞开':now.style==='knit'?' · 已扣':' · 已合')
  hood.hidden=now.style==='knit'
  hood.textContent=now.hood?'帽子 · 已戴':'帽子 · 放下'
  front.setAttribute('aria-pressed',now.zip?'mixed':!now.open);hood.setAttribute('aria-pressed',now.hood)
 }
 return {sync}
}
