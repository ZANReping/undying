// All dimensions in this file are measured in the neutral projection of
// 123.glb. The seam, posed skin and both arches share one local frame.
const lipSmooth=(a,b,x)=>{const u=clamp((x-a)/(b-a),0,1);return u*u*(3-2*u)}
function lipWidth(g,t,c,blank=0){return 4.41+.72*t+.53*g+1.085*c-.46*blank}
function lipSection(out,x,g,t,b,c,bias=0,blank=0,pin=null){
 const width=lipWidth(g,t,c,blank),u=(x-.57)/width,d=1/width
 const arc=Math.max(0,1-u*u),v=arc**.68
 const dv=-1.36*u*d*v/Math.max(.024,arc)
 const bend=(-.98+t*1.58+g*.51+1.23*blank)*(1-c)-.016*c
 const seam=84.55+bend*u*u+b*u*.43-.202*c+bias*v
 const slope=d*(2*bend*u+b*.43)+bias*dv,lobe=4.25*u,sn=Math.sin(lobe)
 const upper=g*(2.29+.113*sn*sn)
 const spread=d*.113*g*4.25*Math.sin(lobe*2)
 // Retract the commissures while the central lips stay pressed
 // against the front teeth. An eighth-order arc rounds both ends.
 // While hauling a limb, expression tension changes continuously
 // even with a relaxed jaw. The commissure terms are then both zero.
 let pinch=0,dp=0
 if(c){
  const u2=u*u,u4=u2*u2,span=Math.sqrt(Math.max(0,1-u4*u4))
  const rim=.957+1.37*u2+.096*Math.sin(3.14*u)**2
  const dr=d*(2.74*u+.30144*Math.sin(6.28*u))
  pinch=c*span*rim
  if(span>0)dp=c*(dr*span-4*d*u4*u2*u*rim/Math.max(.193,span))
 }
 out.upper=seam-upper*v-1.03*pinch
 out.lower=seam+g*3.98*v+.873*pinch
 out.du=slope-dv*upper-spread*v-1.03*dp
 out.dl=slope+g*3.98*dv+.873*dp
 if(pin?.y){
  const dX=u-pin.x,e=Math.exp(-5.3*dX*dX)
  const n=pin.y*(1.26*e-.623)
  const deriv=n*dv-13.356*pin.y*e*d*dX*v
  if(pin.y<0){out.upper+=n*v;out.du+=deriv}
  else{out.lower+=n*v;out.dl+=deriv}
 }
 out.arc=v;out.dv=dv;out.u=u
}
function setLipSurface(face,lips,src){
 const g=face.open,t=face.tension,b=face.lip,c=face.bite
 const {surfaceNormals:N,relief}=face
 const band={},v0=.10+.34*g+.116*c,reach=.39+1.04*g+.423*c
 const roll=.20+.13*g+.024*c,pressure=.29+3.72*g+1.56*c*(1+.494*(1-c))
 const width=lipWidth(g,t,c,face.blank)
 const pin=face.lipPin,load=lipSmooth(.0,.44,Math.abs(pin.y))
 const held=face.pincer?.zone==='mouth'?face.pincer:null
 for(const {i,j,w} of lips){
  const k=i*3,x=src[j],y=src[j+1]
  face.pull[2*i]=0
  let dx=0,dy=0,z=0
  if(Math.abs(x-.57)<1.28*width&&Math.abs(y-84.55)<6.2){
   lipSection(band,x,g,t,b,c,face.bias,face.blank,pin)
   const {upper,lower,du,dl,arc,dv,u}=band
   const h=y-upper,r=lower-y,delta=h-r
   // Rounded fold, with a differentiable hand-off at the lip seal.
   const len=Math.sqrt(delta*delta+.014),q=.5-.5*delta/len
   let d=.5*(h+r-len),ddx=(1-q)*dl-q*du,ddy=2*q-1
   if(c>0){
    // Use the distance to the side wall as the lips converge. The
    // very steep dy/dx at a rounded commissure must not carve a spike.
    const side=width-Math.abs(x-.57)+.083
    const sq=d-side,norm=Math.sqrt(sq*sq+.076)
    const w=.5*c*(1+sq/norm)
    d-=.5*c*(sq+norm)
    ddx=lerp(lerp(ddx,clamp(ddx,-1.24,1.24),lipSmooth(.13,.42,c)),-Math.sign(u),w)
    ddy*=1-w
   }
   const crest=(d+.392)/.547,rim=roll*Math.exp(-crest*crest)
   const slope=-2/.547*crest*rim
   const v=clamp((d+v0)/reach,0,1),valley=v*v*(3-2*v)
   const valleyD=6*v*(1-v)/reach
   const arcWeight=.71*(1-.774*c)
   const pocket=pressure*(1-arcWeight*(1-arc))
   const red=lipSmooth(1.27,.89,Math.abs(u))
   const fade=clamp((1.27-Math.abs(u))/.38,0,1)
   const fadeD=-Math.sign(u)*6*fade*(1-fade)/(.38*width)
   // Keep the wall of the everted lip rounded at the opening, then
   // descend into the cavity without a sharp folded-back polygon.
   const cut=lerp(1,.41,load)
   const profile=rim-valley*pocket*cut
   const ds=(slope-valleyD*pocket*cut)*red
   dx=ddx*ds+fadeD*profile-red*valley*pressure*arcWeight*dv*cut
   dy=ddy*ds
   z=red*profile
   if(held){
    const along=u-pin.x,away=(held.upper?h:r)+.35
    const spatial=Math.exp(-4.96*along*along-.42*away*away)*red
    const local=spatial*arc
    face.pull[2*i]=pin.z*w*local
    const high=local*(.49*load+Math.max(-.177,pin.w))
    z+=high
    dx-=high*9.92*along/width
    dy-=high*.84*away*(held.upper?1:-1)
   }
   const hit=face.contacts.oral
   if(hit.w>0){
    const X=x-hit.x,Y=y-hit.y,R=X*X+Y*Y,axis=face.contacts.axes[2]
    const v=Y*axis.x-X*axis.y
    const sharp=hit.z===0||hit.z===7
    const pinch=sharp?.49*Math.exp(-v*v/.39):hit.z===4||hit.z===6?.59*Math.exp(-R/1.36):0
    const dent=(hit.z===2?.437:.288)*Math.exp(-((d+.34)**2)/1.52)-pinch
    const amount=hit.w*red*Math.exp(-R/9)
    z+=dent*amount
    dx-=.222*X*dent*amount;dy-=.222*Y*dent*amount
   }
  }
  relief[i]=z*w
  N[k]=(x-.55)*.039-dx
  N[k+1]=.57+(y-84)*.038-dy
  N[k+2]=1
 }
}

// A thin returned edge between an aperture and its interior. Same
// tessellation throughout a gesture, including when looking sideways.
// Atlas-space seams share vertices, also at the corners of the mouth.
function marginSheet(T,parent,name,U,V,loop=false){
 const geo=new T.BufferGeometry(),tri=[]
 const position=new T.BufferAttribute(new Float32Array(3*U*V),3).setUsage(T.DynamicDrawUsage)
 const color=new T.BufferAttribute(new Float32Array(position.array.length),3).setUsage(T.DynamicDrawUsage)
 geo.setAttribute('position',position);geo.setAttribute('color',color)
 for(let i=0;i<U-(loop?0:1);i++)for(let j=1;j<V;j++){
  const a=i*V+j,b=(i+1)%U*V+j
  tri.push(a-1,b-1,a,a,b-1,b)
 }
 geo.setIndex(tri)
 const mat=new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,specular:0x392222,
  shininess:63,emissive:0x150607})
 const mesh=new T.Mesh(geo,mat)
 mesh.name=name;mesh.raycast=()=>{};mesh.visible=false;mesh.frustumCulled=false
 parent.add(mesh)
 function update(){
  updateSurfaceNormals(geo)
  position.needsUpdate=color.needsUpdate=true
  mesh.visible=true
 }
 return {mesh,position,color,update}
}
function makeMouthLining(T,skull,face,crowns){
 const U=88,V=9
 const lip=marginSheet(T,skull,'唇内侧',U,V,true)
 const gum=marginSheet(T,skull,'牙龈',U,V)
 const neutral=new T.Color(),rows=Array.from({length:V},()=>new T.Color())
 const pigment=new T.Color(),coverage=new Float32Array(V)
 const emission=lip.mesh.material.emissive.clone()
 const band={},p=new T.Vector3()
 let revision=-1,reach=1,feather=0
 function setSkin(gain,dye,amount,edge){
  // Match the outer roll to the shader and fade back to untinted mucosa
  // in depth. A colour change can occur while the jaw is completely still.
  pigment.copy(dye)
  reach=edge[0];feather=edge[2]
  for(let j=0;j<V;j++){
   const depth=j/(V-1)
   rows[j].copy(gain).lerp(neutral,lipSmooth(.2,.94,depth))
   coverage[j]=amount*(1-lipSmooth(0,.38,depth))
  }
  lip.mesh.material.emissive.copy(emission).multiply(gain)
  revision=-1
 }
 function pose(inside){
  const g=face.open,jaw=face.jaw,pin=face.lipPin,b=face.lip,c=face.bite,t=face.tension
  const engaged=!inside&&g>.174&&c<.43&&Math.abs(pin.y)>.039
  lip.mesh.visible=gum.mesh.visible=engaged
  if(!engaged||revision===face.mouthRevision)return
  revision=face.mouthRevision
  const width=lipWidth(g,t,c,face.blank)
  for(let i=0;i<U;i++){
   const angle=i*(2*Math.PI/U),cs=Math.cos(angle),sn=Math.sin(angle)
   const x=.57+width*.956*cs
   const painted=1-lipSmooth(.82-.39*feather,1,Math.abs(.956*cs)/reach)
   lipSection(band,x,g,t,b,c,face.bias,face.blank,pin)
   const center=.5*(band.upper+band.lower)
   const y=center+clamp(sn/.31,-1,1)*(.5*(band.lower-band.upper)+.08)
   if(!face.margin(p,x,y))p.set(.956*x,.955*(y-52),.935*(31.1-.62*(y-84.55)-.053*(x-.57)**2))
   // Meet the front of the fitted vestibule at the far end. A smooth
   // inward roll preserves the thickness of the visible mucosa.
   const x1=6.1*cs,rise=4.12*sn,z1=26.82-.622*rise-.053*x1*x1
   for(let j=0;j<V;j++){
    const k=i*V+j,v=j/(V-1),w=lipSmooth(.26,1,v)
    const roll=Math.sin(Math.PI*Math.min(1,v*1.42))
    const x2=lerp(p.x,.57+x1,w)-cs*.32*roll
    const y2=lerp(p.y,31.3+rise+.72*jaw,w)-sn*.42*roll
    const z2=lerp(p.z-.12,z1-.16,v**1.32)+.11*roll
    lip.position.setXYZ(k,x2,y2,z2)
    const shade=(1-.76*v)*(.89+.06*sn+.043*Math.cos(35*angle+3*v))
    const tint=rows[j],amount=coverage[j]*painted,bare=shade*(1-amount),coat=shade*amount*(.4+.15*roll)
    lip.color.setXYZ(k,(.44+.082*roll)*bare*tint.r+coat*pigment.r,
     (.091+.024*roll)*bare*tint.g+coat*pigment.g,(.116+.033*roll)*bare*tint.b+coat*pigment.b)
   }
  }
  // Scallops follow the individual necks instead of a horizontal strip.
  // Only the exposed arch needs a gingival return.
  const lower=pin.y>0
  for(let i=0;i<U;i++){
   const x=10.89*(i/(U-1)-.5),s=x/5.6
   let nearest=2
   for(const arch of crowns)if(arch.lower===lower)
    nearest=Math.min(nearest,Math.abs(x-arch.center)/arch.width)
   const start=(lower?2.16:2.51)-.43*s*s-.49*lipSmooth(.07,.51,nearest)
   const edge=84.68-.215*s*s+.037*b*s-.073*c
   for(let j=0;j<V;j++){
    const v=j/(V-1),k=i*V+j,ridge=Math.exp(-((v-.17)**2)/.041)
    const y=edge+(lower?1:-1)*lerp(start,5.53,v)+(lower?-.065+jaw*3.49+(.014+.09*jaw)*s*s:-.94*jaw)
    const r=y-84.55,lift=lipSmooth(78,94,y)*jaw
    const z=31.10-.65*r-.053*x*x-.017*r*r-(lower?.64:.496)-.378*s*s-.32*jaw-.18*(1-c)*(1-jaw)
    gum.position.setXYZ(k,(x+.57)*.956,(y-52)*.955+lift*1.88,
     (z-.17+.27*ridge-.39*v-.071*nearest)*.935-lift*.86)
    const shade=(.83+.18*ridge-.24*s*s)*(1-.36*v)
    gum.color.setXYZ(k,.43*shade,.087*shade,.109*shade)
   }
  }
  lip.update();gum.update()
 }
 return {lip,gum,pose,setSkin}
}

// A small dental arch sits behind the welded lips. Upper and lower
// incisors have different widths, the canines turn towards the rear.
// The surface occludes the crowns geometrically, also in profile.
function makeMouth(T,skull,face){
 const vestibule=makeVestibule(T,skull,face)
 const shell=new T.BufferGeometry(),data=[],indices=[]
 const rings=20
 const radial=(x,p)=>Math.sign(x)*Math.pow(Math.abs(x),p)
 const profiles=[
  [0,.936,.786],[.012,.984,.906],[.046,.997,.966],[.20,1,1],
  [.57,.994,1.104],[.81,.955,1.04],[1,.7,.83]
 ]
 const crowns=[]
 for(const lower of [false,true])for(const side of [-1,1]){
  const widths=lower?[1.36,1.43,1.54,1.77]:[1.89,1.57,1.42,1.30]
  let x=.003
  for(const [n,width] of widths.entries()){
   const first=data.length,center=side*(x+width*.5),point=n===2
   const length=(lower?2.75:3.07)-n*.15
   crowns.push({first,lower,side,center,width})
   x+=width
   for(const [j,[h,sx,sz]] of profiles.entries()){
    for(let k=0;k<rings;k++){
     const angle=k*(2*Math.PI/rings)
     const u=radial(Math.cos(angle),.392),v=radial(Math.sin(angle),.39)
     const rx=u*sx*(point?.93+.07*Math.min(1,h*5):1)
     const px=center+rx*(width*.499)
     const wave=.008*Math.cos(rx*7.6)*Math.exp(-h*10)
     const dy=(lower?1:-1)*(h*length+.035*rx*rx+wave+
      (point?.071*rx*rx-.048:n===1?.03:0))
     const depth=(1-sz*v)*(.37+.036*n)+.01*rx*rx+.009*Math.sin(rx*6.4)
     data.push({lower,x:px,y:dy,depth,h,v})
     if(!j)continue
     const a=first+(j-1)*rings+k,b=first+(j-1)*rings+(k+1)%rings,c=a+rings,d=b+rings
     if(lower)indices.push(a,c,b,b,c,d)
     else indices.push(a,b,c,b,d,c)
    }
   }
   // Close the incisal edge and the root of each crown.
   const end=first+(profiles.length-1)*rings
   for(let i=1;i<rings-1;i++){
    if(lower)indices.push(first,first+i,first+i+1,end,end+i+1,end+i)
    else indices.push(first,first+i+1,first+i,end,end+i,end+i+1)
   }
  }
 }
 // The rear enamel bridges are recessed. Only the minute interproximal
 // spaces see them, preventing black cracks at subpixel resolution.
 for(const lower of [false,true]){
  const steps=50,layers=[0,.043,.225,.5,1]
  for(let j=0;j<layers.length;j++)for(let i=0;i<=steps;i++){
   const h=layers[j],x=12.11*(i/steps-.5)
   data.push({x,y:(lower?1:-1)*(.006+2.57*h),h,lower,v:1,depth:.133,back:true})
   if(!i||!j)continue
   const d=data.length-1,b=d-steps-1
   if(lower)indices.push(b-1,b,d-1,d-1,b,d)
   else indices.push(b-1,d-1,b,d-1,d,b)
  }
 }
 const pos=new Float32Array(data.length*3),pigment=new Float32Array(data.length*3)
 const attr=(name,array)=>shell.setAttribute(name,new T.BufferAttribute(array,3).setUsage(T.DynamicDrawUsage))
 attr('position',pos);attr('color',pigment)
 attr('normal',new Float32Array(pos.length));shell.setIndex(indices)
 const enamel=new T.MeshPhongMaterial({color:0xf1f5ff,vertexColors:true,shininess:51,
  specular:0x211915,side:T.DoubleSide,emissive:0x383137})
 const mesh=new T.Mesh(shell,enamel)
 mesh.name='Dental arches';mesh.frustumCulled=false;mesh.visible=false
 mesh.receiveShadow=true;skull.add(mesh)
 const band={},lining=makeMouthLining(T,skull,face,crowns)
 let last=''
 function pose(inside){
  vestibule.pose(inside);lining.pose(inside)
  const {open:g,bite:c,tension:t,lip:b,jaw}=face
  mesh.visible=!inside&&(g>.10||c>.145)
  if(!mesh.visible)return
  const key=[g,t,b,c,face.bias,jaw,face.mouthRevision,face.blank,face.contacts.revision].join('/')
  if(key===last)return
  last=key
  for(let i=0;i<data.length;i++){
   const d=data[i],k=3*i,x=d.x
   const lower=d.lower
   lipSection(band,x+.57,g,t,b,c,face.bias,face.blank,face.lipPin)
   const s=x/5.6
   const edge=84.68-.215*s*s+.037*b*s-.073*c
   const y=edge+d.y+(lower?-.065+jaw*3.49+(.014+.09*jaw)*s*s:-.94*jaw)
   const r=y-84.55
   // Quadratic fit to the central portion of the undisturbed face.
   // The lower arch is set behind the upper incisors, not flush to it.
   const z=31.10-.65*r-.053*x*x-.017*r*r
    -d.depth-(lower?.64:.496)-.378*s*s-.32*jaw-.18*(1-c)*(1-jaw)
   const lift=lipSmooth(78,94,y)*jaw
   pos[k]=(x+.57)*.956
   pos[k+1]=(y-52)*.955+lift*1.88
   pos[k+2]=z*.935-lift*.86
   // Approximate visibility to the area lights through both moving
   // margins. The root is warmer, the cutting edge is lightly translucent.
   const reach=Math.min(y-band.upper,band.lower-y)
   const lit=.59+.41*lipSmooth(-.085,.61,reach)
   const contact=1-(.111+.68*s*s)*Math.exp(-39*d.h)
   const falloff=lit*(1-.32*s*s)*(lower?.94:1)*(d.back?.936:.976+.024*Math.max(0,d.v))*contact
   pigment[k]=falloff*.99
   pigment[k+1]=falloff*(.967-.139*d.h)
   pigment[k+2]=falloff*(1.035-.172*d.h)
   // Affect only the crowns inside the contact area. Smooth pressure
   // changes the tint. Deeper contacts leave a local bevel at the edge.
   const hit=face.contacts.oral
   if(hit.w>0){
    const X=x+.57-hit.x,Y=y-hit.y
    const force=hit.w*Math.exp(-(X*X+Y*Y)/3.41)
    const impact=hit.z===2||hit.z===4||hit.z>=6
    const chip=impact?force*lipSmooth(.29,.94,hit.w)*Math.exp(-6*d.h):0
    const bevel=.48*chip*(.83+.17*Math.sin(9.41*x+.6*lower))
    pos[k+1]+=(lower?1:-1)*bevel
    pos[k+2]-=.87*bevel
    const stain=force*(hit.z===5?.79:impact?.52:.23)
    pigment[k]*=1-.59*stain
    pigment[k+1]*=1-.92*stain
    pigment[k+2]*=1-.86*stain
   }
  }
  shell.attributes.position.needsUpdate=shell.attributes.color.needsUpdate=true
  updateSurfaceNormals(shell)
  // Diffuse bounce at a contact should not read as a hole to the
  // back of the mouth. Retain the actual boundaries and silhouette.
  const N=shell.attributes.normal
  for(let i=0;i<data.length;i++){
   const d=data[i]
   if(d.v<=0)continue
   const q=d.back?.844:.62+.18*d.v
   const x=lerp(N.getX(i),.093*d.x,q),y=lerp(N.getY(i),.57,q)
   const z=lerp(N.getZ(i),.88,q),r=1/Math.sqrt(x*x+y*y+z*z)
   N.setXYZ(i,x*r,y*r,z*r)
  }
 }
 const barrier=makeOralBarrier(T,mesh,vestibule)
 return {mesh,crowns,pose,vestibule,lining,barrier}
}

// Project in the skull frame. Static meshes are indexed once. The dental
// arch changes Y and Z with each expression, but preserves every X, so it
// only needs a column index. No acceleration structure for head motion.
const oralPitch=.16
function makeOralBarrier(T,enamel,vestibule){
 const V=T.Vector3,ray=new T.Ray(),A=new V(),B=new V(),C=new V(),pt=new V()
 const cos=1/Math.sqrt(1+oralPitch*oralPitch),sin=oralPitch*cos
 const W=48,H=52
 const column=x=>Math.floor((x+12)*2),row=(y,z)=>Math.floor((y-oralPitch*z-14)*2)
 function index(mesh,id,dynamic=false){
  const g=mesh.geometry,P=g.attributes.position,F=g.index.array,bins=new Array(W*(dynamic?1:H))
  // The tongue rolls by at most .019 radians. In its own frame the ray
  // drifts by <.061 laterally and <.001 vertically over the entire lumen.
  const pad=mesh===vestibule.tongue?.08:0
  for(let j=0;j<F.length;j+=3){
   A.fromBufferAttribute(P,F[j]);B.fromBufferAttribute(P,F[j+1]);C.fromBufferAttribute(P,F[j+2])
   const lo=Math.max(0,column(Math.min(A.x,B.x,C.x)-pad)),hi=Math.min(W-1,column(Math.max(A.x,B.x,C.x)+pad))
   let top=0,bottom=0
   if(!dynamic){
    const a=A.y-oralPitch*A.z,b=B.y-oralPitch*B.z,c=C.y-oralPitch*C.z
    top=Math.max(0,row(Math.min(a,b,c)-pad,0));bottom=Math.min(H-1,row(Math.max(a,b,c)+pad,0))
   }
   for(let y=top;y<=bottom;y++)for(let x=lo;x<=hi;x++)(bins[y*W+x]??=[]).push(j)
  }
  return {mesh,id,P,F,bins,dynamic}
 }
 let planes
 return function barrier(x,y,o,p){
  planes??=[index(enamel,'teeth',true),index(vestibule.tongue,'tongue'),index(vestibule.cavity,null)]
  let stop=p.depth
  for(const t of planes){
   const {mesh,id,P,F,bins,dynamic}=t
   if(!mesh.visible)continue
   const u=Math.cos(mesh.rotation.z),v=Math.sin(mesh.rotation.z)
   // A clenched incisor may sit slightly in front of the lip midpoint.
   const front=dynamic?4:0
   const a=o.x+x-mesh.position.x,b=o.y+y*cos+front*sin-mesh.position.y,c=o.z-y*sin+front*cos-mesh.position.z
   const start=ray.origin.set(u*a+v*b,u*b-v*a,c)
   ray.direction.set(-v*sin,-u*sin,-cos)
   const col=column(start.x),line=dynamic?0:row(start.y,start.z)
   if(col<0||col>=W||line<0||line>=H)continue
   const hits=bins[line*W+col]
   if(!hits)continue
   for(let k=0;k<hits.length;k++){
    const j=hits[k]
    A.fromBufferAttribute(P,F[j]);B.fromBufferAttribute(P,F[j+1]);C.fromBufferAttribute(P,F[j+2])
    if(!ray.intersectTriangle(A,B,C,false,pt))continue
    const d=(start.z-pt.z)/cos-front
    if(d<stop){stop=d;p.contact=id}
   }
   if(stop<=0)break
  }
  return stop
 }
}
