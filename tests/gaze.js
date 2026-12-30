// node tests/continuity.cjs --gaze
// Run the actual ward pointer dispatcher. Only the DOM, tool callbacks,
// and browser capture are stubs, so test touches never mutate a save.
var roomFrame={span:627,x0:0,x1:627,y0:0,y1:627,width:627,height:627,stretch:1,view:c=>c,
 contains:(x,y)=>x>=0&&x<=627&&y>=0&&y<=627,fx:x=>x/627,fy:y=>y/627}
var window={addEventListener(){}},target={style:{},setPointerCapture(){}},point=e=>[e.x,e.y]
var el=()=>({firstElementChild:{style:{}},classList:{remove(){},toggle(){},contains:()=>false}})
var reticle={style:{},classList:{toggle(){}},firstElementChild:{}}
var actions={handles:{current:null,find:()=>null},hover(){},cancel(){},gripAt:()=>false,leave(){},begin(){},move(){},end(){}}
viewerAction=()=>{}
document.addEventListener=()=>{}
{
 avatar=a
 Object.assign(s,{motion:false,marks:[],health:100,mind:100,pain:0,coma:false,loose:{},selected:2})
 const {camera:cam,state:st,place,install}=a.controls
 const {face,eyes}=a.patient,rot=face.uniforms.eyeRotation.value
 const V=THREE.Vector3
 let t=300
 function frame(n=1){
  for(let i=0;i<n;i++)updateExpression(t+=16.6667,16.6667)
  face.update()
  assert(rot.elements.every(Number.isFinite))
 }
 const clear=()=>{
  forgetGaze();gaze.x=gaze.y=faceState.leadX=faceState.leadY=0
  frame()
 }
 const axis=(x,y)=>{
  const p=new V()
  placeHeadPoint(p,headPose(),.411+x,11.794+y,27.4)
  p.y*=-1;p.project(cam)
  return new V((1+p.x)*313.5,(1-p.y)*313.5)
 }
 // Invert the sampled optical rotation at the two authored iris centres.
 const iris=()=>{
  const m=rot.clone().transpose(),d=new V()
  for(const sign of [-1,1]){
   const x=sign*6.32-.03,y=3.85
   const pole=new V(x,y,Math.sqrt(22.6*22.6-x*x-y*y))
   d.add(pole.clone().applyMatrix3(m).sub(pole))
  }
  return d.multiplyScalar(.5)
 }
 const pointer=(type,id=1,x=314,y=314,device='touch')=>{
  target['onpointer'+type]({type:'pointer'+type,pointerType:device,pointerId:id,x,y,button:0,buttons:1})
 }
 // Installing the pointer handlers resets the camera to the room.
 // Set the face close-up afterwards so the iris is actually on screen.
 install()
 Object.assign(st,{turn:0,tilt:0,roll:0,distance:260})
 st.center.set(314,-72,42)
 a.render(t)
 assert(a.controls.hit(314,314))
 const counts={}
 avatar.workshop={begin(){counts.work=1;return true},move(){counts.work++},end(){},hover(){}}
 actions.begin=()=>counts.tool=1
 actions.move=()=>counts.tool++
 for(const tool of [2,5,7,15,17,24]){
  s.selected=tool
  const group=benchTool(tool)?'work':'tool'
  counts[group]=0
  pointer('down',7)
  assert(gazePointer.down&&gazePointer.id===7&&counts[group]===1)
  pointer('move',7,80,310)
  frame(6)
  assert(iris().x< -2.18&&gaze.tx<-.7,'left '+tool)
  pointer('move',7,712,310)
  leaveGaze()
  frame(9)
  assert(iris().x>2.34&&gaze.tx>.88&&counts[group]===3,'right '+tool)
  pointer('up',7,712,310)
  assert(!gazePointer.camera)
  clear()
 }
 console.log('OK 6 tools, press, moving stroke and pointer capture past the edge')
 s.selected=2;dragMode=true
 pointer('down',4)
 assert(grab)
 pointer('move',4,201,286);frame(5)
 assert(gaze.tx<-.43&&iris().x<-.98)
 pointer('down',9,515,370);pointer('move',9,550,390);frame()
 assert(gazePointer.id===4&&gazePointer.x===201)
 pointer('up',4,201,286);frame(7)
 assert(gazePointer.id===9&&gazePointer.x===550&&gaze.tx>.5)
 pointer('cancel',9)
 assert(!gazePointer.camera&&!grab)
 dragMode=false
 pointer('down',2);pointer('up',2,496,260)
 leaveGaze()
 frame(3)
 assert(iris().x>1.2,'tap lost before rendering')
 frame(10);assert(!gazePointer.camera)
 console.log('OK primary touch, twist, handover, cancel and tap linger')
 const mouse={pointerId:1,pointerType:'mouse'},empty=new Map()
 let worst=1
 for(const [tilt,turn,roll,twist,distance] of [[0,0,0,0,990],[.41,-.68,.52,.33,320],[-.28,1.1,.4,-.34,119],[.62,-2.5,2.8,-.43,1780],[.08,Math.PI,0,0,254]]){
  Object.assign(st,{turn,tilt,roll,distance})
  place()
  spine.head.twist=twist
  for(const [x,y] of [[1,0],[0,1],[-1,0],[0,-1],[1,1],[-1,-1]]){
   clear()
   const o=axis(0,0),want=axis(x,y).sub(o).normalize(),p=want.clone().multiplyScalar(106).add(o)
   aimGaze(cam,empty,mouse,p.x,p.y)
   frame(7)
   const d=iris(),result=axis(d.x,d.y).sub(axis(0,0)).normalize()
   const similarity=result.dot(want)
   worst=Math.min(worst,similarity)
   assert(similarity>.84,'wrong direction '+[similarity,tilt,turn,roll,twist,x,y])
  }
 }
 console.log('OK 30 head/camera directions, worst projected cosine',worst.toFixed(3))
 spine.head.twist=0
 Object.assign(st,{turn:0,roll:0,tilt:0,distance:256})
 place();clear()
 const range=[]
 for(const [x,y] of [[850,313],[-300,313],[313,-461],[313,861]]){
  clear();aimGaze(cam,empty,mouse,x,y);frame(49)
  const q=iris()
  range.push(+Math.hypot(q.x,q.y).toFixed(2))
  assert(Math.hypot(q.x,q.y)>(x===313?1.79:3))
 }
 console.log('OK optical travel R/L/U/D',range)
 clear()
 aimGaze(cam,empty,mouse,609,315);frame(12)
 assert(iris().x>2.9)
 st.roll=Math.PI;place();frame(13)
 assert(iris().x< -2.9,'stationary pointer after orbit')
 st.roll=0;st.tilt=Math.PI/2;place();frame()
 st.tilt=0;place();frame(12)
 leaveGaze();assert(!gazePointer.camera)
 const shut=()=>{
  s.motion=true
  faceState.started=t-88;faceState.next=t+7000
  const before=iris()
  aimGaze(cam,empty,mouse,16,313)
  frame()
  assert(faceState.blink===1&&face.eyes.every(y=>y===1))
  assert(iris().distanceTo(before)<.00001,'moved while shut')
  frame(25)
  assert(iris().x< -2.62)
 }
 shut()
 s.coma=true;aimGaze(cam,empty,mouse,618,313);frame(30)
 assert(slackFace.active&&iris().length()>.25&&face.eyes.every(y=>y>.5&&y<.9))
 // Finish settling before comparing the passive direction across input.
 frame(60)
 const rest=iris()
 aimGaze(cam,empty,mouse,4,313);frame(40)
 assert(iris().distanceTo(rest)<.065,'pointer moved a passive eye')
 s.coma=false;aimGaze(cam,empty,mouse,618,313)
 s.loose={leftBrain:{},rightBrain:{}};frame(56)
 assert(Math.abs(iris().x)<.002&&Math.abs(gaze.x)<.003)
 s.loose={leftEye:{},rightEye:{}};eyes.update(false);frame(56)
 assert(Math.abs(iris().x)<.003)
 delete s.loose.rightEye;eyes.update(false);frame(39)
 assert(iris().x>2.83&&eyes.parts[0].mesh.visible&&!eyes.parts[1].mesh.visible)
 assert(eyes.parts[0].mesh.material.userData.optics.eyeRotation.value===rot)
 console.log('OK blink, coma, absent response and one fitted globe')
 s.motion=false;s.loose={};s.marks=[{id:0,p:0,neck:true,cut:true,y:neckLine,x:314}]
 s.training={fatal:{active:5,bought:5}}
 rebuildRig()
 Object.assign(spine.head,{x:439,y:226,z:15,tilt:-.29,turn:1.9,roll:.36})
 st.center.set(437,-233,42);st.roll=.39;place()
 clear()
 const origin=axis(0,0),goal=axis(1,0).sub(origin).normalize().multiplyScalar(200).add(origin)
 aimGaze(cam,empty,mouse,goal.x,goal.y)
 frame(20)
 assert(iris().x>2.16&&Math.abs(iris().y)<.19)
 assert.equal(spine.head.turn,1.9)
 st.center.z=-420;place();frame(50)
 assert(gaze.tx===0&&gaze.ty===0&&iris().length()<.003)
 console.log('OK moved and rotated independent head, target behind camera')
}
