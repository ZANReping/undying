// Material-space trim, piped seams and embroidery, evaluated before
// lighting. Derivative filtering fades the knit at full-body distances.
const knitShader=`
float edgeAA(float v){
 float h=max(.063,.55*fwidth(v));return smoothstep(-h,h,v);
}
float tape(float v,float w){return 1.-edgeAA(abs(v)-w);}
float stripe(float v,float width,float gap){return tape(abs(v)-gap,width);}
float pin(vec2 p){
 float d=length(p);return (1.-edgeAA(d-1.))*(.58+.42*bell((d-.6)*5.));
}
float seamDash(float t,float v){
 float f=1.-smoothstep(.52,1.64,fwidth(t));
 return tape(v,.09)*(.43+.57*cos(t*4.83))*f;
}
float slash(vec2 p,vec2 a,vec2 b,float w){
 vec2 d=b-a;
 return 1.-edgeAA(length(p-a-d*clamp(dot(p-a,d)/dot(d,d),0.,1.))-w);
}
float patch07(vec2 v){
 // Stitched, slightly slanted sports-numeral silhouette.
 v.x+=v.y*.127;
 vec2 p=abs(v+vec2(3.74,0.));
 float zero=tape(max(max(p.x-2.42,p.y-3.46),.7071*(p.x+p.y-4.87)),.86);
 float seven=max(slash(v,vec2(1.,-3.46),vec2(6.52,-3.46),.84),
  slash(v,vec2(6.52,-3.46),vec2(2.27,3.69),.88));
 return max(zero,seven);
}
float threading(vec2 p){
 float filterWeight=1.-smoothstep(.42,1.62,max(fwidth(p.x),fwidth(p.y)));
 float a=sin(p.y*9.+.86*sin(p.x*6.8)),b=sin(p.x*7.6+1.1*a);
 return 1.+filterWeight*(.021*a+.016*b+.017*a*b);
}
// Medians from the front and rear skin of the uploaded scan, decoded
// to linear RGB and modulated by the scan's original material. Shared
// across the cloth pattern, its transition rows and the scanned limbs.
vec3 scanSkin(float y,float w,float front){
 vec3 base=mix(vec3(.785,.565,.566),vec3(.765,.543,.551),front);
 float upper=bell((y-141.)/26.)*smoothstep(29.,39.,w);
 float elbow=bell((y-193.)/12.);
 float inner=bell((y-319.)/46.)*(1.-smoothstep(1.,19.,w));
 float knee=bell((y-388.)/13.);
 base-=vec3(.027,.031,.026)*upper+vec3(.016,.043,.039)*elbow;
 base-=vec3(.044,.060,.055)*inner+vec3(.011,.036,.025)*knee;
 base+=vec3(.008,.007,.006)*sin(.175*w+.036*y)*sin(.121*y-.064*w);
 return base;
}
// Pigment follows the same undeformed coordinates as the skin relief
// in body-tissue.js. Apply before the selected skin tone and lighting.
void bareSkin(vec3 p,vec4 layers,float hosiery,inout vec3 colour,inout float rise){
 float w=abs(p.x);
 if(layers.x==4.&&layers.z==4.&&p.z>4.&&p.y>149.&&p.y<175.&&w<35.){
  // Follow the return of the unsupported lower pole. Let lighting
  // provide the moving shadow, with a soft change in tone at the root.
  float t=p.y-167.15+.046*(w-15.4)*(w-15.4);
  float edge=smoothstep(4.,16.,p.z)*smoothstep(149.,161.,p.y)*
    smoothstep(1.,9.,w)*(1.-smoothstep(27.,35.,w));
  float fold=bell(t/2.42)*bell((w-15.8)/13.);
  colour*=1.-vec3(.026,.057,.049)*edge*fold;
 }
 if(layers.x==4.&&layers.z==4.&&p.z>12.&&abs(p.y-152.)<9.&&abs(w-16.78)<9.){
  float v=p.y-152.;
  vec2 uv=vec2(1.17*(w-16.78+.06*v),v);
  float r=length(uv);
  float aa=min(2.,.55*fwidth(r));
  float rim=length(uv*vec2(.98,1.04))+.08*sin(1.9*uv.x+.7*v)*sin(v);
  float areola=1.-smoothstep(3.36-aa,5.56+aa,rim);
  float papilla=1.-smoothstep(.84-aa,1.77+aa,r);
  float base=bell((r-1.69)/.53)*(1.-smoothstep(.35,1.5,aa));
  colour*=1.-vec3(.113,.354,.299)*areola-vec3(.081,.119,.105)*papilla-.052*base;
  rise+=.044*papilla-.026*base;
 }
 if(layers.y==4.&&layers.w==4.&&layers.z!=9.&&hosiery<.5&&
    w<35.&&p.y>241.&&p.y<296.&&p.z> -23.){
  // The transverse coordinate turns down the adductors. Using
  // abs(x) alone would paint a second copy on each inner thigh.
  float v=p.z+2.4;
  float t=clamp(v/24.7,-1.,1.);
  float crown=270.1-.35*t+9.92*sqrt(max(0.,1.-t*t))*(1.+.23*t*t);
  float u=length(vec2(w,max(0.,p.y-crown)));
  float front=smoothstep(241.,257.,p.y)*(1.-smoothstep(269.,286.,p.y))*
    smoothstep(5.,19.,p.z)*(1.-smoothstep(24.,35.,w));
  float groin=front*smoothstep(3.,15.,w)*bell((p.y-275.+.54*w+.008*w*w)/4.1);
  colour*=1.-vec3(.022,.048,.039)*groin;
  // Continue the paired folds over the anterior turn of the arch.
  // Integrate the narrow centre across the pixel footprint so the
  // line fades at a distance and never jumps to a crossing thigh.
  float arch=smoothstep(260.5,268.5,p.y)*smoothstep(9.,19.,p.z)*(1.-smoothstep(5.,9.,u));
  float radius=.315+.15*smoothstep(264.,274.,p.y);
  float span=length(vec2(radius,.48*fwidth(p.x)));
  float cleft=bell(u/span)*(radius/span);
  float ridge=bell((u-3.05-.1*max(0.,269.-p.y))/2.72);
  float turn=bell((u-5.9-.2*max(0.,270.-p.y))/1.4)*smoothstep(262.,274.,p.y);
  colour*=1.-arch*(vec3(.103,.212,.163)*cleft+vec3(.027,.071,.054)*bell(u/1.63)+
    vec3(.013,.041,.032)*ridge+vec3(.019,.046,.041)*turn);
  rise+=arch*(.019*ridge-.038*cleft-.012*turn);
  float fade=smoothstep(264.,274.,p.y)*(1.-smoothstep(282.,296.,p.y))*
    (1.-smoothstep(6.,11.,u))*smoothstep(-21.,-14.,v);
  float aa=1.-smoothstep(.36,1.87,max(fwidth(p.x),.57*fwidth(v)));
  float arc=(v-9.)*(v-9.);
  float fold=bell((u-2.94+.011*arc)/1.67)*bell((v-9.)/9.4);
  float ostium=v-5.64;
  float rim=bell((u-1.15+.005*arc-.19*bell(ostium/3.34))/.63)*bell((v-8.)/7.3);
  float vestibule=bell(u/1.1)*bell((v-7.7)/6.7);
  float hood=bell(u/1.24)*bell((v-16.1)/3.18);
  float raphe=bell(u/1.16)*bell((v+5.27)/5.4);
  float returnEdge=bell(u/1.78)*bell((v+12.8)/4.45);
  // Keep the two ostia distinct at close range. Filter details
  // smaller than one pixel rather than darkening the whole seam.
  float meatus=bell(u/.31)*bell((v-10.88)/.44);
  // Sample the vestibule in its material coordinates. The two banks
  // move with the skin and the finer relief fades below a pixel.
  float ellipse=length(vec2(u,.316*ostium));
  float introitus=bell(u/(.46+.18*bell(ostium/1.81)))*bell(ostium/2.28);
  float border=bell((ellipse-.83)/.27);
  float join=bell((v-2.32-.31*u*u)/1.33)*bell(u/1.97);
  float margin=aa*(.6*border+.55*join);
  float ridgelet=aa*rim*bell(ostium/4.2)*sin(4.*v+.63*p.x+.33*sin(2.1*v));
  float glans=bell(u/.54)*bell((v-14.31)/.83);
  float detail=aa*(.62*meatus+introitus-.36*glans);
  colour*=1.-fade*(vec3(.044,.104,.087)*(.78*fold+.52*hood+.73*raphe)+
    vec3(.054,.17,.133)*(.84*rim+vestibule)+vec3(.111,.142,.117)*(detail+.52*returnEdge));
  rise+=fade*(.026*fold+.032*rim+.025*hood+.017*raphe-.019*returnEdge-.031*detail);
  colour*=1.-fade*(vec3(.028,.11,.084)*margin+vec3(.009,.021,.018)*ridgelet);
  rise+=fade*(.018*margin+.006*ridgelet);
 }
}
float jersey(float u){
 float fade=1.-smoothstep(.21,.81,fwidth(u));
 return fade*(.64*sin(6.24*u)+.36*sin(12.48*u));
}
// A small woven fan and a single diagonal return stitch. Keep the
// thread below Nyquist when the camera sees a complete figure.
float brocade(vec2 p){
 float fade=1.-smoothstep(.48,2.27,max(fwidth(p.x),fwidth(p.y)));
 vec2 q=p/vec2(6.6,4.9);
 q.x+=.5*floor(q.y);
 vec2 a=abs(fract(q)-.5);
 float k=length(vec2(a.x*1.1,a.y*.69));
 float shell=tape(k-.463,.025)+.65*tape(k-.373,.021);
 float bud=tape(a.x+.67*a.y-.21,.021)+.52*tape(k,.088);
 return fade*min(1.,shell+bud);
}
// Retain luma, knit glints, brass fasteners and the stitch pattern
// when two different textiles are coordinated. Only the cloth mask is dyed.
uniform float wardPalette;
uniform vec2 wardStyles;
uniform vec3 yarnTop0,yarnTop1,yarnTop2,yarnBottom0,yarnBottom1,yarnBottom2;
// Work in the undistorted fabric chart, including sleeve and skirt
// extensions. Dye only the layer which is actually being drawn.
vec3 styleThread(vec3 c,float mask,bool upper,bool arm,float choice,vec3 r,vec3 b,vec4 layers){
 vec3 ground=upper?yarnTop0:yarnBottom0;
 vec3 edge=upper?yarnTop1:yarnBottom1;
 vec3 yarn=upper?yarnTop2:yarnBottom2;
 float part=upper?(layers.x==4.?layers.z:layers.x):(layers.y==4.?(layers.z==9.?9.:layers.w):layers.y);
 float l=clamp(dot(c,vec3(.24,.63,.13)),0.,1.);
 float x=r.x,w=abs(x),y=b.y,z=r.z;
 float face=smoothstep(-3.,13.,z);
 float side=abs(z+2.);
 float shape=0.,inlay=0.,light=1.;
 if(upper&&layers.x!=4.){
  bool storm=part==6.,tee=part==8.,gym=part==2.;
  if(part==0.){
   float band=1.-smoothstep(.14,.33,l);
   float red=smoothstep(.078,.19,c.r-c.b);
   shape=band;
   inlay=max(red,choice==2.?stripe(y+.5*w-129.,.53,1.42)*band:0.);
   light=mix(.63+.7*l,.59+2.1*l,band);
  }else{
   float reverse=1.-smoothstep(.20,.45,l);
   if(storm){
    shape=1.-smoothstep(.025,.055,l);
    inlay=smoothstep(.16,.4,l);
    light=clamp(.56+6.7*l,.62,1.17);
   }else{
    shape=reverse;
    light=clamp(.35+1.05*l+.52*reverse,.51,1.14);
    if(arm&&gym){
     shape=1.;
     inlay=smoothstep(.36,.61,l);
     light=.72+l*1.2;
    }
    if(!arm&&gym&&w<14.2&&abs(y-150.)<11.)return mix(c,c*1.04,mask);
   }
   if(choice==1.){
    float line=arm?abs(z+3.+.17*(y-128.)):w-26.-.42*(y-116.);
    if(gym)inlay=max(inlay,stripe(line,.54,1.54)*smoothstep(127.,142.,y));
    if(!arm&&tee)shape=max(shape,.52*tape(y-211.2,.58));
   }else if(choice==2.){
    if(tee&&!arm){
     float rib=abs(mod(y-121.3,8.64)-4.32);
     shape=max(shape,tape(rib,1.38)*edgeAA(y-133.));
    }else if(part==1.||part==5.){
     float course=32.*atan(.66*x,z+.001);
     float line=abs(mod(course+2.43,4.87)-2.43);
     shape=max(shape,.45*tape(line,.29)*smoothstep(3.,4.,w));
    }else if(gym){
     float line=w-23.-.018*(y-194.);
     if(!arm)shape=max(shape,edgeAA(line));
     inlay=max(inlay,tape(line+.9,.58));
    }else if(storm&&arm){
     float t=y-161.-.06*z;
     inlay=max(inlay,tape(t,1.82)+tape(t-4.8,.68));
    }
   }else{
    float line=w-26.-.36*(y-116.);
    if(tee||gym)shape=max(shape,arm?1.:edgeAA(line)*(1.-smoothstep(134.,143.,y)));
    if(part==1.||part==5.){
     float vest=max(y-143.+1.07*w,w-27.-.48*(y-139.));
     shape=max(shape,arm?1.:1.-edgeAA(vest));
     inlay=max(inlay,tape(vest-1.1,.49));
    }
    if(storm&&arm)inlay=max(inlay,stripe(y-238.,.86,2.7));
   }
  }
 }else if(!upper&&layers.y!=4.){
  if(part==0.||part==12.){
   bool indigo=part==12.;
   float hem=indigo?297.:339.;
   float band=indigo?222.:205.;
   float length=indigo?y-.378*max(y-235.,0.):y;
   float scale=indigo?clamp(.72+l*2.3,.58,1.35):.55+l*.92;
   shape=max(edgeAA(band-length),tape(length-hem+7.,.96));
   light=scale;
   if(choice==2.)inlay=stripe(length-hem+12.,.67,2.83);
   if(choice==3.){
    float v=abs(mod(length+8.,16.)-8.);
    float h=abs(mod(46.*atan(.63*x,z+.001)+8.,16.)-8.);
    shape=max(shape,.27*(tape(h,2.28)+tape(v,2.28)));
    inlay=.64*(tape(h-.2,.4)+tape(v-.2,.4))*edgeAA(length-band);
   }
  }else{
   bool gym=part==2.,denim=part==13.;
   float band=y-230.;
   float luma=denim?.21:gym?.117:.065;
   light=clamp(.4+.6*l/luma,.53,1.31);
   shape=.82*(1.-edgeAA(band));
   inlay=smoothstep(denim?.45:.24,denim?.61:.42,l);
   if(denim){
    float h=299.1-12.2*smoothstep(10.,46.,w)+5.14*(1.-smoothstep(-17.,1.,z))-y;
    shape=max(shape,.84*edgeAA(5.33-h));
   }
   if(choice==1.)shape=max(shape,.59*tape(y-236.3,1.16));
   if(choice==2.&&part==1.)shape=max(shape,.29*tape(mod(x,3.94)-1.97,.24));
   if(gym&&choice==2.)shape=max(shape,edgeAA(13.-side)*smoothstep(32.,47.,w));
   if(gym&&choice==3.)inlay=max(inlay,stripe(y-300.,.54,1.91));
  }
 }else{
  float seam=w-24.-.22*(y-(upper?144.:249.));
  float band=part==9.?max(0.,w-20.):part==14.?abs(z+1.4):abs(w-15.);
  shape=choice==1.?smoothstep(20.,33.,w):choice==2.?edgeAA(seam):.28*tape(band-7.,3.);
  inlay=choice==1.?tape(w-23.,.58):choice==2.?stripe(seam+2.,.42,1.):stripe(band-7.,.51,1.6);
  light=.78+.39*l;
 }
 vec3 ink=mix(ground,edge,clamp(shape,0.,1.));
 ink=mix(ink,yarn,clamp(inlay,0.,1.));
 return mix(c,ink*min(light,1.42)*threading(vec2(x+.28*z,y)),mask);
}
vec3 dyedThread(vec3 c,float mask,float dye){
 if(dye<.5||mask<.001)return c;
 float l=clamp(dot(c,vec3(.24,.63,.13)),0.,1.);
 vec3 medium=dye<1.5?vec3(.17,.31,.56):dye<2.5?vec3(.54,.114,.19):
   dye<3.5?vec3(.043,.359,.323):vec3(.285,.179,.384);
 vec3 high=dye<1.5?vec3(.84,.906,1.):dye<2.5?vec3(1.,.853,.768):
   dye<3.5?vec3(.794,.955,.903):vec3(.978,.86,1.);
 vec3 dark=medium*.105+vec3(.002,.004,.018);
 vec3 mapped=mix(dark,medium,min(1.,l*3.73));
 mapped=mix(mapped,high,clamp((l-.268)*1.37,0.,1.));
 // Keep the chromatic stitching distinguishable from the main panel.
 float colour=max(max(c.r,c.g),c.b)-min(min(c.r,c.g),c.b);
 mapped*=.87+.24*l+.084*smoothstep(.14,.36,colour);
 float metal=smoothstep(.16,.29,c.g-c.b)*smoothstep(.03,.27,c.r-c.g);
 return mix(c,mapped,mask*(1.-metal));
}
// The scanned outfit and the fitted separates share a curved, bound
// high waist. Always shade across this bridge in bind space, not atlas UV.
vec3 joinedBelt(vec3 b,float partner,float skirt,out float shine,out float relief){
 float x=b.x-314.8,y=b.y-187.75,z=b.z-7.1;
 float edge=min(y,10.75-y);
 float p=atan(x*.65,z+.001)*25.;
 float band=tape(edge-.87,.37)+.62*tape(edge-2.26,.174);
 float seam=seamDash(p,edge-1.65);
 vec3 base=mix(vec3(.126,.126,.213),vec3(.147,.156,.256),skirt);
 if(partner>1.5&&partner<2.5)base=vec3(.31,.036,.065);
 if(partner>2.5&&partner<3.5)base=vec3(.018,.092,.115);
 vec3 thread=vec3(.794,.737,.699);
 vec2 badge=vec2(abs(x)-.4,(y-5.42)*.98);
 float gem=(tape(abs(badge.x)+abs(badge.y)-2.5,.44)+.68*tape(length(badge),.8))*smoothstep(12.,20.,z)*skirt;
 vec3 c=base*(.85+.127*cos(p*.75+y*.142)+.084*jersey(p+sin(y*.23)));
 c=mix(c,thread,.80*band+.36*seam);
 c=mix(c,vec3(.88,.573,.248),gem);
 shine=.14+.13*band+.45*gem;
 relief=.1+.175*band+.084*seam+.42*gem-.19*bell(edge/.7);
 return c*threading(vec2(p,y))*(1.-.26*bell(edge/.93));
}
vec3 tailored(vec3 p,vec3 panel,float style,out float gloss,out float rise,out float fabric){
 const vec3 ivory=vec3(.894,.808,.73);
 const vec3 white=vec3(.931,.88,.846);
 const vec3 rose=vec3(.398,.031,.058);
 const vec3 wine=vec3(.243,.017,.039);
 const vec3 navy=vec3(.064,.064,.13);
 const vec3 ink=vec3(.029,.028,.069);
 const vec3 frost=vec3(.565,.527,.613);
 const vec3 lagoon=vec3(.025,.128,.166);
 const vec3 midnight=vec3(.012,.035,.073);
 const vec3 silk=vec3(.398,.697,.669);
 const vec3 thread=vec3(.785,.867,.76);
 const vec3 gold=vec3(.836,.512,.197);
 float x=p.x,y=p.y,z=p.z,w=abs(x),front=style>2.5?smoothstep(-1.,14.,z):smoothstep(-.73,6.,z);
 float a=atan(x*.68,z+.0001),warp=x+.17*sin(y*.061);
 vec2 weave=vec2(x+z*.314,y);
 bool gym=style>1.5&&style<2.5,plain=style>2.5;
 bool sleeve=panel.x<2.5&&y>132.;
 bool leg=panel.x>4.;
 float shadow=bell((w-32.)/4.7)*bell((y-145.)/12.);
 vec3 dermis=scanSkin(y,w,front)*(1.-.125*shadow);
 dermis-=vec3(.033,.061,.057)*bell((y-110.)/8.)*(1.-smoothstep(11.,22.,w));
 dermis+=vec3(.016,.015,.013)*bell((y-124.5+w*.23)/1.24)*front;
 gloss=0.;rise=0.;fabric=0.;
 if(style>3.5&&y>=218.5)return dermis;
 if(y<218.5){
  if(plain){
   if(sleeve)return dermis;
   float strap=mix(20.5-11.2*smoothstep(112.,143.,y),20.6+.038*(y-120.),front);
   float centreNeck=133.9+6.3*bell(w/9.5)-8.4*bell((w-20.)/7.2)+.12*w;
   float armhole=127.88+18.42*smoothstep(20.35,36.7,w);
   float neck=mix(146.3-2.46*bell((w-10.5)/5.4),mix(centreNeck,armhole,smoothstep(19.6,23.5,w)),smoothstep(-2.,8.,z));
   float rimA=y-neck,rimB=2.13-abs(w-strap),curve=max(0.,3.36-abs(rimA-rimB));
   float hem=168.74+1.56*bell((w-15.8)/12.6)*front-.39*smoothstep(24.,34.,w)-y;
   float edge=min(max(rimA,rimB)+curve*curve/13.44,min(y-108.5,hem));
   float yy=y-205.28+.072*x,xx=x+.085*sin(yy*1.71)-.028;
   // Some mobile and software drivers expand tanh via exp. At the
   // neckline the navel coordinate is far outside its useful range.
   // Saturate before evaluation so a distant detail cannot emit NaNs.
   vec2 pit=vec2(xx/(.97+.11*tanh(clamp(yy*1.72,-6.,6.))),yy/1.74);
   float hollow=bell(length(pit)),rim=bell((length(pit)-1.31)/.48);
   float knot=bell((xx-.12)/.54)*bell((yy-.59)/.52);
   float fold=bell((yy+.67-.29*xx*xx)/.266)*bell(xx/1.03);
   float cleft=bell((xx+.105)/.396)*bell((yy+.19)/1.17);
   float shade=clamp(.32*hollow+.24*cleft+.23*fold-.21*knot,0.,.79);
   dermis*=1.-front*vec3(.79,.959,.953)*shade;
   dermis+=front*(vec3(.012,.009,.002)*rim+vec3(.026,.013,.005)*knot);
   float recess=front*(.059*knot-.073*fold-.07*cleft);
   dermis-=vec3(.011,.017,.018)*bell((w-18.3-.17*(y-199.))/3.47)*bell((y-196.)/18.34)*front;
   dermis+=.013*front*bell((w-9.)/4.69)*bell((y-185.)/14.);
   float ridge=y-176.26-.49*w+.0042*w*w;
   dermis-=vec3(.016,.028,.024)*front*bell((ridge-3.26)/3.37)*(1.-smoothstep(22.,34.,w));
   dermis-=vec3(.008,.014,.014)*front*bell(x/2.75)*bell((y-192.)/18.);
   dermis-=vec3(.018,.032,.028)*front*bell((y-122.17+w*.22)/2.98);
   dermis-=vec3(.01,.013,.01)*front*bell((y-214.5+.29*w)/6.8);
   if(style>3.5){
    rise=recess;
    return dermis;
   }
   // Blended satin and woven inserts. All relief follows the rest-space
   // panels and is shaded in the same frame as the posed clothing.
   float panelLine=w-21.5-.35*(y-136.)+.014*(y-141.)*(y-141.);
   float inset=smoothstep(133.,145.,y)*edgeAA(panelLine);
   float join=tape(panelLine,.33)*smoothstep(135.,143.,y);
   float arc=y-164.55+.0205*(w-16.3)*(w-16.3);
   float scallop=front*tape(arc,.34)*smoothstep(1.,6.,w)*(1.-smoothstep(27.,31.,w));
   float buckle=tape(max(abs(w-strap)-1.86,abs(y-119.1)-1.26),.31)*front;
   vec2 glyph=vec2(w,y-145.27);
   float star=abs(glyph.x)+.74*abs(glyph.y);
   float stitch=(tape(star-1.72,.32)+.72*tape(star,.61))*front;
   // Approximate the arc length of the ellipse, not its projected
   // width. The jacquard keeps its repeat under the arm and on the back.
   float around=atan(max(.001,.665*w),z-1.54);
   float course=31.1*(around+.099*sin(2.*around));
   float filigree=brocade(vec2(course,y-.128*course));
   float trim=tape(edge-.79,.62);
   float bound=1.-edgeAA(hem-4.73);
   float pinstripe=tape(hem-3.71,.23);
   float cuffLine=tape(edge-1.86,.143);
   float stitchLine=seamDash(y+.27*x,panelLine+.74)*smoothstep(134.,146.,y);
   float weaveLine=seamDash(x+z,edge-2.45);
   float ribs=jersey(course+.03*y);
   float facing=.53+.47*cos(5.54*a+.063*y);
   float sideMix=clamp(.94*inset+.94*bound+.28*(1.-front),0.,1.);
   vec3 c=mix(lagoon,midnight,sideMix);
   // Very slight occlusion under the curved support. Most of the
   // light falloff comes from the posed surface normals.
   float under=bell((arc+.59)/1.91)*smoothstep(1.,6.,w)*(1.-smoothstep(26.,31.,w));
   float yoke=bell(w/4.3)*bell((y-152.)/10.9);
   c*=(.83+.30*facing+.049*ribs)*(1.-front*(.108*under+.139*yoke));
   c+=vec3(.013,.026,.033)*bell((w-13.65)/7.91)*front;
   c=mix(c,silk,(.064+.21*inset+.31*bound)*filigree);
   c*=1.-.23*bell((panelLine+1.16)/.82)*smoothstep(135.,145.,y);
   c=mix(c,silk,.38*scallop+.55*join);
   c=mix(c,silk,.84*trim+.6*pinstripe);
   c=mix(c,thread,.76*cuffLine);
   c+=.079*weaveLine+.092*stitchLine;
   float jewel=max(buckle,stitch);
#ifdef WARD_TRIMS
 jewel=0.;
#endif
   c=mix(c,gold*(.95+.16*sin(y*2.63)),jewel);
#ifndef WARD_TRIMS
   c=mix(c,vec3(.18,.71,.67),front*tape(star,.62));
#endif
   float border=edgeAA(edge);fabric=border;
   gloss=border*(.112+.088*facing+.16*trim+.044*filigree+.53*jewel);
   rise=recess+border*(.132*trim+.065*cuffLine+.061*pinstripe+.12*join+.11*scallop+
    .041*filigree+.018*ribs+.037*(weaveLine+stitchLine)+.36*jewel);
   return mix(dermis*(1.-.125*bell((edge+.19)/1.25)),c*threading(weave),border);

  }
  float cuff=gym?159.5:154.6;
  float neckY=(gym?114.8:114.55)+front*(gym?8.6:7.8)-.0337*x*x;
  float collar=length(vec2(x*.825,(y-110.)*.001+z-3.9))-13.4;
  float line=y-neckY;
  line=min(mix(max(line,collar),line,front),y-109.3);
  float edge=sleeve?cuff-y:line;
  vec3 shirt=gym?white:ivory;
  vec3 c=shirt;
  rise=.014*jersey(x+z*.13)*edgeAA(edge)+.142*tape(edge-.89,.71)+.055*tape(edge-2.07,.25);
  c*=1.-.035*cos(a*12.)-.04*shadow;
  if(gym){
   float inset=w-26.7-.42*(y-116.);
   // Keep the raglan seam on the shoulder. The old linear
   // continuation drew a detached red fleck on the side of the ribs.
   float raglan=sleeve?max(inset,3.9):min(inset,141.-y);
   if(!sleeve&&y>135.)raglan-=smoothstep(135.,141.,y)*6.;
   float side=w-28.74+2.46*bell((y-190.)/16.);
   float panelShade=smoothstep(127.,150.,y)*edgeAA(side)*min(1.,w/35.);
   c=mix(c,vec3(.576,.499,.564),.46*panelShade);
   c=mix(c,rose,edgeAA(raglan));
   c=mix(c,wine,tape(raglan-.14,.58));
   c=mix(c,rose,tape(raglan+1.6,.4));
   rise+=.162*tape(raglan,.53)+.064*tape(raglan+1.6,.41);
   c+=.052*seamDash(y,raglan-1.39);
   float rib=jersey(y+.32*z);
   c*=1.+.044*rib*panelShade;
   gloss=.057+.064*panelShade;
   if(sleeve||w>40.){
    float t=abs(z+1.54+(y-128.)*.149);
    float cut=1.-smoothstep(3.25,4.26,t);
    c=mix(c,white,.96*stripe(t,.71,2.)*cut*smoothstep(41.,49.,w));
   }
   c=mix(c,wine,edgeAA(4.51-line));
   c=mix(c,rose,tape(line-2.6,1.24));
   c=mix(c,white,tape(line-2.63,.33));
   if(sleeve){
    c=mix(c,wine,edgeAA(y-cuff+6.94));
    c=mix(c,white,tape(y-cuff+4.72,.83)+tape(y-cuff+2.28,.36));
   }
   // Keep the mirrored back number and its bump map on their
   // respective panels. Blending their coordinates across the side
   // seam would squeeze the entire badge onto a thin vertical line.
   if(!sleeve&&y>124.&&w<24.){
    float centre=mix(0.,.33,front);
    vec2 loc=vec2((x-centre)*(front>.5?1.:-1.),y-mix(149.,151.5,front));
    vec2 region=abs(loc)-vec2(13.4,9.43);
    float d=length(max(vec2(0.),region+.7))-.7+min(max(region.x,region.y)+.7,0.);
    c=mix(c,navy*.64,.29*(1.-smoothstep(.19,1.19,d)));
    c=mix(c,white,1.-edgeAA(d));
    c=mix(c,rose,tape(d+.76,.37));
    float digits=patch07(loc/1.31);
    c=mix(c,navy,digits);
    float patchFold=.5+.5*sin(.93*loc.x+.36*loc.y);
    c*=1.-.037*patchFold*(1.-edgeAA(d));
    rise+=.094*digits+.148*tape(d+.44,.47)+.061*seamDash(loc.x+loc.y,d+1.58);
    c-=.08*seamDash(loc.x+loc.y,d+1.58);
    // A double chevron stitched onto the raglan shirt.
    float logo=y-132.6+.41*abs(x-18.);
    float badge=stripe(logo,.47,1.03)*tape(x-18.,3.6)*front;
    c=mix(c,wine,badge);
   }
  }else{
   float seam=abs(z+1.24);
   c*=1.-.061*tape(seam-4.,.44);
   float bib=w-(15.42+1.26*sin(y*.081));
   float pleat=stripe(bib,.31,1.9)+tape(bib,.29);
   c*=1.-.113*pleat*front*smoothstep(124.,136.,y);
   if(sleeve){
    float t=cuff-y;
    c=mix(c,navy,edgeAA(5.42-t));
    c=mix(c,ivory,tape(t-2.04,.48)+tape(t-3.55,.23));
    c+=.18*seamDash(z+x,t-5.99);
   }else{
    // Tailored front with a narrow raised placket and antique brass
    // fastenings. The two points of the collar meet under the ribbon.
    float placket=tape(w-2.53,.23)*edgeAA(y-125.)*front;
    c*=1.-.23*placket;
    float buttonY=mod(y-141.3+7.38,14.76)-7.38;
    float button=pin(vec2(x,buttonY)/1.26)*smoothstep(137.,140.,y)*front;
#ifdef WARD_TRIMS
 button=0.;
#endif
    c=mix(c,vec3(.287,.167,.109),button);
#ifndef WARD_TRIMS
    c=mix(c,gold,front*(1.-edgeAA(length(vec2(x,buttonY))-.84))*edgeAA(y-138.));
#endif
    float inlay=length(vec2(x,buttonY));
    c*=1.-.38*tape(inlay-.72,.17)*button;
    c+=.18*seamDash(y,w-1.67)*front*edgeAA(y-134.);
    rise+=.21*button+.084*placket+.066*pleat;
    gloss=max(gloss,button*.69);
#ifdef WARD_FACINGS
    c=mix(c,rose,.65*tape(line-.74,.44));
    c*=1.-.19*front*bell((y-(127.2+10.*max(0.,1.-abs(w-13.)*.071)))/1.63);
#else
    float bottom=mix(123.6,136.5-abs(w-13.48)*.815,front);
    float reach=min(bottom-y,31.-w-.62*(y-114.8));
    float collarLimit=min(reach,line);
    c*=1.-.28*bell((reach+1.)/1.22)*edgeAA(line);
    c=mix(c,navy*1.26,edgeAA(collarLimit));
    c=mix(c,ivory,tape(collarLimit-1.47,.39));
    c=mix(c,ink,.58*tape(collarLimit-2.69,.22));
    c=mix(c,rose,.89*tape(line-1.14,.64));
    c+=.068*seamDash(2.*a+x,reach-3.91);
    rise+=.21*tape(reach-.3,.61)+.16*tape(collarLimit-1.47,.36);
#endif
#ifndef WARD_TRIMS
    float v=y-125.48+.146*w;
    float ribbon=min(10.7-w-.059*v*v,1.18+.363*w-abs(v));
    float fold=.76+.23*sin(.567*w+.72*v)+.11*cos(v*2.14);
    float loop=front*edgeAA(ribbon);
    vec3 satin=wine*fold+rose*.38;
    satin*=1.-.46*bell((v-.38)/.73);
    satin=mix(satin,gold*.74,tape(ribbon-.94,.182)*smoothstep(5.,9.1,w));
    c*=1.-.31*bell((ribbon+1.)/1.42)*front;
    c=mix(c,satin,loop);
    float boss=length(vec2(x,(y-125.4)*.873));
    float clasp=front*edgeAA(2.19-boss);
    c=mix(c,mix(ink,gold,tape(boss-1.73,.46)),clasp);
    c=mix(c,gold,tape(boss,.57)*front);
    gloss=max(gloss,max(loop*.29,clasp*.8));
    rise+=.24*clasp+.12*loop*fold;
#else
    c*=1.-front*.24*bell((y-126.8)/4.43)*bell(x/9.42);

#endif
   }
  }
  c*=1.-.044*tape(edge-1.3,.205);
  c*=1.-.13*smoothstep(208.,218.,y);
  if(sleeve)rise+=.113*tape(edge-5.64,.38);
  fabric=edgeAA(edge);rise*=fabric;gloss*=fabric;
  return mix(dermis*(1.-.14*bell(edge/1.64)),c*threading(weave),edgeAA(edge));
 }
 // Sides and centre gusset use the same material as the belt. Their
 // lower hems follow each individual thigh during outward rotation.
 if(plain){
  float waist=229.8+5.16*bell(w/19.)*front-2.44*smoothstep(31.,49.,w);
  float inner=1.-smoothstep(5.5,19.,w),turn=1.-smoothstep(5.,23.,abs(z+2.4));
  float arc=280.1-22.3*smoothstep(7.6,47.,w)+4.16*(1.-front)+inner*front*(.42+2.45*turn);
  float band=y-waist,edge=min(band,arc-y);
  float panelLine=w-24.+(y-237.)*(.42-.0024*(y-237.));
  float hem=arc-y;
  float inset=edgeAA(panelLine);
  float around=atan(max(.001,.555*w),z+1.61);
  float course=mix(36.2*(around+.133*sin(2.*around)),w,inner*smoothstep(251.,274.,y));
  float facing=.5+.5*cos(.169*course+.061*y);
  vec3 c=mix(lagoon,midnight,.91*inset);
  float trim=tape(edge-.83,.62),ribs=jersey(course+.02*y);
  float lace=brocade(vec2(course,y-.21*course));
  float strap=1.-edgeAA(band-5.18);
  float piping=tape(band-4.21,.22),welt=tape(panelLine,.32)*edgeAA(band-5.);
  float stitch=tape(abs(x)+.73*abs(band-2.91)-1.48,.28)*front;
  float sew=seamDash(course,edge-2.46)+seamDash(y,panelLine+.78)*edgeAA(band-5.4)*front;
  c=mix(c,midnight,strap);
  c*=.88+.224*facing+.061*ribs;
  c=mix(c,silk,(.068+.24*inset+.27*strap)*lace);
  c=mix(c,silk,.52*welt);
  c=mix(c,silk,.91*trim+.62*piping);
  c=mix(c,thread,.69*tape(edge-1.89,.145));
  c+=.091*sew;
  c=mix(c,gold,stitch);
  fabric=edgeAA(edge);
  gloss=edgeAA(edge)*(.137+.15*trim+.044*lace+.53*stitch);
  rise=edgeAA(edge)*(.13*trim+.091*piping+.107*welt+.037*lace+.017*ribs+.037*sew+.3*stitch);
  return mix(dermis*(1.-.113*bell((edge+.14)/1.25)),c*threading(vec2(course,y)),edgeAA(edge));
 }
 float belt=y-218.5;
 float h=leg?clamp(panel.y,-1.,1.):0.;
 float cuff=gym?306.74-2.25*h:311.37;
 float edge=cuff-y;
 vec3 c=gym?rose:navy;
 float t=abs(z+3.68)-1.78;
 float fold=.5+.5*cos(x*.48+.07*y+sin(a*6.));
 rise=.11*tape(edge-1.44,.37)+.075*tape(edge-4.92,.47)+.096*tape(belt-1.29,.33)+.105*tape(belt-10.51,.42);
 float outer=smoothstep(35.,46.,w);
 float band=1.-edgeAA(belt-11.7);
 float panelShade=1.-.21*band+.035*cos(a*12.)+.031*sin(a*27.+y*.112);
 c*=panelShade*(1.-.176*bell((belt-12.)/1.05));
 if(gym){
  c=mix(c,wine,.67*edgeAA(8.5-abs(z+2.9))*outer);
  c=mix(c,white,stripe(z+2.9,.83,2.86)*outer*(1.-band));
  c=mix(c,white,tape(edge-2.73,.87)+tape(edge-5.06,.38));
  c=mix(c,wine,tape(edge-.64,.38));
  c=mix(c,white,.72*tape(belt-1.54,.52));
  c*=1.-.05*band*(1.+sin(a*43.))-.14*tape(belt-6.6,.25);
  c+=.054*seamDash(x+z,edge-6.19);
  c+=vec3(.08,.03,.025)*seamDash(a*34.,belt-9.94);
  // A single soft top seam on jersey. The reinforcement turns under
  // the panel, so its front stitch fades before the two legs separate.
  float flatlock=front*edgeAA(y-232.)*(1.-smoothstep(250.,265.,y));
  c*=1.-.085*tape(w,.42)*flatlock;
  c*=.934+.119*fold;
  float eyelet=length(vec2(w-3.65,belt-6.37));
  float ring=front*tape(eyelet-.97,.29);
  c=mix(c,ink,tape(eyelet,1.18)*front);
  c=mix(c,vec3(.77,.64,.55),ring);
  vec2 lace=vec2(w-1.1,belt-5.9);
  float cord=front*max(slash(lace,vec2(-1.2,.49),vec2(2.54,.35),.41),
    slash(lace,vec2(-.8,.41),vec2(1.63,3.96),.36));
  c=mix(c,ivory,cord);
  rise+=.314*ring+.31*cord+.11*stripe(z+2.9,.85,2.84)*outer*(1.-band);
  gloss=max(gloss,.054+.49*ring);
 }else{
  vec3 braid=ivory*.78;
  float pocket=y-221.8-.49*w;
  c=mix(c,ink,tape(pocket,1.47)*front*smoothstep(16.,20.,w)*(1.-band));
  c=mix(c,braid*.63,tape(pocket-.79,.31)*front*smoothstep(16.,20.,w)*(1.-band));
  // The fly is an overlapping flap. Its curved end closes above the
  // inseam instead of drawing two vertical lines down both legs.
  float flap=front*edgeAA(y-230.)*(1.-smoothstep(257.,263.,y));
  float curve=length(vec2(x+.72,max(0.,y-250.)))-6.48;
  float placket=flap*edgeAA(x+.72);
  c=mix(c,ink,.66*tape(x+.72,.44)*flap+.32*tape(curve,.31)*placket);
  c+=braid*.21*placket*seamDash(y-x,curve-.86);
  rise+=.09*flap*tape(x-1.26,1.53);
  c=mix(c,braid,tape(t,.36)*outer*(1.-band));
  c=mix(c,ink,edgeAA(7.27-edge));
  c=mix(c,braid,tape(edge-2.73,.53)+tape(edge-4.8,.24));
  c=mix(c,braid*.71,tape(belt-1.46,.44)+tape(belt-10.15,.29));
  float stud=pin(vec2(w-17.72,belt-6.)/1.38)*front;
#ifdef WARD_TRIMS
 stud=0.;
#endif
  c=mix(c,gold,stud);
  gloss=max(gloss,stud*.71);
  float loop=tape(w-25.1,1.8)*band;
  c=mix(c,navy*1.32,loop);
  c=mix(c,braid*.49,loop*stripe(w-25.1,.19,1.33));
  vec2 b=abs(vec2(x,belt-5.96))-vec2(5.8,3.27);
  float metal=front*tape(max(b.x,b.y),.58);
#ifdef WARD_TRIMS
 metal=0.;
#endif
  c=mix(c,gold,metal);
  float tongue=tape(y-224.46,.31)*tape(x-3.45,3.31)*front;
#ifdef WARD_TRIMS
 tongue=0.;
#endif
  c=mix(c,gold,tongue);
  gloss=max(gloss,.75*max(metal,tongue));
  c*=.967+.069*fold;
  rise+=.245*metal+.233*stud+.146*tongue+.118*tape(pocket,.58)*front*smoothstep(16.,20.,w)*(1.-band);
  rise+=.11*loop*tape(w-25.1,1.25);
 }
 fabric=edgeAA(edge);rise*=fabric;gloss*=fabric;
 c*=1.-.09*seamDash(x+z,edge-1.23);
 return mix(dermis*(1.-.18*bell(edge/1.8)),c*threading(weave),edgeAA(edge));
}
`
