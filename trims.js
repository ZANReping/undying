// Garment hardware and folded ribbon. Everything is sewn to material
// coordinates on the live shirt or skirt, including the original scan.
// Build the lookup only when a garment or a source triangle changes.
function makeTrims(T,parent,patient,sections,surface){
 // The portable exporters and archived materials keep their painted
 // fallback. Only the live garment is rendered with separate hardware.
 patient.material.defines={...patient.material.defines,WARD_TRIMS:1}
 const geo=patient.geometry
 const A=geo.attributes,R=A.rest.array,B=A.bindPoint.array,P=A.position.array,N=A.normal.array
 const material=new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,shininess:37,specular:0x777077})
 // Metal rims reflect a sharper highlight than the satin and cotton.
 material.onBeforeCompile=shader=>{
  shader.vertexShader='attribute float lustre; varying float shine;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n shine=lustre;')
  shader.fragmentShader='varying float shine;\n'+shader.fragmentShader.replace('#include <specularmap_fragment>','#include <specularmap_fragment>\n specularStrength*=shine;')
 }
 const mesh=new T.Mesh(new T.BufferGeometry(),material)
 mesh.name='Sewn trims';mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false
 // Hit the cloth below so tools retain the same material coordinates.
 mesh.raycast=()=>{};parent.add(mesh)
 const V=T.Vector3,up=new V(0,1,0),TAU=Math.PI*2
 const {sin,cos,abs}=Math
 const gold=0xe8b460,brass=0x9b6029,pearl=0xffefdc,wine=0xa51e43,rose=0xee8a94
 const lemon=0xfbdf2f
 const cloth=[0x738fc3,0xbe4c67,0x359f91,0x936ba6]
 const anchors=[],parts=[],stats={anchors:0,triangles:0,missing:0,builds:0}
 let chart,slot,version=-1,key='',palette=-1,track=false,styleCode=-1,upper,lower
 let vertices,colours,faces,gloss,src,points,normals,unitNormals
 function atlas(){
  const grid=new Map(),F=surface.triangles
  for(let i=0;i<F.length;i+=3){
   const a=F[i]*3
   if(sections.regionAt[a/3]!==3||R[a+1]<92||R[a+1]>273||abs(R[a])>44)continue
   const b=F[i+1]*3,c=F[i+2]*3,y=track?B:R
   const y0=Math.floor(Math.min(y[a+1],y[b+1],y[c+1])/4)
   const y1=Math.floor(Math.max(y[a+1],y[b+1],y[c+1])/4)
   for(let row=y0;row<=y1;row++){
    let bucket=grid.get(row)
    if(!bucket)grid.set(row,bucket=[])
    bucket.push(i)
   }
  }
  return grid
 }
 function stitch(x,y,back=false){
  chart??=atlas()
  const F=surface.triangles,H=track?B:R
  let best=0,answer
  for(const j of chart.get(Math.floor(y/4))||[]){
   const a=F[j]*3,b=F[j+1]*3,c=F[j+2]*3
   const ex=R[b]-R[a],ey=H[b+1]-H[a+1],fx=R[c]-R[a],fy=H[c+1]-H[a+1]
   const det=ex*fy-ey*fx
   if(abs(det)<1e-8)continue
   const dx=x-R[a],dy=y-H[a+1],v=(dx*fy-dy*fx)/det,w=(ex*dy-ey*dx)/det,u=1-v-w
   if(Math.min(u,v,w)<-1e-5)continue
   const z=(back?-1:1)*(u*R[a+2]+v*R[b+2]+w*R[c+2])
   if(z<=best)continue
   best=z
   answer={a,b,c,u,v,w,s:fy/det,t:-ey/det,span:trunkPart(u*B[a+1]+v*B[b+1]+w*B[c+1])}
  }
  return answer
 }
 // A rigid finding uses its own orthonormal frame. Long fabric elements
 // get a sequence of such frames, so bending never scales a metal stud.
 function mount(name,x,y,back=false){
  const pin=stitch(x,y,back)
  if(!pin){stats.missing++;slot=null;return false}
  slot={name,...pin,back,start:vertices.length,end:vertices.length}
  anchors.push(slot)
  if(!parts.includes(name))parts.push(name)
  return true
 }
 function tone(hex,l,shade){
  const c=new T.Color(hex)
  if(l<.6&&palette){
   const base=new T.Color(cloth[palette-1]||cloth[0])
   const grey=.24*c.r+.63*c.g+.13*c.b
   c.copy(base).multiplyScalar(.28+Math.min(.95,grey*3.5)).lerp(new T.Color(0xfff6f4),Math.max(0,(grey-.3)*.91))
  }
  return c.multiplyScalar(shade)
 }
 function add(shape,hex,l=.2,shade=1){
  const v=shape.attributes.position.array,indices=shape.index?.array,base=vertices.length/3
  const c=tone(hex,l,shade)
  for(let i=0;i<v.length;i+=3){
   vertices.push(v[i],v[i+1],v[i+2]);colours.push(c.r,c.g,c.b);gloss.push(l)
  }
  if(indices)for(const i of indices)faces.push(base+i)
  else for(let i=0;i<v.length/3;i++)faces.push(base+i)
  slot.end=vertices.length
 }
 function line(x,y,z,u,v,w,r,c,l=.2){
  const d=new V(u-x,v-y,w-z),q=new T.Quaternion().setFromUnitVectors(up,d.clone().normalize())
  add(new T.CylinderGeometry(r,r,d.length(),7).applyQuaternion(q).translate((x+u)/2,(y+v)/2,(z+w)/2),c,l)
 }
 function sphere(x,y,z,w,h,r,c,l=.22){
  add(new T.SphereGeometry(1,12,8).scale(w,h,r).translate(x,y,z),c,l)
 }
 function rim(x,y,z,r,d,c){
  add(new T.TorusGeometry(r,d,6,18).translate(x,y,z),c,.93)
 }
 function stud(x,y,r,c,holes=false){
  if(!mount(holes?'pearl button':'stud',x,y))return
  add(new T.CylinderGeometry(r*.94,r,.84*r,16).rotateX(Math.PI/2).translate(0,0,.03*r),c,.73)
  rim(0,0,.47*r,r*.86,r*.121,holes?pearl:gold)
  if(holes){
   for(const k of [-1,1])sphere(k*.32*r,0,.454*r,r*.16,r*.16,.05,0x67444d,.62)
   line(-r*.32,0,.48*r,r*.32,0,.48*r,.08*r,pearl)
  }else sphere(0,0,.46*r,.61*r,.61*r,.19*r,gold,.85)
 }
 function loop(w,h,d,c,l=.9,slope=0){
  for(const i of [-1,1]){
   line(-w+i*slope,i*h,.22,w+i*slope,i*h,.22,d,c,l)
   line(i*w-slope,-h,.22,i*w+slope,h,.22,d,c,l)
   for(const k of [-1,1])sphere(i*w+k*slope,k*h,.22,d,d,d,c,l)
  }
 }
 function gem(y,r){
  if(!mount('lozenge',0,y))return
  for(const i of [-1,1])for(const j of [-1,1])line(i*r,0,.25,0,j*1.34*r,.25,.23,gold,.94)
  add(new T.OctahedronGeometry(1).scale(.78*r,r,.52).translate(0,0,.26),0x47cbbb,.95)
 }
 function bow(y,scale,classic,thread){
  if(!mount('bow',0,y))return
  const c=thread?.[3]??(classic?wine:rose),S=scale
  // Two continuous, hollow loops. Their rolled front and darker return
  // share the rounded edge, with a pressed valley near the centre seam.
  for(const sign of [-1,1]){
   const m=20,n=12,base=vertices.length/3
   for(let j=0;j<=n;j++){
    const v=2*j/n-1
    for(let i=0;i<m;i++){
     const a=i/m*TAU,t=.5-.5*cos(a)
     const x=.48+t*(10.8-1.44*v*v),width=1.75+3.11*t
     const height=2.04+sin(a)*(1.48+.56*t)+.58*cos(6*v)*(.8-t)-.51*cos(v*5.9)*t
     vertices.push(sign*S*x,S*(v*width-.145*x),S*height)
     const tint=tone(c,.34,.82+.19*sin(a)+.088*cos(6*v))
     if(j===1||j===n-1)tint.lerp(new T.Color(classic?gold:pearl),.47)
     colours.push(tint.r,tint.g,tint.b);gloss.push(.34)
     if(j){
      const p=base+(j-1)*m+i,q=base+(j-1)*m+(i+1)%m
      faces.push(p,q,p+m,q,q+m,p+m)
     }
    }
   }
   if(!classic){
    const tail=new T.PlaneGeometry(1,1,6,8),pos=tail.attributes.position
    for(let i=0;i<pos.count;i++){
     const t=pos.getY(i)+.5,v=pos.getX(i)*2
     pos.setXYZ(i,S*sign*(.64+4.5*t+1.88*v),S*(.46+t*(9.1+abs(v)*1.46)-v),S*(1.03+.67*sin(4*t)+.4*v*v+.58*t))
    }
    add(tail,thread?.[3]??0xc6687a,.24,.84)
   }
  }
  slot.end=vertices.length
  sphere(0,0,1.94*S,2.6*S,2.74*S,2.84*S,thread?.[3]??(classic?0x422538:rose),.33)
  if(classic)rim(0,0,4*S,1.77*S,.34*S,gold)
  sphere(0,0,4.76*S,.84*S,.84*S,.38*S,classic?gold:pearl,.79)
 }
 function tie(){
  // One frame per course gives the scarf a fluted cross section while
  // letting the point follow the moving jacket independently of the knot.
  const n=12,m=10
  let prev=-1,span
  for(let i=0;i<=n;i++){
   const t=i/n,y=139+37*t
   if(!mount('scarf',.78*sin(.163*y),y)){prev=-1;continue}
   if(span!==slot.span)prev=-1
   span=slot.span
   const base=vertices.length/3
   for(let j=0;j<=m;j++){
    const v=j*2/m-1,x=(2.28+3.08*t)*v
    vertices.push(x,-abs(x)*1.29*t**7,.65+.79*t+.33*cos(6*v))
    const c=tone(upper?.[3]??0xad1436,.29,.92+.18*cos(6*v))
    colours.push(c.r,c.g,c.b);gloss.push(.29)
    if(i&&j&&prev>=0)faces.push(prev+j-1,prev+j,base+j,base+j,base+j-1,prev+j-1)
   }
   slot.end=vertices.length;prev=base
  }
  if(mount('scarf knot',0,139))add(new T.CylinderGeometry(5.35,3.06,6.4,16).scale(1,1,.59).translate(0,0,.74),upper?.[3]??0xc42041,.36)
 }
 // Continuous raised piping follows the curved front and back of the
 // number patch. Do not connect across separated panels.
 function welt(x0,y0,x1,y1,rear){
  const dx=x1-x0,dy=y1-y0,length=Math.hypot(dx,dy),steps=Math.ceil(length/1.7)
  const tint=tone(upper?.[2]??wine,.22,1)
  let prev=-1,span
  for(let i=0;i<=steps;i++){
   const f=i/steps
   if(!mount('patch piping',x0+dx*f,y0+dy*f,rear)){prev=-1;continue}
   const base=vertices.length/3
   for(let k=0;k<6;k++){
    const theta=TAU*k/6,r=.35*cos(theta)
    vertices.push(-dy*r/length,dx*r/length,.15+.33*sin(theta))
    colours.push(tint.r,tint.g,tint.b);gloss.push(.19)
    if(prev>=0&&slot.span===span){
     const j=(k+1)%6
     faces.push(prev+k,base+k,base+j,base+j,prev+j,prev+k)
    }
   }
   span=slot.span;prev=base;slot.end=vertices.length
  }
 }
 function make(fit){
  const a=fit.visibleTop,b=fit.visibleBottom
  const top=cutNumber(fit,true),leg=cutNumber(fit,false)
  upper=top?wardrobeYarn(fit,true,top):null
  lower=leg?wardrobeYarn(fit,false,leg):null
  track=a==='ribbon'||a==='tunic'
  chart=null
  if(a==='classic'||track){
   bow(125.48,[1,.84,1.14,.92][top]||1,!track,upper)
   const end=a==='tunic'?252:b==='indigo'?fit.band-2:fit.skirt?186:217
   for(let y=141.3;y<end;y+=14.76){
    if(!track&&b==='indigo'&&y>187.75){track=true;chart=null}
    const enamel=a!=='classic'
    stud(0,y,enamel?1.5:1.29,enamel?pearl:brass,enamel)
   }
  }else if(a==='storm')tie()
  else if(a==='sailor'){
   // The scanned cravat already has two separate faces and a folded
   // tail. Fit a small gathered wrap to the knot without replacing it.
   if(mount('cravat',0,149)){
    sphere(0,0,.05,3.83,2.92,1.32,upper?.[3]??0xa23331)
    for(const k of [-1,1])line(2.34*k,-1.74,.71,1.61*k,1.97,.87,.21,upper?.[3]??0x781a25)
   }
  }else if(a==='gym'){
   for(const rear of [false,true]){
    const x=rear?0:.33,y=rear?149:151.5
    for(const k of [-1,1]){
     welt(x-12.63,y+k*8.67,x+12.63,y+k*8.67,rear)
     welt(x+k*12.63,y-8.67,x+k*12.63,y+8.67,rear)
    }
   }
  }else if(a==='underwear'||a==='sun'||a==='blush'){
   const old=a==='underwear',sun=a==='sun'
   if(old)gem(145.27,1.73)
   if(a==='blush')bow(154.35,.285,false,upper)
   if(sun&&mount('swim clasp',0,161.49)){
    // A flat enamel sun and two folded tabs sit inside the elastic.
    for(const sign of [-1,1])line(sign*1.34,0,.39,sign*3.13,0,.12,.59,lemon,.35)
    add(new T.TorusGeometry(1.36,.34,6,18).translate(0,0,.67),lemon,.34,.84)
    sphere(0,0,.56,1.13,1.13,.53,lemon,.44)
   }
   for(const k of [-1,1]){
    if(mount('strap',k*(old?20.56:21),old?119.1:121.6))loop(old?1.86:sun?1.24:.92,1.17,.26,sun?lemon:gold,sun?.34:.9)
    if(!old&&mount('rear strap',k*13.7,134.4,true))loop(.92,1.04,.23,sun?lemon:gold,sun?.34:.9,k*.34)
   }
  }
  if(a==='tunic')return
  if(fit.skirt){
   if(!fit.blouse&&b==='sailor'){
    if(!track){track=true;chart=null}
    gem(193.17,2.34)
   }
   return
  }
  if(track){track=false;chart=null}
  if(b==='underwear')gem(237.87,1.5)
  if(b==='petal')bow(252.7,.52,false,lower)
  if(b==='lemon')for(const k of [-1,1])if(mount('strap slide',k*25.44,249.56))loop(1.62,1.08,.32,lemon,.34,-k*.74)
  if(b==='denim'||b==='classic'){
   const jean=b==='denim'
   if(jean)stud(0,224.66,2.17,brass)
   else if(mount('buckle',0,224.46)){
    loop(5.8,3.27,.64,gold)
    line(0,0,.63,6.4,0,.63,.34,gold,.9)
   }
   for(const k of [-1,1]){
    stud(k*(jean?20.93:17.72),jean?233.57:224.5,jean?.92:1.35,brass)
    if(mount('belt loops',k*25.1,224.8)){
     const band=new T.PlaneGeometry(3.8,15,4,12),v=band.attributes.position
     for(let i=0;i<v.count;i++)v.setZ(i,.83-1.85*(v.getY(i)/7.5)**2+.07*cos(v.getX(i)*4))
     add(band,lower?.[1]??(jean?0x527394:0x3c3c65))
    }
   }
  }else if(b==='gym'&&mount('drawstring',0,224.87)){
   const cord=lower?.[2]??pearl
   for(const k of [-1,1]){
    rim(k*3.65,0,.25,.97,.29,pearl)
    line(k*3.65,0,.22,0,0,1,.42,cord)
    line(0,0,1,k*2.7,3.56,.74,.42,cord)
    line(k*2.7,3.56,.74,k*3.14,4.23,.54,.39,gold,.86)
   }
   sphere(0,0,1,.99,.88,.6,pearl)
  }
 }
 function rebuild(fit){
  key=fit.key;version=surface.version;styleCode=patternTag(fit);palette=s.palette||0;stats.builds++
  anchors.length=parts.length=stats.missing=0
  vertices=[];colours=[];faces=[];gloss=[]
  make(fit)
  const g=new T.BufferGeometry()
  g.setIndex(faces)
  const dynamic=(name,array)=>g.setAttribute(name,new T.BufferAttribute(array,3).setUsage(T.DynamicDrawUsage))
  src=Float32Array.from(vertices)
  dynamic('position',src.slice())
  g.setAttribute('color',new T.Float32BufferAttribute(colours,3))
  g.setAttribute('lustre',new T.Float32BufferAttribute(gloss,1))
  g.computeVertexNormals()
  points=g.attributes.position;normals=g.attributes.normal
  // The scarf and piping span multiple frames. Other pieces can reuse
  // the exact bind normals (including the rounded rims) at any rotation.
  unitNormals=parts.includes('scarf')||parts.includes('patch piping')?null:normals.array.slice()
  normals.setUsage(T.DynamicDrawUsage)
  mesh.geometry.dispose();mesh.geometry=g
  stats.triangles=faces.length/3;stats.anchors=anchors.length
  mesh.visible=!!stats.triangles
  chart=vertices=faces=colours=gloss=null
 }
 const o=new V(),x=new V(),y=new V(),z=new V(),temp=new V()
 function pose(fit){
  if(key!==fit.key||version!==surface.version||styleCode!==patternTag(fit)||palette!==(s.palette||0))rebuild(fit)
  if(!mesh.visible)return
  const dst=points.array
  for(const pin of anchors){
   const {a,b,c,u,v,w,s,t,start,end,back}=pin
   o.fromArray(P,a).multiplyScalar(u).addScaledVector(temp.fromArray(P,b),v).addScaledVector(temp.fromArray(P,c),w)
   z.fromArray(N,a).multiplyScalar(u).addScaledVector(temp.fromArray(N,b),v).addScaledVector(temp.fromArray(N,c),w).normalize()
   x.fromArray(P,b).sub(temp.fromArray(P,a)).multiplyScalar(s)
   x.addScaledVector(temp.fromArray(P,c).sub(y.fromArray(P,a)),t).projectOnPlane(z).normalize()
   y.crossVectors(z,x).multiplyScalar(back?-1:1)
   for(let i=start;i<end;i+=3){
    const l=src[i],h=src[i+1],d=src[i+2]
    dst[i]=o.x+x.x*l+y.x*h+z.x*d
    dst[i+1]=o.y+x.y*l+y.y*h+z.y*d
    dst[i+2]=o.z+x.z*l+y.z*h+z.z*d
    if(unitNormals){
     const U=unitNormals[i],V=unitNormals[i+1],W=unitNormals[i+2]
     normals.array[i]=x.x*U+y.x*V+z.x*W
     normals.array[i+1]=x.y*U+y.y*V+z.y*W
     normals.array[i+2]=x.z*U+y.z*V+z.z*W
    }
   }
  }
  points.needsUpdate=true
  if(unitNormals)normals.needsUpdate=true
  else updateSurfaceNormals(mesh.geometry)
 }
 return {mesh,pose,parts,stats,anchors}
}
