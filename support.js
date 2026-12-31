// Gravity acts in +/− bed Z. For a load above the body we can query
// the upper surface directly, including the valleys alongside the tie.
// A height field is rebuilt from the active triangles when clothes change.
// The flexible hem uses the same projection as the visible skirt.
function makeSupport(scan,pattern,bind,rest,local,hands,feet,connect,skirt,prepare,rows,deform,face,headOffset,footwear,hair,pool,nativeRows,interior,oral,sway,contactFront){
 const {region,tris,patches}=scan
 let projector=null
 function flush(){projector?.flush()}
 const X=194,Y=96,W=241,H=277,empty=-48
 const depth=pool.take(Float32Array,W*H),pos=pool.take(Float32Array,3*scan.n)
 const body=[]
 let upper,lower
 const ease=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)}
 let currentPattern=-1,current='',full=false,lastLegs=null,high=0,turn=0,sn=0,cs=1,breath=0
 const levels=pool.take(Float32Array,H),swivel=pool.take(Float32Array,H)
 const samples={}
 // The asset keeps UV copies and inactive vertices from the source
 // scan. Only vertices referenced by the rebuilt surface are solid.
 const used=new Uint8Array(pattern.base)
 // Index the fixed contact charts while marking the solid triangles.
 // Class 1 is the skull, 2–4 and 5–7 are the three links of each arm.
 // A vertex can border two links. Keep one membership bit per chart
 // and emit each vertex at its first occurrence, in the original order.
 function indexCharts(){
  const kinds=new Uint8Array(tris.length/3),sizes=new Uint32Array(8),points=new Uint32Array(8)
  // The hair grid stores only the maximum depth. Coarse front-to-back
  // order fills the visible layer early. It is a hint, never a test for
  // visibility, so a turned head still considers every triangle.
  const bands=new Uint32Array(16)
  for(let j=0,t=0;j<tris.length;j+=3,t++){
   const a=tris[j],b=tris[j+1],c=tris[j+2],id=region[a]
   used[a]|=1;used[b]|=1;used[c]|=1
   if(id>2||region[b]!==id||region[c]!==id)continue
   let n=1
   if(id===0){
    if(bind[3*a+1]>neckLine&&rest[3*a+2]>-26)continue
    const z=rest[3*a+2]+rest[3*b+2]+rest[3*c+2]
    const band=Math.min(15,Math.max(0,Math.floor((192-z)/24)))
    bands[band]+=3;kinds[t]=8+band
   }else{
    const h=(bind[3*a+1]+bind[3*b+1]+bind[3*c+1])/3
    if(h<141)continue
    n=(id===1?2:5)+(h<193?0:h<263?1:2)
    kinds[t]=n
   }
   sizes[n]+=3
   const bit=1<<n
   if(!(used[a]&bit)){used[a]|=bit;points[n]++}
   if(!(used[b]&bit)){used[b]|=bit;points[n]++}
   if(!(used[c]&bit)){used[c]|=bit;points[n]++}
  }
  const result=[]
  for(let n=1;n<=7;n++)result[n]={tri:new Uint32Array(sizes[n]),verts:new Uint32Array(points[n])}
  for(let i=0,offset=0;i<bands.length;i++){
   const count=bands[i]
   bands[i]=offset;offset+=count
  }
  sizes.fill(0);points.fill(0)
  for(let t=0;t<kinds.length;t++){
   const kind=kinds[t]
   if(!kind)continue
   const n=kind>=8?1:kind,item=result[n],bit=1<<n
   let write=kind>=8?bands[kind-8]:sizes[n]
   if(kind>=8)bands[kind-8]+=3
   else sizes[n]+=3
   for(let j=3*t,end=j+3;j<end;j++){
    const i=tris[j]
    item.tri[write++]=3*i
    if(used[i]&bit){item.verts[points[n]++]=i;used[i]^=bit}
   }
  }
  return result
 }
 const charts=indexCharts()

 // Only one sample per small voxel of bind space. Keep the material
 // vertex index so the points move with the skin, even at the fingertips.
 for(const id of ids){
  const seen=new Set(),tips=new Set(),points=samples[id]=[]
  for(let i=0;i<pattern.base;i++){
   if(!used[i]||region[i]!==id)continue
   const k=i*3,h=bind[k+1]
   if(h<joints[id][0]+23)continue
   const patch=id<3&&i>=hands.start,digit=patch&&hands.metadata[(i-hands.start)*7]>=0
   const cell=id>3?(h>553?1.56:h>518?2.34:3.85):digit?1.58:h>258?1.8:2.28
   const x=local[k],z=local[k+2]
   const hash=(Math.round(h/cell)*128+Math.round(x/cell))*128+Math.round(z/cell)+(digit?1e7:0)
   const regular=!seen.has(hash)
   let fine=regular
   // A narrow lock can fit between the regular finger samples. Index
   // finer pad samples in the same buffer for contacts with the head.
   if(digit){
    const d=1.06,key=(Math.round(h/d)*256+Math.round(x/d))*256+Math.round(z/d)
    fine=!tips.has(key)
    if(fine)tips.add(key)
   }
   if(!regular&&!fine)continue
   if(regular)seen.add(hash)
   points.push({h,index:i,at:patch?i-hands.start:-1,digit,fine,regular})
  }
  points.sort((a,b)=>a.h-b.h)
 }
 const soles=soleProbes(used,region,bind,local,feet)
 // The convex hull builder returns extrema from many temporary cells.
 // Flatten them once, keeping the original order for tied pressures.
 for(const id of [5,6]){
  const active=new Uint8Array(581)
  const points=soles[id].map(({index,h,cell})=>{
   const row=Math.floor(h)
   active[row]=active[row+1]=1
   return {index,h,cell}
  })
  // Distal toes are a contiguous suffix. Their skin uses a weighted
  // sum of bone displacements. Bound that sum over a local box once
  // per foot pose before considering individual toe contacts.
  const first=points.findIndex(p=>p.cell>=7)
  const box={first,lo:580,hi:0,x:0,y:0,z:0,error:0,weight:0,width:0,height:0}
  let y0=Infinity,y1=-Infinity,z0=Infinity,z1=-Infinity
  for(let i=first;i>=0&&i<points.length;i++){
   const {index,h}=points[i],j=index-feet.start,k=j*3
   if(j<0||index>=feet.end||h<551){box.first=-1;break}
   const x=feet.points[k],y=feet.points[k+1],z=feet.points[k+2]
   box.lo=Math.min(box.lo,Math.floor(h));box.hi=Math.max(box.hi,Math.floor(h)+1)
   box.x=Math.max(box.x,Math.abs(x))
   y0=Math.min(y0,y);y1=Math.max(y1,y);z0=Math.min(z0,z);z1=Math.max(z1,z)
   box.error=Math.max(box.error,Math.abs(518+y-h))
   let sum=0
   for(let w=4*j;w<4*j+4;w++)sum+=Math.abs(feet.weights[w])
   box.weight=Math.max(box.weight,sum+feet.parents[k+2])
   box.width=Math.max(box.width,Math.abs(local[3*index]))
   box.height=Math.max(box.height,Math.abs(local[3*index+2]))
  }
  box.y=(y0+y1)*.5;box.z=(z0+z1)*.5
  box.ry=(y1-y0)*.5;box.rz=(z1-z0)*.5
  const lo=active.indexOf(1),hi=active.lastIndexOf(1)
  const batch=pool.ops&&lo>=518&&hi<=580&&points.length>=224&&points.length<1024&&
   points.every(p=>p.cell>=0&&p.cell<12)?new Float64Array(8*points.length):null
  soles[id]={points,active,box,batch,lo,hi}
 }
 function toesClear(table,id,foot,b){
  // Only a straight distal frame has a common world Z projection.
  // Growth, a short fragment, or an ankle bend can require the usual
  // individual tests. All pressure extrema include both row endpoints.
  const frame=table[b.lo]
  let z=Infinity,pad=0,sag=0,squeeze=0
  for(let i=b.lo;i<=b.hi;i++){
   const q=table[i]
   if(!q||q.step!==tick||q.foot!==foot||q.twist!==frame.twist||q.pitch!==frame.pitch||q.vol!==1)return false
   z=Math.min(z,q.z);sag=Math.max(sag,Math.abs(q.sag))
   pad=Math.max(pad,Math.abs(q.left),Math.abs(q.right));squeeze=Math.max(squeeze,Math.abs(q.squeeze))
  }
  const x=frame.cp*frame.st,y=frame.sp,w=frame.cp*frame.ct
  // Per-bone displacement along gravity, minimized on the eight box
  // corners. Nonnegative skin weights bound all blended displacements.
  const a=x*side(id)
  let fall=0
  // The shared web is partly carried by the metatarsals, even before
  // the first moving toe. Test both sets of matrices conservatively.
  for(let n=0;n<2;n++){
   const M=n?foot.arch.mat:foot.matrices
   for(let i=0;i<M.length;i+=12){
   const u=a*M[i]+y*M[i+4]+w*M[i+8]
   const v=a*M[i+1]+y*M[i+5]+w*M[i+9]
   const t=a*M[i+2]+y*M[i+6]+w*M[i+10]
   const d=a*M[i+3]+y*M[i+7]+w*M[i+11]
    fall=Math.min(fall,d+v*b.y+t*b.z-Math.abs(u)*b.x-Math.abs(v)*b.ry-Math.abs(t)*b.rz)
   }
  }
  // The skin pass blends 0..1 of the local soft correction back in.
  const dx=pad+.38*squeeze*(b.width+pad)
  const dz=sag+b.height*(squeeze+.025*pad)
  return z+w*b.z-Math.abs(w)*(b.rz+dz)-Math.abs(x)*(b.x+dx)-Math.abs(y)*b.error+fall*b.weight> -25.999
 }
 // Cache local digit motion only until the next change of either
 // joint set. Foot rows, ankle angles, compression and surface height
 // must be queried again for every iteration. The scratch space for
 // triangle rasterization is idle throughout this synchronous query.
 function soleBatch(id,table,foot,source,count,softness,floor){
  const {points,lo,hi,batch,active}=source
  const dir=side(id),arch=foot.arch
  if(source.foot!==foot||source.toes!==foot.revision||source.arch!==arch.revision||
     source.moving!==arch.active||!foot.revision){
   for(let j=0,k=0;j<points.length;j++,k+=8){
    const {h,cell,index:i}=points[j]
    batch[k]=h;batch[k+1]=cell;batch[k+2]=local[3*i];batch[k+3]=local[3*i+2]
    if(i>=feet.start&&i<feet.end){
     feet.skin(point,i,foot)
     batch[k+4]=point.x;batch[k+5]=point.y+518-h;batch[k+6]=point.z
     batch[k+7]=1-footSoft(4.29,8.71,(point.y-43)*soleC+(point.z-19)*soleD+.34*point.x*dir+1.38*(id-5))
    }else{
     batch[k+7]=-1
     if(nativeRows.slot[i]&&arch.active){
      const n=nativeRows.rayShift(i,arch),f=nativeRows.field
      batch[k+4]=dir*f[n];batch[k+5]=f[n+1];batch[k+6]=f[n+2]
     }else batch[k+4]=batch[k+5]=batch[k+6]=0
    }
   }
   source.foot=foot;source.toes=foot.revision;source.arch=arch.revision;source.moving=arch.active
  }
  nativeRows.pack(table,lo,hi,active)
  selection.set(batch)
  const result=pool.ops.soleContact(selection.byteOffset,count,nativeRows.buffer.byteOffset,
   dir,softness,wardFloorZ,+floor,+bedPresent())
  for(let i=0;i<12;i++)foot.gaps[i]=selection[i+1]
  return result
 }
 function shoeOn(id){
  const shoe=footwear?.sides[id-5]?.shoe
  return shoe&&s.footwear?.[id-5]?.shoe===shoe.key?shoe:null
 }
 // Boot collars and the ankle transition follow the individual
 // material rows. Use the same weighted frames as the rendered shaft
 // and return the actual lever to the shin, even beyond the bed.
 function bootLoad(g){
  const {c,e}=g,{a,b,id}=e,item=shoeOn(id),sleeve=item?.shank
  if(!sleeve?.points.length||item.step||growing[id]||b.by!==518||c.after)return null
  const start=Math.ceil(a.by)
  prepare(c,Math.max(start,sleeve.lo),552,sleeve.active,tick)
  const table=rows[c.row],rigid=table[552]
  let depth=0,k=0
  for(const v of sleeve.points){
   if(v.h<start)continue
   const r=table[v.h],offset=v.y+518-v.h
   const dx=v.x*r.ct-v.z*r.st,dz=v.x*r.st+v.z*r.ct
   let z=r.z+r.cp*dz+r.sp*offset
   if(z>mattressZ+6)continue
   const d=r.sp*dz-r.cp*offset
   let x=r.x+r.c*dx+r.s*d,y=r.y+r.s*dx-r.c*d
   if(v.alpha<1&&rigid){
    const a=v.x*rigid.ct-v.z*rigid.st,b=v.x*rigid.st+v.z*rigid.ct
    const l=rigid.sp*b-rigid.cp*(v.y-34)
    x=lerp(rigid.x+rigid.c*a+rigid.s*l,x,v.alpha)
    y=lerp(rigid.y+rigid.s*a-rigid.c*l,y,v.alpha)
    z=lerp(rigid.z+rigid.cp*b+rigid.sp*(v.y-34),z,v.alpha)
   }
   const floor=belowBed(x,y,z)
   if(floor&&!onLegFloor(c))continue
   const push=(floor?wardFloorZ-.08:footBed(x,y)-.46)-z
   if(push>depth){depth=push;k=Math.min(1,(v.h-a.by)/(b.by-a.by))}
  }
  sleeve.k=k;sleeve.depth=depth
  return sleeve
 }
 // Measure the same posed surface as the renderer, before the soft
 // cushion flattens. A correction belongs to the material point that
 // touched, not the centre or lowest capsule of the entire foot.
 function sole(g,final=false){
  const {e,c}=g,{foot,a,b,id}=e
  if(final&&foot.sweep)foot.sweep.tick=-1
  const gaps=foot.gaps
  foot.deck=bedPresent()
  gaps.fill(Infinity)
  let depth=0,k=0
  const liner=footwear?.loose?.occupied.get(id)?.p.fitting
  const shoe=liner||footwear?.sides[id-5]?.shoe
  if(shoe&&(liner?liner.slide<25:shoe.step<(shoe.key==='boots'?142:65)&&s.footwear?.[id-5]?.shoe===shoe.key)&&!g.off&&g.z0<4&&!growing[id]){
   prepare(c,552,552,null,tick)
   const r=rows[c.row]?.[552]
   // On pickup the contact already owns a copy of the tread, even before
   // its first physics tick. Only a fully worn shoe has an upper hull.
   const supports=(liner||shoe.step)?shoe.projected:shoe.hull
   if(r)for(const pt of supports){
    const v=pt[1],dx=pt[0]*r.ct-pt[2]*r.st,dz=pt[0]*r.st+pt[2]*r.ct
    const x=r.x+r.c*dx+r.s*(r.sp*dz-r.cp*v)
    const y=r.y+r.s*dx-r.c*(r.sp*dz-r.cp*v)
    const z=r.z+r.cp*dz+r.sp*v
    const floor=belowBed(x,y,z)
    if(floor&&!onLegFloor(c))continue
    const gap=z-(floor?wardFloorZ:footBed(x,y))
    if(gap<gaps[pt[3]])gaps[pt[3]]=gap
    const force=(-gap-(floor?.045:.38))*(liner?footSoft(25,6,liner.slide):pt[3]===1?footSoft(142,130,shoe.step):footSoft(65,36,shoe.step))
    if(force>depth){depth=force;k=clamp((552+v-a.by)/(b.by-a.by),.09,.93)}
   }
   if(!shoe.step){
    foot.depth=depth;foot.k=k
    return foot
   }
  }
  if(!g.off&&g.z0< -25&&(onLegFloor(c)||g.x0<=416&&g.x1>=212)){
   const limit=growing[id]?.endY??Infinity
   const softness=clamp((s.softness??100)*.01,.45,1.55)
   const sample=g.heelSample??={tick:-1,points:[]}
   const za=nodeHeight(id,a),zb=nodeHeight(id,b)
   // A typical resting heel stays on the same fabric triangle during
   // successive constraint passes. Keep its deepest sample only between
   // small corrections. Recheck all regions on the final pass each tick.
   const reuse=!final&&sample.tick===tick&&sample.points.length&&
    Math.abs(e.roll-sample.roll)<.004&&Math.abs(a.x-sample.ax)+Math.abs(a.y-sample.ay)+
    Math.abs(b.x-sample.bx)+Math.abs(b.y-sample.by)+Math.abs(za-sample.za)+Math.abs(zb-sample.zb)<.34
   const source=soles[id]
   if(reuse){
    const y=Math.floor(sample.points[0].h)
    prepare(c,y,y+1,null,tick)
   }else prepare(c,Math.floor(a.by),Math.ceil(b.by)+1,source.active,tick)
   const table=rows[c.row],span=b.by-a.by
   let deepest=null
   const points=reuse?sample.points:source.points,start=a.by
   const box=source.box
   // The forefoot is a rigid frame between toe updates. In the room
   // only the vertical component of its motion can reach the floor.
   // Reject points strictly inside the open interval between the floor
   // and the underside of the bed. The final pass still visits every
   // cell so the pressure and the toe loads always use current gaps.
   const floorPass=!final&&!reuse&&limit===Infinity&&!shoe&&start===518&&e.roll!=null&&za< -120&&zb< -120
   const sweep=floorPass?(foot.sweep??={tick:-1,points:[]}):null
   const reference=sweep&&table[sweep.row]
   const reuseSweep=sweep&&sweep.tick===tick&&reference&&Math.max(Math.abs(za-sweep.za),Math.abs(zb-sweep.zb))+
    sweep.radius*(Math.abs(reference.pitch-sweep.pitch)+Math.abs(reference.twist-sweep.twist))<2.24
   const candidates=reuseSweep?sweep.points:points
   let build=sweep&&!reuseSweep
   if(build){
    sweep.points.length=0;sweep.radius=0;sweep.tick=-1
    sweep.row=-1;sweep.za=za;sweep.zb=zb
   }
   const count=!reuseSweep&&!reuse&&box.first>=0&&start<=box.lo&&limit===Infinity&&toesClear(table,id,foot,box)?box.first:candidates.length
   if(build&&count<candidates.length)build=false
   // After toesClear() removes the forefoot, packing the remaining
   // small heel set can cost more than solving it in place.
   const batch=pool.ops&&source.batch&&count>=224&&candidates===source.points&&limit===Infinity&&
    !shoe&&!sweep&&start===518&&!rig[id].mark&&!rig[id].limits&&source.hi<=Math.ceil(b.by)+1
   if(batch){
    const j=soleBatch(id,table,foot,source,count,softness,onLegFloor(c))
    if(j>=0){deepest=points[j];k=clamp((deepest.h-a.by)/span,0,1);depth=selection[0]}
   }
   for(let i=0;!batch&&i<count;i++){
    const p=candidates[i]
    if(p.h<start||p.h>limit)continue
    deform(point,p.index,id,p.h,table,full)
    const {x,y,z}=point
    if(build){
     // Beyond the ankle fillet pitch and twist are constant and the
     // straight row has no changing volume term. Pressure, toe curl
     // and grip are fixed until the next digit step. Yaw is horizontal.
     if(p.h>=536&&p.h<=b.by&&z>wardFloorZ+3&&z< -94){
      const h=Math.floor(p.h),r=table[h],v=table[h+1]
      if(sweep.row<0){sweep.row=h;sweep.pitch=r.pitch;sweep.twist=r.twist}
      if(r.pitch!==sweep.pitch||r.twist!==sweep.twist||r.vol!==1||
         v.pitch!==r.pitch||v.twist!==r.twist||v.vol!==1){build=false}
      else{
       const u=p.h-h
       const dx=x-lerp(r.x,v.x,u),dy=y-lerp(r.y,v.y,u),dz=z-lerp(r.z,v.z,u)
       sweep.radius=Math.max(sweep.radius,dx*dx+dy*dy+dz*dz)
      }
     }else sweep.points.push(p)
    }
    if(z> -26)continue
    const floor=belowBed(x,y,z)
    if(floor&&!onLegFloor(c))continue
    const gap=z-(floor?wardFloorZ:footBed(x,y))
    if(gap>=gaps[p.cell])continue
    gaps[p.cell]=gap
    const force=-gap-(floor?.065:softness*(p.cell<2?.67:p.cell<4?.48:p.cell<7?.27:.25))
    if(force>depth){k=clamp((p.h-a.by)/span,0,1);depth=force;deepest=p}
   }
   if(build&&sweep.row>=0){sweep.radius=Math.sqrt(sweep.radius)+.01;sweep.tick=tick}
   if(!reuse){
    sample.points.length=0
    if(deepest&&deepest.cell<2&&gaps[2]>.6&&gaps[3]>.6&&!growing[id]){
     sample.points.push(deepest)
     sample.tick=tick;sample.roll=e.roll
     sample.ax=a.x;sample.ay=a.y;sample.bx=b.x;sample.by=b.y;sample.za=za;sample.zb=zb
    }
   }
  }
  foot.depth=depth;foot.k=k
  return foot
 }
 const surface={x:X,y:Y,W,H,grid:depth}
 // One scratch area for the changing topology and all projection views.
 // Bound its capacity rather than retaining a new map on every turn.
 // Project large charts in triangle-aligned chunks. Keep the same two
 // depth maps across chunks so front/back extrema and ties are identical.
 const facets=pool.ops&&pool.transfer
 const front=pool.ops&&pool.take(Float32Array,460*460)
 const backMap=pool.ops&&pool.take(Float32Array,460*460)
 let tick=0,frontChart=null,peaksChart=null
 // The envelope is rebuilt after physics, outside a raster or contact
 // call. Let it borrow this map for that synchronous operation. A later
 // query must reload its own grid before reading the shared storage.
 if(front)pool.borrowProjection=()=>{frontChart=null;return front}
 function raster(tri,minY,plane=surface,position=pos){
  const {W,H,x:X,y:Y,grid:depth}=plane
  const low=plane===surface?0:empty,factor=plane.scale||1
  const offset=plane.zOffset||0,bottom=plane.bottom
  const ops=pool.ops
  // Both maps share work space with the contact solver. A raster may
  // replace the work space or change the contents of the same chart.
  if(plane!==surface)frontChart=null
  peaksChart=null
  if(ops&&position.buffer===ops.memory.buffer&&W*H<=front.length){
   const map=plane===surface?depth:front
   if(map!==depth)map.fill(empty,0,W*H)
   if(bottom)backMap.fill(Infinity,0,W*H)
   let peak=empty
   for(let i=0;i<tri.length;i+=facets.length){
    const batch=tri.length<=facets.length?tri:tri.subarray(i,i+facets.length)
    facets.set(batch)
    peak=Math.max(peak,ops.raster(facets.byteOffset,batch.length,position.byteOffset,position.length,
     map.byteOffset,bottom?backMap.byteOffset:0,W,H,minY,low,factor,offset,X,Y,plane.clip?.byteOffset||0))
   }
   if(map!==depth){depth.set(map.subarray(0,W*H));frontChart=plane}
   if(bottom)bottom.set(backMap.subarray(0,W*H))
   return peak
  }
  // Only the scalar path writes the destination grids directly. The
  // native path above fills its scratch maps and overwrites every cell.
  // Do not clear a second copy of a turning body, hand or head map.
  if(plane!==surface)depth.fill(empty,0,W*H)
  if(bottom)bottom.fill(Infinity,0,W*H)
  let peak=empty
  for(let f=0;f<tri.length;f+=3){
   const a=tri[f],b=tri[f+1],c=tri[f+2]
   const z=position[a+2]+offset,za=position[b+2]+offset,zb=position[c+2]+offset
   if(z<low&&za<low&&zb<low)continue
   const x=position[a]*factor-X,y=position[a+1]*factor-Y
   const ax=position[b]*factor-X,ay=position[b+1]*factor-Y,bx=position[c]*factor-X,by=position[c+1]*factor-Y
   // Clip the continuous maximum before truncating it. This handles
   // negative coordinates on the last row outside a projected tile.
   const xa=Math.max(0,Math.ceil(Math.min(x,ax,bx))),right=Math.min(W-1,Math.max(x,ax,bx))
   if(xa>right)continue
   const ya=Math.max(minY,Math.ceil(Math.min(y,ay,by))),bottomY=Math.min(H-1,Math.max(y,ay,by))
   if(ya>bottomY)continue
   const xb=right|0,yb=bottomY|0
   const dx=ax-x,dy=ay-y,ex=bx-x,ey=by-y,det=dx*ey-dy*ex
   if(Math.abs(det)<1e-8)continue
   const du=ey/det,dv=-dy/det
   peak=Math.max(peak,z,za,zb)
   for(let j=ya;j<=yb;j++){
    let u=(xa-x)*du-(j-y)*ex/det,v=(xa-x)*dv+(j-y)*dx/det
    const last=j*W+xb
    for(let k=j*W+xa;k<=last;k++,u+=du,v+=dv){
     if(u<-.00001||v<-.00001||u+v>1.00001)continue
     const value=z+u*(za-z)+v*(zb-z)
     if(value>depth[k])depth[k]=value
     if(bottom&&value<bottom[k])bottom[k]=value
    }
   }
  }
  return peak
 }
 // Four-unit bins, expanded by one bin on every side. An early rejection
 // must include all four corners of the subsequent bilinear sample, even
 // at a silhouette, a cuff, or a narrow fold in the skirt.
 function envelope(l,minY=0){
  const w=(l.W+3)>>2,h=(l.H+3)>>2
  if(!l.bins||l.bins.length<w*h){
   l.bins=new Float32Array(w*h);l.peaks=new Float32Array(w*h)
  }
  const bins=l.bins,top=l.peaks
  // Each maximum consumes four neighbouring columns at once. An
  // updated hem only touches the lower bins and the bordering row
  // of the one-bin dilation. Retain the upper garment exactly.
  const grid=l.grid,W=l.W,H=l.H,start=minY>>2,end=W&~3
  bins.fill(empty,start*w)
  for(let j=4*start;j<H;j++){
   let b=(j>>2)*w,k=j*W
   for(let i=0;i<end;i+=4,k+=4,b++){
    bins[b]=Math.max(bins[b],grid[k],grid[k+1],grid[k+2],grid[k+3])
   }
   for(let i=end;i<W;i++,k++)bins[b]=Math.max(bins[b],grid[k])
  }
  // An unbuilt tile is unknown, never free space. Dilate that fact
  // with the same border as an occupied bin in the sweep below.
  if(l===skull&&l.clip?.[4]){
   for(let y=0;y<h;y++){
    const row=l.tiles[Math.min(29,y>>1)]
    for(let x=0;x<w;x++)if(!(row&(1<<Math.min(29,x>>1))))bins[y*w+x]=Infinity
   }
  }
  for(let y=Math.max(0,start-1);y<h;y++){
   const i=y*w,u=y?i-w:i,v=y+1<h?i+w:i
   let left=empty,z=Math.max(bins[i],bins[u],bins[v])
   for(let j=1;j<w;j++){
    const right=Math.max(bins[i+j],bins[u+j],bins[v+j])
    top[i+j-1]=Math.max(left,z,right)
    left=z;z=right
   }
   top[i+w-1]=Math.max(left,z)
  }
  l.stride=w
  // Only the flat map uses a per-envelope revision. A projected
  // map's version identifies the source topology. Incrementing it here
  // invalidated the map on the very first arm query of every frame.
  if(l===surface){
   l.version=(l.version||0)+1
   // Below row 249 swivel[] is zero. The last nonempty bin bounds
   // every possible lower bilinear query, including the side of a fold.
   let j=w*h-1
   while(j>=0&&bins[j]<=empty)j--
   l.hemY=Math.max(249,Y+4*(1+Math.floor(j/w)))
  }
 }
 function ceilingAt(l,x,y){
  if(l===surface&&Math.abs(turn)>.00001){
   const row=Math.min(H-1,Math.max(0,Math.floor(y-Y))),w=swivel[row]
   const dx=x-314,dy=y-230
   x+=w*((cs-1)*dx+sn*dy);y+=w*((cs-1)*dy-sn*dx)
  }
  x-=l.x;y-=l.y
  // A blank cell has no surface even if the whole figure is far
  // below the mattress. Do not turn a local sentinel into world Z.
  if(x< -3||x>l.W+2||y< -3||y>l.H+2)return -Infinity
  const z=l.peaks[(Math.min(l.H-1,Math.max(y,0))>>2)*l.stride+(Math.min(l.W-1,Math.max(x,0))>>2)]
  if(z<=empty)return -Infinity
  return z-(l.zOffset||0)+(l===surface&&breath>0?breath*(1+.026*Math.max(0,z)):0)
 }
 const waist=203-Y
 let lining=null,yoke=null
 // On a flat carrier only the anterior panel needs a new contact map.
 // Keep the undeformed garment coordinates and the last displaced
 // control net. Repeated contact checks must not accumulate offsets.
 let chestHome,chestFaces,chestTick=-1,chestSize,chestHigh=0
 const padRows=trunkPadding.left.d.length
 const chestLast=new Float32Array(2*9*3),padLast=new Float32Array(2*padRows)
 function indexChest(fit){
  const faces=[]
  for(let i=0;i<upper.length;i+=3){
   const a=upper[i],b=upper[i+1],c=upper[i+2]
   if(Math.min(pos[a+1],pos[b+1],pos[c+1])>190||Math.max(pos[a+1],pos[b+1],pos[c+1])<105)continue
   if(Math.max(pos[a+2],pos[b+2],pos[c+2])<0)continue
   faces.push(a,b,c)
  }
  // Retain every material point the anterior field can touch, including
  // vertices hidden by a seam or omitted from the current index buffer.
  const first=fit.blouse?0:pattern.base,end=fit.blouse?pattern.base:pattern.end
  const home=[]
  for(let i=first;i<end;i++){
   if(region[i]!==3)continue
   const k=i*3,y=fit.blouse?bind[k+1]:rest[k+1]
   if(y>119&&y<174&&rest[k+2]>3)home.push(k,pos[k],pos[k+1],pos[k+2])
  }
  chestFaces=Uint32Array.from(faces)
  chestHome=Float32Array.from(home)
  chestSize=null
 }
 function refreshChest(fit,initial){
  bodyTissue.resize()
  const size=cupSize(),patches=bodyTissue.patches
  let change=initial||chestSize!==size
  if(!change&&tick-chestTick<3)return
  if(!change)for(let i=0;i<=Math.ceil(.57*(padRows-1));i++){
   if(Math.abs(trunkPadding.left.d[i]-padLast[i])>.26||
     Math.abs(trunkPadding.right.d[i]-padLast[padRows+i])>.26){change=true;break}
  }
  if(!change)for(let side=0,k=0;side<2&&!change;side++){
   for(let i=9;i<18;i++){
    const p=patches[side].nodes[i].disp
    if(Math.abs(chestLast[k++]-p.x)>.29||Math.abs(chestLast[k++]-p.y)>.29||
      Math.abs(chestLast[k++]-p.z)>.23){change=true;break}
   }
  }
  if(!change)return
  chestTick=tick;chestSize=size
  for(let side=0,k=0;side<2;side++)for(let i=9;i<18;i++){
   const p=patches[side].nodes[i].disp
   chestLast[k++]=p.x;chestLast[k++]=p.y;chestLast[k++]=p.z
  }
  padLast.set(trunkPadding.left.d);padLast.set(trunkPadding.right.d,padRows)
  contactFront(pos,chestHome,fit)
  if(initial)return
  depth.fill(empty,(110-Y)*W,(184-Y)*W)
  chestHigh=raster(chestFaces,110-Y)
  high=Math.max(high,chestHigh)
  envelope(surface)
 }
 function bindOutfit(){
  current=s.outfit
  const fit=dressFit(current)
  currentPattern=patternTag(fit)
  full=fit.skirt
  connect(fit.native)
  yoke=gradedYoke(fit,bind,rest,region,pattern.base)
  body.length=0;upper=[];lower=[]
  depth.fill(empty);lastLegs=null;high=0
  for(let j=0;j<H;j++){
   const y=Y+j
   const orig=fit.hybrid?fit.blouse?ease(221,198,y):ease(165,188,y):+full
   const roll=ease(228,110,y)
   levels[j]=lerp(ease(232,112,y),roll,orig)
   swivel[j]=lerp(ease(249,214,y),roll,orig)
  }
  const first=full||fit.hybrid?0:pattern.base,end=fit.native?pattern.base:pattern.end
  for(let i=first;i<end;i++){
   if(region[i]!==3)continue
   const k=i*3,y=bind[k+1]
   if(i<pattern.base){
    pos[k]=314+.964*rest[k];pos[k+1]=y;pos[k+2]=.94*rest[k+2]+3+2*ease(228,110,y)
    if(y>205)body.push(k)
   }else{
    pos[k]=bind[k];pos[k+1]=y;pos[k+2]=bind[k+2]
   }
  }
  for(const F of pattern.join?[pattern.join.index]:full?[tris,patches]:[pattern.index]){
   for(let j=0;j<F.length;j+=3){
    const a=F[j],b=F[j+1],c=F[j+2]
    if(region[a]!==3||region[b]!==3||region[c]!==3)continue
    if(!full||Math.min(bind[3*a+1],bind[3*b+1],bind[3*c+1])<=205)upper.push(3*a,3*b,3*c)
    if(full&&Math.max(bind[3*a+1],bind[3*b+1],bind[3*c+1])>=203)lower.push(3*a,3*b,3*c)
   }
  }
  if(full){
   lining??=new Float32Array(body.length*3)
   if(lining.length<body.length*3)lining=new Float32Array(body.length*3)
   for(let i=0;i<body.length;i++){
    const k=body[i],j=i*3
    lining[j]=pos[k];lining[j+1]=pos[k+1];lining[j+2]=pos[k+2]
   }
  }
  if(yoke)placeYoke(yoke,pos,null,1,0,187,bind)
  // Keep the hot raster loop monomorphic across flat and rotated charts.
  upper=Uint32Array.from(upper);lower=Uint32Array.from(lower)
  indexChest(fit);refreshChest(fit,true)
  high=chestHigh=raster(upper,0);envelope(surface)
 }
 function hem(){
  const a=hipMotion(5),b=hipMotion(6)
  if(lastLegs){
   const u=lastLegs[0],v=lastLegs[1]
   if(Math.max(Math.abs(a.x-u.x),Math.abs(a.y-u.y),Math.abs(a.z-u.z),
     Math.abs(b.x-v.x),Math.abs(b.y-v.y),Math.abs(b.z-v.z))<.62)return
  }
  // The projected cloth starts from exactly the same Float32
  // reference every time, including at the waistband and seams.
  for(let i=0;i<body.length;i++){
   const k=body[i],j=i*3
   pos[k]=lining[j];pos[k+1]=lining[j+1];pos[k+2]=lining[j+2]
  }
  if(Math.abs(a.x)+Math.abs(a.z)+Math.abs(b.x)+Math.abs(b.z)>1){
   skirt.prepare(a,b);skirt.project(pos)
  }
  if(yoke)placeYoke(yoke,pos,null,1,0,205,bind)
  if(dressFit(current).outerBottom==='indigo')shortPleats(pos,body,bind,rest,false)
  lastLegs=[a,b]
  depth.fill(empty,W*waist)
  high=Math.max(43,chestHigh,raster(lower,waist));envelope(surface,waist)
 }
 function begin(){
  flush()
  tick++
  if(current!==s.outfit||currentPattern!==patternTag(dressFit(s.outfit)))bindOutfit()
  else if(!projected(trunk.upper))refreshChest(dressFit(current),false)
  turn=Math.atan2(spine.neck.x-314,230-spine.neck.y)
  sn=Math.sin(turn);cs=Math.cos(turn);breath=faceState.breath||0
  // A lifted, intact body already has a world-space raster of the
  // actual skirt. at() uses it exclusively until the frame changes.
  // Do not also drape and rasterize the flat-bed skirt every substep.
  if(full&&!trunk.parts.length&&(usesProjection(trunk.upper)||turned(trunk.upper))){
   lastLegs=null
   return
  }
  const hips=pelvisShift()
  if(full&&(!lastLegs||simulation.chains.some(c=>(c.id<3||c.free)&&
    c.nodes.some(n=>n.y-hips.y>153&&nodeHeight(c.id,n)-hips.z>-6&&Math.abs(n.x-314-hips.x)<132))))hem()
 }
 // Invert the torso rotation around the waist in the same coordinates
 // as the clothing. Only the breast panel follows the breathing cycle.
 // At an oblique angle the old front map becomes multi-valued.
 // Rasterize the actual visible skin and rims in the new projection,
 // retaining only a piece-local height map for subsequent contacts.
 let turnedVersion=-1,turnFaces=[]
 function capture(geo,sections,source){
  flush()
  const G=source?.triangles||geo.index.array,P=geo.attributes.position.array,r=sections.regionAt
  const version=source?.torsoVersion??source?.version??geo.index.version
  if(turnedVersion!==version){
   const faces=trunk.bands.map(()=>[])
   const count=source?G.length:geo.drawRange.count
   for(let j=0;j<count;j+=3){
    const a=G[j],b=G[j+1],c=G[j+2]
    if(r[a]!==3||r[b]!==3||r[c]!==3)continue
    const index=trunk.bands.indexOf(bodyShift(geo.attributes.bindPoint.array[3*a+1]))
    faces[index].push(3*a,3*b,3*c)
   }
   // Reproject each shared vertex only once for the bounds, while the
   // raster retains every triangle and its original traversal order.
   const seen=new Uint8Array(r.length)
   turnFaces=faces.map(list=>{
    const vertices=[]
    for(const k of list)if(!seen[k/3]){vertices.push(k);seen[k/3]=1}
    seen.fill(0)
    return {tri:new Uint32Array(list),vertices:new Uint32Array(vertices),last:new Float32Array(3*vertices.length)}
   })
   turnedVersion=version
  }
  for(let j=0;j<trunk.bands.length;j++){
   const d=trunk.bands[j]
   if(d.gone||!projected(d))continue
   const f=d.frame,{tri:t,vertices,last}=turnFaces[j]
   let grid=f.surface
   if(!grid)grid=f.surface={q:new THREE.Quaternion(),tick:-100}
   const arc=spineCurve(d)
   let sameBend=arc?grid.arc===arc&&Math.abs(arc.angle-grid.angle)<.025&&
    Math.abs(arc.counter-grid.counter)<.025&&Math.abs(arc.pivot-grid.pivot)<1.5&&Math.abs(arc.lift-grid.arcLift)<.9:!grid.arc
   // Compare with the last raster, not the last tick. A lateral bend
   // need not change either of the gravity-mode angles.
   if(sameBend&&arc)for(let i=0,k=0;i<=126;i+=21){
    const r=arc.rows[i],a=grid.spine
    if(!a||Math.abs(r.x-a[k++])>.36||Math.abs(r.v-a[k++])>.36||Math.abs(r.z-a[k++])>.36||
       Math.abs(r.tx-a[k++])>.009||Math.abs(r.tz-a[k++])>.009){sameBend=false;break}
   }
   const stable=sameBend&&grid.version===turnedVersion&&grid.cup===s.cup&&Math.abs(grid.q.dot(f.q))>.999998
   if(stable&&tick-grid.tick<6)continue
   // Compare against the last raster, not the previous frame, so a
   // slow bend still accumulates. Check every contributing vertex,
   // including the cloth, in coordinates relative to this carrier.
   if(stable&&grid.last===last){
    const dx=d.x-grid.dx,dy=d.y-grid.dy,dz=d.z+grid.zOffset-160
    let i=0
    for(;i<vertices.length;i++){
     const k=vertices[i],a=3*i
     if(Math.abs(P[k]-last[a]-dx)>.12||Math.abs(P[k+1]-last[a+1]-dy)>.12||
        Math.abs(P[k+2]-last[a+2]-dz)>.12)break
    }
    if(i===vertices.length)continue
   }
   let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity,bottom=Infinity
   for(let i=0;i<vertices.length;i++){
    const k=vertices[i]
    last[3*i]=P[k];last[3*i+1]=P[k+1];last[3*i+2]=P[k+2]
    x0=Math.min(x0,P[k]);x1=Math.max(x1,P[k])
    y0=Math.min(y0,P[k+1]);y1=Math.max(y1,P[k+1]);bottom=Math.min(bottom,P[k+2])
   }
   if(!t.length||!Number.isFinite(x0+y0))continue
   grid.x=Math.floor(x0)-2;grid.y=Math.floor(y0)-2
   grid.W=Math.min(460,Math.ceil(x1)-grid.x+3);grid.H=Math.min(460,Math.ceil(y1)-grid.y+3)
   const length=grid.W*grid.H
   if(!grid.grid||grid.grid.length<length)grid.grid=new Float32Array(Math.ceil(length/2048)*2048)
   if(!grid.bottom||grid.bottom.length<length)grid.bottom=new Float32Array(grid.grid.length)
   grid.zOffset=160-d.z
   grid.low=bottom-d.z
   // The turned support field feeds the next physics tick. Start it
   // before drawing the room; no live vertex buffer is transferred.
   // Always handle edits, separate bands and interaction synchronously.
   let queued=false
   if(pool.ops&&simulation.webLoad&&simulation.webBudget&&trunk.bands.length===1&&
      !dialog.open&&!sections.pieces.length&&!simulation.props?.moving&&
      !simulation.bonds?.mask&&!simulation.field?.loaded&&typeof makeContactProjector==='function'){
    projector??=makeContactProjector()
    queued=projector.submit(turnFaces[j],grid,r.length,()=>{grid.top=raster(t,0,grid,P)-160})
    if(queued)frontChart=peaksChart=null
   }
   if(!queued)grid.top=raster(t,0,grid,P)-160
   grid.stride=0
   grid.dx=d.x;grid.dy=d.y;grid.q.copy(f.q)
   grid.tick=tick;grid.version=turnedVersion;grid.last=last;grid.cup=s.cup
   grid.arc=arc
   if(arc){
    grid.angle=arc.angle;grid.counter=arc.counter;grid.pivot=arc.pivot;grid.arcLift=arc.lift
    const a=grid.spine??=new Float64Array(7*5)
    for(let i=0,k=0;i<=126;i+=21){
     const r=arc.rows[i]
     a[k++]=r.x;a[k++]=r.v;a[k++]=r.z;a[k++]=r.tx;a[k++]=r.tz
    }
   }
  }
 }
 // Empty is the sentinel in the local grids only. World-space heights
 // can legitimately be far below it when a carrier is on the floor.
 function projected(d){return articulated(d)||d.z< -3}
 function usesProjection(d){
  flush()
  const f=d.frame,grid=f.surface
  return projected(d)&&grid?.grid&&grid.version===turnedVersion&&Math.abs(grid.q.dot(f.q))>.998
 }
 function at(x,y,from=Infinity){
  if(interior.stats.body&&Number.isFinite(from)){
   const h=interior.height(x,y,from,0,false)
   if(h!=null)return h
  }
  const d=trunk.upper
  if(d.gone&&!trunk.parts.length)return -Infinity
  if(!trunk.parts.length&&!projected(d)){
   if(from<d.z)return -Infinity
   return materialHeight(x,y,d)
  }
  let top=-Infinity
  for(let i=0;i<trunk.bands.length;i++){
   const d=trunk.bands[i],f=d.frame,grid=f.surface
   if(d.gone)continue
   if(usesProjection(d)){
    if(from<d.z+grid.low||d.z+grid.top<top)continue
    const level=layerAt(grid,x-d.x+grid.dx,y-d.y+grid.dy)
    if(level<=empty)continue
    const h=level-160+d.z
    // Use the upper surface only for points arriving from above.
    // The capsule pass still handles the sides and the underside.
    if(from>=Math.min(d.z,h-17))top=Math.max(top,h)
   }else if(!turned(d)&&from>=d.z&&y-d.y>=f.lo&&y-d.y<=f.hi+(d===pelvisShift()&&full?87:0)){
    top=Math.max(top,materialHeight(x,y,d))
   }
  }
  return top
 }
 // The underside of an overhang is not a contact at the room floor.
 // Resolve a squeeze sideways only when a downwards correction would
 // actually take a sample through the floor.
 function underside(x,y,z,r){
  flush()
  let low=Infinity
  for(let i=0;i<trunk.bands.length;i++){
   const d=trunk.bands[i],grid=d.frame.surface
   if(d.gone||!projected(d)||!grid?.bottom||grid.version!==turnedVersion||
    d.z+grid.low>=z+r||z>=d.z||Math.abs(grid.q.dot(d.frame.q))<.998)continue
   const u=Math.round(x-d.x+grid.dx-grid.x),v=Math.round(y-d.y+grid.dy-grid.y)
   if(u<0||u>=grid.W||v<0||v>=grid.H)continue
   low=Math.min(low,grid.bottom[u+v*grid.W]-160+d.z)
  }
  return low
 }
 function materialHeight(x,y,shift){
  x-=shift.x;y-=shift.y
  const lift=shift.z
  if(y<Y-10||y>=Y+H-1||x<X-10||x>X+W+10)return -Infinity
  const row=Math.max(0,Math.floor(y-Y)),w=swivel[row]
  if(w&&Math.abs(turn)>.00001){
   const dx=x-314,dy=y-230
   x+=w*((cs-1)*dx+sn*dy);y+=w*((cs-1)*dy-sn*dx)
  }
  x-=X;y-=Y
  if(x<0||x>=W-1||y<0||y>=H-1)return -Infinity
  const i=Math.floor(x),j=Math.floor(y),k=j*W+i
  x-=i;y-=j
  const z=layerHeight(depth[k],depth[k+1],depth[k+W],depth[k+W+1],x,y,false,true)
  if(z<=empty)return -Infinity
  return z+lift+breath*levels[j]*(full?.89+.0255*z:.95+.021*z)
 }
 // Support of a round finger pad. The side samples catch steep folds
 // without widening flat fabric or filling the valley next to a fold.
 function pad(x,y,z,r){
  if(interior.stats.body){
   const h=interior.height(x,y,z,r,false)
   if(h!=null)return h
  }
  if(!trunk.parts.length&&!projected(trunk.upper)&&(z<trunk.upper.z||y-trunk.upper.y>Y+H+r||y-trunk.upper.y<Y-r))return -Infinity
  const u=r*.74,h=r*.673
  return Math.max(at(x,y,z)+r,h+Math.max(at(x-u,y,z),at(x+u,y,z),at(x,y-u,z),at(x,y+u,z)))
 }
 // Cache the index ranges for each arm segment. Rasterize only when
 // another arm crosses a placed arm or hand, and at most once per
 // physics tick. A rotating hand and its silhouette stay in agreement.
 const point={},planes=[null,[],[]]
 function loadPlane(id,i){
  // An extra short segment at a cut has no matching intact chart.
  const {tri,verts}=i>=0&&i<3?charts[(id===1?2:5)+i]:{tri:new Uint32Array(0),verts:new Uint32Array(0)}
  const size=i<2?186:135
  let lo=320,hi=0
  for(const k of verts){
   const y=k>=hands.start&&hands.metadata[(k-hands.start)*7]>=0?283:Math.floor(bind[k*3+1])
   lo=Math.min(lo,y);hi=Math.max(hi,y+1)
  }
  return {tri,lo,hi,verts,W:size,H:size,grid:new Float32Array(size*size),x:0,y:0}
 }
 function layer(g){
  const {i,e,c}=g,id=c.id
  const l=planes[id][i]??=loadPlane(id,i)
  if(l.time===tick&&l.e===e)return l
  l.time=tick;l.e=e
  l.x=Math.floor(e.a.x-l.W*.5);l.y=Math.floor(e.a.y-l.H*.5)
  prepare(c,l.lo,l.hi,null,tick)
  const table=rows[c.row]
  if(e.tracks)hands.sampleStart(e)
  for(const a of l.verts){
   const k=a*3
   if(a>=hands.start)hands.sample(a-hands.start,e)
   deform(point,a,id,bind[k+1],table,full)
   pos[k]=point.x;pos[k+1]=point.y;pos[k+2]=point.z
  }
  l.zOffset=160-nodeHeight(id,e.a)
  l.high=raster(l.tri,0,l)-l.zOffset;envelope(l)
  return l
 }
 function layerAt(l,x,y,tip=false){
  const factor=l.scale||1
  x=x*factor-l.x;y=y*factor-l.y
  if(x<0||x>=l.W-1||y<0||y>=l.H-1)return empty
  const i=Math.floor(x),j=Math.floor(y),k=j*l.W+i,t=l.grid
  x-=i;y-=j
  const a=t[k],b=t[k+1],c=t[k+l.W],d=t[k+l.W+1]
  return layerHeight(a,b,c,d,x,y,l===skull,tip)
 }
 function layerHeight(a,b,c,d,x,y,hair,tip){
  const z=lerp(lerp(a,b,x),lerp(c,d,x),y)
  // A fringe cell can include blank pixels. Interpolating with the
  // sentinel height created a vertical step under the wrist. Extend a
  // rounded edge only within the mixed cell, keeping the gaps open.
  if(hair&&(a===empty||b===empty||c===empty||d===empty)){
   const high=Math.max(a,b,c,d)
   if(high<=empty)return empty
   const rim=high-2.4
   return lerp(lerp(a===empty?rim:a,b===empty?rim:b,x),lerp(c===empty?rim:c,d===empty?rim:d,x),y)
  }
  if(!tip)return z
  // A raised lock, necktie or folded edge can end inside one cell.
  // Reconstruct the upper layer where the pad still covers it. Use
  // a shorter ramp for fabric and preserve the regular interpolation
  // for continuous slopes, rounded surfaces and empty cells.
  const lo=Math.min(a,b,c,d),hi=Math.max(a,b,c,d),span=hi-lo
  if(lo<=empty||span<(hair?2.7:5))return z
  const w00=(1-x)*(1-y)*ease(3.6,1.75,hi-a),w10=x*(1-y)*ease(3.6,1.75,hi-b)
  const w01=(1-x)*y*ease(3.6,1.75,hi-c),w11=x*y*ease(3.6,1.75,hi-d)
  const coverage=w00+w10+w01+w11
  if(coverage<=.08)return z
  const upper=(a*w00+b*w10+c*w01+d*w11)/coverage
  const weight=hair?ease(2.7,5,span)*ease(.08,.4,coverage):ease(5,10,span)*ease(.23,.68,coverage)
  return lerp(z,upper,weight)
 }
 // On top of the head, fingertips can settle into the gap beside a
 // lock of hair. Keep the surface in skull-local translation so moving
 // a head does not require another raster pass in every solver iteration.
 let skull
 // Sparse expression edits and a dense hair field share the same local
 // transform. The two raster maps can stage its input immediately before
 // raster() refills them. No extra storage on the fixed Wasm heap.
 function skullProjection(verts,tri){
  const count=verts.length,flow=hair?.offset,ops=pool.ops
  if(!ops||!flow||flow.buffer!==ops.memory.buffer||!sway||!oral||
     9*count>front.length+backMap.length||front.byteOffset+front.byteLength!==backMap.byteOffset)return null
  const table=new Float32Array(9*count),changes=[]
  const input=new Float32Array(front.buffer,front.byteOffset,table.length)
  // Remap the sparse head vertices once. The projected coordinates
  // and four coverage bytes overwrite the consumed staging rows.
  // The second map holds the compact index and the temporary grid.
  const size=241*241
  let packed=null,indices=null
  if(ops.headGrid&&count<=65536&&4*count<=front.length&&size+Math.ceil(tri.length/2)<=backMap.length){
   const keys=new Uint16Array(scan.n)
   for(let j=0;j<count;j++)keys[verts[j]]=j
   packed=new Uint16Array(tri.length)
   for(let j=0;j<tri.length;j++)packed[j]=keys[tri[j]/3]
   indices=new Uint16Array(backMap.buffer,backMap.byteOffset+size*4,tri.length)
  }
  for(let i=0,j=0;i<count;i++,j+=9){
   const id=verts[i],k=id*3
   table[j]=k;table[j+1]=rest[k];table[j+2]=rest[k+1];table[j+3]=rest[k+2]
   table[j+4]=sway[id];table[j+5]=oral[id]
   table[j+6]=face.pull[2*id];table[j+7]=face.pull[2*id+1];table[j+8]=face.relief[id]
   if(face.motion[id])changes.push(j)
  }
  let eyes=face.eyeRevision,mouth=face.mouthRevision
  return (a,b,d,e,h,k,u,st,v,lag,l,expand)=>{
   if(!expand&&(eyes!==face.eyeRevision||mouth!==face.mouthRevision)){
    for(let i=0;i<changes.length;i++){
     const j=changes[i],id=table[j]/3
     table[j+6]=face.pull[2*id];table[j+7]=face.pull[2*id+1];table[j+8]=face.relief[id]
    }
    eyes=face.eyeRevision;mouth=face.mouthRevision
   }
   frontChart=peaksChart=null
   input.set(table)
   ops.projectHead(pos.byteOffset,input.byteOffset,count,flow.byteOffset,flow.length,
    a,b,d,e,h,k,u,st,v,lag,l.jaw,packed?input.byteOffset:0,l.clip?.byteOffset||0)
   if(!packed)return false
   indices.set(packed)
   backMap.fill(empty,0,size)
   l.high=ops.headGrid(indices.byteOffset,indices.length,input.byteOffset,backMap.byteOffset,l.clip?.[4]?l.tiles.byteOffset:0)
   l.grid.set(backMap.subarray(0,size))
   return true
  }
 }
 const padProbe={}
 // Track the actual sample footprint, including the full rectangle of
 // each round item. Two hands can leave a large unused region between
 // them. The rectangle alone would project all the intervening hair.
 const tile=x=>Math.max(0,Math.min(29,(2*x+120)>>3))
 function padTiles(rows,check,p,margin){
  const bits=((1<<(tile(p.x1+margin)+1))-1)&(-1<<tile(p.x0-margin))
  let escape=false
  for(let y=tile(p.y0-margin),end=tile(p.y1+margin);y<=end;y++){
   rows[y]|=bits
   if(check&&(bits&~check[y]))escape=true
  }
  return escape
 }
 function predictTiles(l,pad){
  const {past,tiles}=l
  // Eight world units of movement in each direction, just like the
  // broad window. Inflate horizontally and vertically in two passes.
  tiles.fill(0)
  for(let y=0;y<30;y++)if(past[y]){
   const m=past[y]|(past[y]<<1)|(past[y]>>>1)
   const row=m|(m<<1)|(m>>>1)
   for(let i=Math.max(0,y-2);i<=Math.min(29,y+2);i++)tiles[i]|=row
  }
  if(pad)padTiles(tiles,null,padProbe,12)
  // Derive the clip once per chart instead of updating four extrema
  // on every sample. A set bit always lies wholly inside the clip.
  let first=30,last=0,columns=0,used=0
  for(let y=0;y<30;y++)if(tiles[y]){
   first=Math.min(first,y);last=y
   let bits=tiles[y]&0x3fffffff
   columns|=bits
   while(bits){used++;bits&=bits-1}
  }
  const a=31-Math.clz32(columns&-columns),b=32-Math.clz32(columns)
  const box=l.clip
  box[0]=a*4-60;box[1]=b*4-60
  box[2]=first*4-60;box[3]=(last+1)*4-60
  box[4]=+(!(tick<=l.denseThrough)&&used<.9*(b-a)*(last-first+1))
 }
 function headSurface(f,probe=null){
  if(!skull){
   const {tri,verts}=charts[1]
   // Half-unit spacing resolves the edges of bangs next to the eyes.
   const scale=2,w=120*scale+1
   skull={tri,verts,scale,project:skullProjection(verts,tri),area:pool.ops&&pool.take(Float64Array,20),
    visited:pool.ops&&pool.take(Uint32Array,30),x:-60*scale,y:-60*scale,W:w,H:w,grid:new Float32Array(w*w)}
   if(pool.ops){
    skull.tiles=new Uint32Array(skull.area.buffer,skull.area.byteOffset+40,30)
    skull.past=new Uint32Array(30)
   }
  }
  const l=skull,open=face.open,[left,right]=face.eyes
  // Predict the next window from the actual footprint, in skull
  // coordinates. Neither the previous height nor a winner is reused.
  // The sphere path verifies the entire disk here, the arm kernel
  // checks every bilinear query before committing its contact.
  const track=simulation.webBudget&&pool.ops&&l.visited,pad=probe===padProbe
  let escape=false
  if(track){
   if(l.windowTick!==tick){
    l.predict=l.windowTick===tick-1&&track.some(Boolean)
    if(l.predict)l.past.set(track)
    track.fill(0)
    l.windowTick=tick
   }
   if(pad){
    const {x0,x1,y0,y1}=probe,b=l.clip
    escape=padTiles(track,b?.[4]&&l.tiles,probe,0)||b&&(x0<b[0]||x1>b[1]||y0<b[2]||y1>b[3])
   }
  }
  const current=l.time===tick||l.fibres===hair?.revision&&Math.abs(l.turn-f.turn)+Math.abs(l.tilt-f.tilt)+Math.abs(l.roll-f.roll)+
     .36*Math.abs(l.lag-f.lag)+.05*Math.abs(l.open-open)+.05*Math.abs(l.bite-face.bite)+
     .035*(Math.abs(l.left-left)+Math.abs(l.right-right))<.004
  if(current&&(probe&&!escape||!l.clip))return l
  const stats=simulation.profile,start=stats?.surfaces?performance.now():0
  // Expanding a still-valid chart must keep the exact original basis,
  // expression and jaw. Otherwise two fingers hitting the same cell can
  // see different depths within the angular reuse tolerance.
  // A clipped arm query can also escape its box before tile prediction
  // starts. In that case only the extent changes, not the sampled pose.
  const expand=!!(current&&l.clip&&l.project&&l.fibres===hair?.revision)
  const retry=l.clip&&(l.time===tick||expand)
  if(retry&&!track)l.wholeThrough=tick+8
  // A fast sweep between islands should not cause a full retry on
  // every tick. Keep their continuous envelope during the crossing.
  if(retry&&l.clip[4])l.denseThrough=tick+6
  l.clip=null
  if(probe&&l.area&&!retry&&(track||!(tick<=l.wholeThrough))){
   const box=l.clip=l.area
   box[4]=0
   if(track&&l.predict)predictTiles(l,pad)
   else if(!pad){
    box[0]=probe.x0-f.x-9;box[1]=probe.x1-f.x+9
    box[2]=probe.y0-f.y-9;box[3]=probe.y1-f.y+9
   }else{
    box[0]=probe.x0;box[1]=probe.x1;box[2]=probe.y0;box[3]=probe.y1
   }
   if(pad){
    box[0]=Math.min(box[0],probe.x0-12);box[1]=Math.max(box[1],probe.x1+12)
    box[2]=Math.min(box[2],probe.y0-12);box[3]=Math.max(box[3],probe.y1+12)
   }
  }
  if(!expand){
   l.fibres=hair?.revision;l.time=tick;l.turn=f.turn;l.tilt=f.tilt;l.roll=f.roll;l.lag=f.lag
   l.open=open;l.bite=face.bite;l.left=left;l.right=right;l.jaw=face.jaw||0
   l.c=f.c;l.s=f.s;l.st=f.st;l.ct=f.ct;l.sr=f.sr;l.cr=f.cr
  }
  // Rotate into the skull map without translating every point out
  // to room coordinates and back. Same ZXY basis as placeHeadPoint.
  const {c,s,st,ct,sr,cr,lag}=l
  const a=c*cr-s*st*sr,b=-s*ct,d=c*sr+s*st*cr
  const e=s*cr+c*st*sr,h=c*ct,k=s*sr-c*st*cr
  const u=-ct*sr,v=ct*cr
  const accelerated=pool.ops&&l.project
  const ready=accelerated&&l.project(a,b,d,e,h,k,u,st,v,lag,l,expand)
  if(!accelerated)for(let i=0;i<l.verts.length;i++){
   const id=l.verts[i],j=id*3
   headOffset(point,id,rest[j],rest[j+1],rest[j+2],lag)
   const {x,y,z}=point
   pos[j]=a*x+b*y+d*z;pos[j+1]=e*x+h*y+k*z;pos[j+2]=u*x+st*y+v*z
  }
  if(!ready)l.high=raster(l.tri,0,l)
  if(l.clip)l.high=Infinity
  l.generation=(l.generation||0)+1;l.stride=0
  if(stats?.surfaces){
   stats.surfaces.headGrid+=performance.now()-start
   if(l.clip?.[4])stats.headSparse++
   if(l.clip)stats.headWindows++
   else{stats.headFull++;if(retry)stats.headExpanded++}
  }
  return l
 }
 // Surface for a round, loose item passing the head. The ordinary
 // head spans include hair as one broad capsule. Here the sphere can
 // roll along the actual cheek and the separate locks of the bob.
 function skullPad(x,y,z,r){
  if(interior.stats.head){
   const h=interior.height(x,y,z,r,true)
   if(h!=null)return h
  }
  if(neckJoint.body.gone)return -Infinity
  const f=headPose()
  x-=f.x;y-=f.y
  if(z<f.z-1.8*r||Math.abs(x)>53+r||Math.abs(y)>58+r)return -Infinity
  const clipped=simulation.webBudget&&pool.ops
  if(clipped){
   padProbe.x0=x-r;padProbe.x1=x+r;padProbe.y0=y-r;padProbe.y1=y+r
  }
  const map=headSurface(f,clipped?padProbe:null)
  const h=layerAt(map,x,y,true)
  let top=h>empty?h+r:-Infinity
  // Dilation by a hemisphere, in the raster's local frame. A sparse
  // cross of samples can jump between a raised bang and the socket.
  const {grid,W,H,scale}=map,cx=x*scale-map.x,cy=y*scale-map.y,d=r*scale,inv=1/scale
  const l=Math.max(0,Math.ceil(cx-d)),u=Math.min(W-1,Math.floor(cx+d))
  const a=Math.max(0,Math.ceil(cy-d)),b=Math.min(H-1,Math.floor(cy+d))
  for(let j=a;j<=b;j++){
   const dy=(j-cy)*inv,r2=r*r-dy*dy,row=j*W
   for(let i=l;i<=u;i++){
    const z=grid[row+i]
    if(z<=empty||z+r<=top)continue
    const dx=(i-cx)*inv
    if(dx*dx>r2)continue
    top=Math.max(top,z+Math.sqrt(r2-dx*dx))
   }
  }
  return f.z+top
 }
 // Resolve the fabric between the trunk capsules against the same
 // bearing surface used for the floor. Hair tips are not skull contacts.
 function headRest(g,h,hit){
  const ceiling=contactHeight()
  if(g.z0>ceiling+3||disjoint(g,h))return
  const z=headPose().z
  for(const span of g.spans){
   const {a,r}=span
   if(!r||a.z-r>=ceiling-hit.depth)continue
   const level=at(a.x,a.y,z)
   if(level<=a.z&&level+r-a.z>hit.depth){
    hit.depth=level+r-a.z;hit.k=hit.h=hit.x=hit.y=0;hit.z=1
    hit.a=span;hit.b=h.spans[0];hit.fromSkin=false
   }
  }
 }
 // A sampled contact may fall between two capsules. Route its normal
 // to the actual material phalanx instead of the first span of the
 // hand, which is always the centre of the palm.
 function sensor(e,p){
  const q=e.arch
  if(!q)return null
  const i=p.index
  if(p.digit){
   const k=7*p.at,f=hands.metadata[k],distance=hands.metadata[k+1]
   const lengths=handBones[f][5]
   // The thumb has only two phalanges. Its pad may extend
   // past the end of the distal bone in material coordinates.
   const j=distance<=lengths[0]?1:lengths.length===2||distance<=lengths[0]+lengths[1]?2:3
   return {touch:q.ray[f].touch[j],f,distance}
  }
  if(!q.hand&&i>=feet.start&&i<feet.end){
   const k=(i-feet.start)*6
   if(feet.field[k+1]>.08){
    const f=Math.round(feet.field[k]),base=footBones[e.id][f][0]
    const distance=(feet.points[k/2+1]-base[1])*soleC+(feet.points[k/2+2]-base[2])*soleD
    const joint=feet.joints[4*(i-feet.start)]%3
    return {touch:q.ray[f].touch[1+joint],f,distance}
   }
  }
  const u=side(e.id)*local[3*i],w=local[3*i+2]
  const f=q.hand&&u< -5&&w< -2?4:Math.round(articulation.weights(q,u))
  return {touch:q.ray[f].touch[0],f,distance:0}
 }
 // Retain the barycentric material handle for the normal drag tool.
 // A pick spanning a web may press two adjacent rays at once. Reuse
 // the same sensor map as surface support for both hands and feet.
 function gripSensors(e,anchor){
  if(!e?.arch||!anchor)return null
  const contacts=[]
  for(let j=0;j<3;j++){
   const index=anchor[j],weight=anchor[j+3]
   if(!(weight>0)||region[index]!==e.id)continue
   const at=index-hands.start
   const p=sensor(e,{index,at,digit:at>=0&&at<hands.count&&hands.metadata[7*at]>=0})
   if(!p)continue
   const existing=contacts.find(v=>v.touch===p.touch)
   if(existing)existing.weight+=weight
   else contacts.push({touch:p.touch,weight})
  }
  return contacts.length?contacts:null
 }
 // Contact groups are transient. Only a change of sleeve alters the
 // local forearm coordinates on the underlying scan.
 const armSamples=pool.ops&&[null,packArm(1),packArm(2)]
 const armStyles=['','','']
 function packArm(id,data=pool.take(Float64Array,8*samples[id].length)){
  const {slot,field}=nativeRows
  let j=0
  for(const p of samples[id]){
   const k=3*p.index,f=slot[p.index]-1
   p.ordinal=j/8
   const mid=hands.contour.get(p.index)
   data[j++]=p.h;data[j++]=mid?mid.x:local[k];data[j++]=mid?mid.z:local[k+2]
   data[j++]=3*p.at;data[j++]=+p.digit
   data[j++]=f<0?0:12*field[f];data[j++]=f<0?0:field[f+1];data[j++]=f<0?0:field[f+2]
  }
  return data
 }
 // The raster pass is complete here. Reuse its transient memory for
 // the sorted candidate list and winning contact, including on re-grip.
 const selection=pool.ops&&new Float64Array(facets.buffer,facets.byteOffset,facets.byteLength/8)
 function contactBatch(c,table,set,cache,plane,projection,za,zb,barrier,ceiling,best,head){
  // Recompute only a verified neighbourhood on repeated sweeps of
  // a fixed skull. The input rows are still the full current link.
  const incoming=cache
  let patch
  if(!cache&&head&&!neckJoint.mark&&simulation.webBudget&&set.points.length>=300){
   const arch=table[set.lo].arch
   patch=cache=set.nearHead??={base:new Float64Array(7*(set.hi-set.lo+1)),
    keys:new Uint32Array(set.points.length),lo:set.lo,hi:set.hi,points:[]}
   patch.reuse=patch.sweep===tick&&patch.generation===plane.generation&&
    patch.x===head.x&&patch.y===head.y&&patch.z===head.z&&
    patch.fingers===set.edge.tracking&&patch.arch===arch?.revision&&
    patch.active===arch?.active&&Math.abs(patch.za-za)<1.4&&Math.abs(patch.zb-zb)<1.4&&
    swept(c,set,patch,1.38)
   if(patch.reuse){
    if(!patch.points.length){
     if(simulation.profile)simulation.profile.prunedPoints+=set.points.length
     return -1
    }
   }else{
    patch.sweep=tick;patch.generation=plane.generation
    patch.x=head.x;patch.y=head.y;patch.z=head.z;patch.za=za;patch.zb=zb
    patch.fingers=set.edge.tracking;patch.arch=arch?.revision;patch.active=arch?.active
    patch.points.length=0;patch.packed=false
    if(!plane.stride)envelope(plane)
   }
  }
  const build=cache&&!cache.reuse,source=!cache||build?set:cache
  const {points,lo,hi}=source
  const {pack,buffer,blouses}=nativeRows
  if(armStyles[c.id]!==blouses.sleeve){
   packArm(c.id,armSamples[c.id])
   armStyles[c.id]=blouses.sleeve
  }
  const count=points.length
  // The entire link fits here even if the next candidate set grows.
  const list=source.list??=new Float64Array(set.points.length*2)
  if(!source.packed){
   for(let i=0,k=0;i<count;i++){
    const m=points[i]
    list[k++]=m.ordinal;list[k++]=m.k
   }
   // Only upload the candidates that survived the broad phase. A sparse
   // palm can use a tenth of the backing list for many consecutive passes.
   source.packed=count*2===list.length?list:list.subarray(0,count*2)
  }
  const offset=build?5+count:5
  selection.set(source.packed,offset)
  const matrix=pack(table,lo,hi,build?null:cache?.rows)
  const chart=projection||plane||surface,d=trunk.upper
  // A projected torso can receive both hands on all solver passes.
  // Keep the map while it is current, not a copy per hand and pass.
  if(chart!==surface&&frontChart!==chart){
   front.set(chart.grid.subarray(0,chart.W*chart.H))
   frontChart=chart
  }
  if(build&&(!head||patch)&&peaksChart!==chart){
   backMap.set(chart.peaks)
   peaksChart=chart
  }
  const stats=simulation.profile
  if(stats){
   stats.batchCalls++;stats.batchPoints+=count
   if(patch)stats.prunedPoints+=set.points.length-count
  }
  const winner=pool.ops.armContact(selection.byteOffset,selection.byteOffset+offset*8,count,armSamples[c.id].byteOffset,
   buffer.byteOffset,hands.placed.byteOffset,matrix,side(c.id),
   chart===surface?depth.byteOffset:front.byteOffset,chart.W,chart.H,chart.x,chart.y,
   head?head.x:projection?d.x-chart.dx:plane?0:d.x,head?head.y:projection?d.y-chart.dy:plane?0:d.y,
   head?head.z:plane?-plane.zOffset:d.z,chart===surface?levels.byteOffset:0,swivel.byteOffset,
   turn,cs,sn,breath,+full,za,zb,barrier,ceiling,best,build?backMap.byteOffset:0,chart.stride,patch?2:cache?.sweep?1:0,
   projection?1:0,projection?chart.zOffset:0,projection?chart.low:0,head?c.resting?2:1:0,chart.clip?.byteOffset||0,
   head&&simulation.webBudget&&chart.visited?chart.visited.byteOffset:0)
  if(winner===-2&&head&&chart.clip){
   headSurface(head)
   return contactBatch(c,table,set,incoming,plane,projection,za,zb,barrier,head.z+chart.high,best,head)
  }
  if(build){
   cache.rad=selection[4]
   for(let i=0;i<selection[3];i++){
    const m=points[selection[i+5]]
    cache.points.push(m)
    if(patch){patch.keys[i]=selection[i+5];continue}
    cache.rows[m.h]=cache.rows[m.h+1]=1
    cache.lo=Math.min(cache.lo,m.h);cache.hi=Math.max(cache.hi,m.h+1)
   }
   if(cache.sweep)remember(set,cache,table)
  }
  return patch&&!build&&winner>=0?patch.keys[winner]:winner
 }
 function probes(g,head=false){
  const fine=head&&!!g.e.tracks
  const key=fine?'tipProbes':'probes'
  if(g[key])return g[key]
  const {a,b,id}=g.e,dist=b.by-a.by
  const points=[]
  let lo=Infinity,hi=0
  for(const p of samples[id]){
   if(!(fine?p.fine:p.regular))continue
   // Probe overlap belongs only to adjacent bones of the same piece.
   // Crossing a cut would sample a row from another fragment's pose.
   if(g.c.after&&p.h>=g.c.end||g.c.before&&p.h<g.c.start)continue
   if(p.h<a.by-.001||p.h>b.by+1.2||p.at>=0&&!g.e.contacts)continue
   const h=p.digit?283:Math.floor(p.h)
   lo=Math.min(lo,h);hi=Math.max(hi,h+1)
   points.push({sensor:sensor(g.e,p),ordinal:p.ordinal,at:p.at,index:p.index,digit:p.digit,by:p.h,h,k:clamp((p.h-a.by)/dist,0,1),stamp:0,x:0,y:0,z:0})
  }
  // A bound for the change of cross-section radius as the hinge
  // fillet rounds out. Squeeze multiplies the width by at most 1.08.
  let radial=0
  for(const m of points)if(!m.digit){
   const k=m.index*3
   radial=Math.max(radial,1.1*Math.abs(local[k])+Math.abs(local[k+2]))
  }
  return g[key]={lo,hi,points,edge:g.e,radial,pairs:new Map(),stamp:0,nodes:new Float64Array(3*g.c.nodes.length)}
 }
 // A palm can land on a sleeve and the chest in the same sweep. Share
 // only its transformed points, never a surface height or contact. Pad
 // displacement, sag and the grasp are fixed inside a solver tick. The
 // fingers advance once mid-step, so their tracking revision also counts.
 function poseStamp(g,set){
  const {c,e}=g,end=c.edges[c.edges.length-1]
  let equal=set.tick===tick&&set.roll===c.roll&&set.twist===end.roll&&set.tracking===e.tracking
  const coords=set.nodes
  for(let k=0,j=0;k<c.nodes.length;k++){
   const n=c.nodes[k],z=nodeHeight(c.id,n)
   if(coords[j]!==n.x||coords[j+1]!==n.y||coords[j+2]!==z){
    coords[j]=n.x;coords[j+1]=n.y;coords[j+2]=z
    equal=false
   }
   j+=3
  }
  if(!equal){
   set.tick=tick;set.roll=c.roll;set.twist=end.roll;set.tracking=e.tracking
   set.stamp++
  }
  return set.stamp
 }
 // The solver changes a chain many times within a fixed step. Test
 // the actual skin-row update against the previous broad phase instead
 // of treating every small roll as a wholly new contact search.
 function swept(c,set,p,limit=2.35){
  // Per row, bound translation + arc length + local bulging.
  // Between rows the parameters interpolate linearly, so the larger
  // endpoint bound also contains every fractional skin sample. The
  // pad pressures are constant within this tick; digit revision,
  // torso projection, and angle discontinuities are guarded separately.
  let i=0
  const table=rows[c.row],base=p.base
  for(let j=set.lo;j<=set.hi;j++,i+=7){
   const r=table[j]
   const x=r.x-base[i],y=r.y-base[i+1],z=r.z-base[i+2]
   const a=Math.abs(r.yaw-base[i+3])+Math.abs(r.pitch-base[i+4])+Math.abs(r.twist-base[i+5])
   const d=Math.sqrt(x*x+y*y+z*z)+p.rad*a+set.radial*Math.abs(r.vol-base[i+6])
   // The existing candidate margin is 2.5, with four-unit bins.
   if(!(d<=limit))return false
   // An interpolated angle took another branch around pi.
   if(j<set.hi){
    const b=table[j+1]
    if(Math.abs(b.yaw-r.yaw)>2.6||Math.abs(b.twist-r.twist)>2.6)return false
   }
  }
  return true
 }
 function remember(set,p,table){
  let i=0,extent=0
  const base=p.base
  for(let j=set.lo;j<=set.hi;j++,i+=7){
   const r=table[j]
   base[i]=r.x;base[i+1]=r.y;base[i+2]=r.z;base[i+3]=r.yaw
   base[i+4]=r.pitch;base[i+5]=r.twist;base[i+6]=r.vol
   if(j<set.hi){
    const b=table[j+1],x=r.x-b.x,y=r.y-b.y,z=r.z-b.z
    extent=Math.max(extent,x*x+y*y+z*z)
    if(Math.abs(b.yaw-r.yaw)>2.6||Math.abs(b.twist-r.twist)>2.6)p.sweep=0
   }
  }
  p.rad=Math.sqrt(p.rad)+Math.sqrt(extent)
 }
 // A solver tick can visit the same palm/torso pair nearly twenty times.
 // Build a conservative set once. Never cache depth, normal or winner:
 // the retained vertices still use the current skin in every iteration.
 function neighbourhood(g,h,set){
  const {e,c}=g
  let p=set.pairs.get(h)
  if(!p){
   p={base:new Float64Array(7*(set.hi-set.lo+1)),sweep:0,nodes:new Float64Array(c.nodes.length*3),points:[],rows:new Uint8Array(581),
    pads:new Float32Array(c.edges.length*(1+2*e.pad.left.d.length)),digits:e.tracks?new Float32Array(5*trackSize*digitStride):null}
   set.pairs.set(h,p)
  }
  // Across ticks only a nearly stationary limb on the same fixed
  // support can share the candidate set. Invalidate on a new grasp,
  // twist, compression, breathing, or any nontrivial finger movement.
  const sameStep=p.tick===tick&&p.x===trunk.upper.x&&p.y===trunk.upper.y&&p.z===trunk.upper.z,end=c.edges[c.edges.length-1]
  // The broad phase already allows a quarter unit of translation.
  // Half a milliradian adds <0.02 units even on a fully extended finger.
  // The final contact still evaluates the exact pose on each iteration.
  let same=(p.roll===c.roll||Math.abs(p.roll-c.roll)<.0005)&&
   (p.twist===end.roll||Math.abs(p.twist-end.roll)<.0005)&&(sameStep||
   !h.e&&h.tag!=='head'&&c.resting&&tick-p.tick<8&&p.surface===surface.version&&p.softness===s.softness&&
   p.x===trunk.upper.x&&p.y===trunk.upper.y&&p.z===trunk.upper.z&&!projected(trunk.upper)&&!p.projected&&
   !grab&&p.rest===c.resting&&Math.abs(p.turn-turn)<.0008&&Math.abs(p.breath-breath)<.07)
  // A free wrist can turn rapidly around a very short remaining
  // link. Small node displacements alone cannot bound the fingertips.
  // Use only the per-row swept-volume proof below, within one tick.
  if(c.free)same=false
  if(same){
   let j=0
   for(const n of c.nodes){
    const x=n.x-p.nodes[j++],y=n.y-p.nodes[j++],z=nodeHeight(c.id,n)-p.nodes[j++]
    if(x*x+y*y+z*z>(sameStep?.24:.068)){same=false;break}
   }
  }
  if(same&&!sameStep&&p.checked!==tick){
   let i=0
   for(const edge of c.edges){
    if(Math.abs((edge.soft||0)-p.pads[i++])>.062)same=false
    for(const row of [edge.pad.left.d,edge.pad.right.d])
     for(let k=0;k<row.length;k++)if(Math.abs(row[k]-p.pads[i++])>.056)same=false
    if(!same)break
   }
   p.checked=tick
  }
  if(same&&p.tracking!==e.tracking){
   if(!p.digits||!e.tracks)same=false
   else{
    let k=0
    check:for(const track of e.tracks)for(let j=0;j<track.length;j+=digitStride){
     for(let m=0;m<digitStride;m++)if(Math.abs(p.digits[k++]-track[j+m])>(m<3?.095:.014)){
      same=false;break check
     }
    }
    if(same)p.tracking=e.tracking
   }
  }
  if(!same&&sameStep&&p.sweep&&p.sweep===tick&&p.fingers===e.tracking){
   // Rebuilding would project the entire link. Try a cheaper proof
   // using the new row poses before touching any material points.
   if(set.prepared!==set.stamp){
    prepare(c,set.lo,set.hi,null,tick)
    set.prepared=set.stamp
   }
   same=swept(c,set,p)
  }
  p.reuse=same
  if(!same){
   p.tick=p.checked=tick;p.tracking=e.tracking;p.roll=c.roll;p.twist=end.roll
   p.x=trunk.upper.x;p.y=trunk.upper.y;p.z=trunk.upper.z;p.projected=projected(trunk.upper)
   p.surface=surface.version;p.breath=breath;p.turn=turn;p.softness=s.softness;p.rest=!grab&&c.resting
   p.rows.fill(0)
   // World-space projected grids stay fixed for this solver tick.
   // Unlike the flat map they need no inverse swivel, even during a
   // full body turn. Reuse only with the same row displacement proof.
   p.sweep=h.tag!=='head'&&(usesProjection(trunk.upper)||
    !projected(trunk.upper)&&Math.abs(turn)<.014)?tick:0
   p.rad=0;p.fingers=e.tracking
   let i=0
   if(p.rest&&!h.e&&h.tag!=='head')for(const edge of c.edges){
    p.pads[i++]=edge.soft||0
    for(const row of [edge.pad.left.d,edge.pad.right.d]){p.pads.set(row,i);i+=row.length}
   }
   if(e.tracks&&p.digits){i=0;for(const track of e.tracks){p.digits.set(track,i);i+=track.length}}
   let j=0
   for(const n of c.nodes){p.nodes[j++]=n.x;p.nodes[j++]=n.y;p.nodes[j++]=nodeHeight(c.id,n)}
   p.lo=Infinity;p.hi=0;p.points.length=0;p.packed=false
  }
  return p
 }
 // A separated carrier may cover a large part of the room in the
 // capsule pass. Restrict the *surface* pass to bands that at() can
 // actually reach. In particular an arm on the bed can be below the
 // upper band and hundreds of units away from the lower band.
 const bandBounds=[]
 function possibleBands(from){
  let count=0
  for(let i=0;i<trunk.bands.length;i++){
   const d=trunk.bands[i],f=d.frame,grid=f.surface
   if(d.gone)continue
   const projectedGrid=usesProjection(d)
   const low=projectedGrid?d.z+grid.low:d.z
   if(from<low||!projectedGrid&&turned(d))continue
   const b=bandBounds[count++]??={}
   b.low=low;b.owner=d;b.index=i;b.projected=projectedGrid
   if(!trunk.parts.length&&!projected(d)){
    b.x0=d.x+X-10;b.x1=d.x+X+W+10
    b.y0=d.y+Y-10;b.y1=d.y+surface.hemY
    b.high=Infinity
   }else if(projectedGrid){
    b.x0=d.x-grid.dx+grid.x-1;b.x1=b.x0+grid.W+1
    b.y0=d.y-grid.dy+grid.y-1;b.y1=b.y0+grid.H+1
    // raster() stores the double-precision peak before Float32 rounding.
    b.high=d.z+grid.top+.01
   }else{
    b.x0=d.x+X-10;b.x1=d.x+X+W+10
    b.y0=d.y+f.lo;b.y1=d.y+f.hi+(d===pelvisShift()&&full?87:0)
    b.high=Infinity
   }
  }
  return count
 }
 // Probes are sorted by material height. Keep that order (including
 // ties) and bound short runs against their actual posed skin rows.
 // A digit is tied to wrist row 283 even beyond the last chain node.
 function runs(set,id){
  const groups=[]
  let r
  for(let i=0;i<set.points.length;i++){
   const m=set.points[i],h=m.h
   if(!r||h<r.lo||h>=r.lo+9){
    r={lo:h,hi:h+1,first:i,end:i,rad:0,placed:0,patch:false,from:m.k,to:m.k}
    groups.push(r)
   }
   r.hi=Math.max(r.hi,h+1);r.end=i+1;r.to=m.k
   if(m.at>=0)r.patch=true
   // Toes and the heel have their own deformer and need a direct test.
   if(id>=5&&(h>=519||m.index>=feet.start&&m.index<feet.end))r.rad=Infinity
   if(m.digit)continue
   const k=m.index*3
   r.rad=Math.max(r.rad,Math.hypot(local[k],local[k+2]))
  }
  return groups
 }
 function reachesBand(r,table,n,za,zb,best){
  const from=Math.max(lerp(za,zb,r.from),lerp(za,zb,r.to))
  if(r.rad===Infinity)return true
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity,z0=Infinity,pad=0,sag=0
  for(let i=r.lo;i<=r.hi;i++){
   const q=table[i]
   x0=Math.min(x0,q.x);x1=Math.max(x1,q.x)
   y0=Math.min(y0,q.y);y1=Math.max(y1,q.y)
   z0=Math.min(z0,q.z)
   pad=Math.max(pad,Math.abs(q.left),Math.abs(q.right));sag=Math.max(sag,Math.abs(q.sag))
  }
  // Rotations preserve length. The largest row volume is 1.062,
  // squeeze <= .13*1.55 and the lateral grip factor <= 1.077.
  // A pressure offset can increase z scale by at most .025 per unit.
  // Interpolation with a palm anchor remains inside the larger sphere.
  const radius=Math.max(r.placed,r.rad*(1.15+.025*pad)+1.08*pad+sag)+.001
  for(let k=0;k<n;k++){
   const b=bandBounds[k]
   if(from>=b.low&&z0-radius<=b.high-best&&x1+radius>=b.x0&&x0-radius<=b.x1&&
      y1+radius>=b.y0&&y0-radius<=b.y1)return true
  }
  return false
 }
 function runExtent(r,e,points){
  if(r.patch&&(r.track==null||r.track!==e.tracking)){
   let extent=0
   for(let j=r.first;j<r.end;j++){
    const m=points[j],a=hands.placed,p=3*m.at
    if(p<0)continue
    const y=263+a[p+1]-(m.digit?283:m.by)
    extent=Math.max(extent,a[p]*a[p]+y*y+a[p+2]*a[p+2])
   }
   r.placed=Math.sqrt(extent);r.track=e.tracking
  }
 }
 // Share the local foot and arch offsets only until the joints change.
 // The live row transform, pad load and ankle angle still vary per pass.
 function legOffsets(c,set,table){
  const foot=c.edges.at(-1).foot,arch=table[set.lo].arch
  const points=set.points,dir=side(c.id)
  if(set.leg&&set.foot===foot&&(!foot||foot.revision&&set.toes===foot.revision)&&
     set.arch===arch&&set.revision===arch?.revision&&set.active===arch?.active)return set.leg
  const data=set.leg??=new Float64Array(8*points.length)
  for(let i=0,j=0;i<points.length;i++,j+=8){
   const m=points[i],k=m.index,r=table[m.h]
   data[j]=m.by;data[j+2]=local[k*3];data[j+3]=local[k*3+2]
   if(r.foot&&k>=feet.start&&k<feet.end){
    feet.skin(point,k,r.foot)
    data[j+4]=point.x;data[j+5]=point.y+518-m.by;data[j+6]=point.z
    data[j+7]=1-footSoft(4.29,8.71,(point.y-43)*soleC+(point.z-19)*soleD+.34*point.x*dir+1.38*(c.id-5))
   }else{
    data[j+7]=-1
    if(nativeRows.slot[k]&&r.arch?.active){
     const n=nativeRows.rayShift(k,r.arch),f=nativeRows.field
     data[j+4]=dir*f[n];data[j+5]=f[n+1];data[j+6]=f[n+2]
    }else data[j+4]=data[j+5]=data[j+6]=0
   }
  }
  set.foot=foot;set.toes=foot?.revision;set.arch=arch
  set.revision=arch?.revision;set.active=arch?.active
  return data
 }
 // Turned bands can overlap in the same query. Stage each depth grid at
 // most once in the existing raster scratch. Any other writer invalidates
 // peaksChart. A scene larger than the scratch falls back to at().
 const turnedCharts={time:-1}
 function stageBand(grid){
  if(peaksChart!==turnedCharts||turnedCharts.time!==tick){
   peaksChart=turnedCharts
   turnedCharts.time=tick;turnedCharts.size=0;turnedCharts.serial=(turnedCharts.serial||0)+1
  }
  if(grid.serial!==turnedCharts.serial){
   const offset=turnedCharts.size,n=grid.W*grid.H
   if(offset+n>backMap.length)return 0
   backMap.set(grid.grid.subarray(0,n),offset)
   grid.serial=turnedCharts.serial;grid.offset=backMap.byteOffset+4*offset
   turnedCharts.size+=n
  }
  return grid.offset
 }
 // Batch skin only. A suspected cavity may override the surface at the
 // probe height and (for separate pieces) again at the bone height.
 // Hand and leg tables have different local offsets but identical rows.
 const portStride=24,foldSize=15+194
 function packPort(p,j){
  const {o,n,x,y,rx,ry,skew,profile}=p,a=selection
  a[j++]=p.x0;a[j++]=p.x1;a[j++]=p.y0;a[j++]=p.y1;a[j++]=p.z0;a[j++]=p.z1
  a[j++]=o.x;a[j++]=o.y;a[j++]=o.z;a[j++]=n.x;a[j++]=n.y;a[j++]=n.z
  a[j++]=x.x;a[j++]=x.y;a[j++]=x.z;a[j++]=y.x;a[j++]=y.y;a[j++]=y.z
  a[j++]=p.front;a[j++]=p.limit+1.4;a[j++]=rx*rx;a[j++]=ry*ry;a[j++]=skew
  // edge() accepts gaps down to -.025. Bound the norm of the ellipse
  // gradient, including shear. Bent airways and lids keep the full test.
  const outer=Math.max(profile.throat,profile.belly,profile.base)
  a[j]=p.bend||p.lids?0:(outer+.026*Math.sqrt((1+skew*skew)/(rx*rx)+1/(ry*ry)))**2
 }
 function packFold(table,lo,hi,j){
  let first=-1,last,o
  for(let h=Math.max(296,lo);h<=Math.min(488,hi);h++){
   const knee=table[h]?.joint?.knee
   if(!knee?.loaded)continue
   if(first<0){first=h;o=knee.contact}
   else if(last!==h||o!==knee.contact)return -1
   last=h+1
  }
  if(!o)return 0
  if(j+foldSize>selection.length)return -1
  const offset=selection.byteOffset+8*j
  selection[j++]=first;selection[j++]=last
  selection[j++]=o.x;selection[j++]=o.y;selection[j++]=o.z
  selection[j++]=o.xx;selection[j++]=o.xy;selection[j++]=o.xz
  selection[j++]=o.yx;selection[j++]=o.yy;selection[j++]=o.yz
  selection[j++]=o.zx;selection[j++]=o.zy;selection[j++]=o.zz
  selection[j++]=o.compact;selection.set(o.loads,j)
  return offset
 }
 function regionBatch(c,e,set,table,groups,count,za,zb,ceiling,best,hollow,f,plane,projection,flat){
  const {pack,buffer,blouses}=nativeRows
  const {points,lo,hi}=set,leg=c.id>=5,head=!!f
  const mode=head?(c.resting?4:3):flat?1:projection?2:0
  const size=points.length,list=6*size,base=list+3*size,ports=base+12*count
  const local=ports+portStride*(head?interior.stats.head:interior.stats.body)
  if(local+(leg?size*8:0)>selection.length)return -2
  const fold=leg?packFold(table,lo,hi,local+size*8):0
  if(fold<0)return -2
  const chart=head?plane:surface
  if(head&&frontChart!==plane){
   front.set(plane.grid);frontChart=plane
  }
  let bands=0
  for(let i=0,j=base;i<count;i++,j+=12){
   const b=bandBounds[i],d=head?f:b.owner
   selection[j]=d.x;selection[j+1]=d.y;selection[j+2]=d.z
   if(head)break
   const grid=b.projected&&d.frame.surface
   if(grid||b.index>=30)bands=-1
   else bands|=1<<b.index
   selection[j+3]=grid?b.low:d.frame.lo
   selection[j+4]=d.frame.hi+(d===pelvisShift()&&full?87:0)
   selection[j+5]=grid?stageBand(grid):0
   if(grid){
    if(!selection[j+5])return -2
    selection[j+6]=grid.W;selection[j+7]=grid.H
    selection[j+8]=grid.x;selection[j+9]=grid.y
    selection[j+10]=grid.dx;selection[j+11]=grid.dy
   }
  }
  let holes=0
  if(hollow||!mode)for(const p of interior.ports)if(p.head===head)packPort(p,ports+portStride*holes++)
  if(!set.indices){
   const a=set.indices=new Float64Array(3*size)
   for(let i=0,j=0;i<size;i++){
    const m=points[i]
    a[j++]=leg?i:m.ordinal;a[j++]=m.k;a[j++]=i
   }
  }
  let n=list,mask=0
  if(groups){
   let from=-1,to=0
   for(let i=0;i<groups.length;i++){
    const r=groups[i]
    runExtent(r,e,points)
    if(!reachesBand(r,table,count,za,zb,best))continue
    mask|=1<<i
    if(from>=0&&r.first!==to){
     selection.set(set.indices.subarray(from*3,to*3),n)
     n+=(to-from)*3;from=-1
    }
    if(from<0)from=r.first
    to=r.end
   }
   if(from<0){
    if(simulation.profile)simulation.profile.prunedPoints+=size
    return -1
   }
   selection.set(from||to!==size?set.indices.subarray(from*3,to*3):set.indices,n)
   n+=(to-from)*3
  }else{
   selection.set(set.indices,n)
   n+=3*size
  }
  // Only reuse the filtered material list. Keep all supports and the
  // exact order of every retained query. The angle bound covers 1.5
  // units of swivel over the full chart, independent of row weights.
  let build=null
  const skullSweep=head&&!neckJoint.mark&&size>=300
  const bodySweep=!mode&&bands>0&&Math.abs(turn)<.009&&groups&&groups.length<30
  if(!leg&&(bodySweep||skullSweep)&&n-list>=360&&local+2+3*size<=selection.length){
   const arch=table[lo].arch
   const key=head?'skullRegion':'retained'
   const p=set[key]??={base:new Float64Array(7*(hi-lo+1)),ids:new Float64Array(3*size),origins:new Float64Array(head?3:90)}
   let same=p.sweep===tick&&p.bands===bands&&p.mask===mask&&p.ports===interior.stats.revision&&
    p.holes===holes&&p.surface===surface.version
   if(head)same=same&&p.generation===chart.generation&&Math.abs(p.za-za)<1.4&&Math.abs(p.zb-zb)<1.4
   for(let i=0;same&&i<count;i++){
    const d=head?f:bandBounds[i].owner,j=i*3
    same=p.origins[j]===d.x&&p.origins[j+1]===d.y&&p.origins[j+2]===d.z
   }
   if(same&&p.fingers===e.tracking&&
      p.arch===arch?.revision&&p.active===arch?.active&&swept(c,set,p,head?1.38:1.48)){
    if(simulation.profile)simulation.profile.regionReuses++
    if(!p.list.length){
     if(simulation.profile)simulation.profile.prunedPoints+=size
     return -1
    }
    selection.set(p.list,list)
    n=list+p.list.length
   }else{
    p.sweep=tick;p.bands=bands;p.mask=mask;p.fingers=e.tracking
    p.ports=interior.stats.revision;p.holes=holes;p.surface=surface.version
    if(head){p.generation=chart.generation;p.za=za;p.zb=zb}
    for(let i=0;i<count;i++){
     const d=head?f:bandBounds[i].owner,j=i*3
     p.origins[j]=d.x;p.origins[j+1]=d.y;p.origins[j+2]=d.z
    }
    p.arch=arch?.revision;p.active=arch?.active
    if(!chart.stride)envelope(chart)
    if(peaksChart!==chart){
     backMap.set(chart.peaks)
     peaksChart=chart
    }
    build=p
   }
  }
  if(leg)selection.set(legOffsets(c,set,table),local)
  else if(armStyles[c.id]!==blouses.sleeve){
   packArm(c.id,armSamples[c.id]);armStyles[c.id]=blouses.sleeve
  }
  const start=selection.byteOffset,matrix=pack(table,lo,hi,null)
  const stats=simulation.profile
  if(stats){
   stats.batchCalls++;stats.regionCalls++
   if(fold)stats.foldBatches++
   stats.batchPoints+=(n-list)/3;stats.prunedPoints+=size-(n-list)/3
  }
  const retained=pool.ops.regionContact(start,start+list*8,(n-list)/3,leg?start+local*8:armSamples[c.id].byteOffset,
   buffer.byteOffset,hands.placed.byteOffset,matrix,side(c.id),head?front.byteOffset:depth.byteOffset,
   chart.W,chart.H,chart.x,chart.y,levels.byteOffset,swivel.byteOffset,turn,cs,sn,breath,+full,za,zb,ceiling,best,
   start+base*8,count,start+ports*8,holes,+leg,mode,build?backMap.byteOffset:0,build?start+local*8:0,
   head&&chart.clip?chart.clip.byteOffset:0,head&&chart.visited?chart.visited.byteOffset:0,fold)
  if(retained<0&&head&&chart.clip){
   headSurface(f)
   return regionBatch(c,e,set,table,groups,count,za,zb,f.z+chart.high,best,hollow,f,plane,projection,flat)
  }
  if(build){
   const length=selection[local]*3
   build.ids.set(selection.subarray(local+2,local+2+length))
   build.list=build.ids.subarray(0,length)
   build.rad=selection[local+1]
   remember(set,build,table)
  }
  let winner=-1,dx,dy
  for(let i=0;i<retained*6;i+=6){
   const j=selection[i],x=selection[i+1],y=selection[i+2],z=selection[i+3],mask=selection[i+5]
   if(z>ceiling-best)continue
   let h
   if(hollow&&(mask&1))h=interior.height(x,y,z,0,head)
   if(h==null&&(mask&2))h=interior.height(x,y,lerp(za,zb,points[j].k),0,false)
   const gap=h==null?selection[i+4]:h-z
   if(gap>best){winner=j;best=gap;dx=x;dy=y}
  }
  if(winner>=0){selection[0]=best;selection[1]=dx;selection[2]=dy}
  return winner
 }
 function test(g,h,hit,stack=false,reverse=false){
  const data=simulation.profile?.surfaces
  if(!data)return probeContact(g,h,hit,stack,reverse)
  const start=performance.now(),grid=data.headGrid
  probeContact(g,h,hit,stack,reverse)
  // A map refresh can happen in the middle of a batch. Count it once,
  // independently from the cost of preparing and testing the samples.
  data[stack?'limbSamples':h.tag==='head'?'headSamples':'torsoSamples']+=
   Math.max(0,performance.now()-start-(data.headGrid-grid))
 }
 function probeContact(g,h,hit,stack,reverse){
  const {e,c}=g,id=c.id
  const head=h.tag==='head'
  const support=trunk.upper,whole=!trunk.parts.length
  const flat=!head&&!stack&&whole&&!projected(support)
  if(flat&&(g.z0>high+7+support.z||g.z1<support.z||g.y1<Y-6+support.y||g.x1<X+support.x||g.x0>X+W+support.x||g.y0>surface.hemY+support.y))return
  const set=probes(g,head)
  if(!set.points.length)return
  const za=nodeHeight(id,e.a),zb=nodeHeight(id,e.b)
  const f=head?headPose():null
  // Shoulder volumes extend past the first supported skin row. After a
  // turnover they can overlap the head while every probe arrives from
  // below. Apply the same depth guard as the narrow phase before ever
  // rasterizing the hair. Probe weights are sorted and clamped.
  if(head&&lerp(za,zb,(za>=zb?set.points[0]:set.points[set.points.length-1]).k)<f.z)return
  const enabled=whole&&id<3&&!c.after&&!growing[id]&&
   (c.free?flat&&Math.abs(turn)<.014:!head||c.resting&&!neckJoint.mark)
  const stamp=enabled?poseStamp(g,set):0
  const cache=enabled?neighbourhood(g,h,set):null
  const build=cache&&!cache.reuse
  const {lo,hi,points}=cache?.reuse?cache:set
  if(simulation.profile)simulation.profile.prunedPoints+=set.points.length-points.length
  if(!points.length)return
  const hollow=!stack&&interior.near(g,head)
  const plane=stack?layer(h):head?headSurface(f,id<3||simulation.webBudget?g:null):null
  let ceiling=head?f.z+plane.high:stack?plane.high:contactHeight()+2
  const limit=growing[id]?.endY??Infinity
  let table=stamp&&set.prepared===stamp?rows[c.row]:null
  const projection=!plane&&whole&&!flat&&usesProjection(support)?support.frame.surface:null
  if(projection&&Math.max(za,zb)<support.z+projection.low)return
  // Broad skirt bounds include the flat material chart as well as
  // the current bent surface. Group the shin by knee-space rows so
  // empty space between the two does not cost an entire skin pass.
  // The broad-phase thigh/skirt capsule can overlap a shin even
  // when every sample below its knee is beyond the last cloth row.
  // The same conservative row spheres work on the flat chart too.
  const split=!plane&&(!whole||(projection||flat)&&id>=5&&!e.foot)
  const count=split?possibleBands(Math.max(za,zb)+.000001):0
  if(split&&!count)return
  if(e.tracks&&set.sampled!==e.tracking){
   hands.sampleStart(e)
   for(const m of set.points)if(m.at>=0)hands.sample(m.at,e)
   set.sampled=e.tracking
  }
  // Heights along a link lie between its endpoints. On the common
  // upright torso path the test below also implies at()'s depth guard.
  const barrier=head?f.z:flat?support.z+.5:-Infinity
  const crosses=Math.min(za,zb)<barrier
  if(crosses&&!build&&Math.max(za,zb)<barrier)return
  if(build&&cache.sweep&&!table){
   prepare(c,lo,hi,null,tick);table=rows[c.row];set.prepared=stamp
  }
  const zOffset=head?f.z:stack?-plane.zOffset:0
  const ox=projection?support.x-projection.dx:0,oy=projection?support.y-projection.dy:0
  if(projection&&build&&!projection.stride)envelope(projection)
  let best=hit.depth,k=0,dx=0,dy=0,sample=null
  const limits=rig[id].limits
  const groups=split?(set.groups??=runs(set,id)):null
  let run=0,through=0
  // The first pass still builds the full swept neighbourhood. A repeat
  // visit only needs its exact highest contact. Do not reuse the winner
  // or depth between iterations. Irregular surfaces keep the scalar path.
  const chart=plane||projection
  const nativeHead=head&&id<3&&!growing[id]&&plane.scale===2
  // A second arm has its own immutable layer for this step even when
  // its carrier has split. The layer needs no torso neighbourhood.
  const nativeBody=cache&&((flat||projection)&&!support.gone||stack)||
   simulation.webBudget&&stack&&id<3&&!growing[id]
  const folded=id>=5&&c.arcs?.[1]?.knee?.loaded&&lo<488&&hi>296
  let batch=!folded&&!hollow&&pool.ops&&(nativeHead||nativeBody)&&!limits&&points.length>=40&&
   lo>=0&&hi<=580&&3*set.points.length+5<=selection.length&&(!chart||chart.W*chart.H<=front.length)
  // An unfiltered scalar query can use the batch path even if only
  // one point happens to fall inside the broad bounds of an opening.
  // The regional path includes the loaded knee. Growth and partial
  // fingers still require the individual material limits in JS.
  const regional=!batch&&!cache&&simulation.webBudget&&!stack&&!limits&&!growing[id]&&
   pool.ops?.regionContact&&points.length>=40&&lo>=0&&hi<=580&&(head||!whole||flat&&!support.gone||projection)
  if(regional){
   const bands=head?1:split?count:possibleBands(Math.max(za,zb)+.000001)
   if(!bands)return
   prepare(c,lo,hi,null,tick);table=rows[c.row]
   const j=regionBatch(c,e,set,table,groups,bands,za,zb,ceiling,best,hollow,f,plane,projection,flat)
   if(j===-1)return
   if(j>=0){
    batch=true
    best=selection[0];dx=selection[1];dy=selection[2];k=points[j].k;sample=points[j].sensor
   }
  }else if(batch&&!split){
   if(!table){
    prepare(c,lo,hi,build?null:cache?.rows,tick)
    table=rows[c.row]
    if(build)set.prepared=stamp
   }
   const j=contactBatch(c,table,set,cache,plane,projection,za,zb,barrier,ceiling,best,f)
   if(j<0)return
   best=selection[0];dx=selection[1];dy=selection[2]
   k=points[j].k;sample=points[j].sensor
  }
  if(!batch&&head&&plane.clip)ceiling=f.z+headSurface(f).high
  if(!batch&&simulation.profile)simulation.profile.scalarPoints+=points.length
  for(let i=0;!batch&&i<points.length;i++){
   if(groups&&i===through){
    const r=groups[run++]
    through=r.end
    if(!table){
     prepare(c,lo,hi,null,tick)
     table=rows[c.row]
    }
    runExtent(r,e,points)
    if(!reachesBand(r,table,count,za,zb,best)){i=through-1;continue}
   }
   const m=points[i]
   const low=crosses&&lerp(za,zb,m.k)<barrier
   if(m.by>limit||low&&!build)continue
   if(limits&&m.sensor&&limits[m.sensor.f]&&m.sensor.distance>limits[m.sensor.f])continue
   if(!stamp||m.stamp!==stamp){
    if(!table){
     prepare(c,lo,hi,cache?.reuse?cache.rows:null,tick)
     table=rows[c.row]
     if(build)set.prepared=stamp
    }
    if(m.digit){
     // hands.placed already includes the phalanges and their pad
     // corrections. All digits use the same terminal row in deform().
     const r=table[283],j=m.at*3,a=hands.placed
     const lx=a[j],lz=a[j+2],dy=263+a[j+1]-283
     const dx=lx*r.ct-lz*r.st,dz=lx*r.st+lz*r.ct,tilt=r.sp*dz-r.cp*dy
     m.x=r.x+r.c*dx+r.s*tilt
     m.y=r.y+r.s*dx-r.c*tilt
     m.z=r.z+r.cp*dz+r.sp*dy
    }else{
     deform(point,m.index,id,m.by,table,full)
     m.x=point.x;m.y=point.y;m.z=point.z
    }
    m.stamp=stamp
   }
   const {x,y,z}=m
   if(build){
    if(cache.sweep){
     const r=table[m.h],a=x-r.x,b=y-r.y,d=z-r.z
     cache.rad=Math.max(cache.rad,a*a+b*b+d*d)
    }
    // Recheck the head every tick. Between solver passes the global
    // skull maximum is safe for pruning; its moving silhouette is not.
    // The flat grid lives in body coordinates. The rotated grid uses
    // world coordinates at capture, plus the carrier's translation since.
    if(z>=ceiling+2.5||flat&&z>=ceilingAt(surface,x-support.x,y-support.y)+support.z+2.5||
       projection&&z>=ceilingAt(projection,x-ox,y-oy)+support.z+projection.zOffset-160+2.5||
       stack&&z>=ceilingAt(plane,x,y)+2.5)continue
    cache.points.push(m);cache.rows[m.h]=cache.rows[m.h+1]=1
    cache.lo=Math.min(cache.lo,m.h);cache.hi=Math.max(cache.hi,m.h+1)
   }
   if(low)continue
   if(z>ceiling-best)continue
   if(hollow){
    const height=interior.height(x,y,z,0,head)
    if(height!=null){
     if(height-z>best){best=height-z;k=m.k;dx=x;dy=y;sample=m.sensor}
     continue
    }
   }
   if(projection){
    const from=lerp(za,zb,m.k)
    if(from<support.z+projection.low)continue
    const level=layerAt(projection,x-ox,y-oy,true)
    if(level<=empty)continue
    const height=level-160+support.z
    if(from<Math.min(support.z,height-17)||height-z<=best)continue
    best=height-z;k=m.k;dx=x;dy=y;sample=m.sensor
    continue
   }
   const level=flat?(support.gone?-Infinity:materialHeight(x,y,support)):
    head?layerAt(plane,x-f.x,y-f.y,m.digit&&c.resting):stack?layerAt(plane,x,y):at(x,y,lerp(za,zb,m.k))
   const gap=level+zOffset-z
   if(plane&&level<=empty||gap<=best)continue
   best=gap;k=m.k;dx=x;dy=y;sample=m.sensor
  }
  if(build&&!batch&&cache.sweep){
   remember(set,cache,table)
  }
  if(best<=hit.depth)return
  // A resting wrist can compress a lock for one step. Damp only
  // upward motion at the contact point, including corrections already
  // made this step. Repeated solver passes cannot add extra impulses.
  // A deliberate head lift or a free-moving head keeps its hard support.
  if(head&&c.resting&&!neckJoint.mark&&grab?.c!==spine){
   const {a,b}=e
   const velocity=lerp((a.lift||0)-(a.prevLift||0),(b.lift||0)-(b.prevLift||0),k)
   best-=Math.min(.77,.81*Math.max(0,best+velocity-.36))
   if(best<=hit.depth)return
  }
  // On a curved supporting arm the heel of the palm shares the load
  // with the wrist. Keep the contact on the measured surface, but
  // distribute its impulse towards the carpus instead of levering the
  // whole hand around a single sample. Fingertips retain their reach.
  // The palm slope also biases impulses toward the distal guide.
  // Distribute the opposing load over the proximal metacarpals so
  // a rocking hand cannot pin the wrist to the side of a forearm.
  if(stack&&e.tracks)k*=1-.90*(1-ease(.5,.95,k))
  hit.depth=best;hit.k=reverse?0:k;hit.h=reverse?k:0
  hit.x=hit.y=0;hit.z=reverse?-1:1
  hit.a=g.spans[0];hit.b=h.spans[0]
  hit.px=dx;hit.py=dy;hit.fromSkin=!stack&&!head;hit.sensor=sample?.touch||null
  if(stack)hit.layer=g
 }
 // When a short free segment lands at an angle, round-ended spans
 // overestimate how far its flat ends extend towards the floor. Use
 // the same material samples used by skin-to-skin contact instead.
 function cutFloor(g){
  const {c}=g,set=probes(g)
  if(!set.points.length)return null
  prepare(c,set.lo,set.hi,null,tick)
  const table=rows[c.row]
  let depth=0,k=0
  for(const m of set.points){
   deform(point,m.index,c.id,m.by,table,full)
   const force=wardFloorZ-point.z-.08
   if(force>depth){depth=force;k=m.k}
  }
  set.depth=depth;set.k=k
  return set
 }
 function contactHeight(){
  flush()
  let lift=trunk.upper.z
  for(const p of trunk.parts)lift=Math.max(lift,p.z)
  let ceiling=high+lift
  for(const d of trunk.bands)if(projected(d))ceiling=Math.max(ceiling,d.z+(d.frame.surface?.top??d.frame.top))
  return ceiling
 }
 return {begin,interior,capture,projected,usesProjection,at,underside,test,pad,skullPad,headRest,sole,cutFloor,gripSensors,bootLoad,shoeOn,toeContact:feet.separate,
  flush,get worker(){return projector?.stats},get height(){return contactHeight()}}
}
