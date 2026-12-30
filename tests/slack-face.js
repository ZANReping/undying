// Test the rendered face, not just the flags on the patient.
{
 const face=a.patient.face,f=faceState
 Object.assign(s,{marks:[],motion:true,health:100,mind:100,pain:0,coma:false,loose:{}})
 s.training=baseTraining()
 let t=8000
 function frame(ms=16.67){
  t+=ms;updateExpression(t,Math.min(ms,100));face.update()
  return [...face.eyes,face.open,face.blank,slackFace.x,slackFace.y]
 }
 function zero(slow,fromComa,steps){
  Object.assign(s,{mind:100,health:33,pain:0,coma:false})
  Object.assign(f,{clench:0,biteAge:Infinity,leadX:0,leadY:0,biteSide:1,next:t+5800})
  Object.assign(gaze,{x:.17,y:.08})
  frame()
  if(slow){
   for(let j=0;j<2;j++){
    s.pain+=22;s.mind-=7;chargeHealth(11);braceJaw(1,1);frame(64)
    assert(face.bite>.5&&face.eyes.every(x=>x>.99))
   }
   if(fromComa){
    s.mind=0;chargeHealth(1)
    frame(100)
    assert(s.health===10&&s.coma&&slackFace.active&&!face.bite)
    assert(face.eyes.every(x=>x<.91),'mind exhaustion forced a blink')
    frame(700)
    assert(face.eyes.every(x=>x>.5&&x<.9)&&face.blank>.8&&face.open>.15)
   }
  }
  const start=slackFace.active?slackFace.start:null
  chargeHealth(slow?s.health:0,slow?0:4)
  frame()
  assert(s.coma&&!s.health)
  if(start!=null)assert.equal(slackFace.start,start,'second threshold restarted relaxation')
  assert(slackFace.active&&!face.bite&&!f.clench)
  for(const step of steps)frame(step)
  const result=frame()
  assert(result.every(Number.isFinite))
  assert(face.eyes.every(x=>x>.5&&x<.9)&&face.open>.15&&face.open<.35)
  assert(face.blank>.8&&Math.abs(slackFace.x)>.25)
  return result
 }
 const first=zero(false,false,Array(90).fill(16.67))
 for(const slow of [true,false])for(const coma of [true,false]){
  const pose=zero(slow,coma,[310,370,820])
  pose.forEach((x,i)=>assert(Math.abs((i===4?Math.abs(x):x)-(i===4?Math.abs(first[i]):first[i]))<.028,'slow pose '+[pose,i]))
 }
 const head=spine.head
 for(const tilt of [-.65,.65]){
  head.twist=tilt;frame(920)
  assert(slackFace.x*tilt>.28)
  assert(Math.abs(slackFace.ax)<.05,'long frame amplified a small head turn')
  const slow=slackFace.x
  for(let j=0;j<48;j++)frame()
  assert(Math.abs(slackFace.x-slow)<.04,'transient acceleration persisted after a long frame')
 }
 head.twist=0
 s.motion=false;zero(true,false,[])
 s.health=100;s.mind=100;s.coma=false;beginAwakening(t);frame()
 assert(!slackFace.active&&!face.blank&&!face.bite&&face.eyes.every(x=>x<.03))
 console.log('OK gradual and instant zero, prior coma, dropped frames, gravity and revival')
}
