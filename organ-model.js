// Original, procedural anatomy for the game. X is measured from the
// midline (+X is the patient's left), Y runs down the table, +Z anterior.
// Dimensions are fitted to the scan's bind space, not medical units.
// One indexed surface per independently moving / selectable structure.
const organLibrary=[
 ['heart','心脏','胸腔','心室收缩与监护波形同步。表面的细支随心肌一起运动。'],
 ['rightLung','右肺','胸腔','三叶，内侧接右主支气管。吸气时向外、向下扩张。'],
 ['leftLung','左肺','胸腔','两叶，前缘向内收出心切迹，随呼吸展开。'],
 ['airway','气管与支气管','胸腔','气管的环形软骨延续到分叉，左右主支气管通入肺门。'],
 ['arteries','主动脉与分支','循环','从心脏上方弯成弓形，沿脊柱前方下行。'],
 ['veins','腔静脉与属支','循环','上下腔静脉在心脏右侧汇入，腹部与肾静脉相接。'],
 ['esophagus','食管','消化','从气管后方下行，经过膈肌接入胃。'],
 ['diaphragm','膈肌','胸腔','双穹隆分隔胸腹腔，吸气时向腹侧下降。'],
 ['liver','肝脏','腹腔','右叶较大，左叶向胃的上方延伸，随膈肌轻微起伏。'],
 ['gall','胆囊','腹腔','贴在肝下缘的囊状结构，胆管向内侧延伸。'],
 ['stomach','胃','腹腔','囊状胃体在左上腹向下弯曲，经幽门连接十二指肠。'],
 ['spleen','脾脏','腹腔','位于胃的外后方，表面略呈弓形。'],
 ['pancreas','胰腺','腹腔','分叶的长腺体横过上腹后方，胰头贴近十二指肠。'],
 ['rightKidney','右肾','腹腔','肾门朝向脊柱，受肝脏位置影响，比左肾略低。'],
 ['leftKidney','左肾','腹腔','在腹后壁，内侧与肾血管及输尿管相连。'],
 ['bowel','小肠','腹腔','十二指肠与盘曲的空肠、回肠相连，末端在盲肠汇入。'],
 ['colon','大肠','腹腔','结肠从右侧上行，横过腹部，再从左侧下降，围绕小肠。'],
 ['bladder','膀胱与输尿管','盆腔','两侧输尿管汇入膀胱。尿道沿阴道前壁向下，尿道旁腺的导管开口在尿道口两侧。'],
 ['ribs','肋骨与胸骨','骨骼','弓形肋骨从后方包绕胸腔，前端通过肋软骨连接胸骨。'],
 ['spine','胸腰椎','骨骼','椎体、椎间盘与后方突起共同组成胸腰段的支撑结构。'],
 // Append only. Existing saves index tissue contacts by their original bit.
 ['pelvis','骨盆环','骨骼','髂骨、坐骨与耻骨围成骨盆环。两侧髋臼向外凹入，下方留有闭孔。'],
 ['sacrum','骶骨与尾骨','骨骼','骶骨上接腰椎，向下逐渐变窄。前面有成对的骶孔，下端接尾骨。'],
 ['uterus','子宫与生殖道','盆腔','输卵管弯向卵巢。宫颈伸入阴道上端，周围形成穹窿。阴道向下通至前庭。阴蒂脚贴近耻骨弓，前庭球与前庭大腺位于两侧。'],
 ['rightOvary','右卵巢','盆腔','位于子宫右侧，卵圆形，邻近右侧输卵管伞端。'],
 ['leftOvary','左卵巢','盆腔','位于子宫左侧，与右侧有轻微的高低差。'],
 ['rectum','直肠','盆腔','承接乙状结肠，沿骶骨前方弯曲，下段略有扩张。']
]
const organBone=i=>organLibrary[i]?.[2]==='骨骼'
const pelvicEnd=266,organSliceEnd=272
// Each yield completes one independent mesh. A cold synchronous
// consumer drains the same generator as the idle-time warmup.
function buildOrganModel(T){
 const jobs=organBatches(T)
 let next
 do{next=jobs.next()}while(!next.done)
 return next.value
}
function* organBatches(T){
 const all=[],V=T.Vector3,PI=Math.PI,{sin,cos,sqrt,abs,exp}=Math
 const bell=v=>exp(-v*v)
 const blend=(a,b,t)=>a+(b-a)*t
 const palette=new Map()
 const slot=(id)=>organLibrary.findIndex(o=>o[0]===id)
 let P,C,F,wall,cover,canal
 function batch(id,draw){
  P=[];C=[];F=[];wall=cover=canal=null
  draw()
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(P,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(C,3))
  geo.setIndex(F)
  geo.computeVertexNormals();geo.computeBoundingBox()
  const center=geo.boundingBox.getCenter(new V())
  // Keep the material coordinate origin at the organ centre for the
  // pulse, expansion, inspection framing and local surface marks.
  geo.translate(-center.x,-center.y,-center.z)
  geo.computeBoundingSphere()
  all[slot(id)]={key:id,index:slot(id),geometry:geo,center,wall,canal}
 }
 function vertex(p,color,light,projected=false){
  // Rounded transverse envelope measured against the four outfits.
  // In particular keep the posterior costal arc out of the mattress.
  let [x,y,z]=p
  const waist=bell((y-188)/30)
  const hip=footSoft(202,243,y)
  const w=31.2-4.1*waist-5.4*bell((y-114)/8)+7.1*hip
  const base=1.34+.96*bell((y-153)/17)
  const h=(z>base?19.1+2.74*bell((y-150)/17):17.5)-3.64*waist-4.2*bell((y-113)/8)+hip*3.68
  const r=Math.hypot(x/w,(z-base)/h)
  if(!projected&&r>.85){
   const f=(.85+.145*Math.tanh((r-.85)/.145))/r
   x*=f;z=base+(z-base)*f
  }
  const index=P.length/3
  P.push(x,y,z)
  let tone=palette.get(color)
  if(!tone)palette.set(color,tone=new T.Color(color))
  const ao=light*(.946+.028*sin(1.12*x+.96*y+z)+.022*cos(1.39*z-.74*x+.55*y))
  C.push(tone.r*ao,tone.g*ao,tone.b*ao)
  return index
 }
 // Ring fan at each pole, cyclic indices at the longitudinal seam.
 // Winding is chosen in the local frame before the scene's Y mirror.
 function lathe(m,n,fn,invert){
  let prev
  for(let i=0;i<=m;i++){
   const row=[],cap=!i||i===m
   for(let j=0;j<(cap?1:n);j++)row.push(fn(i/m,j*2*PI/n,cap))
   if(i)for(let j=0;j<n;j++){
    const k=(j+1)%n,a=prev[j]??prev[0],b=prev[k]??prev[0],c=row[j]??row[0],d=row[k]??row[0]
    if(a!==b)invert?F.push(a,c,b):F.push(a,b,c)
    if(d!==c)invert?F.push(b,c,d):F.push(b,d,c)
   }
   prev=row
  }
 }
 function bulb(color,x,y,z,rx,ry,rz,shape=null,n=27,m=19){
  lathe(m,n,(u,t,cap)=>{
   const v=-cos(PI*u),r=cap?0:sin(PI*u),a=r*cos(t),b=r*sin(t)
   const p=[x+rx*a,y+ry*v,z+rz*b]
   const light=shape?.(p,a,v,b,t)??1
   return vertex(p,color,light*(.92+.095*b-.061*v))
  },true)
 }
 function bead(color,x,y,z,rx,ry,rz){
  bulb(color,x,y,z,rx,ry,rz,null,13,8)
 }
 function tube(color,points,width,options={}){
  const {flat=1,steps=points.length*4,edges=10,fold=0,rough=.055}=options
  const curve=new T.CatmullRomCurve3(points.map(p=>new V(...p)),false,'centripetal')
  const frames=curve.computeFrenetFrames(steps,false)
  const spine=curve.getSpacedPoints(steps)
  // Wall rings provide the material coordinate. Never infer which loop
  // was picked by proximity to the folded model's bounding box.
  // A continuous rolled lip and recessed inner wall close to a dark
  // fundus. The back-facing end is wound in the opposite direction by
  // traversing the same radial profile in reverse. No holes or overlay.
  const hollow=options.wall||options.lumen
  const lip=hollow?6:0,latitudes=steps+2+2*lip
  const radiusAt=[1,.981,.916,.789,.692,.614,.348,0]
  const inset=[0,-.071,-.113,-.114,-.045,.301,.72,.88]
  const value=[1,1.014,1.106,1.183,.877,.389,.103,.048]
  if(options.wall)wall={first:P.length/3+1+lip*edges,rings:steps+1,sides:edges,length:curve.getLength(),lip}
  // Use arc length for both centres and frames. A variable-radius bend
  // must turn without creasing even at irregularly spaced controls.
  lathe(latitudes,edges,(v,t,cap)=>{
   const station=Math.round(v*latitudes)-lip-1
   const i=clamp(station,0,steps),u=i/steps
   const row=abs(station-i)
   const center=spine[i],n=frames.normals[i],b=frames.binormals[i]
   const haustra=options.wall==='colon',gut=options.wall==='bowel'
   const phase=u*2*PI*fold+(options.wall?1.03*sin(u*42.3)+.63*cos(u*28.6)+.26*sin(u*93.4):.21*sin(u*23))
   const band=haustra?Math.pow(.5+.5*cos(t*3+.34*sin(32*u)),6):0
   const crease=fold?Math.pow(.5+.5*cos(phase+(haustra?1.03:.42)*sin(3*t+.52*sin(phase*.31))),haustra?2:3):0
   const size=typeof width==='function'?width(u):width
   const ripple=rough*sin(t*3+u*11.3)
   const radius=cap?0:size*(1-(haustra?.241:gut?.127:.18)*crease+ripple+band*(.106*crease-.027))*
    (hollow?radiusAt[row]:1)
   const a=radius*cos(t),d=radius*sin(t)
   const x=center.x+n.x*a+b.x*d,y=center.y+n.y*a+b.y*d,z=center.z+(n.z*a+b.z*d)*flat
   const ao=.964+.077*cos(t)-(gut?.16:.24)*crease+.143*band
   if(hollow&&row){
    const normal=frames.tangents[i],step=inset[row]*size*(i?-1:1)
    return vertex([x+step*normal.x,y+step*normal.y,z+step*normal.z*flat],color,ao*value[row])
   }
   return vertex([x,y,z],color,ao,options.projected)
  },false)
 }
 // A single continuous shell. Start inside the uterine body, travel
 // down the adventitia and around the rim, then follow the mucosa up
 // through the fornices and over the cervix. The two poles belong to
 // the cervix. There is no cap across the entrance or the middle.
 function vaginalWall(){
  const first=P.length/3,sides=40,rings=[]
  const line=y=>-1.13+4.37*footSoft(249,264.3,y)
  function ring(y,width,height,layer=1,zone='outer'){
   rings.push({y,z:line(y),width,height,layer,zone})
  }
  for(let j=0;j<9;j++){
   const a=PI*.5*j/9
   ring(249-4.6*cos(a),3.19*sin(a),2.44*sin(a))
  }
  for(let j=0;j<=40;j++){
   const y=249+15.22*j/40,w=bell((y-249)/4.13),lip=footSoft(261,264.22,y)
   ring(y,2.63+.56*w+.15*bell((y-260)/2.8)-.45*lip,1.61+.83*w+.16*lip)
  }
  // The opening is elongated along the vestibule. The folded edge
  // returns to the wall with a continuous tangent on both sides.
  const mouth=rings.length
  for(let j=1;j<10;j++){
   const a=j*PI/10,k=.5+.5*cos(a)
   ring(264.22+.46*sin(a),1.13+1.065*k,1.09+.68*k,k,'rim')
  }
  const inside=rings.length
  for(let j=0;j<=96;j++){
   const y=264.22-14.12*j/96,high=1-footSoft(250.1,254.5,y),lip=footSoft(260.8,264.22,y)
   ring(y,1.88+.66*high-.75*lip,.74+1.14*high+.35*lip,0,'inner')
  }
  const fornix=rings.length
  for(const [y,a,b] of [[249.74,2.53,1.88],[249.38,2.48,1.85],[249.11,2.37,1.77],
    [249.02,2.19,1.62],[249.12,1.99,1.48],[249.38,1.87,1.4],[249.77,1.81,1.35]])
   ring(y,a,b,0,'arch')
  for(const [y,a,b] of [[250.18,1.76,1.31],[250.59,1.67,1.23],[250.98,1.48,1.11],
    [251.34,1.23,.92],[251.56,.9,.66],[251.67,.62,.41],[251.7,.47,.23],
    [251.6,.36,.12],[251.33,.27,.069],[251.14,0,0]])
   ring(y,a,b,0,'cervix')
  const end=rings.length-1
  canal={first,sides,rings,mouth,inside,fornix,count:2+(end-1)*sides}
  lathe(end,sides,(u,t)=>{
   const j=Math.round(u*end),r=rings[j],{zone,y}=r
   const c=cos(t),s=sin(t),w=abs(c)
   const bend=bell((y-249.2)/1.3)
   let x=r.width*c,z=r.height*s,h=y,light=.94,color=0xba6b6c
   if(zone==='inner'){
    // Transverse rugae stop at the anterior and posterior columns.
    // Leave the lateral recesses wider than the middle of the lumen.
    const lower=footSoft(251.7,255,y)*footSoft(264.22,262.5,y)
    const column=bell(c/.203),side=bell((w-.78)/.19)
    const phase=(y-252)*4.57+.61*sin(1.58*y)+(1.46+.38*sin(2.7*y))*w+.36*c+.49*s
    const fold=lower*(1-.83*column)*(.5+.5*cos(phase))**1.7
    z*=1+lower*(.21*side-.35*column-.13)-.244*fold
    x*=1-.051*fold
    light=.78+.18*fold+.09*column*lower-.1*bend+.023*sin(7*t+2.31*y)*lower
    color=0xd78385
   }else if(zone==='rim'){
    const lip=sin((j-mouth+1)*PI/10)
    h+=lip*(.075*cos(t*3+.4)+.031*sin(t*5))
    light=.87+.16*lip;color=0xd18182
   }else if(zone==='arch'||zone==='cervix'){
    light=zone==='arch'?.67+.07*w:.94-.52*bell(r.width/.42)
    color=zone==='arch'?0xb85c65:0xd6837f
   }
   if(zone!=='outer')h+=.31*s*bend
   return vertex([x,h,r.z+z],color,light)
  },true)
 }
 const art=0xb34841,vein=0x496489,ivory=0xd9bc91,cartilage=0xc1aea0
 const twig=(color,pts,w)=>tube(color,pts,t=>w*(1-.77*t),{edges:6,steps:pts.length*3,rough:0})
 const lumens=new Set([art,vein,0x5c7799,0xc59580,0xc18e5f,0xd58171])
 const rock=(color,pts,width,flat=1)=>tube(color,pts,width,{lumen:lumens.has(color),
  edges:lumens.has(color)?16:pts.length<4?9:14,steps:pts.length<4?5:pts.length*4,flat,rough:.022})
 // Fit vessels to the actual envelope (including the scan fitting
 // above). Project all branches to the same unadorned host triangles.
 // A low embedded bed and tapered tips avoid floating pipes in profile.
 function surfaceVessel(color,pts,radius,back=false){
  if(!cover){
   cover=[]
   for(let k=0;k<F.length;k+=3){
    const i=3*F[k],j=3*F[k+1],l=3*F[k+2],x=P[i],y=P[i+1],z=P[i+2]
    const ax=P[j]-x,ay=P[j+1]-y,bx=P[l]-x,by=P[l+1]-y,d=ax*by-ay*bx
    if(Math.abs(d)<1e-8)continue
    cover.push({x,y,z,xa:Math.min(x,P[j],P[l]),xb:Math.max(x,P[j],P[l]),
     ya:Math.min(y,P[j+1],P[l+1]),yb:Math.max(y,P[j+1],P[l+1]),
     xx:by/d,xy:-bx/d,yx:-ay/d,yy:ax/d,z1:P[j+2]-z,z2:P[l+2]-z})
   }
  }
  const path=new T.CatmullRomCurve3(pts.map(([x,y])=>new V(x,y,0)),false,'centripetal')
  const samples=path.getSpacedPoints(Math.ceil(path.getLength()/.31)),line=[]
  const side=back?-1:1
  for(const {x,y} of samples){
   let front=-Infinity
   for(const p of cover){
    if(x<p.xa||x>p.xb||y<p.ya||y>p.yb)continue
    const dx=x-p.x,dy=y-p.y,u=dx*p.xx+dy*p.xy,v=dx*p.yx+dy*p.yy
    if(u>=0&&v>=0&&u+v<=1)front=Math.max(front,side*(p.z+u*p.z1+v*p.z2))
   }
   if(front===-Infinity){if(line.length>2)break;continue}
   const z=(front-radius*.084)*side
   if(line.length&&abs(z-line[line.length-1][2])>1.56)break
   line.push([x,y,z])
  }
  if(line.length<3)return
  tube(color,line,t=>radius*(1-.78*t)*(.12+.88*footSoft(0,.071,t)*footSoft(1,.91,t)),
   {edges:radius>.35?9:7,steps:line.length+3,rough:.03,flat:.87,projected:true})
 }
 // The anterior heart is tapered and oblique, with separate atrial
 // appendages, inflow/outflow roots and branching coronary grooves.
 yield batch('heart',()=>{
  bulb(0xaa3c43,3.2,151.5,9.4,10,12.65,7.83,(p,a,v,b)=>{
   const range=1-.24*v
   p[0]=3.2+4.82*v+9.56*a*range
   p[2]+=.86*v+1.02*a
   const groove=bell((a+.27*v-.12)/.14)*Math.max(0,b)
   p[2]-=.48*groove
   return 1-.29*groove-.19*bell((v+.57)/.1)+.051*sin(14*a+v*4)
  },50,34)
  bulb(0x8e303d,-3.75,145.1,7.92,5.46,6.41,5.73,(p,a,v,b)=>{p[0]-=1.4*v;return .94+.06*sin(a*17+v*2)})
  bulb(0xa04349,6.6,143.23,7.64,5.18,5.45,5.1,(p,a,v)=>{p[0]+=1.78*v;return 1+.04*cos(a*12)})
  rock(0x97404c,[[-7,144,12],[-5.4,141.2,13.2],[-3.3,142.1,13.76],[-2,144,14.5]],1.42)
  rock(0x9d3e41,[[8.5,144,11.8],[8.2,141,12.5],[6.73,140.2,13.3],[5.1,141.4,13.6]],1.44)
  const front=[[1.64,141.1],[2.91,144.5],[3.12,146.34],[4.04,149.1],[4.66,153.1],[5.94,157.3],[8.2,161.9]]
  surfaceVessel(0xd87759,front,.714)
  surfaceVessel(0x854358,front.map(([x,y],i)=>[x+.68+.19*sin(1.9*i),y-.12]),.48)
  surfaceVessel(0xd2805c,[[2.72,144.1],[.02,144.2],[-1.2,144.7],[-4.4,146.05],[-6.14,148.24]],.44)
  surfaceVessel(0xba5858,[[-1.72,144.95],[-2.81,147.12],[-2.67,149.04],[-3.03,150.48]],.23)
  surfaceVessel(0xe48b63,[[3.16,146.1],[6.24,146.4],[9.5,148.8],[11.5,153.3]],.418)
  surfaceVessel(0xc66c53,[[7.74,147.16],[8.47,146.17],[10.14,145.61],[11.49,145.85]],.19)
  surfaceVessel(0xd2745a,[[4.2,150],[2.19,151.83],[1.6,152.2],[-1,152.5],[-2,155]],.373)
  surfaceVessel(0xc56651,[[1.46,152.38],[.92,153.74],[1.34,155.19],[1.14,156.5]],.174)
  surfaceVessel(0xd37b5e,[[4.7,154],[7.3,154.8],[9.45,157],[11,159]],.329)
  surfaceVessel(0xc57559,[[5.7,157],[4.15,158.3],[4.2,160]],.236)
 })
 for(const d of [-1,1])yield batch(d===1?'leftLung':'rightLung',()=>{
  // Warped superellipse: a rounded apex, broad costal face, shallow
  // diaphragmatic surface and a hollow around the mediastinum.
  const rib=d===1?0xb9636b:0xbe6970
  function lung(p,a,v,b){
   const inner=Math.max(0,-a*d),front=Math.max(0,b)
   const notch=d>0?bell((v-.19)/.51)*inner*(.47+.86*front):0
   p[0]=d*(15.45+.27*v+7.51*notch)+a*(13.23+2.96*v)
   p[1]=144+22.7*v+3.3*bell((v-1)/.23)*abs(a)-2.3*front
   p[2]=.66+b*(13.78+1.3*v)-1.5*v-4.4*notch
   const fissure=v-.1-.47*b-.09*a*d
   const upper=v-.017-.097*a*d
   const groove=Math.max(bell(fissure/.044),d<0&&fissure<-.02?bell(upper/.036)*Math.min(1,(b+.08)*2.6):0)
   p[0]-=.66*a*groove;p[2]-=.61*b*groove
   return 1-.4*groove-.18*inner+.044*sin(12*a+8*b+5*v)
  }
  bulb(rib,0,0,0,1,1,1,lung,59,64)
  // Trace both fissures with a very fine strip on the curved surface.
  function seam(part){
   const points=[]
   for(let j=0;j<=32;j++){
    const t=part?.12+j*.062:-.95+j*.105
    let v=.24
    for(let k=0;k<5;k++){
     const r=sqrt(Math.max(0,1-v*v))
     v=part?.017+.097*r*cos(t):.1+.47*r*sin(t)+.09*r*cos(t)
    }
    const p=[],r=sqrt(1-v*v),a=d*r*cos(t),b=r*sin(t)
    lung(p,a,v,b)
    p[0]+=.36*a;p[2]+=.36*b;points.push(p)
   }
   tube(0x853e4d,points,.156,{edges:6,steps:38})
  }
  seam(0);if(d<0)seam(1)
 })
 yield batch('airway',()=>{
  const col=0xc59580
  rock(col,[[0,115.9,2],[0,124,2],[.24,132,.3],[0,137.5,0]],2.63)
  for(let i=0;i<10;i++){
   const y=116.6+2.04*i
   const p=Array.from({length:15},(_,k)=>{
    const t=k/14*5.31-1.09
    return [2.59*cos(t),y+.06*sin(t),2.57*sin(t)+2.04-2.14*footSoft(122,137,y)]
   })
   tube(0xe2c6ad,p,.44,{edges:6,steps:21})
  }
  for(const d of [-1,1]){
   rock(col,[[0,136.2,0],[d*4,139,-.9],[d*8,140,-1.31],[d*13,142,-2],[d*17,150,-2.7]],t=>2.32-t*1.33)
   twig(col,[[d*8,140,-1.31],[d*12,135,1],[d*16,132,1.8]],1.2)
   twig(col,[[d*14,144,-2.3],[d*15,152,-4],[d*14.1,157,-4]],1.22)
  }
 })

 yield batch('arteries',()=>{
  rock(art,[[.3,147,10],[-.7,139,11],[.1,133,9],[4.3,130,5.8],[7,131,1],[6.41,136,-4],
   [4.1,146,-7],[3.1,164,-7.5],[2.36,184,-6],[1.41,203,-6.8],[.72,218,-5.4]],u=>2.78-1.2*u)
  for(const [x,y,z,X] of [[0,133,9,-6],[2.5,130.6,7,2],[5.31,130.5,4.4,8.4]]){
   rock(art,[[x,y,z],[x-.5,127,z-.83],[X,123,2.59],[X,117.5,2.2]],t=>1.16-t*.41)
  }
  for(const d of [-1,1]){
   rock(art,[[d*6,123,2.6],[d*11,123,2.2],[d*16,121.7,.86],[d*23.5,124.6,.8]],t=>.92-.32*t)
   rock(art,[[1.76,187,-6],[d*5,187.7,-6.3],[d*9,187.1,-6.8],[d*13.8,188-d*2,-7]],.97)
   rock(art,[[.72,217,-5.4],[d*3.6,220,-5.3],[d*8,225,-6.63],[d*13,232,-5.7]],t=>1.51-.34*t)
   // Pulmonary veins.
   for(let j=0;j<2;j++)rock(0xad4747,[[4.2,146.6,4.2],[d*6.2,145.8,2.4],[d*11.9,142+4*j,1.63]],1.02)
  }
  twig(0xbd5646,[[2,175,-6],[.2,178,-.9],[-7,176,3.15],[-12,175,4.63]],1.6)
  twig(0xc0554a,[[1.6,195,-5],[.3,198,-2],[1,205,.34],[-3,211,2.1]],1.28)
 })
 yield batch('veins',()=>{
  rock(vein,[[-5.3,142,8.56],[-5.6,136,8.1],[-5.3,129.2,6.8],[-5.61,124.8,5.92]],2.29)
  rock(vein,[[-3.8,147,6.78],[-3.61,154,2.11],[-3.92,163,-1.88],[-3.11,181,-3.47],[-2.37,198,-4.23],[-2.12,218.51,-4.2]],t=>2.28-.63*t)
  rock(0x5c7799,[[-.7,147.7,11.1],[3.6,143.1,13.37],[5.57,137.2,10.9],[5.32,135.8,6.12]],2.21)
  for(const d of [-1,1]){
   rock(vein,[[-5.6,126.9,6.3],[d*7.47,123.4,5.74],[d*15,123.58,4.03],[d*21,125.8,4.62]],t=>1.64-.69*t)
   rock(vein,[[d*7.47,123.4,5.74],[d*6.74,119.14,5.61],[d*6.7,116,4.4]],1.17)
   rock(vein,[[-2.7,189,-3.69],[d*6.2,188.85,-4.79],[d*11.2,188-d*2.17,-5.54],[d*14,189.5-d*2,-6.3]],1.12)
   rock(vein,[[-2.12,218.5,-4.2],[d*4.1,221,-3.2],[d*8,226,-4],[d*12,232,-3.7]],1.26)
   rock(0x5c7799,[[5.16,136.2,6.48],[d*5.4,138,4.7],[d*7,139,3.75],[d*13,140.9,2]],t=>1.85-.8*t)
  }
 })
 yield batch('esophagus',()=>{
  tube(0xb86258,[[.4,116,-3],[.13,132,-3.9],[-.2,149,-3.4],[1.92,161,-2.4],[4.5,170,1.78],[7.76,174,4.82]],t=>1.71+.44*t,
   {wall:'esophagus',steps:98,edges:16,rough:.032,flat:.87})
 })
 yield batch('diaphragm',()=>{
  bulb(0xb36c62,0,166,0,28.9,1.84,16.76,(p,a,v,b)=>{
   const k=abs(a)
   p[1]+=6.6*k**3+3.7*b*b+3.4*bell(a/.25)-.93*bell((a+.52)/.38)
   return 1+.071*sin(Math.atan2(a,b)*28)
  },51,23)
 })
 yield batch('liver',()=>{
  // Large right lobe, narrow tongue on the left and a falciform cleft.
  bulb(0x8f3936,-8.31,175.45,3.47,20.68,11.84,13.96,(p,a,v,b)=>{
   const h=1-.47*a
   p[1]=174.9+11.35*v*h-4.73*a+2.8*a*a+1.71*b
   p[0]-=.86*b+1.84*v
   p[2]=3.47+12.58*b*(1-.21*a)-1.24*v+2.66*a
   const ridge=bell((p[0]+.84*v-.26)/1.17)*Math.max(0,b)
   p[2]-=1.28*ridge
   return 1-.39*ridge+.04*cos(a*9+3*v)
  },53,38)
  bulb(0x80312f,-6.75,179.24,-4.39,6.8,5.81,4.63,(p,a,v)=>{p[1]+=.91*a-1.83*v})
  surfaceVessel(0xbb8160,[[.37,165.4],[.39,170.1],[-.26,175.6],[-.93,181.94]],.39)
  surfaceVessel(0x8d4143,[[-6,174],[-9,178],[-13.34,181.33],[-16,182.1]],.63,true)
 })
 yield batch('gall',()=>{
  bulb(0x819040,-12.15,186.02,8.58,2.6,5.67,2.9,(p,a,v,b)=>{
   p[0]-=2*v+.21*b;p[2]+=2.1*v;p[0]+=a*v*.51
  })
  rock(0x87944c,[[-10.59,184,7.01],[-9.6,182,5.64],[-6.14,182.7,3.3],[-5.27,188,3.61],[-4.2,192,3.98]],.67)
 })
 yield batch('stomach',()=>{
  bulb(0xdd8578,13.25,179.63,6.1,9.11,10.21,7.69,(p,a,v,b)=>{
   p[0]+=3.1*bell((v+.26)/.72)-5.82*v*v-2.21*v
   p[1]+=.16*b+1.14*a+2.2*bell((a+.6)/.52)
   p[2]+=.74*a-.93*v
   return 1+.054*sin(24*a+5*v+3*b)
  },45,35)
  rock(0xd58171,[[14.6,185.1,6.2],[11.14,187.6,7.1],[6,188,7.14],[1.5,185.9,6],[-3.9,187.99,5.8]],t=>5.38-2.89*t,.89)
  surfaceVessel(0xba574f,[[.5,186.7],[4.28,189.2],[8.4,190.38],[12.8,190.14],[15.21,188.08],[18.36,185.94],[21.61,181.8],[21.93,178.96]],.324)
  surfaceVessel(0xae5151,[[4.15,189.16],[5.98,188.08],[7.42,188.1],[9.04,187.19]],.154)
  surfaceVessel(0xb95751,[[8.29,190.21],[8.94,189.39],[9.22,187.64],[10.52,186.56],[11.13,185]],.182)
  surfaceVessel(0xbe574f,[[14.11,189.04],[14.45,187.23],[13.31,185.06],[13.94,182.7],[13.56,181.31]],.231)
  surfaceVessel(0xb4564f,[[17.61,186.49],[16.06,184.96],[16.3,183.1],[15.04,180.51],[15.17,177.81]],.174)
  surfaceVessel(0xb8615d,[[16.2,183.03],[17.12,181.57],[17.35,179.4],[18.45,178.46]],.095)
  surfaceVessel(0xc35e59,[[20.62,182.93],[19.27,181.8],[19.74,179.02],[18.5,177.54],[18.21,175.36]],.154)
  surfaceVessel(0xb16663,[[9.2,180.15],[10.54,179.56],[10.93,178.11],[12.74,176.46],[13.38,174.09]],.152)
 })
 yield batch('spleen',()=>{
  bulb(0x763b53,22.62,176.42,-2.83,5.13,9.18,6.37,(p,a,v,b)=>{
   p[0]-=2.66*v*v+.73*v;p[2]+=.79*v-1.32*a
   return .91+.11*sin(a*6+v*4)
  })
  twig(0x824256,[[14,181,-3],[17.2,180,-4],[20,178,-2]],.87)
 })
 yield batch('pancreas',()=>{
  const center=u=>[-7.04+25*u,189.05-6.4*u+1.36*cos(u*6.27),2.16-3.86*u]
  const p=Array.from({length:12},(_,i)=>center(i/11))
  tube(0xd59e60,p,u=>3.27-1.65*u,{edges:17,steps:62,fold:14})
  for(let j=0;j<22;j++){
   const u=j/21,[x,y,z]=center(u),r=1.17-.62*u
   bead(j%2?0xd59e69:0xe4b16a,x,y+1.34*sin(j*7.8),z+1.66-.7*u,r*1.8,r*1.89,r*1.45)
  }
 })
 for(const d of [-1,1])yield batch(d<0?'rightKidney':'leftKidney',()=>{
  const y=188.9-d*2.69
  bulb(0xa4443d,d*15.72,y,-7.1,6.21,9.42,5.01,(p,a,v,b)=>{
   const dent=bell(v/.272)*Math.max(0,-a*d)
   p[0]+=d*(2.7*dent+1.28*v-1.96*v*v);p[1]+=.47*b
   return 1-.36*dent+.032*sin(v*9+b)
  },37,26)
  bulb(0xc68d48,d*13.75,y-8.65,-6.2,3.91,2.42,3.65,(p,a,v,b)=>{p[1]+=1.78*abs(a)+.64*b})
  bead(0xebc390,d*12.86,y+.61,-6.51,1.83,2.21,1.46)
 })

 yield batch('bowel',()=>{
  // Two interlocking courses occupy different depth planes. At every
  // overpass the rear strand dips away from its neighbour.
  const duodenum=[[-3.82,187.81,5.77],[-8.42,190,5.11],[-8.97,194.77,3.3],[-5.4,197.8,3.18],[.2,196.8,4.41],[4,194.3,4.01]]
  const course=[[9.6,196.78,1.38],[12.98,202.14,2.2],[8.7,206.61,2.77],[1.3,201.69,2.21],[-6.6,202.2,1.12],[-12,199.79,1.63],
   [-14.89,204.9,2.53],[-10,209.7,2.37],[-3,208,2.98],[3.1,212.5,3.11],[9,211,2.67],[13.22,216.42,2.48],[7.6,219.32,1.23],
   [-.77,216.85,1.27],[-6.53,219.9,2],[-11.43,215.6,2.77],[-15,217.26,6.9],[-11.45,220.32,9.11],[-4.8,223.2,11.17],
   [1,224.81,11.52],[5.12,220.6,11.41],[11.83,221.03,10.33],[14.42,216.2,8.1],[10.2,213.46,8.46],[4.17,214.32,10.27],
   [2.19,207.7,10.58],[6.78,205.8,9.48],[11.51,208.16,9.71],[14.12,203.46,8.49],[8.46,199.29,8.64],[1.64,200.59,9.14],
   [-4,205.26,9.88],[-5.95,211.74,10.23],[-3,216.88,10.87],[-8.92,216.17,9.78],[-12.53,211.84,8.62],
   [-10.48,205.47,8.61],[-13.8,201.21,7.83],[-18.44,206.32,5.03],[-18.24,213.41,4.69],[-20.1,218,5.61]]
  tube(0xd58e78,duodenum.concat(course),u=>2.93+.21*sin(u*53)+.17*cos(u*91),
   {wall:'bowel',steps:538,edges:21,fold:54,rough:.031})
 })
 yield batch('colon',()=>{
  const arc=[[-19.62,220.2,6.46],[-21.86,215.86,6.81],[-21.67,205.3,5.59],[-21.51,195.54,5.36],[-18,192.05,6.4],
   [-12.06,193.4,9.2],[-4,195.13,10.38],[3.9,195.78,10.32],[11.5,194.19,9.72],[18.6,190.7,7.09],[21.62,191.26,4.59],
   [21.1,198.46,5.32],[20.34,210.29,5.41],[20.71,219.08,6.05],[16.4,224.44,5.84],[8.39,225.73,4.31],
   [4.63,221.48,1.1],[-2.49,222.06,-2.17],[-2.43,228.71,-3.21],[.07,235.35,-4.45]]
  tube(0xb97561,arc,u=>3.77+.21*cos(u*18.26)-.82*footSoft(.67,1,u),
   {wall:'colon',steps:398,edges:24,fold:37,rough:.071,flat:.996})
  bead(0xba765f,-20.01,219.11,6.53,4.21,4.5,3.94)
  rock(0xaf6655,[[-20.37,220.66,5.87],[-20.53,224.6,5.3],[-17.94,227.01,4.5],[-16.4,226.42,3.16]],t=>1.25-.58*t)
 })
 yield batch('bladder',()=>{
  for(const d of [-1,1]){
   const y=188.9-d*2.69
   rock(0xc18e5f,[[d*12.15,y,-6.6],[d*10.86,y+4,-5.62],[d*10.18,201,-5.2],[d*9.03,213,-5.63],
    [d*11.72,220,-4.05],[d*10.56,225,-1.06],[d*9.2,233,4.3],[d*7.21,241,6.31],[d*4.16,244,6.67]],.66)
  }
  bulb(0xc8856b,0,238.42,11.12,8.31,8.13,5.18,(p,a,v,b)=>{
   p[0]*=1-.22*v;p[1]+=.75*a*a;p[2]-=1.43*v+1.73*v*v
   return .986+.045*cos(6*a+3*b)*sin(11*v)
  },34,27)
  // A separate lumen from the neck of the bladder to the anterior
  // vestibule. Keep the urinary and genital tracts independently mobile.
  tube(0xc78770,[[0,245.4,8.76],[0,249,7.86],[0,253.5,7.17],
   [0,258.8,7.55],[0,264.4,8.48]],u=>.94+.38*bell(u*6)+.15*bell((u-.57)*8),
   {lumen:true,edges:16,steps:28,rough:.014})
  for(const d of [-1,1]){
   bulb(0xc88c77,d*1.42,261.24,7.68,.45,.94,.51,null,12,9)
   twig(0xcf927e,[[d*1.42,261.24,7.68],[d*1.24,262.78,7.96],[d*1.04,264.14,8.15]],.14)
   twig(0xa95546,[[d*1.56,244.39,11.66],[d*4.75,242,13.9],[d*5.63,239,14.76],[d*5.37,235.68,15.42],[d*3.45,232,14.04]],.197)
  }
 })
 yield batch('ribs',()=>{
  bulb(0xe1c5a1,0,143.4,17.22,3.12,17.62,1.51,(p,a,v,b)=>{
   p[0]*=1-.31*v;p[2]+=.96+.87*v-3.21*v*v
  })
  bulb(0xdac29f,0,127.16,12.73,4.83,4.52,1.81,(p,a,v)=>{p[2]+=1.48*v;p[0]-=.94*a*v})
  rock(cartilage,[[0,157.62,15.68],[0,161.7,14.2],[.51,164.24,12.28]],t=>1.6-1.16*t)
  for(const d of [-1,1]){
   rock(ivory,[[d*1.74,125.5,12.64],[d*7.6,123.7,13.1],[d*14.23,122.35,10.86],[d*21.77,121.87,6.86],[d*26.4,123.56,4.24]],u=>1.1+.42*cos(u*PI*2))
   for(let j=0;j<12;j++){
    const y=118.6+j*4.17,w=[17,23.2,26.47,28.97,30,30.57,30.5,30.61,29.95,28.81,26.2,22.21][j]
    const h=12.6+.186*j+2.54*bell((j-5)/2.55)
    const drop=7.2+5.61*sin(.19*j)
    const end=[2.73,2.72,2.72,2.71,2.68,2.62,2.56,2.4,2.24,2.09,1.53,1.24][j]
    const points=Array.from({length:18},(_,k)=>{
     const t=.135+(end-.135)*k/17
     return [d*w*sin(t),y+drop*(.5-.5*cos(1.18*t))+.64*sin(t*2.11),
      .5-h*cos(t)+(1.97+1.73*bell((j-4)/2.63))*sin(.79*t)+2.31*footSoft(1.26,2.37,t)]
    })
    points[0]=[d*2.04,y,-11.55]
    points[1][2]=Math.max(-14.06,points[1][2])
    tube(ivory,points,u=>.89+.16*sin(u*PI)+.21*bell((u-.1)/.12),
     {edges:9,steps:31,flat:.91,rough:.016})
    if(j>=10)continue
    const [x,b,z]=points.at(-1),ty=126.85+5.18*Math.min(j,6)
    const join=j<7?2.03:3.23+(j-6)*2.54
    const tz=14.63+3.18*sin(Math.min(PI,j*.446))-.57*Math.max(0,j-6)
    rock(cartilage,[[x,b,z],[.75*x+d*.25*join,b-.7,z+.68],
     [d*join+(x-d*join)*.29,ty+(b-ty)*.32,tz+.31],[d*join,ty,tz]],t=>1.03-.14*t)
   }
  }
 })
 yield batch('spine',()=>{
  for(let j=0;j<19;j++){
   const y=117.82+4.16*j+.072*j*j,z=-11.81+.94*cos(j*.49),r=3.22+.076*j
   const height=1.82+.071*j
   rock(ivory,[[0,y-height,z],[0,y,z],[0,y+height,z]],u=>r*(.94+.06*cos(2*u*PI)),.87)
   if(j<18)bead(0xad9586,0,y+height+.19,z,r*.985,.66,2.86)
   for(const d of [-1,1])rock(ivory,[[d*1.16,y,z-.64],[d*3.07,y,z-1.2],[d*5.18,y+.72,z-2.03]],t=>1.32-.54*t)
   bead(ivory,0,y+.53,z-3.07,1.54,1.71,1.79)
  }
 })
 // The pelvic inlet opens towards the abdomen. Place the rami around
 // each obturator opening and wrap a thin concave cup into the ilium.
 yield batch('pelvis',()=>{
  const rim=0xe3c9a4,antrum=0xc5ad94
  for(const d of [-1,1]){
   const X=(x,y,z)=>[d*x,y,z]
   const wing=[
    [23,209.3,-6.5,0,0,0],[20.8,211.4,-6.7,6,4.1,1.28],
    [19,215,-7.3,10.8,6.8,1.85],[19.6,220,-7.1,12.4,9.4,2.3],
    [20.5,227,-6.7,10.8,10.3,2.15],[21,232,-6,8.01,8.6,2.05],
    [19.85,238,-4.19,4.6,6.8,3.07],[19.7,244,-2.77,3.83,5.99,3.87],[20.4,250,-1.9,0,0,0]]
   const N=wing.length-1
   lathe(49,54,(u,t,cap)=>{
    const at=u*N,j=Math.min(N-1,at|0),v=at-j
    const sample=k=>{
     const a=wing[Math.max(0,j-1)][k],b=wing[j][k],c=wing[j+1][k],e=wing[Math.min(N,j+2)][k]
     return b+.5*v*(c-a+v*(2*a-5*b+4*c-e+v*(3*(b-c)+e-a)))
    }
    const a=cap?0:cos(t),b=cap?0:sin(t),w=sample(3),l=sample(4),thick=sample(5)
    const crest=bell((u-.33)*3.55)*footSoft(0,.2,u)*footSoft(1,.83,u)
    const bowl=(1-a*a)*crest
    // Broaden the crest on the blade itself. A swept, separate tube
    // does not stay attached where the iliac fossa curves inwards.
    const edge=bell((u-.106-.18*a*a-.037*a)*11)*footSoft(0,.11,u)
    const lip=edge*(.78+.4*a*a)
    const r=thick*(1+.48*lip)
    const x=sample(0)+w*a+2.93*bowl-r*b*.74+.43*lip*a
    const y=sample(1)+a*(4*crest+1.42*bell((u-.6)*5)*footSoft(1,.88,u))-.44*edge
    const z=sample(2)+l*a-4.28*bowl+r*b*.76+.51*lip*a
    // Recess the ilium beneath the lateral face of the socket.
    const well=footSoft(8.03,4.26,Math.hypot(y-245.22,(z+1.19)*1.08))
    return vertex(X(x-well*Math.max(x-17.9,0),y,z),edge>.62?rim:ivory,.986-.13*b*bowl+.038*edge)
   },d>0)
   // Superior ramus and the ischiopubic arch remain separate spans.
   tube(ivory,[X(20.12,244,-1),X(17.32,244.48,3.21),X(11.6,245.54,8.77),
    X(6.88,246.65,12.83),X(2.45,247,14.02),X(.94,248.9,13.88)],
    u=>2.18+.84*cos(2*PI*u)+.67*bell((u-.34)*6),{edges:19,steps:38,rough:.027})
   tube(ivory,[X(20.15,245.35,-2.22),X(18.29,249.86,-5.9),X(16.51,256.71,-8.7),
    X(15.03,260,-6.53),X(11.32,258.03,.68),X(6.18,254.4,9.3),X(2.03,252.17,13.19),X(1.25,250.68,13.94)],
    u=>1.71+1.61*bell((u-.34)*6.2)+1.36*bell(u*4.7)+.34*bell((u-1)*12),{edges:20,steps:42,rough:.032})
   bead(ivory,d*15.31,258.53,-8.4,3.13,3.97,3.13)
   // The medial fundus and the lateral articular surface share one
   // ring. Sweep back into the hollow so the cup has a closed rim.
   lathe(24,36,(u,t,cap)=>{
    const outer=u<.61,h=outer?u/.61:(1-u)/.39
    const r=cap?0:sin(1.571*h),notch=bell((cos(t)-.89)*5.4)*bell((sin(t)+.45)*4)
    const x=outer?16.34+6.58*(1-cos(1.571*h)):18.7+4.22*h*h
    const y=245.22+6.5*r*cos(t),z=-1.19+6*r*sin(t)
    return vertex(X(x-.84*r*notch-.11*(y-245),y,z),outer?ivory:antrum,outer?.98:.62+.48*r)
   },d<0)
   rock(cartilage,[X(7.61,214.73,-12.11),X(8.1,219.67,-14.02),X(9.19,225.89,-15.06)],1.73)
  }
  bulb(cartilage,0,249.73,14.21,.98,3.2,1.96,null,16,10)
 })
 yield batch('sacrum',()=>{
  // Concave anterior sacral face, paired foramina and tapered apex.
  bulb(ivory,0,228.44,-14.45,9.06,12.89,4.06,(p,a,v,b)=>{
   p[0]*=1-.369*v
   const x=abs(p[0])
   p[2]+=-4.36*v+2.3*v*v+2.11*a*a
   const band=bell((x-(4.56-1.93*v))/.982)
   const pits=band*(bell((v+.515)*11)+bell((v+.165)*11)+bell((v-.155)*12)+bell((v-.444)*13))
   // The anterior transverse crests widen near the paired foramina.
   // Displace the actual surface, tapering the two fields at the seam.
   const wave=v+.037*x*x/17
   const fold=bell((wave+.373)*21)+bell((wave+.019)*24)+bell((wave-.308)*22)+bell((wave-.566)*24)
   const ridge=fold*footSoft(1.02,.27,x/(5.1-2.12*v))
   const dorsal=bell(x/1.63)*footSoft(.9,.52,abs(v))*(1.36+.39*cos((v+.5)*19.3))
   p[2]+=b>0?b*(.51*ridge-2.17*pits):b*(dorsal-1.34*pits)
   return 1-.62*pits+.055*ridge
  },84,52)
  for(let j=0;j<4;j++)bead(ivory,.06*j,241.02+1.98*j,-16.47+.47*j+.18*j*j,2.33-.45*j,1.87-.22*j,1.87-.31*j)
 })
 yield batch('uterus',()=>{
  // Pear-shaped body inclined towards the bladder, between it and the
  // rectum. Each tube curves freely over its own adnexal attachment.
  const wall=0xc5706b
  bulb(wall,0,239.15,1.08,6.86,10.1,4.13,(p,a,v,b)=>{
   p[0]*=.9-.37*v
   p[2]+=-2.86*v+.86*v*v+.32*a
   p[1]-=.8*a*a
   return .983-.068*a*a+.038*sin(16*a+v*3)
  },36,30)
  vaginalWall()
  // Follow the inner surface of the pubic arch. The paired crura
  // converge anteriorly, above the independent urethral outlet.
  tube(0xb65f69,[[0,256.34,13.08],[0,257.73,14.15],[0,260.2,13.42],[0,262.8,12.54]],
   u=>1.01-.26*u,{edges:16,steps:17,rough:.016})
  bulb(0xbf7377,0,262.92,12.09,.93,1.22,1.04,null,17,12)
  // The perineal body lies behind the vestibule. The transverse
  // muscles meet here and fan out towards the ischial tuberosities.
  bulb(0xc18b77,0,262.13,-2.08,1.76,1.49,1.23,null,17,12)
  for(const d of [-1,1]){
   tube(0xa55b69,[[d*11.83,260.6,.69],[d*8.12,258.61,5.42],
    [d*5.23,257.21,10.22],[d*2.05,256.44,12.63],[d*.43,256.41,13.12]],
    u=>.62+.61*bell((u-.41)*3),{edges:13,steps:24,rough:.019})
   tube(0xac6274,[[d*3.88,261.3,.59],[d*3.96,261.8,3.11],[d*3.3,261.35,6.71],
    [d*2.46,260.11,9.49],[d*1.07,258.92,11.77]],
    u=>.54+.87*bell((u-.24)*3.4),{edges:15,steps:22,rough:.023})
   bulb(0xca897f,d*3.16,263.36,-.38,.89,1.12,1.03,null,13,10)
   twig(0xc28079,[[d*3.16,263.36,-.38],[d*2.38,263.87,.87],[d*1.61,264.4,1.76]],.24)
   tube(0xa65950,[[d*.55,262.39,-2.09],[d*4.67,262.6,-2.26],
    [d*9.76,261.36,-3.92],[d*13.87,260,-5.97]],u=>.44+.52*bell((u-.49)*3),
    {flat:.63,edges:12,steps:19,rough:.016})
   // Bulbospongiosus and ischiocavernosus follow separate arcs.
   // Leave a window between them over the bulb and its gland.
   tube(0xb66457,[[d*.79,262.4,-1.98],[d*4.65,262.63,-.31],
    [d*5.22,262.23,3.83],[d*4.69,261.96,7.44],[d*2.7,260.32,10.82],[d*.85,259.15,12.53]],
    u=>.43+.67*bell((u-.52)*3.1),{flat:.57,edges:13,steps:23,rough:.014})
   tube(0xa85b52,[[d*13.85,260.41,-4.92],[d*12.57,261.11,.91],
    [d*9.52,259.69,5.37],[d*6.55,258.18,9.36],[d*2.44,257.55,12.78]],
    u=>.42+.71*bell((u-.39)*3.3),{flat:.72,edges:13,steps:23,rough:.018})
   const path=[[d*4.77,232.78,3.29],[d*8.48,231.59,2.98],[d*10.31,232.18,1.35],
    [d*12.36,231.77,.46],[d*14.06,233.49,-.88],[d*14.04,236.38,-1.55]]
   tube(0xcb786c,path,t=>.51+.37*t+.28*bell((t-.83)*8),{lumen:true,edges:14,steps:27})
   for(let j=0;j<6;j++){
    const r=PI*j/3
    twig(0xcf766d,[path.at(-1),[d*(14.01+.83*sin(r)),237,-1.61+cos(r)],
     [d*(13.29+1.36*sin(r)),238.61+.39*sin(3.4*r),-1.76+1.5*cos(r)]],.34)
   }
   for(let j=0;j<3;j++){
    const x=3.9+j*.88
    twig(j===2?0x874a54:0xae474b,[[d*1.74,247,.15],[d*3.69,241,2.97-j*.8],[d*x,238,4.11-j*.91],
     [d*(x+.12),235.2,4.66-j*1.19],[d*3.41,232.1,5.33-j*.81]],.155)
   }
  }
 })
 for(const d of [-1,1])yield batch(d<0?'rightOvary':'leftOvary',()=>{
  const y=238.21-.56*d
  bulb(0xd7a990,d*10.58,y,-1.78,2.79,4.45,2.19,(p,a,v,b)=>{
   p[0]-=d*v*1.58;p[2]+=.38*v+.14*cos(6*a)*sin(8*v)
   return .991+.066*cos(6*a+3*b)*sin(7*v)
  },25,19)
  for(let j=0;j<5;j++){
   const v=(j-2)*.32,t=.34+j*2.38,r=sqrt(1-v*v)
   bead(0xd9b499,d*(10.58-v*1.58+2.24*r*cos(t)),y+4.45*v,-1.78+.38*v+1.82*r*sin(t),.76,.8,.69)
  }
  twig(0xad5054,[[d*8.91,y+2,-.06],[d*9.47,y+1.3,.32],[d*10.14,y-.56,.46],[d*11.8,y-2.39,-.06]],.27)
 })
 yield batch('rectum',()=>{
  const path=[[.07,235.35,-4.45],[.85,237.96,-6.44],[-1.52,242.7,-7.92],
   [-1.34,246.3,-8.14],[.81,250,-7.97],[.88,254.61,-7.01],[.42,258.13,-5.08],[0,261,-5.3]]
  tube(0xb66d60,path,u=>2.96+1.27*bell((u-.63)*4.6)-1.14*bell((u-1)*8),{lumen:true,steps:64,edges:28,fold:5,rough:.021})
  for(const d of [-1,1])twig(0x884849,[[d*.4,238,-3.07],[d*1.74,244,-4.95],[d*2.62,250.64,-4.56],[d*1.71,254.39,-3.36],[d*.62,259.47,-3.54]],.22)
 })
 return all
}
