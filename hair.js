// Skin and hair originally met at coincident UV copies. Keep the
// authored hair indices (including strand anchors) and join the bald
// skull only to skin. Appending preserves all original hit addresses.
function closeScalp(scan){
 const data=hairSamples
 if(!data.vertices)return scan
 if(scan.n!==data.base)throw Error('Scalp / source mismatch')
 const read=key=>scan.raw(data[key])
 const points=new Float32Array(read('vertices')),ids=new Uint32Array(read('move'))
 const edits=new Float32Array(read('update')),cap=new Uint32Array(read('faces'))
 const n=scan.n+points.length/8
 const src=new Float32Array(n*8),region=new Uint8Array(n)
 const tris=new Uint32Array(scan.tris.length+cap.length)
 src.set(scan.src);src.set(points,scan.n*8);region.set(scan.region)
 for(let j=0;j<ids.length;j++)for(let i=0;i<8;i++)src[ids[j]*8+i]=edits[j*8+i]
 tris.set(scan.tris);tris.set(cap,scan.tris.length)
 return {...scan,n,src,region,tris,scalpStart:scan.n}
}

// Material ownership never crosses the seam even at coincident points.
// Subdivision, picking and the simulation all use this same field.
function makeHairField(scan,capacity){
 // A split creates new skin vertices along its rim. Their barycentric
 // weights are still read for each surface triangle, including the side
 // of the neck below the hairline. Reserve the same slots as the scan.
 const field=new Float32Array(capacity)
 const code=atob(hairSamples.field)
 let n=0
 for(let i=0;i<hairSamples.end;i++){
  if(scan.region[i]!==0)continue
  field[i]=code.charCodeAt(n>>3)>>(n&7)&1?1:-1
  n++
 }
 if(n!==hairSamples.count)throw Error('Hair field / face scan mismatch')
 if(scan.scalpStart)field.fill(-1,scan.scalpStart,scan.n)
 return {field,weight(a,b,c,u,v){
  return field[a]*u+field[b]*v+field[c]*(1-u-v)
 }}
}
function contactHair(q){
 if(!q||q.cap||q.p!==0)return false
 if(q.hair!=null)return q.hair
 const w=Math.abs(q.x-314),y=q.y
 // Older saved marks have no depth. Estimate the centre of the fringe.
 if(q.depthZ==null)return y<56+15*Math.exp(-((w*w)/20))||w>27-7*footSoft(76,97,y)
 const z=q.depthZ
 return z< -26||y<39||w>31&&y<103||z>39-.115*w&&y<77
}
function contactLabel(q){
 if(s.selected===7&&(q.region===3||q.region===1||q.region===2)&&!q.organ&&!q.loose){
  const site=sawSite(q)
  if(site?.lateral)return site.label+' · 局部分离'
  if(site?.rootJoint)return (site.id===1?'右':'左')+'肩根 · 分离'
  if(site?.armJoint)return (site.id===1?'右':'左')+'肩臂连接处 · 分离'
 }
 if(s.selected===7&&crownSite(q))return '头顶 · 分离颅盖'
 if(q.cranial)return (headLayerNames[q.cranial]||'颅腔')+' · '+tools[s.selected][0]
 if(q.globe)return q.loose.label+' · '+(ocularEffects[s.selected]||tools[s.selected][0])
 if(q.loose?.part.vault)return '颅盖 · 拖动'
 if(q.loose&&(s.selected===7||s.selected===19))return q.loose.label+' · 分切'
 if(q.organ)return organLibrary[q.organ.index][1]+((s.selected===7||s.selected===19)?' · 分切':' · 拖动')
 const i=s.selected
 if(contactHair(q)&&i>=13)return '头发 · '+(i===19?'修剪':i===20?'拂过':tools[i][0])
 if(contactHair(q))return '头发 · '+['修剪','夹取发束','压伏','静电','缠卷','受热卷曲','拨开发丝','锯断发束','梳理发束','冷却发束','消除静电','恢复发型','夹住发梢'][i]
 return hitName(q)+(contactFabric(q)?'衣料':'')+' · '+tools[i][0]
}
const lockResults=[
 '发束沿刀痕分开，留下细碎的发梢。','钳口带下一小束头发。','发束受压，顺着敲击处伏下。',
 '静电使附近的发丝竖起。','发丝绕着钻尖卷曲。','发丝受热卷曲，发梢逐渐焦化。',
 '冲击将发束向四周拨开。','锯齿沿发束留下参差的断梢。','已梳理附近的发束。',
 '已冷却受热的发束。','静电消散，发丝重新伏下。','发束已恢复。'
]
// Only transmitted impacts affect the body. A pass along the external
// locks, a pluck, or briefly warming them does not hurt the head.
function lockTransfer(i,energy){
 if(i===5)return .39*footSoft(.76,1,energy)
 return [0,0,.78,.13,.46,0,.94,0][i]||0
}
// R13 could store a whole stroke across the fringe and cheek in a
// single record. Observe which sides of the actual hairline the patch
// reached. Do not split the history or touch the saved file on load.
const oldHeadCoverage=new WeakMap()
function noteHeadLayer(m,lock){
 const bits=lock?1:2,prior=oldHeadCoverage.get(m)||0
 if(!(prior&bits))oldHeadCoverage.set(m,prior|bits)
}
function headLayers(m){
 if(m.p!==0||m.cut||m.cap)return 2
 if(m.hair!=null)return m.hair?1:2
 return oldHeadCoverage.get(m)||(contactHair(m)?1:2)
}
function clearContact(index,hair){
 const m=s.marks[index]
 // Filtering a mixed record keeps its original curve and endpoint
 // pressure intact on the other side. Its new mask persists on reload.
 if(headLayers(m)===3)s.marks[index]={...m,hair:!hair}
 else s.marks.splice(index,1)
}
function tendHair(i,q){
 if(i===11){
  let n=0
  for(let j=s.marks.length-1;j>=0;j--)if(headLayers(s.marks[j])&1){
   clearContact(j,true);n++
  }
  return n
 }
 let nearest=-1,min=Infinity
 for(let j=s.marks.length-1;j>=0;j--){
  const m=s.marks[j]
  if(!(headLayers(m)&1)||i===9&&m.i!==5||i===10&&m.i!==3)continue
  const d=traceDistance(m,q)
  if(d<min){min=d;nearest=j}
 }
 if(nearest<0||min>25)return 0
 clearContact(nearest,true)
 return 1
}


// Trace the same confocal parting as the hair shader in bind space.
// Distance across the part is more expensive than travel along a lock.
function lockPhase(x,y,z){
 x=x-314+.64-.46*footSoft(39,94,y);z-=2.4
 const a=.5*(Math.hypot(x,z+23.9)+Math.hypot(x,z-23.9))
 return Math.sign(x)*42*Math.acos(clamp(z/a,-1,1))
}
function lockPull(seg,d,x,y,z){
 const a=seg.a
 const across=lockPhase(x,y,z)-lockPhase(a[0],a[1],a[2])
 const signed=Math.min(Math.abs(across),Math.abs(Math.abs(across)-Math.PI*84))
 const along=d/seg.width,band=Math.min(signed,d)/4.7
 const t=clamp(Math.hypot(along,band),0,1)
 // A narrow connected tuft moves together, falling off over the nearby
 // roots. There is no flesh-coloured tent beneath the closed jaws.
 return (1-t*t*(3-2*t))**1.22
}
function lockImpact(seg,d,u,x,y,z,power){
 const {i,from,length,len}=seg
 const phase=lockPhase(x,y,z)
 const fibre=.51*Math.sin(phase*3.37+.15*y)+.32*Math.sin(phase*1.26)+.17*Math.cos(phase*6.24)
 const rough=.53*Math.sin(x*1.93+.64*z-1.17*y)+.29*Math.sin(.91*y+.63*x+z)+.18*fibre
 const wave=.5+.5*Math.sin(1.84*phase+.38*y-.42*z)
 let fall=0,h=0,ratio=0,thermal=0
 if(seg.mark.etch){
  ratio=Math.max(0,d+.31*rough+.43*fibre)/(seg.mark.reach*(.57+.43*Math.sqrt(power)))
  fall=power*(1-footSoft(.28,1.12,ratio))
  h=power*(.93+.31*fibre)
 }else if(i===0||i===7){
  const tip=length>.001?footSoft(0,Math.min(length*.26,4.9),Math.min(from+len*u,length-from-len*u)):1
  const radius=(i===7?1.72:1.05)*(.53+.88*power)*(.19+.81*Math.sqrt(tip))*(1+.31*fibre)
  ratio=Math.max(0,d+rough*(i===7?.27:.075))/radius
  fall=(1-footSoft(.53,1.26,ratio))*(.34+.66*tip)
  h=(.37+.56*power+.33*fibre)*(1-footSoft(.23,.93,ratio))-.31*footSoft(.31,.73,ratio)
 }else if(i===1){
  ratio=Math.max(0,d+.64*fibre+.19*rough)/3.23
  fall=1-footSoft(.38,1.34,ratio)
  h=(.42+.58*wave)-.79*footSoft(.22,.86,ratio)
 }else if(i===2||i===3){
  ratio=d/seg.width
  fall=1-footSoft(.05,.98,ratio)
  h=i===2?.72+.27*fibre:-.41-.98*wave
 }else if(i===5){
  ratio=Math.max(0,d+.72*rough+fibre*1.73)/(9.5+power*9.3)
  thermal=power*(1-footSoft(.12,1,ratio))
  fall=footSoft(0,.28,thermal)
  h=thermal*(.59+.35*fibre)+Math.sin(thermal*11+fibre*2.6)*.41
 }else{
  ratio=Math.max(0,d+.39*fibre+.24*rough)/(i===4?5.89:5.34)
  fall=1-footSoft(.44,1.16,ratio)
  h=1.53*(1-footSoft(.14,.68,ratio))-.77*wave
 }
 return {fall,h:h*fall,ratio,thermal}
}


// Flyaways are a sparse second set of lifted ribbons, never a replacement
// scalp. The root of each one is a deformed vertex of the SAME local patch.
// Sampling a fixed grid in bind coordinates keeps the tuft density stable
// across changing subdivision budgets. No flyaway participates in picking.
function makeFlyaways(T,mesh){
 const limit=420,steps=8,pitch=(steps+1)*2
 const geometry=new T.BufferGeometry(),samples=[]
 const arrays={}
 for(const key of ['position','normal','color']){
  const a=arrays[key]=new Float32Array(limit*pitch*3)
  geometry.setAttribute(key,new T.BufferAttribute(a,3).setUsage(T.DynamicDrawUsage))
 }
 const idx=[]
 for(let j=0;j<limit;j++)for(let i=0;i<steps;i++){
  const k=j*pitch+i*2
  idx.push(k,k+1,k+2,k+2,k+1,k+3)
 }
 geometry.setIndex(idx)
 const mat=new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,shininess:48,specular:0x26202b})
 const tuft=new T.Mesh(geometry,mat)
 tuft.name='Lifted strands';tuft.visible=false;tuft.raycast=()=>{}
 tuft.frustumCulled=false;tuft.receiveShadow=true
 mesh.add(tuft)
 const v=new T.Vector3(),n=new T.Vector3(),t=new T.Vector3(),b=new T.Vector3()
 const shade=new T.Color()
 const rand=h=>{const a=Math.sin(h*47.172+1.27)*2467.71;return a-Math.floor(a)}
 function select(attrs,count,pinch){
  samples.length=0
  const src=attrs.bindPoint.array,info=attrs.trim.array,res=attrs.lesion.array
  const cells=new Set()
  // Reserve the moving jaws' roots before populating older flyaways.
  const active=typeof actions!=='undefined'&&actions.grip?.hair
  for(let pass=active?0:1;pass<2;pass++)for(let j=0;j<count&&samples.length<limit;j++){
   const l=4*j,k=3*j
   if(info[l]>-.5)continue
   const grip=pinch[j]>.238
   if(grip!==(pass===0)||grip&&samples.length>=176)continue
   const id=grip?0:info[l+2],w=res[l],heat=res[l+3]
   if(!grip&&(w<.27||id===4||id===7&&heat<.125))continue
   const x=src[k]-314,y=src[k+1],z=src[k+2]
   const sep=grip?.825:id===5?2.06:id===7?2.15:id<=2?.89:1.12
   const key=Math.floor(x/sep)*65536+Math.floor(y/sep)*256+Math.floor(z/sep)
   if(cells.has(key))continue
   cells.add(key)
   const a=rand(key),b=rand(key+7641),c=rand(key+86219)
   if(c<.21||id<=2&&id&&info[l+1]<.26)continue
   const length=grip?4.8:id===5?8.2:id===6?4.7:id===7?3.6:id===3?4.3:id===8?6.1:id===2?2.91:2.12
   const wide=grip?.112:id===5?.042:id===7?.082:.088
   const rnd=.42+.83*a
   const curl=(id===7||id===6?5+3*b:id===5?2.9:1.27)*(c>.59?1:-1)
   const hue=id===7?heat>.64?0x4a3430:0x92654b:b>.25?(id===5?0xd9d2ff:b>.74?0xffecf3:0xbbaabb):0x635774
   shade.setHex(hue).multiplyScalar((grip?.82:.66)+.32*c)
   const first=samples.length*pitch
   for(let p=first;p<first+pitch;p++)shade.toArray(arrays.color,p*3)
   samples.push({j,id,grip,x,z,y,len:length*rnd,width:wide*(.37+.72*b),curl,lean:2*c-1,
    lift:id===5?.69+.43*b:id===7?.45:.23+.41*b,rate:rand(key+54)})
  }
  geometry.setDrawRange(0,samples.length*steps*6)
  update('color')
  tuft.visible=!!samples.length
 }
 function update(key){
  const attr=geometry.attributes[key]
  attr.clearUpdateRanges()
  if(samples.length)attr.addUpdateRange(0,samples.length*pitch*3)
  attr.needsUpdate=true
 }
 const anchor=new T.Vector3(),dst=new T.Vector3(),dir=new T.Vector3(),side=new T.Vector3(),bent=new T.Vector3()
 function pose(attrs,tick,frame,hold){
  if(!tuft.visible)return
  const P=attrs.position.array,N=attrs.normal.array,R=attrs.lesion.array
  const D=arrays.position,M=arrays.normal
  const time=s.motion?tick*.001:0
  const gripPoint=hold?.hair?hold.origin.anchor:null
  let draw=0
  if(gripPoint){
   const off=hold.offset
   const field=mesh.geometry.attributes.position
   anchor.set(off.x,-off.y,off.z)
   for(let j=0;j<3;j++)anchor.addScaledVector(dst.fromBufferAttribute(field,gripPoint[j]),gripPoint[3+j])
   draw=footSoft(.02,2.75,Math.hypot(off.x,off.y,off.z))
  }
  let k=0
  for(const strand of samples){
   const {j,id,grip,x,y,z,len,width,curl,lean,lift,rate}=strand
   const f=grip?1:footSoft(.02,.8,R[4*j])
   const length=len*f
   v.fromArray(P,j*3);n.fromArray(N,j*3)
   if(n.lengthSq()<1e-9)n.set(0,0,1)
   n.normalize()
   // The scalp tangent turns outwards from the part and down at the temple.
   const rise=1-footSoft(7,57,y)
   t.set(x*rise*.041,.18+.9*(1-rise),z*rise*.017).applyMatrix3(frame).projectOnPlane(n)
   if(t.lengthSq()<1e-6)t.set(1,0,0).applyMatrix3(frame).projectOnPlane(n)
   t.normalize();b.crossVectors(t,n).normalize()
   const sway=.057*Math.sin(time*(id===5?6.7:2.2)+rate*31.4)
   if(grip){
    // Endpoints slide together at the jaws. Shorter loose ends fan
    // beyond the pinching point while gravity bows the free middle.
    dst.copy(anchor).addScaledVector(b,lean*.49).addScaledVector(t,(rate-.5)*.83)
    dir.subVectors(dst,v)
    const span=dir.length()
    dir.normalize()
    side.crossVectors(dir,n)
    if(side.lengthSq()<.01)side.copy(b)
    side.normalize()
    const arch=1.15+1.4*rate
    const bend=(.27+Math.abs(lean)*.84)*draw
    for(let i=0;i<=steps;i++){
     const u=i/(steps-1),arc=4*u*(1-u)
     bent.copy(v).lerp(dst,u)
     const out=arc*arch*(.61-.31*u)
     bent.addScaledVector(n,out-.16*(1-u)).addScaledVector(t,arc*lean*.97)
     bent.addScaledVector(b,arc*bend*(.58+sway))
     bent.z-=arc*span*.079
     if(i===steps)bent.addScaledVector(dir,rate*1.47).addScaledVector(b,.65*lean)
     const w=width*draw*(1-.39*u)*(i===steps?.087:1)
     for(let axis=0;axis<3;axis++){
      const edge=side.getComponent(axis),p=bent.getComponent(axis),up=n.getComponent(axis)
      D[k+axis]=p-w*edge;D[k+axis+3]=p+w*edge
      M[k+axis]=up+.53*edge;M[k+axis+3]=up-.53*edge
     }
     k+=6
    }
    continue
   }
   const coil=id===6||id===7
   for(let i=0;i<=steps;i++){
    const u=i/steps,w=u*u,angle=curl*u
    const across=length*(lean*(id===8?.97:.39)*w+sway*w+(coil?.136*(1-Math.cos(angle)):.055*u*Math.sin(angle)))
    const along=length*(coil?.46*u+Math.sin(angle)*.157:u*(1-.146*w))
    const out=length*(lift*u*(1.52-.94*u)+(coil?.12*Math.sin(angle)*u:sway*w))-.093*(1-u)
    const widthAt=width*f*(1-.957*u*u)
    for(let axis=0;axis<3;axis++){
     const side=b.getComponent(axis),up=n.getComponent(axis),dir=t.getComponent(axis)
     const z=v.getComponent(axis)+dir*along+up*out+side*across
     D[k+axis]=z-widthAt*side;D[k+axis+3]=z+widthAt*side
     M[k+axis]=up+side*.47;M[k+axis+3]=up-side*.47
    }
    k+=6
   }
  }
  update('position');update('normal')
 }
 return {select,pose,tuft,clear(){tuft.visible=false;samples.length=0},get count(){return samples.length}}
}

// A small gather around the head rather than an ambient shadow baked
// into the old fringe. The lookup contains only reference vertices,
// never a second copy of the skin. Work in world space after combing.
function makeScalpShade(T,scan,locks,geo,scanned,pool){
 const table=hairSamples.shade
 if(!table)return ()=>{}
 const skin=[],fibres=[]
 for(let i=0;i<scanned;i++)if(!scan.region[i])(locks.field[i]>0?fibres:skin).push(i)
 const refs=new Uint16Array(scan.raw(table))
 const near=new Uint32Array(refs.length)
 for(let j=0;j<refs.length;j++)near[j]=j%4?fibres[refs[j]]*3:skin[refs[j]]
 const a=geo.attributes.repair,P=geo.attributes.position.array,F=a.array
 a.setUsage(T.DynamicDrawUsage)
 const stage=pool?.ops?.scalpShade&&pool.transfer
 const shades=stage&&P.buffer===stage.buffer&&near.length*1.5<=stage.length&&
  new Float64Array(stage.buffer,stage.byteOffset+near.byteLength,near.length/4)
 let last,live=false,shown
 return (hair,stretch)=>{
  if(!stretch&&!live&&last===hair.revision&&shown===hair.visible)return
  last=hair.revision;live=stretch;shown=hair.visible
  const batch=shown&&simulation.webBudget&&shades&&pool.ops
  if(batch){
   stage.set(near)
   batch.scalpShade(P.byteOffset,stage.byteOffset,shades.length,shades.byteOffset)
  }
  let dirty=false
  for(let j=0;j<near.length;j+=4){
   const i=near[j],k=3*i
   let occlusion=0
   if(shown&&!batch){
    const x=P[k],y=P[k+1],z=P[k+2]
    for(let f=1;f<=3;f++){
     const b=near[j+f],dx=x-P[b],dy=y-P[b+1],dz=z-P[b+2]
     occlusion+=footSoft(17.5,1.8,Math.sqrt(dx*dx+dy*dy+dz*dz))
    }
   }
   const v=batch?shades[j>>2]:2+occlusion/3
   if(Math.abs(F[i]-v)>.012||!shown&&F[i]!==2){F[i]=v;dirty=true}
  }
  if(!dirty)return
  // The repair channel also carries newly split edges. Queue the
  // scalp alongside those rows without dropping a pending upload.
  if(!a.updateRanges.some(r=>r.start===0&&r.count>=hairSamples.end)){
   a.addUpdateRange(0,hairSamples.end)
   a.addUpdateRange(scan.scalpStart,scanned-scan.scalpStart)
  }
  a.needsUpdate=true
 }
}
