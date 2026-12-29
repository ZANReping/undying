// Drive the forehead lever through extension, flexion and lateral loads.
// Measure C7 -> skull socket (not the eccentric centre of the head).
{
 const V=THREE.Vector3,d=trunk.upper,h=spine.head,f=()=>headPose(),deg=180/Math.PI
 avatar=a;s.motion=true;s.pain=0;s.outfit='gym';s.roomHidden={}
 const tick=n=>{for(let j=0;j<n;j++)simulate()}
 const step=()=>{integrateSpine();faceState.orientation=Math.atan2(h.x-spine.neck.x,spine.neck.y-h.y)}
 const print=a=>a.map(x=>Math.round(x*100)/100).join(' ')
 tick(32)
 for(const room of [0,1,2,3,4,5,6]){
  resetCarrier();Object.assign(h,{x:314,y:56,px:314,py:56,elev:0,twist:0,cervical:null})
  const axis=new V(0,1,0),roll=room===4?Math.PI:room===5?Math.PI/2:room===6?-Math.PI/2:0
  s.roomHidden=room===1?{bed:true}:room===2?{pillow:true}:{}
  a.ward.syncEquipment()
  d.frame.q.setFromAxisAngle(axis,roll);refreshFrame(d)
  if(room>2){d.z=130;d.vz=0}
  else if(room===1)seatFigureOnFloor()
  for(let j=0;j<45;j++)step()
  let low=0,peak=0,longest=0,shortest=1
  const socket=new V(),root=new V()
  const list=[[0,-48,0],[0,54,0],[0,0,-63],[0,0,41],[23,-30,0],[-22,29,0],[0,-48,25],[0,21,-37]]
  const result=[]
  for(const arm of list){
   let last=headPose(true).tilt
   const p=f(),v=new V();placeHeadPoint(v,p,0,0,32)
   grab={c:spine,n:h,spatial:true,world:new V(v.x,-v.y,v.z),x:h.x+arm[0],y:h.y+arm[1],startX:h.x,startY:h.y,height:arm[2],zero:0,roll:0}
   for(let j=0;j<94;j++){
    if(j===35)grab=null
    step()
    const r=headPose(true)
    if(j===34)result.push(Math.round(r.tilt*deg))
    peak=Math.max(peak,Math.abs(last-r.tilt)*deg);last=r.tilt
    const pose=f()
    low=Math.min(low,skullGap(pose))
    bodyPoint(root,d,spine.neck.x,spine.neck.y,c7Z)
    placeHeadPoint(socket,pose,0,atlasY,atlasZ)
    const ratio=root.distanceTo(socket)/cervicalLength
    longest=Math.max(longest,ratio);shortest=Math.min(shortest,ratio)
    // Compare with an independent integration of the seven links.
    let sum=0
    for(let l=-3;l<=3;l++)sum+=Math.cos(l*(h.cervical?.nod||0)/7)
    assert(Math.abs(ratio-sum/7)<1e-6,'stretched cervical arc')
   }
  }
  console.log('pose',room,print(result),'degrees, span',print([shortest,longest]),'max step',peak.toFixed(2))
  assert(longest<=1.000001&&shortest>.949)
  assert(result[0]>30&&result[1]<-37&&peak<4.35&&low>-.9,'grip intervention or unstable release')
  if(room===3)assert(result[0]>47)
 }
}
