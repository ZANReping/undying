// Length constraints are solved along each guide, in skull coordinates.
// A rigid turn changes the local direction of gravity. Only acceleration
// of the root imparts an impulse. A turn in the wardrobe moves the camera,
// so it does not throw the ends around.
function hangLocks(T,sculpt){
 const V=T.Vector3
 const {guides}=sculpt
 const last=new T.Matrix4(),now=new T.Matrix4(),local=new T.Matrix4(),carry=new T.Matrix4()
 const spin=new T.Matrix3()
 const accel=new V(),u=new V(),v=new V(),w=new V(),q=new V(),force=new V()
 const contact=[],prev=new V(),shift=new V()
 const plate=new T.Matrix4(),outward=new V(),shield={plate,lift:-1}
 let lift=-1
 let before=-1,gap=Infinity,still=0,wrap=null,hat=null,held=null
 const stats={steps:0,moves:0,relaxed:false,pressed:0}
 // The first courses follow the combed scalp or the knot. Beyond them
 // only local bend and length should hold a lock together. Use distance
 // from the tie so changing the tip length cannot move the support.
 for(const g of guides){
  g.swing=!!(g.tail||g.braid||g.style==='veil'||g.style==='straight'||g.style==='wave')
  if(!g.swing)continue
  const start=g.tail?11:g.braid&&g.zone===3?8:g.zone===3?54:51
  let arc=0
  for(let i=0;i<=g.count;i++){
   const o=g.nodes[i]
   arc+=o.d
   o.free=footSoft(start,Math.min(g.arc*.88,start+(g.tail?31:g.braid?29:39)),arc)
   o.mobility=lerp(o.mobility,1,o.free)
   o.pad=g.depth*(.42+.49*(1-footSoft(.6,1,o.u)))+.56
   if(i&&i<g.count){
    const a=g.nodes[i-1],b=g.nodes[i+1]
    o.t=o.d/(o.d+b.d)
    o.curvature=o.r.clone().sub(u.lerpVectors(a.r,b.r,o.t))
     .clampLength(0,.21*Math.min(o.d,b.d))
    o.offset=new V()
   }
  }
 }
 // Neighbours exchange displacement and velocity across a cross-section.
 // Tie each ponytail separately. The open back and temple layers are
 // sheets, so their influence falls off with distance across the part.
 const moving=guides.filter(g=>g.swing&&!g.braid),links=[],courses=[],shared=new Map()
 for(const g of moving){
  const peers=moving.filter(b=>g.zone===b.zone&&
   (g.tail?b.knot===g.knot:g!==b&&Math.abs(g.ordinal-b.ordinal)<4))
  if(peers.length<=(g.tail?1:0))continue
  for(const o of g.nodes)if(o.free){
   // All locks sharing a tie can read one sample per level rather
   // than re-summing every pair. Unequal lengths use interpolation.
   const key=g.tail&&g.knot+':'+o.u
   let course=shared.get(key)
   if(!course){
    course={band:[],mean:new V()}
    let sum=0
    for(const b of peers){
     const k=o.u*b.count,i=Math.min(b.count-1,Math.floor(k))
     const weight=g.tail?1:1/Math.abs(b.ordinal-g.ordinal)
     sum+=weight
     if(k<i+1)course.band.push({p:b.nodes[i],w:weight*(1-k+i)})
     if(k>i)course.band.push({p:b.nodes[i+1],w:weight*(k-i)})
    }
    for(const p of course.band)p.w/=sum
    courses.push(course)
    if(g.tail)shared.set(key,course)
   }
   const gain=g.tail?.22*peers.length/(peers.length-1):.15
   links.push({o,mean:course.mean,stiff:o.free*gain*(1-.55*footSoft(.67,1,o.u))})
   o.couple=new V()
  }
 }
 function comb(){
  // Take a simultaneous sample, before advancing any one lock. The
  // differences are relative to the styled shape, including curls.
  for(const {mean,band} of courses){
   mean.setScalar(0)
   for(const {p,w} of band){
    mean.x+=(p.p.x-p.r.x+1.5*p.v.x)*w
    mean.y+=(p.p.y-p.r.y+1.5*p.v.y)*w
    mean.z+=(p.p.z-p.r.z+1.5*p.v.z)*w
   }
  }
  for(const {o,mean,stiff} of links){
   const adjust=o.couple
   adjust.subVectors(o.r,o.p).addScaledVector(o.v,-1.5).add(mean)
   // The axial load is carried by length constraints. Neighbours may
   // slide at different speeds, especially when their lengths differ.
   adjust.addScaledVector(force,-.93*adjust.dot(force))
   adjust.multiplyScalar(stiff).clampLength(0,2.7)
  }
 }
 function fit(lining,band){hat=lining;wrap=band;before=-1;still=0}
 function sampleBody(){
  let n=0,change=false
  function add(r){
   u.applyMatrix4(local)
   if(Math.abs(u.x)>133||Math.abs(u.y)>230||Math.abs(u.z)>110)return
   const c=contact[n++]??=new V()
   if(c.radius!==r||c.distanceToSquared(u)>.006)change=true
   c.copy(u);c.radius=r
  }
  function pad(x,y,z,r){
   const d=bodyShift(y)
   if(!d.gone){bodyPoint(u,d,x,y,z);add(r)}
  }
  if(neckJoint.mark)pad(314,neckLine+11,4,11)
  else pad(314,109,3,21)
  for(const dx of [-1,1]){
   pad(314+dx*40,133,0,22);pad(314+dx*22,158,0,27);pad(314+dx*31,194,0,24)
  }
  pad(314,141,1,30);pad(314,190,1,30)
  // Reuse the posed chain heights even when the wrist has gone free.
  // A hand can lift the hair without carrying the skull along with it.
  for(let id=1;id<=2;id++)for(const part of rig[id].parts){
   if(part.gone)continue
   for(const e of part.edges){
    const {a,b}=e,r=b.by>259?9:13
    const z=nodeHeight(id,a),other=nodeHeight(id,b)
    const count=Math.max(1,Math.ceil(e.len/(1.36*r)))
    for(let i=1;i<=count;i++){
     const f=i/count
     u.set(lerp(a.x,b.x,f),lerp(a.y,b.y,f),lerp(z,other,f))
     add(r)
    }
   }
  }
  if(contact.length!==n)change=true
  contact.length=n
  return change
 }
 function satisfy(g,a,b,stiff){
  u.subVectors(b.p,a.p)
  const length=Math.sqrt(u.lengthSq())
  if(length<1e-6)return
  // A compressed lock slips before it buckles. Forcing exact equality
  // under compression made zigzags where hair lay between two surfaces.
  const scale=length<b.d?(g.swing?.28:g.curl?.48:.19):1
  const k=scale*stiff*(length-b.d)/length,z=!a.u?0:a.mobility/(a.mobility+b.mobility+.0001)
  if(z)a.p.addScaledVector(u,k*z)
  b.p.addScaledVector(u,-k*(1-z))
 }
 function flex(g,o,a,b){
  // Rotate intrinsic curvature with the current chord. An absolute
  // spring at a free end would hold a long tail up after a roll.
  q.lerpVectors(a.p,b.p,o.t).add(o.offset)
  o.p.lerp(q,g.braid?.24:g.tail?.205:.154)
  // The two segments on either side of a knot must not turn back
  // through each other. Share any correction with both neighbours.
  const min=.79*(o.d+b.d)
  const len=q.subVectors(b.p,a.p).lengthSq()
  if(len>1e-7&&len<min*min){
   const t=.54*(min/Math.sqrt(len)-1)/(a.mobility+b.mobility+.0001)
   a.p.addScaledVector(q,-t*a.mobility)
   b.p.addScaledVector(q,t*b.mobility)
  }
 }
 function braces(g,o,pad,deck){
  const p=o.p
  // The skull blocks the root as well as each free end. Follow a
  // fitted blindfold's true radius. A hat acts from the outside.
  if(p.y<42){
   const x=p.x-.45,y=p.y+7.3,z=p.z-2.47
   const f=1-pad*.005,dx=x/31.72,dy=y/37.6,dz=z/34.3
   const k=(dx*dx+dy*dy+dz*dz)*f*f
   if(k>1e-6&&k<1){
    const r=(1/Math.sqrt(k)-1)*.96
    p.x+=x*r;p.y+=y*r;p.z+=z*r
   }
   if(wrap&&p.y>-23){
    const d=wrap.radius(p.x,p.y,p.z)
    const r2=p.x*p.x+p.z*p.z
    if(d&&r2>0&&r2<(d+pad)**2){
     const t=(d+pad)/Math.sqrt(r2)
     p.x*=t;p.z*=t
    }
   }
   if(hat&&p.y<20)hat.press(p,o.mobility*.86)
  }
  // Keep a soft forehead gap along the free tips. The shell above
  // uses the cranial vault, which sits behind the brows at this height.
  if(g.zone===0&&p.y> -29&&p.y<20&&p.z>13){
   const side=p.x-.44,base=37.33-.0145*side*side-.14*Math.max(0,p.y)
   const d=base+pad*.92-p.z
   if(d>0&&!hat)p.z+=d*.78*footSoft(-29,-14,p.y)
  }
  if(o.mobility>.008){
   for(const c of contact){
    const d=c.radius+pad,dy=p.y-c.y
    if(dy>d||dy< -d)continue
    const dx=p.x-c.x,dz=p.z-c.z,k=dx*dx+dy*dy+dz*dz
    if(k<d*d&&k>.01){
     const ratio=Math.min((d/Math.sqrt(k)-1)*.51,.76)
     p.x+=dx*ratio;p.y+=dy*ratio;p.z+=dz*ratio
    }
   }
  }
  if(lift>=0){
   // Only free material can slide over the moving stock. Work in the
   // same device frame as the contact on the scanned bob.
   q.copy(p).applyMatrix4(plate)
   const push=stockHairPush(q.x,q.y,q.z,lift,pad+.8)
   if(push)p.addScaledVector(outward,Math.min(push,.16*o.d)*footSoft(0,.12,o.mobility))
  }
  if(deck){
   const m=now.elements
   const x=m[0]*p.x+m[4]*p.y+m[8]*p.z+m[12]
   const y=m[1]*p.x+m[5]*p.y+m[9]*p.z+m[13]
   const z=m[2]*p.x+m[6]*p.y+m[10]*p.z+m[14]
   let height=belowBed(x,y,z)?wardFloorZ:footBed(x,y)
   if(z<height+30&&z>height-39)height=simulation.fixtures?.deckHeight?.(x,y,z,height)??height
   o.support=height+pad
  }
  const signed=-p.dot(force)+now.elements[14]
  if(signed<o.support){
   p.addScaledVector(force,(signed-o.support)*Math.min(1,.43+o.mobility*3.6))
   stats.pressed++
  }
 }
 function solve(t,m){
  const elapsed=(t-before)*.06
  now.fromArray(m);local.copy(now).invert()
  const reset=before<0||elapsed<0||Math.abs(m[12]-last.elements[12])>260||
   Math.abs(m[13]-last.elements[13])>260||Math.abs(m[14]-last.elements[14])>260
  let moved=sampleBody()
  const stockRig=simulation.machine?.current,previous=lift
  lift=stockRig?.inStock&&stockRig.engaged&&!neckJoint.mark?93*(1-stockRig.gate):-1
  if(lift!==previous)moved=true
  if(lift>=0){
   shield.lift=lift
   const root=stockRig.root
   plate.copy(root.matrix).invert().multiply(now)
   plate.elements[14]-=stock.height
   const e=plate.elements
   outward.set(e[1],e[5],e[9]).normalize()
  }
  if(!moved)for(let j=0;j<15;j++)if(Math.abs(last.elements[j]-m[j])>(j<12?.00012:.011)){moved=true;break}
  if(!reset&&!held&&!moved&&(still>12||elapsed===0)){
   before=t
   return false
  }
  force.set(-m[2],-m[6],-m[10]).normalize()
  carry.multiplyMatrices(local,last);spin.setFromMatrix4(carry)
  stats.pressed=0
  const n=reset?12:clamp(Math.ceil(elapsed-.0001),1,4)
  const h=reset?1:clamp(elapsed/n,.13,1)
  const r=spin.elements,lag=.51+.49*footSoft(.2,2.45,3-r[0]-r[4]-r[8])
  // Limit the translational shock of a fast drag without truncating
  // the change of frame when the entire head turns upside down.
  carry.setPosition(q.setFromMatrixPosition(carry).clampLength(0,12*n))
  let error=0
  for(const g of guides){
   const a=g.nodes,soft=g.soft
   const support=g.fixedPoint
   if(support)support.goal.copy(support.target).applyMatrix4(local).sub(support.radial)
   g.drag=Math.pow(g.swing?.73:.79+.05*soft,h)
   g.freeDrag=g.swing?Math.pow(g.braid?.912:g.tail?.875:.85,h):g.drag
   for(let i=0;i<a.length;i++){
    const o=a[i],r=o.r
    // Measure the speed a rigid material point would have. Difference
    // two successive speeds to keep constant-velocity drags neutral.
    shift.copy(r).applyMatrix4(now).sub(prev.copy(r).applyMatrix4(last))
    if(reset||!g.swing&&shift.lengthSq()>120*120){
     o.p.copy(r);o.v.setScalar(0);o.force.setScalar(0);o.prior.setScalar(0)
    }else{
     if(o.free){
      // Re-express the last world position and velocity in the new
      // skull frame. A free strand keeps its inertia during a turn.
      q.copy(o.p).applyMatrix4(carry).sub(o.p)
      o.p.addScaledVector(q,o.free*lag)
      o.v.lerp(q.copy(o.v).applyMatrix3(spin),o.free)
      if(o.free===1)continue
     }
     shift.multiplyScalar(1/Math.max(.47,n*h))
     accel.subVectors(o.prior,shift).clampLength(0,13)
     o.prior.lerp(shift,.84)
     o.force.set(m[0]*accel.x+m[1]*accel.y+m[2]*accel.z,
      m[4]*accel.x+m[5]*accel.y+m[6]*accel.z,m[8]*accel.x+m[9]*accel.y+m[10]*accel.z)
    }
   }
  }
  const hang=footSoft(.52,1,force.y)
  for(let step=0;step<n;step++){
   comb()
   for(const g of guides){
    const a=g.nodes,soft=g.soft,rate=.228/(1+soft*14.6),support=g.fixedPoint
    for(let i=1;i<a.length;i++){
     const o=a[i],p=o.p
     const k=o.mobility,free=o.free||0
     o.last??=new V()
     o.last.copy(p)
     o.v.addScaledVector(force,lerp(.19+.64*soft,.46+.08*soft,free)*k*h)
     if(step===0)o.v.addScaledVector(o.force,(.074+.59*soft)*k*(1-free))
     if(free<1)o.v.addScaledVector(q.subVectors(o.r,p),h*(1-free)*(rate+.14*(1-k)**3))
     if(free){
      if(o.couple)o.v.addScaledVector(o.couple,h)
      // At rest the surface absorbs the normal load. Keep the combed
      // direction in its tangent plane without lifting hair off it.
      const contact=footSoft(76,6,m[14]-p.dot(force)-o.support)
      const memory=contact*.044+hang*.012
      if(memory){
       q.subVectors(o.r,p).projectOnPlane(force).clampLength(0,99)
       o.v.addScaledVector(q,free*h*memory)
      }
     }
     o.v.multiplyScalar(lerp(g.drag,g.freeDrag,free)).clampLength(0,14)
     p.addScaledVector(o.v,h)
    }
    if(g.swing)for(let j=0;j<g.count;j++){
     const turn=sculpt.frame(g,j),o=a[j]
     if(o.free)o.offset.copy(o.curvature).applyQuaternion(turn)
    }
    // Bend with the rest curvature. Contacts participate in the length
    // solve so a tip does not spring through the pillow on release.
    const passes=support?8:g.tail||g.braid||held?.id===g.id?6:4
    for(let pass=0;pass<passes;pass++){
     // Let the lock straighten under tension. Re-applying its rest
     // curl during the final length passes would pull it off the pin.
     if(pass<6)for(let j=a.length-2;j>0;j--){
      const o=a[j],l=a[j-1],r=a[j+1]
      if(o.free){flex(g,o,l,r);continue}
      q.subVectors(l.p,l.r).add(w.subVectors(r.p,r.r)).multiplyScalar(.5)
      o.p.addScaledVector(q.add(o.r).sub(o.p),g.curl?.094:g.tail?.258:.164)
     }
     for(let j=a.length-1;j>0;j--)satisfy(g,a[j-1],a[j],.81)
     if(support){
      // The material coordinate is between two guide samples. Keep
      // the scalp end anchored and both free lengths under gravity.
      const {i,k,goal}=support,A=a[i],B=a[i+1]
      const left=i?(1-k)*A.mobility:0,right=k*B.mobility
      const w=Math.max(.09,left*(1-k)+right*k)
      q.lerpVectors(A.p,B.p,k).sub(goal).clampLength(0,Math.min(9,B.d*.64))
      if(left)A.p.addScaledVector(q,-left/w)
      B.p.addScaledVector(q,-right/w)
     }
     for(let j=1;j<a.length;j++){
      const o=a[j],p=o.p
      if(held&&held.id===g.id){
       const weight=Math.exp(-((o.u-held.u)**2)/.041)
       p.lerp(u.copy(held.origins[j]).add(held.pull),.48*weight*footSoft(.02,.26,o.u))
      }
      satisfy(g,a[j-1],o,1)
      if(g.swing&&pass===passes-1){
       const prev=a[j-1].p,l=prev.distanceToSquared(p),bound=o.d*1.014
       if(l>bound*bound)p.lerp(prev,1-bound/Math.sqrt(l))
      }
      const pad=o.pad??g.depth*(.42+.49*(1-footSoft(.6,1,o.u)))+.56
      braces(g,o,pad,pass===0&&step===0||pass===passes-1&&step===n-1)
     }
    }
    if(support){
     // Contact proxies include the whole width of a lock. Absorb
     // their small residual at the picked strands, feathered over
     // adjacent samples so a pull cannot kink the last segment.
     const {i,k,goal}=support
     q.lerpVectors(a[i].p,a[i+1].p,k).sub(goal)
     const r=Math.min(g.depth*.86+1.5,a[i+1].d*.46)
     q.clampLength(0,r)
     for(let j=Math.max(i-3,1);j<Math.min(i+5,a.length);j++){
      const w=footSoft(4,0,Math.max(i-j,j-i-1))*footSoft(0,3,j)
      a[j].p.addScaledVector(q,-w)
     }
    }
    for(let j=1;j<a.length;j++){
     const o=a[j],p=o.p
     o.v.subVectors(p,o.last).multiplyScalar(1/h)
     if(g.swing)o.v.clampLength(0,14)
     if(-p.dot(force)+m[14]<o.support+.16)o.v.multiplyScalar(.54)
     error=Math.max(error,o.v.lengthSq())
    }
   }
  }
  last.copy(now)
  still=!held&&!moved&&error<.00032?still+1:0
  stats.steps+=n;stats.moves++
  stats.relaxed=still>12
  before=t;gap=error
  return true
 }
 function grip(tuft){
  const pin={id:tuft.id,u:tuft.u,pull:new V(),origins:guides[tuft.id].nodes.map(o=>o.p.clone())}
  const R=clamp(guides[pin.id].arc*1.07,86,232)
  return {R,revert(){if(held===pin)held=null},deform(delta,twist){
   const m=last.elements
   u.set(delta.x,-delta.y,delta.z)
   pin.pull.set(m[0]*u.x+m[1]*u.y+m[2]*u.z,m[4]*u.x+m[5]*u.y+m[6]*u.z,m[8]*u.x+m[9]*u.y+m[10]*u.z)
   pin.pull.addScaledVector(v.set(1,.075,.37),Math.sin(twist||0)*6.3)
   held=pin
  }}
 }
 return {solve,fit,grip,stats,wake(){still=0},get shield(){return lift>=0?shield:null},get gap(){return gap},get moving(){return still<=12}}
}

// The styled sections keep their own surface for picking. A secondary
// material address on the original chart is used by tools and saved
// strokes, which otherwise lose their identity when the cut is changed.
function makeCoiffure(T,parent,dyes,locks,rest,bind,plane,surfaceIndex){
 let current=null,motion=null,mesh=null,version=-1,marks=-1,records,wrap,hat
 const local=new T.Vector3(),bary=new T.Vector3(),pts=[new T.Vector3(),new T.Vector3(),new T.Vector3()]
 const nativeGrip=locks.grip
 locks.grip=(q,skull)=>q.tuft&&motion?motion.grip(q.tuft):nativeGrip(q,skull)
 function address(g,u){
  const path=g.nodes,at=Math.min(g.count-1,Math.floor(u*g.count))
  const a=path[at].r,b=path[at+1].r
  local.lerpVectors(a,b,u*g.count-at)
  const t=Math.atan2(local.x,local.z)
  const zone=g.zone,sign=zone===1?-1:1
  const theta=zone===0?clamp(t,-.72,.72):zone===3?Math.sign(t||1)*Math.max(1.75,Math.abs(t)):
   sign*clamp(Math.abs(t),.78,1.57)
  const high=zone===0?59:zone===3?93:89
  const y=zone===0?lerp(16,high,u):lerp(31,high,u)
  let best=Infinity,id=-1
  const x=39*Math.sin(theta),z=40*Math.cos(theta)
  for(let j=0;j<hairSamples.end;j++){
   if(locks.field[j]<=0)continue
   const k=3*j,dx=rest[k]-x,dy=rest[k+1]-y,dz=rest[k+2]-z
   const score=dx*dx+dy*dy+dz*dz
   if(score<best){best=score;id=j}
  }
  return id
 }
 // Segment boxes are updated during skinning. Ignore clipped ends even
 // when the chart underneath has not changed. Only the solid is pickable.
 const ray=new T.Ray(),inverse=new T.Matrix4()
 function cast(rc,hits){
  if(!mesh.visible)return
  ray.copy(rc.ray).applyMatrix4(inverse.copy(mesh.matrixWorld).invert())
  const src=mesh.geometry,range=src.drawRange,from=range.start,size=range.count
  try{
   for(const g of current.guides){
    if(!ray.intersectsBox(g.bounds))continue
    src.setDrawRange(g.face,g.size)
    const start=hits.length
    T.Mesh.prototype.raycast.call(mesh,rc,hits)
    if(g.snip>=1&&plane.value.x<=0)continue
    let to=start
    for(let j=start;j<hits.length;j++){
     const h=hits[j],at=mesh.worldToLocal(local.copy(h.point))
     if(plane.value.x>0&&at.y/.955+52<plane.value.x)continue
     const {a,b,c}=h.face,P=src.attributes.position,W=src.attributes.trimState
     T.Triangle.getBarycoord(at,pts[0].fromBufferAttribute(P,a),pts[1].fromBufferAttribute(P,b),pts[2].fromBufferAttribute(P,c),bary)
     if(W.getX(a)*bary.x+W.getX(b)*bary.y+W.getX(c)*bary.z<=.55)hits[to++]=h
    }
    hits.length=to
   }
  }finally{src.setDrawRange(from,size)}
 }
 function pick(h){
  const {a,b,c}=h.face,P=current.geometry.attributes.position
  const id=current.ids[2*a],g=current.guides[id]
  T.Triangle.getBarycoord(mesh.worldToLocal(local.copy(h.point)),
   pts[0].fromBufferAttribute(P,a),pts[1].fromBufferAttribute(P,b),pts[2].fromBufferAttribute(P,c),bary)
  const u=clamp(bary.x*current.ids[2*a+1]+bary.y*current.ids[2*b+1]+bary.z*current.ids[2*c+1],0,1)
  const i=address(g,u),k=3*i,x=bind[k],y=bind[k+1],z=bind[k+2]
  const anchor=[i,i,i,1,0,0,surfaceIndex.version,z,0]
  return {x,y,skinZ:z,depthZ:z,p:0,region:0,hair:true,back:z<0,c:spine,n:spine.head,anchor,tuft:{id,u,tri:[a,b,c,bary.x,bary.y,bary.z],zone:g.zone,ordinal:g.ordinal,style:s.visage.hair[g.zone].cut},fabric:false}
 }
 // Preserve the exact triangle hit on a styled strand. The scalp
 // chart is only the address for saves and surface restoration.
 function anchor(stamp,pos,n){
  if(!mesh||!stamp.tri||s.visage.hair[stamp.zone]?.cut!==stamp.style)return false
  const guide=current.guides[stamp.id]
  if(!guide||guide.zone!==stamp.zone||guide.ordinal!==stamp.ordinal||stamp.u>guide.snip+.024)return false
  const a=stamp.tri,A=current.geometry.attributes
  pos.setScalar(0);n.setScalar(0)
  for(let k=0;k<3;k++){
   const j=a[k]
   if(j<0||j>=A.position.count||current.ids[2*j]!==stamp.id)return false
   pos.addScaledVector(local.fromBufferAttribute(A.position,j),a[k+3])
   n.addScaledVector(local.fromBufferAttribute(A.normal,j),a[k+3])
  }
  pos.applyMatrix4(mesh.matrix);n.transformDirection(mesh.matrix)
  return Number.isFinite(pos.lengthSq())&&n.lengthSq()>.5
 }
 function traceMarks(){
  if(records===s.marks&&markRevision===marks)return
  marks=markRevision;records=s.marks
  const layer=current.geometry.attributes.trimState,ids=current.ids
  for(const g of current.guides)g.snip=2
  const traces=records.filter(m=>m.hair&&m.trace?.length&&(m.etch||m.i===5||m.i===1||m.i===0||m.i===7||m.i===19))
  layer.array.fill(0)
  if(traces.length)for(const g of current.guides){
   let snip=2,heat=2
   for(const m of traces){
    const stamp=m.tuft
    if(stamp){
     if(g.zone!==stamp.zone||stamp.ordinal!==g.ordinal||stamp.style!==s.visage.hair[g.zone].cut)continue
     if(m.etch){
      const dose=m.trace[0][3]
      heat=Math.min(heat,stamp.u+.28*(1-dose))
      snip=Math.min(snip,lerp(1.04,Math.max(.094,stamp.u-.07),dose))
     }else if(m.i===5)heat=Math.min(heat,stamp.u)
     else snip=Math.min(snip,stamp.u)
    }else{
     const id=g.chart??=address(g,.73)
     for(const p of m.trace)if(p&&Math.hypot(p[0]-bind[id*3],p[1]-bind[id*3+1],p[2]-bind[id*3+2])<7){
      if(m.etch)snip=Math.min(snip,lerp(1.04,.68,p[3]))
      else if(m.i===5)heat=.71
      else snip=.68
      break
     }
    }
   }
   g.snip=snip
   for(let j=g.from;j<g.to;j++){
    const u=ids[2*j+1]
    layer.array[2*j]=footSoft(snip-.025,snip+.019,u)
    layer.array[2*j+1]=footSoft(.264,0,Math.abs(heat-u))*.95
   }
  }
  layer.needsUpdate=true
 }
 function refresh(lining,band){
  hat=lining;wrap=band
  if(version!==dyes.cutVersion){
   version=dyes.cutVersion
   const cut=s.visage?cutLibrary(s.visage.hair):[]
   if(mesh){
    parent.remove(mesh)
    mesh.traverse(o=>{o.geometry.dispose();o.material.dispose();o.customDepthMaterial?.dispose()})
    mesh=null;motion=null;current=null
   }
   if(cut.length){
    current=carveLocks(T,cut)
    motion=hangLocks(T,current)
    mesh=new T.Mesh(current.geometry,brushedLocks(T,dyes,plane))
    mesh.matrixAutoUpdate=false;mesh.name='发束 · 分层梳理'
    mesh.castShadow=mesh.receiveShadow=true
    mesh.userData.pick=pick;mesh.raycast=cast
    mesh.customDepthMaterial=lockVeil(T,dyes,plane,true)
    const veil=new T.Mesh(current.wisps,lockVeil(T,dyes,plane))
    veil.name='轻纱发丝';veil.userData.binding=true;veil.raycast=()=>{}
    veil.receiveShadow=true;veil.renderOrder=6
    mesh.add(veil)
    mesh.visible=false
    parent.add(mesh)
    marks=-1;records=null
   }
  }
  motion?.fit(hat,wrap)
 }
 function pose(t,m,inside){
  if(!mesh)return
  mesh.visible=!inside
  if(inside)return
  mesh.matrix.fromArray(m);mesh.matrixWorldNeedsUpdate=true
  if(motion.solve(t,m))current.transport(motion.shield)
  traceMarks()
 }
 return {pose,refresh,anchor,get mesh(){return mesh},get sculpt(){return current},get motion(){return motion}}
}
