 // Bind each uncut upper arm to material rows once. Sleeves can change the
 // local vertex and its normal, so those values still come from the live mesh.
 const shoulderOwner=new Uint8Array(scanned)
 function bindShoulder(id){
  const data=[]
  let lo=580,hi=0
  for(let j=0;j<ranges.length;j+=3)if(ranges[j]===0){
   for(let i=ranges[j+1];i<ranges[j+2];i++){
    if(region[i]!==id||i>=hands.start||raySlot[i])continue
    const k=i*3,x=rest[k],y=rest[k+1],by=bind[k+1],h=Math.floor(by)
    // Keep the cervical blend, curved elbow and hands on their own paths.
    if(y<111||y>=165||h<96||h>=168)continue
    lo=Math.min(lo,h);hi=Math.max(hi,h+1)
    const u=clamp((by-109)/116,0,1)*samples,v=Math.floor(u)
    const w=y<152?smooth(116,147,y+clamp(Math.abs(x)-45,-5,10)):1
    data.push(i,h,by-h,v,u-v,x*.964,Math.min(1,Math.abs(x)/27),by-230,smooth(228,110,by),w)
    shoulderOwner[i]=1<<id
   }
  }
  return {data:Float64Array.from(data),lo,hi}
 }
 const shoulderRows=[null,bindShoulder(1),bindShoulder(2)]
 const shoulderFrame=new Float64Array(12)
 function poseShoulders(frames,tc,ts,breath,turning){
  if(!nativeRows||typeof __poseShoulder!=='function'||!overEdge.panelRect)return 0
  const p=shoulderFrame,off=trunk.upper
  p[0]=tc;p[1]=ts;p[2]=breath;p[3]=off.x;p[4]=off.y;p[5]=off.z
  p.set(overEdge.panelRect,6)
  p[10]=samples
  let done=0
  for(let id=1;id<=2;id++){
   const {data,lo,hi}=shoulderRows[id],table=frames[id]
   if(!data.length||rig[id].mark||!table||!table[lo]||!table[hi])continue
   p[11]=+(bedPresent()&&(!turning||!articulated(limbBase(id))))
   nativeRows.pack(table,lo,hi,null)
   __poseShoulder(pos,norm,rest,src,local,nativeRows.buffer,data,trunkPadding.left.d,trunkPadding.right.d,p)
   done|=1<<id
  }
  return done
 }
