// Keep a canonical, uncut-by-the-brush triangle list for contact. A tool
// follows the outside of the posed skin even when the new groove is deep.
// Each block owns whole triangles, so picking also includes long faces,
// moved fingers and independent section caps at UV seams.
// Both the kerf builder and the guide bar use this signed distance
// from the section centre, in units of the local radius.
function sawFront(f){return 1.14-2.38*f}
function makeSurface(T,mesh,geo,sections,pool){
 const A=geo.attributes,bind=A.bindPoint.array,pos=A.position.array
 const box=()=>new T.Box3(),point=new T.Vector3(),local=new T.Ray(),inverse=new T.Matrix4()
 const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),hit=new T.Vector3()
 let refit=7,triangles,blocks,offsets,version=0,torsoVersion=0,partitionOf=-1
 let native,packed,seen,extra
 function build(canonical,distal=false){
  triangles=canonical??geo.index.array.slice(0,geo.drawRange.count)
  // A certified partition of a previously whole mesh only changed
  // head/limb triangles. Keep the torso raster, but invalidate all
  // picks, which still refer to the old index buffer.
  partitionOf=distal?version:-1
  blocks=null;version++;refit=7
  if(!distal)torsoVersion=version
 }
 function bins(){
  if(blocks)return blocks
  const index=new Map(),F=triangles
  for(let j=0;j<F.length;j+=3){
   const i=F[j],u=3*i,v=3*F[j+1],w=3*F[j+2]
   const x=Math.floor((bind[u]+bind[v]+bind[w])/32)
   const y=Math.floor((bind[u+1]+bind[v+1]+bind[w+1])/32)
   const z=Math.floor((bind[u+2]+bind[v+2]+bind[w+2])/32)
   const id=sections.regionAt[i]
   const key=x+128*y+16384*z+1048576*id
   let group=index.get(key)
   if(!group){
    group={id,material:box(),current:box(),list:[]}
    index.set(key,group)
   }
   group.list.push(j)
  }
  blocks=Array.from(index.values())
  // Coalesce the vertex ids for each block. A distal box can reuse
  // its previous bounds only if *every* vertex belongs to that same
  // cached limb pose. This excludes changing seams and shoulder rows.
  // A generation per block replaces a short-lived Set per bin. Emit
  // vertices in first-seen order, just like the ordered triangle walk.
  const regions=sections.regionAt,rest=A.rest.array
  if(!seen)seen=new Uint32Array(pos.length/3)
  else seen.fill(0)
  // Share one bounded area across rebuilds. If a larger custom mesh
  // needs more space, keep the same vertices and use the JS refit.
  if(pool?.ops&&!native&&pos.buffer===pool.ops.memory.buffer)native=pool.take(Uint32Array,224*1024)
  let list=native||extra,used=0,stamp=0
  if(!list)list=extra=new Uint32Array(Math.min(F.length,224*1024))
  for(const group of blocks){
   stamp++
   const id=group.id
   let zone=id===1||id===2?2:id===5||id===6?4:1
   group.start=used
   for(const j of group.list)for(let k=j;k<j+3;k++){
    const v=F[k]
    if(seen[v]===stamp)continue
    seen[v]=stamp
    const i=v*3
    group.material.expandByPoint(point.fromArray(bind,i))
    if(regions[v]!==id||rest[i+1]<(zone===2?230:444)||bind[i+1]<(zone===2?230:444))zone=1
    if(used===list.length){
     if(!extra||extra.length<F.length)extra=new Uint32Array(F.length)
     extra.set(list);list=extra
    }
    list[used++]=i
   }
   group.end=used;group.zone=zone
  }
  offsets=list.subarray(0,used)
  packed=null
  if(pool?.ops&&list===native&&used+9*blocks.length<=list.length){
   const runs=list.subarray(used,used+3*blocks.length)
   const boxes=new Float32Array(list.buffer,runs.byteOffset+runs.byteLength,6*blocks.length)
   for(let i=0;i<blocks.length;i++){
    const block=blocks[i]
    runs[i*3]=block.start;runs[i*3+1]=block.end;runs[i*3+2]=block.zone
   }
   packed={runs,boxes}
  }
  return blocks
 }
 function updateBounds(){
  if(!refit)return
  if(!blocks)bins()
  if(native&&pool.ops&&packed){
   const {runs,boxes}=packed
   const fast=pool.vector&&pos.byteOffset+pos.byteLength+4<=pos.buffer.byteLength?pool.vector:pool.ops
   fast.surfaceBounds(pos.byteOffset,offsets.byteOffset,runs.byteOffset,boxes.byteOffset,blocks.length,refit)
   for(let i=0,k=0;i<blocks.length;i++,k+=6){
    const b=blocks[i]
    if(!(refit&b.zone))continue
    b.current.min.fromArray(boxes,k);b.current.max.fromArray(boxes,k+3)
   }
   refit=0
   return
  }
  for(const block of blocks){
   if(!(refit&block.zone))continue
   const lo=block.current.min,hi=block.current.max
   let x=Infinity,y=x,z=x,X=-x,Y=X,Z=X
   for(let j=block.start;j<block.end;j++){
    const i=offsets[j],u=pos[i],v=pos[i+1],w=pos[i+2]
    if(u<x)x=u;if(u>X)X=u
    if(v<y)y=v;if(v>Y)Y=v
    if(w<z)z=w;if(w>Z)Z=w
   }
   lo.set(x,y,z);hi.set(X,Y,Z)
  }
  refit=0
 }
 mesh.raycast=(rc,hits)=>{
  if(!triangles)return
  updateBounds()
  local.copy(rc.ray).applyMatrix4(inverse.copy(mesh.matrixWorld).invert())
  const F=triangles,cut=mesh.userData.vault,bc=cut?new T.Vector3():null
  let best=Infinity,idx=-1
  for(const block of blocks){
   if(!local.intersectsBox(block.current))continue
   for(const j of block.list){
    if(rc.skipLocks&&rc.skipLocks[F[j]]>0)continue
    a.fromArray(pos,3*F[j]);b.fromArray(pos,3*F[j+1]);c.fromArray(pos,3*F[j+2])
    if(!local.intersectTriangle(a,b,c,false,hit))continue
    const d=hit.distanceToSquared(local.origin)
    if(d<best){
     if(cut&&block.id===0){
      T.Triangle.getBarycoord(hit,a,b,c,bc)
      if(bc.x*bind[F[j]*3+1]+bc.y*bind[F[j+1]*3+1]+bc.z*bind[F[j+2]*3+1]<cut)continue
     }
     best=d;idx=j;point.copy(hit)
    }
   }
  }
  if(idx<0)return
  const world=point.clone().applyMatrix4(mesh.matrixWorld),distance=rc.ray.origin.distanceTo(world)
  if(distance<rc.near||distance>rc.far)return
  hits.push({object:mesh,distance,point:world,faceIndex:idx/3,face:{a:F[idx],b:F[idx+1],c:F[idx+2]}})
 }
 function anchor(q,out){
  if(q.cranialLocal&&q.owner)return out.copy(q.cranialLocal).applyMatrix4(q.owner.matrixWorld)
  if(q.eyeLocal&&q.loose)return out.copy(q.eyeLocal).applyMatrix4(q.loose.mesh.matrixWorld)
  const p=q.anchor
  if(!p||p[6]!==version)return q.world?out.copy(q.world):null
  out.set(0,0,0)
  for(let i=0;i<3;i++)out.addScaledVector(a.fromArray(pos,3*p[i]),p[i+3])
  return out.applyMatrix4(mesh.matrixWorld)
 }
 // Track the guide bar in the posed surface, including a bent fabric
 // panel or lock of hair. Its local +X runs from the nose to the motor.
 function barFrame(q,track,f,entry,reference){
  const path=track?.length>1,limit=path?track.length-1:0
  const u=clamp(f,0,1)*limit,k=Math.min(Math.floor(u),Math.max(0,limit-1))
  const p=path?track[k].anchor:q.anchor
  if(!p||p[6]!==version)return null
  const V=T.Vector3
  const at=(j,out)=>anchor(track[j],out)
  const normal=p=>{
   const n=new V()
   if(!p||p[6]!==version)return n
   for(let i=0;i<3;i++)n.addScaledVector(a.fromArray(A.normal.array,3*p[i]),p[i+3])
   return n.transformDirection(mesh.matrixWorld)
  }
  let o,x,n=normal(p)
  if(path){
   const start=at(k,new V()),stop=at(k+1,new V())
   if(!start||!stop)return null
   o=start.clone().lerp(stop,u-k)
   n.lerp(normal(track[k+1].anchor),u-k).normalize()
   // Linear interpolation on the same two material samples that
   // generate the visible edge. A repeated sample has no tangent.
   x=start.sub(stop)
   if(x.lengthSq()<1e-7){
    const before=at(Math.max(0,k-1),new V()),after=at(Math.min(limit,k+2),new V())
    if(before&&after)x.copy(before).sub(after)
   }
  }else o=anchor(q,new V())
  if(!x||x.lengthSq()<1e-7){
   // Project a unit bind-space X step onto the deformed triangle.
   const edge=(a,b,j)=>new V().fromArray(a,3*p[j]).sub(new V().fromArray(a,3*p[b]))
   const h=edge(bind,0,1),v=edge(bind,0,2),dot=h.dot(v)
   const r=h.x*v.lengthSq()-v.x*dot,s=v.x*h.lengthSq()-h.x*dot
   x=edge(pos,0,1).multiplyScalar(r).addScaledVector(edge(pos,0,2),s)
   x.transformDirection(mesh.matrixWorld).multiplyScalar(entry)
  }
  if(!o||x.lengthSq()<1e-9)return null
  x.normalize()
  n.addScaledVector(x,-x.dot(n))
  if(n.lengthSq()<1e-7)n.copy(reference).addScaledVector(x,-x.dot(reference))
  if(n.lengthSq()<1e-7)return null
  n.normalize()
  if(n.dot(reference)<0)n.negate()
  return {o,x,n}
 }
 // A tap has no pointer direction. Project the short default stroke
 // into the selected skin triangle, including flank and rear views.
 function tangent(q,x,y){
  if(q.localNormal||q.eyeLocal){
   const n=(q.localNormal||q.eyeLocal).clone().normalize()
   const v=new T.Vector3(x,y,0).projectOnPlane(n)
   if(v.lengthSq()<.1)v.set(-y,x,0).projectOnPlane(n)
   return v.normalize().toArray()
  }
  const p=q.anchor
  if(!p||p[6]!==version)return [x,y,0]
  const n=new T.Vector3(),v=new T.Vector3(x,y,0)
  T.Triangle.getNormal(a.fromArray(bind,3*p[0]),b.fromArray(bind,3*p[1]),c.fromArray(bind,3*p[2]),n)
  v.projectOnPlane(n)
  if(v.lengthSq()<.1)v.set(-y,x,0).projectOnPlane(n)
  return v.normalize().toArray()
 }
 // Keep a grip on its original triangle. Resolve the motion of the
 // pointer in camera space, then carry its tangent into bind space
 // so a rotated limb tears in the same direction as the tool.
 function gripFrame(q,cam,x,y,worldPull=null){
  const p=q.anchor
  const drag=worldPull?.lengthSq()?worldPull.clone().normalize():new T.Vector3(x,-y,0).applyQuaternion(cam.quaternion)
  const view=new T.Vector3(0,0,1).applyQuaternion(cam.quaternion)
  const n=view.clone(),along=new T.Vector3(x,y,0)
  if(p&&p[6]===version){
   const fetch=(field,i)=>new T.Vector3().fromArray(field,3*p[i])
   const o=fetch(pos,0).applyMatrix4(mesh.matrixWorld)
   const u=fetch(pos,1).applyMatrix4(mesh.matrixWorld).sub(o)
   const v=fetch(pos,2).applyMatrix4(mesh.matrixWorld).sub(o)
   n.crossVectors(u,v).normalize()
   if(n.dot(view)<0)n.negate()
   if(!n.lengthSq())n.copy(view)
   const uu=u.lengthSq(),vv=v.lengthSq(),uv=u.dot(v),a=drag.dot(u),b=drag.dot(v)
   const ca=a*vv-b*uv,cb=b*uu-a*uv
   const origin=fetch(bind,0)
   const plane=fetch(bind,1).sub(origin).multiplyScalar(ca).addScaledVector(fetch(bind,2).sub(origin),cb)
   if(plane.lengthSq()>1e-12)along.copy(plane).normalize()
  }
  // Bias outwards even when dragging across a steep flank.
  const dir=drag.addScaledVector(n,.52-Math.min(.12,drag.dot(n))).addScaledVector(view,.18).normalize()
  return {dir,along:along.toArray()}
 }
 // Project a stored body hit through a changed sleeve or bodice.
 // Cast in bind space. A detached limb must not be re-projected on a
 // nearby body just because it was moved in front of the target.
 const cast=new T.Ray(),atlasHit=new T.Vector3()
 function refitPoint(id,p){
  const [x,y,z]=p,cx=limbs[id]?bindX(id,y):314
  const dir=cast.direction.set(cx-x,0,-z)
  if(id===3&&Math.abs(z)>6)dir.set(0,0,z>0?-1:1)
  if(dir.lengthSq()<.00001)return null
  dir.normalize()
  cast.origin.set(x,y,z).addScaledVector(dir,-96)
  const F=triangles
  let best=Infinity,fabric=false,anchor
  for(const group of bins()){
   if(group.id!==id||!cast.intersectsBox(group.material))continue
   for(const j of group.list){
    const i=F[j],v=F[j+1],w=F[j+2]
    if(A.section.array[4*i+3]>.5)continue
    a.fromArray(bind,3*i);b.fromArray(bind,3*v);c.fromArray(bind,3*w)
    if(!cast.intersectTriangle(a,b,c,false,hit))continue
    const d=cast.origin.distanceToSquared(hit)
    if(d>=best)continue
    best=d;atlasHit.copy(hit)
    const uv=T.Triangle.getBarycoord(hit,a,b,c,new T.Vector3())
    anchor=[i,v,w,uv.x,uv.y,uv.z,version,hit.z,id]
    const sample=(arr,n,k)=>arr[i*n+k]*uv.x+arr[v*n+k]*uv.y+arr[w*n+k]*uv.z
    const R=A.rest.array
    fabric=panelEdges(sample(R,3,0),sample(R,3,1),sample(R,3,2),id,s.outfit,sample(A.section.array,4,1),hit.y)>=0
   }
  }
  return Number.isFinite(best)?{point:atlasHit.toArray(),fabric,anchor}:null
 }
 // Cache material edges only for a committed saw stroke. Resample
 // their live depth for each animation frame, including the rear view.
 function guideContour(y){
  const F=triangles,lines=[],revision=version
  let radius=0
  for(const block of bins()){
   if(block.id!==3||block.material.min.y>y||block.material.max.y<y)continue
   for(const j of block.list){
    if(A.section.getW(F[j])>.5)continue
    let start
    for(let k=0;k<3;k++){
     const i=3*F[j+k],l=3*F[j+(k+1)%3]
     const u=bind[i+1],v=bind[l+1]
     if((u<y)===(v<y))continue
     const t=(y-u)/(v-u),x=lerp(bind[i],bind[l],t)-314
     const end={i,l,t,x}
     radius=Math.max(radius,Math.abs(x))
     if(start)lines.push(start,end)
     else start=end
    }
   }
  }
  if(!radius)return
  // Project both sides onto the current tool normal, in world
  // coordinates. A turned section's depth is no longer world Z.
  function sample(x,origin,n){
   if(version!==revision)return
   let front=-Infinity
   for(let j=0;j<lines.length;j+=2){
    const a=lines[j],b=lines[j+1]
    if((a.x<x)===(b.x<x))continue
    const t=(x-a.x)/(b.x-a.x)
    const X=lerp(lerp(pos[a.i],pos[a.l],a.t),lerp(pos[b.i],pos[b.l],b.t),t)
    const Y=lerp(lerp(pos[a.i+1],pos[a.l+1],a.t),lerp(pos[b.i+1],pos[b.l+1],b.t),t)
    const Z=lerp(lerp(pos[a.i+2],pos[a.l+2],a.t),lerp(pos[b.i+2],pos[b.l+2],b.t),t)
    front=Math.max(front,(X-origin.x)*n.x-(Y+origin.y)*n.y+(Z-origin.z)*n.z)
   }
   if(Number.isFinite(front))return front
  }
  return {radius,sample}
 }
 return {guideContour,build,bins,updateBounds,get partitionOf(){return partitionOf},get torsoVersion(){return torsoVersion},get vertexOffsets(){return offsets},anchor,barFrame,tangent,gripFrame,refitPoint,get triangles(){return triangles},get version(){return version},moved(armsStill,legsStill){
  // Accumulate invalidations across frames without a pointer event.
  refit|=1|(armsStill?0:2)|(legsStill?0:4)
 }}
}

// Theatre equipment, internal anatomy and local patches are all indexed
// meshes. Their adjacent triangles usually belong to the same row of a
// sweep. Clip small spans in local coordinates, then intersect only the
// remaining faces. Return exactly the nearest hit for a given mesh.
// Moving fixtures, breathing and loose rotations leave the boxes valid;
// editing a patch invalidates them through its normal attribute versions.
function makeTriangleQuery(T){
 const cache=new WeakMap()
 const local=new T.Ray(),inv=new T.Matrix4(),step=48*3
 const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),pt=new T.Vector3(),pick=new T.Vector3()
 // A shader-deformed mesh can supply its conservative displacement
 // bound, vertex transform and fragment visibility rule for picking.
 const expanded=new T.Box3()
 function cast(mesh,rc,hits,filter=null){
  const geo=mesh.geometry,attr=geo.attributes.position,index=geo.index
  if(!index||!attr||attr.itemSize!==3||Array.isArray(mesh.material)){
   T.Mesh.prototype.raycast.call(mesh,rc,hits)
   return
  }
  const pos=attr.array,idx=index.array
  const start=geo.drawRange.start,end=Math.min(start+geo.drawRange.count,index.count)
  if(end<=start)return
  local.copy(rc.ray).applyMatrix4(inv.copy(mesh.matrixWorld).invert())
  let group=cache.get(geo)
  if(!group){
   group={boxes:[],parents:[],bounds:new T.Box3()}
   cache.set(geo,group)
  }
  const boxes=group.boxes
  if(group.vertex!==attr.version||group.index!==index.version||group.from!==start||group.end!==end){
   group.vertex=attr.version;group.index=index.version
   group.from=start;group.end=end
   let n=0
   for(let s=start;s<end;s+=step){
    const stop=Math.min(s+step,end),box=boxes[n++]??=new T.Box3()
    let x=Infinity,y=x,z=x,X=-x,Y=X,Z=X
    for(let j=s;j<stop;j++){
     const k=3*idx[j],u=pos[k],v=pos[k+1],w=pos[k+2]
     if(u<x)x=u;if(u>X)X=u
     if(v<y)y=v;if(v>Y)Y=v
     if(w<z)z=w;if(w>Z)Z=w
    }
    box.min.set(x,y,z);box.max.set(X,Y,Z)
   }
   group.count=n
   // Broad bounds eliminate off-ray fixtures, and skip long stretches
   // of a large merged rack or room before visiting individual rows.
   group.bounds.makeEmpty()
   for(let i=0;i<n;i++){
    group.bounds.union(boxes[i])
    if(n<=16)continue
    const parent=group.parents[i>>4]??=new T.Box3()
    if(!(i&15))parent.makeEmpty()
    parent.union(boxes[i])
   }
  }
  if(!local.intersectsBox(filter?.padding?expanded.copy(group.bounds).expandByScalar(filter.padding):group.bounds))return
  const side=mesh.material.side,flip=side===T.BackSide,cull=side!==T.DoubleSide
  let first=-1,best=Infinity
  for(let i=0;i<group.count;i++){
   if(!(i&15)&&group.count>16){
    const p=group.parents[i>>4]
    if(!local.intersectsBox(filter?.padding?expanded.copy(p).expandByScalar(filter.padding):p)){i+=15;continue}
   }
   const box=filter?.padding?expanded.copy(boxes[i]).expandByScalar(filter.padding):boxes[i]
   if(!local.intersectsBox(box))continue
   const k=start+i*step,stop=Math.min(k+step,end)
   for(let j=k;j<stop;j+=3){
    a.fromArray(pos,idx[j]*3);b.fromArray(pos,idx[j+1]*3);c.fromArray(pos,idx[j+2]*3)
    if(filter){filter.pose(a);filter.pose(b);filter.pose(c)}
    if(!local.intersectTriangle(flip?c:a,b,flip?a:c,cull,pt))continue
    const d=pt.distanceToSquared(local.origin)
    if(d>=best||filter&&!filter.visible(pt,a,b,c,idx[j],idx[j+1],idx[j+2]))continue
    pt.applyMatrix4(mesh.matrixWorld)
    const dist=pt.distanceTo(rc.ray.origin)
    if(dist<rc.near||dist>rc.far)continue
    first=j;best=d;pick.copy(pt)
   }
  }
  if(first<0)return
  const point=pick.clone()
  hits.push({object:mesh,point,distance:point.distanceTo(rc.ray.origin),faceIndex:first/3,
    face:{a:idx[first],b:idx[first+1],c:idx[first+2]}})
 }
 function raycast(rc,hits){cast(this,rc,hits)}
 return {cast,raycast}
}
