// Intersect the indexed organ surface with a local half-space. Adjacent
// faces share edge samples. Reconstruct individual rings so separate
// folds of an intestine never get bridged by a common triangle fan.
function trimOrgan(T,g,axis,value,sign){
 const attr=g.attributes,P=attr.position.array,C=attr.color.array,F=g.index.array
 const verts=[],colors=[],faces=[],samples=new Map(),nodes=new Map()
 // Almost all triangles fall wholly on one side. Map uncut vertices
 // directly and reserve edge interpolation and ring building for the rim.
 const remap=new Int32Array(attr.position.count).fill(-1)
 function original(i){
  if(remap[i]!==-1)return remap[i]
  const k=3*i
  remap[i]=verts.length/3
  verts.push(P[k],P[k+1],P[k+2]);colors.push(C[k],C[k+1],C[k+2])
  return remap[i]
 }
 const x=(axis+1)%3,y=(axis+2)%3
 const add=(p,c)=>{
  const i=verts.length/3
  verts.push(...p);colors.push(...c);return i
 }
 function vertex(i,j){
  if(i>j)[i,j]=[j,i]
  const key=i*attr.position.count+j
  if(samples.has(key))return samples.get(key)
  const t=i===j?0:clamp((value-P[3*i+axis])/(P[3*j+axis]-P[3*i+axis]),0,1)
  const sample=a=>[0,1,2].map(k=>lerp(a[3*i+k],a[3*j+k],t))
  const p=sample(P)
  if(i!==j)p[axis]=value
  const v=add(p,sample(attr.color.array))
  samples.set(key,v);return v
 }
 function node(v){
  const u=verts[3*v+x],w=verts[3*v+y],key=Math.round(u*1e5)+'/'+Math.round(w*1e5)
  if(!nodes.has(key))nodes.set(key,{v,p:new T.Vector2(u,w),links:[]})
  return nodes.get(key)
 }
 for(let j=0;j<F.length;j+=3){
  const a=F[j],b=F[j+1],c=F[j+2]
  const keepA=(P[3*a+axis]-value)*sign>=0,keepB=(P[3*b+axis]-value)*sign>=0,keepC=(P[3*c+axis]-value)*sign>=0
  if(!keepA&&!keepB&&!keepC)continue
  if(keepA&&keepB&&keepC){
   faces.push(original(a),original(b),original(c))
   continue
  }
  const ids=[],rim=[]
  for(let k=0;k<3;k++){
   const a=F[j+k],b=F[j+(k+1)%3]
   const inside=(P[3*a+axis]-value)*sign>=0
   if(inside)ids.push(original(a))
   if(inside!==((P[3*b+axis]-value)*sign>=0)){
    const v=vertex(a,b)
    ids.push(v);rim.push(node(v))
   }
  }
  for(let k=2;k<ids.length;k++)faces.push(ids[0],ids[k-1],ids[k])
  if(rim.length===2&&rim[0]!==rim[1]){
   rim[0].links.push(rim[1]);rim[1].links.push(rim[0])
  }
 }
 if(!faces.length)return null
 for(const first of nodes.values()){
  if(first.seen)continue
  const ring=[]
  let p=first
  while(p&&!p.seen){
   p.seen=true;ring.push(p)
   p=p.links.find(n=>!n.seen)
  }
  if(ring.length<3)continue
  const points=ring.map(n=>n.p)
  const cap=ring.map(({v})=>{
   const k=v*3
   return add(verts.slice(k,k+3),[colors[k]*.61+.13,colors[k+1]*.48+.027,colors[k+2]*.49+.036])
  })
  for(const [i,j,k] of T.ShapeUtils.triangulateShape(points,[])){
   if(sign>0)faces.push(cap[i],cap[k],cap[j])
   else faces.push(cap[i],cap[j],cap[k])
  }
 }
 const out=new T.BufferGeometry()
 out.setAttribute('position',new T.Float32BufferAttribute(verts,3))
 out.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 out.setIndex(faces);out.computeBoundingBox()
 return out
}

// Saved pieces carry their original material interval and a short list
// of local cuts. The full vertex buffers never enter the save file.
function makeCavities(T,parent,getPart,makeMaterial,windows,envelope){
 const V=T.Vector3,cache=new Map(),visible=[]
 const pose=envelope?.pose||poseInsideMesh
 let headSource=null
 let layout=''
 const keyOf=d=>d.root+'@'+[d.lo,d.hi,...d.path.flat()].join('/')
 function build(d){
  if(!d||!Array.isArray(d.path)||d.path.length>5||!Number.isFinite(d.lo)||!Number.isFinite(d.hi)||d.lo>=d.hi)return
  const base=d.head?headSource?.(d.root):getPart(d.root)
  if(!base||!d.head&&organBone(base.index))return
  if(!d.path.every(p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite)))return
  const key=keyOf(d)
  if(cache.has(key))return cache.get(key)
  let g=base.geometry
  const planes=d.head?d.path:[[1,d.lo-base.center.y,1],[1,d.hi-base.center.y,-1],...d.path]
  for(const [axis,h,sign] of planes){
   if(![0,1,2].includes(axis)||!Number.isFinite(h)||Math.abs(sign)!==1)return
   const a=g.boundingBox.min.getComponent(axis),b=g.boundingBox.max.getComponent(axis)
   if(sign===1?h<=a:h>=b)continue
   if(sign===1?h>=b-.025:h<=a+.025)return
   g=trimOrgan(T,g,axis,h,sign)
   if(!g)return
  }
  if(g===base.geometry)g=g.clone()
  const pivot=g.boundingBox.getCenter(new V())
  g.translate(-pivot.x,-pivot.y,-pivot.z)
  g.setAttribute('normal',new T.BufferAttribute(new Float32Array(g.attributes.position.array.length),3))
  g.boundingSphere=new T.Sphere()
  finishVisceralSkin(g)
  g.setAttribute('tissueHome',g.attributes.position)
  g.setAttribute('wallSpace',new T.BufferAttribute(new Float32Array(g.attributes.position.count*3),3))
  const part={key,index:base.index,label:base.label,slice:d,pivot,center:base.center.clone().add(pivot),geometry:g,
   response:base.response,safe:base.safe,damage:0,localDamage:0,held:false}
  const mesh=part.mesh=new T.Mesh(g,makeMaterial(part))
  mesh.name=key;mesh.receiveShadow=true;mesh.frustumCulled=false
  mesh.userData.pick=hit=>({organ:part,triangle:hit.face,p:part.center.y<174?3:4,
   region:3,x:314+part.center.x,y:part.center.y,depthZ:part.center.z})
  cache.set(key,part)
  return part
 }
 // A side opening in an already separated torso must show exactly
 // the same local slice as the corresponding end window. Reuse its
 // vertices and tissue uniforms, with a second stencil id only when
 // both openings are present. This also gives picking the right key.
 const split=new Set()
 function aperture(part,live){
  if(!live||!split.has(part.slice.root)){
   if(part.portal)part.portal.visible=false
   return
  }
  const m=part.mesh
  if(!part.portal){
   const style=m.material.clone()
   style.onBeforeCompile=m.material.onBeforeCompile
   style.stencilRef=1;style.stencilFunc=T.EqualStencilFunc
   style.stencilWrite=true;style.stencilWriteMask=0
   const o=part.portal=new T.Mesh(m.geometry,style)
   o.frustumCulled=false;o.renderOrder=8;o.raycast=()=>{}
   o.name=m.name;o.receiveShadow=true
   parent.add(o)
  }
  const o=part.portal
  o.visible=true;o.geometry=m.geometry
  o.position.copy(m.position);o.quaternion.copy(m.quaternion);o.scale.copy(m.scale)
  o.material.color.copy(m.material.color);o.material.emissive.copy(m.material.emissive)
 }
 function available(part){
  const d=part.slice
  if(bodyShift((d.lo+d.hi)*.5).gone||part.held||outsideBody(d.root)||outsideBody(part.key))return false
  // A later cut may subdivide an interval already lifted out.
  for(const k in s.loose){
   const old=s.loose[k].slice
   if(old?.root===d.root&&old.lo<=d.lo&&old.hi>=d.hi)return false
  }
  return true
 }
 function poseSlice(part){
  const {mesh,center:c,slice:d}=part
  const shift=bodyShift((d.lo+d.hi)*.5)
  const scale=(d.hi-d.lo-2.8)/(d.hi-d.lo),mid=(d.lo+d.hi)*.5
  const top=footSoft(225,112,c.y),turn=Math.atan2(spine.neck.x-314,230-spine.neck.y)*top
  mesh.rotation.set(0,0,turn);mesh.scale.set(.73,scale,.77)
  const x=314+c.x*.73-(c.y-230)*Math.sin(turn),y=mid+(c.y-mid)*scale,z=3+c.z*.77
  envelope?.release(mesh)
  envelope?.fit(mesh,shift,x,y,z,1.8)
  pose(mesh,shift,x,y,z)
  mesh.material.color.setScalar(.84);mesh.material.emissive.setHex(0x140507)
  organEtching(part)
  part.flags.set(0,0,s.detail?1:0,0)
 }
 // Capture a retained part even if the player has hidden this layer.
 // Fit only once at archival time, without exposing the mesh or portal.
 function capture(part){
  if(!available(part))return false
  if(!part.mesh.visible)poseSlice(part)
  return true
 }
 function update(parts,show,open=false){
  const signature=trunk.cuts.map(m=>m.y).join('/')
  if(layout!==signature){
   layout=signature
   split.clear()
   for(const part of visible){
    parent.remove(part.mesh)
    if(part.portal){
     parent.remove(part.portal);part.portal.material.dispose();part.portal=null
    }
   }
   visible.length=0
   if(signature){
    const edges=[100,...trunk.cuts.map(m=>m.y),organSliceEnd]
    for(let j=1;j<edges.length;j++){
     const lo=edges[j-1],hi=edges[j]
     for(const part of parts){
      if(organBone(part.index))continue
      const box=part.geometry.boundingBox
      const a=box.min.y+part.center.y,b=box.max.y+part.center.y
      if(j>1&&a<lo&&b>lo)split.add(part.key)
      if(b<=lo+.25||a>=hi-.25||Math.min(hi-b,a-lo)>22)continue
      const piece=build({root:part.key,lo,hi,path:[]})
      if(!piece)continue
      windows?.bind(piece.mesh,7+j)
      parent.add(piece.mesh);visible.push(piece)
     }
    }
   }
   for(const [key,p] of cache)if(!visible.includes(p)&&!outsideBody(key)){
    envelope?.discard(p.mesh);discardInterior(p.mesh);p.geometry.dispose();p.mesh.material.dispose();cache.delete(key)
   }
  }
  for(const part of visible){
   const {mesh,slice:d}=part
   mesh.visible=(show||open&&split.has(d.root))&&available(part)
   if(!mesh.visible){if(part.portal)part.portal.visible=false;continue}
   poseSlice(part)
   aperture(part,open)
   mesh.visible=show
  }
 }
 return {update,build,capture,visible,split,keyOf,setHeadSource(fn){headSource=fn}}
}

// Saw coordinates remain local to the selected object during its fall.
function organSawPlan(T,q){
 const part=q.organ||q.loose?.part
 if(!part||part.eye||part.vault||organBone(part.index)&&!part.head&&!part.slice?.head||!q.world||!part.geometry?.boundingBox)return
 const mesh=q.loose?.mesh||part.mesh,box=part.geometry.boundingBox
 const size=box.getSize(new T.Vector3()),local=interiorPoint(mesh,mesh.worldToLocal(q.world.clone()))
 const d=part.slice||{root:part.key,lo:100,hi:organSliceEnd,path:[],head:part.head||undefined}
 if(d.path.length>=5)return
 const axis=[0,1,2].sort((a,b)=>size.getComponent(b)-size.getComponent(a))[0]
 const width=size.getComponent(axis)
 if(width<3.4)return
 const edge=Math.max(1.35,width*.12)
 const at=clamp(local.getComponent(axis),box.min.getComponent(axis)+edge,box.max.getComponent(axis)-edge)
 const value=at+(part.pivot?.getComponent(axis)||0)+.000037
 const travel=axis===0?1:0,depth=3-axis-travel
 const middle=box.getCenter(new T.Vector3()).setComponent(axis,at)
 function frame(){
  mesh.updateWorldMatrix(true,false)
  const direction=i=>new T.Vector3().setComponent(i,1).transformDirection(mesh.matrixWorld)
  return {o:middle.clone().applyMatrix4(mesh.matrixWorld),u:direction(travel),n:direction(depth)}
 }
 return {organ:true,mesh,part,d,axis,value,frame,r:size.getComponent(travel)*mesh.scale.getComponent(travel)*.5,
  depth:size.getComponent(depth)*mesh.scale.getComponent(depth)*.5}
}
