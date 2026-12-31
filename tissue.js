// Dynamic heating lives on the original scan, in bind space. Keep only
// the last segment's projected distances. An increase in temperature
// changes two floats per affected vertex, never the triangle list.
// The final stroke goes through the same adaptive builder as a saved one.
function makeNozzle(T,geo,index,locks){
 const A=geo.attributes,B=A.bindPoint.array,N=A.position.count
 const field=new T.BufferAttribute(new Float32Array(2*N),2).setUsage(T.DynamicDrawUsage)
 geo.setAttribute('warmth',field)
 const H=field.array
 let seen,affected,phase=0,n=0,peak=0,version=-1,rev=-1
 let ids,dist,blend,size=0,selected=0,tip=null,tail=null
 let low=N,high=0,trail=[]
 const cubic=v=>v<0?0:v>=1?1:v*v*(3-2*v)
 function touch(i){
  if(i<low)low=i
  if(i>=high)high=i+1
 }
 function reset(){
  for(let j=0;j<n;j++){
   const i=affected[j]
   H[2*i]=H[2*i+1]=0;touch(i)
  }
  selected=n=peak=0;trail.length=0;tip=tail=null
 }
 function collect(mark,a,b){
  tip=b;tail=a;selected=0
  if(!seen){
   seen=new Uint32Array(N);affected=new Uint32Array(N)
  }
  if(++phase===4294967296){seen.fill(0);phase=1}
  const x0=a[0],y0=a[1],z0=a[2],dx=b[0]-x0,dy=b[1]-y0,dz=b[2]-z0
  const inv=1/(dx*dx+dy*dy+dz*dz||1),id=mark.region
  const X=Math.min(x0,b[0])-21,Y=Math.min(y0,b[1])-21,Z=Math.min(z0,b[2])-21
  const U=Math.max(x0,b[0])+21,V=Math.max(y0,b[1])+21,W=Math.max(z0,b[2])+21
  const hair=!!mark.hair,cloth=!!mark.cloth,r=A.rest.array,section=A.section.array
  const blocks=index.bins(),offsets=index.vertexOffsets
  for(const block of blocks){
   if(block.id!==id)continue
   const {min,max}=block.material
   if(min.x>U||min.y>V||min.z>W||max.x<X||max.y<Y||max.z<Z)continue
   for(let j=block.start;j<block.end;j++){
    const k=offsets[j],i=k/3
    if(seen[i]===phase)continue
    seen[i]=phase
    const x=B[k],y=B[k+1],z=B[k+2]
    if(x<X||y<Y||z<Z||x>U||y>V||z>W||section[4*i+3]>.5)continue
    if(mark.limits&&(y<mark.limits[0]||y>mark.limits[1]))continue
    const u=x-x0,v=y-y0,w=z-z0,f=Math.min(1,Math.max(0,(u*dx+v*dy+w*dz)*inv))
    const d2=(u-dx*f)**2+(v-dy*f)**2+(w-dz*f)**2
    if(d2>406.03)continue
    if(!id&&hair!==(locks.field[i]>0))continue
    if(id&&mark.outfit&&(id===3||(id<3?y<182:y<340||s.tights||mark.tights))&&
     cloth!==(panelEdges(r[k],r[k+1],r[k+2],id,s.outfit,section[4*i+1],y)>=0))continue
    let drift
    if(hair){
     const angle=lockPhase(x,y,z)
     const fibre=.51*Math.sin(angle*3.37+.15*y)+.32*Math.sin(angle*1.26)+.17*Math.cos(angle*6.24)
     drift=.72*(.53*Math.sin(x*1.93+.64*z-1.17*y)+.29*Math.sin(.91*y+.63*x+z)+.18*fibre)+1.73*fibre
    }else{
     const rg=.5+.23*Math.sin(2.7*x+.73*y+.46*z)+.19*Math.sin(.74*x-.66*y+.9*z)
     drift=cloth?1.12*Math.sin(.51*x+.11*z)+.89*Math.sin(y*.57-.21*x)+1.4*(rg-.5):.84*rg
    }
    if(selected>=size){
     size=Math.max(1024,2*size)
     const grow=(a,C)=>{const v=new C(size);if(a)v.set(a);return v}
     ids=grow(ids,Uint32Array);dist=grow(dist,Float32Array);blend=grow(blend,Float32Array)
    }
    ids[selected]=i;dist[selected]=Math.sqrt(d2)+drift;blend[selected++]=f
   }
  }
 }
 function stroke(m,j){
  const b=m.trace[j],a=j?m.trace[j-1]:b
  if(tip!==b||tail!==a)collect(m,a,b)
  const start=a[3],delta=b[3]-start,hair=m.hair,mode=hair?-1:m.cloth?1:0
  const scalp=!m.region
  for(let l=0;l<selected;l++){
   const i=ids[l],k=2*i,p=start+blend[l]*delta
   if(p<=H[k])continue
   const d=dist[l]
   let heat=p*(1-cubic(hair?(d/(9.5+p*9.3)-.12)/.88:(d/(9+p*8.2)-.18)/.84))
   if(scalp)heat*=cubic(Math.abs(locks.field[i])*3.75)
   if(heat<=H[k])continue
   if(!H[k])affected[n++]=i
   H[k]=heat;H[k+1]=heat*mode
   touch(i);peak=Math.max(peak,heat)
  }
 }
 function update(list,revision,rebuild){
  if(!rebuild&&rev===revision)return false
  const active=list?.length||0
  if(version!==index.version||rebuild||trail.length>active||
    trail.some((q,i)=>q.m!==list[i]||q.len>list[i].trace.length))reset()
  version=index.version;rev=revision
  for(let i=0;i<active;i++){
   const m=list[i],len=m.trace.length
   if(m.cap)continue
   const q=trail[i]??={m,len:0,p:0}
   if(!len||q.len===len&&q.p===m.trace[len-1][3])continue
   // A dot becomes a segment on the first movement. Its provisional
   // radial halo must then give way to the interpolated path.
   if(q.len===1&&len>1){
    reset();i=-1;continue
   }
   for(let j=Math.max(len===1?0:1,q.len-1);j<len;j++)stroke(m,j)
   q.len=len;q.p=m.trace[len-1][3]
  }
  if(high<=low)return false
  // Some viewports defer the GPU upload until the next visible frame.
  // Include unconsumed ranges, particularly on cancellation.
  for(const range of field.updateRanges){
   low=Math.min(low,range.start/2);high=Math.max(high,(range.start+range.count)/2)
  }
  field.clearUpdateRanges();field.addUpdateRange(low*2,(high-low)*2)
  field.needsUpdate=true;low=N;high=0
  return true
 }
 return {update,get peak(){return peak},get count(){return n}}
}

// Adaptive, local remeshing. Replace only the triangles actually touched
// by a brush. Every new point retains barycentric coordinates in the source
// mesh. The surrounding scan, rig, UV seams and outfit remain untouched.
function makeTissue(T,mesh,geo,index,organs,locks,hairFrame){
 const source=geo.attributes,bind=source.bindPoint.array,FIELDS=4
 const zero=new T.BufferAttribute(new Float32Array(source.position.count*FIELDS),FIELDS)
 geo.setAttribute('lesion',zero)
 geo.setAttribute('trim',new T.BufferAttribute(new Float32Array(source.position.count*4),4))
 const nozzle=makeNozzle(T,geo,index,locks)
 const openings=makeOpenings(organs),islands=makeSkinIslands(organs)
 const patch=new T.Mesh(new T.BufferGeometry(),mesh.material)
 patch.name='Local tissue';patch.raycast=()=>{};patch.visible=false
 patch.receiveShadow=patch.castShadow=true;patch.frustumCulled=false
 mesh.add(patch)
 let last='',count=0,capacity=0,triCount=0,triCapacity=0
 let parent,weights,axis,shift,working,stations,timeline,openness,pinch
 let animating=false,flyaways,frameTime=0
 const strokes=[],movingJoins=[],inFlight=[],mergeResult={}
 // Only the edited end of a stroke changes each frame. Keep local face
 // bisections and depth samples, invalidating them on topology changes.
 // The deformed position and normal continue to follow the rig every frame.
 let recipes=new Map(),history=new Map(),generation=-1,lastScale=1
 const same=(a,b)=>{
  if(a.length!==b.length)return false
  for(let i=0;i<a.length;i++)if(a[i]!==b[i])return false
  return true
 }
 const stats={spread:0,portals:0,excised:0,loops:0,vertices:0,triangles:0,cortex:0,depth:0,heat:0,cloth:0,hair:0,opening:0,stretch:0,windows:0}
 // Hard normals split UV islands into separate vertices. Displacing
 // along those distinct normals would unzip the skin. Pick a single
 // direction per exact bind-position, leaving the shading normals intact.
 // Lock the contour at a junction between two independently hit regions.
 let weldVersion=-1
 const weld=new Int32Array(source.position.count)
 const border=new Int8Array(weld.length)
 function mapSeams(F){
  if(weldVersion===index.version)return
  weldVersion=index.version
  const bits=new Uint32Array(bind.buffer,bind.byteOffset,bind.length)
  const mask=2**Math.ceil(Math.log2(2*weld.length))-1
  const table=new Int32Array(mask+1)
  weld.fill(-1);border.fill(-1)
  for(const block of index.bins())for(const j of block.list){
   if(source.section.array[4*F[j]+3]>.5)continue
   for(let k=j;k<j+3;k++){
    const v=F[k],p=3*v
    let rep=weld[v]
    if(rep===-1){
     let h=(Math.imul(bits[p],73856093)^Math.imul(bits[p+1],19349663)^Math.imul(bits[p+2],83492791))&mask
     while(table[h]){
      const b=3*(table[h]-1)
      if(bind[b]===bind[p]&&bind[b+1]===bind[p+1]&&bind[b+2]===bind[p+2])break
      h=(h+1)&mask
     }
     if(!table[h])table[h]=v+1
     weld[v]=rep=table[h]-1
    }
    if(border[rep]===-1)border[rep]=block.id
    else if(border[rep]!==block.id)border[rep]=-2
   }
  }
 }
 const passive=Object.keys(source).filter(k=>!['position','normal','lesion','trim','warmth'].includes(k))
 function reserve(n,tri){
  if(n<=capacity&&tri<=triCapacity)return
  capacity=Math.max(capacity,2**Math.ceil(Math.log2(Math.max(1024,n))))
  triCapacity=Math.max(triCapacity,2**Math.ceil(Math.log2(Math.max(2048,tri))))
  patch.geometry.dispose()
  const newGeo=patch.geometry=new T.BufferGeometry()
  for(const [key,attr] of Object.entries(source)){
   const size=attr.itemSize
   newGeo.setAttribute(key,new T.BufferAttribute(new Float32Array(capacity*size),size).setUsage(T.DynamicDrawUsage))
  }
  working=newGeo.attributes
  newGeo.setIndex(new T.BufferAttribute(new Uint32Array(triCapacity),1).setUsage(T.DynamicDrawUsage))
  parent=new Uint32Array(capacity*3);weights=new Float32Array(capacity*3)
  axis=new Float32Array(capacity*2);shift=new Float32Array(capacity)
  stations=new Array(capacity)
  timeline=new Float64Array(capacity);openness=new Float32Array(capacity*3)
  pinch=new Float32Array(capacity)
 }
 function restore(){
  patch.visible=false;flyaways?.clear();openings.start();stats.spread=stats.portals=0
  geo.index.array.set(index.triangles)
  geo.index.needsUpdate=true
  geo.setDrawRange(0,index.triangles.length)
  movingJoins.length=0
  animating=false;Object.assign(stats,{vertices:0,triangles:0,cortex:0,depth:0,heat:0,cloth:0,hair:0,opening:0,stretch:0,windows:0})
 }
 const clamp01=t=>t<0?0:t>1?1:t
 const soft=t=>{t=clamp01(t);return t*t*(3-2*t)}
 function prepare(mark,a,b,from,length,t0,t1,cloth){
  const id=mark.region,i=mark.i
  const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2]
  const len=Math.hypot(dx,dy,dz),inv=1/(len*len||1)
  const heat=i===5,plane=mark.plane
  const intensity=Math.max(a[3],b[3])
  const slit=i===0||i===7
  const open=!!openings.key(mark)&&length>.01
  const original=mark.etch?mark.reach+1.2:mark.stripe?(mark.stripe==='lash'?3.21:2.43):mark.cleaver?5.98:mark.grasp?mark.reach*1.04:mark.hair&&slit?(i===0?2.9:4.82):mark.hair&&i===1?5.5:i===0?.93+1.91*intensity**1.7:i===1?4.68:i===2?18:i===3?13:i===4?6.5:i===6?7:
   heat?11.25+8.9*intensity:3.21
  const envelope=spreadEnvelope(clamp(.5,from/Math.max(.01,length),(from+len)/Math.max(.01,length)))
  const radius=open?spreadLimit(mark,length,intensity)*envelope:0
  const width=open?original+radius*1.11+2.74:original
  const r=plane?plane.radius*1.9:width
  const X=plane?mark.x:(a[0]+b[0])*.5,Y=plane?mark.y:(a[1]+b[1])*.5,Z=plane?0:(a[2]+b[2])*.5
  const rx=plane?r:r+Math.abs(dx)*.5,ry=width+Math.abs(dy)*.5,rz=plane?r:r+Math.abs(dz)*.5
  const tapered=slit&&!plane&&!mark.hair&&Math.min(from,length-from-len)<4.9
  return {id,i,a,b,dx,dy,dz,inv,mark,plane,heat,width,open,original,len,slit,cloth,from,length,t0,t1,tapered,
   x0:X-rx,x1:X+rx,y0:Y-ry,y1:Y+ry,z0:Z-rz,z1:Z+rz,
   step:mark.etch?.84:mark.stripe?.54:mark.cleaver?.329:open?.59+.624*soft(radius/10):mark.hair?(slit?.321:heat?.792:i===2||i===3?1.04:.48):mark.grasp?.392:heat?cloth?1.16:1.69:i===2||i===3?1.58:i===7?.239:i===0?.147+.053*intensity:i===1?.4:.53}
 }
 function relevant(seg,x,y,z,r){
  return x+r>=seg.x0&&y+r>=seg.y0&&z+r>=seg.z0&&x-r<=seg.x1&&y-r<=seg.y1&&z-r<=seg.z1
 }
 function near(seg,x,y,z){
  if(seg.plane){
   const f=seg.plane,r=f.radius,reach=-f.dir*(x-seg.mark.x)/r
   const q=reach+sawFront(f.f)
   return q<=0?Math.abs(y-seg.mark.y):Math.hypot(q*r,y-seg.mark.y)
  }
  const u=x-seg.a[0],v=y-seg.a[1],w=z-seg.a[2]
  const k=clamp01((u*seg.dx+v*seg.dy+w*seg.dz)*seg.inv)
  return Math.sqrt((u-k*seg.dx)**2+(v-k*seg.dy)**2+(w-k*seg.dz)**2)
 }
 // Closest approach of a source edge to the stroke. A path can graze
 // an edge between an end and its midpoint. Missing that arc on just
 // one side makes the opposite triangle subdivide down to a sliver.
 function crosses(s,b,dx,dy,dz,d){
  if(s.plane){
   const f=s.plane
   const x=s.mark.x+f.dir*sawFront(f.f)*f.radius,y=s.mark.y
   const t=clamp01(((x-b.x)*dx+(y-b.y)*dy)/(dx*dx+dy*dy||1))
   const u=dy?clamp01((y-b.y)/dy):0
   return near(s,b.x+dx*t,b.y+dy*t,0)<s.width||near(s,b.x+dx*u,b.y+dy*u,0)<s.width
  }
  const x=s.a[0]-b.x,y=s.a[1]-b.y,z=s.a[2]-b.z
  const first=(x*dx+y*dy+z*dz)/d
  const skew=s.dx*dx+s.dy*dy+s.dz*dz
  const denom=s.len*s.len-skew*skew/d
  // Minimise along the stroke first, clamping both parameters to
  // finite segments. Endpoint contacts have already been tested.
  const u=denom>1e-9?clamp01((skew*first-s.dx*x-s.dy*y-s.dz*z)/denom):0
  const t=clamp01(first+skew*u/d)
  return near(s,b.x+dx*t,b.y+dy*t,b.z+dz*t)<s.width
 }
 // A bisection decision depends only on the two endpoints. Neighbours
 // consequently agree on the number and location of edge samples.
 let precision=1
 function refine(a,b,list){
  const dx=a.x-b.x,dy=a.y-b.y,dz=a.z-b.z,d=dx*dx+dy*dy+dz*dz
  // Blending the unlocked fraction makes the subdivision terminate
  // even on a long, fixed edge. Identical shared edges on adjacent
  // faces stop at the same spacing.
  // With a binary free/locked threshold, the two longest edges can
  // straddle the threshold indefinitely, converging on a sliver. Taper
  // target density continuously all the way to the immovable seam.
  const freedom=Math.min(1,2*(a.free+b.free))
  const effective=d*freedom*freedom
  // The outer millimetres of a thin curve cannot tolerate the same
  // decimation as its middle. Retain a few samples at each endpoint
  // even when a long history of gestures raises the global spacing.
  const fine=Math.min(precision,Math.max(2.25,precision*.51))
  if(effective<.017*fine*fine)return 0
  const x=(a.x+b.x)*.5,y=(a.y+b.y)*.5,z=(a.z+b.z)*.5
  const r=.53*Math.sqrt(d)
  for(const seg of list){
   const scale=seg.tapered?fine:precision
   const step=seg.step*scale
   const nearCore=effective<=step*step
   // Preserve the centre of a fine line when samples are scarce. The
   // adjacent surface can still use the coarse background spacing.
   if(nearCore&&(precision<2.65||seg.i!==0||seg.width>1.56||effective<=step*step*.53))continue
   if(!relevant(seg,x,y,z,r))continue
   const q=near(seg,x,y,z)
   if(q>seg.width+r||nearCore&&q>.18+.58*r)continue
   if(seg.slit&&!seg.open&&q>seg.width*.64+r&&effective<.292*scale*scale)continue
   if(q<seg.width||near(seg,a.x,a.y,a.z)<seg.width||near(seg,b.x,b.y,b.z)<seg.width||crosses(seg,b,dx,dy,dz,d))return d
  }
  return 0
 }
 const verts=[],tris=[],middles=new Map()
 function sample(x,y,z,a,b,c,u,v,free){
  // Keep one packed shape even when a point starts outside a moving
  // stroke and enters its footprint on a subsequent iteration.
  const point={x,y,z,a,b,c,u,v,free,idx:verts.length,entry:false,wall:0,h:0,bone:0,
   heat:0,mask:0,ux:0,uz:0,owner:0,cloth:0,ratio:0,kind:0,force:0,at:0,width:0,
   pull:0,hair:false,panel:null,anatomy:null}
  verts.push(point)
  return point
 }
 function mid(a,b){
  const key=Math.min(a.idx,b.idx)*1048576+Math.max(a.idx,b.idx)
  let m=middles.get(key)
  if(!m){
   m=sample((a.x+b.x)*.5,(a.y+b.y)*.5,(a.z+b.z)*.5,a.a,a.b,a.c,(a.u+b.u)*.5,(a.v+b.v)*.5,(a.free+b.free)*.5)
   middles.set(key,m)
  }
  return m
 }
 function split(a,b,c,list,ab,bc,ca,level){
  const d=Math.max(ab,bc,ca)
  if(!d||level>24){
   tris.push(a.idx,b.idx,c.idx);return
  }
  if(d!==ab&&d===bc)return split(b,c,a,list,bc,ca,ab,level)
  if(d!==ab)return split(c,a,b,list,ca,ab,bc,level)
  const m=mid(a,b),mc=refine(m,c,list)
  split(a,m,c,list,refine(a,m,list),mc,ca,level+1)
  split(m,b,c,list,refine(m,b,list),bc,mc,level+1)
 }
 // A new outfit hides damage to another garment. Only a stroke
 // that passed through it can remain on exposed skin. Refit those
 // samples to the new bind surface so a looser shirt won't float them.
 const projections=new WeakMap()
 function onOutfit(mark){
  if(!mark.outfit||mark.region===0||mark.outfit===s.outfit&&(!mark.tights||mark.tights===s.tights))return mark.trace
  const prev=projections.get(mark.trace)
  if(prev?.version===index.version)return prev.points
  const old=dressFit(mark.outfit),now=dressFit(s.outfit)
  const points=mark.trace.map(p=>{
   // Keep damage in the coordinate system of the piece that carries
   // it. Only the cut at the high waistband changes the adjacent rows.
   const keep=mark.cloth&&retainedPiece(mark.outfit,mark.region,p[1],p[2],p[0],mark.tights)
   if(keep&&(old.hybrid===now.hybrid||mark.region!==3||p[1]<165||p[1]>221||p[2]>32))return p
   const power=keep?p[3]:throughPower(mark.i,p[3],mark.cloth)
   if(power<=0)return null
   if(mark.region>=5&&p[1]>358||mark.region<3&&p[1]>190)return mark.tights?[p[0],p[1],p[2],power]:p
   const current=index.refitPoint(mark.region,p)
   if(!current||current.fabric!==!!keep)return null
   return [...current.point,power]
  })
  projections.set(mark.trace,{version:index.version,points})
  return points
 }
 // Split heat and incision coverage at an actual cuff, neckline or
 // hem even when the brush is wider than the remaining strip of cloth.
 function panelAt(p,id){
  const {a,b,c,u,v}=p,w=1-u-v,rest=source.rest.array
  const coord=j=>rest[3*a+j]*u+rest[3*b+j]*v+rest[3*c+j]*w
  const shift=source.section.array
  return panelEdges(coord(0),coord(1),coord(2),id,s.outfit,
   shift[4*a+1]*u+shift[4*b+1]*v+shift[4*c+1]*w,p.y)>=0
 }
 // A stroke looping back through the same triangle has two separate
 // branches. Keep adjacent samples together even on irregular polylines.
 function neighbours(a,b){
  return a.mark===b.mark&&(!a.slit||a.plane||b.from<=a.from+a.len+.035)
 }
 const localHits=[],offsets=[]
 function measure(p,candidates){
  // Neighbouring faces can have different candidate lists. Test the
  // actual point first so both copies of an edge see identical branches.
  const list=localHits,{x,y,z}=p,id=candidates[0].id
  let n=0
  for(const seg of candidates){
   if(!relevant(seg,x,y,z,0))continue
   const bounds=seg.mark.limits
   if(bounds&&(y<bounds[0]||y>bounds[1]))continue
   const d=near(seg,x,y,z)
   if(d>seg.width)continue
   list[n]=seg;offsets[n++]=d
  }
  const coverage=id===0?locks.weight(p.a,p.b,p.c,p.u,p.v):-1
  if(!n){
   p.h=p.heat=p.mask=p.pull=p.ux=p.uz=p.wall=p.owner=0
   p.bone=p.force=p.kind=p.ratio=p.cloth=p.at=p.width=0
   p.hair=coverage>0
   return
  }
  // Independent traces are contiguous in the region bucket. The common
  // case of a single stroke does not need to allocate any sample list.
  let end=1
  while(end<n&&neighbours(list[end-1],list[end]))end++
  if(coverage>0||end===n){
   sampleTrace(p,list,0,n,coverage,p)
  }else{
   let used=0
   for(let i=0;i<n;){
    while(end<n&&neighbours(list[end-1],list[end]))end++
    const sample=strokes[used]??={}
    sampleTrace(p,list,i,end,coverage,sample)
    if(sample.mask||sample.heat||sample.pull)used++
    i=end;end++
   }
   if(!used)sampleTrace(p,list,0,0,coverage,p)
   else{
    mergeContacts(p,strokes,used)
    if((used>1||p.bank)&&p.at>0&&p.at+365>frameTime){
     // Retain only live crossings, not a copy of the whole patch.
     p.cross=Array.from({length:used},(_,j)=>({...strokes[j]}))
    }
   }
  }
  if(p.bank)openings.prepare(p)
 }
 function sampleTrace(p,list,start,end,coverage,out){
  const {x,y,z}=p
  out.entry=false;out.wall=0
  let h=0,bone=0,heat=0,mask=0,ux=0,uz=0,owner=0
  let cloth=0,ratio=0,kind=0,force=0,at=0,widest=0,pull=0
  let panel,current=null,closest=Infinity
  const onLock=coverage>0,fringeWeight=soft(Math.abs(coverage)*3.75)
  for(let j=start;j<end;j++){
   const seg=list[j],d=offsets[j]
   const {a,b,id,mark,i}=seg
   if(id===0&&mark.hair!=null&&onLock!==mark.hair)continue
   if(id===0&&mark.hair==null&&mark.p===0&&fringeWeight>.01)noteHeadLayer(mark,onLock)
   if(mark.outfit&&id&&((id===3)||(id<3?y<182:y<340||s.tights||mark.tights))){
    panel??=p.panel??=panelAt(p,id)
    if(panel!==seg.cloth&&!mark.grasp)continue
    if(seg.cloth&&!retainedPiece(mark.outfit,id,y,z,x,mark.tights))continue
   }
   if(seg.open&&!onLock){
    // The moving bank owns the whole slit, including its original
    // centre. Keep underlying marks separate so they survive closing.
    openings.note(p,seg,d,list[start])
    continue
   }
   if(mark.grasp){
    // An elastic tent around the contact. Vertices at a fixed rim
    // retain their exact positions, including split UV charts.
    const t=d/seg.width
    const weight=onLock?lockPull(seg,d,x,y,z):(1-soft((t-.063)/.937))/(1+5.28*t*t)
    pull=Math.max(pull,weight)
    continue
   }
   const k=clamp01(((x-a[0])*seg.dx+(y-a[1])*seg.dy+(z-a[2])*seg.dz)*seg.inv)
   let power=lerp(a[3],b[3],k)
   // Several segments of a single stroke can reach the same point.
   // A cortical stop or a flat groove gives them the same depth, but
   // opening time and width must follow the closest point on the curve.
   // Otherwise the end of each sample imprints a dotted line.
   const samePath=seg.slit&&current===mark&&Math.abs(power-force)<.034
   if(samePath&&d>=closest)continue
   if(onLock){
    const v=lockImpact(seg,d,k,x,y,z,power)
    if(!v.fall)continue
    heat=Math.max(heat,v.thermal)
    if(!samePath&&mask>v.fall||current&&i===5&&kind!==7)continue
    closest=d;current=mark;force=power;h=v.h;mask=v.fall;ratio=v.ratio
    kind=mark.etch?-2:[1,3,4,5,6,7,8,2][i]
    at=seg.slit?lerp(seg.t0,seg.t1,k):0
    continue
   }
   const fabric=seg.cloth?1:0
   const rg=.5+.23*Math.sin(2.7*x+.73*y+.46*z)+.19*Math.sin(.74*x-.66*y+.9*z)
   if(mark.etch){
    // Keep the footprint tied to the wetted material. The textile
    // thins first; only the remaining dose reaches the backing.
    const reach=mark.reach*(.57+.43*Math.sqrt(power))
    const u=Math.max(0,d+.74*(rg-.5))/reach
    const strength=power*(1-soft((u-.21)/.91))
    if(strength>mask){
     current=mark;cloth=fabric;kind=-2;mask=strength;ratio=u;force=power
     h=fabric?.76*strength+1.24*throughPower(17,strength,true):
      1.95*strength**1.41-.14*Math.sin(u*9)*strength
    }
    continue
   }
   if(i===5){
    const radius=9+8.2*power
    const drift=fabric?1.12*Math.sin(.51*x+.11*z)+.89*Math.sin(y*.57-.21*x)+1.4*(rg-.5):.84*rg
    const temp=power*(1-soft((d+drift-radius*.18)/(radius*.84)))
    if(temp>0&&temp>heat){heat=temp;if(!mask)cloth=fabric}
    continue
   }
   if(i===2||i===3){
    const u=d/seg.width
    const lash=mark.stripe==='lash'
    const v=mark.stripe?Math.max(0,u+.034*(rg-.5)):0
    const wale=lash?.82*(1-soft(v*1.41))+.49*Math.exp(-(((v-.48)/.17)**2)):.68*(1-soft(v))
    const q=mark.stripe?-wale*power:(i===2?-1:-2)*(1-soft(u))
    if(mark.stripe&&!mask&&Math.abs(q)>-heat)h=(lash?-.41:.38)*wale*power
    if(heat<=0&&Math.abs(q)>-heat){heat=q;if(!mask)cloth=fabric}
    continue
   }
   const closed=stitchClosure(mark,(seg.from+k*seg.len)/Math.max(.01,seg.length))
   power*=1-.94*closed
   const ax=seg.plane?x:lerp(a[0],b[0],k),az=seg.plane?z:lerp(a[2],b[2],k)
   const finger=(id===1||id===2)&&y>282||id>=5&&y>546
   let radius,tip=1,along=seg.from+k*seg.len,fraction=k
   if(seg.slit){
    let total=seg.length
    if(seg.plane){
     const v=seg.plane
     total=2.38*v.radius*v.f
     along=clamp(v.radius*1.14-v.dir*(x-mark.x),0,total)
     fraction=along/Math.max(total,.001)
     power=.43+.56*soft((total-along)/Math.max(4,v.radius*.67))
    }
    const slit=slitProfile(i,power,total,along,x,y,z,finger)
    radius=slit[0];tip=slit[1]
    if(seg.plane)tip=soft((total-along)/2.7)
   }else radius=(i===4?3.87:i===6?3.31:i===1?1.59:2.24)*(finger?.53:1)
   if(mark.cleaver)radius*=2.32
   radius*=1-.76*closed
   // The signed indentation and its paint share one boundary. Noise
   // shifts the lip only a fraction of its width, never an entire cut.
   const jag=(i===4?.044:i===6?.52:i===1?.62:i===7?.125:.037)*(rg-.5)
   const dist=Math.max(0,d+jag),edge=dist-radius
   const feather=seg.slit?.135+.086*power:i===1?.58:1.42
   const fringe=(1-soft((edge+.04)/feather))*(.14+.86*Math.sqrt(tip))
   if(fringe<=0)continue
   // Plane samples use the material point itself as the axis. Its
   // local thickness and incidence are independent of blade travel.
   const anatomy=seg.livePlane?(p.anatomy??=cutAnatomy(id,x,y,z,ax,az)):cutAnatomy(id,x,y,z,ax,az)
   const u=dist/radius
   const rim=(seg.slit?.038+.066*power:i===1?.181:.33)*Math.exp(-(((u-1.06)/.21)**2))*fringe
   const fall=seg.slit?Math.sqrt(tip)*(1-soft((u-(.1+.29*power))/(.96-.28*power))):1-soft((u-.29)/.73)
   const limit=anatomy.thickness*(finger?.47:1)
   const level=throughPower(i,power,fabric)
   let deep=i===0?.82*soft(level/.32)+Math.max(0,Math.min(limit,3.45)-.82)*soft((level-.32)/.33)+
    Math.max(0,limit-3.45)*soft((level-.65)/.31):
    i===7?limit*.83*level:i===4?.86*limit:i===6?limit:i===1?1.48:2.42
   if(fabric)deep=.44+.54*power+(i===1?0:deep*soft(level/.31))
   // Match the opening to the first actual surface on this side.
   // Front-wall depth is shared by the original stroke and spread banks.
   const inside=id===3&&seg.internal
   const layer=inside?wallEntry(x,y,z,level):0
   const gap=layer||(inside?organs.aperture(x,y,z,i,level):0)
   if(layer&&i===0)deep=wallBladeDepth(level,deep)
   deep*=1-.96*closed
   const desired=fall*deep*(.966+rg*.068)-rim
   const nearBone=level>0&&!gap?anatomy.cortex:Infinity
   const blend=seg.slit?1.1:0
   const fillet=blend?Math.max(0,blend-Math.abs(desired-nearBone))**2/(4*blend):0
   const stop=Math.min(desired,nearBone)-fillet
   if(!samePath&&(stop<h&&h>0||h<=0&&stop<=0&&mask>fringe))continue
   current=mark;closest=d
   h=stop;mask=fringe
   const window=gap>0&&fall>.56&&closed<.41
   out.entry=window
   out.wall=gap?Math.sign(z||1)*Math.min(.77,Math.max(0,gap-.47)*.68/Math.max(.1,deep)):0
   bone=anatomy.incidence*(seg.slit?soft((desired-nearBone+.47)/1.81):soft((desired-nearBone+.13)/.56))
   cloth=fabric;ratio=u;kind=i===0?1:i===7?2:i===1?3:0;force=power
   at=seg.slit?lerp(seg.t0,seg.t1,fraction):0
   widest=seg.slit?radius:0
   if(limbs[id]&&!finger){
    const cx=bindX(id,y),den=Math.max(.01,Math.hypot(ax-cx,az))
    ux=(ax-cx)/den;uz=az/den;owner=id
   }else{ux=uz=owner=0}
  }
  if(list[0].id===0){
   // Fade both sides into the intact hairline. A nearby eye and a
   // strand passing in front of it must not share a brush sample.
   h*=fringeWeight;pull*=fringeWeight;mask*=fringeWeight;heat*=fringeWeight
   p.hair=onLock
  }
  if(!onLock&&heat>0&&!mask)h=cloth?1.06*soft((heat-.54)/.41)-.36*Math.sin(heat*8)*soft(heat/.52):
   .35*heat*heat-.12*Math.sin(x*1.8+y*.67)*heat
  // A cross-section and the exterior share a fixed rim. Fade every
  // displacement there, including short thermal strokes which have
  // no shaft direction. The flat chart of the section stays welded.
  if(p.free<.25){const k=soft(4*p.free);h*=k;pull*=k}
  if(h||pull){
   const id=list[0].id
   const planes=id===3?trunk.cuts:limbs[id]?rig[id].cuts:neckJoint.planes
   for(const m of planes){
    const k=soft((Math.abs(y-m.y)-.003)/1.34)
    h*=k;pull*=k
   }
  }
  out.pull=pull;out.h=h;out.bone=bone;out.heat=heat;out.mask=mask;out.ux=ux;out.uz=uz;out.owner=owner
  out.cloth=cloth;out.ratio=ratio;out.kind=kind;out.force=force;out.at=at;out.width=widest
 }
 // Once the front has passed all three vertices, distance to a plane
 // is independent of progress over this entire triangle. Retain its
 // subdivision and barycentrics, but resample the moving lip and clock.
 function advancePlane(saved,seg,ax,bx,cx){
  if(!seg.livePlane||saved.list.length!==1)return false
  const old=saved.list[0],prev=old.plane,f=seg.plane
  if(!old.livePlane||prev.dir!==f.dir||prev.radius!==f.radius||prev.f>f.f||
     old.mark.y!==seg.mark.y||old.mark.x!==seg.mark.x||
     old.step!==seg.step||old.width!==seg.width||old.id!==seg.id)return false
  const last=f.dir>0?Math.min(ax,bx,cx):Math.max(ax,bx,cx)
  if(f.dir*(last-seg.mark.x)<sawFront(prev.f)*f.radius)return false
  saved.list[0]=seg
  // Behind the moving front the tip falloff, force and width envelope
  // all reach a plateau. Test the *last* corner, and keep resampling if
  // the stroke clock could still affect even one point of this face.
  const span=2.38*f.radius*prev.f
  const along=Math.max(0,f.radius*1.14-f.dir*(last-seg.mark.x))
  if(span>=2*lipReach&&span-along>=Math.max(lipReach,.67*f.radius)&&
     old.internal===seg.internal&&old.cloth===seg.cloth&&old.mark.outfit===seg.mark.outfit&&
     !old.mark.sutures?.length&&!seg.mark.sutures?.length&&
     !old.mark.limits&&!seg.mark.limits&&
     Math.max(old.t0,seg.t0,lerp(old.t0,old.t1,along/span),
      lerp(seg.t0,seg.t1,along/(2.38*f.radius*f.f)))+262<frameTime)return true
  for(const p of saved.points)measure(p,saved.list)
  saved.detail=!s.detail
  return true
 }
 function construct(segments){
  const F=index.triangles
  const hits=new Map(),list=[]
  // Bucket by mesh region first. Long strokes on the leg should
  // never scan those same segments for the face or opposite arm.
  const buckets=new Map()
  for(const segment of segments){
   if(!buckets.has(segment.id))buckets.set(segment.id,[])
   buckets.get(segment.id).push(segment)
  }
  let n=0,t=0
  let planes
  const point=(i,a,b,c,u,v)=>{
   const k=3*i
   let free=border[weld[i]]===-2?0:1
   // Leave the matching, independently textured section contour intact.
   for(const m of planes)if(Math.abs(bind[k+1]-m.y)<.003)free=0
   return sample(bind[k],bind[k+1],bind[k+2],a,b,c,u,v,free)
  }
  for(const block of index.bins()){
   const pool=buckets.get(block.id)
   if(!pool)continue
   const {min:lo,max:hi}=block.material
   const group=pool.filter(q=>q.x1>=lo.x&&q.y1>=lo.y&&q.z1>=lo.z&&q.x0<=hi.x&&q.y0<=hi.y&&q.z0<=hi.z)
   if(!group.length)continue
   planes=block.id===3?trunk.cuts:limbs[block.id]?rig[block.id].cuts:neckJoint.planes
   for(const j of block.list){
    const a=F[j],b=F[j+1],c=F[j+2]
    if(source.section.array[4*a+3]>.5)continue
    const ax=bind[3*a],ay=bind[3*a+1],az=bind[3*a+2]
    const bx=bind[3*b],by=bind[3*b+1],bz=bind[3*b+2]
    const cx=bind[3*c],cy=bind[3*c+1],cz=bind[3*c+2]
    const x=(ax+bx+cx)/3,y=(ay+by+cy)/3,z=(az+bz+cz)/3
    const r=Math.sqrt(Math.max((ax-x)**2+(ay-y)**2+(az-z)**2,(bx-x)**2+(by-y)**2+(bz-z)**2,(cx-x)**2+(cy-y)**2+(cz-z)**2))
    list.length=0
    for(const seg of group)if(relevant(seg,x,y,z,r)&&near(seg,x,y,z)<=r+seg.width)list.push(seg)
    if(!list.length)continue
    const prev=history.get(j),saved=prev?.raw||prev
    if(saved&&saved.precision===precision&&(same(saved.list,list)||
       list.length===1&&advancePlane(saved,list[0],ax,bx,cx))){
     hits.set(j,saved);n+=saved.points.length;t+=saved.faces.length
     if(n>78000&&precision<5)return null
     continue
    }
    verts.length=tris.length=0;middles.clear()
    const A=point(a,a,b,c,1,0),B=point(b,a,b,c,0,1),C=point(c,a,b,c,0,0)
    split(A,B,C,list,refine(A,B,list),refine(B,C,list),refine(C,A,list),0)
    let touched=false
    for(let p=0;p<verts.length;p++){
     const v=verts[p];measure(v,list)
     if(v.bank||v.heat||v.mask||v.pull)touched=true
    }
    // Include the untouched half of a subdivided edge as well. A
    // boundary between the inset and the unchanged mesh is never a T.
    if(!touched&&tris.length===3)continue
    hits.set(j,{list:list.slice(),precision,points:verts.slice(),faces:tris.slice(),live:verts.some(p=>p.cross)})
    n+=verts.length;t+=tris.length
    if(n>78000&&precision<5)return null
   }
  }
  count=n;triCount=t
  return hits
 }
 // Attribute widths are fixed for a whole patch. Keeping the
 // interpolation in a typed, fixed-width loop avoids an inner loop
 // over components at every vertex as the edge advances.
 function copyField(name,start=0,end=count){
  const attr=working[name],src=source[name].array,dst=attr.array,size=attr.itemSize
  if(size===1){
   for(let j=start,k=3*j;j<end;j++,k+=3){
    dst[j]=weights[k]*src[parent[k]]+weights[k+1]*src[parent[k+1]]+weights[k+2]*src[parent[k+2]]
   }
  }else{
   for(let j=start,o=start*size,k=3*start;j<end;j++,k+=3,o+=size){
    const a=parent[k]*size,b=parent[k+1]*size,c=parent[k+2]*size
    const u=weights[k],v=weights[k+1],w=weights[k+2]
    dst[o]=u*src[a]+v*src[b]+w*src[c]
    dst[o+1]=u*src[a+1]+v*src[b+1]+w*src[c+1]
    if(size>=3)dst[o+2]=u*src[a+2]+v*src[b+2]+w*src[c+2]
    if(size>=4)dst[o+3]=u*src[a+3]+v*src[b+3]+w*src[c+3]
    for(let l=4;l<size;l++)dst[o+l]=u*src[a+l]+v*src[b+l]+w*src[c+l]
   }
  }
  markChanged(attr,end*size,start*size)
 }
 function markChanged(attr,end,start=0){
  attr.clearUpdateRanges();attr.addUpdateRange(start,end-start);attr.needsUpdate=true
 }
 // Only copy affected records. The unmodified stroke records remain
 // reusable when undo, healing or a change of layer opens the outline.
 function exposeIslands(faces){
  const F=index.triangles,inside=islands.inside
  let removed=0
  const on=i=>inside(bind[3*i],bind[3*i+1],bind[3*i+2])
  const corner=(i,a,b,c,u,v)=>sample(bind[3*i],bind[3*i+1],bind[3*i+2],a,b,c,u,v,1)
  for(const block of index.bins()){
   if(block.id!==3||block.material.max.y<islands.min||block.material.min.y>islands.max)continue
   for(const j of block.list){
    const a=F[j],b=F[j+1],c=F[j+2]
    if(source.section.array[4*a+3]>.5)continue
    let base=faces.get(j)
    if(!base){
     if(!on(a)&&!on(b)&&!on(c))continue
     verts.length=0
     corner(a,a,b,c,1,0);corner(b,a,b,c,0,1);corner(c,a,b,c,0,0)
     base={list:[],points:verts.slice(),faces:[0,1,2],live:false}
     count+=3;triCount+=3
    }
    let points=null
    for(let k=0;k<base.points.length;k++){
     const p=base.points[k]
     if(!inside(p.x,p.y,p.z))continue
     points??=base.points.slice()
     // Keep unshifted barycentric positions for the stencil and ray
     // test. No skin, clothing or earlier surface mark survives here.
     points[k]={...p,excised:true,entry:true,h:15,mask:1,kind:1,force:1,ratio:0,wall:0,
      at:0,pull:0,bone:0,heat:0,cloth:0,cross:null,bank:null}
     removed++
    }
    if(points)faces.set(j,{raw:base,list:base.list,points,faces:base.faces,live:base.live})
   }
  }
  return removed
 }
 // Attached fittings share the skin's material chart. Cull only triangles
 // whose pins have lost their cloth. Maintain one immutable copy per
 // geometry so opening a seam or undoing a stroke restores the same mesh.
 const fittings=new WeakMap()
 let islandRevision=0,contactRevision=0
 function clipFittings(g,pins,packed=false){
  let f=fittings.get(g)
  if(!f&&!stats.excised||!g.index?.count||!pins.length)return
  const index=g.index.array
  if(!f){
   f={faces:index.slice(),holes:new Uint8Array(g.attributes.position.count),revision:-1}
   fittings.set(g,f)
  }
  if(f.revision===islandRevision)return
  f.revision=islandRevision
  if(!stats.excised){
   index.set(f.faces);g.setDrawRange(0,index.length)
   g.index.needsUpdate=true;fittings.delete(g)
   return
  }
  const lost=(a,b,c,u,v,w)=>islands.inside(
   bind[a]*u+bind[b]*v+bind[c]*w,
   bind[a+1]*u+bind[b+1]*v+bind[c+1]*w,
   bind[a+2]*u+bind[b+2]*v+bind[c+2]*w)
  const {holes,faces}=f
  holes.fill(0)
  if(packed)for(let k=0;k<pins.length;k+=8){
   if(lost(pins[k+1],pins[k+2],pins[k+3],pins[k+4],pins[k+5],pins[k+6]))holes[pins[k]/3]=1
  }
  else for(const pin of pins){
   if(lost(pin.a,pin.b,pin.c,pin.u,pin.v,pin.w))holes.fill(1,pin.start/3,pin.end/3)
  }
  let n=0
  for(let i=0;i<faces.length;i+=3){
   const a=faces[i],b=faces[i+1],c=faces[i+2]
   if(holes[a]||holes[b]||holes[c])continue
   index[n++]=a;index[n++]=b;index[n++]=c
  }
  index.fill(0,n);g.setDrawRange(0,n)
  g.index.needsUpdate=true
 }
 function build(marks,active){
  islandRevision++;contactRevision++
  stats.loops=stats.excised=0
  if(generation!==index.version){
   generation=index.version;history.clear();recipes.clear();lastScale=1
  }
  const next=new Map()
  let area=0
  for(let j=0;j<marks.length;j++){
   const mark=marks[j]
   if(!mark.spatial||mark.cap||mark.globe||mark.cranial||mark.etchPart||!mark.trace?.length)continue
   const live=j>=marks.length-active,f=mark.plane
   const traceRaw=onOutfit(mark)
   if(!traceRaw)continue
   const openKey=openings.key(mark)
   const trace=openKey?bankCurve(traceRaw):traceRaw
   const slit=mark.i===0||mark.i===7
   const arcs=slit?strokeArc({trace},mark.trace):null,ages=slit&&!openKey&&s.motion?incisionClock.get(mark.trace):null
   const length=arcs?.at(-1)||0
   const fabric=mark.cloth??contactFabric({p:mark.p,region:mark.region,x:mark.x,y:mark.y,depthZ:mark.trace[0][2]})
   const key=[openKey,mark.stripe||'',mark.cleaver?1:0,mark.sutures?.map(v=>v.t+'/'+v.span).join('_')||'',mark.region,mark.p,mark.i,mark.limits||'',f?[mark.x,mark.y,f.radius,f.dir,f.f]:'',+live,+fabric,mark.outfit||'',mark.hair??'old',mark.tear||'',mark.reach||''].join(';')+';'
   for(let i=trace.length===1?0:1;i<trace.length;i++){
    const j=i?i-1:0,a=trace[j],b=trace[i]
    if(!a||!b)continue
    const from=arcs?.[j]||0,t0=ages?.[j]||0,t1=ages?.[i]||0
    // A long stroke only changes the last elastic span. Preserve
    // exactly the same profile as a full cold rebuild at its far end.
    const span=slit&&!f&&!openKey&&!mark.sutures?.length?Math.min(length,Math.max(2*lipReach,arcs[i]+lipReach)):length
    const cloth=fabric&&retainedPiece(mark.outfit,mark.region,mark.trace[i][1],mark.trace[i][2],mark.trace[i][0],mark.tights)
    const token=key+Number(cloth)+';'+span+';'+a+';'+b+';'+from+';'+t0+';'+t1
    if(next.has(token))continue
    let seg=recipes.get(token)
    if(!seg){
     seg=prepare(mark,a.slice(),b.slice(),from,span,t0,t1,cloth)
     seg.livePlane=!!(live&&f&&mark.i===7&&!seg.open&&mark.region!==0)
     seg.internal=visceralStroke(mark)||wallStroke(mark)
     if(seg.internal)organs.ensure()
     if(live)seg.step*=slit?1.52:1.78
    }
    next.set(token,seg)
    area+=(seg.len+1)*seg.width/(seg.step*seg.step)*(seg.open?.56:1)
   }
  }
  recipes=next
  const segments=Array.from(next.values())
  if(!segments.length){
   if(patch.visible)restore()
   lastScale=1;history.clear();return
  }
  mapSeams(index.triangles)
  // Quantized steps keep the rest of the model stable when one sample
  // is added. Do not lower precision on already committed strokes.
  precision=Math.max(1,2**(.5*Math.ceil(Math.log2(area/7000))))
  if(active)precision=Math.max(lastScale,precision)
  let faces
  do{
   faces=construct(segments)
   if(!faces)precision*=Math.SQRT2
  }while(!faces)
  lastScale=precision
  if(!faces.size){
   if(patch.visible)restore()
   history.clear();return
  }
  if(islands.prepare(segments)){
   stats.excised=exposeIslands(faces);stats.loops=islands.loops
  }
  const current=working
  reserve(count,triCount)
  const F=index.triangles,L=working.lesion.array,I=patch.geometry.index.array,R=working.trim.array
  let j=0,tr=0,first=count,end=0,i0=triCount,i1=0,from=count,to=0
  let rewrite=!patch.visible||faces.size!==history.size
  animating=false
  movingJoins.length=0
  openings.start();stats.spread=0;stats.portals=stats.excised
  stats.cortex=0;stats.depth=0;stats.heat=0;stats.cloth=0;stats.hair=0;stats.opening=0;stats.windows=0
  for(const [src,rec] of faces){
   const {points,faces:indices}=rec
   if(!history.has(src))rewrite=true
   const samePlace=current===working&&rec.start===j&&history.get(src)===rec
   if(!samePlace){from=Math.min(from,j);to=j+points.length}
   if(rec.list.some(e=>e.open)||rec.live)for(let m=0;m<points.length;m++){
    const p=points[m]
    if(p.bank)openings.add(p,j+m)
    if(p.cross){p.slot=j+m;movingJoins.push(p)}
   }
   if(!samePlace||rec.offset!==tr){
    i0=Math.min(i0,tr)
    for(const value of indices)I[tr++]=j+value
    i1=tr
    rec.offset=tr-indices.length
   }else tr+=indices.length
   if(!samePlace||rec.detail!==s.detail){
    first=Math.min(j,first);rec.start=j;rec.detail=s.detail
    rec.cortex=0;rec.depth=0;rec.heat=0;rec.cloth=0;rec.hair=0;rec.width=0;rec.time=0;rec.windows=0
    for(const p of points){
     const k=3*j
     parent[k]=p.a;parent[k+1]=p.b;parent[k+2]=p.c
     weights[k]=p.u;weights[k+1]=p.v;weights[k+2]=1-p.u-p.v
     L[j*4]=p.mask;L[j*4+1]=p.h;L[j*4+2]=p.bone;L[j*4+3]=p.heat
     shift[j]=!p.excised&&(s.detail||p.hair)?p.h:0
     pinch[j]=p.pull
     R[4*j]=p.hair?-1:p.cloth;R[4*j+1]=Math.min(p.ratio,3);R[4*j+2]=p.excised?21:p.entry?p.kind+10:p.kind;R[4*j+3]=p.force||-p.pull
     timeline[j]=p.bank||p.cross?0:p.at;openness[k]=p.mask;openness[k+1]=p.h;openness[k+2]=p.bone
     rec.time=Math.max(rec.time,p.at)
     if(p.entry)rec.windows++
     if(p.cloth)rec.cloth++
     if(p.hair&&(p.mask||p.heat||p.pull))rec.hair++
     if(p.width)rec.width=Math.max(rec.width,p.width*2)
     axis[j*2]=p.wall?2:p.ux;axis[j*2+1]=p.wall||p.uz
     stations[j]=p.owner?segmentAt(p.owner,p.y):null
     if(p.bone>.5)rec.cortex++
     rec.depth=Math.max(rec.depth,p.h);rec.heat=Math.max(rec.heat,p.heat)
     j++
    }
    end=j
   }else j+=points.length
   if(rec.time>0)animating=true
   stats.cloth+=rec.cloth;stats.hair+=rec.hair;stats.opening=Math.max(stats.opening,rec.width)
   stats.windows+=rec.windows
   stats.cortex+=rec.cortex
   stats.depth=Math.max(stats.depth,rec.depth);stats.heat=Math.max(stats.heat,rec.heat)
  }
  if(rewrite){
   // Sparse holes in the original buffer. Keep triangle ordering and
   // copy intact runs directly instead of probing a Map for every face.
   const holes=Uint32Array.from(faces.keys()).sort(),target=geo.index.array
   let dst=0,from=0
   for(const j of holes){
    if(j>from){target.set(F.subarray(from,j),dst);dst+=j-from}
    from=j+3
   }
   target.set(F.subarray(from),dst);dst+=F.length-from
   geo.index.needsUpdate=true;geo.setDrawRange(0,dst)
  }
  if(end>first){
   // Mask and depth can animate while UVs, material coordinates and
   // the rest of the immutable parent interpolation remain identical.
   if(to>from)for(const name of passive)copyField(name,from,to)
   markChanged(working.lesion,end*4,first*4);markChanged(working.trim,end*4,first*4)
  }
  patch.geometry.setDrawRange(0,triCount)
  if(i1>i0)markChanged(patch.geometry.index,i1,i0)
  stats.vertices=count;stats.triangles=triCount/3;patch.visible=true
  history=faces
  if(stats.hair){
   flyaways??=makeFlyaways(T,mesh)
   flyaways.select(working,count,pinch)
  }else flyaways?.clear()
  localHits.length=offsets.length=0
  verts.length=tris.length=0;middles.clear()
 }
 // Resolve the opening front in time without rebuilding the subdivision.
 // A short delay between contact and release makes a fine mark first,
 // then separates its lips. Endpoints and damped material stay narrow.
 function settle(t){
  animating=false
  const L=working.lesion.array,R=working.trim.array
  for(let j=0;j<count;j++){
   const at=timeline[j]
   if(!at)continue
   const k=3*j,l=4*j,u=R[l+1],saw=R[l+2]%10===2
   const duration=R[l]<0?186:saw?243:341
   const f=s.motion?soft((t-at-19)/duration):1
   if(f<1)animating=true
   else timeline[j]=0
   const width=lerp(saw?.208:.139,1,f)
   const fade=1-soft((u-width)/.245)*(1-f)
   L[l]=openness[k]*fade
   L[l+1]=openness[k+1]*(.015+.985*f)*fade
   L[l+2]=openness[k+2]*f*fade
   shift[j]=s.detail||R[l]<0?L[l+1]:0
  }
  // An opening front is local to its own stroke. At an intersection
  // the older cut must retain its depth while the new stroke unfolds.
  let keep=0,low=count,high=0
  for(const p of movingJoins){
   const list=p.cross,j=p.slot,l=4*j
   let fresh=false
   for(let i=0;i<list.length;i++){
    const q=list[i],r=inFlight[i]??={}
    Object.assign(r,q)
    if(!q.at)continue
    const saw=q.kind===2
    const f=s.motion?soft((t-q.at-19)/(saw?243:341)):1
    if(f===1)continue
    fresh=true
    const fade=1-soft((q.ratio-lerp(saw?.208:.139,1,f))/.245)*(1-f)
    r.mask*=fade;r.h*=(.015+.985*f)*fade;r.bone*=f*fade
    r.entry=r.entry&&r.h>2.24&&r.mask>.61
   }
   if(fresh){animating=true;movingJoins[keep++]=p}
   else p.cross=null
   if(p.bank)p.preview=fresh?(p.preview??{}):null
   const out=fresh?(p.preview||mergeResult):p
   if(fresh)mergeContacts(out,inFlight,list.length)
   L[l]=out.mask;L[l+1]=out.h;L[l+2]=out.bone
   shift[j]=s.detail?out.h:0
   axis[2*j]=out.wall?2:out.ux;axis[2*j+1]=out.wall||out.uz
   stations[j]=out.owner?segmentAt(out.owner,p.y):null
   R[l]=out.cloth;R[l+1]=Math.min(out.ratio,3);R[l+2]=out.entry?out.kind+10:out.kind
   R[l+3]=out.force||-p.pull
   low=Math.min(low,j);high=Math.max(high,j+1)
  }
  movingJoins.length=keep
  if(high>low){
   working.trim.addUpdateRange(4*low,4*(high-low))
   working.trim.needsUpdate=true
  }
  markChanged(working.lesion,count*4)
 }
 // Wound triangles share many source vertices. Inspect each distinct
 // parent once, including the welded normal used for depth. The last
 // uploaded patch remains resident until a source, frame or tool changes.
 let woundMemo=null
 function stablePatch(rows){
  const P=source.position.array,N=source.normal.array
  let m=woundMemo
  if(!m){
   const set=new Set(),frames=new Map(),B=working.bindPoint.array
   for(let j=0;j<count;j++){
    const k=3*j
    for(let i=k;i<k+3;i++){
     set.add(parent[i])
     if(weld[parent[i]]>=0)set.add(weld[parent[i]])
    }
    if(stations[j]&&shift[j]){
     const id=stations[j].row,y=Math.floor(B[k+1])
     frames.set(id+'/'+y,{id,y})
     frames.set(id+'/'+(y+1),{id,y:y+1})
    }
   }
   const slots=Int32Array.from(set,i=>3*i)
   m=woundMemo={slots,frames:[...frames.values()],points:new Float32Array(slots.length*6)}
  }
  let same=!!m.ready
  for(const f of m.frames){
   const r=rows[f.id]?.[f.y]
   if(!r){if(f.present)same=false;f.present=false;continue}
   if(!f.present||f.c!==r.c||f.s!==r.s||f.ct!==r.ct||f.st!==r.st||f.cp!==r.cp||f.sp!==r.sp){
    same=false;f.present=true;f.c=r.c;f.s=r.s;f.ct=r.ct;f.st=r.st;f.cp=r.cp;f.sp=r.sp
   }
  }
  const data=m.points
  if(same){
   let i=0
   for(const k of m.slots){
    if(Math.abs(data[i++]-P[k])+Math.abs(data[i++]-P[k+1])+Math.abs(data[i++]-P[k+2])>.009||
       Math.abs(data[i++]-N[k])+Math.abs(data[i++]-N[k+1])+Math.abs(data[i++]-N[k+2])>.0003){
     same=false;break
    }
   }
  }
  if(!same){
   let i=0
   for(const k of m.slots){
    data[i++]=P[k];data[i++]=P[k+1];data[i++]=P[k+2]
    data[i++]=N[k];data[i++]=N[k+1];data[i++]=N[k+2]
   }
   m.ready=true
  }
  return same
 }
 let settledHeat=0,thermalPatch=false,lastCinch=-1
 function update(rows,revision,t){
  frameTime=t??performance.now()
  const hasActions=typeof actions!=='undefined'
  const rawPreview=hasActions?actions.preview:null
  const preview=rawPreview?.some(m=>m.globe||m.cranial)?rawPreview.filter(m=>!m.globe&&!m.cranial):rawPreview
  const streaming=preview?.length&&preview.every(m=>m.i===5&&m.trace?.length&&(m.spatial||m.cap))
  const transient=!streaming&&preview?.length
  const key=index.version+'/'+openings.revision+'/'+revision+'/'+Number(s.detail)+'/'+(transient?actions.revision:0)
  const rebuild=key!==last
  if(rebuild){
   woundMemo=null
   last=key
   if(transient&&preview.some(m=>m.i===7&&m.plane&&m.region===3&&m.y>111&&m.y<pelvicEnd))organs.primeSaw()
   build(transient?s.marks.concat(preview):s.marks,transient?preview.length:0)
   settledHeat=stats.heat
  }
  if(patch.visible&&lastCinch!==source.cinch.version){
   if(source.cinch.version)copyField('cinch')
   lastCinch=source.cinch.version
  }
  const changed=nozzle.update(streaming?preview:null,streaming?actions.revision:-1,rebuild)
  if(patch.visible&&(changed||rebuild)&&(nozzle.count||thermalPatch)){
   copyField('warmth')
   thermalPatch=nozzle.count>0
  }
  stats.heat=Math.max(settledHeat,nozzle.peak)
  if(!patch.visible)return
  const live=movingJoins.length>0
  if(animating){
   settle(frameTime)
   if(stats.windows)contactRevision++
  }
  const altered=openings.update(working,shift,axis,stations,stats,live)
  if(altered)contactRevision++
  const stretch=hasActions?actions.tension:null
  if(!simulation.webBudget||live||animating||altered||stretch||stats.hair||preview?.length||
     hasActions&&actions.grip||trunk.bands.some(articulated)||count>160000)woundMemo=null
  else if(stablePatch(rows)){
   if(simulation.profile)simulation.profile.cacheWounds++
   return
  }
  copyField('normal');copyField('position')
  const P=working.position.array,B=working.bindPoint.array
  stats.stretch=stretch?Math.hypot(stretch.x,stretch.y,stretch.z):0
  for(let j=0;j<count;j++){
   if(stretch&&pinch[j]){
    // A lock is a group of strands with sliding space between them.
    // Only a little traction reaches the scalp at its base.
    const w=pinch[j]*(working.trim.array[4*j]<-.5?.064:1)
    P[3*j]+=stretch.x*w;P[3*j+1]-=stretch.y*w;P[3*j+2]+=stretch.z*w
   }
   const h=shift[j]
   if(h===0)continue
   const k=3*j,station=stations[j]
   if(axis[2*j]===2){
    const d=bodyShift(B[k+1]),depth=h*axis[2*j+1]
    if(hanging(d)){
     const axis=bodyVector(arcNormal,d,0,0,depth,false,B[k+1])
     P[k]-=axis.x;P[k+1]-=axis.y;P[k+2]-=axis.z
    }else if(turned(d)){
     const m=d.frame.m.elements
     P[k]-=depth*m[6];P[k+1]-=depth*m[7];P[k+2]-=depth*m[8]
    }else P[k+2]-=depth
    continue
   }
   if(station){
    const table=rows[station.row],y=B[k+1],i=Math.floor(y)
    const r=table[i],v=table[i+1]||r
    if(r){
     const u=axis[2*j],z=axis[2*j+1],f=y-i
     const tx=r.ct*u-r.st*z,tz=r.st*u+r.ct*z
     const wx=v.ct*u-v.st*z,wz=v.st*u+v.ct*z
     P[k]-=h*lerp(r.c*tx+r.s*r.sp*tz,v.c*wx+v.s*v.sp*wz,f)
     P[k+1]-=h*lerp(r.s*tx-r.c*r.sp*tz,v.s*wx-v.c*v.sp*wz,f)
     P[k+2]-=h*lerp(r.cp*tz,v.cp*wz,f)
     continue
    }
   }
   const A=3*weld[parent[k]],D=3*weld[parent[k+1]],C=3*weld[parent[k+2]]
   const u=weights[k],v=weights[k+1],w=weights[k+2],src=source.normal.array
   const nx=u*src[A]+v*src[D]+w*src[C]
   const ny=u*src[A+1]+v*src[D+1]+w*src[C+1]
   const nz=u*src[A+2]+v*src[D+2]+w*src[C+2]
   const d=h/Math.max(.01,Math.sqrt(nx*nx+ny*ny+nz*nz))
   P[k]-=nx*d;P[k+1]-=ny*d;P[k+2]-=nz*d
  }
  flyaways?.pose(working,t??performance.now(),hairFrame.value,hasActions&&actions.grip)
 }
 // Interpolate the same attributes used for the stencil pass. A ray
 // touching the rolled rim must not select an organ behind opaque skin.
 const query=makeTriangleQuery(T)
 const rc=new T.Raycaster(),A=new T.Vector3(),B=new T.Vector3(),C=new T.Vector3(),uv=new T.Vector3()
 function through(q,camera){
  if(!stats.portals||!patch.visible||!q.world||q.region!==3)return null
  rc.ray.origin.copy(camera.position)
  rc.ray.direction.subVectors(q.world,camera.position).normalize()
  const hits=[]
  query.cast(patch,rc,hits)
  if(!hits.length)return null
  const h=hits.reduce((a,v)=>v.distance<a.distance?v:a),{a,b,c}=h.face
  const pos=working.position
  T.Triangle.getBarycoord(patch.worldToLocal(h.point.clone()),
   A.fromBufferAttribute(pos,a),B.fromBufferAttribute(pos,b),C.fromBufferAttribute(pos,c),uv)
  const read=(attr,k)=>uv.x*attr[4*a+k]+uv.y*attr[4*b+k]+uv.z*attr[4*c+k]
  const L=working.lesion.array,R=working.trim.array
  if(read(R,2)<=(s.detail?6.1:11)||read(L,0)<=.61||read(L,1)<=2.24)return null
  const contact=organs.contact(rc)
  if(!contact||contact.point.distanceTo(q.world)>59||organs.wall.occludes(rc,contact.point))return null
  return contact
 }
 function warm(){
  if(index.triangles)mapSeams(index.triangles)
 }
 // Archive the exact indexed surface used in this generation, including
 // refinements shared by adjacent strokes. The caller must copy it before
 // the next update, which can reuse the same patch buffers.
 function replacement(offset){
  return patch.visible&&generation===index.version?history.get(offset):undefined
 }
 function sourceCorner(i){
  const k=i*3,j=weights[k]>weights[k+1]?k:k+1
  return parent[weights[j]>=weights[k+2]?j:k+2]
 }
 // Use the undeepened surface for a collision rim. The recessed
 // texture patch is already displaced towards the cavity contents.
 function windowFrame(i,o,n){
  const pt=source.position.array,nm=source.normal.array
  o.setScalar(0);n.setScalar(0)
  for(let j=3*i;j<3*i+3;j++){
   const k=3*parent[j],w=weights[j]
   o.x+=pt[k]*w;o.y+=pt[k+1]*w;o.z+=pt[k+2]*w
   n.x+=nm[k]*w;n.y+=nm[k+1]*w;n.z+=nm[k+2]*w
  }
  n.normalize()
 }
 return {update,patch,stats,warm,through,clipFittings,windowFrame,insideIsland:islands.inside,get windowRevision(){return contactRevision},openings,onOutfit,replacement,sourceCorner,get flyaways(){return flyaways}}
}

// Microstructure is evaluated in the undeformed mesh. It cannot swim
// over the surface when the camera, the light or a joint moves.
const tissueCells=`
vec2 tissueCell(vec2 p){
 vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
 q+=dot(q,q.yzx+33.33);
 return fract((q.xx+q.yz)*q.zy);
}
vec2 cellsAt(vec2 p){
 vec2 base=floor(p),v=fract(p),d=vec2(4.);
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
  vec2 g=vec2(float(i),float(j));
  vec2 r=g+(.13+.74*tissueCell(base+g))-v;
  float n=dot(r,r);
  d.y=min(d.y,max(d.x,n));d.x=min(d.x,n);
 }
 return sqrt(d);
}
`
const tissueShader=`
varying vec4 effect,weaveDamage;
${tissueCells}
// Fabric breaks along two yarn directions. A hot spot first fades
// the dye, curls the edge, then leaves a granular ash rim and backing.
// No skin blister, lipid or bone palette is applied to the textile.
float paintFabric(vec2 uv,vec4 q,inout vec3 c,inout float wet,inout float relief,float style){
 vec4 info=weaveDamage;
 float k=clamp(q.x,0.,1.),d=info.y;
 float h=max(0.,q.y);
 float fleck=mottling(uv*.84),grain=mottling(uv*4.21);
 vec2 tex=vec2(uv.x*.96+.17*uv.y,uv.y-.21*uv.x)+.17*fleck;
 float warp=sin(tex.x*13.6+sin(tex.y*.82));
 float weft=sin(tex.y*16.8+.92*fleck);
 float texel=clamp(1.-length(fwidth(tex))*.98,0.,1.);
 float thread=smoothstep(.53,.96,max(warp,weft))*texel;
 float amount=clamp(max(k,abs(q.w)*4.),0.,1.);
 // Two finish families sharing the garment's original colour.
 float stretch=step(1.5,style);
 vec3 yarn=mix(c,vec3(.44,.394,.336),.64);
 float fibreX=smoothstep(.66,.94,warp)*smoothstep(.42,.72,mottling(vec2(tex.x*2.5,tex.y*.11)));
 float fibreY=smoothstep(.72,.96,weft)*smoothstep(.49,.79,mottling(vec2(tex.x*.15,tex.y*2.5)));
 float bridge=max(fibreX,fibreY)*texel;
 float gloss=.016;
 if(info.z<-.4){
  float dose=clamp(k+(.29*(grain-.5)+.16*(fleck-.5))*smoothstep(.07,.32,k),0.,1.);
  float erosion=smoothstep(.24,.74,dose-.23*bridge);
  float fray=thread*(1.-smoothstep(.019,.16,abs(.53-dose)));
  vec3 base=mix(c,c*.46+yarn*.45,smoothstep(.05,.43,dose));
  vec3 backing=mix(vec3(.37,.181,.148),vec3(.222,.05,.051),smoothstep(.68,.98,dose));
  c=mix(base,backing*(.62+.66*fleck),erosion)+.24*fray*yarn;
  wet=mix(wet,.35,dose);relief+=.104*fray-.093*erosion;
  return amount;
 }
 if(q.w<0.){
  float pressure=clamp(-q.w,0.,1.);
  c*=1.-.29*pressure;
  c+=yarn*pressure*thread*.13;
  relief-=.036*pressure*weft;
 }
 if(k>.001){
  float edge=abs(d-.98);
  float fibre=thread*(.59+.41*step(.48,grain));
  float loose=smoothstep(.37,.92,d)*fibre;
  float lining=smoothstep(.18,.70,h);
  vec3 fold=c*(.51+.21*grain);
  vec3 backing=mix(vec3(.025,.019,.032),.11*c,.45);
  backing+=.053*yarn*thread;
  float split=smoothstep(.058,.32,h);
  vec3 slit=mix(fold,backing,split);
  float serrated=info.z>1.5?.22:.064;
  float ragged=(1.-smoothstep(.12,.49,edge))*smoothstep(.22,.87,grain+serrated*weft);
  slit=mix(slit,yarn*(.68+.64*grain),clamp(loose*.85+ragged*.42,0.,1.));
  slit+=.12*yarn*(1.-smoothstep(.092,.26,edge));
  // A broken facing can show the next surface down inside a deep cut.
  float gap=smoothstep(1.02,1.81,h)*(1.-loose*.74);
  vec3 beneath=mix(vec3(.185,.069,.049),vec3(.063,.012,.019),smoothstep(1.21,3.81,h));
  slit=mix(slit,beneath*(.78+.29*fleck),gap);
  // A few unbroken yarns connect the two lips. The selvage of a
  // stretch garment draws back faster than a woven cotton edge.
  float span=bridge*(.84-.53*stretch)*(.93-.67*gap)*(.26+.74*smoothstep(.02,.67,d));
  slit=mix(slit,yarn*(.79+.44*fleck),span);
  relief+=.083*span;
  relief+=k*(.085*fibre+.092*ragged-.064*lining);
  c=mix(c,slit,k);
 }
 if(q.w>.002){
  float halo=mottling(uv*.24);
  float hot=clamp(q.w*(.81+.22*halo+.13*fleck)+(.22*grain+.05*weft-.1)*smoothstep(.2,.62,q.w),0.,1.);
  float faded=smoothstep(.025,.37,hot),scorch=smoothstep(.21,.64,hot);
  float ember=smoothstep(.41,.72,hot),hole=smoothstep(.704,.84,hot);
  float ash=1.-smoothstep(.024,.127,abs(hot-.7));
  float fray=(.22+.78*thread)*ash;
  vec3 stain=mix(c,vec3(.293,.161,.065)*(.68+.53*halo),.76*faded);
  stain=mix(stain,vec3(.074,.032,.017)*(.6+.76*fleck),scorch);
  vec3 coal=vec3(.008,.009,.013)*(.66+1.21*grain+.71*thread);
  stain=mix(stain,coal,ember);
  // An eroded warp or weft can fail before the other. Dark backing
  // and narrow intact thread bridges are still visible between holes.
  float decay=mottling(tex*vec2(.36,1.42))*.51+.49*mottling(tex*vec2(1.42,.36));
  float pores=hot+.36*(decay-.5)+.15*(grain-.5)-.035*thread;
  float lost=smoothstep(.73,.855,pores)*smoothstep(.62,.86,q.w);
  float rim=1.-smoothstep(.024,.116,abs(pores-.79));
  float net=bridge*(1.-smoothstep(.86,1.1,pores))*(1.-.74*stretch);
  vec3 under=vec3(.021,.014,.023)*(.67+.71*fleck);
  vec3 lining=mix(vec3(.142,.081,.056),vec3(.049,.027,.026),smoothstep(.77,1.02,hot));
  vec3 inside=mix(under,lining,.36+.46*decay);
  inside+=vec3(.192,.147,.094)*net;
  stain=mix(stain,under,hole*(1.-fray));
  stain=mix(stain,inside,lost);
  float seal=stretch*rim*smoothstep(.46,.89,hot);
  gloss+=.52*seal;
  stain+=vec3(.074,.049,.026)*seal;
  relief+=.13*net*hole+.12*rim-.086*lost;
  stain+=vec3(.227,.186,.136)*fray*(.42+.73*grain)*(1.-.49*stretch);
  stain+=vec3(.137,.114,.096)*ash*step(.69,grain);
  relief+=.17*fray+.09*(grain-.55)*ember+.033*thread*scorch;
  c=mix(c,stain,smoothstep(.008,.161,q.w));
 }
 wet=mix(wet,gloss,amount);
 return amount;
}
float paintTissue(vec3 p,vec4 q,inout vec3 c,inout float sheen,inout float relief,float style,float fabricAmount){
 float k=clamp(q.x,0.,1.),h=q.y;
 vec2 uv=vec2(.88*p.x+.37*p.z,p.y+.215*p.z);
 float fog=mottling(.38*uv),grain=mottling(uv*3.8)-.5;
 float weight=max(k,smoothstep(.004,.115,abs(q.w)));
 if(showDetail<.5){
  float v=.2*grain+.6*fog+.15;
  vec3 cool=mix(vec3(.066,.053,.089),vec3(.278,.213,.296),v);
  c=mix(c,cool,max(k,.76*min(1.,abs(q.w)*1.62)));
  relief=0.;sheen=0.;return weight;
 }
 if(fabricAmount>.48)return paintFabric(uv,q,c,sheen,relief,style);
 if(weaveDamage.z<-.4){
  float loss=clamp(k*(.86+.29*fog+.36*grain),0.,1.);
  vec3 margin=mix(c,vec3(.84,.509,.43),.52);
  vec3 tissue=mix(vec3(.55,.144,.094),vec3(.257,.041,.048),smoothstep(.5,.96,loss));
  c=mix(c,mix(margin,tissue,smoothstep(.22,.67,loss)),smoothstep(.012,.45,loss));
  relief+=loss*(.1*grain-.14);sheen=mix(sheen,.34,loss);
  return weight;
 }
 if(q.w<0.){
  float x=abs(q.w);
  float fleck=mottling(uv*1.23);
  float band=clamp(x*(.63+.34*fog+.31*fleck),0.,1.);
  vec3 bruise=mix(vec3(.498,.202,.129),vec3(.114,.028,.082),smoothstep(.14,.78,band));
  c=mix(c,bruise,band*.92);relief+=.069*fleck*band;
  if(x>1.)c=mix(c,vec3(.06,.04,.038),smoothstep(1.,1.62,x));
 }
 float warmth=0.;
 if(q.w>0.){
  float level=clamp(q.w*(.84+.23*fog+.105*grain+.095*mottling(1.18*uv)),0.,1.);
  vec2 v=uv+vec2(fog,.37*mottling(uv*.57))*.94;
  vec2 blister=cellsAt(v*vec2(.54,.47));
  vec2 chip=cellsAt(v*vec2(.237,.294)+.64*grain);
  float blisterD=1.-smoothstep(.062,.287,blister.x);
  warmth=level;
  float cook=smoothstep(.165,.593,level);
  float charred=smoothstep(.52,.877,level+.091*grain);
  float cracks=1.-smoothstep(.009,.072,chip.y-chip.x);
  float fissure=(1.-smoothstep(.001,.063,blister.y-blister.x))*.46;
  float gloss=blisterD*cook*(1.-charred);
  float fibres=.5+.5*sin(v.x*4.8+fog*3.+v.y*.65+grain);
  vec3 warm=mix(c*vec3(.94,.588,.48),vec3(.493,.086,.047),smoothstep(.04,.43,level));
  vec3 toasted=mix(vec3(.357,.092,.033),vec3(.112,.022,.014),smoothstep(.33,.708,level));
  toasted*=.79+.26*fog+.135*fibres+.17*grain;
  toasted+=gloss*vec3(.189,.095,.041);
  vec3 coal=mix(vec3(.016,.011,.014),vec3(.051,.036,.029),fog+.22*grain);
  coal*=.72+.58*chip.x+.37*grain;
  coal=mix(coal,vec3(.004,.002,.003),clamp(cracks+fissure,0.,1.));
  coal+=vec3(.113,.031,.005)*cracks*(1.-charred*.78)*smoothstep(.35,.74,fog);
  vec3 tone=mix(mix(warm,toasted,cook),coal,charred);
  c=mix(c,tone,smoothstep(.012,.216,level));
  relief+=cook*(.033*fibres+.119*gloss+.034*grain)+charred*(.18*chip.x-.095*cracks-.07*fissure+.051*grain);
  sheen=mix(sheen,.16+.45*gloss,cook)*(1.-charred*.96);
 }
 if(k>.001){
  // Alternating pale margin, dermis, lobulated subcutaneous layer,
  // a narrow fascia and oriented muscle fibres with a cortical floor.
  vec2 globule=cellsAt(.73*uv+.65*fog);
  float layer=h+.11*(fog-.46)+grain*.067;
  float lipid=1.-smoothstep(.145,.52,globule.x);
  float depth=max(0.,layer)*(.962+.11*fog);
  float strand=.5+.5*sin(uv.x*7.8+.98*uv.y+3.*fog+.32*grain);
  float tendon=1.-smoothstep(.019,.094,abs(sin(.68*uv.x+.13*uv.y+fog*.96)));
  vec3 margin=mix(c*.78,vec3(.462,.073,.075),.39+.22*fog);
  vec3 dermis=mix(vec3(.641,.149,.127),vec3(.394,.035,.054),.37+.26*fog+.28*grain);
  vec3 lipidTone=mix(vec3(.474,.156,.073),vec3(.852,.454,.185),lipid*.86+.16*fog);
  vec3 muscle=mix(vec3(.139,.008,.021),vec3(.356,.031,.044),.54*strand+.29*fog+.11*grain);
  muscle+=vec3(.17,.059,.038)*tendon;
  vec3 wall=mix(margin,vec3(.859,.482,.349),smoothstep(-.29,-.048,layer));
  wall=mix(wall,dermis,smoothstep(.002,.213,layer));
  wall=mix(wall,lipidTone,smoothstep(.63,.91,depth));
  wall=mix(wall,vec3(.58,.284,.198),smoothstep(1.62,1.86,depth));
  wall=mix(wall,muscle,smoothstep(1.83,2.24,depth));
  // Extra depth in front of the pectoral fascia, in the same material
  // coordinates as the three-dimensional layers in the chest study.
  if(p.z>3.&&p.y>125.&&p.y<168.){
   vec2 patchUV=vec2((abs(p.x-314.)-17.62-.047*(p.y-148.))/15.46,
    (p.y-148.8)/(p.y<148.8?22.42:17.95));
   float extra=9.38*sqrt(max(0.,1.-dot(patchUV,patchUV)))*smoothstep(3.,14.,p.z);
   if(extra>.01){
    float b=(depth-.79)/(extra+1.2);
    float spoke=abs(sin(7.*atan(patchUV.y,patchUV.x+.0001)+.6*fog));
    vec3 lobule=mix(vec3(.429,.157,.124),vec3(.718,.33,.235),lipid*.68+.32*fog);
    lobule+=vec3(.226,.19,.15)*(1.-smoothstep(.04,.147,spoke));
    vec3 plane=mix(lipidTone,lobule,smoothstep(.224,.48,b));
    plane=mix(plane,vec3(.71,.431,.36),smoothstep(.81,.92,b));
    plane=mix(plane,muscle,smoothstep(.967,1.066,b));
    wall=mix(wall,plane,smoothstep(.83,1.34,depth)*smoothstep(0.,1.82,extra));
   }
  }
  wall*=1.-.325*smoothstep(.073,3.24,depth);
  wall*=1.-.288*(1.-smoothstep(.028,.238,abs(depth-.5)));
  float vein=smoothstep(.7,.99,mottling(vec2(.96*uv.x,.23*uv.y)));
  float stria=sin(uv.x*8.21+uv.y*.367+fog*4.1+grain*.54);
  vec3 bone=mix(vec3(.494,.279,.156),vec3(.966,.805,.56),.5+fog*.32+.22*grain+.12*stria);
  bone*=1.-.16*vein;
  wall=mix(wall,vec3(.093,.006,.015),smoothstep(.01,.33,q.z));
  float overlap=clamp(q.z+.079*grain+.06*(fog-.49),0.,1.);
  wall=mix(wall,vec3(.184,.039,.018),.72*overlap);
  wall=mix(wall,bone,smoothstep(.084,1.,overlap));
  relief+=k*(.023*grain+.032*strand+.054*lipid*(1.-smoothstep(.87,2.4,depth)))*(1.-q.z*.63);
  // Heat continues over the existing inset. Sheltered tissue darkens
  // more slowly while the exposed rim chars at the surrounding rate.
  float exposure=warmth*(1.-.24*smoothstep(.42,8.2,depth));
  wall*=mix(vec3(1.),vec3(.65,.45,.33),smoothstep(.12,.5,exposure));
  wall=mix(wall,c,smoothstep(.33,.8,exposure)*(1.-q.z*.54));
  if(weaveDamage.z>.01){
   vec3 openWall=wall;
   // Light does not reach the floor of a narrow opening as readily.
   // Keep the margin close to the adjacent skin and taper the dark line.
   float edge=weaveDamage.y;
   float narrow=1.-smoothstep(.62,.97,weaveDamage.w);
   float fold=1.-smoothstep(.64,1.16,edge);
   float seam=1.-smoothstep(-.01,.41,abs(edge-.99));
   vec3 crease=vec3(.124,.012,.021)*(.81+.49*fog);
   vec3 lip=mix(c*.891,dermis,.31+.33*fold);
   lip+=vec3(.034,.016,.011)*seam*grain;
   wall=mix(lip,wall,smoothstep(.12,.53,depth));
   wall=mix(wall,crease,clamp(.69*narrow*fold+.23*fold,0.,.92)*(1.-q.z));
   wall*=mix(1.,.74+.17*overlap,smoothstep(.43,2.28,h));
   wall=mix(wall,c,smoothstep(.96,1.34,edge)*.74);
   wall=mix(openWall,wall,smoothstep(.01,.92,weaveDamage.z));
  }
  c=mix(c,wall,k);
  sheen=mix(sheen,(.31+.19*fog-.31*q.z)*(1.-smoothstep(.39,.81,exposure)),k);
 }
 return weight;
}
`
