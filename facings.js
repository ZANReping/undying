// Second plies and turned edges. The underlying welded shell is still
// authoritative for collisions, cutting and picking. Instead of fixed
// bone offsets, these pieces sample complete triangles on that shell.
// A single cloth draw contains both sides, welts and pocket returns.
function makeFacings(T,parent,patient,sections,surface,pattern){
 const A=patient.geometry.attributes,P=A.position.array,N=A.normal.array,R=A.rest.array,B=A.bindPoint.array
 const {sin,cos,abs,exp,atan2,min,max,sqrt,floor}=Math,pi=Math.PI,tau=pi*2
 const reg=sections.regionAt,colour=new T.Color(),bell=x=>exp(-x*x),S=footSoft
 patient.material.defines={...patient.material.defines,WARD_FACINGS:1}
 const mat=new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,shininess:9,specular:0x151220})
 mat.onBeforeCompile=sh=>{
  sh.vertexShader='attribute float sewn; varying float stitchLine; varying vec2 textileUV;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n textileUV=uv; stitchLine=sewn;')
  sh.fragmentShader='varying float stitchLine; varying vec2 textileUV;\n'+sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   float bias=textileUV.x*7.29+textileUV.y*5.49;
   float pick=cos(bias)*cos(textileUV.y*8.65);
   float clear=1.-smoothstep(.62,3.45,fwidth(bias));
   diffuseColor.rgb*=1.+clear*(.073*pick+.033*sin(textileUV.x*14.5));
   float aa=max(.045,.51*fwidth(stitchLine));
   float dash=smoothstep(-.57,.21,cos(3.89*(textileUV.x+textileUV.y)));
   float stitch=(1.-smoothstep(.064-aa,.11+aa,abs(stitchLine)))*dash*min(1.,.34/aa);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.92,.78,.59),.51*stitch);
  `)
 }
 const mesh=new T.Mesh(new T.BufferGeometry(),mat)
 mesh.name='Turned collars, pockets and facings'
 mesh.visible=false;mesh.frustumCulled=false;mesh.castShadow=mesh.receiveShadow=true
 mesh.raycast=()=>{}
 parent.add(mesh)
 const stats={builds:0,panels:0,misses:0,vertices:0,triangles:0,rings:0,parts:[]}
 let version=-1,tag='',faceGrid,edges,points,faces,colors,uv,stitches,anchors,pins,sectionsAt
 let fit,top,bottom,up,down,upper,lower
 const extra=new T.Color()
 function yarn(ground,shade,side){
  colour.set(ground)
  const style=pieceDesign(fit,side)
  const tint=style>3?style-3:(s.palette||0)
  if(tint){
   const l=.24*colour.r+.63*colour.g+.13*colour.b
   colour.copy(extra.set(swatches[tint][1])).multiplyScalar(.41+l).lerp(extra.set(0xfff8f3),max(0,l-.25))
  }
  colors.push(colour.r*shade,colour.g*shade,colour.b*shade)
 }
 // Small buckets in the material plane. Sides close to the silhouette
 // can have multiple solutions; choose the outermost ply on that side.
 function atlas(){
  const I=surface.triangles,cells=new Map()
  for(let u=0;u<I.length;u+=3){
   const a=3*I[u]
   if(reg[I[u]]!==3||B[a+1]<99||B[a+1]>284)continue
   const b=3*I[u+1],c=3*I[u+2]
   const x0=floor(min(R[a],R[b],R[c])/5),x1=floor(max(R[a],R[b],R[c])/5)
   const y0=floor(min(B[a+1],B[b+1],B[c+1])/5),y1=floor(max(B[a+1],B[b+1],B[c+1])/5)
   if(y1-y0>6||x1-x0>6)continue
   for(let j=y0;j<=y1;j++)for(let i=x0;i<=x1;i++){
    const n=j*64+i
    let bucket=cells.get(n)
    if(!bucket)cells.set(n,bucket=[])
    bucket.push(u)
   }
  }
  return cells
 }
 function locate(x,y,back){
  const F=surface.triangles
  faceGrid??=atlas()
  let best=0,pin
  for(const j of faceGrid.get(64*floor(y/5)+floor(x/5))||[]){
   const a=3*F[j],b=3*F[j+1],c=3*F[j+2]
   const ax=R[b]-R[a],ay=B[b+1]-B[a+1],bx=R[c]-R[a],by=B[c+1]-B[a+1]
   const det=ax*by-ay*bx
   if(abs(det)<1e-7)continue
   const dx=x-R[a],dy=y-B[a+1],v=(dx*by-dy*bx)/det,w=(ax*dy-ay*dx)/det,u=1-v-w
   if(min(u,v,w)<-.0001)continue
   const z=(back?-1:1)*(u*R[a+2]+v*R[b+2]+w*R[c+2])
   if(z>best){best=z;pin=[a,b,c,u,v,w]}
  }
  return pin
 }
 function allocate(c,shade,x,y,part,side,sewn=12){
  const n=sectionsAt.length
  uv.push(x,y);stitches.push(sewn);sectionsAt.push(part);yarn(c,shade,side)
  return n
 }
 function tri(a,b,c){
  if(a<0||b<0||c<0||sectionsAt[a]!==sectionsAt[b]||sectionsAt[b]!==sectionsAt[c])return
  faces.push(a,b,c)
 }
 function quad(a,b,c,d){tri(a,b,c);tri(c,b,d)}
 // The height profile returns into the parent fabric on the last course
 // of each edge. It is safe to look up under a collar or a pocket flap.
 function patch(name,n,m,back,side,get){
  const start=faces.length,ids=[]
  for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
   const [x,y,height,col,l=1,line]=get(i/n,j/m,i,j)
   const pin=locate(x,y,back)
   if(!pin){ids.push(-1);stats.misses++;continue}
   const h=ids.length,v=allocate(col,l,x,y,trunkPart(y),side,line)
   anchors.push(v*3,...pin,height);ids.push(v)
   if(i&&j)quad(ids[h-n-2],ids[h-n-1],ids[h-1],v)
  }
  if(faces.length>start){stats.panels++;if(!stats.parts.includes(name))stats.parts.push(name)}
 }
 function shirtFront(){
  const crisp=top==='classic',long=top==='tunic',soft=top==='ribbon'
  const pale=crisp?'#f0e1d2':soft?'#fff0e1':'#fffbff'
  const facing=up?upper[2]:crisp?'#434361':soft?'#ffe3d5':'#f9f7ff'
  for(const d of [-1,1]){
   patch('collar',26,18,false,true,(u,v,i,j)=>{
    // The two facing tips have different rolls. The lapel pivots at
    // the neck seam and the point stays free over the placket.
    const corner=14/26
    const peak=u<corner?u/corner:(1-u)/(1-corner)
    const round=soft||up===2,tip=round?sin(pi*u):peak
    const high=max(112.17+1.79*u**6,122.24-.0318*(1.39+26.25*u)**2)
    const low=126.61+tip*(long?11.87:soft?9.41:9.88)+.49*d-5.24*S(.85,1,u)
    const x=d*(1.39+u*24.61+u*(1.64-2.68*v)-.91*v*v)
    const y=lerp(high,low,v)
    const edge=min((1-v)*(low-high),(1-u)*23.92)
    const facingEdge=S(-.1,.92,edge)
    const stripe=crisp?S(.68,1.24,edge)*S(1.95,1.41,edge):0
    const z=(.26+.89*v+1.37*sin(u*pi)*v+.29*cos(5*u-.4*d)*v*v+.38*sin(v*pi))*S(0,.142,u)
    const col=stripe>0?extra.set(facing).lerp(colour.set(up?upper[1]:pale),.89*stripe).getHex():facing
    return [x,y,lerp(-.07,z,facingEdge),col,.56+.46*facingEdge-.09*sin(4.15*v),edge-(crisp?2.38:.82)]
   })
   // A raised, two-fold button stand overlaps on one side only.
   const end=long?252.55:fit.skirt?(bottom==='indigo'?210.83:187.4):217.43
   patch('button stand',4,Math.ceil((end-132)/3),false,true,(u,v,i)=>{
    const h=lerp(132.4,end,v),crease=.061*sin((h-134)*.118)
    return [d*(2.05+u*1.14+crease),h,[-.05,.26,.43,.41,-.17][i],up?upper[1]:crisp?'#ecdfcf':upper[1],[.77,1,1.14,.84,.46][i]]
   })
   if(soft&&up===3)patch('ruffled front',7,65,false,true,(u,v,i)=>{
    const h=132+v*(end-133),phase=v*13*pi+.48*d
    const w=4.73+1.04*cos(phase+.68)
    return [d*(2.3+u*w),h+u*.94*sin(phase),i===0?0:.52+(1.36+1.14*sin(phase))*u,i===7?upper[3]:upper[2],i===7?.93:1-.15*cos(phase)]
   })
  }
 }
 function pocket(x0,y0,w,h,back,side,flap,round=false){
  const tone=side?upper:lower,base=tone[1],contrast=extra.set(base).lerp(colour.set(tone[3]),.102).getHex()
  const sign=Math.sign(x0),slope=back?-.143:.032*sign
  // A true double layer with a bellied centre, bar tacks and a
  // highlight on the turned top edge above a recessed pocket mouth.
  patch(back?'back pockets':side?'shirt pocket':'patch pockets',24,23,back,side,(u,v,i,j)=>{
   const r=2*u-1
   const width=w*(1-.07*v-(round?.15*S(.8,1,v):0))
   const x=x0+sign*(width*r+(.73*v-.18)*+back)
   const y=y0+slope*r*w+h*v-(round?r*r:abs(r))*S(.44,1,v)*h*(side?.16:.197)
   const edge=min((1-abs(r))*width,h*(1-v))
   const seam=min(edge-1.03,abs(h*v-1.91)-.62)
   const air=sin(pi*u)*sin(pi*(.39+.59*v))
   const height=.34+air*(flap?1.43:.935)+.46*bell((j-1)/1.32)
   const turn=S(-.12,1.18,edge),lip=S(0,1.12,h*v)
   return [x,y,lerp(.012,height,turn),j===2||j===3?contrast:base,(.68+.32*turn)*(.46+.54*lip)+(j===1?.18:0),seam]
  })
  if(flap)patch('storm flap',12,6,back,side,(u,v,i,j)=>{
   const r=2*u-1,lip=1-abs(r)
   const x=x0+sign*r*(w+.37-.33*v)
   const y=y0+w*r*slope-1.42+v*(5.4+lip*1.73)
   return [x,y,.33+v*1.46+(1.79-.43*cos(v*pi*2))*sin(u*pi),j===5?contrast:base,j===6?.49:1-.09*cos(v*pi)]
  })
 }
 function badge(x,y,w,back=false){
  // Embroidered shield, bound perimeter and a four-point compass.
  patch('crest',14,14,back,true,(u,v,i,j)=>{
   const r=u*2-1,span=w*(1-.84*v**4),f=1.22-abs(r)
   const a=abs(r)*.93+abs(2*v-.85)*.74
   const edge=i===1||i===13||j===1||j===13
   const star=(abs(2*v-.86)+.067)*(abs(r)+.046)<.064&&a<.61
   const shade=i===0||i===14||j===0||j===14?.48:1.09
   return [x+r*span,y+v*w*2.38-.8*f,.21+.69*sin(pi*v)*sin(pi*u),edge||star?upper[3]:upper[2],shade]
  })
 }
 function slashPocket(d,jean,back=false){
  const base=lower[1],cord=down?lower[3]:jean?'#d1af84':'#d9c198'
  patch('pocket welts',28,8,back,false,(u,v,i,j)=>{
   const x=back?11+20*u:jean?20+20*u:17.4+21*u
   const line=back?244-3*u:jean?230.9+.87*(x-19)-.012*(x-19)**2:221.8+.49*x
   const y=line+v*(back?3.67:2.42)-.49
   const h=sin(pi*u)**.56*[.03,.31,.69,.81,.78,.68,.49,.29,-.03][j]
   return [d*x,y,h,j===5?extra.set(base).lerp(colour.set(cord),.11).getHex():base,
    [.38,.59,.93,1.12,1,.96,1.03,.94,.82][j],(v-.68)*2.49]
  })
 }
 // Trace the actual material contour through the triangles once for
 // each row of a turned cuff. A material angle is measured in the rest
 // pattern so every folded edge still moves with the same sleeve.
 function binding(id,style,design,thread,body=false){
  const F=surface.triangles,arm=id<3,leg=id>4
  const long=arm&&(style==='storm'||style==='ribbon')
  const denim=style==='denim',gym=style==='gym',sport=gym||style==='tee'
  const end=body?(style==='tunic'?255.8:218.5):arm?(long?257.2:sport?159.5:154.6):denim?299.1:gym?306.74:311.37
  const sign=id===1||id===5?-1:1
  const X=body?0:sign*(arm?(long?67.9:46):25.56)
  const Z=body?1:arm?(long?-1.65:-6.44):-4.86
  const count=body?92:arm?(long?32:44):68,terms=[]
  const line=i=>{
   const k=3*i,x=abs(R[k]),z=R[k+2],y=B[k+1]
   if(body&&style==='tunic')return 255.8-.0038*x*x-2.3*S(-3,12,z)*bell(x/2.83)-y
   if(denim)return shortsLine(true,x,z)-y
   if(leg&&gym)return end-2.25*(pattern.rows[i-pattern.base]?.shift||0)-y
   return end-y
  }
  for(const q of edges[id]){
   const a=F[q],b=F[q+1],c=F[q+2],y=B[3*a+1]
   if(y<end-33||y>end+18||reg[b]!==id||reg[c]!==id)continue
   const f=line(a),g=line(b),h=line(c)
   if(max(f,g,h)<.11||min(f,g,h)>11.8)continue
   terms.push([3*a,3*b,3*c,f,g,h])
  }
  if(!terms.length)return
  // The reverse twill is exposed on a turn-up. Ringer tees have a
  // ribbed welt, shirts a narrow sewn return and sportswear twin tapes.
  const accent=design?thread[3]:arm&&gym?'#ffefd8':leg&&gym?'#fff4e1':arm&&style==='classic'?'#ede1d8':thread[2]
  const base=arm&&(sport||style==='classic'||style==='storm')?thread[2]:thread[1]
  const rolled=denim&&design===3
  const tape=arm&&style==='classic'||gym
  const w=body?2.31:denim?(rolled?8.37:4.63):long?3.69:tape?5.48:style==='ribbon'?4.1:3.47
  const reverse=denim?thread[2]:base
  const seq=body?[[1,-.12,base,.46],[.75,.32,base,.86],[.38,.51,base,1.13],[.12,.42,base,.93],[.08,-.23,base,.43]]:
   [[1,-.12,base,.51],[.94,.27,reverse,.78],[.863,.51,reverse,1.12],[.806,.61,reverse,1.1],
    [.726,.65,tape?accent:reverse,tape?.96:.82],[.66,.66,tape?accent:reverse,.96],[.59,.68,reverse,.97],
    [.415,.71,reverse,.95],[.34,.72,tape?accent:reverse,1.08],[.26,.75,tape?accent:reverse,.93],
    [.201,.71,reverse,.89],[.155,.44,reverse,.71],[.14,-.37,reverse,.33]]
  const ids=[]
  for(const [raw,offset,col,l] of seq){
   const height=w*raw+.126
   const samples=[]
   for(const row of terms){
    const [a,b,c]=row,f=row[3]-height,g=row[4]-height,h=row[5]-height
    if(min(f,g,h)>0||max(f,g,h)<0)continue
    // Solve the intersection between one cutting plane and each
    // polar ray in the tangent chart. Shared edges have identical pins.
    const start=atan2(R[a]-X,R[a+2]-Z),a0=start/tau*count
    const u=atan2(R[b]-X,R[b+2]-Z)/tau*count
    const v=atan2(R[c]-X,R[c+2]-Z)/tau*count
    const a1=u+Math.round((a0-u)/count)*count,a2=v+Math.round((a0-v)/count)*count
    for(let j=Math.ceil(min(a0,a1,a2)-1e-6);j<=max(a0,a1,a2)+1e-6;j++){
     const k=(j+count)%count,phi=k/count*tau,x=sin(phi),z=cos(phi)
     const ax=(R[a]-X)*z-(R[a+2]-Z)*x,bx=(R[b]-X)*z-(R[b+2]-Z)*x,cx=(R[c]-X)*z-(R[c+2]-Z)*x
     const det=(bx-ax)*(h-f)-(cx-ax)*(g-f)
     if(abs(det)<1e-9)continue
     const V=(cx*f-ax*h)/det,W=(ax*g-bx*f)/det,U=1-V-W
     if(min(U,V,W)<-.0003)continue
     const depth=x*(R[a]*U+R[b]*V+R[c]*W-X)+z*(R[a+2]*U+R[b+2]*V+R[c+2]*W-Z)
     if(depth<=0||samples[k]&&samples[k][6]>=depth)continue
     samples[k]=[a,b,c,U,V,W,depth]
    }
   }
   for(let j=0;j<count;j++){
    const p=samples[j]
    if(!p){ids.push(-1);stats.misses++;continue}
    const [a,b,c,u,v,w0]=p,y=B[a+1]*u+B[b+1]*v+B[c+1]*w0
    const span=body?trunkPart(y):rig[id].cuts.length?segmentAt(id,y):id
    const index=allocate(col,l,(body?220:leg?145:82)*j/count,height,span,arm||body)
    const ease=leg?S(1.6,14,abs(R[a]*u+R[b]*v+R[c]*w0))*.83+.17:1
    anchors.push(index*3,a,b,c,u,v,w0,ease*offset*(rolled?1.47:denim?1.17:1))
    ids.push(index)
   }
  }
  for(let j=1;j<seq.length;j++)for(let i=0;i<count;i++){
   const a=(j-1)*count+i,b=(j-1)*count+(i+1)%count
   quad(ids[a],ids[b],ids[a+count],ids[b+count])
  }
  stats.rings++;const name=arm?'turned cuffs':body?'shirttail':'leg turn-ups'
  if(!stats.parts.includes(name))stats.parts.push(name)
 }
 function build(){
  const I=surface.triangles
  edges=[[],[],[],[],[],[],[]]
  for(let j=0;j<I.length;j+=3){
   const i=I[j],id=reg[i],y=B[3*i+1]
   if(id===3&&y>=180&&y<278||id>=1&&id<=2&&y>=114&&y<=279||id>=5&&id<=6&&y>=250&&y<330)edges[id].push(j)
  }
  if(top!=='none'&&top!=='sailor'){
   for(const id of [1,2])binding(id,top,up,upper)
   if(['classic','tunic','ribbon'].includes(top))shirtFront()
   if(top==='storm')for(const d of [-1,1]){
    // Separate overlapping leaves of the V, mitred around the knot.
    patch('folded sailor bib',30,16,false,true,(u,v,i,j)=>{
     const x=.39+u*23.35,neck=122.83-8.52*u**1.89
     const edge=142.98-x*1.01,h=lerp(neck,edge,v)
     const gap=min(edge-h,2.2*(23.74-x))
     const lift=S(0,.77,gap)*(.34+.75*v+.42*sin(v*pi)*sin(u*pi))
     const tape=bell((gap-1.49)/.52)+bell((gap-3.4)/.46)
     const tint=extra.set(upper[2]).lerp(colour.set(up?upper[3]:'#dadce7'),min(1,tape)*.83).getHex()
     return [d*x,h,lift,tint,.73+.28*S(0,.96,gap),gap-.75]
    })
   }
   if(top==='tunic'||(top==='tee'||top==='storm')&&!fit.skirt)binding(3,top,up,upper,true)
   if(up===1&&['tee','classic','ribbon','tunic'].includes(top)){
    pocket(17.23,145.8,top==='tee'?8.12:8.89,19.58,false,true,top==='tunic',top==='tee'||top==='ribbon')
    if(top==='tunic')pocket(-17.23,145.8,8.89,19.58,false,true,true)
   }
   if(top==='storm'&&(up===1||up===3)||top==='gym'&&up===1||top==='tee'&&up===3)badge(20,top==='gym'?146:142,4.95)
   if(top==='tunic'&&up===3||top==='classic'&&up===3)for(const d of [-1,1]){
    patch('vest binding',5,25,false,true,(u,v,i)=>[
     d*(1.49+16.48*v+2.41*u),142.63-17.51*v+.89*u,.76*sin(pi*u)+.19, i===3?upper[3]:upper[1],i===0?.48:1])
   }
  }else if(top==='sailor'&&(up===1||up===3))badge(22,146,up===1?3.38:4.6)
  if(!fit.skirt&&bottom!=='none'){
   for(const id of [5,6])binding(id,bottom,down,lower)
   for(const d of [-1,1]){
    const jean=bottom==='denim',cargo=bottom==='classic'&&down===3
    if(jean||bottom==='classic'){
     if(top!=='tunic'){
      if(jean&&down===1)pocket(d*25.4,234.4,10.24,24.57,false,false,false,true)
      else slashPocket(d,jean)
     }
     if(jean)pocket(d*22.2,241.1,11.9,26.98,true,false,down===1)
     else if(top!=='tunic')slashPocket(d,false,true)
     if(cargo&&top!=='tunic')pocket(d*30.14,248.1,7.97,17.1,false,false,true)
    }else if(bottom==='gym'&&down===2&&top!=='tunic'){
     patch('zip pocket',5,17,false,false,(u,v,i)=>[d*(29.9+7.2*v+1.62*u),234.8+24.1*v,.21+.32*sin(pi*u),
      i===2||i===3?lower[2]:lower[1],i===2?1.33:i===3?.58:.93])
    }
   }
  }else if(fit.skirt&&down===1&&top!=='tunic'){
   const y=bottom==='indigo'?217:198
   patch('skirt tab',12,6,false,false,(u,v,i,j)=>[10+17*u,y-2.42+v*4.64+(1-u)*.61,
    .28+sin(u*pi)*.77,j===1||j===5?lower[3]:lower[1],j===6?.42:1.06])
  }
 }
 function rebuild(f,token){
  version=surface.version;tag=token;fit=f
  top=fit.outerTop;bottom=fit.outerBottom;up=cutNumber(fit,true);down=cutNumber(fit,false)
  upper=wardrobeYarn(fit,true,up);lower=wardrobeYarn(fit,false,down)
  Object.assign(stats,{panels:0,misses:0,rings:0,parts:[]});stats.builds++
  anchors=[];faces=[];colors=[];uv=[];stitches=[];sectionsAt=[]
  if(top!=='none'&&(top!=='sailor'||up)||bottom!=='none'&&(!fit.skirt||down))build()
  pins=Float32Array.from(anchors)
  const g=new T.BufferGeometry(),attribute=(a,n)=>new T.Float32BufferAttribute(a,n)
  g.setAttribute('color',attribute(colors,3));g.setAttribute('uv',attribute(uv,2));g.setAttribute('sewn',attribute(stitches,1))
  points=new T.BufferAttribute(new Float32Array(colors.length),3).setUsage(T.DynamicDrawUsage)
  g.setAttribute('position',points)
  g.setAttribute('normal',new T.BufferAttribute(new Float32Array(colors.length),3).setUsage(T.DynamicDrawUsage))
  g.setIndex(faces)
  mesh.geometry.dispose();mesh.geometry=g
  stats.vertices=points.count;stats.triangles=faces.length/3
  mesh.visible=!!faces.length
  faceGrid=edges=anchors=faces=colors=uv=stitches=sectionsAt=null
 }
 function pose(f){
  const token=f.key+':'+patternTag(f)+':'+(s.palette||0)
  if(version!==surface.version||token!==tag)rebuild(f,token)
  if(!mesh.visible)return
  const dst=points.array
  let moved=false
  for(let j=0;j<pins.length;j+=8){
   const n=pins[j],a=pins[j+1],b=pins[j+2],c=pins[j+3],u=pins[j+4],v=pins[j+5],w=pins[j+6],h=pins[j+7]
   for(let i=0;i<3;i++){
    const value=u*P[a+i]+v*P[b+i]+w*P[c+i]+(u*N[a+i]+v*N[b+i]+w*N[c+i])*h
    if(!moved&&abs(dst[n+i]-value)>.002)moved=true
    if(moved)dst[n+i]=value
   }
  }
  if(moved){points.needsUpdate=true;updateSurfaceNormals(mesh.geometry)}
 }
 return {mesh,stats,pose,get pins(){return pins}}
}
