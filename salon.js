// The four material zones are ordered from the character's right to
// left when seen from the front. Keys, not the position of a button,
// travel with a save. The old scan stays the default for every zone.
const coiffureLibrary={
 fringe:[['scan','原生碎发'],['air','空气刘海'],['line','齐切刘海'],['curtain','八字刘海'],['sweep','偏分斜刘海'],['petal','弧形短刘海'],['off','露额']],
 temple:[['scan','原生鬓发'],['hime','姬发切'],['veil','垂肩直发'],['curl','螺旋卷'],['plait','细编发'],['wisp','龙须卷'],['off','收起']],
 nape:[['scan','原生短发'],['crop','耳下短发'],['straight','长直发'],['wave','水波长卷'],['pony','高马尾'],['twins','双马尾'],['chignon','双丸子'],['weave','双麻花辫'],['off','收起']]
}
const coiffureZones=['fringe','temple','temple','nape']
const irisTextures=[['scan','原生'],['silk','放射'],['crystal','晶环'],['tide','潮汐'],['nebula','星尘']]
const pupilShapes=[['scan','原生'],['disc','圆瞳'],['slit','猫瞳'],['drop','椭圆'],['shine','十字星'],['star','星形'],['heart','爱心'],['diamond','菱形'],['ring','空心环']]
const dyeList=['','#252132','#3f3542','#704535','#ae7352','#e5b779','#fff1d3','#ebe4ef','#aba8c9','#c585a4','#eb8d92','#9c303f','#845ba4','#405789','#5082ad','#4e9e9a','#7b9565','#f5a35e']
// Base, peak and tail heights are measured on the exposed forehead.
const browShapes=[
 ['scan','原生',54.81,52.66,51.52,.61,6.12,16.1,.84,.31],
 ['soft','柔弧',54.25,51.7,53.06,.63,5.76,16.47,.95,.97],
 ['straight','平眉',53.92,53.37,54.14,.63,5.27,16.41,1.08,.86],
 ['blade','剑眉',55.36,52.29,49.21,.74,5.3,18.25,1.04,.12],
 ['willow','柳叶',54.34,50.59,52.3,.55,5.35,17.55,.68,.94],
 ['arch','挑眉',54.81,49.72,52.99,.69,5.53,17.7,.96,.16],
 ['down','八字',51.58,52.83,55.54,.61,5.29,15.65,.93,.29],
 ['short','短眉',53.71,52.57,53.69,.53,6.46,10.83,1.34,.94],
 ['wild','野生',54.36,51.99,52.48,.71,5.03,17.66,1.42,.91],
 ['off','隐去',54,53,53,.58,5,16,0,0]
]
const browColors=['','#211a24','#44313d','#614451','#764338','#a6734e','#dba06b','#e3c88d','#efdfd7','#d4cbd6','#957e9b','#72617b','#636270','#344368','#885d78','#ac4555','#904739','#41756d']
const irisList=['','#362940','#7b493b','#a26d3b','#da9533','#ffce60','#c1607e','#a22b46','#f088a1','#9d66cc','#5c54c0','#3a78c0','#6cb8f1','#37b4bc','#4c9d70','#a4b95b','#9c9eae','#e3effe']
const salonKey=(list,key)=>list.find(o=>o[0]===key)?.[0]||list[0][0]
function salonLook(data){
 const color=c=>typeof c==='string'&&/^#[a-f0-9]{6}$/i.test(c)?c.toLowerCase():''
 const num=(x,lo,hi,base)=>Number.isFinite(x)?Math.round(Math.max(lo,Math.min(hi,x))):base
 return {
  hair:coiffureZones.map((group,i)=>{
   const p=data?.hair?.[i]
   return {cut:salonKey(coiffureLibrary[group],p?.cut),dye:color(p?.dye),tip:color(p?.tip),
    length:num(p?.length,65,135,100),volume:num(p?.volume,70,130,100),flow:num(p?.flow,-100,100,0)}
  }),
  brows:[0,1].map(i=>{
   const p=data?.brows?.[i]
   return {shape:salonKey(browShapes,p?.shape),tint:color(p?.tint),match:p?.match===true,
    length:num(p?.length,62,130,100),width:num(p?.width,40,175,100),density:num(p?.density,15,130,100),
    rise:num(p?.rise,-100,100,0),spread:num(p?.spread,-100,100,0),head:num(p?.head,-100,100,0),
    peak:num(p?.peak,-100,100,0),arch:num(p?.arch,-100,100,0),tail:num(p?.tail,-100,100,0)}
  }),
  ears:[0,1].map(i=>{
   const p=data?.ears?.[i]
   return {size:num(p?.size,82,116,100),height:num(p?.height,-100,100,0),angle:num(p?.angle,-100,100,0),
    depth:num(p?.depth,-100,100,0),lobe:num(p?.lobe,50,145,100)}
  }),
  eyes:[0,1].map(i=>{
   const p=data?.eyes?.[i]
   return {tint:color(p?.tint),pupil:color(p?.pupil),shape:salonKey(pupilShapes,p?.shape),texture:salonKey(irisTextures,p?.texture),
    size:num(p?.size,50,150,100),radius:num(p?.radius,80,118,100)}
  })
 }
}
function readSalon(){
 s.visage=salonLook(s.visage)
 s.styleBook=Array.isArray(s.styleBook)?s.styleBook.slice(0,6).map(v=>v?salonLook(v):null):[]
}
function combToken(hair){
 return hair.map(p=>[p.cut,p.length,p.volume,p.flow].join(':')).join('/')
}
function makeDyes(T){
 const v=n=>Array.from({length:n},()=>new T.Vector4())
 const fibre={openFringe:{value:0},hasDye:{value:0},dyeRoot:{value:v(4)},dyeEnd:{value:v(4)}}
 const pigment={browCurve:{value:v(2)},browBand:{value:v(2)},browTone:{value:v(2)}}
 const iris={eyeTint:{value:v(2)},pupilTint:{value:v(2)},irisSpec:{value:v(2)}}
 const c=new T.Color()
 let last,signature='',version=0,cutVersion=0,colour=false
 function apply(tone,to){
  if(!tone)to.set(0,0,0,0)
  else{c.set(tone);to.set(c.r,c.g,c.b,1)}
 }
 function refresh(){
  const data=s.visage
  if(data===last&&version)return false
  last=data
  const look=data||salonLook(),{hair,eyes,brows}=look
  colour=false
  hair.forEach((p,i)=>{
   apply(p.dye,fibre.dyeRoot.value[i]);apply(p.tip,fibre.dyeEnd.value[i])
   if(p.dye||p.tip)colour=true
  })
  fibre.hasDye.value=+colour
  fibre.openFringe.value=+hair.some(p=>p.cut!=='scan'||p.length!==100||p.volume!==100||p.flow!==0)
  eyes.forEach((p,i)=>{
   apply(p.tint,iris.eyeTint.value[i]);apply(p.pupil,iris.pupilTint.value[i])
   iris.irisSpec.value[i].set(pupilShapes.findIndex(([k])=>k===p.shape),
    irisTextures.findIndex(([k])=>k===p.texture),p.size*.01,p.radius*.01)
  })
  brows.forEach((p,i)=>{
   const f=browProfile(p)
   pigment.browBand.value[i].set(f.x,1/f.len,f.w,f.density)
   pigment.browCurve.value[i].set(f.h,f.top,f.tail,f.k)
   c.set(chosenBrow(look,i))
   pigment.browTone.value[i].set(c.r,c.g,c.b,f.soft)
  })
  const key=combToken(hair)
  if(signature!==key){cutVersion++;signature=key}
  version++
  return true
 }
 refresh()
 return {fibre,iris,pigment,refresh,get version(){return version},get cutVersion(){return cutVersion},get colour(){return colour}}
}


// Dyes operate in linear light. Tone is modulated by the scan's painted
// grooves and the comb's strand values, never by a screen-space overlay.
const fibreDyeGLSL=`
uniform vec4 dyeRoot[4],dyeEnd[4];
uniform float hasDye;
vec3 fibreBase(vec3 sampleCol,float along,vec4 root,vec4 endTone){
 float value=dot(sampleCol,vec3(.254,.599,.147));
 float shade=clamp(value*2.25,.054,1.67);
 vec3 base=mix(sampleCol,root.rgb*shade,root.a);
 return mix(base,endTone.rgb*shade,endTone.a*smoothstep(.29,.985,along));
}
vec3 dyeScan(vec3 p,vec3 col){
 if(hasDye<.5)return col;
 float a=abs(atan(p.x-.46,p.z-1.6+.00001));
 float mid=smoothstep(.57,.88,a),rear=smoothstep(1.62,1.95,a);
 float fall=clamp(p.y/mix(66.,94.,mid),0.,1.);
 vec4 d=p.x<.46?dyeRoot[1]:dyeRoot[2];
 vec4 e=p.x<.46?dyeEnd[1]:dyeEnd[2];
 vec3 sides=fibreBase(col,fall,d,e);
 vec3 bangs=fibreBase(col,fall,dyeRoot[0],dyeEnd[0]);
 vec3 nape=fibreBase(col,fall,dyeRoot[3],dyeEnd[3]);
 return mix(col,mix(mix(bangs,sides,mid),nape,rear),smoothstep(1.,6.,length(p.xz-vec2(.46,1.6))))+
  (fibreBase(col,0.,dyeRoot[0],dyeEnd[0])-col)*(1.-smoothstep(1.,6.,length(p.xz-vec2(.46,1.6))));
}
`

// Both the globe and the lid opening sample the same rotating coordinates.
// Distances are in iris radii. Analytic coverage keeps thin rings intact at
// the eye close-up scale without flicker in the small portrait.
const customIrisGLSL=`
uniform vec4 eyeTint[2],pupilTint[2],irisSpec[2];
float pupilSdf(vec2 q,float type){
 float r=length(q);
 if(type<1.5)return r-1.;
 if(type<2.5)return length(vec2(abs(q.x)*1.74+.47,q.y*.62))-1.;
 if(type<3.5)return length(q*vec2(1.39,.83))-1.;
 if(type<4.5)return pow(sqrt(abs(q.x)) + sqrt(abs(q.y)*.81),2.)-1.42;
 if(type<5.5){
  float stepA=1.2566370614;
  float ang=abs(mod(atan(q.x,-q.y+.00001)+stepA*.5,stepA)-stepA*.5);
  vec2 arm=vec2(cos(ang),sin(ang))*r;
  vec2 line=vec2(-.747,.333);
  vec2 rel=arm-vec2(1.34,0.);
  return (rel.x*line.y-rel.y*line.x)*1.9;
 }
 if(type<6.5){
  // Two round lobes and tangent flanks. Measure distances in a
  // unit square, with the bottom point on its centreline.
  q=vec2(abs(q.x)*.445,.454-.452*q.y);
  if(q.x+q.y>1.)return (length(q-vec2(.25,.75))-.35355339)*2.24;
  vec2 t=q-.5*max(0.,q.x+q.y);
  vec2 arc=q-vec2(0.,1.);
  return 2.24*sqrt(min(dot(t,t),dot(arc,arc)))*sign(q.x-q.y);
 }
 if(type<7.5)return abs(q.x)*1.13+abs(q.y)*.79-1.;
 return abs(r-.81)-.204;
}
vec3 styledIris(vec3 original,vec2 q,float d,float a,vec4 spec,vec4 tint,vec4 pupil){
 if(spec.x<.5&&spec.y<.5&&tint.a<.5&&pupil.a<.5&&abs(spec.z-1.)<.001)return original;
 vec3 hue=mix(vec3(.5,.118,.175),tint.rgb,tint.a);
 float luma=dot(original,vec3(.299,.587,.114));
 float radial=1.-smoothstep(.71,1.,d);
 float gate=smoothstep(-.78,.91,q.y);
 float spokes=a*34.+sin(a*12.+d*2.7)*1.17;
 float detail=1.-smoothstep(.26,3.3,fwidth(spokes));
 float rays=(sin(spokes+.8*cos(d*8.))*.65+sin(spokes*1.99+4.*d)*.35)*detail;
 vec3 dye=hue*clamp(luma*3.37,.03,1.72)+vec3(.84,.87,.96)*max(0.,luma-.23)*.7;
 vec3 c=mix(original,dye,tint.a);
 if(spec.y>.5){
  float power=.43+.66*gate+radial*.28;
  vec3 glass=mix(hue*power,(sqrt(hue)*.68+vec3(.15,.18,.21))*power,gate*.48);
  float w=max(.009,fwidth(d)*.76);
  if(spec.y<1.5){
   glass*=1.+.31*rays+.13*sin(a*18.+d*3.1)*(1.-smoothstep(.31,2.66,fwidth(a)*18.));
   glass+=sqrt(hue)*.21*exp(-80.*(d-.53)*(d-.53));
  }else if(spec.y<2.5){
   float rim=abs(d-.623+.017*rays);
   glass=glass*(.57+.46*smoothstep(.43,.71,d))+
    (.24+.22*gate)*sqrt(hue)*(1.-smoothstep(.021,.037+w,rim));
   glass+=gate*.25*sqrt(hue)*smoothstep(.78,.95,d);
  }else if(spec.y<3.5){
   float f=smoothstep(-.41,.36,q.y+.098*sin(6.*q.x+.57));
   glass=mix(hue*.46,mix(vec3(.14,.76,.89),sqrt(hue),.59),f)*power;
   glass+=.26*vec3(.65,.95,1.)*exp(-110.*pow(abs(q.y+.06*sin(q.x*6.)-.31),2.));
  }else{
   vec2 tile=q*7.;
   vec2 cell=floor(tile);
   float seed=fract(sin(dot(cell,vec2(12.74,59.22)))*4278.08);
   float k=length(fract(tile)-.22-.53*vec2(seed,fract(3.17*seed)));
   float pts=smoothstep(.63,.78,seed)*(1.-smoothstep(.029,.124+w*2.,k));
   glass=mix(hue*.53,sqrt(hue.brg)*.72,gate*gate);
   glass+=vec3(.79,.87,.89)*pts*radial;
   glass+=vec3(.201,.103,.193)*exp(-38.*pow(abs(q.x*.55+q.y-.18),2.));
  }
  c=glass*clamp(.49*gate+.26+1.58*luma,.053,1.22)*(.85+.15*radial);
  c*=1.+.052*rays;
 }
 if(spec.x>.5||pupil.a>.5||abs(spec.z-1.)>.001){
  vec2 at=q/vec2(.337,.299)/spec.z;
  float dst=pupilSdf(at,spec.x);
  float w=clamp(fwidth(dst)*.61,.014,.32);
  vec3 ink=mix(vec3(.009,.006,.017)+hue*.048,pupil.rgb,pupil.a);
  vec3 inner=ink*(.61+.52*gate);
  c=mix(c,inner,1.-smoothstep(-w,w,dst));
  c+=sqrt(hue)*.092*exp(-26.*pow(abs(dst-.15),2.))*(1.-smoothstep(.1,.43,w));
 }
 vec3 limb=mix(vec3(.016,.009,.022),hue*.16,.72);
 return mix(c,limb,.87*smoothstep(.847,1.008,d));
}
`

// One profile supplies the shader, hair roots and wardrobe silhouettes.
// The curve stays within the forehead at extremes of combined length,
// tail lift and spacing. It is evaluated on moving skin, never on screen.
function browProfile(p){
 const [,,a,b,c,t,start,len,w,soft]=browShapes.find(([key])=>key===p.shape)
 const bound=(x,min,max)=>Math.max(min,Math.min(max,x))
 const up=(y,value)=>bound(y-p.rise*.039-value*.025,44,56.15)
 const x=start+p.spread*.028,width=w*.01*p.width
 return {x,len:Math.min(len*.01*p.length,24.94-x),w:width,density:p.density*.01,
  h:up(a,p.head),top:up(b,p.peak),tail:up(c,p.tail),k:bound(t+.0023*p.arch,.26,.87),soft}
}
function browLine(f,t){
 const i=t<f.k,u=i?t/f.k:(t-f.k)/(1-f.k)
 const v=u+f.soft*u*(1-u)*(2*u-1)
 return i?f.h+(f.top-f.h)*v:f.top+(f.tail-f.top)*v
}
const browBreadth=(f,t)=>f.w*(.773+.373*Math.sin(Math.PI*t))*(.47+.53*footSoft(0,.13,t))*(1-footSoft(.6,1.036,t))
function chosenBrow(data,i){
 const b=data.brows[i]
 return b.match?(data.hair[0].dye||data.hair[1+i].dye||data.hair[3].dye||'#8d7d91'):(b.tint||'#563442')
}
const browGLSL=`
uniform vec4 browCurve[2],browBand[2],browTone[2];
vec3 tintBrow(vec3 col,vec3 p,float aa){
 int id=p.x<.46?0:1;
 vec4 f=browCurve[id],band=browBand[id],tone=browTone[id];
 if(band.z<.001)return col;
 float x=abs(p.x-.46)-band.x,t=clamp(x*band.y,0.,1.);
 float u=t<f.w?t/f.w:(t-f.w)/(1.-f.w);
 float v=u+tone.w*u*(1.-u)*(2.*u-1.);
 float h=t<f.w?mix(f.x,f.y,v):mix(f.y,f.z,v);
 float halfW=band.z*(.773+.373*sin(t*3.14159265))*(.47+.53*smoothstep(0.,.13,t))*(1.-smoothstep(.6,1.036,t));
 float y=p.y-h;
 float d=length(vec2(x-t/band.y,y))-halfW;
 float edge=aa+.092;
 float dense=band.w*(.62+.23*smoothstep(.01,.32,t))*(1.-.19*smoothstep(.69,.96,t));
 float alpha=(1.-smoothstep(-edge,edge,d))*min(.971,dense);
 return mix(col,tone.rgb,alpha);
}
`

// Follicles live on skin triangles. Rebind only when the player changes
// the profile. Lids, expressions, a pinch and head rotation then move
// every root using its original material coordinates.
function makeBrowGroom(T,parent,scan,locks,pos,norm,dyes){
 const {src:P,tris}=scan
 const bins=Array.from({length:30*12},()=>[])
 function cell(x,y){return Math.max(0,Math.min(29,Math.floor((x+30)*.5)))+30*Math.max(0,Math.min(11,Math.floor((y-38)*.5)))}
 for(let j=0;j<tris.length;j+=3){
  const ia=tris[j],ib=tris[j+1],ic=tris[j+2]
  const a=ia*8,b=ib*8,c=ic*8
  if(P[a+1]<33||P[a+1]>66||P[a+2]<8||locks.field[ia]>=0||locks.field[ib]>=0||locks.field[ic]>=0)continue
  const x=P[a],y=P[a+1],dx=P[b]-x,dy=P[b+1]-y,sx=P[c]-x,sy=P[c+1]-y
  const den=dx*sy-sx*dy
  if(Math.abs(den)<1e-7)continue
  const row={x,y,a:ia*3,b:ib*3,c:ic*3,z:P[a+2],zb:P[b+2],zc:P[c+2],dx:dx/den,dy:dy/den,sx:sx/den,sy:sy/den}
  const lo=cell(Math.min(x,P[b],P[c]),Math.min(y,P[b+1],P[c+1]))
  const hi=cell(Math.max(x,P[b],P[c]),Math.max(y,P[b+1],P[c+1]))
  for(let i=lo%30;i<=hi%30;i++)for(let k=lo-lo%30;k<=hi-hi%30;k+=30)bins[k+i].push(row)
 }
 const per=109,steps=5,total=2*per*steps*2
 const g=new T.BufferGeometry(),index=[],roots=new Uint32Array(total*3),bind=new Float32Array(total*3)
 const points=new T.BufferAttribute(new Float32Array(3*total),3).setUsage(T.DynamicDrawUsage)
 const normals=new T.BufferAttribute(new Float32Array(3*total),3).setUsage(T.DynamicDrawUsage)
 const color=new T.BufferAttribute(new Float32Array(4*total),4)
 for(let i=0;i<total;i+=2*steps)for(let j=i;j<i+2*(steps-1);j+=2)
  index.push(j,j+1,j+2,j+2,j+1,j+3)
 g.setIndex(index)
 g.setAttribute('position',points);g.setAttribute('normal',normals);g.setAttribute('color',color)
 const mat=new T.MeshPhongMaterial({vertexColors:true,transparent:true,depthWrite:false,
  side:T.DoubleSide,shininess:12,specular:0x0c070a,forceSinglePass:true})
 const mesh=new T.Mesh(g,mat)
 mesh.name='眉毛 · 生长方向与眉梢';mesh.frustumCulled=false;mesh.raycast=()=>{};mesh.userData.binding=true
 mesh.receiveShadow=true
 // Keep the strand normal radial on both sides of each tiny ribbon.
 mat.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',
   '#include <normal_fragment_begin>\n if(!gl_FrontFacing)normal=-normal;')
 }
 parent.add(mesh)
 let previous=-1,token='',count=0
 function anchor(i,x,y,lift){
  let z=15,r=null,v=0,w=0
  for(const f of bins[cell(x,y)]){
   const u=(x-f.x)*f.sy-(y-f.y)*f.sx,b=(y-f.y)*f.dx-(x-f.x)*f.dy
   if(u<-.0001||b<-.0001||u+b>1.0001)continue
   const height=f.z+u*(f.zb-f.z)+b*(f.zc-f.z)
   if(height>z){r=f;z=height;v=u;w=b}
  }
  if(!r)return false
  const j=i*3
  roots[j]=r.a;roots[j+1]=r.b;roots[j+2]=r.c
  bind[j]=v;bind[j+1]=w;bind[j+2]=lift
  return true
 }
 function plant(data){
  let seed=1362837
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  count=0
  for(let side=0;side<2;side++){
   const d=side?1:-1,f=browProfile(data.brows[side]),tone=dyes.pigment.browTone.value[side]
   if(!f.w)continue
   for(let h=0;h<per;h++){
    const t=(h+rand())/per,from=2*rand()-1,forward=footSoft(0,.48,t)
    const lane=(1-forward)*(.49+.76*from)+forward*from
    const span=Math.min(1.002-t,(1.53+rand()*2.56)*(.39+.61*forward)/f.len)
    const slope=(.2+.61*rand())*(1-forward)-forward*from*.31
    const dest=forward*from*.43-slope-.14*(1-forward)
    const fade=(.45+.34*rand())*Math.min(1,f.density),shade=.44+.63*rand()
    const radius=(.024+.041*rand())*Math.sqrt(f.w)
    const first=count,low=rand()*.028+.023
    for(let j=0;j<steps;j++){
     const u=j/(steps-1),s=t+u*span,mid=browLine(f,s),size=browBreadth(f,s)
     const bend=lane+(dest-lane)*u*(2-u)-.18*Math.sin(u*3.14159)+from*.26*u
     const width=radius*(1.03-u*u)*(.66+.34*forward)
     const rise=low+.082*Math.sin(u*3.14159)
     const w=s<.22?.57*(1-forward):0
     for(let a=-1;a<=1;a+=2){
      const offset=width*a
      if(!anchor(count,.46+d*(f.x+s*f.len+w*offset),mid+size*bend+offset,rise))break
      color.setXYZW(count++,tone.x*shade,tone.y*shade,tone.z*shade,fade*(1-.71*u*u))
     }
    }
    if(count-first!==2*steps)count=first
   }
  }
  g.setDrawRange(0,count/(steps*2)*(steps-1)*6);color.needsUpdate=true
 }
 function pose(hide){
  if(previous!==dyes.version){
   const data=s.visage||salonLook()
   previous=dyes.version
   const key=JSON.stringify(data.brows)+chosenBrow(data,0)+chosenBrow(data,1)
   if(key!==token){plant(data);token=key}
  }
  mesh.visible=!hide&&count>0
  if(!mesh.visible)return
  const v=points.array,n=normals.array,l=count*3
  for(let i=0;i<l;i+=3){
   const a=roots[i],b=roots[i+1],c=roots[i+2]
   const wb=bind[i],wc=bind[i+1],wa=1-wb-wc,lift=bind[i+2]
   for(let k=0;k<3;k++){
    const f=wa*norm[a+k]+wb*norm[b+k]+wc*norm[c+k]
    n[i+k]=f;v[i+k]=wa*pos[a+k]+wb*pos[b+k]+wc*pos[c+k]+lift*f
   }
  }
  points.needsUpdate=normals.needsUpdate=true
 }
 return {pose,mesh,roots,bind,get count(){return count}}
}
