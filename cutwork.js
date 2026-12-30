// Cut the visible cloth in the same chart as the collision skin. The
// grade is evaluated only at a pattern change. The width and depth
// allowances are independent: a woven front spans the high points,
// while excess length gathers at the side seams and waistband.
const cutwork=(()=>{
 const {abs,sqrt,exp,sin,cos,atan2}=Math,S=footSoft
 function G(x){return exp(-x*x)}
 // A dart starts at a tension point, bends on the bias, then runs out
 // into flat cloth. Positive and negative bow choose the grain direction.
 function fold(x,y,x0,y0,x1,y1,bow,width,height){
  const dx=x1-x0,dy=y1-y0,h=dx*dx+dy*dy
  const t=((x-x0)*dx+(y-y0)*dy)/h
  if(t<=0||t>=1)return 0
  const arc=4*t*(1-t),v=((y-y0)*dx-(x-x0)*dy)/sqrt(h)-bow*arc
  const r=v/(width*(.38+.62*arc))
  if(r< -3||r>5)return 0
  return height*arc*arc*(G(r)-.57*G((r-1.42)*.92))
 }
 // Rows: material height, width allowance, ease in front, ease at back.
 // Adjacent rows have continuous tangents even at a tucked waist.
 const profiles={
  classic:[[110,0,0,0],[123,.9,1.4,1],[144,1.8,1.7,2],[160,2.7,3,2.6],[178,3.85,6.5,3.7],[197,4.8,6.9,4.2],[208,5.1,5.4,4.8],[213,4.7,4.8,4.2],[218.5,1.44,1.6,1.45]],
  gym:[[110,0,0,0],[124,1.5,1.4,1.6],[145,1.85,1.35,2.1],[162,2,2.3,2.4],[181,3.75,5.4,3.8],[201,5.35,5.8,4.4],[209,5,6.3,4.9],[214,4.5,4.7,4.4],[218.5,1.5,1.7,1.46]],
  tunic:[[110,0,0,0],[124,1.1,1.3,1.15],[143,2.4,2.05,2.5],[160,4.26,4.75,3.34],[180,8.1,9.3,6.8],[200,11.45,10.6,8.82],[218.5,9.9,9.1,8.4],[234,6.5,7.5,6.32],[250,7.34,7.51,6.2],[257,7.6,7.7,6.28]],
  storm:[[110,0,0,0],[125,1.5,1.81,1.81],[142,2.72,2.04,2.54],[158,4.14,3.85,3.46],[183,8.1,8.12,6.2],[201,8.56,8.62,7.3],[212,7.5,7.65,6.84],[218.5,6.93,7.32,6.43]],
  ribbon:[[110,0,0,0],[125,1,1.29,1.08],[141,1.61,1.7,1.46],[162,2.26,2.99,2.27],[181,2.63,4.27,2.68],[195,2.75,4.29,3.15],[206,4.37,4.7,4.19],[212,4.19,5.22,4.73],[218.5,1.3,1.82,1.32]],
  tee:[[110,0,0,0],[124,.85,1,1.29],[144,1.52,1.27,1.37],[162,2.15,2.49,2.07],[180,4.11,5.2,4.1],[196,6.27,6.02,5.4],[210,6.34,5.25,5.66],[218.5,5.25,5.65,5.38]]
 }
 function curve(p,y,k){
  let i=1
  while(i<p.length-1&&p[i][0]<y)i++
  const a=p[i-1],b=p[i],l=p[Math.max(0,i-2)],r=p[Math.min(i+1,p.length-1)]
  const delta=b[0]-a[0],t=clamp((y-a[0])/delta,0,1)
  return lerp(a[k],b[k],t*t*(3-2*t))+delta*t*(1-t)*((1-t)*(b[k]-l[k])/(b[0]-l[0])-t*(r[k]-a[k])/(r[0]-a[0]))
 }
 function jacket(style,v,out){
  const {x,y,z}=v
  if(y<=109.3)return
  const w=abs(x),d=x<0?-1:1,front=S(-3,9,z),back=S(-2,-14,z)
  const a=atan2(.67*x,z-.72),sa=sin(a),ca=cos(a)
  const shirt=style==='classic',tunic=style==='tunic',peach=style==='ribbon'
  const knit=style==='gym',sport=style==='tee',button=shirt||tunic||peach
  const p=profiles[style],across=curve(p,y,1),long=curve(p,y,2),rear=curve(p,y,3)
  const lane=front*S(41,31,w),q=d<0?w:w+.035*(y-161)
  const shoulder=S(31,45,w)*S(113,124,y)*S(137,129,y)
  // A taut cross-grain bridge, softer on jersey and broad on poplin.
  // In particular, the centre of a shirt cannot follow two independent
  // contours like a skin-tight layer. The fabric leaves them on a tangent.
  const chest=S(126,145,y)*S(186,159,y)*front
  const lift=G((y-153)/15.5)*(button?1.05:knit?.94:1)
  const reach=34.85+lift*3.3+(tunic||style==='storm'?.85:0)-.4*G((y-167)/7)
  const tangent=reach-.0067*x*x
  const h=tangent-out.z
  const blend=.5*(h+sqrt(h*h+3.3))
  out.z+=chest*S(33,18,w)*blend*(peach?.82:sport?.91:1)
  // Local shaping rather than a scaled cylinder. Keep the front and
  // back independent so a dart never runs all the way around a shirt.
  let tuck=0,side=0,tail=0,sewn=0
  if(shirt){
   // Pressed blouse. The short pair of side darts points to the
   // armhole and the lower gathers are trapped under the trouser belt.
   tuck=fold(q,y,36,145,13,168,d*1.1,1.62,1.24)
    +fold(q,y,35,157,11,178,-1.1,2.71,2.09)
    +fold(q,y,32,173,8,200,1.6*d,2.21,1.67)
    +fold(q,y,33,189,13,207,1.69,2.01,2.22)
    +fold(q,y,31,219,19,197,d*.53,1.91,1.78)
    +fold(w,y,8,218,18,172,-1.57,2.41,1.29)
    +fold(w,y,16.7,219,16.9,191,.92,1.5,-1.3)
   side=1.6*G((y-212+1.12*d+3*sa)/2.54)-1.21*G((y-216.7+1.05*sa)/1.66)
   sewn=G((w-16.5+.064*(y-173))/1.43)*S(134,154,y)*S(210,203,y)*.49
  }else if(knit){
   // Raglan jersey. The number patch resists creasing. Excess fabric
   // lies obliquely below it and stacks into the ribbed waistband.
   const bias=y+.24*x+.0026*x*x
   tuck=fold(q,y,32,126,22,154,-1.27,2.22,1.64)
    +fold(w,y,39,139,13,166,-1.9,2.17,1.54)
    +fold(x,y,-39,168,34,185,-4.3,3.51,2.63)
    +fold(x,y,-37,177,11,185,2.3,1.77,1.97)
    +fold(x,y,37,169,-15,206,-2.06,2.75,2.12)
    +fold(x,y,-35,196,23,202,1.92,2.52,2.14)
    +fold(x,y,-32,210,38,199,1.82,2.17,2.64)
    +fold(x,y,32,217,12,201,-.55,1.61,1.82)
   side=1.48*G((bias-211)/3.81)-.99*G((bias-206.3)/2.06)
    +1.12*G((y-213+sa*1.13)/3.23)
   sewn=.51*G((w-26.7-.42*(y-116))/1.31)*S(140,132,y)
  }else if(tunic){
   // Broad shirt tail, recessed box pleat in back. Long folds fan
   // from armholes and the last two buttons; the hem is free.
   tuck=fold(w,y,35,142,10,175,2.81,3,1.96)
    +fold(q,y,38,152,18,188,1.8,2.13,1.76)
    +fold(w,y,19,152,36,247,d*1.93,4.42,2.3)
    +fold(q,y,8,270,18,167,-4.21,3.02,2.17)
    +fold(w,y,23,261,15,203,d*2.36,3.26,2.31)
    +fold(q,y,45,265,26,197,-3,3.45,2.72)
    +fold(w,y,4,236,39,217,2.2,3,1.28)
   const hem=255.8-.0038*x*x-2.3*S(-3,12,z)*G(x/2.83)
   side=(.74*sin(6*a+.61)+.28*cos(11*a-.54))*S(210,252,y)
   tail=S(221,250,y)*(.8*sin(3*a+.4)+1.16*cos(6*a-.32)+.79*sa)
   sewn=.63*G((y-hem+1.2)/1.41)
  }else if(peach){
   // Soft gathers on a fitted waist. A line of short diagonal folds
   // runs into each placket button instead of printed vertical ribs.
   const t=w-11.9-.026*(y-170)-1.73*G((y-151)/13)
   tuck=fold(q,y,37,138,20,160,-.8,1.57,1.5)
    +fold(w,y,37,151,8,172,-1.36,2.65,1.6)
    +fold(q,y,29,181,6,192,1.18,1.63,1.38)
    +fold(w,y,26,218,17,184,.65*d,2.26,1.86)
    +fold(w,y,17,220,10,196,-1.22,1.63,1.6)
    +fold(q,y,31,202,19,193,-.4,1.74,1.7)
   sewn=(.82*G(t/1.26)-.58*G((t-1.78)/1.64))*S(129,169,y)*S(218,205,y)
   side=1.38*G((y-210.4+.133*w+1.3*d)/2.29)-.81*G((y-206+.19*w)/1.89)
  }else if(sport){
   // Loose cotton hangs off one shoulder. One broad bias fold crosses
   // the front, leaving generous areas of unbroken knit.
   tuck=fold(x,y,34,138,11,168,-1.4,2.17,1.58)
    +fold(x,y,-35,148,-8,171,1.2,2.35,1.91)
    +fold(x,y,37,153,-14,183,-2.6,3.28,2.7)
    +fold(x,y,38,157,3,180,-3.5,1.35,1.61)
    +fold(x,y,-31,165,-6,218,1.03,3.22,2.21)
    +fold(x,y,-38,173,24,206,2.83,3.14,2.17)
    +fold(x,y,36,179,-21,224,-4.38,2.84,2.23)
    +fold(x,y,30,225,14,192,-1.46,2.14,1.54)
   tail=S(198,219,y)*(1.21*sin(3*a+.53)+.67*cos(7*a)+1.1*sa)
   side=.93*G((y-215.7+.14*x)/2.81)
  }else{
   // Heavier serge. A straight, cropped silhouette with pressed
   // returns below the yoke and very little waist suppression.
   tuck=fold(w,y,35,139,14,177,-2,2.76,1.74)
    +fold(q,y,35,167,9,196,-2.18,3.17,2.13)
    +fold(w,y,22,130,17,233,2.74,3.02,1.71)
    +fold(w,y,37,228,28,177,-3.06*d,3.84,2.06)
    +fold(q,y,32,215,7,211,1.9,2.17,1.43)
   tail=S(191,218,y)*(.77*sin(3*a)-.59*cos(6*a)+.7)
   sewn=1.02*G((y-141+1.03*w)/2.77)*S(30,20,w)
  }
  const ease=S(117,142,y),tucked=button&&!tunic||knit
  const around=S(119,132,y)*(tucked?S(219,214,y):1)
  const sideSeam=G((z+.39+.011*(y-167))/1.46)*S(138,161,y)
  let pressure=0
  if(button){
   const t=y-141.3-14.76*Math.round((y-141.3)/14.76)
   const r=t+(d<0?.43:-.29)*w+.017*x*x
   const stress=(G(r/1.26)-.61*G((r-1.69)/1.32))*S(0,6,w)*S(16,6,w)
   pressure=(.82*stress+.45*G(x/3.24)-.39*G((w-3.02)/.91))*S(127,139,y)
   tuck*=S(1.9,9.3,w)
  }
  const sweep=S(0,24,w)*S(158,182,y)
  const crease=tuck*front+side*(.46+.54*sweep)+sewn*front+pressure*front
  const rearFold=fold(w,y,32,135,6,177,1.8,3.65,1.47)
    +fold(q,y,24,224,22,159,d*2.52,2.64,1.21)
    +fold(w,y,37,183,1,197,3.64,2.73,1.45)
    +(tunic?S(127,146,y)*(1.38*G((w-4.6)/2.5)-.92*G(x/2.67)):0)
  const slack=around*(crease+rearFold*back-.54*sideSeam)
  const spread=(1.01*sin(3*a+.086*y)+.45*cos(5*a-.15*y))*sweep*around
  const cap=shoulder*(peach?1.78:knit?1.43:tunic?1.24:.88)
  out.x+=sa*(across+.45*slack+.56*spread)+d*cap
  out.z+=ca*(lerp(rear,long,S(-3,6,z))+.28*spread)+lerp(ca,1,.91*lane)*slack+ca*cap
  out.y+=tail-.58*cap
  // Keep the lowest point of an untucked hem above the shared waist
  // course. Roll the allowance in over several rows so bending the
  // waist cannot fold a single long triangle back across the belt.
  if(sport||style==='storm'){
   const edge=218.5-y
   const roll=S(3.4,0,edge)*(sport?2.5:3.85)
   const lip=.62*G((edge-1.9)/1.13)-.36*G((edge-4.4)/1.31)-roll
   out.y-=S(199,218.5,y)*(sport?2.4:2.8)
   out.x+=sa*lip;out.z+=ca*lip
  }
 }
 function longSleeve(style,a,y){
  const puff=style==='ribbon',cuff=257.2-y
  if(cuff< -1.25)return 0
  const upper=S(128,160,y),turn=sin(a),elbow=y-194
  const creased=elbow+4.4*turn+2.55*sin(2*a+.94)
  const pleat=puff?.84*sin(6*a+.012*y)+.46*cos(11*a-.04*y)+.27*sin(4*a-.08*y):
    .45*sin(4*a+.03*y)+.33*cos(7*a-.06*y)+.19*sin(3*a-.12*y)
  const stack=G((creased+3)/2.84)-.59*G(creased/2.34)+.96*G((creased-6.39)/3)
  const head=puff?3.38+1.82*G((y-151)/14.1):2.53+.32*upper
  const drape=puff?4.7+2.48*S(201,239,y):3.27+.54*S(206,237,y)
  const gathering=G((cuff-14.3-2.14*pleat)/4.37)-.57*G((cuff-18.49-1.9*pleat)/3.04)
  const fullness=lerp(head,drape,S(147,207,y))+pleat*upper*(puff?1.26:.85)
   +stack*(puff?1.48:1.15)+(puff?1.94:.83)*gathering
  const inset=puff?9.14:8.8
  const returnLip=1.62+.21*sin(a+.18)+.56*G((cuff-1.42)/1.45)+.48*G((cuff-7.1)/1.31)
  return lerp(returnLip,fullness,S(inset-2,inset+4.85,cuff))*S(-1.24,1.2,cuff)
 }
 function sleeve(style,v,u,dz,out){
  const {x,y,z}=v,d=x<0?-1:1
  const a=atan2(u,dz),w=abs(x),outer=S(-.8,.81,sin(a)),fall=S(132,151,y)
  const long=style==='storm'||style==='ribbon'
  const tee=style==='tee',sport=style==='gym',white=style==='tunic'
  const t=(tee||sport?159.5:154.6)-y
  const sleeve=long?longSleeve(style,a,y):0
  if(!long&&t< -1.21)return
  const head=lerp(S(33.8,46,w),1,S(133,146,y))*S(129,136,y+.18*(w-38))
  const ease=lerp(.56,1,outer)
  let r=sleeve
  if(!long){
   const hollow=t-8.4-1.36*cos(a*2+.34)
   const gathering=G(hollow/2.56)-.58*G((hollow-3.35)/2.06)
   if(tee){
    r=1.77+2.05*fall+.45*cos(4*a+.12*t)+.68*G((t-5.7)/2)
    r+=fold(a,y,-1.43,159,1.3,143,-.28,1.13,1.15)
   }else if(sport){
    const direction=t-11+5.2*sin(a)
    r=1.8+fall*(1.87+.56*sin(5*a+.09*t))+.89*gathering+1.05*G(direction/2.13)
    r=lerp(1.95+.28*G((t-4.72)/1.18),r,S(5.63,10.31,t))
   }else if(white){
    r=1.7+fall*4.44+.51*sin(4*a+.08*t)+.49*cos(6*a-.02*t)
    r+=.58*G((t-6.38)/1.52)-.32*G((t-9.34)/1.31)
   }else{
    const fan=.64*cos(8*a-.22*fall)+.56*sin(5*a+.09*t)
    r=1.61+fall*2.54+1.39*G((t-10.13)/6.82)+.95*fan*S(131,144,y)+1.09*gathering
    r=lerp(2.15+.26*G((t-4.4)/1.28),r,S(4.6,10.13,t))
   }
   r*=S(-1.2,1.51,t)
   out.y+=head*fall*S(-1.4,3.5,t)*(sin(a)*(white?-2.1:tee?-1.34:sport?-.83:-.61)+.39*cos(2*a+.9))
  }
  r*=head*ease
  out.x+=d*sin(a)*r;out.z+=cos(a)*r
 }
 // Tailored twill breaks at the pressed pleats, the running shorts
 // gather below elastic, and the denim turns back around a firm cuff.
 function shorts(style,row,out){
  const {x,y,z,id,shift}=row,w=abs(x),d=x<0?-1:1
  const jean=style==='denim',sport=style==='gym'
  const front=S(-2,13,z),back=S(0,-18,z),q=w+(d<0?1.33:-.76)
  const leg=id>=5,side=S(26,48,w),open=S(jean?18:11,jean?36:32,w)
  const cuff=jean?shortsLine(true,w,z):sport?306.74-2.25*shift:311.37
  const rim=cuff-y
  if(y<218.5||rim< -2)return
  const a=atan2(.67*x,z),u=w-26+(y-278)*4/114
  const b=atan2(u,z+3+11*(y-278)/114)
  const f=leg?row.anchor:0
  const nx=lerp(sin(a),d*sin(b),f),nz=lerp(cos(a),cos(b),f)
  const ease=S(-1.35,1.62,rim),turn=S(255,280,y)
  const band=S(228,244,y),sides=S(20,42,w)
  const fade=lerp(1,open,S(243,262,y))
  let pocket=0,gather=0,flare=0,backFold=0,turnup=0,wave=0,hem=0
  if(jean){
   const entry=y-230.9-.87*(w-19)+.012*(w-19)**2
   pocket=(.88*G((entry-1.23)/2.32)-.69*G((entry+1.1)/1.89))*S(17,23,w)*S(44,37,w)
   gather=fold(q,y,3,273,43,248,3.2,2.92,2.02)
    +fold(w,y,7,266,32,251,.21,1.94,1.18)
    +fold(q,y,47,257,16,281,-1.03,2.14,1.42)
    +fold(q,y,38,299,23,266,-2.82,3.38,1.55)
    +fold(w,y,20,295,13,279,1.05,2.55,1.03)
   flare=band*(.53+turn*(.68+1.83*side))
   turnup=1.06*S(8.8,4.6,rim)+.56*G((rim-5.05)/1.67)
   backFold=fold(q,y,48,277,9,267,-4.01,2.74,1.41)
   wave=.6*sin(3.1*b+d*.55)+.42*cos(b*5.33+.36)
   hem=.82*sin(b+.16)+.66*cos(3*b+d*.13)
  }else if(sport){
   const run=(z+3.6)*.057
   const stack=G((y-234-.56*sin(21*a))/1.73)-.79*G((y-237)/2.34)
   const elastic=S(226,234,y)*S(262,234,y)
   gather=fold(q,y,11,226,18,258,1.64,2.98,2.16)
    +fold(w,y,23,227,31,272,2.99,2.91,2.31)
    +fold(w,y,31,222,44,258,-2.64,1.88,1.67)
    +fold(q,y,0,278,46,253,-3.24,3.33,2.61)
    +fold(w,y,4,278,36,267,-1.52,1.68,1.83)
    +fold(q,y,33,313,43,257,3.22,3.68,2.02)
    +fold(w,y,5,302,26,270,2.36,3.07,1.53)
   flare=1.1*stack+elastic*(.79*sin(24*a+.14*y)+.49*cos(13*a+.071*y))
    +band*(2.16+turn*2.7+turn*side*2.32)
   turnup=.94*G((rim-3.22)/2.47)-.67*G((rim-9.12-.38*w)/2.61)
   backFold=fold(q,y,42,229,7,276,-6.77,3.37,2.81)
   wave=1.28*cos(4*b-.08*rim+d)+.71*sin(b*6+.091*rim)
   hem=-3.36*G(run*1.26)*side-.75*cos(4*b)+1.68*cos(b+.32)
  }else{
   const line=w-14.29-.17*(y-231)-1.08*d
   const crease=(1.78*G(line/2.66)-1.09*G((line+2.86)/2.38))*S(229,234,y)*S(307,270,y)
   pocket=(.85*G((y-223.1-.49*w)/1.41)-.47*G((y-220-.49*w)/1.54))*S(15,22,w)
   gather=crease+fold(q,y,22,227,37,268,-2.5,3.72,1.78)
    +fold(q,y,46,254,6,280,1.28,2.93,2.04)
    +fold(w,y,41,313,33,248,-5.14,4.76,1.67)
    +fold(w,y,11,310,17,276,1.01,3.26,1.86)
   flare=band*(1.35+turn*(2.77+side*2.08))+S(273,309,y)*1.18
   turnup=.78*G((rim-6.52)/1.78)-.44*G((rim-9.73)/2.02)
   backFold=fold(q,y,17,236,20,283,-1.23,2.31,1.67)
   wave=.59*cos(4*b+.28)+.39*sin(6*b+.05*rim+d)
   hem=.77*cos(b)+.63*sin(3*b)-.88*side
  }
  const mask=fade*ease
  const slip=S(219,233,y)*front*(gather+pocket)+back*backFold
  const width=mask*(flare+turn*(wave+turnup))
  out.x+=nx*(width+.37*mask*slip)*S(0,17,w)
  out.z+=nz*(width*(1-.21*back)+mask*slip)
  out.y+=mask*hem*S(266,cuff-3,y)*S(-1,3,rim)
 }
 return {jacket,fold,curve,sleeve,longSleeve,shorts}
})()

// Local seam allowances for the alternate cuts. These are applied in
// material space before the shared panel constraints and any body roll.
function changeCut(out,r,fit,upper,n){
 const {x,y,z,id}=r,S=footSoft,w=Math.abs(x),sign=x<0?-1:1
 const style=upper?fit.visibleTop:fit.visibleBottom
 if(!n||style==='none'||id===0)return
 const bell=x=>Math.exp(-x*x)
 if(upper&&fit.outerTop==='tunic'&&y>248)return
 if(id<3){
  const end=style==='storm'||style==='ribbon'?257.2:style==='gym'||style==='tee'?159.5:154.6
  if(fit.outerTop==='none'||y<132||y>Math.min(end+1,169))return
  const dx=w-43.3-.11*(y-128),dz=z+3+(y-128)*.215
  const angle=Math.atan2(dx,dz),t=S(130,145,y)*S(169,158,y)*S(end+1,end-3,y)
  const extra=(n===1?.53+.81*S(137,152,y):n===2?2.46*bell((y-146)/9.52):-1.21+.31*Math.cos(5*angle))*t
  out.x+=sign*Math.sin(angle)*extra;out.z+=Math.cos(angle)*extra
  return
 }
 const a=Math.atan2(.69*x,z-.64),s=Math.sin(a),c=Math.cos(a)
 const front=S(2,15,z)
 let lift=0
 if(upper&&fit.outerTop!=='none'){
  const taper=S(115,143,y)*S(style==='tunic'?250:218,style==='tunic'?236:207,y)
  if(n===1)lift=taper*(1.5+.39*Math.cos(5*a+.034*y)+.33*front)
  if(n===2)lift=taper*(.44+.89*S(155,193,y)+.83*Math.cos(7*a)*S(201,187,y))
  if(n===3)lift=taper*(.86*bell((y-152)/17.43)-.58*S(157,183,y)+1.11*bell((y-206.4)/3.47))
 }else if(!upper&&fit.outerBottom!=='none'){
  const edge=style==='denim'?shortsLine(true,w,z):style==='gym'?306.74-2.25*r.shift:311.37
  const area=S(219,240,y)*S(edge+1,edge-4,y)*S(20,40,w)
  lift=(n===1?1.83*S(233,290,y):n===2?-.42+.7*bell((edge-3-y)/1.87):1.66*S(237,273,y)+.8*bell((edge-6-y)/2.3))*area
 }else{
  // Woven side panels, sport bindings and the thicker twin welts
  // meet the original lining at exactly the same material boundary.
  const t=panelEdges(x,y,z,id,fit.key,r.shift)
  if(t<-.25)return
  const q=n===1?t-1.4:n===2?w-24-.22*(y-(upper?144:249)):t-3.12
  lift=S(-.25,.76,t)*(.14+bell(q/1.22)*(n===3?.54:.37))*S(7,19,w)*S(109,120,y)
  if(!upper)lift*=S(17,27,w)
 }
 out.x+=s*lift;out.z+=c*lift
}

function wardrobeYarn(fit,upper,n){
 const slot=upper?(fit.outerTop==='none'?'innerTop':'outerTop'):
  fit.outerBottom!=='none'?'outerBottom':fit.innerTop==='tank'?'innerTop':'innerBottom'
 return designRack[slot][fit[slot]]?.[n]||swatches[0]
}
// The uniform values are also copied for a retained piece, so changing
// an outfit does not recolour objects already in the room.
function textileUniforms(T){
 const uniforms={wardStyles:{value:new T.Vector2()}}
 for(const side of ['Top','Bottom'])for(let j=0;j<3;j++)uniforms['yarn'+side+j]={value:new T.Color()}
 let key='',pattern=-1
 function update(fit,tag=patternTag(fit)){
  if(fit.key===key&&pattern===tag)return
  key=fit.key;pattern=tag
  uniforms.wardStyles.value.set(tag&7,tag>>3)
  for(const top of [true,false]){
   const n=top?tag&7:tag>>3
   const colors=wardrobeYarn(fit,top,n)
   for(let j=0;j<3;j++)uniforms['yarn'+(top?'Top':'Bottom')+j].value.set(colors[j+1])
  }
 }
 return {uniforms,update}
}
