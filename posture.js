// Goal-directed pose assistance. All distances use the live chain lengths.
// A clearance path is used for changing pose only. After the transfer,
// joint torques act once per step, before length and contact constraints.
function createPostures(T,state,place,camera){
 const V=T.Vector3,Q=T.Quaternion,pi=Math.PI,up=new V(0,0,1)
 const hip=new V(),offset=new V(),axis=new V(),target=new V(),basis=new V(),anterior=new V(),rotate=new Q()
 let task=null,watch=null
 const seatOut=.043,shinOut=.025,duckOut=.047,duckShin=.353
 const names={stand:'站立',kneel:'高跪',seiza:'跪坐',duck:'鸭子坐',cross:'跷二郎腿'}
 function announce(){
  if(watch)watch(task?.kind||'',task?.mirror||false)
 }
 function release(){
  if(!task)return
  for(const link of task.links){
   const c=link.c
   c.guide=null;if(!link.free)c.resting=null
  }
  task=null
  restIsland.slow=restIsland.age=restIsland.quiet=0;restIsland.asleep=false
  announce()
 }
 function available(){
  if(simulation.machine?.loaded)return false
  if(neckJoint.mark||trunk.cuts.length||trunk.upper.gone||waking.active)return false
  for(const id of ids){
   const c=rig[id]?.main
   if(!c||c.gone||c.free||c.nodes.length!==4||c.end<joints[id][3]||growing[id])return false
  }
  return true
 }
 // Walk down broad faces only. A handrail, lamp, or bottle cannot
 // support a sitting posture. A step down is optional on an open floor.
 function deck(x,y,z){
  const f=simulation.fixtures,base=belowBed(x,y,z)?wardFloorZ:footBed(x,y)
  return f?.deckHeight(x,y,z+3,base)??base
 }
 function clearance(x,y,level,margin){
  const f=simulation.fixtures
  if(!f)return true
  if(f.railHeight(x,y,margin)>level+3)return false
  // A raised pillow or headboard is a separate rounded support.
  // Check real fixture bounds along the entire footprint first.
  for(const p of f.parts)if(p.tag==='frame'&&p.z1>level+4){
   for(const v of p.volumes)if(v.z1>level+4&&v.z0<level+106&&
    x>=v.x0-margin&&x<=v.x1+margin&&y>=v.y0-margin&&y<=v.y1+margin)return false
  }
  for(const p of f.items.concat([...f.furniture])){
   if(p.group?.visible===false||p.z1<level+4||p.z0>level+430)continue
   if(p.x0-margin<x&&p.x1+margin>x&&p.y0-margin<y&&p.y1+margin>y)return false
  }
  return true
 }
 function platform(kind,here,length){
  const z=here.z,level=deck(here.x,here.y,z)
  const ring=kind==='duck'?86:kind==='kneel'||kind==='seiza'?53:44
  const result={x:here.x,y:here.y,z:level,turn:0,ledge:false}
  let min=Infinity
  // Locate a clear sitting edge with room for both shins. Prefer the
  // closest accessible site on the current supporting surface.
  if(kind==='cross'&&level>wardFloorZ+55){
   for(let k=0;k<8;k++){
    const heading=k*pi/4,nx=-Math.sin(heading),ny=Math.cos(heading)
    for(let j=0;j<=10;j++){
     const s=(j%2?1:-1)*Math.ceil(j/2)*18
     const x=here.x+s*ny,y=here.y-s*nx
     if(Math.abs(deck(x,y,z)-level)>10)continue
     let h=0
     while(h<350&&deck(x+nx*h,y+ny*h,z)>level-20)h+=5
     if(h<15||h>=350)continue
     const cx=x+nx*(h-.5*length),cy=y+ny*(h-.5*length)
     let ok=true
     for(const w of [-47,0,47]){
      const a=cx+ny*w,b=cy-nx*w
      if(Math.abs(deck(a,b,z)-level)>10||!clearance(a,b,level,25)||
       !clearance(a+length*.5*nx,b+length*.5*ny,level,12)||
       !clearance(a+length*nx,b+length*ny,level-126,19))ok=false
     }
     const score=Math.hypot(cx-here.x,cy-here.y)+.16*Math.abs(s)
     if(ok&&score<min){
      min=score
      Object.assign(result,{x:cx,y:cy,z:deck(cx,cy,z),turn:heading,ledge:true})
     }
    }
   }
   if(result.ledge)return result
  }
  // On level ground choose the nearest footprint with space for knees,
  // lower legs and the torso. Avoid hanging a supporting knee off a lip.
  const ahead=kind==='stand'?0:kind==='cross'?2.55*length:length
  const back=kind==='kneel'?1.65*length:kind==='stand'?5:kind==='seiza'?.86*length:.63*length
  for(let step=0;step<=10;step++)for(let j=0;j<(step?12:1);j++){
   const x=here.x+step*18*Math.cos(j*pi/6),y=here.y+step*18*Math.sin(j*pi/6)
   if(x-ring<wardWalk.x0||x+ring>wardWalk.x1||y+ahead>wardWalk.y1||y-back<wardWalk.y0)continue
   const height=deck(x,y,z)
   if(Math.abs(height-level)>28)continue
   let ok=true
   for(const sign of [-1,1])for(const run of [-back,0,ahead]){
    const w=sign*(kind==='duck'&&run>0?51:ring)
    if(Math.abs(deck(x+w,y+run,z)-height)>14||!clearance(x+w,y+run,height,14))ok=false
   }
   if(ok)return {x,y,z:height,turn:0,ledge:false}
  }
  return null
 }
 function direction(c,e){
  return new V(e.b.x-e.a.x,e.b.y-e.a.y,nodeHeight(c.id,e.b)-nodeHeight(c.id,e.a)).normalize()
 }
 // The heel cup and metatarsal pads have different local offsets.
 // Find the resting foot pitch from their two support lines.
 function sole(id){
  const shape=footShapes[id],row=shape[1]
  const depth=(p,t)=>Math.max(p[1]*Math.cos(t)-p[2]*Math.sin(t),p[4]*Math.cos(t)-p[5]*Math.sin(t))+p[6]
  let lo=.32,hi=1.18
  for(let i=0;i<12;i++){
   const t=(lo+hi)*.5
   if(Math.max(...shape.slice(4).map(v=>depth(v,t)))>depth(row,t))lo=t
   else hi=t
  }
  const bare=depth(row,hi),item=simulation.skin?.shoeOn?.(id)
  if(!item||item.step)return {angle:hi,height:bare,extra:0}
  if(!item.plant){
   // Shoe space follows the oblique ankle ray. Partition along the
   // last so a raised heel post stays on the heel side of the arch.
   let a=.18,b=1.02,h
   for(let i=0;i<13;i++){
    const t=(a+b)*.5,c=Math.cos(t),s=Math.sin(t)
    let heel=-Infinity,ball=-Infinity
    for(const pad of item.hull){
     const y=pad[1]+34,z=pad[2],drop=y*c-z*s
     if(y*soleC+z*soleD<24)heel=Math.max(heel,drop)
     else ball=Math.max(ball,drop)
    }
    h=Math.max(heel,ball)
    if(ball>heel)a=t
    else b=t
   }
   item.plant={angle:(a+b)*.5,height:h,extra:clamp(h-bare,0,5)}
  }
  return item.plant
 }
 // Dorsum-down support uses a different tangent from standing. The
 // guide bone lies *behind* the metatarsals in this scan. Derive the
 // ankle and tip from the fitted instep, not the direction of that bone.
 function instep(id){
  const chain=rig[id].main,shin=chain.edges[1]
  const [,y,z,,end,h,r]=footShapes[id][2]
  const shoe=s.footwear?.[id-5]?.shoe
  const extra=shoe&&shoe!=='none'?(shoe==='sandals'?1.3:shoe==='boots'?4.5:3.2):0
  const give=clamp((s.softness??100)*.01,.45,1.55)
  const sink=(.64+.62*give)*r/9
  const angle=Math.atan2(h-z,end-y)-Math.atan2(sink,end)
  const ankle=z*Math.cos(angle)-y*Math.sin(angle)+r+extra-sink
  // The tibial tuberosity and upper calf roll forward as the knee
  // folds. Transfer the load to the broadest supporting section,
  // accounting for its distance from the joint and the ankle.
  const width=profile(id,429)[1],k=(429-392)/shin.len
  const arc={}
  kneeCurve(arc,chain.arcs[1].span,pi*.5)
  const level=width+arc.advance*(1-k*k)+(shoe==='boots'?extra:0)
  return {angle,ankle,knee:(level-k*ankle)/(1-k)}
 }
 // As the hip rises the tibia untwists. The contact moves from its
 // side to the front edge. Use the corresponding support heights.
 function wideSupport(id){
  const t=footSoft(maxKneeFlex(1),2.33,maxKneeFlex()),seat=instep(id)
  return {angle:seat.angle,knee:lerp(profile(id,392)[1]-.72,seat.knee,t),
          ankle:lerp(10.9,seat.ankle+.5*profile(id,518)[1],t)}
 }
 // Solve the elbow from the live shoulder and thigh dimensions. The
 // wrist aims at the proximal thigh, with the fingers following the
 // slope toward the knee. A crossed lap leaves the other hand free.
 function onLap(kind,id,mirror){
  return kind==='seiza'||kind==='duck'||kind==='cross'&&side(id)===(mirror?1:-1)
 }
 function restingArm(kind,c,site,mirror,height,goal){
  const id=c.id,d=side(id),a=c.edges[0].len,b=c.edges[1].len
  const root=c.nodes[0],leg=rig[id+4].main
  const knee=jointsFor(kind,id+4,site,mirror,height)[0]
  const shoulder=new V(root.bx-314,root.by-278,bindHeight(id,root)+3)
   .applyQuaternion(goal).applyAxisAngle(up,-site.turn)
  const k=kind==='cross'?.38:kind==='seiza'?.426:.41
  const along=leg.edges[0].len*k
  // Project the pad perpendicular to the supporting slope. The wrist
  // clears both the skin and the metacarpal arch on a steep incline.
  const thickness=(profile(leg.id,278+along)[1]+6.6)/Math.max(.68,Math.hypot(knee.x,knee.y))
  const wrist=new V(leg.nodes[0].bx-314+d*(kind==='cross'?8:5),0,thickness)
   .addScaledVector(knee,along).sub(shoulder)
  const reach=clamp(wrist.length(),Math.abs(a-b)+1,a+b-.75)
  const dist=(a*a-b*b+reach*reach)/(2*reach)
  const axis=wrist.normalize()
  const pole=new V(d*.9,-.72,0)
  pole.addScaledVector(axis,-axis.dot(pole)).normalize()
  const elbow=pole.multiplyScalar(Math.sqrt(Math.max(0,a*a-dist*dist))).addScaledVector(axis,dist)
  const fore=axis.multiplyScalar(reach).sub(elbow).normalize()
  const alongLap=knee.clone()
  alongLap.x-=d*.09
  alongLap.z+=kind==='cross'?-.095:kind==='seiza'?.038:.026
  return [elbow.normalize(),fore,alongLap.normalize()]
 }
 function jointsFor(kind,id,site,mirror,height,goal){
  const c=rig[id].main,[a,b]=c.edges.map(e=>e.len),d=side(id)
  const v=(x,y,z)=>new V(x,y,z).normalize()
  if(id<3){
   if(onLap(kind,id,mirror))return restingArm(kind,c,site,mirror,height,goal)
   if(kind==='cross')return [v(d*.28,-.22,-1),v(.14*d,-.14,-1),v(.15*d,.51,-1)]
   if(kind==='kneel')return [v(d*.28,-.134,-1),v(.035*d,.186,-1),v(-.12*d,.035,-1)]
   return [v(.244*d,-.11,-1),v(.048*d,.194,-1),v(-.108*d,.088,-1)]
  }
  const sock=sole(id),span=Math.abs(c.nodes[0].bx-314)
  const x0=d*span,sideways=mirror?1:-1
  if(kind==='stand'){
   // Two-link IK with a forward knee pole. Keep a small amount of
   // compliance near full extension so the ankle can bear the load.
   const ankle=new V(.067*d*a,-.042*a,sock.height-height)
   const dist=clamp(ankle.length(),Math.abs(a-b)+.1,a+b-.045)
   const t=(a*a-b*b+dist*dist)/(2*dist)
   const line=ankle.normalize(),pole=new V(0,1,0).addScaledVector(line,-line.y).normalize()
   const knee=pole.multiplyScalar(Math.sqrt(Math.max(0,a*a-t*t))).addScaledVector(line,t)
   return [knee.clone().normalize(),line.multiplyScalar(dist).sub(knee).normalize(),v(.062*d,Math.sin(sock.angle),-Math.cos(sock.angle))]
  }
  if(kind==='kneel'||kind==='seiza'){
   const seat=instep(id)
   if(kind==='seiza')seat.angle+=.028*footSoft(maxKneeFlex(1),2.22,maxKneeFlex())
   const spread=(kind==='kneel'?.039:seatOut)*a
   const delta=seat.knee-height
   const forward=Math.sqrt(Math.max(1,a*a-delta*delta-spread*spread))
   const z=seat.ankle-seat.knee,out=shinOut*d*b
   const leg=v(out,-Math.sqrt(Math.max(1,b*b-out*out-z*z)),z)
   return [v(d*spread,forward,delta),leg,v(leg.x,leg.y,Math.hypot(leg.x,leg.y)*Math.tan(seat.angle))]
  }
  if(kind==='duck'){
   // The femur turns in its socket, so the shanks can rest *outside*
   // the hips without bending the knee sideways.
   const {knee,ankle,angle}=wideSupport(id)
   const spread=duckOut*a,drop=knee-height
   const forward=Math.sqrt(Math.max(1,a*a-drop*drop-spread*spread))
   const out=duckShin*b,tip=ankle-knee
   const load=footSoft(.15,.76,-drop/a)
   return [v(d*spread,forward,drop),v(d*out,-Math.sqrt(b*b-out*out-tip*tip),tip),
    v(lerp(.046,.146,load)*d,-1,lerp(-.104,Math.tan(angle),load))]
  }
  // A crossed knee clears its partner by the thickness of both
  // thighs. When there is no step, extend the supporting shin ahead.
  const kneeRadius=profile(id,392)[1],kneeZ=kneeRadius-.72
  const top=d===sideways
  const across=-d*span*(top?(site.ledge?.98:1.22):(site.ledge?.12:.45))
  const delta=across-x0,rise=(top?2*kneeRadius+14:0)+(site.ledge?.042*a:top?6:kneeZ-height)
  const f=Math.sqrt(Math.max(1,a*a-rise*rise-delta*delta))
  const second=site.ledge?v(-d*(top?.15:.04),top?.145:-.086,-1):
    v(top?-.41*d:-.071*d,1,(top?-1.35:-1)*(height+rise-12.5)/b)
  return [v(delta,f,rise),second,site.ledge?v(.058*d,Math.sin(sock.angle-.225),-Math.cos(sock.angle-.225)):
   v(top?-.1*d:.041*d,1,.25)]
 }
 // Express the leg as a swinging femur, a flexing hinge and the
 // foot in the transported shin frame. Interpolating shin endpoints
 // directly would trace the opposite half of a bent knee's arc.
 function hingePlane(l,along,twist){
  basis.copy(l.side).applyQuaternion(rotate.setFromUnitVectors(l.rest,along)).applyAxisAngle(along,-twist)
  anterior.crossVectors(basis,along)
 }
 function measure(l,dirs,twist){
  const [t,d,w]=dirs
  hingePlane(l,t,twist)
  const knee=Math.atan2(-d.dot(anterior),d.dot(t)),side=Math.asin(clamp(d.dot(basis),-1,1))
  basis.applyQuaternion(rotate.setFromUnitVectors(t,d))
  anterior.crossVectors(basis,d)
  return [knee,side,Math.atan2(w.dot(anterior),w.dot(d)),Math.asin(clamp(w.dot(basis),-1,1))]
 }
 function interpolate(l,p){
  const {c,diff,start,goals:g,from,to}=l
  for(let j=0;j<(from?1:3);j++)g[j].copy(start[j]).applyQuaternion(rotate.identity().slerp(diff[j],p))
  if(l.lap){
   // Clear the rising knee before lowering the hand. Directions are
   // in the moving rib cage, so the path works on either side.
   const lift=footSoft(.08,.51,p)*footSoft(1,.69,p),d=side(c.id)
   g[0].lerp(target.set(d*.42,.86,.27),lift*.69).normalize()
   g[1].lerp(target.set(-d*.27,.33,.96),lift*.87).normalize()
   g[2].lerp(target.set(-d*.29,.17,1),lift*.93).normalize()
  }
  if(from){
   // Raise the crossing knee first, then slide the calf past the other
   // leg. This arc also lets a supporting foot turn over in free space.
   const swing=l.unfold||l.above
   const lift=swing?footSoft(.01,.36,p)*footSoft(.97,.66,p):0
   if(lift){
    // Clear the opposite shin too, before lowering the heel.
    const line=lerp(start[0].x,l.across,footSoft(.33,.67,p))
    if(l.above)target.set(line,l.swingBack?-.635:-.48,.89)
    else target.set(.18*side(c.id),.12,1)
    target.normalize()
    g[0].lerp(target,lift).normalize()
   }
   const k=lerp(lerp(from[0],to[0],p),l.swingBack?1.245:l.above?.77:.52,lift),s=lerp(from[1],to[1],p)
   const a=lerp(from[2],to[2],p),b=lerp(from[3],to[3],p)
   l.twist=lerp(lerp(l.source,l.rotation,p),0,lift*.77)
   if(!l.free&&!l.returning)c.axial=l.twist
   hingePlane(l,g[0],l.twist)
   g[1].copy(g[0]).multiplyScalar(Math.cos(k)*Math.cos(s)).addScaledVector(anterior,-Math.sin(k)*Math.cos(s)).addScaledVector(basis,Math.sin(s))
   basis.applyQuaternion(rotate.setFromUnitVectors(g[0],g[1]))
   anterior.crossVectors(basis,g[1])
   g[2].copy(g[1]).multiplyScalar(Math.cos(a)*Math.cos(b)).addScaledVector(anterior,Math.sin(a)*Math.cos(b)).addScaledVector(basis,Math.sin(b))
  }
  for(let j=0;j<3;j++)g[j].multiplyScalar(c.edges[j].len)
 }
 function makeLink(kind,c,site,mirror,height,goal,inv,previous){
  const directions=jointsFor(kind,c.id,site,mirror,height,goal)
  // Consecutive load-bearing movements share the previous motor's
  // unloaded direction. Reusing the deflected shin as a new motor
  // target would apply the same support force twice on the first tick.
  const start=previous?previous.goals.map(v=>v.clone().normalize()):
   c.edges.map(e=>direction(c,e).applyQuaternion(inv))
  const dest=directions.map(v=>v.applyAxisAngle(up,site.turn).applyQuaternion(goal.clone().invert()))
  const diff=start.map((p,j)=>new Q().setFromUnitVectors(p,dest[j]))
  let rotation=0
  if(c.id>=5){
   const angle=c.edges[0].rest
   const u=new V(Math.cos(angle),Math.sin(angle),0),r=new V(-Math.sin(angle),Math.cos(angle),0)
   u.applyQuaternion(new Q().setFromUnitVectors(r,dest[0]))
   const n=u.clone().cross(dest[0])
   const y=dest[1].dot(u),x=-dest[1].dot(n)
   rotation=clamp(Math.atan2(y,Math.max(.03,x)),-1.16,1.16)*footSoft(.19,.47,Math.hypot(x,y))
  }
  c.resting=null
  const n=c.nodes[0]
  const link={c,start,diff,pivot:new V(n.x,n.y,nodeHeight(c.id,n)),travel:new V(),
   source:c.axial||0,rotation,weight:0,carry:!!previous,free:false,
   returning:0,twist:c.axial||0,blend:1,step:[new V(),new V(),new V()],goals:[new V(),new V(),new V()]}
  if(c.id<3){
   link.lap=onLap(kind,c.id,mirror)
   link.palm=new V(link.lap?-side(c.id)*.085:-side(c.id),link.lap?0:.07,link.lap?-1:-.14)
    .normalize().applyAxisAngle(up,site.turn).applyQuaternion(goal.clone().invert())
  }else{
   const a=c.edges[0].rest
   link.above=kind==='cross'&&side(c.id)===(mirror?1:-1)
   link.across=dest[0].x*1.26
   link.side=new V(Math.cos(a),Math.sin(a),0)
   link.rest=new V(-Math.sin(a),Math.cos(a),0)
   link.from=previous?previous.to.slice():measure(link,start,link.source)
   if(previous){
    link.pivotIn=start[0].clone().applyQuaternion(trunk.upper.frame.q).multiplyScalar(c.edges[0].len)
    link.pivotOut=dest[0].clone().applyQuaternion(goal).multiplyScalar(c.edges[0].len)
   }
   link.to=measure(link,dest,rotation)
   link.from[0]=clamp(link.from[0],-.11,2.74)
   link.from[2]=clamp(link.from[2],-.64,1.1)
   // Open a folded leg before translating its ankle past a high edge.
   link.unfold=kind==='cross'&&site.ledge&&!link.above&&link.from[0]>1.28
  }
  c.guide=link
  return link
 }
 // Look along the free side of the new stance. The same monitor
 // can be moved, hidden, or replaced by very different scene furniture.
 function viewpoint(h,dest,tilt,range,legs,preferred){
  const f=simulation.fixtures
  const items=f?f.items.concat([...f.furniture]):[]
  const {site:s,kind}=h
  const forward=new V(-Math.sin(s.turn),Math.cos(s.turn),0)
  const p=new V(s.x,s.y,s.z+h.height)
  const rays=[[p,1],[p.clone().addScaledVector(up,165),.6]]
  for(const l of h.links)if(l.c.id>=5){
   const u=l.c.nodes[0].bx-314
   const ankle=p.clone().add(new V(u*forward.y,-u*forward.x,0))
   const dirs=jointsFor(kind,l.c.id,s,h.mirror,h.height),leg=[]
   legs.push(leg)
   for(let j=0;j<3;j++){
    ankle.addScaledVector(dirs[j],l.c.edges[j].len)
    leg.push(ankle.clone())
    rays.push([leg[j],j===0?1:.76])
   }
  }
  if(preferred!==undefined)return preferred
  // Prefer a three-quarter side view when the shank lies directly
  // behind the thigh. The front view hides the knee fold and heel.
  const first=kind==='seiza'?1.04:.46
  let min=Infinity,best=0
  for(const delta of [first,-first,.71,-.71,.23,-.23,0]){
   const a=delta-s.turn,r=Math.sin(tilt)*range
   const eye=new V(dest.x+r*Math.sin(a),-dest.y+r*Math.cos(a),dest.z+range*Math.cos(tilt))
   let score=.05*Math.abs(first-Math.abs(delta))
   for(const v of items)if(v.group?.visible!==false){
    const box=new T.Box3(new V(v.x0,v.y0,v.z0),new V(v.x1,v.y1,v.z1)).expandByScalar(15)
    for(const [origin,w] of rays){
     const ray=new T.Ray(origin,eye.clone().sub(origin).normalize())
     const hit=ray.intersectBox(box,target)
     if(hit&&origin.distanceToSquared(hit)<origin.distanceToSquared(eye))score+=w
    }
   }
   if(score<min){min=score;best=a}
   if(!score)break
  }
  return best
 }
 // Fit load-bearing poses in the part of the canvas the player can see.
 // This runs on selection or refit only. Project the end pose, not the
 // current animated mesh, so breathing and camera motion do not feed back.
 function fitStance(h,legs,dest,turn,tilt,zoom){
  const rect=id=>el(id)?.getBoundingClientRect?.()
  const box=rect('aimFrame'),bay=rect('bay')
  if(!box?.width||!box.height||!bay?.width)return zoom
  const sx=x=>(x-box.left)/box.width-.5,sy=y=>(y-box.top)/box.height-.5
  const portrait=rect('portraitDock'),speech=rect('speech'),bar=rect('drag'),bounds=rect('viewBounds')
  if(!portrait||!speech||!bar)return zoom
  const pad=Math.max(.016,9/box.width),l=rect('west'),r=rect('east')
  const left=sx(l?.right||bay.left)+pad,right=sx(r?.left||bay.right)-pad
  const high=sy(bar.bottom)+pad,low=bounds?.height?sy(bounds.bottom)-pad:.36
  const west=sx(portrait.right)+pad,east=sx(speech.left)-pad
  // In the stacked layout the cards travel with the rack. Fit their
  // heights against the stable open-rack boundary even if a pose is
  // selected or re-fitted while the toolbar is folded.
  const stacked=bounds?.height&&parseFloat(getComputedStyle(el('viewBounds')).paddingBottom)>0
  function corner(id,r){
   if(!stacked)return sy(r.top)-pad
   if(el(id).classList.contains('mini')&&!el('hudFoot').classList.contains('keysFull'))return low
   return low-r.height/box.height-pad
  }
  const footL=corner('portraitDock',portrait),footR=corner('speech',speech)
  const frame=new Q().setFromEuler(new T.Euler(tilt,0,turn,'ZXY'))
  const inv=frame.clone().invert()
  const samples=[]
  function mark(p,r){
   const local=new V(p.x,-p.y,p.z).sub(dest).applyQuaternion(inv)
   samples.push({x:local.x,y:-local.y,z:local.z,r})
  }
  const {site:s,height}=h
  const forward=new V(-Math.sin(s.turn),Math.cos(s.turn),0)
  mark(new V(s.x,s.y,s.z+height+216).addScaledVector(forward,38),56)
  for(const [knee,ankle,tip] of legs){
   mark(knee,26)
   mark(ankle,22)
   mark(tip,21)
   const supported=h.kind!=='cross'
   if(supported)mark(ankle.clone().lerp(tip,.5).setZ(s.z+4),19)
   // The articulated toe pad projects beyond the guide ray. Account
   // for that overhang and the rise of the ankle on a loaded foot.
   const end=tip.clone().addScaledVector(axis.subVectors(tip,ankle).setZ(0).normalize(),13)
   if(supported)end.z=s.z+7
   mark(end,22)
  }
  // Intersect legal pan intervals in camera space. Prefer the current
  // framing, with a small shift before backing the camera farther out.
  const cone=2*Math.tan(camera.fov*pi/360)
  // The space between two open rails may be much narrower than the
  // vertical input scale. Back up until the whole support polygon fits.
  for(let n=0;n<=105;n++){
   const distance=zoom*(1+.015*n)
   let du=-Infinity,dv=Infinity,top=-Infinity,bottom=Infinity
   for(const p of samples){
    p.width=(distance-p.z)*cone
    du=Math.max(du,p.x+p.r-right*p.width)
    dv=Math.min(dv,p.x-p.r-left*p.width)
    top=Math.max(top,high*p.width-p.y+p.r)
    bottom=Math.min(bottom,low*p.width-p.y-p.r)
   }
   if(du>dv||bottom<top)continue
   for(let j=0;j<=5;j++){
    const y=lerp(clamp(0,top,bottom),top,j/5)
    let min=du,max=dv
    for(const p of samples){
     if(p.y+p.r+y>footL*p.width)max=Math.min(max,p.x-p.r-west*p.width)
     if(p.y+p.r+y>footR*p.width)min=Math.max(min,p.x+p.r-east*p.width)
    }
    if(min>max)continue
    dest.add(axis.set(clamp(0,min,max),y,0).applyQuaternion(frame))
    return distance
   }
  }
  return zoom
 }
 function tracking(a){
  return a&&!grab&&a.last===state.turn&&a.range===state.distance&&a.slope===state.tilt&&
   a.spin===state.roll&&state.center.equals(a.old)
 }

 function cameraMove(h,preferred){
  const {site,kind,height}=h
  const edge=kind==='cross'&&site.ledge
  const shift=kind==='stand'?0:kind==='kneel'?-22:kind==='cross'?(edge?24:96):14
  const folded=kind==='seiza'||kind==='duck'
  const middle=(height+263-(edge?166:0))/2-(folded?14:0)
  const dest=new V(site.x-shift*Math.sin(site.turn),-site.y-shift*Math.cos(site.turn),site.z+middle)
  const tilt=kind==='stand'?1.315:1.22
  let zoom=kind==='stand'?1216:edge?1114:kind==='kneel'?942:kind==='cross'?864:kind==='duck'?813:826
  const legs=[],turn=viewpoint(h,dest,tilt,zoom,legs,preferred)
  zoom=fitStance(h,legs,dest,turn,tilt,zoom)
  return {center:state.center.clone(),dest,first:state.turn,angle:wrap(turn-state.turn),roll:state.roll,
   pitch:state.tilt,tilt,distance:state.distance,zoom,
   old:state.center.clone(),last:state.turn,range:state.distance,slope:state.tilt,spin:state.roll}
 }
 function follow(h,p){
  const a=h.camera
  if(!a)return
  // A manual orbit, reset, pan or zoom always takes priority.
  if(!tracking(a)){h.camera=h.framed=null;return}
  state.center.lerpVectors(a.center,a.dest,p)
  a.last=state.turn=a.first+a.angle*p
  a.slope=state.tilt=lerp(a.pitch,a.tilt,p)
  a.spin=state.roll=a.roll*(1-p)
  a.range=state.distance=lerp(a.distance,a.zoom,p)+(h.refitStep==null?Math.sin(pi*p)*180:0)
  a.old.copy(state.center);place()
  if(p>=1){h.framed=a;h.camera=null}
 }
 // Transfer weight between two kneeling stances around the loaded
 // knees. A changed surface, a foot-led move or a free leg requires
 // a fresh approach. No point is pinned to the world.
 function kneeBase(kind,mirror,height,here,length){
  if(!task||task.progress<1||task.bed!==bedPresent())return
  const supported=name=>name==='kneel'||name==='seiza'||name==='duck'
  if(!supported(kind)||!supported(task.kind))return
  const seed=new V(0,0,here.z)
  for(const id of [5,6]){
   const c=rig[id].main,k=c.nodes[1],z=nodeHeight(id,k)
   const surface=deck(k.x,k.y,z)
   if(!c.guide||Math.abs(surface-task.site.z)>15||z-surface>profile(id,k.by)[1]+16)return
   const unit=jointsFor(kind,id,task.site,mirror,height)[0]
   seed.x+=.5*(k.x-(c.nodes[0].bx-314)-c.edges[0].len*unit.x)
   seed.y+=.5*(k.y-c.edges[0].len*unit.y)
  }
  if(Math.abs(deck(seed.x,seed.y,seed.z)-task.site.z)>15)return
  const place=platform(kind,seed,length)
  if(!place||Math.hypot(place.x-seed.x,place.y-seed.y)>60)return
  return place
 }
 // On uneven soles the shorter side sets the reach of the pelvis.
 // The other knee flexes to leave room for the taller heel.
 function stanceHeight(kind,L,S){
  if(kind==='seiza'||kind==='duck'){
   // Resolve the maximum permitted fold around two grounded shins.
   // Project onto the sagittal plane first, retaining the leg splay
   // in the dot product. Leave a little travel for soft contact.
   const wide=kind==='duck'
   let seat=wide?28:profile(5,392)[1]+.426*L+Math.max(sole(5).extra,sole(6).extra)
   const x=wide?duckOut:seatOut,y=wide?duckShin:shinOut
   const a=Math.sqrt(1-x*x),b=Math.sqrt(1-y*y),stop=maxKneeFlex()
   const cushion=wide?.06*footSoft(maxKneeFlex(1),2.41,stop):.029+.034*footSoft(maxKneeFlex(1),2.12,stop)
   const turn=Math.acos(clamp((x*y-Math.cos(stop-cushion))/(a*b),-1,1))
   for(const id of [5,6]){
    const {knee,ankle}=wide?wideSupport(id):instep(id)
    const rake=Math.asin(clamp((ankle-knee)/(b*S),-1,1))
    seat=Math.max(seat,knee+L*a*Math.sin(turn+rake))
   }
   return seat
  }
  return kind==='stand'?L+S+Math.min(sole(5).height,sole(6).height)-1:
   kind==='kneel'?L+(instep(5).knee+instep(6).knee)*.5-.42:26
 }
 function fitted(id){return simulation.skin?.shoeOn?.(id)||null}
 // Preserve any manual camera and any limbs the player has freed.
 // Wait until a new shoe has both a material and a contact hull.
 function refit(h){
  if(h.kind==='cross')return
  const a=fitted(5),b=fitted(6)
  const changed=h.kind!=='stand'&&(s.mobility!==h.mobility||s.softness!==h.softness)
  if(!grab&&(a!==h.shoeA||b!==h.shoeB||changed)&&!a?.step&&!b?.step){
   const [thigh,shin]=rig[5].main.edges
   const height=stanceHeight(h.kind,thigh.len,shin.len)
   h.shoeA=a;h.shoeB=b;h.mobility=s.mobility;h.softness=s.softness
   h.refitFrom=h.end.z+h.offset
   const reframe=Math.abs(height-h.height)>.25&&tracking(h.camera||h.framed)
   h.refitStep=0;h.offset=0;h.height=height
   for(let i=0;i<h.links.length;i++){
    const link=h.links[i]
    if(link.c.id<5)continue
    const next=makeLink(h.kind,link.c,h.site,h.mirror,height,h.goal,null,link)
    // The player may change styles mid-transfer.
    next.from=measure(next,next.start,next.source)
    next.free=link.free;next.returning=link.returning;next.blend=link.blend
    if(next.free)link.c.guide=null
    h.links[i]=next
   }
   if(reframe)h.camera=cameraMove(h,state.turn)
  }
  if(h.refitStep==null)return
  const p=footSoft(0,24,++h.refitStep)
  h.end.z=lerp(h.refitFrom,h.site.z+h.height,p)
  if(h.camera)follow(h,p)
  for(const link of h.links)if(link.c.id>=5)interpolate(link,p)
  if(p>=1)h.refitStep=null
 }
 function start(kind,mirror=false,frame=false){
  if(!names[kind]||!available()||grab)return false
  const d=trunk.upper,f=d.frame,id=5,c=rig[id].main
  const here=bodyPoint(new V(),d,314,278,-3)
  const L=c.edges[0].len,S=c.edges[1].len
  const lean={stand:-.022,kneel:-.078,seiza:-.088,duck:-.044,cross:.055}[kind]
  const height=stanceHeight(kind,L,S)
  const bearing=kneeBase(kind,mirror,height,here,L)
  const site=bearing||platform(kind,here,L)
  if(!site)return false
  const previous=bearing?task.links:null
  release()
  const end=new V(site.x,site.y,site.z+height)
  const goal=new Q().setFromEuler(new T.Euler(-pi/2+lean,0,site.turn,'ZXY'))
  const inv=f.q.clone().invert()
  const links=ids.map(id=>makeLink(kind,rig[id].main,site,mirror,height,goal,inv,
   previous?.find(l=>l.c===rig[id].main&&!l.free)))
  const travel=here.distanceTo(end)+129*f.q.angleTo(goal)
  const steps=Math.ceil(clamp(53+travel*.118+(kind==='duck'||kind==='seiza'?21:kind==='cross'?35:0),70,151))
  task={kind,mirror,site,down:isDown(),mobility:s.mobility,softness:s.softness,shoeA:fitted(5),shoeB:fitted(6),
   links,here,end,height,steps,kneeling:!!bearing,tick:0,progress:0,offset:0,body:d,frame:f,
   begin:f.q.clone(),goal,q:f.q.clone(),root:new V(),bed:bedPresent(),camera:null}
  if(frame)task.camera=cameraMove(task)
  f.released=true
  restIsland.slow=restIsland.age=restIsland.quiet=0
  announce()
  return true
 }
 function advance(){
  const h=task
  if(!h)return
  if(!h.down&&isDown()||!available()||h.frame!==trunk.upper.frame||bedPresent()!==h.bed||
   h.links.some(l=>rig[l.c.id].main!==l.c)){
   release();return
  }
  h.down=isDown()
  const d=trunk.upper
  if(grab?.n===d){
   // Taking the torso also interrupts an unfinished transfer. A release
   // must never restart the world-space path, even above another deck.
   if(!h.carried&&h.tick<h.steps+18){
    h.tick=h.steps+18
    for(const l of h.links){
     l.returning=1;l.blend=0;l.swingBack=0
     interpolate(l,1)
    }
   }
   h.carried=true;h.rebalance=0;h.camera=h.framed=null
  }else if(h.carried){
   h.carried=false;h.rebalance=1
   const {x,y,z}=bodyPoint(offset,d,314,278,-3)
   const ground=deck(x,y,z),m=d.frame.m.elements
   // Preserve the heading chosen by the player, not the heading of
   // the original approach. There is no spring to an old X/Y position.
   const turn=Math.hypot(m[0],m[1])>.46?Math.atan2(m[1],m[0]):h.site.turn
   const reach=rig[5].main.edges[0].len
   const ledge=h.kind==='cross'&&deck(x-Math.sin(turn)*reach,y+Math.cos(turn)*reach,z)<ground-55
   const changed=!!h.site.ledge!==ledge
   h.goal.premultiply(rotate.setFromAxisAngle(up,turn-h.site.turn))
   if(h.refitStep!=null)h.refitFrom+=ground-h.site.z
   Object.assign(h.site,{x,y,z:ground,turn,ledge})
   h.end.set(x,y,ground+h.height)
   h.offset=0;h.seatGap=null
   if(changed){
    // A shin that dangled over an edge now has to clear a flat floor.
    // Retarget the joint angles only and let the load build gradually.
    for(let i=0;i<h.links.length;i++){
     const l=h.links[i]
     const next=makeLink(h.kind,l.c,h.site,h.mirror,h.height,h.goal,null,l)
     next.returning=1;next.blend=0
     interpolate(next,1)
     h.links[i]=next
    }
   }
  }
  const phase=Math.min(1,++h.tick/h.steps)
  if(h.rebalance){
   const settled=(d.frame.grounded||d.frame.support>.77)&&Math.abs(d.vz)<.18
   if(settled&&d.frame.omega.lengthSq()<.000045&&h.rebalance>26)h.rebalance=0
   else h.rebalance=Math.min(h.rebalance+1,80)
  }
  const p=h.progress=phase*phase*(3-2*phase)
  h.tone=footSoft(h.steps-6,h.steps+18,h.tick)
  if(h.camera&&h.refitStep==null)follow(h,p)
  h.q.slerpQuaternions(h.begin,h.goal,p)
  const floor=deck(h.site.x,h.site.y,h.end.z)
  if(Math.abs(floor-h.site.z)>28){release();return}
  const rise=Math.sin(pi*p)
  const fixed=h.tick>h.steps+8
  if(fixed)refit(h)
  // Let the moving body clear its old supports. Once upright, the
  // measured sole / seat load feeds back into the vertical motor.
  if(fixed&&h.refitStep==null&&Number.isFinite(h.seatGap)){
   // Sampled from actual contact geometry before pressure relaxation.
   // Only use fresh samples, also on devices with multiple substeps.
   // A low mobility setting can prevent sitting all the way down.
   // Stop the seat driver at the reachable depth of that fold.
   const min=h.kind==='duck'&&h.height>28?0:-8
   if(Math.abs(h.seatGap+1.35)>.09)h.offset=clamp(h.offset-clamp((h.seatGap+1.35)*.45,-1.5,1.5),min,7)
   h.seatGap=null
  }
  const lift=h.kneeling?0:rise*Math.min(84,Math.max(21,h.here.distanceTo(h.end)*.21))
  hip.lerpVectors(h.here,h.end,p)
  hip.z+=lift+p*(floor-h.site.z+h.offset)
  let clearance=0
  for(let j=0;j<h.links.length;j++){
   let link=h.links[j]
   const {c,goals}=link
   // A grip disconnects only its own motor. Keep evaluating targets
   // in local coordinates as the body moves or changes its fitting.
   if(grab?.c===c){
    link.free=true;c.guide=null;link.returning=0;link.blend=0
   }else if(link.free){
    if(fixed&&link.above&&h.refitStep==null){
     const knee=c.nodes[1],q=link.step[0]
     if(Math.hypot(q.x-knee.x,q.y-knee.y,q.z-nodeHeight(c.id,knee))>25){
      // Reuse the knee clearance arc with the new limb as the origin.
      link=h.links[j]=makeLink(h.kind,c,h.site,h.mirror,h.height,h.goal,h.goal.clone().invert())
      link.swingBack=1;link.blend=0
     }
    }
    link.free=false;c.guide=link;c.dragged=c.resting=c.above=null;link.returning=1
   }
   if(!fixed)interpolate(link,p)
   if(link.free)continue
   if(link.returning){
    const age=link.returning=Math.min(100,link.returning+1)
    // Ease in after the coast, with a very low maximum impulse.
    // Only resume the normal balance force once the error is small.
    link.weight=footSoft(1,22,age)
    if(link.swingBack){
     const t=footSoft(0,142,link.swingBack++)
     interpolate(link,t)
     if(t>=1)link.swingBack=0
    }
    if(c.id>=5){
     const old=c.axial||0
     c.axial=old+clamp(link.twist-old,-.013,.013)*link.weight
    }
   }else link.weight=link.carry?1:footSoft(0,.17,phase)
   if(h.kneeling&&link.pivotIn&&p<1){
    // The pelvis sweeps an arc around the two supported knees.
    // Remove the chord error from linear root interpolation. Feet
    // and knees still use their regular compliant contact solve.
    target.lerpVectors(link.pivotIn,link.pivotOut,p)
    hip.addScaledVector(target.sub(axis.copy(goals[0]).applyQuaternion(h.q)),.5)
   }else if(c.id>=5&&p<1){
    const pt=target.set(c.nodes[0].bx-314,0,0).applyQuaternion(h.q).add(hip)
    for(let j=0;j<3;j++){
     pt.add(axis.copy(goals[j]).applyQuaternion(h.q))
     const ground=deck(pt.x,pt.y,Math.max(pt.z,hip.z))
     const border=j===0?15:j===1?19:0
     clearance=Math.max(clearance,ground+border-pt.z)
    }
   }
  }
  // Keep a free path for the moving lower leg through the transition.
  // Adapt to changing support heights and gradually hand the weight
  // back to the sole, knee or seat at the end of the movement.
  const raise=h.kneeling?0:clearance*footSoft(0,.11,p)*footSoft(1,.89,p)
    +(h.kind==='stand'?46:15)*rise*rise
  h.extra=(h.extra||0)+clamp(raise-(h.extra||0),-7,8)
  hip.z+=h.extra
  offset.set(0,278-d.frame.cy,-3).applyQuaternion(h.q)
  h.root.set(hip.x-314-offset.x,hip.y-d.frame.cy-offset.y,hip.z-offset.z)
  if(fixed&&h.refitStep==null&&h.kind==='stand'){
   let gap=Infinity
   for(const id of [5,6]){
    const g=rig[id].main.edges[2].foot.gaps
    for(const v of g)gap=Math.min(gap,v)
   }
   if(Number.isFinite(gap)&&Math.abs(gap+.24)>.08)h.offset=clamp(h.offset-clamp((gap+.24)*.18,-.4,.4),-8,12)
  }
 }
 function prepare(c){
  const l=c.guide
  if(!l)return
  const n=c.nodes[0]
  target.set(n.x,n.y,nodeHeight(c.id,n))
  // anchorRoot overwrites the Verlet history of a mounted joint.
  // Recover its actual displacement for the relative velocity below.
  l.travel.subVectors(target,l.pivot)
  l.pivot.copy(target)
  for(let i=0;i<3;i++){
   const p=l.goals[i],v=bodyVector(axis,trunk.upper,p.x,p.y,p.z,false,c.id<3?128:278)
   l.step[i].copy(target.add(v))
  }
  if(l.returning){
   let error=0
   for(let k=0;k<3;k++){
    const b=c.nodes[k+1],q=l.step[k]
    error=Math.max(error,Math.hypot(q.x-b.x,q.y-b.y,q.z-nodeHeight(c.id,b)))
   }
   // Resolve the heel first if the free foot was tucked under the
   // ankle. The height bias vanishes as the toes turn forward.
   if(task.kind==='stand'&&c.id>=5){
    const toe=c.nodes[3],tip=l.step[2]
    const lift=footSoft(10,46,Math.hypot(toe.x-tip.x,toe.y-tip.y))*footSoft(34,-8,toe.y-c.nodes[2].y)
    l.step[0].y+=lift*12
    l.step[1].y-=lift*14
    l.step[1].z+=lift*33
    tip.z+=lift*50
   }
   const settle=footSoft(49,14,error)*footSoft(23,53,l.returning)*(l.swingBack?.135:1)
   l.blend+=clamp(settle-l.blend,-.08,.042)
   if(!l.swingBack&&l.blend>.999&&(c.id<5||Math.abs((c.axial||0)-l.twist)<.002)){
    l.returning=0;l.blend=l.weight=1
    if(c.id>=5)c.axial=l.twist
   }
  }
  if(task.tone)contract(l)
 }
 // During the approach we solve the clearance path. In the hold phase
 // the actuator is a damped angular spring at each anatomical joint.
 // It acts once per fixed step, before collision impulses. Turning the
 // entire distal chain around the pivot preserves both adjacent lengths.
 const current=new V(),wanted=new V(),parentPose=new V(),parentRotation=new Q()
 const torque=new V(),velocity=new V(),arm=new V(),impulse=new V()
 const restRotation=new Q()
 function contract(l){
  const c=l.c,{nodes,id}=c,hand=id<3
  const power=task.tone*l.weight
  if(!power)return
  const returning=!!l.returning
  // Free flight accelerates all links equally. Only compensate gravity
  // relative to a supported or hand-carried trunk.
  const load=task.carried||task.frame.grounded?1:task.frame.support||0
  const lift=-fallSpeed(0)*power*load
  l.effort=0
  // Balance a loaded foot over its full surface. If the toes alone
  // touch, let the ankle and metatarsals share the load first.
  let shift=0
  const pads=c.edges[2].foot?.gaps
  if(pads&&c.bearing?.shin){
   const toe=Math.min(pads[7],pads[8],pads[9],pads[10],pads[11])
   const mid=Math.min(pads[2],pads[3],pads[4],pads[5])
   if(toe<.7&&mid>.2&&mid<10)shift=footSoft(.7,-.15,toe)*Math.min(.8,.31*mid)
  }
  for(let i=0;i<3;i++){
   const a=nodes[i],b=nodes[i+1],len=c.edges[i].len
   const h=nodeHeight(id,a)
   current.set(b.x-a.x,b.y-a.y,nodeHeight(id,b)-h).normalize()
   if(current.lengthSq()<.9)continue
   // Directions are expressed in the moving trunk, then transported
   // through the parent's actual swing. The parent can yield while
   // the elbow or knee still keeps some of its own preferred angle.
   const g=l.goals[i]
   bodyVector(wanted,trunk.upper,g.x,g.y,g.z,false,hand?128:278).normalize()
   parentPose.copy(wanted)
   if(i)wanted.applyQuaternion(parentRotation)
   torque.crossVectors(current,wanted)
   const sin=torque.length(),dot=clamp(current.dot(wanted),-1,1)
   const angle=Math.atan2(sin,dot)
   const stiffness=hand?(i===2?.088:.075):(i===2?.108:.095)
   const damping=hand?.32:.38
   const gain=returning?lerp(.45,1,l.blend):1
   torque.multiplyScalar(gain*stiffness*angle/Math.max(.001,sin))
   // Estimate angular speed from the two joint velocities. Gravity
   // compensation is tangential only. Contact has the last word.
   velocity.set(b.x-b.px-a.x+a.px,b.y-b.py-a.y+a.py,b.lift-b.prevLift-a.lift+a.prevLift)
   if(!i)velocity.sub(l.travel)
   velocity.multiplyScalar(-damping/len)
   if(!i)velocity.z+=lift*(1-damping)*.88/len
   else if(shift)velocity.z-=shift*(i===1?1:.63)/len
   torque.add(impulse.crossVectors(current,velocity))
   const limit=(hand?(i===2?.032:.018):i===2?.026:.021)*gain
   torque.clampLength(0,limit).multiplyScalar(power)
   l.effort=Math.max(l.effort,torque.length())
   for(let j=i+1;j<nodes.length;j++){
    const n=nodes[j]
    arm.set(n.x-a.x,n.y-a.y,nodeHeight(id,n)-h)
    if(hand&&j>i+1){
     // A shoulder torque translates the elbow. Distribute only part
     // of the swing distally so resting fingers do not lever the arm
     // through the lap when the upper arm meets the chest.
     arm.lerp(axis.copy(current).multiplyScalar(len),.6)
    }
    impulse.crossVectors(torque,arm)
    n.x+=impulse.x;n.y+=impulse.y;n.lift=Math.max(n.lower??0,n.lift+impulse.z)
   }
   if(i<2)parentRotation.setFromUnitVectors(parentPose,current).slerp(restRotation,hand?.72:i===1?.73:.32)
  }
 }
 function drive(c,i){
  const l=c.guide
  if(!l||i>7||task.tone>=1)return
  const gain=(1-task.tone)*lerp(l.swingBack?.023:.018,c.id<3?.247:.316,l.blend)*l.weight
  const limit=(1-task.tone)*lerp(c.id<3?.098:l.swingBack?.31:.214,c.id>=5?8.1:6.25,l.blend)*l.weight
  for(let k=0;k<3;k++){
   const b=c.nodes[k+1],q=l.step[k]
   const dx=q.x-b.x,dy=q.y-b.y,dz=q.z-nodeHeight(c.id,b)
   const f=Math.min(gain,limit/Math.max(.01,Math.hypot(dx,dy,dz)))
   const load=l.returning?.059*l.weight*(1-l.blend)*footSoft(-2,12,dz):0
   b.x+=dx*f;b.y+=dy*f;b.lift=Math.max(b.lower??0,b.lift+dz*f+load)
  }
 }
 function resize(){
  if(!task||!tracking(task.camera||task.framed))return
  const a=task.camera||task.framed
  task.camera=cameraMove(task,a.first+a.angle)
  if(task.progress>=1)follow(task,1)
 }
 return {start,release,advance,prepare,drive,available,names,resize,sole,
  observe(fn){watch=fn;announce()},
  get active(){return task},get kind(){return task?.kind||''}}
}
