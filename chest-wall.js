// Local coordinates in the rib frame. The study and section views
// share these indexed, closed volumes. There is no second outer skin.
function wallBed(w,y){
 return 21.23-.01075*w*w-.0094*(y-146)*(y-146)
}
function wallFootprint(w,y){
 const u=(w-17.62-.047*(y-148))/15.46,v=(y-148.8)/(y<148.8?22.42:17.95)
 return Math.max(0,1-u*u-v*v)
}
function wallExtra(x,y,z){
 if(y<125||y>168||z<=0)return 0
 const w=Math.abs(x-314),f=wallFootprint(w,y)
 return 9.38*Math.sqrt(f)*footSoft(3,14,z)
}
const wallTints=['#cf7066','#f4dac3','#efab9e','#efc480']
const wallMuted=['#7084a6','#c9dded','#6fb5b0','#c6b3da']
const wallNames=['胸大肌','深筋膜与悬韧带','乳腺小叶与导管','皮下脂肪']
function buildWallLayers(T){
 const {sin,cos,sqrt,PI}=Math,TAU=2*PI
 const layers=wallNames.map(name=>({name,P:[],C:[],F:[],solids:0}))
 const tint=new T.Color()
 let side=1
 // Weld the poles and close each course back to its first vertex.
 // A shell may be very thin, but always has both faces and a rim.
 function form(layer,m,n,colour,surface){
  const {P,C,F}=layers[layer],start=P.length/3
  layers[layer].solids++
  tint.setHex(colour)
  function vertex(a,b,c,t){
   const [x,y,h,value=1]=surface(a,b,c,t)
   P.push(x*side,y,wallBed(x,y)+h)
   C.push(tint.r*value,tint.g*value,tint.b*value)
  }
  function face(i,j,k){if(side<0)F.push(i,k,j);else F.push(i,j,k)}
  vertex(0,0,1,0)
  for(let j=1;j<n;j++){
   const u=j*PI/n,r=sin(u),z=cos(u)
   for(let i=0;i<m;i++){
    const t=TAU*i/m
    vertex(r*cos(t),r*sin(t),z,t)
   }
  }
  const end=P.length/3
  vertex(0,0,-1,0)
  for(let i=0;i<m;i++){
   const k=(i+1)%m
   face(start,start+1+i,start+1+k)
   for(let j=1;j<n-1;j++){
    const u=start+1+(j-1)*m,a=u+i,b=u+k
    face(a,a+m,b);face(b,a+m,b+m)
   }
   face(end,end-m+k,end-m+i)
  }
 }
 // A short, tapered spindle between two material points. Its
 // cross-section stays perpendicular to the path on the curved bed.
 function strand(layer,a,b,r,color,width=1){
  const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],l=Math.hypot(dx,dy,dz),w=Math.hypot(dx,dy)
  const px=-dy/w,py=dx/w,hx=-dz*py/l,hy=dz*px/l,hz=w/l
  form(layer,6,6,color,(u,v,c)=>{
   const t=.5+.5*c,thick=r*(1-.26*c)
   return [a[0]+dx*t+thick*(px*u*width+hx*v),a[1]+dy*t+thick*(py*u*width+hy*v),
    a[2]+dz*t+thick*hz*v,.88+.12*u]
  })
 }
 for(side of [-1,1]){
  // The broad sternal origin tapers towards the humerus. The
  // oblique fibre bands converge at the lateral attachment.
  form(0,64,30,0xb65952,(a,b,c)=>{
   const x=16.81+16.22*a,y=144-7.51*a+19.44*b*(1-.51*a)
   const phase=Math.atan2(y-134.8,36.5-x)
   const line=.52*sin(phase*47)+.29*cos(phase*84+.16*x)+.19*sin(phase*157+.43*y)
   const thickness=1.87-.28*a+.12*line
   return [x,y,1.12+c*thickness,.95+.12*line+.14*a+.064*b]
  })
  form(1,49,18,0xe8c2a7,(a,b,c)=>{
   const x=16.85+15.61*a,y=144.1-6.72*a+19.42*b*(1-.48*a)
   return [x,y,1.29+1.83*Math.sqrt(Math.max(0,1-.92*a*a-.94*b*b))+.22*c,.935+.058*sin(.42*y+1.96*x)]
  })
  // Each duct has its own arborisation. A longer upper-outer tract
  // follows the axillary extension. Offset the branch points and vary
  // the size of the terminal clusters, including between sides.
  const count=13,ax=17.65+.36*side,ay=150.4
  let seed=side===1?141:351
  const random=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
  for(let i=0;i<count;i++){
   const angle=TAU*(i+.46*random()+side*.078)/count
   const u=cos(angle),v=sin(angle)
   const length=(10.4+random()*2.4)*(v<0?1.11:.99)
   const extent=length*(.92+.15*random()),offset=(random()-.5)*1.1
   const point=(r,e=0)=>[ax+u*r-v*e,ay+v*r*(v<0?1.38:1.03)+u*e]
   const elevation=(w,h)=>Math.sqrt(Math.max(.032,wallFootprint(w,h)))
   const base=3.17
   const root=[...point(.32*extent,offset),7.8+random()*.38]
   const mid=[...point(.57*extent,-.23*offset),6.8+random()*.68]
   strand(2,[ax+.72*u,ay+.61*v,9.16],root,.36,0xe7b7a2)
   strand(2,root,mid,.33,0xedc0a2)
   const branches=3+Number(random()>.25)
   for(let j=0;j<branches;j++){
    const r=extent*(.48+.55*(j+.51*random())/branches)
    const e=(j%2?1:-1)*(.19+1.37*random())+offset
    const [x,y]=point(r,e),f=elevation(x,y)
    const start=j?mid:root,target=[x,y,base+f*(3.1+.67*random())]
    strand(2,start,target,.235,0xefd2b1)
    const lean=.84*(random()-.5)
    const ca=cos(lean),sa=sin(lean)
    const radius=.98+.57*random(),length=1.35+1.4*random()
    form(2,11,8,random()>.47?0xd5887c:0xd89682,(a,b,c,t)=>{
     const l=length*a,g=radius*b*(1+a*.18)
     const [w,h]=point(r+ca*l-sa*g,e+sa*l+ca*g)
     const f=elevation(w,h),fold=sin(4*t+.9*i)*b
     return [w,h,base+f*(2.7+c*(2.44+.29*fold)),.93+.08*fold+.081*c]
    })
    // Small terminal units form irregularly interlocking clusters.
    for(let h=0;h<3;h++){
     const dx=length*(random()-.42),dy=radius*(random()*1.52-.76)
     const rr=.62+.48*random(),raised=3.94+.58*random()
     form(2,7,5,random()>.5?0xe39989:0xd78c83,(a,b,c,t)=>{
      const [w,y]=point(r+dx+rr*a,e+dy+rr*b)
      return [w,y,base+elevation(w,y)*(raised+1.19*c),.89+.13*c]
     })
    }
   }
   const [w,h]=point(.81*extent,2.12),f=elevation(w,h)
   strand(1,[w,h,2.51],[w-.87*u,h-1.64,3.65+f*6.81],.31,0xf7dabe,2.45)
  }
  // Retromammary fat and the subcutaneous compartment taper together
  // at the edge. Surface ripples follow the lobular partitions.
  form(3,90,40,0xe6b166,(a,b,c)=>{
   const y=148.8+(b>0?17.95:22.42)*b-.86*a
   const w=17.62+.047*(y-148)+15.46*a+.67*Math.sin(y*.52)*a*a
   const cells=.51*sin(1.04*w+.45*y)*cos(1.53*y)+.27*sin(2.1*w+.34*y)+.22*cos(2.29*y-1.6*w)
   const f=sqrt(Math.max(0,1-a*a-b*b))
   return [w,y,3.06+f*7.47+c*(2.56+.56*cells+.51*sin(.41*w+.2*y)),.95+.116*cells+.071*c]
  })
 }
 return layers.map(({name,P,C,F,solids},i)=>{
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(P,3))
  g.setAttribute('color',new T.Float32BufferAttribute(C,3))
  g.setIndex(F);g.computeBoundingBox();g.computeVertexNormals()
  return {geometry:g,solids,name,i}
 })
}

// A front-wall opening can stop in a soft layer without reaching the
// rib cage. Use the same fitted footprint as the four closed solids.
function wallEntry(x,y,z,level){
 if(level<.40||z<=6||y<117||y>169)return 0
 const w=Math.abs(x-314),u=(w-16.81)/16.22
 const v=(y-144+7.51*u)/(19.44*(1-.51*u))
 const l=wallFootprint(w,y)
 if(!l&&u*u+v*v>.995)return 0
 const outer=wallBed(w,y)+(l?3.06+10.04*Math.sqrt(l):1.12+1.91*Math.sqrt(Math.max(0,1-u*u-v*v)))
 return Math.max(1.86,z-outer)
}
// Give the outer compartment a usable interval on the depth control,
// including the medium preset through clothing. A physical depth still
// caps the final part of the motion at full penetration.
function wallBladeDepth(level,maximum){
 const layer=2.72+11.16*footSoft(.40,1,level)
 return lerp(layer,maximum,footSoft(.8,1,level))
}
function wallStroke(m){
 return !m.cut&&!m.cap&&m.spatial&&m.region===3&&visceralTool(m.i)&&(m.p===3||m.p===4)&&
  m.trace?.some(p=>p&&p[1]>111&&p[1]<175&&p[2]>6&&throughPower(m.i,p[3],m.cloth)>=.4)
}
function touchesWall(m){
 return wallStroke(m)&&m.trace.some(p=>p&&wallEntry(p[0],p[1],p[2],throughPower(m.i,p[3],m.cloth)))
}
// Rasterise the *posed opening's material coordinates*, not the screen.
// Red is depth, green the footprint and blue distance to the centre.
// Lighting and pointer occlusion sample the same field. Sliding a
// lip changes the field; rotating the camera or breathing never does.
function wallWindow(T){
 const step=4,W=72*step,H=64*step,rgba=new Uint8Array(W*H*4)
 const texture=new T.DataTexture(rgba,W,H,T.RGBAFormat,T.UnsignedByteType)
 texture.magFilter=texture.minFilter=T.LinearFilter
 texture.generateMipmaps=false
 const field={texture,samples:0,revision:0,update,read}
 let last,version='',modified=false
 function read(x,y,channel=0){
  // Match the half-texel offset and linear texture filtering in GLSL.
  const u=(x-278)*step,v=(y-112)*step
  if(u<0||v<0||u>=W-1||v>=H-1)return 0
  const i=Math.floor(u),j=Math.floor(v),k=4*(i+j*W)+channel,l=k+4*W
  return lerp(lerp(rgba[k],rgba[k+4],u-i),lerp(rgba[l],rgba[l+4],u-i),v-j)/255
 }
 function update(g,detail){
  const {bindPoint,lesion,trim}=g.attributes
  const count=g.drawRange.count
  const key=[g.index.version,bindPoint.version,lesion.version,trim.version,count,+detail].join('/')
  if(g===last&&version===key)return field.samples
  last=g;version=key
  if(modified)rgba.fill(0)
  let samples=0
  const B=bindPoint.array,L=lesion.array,R=trim.array,F=g.index.array
  const cutoff=detail?6.1:11
  for(let i=0;i<count;i+=3){
   const a=F[i],b=F[i+1],c=F[i+2]
   const j=4*a,k=4*b,l=4*c
   if(Math.max(R[j+2],R[k+2],R[l+2])<=cutoff)continue
   const A=3*a,D=3*b,C=3*c
   if(B[A+2]<4||B[A+1]>175||B[A+1]<111)continue
   const x=(B[A]-278)*step,y=(B[A+1]-112)*step
   const u=(B[D]-B[A])*step,v=(B[D+1]-B[A+1])*step
   const r=(B[C]-B[A])*step,t=(B[C+1]-B[A+1])*step
   const det=u*t-v*r
   if(Math.abs(det)<1e-7)continue
   const left=Math.max(0,Math.ceil(x+Math.min(0,u,r))),right=Math.min(W-1,x+Math.max(0,u,r))
   const top=Math.max(0,Math.ceil(y+Math.min(0,v,t))),bottom=Math.min(H-1,y+Math.max(0,v,t))
   for(let py=top;py<=bottom;py++)for(let px=left;px<=right;px++){
    const h=((px-x)*t-(py-y)*r)/det,f=((py-y)*u-(px-x)*v)/det,g=1-h-f
    if(h<-.00001||f<-.00001||g<-.00001)continue
    if(g*R[j+2]+h*R[k+2]+f*R[l+2]<=cutoff||g*L[j]+h*L[k]+f*L[l]<=.61)continue
    const depth=g*L[j+1]+h*L[k+1]+f*L[l+1]
    if(depth<=2.24)continue
    const dist=g*R[j+1]+h*R[k+1]+f*R[l+1]
    const d=.122+.878*footSoft(2.24,13.8,depth)
    // A spread bank rolls outwards. At full depth keep an open
    // centre between the banks instead of stretching the remaining
    // muscle back over the entire gap. Unspread strokes stay tapered.
    const opened=footSoft(11,20.85,g*R[j+2]+h*R[k+2]+f*R[l+2])
    const centre=.06+.455*opened*footSoft(8,14,depth)
    const value=Math.round(255*d*(1-.93*footSoft(centre,.855,dist)))
    const n=4*(px+W*py)
    if(!rgba[n+1])samples++
    const radial=Math.round(255*clamp(dist,0,1))
    if(value>rgba[n]||value===rgba[n]&&radial<rgba[n+2]){
     rgba[n]=value;rgba[n+2]=radial
    }
    rgba[n+1]=255
   }
  }
  field.samples=samples;field.revision++
  if(samples||modified)texture.needsUpdate=true
  modified=!!samples
  return samples
 }
 return field
}

// At oblique angles the front of the garment can sit several units
// above the fitted layers. Join the stencil contour to its backing with
// a continuous return. Share every crossing of neighbouring triangles.
function makeWallReturn(T,parent){
 const material=new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,
  specular:0x503536,emissive:0x0d0606,shininess:44})
 material.stencilRef=1;material.stencilFunc=T.EqualStencilFunc;material.stencilWriteMask=0
 const mesh=new T.Mesh(new T.BufferGeometry(),material)
 mesh.name='Chest wall · inner margin';mesh.raycast=()=>{};mesh.visible=false
 mesh.frustumCulled=false;mesh.receiveShadow=true;mesh.renderOrder=8
 parent.add(mesh)
 const V=T.Vector3,dir=new V(),steps=[0,.063,.16,.38,.66,1]
 const colors=[0x9c5049,0xcd8171,0xe2a16a,0xd1995e,0xb46b55,0x723e42].map(c=>new T.Color(c))
 const stride=steps.length
 const crossings=[],ids=new Map(),indices=[]
 let attr=null,last=-1
 function fit(g,detail,revision){
  const B=g.attributes.bindPoint.array,L=g.attributes.lesion.array,R=g.attributes.trim.array
  const cutoff=detail?6.1:11
  const F=g.index.array,N=g.attributes.position.count
  crossings.length=indices.length=0;ids.clear()
  function inside(i){
   const p=i*4
   return R[p+2]>cutoff&&L[p]>.61&&L[p+1]>2.24
  }
  function edge(a,b){
   const key=N*a+b
   if(ids.has(key))return ids.get(key)
   const j=a*4,k=b*4
   let t=1
   if(R[k+2]<=cutoff)t=Math.min(t,(R[j+2]-cutoff)/(R[j+2]-R[k+2]))
   if(L[k]<=.61)t=Math.min(t,(L[j]-.61)/(L[j]-L[k]))
   if(L[k+1]<=2.24)t=Math.min(t,(L[j+1]-2.24)/(L[j+1]-L[k+1]))
   const id=crossings.length
   const A=3*a,D=3*b
   const x=lerp(B[A],B[D],t)-314,y=lerp(B[A+1],B[D+1],t),z=lerp(B[A+2],B[D+2],t)
   const depth=clamp(z-wallBed(x,y)+2.15,4.51,21)
   crossings.push({A,D,t,x,y,z,depth});ids.set(key,id)
   return id
  }
  for(let i=0;i<g.drawRange.count;i+=3){
   const a=F[i],b=F[i+1],c=F[i+2],j=a*3
   if(B[j+2]<5||B[j+1]<114||B[j+1]>172||Math.abs(B[j]-314)>39)continue
   const p=inside(a),q=inside(b),r=inside(c)
   if(p===q&&q===r)continue
   let l,h
   if(p!==q){if(p)l=edge(a,b);else h=edge(b,a)}
   if(q!==r){if(q)l=edge(b,c);else h=edge(c,b)}
   if(r!==p){if(r)l=edge(c,a);else h=edge(a,c)}
   for(let k=0;k<stride-1;k++){
    const A=l*stride+k,D=h*stride+k
    indices.push(A,D,A+1,D,D+1,A+1)
   }
  }
  const size=crossings.length*stride
  if(!attr||attr.position.count<size||!mesh.geometry.index||mesh.geometry.index.count<indices.length){
   mesh.geometry.dispose()
   const geo=mesh.geometry=new T.BufferGeometry(),cap=Math.max(640,Math.ceil(size*1.37))
   for(const name of ['position','normal','color','wallRest'])
    geo.setAttribute(name,new T.BufferAttribute(new Float32Array(3*cap),3).setUsage(T.DynamicDrawUsage))
   geo.setIndex(new T.BufferAttribute(cap<65536?new Uint16Array(6*cap):new Uint32Array(6*cap),1))
   attr=geo.attributes
   if(!material.userData.wallDetail)wallFinish(T,mesh,3,false)
  }
  const geo=mesh.geometry
  geo.index.array.set(indices)
  geo.index.array.fill(0,indices.length)
  geo.index.needsUpdate=true;geo.setDrawRange(0,indices.length)
  for(let j=0;j<crossings.length;j++){
   const {x,y,z,depth}=crossings[j]
   for(let n=0;n<stride;n++){
    const i=j*stride+n,clr=colors[n]
    const tone=.88+.07*Math.sin(2.85*x+1.86*y+2.27*n)+.058*Math.cos(3.11*y-1.65*x+.67*n)
    attr.wallRest.setXYZ(i,x,y,z-depth*steps[n])
    attr.color.setXYZ(i,clr.r*tone,clr.g*tone,clr.b*tone)
   }
  }
  attr.color.needsUpdate=attr.wallRest.needsUpdate=true
  last=revision
 }
 function update(g,field,stencil){
  if(last!==field.revision)fit(g,!!s.detail,field.revision)
  mesh.visible=!!indices.length
  if(!mesh.visible)return
  material.stencilWrite=stencil;material.userData.wallDetail.value=Number(!!s.detail)
  const P=g.attributes.position.array
  for(let i=0;i<crossings.length;i++){
   const {A,D,t,y,depth}=crossings[i]
   const X=lerp(P[A],P[D],t),Y=lerp(P[A+1],P[D+1],t),Z=lerp(P[A+2],P[D+2],t)
   bodyVector(dir,bodyShift(y),0,0,1,false,y)
   for(let n=0;n<stride;n++){
    const r=depth*steps[n]-.025
    attr.position.setXYZ(i*stride+n,X-dir.x*r,Y-dir.y*r,Z-dir.z*r)
   }
  }
  finishVisceralSkin(mesh.geometry,false)
 }
 return {mesh,update}
}

function makeChestWall(T,parent,root,sections,skin,placeInterior=poseInsideMesh){
 const display=new T.Group(),cutaway=new T.Group()
 display.name='Chest wall study';cutaway.name='Thoracic cross sections'
 root.add(display);parent.add(cutaway)
 display.visible=cutaway.visible=false
 const axis={},move={}
 let layers,signature='',slices=[],lastMotion=null
 const transfer=[.04,.26,.62,.96],outer=[0,.13,.32,.93]
 function meshFor(g,i,study=false,aperture=null){
  const mat=new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,
   shininess:[31,54,42,28][i],specular:0x503936})
  const mesh=new T.Mesh(g,mat)
  mesh.name=wallNames[i];mesh.frustumCulled=false;mesh.raycast=()=>{}
  mesh.receiveShadow=true;wallFinish(T,mesh,i,study,aperture)
  return mesh
 }
 function ensure(){
  if(layers)return
  layers=buildWallLayers(T)
  for(const layer of layers){
   const {geometry:g,i}=layer,mesh=meshFor(g.clone(),i,true)
   mesh.castShadow=i!==1;display.add(mesh);layer.mesh=mesh
   if(i===3){
    // An oblique window leaves one side in place for comparison.
    // Intersect the volume in a sheared frame, then undo the shear.
    const graded=g.clone(),a=graded.attributes.position.array
    for(let k=0;k<a.length;k+=3)a[k+1]+=.58*a[k]
    const section=trimOrgan(T,graded,1,145.67,1)
    graded.dispose()
    const p=section.attributes.position.array
    for(let k=0;k<p.length;k+=3)p[k+1]-=.58*p[k]
    section.computeVertexNormals();section.computeBoundingBox()
    const slice=meshFor(section,i,true)
    slice.castShadow=true;display.add(slice)
    layer.section={mesh:slice,home:p.slice()}
   }
   layer.home=g.attributes.position.array
   mesh.geometry.attributes.position.setUsage(T.DynamicDrawUsage)
  }
 }
 function displace(i,x,y,z,breath,clinical){
  const d=transfer[i]
  if(clinical){
   // An unloaded reference pose, independent of the patient's current
   // orientation, held points and detached pieces.
   move.x=.17*Math.sign(x)*breath*d;move.y=.24*breath*d;move.z=.52*breath*d
  }else{
   bodyTissue.sample(move,x,y,false,outer[i])
   const k=d*footSoft(1,11,Math.abs(x))*footSoft(124,143,y)
   move.x*=k;move.y*=k;move.z*=k
  }
  move.z+=breath*(.61+.017*(z-19))
 }
 function preview(f,breath){
  const {spread,shown,windowed}=f.wall
  const shift=spread*10
  const update=lastMotion==null||Math.abs(breath-lastMotion)>.014
  for(const layer of layers){
   const {i,section}=layer,clipped=windowed&&!!section
   if(section){
    layer.mesh.visible=!clipped&&!!(shown&(1<<i))
    section.mesh.visible=clipped&&!!(shown&(1<<i))
    layer.mesh.position.z=section.mesh.position.z=(i+.6)*shift
   }
   const {mesh,home}=clipped?section:layer
   mesh.visible=!!(shown&(1<<i))
   mesh.position.z=(i+.6)*shift
   mesh.material.userData.wallDetail.value=Number(!!s.detail)
   if(!mesh.visible||!update&&mesh.userData.breath===lastMotion)continue
   mesh.userData.breath=breath
   const g=mesh.geometry,p=g.attributes.position
   for(let k=0;k<home.length;k+=3){
    const x=home[k],y=home[k+1],z=home[k+2]
    displace(i,x,y,z,breath,true)
    p.array[k]=x+move.x;p.array[k+1]=y+move.y;p.array[k+2]=z+move.z
   }
   p.needsUpdate=true
  }
  lastMotion=breath
 }
 function clear(){
  for(const {mesh} of slices){
   cutaway.remove(mesh);mesh.geometry.dispose();mesh.material.dispose()
  }
  slices=[];signature=''
 }
 function trim(y){
  clear();signature=String(y)
  for(const {geometry:g,i} of layers){
   for(const dir of [-1,1]){
    const near=y+dir*.09
    if(g.boundingBox.min.y>y||g.boundingBox.max.y<y)continue
    const half=trimOrgan(T,g,1,near,dir)
    if(!half)continue
    const band=trimOrgan(T,half,1,y+dir*6.4,-dir)
    half.dispose()
    if(!band)continue
    band.setAttribute('normal',new T.BufferAttribute(new Float32Array(band.attributes.position.array.length),3).setUsage(T.DynamicDrawUsage))
    const mesh=meshFor(band,i)
    cutaway.add(mesh)
    const p=band.attributes.position
    p.setUsage(T.DynamicDrawUsage)
    // The body patch and material depth are fixed for this entire band.
    // Cache their coordinates, keeping only the two live tensor fields
    // and the actual rim displacement in the animated path.
    const home=p.array.slice(),params=new Float32Array(2*home.length)
    for(let k=0,j=0;k<home.length;k+=3,j+=6){
     const x=home[k],h=home[k+1],depth=(h-y)*dir
     params[j]=bodyTissue.patchU(x,false);params[j+1]=bodyTissue.patchV(h,false)
     params[j+2]=transfer[i]*footSoft(1,11,Math.abs(x))*footSoft(124,143,h)
     params[j+3]=.61+.017*(home[k+2]-19)
     params[j+4]=.44+.84*depth;params[j+5]=dir*footSoft(.1,3,depth)
    }
    slices.push({i,mesh,dir,y,home,params})
   }
  }
 }
 // Attach each point to a pair of vertices of the actual section.
 // A rotation, a different garment or a pulled rim then moves both
 // the interior and exterior without independently estimating the cut.
 function attach(slice,piece){
  const {home}=slice
  const arc=piece.loop.map(p=>({angle:Math.atan2((p.z-piece.cz)/piece.rz,(p.x-piece.cx)/piece.rx),k:p.rings[0].v*3}))
  arc.sort((a,b)=>a.angle-b.angle)
  arc.unshift({angle:arc.at(-1).angle-Math.PI*2,k:arc.at(-1).k})
  arc.push({angle:arc[1].angle+Math.PI*2,k:arc[1].k})
  const lookup=slice.lookup=new Float32Array(home.length/3*4)
  for(let k=0,j=0;k<home.length;k+=3,j+=4){
   const x=home[k]/34,z=(home[k+2]-3)/31
   const angle=Math.atan2(z,x)
   let lo=0,hi=arc.length-1
   while(hi-lo>1){
    const n=(lo+hi)>>1
    if(arc[n].angle>angle)hi=n
    else lo=n
   }
   const a=arc[lo],b=arc[hi]
   lookup[j]=a.k;lookup[j+1]=b.k
   lookup[j+2]=(angle-a.angle)/Math.max(1e-7,b.angle-a.angle)
   lookup[j+3]=Math.min(.788,.753*Math.hypot(x,z))
  }
  slice.piece=piece
 }
 const blended=[new Float64Array(27),new Float64Array(27)]
 function pose(slice,piece,breath){
  const {i,mesh,dir,y,home,params}=slice,geom=mesh.geometry,attr=geom.attributes.position,P=attr.array
  const d=bodyShift(y+dir),e=d.frame.m.elements
  if(slice.piece!==piece)attach(slice,piece)
  const L=slice.lookup,k0=piece.centre*3
  bodyVector(axis,d,0,dir,0,false,y)
  const other=trunk.cuts[piece.side.index+dir]
  const retreat=Math.min(21,other?Math.abs(other.y-y)*.468:21)+.029*piece.r
  const cx=skin[k0]-retreat*axis.x,cy=skin[k0+1]-retreat*axis.y,cz=skin[k0+2]-retreat*axis.z
  // Interpolation through the wall commutes with evaluation of the
  // quadratic patch. Blend 27 coefficients once per side and layer.
  for(let side=0;side<=1;side++){
   const {deep,surface}=bodyTissue.patches[side],field=blended[side]
   for(let q=0;q<27;q++)field[q]=lerp(deep[q],surface[q],outer[i])
  }
  // Check the two material fields and the complete rim on this side.
  // Compare with the last real update so subpixel changes cannot accumulate.
  if(simulation.webBudget){
   const memo=slice.memo??={field:new Float64Array(54),rim:new Float32Array(piece.loop.length*3)}
   let same=memo.piece===piece&&memo.revision===markRevision&&
    Math.abs(memo.breath-breath)<.009&&Math.abs(memo.cx-cx)+Math.abs(memo.cy-cy)+Math.abs(memo.cz-cz)<.012&&
    Math.abs(memo.ax-axis.x)+Math.abs(memo.ay-axis.y)+Math.abs(memo.az-axis.z)<.0001&&
    Math.abs(memo.ex-e[0])+Math.abs(memo.ey-e[1])+Math.abs(memo.ez-e[2])<.0001&&
    Math.abs(memo.shift-piece.recenter)<.009
   if(same){
    let drift=0
    for(let j=0;j<54;j++)drift+=Math.abs(memo.field[j]-blended[+(j>=27)][j%27])
    same=drift<.018
   }
   if(same){
    let j=0
    for(const v of piece.loop){
     const a=v.rings[0].v*3
     if(Math.abs(skin[a]-memo.rim[j++])+Math.abs(skin[a+1]-memo.rim[j++])+Math.abs(skin[a+2]-memo.rim[j++])>.014){same=false;break}
    }
   }
   if(same){if(simulation.profile)simulation.profile.cacheCaps++;return}
   if(memo.rim.length!==piece.loop.length*3)memo.rim=new Float32Array(piece.loop.length*3)
   memo.piece=piece;memo.revision=markRevision;memo.breath=breath
   memo.cx=cx;memo.cy=cy;memo.cz=cz;memo.ax=axis.x;memo.ay=axis.y;memo.az=axis.z
   memo.ex=e[0];memo.ey=e[1];memo.ez=e[2];memo.shift=piece.recenter
   memo.field.set(blended[0]);memo.field.set(blended[1],27)
   let j=0
   for(const v of piece.loop){
    const a=v.rings[0].v*3
    memo.rim[j++]=skin[a];memo.rim[j++]=skin[a+1];memo.rim[j++]=skin[a+2]
   }
  }
  const evalPatch=bodyTissue.evalPatch
  for(let k=0,j=0,q=0;k<home.length;k+=3,j+=4,q+=6){
   const a=L[j],b=L[j+1],t=L[j+2],r=L[j+3]
   const field=blended[home[k]>=0?1:0],x=params[q],w=params[q+1],gain=params[q+2]
   const h=params[q+4]+params[q+5]*gain*evalPatch(field,9,x,w)
   const u=.39*gain*evalPatch(field,0,x,w)
   const v=.39*(gain*evalPatch(field,18,x,w)+params[q+3]*breath)-(piece.recenter||0)*(1-r)
   P[k]=lerp(cx,lerp(skin[a],skin[b],t),r)+h*axis.x+e[0]*u+e[6]*v
   P[k+1]=lerp(cy,lerp(skin[a+1],skin[b+1],t),r)+h*axis.y+e[1]*u+e[7]*v
   P[k+2]=lerp(cz,lerp(skin[a+2],skin[b+2],t),r)+h*axis.z+e[2]*u+e[8]*v
  }
  finishVisceralSkin(geom,false)
 }
 // Layer meshes use the same small deformation patch as the skin.
 // Sharing the fitted volumes keeps the study, cuts and live view in
 // register. One draw per layer, independent of the number of strokes.
 const wounds=new T.Group(),pools=[]
 wounds.visible=false;wounds.name='Chest wall · apertures';root.add(wounds)
 let field=null,lining=null
 function batch(j){
  if(pools[j])return pools[j]
  const rows=layers.map(({geometry,i})=>{
   const params={wallField:{value:field.texture},wallBand:{value:new T.Vector2()},
    wallBreath:{value:0},wallGain:{value:transfer[i]},
    wallDisp:{value:Array.from({length:18},()=>new T.Vector3())}}
   const mesh=meshFor(geometry,i,false,params)
   mesh.renderOrder=8;mesh.castShadow=false
   const m=mesh.material
   m.stencilRef=1;m.stencilFunc=T.EqualStencilFunc;m.stencilWriteMask=0
   m.emissive.setHex(0x160907)
   wounds.add(mesh)
   return {mesh,params,i}
  })
  pools.push(rows)
  return rows
 }
 function expose(patch,stencil,breath){
  wounds.visible=false
  if(lining)lining.mesh.visible=false
  if(!patch?.visible)return
  if(!s.marks.some(wallStroke)&&!(typeof actions!=='undefined'&&actions.preview.some(wallStroke)))return
  field??=wallWindow(T)
  if(!field.update(patch.geometry,!!s.detail))return
  ensure();wounds.visible=true
  lining??=makeWallReturn(T,parent)
  lining.update(patch.geometry,field,stencil)
  const blouse=!!dressFit(s.outfit).blouse
  const bounds=[112,...trunk.cuts.filter(c=>c.y>112&&c.y<176).map(c=>c.y),176]
  for(let j=0;j<bounds.length-1;j++){
   const lo=bounds[j],hi=bounds[j+1],d=bodyShift((lo+hi)*.5)
   for(const {mesh,params,i} of batch(j)){
    mesh.visible=true;mesh.material.stencilWrite=stencil
    mesh.material.userData.wallDetail.value=Number(!!s.detail)
    params.wallBreath.value=breath
    params.wallBand.value.set(lo,hi)
    for(let side=0;side<2;side++){
     const {deep,surface}=bodyTissue.patches[side]
     const disp=params.wallDisp.value
     for(let n=0;n<9;n++){
      disp[side*9+n].set(lerp(deep[n],surface[n],outer[i]),
       lerp(deep[9+n],surface[9+n],outer[i]),lerp(deep[18+n],surface[18+n],outer[i]))
     }
    }
    mesh.quaternion.identity()
    mesh.scale.set(blouse?.964:1,1,blouse?.94:1)
    placeInterior(mesh,d,314,0,blouse?3.49:0)
    mesh.position.x-=314
   }
  }
  for(let j=bounds.length-1;j<pools.length;j++)for(const {mesh} of pools[j])mesh.visible=false
 }
 // Check each *visible* intersection on the line to the candidate.
 // A screen-space or skin-only test can grab through the bank on an
 // oblique view, or select a layer carried away by a different band.
 const query=makeTriangleQuery(T),hits=[],bary=new T.Vector3()
 let row
 const filter={
  padding:0,
  pose(p){
   displace(row.i,p.x,p.y,p.z,row.params.wallBreath.value,false)
   p.x+=move.x;p.y+=move.y;p.z+=move.z
  },
  visible(hit,a,b,c,u,v,w){
   T.Triangle.getBarycoord(hit,a,b,c,bary)
   const r=row.mesh.geometry.attributes.wallRest.array
   const x=r[3*u]*bary.x+r[3*v]*bary.y+r[3*w]*bary.z
   const y=r[3*u+1]*bary.x+r[3*v+1]*bary.y+r[3*w+1]*bary.z
   const band=row.params.wallBand.value
   if(y<band.x||y>=band.y||field.read(x+314,y,1)<.26)return false
   const z=r[3*u+2]*bary.x+r[3*v+2]*bary.y+r[3*w+2]*bary.z
   const h=z-wallBed(x,y),[limit,slope,base]=wallStops[row.i]
   const ripple=.016*Math.sin(1.83*x+.88*y+1.53*Math.sin(1.56*y))
   return field.read(x+314,y)<=limit-slope*(h-base)+ripple
  }
 }
 // The same clipping planes as the visible layer shader. Build
 // lateral depth tiles lazily, only on the first physical contact.
 let tiles
 const surface={front:0,back:0,at:0,id:''}
 function barrier(x,y){
  if(!wounds.visible||x<281||x>=347||y<114||y>175||field.read(x,y,1)<.26)return
  if(!tiles){
   const center={x:0,y:0,z:0}
   tiles=organSections(layers.map(({geometry,i})=>({geometry,index:i,center})))(layers.length)
  }
  const hole=field.read(x,y),bed=wallBed(x-314,y)
  const ripple=.016*Math.sin(1.83*(x-314)+.88*y+1.53*Math.sin(1.56*y))
  surface.at=-Infinity
  for(let i=0;i<layers.length;i++){
   if(!tiles.range(i,x,y,surface))continue
   const [limit,slope,base]=wallStops[i]
   const z=bed+base+(limit+ripple-hole)/slope
   const at=surface.front<=z?surface.front:surface.back
   if(at>z||at<=surface.at)continue
   surface.at=at;surface.id='wall-'+i
  }
  if(surface.at> -Infinity)return surface
 }
 function occludes(rc,target){
  if(!wounds.visible)return false
  const distance=target.distanceTo(rc.ray.origin)
  hits.length=0
  if(lining?.mesh.visible){
   query.cast(lining.mesh,rc,hits)
   if(hits.length&&hits[0].distance<distance)return true
  }
  // A Bezier patch stays inside the convex hull of its control nodes.
  let max=0
  for(let i=0;i<2;i++)for(const n of bodyTissue.patches[i].nodes)max=Math.max(max,n.disp.lengthSq())
  const pad=Math.sqrt(max)
  for(const rows of pools)for(const item of rows){
   if(!item.mesh.visible)continue
   row=item
   filter.padding=pad*transfer[item.i]+Math.abs(item.params.wallBreath.value)
   hits.length=0
   query.cast(item.mesh,rc,hits,filter)
   if(hits.length&&hits[0].distance<distance)return true
  }
  return false
 }
 function update(focus,breath,patch=null,stencil=false){
  expose(focus?null:patch,stencil,breath)
  display.visible=!!focus?.wall
  if(display.visible){ensure();preview(focus,breath)}
  const y=trunk.cuts[0]?.y
  cutaway.visible=!focus&&!!s.detail&&y<168
  if(!cutaway.visible){
   if(signature&&(!s.detail||!(y<168)))clear()
   return
  }
  ensure()
  if(signature!==String(y))trim(y)
  for(const slice of slices){
   const piece=sections.pieces.find(p=>p.cavity&&p.side.y===y&&p.side.free===(slice.dir===1))
   slice.mesh.visible=!!piece
   if(piece)pose(slice,piece,breath)
  }
 }
 return {update,display,cutaway,wounds,occludes,barrier,get lining(){return lining?.mesh},get field(){return field},get layers(){return layers},get slices(){return slices}}
}

// Shading follows the material, even on the independently moving sections.
function wallFinish(T,mesh,i,study,aperture){
 const g=mesh.geometry,m=mesh.material
 if(!g.attributes.wallRest)g.setAttribute('wallRest',g.attributes.position.clone())
 m.defines={WALL_LAYER:i}
 if(aperture)m.defines.WALL_WINDOW=1
 if(study&&i===1){
  m.transparent=true;m.opacity=.49;m.depthWrite=false;m.side=T.FrontSide
  mesh.castShadow=false
 }
 m.extensions={derivatives:true}
 const detail=m.userData.wallDetail={value:1}
 const muted={value:new T.Color(wallMuted[i])}
 m.onBeforeCompile=shader=>{
  if(aperture)Object.assign(shader.uniforms,aperture)
  shader.uniforms.wallDetail=detail
  shader.uniforms.wallMuted=muted
  shader.vertexShader=(aperture?wallWindowVertex:'')+'attribute vec3 wallRest;varying vec3 wallLocal;\n'+shader.vertexShader.replace(
   '#include <begin_vertex>','#include <begin_vertex>\n wallLocal=wallRest;'+(aperture?'transformed+=localShift(wallRest);':''))
  shader.fragmentShader=tissueCells+wallFinishShader+(aperture?wallWindowFragment:'')+shader.fragmentShader
   .replace('#include <color_fragment>','#include <color_fragment>\n wallPigment(diffuseColor.rgb);'+(aperture?'wallAperture(wallLocal,diffuseColor.rgb);':''))
   .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n normal=wallBump(-vViewPosition,normal);')
 }
}
const wallFinishShader=`
varying vec3 wallLocal;
uniform float wallDetail;
uniform vec3 wallMuted;
float inset=0.;
void wallPigment(inout vec3 rgb){
 if(wallDetail<.5){rgb=wallMuted;return;}
 vec3 f=wallLocal;
 vec2 p=vec2(abs(f.x)+.13*f.z,f.y+.217*f.z);
 float d=length(fwidth(p));
 float fleck=sin(f.z*4.82+sin(p.y*2.43))*cos(p.x*3.71+f.z);
 #if WALL_LAYER == 0
  float a=atan(f.y-135.6,36.8-abs(f.x));
  float arc=76.*a+.061*f.y+.21*sin(f.x*.81);
  float bundle=cos(arc)*.59+cos(arc*1.72+2.)*.33;
  float fine=sin(3.4*arc+.82*fleck)*.18;
  float tendon=smoothstep(23.,34.,abs(f.x))*(.66+.25*bundle);
  rgb*=.84+.235*bundle+.311*fine;
  rgb=mix(rgb,vec3(.91,.656,.46),tendon);
  inset=(.092*bundle+.044*fine)*(1.-.68*tendon);
 #elif WALL_LAYER == 1
  float warp=sin(f.x*.54+.21*f.z);
  float fibre=.36*cos(f.y*3.18+f.x*2.3+warp)+.32*sin(f.x*4.2-f.y*.83+f.z);
  rgb*=.94+.22*fibre;
  inset=.049*fibre;
 #elif WALL_LAYER == 2
  vec2 cell=cellsAt(p*1.41+.045*fleck);
  float relief=1.-smoothstep(.05,.68,cell.x);
  rgb*=.89+.174*relief+.057*fleck;
  inset=.086*relief;
 #else
  // Discontinuous septa in a gently warped field. Use two spatial
  // scales so adjacent pieces do not read as a repeating tiled mesh.
  float warp=sin(p.x*.74+.87*sin(p.y*.54)-f.z*.4);
  float fold=cos(p.y*.96+p.x*.38+warp*.7);
  vec2 q=vec2(.64*p.x+.124*p.y,.54*p.y-.092*p.x)+vec2(.3*fold,.32*warp);
  vec2 cell=cellsAt(q+.052*fleck);
  float lobe=1.-smoothstep(.024,.75,cell.x);
  float soft=1.-smoothstep(.09,.67,d);
  float ridge=(1.-smoothstep(.006,.209,cell.y-cell.x))*soft;
  float flecks=.5+.26*warp+.17*fold+.07*fleck;
  float strand=1.-smoothstep(.02,.175,abs(sin(.92*p.y-.47*p.x+warp+.64*fold)));
  rgb*=vec3(.94,.8,.84)*(.84+.17*lobe+.082*flecks+.029*fleck);
  rgb=mix(rgb,vec3(.82,.314,.16),.27*flecks*flecks);
  rgb=mix(rgb,vec3(.98,.711,.48),(.11+.27*flecks)*ridge+.098*strand*soft);
  inset=.134*lobe+.055*fold+.03*warp-.021*ridge+.011*fleck;
 #endif
 inset*=1.-smoothstep(.29,.91,d);
}
vec3 wallBump(vec3 v,vec3 N){
 vec3 dp=dFdx(v),dq=dFdy(v),p=cross(dq,N),q=cross(N,dp);
 float det=dot(dp,p);
 vec3 b=dFdx(inset)*p+dFdy(inset)*q;
 return normalize(N-sign(det)*b/max(abs(det),.00000001));
}
`

const wallWindowVertex=`
uniform vec3 wallDisp[18];
uniform float wallGain,wallBreath;
vec3 localShift(vec3 p){
 float u=clamp(.5+(abs(p.x)-18.25)/29.,0.,1.);
 float v=clamp(.5+(p.y-150.9)/31.,0.,1.);
 int i=p.x<0.?0:9;
 vec3 a=wallDisp[i]+u*(wallDisp[i+1]+u*wallDisp[i+2]);
 vec3 b=wallDisp[i+3]+u*(wallDisp[i+4]+u*wallDisp[i+5]);
 vec3 c=wallDisp[i+6]+u*(wallDisp[i+7]+u*wallDisp[i+8]);
 float w=wallGain*smoothstep(1.,11.,abs(p.x))*smoothstep(124.,143.,p.y);
 return w*(a+v*(b+v*c))+vec3(0.,0.,wallBreath*(.61+.017*(p.z-19.)));
}
`
const wallStops=[[.881,.024,1],[.681,.026,2],[.536,.017,6],[.253,.013,10]]
const wallWindowFragment=`
uniform sampler2D wallField;
uniform vec2 wallBand;
void wallAperture(vec3 p,inout vec3 tint){
 if(p.y<wallBand.x||p.y>=wallBand.y)discard;
 vec2 tc=(vec2(p.x+36.,p.y-112.)*4.+.5)/vec2(288.,256.);
 vec3 hole=texture2D(wallField,tc).rgb;
 if(hole.g<.26)discard;
 float ripple=.016*sin(1.83*p.x+.88*p.y+1.53*sin(1.56*p.y));
 float bed=21.23-.01075*p.x*p.x-.0094*(p.y-146.)*(p.y-146.);
 float h=p.z-bed;
 // Taper the opening from the subcutaneous compartment to the fascia
 // and muscle. Deep wide centres keep a line of sight to the rib mesh.
 ${wallStops.map(([limit,slope,base],i)=>`#if WALL_LAYER == ${i}
  float stop=${limit}-${slope}*(h-${base}.);
 #endif`).join('\n ')}
 float edge=stop+ripple-hole.r;
 if(edge<0.)discard;
 float rim=1.-smoothstep(.0,.068,edge);
 float shade=smoothstep(.39,.852,hole.b);
 tint*=.94+.077*rim+.029*sin(2.84*p.y+2.13*p.x);
 tint*=mix(vec3(1.),mix(vec3(.58),vec3(.64,.45,.39),wallDetail),shade);
}
`
