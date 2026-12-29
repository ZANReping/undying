// Reusable anchors for physical tools. Only the small descriptor is
// saved. Bind coordinates are used to relocate points after re-tailoring.
function makeTouchPoints(T,model,patient,loose,ward){
 const V=T.Vector3,Q=T.Quaternion
 const mesh=patient.mesh,F=patient.surfaceIndex,A=mesh.geometry.attributes
 const tri=new T.Triangle(),point=new V(),best=new V(),bary=new V(),tmp=new V(),axis=new V()
 const P=A.position.array,B=A.bindPoint.array,N=A.normal.array
 function descriptor(q){
  if(!q?.world)return null
  if(q.item||q.loose){
   const o=q.item?.group||q.loose.mesh
   o.updateWorldMatrix(true,false)
   const pt=o.worldToLocal(q.world.clone())
   return {item:q.item?.key,loose:q.loose?.key,local:pt.toArray()}
  }
  if(q.cranial||q.organ){
   const obj=q.cranial?patient.cranial?.fitted?.layers[q.cranial]:q.organ.mesh
   if(!obj)return
   return {cranial:q.cranial,organ:q.organ?.key,inside:obj.worldToLocal(q.world.clone()).toArray()}
  }
  if(!q.anchor)return null
  const a=q.anchor
  return {a:a.slice(),bind:[q.x,q.y,q.depthZ],region:q.region,p:q.p,cap:q.cap,tile:q.tile,back:q.back,fabric:q.fabric,hair:q.hair,tuft:q.tuft}
 }
 function make(data){
  if(!data)return
  return {data,pos:new V(),normal:new V(),offset:new V(),rot:new Q(),v:-1,ok:false}
 }
 function place(a,data,out){
  const i=a[0]*3,j=a[1]*3,k=a[2]*3
  const l=a[3],m=a[4],n=a[5]
  return out.set(l*data[i]+m*data[j]+n*data[k],l*data[i+1]+m*data[j+1]+n*data[k+1],l*data[i+2]+m*data[j+2]+n*data[k+2])
 }
 // A second section can reorder the atlas. Match the actual plane
 // and side, not just the two faces' nearly identical bind positions.
 function faceTile(d){
  const id=d.region,cap=d.cap
  const cuts=id===0?neckJoint.planes:id===3?trunk.cuts:rig[id]?.cuts
  const i=cuts?.findIndex(m=>Math.abs(m.y-cap.y)<.0005)
  return i>=0?sectionTile(id,i,cap.free):-1
 }
 function relocate(site){
  const d=site.data
  const changed=site.v!==F.version
  if(!changed)return !!site.anchor
  site.v=F.version;site.anchor=null;site.patch=null
  // Prefer the very same vertices. Adjacent fingers and the inner
  // surfaces of folds can have nearly identical chart coordinates.
  const a=d.a
  if(d.cap){
   const tile=faceTile(d)
   if(tile<0)return false
   const q=closest(tmp.fromArray(d.bind),11,(id,i)=>id===d.region&&A.section.array[4*i+3]>.5&&A.hitPage.array[2*i]===tile,true)
   if(q){site.anchor=q.anchor;d.tile=tile}
  }else if(a?.length===9&&a.slice(0,3).every(i=>i>=0&&i<patient.vertexCount)&&
    place(a,B,tmp).distanceToSquared(axis.fromArray(d.bind))<.018&&
    d.fabric===!!(panelEdges(...place(a,A.rest.array,axis).toArray(),d.region,s.outfit,0,d.bind[1])>=0&&d.region!==0)){
   site.anchor=a.slice();site.anchor[6]=site.v
  }else{
   const q=closest(tmp.fromArray(d.bind),11,(id,i)=>id===d.region&&A.section.array[4*i+3]<=.5,true)
   if(q)site.anchor=q.anchor
  }
  return !!site.anchor
 }
 const attached=new WeakMap()
 function inherit(site){
  if(!site)return false
  const d=site.data
  const f=d.item?null:patient.fragments.owner(d)
  const p=ward.props.items.get(d.item||f?.uid)
  if(!p?.digit||attached.get(d)===p.digit)return false
  // Local cuts are reconstructed from the posed mesh on load. Rebase
  // an original material point against that same mesh exactly once.
  // Stored remnants already have immutable vertices in local space.
  const {guide}=p.digit
  if(d.a&&p.fragment){
   if(!p.digitPoint?.(d))return false
   d.item=p.key
  }
  if(!d.local)return false
  if(!d.joint||p.fragment){
   const at=point.fromArray(d.local)
   const t=d.a&&p.fragment?patient.fragments.offset(p.fragment,d.a):null
   let dist=Infinity,lo,hi,u
   for(let i=1;i<guide.length;i++){
    const a=guide[i-1],b=guide[i]
    best.fromArray(a.c);axis.fromArray(b.c).sub(best)
    const v=clamp(t==null?tmp.subVectors(at,best).dot(axis)/(axis.lengthSq()||1):(t-a.t)/(b.t-a.t),0,1)
    const r=t==null?best.addScaledVector(axis,v).distanceToSquared(at):Math.abs(lerp(a.t,b.t,v)-t)
    if(r<dist){dist=r;lo=a;hi=b;u=v}
   }
   const c=best.fromArray(lo.c).lerp(tmp.fromArray(hi.c),u)
   const n=axis.fromArray(lo.axis).lerp(tmp.fromArray(hi.axis),u).normalize()
   const r=lerp(lo.r,hi.r,u)
   // A grip on the very tip needs enough purchase for the loop.
   d.joint={c:c.toArray(),axis:n.toArray(),r:Math.max(.72,r)}
   d.outward??=tmp.subVectors(at,c).normalize().toArray()
  }
  attached.set(d,p.digit)
  return true
 }
 function available(d){
  if(!d)return true
  if(d.item?.startsWith('chip-'))return ward.props.items.has(d.item)||!!s.remnants?.some(r=>r.id===d.item)||
   localCuts().some(f=>f.uid===d.item&&!f.gone)
  return !patient.fragments.owner(d)?.gone
 }
 function read(site){
  if(!site)return false
  site.ok=false
  const d=site.data
  if(site.knit){
   const item=site.knit,{region:id}=d
   if(patient.footwear?.sides[id-5]?.sock!==item||!item.mesh.visible||
     item.top!==d.top||item.cuts!==d.cuts||s.footwear[id-5]?.sock!==item.key)return false
   const k=item.partitions?.[d.stitch[0]]
   site.chain=k==null?rig[id].parts.at(-1):rig[id].parts[k]
   if(site.chain?.gone)return false
   place(d.stitch,item.pos,site.pos)
   place(d.stitch,item.norm,site.normal).normalize()
   return site.ok=site.normal.lengthSq()>.9&&Number.isFinite(site.pos.lengthSq())
  }
  if(d.item||d.a&&s.fragments?.length){
   inherit(site)
   // Never fall through to closest() for a missing tip. That would
   // silently transfer its forces onto the nearest surviving finger.
   if(!d.item&&patient.fragments.owner(d))return false
  }
  if(d.inside){
   site.part=d.organ?patient.organs.cavities.visible.find(p=>p.key===d.organ):null
   const o=d.cranial?patient.cranial?.fitted?.layers[d.cranial]:site.part?.mesh
   if(!o?.visible)return false
   o.updateWorldMatrix(true,false)
   site.pos.fromArray(d.inside).applyMatrix4(o.matrixWorld);site.pos.y*=-1
   site.normal.fromArray(d.inside).normalize().transformDirection(o.matrixWorld);site.normal.y*=-1
   if(site.normal.lengthSq()<.01)site.normal.set(0,0,1)
  }else if(d.local){
   const p=d.item?(ward.props.items.get(d.item)||ward.fixtures.byName[d.item]):s.loose?.[d.loose]&&!s.loose[d.loose].gone&&loose.pieces.get(d.loose)
   if(!p)return false
   const o=p.group||p.mesh
   if(o.matrixAutoUpdate)o.updateMatrix()
   const pos=site.pos.fromArray(d.local)
   pos.applyMatrix4(o.matrix)
   if(site.obj!==p){
    site.obj=p
    site.anchor=site.pin=site.patch=site.chain=site.at=site.c=site.node=site.film=null
   }
   site.normal.fromArray(d.outward||d.local).normalize().transformDirection(o.matrix)
   if(site.normal.lengthSq()<.01)site.normal.set(0,0,1)
   site.rot.copy(o.quaternion)
  }else{
   if(wasteAt(d.region,d.bind[1],d.cap)||!relocate(site))return false
   const a=site.anchor
   if(d.tuft?.tri){
    if(!patient.hair.extra?.anchor(d.tuft,site.pos,site.normal))return false
   }else{place(a,P,site.pos);place(a,N,site.normal).normalize()}
   const id=d.region,y=d.bind[1]
   const c=segmentAt(id,y,d.cap)
   site.chain=c
   site.node=c?c.edges.find(e=>y<=e.b.by)?.b||c.nodes.at(-1):
    id===0&&(!neckJoint.mark||y<neckLine)?spine.head:trunkPart(y,d.cap)||trunk.upper
   site.rot.identity()
  }
  return site.ok=Number.isFinite(site.pos.lengthSq())
 }
 // A knitted layer has its own material chart. Never reproject the
 // first contact through a loose cuff onto the leg underneath.
 function stocking(item,needle){
  const site=make({stitch:[...needle.ids,...needle.weights.toArray()],d:needle.d,angle:needle.angle,
   region:item.id,top:item.top,cuts:item.cuts})
  site.knit=item
  if(read(site))return site
 }
 let knitRay
 const stitches=[]
 function followKnit(site,target){
  const obj=site.knit.mesh
  const ray=knitRay??=new T.Raycaster(undefined,undefined,0,4.2)
  ray.ray.direction.copy(site.normal).negate()
  ray.ray.origin.copy(target).addScaledVector(site.normal,2.1)
  ray.ray.origin.y*=-1;ray.ray.direction.y*=-1
  stitches.length=0
  const h=ray.intersectObject(obj,false,stitches)[0]
  if(h)return stocking(site.knit,site.knit.grabPoint(h))
 }
 function contact(q){
  if(q.attire?.kind==='sock'&&q.needle)return stocking(q.attire,q.needle)
  const s=make(descriptor(q))
  if(read(s))return s
 }
 // Include long and thin triangles at the very edge of an active block.
 function closest(p,range,test,material=false){
  if(!F.triangles)return
  if(!material)F.updateBounds()
  const src=material?B:P,ix=F.triangles
  let limit=range*range,j=-1
  for(const bin of F.bins()){
   const bounds=material?bin.material:bin.current
   const lo=bounds.min,hi=bounds.max
   const dx=Math.max(0,lo.x-p.x,p.x-hi.x),dy=Math.max(0,lo.y-p.y,p.y-hi.y),dz=Math.max(0,lo.z-p.z,p.z-hi.z)
   if(dx*dx+dy*dy+dz*dz>limit)continue
   for(const offset of bin.list){
    const u=ix[offset],v=ix[offset+1],w=ix[offset+2]
    // Reject the triangle by its coordinate intervals before evaluating
    // metadata, skin normals or the seven closest-point regions.
    const a=3*u,b=3*v,c=3*w
    const dx=Math.max(0,Math.min(src[a],src[b],src[c])-p.x,p.x-Math.max(src[a],src[b],src[c]))
    if(dx*dx>=limit)continue
    const dy=Math.max(0,Math.min(src[a+1],src[b+1],src[c+1])-p.y,p.y-Math.max(src[a+1],src[b+1],src[c+1]))
    if(dx*dx+dy*dy>=limit)continue
    const dz=Math.max(0,Math.min(src[a+2],src[b+2],src[c+2])-p.z,p.z-Math.max(src[a+2],src[b+2],src[c+2]))
    if(dx*dx+dy*dy+dz*dz>=limit||test&&!test(bin.id,u,v,w))continue
    tri.a.fromArray(src,3*u);tri.b.fromArray(src,3*v);tri.c.fromArray(src,3*w)
    tri.closestPointToPoint(p,point)
    const d=p.distanceToSquared(point)
    if(d>=limit||!Number.isFinite(d))continue
    j=offset;limit=d;best.copy(point)
   }
  }
  if(j<0)return
  const face={a:ix[j],b:ix[j+1],c:ix[j+2]}
  if(material){
   tri.a.fromArray(B,3*face.a);tri.b.fromArray(B,3*face.b);tri.c.fromArray(B,3*face.c)
   tri.getBarycoord(best,bary)
   best.setScalar(0).addScaledVector(tmp.fromArray(P,3*face.a),bary.x).addScaledVector(tmp.fromArray(P,3*face.b),bary.y)
    .addScaledVector(tmp.fromArray(P,3*face.c),bary.z)
  }
  const world=best.clone();world.y*=-1
  const q=mesh.userData.pick({point:world,face})
  return {...q,world,owner:mesh,distance:Math.sqrt(limit)}
 }
 function asHit(site){
  const d=site.data
  if(!d.bind||d.item)return null
  const world=site.pos.clone();world.y*=-1
  const [x,y,z]=d.bind
  return {...d,x,y,depthZ:z,c:site.chain,anchor:site.anchor,world,owner:mesh,n:site.node}
 }
 // Passage radii match the fitted dental opening, removed globe and
 // normalized section rings. Intact skin is always a closed collider.
 function openingId(m){return 'opening:'+ [m.seed,m.time,m.region,m.x,m.y].join('/')}
 function passage(q){
  if(!q||q.item||q.loose)return
  if(q.world&&!q.cap&&!q.hair&&(q.region===3||q.organ)){
   const {x,y,z}=q.world,field=patient.interior
   const h=field?.sample(x,-y,z,0,false)
   // The ray may have landed on a raised cloth panel in front of
   // the fitted rim. Only follow the inlet past the usual surface
   // tolerance when that material point is inside a removed island.
   // sample() still bounds the approach and the live rim clearance.
   const onWindow=h?.port.kind==='window'
   const through=onWindow&&q.anchor&&q.region===3&&patient.tissue.insideIsland(q.x,q.y,q.depthZ)
   if(h&&(h.inward> -2.4||through)&&h.clearance>.36&&(onWindow||q.organ&&h.port.slice!=null)){
    return {key:h.port.key,label:h.port.label,r:h.clearance,depth:h.port.limit}
   }
  }
  if(q.cranial)return {key:'vault',label:'颅腔',r:14,depth:17}
  if(q.organ)return {key:'organ-'+q.organ.key,label:'胸腹断面',r:7,depth:13}
  if(!q.anchor||q.hair)return
  const {cap,p,x,y}=q
  if(cap){
   // A deformed cap can move the visible aperture beyond its
   // rest UV. Check the same live rim used by the physics solver.
   if(q.world&&(cap.torso||!p)){
    const keys=cap.torso?['torso'+cap.y+'-'+cap.free]:['trachea'+cap.free,'oesophagus'+cap.free]
    for(const key of keys){
     const f=patient.interior,port=f?.find(key)
     if(!port)continue
     const h=f.sample(q.world.x,-q.world.y,q.world.z,0,port.head,key)
     if(h&&h.inward> -2.4&&h.clearance>.09)return {key,label:port.label,r:port.r,depth:port.limit}
    }
   }
   if(cap.torso&&Math.hypot(cap.u,cap.v)<.77)return {key:'torso'+cap.y+'-'+cap.free,label:y<175?'胸腔':'腹腔',r:10,depth:23}
   if(!p){
    const u=cap.u,v=cap.v
    if(Math.hypot(u/.225,(v-.321)/.21)<1.21)return {key:'trachea'+cap.free,label:'气管',r:2.14,depth:10}
    if(Math.hypot((u+.051)/.22,(v+.098)/.135)<1.21)return {key:'oesophagus'+cap.free,label:'食管',r:1.14,depth:9}
   }
   return
  }
  if(p===0&&!q.back){
   if(Math.abs(x-314.54)<5.76&&Math.abs(y-91.11)<3.27&&q.depthZ>9)
    return {key:'mouth',label:'口腔',r:2.57,depth:12}
   for(const part of patient.eyes.parts){
    if(!outsideBody(part.key)&&!part.held)continue
    if(Math.hypot((x-part.x)/9,(y-part.y)/6.4)<1)return {key:part.key,label:part.label+'眶',r:5.78,depth:12.6}
   }
  }
  if(s.marks?.length&&typeof actions!=='undefined'){
   const wound=actions.handles.nearest(q,false)
   if(wound&&wound.old>.09&&wound.radius>1.15&&wound.d<wound.radius+.61){
    // Without an actual window this is a surface cut, regardless of
    // the length of the stroke or how far the banks have been pulled.
    const level=throughPower(0,wound.power,wound.mark.cloth)
    return {key:openingId(wound.mark),label:'切口',r:Math.min(12,wound.radius*.89),
     depth:Math.min(6,.45+5.55*level),mark:wound.mark}
   }
  }
 }
 function exists(key){
  if(key.startsWith('window-'))return !!patient.interior?.find(key)
  if(key==='vault')return !!s.marks.find(m=>m.crown)
  if(key==='leftEye'||key==='rightEye')return outsideBody(key)
  if(key.startsWith('trachea')||key.startsWith('oesophagus'))return !!neckJoint.mark
  if(key.startsWith('torso'))return trunk.cuts.some(c=>key==='torso'+c.y+'-true'||key==='torso'+c.y+'-false')
  if(key.startsWith('organ-'))return !outsideBody(key.slice(6))
  if(key.startsWith('opening:')){
   const mark=s.marks.find(m=>openingId(m)===key)
   return !!mark&&patient.tissue.openings.value(mark)>.05
  }
  if(key.startsWith('opening'))return patient.tissue.openings.value(s.marks[Number(key.slice(7))]||{})>.05
  return true
 }
 return {descriptor,make,read,inherit,available,contact,followKnit,closest,asHit,place,passage,exists}
}
