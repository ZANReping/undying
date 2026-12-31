// Clip in material coordinates, once per change in cut location. A crossing
// triangle becomes two polygons. Their rims have independent transforms but
// the same interpolated positions, UVs and normals as the remaining skin.
const sectionSlots=68000
function makeSections(scan,geo,local,bind,pos,norm,hair,pattern){
 const {n,region,tris}=scan
 const A=geo.attributes,rest=A.rest.array
 const regionAt=new Uint8Array(n+sectionSlots)
 regionAt.set(region)
 const weld=new Uint32Array(n),seen=new Map(),seam=new Map()
 for(let i=0;i<n;i++){
  weld[i]=i
  if(region[i]===0&&(rest[3*i+1]<85||rest[3*i+1]>106))continue
  const key=region[i]+'/'+rest[3*i]+'/'+rest[3*i+1]+'/'+rest[3*i+2]
  if(seen.has(key)){
   const root=weld[i]=seen.get(key)
   if(!seam.has(root))seam.set(root,[root])
   seam.get(root).push(i)
  }else seen.set(key,i)
 }
 // The armhole itself belongs to the trunk. Route a very proximal cut
 // below that loop on both sides, even where the UV atlas has a seam.
 const collar=new Set()
 for(const f of [tris,scan.patches,pattern.index]){
  for(let j=0;j<f.length;j+=3){
   if(region[f[j]]!==3&&region[f[j+1]]!==3&&region[f[j+2]]!==3)continue
   for(let k=j;k<j+3;k++)if(region[f[k]]===1||region[f[k]]===2)collar.add(weld[f[k]])
  }
 }
 for(let i=0;i<n;i++){
  if(collar.has(weld[i]))bind[3*i+1]=Math.min(130,bind[3*i+1])
 }
 const sliceMap=A.section.array,stats={loops:0,edges:0,boundaries:0,used:0,maxError:0}
 const pieces=[],segments=[],sides=new Map()
 let count=n,active=false,dirty=false,ringLUT=[]
 function reset(){
  const planes=ids.reduce((total,id)=>total+rig[id].cuts.length,neckJoint.planes.length+trunk.cuts.length)
  active=planes>0
  // Bound the size of the interior detail, never the sampled outline.
  // Even a full limb partition keeps both complete perimeter loops.
  ringLUT=planes>20?[0,2,5,8]:planes>12?[0,1,3,5,7,9]:[0,1,2,3,4,5,6,7,8,9,10]
  dirty=!!pieces.length||active
  sides.clear();pieces.length=segments.length=0
  sliceMap.fill(0,4*n,4*count)
  Object.assign(stats,{loops:0,edges:0,boundaries:0,used:0,maxError:0})
  count=n
  return active
 }
 function allocate(id){
  if(count>=regionAt.length)throw Error('Section buffer too small')
  regionAt[count]=id;return count++
 }
 function sideFor(id,index,free){
  const key=id+index*14+(free?7:0)
  if(sides.has(key))return sides.get(key)
  const obj={id,index,free,edges:new Map(),points:new Map(),pairs:[],y:id===0?neckLine:id===3?trunk.cuts[index].y:rig[id].cuts[index].y,key}
  sides.set(key,obj);return obj
 }
 function cross(side,i,j){
  if(i>j){const t=i;i=j;j=t}
  // Exactly coplanar vertices occur on complete rows of a sleeve.
  // Identify the intersection by the vertex itself in this case. Using
  // separate identities per incident edge would make zero-width strips.
  const a=3*i,b=3*j,da=bind[a+1]-side.y,db=bind[b+1]-side.y
  // Absorb float32 round-off before generating a fan of thin slivers.
  const on=Math.min(Math.abs(da),Math.abs(db))<.00036?(Math.abs(da)<=Math.abs(db)?i:j):-1
  const own=on>=0&&side.free===(bind[on*3+1]>=side.y)
  const t=on===i?0:on===j?1:clamp(da/(da-db),0,1)
  const indexKey=on<0?i*n+j:on*n+on
  if(side.edges.has(indexKey))return side.edges.get(indexKey)
  const w1=weld[on<0?i:on],w2=weld[on<0?j:on]
  const edgeKey=Math.min(w1,w2)*n+Math.max(w1,w2)
  let point=side.points.get(edgeKey)
  if(!point){
   const src=side.id===3?bind:local
   point={i,j,t,x:lerp(src[a],src[b],t)-(side.id===3?314:0),z:lerp(src[a+2],src[b+2],t),
    skin:[],adj:[],rings:[],visited:false}
   if(side.id===0)Object.assign(point,neckContour(point.x,point.z))
   side.points.set(edgeKey,point)
   if(own){
    for(const v of seam.get(w1)||[on])point.skin.push({v,anchor:v})
   }
  }
  if(own){
   const attr={v:on,point}
   side.edges.set(indexKey,attr)
   return attr
  }
  const v=allocate(side.id),attr={v,point,anchor:side.free===(bind[a+1]>=side.y)?i:j}
  point.skin.push(attr);side.edges.set(indexKey,attr)
  hair[v]=lerp(hair[i],hair[j],t)
  for(const name of ['rest','uv','repair','fillWeight','bindPoint','finger','section','hitPage']){
   const {array:q,itemSize:s}=A[name]
   for(let k=0;k<s;k++)q[v*s+k]=lerp(q[i*s+k],q[j*s+k],t)
  }
  bind[v*3+1]=side.y+(side.free?.001:-.001)
  return attr
 }
 function clip(a,b,c,out){
  if(!active)return false
  const id=region[a],planes=id===0?neckJoint.planes:id===3?trunk.cuts:rig[id]?.cuts
  if(!planes?.length||region[b]!==id||region[c]!==id)return false
  if(id===0&&Math.max(rest[3*a+2],rest[3*b+2],rest[3*c+2])<-26)return false
  const low=Math.min(bind[3*a+1],bind[3*b+1],bind[3*c+1])
  const high=Math.max(bind[3*a+1],bind[3*b+1],bind[3*c+1])
  let first=0
  while(first<planes.length&&planes[first].y<=low)first++
  if(first===planes.length||planes[first].y>high)return false
  let last=first
  while(last+1<planes.length&&planes[last+1].y<=high)last++
  const tri=[a,b,c]
  // Restrict a face to each intersected interval independently. A long
  // triangle may span two cuts. Both intersections use its original edges.
  for(let h=first;h<=last+1;h++){
   const lo=h===first?null:sideFor(id,h-1,true)
   const hi=h===last+1?null:sideFor(id,h,false)
   const lower=lo?.y??-Infinity,upper=hi?.y??Infinity
   const poly=[],left=[],right=[]
   function vertex(side,i,j,edge){
    const {point,v}=cross(side,i,j)
    poly.push(v);edge.push(point)
   }
   for(let t=0;t<3;t++){
    const i=tri[t],j=tri[(t+1)%3]
    const u=bind[3*i+1],v=bind[3*j+1]
    if(u>=lower&&u<upper)poly.push(i)
    if(u<lower&&v>=lower)vertex(lo,i,j,left)
    if((u<upper)!==(v<upper))vertex(hi,i,j,right)
    if(u>=lower&&v<lower)vertex(lo,i,j,left)
   }
   for(let t=1;t+1<poly.length;t++){
    const a=poly[0],b=poly[t],c=poly[t+1]
    if(a!==b&&a!==c&&b!==c)out.push(a,b,c)
   }
   for(const edge of [left,right]){
    const [u,v]=edge
    if(u===v)continue
    u.adj.push(v);v.adj.push(u)
    ;(edge===left?lo:hi).pairs.push(edge)
   }
  }
  return true
 }
 // A mechanism with a known sweep can discover candidate triangles
 // while it closes. This is only a hint. Any unpredicted plane or
 // topology change falls back to the ordinary clip test.
 let plan
 function anticipate(F,heights,token){
  if(!plan||plan.F!==F||plan.token!==token)
   plan={F,heights,token,at:0,list:[]}
  const end=Math.min(F.length,plan.at+3*15600)
  for(let j=plan.at;j<end;j+=3){
   const a=F[j],y=heights[region[a]]
   if(y==null)continue
   const x=bind[3*a+1],u=bind[3*F[j+1]+1],v=bind[3*F[j+2]+1]
   if(Math.min(x,u,v)<y&&Math.max(x,u,v)>=y)plan.list.push(j)
  }
  plan.at=end
 }
 function stream(F,dest,token){
  const ready=plan&&plan.F===F&&plan.token===token&&plan.at===F.length&&
   !trunk.cuts.length&&neckJoint.planes.every(p=>p.y===plan.heights[0])&&
   ids.every(id=>rig[id].cuts.every(p=>p.y===plan.heights[id]))
  let used=0,from=0
  const out={push(a,b,c,d,e,f){
   dest[used++]=a;dest[used++]=b;dest[used++]=c
   if(d!==undefined){dest[used++]=d;dest[used++]=e;dest[used++]=f}
  }}
  // Write runs of untouched indices directly into the persistent GPU
  // staging buffer. Only crossing faces need JS polygons or new vertices.
  function split(i){
   const a=F[i],b=F[i+1],c=F[i+2]
   const start=used
   used+=i-from
   if(!clip(a,b,c,out)){used=start;return}
   if(from<i)dest.set(F.subarray(from,i),start)
   from=i+3
  }
  if(ready){for(const i of plan.list)split(i)}
  else for(let i=0;i<F.length;i+=3)split(i)
  if(from<F.length)dest.set(F.subarray(from),used)
  used+=F.length-from
  finish(out)
  if(used>dest.length)throw RangeError('Section index capacity exceeded')
  return dest.subarray(0,used)
 }
 const rings=[1,.955,.895,.83,.74,.60,.47,.355,.245,.16,.077]
 const relief=[0,.017,.006,-.038,-.035,-.047,-.059,-.057,-.043,-.023,-.028]
 function addSection(side,loop,out){
  const {id,free,y}=side
  let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity
  for(const pt of loop){
   x0=Math.min(x0,pt.x);x1=Math.max(x1,pt.x)
   z0=Math.min(z0,pt.z);z1=Math.max(z1,pt.z)
  }
  const cx=(x0+x1)*.5,cz=(z0+z1)*.5
  const rx=Math.max(.01,(x1-x0)*.5),rz=Math.max(.01,(z1-z0)*.5),r=Math.min(rx,rz)
  const tiny=r<3.15||loop.length<9
  const kind=tiny?3:id===3?4:id===0?5:y>=joints[id][2]?6:y>joints[id][1]+5?2:1
  const cavity=id===3&&rx>19&&rz>11
  const piece={side,loop,rx,rz,r,cx,cz,kind,cavity,centre:allocate(id)}
  pieces.push(piece)
  const colour=(slot,x,z,t)=>{
   A.hitPage.array[slot*2]=sectionTile(id,side.index,free)
   sliceMap[slot*4]=x;sliceMap[slot*4+1]=z
   sliceMap[slot*4+2]=t;sliceMap[slot*4+3]=kind+.001*y
   bind[slot*3]=bindX(id,y)+x*rx+cx
   bind[slot*3+1]=y+(free?.001:-.001)
   bind[slot*3+2]=z*rz+cz
  }
  colour(piece.centre,0,0,0)
  for(const point of loop){
   point.piece=piece
   const px=(point.x-cx)/rx,pz=(point.z-cz)/rz
   const theta=Math.atan2(pz,px)
   const ripple=.022*Math.sin(theta*6+y)+.013*Math.cos(14*theta-y*.9)+.007*Math.cos(28*theta)
   for(const k of (tiny?[0]:cavity&&ringLUT.length<6?[0,2,3,4,5,8]:ringLUT)){
    const v=allocate(id),t=rings[k]
    const h=(relief[k]+ripple*Math.sin(t*Math.PI))*r
    point.rings.push({v,t,h});colour(v,px*t,pz*t,t)
   }
  }
  piece.stop=count
 }
 function finish(out){
  for(const side of sides.values()){
   for(const start of side.points.values()){
    if(start.visited)continue
    const pending=[start],loop=[]
    while(pending.length){
     const pt=pending.pop()
     if(pt.visited)continue
     if(pt.adj.length%2===1)stats.boundaries++
     pt.visited=true;loop.push(pt)
     for(const p of pt.adj)if(!p.visited)pending.push(p)
    }
    addSection(side,loop,out)
   }
   for(let [a,b] of side.pairs){
    const {cx,cz,centre}=a.piece
    if(((a.x-cx)*(b.z-cz)-(a.z-cz)*(b.x-cx)>0)!==side.free)[a,b]=[b,a]
    for(let k=1;k<a.rings.length;k++){
     const A=a.rings[k-1].v,B=b.rings[k-1].v,C=a.rings[k].v,D=b.rings[k].v
     out.push(A,B,C,C,B,D)
    }
    out.push(a.rings.at(-1).v,b.rings.at(-1).v,centre)
    segments.push([a,b])
   }
  }
  stats.loops=pieces.length;stats.edges=segments.length;stats.used=count-n
  if(dirty)for(const name of ['rest','uv','repair','fillWeight','bindPoint','finger','section','hitPage'])A[name].needsUpdate=true
 }
 // A fitted garment, its folds and the underlying body may all have
 // independent loops. Sample the posed source edges in a common frame,
 // then transfer that contour to just the selected side of the split.
 function trunkContour(piece){
  const {loop,side}=piece
  const d=trunk.parts[side.index-(side.free?0:1)]||trunk.upper
  let x=0,y=0,z=0
  for(const p of loop){
   const a=p.i*3,b=p.j*3,t=p.t
   const u=bodyShift(bind[a+1]),v=bodyShift(bind[b+1])
   x+=p.X=lerp(pos[a]-u.x,pos[b]-v.x,t)+d.x
   y+=p.Y=lerp(pos[a+1]-u.y,pos[b+1]-v.y,t)+d.y
   z+=p.Z=lerp(pos[a+2]-u.z,pos[b+2]-v.z,t)+d.z
  }
  const n=loop.length
  return {origin:{x:x/n,y:y/n,z:z/n},c:1,s:0,cp:1,sp:0,twist:0}
 }
 // Cap vertices are allocated contiguously. A later turn, pin or
 // cloth pass can modify them in place, so retain the pre-transform
 // range and restore it before those passes, never the mounted result.
 function reusableCap(piece,end,h,row,host){
  const cache=piece.poseCache
  if(!cache||cache.detail!==s.detail||cache.bed!==bedPresent()||cache.host!==host||
     cache.turned!==turned(host)||cache.revision!==markRevision)return false
  if(Math.abs(cache.x-end.x)+Math.abs(cache.y-end.y)+Math.abs(cache.z-h)>.008||
     (Math.abs(cache.c-row.c)+Math.abs(cache.s-row.s)+Math.abs(cache.cp-row.cp)+
      Math.abs(cache.sp-row.sp)+Math.abs(cache.twist-row.twist))*Math.max(1,piece.rx,piece.rz)>.008)return false
  if(cache.outline){
   if(Math.abs(cache.base-host.z)>.008)return false
   let k=0
   for(const v of piece.loop){
    if(Math.abs(cache.outline[k++]-v.X)+Math.abs(cache.outline[k++]-v.Y)+Math.abs(cache.outline[k++]-v.Z)>.008)return false
   }
  }
  pos.set(cache.p,3*piece.centre);norm.set(cache.n,3*piece.centre)
  if(simulation.profile)simulation.profile.cacheCaps++
  return true
 }
 function storeCap(piece,end,h,row,host){
  const start=3*piece.centre,stop=3*piece.stop
  const cache=piece.poseCache??={p:new Float32Array(stop-start),n:new Float32Array(stop-start),
   outline:piece.side.id===3?new Float32Array(3*piece.loop.length):null}
  cache.p.set(pos.subarray(start,stop));cache.n.set(norm.subarray(start,stop))
  cache.x=end.x;cache.y=end.y;cache.z=h;cache.c=row.c;cache.s=row.s;cache.cp=row.cp;cache.sp=row.sp
  cache.twist=row.twist;cache.detail=s.detail;cache.host=host;cache.turned=turned(host)
  cache.bed=bedPresent();cache.revision=markRevision
  if(cache.outline){
   cache.base=host.z
   let k=0
   for(const v of piece.loop){cache.outline[k++]=v.X;cache.outline[k++]=v.Y;cache.outline[k++]=v.Z}
  }
 }
 function pose(rows,headFrame,collarFrame){
  const grip=typeof actions==='undefined'?null:actions.grip
  const cap=grip?.origin.cap
  for(const piece of pieces){
   const {side,loop,centre,rx,rz,cx,cz,r}=piece
   const {id,free,key,y}=side
   // Material Y increases towards the feet. For the neck, the upper
   // surface follows the skull and the lower one stays on the trunk.
   const frame=id===3?trunkContour(piece):id===0?(free?collarFrame:headFrame):null
   const chain=frame?null:rig[id].parts[side.index+(free?1:0)]
   let end=frame?frame.origin:free?chain.nodes[0]:chain.nodes.at(-1)
   let h=frame?end.z:nodeHeight(id,end)
   const host=id===3?trunk.parts[side.index-(free?0:1)]||trunk.upper:
    id===0?free?trunk.upper:null:chain.free?null:limbBase(id)
   if(chain&&articulated(host)){
    end=undoBody({},host,end.x,end.y,h,id<3?128:278)
    end.x+=host.x;end.y+=host.y;h=end.z+host.z
   }
   const row=frame||rows[chain.row][Math.floor(y)]
   const d=free?-1:1,ct=Math.cos(row.twist),st=Math.sin(row.twist)
   const {c,s:sn,cp,sp}=row
   const ax=-sn*cp*d,ay=c*cp*d,az=sp*d
   const pulling=cap&&cap.free===free&&cap.y===y&&(cap.torso?3:root(grip.origin.p))===id
   const pull=pulling?localMount(host)?bodyVector({},host,grip.offset.x,-grip.offset.y,grip.offset.z,true,id===3?y:id<3?128:278):
    {x:grip.offset.x,y:-grip.offset.y,z:grip.offset.z}:null
   const worldArm=(id===1||id===2)&&!articulated(host)
   const keep=simulation.webBudget&&!pulling&&!grip&&!growing[id]
   const cached=keep&&reusableCap(piece,end,h,row,host)
   if(!keep)piece.poseCache=null
   const point=(v,x,z,lift,radial)=>{
    const u=x*ct-z*st,w=x*st+z*ct,k=v*3
    const nx=c*u+sn*sp*w,ny=sn*u-c*sp*w,nz=cp*w
    pos[k]=end.x+nx+lift*ax;pos[k+1]=end.y+ny+lift*ay;pos[k+2]=id>=5&&!turned(host)?floorContactZ(h+nz+lift*az):h+nz+lift*az
    if(worldArm&&pos[k+2]< -24)pos[k+2]=armCushion(pos[k],pos[k+1],pos[k+2])
    norm[k]=ax+nx*radial;norm[k+1]=ay+ny*radial;norm[k+2]=az+nz*radial
    // A separate polar chart belongs to each face. Stretch its inner
    // rings only. The contour must still coincide with the outer skin.
    if(pulling&&sliceMap[v*4+2]<1){
     const x0=sliceMap[v*4]-cap.u,z0=sliceMap[v*4+1]-cap.v
     const k0=Math.hypot(x0*rx,z0*rz)/Math.min(7.2,.89*r)
     const w=(1-footSoft(0,1,k0))*footSoft(1,.76,sliceMap[v*4+2])
     const offset=pull
     pos[k]+=w*offset.x;pos[k+1]+=w*offset.y;pos[k+2]+=w*offset.z
     const a=2.44*w*Math.hypot(offset.x,offset.y,offset.z)/Math.max(1,r)
     norm[k]+=a*x0*c;norm[k+1]+=a*x0*sn;norm[k+2]+=a*z0
    }
   }
   // The outer annulus remains welded. Recess the lining behind
   // the retained organ meshes, with a shallower well on narrow bands.
   const other=trunk.cuts[side.index+(free?1:-1)]
   const well=piece.cavity&&s.detail?Math.min(21,other?Math.abs(other.y-y)*.468:21):0
   // A breast or a fold can give the outer ring a strongly anterior
   // centroid. The wall tapers towards the rib cage and waist further
   // inside. Bring the recess back to the axis of the actual carrier,
   // preserving the rim exactly and sharing the same map on rotation.
   const taper=well?footSoft(195,164,y):0
   const recenter=well?clamp(host.z+1.34-end.z,-14,4)*(.56+.44*taper):0
   piece.recenter=recenter
   point(centre,id===3?0:cx,id===3?recenter:cz,-.029*r-well,0)
   for(const p of loop){
    // Always weld the rim to this frame's skin, even on cache hits.
    for(let i=0;i<(cached?1:p.rings.length);i++){
     const {v,t,h}=p.rings[i]
     const radial=i===0?.69:i===1?.25:i===2?-.19:-.077
     if(id===3){
      const inside=well?footSoft(.86,.55,t):0
      const transition=well?footSoft(.988,.607,t):0
      const x=t*(p.X-end.x)*(1-(.087+.13*taper)*transition)
      const z=t*(p.Z-end.z)*(1-(.174+.35*taper)*transition)+recenter*transition
      point(v,x,z,h+d*t*(p.Y-end.y)-well*inside,radial/Math.max(r,.9))
     }
     else point(v,lerp(cx,p.x,t),lerp(cz,p.z,t),h,radial/Math.max(r,.9))
    }
    const k=p.rings[0].v*3
    // Skin and cap have different normals and UVs. Copy the exact same
    // transformed edge positions even at seams or on the detached piece.
    for(const {v,anchor} of p.skin){
     for(let j=0;j<3;j++){
      pos[3*v+j]=pos[k+j];norm[3*v+j]=norm[3*anchor+j]
     }
    }
   }
   if(keep&&!cached)storeCap(piece,end,h,row,host)
  }
 }
 // Resolve after the precision tool. A seam can have several UV copies
 // but only one geometric boundary. Take the most displaced copy and
 // transmit its motion into the cap with a smooth, finite support.
 function follow(precision,grip,fromCap=false){
  const q=grip?.origin
  if(!precision&&(!q||q.cap||!grip.offset))return
  for(const {loop,side,r} of pieces){
   const {id,y,free}=side
   const radius=grip?.reach||10
   const near=q&&!q.cap&&q.region===id&&Math.abs(q.y-y)<radius&&free===(q.y>=y)
   if(!near&&!precision)continue
   for(const p of loop){
    const k=3*p.rings[0].v
    if(fromCap){
     for(const {v} of p.skin)for(let j=0;j<3;j++)pos[3*v+j]=pos[k+j]
     continue
    }
    let dx=0,dy=0,dz=0,max=0
    for(const {v} of p.skin){
     const j=3*v,x=pos[j]-pos[k],y=pos[j+1]-pos[k+1],z=pos[j+2]-pos[k+2]
     const dd=x*x+y*y+z*z
     if(dd>max){max=dd;dx=x;dy=y;dz=z}
    }
    if(near){
     const j=p.skin[0].v*3
     const dist=Math.hypot(bind[j]-q.x,y-q.y,bind[j+2]-(q.depthZ??0))
     const w=.74*(1-footSoft(0,radius,dist))
     dx+=w*grip.offset.x;dy-=w*grip.offset.y;dz+=w*grip.offset.z
    }
    if(!(dx||dy||dz))continue
    const span=Math.max(.32,Math.min(.93,13/Math.max(1,r)))
    for(const {v,t} of p.rings){
     const j=v*3,u=clamp((1-t)/span,0,1),w=1-u*u*(3-2*u)
     pos[j]+=w*dx;pos[j+1]+=w*dy;pos[j+2]+=w*dz
     const f=6*u*(1-u)*(norm[j]*dx+norm[j+1]*dy+norm[j+2]*dz)/(span*Math.max(1,r))
     norm[j]-=f*sliceMap[v*4];norm[j+2]-=f*sliceMap[v*4+1]
    }
    for(const {v} of p.skin){
     for(let j=0;j<3;j++)pos[3*v+j]=pos[k+j]
    }
   }
  }
 }
 function extend(){
  stats.used=count-n
  for(const name of ['rest','uv','repair','fillWeight','feature','bindPoint','finger','section','hitPage'])A[name].needsUpdate=true
 }
 return {reset,clip,finish,anticipate,stream,pose,follow,allocate,extend,stats,regionAt,pieces,segments,copies:i=>seam.get(weld[i])}
}

const sectionShader=`
varying vec4 sectionPoint;
uniform float showDetail;
float cellHash(vec2 p){return fract(sin(dot(p,vec2(85.09,131.73)))*16431.819);}
float mottling(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(cellHash(i),cellHash(i+vec2(1.,0.)),f.x),
  mix(cellHash(i+vec2(0.,1.)),cellHash(i+vec2(1.,1.)),f.x),f.y);
}
vec3 sectionColour(vec4 p){
 vec2 q=p.xy;float r=p.z;
 float grain=mottling(q*32.)-.5,cloud=mottling(q*5.)-.5;
 if(showDetail<.5){
  float weave=.02*sin(q.x*93.+q.y*65.)+.011*grain;
  return mix(vec3(.185,.127,.153)+weave,vec3(.57,.394,.398),smoothstep(.905,.998,r));
 }
 // Muted layered section, with a different core below the elbow/knee.
 // Rotate and offset the internal bands with the longitudinal sample.
 float m=fract(p.w)*6.28;
 float c=cos(m),s=sin(m);
 q=mat2(c,s,-s,c)*q;
 q+=vec2(cloud,mottling(4.*q.yx)-.5)*.089;
 float a=atan(q.y,q.x+.00001),ripple=cloud*.127+.036*grain;
 float fibre=abs(sin(a*4.+r*.53+cloud*.55));
 vec3 inner=mix(vec3(.142,.013,.025),vec3(.343,.039,.047),.54+cloud*.72+grain*.33);
 inner*=.87+.14*fibre;
 inner+=vec3(.077,.023,.018)*(1.-smoothstep(.008,.048,fibre))*smoothstep(.22,.83,r);
 // Unequally sized fascicles meet in branching, low-contrast seams.
 vec2 v=q-vec2(.09,-.04);
 float da=length((v-vec2(-.39,.18))*vec2(.93,1.24));
 float db=length((v-vec2(.34,.22))*vec2(1.24,.89));
 float dc=length((v-vec2(.04,-.46))*vec2(.85,1.19));
 float h1=min(min(da,db),dc);
 float h2=max(min(da,db),min(max(da,db),dc));
 float septum=(1.-smoothstep(.0,.047,h2-h1))*smoothstep(.15,.51,r);
 float bands=sin((q.x*4.+cloud)*14.+q.y*18.)*.052;
 inner*=.85+.21*smoothstep(.06,.57,h1)+bands;
 inner+=vec3(.132,.053,.039)*septum;
 float edge=r+ripple-.021*sin(4.*a);
 vec3 tone=mix(inner,vec3(.103,.009,.019),smoothstep(.695,.807,edge));
 tone=mix(tone,vec3(.655,.318,.234),smoothstep(.811,.881,edge));
 tone=mix(tone,vec3(.338,.044,.046),smoothstep(.902,.966,edge));
 tone=mix(tone,vec3(.799,.46,.376),smoothstep(.955,1.,r));
 // Keep the two faces registered in material space. Vary the motif
 // continuously with height instead of scaling a single limb texture.
 if(p.w>=8.){
  float duct=abs(sin(a*5.+r*1.74+.65*cloud));
  tone=mix(tone,mix(vec3(.511,.238,.153),vec3(.776,.49,.325),.49+cloud*.71+grain*.35),
   .77*(1.-smoothstep(.6,.88,r))*(.44+.56*smoothstep(.03,.11,duct)));
 }else if(p.w>=7.){
  float core=length(q-vec2(.06,.025))+ripple;
  tone=mix(tone,mix(vec3(.384,.146,.137),vec3(.784,.559,.413),smoothstep(.13,.30,core)),1.-smoothstep(.29,.35,core));
 }else if(p.w>=4.){
  float y=fract(p.w)*1000.;
  vec2 uv=p.xy+vec2(cloud,grain)*.038;
  float core;
  if(p.w<5.){
   if(r<.82)return mix(vec3(.064,.009,.018),tone,smoothstep(.57,.82,r))*(.85+.29*grain+.22*cloud);
   float chest=1.-smoothstep(165.,199.,y);
   vec2 lobe=(vec2(abs(uv.x),uv.y)-vec2(.37,.04))*vec2(2.92,1.87);
   float cells=length(lobe)+.08*cloud;
   vec3 panel=mix(vec3(.195,.026,.048),vec3(.416,.109,.138),chest);
   tone=mix(tone,panel*(.91+.14*cloud+.12*grain),1.-smoothstep(.82,1.03,cells));
   tone*=.78+.22*smoothstep(.012,.065,abs(cells-.99));
   core=length((uv-vec2(0.,-.44))*vec2(9.5,6.9));
   core=min(core,abs(r-.71)*32.+(1.-chest)*3.+smoothstep(.22,.68,uv.y)*2.);
  }else if(p.w<6.){
   vec2 tr=(p.xy-vec2(0.,.321))/vec2(.203,.181);
   vec2 es=(p.xy-vec2(-.051,-.098))/vec2(.172,.087);
   if(length(tr)<.989||length(es)<1.035)discard;
   float margin=min(length(tr),length(es));
   tone=mix(tone,vec3(.34,.098,.084),1.-smoothstep(1.,1.56,margin));
   core=length((uv-vec2(0.,-.45))*vec2(4.7,5.3));
  }else{
   float x=uv.x*3.7;
   core=length(vec2(fract(x+.5)-.5,uv.y*1.65+.12*cos(x*1.9)))*3.7+smoothstep(.5,.8,r)*2.;
  }
  tone=mix(tone,mix(vec3(.38,.14,.099),vec3(.76,.55,.389),smoothstep(.28,.78,core)),1.-smoothstep(.88,1.09,core));
 }else if(p.w<2.9){
  float core=p.w<1.9?length((q-vec2(-.084,.076))*vec2(.88,1.145))/.192:
   min(length((q-vec2(-.275,.15))*vec2(1.,.86))/.142,length(q-vec2(.17,-.131))/.115);
  core+=ripple*1.9+.087*sin(3.*a);
  vec3 ivory=mix(vec3(.326,.088,.073),vec3(.787,.601,.405),smoothstep(.36,.62,core));
  tone*=.74+.26*smoothstep(1.06,1.42,core);
  tone=mix(tone,ivory*(.94+.12*grain),1.-smoothstep(.91,1.087,core));
 }
 return tone*(.964+.09*grain);
}
`

// Depth-tested masks follow the actual inner triangles of each posed rim.
// Reference 1 is reserved for a through-wound. Each interval between two
// cuts has its own reference, so a rotated part cannot expose its neighbour.
function makeSectionWindows(T,parent,sections,surface){
 const slots=new Map(),revisions=[],chart=new Uint8Array(surface.geometry.attributes.position.count)
 const state={enabled:true,pose,bind,slots}
 function slot(id){
  let entry=slots.get(id)
  if(entry)return entry
  const g=new T.BufferGeometry(),m=new T.MeshBasicMaterial({colorWrite:false,depthWrite:false,
   side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-.02,polygonOffsetUnits:-3,
   stencilWrite:true,stencilRef:id,stencilFunc:T.AlwaysStencilFunc,stencilZPass:T.ReplaceStencilOp})
  g.setAttribute('position',surface.geometry.attributes.position)
  const mesh=new T.Mesh(g,m)
  mesh.name='断面可见区域 '+id;mesh.renderOrder=11;mesh.frustumCulled=false
  mesh.raycast=()=>{};mesh.userData.binding=true;parent.add(mesh)
  entry={mesh,faces:[]};slots.set(id,entry)
  return entry
 }
 function rebuild(){
  chart.fill(0);revisions.length=0
  for(const r of slots.values())r.faces.length=0
  for(const p of sections.pieces){
   revisions.push(p)
   if(!p.cavity&&!(p.kind===5&&p.r>=6)||wasteAt(p.side.id,p.side.y,{...p.side,torso:p.side.id===3}))continue
   const id=p.cavity?8+p.side.index+Number(p.side.free):4+Number(p.side.free)
   const {faces}=slot(id)
   chart[p.centre]=id
   for(let [a,b] of p.side.pairs){
    if(a.piece!==p||b.piece!==p)continue
    // Pick the same diagonal as finish(). On a deeply recessed wall,
    // a reversed diagonal can differ in depth by several millimetres.
    if(((a.x-p.cx)*(b.z-p.cz)-(a.z-p.cz)*(b.x-p.cx)>0)!==p.side.free)[a,b]=[b,a]
    for(let k=0;k<a.rings.length;k++){
     const A=a.rings[k],B=b.rings[k]
     if(A.t>.856)continue
     chart[A.v]=chart[B.v]=id
     if(k+1<a.rings.length){
      const c=a.rings[k+1].v,d=b.rings[k+1].v
      faces.push(A.v,B.v,c,c,B.v,d)
     }else faces.push(A.v,B.v,p.centre)
    }
   }
  }
  for(const {mesh,faces} of slots.values()){
   if(!faces.length)continue
   const g=mesh.geometry
   if(!g.index||g.index.count<faces.length){
    // Retain and refill index storage when changing clothes. Geometry
    // attributes are shared with the surface and cannot be disposed.
    if(g.index){
     g.deleteAttribute('position');g.dispose()
     g.setAttribute('position',surface.geometry.attributes.position)
    }
    g.setIndex(new T.BufferAttribute(new Uint32Array(Math.ceil(faces.length/4096)*4096),1))
   }
   g.index.array.set(faces);g.index.needsUpdate=true;g.setDrawRange(0,faces.length)
  }
 }
 function pose(inside){
  if(!revisions.length&&!sections.pieces.length)return
  if(revisions.length!==sections.pieces.length||revisions[0]!==sections.pieces[0])rebuild()
  for(const slot of slots.values())slot.mesh.visible=!!(state.enabled&&slot.faces.length&&s.detail&&!inside)
 }
 // Picking tests the very same visible annulus as the colour pass.
 surface.userData.windowAt=({a,b,c})=>chart[a]===chart[b]&&chart[b]===chart[c]?chart[a]:0
 function bind(mesh,id){
  const m=mesh.material
  mesh.userData.sectionMask=id;mesh.renderOrder=12
  m.stencilWrite=state.enabled;m.stencilRef=id;m.stencilFunc=T.EqualStencilFunc;m.stencilWriteMask=0
  mesh.castShadow=false
 }
 return state
}
