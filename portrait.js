// Shared expression state for the ward camera and the model viewer.
const faceState={alarm:0,vacant:0,blink:0,next:1850,started:-500,flinch:0,stress:0,jaw:0,look:0,leadX:0,leadY:0,
  clench:0,biteAge:Infinity,biteForce:0,biteSide:1,hair:0,hairV:0,breath:0,breathPhase:0,orientation:0}
// Centre-line motion sampled from a 24 fps prolonged blink. The knots
// track the upper lash, not the exposed area of the iris. A monotone
// cubic preserves the measured slow start and gentle contact at either
// end, even when a frame falls between two samples.
const lidDown=[0,.013,.044,.135,.228,.398,.557,.746,.854,.955,.992,1]
const lidUp=[1,.958,.894,.801,.64,.45,.318,.185,.099,.044,.016,0]
function lidAt(path,phase){
 const n=path.length-1
 if(phase<=0)return path[0]
 if(phase>=1)return path[n]
 const s=phase*n,i=s|0,u=s-i
 const a=path[i],b=path[i+1],delta=b-a
 const before=i>0?a-path[i-1]:0,after=i+1<n?path[i+2]-b:0
 const m=2*delta*before/(delta+before),k=2*delta*after/(delta+after)
 return a+u*(m+u*(3*delta-2*m-k+u*(m+k-2*delta)))
}
function blinkAt(time,slow=false){
 // Same trajectory for an involuntary blink and the long held pose.
 // Omit most of the open lead-in when looping the viewer preview.
 const down=slow?22*1000/24:86,hold=slow?96*1000/24:34,up=slow?33*1000/24:152
 return time<=down?lidAt(lidDown,time/down):lidAt(lidUp,(time-down-hold)/up)
}
// A click restores all gameplay state synchronously. Only these
// rendering and muscle targets ease in, and none enter the save.
const waking={start:0,active:false,elapsed:0,nod:0,turn:0,curl:0,lids:0,focus:0,inhale:0,skew:0,shade:0}
function endAwakening(){
 Object.assign(waking,{active:false,nod:0,turn:0,curl:0,lids:0,focus:0,inhale:0,skew:0,shade:0})
}
function beginAwakening(t){
 slackFace.active=false
 slackFace.drawn.ready=false
 endAwakening()
 const slow=s.motion&&!(typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches)
 const f=faceState
 Object.assign(f,{blink:slow?1:0,flinch:0,stress:0,jaw:slow?.13:0,clench:0,biteForce:0,biteAge:Infinity,
  biteSide:1,leadX:0,leadY:0,started:t-1000,next:t+(slow?3160:2050),sealed:true})
 if(!slow){f.breath=f.breathPhase=0;return false}
 f.breathPhase=-.73-1.56*2.4
 Object.assign(waking,{start:t,active:true,elapsed:0,lids:1,focus:1})
 return true
}
function wakePose(t){
 const w=waking
 if(!w.active)return
 const ms=w.elapsed=Math.max(0,t-w.start)
 if(ms>=1920||!s.motion||isDown()||hitAt>=w.start||grab||faceState.biteAge<570){
  endAwakening()
  return
 }
 const rise=(a,b)=>footSoft(a,b,ms)
 const pulse=(a,b,c)=>rise(a,b)*(1-rise(b,c))
 // A shallow first opening, a short squeeze, then a slower refocus.
 // Reuse the measured lash trajectory, including the two soft contacts.
 const first=lidAt(lidUp,(ms-136)/555)
 const recoil=lidAt(lidDown,(ms-649)/177)
 const last=lidAt(lidUp,(ms-849)/594)
 w.lids=clamp(.274+.726*first+.423*recoil-.697*(1-last),0,1)
 w.skew=.024*pulse(175,445,674)-.019*pulse(875,1118,1400)
 w.focus=1-rise(674,1540)
 w.inhale=1.23*rise(24,631)-1.90*rise(664,1560)
 w.nod=pulse(37,585,1320)-.16*pulse(1180,1410,1760)
 w.turn=pulse(205,796,1585)-.13*pulse(1320,1648,1920)
 w.curl=pulse(170,559,1110)+.19*pulse(980,1200,1550)
 w.shade=pulse(0,217,1010)
}
// The bite is a short contact response, independent of the impulse on
// the bones. Even a light cut or the last stroke of a saw can trigger it.
// Start on the next displayed pose so a slow GPU cannot skip the attack.
function braceJaw(strength,side){
 if(isDown()||missingHemispheres()===2||strength<=0)return
 const f=faceState
 f.biteAge=0;f.biteSide=side
 f.biteForce=f.clench=Math.max(f.clench,.64+.36*Math.sqrt(clamp(strength,0,1)))
 f.jaw=0
}
// Keep the pointer in viewport coordinates. Even a stationary fingertip
// can cross the face when the other hand orbits the camera or moves the
// body. Do not share the picking ray or disturb an ongoing tool gesture.
const gazePointer={camera:null,id:null,x:0,y:0,down:false,linger:0}
function forgetGaze(){
 const p=gazePointer
 p.camera=p.id=null;p.down=false;p.linger=0
 gaze.tx=gaze.ty=0
}
function aimGaze(camera,active,e,x,y){
 const down=active.size>0
 if(down?active.keys().next().value!==e.pointerId:e.pointerType==='touch')return
 const p=gazePointer
 p.camera=camera;p.id=e.pointerId;p.x=x;p.y=y;p.down=down;p.linger=0
}
function liftGaze(camera,active,e,x,y){
 if(active.size){
  const [id,p]=active.entries().next().value
  aimGaze(camera,active,{pointerId:id},p.x,p.y)
  }else if(typeof roomFrame==='undefined'?x<0||x>627||y<0||y>627:!roomFrame.contains(x,y))forgetGaze()
 else{
  // Preserve a quick tap for a few frames even if pointerdown and up
  // are delivered together. A mouse stays at its last hover position.
  const p=gazePointer
  p.down=false;p.x=x;p.y=y
  p.linger=e.pointerType==='touch'?128:0
 }
}
function leaveGaze(){
 if(!gazePointer.down&&!gazePointer.linger)forgetGaze()
}
const eyePlane=[{},{},{}]
function eyeProjection(out,frame,x,y,view,lens){
 // Midpoint of the two irises on the fitted optical surface.
 placeHeadPoint(out,frame,.411+x,11.794+y,27.4)
 const u=out.x,v=-out.y,w=out.z
 const depth=-(u*view[2]+v*view[6]+w*view[10]+view[14])
 out.z=depth
 const k=313.5/Math.max(.1,depth)
 out.x=313.5+k*lens[0]*(u*view[0]+v*view[4]+w*view[8]+view[12])
 out.y=313.5-k*lens[5]*(u*view[1]+v*view[5]+w*view[9]+view[13])
}
function projectGaze(){
 const {camera,x,y}=gazePointer
 const view=camera.matrixWorldInverse.elements,lens=camera.projectionMatrix.elements
 const frame=headPose(),o=eyePlane[0],u=eyePlane[1],v=eyePlane[2]
 eyeProjection(o,frame,0,0,view,lens)
 if(o.z<=camera.near+1){gaze.tx=gaze.ty=0;return}
 eyeProjection(u,frame,1,0,view,lens)
 eyeProjection(v,frame,0,1,view,lens)
 const pitch=313.5*lens[5]/o.z
 const a=(u.x-o.x)/pitch,b=(v.x-o.x)/pitch,c=(u.y-o.y)/pitch,d=(v.y-o.y)/pitch
 // A damped inverse of the projected facial axes preserves the screen
 // direction under roll and foreshortening without flipping at profile.
 const xx=a*a+c*c+.0625,yy=b*b+d*d+.0625,xy=a*b+c*d
 const k=1.0625/(xx*yy-xy*xy)
 const dx=x-o.x,dy=y-o.y,r=a*dx+c*dy,s=b*dx+d*dy
 const span=clamp(101*Math.sqrt(pitch),72,179)
 gaze.tx=Math.tanh(k*(yy*r-xy*s)/span)
 gaze.ty=Math.tanh(k*(xx*s-xy*r)/(span*1.32))
}
// Sample the face after reflexes and gaze limits, before external grips.
// This survives an impact and any number of physics steps between draws.
// Nothing here enters the save. A restored passive face is already at rest.
const loadExpression={pitch:-.49,blink:.12}
const slackFace={active:false,x:0,y:0,skew:0,lip:0,tone:0,
 drawn:{ready:false,x:0,y:0,lids:[0,0],open:0,lip:0,bite:0,tension:0,blank:0},
 vx:0,vy:0,vskew:0,vlip:0,vtone:0,vblink:0,vjaw:0}
function yieldFace(t){
 const p=slackFace,f=faceState,h=headPose(),first=!p.active
 if(first){
  const last=p.drawn
  p.active=true
  p.x=last.x;p.y=last.y
  f.blink=(last.lids[0]+last.lids[1])*.5
  p.skew=(last.lids[1]-last.lids[0])*.5
  f.jaw=last.open;p.lip=last.lip
  // With the face straight up, retain a small common resting bias in
  // the last direction of attention. Never roll the eyes independently.
  p.side=Math.sign(Math.abs(p.x)>.14?p.x:Math.abs(h.sr)>.14?h.sr:f.biteSide)||1
  // Stop generating impulses immediately. The visible contraction
  // fades independently, including an asymmetrical blink or a clench.
  f.clench=f.biteForce=f.flinch=f.stress=0;f.biteAge=Infinity
  p.last=p.start=t
  p.tone=0
  p.vblink=p.vjaw=p.vx=p.vy=p.vtone=p.vskew=p.vlip=0
  p.dx=p.dy=p.dz=p.ax=p.ay=p.az=p.period=0
  f.started=t-1000;f.sealed=true
 }
 f.next=t+1920
 // Apparent gravity = world gravity less the acceleration of the head.
 // Average over a few physics steps, limiting impulses from teleports.
 // The skull centre moves around the atlas during a turn. Measure
 // acceleration over the real interval between poses, even if the
 // animation step is capped. Velocities live at interval midpoints.
 const age=Math.max(0,t-p.start),elapsed=Math.max(0,t-p.last)
 if(!first&&elapsed>0){
  const step=Math.max(.35,elapsed/16.667),half=.5*(step+(p.period||step))
  const dx=(h.x-p.px)/step,dy=(h.y-p.py)/step,dz=(h.z-p.pz)/step
  const k=(s.motion&&Math.hypot(dx,dy,dz)<18)?1/(.38*half):0
  const ease=1-Math.exp(-elapsed/65)
  p.period=step
  p.ax+=ease*(clamp((p.dx-dx)*k,-1.4,1.4)-p.ax)
  p.ay+=ease*(clamp((p.dy-dy)*k,-1.4,1.4)-p.ay)
  p.az+=ease*(clamp((p.dz-dz)*k,-1.4,1.4)-p.az)
  p.dx=dx;p.dy=dy;p.dz=dz
 }
 p.px=h.x;p.py=h.y;p.pz=h.z
 // Invert exactly the same ZXY transform used by placeHeadPoint.
 const u=h.c*p.ax+h.s*p.ay,v=h.c*p.ay-h.s*p.ax,z=p.az-1
 const w=h.ct*z-h.st*v
 const gx=h.cr*u-h.sr*w,gy=h.ct*v+h.st*z,gz=h.sr*u+h.cr*w
 const side=Math.exp(-5.6*(gx*gx+gy*gy))*p.side
 // Simulation discards excess fixed steps on a long frame. A passive
 // spring can advance the full display interval analytically, even on
 // a busy frame with several marks and a low refresh rate.
 p.last=t
 function settle(body,name,speed,target,ms,delay=0){
  // Exact critically damped step. A suspended tab or slow frame
  // cannot overshoot the travel allowed by the eyelid or jaw.
  const h=first&&!p.drawn.ready?ms*20:clamp(age-delay,0,elapsed)
  if(!h)return
  const q=h/ms,decay=Math.exp(-q)
  const delta=body[name]-target,a=p[speed]+delta/ms
  body[name]=target+(delta+h*a)*decay
  p[speed]=(p[speed]-q*a)*decay
  if(Math.abs(body[name]-target)+ms*Math.abs(p[speed])<.00006){
   body[name]=target;p[speed]=0
  }
 }
 // Keep the last loaded eye pose while the loop remains attached.
 // Changing just the spring targets preserves continuity on release,
 // even if several fixed ticks elapsed between two rendered frames.
 const mount=typeof simulation!=='undefined'&&simulation.machine?.current
 const held=!!(mount?.suspendedGaze&&mount.engaged&&!s.health&&!neckJoint.mark&&!trunk.upper.gone)
 // A stow or unload can follow a long paused menu. None of the time
 // in that menu counts towards relaxing the newly released eyes.
 const released=!first&&p.held&&!held
 p.held=held
 const lidDelay=released?age:53
 settle(p,'tone','vtone',1,78)
 settle(f,'blink','vblink',held?loadExpression.blink:clamp(.706+.123*gy+.034*gz,.53,.865),120,lidDelay)
 // Use the same response for both lids. Even a fully shut single lid
 // will stay within its own range as the mean and difference relax.
 settle(p,'skew','vskew',held?0:clamp(.025*gx+.012*p.side,-.036,.036),120,lidDelay)
 settle(f,'jaw','vjaw',clamp(.259+.126*gy+.051*gz,.157,.422),110,12)
 settle(p,'lip','vlip',clamp(.34*gx,-.42,.42),114,41)
 settle(p,'x','vx',held?0:.89*Math.tanh(1.66*gx+.63*side),97,released?age:42)
 const down=.75*Math.tanh(1.39*gy+.106)
 settle(p,'y','vy',held?loadExpression.pitch/.126:down*(down<0?.096/.126:1),119,released?age:35)
 f.clench=0
}

function updateExpression(t,dt){
 // Repeated hits can exhaust mind before health. Use the same loss of
 // muscle control as the HUD, including a restored or latched collapse.
 const limp=isDown()
 const f=faceState, loss=missingHemispheres(), vacant=loss===2, alive=!limp&&!vacant
 wakePose(t)
 const ease=(a,b,period)=>a+(b-a)*(1-Math.exp(-dt/period))
 const watch=alive&&typeof lookingThroughStock==='function'&&lookingThroughStock()
 const fixture=watch?simulation.machine.current:null
 // Anticipation rises as the aperture closes. Eye motion, expression
 // and respiration use different time scales instead of a pose swap.
 const danger=watch?.39+.26*fixture.gate+.15*fixture.lever+(fixture.bladeV?.28:0):0
 f.alarm=ease(f.alarm,s.motion?Math.min(1,danger):0,danger>f.alarm?fixture?.bladeV?64:260:380)
 if(f.alarm<.001)f.alarm=0
 const target=loss===1?.34:+vacant
 f.vacant=s.motion?ease(f.vacant,target,vacant?102:148):target
 if(Math.abs(f.vacant-target)<.002)f.vacant=target
 if(!limp&&slackFace.active){
  slackFace.active=false;f.started=t-1000;f.next=t+1670;f.sealed=true
 }
 if(limp)yieldFace(t)
 const age=t-hitAt, peak=heal?0:reaction.strength
 const shock=peak*(1-Math.exp(-Math.max(0,age)/32))*Math.exp(-Math.max(0,age-90)/230)
 if(!limp){
  if(t>=f.next){
   f.started=t;f.sealed=false
   f.next=t+2800+Math.random()*3550-vitalScale('pain')*8
  }
  const phase=t-f.started
  f.blink=s.motion?blinkAt(phase):0
  // At a low refresh rate still show one frame of full contact. Do
  // not replay a missed blink after tab suspension or motion pause.
  if(!s.motion)f.sealed=true
  else if(!f.sealed&&phase>=86&&phase<238){
   f.blink=1;f.sealed=true
  }
  if(waking.active)f.blink=waking.lids
  if(vacant){f.blink=0;f.started=-500;f.sealed=true;f.next=t+1920}
 }
 f.flinch=ease(f.flinch,alive?Math.max(shock,reaction.pull*.52):0,shock>f.flinch?28:125)
 f.stress=ease(f.stress,alive?(vitalScale('pain')*.006+(100-vitalScale('mind'))*.003+reaction.pull*.3):0,360)
 const separated=!!neckJoint.mark
 if(!separated)f.breathPhase+=dt*(.0024+.000019*vitalScale('pain')+.0035*f.alarm)
 const ventilation=typeof avatar==='undefined'?1:avatar?.patient?.organs.state.ventilation??1
 const breath=waking.active?lerp(waking.inhale,Math.sin(f.breathPhase),footSoft(1430,1820,waking.elapsed)):Math.sin(f.breathPhase)
 f.breath=separated?0:ease(f.breath,alive&&s.motion?breath*ventilation:0,waking.active?58:100)
 if(!alive||heal)f.biteAge=Infinity
 if(!limp){
  const release=clamp((f.biteAge-138)/432,0,1)
  f.clench=f.biteForce*(1-release*release*(3-2*release))
  f.biteAge+=dt
  const rest=vacant?.244:alive?f.stress*(.13+.07*f.breath)+reaction.pull*.085:0
  const relax=waking.active?.13*(1-footSoft(590,1190,waking.elapsed))+.094*waking.nod:0
  f.jaw=ease(f.jaw,(rest+relax+f.alarm*(.25+.085*f.breath+.023*Math.sin(t*.041)))*(1-f.clench),f.clench>.2?30:waking.active?68:220)
 }
 const angle=neckJoint.mark?spine.head.turn:Math.atan2(spine.head.x-spine.neck.x,spine.neck.y-spine.head.y)
 const tracking=alive&&!watch&&!!gazePointer.camera
 if(tracking){
  f.orientation=angle+gaze.x*.025
  projectGaze()
 }
 const attention=tracking?null:connectedGrip(grab)?grab:(!heal&&age<880?{x:flashPoint[0],y:flashPoint[1]}:null)
 const tx=attention?clamp((attention.x-314)/126,-1,1):gaze.tx
 const ty=attention?clamp((attention.y-75)/265,-1,1):gaze.ty
 const drift=s.motion?(tracking?.013:.12)*Math.sin(t*.0014)*Math.cos(t*.002):0
 const slow=waking.focus
 const sighted=alive&&!(s.loose&&outsideBody('leftEye')&&outsideBody('rightEye'))
 const shut=!slow&&(f.blink>=.93||f.clench>=.59)
 // Stay near the horizon. Brief upward glances use the normal eye
 // response, so an interrupted glance can relax from the exact angle.
 const glance=watch&&s.motion?footSoft(.81,.991,Math.sin(t*.00129+.45*Math.sin(t*.00211))):0
 const x=!sighted?0:watch?drift*.29+f.alarm*.165*Math.tanh(4*Math.sin(t*.0036)*Math.cos(t*.0061)):lerp(tx*.87+drift,-.196*waking.turn,slow)
 const y=vacant?.21:!sighted?0:watch?-.082-.77*glance-.31*f.alarm*(fixture.bladeV?1:0):lerp(ty*.77,.31*footSoft(74,516,waking.elapsed),slow)
 if(!sighted||!shut){
  // A saccade precedes the slower neck response. Keep its extra range
  // entirely inside the eye shader so no joint gets a larger excursion.
  const left=gaze.x+f.leadX,up=gaze.y+f.leadY
  gaze.x=ease(gaze.x,x,120);gaze.y=ease(gaze.y,y,150)
  if(tracking&&sighted){
   const period=48+12*(1-Math.min(1,Math.hypot(tx-left,ty-up)))
   f.leadX=ease(left,x+tx*.11*(1-slow),period)-gaze.x
   f.leadY=ease(up,y+ty*.19*(1-slow),period*1.12)-gaze.y
  }else{
   f.leadX=ease(f.leadX,0,52);f.leadY=ease(f.leadY,0,57)
  }
 }
 if(gazePointer.linger>0&&(gazePointer.linger-=dt)<=0)forgetGaze()
 f.orientation=angle+gaze.x*.025
 const h=clamp(dt/16.667,0,3)
 f.hairV+=(angle-f.hair)*.058*h
 f.hairV*=Math.exp(-h*.29)
 f.hair+=f.hairV*h
}
