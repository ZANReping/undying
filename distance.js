// Only the ward camera can select this level of detail. All poses,
// shadows, UVs and shading refer to the original vertex buffers. The
// contact mesh, close-ups and the movable surfaces remain full size.
// Counts alone do not identify an index stream. Inserting vertices
// earlier in the scan re-numbers every later, otherwise unchanged, zone.
function indexStamp(h,a,b,c){
 return Math.imul(Math.imul(Math.imul(h^a,16777619)^b,16777619)^c,16777619)
}
function makeDistanceView(T,patient){
 const source=patient.mesh.geometry,region=patient.sections.regionAt
 const variants=new Map(),view=new T.BufferGeometry()
 for(const [key,attr] of Object.entries(source.attributes))view.setAttribute(key,attr)
 const labels=new Uint8Array(source.index?.array.length/3||0)
 let zones=labels,faceIndex,version=-1,mode='',recent=false,tail=0
 const counts=new Uint32Array(7),stamps=new Int32Array(7)
 const stats={distant:false,moving:false,fullRegions:0,triangles:0}
 function unpack(mode){
  if(variants.has(mode))return variants.get(mode)
  const list=farIndices[mode].parts.map(row=>{
   if(!row)return null
   const [n,b64,original]=row,dst=new Uint32Array(n)
   const bytes=scanBytes(b64)
   let offset=0,last=0
   for(let j=0;j<n;j++){
    let bit=0,shift=0,value=0
    do{
     bit=bytes[offset++]
     value|=(bit&127)<<shift
     shift+=7
    }while(bit&128)
    last+=(value>>>1)^-(value&1)
    dst[j]=last
   }
   return {index:dst,original,stamp:row[3]}
  })
  // Reuse the exact same face and hair topology across both far
  // tiers. A close view never uses either replacement index.
  if(mode.endsWith('Moving'))list[0]=unpack(mode.slice(0,-6))[0]
  variants.set(mode,list)
  return list
 }
 function update(name){
  const data=unpack(name)
  const src=source.index.array,n=source.drawRange.count
  if(!faceIndex){
   faceIndex=new T.BufferAttribute(new Uint32Array(src.length),1).setUsage(T.DynamicDrawUsage)
   view.setIndex(faceIndex)
  }
  // A patch replaces triangles in its own region. Compare the live
  // topology against the original before reusing a single index. Faces
  // connecting different zones are always kept at their original detail.
  const same=version===source.index.version
  if(!same){
   if(zones.length<n/3)zones=new Uint8Array(src.length/3)
   counts.fill(0);stamps.fill(0)
   for(let j=0;j<n;j+=3){
    const id=region[src[j]]
    if(id===region[src[j+1]]&&id===region[src[j+2]]){
     zones[j/3]=id;counts[id]+=3
     stamps[id]=indexStamp(stamps[id],src[j],src[j+1],src[j+2])
    }else zones[j/3]=7
   }
  }
  let detailed=1<<7
  if(neckJoint.mark)detailed|=9
  if(trunk.cuts.length||rig[1].mark?.rootJoint||rig[2].mark?.rootJoint)detailed|=8
  for(const f of localCuts())detailed|=1<<f.id
  for(const id of ids)if(rig[id].mark||growing[id])detailed|=1<<id
  const dst=faceIndex.array
  let edge=0
  for(let id=0;id<data.length;id++){
   const item=data[id]
   if(!item||counts[id]!==item.original||stamps[id]!==item.stamp||detailed&(1<<id)){
    if(counts[id])detailed|=1<<id
   }else edge+=item.index.length
  }
  // A frame-time tier change leaves every cut, mixed edge and detailed
  // region untouched. Move that suffix once in-place instead of walking
  // the whole scan or allocating a second large index buffer.
  const shared=same&&stats.fullRegions===(detailed&127)
  if(shared)dst.copyWithin(edge,tail,view.drawRange.count)
  let k=0
  for(let id=0;id<data.length;id++)if(data[id]&&counts[id]&&!(detailed&(1<<id))){
   const index=data[id].index
   dst.set(index,k);k+=index.length
  }
  if(shared)k+=view.drawRange.count-tail
  else for(let j=0;j<n;j+=3)if(detailed&(1<<zones[j/3])){
   dst[k++]=src[j];dst[k++]=src[j+1];dst[k++]=src[j+2]
  }
  tail=edge
  view.setDrawRange(0,k)
  faceIndex.clearUpdateRanges();faceIndex.addUpdateRange(0,k);faceIndex.needsUpdate=true
  version=source.index.version;mode=name
  stats.fullRegions=detailed&127
 }
 function select(distance,resolution,underLoad=false){
  const ratio=.57349*distance/resolution
  const enabled=s.far!==false&&distance>(recent?792:847)&&ratio>(recent?.462:.506)
  stats.distant=recent=enabled
  if(!enabled){
   stats.moving=false;stats.triangles=source.drawRange.count/3
   return source
  }
  const base=dressFit(s.outfit).native?'sailor':'classic'
  const motion=base+'Moving'
  // Keep the largest allowed deviation below one output pixel. Only
  // switch during sustained slow frames and use hysteresis on zoom.
  stats.moving=!!(underLoad&&distance>925&&ratio>(stats.moving?1.11:1.22)&&farIndices[motion])
  const name=stats.moving?motion:base
  if(version!==source.index.version||name!==mode)update(name)
  stats.triangles=view.drawRange.count/3
  return view
 }
 return {select,stats}
}

// Full-detail close views need only the triangles that could touch the
// frame. Keep every crossing triangle in its original order, and keep all
// shadow casters and the complete CPU contact mesh.
function makeCloseView(T,mesh,region){
 let only=0,filtered=0
 const source=mesh.geometry,view=new T.BufferGeometry()
 for(const [key,attr] of Object.entries(source.attributes))view.setAttribute(key,attr)
 const projected=new T.Matrix4(),last=new T.Matrix4(),range={start:0,count:0}
 const stats={triangles:0,refreshes:0,hits:0}
 const margin=2.75
 let index,mask,record,version=-1,length=-1,limit=0
 const p=source.attributes.position.array
 function stable(data,prev,end){
  // A small guard band allows breathing, blinking and hair motion
  // without replacing the drawing index or clipping the tips.
  for(let i=0;i<end;i++){
   const d=data[i]-prev[i]
   if(d>margin||d< -margin)return false
  }
  return true
 }
 function update(camera){
  projected.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(mesh.matrixWorld)
  const F=source.index.array,n=source.drawRange.count
  if(!index){
   index=new T.BufferAttribute(new Uint32Array(F.length),1).setUsage(T.DynamicDrawUsage)
   mask=new Uint8Array(p.length/3);record=new Float32Array(p.length)
  }
  if(version!==source.index.version||length!==n){
   version=source.index.version;length=n;limit=0
   for(let i=0;i<n;i++)if(F[i]>=limit)limit=F[i]+1
  }else if(only===filtered&&last.equals(projected)&&stable(p,record,limit*3)){stats.hits++;return}
  filtered=only
  last.copy(projected)
  // Local coordinates to homogeneous clip coordinates. Bound the
  // largest change in either signed plane distance over the margin cube.
  const e=last.elements
  const wPad=margin*(Math.abs(e[3])+Math.abs(e[7])+Math.abs(e[11]))+.0001
  const xPad=wPad+margin*(Math.abs(e[0])+Math.abs(e[4])+Math.abs(e[8]))
  const yPad=wPad+margin*(Math.abs(e[1])+Math.abs(e[5])+Math.abs(e[9]))
  const bits=mask
  for(let j=0,i=0;j<limit;j++,i+=3){
   const x=p[i],y=p[i+1],z=p[i+2]
   const u=e[0]*x+e[4]*y+e[8]*z+e[12],v=e[1]*x+e[5]*y+e[9]*z+e[13]
   const w=e[3]*x+e[7]*y+e[11]*z+e[15],a=w+xPad,b=w+yPad
   if(only&&region[j]!==only){bits[j]=16;continue}
   bits[j]=+(u< -a)|((u>a)<<1)|((v< -b)<<2)|((v>b)<<3)
  }
  record.set(p.subarray(0,3*limit))
  const out=index.array
  let k=0
  for(let i=0;i<n;i+=3){
   const a=F[i],b=F[i+1],c=F[i+2]
   if(bits[a]&bits[b]&bits[c])continue
   out[k++]=a;out[k++]=b;out[k++]=c
  }
  range.count=k;stats.triangles=k/3;stats.refreshes++
  if(k){index.clearUpdateRanges();index.addUpdateRange(0,k);index.needsUpdate=true}
 }
 // In Three.js the shadow pass runs before the main onBeforeRender.
 // Only swap the index of this private view, never that of the scan.
 // For either hand or foot a view from the inside may pass through
 // the opposite limb. Filter the draw list by ownership while keeping
 // the mesh used for collisions, shadows and picks intact.
 function begin(id=0){
  only=id
  view.index=source.index;view.drawRange=source.drawRange
  view.boundingSphere=source.boundingSphere
  return view
 }
 mesh.onBeforeRender=(_renderer,_scene,camera,geometry)=>{
  if(geometry!==view)return
  update(camera)
  view.index=index;view.drawRange=range
 }
 return {begin,stats}
}
