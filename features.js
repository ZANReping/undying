// Map one surface path to the nearby facial structures in the original
// bind pose. The surface mesh still owns the full path. Each moving rim
// only needs the nearest contact, the local tangent and its strength.
function faceContacts(T){
 const rim=[new T.Vector4(),new T.Vector4()],oral=new T.Vector4()
 const axes=[new T.Vector2(),new T.Vector2(),new T.Vector2()]
 const sites=[rim[0],rim[1],oral]
 const targets=[[299.35,71.6,11.2],[329.65,71.6,11.2],[314.57,91.09,8],[318,91,7],[310,91,7]]
 const load=new Float32Array(5)
 let last,rev=-1,len=-1,detail
 function update(){
  if(last===s.marks&&rev===markRevision&&len===s.marks.length&&detail===s.detail)return
  last=s.marks;rev=markRevision;len=last.length;detail=s.detail
  for(const v of sites)v.set(0,0,0,0)
  for(const v of axes)v.set(1,0)
  load.fill(0)
  for(const m of last){
   if(m.p!==0||m.back||m.cut||m.hair||m.cloth||m.cap||m.globe||m.cranial||
    !Number.isFinite(m.x)||!Number.isFinite(m.y))continue
   const path=m.trace?.length?m.trace:[[m.x,m.y,29,1]]
   for(let j=0;j<targets.length;j++){
    const [x,y,r]=targets[j]
    let a=path[0],d=Infinity,hx=0,hy=0,w=0,ax=1,ay=0
    for(const b of path){
     if(!a||!b){a=b;continue}
     const u=b[0]-a[0],v=b[1]-a[1],l=u*u+v*v
     const t=clamp(((x-a[0])*u+(y-a[1])*v)/(l||1),0,1)
     const px=a[0]+u*t,py=a[1]+v*t,h=(x-px)**2+(y-py)**2
     if(h<=d&&(a[2]==null||lerp(a[2],b[2],t)>16)){
      d=h;hx=px;hy=py;w=lerp(a[3]??1,b[3]??1,t)
      if(l>.0001){ax=u/Math.sqrt(l);ay=v/Math.sqrt(l)}
     }
     a=b
    }
    if(d>r*r*8)continue
    load[j]=Math.min(1,load[j]+Math.exp(-d/(r*r))*(m.i===2?.86:.53))
    if(!detail||j>2)continue
    // Skip an impact that only reached a neighbouring cheek or chin.
    const k=footSoft(.0,.95,w)*(1-footSoft(j===2?4.2:6.37,j===2?7.5:10.7,Math.sqrt(d)))
    if(k>.001&&k>=sites[j].w){
     sites[j].set(hx-314,52+(hy-60)/.955,m.i,k)
     axes[j].set(ax,ay)
    }
   }
  }
  contacts.revision++
 }
 const contacts={rim,oral,axes,load,revision:0,update}
 return contacts
}

// The visible part of each globe is a spherical cap in the original
// facial topology. The adjacent eyelid rolls over this cap. The mapping
// of the original iris rotates in 3D about its centre, never the lashes.
const opticalRadius=9.22
function lidPinWeight(u,pin){
 return pin.y?1+pin.y*(.52*Math.exp(-4.94*(u-pin.x)**2)-.371):1
}
function lidSection(band,x,face){
 const d=Math.abs(x-.46),side=+(x>.46),u=clamp((d-15.18)/7.27,-1,1),a=1-u*u,end=63.82-.76*u
 const seam=lerp(end+1.21-.218*u+(1.53-.095*u)*a,67.21-1.12*u-(1.21-.23*u)*a,face.lidPress.getComponent(side))
 const shut=face.eyes[side],grip=face.uniforms.lidGrip.value
 const w0=lidPinWeight(u,face.pins[2*side]),w1=lidPinWeight(u,face.pins[2*side+1])
 band.upper=lerp(end-2.53*a,seam,shut)+a*grip.getComponent(2*side)*w0
 band.lower=lerp(end+5.43*a**.66,seam,shut)+a*(grip.getComponent(2*side+1)*w1-.84*shut*(1-shut))
}
function makeFeatures(T,scan,source,stamp,locks){
 const {n,src,region,tris}=scan
 const skin=typeof wardStream!=='undefined'&&wardStream?wardStream.load('skin'):new T.TextureLoader().load('data:image/png;base64,'+scanRefinement.skin)
 skin.flipY=false;skin.colorSpace=T.SRGBColorSpace;skin.anisotropy=2
 // Each side has a live orbital displacement in skull coordinates.
 // x/y are the load on the two tangent axes, z is lid expansion and
 // w is the fraction of the globe still supporting the open lids.
 const sockets=[new T.Vector4(0,0,0,0),new T.Vector4(0,0,0,0)]
 const eyes=new T.Vector2(),absent=new T.Vector2(),rotation=new T.Matrix3(),mouth=new T.Vector3()
 const contacts=faceContacts(T)
 const face={sockets,contacts,orbitCenters:[new T.Vector3(),new T.Vector3()],eyes:[0,0],open:0,tension:0,lip:0,bite:0},clenched={value:0}
 const zone=new Float32Array(n),globe=[],lips=[],forehead=[],corners=new Map(),cornerAt=new Array(n)
 const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)}
 // Values are in the orthogonal projection of the original 123.glb.
 // Keep the raised hair strands and the outside corners out of the lid.
 for(let i=0;i<n;i++){
  // Closing the hairline also stitches tiny boundary loops at the
  // brows and outer lashes. Their new centres share the skin motion.
  if(region[i]!==0||locks[i]>0)continue
  const j=i*8,x=src[j],y=src[j+1],z=src[j+2],p=Math.abs(x-.46)
  if(p>2&&p<24&&y>40&&y<67&&z>24){
   // Draw the inner end of the original brow down and towards the
   // bridge. Use only welded position, so split UVs never tear.
   const bridge=smooth(20,7,p)
   const w=smooth(2,7,p)*smooth(24,19,p)*smooth(40,52,y)*smooth(66.6,54.5,y)
     *smooth(24,30,z)*smooth(45.3-.23*p,38.93-.23*p,z)*smooth(.5,-.74,locks[i])
   if(w>.001)forehead.push({i,dx:-Math.sign(x-.46)*w*(.125+.549*bridge),dy:w*(2.41*bridge+3.236)})
  }
  if(p>17&&p<35&&y>51&&y<75&&z>21&&z<41){
   // The outside lashes cross a second (hair) UV chart. Shorten only
   // the lash tips and move all copies of each seam vertex together.
   const key=x+'/'+y+'/'+z,u=src[j+3]*2048,v=src[j+4]*2048
   if(!corners.has(key))corners.set(key,{p,y,z,indices:[],wing:false,dx:0,dy:0,base:0,slope:0,side:x<.46?0:1})
   const q=corners.get(key)
   q.indices.push(i);cornerAt[i]=q
   if(u<325&&v>250&&v<420&&y>59.83&&y<65.6&&z<34)q.wing=true
  }
  if(y>55&&y<75&&p<27.8&&p>4.2&&z>17){
   const u=clamp((p-15.18)/7.27,-1,1),a=1-u*u
   const end=63.82-.76*u,top=end-2.53*a,bottom=end+5.43*a**.66
   const edge=smooth(4.89,7.8,p)*smooth(26.47,23.18,p)
   const depth=smooth(17,23,z)*smooth(38.09-.208*p,36.5-.203*p,z)
   const edgeFloor=Math.max(bottom,67.2-1.12*u)
   const m=edge*depth*smooth(top-6.95,top-4.56,y)*smooth(edgeFloor+4.45,edgeFloor+1.26,y)
   if(m<.0001)continue
   zone[i]=m
   const px=p-8.4,py=y-60.5
   const height=Math.sqrt(Math.max(8,22.6**2-px*px-py*py))
   // A broad depth falloff displaces skin only. A stronger pigment
   // mask is needed where the original crease runs into the fringe.
   const wrap=edge*smooth(17,23,z)*smooth(38.13-.215*p,33.95-.226*p,z)
   // Fit a second contour across the socket using the measured brow
   // and cheek rows of 123.glb. A closed eyelid is continuous with
   // the cheeks; the spherical globe is only used in the aperture.
   const du=p-14,brow=33.77-.327*du-.008*du*du
   const cheek=29.33-.43*du-.0103*du*du
   const closed=lerp(brow,cheek,smooth(54.8,70.6,y))+.462*a*Math.exp(-(((y-64.4)/3.47)**2))
   const closedX=clamp(.414+.0213*du+.00187*du*du,.245,.73)
   const closedY=.014+.012*du+.081*a*Math.sin((y-64.5)*.43)
   const lidNormal=[Math.sign(x-.46)*closedX,closedY,Math.sqrt(Math.max(.18,1-closedX*closedX-closedY*closedY))]
   // The centre closes below the lower pole of the iris centre.
   // The corners move as well, less at the outer canthus. Keep in
   // sync with lidShader below (one definition for both materials).
   const seam=end+1.21-.218*u+(1.53-.095*u)*a
   // The aperture falloffs belong to the scan. Only the margins and
   // the crease move over this field during a blink.
   const distance=Math.min(y-top,bottom-y)
   globe.push({i,j,m,wrap,top,bottom,z,closed,lidNormal,side:x<.46?0:1,seam,
    arch:clamp((bottom-top)/5.4,0,1),falloff:wrap*smooth(-4.39,-2.39,bottom-y),
    openWeight:smooth(-5.95,-2.14,distance),shutWeight:smooth(-3.55,.55,distance),
    skinWeight:.94+.06*smooth(-.58,-2.53,distance),orbital:smooth(-1.25,-5.17,y-top)*1.14,
    attach:0,pressed:67.21-1.12*u-(1.21-.23*u)*a,arc:a,
    orb:8.5+height,nx:Math.sign(x-.46)*(px-4.87)/18.25,ny:(py-3.55)/18.25,nz:height/22.6})
  }else if(p<11.5&&y>76&&y<93&&z>21){
   const w=smooth(21,26,z)*smooth(10.8,6.25,p)*smooth(76.2,79.6,y)*smooth(93,89.8,y)
   if(w<.0001)continue
   zone[i]=-w;lips.push({i,j,w})
  }
 }
 // Fit the outer lashes independently of the nearby fringe. Fit the tips
 // to the orbital curve, then bound the displacement gradient on the
 // welded surface. Unconnected strands never pull on one another.
 const edges=[],tips=[],seen=new Set(),pull=new Float32Array(n*2)
 for(const q of corners.values()){
  if(!q.wing)continue
  const {p,y,z}=q
  const w=smooth(20.15,23.57,p)*smooth(25.48,29.31,z)*smooth(59.83,61.23,y)*smooth(65.6,64.95,y)
  q.base=w*Math.min(0,28.94-.46*(p-19)-z)*.91
  q.slope=w*.72
  q.dx=(q.side?-1:1)*w*Math.max(0,p-21.68)*.54
  q.dy=-w*Math.max(0,y-62.47)*.82
 }
 for(let i=0;i<tris.length;i++){
  const a=cornerAt[tris[i]],b=cornerAt[tris[i%3===2?i-2:i+1]]
  if(!a||!b||a===b)continue
  const u=a.indices[0],v=b.indices[0],key=Math.min(u,v)*n+Math.max(u,v)
  if(seen.has(key))continue
  seen.add(key)
  const d=Math.hypot(a.p-b.p,a.y-b.y,a.z-b.z)
  edges.push({a,b,max:.91*d})
 }
 // Solve once for both eyelid positions. Their linear interpolation
 // stays within the same bound throughout each blink.
 for(let pass=0;pass<88;pass++)for(const {a,b,max} of edges){
  const x=b.dx-a.dx,y=b.dy-a.dy,z=b.base-a.base,s=b.slope-a.slope
  const delta=x*x+y*y+Math.max(z*z,(z-s)*(z-s))
  if(delta<=max*max)continue
  const weight=.5*(1-max/Math.sqrt(delta))
  a.dx+=x*weight;b.dx-=x*weight
  a.dy+=y*weight;b.dy-=y*weight
  a.base+=z*weight;b.base-=z*weight
  a.slope+=s*weight;b.slope-=s*weight
 }
 for(const q of corners.values()){
  if(!q.base&&!q.slope)continue
  tips.push(q)
  for(const i of q.indices){
   pull[2*i]=q.dx;pull[2*i+1]=q.dy
  }
 }
 const relief=new Float32Array(n)
 const surfaceNormals=new Float32Array(n*3)
 // Limits on the original welded edges handle the moving orbital fold
 // as well as the static lash root. UV copies share a single displacement.
 const welded=[],roots=Array.from(corners.values())
 for(const {a,b,max} of edges){
  if(max>1.86||(!zone[a.indices[0]]&&!zone[b.indices[0]]))continue
  welded.push(a.indices[0],b.indices[0],1.51*max)
 }
 const margins=new Float64Array(welded)
 // Once a complete sweep has no correction, further passes give the
 // same sealed lash line. Keep the original edge order and precision.
 function sealMargins(){
  for(let pass=0;pass<4;pass++){
   let adjusted=false
   for(let k=0;k<margins.length;k+=3){
    const i=margins[k],j=margins[k+1],limit=margins[k+2]
    const dz=relief[i]-relief[j]
    if(Math.abs(dz)<=limit)continue
    const delta=.5*(dz-Math.sign(dz)*limit)
    relief[i]-=delta;relief[j]+=delta;adjusted=true
   }
   if(!adjusted)break
  }
 }
 // The hair field can change sharply on a tiny triangle at a
 // temple. Limit brow motion on welded edges, once in the bind pose.
 for(const q of forehead){
  const anchor=cornerAt[q.i]
  if(anchor)anchor.brow=q
  q.x=pull[2*q.i];q.y=pull[2*q.i+1]
 }
 const outer=edges.filter(({a,b})=>a.brow||b.brow)
 for(let pass=0;pass<12;pass++)for(const e of outer){
  const a=e.a.brow,b=e.b.brow
  const x=(a?.dx||0)-(b?.dx||0),y=(a?.dy||0)-(b?.dy||0)
  const limit=.842*e.max,r=x*x+y*y
  if(r<=limit*limit)continue
  const w=(1-limit/Math.sqrt(r))*(a&&b ? .5 : 1)
  if(a){a.dx-=w*x;a.dy-=w*y}
  if(b){b.dx+=w*x;b.dy+=w*y}
 }
 for(const q of forehead){
  const a=cornerAt[q.i]?.brow
  if(a){q.dx=a.dx;q.dy=a.dy}
 }
 // Transport each welded margin in place. The attachment tapers out
 // before the brow and the cheek. Free globes carry no skin with them.
 const orbital=[],foreheadAt=new Map(forehead.map(q=>[q.i,q]))
 for(const q of globe){
  const {i,j,side,wrap}=q
  const x=src[j]-.46-(side?15.18:-15.18),y=src[j+1]-64.68
  const band=smooth(.004,.713,q.m)*wrap*smooth(2.77,.69,x*x/58+y*y/36)*smooth(.32,-.48,locks[i])
  q.ox=pull[2*i];q.oy=pull[2*i+1]
  if(band<.001)continue
  const a=foreheadAt.get(i)
  q.attach=band
  orbital.push({i:2*i,x:pull[2*i],y:pull[2*i+1],side,w:band,a,
   wide:x*.159,rise:Math.tanh(y*.356)*2.05})
 }
 // Build this adjacency only for a physical pull. Weld UV splits in
 // bind space. Limit all three components of the displacement together,
 // otherwise a nearly vertical triangle can stretch at the outside lash.
 function orbitalConstraints(){
  const key=new Map(),alias=new Int32Array(n),copy=[[],[]],pairs=[[],[]]
  alias.fill(-1)
  for(const q of globe){
   const {i,j,side}=q
   const k=src[j]+'/'+src[j+1]+'/'+src[j+2]
   if(key.has(k))copy[side].push(i,key.get(k))
   else key.set(k,i)
   alias[i]=key.get(k)
  }
  for(let k=0;k<tris.length;k++){
   const i=alias[tris[k]],j=alias[tris[k%3===2?k-2:k+1]]
   if(i<0||j<0||i>=j)continue
   const a=i*8,b=j*8
   const r=(src[a]-src[b])**2+(src[a+1]-src[b+1])**2+(src[a+2]-src[b+2])**2
   if(r<7.8)pairs[+(src[a]>.46)].push(i,j,1.157*r)
  }
  return pairs.map((p,i)=>({edges:new Float32Array(p),copy:copy[i]}))
 }
 let network,projected=false
 function constrainSocket({edges,copy}){
  for(let pass=0;pass<9;pass++){
   let error=0
   for(let k=0;k<edges.length;k+=3){
    const a=edges[k],b=edges[k+1],i=2*a,j=2*b
    const dx=pull[i]-pull[j],dy=pull[i+1]-pull[j+1],dz=relief[a]-relief[b]
    const d=dx*dx+dy*dy+dz*dz,limit=edges[k+2]
    if(d<=limit)continue
    const t=.5*(1-Math.sqrt(limit/d))
    pull[i]-=dx*t;pull[j]+=dx*t
    pull[i+1]-=dy*t;pull[j+1]+=dy*t
    relief[a]-=dz*t;relief[b]+=dz*t
    error=Math.max(error,t)
   }
   if(error<.014)break
  }
  for(let i=0;i<copy.length;i+=2){
   const a=copy[i],b=copy[i+1]
   relief[a]=relief[b]
   pull[2*a]=pull[2*b];pull[2*a+1]=pull[2*b+1]
  }
 }
 // Duplicate UVs need only the final welded height, not a second
 // deformation pass. Keep the sparse list out of the inner lid loop.
 const rimCopies=roots.filter(q=>q.indices.length>1)
 let prevMouth='',prevEyes=''
 // A sub-pixel residual from the contact solver can keep a facial
 // surface dirty indefinitely. Compare to the last *rendered* values.
 // At the closest inspection scale one bucket is < 1/25 of a pixel.
 let resolution=8192
 const bucket=x=>Math.round(x*resolution)
 // The eyelid borders are shared by the physical iris, the cut-out and
 // the face normal field. Pulling a margin should never move the pupil.
 const lidGrip=new T.Vector4(),lipBias={value:0}
 const lidPin=face.lidPin=new T.Vector4(),lipPin=face.lipPin=new T.Vector4()
 // Each of the four moving margins has a separate contact coordinate.
 // Keep the single live grip for the forceps and for inspections.
 const sources=face.lidSources=Array(4).fill(null)
 const pins=face.pins=Array.from({length:4},()=>new T.Vector4(0,0,0,0))
 const pinAt=new T.Vector4(),pinLoad=new T.Vector4(),lidPress=face.lidPress=new T.Vector2()
 face.fixedLids=Array(4).fill(null)
 face.lidPreview=null
 const resting=[0,0],shape={}
 function lidShape(held,lid){
  const amount=held.upper?held.dy:-held.dy
  if(amount>0){
   const t=footSoft(0,held.upper?5.9:4.3,amount)
   shape.shut=lerp(lid,1,t)
   shape.grip=Math.sin(t*Math.PI)*(1-lid)*(held.upper?.67:-1.51)
  }else{
   const reach=held.upper?5.6:4.55,open=clamp(-amount/reach,0,1)
   shape.shut=lid*(1-open)
   const free=Math.max(0,-amount-reach*(lid-shape.shut))
   shape.grip=(held.upper?-2.02:2.21)*Math.tanh(free*.52)
  }
  return shape
 }
 face.lidRecord=(op,x,local)=>{
  const {side,upper}=op,slot=2*side+Number(!upper)
  if(op.zone!=='lid'||(upper?-local.y:local.y)<.34)return
  const data={side,upper,slot,x,dx:local.x,dy:local.y,dz:local.z}
  const other=face.fixedLids[slot^1]
  const k=lidShape(data,other?.shut??resting[side])
  return {...data,grip:k.grip,shut:k.shut,press:lidPress.getComponent(side)}
 }
 const lids=[{},{}]
 function eyelids(){
  const press=smooth(.14,.77,face.bite)
  const raised=face.alarm*(1-press)
  let key=bucket(raised)+'/'+contacts.revision+'/'+bucket(face.eyes[0])+'/'+bucket(face.eyes[1])+'/'+absent.x+'/'+absent.y+'/'+bucket(press)+'/'+lidGrip.x+'/'+lidGrip.y+'/'+lidGrip.z+'/'+lidGrip.w
  for(let i=0;i<2;i++){
   const v=sockets[i]
   if(v.z||v.w){
    const c=face.orbitCenters[i]
    key+='/'+i+','+v.x+','+v.y+','+v.z+','+v.w+','+c.x+','+c.y+','+c.z
   }
  }
  if(face.pinCount){
   key+='/'+lidPress.x+','+lidPress.y
   for(let k=0;k<4;k++)if(sources[k]){
    const pin=pins[k]
    key+='/'+k+','+pin.x+','+pin.y+','+pin.z+','+pin.w
   }
  }
  if(prevEyes===key)return
  prevEyes=key;face.eyeRevision++
  if(projected||face.pinCount){
   for(const q of globe){pull[2*q.i]=q.ox;pull[2*q.i+1]=q.oy}
   projected=!!face.pinCount
  }
  for(const q of forehead){
   const inner=smooth(21,6,Math.abs(src[8*q.i]-.46))
   pull[2*q.i]=q.x+q.dx*(press+.79*raised)
   pull[2*q.i+1]=q.y+q.dy*(press-raised*(.075+.346*inner))
  }
  for(const p of orbital){
   const k=p.i,s=sockets[p.side]
   pull[k]=p.x+(p.a?.dx||0)*press+p.w*(p.wide*s.z+.41*s.x)
   pull[k+1]=p.y+(p.a?.dy||0)*press+p.w*(p.rise*s.z+.47*s.y)
  }
  for(const q of roots)relief[q.indices[0]]=0
  for(let i=0;i<2;i++){
   const d=lids[i],shut=face.eyes[i]
   d.blend=smooth(.14,.985,shut)
   d.depth=.23+.809*press+.77*(1-shut)**1.42
   d.width=.341+.126*shut-.16*press
   d.vacancy=absent.getComponent(i)
   d.lift=lidGrip.getComponent(2*i)
   d.lower=lidGrip.getComponent(2*i+1)
   d.pin=!!(sources[2*i]||sources[2*i+1])
  }
  for(const q of globe){
   const {i,j,top,bottom,z,side,orb,nx,ny,nz,arch,orbital}=q
   const {blend,depth,width,vacancy,lift,lower:down}=lids[side]
   const seam=lerp(q.seam,q.pressed,lidPress.getComponent(side))
   const shut=face.eyes[side],y=src[j+1]
   const engaged=lids[side].pin,at=(Math.abs(src[j]-.46)-15.18)/7.27
   const aPin=pins[side*2],bPin=pins[side*2+1]
   const u=lerp(top,seam,shut)+q.arc*lift*(engaged?lidPinWeight(at,aPin):1)
   const l=lerp(bottom,seam,shut)+q.arc*(down*(engaged?lidPinWeight(at,bPin):1)-.84*shut*(1-shut))
   const v=y-u,h=l-y
   const upper=smooth(.23,-.51,v),lower=smooth(.19,-.46,h)
   const lid=Math.min(1,upper+lower)
   // The tarsal crease unrolls and fades as the margin descends. Its
   // original pigment and relief stay masked over the whole blink.
   const foldY=lerp(top-2.64+.89*(u-top)+.72*shut,u-2.78+.15*q.arc,press)
   const f=(y-foldY)/width
   const fold=Math.abs(f)>11?0:Math.exp(-f*f)*arch*depth
   const edge=Math.min(v,h)
   let amount=q.falloff*lerp(q.openWeight,q.shutWeight,blend)
   const upperPin=aPin.y&&(!bPin.y||v<=h)
   const pin=upperPin?aPin:bPin
   const load=engaged?pin.y*q.arc:0
   if(load)amount=lerp(amount,Math.max(amount,q.wrap*smooth(-2.2,-.3,edge)),load)
   const cover=blend*q.skinWeight
   const volume=.37+.17*shut
   const wall=lid?lid*(volume+(.39-.19*shut)*Math.exp(-(((edge+.62)/.64)**2))):0
   // A slight roll just above the lash, then the shallow lid seal.
   // Kept in skin space: changing the lighting cannot reveal a patch.
   const roll=(v+.87)/.74,join=v/.41
   const bead=blend&&Math.abs(roll)<11?.143*Math.exp(-roll*roll)*q.arc:0
   const seal=blend&&Math.abs(join)<11?.076*Math.exp(-join*join)*q.arc:0
   const rimHeight=blend?bead-seal-.16*fold+(press?.225*press*q.arc*Math.exp(-((h/2.25)**2)):0):0
   // The skin is continuous around a recessed bed. The fitted globe
   // fills it without cutting a hole through the head or the lashes.
   const hollow=smooth(-.14-.19*vacancy,.91+.76*vacancy,edge)*arch*(1-blend*.895)
   const rimLoad=sockets[side]
   const cup=vacancy?smooth(-.32,3.57,edge)*2.91*(1-.716*rimLoad.w):0
   relief[i]=(lerp(orb+wall+orbital-.183*fold,q.closed+rimHeight,blend)-z-(1.31+cup)*hollow)*amount
   if(q.attach)relief[i]+=1.56*rimLoad.z*q.attach
   const k=i*3
   const rim=Math.abs(edge)>6.1?0:.117*Math.exp(-((edge/.55)**2))*(v<h?1:-1)
   surfaceNormals[k]=lerp(Math.sign(src[j]-.46)*Math.abs(src[j]-.46)*.021,nx,amount)
   surfaceNormals[k+1]=lerp((y-62)*.012,ny,amount)+rim-.284*fold*f
   surfaceNormals[k+2]=lerp(1,nz,amount)
   if(load){
    // Keep the clear centre fixed on the globe. Only the gripping
    // side rolls out, with the corners of the eye as fixed ends.
    const a=upperPin?v:h,D=at-pin.x
    const local=load*amount*Math.exp(-4.1*D*D-.42*(a+.48)**2)*smooth(.79,-.23,a)
    const bulge=local*(.248+pin.w)
    pull[2*i]+=pin.z*local
    relief[i]+=bulge
    surfaceNormals[k]+=1.13*D*bulge*(side?1:-1)
    surfaceNormals[k+1]+=(upperPin?1:-1)*bulge*(a+.59)
   }
   // Local displacement stays in the lid as it opens. The deeper cup
   // can recede only after the globe has left the socket.
   const hit=contacts.rim[side]
   if(hit.w>0){
    const X=src[j]-hit.x,Y=y-hit.y,D=X*X+Y*Y
    const sharp=hit.z===0||hit.z===7
    const dir=contacts.axes[side],across=Y*dir.x-X*dir.y
    const ridge=Math.exp(-D/16)*hit.w*amount
    const split=sharp?.41*Math.exp(-across*across/.51):hit.z===4||hit.z===6?.68*Math.exp(-D/2.26):0
    const swell=(hit.z===2?.59:.34)*Math.exp(-((edge+.46)**2)/2.86)
    const delta=ridge*(swell-split-.36*vacancy*hollow)
    relief[i]+=delta
    surfaceNormals[k]+=.14*delta*X
    surfaceNormals[k+1]+=.14*delta*Y
   }
   if(vacancy){
    surfaceNormals[k]-=(src[j]-.46-(side?1:-1)*14.7)*.117*hollow
    surfaceNormals[k+1]-=(y-64.6)*.264*hollow
   }
   if(cover>0){
    for(let j=0;j<3;j++)surfaceNormals[k+j]=lerp(surfaceNormals[k+j],q.lidNormal[j],cover)
    surfaceNormals[k+1]+=cover*(1.21*bead*roll-1.84*seal*join-.29*fold*f)
   }
   if(rimLoad.z>0&&q.attach&&edge<1.07){
    // Project the margin onto the compressed globe in head space.
    // Only the lid is constrained. The recessed socket stays behind it.
    const center=face.orbitCenters[side],t=2*i
    const dx=(src[j]+pull[t])*.956-center.x
    const dy=(y-52+pull[t+1])*.955-center.y
    const dz=(z+relief[i])*.935-center.z
    const sx=dx/(1-.032*rimLoad.z),sy=dy/(1-.116*rimLoad.z),sz=dz/(1+.063*rimLoad.z)
    const dist=Math.sqrt(sx*sx+sy*sy+sz*sz)
    if(dist<opticalRadius+.4){
     const pad=q.attach*smooth(1.07,-.44,edge)*smooth(.015,.62,rimLoad.z)
     const strain=Math.min(.479,(opticalRadius+.4-dist)/Math.max(.76,dist))*pad
     pull[t]+=dx*strain/.956
     pull[t+1]+=dy*strain/.955
     relief[i]+=Math.max(-.73,dz)*strain/.935
     surfaceNormals[k]+=.079*dx*strain
     surfaceNormals[k+1]+=.079*dy*strain
    }
   }
  }
  for(const {indices,base,slope,side} of tips){
   const delta=base-slope*face.eyes[side]
   for(const i of indices){
    const lid=zone[i]>0?relief[i]:0
    relief[i]=Math.min(lid,delta+Math.max(0,lid))
   }
  }
  sealMargins()
  for(let i=0;i<2;i++)if(sockets[i].z>0){
   network??=orbitalConstraints()
   constrainSocket(network[i]);projected=true
  }
  for(const {indices} of rimCopies){
   for(let k=1;k<indices.length;k++)relief[indices[k]]=relief[indices[0]]
  }
 }
 function oral(){
  const key=[bucket(face.open),bucket(face.tension),bucket(face.lip),bucket(face.bite),bucket(face.blank),face.bias,contacts.revision,...lipPin.toArray()].join('/')
  if(key===prevMouth)return
  prevMouth=key;face.mouthRevision++
  setLipSurface(face,lips,src)
 }
 // Iris tracking is independent of the face mesh, even on display
 // frames between two updates of a resting carrier.
 face.trackGaze=()=>{
  const f=faceState,last=slackFace.drawn,passive=isDown()
  if(!passive){
   // Save the angles actually sampled by both eyes. A reflex can roll
   // them well outside the usual tracking range. Limit voluntary gaze
   // only, so the passive spring can travel back through the full arc.
   const gx=clamp(gaze.x+f.leadX,-1,1),gy=clamp(gaze.y+f.leadY,-1,1)
   const limit=Math.min(1,1.19/Math.max(.01,Math.hypot(gx,gy)))
   const roll=simulation.machine?.current?.distress||0,blank=face.blank
   last.x=gx*limit*(1-blank)*(1-roll)
   last.y=lerp(lerp(gy*limit*(gy<0?.096:.126),.21*.065,blank),loadExpression.pitch,roll)/.126
  }
  const direction=passive&&slackFace.active?slackFace:last
  const a=-direction.x*.165,b=direction.y*.126
  const c=Math.cos(a),sA=Math.sin(a),r=Math.cos(b),t=Math.sin(b)
  rotation.set(c,0,sA,sA*t,r,-c*t,-sA*r,t,c*r)
 }
 face.update=(lidPreview=null,bitePreview=false)=>{
  const f=faceState,passive=isDown()
  // Passive lids and a relaxed jaw remain poseable with a precision
  // grip. A missing eye still uses its existing socket/seal animation.
  const last=slackFace.drawn,relaxing=passive&&slackFace.active
  const tone=relaxing?slackFace.tone:0
  const record=!passive&&lidPreview==null&&!bitePreview
  const blank=s.motion?f.vacant:[0,.34,1][missingHemispheres()]
  // Relax the raised corners of the resting mouth. Use the same seam
  // for geometry, dental arches, shader and precision hit tests.
  face.blank=face.uniforms.defocus.value=passive?lerp(last.blank,.827,tone):blank
  contacts.update()
  const hurtAt=contacts.load
  const held=face.pincer
  lidGrip.set(0,0,0,0)
  lidPin.set(0,0,0,0);lipPin.set(0,0,0,0)
  const pinning=held?.zone==='lid'
  const gripSlot=pinning?held.side*2+Number(!held.upper):-1
  face.pinCount=0
  for(let k=0;k<4;k++){
   const record=gripSlot===k?held:face.lidPreview?.slot===k?face.lidPreview:face.fixedLids[k]
   const pin=pins[k]
   sources[k]=record
   if(record){
    const stretch=Math.hypot(record.dx,record.dy,record.dz||0)
    pin.set(clamp((Math.abs(record.x-.46)-15.18)/7.27,-.89,.89),smooth(0,3.1,stretch),
     .79*Math.tanh(.35*record.dx),.48*Math.tanh(.49*(record.dz||0)))
    if(gripSlot===k||!face.pinCount)lidPin.copy(pin)
    if(gripSlot!==k)lidGrip.setComponent(k,record.grip)
    face.pinCount++
   }else if(pin.y)pin.set(0,0,0,0)
   pinAt.setComponent(k,pin.x);pinLoad.setComponent(k,pin.y)
  }
  const grip=!passive&&missingHemispheres()<2?(bitePreview?1:f.clench||0):0
  const bite=passive?last.bite*(1-tone):grip+.58*grip*(1-grip)
  face.alarm=passive?(last.alarm||0)*(1-tone):f.alarm*(1-blank)
  if(record)last.alarm=face.alarm
  const strain=passive?0:simulation.machine?.current?.distress||0
  const stress=passive?last.tension*(1-tone):Math.max(bite,.82*strain,.88*face.alarm,(1-blank)*clamp(f.stress*.9+.65*reaction.pull+.84*f.flinch+.44*bite,0,1))
  for(let i=0;i<2;i++){
   const d=i?1:-1,hurt=hurtAt[i]
   const droop=absent.getComponent(i)*.324
   let lid=last.lids[i]
   if(!passive){
    const flinch=f.flinch*(reaction.side===d?1.28:.82)
    const natural=clamp(f.blink+d*waking.skew+flinch+.21*(bitePreview?0:Math.max(0,stress-face.alarm))+.56*hurt,0,1)
    const active=Math.max(lidPreview??lerp(lerp(natural,loadExpression.blink,strain),1,droop),smooth(.06,.552,bite))
    lid=lerp(active,lerp(.258+d*.018+.09*hurt,1,droop),blank)
    if(record)last.lids[i]=lid
   }else if(relaxing)lid=lerp(clamp(f.blink+d*slackFace.skew,0,1),1,droop*tone)
   // Retain each material edge independently. A second strip on the
   // same socket must never relax the first, or freeze the other eye.
   resting[i]=lid
   const up=sources[2*i],down=sources[2*i+1]
   const fixedUp=up&&up!==held, fixedDown=down&&down!==held
   const base=Math.min(fixedUp?up.shut:1,fixedDown?down.shut:1)
   let shut=fixedUp||fixedDown?base:lid
   const pressure=fixedUp?up.press:fixedDown?down.press:footSoft(.14,.77,bite)
   lidPress.setComponent(i,pressure)
   if(pinning&&held.side===i){
    const shape=lidShape(held,shut)
    shut=fixedUp||fixedDown?Math.min(shut,shape.shut):shape.shut
    lidGrip.setComponent(gripSlot,shape.grip)
   }
   face.eyes[i]=shut*(1-sockets[i].w)
  }
  face.tension=stress
  face.bite=clenched.value=bite
  const lip=passive?(relaxing?slackFace.lip:last.lip):.25*bite*f.biteSide
  face.lip=clamp(hurtAt[3]-hurtAt[4]+lip,-1,1)
  const lock=1-smooth(0,.64,bite)
  face.open=passive?(relaxing?f.jaw:last.open):
   lerp(lock*clamp(f.jaw+.32*strain+stress*(.119+.061*f.breath)+.25*hurtAt[2],0,1),.244,blank)
  // Sample intrinsic motion once. Inlets, taped lids and live grips
  // remain independent constraints and must not be applied twice.
  if(record){
   last.tension=stress;last.bite=bite;last.open=face.open
   last.blank=blank;last.lip=lip;last.ready=true
  }
  let bias=0
  if(face.inlet&&!held&&!bitePreview)face.open=Math.max(face.open,face.inlet)
  const shaft=simulation.machine?.current?.axial&&axleInPlace()
  if(shaft)face.open=Math.max(face.open,.86)
  face.jaw=face.open
  if(held?.zone==='mouth'){
   const pull=held.upper?-held.dy:held.dy
   const g=face.open
   face.open=clamp(g+Math.tanh(pull*.31)*(.706-.24*bite),shaft?.86:0,1)
   // Lip eversion exposes the gums before the mandible moves. Pull
   // the chin only a little with the lower lip, never with the upper.
   const delta=face.open-g
   face.jaw=clamp(g+delta*(held.upper?.075:.346)*lock,0,1)
   bias=delta*(held.upper?-3.53:1.36)
   bias+=clamp(held.dy,-1,1)*.119
   face.lip=clamp(face.lip+.047*held.dx,-1,1)
   const w=lipWidth(face.open,stress,bite,face.blank)
   lipPin.set(clamp((held.x-.57)/w,-.86,.86),(held.upper?-1:1)*Math.max(0,delta),
    .942*Math.tanh(.32*held.dx),.81*Math.tanh(.47*(held.dz||0)))
  }
  face.bias=lipBias.value=bias
  mouth.set(face.open,stress,face.lip);eyes.set(...face.eyes)
  face.trackGaze()
  // During a long pull the tension spring can change a lid by less
  // than 0.015 model units. Retain subpixel changes until the next
  // bucket. Never coarsen a blink, inspection or facial interaction.
  const scale=(grab&&s.far!==false||simulation.webLoad&&!dialog.open&&!face.pinCount)&&
   !held&&!bite&&!f.blink&&f.flinch<.18&&
   !waking.active&&lidPreview==null&&grab?.n!==spine.head&&grab?.n!==spine.neck&&
   (simulation.controls?.state.distance??1000)>530?512:8192
  if(scale!==resolution){prevMouth=prevEyes='';resolution=scale}
  eyelids();oral()
 }
 // Orbit, eyebrow and eyelash welding touch more vertices than the
 // visible aperture. Include them all in the local expression cache.
 face.eyeRevision=face.mouthRevision=0
 // A sewn eye wrap presses the lash tips beneath its inner surface.
 // All copies of a welded vertex must use the same side of the cloth.
 face.lashTips=new Set()
 for(const q of roots)if(q.wing)for(const i of q.indices)face.lashTips.add(i)
 const motion=face.motion=new Uint8Array(n)
 for(const p of globe)motion[p.i]=1
 for(const p of forehead)motion[p.i]=1
 for(const p of roots)for(const i of p.indices)motion[i]=1
 for(const p of lips)motion[p.i]=2
 face.zone=zone;face.pull=pull;face.relief=relief;face.surfaceNormals=surfaceNormals
 // A moving margin is not tied to the triangle where the grip began.
 // Intersect its material coordinates with the actual scanned triangles
 // once per sample. Their weighted posed positions close the inner wall
 // and locate the forceps, even when a lip turns away from the camera.
 let tiles
 // A strip can continue onto the stationary forehead or cheek. Keep
 // those triangles out of picking, sockets and the oral cavity.
 function lidBacking(i){
  if(region[i]!==0||locks[i]>0)return false
  const j=i*8,p=Math.abs(src[j]-.46),y=src[j+1],z=src[j+2]
  return p>3&&p<28&&y>50&&y<81&&z>17&&z<38.09-.208*p
 }
 face.margin=(out,x,y,backing=false)=>{
  if(!tiles){
   tiles=new Map()
   for(let i=0;i<tris.length;i+=3){
    const a=tris[i],b=tris[i+1],c=tris[i+2]
    const extra=!zone[a]||!zone[b]||!zone[c]
    if(extra&&(!lidBacking(a)||!lidBacking(b)||!lidBacking(c)))continue
    const x0=src[a*8],y0=src[a*8+1],x1=src[b*8],y1=src[b*8+1],x2=src[c*8],y2=src[c*8+1]
    const ux=x1-x0,uy=y1-y0,vx=x2-x0,vy=y2-y0,area=ux*vy-uy*vx
    if(Math.abs(area)<1e-7)continue
    const tri={a,b,c,extra,x0,y0,ux:ux/area,uy:uy/area,vx:vx/area,vy:vy/area}
    for(let u=Math.floor(Math.min(x0,x1,x2));u<=Math.max(x0,x1,x2);u++)
     for(let v=Math.floor(Math.min(y0,y1,y2));v<=Math.max(y0,y1,y2);v++){
      const key=u+v*64
      if(!tiles.has(key))tiles.set(key,[])
      tiles.get(key).push(tri)
     }
   }
  }
  const candidates=tiles.get(Math.floor(x)+64*Math.floor(y))
  let z=-Infinity
  if(candidates)for(const t of candidates){
   if(t.extra&&!backing)continue
   const X=x-t.x0,Y=y-t.y0,B=X*t.vy-Y*t.vx,C=Y*t.ux-X*t.uy,A=1-B-C
   if(Math.min(A,B,C)<-.0001)continue
   const {a,b,c}=t
   const depth=(src[8*a+2]+relief[a])*A+(src[8*b+2]+relief[b])*B+(src[8*c+2]+relief[c])*C
   if(depth<=z)continue
   z=depth
   const dx=pull[2*a]*A+pull[2*b]*B+pull[2*c]*C,dy=pull[2*a+1]*A+pull[2*b+1]*B+pull[2*c+1]*C
   const jaw=zone[a]<0?(smooth(78,94,src[8*a+1])*A+smooth(78,94,src[8*b+1])*B+smooth(78,94,src[8*c+1])*C)*face.jaw:0
   out.set((x+dx)*.956,(y-52+dy)*.955+jaw*1.88,z*.935-jaw*.86)
  }
  return Number.isFinite(z)
 }
 face.uniforms={defocus:{value:0},rimHit:{value:contacts.rim},oralHit:{value:contacts.oral},scarAxis:{value:contacts.axes},
  lidGrip:{value:lidGrip},pinAt:{value:pinAt},pinLoad:{value:pinLoad},lidPress:{value:lidPress},lidPin:{value:lidPin},lipPin:{value:lipPin},lipBias,clenched,absent:{value:absent},lids:{value:eyes},eyeRotation:{value:rotation},source:{value:source},dermis:{value:skin},oral:{value:mouth},stamp:{value:stamp}}
 return face
}

// Filter only the lighting normals of neighbouring points on a lock.
// Weld UV copies, stop at hard creases and leave the face and jaw alone.
function combNormals({src,region,tris,n}){
 const at=new Array(n),weld=new Map(),roots=[]
 for(let i=0;i<n;i++){
  if(region[i])continue
  const j=8*i,x=src[j],y=src[j+1],z=src[j+2],ax=Math.abs(x-.45)
  if(y>=96||y>=45&&ax<31&&z>-22&&(z<37.4-.20*ax||y>74))continue
  const key=x+'/'+y+'/'+z
  // UV duplicates share a normal only when both sides belong to
  // the same face of a strand. The thin tips have distinct fronts
  // and backs at the same position, with opposite lighting normals.
  const nx=src[j+5],ny=src[j+6],nz=src[j+7]
  let p=weld.get(key)
  while(p&&p.x*nx+p.y*ny+p.z*nz<.78)p=p.next
  if(!p){
   p={x:nx,y:ny,z:nz,near:[],next:weld.get(key)}
   weld.set(key,p);roots.push(p)
  }
  at[i]=p
 }
 for(let i=0;i<tris.length;i++){
  const a=at[tris[i]],b=at[tris[i%3===2?i-2:i+1]]
  if(a&&b&&a!==b)a.near.push(b)
 }
 for(let j=0;j<3;j++){
  for(const p of roots){
   let x=p.x*1.8,y=p.y*1.8,z=p.z*1.8
   for(const q of p.near){
    const w=clamp((p.x*q.x+p.y*q.y+p.z*q.z-.64)*3.4,0,1)
    x+=w*q.x;y+=w*q.y;z+=w*q.z
   }
   const k=1/Math.max(.001,Math.hypot(x,y,z))
   p.a=k*x;p.b=k*y;p.c=k*z
  }
  for(const p of roots){p.x=p.a;p.y=p.b;p.z=p.c}
 }
 for(let i=0;i<n;i++){
  const p=at[i]
  if(!p)continue
  src[8*i+5]=p.x;src[8*i+6]=p.y;src[8*i+7]=p.z
 }
}

// Pigment and highlights follow the scanned parting down the bob. Use
// the unposed surface for fibre phase so no noise slides over the hair
// during head motion. Fractional-octave filtering prevents distant moiré.
const hairBaseShader=fibreDyeGLSL+`
uniform mat3 hairFrame;
float lockWeight=0.,fibreSheen=0.,lockAxis=0.,lockFibre=0.;
vec3 fibreDirection=vec3(0.),acrossLock=vec3(0.);
float hairHash(float p){
 p=fract(p*.1031);p*=p+33.33;p*=p+p;
 return 2.*fract(p)-1.;
}
float fibreNoise(float x,float footprint){
 float i=floor(x),t=fract(x);
 return mix(hairHash(i),hairHash(i+1.),t*t*(3.-2.*t))*(1.-smoothstep(.38,1.44,footprint));
}
void brushHair(vec3 p,vec3 view,inout vec3 base,inout float wet,inout float height){
 float ax=abs(p.x-.45);
 float crown=1.-smoothstep(40.,55.,p.y);
 float temple=smoothstep(19.,33.,ax);
 float bang=smoothstep(35.6-.22*ax,37.5-.22*ax,p.z)*(1.-smoothstep(71.,78.,p.y));
 float outer=max(max(temple,crown),max(bang,1.-smoothstep(-23.,-14.,p.z)));
 float silver=1.-smoothstep(.009,.079,base.r-base.b);
 float mask=outer*max(silver,crown)*(1.-smoothstep(94.,99.,p.y));
 mask*=smoothstep(.017,.084,base.b);
 float response=smoothstep(.01,.78,-weaveDamage.x)*effect.x;
 mask=max(mask,max(response,hasDye));
 if(mask<.001)return;
 // The crown parts along the sagittal line, then the locks fan over
 // the forehead and tuck inward again at their tips.
 float high=1.-smoothstep(0.,40.,p.y);
 float front=smoothstep(12.,34.,p.z);
 float taper=smoothstep(39.,94.,p.y);
 // The two foci trace the sagittal part. Confocal curves leave that
 // line smoothly, without an artificial pole in the middle of the crown.
 float x=p.x+.64-.46*taper;
 float z=p.z-2.4;
 float focus=23.9;
 float axis=.5*(length(vec2(x,z+focus))+length(vec2(x,z-focus)));
 float phase=sign(x)*acos(clamp(z/axis,-1.,1.));
 float a=phase*42.;
 a+=front*(.86*sin(.068*p.y+.067*a)-.49*taper)+.56*sin(.066*p.y+.15*a);
 // Bend the pigment and the moving specular tangent together.
 float kind=weaveDamage.z;
 if(response>.001){
  float curl=effect.w;
  float t=weaveDamage.y;
  float splay=kind<2.5?.31:kind<3.5?.89:kind<4.5?.47:kind<5.5?.74:kind<6.5?2.76:1.18;
  float offset=sin(a*1.1+.35*p.y)*splay*.42;
  if(kind>5.5&&kind<6.5)offset+=3.34*cos(2.6*t+.24*a);
  else if(kind>7.5)offset+=1.62*sin(a*.6+.27*p.y);
  else if(kind>4.5&&kind<5.5)offset+=.66*sin(a*3.+p.y*.71);
  a+=response*(offset+curl*(1.17*sin(a*.39+p.y*1.36)+.62*sin(a*.72+p.y*1.86)));
 }
 lockAxis=a;
 float width=max(.0001,fwidth(a));
 float tuft=fibreNoise(a*.37,width*.37);
 float split=fibreNoise(a*1.14+.45*tuft+.14*sin(p.y*.17+a*.38),width*1.14);
 float strand=fibreNoise(a*2.92+.43*split+.48*tuft,width*2.92);
 float fine=fibreNoise(a*7.3+.5*split+.46*strand,width*7.3);
 float f=.42*tuft+.49*split+.56*strand+.34*fine;
 lockFibre=f;
 float part=high*exp(-abs(p.x+.52)*.27);
 vec3 pigment=base*vec3(1.112,1.084,1.052)+vec3(.016,.012,.027);
 pigment*=1.+.164*f-.24*part-.085*taper;
 pigment+=vec3(.021,.006,-.008)*tuft;
 base=mix(base,pigment,mask);
 float clean=mask*smoothstep(.047,.29,base.b);
 base=dyeScan(p,base);
 wet=mix(wet,.265+.069*f,clean);
 height+=clean*(.036*tuft+.017*split+.008*strand+.004*fine);
 // This tangent follows the animated, lit surface, including the sway
 // of the hair tips. Its sign is chosen from the local root-to-tip axis.
 vec2 da=vec2(dFdx(a),dFdy(a));
 vec3 t=dFdy(view)*da.x-dFdx(view)*da.y;
 if(dFdy(p.y)*da.x-dFdx(p.y)*da.y<0.)t=-t;
 fibreDirection=t*inversesqrt(max(.0000001,dot(t,t)));
 // Tangent of the confocal ellipse. Rotating this analytic vector
 // with the head keeps a highlight continuous across triangle edges.
 vec3 g=vec3(sqrt(max(.01,axis*axis-focus*focus))*cos(phase),0.,-axis*sin(phase));
 acrossLock=mat3(viewMatrix)*((hairFrame*normalize(g))*vec3(1.,-1.,1.));
 fibreSheen=clamp(.87+.32*f+.14*strand,.16,1.55);
 lockWeight=clean;
}
`
const hairShader=hairBaseShader+`
// Damaged locks retain the fibre shader. Compression softens the
// reflection, static lifts flyaways, the drill winds them into a whorl,
// and thermal exposure curls and darkens tips along the root direction.
float paintLocks(vec3 p,vec4 q,inout vec3 c,inout float wet,inout float relief){
 float kind=weaveDamage.z,ratio=weaveDamage.y;
 float weight=clamp(q.x,0.,1.);
 float a=lockAxis;
 float fibre=clamp(.56+.43*lockFibre,.08,.97);
 vec2 uv=vec2(a*.85,p.y*.56);
 float split=mottling(uv*vec2(3.9,.44));
 float tuft=mottling(uv*vec2(1.3,.38));
 float rough=mottling(uv*vec2(6.4,1.61));
 float shaft=smoothstep(.21,.84,split)*(.42+.58*fibre);
 vec3 old=c;
 if(kind<3.5){
  float ends=clamp(ratio+(tuft-.5)*.66+(rough-.5)*(kind>1.5?.77:.25),0.,1.);
  float shortLock=smoothstep(.12,.78,ends);
  float fringe=1.-smoothstep(.035,.28,abs(ends-.68));
  vec3 roots=mix(vec3(.039,.029,.063),old*(.43+.52*fibre),shaft);
  vec3 tips=mix(old*.69,vec3(.91,.784,.808),shaft);
  vec3 colour=mix(roots,tips,shortLock);
  colour+=vec3(.34,.27,.3)*fringe*smoothstep(.31,.74,rough);
  c=mix(c,colour,weight*.96);
  relief+=weight*(.096*split+.054*fringe);
  fibreSheen*=1.-weight*.41;
 }else if(kind<4.5){
  float centre=smoothstep(.24,.77,ratio);
  c*=1.-weight*(.24+.135*tuft);
  c+=vec3(.112,.101,.12)*weight*centre;
  relief*=1.-weight*.72;fibreSheen*=1.-.59*weight;
 }else if(kind<5.5){
  c=mix(c,c*vec3(.78,.88,1.11)+vec3(.089,.111,.164)*shaft,.96*weight);
  fibreSheen*=1.+.93*weight;relief+=.084*split*weight;
 }else if(kind<6.5||kind>7.5){
  float centre=smoothstep(.09,.58,ratio+.25*(tuft-.52));
  vec3 lock=mix(vec3(.032,.023,.043),old*(.61+.86*shaft),centre);
  float ring=1.-smoothstep(.024,.195,abs(ratio-.69-.28*(split-.5)));
  lock+=vec3(.151,.121,.177)*ring*shaft;
  c=mix(c,lock,weight);relief+=.113*split*weight;
 }
 if(q.w>.001){
  float hot=q.w*clamp(.83+.28*tuft+.32*(split-.5),.32,1.24);
  float fade=smoothstep(.023,.27,hot);
  float toast=smoothstep(.19,.57,hot);
  float ash=smoothstep(.49,.89,hot);
  vec3 dry=c*vec3(.87,.623,.4);
  vec3 tone=mix(dry,vec3(.145,.062,.034)*(.51+.8*tuft+.47*shaft),toast);
  tone=mix(tone,vec3(.015,.009,.014)*(.54+rough+.78*shaft),ash);
  float flakes=smoothstep(.71,.88,rough)*smoothstep(.47,.88,split);
  tone+=vec3(.22,.188,.153)*flakes*ash;
  c=mix(c,tone,fade);
  fibreSheen*=1.-.91*fade;wet*=1.-.94*fade;
  relief+=fade*(.084*split+.031*rough);
 }
 return weight*.71;
}
`
// Evaluate a narrower silvery reflection and a broader lavender lobe
// for each direct light after Three.js has applied shadow visibility.
const hairLights=`
#include <lights_phong_pars_fragment>
void shadeFibre(const in IncidentLight light,const in vec3 at,const in vec3 n,
 const in vec3 eyeDir,const in vec3 clearcoat,const in BlinnPhongMaterial m,
 inout ReflectedLight reflected){
 RE_Direct_BlinnPhong(light,at,n,eyeDir,clearcoat,m,reflected);
 if(lockWeight<.001)return;
 vec3 t=fibreDirection-n*dot(n,fibreDirection);
 vec3 flow=cross(acrossLock,n);
 t=mix(t,flow,.91*smoothstep(.02,.24,dot(flow,flow)));
 t*=inversesqrt(max(.00001,dot(t,t)));
 vec3 h=normalize(light.direction+eyeDir);
 float a=dot(t,h);
 float shift=.04*(fibreSheen-.74);
 float high=bell((a+.018+shift)*12.3);
 float low=bell((a-.162-shift)*5.35);
 float falloff=max(0.,dot(n,light.direction))*smoothstep(.08,.96,dot(h,n));
 vec3 gloss=vec3(.112,.116,.134)*high+vec3(.059,.044,.074)*low;
 reflected.directSpecular+=gloss*light.color*(falloff*lockWeight*fibreSheen);
}
#undef RE_Direct
#define RE_Direct shadeFibre
`
// Shared projection for the wet rim and the independent globe. This
// is sampled from the face texture provided with the original model.
const irisShader=customIrisGLSL+`
vec3 roseIris(vec2 p,float side,out float iris,bool complete,float raised){
 vec2 offset=vec2(p.x-(.46+side*8.4),p.y-60.5);
 vec3 radius=vec3(offset,sqrt(max(8.,22.6*22.6-dot(offset,offset))));
 vec2 uv=(eyeRotation*radius).xy+vec2(.46+side*8.4,60.5);
 vec4 spec=side<0.?irisSpec[0]:irisSpec[1];
 vec4 tint=side<0.?eyeTint[0]:eyeTint[1];
 vec4 pupil=side<0.?pupilTint[0]:pupilTint[1];
 vec2 q=(uv-vec2(.43+side*14.72,64.35))/(vec2(4.27,5.13)*spec.w);
 uv=vec2(.43+side*14.72,64.35)+q*vec2(4.27,5.13);
 float d=length(q);
 iris=1.-smoothstep(.974,1.038,d);
 // The original image under the upper lid includes a dark liner.
 // On the whole sphere extend the uncovered pigment into that arc
 // instead of projecting the eyelash onto the free eye. Keep the
 // fitted eye's exposed colours. When a tweezer uncovers the top arc,
 // roll the clean pigment upward before it reaches the baked lash.
 if(complete){
  vec2 t=q*(1.-.14*smoothstep(.42,.94,d))/max(1.,d/.87);
  float arc=max(0.,-t.y-.119);
  t.y+=arc*arc/(.161+arc);
  t.x*=1.-.23*smoothstep(.17,.72,-q.y);
  t.x-=side*.072*smoothstep(.25,.72,t.y);
  uv=vec2(.43+side*14.72,64.35)+t*vec2(4.27,5.13);
 }else if(raised>.0){
  float f=smoothstep(.0,.91,raised)*(1.-smoothstep(61.89,63.48,uv.y));
  uv.y=mix(uv.y,62.72+.18*(uv.y-62.72),f);
  uv.x=mix(uv.x,.43+side*14.72+q.x*3.37,f);
 }
 vec3 pigment=texture2D(source,vec2(.5+uv.x*.01,clamp(uv.y,61.44,69.19)/120.)).rgb;
 float a=atan(q.y,q.x+.000001);
 float spokes=sin(37.*a+3.1*d+sin(d*13.));
 pigment*=1.+.028*spokes*smoothstep(.31,.84,d);
 if(!complete) pigment*=1.-.38*smoothstep(.0,.91,raised)*smoothstep(.47,.97,-q.y);
 if(complete){
  float arc=smoothstep(.12,.98,-q.y);
  float detail=sin(79.*a+1.44*spokes+4.*d)+.52*cos(121.*a-3.8*d);
  pigment*=mix(vec3(1.),vec3(.38,.29,.43),arc);
  pigment*=1.+.026*detail*smoothstep(.34,.85,d)*(1.-smoothstep(.07,.38,fwidth(a)*9.));
  pigment*=1.-.15*smoothstep(.73,.96,d);
 }
 pigment=mix(pigment,vec3(.105,.027,.052),.64*smoothstep(.88,.993,d));
 return styledIris(pigment,q,d,a,spec,tint,pupil);
}
`
// The iris in the skin and the physical globe must use one moving
// aperture. A separate crease unrolls above it. The lower margin
// travels a shorter distance and meets the upper at the same line.
const lidShader=`
uniform vec4 lidGrip,pinAt,pinLoad;
uniform vec2 lidPress;
vec3 lidMargins(float u,float a,float shut,float press,float side){
 vec2 grip=side<0.?lidGrip.xy:lidGrip.zw;
 vec2 dx=u-(side<0.?pinAt.xy:pinAt.zw);
 vec2 load=side<0.?pinLoad.xy:pinLoad.zw;
 grip*=1.+load*(.52*exp(-4.94*dx*dx)-.371);
 press=side<0.?lidPress.x:lidPress.y;
 float end=63.82-.76*u;
 float top=end-2.53*a,bottom=end+5.43*pow(a,.66);
 float line=mix(end+1.21-.218*u+(1.53-.095*u)*a,67.21-1.12*u-(1.21-.23*u)*a,press);
 return vec3(mix(top,line,shut)+grip.x*a,mix(bottom,line,shut)+a*(grip.y-.84*shut*(1.-shut)),line);
}
`
const featureShader=`
uniform vec2 lids,absent;
uniform vec4 rimHit[2],oralHit;
uniform vec2 scarAxis[3];
uniform vec3 oral;
uniform float lipBias,defocus;
uniform vec4 lipPin;
uniform float clenched;
uniform vec4 lipPaint;
uniform float lipFinish;
uniform vec4 lipCurve,lipEdge;
uniform mat3 eyeRotation;
uniform sampler2D source,dermis;
varying float zone;
${irisShader}
${lidShader}
float bell(float d){return exp(-d*d);}
float feather(float d){float a=max(.058,.59*fwidth(d));return smoothstep(-a,a,d);}
vec3 skinAt(vec2 p){return texture2D(dermis,vec2((p.x+30.)/60.,(p.y-53.)/40.)).rgb;}
vec3 originalAt(vec2 p){return texture2D(source,vec2(.5+p.x*.01,p.y/120.)).rgb;}
// Bound to the moving lip/eyelid coordinates. Small specular highlights
// turn with the head, in the same light as the surrounding skin.
vec3 innerContact(vec3 base,vec2 p,vec4 hit,vec2 tangent,float edge,inout float wet){
 if(hit.w<=.0)return base;
 vec2 q=p-hit.xy;
 vec2 d=vec2(dot(q,tangent),dot(q,vec2(-tangent.y,tangent.x)));
 float r=length(d);
 float fleck=.62*sin(7.41*d.x+.86*d.y)+.38*cos(5.41*d.y+1.32*d.x);
 float kind=hit.z;
 float broad=bell(r/3.26)*hit.w;
 float track=abs(d.y+.043*fleck);
 if(kind>6.5||kind<.5){
  float kerf=mix(.19,.65,step(6.5,kind));
  track=(track+.063*fleck)/kerf;
  broad*=.59+.35*bell(track);
 }else if(kind>3.5&&kind<4.5||kind>5.5){
  track=r/.94+.086*fleck;
 }else{
  track=r/1.46;
 }
 float band=bell((track-1.)/.342);
 float centre=(1.-smoothstep(.35,1.,track))*broad;
 float rim=bell((edge+.16)/.61);
 vec3 wall=vec3(.216,.019,.038);
 if(kind>1.5&&kind<2.5)wall=vec3(.211,.043,.082);
 if(kind>4.5&&kind<5.5)wall=vec3(.122,.054,.032);
 vec3 outTint=mix(base,wall,broad*(.39+.14*rim+.08*fleck));
 outTint=mix(outTint,vec3(.049,.006,.012),centre*.81);
 outTint+=vec3(.14,.067,.061)*band*broad*(.16+.71*rim);
 wet=mix(wet,kind>4.5&&kind<5.5?.013:.26+.47*band,broad);
 return outTint;
}
vec3 ocular(vec2 p,vec3 base,vec3 skinGain,out float wet){
 float side=sign(p.x-.46),x=abs(p.x-.46),y=p.y;
 float u=clamp((x-15.18)/7.27,-1.,1.);
 float a=max(0.,1.-u*u);
 float end=63.82-.76*u;
 float top=end-2.53*a,bottom=end+5.43*pow(a,.66);
 float shut=p.x<.46?lids.x:lids.y;
 float press=smoothstep(.14,.77,clenched);
 vec3 margins=lidMargins(u,a,shut,press,side);
 float upper=margins.x,lower=margins.y,seam=margins.z;
 float h=y-upper,k=lower-y;
 float mask=feather(min(h,k))*smoothstep(.01,.25,lower-upper);
 vec3 skin=skinAt(p);
 // Skin hidden in the source projection is reconstructed from nearby
 // cheek / orbital colours. Warm the crease and soften the lower lid.
 float arch=smoothstep(.0,.67,a);
 float foldY=mix(top-2.64+.89*(upper-top)+.72*shut,upper-2.78+.15*a,press);
 float f=(y-foldY)/(.341+.126*shut-.16*press);
 float crease=arch*(.31+.74*press+.69*pow(max(0.,1.-shut),1.42));
 float fold=bell(f)*crease;
 float closed=smoothstep(.25,.98,shut);
 float rim=bell((k+1.08)/.86)*a*(1.-.89*closed);
 // The neutral atlas contains a warm orbital shadow from the open
 // eye. Match the lower transition to the adjoining cheek texels as
 // the upper lid passes over it, leaving the lashes on top.
 vec3 cheek=skinAt(vec2(p.x,72.6+.065*(y-65.)));
 float refit=.396+.39*smoothstep(62.8,72.7,y);
 skin=mix(skin,cheek,closed*refit);
 skin*=1.-.274*fold-.056*rim;
 skin+=vec3(.035,.019,.013)*(bell((k+.59)/.35)*a+.91*bell(f-1.32)*crease);
 skin+=vec3(.016,.012,.01)*bell((h+1.39)/1.26)*shut*a;
 skin*=1.-.026*closed*bell((y-seam+.35)/1.27)*arch;
 // Lower-lid compression carries a little warmth into the cheek.
 float cheekRise=bell((x-16.)/5.75)*bell((y-71.08)/1.93)*press;
 float hatch=pow(abs(sin(2.21*x+.87*y+.25*sin(y))),18.)*bell((y-71.045)/1.12);
 skin*=1.-cheekRise*(vec3(.018,.129,.102)+hatch*vec3(.072,.107,.086));
 float recover=smoothstep(.0,.45,shut);
 float restore=smoothstep(top-6.25,top-4.57,y)*(1.-smoothstep(bottom+.16,bottom+1.26,y));
 // Base is the tinted scan. Match the reconstructed lid to it before
 // applying the independent lash, tear line and moving globe colours.
 vec3 lid=mix(base,skin*skinGain,max(restore,recover));
 // Transport the true liner, including the tapered wing, with the lid.
 vec3 ink=originalAt(vec2(p.x,top+h*(1.+.43*shut)));
 float weight=(1.-smoothstep(.027,.16,ink.r))*smoothstep(-3.35,-1.65,h)*(1.-feather(h-.11));
 weight=max(weight,(1.-feather(abs(h+.29)-.36))*smoothstep(4.91,8.2,x)*(1.-smoothstep(22.,25.55,x)));
 // Compress the stroke toward the contacting lid margin as it closes.
 float inkSpan=mix(smoothstep(6.91,8.28,x),smoothstep(5.61,9.62,x),closed);
 inkSpan*=1.-mix(smoothstep(22.5,25.4,x),smoothstep(20.35,24.82,x),closed);
 float edgeWidth=mix(.961+.341*a+.21*u,.892+.957*a+.304*u,press);
 float w=mix(.98+1.12*a+.37*u,edgeWidth,shut)*inkSpan;
 float curl=max(0.,x-21.63);
 float stroke=h+(.452-.187*shut+.124*press)*w+closed*curl*(.074+.088*curl);
 float softInk=feather(w*.54-abs(stroke))*inkSpan;
 weight=mix(weight,softInk,.86+.14*smoothstep(.015,.46,shut));
 vec3 lash=mix(min(ink,vec3(.049,.009,.024)),vec3(.024,.004,.009),smoothstep(.06,.52,shut));
 // The outer handful of tapered lashes roll over and point down as
 // the lid passes the iris. They never follow the pupil or the hair UV.
 float fans=smoothstep(.02,.79,shut)*smoothstep(14.,16.,x);
 if(fans>.0){
  float fan=0.;
  for(int i=0;i<5;i++){
   float j=float(i),root=16.18+1.37*j+.11*side*cos(5.*j);
   float r=(x-root)/(1.14+.13*j+.15*sin(j*4.));
   float unit=clamp(r,0.,1.);
   float lift=unit*(.45+.12*j+.21*cos(j*3.))*(.077+unit);
   float shaft=stroke-.27-(2.16*shut-1.-1.99*press)*lift;
   float cut=min(r,1.-r);
   fan=max(fan,feather(min(cut,.206*(1.-unit*unit)-abs(shaft))));
  }
  // Short upward tips remain readable against the outer corner.
  float t=clamp((x-21.32)/2.83,0.,1.);
  float flick=feather(min(min(x-21.32,24.15-x),.305*(1.-t)-abs(stroke+.84*t*t-.083)));
  weight=max(weight,max(.91*fan*fans,.96*flick*closed));
 }
 lid=mix(lid,lash,weight);
 float lowerLine=bell(k/.196)*smoothstep(.22,.76,a);
 lid=mix(lid,vec3(.125,.026,.039),lowerLine*.57*(1.-smoothstep(.65,.97,shut)));
 vec4 hit=p.x<.46?rimHit[0]:rimHit[1];
 vec2 tangent=p.x<.46?scarAxis[0]:scarAxis[1];
 float edge=min(h,k),lidWet=.0;
 lid=innerContact(lid,p,hit,tangent,edge,lidWet);
 if((p.x<.46?absent.x:absent.y)>.5){
  float facing=smoothstep(0.,.73,edge);
  float recess=smoothstep(.13,2.83,edge);
  // Four softly folded walls converge behind the rim. The small
  // off-axis attachment remains fixed in the recess as the lid rolls.
  vec2 inside=vec2((x-14.03)*.66,y-64.84);
  float a0=atan(inside.y,inside.x+.0001),r0=length(inside);
  float folds=sin(7.*a0+.75*r0+.37*sin(3.*a0));
  float bands=bell((r0-2.61+.103*folds)/.31);
  float insertion=bell((r0-.78+.067*folds)/.29);
  vec3 wall=mix(vec3(.079,.062,.084),vec3(.211,.038,.043),showDetail);
  vec3 orbit=mix(wall,vec3(.028,.009,.017),recess);
  orbit*=.93+.146*folds+.198*bands;
  orbit+=vec3(.106,.049,.038)*bell((edge-.38+.04*folds)/.22)*facing;
  orbit+=showDetail*recess*(vec3(.187,.064,.042)*insertion+vec3(.035,.008,.018)*bell(r0/.61));
  wet=.05+.34*(1.-recess)+.081*bands;
  orbit=innerContact(orbit,p,hit,tangent,edge,wet);
  wet=mix(lidWet,wet,mask);
  return mix(lid,orbit,mask);
 }
 float iris;
 vec3 pigment=roseIris(p,side,iris,false,max(0.,side<0.?-lidGrip.x:-lidGrip.z));
 // Only a fine tear line is visible between the two physical surfaces.
 // Keep this edge at the same luminance as the globe under a side light.
 vec3 sclera=mix(vec3(.652,.552,.601),vec3(.928,.883,.901),smoothstep(.08,2.52,h));
 sclera*=.98-.166*smoothstep(18.8,22.55,x);
 vec3 globe=mix(sclera,pigment,iris);
 float occlusion=(1.-.34*exp(-max(0.,h)*1.4))*(1.-.17*exp(-max(0.,k)*2.1));
 globe*=occlusion;
 float lowerTear=bell((k-.19)/.265);
 globe=mix(globe,globe*vec3(.87,.787,.76),lowerTear*.66);
 wet=mix(lidWet,.31+.26*lowerTear,mask);
 return mix(lid,globe,mask);
}
vec3 oralSurface(vec2 p,vec3 base,vec3 skinGain,out float moist){
 float gap=oral.x,stress=oral.y,c=clenched;
 float width=4.41+stress*.72+gap*.53+1.085*c-.46*defocus;
 float u=(p.x-.57)/width;
 float arc=max(0.,1.-u*u),v=pow(arc,.68);
 float u2=u*u,u4=u2*u2,j=sin(3.14*u);
 float pinch=c*sqrt(max(0.,1.-u4*u4))*(.957+1.37*u2+.096*j*j);
 float bend=(-.98+stress*1.58+gap*.51+1.23*defocus)*(1.-c)-.016*c;
 float seam=84.55+bend*u2+oral.z*u*.43-.202*c+lipBias*v;
 float sinU=sin(u*4.25);
 float upper=seam-gap*(2.29+.113*sinU*sinU)*v-1.03*pinch;
 float lower=seam+gap*3.98*v+.873*pinch;
 float along=u-lipPin.x;
 float strain=lipPin.y*(1.26*exp(-5.3*along*along)-.623)*v;
 if(lipPin.y<0.)upper+=strain;
 else lower+=strain;
 float h=p.y-upper,k=lower-p.y,d=min(h,k);
 float side=(1.-abs(u))*width+.083;
 float corner=d-side;
 d-=.5*c*(corner+sqrt(corner*corner+.076));
 float taper=1.-smoothstep(.92,1.071,abs(u));
 // Beyond the lip roll, reveal the fitted tongue, palate and enamel.
 // Keep the original lip seam when closed or when clenching the jaw.
 if(gap>.174&&c<.43&&d>.321&&abs(u)<.908)discard;
 float opening=feather(d)*smoothstep(.06,.48,lower-upper);
 vec3 skin=skinAt(p);
 float rose=taper*bell((d+.18)/.76);
 float flare=smoothstep(.0,.47,abs(lipPin.y))*arc*taper;
 skin=mix(skin,vec3(.69,.206,.265),.31*rose);
 skin=mix(skin,vec3(.575,.137,.166),flare*.38*bell((d+.23)/.56));
 float contour=(1.-feather(abs(d)-mix(.15,.162,c)))*taper;
 skin=mix(skin,mix(vec3(.29,.024,.042),vec3(.24,.079,.091),c),contour*.865);
 skin+=vec3(.085,.046,.042)*bell((k+.5)/.19)*arc*(1.-.63*c);
 float pinchCorner=bell((abs(u)-.919)/.141)*bell((p.y-seam)/1.61)*c;
 skin*=1.-.312*pinchCorner;
 // The vermilion, seam and lower roll are painted in the same neutral
 // albedo as the scan. Tint the complete lip once, before oral shadows,
 // contact marks and the separately lit moisture layer.
 skin*=skinGain;
 // Signed distances to the moving upper and lower margins. Keep a small
 // Cupid's bow, a fuller lower roll and falloff at both commissures.
 float coat=0.,shine=0.;
 if(lipPaint.a>0.&&taper>0.){
  float top=step(h,k);
  float a=abs(u)/max(.01,lipEdge.x);
  float arch=lipCurve.x+lipCurve.y*bell((a-.31)/.22)-lipCurve.z*bell(a/.16);
  float bottom=lipCurve.w-lipEdge.w*bell(a/.22);
  float span=mix(bottom,arch,top)*pow(max(0.,1.-a*a),lipEdge.y)*(1.-.17*c);
  float soft=lipEdge.z;
  float coverage=smoothstep(-.12-.18*soft,.2+.27*soft,span+d)*(1.-smoothstep(.82-.39*soft,1.,a));
  // A gradient tint is strongest against the moving seam, not in the
  // centre of the screen. Keep the wet cavity and teeth outside the mask.
  coverage*=mix(1.,smoothstep(-.04,.89,1.+d/max(.01,span)),soft);
  coat=lipPaint.a*coverage;
  // Paint replaces albedo only. Keep the occluded seam and the upper
  // lip in shade. Actual gloss is lit by the scene, including during drag.
  float roll=bell((d+.46*span)/(.16+.25*span));
  float relief=(.79+.19*roll-.13*top)*(1.-.59*contour)*(1.-.32*pinchCorner);
  skin=mix(skin,lipPaint.rgb*relief,coat);
  shine=lipFinish*(.44+.56*roll)*(1.-.26*top)*(1.-.44*contour);
 }
 float height=max(.001,lower-upper);
 float uv=h/height;
 vec3 cavity=mix(vec3(.046,.005,.014),vec3(.181,.014,.031),smoothstep(.29,.98,uv));
 // The dental arches are actual geometry. This surface is the dark
 // recess behind them, with a low, rounded tongue and a soft central fold.
 float t=uv-.68-.21*u*u;
 float tongue=feather(t*height)*smoothstep(1.3,3.4,height)*(1.-c);
 float middle=bell(u/.081)*smoothstep(.01,.2,t);
 vec3 flesh=mix(vec3(.31,.039,.061),vec3(.61,.139,.179),arc);
 flesh*=.86+.19*bell((t-.107)/.126)-.17*middle;
 cavity=mix(cavity,flesh,tongue);
 // Soft bounce from the incisors on the back of the inner lip.
 cavity=mix(cavity,vec3(.277,.133,.151),c*(1.-.61*smoothstep(.56,1.,abs(u))));
 cavity*=.44+.56*smoothstep(0.,.88,d);
 // Sweep inner folds around the corners without stamping the teeth,
 // which have their own moving surface and local material.
 float fold=bell((d-.42-.05*sin(11.*u))/.21)*smoothstep(.47,.96,abs(u));
 cavity+=vec3(.091,.014,.018)*fold;
 float lipWet=rose*.176+flare*.229*bell((d+.34)/.44),cavityWet=.044+.069*tongue+.136*fold;
 lipWet=mix(lipWet,.012+.97*shine,coat);
 skin=innerContact(skin,p,oralHit,scarAxis[2],d,lipWet);
 cavity=innerContact(cavity,p,oralHit,scarAxis[2],d,cavityWet);
 moist=mix(lipWet,cavityWet,opening);
 // At full coverage the original scan must not bleach the colour when
 // the lips meet. Preserve the unpainted scan blend at the feathered edge.
 float scanMix=.79+.21*smoothstep(.0,.14,gap+stress*.41);
 return mix(base,mix(skin,cavity,opening),mix(scanMix,1.,coat));
}
`
