// Local coordinates of the fitted head, +Y towards the chin. The ward
// and the inspection camera use exactly the same parameterised layers.
// Each layer has one indexed batch. Nothing is built on the loading path.
const vaultY=42.8
const cranialLip=vaultY-60
function neuroKit(T,editable=false,sectionable=false,fit=null){
 const V=T.Vector3,vec=(x,y,z)=>new V(x,y,z)
 const {sin,cos,PI}=Math,tau=2*PI,tones=new Map()
 let points=[],colors=[],index=[],join=[],blocks=[]
 function rgb(hex){
  if(typeof hex!=='number')return hex
  if(!tones.has(hex))tones.set(hex,new T.Color(hex))
  return tones.get(hex)
 }
 function grid(n,m,base,fn,periodic=true,closed=false){
  const start=points.length/3,step=n+1
  const col=rgb(base)
  if(sectionable)blocks.push({start,n,m,solid:periodic&&!closed,first:index.length,end:index.length+6*n*m})
  for(let j=0;j<=m;j++){
   for(let i=0;i<=n;i++){
    const [x,y,z,light=1,tint]=fn(i/n,j/m)
    const c=tint==null?col:rgb(tint)
    const k=points.length/3
    points.push(x,y,z);colors.push(c.r*light,c.g*light,c.b*light)
    if(i&&j)index.push(k-step-1,k-1,k,k-step-1,k,k-step)
    if(periodic&&i===n)join.push([k-n,k])
    if(closed&&j===m)join.push([start+i,k])
   }
  }
 }
 function ball(tint,x,y,z,rx,ry,rz,shape,n=28,m=20){
  grid(n,m,tint,(u,v)=>{
   const a=tau*u,b=PI*v
   const l=cos(a)*sin(b),h=-cos(b),d=sin(a)*sin(b)
   return shape?shape(l,h,d,u,v):[x+rx*l,y+ry*h,z+rz*d,1-.072*h]
  })
 }
 function tube(tint,pts,radius,n=20,m=8,taper=1){
  const line=new T.CatmullRomCurve3(pts.map(p=>vec(...p)))
  const frames=line.computeFrenetFrames(n,false)
  const arr=line.getSpacedPoints(n)
  grid(m,n,tint,(u,v)=>{
   const i=Math.round(v*n),p=arr[i],a=frames.normals[i],b=frames.binormals[i]
   const r=(typeof radius==='function'?radius(v):radius)*lerp(1,taper,v)
   const f=r*cos(tau*u),g=r*sin(tau*u)
   return [p.x+f*a.x+g*b.x,p.y+f*a.y+g*b.y,p.z+f*a.z+g*b.z,.95+.05*cos(tau*u)]
  })
 }
 // Hollow structures share their outer surface, lining and annular end
 // walls. Intersecting them as a single shell keeps the passage open.
 function shell(count){
  if(!sectionable)return
  const parts=blocks.splice(-count)
  blocks.push({first:parts[0].first,end:parts.at(-1).end})
 }
 function mesh(name,gloss=23,highlight=0x151117){
  if(fit)fit(points)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setIndex(index);g.computeVertexNormals()
  const a=g.attributes.normal,axis=vec(),b=vec()
  for(const [i,j] of join){
   axis.fromBufferAttribute(a,i).add(b.fromBufferAttribute(a,j)).normalize()
   a.setXYZ(i,axis.x,axis.y,axis.z);a.setXYZ(j,axis.x,axis.y,axis.z)
  }
  g.computeBoundingBox();g.computeBoundingSphere()
  if(editable)g.userData.stitches=join
  if(sectionable){g.userData.blocks=blocks;blocks=[]}
  const material=new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,
    specular:highlight,shininess:gloss})
  const o=new T.Mesh(g,material)
  o.name=name;o.castShadow=false;o.receiveShadow=true
  points=[];index=[];colors=[];join=[]
  return o
 }
 return {grid,ball,tube,mesh,vec,rgb,shell}
}
// The cap and the cavity share this profile. The lower edge recedes
// at the orbits. Its front is a brow, not a solid wall behind the eyes.
function vaultRadius(y){
 const s=Math.sqrt(Math.max(0,1-((y+10.4)/30.7)**2))
 return [30.7*s,33*s]
}
function makeNeuroModel(T,study=false,tableFit=null,register=null){
 const root=new T.Group(),layers={},kit=neuroKit(T,!study,study,register)
 const {grid,ball,tube,mesh,vec,rgb}=kit,{PI,sin,cos,abs,sqrt,exp,pow}=Math,tau=2*PI
 root.name='头部结构'
 const bone=0xe6d3ad,ivory=0xffefcc,shadow=0xb19878,mucosa=0xb05c67
 const nerve=0xf3cb85,venous=0x6a597c,artery=0x99394b
 function batch(key,title,gloss,spec){
  const o=mesh(title,gloss,spec)
  o.userData.region=key;layers[key]=o;root.add(o)
  if(study)o.raycast=()=>{}
  return o
 }
 function vault(upper){
  const [rx,rz]=vaultRadius(cranialLip)
  const fit=tableFit&&!upper?tableFit:(y,a,f)=>f
  const voids=(x,z)=>.88+.066*sin(3.9*x+sin(4*z))+.054*sin(z*4.83+x*1.8)
  for(const inside of [false,true]){
   grid(112,upper?22:32,inside?shadow:bone,(u,v)=>{
    const a=u*tau,c=cos(a),s=sin(a)
    const rim=1.5+13.7*footSoft(.74,-.43,s)+1.1*cos(3*a)
    const y=upper?lerp(-41.1,cranialLip,v*v):lerp(cranialLip,rim,v)
    const [w,d]=vaultRadius(y)
    const scale=fit(y,a,inside?.907:1)
    const x=w*c*scale,z=d*s*scale-3
    const wave=sin(y*3.3+sin(1.78*z)*2)
    const seam=1-footSoft(.11,.47,Math.min(abs(x+.31*wave)+5*footSoft(-25,-17,y),
      abs(z-4+.25*wave)+4*footSoft(-14,2,y)))
    const fine=.038*sin(x*1.8+sin(y*2.21)+z*.7)
    const shade=(inside?.85:.97)+fine-.35*seam
    return [x,y+(inside&&upper?2.55*(1-v):0),z,shade]
   })
  }
  // Outer table, trabecular centre and inner table, co-planar at the cut.
  for(const [from,to,tint] of [[.907,.927,ivory],[.927,.978,0xc89d76],[.978,1,ivory]]){
   grid(216,4,tint,(u,v)=>{
    const a=tau*u,k=fit(cranialLip,a,lerp(from,to,v)),x=rx*cos(a)*k,z=rz*sin(a)*k
    const f=voids(x,z)
    return [x,cranialLip+(from===.927?.17*(f-.97):0),z-3,from===.927?pow(f,3.3):.98]
   })
  }
  if(!upper)grid(112,4,shadow,(u,v)=>{
   const a=u*tau,s=sin(a),y=1.5+13.7*footSoft(.74,-.43,s)+1.1*cos(3*a)
   const [w,d]=vaultRadius(y),f=fit(y,a,lerp(.907,1,v))
   return [w*cos(a)*f,y,d*s*f-3]
  })
 }
 if(study){vault(true);batch('cap','颅盖 · 内外骨板')}
 vault(false)
 // Occipital floor, temporal buttresses and short zygomatic arches.
 ball(shadow,0,14.1,-9,22,2.75,18)
 for(const s of [-1,1]){
  tube(bone,[[s*25,0,8],[s*27,8,6],[s*25,17,12],[s*18,20,16],[s*11,24,16]],v=>2.35+1.4*sin(v*PI),27,14)
  tube(shadow,[[s*24,11,-4],[s*20,16,-10],[s*11,20,-12],[s*4,18,-10]],2.82,20,12)
 }
 batch('base','颅底 · 颧弓',15)
 const orbital=x=>Math.sign(x)*pow(abs(x),.79)
 // Convergent orbital cones with their own bone rims and posterior exits.
 for(const s of [-1,1]){
  grid(64,18,shadow,(u,v)=>{
   const a=tau*u,t=1-v,c=orbital(cos(a)),h=orbital(sin(a))
   const r=1.93+9.87*pow(t,.71)
   return [s*(8.55+4.8*t+c*r*(.94+.042*h)),9.94+h*r*.804+(1.48+.38*h)*c,5.6+17.1*t-2.94*c*t,.58+.383*t]
  })
  grid(80,16,bone,(u,v)=>{
   const a=tau*u,b=tau*v,c=orbital(cos(a)),h=orbital(sin(a)),k=1.17+.47*(1-h)+.3*c
   return [s*(13.35+(11.13+.49*h+k*cos(b))*c),9.94+(9.49+k*cos(b))*h+c*(1.48+.38*h),22.7+k*sin(b)-2.93*c,.98-.11*h]
  },true,true)
  // A flared cheek and brow blend the orbital margin into the face.
  grid(76,10,bone,(u,v)=>{
   const a=tau*u,c=orbital(cos(a)),h=orbital(sin(a))
   const x=13.35+(11.13+.49*h)*c,y=9.94+9.49*h+c*(1.48+.38*h)
   const w=(4.7+1.52*c)*v
   const fx=Math.max(1.42+.23*(1-h),x+c*w)
   const z=22.7-2.93*c
   return [s*fx,y+w*h,z-v*(4.22+3.19*c+2.52*h)+sin(PI*v)*1.66,.99-.19*v+.032*sin(6*a)]
  })
  tube(bone,[[s*2.5,8,24],[s*3.8,14,22],[s*5.5,18.5,23],[s*8.8,21,20]],1.32,15,10)
 }
 ball(bone,0,4.9,22,3.8,6.3,3)
 batch('rim','眼眶 · 眶缘与眶壁',19)
 for(const s of [-1,1]){
  const path=[[s*11.1,10.3,12],[s*9.4,9,7],[s*6,9.6,3],[0,9.2,-1],[-s*6,7.2,-5]]
  tube(nerve,path,1.12,24,11,.76)
  tube(artery,path.map(([x,y,z])=>[x+s*.98,y+.68,z]),.27,22,7,.43)
  for(let i=0;i<4;i++){
   const angle=PI*i/2
   tube(mucosa,[[s*8.5,9.7,5.85],[s*(11+cos(angle)*6),10+sin(angle)*6,10],
    [s*(11.9+cos(angle)*9.57),10+sin(angle)*9.5,16],[s*(12.1+cos(angle)*8.71),10+sin(angle)*8.7,20]],v=>.55+.67*sin(PI*v),18,9)
  }
 }
 batch('tract','视神经 · 视交叉与眼外肌')
 if(study){
  for(const s of [-1,1]){
   ball(0xf5e9dc,s*12.2,10,18.9,9.22,9.22,9.22)
   grid(144,24,0xa85772,(u,v)=>{
    const a=u*tau,r=4.5*v
    const pigment=(.75+.31*sin(a)+.17*sin(53*a+v*4)+.083*cos(a*28-v))*(1-.78*footSoft(.81,1,v))
    return [s*12.46+r*cos(a),10+r*sin(a),28.32-.91*v*v,pigment]
   })
   ball(0x291f35,s*12.46,10,28.09,2.1,2.22,.3)
  }
  batch('eyes','左右眼球',86,0x4a4253)
 }
 // A displaced continuous cortical sheet on each side, with a flattened
 // medial face. Its principal sulci have distinct paths on the two sides.
 function cortex(s,l,h,d){
  const x=(3.1+l*(l>=0?22.92:2.71))*(1-.068*h+.028*d)
  const y=23*h-11.95+1.37*d+.81*l
  const z=26.7*d-4.2-1.43*h
  const fold=.145*x+.331*z+.282*y+.17*s
  const A=.73*x+.318*z+1.77*sin(.19*z+.26*y+.07*x)+.74*cos(.17*z-.13*x+s)
  const B=.59*y-.47*z+1.187*sin(.24*x-.12*y+s*.7)+.65*cos(.29*y+.13*z)
  const C=.64*z+.231*x+1.42*sin(.21*x+.28*y)+.67*cos(.32*z-.12*x)
  const field=sin(A)*.88+sin(B)+.61*sin(C)+.32*cos(fold+.157*x)+.184*sin(1.69*B-A)
  const main=abs(z+3.41+.56*(y+17)+1.88*cos(.39*x+.23*y+s))+.28*Math.max(0,y+8)
  const lateral=abs(y+6-.153*z-.6*sin(.42*z))+.7*Math.max(0,16.4-x)+.18*Math.max(0,-z-5)
  const trench=Math.min(abs(field)*2.02,main,lateral)
  const groove=1-footSoft(.012,1.28,trench)
  const fine=sin(1.14*x+.52*y+.82*z)*.083
  const lift=1.04+fine-.29*cos(B-C)-groove*1.97
  return [s*(x+l*lift*footSoft(.2,2.8,x)),y+h*lift,z+d*lift,.86+.05*field-.41*groove+.063*cos(fold)+fine*.36]
 }
 for(const s of [-1,1]){
  ball(s===1?0xe79d98:0xe9a7a0,0,0,0,1,1,1,(l,h,d)=>cortex(s,l,h,d),study?160:128,study?112:88)
  // Surface vessels run along the displaced sheet. Sample before lifting
  // the centreline, so the vessels follow the sulci when the organ moves.
  const vessel=(tint,f,g,width)=>{
   const path=[]
   for(let i=0;i<=36;i++){
    const k=i/36,a=f(k),b=g(k),l=sin(a)*cos(b),h=-cos(a),d=sin(a)*sin(b)
    const [x,y,z]=cortex(s,l,h,d)
    path.push([x+.085*l*s,y+.085*h,z+.085*d])
   }
   tube(tint,path,width,42,6,.26)
  }
  vessel(artery,t=>1.56-t*1.67,t=>.21+.164*sin(12*t+s)+.071*sin(27*t),.42)
  vessel(venous,t=>1.24-t*1.49,t=>-.43+.17*sin(9*t)-.22*t,.31)
  for(const r of [-1,1]){
   vessel(artery,t=>.96-.52*t,t=>.18+r*.91*t+.065*sin(17*t),.24)
   vessel(artery,t=>1.89-.75*t,t=>.21+r*1.24*t+.052*sin(24*t+s),.217)
  }
  batch(s<0?'rightBrain':'leftBrain',s<0?'右侧大脑半球':'左侧大脑半球',31,0x26191c)
 }
 // Medial structures and arterial loop. These become visible through
 // the fissure when the hemispheres are spread in the study.
 tube(0xf0ccad,[[0,-8,6],[0,-13,9],[0,-17,4],[0,-16,-6],[0,-13,-13],[0,-8,-12]],2.56,36,16)
 batch('callosum','胼胝体',27)
 for(const s of [-1,1]){
  tube(0x69789b,[[2*s,-10,5],[3*s,-13,2],[4*s,-12,-8],[5*s,-6,-11],[6*s,-1,-5]],1.4,24,9)
  ball(0xd99585,s*3.25,.3,-4,3.75,4.4,5.6)
 }
 batch('diencephalon','间脑及脑室',31)
 for(const s of [-1,1]){
  tube(artery,[[0,8,-9],[s*5,9,-4],[s*6,9,1],[0,8.7,5]],.74)
  tube(artery,[[s*5,9,-3],[s*12,8,2],[s*20,4,1],[s*21,0,3]],.82,18,8,.33)
 }
 batch('circle','脑底动脉环',29)
 tube(0xe5a388,[[0,6,-5],[0,11,-7],[0,19,-9],[0,26,-8],[0,36,-6]],t=>4.7-1.65*t+.65*sin(t*PI*2),34,20)
 ball(0xe6aa91,0,16.2,-4.85,6.65,5.41,3.9)
 tube(artery,[[0,26,-5.18],[1,19,-2.67],[0,15,-.76],[0,10,-3],[0,8,-8]],.56,30,9)
 batch('core','脑干 · 脑桥',27)
 for(const s of [-1,1]){
  ball(0xd29188,0,0,0,1,1,1,(l,h,d)=>{
   const radial=sin(27*h+3.23*d+1.2*sin(l*7.1+d*4.22))
   const shelf=.93+.07*radial
   const cleft=1-footSoft(.038,.35,abs(l+.29*sin(h*3.37+d))+.13*abs(h))
   return [s*(7.1+l*(l<0?7.25:10.21)*shelf),h*7.85+10.61,d*10.2*shelf-18.22+.96*l,.85+.17*radial-.11*cleft]
  },68,58)
 }
 ball(0xd7998c,0,10.3,-18.65,3.8,7,9.63)
 batch('hind','小脑 · 小脑蚓',24)
 grid(38,14,0xe1bea7,(u,v)=>{
  const a=u*PI,z=cos(a)*25.7-4,y=-11.35-sin(a)*24.6
  return [.056*sin(a*12),lerp(y,-8,v),z,.96-v*.23]
 },false)
 tube(venous,Array.from({length:19},(_,i)=>[0,-11.35-sin(PI*i/18)*24.58,cos(PI*i/18)*25.54-4]),.55,44,10)
 batch('falx','硬脑膜 · 大脑镰')
 // Two U-shaped dental arches. Molar crowns widen towards the hinge.
 const hemijaw=[[0,34.8,18.9],[7.3,34.1,17.3],[13.3,31.7,10.2],[16.2,29.4,2.2],[19,22.4,.63],[21,15.34,1.3]]
 const jaw=hemijaw.slice(1).reverse().map(([x,y,z])=>[-x,y,z]).concat(hemijaw)
 tube(bone,jaw,v=>2.04+1.35*sin(PI*v)+.42*sin(PI*2*v)**2,64,21)
 for(const s of [-1,1]){
  ball(bone,s*20.89,15.2,1.7,2.39,1.51,3.41)
  tube(bone,[[s*16,29.5,3.7],[s*16.5,22.2,7.4],[s*17.44,17.25,9.3]],2.28,16,12,.42)
 }
 // Grow each socket ridge from the same curve as the crowns. The root
 // eminences and narrow interradicular grooves disappear into the two
 // jaws in the assembled pose. Hiding bone exposes the roots for study.
 function alveolus(lower){
  const dir=lower?-1:1,rx=lower?12.51:12.76,h=lower?30.6:22.7,z0=lower?5.4:6.09
  grid(32,156,bone,(u,v)=>{
   const t=(v-.5)*3.5,a=tau*u,axis=Math.atan2(16.64*sin(t),rx*cos(t))
   const ridge=.5-.5*cos(t*tau/.202)
   const end=Math.sqrt(footSoft(1.75,1.59,abs(t)))
   const front=exp(-2*t*t),canine=exp(-65*(abs(t)-.51)**2)
   const width=1.87+.44*(1-front)+.25*ridge+.12*canine
   const out=cos(a)*width*end-.32*front
   const depth=(lower?3.59:3.21)+.32*canine+.43*front
   const d=depth+end*sin(a)*(depth-1.06+.31*ridge)
   return [rx*sin(t)+out*sin(axis),h-.69*abs(t)-dir*d,z0+16.64*cos(t)+out*cos(axis),
    .92+.063*ridge-.046*front+.056*sin(a)+.012*sin(88*t)]
  })
 }
 if(study){
  alveolus(true)
  // Articulate the symphysis with the incisor sockets.
  ball(bone,0,35.43,20.7,6.1,2.69,2.63,(x,y,z)=>
   [x*6.1,35.43+2.69*y,20.72+z*2.64-1.35*x*x,.954-.09*y+.039*cos(6*x)])
 }
 batch('jaw','下颌骨 · 下颌支')
 if(study){
  alveolus(false)
  // Maxillary palate supports the nasal floor. Paired canine fossae
  // rise laterally into the zygomatic processes beneath the orbits.
  grid(56,32,bone,(u,v)=>{
   const a=tau*u,d=6.3+15.74*v
   const x=(12.41-1.3*v)*sin(a)*sqrt(1-.874*v*v)
   const h=18.82+.0122*x*x+.43*v+.33*exp(-x*x*2.41)
   return [x,h+.88*cos(a),d,.93+.041*cos(5*x)-.031*cos(d*5)]
  })
  for(const s of [-1,1]){
   grid(26,44,bone,(u,v)=>{
    const a=tau*u,t=.46+1.18*v
    const w=1.75+1.14*sin(v*PI)
    const f=.76+3.17*pow(sin(v*PI),2)+1.49*(1-v)
    const y=18.67-f*.66+f*sin(a)
    const radius=w*cos(a)+.66*sin(v*PI)-.58*exp(-64*(v-.22)**2)
    return [s*(12.76*sin(t)+radius*sin(t)),y,6.09+16.64*cos(t)+radius*cos(t),
     .9-.052*cos(15*t)+.034*sin(a)]
   })
   tube(bone,[[s*5.6,19,21.2],[s*4.73,16.7,20.9],[s*4.1,14.64,21.2]],1.34,17,12,.76)
  }
  batch('maxilla','上颌骨 · 牙槽突与腭突',22)
 }
 for(const lower of [false,true]){
  const y=lower?30.6:22.7
  const z=lower?-.49:.2
  const dir=lower?-1:1
  const row=t=>[sin(t)*(lower?12.51:12.76),y-.69*abs(t),z+5.89+16.64*cos(t)]
  // The interdental papillae reach higher than the gingival margin.
  grid(20,128,mucosa,(u,v)=>{
   const t=(v-.5)*3.24,[x,h,d]=row(t),a=tau*u
   const axis=Math.atan2(16.64*sin(t),12.76*cos(t))
   const peak=.5+.5*cos(tau*t/.202)
   const r=1.86+.16*cos(t*8)+.11*sin(t*27)
   const ry=1.83+.47*peak
   return [x+sin(axis)*r*cos(a),h+dir*ry*sin(a),d+cos(axis)*r*cos(a),
    .94-.17*cos(a)**2+.07*cos(t*31)+.091*sin(a)]
  })
  for(const side of [-1,1])for(let j=0;j<8;j++){
   const angle=(j+.5)*.202*side,[x,h,d]=row(angle)
   const axis=Math.atan2(16.64*sin(angle),12.76*cos(angle))
   const ca=cos(axis),sa=sin(axis)
   const width=.1022*Math.hypot((lower?12.51:12.76)*cos(angle),16.64*sin(angle))
   const size=j<2?1.21:j===2?1.48:j<=4?1.57:1.78
   const threshold=j===2?3.93:j===1?3.54:j<2?3.75:3.46
   // A thin incisal edge, a single canine tip, two premolar cusps
   // and a grooved occlusal table on the wider molars.
   grid(study?36:22,study?27:16,ivory,(u,v)=>{
    const curve=t=>Math.sign(t)*pow(abs(t),.559)
    const k=.754+.251*footSoft(0,.58,v)-.056*footSoft(.59,.754,v)
    const cap=footSoft(.645,1,v)
    const a=curve(cos(tau*u))*k*(1-cap),b=curve(sin(tau*u))*k*(1-cap)
    const dz=j<2?b*(1-.61*footSoft(.43,.745,v)):b
    let top,groove=0
    if(j<2)top=.132*(1-a*a)-.143*b*b+.022*cos(a*10.7)
    else if(j===2)top=.34-.68*abs(a)-.32*abs(b)
    else{
     const r=j<5?a*a:(abs(a)-.49)**2
     top=.31*exp(-6.8*(r+(abs(b)-.51)**2))-.16*(a*a+b*b)
     groove=(exp(-92*(b+.053*sin(a*4.5))**2)+(j<5?0:.85*exp(-96*a*a)))*exp(-2.3*(a*a+b*b))
     top-=.12*groove
    }
    const depth=size*dz+.135*footSoft(0,.59,v)
    const enamel=(.73+.28*footSoft(.22,.69,v))*(1-.146*groove*cap)
    return [x+ca*width*a+sa*depth,
     h+dir*(.38+(threshold-.38)*Math.min(1,v/.741)+top*footSoft(.32,.76,v)),
     d-sa*width*a+ca*depth,enamel]
   })
   if(study){
    const roots=j>4?(lower?2:3):1
    for(let m=0;m<roots;m++){
     const a=roots===1?0:m===2?0:m?-.67:.67,b=roots===3?m===2?-.69:.49:0
     const rx=x+ca*a+sa*b,rz=d-sa*a+ca*b
     const length=j===2?4.23:j<5?3.67:3.14
     tube(0xdcc19f,[[rx,h+dir*.96,rz],[rx,h-dir*.85,rz],[rx+.27*sa,h-dir*length,rz-.58*ca]],
      t=>(roots===1?1.03:.61)*pow(1.014-t,.55),10,9)
    }
   }
  }
  batch(lower?'lower':'upper',lower?'下牙弓 · 牙龈':'上牙弓 · 牙龈',54,0x372d25)
 }
 // The lingual sulcus runs down the dorsum. The root turns down toward
 // the vallecula, while the tip thins under the lower incisors.
 ball(0xb85763,0,29.61,10.9,10.47,3.72,10.1,(l,h,d)=>{
  const ridge=exp(-170*l*l)*footSoft(-.83,-.31,d)
  const texture=sin(168*l+8*sin(18*d))*cos(144*d+6*sin(29*l))
  const upper=Math.max(0,-h)
  return [10.62*l*(1-.11*d),29.61+3.76*h+.36*ridge+.19*d+1.49*d**3+.079*texture*upper,
   10.9+9.62*d,1-.173*ridge+(.084*texture+.067*sin(43*l+16*d))*upper-.114*h]
 },study?102:60,study?86:48)
 if(study)for(const s of [-1,1])for(let i=0;i<7;i++){
  const x=1.1+i*.96,z=7.22+x*.45
  const h=Math.sqrt(Math.max(.04,1-(x/10.64)**2-((z-10.9)/9.62)**2))
  ball(0xc37377,x*s,29.62-3.76*h,z,.32,.18,.36,null,13,7)
 }
 // Arched hard palate, thin movable posterior veil, palatal folds
 // and a suspended, rounded uvula. The ridges follow the roof itself.
 const roof=(x,z)=>20.18+2.28*(x/11.3)**2+1.93*exp(-((z-4.4)**2)/12)+.58*footSoft(13,19,z)
 grid(60,31,0xbf6972,(u,v)=>{
  const a=tau*u,z=3.19+17.88*v
  const x=(7.9+3.74*sin(v*PI)-3.45*v*v)*sin(a)
  return [x,roof(x,z)+.78*cos(a),z,.93+.087*cos(a)+.045*cos(x*5)]
 })
 for(const side of [-1,1])for(let j=0;j<6;j++){
  const z=10.55+1.53*j,w=8.86-.76*j
  const path=[]
  for(let i=0;i<10;i++){
   const a=i/9,x=side*(.34+w*a),d=z-1.07*a+.26*sin(5*a+j)
   path.push([x,roof(x,d)+.79,d])
  }
  tube(0xd47d7b,path,.263,19,8,.46)
 }
 tube(0xc97a7a,[[0,20.94,8],[0,20.98,13],[0,21.64,19]],.18,21,7)
 tube(mucosa,[[0,21.68,4.54],[0,23.17,4.1],[0,24.65,3.71]],v=>1.19-.58*v,16,12)
 ball(0xc26d77,0,24.58,3.74,.637,.75,.69,null,14,9)
 batch('oral','硬腭 · 舌 · 悬雍垂',42,0x43272a)
 if(study)cervicalStudy(T,kit,batch)
 return {root,layers}
}

// Polar section of a single globe. The anterior pole faces +Z. The cut
// edges have their own thickness so they remain legible at grazing views.
function makeOpticalSection(T){
 const kit=neuroKit(T),{grid,ball,tube,mesh}=kit,root=new T.Group(),layers={}
 const {PI,cos,sin,pow,sqrt,abs}=Math,R=opticalRadius
 const angle=u=>lerp(PI*.36,PI*1.61,u)
 const anterior=.595
 function emit(key,name,gloss,spec){
  const l=mesh(name,gloss,spec)
  l.raycast=()=>{};layers[key]=l;root.add(l);return l
 }
 const arc=(a,b,r)=>[cos(a)*sin(b)*r,sin(a)*sin(b)*r,r*cos(b)]
 function band(outer,inner,color,tint){
  for(const r of [outer,inner]){
   grid(96,60,color,(u,v)=>{
    const a=angle(u),b=lerp(anterior,PI,v),p=arc(a,b,r)
    const grain=.027*cos(23*a+sin(18.5*b))+.018*sin(34*b+6*a)
    return [...p,.96+grain-.12*v]
   },false)
  }
  for(const u of [0,1])grid(4,64,tint,(v,t)=>arc(angle(u),lerp(anterior,PI,t),lerp(inner,outer,v)),false)
  grid(96,3,tint,(u,v)=>arc(angle(u),anterior,lerp(inner,outer,v)),false)
 }
 band(R,R-.52,0xf1e8e0,0xfff4dd)
 band(R-.52,R-.81,0x743f4d,0x9b4a52)
 emit('shell','巩膜 · 脉络膜',52,0x32262d)
 band(R-.81,R-1.05,0xdb8774,0xffbe94)
 for(const s of [-1,1]){
  for(let j=0;j<3;j++){
   const stream=[]
   for(let k=0;k<=28;k++){
    const f=k/28
    const theta=PI+s*(.36+.68*j+.35*sin(f*6.28+.31*j)+.12*sin(f*15))
    stream.push(arc(theta,PI-f*(1.83-.18*j),R-1.07))
   }
   tube(j%2?0x6e546f:0xa33746,stream,.113,33,6,.33)
  }
 }
 ball(0xf4bf8d,0,0,-8,.74,.82,.29)
 emit('retina','视网膜 · 视盘与血管')
 for(let j=0;j<7;j++){
  const a=j*PI*2/7
  tube(j===0?0xb76b59:0xf1c487,[[.55*cos(a),.55*sin(a),-8.85],[.56*cos(a),.57*sin(a),-10.39],
   [.89+.63*cos(a),.16+.7*sin(a),-12.68],[.77+.66*cos(a),1.12+.78*sin(a),-15.63]],.42,27,8)
 }
 tube(0xe6ca9b,[[0,0,-8.7],[0,0,-10.39],[.89,.16,-12.68],[.77,1.12,-15.24]],1.34,24,12,.92)
 emit('optic','视神经')
 grid(110,24,0x9c5363,(u,v)=>{
  const a=angle(u),b=PI*2*v,r=5.68+1.16*cos(b)+.22*sin(58*u*PI)
  return [cos(a)*r,sin(a)*r,4.97+1.28*sin(b),.83+.19*cos(58*u*PI)]
 },false,true)
 for(let i=0;i<=46;i++){
  const a=angle(i/46)
  for(const low of [-1,1])tube(0xffd8bb,[[cos(a)*5.46,sin(a)*5.46,5.36],[cos(a)*3.44,sin(a)*3.44,5.02+.48*low]],.038,3,5)
 }
 emit('ciliary','睫状体 · 晶状体悬韧带')
 ball(0xffedd1,0,0,5.06,3.59,3.59,1.76,(x,y,z)=>[3.71*x,3.71*y,5.12+z*(z>0?1.34:1.94),.88+.14*z],56,46)
 const lens=emit('lens','晶状体',94,0x626376)
 lens.material.emissive.setHex(0x3b322b)
 grid(144,16,0xb56d80,(u,v)=>{
  const a=angle(u),r=1.74+3.61*v
  const fibre=.051*sin(172*u*PI)+.092*sin(71*u*PI+v)
  return [r*cos(a),r*sin(a),6.94+.127*sin(v*PI)+fibre*.34,.73+fibre+.22*sin(v*PI)-.16*v]
 },false)
 grid(144,4,0x382d43,(u,v)=>[1.76*cos(angle(u)),1.76*sin(angle(u)),6.58+.39*v],false)
 emit('iris','虹膜 · 瞳孔')
 grid(80,24,0xd4e4ff,(u,v)=>{
  const r=R*sin(anterior)*v
  return [r*cos(angle(u)),r*sin(angle(u)),R*cos(anterior)+2.58*(1-v*v)]
 },false)
 const clear=emit('cornea','角膜',152,0x73889a)
 clear.material.transparent=true;clear.material.opacity=.35;clear.material.depthWrite=false
 grid(64,42,0xd1e2ec,(u,v)=>arc(angle(u),lerp(1.19,PI,v),R-1.19),false)
 for(const k of [0,1]){
  grid(32,32,0xbcddea,(u,v)=>{
   const a=angle(k),b=lerp(1.19,PI,u),r=sin(b)*(R-1.19)*v
   return [cos(a)*r,sin(a)*r,(R-1.19)*cos(b)]
  },false)
 }
 const gel=emit('gel','玻璃体',75,0x505869)
 gel.material.transparent=true;gel.material.opacity=.206;gel.material.depthWrite=false
 return {root,layers}
}
