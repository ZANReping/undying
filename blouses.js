// Material coordinates run continuously from the fitted yoke to the
// scanned forearm. Use that shared height for long sleeves and plackets,
// never a screen-space distance or the orientation of the current limb.
function blouseLine(style,x,y,z){
 const w=Math.abs(x),f=footSoft(-1,14,z)
 if(style==='tank'){
  const neck=114.5+f*14.2-.033*x*x
  const side=106.8+34.5*footSoft(20,34,w)
  return Math.min(y-108.5,y-neck,y-side)
 }
 const yellow=style==='sun'
 const strap=lerp(22.4-11.2*footSoft(110,145,y),20.9+.038*(y-119),f)
 const width=yellow?1.17:1.06
 const tape=Math.min(width-Math.abs(w-strap),y-108.5)
 // Shape each cup independently of the band. The angled seams of the
 // triangle terminate at the chest strap instead of merging at centre.
 const offset=w-18.6
 const cup=yellow?
  Math.min((y-132.2-1.44*Math.abs(offset-2.6+.111*(y-132.2)))*.58,15.42-Math.abs(offset)):
  Math.min(y-133.65-.052*offset*offset,17.46-Math.abs(offset))
 const hem=(yellow?163.2:164.8)+f*.91*Math.exp(-((w-16)**2)/119)-y
 const band=(yellow?3.94:5.36+2.42*footSoft(14,32,w))-hem
 const join=yellow?band:Math.min(y-151.5,3.1-w,z-5)
 return Math.min(hem,Math.max(band,join,tape,Math.min(cup,z-1.4)))
}
function blouseEdge(x,y,z,id,fit,shift,by=y){
 const top=fit.outerTop,inner=fit.innerTop
 if(id===0||id>=5)return null
 if(fit.blouse&&inner==='tank'&&id===3&&!fit.skirt&&by>=198.5&&by<218.5)return blouseLine(inner,x,y,z)
 if(top==='none'){
  if(!['tank','blush','sun'].includes(inner)||id<3||by>=218.5)return null
  if(fit.skirt&&by>=187.75)return null
  return blouseLine(inner,x,y,z)
 }
 if(top!=='tunic'&&top!=='storm'&&top!=='ribbon'&&top!=='tee')return null
 if(id<3&&by>132)return (top==='tunic'?154.6:top==='tee'?159.5:257.2)-by
 if(fit.skirt&&by>=(fit.outerBottom==='indigo'?fit.band:187.75)&&top!=='tunic'||by>=218.5&&top!=='tunic')return null
 if(top==='tunic'&&by>=218.5){
  const hem=255.8-.0038*x*x-2.3*footSoft(-3,12,z)*Math.exp(-x*x/8.)
  return by>hem?null:hem-by
 }
 const f=footSoft(-.73,6,z)
 const line=y-(top==='tee'?114.8:114.55)-(top==='tee'?8.6:7.8)*f+.0337*x*x
 const ring=Math.hypot(x*.825,(y-110)*.001+z-3.9)-13.4
 return Math.min(lerp(Math.max(line,ring),line,f),y-109.3)
}
// A rolled cuff is an annulus in the frame of the current bone. Creases
// alternate in depth around it, so the visible side follows pronation.
function sleeveEase(style,a,y){
 return cutwork.longSleeve(style,a,y)
}
// Called once per tailoring change, before stitching either waist chart.
function blouseGrade(fit,row,X,Y,Z,out){
 const {x,y,z,id}=row,top=fit.outerTop,inner=fit.innerTop
 out.x=X;out.y=Y;out.z=Z
 if(id>3||y<108.2)return
 const S=footSoft,abs=Math.abs,w=abs(x),front=S(-1,14,z),d=x<0?-1:1
 const bell=q=>Math.exp(-q*q)
 if(id<3||top!=='none')return
 const a=Math.atan2(.69*x,z),sa=Math.sin(a),ca=Math.cos(a)
 if(top==='none'&&(inner==='tank'||inner==='blush'||inner==='sun')&&y<218.5){
  const edge=blouseLine(inner,x,y,z)
  const tank=inner==='tank',yellow=inner==='sun'
  if(edge<(tank?-3:-1.8))return
  const low=(yellow?163.2:164.8)+front*.91*bell((w-16)/Math.sqrt(119))-y
  const seam=tank?.39*bell((edge-.65)/.84)+.14*bell((edge-1.73)/.62):
   .24*bell((edge-.56)/.62)+.08*bell((edge-1.43)/.51)
  const band=tank?.13*bell((w-25)/2.44):
    .27*bell((low-(yellow?1.94:2.38))/1.02)+front*.24*bell((low-4.6-.019*(w-18.6)**2)/1.14)
  const rim=tank?.85*bell((w-20.9)/1.6)*bell((y-122.4)/1.3)*front:
   .51*bell((w-20.9)/1.26)*bell((y-121.6)/1.3)*front
  const ripple=tank?.14*Math.sin(16*a+.07*y)*S(155,189,y):0
  const depth=((tank?.84:yellow?.67:.61)+band+rim+ripple)*S(tank?-1.14:-.59,tank?1:.72,edge)+seam-
   (tank?.105*bell((edge+1.38)/.93):.064*bell((edge+.7)/.55))
  out.x+=sa*depth*S(107,118,y)*S(0,7,w)
  out.z+=ca*depth*S(109,119,y)
  return
 }
}
function makeBlouses(scan,pattern,geo,bind,rest,local,pos,norm){
 const {src}=scan
 let forearms,last=''
 function prepare(){
  const rows=[]
  for(let i=0;i<pattern.base;i++){
   const k=i*3,y=bind[k+1],id=scan.region[i]
   if((id!==1&&id!==2)||y<161||y>259.2)continue
   const x=local[k],z=local[k+2],radius=Math.hypot(x,z)
   if(radius<1)continue
   const m=8*i+5
   rows.push(k,y,x,z,Math.atan2(x*side(id),z),radius,src[m],src[m+1],src[m+2])
  }
  return Float64Array.from(rows)
 }
 function cut(fit){
  const style=fit.outerTop,long=style==='storm'||style==='ribbon'
  const key=long?style:''
  if(last===key)return
  last=key
  forearms??=prepare()
  for(let j=0;j<forearms.length;j+=9){
   const k=forearms[j],y=forearms[j+1],x=forearms[j+2],z=forearms[j+3]
   const theta=forearms[j+4],r=forearms[j+5]
   const width=long?1+sleeveEase(style,theta,y)/r:1
   local[k]=x*width;local[k+2]=z*width
   // Rotate the fold gradients back into the scan's authored frame.
   // This is done once on dressing. The rig can subsequently transport
   // the normals with its normal twist, including across separated cuts.
   const i=k/3,m=8*i+5,d=side(scan.region[i]),angle=theta+d*local[k+1]
   const nx=forearms[j+6],ny=forearms[j+7],nz=forearms[j+8]
   if(!long||y>=258.7){src[m]=nx;src[m+1]=ny;src[m+2]=nz;continue}
   const gain=.56*footSoft(168,176,y)
   const cross=gain*(sleeveEase(style,theta+.065,y)-sleeveEase(style,theta-.065,y))/(.13*r*width)
   const slope=gain*(sleeveEase(style,theta,y+1.)-sleeveEase(style,theta,y-1.))*.5
   const X=nx-d*Math.cos(angle)*cross,Y=ny+slope,Z=nz+Math.sin(angle)*cross
   const q=1/Math.max(.001,Math.hypot(X,Y,Z))
   src[m]=X*q;src[m+1]=Y*q;src[m+2]=Z*q
  }
 }
 return {cut,get sleeve(){return last}}
}

// A common course across the waist keeps the tank continuous with
// its matching lower panel. All colours here are scene linear.
const blouseShader=`
vec3 tankCloth(vec3 p){
 float a=atan(.67*p.x,p.z+.03);
 float tone=.965+.065*sin(7.*a+.027*p.y)+.035*jersey(p.x+.41*p.z);
 return vec3(.0123,.0176,.0742)*tone*threading(vec2(p.x+.31*p.z,p.y));
}
// Matching panels of opaque stretch tricot for both swim pieces.
// The turned edges use the same dye. Their shape reads through
// reduced specularity and the relief of the stitching, not a border.
vec3 swimPanel(vec2 uv,float edge,float band,out float raised,out float gloss){
 float seam=tape(edge-1.45,.31);
 float binding=1.-edgeAA(band-3.94);
 float stitch=seamDash(uv.x-.35*uv.y,edge-2.1);
 float bias=uv.x+.64*uv.y;
 float grain=threading(uv)*(1.+.026*jersey(bias));
 float fold=bell((edge-.71)/.61);
 raised=.067*fold-.046*seam+.032*stitch;
 gloss=.265-.049*binding-.035*seam;
 return vec3(.966,.733,.028)*grain*(1.-.041*fold-.033*seam);
}
float blouseLine(float style,float x,float y,float z){
 float w=abs(x),f=smoothstep(-1.,14.,z);
 if(style<9.5){
  float neck=114.5+f*14.2-.033*x*x;
  float side=106.8+34.5*smoothstep(20.,34.,w);
  return min(y-108.5,min(y-neck,y-side));
 }
 bool sun=style>10.5;
 float strap=mix(22.4-11.2*smoothstep(110.,145.,y),20.9+.038*(y-119.),f);
 float tapeWidth=min((sun?1.17:1.06)-abs(w-strap),y-108.5);
 float offset=w-18.6;
 float cup=sun?
  min((y-132.2-1.44*abs(offset-2.6+.111*(y-132.2)))*.58,15.42-abs(offset)):
  min(y-133.65-.052*offset*offset,17.46-abs(offset));
 float hem=(sun?163.2:164.8)+f*.91*bell((w-16.)/sqrt(119.))-y;
 float band=(sun?3.94:5.36+2.42*smoothstep(14.,32.,w))-hem;
 float join=sun?band:min(min(y-151.5,3.1-w),z-5.);
 return min(hem,max(max(band,join),max(tapeWidth,min(cup,z-1.4))));
}
void fittedBlouse(vec3 p,float style,inout vec3 color,inout float gloss,inout float rise,inout float fabric){
 float x=p.x,y=p.y,z=p.z,w=abs(x);
 bool tank=style<9.5,sun=style>10.5;
 float edge=blouseLine(style,x,y,z);
 float front=smoothstep(-1.,14.,z);
 float course=31.*atan(.68*w+.001,z-1.54);
 float radius=clamp(.55*fwidth(edge),.063,.89);
 float aa=smoothstep(-radius,radius,edge),rib=tape(edge-1.17,.67);
 float seam=seamDash(course+y*.32,edge-2.24);
 vec3 col;
 float trim=0.,shimmer=0.;
 if(tank){
  col=tankCloth(p);
  float inset=abs(z+3.41)+.026*abs(y-177.);
  float gusset=(1.-edgeAA(inset-4.7))*smoothstep(148.,161.,y);
  float flank=tape(inset-4.7,.43)*smoothstep(148.,160.,y);
  float tension=bell((y-178.07+.56*w)/2.48)*smoothstep(7.,26.,w);
  col*=1.-.35*gusset+.18*tension;
  col=mix(col,vec3(.058,.071,.164),.92*rib+.61*flank);
  col+=vec3(.041,.051,.094)*seam;
  trim=.14*rib+.08*flank+.064*seam;
 }else if(sun){
  float band=163.2+front*.91*bell((w-16.)/sqrt(119.))-y;
  col=swimPanel(vec2(course,y),edge,band,trim,shimmer);
  shimmer-=.172;
 }else{
  vec3 base=vec3(.972,.557,.629);
  vec3 dark=vec3(.558,.184,.261);
  vec3 silk=vec3(1.,.852,.817);
  float band=164.8+front*.91*bell((w-16.)/sqrt(119.))-y;
  float dart=4.6+.019*(w-18.6)*(w-18.6)-band;
  float ring=tape(dart+.32,.48)*smoothstep(3.,8.,w)*(1.-smoothstep(29.,34.,w))*front;
  float turn=31.*atan(.68*w+.001,z-1.54);
  vec2 uv=vec2(turn,y);
  float bias=bell((dart+.73)/2.11)*front;
  float strap=mix(22.4-11.2*smoothstep(110.,145.,y),20.9+.038*(y-119.),front);
  vec2 clasp=vec2(w-strap,y-mix(134.4,121.6,front));
  float slide=tape(max(abs(clasp.x)-.82,abs(clasp.y)-1.05),.26);
#ifdef WARD_TRIMS
 slide=0.;
#endif
  float piping=max(tape(edge-.39,.23),tape(band-2.56,.22));
  float welt=1.-edgeAA(band-3.44);
  float weave=jersey(turn+y*.26)*welt;
  col=base*(.96+.047*weave-.136*bias+.092*bell((w-16.47)/12.46)*front);
  col=mix(col,dark,.29*welt+.31*ring+.32*(1.-edgeAA(edge-1.17)));
  col=mix(col,silk,.68*piping+.38*ring);
  // Pairs of petals form the satin scalloped facing. Filter at the
  // material-space period so the stitches recede at room distance.
  float light=1.-smoothstep(.64,2.65,fwidth(turn));
  float phase=turn*1.61;
  float lace=tape(edge-2.49-.68*cos(phase),.24);
  float petals=tape(length(vec2(sin(.81*phase),.79*(edge-1.6)))-.73,.21);
  float flower=max(lace,petals)*light;
  col=mix(col,silk,flower*.77);
  trim+=flower*.103;
  float ribbon=tape(y-153.86+.39*w,.57)*(1.-edgeAA(w-4.92))*front;
  col=mix(col,dark,.6*ribbon);
  trim+=.3*ribbon;
  col=mix(col,vec3(.925,.62,.239)*(.91+.17*sin(2.6*y)),slide);
  col*=threading(uv);
  trim+=.121*piping+.059*ring+.24*slide+.042*seam;
  shimmer=.37*slide+.12*piping+.061*welt;
 }
 color=mix(color*(1.-.12*bell(edge/1.06)),col,aa);
 fabric=max(fabric,aa);
 gloss=mix(gloss,(tank?.24:.172)+shimmer,aa);
 rise=mix(rise,trim,aa);
}
// The folded ties are lit by the same directional light as the panels.
// A painted crease provides the dark return under each pressed edge.
void blouseBow(vec2 p,float front,inout vec3 cloth,inout float raised,inout float gloss){
 float x=abs(p.x),v=p.y+.136*x;
 float shoulder=3.33+.22*x;
 float u=abs(v)/shoulder;
 float wing=1.-edgeAA(max(max(1.1-x,x-10.92+.069*v*v),abs(v)-shoulder+.096*x));
 float tail=max(slash(vec2(x,p.y),vec2(1.,.89),vec2(5.93,9.12),1.73),slash(vec2(x,p.y),vec2(1.,1.35),vec2(3.22,10.4),.77));
 float knot=1.-edgeAA(length(p*vec2(.428,.406))-1.);
 float dart=bell((v+.11*x)/.71);
 float line=bell((v-1.06-.065*x)/.64)+.68*bell((v+1.35+.044*x)/.64);
 vec3 satin=vec3(.873,.36,.429);
 vec3 edge=vec3(.629,.169,.222);
 float shadow=bell((p.y-2.04)/4.26)*bell(x/9.5);
 cloth*=1.-.23*shadow*front;
 cloth=mix(cloth,edge*(.89+.28*sin(.93*x)),tail*front);
 vec3 loop=mix(satin,edge,clamp(.45*dart+.37*u*u+.124*bell((x-3.)/1.17),0.,1.));
 loop=mix(loop,vec3(1.,.676,.625),.56*line+.35*tape(u-.78,.06));
 cloth=mix(cloth,loop,front*wing);
 cloth=mix(cloth,satin*(.8+.39*bell((p.x+.66)/1.11)),knot*front);
 raised+=front*(.41*knot+.16*tail+wing*(.28+.22*line-.14*dart));
 gloss+=front*(.25*wing+.29*knot+.135*tail);
}
void blousePlacket(vec3 p,bool peach,float front,inout vec3 col,inout float rise,inout float gloss){
 float x=p.x,w=abs(x),y=p.y;
 vec3 trim=peach?vec3(.666,.249,.229):vec3(.398,.395,.599);
 vec3 light=peach?vec3(1.,.798,.692):vec3(.996,.975,.985);
 float fold=max(w-3.12,132.42-y);
 float placket=1.-edgeAA(fold);
 float q=y-141.3;
 float button=q-14.76*floor(q/14.76+.5);
 float rim=length(vec2(x,button));
 float disk=(1.-edgeAA(rim-1.49))*placket;
#ifdef WARD_TRIMS
 disk=0.;
#endif
 float pearl=bell((rim-.76)/.38);
 float holes=1.-edgeAA(length(vec2(abs(x)-.41,button))-.21);
 float lapel=min(136.5-abs(w-13.48)*.815-y,31.-w-.62*(y-114.8));
#ifdef WARD_FACINGS
 float cuff=0.;
#else
 float cuff=edgeAA(lapel);
#endif
 float outer=tape(lapel-.44,.36)*cuff;
 float stitch=cuff*seamDash(x+y,lapel-1.39);
 col*=1.-front*(.11*bell((lapel+.42)/2.4)+.17*bell((fold-.32)/.62));
 col=mix(col,light,front*(.61*cuff+.15*placket));
 col=mix(col,trim,front*(.46*outer+.43*tape(fold,.36)+.77*disk));
 col+=front*(.085*stitch+.054*seamDash(y,w-2.17));
 col=mix(col,light*(.93+.11*pearl-.58*holes),front*disk*(1.-edgeAA(rim-1.17)));
 rise+=front*(.18*placket+.42*disk+.17*cuff+.149*outer+.065*stitch);
 gloss+=.38*front*disk;
#ifndef WARD_TRIMS
 blouseBow(vec2(x,y-125.48),front,col,rise,gloss);
#else
 col*=1.-front*.24*bell((y-126.8)/4.43)*bell(x/9.42);
#endif
}
void stormKnot(vec3 p,float front,inout vec3 col,inout float rise,inout float gloss){
 float w=abs(p.x),y=p.y;
 float v=y-143.48+1.03*w;
 float back=y-142.54+.006*w*w;
 float edge=mix(back,v,front);
 float box=26.6-w-.19*(y-116.);
 float fall=max(edge,-box);
 float bib=1.-edgeAA(fall);
 float tape1=tape(fall+1.35,.39);
 float tape2=tape(fall+3.15,.38);
 float piping=tape1+tape2;
 vec3 thread=vec3(.686,.709,.75);
 col=mix(col,vec3(.022,.025,.035),.96*bib);
 col=mix(col,thread,.84*piping);
 col*=1.-.36*bell((fall-.69)/.85);
 float inset=front*(1.-edgeAA(v+5.4));
 col=mix(col,vec3(.051,.055,.072),inset);
 rise+=.19*bib+.09*piping-.153*bell((fall-.41)/.82);
 float tie=abs(p.x-.78*sin(.163*y));
 float ends=max(max(tie-(2.04+.094*(y-139.5)),138.04-y),y+1.33*tie-176.);
 float ribbon=1.-edgeAA(ends);
 float fold=1.-edgeAA(max(abs(y-139.)-3.16,w+.38*(y-139.)-4.16));
 float shine=bell((tie-2.5)/.97);
 vec3 scarf=mix(vec3(.214,.004,.027),vec3(.546,.012,.043),.34+.42*shine+.17*sin(1.17*p.x));
 col*=1.-front*.419*bell((ends-1.)/1.86);
#ifndef WARD_TRIMS
 col=mix(col,scarf,ribbon*front);
 col=mix(col,vec3(.506,.009,.031)*(.69+.45*bell((p.x+.71)/1.58)),fold*front);
 rise+=front*(ribbon*(.21+.234*shine)+.57*fold);
 gloss+=front*(.15*ribbon+.214*fold);
#endif
}
void shadeBlouse(vec3 raw,vec3 track,vec4 sectionPoint,float part,vec4 layers,
                 inout vec3 color,inout float gloss,inout float rise,inout float fabric){
 if(part<.5||part>3.5||track.y<104.||track.y>261.||sectionPoint.w>.5)return;
 float style=layers.x;
 bool arm=part<2.5;
 bool skirt=layers.y<.5||abs(layers.y-12.)<.5;
 if(style<4.5){
  if(layers.z<8.5||arm||track.y>=218.5||skirt&&track.y>=187.75)return;
  if(style<3.5&&!(style<.5&&layers.z<9.5&&track.y>=198.5))return;
  fittedBlouse(raw,layers.z,color,gloss,rise,fabric);
  return;
 }
 bool tunic=style<5.5,storm=style>5.5&&style<6.5,peach=style>6.5&&style<7.5,tee=style>7.5;
 bool sleeve=arm&&track.y>132.;
 float x=raw.x,y=track.y,z=raw.z,w=abs(x);
 float front=smoothstep(-.73,6.,z);
 if(!arm&&!tunic&&(y>=218.5||skirt&&y>=(layers.y==12.?211.5:187.75)))return;
 float cutoff=tunic?154.6:tee?159.5:257.2;
 float neck=y-(tee?114.8:114.55)-(tee?8.6:7.8)*front+.0337*x*x;
 float collar=length(vec2(x*.825,(y-110.)*.001+z-3.9))-13.4;
 float edge=min(mix(max(neck,collar),neck,front),y-109.3);
 if(arm)edge=min(cutoff-y,edge);
 float hem=255.8-.0038*x*x-2.3*front*bell(x/2.83)-y;
 if(!arm&&tunic)edge=min(edge,hem);
 // At a chart boundary the adjacent derivative sample can belong to
 // a completely different panel. Avoid a ghost stripe beyond the cuff.
 float radius=clamp(.55*fwidth(edge),.063,.89);
 float aa=smoothstep(-radius,radius,edge);
 if(aa<.0001)return;
 vec3 p=vec3(x,y,z);
 vec3 col=tunic?vec3(.746,.76,.924):storm?vec3(.070,.072,.085):peach?vec3(.987,.691,.605):vec3(.912,.933,.955);
 vec3 trim=tunic?vec3(.379,.387,.634):storm?vec3(.578,.593,.618):peach?vec3(.712,.321,.292):vec3(.024,.137,.331);
 float relief=.016*jersey(x+.27*z);
 float sheen=.083;
 float crease=1.-smoothstep(0.,1.,abs(z+1.96)*.41);
 if(sleeve){
  float u=cutoff-y;
  float theta=atan((w-43.3-.113*(y-128.)),z+3.+.17*(y-128.)+.01);
  float cuff=1.-edgeAA(u-(tee?5.31:storm?8.19:peach?7.81:6.12));
  float thread=seamDash(x+z,u-5.33);
  float bend=sin(y*.78+.26*x+.19*z)*bell((y-192.)/10.46);
  col*=1.+.051*bend+.023*cos(theta*8.+.027*y)-.116*bell((u-7.45)/1.31);
  if(tee){
   col=mix(col,trim*(.92+.11*jersey(1.3*x+.31*z)),cuff);
  }else if(storm){
   col=mix(col,vec3(.018,.022,.033),cuff);
   col=mix(col,trim,.94*(tape(u-1.91,.44)+tape(u-4.08,.38)));
  }else{
   col=mix(col,trim,.51*tape(u-.88,.36)+.27*tape(u-5.86,.23)+.11*cuff);
   col+=thread*.118;
   if(peach)col+=.056*bell((u-12.6)/3.76)*cos(theta*7.25);
  }
  relief+=.135*cuff+.082*thread+.11*bend+.14*tape(u-1.37,.31);
 }else if(tee){
  float rib=jersey(x+.31*z);
  float tapeA=1.-edgeAA(edge-4.87);
  float seam=seamDash(x,edge-5.96);
  col=mix(col,trim*(.91+.067*rib),tapeA);
  col*=1.-.148*seam-.095*crease;
  relief+=.182*tapeA+.069*seam+.037*rib;
 }else if(storm){
  stormKnot(p,front,col,relief,sheen);
  col*=1.-.28*crease;
 }else{
  blousePlacket(p,peach,front,col,relief,sheen);
  if(tunic){
   float stitch=seamDash(x+.21*z,hem-1.28);
   col=mix(col,trim,.47*tape(hem-.53,.28)+.37*stitch);
   relief+=.145*tape(hem-1.24,.64)+.078*stitch;
  }
  float dart=w-19.5-.031*(y-145.);
  float tuck=tape(dart,.31)*smoothstep(153.,179.,y);
  col*=1.-.068*tuck-.084*crease;
  relief+=.062*tuck;
 }
 col*=threading(vec2(x+.35*z,y));
 color=mix(color,col,aa);
 gloss=mix(gloss,sheen,aa);
 rise=mix(rise,relief,aa);
 fabric=max(fabric,aa);
}
`

