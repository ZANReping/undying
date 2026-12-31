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
 const visible=()=>[...face.uniforms.eyeRotation.value.elements,...face.eyes,face.open,face.jaw,
  face.bite,face.tension,face.blank,face.lip,...face.uniforms.lidPress.value.toArray()]
 const continuous=prior=>{
  visible().forEach((v,i)=>assert(Math.abs(prior[i]-v)<1e-8,'transition jumped '+[i,prior[i],v]))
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
    const before=visible()
    s.mind=0;chargeHealth(1)
    frame(100)
    assert(s.health===10&&s.coma&&slackFace.active&&!f.clench)
    continuous(before)
    frame(185)
    assert(face.bite>0&&face.bite<.5&&face.eyes.every(x=>x<.94))
    frame(515)
    assert(face.eyes.every(x=>x>.5&&x<.9)&&face.blank>.8&&face.open>.15)
   }
  }
  const start=slackFace.active?slackFace.start:null
  const before=visible()
  chargeHealth(slow?s.health:0,slow?0:4)
  frame()
  assert(s.coma&&!s.health)
  if(start!=null)assert.equal(slackFace.start,start,'second threshold restarted relaxation')
  else continuous(before)
  assert(slackFace.active&&!f.clench)
  for(const step of steps)frame(step)
  const result=frame()
  assert(result.every(Number.isFinite))
  assert(face.eyes.every(x=>x>.5&&x<.9)&&face.open>.15&&face.open<.35)
  assert(face.blank>.8&&Math.abs(slackFace.x)>.25&&face.bite<.002)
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
 s.motion=false;zero(true,false,[63,242,440,631])
 s.health=100;s.mind=100;s.coma=false;beginAwakening(t);frame()
 assert(!slackFace.active&&!face.blank&&!face.bite&&face.eyes.every(x=>x<.03))
 // A last reflex, pointer movement or controller reset can change the
 // simulation between frames. Neither the eye nor the mouth should
 // sample that unrendered input as the start of the transition.
 const machine=simulation.machine,roller={distress:0}
 simulation.machine={current:roller}
 for(const roll of [0,.57,1])for(const sign of [-1,1]){
  s.health=60;s.mind=77;s.coma=false;s.motion=true
  frame()
  roller.distress=roll
  Object.assign(f,{jaw:.44,stress:.48,flinch:.39,blink:.17,vacant:.32,clench:.14,leadX:sign*.21,leadY:-.18,biteSide:sign})
  Object.assign(gaze,{x:sign*.66,y:-.55})
  reaction.side=sign
  face.update()
  const before=visible(),skin=face.relief.slice(),points=face.pull.slice()
  if(roll===0)assert(Math.abs(face.eyes[0]-face.eyes[1])>.1)
  if(roll===1)assert(before[5]<-.46)
  roller.distress=0;gaze.x=gaze.y=f.leadX=f.leadY=0
  chargeHealth(60)
  face.update();continuous(before)
  frame(240);continuous(before)
  assert(face.relief.every((v,i)=>Math.abs(v-skin[i])<.00001),'surface snapped')
  assert(face.pull.every((v,i)=>Math.abs(v-points[i])<.00001),'brow snapped')
  const oldY=before[5],oldGap=face.open,oldTension=face.tension
  let pitch=oldY
  for(let k=0;k<80;k++){
   frame()
   const y=visible()[5]
   if(k===0)assert.equal(y,oldY)
   assert(Math.abs(y-pitch)<.038,'abrupt eye rotation')
   assert(face.eyes.every(v=>v>=0&&v<=1))
   if(k===8){
    assert(face.tension>0&&face.tension<oldTension)
    assert(face.open<oldGap&&face.open>.15)
    if(roll===1)assert(y>oldY&&y<-.21)
   }
   pitch=y
  }
  assert(!face.bite&&!face.tension&&face.blank>.82&&Math.abs(pitch)<.1)
 }
 simulation.machine=machine
 console.log('OK rendered eye, blink, brow, clench, jaw, lip and tension continuity, both sides and rolled gaze')
 console.log('OK gradual and instant zero, prior coma, dropped frames, gravity and revival')
}
