// Lower layers share the scan's waist and the fitted blocks' side seams.
// All distances are in material coordinates, including the moving hems.
// All short trouser blocks use the same curved leg line in the tailoring,
// fabric picking and shader. The outer outseam climbs toward the hip,
// while the back and inner seam retain a longer, rounded return.
function shortsLine(jean,w,z){
 const side=footSoft(10,46,w)
 return jean?299.1-12.2*side+5.14*footSoft(1,-17,z):299.1-5.6*side+1.46*footSoft(1,-17,z)
}
// The rear allowance belongs on the seat. On the inside return it
// would paint a second strip down each leg past the shared binding.
// Leave the binding and its stitching clear of the last shared row.
const briefReturn=282.65
function returnWeight(w,z){
 return footSoft(15,5,w)*footSoft(-24,-11,z)*footSoft(18,6,z)
}
function bottomEdge(x,y,z,id,fit,shift=0,by=y){
 if(id<3||!lowerPiece(fit,id,by,z))return null
 const cut=fit.visibleBottom
 if(fit.skirt&&id>=5){
  if(fit.lining==='biker')return shortsLine(false,Math.abs(x),z)-by
  return (cut==='indigo'?297:311)-by
 }
 if(cut==='indigo')return by-fit.band+.01
 if(cut==='denim'||cut==='biker')return Math.min(y-218.5,shortsLine(cut==='denim',Math.abs(x),z)-y)
 if(cut!=='petal'&&cut!=='lemon'&&cut!=='tank')return null
 const w=Math.abs(x),front=footSoft(-1,14,z)
 const opening=briefOpening(w,z,front)+2.8+4.6*(1-front)
 if(cut==='tank')return opening-y
 // Lower rise with a shallow curved waistband. The narrowing applies
 // outboard of the lined saddle and tapers back into the seat.
 let waist=245.4+3.4*Math.exp(-(w*w)/430)*front-3.1*(1-front)*(1-footSoft(27,44,w))
 let leg=opening-6.25*footSoft(9,42,w)-5.5*(1-front)*footSoft(31,46,w)
 if(cut==='lemon'){
  // Taper only the side panels while retaining the central lining.
  // The rear return is deeper than the front on the same seam.
  // Take up the long straight run between the front panel and the
  // side binding. Both ends of the curve have zero slope at the join.
  const curve=footSoft(12,31,w)*footSoft(43,31,w)*front
  waist+=1.44*footSoft(13,43,w)+.84*curve
  leg-=(.72+1.33*front)*footSoft(12,37,w)+3.15*curve
 }
 leg-=returnWeight(w,z)*Math.max(0,leg-briefReturn)
 return Math.min(y-waist,leg-y)
}
function bottomBell(x){return Math.exp(-x*x)}
// The shared panel turns from a vertical face to a horizontal one.
// Keep the offset measured along a unit normal even halfway round.
function gussetScale(nz){
 const ny=1-nz*nz
 return 1/Math.sqrt(ny*ny+nz*nz)
}
function bottomGrade(fit,row,X,Y,Z,out){
 const {x,y,z,id,shift}=row,cut=fit.visibleBottom
 if(y<218.5||y>314||cut==='indigo')return
 const w=Math.abs(x),f=footSoft(-1,14,z),bell=bottomBell
 const theta=Math.atan2(.69*x,z),sx=Math.sin(theta),cz=Math.cos(theta)
 const gusset=footSoft(256,275,y)*footSoft(296,281,y)*footSoft(15,2,w)
 const nz=Math.tanh((z+2.4)/13)
 const turn=gusset?gusset*gussetScale(nz):0
 const rise=turn*(1-nz*nz),depth=(turn-gusset)*nz
 if(cut==='tank'||cut==='petal'||cut==='lemon'){
  const edge=bottomEdge(x,y,z,id,fit,shift)
  if(edge<-8)return
  const bridge=footSoft(245,279,y)*(1-footSoft(5,25,w))
  const briefs=cut!=='tank'
  const returnFold=footSoft(28,12,w)*footSoft(252,274,y)
  const lip=briefs?.36*bell((edge-.88)/.92)+.12*bell((edge-2.06)/.62):
   (.6-.29*returnFold)*bell((edge-1.18)/1.17)+.18*bell((edge-2.84)/.7)
  const seam=briefs?lerp(footSoft(-.83,.96,edge)*(.62+lip)-.088*bell((edge+.91)/.89),
   .62*footSoft(-8,3,edge),returnWeight(w,z)):
   footSoft(-1.2-.62*returnFold,1.3+.54*returnFold,edge)*(.77+lip)-
   (.14-.093*returnFold)*bell((edge+1.14)/1.36)
  // Match the single-piece suit's upper ease exactly on the common
  // row. It decays into the hip block over the next few courses.
  const continuous=cut==='tank'&&fit.outerTop==='none'
  const join=continuous?(.84+.13*bell((w-25)/2.44)+.14*Math.sin(16*theta+.07*y)):0
  const ease=lerp(join,seam*(1-bridge*(1-gusset)*bell((z+2.4)/18)),footSoft(218.5,225,y))
  out.x=X+sx*ease*footSoft(0,7,w)*(1-gusset)
  out.y=Y+ease*rise
  out.z=Z+ease*(lerp(cz,nz,bridge)+depth)
  if(cut==='petal'&&typeof makeTrims!=='function')out.z+=f*(1.34*bell(x/2.25)*bell((y-252.7)/1.94)
   +.84*bell((w-4.1)/1.82)*bell((y-252.4)/2.57))
  if(cut==='lemon'){
   const welt=.32*bell((edge-2.36)/.82)*footSoft(16,33,w)
   out.x+=sx*welt
   out.z+=cz*welt
  }
  return
 }
 const jean=cut==='denim'
 if(id===3){
  if(jean){
   // Substitute a recessed fly, metal shank button and turned belt
   // carriers for the rectangular clasp on the source trouser block.
   const buckle=Math.max(w-5.8,Math.abs(y-224.46)-3.27)
   const loop=(1-footSoft(1.24,2.27,Math.abs(w-25.1)))*bell((y-224.7)/5.85)
   const fly=bell((x-1.22)/2.97)*footSoft(229,234,y)*(1-footSoft(251,261,y))
   const button=1-footSoft(1.2,2.93,Math.hypot(x,y-224.66))
   out.z=Z+f*(1.32*button+.89*fly-.57*loop-1.24*bell(buckle/.98)
     -.86*bell((w-17.72)/1.44)*bell((y-224.5)/1.43))
  }else{
   const fitEase=footSoft(218.5,225,y)*(.84+.37*bell((y-224.8)/5.96))
   out.x=X-fitEase*sx*(1-gusset);out.z=Z-fitEase*(lerp(cz,nz,gusset)+depth)
   out.y=Y-fitEase*rise
  }
 }else{
  const hem=shortsLine(jean,w,z)-y
  const u=w-26+(y-278)*4/114,dz=z+3+11*(y-278)/114
  const a=Math.atan2(u,dz),anchor=row.anchor
  const facing=1-footSoft(14,27,w)
  // Spread the folded denim over several rows on the inside. The
  // outside keeps the crisp cuff and the existing stitch placement.
  const roll=1.43+.66*facing
  const side=footSoft(34,43,w)
  const selvage=side*bell(dz/1.41)
  const gathered=jean?selvage*(.36+.12*Math.cos(2.2*hem)):.083*selvage
  const ease=footSoft(-1.18-.87*facing,1.14+1.64*facing,hem)*(gathered+(jean
   ?(.46*footSoft(0,1.7,hem)*(1-footSoft(4.1-.39*facing,5.54+.65*facing,hem))+(.36-.21*facing)*bell((hem-4.82)/roll))
   :(-.97-.44*bell((hem-3.1)/2.7)+.19*bell((hem-4.91)/1.21))))
  out.x=X+ease*lerp(sx,(x<0?-1:1)*Math.sin(a),anchor)*footSoft(.04,12,w)*(1-gusset)
  out.z=Z+ease*(lerp(lerp(cz*footSoft(0,12,Math.hypot(.69*x,z)),Math.cos(a),anchor),nz,gusset)+depth)
  out.y=Y+ease*rise
 }
}
// Compress only the unsupported sweep, before the carrier rotation.
// Read the projected panel afresh each frame, including on the contact
// proxy. A raised knee can move this panel back towards its waistband.
function pleatTakeUp(by,y){
 return .378*Math.max(0,Math.min(by,y)-235)*footSoft(235,259,by)
}
// The original mesh has a swept hem, about nine units higher at
// the centre back than the front. The last two rows of stitches run
// parallel to that sweep. Cache the pressed folds in cloth space for
// both the visible surface and the separate contact projection.
const pressedSkirts=new WeakMap()
function pressSkirt(body,bind,rest){
 const cut=new Float32Array(3*body.length)
 for(let i=0;i<body.length;i++){
  const k=body[i],y=bind[k+1]
  if(y<=205)continue
  const a=Math.atan2(.678*rest[k],rest[k+2]+.4)
  if(y<=235){
   // The original topology stays welded at the high seam. Roll the
   // lower belt edge into the first pleat without a second mesh.
   const rim=.49*bottomBell((y-212.6)/1.38)+.41*bottomBell((y-221.4)/1.31)
   const depth=rim-.88*footSoft(205,211.5,y)*footSoft(235,220,y)
   cut[3*i]=Math.sin(a)*depth
   cut[3*i+2]=Math.cos(a)*depth
   continue
  }
  const c=Math.cos(a),s=Math.sin(a)
  const edge=339.6+4.9*c-.74*(2*c*c-1)+.26*s-y
  const release=footSoft(235,306,y)
  const angle=24*a-.38*release
  const ridge=.94*Math.cos(angle)+.37*Math.sin(2*angle)
  const turned=bottomBell((edge-1.93)/2.61)
  const depth=release*(1.18*ridge+.54*turned)
  cut[3*i]=s*(depth-2.11*release)
  cut[3*i+1]=release*(1.23*(1-c)+.29*ridge)
  cut[3*i+2]=c*depth
 }
 pressedSkirts.set(body,cut)
 return cut
}
function shortPleats(pos,body,bind,rest,live){
 const cut=pressedSkirts.get(body)||pressSkirt(body,bind,rest)
 for(let i=0;i<body.length;i++){
  const k=body[i],by=bind[k+1]
  if(by<=235){
   if(by>205){pos[k]+=cut[3*i];pos[k+2]+=cut[3*i+2]}
   continue
  }
  const y=pos[k+1]-(live?bodyShift(by).y:0)
  // The pleats open and flatten when a lifted knee tensions the panel.
  const tension=Math.min(1,Math.max(0,(by-y-1)*.056))
  pos[k]+=cut[3*i]*(1-tension)
  pos[k+1]+=cut[3*i+1]*(1-tension)-pleatTakeUp(by,y)
  pos[k+2]+=cut[3*i+2]*(1-tension)
 }
}
// The old skirt starts at the anatomical waist. The low-rise pattern
// joins below it. Reblock that intervening course as part of the shirt
// (or its lining) before the skirt unfolds. A pressed-in dart only opens
// below the new belt. The live mesh and the support raster use the same
// changes in material coordinates, including the long shirt over a skirt.
function gradedYoke(fit,B,R,ids,limit){
 const low=fit.outerBottom==='indigo',long=fit.outerTop==='tunic'
 if(!fit.skirt||!low&&!long)return null
 const out=[],S=footSoft,G=bottomBell,style=fit.outerTop
 const knit=style==='tee'||style==='gym',straight=style==='storm'
 const loose=style==='none'?-.61:knit?.75:straight?1.39:.37
 for(let i=0;i<limit;i++){
  if(ids[i]!==3)continue
  const k=i*3,y=B[k+1]
  if(y<188||y>(long?265:239))continue
  const x=R[k]*.964,z=R[k+2]*.94+3+2*S(228,110,y)
  // Preserve the free cravat hanging in front of the centre seam.
  if(y<211&&R[k+2]>32)continue
  const h=S(190,226,y),cx=.78-.25*h,cz=7.09-3.39*h
  const a=Math.atan2((x-cx)*.626,z-cz),s=Math.sin(a),c=Math.cos(a)
  const front=S(.1,.84,c)
  const t=y-193.55,step=S(194,218,y)
  const hem=255.8-.0038*R[k]*R[k]-2.3*front*G(R[k]/2.83)
  const amt=S(188,fit.blouse?198:191.5,y)*(long?S(hem+8,hem-1,y):S(239,221,y))
  const flare=long?S(194,249,y):0
  const side=S(.4,.85,Math.abs(s))
  // Shape the facing on a continuous ellipse. Retaining even a little
  // of the original normal here prints the upper pleats onto the shirt.
  let rx=32.34+.18*t+3.02*step+2.38*S(215,234,y)+4.25*flare
  let rz=20.83+.11*t+1.69*step+2.74*S(219,240,y)+3.63*flare
  let fold
  if(!long){
   const dart=G((y-(205.7-1.79*s-.54*c))/2.84)
   fold=loose*S(193,201,y)*S(212,207,y)+(.14+.25*side+.33*front)*dart
     +.19*Math.sin(a*7+.17*t)*S(210,199,y)
     -.42*G((y-210.4)/1.12)+.39*G((y-212.5)/1.02)
   if(style==='classic'||style==='ribbon')fold+=front*.37*G(R[k]/2.92)*S(212,209,y)
   if(style==='none')fold*=.62
  }else{
   const grain=6.38*a+.28*Math.sin(a*5.82)+.009*t
   fold=.91*Math.cos(grain)*S(190,226,y)+.33*Math.cos(12*a-.013*t)*S(211,248,y)
      +.74*G((hem-y-1.89)/1.8)+.57*front*G(R[k]/2.52)
  }
  rx+=fold;rz+=fold
  // Residual curvature of the shirt is confined to a few soft darts.
  const dx=cx+s*rx-x,dz=cz+c*rz-z
  const ax=.63*s,az=c,ay=-.185-.127*step+(.104+.038*c)*c
  const inv=1/Math.sqrt(ax*ax+ay*ay+az*az)
  out.push(k,amt,amt*dx,amt*dz,ax*inv,ay*inv,az*inv)
 }
 return Float32Array.from(out)
}
function placeYoke(yoke,P,N,tc=1,ts=0,start=-Infinity,B){
 if(!yoke)return
 for(let j=0;j<yoke.length;j+=7){
  const k=yoke[j]
  if(B&&B[k+1]<=start)continue
  const q=yoke[j+1],dx=yoke[j+2]
  P[k]+=tc*dx;P[k+1]+=ts*dx*footSoft(228,110,B[k+1]);P[k+2]+=yoke[j+3]
  if(!N)continue
  const ax=yoke[j+4],ay=yoke[j+5]
  N[k]+=q*(tc*ax-ts*ay-N[k])
  N[k+1]+=q*(tc*ay+ts*ax-N[k+1])
  N[k+2]+=q*(yoke[j+6]-N[k+2])
 }
}
function makeBottoms(scan,pattern,geo,bind,rest,local,pos,norm){
 let pleats=null,yoke=null
 function cut(fit){
  yoke=gradedYoke(fit,bind,rest,scan.region,pattern.base)
  if(fit.outerBottom!=='indigo'||pleats)return
  const offsets=[]
  for(let i=0;i<pattern.base;i++)if(scan.region[i]===3&&bind[3*i+1]>205)offsets.push(3*i)
  pleats=Int32Array.from(offsets)
 }
 function pose(fit,frames,tc,ts){
  if(yoke)placeYoke(yoke,pos,norm,tc,ts,187,bind)
  if(fit.outerBottom==='indigo'&&pleats)shortPleats(pos,pleats,bind,rest,true)
 }
 return {cut,pose}
}

const bottomShader=`
float bottomTwill(vec2 p){
 float t=dot(p,vec2(7.2,4.6));
 float w=1.-smoothstep(.94,3.1,fwidth(t));
 return threading(p)*(.994+.038*w*sin(t+.58*sin(2.4*p.x)));
}
// Fan the folds out along the whole circumference, without a UV seam
// down either flank. The facing and hem have a second row of stitching.
vec3 indigoPanel(vec3 p,float y,out float rise){
 float a=atan(.678*p.x,p.z+.4),along=49.*a;
 float t=fract(3.81971863*a-.06048*smoothstep(235.,306.,y)+.5)-.5;
 float folds=smoothstep(221.,243.,y);
 float valley=bell((t+.389)/.096),lip=bell((t-.073)/.118);
 float band=1.-edgeAA(y-221.8);
 float piping=max(tape(y-221.4,.39),tape(y-212.6,.32));
 float pick=seamDash(along,y-220.13)+seamDash(along,y-213.87);
 float edge=339.6+4.9*cos(a)-.74*cos(2.*a)+.26*sin(a)-y;
 float hem=1.-smoothstep(2.2,4.7,edge);
 // A woven border turns under the last pleat, picking up the
 // highlights without relying on the sailor skirt's old stripe.
 float tuck=tape(edge-7.6,.65)+tape(edge-10.3,.39);
 float dart=seamDash(y,(t+.31)*12.)*(1.-smoothstep(238.,254.,y))*folds;
 float returnFold=bell((edge-1.98)/1.14);
 pick+=seamDash(along,edge-3.84)+dart;
 float nap=(1.+folds*(.126*lip-.31*valley+.061*sin(t*6.28318)));
 nap*=1.-.28*band-.29*piping-.17*hem-.146*bell((y-222.6)/1.42);
 rise=folds*(.16*lip-.31*valley)+.116*piping+.07*pick+.146*returnFold+.081*tuck;
 return (vec3(.057,.069,.148)+vec3(.074,.09,.159)*tuck)*nap*bottomTwill(vec2(along,y))+
   vec3(.042,.048,.064)*(pick+.24*piping+.12*band*sin(3.2*along));
}
vec3 denimPanel(vec3 p,float hem,float front,out float rise,out float gloss){
 float x=p.x,w=abs(x),y=p.y;
 float lateral=p.z+3.+.0965*max(0.,y-278.);
 float side=smoothstep(30.,40.,w);
 float belt=1.-edgeAA(y-231.22);
 float welt=tape(y-231.26,.38)+tape(y-219.13,.39);
 float cuff=(1.-edgeAA(hem-4.82))*edgeAA(hem);
 float lip=tape(hem-4.82,.39)+tape(hem-1.06,.39);
 float wash=bell((w-24.)/14.)*bell((y-272.)/30.);
 float grain=bottomTwill(p.xy+vec2(.22*p.z,0.));
 float bias=y-244.7+.53*(w-17.)-.008*(w-17.)*(w-17.)+1.54*sign(x);
 float wrinkle=front*smoothstep(8.,24.,w)*(bell(bias/2.33)-.78*bell((bias-3.08)/2.22));
 vec3 c=mix(vec3(.076,.167,.296),vec3(.144,.277,.436),.28+.58*wash+.2*wrinkle);
 c*=1.-.19*belt-.3*welt-.16*bell((y-232.)/1.28);
 // The folded facing exposes the reverse of the twill. Preserve both
 // rows of contrasting topstitch and the slight wear at the fold.
 float selvedge=side*tape(lateral,1.95);
 float folded=bottomTwill(vec2(x-.21*p.z,-y));
 c=mix(c,vec3(.218,.341,.472)*folded*(1.-.205*selvedge),cuff*.9);
 float fade=1.-smoothstep(.14,.86,fwidth(x+.22*p.z));
 c*=1.+cuff*(.112*bell((hem-4.19)/.84)+.034*sin(4.7*x+.9*p.z)*fade);
 c*=1.-.34*lip-.27*bell((hem-5.58)/1.27);
 float stitch=seamDash(x,abs(y-225.18)-4.58)+seamDash(x,abs(hem-2.52)-1.18);
 float seam=tape(lateral,.64)*side;
 stitch+=side*seamDash(y,abs(lateral)-1.41);
 // Curved front pockets and double-stitched patch pockets on the seat.
 float pocket=y-230.9-.87*(w-19.)+.012*(w-19.)*(w-19.);
 float entry=front*smoothstep(18.,21.,w)*(1.-belt);
 float flap=entry*tape(pocket,.78);
 c*=1.-entry*(.25*(1.-edgeAA(pocket))+.38*bell(pocket/1.14));
 stitch+=entry*seamDash(w,pocket-1.2);
 float rear=(1.-smoothstep(-16.,-3.,p.z))*(1.-belt);
 float dx=w-22.2-.117*(y-251.);
 float dy=y-254.+.157*(w-22.2);
 float border=max(abs(dx)-11.9,max(-dy-13.,dy+.43*abs(dx)-14.));
 c*=1.-.102*rear*(1.-edgeAA(border));
 seam+=rear*tape(border,.54);
 stitch+=rear*(seamDash(dx+dy,border+1.32)+(1.-edgeAA(border))*seamDash(dx,dy+9.78));
 float yoke=y-239.48+.214*w;
 float arc=dy+2.37-.034*dx*dx;
 float backPocket=rear*(1.-edgeAA(border+2.3));
 seam+=rear*tape(yoke,.59);
 stitch+=rear*seamDash(w,yoke-1.44)+backPocket*seamDash(dx,arc);
 float tack=entry*tape(pocket-1.32,1.12)*tape(w-35.4,.46);
 stitch+=.81*tack;
 // Rounded fly edge and belt carriers. Work in signed x so the two
 // halves of the front opening have distinct overlaps.
 float fly=front*smoothstep(230.,233.,y)*(1.-smoothstep(256.,264.,y));
 float curve=length(vec2(x,max(y-251.,0.)))-7.92;
 float top=fly*edgeAA(x)*tape(curve,.35);
 seam+=fly*tape(x+.61,.38)+.58*top;
 stitch+=fly*edgeAA(x)*seamDash(y-x,curve-1.04);
 float carrier=max(abs(w-25.1)-2.02,abs(y-224.8)-7.54);
 float loop=1.-edgeAA(carrier);
 c*=1.-.27*bell((carrier-.65)/.75);
 c=mix(c,vec3(.098,.204,.331),loop);
 stitch+=loop*seamDash(y,abs(w-25.1)-1.31);
 c=c*max(.43,1.-.36*seam-.24*flap)*grain+vec3(.37,.285,.159)*(.76*stitch);
 vec2 stud=vec2(x,y-224.66);
 float r=length(stud);
 float button=(1.-edgeAA(r-2.15))*front;
 float rivet=(1.-edgeAA(length(vec2(w-20.93,y-233.57))-.89))*front;
#ifdef WARD_TRIMS
 button=0.;rivet=0.;
#endif
 c*=1.-.53*front*bell((r-2.27)/.73);
 vec3 metal=mix(vec3(.165,.091,.042),vec3(.91,.721,.442),
   clamp(.5-.13*stud.y-.07*stud.x-.41*tape(r-1.38,.22)+.25*bell(r/.71),0.,1.));
 c=mix(c,metal,button);
 c=mix(c,vec3(.59,.305,.133),rivet);
 gloss=.113+.68*button+.49*rivet;
 rise=.27*loop+.14*welt+.18*lip-.19*seam+.088*stitch+.49*button+.24*rivet-.22*flap;
 return c;
}
float shortsLine(bool jean,float w,float z){
 float side=smoothstep(10.,46.,w),back=1.-smoothstep(-17.,1.,z);
 return jean?299.1-12.2*side+5.14*back:299.1-5.6*side+1.46*back;
}
// Opaque under-shorts. The covered waistband and the folded elastic
// use the same yarn as the body. No sporting stripes or exposed cord.
vec3 safetyPanel(vec3 p,float hem,out float rise){
 float w=abs(p.x),y=p.y;
 float course=atan(.69*p.x,p.z+.001)*38.;
 float waist=1.-edgeAA(y-229.7);
 float cuff=1.-edgeAA(hem-4.85);
 float welt=tape(hem-4.85,.32)+tape(y-229.7,.42);
 float topstitch=seamDash(course,y-228.3)+seamDash(p.x+.32*p.z,hem-1.24);
 float coverstitch=tape(hem-3.18,.121)+tape(y-221.23,.19);
 float compression=bell((hem-5.03)/.83)+bell((y-229.85)/1.31);
 float face=jersey(course+.073*y);
 float rib=1.+(.053*waist+.029*cuff)*jersey(course);
 float knit=threading(vec2(course,y))*(1.+.023*face);
 float returnSeam=tape(p.z+3.+.0965*max(0.,y-278.),.38)*smoothstep(34.,42.,w);
 float sheen=bell((w-22.)/17.)*bell((y-266.)/28.);
 vec3 c=vec3(.051,.052,.076)*(.96+.16*sheen-.26*waist-.18*cuff-.25*welt-.22*returnSeam);
 c*=1.-.088*compression+.084*coverstitch;
 rise=.078*welt+.047*topstitch+.057*returnSeam+.037*coverstitch-.056*compression;
 return c*knit*rib+.026*topstitch;
}
vec3 petalBow(vec3 c,vec2 v,inout float rise){
 v.x=abs(v.x);
 float wing=length(vec2((v.x-3.16)/2.67,(v.y+.17*v.x)/(.76+.392*v.x)));
 float tail=slash(v,vec2(.42,.27),vec2(2.65,4.65),.84);
 float knot=length(v*vec2(.75,.82));
 float mask=max(tail,1.-edgeAA(wing-1.));
 float edge=max(tape(wing-1.,.088),tape(knot-1.,.15));
 c*=1.-.32*max(bell((wing-1.)*2.72),tail);
 vec3 satin=vec3(.756,.323,.386)*(.92-.22*tail+.27*bell((v.y+.02*v.x)/.58));
 c=mix(c,satin,mask);
 c=mix(c,vec3(.989,.588,.582),1.-edgeAA(knot-1.));
 rise+=.27*mask+.21*(1.-edgeAA(knot-1.))-.13*edge;
 return c*(1.-.31*edge);
}
void shadeBottom(vec3 p,vec3 track,vec4 sectionPoint,float part,vec4 layers,
 inout vec3 color,inout float gloss,inout float rise,inout float fabric){
 if(part<2.5||track.y<187.75||track.y>347.)return;
 float y=p.y,w=abs(p.x),front=smoothstep(-1.,14.,p.z);
 if(layers.y==12.&&part==3.){
  bool nativeWaist=layers.x==0.;
  if(nativeWaist&&(track.y<193.55||(track.y<211.&&p.z>32.)))return;
  if(track.y<211.5){
   // The scanned belt shared the old, higher waist. Continue the
   // selected shirt (or the one-piece suit) down to the lower band.
   // Raw y is not continuous across this seam, so use track.y here.
   float h=track.y;
   if(layers.x==4.){
    bool suit=layers.z==9.;
    color=suit?tankCloth(vec3(p.x,h,p.z)):scanSkin(h,w,front);
    fabric=suit?1.:0.;gloss=suit?.24:0.;rise=0.;
    return;
   }
   float crease=sin(.22*p.x+.08*(h-200.));
   vec3 shirt=nativeWaist?vec3(.838,.833,.855):layers.x==2.?vec3(.931,.88,.846):vec3(.894,.808,.73);
   rise=.014*jersey(p.x+.13*p.z);
   if(layers.x==1.){
    float placket=tape(w-2.53,.23)*front;
    float bib=w-15.42-1.26*sin(h*.081);
    float pleat=(stripe(bib,.31,1.9)+tape(bib,.29))*front;
    shirt*=1.-.23*placket-.113*pleat;
    shirt+=.18*seamDash(h,w-1.67)*front;
    rise+=.084*placket+.066*pleat;
   }else if(layers.x==2.){
    float side=edgeAA(w-28.74+2.46*bell((h-190.)/16.))*min(1.,w/35.);
    shirt=mix(shirt,vec3(.576,.499,.564),.46*side);
   }
   color=shirt*threading(vec2(p.x+.314*p.z,h))*(1.-.018*crease-.13*bell((h-211.4)/1.2));
   fabric=1.;gloss=.067;
   return;
  }
  color=indigoPanel(p,track.y,rise);
  gloss=.119;fabric=1.;return;
 }
 if(layers.y==12.||layers.y==0.){
  if(part==5.&&(layers.w==14.||layers.y==12.)&&track.y<316.){
   // Fade across the anti-aliased end of the native lining too. A
   // strict cutoff at 311 leaves a broken dark thread on the thigh.
   float hem=(layers.w==14.?shortsLine(false,w,p.z):297.)-track.y;
   vec3 skin=mix(scanSkin(y,w,front),color,smoothstep(312.,316.,track.y));
   fabric=edgeAA(hem);
   color=mix(skin,safetyPanel(p,hem,rise),fabric);
   rise*=fabric;gloss=.124*fabric;
  }
  return;
 }
 if(layers.y!=13.&&layers.y!=4.)return;
 if(track.y<218.5||y<218.5||y>315.)return;
 if(layers.y==13.||layers.w==14.){
  float hem=shortsLine(layers.y==13.,w,p.z)-y;
  // Clear the base trouser block to the same skin as the neighbouring
  // rows; otherwise the original dark cuff peeks out below the new hem.
  if(hem<2.){
   color=scanSkin(y,w,smoothstep(-.73,6.,p.z))*(1.-.103*bell(hem/1.24));
   fabric=rise=gloss=0.;
   if(hem< -2.)return;
  }
  vec3 c;
  if(layers.y==13.)c=denimPanel(p,hem,front,rise,gloss);
  else{c=safetyPanel(p,hem,rise);gloss=.086;}
  fabric=edgeAA(hem);
  color=mix(color,c,fabric);rise*=fabric;gloss*=fabric;
  return;
 }
 bool suit=layers.w==4.&&layers.z==9.;
 bool lemon=layers.w==16.;
 if(!suit&&!lemon&&layers.w!=15.)return;
 float inner=1.-smoothstep(5.5,19.,w),turn=1.-smoothstep(5.,23.,abs(p.z+2.4));
 float arc=282.9-22.3*smoothstep(7.6,47.,w)+8.76*(1.-front)+inner*front*(.42+2.45*turn);
 float waist=245.4+3.4*bell(w/sqrt(430.))*front-3.1*(1.-front)*(1.-smoothstep(27.,44.,w));
 float leg=arc-6.25*smoothstep(9.,42.,w)-5.5*(1.-front)*smoothstep(31.,46.,w);
 if(lemon){
  float curve=smoothstep(12.,31.,w)*(1.-smoothstep(31.,43.,w))*front;
  waist+=1.44*smoothstep(13.,43.,w)+.84*curve;
  leg-=(.72+1.33*front)*smoothstep(12.,37.,w)+3.15*curve;
 }
 float inside=(1.-smoothstep(5.,15.,w))*smoothstep(-24.,-11.,p.z)*(1.-smoothstep(6.,18.,p.z));
 leg-=inside*max(0.,leg-${briefReturn});
 float d=suit?arc-y:min(y-waist,leg-y);
 if(d< -3.)return;
 float line=suit?tape(d-1.32,1.17):tape(d-.93,.78);
 float thread=seamDash(p.x+.57*p.z,d-(suit?2.94:2.08));
 vec3 c;
 rise=.106*line+.052*thread;
 if(suit){
  c=mix(tankCloth(p),vec3(.12,.159,.271),.87*line+.33*thread);
  gloss=.24;
 }else if(lemon){
  float band=y-waist;
  c=swimPanel(vec2(p.x+.34*p.z,y),d,band,rise,gloss);
#ifndef WARD_TRIMS
  float slide=tape(max(abs(w+.69*band-27.)-1.62,abs(band-2.26)-1.08),.38)*front;
  c*=1.-.084*slide;
  rise+=.19*slide;gloss+=.096*slide;
#endif
 }else{
  float trim=tape(d-2.78-.31*cos(p.x*2.27+p.z),.15);
  c=vec3(.916,.597,.632)*threading(p.xy)*(.99-.08*bell((d-2.03)/1.74));
  c=mix(c,vec3(.796,.393,.471),.75*line+.47*trim);
  c+=vec3(.063,.085,.078)*(thread+.46*tape(d-1.45,.37));
#ifndef WARD_TRIMS
  if(front>.5&&w<7.&&abs(y-252.7)<7.)c=petalBow(c,vec2(p.x,y-252.7),rise);
#else
  c*=1.-front*.165*bell((y-253.26)/2.27)*bell(p.x/5.42);
#endif
  gloss=.195;

 }
 fabric=edgeAA(d);
 color=mix(color*(1.-.21*bell((d+.34)/1.28)),c,fabric);
 rise*=fabric;gloss*=fabric;
}
`
