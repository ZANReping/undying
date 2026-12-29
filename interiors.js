// Floor maps use room coordinates. The high-frequency weave, scratches
// and colour drift are generated once, never in the animation loop.
function paintGround({id,rng,tau},g,w,h){
 g.save()
 g.translate(0,h);g.scale(w/roomSpan,-h/roomSpan);g.translate(wardHalf-314,wardHalf-313)
 const rect=(x,y,a,b,c)=>{g.fillStyle=c;g.fillRect(x,y,a,b)}
 const line=(x1,y1,x2,y2,c,weight=1)=>{
  g.strokeStyle=c;g.lineWidth=weight;g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.stroke()
 }
 const pool=(x,y,r,inner,outer)=>{
  const a=g.createRadialGradient(x,y,0,x,y,r)
  a.addColorStop(0,inner);a.addColorStop(1,outer);rect(x-r,y-r,r*2,r*2,a)
 }
 if(id==='cellar'){
  rect(-610,-610,1840,1840,'#151d1e')
  const tiles=['#515652','#525b59','#495451','#4b504a','#3d494a','#51524b']
  for(let i=-8;i<16;i++)for(let j=-8;j<16;j++){
   const x=i*83,y=j*83
   rect(x,y,80.8,80.8,tiles[Math.floor(rng()*6)])
   line(x+1,y,x+80,y,'#b0c6b049');line(x,y,x,y+81,'#0d2325ab')
   if(rng()<.22){
    let u=x+rng()*20,v=y
    for(let k=0;k<8;k++){
     const a=u+rng()*19-3,b=v+rng()*14
     line(u,v,a,b,'#20251fd9',1.78)
     if(k===3)line(u,v,u-18,v+14,'#202c2899')
     u=a;v=b
    }
   }
  }
  for(let i=0;i<2200;i++){
   const x=rng()*1820-592,y=rng()*1820-592
   pool(x,y,9+128*rng(),i%5?'#13191535':'#652b1170','#4b371600')
  }
  for(let i=0;i<154;i++){
   const x=rng()*1780-576,y=rng()*1780-576
   g.save();g.translate(x,y);g.rotate(rng()*tau);g.scale(1,.42)
   g.beginPath()
   const r=rng()*71+31
   for(let j=0;j<31;j++){
    const R=r*(.8+rng()*.2),a=tau*j/30
    g.lineTo(Math.cos(a)*R,Math.sin(a)*R)
   }
   g.closePath();g.fillStyle='#131e2175';g.fill();g.strokeStyle='#93968752';g.stroke()
   g.restore()
  }
  // The runoff channels follow the wheel tracks alongside the bed.
  for(const x of [7,727])for(let j=0;j<7;j++){
   const y=j*160-200;rect(x,y,31,159,'#252421');rect(x+4,y+5,23,149,'#091113')
   for(let k=0;k<14;k++)rect(x+3,y+7+10.5*k,25,3.7,'#6b6558')
  }
  g.save();g.translate(-4,475);g.rotate(-Math.PI/2);g.fillStyle='#efbe686b';g.font='bold 78px monospace'
  g.fillText('B-07',0,-33);g.restore()
  for(let j=-8;j<=9;j++)line(j*42,726,j*42+24,702,'#e6be6473',13)
 }else if(id==='bedroom'){
  const planks=['#c18e74','#dba486','#c6977d','#b47d66','#e0b28f','#c99077']
  rect(-590,-590,1820,1820,'#59413c')
  for(let j=-11;j<=19;j++)for(let i=-3;i<6;i++){
   const x=i*304+(j%4)*65,y=j*65
   rect(x+.5,y+1,302.5,63,planks[Math.floor(rng()*6)])
   line(x+1,y+2,x+301,y+2,'#f6d7b8',1.7)
   for(let k=0;k<22;k++){
    const Y=y+4+rng()*56
    g.strokeStyle=k%3?'#7a402424':'#fff5c933';g.lineWidth=.53+1.53*rng()
    g.beginPath();g.moveTo(x+5,Y)
    g.bezierCurveTo(x+145,Y-9,x+200,Y+rng()*12-1,x+299,Y+2);g.stroke()
   }
  }
  // A woven round rug with a scalloped border and rows of short fringes.
  g.save();g.translate(-50,393)
  for(let i=0;i<580;i++){
   const a=i*tau/580,u=Math.cos(a),v=Math.sin(a),r=303+rng()*16
   line(u*290,v*290,u*r,v*r,'#ffe1ce',1.87)
  }
  pool(0,0,305,'#6c363789','#51262d00')
  for(let i=0;i<23;i++){
   const r=299-i*2.86
   g.beginPath();g.arc(0,0,r,0,tau)
   g.fillStyle=i===0||i===21?'#ab6462':i%6===0?'#f9ddcf':i%2?'#eeac9d':'#dd9994';g.fill()
  }
  for(let i=0;i<20;i++){
   g.rotate(tau/20);g.strokeStyle='#fcd3c7';g.lineWidth=3;g.beginPath()
   g.moveTo(-35,222);g.lineTo(0,247);g.lineTo(35,222);g.stroke()
   g.beginPath();g.ellipse(0,198,12,29,0,0,tau);g.stroke()
  }
  g.restore()
  g.save();g.translate(-266,110);g.transform(1,.32,-.48,1,0,0)
  for(let i=0;i<3;i++)for(let j=0;j<3;j++)rect(i*194,j*111,181,105,'#fff9d654')
  g.restore()
 }else if(id==='dining'){
  rect(-600,-600,1810,1810,'#574132')
  for(let i=-5;i<=9;i++)for(let j=-5;j<=9;j++){
   const x=i*143,y=j*143
   rect(x,y,141.6,141.6,(i+j)%2?'#39343d':'#282a33')
   const shade=g.createLinearGradient(x,y,x+143,y+143)
   shade.addColorStop(0,'#d5ad772c');shade.addColorStop(.43,'#325f620b');shade.addColorStop(1,'#02101822')
   rect(x,y,142,142,shade)
   for(let k=0;k<3;k++){
    let u=x+rng()*38,v=y
    for(let b=0;b<12;b++){
     const a=u+rng()*13-2,c=v+rng()*21
     line(u,v,a,c,'#e6cfcb26',1.12);u=a;v=c
    }
   }
   g.save();g.translate(x,y);g.rotate(.7854);rect(-6,-6,12,12,'#b08b53');g.restore()
  }
  rect(154,-620,320,1900,'#641f31')
  for(const d of [-1,1]){
   const x=314+147*d
   for(const dx of [0,3,18])rect(x-d*dx,-620,2,1900,'#cbaa76')
   for(let j=-17;j<32;j++)for(let i=0;i<3;i++){
    g.save();g.translate(x-(10+i*39)*d,j*38+(i%2)*18);g.rotate(.7854)
    g.strokeStyle=i?'#9d586047':'#ecba73';g.lineWidth=1.9;g.strokeRect(-5,-5,10,10)
    g.restore()
   }
  }
  for(const [x,y] of [[-140,310],[788,168],[150,-330],[413,817]])pool(x,y,337,'#ffbe563e','#ffe8af00')
 }else{
  rect(-625,-625,1890,1890,'#68804c')
  for(let i=0;i<650;i++){
   const x=rng()*1820-590,y=rng()*1820-590
   pool(x,y,rng()*145+25,['#3054369c','#829b45a4','#a7ad6689','#48653788'][i%4],'#56733500')
  }
  for(let j=0;j<170;j++){
   const y=j*11-610,x=286+Math.cos(y*.006)*145
   pool(x+rng()*174-87,y,115+rng()*120,'#ba92598c','#bd8c5700')
  }
  for(let i=0;i<14000;i++){
   const x=rng()*1810-590,y=rng()*1810-590
   line(x,y,x+3+rng()*6,y+rng()*6-4,i%3?'#30552c5e':'#d8cd6854',rng()*3.2)
  }
  for(let i=0;i<105;i++){
   const x=rng()*1840-580,y=rng()*1840-580
   pool(x,y,rng()*134+66,'#213f3799','#16403400')
   for(let j=0;j<19;j++)pool(x+rng()*190-95,y+rng()*190-95,rng()*32+7,j%5?'#253c315e':'#ffffa874','#28483000')
  }
 }
 for(let i=0;i<37000;i++){
  const x=rng()*1810-590,y=rng()*1810-590
  rect(x,y,rng()*3.6+1,rng()*1.8+.3,i%2?'#1816201b':'#f1e6cc1c')
 }
 const v=g.createRadialGradient(314,313,128,314,313,1218)
 v.addColorStop(0,'#090e1400');v.addColorStop(1,id==='cellar'?'#0a0f18b2':id==='forest'?'#16383519':'#2e1d323b')
 rect(-602,-602,1830,1830,v);g.restore()
}


function furnishCellar(D){
 const {T,tau,rng,root,stage,group,box,oval,tube,rod,lathe,ring,patch,wallSet,block,thing,
  glow,pool,canvas,decal,furnishing,lamps,global,floor,time}=D
 const {sin,cos,PI}=Math
 const steel=0x526266,black=0x142024,dark=0x273336,tarnish=0x826447,red=0x922e1e
 const rust=0x70442e,tile=0x778886
 const wallMap=canvas(1536,640,(g,w,h)=>{
  g.fillStyle='#252e2f';g.fillRect(0,0,w,h)
  for(let i=0;i<24;i++)for(let j=0;j<10;j++){
   g.fillStyle=['#778483','#75817d','#627576','#65716d','#82908b','#606e67'][Math.floor(rng()*6)]
   g.fillRect(i*64+1,j*64+1,61,61);g.fillStyle='#c5d0bf55';g.fillRect(i*64+1,j*64+1,60,1.75)
  }
  for(let i=0;i<440;i++){
   const x=rng()*w,y=rng()*h,r=8+76*rng()
   const v=g.createRadialGradient(x,y,1,x,y,r);v.addColorStop(0,i%2?'#472d1a8c':'#0f241e99');v.addColorStop(1,'#151d1600')
   g.fillStyle=v;g.fillRect(x-r,y-r,2*r,2*r)
   g.fillStyle='#46261355';g.fillRect(x,y,1+rng()*6,rng()*131)
  }
  for(let i=0;i<13000;i++){
   g.fillStyle=i%3?'#120e1547':'#e1cc9529'
   g.fillRect(rng()*w,rng()*h,1+rng()*3,rng()*5)
  }
 })
 const plate=canvas(384,192,(g,w,h)=>{
  g.fillStyle='#222822';g.fillRect(0,0,w,h);g.fillStyle='#ebc67e';g.strokeStyle='#b69e6c'
  g.lineWidth=6;g.strokeRect(6,6,w-12,h-12);g.textAlign='center';g.font='bold 109px monospace';g.fillText('B-07',192,106)
  g.font='bold 37px monospace';g.fillText('SERVICE  ONLY',192,159)
 })
 function wheel(p,x,y,z,size){
  const o=group(p,x,y,z)
  ring(o,red,0,0,0,size,size,3.75,'satin').rotation.x=PI/2
  for(let k=0;k<6;k++){
   const a=k*tau/6
   rod(o,red,[0,0,0],[size*cos(a),0,size*sin(a)],2.32,'metal')
  }
  rod(o,tarnish,[0,-23,0],[0,7,0],6,'metal',6,6)
 }
 wallSet((p,i)=>{
  box(p,black,0,0,191,roomSpan,17,798)
  decal(p,wallMap,0,10,121,roomSpan,654,false,true)
  for(let j=-3;j<=3;j++){
   const x=j*286
   box(p,dark,x,16,113,11,18,652,'metal')
   box(p,steel,x,24,116,7,4,640,'metal')
  }
  for(const z of [-165,187,224,310]){
   rod(p,z===187?rust:steel,[-890,37,z],[890,37,z],z===310?28:12,'metal')
   for(let k=-4;k<=4;k++)rod(p,tarnish,[k*202,37,z],[k*202+10,37,z],z===310?33:15,'metal')
  }
  for(const d of [-1,1]){
   const x=484*d
   box(p,black,x,23,46,327,33,212)
   box(p,0x86b4b0,x,41,45,306,3,192,'lit')
   for(let k=-5;k<=5;k++)box(p,black,x+k*28,49,45,8,13,197,'metal')
   for(let k=-2;k<=2;k++)box(p,steel,x,54,45+k*36,317,12,6,'metal')
   for(const h of [56,109])glow(p,x,62,h,0x8fdfd1,371,.27)
   const X=d*248
   tube(p,rust,[[X,-2,-205],[X,46,-171],[X,51,108],[X+14*d,48,141],[X+335*d,47,144],[X+380*d,42,179],[X+380*d,37,223]],15,'metal',false,39)
   for(const z of [-143,-71,86])rod(p,tarnish,[X,51,z-7],[X,51,z+7],18,'metal')
   wheel(p,X,81,4,35)
  }
  if(i!==0&&i!==2){
   for(let k=-3;k<=3;k++)rod(p,rust,[k*27,26,-189],[k*27,26,172],9,'metal')
   return
  }
  box(p,black,0,26,-20,306,31,383)
  for(const d of [-1,1]){
   box(p,dark,70*d,45,-16,134,12,353,'metal')
   box(p,black,70*d,54,62,97,9,86)
   box(p,0x594730,70*d,59,62,85,2,71)
   for(let k=-2;k<=2;k++)box(p,steel,70*d+k*16,63,62,6,6,78,'metal')
   for(const z of [-160,-75,-19,136])box(p,steel,70*d,52,z,125,8,8,'metal')
  }
  decal(p,plate,0,58,163,118,59,false,true)
  rod(p,black,[-119,64,-26],[119,64,-26],9,'metal')
  for(let k=0;k<13;k++){
   const a=ring(p,k%2?tarnish:steel,-64+k*10,75,-26-63*sin(k*PI/12),10,6,1.87,'metal',16)
   a.rotation.set(PI*.5+k%2*.86,-Math.atan(1.56*cos(k*PI/12)),0)
  }
  box(p,red,0,43,257,126,22,25,'metal')
  box(p,0xff7734,0,57,254,89,12,12,'lit')
  glow(p,0,74,255,0xff873a,203,.74)
 })
 const bench=furnishing('铁制检修台',-117,211,248,132,-.13)
 for(const d of [-1,1])for(const e of [-1,1]){
  box(bench,dark,111*d,51*e,68,12,12,136,'metal')
  box(bench,black,111*d,51*e,5,19,19,10)
  block(bench,111*d,51*e,68,14,14,136,2)
 }
 for(const z of [39,132]){
  box(bench,z===39?rust:steel,0,0,z,245,124,9,'metal',2)
  block(bench,0,0,z,245,124,9,2)
 }
 box(bench,dark,0,-56,207,240,9,149,'metal',3)
 block(bench,0,-56,207,240,9,149,3)
 for(let i=0;i<8;i++){
  const x=-103+29*i
  for(const z of [162,234])box(bench,tarnish,x,-50,z,15,6,10,'metal')
  if(i%3)rod(bench,rust,[x,-43,177],[x,-43,253],4,'metal')
 }
 tube(bench,steel,[[-117,-59,218],[-118,-60,320],[-100,-59,353],[0,-58,362],[52,-47,341],[55,-36,318]],4,'metal')
 const shade=group(bench,54,-36,293)
 block(bench,54,-36,309,75,75,34,0,true)
 lathe(shade,0x455655,[[6,0],[37,0],[36,6],[18,26],[13,36],[0,36]],'metal')
 oval(shade,0xffcc70,0,0,-3,16,16,11,'lit')
 glow(shade,0,0,-7,0xffbd60,164,.86)
 const pos=global(bench,54,-36,282)
 lamps.push([pos.x,pos.y,pos.z,0xffa250,53560,514],[602,-93,158,0x9ee1ec,43864,658])
 pool(bench,52,0,137,164,125,0xffbd70,.52)
 thing('wrench','双头扳手',bench,49,26,141,.66,[{size:[77,13,7],round:3}],o=>{
  box(o,0x98a4a0,0,0,0,59,9,6,'metal',2)
  box(o,steel,0,0,3,42,4,1,'metal',.4)
  for(const d of [-1,1]){
   tube(o,0xa2aaa2,[[38*d,-8,0],[29*d,-8,0],[25*d,0,0],[30*d,8,0],[39*d,8,0]],3.8,'metal',false,21)
  }
 },-.38)
 thing('lamp','防风提灯',bench,-65,-6,168,1.14,[{size:[39,39,62],cylinder:true}],o=>{
  lathe(o,black,[[0,-31],[21,-31],[21,-24],[14,-16],[0,-16]],'metal')
  lathe(o,0xffb860,[[7,-17],[14,-13],[12,16],[7,19]],'lit')
  lathe(o,dark,[[0,15],[20,15],[19,20],[12,25],[9,31],[0,31]],'metal')
  for(let i=0;i<6;i++){
   const x=15*cos(tau*i/6),y=15*sin(tau*i/6)
   rod(o,black,[x,y,-19],[x,y,17],1,'metal')
  }
  ring(o,tarnish,0,0,34,12,11,1.44,'metal').rotation.x=PI/2
  glow(o,0,0,0,0xff9c32,106,.47)
 })
 thing('spool','线盘',bench,-7,12,155,.48,[{size:[30,30,36],cylinder:true}],o=>{
  lathe(o,tarnish,[[0,-18],[17,-18],[17,-15],[12,-15],[12,15],[17,15],[17,18],[0,18]],'metal')
  for(let j=0;j<8;j++)ring(o,red,0,0,-13+j*3.5,12,12,2.2,'satin',17)
 })
 // Pump equipment and piping on the opposite side of the floor.
 for(let i=0;i<2;i++){
  const p=furnishing('储压罐',819+(-1)**i*104,198+i*186,177,169,.17)
  lathe(p,dark,[[0,0],[79,0],[79,27],[69,36],[69,301],[64,327],[46,342],[16,352],[0,352]],'metal',37)
  block(p,0,0,171,147,147,342,0,true)
  for(const z of [36,102,266,302])ring(p,rust,0,0,z,70,70,5,'metal')
  rod(p,tarnish,[0,0,327],[0,0,386],18,'metal')
  tube(p,rust,[[0,0,374],[0,50,379],[0,86,348],[0,86,157]],9,'metal')
  wheel(p,0,96,197,29)
  box(p,black,0,67,138,52,6,36,'metal')
  for(const x of [-12,0,12])box(p,x?red:0xff9735,x,72,138,5,4,22,'lit')
 }
 for(const [x,y] of [[-106,645],[638,-118],[243,876]]){
  const p=furnishing('旧木箱',x,y,178,158,.12)
  box(p,0x553d29,0,0,68,174,151,133,'wood',4)
  block(p,0,0,68,174,151,135,3)
  for(const d of [-1,1]){
   box(p,tarnish,63*d,0,136,14,154,5,'metal')
   box(p,tarnish,63*d,76,69,14,5,136,'metal')
   box(p,0x38271c,0,d*64,136,172,12,4,'wood')
  }
  box(p,0x745035,0,0,136,169,15,7,'wood').rotation.z=.77
 }
 const cable=[[-238,243,-195],[-298,412,-202],[-208,574,-201],[103,813,-202],[317,701,-201],[544,765,-202],[847,577,-201],[756,355,-203]]
 tube(stage,black,cable,4.35,'satin',false,78)
 tube(stage,red,cable.map(([x,y,z])=>[x+15,y+3,z-1]),2.5,'satin',false,85)
 // A suspended caged work light and its chain have a visible silhouette
 // at oblique angles but are cut away together when overhead.
 const lamp=group(root,667,-92,185)
 for(let i=0;i<14;i++)ring(lamp,steel,0,0,i*13+30,6,11,1.69,'metal',14).rotation.set(PI*.5,0,i%2*PI*.5,'ZXY')
 lathe(lamp,dark,[[0,24],[12,24],[19,15],[28,3],[28,-3],[10,-1],[0,11]],'metal')
 oval(lamp,0xace8ec,0,0,-19,15,15,23,'lit')
 for(let i=0;i<8;i++){
  const a=tau*i/8
  rod(lamp,steel,[23*sin(a),23*cos(a),1],[17*sin(a),17*cos(a),-44],1.31,'metal')
 }
 ring(lamp,steel,0,0,-44,17,17,1.57,'metal')
 glow(lamp,0,0,-16,0xaafffd,224,.56);D.baked(lamp,false)
 time.push((t,camera)=>{lamp.visible=camera.matrixWorld.elements[10]<.91||camera.position.z>2000})
}


function furnishBedroom(D){
 const {T,tau,rng,root,stage,group,box,oval,tube,rod,lathe,ring,patch,wallSet,block,thing,
  glow,pool,canvas,decal,furnishing,lamps,global,floor,time}=D
 const {sin,cos,PI,pow}=Math
 const oak=0xb37b5d,pine=0xd0a07d,wax=0xe0b487,trim=0xfce7cd,paper=0xffefdf,frame=0xf1cba5
 const clay=0xcc7c74,lilac=0x8c7c94,blue=0x75acaf,mint=0x91be9e,gold=0xce965a,cream=0xffe3d1
 const daylight=canvas(512,512,(g,w,h)=>{
  const gradient=g.createLinearGradient(0,0,0,h)
  gradient.addColorStop(0,'#8ac9ee');gradient.addColorStop(.6,'#ffecdd');gradient.addColorStop(1,'#fff1bc')
  g.fillStyle=gradient;g.fillRect(0,0,w,h)
  for(let k=0;k<7;k++){
   const x=rng()*w,y=25+rng()*200
   g.fillStyle='#fffbf7b0'
   for(let i=0;i<7;i++){
    g.beginPath();g.ellipse(x+rng()*115,y+rng()*17,16+rng()*38,9+rng()*28,0,0,tau);g.fill()
   }
  }
  for(let i=0;i<14;i++){
   const x=i*43-24,y=270+rng()*124
   g.fillStyle=i%2?'#b9bdcc':'#cec9ca';g.fillRect(x,y,64,h-y)
   for(let j=0;j<3;j++)for(let k=0;k<4;k++){g.fillStyle='#fff0d486';g.fillRect(x+4+j*12,y+14+k*20,7,12)}
  }
  for(let i=0;i<60;i++){
   g.fillStyle=['#93b899','#8eaba2','#aec295'][i%3]
   g.beginPath();g.arc(rng()*w,427+88*rng(),14+52*rng(),0,tau);g.fill()
  }
 })
 const print=canvas(416,540,(g,w,h)=>{
  g.fillStyle='#fff4d8';g.fillRect(0,0,w,h);g.fillStyle='#cd7664'
  g.beginPath();g.arc(w*.5,203,120,0,tau);g.fill()
  for(let i=0;i<4;i++){
   g.beginPath();g.moveTo(22,455)
   for(let j=0;j<=31;j++){
    const x=22+j*12
    g.lineTo(x,271+34*i+42*sin(.021*x+2*i)+13*sin(.052*x+i))
   }
   g.lineTo(394,455);g.lineTo(22,455)
   g.fillStyle=['#e6aa72','#d9846b','#8c7080','#3c5261'][i];g.fill()
  }
  g.fillStyle='#715961';g.textAlign='center';g.font='24px serif';g.fillText('S O L S T I C E',208,505)
 })
 wallSet((p,j)=>{
  box(p,0xe7c1ae,0,0,176,roomSpan,18,766)
  box(p,0xf0d4bc,0,11,-96,roomSpan,8,221)
  for(let i=-10;i<=10;i++){
   box(p,frame,i*87,17,-100,6,12,198,'wood')
   box(p,0xeac9b5,i*87,11,214,12,3,435)
  }
  for(const [z,h] of [[-189,33],[9,16],[376,21]])box(p,trim,0,18,z,roomSpan,16,h,'wood')
  for(const d of [-1,1]){
   const x=635*d
   box(p,oak,x,17,167,184,13,230,'wood',5)
   box(p,trim,x,26,167,175,6,220,'wood')
   decal(p,print,x,30,167,148,199,true,true)
  }
  if(j===0||j===3){
   const w=group(p,j?44:-52,21,107)
   box(w,paper,0,0,0,585,24,421,'wood',6)
   decal(w,daylight,0,14,0,546,387,true,true)
   for(let i=-1;i<=1;i++)box(w,paper,137*i,23,0,10,22,386,'wood',2)
   box(w,paper,0,23,55,553,24,10,'wood',3)
   box(w,oak,0,20,-214,640,64,15,'wood',5)
   rod(w,gold,[-396,33,242],[396,33,242],5,'metal')
   for(const d of [-1,1]){
    oval(w,gold,d*398,33,242,14,11,11,'metal')
    const curtain=(u,v)=>{
     const r=.48+.52*pow(Math.abs(v-.36)/.64,1.32),t=41*u+.5*sin(8*v)
     return [d*(331-(1-u)*164*r-24*pow(v,5)+9*sin(v*5)),51+r*14*cos(t)+21*(1-v),231-524*(1-v)+7*cos(t)*(1-v)]
    }
    patch(w,0xfddeb7,'cloth',56,32,curtain)
    for(const v of [.019,.031,.936])tube(w,clay,Array.from({length:50},(_,i)=>curtain(i/49,v)),2.55,'cloth')
    for(let k=0;k<9;k++)ring(w,frame,d*(177+k*19),36,229,12,15,2,'metal',12).rotation.set(0,PI/2,0)
    for(const z of [-108,-103])rod(w,0xd2946b,[232*d,79,z],[338*d,79,z],4,'satin')
   }
   glow(w,4,59,30,0xfff3cb,682,.39)
  }else for(let i=-1;i<=1;i++){
   const x=327*i
   box(p,oak,x,42,132,268,78,11,'wood')
   for(let j=0;j<6;j++)box(p,[blue,lilac,clay,pine][j%4],x-98+j*22,40,169+j*3,20,44,62+j*6,'cloth',1)
   oval(p,mint,x+64,50,174,32,31,34)
  }
 })
 // A tall, scalloped headboard, draping quilt and a second blanket
 // with a stitched border. These are independent of the working bed.
 const bed=furnishing('卧室床',-235,-88,341,606,-.07)
 box(bed,oak,0,0,61,338,602,61,'wood',17)
 box(bed,cream,0,0,103,334,584,57,'cloth',22)
 box(bed,pine,0,-292,132,347,25,241,'wood',12)
 box(bed,0xcb8991,0,-276,182,316,33,130,'cloth',16)
 for(let i=-4;i<=4;i++){
  const h=94-i*i*1.29
  oval(bed,0xe3a2a1,i*34,-255,178,26,19,h,'cloth',14)
  oval(bed,gold,i*34,-235,194,3.3,2.32,3.4,'metal')
 }
 block(bed,0,0,69,337,599,134,24)
 block(bed,0,-276,175,338,48,163,16)
 for(const d of [-1,1]){
  for(const e of [-1,1])box(bed,oak,d*139,e*256,23,21,25,43,'wood',4)
  const pillow=box(bed,d<0?paper:0xffddda,d*78,-196,159,138,99,56,'cloth',26)
  pillow.rotation.set(.24,d*.05,d*.1)
  block(bed,d*78,-196,161,134,100,55,24)
  box(bed,d>0?blue:clay,d*68,-121,183,112,65,65,'cloth',32).rotation.set(-.34,0,d*.21)
  block(bed,d*68,-123,177,101,64,66,30)
 }
 const quilt=(u,v,layer=false)=>{
  const x=(u-.5)*383,y=layer?95+147*v+14*sin(u*6): -97+417*v+9*cos(9*u)
  const drop=pow(Math.max(0,(Math.abs(x)-152)/39),1.75)
  const over=pow(Math.max(0,(y-273)/56),1.56)
  const puff=4.05*sin(PI*9*u)**2*sin(PI*10*v)**2
  return [x*.97-signOf(x)*drop*10,y-over*25,151+3*sin(24*u+y*.028)+5*cos(14*u+1.4*v)-72*drop-69*over+
   (layer?15+2*sin(u*61)+1.2*sin(v*21):puff)]
 }
 function signOf(v){return Math.sign(v)}
 patch(bed,0xecaaa6,'cloth',60,60,(u,v)=>quilt(u,v))
 for(let j=1;j<10;j++)tube(bed,0xf8d2bf,Array.from({length:48},(_,k)=>quilt(k/47,j/10)),1.11,'satin',false,52,4)
 patch(bed,0xf9d6b6,'cloth',58,23,(u,v)=>quilt(u,v,true))
 for(const y of [.08,.12,.86,.9])tube(bed,0xd08b74,Array.from({length:44},(_,i)=>quilt(i/43,y,true)),2.11,'cloth')
 block(bed,0,85,135,337,370,41,18)
 // Bedside lamp and an alarm clock.
 const night=furnishing('床头柜',54,-186,147,125,.04)
 box(night,oak,0,0,69,135,112,116,'wood',6)
 box(night,frame,0,0,132,147,124,10,'wood',4)
 block(night,0,0,68,143,122,137,7)
 for(const z of [40,95]){
  box(night,pine,0,56,z,124,8,51,'wood',4)
  oval(night,gold,0,63,z,8,6,8,'metal')
 }
 const lamp=group(night,-21,-17,137)
 lathe(lamp,gold,[[0,0],[26,0],[26,6],[10,9],[5,16],[4,79],[15,87]],'metal')
 patch(lamp,0xffdda0,'lit',96,2,(u,v)=>{
  const t=tau*u,r=49-17*v+1.74*sin(40*t)
  return [r*cos(t),r*sin(t),64+65*v]
 },true)
 for(const [r,z] of [[49,64],[32,129]])ring(lamp,gold,0,0,z,r,r,1.86,'metal')
 glow(lamp,0,0,97,0xffaf57,228,.72);pool(night,0,0,138,149,145,0xffb760,.61)
 block(night,-21,-17,201,64,64,128,0,true)
 const light=global(night,-21,-16,201)
 lamps.push([light.x,light.y,light.z,0xff9950,46945,412],[811,55,155,0xffc272,31652,460])
 thing('clock','薄荷绿闹钟',night,38,29,161,.6,[{size:[43,19,48],round:8}],o=>{
  rod(o,blue,[0,-10,0],[0,7,0],22,'enamel')
  rod(o,paper,[0,7,0],[0,9,0],18,'satin')
  for(let i=0;i<12;i++)oval(o,oak,15*cos(i*tau/12),9.86,15*sin(i*tau/12),1,.45,1,'metal',8)
  for(const d of [-1,1])oval(o,blue,d*15,0,17,9,8,7,'metal')
  rod(o,oak,[0,9.7,0],[8,9.7,6],1.5)
  rod(o,oak,[0,9.7,0],[-9,9.7,4],1.22)
 })
 function plush(o){
  const fur=0xd29569,paw=0xf7c69b
  oval(o,fur,0,1,-7,28,21,35,'cloth',21)
  oval(o,paw,0,12,-6,20,13,26,'cloth',18)
  oval(o,fur,0,1,30,36,28,31,'cloth',24)
  oval(o,paw,0,23,23,18,12,14,'cloth',19)
  oval(o,0x533735,0,34,26,6.2,2.84,4.33,'satin')
  for(const d of [-1,1]){
   oval(o,fur,26*d,0,49,14,10,15,'cloth')
   oval(o,paw,26*d,7,49,9,5,10,'cloth')
   oval(o,0x2a1c22,14*d,26,33,3.4,2.6,3.9,'enamel')
   oval(o,fur,27*d,10,-4,10,11,24,'cloth').rotation.y=-d*.58
   oval(o,fur,d*21,16,-34,15,17,18,'cloth')
   oval(o,paw,d*21,29,-34,11,6,13,'cloth')
   oval(o,clay,d*8,25,4,9.3,3,7,'satin')
  }
  oval(o,clay,0,26,5,6,5,6,'satin')
 }
 thing('bear','小熊玩偶',bed,25,-9,209,.57,[{size:[66,46,103],round:23,center:[0,3,1]}],plush,-.42)

 // Vanity with an arched smoked mirror, vanity bulbs and separate bottles.
 const vanity=furnishing('梳妆台',771,42,311,145,-.24)
 for(const d of [-1,1]){
  box(vanity,pine,109*d,0,75,76,123,136,'wood',5)
  block(vanity,109*d,0,75,76,123,146,4)
  for(let j=0;j<3;j++){
   box(vanity,trim,d*109,63,36+43*j,71,7,37,'wood',3)
   oval(vanity,gold,d*109,70,36+43*j,5,5,5,'metal')
  }
 }
 box(vanity,paper,0,0,148,310,143,16,'wood',6)
 block(vanity,0,0,148,310,143,16,5)
 const mirror=group(vanity,0,-54,270)
 mirror.rotation.x=-.12
 oval(mirror,gold,0,0,0,111,12,119,'metal',34)
 oval(mirror,0x9bb6c1,0,5,0,101,11,109,'enamel',34)
 for(let i=0;i<18;i++){
  const a=tau*i/18
  oval(mirror,0xffedb6,103*sin(a),12,112*cos(a),6.1,5.6,6.1,'lit')
  glow(mirror,103*sin(a),17,112*cos(a),0xffd67f,32,.39)
 }
 block(vanity,0,-47,262,208,27,226,12)
 for(const [j,name,color] of [[0,'玫瑰香水',0xda848c],[1,'海盐香水',blue]]){
  thing('perfume'+j,name,vanity,-103+41*j,9,178,.37,[{size:[29,22,37],round:6,center:[0,0,-3]}],o=>{
   box(o,color,0,0,-6,29,22,32,'enamel',6)
   box(o,trim,0,11,-4,18,1,12,'satin')
   rod(o,gold,[0,0,10],[0,0,17],6,'metal')
   oval(o,0xffd9bb,0,0,21,11,10,8,'pearl',9,7)
  })
 }
 function volume(o,color){
  box(o,paper,0,0,0,47,61,9,'cloth',2)
  for(const z of [5,-5])box(o,color,0,0,z,51,64,2,'cloth',.8)
  box(o,color,-24,0,0,4,64,12,'cloth',1.67)
  box(o,frame,0,-7,6.1,32,17,.4,'satin')
  for(const y of [-11,-7,-3])box(o,oak,0,y,6.6,y===-7?28:19,.9,.4,'satin')
 }
 thing('diary','花布日记',vanity,59,17,162,.77,[{size:[51,64,12],round:2}],o=>volume(o,clay),.17)
 thing('cup','陶瓷马克杯',vanity,115,-9,176,.4,[{size:[36,36,40],cylinder:true}],o=>{
  lathe(o,0xe6b8cf,[[0,-20],[16,-20],[18,17],[17,20],[15,20],[14,-13],[0,-13]],'enamel')
  ring(o,0xe6b8cf,19,0,2,10,12,3,'enamel').rotation.x=PI/2
  lathe(o,0x8a4a30,[[0,11],[15,11]],'satin')
 })
 const stool=furnishing('圆凳',758,238,122,122)
 oval(stool,0xce8785,0,0,83,62,62,22,'cloth',24)
 block(stool,0,0,83,117,117,37,0,true)
 for(const x of [-1,1])for(const y of [-1,1]){
  rod(stool,oak,[x*38,y*38,2],[x*31,y*31,83],5,'wood')
  block(stool,x*35,y*35,40,12,12,80,5)
 }
 const bookcase=furnishing('书架',445,-361,412,111,-.045)
 box(bookcase,oak,0,-47,191,411,11,382,'wood')
 block(bookcase,0,-47,191,411,11,382,1)
 for(const dx of [-198,0,198]){
  box(bookcase,pine,dx,0,191,13,106,382,'wood',3)
  block(bookcase,dx,0,191,13,106,382,3)
 }
 for(let i=0;i<5;i++){
  const z=15+91*i
  box(bookcase,frame,0,0,z,417,112,13,'wood',3)
  block(bookcase,0,0,z,417,112,13,3)
  if(i>=4)break
  for(const d of [-1,1]){
   const count=5+Math.floor(rng()*4)
   for(let j=0;j<count;j++){
    const h=42+27*rng(),x=d*99+j*20-78
    const color=[lilac,frame,mint,blue,clay,paper][Math.floor(6*rng())]
    box(bookcase,color,x,2,z+h*.5+7,18,66,h,'cloth',1.45)
    for(const k of [0,1])box(bookcase,gold,x,35,z+h*(k?.88:.34),15,1,2,'satin')
   }
  }
 }
 // Leaves are folded down their midvein and bend away from each stem.
 function fern(x,y,h){
  const o=furnishing('绿植',x,y,120,120)
  lathe(o,0xc87659,[[0,0],[36,0],[52,75],[55,75],[55,87],[47,87],[45,67]],'satin')
  lathe(o,0x493728,[[0,79],[46,79]])
  block(o,0,0,43,99,99,86,0,true)
  for(let i=0;i<20;i++){
   const a=i*2.39996,r=22+83*rng(),z=h*(.48+.43*rng())
   const px=cos(a),py=sin(a),tip=[px*r,py*r,80+z]
   tube(o,0x3d7142,[[0,0,73],[px*r*.36,py*r*.36,76+.66*z],tip],2,'satin',false,7,5)
   patch(o,i%3?0x5f985b:0x376d47,'leaves',4,10,(u,v)=>{
    const arc=r+111*v,w=35*sin(v*PI)*(2*u-1)
    return [arc*px-w*py,arc*py+w*px,tip[2]+46*sin(v*PI*.95)-64*v*v-11*Math.abs(u-.5)]
   })
  }
 }
 fern(898,459,216);fern(-174,744,180)
 // Warm string bulbs hanging over the books.
 for(let i=0;i<3;i++){
  const points=[]
  for(let k=0;k<=16;k++)points.push([-469+484*i+k*30,-458+4*cos(k*PI*.25),247-58*sin(k*PI/16)])
  tube(stage,oak,points,1.53,'satin')
  for(let j=1;j<points.length;j+=2){
   const [x,y,z]=points[j]
   oval(stage,0xffe9ae,x,y,z-9,6,6,8,'lit',10,6)
   glow(root,x,y,z-10,0xffd688,68,.61)
  }
 }
}


function furnishDining(D){
 const {tau,rng,root,stage,group,box,oval,tube,rod,lathe,ring,patch,wallSet,block,thing,
  glow,pool,canvas,decal,furnishing,lamps,global,floor,time}=D
 const {sin,cos,PI}=Math
 const gold=0xc69b59,pale=0xe3be7b,silver=0xd3d1cc,walnut=0x532c22,oak=0x301d1c,lacquer=0x211a22
 const wine=0x8e2d44,ruby=0x812238,velvet=0x73253c,ivory=0xfff1d7,candle=0xffdb8c
 const skyline=canvas(640,384,(g,w,h)=>{
  const sky=g.createLinearGradient(0,0,0,h)
  sky.addColorStop(0,'#111935');sky.addColorStop(.59,'#54678b');sky.addColorStop(1,'#e4a484')
  g.fillStyle=sky;g.fillRect(0,0,w,h)
  for(let i=0;i<81;i++){
   g.fillStyle='#fffdda66';g.fillRect(rng()*w,rng()*h*.51,1+1.2*rng(),1.13)
  }
  g.fillStyle='#fff2d3';g.beginPath();g.arc(487,80,24,0,tau);g.fill()
  for(let j=0;j<3;j++)for(let i=0;i<18;i++){
   const x=i*41-12,y=126+54*j+rng()*124
   g.fillStyle=['#393c61','#262844','#191b31'][j]
   g.fillRect(x,y,41,h-y)
   if(i%3===0)g.fillRect(x+22,y-35,3,40)
   for(let k=0;k<4;k++)for(let m=0;m<19;m++){
    g.fillStyle=rng()<.27?'#ffcb76ba':'#8995ab20'
    g.fillRect(x+4+9*k,y+7+m*11,5,7)
   }
  }
 })
 function sconce(o,x,z){
  box(o,oak,x,27,z,56,18,148,'wood',4)
  box(o,gold,x,39,z,45,8,136,'metal',4)
  oval(o,0xffd391,x,58,z,19,19,59,'lit',18,12)
  for(let j=-1;j<=1;j++)rod(o,gold,[x+13*j,71,z-53],[x+13*j,71,z+53],1.3,'metal')
  for(const d of [-1,1])oval(o,gold,x,56,z+d*48,23,23,13,'metal')
  glow(o,x,92,z,0xffab5a,245,.62)
 }
 wallSet((w,j)=>{
  box(w,oak,0,0,199,roomSpan,21,810,'wood')
  for(let k=-5;k<=5;k++){
   const x=k*156
   for(const z of [-122,182]){
    const h=z<0?141:436
    box(w,walnut,x,11,z,147,9,h,'wood',4)
    box(w,gold,x,17,z,123,6,h-18,'metal',3)
    box(w,z<0?oak:0x43242a,x,20,z,117,5,h-24,'wood',2)
   }
  }
  for(const [z,h] of [[-183,13],[-44,12],[-29,7],[381,14],[417,7]])box(w,gold,0,19,z,roomSpan,15,h,'metal')
  for(const x of [-635,0,635])sconce(w,x,158)
  for(const d of [-1,1]){
   const o=group(w,312*d,25,152)
   box(o,gold,0,0,0,461,19,334,'metal',8)
   decal(o,skyline,0,12,0,439,312,true,true)
   for(const k of [-1,0,1])box(o,lacquer,k*111,19,0,9,12,320,'wood')
   for(const k of [-1,1])box(o,gold,0,23,k*102,442,8,5,'metal')
   for(let side of [-1,1]){
    patch(o,velvet,'cloth',41,25,(u,v)=>{
     const a=5*tau*u+.6*sin(6*v)
     const b=1.3*(1-v)**3+v**4*4.1
     return [side*(237-(1-u)*(56+26*b)),54+10*cos(a)+13*v,197-466*v+4*cos(a)]
    })
    rod(o,gold,[178*side,73,-67],[241*side,73,-73],5,'satin')
   }
   for(let k=-3;k<=3;k++)oval(o,wine,k*64,34,165,45,32,39,'cloth')
  }
 })
 // Porcelain and metalware are separate pieces with shallow, rounded
 // contact hulls. The stem and base keep glasses balanced on the felt.
 function plate(p){
  lathe(p,ivory,[[0,-4],[21,-4],[31,-1],[43,5],[42,6],[32,3],[26,.8],[0,.71]],'enamel',42)
  for(const [r,z] of [[41,5.92],[33,3.7]])ring(p,r>35?gold:pale,0,0,z,r,r,.73,'metal',38)
 }
 function knife(p){
  box(p,silver,0,15,0,6.2,37,4.17,'metal',1.84)
  box(p,gold,0,.5,.42,6.9,5.2,4.21,'metal',1.6)
  box(p,0xf0eadd,.9,-17,0,7.1,31,2.15,'metal',.95)
  oval(p,silver,.9,-31,0,3.48,6.59,1.26,'metal',14)
 }
 function fork(p){
  box(p,silver,0,14,0,5.71,40,3.91,'metal',1.75)
  rod(p,gold,[0,1,0],[0,-14,0],2,'metal')
  oval(p,silver,0,-14,.4,5.79,5.9,1.51,'metal')
  for(let i=0;i<4;i++)rod(p,silver,[-4.7+i*3.12,-15,.55],[-4.7+i*3.12,-35,2.98],1.13,'metal',.54,7)
 }
 function glass(p){
  lathe(p,pale,[[0,-35],[16,-35],[16,-34],[10,-32],[2,-30],[1.5,-5],[10,-2]],'metal',23)
  lathe(p,0xdfdbf4,[[0,-5],[10,-2],[18,7],[19,16],[16,35],[15,35],[17.5,16],[17,7],[9,-1],[0,-4]],'glass',25)
  lathe(p,0x8c233b,[[0,-2],[10,.53],[16.6,7],[17.3,14],[0,14]],'enamel',26)
  ring(p,pale,0,0,35,15.6,15.6,.88,'metal',23)
  ring(p,ivory,0,0,15,18.55,18.55,.37,'satin',22)
 }
 function bouquet(p){
  lathe(p,0x33665c,[[0,-49],[16,-49],[26,-34],[32,-19],[27,5],[15,19],[14,28],[18,31],[8,34],[6,24]],'enamel')
  for(const [r,z] of [[17,30],[19,-43],[28,3]])ring(p,gold,0,0,z,r,r,1.5,'metal')
  for(let j=0;j<11;j++){
   const a=j*2.4,k=j<7?31:12,x=k*cos(a),y=k*sin(a),z=66+(j>6?22:0)+6*sin(j)
   rod(p,0x354d35,[0,0,17],[x,y,z],1.45)
   const sprig=group(p,x,y,z)
   sprig.rotation.set(-.72*sin(a),.72*cos(a),.17*j)
   oval(sprig,0x436643,0,0,-5,18,9,6,'leaves',10,6)
   for(let i=0;i<5;i++){
    const b=tau*i/5
    oval(sprig,j%4?0xc6334c:0xffcfb0,7*sin(b),7*cos(b),2,9.6,7.8,9.3,'satin',10,6).rotation.set(.3,.2,b)
   }
   oval(sprig,j%4?0x921739:0xff996a,0,0,9,7,7,6,'satin',10,6)
  }
 }
 function chair(x,y,yaw){
  const p=furnishing('绒面餐椅',x,y,118,131,yaw)
  const cushion=box(p,velvet,0,0,92,119,118,28,'cloth',12)
  block(p,0,0,91,118,117,29,11)
  for(const d of [-1,1]){
   for(const e of [-1,1]){
    rod(p,oak,[d*54,e*52,3],[d*46,e*46,84],5,'wood',8.4)
    rod(p,gold,[d*54,e*52,1],[d*53,e*51,17],5.2,'metal')
    block(p,d*51,e*49,39,13,13,78,5)
   }
   rod(p,oak,[d*49,-49,71],[d*53,-73,224],7,'wood')
  }
  ring(p,gold,0,-68,171,60,68,4,'metal',26).rotation.x=PI/2
  oval(p,wine,0,-68,171,59,15,69,'cloth',24)
  block(p,0,-64,163,114,29,137,12)
  for(let j=-2;j<=2;j++)for(let i=-1;i<=1;i++)oval(p,gold,j*18,-53,168+i*31,2.5,2.8,2.5,'metal',8,6)
 }
 function banquet(x,y,angle,near){
  const size=near?168:150,h=151
  const p=furnishing('圆桌',x,y,2*size,2*size,angle)
  lathe(p,walnut,[[0,1],[83,1],[75,13],[47,24],[31,37],[24,119],[62,137],[size,137],[size,150],[0,150]],'wood')
  block(p,0,0,142,size*2,size*2,19,0,true)
  block(p,0,0,73,72,72,146,0,true)
  block(p,0,0,11,158,158,21,0,true)
  // Each pleat expands naturally below the chamfered edge.
  const drape=(u,v)=>{
   const a=tau*u
   const r=size+1.36+v*(9+5.61*sin(28*a+.35*v)+4.12*cos(16*a-1.25*v))
   return [r*cos(a),r*sin(a),h-v*(105+14*cos(8*a)+6*sin(16*a)+3.9*cos(24*a))]
  }
  lathe(p,ivory,[[0,151],[size-2,151],[size+2,150],[size+3,146]],'cloth',96)
  patch(p,ivory,'cloth',164,9,drape,true,true)
  for(const v of [.9,.96])tube(p,v>.92?gold:pale,Array.from({length:164},(_,i)=>drape(i/164,v)),1.67,'satin',true,212,5)
  block(p,0,0,90,(size-6)*2,(size-6)*2,87,0,true)
  const runner=box(p,ruby,0,0,151.6,size*1.91,61,1.25,'cloth')
  for(const j of [-28,27])box(p,gold,0,j,152.33,size*1.91,1.6,.39,'satin')
  for(const d of [-1,1]){
   const layout=[['plate','鎏金瓷盘',plate,0,0,4,.82,{size:[84,84,9],cylinder:true}],
    ['knife','餐刀',knife,60,3,2.23,.42,{size:[7,68,4.6],round:2}],
    ['fork','餐叉',fork,-60,3,2.23,.31,{size:[8,68,4.6],round:2}],
    ['glass','高脚杯',glass,76,-40,35.4,.34,{size:[33,33,69],cylinder:true}]]
   for(const [key,label,draw,X,Y,Z,m,shape] of layout){
    {
     const shapes=key!=='glass'?[shape]:[
      {size:[32,32,3.4],center:[0,0,-33.4],cylinder:true},{size:[4,4,29],center:[0,0,-17],cylinder:true},
      {size:[35,35,39],center:[0,0,15.5],cylinder:true}]
     thing(key+(near?'a':'b')+(d===1?'1':'2'),label,p,X*d,(size-59+Y)*d,h+Z,m,shapes,draw,d===1?0:PI)
    }
   }
   const pos=global(p,0,d*(size+83),0)
   chair(pos.x,pos.y,p.rotation.z+(d===1?PI:0))
  }
  const flowers=group(p,0,0,200.5)
  bouquet(flowers);block(p,0,0,197,60,60,94,0,true)
  for(const d of [-1,1]){
   const c=group(p,d*87,0,152.54)
   lathe(c,gold,[[0,0],[22,0],[21,4],[9,8],[4,18],[4,50],[13,55],[14,61],[0,61]],'metal',22)
   rod(c,ivory,[0,0,61],[0,0,108],8,'satin')
   oval(c,0xffedac,0,0,117,4,4,11,'lit',13,8)
   glow(c,0,0,115,0xffb658,108,.7)
   pool(p,87*d,0,153,141,152,0xffc260,.39)
   block(p,87*d,0,211,25,25,119,0,true)
  }
  const l=global(p,0,0,305)
  lamps.push([l.x,l.y,l.z,0xffa95c,81212,503])
 }
 banquet(-161,274,-.18,true);banquet(839,237,.19,false)

 const bar=furnishing('橡木酒柜',315,-385,623,165)
 box(bar,oak,0,-63,211,608,25,413,'wood',6)
 box(bar,walnut,0,0,88,601,142,175,'wood',8)
 box(bar,lacquer,0,0,183,623,161,23,'enamel',7)
 box(bar,gold,0,1,176,624,162,5,'metal',1.2)
 block(bar,0,0,97,623,161,194,6)
 block(bar,0,-43,304,609,64,220,5)
 for(let k=-3;k<=3;k++){
  const x=k*82
  box(bar,gold,x,70,89,79,6,137,'metal')
  box(bar,walnut,x,74,89,72,6,130,'wood')
  tube(bar,pale,[[x,77,32],[x+24,77,90],[x,77,145],[x-24,77,90]],1.28,'metal',true,17,5)
  oval(bar,pale,x,79,89,5,5,11,'metal',8,5)
 }
 for(let i=-2;i<=2;i++){
  const x=i*150
  box(bar,oak,x,-44,308,13,67,224,'wood')
  box(bar,pale,x,-8,308,3.4,5,223,'metal')
 }
 for(let k=0;k<3;k++){
  const z=201+k*107
  box(bar,walnut,0,-37,z,630,75,11,'wood',4)
  box(bar,gold,0,1,z,629,3,4,'metal')
  if(k===2)break
  box(bar,candle,0,-5,z+98,599,4,4,'lit')
  for(let j=-8;j<=8;j++){
   if(j===0||Math.abs(j)%4===0)continue
   const a=group(bar,j*37,-29,z+6)
   a.scale.z=.83+.27*rng()
   const col=[0x316453,0x742d3d,0x234237,0xa05a2c][Math.floor(rng()*4)]
   lathe(a,col,[[0,0],[13,0],[13.4,45],[12,51],[6,58],[5,79],[0,80]],'enamel',12)
   rod(a,k?ivory:pale,[0,0,12],[0,0,39],13.51,'satin',13.51,12)
   rod(a,j%3?gold:ruby,[0,0,70],[0,0,81],5.67,'metal',5.67,10)
   oval(a,j%3?wine:oak,0,13,25,6.1,1.5,7.7,'satin',8,5)
  }
 }
 for(const d of [-1,1]){
  const x=315+201*d
  const stool=furnishing('高脚凳',x,-216,97,97)
  lathe(stool,gold,[[0,1],[43,1],[45,7],[22,12],[7,26],[7,109],[38,112],[40,118],[0,118]],'metal',20)
  ring(stool,gold,0,0,40,28,28,3,'metal',23)
  rod(stool,gold,[-28,0,40],[28,0,40],3,'metal')
  oval(stool,ruby,0,0,121,49,49,13,'cloth',24,10)
  block(stool,0,0,118,92,92,27,0,true)
  block(stool,0,0,59,17,17,118,0,true)
  block(stool,0,0,6,89,89,12,0,true)
 }
 // The pendants hang over the service counter. They cut away when the
 // camera moves behind the wall, keeping the table settings accessible.
 const canopy=group(root,bar.position.x,bar.position.y+78,271)
 for(const d of [-1,0,1]){
  const o=group(canopy,216*d,0,d?0:54)
  rod(o,gold,[0,0,0],[0,0,235],2.9,'metal')
  lathe(o,gold,[[0,3],[11,2],[16,-15],[35,-25],[64,-55],[63,-60],[59,-60],[12,-22]],'metal',20)
  oval(o,0xffdf99,0,0,-51,40,40,24,'lit',18)
  for(let k=0;k<16;k++){
   const a=k*tau/16,b=[57*cos(a),57*sin(a)]
   const len=k%2?23:38
   rod(o,gold,[...b,-58],[...b,-58-len],.88,'metal',.88,6)
   oval(o,k%3?pale:ivory,...b,-60-len,4,4,12,'pearl',6,4)
  }
  glow(o,0,0,-71,candle,200,.45)
  pool(bar,d*216,47,194.87,172,69,candle,.36)
 }
 D.baked(canopy,false,false)
 time.push((t,cam)=>{canopy.visible=-cam.position.y>bar.position.y-35&&cam.position.z<1820})
}

