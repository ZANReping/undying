// A scalpel line stays in the mesh's material coordinates. A widened
// line has the same end points, stroke depth and surface ownership.
// Only the width changes. Drag previews are never written into a save.
// Single throws compress the lips only in their own neighbourhood.
// Keep the original cut and pull data intact for later thread removal.
function stitchClosure(mark,t){
 if(!mark.sutures?.length)return 0
 let k=0
 for(const stitch of mark.sutures){
  const reach=Math.abs(t-stitch.t)/Math.max(.0001,stitch.span)
  k=Math.max(k,1-footSoft(.28,1,reach))
 }
 return k
}
function spreadLimit(m,length,level){
 const tiny=m.p>=7,torso=m.region===3&&(m.p===3||m.p===4)
 const span=torso?22.6:tiny?2.13:m.region===0?4.9:m.region<3?5.63:9.42
 const base=torso?3.12:1.33
 const surface=m.cloth?.31:.26
 return Math.min(span,base+length*.435)*(surface+(1-surface)*footSoft(.15,.99,level))
}
function spreadEnvelope(t){
 // Finite slopes at both tips. The central arc opens first.
 const f=clamp(t,0,1)
 const q=4*f*(1-f)
 return q*(1.09-.09*q)
}
// A new pull loads the grabbed lip first. As the two tips tighten, the
// opposite edge follows. Save a unit direction in bind coordinates and
// an arclength fraction, so rotations and changes of view do not move it.
function spreadLoad(peel,ratio,t,x,y,z,d){
 if(!peel||peel.length!==4||d<.001)return 1
 const side=clamp((x*peel[0]+y*peel[1]+z*peel[2])/d,-1,1)
 const reach=1-.204*(t-peel[3])**2
 return (1.035-(1-side)*(.119+.174*(1-ratio)))*reach
}
// Simplify only the support curve of an open bank. Retain every bend,
// depth change and material break in the original saved polyline.
function bankCurve(trace){
 if(trace.length<4||trace.some(p=>!p))return trace
 const out=[trace[0]]
 let l=0
 while(l<trace.length-1){
  const a=trace[l]
  let r=l+2
  for(;r<trace.length;r++){
   const b=trace[r],x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],d=x*x+y*y+z*z
   if(d>58||d<.001)break
   let straight=true
   for(let i=l+1;i<r;i++){
    const c=trace[i],u=c[0]-a[0],v=c[1]-a[1],w=c[2]-a[2]
    const t=clamp((x*u+y*v+z*w)/d,0,1)
    if((x*t-u)**2+(y*t-v)**2+(z*t-w)**2>.067||Math.abs(c[3]-lerp(a[3],b[3],t))>.019){straight=false;break}
   }
   if(!straight)break
  }
  l=r-1;out.push(trace[l])
 }
 return out
}
// Merge independent passes in material space. A stroke contributes
// once at its nearest section. A continuous band about the deepest
// pass rounds the junction without summing depths through a hard stop.
// Reuse the same operation for static cuts, moving lips and fresh strokes.
function mergeContacts(out,layers,count){
 let high=-Infinity,mask=0,sum=0,pull=0,wide=0,at=0,entry=false,portal=false
 let heat=0,warm=0,mark=0
 for(let i=0;i<count;i++){
  const q=layers[i]
  if(q.heat>0?heat<q.heat:heat<=0&&q.heat<heat){
   heat=q.heat;warm=q.h;mark=q.cloth
  }
  mask=Math.max(mask,q.mask);sum+=q.mask
  pull=Math.max(pull,q.pull);wide=Math.max(wide,q.width);at=Math.max(at,q.at)
  entry=entry||q.entry;portal=portal||q.portal
  if(q.mask||q.fold)high=Math.max(high,q.h)
 }
 const band=.196+Math.min(.89,Math.max(0,high)*.148)
 let weight=0,h=0,bone=0,ratio=0,force=0,kind=0,cloth=0
 let ux=0,uz=0,owner=0,wall=0
 if(high>-Infinity)for(let i=0;i<count;i++){
  const q=layers[i]
  if(!(q.mask||q.fold))continue
  const t=(high-q.h)/band
  if(t>=1)continue
  const w=(1-t)*(1-t)*(1+2*t)*Math.max(.00001,q.mask,q.fold||0)
  weight+=w
  h+=w*q.h;bone+=w*q.bone;ratio+=w*Math.min(3,q.ratio)
  force+=w*q.force;kind+=w*q.kind;cloth+=w*q.cloth
  ux+=w*q.ux;uz+=w*q.uz;wall+=w*q.wall
  if(q.owner)owner=q.owner
 }
 // A translucent rim should meet the next rim smoothly, without a
 // second dark outline or a second full displacement at the crossover.
 mask+=.42*(1-mask)*Math.min(1,sum-mask)
 const inv=weight?1/weight:0
 const width=weight?Math.sqrt(ux*ux+uz*uz):0
 out.ux=width>1e-8?ux/width:0;out.uz=width>1e-8?uz/width:0
 out.owner=width>1e-8?owner:0;out.wall=wall*inv
 out.mask=mask;out.bone=bone*inv;out.pull=pull;out.heat=heat
 out.cloth=weight?cloth*inv:mark;out.force=force*inv;out.ratio=ratio*inv
 out.kind=kind*inv;out.width=wide;out.at=at;out.portal=!!portal;out.entry=!!entry
 out.h=weight?h*inv:warm
 if(weight&&heat>0&&mask<.35)out.h=lerp(warm,out.h,footSoft(0,.35,mask))
}

function makeOpenings(organs){
 let active=null,version=0,nextId=0,changed=false,windows=0,baseWindows=0
 const serial=new WeakMap(),points=[]
 // Display positions may change every frame. Coordinates across the
 // incision change only when its source triangles change.
 let lookup=new Float64Array(0),stale=true
 function value(mark){
  return active?.mark===mark?active.amount:clamp(Number(mark.spread)||0,0,1)
 }
 function deform(mark,amount,peel=mark.peel){
  const prev=value(mark)
  if(prev!==amount||peel!==active?.peel)changed=true
  active={mark,peel,amount:clamp(amount,0,1)}
  if(!!prev!==!!active.amount)version++
 }
 function end(keep){
  if(!active)return
  const {mark,amount,peel}=active
  if(keep){
   if(amount>.012){
    mark.spread=Math.round(amount*1000)/1000
    if(peel)mark.peel=peel.map(x=>Math.round(x*10000)/10000)
   }else{delete mark.spread;delete mark.peel}
  }
  active=null
  if(!!amount!==!!value(mark))version++
  changed=true
 }
 function key(m){
  if(!value(m)||m.i!==0||m.hair||m.grasp||m.cap||m.trace?.length<2)return 0
  if(!serial.has(m))serial.set(m,++nextId)
  return serial.get(m)
 }
 function note(p,seg,d,branch){
  // A point may lie in the travel of several independently held
  // openings. Choose the nearest segment of each mark, not of the set.
  let bank=p.bank
  while(bank&&bank.branch!==branch)bank=bank.next
  if(bank&&bank.d<=d)return
  if(!bank)bank=p.bank={branch,next:p.bank}
  const a=seg.a
  bank.seg=seg;bank.d=d
  bank.f=clamp(((p.x-a[0])*seg.dx+(p.y-a[1])*seg.dy+(p.z-a[2])*seg.dz)*seg.inv,0,1)
 }
 // Refine the entire possible travel once, and precompute the material
 // properties at each point. Subsequent pointer motion changes a few
 // scalar fields without splitting triangles or rescanning the body.
 function prepare(p){
  let valid=null
  for(let b=p.bank;b;){
   const next=b.next
   if(prepareBank(p,b)){b.next=valid;valid=b}
   b=next
  }
  p.bank=valid
 }
 function prepareBank(p,b){
  const {seg,d,f}=b,{mark:m,a,id,from,length,cloth}=seg
  const along=from+f*seg.len,t=along/Math.max(.001,length)
  const closed=stitchClosure(m,t)
  const power=lerp(a[3],seg.b[3],f)*(1-.94*closed),level=throughPower(0,power,cloth)
  const fine=(id===1||id===2)&&p.y>282||id>=5&&p.y>546
  const wave=spreadEnvelope(t),base=slitProfile(0,power,length,along,p.x,p.y,p.z,fine)
  const span=spreadLimit(m,length,power)*wave*(1-closed)
  base[0]*=(m.cleaver?2.32:1)*(1-.76*closed)
  if(d>base[0]+span*1.07+2.7)return false
  const x=a[0]+f*seg.dx,z=a[2]+f*seg.dz
  const anatomy=cutAnatomy(id,p.x,p.y,p.z,x,z)
  const inside=id===3&&seg.internal
  const layer=inside?wallEntry(p.x,p.y,p.z,level):0
  const gap=layer||(inside?organs.aperture(p.x,p.y,p.z,0,level):0)
  const limit=anatomy.thickness*(fine?.47:1)
  const shallow=Math.min(limit,3.45)
  const deep=.82*footSoft(0,.32,level)+(shallow-.82)*footSoft(.32,.65,level)+
    Math.max(0,limit-3.45)*footSoft(.65,.96,level)
  const reach=cloth?.44+.54*power+deep*footSoft(0,.31,level):deep
  const strength=layer?wallBladeDepth(level,reach):reach
  const cortex=gap?Infinity:anatomy.cortex
  const density=1+.026*Math.sin(.54*p.x+.19*p.y-.35*p.z)+.013*Math.sin(.36*p.x-.49*p.y+.7*p.z)
  let free=footSoft(0,.25,p.free)
  for(const plane of id===3?trunk.cuts:limbs[id]?rig[id].cuts:neckJoint.planes)free*=footSoft(.003,1.34,Math.abs(p.y-plane.y))
  b.rx=p.x-x;b.ry=p.y-a[1]-f*seg.dy;b.rz=p.z-z;b.t=t
  b.amplitude=span*density;b.mark=m;b.base=base[0];b.tip=Math.sqrt(base[1])
  b.power=power;b.cloth=cloth?1:0;b.free=free;b.cortex=cortex;b.incidence=anatomy.incidence
  b.deep=strength*(1-.96*closed);b.gap=gap;b.travel=gap?Math.sign(p.z||1)*Math.min(.8,Math.max(0,gap-.51)*.73/Math.max(.1,strength)):0
  b.x=0;b.z=0
  if(limbs[id]&&!fine){
   const cx=bindX(id,p.y),size=Math.max(.01,Math.hypot(x-cx,z))
   b.x=(x-cx)/size;b.z=z/size
   b.station=segmentAt(id,p.y)
  }
  return true
 }
 function start(){
  points.length=0;windows=0;baseWindows=0;changed=stale=true
 }
 function add(p,j){
  if(!p.bank||p.hair)return
  for(let b=p.bank;b;b=b.next){
   b.idx=j;b.parent=p
   points.push(b)
  }
  if(p.entry)baseWindows++
 }
 const activeFields=[],pool=[],junction={}
 function update(working,shift,axis,stations,stats,refresh){
  if(!points.length||(!changed&&!refresh))return
  changed=false
  const L=working.lesion.array,R=working.trim.array
  stats.windows=Math.max(0,stats.windows-baseWindows)
  windows=0
  if(stale){
   if(lookup.length<points.length*8)lookup=new Float64Array((points.length+1024)*8)
   for(let i=0,k=0;i<points.length;i++,k+=8){
    const b=points[i],inverse=b.d<.001?0:1/b.d
    lookup[k]=b.rx*inverse;lookup[k+1]=b.ry*inverse;lookup[k+2]=b.rz*inverse
    lookup[k+3]=b.t;lookup[k+4]=b.amplitude;lookup[k+5]=b.base;lookup[k+6]=b.d
    lookup[k+7]=b.tip
   }
   stale=false
  }
  let max=0,minIndex=Infinity,maxIndex=-1,mark,draw,pull,coefficient,n=0
  for(let i=0,u=0;i<points.length;i++,u+=8){
   const b=points[i]
   if(b.mark!==mark){
    mark=b.mark;draw=value(mark)
    pull=active?.mark===mark?active.peel:mark.peel
    coefficient=.119+.174*(1-draw)
   }
   const distance=lookup[u+6]
   let gain=draw*lookup[u+4]
   if(pull?.length===4&&distance>=.001){
    const side=clamp(lookup[u]*pull[0]+lookup[u+1]*pull[1]+lookup[u+2]*pull[2],-1,1)
    gain*=(1.035-(1-side)*coefficient)*(1-.204*(lookup[u+3]-pull[3])**2)
   }
   const span=lookup[u+5]+gain,edge=distance-span
   const j=b.idx,k=4*j,p=b.parent
   if(edge<=Math.max(.8,3*(.17+.096*gain))){
    const t=footSoft(0,2.75,gain),tip=lookup[u+7]
    // Roll the margin towards the light. A nearly vertical wall
    // separates the lifted edge from the recessed interior.
    const rim=Math.max(.18,Math.min(1.54,.17+gain*.096))
    const mask=(1-footSoft(-.07,.27+.52*t,edge))*(.14+.86*tip)
    const inset=Math.min(span*.84,.61+gain*.352)
    const fall=tip*footSoft(.17,-Math.max(.21,inset),edge)
    const near=edge> -5*rim&&edge<6*rim
    const fold=near?(.13+.74*t)*Math.exp(-(((edge-.24*rim)/rim)**2))*tip:0
    const desired=fall*b.deep-fold
    const ridge=near?.18*t*Math.exp(-(((edge-.99*rim)/rim)**2)):0
    const h=(Math.min(b.cortex,desired)-ridge)*b.free
    const portal=b.gap>0&&fall>.58&&h>2.24&&mask>.61
    const stop=b.incidence*footSoft(-.47,1.34,desired-b.cortex)
    if(mask>.001||Math.abs(fold)+ridge>.001){
     const q=pool[n]??={pull:0,heat:0,at:0,width:0,kind:1}
     q.mask=mask;q.h=h;q.bone=stop;q.fold=fold+ridge
     q.cloth=b.cloth*(1-footSoft(.78,1.9,h));q.ratio=b.d/Math.max(.02,span)
     q.force=b.power;q.ux=b.x;q.uz=b.z;q.wall=b.travel
     q.owner=b.station?b.seg.id:0;q.entry=q.portal=portal
     activeFields[n++]=q
     max=Math.max(max,span*2)
    }
   }
   if(b.next)continue
   const base=p.preview||p
   if(!n&&!p.painted&&!base.entry)continue
   p.painted=n>0
   if(base.mask||base.heat||base.pull)activeFields[n++]=base
   if(n>1)mergeContacts(junction,activeFields,n)
   const out=n>1?junction:n?activeFields[0]:base
   n=0
   if(out.entry)windows++
   L[k]=out.mask;L[k+1]=out.h;L[k+2]=out.bone
   R[k]=out.cloth;R[k+1]=Math.min(3,out.ratio)
   R[k+2]=out.kind+(out.portal?20:out.entry?10:0);R[k+3]=out.force||-p.pull
   axis[2*j]=out.wall?2:out.ux;axis[2*j+1]=out.wall||out.uz
   stations[j]=out.owner?segmentAt(out.owner,p.y):null
   shift[j]=s.detail||out.wall?out.h:0
   minIndex=Math.min(j,minIndex);maxIndex=Math.max(j,maxIndex)
  }
  baseWindows=windows;stats.windows+=windows;stats.spread=max;stats.portals=windows+stats.excised
  if(maxIndex<minIndex)return
  for(const attr of [working.lesion,working.trim]){
   attr.addUpdateRange(4*minIndex,4*(maxIndex+1-minIndex))
   attr.needsUpdate=true
  }
  // The gate can move without any topology change. Invalidate only
  // contact samples, preserving the clothing cutout and the bank index.
  return true
 }
 return {deform,end,key,value,note,prepare,start,add,update,get revision(){return version},get active(){return active}}
}

// A chart wraps the *material* torso, not the camera projection. This
// keeps opposing surfaces separate and crosses the back seam without a
// special case for a path that starts on one side of it. The grid only
// determines connectivity. Final coverage is on the skin's own indexed
// triangles, including the fine subdivisions along the lips.
function makeSkinIslands(organs){
 const W=640,S=3,H=(organSliceEnd-112)*S,U=W/(2*Math.PI)
 let field,queue,low,high,minY,maxY,cells=0,loops=0
 const row=y=>Math.round((y-112)*S)
 const column=(x,z)=>Math.round(Math.atan2(.64*(x-314),z-1.37)*U+W)%W
 const left=i=>i%W?i-1:i+W-1
 const right=i=>(i+1)%W?i+1:i-W+1
 function entry(seg,x,y,z,power){
  if(power<=.74||y<=liningTop||y>=pelvicEnd)return false
  if(organs.aperture(x,y,z,seg.i,power))return true
  // Empty space between organs is still inside the lining. Measure the
  // path to that surface where there is no occupied depth tile.
  const wall=liningProfile(y)
  const dx=x-314,dz=z-1.37
  const r=Math.hypot(dx/wall.rx,dz/wall.rz)
  return Math.hypot(dx,dz)*(1-1/Math.max(1,r))<=organReach(seg.i,power)
 }
 function paint(seg){
  const {a,b,dx,dy,dz,len,mark,i}=seg
  const steps=Math.max(1,Math.ceil(len*3.6))
  for(let j=0;j<=steps;j++){
   const k=j/steps,x=a[0]+dx*k,y=a[1]+dy*k,z=a[2]+dz*k
   if(mark.limits&&(y<mark.limits[0]||y>mark.limits[1]))continue
   const closed=stitchClosure(mark,(seg.from+len*k)/Math.max(.01,seg.length))
   const power=throughPower(i,lerp(a[3],b[3],k)*(1-.94*closed),seg.cloth)
   if(!entry(seg,x,y,z,power))continue
   // The centre line reaches both tips. Only the finite, penetrating
   // core joins neighbouring strokes, never a spread preview or bruise.
   const radius=seg.slit?Math.max(.28,slitProfile(i,power,seg.length,seg.from+k*len,x,y,z)[0]*.55)*(mark.cleaver?2.32:1):i===4?2.11:1.82
   const v=row(y),u=column(x,z)
   const ry=Math.max(1,S*radius),rx=Math.max(1,clamp(U/Math.hypot(.64*(x-314),z-1.37),2,5.4)*radius)
   const top=Math.max(1,Math.ceil(v-ry)),bottom=Math.min(H-2,Math.floor(v+ry))
   low=Math.min(low,top);high=Math.max(high,bottom)
   for(let t=top;t<=bottom;t++){
    const w=Math.floor(rx*Math.sqrt(Math.max(0,1-((t-v)/ry)**2)))
    for(let h=u-w;h<=u+w;h++)field[t*W+(h+W)%W]=1
   }
  }
 }
 function fill(){
  let n=0
  function visit(i){
   if(!field[i]){field[i]=2;queue[n++]=i}
  }
  // Every point above and below the cuts can reach intact material.
  // A full transverse section also separates the two carriers.
  for(const m of trunk.cuts){
   const v=row(m.y)
   if(v>=low&&v<=high)field.fill(0,v*W,(v+1)*W)
  }
  const start=(low-1)*W,end=(high+2)*W
  for(let u=0;u<W;u++){visit(start+u);visit(end-W+u)}
  function walk(){
   for(let k=0;k<n;k++){
    const i=queue[k]
    if(i>=start+W)visit(i-W)
    if(i<end-W)visit(i+W)
    visit(left(i));visit(right(i))
   }
  }
  walk()
  minY=high;maxY=low
  for(let i=start+W;i<end-W;i++)if(!field[i]){
   n=0;visit(i);walk()
   // Ignore isolated subsample specks entirely inside a single kerf.
   if(n<9)continue
   loops++;cells+=n
   for(let j=0;j<n;j++){
    const a=queue[j],v=Math.floor(a/W)
    field[a]=3
    minY=Math.min(minY,v);maxY=Math.max(maxY,v)
   }
  }
  if(!cells)return
  // Extend one sample into the cut to meet the original outer lip.
  for(let i=(minY-1)*W;i<(maxY+2)*W;i++){
   if(field[i]===1&&(field[left(i)]===3||field[right(i)]===3||field[i-W]===3||field[i+W]===3))field[i]=4
  }
  minY=112+(minY-2)/S;maxY=112+(maxY+2)/S
 }
 function prepare(list){
  cells=loops=0
  let span=0
  const paths=[]
  for(const q of list){
   if(!q.internal||q.plane||q.mark.grasp||q.y0>pelvicEnd||q.y1<114||
      throughPower(q.i,Math.max(q.a[3],q.b[3]),q.cloth)<=.74)continue
   paths.push(q);span+=q.slit?q.len:q.width
  }
  if(paths.length<2||span<4)return false
  if(!field){field=new Uint8Array(W*H);queue=new Uint32Array(W*H)}
  else field.fill(0)
  low=H;high=0
  for(const q of paths)paint(q)
  if(high-low<2)return false
  fill()
  return !!cells
 }
 function inside(x,y,z){
  return y>=minY&&y<=maxY&&field[row(y)*W+column(x,z)]>=3
 }
 return {prepare,inside,get min(){return minY},get max(){return maxY},get loops(){return loops}}
}
