// A single interchangeable fixture bay. Coordinates are in the ward's
// right/down/up chart. The device looks along +Y and stands on local Z=0.
// No scene-space transforms, active mechanisms or injuries are replayed
// from the shop record when loading a saved game.
const apparatusCatalog=Object.freeze({
 guillotine:{name:'断头台',price:1680,accent:'#efad7a',kind:'三孔枷板',action:'落刃',
  hint:'角色屈膝前倾，头和双手入枷。合枷后拉下红柄，刀刃依次经过三个开口。',span:[175,334,171],view:[493,646,-43,283,.68,.97]},
 gallows:{name:'绞刑架',price:1380,accent:'#e8c285',kind:'活动踏板',action:'开踏板',
  hint:'扳动侧柄开合踏板。绳圈受力时持续生效，向上托起身体可以卸力。',span:[200,155,160],view:[404,799,0,390,.19,1.41]},
 wheel:{name:'死亡之轮',price:2280,accent:'#f2c471',kind:'惯性转盘',action:'转动',
  hint:'拨动轮缘或点转动。开启投刀后点轮面投出飞刀，拖动刀柄可单独取回。',span:[356,136,142],view:[686,752,0,368,.22,1.36]},
 spit:{name:'转叉烤架',price:1980,accent:'#ff9871',kind:'旋转支架',action:'转动',
  hint:'放入前可选束带或穿轴固定。拖动曲柄手动翻转，转动和炉火可分别开关。',span:[394,150,158],view:[794,578,0,203,.38,.84]},
 maiden:{name:'铁处女',price:2080,accent:'#a4c8da',kind:'双扇铁门',action:'合门',
  hint:'拖动左右门扇控制开度，或点合门。移动途中可暂停或反向。',span:[245,88,208],view:[409,700,27,337,.13,1.38]}
})
const apparatusKeys=Object.keys(apparatusCatalog)
// One machined profile drives the visible edge, the openings and the
// sweep test. Device coordinates stay local when the room rotates.
const stock={height:242,top:438,half:124,wrist:96,wristRadius:10.9,neckRadius:20,cant:20,stop:238}
const suspension={x:-20,y:10,z:735,offset:18}
function stockEdge(x){return -x*stock.cant/stock.half}
// The central plate is dished behind the upper neck. The lower lip
// projects slightly forward to meet the underside of the neck.
function stockFace(x,z){
 const w=footSoft(65,34,Math.abs(x))
 return 7.4-w*(1.8+clamp(1.16*z,0,21.7))
}
function stockBack(x,z){
 return stockFace(x,z)-14.8+footSoft(65,34,Math.abs(x))*(5.4+clamp(z*.2,0,3.8))
}
function stockRetreat(lift){return Math.min(21.7,lift*1.16)}
// The loose ends slide over the front of the wood. Feather the edge
// of each leaf so closing it cannot pop a strand across the opening.
function stockHairPush(x,y,z,lift,pad){
 if(y>14+pad||y< -57||Math.abs(x)>130||z< -55||z>lift+55)return 0
 const weight=Math.max(footSoft(11,0,z)*footSoft(-55,-48,z),
  footSoft(lift-13,lift,z)*footSoft(lift+55,lift+48,z))
 if(!weight)return 0
 const d=stockFace(x,z)+pad-y
 if(d<=-3)return 0
 // A monotonic soft stop preserves the order of overlapping strands.
 const move=d<.25?(d+3)**2/6.5:1.625+.985*(d-.25)
 return weight*move
}
function makeStockSurface(patient){
 const {position,bindPoint,section}=patient.mesh.geometry.attributes
 const R=patient.sections.regionAt,P=position.array,B=bindPoint.array,H=patient.locks.field
 const group=[]
 for(let i=0;i<position.count;i++){
  const y=B[3*i+1],r=R[i]
  if(section.array[4*i+3]>.5)continue
  if(r===0&&(H[i]>0||y>neckLine&&y<116)||r===3&&y>neckLine&&y<119||
   (r===1||r===2)&&Math.abs(y-joints[r][2])<28)group.push(i)
 }
 const scan=Uint32Array.from(group),ids=new Uint32Array(scan.length),saved=new Float32Array(3*scan.length)
 let count=0
 function revert(){
  for(let j=0;j<count;j++){
   const k=ids[j]
   P[k]=saved[3*j];P[k+1]=saved[3*j+1];P[k+2]=saved[3*j+2]
  }
  count=0
 }
 function fit(m){
  const c=Math.cos(m.bay.turn),s=Math.sin(m.bay.turn),base=m.root.position
  const lift=93*(1-m.gate),neck=m.inStock&&!neckJoint.mark&&!trunk.upper.gone
  for(const i of scan){
   const r=R[i],k=3*i,wrist=r===1||r===2
   if(wrist?!m.cuffs[r]||!m.targets[r].inStock:!neck)continue
   const u=P[k]-base.x,v=P[k+1]-base.y,z=P[k+2]-base.z-stock.height
   const x=c*u+s*v,y=c*v-s*u
   let dx=0,dy=0,dz=0
   if(wrist){
    if(Math.abs(y)>15||z>lift+18||z< -18)continue
    const a=x-side(r)*stock.wrist,b=z-clamp(z,0,lift),d=Math.hypot(a,b)
    const excess=d-stock.wristRadius+1.25
    if(excess<=0||d>19)continue
    const load=footSoft(15,8.7,Math.abs(y))*footSoft(19,15,d)
    const travel=load*(excess<1.7?excess**2/3.4:excess-.85)/d
    dx=-a*travel;dz=-b*travel
   }else if(H[i]>0){
    dy=stockHairPush(x,y,z,lift,1.2)
   }else{
    // The shoulder side of the neckline bears on the rear lip.
    if(y>10||y< -22||Math.abs(x)>40||z>0||z< -40)continue
    const depth=y-stockBack(x,z)+1.45
    if(depth<=0)continue
    dy=-footSoft(16,stock.neckRadius,Math.hypot(x,z))*footSoft(neckLine,105,B[k+1])*
     footSoft(10,5,y)*(depth<2?depth*depth*.25:depth-1)
   }
   if(!dx&&!dy&&!dz)continue
   const j=count*3
   ids[count++]=k;saved[j]=P[k];saved[j+1]=P[k+1];saved[j+2]=P[k+2]
   P[k]+=c*dx-s*dy;P[k+1]+=s*dx+c*dy;P[k+2]+=dz
  }
  return !!count
 }
 return {version:patient.surfaceIndex.version,fit,revert}
}
const wheelCapacity=6
// Twelve broad material zones share a continuous temperature field:
// mean radiant dose and the first two directional coefficients in the
// cross section. A full revolution cancels the directional terms. The
// same small record survives release; it never creates a stack of dots.
function readApparatusHeat(){
 const dose=s.radiant
 if(!Array.isArray(dose)||dose.length!==36||!dose.every(Number.isFinite)){
  delete s.radiant;delete s.heatedOutfit
  return
 }
 for(let i=0;i<36;i+=3){
  const v=dose[i]=clamp(dose[i],0,1.5)
  dose[i+1]=clamp(dose[i+1],-v,v)
  dose[i+2]=clamp(dose[i+2],-v,v)
 }
}
function coolApparatus(p,scale=0){
 const id=root(p)
 if(id===0||id===3){
  s.collarMark=(s.collarMark||0)*scale
 }
 if(!s.radiant)return
 const span=({0:[0,1],3:[1,4],4:[1,4],1:[4,6],2:[6,8],5:[8,10],6:[10,12]})[id]
 if(span)for(let j=span[0]*3;j<span[1]*3;j++)s.radiant[j]*=scale
 if(!s.radiant.some(v=>v>.0001)){delete s.radiant;delete s.heatedOutfit}
}
function apparatusHearth(T){
 const V=T.Vector3,at=new V(),down=new V(),along=new V(),radial=new V(),v=new V(),inv=new T.Quaternion()
 const orient=new T.Euler()
 const rows=[54,139,196,265,161,246,161,246,339,464,339,464]
 function accumulate(m){
  const dose=s.radiant??=Array(36).fill(0)
  s.heatedOutfit=s.outfit
  inv.copy(m.root.quaternion).invert()
  let sum=0
  for(let i=0;i<rows.length;i++){
   const row=rows[i]
   if(i===0){
    if(neckJoint.mark&&neckJoint.body.gone)continue
    const h=headPose()
    at.set(h.x,h.y,h.z)
    down.set(0,0,-1).applyQuaternion(inv.setFromEuler(orient.set(h.tilt,h.roll,h.turn,'ZXY')).invert())
    inv.copy(m.root.quaternion).invert()
   }else if(i<4){
    const d=bodyShift(row)
    if(d.gone)continue
    bodyPoint(at,d,314,row,0)
    bodyVector(down,d,0,0,-1,true,row)
   }else{
    const id=ids[(i-4)>>1],c=segmentAt(id,row)
    if(!c||c.gone)continue
    const e=c.edges.find(e=>e.b.by>=row)||c.edges.at(-1)
    const {a,b}=e,k=clamp((row-a.by)/(b.by-a.by),0,1)
    at.set(a.x,a.y,nodeHeight(id,a))
    along.set(b.x-a.x,b.y-a.y,nodeHeight(id,b)-at.z)
    at.addScaledVector(along,k);along.normalize()
    bodyVector(radial,limbBase(id),1,0,0,false,row)
    radial.projectOnPlane(along)
    if(radial.lengthSq()<.001)radial.set(0,0,1).projectOnPlane(along)
    radial.normalize().applyAxisAngle(along,c.roll||0)
    v.crossVectors(radial,along)
    down.set(-radial.z,-along.z,-v.z)
   }
   at.sub(m.root.position).applyQuaternion(inv)
   const factor=footSoft(342,239,Math.abs(at.x))*footSoft(148,58,Math.abs(at.y))*
    footSoft(404,220,at.z)*footSoft(73,128,at.z)
   if(!factor)continue
   const flux=m.heat*factor
   // 90 integrated units cost five vitality. Near 100 spent, the
   // mean dose reaches .32 in the shared torch palette. Cold starts,
   // low flame and off-centre poses slow both rates together.
   const k=3*i,energy=Math.min(1.5-dose[k],flux*(.32/1800))
   dose[k]+=energy;dose[k+1]+=.48*energy*down.x;dose[k+2]+=.48*energy*down.z
   sum+=flux
  }
  return sum/rows.length
 }
 return accumulate
}
function readApparatus(){
 readApparatusHeat()
 s.collarMark=Number.isFinite(s.collarMark)?clamp(s.collarMark,0,1):0
 delete s.collarTint
 s.hearthLevel=Number.isFinite(s.hearthLevel)?clamp(Math.round(s.hearthLevel/5)*5,10,100):75
 const prior=s.apparatus
 const owned=apparatusKeys.filter(k=>Array.isArray(prior?.owned)&&prior.owned.includes(k))
 s.apparatus={owned,active:owned.includes(prior?.active)?prior.active:''}
}
function purchaseApparatus(key){
 const stock=s.apparatus
 if(!apparatusKeys.includes(key)||stock.owned.includes(key))return false
 const {price}=apparatusCatalog[key]
 if(!Number.isFinite(s.coins)||s.coins<price)return false
 s.coins-=price
 stock.owned.push(key)
 return true
}

// Find a free patch *before* displacing the current fixture. Include the
// moving door/counterweight envelope, the bed, the live cart positions
// and local scenery. Keep the front open towards the play area.
function apparatusBay(spec,fixtures,ignore){
 const [w,back,front]=spec.span
 const obstacles=[...fixtures.items,...fixtures.furniture]
 if(bedPresent())obstacles.push({x0:183,x1:445,y0:-16,y1:636,z1:65})
 const map=wardWalk,midX=(map.x0+map.x1)/2,midY=(map.y0+map.y1)/2
 let best=null,score=Infinity
 for(const quarter of [0,1,-1,2]){
  const turn=quarter*Math.PI/2,xAxis=Math.round(Math.cos(turn)),yAxis=Math.round(Math.sin(turn))
  const maxDepth=Math.min(carrierRange-8,812-back)
  const minDepth=-Math.min(carrierRange-8,812-front)
  for(let depth=maxDepth;depth>=minDepth;depth-=19){
   if(.08*(carrierRange-depth)>=score)break
   for(let lane=0;lane<=70;lane++){
    const across=(lane%2?-1:1)*Math.ceil(lane/2)*19
    if(.029*Math.abs(across)+.08*(carrierRange-depth)>=score)break
    const x=midX+depth*yAxis+across*xAxis,y=midY-depth*xAxis+across*yAxis
    const cx=x-(front-back)*.5*yAxis,cy=y+(front-back)*.5*xAxis
    const hx=xAxis?w:(back+front)/2,hy=yAxis?w:(back+front)/2
    if(cx-hx<map.x0+8||cy-hy<map.y0+8||cx+hx>map.x1-8||cy+hy>map.y1-8)continue
    const sign=across<0?-1:1,yaw=spec.view[4]*sign
    const slope=Math.tan(yaw),rise=1/(Math.tan(spec.view[5])*Math.cos(yaw))
    let cost=.029*Math.abs(across)+.08*(carrierRange-depth)
    for(const o of obstacles){
     if((ignore&&o.machine===ignore)||o.group?.visible===false||o.stowed)continue
     const dx=Math.max(o.x0-cx-hx,cx-hx-o.x1),dy=Math.max(o.y0-cy-hy,cy-hy-o.y1)
     if(dx<12&&dy<12){
      // The long support bed is narrower than the stock and its feet.
      // A rectangular swept hull would needlessly reject corners.
      let fits=false
      if(spec===apparatusCatalog.guillotine){
       const nearX=(o.x0+o.x1)*.5-x,nearY=(o.y0+o.y1)*.5-y
       const offset=nearY*xAxis-nearX*yAxis+(xAxis?o.y1-o.y0:o.x1-o.x0)*.5
       const clearance=Math.abs(nearX*xAxis+nearY*yAxis)-(xAxis?o.x1-o.x0:o.y1-o.y0)*.5
       fits=offset< -148&&clearance>90
      }
      if(!fits){cost=Infinity;break}
     }
     if(dx<60&&dy<60)cost+=2
     // Penalise objects that project in front of the apparatus,
     // including an IV stand or monitor just beyond its footprint.
     const px=(o.x0+o.x1)*.5-x,py=(o.y0+o.y1)*.5-y
     const halfX=(o.x1-o.x0)*.5,halfY=(o.y1-o.y0)*.5
     const near=py*xAxis-px*yAxis-(xAxis?halfY:halfX)
     if(near<0)continue
     const visible=(o.z1??50)-wardFloorZ-near*rise
     const gap=Math.abs(px*xAxis+py*yAxis-near*slope)-(xAxis?halfX:halfY)
     if(visible>0&&gap<w)cost+=Math.min(1,visible/84)*(w-gap)*.29
    }
    if(cost<score){best={x,y,turn,yaw};score=cost}
   }
  }
 }
 return best
}

// The harness seeds a pose once. From the next tick the ordinary carrier,
// joints, free fragments, player grips and scene contacts own the motion.
// A strap owns a material coordinate, never a pointer to an intact limb.
function apparatusLink(id){
 return segmentAt(id,joints[id][2])
}
function apparatusHarness(T){
 const V=T.Vector3,Q=T.Quaternion
 const origin=new V(),basis=new Q(),pivot=new V(),axis=new V(),rest=new V(),bend=new V(),goal=new V(),elbow=new V(),tip=new V()
 const delta=new V(),sample=new V(),spin=new Q(),base=new V(),arm=new V(),torque=new V(),normal=new V()
 const slip=new V(),couple=new V()
 const up=new V(0,0,1),worldQ=new Q(),back=new Q(),inverse=new Q()
 let state
 const position=(v,c,n)=>v.set(n.x,n.y,nodeHeight(c.id,n))
 function seed(c,n,v){
  n.px=n.x=v.x;n.py=n.y=v.y
  n.prevLift=n.lift=v.z-bindHeight(c.id,n)
  n.liftV=n.z=n.vz=0
 }
 function wake(){
  restIsland.slow=restIsland.age=restIsland.quiet=0
  restIsland.asleep=restIsland.still=false
  for(const c of simulation.chains)c.parked=false
  for(const d of trunk.bands)d.parked=false
 }
 function world(out,x,y,z){
  return out.set(x,y,z).applyQuaternion(state.root.quaternion).add(state.root.position)
 }
 function frame(){
  const m=state
  world(origin,m.center.x,m.center.y,m.center.z)
  worldQ.copy(m.root.quaternion)
  back.copy(worldQ).invert()
  basis.multiplyQuaternions(worldQ,m.rotation)
  inverse.copy(basis).invert()
  for(const id of ids){
   const h=m.targets[id]
   if(h)(h.at??=new V()).set(side(id)*h.x,h.y-m.row,h.z-m.depth).applyQuaternion(basis).add(origin)
  }
 }
 function ready(){
  return !state&&!trunk.cuts.length&&!neckJoint.mark&&!trunk.upper.gone&&!waking.active&&
   ids.every(id=>rig[id]?.main?.nodes.length===4&&!rig[id].mark&&!rig[id].main.gone&&!growing[id])
 }
 function mount(m){
  if(!ready())return false
  simulation.postures?.release()
  if(simulation.anchors?.body)simulation.anchors.clear('body')
  wake();state=m;frame()
  const d=trunk.upper,f=d.frame
  for(const n of [spine.head,spine.neck]){
   n.x=n.px=314;n.y=n.py=n===spine.head?56:111;n.elev=n.twist=0
  }
  spine.head.cervical=m.axial?{pitch:.48,nod:1.10,yaw:0,vp:0,vy:0,vn:0}:null
  pivot.set(0,f.cy-m.row,-m.depth).applyQuaternion(basis).add(origin)
  d.x=pivot.x-314;d.y=pivot.y-f.cy;d.z=pivot.z
  f.q.copy(basis);refreshFrame(d)
  f.bow=null;f.released=true;f.grounded=false;f.omega.set(0,0,0)
  d.vx=d.vy=d.vz=0
  for(const id of ids){
   const c=rig[id].main
   c.resting=c.dragged=c.above=null
   c.overhang=true;c.roll=c.rollV=0
   c.clavicle=c.traction=0
   const n=c.nodes[0]
   for(let j=0;j<c.nodes.length;j++){
    const p=c.nodes[j],upper=id<3
    bodyPoint(sample,d,314+side(id)*(Math.abs(n.bx-314)+(upper?j*8:j*1.6)),p.by,upper?2:-3)
    if(!upper&&j===3&&m.upright)bodyPoint(sample,d,n.bx,534,45)
    seed(c,p,sample)
   }
   for(let pass=0;pass<3;pass++){
    anchorRoot(c,n,d)
    if(m.targets[id])seat(c,m.targets[id])
   }
  }
  contactBounds('exact')
  return true
 }
 // Two-link IK is used solely to put the character into the fixture.
 function seat(c,h){
  const id=c.id,sign=side(id)
  const [root,joint,end,finger]=c.nodes,[a,b,last]=c.edges
  const A=a.len,B=b.len
  position(rest,c,root)
  axis.subVectors(h.at,rest)
  const dist=clamp(axis.length(),Math.abs(A-B)+.04,A+B-.02)
  axis.normalize()
  goal.copy(rest).addScaledVector(axis,dist)
  const t=(dist*dist+A*A-B*B)/(2*dist)
  const radius=Math.sqrt(Math.max(0,A*A-t*t))
  elbow.copy(rest).addScaledVector(axis,t)
  bend.set(sign*h.pole.x,h.pole.y,h.pole.z).applyQuaternion(basis)
  bend.addScaledVector(up,id<3?-.23:-.14)
  bend.addScaledVector(axis,-axis.dot(bend))
  if(bend.lengthSq()<.0001)bend.set(0,0,1).cross(axis)
  seed(c,joint,elbow.addScaledVector(bend.normalize(),radius))
  seed(c,end,goal)
  tip.set(sign*h.tip.x,h.tip.y,h.tip.z).applyQuaternion(basis).normalize()
  seed(c,finger,tip.multiplyScalar(last.len).add(goal))
 }
 // Project just the normal of a loaded point. The moment arm shares the
 // reaction between translation and rotation. Tangential velocity, twist
 // around the loaded point and all motion within the clearance survive.
 function react(d,at,push,gain=1,cap=9,friction=0){
  const f=d.frame,dist=push.length()
  if(dist<.0001||d.gone)return
  normal.copy(push).multiplyScalar(1/dist)
  arm.set(at.x-314-d.x,at.y-f.cy-d.y,at.z-d.z)
  torque.crossVectors(arm,normal)
  const inertia=Math.max(530,(f.hi-f.lo)**2/12+460)
  const mass=1/(1+torque.lengthSq()/inertia)
  const amount=Math.min(cap,dist*gain)*mass
  d.x+=normal.x*amount;d.y+=normal.y*amount;d.z+=normal.z*amount
  const turn=torque.length()
  if(turn>.0001){
   axis.copy(torque).multiplyScalar(1/turn)
   f.q.premultiply(spin.setFromAxisAngle(axis,Math.min(.09,turn*amount/inertia)))
   refreshFrame(d)
  }
  const vn=d.vx*normal.x+d.vy*normal.y+d.vz*normal.z+f.omega.dot(torque)
  const impulse=clamp(-vn*gain,0,11)*mass
  d.vx+=normal.x*impulse;d.vy+=normal.y*impulse;d.vz+=normal.z*impulse
  f.omega.addScaledVector(torque,impulse/inertia).clampLength(0,.12)
  // Coulomb friction uses velocity at the contact, so it can damp roll
  // without pulling the centre of mass toward the original seating pose.
  if(friction&&impulse>0&&!state.speed){
   slip.crossVectors(f.omega,arm)
   slip.x+=d.vx;slip.y+=d.vy;slip.z+=d.vz
   slip.projectOnPlane(normal)
   const speed=slip.length()
   if(speed<1e-7)return
   slip.multiplyScalar(-1/speed)
   couple.crossVectors(arm,slip)
   const tangent=Math.min(impulse*friction,speed/(1+couple.lengthSq()/inertia))
   d.vx+=slip.x*tangent;d.vy+=slip.y*tangent;d.vz+=slip.z*tangent
   f.omega.addScaledVector(couple,tangent/inertia)
  }
 }
 function contact(m,d,h){
  if(!m||m!==state||d.gone)return false
  const {a,b}=h.a
  const t=b.k!==a.k?clamp((h.k-a.k)/(b.k-a.k),0,1):.5
  rest.set(lerp(a.x,b.x,t),lerp(a.y,b.y,t),lerp(a.z,b.z,t))
  delta.set(h.x,h.y,h.z).multiplyScalar(h.depth)
  react(d,rest,delta,.94,8,.39)
  return true
 }
 function link(id,inspect=false){
  const m=state,h=m.targets[id]
  if(!m.cuffs[id]&&!inspect||!h)return
  const c=apparatusLink(id)
  if(!c||c.gone||c.socket)return
  if(h.chain!==c){
   h.chain=c
   const row=joints[id][2]
   h.edge=c.edges.find(e=>e.b.by>=row)||c.edges.at(-1)
   const e=h.edge
   h.k=clamp((row-e.a.by)/(e.b.by-e.a.by),0,1)
   h.reach=e.len*h.k;h.slip=0
   for(const a of c.edges){
    if(a===e)break
    h.reach+=a.len
   }
  }
  return h
 }
 function heldPoint(h){
  const {a,b}=h.edge,k=h.k
  return sample.set(lerp(a.x,b.x,k),lerp(a.y,b.y,k),lerp(nodeHeight(h.chain.id,a),nodeHeight(h.chain.id,b),k))
 }
 // The stock is a split bearing. With the upper half raised nothing
 // pulls a lifted wrist back down. The material can slide along the slot.
 function aperture(p,center,slot){
  const m=state,neck=slot===m,room=neck?2.65:stock.wristRadius-9.76,depth=neck?5:4.5
  const v=delta.subVectors(p,center).applyQuaternion(back)
  const lift=93*(1-m.gate)
  const lip=neck?stock.neckRadius:stock.wristRadius
  // Keep a lifted wrist out when the gate closes. Getting back into a
  // slot requires entering its open mouth, not merely passing behind it.
  if(!slot.inStock){
   if(lift<lip||v.z>lip*.85||v.z< -room||Math.abs(v.y)>depth+6||Math.abs(v.x)>lip*.55)return false
   slot.inStock=true
  }else if(lift>lip&&(v.z>lip+2||Math.abs(v.y)>depth+19||Math.abs(v.x)>lip+6)){
   slot.inStock=false
   return false
  }
  v.y-=clamp(v.y,-depth,depth)
  v.z-=clamp(v.z,0,lift)
  const l=Math.hypot(v.x,v.z)
  const k=l>room?1-room/l:0
  v.x*=k;v.z*=k
  v.negate().applyQuaternion(worldQ)
  return true
 }
 // A rope is a one-sided distance constraint. Its take-up, not a
 // prescribed drop or angle, determines whether it is visibly taut.
 function rope(pass){
  const m=state,d=trunk.upper
  if(d.gone||neckJoint.mark){m.tension=0;return}
  // Off-centre suspension acts at the knot. Use a body-space lever
  // consistent with the fitted loop, independent of render frequency.
  bodyPoint(rest,d,spine.neck.x,neckLine,3)
  bodyVector(sample,d,-13,-suspension.offset,5,false,neckLine)
  rest.add(sample)
  world(base,suspension.x,suspension.y,suspension.z)
  delta.subVectors(base,rest)
  const length=delta.length(),extension=length-m.length-m.paid
  if(!pass){
   m.drop=clamp(length-m.length,0,139)
   m.feed=Math.min(m.paid,Math.max(m.drop,m.feed))
   m.slack=Math.max(0,m.length+m.feed-length)
   m.tension=m.goal&&m.gate>.52&&m.paid>=101&&extension>0?footSoft(0,.39,extension):0
   sample.copy(delta).applyQuaternion(back)
   m.swing=Math.atan2(-sample.x,sample.z)
   m.sway=Math.atan2(-sample.y,sample.z)
  }
  if(extension>0){
   delta.multiplyScalar(extension/length)
   react(d,rest,delta,.82)
  }
 }
 // Shoulder and hip only bear load at full extension. A free fragment
 // cannot transmit a reaction through a missing elbow or knee.
 function reach(h){
  const {chain:c,at}=h
  if(c.free||!h.reach)return
  const d=limbBase(c.id)
  if(d.gone)return
  limbOrigin(rest,c,c.nodes[0],d)
  delta.subVectors(at,rest)
  const l=delta.length(),excess=l-h.reach+.38
  if(excess<=0)return
  delta.multiplyScalar(excess/l)
  react(d,rest,delta,.77,7)
 }
 // Both types of mount use unilateral contact in the rotating frame.
 // Belts sample opposite flanks. A shaft has a central sliding guide
 // and a narrower pair of drive contacts with a little angular play.
 function bearing(h){
  const d=bodyShift(h.row)
  if(d.gone)return
  for(let i=0;i<(h.width?2:1);i++){
   const x=(i?1:-1)*h.width*.78
   bodyPoint(rest,d,314+x,h.row,0)
   goal.set(x,h.row-state.row,-state.depth).applyQuaternion(basis).add(origin)
   delta.subVectors(rest,goal).applyQuaternion(inverse)
   const rim=Math.hypot(delta.x/h.dx,delta.z/h.dz)
   const k=rim>1?1-1/rim:0
   delta.x*=-k;delta.z*=-k
   delta.y=clamp(delta.y,-h.slide,h.slide)-delta.y
   if(delta.lengthSq()<1e-8)continue
   delta.applyQuaternion(basis)
   react(d,rest,delta,.66,5,.55)
  }
 }
 // The driven socket transmits a bounded torque, even with all four
 // cuffs open. Only the angular velocity parallel to the shaft enters
 // the clutch. The two swing axes remain free to respond to dragging.
 function driveSocket(m){
  const d=bodyShift(m.guides[2].row)
  if(d.gone)return
  bodyVector(sample,d,1,0,0,false,m.guides[2].row).applyQuaternion(inverse)
  const lag=Math.atan2(sample.z,sample.x)
  const twist=lag-clamp(lag,-.078,.078)
  axis.set(0,1,0).applyQuaternion(basis)
  const spin=d.frame.omega,slip=m.speed-spin.dot(axis)
  const torque=clamp(.18*twist+.68*slip,-.027,.027)
  spin.addScaledVector(axis,torque).clampLength(0,.12)
 }
 function buckle(){
  const m=state
  if(!m?.belts.length||m.axial)return false
  if(!m.buckled){
   frame()
   for(const h of m.belts){
    const d=bodyShift(h.row)
    if(!d||d.gone)return false
    bodyPoint(rest,d,314,h.row,0)
    goal.set(0,h.row-m.row,-m.depth).applyQuaternion(basis).add(origin)
    if(rest.distanceTo(goal)>55)return false
   }
  }
  m.buckled=!m.buckled
  return true
 }
 function fasten(id){
  const m=state
  if(!m.cuffs[id]){
   frame()
   const h=link(id,true)
   if(!h||heldPoint(h).distanceToSquared(h.at)>48**2)return false
  }
  m.cuffs[id]=!m.cuffs[id]
  return true
 }
 function begin(){
  const m=state
  if(!m)return
  frame()
  for(let pass=0;pass<(m.key==='wheel'&&m.speed?9:5);pass++){
   if(m.axial)for(const h of m.guides)bearing(h)
   else if(m.buckled)for(const h of m.belts)bearing(h)
   if(m.key==='gallows')rope(pass)
   if(m.key==='guillotine'&&!neckJoint.mark&&!trunk.upper.gone){
    bodyPoint(rest,trunk.upper,spine.neck.x,neckLine,4)
    if(aperture(rest,origin,m))react(trunk.upper,rest,delta,.79,9,.31)
   }
   for(const id of ids){
    const h=link(id)
    if(h&&(m.key!=='guillotine'||m.gate===1&&h.inStock))reach(h)
   }
  }
  if(m.axial)driveSocket(m)
 }
 function shift(n,k){
  n.x+=delta.x*k;n.y+=delta.y*k;n.lift+=delta.z*k
 }
 // The last length solve can move a fast-moving cuff off its contact.
 // Reconcile the two lengths in the *current* bend plane. Neither a pole
 // direction nor a finger pose is prescribed here.
 function closeChord(c,p){
  const [a,b,n]=c.nodes,[e,f]=c.edges
  if(!n||n.by!==joints[c.id][2])return
  const A=e.len,B=f.len
  position(rest,c,a)
  goal.addVectors(p,delta)
  axis.subVectors(goal,rest)
  const dist=clamp(axis.length(),Math.abs(A-B)+.025,A+B-.005)
  axis.normalize()
  goal.copy(rest).addScaledVector(axis,dist)
  position(bend,c,b).sub(rest)
  bend.addScaledVector(axis,-axis.dot(bend))
  if(bend.lengthSq()<1e-7)return
  const along=(dist*dist+A*A-B*B)/(2*dist)
  bend.setLength(Math.sqrt(Math.max(0,A*A-along*along)))
  elbow.copy(rest).addScaledVector(axis,along).add(bend)
  delta.subVectors(goal,p)
  for(let i=2;i<c.nodes.length;i++)shift(c.nodes[i],1)
  delta.subVectors(elbow,position(rest,c,b))
  shift(b,1)
 }
 // The broad leather lip contacts the base of the palm before an
 // unrestricted wrist reaches its anatomical stop. Resolve the cone
 // in the forearm frame *after* closing the elbow-wrist chord. Only
 // remove angular velocity relative to the moving wheel, once per tick.
 const wristPos=new V(),handPos=new V(),spoke=new V(),speedAtTip=new V()
 function rimContact(h){
  const c=h.chain,id=c.id
  if(id>2||c.gone||!state.cuffs[id])return
  const fore=h.edge,hand=c.edges.at(-1)
  if(fore===hand||fore.b!==hand.a||!hand.b.invMass||hand.b.by!==joints[id][3])return
  const wrist=hand.a,end=hand.b
  position(wristPos,c,wrist);position(handPos,c,end)
  axis.subVectors(wristPos,position(rest,c,fore.a)).normalize()
  tip.subVectors(handPos,wristPos).normalize()
  const bend=Math.acos(clamp(tip.dot(axis),-1,1))
  const limit=grab?.c===c?.76:.58
  if(bend>limit){
   tip.addScaledVector(axis,-Math.cos(bend))
   if(tip.lengthSq()<1e-9)tip.copy(up).projectOnPlane(axis)
   tip.setLength(Math.sin(limit)).addScaledVector(axis,Math.cos(limit))
   handPos.copy(wristPos).addScaledVector(tip,hand.len)
   end.x=handPos.x;end.y=handPos.y;end.lift=handPos.z-bindHeight(id,end)
  }
  if(grab?.c===c)return
  // Dry friction is confined to the supported wrist. Body motion
  // and wheel rotation are transported rather than damped away.
  spoke.subVectors(handPos,wristPos)
  speedAtTip.crossVectors(normal.set(0,0,1).applyQuaternion(basis),spoke).multiplyScalar(state.speed)
  const loss=.28+.36*footSoft(.26,limit,bend)
  end.px=lerp(end.px,end.x-(wrist.x-wrist.px)-speedAtTip.x,loss)
  end.py=lerp(end.py,end.y-(wrist.y-wrist.py)-speedAtTip.y,loss)
  end.prevLift=lerp(end.prevLift,end.lift-(wrist.lift-wrist.prevLift)-speedAtTip.z,loss)
 }
 function project(final=false,last=false){
  if(!state)return
  for(const id of ids){
   const h=link(id)
   if(!h)continue
   const {chain:c,edge:e,k,at}=h
   const p=heldPoint(h)
   if(state.key==='guillotine'){
    if(!aperture(p,at,h))continue
   }else{
    delta.subVectors(at,p)
    const dist=delta.length(),clearance=state.key==='wheel'?(id<3?.68:.79):(id<3?1.1:1.35)
    if(dist<clearance){h.slip=0;continue}
    delta.multiplyScalar(1-clearance/dist)
   }
   if(final){
    h.slip=delta.length()
    if(c.free){
     delta.clampLength(0,14)
     for(const n of c.nodes)shift(n,1)
    }else if(h.slip>.002)closeChord(c,p)
    continue
   }
   const u=(1-k)*e.a.invMass,v=k*e.b.invMass,w=u*(1-k)+v*k
   if(w<.0001)continue
   delta.clampLength(0,9).multiplyScalar(.86/w)
   if(u)shift(e.a,u)
   if(v)shift(e.b,v)
  }
  if(last&&state.key==='wheel')for(const id of [1,2]){
   const h=link(id)
   if(h)rimContact(h)
  }
 }
 function covered(id){
  if(!state||state.gate<1)return false
  if(!id&&neckJoint.mark)return false
  const h=id?link(id):null
  if(!(id?h:state)?.inStock)return false
  const p=h?heldPoint(h):bodyPoint(rest,trunk.upper,spine.neck.x,neckLine,4)
  delta.subVectors(p,h?h.at:origin).applyQuaternion(back)
  return Math.hypot(delta.x,delta.z)<(id?stock.wristRadius+1:stock.neckRadius+1)&&Math.abs(delta.y)<23
 }
 function release(push=0){
  if(!state)return
  // Velocities here already include the motor's last contact impulse.
  // Never add a second angular kick to an already moving component.
  if(push&&!trunk.upper.gone){
   delta.set(0,push,0).applyQuaternion(state.root.quaternion)
   trunk.upper.vx+=delta.x;trunk.upper.vy+=delta.y
  }
  for(const h of Object.values(state.targets))h.chain=h.edge=null
  state=null;wake()
 }
 return {mount,begin,contact,project,covered,buckle,fasten,release,ready,wake}
}

function makeApparatusState(T,key,bay){
 const V=T.Vector3,q=new T.Quaternion()
 const root=new T.Group()
 root.name=apparatusCatalog[key].name
 root.position.set(bay.x,bay.y,wardFloorZ)
 root.rotation.z=bay.turn
 const m={key,bay,root,rotation:q,row:neckLine,depth:0,center:new V(),
  targets:{},cuffs:{},belts:[],buckled:false,axial:false,aiming:false,flight:null,darts:[],angle:0,speed:0,brake:false,drive:false,
  fire:false,heat:0,level:s.hearthLevel||75,ticks:0,elapsed:0,load:0,exposure:0,distress:0,rigid:0,effort:0,tension:0,swing:0,sway:0,
  paid:0,drop:0,slack:0,feed:0,gate:0,goal:0,opening:false,
  blade:0,bladeV:0,sweep:[],lever:0,struck:false,waiting:false,engaged:false,release:false,
  // An open door, a cocked carriage and a closed trapdoor are all idle.
  upright:['maiden','gallows','wheel'].includes(key)}
 function support(id,x,y,z,pole,tip){
  m.targets[id]={x,y,z,pole:new V(...pole).normalize(),tip:new V(...tip).normalize()}
 }
 function strap(row,width,height,dx=5,dz=5,slide=8){m.belts.push({row,width,height,dx,dz,slide})}
 if(key==='guillotine'){
  m.candidates={0:neckLine,1:joints[1][2],2:joints[2][2]}
  strap(164,38,33,7,5,7)
  m.incline=.55
  q.setFromAxisAngle(new V(1,0,0),Math.PI+m.incline)
  m.center.z=stock.height;m.depth=4
  // Solve the kneeling pose in fixture space. The actual segment
  // lengths determine the knees and elbows, even on a rotated bay.
  const into=q.clone().invert(),dir=(...a)=>new V(...a).applyQuaternion(into).toArray()
  for(const id of [1,2])support(id,stock.wrist,neckLine,m.depth,dir(.33,-1,.08),dir(.04,1,-.21))
  const foot=new V(34,-250,43).sub(m.center).applyQuaternion(into)
  for(const id of [5,6]){
   support(id,foot.x,foot.y+m.row,foot.z+m.depth,dir(.08,.94,-.84),dir(.03,-1,-.19))
   m.targets[id].plant=true
  }
 }else if(key==='wheel'){
  m.center.z=365;m.row=279
  for(const id of [1,2])support(id,149,42,-2,[.82,1,.21],[.54,-1,.1])
  for(const id of [5,6])support(id,131,492,-3,[.12,0,1],[.32,.58,.8])
 }else if(key==='spit'){
  m.center.z=241;m.row=284
  m.guides=[
   {row:132,width:0,dx:2.6,dz:2.8,slide:17},
   {row:197,width:0,dx:2.35,dz:2.6,slide:14},
   {row:268,width:15,dx:1.85,dz:1.97,slide:5.3}
  ]
  strap(170,37,29)
  strap(252,49,32,6,5,11)
  for(const id of [1,2])support(id,72,261,-5,[.7,.1,-.55],[.05,1,.04])
  for(const id of [5,6])support(id,39,517,-4,[0,0,1],[.02,.7,1])
 }else{
  m.center.z=key==='gallows'?620:491
  m.depth=3
  if(key==='maiden'){
   strap(159,40,36,5,4,3.4)
   strap(255,50,35,5,4,3.8)
  }
  if(key==='maiden')for(const id of [1,2])support(id,67,260,15,[1,.1,-.16],[.15,1,.18])
 }
 return m
}

function makeApparatus(T,room,fixtures){
 const V=T.Vector3,Q=T.Quaternion,pi=Math.PI
 const harness=apparatusHarness(T),radiate=apparatusHearth(T)
 const x=new V(1,0,0),y=new V(0,1,0),z=new V(0,0,1),turn=new Q()
 const vec=new V(),delta=new V(),dragAxle=new V(0,1,0),dropRay=new T.Ray(),inv=new T.Matrix4()
 let m=null,art=null,listener=null,emit=null,drag=null,view=null
 const awake=()=>harness.wake()
 function inform(reason){
  if(listener)listener(reason||'')
 }
 function poseFrame(){
  const q=m.rotation
  if(m.key==='wheel')q.setFromAxisAngle(y,m.angle).multiply(turn.setFromAxisAngle(x,-pi/2))
  if(m.key==='spit')q.setFromAxisAngle(x,m.angle).multiply(turn.setFromAxisAngle(z,-pi/2))
  if(m.key==='maiden'||m.key==='gallows'){
   q.setFromAxisAngle(x,-pi/2)
  }
 }
 function draw(){
  poseFrame()
  art.update()
 }
 function moving(){
  return !!(m&&(drag||m.drive||m.fire||m.heat||m.speed||m.brake||m.paid||m.load||m.bladeV||m.flight||
   m.opening||m.release||!m.waiting&&m.gate!==m.goal))
 }
 function busy(){return m?.engaged||moving()}
 function abandon(){
  if(!m)return
  drag=null;view=null
  // The shop pauses simulation. Release the harness and clear queued
  // actions synchronously, including a partly opened gate or moving door.
  finishSweep()
  if(m.engaged)letOut(true)
  clearMotion()
  art.dispose()
  m=art=null
  awake()
 }
 function deploy(key,replace=false){
  if(!key){
   abandon();s.apparatus.active='';inform('stow');return true
  }
  if(!apparatusKeys.includes(key)||!s.apparatus.owned.includes(key))return false
  if(m?.key===key&&!replace)return true
  const bay=apparatusBay(apparatusCatalog[key],fixtures,m)
  if(!bay)return false
  abandon()
  m=makeApparatusState(T,key,bay)
  // A deliberate drag of the torso through the fixture's opening
  // can seat it without a second finger. The ray is evaluated in
  // device space, so the threshold works from oblique views too.
  const [w,b,h,z]={
   guillotine:[118,74,74,244],gallows:[90,65,182,456],
   wheel:[184,55,197,366],spit:[224,55,64,241],maiden:[83,48,199,302]
  }[key]
  m.entry=new T.Box3(new V(-w,-b,z-h),new V(w,b,z+h))
  if(key==='maiden')plant()
  poseFrame()
  room.add(m.root)
  art=makeApparatusModel(T,m,fixtures)
  s.apparatus.active=key
  draw();awake();inform('deploy')
  return true
 }
 function accepts(g,ray,blocked){
  if(!m||m.engaged||m.release||m.bladeV||g?.n!==trunk.upper||g.c!==spine||g.travel<20||g.line&&!g.line.released||!harness.ready())return false
  // Raycasting behind the held character is intentional. A solid
  // foreground obstacle, however, should never trigger a drop.
  dropRay.copy(ray).applyMatrix4(inv.copy(m.root.matrixWorld).invert())
  if(!dropRay.intersectBox(m.entry,vec))return false
  return !blocked||!blocked(vec.applyMatrix4(m.root.matrixWorld).distanceTo(ray.origin))
 }
 function restore(){
  const key=s.apparatus?.active||''
  if(!deploy(key,true))deploy('')
 }
 // Unwind the previous draw's compression before the other skin layers.
 // Refit once per displayed pose, never per solver pass. The neck skin
 // straddles two rest charts, so use the same C7/atlas frame as the rig.
 let applied=null
 const contactStack={remember(item){applied=item}}
 function restoreSkin(){
  if(!applied)return false
  applied.revert();applied=null
  return true
 }
 function fitCollar(patient){
  if(m?.engaged&&m.key==='guillotine'){
   if((!m.inStock||neckJoint.mark)&&!m.cuffs[1]&&!m.cuffs[2])return false
   if(m.lining?.version!==patient.surfaceIndex.version||!m.lining)m.lining=makeStockSurface(patient)
   if(m.lining.fit(m))applied=m.lining
   return !!applied
  }
  if(!m?.engaged||m.key!=='gallows'||neckJoint.mark||trunk.upper.gone)return false
  const p=m.collar??={c:new V(),axis:new V(),u:new V(),v:new V(),back:new Q(),
   points:Array.from({length:26},()=>new V()),radii:new Float32Array(25)}
  const {c,axis,u,v}=p,n=spine.neck
  if(!p.contact||p.contact.version!==patient.surfaceIndex.version||p.node!==n){
   p.node=n
   p.contact=makeRopeContact(patient,contactStack,{data:{bind:[314,102,0],region:0},neck:true,node:n})
  }
  bodyPoint(c,trunk.upper,n.x,n.y,c7Z)
  axis.set(0,atlasY,atlasZ).applyMatrix4(patient.skull.matrix).sub(c).normalize().negate()
  c.addScaledVector(axis,102-110.7)
  bodyVector(vec,trunk.upper,0,1,0,false,110)
  axis.lerp(vec,.84).normalize()
  bodyVector(u,trunk.upper,1,0,0,false,110)
  u.projectOnPlane(axis).normalize()
  v.crossVectors(u,axis).normalize()
  const t=m.load
  if(t>.001)p.contact.press(c,axis,13.25,2.36,t,u,false,t)
  p.contact.fit(c,axis,u,v,13.25,2.8,p.points,0)
  for(let i=0;i<25;i++){
   const r=p.points[i].distanceTo(c)
   p.radii[i]=clamp(r,9,24)+4*(1-t)
  }
  p.back.copy(m.root.quaternion).invert()
  c.sub(m.root.position).applyQuaternion(p.back)
  u.applyQuaternion(p.back);v.applyQuaternion(p.back)
  axis.negate().applyQuaternion(p.back)
  art.collar(p)
  return !!applied
 }
 function clearDarts(){
  m.aiming=false;m.flight=null;m.darts.length=0
 }
 function clearMotion(){
  drag=null
  clearDarts()
  m.sweep.length=0
  m.lever=m.speed=m.bladeV=m.goal=m.gate=m.swing=m.sway=m.drop=m.paid=m.feed=m.slack=0
  m.ticks=m.heat=m.tension=m.elapsed=m.angle=m.blade=0
  m.load=m.exposure=m.distress=m.rigid=m.effort=0;m.stage=''
  m.suspendedGaze=false
  m.inStock=m.buckled=m.drive=m.brake=m.waiting=m.opening=m.struck=m.fire=m.release=false
  if(m.contacts)reopen()
 }
 function reset(){
  if(!m)return
  if(m.engaged)harness.release()
  clearMotion();m.engaged=false;m.cuffs={}
  draw();awake();inform('reset')
 }
 // Match the actual soles, including shoe heels, to the platform.
 // As the hatch opens both feet regain their own inertia and contacts.
 function plant(){
  const floor=m.key==='maiden'?45:176
  const feet=[5,6].map(id=>simulation.postures.sole(id))
  const stance=415.3+Math.min(feet[0].height,feet[1].height)
  m.center.z=stance+floor+(m.key==='maiden'?1.6:0)
  m.length=suspension.z-suspension.offset-m.center.z
  m.gripDrive=new Float32Array(7);m.gripPhase=new Float32Array(7)
  for(const id of [5,6]){
   const {angle,height}=feet[id-5]
   m.targets[id]={x:33,y:neckLine+stance-height,z:-6,plant:true,
    pole:new V(0,0,1),tip:new V(.062,Math.cos(angle),Math.sin(angle))}
  }
 }
 function load(){
  if(!m||!harness.ready()||m.engaged||m.release||m.bladeV)return false
  clearMotion()
  if(m.key==='gallows'||m.key==='maiden')plant()
  for(const [id,h] of Object.entries(m.targets)){
   m.cuffs[id]=!h.plant||m.key==='maiden'
   h.inStock=m.key==='guillotine'&&m.cuffs[id]
  }
  poseFrame()
  if(!harness.mount(m))return false
  m.engaged=true;m.inStock=m.key==='guillotine';m.buckled=!!m.belts.length&&!m.axial
  draw();inform('load')
  return true
 }
 function letOut(stowing=false){
  const speed=stowing||m.key==='guillotine'?0:m.key==='gallows'?.9:2.8
  harness.release(speed)
  clearDarts()
  m.cuffs={};m.buckled=m.release=m.engaged=false
  m.drive=m.fire=m.brake=false
  m.speed=0
  m.tension=m.ticks=m.load=m.exposure=m.distress=m.rigid=m.effort=m.slack=m.feed=m.paid=0
  m.suspendedGaze=false
  if(!stowing){draw();awake();inform('release')}
 }
 function unload(){
  if(!m?.engaged||m.release)return false
  finishSweep()
  drag=null;m.lever=0;m.release=true
  m.drive=m.fire=false
  if(m.key==='guillotine'){
   m.bladeV=0;m.opening=true
   m.goal=0
  }else if(m.key==='maiden'){
   m.goal=0;m.waiting=false
  }else letOut()
  if(m.release)inform()
  return true
 }
 function hit(type,contact){
  if(!m.engaged||m.release)return
  emit?.(type,contact)
 }
 // Test each aperture when the leading edge passes. The contacts are
 // separated by just two physics ticks. Commit the stroke as one edit
 // and flush it even if the player interrupts the stroke by unloading.
 function finishSweep(){
  if(!m?.sweep.length)return
  const parts=m.sweep.splice(0)
  m.struck=true
  hit('blade',{parts})
 }
 function pivotPoint(out,point){
  out.copy(point).sub(m.root.position)
  const t=m.bay.turn,c=Math.cos(t),s=Math.sin(t),a=out.x,b=out.y
  return out.set(a*c+b*s,b*c-a*s,out.z)
 }
 function sway(amount){
  const d=trunk.upper
  if(!m.engaged||neckJoint.mark||d.gone)return
  d.vx+=amount*Math.cos(m.bay.turn)
  d.vy+=amount*Math.sin(m.bay.turn)
  awake()
 }
 // Both hands reach for the moving loop. The wrist stays below and
 // in front of the throat, with the elbow pole outside the ribs. Only
 // damped impulses are applied, never a grip or a position constraint.
 const reachPalm=new V(),reachWrist=new V(),reachElbow=new V(),reachAxis=new V(),shoulder=new V()
 const reachNodes=[reachElbow,reachWrist,reachPalm]
 function seekLoop(c,phase){
  const id=c.id,sig=side(id),d=trunk.upper,n=spine.neck
  const root=c.nodes[0],wrist=c.nodes[2]
  const a=c.edges[0].len,b=c.edges[1].len,hand=c.edges[2].len
  const beat=phase*.59+sig*1.47+.46*Math.sin(.29*phase+sig),pull=.5+.5*Math.sin(beat)
  const close=footSoft(.16,.81,pull),reach=1-close
  // Use the same C7 frame as the loop, independent of display cadence.
  bodyPoint(reachPalm,d,n.x+sig*(13+4*reach),n.y-6+3.5*close+1.6*Math.cos(beat),c7Z+6+4*reach)
  const end=c.nodes[3]
  // The palm pad, rather than a wrist-centre distance, starts a
  // grip. Fingers open during the approach and close at contact.
  vec.set(lerp(wrist.x,end.x,.75),lerp(wrist.y,end.y,.75),lerp(nodeHeight(id,wrist),nodeHeight(id,end),.75))
  const contact=footSoft(36,10,vec.distanceTo(reachPalm))
  m.gripDrive[id]=contact*m.effort
  m.gripPhase[id]=beat
  // Keep the wrists below the fingers. A lateral approach would put
  // the target along the fingers, beyond what pronation can correct.
  bodyVector(reachWrist,d,sig*(.55-.18*close),.9+.20*close,.22+.12*reach,false,113)
  // Target the pad in front of the knuckles. The fingertip end of
  // the last link needs room to pass the contact as the fingers curl.
  reachPalm.addScaledVector(reachWrist.setLength(hand),-.16)
  reachWrist.add(reachPalm)
  // Lift the forearms in front of the rib cage before closing in.
  // A hand on the back side first sweeps out around its own shoulder.
  undoBody(delta,d,wrist.x,wrist.y,nodeHeight(id,wrist),128)
  const early=footSoft(140,226,delta.y),behind=footSoft(20,-6,delta.z)
  bodyVector(vec,d,sig*(early*13+behind*27),early*31,early*49+behind*11,false,135)
  reachWrist.add(vec)
  reachPalm.add(vec)
  shoulder.set(root.x,root.y,nodeHeight(id,root))
  reachAxis.subVectors(reachWrist,shoulder)
  const length=clamp(reachAxis.length(),Math.abs(a-b)+.25,a+b-.1)
  const along=(a*a-b*b+length*length)/(2*length)
  reachAxis.normalize()
  bodyVector(reachElbow,d,sig*(1.07+.18*reach),.8+.19*close,.61+.14*reach,false,128)
  reachElbow.projectOnPlane(reachAxis).setLength(Math.sqrt(Math.max(0,a*a-along*along)))
  reachElbow.addScaledVector(reachAxis,along).add(shoulder)
  const gain=m.effort*(.86+.14*Math.cos(beat*.76))
  // Project an inward, slightly posterior normal into the actual
  // metacarpal frame used by the finger solver. A plane alone leaves
  // the two faces of the hand indistinguishable after pronation.
  vec.set(end.x-wrist.x,end.y-wrist.y,nodeHeight(id,end)-nodeHeight(id,wrist)).normalize()
  bodyVector(delta,d,-sig,0,-.64,false,113)
  const palm=c.edges[2],xy=Math.hypot(vec.x,vec.y)
  if(xy>.001){
   const sideways=(vec.y*delta.x-vec.x*delta.y)/xy
   const down=(vec.x*delta.x+vec.y*delta.y)*vec.z/xy-xy*delta.z
   const drive=gain*footSoft(.015,.3,sideways*sideways+down*down)
   let angle=wrap(Math.atan2(sideways,down)-(palm.mount||0))
   // Keep the same anatomical stop across the +/- pi seam. Share
   // the last part of the turn with the arm, within the usual limits.
   if(angle*sig>2.5)angle-=sig*2*Math.PI
   const twist=clamp(angle-wristAngle(c,angle),-.31,.31)
   c.rollV=(c.rollV||0)+.45*drive*twist
   palm.live=true
   palm.rollV=clamp(.6*(palm.rollV||0)+drive*.21*(wristAngle(c,angle)-(palm.roll||0)),-.14,.14)
  }
  for(let j=0;j<3;j++){
   const p=c.nodes[j+1]
   if(!p.invMass)continue
   const target=reachNodes[j]
   vec.set(target.x-p.x,target.y-p.y,target.z-nodeHeight(id,p))
   vec.multiplyScalar(j===0?.077:.153).clampLength(0,j===0?3.8:6.2)
   delta.set(p.x-p.px-d.vx,p.y-p.py-d.vy,(p.liftV||0)-d.vz)
   vec.addScaledVector(delta,-.38).multiplyScalar(gain).clampLength(0,5.7)
   p.px-=vec.x;p.py-=vec.y;p.liftV=(p.liftV||0)+vec.z
  }
 }
 // Alternate a bent-knee recovery with an attempt to reach the
 // nearest support. Gravity is world vertical even in a turned bay.
 // Sole pressure arrests the push, and the ordinary contact solver
 // carries any real reaction back to the pelvis.
 function seekFloor(c,phase){
  const id=c.id,d=side(id),[hip,knee,ankle,toe]=c.nodes
  const foot=c.edges[2].foot
  const beat=phase*.49+d*1.54+.47*Math.sin(phase*.19+d*.63)
  const down=footSoft(-.73,.47,Math.sin(beat)),recover=1-down
  const height=nodeHeight(id,toe)
  const ground=digitSupport(c,toe.x,toe.y,height,5)
  const loaded=Math.max(foot?.loads[4]||0,foot?.loads[5]||0,footSoft(7,1,height-ground))
  const weight=m.effort*(.88+.12*Math.cos(.27*phase+d))
  const extend=down*(1-.87*loaded)
  m.gripDrive[id]=weight*(1-.68*loaded)
  m.gripPhase[id]=beat+.42
  bodyVector(vec,limbBase(id),d*(.15+.19*recover),0,1,false,278)
  vec.z=0;vec.normalize()
  const stride=weight*(1.19*recover-.43*extend)
  for(let j=1;j<4;j++){
   const p=c.nodes[j]
   if(!p.invMass)continue
   const forward=j===1?stride:j===2?-.66*stride:-.38*stride
   const drive=j===1?.24*recover:j===2?.98*recover-1.46*extend:.54*recover-1.58*extend
   const rootMotion=limbBase(id)
   p.px-=forward*vec.x-.076*weight*(p.x-p.px-rootMotion.vx)
   p.py-=forward*vec.y-.076*weight*(p.y-p.py-rootMotion.vy)
   p.liftV=(p.liftV||0)+weight*drive
  }
 }
 // Respond to *measured* load. Changing the platform, lifting the body
 // or taking it out interrupts the reaction without a pending timer.
 function response(){
  m.gripDrive?.fill(0)
  if(s.health||!m.engaged||neckJoint.mark||trunk.upper.gone)m.suspendedGaze=false
  const active=!isDown()&&m.engaged&&!neckJoint.mark&&!trunk.upper.gone
  const t=active?m.tension:0
  m.load=lerp(m.load,m.tension,m.tension>m.load?.31:.21)
  if(m.load<.001)m.load=0
  if(t){
   m.exposure=Math.min(240,m.exposure+t)
   s.collarMark=Math.min(1,(s.collarMark||0)+.0045*t)
  }else m.exposure=Math.max(0,m.exposure-3)
  const reserve=Math.min(vitalScale('health'),vitalScale('mind'))
  const spent=footSoft(42,15,reserve)
  const stress=footSoft(0,48,m.exposure)*t
  m.distress=active?lerp(m.distress,stress,.135):0
  m.rigid=active?lerp(m.rigid,spent*stress,.105):0
  m.effort=s.motion&&active?stress*(1-spent)*(.76+.24*Math.cos(.085*m.elapsed)):0
  const stage=!active?'':t>.15?(m.rigid>.5?'stiff':m.distress>.22?'motion':'load'):''
  if(stage!==m.stage){m.stage=stage;inform()}
  if(!t||!s.motion)return
  // Muscle impulses enter the ordinary Verlet predictor once per tick.
  // Opposite phases, finite joint torque and no position overrides.
  const phase=m.elapsed*.185
  if(m.effort>.01){
   const nudge=.138*m.effort*Math.sin(phase*.76)
   const d=trunk.upper
   d.vx+=nudge*Math.cos(m.bay.turn);d.vy+=nudge*Math.sin(m.bay.turn)
  }
  for(const id of ids){
   const c=rig[id].main
   if(c.gone||c.free||grab?.c===c||c.socket)continue
   const upper=id<3,sign=side(id)
   const reaching=upper&&m.effort>.001&&c.nodes.length===4&&c.nodes[3].by===joints[id][3]
   const stepping=!upper&&m.effort>.001&&c.nodes.length===4&&c.nodes[3].by===joints[id][3]
   if(reaching)seekLoop(c,phase)
   if(stepping)seekFloor(c,phase)
   for(let j=0;j<c.edges.length;j++){
    const e=c.edges[j],n=e.b
    if(!n.invMass)continue
    const wave=phase*(upper?1.08:.79)+sign*1.39-j*.44
    const motor=reaching||stepping?0:m.effort*(j===2?.36:1),pulse=Math.sin(wave)
    const f=upper?.72:1.05
    vec.set(sign*(.35+f*pulse),f*Math.cos(wave)*(j===0?.77:1.28),upper?(j?.98:.3)+f*pulse:1.15*Math.sin(wave-.8))
    vec.multiplyScalar(motor).applyQuaternion(m.root.quaternion)
    if(m.rigid>.01){
     const u=e.a
     // Joint extension and viscous damping rise together. Gravity,
     // contact and a player grip can still deflect the loaded limb.
     delta.set(sign*(j?.035:upper?.14:.055),1,j===2&&!upper?.47:.028)
     delta.setLength(e.len).applyQuaternion(trunk.upper.frame.q)
     delta.x-=n.x-u.x;delta.y-=n.y-u.y;delta.z-=nodeHeight(id,n)-nodeHeight(id,u)
     vec.addScaledVector(delta.clampLength(0,38),.042*m.rigid)
    }
    const damp=1-.24*m.rigid
    n.px=n.x-(n.x-n.px)*damp-vec.x
    n.py=n.y-(n.y-n.py)*damp-vec.y
    n.liftV=(n.liftV||0)*damp+vec.z
   }
  }
 }
 function swing(){
  const down=m.goal===1&&m.gate>.52&&m.engaged
  m.paid=down?101:Math.max(0,m.paid-3.8)
  if(!down||neckJoint.mark||trunk.upper.gone){
   m.tension=m.ticks=0
   if(!m.engaged)m.drop=m.swing=m.sway=0
   response();return
  }
  if(!isDown()&&(m.ticks+=m.tension)>=36){m.ticks-=36;hit('tension')}
  response()
 }
 function cancelAim(){
  if(m?.aiming){m.aiming=false;inform()}
 }
 // Launch along the tapped screen ray. The disc keeps turning during
 // flight. Resolve at presentation time so the pick mesh agrees with
 // the displayed pose even after multiple simulation substeps.
 const aimRay=new T.Raycaster(),bladeHits=[]
 function toss(px,py,camera){
  if(!m?.aiming||m.flight||m.darts.length>=wheelCapacity)return false
  aimRay.setFromCamera({x:px/313.5-1,y:1-py/313.5},camera)
  const r=dropRay.copy(aimRay.ray).applyMatrix4(inv.copy(m.root.matrixWorld).invert())
  if(r.direction.y>-.28)return false
  const distance=(-30-r.origin.y)/r.direction.y
  if(distance<0)return false
  const goal=r.at(distance,new V())
  if(Math.hypot(goal.x,goal.z-m.center.z)>308)return false
  const from=r.at(Math.max(0,distance-342),new V())
  m.flight={from,goal,pos:from.clone(),tick:0,quaternion:camera.quaternion.clone()}
  awake();draw()
  return true
 }
 // Store the relative rotation of the knife on the triangle it hit.
 // A free, twisting arm or a separated fragment no longer leaves the
 // handle pointing in the original orientation of the wheel.
 const A=new V(),B=new V(),D=new V(),N=new V(),U=new V(),W=new V(),F=new T.Matrix4(),surfaceQ=new Q()
 function triangleFrame(mesh,dart){
  const pos=mesh.geometry.attributes.position,v=dart.anchor
  F.copy(m.root.matrixWorld).invert().multiply(mesh.matrixWorld)
  A.fromBufferAttribute(pos,v[0]).applyMatrix4(F)
  B.fromBufferAttribute(pos,v[1]).applyMatrix4(F).sub(A)
  D.fromBufferAttribute(pos,v[2]).applyMatrix4(F).sub(A)
  N.crossVectors(B,D)
  if(N.lengthSq()<1e-10)return false
  N.normalize();B.normalize()
  D.crossVectors(N,B).normalize()
  surfaceQ.setFromRotationMatrix(F.makeBasis(B,D,N))
  return true
 }
 function bindKnife(mesh,dart,first=false){
  if(!triangleFrame(mesh,dart))return false
  if(first||!dart.basis){
   if(N.y<0)N.negate()
   D.set(0,.88,.47).normalize().lerp(N,.35).normalize()
   U.set(1,0,0).projectOnPlane(D).normalize()
   W.crossVectors(D,U).normalize()
   dart.basis=new Q().setFromRotationMatrix(F.makeBasis(U,W,D))
  }
  dart.relative=surfaceQ.invert().multiply(dart.basis).clone()
  return true
 }
 const probe=new T.Raycaster(),edgeHits=[]
 function bladeTrace(mesh,surfaceIndex,shot,dart,q,hit,ray){
  const tangent=U.set(1,0,0)
  if(dart.basis)tangent.applyQuaternion(dart.basis)
  tangent.transformDirection(m.root.matrixWorld)
  const local=surfaceIndex.gripFrame(q,shot,1,0,tangent).along
  const mid=[q.x,q.y,q.depthZ],dir=ray.direction
  const center=[...mid,q.hair?.56:.98],trace=[center]
  // Project both sides of the blade onto the same material, stopping
  // at a silhouette, torn seam or neighbouring limb. Keep a narrow
  // tangent at a grazing hit so the wound can never turn into a dot.
  probe.far=27;probe.ray.direction.copy(dir)
  for(const side of [-1,1]){
   for(let i=1;i<=3;i++){
    const offset=side*i*1.96
    probe.ray.origin.copy(hit.point).addScaledVector(tangent,offset).addScaledVector(dir,-13)
    edgeHits.length=0;mesh.raycast(probe,edgeHits)
    const p=edgeHits[0]&&mesh.userData.pick(edgeHits[0])
    const same=p&&p.region===q.region&&p.c===q.c&&!p.cap&&p.hair===q.hair&&
     p.fabric===q.fabric&&Math.hypot(p.x-q.x,p.y-q.y,p.depthZ-q.depthZ)<2.3*Math.abs(offset)+.8
    if(!same&&i>1)break
    const point=same?[p.x,p.y,p.depthZ]:mid.map((v,j)=>v+local[j]*offset*.77)
    point.push(center[3]*[1,.86,.58,.19][i])
    if(side<0)trace.unshift(point)
    else trace.push(point)
    if(!same)break
   }
  }
  return trace
 }
 function present(patient){
  const {mesh,surfaceIndex}=patient
  if(m?.engaged&&m.key==='wheel')art.fitCuffs(patient)
  if(m?.engaged&&m.axial)art.fitAxle(patient)
  if(m?.pendingDoor){
   // The collision pose (including the pressure from both leaves)
   // has just reached the displayed skin. Multiple substeps coalesce.
   m.pendingDoor=false
   if(m.gate>=.76)hit('door')
  }
  const shot=m?.flight
  if(!shot&&!m?.darts.length)return
  let changed=false
  // A hit on a free arm follows its actual triangle, not the projection
  // of its wrist cuff on the wheel. Rebind only on a topology change.
  for(const dart of m.darts){
   if(!dart.anchor)continue
   if(dart.anchor[6]!==surfaceIndex.version){
    dart.anchor=surfaceIndex.refitPoint(dart.anchor[8],dart.bind)?.anchor
    if(!dart.anchor){
     dart.at.y=-30;dart.basis=null;changed=true
     continue
    }
    bindKnife(mesh,dart)
   }
   if(dart.relative&&triangleFrame(mesh,dart)){
    surfaceQ.multiply(dart.relative)
    if(Math.abs(surfaceQ.dot(dart.basis))<.99999999){
     dart.basis.copy(surfaceQ);changed=true
    }
   }
   if(!surfaceIndex.anchor(dart,vec))continue
   m.root.worldToLocal(vec).sub(m.center).applyAxisAngle(y,-m.angle)
   if(vec.distanceToSquared(dart.at)>.0001){
    dart.at.copy(vec);changed=true
   }
  }
  if(!shot||shot.tick<12){
   if(changed)art.refreshDarts()
   return
  }
  m.flight=null
  const p=shot.goal,dart={at:p,turn:-m.angle}
  if(m.engaged){
   const ray=aimRay.ray
   ray.origin.copy(shot.from).applyMatrix4(m.root.matrixWorld)
   ray.direction.copy(p).applyMatrix4(m.root.matrixWorld).sub(ray.origin)
   aimRay.far=ray.direction.length()
   ray.direction.normalize()
   mesh.updateWorldMatrix(true,false)
   bladeHits.length=0
   mesh.raycast(aimRay,bladeHits)
   const h=bladeHits[0]
   if(h&&h.distance<=aimRay.far){
    const q=mesh.userData.pick(h)
    if(!q.cap&&q.anchor&&Number.isFinite(q.depthZ)){
     p.copy(h.point).applyMatrix4(inv.copy(m.root.matrixWorld).invert())
     dart.anchor=q.anchor;dart.bind=[q.x,q.y,q.depthZ]
     bindKnife(mesh,dart,true)
     q.trace=bladeTrace(mesh,surfaceIndex,shot,dart,q,h,ray)
     hit('dart',q)
    }
   }
  }
  // Board hits stay in wheel space and cost nothing while parked.
  p.sub(m.center).applyAxisAngle(y,-m.angle)
  m.darts.push(dart)
  art.refreshDarts();inform('land')
 }
 function rotate(){
  if(drag?.part==='rotor'||drag?.part==='crank'){
   // Pointer events can arrive many times between two contact solves.
   // Drive the axle in fixed time, with finite torque and a short slip
   // allowance, so a flick never teleports a cuff through its wearer.
   if(drag.slid){
    const limit=m.key==='wheel'?.078:.093
    const velocity=clamp(drag.travel,-limit,limit)
    m.speed+=clamp(velocity-m.speed,-.042,.042)
    drag.travel-=m.speed
    m.angle=wrap(m.angle+m.speed)
   }
  }else{
   if(m.brake){
    m.speed*=.842
    if(Math.abs(m.speed)<.001){m.speed=0;m.brake=false;inform()}
   }else if(m.drive)m.speed=lerp(m.speed,.026,.075)
   else if(m.speed){
    m.speed*=m.key==='wheel'?.994:.946
    if(Math.abs(m.speed)<.0009){m.speed=0;inform()}
   }
   m.angle=wrap(m.angle+m.speed)
  }
  if(m.flight){
   const f=m.flight,t=Math.min(1,++f.tick/12)
   f.pos.lerpVectors(f.from,f.goal,t)
   f.pos.z+=68*t*(1-t)
  }
  if(m.key==='spit'){
   const target=m.fire?m.level*.01:0
   m.heat+=clamp(target-m.heat,-.024,.008)
   if(m.engaged&&m.fire){
    const dose=radiate(m)
    if(!isDown()&&(m.ticks+=dose)>=90){
     m.ticks-=90
     hit('heat')
    }
   }
  }
 }
 function advance(){
  if(!busy())return
  let changed=false
  if(m.engaged){
   if(simulation.postures?.active){reset();return}
   for(const id of ids)if(m.cuffs[id]){
    const c=apparatusLink(id)
    if(!c||c.gone){m.cuffs[id]=false;changed=true}
   }
   if(changed)inform()
  }
  if(!changed&&!moving())return
  const before=m.gate
  if(!m.waiting&&m.gate!==m.goal){
   // Raise the suspension before the floor closes under it.
   const speed=m.key==='gallows'?.04:m.key==='maiden'?.019:.037
   if(m.key!=='gallows'||m.goal||m.paid<10)
    m.gate+=clamp(m.goal-m.gate,-speed,speed)
   if(Math.abs(m.gate-m.goal)<1e-6){m.gate=m.goal;inform()}
  }
  m.elapsed++
  switch(m.key){
   case 'wheel':case 'spit':rotate();break
   case 'gallows':
    if(before<.52&&m.gate>=.52)sway(1.1)
    swing();break
   case 'guillotine':
    if(m.opening){
     m.blade=Math.max(0,m.blade-8)
     if(!m.blade){m.opening=false;inform()}
    }else if(m.bladeV){
     m.bladeV=Math.min(24,m.bladeV+.98)
     const last=m.blade
     m.blade=Math.min(stock.stop,last+m.bladeV)
     let pending=false
     for(const id of [2,0,1]){
      if(!harness.covered(id))continue
      const x=id?side(id)*stock.wrist:0
      const crossing=stock.top-stock.height+stockEdge(x)
      if(m.blade<crossing)pending=true
      else if(last<crossing)m.sweep.push(id)
     }
     if(!pending||m.blade===stock.stop)finishSweep()
     if(m.blade===stock.stop){m.bladeV=0;inform('stop')}
    }
    break

  }
  if(m.release&&!m.gate&&!m.opening){letOut();return}
  draw()
  if(m.key==='maiden')checkDoor()
 }
 function reopen(){
  m.doorStep=m.doorCost=0;m.pendingDoor=false
  for(const p of m.contacts)p.touched=false
 }
 function checkDoor(){
  if(m.gate<.41&&m.doorStep)reopen()
  if(!m.engaged||m.release)return
  const step=m.gate>=.999?3:m.gate>=.91?2:m.gate>=.76?1:0
  if(step>(m.doorStep||0)){
   m.doorStep=step;m.pendingDoor=true
  }
 }
 function command(action,value){
  if(!m||m.release)return false
  if(action==='flame'){
   if(m.key!=='spit'||!Number.isFinite(value))return false
   m.level=s.hearthLevel=clamp(Math.round(value/5)*5,10,100)
   return true
  }
  if(action==='load')return load()
  if(action==='release')return unload()
  if(action==='reset'){reset();return true}
  if(action==='straps'||action==='axle'){
   if(m.key!=='spit'||m.engaged||drag)return false
   m.axial=action==='axle'
  }else if(action==='belt'){
   if(m.axial)return false
   if(!harness.buckle()){inform('far');return false}
  }else if(action.startsWith('band')){
   const id=Number(action.slice(4))
   if(!m.engaged||!m.targets[id]||!['wheel','spit','maiden'].includes(m.key)||!apparatusLink(id)||apparatusLink(id).gone)return false
   if(!harness.fasten(id)){inform('far');return false}
  }else if(m.key==='wheel'||m.key==='spit'){
   if(action==='aim'&&m.key==='wheel')m.aiming=!m.aiming
   else if(action==='clear'&&m.key==='wheel'){
    if(m.flight)return false
    m.darts.length=0
   }
   else if(action==='heat'&&m.key==='spit')m.fire=!m.fire
   else if(action==='brake'||action==='primary'&&(m.drive||Math.abs(m.speed)>.001)&&!m.brake){
    m.drive=false;m.brake=true
   }else if(action==='primary'){
    m.brake=false
    if(m.key==='wheel')m.speed=.069
    else m.drive=true
   }else if(action==='reverse'){
    m.brake=m.drive=false;m.speed=m.key==='wheel'?-.064:-.031
   }else return false
  }else if(m.key==='guillotine'){
   if(m.opening||m.bladeV||m.gate!==m.goal)return false
   if(action==='gate'||action==='primary'&&m.gate===0){
    if(m.blade)return false
    m.goal=1-m.gate
   }else if(action==='primary'){
    if(m.blade){m.opening=true;m.struck=false}
    else if(m.gate===1)m.bladeV=.1
    else return false
   }else return false
  }else if(m.key==='gallows'&&action==='swing'){
   if(!m.engaged||m.gate<.6||!m.goal)return false
   sway(m.swing>0?-3.6:3.6)
  }else if(action==='pause'&&m.key==='maiden'&&m.gate!==m.goal){
   m.waiting=!m.waiting
  }else if(action==='primary'){
   m.waiting=false
   m.goal=m.goal?0:1
  }else return false
  draw();awake();inform('operate')
  return true
 }
 function focus(controls,overview=false){
  if(!m)return
  const [width,height,depth,lift,,inclination]=apparatusCatalog[m.key].view
  const room=typeof roomFrame==='undefined'?null:roomFrame
  const span=room?.span||627,w=room?.width||627,h=room?.height||627
  const compact=w>540&&h<621
  const dock=typeof el==='function'&&el('apparatusDock')
  const bounds=typeof el==='function'&&el('viewBounds')?.getBoundingClientRect?.()
  const top=dock?.offsetHeight?dock.offsetTop+dock.offsetHeight+8:compact?89:w<940?161:118
  const bottom=bounds?.bottom?bounds.bottom-10:h-(compact?113:w<=760?222:234)
  const visible=Math.max(h*.34,bottom-top)
  const focal=.5*span/Math.tan(controls.camera.fov*pi/360)
  const pad=w<375?109:w<761?124:165
  const across=Math.max(w*.61,w-pad),state=controls.state
  overview=overview&&!m.engaged&&!m.aiming
  let distance
  if(overview){
   // Fit the two grip targets along the longer usable screen axis.
   // An overhead view avoids putting the empty frame in front of
   // the patient, even if the device sits behind the bed.
   bodyPoint(vec,trunk.upper,314,199,0)
   vec.y*=-1
   m.root.localToWorld(m.entry.getCenter(delta))
   state.center.lerpVectors(vec,delta,.5)
   delta.sub(vec)
   const wide=across>visible
   state.turn=Math.atan2(delta.y,delta.x)-pi/2
   state.tilt=.29
   state.roll=wide?-pi/2:0
   const forward=Math.hypot(delta.x,delta.y)
   const space=forward*Math.cos(state.tilt)+delta.z*Math.sin(state.tilt)
   const reach=forward*Math.sin(state.tilt)-delta.z*Math.cos(state.tilt)
   distance=focal*Math.max((Math.abs(space)+282)/Math.max(across,visible),308/Math.min(across,visible))+.5*Math.abs(reach)
  }else{
   state.turn=-m.bay.turn+m.bay.yaw;state.tilt=inclination;state.roll=0
   state.center.set(0,depth,lift).applyQuaternion(m.root.quaternion).add(m.root.position)
   state.center.y*=-1
   distance=Math.max(width/across,height/visible)*focal+68
  }
  state.distance=distance=clamp(distance,440,3610)
  controls.place()
  if(room?.height){
   const shift=(top+visible*.5-room.top-span*.5)*distance/focal
   state.center.addScaledVector(vec.set(0,1,0).applyQuaternion(controls.camera.quaternion),shift)
   controls.place()
  }
  view={...state,center:state.center.clone(),overview}
 }
 function resize(controls){
  const c=controls.state
  if(view&&view.turn===c.turn&&view.tilt===c.tilt&&view.roll===c.roll&&
   c.distance===view.distance&&view.center.equals(c.center))focus(controls,view.overview)
 }
 function pickDart(ray,limit,camera){
  if(!m?.darts.length||m.release)return null
  return art.pickDart(ray,limit,camera)
 }
 function begin(part,x,y,controls){
  if(!m||m.release)return
  const pos=m.root.localToWorld(vec.copy(m.center))
  pos.project(controls.camera)
  const cx=313.5*(1+pos.x),cy=313.5*(1-pos.y)
  drag={part,camera:controls.camera,x,y,cx,cy,dir:Math.atan2(y-cy,x-cx),gate:m.gate,slid:false,stamp:performance.now()}
  if(part.startsWith('dart')){
   const dart=m.darts[+part.slice(4)]
   if(!dart){drag=null;return}
   drag.dart=dart
   drag.scale=(typeof roomFrame==='undefined'?627:roomFrame.span||627)/627
   drag.depth=m.root.localToWorld(vec.copy(dart.at).applyAxisAngle(dragAxle,m.angle).add(m.center)).project(controls.camera).z
  }
 }
 function move(x,y){
  const p=drag
  if(!p)return
  if(p.part==='throw'){p.x=x;p.y=y;return}
  if(!p.slid&&Math.hypot(x-p.x,y-p.y)<4)return
  const wheel=m.key==='wheel',part=p.part
  if(p.dart){
   const d=Math.hypot(x-p.x,y-p.y)*p.scale
   const offset=p.dart.offset??=new V()
   vec.set(p.x/313.5-1,1-p.y/313.5,p.depth).unproject(p.camera)
   offset.set(x/313.5-1,1-y/313.5,p.depth).unproject(p.camera)
   inv.copy(m.root.matrixWorld).invert()
   offset.applyMatrix4(inv).sub(vec.applyMatrix4(inv)).clampLength(0,175)
   offset.y+=Math.min(21,d*1.23)
   p.free=d>=16;p.slid=true
   art.refreshDarts()
   return
  }
  if(part==='rotor'||part==='crank'){
   const dir=Math.atan2(y-p.cy,x-p.cx)
   const d=clamp(wheel?wrap(dir-p.dir):.016*(y-p.y),-.52,.52)
   const time=performance.now()
   p.travel=clamp((p.travel||0)+d,-.26,.26)
   p.fling=lerp(p.fling||0,clamp(d*16.67/Math.max(8,time-p.stamp),-.078,.078),p.slid?.52:1)
   m.drive=m.brake=false
   p.dir=dir;p.y=y;p.stamp=time
   p.slid=true;awake()
   return
  }else if(m.key==='maiden'&&part.startsWith('door')){
   m.gate=clamp(p.gate+(part==='doorL'?1:-1)*(x-p.x)/98,0,1)
   m.waiting=true
   m.goal=m.gate<.5?0:1
  }else if(part==='lever'){
   // Preview travel while held. A pinch, lost capture or releasing
   // the handle above the detent must not start the mechanism.
   m.lever=clamp((y-p.y)/24,0,1)
  }else if(part==='body'&&m.key==='gallows'&&m.engaged){
   sway(clamp((x-p.x)*.032,-2.6,2.6));p.x=x
  }else return
  p.slid=true;draw();awake()
  if(m.key==='maiden')checkDoor()
 }
 function end(cancel=false){
  const p=drag
  drag=null
  if(!p||!m)return
  if(p.dart){
   const i=m.darts.indexOf(p.dart)
   delete p.dart.offset
   if(i<0)return
   if(!cancel&&p.free)m.darts.splice(i,1)
   art.refreshDarts()
   if(!cancel&&p.free)inform('pluck')
   return
  }
  if(p.part==='lever'){
   const trigger=!p.slid||m.lever>=.42
   m.lever=0
   if(cancel||!trigger||!command('primary'))draw()
   return
  }
  if(m.key==='maiden'&&p.slid){
   m.goal=m.gate<.5?0:1
   if(m.gate===m.goal)m.waiting=false
   inform()
  }
  if(p.slid&&(p.part==='rotor'||p.part==='crank')){
   m.speed=cancel||performance.now()-p.stamp>110?0:p.fling
   inform();return
  }
  if(cancel)return
  if(p.part==='throw'){
   if(!toss(p.x,p.y,p.camera))inform('miss')
   return
  }
  if(p.slid){
   inform();return
  }
  const k=p.part
  if(k==='body')inform('panel')
  else command(k==='rotor'||k==='crank'||k.startsWith('door')?'primary':k)
 }
 return {command,deploy,restore,load,unload,reset,advance,focus,resize,begin,move,end,accepts,present,cancelAim,
  onChange(fn){listener=fn},onImpact(fn){emit=fn},
  pickDart,fitCollar,restoreSkin,link:apparatusLink,contact:harness.contact,prepare:harness.begin,project:harness.project,
  get current(){return m},get loaded(){return !!m?.engaged},
  get active(){return busy()},get ready(){return harness.ready()},get dragging(){return !!drag},
  get moving(){return moving()}}
}

// Contact lives in the original material chart, so turning a support
// changes the exposed surface. Hits use the same pick mesh and saved
// marks as the tools and never need to change the equipped tool.
function apparatusImpact(T,patient,m,type,contact){
 if(!m?.engaged||m.release)return null
 const marks=[]
 const down=isDown()
 let harm=0,pain=0,shock=0,power=0,lethal=0
 const mark=(q,i)=>({...surfaceLayer(q),p:q.p,x:q.x,y:q.y,back:q.back,i,
  time:Date.now(),seed:Math.random()*100000})
 if(type==='blade'){
  if(m.key!=='guillotine'||!m.struck||m.gate!==1||!contact?.parts)return null
  for(const id of contact.parts){
   if(id===0){
    if(neckJoint.mark)continue
    const q={p:0,region:0,x:314,y:neckLine,skinZ:0,hair:false}
    const split=sawSite(q)
    if(!split?.neck)continue
    marks.push({...mark(q,7),...split,cut:true})
    lethal=fatalRequirement(split)
    harm+=30;pain+=54;shock+=16;power+=95
   }else if((id===1||id===2)&&m.cuffs[id]&&!rig[id].mark&&!rig[id].main.gone){
    const split=nextCut(id,joints[id][2],rig[id].main)
    if(!split)continue
    const q={p:id,region:id,x:split.x,y:split.y,hair:false}
    marks.push({...mark(q,7),...split,id,cut:true})
    m.cuffs[id]=false
    harm+=8;pain+=13;shock+=3;power+=17
   }
  }
  if(!marks.length)return null
 }else if(type==='dart'){
  if(m.key!=='wheel'||!contact)return null
  const q=contact
  if(!q.trace?.length)return null
  const entry={...mark(q,0),spatial:true,region:q.region,trace:q.trace}
  if(q.c?.nodes)entry.limits=[q.c.start,q.c.end]
  if(s.motion)openStroke(entry,performance.now())
  marks.push(entry)
  harm=q.hair||q.c?.free?0:12;pain=harm;shock=harm?4:0;power=harm?20:0
 }else if(type==='tension'){
  if(m.key!=='gallows'||down||!m.tension||neckJoint.mark)return null
  harm=6;pain=5;shock=1;power=9
 }else if(type==='heat'){
  if(m.key!=='spit'||down||!m.fire||!m.heat)return null
  harm=5;pain=6;shock=1;power=9
 }else if(type==='door'){
  if(m.key!=='maiden'||m.gate<.76)return null
  const {mesh}=patient
  mesh.updateWorldMatrix(true,false)
  const ray=new T.Raycaster(),hits=[]
  function cast(node,x,y,z,dy,dz,range,hood){
   ray.skipLocks=hood?patient.locks.field:null
   const r=ray.ray
   r.origin.set(x,y,z).applyMatrix4(node.matrixWorld)
   r.direction.set(0,dy,dz).transformDirection(node.matrixWorld)
   ray.far=range;hits.length=0
   mesh.raycast(ray,hits)
   if(!hits.length)return
   let h=hits[0]
   for(const other of hits)if(other.distance<h.distance)h=other
   if(h.distance>range)return
   const q=mesh.userData.pick(h)
   if(q.cap||q.c?.free||q.hair||!Number.isFinite(q.depthZ))return
   const entry=mark(q,0)
   entry.region=q.region;entry.spatial=true
   entry.trace=[[q.x,q.y,q.depthZ,.36+.42*footSoft(0,18,range-h.distance)]]
   marks.push(entry)
   return true
  }
  for(const p of m.contacts)if(!p.touched&&cast(p.leaf,p.x,p.y-2,p.z,-1,0,p.length-2,p.hood))p.touched=true
  harm=Math.min(48-m.doorCost,marks.length*7);m.doorCost+=harm
  pain=harm;shock=Math.ceil(harm*.34);power=harm*2
  if(!marks.length)return null
 }else return null
 for(const entry of marks){
  if(s.marks.length>=96){
   const i=s.marks.findIndex(o=>!o.cut&&!o.sutures?.length)
   if(i<0&&!entry.cut)continue
   if(i>=0)s.marks.splice(i,1)
  }
  s.marks.push(entry)
 }
 if(!down){
  s.pain=clamp(s.pain+pain,0,vitalCap('pain'))
  s.mind=clamp(s.mind-shock,0,vitalCap('mind'))
  chargeHealth(harm,lethal)
  // Latch only the terminal load event, never a collapse from a tool
  // or a body placed here afterwards. Slack alone keeps the loop on.
  if(type==='tension'&&!s.health)m.suspendedGaze=true
  power=Math.round(power*(1+.25*s.level))
  s.power+=power;s.total+=power;s.taps++
 }else power=0
 if(type==='blade')rebuildRig()
 return {type,marks,power,down,harm}
}
