// Accelerate the stream in simulation space (+Z up). Keep a circular
// history of nozzle positions so turning the hand bends liquid already
// in flight. Each section conserves cross-sectional area times speed.
function makeLiquidColumn(T,root,camera,optics){
 const V=T.Vector3,Z=new V(0,0,1),X=new V(1,0,0),Y=new V(0,1,0)
 const length=36,sides=12,count=(length+1)*sides
 const g=new T.BufferGeometry()
 function attr(name){
  const a=new T.BufferAttribute(new Float32Array(3*count),3).setUsage(T.DynamicDrawUsage)
  g.setAttribute(name,a);return a
 }
 const P=attr('position'),N=attr('normal'),indices=[],sin=[],cos=[]
 for(let k=0;k<sides;k++){
  const a=k*2*Math.PI/sides
  sin.push(Math.sin(a));cos.push(Math.cos(a))
 }
 for(let j=0;j<length;j++)for(let k=0;k<sides;k++){
  const a=j*sides+k,b=j*sides+(k+1)%sides
  indices.push(a,a+sides,b,a+sides,b+sides,b)
 }
 g.setIndex(indices)
 const tube=new T.Mesh(g,waterMaterial(T,false,optics))
 tube.onBeforeRender=optics.capture
 tube.name='溶液 · 出液与射流';tube.visible=false;tube.raycast=()=>{};tube.frustumCulled=false;tube.renderOrder=19
 root.add(tube)
 const history=Array.from({length:32},()=>({o:new V(),v:new V(),t:0,life:0}))
 const curve=Array.from({length:length+1},()=>new V()),radii=new Float32Array(length+1)
 const from=new V(),out=new V(),z=new V(),side=new V(),up=new V(),view=new V(),face=new V()
 const direction=new V(),actual=new V(),x=new V(),y=new V(),previous=new V(),r=new V()
 // Carry the radial origin over both time and distance. Re-selecting a
 // world axis each frame used to roll the stream on wide aim changes.
 const rim=new V()
 const gravity=.526
 let offset=0,used=0,flight=0,elapsed=0,last=null
 function draw(op,t){
  const shot=op.jet,target=op.hit.pos,mu=op.mu
  const distance=camera.position.distanceTo(op.q.world)
  const reach=shot?clamp(distance*.138,13,92):clamp(distance*.098,10,52)
  side.copy(X).applyQuaternion(camera.quaternion);side.y*=-1
  up.copy(Y).applyQuaternion(camera.quaternion);up.y*=-1
  view.copy(camera.position);view.y*=-1;view.sub(target).normalize()
  face.copy(op.hit.normal)
  if(view.dot(face)<0)face.negate()
  const sign=op.gripSide??1
  // A bottle empties largely under gravity. The pump projects from
  // farther back, with a short pressure fluctuation after each stroke.
  const tick=.043*t
  const pump=shot?.5+.5*Math.sin(tick):0
  from.copy(target).addScaledVector(side,reach*sign*(shot?.78:.39))
   .addScaledVector(up,reach*(shot?.14:.27)).addScaledVector(face,reach*(shot?.12:.18))
   .addScaledVector(Z,reach*(shot?.038:.77))
  if(shot)from.addScaledVector(view,reach*(.55+.025*pump))
  const l=from.distanceTo(target)
  if(last!==op||l<1||from.distanceToSquared(previous)>2.6*reach*reach)used=0
  if(!used)rim.set(0,0,0)
  last=op;previous.copy(from)
  op.pourTip.copy(from);op.pourTip.y*=-1
  const ticks=shot?clamp(l/((14.8+1.26*pump)*(1-.28*mu)),2.3,10):
   clamp(Math.sqrt(Math.max(1,l)*2/gravity)*(.78-.088*mu),4,15)
  flight=ticks*1000/60
  elapsed=0
  out.subVectors(target,from).divideScalar(ticks).addScaledVector(Z,.5*gravity*ticks)
  direction.copy(out).addScaledVector(Z,-gravity*ticks).normalize()
  const barrel=op.nozzleAxis??=new V()
  barrel.copy(out).normalize().negate();barrel.y*=-1
  if(!used||t-history[offset].t>2){offset=(offset+1)%history.length;used=Math.min(used+1,history.length)}
  const now=history[offset]
  now.o.copy(from);now.v.copy(out);now.t=t;now.life=ticks
  let i=0,a=now,b=now
  const speed=out.length(),radius=(shot?.165:.23)+Math.sqrt(op.flow)*(shot?.242+.08*mu:.472+.152*mu)
  for(let j=0;j<=length;j++){
   const u=j/length,at=t-flight*u,v=curve[j]
   while(i<used-1&&b.t>at){
    a=b;i++;b=history[(offset-i+history.length)%history.length]
   }
   const h=a===b?0:clamp((a.t-at)/Math.max(1,a.t-b.t),0,1),age=lerp(a.life,b.life,h)*u
   actual.lerpVectors(a.v,b.v,h)
   v.lerpVectors(a.o,b.o,h).addScaledVector(actual,age).addScaledVector(Z,-gravity*age*age*.5)
   // The contacting end follows its wet triangle. Advection remains
   // strongest between the source and that moving boundary.
   const anchor=footSoft(.56,1,u)
   if(anchor){
    z.copy(from).addScaledVector(out,ticks*u).addScaledVector(Z,-.5*gravity*(ticks*u)**2)
    v.lerp(z,anchor)
   }
   const phase=.028*at
   const jitter=Math.sin(u*Math.PI)*radius*(1-.7*mu)*(shot?.089:.118)
   v.addScaledVector(side,jitter*Math.sin(.72*phase+5.7*u)).addScaledVector(up,jitter*Math.sin(phase-4.2*u))
   actual.z-=gravity*age
   const area=clamp(speed/Math.max(.02,actual.length()),.12,1.93)
   const pulse=shot?.105*Math.sin(.043*at)+.048*Math.cos(.24*at):.044*Math.sin(phase)
   radii[j]=radius*Math.sqrt(area)*(1+pulse)*(1+(shot?.64:.83)*footSoft(.91,1,u))
  }
  for(let j=0;j<=length;j++){
   const c=curve[j],lo=Math.max(j-1,0),hi=Math.min(j+1,length)
   z.subVectors(curve[hi],curve[lo])
   const slope=clamp((radii[hi]-radii[lo])/Math.max(.02,z.length()),-1,1)
   if(z.lengthSq()<1e-7)z.copy(direction);else z.normalize()
   if(!j)x.copy(rim)
   x.projectOnPlane(z)
   if(x.lengthSq()<.001)x.crossVectors(z,Math.abs(z.x)<.9?X:Y)
   x.normalize();y.crossVectors(z,x)
   if(!j)rim.copy(x)
   const wave=Math.cos(j*.72-.036*t)*(1-mu)*(shot?.066:.031)
   for(let k=0;k<sides;k++){
    r.copy(x).multiplyScalar(sin[k]).addScaledVector(y,cos[k])
    const w=radii[j]*(1+wave*(2*cos[k]*cos[k]-1)),q=j*sides+k
    P.setXYZ(q,c.x+w*r.x,c.y+w*r.y,c.z+w*r.z)
    r.addScaledVector(z,-slope).normalize()
    N.setXYZ(q,r.x,r.y,r.z)
   }
  }
  P.needsUpdate=N.needsUpdate=true
  tube.visible=true;g.setDrawRange(0,indices.length)
 }
 function update(op,t,dt){
  if(op){draw(op,t);return}
  if(!tube.visible)return
  elapsed+=dt
  if(elapsed>=flight){clear();return}
  // The trailing end leaves the nozzle after release. The arc is
  // still in motion until the last cross section lands.
  const start=6*sides*Math.floor(length*elapsed/flight)
  g.setDrawRange(start,indices.length-start)
 }
 function clear(){last=null;used=0;tube.visible=false;elapsed=flight=0;g.setDrawRange(0,0)}
 return {tube,clear,update,direction,get flight(){return flight}}
}
