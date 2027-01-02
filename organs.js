// Chest and abdomen are a second, occluded mesh assembly. The body
// bounds the opening through which a player can pick. Both contacts and
// the inspection camera use the very same anatomy, in the same pose.
// Wounds use positive sample radii. Reserve the unused slots for
// surface erosion in the same local frame, including an extracted part.
// This reuses the existing material and avoids a decal pass or texture.
function organEtching(part){
 if(!part.samples||part.etchRevision===markRevision)return
 part.etchRevision=markRevision
 const slots=part.samples
 let i=0
 while(i<slots.length&&slots[i].w>0)i++
 for(let j=s.marks.length-1;j>=0&&i<slots.length;j--){
  const m=s.marks[j]
  if(!m.etchPart||m.etchPart!==part.key||!m.etchLocal)continue
  const [x,y,z]=m.etchLocal
  slots[i++].set(x,y,z,-m.reach*(.18+.85*Math.sqrt(m.trace[0][3])))
 }
 for(;i<slots.length&&slots[i].w<0;i++)slots[i].set(0,0,0,0)
}
function visceralTool(i){
 return i===0||i===4||i===6||i===7
}
function visceralStroke(m){
 return !m.cut&&!m.cap&&m.spatial&&m.region===3&&visceralTool(m.i)&&
  (m.p===3||m.p===4)&&m.trace?.some(p=>p[1]>114&&p[1]<pelvicEnd&&throughPower(m.i,p[3],m.cloth)>.74)
}
// Stencil and outer material use an identical aperture test. The
// stencil also keeps animated parts inside the model at every angle.
const apertureTest='weaveDamage.z>6.1 && effect.x>.61 && effect.y>2.24'
// Rasterise the outer contact and each part's own depth range once in
// rest space. Bounded per-part tiles avoid allocating a full 3D grid.
// The first surface includes cartilage, ribs, vessels and the spine.
// Using actual triangles avoids having two unrelated sets of hitboxes.
// A compact depth tile for either axial (X,Z) or frontal (X,Y)
// projection. The assembly may also request a shared first-hit map.
// Only the part's projected bounds occupy storage.
function projectDepthTile(geometry,center,grid,atlas,index){
 const {scale,W,H,left:x0,top:y0,axial}=grid
 const a=geometry.attributes.position.array,faces=geometry.index.array
 const v=new Float32Array(a.length),row=axial?'z':'y',col=axial?'y':'z'
 const ky=axial?2:1,kz=3-ky
 for(let j=0;j<a.length;j+=3){
  v[j]=(a[j]+center.x-x0)*scale
  v[j+1]=(a[j+ky]+center[row]-y0)*scale
  v[j+2]=a[j+kz]+center[col]
 }
 const box=geometry.boundingBox
 const left=clamp(Math.floor(scale*(center.x+box.min.x-x0)),0,W)
 const top=clamp(Math.floor(scale*(center[row]+box.min[row]-y0)),0,H)
 const width=clamp(1+Math.ceil(scale*(center.x+box.max.x-x0)),left,W)-left
 const height=clamp(1+Math.ceil(scale*(center[row]+box.max[row]-y0)),top,H)-top
 const near=new Float32Array(width*height).fill(-Infinity)
 const far=new Float32Array(width*height).fill(Infinity)
 for(let k=0;k<faces.length;k+=3){
  const i=faces[k]*3,j=faces[k+1]*3,l=faces[k+2]*3
  const x=v[i],y=v[i+1],a=v[j]-x,b=v[j+1]-y,c=v[l]-x,d=v[l+1]-y
  const det=a*d-b*c
  if(Math.abs(det)<1e-8)continue
  const x0=Math.max(0,Math.ceil(Math.min(x,v[j],v[l]))),x1=Math.min(W-1,Math.max(x,v[j],v[l]))
  const y0=Math.max(0,Math.ceil(Math.min(y,v[j+1],v[l+1]))),y1=Math.min(H-1,Math.max(y,v[j+1],v[l+1]))
  for(let r=y0;r<=y1;r++)for(let h=x0;h<=x1;h++){
   const u=(d*(h-x)-c*(r-y))/det,w=(a*(r-y)-b*(h-x))/det
   if(u<0||w<0||u+w>1)continue
   const depth=v[i+2]+u*(v[j+2]-v[i+2])+w*(v[l+2]-v[i+2])
   const p=r*W+h,t=(r-top)*width+h-left
   if(depth>near[t])near[t]=depth
   if(depth<far[t])far[t]=depth
   if(atlas){
    if(depth>atlas.z[p]){atlas.ids[p]=index+1;atlas.z[p]=depth}
    if(depth<atlas.z[p+atlas.n]){atlas.ids[p+atlas.n]=index+1;atlas.z[p+atlas.n]=depth}
   }
  }
 }
 return {left,top,width,height,near,far}
}
function organSections(parts){
 const scale=3,left=-39,origin=314+left,W=-2*left*scale,H=(organSliceEnd-112)*scale,N=W*H
 const ids=new Uint8Array(2*N),z=new Float32Array(2*N),tiles=[]
 const grid={scale,W,H,left,top:112,axial:false},atlas={ids,z,n:N}
 z.fill(-Infinity,0,N);z.fill(Infinity,N)
 function raster(part){
  const t=projectDepthTile(part.geometry,part.center,grid,atlas,part.index)
  t.part=part;tiles.push(t)
 }
 function at(x,y,front){
  const u=Math.round((x-origin)*scale),v=Math.round((y-112)*scale)
  if(u<0||u>=W||v<0||v>=H)return -1
  const j=v*W+u+(front?0:N)
  return ids[j]?j:-1
 }
 // Test the complete depth interval in each occupied tile, including
 // structures behind a removed one. No temporary hit list on contact.
 function occupant(x,y,z){
  const px=Math.round((x-origin)*scale),py=Math.round((y-112)*scale)
  for(const tile of tiles){
   const u=px-tile.left,v=py-tile.top
   if(u<0||u>=tile.width||v<0||v>=tile.height)continue
   const i=v*tile.width+u
   if(z<=tile.near[i]&&z>=tile.far[i]&&!tile.part.held&&!outsideBody(tile.part.key))return tile.part
  }
 }
 // The chest wall uses the same rasterizer. Read both faces of a
 // layer so that a partly opened outer shell still has a back wall.
 function range(i,x,y,out){
  const t=tiles[i]
  const u=Math.round((x-origin)*scale)-t.left,v=Math.round((y-112)*scale)-t.top
  if(u<0||v<0||u>=t.width||v>=t.height)return false
  const j=v*t.width+u
  out.front=t.near[j];out.back=t.far[j]
  return out.front>=out.back
 }
 // This path runs only when committing a stroke, never per pixel.
 // A tap on the back reads the opposite side of the same stack.
 function column(j){
  if(j<0)return []
  const p=j%N,x=p%W,y=Math.floor(p/W),front=j<N,found=[]
  for(const {left,top,width,height,near,far,part} of tiles){
   const u=x-left,v=y-top
   if(u<0||v<0||u>=width||v>=height)continue
   const i=v*width+u
   if(far[i]>near[i])continue
   found.push({part,at:front?near[i]:far[i],span:near[i]-far[i]})
  }
  return found.sort((a,b)=>front?b.at-a.at:a.at-b.at)
 }
 // The atlas remains private until *all* overlapping tiles have
 // contributed. A picking query may finish the job synchronously.
 let cursor=0
 return function advance(limit){
  const stop=Math.min(parts.length,cursor+limit)
  while(cursor<stop)raster(parts[cursor++])
  return cursor===parts.length?{at,ids,z,column,occupant,range}:null
 }
}
// Material coordinates and energy are game units. The mesh cutout and
// the tissue-state calculation share the same approach and depth limit.
// Cross-section of the closed thoracic and abdominal lining. Selection
// and rendering must agree even in the empty spaces between parts.
const liningTop=114.89,liningMiddle=(liningTop+pelvicEnd)/2,liningRadius=(pelvicEnd-liningTop)/2
function liningProfile(y){
 const a=(y-176.26)/61.37
 const s=Math.sqrt(Math.max(0,1-a*a)),k=s*Math.max(.065,s)**(-.71)
 const waist=Math.exp(-(((y-189)/23)**2))
 const chest=footSoft(115,132,y)*footSoft(186,163,y)
 // Keep the original upper outlet. Continue smoothly through the
 // pelvic inlet, then narrow between the two branches of the arch.
 const low=footSoft(192,222,y)
 const taper=Math.sqrt(1-Math.min(1,(Math.max(0,y-239)/27)**2))
 const width=28.52+4.17*footSoft(206,234,y)-5.43*footSoft(235,261,y)
 const depth=16.57+3.91*footSoft(201,238,y)-1.81*footSoft(244,266,y)
 return {rx:k*(31.15+6.58*chest-4.34*waist)*(1-low)+low*width*taper,
  rz:k*(17.98-2.92*waist)*(1-low)+low*depth*taper}
}
function organReach(i,power){
 const reach=i===4?21:i===6?33:i===7?26:23
 return reach*footSoft(.68,.95,power)+2.6
}
// Shared with the standalone glTF exporter so the assembly fits the
// same neutral garment without baking the pose into the source meshes.
function fitToThorax(mesh,center,breath,dress){
 const top=footSoft(228,110,center.y)
 if(dress==='sailor'){
  mesh.position.x*=.964;mesh.scale.x*=.964
  // The scanned V collar folds back underneath its visible face. Leave
  // clearance to the inner fold even at the peak of an inspiration.
  // Apply the same depth gradient to the lungs and the surrounding cage.
  mesh.position.z=mesh.position.z*.94+3+.55*top;mesh.scale.z*=.94
 }
 mesh.position.z+=.91*breath*top
}
// The external bind mesh and the anatomy atlas have different
// lengths. Transport the attained fraction between the same two
// landmarks. Ease in ahead of the rounded tip and keep a layer
// between the two sides of the wall even at maximum distension.
function distendCanal(part,dst,depth,radius,base=0,live=null){
 if(!live&&(!depth||!radius))return
 const {first,sides,rings,fornix}=part.canal
 const source=part.geometry.attributes.position.array
 const tip=264.22-(264.22-255.5)*depth
 const rise=footSoft(0,.106,depth)
 for(let i=1;i<fornix;i++){
  const row=rings[i]
  const contact=live?live.pressure[i]:rise*footSoft(-1.19,2.19,Math.min(264.22,row.y)-tip)
  if(!contact)continue
  const scale=(live?live.width[i]:radius)+.58*row.layer,rx=Math.max(scale,row.width),rz=scale*(1-.047*row.layer)
  const origin=row.z-part.center.z
  for(let j=0,k=3*(first+1+(i-1)*sides);j<sides;j++,k+=3){
   // Material angles are shared by the two layers. Recover them from
   // the reference ring, never from a previously displaced position.
   const angle=j*2*Math.PI/sides
   dst[k-base]+=contact*(rx*Math.cos(angle)-part.center.x-source[k])
   dst[k-base+2]+=contact*(origin+rz*Math.sin(angle)-source[k+2])
  }
 }
}
// Load both layers in material coordinates. Insertion and a larger
// diameter impose unilateral constraints immediately. When the support
// recedes each station relaxes independently, even after a fast reversal.
function makeCanalLoad(part){
 const {rings,fornix}=part.canal
 const pressure=new Float64Array(fornix),width=pressure.slice()
 const goal=pressure.slice(),size=pressure.slice()
 let lastTime=null
 const state={depth:0,radius:0,pressure,width,moving:false,version:0,liquid:0,wave:0,drive,step,fluid}
 function fluid(amount,wave){
  if(amount===state.liquid&&wave===state.wave)return
  state.liquid=amount;state.wave=wave;state.version++
 }
 function drive(c,span=0,mould){
  const depth=c?clamp(c.travel/span,0,1):0,radius=c?.radius||0,profile=mould?.profile
  if(state.profile===profile&&state.depth===depth&&state.radius===radius&&
     state.span===span&&state.length===c?.length&&state.loose===c?.loose)return
  Object.assign(state,{depth,radius,profile,span,length:c?.length,loose:c?.loose??state.loose,
   travel:c?.travel||0,tip:264.22-8.72*depth,natural:mould?.natural})
  const rise=footSoft(0,.065,depth)
  state.moving=false
  for(let i=1;i<fornix;i++){
   const y=Math.min(264.22,rings[i].y),d=y-state.tip
   goal[i]=rise*footSoft(-1.98,1.49,d)
   // Spread the load slightly across the folds. The shoulder of the
   // tip leads the shaft without copying the narrow sulcus into tissue.
   const h=Math.max(1.34*radius,d*span/8.72)
   let mean=0
   if(radius)for(let j=-4;j<=4;j++)mean+=profile(Math.max(1.34*radius,h+.22*j*radius),c.length,radius)
   size[i]=radius?lerp(radius,mean/9,.64)+.034:0
   // Apply the same release threshold as step(). Tiny changes of the
   // carrier during breathing must not restart a completed recoil.
   if(width[i]-size[i]<.0006)width[i]=size[i]
   if(pressure[i]-goal[i]<.00045)pressure[i]=goal[i]
   if(pressure[i]>goal[i]||width[i]>size[i])state.moving=true
  }
  state.version++
 }
 function step(t){
  const dt=lastTime==null?0:clamp(t-lastTime,0,125)
  lastTime=t
  if(!state.moving||!dt)return
  state.moving=false
  for(let i=1;i<fornix;i++){
   if(pressure[i]===goal[i]&&width[i]===size[i])continue
   // Exponential release with a shorter relaxation at the rim.
   // Closing the lumen must not first shrink the *outside* layer to zero.
   const decay=Math.exp(-dt/(88+30*footSoft(264.22,255.5,rings[i].y)))
   const p=goal[i]+decay*(pressure[i]-goal[i])
   pressure[i]=p-goal[i]<.00045?goal[i]:p
   if(state.profile||!pressure[i]){
    const r=size[i]+decay*(width[i]-size[i])
    width[i]=!state.profile||r-size[i]<.0006?size[i]:r
   }
   if(pressure[i]>goal[i]||width[i]>size[i])state.moving=true
  }
  state.version++
 }
 return state
}
// The two coordinate systems have different axial scales. Resample the
// actual mould along the curved atlas centreline, then fit it inside the
// deformed lumen. Use the inscribed radius of the wall polygon, including
// the folds between the two cut edges. Do not fake a through-wall overlay.
function makeCanalInstrument(T,part){
 const {rings,sides,inside}=part.canal,rows=112
 const g=new T.BufferGeometry(),I=[],C=new T.Color()
 const count=2+rows*sides,P=new Float32Array(count*3),N=P.slice(),colors=P.slice()
 const a=new Float64Array(sides),b=a.slice(),clearance=new Float64Array(rings.length)
 for(let j=0;j<sides;j++){
  a[j]=Math.cos(2*Math.PI*j/sides)
  b[j]=Math.sin(2*Math.PI*j/sides)
  const k=(j+1)%sides
  I.push(0,1+j,1+k)
  for(let i=1;i<rows;i++){
   const l=1+(i-1)*sides
   I.push(l+j,l+j+sides,l+k,l+k,l+j+sides,l+k+sides)
  }
  I.push(count-1,count-1-sides+k,count-1-sides+j)
 }
 g.setIndex(I)
 for(const [name,v] of [['position',P],['normal',N],['color',colors]])
  g.setAttribute(name,new T.BufferAttribute(v,3).setUsage(T.DynamicDrawUsage))
 g.boundingBox=new T.Box3();g.boundingSphere=new T.Sphere()
 const material=new T.MeshPhongMaterial({vertexColors:true,specular:0x392728,shininess:23})
 const mesh=new T.Mesh(g,material)
 mesh.name='纵剖 · 接触工具';mesh.raycast=()=>{}
 const film=new T.SphereGeometry(1,16,32),home=film.attributes.position.array.slice()
 const fluid=new T.Mesh(film,new T.MeshPhongMaterial({color:0xffefd6,specular:0x888880,shininess:48,
  transparent:true,opacity:.89,depthWrite:false}))
 fluid.visible=false;fluid.raycast=()=>{};fluid.renderOrder=11
 mesh.add(fluid)
 function fit(s,wall){
  const {center}=part
  for(let i=inside;rings[i].y>=(s.liquid?251.9:s.tip-.32);i++){
   let r=Infinity
   const z0=rings[i].z-center.z,start=3*(1+(i-1)*sides)
   let x=wall[start+3*(sides-1)]+center.x,z=wall[start+3*(sides-1)+2]-z0
   for(let j=0,k=start;j<sides;j++,k+=3){
    const u=wall[k]+center.x,v=wall[k+2]-z0
    r=Math.min(r,(x*v-z*u)/Math.hypot(u-x,v-z))
    x=u;z=v
   }
   clearance[i]=r
  }
  const step=rings[inside].y-rings[inside+1].y
  for(let i=0,j=0;i<=rows;i++){
   const y=s.tip+(267.34-s.tip)*i/rows
   const f=Math.max(0,(264.22-y)/step),k=Math.floor(f)+inside
   const z=lerp(rings[k].z,rings[k+1].z,f%1)-center.z
   const d=(y-s.tip)*s.span/8.72
   const raw=s.profile(d,s.length,s.radius,C)
   const squeeze=1-.055*footSoft(0,3,s.travel)*Math.exp(-(((d-s.travel)/(s.radius*1.64))**2))
   const gap=lerp(clearance[k],clearance[k+1],f%1)-.043
   const h=footSoft(264.66,265.67,y)
   const r=lerp(Math.min(raw*squeeze,gap),raw*squeeze,h)
   for(let m=0;m<(i?sides:1);m++,j++){
    P[3*j]=a[m]*r-center.x;P[3*j+1]=y-center.y;P[3*j+2]=z+r*b[m]
    C.toArray(colors,3*j)
   }
  }
  P[3*count-3]=-center.x;P[3*count-2]=267.34-center.y;P[3*count-1]=rings[inside].z-center.z
  C.multiplyScalar(.61).toArray(colors,3*(count-1))
  g.attributes.color.needsUpdate=true
  finishVisceralSkin(g)
  // The flow ends inside the blind passage. Follow the same curved
  // centreline and inscribed radii, so withdrawal cannot leave a streak
  // through the side wall or beyond the end of the canal.
  fluid.visible=s.liquid>0
  if(fluid.visible){
   const length=Math.min(s.tip-252.3,.38+5.22*s.liquid+.85*s.wave)
   const pos=film.attributes.position
   for(let i=0,k=0;i<pos.count;i++,k+=3){
    const t=(1-home[k+1])*.5,y=s.tip-t*length
    const f=(264.22-y)/step,j=inside+Math.floor(f)
    const z=lerp(rings[j].z,rings[j+1].z,f%1)-center.z
    const gap=lerp(clearance[j],clearance[j+1],f%1)
    const r=Math.min(.76*gap,Math.sqrt(s.liquid)*(.32+.46*t+.16*s.wave))
    pos.setXYZ(i,home[k]*r-center.x,y-center.y,z+home[k+2]*r)
   }
   pos.needsUpdate=true;film.computeVertexNormals();film.computeBoundingSphere()
  }
 }
 return {mesh,fit,fluid}
}
// Reveal the posterior half of the *same* ring mesh in the atlas.
// Double the cut edges so the section face has its own flat shading.
// All buffers belong to this view, including the temporary pressure.
function makeCanalSection(T,part){
 const {first,count,rings,sides,mouth,inside,fornix}=part.canal,half=sides/2
 const source=part.geometry.attributes,offset=first*3
 const rest=source.position.array.subarray(offset,offset+count*3),sample=rest.slice()
 const g=new T.BufferGeometry(),indices=[],map=[],edges=[[],[]]
 const last=rings.length-1
 const index=(i,j)=>!i?0:i===last?count-1:1+(i-1)*sides+(j+half)%sides
 let prev
 for(let i=0;i<=last;i++){
  const row=[]
  for(let j=0;j<=half;j++){
   const id=index(i,j)
   if(!j||i&&i!==last)map.push(id)
   row.push(map.length-1)
   if(!j||j===half)edges[j?1:0].push(id)
  }
  if(i)for(let j=0;j<half;j++){
   const a=prev[j],b=prev[j+1],c=row[j],d=row[j+1]
   if(a!==b)indices.push(a,c,b)
   if(c!==d)indices.push(b,c,d)
  }
  prev=row
 }
 const skinCount=map.length
 for(const edge of edges)map.push(...edge)
 const coord=new Float32Array(map.length*3),tint=coord.slice(),layers=coord.slice()
 const tissue=new T.Color(0xe99e90),cervix=new T.Color(0xedada0),colors=source.color.array
 for(let j=0;j<map.length;j++){
  const i=map[j]*3
  coord.set(rest.subarray(i,i+3),3*j)
  if(j<skinCount)tint.set(colors.subarray(offset+i,offset+i+3),3*j)
  else{
   const r=rings[(j-skinCount)%rings.length]
   const top=r.zone==='arch'||r.zone==='cervix'
   const shade=top?cervix:tissue
   shade.toArray(tint,j*3)
   // Interpolate through the actual cut from the mucosa (0) to the
   // exterior (1). Adjacent organs and uncut faces have a zero mask.
   layers[3*j]=r.layer
   layers[3*j+1]=top?0:footSoft(249.7,252.8,r.y)
   layers[3*j+2]=1
  }
 }
 g.setAttribute('tissueHome',new T.BufferAttribute(coord.slice(),3))
 g.setAttribute('wallSpace',new T.BufferAttribute(layers,3))
 g.setAttribute('color',new T.BufferAttribute(tint,3))
 g.setAttribute('position',new T.BufferAttribute(coord,3).setUsage(T.DynamicDrawUsage))
 g.setAttribute('normal',new T.BufferAttribute(new Float32Array(coord.length),3).setUsage(T.DynamicDrawUsage))
 // The fornix is concave but never dilates. Tessellate it once.
 // Match the remaining edges by axial position. This keeps triangles
 // short on the curved wall and the topology stable at every pressure.
 for(const start of [skinCount,skinCount+rings.length]){
  let b=fornix-1,a=rings.findIndex(r=>r.y>=rings[b].y)
  const ids=[],points=[]
  for(let i=0;i<=last;i++)if(i<=a||i>=b){
   const k=3*(start+i)
   ids.push(start+i)
   points.push(new T.Vector2(coord[k],coord[k+1]))
  }
  for(const tri of T.ShapeUtils.triangulateShape(points,[]))
   for(const v of tri)indices.push(ids[v])
  while(b-a>1){
   const lip=a>=mouth-1&&b<=inside
   const advance=lip?a-mouth<=inside-b-1:
    a<mouth-1&&(b===inside||rings[a+1].y<rings[b-1].y)
   const next=advance?a+1:b-1
   if(start===skinCount)indices.push(start+a,start+b,start+next)
   else indices.push(start+a,start+next,start+b)
   if(advance)a++;else b--
  }
 }
 g.setIndex(indices);g.setDrawRange(0,indices.length)
 g.boundingBox=new T.Box3();g.boundingSphere=new T.Sphere()
 let depth=-1,radius=-1,version=-1,drive=null
 function section(state){
  const live=state.live||null
  if(live)state=live
  if(depth===state.depth&&radius===state.radius&&drive===live&&version===state.version)return g
  depth=state.depth;radius=state.radius;version=state.version;drive=live
  sample.set(rest)
  distendCanal(part,sample,depth,radius,offset,live)
  for(let i=0;i<map.length;i++){
   const k=map[i]*3
   coord[i*3]=sample[k];coord[i*3+1]=sample[k+1];coord[i*3+2]=sample[k+2]
  }
  finishVisceralSkin(g)
  if(live?.profile){
   section.tool??=makeCanalInstrument(T,part)
   section.tool.fit(live,sample)
  }
  return g
 }
 return section
}
function makeOrgans(T,parent,sections,skin,envelope){
 const group=new T.Group(),root=new T.Group(),V=T.Vector3
 parent.add(group);group.add(root);group.visible=false;group.name='Thorax, abdomen and pelvis'
 group.position.set(314,230,0);root.position.y=-230
 const state={ready:false,injuries:0,total:0,affected:[],pulse:0,breath:0,bpm:72,amplitude:1,ventilation:1}
 const query=makeTriangleQuery(T)
 const tags=new Map(),ray=new T.Raycaster(),cache=new WeakMap()
 let parts=[],atlas=null,mask=null,source=null,previous=null,lastTime=0,phase=0
 let stencil=true,liningMaterial=null
 const linings=[]
 const pose=envelope?.pose||poseInsideMesh
 const wall=makeChestWall(T,parent,root,sections,skin,pose)
 const cavities=makeCavities(T,parent,key=>{ensure();return tags.get(key)},makeMaterial,sections?.windows,envelope)
 const tint=(color)=>new T.Color(color)
 function makeMaterial(part){
  const {give,gloss,grain,family}=part.response
  const response={value:new T.Vector4(give,gloss,grain,family)}
  const mat=new T.MeshPhongMaterial({color:0xffffff,vertexColors:true,shininess:18+gloss*391,
   specular:new T.Color().setRGB(gloss,gloss*.817,gloss*.758),side:T.DoubleSide,shadowSide:T.BackSide})
  mat.extensions={derivatives:true}
  const places=Array.from({length:10},()=>new T.Vector4(0,0,0,0))
  const damage={value:places},flags={value:new T.Vector4(0,0,0,0)}
  part.flags=flags.value;part.samples=places
  mat.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,{marks3d:damage,partState:flags,viscera:response})
   shader.vertexShader='attribute vec3 tissueHome,wallSpace; varying vec3 tissueLocal,arcWall;\n'+shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\n tissueLocal=tissueHome;arcWall=wallSpace;')
   shader.fragmentShader=organDetail+shader.fragmentShader.replace('#include <color_fragment>',
    '#include <color_fragment>\n diffuseColor.rgb=organAlbedo(diffuseColor.rgb);')
    .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n normal=visceraNormal(-vViewPosition,normal);')
    .replace('#include <lights_phong_fragment>','#include <lights_phong_fragment>\n material.specularColor*=wetFilm;')
    .replace('#include <opaque_fragment>','outgoingLight=visceraScatter(outgoingLight,diffuseColor.rgb,normal,normalize(vViewPosition));\n#include <opaque_fragment>')
  }
  return mat
 }
 // Selecting the saw gives a long lead-in before the first deep
 // contact. Prepare one mesh at a time in spare browser slots. Never
 // publish a half-built model or delay a synchronous query for a job.
 let jobs=null,scheduled=false
 function progress(){
  jobs??=organBatches(T)
  const job=jobs.next()
  if(!job.done)return false
  parts=job.value;jobs=null
  return true
 }
 function warm(){
  if(scheduled||state.ready||typeof requestIdleCallback!=='function')return
  scheduled=true
  requestIdleCallback(()=>{
   scheduled=false
   if(state.ready||s.selected!==7)return
   if(progress())install()
   else warm()
  },{timeout:125})
 }
 function ensure(){
  if(state.ready)return
  while(!progress()){}
  install()
 }
 function install(){
  for(const part of parts){
   prepareViscera(T,part)
   const {key,index,geometry,center}=part
   const mesh=part.mesh=new T.Mesh(geometry,makeMaterial(part))
   mesh.name=key;mesh.userData.anatomy=index
   mesh.position.copy(center);mesh.raycast=()=>{}
   mesh.frustumCulled=false;mesh.receiveShadow=true;mesh.renderOrder=8
   root.add(mesh);tags.set(key,part)
   part.damage=0;part.contact=[]
   if(!organBone(index)){
    // Compliance of each attachment to the lining. Vessels and the
    // diaphragm are tightly anchored, folded tissue can travel farther.
    const compliance=[.46,.55,.55,.18,.26,.26,.22,.23,.51,.48,.66,.49,.32,.28,.28,.79,.68,.41][index]??
     ({uterus:.51,rightOvary:.58,leftOvary:.58,rectum:.61})[key]??part.response.give*.67
    part.support={compliance,x:0,y:0,z:0,vx:0,vy:0,vz:0,time:-1}
   }
   part.safe=tint(index<3?0xaccfd8:organBone(index)?0xe7e8da:0x86bfc3)
  }
  liningMaterial=makeCavityLining(T)
  liningMaterial.stencilRef=1;liningMaterial.stencilFunc=T.EqualStencilFunc
  liningMaterial.stencilWriteMask=0
  state.ready=true
 }
 // The study, loose objects and transverse windows only need the meshes.
 // Build the signed depth tiles on the first actual tissue query.
 let pendingTiles,preparedEnvelope=false
 function depthTiles(limit=Infinity){
  if(atlas)return atlas
  pendingTiles??=organSections(parts)
  atlas=pendingTiles(limit)
  if(atlas)pendingTiles=null
  return atlas
 }
 // A torso pass has several preview frames before penetration. Use
 // these to distribute otherwise synchronous first-use allocations.
 // No meshes are attached or made visible until their normal update.
 function primeSaw(){
  if(!state.ready){
   if(progress())install()
   return
  }
  if(!atlas){depthTiles(2);return}
  if(!preparedEnvelope){
   envelope?.refresh();preparedEnvelope=true
   return
  }
  if(!s.motion||isDown())return
  for(const part of parts)if((part.index===15||part.index===16)&&!part.wave&&!part.preparedWave){
   part.preparedWave=makeVisceralWave(T,part)
   return
  }
 }
 // A concave backing closes the lateral gap between wall and ribs.
 // Trim it in bind space and fit each span to its own moving carrier.
 // The body stencil remains the only place where the backing can show.
 function updateLinings(active){
  let count=0
  if(active){
   liningMaterial.stencilWrite=true
   liningMaterial.userData.detail.value=s.detail?1:0
   liningMaterial.color.setHex(s.detail?0x67242e:0x28354d)
   liningMaterial.emissive.setHex(s.detail?0x160409:0x060711)
   const middle=liningMiddle,radius=liningRadius
   for(const d of trunk.bands){
    const lo=Math.max(middle-radius,d.frame?.lo??0),hi=Math.min(middle+radius,d.frame?.hi??286)
    if(lo>=hi)continue
    let mesh=linings[count]
    if(!mesh||mesh.userData.lo!==lo||mesh.userData.hi!==hi){
     const from=Math.acos(clamp((hi-middle)/radius,-1,1)),to=Math.acos(clamp((lo-middle)/radius,-1,1))
     const sac=new T.SphereGeometry(1,56,Math.max(5,Math.ceil(56*(to-from)/Math.PI)),0,2*Math.PI,from,to-from)
     const p=sac.attributes.position
     for(let j=0;j<p.count;j++){
      const a=p.getY(j),y=middle+radius*a
      const w=liningProfile(y),r=Math.max(.000001,Math.hypot(p.getX(j),p.getZ(j)))
      p.setXYZ(j,p.getX(j)/r*w.rx,y,1.37+p.getZ(j)/r*w.rz)
     }
     updateSurfaceNormals(sac)
     if(mesh){envelope?.discard(mesh);discardInterior(mesh);mesh.geometry.dispose();mesh.geometry=sac}
     else{
      mesh=new T.Mesh(sac,liningMaterial)
      mesh.frustumCulled=false;mesh.raycast=()=>{};mesh.renderOrder=9
      mesh.name='Cavity lining '+count
      linings.push(mesh);root.add(mesh)
     }
     mesh.userData.lo=lo;mesh.userData.hi=hi
    }
    mesh.visible=!d.gone;mesh.quaternion.identity()
    envelope?.release(mesh)
    envelope?.fit(mesh,d,314,0,0,1.87)
    pose(mesh,d,314,0,0)
    mesh.position.x-=314
    count++
   }
  }
  for(let j=count;j<linings.length;j++)linings[j].visible=false
 }
 // Derived from the saved material strokes. Removing one stroke with
 // a repair tool removes only its contribution, even after reloading.
 function contacts(mark){
  if(!visceralStroke(mark))return []
  ensure()
  const prior=cache.get(mark.trace)
  if(prior&&prior.length===mark.trace.length&&prior.power===mark.trace.at(-1)[3])return prior.result
  depthTiles()
  const hits=new Map()
  function probe(x,y,z,p){
   const force=throughPower(mark.i,p,mark.cloth)
   if(force<=.74)return
   const j=atlas.at(x,y,z>=0)
   if(j<0)return
   const entry=atlas.z[j],budget=organReach(mark.i,force)
   const distance=Math.abs(z-entry)
   if(distance>budget)return
   const size=mark.i===6?4.2:mark.i===4?3.8:mark.i===7?2.19:1.65
   const front=parts[atlas.ids[j]-1]
   const multi=!organBone(front.index)&&force>.88&&distance+3<budget
   // Missing soft parts no longer intercept later strokes. Each
   // committed mark snapshots that set, so restoring one tomorrow
   // won't transfer today's contact onto the restored surface.
   const column=mark.absent?atlas.column(j).filter(row=>!(mark.absent&(1<<row.part.index))):
    multi?atlas.column(j):[{part:front,at:entry,span:0}]
   let energy=force
   for(let k=0;k<column.length&&k<3;k++){
    const {part,at,span}=column[k]
    const depth=distance+Math.abs(at-entry)
    if(depth>budget||energy<.14)break
    const local=k?energy*(1-.66*footSoft(.63,1,depth/budget)):energy
    const point=new V(x-314,y,at).sub(part.center)
    const pts=hits.get(part)||[]
    const radius=size*Math.sqrt(local)
    const prev=pts.at(-1)
    if(!prev||prev.point.distanceToSquared(point)>size*size*.57)pts.push({point,size:radius,force:local})
    else if(prev.force<local)Object.assign(prev,{point,size:radius,force:local})
    hits.set(part,pts)
    if(organBone(part.index))break
    energy*=(mark.i===6?.68:mark.i===4?.54:.45)*(.98-.43*footSoft(3,22,span))
   }
  }
  let a=mark.trace[0]
  for(const b of mark.trace){
   const n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])/1.15))
   for(let i=1;i<=n;i++){
    const k=i/n
    probe(lerp(a[0],b[0],k),lerp(a[1],b[1],k),lerp(a[2],b[2],k),lerp(a[3],b[3],k))
   }
   a=b
  }
  const result=[]
  for(const [part,pts] of hits){
   const power=pts.reduce((v,p)=>Math.max(v,p.force),0)
   const amount=clamp(((mark.i===6?.41:mark.i===4?.31:mark.i===7?.26:.14)+.023*(pts.length-1))*power,.025,.6)
   result.push({part,amount,pts})
  }
  cache.set(mark.trace,{length:mark.trace.length,power:a[3],result})
  return result
 }
 let lastRevision=-1,lastMissing=""
 function sync(){
  if(lastRevision===markRevision)return
  lastRevision=markRevision
  const relevant=s.marks.filter(visceralStroke)
  const missing=Object.keys(s.loose||{}).filter(k=>s.loose[k]?.region).sort().join('/')
  if(lastMissing===missing&&previous&&relevant.length===previous.length&&previous.every((m,i)=>m===relevant[i]))return
  previous=relevant;lastMissing=missing
  if(!relevant.length&&!state.ready&&!missing)return
  ensure()
  for(const part of parts){
   part.damage=0;part.contact.length=0
   for(const item of part.samples)item.set(0,0,0,0)
  }
  for(const m of relevant)for(const {part,amount,pts} of contacts(m)){
   part.damage=Math.min(1,part.damage+amount)
   part.contact.push(...pts)
  }
  const affected=[]
  for(const part of parts){
   part.localDamage=part.damage
   if(outsideBody(part.key))part.damage=1
   if(!part.damage)continue
   affected.push(part)
   const n=Math.min(part.samples.length,part.contact.length)
   for(let i=0;i<n;i++){
    const j=n>1?Math.round(i*(part.contact.length-1)/(n-1)):0
    const {point,size}=part.contact[j]
    part.samples[i].set(point.x,point.y,point.z,size)
   }
  }
  state.affected=affected.sort((a,b)=>b.damage-a.damage)
  state.injuries=affected.length;state.total=affected.reduce((v,p)=>v+p.damage,0)
  state.amplitude=outsideBody('heart')?0:1-.56*tags.get('heart').damage-.13*tags.get('arteries').damage-.11*tags.get('veins').damage
  state.ventilation=1-.25*tags.get('leftLung').damage-.25*tags.get('rightLung').damage-
   .21*tags.get('diaphragm').damage-.16*tags.get('airway').damage
 }
 function aperture(x,y,z,i,power){
  if(!state.ready||power<=.74)return 0
  const j=depthTiles().at(x,y,z>=0)
  if(j<0)return 0
  const space=Math.abs(z-atlas.z[j])
  return space<=organReach(i,power)?Math.max(.06,space):0
 }
 function attach(patch,enabled){
  source=patch;stencil=enabled
  if(sections?.windows)sections.windows.enabled=enabled
  const mat=new T.ShaderMaterial({
   colorWrite:false,depthWrite:false,depthTest:true,side:T.DoubleSide,
   stencilWrite:true,stencilRef:1,stencilFunc:T.AlwaysStencilFunc,
   stencilZPass:T.ReplaceStencilOp,
   vertexShader:'attribute vec4 lesion,trim; varying vec4 effect,weaveDamage; void main(){effect=lesion;weaveDamage=trim;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:'varying vec4 effect,weaveDamage; void main(){if(!('+apertureTest+'))discard;gl_FragColor=vec4(1.);}'
  })
  mask=new T.Mesh(patch.geometry,mat);mask.frustumCulled=false
  mask.visible=false;mask.raycast=()=>{};mask.renderOrder=7;mask.name='Aperture stencil'
  parent.add(mask)
 }
 // Local suspension, in the rotating trunk frame. Lag motion of the
 // chest wall and distribute the weight over a short, damped excursion.
 // The standalone viewer and its section planes keep the bind pose.
 const localGravity={x:0,y:0,z:-1}
 // Anchor both passages above the pelvic floor. Carry pressure from
 // the same paired pads as the skin, keeping the cervix and bladder
 // neck fixed. The study and saved loose parts retain their rest mesh.
 function outlet(part){
  const skin=part.outlet??=makeVisceralSkin(T,part)
  const {position}=skin.attributes,src=part.geometry.attributes.position.array
  const [left,right]=bodyTissue.pelvic
  const x=.16*(left.offset.x+right.offset.x)+.24*(left.pinch-right.pinch)
  const z=.2*(left.offset.z+right.offset.z)
  const pinch=.5*(left.pinch+right.pinch),press=.5*(left.offset.y+right.offset.y)
  const tilt=.5*(right.offset.y-left.offset.y)
  const load=part.canal?.load
  const live=load&&!load.loose&&(load.profile||load.moving)?load:null
  const depth=part.canal?bodyTissue.canalDepth:0,radius=depth?3*bodyTissue.shaft:0
  const last=skin.userData
  if(last.x!=null&&last.load===live?.version&&last.depth===depth&&last.radius===radius&&Math.abs(last.x-x)+Math.abs(last.z-z)+
     Math.abs(last.pinch-pinch)+Math.abs(last.press-press)+Math.abs(last.tilt-tilt)<.0001)return skin
  last.x=x;last.z=z;last.pinch=pinch;last.press=press;last.tilt=tilt
  last.depth=depth;last.radius=radius;last.load=live?.version
  const mid=part.key==='bladder'?8.48:3.24,dst=position.array
  for(let k=0;k<src.length;k+=3){
   // Fix the lateral ischial origins as well as the upper end of
   // each passage. Interpolate pressure through the shared midline.
   const u=src[k]+part.center.x
   const w=footSoft(249,265,src[k+1]+part.center.y)*footSoft(13,6.8,Math.abs(u))
   if(!w)continue
   const pressure=press+tilt*(2*footSoft(-4.2,4.2,u)-1)
   // Shorten along the applied force, spreading the cross-section
   // perpendicular to it. The two radial scales have unit product.
   const scale=1+w*(.071*pressure-.089*pinch)
   dst[k]=u*scale-part.center.x+w*x
   dst[k+1]=src[k+1]-.25*w*pressure
   dst[k+2]=(src[k+2]+part.center.z-mid)/scale+mid-part.center.z+w*(z-.42*pressure)
  }
  if(depth||live)distendCanal(part,dst,depth,radius,0,live)
  finishVisceralSkin(skin)
  return skin
 }
 function settle(part,t){
  const b=part.support,{center,mesh}=part,k=b.compliance
  const upper=footSoft(232,117,center.y),u=(center.y-109)/116
  const left=surface(trunkPadding,-1,u),right=surface(trunkPadding,1,u)
  const drift=(spine.neck.px-spine.neck.x)*upper
  const row=part.key==='bladder'?238:center.y,d=bodyShift(row)
  const g=bodyVector(localGravity,d,0,0,-1,true,row)
  const x=k*clamp(.16*(right-left)+.27*drift+.84*g.x,-1.28,1.28)
  const y=k*.84*g.y
  const z=k*clamp(.84*g.z-.12*(left+right)+.04*Math.abs(drift),-1.02,1.02)
  const dt=t-b.time
  if(!s.motion||b.time<0||dt<0||dt>180){
   b.x=x;b.y=y;b.z=z;b.vx=b.vy=b.vz=0
  }else if(dt>0){
   const steps=Math.ceil(dt/12),step=dt*.06/steps
   const stiffness=.25-.17*k,damping=Math.exp(-(.52-.23*k)*step)
   for(let j=0;j<steps;j++){
    b.vx=(b.vx+(x-b.x)*stiffness*step)*damping
    b.vy=(b.vy+(y-b.y)*stiffness*step)*damping
    b.vz=(b.vz+(z-b.z)*stiffness*step)*damping
    b.x+=b.vx*step;b.y+=b.vy*step;b.z+=b.vz*step
   }
  }
  b.time=t
  if(organLibrary[part.index][2]==='盆腔'){
   // Paired supports anchor the upper ducts. The lower pole can shift
   // and change aspect with the available room in the *posed* pelvis.
   const give=part.response.squash*visceralSoftness()
   const available=envelope?.version?envelope.radius(0,row,1)+envelope.radius(0,row,-1):51
   const squeeze=clamp((48-available)*.099,0,.82)
   const pressure=Math.min(1,squeeze+.19*Math.abs(g.z)+.16*bodyTissue.pressureAt(center.x,row))
   const stretch=1-Math.min(.231,give*pressure)
   const f=1/Math.sqrt(stretch)
   mesh.scale.x*=f;mesh.scale.y*=f;mesh.scale.z*=stretch
   mesh.rotation.x+=.033*b.y;mesh.rotation.z-=.049*b.x
  }
  mesh.position.x+=b.x;mesh.position.y+=b.y;mesh.position.z+=b.z
  mesh.rotation.y-=b.x*.017
 }
 // A spinal column and a rib cage span several sections. Preserve each
 // side's intersections instead of squeezing the entire bone down onto
 // one plane. Only build these additional ranges for an open side view.
 const struts=[],splitBones=new Set()
 let boneKey=''
 function boneSections(active,breath){
  const key=trunk.cuts.map(c=>c.y).join('/')
  if(boneKey!==key){
   for(const {mesh} of struts){
    root.remove(mesh);envelope?.discard(mesh);discardInterior(mesh)
    mesh.geometry.dispose()
   }
   struts.length=0;splitBones.clear();boneKey=''
  }
  if(!active||!key){
   for(const {mesh} of struts)mesh.visible=false
   return
  }
  if(boneKey!==key){
   boneKey=key
   for(const part of parts){
    if(!organBone(part.index))continue
    const {geometry:g,center:c}=part,b=g.boundingBox
    const min=b.min.y+c.y,max=b.max.y+c.y
    if(!trunk.cuts.some(m=>m.y>min&&m.y<max))continue
    splitBones.add(part.key)
    for(let j=0;j<trunk.bands.length;j++){
     const {lo,hi}=trunk.bands[j].frame
     if(min>=hi-.03||max<=lo+.03)continue
     let source=g
     if(lo>min)source=trimOrgan(T,source,1,lo-c.y,1)
     if(source&&hi<max)source=trimOrgan(T,source,1,hi-c.y,-1)
     if(!source||source===g)continue
     updateSurfaceNormals(source);source.computeBoundingSphere()
     const pos=source.attributes.position
     source.setAttribute('tissueHome',pos)
     source.setAttribute('wallSpace',new T.BufferAttribute(new Float32Array(pos.array.length),3))
     const mesh=new T.Mesh(source,part.mesh.material)
     mesh.name=part.key;mesh.frustumCulled=false;mesh.renderOrder=8
     mesh.receiveShadow=true;mesh.raycast=()=>{}
     root.add(mesh);struts.push({part,index:j,mesh})
    }
   }
  }
  for(const {mesh,index,part} of struts){
   const d=trunk.bands[index],c=part.center
   mesh.visible=!d.gone
   if(!mesh.visible)continue
   envelope?.release(mesh)
   const mat=mesh.material
   mat.stencilWrite=true;mat.stencilRef=1;mat.stencilFunc=T.EqualStencilFunc;mat.stencilWriteMask=0
   if(mat.transparent){mat.transparent=false;mat.needsUpdate=true}
   mat.opacity=1;mat.depthWrite=true;mat.color.setScalar(.79);mat.emissive.setHex(0x180907)
   part.flags.set(part.damage,0,Number(!!s.detail),0)
   mesh.quaternion.identity();mesh.scale.set(1,1,1);mesh.position.copy(c)
   fitToThorax(mesh,c,breath,dressFit(s.outfit).top)
   const {x,y,z}=mesh.position
   envelope?.fit(mesh,d,314+x,y,z,1.71)
   pose(mesh,d,314+x,y,z)
   mesh.position.x-=314
  }
 }
 function update(t,tilt,focus,opening,portals=0){
  sync()
  const view=!!focus
  const contents=s.sectionOrgans!==false
  const sectionsVisible=!!s.detail&&contents
  // Skin openings and section windows use different stencils. Both
  // retain their walls, lining and contact atlas when contents are hidden.
  if(view||trunk.cuts.length)ensure()
  const show=!!(opening&&(s.detail||portals)&&source?.visible&&state.ready)
  if(!view&&(show||sectionsVisible&&trunk.cuts.length))envelope?.refresh()
  cavities.update(parts,!view&&sectionsVisible,!view&&show&&stencil&&contents)
  if(mask){mask.visible=!view&&show&&stencil;mask.geometry=source.geometry}
  group.visible=view||show
  const alive=!isDown(),motion=alive&&s.motion
  const pace=alive&&state.amplitude?Math.round(72+.58*vitalScale('pain')+9*(1-state.ventilation)):0
  const dt=lastTime?clamp(t-lastTime,0,125):0
  if(motion)phase=(phase+dt*pace/60000)%1
  lastTime=t
  const beat=motion?(Math.exp(-(((phase-.19)/.067)**2))+.27*Math.exp(-(((phase-.34)/.083)**2)))*state.amplitude:0
  const breath=motion&&!neckJoint.mark?faceState.breath:0
  state.bpm=pace;state.pulse=phase;state.breath=breath
  wall.update(focus,breath,show?source:null,stencil)
  updateLinings(!view&&show&&stencil)
  boneSections(!view&&show&&stencil,breath)
  if(!group.visible)return
  group.rotation.z=view||trunk.cuts.length||trunk.bands.some(localMount)?0:tilt*(dressFit(s.outfit).blouse?.77:1)
  const shield=!view&&stencil
  for(const part of parts){
   const {key,index,center,mesh,damage}=part,mat=mesh.material
   const bone=organBone(index),lung=index===1||index===2
   const match=focus?.pick===key
   const ribs=key==='ribs',ghost=view&&ribs&&focus.cage===1&&!match
   const missing=outsideBody(key)||part.held
   mesh.visible=!view?(contents||bone)&&!missing&&!bodyShift(center.y).gone&&!(stencil&&(cavities.split.has(key)||splitBones.has(key))):((!missing||match)&&!(ribs&&focus.cage===0&&!match)&&(!focus.single||match)&&
    (!focus.visibleParts||focus.visibleParts.has(key)))
   if(!mesh.visible)continue
   unbendInterior(mesh)
   envelope?.release(mesh)
   if(key==='bladder'||key==='uterus'){
    if(part.section?.tool)part.section.tool.mesh.visible=false
    if(view&&focus.canal&&part.canal){
     part.section??=makeCanalSection(T,part)
     mesh.geometry=part.section(focus.canal)
     if(focus.canal.live?.profile){
      const tool=part.section.tool.mesh
      if(tool.parent!==mesh)mesh.add(tool)
      tool.visible=true
     }
    }else mesh.geometry=view?part.geometry:outlet(part)
   }
   mesh.castShadow=view&&!ghost
   mat.stencilWrite=shield;mat.stencilRef=1;mat.stencilFunc=T.EqualStencilFunc;mat.stencilWriteMask=255
   mat.depthWrite=!ghost
   if(mat.transparent!==ghost){mat.transparent=ghost;mat.needsUpdate=true}
   mat.opacity=ghost?.184:1
   mesh.position.copy(center);mesh.scale.set(1,1,1)
   mesh.rotation.set(0,0,0)
   if(key==='heart'){
    mesh.scale.set(1-.083*beat,1-.067*beat,1-.113*beat)
    mesh.rotation.z=-.042*beat;mesh.position.y-=.54*beat
   }else if(lung){
    const b=breath*(1-.53*damage)
    mesh.scale.set(1+.024*b,1+.038*b,1+.042*b)
    mesh.position.x+=Math.sign(center.x)*.261*b;mesh.position.y+=.695*b
   }else if(key==='diaphragm'){mesh.position.y+=1.04*breath;mesh.scale.y=1-.065*breath}
   else if(key==='arteries'){mesh.scale.x=1+.013*beat;mesh.scale.z=1+.012*beat}
   else if(index>=8&&index<15)mesh.position.y+=.54*breath
   else if((index===15||index===16)&&(motion||part.wave)){
    if(!part.wave){
     part.wave=part.preparedWave??makeVisceralWave(T,part)
     part.preparedWave=null
     mesh.geometry=part.wave.geometry
    }
    part.wave.pose(t,motion?1-.8*damage:0)
   }
   if(!view){
    fitToThorax(mesh,center,breath,dressFit(s.outfit).top)
    if(!bone)settle(part,t)
    const d=bodyShift(center.y)
    envelope?.fit(mesh,d,314+mesh.position.x,mesh.position.y,mesh.position.z,1.78)
    if(articulated(d)){
     const pos=mesh.position
     pose(mesh,d,314+pos.x,pos.y,pos.z)
     pos.x-=314
    }else{mesh.position.x+=d.x;mesh.position.y+=d.y;mesh.position.z+=d.z}
   }
   const light=match?1:0
   organEtching(part)
   part.flags.set(damage,light,s.detail?1:0,view?1:0)
   const dim=view&&focus.pick&&!match
   if(s.detail)mat.color.setScalar(dim?.49:view?.91:.79)
   else mat.color.copy(part.safe).multiplyScalar(dim?.54:1)
   mat.emissive.setHex(match?0x291505:!view?0x180907:0x070405)
  }
 }
 function makeLoose(part){
  // Both instances sample the same wound coordinates and vertex colours.
  // Only the internal copy writes through the aperture stencil.
  const base=part.mesh.material,material=base.clone()
  material.onBeforeCompile=base.onBeforeCompile
  material.stencilWrite=false;material.transparent=false;material.opacity=1;material.depthWrite=true
  const mesh=new T.Mesh(makeVisceralSkin(T,part),material)
  mesh.raycast=query.raycast
  return mesh
 }
 function looseStyle(part,mesh,fresh=0){
  const material=mesh.material
  if(s.detail)material.color.setScalar(.96)
  else material.color.copy(part.safe)
  material.emissive.setHex(s.detail?0x140709:0x060711)
  organEtching(part)
  part.flags.set(part.localDamage??part.damage,0,s.detail?1:0,-fresh)
 }
 // Reject remote parts before a pointer move can refit every animated
 // triangle batch. Curved copies have no box and use the normal query.
 const localRay=new T.Ray(),inverse=new T.Matrix4()
 function cast(mesh,rc,hits){
  const box=mesh.geometry.boundingBox
  if(box&&!localRay.copy(rc.ray).applyMatrix4(inverse.copy(mesh.matrixWorld).invert()).intersectsBox(box))return
  query.cast(mesh,rc,hits)
 }
 function contact(rc){
  if(!group.visible||!state.ready||organFocus)return null
  const hits=[]
  for(const {mesh,key,held} of parts){
   if(!mesh.visible||held||outsideBody(key))continue
   cast(mesh,rc,hits)
  }
  for(const {mesh} of struts)if(mesh.visible)cast(mesh,rc,hits)
  for(const p of cavities.visible)if(p.portal?.visible&&!p.held)cast(p.portal,rc,hits)
  if(!hits.length)return null
  const near=hits.reduce((best,v)=>v.distance<best.distance?v:best)
  const part=tags.get(near.object.name)||cavities.visible.find(p=>p.portal===near.object)
  return {part,point:near.point,face:near.face,rigid:organBone(part.index)}
 }
 function pick(camera,x,y){
  ensure()
  ray.setFromCamera({x,y},camera)
  const hits=[]
  for(const {mesh} of parts)if(mesh.visible&&!mesh.material.transparent)
   cast(mesh,ray,hits)
  hits.sort((a,b)=>a.distance-b.distance)
  return hits[0]?.object.name
 }
 return {wall,envelope,linings,struts,cavities,makeMaterial,group,state,ensure,warm,primeSaw,sync,update,contacts,aperture,attach,pick,contact,makeLoose,looseStyle,
  part(key){ensure();return tags.get(key)},get parts(){return parts},get atlas(){return state.ready?depthTiles():null}}
}

// Surface detail is locked to each moving organ. A neutral palette
// replaces both injury and tissue colour in reduced-detail mode.
let organFocus=null
const organDetail=`
uniform vec4 marks3d[10],partState,viscera;
varying vec3 tissueLocal,arcWall;
float microRelief=0.,wetFilm=1.;
float organHash(vec3 p){
 p=fract(p*vec3(.1031,.1179,.1319));p+=dot(p,p.yzx+33.33);
 return fract((p.x+p.y)*p.z);
}
float organNoise(vec3 p){
 vec3 v=floor(p),u=fract(p);u=u*u*(3.-2.*u);
 return mix(mix(mix(organHash(v),organHash(v+vec3(1,0,0)),u.x),
    mix(organHash(v+vec3(0,1,0)),organHash(v+vec3(1,1,0)),u.x),u.y),
    mix(mix(organHash(v+vec3(0,0,1)),organHash(v+vec3(1,0,1)),u.x),
    mix(organHash(v+vec3(0,1,1)),organHash(v+vec3(1)),u.x),u.y),u.z);
}
vec3 organAlbedo(vec3 c){
 vec3 v=tissueLocal;
 if(partState.z<.5){
  float g=dot(c,vec3(.36,.42,.22));
  return vec3(.035,.166,.195)+vec3(.31,.51,.54)*sqrt(g)+vec3(.08,.092,.015)*partState.y;
 }
 float type=viscera.w;
 // Vessel contrast and relief fade together when a pixel covers
 // several fibres. All frequencies are in rest space, including folds.
 vec3 m=type>7.5?vec3(arcWall.xy*2.8,arcWall.z):v;
 float footprint=max(length(dFdx(m)),length(dFdy(m)));
 float fine=1.-smoothstep(.096,.61,footprint);
 float cloud=organNoise(v*.31);
 float clouds=organNoise(m*.62+cloud*.88);
 float pulp=organNoise(m*viscera.z*2.43+clouds);
 float pore=organNoise(m*6.4+vec3(pulp,.42*cloud,clouds));
 float phase=m.y*5.71-m.x*2.25+m.z*1.52+3.24*clouds;
 float fibre=sin(phase+sin(phase*.274)+.67*pulp);
 float branch=organNoise(m*.353+.41*clouds+.149*pulp);
 float vein=abs(branch-.524);
 float vessel=1.-smoothstep(.008,.028+.16*min(.21,footprint),vein);
 float haze=1.-smoothstep(.021,.094,vein);
 float density=.31;
 float rough=.58,section=0.;
 float warm=(cloud-.5)*.11;
 float t=type>7.5?arcWall.z:phase;
 if(type<1.5){
  density=0.;rough=.37;
  c*=.936+.078*clouds+.046*pore;
 }else if(type<2.5){
  density=.084;rough=.25;
  c*=.94+.101*cloud+.06*clouds+.04*fibre*fine;
 }else if(type<3.5){
  density=.35;rough=.46;
  float capsule=1.-smoothstep(.04,.24,abs(pulp-.53));
  c*=.898+.12*cloud+.06*clouds+.049*capsule*fine;
 }else if(type<4.5){
  rough=1.25;
  c*=.79+.21*clouds+.187*smoothstep(.33,.56,pulp);
 }else if(type<5.5){
  // Matte spongy parenchyma with fine, darker interlobular seams.
  float cell=smoothstep(.265,.71,pulp*.7+pore*.3);
  c*=.716+.245*cloud+.131*clouds+(.082+fine*.181*(cell-.5));
  c=mix(c,vec3(.067,.039,.063),.23*(1.-smoothstep(.0,.084,abs(clouds-.46))));
  rough=1.32;density=.64;
 }else if(type<6.5){
  // Oblique muscle bundles and a warmer, softer interstitial layer.
  rough=.92;density=.41;
  c*=vec3(.981+.073*fibre*fine,.92+.099*fibre*fine,.945+.083*fibre*fine)*(.82+.21*clouds+.15*pulp);
  // In the longitudinal section, follow tissue depth rather than a
  // screen-space stripe. The layers thin together under pressure.
  float aa=min(.22,.54*fwidth(arcWall.x));
  float w=arcWall.x+.046*(clouds-.5);
  float mucosa=1.-smoothstep(.12-aa,.22+aa,w);
  float muscle=smoothstep(.18-aa,.28+aa,w)*(1.-smoothstep(.8-aa,.94+aa,w));
  vec3 bands=vec3(1.09,1.13,1.06)-vec3(.074,.49,.35)*muscle
    -vec3(.04,.24,.09)*mucosa;
  c*=mix(vec3(1.),bands,arcWall.y);
  section=arcWall.z;
 }else if(type<7.5){
  rough=.55;density=.64;
  c*=.884+.165*cloud+.045*clouds+.057*fibre*fine;
 }else{
  float fold=sin(4.52*t+.63*m.y+.52*pulp+cos(t*1.32));
  c*=.818+.15*cloud+.158*clouds+.076*fold*fine;
  float root=sin(.94*t+.37*m.x+1.8*clouds+.8*sin(.94*m.y));
  float small=1.-smoothstep(.011,.104,abs(root));
  float fade=smoothstep(.12,.85,.63-.14*m.y+.42*(cloud-.5));
  vessel=(vessel*.92+small*.87)*fade;
  fibre=fold;rough=.57;density=.77;
 }
 float soft=1.-smoothstep(.064,.258,c.b+c.g-c.r*.46);
 float capillary=min(1.,(.64*vessel*fine+.35*haze)*density);
 c*=vec3(1.+warm,.996-warm,.984-.26*warm);
 c=mix(c,c*mix(vec3(.93,.37,.41),vec3(.61,.47,.73),smoothstep(.43,.69,cloud)),capillary);
 c*=1.-(.075+.072*soft)*fine*(.48-pore);
 microRelief=rough*(.048*(clouds-.5)+fine*(.033*(pulp-.5)+.012*(pore-.5)+.005*fibre+.023*capillary));
 float fresh=max(0.,-partState.w);
 float bead=smoothstep(.70,.90,pulp*.6+pore*.4)*fine;
 float sheath=smoothstep(1.5,2.,type);
 wetFilm=clamp(.78+.65*(clouds-.45)+.54*(pore-.51)*fine-.33*capillary,.23,1.27);
 wetFilm*=1.+sheath*(.58*fresh+bead*1.29);
 microRelief+=(.013+.017*fresh)*bead*sheath;
 wetFilm*=1.-.67*section;
 microRelief*=1.-.62*section;
 c*=1.+sheath*fresh*vec3(.068,-.044,-.027);
 c*=1.-.29*partState.x;
 if(partState.x>.001||marks3d[0].w<0.){
  float nearest=20.,etched=20.;
  for(int i=0;i<10;i++){
   vec4 m=marks3d[i];
   if(m.w==0.)break;
   float d=length(v-m.xyz)/abs(m.w);
   if(m.w<0.)etched=min(etched,d);
   else nearest=min(nearest,d);
  }
  if(etched<1.42){
   float d=etched+.22*(pulp-.5)+.18*(clouds-.5);
   float rim=1.-smoothstep(.71,1.12,d),core=1.-smoothstep(.24,.79,d);
   c=mix(c,vec3(.34,.196,.095)*(.68+.56*pore),rim);
   c=mix(c,vec3(.081,.025,.014)*(.43+.76*clouds),core);
   microRelief-=core*.21;wetFilm*=1.-.67*core;
  }
  nearest+=.28*(pulp-.55)+.18*(clouds-.5);
  float bruise=1.-smoothstep(.65,1.72,nearest);
  float groove=1.-smoothstep(.25,.74,nearest);
  microRelief-=.096*groove;wetFilm+=.21*bruise;
  c=mix(c,vec3(.151,.009,.021)*(.43+.92*clouds),bruise*.92);
  c=mix(c,vec3(.036,.003,.006)*(.72+.49*pulp),groove);
  c+=vec3(.057,.017,.01)*(1.-smoothstep(.01,.16,abs(nearest-.74)));
 }
 return c+partState.y*vec3(.021,.012,.004);
}
vec3 visceraNormal(vec3 viewP,vec3 n){
 vec3 u=dFdx(viewP),v=dFdy(viewP);
 vec3 su=cross(v,n),sv=cross(n,u);
 float det=dot(u,su);
 vec3 g=dFdx(microRelief)*su+dFdy(microRelief)*sv;
 return normalize(n-g*sign(det)/max(abs(det),.00000015));
}
vec3 visceraScatter(vec3 light,vec3 col,vec3 n,vec3 eye){
 if(partState.z<.5||viscera.w<1.5)return light;
 float rim=pow(1.-clamp(dot(n,eye),0.,1.),2.55);
 float exposure=clamp(dot(light,vec3(.76,.61,.48)),0.,1.);
 // A layer of moist serosa over diffuse tissue. Both grazing reflections
 // and the warm transmission in shadow remain tied to scene lighting.
 vec3 thin=col*vec3(.27,.083,.054)*(.42+.58*viscera.x);
 vec3 film=vec3(.89,.82,.79)*viscera.y*wetFilm;
 // Broken reflections of overhead strips on the outer fluid film.
 vec3 r=reflect(-eye,n);
 float strip=pow(max(0.,1.-abs(abs(r.x)-.39)),34.)*smoothstep(-.29,.21,r.z);
 return light+rim*(thin*sqrt(exposure)+film*(.19+exposure)*.79)+film*strip*(.071+exposure*.32);
}
`

// Corrugations stay in rest coordinates as the abdominal wall moves.
// A broad lobe under a tighter film avoids a uniform plastic highlight.
function makeCavityLining(T){
 const m=new T.MeshPhongMaterial({color:0x67242e,side:T.BackSide,emissive:0x160409,shininess:57,specular:0x654d52})
 const detail=m.userData.detail={value:1}
 m.extensions={derivatives:true}
 m.onBeforeCompile=h=>{
  h.uniforms.detailFilm=detail
  h.vertexShader='varying vec3 cavityRest;\n'+h.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\n cavityRest=position;')
  h.fragmentShader=`varying vec3 cavityRest;
  uniform float detailFilm;
  float cavitySheen=.14,cavityRidge=0.;
  `+h.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
  if(detailFilm>.5){
   vec3 p=cavityRest;
   float fold=sin(.59*p.y+1.17*sin(.35*p.x+.17*p.z)+sin(.23*p.y));
   float fold2=sin(.78*p.z-.19*p.x+1.8*fold+.34*sin(.72*p.y));
   float haze=1.-smoothstep(.1,.97,length(fwidth(p)));
   float w=sin(1.01*p.x-.41*p.y+1.5*fold2+.49*sin(1.2*p.y+.73*p.z));
   float line=1.-smoothstep(.008,.116,abs(w));
   cavityRidge=.072*fold+.039*fold2+haze*(.016*w+.018*line);
   cavitySheen=.54+.11*fold2+.18*fold+haze*(.26*w-.17*line);
   diffuseColor.rgb*=vec3(1.05,1.,1.)*(.96+.156*fold+.09*fold2);
   diffuseColor.rgb*=1.-haze*vec3(.18,.55,.42)*line;
  }`).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
  vec3 cu=dFdx(-vViewPosition),cv=dFdy(-vViewPosition);
  vec3 gu=cross(cv,normal),gv=cross(normal,cu);
  float determinantFilm=dot(cu,gu);
  normal=normalize(normal-(dFdx(cavityRidge)*gu+dFdy(cavityRidge)*gv)*
        sign(determinantFilm)/max(abs(determinantFilm),.0000001));`)
  .replace('#include <lights_phong_fragment>','#include <lights_phong_fragment>\n material.specularColor*=cavitySheen;')
  .replace('#include <opaque_fragment>',`float grazing=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.);
    outgoingLight+=vec3(.081,.048,.048)*grazing*cavitySheen*detailFilm;
    #include <opaque_fragment>`)
 }
 return m
}
