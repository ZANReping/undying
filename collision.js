// Rounded line segments live in bed space. Each material point has a
// coordinate along its bone (k), plus optional lateral and depth offsets.
// Both contact impulses and gravity use the same height axis as skinning.
// Both the scan and its contact model follow a smooth joint centreline.
// Sampling a hard elbow here would leave a spherical obstacle at the bone
// pivot after the visible tissue had already followed the flexed arc.
function hingeSpan(arm,distal,left,right){
 return Math.min(distal?(arm?12:18):arm?19:96,left,right)
}
// A rolling knee has a compact condylar radius even in full flexion.
// The patella tracks the forward side of that arc. Glide of the tibia
// leaves room for the contracting calf and hamstrings on the inside.
// Store one curve per hinge, shared by its skin and contact samples.
function kneeCurve(k,span,angle){
 const half=Math.min(angle*.5,1.566),c=Math.cos(half),s=Math.sin(half)
 // The inner skin still has room to turn at a right angle. As the
 // tibia rolls past the condyles and contact takes over, the effective
 // radius drops instead of stretching a large loop out of the knee.
 const roll=footSoft(.29,.79,half)*footSoft(1.29,.84,half)
 const radius=19.2+8.2*roll+2.2*footSoft(.89,1.32,half)
 const edge=k.edge=Math.min(Math.max(13,radius*half),span*.62)
 k.halfAngle=half
 k.width=Math.min(span*.2,edge*.47,8)
 k.invCos=1/Math.max(.001,c);k.invSin=1/Math.max(.0001,s)
 k.curveRadius=edge/Math.max(.0001,half)
 const d=k.curveRadius*(1-c)
 // Limit only the migration of the joint centre. Short residual
 // sections still end tangent to both uncut bone axes.
 const glide=6.2*Math.tanh(d*k.invCos/6.2)
 k.advance=lerp(d*k.invCos,glide,footSoft(0,29,span-edge))
 k.fade=1/Math.max(.001,span-edge)
 const side=k.curveRadius*s*k.invCos-edge,depth=(k.advance+d)*k.invSin-edge
 k.near=.5*(depth-side);k.far=.5*(depth+side)
}
function kneeArc(out,k,delta){
 const m=Math.abs(delta),theta=k.halfAngle
 let a=0,b=0,w=delta>0?1:0
 if(theta<.002){
  if(m<k.edge){
   w=.5+.5*delta/k.edge
   a=b=k.edge*.25*(1-m/k.edge)**2
  }
 }else if(m<k.edge){
  const alpha=delta*theta/k.edge
  const u=Math.sin(alpha)*k.invCos,v=Math.cos(alpha)
  const side=k.curveRadius*u,depth=(k.advance+k.curveRadius*(1-v))*k.invSin
  a=.5*(depth-side)+Math.min(delta,0)
  b=.5*(depth+side)-Math.max(delta,0)
  w=.5+.5*Math.tan(alpha)*k.invSin/k.invCos
 }else{
  const t=Math.max(0,1-(m-k.edge)*k.fade),f=t*t*(3-2*t)
  a=(delta<0?k.far:k.near)*f
  b=(delta<0?k.near:k.far)*f
 }
 // Ease curvature over the two tangent contacts. The normals of a
 // narrow triangle crossing a contact now rotate continuously as the
 // patella glides, instead of immediately switching to a rigid frame.
 if(theta>=.002&&Math.abs(m-k.edge)<k.width){
  const t=k.edge+k.width-m
  const dir=theta-t*t/(4*k.width*k.curveRadius)
  w=.5+.5*Math.sign(delta)*Math.tan(dir)*k.invSin/k.invCos
 }
 out.prox=a;out.dist=b;out.w=w
}
// The rolling curve transports a section without inverting the skin.
// In deep flexion it is only a material reference. In the bisector
// frame the posterior thigh and calf approach from opposite sides.
// Estimate the clearance between the two shafts, then distribute the
// overlap into a contact patch and a transverse bulge. This also works
// with a rotated pelvis and a free limb on an arbitrary support.
function kneeCore(y){return 10.7-5.3*footSoft(22,62,y)}
function kneeThickness(y){return 26+9*footSoft(9,41,y)-2*footSoft(62,92,y)}
function kneeOverlap(y,slope){
 const core=kneeCore(y)
 return Math.max(0,kneeThickness(y)-2*Math.sqrt((slope*y)**2+core*core))
}
function kneeLoad(k,id,a,m,b,span){
 k.loaded=k.halfAngle>.85&&span>42
 if(!k.loaded)return
 const z=nodeHeight(id,m),px=m.x-a.x,py=m.y-a.y,pz=z-nodeHeight(id,a)
 const qx=b.x-m.x,qy=b.y-m.y,qz=nodeHeight(id,b)-z
 const p=1/Math.hypot(px,py,pz),q=1/Math.hypot(qx,qy,qz)
 let x=px*p+qx*q,y=py*p+qy*q,h=pz*p+qz*q,L=Math.hypot(x,y,h)
 if(!(L>.003)){k.loaded=false;return}
 const o=k.contact??={}
 o.x=m.x;o.y=m.y;o.z=z
 o.compact=.191*footSoft(1.017,1.438,k.halfAngle)*footSoft(42,85,span)
 o.xx=x/L;o.xy=y/L;o.xz=h/L
 x=qx*q-px*p;y=qy*q-py*p;h=qz*q-pz*p;L=Math.hypot(x,y,h)
 o.yx=x/L;o.yy=y/L;o.yz=h/L
 o.zx=o.xy*o.yz-o.xz*o.yy;o.zy=o.xz*o.yx-o.xx*o.yz;o.zz=o.xx*o.yy-o.xy*o.yx
 const soft=clamp((s.softness??100)*.01,.45,1.55)
 if(k.lastAngle===k.halfAngle&&k.lastSpan===span&&k.lastSoft===soft)return
 k.lastAngle=k.halfAngle;k.lastSpan=span;k.lastSoft=soft
 const table=o.loads??=new Float64Array(194)
 const c=1/k.invCos,t=1/k.invSin
 const onset=footSoft(.85,1.24,k.halfAngle)*footSoft(42,85,span)
 const taper=Math.min(85,span-9)
 const lateral=k.curveRadius*t-k.edge*c,reach=k.advance+k.curveRadius*(1-c)
 for(let i=0;i<=96;i++){
  const u=k.edge+Math.max(0,i-reach)/t
  const reference=c*u+lateral*footSoft(span,k.edge,u)
  const joint=kneeCore(i)
  const center=Math.sqrt((c*i/t)**2+joint*joint)
  const ease=onset*footSoft(13,45,i)*footSoft(taper,taper-29,i)
  const thickness=kneeThickness(i)
  const pressure=footSoft(0,14,thickness-2*center)
  table[2*i]=Math.max(0,reference-center)*ease
  table[2*i+1]=pressure*ease*(.068+.069*soft)
 }
}
function kneeLocal(k,d){
 const o=k.contact,v=k.local??={}
 undoBody(v,d,o.x,o.y,o.z,278)
 const x=v.x+d.x,y=v.y+d.y,z=v.z+d.z
 bodyVector(v,d,o.xx,o.xy,o.xz,true,278)
 v.xx=v.x;v.xy=v.y;v.xz=v.z
 bodyVector(v,d,o.yx,o.yy,o.yz,true,278)
 v.yx=v.x;v.yy=v.y;v.yz=v.z
 bodyVector(v,d,o.zx,o.zy,o.zz,true,278)
 v.zx=v.x;v.zy=v.y;v.zz=v.z
 v.x=x;v.y=y;v.z=z;v.loads=o.loads;v.compact=o.compact
 return v
}
// A smooth positive slope through the two-sided contact keeps material
// points ordered even under full load. Transform normals by the inverse
// transpose of the same map, including the change of load along the fold.
function kneePress(o,p,n){
 const u=p.x-o.x,v=p.y-o.y,w=p.z-o.z
 const y=u*o.yx+v*o.yy+w*o.yz
 if(y>=85)return
 const i=Math.max(0,y|0),r=i*2,a=o.loads
 const dm=a[r+2]-a[r],db=a[r+3]-a[r+1]
 const m=a[r]+(y-i)*dm,b=a[r+1]+(y-i)*db
 // The carrying arc protects the inner fold. Its outer diameter must
 // not grow to twice the width of the articular surfaces with it.
 const t=clamp((44-y)/31,0,1),shrink=o.compact*t*t*(3-2*t)
 if(m===0&&b===0&&shrink===0)return
 const x=u*o.xx+v*o.xy+w*o.xz,z=u*o.zx+v*o.zy+w*o.zz
 const l=x-m,h=x+m,L=Math.sqrt(l*l+4.41),H=Math.sqrt(h*h+4.41)
 const g=clamp((Math.abs(x)-15)/22,0,1),k=.465*(1-.095*g*g*(3-2*g))
 const dk=-.465*.095*6*g*(1-g)*Math.sign(x)/22,A=1+.13*b-shrink,X=x+k*(L-H)
 // The skin between the two condyles gathers inwards, with a
 // short fold on each side. The pressure dies away where the two
 // free surfaces separate. This is a transverse strain only.
 const a0=clamp((y-10)/12,0,1),a1=clamp((46-y)/24,0,1)
 const up=a0*a0*(3-2*a0),down=a1*a1*(3-2*a1)
 const g0=Math.max(0,1-x*x/209),gather=o.compact*up*down*g0
 const B=1+b-gather*g0
 const dx=X*A-x,dz=z*(B-1)
 p.x+=o.xx*dx+o.zx*dz;p.y+=o.xy*dx+o.zy*dz;p.z+=o.xz*dx+o.zz*dz
 if(!n)return
 const nx=n.x*o.xx+n.y*o.xy+n.z*o.xz,nz=n.x*o.zx+n.y*o.zy+n.z*o.zz
 const dB=db-o.compact*g0*g0*(.5*a0*(1-a0)*down-.25*a1*(1-a1)*up)
 const fz=nz/B,fx=(nx-fz*z*4*x*gather/209)/((1+k*(l/L-h/H)+dk*(L-H))*A)
 const fy=fx*(k*(l/L+h/H)*dm*A-X*(.13*db+o.compact*6*t*(1-t)/31))-fz*z*dB
 n.x+=o.xx*(fx-nx)+o.yx*fy+o.zx*(fz-nz)
 n.y+=o.xy*(fx-nx)+o.yy*fy+o.zy*(fz-nz)
 n.z+=o.xz*(fx-nx)+o.yz*fy+o.zz*(fz-nz)
 const inv=1/Math.sqrt(Math.max(1e-14,n.x*n.x+n.y*n.y+n.z*n.z))
 n.x*=inv;n.y*=inv;n.z*=inv
}
function hingeFillet(span,delta,arm,distal){
 const t=.5*(1+delta/span)
 return (span*(2-t)*t*t*t-Math.max(delta,0))*(distal?(arm?.73:.91):.79)
}
// A loose skull bears on the cranium, cheek, jaw and the short
// remaining nape. The hair at the crown adds a thin compressible
// layer. The loose ends are displaced by contacts, not load-bearing.
const skullCore=[
 [.45,-7,2.4,32.8],[.45,-15,1.9,30.5],[.45,-5,-11.3,23.6],
 [.45,3,21.9,16.9],[.45,22,14.9,17.7],[.45,25,1.6,12.7],
 [.45,30.5,-11,10.1],
 ...[-1,1].flatMap(d=>[[.45+17*d,0,2.6,16.8],[.45+17*d,16.6,12.6,15.3],
  [.45+19*d,-8,-6.8,15.2],[.45+19*d,8,-9,13.4]])
]
function createContacts(){
 const sim=simulation,groups=[]
 sim.chains=ids.flatMap(id=>rig[id].parts)
 sim.dynamic=sim.chains.filter(c=>!c.socket&&!c.gone)
 function group(tag,c=null,e=null,i=-1){
  const g={tag,c,e,i,body:!e,thigh:i===0&&c?.id>=5&&!c.free,points:[],spans:[],
   hiddenSocket:false,off:false,candidates:[],x0:0,x1:0,y0:0,y1:0,z0:0,z1:0,previous:e?null:new Float64Array(10)}
  groups.push(g);return g
 }
 function point(g,k,u=0,v=0,h=0){
  const p={k,u,v,h,x:0,y:0,z:0,extra:0,arc:null,section:null,fillet:0,radius:0,lock:0,jaw:0}
  g.points.push(p);return p
 }
 function connect(g,a,b,r,kind=''){
  // Keep the same layout for every live capsule, including the digits.
  // The bounds and pair loops visit this structure thousands of times.
  const v={g,a,b,r,kind,base:r,start:a,end:b,digit:null,toe:null,tip:null,
   phalanx:0,startAt:0,sense:null,length:0,x:0,y:0,z:0,l2:0,x0:0,x1:0,y0:0,y1:0,z0:0,z1:0}
  g.spans.push(v);return v
 }
 // Widths measured on the posed scan. The off-axis heel, toe pad and
 // thumb cannot be represented by a single capsule through the wrist.
 const arm=[[128,11.3],[154,11.1],[174,9.89],[184,9.34],[193,9.03],[202,9.25],
  [212,9.87],[234,8.36],[247,6.62],[254,6.16],[263,5.98]]
 // Match the area of each ellipse, using both the front and the
 // lateral section. The hip centre is inset to clear the torso seam.
 const leg=[[278,23.3],[302,23.49],[318,22.20],[339,20.28],[363,17.64],[376,15.4],[386,13.42],
  [392,12.52],[405,13.07],[415,14.58],[431,16.3],[453,15.2],[482,11.1],[499,8.56],[509,7.68],[518,7.65]]
 // Measured asymmetry at the hinge. The widest part of the calf and
 // the patella are offset in different directions. Do not sweep the
 // calf radius over the whole joint or inflate the back of the knee.
 const sideAt=(hand,h)=>hand?-.55*footSoft(163,180,h)*footSoft(206,188,h):h<372?
  .54*footSoft(278,330,h)*footSoft(372,337,h):
  2.3*footSoft(396,439,h)*footSoft(499,451,h)-1.26*footSoft(372,386,h)*footSoft(415,398,h)+.37*footSoft(486,509,h)
 const depthAt=(hand,h)=>hand?1.93*footSoft(160,183,h)*footSoft(200,184,h)-.62*footSoft(191,210,h)*footSoft(228,214,h):
  -1.71*footSoft(366,386,h)*footSoft(415,400,h)+.44*footSoft(483,510,h)
 for(const c of sim.chains){
  const id=c.id,hand=id<3,d=side(id),wrist=joints[id][2]
  c.nodes.forEach((n,j)=>n.invMass=c.free?1:!j||c.socket?0:(hand?1:.74)*(1+.16*j))
  // A span is cut short on either side of a new plane. No probe can
  // inherit the motion of an edge belonging to a different body.
  const arcs=c.edges.map((e,i)=>{
   if(i===0)return null
   const a=c.edges[i-1].a,m=e.a,b=e.b,distal=m.by===wrist
   const left=m.by-a.by,right=b.by-m.by
   return {a,m,b,distal,left:1/left,right:1/right,span:hingeSpan(hand,distal,left,right),x:0,y:0,z:0,sections:new Map()}
  })
  c.arcs=arcs
  c.contactState=new Float64Array(4*c.nodes.length)
  c.edges.forEach((e,i)=>{
   e.pad??=padding();e.lastSpeed??=0;e.flex??=0;e.flexSpeed??=0
   const g=group('limb',c,e,i),start=e.a.by,end=e.b.by
   if(!hand&&!c.free)e.deckGroup=g
   const along=(h,x=0,z=0)=>point(g,clamp((h-start)/(end-start),0,1),x*d,z)
   if(c.socket&&c.after?.rootJoint)g.hiddenSocket=true
   if(hand&&c.before?.rootJoint&&i===0){
    const cap=along(start,-1.4,0);cap.extra=-6.7
    connect(g,cap,along(start+3),11.6,'shoulder')
   }
   if(start<wrist-2){
    const rows=hand?arm:leg
    for(let j=1;j<rows.length;j++){
     const [y0,r0]=rows[j-1],[y1,r1]=rows[j]
     let lo=Math.max(y0,start),hi=Math.min(y1,end)
     if(lo>=hi)continue
     const r=lerp(r0,r1,((lo+hi)*.5-y0)/(y1-y0))

     if(start===lo&&c.free)lo+=Math.min(r*.62,(hi-lo)*.54)
     if(end===hi&&c.after&&i===c.edges.length-1)hi-=Math.min(r*.58,(hi-lo)*.54)
     connect(g,along(lo,sideAt(hand,lo),depthAt(hand,lo)),along(hi,sideAt(hand,hi),depthAt(hand,hi)),r,hand&&y0===128?'sleeve':'')
    }
    // Small anterior pads fill the local projection, independently
    // of the narrower lateral silhouette. Keep split ends clear.
    if(!hand&&start<=392&&end>=392){
     if(start<=380&&end>=392&&!(c.after&&i===c.edges.length-1)){
      connect(g,along(380,-1.7,8.45),along(392,-2.51,11.29),5.94,'patella')
      connect(g,along(380,4.15,-2.76),along(392,4.07,-2.93),10.62,'condyle')
      if(id===6)connect(g,along(380,-7.6,5.2),along(392,-7.45,5.7),7.53,'medial')
     }else if(start===392&&end>=405&&!(c.free&&!i)){
      connect(g,along(392,-2.51,11.29),along(405,-1.87,9.51),5.94,'patella')
      connect(g,along(392,4.07,-2.93),along(405,3.42,-2.28),10.62,'condyle')
      if(id===6)connect(g,along(392,-7.45,5.7),along(405,-6.75,5.1),7.53,'medial')
     }
    }
    // The carpal cross-section is deep and narrow. A small dorsal
    // and palmar span fill that axis without widening the wrist.
    if(hand&&start<=254&&end===263&&!(c.after&&i===c.edges.length-1)){
     connect(g,along(254,0,2.51),along(263,0,5.61),4.2,'carpus')
     connect(g,along(254,0,-2.63),along(263,0,-4.25),4.19,'carpus')
    }
   }else if(end<joints[id][3]){
    // The plane may leave a short piece of the palm or heel on the
    // proximal side. Only the distal piece may carry the articulated tips.
    connect(g,along(start),along(end),hand?6.58:8.84,hand?'palm':'heel')
   }else if(hand){
    e.palm=g
    const q=articulation.make(e)
    connect(g,along(265,0,.52),along(279,0,2.46),6.21,'palm')
    connect(g,along(268,-4,-.48),along(283,-7.3,4.32),5.16,'palm')
    connect(g,along(268,5.35),along(281,7,1.81),5.09,'palm')
    for(const span of g.spans)if(span.kind==='palm')articulation.mount(q,span)
    e.thenar=connect(g,along(270,-5.76,-4.12),along(278,-10.75,-5.91),4.03,'palm')
    articulation.sense(e.thenar,q,4)
    // Each phalanx follows its simulated bend and fan. The endpoint
    // offsets are expressed in the palm frame, so they remain valid as
    // the constraint solver translates, twists and tilts the whole hand.
    e.contacts=handBones.map(([x,h,z,r,spread,lens],digit)=>{
     let prev=along(wrist+h,x,z)
     const root=prev,tips=lens.map((L,j)=>{
      const tip=along(wrist+h,x,z)
      const span=connect(g,prev,tip,r*(1-.107*j),'digit')
      articulation.sense(span,q,digit,j+1)
      span.phalanx=j;span.digit=digit;span.startAt=j?lens.slice(0,j).reduce((a,b)=>a+b):0;span.length=L
      prev=tip;return tip
     })
     tips.root=root;return tips
    })
    fingerVolumes(e)
   }else{
    fitFootVolumes(e,along,(a,b,r,kind)=>connect(g,a,b,r,kind))
    if(start===wrist&&!(c.free&&!i))
     connect(g,along(518,-3.75,2.1),along(524,-4.63,1.58),5.11,'malleolus')
   }
   for(const p of g.points){
    if(p.extra)continue
    const y=lerp(start,end,p.k)
    for(const j of [i,i+1]){
     const arc=arcs[j]
     if(!arc||Math.abs(y-arc.m.by)>=arc.span)continue
     p.arc=arc;p.fillet=hingeFillet(arc.span,y-arc.m.by,hand,arc.distal)
     // A section has one transported cross-axis on either side of
     // the bend, even if two probes come from different links.
     if(!hand||p.u||p.v){
      const h=arc.m.by
      let f=arc.sections.get(y)
      if(!f)arc.sections.set(y,f={delta:y-h,w:footSoft(h-arc.span,h+arc.span,y),
       roll:hand?footSoft(joints[id][1]+2,wrist+6,y):footSoft(joints[id][0],wrist,y)})
      p.section=f
      // The forearm landmarks were measured with the palm at rest.
      // The palm and fingers themselves are in the unrolled hand frame.
      if(hand&&end===wrist){
       const theta=d*1.492*f.roll
       const u=p.u*Math.cos(theta)-p.v*Math.sin(theta)
       p.v=p.u*Math.sin(theta)+p.v*Math.cos(theta)
       p.u=u
      }
     }
     break
    }
   }
  })
 }
 const limbCount=groups.length
 function still(g,r,x0,y0,z0,x1,y1,z1,kind=''){
  return connect(g,point(g,0,x0,y0,z0),point(g,0,x1,y1,z1),r,kind)
 }
 const head=group('head',neckJoint.mark?neckJoint.body:null)
 neckJoint.volume=head
 // Fitted to the outer envelope of this scan. Each sphere covers a
 // different patch of the scalp, fringe, cheeks, jaw or nape.
 for(const [x,y,z,r] of neckJoint.mark?skullCore:scanRefinement.head){
  const p=point(head,0,x,y,z)
  p.radius=r
  if(!neckJoint.mark)p.lock=clamp((Math.abs(x)+.52*r-17)/15,0,1)*clamp((y+14)/47,0,1)
  p.jaw=clamp((y+r-25)/15,0,1)*clamp((z+r-16)/10,0,1)*clamp((29-Math.abs(x))/19,0,1)
  connect(head,p,p,r)
 }
 // A shaft sliding beside the head bears against the skull under
 // the hair. Keep the original outer envelope for the hand and
 // general contacts. Fit the inner spheres only when needed.
 if(!neckJoint.mark){
  const core=head.core={points:[],spans:[],dirty:true}
  for(const [x,y,z,r] of skullCore){
   const p=point(core,0,x,y,z)
   p.jaw=clamp((y+r-25)/15,0,1)*clamp((z+r-16)/10,0,1)*clamp((29-Math.abs(x))/19,0,1)
   connect(core,p,p,r).g=head
  }
 }
 const body=group('trunk')
 // Keep the upper cap of the neck on its own side of the cut plane.
 const neckPad=neckJoint.mark?[neckLine+11,0,4,11]:[106,0,4,14]
 for(const [y,half,z,r] of [neckPad,[124,21,2,16.4],[142,14,6,23.7],
     [157,12,8,24.8],[174,12.2,2.4,18.9],[188,11.25,2.06,16.6],[202,12.2,1.92,17.73],
     [214,14.2,1.86,20.2],[226,16.3,.96,22.25],[238,18.7,.5,24.1],
     [250,21.7,-.36,25.35],[262,24.4,-1.72,25.4],[274,25.3,-2.85,24.1]]){
  still(body,r,-half,y,z,half,y,z,y>=174&&y<=202?'flank':'')
 }
 // Two posterior pads follow the separate muscle bellies. Keep the
 // sagittal groove, the front and the iliac crest at their own depths.
 for(const sign of [-1,1])for(const [y,x,z,r] of [
  [246,17,-14.4,15.84],[259,19.1,-17.62,17.37],[269,20.4,-16.7,17.07]]){
  const h=point(body,0,sign*x,y,z)
  connect(body,h,h,r,'seat')
 }
 // The fitted front has two oblique slopes and a shorter, rounded
 // return to the lower band. Leave the central channel unfilled.
 for(const d of [-1,1]){
  const v=still(body,17.8,d*18.2,146,17.1,d*18.2,154,18.6,'rib')
  v.start.pad=v.end.pad=bodyTissue.patches[+(d>0)].ribPad
 }
 still(body,10.4,0,146,30.8,0,204,31,'tie')
 const skirt=group('skirt')
 for(const [y,h,r] of [[232,19,30],[256,22,32],[282,24,34],[308,26,35],[329,28,33.5]]){
  still(skirt,r,-h,y,4,h,y,4,'skirt')
 }
 sim.pairs=[]
 for(let i=0;i<limbCount;i++)for(let j=i+1;j<groups.length;j++){
  const a=groups[i],b=groups[j]
  // The socket is a kinematic obstacle for movable pieces, not a
  // second dynamic body pushing against the chest that carries it.
  if(a.c.socket&&(b.c?.socket||b.body&&!(b===head&&neckJoint.mark)))continue
  if(a.c===b.c&&Math.abs(a.i-b.i)<=1)continue
  if(b===skirt&&a.c.id>=5&&!a.c.free)continue
  sim.pairs.push([a,b])
 }
 if(neckJoint.mark)for(const g of groups)if(g.body&&g!==head)sim.pairs.push([head,g])
 sim.groups=groups;sim.limbCount=limbCount
 if(grab&&grab.c!==spine&&!sim.chains.includes(grab.c))grab=null
}

function fingerVolumes(e){
 const d=side(e.id),base=joints[e.id][2]-e.a.by,range=e.b.by-e.a.by
 const frames=handTracks(e)
 e.tracking=(e.tracking||0)+1
 for(let f=0;f<5;f++){
  const lengths=handBones[f][5],sample=frames[f]
  const root=e.contacts[f].root
  root.u=d*sample[0];root.v=sample[2];root.k=clamp((base+sample[1])/range,0,1)
  if(f===4){
   const join=e.thenar.end
   join.u=d*(sample[0]+.56);join.v=sample[2]-.64;join.k=root.k
  }
  let along=0
  for(let j=0;j<lengths.length;j++){
   along+=lengths[j]*2
   const k=Math.floor(along),t=along-k,i=k*digitStride,p=e.contacts[f][j]
   p.u=d*lerp(sample[i],sample[i+digitStride],t)
   p.v=lerp(sample[i+2],sample[i+digitStride+2],t)
   const h=base+lerp(sample[i+1],sample[i+digitStride+1],t)
   p.k=clamp(h/range,0,1);p.extra=h-range*p.k
  }
 }
}

// A shared guide for the cloth and its collision envelope. Evaluate the
// two upper-leg lines in material coordinates, including an early split.
function hipMotion(id){
 const {a,b}=rig[id].main.edges[0],scale=114/(b.by-a.by)
 const v=bodyVector({},pelvisShift(),b.x-a.x,b.y-a.y,nodeHeight(id,b)-nodeHeight(id,a),true,278)
 return {x:(v.x-(b.bx-a.bx))*scale,
  y:(v.y-(b.by-a.by))*scale+0.5,z:v.z*scale+11}
}
// The patella and carpal pads have a preferred direction. Transport it
// along the bending centreline instead of extending the axis of either
// rigid link through the hinge. All pads at one material row reuse it.
function orientHinge(c,h,i){
 const hand=c.id<3,p=c.edges[i-1],q=c.edges[i],x=p.volume,y=q.volume
 const elbow=hand?clamp(c.roll||0,-1.41,1.41)*.37:0
 const wrist=hand?wristAngle(c,q.roll||0):c.roll||0
 const knee=!hand&&!h.distal
 const carried=carryRoll(x.yaw,x.pitch,y.yaw,y.pitch)
 const angle=wrap(y.yaw-x.yaw)
 const flex=knee?Math.acos(clamp(x.sp*y.sp+x.cp*y.cp*Math.cos(angle),-1,1)):0
 if(knee){
  kneeCurve(h.knee??={},h.span,flex)
  kneeLoad(h.knee,c.id,h.a,h.m,h.b,h.span)
 }
 for(const a of h.sections.values()){
  if(knee){
   kneeArc(a,h.knee,a.delta)
   const l=a.prox*h.left,r=a.dist*h.right
   a.dx=(h.b.x-h.m.x)*r-(h.m.x-h.a.x)*l
   a.dy=(h.b.y-h.m.y)*r-(h.m.y-h.a.y)*l
   a.dz=y.dz*r-x.dz*l
  }
  const w=a.w
  const s=lerp(x.sy*x.cp,y.sy*y.cp,w),r=lerp(x.cy*x.cp,y.cy*y.cp,w)
  const yaw=Math.atan2(s,r),pitch=Math.atan2(lerp(x.sp,y.sp,w),Math.hypot(s,r))
  const adjust=carryRoll(x.yaw,x.pitch,yaw,pitch)-w*carried
  // The ankle shares the terminal roll gradient with the skin. A
  // malleolus lies on the blended section, not the rigid toe guide.
  let spin=hand&&!h.distal?elbow:lerp(elbow,wrist,a.roll)
  if(!hand&&h.distal)spin=lerp(spin,q.roll??wrist,footSoft(-19,7,a.delta))
  const roll=c.free?x.spin+carryRoll(x.yaw,x.pitch,yaw,pitch):
   spin+adjust+lerp(p.mount||0,q.mount||0,w)-(knee?thighWind(c,h.m.by+a.delta):0)
  const cr=Math.cos(roll),sr=Math.sin(roll),cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch)
  // On flexion the soft side of the elbow folds inward while
  // the bony posterior ridge stays in contact.
  a.fold=hand&&!h.distal?.5*footSoft(.29,1.32,h.x*h.x+h.y*h.y+h.z*h.z)*4*w*(1-w):0
  a.ux=cr*cy+sr*sy*sp;a.uy=cr*sy-sr*cy*sp;a.uz=sr*cp
  a.vx=-sr*cy+cr*sy*sp;a.vy=-sr*sy-cr*cy*sp;a.vz=cr*cp
 }
}
// Between two consecutive constraint iterations the digit transforms,
// growth and garment state cannot change. Skip a whole unchanged chain.
// The first pass, the post-digit pass and the final public bounds are
// always exact. Tiny residuals accumulate against the last computed pose.
function sameContacts(c,again){
 const cache=c.contactState
 // This cache lives only between iterations of the same step. The
 // pass after moving the fingers/toes and all public calls bypass it.
 // Length projection and final contact passes can reuse the bounds
 // only when the sampled coordinates match exactly.
 // A two-pointer twist changes the cross section even on a fixed axis.
 if(again&&c.mountWeight===c.contactMounted){
  const eps=again==='exact'?0:simulation.webLoad ? .001 : .00008
  let equal=true
  for(let i=0,k=0;i<c.nodes.length;i++,k+=4){
   const n=c.nodes[i],spin=i?c.edges[i-1].roll:c.roll
   if(i&&c.edges[i-1].contactMount!==c.edges[i-1].mount||
      cache[k+3]!== (spin||0)||Math.abs(cache[k]-n.x)>eps||
      Math.abs(cache[k+1]-n.y)>eps||Math.abs(cache[k+2]-(n.lift||0)-(n.z||0))>eps){equal=false;break}
  }
  if(equal)return true
 }
 c.contactMounted=c.mountWeight
 for(const e of c.edges)e.contactMount=e.mount
 for(let i=0,k=0;i<c.nodes.length;i++,k+=4){
  const n=c.nodes[i],spin=i?c.edges[i-1].roll:c.roll
  cache[k]=n.x;cache[k+1]=n.y;cache[k+2]=(n.lift||0)+(n.z||0);cache[k+3]=spin||0
 }
 return false
}
function reuseCollider(g,again,a,b,c,d,e,f,h,j,k,l){
 const p=g.previous
 if(again&&p[0]===a&&p[1]===b&&p[2]===c&&p[3]===d&&p[4]===e&&p[5]===f&&p[6]===h&&p[7]===j&&p[8]===k&&p[9]===l)return true
 p[0]=a;p[1]=b;p[2]=c;p[3]=d;p[4]=e;p[5]=f;p[6]=h;p[7]=j;p[8]=k;p[9]=l
 return false
}
function contactBounds(again=false){
 const sim=simulation,fit=dressFit(s.outfit),full=fit.blouse,light=fit.up>=3
 for(const c of sim.chains){
  if(c.parked){c.sameVolume=true;continue}
  mountRoll(c,true)
  c.sameVolume=sameContacts(c,again)
  if(c.sameVolume)continue
  for(let j=c.edges.length-1;j>=0;j--){
   const e=c.edges[j],v=e.volume??={},a=e.a,b=e.b
   // When the limb is mounted, its roll projection already needed the
   // exact same frame. Do not rerun the height, hypot and atan2 calls.
   if(c.mountWeight){
    v.z=e.axisHeight;v.dz=e.axisRise;v.yaw=e.axisYaw;v.pitch=e.axisPitch
   }else{
    v.z=nodeHeight(c.id,a);v.dz=nodeHeight(c.id,b)-v.z
    v.yaw=downAngle(a,b);v.pitch=Math.atan2(v.dz,dist(a,b))
   }
   v.cy=Math.cos(v.yaw);v.sy=Math.sin(v.yaw);v.cp=Math.cos(v.pitch);v.sp=Math.sin(v.pitch)
   if(c.free){
    if(e.foot)transportFoot(e,v.yaw,v.pitch)
    const next=c.edges[j+1]?.volume
    v.spin=next?next.spin+carryRoll(next.yaw,next.pitch,v.yaw,v.pitch):e.roll??c.roll??0
   }
  }
  for(let j=1;j<c.arcs.length;j++){
   const h=c.arcs[j],{a,m,b,left,right}=h
   h.x=(b.x-m.x)*right-(m.x-a.x)*left
   h.y=(b.y-m.y)*right-(m.y-a.y)*left
   const v=nodeHeight(c.id,m)
   h.z=(nodeHeight(c.id,b)-v)*right-(v-nodeHeight(c.id,a))*left
   if(h.sections.size)orientHinge(c,h,j)
  }
 }
 const frame=headPose()
 const dress=fit.skirt
 const left=dress&&hipMotion(5),right=dress&&hipMotion(6)
 const single=!trunk.parts.length&&!articulated(trunk.upper)&&!simulation.gone,root=trunk.upper
 const angle=Math.atan2(spine.neck.x-314,230-spine.neck.y)
 const tc=Math.cos(angle),ts=Math.sin(angle)
 for(const g of sim.groups){
  const {tag,e}=g
  if(e&&g.c.sameVolume)continue
  // Repeated iterations solve different pairs. An unchanged rigid group
  // still participates, with its previous world-space bounds and spans.
  // Refit articulated torso bands whenever one might have turned.
  if(!e){
   // The carrier transforms and section cuts cannot change inside a
   // constraint sweep. An attachment that can move a carrier opts out.
   if(tag==='trunk'&&sim.sweeping&&!(sim.bonds?.mask&1)){
    if(g.fittedAt===sim.sweep)continue
    g.fittedAt=sim.sweep
   }
   const reuse=again&&!g.off
   if(tag==='head'){
    if(!neckJoint.body.gone&&reuseCollider(g,reuse,frame.x,frame.y,frame.z,frame.tilt,frame.turn,frame.roll,frame.lag,faceState.jaw,0,0))continue
    if(g.core)g.core.dirty=true
   }else if(tag==='trunk'&&reuse&&!trunk.parts.length&&!sim.gone&&!(sim.bonds?.mask&1)){
    // Carrier and spine integration precede the constraint loop. Only
    // the limbs move within its iterations. Never skip narrow contacts.
    continue
   }else if(single){
    if(tag==='trunk'&&reuseCollider(g,reuse,root.x,root.y,root.z,angle,sim.skin?.height||0,fit.up,fit.down,0,0,0))continue
    if(tag==='skirt'&&dress&&reuseCollider(g,reuse,root.x,root.y,root.z,left.x,left.y,left.z,right.x,right.y,right.z,fit.layers[1]))continue
   }
  }
  const partial=e&&growing[e.id]
  const until=partial?clamp((partial.endY-e.a.by)/(e.b.by-e.a.by),0,1):1
  g.off=!!(g.hiddenSocket||g.c?.gone||tag==='head'&&neckJoint.body.gone||tag==='skirt'&&(!fit.skirt||pelvisShift().gone)||until===0)
  if(g.off)continue
  if(e){
   const {a,b,id}=e
   const {z,dz,cy,sy,cp,sp,spin}=e.volume
   const roll=(g.c.free?spin:e.roll??0)+(e.mount||0),cr=Math.cos(roll),sr=Math.sin(roll)
   for(const p of g.points){
    const f=p.section
    if(f){
     const v=p.v-f.fold
     p.x=lerp(a.x,b.x,p.k)+p.u*f.ux+v*f.vx
     p.y=lerp(a.y,b.y,p.k)+p.u*f.uy+v*f.vy
     p.z=z+dz*p.k+p.u*f.uz+v*f.vz
    }else{
     const u=p.u*cr-p.v*sr,v=p.u*sr+p.v*cr
     p.x=lerp(a.x,b.x,p.k)+u*cy+v*sy*sp
     p.y=lerp(a.y,b.y,p.k)+u*sy-v*cy*sp
     p.z=z+dz*p.k+v*cp
    }
    if(f&&f.dx!==undefined){
     p.x+=f.dx;p.y+=f.dy;p.z+=f.dz
     if(p.arc.knee?.loaded)kneePress(p.arc.knee.contact,p)
    }else if(p.arc){
     p.x+=p.arc.x*p.fillet;p.y+=p.arc.y*p.fillet;p.z+=p.arc.z*p.fillet
    }
    if(p.extra){
     p.x-=sy*cp*p.extra;p.y+=cy*cp*p.extra;p.z+=sp*p.extra
    }
   }
  }else for(const p of g.points){
   if(tag==='head'){
    const swing=p.lock*frame.lag,jaw=p.jaw*faceState.jaw
    placeHeadPoint(p,frame,p.u-swing*16,p.v+swing*p.u*.16+jaw*1.88,p.h-jaw*.86)
   }else if(tag==='trunk'){
    // The lateral fallback capsules are used when the surface is too
    // steep for a height field. Move them with the same fitted panel.
    // When lying flat the height field already captures compression.
    // Retain the structural side support of the rib cage underneath.
    const pad=p.pad&&!single?p.pad:null
    const x=pad?p.u+pad.x:p.u,y=pad?p.v+pad.y:p.v
    const d=Math.min(0,y-230)
    p.x=314+tc*x-ts*d;p.y=y+ts*x+(tc-1)*d;p.z=pad?p.h+pad.z:p.h
   }else if(tag==='skirt'){
    const shift=p.u>0?right:left
    const f=clamp((p.v-230)/104,0,1)
    p.x=314+p.u+shift.x*f*.5;p.y=p.v+shift.y*f*.43
    // The final sphere extends past its centre. Compress by its
    // material edge, matching the skirt's visual and support meshes.
    if(fit.outerBottom==='indigo'){
     const edge=Math.min(p.v+33.5,344.57)
     p.y-=p.v+33.5-edge+pleatTakeUp(edge,edge+p.y-p.v)
    }
    p.z=p.h+shift.z*f*.51
   }else{p.x=p.u;p.y=p.v;p.z=p.h}
   if(tag==='trunk'||tag==='skirt'){
    if(single){p.x+=root.x;p.y+=root.y;p.z+=root.z}
    else bodyPoint(p,bodyShift(p.v),p.x,p.y,p.z)
   }
  }
  let xa=Infinity,ya=Infinity,za=Infinity,xb=-Infinity,yb=-Infinity,zb=-Infinity
  // Between two projections, positions change but the radius and
  // endpoint bindings of intact limb capsules do not. Rebind on the
  // first pass, after digit motion and on every public/exact refit.
  const limits=e&&rig[e.id].limits
  const reuseShape=again===true&&e&&!limits&&!partial
  for(const v of g.spans){
   if(reuseShape){
    if(!v.r)continue
   }else{
    const {start,end,kind}=v
    if(tag==='trunk'&&simulation.gone&&bodyShift(start.v).gone||kind==='tie'&&(!full||trunkPart(start.v)!==trunkPart(end.v))||kind==='rib'&&full||Math.min(start.k,end.k)>until){v.r=0;continue}
    const cut=limits&&(v.digit!=null?limits[v.digit]:v.toe!=null?limits[v.toe]:0)
    if(cut&&(v.digit!=null?v.startAt>=cut:v.phalanx>0)){v.r=0;continue}
    const ease=full?0:kind==='sleeve'&&!light?2.12:
     kind==='flank'?(light?.76:fit.top==='gym'?2.74:2.1):0
    v.r=v.base+ease
    const r=v.r
    v.a=start;v.b=end
    // Trim the actual contact span (including its interpolation weight).
    // Bed and digit support must observe exactly the same live endpoint.
    if(cut){
     const t=v.digit!=null?clamp((cut-v.startAt-r*.54)/v.length,.025,1):clamp((cut-r*.58)/10,.08,.97)
     const tip=v.tip??={}
     tip.x=lerp(start.x,end.x,t);tip.y=lerp(start.y,end.y,t);tip.z=lerp(start.z,end.z,t);tip.k=lerp(start.k,end.k,t)
     tip.u=lerp(start.u,end.u,t);tip.v=lerp(start.v,end.v,t)
     v.b=tip
    }else if(until<Math.max(start.k,end.k)){
     const t=(until-start.k)/(end.k-start.k),tip=v.tip??={}
     tip.x=lerp(start.x,end.x,t);tip.y=lerp(start.y,end.y,t);tip.z=lerp(start.z,end.z,t);tip.k=until
     if(start.k>until)v.a=tip
     else v.b=tip
    }
   }
   const r=v.r
   const {a,b}=v
   const dx=v.x=b.x-a.x,dy=v.y=b.y-a.y,dz=v.z=b.z-a.z
   v.l2=dx*dx+dy*dy+dz*dz
   v.x0=Math.min(a.x,b.x)-r;v.x1=Math.max(a.x,b.x)+r
   v.y0=Math.min(a.y,b.y)-r;v.y1=Math.max(a.y,b.y)+r
   v.z0=Math.min(a.z,b.z)-r;v.z1=Math.max(a.z,b.z)+r
   xa=Math.min(xa,v.x0);xb=Math.max(xb,v.x1)
   ya=Math.min(ya,v.y0);yb=Math.max(yb,v.y1)
   za=Math.min(za,v.z0);zb=Math.max(zb,v.z1)
  }
  if(xa===Infinity){g.off=true;continue}
  g.x0=xa;g.x1=xb;g.y0=ya;g.y1=yb;g.z0=za;g.z1=zb
  if(tag==='trunk'&&sim.skin){
   // The surface test covers all of the garment, including the hem.
   g.z1=Math.max(zb,sim.skin.height+4)
   for(const d of trunk.bands){
    const h=d.frame.surface
    if(d.gone||!sim.skin.projected(d)||!h?.grid)continue
    g.z0=Math.min(g.z0,h.low+d.z-2)
    const x=h.x+d.x-h.dx,y=h.y+d.y-h.dy
    g.x0=Math.min(g.x0,x);g.y0=Math.min(g.y0,y)
    g.x1=Math.max(g.x1,x+h.W);g.y1=Math.max(g.y1,y+h.H)
   }
   if(fit.skirt&&!turned(pelvisShift())){
    const d=pelvisShift()
    g.x0=Math.min(g.x0,194+d.x);g.x1=Math.max(g.x1,434+d.x)
    // The unbent raster extends to material row 373. A settled,
    // displaced skirt can stop much earlier. In that case bound the
    // broad phase to the live projection plus a hem allowance.
    if(!trunk.parts.length&&sim.skin.usesProjection(d)){
     const h=d.frame.surface
     g.y1=Math.max(g.y1,Math.min(373+d.y,h.y+d.y-h.dy+h.H+8))
    }else g.y1=Math.max(g.y1,373+d.y)
   }
   else{g.x0-=6;g.x1+=6}
  }
 }
}
function disjoint(a,b){
 return a.x0>b.x1||b.x0>a.x1||a.y0>b.y1||b.y0>a.y1||a.z0>b.z1||b.z0>a.z1
}
// Look down from the released part, using the same finite spans as the
// contact solver. This catches an elevated palm before it touches cloth.
// Ignore the shoulder / hip attachment and spans entirely above the limb.
function overSupport(c){
 // Dry friction also acts between a placed knee and the mattress
 // during side contact. Release if the surface or its neighbour
 // moves away, including when the pelvis rolls off the bed.
 if(c.id>=5&&!c.free&&!c.overhang&&bedPresent()){
  const e=c.edges[0],m=rig[11-c.id]?.main?.edges[0]
  if(m&&e.b.by===392&&m.b.by===392&&overEdge(e.b.x,e.b.y)<0&&
     Math.max(e.b.lift,m.b.lift)<3.4&&!localMount(pelvisShift())){
   const k=.42
   const x=lerp(e.a.x-m.a.x,e.b.x-m.b.x,k),y=lerp(e.a.y-m.a.y,e.b.y-m.b.y,k)
   const z=lerp(e.a.lift-m.a.lift,e.b.lift-m.b.lift,k)
   if(x*x+y*y+z*z<44*44)return true
  }
 }
 for(const [g,h] of simulation.pairs){
  const a=g.c===c?g:h.c===c?h:null
  if(!a||a.off||!a.i&&!c.free&&!a.thigh)continue
  const b=a===g?h:g
  if(a.thigh&&(!b.thigh||b.c.id===c.id))continue
  if(b.off||b.c===c||a.x0>b.x1||b.x0>a.x1||a.y0>b.y1||b.y0>a.y1||b.z0>a.z1)continue
  for(const f of a.spans){
   if(!f.r)continue
   for(const e of b.spans){
    if(!e.r||f.x0>e.x1||f.x1<e.x0||f.y0>e.y1||f.y1<e.y0)continue
    const r=f.r+e.r,l=e.x*e.x+e.y*e.y
    for(let k=0;k<=1;k+=.5){
     if(a.thigh&&lerp(f.a.k,f.b.k,k)<.37)continue
     const dx=f.a.x+f.x*k-e.a.x,dy=f.a.y+f.y*k-e.a.y
     const u=l>.0001?clamp((dx*e.x+dy*e.y)/l,0,1):Number(e.z<0)
     const x=dx-e.x*u,y=dy-e.y*u
     if(x*x+y*y<.94*r*r&&f.a.z+f.z*k>e.a.z+e.z*u+.15*r)return true
    }
   }
  }
 }
 return false
}
const contact={}
// Closest points on two finite segments, including parallel spans and
// spheres (one or both segment lengths may be zero).
function closestContact(A,B,hit,padding=0){
 const x=A.a.x-B.a.x,y=A.a.y-B.a.y,z=A.a.z-B.a.z
 const r=A.r+B.r+padding
 const a=A.l2,b=A.x*B.x+A.y*B.y+A.z*B.z,c=B.l2
 const d=A.x*x+A.y*y+A.z*z,f=B.x*x+B.y*y+B.z*z
 const det=a*c-b*b
 let u=det>.000001?clamp((b*f-c*d)/det,0,1):0
 let v=c>.000001?(b*u+f)/c:0
 if(v<=0||v>=1||c<=.000001){
  v=clamp(v,0,1);u=a>.000001?clamp((b*v-d)/a,0,1):0
 }
 // The near end of an upper arm and the upper torso share a seam.
 // The closest pair there has almost no lever. For the span across
 // mid-arm, resolve the exposed half against the moving rib cage.
 if(B.g.tag==='trunk'&&A.g.i===0&&!A.g.c.free&&A.g.c.id<3&&!dressFit(s.outfit).blouse&&A.a.k<.5&&A.b.k>.5){
  const lower=(.5-A.a.k)/(A.b.k-A.a.k)
  if(u<lower){
   u=lower
   v=c>.000001?clamp((b*u+f)/c,0,1):0
  }
 }
 const dx=x+A.x*u-B.x*v,dy=y+A.y*u-B.y*v,dz=z+A.z*u-B.z*v
 const dd=dx*dx+dy*dy+dz*dz
 if(dd>=(r-hit.depth)**2||r<=hit.depth)return
 const k=lerp(A.a.k,A.b.k,u),h=lerp(B.a.k,B.b.k,v)
 const distance=Math.sqrt(dd)
 let depth=r-distance
 // A rounded phalanx can enter an open recess, while a palm may
 // span the rim. Never replace the intact surrounding contour.
 const field=A.g.e&&simulation.skin?.interior
 if(field?.active&&(B.g.tag==='head'||B.g.tag==='trunk')){
  const s=field.sample(A.a.x+A.x*u,A.a.y+A.y*u,A.a.z+A.z*u,A.r,B.g.tag==='head',null,B.g.tag==='trunk'?bodyShift(B.start.v):null)
  if(s){
   if(s.depth>hit.depth){
    hit.depth=s.depth;hit.k=k;hit.h=h
    hit.x=s.normal.x;hit.y=s.normal.y;hit.z=s.normal.z
    hit.a=A;hit.b=B;hit.basis=v;hit.fromSkin=false
   }
   return
  }
 }
 // The medial rim is compliant in side contact. Keep that compliance
 // on release: restoring two full round end caps at a short lever
 // converted a small indentation into a large kick at both knees.
 if(A.g.thigh&&B.g.thigh){
  const left=A.g.e.a,right=B.g.e.a
  const x=left.x-right.x,y=left.y-right.y,z=nodeHeight(A.g.c.id,left)-nodeHeight(B.g.c.id,right)
  const lateral=Math.abs(x*dx+y*dy+z*dz)/Math.max(.01,distance*Math.sqrt(x*x+y*y+z*z))
  const side=footSoft(.66,.97,lateral)*footSoft(1,.49,Math.max(k,h))
  let yieldDepth=side*(padding+.072*(A.r+B.r))
  const r=legReflex
  if(padding&&r.level){
   const across=Math.abs(r.lateral.x*dx+r.lateral.y*dy+r.lateral.z*dz)/Math.max(.001,distance)
   const travel=A.g.e.len*k*(A.g.c.id===5?r.left:r.right)+B.g.e.len*h*(B.g.c.id===5?r.left:r.right)
   yieldDepth=Math.max(yieldDepth,Math.min(padding,r.level*travel*across))
  }
  depth-=yieldDepth
  if(depth<=hit.depth)return
 }
 // The shoulder and armhole are one continuous surface. Increase the
 // allowed reaction gradually beyond the sleeve, in proportion to the
 // available lever. A hard switch lets the elbow punch through and
 // bounce back every time its support crosses that boundary.
 if(B.g.tag==='trunk'&&A.g.thigh){
  // The socket shares tissue with the pelvic rim. Taper out this
  // allowance along the shaft instead of ignoring the whole femur.
  const lever=lerp(A.g.e.a.by,A.g.e.b.by,k)-278
  depth=Math.min(depth-24*footSoft(63,32,lever),.55*(lever-32))
  if(depth<=hit.depth)return
 }else if(B.g.tag==='trunk'&&A.g.i===0&&!A.g.c.free){
  depth=Math.min(depth,(k-(B.kind==='rib'?.39:.4))*32.5)
  if(depth<=hit.depth)return
 }
 hit.depth=depth;hit.k=k;hit.h=h
 hit.x=distance>.0001?dx/distance:side(A.g.c.id)
 hit.y=distance>.0001?dy/distance:0;hit.z=distance>.0001?dz/distance:0
 hit.a=A;hit.b=B;hit.basis=v;hit.fromSkin=false
}
function contactMass(g,k,z){
 if(g.tag==='head'&&neckJoint.mark)return grab?.n===spine.head?.22:.61
 if(!g.e)return 0
 const {a,b}=g.e
 let v=a.invMass*(1-k)**2+b.invMass*k*k
 if(z<0){
  if(!(a.lift>(a.lower??0)))v-=a.invMass*(1-k)**2*z*z
  if(!(b.lift>(b.lower??0)))v-=b.invMass*k*k*z*z
 }
 return v
}
function displaceNode(n,f,x,y,z){
 if(!n.invMass)return
 const w=n.invMass*f
 n.x+=x*w;n.y+=y*w
 const change=z*w
 if(Math.abs(change)<.0001)return
 const lift=n.lift||0
 // The bed-relative control limit does not follow a raised pelvis.
 // In free space use one finite room extent above the node's floor,
 // leaving its parent, bone length and travel limits to constrain it.
 // A tiny sideways contact must never drive a high knee back to bed.
 const top=n.lower==null?142:n.lower+wardHalf
 n.lift=clamp(lift+change,n.lower??Math.min(0,lift),top)
 if(z>.47&&change>.005)n.supported=true
 if(change>0&&n.liftV<0)n.liftV*=.3
 if(change<0&&n.liftV>0)n.liftV*=.3
}
// The terminal node is a guide out at fingertip length. Loading both
// guide nodes as equal point masses balances the hand on its bent
// fingers and levers the wrist up. Bring the balance point back to
// the metacarpals as the palm settles. Keep the contact itself at k.
function palmShare(e,k){
 const slope=(nodeHeight(e.id,e.a)-nodeHeight(e.id,e.b))/e.len
 const load=footSoft(-.03,.23,slope)*footSoft(.9,.55,slope)
 return lerp(k,k/(.36+.64*k),load)
}
function palmMass(e,k,t){
 return e.a.invMass*(1-k)*(1-t)+e.b.invMass*k*t
}
function resolveVolume(g,k,x,y,z,f,pressure,span){
 if(g.tag==='head'&&neckJoint.mark){moveHeadContact(x,y,z,f,span);return}
 if(!g.e||g.c.socket)return
 const e=g.e,{a,b}=e
 // Latch only the joints actually bearing a load. Several simulation
 // ticks of hysteresis smooth the transitions at seams and fingertips.
 if(g.c?.resting&&!g.c.free&&z>.36){
  if(g.i===0||g.i===1&&k<.84)g.c.resting.foreLoad=4
  if(k<(g.c.id<3?.35:.74))a.loadAge=5
  if(k>(g.c.id<3?.65:.26))b.loadAge=5
 }
 let t=k
 if(e.palm&&e.live&&z===1){
  t=palmShare(e,k)
  f*=palmMass(e,k,k)/palmMass(e,k,t)
 }
 displaceNode(a,(1-t)*f,x,y,z);displaceNode(b,t*f,x,y,z)
 const normal=y*(b.x-a.x)-x*(b.y-a.y)
 press(e.pad,normal,k,pressure)
}
// The fitted skin supplies a vertical contact normal. Once an arm is
// supported on it, the remaining wrist tension can still make the palm
// skate across the torso. Resist slow relative slip at the measured
// contact, bounded by the normal impulse. A deliberate pull, a rolling
// support or a loss of pressure releases it immediately.
function armSkinFriction(g,k,w,force){
 const c=g.c,d=trunk.upper
 if(!c.overhang||c.free||c.guide||c.resting||grab?.c===c||grab?.c===spine||
    !d.frame.grounded||trunk.parts.length||d.frame.omega.lengthSq()>=.000001)return
 const {a,b}=g.e
 const dx=lerp(a.x-a.px,b.x-b.px,k)-d.vx,dy=lerp(a.y-a.py,b.y-b.py,k)-d.vy
 const slip2=dx*dx+dy*dy
 if(!(slip2>1e-9&&slip2<1.44))return
 const slip=Math.sqrt(slip2)
 const drag=Math.min(.66/w,.16*force/slip)*footSoft(1.2,.36,slip)
 displaceNode(a,(1-k)*drag,-dx,-dy,0)
 displaceNode(b,k*drag,-dx,-dy,0)
}
function applyContact(A,B,h){
 let {x,y,z,k,depth}=h
 if(A.e&&B.tag==='trunk')bodyTissue.capture(A,h)
 if(h.sensor)articulation.pressure(h.sensor,0,0,1,depth)
 else if(!h.layer){
  if(h.a?.g===A)articulation.load(h.a,x,y,z,depth)
  if(h.b?.g===B)articulation.load(h.b,-x,-y,-z,depth)
 }
 if(h.layer){
  const g=h.layer,t=g===A?k:h.h,w=contactMass(g,t,1)
  if(w>.015){
   if(g.e?.palm&&g.c.resting)g.c.resting.palmAge=g.c.resting.age
   if(g.c.bearing?.layer&&g.thigh)g.c.bearing.grip=1
   if(g.c.id>=5&&g.c.resting){
    const r=g.c.resting
    r.support=(g===A?B:A).c
    r.supportAge=r.age
   }
   resolveVolume(g,t,0,0,1,Math.min(6,.87*depth/w),Math.min(5,depth))
   simulation.contacts++
   return
  }
 }
 // Static friction resists motion along the support. Within its friction
 // cone project the load vertically, so a rounded collider cannot propel a
 // resting forearm sideways every solver pass. A moving support can still
 // lift the part or slide out from underneath it.
 const up=z>0?A:B,base=z>0?B:A,t=z>0?k:h.h
 // A forearm or palm can bear on a loaded thigh even if the player
 // never placed it manually. Use the actual contact normal, never
 // the pose name. A lifted thigh or a grip releases this friction.
 const lap=base.thigh&&up.e?.id<3&&!up.c.free&&(up.e.palm||up.i===1&&t>.64)&&
  (base.c.bearing?.grip||base.c.bearing?.layer)&&Math.abs(z)>.61&&
  grab?.c!==up.c&&grab?.c!==base.c
 if(lap||A.c?.resting&&z>.385||B.c?.resting&&z<-.385){
  const top=up
  if(lap){
   if(t<.72)top.e.a.lapLoad=3
   if(t>.28)top.e.b.lapLoad=3
  }
  const mass=contactMass(top,t,1)
  if(mass>.015){
   resolveVolume(top,t,0,0,1,Math.min(5,.85*depth/(Math.abs(z)*mass)),Math.min(6,depth))
   simulation.contacts++
   return
  }
 }
 const high=B.body&&B.tag!=='rail'&&B.tag!=='pillow'
 // A constrained wrist being brought in from the side can ride up the
 // rounded garment instead of being forced sideways into the mattress.
 if(B.body&&A.tag!=='head'&&!(A.thigh&&B.tag==='trunk')&&!(B.tag==='head'&&neckJoint.mark)&&(!high||z<0||grab?.c===A.c)){
  // Never resolve a torso contact into the bed. When there is space
  // above the arm, guide a held wrist over the fabric's silhouette.
  const slope=high?(grab?.c===A.c&&!besideHead(A,B)?.54:0):.64
  if(z<slope){
   if(x*x+y*y<.00001)x=side(A.c.id)
   const t=Math.sqrt((1-slope*slope)/(x*x+y*y))
   x*=t;y*=t;z=slope
  }
 }
 const w=contactMass(A,k,z)+contactMass(B,h.h,-z)
 // The lever near a fixed hip can be short even when the knee
 // still has ample range. Bound the knee displacement in this case.
 // A fixed impulse cap would fall to zero at the socket and then
 // abruptly kick in halfway through a crossing motion.
 const close=A.thigh&&B.thigh&&!dressFit(s.outfit).skirt
 if(w<(close?.0013:.015))return
 const cap=close?Math.max(6,1.8/Math.sqrt(w)):6
 const f=Math.min(cap,depth*.86/w),pressure=Math.min(6.4,depth*1.26)
 resolveVolume(A,k,x,y,z,f,pressure,h.a)
 if(h.fromSkin&&z===1&&B.tag==='trunk'&&A.e?.id<3)armSkinFriction(A,k,w,f)
 resolveVolume(B,h.h,-x,-y,-z,f,pressure,h.b)
 simulation.contacts++
}
// A loose article can bear weight when backed by another support.
// Airborne or sliding objects still yield to a leg. In particular a
// passing edge cannot pin the foot after the normal becomes tangential.
function footBearing(p,h){
 return h.a.kind==='ball'&&h.z>.74&&!p.chase&&
  (p.sleep||p.grounded&&Math.abs(p.velocity.z)<.74)&&
  (p.z0<wardFloorZ+.8||p.on||p.dock||p.support)
}
// Report the pressure on each metatarsal sector even if the last
// constraint pass has already cleared the penetration. The small
// sampling margin affects sensation only, never the collision volume.
function footObjectLoads(g,near,pair){
 const {ball,gaps}=g.e.foot
 const probe=g.padProbe??={},hit=g.padHit??={}
 const margin=.91
 for(let i=0;i<near.length;i++){
  const p=near[i]
  if(p.z1<g.z0-margin||p.z0>g.z1||p.x1<g.x0-margin||p.x0>g.x1+margin||
   p.y1<g.y0-margin||p.y0>g.y1+margin||p.mobile&&p.ignore?.(g))continue
  for(let j=0;j<ball.length;j++){
   const span=ball[j]
   if(!span.r||p.z1<span.z0-margin||p.z0>span.z1||p.x1<span.x0-margin||
    p.x0>span.x1+margin||p.y1<span.y0-margin||p.y0>span.y1+margin)continue
   probe.g=g;probe.a=span.a;probe.b=span.b;probe.kind=span.kind
   probe.l2=span.l2;probe.x=span.x;probe.y=span.y;probe.z=span.z
   probe.r=span.r+margin
   for(let t=0;t<p.volumes.length;t++){
    const b=p.volumes[t]
    if(b.z1<span.z0-margin||b.z0>span.z1||b.x1<span.x0-margin||
     b.x0>span.x1+margin||b.y1<span.y0-margin||b.y0>span.y1+margin)continue
    hit.depth=0;pair(probe,b,hit)
    if(hit.depth<=0||hit.z<.51||p.mobile&&!p.held&&!p.fixed&&!footBearing(p,hit))continue
    const cell=4+j%3
    gaps[cell]=Math.min(gaps[cell],(margin-hit.depth)/hit.z)
   }
  }
 }
}
// Keep the heel and knuckles supported under twist. The thin finger tips
// have separate constraints below, after the active flexion is calculated.
function bedSupport(g){
 const loose=g.c.free||g.c.overhang
 const shoe=g.e.id>=5&&s.footwear?.[g.e.id-5]?.shoe
 const fitted=!!shoe&&shoe!=='none'
 const calf=shoe==='boots'&&g.e.b.by>405&&g.e.a.by<518
 // The capsule around an ankle can clear the sheet before its
 // fitted heel does. Use the same envelope as the sole probes so
 // resting contact does not alternate between two support heights.
 const threshold=g.e.foot?(fitted?4:-25):calf?mattressZ+12:mattressZ-.6
 if(g.off||g.z0>threshold||!loose&&(g.x1<212||g.x0>416))return
 let k=0,depth=0
 const sleeve=calf&&simulation.skin?.bootLoad(g)
 if(sleeve){k=sleeve.k;depth=sleeve.depth}
 const floor=g.c.free&&g.c.after&&g.c.id>=5&&!g.e.foot&&!calf&&g.z0<wardFloorZ+9&&simulation.skin?.cutFloor(g)
 if(floor){
  k=floor.k;depth=floor.depth
 }else if(g.e.foot&&simulation.skin){
  const sole=simulation.skin.sole(g)
  k=sole.k;depth=sole.depth
  // The support solver samples the posed skin, bypassing the ordinary
  // phalanx capsules. Send its pressure through the same signed moment
  // path as a prop. A toe can then yield on its back as well as its pad.
  if(!fitted&&depth>0){
   const e=g.e
   for(let j=0;j<5;j++){
    const d=-sole.gaps[7+j]
    if(d>0)articulation.pressure(e.arch.ray[j].touch[e.digits[j].length],0,0,1,d)
   }
  }
 }else for(const span of g.spans){
  if(!span.r||!loose&&span.kind==='digit'||span.z0>(calf?mattressZ+5:mattressZ-.55))continue
  const allowance=calf&&!sleeve?-3.15:g.c.id>=5?2.1:.72
  for(const p of [span.a,span.b]){
   const over=overEdge(p.x,p.y)
   const floor=loose&&belowBed(p.x,p.y,p.z)?wardFloorZ+(calf&&!sleeve?4:0):mattressZ-allowance-Math.max(0,over)*2.4
   const force=floor+span.r-p.z
   if(force>0&&span.sense)articulation.load(span,0,0,1,force)
   if(force>depth){k=p.k;depth=force}
  }
 }
 if(depth<=.001)return
 const w=contactMass(g,k,1)
 if(w<.015)return
 let t=k,mass=w
 // A connected hand has a passive scan pose until rollPalm enables
 // the wrist. Do not apply an extra moment to that unactuated frame.
 if(g.e.palm&&(g.c.free||g.e.live)){
  t=palmShare(g.e,k)
  mass=palmMass(g.e,k,t)
  g.e.palmLoaded=true
 }
 const f=Math.min(6,depth*.75/mass)
 displaceNode(g.e.a,(1-t)*f,0,0,1);displaceNode(g.e.b,t*f,0,0,1)
 if(loose&&g.z0< -160){
  const {a,b}=g.e
  a.floorLoad=b.floorLoad=4
  // Share friction at the load point, not the pivot of the entire
  // piece. It can still roll about its bearing and lift off freely.
  const x=lerp(a.x-a.px,b.x-b.px,k),y=lerp(a.y-a.py,b.y-b.py,k)
  const slip=Math.hypot(x,y)
  if(slip>1e-6){
   // Resolve static friction against the tangential load. A planted
   // foot can stick while a motor is lifting it, but a deliberate
   // slide must break static friction. Reapplying the full grip to
   // every position iteration pins the shin at its old contact.
   let friction=1
   const guide=g.c.guide
   if(guide?.weight){
    const i=g.i,u=guide.step[i-1]||a,v=guide.step[i]
    const dx=lerp(u.x-a.x,v.x-b.x,k),dy=lerp(u.y-a.y,v.y-b.y,k)
    const drive=(x*dx+y*dy)/slip
    friction-=.89*guide.weight*footSoft(.18,2.4,drive)
   }
   const grip=slip<.57*depth*friction?1/w:Math.min(1/w,.31*f*friction/slip)
   displaceNode(a,(1-k)*grip,-x,-y,0);displaceNode(b,k*grip,-x,-y,0)
  }
 }
}
// Use rounded volumes as before at the sides and below the trunk. Above
// the waist and skirt a supported limb instead bears on the garment.
const flank={}
function layerContact(upper,lower,hit,reverse){
 const steady=lower.c.resting||lower.i===0&&!lower.c.dragged
 if(upper.c.id<3&&!upper.e.foot&&simulation.skin&&!upper.c.free&&!lower.c.free&&!upper.c.after&&!lower.c.after&&!growing[upper.c.id]&&!growing[lower.c.id]&&upper.c.resting&&steady){
  simulation.skin.test(upper,lower,hit,true,reverse)
  return
 }
 for(const a of upper.spans){
  if(!a.r||a.z0>lower.z1)continue
  for(const b of lower.spans){
   if(!b.r||a.x0>b.x1||a.x1<b.x0||a.y0>b.y1||a.y1<b.y0||a.z0>b.z1)continue
   // The hip-end of the two spans is a shared, rounded saddle. Let
   // its contact grow with distance from the joint. The full rounded
   // end cap would create an unbounded lever near the joint centre.
   const hips=upper.thigh&&lower.thigh
   const inset=hips?5.8*(footSoft(.56,.08,a.a.k)+footSoft(.56,.08,b.a.k)):0
   const r=a.r+b.r-inset,l=b.x*b.x+b.y*b.y
   const n=Math.ceil(Math.sqrt(a.l2)/3.5)||1
   for(let i=0;i<=n;i++){
    const k=i/n,x=a.a.x+k*a.x-b.a.x,y=a.a.y+k*a.y-b.a.y
    let u=l>.0001?(x*b.x+y*b.y)/l:Number(b.z>0)
    if(l>.0001){
     const q=Math.max(0,r*r-(x-b.x*u)**2-(y-b.y*u)**2)
     u+=b.z*Math.sqrt(q/(l*b.l2))
    }
    u=clamp(u,0,1)
    const z2=r*r-(x-b.x*u)**2-(y-b.y*u)**2
    if(z2<=0)continue
    // A grazing side contact compresses the two soft rims before it
    // carries a vertical load. A bare square root here lifts a knee
    // several units on its first sub-pixel of horizontal overlap.
    const soft=hips?.31:upper.thigh||lower.thigh?.22:0
    const rise=Math.sqrt(z2)*(soft?footSoft(0,soft,z2/(r*r)):1)
    const gap=b.a.z+b.z*u+rise-(a.a.z+a.z*k)
    if(gap<=hit.depth)continue
    const p=lerp(a.a.k,a.b.k,k),q=lerp(b.a.k,b.b.k,u)
    hit.depth=gap;hit.x=hit.y=0;hit.z=reverse?-1:1
    hit.k=reverse?q:p;hit.h=reverse?p:q
    hit.a=reverse?b:a;hit.b=reverse?a:b;hit.layer=upper
   }
  }
 }
}
// Rounded capsules extend beyond the new flat ends. While the two
// matching faces overlap laterally, test the separating plane at the
// joint instead. Side impacts and folded pieces still use the full spans.
function rimContact(A,B,out){
 const l=A.c,r=B.c,id=l.id
 const p=l.edges.at(-1),q=r.edges[0],a=p.b,b=q.a
 const R=profile(id,a.by)[1]
 if(A.e.b.by<a.by-2.2*R||B.e.a.by>b.by+2.2*R)return false
 const ax=(a.x-p.a.x)/p.len,ay=(a.y-p.a.y)/p.len,az=(nodeHeight(id,a)-nodeHeight(id,p.a))/p.len
 const bx=(q.b.x-b.x)/q.len,by=(q.b.y-b.y)/q.len,bz=(nodeHeight(id,q.b)-nodeHeight(id,b))/q.len
 const dot=ax*bx+ay*by+az*bz
 if(dot<.36)return false
 const scale=1/Math.max(.01,Math.hypot(ax+bx,ay+by,az+bz))
 const x=(ax+bx)*scale,y=(ay+by)*scale,z=(az+bz)*scale
 const dx=b.x-a.x,dy=b.y-a.y,dz=nodeHeight(id,b)-nodeHeight(id,a)
 const d=dx*x+dy*y+dz*z
 if(d<-.46*R||dx*dx+dy*dy+dz*dz-d*d>3.88*R*R)return false
 const depth=.74+R*clamp(.58*(1-dot),0,.45)-d
 if(depth>0&&p===A.e&&q===B.e){
  out.x=-x;out.y=-y;out.z=-z;out.k=1;out.h=0;out.depth=depth
 }
 return true
}
function besideHead(A,B){
 // Fingers reaching around a loaded collar part the soft hair tips.
 // Retain the jaw, skull and nape as solid contacts.
 return B.core&&A.e&&!A.c.free&&A.c.id<3&&(A.i<2||simulation.machine?.current?.effort>0&&grab?.c!==A.c)
}
function narrowPair(A,B,hit){
 if(B.e&&A.c.after&&A.c.after===B.c.before&&rimContact(A,B,hit))return
 // A placed leg carries weight. Its mate, whether grabbed at the
 // thigh, shin or shoe, must be able to climb the same surface. Keep
 // the contact order when the bearing leg is pulled out underneath.
 if(A.e&&B.e&&A.c.id>=5&&B.c.id>=5&&A.c.id!==B.c.id&&!A.c.free&&!B.c.free){
  // When a released knee rides over a supported thigh, resolve the
  // overlapping muscle against its upper surface. The two spherical
  // caps next to the hip otherwise wedge the leg on its original side.
  if(A.thigh&&B.thigh){
   if(A.c.bearing?.layer)return layerContact(A,B,hit,false)
   if(B.c.bearing?.layer)return layerContact(B,A,hit,true)
  }
  if(A.thigh&&B.thigh&&A.c.guide&&B.c.guide&&
      (A.c.guide.returning||B.c.guide.returning)){
   const dz=nodeHeight(A.c.id,A.e.b)-nodeHeight(B.c.id,B.e.b)
   if(A.c.guide.above&&dz>21)return layerContact(A,B,hit,false)
   if(B.c.guide.above&&dz< -21)return layerContact(B,A,hit,true)
  }
  const upper=A.c.resting?.support===B.c?A:B.c.resting?.support===A.c?B:
   grab?.c===A.c?A:grab?.c===B.c?B:
   A.c.resting&&!B.c.resting?A:B.c.resting&&!A.c.resting?B:null
  if(upper){
   const lower=upper===A?B:A,e=lower.e
   // An unsupported leg in flight must remain free to receive an
   // ordinary two-body impulse. Only project against a bearing chain.
   const backed=!lower.c.overhang||e.a.floorLoad>0||e.b.floorLoad>0||
    e.a.supported||e.b.supported||lower.c.resting?.support
   // Do not turn a leg which is clearly underneath into the upper
   // layer at pickup. Use the corresponding joints, including hips
   // and toes where a high ankle alone is ambiguous.
   const u=upper.e
   const below=upper.i===lower.i&&nodeHeight(u.id,u.b)<nodeHeight(e.id,e.b)-8&&
    nodeHeight(u.id,u.a)<nodeHeight(e.id,e.a)+1
   if(backed&&!below)return layerContact(upper,lower,hit,upper===B)
  }
 }

 // The visible proximal thigh is wider medially than the inset
 // used to support the hips on the bed. For the two attached thighs
 // only, restore that thickness so a crossing knee rides over its
 // neighbour. Both segments keep the original masses and lever arms.
 if(A.thigh&&B.thigh&&!dressFit(s.outfit).skirt){
  for(const a of A.spans)if(a.r)for(const b of B.spans)if(b.r){
   const pad=2.05*(footSoft(.5,0,a.a.k)+footSoft(.5,0,b.a.k))
   if(a.x0>b.x1+pad||b.x0>a.x1+pad||a.y0>b.y1+pad||b.y0>a.y1+pad||a.z0>b.z1+pad||b.z0>a.z1+pad)continue
   closestContact(a,b,hit,pad)
  }
  return
 }
 // The hem is a support above the legs. A cut under it does not
 // instantly move the knee onto the outside of the skirt.
 if(B.tag==='skirt'&&A.c?.free&&A.c.id>=5&&A.c.start<365&&A.z1<pelvisShift().z+31&&!turned(pelvisShift()))return
 const skin=simulation.skin
 // Oblique toe capsules have alternating side normals. Once one
 // complete foot is above the other, solve the upper envelope once
 // in gravity space, leaving the ankle cone and the lower foot intact.
 if(A.e?.foot&&B.e?.foot&&A.c.id!==B.c.id){
  const heel=nodeHeight(A.c.id,A.e.a)-nodeHeight(B.c.id,B.e.a)
  const ball=nodeHeight(A.c.id,A.e.b)-nodeHeight(B.c.id,B.e.b)
  if(heel>9&&ball>6)return layerContact(A,B,hit,false)
  if(heel<-9&&ball<-6)return layerContact(B,A,hit,true)
 }
 if(A.e&&B.e&&A.c!==B.c&&A.c.id<3&&B.c.id<3&&(A.i>0||B.i>0)){
  if(A.c.above?.includes(B.c)&&(B.c.resting||B.c.dragged||B.i===0&&A.c.resting&&A.z1>B.z1))return layerContact(A,B,hit,false)
  if(B.c.above?.includes(A.c)&&(A.c.resting||A.c.dragged||A.i===0&&B.c.resting&&B.z1>A.z1))return layerContact(B,A,hit,true)
 }
 // A height field describes a garment laid flat. At steep inclines
 // the neck and shoulders need their actual three-dimensional normals.
 const bearing=skin&&A.tag==='head'&&B.tag==='trunk'&&Math.abs(trunk.upper.frame.m.elements[5])<.56&&spine.head.z>B.z0+16
 const core=besideHead(A,B)?B.core:null
 if(core?.dirty){
  const f=headPose()
  for(const q of core.spans){
   const p=q.a,jaw=p.jaw*faceState.jaw,r=q.r
   placeHeadPoint(p,f,p.u,p.v+jaw*1.88,p.h-jaw*.86)
   q.x0=p.x-r;q.x1=p.x+r;q.y0=p.y-r;q.y1=p.y+r;q.z0=p.z-r;q.z1=p.z+r
  }
  core.dirty=false
 }
 // A free head can land on a limb. Projecting the limb upward
 // through its top surface would drive the head through the deck.
 const head=!core&&skin&&A.e&&B.tag==='head'&&!neckJoint.mark&&A.z1>headPose().z
 // The pleated lining encloses the attached legs. Its top surface is
 // external support for hands and loose items, never for its own shins.
 // Retain actual abdominal / gluteal contacts on the fitted body spans.
 const inside=A.c?.id>=5&&!A.c.free&&B.tag==='trunk'&&dressFit(s.outfit).skirt
 const top=head||bearing||skin&&A.e&&!inside&&(A.c.free||A.i>0)&&(B.tag==='trunk'||B.tag==='skirt')
 // A broad-phase candidate is not a contact. Only the resolved depth
 // below can schedule a post-padding correction.
 const out=top?flank:hit
 out.depth=hit.depth
 // Cull the second group once for this pair. A palm high on the
 // trunk touches only a few ribs, regardless of the digit count.
 // Preserve span order so contacts of equal depth resolve identically.
 const bs=core?core.spans:B.spans,spanCandidates=B.candidates
 let count=0
 for(let j=0;j<bs.length;j++){
  const b=bs[j]
  // The upper mesh includes the necktie and the folds beside it. Its
  // broad fallback capsule extends past the hem. Switching to that
  // capsule at a grazing angle kicks a resting finger sideways.
  if(top&&A.e&&b.kind==='tie')continue
  if(b.r&&!(b.z0>A.z1||b.z1<A.z0||b.y0>A.y1||b.y1<A.y0||b.x0>A.x1||b.x1<A.x0))spanCandidates[count++]=b
 }
 if(count)for(let i=0;i<A.spans.length;i++){
  const a=A.spans[i]
  if(!a.r||a.z0>B.z1||a.z1<B.z0||a.y0>B.y1||a.y1<B.y0||a.x0>B.x1||a.x1<B.x0)continue
  for(let j=0;j<count;j++){
   const b=spanCandidates[j]
   if(a.z0>b.z1||a.z1<b.z0||a.y0>b.y1||a.y1<b.y0||a.x0>b.x1||a.x1<b.x0)continue
   closestContact(a,b,out)
  }
 }
 if(!top)return
 // A vertical depth map can put an elbow half a torso below the
 // shoulder even when it is touching the rib cage from the side.
 // As the long axis rises, transfer that contact to the rotated
 // volumes. Keep the real side normal, including during a roll.
 // The trunk can be upright while the skirt is lying across the
 // knees. A bearing hand still needs the cloth's projected surface.
 // Only opt in near a horizontal patch under the metacarpals.
 let drape=false
 if(A.e?.palm&&B.tag==='trunk'&&turned(trunk.upper)&&dressFit(s.outfit).skirt&&
    (A.c.guide?.lap||A.e.a.lapLoad||A.e.b.lapLoad)&&grab?.c!==A.c){
  const {a,b,id}=A.e
  const x=lerp(a.x,b.x,.48),y=lerp(a.y,b.y,.48),z=lerp(nodeHeight(id,a),nodeHeight(id,b),.48)
  const gap=z-skin.at(x,y,z)
  drape=gap<23&&gap> -16
 }
 const sideLoad=!bearing&&!drape&&B.tag==='trunk'&&!trunk.parts.length&&turned(trunk.upper)?
  footSoft(.56,.84,Math.abs(trunk.upper.frame.m.elements[5])):0
 if(out.depth>hit.depth&&(bearing||out.z<.2||sideLoad)){
  Object.assign(hit,out)
  if(!bearing&&out.z>=.2)hit.depth*=sideLoad
 }
 if(bearing){
  skin.headRest(A,B,hit)
 }else if(head||B.tag==='trunk'&&sideLoad<1){
  const volume=hit.depth
  skin.test(A,B,hit)
  if(sideLoad&&hit.fromSkin){
   hit.depth*=1-sideLoad
   if(hit.depth<volume){
    Object.assign(hit,out)
    hit.depth=volume;hit.fromSkin=false;hit.sensor=null
   }
  }
 }
}
function collisionPass(again=false,headOnly=false){
 let peak=0
 const sim=simulation,p=sim.profile
 const epoch=sim.passEpoch=(sim.passEpoch||0)+1
 const reuse=again&&sim.webBudget&&!sim.bonds?.mask&&!sim.hinge
 let at=p?performance.now():0
 if(p){p.passes++;if(headOnly)p.headPasses++}
 contactBounds(again)
 if(p)at=p.timed('bounds',at)
 for(let i=0;i<sim.limbCount;i++){
  const g=sim.groups[i]
  if(g.c.socket||g.c.parked||headOnly&&g.c.headSweep!==sim.sweep)continue
  bedSupport(g)
  if(p)at=p.timed(g.e.foot?'sole':'bed',at)
  if(sim.fixtures){
   peak=Math.max(peak,sim.fixtures.solve(g))
   if(p)at=p.timed('fixtures',at)
  }
 }
 if(neckJoint.mark&&sim.fixtures&&!headOnly){
  peak=Math.max(peak,sim.fixtures.solve(neckJoint.volume))
  if(p)p.timed('fixtures',at)
 }
 for(let i=0;i<sim.pairs.length;i++){
  const pair=sim.pairs[i],A=pair[0],B=pair[1]
  if(headOnly&&A.c?.headSweep!==sim.sweep&&B.c?.headSweep!==sim.sweep)continue
  if(A.off||B.off||disjoint(A,B)&&!(A.thigh&&B.thigh))continue
  // Keep sleeping volumes in the broad phase. Live neighbours always
  // test them, including a newly dropped head or a rapidly moving hand.
  if(A.e&&A.c.parked&&B.c?.parked)continue
  // Cache only a negative result between consecutive projections.
  // A split trunk is immutable during this sweep. The post-padding
  // correction, rotating supports and edited contacts invalidate it.
  if(reuse&&pair.clear===epoch-1&&A.e&&A.c.sameVolume&&
     (B.e&&B.c.sameVolume||B.tag==='trunk'&&!headOnly&&sim.sweeping&&
      B.fittedAt===sim.sweep&&A.c.id<3&&!A.c.free&&!A.c.after&&trunk.parts.length)){
   pair.clear=epoch
   if(p)p.reusedPairs++
   continue
  }
  if(p){at=performance.now();p.testedPairs++}
  contact.depth=0;contact.layer=null;contact.sensor=null;contact.fromSkin=false
  narrowPair(A,B,contact)
  if(contact.depth>.002){
   if(sim.webBudget){
    if(A.e){A.c.parked=false;A.c.externalLoad=true}
    if(B.e){B.c.parked=false;B.c.externalLoad=true}
   }
   // Padding only changes the attached head contact. Recheck that
   // chain and any actual load path from it, not every other island.
   if(A.e&&B.tag==='head'&&!neckJoint.mark&&sim.skin){
    sim.skullContact=true;A.c.headSweep=sim.sweep
   }
   if(headOnly){
    if(A.e)A.c.headSweep=sim.sweep
    if(B.e)B.c.headSweep=sim.sweep
   }
   applyContact(A,B,contact)
  }else if(sim.webBudget)pair.clear=epoch
  if(p)p.timed(A.tag==='head'||B.tag==='head'?'head':B.tag==='trunk'?'torso':B.tag==='skirt'?'skirt':'limbs',at)
  // An unrelated overlap must not keep a head recheck running.
  if(!headOnly||B.tag==='head')peak=Math.max(peak,contact.depth)
 }
 return peak
}
// Vertical support of a rounded segment at the proposed tip. Check a
// perpendicular foot and the upper silhouette, including tilted bones.
function digitSupport(c,x,y,z,radius,sample){
 let level=(c.id>=5?footBed(x,y):mattressZ)-clamp(overEdge(x,y),0,12)*5
 if((c.free||c.overhang)&&belowBed(x,y,z))level=wardFloorZ
 const skin=simulation.skin
 if(skin)level=Math.max(level,skin.pad(x,y,z,radius)-radius)
 // Fingers need the same cheek and hair surface as the palm. The
 // broad head capsule keeps a bent fingertip suspended above the fringe.
 const fitted=c.fitted||c.id<3&&c.resting||skin?.interior?.stats.head&&skin.interior.sample(x,y,z,radius,true)
 const fibre=fitted&&skin?skin.skullPad(x,y,z,radius)-radius:-Infinity
 if(sample)sample.fibre=fibre>level
 if(fibre>level)level=fibre
 for(const g of simulation.groups){
  // A restored item may be drawn before the first physics step has
  // populated the limb capsules. An unset span must not poison support.
  if(!Number.isFinite(g.x0)||skin&&(g.tag==='trunk'||g.tag==='skirt'||fitted&&g.tag==='head'))continue
  if(g.c===c||g.off||x<g.x0-radius||x>g.x1+radius||y<g.y0-radius||y>g.y1+radius||z<g.z0-radius||g.z1<level)continue
  for(const v of g.spans){
   const r=v.r+radius
   if(!v.r||v.z1<level||x<v.x0-radius||x>v.x1+radius||y<v.y0-radius||y>v.y1+radius)continue
   const dx=x-v.a.x,dy=y-v.a.y,d=v.x*v.x+v.y*v.y
   let k=d>.001?(v.x*dx+v.y*dy)/d:v.z>0?1:0
   if(d>.001){
    const lateral=Math.max(0,r*r-((dx-v.x*k)**2+(dy-v.y*k)**2))
    k+=v.z*Math.sqrt(lateral/(d*v.l2))
   }
   k=clamp(k,0,1)
   const depth=r*r-(dx-v.x*k)**2-(dy-v.y*k)**2
   if(depth<=0)continue
   const centre=v.a.z+v.z*k
   if(centre>z+radius)continue
   level=Math.max(level,centre+Math.sqrt(depth)-radius)
  }
 }
 return Math.max(level+radius,simulation.fixtures?.support(x,y,z,radius)??-Infinity)
}
