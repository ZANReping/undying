// The wardrobe swatches, stitches and detached fibres share these sRGB
// dyes. Tone order also selects the corresponding short-sock cuff shape.
const sockStyles={
 long:[
  ['海军蓝','#384461','#ede1c9','#c88450'],
  ['酒红菱格','#76283f','#bd6265','#f8dbab'],
  ['松绿藤叶','#245453','#9bc69e','#f0d79d'],
  ['雪花灰紫','#796a95','#efe4f5','#413458']
 ],
 short:[
  ['海盐白','#efe7df','#35527e','#b33843'],
  ['橙黑运动','#283243','#ff8432','#e6ebe0'],
  ['樱粉花边','#efb5c5','#fff0da','#b83d61'],
  ['薄荷船袜','#a5ded0','#166d77','#f6f3d2']
 ],
 liner:[
  ['裸杏浅口','#e9c2ab','#f8e0cf','#b47768'],
  ['墨灰运动','#303744','#828ca4','#99e7da'],
  ['莓粉花边','#f2becf','#fff2ed','#b55775'],
  ['海盐蓝纹','#e1eeef','#527899','#df9959']
 ],
 slouch:[
  ['雪白麻花','#f3f5fb','#ffffff','#c7d2e4'],
  ['海雾渐染','#6990b9','#e2edf5','#3a526f'],
  ['莓果条纹','#a44160','#ef98a5','#ffe4cc'],
  ['炭灰罗纹','#494b57','#bac2cc','#70c9c7']
 ]
}
// One pattern in material units for the draped and detached states.
// Leave space to gather toward either the cuff or ankle independently
// of sock length. Compressed courses retain enough samples per fold.
function puffCourses(top,style){
 const count=style.folds??5,position=(style.stack??50)/100
 const span=Math.max(1,-top-13)
 const step=Math.min(19,.9*span/count,Math.max(5.25,span*(.59+.25*Math.sin(Math.PI*position))/count))
 return {start:7+(span-step*count)*position,step,count}
}
const hoseDyes={black:0x231e2a,white:0xf7f0f2,nude:0xd8ab9a,fishnet:0x201a29}
function sockYarn(key,tone=0){
 const colors=sockStyles[key]
 return colors?parseInt((colors[tone]||colors[0])[1].slice(1),16):hoseDyes[key]??0xe8ddcc
}

// The chart is attached to the yarn, including when the cuff rolls over,
// a hole stretches or a removed sock crumples on the floor. The angle
// completes one turn at the UV seam. Repeat only integer numbers of wales.
// A repeat is drawn in yarn space. Red records thread coverage, green
// the relief of a raised cord and blue the satin highlights between
// stitches. Only four small maps are shared by worn and loose items.
// The two full copies outside each border make even the mip chain tile.
const embroideryTiles=new Map()
function laceThread(T,style){
 if(!style)return null
 if(embroideryTiles.has(style))return embroideryTiles.get(style)
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=512
 const c=canvas.getContext('2d')
 c.fillStyle='#000';c.fillRect(0,0,512,512)
 const pi=Math.PI,loop=2*pi
 c.scale(512/36,512/48)
 c.lineJoin=c.lineCap='round'
 function place(x,y,rot,scale,draw,mirror=1){
  c.save();c.translate(x,y);c.rotate(rot);c.scale(scale*mirror,scale)
  draw();c.restore()
 }
 const patterns=new Map()
 function trace(path,width,shade,stitch=null){
  if(typeof path==='string'){
   if(!patterns.has(path))patterns.set(path,new Path2D(path))
   path=patterns.get(path)
  }
  c.strokeStyle=shade;c.lineWidth=width
  if(stitch)c.setLineDash(stitch)
  c.stroke(path)
  if(stitch)c.setLineDash([])
 }
 function satin(path,size=.56){
  trace(path,size+.24,'#6b1f24')
  trace(path,size,'#e98454')
  trace(path,.43*size,'#ffdca5')
  trace(path,.77*size,'#fff8ef',[.055,.31])
 }
 function net(path,depth=1){
  trace(path,.225*depth,'#b46d3a')
  trace(path,.10*depth,'#df9c99',[.12,.22])
 }
 function picot(x,y,r=.44){
  c.beginPath();c.arc(x,y,r,0,loop)
  c.fillStyle='#a96850';c.fill();c.strokeStyle='#f5c893';c.lineWidth=.18;c.stroke()
  c.beginPath();c.arc(x-.07*r,y-.24*r,.58*r,0,loop);c.fillStyle='#fffcd8';c.fill()
 }
 function leaf(){
  const p='M0 0Q-3 -3 -.45 -6.2Q2.7 -3.8 0 0Z'
  satin(p,.42);net('M0 0Q-1 -2.2 -.45 -6.2',1.4)
  for(let i=0;i<7;i++){
   const y=-.9-.64*i,w=1.37*Math.sin((i+.94)*pi/9)
   trace('M'+(-.31-w)+' '+(y-.45)+' L-.37 '+y+' L'+(w-.34)+' '+(y-.66),.23,i%2?'#efb695':'#c87556')
  }
 }
 function pearl(x,y,n,r){
  for(let i=0;i<n;i++)picot(x+r*Math.cos(loop*i/n),y+r*Math.sin(loop*i/n),.295)
 }
 function rose(){
  for(let i=0;i<7;i++)place(0,0,i*loop/7,1,()=>{
   satin('M-2 -3.2Q-4.7 -6 -2.1 -7.6Q1.3 -10 3.4 -5.8Q3.8 -4.2 1.9 -2.85',.58)
   for(let j=-3;j<=3;j++){
    const x=.7*j,v=-7.91+.185*j*j
    trace('M'+x+' '+v+'Q'+(x-.4)+' -6 '+(.39*x+.37)+' -4.17',.25+(j%2?.11:0),'#bb7657')
   }
   net('M-1.3 -6.33Q.21 -7.21 1.26 -6.44')
   picot(0,-8.88,.321)
  })
  for(let i=0;i<5;i++)place(0,0,i*loop/5+.29,1,()=>{
   satin('M-2.72 -1.64C-3.94 -5.6 1.33 -6.32 3.29 -2.56Q2.6 -1.31 1.6 -.53',.76)
   net('M-1.57 -2.19Q-1.7 -4.4 2.1 -3.16',1.4)
  })
  satin('M-.16 .2C1.9 .07 -.63 -1.74 -.93 -.49C-2.12 1.53 1.4 2.08 1.64 .24C1.93 -2.3 -1.79 -2.93 -2.35 -.45C-2.64 2.58 .58 3.27 2.25 1.71',.63)
  picot(.24,.26)
 }
 function iris(){
  const wing='M0 0 Q-3.7 -3.6 -2.1 -7.4C-1.83 -8.7 -.45 -10.2 -.4 -11.2C2.97 -8.4 3.73 -4.96 0 0Z'
  for(let j=-1;j<=1;j++)place(0,0,j*.736,j?.886:1,()=>{
   satin(wing,.54);net('M0 0 Q-1.2 -3.7 -.4 -10L.69 -5.7 0 0',1.54)
   trace('M-1.44 -3.36Q-2.6 -6.2 -.59 -8.87M1 -2.19Q2.64 -5.77 .03 -9.34',.42,'#db9350',[.22,.39])
   picot(-.39,-11.41,.421)
  })
  for(const mirror of [-1,1])place(0,0,0,1,()=>{
   satin('M0 0C4.32 -3.4 8.4 -3.41 9.3 .68C9.65 4.43 4.08 4.39 5.11 1.45C5.69 .22 7.73 .52 7.28 1.46',.69)
   net('M0 0Q6.19 -2.6 8 .25M1.5 .2Q5.8 -.94 5.19 .2')
   satin('M0 0Q.54 3.9 3.4 4.8Q.92 4.93 0 9.4',.67)
   net('M0 3.2Q.3 4.5 1.13 4.79L0 7')
   picot(3.21,4.77)
  },mirror)
  satin('M-2.8 -.23L2.8 -.23M-2.64 .88L2.6 .88',.62)
  picot(0,.23,.812)
 }
 function sprig(){
  satin('M-.66 12 Q4.05 3.17 -.97 -6.23 Q-1.97 -8.61 0 -12',.52)
  for(let i=0;i<5;i++){
   const x=.48+1.04*Math.sin(1.5-.76*i),h=9.1-4*i
   for(const d of [-1,1])place(x,h+d*.79,d*1.102-.19,.94-i*.07,leaf,d)
   picot(x-.19,h-1.49,.414)
  }
  place(0,-11.56,.44,.759,leaf)
 }
 function gothic(){
  for(let j=0;j<4;j++)place(0,0,j*pi/2,1,()=>{
   satin('M-2.34 -2.34C-4.11 -6.4 -1.7 -6.9 0 -9.98C1.7 -6.9 4.11 -6.4 2.34 -2.34',.67)
   net('M0 -2.8L-1.76 -5.64 0 -8.2 1.76 -5.64Z',1.86)
   picot(0,-5.75,.86)
   satin('M-1.6 -1.6 Q-5.95 -2.59 -6.14 -6.14 Q-2.09 -6 -1.6 -1.6',.41)
   picot(-4.29,-4.29,.509)
  })
  pearl(0,0,10,2.37);picot(0,0,1.53)
 }
 // Every diagonal vine continues into the next repeat; motifs are
 // staggered by a half drop so no columns run the length of the leg.
 function vines(){
  for(const sign of [-1,1])place(0,0,0,1,()=>{
   if(style===4){
    satin('M0 0L18 24 0 48',.51)
    net('M0 3L15.57 24 0 45')
    net('M0 6L13.23 24 0 42')
    for(let i=0;i<5;i++)picot(7.2+i*1.32,9.6+i*1.76,.375)
    return
   }
   const stem='M0 0 C-2.86 11.7 18 9.99 18 24 C18 37.52 -2.86 36.1 0 48'
   trace(stem,.58,'#ad6150')
   trace(stem,.25,'#ffc695')
   trace(stem,.67,'#f7e5c9',[.06,.57])
   satin('M6.41 11.62C10.66 .12 16.78 4.62 15.83 7.33Q15.06 9.3 13.94 8.12',.36)
   place(7.6,11.8,1.06,.85,leaf)
   place(11.19,14.09,-1.15,.72,leaf)
   place(13.23,34.3,2.83,.79,leaf)
   place(7.21,36.61,1.75,.84,leaf)
   for(let i=0;i<3;i++)picot(11.3+1.19*i,37.1-i*.69,.31)
  },sign)
 }
 const flower=[null,rose,iris,sprig,gothic][style]
 for(let j=0;j<2;j++)for(let i=0;i<2;i++)place(i*36,j*48,0,1,vines)
 for(let row=0;row<3;row++)for(let i=0;i<(row===1?1:2);i++)
  place(i*36+(row%2)*18,row*24,row%2?.19:0,style===3?.862:1,flower)
 const map=new T.CanvasTexture(canvas)
 map.name='Embroidery '+style
 map.flipY=false;map.wrapS=map.wrapT=T.RepeatWrapping
 map.anisotropy=4
 embroideryTiles.set(style,map)
 return map
}

function knitMaterial(T,key,top,style=footStyle({sock:key}),end=68){
 const sheer=sheerSock(key)
 const mat=new T.MeshStandardMaterial({side:sheer?T.FrontSide:T.DoubleSide,
  transparent:sheer,alphaTest:key==='fishnet'?.015:0,depthWrite:true})
 mat.forceSinglePass=true
 const kind=['long','short','slouch','black','white','nude','fishnet','liner'].indexOf(key)
 const hose={value:new T.Vector4()},puffs={value:new T.Vector4()},laceMode={value:0},stitchLoad={value:0}
 const embroidery={value:null}
 const ground={value:new T.Color()},weft={value:new T.Color()},accent={value:new T.Color()}
 function fitSock(relativeTop,settings){
  const tone=settings.sockTone??0
  mat.userData.yarn=sockYarn(key,tone)
  const denier=clamp(((settings.thickness??40)-8)/112,0,1)
  laceMode.value=sheer&&key!=='fishnet'?settings.lace||0:0
  embroidery.value=laceThread(T,laceMode.value)
  if(key==='slouch'){
   const {start,step,count}=puffCourses(relativeTop,settings)
   puffs.value.set(start,step,count,0)
  }
  hose.value.set(kind,relativeTop,tone,denier)
  stitchLoad.value=clamp((settings.tightness??50)/100,0,1)-.5
  if(sheer){
   ground.value.setHex(sockYarn(key))
   mat.roughness=.42+.23*denier
  }else{
   const palette=sockStyles[key]||sockStyles.long
   const colors=palette[tone]||palette[0]
   ground.value.set(colors[1]);weft.value.set(colors[2]);accent.value.set(colors[3])
   mat.roughness=key==='slouch'?.91:.825
  }
 }
 mat.userData.fitSock=fitSock
 fitSock(top,style)
 mat.customProgramCacheKey=()=>sheer?'hosiery-silk-29':'hosiery-knit-29'
 mat.onBeforeCompile=sh=>{
  Object.assign(sh.uniforms,{hose,puffs,laceMode,embroidery,stitchLoad,ground,weft,accent,toeEnd:{value:end}})
  // Polar coordinates pinch all wales together at the closing stitch.
  // A second material chart lays a continuous flat toe cap across it.
  sh.vertexShader='attribute vec3 course; uniform float toeEnd; varying vec3 stitch; varying vec2 toeCap;\n'+sh.vertexShader.replace(
   '#include <begin_vertex>',`#include <begin_vertex>
   stitch=course;
   toeCap=vec2(3.65*sin(course.x),2.65*cos(course.x))*sqrt(max(0.,toeEnd-course.y));`)
  sh.fragmentShader=hosePrelude+sh.fragmentShader.replace(
   '#include <color_fragment>','#include <color_fragment>\n'+hoseBody+(sheer?hoseSilk:hoseCotton)+hoseFinish
  ).replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+hoseNormal)
 }
 return mat
}

const hosePrelude=`
uniform vec4 hose;
uniform float stitchLoad,laceMode;
uniform sampler2D embroidery;
uniform vec4 puffs;
uniform vec3 ground, weft, accent;
varying vec3 stitch;
varying vec2 toeCap;
float hem(float x,float radius,float pixel){
 return 1.-smoothstep(radius-pixel,radius+pixel,abs(x));
}
// Periodic lines resolve to the average yarn coverage when a pixel
// contains several crossings, avoiding shimmer on distant netting.
float netThread(float phase,float width){
 float span=fwidth(phase);
 float line=hem(fract(phase+.5)-.5,width,clamp(span*.51,.002,.25));
 return mix(line,2.*width,smoothstep(.28,.89,span));
}
`
const hoseBody=`
 float a=stitch.x,t=stitch.y,d=t-hose.y,yarn=stitch.z;
 float tone=hose.z,den=sqrt(hose.w);
 float silk=step(2.5,hose.x)*(1.-step(6.5,hose.x));
 float wool=step(1.5,hose.x)*(1.-step(2.5,hose.x));
 float edge=clamp(.57*fwidth(t),.055,1.65);
 float ringPixel=clamp(.5*fwidth(a),.003,.29);
 float coursePixel=max(edge,ringPixel*14.);
 float heel=(1.-smoothstep(7.,12.,abs(t-21.)))*smoothstep(.15,.79,-cos(a));
 float endCourse=t+1.9*sin(a)-55.7;
 float tip=smoothstep(-.24,.86,endCourse);
 float toeSeam=hem(endCourse,.26,edge);
 float reinforcement=max(heel,tip);
 float cuff=1.-smoothstep(9.88-edge,9.88+edge,d);
 float facing=hem(d-9.86,.48,edge),lip=hem(d-1.17,.48,edge);
 float nap=clamp(1.-abs(dot(normalize(vNormal),normalize(vViewPosition))),0.,1.);
 // Two sloping arms of a loop meet the course above it. Filter their
 // relief before applying the smaller twisted strand on each arm.
 float count=mix(66.-28.*wool,2.*floor(60.5-13.*den),silk);
 float wale=mix(a,toeCap.x*.104,tip)*count;
 float row=mix(t,toeCap.y*1.47,tip)*mix(4.4-1.16*wool,9.3-2.4*den,silk);
 float freq=max(fwidth(wale),fwidth(row));
 // The flattened closing patch uses short, dense stitches. Reduce the
 // loop relief here so the toe does not resemble gathered radial pleats.
 float loft=1.-.68*tip;
 float aa=loft*(1.-smoothstep(1.35-.54*silk,4.35-1.08*silk,freq));
 float fine=loft*(1.-smoothstep(.42,1.45,freq));
 float twist=sin(wale+.79*sin(row));
 float loop=cos(row+1.99*abs(twist)+.27*cos(wale*.5));
 float thread=pow(.5+.5*cos(wale+.89*sin(row)),2.75);
 float strand=aa*(.145*loop+.21*(thread-.31)+.044*twist)
             +.068*fine*sin(3.*wale+1.94*cos(row*2.));
 float ribCount=mix(36.-14.*wool,48.,silk);
 float rib=(1.-smoothstep(1.1,5.6,fwidth(a)*ribCount))*cos(a*ribCount)*(1.-tip);
 float glint=aa*thread*(.5+.5*loop);
 float height=(.069+.011*wool-.042*silk)*strand+(.006+.026*cuff+.028*wool)*rib;
 float variation=sin(5.*a+.74*sin(1.5*t))+cos(1.89*t+.3*sin(a*6.));
 vec3 base=ground;
`
const hoseCotton=`
 float toeLine=hem(endCourse+1.2,.41,edge);
 if(hose.x>6.5){
  float piping=hem(d-2.5,.97,edge);
  float rim=1.-smoothstep(3.5,5.,d);
  if(tone<.5){
   base=mix(base,weft,.55*rim+.33*reinforcement);
   base=mix(base,accent,max(.51*piping,hem(d-5.,.23,edge)));
  }else if(tone<1.5){
   float hole=sin(a*19.+d)*cos(d*1.62);
   base=mix(base,weft,max(max(rim,reinforcement),.6*smoothstep(.46,.95,hole)*fine));
   base=mix(base,accent,max(piping,hem(d-7.45,.6,edge)));
  }else if(tone<2.5){
   float petal=hem(d-5.-1.8*cos(a*8.),1.65,edge);
   base=mix(base,weft,max(petal,rim));
   base=mix(base,accent,max(hem(d-2.3,.3,edge),.5*toeLine));
   height+=.09*petal;
  }else{
   float rowGap=mod(d-1.+cos(a*5.),7.)-3.5;
   base=mix(base,weft,max(hem(rowGap,.96,edge)*(1.-tip),reinforcement));
   base=mix(base,accent,max(.82*piping,hem(d-7.,.4,edge)));
  }
  height+=.08*piping;
 }else if(hose.x<.5){
  if(tone<.5){
   float stripe=max(hem(d-3.24,.91,edge),hem(d-6.62,.86,edge));
   base=mix(base,weft,stripe);
   base=mix(base,accent,.86*hem(d-11.34,.43,edge));
   base*=1.-.18*reinforcement;
  }else if(tone<1.5){
   // Intarsia lozenges crossed by a pair of fine overstitched lines.
   vec2 uv=vec2(a*.795774715,(d-10.)/21.8);
   float rhombus=abs(fract(uv.x)-.5)+abs(fract(uv.y)-.5);
   float mask=1.-smoothstep(.47-coursePixel*.04,.49+coursePixel*.04,rhombus);
   float threadCross=max(netThread(uv.x+uv.y,.024),netThread(uv.x-uv.y,.024));
   float zone=(1.-cuff)*(1.-smoothstep(-9.,-3.,t));
   base=mix(base,weft,mask*zone*.93);
   base=mix(base,accent,max(threadCross*zone*.76,hem(d-5.,.74,edge)));
   base=mix(base,weft,.64*reinforcement);
  }else if(tone<2.5){
   // Alternating small leaves follow the outside of each calf.
   float path=14.6*sin(a-.54)-1.03*sin(d*.46);
   float y=mod(d-8.,12.)-6.;
   float off=path*(y>0.?1.:-1.);
   vec2 point=vec2((off-2.4)*.43,(abs(y)-3.+.47*(off-2.4))*.72);
   float leaf=hem(length(point),1.,coursePixel*.34);
   float sprig=max(leaf,hem(path,.4,coursePixel));
   float panel=smoothstep(11.,14.,d)*(1.-smoothstep(-6.,1.,t))*smoothstep(.7,.86,cos(a-.54));
   base=mix(base,weft,max(panel*sprig,.72*reinforcement));
   base=mix(base,accent,max(hem(d-5.,1.6,edge),panel*hem(length(vec2(path,y)),.77,coursePixel)));
   height+=.064*sprig*panel;
  }else{
   // Eight-point snow stars and a stepped fair-isle border.
   vec2 p=vec2((fract(a*.95492966+.5)-.5)*16.,mod(d-9.,33.)-16.5);
   vec2 diag=abs(vec2(p.x+p.y,p.x-p.y)*.707107);
   float limbs=min(min(abs(p.x),abs(p.y)),min(diag.x,diag.y));
   float star=hem(limbs,.65,coursePixel)*hem(length(p),5.8,coursePixel);
   float border=hem(abs(p.y)-9.-1.74*abs(sin(a*12.)),.9,coursePixel);
   float zone=(1.-cuff)*(1.-smoothstep(-14.,-4.,t));
   base=mix(base,accent,max(cuff,reinforcement)*.89);
   base=mix(base,weft,max(zone*max(border,star),hem(d-5.,.69,edge)));
  }
 }else if(hose.x<1.5){
  if(tone<.5){
   base=mix(base,weft,max(hem(d-3.24,.96,edge),reinforcement*.84));
   base=mix(base,accent,max(hem(d-6.62,.81,edge),toeLine));
  }else if(tone<1.5){
   float stripe=max(hem(d-2.3,1.2,edge),hem(d-6.2,1.2,edge));
   float arch=hem(t-35.,4.,edge)*smoothstep(-.44,.26,-cos(a));
   base=mix(base,weft,max(stripe,max(arch,.78*reinforcement)));
   float flash=hem(d-14.4+7.*abs(sin(a-.86)),1.07,coursePixel)*smoothstep(.77,.91,cos(a-.86));
   base=mix(base,accent,max(flash,max(hem(d-10.8,.51,edge),toeLine)));
   height+=.035*rib*cuff;
  }else if(tone<2.5){
   float trim=5.4-1.51*cos(a*8.);
   float edgeLace=1.-smoothstep(trim-edge,trim+edge,d);
   vec2 p=vec2((fract(a*1.27323954+.5)-.5)*10.,d-13.6);
   float petal=1.81+.55*cos(5.*atan(p.x,p.y));
   float flower=hem(length(p),petal,coursePixel);
   base=mix(base,weft,max(edgeLace,max(flower,.8*reinforcement)));
   base=mix(base,accent,max(hem(length(p),.71,coursePixel),hem(d-trim-1.7,.43,edge)));
   height+=.087*flower+.06*edgeLace;
  }else{
   float wave=sin(a*6.+d*.19);
   float band=hem(d-5.1-1.64*wave,1.35,edge);
   vec2 p=vec2((fract(a*1.59154943+.5*floor((d+2.)/8.))-.5)*8.,mod(d+2.,8.)-4.);
   float dotwork=hem(length(p),1.28,coursePixel)*smoothstep(8.,11.,d)*(1.-reinforcement);
   base=mix(base,weft,max(band,.85*reinforcement));
   base=mix(base,accent,max(dotwork,max(hem(d-1.36,.93,edge),toeLine)));
  }
 }else{
  float stack=1.-smoothstep(-6.,6.,t);
  float tier=(d-puffs.x)/max(.1,puffs.y);
  float bulk=smoothstep(-.33,.17,tier)*(1.-smoothstep(puffs.z-.17,puffs.z+.33,tier));
  float ridgeAngle=6.2831853*tier+.92*sin(a+.76*tier);
  float braidPhase=mix(sin(d*.4),sin(ridgeAngle),bulk);
  base*=1.-.082*bulk*cos(ridgeAngle);
  height+=.052*bulk*pow(abs(braidPhase),3.);
  if(tone<.5){
   float cable=1.-smoothstep(.16,.24+ringPixel*18.,abs(cos(a*9.))-.64*abs(braidPhase));
   float ridge=(1.-smoothstep(.37,1.42,fwidth(a)*9.))*stack;
   base=mix(base,weft,cable*ridge*.76);
   base=mix(base,accent,max(hem(d-5.,.58,edge),.45*reinforcement));
   height+=.125*cable*ridge;
  }else if(tone<1.5){
   float dip=smoothstep(.04,.94,d/max(13.,-hose.y+36.)+.031*variation);
   base=mix(weft,base,dip);
   base=mix(base,accent,.72*reinforcement);
   base=mix(base,weft,.66*hem(mod(d,11.)-5.5,.47,edge)*stack);
  }else if(tone<2.5){
   float repeatBand=mod(d-9.,26.);
   base=mix(base,weft,max(hem(repeatBand-9.,6.,edge)*stack,reinforcement));
   base=mix(base,accent,max(hem(repeatBand-18.,1.44,edge)*stack,hem(d-3.5,.87,edge)));
  }else{
   float fluting=cos(a*11.)*(1.-smoothstep(.71,3.,fwidth(a)*11.));
   base*=1.+.154*fluting*stack;
   height+=.068*fluting*stack;
   base=mix(base,weft,max(hem(d-3.82,.71,edge),.41*reinforcement));
   base=mix(base,accent,max(hem(d-8.,1.14,edge),toeLine));
  }
 }
`
const hoseSilk=`
 float black=1.-step(3.5,hose.x);
 float seam=hem(a-3.14159265,.038,ringPixel);
 float trim=hem(d-7.42,.33,edge);
 float sideBand=nap*(.42+.58*nap);
 float density=.127+.735*den+.052*black-.091*stitchLoad;
 float openness=smoothstep(1.5,2.1,d)*(1.-smoothstep(6.32,6.91,d));
 float lace=sin(33.*a+d*1.38)*sin(33.*a-d*1.38);
 float openwork=smoothstep(.44,.71,lace)*openness*(1.-smoothstep(.4,3.,fwidth(a)*33.));
 float knitAlpha=clamp(density+.059*aa*loop+.073*glint+.43*sideBand,0.,1.);
 float reinforced=clamp(.63+density*.36+.15*lip+.14*trim-.32*openwork,0.,1.);
 if(hose.x>5.5){
  // Bias-cut mesh. Increase the cord diameter as well as the number
  // of diamonds. Thin mesh keeps true gaps, including over a torn edge.
  float across=a*floor(8.5+6.*den)*.159154943;
  float down=t*(.088+.052*den);
  float width=.035+.084*den-.018*stitchLoad;
  float warp=netThread(across+down,width),fill=netThread(across-down,width);
  float net=warp+fill-warp*fill;
  float binding=max(cuff,reinforcement);
  knitAlpha=mix(net*(.8+.185*den),.53+.32*den,reinforcement);
  base*=1.-.31*warp*fill*(1.-binding);
  height+=.071*net*(1.-binding);
  seam=0.;
 }else{
  knitAlpha+=.098*seam+(.134+.1*den)*reinforcement;
  base*=1.-.15*seam;
 }
 diffuseColor.a=clamp(mix(knitAlpha,max(knitAlpha,reinforced),cuff),0.,1.);
 base*=1.-.17*cuff-.15*trim;
 if(laceMode>.5){
  // Separate satin, transparent ground and thread relief. Use hardware
  // trilinear filtering on the whole repeat so the fine cords collapse
  // to their actual coverage as the camera pulls away.
  float loops=laceMode>3.5?4.:3.;
  float pitch=laceMode>3.5?37.:laceMode>2.5?43.:46.;
  float angle=a*.159154943;
  vec2 tex=vec2(loops*angle+.224,(d-6.2)/pitch);
  vec3 cord=texture2D(embroidery,tex).rgb;
  float motif=cord.r;
  float satin=cord.b;
  float closeUp=1.-smoothstep(.31,1.79,coursePixel);
  float scallop=d-8.21-2.16*cos(6.283185*angle*loops*4.);
  float picot=hem(scallop,.48,edge+ringPixel*4.3);
  float braid=hem(scallop+1.071,.21,edge+ringPixel*3.8);
  float loopEdge=hem(d-1.15,.28,edge);
  float faggot=hem(sin(54.*a),.22,clamp(48.*ringPixel,.04,.5))*
    (1.-smoothstep(1.91,2.23,abs(scallop+.73)))*closeUp;
  float bound=max(max(picot,.86*braid),max(loopEdge,.63*faggot));
  float welt=1.-smoothstep(6.,10.3,d);
  float groundNet=netThread(angle*42.+d*.416,.064);
  float returnNet=netThread(angle*42.-d*.416,.051);
  float knots=groundNet*returnNet;
  float fillNet=groundNet+returnNet-knots;
  float fish=step(5.5,hose.x);
  float netAlpha=clamp(.72*knitAlpha+.23*fillNet+.082*knots,.068,.96);
  float cloth=mix(netAlpha,knitAlpha,fish);
  float peak=max(bound,motif);
  float threadAlpha=.92+.072*satin;
  float backing=max(cloth,mix(.45,.88,den)*welt);
  float opacity=mix(backing,max(backing,threadAlpha),peak);
  // Keep the existing dense darker welt and reinforced closing course
  // on all four yarn grounds, including an open fishnet.
  float zone=(1.-.94*reinforcement)*(1.-.48*tip);
  diffuseColor.a=mix(diffuseColor.a,opacity,zone);
  float lustre=.66*cord.g+.39*cord.b+.28*bound;
  vec3 silkThread=ground*(.61+.43*lustre+.13*glint);
  silkThread+=vec3(.048,.036,.045)*satin*(.58+.61*nap);
  vec3 sheerBase=base*(.98-.12*welt+.028*fillNet);
  vec3 reliefThread=mix(sheerBase,silkThread,peak);
  base=mix(base,reliefThread*(1.-.17*welt-.13*picot),zone);
  height+=zone*(.128*cord.g+.056*bound+.048*cord.r+.028*fillNet+.022*knots);
 }
`
const hoseFinish=`
 float fuzz=.5+.5*sin(t*27.+cos(a*24.)*1.96);
 height+=.059*lip-.043*facing-.04*toeSeam;
 float relief=1.+strand*(1.-.22*wool)+(.035+.126*cuff+.04*wool)*rib;
 relief*=1.+.022*variation*(.12+.87*cuff+.94*yarn+.58*wool);
 base*=relief*(1.-.166*facing+.098*lip-.123*toeSeam);
 base=mix(base,base*(.49+fuzz*.94)+vec3(.047,.034,.024),smoothstep(.54,1.,yarn));
 diffuseColor.rgb=base+vec3(.94,.86,1.)*(.034*glint+.022*nap*nap)*(.64+silk);
 diffuseColor.a=min(1.,diffuseColor.a+yarn*.31);
`
const hoseNormal=`
 // Differentiate the filtered stitch relief on the deformed surface.
 // Bound the slope near silhouettes and the polar seam of the toe.
 vec3 ds=dFdx(-vViewPosition),dt=dFdy(-vViewPosition);
 vec3 d1=cross(dt,normal),d2=cross(normal,ds);
 float area=dot(ds,d1);
 vec3 slope=(dFdx(height)*d1+dFdy(height)*d2)*(sign(area)/max(abs(area),.00001));
 normal=normalize(normal-slope*inversesqrt(1.+13.*dot(slope,slope)));
`

