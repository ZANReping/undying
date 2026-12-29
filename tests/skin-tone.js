// Return only aggregate stats for shared skin patches in an identical
// orthographic, frozen pose, without saving or diffing entire images.
// Each report has size, median, p90 and p99 maximum channel differences,
// followed by the mean RGB before and after the clothing change.
()=>{
 const c=el('dressView')
 s.motion=false;s.sound=false
 for(let i=0;i<60;i++)simulate()
 Object.assign(c.pose,{full:true,yaw:0,pitch:0,roll:0,zoom:1})
 function take(key,dye=0){
  wearOutfit(key,dye)
  faceState.breath=0
  avatar.render(1100)
  return c.getContext('2d').getImageData(0,0,c.width,c.height)
 }
 const ref=take('underwear')
 const W=ref.width,H=ref.height,unit=H/Math.max(713,190*H/W)
 const result={}
 const values=(a,b)=>{
  const summary={}
  for(const [label,x1,x2,y1,y2] of [
    ['cheeks',4,15,74,84],['elbow',50,95,195,259],['hand',47,122,272,310],
    ['calf',5,45,409,515],['foot',5,53,549,608],['waist',3,20,182,211]
  ]){
   const deltas=[],before=[0,0,0],after=[0,0,0]
   for(let i=0;i<W*H*4;i+=4){
    if(a.data[i+3]<254||b.data[i+3]<254)continue
    const x=Math.abs(((i/4)%W+.5-W*.5)/unit),y=(Math.floor(i/4/W)+.5-H*.5)/unit+316
    if(x<x1||x>x2||y<y1||y>y2)continue
    let m=0
    for(let j=0;j<3;j++){
     before[j]+=a.data[i+j];after[j]+=b.data[i+j]
     m=Math.max(m,Math.abs(a.data[i+j]-b.data[i+j]))
    }
    deltas.push(m)
   }
   deltas.sort((x,y)=>x-y)
   let n=deltas.length
   const average=arr=>arr.map(x=>Math.round(x/n))
   summary[label]=[n,...[.5,.9,.99].map(q=>deltas[Math.floor(n*q)]),average(before),average(after)]
  }
  return summary
 }
 for(const [k,dye] of [['none',0],['underwear-none',2],['none-underwear',4],['underwear',3],['underwear',0]])result[k+':'+dye]=values(ref,take(k,dye))
 return result
}
