// Fine grips stay attached to the original material point. They never
// become a limb grab, even when the pointer crosses another body part.
function makePrecision(T,geo,index,hands,feet,locks,face,skull,regions){
 const V=T.Vector3
 const A=geo.attributes,B=A.bindPoint.array
 const fingers=['食指','中指','无名指','小指','拇指'],toes=['大脚趾','第二趾','第三趾','第四趾','小脚趾']
 let active=null,previous=null
 const info=(zone,label,extra)=>({kind:'precision',zone,label,text:label+' · 局部夹取',...extra})
 function digitAt(id,i){
  if(id===1||id===2){
   const f=hands.metadata[(i-hands.start)*7]
   if(f>=0&&f<5)return f
  }else if((id===5||id===6)&&i>=feet.start&&i<feet.end){
   const m=(i-feet.start)*6,f=Math.round(feet.field[m])
   if(f>=0&&f<5&&feet.field[m+1]>.08)return f
  }
  return -1
 }
 function digit(q){
  const hand=q.region===1||q.region===2
  if(!(hand||q.region===5||q.region===6)||!q.c?.edges||!q.anchor)return
  const e=q.c.edges.at(-1)
  if(!e?.digits)return
  const p=q.anchor,scores=[0,0,0,0,0],lengths=[0,0,0,0,0]
  for(let l=0;l<3;l++){
   const i=p[l],w=p[l+3]
   if(hand){
    const m=(i-hands.start)*7,f=hands.metadata[m]
    if(f>=0&&f<5){scores[f]+=w;lengths[f]+=w*hands.metadata[m+1]}
   }else if(i>=feet.start&&i<feet.end){
    const m=(i-feet.start)*6,f=Math.round(feet.field[m]),v=feet.field[m+1]
    if(f>=0&&f<5&&v>.08){
     scores[f]+=v*w
     const k=(i-feet.start)*3,r=footBones[e.id][f][0]
     lengths[f]+=v*w*((feet.points[k+1]-r[1])*soleC+(feet.points[k+2]-r[2])*soleD)
    }
   }
  }
  const strength=Math.max(...scores)
  if(strength<(hand?.045:.11))return
  const f=scores.indexOf(strength),chain=e.digits[f]
  const length=hand?handBones[f][5].reduce((a,b)=>a+b):Math.max(4,soleC*(footBones[e.id][f].at(-1)[1]-footBones[e.id][f][0][1])+soleD*(footBones[e.id][f].at(-1)[2]-footBones[e.id][f][0][2]))
  const along=clamp(lengths[f]/strength/length,.16,1)
  const name=(e.id===1||e.id===5?'右':'左')+(hand?fingers:toes)[f]
  return info(hand?'finger':'toe',name,{e,chain,f,along,length})
 }
 // Collect the intervening digits only once for two grips on the same
 // extremity. The thumb is stored last but is radial to the index finger.
 function between(a,b){
  if(!a||!b||a.e!==b.e)return null
  const hand=a.e.id<3,rank=f=>hand&&f===4?-1:f
  const low=Math.min(rank(a.f),rank(b.f)),high=Math.max(rank(a.f),rank(b.f))
  if(high-low<=1)return null
  const span=[],start=hand?hands.start:feet.start,end=hand?start+hands.count:feet.end
  for(let i=start;i<end;i++){
   if(regions[i]!==a.e.id)continue
   const f=digitAt(a.e.id,i)
   if(f>=0&&rank(f)>low&&rank(f)<high)span.push(3*i)
  }
  return new Uint32Array(span)
 }
 // A band hugs a cross-section of the posed scan. Cache indices only:
 // positions change every time one of the underlying phalanges bends.
 function loop(op){
  const {e,f,along,length}=op,hand=e.id<3
  const start=hand?hands.start:feet.start,end=hand?start+hands.count:feet.end
  const root=hand?null:footBones[e.id][f][0],at=length*clamp(along,.15,.91)
  const rows=[],near=[],before=[],after=[]
  let best=Infinity
  for(let i=start;i<end;i++){
   if(regions[i]!==e.id||digitAt(e.id,i)!==f)continue
   const k=(i-start)*3
   const q=hand?hands.metadata[7*(i-start)+1]:(feet.points[k+1]-root[1])*soleC+(feet.points[k+2]-root[2])*soleD
   const dl=q-at
   rows.push([3*i,dl]);best=Math.min(best,Math.abs(dl))
  }
  for(const [k,dl] of rows){
   if(Math.abs(dl)<=best+(hand?.62:1.28))near.push(k)
   if(dl<-.45&&dl> -7)before.push(k)
   if(dl>.45&&dl<7)after.push(k)
  }
  if(near.length<3)return null
  const P=A.position.array,lo=new V(),hi=new V(),d=new V(),x=new V(),y=new V()
  function mid(vertices,c){
   if(!vertices.length)vertices=near
   lo.setScalar(Infinity);hi.setScalar(-Infinity)
   for(const k of vertices){d.fromArray(P,k);lo.min(d);hi.max(d)}
   c.addVectors(lo,hi).multiplyScalar(.5)
  }
  return (c,axis)=>{
   mid(near,c);mid(before,x);mid(after,y)
   axis.subVectors(y,x).normalize()
   let r2=0
   for(const k of near){
    d.fromArray(P,k).sub(c)
    r2=Math.max(r2,d.lengthSq()-d.dot(axis)**2)
   }
   return Math.sqrt(r2)
  }
 }
 // Use the same moving two curves as the skin shader. A closed lid
 // owns the centre; only the exposed middle can select the globe.
 function margins(q,eye,band){
  const x=(q.x-314)/.956
  if(!eye){
   lipSection(band,x,face.open,face.tension,face.lip,face.bite,face.bias,face.blank,face.lipPin)
   return
  }
  lidSection(band,x,face)
 }
 function facial(q,touch){
  if(q.p!==0||q.hair||q.back||q.depthZ<18)return
  const x=(q.x-314)/.956,y=52+(q.y-60)/.955,d=Math.abs(x-.46)
  if(d>=7.06&&d<23.39&&y>=56&&y<73.1&&q.depthZ<38.3-.205*d){
   const side=+(x>.46),edge={}
   margins(q,true,edge)
   const dy=y-edge.upper,ey=edge.lower-y
   if(dy< -3.19||ey< -2.91)return
   const band=touch?1.47:1.04
   if(dy>band&&ey>band)return null
   return info('lid',(side?'左':'右')+(dy<=ey?'上眼睑':'下眼睑'),{side,upper:dy<=ey})
  }
  if(Math.abs(x-.57)<6.4&&Math.abs(y-84.55)<6.5){
   const band={}
   margins(q,false,band)
   if(y<band.upper-2.6||y>band.lower+2.46)return
   const upper=y<(band.upper+band.lower)*.5
   return info('mouth',upper?'上唇':'下唇',{upper})
  }
 }
 function find(q,touch=false){
  if(q.patch)return info('prop',q.patch.userData.pinch)
  if(!q.anchor||q.depthZ==null)return
  if(q.cap)return info('section','断面')
  if(q.tuft&&q.hair)return info('hair','发束')
  if(q.p===0){
   const lid=facial(q,touch)
   if(lid)return lid
  }
  const d=digit(q)
  if(d)return d
  if(q.hair)return info('hair','发束')
  if(q.fabric)return info('cloth','衣料')
  return info('skin',q.p===0?'面部':'局部皮肤')
 }
 // Restrict a pinch to the connected component of the picked triangle.
 // Adjacency is welded by exact bind coordinates, not vertex index, so
 // split UV islands stay together and layered cloth cannot pull the skin.
 function patch(q,op){
  if(op.zone==='hair'&&q.anchor&&locks.grip)return locks.grip(q,skull)
  const prop=q.patch,p=q.anchor
  const geometry=prop?prop.geometry:geo,attrs=geometry.attributes
  const P=attrs.position.array,N=attrs.normal.array
  const origin=prop?prop.worldToLocal(q.world.clone()):new V(q.x,q.y,q.depthZ)
  const limits=prop?null:traceLimits(q)
  // At a freshly split hem the cloth, skin and lining share the same
  // material rim. Grip the entire local cross-section on this side only.
  const rim=op.zone==='cloth'&&limits&&Math.min(q.y-limits[0],limits[1]-q.y)<1.45
  const cloth=op.zone==='cloth'&&!rim,layers=cloth||op.zone==='hair'
  // A shared edge is sewn on both sides. A pull on the exposed skin
  // below a collar or cuff must leave the same border fixed as a pull
  // on the garment. A cut edge still moves with its whole section.
  const skin=!prop&&op.zone==='skin'&&q.region>0&&!q.cap&&
   (!limits||Math.min(q.y-limits[0],limits[1]-q.y)>=1.45)
  function covered(i){
   const j=3*i,r=A.rest.array
   return panelEdges(r[j],r[j+1],r[j+2],regions[i],s.outfit,A.section.array[4*i+1],B[j+1])>=0
  }
  const inner=prop?1.54*(prop.userData.range||14):op.zone==='hair'?16.7:cloth?19.6:
   op.zone==='lid'?6.9:op.zone==='mouth'?7.86:q.cap?8.4:q.p===0?8.3:q.p>=7?7.42:14.6
  // A short pull affects just the pinch. Larger displacements recruit
  // its neighbours on this connected surface. Keep lips, eyelids and
  // separate small props within their original, much narrower patch.
  const grow=cloth?1.67:op.zone==='hair'?1.86:
   (rim||op.zone==='skin')&&q.p>0&&q.p<7?1.26:1
  const R=inner*grow
  const src=prop?P:B,F=prop?geometry.index.array:index.triangles
  const points=new Map(),weld=new Map(),near=[],faces=[]
  const {x,y,z}=origin
  function vertex(i){
   if(points.has(i))return points.get(i)
   const j=i*3,u=src[j],v=src[j+1],w=src[j+2]
   const dist2=(u-x)**2+(v-y)**2+(w-z)**2
   if(dist2>=R*R||limits&&(v<limits[0]||v>limits[1]))return null
   if(!prop){
    if((cloth||rim)&&regions[i]!==q.region)return null
    if(q.cap){
     // Adjacent faces can share a bind height, never a chart.
     if(A.section.array[4*i+3]<=.5||A.hitPage.array[2*i]!==A.hitPage.array[2*p[0]])return null
    }else if(A.section.array[4*i+3]>.5)return null
    if(!q.cap&&q.region===0&&!!q.hair!==(locks.field[i]>0))return null
    if(!q.cap&&!rim&&q.region>0&&!!q.fabric!==covered(i))return null
   }
   const key=u+'/'+v+'/'+w
   let t=weld.get(key)
   if(!t){
    const d=Math.sqrt(dist2)/R
    t={indices:[],links:[],d}
    weld.set(key,t)
   }
   points.set(i,t);t.indices.push(i)
   return t
  }
  const link=(a,b)=>{if(a&&b&&a!==b){a.links.push(b);b.links.push(a)}}
  function visit(j){
   const a=vertex(F[j]),b=vertex(F[j+1]),c=vertex(F[j+2])
   link(a,b);link(b,c);link(c,a)
   if(layers||skin){
    if(a&&b&&c)faces.push([a,b,c])
    else if((a||b||c)&&(layers||!a&&covered(F[j])||!b&&covered(F[j+1])||!c&&covered(F[j+2]))){
     // A triangle straddling fabric and dermis must keep its original
     // strain. Its cloth vertices are the attachment, not a free hem.
     for(const t of [a,b,c])if(t){
      t.edge=true
      if(cloth||skin)t.sewn=true
     }
    }
   }
  }
  if(prop){
   for(let j=0;j<F.length;j+=3)visit(j)
  }else for(const block of index.bins()){
   // A sleeve or trouser transition can have its first vertex in
   // the *other* chart. Include the edge but never move that chart.
   if(block.id!==q.region&&!cloth&&!skin)continue
   const {min,max}=block.material
   if(x+R<min.x||x-R>max.x||y+R<min.y||y-R>max.y||z+R<min.z||z-R>max.z)continue
   for(const j of block.list)visit(j)
  }
  const start=prop?[q.triangle.a,q.triangle.b,q.triangle.c]:p.slice(0,3)
  for(const i of start){
   const a=points.get(i)
   if(a&&!a.seen){a.seen=true;near.push(a)}
  }
  let pin
  if(prop){
   const tri=new T.Triangle().setFromAttributeAndIndices(attrs.position,...start)
   pin=tri.getBarycoord(origin,new V())
   if(!geometry.userData.pinchBounds){
    geometry.computeBoundingSphere()
    geometry.boundingSphere.radius+=R*.537
    geometry.userData.pinchBounds=true
   }
  }
  function contact(out){
   out.set(0,0,0)
   for(let i=0;i<3;i++)out.addScaledVector(localPoint.fromArray(P,start[i]*3),pin.getComponent(i))
   return out.applyMatrix4(prop.matrixWorld)
  }
  const ids=[],weights=[],gradient=[],extra=[],slope=[]
  function falloff(d,r){
   const u=clamp((d-.071)/.929,0,1)
   return -6*u*(1-u)/(.929*r*r*Math.max(d,.001))
  }
  for(const t of near){
   for(const a of t.links)if(!a.seen){a.seen=true;near.push(a)}
   const w=1-footSoft(.071,1,t.d*grow),v=falloff(t.d*grow,inner)
   const dw=1-footSoft(.071,1,t.d)-w,dv=falloff(t.d,R)-v
   for(const i of t.indices){
    ids.push(i*3);weights.push(w);gradient.push(v)
    extra.push(dw);slope.push(dv)
   }
  }
  const anchored=skin&&near.some(t=>t.sewn)
  const elastic=(layers||anchored)&&near.length?materialPinch(T,near,faces,q,P,N,B,R,op.zone==='hair',skin):null
  const backup=new Float32Array(6*ids.length)
  const delta=new V(),localPoint=new V()
  let applied=false
  function mark(){
   if(prop)attrs.position.needsUpdate=attrs.normal.needsUpdate=true
  }
  function revert(){
   if(!applied)return
   for(let j=0;j<ids.length;j++){
    const k=ids[j],s=6*j
    P[k]=backup[s];P[k+1]=backup[s+1];P[k+2]=backup[s+2]
    N[k]=backup[s+3];N[k+1]=backup[s+4];N[k+2]=backup[s+5]
   }
   mark();applied=false
  }
  function deform(vector,roll){
   if(prop){
    localPoint.copy(vector).add(q.world)
    delta.copy(prop.worldToLocal(localPoint)).sub(origin)
   }else delta.set(vector.x,-vector.y,vector.z)
   // The falloff and this cap keep the displacement's Jacobian
   // positive. Transform normals with its inverse transpose.
   delta.clampLength(0,R*.537)
   // Phase out the smaller kernel before it reaches its own limit.
   const mix=grow>1?footSoft(.247,.524,delta.length()/inner):0
   const dx=delta.x,dy=delta.y,dz=delta.z
   const center=localPoint
   if(prop)center.copy(origin)
   else{
    center.set(0,0,0)
    for(let l=0;l<3;l++){
     const j=p[l]*3,w=p[l+3]
     center.x+=P[j]*w;center.y+=P[j+1]*w;center.z+=P[j+2]*w
    }
   }
   if(elastic){
    for(let j=0;j<ids.length;j++){
     const k=ids[j],s=6*j
     backup[s]=P[k];backup[s+1]=P[k+1];backup[s+2]=P[k+2]
     backup[s+3]=N[k];backup[s+4]=N[k+1];backup[s+5]=N[k+2]
    }
    elastic(center,delta,roll);applied=true;return
   }
   for(let j=0;j<ids.length;j++){
    const k=ids[j],s=6*j,w=weights[j]+mix*extra[j]
    const x=P[k],y=P[k+1],z=P[k+2],a=N[k],b=N[k+1],c=N[k+2]
    backup[s]=x;backup[s+1]=y;backup[s+2]=z
    backup[s+3]=a;backup[s+4]=b;backup[s+5]=c
    P[k]=x+dx*w;P[k+1]=y+dy*w;P[k+2]=z+dz*w
    const f=gradient[j]+mix*slope[j],u=f*(x-center.x),v=f*(y-center.y),h=f*(z-center.z)
    const r=(a*dx+b*dy+c*dz)/Math.max(.38,1+dx*u+dy*v+dz*h)
    const X=a-u*r,Y=b-v*r,Z=c-h*r,m=1/(Math.sqrt(X*X+Y*Y+Z*Z)||1)
    N[k]=X*m;N[k+1]=Y*m;N[k+2]=Z*m
   }
   mark();applied=true
  }
  return {revert,deform,R,count:ids.length,prop,contact}
 }
 function begin(op,q){
  restore()
  if(active)release(false)
  const c=active={op,q,vector:new V(),v:new V(),local:new V(),revision:index.version}
  if(op.e){
   const chain=op.chain
   op.e.pincer=c
   c.base=chain.map(b=>b.bend);c.splay=chain.splay
   c.angles=c.base.slice();c.fan=c.splay
  }else if(op.zone==='lid'||op.zone==='mouth'){
   c.edge={}
   margins(q,op.zone==='lid',c.edge)
   c.margin=c.edge[op.upper?'upper':'lower']
  }else{
   c.patch=patch(q,op)
   const e=q.c?.edges?.at(-1)
   if(op.zone==='skin'&&e?.arch&&q.anchor&&q.region===e.id){
    let x=0,y=0,z=0
    for(let i=0;i<3;i++){
     const k=q.anchor[i]*3,w=q.anchor[i+3]
     x+=w*B[k];y+=w*B[k+1];z+=w*B[k+2]
    }
    c.arch=articulation.control(e,(x-bindX(e.id,y))*side(e.id),y-(e.id<3?263:518),z)
   }
  }
  // Consume excess travel at the physical stops. A reversal must work
  // immediately, even after dragging past the edge of a small screen.
  c.range=op.e?Math.max(6.4,op.length*op.along*2.18):
   op.zone==='lid'||op.zone==='mouth'?10.4:c.patch.R*.889
  return c
 }
 // Match the visible tip to the actual deformed triangle. Lip and lid
 // contours also travel within the skin in the fragment shader.
 function follow(op,out){
  const c=active
  if(!c||op!==c.op)return
  if(c.patch?.prop)c.patch.contact(out)
  else if(c.edge){
   margins(c.q,op.zone==='lid',c.edge)
   const at=c.edge[op.upper?'upper':'lower']
   // The original triangle may now be inside the aperture. Read the
   // posed skin at the new margin, including its height and jaw pose.
   if(face.margin(c.v,(c.q.x-314)/.956,at+(op.upper?-.15:.15))){
    c.v.z+=.19;out.copy(c.v).applyMatrix4(skull.matrixWorld)
    return
   }
   const y=at-c.margin
   c.v.set(0,.955*y,0).applyQuaternion(skull.quaternion)
   c.v.y*=-1
   out.add(c.v)
  }
 }
 function move(v,roll,c=active){
  if(!c)return 0
  const {op}=c
  c.vector.copy(v);c.roll=roll
  if(op.e){
   const {e,f,along,length}=op,hand=e.id<3
   // Express the pull in the moving palm or hindfoot basis. The lever
   // stops at the selected phalanx. A proximal grasp leaves the tip free.
   const {a,b}=e,yaw=downAngle(a,b),pitch=Math.atan2(nodeHeight(e.id,b)-nodeHeight(e.id,a),dist(a,b))
   const angle=(e.roll||0)+(e.mount||0),cr=Math.cos(angle),sr=Math.sin(angle),cp=Math.cos(pitch),sp=Math.sin(pitch)
   const u=Math.cos(yaw)*v.x-Math.sin(yaw)*v.y
   const y=-Math.sin(yaw)*v.x-Math.cos(yaw)*v.y,z=v.z*cp-y*sp
   const U=(u*cr+z*sr)*side(e.id),V=y*cp+v.z*sp,W=z*cr-u*sr
   const L=Math.max(3.2,length*along)
   let normal=hand?-W:soleD*V-soleC*W
   let axial=hand?V:soleC*V+soleD*W
   let lateral=U
   if(hand&&e.arch?.active){
    const t=f===4?thumbBase(e,e.opposition||0,e.swing||0):e.arch.ray[f]
    normal=-(U*t.nx+V*t.ny+W*t.nz)
    axial=U*t.fx+V*t.fy+W*t.fz
    lateral=U*t.ux+V*t.uy+W*t.uz
   }
   const bend=articulation.grasp(c,axial,normal,roll)
   const fan=clamp(lateral*1.27/L,-1,1)
   c.fan=c.splay+fan*(hand?side(e.id)*(f===4?.428:.302):.202)
   return Math.min(1,Math.max(Math.abs(fan),Math.abs(bend)))
  }
  if(c.edge){
   c.local.set(v.x,-v.y,v.z).applyQuaternion(skull.quaternion.clone().invert())
   c.local.y=clamp(c.local.y,-9.5,9.5)
   return Math.min(1,v.length()/5.3)
  }
  if(c.arch)articulation.pull(c.arch,v,roll)
  const {R}=c.patch
  const l=v.length()
  const localFraction=c.arch?1-.56*c.arch.amount:1
  c.vector.multiplyScalar(l>0?localFraction*R*.537*Math.tanh(1.12*l/(R*.537))/l:0)
  return Math.min(1,Math.max(l/(R*.54),Math.abs(roll)))
 }
 function captureLid(){
  const c=active
  if(c?.op.zone==='lid'&&c.end==null)return face.lidRecord(c.op,(c.q.x-314)/.956,c.local)
 }
 function release(soft){
  if(!active)return
  if(active.arch){
   const q=active.arch.e.arch
   if(q.controls===active.arch)q.controls=null
   active.arch=null
  }
  if(active.op.e){
   delete active.op.e.pincer
   active=null
  }else if(soft&&s.motion){
   active.end=performance.now();active.duration=active.q.patch?263:active.op.zone==='hair'?436:active.op.zone==='cloth'?313:182
  }else{
   active.patch?.revert();active=null;face.pincer=null
  }
 }
 function restore(){
  const dirty=!!previous
  previous?.revert();previous=null
  return dirty
 }
 function step(t){
  face.pincer=null
  if(!active||active.op.e)return
  const c=active
  if(c.revision!==index.version&&!c.q.patch){release(false);return}
  let strength=1
  if(c.end!=null){
   const age=clamp((performance.now()-c.end)/c.duration,0,1)
   if(age>=1){active=null;return}
   const swing=c.op.zone==='hair'?5.1:c.op.zone==='cloth'?3.54:2.14
   strength=(1-age)**2*(1+age*2)*Math.cos(swing*age)
  }
  if(c.op.zone==='mouth'||c.op.zone==='lid'){
   face.pincer={...c.op,x:(c.q.x-314)/.956,dy:c.local.y*strength,dx:c.local.x*strength,dz:c.local.z*strength}
  }
  c.twist=(c.roll||0)*strength
  c.v.copy(c.vector).multiplyScalar(strength)
 }
 function apply(){
  if(!active?.patch||!active.v.lengthSq())return false
  active.patch.deform(active.v,active.twist)
  previous=active.patch
  return true
 }
 return {begin,move,release,captureLid,restore,step,apply,patch,find,facial,digit,digitAt,loop,between,follow,get current(){return active}}
}
// A small temporary cloth/lock solver. Each welded point has one
// displacement but can have several shading normals along a scan seam.
// Capture the rest lengths in the current pose, never in a past frame.
function materialPinch(T,points,faces,q,P,N,B,R,hair,skin=false){
 const V=T.Vector3,edges=[],tris=[]
 const phase=hair?lockPhase(q.x,q.y,q.depthZ):0
 for(let j=0;j<points.length;j++){
  const t=points[j],k=3*t.indices[0]
  t.id=j;t.k=k
  t.base=new V();t.next=new V();t.before=new V();t.after=new V()
  if(hair){
   const wrap=Math.abs(lockPhase(B[k],B[k+1],B[k+2])-phase)
   t.band=Math.min(wrap,Math.abs(wrap-84*Math.PI),R*t.d)
   // The upper end resists a pull, free ends below the grip follow it.
   t.root=clamp((q.y-B[k+1])/R,0,1)
   t.tip=clamp((B[k+1]-q.y)/R,0,1)
  }
 }
 for(const a of points)for(const b of new Set(a.links)){
  if(a.id>=b.id)continue
  const axial=hair?Math.abs(B[a.k+1]-B[b.k+1])/Math.max(.01,Math.hypot(B[a.k]-B[b.k],B[a.k+1]-B[b.k+1],B[a.k+2]-B[b.k+2])):0
  edges.push({a,b,rest:0,limit:hair?1.43-.29*axial:skin?1.53:1.265})
 }
 for(const f of faces)if(f.every(t=>t.seen))tris.push(f)
 // Transport the restraint over the cloth graph, not by 3-D
 // proximity. Two close sleeve folds can have very different ease.
 const queue=[]
 if(!hair){
  for(const t of points){
   t.ease=t.sewn?0:Infinity
   if(t.sewn)queue.push(t)
  }
  for(let i=0;i<queue.length;i++){
   const t=queue[i],j=t.k
   for(const a of t.links){
    if(a.ease<=t.ease)continue
    const k=a.k
    const d=t.ease+Math.hypot(B[j]-B[k],B[j+1]-B[k+1],B[j+2]-B[k+2])
    if(d>=(skin?1.63:1)*R||a.ease<=d+.001)continue
    a.ease=d;queue.push(a)
   }
  }
 }
 const anchored=queue.length>0
 const n=new V(),u=new V(),v=new V(),w=new V(),e=new V(),h=new V(),normal=new V(),rotation=new T.Quaternion()
 function areas(a,b,c,x,y,z){
  e.subVectors(b,a);h.subVectors(c,a)
  normal.crossVectors(e,h)
  x.add(normal);y.add(normal);z.add(normal)
 }
 function solve(center,delta,roll){
  const length=delta.length(),pull=footSoft(0,.48,length/R)
  n.set(0,0,0)
  for(const t of points){
   t.base.fromArray(P,t.k)
   t.before.set(0,0,0);t.after.set(0,0,0)
   if(t.d<.47)n.addScaledVector(w.fromArray(N,t.k),1-footSoft(.02,.47,t.d))
  }
  if(n.lengthSq()<.001)n.fromArray(N,points[0].k)
  n.normalize()
  // Project drag onto the actual garment or the moving head. Resist
  // pushing it through the solid surface and lift a small gathered fold.
  const axial=delta.dot(n)
  u.copy(delta).addScaledVector(n,-axial)
  const tangent=u.length()
  if(tangent<.01)u.set(0,1,0).addScaledVector(n,-n.y)
  if(u.lengthSq()<.00001)u.set(1,0,0)
  u.normalize();v.crossVectors(n,u).normalize()
  const rise=(hair?.24:.34)*tangent
  const twist=clamp(roll||0,-1.5,1.5)*pull
  for(const t of points){
   const r=w.subVectors(t.base,center),side=v.dot(r),along=u.dot(r)
   let gain
   if(skin){
    // Limit travel by distance measured along the skin to the first
    // mixed triangle. A pull can lift a fold but cannot turn a single
    // row at the seam into a stretched flap. Preserve inward motion.
    const base=1-footSoft(.071,1,t.d)
    const tight=1-footSoft(.071,1,1.26*t.d)
    const w=lerp(tight,base,footSoft(.247,.524,1.26*length/R))
    const span=(.43+.14*footSoft(2,14,t.ease))*t.ease
    const power=span>0?w/Math.sqrt(Math.sqrt(1+(length*w/span)**4)):0
    t.next.copy(t.base).addScaledVector(delta,power)
    t.mobility=footSoft(0,3.8,t.ease)*footSoft(0,.19,t.d)*(1-footSoft(.62,.98,t.d))
    continue
   }
   if(hair){
    const spread=(.29+.29*pull)*R
    const lateral=t.band/spread
    const span=t.d*(1.34-.34*pull+.48*t.root-.22*t.tip)
    const d=Math.hypot(span,.76*lateral)
    gain=(1-footSoft(.09,1,d))*(1-footSoft(.78,1,t.d))
   }else{
    gain=1-footSoft(.066,1,t.d*(1.47-.47*pull))
   }
   if(t.edge)gain*=footSoft(.38,.96,1-t.d)
   const offset=Math.max(-1.12,axial)+(rise+twist*side*.36)
   const z=offset*(hair?1:1+.32*Math.sin(along*.39)*Math.sin(side*.73))
   const lateral=hair?(.32*t.tip*tangent*twist-.079*side*pull):
    (-.24*side*pull+.36*twist*along-.78*Math.sin(side*.68)*pull)
   t.next.copy(t.base).addScaledVector(u,tangent*gain).addScaledVector(n,z*gain).addScaledVector(v,lateral*gain)
   // Fingertip and fixed boundary weights are constraints. The spring
   // solve distributes excess stretch to their immediate neighbours.
   t.mobility=(t.edge?.1:1)*footSoft(0,.21,t.d)*(1-footSoft(.74,.99,t.d))
   if(anchored&&t.ease<R){
    const d=t.ease,f=footSoft(0,10,d)
    // A short sleeve or collar forms a raised tuck rather than
    // stretching the last skin triangle across the whole gesture.
    const span=(.39+.17*f)*d, lift=(.58+.19*f)*d
    const stretch=tangent*gain, width=lateral*gain
    const travel=Math.hypot(stretch,width)
    const amt=travel>0&&span>0?span*Math.tanh(travel/span)/travel:0
    const height=lift?lift*Math.tanh((z*gain+.31*travel*(1-amt))/lift):0
    t.next.copy(t.base).addScaledVector(u,stretch*amt)
     .addScaledVector(v,width*amt).addScaledVector(n,height)
    t.mobility*=footSoft(0,3.8,d)
   }
  }
  for(const link of edges)link.rest=link.a.base.distanceTo(link.b.base)
  for(let pass=0;pass<(anchored?6:4);pass++){
   for(let j=0;j<edges.length;j++){
    const {a,b,rest,limit}=edges[pass%2?edges.length-1-j:j]
    const M=a.mobility+b.mobility
    if(M<.0001||rest<1e-4)continue
    const p=a.next,q=b.next
    const x=q.x-p.x,y=q.y-p.y,z=q.z-p.z
    const len=Math.sqrt(x*x+y*y+z*z)
    if(len<1e-6)continue
    const err=len-clamp(len,rest*.72,rest*limit)
    if(!err)continue
    const gain=.78*err/(len*M),wa=gain*a.mobility,wb=-gain*b.mobility
    p.x+=x*wa;p.y+=y*wa;p.z+=z*wa
    q.x+=x*wb;q.y+=y*wb;q.z+=z*wb
   }
  }
  for(const [a,b,c] of tris){
   areas(a.base,b.base,c.base,a.before,b.before,c.before)
   areas(a.next,b.next,c.next,a.after,b.after,c.after)
  }
  // Rotate the authored normals by the change in each one-ring area.
  // This retains the painted edge treatment of the original mesh.
  for(const t of points){
   // A shared corner still shades a cloth triangle. Its normal must
   // stay fixed too, or lighting alone can make an anchored cuff warp.
   if(t.sewn)continue
   if(t.before.lengthSq()>1e-10&&t.after.lengthSq()>1e-10){
    rotation.setFromUnitVectors(t.before.normalize(),t.after.normalize())
   }else rotation.identity()
   for(const i of t.indices){
    const k=3*i
    P[k]=t.next.x;P[k+1]=t.next.y;P[k+2]=t.next.z
    w.fromArray(N,k).applyQuaternion(rotation).normalize()
    N[k]=w.x;N[k+1]=w.y;N[k+2]=w.z
   }
  }
 }
 return solve
}
