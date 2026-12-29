// Check the actually posed triangles. A fitted hem is intentionally
// wider than the leg, so start just below that garment's lower edge.
{
 Object.assign(s,{marks:[],motion:false,detail:true,loose:{},pain:0,coma:false,health:100,mind:100})
 const {regionAt}=a.patient.sections
 const scan=(name,start,end)=>{
  const f=g.index.array,x=g.attributes.position.array
  const lines=Array.from({length:end-start+1},()=>[0,1].map(()=>[Infinity,-Infinity,Infinity,-Infinity]))
  for(let i=0;i<g.drawRange.count;i+=3){
   for(let k=0;k<3;k++){
    const a=f[i+k],b=f[i+(k+1)%3],region=regionAt[a]
    if((region!==5&&region!==6)||region!==regionAt[b])continue
    const p=3*a,q=3*b,h=x[p+1],t=x[q+1]
    const lo=Math.max(start,Math.ceil(Math.min(h,t))),hi=Math.min(end+1,Math.max(h,t))
    for(let y=lo;y<hi;y++){
     const w=lines[y-start][region-5],u=(y-h)/(t-h)
     const X=lerp(x[p],x[q],u),Z=lerp(x[p+2],x[q+2],u)
     w[0]=Math.min(w[0],X);w[1]=Math.max(w[1],X)
     w[2]=Math.min(w[2],Z);w[3]=Math.max(w[3],Z)
    }
   }
  }
  const width=lines.map(pair=>pair.map(([l,r,b,f])=>[r-l,f-b]))
  let asym=0,drop=0
  for(let i=0;i<width.length;i++){
   const line=width[i]
   asym=Math.max(asym,Math.abs(line[0][0]-line[1][0]))
   assert(Math.abs(line[0][1]-line[1][1])<1.4,name+' sagittal symmetry')
   for(let j=0;j<2;j++){
    const [w,d]=line[j]
    assert(w>27&&w<47&&d>21&&d<56,name+' contour range at '+(i+start))
    if(i>=8){
     drop=Math.max(drop,Math.abs(w-width[i-8][j][0]))
     assert(Math.abs(d-width[i-8][j][1])<2.67,name+' abrupt change in sagittal thickness at '+(i+start))
    }
    if(i)assert(Math.abs(w-width[i-1][j][0])<.49,name+' step at '+(i+start))
   }
  }
  assert(asym<.76&&drop<2.17,name+' width transition '+asym+'/'+drop)
  console.log('OK ',name,width.length,'sections per side, peak bilateral difference',asym.toFixed(3),'8-unit taper',drop.toFixed(3))
 }
 for(const name of ['gym','classic','underwear','sailor']){
  s.outfit=name
  for(let i=0;i<24;i++)simulate()
  a.render(2030)
  scan(name,name==='classic'?322:310,395)
 }
}
{
 const f=faceState
 const clean=()=>!waking.active&&['focus','lids','skew','turn','curl','nod','shade'].every(k=>waking[k]===0)
 assert(!beginAwakening(2400)&&clean()&&!f.blink)
 s.motion=true
 globalThis.matchMedia=()=>({matches:true})
 assert(!beginAwakening(2460)&&clean()&&!f.blink)
 delete globalThis.matchMedia
 const start=3000
 assert(beginAwakening(start)&&f.blink===1)
 let last=1,peak=-1,lift=-1,twist=0,difference=0
 for(let ms=0;ms<=1980;ms+=10){
  updateExpression(start+ms,ms?10:0)
  peak=Math.max(peak,f.breath)
  lift=Math.max(lift,waking.nod)
  twist=Math.max(twist,waking.turn)
  difference=Math.max(difference,Math.abs(waking.skew))
  assert(f.blink>=0&&f.blink<=1&&Math.abs(f.blink-last)<.07)
  if(ms===620)assert(f.blink>.26&&f.blink<.33&&f.jaw>.19)
  if(ms===830)assert(f.blink>.67&&f.blink<.72)
  if(ms===1490)assert(f.blink<.01&&f.jaw<.025)
  if(ms>=1920)assert(clean()&&!f.blink)
  last=f.blink
 }
 assert(lift>.99&&twist>.99&&difference>.021&&peak>1.12)
 assert(beginAwakening(5400))
 updateExpression(5910,20)
 braceJaw(1,-1)
 updateExpression(5920,10)
 assert(clean()&&f.clench>.96)
 assert(beginAwakening(6800))
 s.coma=true
 updateExpression(7210,10)
 assert(clean())
 s.coma=false
 assert(beginAwakening(8200))
 grab={x:230,y:310}
 updateExpression(8500,10)
 assert(clean())
 grab=null
 console.log('OK  awakening curve, breath, reduced motion, competing reactions and gesture interruption')
}
