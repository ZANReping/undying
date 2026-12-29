// Local cuts are contours on the posed mesh. They do not add a plane
// across a whole hand or rib cage. The two copies of each interpolated
// edge share exactly one position up to the moment of separation.
function localCuts(){
 return Array.isArray(s.fragments)?s.fragments:[]
}
function sliceSide(q){
 if(q.region!==3||q.cap||q.organ||q.loose||q.y<128||q.y>173||q.depthZ<11)return
 const dir=q.x>=314?1:-1,x=(q.x-314)*dir
 const axis=q.approach
 if(x<4||x>40||!axis||-dir*axis.x<.53||Math.abs(axis.x)<Math.abs(axis.z)*.8)return
 if(((x-18.7)/22.9)**2+((q.y-151)/24)**2>1.26)return
 return {id:3,lateral:true,dir,r:18.6,x:314+dir*18.7,y:151,label:(dir<0?'右':'左')+'侧胸',
  key:'panel'+dir}
}
function digitSlice(q,precision){
 const d=precision.digit(q)
 if(!d)return
 const id=q.region,hand=id<3
 const u=hand?clamp(d.along*.78,.31,.76):clamp(d.along*.82,.57,.75)
 const line=hand?Math.max(5.43,d.length*u):Math.max(d.f===4?7.47:8.8,d.length*u)
 return {id,f:d.f,line,key:'digit'+id+'-'+d.f,label:d.label,digit:true,x:q.x,y:q.y}
}
function addLocalCut(site){
 if(!site||localCuts().some(p=>p.key===site.key))return false
 const row={...site,uid:'chip-'+Date.now().toString(36)+'-'+site.key,outfit:s.outfit,dye:s.palette||0}
 ;(s.fragments??=[]).push(row)
 updateDigitLimits()
 return true
}
function updateDigitLimits(){
 for(const id of ids)if(rig[id])rig[id].limits=null
 for(const p of localCuts())if(p.digit&&rig[p.id]){
  const mask=rig[p.id].limits??=new Float32Array(5)
  mask[p.f]=p.line
 }
}
function makeFragments(T,geo,sections,hands,feet,n){
 const V=T.Vector3,A=geo.attributes,B=A.bindPoint.array,R=sections.regionAt,S=A.section.array
 const P=A.position.array,N=A.normal.array
 const temp=new V(),vec=new V(),ref=new V(),normal=new V(),other=new V(),centre=new V()
 const up=new V(),across=new V(),matrix=new T.Matrix4(),quaternion=new T.Quaternion(),q0=new T.Quaternion()
 const slots=A.position.count
 const raised=new Map(),capOwner=new Map()
 const stats={cuts:0,contours:0,surfaces:0,rim:0}
 let list=[],keys='',head=null,ready=false,generation=0
 function signature(){
  const rows=localCuts()
  const a=rig[1]?.mark?.rootJoint,b=rig[2]?.mark?.rootJoint
  if(!rows.length&&!a&&!b)return ''
  const k=rows.map(f=>f.uid).join('/')+'|'+(+!!a)+(+!!b)
  return k
 }
 function score(f,i){
  const k=i*3,id=R[i],x=B[k],y=B[k+1],z=B[k+2]
  if(f.digit){
   if(id!==f.id||i>=n)return -30
   if(id<3){
    const j=(i-hands.start)*7
    return j>=0&&hands.metadata[j]===f.f?hands.metadata[j+1]-f.line:-9
   }
   if(i<feet.start||i>=feet.end)return -18
   const m=(i-feet.start)*6,r=footBones[id][f.f][0]
   if(Math.round(feet.field[m])!==f.f||feet.field[m+1]<.07)return -8
   return (feet.points[m/2+1]-r[1])*soleC+(feet.points[m/2+2]-r[2])*soleD-f.line
  }
  if(f.rootJoint){
   if(id===f.id)return y<f.y?10:-10
   if(id!==3||y<95||y>164)return -54
   // The oblique plane runs from the lateral clavicle to the axilla.
   return side(f.id)*(x-314)-31.8-.202*(y-116)-.8*Math.max(0,y-134)
  }
  if(id!==3||y<120||y>182)return -40
  const u=(x-314)*f.dir
  const radial=((u-19.5)/18.2)**2+((y-150.9)/21.9)**2
  // The sloping base meets the outside of the rib cage. Leave the
  // breastbone, garments on the midline and opposite side intact.
  return Math.min(11.4*(1-radial),z-23.7+.175*(u-18)-.005*(y-151)**2)
 }
 // Attribute a grab to the same side as its actual point on the
 // clipped triangle. A neighbouring finger can share the same chart
 // coordinates, so comparing the row or nearest tip is insufficient.
 function offset(f,a){
  return score(f,a[0])*a[3]+score(f,a[1])*a[4]+score(f,a[2])*a[5]
 }
 function owner(d){
  if(!d.a||d.cap||d.item||!rig[d.region]?.limits)return
  for(const f of localCuts())if(f.digit&&f.id===d.region&&offset(f,d.a)>0)return f
 }
 // A user may undo an erasure after the original hand has moved.
 // Keep a sparse mapping to the frozen vertex array, including the
 // outside endpoint of triangles which cross the cut plane.
 function digitPoints(g,seen,attrs,origin){
  const ids=new Map(),outer=[]
  let ix=0
  for(const i of seen){
   ids.set(i,ix)
   ix+=3
  }
  for(const {i,j} of g.rim)for(const v of [i,j])if(!ids.has(v)){
   ids.set(v,-outer.length-1)
   outer.push(P[v*3],P[v*3+1],P[v*3+2],N[v*3],N[v*3+1],N[v*3+2])
  }
  const points=attrs.position.array,normals=attrs.normal.array
  return d=>{
   const a=d.a
   vec.setScalar(0);normal.setScalar(0)
   for(let j=0;j<3;j++){
    const k=ids.get(a[j]),w=a[j+3]
    if(!w)continue
    if(k===undefined)return false
    vec.addScaledVector(k<0?temp.fromArray(outer,-1-k):temp.fromArray(points,k),w)
    normal.addScaledVector(k<0?temp.fromArray(outer,2-k):temp.fromArray(normals,k),w)
   }
   d.local=vec.sub(temp.fromArray(origin)).toArray()
   d.outward=normal.normalize().toArray()
   return true
  }
 }
 // Slice the detached surface in its longitudinal coordinate before
 // freezing it. The rings follow a bent digit even when two parts of it
 // touch, and give a band and the contact solver a common centre line.
 function fitDigit(g,origin,shapes){
  const {f,inside}=g,scores=new Map()
  let max=0
  for(const i of inside)if(!scores.has(i)){
   const t=Math.max(0,score(f,i))
   scores.set(i,t);max=Math.max(max,t)
  }
  if(max<.1)return
  const count=clamp(Math.ceil(max/1.65),5,16),rings=[]
  const low=new V(),high=new V(),z=new V(0,0,1)
  for(let j=0;j<=count;j++){
   const t=max*lerp(.003,.985,j/count),loop=[]
   low.setScalar(Infinity);high.setScalar(-Infinity)
   for(let k=0;k<inside.length;k+=3)for(let l=0;l<3;l++){
    const a=inside[k+l],b=inside[k+(l+1)%3],u=scores.get(a),v=scores.get(b)
    if(u>t||v<=t)continue
    const point=new V().fromArray(P,3*a).lerp(temp.fromArray(P,3*b),(t-u)/(v-u)).sub(origin)
    low.min(point);high.max(point);loop.push(point)
   }
   if(loop.length>=3)rings.push({t,loop,c:new V().addVectors(low,high).multiplyScalar(.5)})
  }
  if(rings.length<3)return
  let path=0
  for(let i=0;i<rings.length;i++){
   const r=rings[i],a=rings[Math.max(i-1,0)],b=rings[Math.min(i+1,rings.length-1)]
   path+=r.c.distanceTo(a.c);r.s=path
   const axis=r.axis=new V().subVectors(b.c,a.c).normalize()
   const radii=r.loop.map(p=>p.sub(r.c).projectOnPlane(axis).length()).sort((a,b)=>a-b)
   r.radius=clamp(radii[Math.floor(radii.length*.82)],.48,f.id<3?3.7:5.7)
   // Fit the solid to the narrow side of a flattened cross-section.
   // The wider silhouette still supplies the external support points.
   r.core=Math.min(r.radius,radii[Math.floor(radii.length*.16)])
  }
  if(path<.28)return
  // Round each end inwards. A capsule centred exactly on the severing
  // plane would start inside the stump and launch the fragment.
  const first=rings[0],last=rings.at(-1),seed=rings[Math.floor(rings.length/2)]
  const from=Math.min(.43*path,first.radius*.87),to=path-Math.min(.42*path,seed.radius*.82)
  const stops=clamp(Math.ceil((to-from)/3.54),1,4)
  let prev=null,volume=0
  for(let j=0;j<=stops;j++){
   const s=lerp(from,to,j/stops),i=rings.findIndex(r=>r.s>=s)
   const a=rings[i-1]||first,b=rings[i]||last,k=clamp((s-a.s)/(b.s-a.s||1),0,1)
   const c=a.c.clone().lerp(b.c,k),radius=Math.min(path*.5,lerp(a.core,b.core,k)*.96)
   if(prev){
    const dir=new V().subVectors(c,prev.c),length=dir.length()
    const r=Math.max(.46,Math.min(.5*(radius+prev.radius),prev.s,path-s))
    const q=new T.Quaternion().setFromUnitVectors(z,length>.0001?dir.normalize():b.axis)
    shapes.push({capsule:true,center:c.clone().lerp(prev.c,.5).toArray(),rotation:q.toArray(),size:[r*2,r*2,r*2+length]})
    volume+=Math.PI*r*r*(length+4*r/(3*stops))
   }
   prev={c,radius,s}
  }
  return {id:f.id,f:f.f,origin:origin.toArray(),mass:clamp(volume*.00073,.065,.36),
   guide:rings.map(r=>({t:r.t,c:r.c.toArray(),axis:r.axis.toArray(),r:r.radius}))}
 }
 function write(v,i,j,t){
  for(const key of ['rest','uv','repair','fillWeight','feature','bindPoint','finger','section','hitPage']){
   const a=A[key],s=a.itemSize
   for(let h=0;h<s;h++)a.array[s*v+h]=lerp(a.array[s*i+h],a.array[s*j+h],t)
  }
 }
 function copy(v,i){write(v,i,i,0)}
 function clip(f,src,out){
  const shoulder=f.rootJoint,dir=side(f.id),id=shoulder?3:f.id
  const cache=new Map(),seams=new Map(),arcs=[],inside=[],rim=[],holes=[],duplicates=new Map(),mounted=[]
  const group={f,rim,holes,inside,duplicates,shoulder,mounted}
  const values=new Float32Array(n+sections.stats.used)
  for(let i=0;i<values.length;i++){
   const d=score(f,i)
   values[i]=Math.abs(d)<.0002?-.0002:d
  }
  const idx=(i,j)=>Math.min(i,j)*slots+Math.max(i,j)
  function intersection(i,j){
   const key=idx(i,j)
   if(cache.has(key))return cache.get(key)
   const t=values[i]/(values[i]-values[j])
   const v=sections.allocate(id)
   write(v,i,j,t)
   const point=new V().fromArray(B,3*v)
   const key2=Math.round(point.x*500)+'/'+Math.round(point.y*500)+'/'+Math.round(point.z*500)
   let edge=seams.get(key2)
   if(!edge){edge={v,point,twins:[],links:[],seen:false};seams.set(key2,edge)}
   const node={v,i,j,t,edge}
   cache.set(key,node);edge.twins.push(node);rim.push(node)
   return node
  }
  const m=new Array(3)
  for(let j=0;j<src.length;j+=3){
   const a=src[j],b=src[j+1],c=src[j+2]
   if(shoulder&&R[a]===f.id&&S[a*4+3]>.5&&Math.abs(B[3*a+1]-f.y)<.02)continue
   const on=+(values[a]>0)+ +(values[b]>0)+ +(values[c]>0)
   if(on===0){out.push(a,b,c);continue}
   if(on===3){inside.push(a,b,c);continue}
   m[0]=a;m[1]=b;m[2]=c
   const keep=[],take=[]
   let enter,exit
   for(let k=0;k<3;k++){
    const u=m[k],v=m[(k+1)%3],pos=values[u]>0
    ;(pos?take:keep).push(u)
    if(pos===(values[v]>0))continue
    const r=intersection(u,v)
    take.push(r.v);keep.push(r.v)
    if(pos)exit=r.edge;else enter=r.edge
   }
   if(enter!==exit){
    enter.links.push(exit);exit.links.push(enter)
    arcs.push([exit,enter])
   }
   for(let i=2;i<keep.length;i++)out.push(keep[0],keep[i-1],keep[i])
   for(let i=2;i<take.length;i++)inside.push(take[0],take[i-1],take[i])
  }
  if(!rim.length||!inside.length)return
  const kind=shoulder?7.12:f.digit?7.63:8.15
  // The contour may consist of several islands (e.g. the seam of a
  // tailored garment). Give every closed loop its own centre and UVs.
  const make=(x,y,r,point)=>{
   const v=sections.allocate(id)
   S[4*v]=x;S[4*v+1]=y;S[4*v+2]=r;S[4*v+3]=kind
   A.hitPage.array[2*v]=94;A.hitPage.array[2*v+1]=0
   point.toArray(B,3*v)
   capOwner.set(v,f)
   return v
  }
  for(const root of seams.values()){
   if(root.seen)continue
   const nodes=[],stack=[root]
   const c=new V()
   while(stack.length){
    const u=stack.pop()
    if(u.seen)continue
    nodes.push(u);c.add(u.point);u.seen=true
    for(const k of u.links)if(!k.seen)stack.push(k)
   }
   c.multiplyScalar(1/nodes.length)
   const hole={nodes,centre:make(0,0,0,c),edges:[]}
   holes.push(hole)
   let length=0
   const ax=new V(),ay=new V()
   for(const u of nodes){
    const d=temp.subVectors(u.point,c).lengthSq()
    if(d>length){length=d;ax.copy(temp)}
   }
   ax.normalize()
   let thick=0
   for(const u of nodes){
    const d=temp.subVectors(u.point,c).projectOnPlane(ax).lengthSq()
    if(d>thick){thick=d;ay.copy(temp)}
   }
   ay.normalize()
   const rx=Math.max(.15,Math.sqrt(length)),ry=Math.max(.15,Math.sqrt(thick))
   const angles=nodes.length<=6||holes.length>4?[1]:f.digit?[1,.84,.64,.28]:[1,.953,.87,.72,.54,.35,.21,.086]
   hole.radius=Math.min(rx,ry)
   for(const u of nodes){
    u.hole=hole
    const a=temp.subVectors(u.point,c),x=ax.dot(a)/rx,y=ay.dot(a)/ry
    u.rings=angles.map(k=>({v:make(k*x,k*y,k,ref.lerpVectors(c,u.point,k)),k}))
   }
  }
  const cover=(a,b,c)=>{
   out.push(a,b,c);inside.push(c,b,a)
  }
  for(const [u,v] of arcs){
   const a=u.rings,b=v.rings
   for(let i=1;i<a.length;i++){
    cover(a[i-1].v,b[i-1].v,a[i].v);cover(a[i].v,b[i-1].v,b[i].v)
   }
   cover(a.at(-1).v,b.at(-1).v,u.hole.centre)
   u.hole.edges.push([u.v,v.v])
  }
  if(shoulder){
   // Duplicate the sleeve bridge, not the entire arm. The old
   // transverse cap is now internal and has already been removed.
   for(let k=0;k<inside.length;k++){
    const i=inside[k]
    let j=duplicates.get(i)
    if(j===undefined){
     j=sections.allocate(f.id);copy(j,i);duplicates.set(i,j)
     raised.set(j,f.id)
     if(capOwner.has(i))capOwner.set(j,f)
    }
    out.push(j)
   }
   // Match the two charts by their original welded edges, including
   // UV duplicates. Mattress contact and local pulls can displace the
   // two rings differently even when their joint frames match exactly.
   const loop=free=>sections.pieces.find(p=>p.side.id===f.id&&p.side.y===f.y&&p.side.free===free)?.side.points
   const attached=loop(false),loose=loop(true)
   const bridge=group.bridge=[],weld=new Map()
   const end=rig[f.id].parts[1].end
   if(attached&&loose)for(const [key,point] of attached){
    const mates=loose.get(key)?.skin
    if(!mates?.length)continue
    const mate=mates[0]
    for(const m of mates)weld.set(m.v,mate.v)
    for(const skin of point.skin){
     const j=duplicates.get(skin.v)
     if(j!==undefined){mounted.push(3*j,3*mate.v);weld.set(j,mate.v)}
    }
    // Restore the original unclipped edge in the detached frame.
    // The two charts can have different poses, so retaining the planar
    // cap at this hidden join creates a crease. Never sample beyond a
    // second cut, or the bridge would stretch as the pieces separate.
    const {i,j,t}=point
    const l=duplicates.get(i)??i,r=duplicates.get(j)??j
    if(Math.max(B[3*i+1],B[3*j+1])<end&&t>0&&t<1&&
       (duplicates.has(i)||duplicates.has(j))){
     for(const m of mates)bridge.push(3*m.v,3*l,3*r,t)
     if(!weld.has(l))weld.set(l,l)
     if(!weld.has(r))weld.set(r,r)
    }
   }
   // The socket cut is hidden. Recompute its shading from the joined
   // surface, not the normals of the two now distant source charts.
   // Store just the adjacent triangles and their shared destinations.
   const faces=[]
   for(let k=0;k<out.length;k+=3){
    const a=out[k],b=out[k+1],c=out[k+2]
    if(R[a]!==f.id||B[3*a+1]>end)continue
    const x=weld.get(a),y=weld.get(b),z=weld.get(c)
    if(x!==undefined||y!==undefined||z!==undefined)
     faces.push(3*a,3*b,3*c,x===undefined?-1:3*x,y===undefined?-1:3*y,z===undefined?-1:3*z)
   }
   group.faces=Int32Array.from(faces)
   group.normals=Uint32Array.from(weld,([i])=>3*i)
   group.parents=Uint32Array.from(weld,([,i])=>3*i)
  }
  group.inside=Uint32Array.from(inside)
  list.push(group);stats.rim+=rim.length;stats.contours+=holes.length;stats.surfaces+=inside.length/3
 }
 function build(input,signature){
  raised.clear();capOwner.clear();list=[]
  keys=signature;ready=false;generation++
  stats.rim=stats.contours=stats.surfaces=stats.cuts=0
  const rows=localCuts().slice()
  for(const id of [1,2])if(rig[id].mark?.rootJoint)rows.push({...rig[id].mark,id})
  let src=input
  for(const f of rows){
   const dst=[]
   clip(f,src,dst);src=dst
   sections.extend()
  }
  stats.cuts=list.length
  return src
 }
 function ring(h){
  centre.setScalar(0);normal.setScalar(0)
  for(const u of h.nodes)centre.add(temp.fromArray(P,u.v*3))
  centre.multiplyScalar(1/h.nodes.length)
  for(const [a,b] of h.edges){
   vec.fromArray(P,a*3).sub(centre);ref.fromArray(P,b*3).sub(centre)
   normal.add(temp.crossVectors(vec,ref))
  }
  if(normal.lengthSq()<.00001)normal.set(0,0,1)
  normal.normalize().toArray(N,h.centre*3)
  temp.copy(centre).addScaledVector(normal,-.061*h.radius).toArray(P,h.centre*3)
  for(const u of h.nodes){
   vec.fromArray(P,u.v*3).sub(centre)
   for(const r of u.rings){
    const t=r.k
    const depth=t===1?0:(.033*Math.sin(t*5.8-3)-.033)*(1-t)*h.radius
    temp.copy(centre).addScaledVector(vec,t).addScaledVector(normal,depth).toArray(P,r.v*3)
    temp.copy(normal).addScaledVector(vec,(t>.87?.24:-.068)/Math.max(.26,h.radius)).normalize().toArray(N,r.v*3)
   }
  }
 }
 function jointFrame(r,q){
  across.set(r.c*r.ct+r.s*r.sp*r.st,r.s*r.ct-r.c*r.sp*r.st,r.cp*r.st)
  up.set(-r.s*r.cp,r.c*r.cp,r.sp)
  ref.crossVectors(across,up)
  return q.setFromRotationMatrix(matrix.makeBasis(across,up,ref))
 }
 function shoulder(g,rows){
  const id=g.f.id,r=rig[id],a=r.main.nodes.at(-1),b=r.parts[1].nodes[0]
  const u=rows[r.main.row][131],v=rows[r.parts[1].row][131]
  jointFrame(u,q0).invert();jointFrame(v,quaternion).multiply(q0)
  ref.set(a.x,a.y,nodeHeight(id,a));other.set(b.x,b.y,nodeHeight(id,b))
  // Continue the first shaft's pressure field through the shoulder.
  // The duplicate was skinned on the fixed socket, which cannot see
  // the free grip. Welding only the cut ring left a step on either
  // side of it. Measure the falloff in the transported material frame:
  // collar vertices share a clipped bind Y, not their actual height.
  const pressure=v.squeeze,loaded=pressure>1e-6||Math.abs(v.left)+Math.abs(v.right)>1e-5
  if(loaded)normal.crossVectors(across,up)
  for(const [i,j] of g.duplicates){
   temp.fromArray(P,i*3).sub(ref).applyQuaternion(quaternion)
   vec.fromArray(N,i*3).applyQuaternion(quaternion)
   if(loaded){
    const h=temp.dot(up),x=temp.dot(across),z=temp.dot(normal)
    const band=Math.min(0,h)/10,w=Math.exp(-band*band)
    const load=x<0?v.left:v.right,pad=load*Math.min(1,Math.abs(x)/10)
    const dx=(x+Math.sign(x)*pad)*(1+.38*pressure)-x
    const dz=-z*(pressure+.025*pad)
    temp.addScaledVector(across,dx*w).addScaledVector(normal,dz*w)
    // Inverse transpose of the local squeeze and its axial gradient.
    const sx=1+w*((1+(Math.abs(x)<10?load/10:0))*(1+.38*pressure)-1)
    const sz=1-w*(pressure+.025*pad)
    const nz=vec.dot(normal)/sz
    const nx=(vec.dot(across)+(Math.abs(x)<10?w*.0025*z*load*Math.sign(x)*nz:0))/sx
    const ny=vec.dot(up)+.2*band*w*(nx*dx+nz*dz)
    vec.copy(across).multiplyScalar(nx).addScaledVector(up,ny).addScaledVector(normal,nz).normalize()
   }
   temp.add(other).toArray(P,j*3)
   temp.copy(vec)
   if(capOwner.has(i))temp.negate()
   temp.toArray(N,j*3)
  }
  const bridge=g.bridge
  for(let k=0;k<bridge.length;k+=4){
   const v=bridge[k],i=bridge[k+1],j=bridge[k+2],t=bridge[k+3]
   for(let a=0;a<3;a++)P[v+a]=lerp(P[i+a],P[j+a],t)
  }
  const edges=g.mounted
  for(let k=0;k<edges.length;k+=2){
   const j=edges[k],i=edges[k+1]
   P[j]=P[i];P[j+1]=P[i+1];P[j+2]=P[i+2]
  }
  const {faces,normals,parents}=g
  for(const k of parents)N[k]=N[k+1]=N[k+2]=0
  for(let j=0;j<faces.length;j+=6){
   temp.fromArray(P,faces[j])
   vec.fromArray(P,faces[j+1]).sub(temp)
   normal.fromArray(P,faces[j+2]).sub(temp)
   vec.cross(normal)
   for(let l=j+3;l<j+6;l++){
    const k=faces[l]
    if(k>=0){N[k]+=vec.x;N[k+1]+=vec.y;N[k+2]+=vec.z}
   }
  }
  for(let k=0;k<normals.length;k++){
   normal.fromArray(N,parents[k]).normalize().toArray(N,normals[k])
  }
 }
 function pose(rows){
  if(!list.length)return
  for(const p of list){
   for(const e of p.rim)for(let t=0;t<3;t++){
    const i=3*e.i+t,j=3*e.j+t,k=3*e.v+t
    P[k]=lerp(P[i],P[j],e.t);N[k]=lerp(N[i],N[j],e.t)
   }
   for(const h of p.holes)ring(h)
   if(p.shoulder)shoulder(p,rows)
  }
  ready=true
 }
 // Hidden vertices still supply the other endpoint of a clipped
 // triangle while the body rotates. Transform each source exactly once.
 function include(add){
  for(const g of list)for(const i of g.inside)add(i)
 }
 return {build,pose,signature,include,stats,raised,capOwner,offset,owner,fitDigit,digitPoints,get groups(){return list},get ready(){return ready},get generation(){return generation}}
}
