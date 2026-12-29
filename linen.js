// The pillow is a single deforming case. The woven rim stays in the
// vertex colours. The blanket contact field handles changing occlusion.
function makePillow(T,mesh,texture,noise){
 const {geometry:g,material:m}=mesh,{position:P,normal:N}=g.attributes
 const home=P.array.slice(),baked=N.array.slice(),C=new T.BufferAttribute(new Float32Array(P.count*3),3)
 const face=new Float32Array(P.count),spring=new Float32Array(P.count)
 const weave=texture(256,256,(c,w,h)=>{
  c.fillStyle='#fdfaf6';c.fillRect(0,0,w,h)
  for(let i=0;i<256;i++){
   c.fillStyle=i%2?'#84788b17':'#fffffc30'
   c.fillRect(i,0,1,h);c.fillRect(0,i,w,1)
   c.fillStyle='#9b8d9f12'
   for(let j=0;j<14;j++)c.fillRect(noise()*256,i,1+noise()*8,.7)
  }
 })
 weave.wrapS=weave.wrapT=T.RepeatWrapping;weave.repeat.set(4.5,2.7)
 Object.assign(m,{map:weave,vertexColors:true,shininess:7})
 mesh.userData.deforms=true
 mesh.name='软枕 · 棉麻枕套'
 g.setAttribute('color',C)
 // The box has six UV islands. Smooth their common normal after every
 // compression step, while keeping separate UVs for the hem and face.
 const joins=new Map(),seams=[]
 const sin=Math.sin,exp=Math.exp
 for(let i=0;i<P.count;i++){
  const k=i*3,x=home[k],y=home[k+1],z=home[k+2]
  const u=x/80.5,v=y/47,up=footSoft(-4,10,z)
  const ax=Math.abs(baked[k]),ay=Math.abs(baked[k+1]),az=Math.abs(baked[k+2])
  const major=Math.max(ax,ay,az)
  if((ax>major-.001)+(ay>major-.001)+(az>major-.001)>=2){
   const key=[x,y,z].map(n=>Math.round(n*1000)).join('/')
   const pair=joins.get(key)
   if(!pair)joins.set(key,[i])
   else{if(pair.length===1)seams.push(pair);pair.push(i)}
  }
  const loft=Math.max(0,(1-u*u)*(1-v*v))
  const seam=exp(-(((z+.7)/1.5)**2))
  // Light gathering at the corners. The welt narrows the side panel
  // but the broad crest is filled out, with loose folds near the hem.
  const crease=sin(x*.34+sin(y*.24)*1.23)+.57*sin(x*.77-y*.16)+.31*sin(y*.71+x*.52)
  const fold=sin(y*.38+x*.19)+.58*sin(y*.93+.32*sin(x*.4))
  const fall=exp(-((Math.abs(y)-37)**2)/82)*crease+exp(-((Math.abs(x)-70)**2)/104)*fold
  const ripple=.28*Math.sin(x*.09+y*.19)+.21*Math.sin(x*.25-y*.08)
  home[k]+=u*(2.06*seam-4.35*v*v+.55*fold*(1-loft))
  home[k+1]+=v*(1.86*seam-3.9*u*u+.6*crease*(1-loft))
  home[k+2]+=up*(6.65*loft+.66*fall+ripple-2.64*u*u*v*v)
  face[i]=up;spring[i]=up*footSoft(0,.41,loft)
  const yarn=1-.175*exp(-((home[k+2]+.5)**2)/4)-.073*(1-up)
  C.setXYZ(i,yarn,yarn,yarn)
 }
 joins.clear()
 // Only the padded portion moves. The back and welt stay at rest
 // even while the head is sliding. Keep the full normal pass at the
 // welded boundary between the moving and fixed parts of the pillow.
 const soft=[]
 for(let i=0;i<P.count;i++){
  if(spring[i])soft.push(i)
  else P.setXYZ(i,home[3*i],home[3*i+1],home[3*i+2])
 }
 const moving=Uint32Array.from(soft)
 let last=null,depth=0,vz=0,hx=0,hy=0,reach=0,ready=false
 const cos=Math.cos(mesh.rotation.z),sn=Math.sin(mesh.rotation.z)
 function update(t){
  const f=headPose()
  const X=f.x-mesh.position.x,Y=f.y-mesh.position.y
  const x=X*cos+Y*sn+f.sr*9,y=Y*cos-X*sn-f.st*11
  const overlap=footSoft(120,69,Math.abs(x))*footSoft(86,34,Math.abs(y))
  const load=overlap*footSoft(34,17,f.z)*footSoft(-69,-24,f.z)
  const shadow=overlap*footSoft(81,19,f.z)*footSoft(-57,-15,f.z)
  const change=!ready||!s.motion||t<last
  const frames=change?1:clamp((t-last)/16.67,.15,5)
  last=t
  if(ready&&Math.abs(depth-load)<.0018&&Math.abs(vz)<.0016&&Math.abs(reach-shadow)<.002&&
    ((!load&&depth<.002)||Math.abs(x-hx)+Math.abs(y-hy)<.21))return
  if(change){depth=load;vz=0;hx=x;hy=y}
  else{
   for(let j=0;j<frames;j++){
    const step=Math.min(frames-j,1)
    vz=(vz+(load-depth)*.112*step)*Math.pow(.64,step)
    depth=clamp(depth+vz*step,0,1.1)
   }
   const a=1-Math.exp(-frames*.44)
   if(reach<.01){hx=x;hy=y}
   hx+=(x-hx)*a;hy+=(y-hy)*a
  }
  reach=shadow;ready=true
  const positions=P.array
  for(let j=0;j<moving.length;j++){
   const i=moving[j],k=i*3,dx=home[k]-hx,dy=home[k+1]-hy
   const r=Math.sqrt(dx*dx*.000616+dy*dy*.000975)
   const belly=exp(-r*r*1.55),bump=exp(-((r-1.14)**2)*14)
   const load=depth*spring[i]
   const fold=sin(.42*dx-.12*dy+1.5*sin(.13*dy))+sin(.57*dy+.21*dx)
   positions[k]=home[k]+.027*load*dx*belly
   positions[k+1]=home[k+1]+.033*load*dy*belly
   positions[k+2]=home[k+2]+load*(-11.53*belly+bump*(2.08+.47*fold))
  }
  P.needsUpdate=true
  updateSurfaceNormals(g)
  const normals=N.array
  for(let i=0;i<P.count;i++){
   const w=face[i],k=3*i,a=.71+.21*w
   const u=lerp(baked[k],normals[k],a),v=lerp(baked[k+1],normals[k+1],a),z=lerp(baked[k+2],normals[k+2],a)
   const m=1/(Math.sqrt(u*u+v*v+z*z)||1)
   normals[k]=u*m;normals[k+1]=v*m;normals[k+2]=z*m
  }
  for(const shared of seams){
   let x=0,y=0,z=0
   for(const i of shared){x+=N.getX(i);y+=N.getY(i);z+=N.getZ(i)}
   const w=1/(Math.sqrt(x*x+y*y+z*z)||1)
   for(const i of shared)N.setXYZ(i,x*w,y*w,z*w)
  }
  if(!g.boundingSphere){g.computeBoundingSphere();g.boundingSphere.radius+=13}
 }
 update(0)
 return {mesh,update,get depth(){return depth},get shadow(){return reach}}
}
