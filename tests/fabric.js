// node tests/continuity.cjs --fabric
// Excite each actual tailored mesh with the same translation pulse.
// Compare to the exact posed, pre-inertia mesh, holding the skeleton still.
{
 avatar=a
 Object.assign(s,{motion:true,detail:true,footwear:barePair(),pain:0,loose:{}})
 let t=750
 const P=position.array,B=g.attributes.bindPoint.array
 const F=a.patient.fabric,ids=a.patient.sections.regionAt
 const step=()=>t+=1000/60
 let worst=0,tot=0
 const pulses={}
 for(const look of [['sailor','sailor'],['classic','classic'],['gym','gym'],['ribbon','denim'],
  ['tunic','indigo'],['storm','denim'],['tee','gym'],['none','none','tank','none'],
  ['none','none','underwear','biker'],['none','none']]){
  s.outfit=layerKey(...look)
  const fit=dressFit(s.outfit)
  a.render(step())
  F.restore()
  const input=P.slice()
  const bare=s.outfit==='none'
  if(bare)assert.equal(F.stats.vertices,0)
  else assert(F.stats.stations<550&&F.stats.vertices>1000&&F.stats.panels>0,s.outfit)
  const quiet=()=>{
   for(let i=0;i<60;i++){
    F.restore();F.pose(step(),fit)
    assert(F.stats.peak<2.46&&Number.isFinite(F.stats.velocity))
   }
   assert(!F.moving,'never settled '+s.outfit)
  }
  quiet()
  const rested=P.slice()
  F.restore()
  assert(P.every((v,i)=>v===input[i]),'drape left a permanent change')
  const delta=6.73
  for(let i=0;i<P.length;i+=3)P[i]+=delta
  const moved=P.slice()
  F.pose(step(),fit)
  if(!bare)assert(F.moving,'no immediate response')
  const held=P.slice()
  F.restore();F.pose(t,fit)
  assert(P.every((v,i)=>v===held[i]),'secondary view advanced cloth twice')
  let movedN=0,lag=0,sleeve=0,leg=0,torso=0
  const faces=a.patient.surfaceIndex.triangles
  for(const v of new Set(faces)){
   const i=v*3
   const d=Math.hypot(P[i]-rested[i]-delta,P[i+1]-rested[i+1],P[i+2]-rested[i+2])
   if(d<.001)continue
   movedN++
   const id=ids[v],y=B[i+1]
   assert(id&&y>=111&&y<352&&d<3.1,'escaped bounds '+[v,id,y,d])
   if(id<=2){sleeve=Math.max(sleeve,d);assert(y<258)}
   if(id===3)torso=Math.max(torso,d)
   if(id>=5){leg=Math.max(leg,d);assert(y<312)}
   lag=Math.max(lag,rested[i]+delta-P[i])
  }
  if(bare)assert.equal(movedN,0)
  else assert(lag>.014&&movedN>200,s.outfit+' too rigid')
  pulses[look[0]]=sleeve
  worst=Math.max(worst,lag)
  tot+=movedN
  F.restore()
  assert(P.every((v,i)=>v===moved[i]),'cumulative cloth motion')
  quiet()
  let drift=0
  for(let i=0;i<P.length;i+=3)drift=Math.max(drift,Math.abs(P[i]-delta-rested[i]))
  assert(drift<.084,'permanent sideways bias '+drift)
  F.restore();P.set(input)
  console.log(s.outfit,F.stats.panels,F.stats.stations,movedN,'sleeve / torso / leg / drift',...[sleeve,torso,leg,drift].map(v=>v.toFixed(3)))
 }
 assert(pulses.ribbon>1.15*pulses.classic,'wrong sleeve compliance')
 s.outfit=layerKey('storm','classic')
 a.render(step())
 s.motion=false;F.restore()
 const input=P.slice()
 for(let i=0;i<8;i++)F.pose(step(),dressFit(s.outfit))
 assert(!F.moving&&P.every((v,i)=>v===input[i]))
 console.log('OK',tot,'fabric samples, peak lag',worst.toFixed(3),'sleep and motion toggle')
}
