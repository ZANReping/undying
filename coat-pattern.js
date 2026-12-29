// A garment is a set of stitched panels, in material coordinates.
// The light simulation cage drives both the smooth fabric and the actual
// trim geometry. Nothing is parented to a particular finger or bone.
function makeCoatTextile(T,style){
 const n=256,rgba=new Uint8Array(n*n*4)
 let seed=309517
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const f=x%16/16,k=(y*n+x)*4
  let v
  if(style==='knit'){
   const cross=Math.cos(2*Math.PI*(y/16+Math.abs(f-.5)*1.25))
   v=229-15*Math.cos(2*Math.PI*f)+cross*11+(rand()-.5)*15
  }else if(style==='bear'){
   const q=Math.sin(.49*x+2*Math.cos(.295*y))+Math.cos(.491*y+1.9*Math.sin(.396*x))
   v=222+q*6+rand()*32-14
  }else v=239+((x^y)&1)*4+Math.sin(Math.PI*x*.125)*2+rand()*7
  rgba[k]=rgba[k+1]=rgba[k+2]=Math.min(255,Math.round(v));rgba[k+3]=255
 }
 const map=new T.DataTexture(rgba,n,n,T.RGBAFormat)
 map.wrapS=map.wrapT=T.RepeatWrapping
 map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter
 map.generateMipmaps=true;map.needsUpdate=true
 return map
}
// Palette changes only touch the colour buffer. Nothing resets the
// drape, recreates a textile map or recalculates the panel stencil.
function coatDye(T,mesh,thread){
 return function dye(config){
  const {style,tone}=config
  const [,base,edge,accent,patch]=coatRack[style].tones[tone].map((s,i)=>i?new T.Color(s):s)
  const needle=edge.clone().lerp(new T.Color(0xfff9f4),.35)
  const crease=base.clone().multiplyScalar(.73)
  const shade=edge.clone().multiplyScalar(.65),pearl=new T.Color(0xfff6ec),glint=new T.Color(0xffdb96)
  const dark=new T.Color(0x49333c)
  const colors=[base,edge,accent,patch,needle,crease,shade,pearl,glint,dark]
  const attr=mesh.geometry.attributes.color,dst=attr.array
  for(let i=0,k=0;i<thread.length;i++){
   const c=colors[thread[i]]
   dst[k++]=c.r;dst[k++]=c.g;dst[k++]=c.b
  }
  attr.needsUpdate=true
  mesh.name=coatLabel(config)
 }
}
// Subdivide once along each of the twelve material ribs. A dense
// sleeve vertex then needs only four lateral weights. Compressed
// crests turn along the arm before the cloth tucks back underneath.
// The axial and radial tangents are derived from the same live seam.
function coatPleats(panels){
 const start=panels.grid.length,{arms}=panels
 const rows=arms[0].h*4+1,width=arms[0].w,per=rows*width
 const head=start+2*per
 const blend=[0,.25,.5,.75].map(t=>{
  const a=t*t,b=a*t
  return [.5*(2*a-t-b),1+1.5*b-2.5*a,.5*(t+4*a-3*b),.5*(b-a)]
 })
 const at=(p,i,j)=>start+(p.part-1)*per+width*j+(i+width)%width
 function update(src,cage){
  for(const p of arms)for(let j=0;j<p.h;j++){
   const turn=j>=3&&j<=14&&p.rolled>0
   const axis=p.rings[j].tangent
   for(let i=0;i<width;i++){
    const l=7*p.at(i,j-1),a=7*p.at(i,j),b=a+7*width,r=7*p.at(i,j+2)
    let target=7*at(p,i,j*4)
    for(let h=0;h<7;h++)src[target+h]=src[a+h]
    const dx=src[b]-src[a],dy=src[b+1]-src[a+1],dz=src[b+2]-src[a+2]
    const span=axis.x*dx+axis.y*dy+axis.z*dz
    const load=turn?Math.min(cage[a/7].packed,cage[b/7].packed)*footSoft(9.2,3.4,span):0
    for(let q=1;q<=3;q++){
     target+=width*7
     const c=blend[q]
     for(let k=0;k<7;k++)src[target+k]=src[l+k]*c[0]+src[a+k]*c[1]+src[b+k]*c[2]+src[r+k]*c[3]
     if(!load)continue
     const t=(j&1?4-q:q)*.25
     const radial=t===.25?.028:t===.5?.284:.813
     const lateral=1-(1-t)**3
     const d=j&1?1-radial:radial
     const y=(j&1?-1:1)*(lateral-radial)*span*.92
     src[target]=lerp(src[target],src[a]+dx*d+axis.x*y,load)
     src[target+1]=lerp(src[target+1],src[a+1]+dy*d+axis.y*y,load)
     src[target+2]=lerp(src[target+2],src[a+2]+dz*d+axis.z*y,load)
    }
    if(j===p.h-1)for(let k=0;k<7;k++)src[target+width*7+k]=src[b+k]
   }
  }
 }
 return {head,at,update}
}
// Build a small moving frame at each sewn attachment, in the same
// coordinate system as the simulation grid. Four virtual stencil entries
// carry a solid slider or a tied bow through both the JS and Wasm paths.
function coatMounts(T,cage,pleats){
 const V=T.Vector3,nodes=[],mounts=[]
 const x=new V(),y=new V(),z=new V(),side=new V(),tmp=new V(),radial=new V(),center=new V(),pivot=new V()
 function make(panel,u,v,zip=false){
  const at=pleats.head+nodes.length
  for(let i=0;i<4;i++){
   const a=new V()
   a.axis=new V();a.taut=a.drawn=0
   nodes.push(a)
  }
  const m={panel,u,v,zip,at,point:new V(),normal:new V()}
  mounts.push(m)
  return m
 }
 function update(g){
  for(const m of mounts){
   const p=m.panel,h=p.h
   const v=m.zip?zipStation(cage.open):m.v
   const t=v*h,j=Math.min(h-1,Math.floor(t)),l=t-j
   const roll=m.zip?0:footSoft(.05,.83,p.rolled||0)
   const u=m.u+(m.zip?0:Math.sign(m.u)*(v<.7?-.061:.017)*roll)
   const f=u*p.w,i=Math.floor(f),k=f-i
   const a=g[p.at(i,j)],b=g[p.at(i,j+1)]
   const c=g[p.at(i+1,j)],d=g[p.at(i+1,j+1)]
   pivot.lerpVectors(a,b,l).lerp(tmp.lerpVectors(c,d,l),k)
   y.subVectors(b,a).lerp(tmp.subVectors(d,c),k)
   x.subVectors(pivot,side.lerpVectors(g[p.at(i-1,j)],g[p.at(i-1,j+1)],l))
   if(!m.zip){
    x.lerp(tmp.lerpVectors(c,d,l).sub(pivot),.38)
    if(roll){
     // Follow the axis of the whole fold instead of folding the knot
     // through the trough when its two seam rows touch.
     center.set(0,0,0);side.set(0,0,0)
     for(let q=0;q<p.w;q++){
      center.add(g[p.at(q,j)]);side.add(g[p.at(q,j+1)])
     }
     center.multiplyScalar(1/p.w);side.multiplyScalar(1/p.w)
     y.normalize().lerp(tmp.lerpVectors(p.rings[j].tangent,p.rings[j+1].tangent,l).normalize(),roll).normalize()
     radial.subVectors(pivot,center.lerp(side,l)).normalize()
     radial.lerp(tmp.lerpVectors(a.outward,c.outward,k),.77*roll)
     x.lerp(tmp.crossVectors(y,radial).normalize().multiplyScalar(x.length()),roll)
    }
   }
   y.normalize()
   z.crossVectors(x,y)
   if(z.lengthSq()<1e-9)z.copy(a.axis)
   if(z.lengthSq()<1e-9)z.set(0,0,1)
   z.normalize()
   x.crossVectors(y,z)
   if(x.lengthSq()<1e-8)x.set(Math.abs(z.x)<.6?1:0,Math.abs(z.x)<.6?0:1,0)
   x.normalize()
   y.crossVectors(z,x).normalize()
   if(m.zip){
    // Ride the left tape after it separates. The pull tab is tangible
    // and follows the same track, including when the coat lies loose.
    pivot.addScaledVector(x,-.53).addScaledVector(z,4.08)
    m.point.copy(pivot).addScaledVector(y,1.55).addScaledVector(z,2.04)
    m.tip.copy(pivot).addScaledVector(y,8.75).addScaledVector(z,2.38)
    m.normal.copy(z)
   }else{
    let reach=0
    for(let q=j-2;q<=j+3;q++){
     const A=g[p.at(i,q)],B=g[p.at(i+1,q)]
     const dist=tmp.lerpVectors(A,B,k).sub(pivot).dot(z)
     reach=Math.max(reach,dist,roll*tmp.subVectors(A,pivot).dot(z),roll*tmp.subVectors(B,pivot).dot(z))
    }
    pivot.addScaledVector(z,1.59+.82*roll+Math.min(16,reach))
    x.multiplyScalar(1-.075*roll);y.multiplyScalar(1-.39*roll)
   }
   const s=m.at-pleats.head
   nodes[s].copy(pivot)
   nodes[s+1].copy(pivot).addScaledVector(x,16)
   nodes[s+2].copy(pivot).addScaledVector(y,16)
   nodes[s+3].copy(pivot).addScaledVector(z,16)
  }
 }
 return {make,update,nodes,pleats}
}


function cutCoat(T,config,panels,work){
 const {style}=config,knit=style==='knit',fur=style==='bear',sport=style==='shell'
 const base=0,edge=1,accent=2,patch=3,needle=4,crease=5,shade=6,pearl=7,glint=8,dark=9
 const {front,arms,cap}=panels
 const thread=[],uv=[],offset=[],tri=[],index=[],weight=[],influence=[],relief=[]
 const {sin,cos,PI}=Math,tau=2*PI
 const bs=(a,t)=>{const t2=t*t,t3=t2*t
  a[0]=t2-.5*(t+t3);a[1]=1+1.5*t3-2.5*t2;a[2]=.5*t+2*t2-1.5*t3;a[3]=.5*(t3-t2)}
 const a=[],b=[]
 // Precompute the bicubic subdivision stencil once per cut. The
 // repeated seam vertices share their node indices, including folds.
 const pleats=coatPleats(panels),mounts=coatMounts(T,panels,pleats)
 let anchor=null,zip=null
 function local(m,x,y,z,ink,u,v){
  index.push(m.at,m.at+1,m.at+2,m.at+3)
  weight.push(1-(x+y+z)/16,x/16,y/16,z/16)
  influence.push(4);thread.push(ink);uv.push(u,v)
  offset.push(0);relief.push(0)
 }
 function vertex(p,u,v,h,ink,scale){
  if(anchor){
   local(anchor,(u-anchor.u)*126,(v-anchor.v)*149,h-anchor.lift,ink,u*scale,v*scale)
   return
  }
  const x=p.wrap?u*p.w:clamp(u,0,1)*p.w,y=clamp(v,0,1)*p.h
  const ix=Math.floor(x),iy=Math.floor(y)
  bs(a,x-ix);bs(b,y-iy)
  if(p===front&&u>1){a[0]=-(u-1)*p.w;a[1]=1-a[0];a[2]=a[3]=0}
  const start=index.length
  if(p.part===1||p.part===2){
   const f=y*4,j=Math.floor(f),v=f-j
   for(let k=0;k<=(v>0?1:0);k++)for(let i=0;i<4;i++)if(a[i]){
    index.push(pleats.at(p,ix+i-1,j+k))
    weight.push(a[i]*(k?v:1-v))
   }
  }else for(let j=0;j<4;j++)if(b[j])for(let i=0;i<4;i++)if(a[i]){
   index.push(p.at(ix+i-1,iy+j-1))
   weight.push(a[i]*b[j])
  }
  influence.push(index.length-start)
  thread.push(ink)
  const stretch=p===front?1:p===cap?.91:.49
  uv.push(u*stretch*scale,v*(p===cap?.6:1)*scale*.79)
  offset.push(h)
  relief.push(wrinkle(p,u,v))
 }
 // Carry coarse folds separately from the yarn, trim and pile. Sewn-on
 // details ride the same displacement as the fabric beneath them.
 function wrinkle(p,u,v){
  if(p===front){
   if(knit&&v>.898)return 0
   const folds=cos(tau*(v*2.7+.26*cos(u*19)))
   const pleat=cos(tau*(7*u+.17*sin(v*6)))+.45*sin(72*u-v*2)
   return (pleat*(.44+v*.87)+folds*.51)*(sport?.83:1)*clamp(Math.min(u,1-u)*35,0,1)
  }
  if(p===cap)return .64*sin(15*u+7*v)+.85*cos(47*u+v*6)+.36*sin(91*u+v*11)
  if(v>.891)return 0
  const fold=tau*(v*6.5+.37*sin(tau*u+v*7)),puff=footSoft(.18,.45,v)*footSoft(.93,.85,v)
  return cos(tau*u*5+v*4)*.78+puff*(cos(fold)+.42*cos(fold*2))*(sport?1.27:.96)
 }
 function fabric(p,u,v){
  const hedge=Math.min(u,1-u)
  let h=0,tint=base
  if(p===front){
   const hem=knit?.898:fur?.946:.968
   if(knit){
    h+=.39*cos(26*tau*u)
    if(v>hem)h=.77+.36*cos(38*tau*u)
    if(v>hem||hedge<.03)tint=edge
   }else if(fur)h+=.65*sin(106*u+v*73)*cos(56*v-u*24)
   else{
    if(v<.089+.133*sin(PI*clamp(hedge*2.3,0,1))||hedge>.165&&hedge<.34&&v>.63+.61*(.307-hedge))tint=edge
    if(v>hem||hedge<.011)tint=accent
   }
   if(v>hem&&v<hem+.028)tint=crease
   h*=Math.min(1,hedge*35)
  }else if(p===cap){
   tint=sport&&v<.22?edge:base
   if(v<.035)tint=edge
  }else{
   const q=.5+.5*cos(tau*u)
   if(fur)h+=.63*sin(49*u+v*67)
   if(knit)h+=.48*cos(12*tau*u+v*.4)
   if(sport)tint=v>.35+.06*q&&v<.446+.06*q?base:edge
   if(v>.891){h=.67+.36*cos(14*tau*u);tint=sport?accent:edge}
  }
  return [h+wrinkle(p,u,v),tint]
 }
 function grid(n,m,fn,flip=false){
  const first=offset.length,k=n+1
  for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
   fn(i/n,j/m,i,j)
   if(i&&j){
    const x=first+j*k+i
    if(flip)tri.push(x-k-1,x-1,x-k,x-k,x-1,x)
    else tri.push(x-k-1,x-k,x-1,x-k,x,x-1)
   }
  }
 }
 function cloth(p,n,m){
  if(sport&&p===front){
   // A cut seam across the shoulder, with two independent colours
   // sharing the exact boundary rather than a stair-step mask.
   const yoke=u=>.095+.118*sin(PI*Math.min(1,Math.min(u,1-u)*2.5))
   grid(n,8,(u,t)=>{
    const v=t*yoke(u)
    vertex(p,u,v,fabric(p,u,v)[0]+.12*t,edge,3.25)
   })
   grid(n,m-3,(u,t)=>{
    const v=lerp(yoke(u),1,t),h=fabric(p,u,v)[0]
    vertex(p,u,v,h+.12*(1-t),t>.38?fabric(p,u,v)[1]:base,3.25)
   })
   grid(n,2,(u,t)=>{
    const v=yoke(u)+.006*(t-.5)
    vertex(p,u,v,fabric(p,u,v)[0]+.48+.11*sin(t*PI),shade,4)
   })
   return
  }
  grid(n,m,(u,v)=>{
   const [h,tint]=fabric(p,u,v)
   vertex(p,u,v,h,tint,knit?5.1:fur?5.8:3.25)
  })
 }
 // Raised ribbed bands, flat seam tape, inset welts and zip tracks.
 function band(p,u,v,x,y,w,h,ink,thick,steps=9,across=3,lift=0){
  const side=w*y-h*x<0
  grid(across,steps,(f,t)=>{
   const i=u+t*x+w*(f-.5),j=v+t*y+h*(f-.5)
   vertex(p,i,j,fabric(p,i,j)[0]+lift+.31+thick*(.45+.55*sin(f*PI)),ink,knit?7.5:4)
  },side)
 }
 function button(p,u,v,w,h,z,depth,ink,n=10,m=6){
  grid(n,m,(f,t)=>{
   const s=sin(PI*t),a=tau*f
   vertex(p,u+w*s*cos(a),v+h*s*sin(a),z+depth*cos(PI*t),ink,1)
  },true)
 }
 function patchPocket(side){
  const u=side>0?.105:.895,v=.637
  const pocket=fur?edge:base
  const round=fur?.024:.012
  grid(10,7,(f,t)=>{
   const i=u+(f-.5)*.101,j=v+t*.181+(1-4*(f-.5)**2)*t**4*round
   const pad=1+.69*sin(PI*f)+.42*cos(f*tau*3)
   vertex(front,i,j,fabric(front,i,j)[0]+pad*(1.79-t),pocket,6)
  })
  band(front,u-.052,v,.104,0,0,.027,pocket,1.4,12,4,1.49)
  band(front,u-.052,v+.018,.104,0,0,.005,crease,.42,12,1,1)
  for(const d of [-1,1])band(front,u+d*.05,v,.0,.182,.004,0,edge,.4,7,1,.97)
 }
 cloth(front,knit?80:56,knit?36:34)
 for(const arm of arms)cloth(arm,knit?32:24,arm.h*4)
 if(cap){
  const n=40
  cloth(cap,n,20)
  // Close the crown with the average of the last row. The seam folds
  // with the hood even when the garment is pinched or lying flat.
  const center=offset.length
  for(let i=0;i<cap.w;i++){index.push(cap.at(i,cap.h));weight.push(1/cap.w)}
  influence.push(cap.w);thread.push(base);uv.push(.5,.5);offset.push(0);relief.push(0)
  for(let i=center-n-1;i<center-1;i++)tri.push(i,i+1,center)
 }
 const seams=knit?edge:sport?accent:needle
 for(const side of [1,-1]){
  const u=side>0?0:1,du=q=>u+q*side
  const arm=arms[side<0?0:1]
  const w=knit?.037:fur?.026:.016
  band(front,du(w/2),0,0,1,w,0,seams,knit?1.81:1.24,40,5)
  band(front,du(w),0,0,1,.004,0,sport?edge:crease,.53,32,2,1)
  // Inside return of the facing remains visible from behind an open lapel.
  grid(2,32,(f,t)=>{
   const h=fabric(front,u,t)[0]
   vertex(front,du(.002*f),t,h+1.29-f*2.6,seams,5)
  },side<0)
  if(!knit){
   band(front,du(.0038),0,0,.988,.0064,0,sport?patch:shade,1.18,38,2,1.51)
   for(let i=0;i<28;i++)band(front,du(.004),.021+i*.034,0,.009,.007,0,needle,.6,1,1,2.53)
  }
  if(sport){
   const x=du(.061),y=.523
   band(front,x,y,side*.084,.183,.032,-side*.018,edge,1.31,9,4,.65)
   band(front,x,y,side*.084,.183,.006,-side*.003,patch,.87,11,2,2.1)
   band(front,x,y,.005*side,.051,.014,0,accent,1.5,4,2,3.3)
   band(front,du(.16),.095,-.074*side,.16,.009,0,edge,.58,9,2,.59)
   band(arm,.99,.393,1,0,0,.011,patch,.47,28,2,.5)
   band(arm,.96,.883,1,0,0,.055,accent,1.61,24,3,1)
   band(arm,-.12,.896,.28,.036,0,.037,edge,1.21,11,3,3)
  }else patchPocket(side)
  band(arm,0,.897,1,0,0,.014,shade,.85,30,2,.58)
  band(arm,0,.988,1,0,0,.023,seams,.91,30,3,.77)
  // Turn the sleeve in at the cuff. No infinitely thin cut edge.
  grid(32,2,(f,t)=>vertex(arm,f,1-t*.013,1.3-t*3.19,seams,3))
 }
 band(front,0,.988,1,0,0,.021,seams,1.41,70,2,.18)
 band(front,0,.006,1,0,0,.012,sport?accent:edge,1.39,70,2,.41)
 if(knit){
  function bow(p,u,v,size){
   const baseHeight=fabric(p,u,v)[0]+2.6
   anchor=mounts.make(p,u,v);anchor.lift=baseHeight
   const w=.079*size,h=.057*size
   for(const side of [-1,1]){
    grid(10,4,(t,f)=>{
     const dup=side*w*(.05+sin(t*PI)*(.97-(f-.5)*.19))
     const dv=h*((.27+sin(t*PI)*.42)*(f-.5)+.21*sin(tau*t)-.42*sin(PI*t))
     vertex(p,u+dup,v+dv,baseHeight+1.95+1.86*cos(t*PI)+.28*sin(f*PI),accent,3)
    },side<0)
    grid(3,8,(f,t)=>vertex(p,u+w*(side*(.09+.61*t-.15*sin(t*PI))+.31*(f-.5)),
     v+h*(t*1.38-.17*f*side*t*t),baseHeight+.66+.6*cos(PI*t)+.51*sin(PI*f),accent,3))
   }
   button(p,u,v,w*.24,h*.225,baseHeight+2,1.75,accent,9,4)
   button(p,u,v,w*.106,h*.097,baseHeight+3.56,.55,pearl,8,3)
   anchor=null
  }
  for(let i=0;i<4;i++){
   const y=.376+.162*i,u=.991
   const h=fabric(front,u,y)[0]+2.86
   button(front,u,y,.012,.019,h,1.45,accent)
   button(front,u,y,.0085,.0135,h+1.1,.67,pearl,9,5)
   for(const x of [u-.003,u+.003])button(front,x,y,.0019,.0032,h+1.65,.36,crease,6,3)
  }
  for(const arm of arms){
   const side=arm===arms[0]?-1:1
   bow(arm,side*.072,.57,1.19)
   bow(arm,side*.117,.77,.86)
   // Raised, intertwined cables continue into the shoulder.
   for(const f of [-.18,.17])for(const k of [0,PI]){
    grid(3,52,(s,t)=>{
     const u=f+.021*cos(k+tau*t*6)+.025*(s-.5),v=.135+.736*t
     vertex(arm,u,v,1.3+.58*sin(k+tau*t*6)+.67*sin(PI*s),base,5)
    })
   }
  }
  for(const u of [.063,.151,.849,.937])for(const k of [0,PI]){
   grid(3,38,(s,t)=>{
    const x=u+.006*cos(k+tau*t*5)+.008*(s-.5),y=.118+.48*t
    vertex(front,x,y,fabric(front,x,y)[0]+.89+.53*sin(k+tau*t*5)+.55*sin(PI*s),base,6)
   })
  }
  // A small enamel bear pin with its own relief and catchlights.
  const x=.085,y=.32
  for(const s of [-1,1])button(front,x+s*.019,y-.029,.011,.018,4.7,2.7,patch)
  button(front,x,y,.027,.043,5.14,4.59,patch,14,8)
  for(const s of [-1,1])button(front,x+s*.011,y-.002,.0027,.005,9.43,.94,dark,6,4)
  button(front,x,y+.017,.011,.015,9.15,1.55,pearl)
  button(front,x,y+.011,.004,.005,10.78,.46,dark,8,3)
 }else{
  const h=fur?6.01:2.3
  band(cap,0,.049,1,0,0,.098,edge,h,60,6,.85)
  grid(56,5,(f,t)=>vertex(cap,f,.019*t,3.8-(fur?9:6.4)*t,edge,6),true)
  band(cap,0,.095,1,0,0,.009,sport?patch:needle,.54,48,2,1.3)
  band(cap,.5,.073,0,.89,.012,0,sport?edge:crease,.82,18,3,.62)
  // Turned-in facing behind the teeth. It remains on just one tape
  // as the zip separates, so the opening is clear all the way through.
  grid(3,52,(f,t)=>vertex(front,.989+f*.027,.038+t*.96,-.36+.25*sin(f*PI),sport?accent:edge,4))
  // A slider shell, hinge, enamel thumb tab and an actual open eye.
  // The zipper is part of the single cloth draw, including its shadow.
  zip=mounts.make(front,1,.082,true)
  zip.tip=new T.Vector3()
  zip.first=tri.length/3
  const metal=sport?needle:patch
  const pebble=(x,y,z,w,h,d,color)=>grid(12,6,(u,v)=>{
   const r=sin(PI*v)
   local(zip,x+w*r*cos(tau*u),y+h*r*sin(tau*u),z+d*cos(PI*v),color,u,v)
  },true)
  pebble(0,0,.12,2.93,3.84,1.43,metal)
  pebble(0,-.22,.87,2.18,2.84,.83,sport?accent:glint)
  pebble(0,.48,1.61,.88,1.81,.97,metal)
  pebble(0,1.56,1.92,1.93,.68,.68,sport?pearl:glint)
  grid(20,6,(f,t)=>{
   const angle=tau*f,across=cos(angle),along=sin(angle)
   const oval=1.72+.39*along
   const band=.69*cos(tau*t)
   local(zip,(oval+band)*across,5.36+(3.77+band)*along,2.19+.65*sin(tau*t),
    t<.5?metal:sport?edge:accent,f,t)
  })
  pebble(0,8.74,2.19,2.07,1.58,.79,sport?edge:accent)
  pebble(0,8.91,2.87,1.17,.47,.33,sport?needle:pearl)
  zip.end=tri.length/3
  for(const side of [-1,1]){
   if(fur){
    const x=.5+side*.093
    // Round, slightly flattened ears with an inset velvet centre.
    button(cap,x,.318,.037,.079,8.44,13.41,base,24,14)
    button(cap,x,.261,.029,.053,11.47,9.65,edge,20,10)
    button(cap,x,.239,.022,.038,12.3,7.84,accent,18,9)
   }else{
    const x=side>0?.076:.924
    button(front,x,.108,.009,.014,3.5,2.11,patch)
    button(front,x,.108,.006,.01,4.64,1.62,dark)
    const end=.318+side*.036
    grid(7,16,(s,t)=>{
     const q=x-side*.019*sin(PI*t)
     vertex(front,q+.003*cos(s*tau),lerp(.109,end,t),6+.85*sin(tau*s)+sin(8*t),accent,3)
    })
    button(front,x,end,.006,.023,6.1,1.78,accent)
    band(front,x,end+.013,0,.014,.011,0,patch,1,2,2,6)
   }
  }
  if(sport){
   for(const side of [-1,1])for(const t of [.19,.421,.812,.923]){
    const u=side>0?.02:.98
    button(front,u,t,.008,.011,2.67,1.18,accent)
    button(front,u,t,.004,.0065,3.67,.35,patch,7,3)
   }
   band(front,.061,.312,.055,0,0,.04,edge,1.1,7,3,1)
   for(let k=0;k<3;k++)band(front,.072+.013*k,.318,.008,-.015,.007,0,pearl,.36,2,1,2.66)
  }
 }
 if(fur){
  // Short loops break up the silhouette of the fleece. Work only
  // along exposed edges and seams. The same atlas supplies the pile
  // inside a panel, with no alpha shells or extra shadow passes.
  let state=906511
  const random=()=>((state=Math.imul(state,1664525)+1013904223|0)>>>0)/4294967296
  function tuft(p,u,v,width,length,tint,height){
   const k=offset.length,h=height+.21*random(),r=.69+random()*.64
   vertex(p,u-width,v,h-1.15,tint,5)
   vertex(p,u+width,v,h-1.15,tint,5)
   vertex(p,u+width*(random()-.5),v+length*r,h+.91*r,tint,5)
   tri.push(k,k+1,k+2)
  }
  for(let j=0;j<435;j++){
   const u=random(),v=.01+random()*.075
   tuft(cap,u,v,.0057,.007,j%3?edge:base,fabric(cap,u,v)[0]+3.67+3.21*sin(PI*v/.098))
  }
  for(let j=0;j<457;j++){
   const p=j&1?arms[j&2?0:1]:front,u=random(),v=.08+random()*.9
   tuft(p,u,v,p===front?.0039:.008,.012,base,fabric(p,u,v)[0])
  }
  for(let j=0;j<160;j++){
   const u=random()
   const v=.15+.48*random()
   tuft(front,u,.984,.004,.008,base,fabric(front,u,.984)[0]+1.5)
   tuft(cap,u,v,.004,.008,base,fabric(cap,u,v)[0])
  }
 }
 const count=offset.length,g=new T.BufferGeometry()
 const xyz=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage)
 const normals=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage)
 g.setAttribute('position',xyz);g.setAttribute('normal',normals)
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 g.setAttribute('color',new T.BufferAttribute(new Float32Array(count*3),3))
 g.setIndex(tri)
 const map=makeCoatTextile(T,style)
 const material=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,
  roughness:sport?.62:.94,metalness:0,map})
 if(fur){material.bumpMap=map;material.bumpScale=.31}
 material.name=coatRack[style].detail
 const mesh=new T.Mesh(g,material)
 const dye=coatDye(T,mesh,new Uint8Array(thread))
 dye(config)
 // Draw this opaque layer early so hidden skin and base garments can
 // fail the depth test before running their material shaders.
 mesh.renderOrder=-1
 mesh.castShadow=mesh.receiveShadow=true;mesh.userData.coat=true
 const pose=coatStencil(T,g,xyz,new Uint16Array(index),new Float32Array(weight),
  new Uint8Array(influence),new Float32Array(offset),new Float32Array(relief),work,mounts)
 return {mesh,pose,dye,zip,dispose(){mesh.removeFromParent();g.dispose();map.dispose();material.dispose()}}
}
// Packed cage and indexed normal pass. The outline, picking and
// shadows all read the same buffer. A conservative sphere avoids a
// second Three.js walk through every vertex of every flexible piece.
function coatStencil(T,g,xyz,index,weights,degree,offset,relief,work,mounts){
 const dst=xyz.array,faces=g.index.array,norm=g.attributes.normal.array
 const bounds=g.boundingSphere=new T.Sphere()
 let count=0
 for(let i=0;i<index.length;i++){
  count=Math.max(count,index[i]+1)
  index[i]*=7
 }
 const src=new Float64Array(7*count)
 const kernel=work&&coatSurfaceKernel(work,src,index,weights,degree,offset,relief,faces,dst,norm,bounds)
 return function pose(cage,origin){
  mounts.update(cage)
  const o=origin?.pos,q=origin?.q
  const px=o?.x||0,py=o?.y||0,pz=o?.z||0
  const a=-q?.x||0,b=-q?.y||0,c=-q?.z||0,d=q?.w??1
  for(let j=0;j<cage.length+mounts.nodes.length;j++){
   const i=j<cage.length?j:mounts.pleats.head+j-cage.length,k=i*7
   const p=j<cage.length?cage[j]:mounts.nodes[j-cage.length],n=p.axis
   let x=p.x-px,y=p.y-py,z=p.z-pz,nx=n.x,ny=n.y,nz=n.z
   if(o){
    const tx=2*(b*z-c*y),ty=2*(c*x-a*z),tz=2*(a*y-b*x)
    x+=d*tx+b*tz-c*ty;y+=d*ty+c*tx-a*tz;z+=d*tz+a*ty-b*tx
    const dx=2*(b*nz-c*ny),dy=2*(c*nx-a*nz),dz=2*(a*ny-b*nx)
    nx+=d*dx+b*dz-c*dy;ny+=d*dy+c*dx-a*dz;nz+=d*dz+a*dy-b*dx
   }
   if(!o&&p.packed){
    // Keep the cable-knit relief on the outside, even when opposite
    // slopes of a compressed fold have almost parallel tangents.
    const f=.9*p.packed
    nx=lerp(nx,p.outward.x,f);ny=lerp(ny,p.outward.y,f);nz=lerp(nz,p.outward.z,f)
   }
   src[k]=x;src[k+1]=y;src[k+2]=z;src[k+3]=nx;src[k+4]=ny;src[k+5]=nz
   src[k+6]=Math.max(p.taut,p.drawn*.88)
  }
  mounts.pleats.update(src,cage)
  if(kernel){
   kernel()
   xyz.needsUpdate=true;g.attributes.normal.needsUpdate=true
   return
  }
  let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity
  for(let j=0,loc=0,i=0;j<degree.length;j++){
   let x=0,y=0,z=0
   const rise=offset[j],fold=relief[j],end=loc+degree[j]
   for(;loc<end;loc++){
    const k=index[loc],w=weights[loc],h=rise-fold*src[k+6]
    x+=w*(src[k]+h*src[k+3]);y+=w*(src[k+1]+h*src[k+4]);z+=w*(src[k+2]+h*src[k+5])
   }
   dst[i++]=x;dst[i++]=y;dst[i++]=z
   x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);z0=Math.min(z0,z);z1=Math.max(z1,z)
  }
  bounds.center.set((x0+x1)*.5,(y0+y1)*.5,(z0+z1)*.5)
  bounds.radius=.5*Math.sqrt((x1-x0)**2+(y1-y0)**2+(z1-z0)**2)+.02
  norm.fill(0)
  for(let t=0;t<faces.length;t+=3){
   const i=3*faces[t],j=3*faces[t+1],k=3*faces[t+2]
   const x=dst[j]-dst[i],y=dst[j+1]-dst[i+1],z=dst[j+2]-dst[i+2]
   const u=dst[k]-dst[i],v=dst[k+1]-dst[i+1],w=dst[k+2]-dst[i+2]
   const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u
   norm[i]+=nx;norm[i+1]+=ny;norm[i+2]+=nz
   norm[j]+=nx;norm[j+1]+=ny;norm[j+2]+=nz
   norm[k]+=nx;norm[k+1]+=ny;norm[k+2]+=nz
  }
  for(let i=0;i<norm.length;i+=3){
   const x=norm[i],y=norm[i+1],z=norm[i+2],l=x*x+y*y+z*z
   if(l>1e-18){
    const inv=1/Math.sqrt(l)
    norm[i]=x*inv;norm[i+1]=y*inv;norm[i+2]=z*inv
   }else norm[i+2]=1
  }
  xyz.needsUpdate=true;g.attributes.normal.needsUpdate=true
 }
}

// Keep a small, optional module apart from the character. The latter
// can fill its own memory after switching outfits during a deep bend.
function makeCoatSpace(){
 if(typeof coatMeshBinary==='function'&&typeof WebAssembly==='object'){
  try{
   const bin=Uint8Array.from(atob(coatMeshBinary()),c=>c.charCodeAt(0))
   const ops=new WebAssembly.Instance(new WebAssembly.Module(bin)).exports
   return {ops,bytes:new Uint8Array(ops.memory.buffer,ops.__heap_base.value)}
  }catch{/* Fall through when compilation or memory is unavailable. */}
 }
 return null
}

// The offsets in each stencil are stable for the lifetime of its cut.
// The shared memory belongs to the last active stencil. Swap its static
// data on demand and copy the results to each mesh's own render buffers.
function coatSurfaceKernel(work,src,index,weights,degree,offset,relief,faces,dst,norm,bounds){
 if(!(faces instanceof Uint16Array))return
 const {bytes,ops}=work
 let end=bytes.byteOffset
 const view=a=>{
  const start=(end+7)&~7
  end=start+a.byteLength
  if(end<=bytes.byteOffset+bytes.byteLength)return new a.constructor(bytes.buffer,start,a.length)
 }
 const id=Symbol(),data=view(src),ix=view(index),wt=view(weights),dg=view(degree)
 const off=view(offset),fold=view(relief),tri=view(faces),p=view(dst),n=view(norm),box=view(new Float64Array(6))
 if(!box)return
 return function project(){
  if(work.active!==id){
   ix.set(index);wt.set(weights);dg.set(degree);off.set(offset);fold.set(relief);tri.set(faces)
   work.active=id
  }
  data.set(src)
  ops.coatSurface(data.byteOffset,ix.byteOffset,wt.byteOffset,dg.byteOffset,off.byteOffset,
   fold.byteOffset,degree.length,tri.byteOffset,faces.length,p.byteOffset,n.byteOffset,box.byteOffset)
  dst.set(p);norm.set(n)
  bounds.center.set((box[0]+box[3])*.5,(box[1]+box[4])*.5,(box[2]+box[5])*.5)
  bounds.radius=.5*Math.sqrt((box[3]-box[0])**2+(box[4]-box[1])**2+(box[5]-box[2])**2)+.02
 }
}
