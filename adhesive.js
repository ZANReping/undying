// One draw call per application. Two contact patches follow the surfaces
// they actually touched. Only the film between the patches is free to draw
// down into a thinner, curved neck under tension.
function makeAdhesive(T,patient,touch,surface){
 const V=T.Vector3,M=T.Matrix4,up=new V(0,0,1),along=new V(0,1,0)
 const A=patient.mesh.geometry.attributes,F=patient.surfaceIndex
 const P=A.position.array,N=A.normal.array
 const cross=8,rows=12,span=20,count=(cross+1)*(rows+1),total=2*count+(cross+1)*(span+1)
 const mid=count>>1,view=new M().makeScale(1,-1,1)
 const indices=[],uv=[]
 for(let part=0;part<3;part++){
  const n=part===2?span:rows
  for(let j=0;j<=n;j++)for(let i=0;i<=cross;i++){
   const k=uv.length/3
   uv.push(i*2/cross-1,j*2/n-1,part===2?1:0)
   if(i<cross&&j<n)indices.push(k,k+1,k+cross+1,k+1,k+cross+2,k+cross+1)
  }
 }
 const triangles=6*cross*rows
 function tapeMesh(lid=false){
  const m=new T.MeshPhongMaterial({color:0xf1fbff,side:T.DoubleSide,transparent:true,
   opacity:.062,depthWrite:false,shininess:82,specular:0x92a8b7,
   polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
  m.forceSinglePass=true
  m.onBeforeCompile=shader=>{
   shader.vertexShader='attribute vec3 film; varying vec3 vFilm;\n'+shader.vertexShader.replace(
    '#include <begin_vertex>','#include <begin_vertex>\nvFilm=film;')
   shader.fragmentShader='varying vec3 vFilm;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
    vec2 xy=abs(vFilm.xy);
    // Round only the corner of the contact sheets. The longitudinal
    // edges of the membrane continue into them with no cross seam.
    vec2 edge=(xy-1.)*vec2(1.,1.58)+.235;
    float sdf=length(max(edge,0.))+min(0.,max(edge.x,edge.y))-.235;
    float dist=mix(sdf,xy.x-1.,vFilm.z);
    float aa=clamp(fwidth(dist),.004,.22);
    float coverage=1.-smoothstep(-aa*.55,aa*.55,dist);
    float rim=smoothstep(-.095-aa,-.046,dist);
    vec3 v=normalize(vViewPosition),r=reflect(-v,normal);
    float grazing=pow(1.-clamp(abs(dot(v,normal)),0.,1.),2.);
    float strip=1.-smoothstep(.022,.14,abs(r.x+.31+.26*r.y));
    float spec=strip*smoothstep(-.7,.61,r.z)+.41*pow(max(0.,r.y),12.);
    float lip=1.-smoothstep(.011,.056,abs(dist+.053));
    float fold=1.-smoothstep(.008,.065,abs(vFilm.x+.54-.034*sin(vFilm.y*5.)));
    float glint=spec+.5*grazing+.17*fold*vFilm.z;
    outgoingLight=outgoingLight*.47+vec3(.17,.255,.295)
     +vec3(.68,.84,.95)*(.79*glint+.45*lip);
    diffuseColor.a=coverage*clamp(diffuseColor.a+.23*rim+.25*glint+.049*vFilm.z,0.,.54);
    #include <opaque_fragment>`)
  }
  const size=lid?count:total
  const o=surface(size,lid?indices.slice(0,triangles):indices,m),g=o.geometry
  g.setAttribute('film',new T.Float32BufferAttribute(lid?uv.slice(0,3*count):uv,3))
  g.setAttribute('normal',new T.BufferAttribute(new Float32Array(size*3),3).setUsage(T.DynamicDrawUsage))
  g.setDrawRange(0,triangles)
  o.renderOrder=13;o.name=lid?'透明胶带':'双面胶'
  if(lid)m.opacity=.132
  return o
 }
 const tri=new T.Triangle(),facing=new V(),v=new V(),tmp=new V(),basis=new V(),ref=new V(),sample=new V()
 const point=new V(),normal=new V(),axis=new V(),crossing=new V(),dir=new V()
 const rowPoint=new V(),towards=new V(),from=new V(),to=new V()
 const model=new M(),u0=new V(),u1=new V(),padX=new V(),padY=new V(),padDir=new V(),weld=new Float32Array(2*(cross+1)*3)
 function target(site){
  const d=site.data
  if(!d.inside)return site.obj?.group||site.obj?.mesh
  return d.cranial?patient.cranial?.fitted?.layers[d.cranial]:
   patient.organs.cavities.visible.find(o=>o.key===d.organ)?.mesh
 }
 // Build a small neighbourhood once on placement, load or re-tailoring.
 // A wrong-facing surface on an adjacent digit, inside a fold or on the
 // opposite cap of the same cut must not capture one edge of this patch.
 function faces(site,object,extent){
  const list=[],focus=site.pos,n=site.normal
  function candidate(i,j,k,p,norm,matrix){
   const a=tri.a.fromArray(p,3*i),b=tri.b.fromArray(p,3*j),c=tri.c.fromArray(p,3*k)
   if(matrix){a.applyMatrix4(matrix);b.applyMatrix4(matrix);c.applyMatrix4(matrix)}
   const x=focus.x,y=focus.y,z=focus.z
   if(x+extent<Math.min(a.x,b.x,c.x)||x-extent>Math.max(a.x,b.x,c.x)||
      y+extent<Math.min(a.y,b.y,c.y)||y-extent>Math.max(a.y,b.y,c.y)||
      z+extent<Math.min(a.z,b.z,c.z)||z-extent>Math.max(a.z,b.z,c.z))return
   tri.closestPointToPoint(focus,point)
   if(!(point.distanceToSquared(focus)<extent*extent))return
   if(matrix)tri.getNormal(facing)
   else facing.fromArray(norm,i*3).add(tmp.fromArray(norm,j*3)).add(tmp.fromArray(norm,k*3)).normalize()
   if(facing.dot(n)<.08)return
   list.push({i,j,k,face:tri.clone(),normal:facing.clone()})
  }
  if(object){
   object.updateWorldMatrix(true,true)
   object.traverseVisible(o=>{
    if(!o.isMesh||o.isInstancedMesh||!o.geometry.attributes.position||o.material?.visible===false)return
    const g=o.geometry,a=g.attributes.position.array,q=g.index?.array
    const m=new M().multiplyMatrices(view,o.matrixWorld)
    const end=Math.min(q?.length??a.length/3,g.drawRange.start+g.drawRange.count)
    if(g.boundingSphere&&g.boundingSphere.center&&
      tmp.copy(g.boundingSphere.center).applyMatrix4(m).distanceTo(focus)>extent+g.boundingSphere.radius*m.getMaxScaleOnAxis())return
    for(let j=g.drawRange.start;j<end;j+=3)candidate(q?q[j]:j,q?q[j+1]:j+1,q?q[j+2]:j+2,a,null,m)
   })
   return list
  }
  const d=site.data,ix=F.triangles,cap=!!d.cap
  F.updateBounds()
  for(const bin of F.bins()){
   if(bin.id!==d.region||bin.current.distanceToPoint(focus)>extent)continue
   for(const offset of bin.list){
    const i=ix[offset],j=ix[offset+1],k=ix[offset+2]
    if(cap!==(A.section.getW(i)>.5)||cap&&A.hitPage.getX(i)!==d.tile)continue
    if(site.pin){
     const id=site.pin.op.f
     const f=patient.precision.digitAt(d.region,i)
     if(f>=0&&f!==id)continue
    }
    candidate(i,j,k,P,N,null)
   }
  }
  return list
 }
 function frame(site,object,local){
  const n=site.normal
  // Remember the sheet direction in the contacted triangle's moving
  // frame, so that a rotated wrist keeps its tape direction after reload.
  if(object)basis.set(1,0,0).transformDirection(local)
  else basis.fromArray(P,3*site.anchor[1]).sub(tmp.fromArray(P,3*site.anchor[0]))
  basis.projectOnPlane(n).normalize()
  if(basis.lengthSq()<.01)basis.copy(Math.abs(n.y)<.88?along:up).projectOnPlane(n).normalize()
  ref.crossVectors(n,basis).normalize()
  if(!Number.isFinite(site.data.film)){
   v.copy(Math.abs(n.y)<.88?along:up).projectOnPlane(n).normalize()
   site.data.film=Math.atan2(v.dot(ref),v.dot(basis))
  }
  const t=site.data.film
  dir.copy(basis).multiplyScalar(Math.cos(t)).addScaledVector(ref,Math.sin(t))
  axis.crossVectors(dir,n).normalize()
 }
 function fit(site,w,h){
  const object=target(site),list=faces(site,object,Math.hypot(w,h)+.92)
  const local=object?new M().multiplyMatrices(view,object.matrixWorld):null
  frame(site,object,local)
  const inverse=local?.invert(),points=[]
  const n=site.normal
  for(let j=0;j<=rows;j++)for(let i=0;i<=cross;i++){
   sample.copy(site.pos).addScaledVector(axis,w*(i*2/cross-1)).addScaledVector(dir,h*(j*2/rows-1))
   let best=Infinity,at=null
   for(const entry of list){
    entry.face.closestPointToPoint(sample,v)
    const dist=v.distanceToSquared(sample)
    if(dist<best){best=dist;at=entry;point.copy(v)}
   }
   if(object){
    if(at)point.addScaledVector(at.normal,.084)
    else point.copy(sample).addScaledVector(n,.085)
    points.push(point.clone().applyMatrix4(inverse))
   }else if(at){
    at.face.getBarycoord(point,v)
    points.push([at.i,at.j,at.k,v.x,v.y,v.z])
   }else points.push(site.anchor)
  }
  return {points,object,anchor:site.anchor,w,h}
 }
 function patch(site,w,h,attr,base){
  let pad=site.film
  if(!pad||pad.anchor!==site.anchor||pad.object!==target(site)||pad.w!==w||pad.h!==h)
   pad=site.film=fit(site,w,h)
  if(pad.object){
   pad.object.updateWorldMatrix(true,false)
   model.multiplyMatrices(view,pad.object.matrixWorld)
  }
  for(let i=0;i<count;i++){
   const p=pad.points[i]
   if(pad.object)point.copy(p).applyMatrix4(model)
   else{
    touch.place(p,N,normal).normalize()
    touch.place(p,P,point).addScaledVector(normal,.094)
   }
   attr.setXYZ(base+i,point.x,point.y,point.z)
  }
 }
 // Map the bridge's cross-section back into each sheet independently.
 // Reusing the first sheet's UV axis on the rear sheet can turn the
 // membrane inside out when the rear object rotates.
 function endpoints(attr,base,out,w,pad){
  const i=base+mid,stride=cross+1
  padX.fromBufferAttribute(attr,i+2).sub(tmp.fromBufferAttribute(attr,i-2)).normalize()
  padY.fromBufferAttribute(attr,i+stride*2).sub(tmp.fromBufferAttribute(attr,i-stride*2)).normalize()
  const x=axis.dot(padX),y=axis.dot(padY),scale=.8*w/(pad.w*Math.max(.12,Math.hypot(x,y)))
  for(let k=0;k<=cross;k++){
   const f=scale*(k/cross-.5)
   const u=(.5+f*x)*cross,v=(.5+f*y*pad.w/pad.h)*rows
   const a=Math.floor(u),b=Math.floor(v),j=base+a+b*stride
   u0.fromBufferAttribute(attr,j).lerp(tmp.fromBufferAttribute(attr,j+1),u-a)
   u1.fromBufferAttribute(attr,j+stride).lerp(tmp.fromBufferAttribute(attr,j+stride+1),u-a)
   u0.lerp(u1,v-b).sub(padDir.fromBufferAttribute(attr,i)).toArray(weld,(out+k)*3)
  }
 }
 function bridge(row,attr,len,w){
  const a=row.a,b=row.b,n=a.normal,m=b.normal
  dir.subVectors(b.pos,a.pos).normalize()
  from.fromBufferAttribute(attr,mid);to.fromBufferAttribute(attr,mid+count)
  // Both ends share a cross direction perpendicular to the pull. In a
  // normal lift take the direction of the first patch's own short edge.
  axis.crossVectors(n,dir)
  if(axis.lengthSq()<.035){
   axis.fromBufferAttribute(attr,mid+2).sub(tmp.fromBufferAttribute(attr,mid-2)).projectOnPlane(dir)
   if(axis.lengthSq()<1e-5)axis.copy(Math.abs(dir.y)<.88?along:up).projectOnPlane(dir)
  }
  axis.normalize()
  const prior=row.filmWidth??=new V()
  if(prior.lengthSq()){
   if(axis.dot(prior)<0)axis.negate()
   prior.projectOnPlane(dir)
   axis.addScaledVector(prior,2).normalize()
  }
  prior.copy(axis)
  crossing.crossVectors(axis,dir).normalize()
  endpoints(attr,0,0,w,a.film);endpoints(attr,count,cross+1,w,b.film)
  const stiff=clamp(row.tension,0,1),lift=Math.min(w*.68,len*.205)
  const neck=1-1/Math.sqrt(1+len/(1.8*w)+stiff*2.2)
  const sag=Math.min(w*.23,.047*len)*(1-stiff)
  for(let j=0;j<=span;j++){
   const t=j/span,s=1-t,u=4*t*s
   const width=.8*w*(1-neck*Math.pow(u,.71))
   rowPoint.lerpVectors(from,to,t).addScaledVector(n,lift*u*s).addScaledVector(m,lift*u*t)
   rowPoint.z-=sag*u
   for(let i=0;i<=cross;i++){
    const x=2*i/cross-1
    const roll=width*.14*x*x*u
    point.copy(rowPoint).addScaledVector(axis,x*width).addScaledVector(crossing,roll)
    // Weld the first and last few rows to the actual curved sheets.
    if(j<4||j>span-4){
     tmp.fromArray(weld,3*((j<4?0:cross+1)+i))
     towards.copy(rowPoint).add(tmp)
     point.lerp(towards,(1-Math.min(j,span-j)/4)**2)
    }
    attr.setXYZ(2*count+j*(cross+1)+i,point.x,point.y,point.z)
   }
  }
 }
 function shapeTape(row){
  const {a,b,mesh}=row,g=mesh.geometry,attr=g.attributes.position
  // A fingertip touching an already placed strip narrows the bridge,
  // without resizing or re-projecting the first sheet.
  patch(a,a.pin||a.obj?.digit?1.54:3.91,a.pin||a.obj?.digit?2.56:6.27,attr,0)
  const len=b?a.pos.distanceTo(b.pos):0
  if(b&&len>.31){
   patch(b,b.pin||b.obj?.digit?1.54:3.91,b.pin||b.obj?.digit?2.56:6.27,attr,count)
   bridge(row,attr,len,Math.min(a.film.w,b.film.w))
   g.setDrawRange(0,indices.length)
  }else g.setDrawRange(0,triangles)
  attr.needsUpdate=true;updateSurfaceNormals(g)
 }
 // A single sheet runs from the actual free margin onto the nearby
 // skin. Sample in the same chart as the eye shader, so the strip
 // follows the eyelid through head roll without gluing the globe.
 const band={},pt=new V()
 function shapeLid(row){
  const {face,skull}=patient,{lid}=row.data
  const g=row.mesh.geometry,attr=g.attributes.position
  const rise=lid.upper?-1:1,sign=lid.side?1:-1
  const cx=.46+sign*clamp(Math.abs(lid.x-.46),10.12,20.19)
  const yaw=.16*sign-.19*Math.tanh(lid.dx*.34)
  const length=clamp(4.92+Math.abs(lid.dy)*.29,5.1,7.3)
  let last=rows
  for(let i=0;i<=cross;i++){
   const u=2*i/cross-1,x=cx+u*1.79
   lidSection(band,x,face)
   const start=lid.upper?band.upper:band.lower
   for(let j=0;j<=last;j++){
    const v=j/rows,k=j*(cross+1)+i,h=clamp(start+rise*(.21+length*v),53.51,77.79)
    if(!face.margin(pt,x+yaw*length*v,h,true)){
     if(!j)return false
     last=j-1
     break
    }
    pt.z+=.092+.06*(1-v)**2+.013*Math.sin(4*u+3*v)
    pt.applyMatrix4(skull.matrix)
    attr.setXYZ(k,pt.x,pt.y,pt.z)
   }
  }
  // At a scan boundary the sheet ends at its last full cross section.
  // Resample backwards so no edge column collapses into a single point
  // and the center attachment stays on the visible strip.
  if(last<rows){
   if(!last)return false
   const pitch=(cross+1)*3,P=attr.array
   for(let j=rows;j>0;j--){
    const f=j*last/rows,l=Math.floor(f),t=f-l
    for(let i=0;i<pitch;i++){
     const k=l*pitch+i
     P[j*pitch+i]=t?P[k]+(P[k+pitch]-P[k])*t:P[k]
    }
   }
  }
  row.a.pos.fromBufferAttribute(attr,mid)
  attr.needsUpdate=true;updateSurfaceNormals(g)
  return true
 }
 return {tapeMesh,shapeTape,shapeLid}
}
