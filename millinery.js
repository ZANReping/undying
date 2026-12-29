// The crown origin is 31 units above the head pivot. X is left-to-right
// on screen, Y points down the face and Z points out from the forehead.
const headCatalog={
 beret:['贝雷帽',460,'hat',0,0,-7],beanie:['针织帽',480,'hat',0,0,3],
 cloud:['云朵帽',660,'hat',0,0,-2],naval:['海军帽',720,'hat',0,0,1],
 ears:['猫耳',420,'extra',0,0,0],headphones:['耳机',540,'extra',0,0,0],
 ribbon:['缎带结',210,'extra',44,-10,18],camellia:['山茶花',240,'extra',-53,-6,-12],
 crescent:['星月夹',260,'extra',35,-20,12],crosspin:['交叉夹',120,'extra',-37,-17,-16],
 pearls:['珍珠夹',180,'extra',54,4,34],butterfly:['蝶翼夹',280,'extra',-57,7,-20],
 round:['圆框眼镜',340,'eyes',0,0,0],black:['黑框眼镜',360,'eyes',0,0,0],sun:['墨镜',430,'eyes',0,0,0],
 blindfold:['蒙眼布',320,'eyes',0,0,0],gauze:['白棉蒙眼布',320,'eyes',0,0,0]
}
const headItems=Object.keys(headCatalog)
const clipItem=id=>headCatalog[id]?.[2]==='extra'&&id!=='ears'&&id!=='headphones'
// One purchase covers all four finishes. Columns are the wool, felt
// seam, leather band, peak, piping, top stitch, lining, brass and buckle.
const bakerStyles=[
 ['奶油白',0xf3ebd8,0xe5d7ba,0xcbb29a,0xd4bda6,0xf9ead2,0xfcecd8,0x8e7966,0xe6c9a3,0x82654a],
 ['驼棕',0xc09864,0xa27a4b,0x896241,0x9f744c,0xc09565,0xd0a478,0x513829,0xd7a568,0x5a3923],
 ['咖啡',0x734833,0x563322,0x40271f,0x4a2d24,0x674334,0x946044,0x2f211e,0xc49664,0x492617],
 ['曜黑',0x27282b,0x16171c,0x17181c,0x202126,0x434348,0x525259,0x131417,0x85858a,0x2a2a2d]
]
const bakerIndex=k=>Number.isInteger(k)&&k>=0&&k<bakerStyles.length?k:0
function bakerFinish(T,root){
 // The baker's cap is built in the cream finish. Retain the vertex
 // assignments after material batching so swatches allocate no meshes.
 const swatches=bakerStyles.map(row=>row.slice(1).map(rgb=>new T.Color(rgb)))
 const tint=new T.Color()
 const batches=root.children.map(o=>{
  const colors=o.geometry.attributes.color,group=new Uint8Array(colors.count)
  for(let i=0;i<colors.count;i++){
   const role=bakerStyles[0].indexOf(tint.fromBufferAttribute(colors,i).getHex())
   if(role<1)throw Error('Missing newsboy material')
   group[i]=role-1
  }
  return {colors,group}
 })
 let current=0
 return function dye(style){
  const k=bakerIndex(style)
  if(k===current)return
  current=k
  const palette=swatches[k]
  for(const {colors,group} of batches){
   for(let i=0;i<group.length;i++)palette[group[i]].toArray(colors.array,i*3)
   colors.needsUpdate=true
  }
 }
}


const eyeWrap=id=>id==='blindfold'||id==='gauze'
// Radii from horizontal sections through the brow, bridge, outer lash,
// cheek and ear in the local head frame. A sloping brow is considerably
// wider than the lower cheek. Keep the knot inside the back of the bob.
function wrapRadius(c,h){
 const S=(x,lo,hi)=>{const t=Math.min(1,Math.max(0,(x-lo)/(hi-lo)));return t*t*(3-2*t)}
 const nose=S(c,.955,1)
 const orbit=32.02+6.51*S(h,16,-2)+1.34*S(h,1,-6)
 const bridge=nose*(1.01*S(h,7,11)+1.78*S(h,16,24))
 const temple=28.62+3.78*S(h,17,1)+1.64*S(c,.21,.63)
 const ear=2.27*S(c,.32,.05)*S(c,-.31,-.04)*S(h,19,13)
 const face=temple+(orbit+bridge+1.29*S(c,.56,.76)*S(c,.96,.77)-temple)*S(c,.32,.79)
 return face+ear+(28.32+2.23*S(h,13,2)-face)*S(c,.03,-.42)
}
// A sewn wrap can slide without dragging its nose fold off the bridge.
// Store the thickness of each layer once. Refit only on a mount edit.
function fitEyeWrap(T,root){
 const rows=root.children.map(m=>{
  const g=m.geometry,a=g.attributes.position,k=a.array.slice(),relief=new Float32Array(a.count)
  for(let i=0;i<a.count;i++){
   const r=Math.hypot(a.getX(i),a.getZ(i))
   relief[i]=r-wrapRadius(a.getZ(i)/r,a.getY(i)+10.48)
  }
  return {g,a,k,relief}
 })
 const v=new T.Vector3(),inv=new T.Matrix4()
 // Polar distance to the outside of the actual fitted cloth, including
 // tied ends. Rebuild once per edit. Bilinear sampling keeps hair moving
 // smoothly across the seam when the head turns.
 const W=144,H=74,scale=W/(2*Math.PI)
 const sheet=new Float32Array(W*H),hull=new Float32Array(W*H)
 const radius=(x,y,z)=>{
  y+=19
  if(y<0||y>=H-1)return 0
  const a=Math.atan2(x,z)*scale+W,i=Math.floor(a),j=Math.floor(y),u=a-i,v=y-j
  const l=j*W+i%W,r=j*W+(i+1)%W
  return (hull[l]*(1-u)+hull[r]*u)*(1-v)+(hull[l+W]*(1-u)+hull[r+W]*u)*v
 }
 let prev=''
 const fit=(x,y,roll)=>{
  const stamp=x+','+y+','+roll
  if(stamp===prev)return
  fit.stamp=prev=stamp;sheet.fill(0)
  root.updateMatrix()
  const m=root.matrix
  inv.copy(m).invert()
  for(const {g,a,k,relief} of rows){
   for(let i=0;i<a.count;i++){
    v.fromArray(k,3*i).applyMatrix4(m)
    const r=Math.hypot(v.x,v.z),u=(wrapRadius(v.z/r,v.y)+relief[i])/r
    v.x*=u;v.z*=u
    const j=Math.round(v.y+19),a0=Math.round(Math.atan2(v.x,v.z)*scale+W)%W
    if(j>=0&&j<H)sheet[j*W+a0]=Math.max(sheet[j*W+a0],r*u+.64)
    v.applyMatrix4(inv).toArray(a.array,3*i)
   }
   a.needsUpdate=true;g.computeVertexNormals();g.computeBoundingSphere()
  }
  hull.fill(0)
  for(let i=0;i<sheet.length;i++){
   const r=sheet[i]
   if(r===0)continue
   const a=i%W,b=i-a
   for(let dy=-5;dy<=5;dy++)for(let dx=-2;dx<=2;dx++){
    const j=b+dy*W+(a+dx+W)%W
    if(j<0||j>=hull.length)continue
    const loss=.33*Math.max(0,Math.abs(dx)-1)+.34*Math.max(0,Math.abs(dy)-1)**2
    hull[j]=Math.max(hull[j],r-loss)
   }
  }
 }
 fit.radius=radius
 return fit
}

function headPosition(id,v={}){
 const [, ,slot,x,y,roll]=headCatalog[id],clip=clipItem(id),spec=slot==='eyes'
 const step=(f,d,lo,hi)=>clamp(Number.isFinite(f)?Math.round(f*10)/10:d,lo,hi)
 if(eyeWrap(id))return {x:step(v?.x,0,-3,3),y:step(v?.y,0,-2.8,2.8),roll:step(v?.roll,0,-5,5)}
 if(id==='headphones')return {x:step(v?.x,0,-8,8),y:step(v?.y,0,-7,9),roll:step(v?.roll,0,-9,9)}
 return {x:step(v?.x,x,clip?-180:spec?-5:-12,clip?180:spec?5:12),
  y:step(v?.y,y,clip?-44:spec?-6:-12,clip?32:spec?11:9),
  roll:step(v?.roll,roll,clip?-180:spec?-15:-31,clip?180:spec?15:31)}
}
function wearHead(list,id,on=true){
 const slot=headCatalog[id][2]
 return list.filter(k=>k!==id&&(!on||slot==='extra'||headCatalog[k]?.[2]!==slot)).concat(on?[id]:[])
}
function readHeadwear(){
 const a=s.headwear||{}
 const owned=headItems.filter(id=>Array.isArray(a.owned)&&(a.owned.includes(id)||eyeWrap(id)&&a.owned.some(eyeWrap)))
 const mounts={},dropped={}
 let worn=[]
 for(const id of owned){
  mounts[id]=headPosition(id,a.mounts?.[id])
  if(Array.isArray(a.worn)&&a.worn.includes(id))worn=wearHead(worn,id)
  else{
   const d=a.dropped?.[id]
   if(Array.isArray(d)&&d.length===7&&d.every(Number.isFinite))dropped[id]=d.slice()
  }
 }
 s.headwear={owned,worn,mounts,dropped,cloudTone:bakerIndex(a.cloudTone)}
 if(dropped.headphones&&a.band){
  const {y,hat,ears}=a.band
  s.headwear.band={y:headPosition('headphones',{y}).y,hat:headItems.includes(hat)&&headCatalog[hat][2]==='hat'?hat:null,ears:!!ears}
 }
}
function tailorHeadwear(T,id){
 const kit=createCraft(T),{V,group,tau,oval,box,rod,tube,ring,patch,rng}=kit
 const root=group(null),{PI,sin,cos,abs,pow}=Math
 const gold=0xe5b365,ivory=0xffead1,navy=0x212847,cream=0xfff4e2
 const shapes=[]
 const bound=(x,y,z,w,h,d,r,q=null)=>shapes.push({center:[x,y,z],size:[w,h,d],round:r,q})
 function star(p,x,y,z,r,col=gold,tips=5){
  const a=group(p,x,y,z)
  patch(a,col,'metal',tips*2,3,(u,v,i,j)=>{
   const R=(i%2?.48:1)*r*[.03,.98,.92,.03][j]
   return [sin(tau*u)*R,-cos(tau*u)*R,r*[-.11,-.063,.046,.322][j]]
  },true,true)
  return a
 }
 function crown(p,profile,col,key='cloth',n=80,warp=null){
  const part=patch(p,col,key,n,profile.length-1,(u,v,i,j)=>{
   const a=u*tau,[rad,y,sx=0,depth=1,tone]=profile[j]
   let [f,k=0]=warp?.(a,v,j)||[0]
   return [sx+(rad+f)*sin(a),y+k,(rad+f)*depth*cos(a),tone]
  },true,true)
  // Close the tiny end rings without merging the seam into a pole
  // of zero-area quads. The wider rings of the trim stay open.
  if(profile.at(-1)[0]<.3){
   const g=part.geometry,indices=Array.from(g.index.array),end=(profile.length-1)*n
   for(let i=1;i<n-1;i++){
    indices.push(end,end+i+1,end+i)
    if(profile[0][0]<.3)indices.push(0,i,i+1)
   }
   g.setIndex(indices);g.computeVertexNormals()
  }
  return part
 }
 function braid(p,r,y,z,c,w=.42,dx=0,offset=0){
  const path=[]
  for(let i=0;i<40;i++){
   const a=tau*i/40
   path.push([dx+r*sin(a),y+offset*cos(a),z*cos(a)])
  }
  return tube(p,c,path,w,w<.4?'metal':'satin',true,75)
 }
 function beret(){
  const claret=0x902943,velvet=0x681936
  const outline=[[.2,10],[36,10,0,1.05],[41.2,11.5,0,1.06],[43.6,10.2,.4,1.04],[47,8,2.3],[49,4,4],[48,-2,5],
   [44,-8,5],[39,-13,5],[31,-17.8,5],[23,-20.4,4],[14,-22.8,3],[6,-23.8,2],[.1,-24,2]]
  function crimp(a,v){
   const taper=Math.sin(v*PI)
   return [.68*Math.sin(a*5+v)*taper**2-.48*Math.pow(.5+.5*Math.cos(a*8),24)*taper,
    1.1*Math.sin(a*3+.43)*taper]
  }
  crown(root,outline,claret,'cloth',128,crimp)
  crown(root,[[39,13,0,1.067],[41.4,13,0,1.067],[42,12,0,1.067],[42.4,9.5,0,1.066],[41,9,0,1.066]],0x3a1a2b,'satin')
  braid(root,41.5,12.5,44.6,velvet,.55)
  braid(root,42.4,10.4,45.3,0xad5367,.29)
  for(let j=0;j<8;j++){
   const a=j*tau/8,stitch=[]
   for(let i=3;i<outline.length;i++){
    const [r,b,x=0,d=1]=outline[i],[dr,dy]=crimp(a,i/(outline.length-1))
    stitch.push([(r+dr)*sin(a)+x,b+dy,(r+dr)*d*cos(a)])
   }
   tube(root,0x781d36,stitch,.21,'cloth')
  }
  tube(root,velvet,[[2,-23,0],[1.8,-25,0],[3,-28,1],[4,-28.8,2]],1.26,'cloth')
  oval(root,velvet,4,-28.7,2,1.27,1.22,1.35,'cloth')
  const emblem=group(root,-19,4,40.4)
  emblem.rotation.set(-.19,-.47,-.1)
  oval(emblem,0x452037,0,0,1.6,6,5.8,1,'satin')
  ring(emblem,gold,0,0,2.2,5.4,5.4,.39,'metal')
  star(emblem,0,0,2.93,4.35)
  oval(emblem,cream,0,0,4.4,.89,.89,.57,'pearl')
 }
 function beanie(){
  const linen=0xeec8b1,rose=0xc46970,light=0xffe1c9
  const line=[[.2,13],[37,13,0,1.06],[42.7,11,0,1.06],[42.7,3,0,1.06],[41,-4,0,1.06],[38,-10,0,1.06],[33,-16,.9,1.05],
   [25,-21,2,1.04],[16,-24,2.8,1.04],[7,-26,3.7],[.2,-26,4]]
  crown(root,line,rose,'cloth',180,(a,v)=>[.39*cos(a*44)*sin(v*PI)])
  for(let i=0;i<44;i++){
   const a=tau*i/44
   tube(root,i%4?0xda8182:0xe99497,line.slice(3,10).map(([r,y,x,d=1],j)=>[(r+.27)*sin(a+j*.014)+x,y,(r+.27)*d*cos(a+j*.014)]),.43,'cloth',false,13,5)
  }
  crown(root,[[41,17,0,1.064],[44,17,0,1.058],[45,15.6,0,1.054],[45,13,0,1.054],[44.92,5,0,1.054],[44.3,2,0,1.054],[43,1,0,1.054],[39,1]],linen,'cloth',224,(a,v)=>[.51*cos(a*56)*sin(v*PI)])
  for(let i=0;i<56;i++){
   const a=tau*i/56
   tube(root,light,[2.1,4,6,8,10,12,14,16].map((y,j)=>[sin(a+.009*sin(j*2.6))*(45.48-abs(j-3.5)**2*.075),y,cos(a+.009*sin(j*2.6))*(48-abs(j-3.5)**2*.08)]),.57,'cloth',false,15,5)
  }
  for(const y of [2,16])braid(root,44.5,y,46.9,light,.63)
  for(const y of [12,14])braid(root,45.48,y,48.22,rose,.54)
  const pom=group(root,4,-34,1)
  patch(pom,light,'cloth',80,43,(u,v)=>{
   const a=tau*u,b=PI*v,r=10.35+1.62*rng()+.26*sin(a*19+b*11)
   return [r*sin(b)*sin(a),r*cos(b),r*sin(b)*cos(a),rng()>.22?light:linen]
  },true)
  for(let i=0;i<147;i++){
   const a=i*2.39996,z=(i+.5)/73.5-1,r=Math.sqrt(1-z*z)
   const dir=new V(r*sin(a),r*cos(a),z)
   rod(pom,cream,dir.clone().multiplyScalar(10.4).toArray(),dir.multiplyScalar(11.81+rng()).toArray(),.24,'cloth',.05,4)
  }
  const tag=group(root,15,9,46)
  tag.rotation.y=.32
  box(tag,0x95483b,0,0,0,11.8,8.8,1.87,'satin',.74)
  star(tag,0,0,1.35,3.5,cream,6)
  bound(4,-34,1,20,21,20,10)
 }
 function cloud(){
  const [,wool,welt,belt,leather,edge,thread,lining,brass,groove]=bakerStyles[0]
  // An eight-piece soft crown. Fit a rolled lower edge into the narrower
  // band. The button and the upper panel junction sit just aft of centre.
  const rows=[
   [.19,-26.2,-4.1],[7,-26.1,-4],[15,-25.4,-3.8],[26,-23.2,-3.2],
   [36,-19.3,-2.1],[43.2,-13.6,-1.3],[47.2,-7.1,-.83],
   [48.8,-.7,-.4],[48.8,3.6,-.22],[47.3,6.78,-.09],[44.5,7.7,0],[42.4,6.5,0]
  ]
  const arc=new T.CatmullRomCurve3(rows.map(k=>new V(...k)),false,'catmullrom',.46)
  const row=new V(),slice=tau/8
  const clothPoint=(a,v,rise=0)=>{
   const {x:r,y,z:shift}=arc.getPoint(v,row)
   const b=PI*(v-.045)*.58,high=cos(b),horiz=sin(b)
   const t=a+(.018*sin(2*a+.17)+.021*cos(3*a))*sin(PI*v)
   const seam=.5+.5*cos(t*8),lift=pow(Math.max(0,sin(PI*v)),.7)
   const fold=.89*cos(3*t-.56+v*1.4)+.43*sin(5*t+.46*v)+.73*cos(t-.85)
   const gather=.92*sin(9*t+2.8*v)+.45*cos(16*t-v*3.4)
   const tuck=Math.exp(-((v-.74)**2)/.032)*gather+Math.exp(-((v-.24)**2)/.018)*gather*.66
   const bulge=lift*(1.31*seam-.56-.82*pow(1-seam,14)+fold+tuck)+rise
   const radius=r+bulge*horiz
   return [radius*sin(a),y-bulge*high-1.72*v*cos(a)+.57*v*sin(a-.41),shift+radius*cos(a)*1.047]
  }
  patch(root,wool,'twill',176,38,(u,v)=>clothPoint(tau*u,v),true)
  patch(root,lining,'cloth',64,14,(u,v)=>clothPoint(tau*u,v,-1.77),true,true)
  // Two fine raised ribs at each seam follow the cloth even at a tuck.
  for(let k=0;k<8;k++){
   const seam=(k+.5)*slice
   for(const side of [-1,1]){
    const points=[]
    for(let j=0;j<=26;j++){
     const v=.06+.871*j/26
     let t=seam
     for(let n=0;n<2;n++)t=seam-(.018*sin(2*t+.17)+.021*cos(3*t))*sin(PI*v)
     const d=side*.46/Math.max(6,arc.getPoint(v,row).x)
     points.push(clothPoint(t+d,v,.17))
    }
    tube(root,side>0?wool:welt,points,.165,'twill',false,46,5)
   }
  }
  oval(root,welt,0,-26.64,-4.1,3.02,1.02,2.98,'twill',24,10)
  oval(root,wool,0,-27.27,-4.1,2.8,.93,2.84,'twill',24,10)
  oval(root,lining,0,-24.28,-4.1,2.4,.9,2.4,'cloth',16)
  // The band is a closed, turned piece with an inner sweatband.
  const wrap=(a,y,r)=>[r*sin(a),y-1.98*cos(a)+.48*sin(a-.41),1.053*r*cos(a)]
  const band=[[41.25,5.1],[42.87,5.1],[43.38,6.5],[43.86,9.1],[43.96,13.3],
   [43.65,15.36],[43.09,15.86],[41.47,15.89],[40.96,15.24],[40.92,6.1],[41.25,5.1]]
  patch(root,belt,'leather',128,band.length-1,(u,v,i,j)=>{
   const [r,y]=band[j]
   return [...wrap(tau*u,y,r),j>6?lining:belt]
  },true,true)
  const path=(n,pt)=>Array.from({length:n+1},(_,i)=>pt(i/n))
  for(const [y,r,tone,radius] of [[7.35,43.68,groove,.36],[14.8,43.93,edge,.28],[15.69,43.29,edge,.33]]){
   tube(root,tone,path(95,u=>wrap(tau*u*95/96,y,r)),radius,'leather',true,112,6)
  }
  // A short leather peak with a cupped cross section and a turned edge.
  // Its upper and lower surfaces are joined by a separate bevel.
  function peak(u,v,thick=0){
   const x=u*2-1,t=x*.961,k=Math.max(0,1-x*x),taper=pow(k,.64)
   const b=wrap(t,13.25,42.24)
   return [b[0]+x*v*6.96*taper,
    b[1]+taper*(v*(4.4+14.3*x*x)-.76*sin(v*PI))+thick,
    b[2]+24.4*Math.sqrt(k)*v]
  }
  patch(root,leather,'leather',76,14,(u,v)=>peak(u,v),false)
  patch(root,lining,'cloth',76,8,(u,v)=>peak(u,v,1.48),false,true)
  patch(root,edge,'leather',76,6,(u,v)=>{
   const p=peak(u,1,.74-.74*cos(PI*v)),a=(u-.5)*3
   p[0]+=.66*sin(PI*v)*sin(a);p[2]+=.66*sin(PI*v)*cos(a)
   return p
  })
  for(const side of [0,1])patch(root,leather,'leather',12,2,(u,v)=>peak(side,u,1.48*v),false,!!side)
  tube(root,edge,path(69,u=>peak(u,.991,-.1)),.235,'leather',false,84,6)
  tube(root,welt,path(69,u=>peak(.025+.95*u,.913,-.03)),.143,'leather',false,84,5)
  // Split stitches into individual lengths, sharing one draw after baking.
  for(let i=0;i<51;i++){
   const u=.045+i*.91/51
   rod(root,thread,peak(u,.884,-.105),peak(u+.0115,.884,-.105),.107,'cloth',.105,4)
  }
  // Short tabs retained by a dull brass keeper at each temple.
  for(const d of [-1,1]){
   const az=d*.998
   const tab=group(root,...wrap(az,11.12,43.94))
   tab.rotation.set(0,az,d*.011,'YXZ')
   box(tab,belt,0,0,.38,12.4,5.85,1.12,'leather',.52)
   for(const y of [-2.13,2.13])box(tab,edge,0,y,1.07,10.88,.2,.22,'leather',.09)
   const bend=[[-1.86,-3.61,1.26],[1.86,-3.61,1.26],[2.58,-3.03,1.32],[2.58,3.03,1.32],
    [1.86,3.61,1.26],[-1.86,3.61,1.26],[-2.58,3.03,1.32],[-2.58,-3.03,1.32]]
   tube(tab,brass,bend,.36,'metal',true,36,7)
   rod(tab,brass,[.04,-3.54,1.37],[.04,3.54,1.37],.33,'metal',.33,9)
   oval(tab,brass,d*4.75,0,1.13,.74,.74,.38,'metal',12,7)
   bound(d*26,16.1,43.5,23,5.3,14,2.3,new T.Quaternion().setFromAxisAngle(new V(0,1,0),d*.8))
  }
  bound(0,15.23,55.08,47.15,6.3,24.82,3.1,new T.Quaternion().setFromAxisAngle(new V(1,0,0),-.21))
  bound(0,-22.8,-3,29,8.5,32,4.2)
 }

 function naval(){
  const ink=0x141c37,white=0xf1ede3
  const profile=[[.2,12],[37,12,0,1.065],[41.7,10,0,1.06],[42,4,0,1.05],[44,1,0,1.05],
   [50,-10,0,1.04],[50.7,-14,0,1.04],[49.8,-17,0,1.04],[41,-21,0,1.04],[26,-22.5],[12,-23.1],[.1,-23.3]]
  crown(root,profile,white,'cloth',96,(a,v,j)=>[j===4?.46*cos(9*a):0,-2.5*cos(a)*sin(v*PI)])
  crown(root,[[40.2,14.8,0,1.07],[43.4,14.6,0,1.06],[43.1,13.4,0,1.06],[42.7,3.5,0,1.06],[44,2.1,0,1.05]],navy,'satin')
  braid(root,43,3,45.6,gold,.44)
  braid(root,50.3,-16.4,52.25,0xfdf8ef,.59,0,-2.25)
  braid(root,43.44,14.3,46.1,gold,.47)
  // Raised bill with a contrasting stitched welt.
  const lip=(u,v)=>{
   const a=(u-.5)*2.39,b=cos((u-.5)*PI),k=1+.35*v*b
   return [42*sin(a)*k,12.6+v*(3.4+b)-b*1.5,45*cos(a)*k]
  }
  patch(root,ink,'enamel',58,6,lip)
  tube(root,ink,Array.from({length:48},(_,i)=>lip(i/47,.98)),.94,'enamel')
  tube(root,gold,Array.from({length:50},(_,i)=>lip(i/49,.88)),.35,'metal')
  for(let j=0;j<2;j++){
   const loop=[]
   for(let i=0;i<=32;i++){
    const t=(i/32-.5)*2.49
    loop.push([44.2*sin(t),5+4.55*cos(t)+1.35*j,47.5*cos(t)])
   }
   tube(root,gold,loop,.76,'metal')
  }
  for(const d of [-1,1])oval(root,gold,d*42,6,16,2.51,2.55,2.2,'metal')
  const badge=group(root,0,-5,52.6)
  badge.rotation.x=-.21
  oval(badge,navy,0,0,0,8.8,10,1.87,'satin',28)
  ring(badge,gold,0,0,.86,8.6,9.6,.56,'metal')
  rod(badge,gold,[0,-3.4,2],[0,5.2,2],.65,'metal')
  ring(badge,gold,0,-4.88,2,1.57,1.57,.61,'metal')
  rod(badge,ivory,[-3,-1.6,2],[3,-1.6,2],.5,'metal')
  for(const d of [-1,1]){
   tube(badge,gold,[[0,5.2,2],[4*d,3,2],[5*d,1,2]],.67,'metal')
   star(badge,d*5,.75,2.1,1.54,gold,3)
   for(let i=0;i<6;i++){
    const o=oval(badge,gold,d*(6.9+.51*i),6-i*1.36,.75,1.42,.52,.36,'metal',9,5)
    o.rotation.z=d*(i%2?.79:-1.01)
   }
  }
  bound(0,12,48,53,5,15,2)
 }
 function ears(){
  const ink=0x353449,pink=0xee9caa
  const path=[]
  for(let i=0;i<=44;i++){
   const a=(i/44-.5)*3.52;path.push([43.65*sin(a),-51.8*cos(a),-2])
  }
  tube(root,ink,path,1.98,'satin')
  tube(root,0xd388a4,path.map(([x,y,z])=>[x,y,z+1.87]),.43,'satin')
  for(const d of [-1,1]){
   const e=group(root,30*d,-37,1)
   e.rotation.z=.52*d;e.rotation.x=.16
   const shape=(u,v,inner)=>{
    const t=2*u-1,r=inner?.76:1
    const f=v*r+(inner?.093:0)
    return [16*t*(.037+.963*(1-f)**.84)*r+1.9*d*f,5-35*f+(2*t*t+4*abs(t)**5)*(1-f),
     6.9-3.2*f+4.1*t*t*(1-f)+(inner?1.4:0)-.7*sin(PI*v)]
   }
   patch(e,ink,'cloth',22,16,(u,v)=>shape(u,v,false))
   patch(e,pink,'satin',18,13,(u,v)=>shape(u,v,true))
   patch(e,0x252237,'cloth',22,16,(u,v)=>{
    const [x,y,z]=shape(u,v,false)
    return [x,y,z-16*pow(sin(PI*u),.45)*pow(1-v,.36)]
   },false,true)
   for(const t of [0,1])tube(e,ink,Array.from({length:15},(_,i)=>shape(t,i/14,false)),1.76,'cloth')
   oval(e,ink,1.9*d,-29.98,3.75,2.02,1.77,1.85,'cloth',14)
   for(let layer=0;layer<=1;layer++)for(let j=-6;j<=6;j++){
    const x=j*1.65,t=1-Math.abs(x)/14,h=(5.4+6*rng())*t*(layer?.68:1.21)
    const delta=(rng()-.5)*6+.25*x
    patch(e,layer?0xffede6:0xf6d2cd,'cloth',6,4,(u,v)=>{
     const a=u*tau,r=(1-v)**.74
     return [x+r*cos(a)*1.88+delta*v*v,3.71-v*(h+2.86),9.65+layer*1.87+sin(a)*1.81*r-.75*v*v]
    },true)
   }
   e.updateMatrix()
   bound(37*d,-49,3,21,32,14,6.5,e.quaternion)
  }
  bound(0,-47,0,48,10,7,3)
 }
 // Spring rails curve under a hat, inside its lining. The pads,
 // pivot screws and earcups stay rigid as the upper band flexes.
 function headphones(){
  const ink=0x232638,back=0x141624,pad=0x3a384a,brass=0xe3ac78,light=0xffefdb,peach=0xbe8060
  const dot=(x,n)=>Math.sign(x)*Math.pow(abs(x),n)
  // Cross section in the normal plane of the band. A broad leather
  // cushion, two piping seams and a thin satin finish on the outside.
  function arch(t,r=0,z=0){
   const a=(t-.5)*PI,u=sin(a),v=cos(a)
   const m=1/Math.pow(abs(u)**2.28+abs(v)**2.28,1/2.28)
   return [(46.65*m+r)*u,-16.4-(35.1*m+r)*v,z-3.7*v*v]
  }
  const strip=(r,b,w,tint,key,bend=0)=>patch(root,tint,key,16,58,(u,v)=>{
   const a=tau*u
   return arch(v,r+b*dot(cos(a),.61)+bend*sin(PI*v),w*dot(sin(a),.65))
  },true)
  strip(.43,1.47,5.23,ink,'satin')
  strip(-1.37,1.44,4.71,pad,'cloth',-.43)
  for(const d of [-1,1]){
   const loop=(h,z,w,c,key)=>tube(root,c,Array.from({length:35},(_,i)=>arch(i/34,h,d*z)),w,key,false,60,6)
   loop(.84,5.06,.37,brass,'metal')
   loop(-.84,4.12,.27,back,'satin')
   // Each driver tilts inwards at the back of the jaw. Local +Z is
   // the outside of a cup, its long axis follows the ear.
   const cup=group(root,d*43.75,9.8,2.55)
   cup.rotation.set(.048,d*(PI*.5-.22),-.085*d,'YXZ')
   const lathe=(key,col,profile,sy=1.155,n=52)=>patch(cup,col,key,n,profile.length-1,(u,v,i,j)=>{
    const [r,z,c]=profile[j],a=tau*u
    return [r*cos(a),r*sin(a)*sy,z,c]
   },true)
   lathe('cloth',pad,[[.1,-1],[8,-2],[7.6,-5.8],[8.9,-7.4],[10.9,-7.9],[12.4,-7.2],[13.65,-6.3],[14.08,-4.64],[14,-2.63],[13.36,-1.2],[12.4,-.63],[10.4,-.44]])
   // Puckering is modelled into the leather edge, away from the hard shell.
   patch(cup,pad,'satin',120,9,(u,v)=>{
    const a=tau*u,r=13.97+.34*sin(PI*v)+(.09+.134*sin(PI*v))*cos(a*44+.41*sin(a*14)+v*1.5)
    return [r*cos(a),1.154*r*sin(a),-5.25+3.15*v]
   },true)
   ring(cup,0x625967,0,0,-1.96,13.84,15.96,.27,'cloth',52)
   lathe('satin',back,[[.1,-.87],[13,-1],[14,-.55],[14,.32],[13,1.12],[.1,1.12]])
   lathe('enamel',light,[[13.3,.03],[14.3,.72],[14.54,2.1],[14.47,4],[13.91,5.42],[12.83,6.55],[11.32,7.07],[10.44,7.4],[0,7.8]])
   ring(cup,brass,0,0,2.27,14.49,16.71,.38,'metal',56)
   ring(cup,peach,0,0,6.97,11.83,13.68,.36,'metal',52)
   lathe('satin',ink,[[.06,6.8],[10.2,6.86],[10.97,7.13],[10.88,7.73],[10.2,8.21],[7.58,8.62],[.06,8.86]])
   ring(cup,brass,0,0,8.2,9.96,11.52,.25,'metal',48)
   ring(cup,0x595067,0,0,8.57,7.51,8.66,.14,'satin',44)
   // A recessed equalizer emblem with the five raised copper bars.
   for(let j=-2;j<=2;j++){
    const h=[3,6.7,10.2,5.7,2.9][j+2]
    box(cup,j===0?light:brass,1.78*j,0,8.99,1.02,h,.64,'metal',.3)
   }
   for(let i=-4;i<=4;i++){
    const u=PI*.5+i*.099
    oval(cup,0x34323f,12.44*cos(u),14.36*sin(u),6.92,.32,.38,.31,'matte',8,5)
   }
   // A fork passes around the edge. The two pivots share one axle.
   for(const sign of [-1,1]){
    const lug=14.51*sign
    rod(cup,peach,[13.7*sign,-.45,3.58],[16.23*sign,-.45,3.58],1.62,'metal',1.62,18)
    oval(cup,ink,16.27*sign,-.45,3.58,.33,1.11,1.11,'satin',12)
    oval(cup,brass,16.52*sign,-.45,3.58,.22,.47,.47,'metal',10)
    tube(cup,brass,[[lug*1.056,-.45,3.58],[lug*1.038,-6.3,3.72],[lug*.84,-12.56,3.76],[lug*.49,-17.02,3.6],[0,-19.31,3.23]],1.18,'metal',false,20,9)
   }
   // Small rocker on the right and a charging port on the left.
   if(d===1){
    for(const j of [-1,1])box(cup,ink,-14.5,3.65+j*1.58,3.91,.94,2.62,1.89,'satin',.42)
   }else{
    box(cup,ink,0,16.47,3.6,4.65,1,1.61,'satin',.45)
    box(cup,0xc6a789,0,16.93,3.6,3.11,.28,.67,'metal',.13)
   }
   // Shallow slider with detents joins the fork to the upper band.
   const stem=group(root,46.65*d,-13,.48)
   box(stem,brass,0,-.4,0,2.46,13,5.6,'metal',.77)
   box(stem,ink,0,-4.56,0,4.42,5.31,10.74,'enamel',1.32)
   box(stem,brass,0,-6.08,0,4.51,.66,10.95,'metal',.29)
   box(stem,ink,0,2.38,0,4.04,4.81,7.17,'satin',.91)
   for(let j=0;j<3;j++)box(stem,0x70544b,d*1.21,-2.4+j*.84,.18,.28,.25,3.66,'satin')
   bound(d*44.07,9.85,2.56,28.65,33.9,16.8,7.9,cup.quaternion)
  }
  // Compound contacts leave the centre open, so a bar or fingertip
  // can sit inside the arch even after the headphones come off.
  const anchors=Array.from({length:11},(_,i)=>arch(i/10))
  anchors.unshift([-46.65,-7.5,.5]);anchors.push([46.65,-7.5,.5])
  for(let i=1;i<anchors.length;i++)bound(0,0,0,6,6,10.2,2.6,new T.Quaternion())
  return anchors
 }

 function blindfold(){
  const cotton=id==='gauze',fabric=cotton?'cotton':'cloth'
  const width=108,top=cotton?0xf2efe8:0x222130,hem=cotton?0xfffef8:0x474556
  const color=new T.Color(top),highlight=new T.Color(cotton?0xffffff:0x3b394e)
  const path=(u,v,thick=0)=>{
   const a=tau*u,c=cos(a),t=sin(a),q=v*2-1
   const side=1-c*c,front=clamp((c-.34)*2,0,1),back=clamp(-c,0,1)
   const gather=pow(Math.max(0,cos(a-2.5)),22)
   const nose=pow(Math.max(c,0),36)
   const y=q*(7.1+5.25*front-1.49*back-3.06*gather)-side*.67-
    2.82*back+gather*1.68-2.84*nose*v*v+.38*sin(a*3)
   const crease=.40*sin(q*8+4*a+1.97*sin(a*2))+.20*cos(q*14-6*a)+.13*cos(q*22+a*5)
   const fold=(.37+side*.39+back*.52+gather)*crease*(cotton?.70:1)
   const r=wrapRadius(c,y+10.48)+fold+thick
   return [t*r,y,c*r]
  }
  for(const lining of [false,true])patch(root,lining?(cotton?0xdcd8cf:0x191820):top,fabric,width,22,(u,v)=>{
   const pt=path(u,v,lining?-.45:.33)
   if(cotton&&!lining){
    const roll=.16*sin(Math.PI*v)**.6+.22*pow(cos(v*Math.PI),12)
    pt[0]+=roll*sin(tau*u);pt[2]+=roll*cos(tau*u)
   }
   if(!lining)pt.push(color.clone().lerp(highlight,.22+.11*cos(v*17+u*tau*5)+.17*v))
   return pt
  },true,lining)
  for(const v of [0,1]){
   patch(root,top,fabric,width,2,(u,t)=>path(u,v,.33-.78*t),true,!!v)
   const seam=(y,r,col)=>tube(root,col,Array.from({length:width},(_,j)=>path(j/width,y,.38)),r,cotton?'cotton':'satin',true,144,5)
   seam(v,cotton?.39:.285,cotton?0xfaf7f1:0x282732)
   seam(v?.946:.054,.092,hem)
  }

  if(cotton){
   // A single cotton panel with a folded facing and a recessed
   // topstitch beside each hem. Keep the old save slot and price.
   for(const edge of [0,1]){
    const band=(u,t)=>path(u,edge?1-.086*t:.086*t,.42+.16*cos(t*3.4)+.16*sin(t*Math.PI))
    patch(root,0xf5f2eb,'cotton',width,5,band,true,!!edge)
    tube(root,0xd1c9bd,Array.from({length:width},(_,i)=>band(i/width,.96)),.097,'cotton',true,144,5)
   }
  }
  const knot=path(2.5/tau,.5,.62)
  const bundle=group(root,...knot)
  bundle.rotation.y=2.5
  oval(bundle,cotton?0xdbd7cf:0x1c1b25,0,0,0,5.34,4.1,2.37,fabric,22)
  oval(bundle,cotton?0xfffcf6:0x393544,0,.1,.44,2.5,4.41,2.57,cotton?fabric:'satin',18).rotation.z=.15
  for(const d of [-1,1]){
   const ribbon=(t,v)=>{
    const k=2*v-1
    return [d*(1+7.72*t+1.87*sin(4*t))+k*(2.6+1.7*t),1+(d===1?26:19)*t+
     2.52*Math.abs(k)*pow(t,6),1.47+1.43*sin(t*3.2)+.72*k*k+sin(7*t+1.9*k)]
   }
   patch(bundle,top,fabric,22,8,ribbon)
   for(const edge of [0,1])tube(bundle,hem,Array.from({length:18},(_,j)=>ribbon(j/17,edge)),.185,fabric)
  }
  for(let j=0;j<12;j++){
   const p=path(j/12,.5),b=path((j+1)/12,.5)
   const mid=p.map((x,i)=>(x+b[i])/2)
   const q=new T.Quaternion().setFromAxisAngle(new V(0,1,0),Math.atan2(p[2]-b[2],b[0]-p[0]))
   bound(...mid,Math.hypot(p[0]-b[0],p[2]-b[2])+1,j<2||j>=10?22:13,3.7,1.65,q)
  }
  bound(...knot,10,9,6,2.8)
 }

 // A milled acetate front. The lens groove, brow, cheeks and end
 // pieces have independent outlines. A round wire swept around a
 // rectangle cannot form the flattened brow or a saddle bridge.
 function acetate(){
  const black=0x13151b,polish=0x282a32,inner=0x0c0d12,steel=0xb2b1a9
  const depth=x=>.05-.01225*x*x
  // Clockwise cubic spans, beginning at the nasal corner. The lower
  // edge falls into the cheek curve and the hinge flares very slightly.
  const inside=[
   [3.58,-3.17],[3.61,-5.63,5.12,-6.02,8.09,-6.25],
   [12.1,-6.62,19.45,-6.9,22.14,-6.27],
   [24.21,-5.82,24.24,-4.39,23.94,-1.94],
   [23.56,1.11,23.11,4.46,20.91,5.6],
   [18.65,6.77,11.32,6.86,8.4,6.14],
   [5.09,5.35,3.48,1.15,3.58,-3.17]]
  const outside=[
   [1.98,-3.23],[2.04,-6.65,3.95,-7.63,7.87,-7.99],
   [12.62,-8.47,21.74,-8.83,26.03,-7.94],
   [27.47,-7.64,26.97,-4.35,25.77,-2.98],
   [24.79,-.12,24.71,4.84,21.66,6.64],
   [18.84,8.29,11,8.31,7.67,7.29],
   [3.69,6.1,1.92,1.05,1.98,-3.23]]
  function trace(points){
   const line=[]
   for(let j=1;j<points.length;j++){
    const a=points[j-1],b=points[j]
    const f=(t,k)=>a[a.length-2+k]*(1-t)**3+3*b[k]*t*(1-t)**2+3*b[k+2]*t*t*(1-t)+b[k+4]*t**3
    for(let i=0;i<12;i++)line.push([f(i/12,0),f(i/12,1)])
   }
   return line
  }
  const aperture=trace(inside),frame=trace(outside)
  // Inner bevel, broad front face, rounded outer lip and back wall.
  const edge=[[0,-.52,inner],[0,.32,inner],[.06,.59,black],[.17,.76,polish],
   [.78,.78,black],[.93,.69,polish],[1,.42,black],[1,-.76,black],
   [.94,-.98,inner],[.81,-1.12,black],[.15,-1.05,black],[0,-.83,inner],[0,-.52,inner]]
  const body=(p,t)=>Math.sign(p)*Math.pow(Math.abs(p),t)
  const sweep=(path,n=18)=>new T.CatmullRomCurve3(path.map(v=>new V(...v)),false,'catmullrom',.36).getPoints(n)
  for(const d of [-1,1]){
   patch(root,black,'enamel',aperture.length,edge.length-1,(u,v,i,j)=>{
    const [r,h,tone]=edge[j],a=aperture[i],b=frame[i]
    const x=lerp(a[0],b[0],r),y=lerp(a[1],b[1],r)
    return [d*x,y,depth(x)+h*(1+.15*footSoft(2,-7,y)),tone]
   },true,d>0)
   const glass=patch(root,0xffffff,'glass',aperture.length,7,(u,v,i)=>{
    const w=.006+1.009*v,x=lerp(13.7,aperture[i][0],w),y=lerp(.15,aperture[i][1],w)
    return [d*x,y,depth(x)+.46*(1-w*w)+.014*y,0xe1e9eb]
   },true,d>0)
   // Cartesian UVs keep specular streaks continuous across the lens.
   const attr=glass.geometry.attributes
   for(let i=0;i<attr.uv.count;i++)attr.uv.setXY(i,(attr.position.getX(i)+27)/54,.5+attr.position.getY(i)/18)
   // Moulded nose support cut from the back of the inner rim. It
   // widens towards the lower edge and rests against the nasal slope.
   const seat=sweep([[2.75,-4,-.19],[2.78,-2.7,-.61],[2.74,-1,-1.11],[2.93,1.85,-1.94],[3.81,3.79,-1.75],[4.96,5,-.85]],22)
   patch(root,black,'enamel',14,seat.length-1,(u,v,i,j)=>{
    const q=seat[j],a=tau*u,w=.11+.93*Math.pow(sin(PI*v),.56)
    const r=body(cos(a),.63),z=body(sin(a),.76)
    return [d*(q.x+w*(.77*r-.2*z)),q.y-.27*w*z,q.z+w*(1.16*z-.13*r)]
   },true,d<0)
   // A short end piece houses a three-knuckle hinge. Only the pivot
   // and the two pin heads are metal, the temple itself is flat acetate.
   const tip=box(root,black,d*26.15,-5.67,-9.38,2.03,3.8,3.94,'enamel',.53)
   tip.rotation.y=-d*.28
   for(const h of [-.68,.68]){
    const stud=oval(root,steel,d*25.6,-5.62+h,depth(25.6)+.879,.36,.32,.149,'metal',12,8)
    stud.rotation.y=d*.55
   }
   for(let j=-1;j<=1;j++){
    const y=-5.55+1.04*j
    rod(root,j?steel:0x686972,[d*26.2,y-.48,-11.41],[d*26.2,y+.48,-11.41],.68,'metal')
   }
   const path=sweep([[26.24,-5.6,-10.96],[27.84,-5.21,-13.4],[29.72,-4.52,-19.33],[31.6,-3.86,-29],
    [32,-3.65,-35.2],[31.84,-2.32,-38.7],[31.05,2.92,-43.65],[30.19,6.75,-45.7]],35)
   patch(root,black,'enamel',16,path.length-1,(u,v,i,j)=>{
    const q=path[j],theta=tau*u,taper=footSoft(0,.55,v),bend=footSoft(.7,.95,v)
    const f=.055+.945*footSoft(1,.94,v)
    const w=(.87-.32*taper+.19*bend)*f,h=(1.86-.92*taper+.41*bend)*f
    const x=body(cos(theta),.39),y=body(sin(theta),.45)
    return [d*(q.x+x*w),q.y+y*h*(1-.47*bend),q.z+x*w*.21+y*h*.82*bend,y<-.88?polish:black]
   },true,d>0)
   bound(29.82*d,-4.46,-23.14,3.39,4.19,28.76,1.29,new T.Quaternion().setFromAxisAngle(new V(0,1,0),-d*.187))
   bound(31.4*d,1.13,-40.4,2.53,3.5,16.43,1.18,new T.Quaternion().setFromAxisAngle(new V(1,0,0),.77))
   bound(14*d,-.26,-3.22,24.22,15.86,3.68,1.71,new T.Quaternion().setFromAxisAngle(new V(0,1,0),d*.322))
  }
  const bridge=sweep([[-4.3,-4.26,-.21],[-2.4,-4.96,.46],[0,-5.16,.76],[2.4,-4.96,.46],[4.3,-4.26,-.21]],24)
  patch(root,black,'enamel',20,bridge.length-1,(u,v,i,j)=>{
   const q=bridge[j],wing=footSoft(1.05,4.12,abs(q.x)),a=tau*u
   const z=body(cos(a),.49),y=body(sin(a),.49)
   return [q.x,q.y+(1.02+.61*wing)*y,q.z+z*(1.04-.22*wing)-.18*y,y<-.95?polish:black]
  },true)
  bound(0,-4.91,0,6.25,2.35,2.46,1.05)
 }
 function glasses(){
  const round=id==='round',shade=id==='sun'
  const main=round?0xc78f5d:0x8c6445
  const radius=round?.475:.68,rx=round?10.63:11.92,ry=round?10.17:9.6
  const sep=round?12.9:13.32
  const signed=(a,p)=>Math.sign(a)*Math.pow(abs(a),p)
  // Curve the lens chord back towards the temples. The front of the
  // bridge clears the nose, the temples end inside the bob at the ears.
  const depth=x=>.16-.0128*x*x
  for(const d of [-1,1]){
   const lens=(a,t)=>{
    const x=signed(cos(a),round?1:.80),y=signed(sin(a),round?1:.85)
    const xx=d*(sep+rx*t*x*(1-(shade?.17:.044)*t*y))
    return [xx,ry*t*y-(round?0:1.1)*x*t,depth(xx)+.91*(1-t*t)]
   }
   const contour=Array.from({length:62},(_,i)=>lens(i*tau/62,1))
   tube(root,main,contour,radius,'metal',true,96,9)
   patch(root,0xffffff,shade?'shade':'glass',56,8,(u,v)=>{
    const [x,y,z]=lens(u*tau,v*.99+.01)
    return [x,y,z,new T.Color(shade?0x19172f:0x9bcae6).lerp(new T.Color(shade?0x70484b:0xe1f2f1),clamp(y*.041+.41,0,1))]
   },true,d>0)
   const start=d*(sep+rx)
   const temple=[[start,-2,depth(start)],[26.4*d,-2.28,-9.56],[29.24*d,-2.69,-16],
    [31.38*d,-3.4,-28],[31.93*d,-3.9,-34.8],[32*d,-2,-39],[30.1*d,4,-43.7]]
   tube(root,main,temple,round?.56:1.06,round?'metal':'enamel')
   tube(root,main,[[start,0,depth(start)],temple[0],temple[1]],radius,'metal')
   tube(root,main,temple.slice(2),round?.88:1.22,'enamel')
   oval(root,gold,start,-2.36,depth(start)+radius,1.2,.52,.54,'metal',12)
   // Independently splayed pads touch the two flanks of the bridge.
   const pad=oval(root,0xe3cabe,3.28*d,2.84,-2.19,.93,2.13,1.07,'satin',18)
   pad.rotation.set(-.1,d*.43,d*-.34)
   tube(root,main,[[3.36*d,2.53,-1.95],[2.36*d,1.3,-.61],[d*2.38,-1.35,.18]],.31,'metal')
   oval(root,main,26.34*d,-2.32,-9.62,radius*1.42,1.09,1.75,'metal',14).rotation.y=-d*.49
   if(!round)tube(root,main,Array.from({length:24},(_,i)=>lens(PI+.14+i*2.94/23,1)),radius*1.15,'metal')
   bound(30*d,-2.25,-25.7,3.7,5.2,36,1.74,new T.Quaternion().setFromAxisAngle(new V(0,1,0),-d*.142))
   bound(sep*d,0,-2.91,rx*2,ry*2,3.52,1.68,new T.Quaternion().setFromAxisAngle(new V(0,1,0),d*.31))
  }
  tube(root,main,[[-3.1,-2.5,-.1],[-2,-3,.8],[0,-3.45,1.57],[2,-3,.8],[3.1,-2.5,-.1]],radius*1.09,'metal')
  if(shade)tube(root,gold,[[-8,-8.45,.5],[0,-8.92,1.4],[8,-8.45,.5]],.57,'metal')
 }

 function clips(){
  const blush=0xf9b6b2,red=0xba2640
  const span=id==='ribbon'?18:id==='camellia'?14:id==='butterfly'?18:16
  // A back plate makes thin pins reliably selectable even from the side.
  box(root,0xa27b51,0,0,-.2,span*.84,1.17,.97,'metal',.46)
  if(id==='ribbon'){
   for(const d of [-1,1]){
    patch(root,red,'satin',28,10,(u,v)=>{
     const t=tau*u
     return [d*(.2+v*8.32-.67*cos(2*t)*v*v),(1.12+4.49*v)*cos(t)-1.67*v,1.32+(1.18+v*.66)*sin(t)-v*v]
    },true)
    tube(root,0xf6a59c,Array.from({length:19},(_,i)=>[d*(8.3-.83*cos(tau*2*i/19)),5.6*cos(tau*i/19)-1.69,.35+1.9*sin(tau*i/19)]),.31,'satin',true,34)
    patch(root,0x9a2742,'satin',12,14,(u,v)=>[d*(1.7+2.2*v+4.3*(u-.5)+.7*sin(v*5)),v*(11-1.66*(1-abs(2*u-1))),.94+sin(5*v)-.51*cos(u*6)])
    tube(root,0x7c1e36,[[d,0,2],[4*d,.2,2.4],[6*d,-1.3,2.3]],.26,'satin')
   }
   box(root,0xcb4158,0,0,2,3.74,5,3.35,'satin',1.51)
   oval(root,gold,0,0,3.76,1.18,1.22,.6,'metal')
   oval(root,ivory,0,0,4.03,.82,.85,.68,'pearl')
  }else if(id==='camellia'){
   for(let j=0;j<3;j++)for(let i=0;i<6-j;i++){
    const a=tau*i/(6-j)+j*.55
    const petal=group(root,(3.97-j*1.23)*sin(a),(3.97-j*1.23)*cos(a),.27+j*1.34)
    petal.rotation.z=-a-.31
    const o=oval(petal,[0xce4f64,0xef8283,blush][j],0,0,0,3.05-j*.58,3.85-j*.78,1.48,'satin')
    o.rotation.set(.39,-.26,-.12)
   }
   for(let i=0;i<7;i++)oval(root,gold,1.16*sin(tau*i/7),1.16*cos(tau*i/7),4.4,.63,.64,.71,'metal',9)
   oval(root,ivory,0,0,4.91,.92,.92,.82,'pearl')
   for(const d of [-1,1])oval(root,0x527c6b,d*5.84,4,.42,2.05,5,.69,'satin').rotation.z=-.78*d
  }else if(id==='crescent'){
   const arc=(u,t)=>[-1.91+(5.8+.2*t)*cos(u*4.85+1.16),5.8*sin(u*4.85+1.16),1.23]
   for(let i=0;i<38;i++){
    const t=i/37,q=.32+1.34*sin(t*PI)
    oval(root,0xf8c25e,...arc(t,0),q,q,1.1,'metal',10,5)
   }
   star(root,2,-1,1.65,4.16,0xffe6a4)
   star(root,6.9,-4,1.3,1.92,ivory,4)
   tube(root,gold,[[-4,4,2],[-4,8,1.91],[-4.12,10.86,1]],.23,'metal')
   star(root,-4.1,11.6,1.3,2.46,0xffd780,4)
  }else if(id==='crosspin'){
   for(const d of [-1,1]){
    const o=box(root,d<0?gold:cream,0,0,d*.61+1,16.4,1.99,.99,d<0?'metal':'enamel',.48)
    o.rotation.z=d*.52
    for(const k of [-1,1])oval(root,0x996248,k*6.1,k*d*3.44,d*.61+1.54,.54,.48,.19,'metal',9)
   }
  }else if(id==='pearls'){
   for(const d of [-1,1]){
    for(let i=-3;i<=3;i++){
     const r=(d>0?1.58:1.31)-abs(i)*.17
     oval(root,i===0&&d>0?blush:ivory,i*2.36,d*1.46,.97-.121*abs(i),r,r,r,'pearl')
    }
    box(root,gold,0,d*1.43,0,16,.76,.71,'metal',.32)
   }
  }else{
   for(const d of [-1,1])for(const j of [-1,1]){
    const w=group(root,0,0,1.48)
    w.rotation.z=-j*d*(j<0?.94:.51)
    const r=j<0?5.86:4.41
    oval(w,j<0?0x9473c6:0x6466b2,0,j*r,0,r*.62,r,1.2,'satin')
    ring(w,gold,0,j*r,.36,r*.62,r,.27,'metal',22)
    for(let i=0;i<3;i++)oval(w,0xf9e8f6,(i-1)*1.46,j*(1.59-.07*i)*r,1,.54,.66,.33,'pearl',9)
    tube(w,ivory,[[0,0,0],[.6*d,r*j,.99],[0,r*1.62*j,.5]],.18,'metal')
   }
   oval(root,gold,0,0,2,.91,4.46,.97,'metal')
   oval(root,0xe9d7ff,0,-1,2.6,1,1.26,.9,'pearl')
  }
  const h={ribbon:18,camellia:14,crescent:18,crosspin:9,pearls:5,butterfly:16}
  bound(0,id==='ribbon'||id==='crescent'?2:0,1.33,span,h[id],3.78,1.79)
 }
 const slot=headCatalog[id][2]
 let arch
 if(slot==='hat'){
  ;({beret,beanie,cloud,naval})[id]()
  bound(0,-2,1,88,30,91,14)
  bound(0,-13,1,66,22,70,10)
 }else if(eyeWrap(id))blindfold()
 else if(id==='black')acetate()
 else if(slot==='eyes')glasses()
 else if(id==='ears')ears()
 else if(id==='headphones')arch=headphones()
 else clips()
 kit.finish(root)
 root.name=headCatalog[id][0]
 for(const o of root.children)o.userData.millinery=id
 const fit=arch?fitHeadset(T,root,shapes,arch):null
 const dye=id==='cloud'?bakerFinish(T,root):null
 const wrap=eyeWrap(id)?fitEyeWrap(T,root):null
 return {root,shapes,fit,dye,wrap,dispose(){kit.dispose(root)}}
}


// Express the inner crown in either skull space (hair) or the headphone
// frame (spring). Pressure is continuous across the edge of the lining.
// All coefficients are cached until one of these two frames changes.
function capLining(T,hat,cap,root=null){
 const local=new T.Vector3(),fwd=cap.quaternion.clone().invert()
 const offset=new T.Vector3().copy(cap.position).negate()
 if(root)offset.add(root.position)
 offset.applyQuaternion(fwd)
 if(root)fwd.multiply(root.quaternion)
 const back=fwd.clone().invert()
 const stamp=hat+'|'+offset.toArray()+'|'+fwd.toArray()
 const ramp=t=>(t=clamp(t,0,1),t*t*(3-2*t))
 function press(r,weight){
  local.copy(r).applyQuaternion(fwd).add(offset)
  const fade=root?ramp((24-local.y)/8):ramp((29-local.y)/14)
  if(!fade)return
  // The beret is cut slightly off centre. Only the upper half of the
  // liner tapers, the lower part follows the cylindrical sweatband.
  const wx=local.x-(hat==='beret'?2*ramp((10-local.y)/17):0),wy=Math.min(0,local.y-8)
  const q=Math.sqrt((wx*wx+.94*local.z*local.z)/(40*40)+wy*wy/(31*31))
  if(q<=.92)return
  const e=q-.92
  local.set(wx,wy,local.z).applyQuaternion(back)
  r.addScaledVector(local,-weight*fade*e*e/(q*(e+.08)))
 }
 // Open up space just above and below the peak, tapering to zero
 // towards the temples. Work in the cap's moving frame. Never overwrite
 // the pin's saved hair coordinates, even during a drag on the cap.
 function pinOffset(sine,cosine,y){
  if(hat!=='cloud')return 0
  local.set(44*sine,y,44*cosine).applyQuaternion(fwd).add(offset)
  const a=ramp((local.z-8)/15)*ramp((43-Math.abs(local.x))/9)
  if(!a)return 0
  const v=local.y
  const upper=ramp((v-2)/10)*ramp((18-v)/6)
  const lower=ramp((v-14)/6)*ramp((36-v)/16)
  return a*(8.8*lower-3.85*upper)
 }
 return {stamp,press,pinOffset}
}

// Fit an accessory once per edit. Use the authored positions every time
// so fitting and removing other pieces can never accumulate stretch.
function fitHeadset(T,root,shapes,anchors){
 const vertex=new T.Vector3(),axis=new T.Vector3(1,0,0),slope=new T.Vector3()
 const curves=[]
 for(const {geometry:g} of root.children){
  const pos=g.attributes.position,indices=[]
  for(let i=0;i<pos.count;i++)if(pos.getY(i)<-7.2)indices.push(i)
  if(indices.length)curves.push({g,pos,indices,rest:pos.array.slice()})
 }
 const arc=anchors.map(()=>new T.Vector3())
 // Compression in the hair under the brim, and at the crown.
 const profiles={beret:[8.35,4.5],beanie:[7.55,4.2],cloud:[7.35,3.9],naval:[8.35,4.3]}
 const ramp=t=>(t=clamp(t,0,1),t*t*(3-2*t))
 let stamp
 function fit(y,hat,ears,cap=null){
  const lining=cap&&capLining(T,hat,cap,root)
  const next=y+'|'+hat+'|'+ears+'|'+(lining?.stamp||'')
  if(stamp===next)return
  stamp=next
  const [inset,sink]=profiles[hat]||[0,0]
  function bend(r){
   const h=-r.y-7.2
   if(h<=0)return r
   const arch=ramp(h/25),side=ramp(h/(hat?11.55:21))
   const edge=r.x/46.65
   r.x-=side*edge*(1+inset)
   r.y+=arch*(sink-y)+1.82*edge*edge*arch
   r.z-=arch*(1.45+(ears?8:0))
   lining?.press(r,side)
   return r
  }
  for(const {g,pos,indices,rest} of curves){
   for(const i of indices){
    bend(vertex.fromArray(rest,3*i))
    pos.setXYZ(i,vertex.x,vertex.y,vertex.z)
   }
   pos.needsUpdate=true
   g.computeVertexNormals();g.computeBoundingSphere()
   if(g.boundingBox)g.computeBoundingBox()
  }
  for(let j=0;j<arc.length;j++){
   const b=bend(arc[j].fromArray(anchors[j]))
   if(!j)continue
   const a=arc[j-1],shape=shapes[j+1]
   vertex.addVectors(a,b).multiplyScalar(.5).toArray(shape.center)
   shape.size[0]=a.distanceTo(b)+2.4
   shape.q.setFromUnitVectors(axis,slope.subVectors(b,a).normalize())
  }
 }
 fit(0,null,false)
 return fit
}


// A moving brim may carry several pins. The kit bakes patches in face
// order and each batch uses hat-local coordinates. Index contiguous
// runs once so a fitting touches only the patches along its ray.
function hatSurfaceProbe(T,cap){
 const patches=[],a=new T.Vector3(),b=a.clone(),c=a.clone(),p=a.clone()
 const ray=new T.Ray(),q=new T.Quaternion()
 for(const child of cap.children){
  const g=child.geometry,points=g.attributes.position.array,faces=g.index.array
  for(let start=0;start<faces.length;start+=96){
   const end=Math.min(start+96,faces.length),box=new T.Box3()
   for(let k=start;k<end;k++)box.expandByPoint(a.fromArray(points,3*faces[k]))
   patches.push({box,points,faces,start,end})
  }
 }
 return (sine,cosine,y)=>{
  q.copy(cap.quaternion).invert()
  ray.origin.set(91*sine,y,91*cosine).sub(cap.position).applyQuaternion(q)
  ray.direction.set(-sine,0,-cosine).applyQuaternion(q)
  let closest=Infinity
  for(const {box,points,faces,start,end} of patches){
   if(!ray.intersectsBox(box))continue
   for(let i=start;i<end;i+=3){
    a.fromArray(points,3*faces[i]);b.fromArray(points,3*faces[i+1]);c.fromArray(points,3*faces[i+2])
    if(ray.intersectTriangle(a,b,c,false,p))closest=Math.min(closest,ray.origin.distanceToSquared(p))
   }
  }
  return closest>68*68?0:91-Math.sqrt(closest)
 }
}

// Worn pieces follow the same pivot as the eyes and jaw. The release
// threshold measures motion left over after sliding over the hair surface.
function makeHeadwear(T,skull,ward){
 const V=T.Vector3,Q=T.Quaternion,deg=Math.PI/180
 const {props}=ward,stock=new Map(),loose=new Map()
 let dragging=null,revision=0,owner=null,shown='',current=[],lining=null
 const center=id=>id==='ears'?new V(0,-43,0):!eyeWrap(id)&&headCatalog[id][2]==='eyes'?new V(0,0,-10):new V()
 function get(id){
  let item=stock.get(id)
  if(!item){
   const {root,shapes,dispose,fit,dye,wrap}=tailorHeadwear(T,id)
   const origin=center(id)
   item={id,root,fit,dye,wrap,shapes:fit?shapes:shapes.map(b=>({...b,center:new V(...b.center).sub(origin).toArray()})),origin,dispose,
    label:headCatalog[id][0],mobile:true,kind:'headwear',attached:true,slot:headCatalog[id][2]}
   dye?.(s.headwear.cloudTone)
   stock.set(id,item)
  }
  return item
 }
 function pin(item,adj){
  const {root,id,slot}=item
  const {x,roll}=adj
  let y=adj.y
  if(clipItem(id)){
   // Interpolate horizontal sections of the bob. The back of the
   // hairstyle extends farther down than the fringe at the temples.
   const t=x*deg,c=Math.cos(t),k=Math.sin(t)
   if(lining)y+=lining.pinOffset(k,c,y)
   const b=(y-(c<0?7:3))/(c<0?61:56)
   const r=Math.sqrt(Math.max(.12,1-b*b))
   const rx=44*r+.63,rz=(c<0?46.5:44.2)*r+1.33
   root.position.set(rx*k,y,rz*c-.38)
   root.rotation.set(-.92*Math.asin(clamp(b,-.94,.94)),t,roll*deg,'YXZ')
   // If a hat covers the pin, re-seat it on the actual outer shell.
   // This ray only runs on an edit, never in the regular animation loop.
   const hat=current.find(k=>headCatalog[k][2]==='hat')
   if(hat&&y<1){
    const cap=get(hat)
    cap.probe??=hatSurfaceProbe(T,cap.root)
    const worn=cap.probe(k,c,y)+.51
    if(worn>Math.hypot(root.position.x,root.position.z)){
     root.position.set(worn*k,y,worn*c)
     root.rotation.x=clamp((-y-18)*.022,-.08,.62)
    }
   }
  }else if(item.fit){
   const hat=current.find(k=>headCatalog[k][2]==='hat')||null,ears=current.includes('ears')
   // Keep the upper cup just below the hem. The two sides share a
   // rigid axle, so rolling one cup up also lowers the opposite one.
   const turn=roll*deg*(hat?.82:1),lean=Math.sin(turn)
   let height=hat&&y<0?y*.19:y
   if(hat)height+=44*Math.abs(lean)*(9-height)/10.33
   item.band={y,hat,ears}
   root.rotation.set(-.042,x*.013,turn,'ZXY')
   root.position.set(x*(hat?.14:.245)-(hat?23:11)*lean,height,0)
   item.fit(height,hat,ears,hat?get(hat).root:null)
  }else if(item.wrap){
   root.position.set(0,10.48+y,0)
   root.rotation.set(0,x*.021,roll*deg,'YXZ')
   item.wrap(x,y,roll)
  }else if(slot==='eyes'){
   // Follow the nose profile as the player slides the frame. Rotate it
   // around the face instead of translating both pads away from the nose.
   const turn=x*.029
   const seat=34.18-.052*y+.006*y*y
   root.position.set(seat*Math.sin(turn),11.63+y,seat*Math.cos(turn))
   root.rotation.set(-.078-y*.015,turn,roll*deg,'YXZ')
  }else{
   const a=x*.017,b=y*.028
   const hats=slot==='hat'
   const raised=!hats&&current.some(k=>headCatalog[k][2]==='hat')
   root.rotation.set(-b,a,roll*deg,'ZXY')
   root.position.set(0,hats?-31:0,hats?b*10:b*20).applyQuaternion(root.quaternion)
   root.position.y+=y*(hats?.39:.58)-(raised?8:0)
   root.position.x+=x*.53
  }
  root.updateMatrix()
  if(slot==='hat')lining=capLining(T,id,root)
  if(slot==='hat'&&dragging?.item===item){
   for(const other of current){
    if(other==='headphones'||(id==='cloud'&&clipItem(other))){
     pin(get(other),s.headwear.mounts[other]||headPosition(other))
    }
   }
  }
 }
 function recall(id){
  const p=loose.get(id)
  if(!p)return
  p.cleanup?.()
  props.remove(p);loose.delete(id)
  const obj=get(id).root
  obj.removeFromParent();obj.position.setScalar(0);obj.quaternion.identity()
  revision++
 }
 function unpin(item,pose){
  const {id,root,origin,shapes,label}=item
  const g=new T.Group()
  if(item.fit){
   if(pose){
    const {y,hat,ears}=s.headwear.band||{y:0,hat:null,ears:false}
    item.fit(y,hat,ears)
   }else{
    // Once clear of the brim the arch springs back to the selected
    // ear height. Rebuild its contacts before handing off to physics.
    item.fit(item.band.y,null,false)
    s.headwear.band={y:item.band.y,hat:null,ears:false}
   }
  }
  if(pose){
   g.position.fromArray(pose);g.quaternion.fromArray(pose,3).normalize()
   g.position.clamp(new V(wardWalk.x0,wardWalk.y0,wardFloorZ),new V(wardWalk.x1,wardWalk.y1,wardPoseZ))
  }else{
   g.quaternion.multiplyQuaternions(skull.quaternion,root.quaternion)
   g.position.copy(root.position).applyQuaternion(skull.quaternion).add(skull.position)
   g.position.add(origin.clone().applyQuaternion(g.quaternion))
  }
  root.position.copy(origin).negate();root.quaternion.identity();g.add(root)
  const p=props.add('head-'+id,label,g,{record:false,kind:'headwear',shapes,mass:item.slot==='hat'?.62:item.fit?.83:clipItem(id)?.085:.25})
  p.savePose=()=>{
   if(s.headwear&&loose.get(id)===p)s.headwear.dropped[id]=[...p.pos.toArray(),...p.q.toArray()]
  }
  p.recycle=()=>{
   delete s.headwear.dropped[id]
   if(item.fit)delete s.headwear.band
   recall(id)
   return true
  }
  loose.set(id,p);props.wake(p);p.savePose();revision++
  return p
 }
 function sync(preview,previewColor){
  if(!s.headwear)readHeadwear()
  const state=s.headwear
  if(owner!==state){
   dragging=null;shown='';current=[];lining=null
   for(const id of loose.keys())recall(id)
   for(const item of stock.values())item.root.removeFromParent()
   owner=state
   stock.get('cloud')?.dye(state.cloudTone)
   for(const [id,pose] of Object.entries(state.dropped))unpin(get(id),pose)
  }
  if(!state.worn.length&&!preview&&!shown)return
  const list=preview===false?[]:preview?wearHead(state.worn,preview):state.worn
  const style=bakerIndex(preview==='cloud'&&previewColor!=null?previewColor:state.cloudTone)
  const stamp=list.length?style+'|'+list.map(id=>{const d=state.mounts[id]||headPosition(id);return id+':'+d.x+','+d.y+','+d.roll}).join('/'):''
  if(shown===stamp)return
  shown=stamp
  for(const id of current)if(!list.includes(id)&&!loose.has(id))get(id).root.removeFromParent()
  current=list.slice()
  if(!current.some(k=>headCatalog[k][2]==='hat'))lining=null
  // Attach the hat first so dependent fittings see its current transform.
  const layer=id=>headCatalog[id][2]==='hat'?0:clipItem(id)?2:1
  for(const id of [...list].sort((a,b)=>layer(a)-layer(b))){
   const item=get(id)
   recall(id);delete state.dropped[id]
   item.dye?.(style)
   if(item.fit)delete state.band
   if(item.root.parent!==skull)skull.add(item.root)
   if(dragging?.item!==item)pin(item,state.mounts[id]||headPosition(id))
  }
  revision++
 }
 function begin(item,point){
  const {id,root}=item
  const adj=s.headwear.mounts[id]||headPosition(id)
  // Preserve the actual point on the brim or frame when it becomes
  // a free body, including a twist or one very large pointer event.
  const grip=point.clone().sub(skull.position).applyQuaternion(skull.quaternion.clone().invert())
   .sub(root.position).applyQuaternion(root.quaternion.clone().invert()).sub(item.origin)
  dragging={item,base:{...adj},adj,pos:root.position.clone(),grip,q:skull.quaternion.clone(),turn:0}
 }
 function move(delta,height,angle=0,editing=false,screenTravel=0){
  if(!dragging)return
  const {item,base,q,pos}=dragging,{id,root,slot}=item
  const d=new V(delta.x,-delta.y,delta.z+height).applyQuaternion(q.clone().invert())
  const clip=clipItem(id),hat=slot==='hat'||id==='ears',phones=!!item.fit
  const a=base.x*deg
  const slide=clip?Math.cos(a)*d.x-Math.sin(a)*d.z:d.x
  const outward=clip?Math.sin(a)*d.x+Math.cos(a)*d.z:hat?-d.y:d.z
  if(angle)dragging.turn+=angle/deg
  const next=headPosition(id,{
   x:base.x+slide*(clip?1.58:hat?.72:.82),
   y:base.y+(hat?d.z*.57+d.y*.26:phones?d.y*.8:d.y),
   roll:base.roll+dragging.turn+(hat?slide*.83:phones?slide*.54:0)
  })
  dragging.adj=next
  pin(item,next)
  if(editing){revision++;return}
  const residual=d.clone().add(pos).sub(root.position)
  const travel=d.length()
  // In a macro view the physical release path may exceed the whole
  // viewport. Cap it using net cursor displacement, never path length.
  const stress=Math.max(residual.length()/(hat?34:phones?30:clip?23:21),outward/(hat?24:phones?22:clip?14:15),
   travel/(clip?35:hat||phones?42:30),screenTravel/(hat||phones?.315:clip?.29:.24))
  dragging.stress=clamp(stress,0,1)
  // Let the rigid-body solver carry the rest of a fast swipe.
  root.position.addScaledVector(residual,dragging.stress**2*.62/Math.max(1,stress))
  revision++
  if(stress<1)return
  const grip=dragging.grip
  s.headwear.worn=wearHead(s.headwear.worn,id,false)
  dragging=null
  const looseItem=unpin(item)
  sync()
  return props.begin(looseItem,grip.applyQuaternion(looseItem.q).add(looseItem.pos))
 }
 function finish(cancel=false){
  if(!dragging)return
  const {item,base,adj}=dragging
  s.headwear.mounts[item.id]=cancel?base:adj
  pin(item,cancel?base:adj)
  dragging=null;revision++;sync()
 }
 sync()
 return {stock,loose,get,sync,begin,move,finish,restore(){owner=null;sync()},get lining(){return lining},get wrap(){return current.find(eyeWrap)},get held(){return dragging},get revision(){return revision}}
}

