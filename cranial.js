// The interactive section is taken in the source scan's bind coordinates.
// The aperture, contact query, shadow and detached shell share a plane.
function crownSite(q){
 return q?.p===0&&q.region===0&&!q.cap&&!q.cranial&&!q.loose&&q.y>0&&q.y<=30.5&&!s.marks.some(m=>m.crown)
}
// All moveable layers share a socket-relative extraction path. The old
// single-object brain entry still loads the two hemispheres together.
const cranialParts={rightBrain:'右脑',leftBrain:'左脑',falx:'大脑镰',callosum:'胼胝体',
 diencephalon:'间脑及脑室',circle:'脑底动脉环',core:'脑干',hind:'小脑'}
function cranialPart(key){return key==='brain'||Object.hasOwn(cranialParts,key)}
// Only the fitted skull uses this profile. Seat the posterior fossa
// lower than the front of the vault, with both tables following the same
// contour. Ease the inside of the opening around the largest gyri while
// preserving the outer diameter that meets the scan and the removable cap.
function fittedTable(y,angle,f){
 const posterior=footSoft(-.22,-.63,Math.sin(angle))
 const drop=12.4*posterior*footSoft(-4,15,y)
 const relief=1+.032*footSoft(-1,-12,y)*footSoft(1,.907,f)
 return f*relief*(drop?vaultRadius(y-drop)[0]/vaultRadius(y)[0]:1)
}
// The closed scalp is smaller and centred farther forward than the
// outer bob. Register all fitted layers in one skull frame, before
// normals, grip bounds and collision tiles are calculated. The study
// model has no outer scan and keeps its own coordinates.
const vaultFit={x:.44,z:2.5,scale:.928,height:.84}
function registerVault(points){
 const f=vaultFit
 for(let i=0;i<points.length;i+=3){
  const y=points[i+1],s=f.scale-.112*footSoft(0,16,y)
  // Taper the temporal floor. Preserve the junction with the cord.
  const cord=footSoft(20,36,y)
  points[i]=points[i]*s+f.x*(1-cord)
  points[i+1]=lerp(lerp(cranialLip,y,f.height),y,cord)
  points[i+2]=(points[i+2]+3)*s+lerp(f.z,-3,cord)
 }
}
function makeCranial(T,skull,mesh,scan,bind,rest,map,ownership,dyes){
 const V=T.Vector3,plane={value:new T.Vector3(0,0,0)}
 const brains=Object.create(null),hemispheres=['rightBrain','leftBrain'],organs=Object.keys(cranialParts)
 let fitted=null,cap=null,opening=null,outer=null,last=-1,detail,marks=null,queue=-1,dirty=true,len=-1
 const ready=()=>!!s.marks.some(m=>m.crown)
 // Depth-only shadows should not replace an open calvarium with a solid
 // head. The same material is also used for the local high-density patch.
 const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide})
 depth.onBeforeCompile=h=>{
  h.uniforms.cranialPlane=plane
  h.vertexShader='attribute vec3 bindPoint; varying float bindY;\n'+h.vertexShader.replace(
   '#include <begin_vertex>','#include <begin_vertex>\nbindY=bindPoint.y;')
  h.fragmentShader='uniform vec3 cranialPlane;varying float bindY;\n'+h.fragmentShader.replace(
   '#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\nif(bindY<cranialPlane.x)discard;')
 }
 mesh.customDepthMaterial=depth
 // Clip each actual triangle, retaining the authored hair UVs, normals
 // and seams. The component is rigid; the exposed side is a concave bowl.
 function build(){
  if(cap)return cap
  const G=mesh.geometry,A=G.attributes.uv,S=scan.src,F=scan.tris
  const xyz=[],normals=[],tex=[],strands=[],idx=[],lines=[],cache=new Map(),crossing=new Map()
  function vertex(i){
   if(cache.has(i))return cache.get(i)
   const j=i*3,l=i*8
   const v={x:.956*rest[j],y:bind[j+1]-60,z:.935*rest[j+2],nx:S[l+5],ny:-S[l+6],nz:S[l+7],u:A.getX(i),v:A.getY(i),strand:+(ownership[i]>0)}
   cache.set(i,v);return v
  }
  function seam(i,j){
   const k=Math.min(i,j)*scan.n+Math.max(i,j)
   if(crossing.has(k))return crossing.get(k)
   const a=vertex(i),b=vertex(j),t=clamp((cranialLip-a.y)/(b.y-a.y),0,1)
   const v={y:cranialLip}
   for(const key of ['x','z','nx','ny','nz','u','v','strand'])v[key]=lerp(a[key],b[key],t)
   crossing.set(k,v);return v
  }
  function add(v){
   if(v.id==null){
    v.id=xyz.length/3
    xyz.push(v.x,v.y,v.z);normals.push(v.nx,v.ny,v.nz);tex.push(v.u,v.v);strands.push(v.strand)
   }
   return v.id
  }
  for(let k=0;k<F.length;k+=3){
   if(scan.region[F[k]]!==0)continue
   if(bind[F[k]*3+1]>=vaultY&&bind[F[k+1]*3+1]>=vaultY&&bind[F[k+2]*3+1]>=vaultY)continue
   const polygon=[],edge=[]
   for(let j=0;j<3;j++){
    const p=F[k+j],q=F[k+(j+1)%3]
    const a=bind[3*p+1]<vaultY,b=bind[3*q+1]<vaultY
    if(a)polygon.push(add(vertex(p)))
    if(a!==b){
     const v=seam(p,q);edge.push(v);polygon.push(add(v))
    }
   }
   for(let j=2;j<polygon.length;j++)idx.push(polygon[0],polygon[j],polygon[j-1])
   if(edge.length===2&&ownership[F[k]]<0)lines.push(edge)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(tex,2))
  geometry.setAttribute('strand',new T.Float32BufferAttribute(strands,1))
  geometry.setIndex(idx)
  geometry.computeBoundingBox()
  const center=geometry.boundingBox.getCenter(new V())
  geometry.translate(-center.x,-center.y,-center.z);geometry.computeBoundingSphere()
  const skin=new T.MeshPhongMaterial({map,color:0xf5eeee,specular:0x1f1c27,shininess:30,side:T.DoubleSide})
  // The source scan is Y-up. Match nativeFaces' winding after flipping
  // Y, then use the same authored parting, strand noise and hair BRDF.
  const frame={value:new T.Matrix3()}
  skin.onBeforeCompile=h=>{
   Object.assign(h.uniforms,dyes.fibre)
   h.uniforms.hairFrame=frame
   h.uniforms.capCentre={value:center}
   h.vertexShader='attribute float strand;varying float isLock;varying vec3 capRest;uniform vec3 capCentre;\n'+h.vertexShader.replace(
    '#include <begin_vertex>','#include <begin_vertex>\nisLock=strand;capRest=(position+capCentre)/vec3(.956,.955,.935)+vec3(0.,52.,0.);')
   h.fragmentShader='varying float isLock;varying vec3 capRest;vec4 effect=vec4(0.),weaveDamage=vec4(0.);float bell(float d){return exp(-d*d);}\n'+
    hairBaseShader+h.fragmentShader.replace('#include <map_fragment>',
     '#include <map_fragment>\nfloat wet=0.,rise=0.;if(isLock>.5){brushHair(capRest,-vViewPosition,diffuseColor.rgb,wet,rise);}else{diffuseColor.rgb=mix(vec3(.697,.464,.463),vec3(.753,.524,.538),smoothstep(10.,38.,capRest.z));}')
     .replace('#include <lights_phong_pars_fragment>',hairLights)
  }
  const shell=new T.Mesh(geometry,skin)
  shell.position.copy(center);shell.name='颅盖 · 原始发面';shell.visible=false
  skull.add(shell)
  const kit=neuroKit(T,true),{grid}=kit,tau=Math.PI*2
  const {x:cx,z:cz,scale}=vaultFit
  const [rx,rz]=vaultRadius(cranialLip).map(r=>r*scale),ring=[]
  // Trace only skin edges. A lock sliding over the forehead must
  // neither move the rim nor create a disc across the air behind it.
  const steps=360
  for(let i=0;i<=steps;i++){
   const t=tau*i/steps,x=Math.cos(t),z=Math.sin(t)
   const bone=1/Math.hypot(x/rx,z/rz)
   let reach=0
   for(const [a,b] of lines){
    const dx=b.x-a.x,dz=b.z-a.z,det=dx*z-dz*x
    if(Math.abs(det)<1e-7)continue
    const f=((a.z-cz)*x-(a.x-cx)*z)/det
    if(f<0||f>1)continue
    reach=Math.max(reach,(a.x-cx+f*dx)*x+(a.z-cz+f*dz)*z)
   }
   if(reach<bone)reach=ring.at(-1)?.reach||bone+1.4
   ring.push({x,z,bone,reach})
  }
  function surface(lo,hi,tint){
   grid(steps,6,tint,(u,v)=>{
    const {x,z,bone,reach}=ring[Math.round(u*steps)]
    const f=lerp(lo,hi,v)
    const a=2*Math.PI*u
    const ripple=.043*Math.sin(7*a+.51*Math.sin(26*a))+.031*Math.sin(19*a)+.015*Math.cos(36*a)
    const lane=f+ripple*Math.sin(f*Math.PI)
    const r=lerp(bone*.992,reach+.08,lane)
    const grain=Math.sin(392*u+Math.sin(683*u)*2.44+v*1.6)
    const rough=Math.cos(256*u+f*39.4)
    const vein=.16*Math.pow(Math.abs(Math.sin(47*a+.51*Math.sin(6.2*f)+2.31*Math.cos(12*a))),13)
    const beaded=.61*Math.sin(f*49.+Math.sin(a*5)*.95)+.38*Math.cos(53*a+1.59*f)
    const depth=Math.sin(f*Math.PI)*(.065*grain+.048*beaded+.087*ripple)
    return [cx+x*r,cranialLip+depth,cz+z*r,.93+.069*grain+.05*rough+.105*beaded-vein]
   })
  }
  surface(0,.41,0xc18375);surface(.41,.67,0xf2c295)
  surface(.67,.76,0x9a5e5f);surface(.76,1,0x897382)
  outer=kit.mesh('头皮 · 颅骨外膜')
  outer.userData.cranial='scalp'
  const liner=outer.clone()
  liner.geometry=outer.geometry.clone()
  liner.position.copy(center).multiplyScalar(-1);shell.add(liner)
  // A concave inner table, with the same radius as the stationary rim.
  for(const [a,b,c] of [[.905,.929,0xf5deb5],[.929,.977,0xc2997b],[.977,1,0xe3c9a4]]){
   grid(160,3,c,(u,v)=>{
    const t=tau*u,k=lerp(a,b,v)
    return [cx+rx*Math.cos(t)*k,cranialLip,cz+rz*Math.sin(t)*k,.912+.07*Math.sin(519*u+v)]
   })
  }
  grid(100,28,0xe3cbaa,(u,v)=>{
   const t=tau*u,y=lerp(-41.1,cranialLip,v*v)
   const [w,d]=vaultRadius(y)
   return [cx+w*.906*scale*Math.cos(t),lerp(cranialLip,y+2.64*(1-v),vaultFit.height),cz+d*.906*scale*Math.sin(t),.68+.29*v+.025*Math.sin(75*t+13*v)]
  })
  const bowl=kit.mesh('颅盖 · 内板')
  bowl.position.copy(liner.position);shell.add(bowl)
  for(const obj of [shell,liner,bowl])obj.receiveShadow=true
  cap={vault:true,key:'cranialCap',index:90,label:'颅盖',mesh:shell,center,geometry,
   frame,axis:new V(0,-1,0),response:{squash:0,give:0,drag:.66}}
  return cap
 }
 function ensure(){
  if(fitted)return
  build()
  fitted=makeNeuroModel(T,false,fittedTable,registerVault)
  fitted.root.add(outer)
  for(const o of Object.values(fitted.layers)){
   o.userData.cranial=o.userData.region
   // The upper opening contains only the contents of the vault. The
   // fitted oral and orbital surfaces remain on their own facial rig.
   o.visible=o.userData.region==='base'||organs.includes(o.userData.region)
  }
  skull.add(fitted.root)
  fitted.root.visible=false
 }
 // Use the same cortical surfaces and vessels in and outside the head.
 // The dural fold, brainstem and cerebellum are separate fitted layers.
 // Local coordinates, surface addresses, collisions and grip state are
 // per hemisphere. Only legacy saves with a single loose item use both.
 function cerebrum(key='brain'){
  if(brains[key])return brains[key]
  ensure()
  const keys=key==='brain'?hemispheres:[key],sheets=keys.map(k=>fitted.layers[k])
  const label=key==='brain'?'大脑':cranialParts[key]
  const cortex=hemispheres.includes(key)||key==='brain'
  const flimsy=key==='falx'||key==='circle'
  const firmness=key==='core'?.56:flimsy?.93:.70
  const box=sheets[0].geometry.boundingBox.clone()
  if(sheets.length>1)box.union(sheets[1].geometry.boundingBox)
  const center=box.getCenter(new V()),frame=new T.Object3D()
  frame.position.copy(center);frame.name=label+' · 局部坐标'
  skull.add(frame)
  const half=sheets[0].geometry.attributes.position.count
  const source=new T.BufferGeometry(),cache=[]
  function refresh(){
   if(!source.index){
    const n=half+(sheets[1]?.geometry.attributes.position.count||0)
    const A=sheets[0].geometry.index.array,B=sheets[1]?.geometry.index.array||[]
    const index=new (n>65535?Uint32Array:Uint16Array)(A.length+B.length)
    index.set(A)
    for(let i=0;i<B.length;i++)index[A.length+i]=half+B[i]
    source.setIndex(new T.BufferAttribute(index,1))
    for(const key of ['position','normal','color'])source.setAttribute(key,new T.BufferAttribute(new Float32Array(n*3),3))
    source.setAttribute('tissueHome',source.attributes.position)
   }
   const {position,normal,color}=source.attributes
   for(let i=0;i<sheets.length;i++){
    const sheet=sheets[i],attrs=sheet.geometry.attributes
    const key=sheet.userData.cranial
    cranialContacts(T,sheet,s.detail?s.marks.filter(m=>m.cranial===key):[])
    if(cache[i]===attrs.position.version)continue
    cache[i]=attrs.position.version
    const base=i?half*3:0,p=attrs.position.array,to=position.array
    for(let j=0;j<p.length;j+=3){
     to[base+j]=p[j]-center.x;to[base+j+1]=p[j+1]-center.y;to[base+j+2]=p[j+2]-center.z
    }
    normal.array.set(attrs.normal.array,base);color.array.set(attrs.color.array,base)
    color.needsUpdate=true
   }
   source.computeBoundingBox();source.computeBoundingSphere()
  }
  function loose(){
   refresh()
   const skin=makeVisceralSkin(T,{geometry:source})
   const m=new T.MeshPhongMaterial({side:T.DoubleSide,shininess:31,vertexColors:true,specular:0x26191c})
   return new T.Mesh(skin,m)
  }
  function style(item,fresh=0){
   const m=item.material,g=s.detail?.114+fresh*.134:.021
   m.specular.setRGB(g,g*.8,g*.78)
   m.shininess=51+fresh*34
   if(m.vertexColors!==!!s.detail){
    m.vertexColors=!!s.detail;m.color.setHex(s.detail?0xffffff:0x787889);m.needsUpdate=true
   }
  }
  return brains[key]={key,brain:true,cortex,index:92+organs.indexOf(key),label,mesh:frame,center,geometry:source,held:false,
   refresh,loose,style,half,response:{give:firmness,squash:flimsy?.219:.159,drag:flimsy?.65:.704,recoil:.099,finish:'capsule'}}
 }
 // The two hemispheres, folds, vessels and bone have very different
 // heights at the same opening. Cache axial projections of their real
 // triangles. A grip or removal can uncover the next layer immediately.
 const layers=['base',...organs],tiles=[],zero={x:0,y:0,z:0}
 const grid={scale:2,W:132,H:144,left:-33,top:-36,axial:true}
 function barrier(x,z,p){
  if(!fitted)return p.limit
  const u=Math.round((x+vaultFit.x-grid.left)*grid.scale)
  const v=Math.round((z+vaultFit.z-grid.top)*grid.scale)
  const combined=outsideBody('brain')
  let limit=p.limit
  for(let i=0;i<layers.length;i++){
   const key=layers[i]
   if(i&&(brains[key]?.held||outsideBody(key)||combined&&hemispheres.includes(key)))continue
   const g=fitted.layers[key].geometry,version=g.attributes.position.version
   let tile=tiles[i]
   if(tile?.version!==version){
    tile=tiles[i]=projectDepthTile(g,zero,grid)
    tile.version=version
   }
   const a=u-tile.left,b=v-tile.top
   if(a<0||b<0||a>=tile.width||b>=tile.height)continue
   const d=tile.far[a+tile.width*b]-cranialLip
   if(d<limit){limit=d;p.contact=i?key:null}
  }
  return limit
 }
 function pick(q){
  const key=q.cranial
  if(!opening||!fitted?.root.visible||!organs.includes(key)||hemispheres.includes(key)&&outsideBody('brain'))return
  if(outsideBody(key)||brains[key]?.held||!fitted.layers[key].visible)return
  return {part:cerebrum(key),face:q.triangle}
 }
 function update(inside){
  const changes=marks!==s.marks||len!==s.marks.length||last!==markRevision||detail!==s.detail
  if(changes){
   detail=s.detail;last=markRevision;marks=s.marks;len=marks.length;dirty=true
   opening=ready()
   mesh.userData.vault=opening?vaultY:0
  }
  const preview=typeof actions!=='undefined'?actions.active:null
  plane.value.set(opening?vaultY:0,preview?.site?.crown?preview.progress:0,preview?.dir||1)
  if(!opening||inside){
   if(fitted)fitted.root.visible=false
   return
  }
  ensure()
  fitted.root.visible=true
  const combined=outsideBody('brain')
  for(const k of organs){
   const present=s.sectionOrgans!==false&&!brains[k]?.held&&!(combined&&hemispheres.includes(k))&&!outsideBody(k)
   if(fitted.layers[k].visible!==present){
    fitted.layers[k].visible=present
    dirty=true
   }
  }
  const active=typeof actions!=='undefined'?actions:null
  if(!dirty&&queue===active?.revision)return
  dirty=false;queue=active?.revision
  const staged=(active?.preview||[]).filter(m=>m.cranial)
  const tracks=detail?s.marks.filter(m=>m.cranial).concat(staged):[]
  for(const o of fitted.root.children){
   if(!o.visible)continue
   const m=o.material
   if(m.vertexColors!==!!detail){
    m.vertexColors=!!detail;m.color.setHex(detail?0xffffff:0x787889);m.needsUpdate=true
   }
   cranialContacts(T,o,tracks.filter(t=>t.cranial===o.userData.cranial))
  }
 }
 return {build,update,depth,plane,ready,ensure,cerebrum,pick,barrier,get cap(){return cap},get fitted(){return fitted}}
}

// Contact tracks live in the head's local frame. Limit re-sampling to
// small 3D cells beside the stroke, including the span between samples.
// Only touched layers allocate a rest copy. There is no work when idle.
function cranialContacts(T,mesh,tracks){
 const g=mesh.geometry,attrs=g.attributes
 const pos=attrs.position,col=attrs.color,norm=attrs.normal
 const region=mesh.userData.cranial,solid=region==='base',rim=region==='scalp'
 const step=5,id=(x,y,z)=>x+64*(y+64*z)
 let rest=g.userData.origin
 if(!rest&&!tracks.length)return
 if(!rest){
  rest=g.userData.origin={p:pos.array.slice(),c:col.array.slice(),n:norm.array.slice(),bins:new Map(),active:false}
  const cells=rest.bins
  for(let i=0;i<pos.count;i++){
   const k=id(Math.floor(pos.getX(i)/step),Math.floor(pos.getY(i)/step),Math.floor(pos.getZ(i)/step))
   if(!cells.has(k))cells.set(k,[])
   cells.get(k).push(i)
  }
 }
 if(!rest.active&&!tracks.length)return
 if(rest.active&&tracks.length===rest.tracks.length&&
    tracks.every((v,i)=>v===rest.tracks[i]&&(!v.etch||v.trace===rest.paths[i])&&rest.frame===-1))return
 rest.active=tracks.length>0
 rest.tracks=tracks;rest.paths=tracks.map(t=>t.trace)
 rest.frame=tracks.some(t=>!t.time)?1:-1
 const P=rest.p,C=rest.c,N=rest.n
 pos.array.set(P);col.array.set(C);norm.array.set(N)
 const point=p=>[(p[0]-314)*.956,p[1]-60,p[2]*.935,p[3]??1]
 const original=new T.Vector3(),axis=new T.Vector3(),blend=new T.Vector3()
 for(const m of tracks){
  const kind=m.i,blade=kind===0||kind===7
  const size=m.etch?m.reach*(.46+.54*Math.sqrt(m.trace[0][3])):[1.73,2.72,6.2,3.63,2.92,6.4,3.36,2.65][kind]
  if(!size||!m.trace?.length)continue
  const seen=new Map()
  let a=point(m.trace[0])
  for(const p of m.trace){
   const b=point(p),dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2]
   const inv=1/(dx*dx+dy*dy+dz*dz||1)
   const lo=a.map((v,j)=>Math.floor((Math.min(v,b[j])-size)/step))
   const hi=a.map((v,j)=>Math.floor((Math.max(v,b[j])+size)/step))
   for(let x=lo[0];x<=hi[0];x++)for(let y=lo[1];y<=hi[1];y++)for(let z=lo[2];z<=hi[2];z++){
    const bin=rest.bins.get(id(x,y,z))
    if(!bin)continue
    for(const i of bin){
     const j=3*i,X=P[j]-a[0],Y=P[j+1]-a[1],Z=P[j+2]-a[2]
     const t=clamp((X*dx+Y*dy+Z*dz)*inv,0,1)
     const rr=(X-dx*t)**2+(Y-dy*t)**2+(Z-dz*t)**2
     if(rr>=size*size)continue
     const v=(1-footSoft(.03,1,Math.sqrt(rr)/size))*lerp(a[3],b[3],t)
     if(v>(seen.get(i)||0))seen.set(i,v)
    }
   }
   a=b
  }
  const tint=new T.Color(solid?0x805c48:m.etch?0x533020:kind===5?0x462d2b:kind===2?0x613455:kind===3?0xe1bf91:0x691e32)
  for(const [i,v] of seen){
   const k=3*i
   original.fromArray(P,k)
   const w=clamp(v,0,1),grain=.88+.115*Math.sin(4.3*P[k]+3.22*P[k+1]-2.62*P[k+2])
   const core=blade?w**1.41:w
   const amount=clamp((.18*w+.91*core)*grain,0,1)
   // Use the same inward direction at coincident vertices, including
   // the fine vessels on a fold and the seam between longitude rings.
   axis.set(-P[k]*.68,-12-P[k+1],-4-P[k+2]).normalize()
   if(rim)axis.set(0,1,0)
   const travel=kind===3?0:kind===5?.39:kind===2?1.05:blade?1.43:1.19
   blend.fromBufferAttribute(pos,i).sub(original).addScaledVector(axis,travel*core)
   blend.clampLength(0,1.83).multiplyScalar(solid?.23:rim?.36:1).add(original)
   pos.setXYZ(i,blend.x,blend.y,blend.z)
   col.setXYZ(i,lerp(col.getX(i),tint.r,amount),lerp(col.getY(i),tint.g,amount),lerp(col.getZ(i),tint.b,amount))
  }
 }
 if(tracks.length){
  g.computeVertexNormals()
  for(const [i,j] of g.userData.stitches||[]){
   axis.fromBufferAttribute(norm,i).add(blend.fromBufferAttribute(norm,j)).normalize()
   norm.setXYZ(i,axis.x,axis.y,axis.z);norm.setXYZ(j,axis.x,axis.y,axis.z)
  }
 }
 pos.needsUpdate=col.needsUpdate=norm.needsUpdate=true
 g.computeBoundingBox();g.computeBoundingSphere()
}
