// Orthographic intervals of the actual bent, squeezed mesh. The bin
// index changes only with the local shape, never as the contact moves.
// Query either along local X for a palm/sole, or Y for a thigh.
function makeMouldEnvelope(){
 const bins=[],result={fit,interval,overlap,lo:0,hi:0}
 const d={},e={},f={},front=new Float64Array(48*57),back=front.slice()
 let stamp=0,visited=new Uint32Array()
 let cache,version=-1,mode=-1,P,I,U,X
 function fit(geometry,lateral=false){
  const attr=geometry.attributes.position
  if(cache===attr&&version===attr.version&&mode===lateral)return
  cache=attr;version=attr.version;mode=lateral
  P=attr.array;I=geometry.index.array
  if(visited.length<I.length)visited=new Uint32Array(I.length)
  X=lateral?1:0;U=1-X
  for(const b of bins)if(b)b.length=0
  front.fill(-Infinity);back.fill(-Infinity)
  for(let k=0;k<I.length;k+=3){
   const i=3*I[k],j=3*I[k+1],l=3*I[k+2]
   const a=P[i+U],b=P[j+U],c=P[l+U]
   const d=P[i+2],e=P[j+2],f=P[l+2]
   const far=Math.max(P[i+X],P[j+X],P[l+X]),near=-Math.min(P[i+X],P[j+X],P[l+X])
   const first=Math.floor(Math.min(a,b,c))+24,last=Math.floor(Math.max(a,b,c))+24
   for(let v=Math.floor(Math.min(d,e,f))+4,end=Math.floor(Math.max(d,e,f))+4;v<=end;v++){
    for(let u=first;u<=last;u++){
     const cell=48*v+u
     const bin=bins[cell]??=[]
     bin.push(k)
     if(far>front[cell])front[cell]=far
     if(near>back[cell])back[cell]=near
    }
   }
  }
 }
 function interval(u,v){
  if(Math.abs(u)>23||v< -3||v>52)return false
  const bin=bins[48*(Math.floor(v)+4)+Math.floor(u)+24]
  if(!bin?.length)return false
  let lo=Infinity,hi=-Infinity
  for(let h=0;h<bin.length;h++){
   const k=bin[h],i=3*I[k],j=3*I[k+1],l=3*I[k+2]
   const a=P[i+U],b=P[j+U],c=P[l+U]
   if(a>u&&b>u&&c>u||a<u&&b<u&&c<u)continue
   const d=P[i+2],e=P[j+2],f=P[l+2]
   if(d>v&&e>v&&f>v||d<v&&e<v&&f<v)continue
   const det=(b-a)*(f-d)-(c-a)*(e-d)
   if(Math.abs(det)<1e-10)continue
   const s=((u-a)*(f-d)-(v-d)*(c-a))/det
   const t=((v-d)*(b-a)-(u-a)*(e-d))/det
   if(s<0||t<0||s+t>1)continue
   const x=P[i+X]+s*(P[j+X]-P[i+X])+t*(P[l+X]-P[i+X])
   if(x<lo)lo=x
   if(x>hi)hi=x
  }
  result.lo=lo;result.hi=hi
  return hi>lo
 }
 // A curved support can enter the centre of a coarse face without
 // enclosing a vertex. Project both faces along the contact normal.
 // Separation is linear over the common polygon. Its extrema occur
 // at a contained corner or at the crossing of two projected edges.
 function corner(p,a,b,c,sign){
  const by=b.y-a.y,bz=b.z-a.z,cy=c.y-a.y,cz=c.z-a.z
  const det=by*cz-bz*cy
  if(Math.abs(det)<1e-10)return -Infinity
  const y=p.y-a.y,z=p.z-a.z
  const s=(y*cz-z*cy)/det,t=(by*z-bz*y)/det
  if(s<0||t<0||s+t>1)return -Infinity
  return sign*(a.x-p.x+s*(b.x-a.x)+t*(c.x-a.x))
 }
 function crossing(a,b,d,e,sign){
  const y=b.y-a.y,z=b.z-a.z,u=e.y-d.y,v=e.z-d.z
  const det=y*v-z*u
  if(Math.abs(det)<1e-10)return -Infinity
  const dy=d.y-a.y,dz=d.z-a.z
  const s=(dy*v-dz*u)/det,t=(dy*z-dz*y)/det
  if(s<0||s>1||t<0||t>1)return -Infinity
  return sign*(d.x-a.x+t*(e.x-d.x)-s*(b.x-a.x))
 }
 function edge(a,b,sign){
  return Math.max(crossing(a,b,d,e,sign),crossing(a,b,e,f,sign),crossing(a,b,f,d,sign))
 }
 function read(p,k){p.x=P[k+X];p.y=P[k+U];p.z=P[k+2]}
 function overlap(a,b,c,sign,best){
  const lo=Math.min(a.y,b.y,c.y),hi=Math.max(a.y,b.y,c.y)
  const min=Math.min(a.z,b.z,c.z),max=Math.max(a.z,b.z,c.z)
  const near=Math.min(sign*a.x,sign*b.x,sign*c.x)
  const horizon=sign>0?front:back
  const u0=Math.max(0,24+Math.floor(lo)),u1=Math.min(47,24+Math.floor(hi))
  const v0=Math.max(0,4+Math.floor(min)),v1=Math.min(56,4+Math.floor(max))
  if(++stamp>0xffffffff){visited.fill(0);stamp=1}
  for(let v=v0;v<=v1;v++)for(let u=u0;u<=u1;u++){
   const cell=48*v+u
   if(horizon[cell]-near<=best)continue
   const bin=bins[cell]
   for(let h=0;h<bin.length;h++){
    const k=bin[h]
    if(visited[k]===stamp)continue
    visited[k]=stamp
    const i=3*I[k],j=3*I[k+1],l=3*I[k+2]
    if(Math.max(sign*P[i+X],sign*P[j+X],sign*P[l+X])-near<=best)continue
    read(d,i);read(e,j);read(f,l)
    if(Math.max(d.y,e.y,f.y)<lo||Math.min(d.y,e.y,f.y)>hi||
       Math.max(d.z,e.z,f.z)<min||Math.min(d.z,e.z,f.z)>max)continue
    best=Math.max(best,corner(a,d,e,f,sign),corner(b,d,e,f,sign),corner(c,d,e,f,sign),
     corner(d,a,b,c,-sign),corner(e,a,b,c,-sign),corner(f,a,b,c,-sign),
     edge(a,b,sign),edge(b,c,sign),edge(c,a,sign))
   }
  }
  return best
 }
 return result
}

// Guided silicone tool. Store controls in the workbench and retain
// physical anchors only for the current interaction.
const siliconeSites={vagina:'阴道',mouth:'口腔',hand2:'左手',hand1:'右手',foot6:'左足',foot5:'右足'}
// Two independent envelopes. Friction is measured at the live contact;
// a display update, a change of size or a blocked stroke supplies none.
function makeContactCycle(emit){
 const make=(beats,recovery)=>({beats,recovery,value:0,age:-1,next:0,wave:0,cool:false})
 const actor=make([0,508,1092,1760,2510],4540)
 const pump=make([0,305,682,1164,1750],3510)
 const channels=[actor,pump]
 let idle=0,last=null
 function allowed(c,channel){
  return !!c?.limit&&(channel===pump||!c.detached&&s.motion&&!isDown()&&!cut(0))
 }
 function reset(q){
  q.value=q.wave=q.next=0;q.age=-1;q.cool=false
 }
 function clear(){
  reset(actor);reset(pump);idle=0;last=null
 }
 function trigger(c,q){
  if(q.age>=0||!allowed(c,q))return false
  q.age=q.next=0;q.value=1;q.cool=false
  return true
 }
 function slide(c,d){
  if(!(d>0))return
  idle=0
  const progress=c.travel/(c.limit||1)
  for(const q of channels){
   if(q.age>=0||!allowed(c,q))continue
   const gain=q===pump?.71+.29*c.cfg.degree/100:
    (c.key==='vagina'?1:c.key==='mouth'?.84:c.id<3?.54:.4)*(.76+.38*progress)
   q.value=Math.min(1,q.value+gain*d/(q===actor?162:231))
   if(q.value===1)trigger(c,q)
  }
 }
 function step(t,c){
  const dt=last==null?0:clamp(t-last,0,150)
  last=t;idle+=dt
  for(const q of channels){
   if(!allowed(c,q)){reset(q);continue}
   if(q.age<0){
    if(idle>1650)q.value=Math.max(0,q.value-dt*(q===actor?.000068:.000047))
    continue
   }
   q.age+=dt
   if(q.age>=q.recovery){reset(q);continue}
   const duration=q===actor?455:254
   while(q.next<q.beats.length&&q.age>=q.beats[q.next]){
    const amplitude=1-.137*q.next++
    if(q===actor)contactResponse.peak(c,amplitude)
    else emit(c,amplitude)
   }
   const u=clamp((q.age-q.beats[q.next-1])/duration,0,1)
   q.wave=Math.sin(Math.PI*u)**2*(1-.137*(q.next-1))
   q.cool=q.age>=q.beats.at(-1)+duration
   q.value=1-q.age/q.recovery
  }
  return dt
 }
 return {actor,pump,channels,allowed,trigger,clear,slide,step,
  get active(){return actor.age>=0||pump.age>=0}}
}
function makeSilicone(T,model,patient,points,loose){
 const V=T.Vector3,axis=new V(),normal=new V(),cross=new V(),centre=new V()
 const up=new V(),along=new V(),target=new V(),basis=new T.Matrix4()
 const moulds=[],edgeDir=new V()
 let mould=null,contact=null,hand=null,error='',load=null
 const cycle=makeContactCycle(release)
 const source={pos:new V(),normal:new V()}
 const tint={color:'#fff2d5',opacity:94,mu:.82,jet:true}
 let runoff=null,reservoir=0,film=0,flowStep=0
 function spurt(amount){
  if(!runoff){
   // Keep this short-lived fluid separate from the solution tool,
   // its reservoirs, dyes, corrosives, undo history and save data.
   runoff=makeRunoff(T,patient,points,model,null,null,{capacity:25,life:.46})
  }
  for(let i=0;i<4;i++){
   const drop=runoff.emit(source,tint,amount*(.036-.006*i),null,true)
   if(!drop)continue
   drop.skip=0
   const speed=(1.12+amount*2.84)*(1-i*.135)
   drop.v.multiplyScalar(.124).addScaledVector(source.normal,speed)
   drop.pos.addScaledVector(source.normal,.184*(3-i))
  }
 }
 function release(c,amount){
  if(!mould?.mesh.visible)return
  if(!c.id){
   // An enclosed tip cannot spray into the room. The section owns
   // the intraluminal flow. Only excess at a rim can run outwards.
   reservoir=Math.min(1,reservoir+.31*amount)
   return
  }
  const m=mould.mesh,P=m.geometry.attributes.position
  source.pos.fromBufferAttribute(P,0).applyQuaternion(m.quaternion).add(m.position)
  // Follow the tangent of the bent tip, not the grip's axis.
  const r=Math.hypot(c.bx,c.by)||1,a=r*c.amount/c.length
  source.normal.set(c.bx*Math.sin(a)/r,c.by*Math.sin(a)/r,-Math.cos(a))
   .applyQuaternion(m.quaternion).normalize()
  spurt(amount)
 }
 function trigger(q){
  if(!cycle.trigger(contact,q))return false
  wake()
  return true
 }
 function pulse(t,inside=false){
  const c=contact
  if(!c&&!runoff?.active.length&&!runoff?.sheet.films)return
  const dt=cycle.step(t,c)
  if(c&&!c.id&&(reservoir||film)){
   const exposed=footSoft(c.radius*1.65,0,c.travel)
   if(exposed&&reservoir>.09&&!inside&&t>=flowStep){
    const dose=Math.min(reservoir,.18)*exposed
    if(dose>.018){
     source.normal.copy(axis).multiplyScalar(.38).addScaledVector(normal,-.72).normalize()
     source.pos.copy(centre).addScaledVector(source.normal,c.radius+.35)
     spurt(dose*1.15);reservoir-=dose;flowStep=t+195
    }
   }
   reservoir=Math.max(0,reservoir-dt*.000074)
   film=lerp(film,reservoir,1-Math.exp(-dt/123))
   if(film<.001&&!reservoir)film=0
   if(c.key==='vagina')load.fluid(film,cycle.pump.wave)
  }
  if(runoff&&!inside&&(runoff.active.length||runoff.sheet.films||runoff.drops.visible))
   runoff.update(dt,null)
 }
 const unavailable='此部位当前无法接触。'
 function wake(){
  // Re-pose the affected area once. A parked grip must still allow
  // normal sleep, especially on a phone.
  restIsland.quiet=restIsland.slow=0
  restIsland.asleep=restIsland.still=false
  restIsland.epoch++
 }
 function tissue(k,r=0,depth=0){
  bodyTissue.seatThighs=r?seatThighs:null
  if(bodyTissue.inlet===k&&bodyTissue.shaft===r&&bodyTissue.canalDepth===depth)return
  bodyTissue.setInlet(k,r,depth)
  restIsland.epoch++
 }
 function hold(edge,c){
  if(hand!==edge){
   if(hand)delete hand.toolGrip
   hand=edge
   if(edge)edge.toolGrip={curl:0,stop:fingerStop,pads:new Float32Array(5)}
   wake()
  }
  if(!edge)return
  const grip=edge.toolGrip
  // Cover the actual span of the five rays, not a single grip radius.
  // The tip can slide clear of the index while the other fingers hold.
  for(let i=0;i<5;i++){
   const root=c.id<3?c.roots?.[i]:edge.foot?.contacts[i][0]
   const h=c.amount+(root?target.subVectors(root,centre).dot(axis):0)
   const width=mould.profile(h,c.length,c.radius)
   const cover=footSoft(-2,2,h)*footSoft(c.length+2,c.length-2,h)
   grip.pads[i]=lerp(.28,clamp(1.21-.104*width,.56,1),cover)
  }
  grip.curl=clamp(1.14-c.radius*.118,.68,.94)
 }
 function fingerStop(X,Y,Z,seg,r,bend,curl,sample){
  if(!contact||bend<=-.1)return bend
  const {amount,length,radius}=contact
  function clearance(angle){
   sample(curl+angle)
   let nearest=Infinity
   // Test both the pad and its phalanx. An endpoint alone can pass
   // to the far side of the shaft while the bone crosses its centre.
   for(let f=.25;f<=1;f+=.25){
    const x=lerp(X,seg.x,f)-centre.x,y=lerp(Y,seg.y,f)-centre.y,z=lerp(Z,seg.z,f)-centre.z
    const d=clamp(x*axis.x+y*axis.y+z*axis.z,.42*radius-amount,length-amount-.4*radius)
    const w=mould.profile(d+amount,length,radius)
    const a=normal.x*x+normal.y*y+normal.z*z-contact.bx*.5*d*d/length
    const b=cross.x*x+cross.y*y+cross.z*z-contact.by*.5*d*d/length
    nearest=Math.min(nearest,Math.hypot(a/.94,b*.94,x*axis.x+y*axis.y+z*axis.z-d)-w-1.11*r)
   }
   return nearest
  }
  const gap=clearance(bend)
  if(gap>=0)return bend
  const open=Math.max(-.1,bend-.48)
  const free=clearance(open)
  if(free<=gap)return bend
  let lo=open,hi=bend
  if(free>0)for(let i=0;i<6;i++){
   const mid=.5*(lo+hi)
   if(clearance(mid)<0)hi=mid;else lo=mid
  }
  seg.v=Math.min(0,seg.v)
  return lo
 }
 function remove(reason=''){
  if(contact){
   if(contact.key==='vagina'){tissue(0);load?.drive(null)}
   if(contact.key==='mouth')wake()
   if(hand)hold(null)
   if(mould)mould.mesh.visible=false
  }
  stop()
  contact=null;error=reason
 }
 function stop(reset=false){
  cycle.clear();reservoir=film=flowStep=0
  load?.fluid(0,0)
  if(reset){runoff?.clear();contactResponse.reset()}
 }
 function locate(q){
  if(!q||q.item||q.cap)return ''
  if(q.loose)return q.loose.key==='uterus'?'vagina':''
  if(q.silicone)return contact?.key||''
  const {x,y,region:id}=q
  if((id===1||id===2)&&y>=joints[id][2]-1)return 'hand'+id
  if((id===5||id===6)&&y>=joints[id][2]-1)return 'foot'+id
  if([3,5,6].includes(id)&&Math.abs(x-314)<12&&y>=264&&y<295&&q.depthZ> -7)return 'vagina'
  if((id===0||q.p===0)&&points.passage(q)?.key==='mouth')return 'mouth'
  return ''
 }
 function blocked(key,id){
  if(key==='vagina'){
   if(outsideBody('uterus'))return s.loose?.uterus&&!s.loose.uterus.gone&&loose?.pieces.get('uterus')?'':unavailable
   if(dressFit(s.outfit).visibleBottom!=='none'||s.tights)return '请先在「服装」中脱下下装、内裤和连裤袜。'
   const d=bodyShift(278)
   if(!d||d.gone||bodyShift(252)!==d)return unavailable
  }else if(id){
   const c=rig[id]?.parts.at(-1)
   if(!c||c.gone||c.nodes.at(-1)?.by!==joints[id][3])return unavailable
   const piece=s.footwear?.[id-5]
   if(id>=5&&piece?.shoe&&piece.shoe!=='none')return '请先在「服装」中脱下这只脚的鞋。'
  }
  return ''
 }
 function padAnchor(id){
  // The distal chain changes owner at a cut, but this material
  // coordinate stays on the same palm, metatarsals or pelvic floor.
  if(!id)target.set(314,280,3.24)
  else{
   const by=joints[id][2],x=bindX(id,by)
   if(id<3)target.set(x+side(id),by+22,-5)
   else target.set(x,by+54,13)
  }
  const q=points.closest(target,9,region=>region===(id||3),true)
  return q&&points.contact(q)
 }
 function useMould(natural){
  const i=+!!natural
  if(mould&&mould===moulds[i])return
  if(mould){mould.mesh.visible=false;model.remove(mould.mesh)}
  mould=moulds[i]??=makeSiliconeMesh(T,!!i)
  const {mesh}=mould
  mesh.userData.silicone=true
  mesh.userData.pick=()=>({silicone:true})
  mesh.name='假阳具';mesh.visible=false
  model.add(mesh)
 }
 function attach(key,cfg){
  if(!Object.hasOwn(siliconeSites,key))return false
  const id=Number(key.slice(-1))||0,reason=blocked(key,id)
  if(reason){error=reason;return false}
  error=''
  if(contact?.key===key)return true
  let anchor
  const out=key==='vagina'&&outsideBody('uterus')
  if(key!=='mouth'&&!out){
   anchor=padAnchor(id)
   if(!anchor){error=unavailable;return false}
  }
  remove()
  if(key==='vagina'){
   const part=patient.organs.part('uterus')
   load=part.canal.load??=makeCanalLoad(part)
  }
  contact={key,id,anchor,cfg,amount:0,limit:0,travel:0,waiting:0,loose:out,bx:0,by:0}
  if(key==='mouth')wake()
  pose()
  if(contact&&contact.limit)contactResponse.excite(contact,1.1)
  return !!contact
 }
 function prepare(){
  if(contact?.key==='mouth'){
   // Use the same opening request as a seated probe. The live interior
   // supplies its frame, clearance and the first solid along this path.
   const c=contact,k=c.cfg.degree/100,r=2.13+.95*k
   const at=mould.profile(Math.min(c.length,c.travel+.36*r),c.length,r)
   const target=clamp(.51+.17*at+.038*footSoft(0,6,c.travel)+.027*cycle.actor.wave,.64,1)
   c.opening=lerp(c.opening??(.81+.14*k),target,.52)
   const size=c.opening
   patient.face.inlet=Math.max(patient.face.inlet||0,size)
  }
 }
 function oral(c,radius){
  const I=patient.interior,p=I?.find('mouth')
  c.detached=!!cut(0)
  if(!p){
   mould.mesh.visible=false
   c.travel=c.amount=c.limit=0
   return false
  }
  c.waiting=0
  centre.copy(p.o)
  const cap=I.guide(p,centre,radius,axis)
  normal.copy(p.y)
  // Allow a small radial compression. Never ignore the actual stop
  // when the opening narrows or the moving interior obstructs it.
  const peak=mould.natural?1.039:1.014
  c.radius=Math.max(radius*.84,Math.min(radius,(cap-.075)/peak))
  c.limit=Math.min(12,p.limit)
  c.travel=I.travel(p,centre,axis,c.radius*peak,c.limit*c.cfg.depth/100)
  c.amount=c.travel
  return true
 }
 function compression(){
  const [a,b]=bodyTissue.pelvic
  return Math.min(a.contactRange*(1-a.spread),b.contactRange*(1-b.spread))
 }
 function flexLimit(){
  const [a,b]=bodyTissue.pelvic
  return 1-.8*Math.max(a.adduct,b.adduct)
 }
 function ventralLift(){
  const [l,r]=bodyTissue.pelvic
  return 4.5*Math.max(l.ventral,r.ventral)
 }
 function pelvic(c,radius){
  const d=bodyShift(278),[left,right]=bodyTissue.pelvic
  c.detached=c.loose||d!==trunk.upper
  // The inner end follows the muscular canal in organ-model.js. Stop
  // short of the cervix. The external portion can bend at the rim.
  if(c.loose){
   const {mesh,part}=loose.pieces.get('uterus')
   const {center}=part
   centre.set(0,264.22,3.24).sub(center).applyMatrix4(mesh.matrix)
   target.set(0,255.5,.56).sub(center).applyMatrix4(mesh.matrix)
   normal.set(0,0,1).transformDirection(mesh.matrix)
  }else{
   centre.copy(c.anchor.pos)
   const shift=.16*(left.offset.x+right.offset.x)+.24*(left.pinch-right.pinch)
   bodyPoint(target,d,314+shift,255.5,.66+.2*(left.offset.z+right.offset.z))
   bodyVector(normal,d,0,0,1,false,278);centre.addScaledVector(normal,ventralLift())
  }
  axis.subVectors(centre,target)
  const span=Math.max(.01,axis.length())
  c.limit=clamp(span,0,Math.min(28,c.length-5.4*radius))
  axis.normalize()
  const pinch=c.loose?0:.5*(left.pinch+right.pinch)
  c.radius=Math.min(radius,2.88-.23*pinch)*(1-.039*cycle.actor.wave)
  c.travel=c.amount=c.limit*c.cfg.depth/100
  if(c.loose)tissue(0)
  else tissue(c.radius/3*footSoft(0,3.1,c.travel),c.radius/3,c.travel/span)
  load.drive(c,span,mould)
 }


 // The collision pass caches the finger roots in world space. A loose
 // hand can be moved by the last constraint, or dragged between physics
 // steps. Read the joint coordinates in the current wrist frame instead.
 function palmRoots(c,edge){
  if(!edge.contacts)return
  const {a,b,id}=edge
  const z=nodeHeight(id,a),dz=nodeHeight(id,b)-z
  const roll=(edge.roll??c.anchor.chain.roll??0)+(edge.mount||0)
  const cr=Math.cos(roll),sr=Math.sin(roll)
  edgeDir.set(along.y,-along.x,0)
  if(edgeDir.lengthSq()<1e-8)edgeDir.set(1,0,0)
  edgeDir.normalize()
  up.crossVectors(edgeDir,along)
  const roots=c.roots??=Array.from({length:5},()=>new V())
  for(let i=0;i<5;i++){
   const p=edge.contacts[i].root
   roots[i].set(lerp(a.x,b.x,p.k),lerp(a.y,b.y,p.k),z+dz*p.k)
    .addScaledVector(edgeDir,p.u*cr-p.v*sr).addScaledVector(up,p.u*sr+p.v*cr)
  }
  return roots
 }
 // The clothing solver has just welded both sides. Its coordinates
 // include the carrier offset, but not the final pelvic rotation.
 // Cache only faces belonging to this support. A cut, a change of
 // clothing or a new distal chain may replace the surface indices.
 const patches=[]
 function patch(id,strip,first,end){
  const surface=patient.surfaceIndex,key=strip?id+7:id
  let bank=patches[key]
  if(bank?.version===surface.version&&bank.strip===strip)return bank
  const vertices=[],faces=[],index=new Map(),indices=surface.triangles
  const allowed=strip?new Set():null
  if(strip)for(const row of strip)for(const i of row)allowed.add(i)
  // The toes and heel meet an older, coarser sole. Include the
  // connecting triangles on both sides of that row of vertices.
  const bind=patient.mesh.geometry.attributes.bindPoint
  const inside=i=>{
   if(allowed)return allowed.has(i)
   const h=bind.getY(i)
   return (id>=5||h<=295.8)&&(i>=first&&i<end||h>=joints[id][2]-2)
  }
  function point(i){
   let p=index.get(i)
   if(!p){
    p={k:3*i,x:0,y:0,z:0,mask:0}
    vertices.push(p);index.set(i,p)
   }
   return p
  }
  for(const bin of surface.bins())if(bin.id===id)for(const j of bin.list){
   const a=indices[j],b=indices[j+1],c=indices[j+2]
   if(inside(a)||inside(b)||inside(c))faces.push(point(a),point(b),point(c))
  }
  return patches[key]={version:surface.version,strip,vertices,faces}
 }
 function project(bank,P,p,x,y,z,from,to,width){
  const {vertices}=bank
  let changed=false
  for(let i=0;i<vertices.length;i++){
   const a=vertices[i],k=a.k,dx=P[k]-p.x,dy=P[k+1]-p.y,dz=P[k+2]-p.z
   const u=x.x*dx+x.y*dy+x.z*dz,v=y.x*dx+y.y*dy+y.z*dz,w=z.x*dx+z.y*dy+z.z*dz
   if(a.x!==u||a.y!==v||a.z!==w)changed=true
   a.x=u;a.y=v;a.z=w
   a.mask=(a.z<from?1:a.z>to?2:0)|(a.y< -width?4:a.y>width?8:0)
  }
  return changed
 }
 const guide={origin:new V(),u:new V(),v:new V(),w:new V(),gravity:new V(),samples:new Float64Array(4*52)}
 function seatThighs(P,bands){
  const c=contact
  if(!c||c.key!=='vagina'||c.loose||!c.anchor?.anchor||!mould)return
  const d=bodyShift(278),[l,r]=bodyTissue.pelvic
  if(!d||d.gone)return
  const {origin,u,v,w,gravity,samples}=guide
  points.place(c.anchor.anchor,P,origin);origin.z+=ventralLift()
  const shift=.16*(l.offset.x+r.offset.x)+.24*(l.pinch-r.pinch)
  w.set(314+shift+d.x,255.5+d.y,.66+.2*(l.offset.z+r.offset.z)+d.z)
  w.subVectors(origin,w)
  const k=c.cfg.degree/100,R=Math.min(2.13+.95*k,2.88-.115*(l.pinch+r.pinch))*(1-.039*cycle.actor.wave)
  const length=32+14*k,amount=Math.min(w.length(),28,length-5.4*(2.13+.95*k))*c.cfg.depth/100
  w.normalize()
  u.set(0,0,1).projectOnPlane(w).normalize()
  v.crossVectors(w,u)
  bodyVector(gravity,d,0,0,1,true,278)
  const flex=.1+.65*(1-k)**2,bx=Math.max(.11,.47-u.dot(gravity)*flex),by=-v.dot(gravity)*flex*flexLimit()
  const confined=compression()
  mould.shape(length,R,amount,bx,by,footSoft(0,3,amount)*.055,false,cycle.pump.wave,confined)
  envelope.fit(mould.mesh.geometry,true)
  for(const id of [5,6]){
   const strip=bands[id],sign=side(id)
   const fold=footSoft(.57,.94,bodyTissue.pelvic[id-5].flex)
   // Either thigh can rotate the shared inlet towards the opposite
   // side. Shorten both transitions, retaining an immobile first row.
   const size=lerp(1444,820,fold),fade=lerp(12,7,footSoft(.57,.94,Math.max(l.flex,r.flex)))
   // Keep the largest reaction at each axial station. A dense ring
   // of vertices must not exert a larger force than a sparse one.
   samples.fill(0)
   let start=52,end=0
   for(let h=1;h<strip.length;h++){
    const row=strip[h]
    for(let j=0;j<row.length;j++){
     const i=row[j]*3,dx=P[i]-origin.x,dy=P[i+1]-origin.y,dz=P[i+2]-origin.z
     const y=dx*v.x+dy*v.y+dz*v.z
     if(Math.abs(y)>18)continue
     const z=dx*w.x+dy*w.y+dz*w.z
     if(z<2.2||z>length-amount+2)continue
     const x=dx*u.x+dy*u.y+dz*u.z
     if(!envelope.interval(x,z+amount))continue
     if(sign*y>(sign>0?envelope.hi:-envelope.lo)+.1)continue
     const need=.248+sign*((sign>0?envelope.hi:envelope.lo)-y)
     const n=Math.floor(z),s=4*n
     if(need<=samples[s])continue
     samples[s]=Math.min(19,need);samples[s+1]=P[i];samples[s+2]=P[i+1];samples[s+3]=P[i+2]
     start=Math.min(start,n);end=Math.max(end,n)
    }
   }
   const bank=patch(id,strip),{faces}=bank
   const base=target.copy(origin).addScaledVector(w,-amount)
   project(bank,P,base,v,u,w,amount+2.2,length+2,2.5*R+length*Math.abs(bx)*.5)
   for(let j=0;j<faces.length;j+=3){
    const a=faces[j],b=faces[j+1],c=faces[j+2]
    if(a.mask&b.mask&c.mask||Math.min(sign*a.x,sign*b.x,sign*c.x)>18)continue
    const z=(a.z+b.z+c.z)/3-amount
    if(z<2.2||z>length-amount+2)continue
    const n=Math.floor(z),s=4*n
    const limit=Math.max(-.1,samples[s]-.18)
    const gap=envelope.overlap(a,b,c,sign,limit)
    if(gap<=limit)continue
    const need=gap+.18
    samples[s]=Math.min(19,need)
    for(let k=0;k<3;k++)samples[s+k+1]=(P[a.k+k]+P[b.k+k]+P[c.k+k])/3
    start=Math.min(start,n);end=Math.max(end,n)
   }
   if(start>end)continue
   // Spread the response over a smooth patch. Taper to zero at the
   // shared stitch so the two sides can never pull the seam apart.
   for(let h=1;h<strip.length;h++){
    const row=strip[h]
    for(let j=0;j<row.length;j++){
     const i=3*row[j],x=P[i],y=P[i+1],z=P[i+2]
     if(Math.abs((x-origin.x)*v.x+(y-origin.y)*v.y+(z-origin.z)*v.z)>41)continue
     let load=0
     for(let n=start*4;n<=end*4;n+=4){
      if(samples[n]<=load)continue
      const dx=x-samples[n+1],dy=y-samples[n+2],dz=z-samples[n+3]
      const a=Math.max(0,1-(dx*dx+dy*dy+dz*dz)/size)
      load=Math.max(load,samples[n]*a*a*a)
     }
     if(!load)continue
     const f=sign*load*footSoft(0,fade,h)
     P[i]+=v.x*f;P[i+1]+=v.y*f;P[i+2]+=v.z*f
    }
   }
  }
 }


 function pad(c,length,radius){
  const id=c.id,isHand=id<3,chain=c.anchor.chain,edge=chain.edges.at(-1)
  c.detached=isolatedSite(id,edge.b.by,chain)
  const {a,b}=edge
  normal.copy(c.anchor.normal)
  along.set(b.x-a.x,b.y-a.y,nodeHeight(id,b)-nodeHeight(id,a)).normalize()
  // Derive the transverse axis from the first and last digit roots.
  // A single triangle can point down the wrist after a large roll.
  const roots=isHand?palmRoots(c,edge):edge.foot?.contacts
  if(roots?.length){
   const index=isHand?roots[0]:roots[0][0]
   const outer=isHand?roots[3]:roots[4][0]
   edgeDir.subVectors(index,outer).normalize()
   if(isHand){
    const palm=up.crossVectors(along,edgeDir).normalize()
    if(palm.dot(normal)<0)palm.negate()
    if(palm.lengthSq()>.9)normal.copy(palm)
    along.projectOnPlane(edgeDir).normalize()
   }else{
    along.crossVectors(edgeDir,normal).normalize()
    if(along.dot(up.subVectors(roots[2][1],roots[2][0]))<0)along.negate()
   }
  }
  const pos=c.anchor.pos
  const floor=belowBed(pos.x,pos.y,pos.z)?wardFloorZ:Math.max(mattressZ,footBed(pos.x,pos.y))
  // A palm or sole pressed flat leaves no space underneath. Roll the
  // support to the free side before the surface touches the mattress.
  const sole=!isHand&&normal.z<-.45
  const flat=footSoft((sole?4.48:2.31)*radius,(sole?3.43:.77)*radius,pos.z-floor+.9*radius*normal.z)
  if(flat){
   edgeDir.set(along.y,-along.x,0).normalize().multiplyScalar(side(id))
   if(edgeDir.lengthSq()<.9)edgeDir.set(side(id),0,0)
   if(edgeDir.dot(normal)<-.1)edgeDir.negate()
   normal.lerp(edgeDir,flat).normalize()
  }
  axis.crossVectors(along,normal).normalize()
  if(axis.lengthSq()<.9)axis.set(1,0,0).projectOnPlane(normal).normalize()
  // Pick the end once. Reversing it at every zero crossing of the
  // vertical component would flip the grip when the wrist turns.
  c.sign??=axis.z<0?-1:1
  axis.multiplyScalar(c.sign)
  c.radius=radius
  // The thumb web and finger pads have a shorter useful stroke than
  // the ball of the foot. Keep the flare clear of the wrist.
  const start=(isHand?1.6:2.6)*radius
  c.limit=isHand?Math.min(16-start,length-10*radius):length-5.6*radius
  c.travel=c.limit*c.cfg.stroke/100
  c.amount=start+c.travel
  const sock=s.footwear?.[id-5]?.sock
  const cloth=c.layer=isHand?0:sock&&sock!=='none'?.54:s.tights?.21:0
  centre.copy(c.anchor.pos).addScaledVector(normal,.9*radius+cloth)
  if(!isHand&&roots?.length)centre.addScaledVector(along,2.83)
  // Roll the tangent away from the mattress before the tip can slip
  // below it. The contact remains on the original material point.
  if(isHand&&roots?.length&&!flat){
   centre.copy(roots[1]).lerp(roots[2],.5).addScaledVector(along,4.6)
   centre.addScaledVector(normal,3.05+.94*radius)
  }
  const level=belowBed(centre.x,centre.y,centre.z)?wardFloorZ:Math.max(mattressZ,footBed(centre.x,centre.y))
  const gap=c.gap=centre.z-level
  // Keep the same tangent through the whole stroke. Reserve space
  // for the rounded flared base when it is the lower end.
  const room=Math.max(0,gap-(axis.z<0?1.86:.48)*radius)
  if(isHand&&axis.z>.12){
   // Limit the stroke before rotating a shaft across the knuckles.
   c.limit=Math.min(c.limit,Math.max(5.7,room/axis.z-start))
   c.travel=c.limit*c.cfg.stroke/100;c.amount=start+c.travel
  }
  const reach=axis.z>0?start+c.limit:length-start
  if(Math.abs(axis.z)*reach>room){
   up.set(0,0,1).projectOnPlane(normal).normalize()
   along.crossVectors(normal,up).normalize()
   if(along.lengthSq()<.9)along.copy(axis)
   if(along.dot(axis)<0)along.negate()
   const k=Math.sign(axis.z)*clamp(room/Math.max(.001,reach*up.z),0,1)
   axis.copy(up).multiplyScalar(k).addScaledVector(along,Math.sqrt(1-k*k)).normalize()
  }
  c.edge=edge
 }
 // A tangent through the middle of a cupped palm can pass through a
 // knuckle or the heel of the hand. Find the outer support of the
 // posed pad along the contact normal, including the flared stop.
 function padSupport(c,bx,by){
  const {handStart,handCount,footStart,footCount}=scanRefinement
  const palm=c.id<3,count=palm?handCount:footCount
  const start=palm?handStart+(c.id-1)*count/2:footStart+(c.id-5)*count/2
  const P=patient.mesh.geometry.attributes.position.array
  const B=patient.mesh.geometry.attributes.bindPoint.array
  const length=c.length,r=c.radius
  let support=0
  for(let j=3*start,end=j+1.5*count;j<end;j+=3){
   if(palm&&B[j+1]>294||B[j+1]<c.anchor.chain.start)continue
   const dx=P[j]-centre.x,dy=P[j+1]-centre.y,dz=P[j+2]-centre.z
   const t=axis.x*dx+axis.y*dy+axis.z*dz,h=c.amount+t
   if(h<0||h>length)continue
   const bend=.5*t*t/length
   const y=cross.x*dx+cross.y*dy+cross.z*dz-by*bend
   if(Math.abs(y)>2.12*r)continue
   const width=mould.profile(h,length,r)*(1+.088*Math.exp(-((t/(r*1.64))**2)))
   if(Math.abs(y)>=width)continue
   const x=normal.x*dx+normal.y*dy+normal.z*dz-bx*bend
   if(palm&&x>1.4)continue
   const depth=x+Math.sqrt(width*width-y*y)*(1-.16*Math.exp(-((t/(r*1.64))**2)))
   if(depth>support)support=depth
  }
  centre.addScaledVector(normal,clamp(support-.022,0,5*r))
 }
 const envelope=makeMouldEnvelope()
 // Refine the rounded support against the actual triangles, including
 // the tip, the asymmetric base and the layer between tool and foot.
 function seatPad(mesh,c){
  const palm=c.id<3,{handStart,handCount,footStart,footCount}=scanRefinement
  const count=(palm?handCount:footCount)/2
  const first=palm?handStart+(c.id-1)*count:footStart+(c.id-5)*count
  const attrs=patient.mesh.geometry.attributes,P=attrs.position.array,B=attrs.bindPoint.array
  const p=mesh.position,shape=mesh.geometry.attributes.position,start=c.anchor.chain.start
  const bank=patch(c.id,null,first,first+count),{faces}=bank
  const moved=project(bank,P,p,normal,cross,axis,-2,c.length+2,2.5*c.radius+c.length*Math.abs(c.by)*.5)
  // Reuse a stationary support only while every projected corner,
  // the contact chain and the deformed tool are identical.
  if(moved||bank.shape!==shape||bank.revision!==shape.version||bank.start!==start){
   envelope.fit(mesh.geometry)
   // The hand can open out, but a clear finger on the far side
   // must never pull the tool backwards through the palm.
   let shift=palm?-.037:-Infinity
   for(let j=0;j<faces.length;j+=3){
    const a=faces[j],b=faces[j+1],d=faces[j+2]
    if(a.mask&b.mask&d.mask||Math.max(a.x,b.x,d.x)< -2.4*c.radius)continue
    if(Math.max(B[a.k+1],B[b.k+1],B[d.k+1])<start)continue
    if(palm&&Math.min(a.x,b.x,d.x)>1.4)continue
    shift=envelope.overlap(a,b,d,-1,shift)
   }
   bank.shape=shape;bank.revision=shape.version;bank.start=start;bank.clearance=shift
  }
  if(bank.clearance===-Infinity)return 0
  const shift=bank.clearance+.037+c.layer
  // When the foot lies flat the flare must roll to its free edge.
  // The required clearance can exceed the radius of the flare itself.
  const advance=clamp(shift,palm?0:-1.14*c.radius,palm?.87:4*c.radius)
  centre.addScaledVector(normal,advance)
  p.addScaledVector(normal,advance)
  return advance
 }

 function onSupport(mesh,c){
  // Check the actual bent surface, including the wider base. A small
  // clearance error is taken up by the pad, never by moving the limb.
  const p=mesh.position,vertices=mesh.geometry.attributes.position.array
  if(c.gap>c.length+3*c.radius)return false
  let lift=0
  for(let i=0;i<vertices.length;i+=3){
   const a=vertices[i],b=vertices[i+1],d=vertices[i+2]
   const z=p.z+normal.z*a+cross.z*b+axis.z*d
   if(z>=mattressZ)continue
   const x=p.x+normal.x*a+cross.x*b+axis.x*d
   const y=p.y+normal.y*a+cross.y*b+axis.y*d
   const need=(belowBed(x,y,z)?wardFloorZ:mattressZ)-z
   lift=Math.max(lift,need)
  }
  p.z+=lift;centre.z+=lift
  return lift>0
 }
 function pose(){
  const c=contact
  if(!c)return
  const {key,id,cfg}=c,why=blocked(key,id)
  if(why){remove(why);return}
  if(key==='vagina'){
   c.loose=outsideBody('uterus')
   if(c.loose)c.anchor=null
  }
  if(id||key==='vagina'&&!c.loose){
   if(!c.anchor||!points.read(c.anchor)||id&&c.anchor.chain!==rig[id].parts.at(-1))c.anchor=padAnchor(id)
   if(!c.anchor||id&&!c.anchor.chain){remove(unavailable);return}
  }
  useMould(cfg.natural)
  const k=cfg.degree/100,length=c.length=32+14*k,radius=2.13+.95*k
  if(id)pad(c,length,radius)
  else if(key==='vagina')pelvic(c,radius)
  else if(!oral(c,radius))return
  normal.projectOnPlane(axis).normalize()
  cross.crossVectors(axis,normal).normalize()
  if(!Number.isFinite(centre.lengthSq()+c.amount+axis.lengthSq())||cross.lengthSq()<.9){remove(unavailable);return}
  const {mesh}=mould
  mesh.quaternion.setFromRotationMatrix(basis.makeBasis(normal,cross,axis))
  // Gravity acts only on the unsupported span. The pad acts as a
  // transverse support, while an interior guide keeps the tip coaxial.
  const palm=id===1||id===2
  const flex=palm?.13+.34*(1-k)**2:.1+.65*(1-k)**2
  let x=-normal.z*flex,y=-cross.z*flex
  if(id){
   x=Math.max(.09,x+(palm?.28:.16))
   // Circular deflection is bounded by curvature * arcLength² / 2.
   // Cancel only the downward component if it exceeds the support.
   const drop=-x*normal.z-y*cross.z
   const free=Math.max(0,Math.min(c.gap-c.amount*axis.z-1.11*radius,
    c.gap+(length-c.amount)*axis.z-1.93*radius))
   const limit=2*length*free/Math.max(c.amount,length-c.amount)**2
   if(drop>limit){
    const d=(drop-limit)/Math.max(.001,1-axis.z*axis.z)
    x+=d*normal.z;y+=d*cross.z
   }
  }
  if(key==='vagina'){x=Math.max(.11,x+.47);if(!c.loose)y*=flexLimit()}
  c.bx=x;c.by=y
  if(id)padSupport(c,x,y)
  mesh.position.copy(centre).addScaledVector(axis,-c.amount)
  const press=id?.085:footSoft(0,3,c.amount)*.055
  const confined=key==='vagina'&&!c.loose?compression():0
  mould.shape(length,c.radius,c.amount,x,y,press,!!id,cycle.pump.wave,confined)
  if(id){
   onSupport(mesh,c)
   // Seating on the pad can lower the opposite end into the bed.
   // Project the two constraints once more if that end moved down.
   if(seatPad(mesh,c)*normal.z<0&&onSupport(mesh,c)){
    seatPad(mesh,c);onSupport(mesh,c)
   }
   hold(c.edge,c)
  }
  mesh.visible=true
  mesh.updateWorldMatrix(true,false)
 }
 function resize(){
  if(!contact)return
  const before=contact.radius
  pose();wake()
  if(contact)contactResponse.excite(contact,Math.abs(before-contact.radius)*2.3)
 }
 function stroke(value){
  const c=contact
  if(!c?.limit||!Number.isFinite(value))return
  const cfg=c.cfg,name=c.id?'stroke':'depth',prev=c.travel
  const v=clamp(value)
  if(cfg[name]===v)return
  cfg[name]=v
  pose()
  // Integrate only the achieved relative travel in this input step.
  // Reposing, attachment, changes of size and stationary pressure do
  // not contribute. Keeping the unrounded value preserves fine input.
  if(!contact||!mould.mesh.visible)return
  const distance=Math.abs(c.travel-prev)
  if(distance>0){
   wake()
   contactResponse.excite(c,distance)
   cycle.slide(c,distance)
  }
  if(!cfg.auto)return
  if(distance>0&&cfg.degree<100){
   cfg.degree=clamp(cfg.degree+distance*(!c.id?.47:c.id<3?.61:.38))
   pose()
  }
 }
 function advanceWall(t,inside=false){
  load?.step(t)
  pulse(t,inside)
  if(inside&&contact?.key==='vagina'&&cycle.active)pose()
 }
 function follow(t){
  if(Number.isFinite(t))advanceWall(t)
  if(!contact)return
  pose()
  if(contact&&!mould.mesh.visible&&++contact.waiting>12)remove(unavailable)
 }
 return {attach,remove,locate,prepare,pose,stroke,follow,advanceWall,resize,cycle,trigger,stop,
  get section(){return contact?.key==='vagina'?load:null},
  get moving(){return !!(load?.moving||cycle.active||film||reservoir||runoff?.active.length||runoff?.sheet.films)},
  get fluid(){return runoff},
  get mesh(){return mould?.mesh},get current(){return contact},get error(){return error}}
}

// The monitor has a private scene with just two meshes. It shares the
// ward's WebGL context and the chart buffers. No copy of the patient,
// extra camera on the ward or per-frame renderer is needed.
function makeCanalMonitor(T,renderer,patient,tool,adjust){
 const panel=el('canalMonitor'),fold=el('canalFold'),open=el('canalOpen')
 const view=el('canalMini'),value=el('canalReach')
 const home=panel.parentElement,next=panel.nextSibling
 const compact=window.matchMedia('(max-height:799px) and (max-width:960px), (max-height:530px)')
 let folded=false,drag=null,draw=null,last=-1
 // Move the same canvas into the controls on short screens. Never
 // leave it in a workbench that is about to replace its contents.
 function dock(enabled=true){
  const options=el('workOptions')
  if(enabled&&tool.section&&compact.matches&&options&&!options.hidden){
   if(panel.parentElement!==options)options.append(panel)
  }else if(panel.parentElement!==home)home.insertBefore(panel,next)
 }
 compact.addEventListener?.('change',()=>dock(!panel.hidden))
 function build(){
  const part=patient.organs.part('uterus')
  const section=part.section??=makeCanalSection(T,part)
  const scene=new T.Scene(),span=18.35,half=span*view.width/view.height/2
  scene.name='CanalMonitor'
  const camera=new T.OrthographicCamera(-half,half,.5*span,-.5*span,1,135)
  camera.position.set(0,-258.54,60)
  const light=new T.DirectionalLight(0xffe9df,2.4)
  light.position.set(-.64,.52,1)
  const edge=new T.DirectionalLight(0xffbcac,.64)
  edge.position.set(.76,-.4,.15)
  const root=new T.Group()
  root.scale.y=-1
  scene.add(light,edge,new T.HemisphereLight(0xfff4eb,0xc8cbe9,1.52),root)
  const mat=part.mesh.material.clone()
  mat.onBeforeCompile=part.mesh.material.onBeforeCompile
  mat.stencilWrite=false;mat.transparent=false;mat.opacity=1;mat.depthWrite=true
  const viewport=new T.Vector4(),scissor=new T.Vector4()
  const ctx=view.getContext('2d')
  let skin,flow
  return live=>{
   const geometry=section({live})
   if(!skin){
    skin=new T.Mesh(geometry,mat)
    skin.position.copy(part.center)
    const gauge=section.tool.mesh
    const shaft=new T.Mesh(gauge.geometry,gauge.material)
    flow=section.tool.fluid.clone()
    shaft.add(flow);skin.add(shaft)
    root.add(skin)
   }
   flow.visible=section.tool.fluid.visible
   const r=renderer,buffer=r.domElement
   const w=Math.min(buffer.width,view.width,Math.floor(buffer.height*view.width/view.height))
   const h=Math.round(w*view.height/view.width)
   if(!w||!h)return
   const clip=r.getScissorTest(),refresh=r.shadowMap.needsUpdate
   r.getViewport(viewport);r.getScissor(scissor)
   try{
    r.setViewport(0,0,w,h);r.setScissor(0,0,w+2,h+2);r.setScissorTest(true)
    r.shadowMap.needsUpdate=false
    r.render(scene,camera)
    ctx.clearRect(0,0,view.width,view.height)
    ctx.drawImage(buffer,0,buffer.height-h,w,h,0,0,view.width,view.height)
   }finally{
    r.setViewport(viewport);r.setScissor(scissor);r.setScissorTest(clip)
    r.shadowMap.needsUpdate=refresh
   }
  }
 }
 fold.onclick=()=>{
  folded=!folded
  fold.setAttribute('aria-expanded',!folded)
  view.hidden=open.hidden=folded
  last=-1
 }
 open.onclick=()=>{if(tool.section)openOrgans(null,'canal')}
 view.onpointerdown=e=>{
  if(!tool.section||drag||e.button!==0)return
  drag={id:e.pointerId,y:e.clientY,c:tool.current,depth:tool.current.cfg.depth,height:view.clientHeight}
  view.setPointerCapture(e.pointerId)
  e.preventDefault()
 }
 view.onpointermove=e=>{
  if(drag?.id===e.pointerId&&drag.c===tool.current)
   adjust(drag.depth+(drag.y-e.clientY)*115/Math.max(74,drag.height))
 }
 view.onlostpointercapture=()=>{
  if(drag&&drag.c===tool.current)save()
  drag=null
 }
 view.onkeydown=e=>{
  if(!tool.section)return
  const d=tool.current.cfg.depth
  const n={ArrowUp:d+2,ArrowDown:d-2,ArrowLeft:d-2,ArrowRight:d+2,Home:0,End:100}[e.key]
  if(n==null)return
  e.preventDefault();e.stopPropagation()
  adjust(n);save()
 }
 function update(enabled){
  const live=tool.section
  const hide=!enabled||!live
  if(panel.hidden!==hide)panel.hidden=hide
  if(hide){dock(false);last=-1;drag=null;return}
  dock()
  if(last===live.version)return
  const reach=Math.round(100*live.depth)+'%'
  value.value=reach
  view.setAttribute('aria-valuenow',Math.round(tool.current.cfg.depth))
  view.setAttribute('aria-valuetext','已达通道 '+reach)
  if(!folded){
   draw??=build()
   draw(live)
  }
  last=live.version
 }
 update.dock=dock
 return update
}
