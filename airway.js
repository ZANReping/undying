// Cervical study, in the same local coordinates as the dental arches.
// +Y caudal, +Z anterior. The pharynx is shared above the epiglottis,
// then the larynx slopes anteriorly while the oesophagus stays behind.
function cervicalStudy(T,kit,batch){
 const {grid,ball,tube}=kit,{PI,cos,sin,abs,exp,pow}=Math,tau=2*PI
 const pale=0xe5cdb4,pink=0xbb7077,vein=0x65405b,light=0xd69489
 const highlight=0x534348
 function duct(stations,steps,segments,outer,inner,wall,fold,count,mask=null,fork=0){
  // A continuous double wall, not a tube with caps across its lumen.
  // Each station includes the centre and both elliptical radii.
  const curve=new T.CatmullRomCurve3(stations.map(t=>new T.Vector3(t[0],t[1],t[2])))
  const rows=[]
  for(let i=0;i<=steps;i++){
   const v=i/steps,t=v*(stations.length-1),a=Math.min(stations.length-2,Math.floor(t))
   const p=curve.getPoint(v),d=curve.getTangent(v)
   const rx=lerp(stations[a][3],stations[a+1][3],t-a)
   const rz=lerp(stations[a][4],stations[a+1][4],t-a)
   // The bronchial axes turn laterally as well as posteriorly. Build
   // both axes normal to the local tangent to preserve the calibre of
   // a sloping tube when viewed through the lumen.
   const l=Math.hypot(d.x,d.y)||1
   const right=new T.Vector3(d.y/l,-d.x/l,0)
   const front=new T.Vector3().crossVectors(right,d).normalize()
   rows.push({p,right,front,rx,rz})
  }
  function point(u,v,inset){
   const {p,right,front,rx,rz}=rows[Math.round(v*steps)]
   const angle=2*PI*u,flute=.5+.5*cos(count*angle+.53*sin(7.51*v))
   const longitudinal=.027*sin(19*PI*v+sin(5*angle))
   const r=wall*inset+inset*fold*flute+longitudinal
   let x=(rx-r)*sin(angle),z=Math.max(.12,rz-r)*cos(angle)
   if(mask)z=mask(x,z,v,rx,rz,inset)
   const pt=[p.x+x*right.x+z*front.x,p.y+x*right.y+z*front.y,p.z+z*front.z,
    .954+longitudinal-.22*inset*flute+.054*sin(angle*3+v*14)+.026*cos(53*angle+v*11)]
   if(fork&&v<.33){
    // The inlet of each daughter tube is half the parent's ellipse.
    // The joining chord forms the carina and fans out to a round airway.
    const q=(fork>0?u:1-u)*1.5,f=footSoft(.001,.33,v),phase=PI*Math.min(1,q)
    const x=q>1?inset*.25*sin(2*PI*(q-1)):(3.23-.44*inset)*sin(phase)
    const z=(2.24-.44*inset)*(q>1?4*q-5:cos(phase))
    pt[0]=lerp(fork*x,pt[0],f)
    pt[1]=lerp(75.48+.29*(q>1?sin(2*PI*(q-1)):0),pt[1],f)
    pt[2]=lerp(-18.89+z,pt[2],f)
   }
   return pt
  }
  grid(segments,steps,outer,(u,v)=>point(u,v,0))
  grid(segments,steps,inner,(u,v)=>point(1-u,v,1))
  for(const end of [0,1])grid(segments,2,light,(u,v)=>point(u,end,v))
  kit.shell(4)
 }
 // Mucosa and the floor of the mouth. The paired arches frame each
 // tonsil. The posterior tongue is textured with a V of larger papillae.
 for(const s of [-1,1]){
  tube(pink,[[0,21.6,4.3],[s*4.4,21,4],[s*7,22,4],[s*8.7,26.7,6.7]],v=>.72+.43*sin(PI*v),24,11)
  tube(0x9b545e,[[s*2.6,21.8,3.2],[s*6,22.4,2.26],[s*7.67,24.8,1.63],[s*6.9,29.63,.19]],.72,24,10)
  ball(0xb8656e,s*7.8,25.57,4.09,1.26,2.62,1.66,(l,h,d)=>[
   s*7.8+l*1.28,25.57+h*2.62,4.09+d*1.66,.92+.09*sin(h*19)*cos(l*14)])
  for(let i=0;i<5;i++){
   const x=.79+1.22*i
   ball(0xc2877d,x*s,25.99+.018*x*x,6.87+x*.48,.367,.22,.41,null,11,7)
  }
  tube(vein,[[s*4.5,30.9,4.6],[s*3.4,32.1,7.8],[s*2.8,33.08,11.9],[s*2,32.56,16.5]],.2,19,8,.39)
 }
 ball(0x9e4859,0,30,3.47,7.04,3.4,5.65)
 tube(pink,[[0,32,17.6],[0,33.15,16],[0,33.45,13]],.7,10,8)
 batch('arches','腭舌弓 · 腭咽弓 · 腭扁桃体',42,highlight)
 for(const s of [-1,1]){
  for(let i=0;i<14;i++){
   const a=i*2.38,r=Math.sqrt(i/13)
   ball(0xc79771,s*(18.75+1.79*r*cos(a)),21.85+5.26*r*sin(a),4.6+3.29*cos(a)*r,
    2.31,2.29,2.03,null,13,9)
  }
  tube(0xe2b186,[[s*19.6,22,4.2],[s*19.49,23.52,11],[s*16.7,24.3,14],[s*13.77,25.8,14]],.39,30,9)
  ball(0xc69673,s*9.4,33.49,4.3,3.76,2.41,4.44)
  ball(0xe5ba8c,s*5.43,32,14,1.38,1.31,4.1)
  tube(0xf0c59a,[[s*10,32,5],[s*7,32.58,9],[s*4.23,32.94,13],[s*1.4,32.9,17]],.34,20,8,.63)
 }
 batch('glands','腮腺 · 下颌下腺 · 舌下腺及导管',26,0x302722)
 // Give the open-backed arcs real thickness so the side cut shows a
 // lining, a wall and a separate lumen even when viewed straight on.
 function sheet(n,m,color,fn){
  grid(n,m,color,(u,v)=>fn(u,v,0),false)
  grid(n,m,color,(u,v)=>fn(1-u,v,1),false)
  for(const end of [0,1]){
   grid(n,2,color,(u,v)=>fn(u,end,v),false)
   grid(m,2,color,(u,v)=>fn(end,u,v),false)
  }
  kit.shell(6)
 }
 // Posterior wall and lateral recesses. The anterior window opens
 // into the mouth and the paired nasal passages.
 sheet(50,40,pink,(u,v,d)=>{
  const a=PI*(.35+1.30*u),width=6.52+2.04*sin(PI*v)-3.13*pow(v,6)
  const y=10.9+26.46*v,z=1.84-5.86*pow(v,3)
  return [(width+.61*d)*sin(a),y,z+(6.04-2.75*v+.73*d)*cos(a),.86+.081*cos(a*16+v*4)+.06*cos(v*54)]
 })
 for(const s of [-1,1]){
  tube(0x9f5362,[[s*7.51,15.35,.4],[s*7.91,21.2,.2],[s*7.29,28.4,-.6],[s*4.2,35.8,-3.6]],.72,24,11)
  for(let j=0;j<3;j++)tube(0xc57972,[[s*(3.2+j*.68),12+j*2.68,3],[s*(3.6+j*.59),12.5+j*2.53,10],
    [s*(4.67+j*.55),14+j*2.52,15],[s*(4+j*.63),14.8+j*2.49,18]],.94,22,10,.61)
 }
 // The thin septal plate ends at the hard palate, with the anterior
 // cartilage slanting forward from the nasal bridge.
 grid(40,40,0xdc9f8c,(u,v)=>{
  const angle=tau*u,w=sin(angle),d=.5+.5*Math.sign(w)*pow(abs(w),.45)
  const rim=pow(Math.max(0,sin(v*PI)),.3)
  const rear=1.68+1.5*pow(1-v,2),front=13.61+6.78*footSoft(.03,.89,v)
  return [.44*rim*cos(angle),9.71+9.18*v+.51*d,d*(front-rear)+rear,.92+.046*sin(11*d)]
 })
 batch('pharynx','鼻咽 · 口咽 · 喉咽',37,highlight)
 // Leaf blade of epiglottis; a lower stalk seats behind the hyoid.
 grid(32,24,0xdfa08e,(u,v)=>{
  const a=tau*u,k=.42+2.28*pow(Math.max(.0004,sin(PI*pow(v,.66))),.71)*(1.29-.81*v)
  const x=k*cos(a)
  return [x,29.6+8.07*v,-1.01+3.19*v+.36*sin(a)+.092*x*x,.93+.061*cos(a)]
 })
 const hyoid=Array.from({length:25},(_,i)=>[5.54*sin((i-12)*.136),34.3+.3*cos(i*.34),2.54+3.6*cos((i-12)*.136)])
 tube(0xeadabc,hyoid,.57,30,10)
 for(const d of [-1,1]){
  ball(light,d*2.38,36,.02,.84,1.49,.9)
  tube(0xecc7ad,[[d*2.46,35.1,-1.13],[d*1.14,35.34,1.81],[d*.14,35.3,3.1]],.48,19,10)
  tube(0xebe1d3,[[d*1.96,36.66,-1.12],[d*.69,36.52,1.86],[d*.14,36.51,3.24]],.336,20,11)
 }
 batch('epiglottis','舌骨 · 会厌 · 声襞',46,highlight)
 // The laryngeal vestibule narrows at the vocal folds, then opens
 // through the cricoid into the trachea. Its lining keeps an actual
 // air passage on a sagittal cut, including between the two folds.
 const laryngealWall=[
  [0,32.12,.12,2.87,2.26],[0,33.62,.56,2.52,2.21],
  [0,34.72,.92,2.33,2.06],[0,35.47,.94,1.95,1.94],
  [0,35.98,.95,2.18,2.12],[0,36.59,.94,1.54,2.15],
  [0,37.24,.93,2.16,2.35],[0,38.44,.66,2.89,2.73],
  [0,39.22,.53,2.92,2.67],[0,40.18,.19,2.82,2.53]]
 duct(laryngealWall,50,40,0xad585c,0x994854,.37,.09,8)
 // The paired piriform recesses run down either side of the inlet
 // towards the cervical oesophagus. Their inner rims form the
 // aryepiglottic folds, with a slight eminence at each cartilage.
 for(const side of [-1,1]){
  grid(22,28,0xb36a6b,(u,v)=>{
   const a=PI*(.12+.81*u),w=2.41-.84*v
   const x=side*(3.74+w*cos(a)+.93*sin(v*PI)-1.35*v*v)
   const y=29.22+7.33*v+.49*cos(a)
   const z=-1.16-3.64*v+1.74*sin(a)+.24*sin(PI*u*3)
   return [x,y,z,.78+.18*cos(a*2)+.061*cos(PI*v*9+u)]
  },false)
  tube(0xcb827e,[[side*2.05,30.28,-.44],[side*2.85,32.23,-.38],[side*2.57,34.58,-1.16],
   [side*1.99,35.24,-2.05]],v=>.27+.21*exp(-81*(v-.77)**2),26,9)
 }
 // Thyroid and cricoid cartilage. Leave the posterior margin open.
 sheet(40,14,0xdabfa6,(u,v,d)=>{
  const a=(u-.5)*4.52
  return [(4.37-.58*d)*sin(a),33.94+5.5*v-1.36*(1-v)*abs(sin(a)),
   1.36+(3.55-.5*d)*cos(a)-v*.82+.43*exp(-a*a*28),.83+.11*v+.046*sin(a*11)]
 })
 duct([[0,38.19,.68,3.42,3.16],[0,39.43,.64,3.51,3.08],[0,40.28,.19,3.02,2.74]],12,40,pale,pink,.61,.06,9)
 for(const s of [-1,1]){
  tube(pale,[[s*3.63,34,-.78],[s*3.74,32.2,-1.73],[s*3.49,31.44,-2.19]],.48,14,9,.4)
  ball(0x92493e,s*4.08,44.59,-2.09,1.87,5.09,2.71,(x,y,z)=>[
   s*4.08+1.87*x+.47*s*y,44.59+5.09*y,-2.09+2.71*z-4.09*y,.91+.061*sin(z*14)*sin(x*16)])
 }
 tube(0xa9544b,[[-4,44,-1.24],[0,44,1.91],[4,44,-1.24]],1.36,18,10)
 batch('larynx','喉软骨 · 环状软骨 · 甲状腺',27,0x322428)
 // Flexible posterior membrane, posteriorly open C-rings. The lower
 // endpoint is shared by the thoracic bronchial model at the carina.
 const air=[[0,40.16,.2,2.82,2.53],[0,44.6,-1.53,2.79,2.62],[.06,50.2,-5.44,2.76,2.55],
   [.18,55.4,-9.43,2.73,2.54],[.14,60,-12.78,2.7,2.49],[.08,65,-15.67,2.65,2.47],
   [0,70,-18.13,2.61,2.39],[0,73.5,-18.84,2.83,2.34],[0,75.48,-18.89,3.23,2.24]]
 const flat=(x,z,t,rx,rz,inset)=>Math.max(z,-(.84+.16*footSoft(.86,1,t))*(rz-inset*.48))
 duct(air,100,48,0xc98a7a,0xb06967,.44,.061,14,flat)
 function rings(stations,number,from,to,size,bronchus=false){
  const path=new T.CatmullRomCurve3(stations.map(t=>new T.Vector3(...t)))
  for(let j=0;j<number;j++){
   const f=lerp(from,to,(j+.5)/number),u=path.getUtoTmapping(f)
   const m=path.getPoint(u),d=path.getTangent(u)
   const l=Math.hypot(d.x,d.y),ax=d.y/l,ay=-d.x/l
   const k=u*(stations.length-1),i=Math.floor(k)
   const rx=lerp(stations[i][3],stations[i+1][3],k-i)+.054
   const rz=lerp(stations[i][4],stations[i+1][4],k-i)+.04
   // The hyaline bands are flatter across their width than a wire.
   // Their tips stop short of the posterior trachealis muscle.
   grid(9,36,bronchus?0xd9bca5:0xe2ceb8,(a,v)=>{
    const t=(v-.5)*(5.03+.067*cos(j*3)),c=cos(2*PI*a),b=sin(2*PI*a)
    const h=size*(1+.087*sin(j*3+t*2))*Math.min(1,.23+8*Math.sqrt(v*(1-v)))
    const x=sin(t)*(rx+.53*h*c),z=cos(t)*(rz+.53*h*c)
    const along=b*h+.063*cos(t*3+j)
    return [m.x+ax*x-d.x*d.z/l*z+d.x*along,m.y+ay*x-d.y*d.z/l*z+d.y*along,
     m.z+l*z+d.z*along,.94+.09*c+.04*cos(3*t+j)]
   })
  }
 }
 rings(air,18,.013,.942,.538)
 const conduit=new T.CatmullRomCurve3(air.map(t=>new T.Vector3(...t)))
 for(const s of [-1,1]){
  // Longitudinal fibres mark the edges of the posterior membrane.
  const path=[]
  for(let i=0;i<=27;i++){
   const t=.946*i/27,m=conduit.getPoint(t),d=conduit.getTangent(t)
   path.push([m.x+1.55*s,m.y+2.11*d.z,m.z-2.11*d.y])
  }
  tube(0x944957,path,.147,40,7)
  const right=s<0
  const stem=[[s*1.45,75.48,-18.89,1.71,1.94],[s*2.59,77.46,-19.27,1.93,1.89],
   [s*(right?5.02:5.84),right?81.4:79.88,-19.97,1.84,1.79],
   [s*(right?9.32:11.46),right?85.3:82.7,-20.38,1.7,1.64],
   [s*14,right?88.08:84.46,-20.5,1.49,1.46]]
  duct(stem,36,36,0xc88775,0x9c5052,.34,.087,10,null,s)
  rings(stem,7,.31,.98,.407,true)
 }
 batch('trachea','气管腔 · C 形软骨环 · 隆嵴与主支气管',49,highlight)
 const gut=[[0,34.5,-5.19,3.93,2.26],[0,38,-5.01,2.88,1.86],[-.19,41.6,-5.72,2.33,1.48],
  [-.42,46,-8.77,2.22,1.63],[-.69,51,-12.61,2.17,1.67],[-.51,56,-16.1,2.08,1.63],
  [-.29,61.45,-19.54,2.19,1.81],[.11,67,-21.86,2.17,1.8],[.37,72,-23.54,1.92,1.52],
  [.11,76.8,-23.86,2.08,1.64],[.03,83,-24.07,2.15,1.67]]
 duct(gut,100,56,0xbb6563,0x9c424b,.48,.657,7)
 const es=new T.CatmullRomCurve3(gut.map(t=>new T.Vector3(...t)))
 for(let i=0;i<12;i++){
  const curve=[]
  for(let j=0;j<=25;j++){
   const k=j/25,c=es.getPoint(k),d=es.getTangent(k)
   const a=2*PI*i/12+.095*sin(j*.92+i)
   curve.push([c.x+(1.99+.92*exp(-k*12))*sin(a),c.y-d.z*1.61*cos(a),c.z+d.y*1.61*cos(a)])
  }
  tube(0xc87970,curve,.088,32,6)
 }
 batch('cervicalEsophagus','食管 · 纵行肌束与皱襞',37,highlight)
}

// Both the geometry and contact solver use the same coordinates. Depth
// is in scene units, while X and Z are normalized to the two fitted radii.
const airwayCourses=[
 {key:'trachea',label:'气管',kind:'airway',cx:0,cz:.321,w:.203,h:.181},
 {key:'oesophagus',label:'食管',kind:'gullet',cx:-.051,cz:-.098,w:.172,h:.087}
]
const airwayLength=10.64,airwayLip=.161
function airwayBend(depth){
 return .063*depth+.126*footSoft(0,3.3,depth)
}
// The upper and lower rims are fitted to each *posed* chart. Invert a
// two-variable least-squares fit of the inner loop rather than referring
// to the unposed head; a turned fragment keeps both lumens lined up.
function makeAirwayRims(T,model,sections,geo){
 const sockets=[],P=geo.attributes.position.array,UV=geo.attributes.section.array
 const frames=[new T.Matrix4(),new T.Matrix4()]
 let valid=0
 const C=new T.Vector3(),a=new T.Vector3(),b=a.clone(),z=a.clone(),x=a.clone(),up=a.clone(),r=a.clone()
 function create(){
  const kit=neuroKit(T)
  const {cos,sin,PI}=Math
  // The lower stump recedes toward the chest, while the upper channels
  // continue straight into the head. Bend every course (including the
  // cartilage and the blind end) together, without moving the lip.
  function lining(lower){
   const grid=(n,m,color,fn,wrap)=>kit.grid(n,m,color,(u,v)=>{
    const p=fn(u,v),depth=Math.max(0,-p[1])
    if(lower)p[2]-=airwayBend(depth)
    return p
   },wrap)
   for(const {kind,cx,cz,w,h} of airwayCourses){
    const wind=kind==='airway'
    const path=(u,v,rim=0)=>{
     const t=2*PI*u,depth=1-v
     const fold=wind?.018*cos(t*19+v*3):.208*cos(t*7+v*2)
     const taper=1+.037*sin(7*PI*v)+fold
     const k=rim||taper
     return [cx+sin(t)*w*k,rim?.154-.91*(rim-1.1)**2:-airwayLength*v+airwayLip,cz+cos(t)*h*k,
      (rim?.91:depth*depth*.89+.065)*(.94+.06*sin(t*11+v))]
    }
    grid(52,30,wind?0xba7370:0xb45d65,(u,v)=>path(u,v))
    grid(52,6,wind?0xe1bda0:0xcf7c76,(u,v)=>path(u,0,1+v*.51))
    grid(52,4,0x341525,(u,v)=>path(u,1,0).map((p,i)=>i===0?lerp(p,cx,v):i===2?lerp(p,cz,v):p))
    if(wind)for(let i=0;i<3;i++)grid(30,7,0xe1bda0,(u,v)=>{
     const t=(u-.5)*5.12,h=-2.9*i-1.68+.19*sin(v*2*PI),s=.992+.044*cos(v*2*PI)
     return [cx+sin(t)*w*s,h,cz+cos(t)*.181*s,.52/(i+1)]
    },false)
   }
   const surface=kit.mesh('颈部 · 气管和食管内壁',44,0x362522)
   surface.raycast=()=>{};surface.matrixAutoUpdate=false
   return surface
  }
  const first=lining(false),second=lining(true)
  sections.windows?.bind(first,4);sections.windows?.bind(second,5)
  sockets.push(first,second)
  model.add(first,second)
 }
 function update(inside){
  valid=0
  for(const m of sockets)m.visible=false
  if(inside||!neckJoint.mark)return
  for(const piece of sections.pieces){
   if(piece.kind!==5||piece.r<6||wasteAt(0,neckLine,piece.side))continue
   const i=+piece.side.free
   C.fromArray(P,piece.centre*3)
   a.setScalar(0);b.setScalar(0)
   let xx=0,zz=0,xz=0
   for(const p of piece.loop){
    const k=(p.rings.find(row=>row.t<=.53)||p.rings.at(-1)).v
    const u=UV[4*k],v=UV[4*k+1]
    r.fromArray(P,k*3).sub(C)
    a.addScaledVector(r,u);b.addScaledVector(r,v)
    xx+=u*u;zz+=v*v;xz+=u*v
   }
   const den=xx*zz-xz*xz
   if(den<.01)continue
   x.copy(a).multiplyScalar(zz).addScaledVector(b,-xz).divideScalar(den)
   z.copy(b).multiplyScalar(xx).addScaledVector(a,-xz).divideScalar(den)
   up.crossVectors(z,x).normalize().multiplyScalar(i?-1:1)
   frames[i].makeBasis(x,up,z).setPosition(C)
   valid|=1<<i
   if(!s.detail)continue
   if(!sockets.length)create()
   const m=sockets[i]
   m.matrix.copy(frames[i]);m.matrixWorldNeedsUpdate=true;m.visible=true
  }
 }
 return {sockets,update,frame(free){return valid&(1<<+free)?frames[+free]:null}}
}
// A recessed vestibule behind the existing incisor rig. Its front ring
// stays inside the fitted lips; deeper rows broaden toward the molars.
function makeVestibule(T,skull,face){
 const kit=neuroKit(T),{grid,ball,tube}=kit,pi=Math.PI
 grid(42,16,0x642534,(u,v)=>{
  // Past the molars the channel turns in toward the pharynx. Keep
  // the vestibule inside the angle of the jaw when it drops.
  const angle=pi*2*u,x=(6.1+2.5*v-.87*footSoft(.57,1,v))*Math.cos(angle)
  const rise=(4.12+1.62*v)*Math.sin(angle)
  const floor=1.43*v*v*footSoft(1,5,rise)
  return [x+.57,31.3+rise-1.46*v-floor,26.82-17.5*v-.622*rise-x*x*.053,
   .36+.32*Math.pow(1-v,2)+.13*Math.sin(31*u)]
 })
 ball(0x2d1224,.55,29.27,9.51,9.65,5.31,3.07)
 for(let i=0;i<6;i++){
  const w=4.86+i*.49,d=24.5-1.73*i
  tube(0x80434a,[[-w,27.76,d-.7],[.57,26.24,d],[w,27.76,d-.7]],.28,14,7)
 }
 const cavity=kit.mesh('口腔 · 前庭与上腭',32,0x251721)
 ball(0xb34c5f,.57,33,18,5,2.4,6.3,(x,y,z)=>{
  const sulcus=Math.exp(-89*x*x)
  return [.57+x*5.74,33.39+2.14*y+.23*sulcus-.55*z,18.84+6.29*z-.4*y,
   .68-.17*sulcus+.075*Math.cos(x*163+z*13)*Math.sin(z*93)+.25*z]
 },44,27)
 const tongue=kit.mesh('舌体',41,0x4e2d34)
 for(const m of [cavity,tongue]){
  m.raycast=()=>{};m.visible=false;m.frustumCulled=false
  skull.add(m)
 }
 function pose(inside){
  const g=face.jaw
  tongue.visible=cavity.visible=!inside&&(face.open>.133||face.bite>.13)
  if(!tongue.visible)return
  const load=face.contacts.oral.w
  cavity.position.y=g*.72
  tongue.position.set(.17*face.lip,g*1.32-.23*face.tension,-g*(1.62+.68*g)-.35*face.bite)
  tongue.rotation.z=.019*face.lip
  tongue.material.color.setRGB(1-.36*load,1-.59*load,1-.52*load)
 }
 return {cavity,tongue,pose}
}
