// Polar slices of the actual torso, with a separate radius for each
// facing. The chart lives before carrier rotation and bending, so camera
// motion and a rigid flip do not force a new fit. No cap, organ, raised
// arm or wound triangle is allowed to enlarge the envelope.
function makeTorsoEnvelope(T,geo,sections,surface,pool){
 const start=105,end=pelvicEnd+1,cols=72,dy=1.5,bands=1+Math.floor((end-start)/dy)
 const compareStride=13,stage=pool?.ops?.fitVolume&&pool.transfer
 const floats=n=>stage?pool.take(Float32Array,n):new Float32Array(n)
 const cos=stage?pool.take(Float64Array,cols):new Float64Array(cols)
 const sin=stage?pool.take(Float64Array,cols):new Float64Array(cols),phase=cols/(2*Math.PI)
 for(let j=0;j<cols;j++){cos[j]=Math.cos(j/phase);sin[j]=Math.sin(j/phase)}
 const table=floats(cols*bands),smooth=floats(table.length),inner=floats(bands)
 // The transfer buffer is only borrowed for one synchronous call.
 // Keep one reusable point array for the next refresh comparison.
 const vertices=stage&&new Float32Array(stage.buffer,stage.byteOffset,stage.length)
 const params=stage&&pool.take(Float64Array,15*32)
 const coeff=stage&&new Float64Array(stage.buffer,stage.byteOffset,stage.length/2)
 const curveSize=2+127*5
 let version=-1,stamp=0,tri,rows,points,sectors,keys,signature
 // A change to one cut band must not invalidate fitted geometry in all
 // other bands. Track the most recent change of each radial profile.
 const changedAt=new Float64Array(bands)
 const {position,bindPoint,section}=geo.attributes,P=position.array,B=bindPoint.array,C=section.array
 const region=sections.regionAt,q={}
 function topology(){
  const F=surface.triangles,faces=[],idx=[],slots=new Int32Array(region.length).fill(-1)
  for(let j=0;j<F.length;j+=3){
   const u=F[j],v=F[j+1],w=F[j+2]
   if(region[u]!==3||region[v]!==3||region[w]!==3||C[4*u+3]>.5||C[4*v+3]>.5||C[4*w+3]>.5)continue
   if(B[3*u+1]<90||B[3*u+1]>271)continue
   if(slots[u]<0){slots[u]=idx.length*3;idx.push(3*u)}
   if(slots[v]<0){slots[v]=idx.length*3;idx.push(3*v)}
   if(slots[w]<0){slots[w]=idx.length*3;idx.push(3*w)}
   faces.push(slots[u],slots[v],slots[w])
  }
  tri=Int32Array.from(faces);rows=Int32Array.from(idx)
  points=new Float32Array(3*rows.length)
  sectors=null
  keys=null
  version=surface.version
 }
 // Both directions of the material map use the very same 127 samples.
 // The temporary table follows the vertex keys during inversion. During
 // bending it occupies the start of the same synchronous transfer area.
 function writeCurve(h,k){
  coeff[k++]=h.nx;coeff[k++]=h.nz
  for(const r of h.rows){
   coeff[k++]=r.u;coeff[k++]=r.v;coeff[k++]=r.c;coeff[k++]=r.s;coeff[k++]=r.k
  }
 }
 function unwrapRows(ops,p){
  const parts=trunk.bands
  if(!parts||parts.length>32||P.buffer!==stage.buffer||P.length>=0x1000000)return false
  const base=(rows.length+1)>>1
  let curves=0
  for(let i=0;i<parts.length;i++){
   const d=parts[i],f=d.frame,j=i*15,h=spineCurve(d)
   if(h){
    if(base+(curves+1)*curveSize>coeff.length)return false
    writeCurve(h,base+curves*curveSize)
    curves++
   }
   params[j+14]=h?curves:0
   params[j]=d.x;params[j+1]=d.y;params[j+2]=d.z;params[j+3]=f?.cy||0
   params[j+4]=+!!f?.turned
   if(f?.turned)params.set(f.m.elements,j+5)
  }
  const layout=trunk.cuts.map(m=>m.y).join('/')
  if(!keys||signature!==layout){
   signature=layout
   keys=new Uint32Array(rows.length)
   for(let i=0;i<rows.length;i++){
    const k=rows[i],y=B[k+1]
    let b=trunk.cuts.length
    while(b&&y<trunk.cuts[b-1].y)b--
    keys[i]=k|(b<<24)
   }
  }
  stage.set(keys)
  ops.unwrapTorso(p.byteOffset,P.byteOffset,stage.byteOffset,rows.length,params.byteOffset,coeff.byteOffset+8*base)
  return true
 }
 function packed(a){
  return a?.array instanceof Float32Array&&a.itemSize===3&&!a.normalized&&!a.isInterleavedBufferAttribute
 }
 function bend({source,shape,local,back,na,nb,h}){
  if(!stage||!pool.ops?.bendInterior)return false
  const {position:p,normal:n}=source.attributes
  if(!packed(p)||n&&(!packed(n)||p.count!==n.count)||!back.elements[15])return false
  const dest=shape.attributes
  writeCurve(h,0)
  coeff.set(local.elements,curveSize);coeff.set(back.elements,curveSize+16)
  coeff.set(na.elements,curveSize+32);coeff.set(nb.elements,curveSize+41)
  const bounds=curveSize+50,base=2*(bounds+4),limit=Math.floor((stage.length-base)/(n?6:3))*3
  // Leave chunked geometry to the renderer. A partial sphere would
  // affect picking and transparent ordering even with culling disabled.
  const all=p.count>0&&p.array.length<=limit
  const at=stage.byteOffset+4*base
  for(let i=0;i<p.array.length;i+=limit){
   const end=Math.min(p.array.length,i+limit),len=end-i
   vertices.set(len===p.array.length?p.array:p.array.subarray(i,end),base)
   if(n)vertices.set(len===n.array.length?n.array:n.array.subarray(i,end),base+len)
   pool.ops.bendInterior(at,n?at+4*len:0,len,coeff.byteOffset,all?coeff.byteOffset+8*bounds:0)
   dest.position.array.set(vertices.subarray(base,base+len),i)
   if(n)dest.normal.array.set(vertices.subarray(base+len,base+2*len),i)
  }
  if(all){
   const s=shape.boundingSphere??=new T.Sphere()
   s.center.fromArray(coeff,bounds);s.radius=coeff[bounds+3]
  }else shape.boundingSphere=null
  return true
 }
 function pose(mesh,d,x,y,z){poseInsideMesh(mesh,d,x,y,z,bend)}
 // Intersect each horizontal segment with all the rays it spans. Keep
 // the outside fold of two-ply fabric and the enclosing skin at seams.
 function edge(row,x,z,u,v){
  let a=Math.atan2(z,x)*phase,b=Math.atan2(v,u)*phase
  if(b-a>cols*.5)b-=cols
  else if(a-b>cols*.5)b+=cols
  const lo=Math.ceil(Math.min(a,b)),hi=Math.floor(Math.max(a,b))
  const dx=u-x,dz=v-z,cross=x*v-z*u
  for(let i=lo;i<=hi;i++){
   const j=(i+cols)%cols
   const r=cross/(dz*cos[j]-dx*sin[j])
   if(r>table[row+j]&&r<77)table[row+j]=r
  }
 }
 function rebuild(){
  if(version!==surface.version)topology()
  // Three coordinates and one sector byte per vertex. Reuse the
  // projection map instead of reserving space permanently on each cut.
  const scratch=simulation.webBudget&&stage&&pool.ops&&pool.borrowProjection?.()
  const ops=scratch&&points.byteLength+rows.length<=scratch.byteLength&&rows.length<=stage.length&&pool.ops
  const p=ops?scratch:points
  if(!ops||!unwrapRows(ops,p))for(let j=0;j<rows.length;j++){
   const k=rows[j],n=j*3,d=bodyShift(B[k+1])
   if(articulated(d)){
    undoBody(q,d,P[k],P[k+1],P[k+2])
    p[n]=q.x-314;p[n+1]=q.y;p[n+2]=q.z
   }else{
    p[n]=P[k]-314-d.x;p[n+1]=P[k+1]-d.y;p[n+2]=P[k+2]-d.z
   }
  }
  table.fill(0)
  if(ops){
   // Only these points are read outside the temporary projection.
   for(let j=0;j<points.length;j+=3*compareStride){
    points[j]=p[j];points[j+1]=p[j+1];points[j+2]=p[j+2]
   }
   sectors??=new Uint8Array(p.buffer,p.byteOffset+points.byteLength,rows.length)
   ops.sectorTable(sectors.byteOffset,p.byteOffset,rows.length,cos.byteOffset,sin.byteOffset)
   // Keep complete triangles at batch boundaries.
   for(let i=0;i<tri.length;i+=stage.length){
    const faces=tri.subarray(i,i+stage.length)
    stage.set(faces)
    ops.sliceTorso(table.byteOffset,p.byteOffset,stage.byteOffset,faces.length,
     cos.byteOffset,sin.byteOffset,start,end,dy,bands,cols,sectors.byteOffset)
   }
  }else for(let i=0;i<tri.length;i+=3){
   let a=tri[i],b=tri[i+1],c=tri[i+2],swap
   if(p[a+1]>p[b+1]){swap=a;a=b;b=swap}
   if(p[b+1]>p[c+1]){swap=b;b=c;c=swap}
   if(p[a+1]>p[b+1]){swap=a;a=b;b=swap}
   const low=p[a+1],high=p[c+1]
   if(high-low<1e-5||high<start||low>end)continue
   let k=Math.max(0,Math.ceil((low-start)/dy))
   for(;k<bands;k++){
    const y=start+k*dy
    if(y>=high)break
    const h=(y-low)/(high-low),l=p[b+1]>y?a:b,r=l===a?b:c
    const t=(y-p[l+1])/(p[r+1]-p[l+1])
    edge(k*cols,lerp(p[a],p[c],h),lerp(p[a+2],p[c+2],h),lerp(p[l],p[r],t),lerp(p[l+2],p[r+2],t))
   }
  }
  // Fill a missed sample inside a zipper or a cut before smoothing.
  // For a real opening the last intact ring on either side is the bound.
  for(let j=0;j<cols;j++){
   let first=-1
   for(let i=0;i<bands;i++){
    const r=table[i*cols+j]
    if(r<3)continue
    const l=first<0?r:table[first*cols+j]
    for(let k=first+1;k<i;k++)table[k*cols+j]=lerp(l,r,(k-first)/(i-first))
    first=i
   }
   for(let i=first+1;i<bands;i++)table[i*cols+j]=first<0?11:table[first*cols+j]
  }
  inner.fill(Infinity)
  for(let i=0;i<bands;i++)for(let j=0;j<cols;j++){
   const k=i*cols+j
   const a=table[k+(j? -1:cols-1)],b=table[k+(j===cols-1?1-cols:1)]
   const c=table[i?k-cols:k],d=table[i<bands-1?k+cols:k]
   // An inward fold at a waistband can be narrower than the grid.
   // Limit interpolation across it to the local fitting clearance.
   const corrected=Math.fround(Math.min(table[k],.52*table[k]+.12*(a+b+c+d),Math.min(a,b,c,d)+.54))
   if(smooth[k]!==corrected)changedAt[i]=stamp+1
   smooth[k]=corrected
   inner[i]=Math.min(inner[i],smooth[k])
  }
  // Bilinear interpolation cannot undershoot either ring's minimum.
  for(let i=0;i<bands-1;i++)inner[i]=Math.min(inner[i],inner[i+1])
  stamp++
 }
 function radius(x,y,z,source=smooth){
  const t=clamp((y-start)/dy,0,bands-1.000001),k=t|0,v=t-k
  const a=Math.atan2(z,x)*phase,b=a<0?a+cols:a,i=Math.min(cols-1,b|0),u=b-i,j=k*cols+i,h=i===cols-1?j+1-cols:j+1
  return lerp(lerp(source[j],source[h],u),lerp(source[j+cols],source[h+cols],u),v)
 }
 // Decimate the comparison only. Every triangle participates in a
 // rebuild. Comparing in the unbent frame avoids repeated skin scans
 // when a whole section moves or turns without changing its shape.
 function refresh(strong=false){
  if(!strong&&version===surface.version&&stamp){
   let changed=false
   for(let j=0;j<rows.length;j+=compareStride){
    const k=rows[j],p=j*3,d=bodyShift(B[k+1])
    if(articulated(d))undoBody(q,d,P[k],P[k+1],P[k+2])
    else{q.x=P[k]-d.x;q.y=P[k+1]-d.y;q.z=P[k+2]-d.z}
    if(Math.abs(q.x-314-points[p])>.33||Math.abs(q.y-points[p+1])>.33||Math.abs(q.z-points[p+2])>.33){
     changed=true;break
    }
   }
   if(!changed)return
  }
  rebuild()
 }
 // Do not edit the atlas or the geometry of a piece after extraction.
 // The working copy shares indices, UVs and tissue coordinates. This
 // keeps marks and ray hits addressed by the original triangle.
 const cache=new WeakMap(),matrix=new T.Matrix4(),inverse=new T.Matrix4(),center=new T.Vector3()
 function release(mesh){
  unbendInterior(mesh)
  const block=cache.get(mesh)
  if(block&&mesh.geometry===block.live)mesh.geometry=block.base
 }
 function discard(mesh){
  release(mesh)
  const b=cache.get(mesh)
  if(b?.live)b.live.dispose()
  cache.delete(mesh)
 }
 function writable(block,g){
  if(!block.live){
   const out=block.live=new T.BufferGeometry()
   out.setIndex(g.index)
   for(const name in g.attributes){
    const a=g.attributes[name]
    out.setAttribute(name,name==='position'||name==='normal'?a.clone().setUsage(T.DynamicDrawUsage):a)
   }
   out.boundingBox=new T.Box3()
   out.boundingSphere=new T.Sphere()
  }
  return block.live.attributes.position.array
 }
 function finishBatch(g){
  const {position,normal}=g.attributes,n=position.array.length,f=g.index.array
  const count=Math.min(f.length,g.drawRange.count),room=stage.length-2*n
  // Positions from fitVolume still occupy the front of this buffer.
  // Very large meshes use the ordinary indexed path instead.
  if(room<3072||!count||count%3)return false
  vertices.fill(0,n,2*n)
  for(let i=0;i<count;i+=room){
   const faces=f.subarray(i,Math.min(count,i+room))
   stage.set(faces,2*n)
   pool.ops.volumeNormals(stage.byteOffset,stage.byteOffset+4*n,stage.byteOffset+8*n,
    faces.length,i+room>=count?n:0,params.byteOffset)
  }
  normal.array.set(vertices.subarray(n,2*n))
  g.boundingBox.min.fromArray(params);g.boundingBox.max.fromArray(params,3)
  g.boundingBox.getBoundingSphere(g.boundingSphere)
  position.needsUpdate=normal.needsUpdate=true
  return true
 }
 function fit(mesh,d,x,y,z,gap=1.46){
  if(!stamp)return
  const g=mesh.geometry,A=g.attributes.position
  let block=cache.get(mesh)
  if(!block||block.base!==g){
   if(block?.live)block.live.dispose()
   block={base:g,live:null,signature:new Float64Array(16),version:-1}
   cache.set(mesh,block)
  }
  const m=matrix.compose(center.set(x-314,y,z),mesh.quaternion,mesh.scale).elements
  const lo=d.frame.lo<=101?-Infinity:d.frame.lo+.26,hi=d.frame.hi===286?Infinity:d.frame.hi-.26
  let stable=block.version===stamp
  if(simulation.webBudget&&!stable&&block.version>=0&&block.topology===version){
   stable=true
   for(let i=block.first;i<=block.last;i++)if(changedAt[i]>block.version){stable=false;break}
  }
  if(stable&&block.lo===lo&&block.hi===hi&&block.source===A.version&&block.gap===gap){
   const s=block.signature
   let delta=0
   for(let j=0;j<15;j++)delta+=Math.abs(s[j]-m[j])*(j<12?70:1)
   if(delta<(simulation.webBudget ? .018 : .00001)||!block.changed&&delta<Math.min(.48,block.spare*.27)){
    if(simulation.profile)simulation.profile.cacheOrgans++
    if(block.changed)mesh.geometry=block.live
    return
   }
  }
  block.version=stamp;block.source=A.version;block.lo=lo;block.hi=hi
  block.topology=version;block.gap=gap
  let minY=Infinity,maxY=-Infinity
  block.signature.set(m)
  const p=A.array,R=inverse.copy(matrix).invert().elements
  let dst,spare=1000
  const batch=simulation.webBudget&&stage&&pool.ops&&p instanceof Float32Array&&p.length<=vertices.length
  if(batch){
   vertices.set(p)
   params.set(m);params.set(R,16)
   if(pool.ops.fitVolume(vertices.byteOffset,p.length,smooth.byteOffset,inner.byteOffset,
      start,end,dy,bands,cols,params.byteOffset,params.byteOffset+128,lo,hi,gap,params.byteOffset+256)){
    dst=writable(block,g)
    dst.set(vertices.subarray(0,p.length))
   }
   minY=params[32];maxY=params[33];spare=params[34]
  }else for(let i=0;i<p.length;i+=3){
   const a=p[i],b=p[i+1],c=p[i+2]
   const u=m[0]*a+m[4]*b+m[8]*c+m[12],v=m[1]*a+m[5]*b+m[9]*c+m[13]
   const w=m[2]*a+m[6]*b+m[10]*c+m[14],h=clamp(v,lo,hi)
   const r=Math.sqrt(u*u+w*w)
   if(h<minY)minY=h
   if(h>maxY)maxY=h
   // Deep vertices need no polar lookup. Keep the same reserve used by
   // the matrix cache, and always evaluate the stops at cut boundaries.
   if(h===v&&h>=start&&h<=end&&r+gap+3.35<inner[(h-start)/dy|0]){
    spare=Math.min(spare,2,v-lo,hi-v)
    continue
   }
   const limit=h<start||h>end?Infinity:Math.max(2,radius(u,h,w)-gap)
   const slack=Math.min(limit-r-1.35,v-lo,hi-v)
   if(slack<spare)spare=slack
   if(slack>=0)continue
   if(!dst){
    dst=writable(block,g)
    dst.set(p)
   }
   // A smooth radial stop preserves the relative order of close layers
   // instead of flattening the whole contact patch onto the skin.
   const f=r>limit-1.35?(limit-1.35/(1+(r-limit+1.35)/1.35))/Math.max(1e-6,r):1
   const dx=u*f,dz=w*f
   dst[i]=R[0]*dx+R[4]*h+R[8]*dz+R[12]
   dst[i+1]=R[1]*dx+R[5]*h+R[9]*dz+R[13]
   dst[i+2]=R[2]*dx+R[6]*h+R[10]*dz+R[14]
  }
  block.first=Math.max(0,Math.floor((minY-start)/dy)-1)
  block.last=Math.min(bands-1,Math.ceil((maxY-start)/dy)+1)
  block.changed=!!dst;block.spare=spare
  if(!dst)return
  mesh.geometry=block.live
  // Refit the changed mesh and its conservative picking bounds in one
  // traversal. Static source buffers remain shared with the study view.
  if(!batch||!finishBatch(block.live))finishVisceralSkin(block.live)
 }
 return {radius,refresh,fit,pose,discard,release,get version(){return stamp}}
}
