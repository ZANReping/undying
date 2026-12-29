// A closed liquid volume inside a cylindrical vial. Integrate a damped
// free-surface normal in room space. Clip the vessel in its own basis
// and close the cut with a meniscus, including when nearly upside down.
function bottleLiquid(T,parent,r,h,center,color,fill=.61,thick=.36){
 const V=T.Vector3,N=36,half=h*.5
 const wall=[],intersections=[],top=[],low=[],clip=[],rim=[]
 for(let i=0;i<N;i++){
  const angle=i*2*Math.PI/N,x=r*Math.cos(angle),y=r*Math.sin(angle)
  low.push(new V(x,y,-half));top.push(new V(x,y,half))
 }
 wall.push(top,low.slice().reverse())
 for(let i=0;i<N;i++)wall.push([low[i],low[(i+1)%N],top[(i+1)%N],top[i]])
 const axes=new T.Quaternion(),base=new V(),u=new V(),v=new V(),cross=new V(),diff=new V()
 const normal=new V(0,0,1),previous=new V(0,0,1)
 const geo=new T.BufferGeometry()
 const points=new T.BufferAttribute(new Float32Array(9*(8*N+24)),3).setUsage(T.DynamicDrawUsage)
 const normals=new T.BufferAttribute(new Float32Array(points.array.length),3).setUsage(T.DynamicDrawUsage)
 const shades=new T.BufferAttribute(new Float32Array(points.array.length),3).setUsage(T.DynamicDrawUsage)
 geo.setAttribute('position',points);geo.setAttribute('normal',normals);geo.setAttribute('color',shades)
 geo.boundingSphere=new T.Sphere(new V(),Math.hypot(half,r)+1)
 const material=new T.MeshPhongMaterial({color,vertexColors:true,shininess:63,specular:0x9acace,side:T.DoubleSide})
 const mesh=new T.Mesh(geo,material);mesh.position.z=center
 mesh.userData.deforms=true;mesh.name='液体 · 自由液面'
 parent.add(mesh)
 const slots=Array.from({length:8*N},()=>new V()),inside=Array.from({length:N+4},()=>new V())
 let count=0,index=0,offset=0
 function vertex(p,kind){
  points.setXYZ(count,p.x,p.y,p.z)
  if(kind===1){
   const k=1/Math.max(.00001,Math.sqrt(p.x*p.x+p.y*p.y))
   normals.setXYZ(count,p.x*k,p.y*k,0)
  }else normals.setXYZ(count,cross.x,cross.y,cross.z)
  const depth=Math.max(0,offset-p.dot(normal))
  const tint=kind===3?1.46:kind===2?1.19:.57+.46*Math.exp(-depth/(.48*h))+.35*Math.exp(-depth/.48)
  shades.setXYZ(count++,tint,tint,tint)
 }
 function triangle(a,b,c,kind=0){
  cross.subVectors(b,a).cross(diff.subVectors(c,a))
  if(cross.lengthSq()<1e-13)return
  cross.normalize()
  vertex(a,kind);vertex(b,kind);vertex(c,kind)
 }
 function section(poly,side){
  clip.length=0
  let a=poly.at(-1),d=a.dot(normal)-offset
  for(const b of poly){
   const gap=b.dot(normal)-offset
   if((gap<0)!==(d<0)){
    const q=slots[index++].lerpVectors(a,b,d/(d-gap))
    clip.push(q);intersections.push(q)
   }
   if(gap<0)clip.push(b)
   a=b;d=gap
  }
  for(let j=2;j<clip.length;j++)triangle(clip[0],clip[j-1],clip[j],side?1:0)
 }
 // Cumulative area of a unit disk and its first moment along the
 // projected slope. Continuous at 90 degrees, even for a long IV bottle.
 function disk(x){return .5+(Math.asin(x)+x*Math.sqrt(1-x*x))/Math.PI}
 function moment(x){const t=1-x*x;return -2/(3*Math.PI)*t*Math.sqrt(t)}
 function volumePlane(){
  const z=half*Math.abs(normal.z),w=r*Math.hypot(normal.x,normal.y)
  if(w<.002)return (2*fill-1)*z
  if(w<z*2*Math.min(fill,1-fill))return (2*fill-1)*z
  let lo=-z-w,hi=-lo
  for(let j=0;j<15;j++){
   const mid=(lo+hi)*.5
   let fraction
   if(z<.0001)fraction=disk(clamp(mid/w,-1,1))
   else{
    const a=clamp((mid-z)/w,-1,1),b=clamp((mid+z)/w,-1,1),start=disk(a)
    fraction=start+((mid+z)*(disk(b)-start)-w*(moment(b)-moment(a)))/(2*z)
   }
   if(fraction<fill)lo=mid
   else hi=mid
  }
  return (lo+hi)*.5
 }
 function surface(){
  count=index=0;intersections.length=0
  // The free plane is the contact line. Most of the interior lies
  // slightly below it, so compensate for the displaced meniscus volume.
  const bend=Math.min(.205,r*.026)
  offset=volumePlane()+.904*bend
  for(let k=0;k<wall.length;k++)section(wall[k],k>1)
  if(intersections.length>2){
   base.set(0,0,0)
   for(const p of intersections)base.add(p)
   base.divideScalar(intersections.length)
   u.set(1,0,0)
   if(Math.abs(normal.x)>.8)u.set(0,1,0)
   v.crossVectors(normal,u).normalize();u.crossVectors(v,normal)
   for(const p of intersections){diff.subVectors(p,base);p.theta=Math.atan2(diff.dot(v),diff.dot(u))}
   intersections.sort((a,b)=>a.theta-b.theta)
   // Each edge is shared by two clipped sides. Join identical crossings
   // once, then roll a small light-catching meniscus up the glass wall.
   rim.length=0
   for(const p of intersections)if(!rim.length||rim.at(-1).distanceToSquared(p)>1e-9)rim.push(p)
   if(rim.length>1&&rim[0].distanceToSquared(rim.at(-1))<1e-9)rim.pop()
   base.addScaledVector(normal,-bend)
   for(let i=0;i<rim.length;i++){
    const p=rim[i],q=inside[i]
    q.lerpVectors(p,base,.074).addScaledVector(normal,-bend*.84)
    q.x=clamp(q.x,-r,r);q.y=clamp(q.y,-r,r);q.z=clamp(q.z,-half,half)
    const l=Math.hypot(q.x,q.y)
    if(l>r){q.x*=r/l;q.y*=r/l}
   }
   for(let i=0;i<rim.length;i++){
    const j=(i+1)%rim.length
    triangle(base,inside[i],inside[j],2)
    triangle(inside[i],rim[i],rim[j],3)
    triangle(inside[i],rim[j],inside[j],3)
   }
  }
  geo.setDrawRange(0,count)
  points.needsUpdate=normals.needsUpdate=shades.needsUpdate=true
 }
 const state={x:0,y:0,vx:0,vy:0}
 function update(p,dx,dy,clear=false){
  if(clear)state.x=state.y=state.vx=state.vy=0
  const damping=.923-.125*thick
  state.vx=(state.vx-state.x*.147+dx*.034)*damping
  state.vy=(state.vy-state.y*.147+dy*.034)*damping
  state.x=clamp(state.x+state.vx,-.86,.86)
  state.y=clamp(state.y+state.vy,-.86,.86)
  const moving=state.x*state.x+state.y*state.y+state.vx*state.vx+state.vy*state.vy>.000001
  if(!moving)state.x=state.y=state.vx=state.vy=0
  normal.set(state.x,state.y,1).normalize().applyQuaternion(axes.copy(p.q).invert())
  if(clear||previous.distanceToSquared(normal)>.00000058){
   previous.copy(normal);surface()
  }else normal.copy(previous)
  return moving
 }
 return {mesh,normal,update,state,get fill(){return fill},get level(){return offset}}
}
