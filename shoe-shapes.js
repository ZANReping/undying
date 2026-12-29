// The wardrobe chips display the same dyes used on the leather,
// contrast panels and hardware (or the running shoe's racing stripe).
const shoeStyles={
 loafers:[
  ['酒红','#52232a','#72393a','#e3b469'],
  ['曜石银','#1b1b27','#332f3b','#d6deed'],
  ['焦糖杏','#9b5836','#f1d7ac','#efa95c'],
  ['孔雀青','#104141','#276560','#e8c485']
 ],
 sneakers:[
  ['海军蓝','#f1e6d6','#263953','#c64d42'],
  ['冰川蓝','#e7eef4','#4675ab','#73d0dc'],
  ['蜜桃粉','#efb4bd','#a8546f','#fff0d9'],
  ['夜光橙','#232734','#505a70','#ff7132']
 ],
 boots:[
  ['暮紫','#302936','#45353f','#e3b469'],
  ['栗棕','#643529','#945132','#efbd74'],
  ['雪绒白','#f1e8da','#b6b1bb','#dbe4ef'],
  ['石榴红','#4d1327','#84283f','#e8b471']
 ],
 slippers:[
  ['人字拖','#9cdace','#e8f6e7','#26717c'],
  ['棉拖鞋','#2d5477','#faf1db','#df8e55'],
  ['皮革拖','#b87846','#dca775','#ffdd9b'],
  ['编织草拖','#c8995e','#eccb91','#a77541']
 ],
 maryjanes:[
  ['经典漆黑','#201d29','#363241','#ebc177'],
  ['奶油双带','#f7e8d6','#855439','#daa052'],
  ['樱桃丁字','#86213c','#52172b','#ffc099'],
  ['雾蓝丝绒','#35466f','#788bb0','#d6e6fc']
 ],
 heels:[
  ['墨玉细跟','#1c3a40','#29595b','#dfb36d'],
  ['红绒踝带','#85233a','#4e1e30','#edc28a'],
  ['双色方跟','#f4d4b8','#322431','#c99167'],
  ['鸢尾交叉','#625285','#ae93cd','#f4d7cb']
 ],
 sandals:[
  ['琥珀','#b16139','#95432c','#e3b469'],
  ['远洋蓝','#234469','#406693','#d2e8f2'],
  ['橄榄绿','#42513c','#a6ac79','#e0b266'],
  ['樱花粉','#c46c77','#f0b2b2','#ffd495']
 ]
}

// Fitted shoe lasts, built in the local ankle coordinate system.
// Rows use U (outward), V (down the leg) and W (above the mattress).
// Batch piping, welts, eyelets and stitches into one draw per shoe.
const heelPosts=[25.2,22,20.6,23]
// Plantar flexion from the heel seat to the metatarsals. The front
// platform and the heel tip share a ground plane, while the toe keeps
// its original rocker. The same map bends the worn foot and its socks.
function archDrop(rise,t,h){
 return rise*(footSoft(8,43,t)*footSoft(57,48,h)-.46)*footSoft(-4,24,t*soleC+h*soleD)
}
function archPoint(p,rise){
 const d=archDrop(rise,p.y*soleC+p.z*soleD,p.y*soleD-p.z*soleC)
 p.y+=d*soleD;p.z-=d*soleC
 return p
}
function shoeBuilder(T,rise){
 const V=T.Vector3,P=[],C=[],F=[],coarse=[],finish=[],cache=new Map()
 function vertex(p,paint,light=1){
  const [tone,grip=.5,metal=0]=Array.isArray(paint)?paint:[paint]
  if(!cache.has(tone))cache.set(tone,new T.Color(tone))
  const color=cache.get(tone)
  C.push(color.r*light,color.g*light,color.b*light)
  if(rise){
   const d=archDrop(rise,p.y*soleC+p.z*soleD,p.y*soleD-p.z*soleC)
   P.push(p.x,p.y+d*soleD,p.z-d*soleC)
  }else P.push(p.x,p.y,p.z)
  finish.push(grip,metal)
 }
 function patch(n,m,point,paint,loop=false,around=false,detailOnly=false){
  const first=P.length/3,span=loop?n:n+1
  for(let j=0;j<=m-Number(around);j++)for(let i=0;i<span;i++){
   const u=i/n,v=j/m
   vertex(point(u,v),typeof paint==='function'?paint(u,v):paint)
  }
  for(let j=0;j<m;j++)for(let i=0;i<n;i++){
   const a=first+j*span+i,b=a+(i+1===span?1-span:1)
   const shift=around&&j+1===m?-j*span:span
   F.push(a,b,a+shift,b,b+shift,a+shift)
  }
  if(detailOnly)return
  // Re-use the very same vertices for the distant silhouette. Always
  // retain the terminal row/column and each patch's periodic seam.
  const sx=n>=56?3:n>=12?2:1,sy=m>=24?3:m>=6?2:1
  for(let j=0;j<m;j+=sy)for(let i=0;i<n;i+=sx){
   const u=Math.min(n,i+sx),v=Math.min(m,j+sy)
   const a=first+j*span+i,b=first+j*span+(loop&&u===n?0:u)
   const jump=span*((around&&v===m?0:v)-j)
   coarse.push(a,b,a+jump,b,b+jump,a+jump)
  }
 }
 // Parallel transport the ribbon frame over the chord so a braid can
 // bend through a corner without its edge flipping upside down.
 function thread(points,r,paint,sides=5,loop=false){
  if(points.length<2)return
  const count=points.length
  const n=new V(),b=new V(),t=new V()
  let prev=null
  const first=P.length/3
  for(let i=0;i<count;i++){
   const l=loop?(i+count-1)%count:Math.max(0,i-1),h=loop?(i+1)%count:Math.min(count-1,i+1)
   t.subVectors(points[h],points[l]).normalize()
   if(prev)n.applyQuaternion(new T.Quaternion().setFromUnitVectors(prev,t))
   else n.set(0,0,1),Math.abs(t.z)>.8&&n.set(0,1,0)
   b.crossVectors(t,n).normalize()
   n.crossVectors(b,t).normalize()
   prev=t.clone()
   for(let k=0;k<sides;k++){
    const a=k*2*Math.PI/sides
    vertex(points[i].clone().addScaledVector(n,r*Math.cos(a)).addScaledVector(b,r*Math.sin(a)),paint)
   }
  }
  for(let i=0;i<count-Number(!loop);i++)for(let k=0;k<sides;k++){
   const a=first+i*sides+k,b=first+i*sides+(k+1)%sides
   const d=(i+1===count?1-count:1)*sides
   F.push(a,b,a+d,b,b+d,a+d)
  }
  if(r<.28)return
  const steps=count-Number(!loop),stride=steps>=28?3:steps>=9?2:1
  const arc=sides>=6?2:1
  for(let i=0;i<steps;i+=stride)for(let k=0;k<sides;k+=arc){
   const end=Math.min(steps,i+stride),jump=((loop&&end===steps?0:end)-i)*sides
   const a=first+i*sides+k,b=first+i*sides+(k+arc>=sides?0:k+arc)
   coarse.push(a,b,a+jump,b,b+jump,a+jump)
  }
 }
 function line(fn,r,paint,steps=18,sides=5,loop=false){
  thread(Array.from({length:steps+Number(!loop)},(_,i)=>fn(i/steps)),r,paint,sides,loop)
 }
 function stitches(fn,n,paint,r=.115){
  for(let i=0;i<n;i++)thread([fn((i+.07)/n),fn((i+.68)/n)],r,paint,4)
 }
 function finishMesh(){
  const geo=new T.BufferGeometry()
  geo.setIndex(F)
  geo.setAttribute('position',new T.Float32BufferAttribute(P,3).setUsage(T.DynamicDrawUsage))
  geo.setAttribute('leather',new T.Float32BufferAttribute(P,3))
  geo.setAttribute('finish',new T.Float32BufferAttribute(finish,2))
  geo.setAttribute('color',new T.Float32BufferAttribute(C,3))
  geo.computeVertexNormals()
  geo.setIndex(F.concat(coarse))
  geo.setDrawRange(0,F.length)
  geo.userData.surfaceCount=F.length
  geo.computeBoundingBox();geo.computeBoundingSphere()
  const mat=shoeMaterial(T)
  const mesh=new T.Mesh(geo,mat)
  mesh.castShadow=true;mesh.receiveShadow=true
  return mesh
 }
 return {patch,line,thread,stitches,finishMesh}
}
function shoeCurve(table,x,c=1){
 let b=1
 while(b<table.length-1&&table[b][0]<x)b++
 const a=table[b-1],d=table[b],before=table[Math.max(0,b-2)],after=table[Math.min(table.length-1,b+1)]
 const h=d[0]-a[0],t=clamp((x-a[0])/h,0,1)
 const l=(d[c]-before[c])*h/(d[0]-before[0]),r=(after[c]-a[c])*h/(after[0]-a[0])
 return lerp(a[c],d[c],t*t*(3-2*t))+t*(1-t)*((1-t)*l-t*r)
}
function makeShoe(T,id,key,pattern,tone=0,snug=false){
 if(!Number.isInteger(tone)||tone<0||tone>3)tone=0
 const V=T.Vector3,pi=Math.PI,sin=Math.sin,cos=Math.cos
 const slide=key==='slippers',mary=key==='maryjanes',high=key==='heels'
 const sport=key==='sneakers',tall=key==='boots',open=key==='sandals'||slide,penny=key==='loafers'
 const dress=high||mary
 const rise=high?heelPosts[tone]-6.43:0
 const {patch,line,thread,stitches,finishMesh}=shoeBuilder(T,rise)
 const sideSign=side(id)
 // Keep the original last and contact pads for every colourway. New
 // trims follow the curved upper, including the flexing boot shaft.
 const [name,body,panel,accent]=shoeStyles[key][tone]
 // Piping (toe overlay for trainers), thread, tread and lining.
 const [binding,seam,sole,lining]={
  loafers:[
   [0x351e26,0xc79070,0x24202a,0x24212c],
   [0x100f17,0x817f8b,0x191823,0x272733],
   [0x5e352b,0xffe6c1,0x412d29,0xe8c499],
   [0x102b31,0xbac7a7,0x17242a,0x352734]
  ],
  sneakers:[
   [0xe1ddd5,0xaca195,0x24202a,0xfaede0],
   [0xb2cfe5,0x7898b7,0x253b5c,0xf7fbff],
   [0xf9d8d3,0xa75d68,0x865364,0xfff3e8],
   [0x353b4a,0x94a2ad,0x171824,0x8791a3]
  ],
  boots:[
   [0x211e29,0x91756a,0x24202a,0x24212c],
   [0x331d1a,0xc78f5b,0x2b2021,0x352323],
   [0x6e6e81,0xfef9f3,0x6f6773,0x9293a0],
   [0x281929,0xc9917a,0x241825,0x281826]
  ],
  slippers:[
   [0x43696a,0xf4fff9,0x33666a,0xccebe3],
   [0x102f49,0xfaf2e0,0x2a3a4f,0x9dacae],
   [0x60371d,0xfde5c1,0x593323,0xd6a870],
   [0x8d613c,0xffe8c3,0x513723,0xead3a4]
  ],
  maryjanes:[
   [0x100f18,0x938477,0x151319,0xb28b6f],
   [0x633a24,0xfadbaa,0x3a251a,0xd7bc9b],
   [0x53132b,0xee9f8b,0x361521,0xe2ac8c],
   [0x1c2845,0xcddbf6,0x1f2332,0xa7a8c7]
  ],
  heels:[
   [0x12252c,0x799c9b,0x181820,0xc7a484],
   [0x431320,0xf4beaa,0x261a1d,0xa67869],
   [0x412937,0xaa745e,0x33242a,0xdeb692],
   [0x403756,0xeaccea,0x302938,0xba9db8]
  ],
  sandals:[
   [0x622d21,0xf7c687,0x24202a,0xe5b879],
   [0x152f49,0x99c8cf,0x162638,0xa4967d],
   [0x3c2e21,0xf7d994,0x403125,0xe2b278],
   [0x892f47,0xffded2,0x703542,0xf6c7a3]
  ]
 }[key][tone]
 const brass=[accent,.27,.55],silver=[0xc6cfdf,.27,.62],gold=[tone?accent:0xc99652,.41,.32]
 const hide=[body,dress?(tone===3||high&&tone===1?.74:tone?.32:.21):slide&&tone===3?.9:tall&&tone===2?.76:tall?.34:penny?(tone===1?.23:.295):open?.47:.79]
 const vamp=[sport?binding:panel,dress?.3:slide&&tone===3?.85:tall&&tone===2?.61:tall?.37:penny?.31:open?.46:.48]
 const edge=[sport?panel:binding,tall?.37:penny?.33:open?.48:.64]
 const ink=[tone&&!sport&&!open?lining:0x24212c,.72],rubber=[sole,.64],cloud=[lining,.59],red=[accent,.49]
 const ease=(x,a,b)=>footSoft(a,b,x)
 const pwr=(x,f)=>Math.sign(x)*Math.pow(Math.abs(x),f)
 // T runs along the outsole. H is positive down from the instep.
 const shoePt=(u,t,h)=>new V(u,t*soleC+h*soleD,t*soleD-h*soleC)
 const breadth=[
  [-12,0,-.53],[-10,7.45,-.61],[-6,10.72,-.73],[1,12.45,-.75],[10,12.39,-.48],
  [21,12.14,.34],[31,13.75,.18],[41,15.62,.05],[48,15.85,-.34],[55,15.35,-1.08],
  [60,13.32,-2.31],[64,10.81,-3.53],[67,6.32,-4.14],[68,0,-4.35]]
 // The heel is narrower than the metatarsals. Shorten the unused
 // ends independently, preserving toe breadth instead of scaling the
 // shoe uniformly. Open soles follow the two measured heel heights.
 const toeRoom=id===6?1.25:0
 const fittedT=t=>t+(open?4.87:2.26)*ease(t,18,-12)-(open?3.43+toeRoom:dress?2.2:1.45)*ease(t,44,68)
 const wide=t=>shoeCurve(breadth,t)+(sport?.48:open?-.39:dress?-.48:-.2)*ease(t,-12,-5)*ease(t,68,57)
   -(open?.85:.51)*ease(t,24,3)*ease(t,-12,-5)
 const axis=t=>shoeCurve(breadth,t,2)+(id===6?.72:-.38)*ease(t,7,50)
 // Heights along the heel, waist, ball and toe taken from the posed
 // bare soles. The sock allowance increases over the toe pocket.
 const bedSection=[[-9,33.6,34.8],[8,33.6,34.8],[14,33.9,35.3],[22,35.5,36.95],
  [33,39.5,40.67],[39,41,41.75],[44,41,41.69],[49,41.68,42.1],[54,41.15,40.96],
  [58,39.8,39.2],[64,37.74,37.48]]
 const seat=t=>open?shoeCurve(bedSection,fittedT(t),id-4)+1.12+(snug?0:.71+.65*ease(t,30,56)):
  38.24+5.54*ease(t,14,43)-4.47*ease(t,50,70)
 const tread=(x,t,h)=>shoePt(x,fittedT(t),h)
 const thick=sport?6.15:slide?[3.73,6.85,4.85,5.4][tone]:open?3.69:high?2.82:4.21
 function welt(phi,off=0,shift=0){
  const a=phi*2*pi,t=28-40*cos(a)
  const x=axis(t)+Math.sign(sin(a))*wide(t)+off*sin(a)
  return tread(x,t-off*cos(a),seat(t)+shift)
 }
 const strip=(fn,lo,hi,n=16,m=3,paint=hide)=>patch(n,m,(u,v)=>fn(u,lerp(lo,hi,v)),paint)
 // Bevel the outsole and each welt independently so they catch the
 // side light even at a shallow grazing angle.
 const steps=[[-.65,-.97],[-.26,-.16],[.34,.15],[thick-.34,.15],[thick+.12,-.26],[thick+.28,-.85]]
 for(let j=0;j<steps.length-1;j++){
  const [y,r]=steps[j],[h,b]=steps[j+1]
  const paint=sport?[cloud,cloud,cloud,edge,rubber][j]:open?[vamp,hide,[tone?lining:0xb97b48,.73],edge,rubber][j]:[edge,vamp,[tone?binding:0x39303a,.54],rubber,rubber][j]
  patch(96,1,(u,v)=>welt(u,lerp(r,b,v),lerp(y,h,v)),paint,true)
 }
 for(const bottom of [false,true]){
  const paint=bottom?rubber:open?[lining,.74]:edge
  patch(52,6,(k,j)=>{
   const angle=k*pi,t=28-39.1*cos(angle)
   return tread(axis(t)+(2*j-1)*Math.max(.16,wide(28-40*cos(angle))-.53*sin(angle)),
    t,seat(28-40*cos(angle))+(bottom?thick+.275:-.6)-.05*sin(j*pi))
  },paint)
 }
 line(u=>welt(u,.19,.78),sport?.34:.24,sport?red:open?edge:rubber,100,5,true)
 line(u=>welt(u,.22,thick-.84),.164,sport?edge:open?seam:ink,100,5,true)
 if(!sport)stitches(u=>welt(u,-.38,-.32),100,seam,.124)
 // Rubber heel, curved channels and a separate underside.
 const heel=tall?5.75:penny?3.4:mary?5.6:high?heelPosts[tone]:0
 // Heel stack from the seat to its replaceable tip. A broad block and
 // a turned stiletto have different landing footprints, not just dyes.
 const post=(u,v)=>{
  const a=2*pi*u,block=tone===2,curve=block?.48:.87
  const flare=block?1-v*.24:.135+.865*(1-v)**4+.033*ease(v,.78,.98)
  const t=4.25+3.7*v-13.1*pwr(cos(a),curve)*flare
  return tread(-.6+10.48*pwr(sin(a),curve)*flare,t,seat(3)+thick-.1+heel*v)
 }
 if(high){
  patch(40,15,post,hide,true)
  patch(40,2,(u,v)=>post(u,.91+v*.09),rubber,true)
  patch(40,2,(u,v)=>post(u,1).lerp(post(u+.5,1),.5*v),rubber,true)
  line(t=>post(t,.91),.29,brass,40,6,true)
  if(tone===2)for(let i=1;i<5;i++)line(t=>post(t,i*.159),.215,vamp,40,5,true)
 }else if(heel){
  const block=(u,v)=>{
   const a=u*2*pi,t=3.2-14.86*pwr(cos(a),.58)*(1-.054*v)
   return tread(axis(t)+11.12*pwr(sin(a),.67)*(1-.092*v),t,seat(t)+thick-.09+heel*v)
  }
  patch(48,3,block,edge,true)
  patch(48,1,(u,v)=>block(u,1).lerp(tread(-.76,3.2,seat(3.2)+thick+heel),v),ink,true)
  line(u=>block(u,.81),.33,rubber,56,5,true)
 }
 for(let i=0;i<18;i++){
  const t=-7+i*4.13
  if(heel&&t>14&&t<31||high&&t<31)continue
  const w=(t<16&&heel?9.4:wide(t)-1.85)
  for(const side of [-1,1]){
   const f=(u,v)=>{
    const l=(.11+.84*u)*w*side,y=t+(u-.5)*1.96+v
    return tread(axis(y)+l,y,seat(y)+thick+(t<16?heel:0)+.43)
   }
   line(u=>f(u,0),sport?.77:.41,sport&&i%5===0?red:[tone?sole:0x3b3541,.77],4)
  }
 }

 // Last stations give lateral centre, half width, lower and upper
 // height in a *turning* section. The rocker meets a flat tread.
 const last=[
  [-19,1.1,11.74,-10.82,12.1],[-9,.59,10.98,-10.82,11.6],
  [0,.18,10.65,-10.95,11.86],[7,-.4,11.35,-11.7,14.8],
  [14,-.68,11.97,-16.7,17.57],[18,-.72,12.15,-20.13,18.1],
  [23,-.71,12.12,-22.41,18.1],[26,-.81,12.12,-21.22,18],
  [31,-.75,12.18,-17.55,17.24],[36,-.13,12.68,-17.38,16.09],
  [40,.01,13.49,-18,14.1],[44,.08,14.48,-19.1,10.8],
  [49,-.24,15.11,-20,6.25],[54,-.51,15.6,-20,3.15],
  [60,-.56,15.44,-20,1.12],[65,-1.04,14.92,-19,.36],
  [70,-2.03,13.61,-18,-.02],[74,-3.24,11.65,-17,-.97],
  [77,-3.8,9.23,-16.9,-1.88],[79.5,-4.2,5.78,-15.54,-4.14],
  [80.52,-4.27,2.94,-12.31,-6.15],[80.97,-4.3,0,-9.15,-9.15]]
 function shin(d,a,k){
  const {lines,radii}=pattern
  let i=0
  while(i<lines.length-2&&lines[i+1].d<d)i++
  const f=clamp((d-lines[i].d)/(lines[i+1].d-lines[i].d),0,1)
  const angle=((a/(2*pi))%1+1)%1*sockColumns
  const b=Math.floor(angle),j=(b+1)%sockColumns
  const radius=h=>lerp(radii[h*sockColumns+b],radii[h*sockColumns+j],angle-b)
  const x=lerp(lines[i].x,lines[i+1].x,f),z=lerp(lines[i].h,lines[i+1].h,f)
  const r=lerp(radius(i),radius(i+1),f)+k
  return new V(x+r*sin(a),d,z+r*cos(a))
 }
 function upper(d,a,off=0){
  if(d< -19){
   const fold=ease(d,-54,-24)*ease(d,-12,-23)
   const extra=.55*fold*sin(d*.91+1.23*cos(a))+1.46*ease(d,-62,-107)
   return shin(d,a,2.84+extra+off)
  }
  if(open&&!(slide&&tone===1)){
   // Evaluate the actual skin section, including the asymmetric toe
   // rake. Add binding and sock allowance along the surface normal.
   const point=shin(d,a,(snug?.72+.65*ease(d,39,59):1.18+1.12*ease(d,39,59))+off)
   const row=soleBasis(d-.342*point.x*ease(d,49,65))
   return point.set(point.x,row.y-row.s*point.z,row.z+row.c*point.z)
  }
  const smooth=ease(d,2,44),toe=ease(d,53,77),round=ease(d,76,81)
  const base=soleBasis(d)
  const cx=shoeCurve(last,d)+(id===6?.51:-.31)*smooth
  const f=(sport?.79:tall?.28:0)*(1-round)
  const width=shoeCurve(last,d,2)+f-(sport?.5:dress?.71:.46)*(1-round)*(1-.73*toe)
  const y0=shoeCurve(last,d,3)-f-(id===6?.78:0)*smooth*(1-round)
  const y1=shoeCurve(last,d,4)+f+.52*toe-(sport?.58:dress?1.15:.82)*(1-round)
  const curve=(.93-.17*smooth-.18*toe)+.3*round
  const u=cx+(width+off)*pwr(sin(a),curve)
  const h=(y0+y1)*.5+((y1-y0)*.5+off)*pwr(cos(a),.9-.135*smooth+.23*round)
  const pt=new V(u,base.y-base.s*h,base.z+base.c*h)
  if(d< -7)pt.lerp(shin(d,a,2.84+off),ease(d,-7,-19))
  if(d>=19){
   const t=pt.y*soleC+pt.z*soleD,depth=pt.y*soleD-pt.z*soleC
   const flat=ease(d,19,34)*ease(cos(a),-.19,-.83)
   if(flat)pt.lerp(shoePt(u,t,seat(t)+.36+off),flat)
   // Pull the lower quarters against the welt instead of inflating
   // the entire instep just to conceal a gap below the heel.
   if(depth>23&&t<67.4){
    const factor=ease(depth,23,seat(t))
    const lip=width*.92,cap=wide(t)-.5
    const wall=Math.max(Math.abs(pt.x-axis(t)),Math.min(cap,lip+1.02)*.982)
    const g=ease(Math.abs(sin(a)),.39,.95)
    pt.x=lerp(pt.x,axis(t)+Math.sign(sin(a))*wall,factor*g)
   }
  }
  const forward=pt.y*soleC+pt.z*soleD
  const trim=fittedT(forward)-forward
  pt.y+=trim*soleC;pt.z+=trim*soleD
  return pt
 }
 function ribbon(start,end,low,high,off,paint,m=12,n=4){
  const fn=(u,v)=>upper(lerp(start,end,v),lerp(low,high,u),off)
  patch(m,n,fn,paint)
  return fn
 }
 function stud(pos,across,up,r,paint){
  const u=across.clone().normalize(),v=up.clone().normalize(),w=new V().crossVectors(u,v).normalize()
  patch(10,5,(a,b)=>pos.clone().addScaledVector(u,r*sin(2*pi*a)*sin(pi*b)).addScaledVector(v,r*cos(2*pi*a)*sin(pi*b)).addScaledVector(w,r*.62*cos(pi*b)),paint,true)
 }
 function buckle(surface,chain,tone){
  const rim=t=>{
   const a=t*2*pi
   return surface(.5+.5*pwr(sin(a),.37),.5+.5*pwr(cos(a),.37))
  }
  line(rim,chain,tone,32,7,true)
  line(t=>surface(.49,t),chain*.71,tone,8)
  line(t=>surface(t*.57,.53),chain*.53,tone,7)
 }
 // Padded keeper and rolled bow loops. Parametrise the band over the
 // last so that the ribbon hugs the instep even on the inside foot.
 function bow(d,rise,width,cloth,trim){
  for(const s of [-1,1]){
   const tail=(u,v)=>upper(d+v*(11-2.1*Math.abs(2*u-1)),s*(.07+.49*v+u*.2),rise-.08-.8*v+.43*sin(pi*u))
   patch(5,8,tail,cloth)
   for(const k of [0,1])line(t=>tail(k,t),.17,trim,10)
   const loop=(u,v)=>{
    const a=2*pi*u,t=(1-cos(a))*.5
    const fold=(v-.5)*(3.5+5.8*t)
    return upper(d+fold+sin(a)*.87-t*1.05,s*(.046+t*width),rise+1.5+1.25*sin(a)+.28*cos(2*pi*v))
   }
   patch(20,6,loop,cloth,true)
   for(const k of [0,1])line(t=>loop(t,k),.3,trim,24,5,true)
  }
  const knot=(u,v)=>upper(d+3.2*cos(u*2*pi),.26*(v-.5),rise+1.48+1.94*sin(u*2*pi))
  patch(14,4,knot,trim,true)
  for(const k of [0,1])line(t=>knot(t,k),.29,cloth,16,5,true)
 }
 if(!open){
  const neck=a=>dress?11.8+(high?41:37)*ease(cos(a),-.31,.875)+
    (high?2.5:1.6)*sin(a)**2+(high&&tone===3?5:0)*ease(cos(a),.64,1):tall?-108+1.77*cos(a):sport?2.2+8.3*ease(cos(a),-.42,.94)+2.2*sin(a)**2:10.61+10.6*ease(cos(a),-.22,1)
  const upperPoint=(u,v)=>{
   const a=2*pi*u,start=neck(a)
   const d=lerp(start,80.97,v)
   return upper(d,a)
  }
  // Match the base of a trainer to the toe guard at the narrow end.
  // Coarse and fine grids otherwise expose contrasting slivers where
  // the two surfaces converge on the pole.
  const shell=sport&&tone?(_,v)=>v>.91?vamp:hide:dress&&(mary||tone===2)?(_,v)=>v>.86?vamp:hide:hide
  patch(52,tall?93:54,upperPoint,shell,true)
  // Lined, rounded opening. The toe end closes to one shared pole.
  patch(60,3,(u,v)=>upper(neck(u*2*pi)+v*.37,u*2*pi,-2.67+v*2.76),edge,true)
  patch(60,2,(u,v)=>upper(neck(u*2*pi)+v*3,u*2*pi,-2.63),ink,true)
  const facing=(u,k=.25)=>upper(neck(u*2*pi)+.4,u*2*pi,k)
  line(u=>facing(u,.17),sport?.95:.59,sport?edge:vamp,68,8,true)
  stitches(u=>upper(neck(u*2*pi)+1.94,u*2*pi,.23),41,seam,.128)
  // Heel counter with a centre seam and independent piping.
  const counter=(u,v)=>{
   const a=lerp(.58,1.42,u)
   return upper(lerp(17.3,33.7,v)-4.6*Math.abs(cos(a*pi)),a*pi,.4)
  }
  patch(28,10,counter,sport?edge:vamp)
  line(u=>counter(u,0),.31,edge,28)
  for(const half of [-1,1]){
   const seamPoint=t=>upper(lerp(neck(pi)+1.4,29,t),pi+.068*half,.51)
   stitches(seamPoint,11,seam,.11)
  }
  if(dress){
   // Mouth binding follows a curved opening. Strap ends sink into the
   // quarters. Keep buckle tongues and punched eyelets separate.
   const band=(d,breadth,skew=0,rise=.66)=>{
    const path=(u,v,k=0)=>{
     const a=(u-.5)*3.98
     return upper(d+skew*sin(a)+(v-.5)*breadth,a,rise+.31*sin(pi*v)+k)
    }
    patch(36,5,path,hide)
    for(const e of [0,1]){
     line(t=>path(t,e),.245,vamp,38)
     stitches(t=>path(t,e?.83:.17,.06),27,seam,.092)
    }
    buckle((u,v)=>path(.72+u*.149,v,.8),.43,brass)
    for(const u of [.62,.665,.709])stud(path(u,.51,.18),new V(1,0,0),new V(0,1,0),.4,edge)
    return path
   }
   const cap=(u,v)=>{
    const a=(u-.5)*4.39
    const d=lerp((mary?61:63)+2.6*cos(2*a)-6.5*ease(Math.abs(a),.6,1.79),80.93,v)
    return upper(d,a,.47*(1-v*v))
   }
   if(mary||tone===2){
    patch(34,17,cap,vamp)
    line(u=>cap(u,0),.24,edge,38)
    stitches(u=>cap(u,.078),26,seam)
   }
   if(mary){
    if(!tone)band(23,7.25,1.7)
    if(tone===1){band(17,4.75);band(30,4.76,-.8)}
    if(tone===2){
     band(18,5.9)
     const tab=(u,v)=>upper(17+38*v,(u-.5)*(.41+.23*v),1.2+.33*sin(pi*u))
     patch(8,28,tab,vamp)
     for(const u of [.12,.88])stitches(v=>tab(u,v),25,seam)
     line(t=>upper(19+2.86*cos(2*pi*t),.183*sin(2*pi*t),1.9),.46,brass,24,6,true)
    }
    if(tone===3){band(26,6.26);bow(26,1.47,.91,vamp,brass)}
   }else if(!tone){
    // Slender gold-edged piped pump with a faceted keeper.
    line(u=>facing(u,.68),.17,brass,72,6,true)
    buckle((u,v)=>upper(55.8+5.9*v,(u-.5)*.91,1.02),.47,brass)
    patch(16,5,(u,v)=>upper(56+5.3*v,(u-.5)*.82,.6+.6*sin(pi*v)),vamp)
   }else if(tone===1){
    const ankle=(u,v,k=0)=>upper(-4.5+5*v-1.12*cos(2*pi*u),u*2*pi,k+.4)
    patch(48,5,ankle,vamp,true)
    for(const j of [0,1])line(t=>ankle(t,j),.34,hide,52,6,true)
    buckle((u,v)=>ankle(.147+.105*u,v,1.03),.49,brass)
    patch(9,19,(u,v)=>upper(-2+19*v,pi+(u-.5)*.63,.9),hide)
    for(const u of [-1,1])line(t=>upper(-1+t*17,pi+u*.29,1),.22,brass,16)
   }else if(tone===2){
    bow(55,.65,.78,vamp,brass)
   }else{
    band(24,4.4,9.12);band(24,4.4,-9.12,1.31)
    stud(upper(24,0,1.76),new V(1,0,0),new V(0,1,0),1.46,brass)
   }
  }
  if(penny){
   // Moccasin apron, hand-stitched welt and rolled penny strap.
   const apron=(u,v)=>{
    const a=(u-.5)*1.94*(1-.18*v)
    const d=lerp(24.4-3.12*Math.sin(a)**2,77.2-7.2*Math.sin(a)**2,v)
    return upper(d,a,.39)
   }
   patch(22,31,apron,vamp)
   for(const sign of [0,1]){
    line(v=>apron(sign,v),.465,hide,29,7)
    stitches(v=>apron(sign?.95:.05,v),22,tone?seam:0xd39f79)
   }
   line(u=>apron(u,1),.44,hide,22,6)
   stitches(u=>apron(u,.982),10,tone?seam:0xdeaa7b)
   const strap=(u,v)=>{
    const a=(u-.5)*3.55
    return upper(lerp(30.67,41.2,v)+2.1*cos(2*a),a,.98-.49*ease(Math.abs(a),1,1.82))
   }
   patch(34,9,strap,hide)
   for(const b of [0,1]){
    line(u=>strap(u,b),.32,edge,32)
    stitches(u=>strap(u,b?.87:.13),26,seam,.126)
   }
   if(!tone){
    const keeper=(u,v)=>upper(35.9+v*4.3,lerp(-.68,.68,u),1.55)
    patch(16,4,keeper,edge)
    buckle((u,v)=>upper(36.1+v*4.4,lerp(-.46,.46,u),2.05),.47,brass)
    for(const d of [-1,1])stud(upper(38.1,d*.72,1.4),new V(1,0,0),new V(0,1,0),.69,gold)
   }else if(tone===1){
    // Polished silver snaffle with two mounting tabs and a hinge.
    for(const s of [-1,1]){
     const ring=t=>upper(37.4+3.22*cos(2*pi*t),s*(.564+.19*sin(2*pi*t)),1.84)
     line(ring,.61,brass,24,8,true)
     patch(9,5,(u,v)=>upper(35.46+3.3*v,s*(.68+.46*u),1.19+1.51*(1-u)**2),vamp)
     line(t=>upper(37.4+.87*sin(pi*t),s*(.39-.37*t),1.72+.52*t),.83,brass,12,8)
    }
    stud(upper(37.4,0,2.1),new V(1,0,0),new V(0,1,0),1.55,silver)
   }else if(tone===2){
    // Split kiltie. Every tab has a shaped tip and an unstitched end.
    for(let i=-4;i<=4;i++){
     const flap=(u,v)=>{
      const d=40.5+v*(13.3-.19*i*i+1.38*(1-Math.abs(2*u-1)))
      return upper(d,(i+.443*(2*u-1))*(.139+.021*v),1.01+.45*sin(pi*u)+.71*v**3)
     }
     patch(5,7,flap,hide)
     line(t=>flap(t,1),.19,edge,6)
    }
    for(const s of [-1,1]){
     line(t=>upper(38+7*t,s*(.64-.6*t),1.6+.86*sin(pi*t)),.62,edge,10)
     line(t=>upper(36.2+5.67*t,s*(.22+.38*sin(t*pi)),2),.69,brass,13,7)
    }
    ribbon(36,44,-.19,.19,2.25,vamp,6,6)
   }else bow(37.5,1.63,.784,vamp,brass)
  }

  if(sport){
   // Separate canvas tongue and two opposing rows of eyelets.
   const tongue=(u,v)=>upper(lerp(2.92,tone?54:50,v)+.8*cos(u*2*pi),lerp(-.53,.53,u),.95)
   patch(16,22,tongue,vamp)
   line(u=>tongue(u,0),.82,cloud,14,7)
   ribbon(7,14,-.36,.36,1.45,edge,10,5)
   for(let i=0;i<3;i++)line(t=>upper(9.2+i*1.29,t*.23-.11,1.71),.29,i?cloud:red,6)
   // The first stations turn sharply away from the viewer over the
   // instep. Space the laces by visible length along that bend.
   const hole=tone?[14.2,27.4,36.1,43.5,50.4]:null
   const eye=(s,j,u)=>upper((hole?hole[j]:14.2+j*7.53)+1.1*sin(u*pi*2),s*(.605+.066*cos(u*2*pi)),1.052)
   for(const side of [-1,1]){
    const flap=(u,v)=>upper(lerp(9.1,tone?53.6:50.3,v)+1.56*sin(pi*u),side*(.44+.52*u),.62)
    patch(8,24,flap,cloud)
    stitches(u=>flap(.9,u),17,seam)
    line(u=>flap(.07,u),.37,edge,26)
    if(tone!==1)for(let j=0;j<5;j++)line(t=>eye(side,j,t),.33,j===0?red:silver,12,5,true)
    const quarter=(u,v)=>{
     const a=side*(1.+1.18*u)
     return upper(lerp(17+22*u,26+21*u,v),a,.58)
    }
    if(tone===3){
     // High-contrast stitched webbing braces the two lace rails.
     for(let j=0;j<3;j++){
      const rail=(u,v)=>upper(18+j*10+u*(18-j*6)+3.2*v,side*(.88+1.32*u),.87)
      patch(14,3,rail,j===1?red:edge)
      line(t=>rail(t,.22),.24,cloud,15)
     }
    }else{
     patch(15,7,quarter,edge)
     patch(14,3,(u,v)=>upper(22+21*u+1.41*v,side*(1.01+1.18*u),.93),cloud)
     patch(15,6,(u,v)=>upper(30+12*u+4*v,side*(1.01+.95*u),.64),red)
     stitches(t=>quarter(t,0),13,tone?seam:0x85919f,.117)
    }
    for(let i=0;i<3;i++){
     const fn=t=>upper(54+i*2.1+t*2,side*(1+t*.35),.37)
     line(fn,.32,edge,5)
    }
    if(!tone||tone===3)for(let j=0;j<4;j++){
     line(t=>{
      const a=side*(.59-1.18*t),d=hole?lerp(hole[j],hole[j+1],t):14.4+(j+t)*7.53
      return upper(d,a,1.62+1.23*sin(pi*t)+(side>0?.45:0)+.4*cos(pi*t))
     },tone?.46:.595,tone?red:cloud,16,7)
    }
   }
   if(tone===1){
    // Two wrap-over hook-and-loop bands with dipped, rounded ends.
    for(const [d,colour] of [[28,edge],[43,vamp]]){
     const cross=(u,v)=>{
      const a=lerp(-1.16,1.11,u)+.069*sin(v*pi)*ease(u,.78,1)
      return upper(d+11*(v-.5)+sin(a)*1.24,a,.21+.95*ease(Math.abs(a),1.2,.86)+.75*ease(Math.abs(a),1,.51)+.34*sin(pi*v))
     }
     patch(25,8,cross,colour)
     for(const end of [0,1]){
      line(t=>cross(t,end),.34,red,23)
      stitches(t=>cross(t,end?.84:.16),22,cloud)
     }
     line(t=>cross(1,t),.49,edge,10,6)
     ribbon(d-2.1,d+3.7,.67,.91,2.47,red,6,4)
    }
   }else{
    line(t=>upper(hole?hole[4]:44.5,lerp(-.61,.61,t),1.92),.63,tone?red:cloud,16,7)
    if(tone===2){
     for(let j=1;j<4;j++){
      const band=(u,v)=>upper(hole[j]-1.4+v*2.8,lerp(-.61,.61,u),1.43+.87*sin(pi*u)+.36*sin(pi*v))
      patch(16,4,band,red)
      line(t=>band(t,0),.31,cloud,16)
     }
     bow(15.1,1.97,.68,red,hide)
    }else if(tone===3){
     const toggle=ribbon(12.4,19.6,-.254,.254,3.45,edge,12,4)
     for(const v of [0,1])line(u=>toggle(u,v),.7,rubber,12,7)
     for(const u of [0,1])line(v=>toggle(u,v),.64,rubber,6)
     line(t=>upper(16,.21*(t-.5),3.69),.84,red,6,6)
     for(const s of [-1,1])line(t=>upper(6+7*t,.14*s,2.22+.8*t),.54,red,8,6)
     line(t=>upper(6+t*1.62,(t-.5)*.42,2.49),.83,rubber,9,6)
    }
   }
   // Reinforced toe, double stitch and rear pull loop.
   const toe=(u,v)=>{
    const a=(u-.5)*4.54
    return upper(lerp(70.34-10.35*ease(Math.abs(a),.21,1.7),80.83,v),a,.43)
   }
   patch(32,11,toe,vamp)
   line(u=>toe(u,0),.32,cloud,36)
   stitches(u=>toe(u,.09),24,seam,.13)
   if(tone){
    // Punched canvas vents on the vamp; a thin inset rim catches
    // the grazing light. Keep these out of the distant mesh.
    for(let row=0;row<3;row++)for(let j=row-3;j<=3-row;j++){
     const d=55.6+3.61*row-.26*j*j
     const vent=(t,v=1)=>{
      // Invert the superellipse so a central vent and one on the
      // steep sides of the toe have the same physical diameter.
      const y=d+.64*v*cos(2*pi*t),off=.28+.095*v
      const width=shoeCurve(last,y,2)+.79+off
      const curve=.76-.18*ease(y,53,77)
      const angle=Math.asin(pwr((j*2.98+.59*v*sin(2*pi*t))/width,1/curve))
      return upper(y,angle,off)
     }
     patch(7,1,(u,v)=>vent(u,.014+.986*v),tone===3?rubber:edge,true,false,true)
     line(t=>vent(t),.126,vamp,8,4,true)
    }
   }
   patch(6,13,(u,v)=>upper(lerp(15.5,-4,v),pi+(u-.5)*.61,1.43+1.2*sin(pi*v)),red)
   line(t=>upper(-4,pi+(t-.5)*.57,1.55),.58,edge,8,6)
  }
  if(tall){
   // Tall shaft, curved gores, brass zipper and a double ankle belt.
   for(const sign of [-1,1]){
    const face=(u,v)=>{
     const a=sign*(.86+u*1.63+.09*sin(v*6.28))
     return upper(lerp(neck(a)+1.8,10+9*u,v),a,.39)
    }
    patch(16,58,face,vamp)
    for(const j of [0,1]){
     line(t=>face(j,t),.36,edge,56)
     stitches(t=>face(j?.963:.037,t),46,seam,.135)
    }
   }
   if(tone===1){
    // Turned riding cuff with high outside arc and brass snap.
    const cuff=(u,v)=>{
     const a=2*pi*u
     return upper(lerp(neck(a)+.24,-82+5.7*sin(a),v),a,.78+.81*sin(pi*v)+.69*v)
    }
    patch(56,12,cuff,vamp,true)
    line(t=>cuff(t,1),.73,edge,60,7,true)
    stitches(t=>cuff(t,.93),51,seam,.16)
    for(const d of [-91,-84])stud(upper(d,1.57,1.91),new V(0,1,0),new V(0,0,1),1.31,brass)
    // Converging harness straps and a polished ring at either side.
    for(const s of [-1,1]){
     for(const j of [-1,1]){
      const link=(u,v)=>upper(-10.9+u*(j===1?19:38)+v*5.5,s*(1.47+j*(.23+u*1.19)),1.08)
      patch(23,5,link,edge)
      line(t=>link(t,.06),.33,hide,22)
     }
     line(t=>upper(-8+4.6*cos(t*pi*2),s*(1.47+.33*sin(t*pi*2)),1.52),.82,brass,26,8,true)
    }
   }else if(tone===2){
    // Quilted channels swell towards the middle of each padded row.
    for(let i=0;i<6;i++){
     const roll=(u,v)=>{
      const a=2*pi*u
      return upper(-105+i*12.7+12.7*v+1.1*cos(a),a,.74+sin(pi*v)*(i===0?2.1:1.15))
     }
     patch(48,6,roll,i===0?vamp:hide,true)
     line(t=>roll(t,1),.39,vamp,52,5,true)
    }
    for(const s of [-1,1]){
     patch(5,25,(u,v)=>upper(-82+82*v,s*(.56+.21*u),2.27),vamp)
     for(let i=0;i<6;i++){
      const d=-77+14*i
      line(t=>upper(d+1.7*sin(2*pi*t),s*(.66+.11*cos(2*pi*t)),2.45),.5,brass,14,6,true)
      if(i!==5)line(t=>upper(d+14*t,s*(.66-1.32*t),2.72+.96*sin(pi*t)+(s===1?.56:0)),.81,hide,16,6)
     }
    }
    bow(-81,2.82,.57,vamp,hide)
   }else if(tone===3){
    // Tapered front panel, inset diamond and matching chevron piping.
    const peak=(u,v)=>{
     const a=(u-.5)*(1.42-.92*v)
     return upper(lerp(-105,-25,v)-8.33*Math.abs(sin(a))*v,a,.81+.63*sin(pi*u))
    }
    patch(20,30,peak,vamp)
    for(const sign of [0,1])line(t=>peak(sign,t),.52,brass,31,6)
    for(const base of [-92,-87,-82]){
     const sweep=(u,v)=>upper(base+7.7*cos(pi*(u-.5))+2*v,2.96*(u-.5),1.53)
     patch(26,3,sweep,base===-87?brass:edge)
    }
    const crest=t=>upper(-81+7.7*pwr(cos(t*pi*2),1.85),.34*pwr(sin(t*pi*2),1.85),2.34)
    line(crest,.65,brass,28,7,true)
    stud(upper(-81,0,2.33),new V(1,0,0),new V(0,1,0),2.08,edge)
   }
   const belts=[ [[-104,9],[-18,8],[-4,6]], [[-19,7]], [[-7,7]], [[-104,7],[-21,6],[-10,6]] ]
   for(const [d,span] of belts[tone]){
    const belt=(u,v,lift=.96)=>{
     const a=2*pi*u
     // Let the top welt ride over the raised, tapered front panel.
     if(tone===3&&d< -80)lift+=.86*ease(cos(a),.55,.82)
     return upper(d+v*span+(d< -20?1:-1.4)*cos(a),a,lift)
    }
    patch(56,5,belt,edge,true)
    for(const v of [0,1])line(t=>belt(t,v,1),.375,v?hide:vamp,56,6,true)
    buckle((u,v)=>upper(d+.12+span*v,lerp(.89,1.72,u),1.85),.56,brass)
    stud(upper(d+.5*span,.52,1.4),new V(1,0,0),new V(0,1,0),.76,brass)
   }
   const zip=(u,k)=>upper(lerp(tone===1?-75:-93,-21,u),-1.69+k,tone===2?.81+1.27*ease(u,1,.885):.96)
   for(const side of [-1,1])line(u=>zip(u,side*.082),.46,hide,52)
   for(let j=0;j<38;j++)line(t=>zip((j+.12*t)/38,t*.128-.064),.23,gold,3,4)
   const start=tone===1?-74:-92
   buckle((u,v)=>upper(start+v*6.4,-1.61-u*.16,tone===2?2.64:1.63),.43,brass)
   line(u=>upper(start+11-u*12,-1.69,tone===2?2.85:1.75),.77,edge,9)
   for(let i=0;i<2;i++)line(t=>upper(60+1.1*i+5.6*cos((t-.5)*3.45),(t-.5)*4.42,.26),.19,i?seam:edge,31)
  }
 }else{
  // Open sandals. Both ends of each arched strap meet the cushioned
  // footbed. No hidden closed toe or texture cut-out beneath them.
  const strap=(d,span,skew,paint,k)=>{
   const shape=(u,v)=>{
    const a=(u-.5)*4.88
    const row=d+span*(v-.5)+skew*sin(a)
    const p=upper(row,a,.22+k+(slide?.87*sin(pi*v):0))
    const forward=p.y*soleC+p.z*soleD,t=forward-(fittedT(forward)-forward)
    if(t> -11&&t<67){
     const edge=tread(axis(t)+(a<0?-1:1)*(wide(t)-.5),t,seat(t)+.1)
     const blend=footSoft(1.74,2.44,Math.abs(a))
     p.lerp(edge,blend)
    }
    return p
   }
   patch(44,7,shape,paint)
   for(const j of [0,1]){
    line(t=>shape(t,j),.37,j?edge:vamp,46,6)
    stitches(t=>shape(t,j?.84:.16),32,seam,.148)
   }
   return shape
  }
  if(slide){
   // Heel remains open. Raised arch straps and a padded heel cup use
   // the same flexible sole rim as the sandal without ankle bands.
   const rim=(u,v)=>{
    const a=(u-.5)*pi*1.53,t=6-16*cos(a)
    return tread(axis(t)+10.2*sin(a),t,seat(t)-.56-1.29*sin(pi*u)*sin(pi*v))
   }
   patch(40,5,(u,v)=>{
    const p=rim(u,v)
    p.x-=1.7*v*sin((u-.5)*pi*1.53)
    return p
   },cloud)
   if(tone===0){
    // Flexible Y thong with its toe post between the inner two digits.
    const end=upper(56,-.48,.49)
    const t=end.y*soleC+end.z*soleD
    line(u=>end.clone().lerp(shoePt(end.x,t,seat(t)),u),.83,edge,7,8)
    for(const side of [-1,1]){
     const thong=(u,v)=>{
      const a=lerp(-.48,side*2.3,u)+side*(v-.5)*.31*(1-u)
      const d=56-(side===1?21.4:24.6)*u+(v-.5)*5.1
      const p=upper(d,a,.33+.66*sin(v*pi))
      const landing=21+(v-.5)*6.53
      return p.lerp(tread(axis(landing)+side*(wide(landing)-.84),landing,seat(landing)),ease(u,.66,1))
     }
     patch(32,6,thong,hide)
     for(const k of [0,1])line(u=>thong(u,k),.43,edge,32,6)
     line(u=>thong(u,.5),.33,vamp,32,6)
    }
    stud(end,new V(1,0,0),new V(0,1,0),1.69,red)
    line(u=>welt(u,.13,1.93),.31,vamp,92,6,true)
   }else if(tone===1){
    // Slipper shell is quilted in two diagonal directions. Its fleece
    // lining rolls over the curved rim. The back is completely open.
    const pile=[panel,.96],shell=(u,v,lift=0)=>{
     const a=u*pi*2,d=lerp(31+6*cos(a)-2*cos(a*2),80.97,v)
     const tuft=Math.abs(sin(6*a+v*23)*sin(6*a-v*23))
     return upper(d,a,(1.12+1.45*tuft+lift)*ease(v,1,.78))
    }
    patch(68,47,shell,[body,.92],true)
    for(let i=0;i<12;i++)for(const side of [-1,1]){
     line(t=>shell(i/12+side*.61*t,t,.11),.124,[binding,.86],36)
    }
    line(u=>shell(u,0),2.18,pile,72,10,true)
    for(let k=0;k<4;k++)line(u=>shell(u,.049+.011*k,.42*sin(46*pi*u)),.38,pile,90,5,true)
    for(let i=0;i<40;i++){
     const u=i/40
     stud(shell(u,0,1.59),new V(cos(2*pi*u),0,-sin(2*pi*u)),new V(0,1,0),1.05,pile)
    }
    line(u=>welt(u,.24,2.82),.64,red,85,6,true)
   }else if(tone===2){
    // A single moulded leather saddle with a wide adjustable keeper.
    const soleBand=strap(43,28,-1.37,hide,.22)
    const keeper=strap(35.6,8,1.45,vamp,1.83)
    buckle((u,v)=>keeper(.6+u*.138,v),.63,brass)
    for(const u of [.46,.50,.54,.58])stud(keeper(u,.5),new V(1,0,0),new V(0,1,0),.6,edge)
    for(const j of [0,1])line(t=>soleBand(t,j),.63,vamp,42,6)
    for(const t of [.077,.923])stitches(u=>soleBand(t,u),14,seam,.135)
    line(t=>welt(t,-1.69,-.77),.57,hide,100,5,true)
   }else{
    // Interlaced straw. Alternate the height of warp and weft at
    // every crossing, and split the exposed welt into two plaits.
    const mat=strap(43,23,.55,[binding,.91],.18)
    const lift=(u,v,h)=>{
     const p=mat(u,v)
     const a=(u-.5)*4.88,row=soleBasis(43+23*(v-.5))
     return p.addScaledVector(new V(sin(a),-row.s*cos(a),row.c*cos(a)),h*ease(u,0,.19)*ease(u,1,.81))
    }
    for(let i=0;i<13;i++){
     const v=(i+.5)/13
     line(u=>lift(u,v,1+.43*sin(25*pi*u)*(-1)**i),.78,i%3?hide:vamp,78,5)
    }
    for(let i=0;i<25;i++){
     const u=(i+.5)/25
     line(v=>lift(u,v,1-.43*sin(13*pi*v)*(-1)**i),.81,i%3?vamp:red,42,5)
    }
    for(let j=0;j<2;j++)for(const sign of [-1,1]){
     const wave=u=>welt(u,.23+sign*.38*cos(104*pi*u),1.55+2.43*j+sign*.46*sin(104*pi*u))
     line(wave,.6,j?hide:vamp,208,5,true)
    }
   }
  }else if(!tone){
   strap(52,8.43,-5.55,hide,-.09)
   strap(45,7.4,6.85,vamp,.49)
   strap(32.4,6.6,1.22,hide,.06)
  }else if(tone===1){
   // Nautical T-bar, inset contrast braid and a pair of open rings.
   strap(51,11.32,-.72,vamp,.06)
   strap(32,6.86,1.7,hide,.11)
   const bar=(u,v)=>upper(4+49*v,(u-.5)*(.36+.27*v),.96+.48*sin(pi*u))
   patch(7,31,bar,hide)
   for(const s of [0,1]){
    line(t=>bar(s,t),.29,vamp,32)
    stitches(t=>bar(s?.84:.16,t),29,seam)
   }
   for(const d of [32,50])line(t=>upper(d+3.28*cos(2*pi*t),.232*sin(2*pi*t),1.67),.68,brass,24,7,true)
  }else if(tone===2){
   // Narrow crossed reeds. Offset only the crossing rows; each
   // individual strip still meets the edge of the footbed.
   for(const [d,skew,paint,k] of [[35,-6,hide,0],[45,-6,hide,0],[53,-6,hide,0],[40,6,vamp,.84],[49,6,vamp,.84]]){
    strap(d,4.66,skew,paint,k)
   }
   for(const d of [37.5,47,51])stud(upper(d,d===51?.34:-.39,1.44),new V(1,0,0),new V(0,1,0),.86,brass)
  }else{
   strap(52,7.9,-6,hide,-.09)
   strap(35.5,8,7.7,vamp,.18)
   strap(44,6.67,.96,hide,.58)
   // A five-petal leather rosette. Overlapping lobes rise from
   // the front strap, each with a rolled edge and central crease.
   for(let i=0;i<5;i++){
    const a=2*pi*i/5
    const petal=(u,v)=>{
     const t=u*2*pi,r=4.39+3.95*v*cos(t),w=3.35*v*sin(t)
     return upper(44+r*cos(a)-w*sin(a),.19+(w*cos(a)+r*sin(a))*.053,2.03+1.05*(v*v)+r*.058+w*.12)
    }
    patch(16,4,petal,vamp,true)
    line(t=>petal(t,1),.3,hide,19,5,true)
    line(t=>upper(44+5*cos(a)*t,.19+.265*sin(a)*t,2.84-.5*t),.19,seam,6)
   }
   stud(upper(44,.19,3.57),new V(1,0,0),new V(0,1,0),2.17,brass)
  }
  if(!slide){
  patch(48,4,(u,v)=>upper(1.95+6*v-1.5*cos(u*2*pi),u*2*pi,.14),hide,true)
  for(const k of [1.95,7.95])line(u=>upper(k-1.5*cos(u*2*pi),u*2*pi,.15),.31,edge,52,6,true)
  for(const dir of [-1,1]){
   const fn=(u,v)=>{
    const a=dir*(1.6+.58*v)
    const p=upper(lerp(4.7,24,u),a,.08)
    const t=p.y*soleC+p.z*soleD
    return p.lerp(tread(axis(t)+dir*(wide(t)-.71),t,seat(t)+.25),footSoft(.62,1,u))
   }
   patch(17,5,fn,vamp)
   line(t=>fn(t,.88),.23,edge,16)
   line(t=>fn(t,.06),.23,edge,16)
  }
  buckle((u,v)=>upper(1.26+v*6.6,.85+u*.92,1.11),.55,brass)
  for(const k of [.37,.09,-.19])stud(upper(4,k,.57),new V(1,0,0),new V(0,1,0),.56,brass)
  }
  line(t=>welt(t,-1.16,-.67),.31,seam,101,6,true)
 }

 const mesh=finishMesh(),geo=mesh.geometry,A=geo.attributes
 mesh.name=(id===5?'右':'左')+(slide?name:shoeNames[key]+(tone?' · '+name:''))
 mesh.matrixAutoUpdate=false
 const xAxis=new V(),yAxis=new V(),zAxis=new V(),center=new V(),inverse=new T.Matrix4()
 const delta=new V(),p=new V(),n=new V(),basis=new T.Matrix4()
 const source=A.leather.array,pos=A.position.array,normal=A.normal.array
 const restNormals=normal.slice(),shaft=[],bands=[],byRow=[]
 const bend=new Float64Array(source.length/3)
 // Vertices at the same shin height share a transform into shoe space.
 // Keep the rest shape, stitch weights and articulated band separate.
 for(let j=0;j<source.length;j+=3){
  const v=source[j+1]
  if(v>=14)continue
  const row=Math.round(518+v)
  let band=byRow[row]
  if(!band){
   band=byRow[row]={row,frame:new T.Matrix4(),anchor:-1}
   bands.push(band)
  }
  shaft.push(j)
  bend[j/3]=footSoft(14,-4,v)
 }
 const layer=shaft.map(k=>byRow[Math.round(518+source[k+1])])
 const localX=new V(),localY=new V(),localZ=new V(),frame=new T.Matrix4()
 // Sparse support points along the heel and the outer tread stay in
 // the identical basis as the rigid mesh, including off-axis contact.
 const pads=[]
 for(let i=0;i<40;i++){
  const f=i/40,t=28-40*cos(2*pi*f)
  const h=!high&&t<15.4?heel:0
  const pt=welt(f,-.48,thick+h+(sport?1.14:.74))
  if(high)archPoint(pt,rise)
  pads.push([sideSign*pt.x,pt.y-34,pt.z,t<13?0:t<42?2:5])
 }
 if(high)for(let i=0;i<8;i++){
  const pt=archPoint(post(i/8,1),rise)
  pads.push([sideSign*pt.x,pt.y-34,pt.z,0])
 }
 // Include sidewalls and the toe box. A tread-only hull leaves the
 // exposed upper free to pass through the sheet on a rolled foot.
 // Bin in shoe space once. Preserve oblique extremal points as well
 // as radial ones, including those on a raised heel or boot cuff.
 // The tread stays identical across trims. Keep the style-specific
 // envelope separate so changing the upper never changes its fit.
 const hull=pads.slice()
 const shank={points:[],active:new Uint8Array(581),lo:518}
 {
  shank.active[552]=1
  const ring=16,stride=ring+2,dirs=[]
  for(let j=0;j<ring;j++)dirs.push([cos(j*2*pi/ring),sin(j*2*pi/ring)])
  const bins=new Map()
  for(let k=0;k<source.length;k+=3){
   const x=source[k],y=source[k+1],z=source[k+2]
   if(!tall&&y<14)continue
   const row=y<14?Math.min(-1,Math.floor((y-14)/10)):Math.floor((y-14)/10)
   let bin=bins.get(row)
   if(!bin)bins.set(row,bin={d:new Float64Array(stride).fill(-Infinity),at:new Int32Array(stride)})
   for(let i=0;i<stride;i++){
    const proj=i<ring?dirs[i][0]*x+dirs[i][1]*z:i===ring?y:-y
    if(proj>bin.d[i]){bin.d[i]=proj;bin.at[i]=k}
   }
  }
  for(const {at} of bins.values())for(const k of new Set(at)){
   const x=sideSign*source[k],y=source[k+1],z=source[k+2]
   if(y>=14){
    hull.push([x,y-34,z,y<26?0:y<41?2:x< -4?4:x>4?6:5])
    continue
   }
   const h=Math.round(y+518)
   shank.points.push({h,x,y,z,alpha:bend[k/3]})
   shank.lo=Math.min(h,shank.lo)
   shank.active[h]=1
  }
 }
 const bounds=new T.Box3(),fixed=geo.boundingBox.clone()
 // Keep the dynamic collar contiguous in a single bounded upload.
 const lo=shaft[0],hi=shaft[shaft.length-1]+3
 function distanceView(on){
  const full=geo.userData.surfaceCount
  if(on)geo.setDrawRange(full,geo.index.count-full)
  else geo.setDrawRange(0,full)
 }
 function transform(r,u,v,w,out){
  const dx=u*r.ct-w*r.st,dz=u*r.st+w*r.ct
  out.x=r.c*dx+r.s*(r.sp*dz-r.cp*v)
  out.y=r.s*dx-r.c*(r.sp*dz-r.cp*v)
  out.z=r.cp*dz+r.sp*v
  return out
 }
 // Pull in the moving ankle frame, not in screen axes. The counter is
 // easiest to dislodge from behind; levering on the toe instead takes
 // more travel. The resistance at the boot throat outlasts the heel.
 const travel=slide?[16,20,21,19][tone]:mary?31:high?tone===1?32:24:tall?49:sport?38:open?25:32
 const contact=new V(),arm=new V(),relative=new V(),mat=new T.Matrix4()
 let active=null,pullEdge=null,step=0
 const projected=hull.map(p=>p.slice()),slip=new T.Matrix4(),rotation=new T.Quaternion()
 const torque=new V(),pivot=new V(),response=new V(),old=new V(),offset=new V()

 function resetPull(){
  if(pullEdge)pullEdge.peelLoad=pullEdge.peelFree=pullEdge.peelRoll=0
  pullEdge=active=null;step=0
 }
 function grip(h,origin){
  const pt=origin.world
  contact.set(pt.x,-pt.y,pt.z).applyMatrix4(mat.copy(mesh.matrix).invert())
  const face=origin.triangle
  let weights
  if(face)weights=T.Triangle.getBarycoord(contact,p.fromArray(pos,3*face.a),
   n.fromArray(pos,3*face.b),arm.fromArray(pos,3*face.c),new V())
  const heel=1-ease(sockCourse(contact.y,contact.z,contact.x),1,66)
  if(weights)h.contact={face,weights}
  active={grasp:contact.clone(),face,weights,reach:.96-.18*heel,origin:center.clone(),previous:new V()}
  pullEdge=rig[id].parts.at(-1).edges.at(-1)
  slip.identity()
 }
 // Force is applied at the actual picked triangle. Resolve motion into
 // withdrawal, sideways shear and torsion at the instep. Heel-free
 // slippers have no counter to oppose the first part of the stroke.
 function pull(h,threshold){
  const {x,y,z}=h.vector
  relative.set(x,-y,z).add(arm.subVectors(active.origin,center))
  const side=relative.dot(xAxis),along=relative.dot(yAxis),up=relative.dot(zAxis)
  const forward=along*soleC+up*soleD
  const axial=Math.max(0,along,forward)
  const effort=Math.max(0,Math.hypot(side,axial,.85*up)+Math.min(0,along)*.52+Math.abs(h.roll)*6)
  const load=h.peel=clamp(effort/(threshold*active.reach),0,1)
  const freed=footSoft(slide?.1:.25,1,load)
  const force=load*(1-.32*freed)
  pullEdge.peelRoll=clamp(side/threshold,-1,1)*.235*force
  pullEdge.peelLoad=force
  pullEdge.peelFree=freed
  // Give the supported ends of the foot their share of the incremental
  // pull. A stationary pointer cannot pump momentum into the leg.
  response.subVectors(h.vector,active.previous).clampLength(0,9).multiplyScalar(.178*force)
  active.previous.copy(h.vector)
  for(const node of [pullEdge.a,pullEdge.b]){
   if(!node.invMass)continue
   const share=node===pullEdge.a?.45:.82
   node.px-=response.x*share;node.py+=response.y*share
   node.liftV=clamp((node.liftV||0)+response.z*share,-4,9)
  }
  // A point force on the heel levers the toe down and vice versa.
  // The shaft resists side slip more strongly than the open counter.
  pivot.set(0,25,8)
  arm.subVectors(active.grasp,pivot)
  const give=slide?.49:tall?.18:.29
  p.set(side,along,up).clampLength(0,threshold*active.reach)
  torque.crossVectors(arm,p).multiplyScalar((tall?.000095:.00026)*(.58+freed))
  torque.z+=h.roll*sideSign*.4
  // A snug shoe bears on two sides of the foot. Until its counter
  // clears the heel a twist compresses the lining rather than swinging
  // the whole toe box through the toes.
  torque.clampLength(0,tall?.022:open?.041:.034).multiplyScalar(footSoft(0,.11,load))
  const turn=torque.length()
  if(turn>.00001)rotation.setFromAxisAngle(torque.normalize(),turn)
  else rotation.identity()
  offset.copy(p).multiplyScalar(give+.41*freed)
  // Use independent sole, sidewall and vamp compliance. A small
  // side impulse seats the opposite welt, a larger pull is taken
  // by the leg. The opening still allows sliding along the foot.
  const cap=slide?1.58:open?1.33:1.22
  offset.x=cap*Math.tanh(offset.x/cap)
  const u=offset.y*soleC+offset.z*soleD
  const v=offset.y*soleD-offset.z*soleC
  const alongCap=slide?8.1:open?4.6:3.85
  const pressCap=v<0?.75:slide?1.85:1.47
  const t=u<0?Math.tanh(u):alongCap*Math.tanh(u/alongCap)
  const depth=pressCap*Math.tanh(v/pressCap)
  offset.y=t*soleC+depth*soleD
  offset.z=t*soleD-depth*soleC
  offset.multiplyScalar(footSoft(0,.09,load)).add(pivot).sub(n.copy(pivot).applyQuaternion(rotation))
  slip.makeRotationFromQuaternion(rotation).setPosition(offset)
  return load
 }
 function fitToBed(hold){
  mesh.matrix.multiply(slip)
  let depth=0
  for(const [x,y,z] of hull){
   p.set(x*sideSign,y+34,z).applyMatrix4(mesh.matrix)
   const floor=belowBed(p.x,p.y,p.z)?wardFloorZ:footBed(p.x,p.y)
   depth=Math.max(depth,floor-p.z)
  }
  if(depth>.32)mesh.matrix.elements[14]+=Math.min(depth-.32,delta.setFromMatrixPosition(mesh.matrix).distanceTo(center)+5*hold.peel)
  delta.setFromMatrixPosition(mesh.matrix).sub(center)
  mat.copy(basis).invert().multiply(mesh.matrix)
  for(let i=0;i<hull.length;i++){
   const [x,y,z]=hull[i],out=projected[i]
   p.set(x*sideSign,y+34,z).applyMatrix4(mat)
   out[0]=p.x*sideSign;out[1]=p.y-34;out[2]=p.z
  }
  step=hold.peel*travel
  inverse.copy(mesh.matrix).invert()
 }
 // Transfer the relative displacement of the leather into the broad
 // contact patch underneath it. Evaluate the *posed* skin in both
 // frames. A receding surface cannot pull the foot along with it.
 function squeeze(P,buf){
  if(!active||!step)return
  const {cuff,offsets}=pattern
  const skinToRest=mat.copy(basis).invert()
  const weight=pullEdge.peelLoad
  if(weight<.002)return
  // Cache one tangent and normal offset per welded course. This
  // chart is shared by all the shoes on one side, with no allocation
  // or trigonometry per skin vertex while moving the grip.
  if(!pattern.axes){
   pattern.axes=new Float32Array(cuff.length)
   for(let i=0;i<cuff.length;i+=3){
    const q=soleBasis(cuff[i])
    pattern.axes[i]=q.c;pattern.axes[i+1]=q.s
    pattern.axes[i+2]=q.z*q.c-q.y*q.s
   }
  }
  const axes=pattern.axes
  for(let i=0;i<cuff.length;i+=3){
   const d=cuff[i]
   if(d<(tall?-112:slide?21:-9))continue
   const start=cuff[i+1],end=cuff[i+2],k=offsets[start]
   old.fromArray(P,k)
   p.copy(old).applyMatrix4(skinToRest)
   n.copy(old).applyMatrix4(inverse)
   const v=p.z*axes[i]-p.y*axes[i+1]-axes[i+2]
   const x=p.x+.41
   const length=Math.sqrt(v*v+x*x)
   if(length<3)continue
   const u=x/length,y=-axes[i+1]*v/length,z=axes[i]*v/length
   // Force falls off at the topline, the instep opening and the toe.
   const inside=(n.x-p.x)*u+(n.y-p.y)*y+(n.z-p.z)*z
   if(inside<=.19)continue
   const counter=footSoft(tall?-112:slide?21:-9,tall?-103:slide?30:6,d)
   const vamp=footSoft(27,44,d)
   let patch=tall||sport?1:slide?footSoft(58,42,d):
    open?Math.max(footSoft(15,8,d),footSoft(23,34,d)*footSoft(61,48,d)):
     Math.max(footSoft(.64,-.21,v/length),vamp)
   patch*=counter*footSoft(62,54,d)
   if(!patch)continue
   const press=-patch*(.21+.92*weight)*(inside-.19)/(1+.39*inside)
   response.copy(xAxis).multiplyScalar(u).addScaledVector(yAxis,y).addScaledVector(zAxis,z).multiplyScalar(press)
   const nz=offsetFloorContact(old.z,response.z)
   for(let j=start;j<end;j++){
    const idx=offsets[j]
    buf.push(idx,P[idx],P[idx+1],P[idx+2])
    P[idx]=old.x+response.x;P[idx+1]=old.y+response.y;P[idx+2]=nz
   }
  }
 }
 function update(hold,rows){
  // The sole is a rigid body, the shaft follows the actual leg.
  const r=rows[552]
  if(!r){mesh.visible=false;return}
  mesh.visible=true
  transform(r,sideSign,0,0,xAxis);transform(r,0,1,0,yAxis);transform(r,0,0,1,zAxis)
  center.set(r.x,r.y,r.z).addScaledVector(yAxis,-34)
  basis.makeBasis(xAxis,yAxis,zAxis).setPosition(center)
  inverse.copy(basis).invert()
  mesh.matrix.copy(basis)
  delta.set(0,0,0)
  if(hold&&active)fitToBed(hold)
  else if(active)resetPull()
  const lower=Math.min(544,Math.ceil(rig[id].parts.at(-1).nodes[0].by))
  let changed=false
  for(const band of bands){
   const by=Math.max(lower,Math.min(552,band.row)),a=rows[by]||r
   transform(a,sideSign,0,0,localX)
   transform(a,0,1,0,localY)
   transform(a,0,0,1,localZ)
   frame.makeBasis(localX,localY,localZ).setPosition(a.x,a.y,a.z)
   frame.premultiply(inverse)
   if(band.anchor!==by||!frame.equals(band.frame)){
    band.anchor=by;band.frame.copy(frame);changed=true
   }
  }
  if(changed&&shaft.length){
   bounds.copy(fixed)
   for(let j=0;j<shaft.length;j++){
    const k=shaft[j],band=layer[j],m=band.frame.elements
    const u=source[k],v=source[k+1]+518-band.anchor,w=source[k+2]
    const blend=bend[k/3]
    p.set(m[0]*u+m[4]*v+m[8]*w+m[12],m[1]*u+m[5]*v+m[9]*w+m[13],m[2]*u+m[6]*v+m[10]*w+m[14])
    n.fromArray(source,k).lerp(p,blend).toArray(pos,k)
    bounds.expandByPoint(n)
    p.fromArray(restNormals,k).transformDirection(band.frame)
    n.fromArray(restNormals,k).lerp(p,blend).normalize().toArray(normal,k)
   }
   for(const attr of [A.position,A.normal]){
    attr.clearUpdateRanges()
    attr.addUpdateRange(lo,hi-lo)
    attr.needsUpdate=true
   }
   bounds.getBoundingSphere(geo.boundingSphere)
   geo.boundingBox.copy(bounds)
  }
  mesh.matrixWorldNeedsUpdate=true
 }
 function follow(pt,out){
  if(!active)return out.copy(pt).add(n.copy(delta).setY(-delta.y))
  const {face,weights,grasp}=active
  if(face&&weights){
   out.fromArray(pos,3*face.a).multiplyScalar(weights.x)
   out.addScaledVector(n.fromArray(pos,3*face.b),weights.y)
   out.addScaledVector(n.fromArray(pos,3*face.c),weights.z)
  }else out.copy(grasp)
  out.applyMatrix4(mesh.matrix)
  out.y*=-1
  return out
 }
 function detach(){
  // Free leather is no longer skinned to the ankle. The body matrix
  // is unchanged so the rigid shoe enters the shared solver in place.
  if(shaft.length){
   pos.set(source);normal.set(restNormals)
   for(const attr of [A.position,A.normal]){
    attr.clearUpdateRanges();attr.addUpdateRange(lo,hi-lo);attr.needsUpdate=true
   }
   geo.boundingBox.copy(fixed);fixed.getBoundingSphere(geo.boundingSphere)
  }
 }
 return {mesh,update,detach,follow,distanceView,id,key,tone,snug,pads,hull,projected,shank,squeeze,get step(){return step},cuff:0,kind:'shoe',grip,pull,resetPull,travel}

}

function shoeMaterial(T){
  const mat=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true})
  mat.customProgramCacheKey=()=> 'footwear-grain-27'
  mat.onBeforeCompile=sh=>{
   sh.vertexShader='attribute vec2 finish; attribute vec3 leather; varying vec3 hideUV; varying vec2 grade;\n'+sh.vertexShader.replace('#include <begin_vertex>',
     '#include <begin_vertex>\n hideUV=leather;grade=finish;')
   sh.fragmentShader='varying vec3 hideUV; varying vec2 grade;\n'+sh.fragmentShader
     .replace('#include <color_fragment>',`#include <color_fragment>
      float distThread=max(length(dFdx(hideUV)),length(dFdy(hideUV)));
      float g=1.-smoothstep(.072,.56,distThread);
      vec3 grain=hideUV*vec3(11.7,9.7,13.8);
      float dotHide=(sin(grain.x+grain.y)*cos(grain.y+grain.z)*sin(grain.z+1.65*grain.x));
      float weave=sin(grain.x+grain.z)*cos(grain.y-.3*grain.z);
      diffuseColor.rgb*=1.+g*mix(.135*dotHide,.117*weave,smoothstep(.46,.88,grade.x));`)
     .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor=grade.x;')
     .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\n metalnessFactor=grade.y;')
  }
  return mat
}
