// Material-grid simulation in the same world coordinates as the
// patient. The loose and worn states share positions, velocities and
// seams; picking up a dropped coat never replaces it with a rigid copy.
function coatCage(T,config){
 const V=T.Vector3,grid=[],panels=[],springs=[]
 function panel(part,w,h,wrap){
  const start=grid.length,stride=w+Number(!wrap)
  const p={part,start,w,h,wrap,stride,at(i,j){
   return start+clamp(j,0,h)*stride+(wrap?(i+w)%w:clamp(i,0,w))
  }}
  panels.push(p)
  for(let j=0;j<=h;j++)for(let i=0;i<stride;i++){
   const q=new V()
   q.k=grid.length;q.part=part;q.u=i/w;q.v=j/h
   q.prev=new V();q.prior=new V();q.ref=new V();q.last=new V();q.axis=new V();q.outward=new V()
   q.drag=0;q.mobility=1;q.free=0;q.floor=-Infinity
   q.drawn=q.packed=0
   grid.push(q)
  }
  p.end=grid.length
  return p
 }
 const front=panel(0,24,17,false)
 const arms=[panel(1,12,17,true),panel(2,12,17,true)]
 const cap=config.style==='knit'?null:panel(3,24,12,true)
 function stitch(k,l,weight,seam=0){
  springs.push({p:grid[k],q:grid[l],weight,len:0,rest:0,seam})
 }
 const bend=config.style==='shell'?.27:config.style==='bear'?.18:.13
 for(const p of panels)for(let j=0;j<=p.h;j++)for(let i=0;i<p.stride;i++){
  const k=p.at(i,j)
  if(i||p.wrap)stitch(k,p.at(i-1,j),.83)
  if(i>1||p.wrap)stitch(k,p.at(i-2,j),bend)
  if(j){
   stitch(k,p.at(i,j-1),.89)
   if(i||p.wrap)stitch(k,p.at(i-1,j-1),.33)
   if(i<p.w||p.wrap)stitch(k,p.at(i+1,j-1),.33)
  }
  if(j>1)stitch(k,p.at(i,j-2),bend)
 }
 // Join the unrolled shoulder, underarm and back to the upper sleeve.
 // The centre front is a seam only while its closures are fastened.
 for(const [i,arm] of arms.entries()){
  const side=i?1:-1,u=i?6:18
  for(let j=0;j<=3;j++)for(let k=-2;k<=2;k++)
   stitch(arm.at(side*k-3*side,j+2),front.at(u+side*k,1+j),.7,1)
 }
 if(cap)for(let k=-5;k<=5;k++)
  stitch(cap.at(k,7),front.at(12-k,1),.81,1)
 const first=config.style==='knit'?6:1
 for(let j=first;j<=front.h;j++)stitch(front.at(0,j),front.at(front.w,j),.98,2)
 const cross=new V(),down=new V()
 function normals(){
  for(const p of panels)for(let j=0;j<=p.h;j++){
   let k=p.at(0,j)
   for(let i=0;i<p.stride;i++,k++){
    const l=i?k-1:p.at(-1,j),r=i+1<p.stride?k+1:p.at(i+1,j)
    const n=grid[k].axis
    cross.subVectors(grid[r],grid[l])
    down.subVectors(grid[j<p.h?k+p.stride:k],grid[j?k-p.stride:k])
    n.crossVectors(cross,down)
    if(n.lengthSq()<1e-8)n.set(0,0,1)
    else n.normalize()
   }
  }
 }
 return {grid,front,arms,cap,panels,springs,normals}
}

// Sample the *currently drawn* bodice and skirt in the local frames
// of the garment rings. Darts, bows and lifted folds can reach farther
// than a fixed torso capsule. The sample table changes with topology,
// not with every breath. Released fragments never drive a worn layer.
function coatEase(T,patient,front,grid){
 const stride=front.stride,end=front.end
 const frame=Array.from({length:front.h+1},()=>({x:new T.Vector3(),y:new T.Vector3(),z:new T.Vector3(),center:new T.Vector3()}))
 const support=new Float32Array(end),offset=new Float32Array(end)
 let samples=[],topology=-1,version=-1,opening=-1
 function ring(j,p,x,y,z,u,width,front,back,angle){
  const f=frame[j]
  f.x.copy(x);f.y.copy(y);f.z.copy(z);f.center.copy(p)
  f.height=u;f.width=width;f.front=front;f.back=back;f.angle=angle
 }
 function resize(){
  const {surfaceIndex,mesh,sections}=patient
  const g=mesh.geometry,index=g.index.array,bind=g.attributes.bindPoint.array
  const region=sections.regionAt
  samples.length=0;topology=surfaceIndex.version
  // One stratified sample per small group of neighbouring cloth faces.
  // Use the live index to exclude covered blocks and alternate topologies.
  const stop=Math.min(g.drawRange.count,index.length)
  for(let j=0;j<stop;j+=41){
   const i=index[j],k=3*i,y=bind[k+1]
   if(region[i]===3&&y>107&&y<322)samples.push(k,Math.round((y-108)*.101))
  }
 }
 function apply(open){
  if(!patient||trunk.parts.length||trunk.upper.gone)return
  const pos=patient.mesh.geometry.attributes.position
  if(topology!==patient.surfaceIndex.version)resize()
  if(version!==pos.version||opening!==open){
   version=pos.version;opening=open
   offset.fill(0);support.fill(0)
   const P=pos.array
   for(let k=0;k<samples.length;k+=2){
    const j=samples[k],x=P[j],y=P[j+1],z=P[j+2]
    let row=clamp(samples[k+1],0,front.h),dy,dx,dz,f
    for(let n=0;n<3;n++){
     f=frame[row]
     dx=x-f.center.x;dy=y-f.center.y;dz=z-f.center.z
     const axis=f.y,along=dx*axis.x+dy*axis.y+dz*axis.z
     const next=row+(along>=0?1:-1)
     if(next<0||next>front.h||n===2||Math.abs(along)<.52*Math.abs(frame[next].height-f.height))break
     row=next
    }
    const X=dx*f.x.x+dy*f.x.y+dz*f.x.z,Z=dx*f.z.x+dy*f.z.y+dz*f.z.z
    const Y=dx*f.y.x+dy*f.y.y+dz*f.y.z
    if(Math.abs(Y)>14||row<1||Math.abs(X)>f.width+29||Math.abs(Z)>f.front+30)continue
    const polar=Math.atan2(X/f.width,Z/(Z>0?f.front:-f.back))
    const u=((polar<0?polar+2*Math.PI:polar)-f.angle)*front.w/(2*Math.PI-2*f.angle)
    if(u<-.55||u>front.w+.55)continue
    for(let i=Math.max(0,Math.floor(u));i<=Math.min(front.w,Math.ceil(u));i++){
     const m=row*stride+i,p=grid[m],r=p.ref,a=p.axis
     const d=(x-r.x)*a.x+(y-r.y)*a.y+(z-r.z)*a.z+4.45
     if(d>support[m])support[m]=Math.min(25,d)
    }
   }
   for(let j=1;j<=front.h;j++)for(let i=0;i<stride;i++){
    const k=stride*j+i
    let amount=0
    for(let r=Math.max(1,j-1);r<=Math.min(front.h,j+1);r++){
     const c=r*stride+i
     const closed=frame[r].angle<=.004
     const at=Math.max(support[c],i?support[c-1]*.74:closed?support[c+front.w]:0,
      i<front.w?support[c+1]*.74:closed?support[c-front.w]:0)
     amount=Math.max(amount,at*(r===j?1:.83))
    }
    offset[k]=amount
   }
  }
  for(let k=stride;k<end;k++)if(offset[k]>.01)grid[k].ref.addScaledVector(grid[k].axis,offset[k])
 }
 return {ring,apply,frame}
}

// Extend the sleeve along the wrist and the actual hand, including its
// rolled palm and curled fingers. A few longitudinal slices are enough
// to clear a projecting thumb without enlarging the whole forearm.
function coatHand(T,patient){
 const V=T.Vector3,samples=[[],[]],floor=new Float64Array(8)
 if(patient&&typeof scanRefinement!=='undefined'){
  const {handStart,handCount}=scanRefinement,ids=patient.sections.regionAt
  for(let k=handStart;k<handStart+handCount;k+=12){
   if(ids[k]===1||ids[k]===2)samples[ids[k]-1].push(3*k)
  }
 }
 function size(p,id,wrist,lower,hand,ratio,base){
  const axis=p.direction??=new V()
  if(hand){
   axis.set(hand.x-wrist.x,hand.y-wrist.y,nodeHeight(id,hand)-wrist.z)
   if(axis.lengthSq()<25)axis.copy(lower)
   else axis.normalize()
  }else axis.copy(lower)
  const pos=patient?.mesh.geometry.attributes.position.array
  let end=0
  floor.fill(0)
  if(ratio&&pos&&hand){
   for(const k of samples[id-1]){
    const x=pos[k]-wrist.x,y=pos[k+1]-wrist.y,z=pos[k+2]-wrist.z
    const d=x*axis.x+y*axis.y+z*axis.z,r=x*x+y*y+z*z
    if(d< -13||r>64*64)continue
    end=Math.max(end,d)
    const j=clamp(Math.floor(d/8),0,7)
    floor[j]=Math.max(floor[j],r-d*d)
   }
  }
  // Empty sleeves keep their material length and fall with the loose
  // arm guide. Never pick up geometry from a separated hand.
  p.reach=clamp(Math.max(48,end)+9-base,47,62)
  for(let i=0;i<floor.length;i++)floor[i]=Math.min(26,Math.sqrt(floor[i]))
 }
 function clearance(t){
  const f=clamp(t/8-.5,0,7),i=Math.floor(f)
  let r=0
  for(let j=Math.max(0,i-2);j<=Math.min(7,i+3);j++)
   r=Math.max(r,floor[j]-Math.max(0,Math.abs(j-f)-1.15)*3.9)
  return r
 }
 return {size,clearance}
}

// The seam is a strip of fixed material. Shorten its projected length by
// taking up slack, starting nearest the cuff. For each compressed span,
// its lost axial length sets the radial height of the next fold. The last
// span is the ribbed cuff, which is much stiffer than the sleeve above it.
function sleeveStrip(T,arm){
 const count=arm.h,rest=new Float64Array(count+1),rise=new Float64Array(count+1)
 const arc=new Float64Array(count+1),capacity=new Float64Array(count+1)
 const weight=new Float64Array(count+1),V=T.Vector3
 const path=arm.path={shoulder:new V(),elbow:new V(),wrist:new V(),arc,rise,rest}
 return function gather(b0,b1,b2,scale,roll){
  const upper=Math.max(1,b0.distanceTo(b1)),lower=Math.max(1,b1.distanceTo(b2))
  path.shoulder.copy(b0);path.elbow.copy(b1);path.wrist.copy(b2)
  path.upper=upper;path.lower=lower
  path.wristAt=upper+lower
  path.length=upper+lower*(.91*scale-.48)/.52
  path.high=upper*.59
  path.cuff=roll<.7?lerp(path.length,upper,roll/.7):lerp(upper,path.high,(roll-.7)/.3)
  if(roll<=0)return path
  for(let j=3;j<=count;j++){
   const at=((j-2)/(count-2)-.09)*scale
   rest[j]=at<.48?upper*at/.48:upper+lower*(at-.48)/.52
  }
  let room=0
  for(let j=4;j<=count;j++){
   const d=rest[j]-rest[j-1]
   // A double layer is stiffer near a bound seam. Alternate the
   // amount of space left at the fold, even when the sleeve is full.
   const seam=.067*Math.cos(1.42*j+.45)+.037*Math.sin(.84*j)
   capacity[j]=Math.max(0,d*(j===count?.37:j===count-1?.66:lerp(.55,.797,roll)+seam))
   // The slack propagates up the arm. Keep a clear first shoulder row.
   const v=(j-4)/(count-4)
   weight[j]=capacity[j]*(.065+v*v*(.36+.64*v))
   room+=capacity[j]
  }
  const draw=Math.min(room,path.length-path.cuff)
  let left=draw
  // A saturated span stops contributing. The remaining spans share
  // the load, without bisection, tolerances or frame-rate dependence.
  for(let pass=0;pass<count;pass++){
   let total=0
   for(let j=4;j<=count;j++)total+=weight[j]
   if(!total)break
   let more=false
   const amount=left/total
   for(let j=4;j<=count;j++)if(weight[j]){
    const requested=amount*weight[j]
    if(requested>capacity[j]){
     arc[j]=capacity[j];left-=capacity[j];weight[j]=0;more=true
    }else arc[j]=requested
   }
   if(!more)break
  }
  arc[3]=rest[3];rise[3]=0
  for(let j=4;j<=count;j++){
   const d=rest[j]-rest[j-1],projected=d-arc[j]
   rise[j]=Math.sqrt(Math.max(0,(d-projected)*(d+projected)))
   arc[j]=arc[j-1]+projected
  }
  return path
 }
}


// Only a soft mattress yields under an already compressed stack of
// layers. Leave clearance behind the inner garment at the same contact.
function clothIndent(p){
 return p.outward&&p.part===0?3.65*footSoft(-.15,-.7,p.outward.z):0
}
function zipStation(open){return .082+.864*open}
function closureSpread(open,v){
 // The tapes diverge above the slider and meet at the teeth below it.
 const top=zipStation(open)
 const mouth=footSoft(0,.23,open)*footSoft(top+.012,top-.27,v)
 return mouth+(1-mouth)*footSoft(.94,1,open)
}
// Rings share a single armhole with the coat. Past the seam each
// cross section has its own compressible padding. Fit the whole sleeve
// against the other sleeve and the changing shape of the torso before
// solving the springs. Contact surfaces follow the bones in world space.
function coatLayers(T,cage,frames){
 const {arms,grid}=cage
 const V=T.Vector3,normal=new V(),delta=new V()
 for(const a of arms){
  a.rings=Array.from({length:a.h+1},(_,j)=>({
   at:a.at(0,j),center:new V(),tangent:new V(),arm:a,planes:[],used:0
  }))
 }
 function section(arm,j,o,d,at,r){
  const ring=arm.rings[j]
  ring.center.copy(o);ring.tangent.copy(d)
  ring.used=0;ring.r=r
  ring.yoke=footSoft(.075,.37,at)
  ring.atArm=at
  ring.width=lerp(11.2,7.3,footSoft(.36,1,at))
 }
 // A plane is shared by all the points on the facing arc. Clipping
 // each point to a separate sphere forms spikes at a crossed wrist.
 function plane(f,n,d,weight){
  const a=f.planes[f.used++]??={axis:new V()}
  a.axis.copy(n);a.offset=n.dot(f.center)-d;a.weight=weight
 }
 function separate(a,b){
  const d2=a.center.distanceToSquared(b.center),range=a.r+b.r+6
  if(d2>=range*range||d2<.0001)return
  const d=Math.sqrt(d2)
  normal.subVectors(a.center,b.center).multiplyScalar(1/d)
  // Share the clearance in proportion to the supported arm tissue,
  // leaving the thicker padding on the outside of the bend.
  const mid=d*a.width/(a.width+b.width)
  const gap=Math.min(1.86,.083*d)
  plane(a,normal,mid-gap,1)
  plane(b,normal.negate(),d-mid-gap,1)
 }
 function torso(f){
  if(!f.yoke||trunk.parts.length||trunk.upper.gone)return
  const p=f.center
  // Find the transverse plane of the nearest spine ring. This does
  // not depend on a lying, seated, or standing orientation.
  let best=Infinity,row=0
  for(let j=0;j<frames.length;j++){
   const m=frames[j]
   const q=Math.abs(delta.subVectors(p,m.center).dot(m.y))
   if(q<best){row=j;best=q}
  }
  if(best>22)return
  const m=frames[row]
  delta.subVectors(p,m.center)
  const x=delta.dot(m.x),z=delta.dot(m.z)
  const w=m.width,h=z>0?m.front:-m.back
  const r=x*x/(w*w)+z*z/(h*h)
  if(r<.04||r>5.4)return
  normal.copy(m.x).multiplyScalar(x/(w*w)).addScaledVector(m.z,z/(h*h)).normalize()
  const distance=normal.dot(delta)*(1-1/Math.sqrt(r))
  if(distance>=f.r+3)return
  const room=Math.max(f.width*.78,distance+.45)
  plane(f,normal,room,f.yoke*footSoft(22,5,best))
 }
 function project(p,fit=false){
  const ring=p.ring
  if(!ring||!ring.used)return
  const at=fit?p.ref:p
  for(let j=0;j<ring.used;j++){
   const plane=ring.planes[j],n=plane.axis
   const d=plane.offset-at.dot(n)
   if(d<=0)continue
   if(fit)at.addScaledVector(n,plane.weight*d)
   else{
    // Preserve a gradually sewn armpit while limiting any *new*
    // intrusion caused by a transverse pull across the body.
    const rest=Math.max(0,plane.offset-p.ref.dot(n))
    if(d>rest)at.addScaledVector(n,(d-rest)*plane.weight)
   }
  }
 }
 function fit(){
  for(const arm of arms)for(const f of arm.rings)torso(f)
  for(const a of arms[0].rings)for(const b of arms[1].rings)separate(a,b)
  for(const arm of arms)for(const f of arm.rings){
   for(let i=0;i<arm.w;i++){
    const p=grid[f.at+i]
    p.ring=f
    project(p,true)
   }
  }
 }
 cage.separate=project
 return {section,fit}
}

function coatForm(T,config,cage,patient){
 const {grid,front,arms,cap,springs}=cage
 const {cos,sin,sqrt,PI}=Math,tau=PI*2,V=T.Vector3,soft=footSoft
 const knit=config.style==='knit',fur=config.style==='bear'
 const padding=fur?3.45:knit?0:1.8
 const ease=coatEase(T,patient,front,grid),hand=coatHand(T,patient)
 const layers=coatLayers(T,cage,ease.frame)
 const bendAxis=new V(),handTurn=new T.Quaternion(),gathers=arms.map(p=>sleeveStrip(T,p))
 // Horizontal sections of the pattern at collar, yoke, armholes,
 // waist and hip. Offsets are eased further over thick underlayers.
 // Each row gives the height, half width, front, and back of a form.
 const cut=[
  [104,23,16,-16],[108,43,25,-22],[117,53,34,-26.2],[128,53,40,-27.4],
  [139,51,45,-27.7],[150,49,46,-27.7],[160,48,46,-26.3],[170,47,43,-24.7],
  [180,46.5,39,-24],[190,47,36,-24],[200,47.5,34.8,-25.3],[210,48,34.7,-26.1],
  [220,50,35.5,-28.3],[230,53,37.5,-30.4],[240,56,39.9,-31.6],
  [250,58,41.2,-32.3],[257,58.2,42.7,-32.6],[265,59,43.6,-33]]
 const p0=new V(),p1=new V(),p2=new V(),b0=new V(),b1=new V(),b2=new V()
 const axis=new V(),across=new V(),out=new V(),sideAxis=new V(),downAxis=new V()
 const upper=new V(),lower=new V(),spin=new T.Quaternion()
 const X=new V(),Y=new V(),Z=new V(),delta=new V()
 // Sample the deformed centreline and its axes once per ring. Axes
 // rotate with the local spine curvature, also lying on either side.
 function frame(y){
  bodyPoint(p0,trunk.upper,314,y,0)
  bodyVector(X,trunk.upper,1,0,0,false,y)
  bodyVector(Y,trunk.upper,0,1,0,false,y)
  bodyVector(Z,trunk.upper,0,0,1,false,y)
 }
 function guide(d,center,r,x,z,normal){
  d.ref.copy(center).addScaledVector(across,x*r).addScaledVector(out,z*r)
  d.axis.copy(across).multiplyScalar(x).addScaledVector(out,z)
  if(normal)d.axis.addScaledVector(axis,normal)
  d.axis.normalize()
 }
 function shell(open,fit){
  const main=fit.outerTop,tie=main==='sailor',structured=main==='tunic'||main==='ribbon'||main==='storm'
  const skirt=fit.outerBottom==='sailor'||fit.outerBottom==='indigo'
  const extend=knit?0:fur?6:23
  for(let j=0;j<=front.h;j++){
   const t=j/front.h,row=cut[j],long=soft(.51,1,t),y=row[0]+long*extend
   frame(y)
   const hip=soft(.61,1,t)*(skirt?5:1)
   const w=row[1]+padding+hip+long*extend*.255
   const extra=tie?soft(132,172,y)*soft(233,201,y)*11.4:structured?2.62:0
   const f=row[2]+padding+extra+long*(skirt?3:0)+long*extend*.16
   const b=row[3]-padding*.81
   const neckline=knit?21*Math.max(0,1-t/.358):3.44*soft(.117,0,t)
   const lapel=knit?1.06:.51
   const spread=knit?open:closureSpread(open,t)
   const opening=lerp(neckline-lapel,Math.max(neckline,8+12*t+1.34*sin(8*t)),spread)
   const angle=Math.asin(clamp(opening/w,-.92,.92))
   ease.ring(j,p0,X,Y,Z,y,w,f,b,angle)
   for(let i=0;i<=front.w;i++){
    const q=grid[front.at(i,j)],u=q.u
    const theta=angle+u*(tau-2*angle)
    const sx=sin(theta),sz=cos(theta),ax=Math.abs(sx)
    // Front princess seams have more volume than the centre back.
    const x=sx*w,z=(sz>0?f:b*-1)*sz*(1+.19*sx*sx)
    const slope=soft(.28,0,t)
    const dy=slope*((1-ax)*Math.max(0,sz)*(knit?3:6.8)+ax*2.11)+(u===1?-.17:0)
     +soft(.77,1,t)*(2.2*sin(6*theta+.58)+1.04*sin(3*theta)+(knit?0:4.6*(1-sz)))
    const lip=(u===0?1:u===1?-1:0)*(.64-spread*.39)
    q.ref.copy(p0).addScaledVector(X,x).addScaledVector(Z,z+lip).addScaledVector(Y,dy)
    q.axis.copy(X).multiplyScalar(sx*.8).addScaledVector(Z,sz).addScaledVector(Y,-.48*slope).normalize()
    const float=soft(.14,1,t)+spread*soft(.12,0,Math.min(u,1-u))*.41
    q.free=1.09+float*(knit?6.33:fur?4.29:8.3)
    q.mobility=lerp(.34,1,Math.min(1,.27+float))
   }
  }
 }
 function xyz(out,id,n){out.set(n.x,n.y,nodeHeight(id,n))}
 function sleeve(p,id,fit,ratio){
  const sgn=id===1?-1:1,nodes=rig[id].main.nodes
  const cut=rig[id].mark,limit=cut?clamp((cut.y-128)/135,0,1):1
  const broad=fit.outerTop==='ribbon'||fit.outerTop==='storm'
  frame(126)
  b0.copy(p0).addScaledVector(X,43.3*sgn).addScaledVector(Z,-3)
  if(nodes[0]&&limit>.025)xyz(b0,id,nodes[0])
  if(nodes[1]&&limit>.028)xyz(b1,id,nodes[1])
  else b1.copy(b0)
  if(limit<.48)b1.addScaledVector(Y,(.48-limit)*87).addScaledVector(X,sgn*8*(1-limit)).addScaledVector(delta.set(0,0,-1),(.48-limit)*92)
  if(nodes[2]&&limit>.48)xyz(b2,id,nodes[2])
  else b2.copy(b1)
  if(limit<1){
   b2.addScaledVector(Y,Math.min(.52,1-limit)*54)
   b2.z-=Math.min(.52,1-limit)*108
  }
  upper.subVectors(b1,b0).normalize()
  lower.subVectors(b2,b1).normalize()
  if(upper.lengthSq()<.1)upper.copy(Y)
  if(lower.lengthSq()<.1)lower.copy(upper)
  const forearm=Math.max(1,b2.distanceTo(b1))
  const scale=knit?1.137:fur?1.146:1.128
  const plain=forearm*(.91*scale-1)/.52
  const roll=p.rolled=Math.max(0,-ratio)
  ratio=Math.max(0,ratio)
  const path=gathers[id-1](b0,b1,b2,scale,roll)
  hand.size(p,id,b2,lower,!cut?nodes[3]:null,ratio,plain)
  const extra=ratio*p.reach
  const bend=16*soft(0,.42,ratio)
  const flex=delta.subVectors(lower,upper)
  const axial=roll>0?p.axial??=new Float64Array(p.w):null
  if(axial)axial.fill(0)
  // Minimum-rotation transport around the elbow keeps the underarm
  // seam on the same side through pronation and deep flexion.
  spin.setFromUnitVectors(Y,upper)
  sideAxis.copy(X).applyQuaternion(spin)
  downAxis.crossVectors(sideAxis,upper).normalize()
  for(let j=0;j<=p.h;j++){
   const v=Math.max(0,(j-2)/(p.h-2))
   const easing=soft(.34,.96,v)
   let at=(v-.09)*scale+extra*easing*.52/forearm
   let fold=0,packing=0
   if(roll>0&&j>=4){
    const s=path.arc[j]
    at=s<path.upper?.48*s/path.upper:.48+.52*(s-path.upper)/forearm
    fold=j<p.h?.5*(path.rise[j]+path.rise[j+1]):0
    packing=soft(.05,8.8,fold)
   }
   const turn=soft(.296,.677,at)
   axis.lerpVectors(upper,lower,turn)
   if(axis.lengthSq()<.003)axis.copy(turn<.5?upper:lower)
   axis.normalize()
   spin.setFromUnitVectors(upper,axis)
   across.copy(sideAxis).applyQuaternion(spin);out.copy(downAxis).applyQuaternion(spin)
   if(at<.48)p1.lerpVectors(b0,b1,at/.48)
   else p1.lerpVectors(b1,b2,(at-.48)/.52)
   // Integrate a rounded wrist turn instead of projecting a long
   // straight cylinder through a bent or sideways hand. Transport the
   // cross section to preserve the seam when crossing the wrist.
   const past=(at-1)*forearm/.52
   if(bend>0&&past> -bend){
    const k=past>=bend?past:(past+bend)**2/(4*bend)
    p1.addScaledVector(lower,-k).addScaledVector(p.direction,k)
    const t=clamp(.5+.5*past/bend,0,1)
    bendAxis.lerpVectors(lower,p.direction,t)
    if(bendAxis.lengthSq()<.003)bendAxis.copy(t<.5?lower:p.direction)
    handTurn.setFromUnitVectors(lower,bendAxis.normalize())
    across.applyQuaternion(handTurn);out.applyQuaternion(handTurn)
    axis.copy(bendAxis)
   }
   const round=soft(.39,.479,at)*soft(.59,.479,at)
   p1.addScaledVector(upper,-3.27*round).addScaledVector(lower,3.27*round)
   if(v<.18)p1.addScaledVector(X,-sgn*6.5*soft(.18,0,v))
   if(j<2)p1.addScaledVector(upper,j?-3.31:-5.12).addScaledVector(X,-sgn*(j?4.3:8.4))
   const cap=1-soft(0,.12,v)
   const puff=soft(.38,.76,v)*soft(.905,.814,v)
   const cuff=soft(.804,.91,v)
   const release=ratio*soft(.21,.74,v)
   let r=lerp(23.3+padding+.76*(broad?3:0),16.9+padding*.84,v)
    +puff*(fur?2.8:knit?4.15:3.14)*(1-.84*release)-cuff*(knit?5.92:5.1)-cap*5.6+3.16*soft(.24,0,v)
   const bridge=soft(-18,7,past)*soft(0,.21,ratio)
   if(bridge>0){
    const clear=hand.clearance(past)+4.9+padding*.53
    const full=Math.max(clear,16.2+padding*.63-3.6*soft(43,58,past))
    r=lerp(r,Math.max(r,full),bridge)
   }
   // Feed the strip up from the cuff in pairs of crests and valleys.
   // Their oblique paths and the load of the fabric vary around a ring.
   // Preserve the mouth of the sleeve when it reaches the upper arm.
   const liveRadius=lerp(17.25,11.8,soft(.29,1,at))+padding*.82
   const worn=soft(.02,.54,roll)
   const bunch=packing*Math.min(1,roll*7)
   const tall=(j&1)===0&&j<16
   if(roll>0)r=lerp(r,Math.max(liveRadius+.78,r-4.8*puff),worn)
   layers.section(p,j,p1,axis,at,r+2.1+1.43*fold)
   for(let i=0;i<p.w;i++){
    const a=grid[p.at(i,j)],u=a.u*tau
    const x=sin(u),z=cos(u)
    a.packed=bunch
    a.drawn=release+.86*bunch
    const ripples=(sin(5*u+v*2)*.56+cos(3*u+v*11)*.51)*(1-.8*release-.69*bunch)
    let crest=0,bias=0
    if(fold>.001){
     const sag=-(x*across.z+z*out.z)
     const turn=sgn*u+.28*j
     const w=sin(turn*2+.38*j)+.44*cos(3*turn-.34*j)
     const valley=.5+.5*cos(1.64*j+sgn*u*2+.44*sin(3*u))
     const arc=path.arc[j],span=path.cuff
     const loose=Math.min(4.6,Math.max(0,(span-arc)*.4),Math.max(0,arc*.44))
     const loft=fur?1.13:knit?1.09:1.05
     const shoulder=soft(3,6,j),cuff=soft(17,14,j)
     // Let the ridges fan out around the elbow. The material that
     // bears against the arm tucks in. Broad waves travel diagonally
     // round the sleeve without reversing the order of adjacent rows.
     const wave=.5+.5*sin(2.3*j+sgn*u+.72*cos(2*u))
     const under=soft(4,8,j)*Math.min(1,roll*2)
     const around=sgn*u
     const hinge=soft(.29,0,Math.abs(at-.48))
     const inside=hinge*clamp((x*across.dot(flex)+z*out.dot(flex))*.77,-1,1)
     // Both sides share the material length. A crease leans toward
     // the heavier side and tucks against the inside of the elbow.
     // Neighbouring crests taper into each other across the seam.
     const diagonal=sin(1.18*j+around+.64*sin(2*around+.57*j))
     const high=.99-.23*valley+.14*w+.11*sag+.14*wave+.205*diagonal-.21*inside
     const low=lerp(.06+.082*valley,-.16+.13*wave,under)+.06*inside
     crest=fold*loft*(tall?Math.min(1.37,high):low)*(.85+.15*shoulder)*cuff
     const tilt=loose*(.83*sin(around+v*4.85)+.52*cos(2*u-3.28*v)+.52*sag-.42*inside)
     const drift=fold*(.22*cos(1.05*j+around+.27*w)+.038*w-.131*axis.z)
     const pitch=arc-path.arc[j-1]
     const aim=(tilt+drift)*bunch*shoulder*cuff
     const room=Math.max(0,(span-arc)*.65)
     // Limit the change of axial offset along each material rib to
     // preserve row order without pinning the crests to rigid rings.
     bias=axial[i]=clamp(aim,Math.max(-room,axial[i]-.71*pitch),Math.min(room,axial[i]+.87*pitch))
    }
    guide(a,p1,j<2?(j?13.8+ripples:.32):r+ripples+crest,x,z,-cap)
    if(bias)a.ref.addScaledVector(axis,bias)
    a.free=(1.57+puff*3)*(1-.68*bunch)+(v>limit?8.7:.86)
    a.mobility=v<.132?.47:.8-.17*bunch
   }
  }
 }
 function hood(head,up){
  for(let j=0;j<=cap.h;j++){
   const v=j/cap.h,curve=v*PI*.807+.597
   const taper=Math.max(.018,sin(curve)),rim=soft(.275,0,v)
   frame(99+v*63)
   for(let i=0;i<cap.w;i++){
    const a=grid[cap.at(i,j)],theta=tau*a.u
    const sx=sin(theta),cy=cos(theta),under=soft(.23,1,cy)
    const arch=soft(-.38,-1,cy),gusset=soft(.07,.73,cy)
    const gather=(.7*cos(theta*8+.27)+1.12*cos(theta*5-1.2)+.6*sin(theta*14-4*v))*(.34+.75*rim+.43*gusset)
    const rx=(54.8+padding)*taper+rim*5.28
    const ry=(60.4+padding)*taper+rim*10.2
    const x=sx*(rx*(1+.092*cy*cy)+gather+gusset*(1-rim)*6)
    const y=cy*(ry*(1+.163*sx*sx)+gather)-3.72+rim*(under*10-arch*1.42)+gusset*4.18
    const z=(v>.6?52.1:56.25)*cos(curve)+rim*((fur?2.67:7.86)+arch*(fur?3.4:8.69)-under*16.7-Math.abs(sx)*3.4)
     -4.65*gusset*soft(.4,.61,v)*soft(1,.74,v)+gather*.82*soft(1,.7,v)
    // Resting hood lies in folds down the back. When up the upper
    // crown follows the skull and the lower gusset stays on the yoke.
    const half=45+sin(v*PI)*7,wide=sqrt(1-v*v*.999)
    a.ref.copy(p0).addScaledVector(X,sx*half*wide)
     .addScaledVector(Y,9*cy*wide+3*cos(theta*3)+gather).addScaledVector(Z,-28.8+10.4*cy*wide+3.9*sin(v*10)+gather)
    if(up>.0001){
     placeHeadPoint(p1,head,x,y,z)
     const seam=under*soft(.08,.54,v)*soft(.97,.65,v)
     if(seam){
      bodyPoint(p2,trunk.upper,314+sx*44,111.6+v*8,16-46*v)
      p1.lerp(p2,seam*.86)
     }
     a.ref.lerp(p1,up)
    }
    a.axis.copy(Z).multiplyScalar(cy).addScaledVector(X,sx)
    if(up>.001){
     placeHeadPoint(delta,head,sx*taper,cy*taper,cos(curve))
     delta.x-=head.x;delta.y-=head.y;delta.z-=head.z
     a.axis.lerp(delta,up).normalize()
    }
    a.free=lerp(6.5,2.56,up)+rim*.89
    a.mobility=.77
   }
  }
 }
 let previousClosure=0
 function fit(open,up,first=false,cuffs=config.cuffs||[0,0]){
  const dress=dressFit(s.outfit)
  cage.open=open
  shell(open,dress)
  ease.apply(open)
  sleeve(arms[0],1,dress,cuffs[0]*.01);sleeve(arms[1],2,dress,cuffs[1]*.01)
  if(cap)hood(headPose(),neckJoint.mark?0:up)
  layers.fit()
  let shift=0
  for(const p of grid){
   // Shading normals change as the cloth is pulled. The inside of a
   // garment remains on the same side of its posed support surface.
   p.outward.copy(p.axis)
   if(p.ref.z<5&&!belowBed(p.ref.x,p.ref.y,p.ref.z)){
    const floor=footBed(p.ref.x,p.ref.y)+.72-clothIndent(p)
    const gap=p.ref.z-floor
    if(gap<2)p.ref.z=floor+(gap<=-2?0:(gap+2)**2*.125)
   }
   p.ref.z=Math.max(wardFloorZ+.73,p.ref.z)
   if(first){
    p.prev.copy(p.ref);p.copy(p.ref);p.last.copy(p.ref)
   }else shift=Math.max(shift,p.ref.distanceToSquared(p.last))
  }
  // Derive warp and weft lengths before applying the mouse. Pulling
  // the lapel cannot gradually teach the coat a stretched rest shape.
  if(first||shift>.0001||previousClosure!==open){
   for(const e of springs){
    const d=e.p.ref.distanceTo(e.q.ref)
    if(first)e.rest=Math.max(.6,d)
    const folded=e.p.packed>.01||e.q.packed>.01
    e.len=e.seam||folded?d:clamp(d,e.rest*.38,e.rest*1.76)
    e.active=e.seam!==2||(knit?open<.13:open<.99&&e.p.v>=zipStation(open)-.014)
   }
   previousClosure=open
  }
  return shift
 }
 return fit
}

// Share the room's oriented boxes, cylinders, curved rails and the
// moving limb capsules. Collision chunks follow the cloth, not the
// prop's small pick-up handle. Only test shapes touched by a swept row.
function coatWorld(grid,style){
 const radius=style==='bear'?1.68:style==='knit'?1.3:1.12
 const a={x:0,y:0,z:0,k:0},b={x:0,y:0,z:0,k:1}
 const probe={a,b,x:0,y:0,z:0,l2:0,r:radius,g:{c:{id:1}}}
 const hit={depth:0},room=[],rows=[],box={},observed=[]
 const stats={contacts:0,sweeps:0,tests:0}
 let revision=-1,stamp=-1,active=false
 for(let i=0;i<grid.length;){
  const first=i,part=grid[i].part
  while(i<grid.length&&grid[i].part===part&&i-first<12)i++
  rows.push({first,end:i,part})
 }
 function matches(g,B){
  return g.x0<=B.x1&&g.x1>=B.x0&&g.y0<=B.y1&&g.y1>=B.y0&&g.z0<=B.z1&&g.z1>=B.z0
 }
 function bounds(){
  let X=Infinity,Y=X,Z=X,R=-X,S=R,U=R
  for(let k=0;k<rows.length;k++){
   const row=rows[k]
   let x=Infinity,y=x,z=x,r=-x,s=r,u=r
   for(let i=row.first;i<row.end;i++){
    const p=grid[i],q=p.prev
    x=Math.min(x,p.x,q.x);y=Math.min(y,p.y,q.y);z=Math.min(z,p.z,q.z)
    r=Math.max(r,p.x,q.x);s=Math.max(s,p.y,q.y);u=Math.max(u,p.z,q.z)
   }
   const gap=radius+1.5
   row.x0=x-gap;row.x1=r+gap;row.y0=y-gap;row.y1=s+gap;row.z0=z-gap;row.z1=u+gap
   X=Math.min(X,x);Y=Math.min(Y,y);Z=Math.min(Z,z)
   R=Math.max(R,r);S=Math.max(S,s);U=Math.max(U,u)
  }
  box.x0=X-4;box.y0=Y-4;box.z0=Z-4
  box.x1=R+4;box.y1=S+4;box.z1=U+4
 }
 function sample(pair,shape,x,y,z){
  a.x=x;a.y=y;a.z=z
  probe.x=probe.y=probe.z=probe.l2=hit.depth=0
  pair(probe,shape,hit)
  return hit.depth
 }
 // Resolve the first surface reached, independent of the order of
 // the rail segments, pads and moving objects in the scene. A later
 // segment must not deflect a sleeve that never reached it.
 const candidates=[],first={time:1}
 function sweep(p,fc,loose){
  const q=p.prev,dx=p.x-q.x,dy=p.y-q.y,dz=p.z-q.z
  const d2=dx*dx+dy*dy+dz*dz
  // Short displacements cannot cross a full contact diameter. Resolve
  // them at the endpoint and avoid re-injecting static spring tension.
  if(d2<=4*radius*radius)return
  const x0=Math.min(q.x,p.x)-radius,x1=Math.max(q.x,p.x)+radius
  const y0=Math.min(q.y,p.y)-radius,y1=Math.max(q.y,p.y)+radius
  const z0=Math.min(q.z,p.z)-radius,z1=Math.max(q.z,p.z)+radius
  first.time=1
  for(let i=0;i<candidates.length;i++){
   const v=candidates[i]
   if(x0>v.x1||x1<v.x0||y0>v.y1||y1<v.y0||z0>v.z1||z1<v.z0)continue
   const body=!!v.g?.spans,pair=body?closestContact:fc.pair
   stats.tests++
   if(sample(pair,v,p.x,p.y,p.z)>0&&dx*hit.x+dy*hit.y+dz*hit.z<0)continue
   a.x=q.x;a.y=q.y;a.z=q.z;b.x=p.x;b.y=p.y;b.z=p.z
   probe.x=dx;probe.y=dy;probe.z=dz;probe.l2=d2;hit.depth=0
   pair(probe,v,hit)
   if(hit.depth<=0||hit.k<.00001)continue
   let lo=0,hi=hit.k
   const overlap=sample(pair,v,q.x,q.y,q.z)
   if(overlap>.001)continue
   for(let j=0;j<9;j++){
    const t=(lo+hi)*.5
    if(sample(pair,v,q.x+dx*t,q.y+dy*t,q.z+dz*t))hi=t
    else lo=t
    if(lo>=first.time)break
   }
   if(hi>=first.time)continue
   const d=sample(pair,v,q.x+dx*hi,q.y+dy*hi,q.z+dz*hi)
   const along=dx*hit.x+dy*hit.y+dz*hit.z
   if(d<=0||along>=0)continue
   first.time=hi;first.depth=d-(1-hi)*along;first.body=body
   first.x=hit.x;first.y=hit.y;first.z=hit.z
  }
  if(first.time<1){
   project(p,first,loose,first.body)
   stats.sweeps++
  }
 }
 function project(p,contact,loose,body){
  let depth=contact.depth
  if(depth<.0001)return
  const {x,y,z}=contact,q=p.prev
  if(!loose&&body){
   const n=p.outward,dot=x*n.x+y*n.y+z*n.z
   // Facing fabrics share pressure. A limb above a coat cannot
   // push a lapel through its own underlying shirt or the torso.
   if(dot<0){
    const gap=(p.x-p.ref.x)*n.x+(p.y-p.ref.y)*n.y+(p.z-p.ref.z)*n.z+(p.ring?2.2:1.27)
    depth=Math.min(depth,Math.max(0,gap/-dot))
    if(depth<.0001)return
   }
  }
  p.x+=depth*x;p.y+=depth*y;p.z+=depth*z
  const normal=(p.x-q.x)*x+(p.y-q.y)*y+(p.z-q.z)*z
  const f=loose?.26:.16
  q.x+=f*(p.x-q.x)+(1-f)*normal*x
  q.y+=f*(p.y-q.y)+(1-f)*normal*y
  q.z+=f*(p.z-q.z)+(1-f)*normal*z
  stats.contacts++
 }
 function include(g){
  return !g.off&&g.kind!=='coat'&&g.group?.visible!==false&&matches(g,box)&&
   (g.tag!=='frame'||box.z0< -54)
 }
 function solve(loose,handle){
  stats.contacts=stats.sweeps=stats.tests=0
  const fc=simulation.fixtures
  if(!fc?.pair)return
  bounds()
  room.length=0
  for(const g of fc.parts)if(include(g))room.push(g)
  for(const g of simulation.groups||[]){
   if(g.off||!g.spans||!matches(g,box)||g.tag!=='limb'&&g.tag!=='head')continue
   // The fitted sleeve and shoulder yoke already model both its own
   // arm and the opposite sleeve. Keep exposed arms and hands solid.
   room.push(g)
  }
  if(!room.length)return
  for(let k=0;k<rows.length;k++){
   const row=rows[k]
   candidates.length=0
   for(let j=0;j<room.length;j++){
    const g=room[j]
    if(!matches(g,row))continue
    const body=!!g.spans
    if(body&&!loose){
     if(g.tag==='head'&&row.part===3&&!neckJoint.mark)continue
     if(g.c&&!g.c.free&&row.part===g.c.id)continue
     // The upper arm shares a sewn armhole with the front. Its
     // interior is not a separate solid that can push a seam inside out.
     if(g.c?.id<3&&!g.c.free&&!g.i&&!row.part)continue
    }
    const list=body?g.spans:g.volumes
    for(let m=0;m<list.length;m++){
     const v=list[m]
     if(body&&(!v.r||!v.g)||!matches(v,row)||g.tag==='frame'&&v.z1> -40)continue
     candidates.push(v)
    }
   }
   if(!candidates.length)continue
   for(let i=row.first;i<row.end;i++){
    const p=grid[i]
    if(loose&&p===handle)continue
    sweep(p,fc,loose)
    for(let m=0;m<candidates.length;m++){
     const v=candidates[m]
     if(p.x>v.x1+radius||p.x<v.x0-radius||p.y>v.y1+radius||p.y<v.y0-radius||p.z>v.z1+radius||p.z<v.z0-radius)continue
     stats.tests++
     const body=!!v.g?.spans
     if(sample(body?closestContact:fc.pair,v,p.x,p.y,p.z))project(p,hit,loose,body)
    }
   }
  }
 }
 // Only examine moving props inside the sleeping coat's bounds. A
 // distant glass or another loose coat must not wake the whole rack.
 function snapshot(){
  bounds()
  const fc=simulation.fixtures
  revision=fc?.revision;stamp=simulation.props?.revision
  let i=0
  for(const g of fc?.parts||[])if(g.mobile&&include(g)){
   const q=observed[i++]??={}
   q.g=g;q.x=g.x0;q.y=g.y0;q.z=g.z0;q.r=g.x1;q.s=g.y1;q.u=g.z1
   if(g.q){q.a=g.q.x;q.b=g.q.y;q.c=g.q.z;q.d=g.q.w}
  }
  observed.length=i
  active=true
 }
 function changed(){
  if(!active)return false
  const fc=simulation.fixtures
  if(revision!==fc?.revision)return true
  const rev=simulation.props?.revision
  if(stamp===rev)return false
  stamp=rev
  let count=0
  for(const g of fc?.parts||[])if(g.mobile&&include(g)){
   const r=observed[count++]
   if(!r||g!==r.g||Math.max(Math.abs(g.x0-r.x),Math.abs(g.y0-r.y),Math.abs(g.z0-r.z),
      Math.abs(g.x1-r.r),Math.abs(g.y1-r.s),Math.abs(g.z1-r.u))>.37||
     g.q&&Math.abs(g.q.x*r.a+g.q.y*r.b+g.q.z*r.c+g.q.w*r.d)<.9999)return true
  }
  return count!==observed.length
 }
 return {solve,snapshot,changed,stats}
}

// A loose sleeve can rest on a different object from its grab point.
// Cull by the garment bounds, then find the top of each intersected
// capsule. Points already under a limb remain free to slip underneath.
function coatSupports(grid){
 const near=[],loaded=new Set(),watch=[]
 let count=0,revision=-1,high=false
 function begin(){
  near.length=0;loaded.clear();high=false
  let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity
  for(const p of grid){
   x0=Math.min(x0,p.x);y0=Math.min(y0,p.y);z0=Math.min(z0,p.z)
   x1=Math.max(x1,p.x);y1=Math.max(y1,p.y);z1=Math.max(z1,p.z)
  }
  for(const g of simulation.groups||[]){
   if(g.off||g.x0>x1+23||g.x1<x0-23||g.y0>y1+23||g.y1<y0-23||g.z0>z1+23||g.z1<z0-23)continue
   near.push(g)
  }
 }
 function height(p,base){
  const {x,y}=p,top=Math.max(p.z,p.prev.z)+4
  let floor=base<=p.prev.z+4?base:wardFloorZ,contact=null
  for(const g of near){
   if(x<g.x0-1||x>g.x1+1||y<g.y0-1||y>g.y1+1||floor>=g.z1+1||top<g.z0)continue
   if(simulation.skin&&(g.tag==='trunk'||g.tag==='skirt')){
    const z=simulation.skin.pad(x,y,top,.96)
    if(z>floor&&z<=top){floor=z;contact=g}
    continue
   }
   for(const v of g.spans){
    if(!v.r||v.z1+1<=floor||v.z0>top||x<v.x0-1||x>v.x1+1||y<v.y0-1||y>v.y1+1)continue
    const dx=x-v.a.x,dy=y-v.a.y,rr=(v.r+.78)**2,l=v.x*v.x+v.y*v.y
    let t=v.z>0?1:0
    if(l>1e-6){
     const u=(v.x*dx+v.y*dy)/l,h=rr-(dx-u*v.x)**2-(dy-u*v.y)**2
     if(h<0)continue
     t=clamp(u+v.z*Math.sqrt(h/(l*v.l2)),0,1)
    }
    const h=rr-(dx-t*v.x)**2-(dy-t*v.y)**2
    if(h<0)continue
    const z=v.a.z+t*v.z+Math.sqrt(h)
    if(z>floor&&z<=top){floor=z;contact=g}
   }
  }
  if(p.z<floor+3){
   if(contact)loaded.add(contact)
   if(floor>wardFloorZ+1)high=true
  }
  return floor+.9
 }
 // No per-vertex queries while the support is quiet. Monitor the small
 // set of loaded groups, including folds far from the prop anchor.
 function sleep(){
  count=0;revision=simulation.fixtures?.revision
  for(const g of loaded){
   const r=watch[count++]??={}
   r.g=g;r.x=g.x0;r.y=g.y0;r.z=g.z0;r.u=g.x1;r.v=g.y1;r.w=g.z1
  }
  watch.length=count
 }
 function shifted(){
  if(high&&revision!==simulation.fixtures?.revision)return true
  for(const r of watch){
   const g=r.g
   if(g.off||!simulation.groups?.includes(g)||
      Math.max(Math.abs(r.x-g.x0),Math.abs(r.y-g.y0),Math.abs(r.z-g.z0),
       Math.abs(r.u-g.x1),Math.abs(r.v-g.y1),Math.abs(r.w-g.z1))>1.08)return true
  }
  return false
 }
 function restore(){
  begin()
  for(const p of grid)if(p.z>wardFloorZ+3){
   high=true
   height(p,wardFloorZ)
  }
  sleep()
 }
 return {begin,height,sleep,shifted,restore}
}

// Short constraint passes use the last displacement as a velocity,
// with different stretch, damping and gravity per textile.
function coatMotion(T,config,cage){
 const {grid,springs}=cage
 for(const p of grid){p.taut=0;p.load=0;p.gather=0;p.prior??=new T.Vector3()}
 const knit=config.style==='knit',fur=config.style==='bear'
 const viscous=knit?.866:fur?.812:.902,gravity=knit?.53:fur?.61:.42
 const V=T.Vector3,vec=new V(),base=new V()
 const world=coatWorld(grid,config.style)
 const rigid=knit?.91:fur?.94:1
 let quiet=0,flux=0,support=null
 // The weave straightens under in-plane extension. Measure the load
 // before the first length projection, once per step. The smooth grip
 // field also catches slack drawn through the fingers before a local
 // spring has reached its rest length. Relax more slowly on release.
 function smoothFold(p){
  const before=p.taut
  p.taut+=(p.load>before ? .64 : .19)*(p.load-before)
  if(p.taut<.002)p.taut=0
  return Math.abs(p.taut-before)
 }
 function solve(passes,loose,handle,pull){
  for(let j=0;j<passes;j++){
   // Alternating sweep avoids the bias of a single directed row.
   const backwards=j&1
   for(let k=0;k<springs.length;k++){
    const e=springs[backwards?springs.length-1-k:k]
    if(!e.active)continue
    const a=e.p,b=e.q
    const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z
    const l=x*x+y*y+z*z
    if(l<.00001)continue
    const u=a===handle?.015:loose?1:a.mobility,v=b===handle?.015:loose?1:b.mobility
    const strain=1-e.len/Math.sqrt(l)
    if(!j&&strain>.026&&!e.seam&&e.weight>.8){
     const load=Math.min(.94,(strain-.026)*7.4)
     a.load=Math.max(a.load,load);b.load=Math.max(b.load,load)
    }
    const d=strain*e.weight*rigid/(u+v)
    const du=d*u,dv=d*v
    a.x+=x*du;a.y+=y*du;a.z+=z*du
    b.x-=x*dv;b.y-=y*dv;b.z-=z*dv
   }
   if(loose)for(const p of grid)if(p.z<p.floor&&p!==handle)p.z=p.floor
   if(handle)handle.lerp(pull,j+1===passes?1:.9)
  }
 }
 function level(p,old,hard){
  const {x,y,z}=p
  let floor=belowBed(x,y,Math.max(z,old))?wardFloorZ:footBed(x,y)-(hard?0:clothIndent(p))
  // Rails are swept volumes in world.solve(). Using their top as a
  // floor as well would pull a fold up through the bottom of a grip.
  if(hard&&simulation.fixtures&&z<128)floor=simulation.fixtures.deckHeight(x,y,Math.max(z,old)+2,floor)
  return floor
 }
 function grounded(p,z,friction){
  if(p.z>=z)return
  p.z=z
  p.prev.x+=friction*(p.x-p.prev.x);p.prev.y+=friction*(p.y-p.prev.y)
  p.prev.z=p.z
 }
 // One-sided contact against the current material form. Tangential
 // slip and outward billow are independent of the normal clearance.
 function limit(p,loosen){
  const {outward:n,ref:q}=p
  let x=p.x-q.x,y=p.y-q.y,z=p.z-q.z
  const gap=x*n.x+y*n.y+z*n.z
  const depth=-1.06-loosen*(p.part===3?2.2:p.ring?2.7:1.42)-gap
  if(depth>0){
   x+=depth*n.x;y+=depth*n.y;z+=depth*n.z
  }
  const r=p.free+loosen*152,l=x*x+y*y+z*z
  if(l>r*r){const f=r/Math.sqrt(l);x*=f;y*=f;z*=f}
  p.set(q.x+x,q.y+y,q.z+z)
  if(p.ring?.used)cage.separate(p)
  if(p.z<8||p.z<q.z-7){
   const low=level(p,p.prev.z,false)
   grounded(p,low+.74,.37)
  }
 }
 function step(hold,warp=false){
  const stress=hold?.stress||0
  const free=.058*footSoft(.25,1,stress)
  const stiff=fur?.125:knit?.101:.076
  const tug=hold?footSoft(.8,10.5,hold.delta.length()):0
  for(const p of grid){
   p.load=tug*p.gather
   const q=p.ref,dx=q.x-p.last.x,dy=q.y-p.last.y,dz=q.z-p.last.z
   const prev=p.prev
   p.prior.copy(p)
   if(warp){prev.copy(q);p.copy(q)}
   else{
    vec.subVectors(p,prev).multiplyScalar(viscous).clampLength(0,16)
    prev.copy(p)
    const transfer=1-p.mobility*.52
    p.x+=dx*transfer;p.y+=dy*transfer;p.z+=dz*transfer
    prev.x+=dx;prev.y+=dy;prev.z+=dz
    p.add(vec);p.z-=gravity*p.mobility
    const local=hold?p.drag:0
    const grip=free+(1-free)*local
    const k=stiff+(1-p.mobility)*.42+.17*(p.packed||0)
    base.copy(q)
    if(hold)base.addScaledVector(hold.drive||hold.delta,free*(.71+.28*local)+local*(1-free))
    p.lerp(base,k*(1-grip)+(.41+.43*local)*grip)
   }
   p.last.copy(q)
  }
  solve(hold?4:2,false,hold?.node,hold?.goal)
  for(const p of grid)limit(p,hold?free+(1-free)*p.drag:0)
  world.solve(false,null)
  flux=0
  for(const p of grid){
   // Friction modifies the previous position to damp velocity. Use
   // the actual change of shape, including corrections at contacts.
   flux=Math.max(flux,p.distanceToSquared(p.prior),.38*smoothFold(p))
  }
  quiet=!hold&&flux<.008?quiet+1:0
  if(quiet===7)world.snapshot()
 }
 function nearest(point){
  let node=grid[0],best=Infinity
  for(const p of grid){
   const d=p.distanceToSquared(point)
   if(d<best){node=p;best=d}
  }
  return node
 }
 function grasp(point){
  const node=nearest(point)
  for(const p of grid){
   const distance=p.distanceToSquared(node)
   const same=p.part===node.part
   const connection=same?1:p.part===0||node.part===0?.28:.045
   p.drag=connection*Math.exp(-distance/(same?1730:805))
   p.gather=Math.min(.97,p.drag*(same?2.06:.37))
  }
  return {node,stress:0,point:node.clone(),goal:node.clone(),delta:new V()}
 }
 function falling(handle,goal,pressure,carry){
  support??=coatSupports(grid)
  support.begin()
  const drift=carry.lengthSq(),drag=drift>.08?.933:fur?.739:.788
  for(const p of grid){
   p.prior.copy(p)
   p.load=pressure>.09 ? Math.min(1,drift*.45)*p.gather : 0
   vec.subVectors(p,p.prev).multiplyScalar(drag).clampLength(0,15.5)
   p.prev.copy(p);p.add(vec)
   p.z-=.72
   if(pressure)p.addScaledVector(carry,pressure)
   // Acquire a support only from above. Once a fold has slipped
   // beneath a shelf, brushing the edge must not teleport it back up.
   p.floor=support.height(p,level(p,p.prev.z,true))
   if(p.z<p.floor)p.z=p.floor
  }
  solve(5,true,handle,goal)
  world.solve(true,handle)
  flux=0
  let energy=0
  for(const p of grid){
   if(p!==handle&&p.z<=p.floor+.01){
    // A fold resting on the ground has static friction. Damping the
    // velocity alone lets the position constraints walk the fabric
    // sideways forever, even after the supporting prop has slept.
    const x=p.x-p.prev.x,y=p.y-p.prev.y,sq=x*x+y*y
    const hold=sq<.31?1:.32/Math.sqrt(sq)
    p.x-=x*hold;p.y-=y*hold
    p.prev.z=p.z
    p.prev.x+=(p.x-p.prev.x)*.41
    p.prev.y+=(p.y-p.prev.y)*.41
   }
   const speed=p.distanceToSquared(p.prior)
   flux=Math.max(flux,speed,.36*smoothFold(p));energy+=speed
  }
  quiet=flux<.046||flux<.31&&energy<.0042*grid.length?quiet+1:0
  if(quiet===7){support.sleep();world.snapshot()}
 }
 function rest(){
  quiet=8;flux=0
  support??=coatSupports(grid)
  support.restore();world.snapshot()
 }
 return {step,falling,grasp,nearest,rest,contact:world.stats,wake(){quiet=0},get unsupported(){return world.changed()||support?.shifted()},get moving(){return quiet<7},get speed(){return flux}}
}

// The wrist and hem can come to rest several hand spans apart. One
// small prop carries the point in the player's hand; the rest folds
// over world contacts instead of rotating as one large invisible box.
// Each drag starts with a snapshot of the arm in display space. Grip
// travel follows the three links even when the elbow points across the
// camera. The perpendicular component is still a physical cloth tug.
function sleeveTravel(T,arm,side,start,view){
 const {path,direction,reach}=arm,V=T.Vector3
 const fore=path.length-path.upper,total=path.length-path.high
 const signed=n=>n>=0?n*reach*.01:n>=-70?n*fore/70:-fore+(n+70)*(total-fore)/30
 const amount=d=>d>=0?100*d/reach:d>=-fore?70*d/fore:-70+30*(d+fore)/(total-fore)
 const upper=new V().subVectors(path.elbow,path.shoulder).normalize()
 const lower=new V().subVectors(path.wrist,path.elbow).normalize()
 const axis=direction.clone(),initial=signed(start)
 const points=[new V(),lower.clone().multiplyScalar(-fore),new V(),axis.clone().multiplyScalar(reach)]
 points[0].copy(points[1]).addScaledVector(upper,fore-total)
 const coord=[-total,-fore,0,reach]
 const center=(v,out)=>{
  if(v>=0)return out.copy(axis).multiplyScalar(v)
  if(v>=-fore)return out.copy(lower).multiplyScalar(v)
  return out.copy(points[1]).addScaledVector(upper,v+fore)
 }
 const origin=center(initial,new V())
 const a=new V(),b=new V(),diff=new V(),rem=new V()
 const slide={side,start,length:Math.round(start),drive:new V(),moved:false,travel:initial,feed}
 function feed(delta,depth){
  const plane=view&&!depth
  let cost=Infinity,nearest=initial
  for(let k=0;k<3;k++){
   a.subVectors(points[k],origin).sub(delta)
   b.subVectors(points[k+1],points[k])
   if(plane){
    a.addScaledVector(view,-view.dot(a));b.addScaledVector(view,-view.dot(b))
   }
   const l=b.lengthSq(),u=clamp(-a.dot(b)/Math.max(.1,l),0,1)
   const here=lerp(coord[k],coord[k+1],u)
   const dist=a.addScaledVector(b,u).lengthSq()+.008*(here-slide.travel)**2
   if(dist<cost){cost=dist;nearest=here}
  }
  // Keep the wrist easy to find from a fully extended sleeve. Resist
  // accidental sliding when the player is pulling sideways or lifting.
  const stride=nearest-initial,length=delta.length()
  const tangent=nearest<=-fore?upper:nearest>0?axis:lower
  const axial=footSoft(.36,.78,Math.max(Math.abs(stride),Math.abs(delta.dot(tangent)))/Math.max(.1,length))
  let travel=initial+axial*Math.sign(stride)*Math.max(0,Math.abs(stride)-1.3)
  if(initial>0&&Math.abs(travel)<(travel<0?12:2))travel=0
  if(initial<0&&Math.abs(travel)<3)travel=0
  if(travel< -total+2)travel=-total
  if(travel>reach-2)travel=reach
  let n=clamp(Math.round(amount(travel)),-100,100)||0
  if(Math.abs(n+70)<=2)n=-70
  slide.length=n;slide.travel=signed(n)
  slide.moved=Math.abs(n-start)>.5
  center(slide.travel,diff).sub(origin)
  rem.copy(delta).sub(diff)
  if(plane)rem.addScaledVector(view,-view.dot(rem))
  if(n===-100&&rem.dot(upper)<0)rem.addScaledVector(upper,-rem.dot(upper))
  slide.drive.copy(rem)
  return slide.drive
 }
 return slide
}


function makeOuterwear(T,model,ward,patient){
 const V=T.Vector3,props=ward.props,loose=new Map()
 let worn=null,held=null,owner=null,revision=0,moving=false,work,zipper=null
 function tailor(config){
  const item={attached:true,mobile:true,coat:true,label:coatLabel(config),config,
   key:coatCode(config),open:coatOpening(config),up:Number(config.hood),time:0,cuffs:(config.cuffs||[0,0]).slice()}
  const cage=item.cage=coatCage(T,config)
  item.fit=coatForm(T,config,cage,patient)
  if(item.cuffs.some(n=>n<0)){
   // A rolled coat loaded from a save still owns a full length strip.
   item.fit(item.open,item.up,true,[0,0])
   item.fit(item.open,item.up)
   for(const p of cage.grid){p.copy(p.ref);p.last.copy(p);p.prev.copy(p)}
  }else item.fit(item.open,item.up,true)
  item.motion=coatMotion(T,config,cage)
  if(work===undefined)work=makeCoatSpace()
  item.fabric=cutCoat(T,config,cage,work)
  return item
 }
 function refresh(item,root=null){
  item.cage.normals()
  item.fabric.pose(item.cage.grid,root)
 }
 function remove(style,forget=true){
  const p=loose.get(style)
  if(!p)return false
  loose.delete(style)
  if(forget){
   if(s.floorCoats){
    delete s.floorCoats[style]
    if(!Object.keys(s.floorCoats).length)delete s.floorCoats
   }
   if(s.binLoads?.[p.key]){
    delete s.binLoads[p.key]
    if(!Object.keys(s.binLoads).length)delete s.binLoads
   }
  }
  props.remove(p);revision++
  return true
 }
 function returnWorn(){
  if(s.coat)remove(s.coat.style)
 }
 function free(item,node,row){
  const {config,fabric,cage,motion}=item,{style}=config,{grid}=cage
  const group=new T.Group(),saved=!!row
  if(saved){
   if(!Number.isInteger(row.k)||!grid[row.k]||!Array.isArray(row.p)||row.p.length!==3||
      !Array.isArray(row.fold)||row.fold.length!==grid.length*3||
      !row.p.every(Number.isFinite)||!row.fold.every(v=>Number.isFinite(v)&&Math.abs(v)<18000)){
    fabric.dispose()
    return null
   }
   group.position.fromArray(row.p).clamp(new V(wardWalk.x0,wardWalk.y0,wardFloorZ),new V(wardWalk.x1,wardWalk.y1,wardCeilingZ))
   node=grid[row.k]
   for(const p of grid){
    p.fromArray(row.fold,p.k*3).multiplyScalar(1/16).add(group.position);p.prev.copy(p)
   }
  }else{
   group.position.copy(node)
   row={...config,k:node.k,fold:new Array(grid.length*3),p:[0,0,0]}
   ;(s.floorCoats??={})[style]=row
   // Relax stored unfastened edges after the sleeves leave the wrists.
   for(const p of grid)p.prev.lerp(p,.79)
  }
  // The fitting room may have hidden the coat to inspect the inner
  // layer, or be halfway through a fastener transition. Neither preview
  // state belongs to a prop released into the room.
  fabric.mesh.visible=true
  item.open=cage.open=coatOpening(config)
  // Remove the guided stretch on release. A long sleeve carries its
  // deployed warp into the room instead of snapping back to the length
  // it happened to have on first equipping this style.
  for(const q of grid)q.drawn=q.packed=0
  for(const arm of cage.arms)arm.rolled=0
  for(const e of cage.springs){
   if(e.seam===2){
    e.active=!!fabric.zip&&item.open<.99&&e.p.v>=zipStation(item.open)-.014
    e.len=1.29
   }
   else if(e.seam)e.len=Math.min(9.5,Math.max(.65,e.p.distanceTo(e.q)*.71))
   else{
    const arm=e.p.part===1||e.p.part===2
    const deployed=arm&&item.cuffs[e.p.part-1]>0&&Math.max(e.p.v,e.q.v)>.34
    e.len=(deployed?e.len:e.rest)*(config.style==='shell'?.99:.972)
   }
  }
  group.add(fabric.mesh)
  fabric.mesh.userData.coat=false;fabric.mesh.userData.looseWear=true
  const p=props.add('coat-'+style,item.label,group,{
   kind:'coat',record:false,mass:style==='bear'?.63:style==='shell'?.39:.47,
   shapes:[{size:[13,13,7.4],round:3.6}]})
  loose.set(style,p)
  const last=p.pos.clone(),spin=p.q.clone(),turn=new T.Quaternion(),delta=new V(),temp=new V()
  let changed=true,priorSleep=false
  function store(){
   row.k=node.k;p.pos.toArray(row.p)
   for(const q of grid){
    const k=q.k*3
    row.fold[k]=Math.round((q.x-p.pos.x)*16)
    row.fold[k+1]=Math.round((q.y-p.pos.y)*16)
    row.fold[k+2]=Math.round((q.z-p.pos.z)*16)
   }
   props.saveRest(p,row)
  }
  p.beforeGrab=point=>{
   node=motion.grasp(point).node
   p.pos.copy(node);last.copy(node);spin.copy(p.q)
   p.goal.copy(point)
   props.sync(p)
   motion.wake();refresh(item,p);store()
  }
  p.savePose=()=>{
   // Keep motion at physics rate, even if several fixed steps are
   // integrated before the next screen update. Upload only on demand.
   delta.subVectors(p.pos,last)
   const moved=delta.lengthSq()
   if(moved>26*26||p.sleep&&moved>.001){
    for(const q of grid){q.add(delta);q.prev.add(delta)}
   }
   if(!p.sleep&&moved<=26*26){
    if(p.held&&Math.abs(spin.dot(p.q))<.999999){
     turn.copy(spin).invert().premultiply(p.q)
     for(const q of grid){
      temp.copy(q).sub(last).applyQuaternion(turn).add(last).sub(q)
      q.addScaledVector(temp,.85);q.prev.addScaledVector(temp,.72)
     }
    }
    motion.falling(node,p.pos,p.held?.12:.03,delta)
   }
   last.copy(p.pos);spin.copy(p.q);changed=true
   if(p.sleep||p.held||priorSleep!==p.sleep)store()
   priorSleep=p.sleep
  }
  p.updateCloth=()=>{
   if(p.sleep&&!motion.moving&&motion.unsupported)motion.wake()
   if(p.sleep&&motion.moving){
    motion.falling(node,p.pos,0,delta);changed=true
    if(!motion.moving){store();if(typeof save==='function')save()}
   }
   if(changed){refresh(item,p);changed=false}
   return !p.sleep||motion.moving
  }
  p.dispose=fabric.dispose
  p.recycle=()=>remove(style)
  p.cloth=item
  p.released=store
  if(saved){
   props.readRest(p,row)
   if(p.sleep)motion.rest()
  }else props.wake(p)
  refresh(item,p);store()
  revision++
  return p
 }
 function hydrate(){
  held=zipper=null
  if(worn){worn.fabric.dispose();worn=null}
  for(const k of loose.keys())remove(k,false)
  owner=s
  const book=s.floorCoats
  if(!book)return
  const valid={}
  for(const style of coatStyles){
   const row=book[style],config=readCoat(row)
   if(config?.style!==style||style===s.coat?.style)continue
   if(free(tailor(config),null,row))valid[style]=row
  }
  if(Object.keys(valid).length)s.floorCoats=valid
  else delete s.floorCoats
 }
 function advance(item,t,first,reuse){
  const {config,motion}=item
  const dt=first?1:clamp((t-item.time)/16.667,0,3)
  const zip=zipper?.item===item
  const q=zip?zipper.value:coatOpening(config)
  const h=config.hood&&!neckJoint.mark?1:0
  let tailoring=false
  const slide=held?.slide
  for(let i=0;i<2;i++){
   const goal=slide?.side===i?slide.length:config.cuffs?.[i]||0
   const left=goal-item.cuffs[i]
   if(!left)continue
   tailoring=true
   item.cuffs[i]=Math.abs(left)<.22||!s.motion||slide?goal:goal-left*Math.pow(.54,dt)
  }
  if(!motion.moving&&motion.unsupported)motion.wake()
  const grip=held||simulation.anchors?.cloth(item)
  if(reuse&&!first&&!grip&&!tailoring&&!motion.moving&&item.open===q&&item.up===h){
   item.time=t
   return false
  }
  const lerpK=1-Math.pow(.64,dt)
  item.open=zip||Math.abs(item.open-q)<.005?q:lerp(item.open,q,lerpK)
  item.up=Math.abs(item.up-h)<.005?h:lerp(item.up,h,lerpK)
  // tailor() has already set the full, uncompressed rest lengths.
  const change=first?0:item.fit(item.open,item.up,false,item.cuffs)
  if(held)held.goal.copy(held.node.ref).add(held.offset).add(held.drive)
  // fit() reports the squared shift since the last integrated pose.
  // Tiny changes accumulate across skipped uploads. Preserve the fine
  // threshold when the player or another moving object is nearby.
  const drift=simulation.idleBudget ? .04 : .0025
  if(!grip&&!tailoring&&!first&&change<drift&&!motion.moving&&item.open===q&&item.up===h){
   item.time=t
   return false
  }
  const steps=first?3:Math.max(1,Math.round(dt))
  if(change>.10||grip||tailoring)motion.wake()
  for(let i=0;i<steps;i++)motion.step(grip,!i&&(change>130**2||first))
  item.time=t
  refresh(item)
  // The springs may still be settling at breathing amplitude. Continue
  // to integrate them on quiet ticks without requesting the active
  // frame rate and another shadow pass. A free coat has its own wake.
  return zip||!!held||tailoring||motion.moving&&(change>.81||motion.speed>.04||item.open!==q||item.up!==h)
 }
 function update(t,studio,inside,reuse=false){
  if(owner!==s)hydrate()
  moving=!!zipper
  if(!studio&&loose.size){
   returnWorn()
   for(const p of loose.values())if(p.updateCloth())moving=true
  }
  const config=s.coat
  if(worn&&config&&config.style===worn.config.style&&worn.key!==coatCode(config)){
   if(worn.config.tone!==config.tone){
    worn.fabric.dye(config)
    worn.label=coatLabel(config)
   }
   if(coatOpening(worn.config)!==coatOpening(config)||worn.config.hood!==config.hood){
    if(s.motion===false){worn.open=coatOpening(config);worn.up=+config.hood}
    worn.motion.wake();revision++
   }
   worn.config=config;worn.key=coatCode(config)
  }
  if(worn&&(!config||worn.key!==coatCode(config))){
   worn.fabric.dispose();worn=held=null;revision++
  }
  if(!config){
   if(work&&!loose.size)work=undefined
   return
  }
  const first=!worn
  if(first){
   worn=tailor(config);model.add(worn.fabric.mesh);revision++
  }
  const visible=!inside&&!studio?.noCoat&&(!studio?.pose?.macro||studio.pose.full)
  if(worn.fabric.mesh.visible!==visible){worn.fabric.mesh.visible=visible;revision++}
  if(first||visible)if(advance(worn,t,first,reuse))moving=true
 }
 // The pointer owns only the slider. Neither the tweezer follow setting
 // nor a long stroke transfers ownership to the garment or the person.
 const projected=new V(),sight=new V(),zipStep=new V()
 function zipAt(x,y,camera,radius){
  let best=radius*radius,found
  function tryItem(item,prop){
   const zip=item?.fabric.zip
   if(!zip||!item.fabric.mesh.visible||prop&&!prop.group.visible)return
   for(const p of [zip.point,zip.tip]){
    sight.set(p.x,-p.y,p.z)
    const depth=projected.copy(sight).applyMatrix4(camera.matrixWorldInverse).z
    if(depth>=-camera.near)continue
    projected.copy(sight).project(camera)
    if(Math.abs(projected.z)>1)continue
    const u=(1+projected.x)*313.5,v=(1-projected.y)*313.5
    const d=(u-x)**2+(v-y)**2
    if(d>=best)continue
    best=d;found={item:prop||item,cloth:item,zip:true,x:u,y:v,world:sight.clone(),distance:camera.position.distanceTo(sight)}
   }
  }
  tryItem(worn,null)
  for(const p of loose.values())tryItem(p.cloth,p)
  return found
 }
 function beginZip(p,x,y,camera){
  const item=p.cloth,looseProp=p.item===item?null:p.item
  if(!item?.fabric.zip||held||zipper)return false
  const {front,grid}=item.cage,track=[]
  const start=item.open
  // Sample the curved seam in the player's view, including tilt and
  // perspective. Starting anywhere on the tab keeps that grab offset.
  for(let i=0;i<=32;i++){
   const t=i/32,j=zipStation(t)*front.h,k=Math.floor(j)
   const A=grid[front.at(front.w,k)],B=grid[front.at(front.w,k+1)]
   projected.lerpVectors(A,B,j-k)
   if(!looseProp)projected.lerp(zipStep.lerpVectors(grid[front.at(0,k)],grid[front.at(0,k+1)],j-k),.5)
   projected.y*=-1;projected.project(camera)
   track.push(new T.Vector2((1+projected.x)*313.5,(1-projected.y)*313.5))
  }
  const j=Math.min(31,Math.floor(start*32)),origin=track[j].clone().lerp(track[j+1],start*32-j)
  zipper={item,prop:looseProp,track,x:x-origin.x,y:y-origin.y,start,value:start}
  moving=true
  return true
 }
 function setLooseZip(p,value){
  const {cage,motion}=p.cloth
  p.cloth.open=cage.open=value
  for(const e of cage.springs)if(e.seam===2){
   e.active=value<.99&&e.p.v>=zipStation(value)-.014
   e.len=1.29
  }
  motion.wake()
  refresh(p.cloth,p)
 }
 function pullZip(x,y){
  const g=zipper
  if(!g)return
  const track=g.track,u=x-g.x,v=y-g.y
  let best=Infinity,value=g.value
  for(let j=0;j<32;j++){
   const a=track[j],b=track[j+1],dx=b.x-a.x,dy=b.y-a.y
   const d=dx*dx+dy*dy
   if(d<.0001)continue
   const t=clamp(((u-a.x)*dx+(v-a.y)*dy)/d,0,1)
   const here=(j+t)/32
   const cost=(a.x+t*dx-u)**2+(a.y+t*dy-v)**2+16*(here-g.value)**2
   if(cost<best){best=cost;value=here}
  }
  value=value<.023?0:value>.977?1:Math.round(value*100)*.01
  if(value!==g.value){
   g.value=value
   if(g.prop)setLooseZip(g.prop,value)
   else g.item.motion.wake()
   revision++;moving=true
  }
  return Math.round(100*value)
 }
 function endZip(cancel=false){
  if(!zipper)return
  const {item,prop,start,value}=zipper
  zipper=null
  if(prop?loose.get(item.config.style)!==prop:worn!==item)return
  if(cancel||Math.abs(start-value)<.001){
   if(prop)setLooseZip(prop,start)
   else item.motion.wake()
   return
  }
  const config=readCoat({...item.config,open:value===1,zip:Math.round(value*100)})
  if(prop){
   item.config=config;item.key=coatCode(config)
   const row=s.floorCoats?.[config.style]
   if(row){delete row.zip;Object.assign(row,config)}
   prop.released()
  }else if(s.coat?.style===config.style){
   s.coat=config
   if(typeof el==='function'&&el('wardrobe')?.setAttribute)wardrobeTitle()
  }
  revision++
  if(typeof save==='function')save()
 }

 function begin(item,point,view){
  if(!worn||item!==worn||zipper)return
  held=worn.motion.grasp(point)
  const {node}=held,side=node.part-1,arm=worn.cage.arms[side]
  if(arm&&node.v>=.75){
   const start=worn.cuffs[side]
   held.slide=sleeveTravel(T,arm,side,start,view)
  }
  held.drive=new V()
  held.offset=node.clone().sub(node.ref)
  worn.motion.wake();moving=true
 }
 function move(delta,height=0){
  if(!held||!worn)return
  const {drive,slide,node}=held
  const d=held.delta.set(delta.x,-delta.y,delta.z+height)
  drive.copy(slide?slide.feed(d,height):d)
  // A sleeve can travel a long way without stretching. Limit the
  // remaining strain by the size of the panel, not screen distance.
  // Fast swipes and a sustained pull can never unfasten the garment.
  const reach=node.part===0?56:node.part===3?36:47
  const pull=drive.length()
  const mobile=reach*(worn.open*.15+1)
  if(pull)drive.multiplyScalar(Math.tanh(pull/mobile)*mobile/pull)
  held.stress=drive.length()/(mobile+19)
  held.goal.copy(node.ref).add(held.offset).add(drive)
 }
 // Only an explicit wardrobe action changes ownership. Move the same
 // fabric to a clear spot alongside the wearer and release it to gravity.
 function drop(){
  if(!s.coat)return null
  if(owner!==s)hydrate()
  if(zipper)endZip(true)
  held=null
  const config=readCoat(s.coat)
  if(!config)return null
  remove(config.style)
  if(!worn||worn.key!==coatCode(config)){
   worn?.fabric.dispose()
   worn=tailor(config)
  }
  const item=worn,{grid,front}=item.cage
  worn=null;s.coat=null
  const node=grid[front.at(0,9)]
  const axis=bodyVector(new V(),trunk.upper,1,0,0,false,185)
  axis.z=0
  if(axis.lengthSq()<.08)axis.set(1,0,0)
  axis.normalize()
  const a=new V(),b=new V()
  const cost=(out,side)=>{
   out.copy(axis).multiplyScalar(188*side)
   out.x=clamp(node.x+out.x,wardWalk.x0+25,wardWalk.x1-25)-node.x
   out.y=clamp(node.y+out.y,wardWalk.y0+25,wardWalk.y1-25)-node.y
   let floor=0
   for(const q of grid){
    const x=q.x+out.x,y=q.y+out.y
    let z=belowBed(x,y,q.z)?wardFloorZ:footBed(x,y)
    z=Math.max(z,simulation.fixtures?.railHeight(x,y,1)??-Infinity)
    z=simulation.fixtures?.deckHeight(x,y,Math.max(z+120,q.z+60),z)??z
    floor=Math.max(floor,z-q.z+18)
   }
   out.z=Math.min(wardCeilingZ-node.z,Math.max(21,floor))
   return out.z+Math.max(0,180-Math.hypot(out.x,out.y))*3
  }
  const shift=cost(a,1)<=cost(b,-1)?a:b
  for(const q of grid){q.add(shift);q.prev.copy(q)}
  item.motion.wake()
  return free(item,node)
 }

 function finish(cancel=false){
  if(!held)return
  const slide=held.slide
  if(!cancel&&slide?.moved&&worn&&s.coat?.style===worn.config.style){
   const cuffs=s.coat.cuffs.slice()
   cuffs[slide.side]=slide.length
   s.coat={...s.coat,cuffs}
   if(typeof el==='function'&&el('wardrobe')?.setAttribute)wardrobeTitle()
   if(typeof save==='function')save()
  }
  held=null
  worn?.motion.wake()
 }
 function clear(){
  for(const k of loose.keys())remove(k)
  delete s.floorCoats
 }
 return {update,begin,move,finish,zipAt,beginZip,pullZip,endZip,get zipper(){return zipper},drop,clear,returnWorn,restore:hydrate,loose,get item(){return worn},get accelerated(){return !!work?.active},
  get held(){return held},get moving(){return moving},get revision(){return revision}}
}
