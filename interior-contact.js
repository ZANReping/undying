// A contact inside a hollow has three possible constraints: the rounded
// entrance, the walls along the passage and the first solid at its end.
// Positions are in simulation coordinates (positive Y towards the feet).
// The material chart is rebuilt on topology changes, never per contact.
function makeInteriorContacts(T,P,N,sections,skull,face,eyes,cranial,tissue,organs,throat,dentition){
 const V=T.Vector3,ports=[],pool=[],portByKey=new Map(),eyeX=new V(),eyeN=new V(),origin=new V()
 const v=new V(),t=new V(),u=new V(),b=new V(),dir=new V(),centre=new V(),plane=new V(),cross=new V()
 const stats={body:0,head:0,windows:0,revision:0,bodyShape:0,headShape:0}
 let lastShape=-1,lastFace=-1,lastLids=-1
 const body=[],headPorts=[]
 const areas=[{},{}]
 let mark=-1,slots=[],chart=null,active=false,missing=0
 function resetBounds(){
  for(const b of areas){
   b.x0=b.y0=b.z0=Infinity;b.x1=b.y1=b.z1=-Infinity
  }
  body.length=headPorts.length=0
 }
 function near(g,head){
  if(!active)return false
  const b=areas[head?1:0]
  return g.x0<=b.x1&&g.x1>=b.x0&&g.y0<=b.y1&&g.y1>=b.y0&&g.z0<=b.z1&&g.z1>=b.z0
 }
 function nearBall(v,r,head){
  const b=areas[head?1:0]
  return v.x+r>=b.x0&&v.x-r<=b.x1&&v.y+r>=b.y0&&v.y-r<=b.y1&&v.z+r>=b.z0&&v.z-r<=b.z1
 }
 function include(p){
  const b=areas[p.head?1:0]
  const {o,n,x,y,rx,ry}=p
  // Bounds of the whole swept profile, including the exterior lip.
  const w=Math.max(p.profile.throat,p.profile.belly,p.profile.base)
  const drift=Math.abs(p.bend)*airwayBend(p.limit)*Math.max(1,p.front/p.limit)
  const r=(i,j)=>Math.sqrt((i*rx)**2+((j+i*p.skew)*ry)**2)*w+Math.abs(j+i*p.skew)*drift+.04
  const bounds=(i,j)=>p.lids?Math.max(r(i,j),Math.abs(i)*p.lids.w+Math.abs(j)*p.lids.h):r(i,j)
  const ex=bounds(x.x,y.x),ey=bounds(x.y,y.y),ez=bounds(x.z,y.z),f=p.limit+5
  p.x0=o.x+Math.min(p.front*n.x,-f*n.x)-ex;p.x1=o.x+Math.max(p.front*n.x,-f*n.x)+ex
  p.y0=o.y+Math.min(p.front*n.y,-f*n.y)-ey;p.y1=o.y+Math.max(p.front*n.y,-f*n.y)+ey
  p.z0=o.z+Math.min(p.front*n.z,-f*n.z)-ez;p.z1=o.z+Math.max(p.front*n.z,-f*n.z)+ez
  b.x0=Math.min(b.x0,p.x0);b.x1=Math.max(b.x1,p.x1)
  b.y0=Math.min(b.y0,p.y0);b.y1=Math.max(b.y1,p.y1)
  b.z0=Math.min(b.z0,p.z0);b.z1=Math.max(b.z1,p.z1)
  ;(p.head?headPorts:body).push(p)
 }
 const defaultProfile={throat:.93,belly:1,base:.8}
 const profiles={
  mouth:{throat:.9,belly:1.4,base:.74},
  orbit:{throat:.96,belly:1.22,base:.67},
  vault:{throat:.98,belly:1,base:.59},
  chest:{throat:.94,belly:1.04,base:.85},
  belly:{throat:.97,belly:1.12,base:.79},
  airway:{throat:.976,belly:.998,base:.97},
  gullet:{throat:.87,belly:.89,base:.84},
  window:{throat:.94,belly:1.19,base:.93}
 }
 // A cut trims the skin, but nearby skeletal capsules are round and
 // can occlude the opening well before the rim. Extend only the inlet
 // corridor through the actual overhang of its own moving carrier.
 function approach(p,level){
  const {o,n,head,owner}=p
  let lead=p.kind==='vault'?20:6
  for(const g of simulation.groups||[]){
   if(g.off||g.tag!==(head?'head':'trunk'))continue
   for(const span of g.spans){
    const {a,b,r}=span
    if(!r||!head&&bodyShift(span.start.v)!==owner)continue
    // The first mesh update after a large move can precede the
    // physics broad phase. Bound straddling spans in material space
    // too, without using their previous world position as a cap.
    if(level!=null&&Math.abs(span.start.v-level)<r+2)lead=Math.max(lead,r+.75)
    const h=(a.x-o.x)*n.x+(a.y-o.y)*n.y+(a.z-o.z)*n.z
    const k=(b.x-o.x)*n.x+(b.y-o.y)*n.y+(b.z-o.z)*n.z
    if(Math.min(h,k)>r+.5)continue
    lead=Math.max(lead,Math.max(h,k)+r+.5)
   }
  }
  return lead
 }
 function add(key,label,kind,head,o,n,x,rx,ry,limit,stop=limit,solid=null,skew=0,bend=0,lids=null,owner=null,level=null){
  if(!(rx>.16&&ry>.16&&limit>.2&&n.lengthSq()>.42&&Number.isFinite(o.lengthSq())))return
  const j=ports.length
  const p=pool[j]??={o:new V(),n:new V(),x:new V(),y:new V()}
  if(p.key!==key)p.stamp=-1
  p.slice=null;p.cell=null;p.lids=lids;p.key=key;p.label=label;p.kind=kind;p.head=head;p.profile=profiles[kind]||defaultProfile
  p.o.copy(o);p.n.copy(n).normalize();p.x.copy(x).projectOnPlane(p.n)
  if(p.x.lengthSq()<.03)p.x.set(0,1,0).projectOnPlane(p.n)
  if(p.x.lengthSq()<.03)p.x.set(0,0,1).projectOnPlane(p.n)
  p.x.normalize();p.y.crossVectors(p.n,p.x)
  p.rx=rx;p.ry=ry;p.r=Math.min(rx,ry);p.limit=limit;p.skew=skew;p.bend=bend
  p.owner=head?neckJoint.body:owner||trunk.upper
  p.front=approach(p,level)
  p.depth=clamp(stop,.18,limit);p.solid=p.depth<limit?solid:null
  include(p)
  ports.push(p);portByKey.set(key,p)
  if(head)stats.head++;else stats.body++
  return p
 }
 // Tabulate both margins in the optical frame only when the lids move.
 // Pinned, narrowed or closed lids affect the first part of the recess
 // independently of the shape of the socket behind them.
 const lip={},oralCenter=new V(),band={},rimTables=[],courses=16
 const lx=new V(),ly=new V(),restEye=new V(),edgePt=new V()
 function lidTable(eye){
  const {index,side,center,axis,radius}=eye
  const tab=rimTables[index]??={upper:new Float32Array((courses+1)*2),lower:new Float32Array((courses+1)*2)}
  if(tab.revision===face.eyeRevision&&tab.closed===face.eyes[index])return tab
  lx.set(1,0,0).projectOnPlane(axis).normalize()
  ly.crossVectors(axis,lx)
  restEye.copy(center).addScaledVector(axis,radius-.82)
  tab.w=tab.h=tab.forward=0
  tab.closed=face.eyes[index];tab.revision=face.eyeRevision
  for(let j=0;j<=courses;j++){
   const x=.46+side*15.18+7.27*(2*j/courses-1)
   lidSection(band,x,face)
   for(let k=0;k<2;k++){
    const y=k?band.lower:band.upper,row=k?tab.lower:tab.upper
    if(!face.margin(edgePt,x,y))edgePt.set(.956*x,(y-52)*.955,restEye.z)
    edgePt.sub(restEye)
    const a=2*j
    row[a]=Math.max(j?row[a-2]+.01:-Infinity,edgePt.dot(lx))
    row[a+1]=edgePt.dot(ly)
    tab.w=Math.max(tab.w,Math.abs(row[a]))
    tab.h=Math.max(tab.h,Math.abs(row[a+1]))
    if(2*j===courses)tab.forward+=.5*edgePt.dot(axis)
   }
  }
  tab.forward=clamp(tab.forward,-.5,2.6)
  return tab
 }
 function marginGap(row,x,y,sign){
  const last=row.length-2
  if(x<=row[0]||x>=row[last])return Math.min(x-row[0],row[last]-x)
  let a=0,b=last
  while(b>a+2){
   const j=((a+b)>>2)*2
   if(x>=row[j])a=j;else b=j
  }
  const d=row[b]-row[a],e=row[b+1]-row[a+1]
  return sign*((y-row[a+1])*d-(x-row[a])*e)/Math.sqrt(d*d+e*e)
 }
 function above(){
  if(neckJoint.body.gone)return
  const M=skull.matrix
  eyeX.set(1,0,0).transformDirection(M)
  for(const eye of eyes.parts)if(outsideBody(eye.key)||eye.held){
   const lids=lidTable(eye),stop=15.2+lids.forward
   origin.copy(eye.center).addScaledVector(eye.axis,eye.radius-.82+lids.forward).applyMatrix4(M)
   eyeN.copy(eye.axis).transformDirection(M)
   add(eye.key,eye.label+'眶','orbit',true,origin,eyeN,eyeX,7.17,5.51,stop,stop,null,0,0,lids)
  }
  if(face.open>.105||face.inlet>.04||face.lipPin?.y){
   lipSection(lip,.57,face.open,face.tension,face.lip,face.bite,face.bias,face.blank,face.lipPin)
   const h=.5*(lip.lower-lip.upper)
   const y=.5*(lip.upper+lip.lower)
   if(h>.14&&face.margin(origin,.57,y)){
    oralCenter.copy(origin);origin.applyMatrix4(M);eyeN.set(0,oralPitch,1).transformDirection(M)
    const w=lipWidth(face.open,face.tension,face.bite,face.blank)
    add('mouth','口腔','mouth',true,origin,eyeN,eyeX,.915*w,Math.min(4.3,h+.21),18.5,face.bite>.35?1.26:18.5,'teeth')
   }
  }
  if(cranial.ready()){
   const radii=vaultRadius(cranialLip)
   origin.set(vaultFit.x,cranialLip,vaultFit.z).applyMatrix4(M)
   eyeN.set(0,-1,0).transformDirection(M)
   // Each side can be independently occupied. Preserve its depth
   // limit in the skull frame, including while the head is rolling.
   add('vault','颅腔','vault',true,origin,eyeN,eyeX,radii[0]*vaultFit.scale*.932,radii[1]*vaultFit.scale*.932,32.6)
  }
 }
 // Keep both channels registered to the posed lining. A fitted section
 // can shear under a pull. Retain its transverse shear and curvature
 // after the solver orthonormalizes the basis for a distance query.
 function channels(free){
  const m=throat.frame(free)
  if(!m)return
  dir.setFromMatrixColumn(m,0)
  plane.setFromMatrixColumn(m,1).normalize()
  cross.setFromMatrixColumn(m,2)
  const sx=dir.length()
  if(sx<1)return
  dir.divideScalar(sx)
  const sy=cross.dot(v.crossVectors(plane,dir))
  if(Math.abs(sy)<1)return
  for(const c of airwayCourses){
   origin.set(c.cx,0,c.cz).applyMatrix4(m)
   const depth=airwayLength-airwayLip
   add(c.key+free,c.label,c.kind,!free,origin,plane,dir,c.w*sx,c.h*Math.abs(sy),
    depth,depth,null,cross.dot(dir)/sy,free?-sy:0,null,null,free?neckLine:null)
  }
 }
 // Recover the moving frame from opposed points on the actual cut loop.
 // This also tracks a partially displaced rim after a grab.
 function rims(){
  for(const s of sections.pieces){
   const {side,loop,rx,rz,centre:i}=s
   if(!s.cavity&&side.id!==0||!loop.length)continue
   const head=side.id===0&&!side.free
   const host=side.id===0?(head?neckJoint.body:trunk.upper):trunkPart(side.y,{free:side.free,torso:true,y:side.y})
   if(host?.gone)continue
   if(side.id===0){channels(side.free);continue}
   let left,right,front,back
   for(const a of loop){
    if(!left||a.x<left.x)left=a
    if(!right||a.x>right.x)right=a
    if(!front||a.z>front.z)front=a
    if(!back||a.z<back.z)back=a
   }
   if(!right?.rings?.length)continue
   v.fromArray(P,3*right.rings[0].v);t.fromArray(P,3*left.rings[0].v)
   u.fromArray(P,3*front.rings[0].v);b.fromArray(P,3*back.rings[0].v)
   centre.copy(v).add(t).add(u).add(b).multiplyScalar(.25)
   dir.subVectors(v,t).normalize()
   plane.fromArray(N,3*i).normalize()
   const y=side.y,chest=y<175
   const depth=clamp(t.copy(centre).sub(v.fromArray(P,3*i)).dot(plane),2,23)
   const room=Math.min(24,Math.max(2,side.free?host?.frame?.hi-y:y-host?.frame?.lo)||24)
   const p=add('torso'+y+'-'+side.free,chest?'胸腔':'腹腔',chest?'chest':'belly',false,
     centre,plane,dir,.697*rx,.621*rz,Math.min(room,depth>3?depth:21),undefined,null,0,0,null,host,y)
   if(p){p.slice=y;p.sign=side.free?1:-1}
  }
 }
 // Raster only exposed samples in a wrapped, roughly one-unit chart.
 // The distance to intact material bounds each local inlet. Several
 // overlapping inlets follow an irregular opening without exposing the
 // intact material inside its bounding box.
 const W=176,H=organSliceEnd-110,L=W*H
 function rebuildWindows(){
  slots.length=0
  if(!tissue.stats.windows||!tissue.patch.visible)return
  chart??={map:new Int32Array(L),d:new Float32Array(L),fill:new Uint8Array(L)}
  const {map,d,fill}=chart
  map.fill(-1);fill.fill(0);d.fill(0)
  const attr=tissue.patch.geometry.attributes,B=attr.bindPoint.array,R=attr.trim.array,A=attr.lesion.array
  let lo=H,hi=0
  for(let i=0;i<tissue.stats.vertices;i++){
   const k=3*i,l=4*i
   if(R[l+2]<=(s.detail?6.1:11)||A[l]<=.61||A[l+1]<=2.24||B[k+1]<114||B[k+1]>pelvicEnd||Math.abs(B[k]-314)>53)continue
   const x=Math.round(Math.atan2((B[k]-314)*.64,B[k+2]-1.37)*W/(2*Math.PI)+W)%W
   const y=Math.round(B[k+1]-110),j=x+y*W
   if(map[j]<0||A[l]>A[4*map[j]])map[j]=i
   lo=Math.min(lo,y);hi=Math.max(hi,y)
  }
  if(hi<=lo)return
  const left=k=>k%W===0?k+W-1:k-1,right=k=>k%W===W-1?k-W+1:k+1
  // Subdivided stroke edges are denser than the original torso. Fill
  // chart samples strictly inside the flood, even on the coarse scan.
  const first=lo*W,end=(hi+1)*W
  for(let j=first;j<end;j++){
   if(map[j]>=0)fill[j]=1
   else if(tissue.stats.loops){
    const theta=(j%W)*2*Math.PI/W
    if(tissue.insideIsland(314+30*Math.sin(theta),110+Math.floor(j/W),1.37+19.2*Math.cos(theta)))fill[j]=1
   }
  }
  // The rounded UV samples of an uncut triangle can skip a pixel.
  // Bridge isolated sub-sample gaps only. Never expand the perimeter,
  // join two banks or start a passage on a filled-in sample.
  for(let j=first;j<end;j++){
   const a=left(j),b=right(j)
   const hole=fill[a]&&fill[b]&&fill[j-W]&&fill[j+W]&&
    fill[a-W]+fill[b-W]+fill[a+W]+fill[b+W]>=2
   d[j]=fill[j]||hole?18:0
  }
  // Start from an infinite interior distance. Traverse the seam twice,
  // including both diagonals, so the chart origin is not a false edge.
  for(let y=lo;y<=hi;y++)for(let i=0;i<W+18;i++){
   const j=y*W+i%W
   if(d[j])d[j]=Math.min(d[j],1+d[j-W],1+d[left(j)],1.414+d[left(j)-W],1.414+d[right(j)-W])
  }
  for(let y=hi;y>=lo;y--)for(let i=0;i<W+18;i++){
   const j=y*W+(W-1-i%W)
   if(d[j])d[j]=Math.min(d[j],1+d[j+W],1+d[right(j)],1.414+d[left(j)+W],1.414+d[right(j)+W])
  }
  const options=[]
  for(let j=first;j<end;j++)if(map[j]>=0)options.push(j)
  options.sort((a,b)=>d[b]-d[a])
  for(const j of options){
   const idx=map[j],k=3*idx,x=B[k],y=B[k+1],z=B[k+2]
   const r=clamp(.87*d[j]-.03,.65,16)
   if(slots.some(p=>(p.x-x)**2+(p.y-y)**2+(p.z-z)**2<(p.r-.24*r)**2))continue
   const wall=liningProfile(y)
   const side=footSoft(.51,1,Math.abs(x-314)/Math.max(8,wall.rx))
   const dx=side*(x-314)/Math.max(8,wall.rx),dz=(z>1.37?1:-1)*(1-side*.91)
   const len=Math.hypot(dx,dz)
   slots.push({idx,x,y,z,r,key:'window-'+j,nx:dx/len,nz:dz/len})
   if(slots.length>=128)break
  }
 }
 function windows(){
  if(!tissue.stats.windows||!tissue.patch.visible){slots.length=0;mark=-1;return}
  if(tissue.windowRevision!==mark){mark=tissue.windowRevision;rebuildWindows()}
  const A=tissue.patch.geometry.attributes.lesion.array
  for(const cell of slots){
   const {x,y,z,r,idx}=cell
   if(A[4*idx]<=.61||A[4*idx+1]<=2.24||bodyShift(y).gone)continue
   tissue.windowFrame(idx,origin,plane)
   if(plane.lengthSq()<.23)continue
   // The edge tracks the actual surface. Orient the passage with
   // the carrier, not with a wrinkle or a single tessellated normal.
   // A common material direction prevents lateral kicks at chart seams.
   const f=bodyShift(y)
   bodyVector(plane,f,cell.nx,0,cell.nz,false,y)
   bodyVector(dir,f,0,1,0,false,y)
   const cap=cell.cap??=backWall(cell,0,0)
   const port=add(cell.key,y<175?'胸腔':'腹腔','window',false,origin,plane,dir,r,r,cap,cap,null,0,0,null,f)
   if(port){port.cell=cell;stats.windows++}
  }
 }
 // Inlet X is material +Y. Inlet Y is the tangent to the cross
 // section. Intersect this ray with the far (not the near) lining.
 function backWall(c,u,v){
  const wall=liningProfile(c.y+u)
  const a=1/Math.max(12,wall.rx**2),b=1/Math.max(8,wall.rz**2)
  const x=c.x-314-c.nz*v,z=c.z-1.37+c.nx*v
  const A=a*c.nx*c.nx+b*c.nz*c.nz,B=a*x*c.nx+b*z*c.nz,C=a*x*x+b*z*z-1
  return clamp((B+Math.sqrt(Math.max(0,B*B-A*C)))/A-.65,3.2,42)
 }
 function windowStop(p,u,v){
  const c=p.cell,atlas=organs.atlas
  const x=c.x-c.nz*v,y=c.y+u,z=c.z+c.nx*v
  if(c.nz>.58&&y<175&&organs.wall.wounds.visible){
   // The outer fabric and the wound atlas have separate UV seams.
   // A sub-cell slit can land just outside the filtered coverage even
   // though the inlet itself lies on a visible wall. Recover the
   // nearest covered sample, without restoring a removed deep layer.
   const field=organs.wall.field
   let wall=organs.wall.barrier(x,y)
   if(!wall&&c.r<1.5&&u*u+v*v<1.44&&field.read(x,y,1)<.26){
    wall=organs.wall.barrier(.5*(x+c.x),.5*(y+c.y))||organs.wall.barrier(c.x,c.y)
   }
   if(wall){
    const d=(z-wall.at)/c.nz
    if(d<p.limit){p.contact=wall.id;return Math.max(.54,d)}
   }
  }
  if(!atlas)return p.limit
  if(Math.abs(c.nx)<.012){
   // A single wide opening may uncover several different solids.
   // Use the current contact, never the midpoint of the opening.
   const j=atlas.at(x,y,c.nz>0)
   if(j>=0){
    const part=organs.parts[atlas.ids[j]-1]
    if(!part.held&&!outsideBody(part.key)){
     const d=(z-atlas.z[j])*c.nz
     if(d<p.limit){p.contact=part.key;return Math.max(.52,d)}
    }
   }else return Math.min(p.limit,backWall(c,u,v))
  }
  // Oblique flanks and columns vacated by an extraction need all
  // layers. Cache those bounded ray marches in material coordinates.
  const i=clamp(Math.round(u),-20,20)+20+41*(clamp(Math.round(v),-20,20)+20)
  const cache=c.depths??=new Uint16Array(41*41)
  if(c.missing!==missing){cache.fill(0);c.missing=missing}
  if(!cache[i]){
   const stop=Math.min(p.limit,backWall(c,u,v))
   let val=Math.max(1,Math.floor(stop*16))
   for(let d=.5;d<stop;d+=.67){
    const part=atlas.occupant(x-c.nx*d,y,z-c.nz*d)
    if(part){val=(part.index+1)*1024+Math.round(d*16);break}
   }
   cache[i]=val
  }
  const val=cache[i]
  if(val>=1024)p.contact=organs.parts[(val>>10)-1].key
  return (val%1024)/16
 }
 // Separate per-axis bitsets. A long aperture may contribute many
 // overlapping inlets, but a fingertip visits very few of them. Bucket
 // bounds are conservative for any orientation, including a flipped torso.
 const grid={lanes:0},step=4
 function indexAxis(low,high,i,j,k){
  const b=areas[0]
  const l=b[low]-6
  const stride=1+Math.ceil((b[high]-l+6)/step)
  const size=stride*grid.lanes*2
  if(!Number.isSafeInteger(size)||size>50000)return false
  if(!grid[i]||grid[i].length<size)grid[i]=new Uint32Array(Math.max(size,512))
  const mask=grid[i],half=stride*grid.lanes
  grid[j]=l;grid[k]=half;mask.fill(0,0,size)
  for(let t=0;t<body.length;t++){
   const p=body[t],lane=t>>>5,bit=1<<(t&31)
   for(let q=0;q<2;q++){
    const pad=q?Math.max(1.25,6*Math.abs(p.n[i])):0,offset=q*half+lane
    const lo=offset+grid.lanes*Math.floor((p[low]-pad-l)/step)
    const hi=offset+grid.lanes*Math.floor((p[high]+pad-l)/step)
    for(let h=lo;h<=hi;h+=grid.lanes)mask[h]|=bit
   }
  }
  return true
 }
 function spatialIndex(){
  grid.lanes=body.length<14?0:(body.length+31)>>>5
  if(grid.lanes&&!(indexAxis('x0','x1','x','ox','sx')&&
    indexAxis('y0','y1','y','oy','sy')&&indexAxis('z0','z1','z','oz','sz')))grid.lanes=0
 }
 function refresh(){
  if(!active&&!tissue.stats.windows&&!sections.pieces.length&&!neckJoint.mark&&
     !cranial.ready()&&face.open<=.105&&!face.inlet&&!face.lipPin?.y&&
     !eyes.parts.some(e=>e.held||outsideBody(e.key)))return
  const oldChart=mark,oldBody=stats.body,oldMissing=missing
  ports.length=0;portByKey.clear();resetBounds()
  // Movement of a loose item does not change occupancy. Only an
  // extraction or return invalidates a cached column of the section.
  missing=0
  if(trunk.cuts.length||tissue.stats.windows){
   for(const part of organs.parts)if(part.held||outsideBody(part.key))missing+=2**part.index
  }
  stats.head=stats.body=stats.windows=0;stats.revision++
  above();rims();windows();spatialIndex()
  active=ports.length>0
  // Sleeping skin contacts have no reference to a hole that was not
  // there when the item settled. Invalidate just that support type
  // when the opening changes, never on an ordinary pose update.
  if(lastShape!==markRevision||oldChart!==mark||oldBody!==stats.body||oldMissing!==missing)stats.bodyShape++
  const faceShape=(portByKey.has('rightEye')?1:0)+(portByKey.has('leftEye')?2:0)+
    (portByKey.has('vault')?4:0)+8*Math.ceil((portByKey.get('mouth')?.ry||0)*4)
  const lids=faceShape&3?face.eyeRevision:0
  if(lastShape!==markRevision||faceShape!==lastFace||lastLids!==lids)stats.headShape++
  lastFace=faceShape;lastLids=lids;lastShape=markRevision
 }
 function sectionStop(p,x,y){
  p.contact=p.solid
  if(p.cell)return windowStop(p,x,y)
  if(p.kind==='vault')return cranial.barrier(x,y,p)
  if(p.kind==='mouth')return dentition.barrier(x,y,oralCenter,p)
  if(p.slice!=null){
   const atlas=organs.atlas
   if(atlas){
    const iy=clamp(Math.round(y),-36,36),ix=clamp(Math.round(x),-55,55)
    const j=(iy+36)*111+ix+55
    const map=p.stops??=new Uint16Array(73*111)
    if(p.stamp!==markRevision||p.contents!==s.loose||p.shift!==s.marks||p.missing!==missing){
     map.fill(0);p.stamp=markRevision;p.contents=s.loose;p.shift=s.marks;p.missing=missing
    }
    if(!map[j]){
     let d=1,solid
     for(;d<p.depth;d++){
      solid=atlas.occupant(314+ix,p.slice+d*p.sign,1.37+iy*p.sign)
      if(solid)break
     }
     map[j]=solid?(solid.index+1)*64+d:63
    }
    if(map[j]!==63){
     const part=organs.parts[(map[j]>>6)-1]
     if(part&&!part.held&&!outsideBody(part.key)){p.contact=part.key;return map[j]%64}
     map[j]=0
    }
   }
  }
  return p.depth
 }
 function width(profile,d){
  return d<=.29?lerp(profile.throat,profile.belly,footSoft(0,.29,d)):
    lerp(profile.belly,profile.base,footSoft(.29,1,d))
 }
 // Signed clearance along the normal of a local ellipse. The projection
 // is exact at the rim and remains finite on its centreline.
 function edge(p,x,y,d){
  const rx=p.rx,ry=p.ry,s=width(p.profile,d/p.limit)
  x-=y*p.skew
  if(p.bend)y-=p.bend*airwayBend(clamp(d,0,p.limit))
  const rho=Math.sqrt(x*x/(rx*rx)+y*y/(ry*ry))
  const a=x/(rx*rx),b=y/(ry*ry)-a*p.skew
  const gap=rho<.0001?Math.min(rx,ry)*s:(s-rho)*rho/Math.sqrt(a*a+b*b)
  if(p.lids&&d<2.7){
   const h=Math.min(marginGap(p.lids.upper,x,y,1),marginGap(p.lids.lower,x,y,-1))
   return lerp(h,gap,footSoft(.42,2.7,d))
  }
  return gap
 }
 const hit={normal:new V()},side=new V()
 function inwardNormal(p,x,y,d){
  if(p.lids&&d<2.7){
   const dx=edge(p,x+.02,y,d)-edge(p,x-.02,y,d),dy=edge(p,x,y+.02,d)-edge(p,x,y-.02,d)
   return side.copy(p.x).multiplyScalar(dx).addScaledVector(p.y,dy).normalize()
  }
  const a=(x-p.skew*y)/(p.rx*p.rx)
  if(p.bend)y-=p.bend*airwayBend(clamp(d,0,p.limit))
  return side.copy(p.x).multiplyScalar(-a).addScaledVector(p.y,a*p.skew-y/(p.ry*p.ry)).normalize()
 }
 function sample(x,y,z,r,head,key=null,owner=null){
  if(!active||!(head?stats.head:stats.body))return
  let best=null,score=-Infinity,U=0,V=0,D=0,gap=0
  const area=areas[head?1:0]
  if(x<area.x0-r||x>area.x1+r||y<area.y0-r||y>area.y1+r||z<area.z0-r||z>area.z1+r)return
  const candidates=head?headPorts:body,single=key&&portByKey.get(key)
  if(key&&(!single||single.head!==head))return
  const lanes=single||head||r>6?0:grid.lanes
  let a0,b0,c0,bits=0,lane=0
  if(lanes){
   a0=Math.floor((x-grid.ox)/step)*lanes+(r?grid.sx:0)
   b0=Math.floor((y-grid.oy)/step)*lanes+(r?grid.sy:0)
   c0=Math.floor((z-grid.oz)/step)*lanes+(r?grid.sz:0)
  }
  for(let i=0,end=single?1:candidates.length;i<end;i++){
   if(lanes){
    while(!bits&&lane<lanes){
     bits=grid.x[a0+lane]&grid.y[b0+lane]&grid.z[c0+lane];lane++
    }
    if(!bits)break
    const bit=bits&-bits
    i=(lane<<5)-1-Math.clz32(bit)
    bits^=bit
   }
   const p=single||candidates[i]
   if(owner&&p.owner!==owner)continue
   if(x<p.x0-r||x>p.x1+r||y<p.y0-r||y>p.y1+r||z<p.z0-r||z>p.z1+r)continue
   t.set(x-p.o.x,y-p.o.y,z-p.o.z)
   const d=-t.dot(p.n)
   if(d< -r-p.front||d>p.limit+Math.min(5,r+1.4))continue
   const a=t.dot(p.x),b=t.dot(p.y)
   let h=edge(p,a,b,Math.max(0,d))
   // Allow an oblique approach along the continuation of a bent
   // channel, but always test the true rim within reach of contact.
   if(p.bend&&d< -r&&h<0){
    const offset=p.bend*airwayBend(p.limit)*d/p.limit
    const dy=clamp(b/offset,0,1)*offset
    h=edge(p,a-p.skew*dy,b-dy,0)
   }
   if(h<=score||h<=-.025)continue
   best=p;score=h;U=a;V=b;D=d;gap=h
  }
  if(!best)return
  const p=best,h=hit,out=h.normal
  const stop=sectionStop(p,U,V)
  h.port=p;h.inward=D;h.offsetX=U;h.offsetY=V;h.clearance=gap;h.limit=stop;h.solid=p.contact
  const lip=edge(p,U,V,0)
  h.depth=0;out.copy(p.n)
  if(r>lip&&(D<=0||r>p.r*p.profile.throat)){
   // A large object can partly settle in an opening. Its spherical
   // end cannot be forced through a rim smaller than the diameter.
   const f=Math.sqrt(Math.max(0,r*r-Math.max(0,lip)**2))
   h.depth=Math.max(0,f+D)
   h.layer='rim'
   if(D<0&&r>0&&lip>0){
    inwardNormal(p,U,V,0)
    out.multiplyScalar(f).addScaledVector(side,lip).normalize()
   }
  }else if(D>=0&&r>gap){
   inwardNormal(p,U,V,D)
   const slope=(edge(p,U,V,D-.14)-edge(p,U,V,D+.14))/.28
   out.copy(side).addScaledVector(p.n,slope).normalize()
   if(out.lengthSq()<.1)out.copy(p.n)
   h.depth=r-gap;h.layer='wall'
  }else h.layer='interior'
  // Once the centre is inside, the closest point of the lip is
  // behind it. Do not eject a fitting sphere along the entire axis
  // just because the off-axis projection overlaps the flat rim.
  if(D>0&&D<r&&r<=p.r*p.profile.throat&&lip<r){
   const lateral=Math.max(0,lip),gap=Math.hypot(D,lateral)
   if(r-gap>h.depth){
    out.copy(inwardNormal(p,U,V,0)).multiplyScalar(lateral).addScaledVector(p.n,-D).normalize()
    h.depth=r-gap;h.layer='rim'
   }
  }
  if(D+r-stop>h.depth){
   out.copy(p.n);h.depth=D+r-stop;h.layer=p.contact?'contents':'base'
  }
  return h
 }
 // A moving object can cross a thin side wall between two substeps.
 // Intercept a fast crossing at the actual entry plane too. Motion
 // outside a rim must remain free, including a clean withdrawal.
 // Return a correction at the proposed position, keeping the tangential
 // component of motion when the adjacent wall permits sliding.
 const swept={normal:new V(),swept:true}
 function sweep(from,to,r,head){
  const x=to.x,y=to.y,z=to.z
  if(!from||!active||!(head?stats.head:stats.body))return sample(x,y,z,r,head)
  const dx=x-from.x,dy=y-from.y,dz=z-from.z,l2=dx*dx+dy*dy+dz*dz
  if(l2<.0225)return sample(x,y,z,r,head)
  const prev=sample(from.x,from.y,from.z,r,head)
  let port=prev?.port,start=prev?.inward,first=0,tol=.0003
  if(!prev||start<=0){
   if(l2<.25)return sample(x,y,z,r,head)
   let entry=Infinity
   for(const p of head?headPorts:body){
    const n=p.n,k=-(dx*n.x+dy*n.y+dz*n.z)
    if(k<=0)continue
    t.subVectors(from,p.o)
    const distance=t.dot(n)
    if(distance<0||distance>k||distance>=entry*k)continue
    const at=distance/k
    t.x+=at*dx;t.y+=at*dy;t.z+=at*dz
    if(edge(p,t.dot(p.x),t.dot(p.y),0)<=0)continue
    entry=at;port=p;start=-distance
    first=Math.max(0,(distance-r)/k)
   }
   if(entry===Infinity)return sample(x,y,z,r,head)
  }else{
   if(prev.depth>.16)return sample(x,y,z,r,head)
   tol+=prev.depth
  }
  const n=port.n,exit=dx*n.x+dy*n.y+dz*n.z
  const length=Math.sqrt(l2)
  const count=Math.min(48,Math.ceil(length*(1-first)/clamp(.49*r,.29,1.4)))
  let lo=first
  for(let j=1;j<=count;j++){
   let hi=first+(1-first)*j/count
   if(exit>0&&hi*exit>=start)return sample(x,y,z,r,head)
   const h=sample(from.x+hi*dx,from.y+hi*dy,from.z+hi*dz,r,head)
   if(h&&h.depth<=tol){lo=hi;continue}
   // A valid final contact can use the ordinary static response.
   if(j===count&&h&&h.depth<4)return h
   for(let k=0;k<8;k++){
    const at=(lo+hi)*.5
    const q=sample(from.x+at*dx,from.y+at*dy,from.z+at*dz,r,head)
    if(q&&q.depth<=tol)lo=at;else hi=at
   }
   let hit=sample(from.x+hi*dx,from.y+hi*dy,from.z+hi*dz,r,head)
   let slide=!!hit
   if(!hit)hit=sample(from.x+lo*dx,from.y+lo*dy,from.z+lo*dz,r,head)
   if(!hit)return sample(x,y,z,r,head)
   const u=swept.normal.copy(hit.normal)
   swept.port=hit.port;swept.limit=hit.limit
   if(slide){
    const correction=hit.depth-(1-hi)*(dx*u.x+dy*u.y+dz*u.z)
    if(correction>0){
     const q=sample(x+correction*u.x,y+correction*u.y,z+correction*u.z,r,head)
     if(q&&q.depth<=.055){swept.depth=correction;return swept}
    }
   }
   // A corner or discontinuous layer can block both components.
   u.set(-dx,-dy,-dz).divideScalar(length)
   swept.depth=length*(1-lo)
   return swept
  }
  return sample(x,y,z,r,head)
 }
 function height(x,y,z,r,head){
  if(simulation.profile)simulation.profile.interiorProbes++
  const h=sample(x,y,z,r,head)
  if(!h)return
  const p=h.port,n=p.n.z
  if(h.depth>.00001&&h.normal.z>.25)return z+Math.min(h.depth/h.normal.z,2*r+4)
  if(n<=.17)return -Infinity
  const side=Math.sqrt(Math.max(.0001,1-n*n))
  const depth=Math.max(0,(h.limit-h.inward-r)/n)
  const room=Math.max(h.clearance-r,0)/side
  return z-Math.min(room,depth)
 }
 // Fit a straight tool inside the swept profile. The chord follows
 // a tilted channel, with a minimax offset for its slight curvature.
 // Only correct a rim pick as far as needed for the selected radius.
 function guide(p,point,r,axis=null){
  v.subVectors(point,p.o)
  let x=v.dot(p.x),y=v.dot(p.y),cx=0,cy=0,slope=0
  if(p.bend){
   slope=p.bend*airwayBend(p.limit)/p.limit
   let lo=0,hi=0
   for(let i=1;i<12;i++){
    const d=p.limit*i/12,h=p.bend*airwayBend(d)-slope*d
    lo=Math.min(lo,h);hi=Math.max(hi,h)
   }
   cy=(lo+hi)*.5;cx=cy*p.skew
  }else if(p.lids){
   const {upper,lower}=p.lids
   let best=-Infinity
   for(let j=2;j<upper.length-2;j+=2){
    const a=(upper[j]+lower[j])*.5,b=(upper[j+1]+lower[j+1])*.5
    const capacity=edge(p,a,b,0)-.025*Math.abs(x-a)
    if(capacity>best){best=capacity;cx=a;cy=b}
   }
  }
  if(axis)axis.copy(p.n).addScaledVector(p.y,-slope).addScaledVector(p.x,-slope*p.skew).normalize()
  const space=(x,y)=>{
   let h=edge(p,x,y,0)
   if(p.bend)for(let i=1;i<=10;i++){
    const d=i*p.limit*.1
    h=Math.min(h,edge(p,x+d*slope*p.skew,y+d*slope,d))
   }
   return h
  }
  const cap=space(cx,cy),need=Math.min(cap,r+.065)
  if(space(x,y)<need){
   let a=0,b=1
   for(let i=0;i<7;i++){
    const f=(a+b)*.5
    if(space(lerp(x,cx,f),lerp(y,cy,f))<need)a=f;else b=f
   }
   x=lerp(x,cx,b);y=lerp(y,cy,b)
  }
  point.copy(p.o).addScaledVector(p.x,x).addScaledVector(p.y,y)
  return cap
 }
 // A seated probe uses the very same wall profile as a free object.
 // Sweep its hemispherical tip until the first rim, wall or solid.
 function travel(p,point,axis,r,requested){
  const dot=p.n.dot(axis)
  if(dot<=0||requested<=0)return 0
  v.subVectors(point,p.o)
  const x=v.dot(p.x),y=v.dot(p.y),dx=p.x.dot(axis),dy=p.y.dot(axis)
  const start=edge(p,x,y,0)
  if(start<=0)return 0
  const front=sectionStop(p,x,y)
  if(front<=r)return Math.min(requested,Math.max(0,r-(r-front)/dot))
  if(start<r)return Math.min(requested,Math.max(0,r-Math.sqrt(Math.max(0,r*r-start*start))))
  const clear=d=>{
   const X=x-d*dx,Y=y-d*dy,z=d*dot
   return Math.min(edge(p,X,Y,z)-r,sectionStop(p,X,Y)-z-r)
  }
  let prev=0
  for(let i=1;i<=16;i++){
   const d=Math.max(0,requested-r)*i/16
   if(clear(d)<0){
    let lo=prev,hi=d
    for(let j=0;j<8;j++){
     const mid=(lo+hi)/2
     if(clear(mid)>=0)lo=mid;else hi=mid
    }
    return Math.min(requested,lo+r)
   }
   prev=d
  }
  return requested
 }
 // A pried window can change its set of local inlets. Track the
 // material point through retessellation, even if the previous centre
 // was absorbed by a larger neighbour. A healed site has no inlet.
 function follow(key,point){
  if(!key.startsWith('window-'))return portByKey.get(key)
  const h=sample(point.x,point.y,point.z,0,false)
  if(h?.port.cell&&h.clearance>.025)return h.port
 }
 function find(key){return portByKey.get(key)}
 return {refresh,near,nearBall,sample,sweep,height,guide,travel,find,follow,ports,stats,get active(){return active}}
}
