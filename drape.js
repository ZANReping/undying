// Preserve the scanned pleats and piping. Deform a low-frequency envelope
// first, then project the actual skirt vertices clear of both posed thighs.
// Only the correction is relaxed so the pleats are never averaged away.
function makeDrape(rest,bind,region,faces,p,N,src,patches,pool){
 const key=new Map(),ids=[],copy=[],mapping=new Int32Array(region.length)
 mapping.fill(-1)
 const layer=pool.take(Float32Array,region.length),weights=[],smooth=(a,b,x)=>{const u=clamp((x-a)/(b-a),0,1);return u*u*(3-2*u)}
 for(let i=0;i<region.length;i++){
  const k=i*3,by=bind[k+1]
  if(region[i]!==3||by<=205)continue
  const x=rest[k],z=rest[k+2],code=x+'/'+rest[k+1]+'/'+z
  const facing=x*.62*src[8*i+5]+z*src[8*i+7]
  const thickness=smooth(-12,16,facing)*smooth(225,257,by)
  if(key.has(code)){
   mapping[i]=key.get(code);copy.push(mapping[i],k)
   const h=mapping[i]/3
   layer[h]=Math.min(layer[h],thickness)
   continue
  }
  mapping[i]=k;key.set(code,k)
  // Deep points seal the hidden lining where the scan joined the
  // legs. Projecting these interior fans onto the outer cloth would
  // push narrow black triangles through the adjacent pleats.
  const shell=i<patientAsset.scanN?1:.13+.87*smooth(40,54,Math.abs(x))
  layer[i]=thickness*shell
  ids.push(k)
  weights.push(smooth(210,243,by)*shell)
 }
 const rows=pool.take(Int32Array,ids),w=pool.take(Float32Array,weights)
 const index=[],hood=new Map()
 const link=(a,b)=>{
  if(!hood.has(a))hood.set(a,new Set())
  hood.get(a).add(b)
 }
 for(const F of [faces,patches]){
  for(let j=0;j<F.length;j+=3){
   const a=mapping[F[j]],b=mapping[F[j+1]],c=mapping[F[j+2]]
   if(a<0||b<0||c<0)continue
   // Match the Y-down winding in nativeFaces. A hem can rotate past
   // ninety degrees. Comparing with a rest normal in the posed frame
   // would flip the shading back through the turned-up lining.
   if(F===patches&&Math.abs(rest[a])>51&&rest[a+1]>300){
    const x=rest[c]-rest[a],y=rest[c+1]-rest[a+1],z=rest[c+2]-rest[a+2]
    const u=rest[b]-rest[a],v=rest[b+1]-rest[a+1],w=rest[b+2]-rest[a+2]
    if((y*w-z*v)*rest[a]+(x*v-y*u)*rest[a+2]<0)index.push(a,b,c)
    else index.push(a,c,b)
   }else index.push(a,c,b)
   link(a,b);link(b,a);link(b,c);link(c,b);link(c,a);link(a,c)
  }
 }
 const tri=new Int32Array(index),seams=new Int32Array(copy),around=[],offsets=[]
 for(const k of ids){
  offsets.push(around.length)
  if(hood.has(k))around.push(...hood.get(k))
 }
 offsets.push(around.length)
 const neighbors=pool.take(Int32Array,around),start=pool.take(Int32Array,offsets)
 const rate=pool.take(Float64Array,rows.length)
 for(let i=0;i<rows.length;i++)rate[i]=.61/Math.max(1,start[i+1]-start[i])
 // Relax the unique cloth rows in a packed buffer. The scan's face
 // mapping is no longer needed after stitching, so reuse it for lookup.
 for(let i=0;i<rows.length;i++)mapping[rows[i]/3]=3*i
 for(let i=0;i<neighbors.length;i++)neighbors[i]=mapping[neighbors[i]/3]
 // Both scratch fields are overwritten before every fairing pass.
 // Neither survives a call to fit/project, including the normal pass.
 // Share the mesh batch so switching to fitted sleeves after a skirt
 // does not exhaust the fixed Wasm heap and disable acceleration.
 const width=3*rows.length,stage=pool.ops&&pool.transfer
 const fieldAt=i=>stage&&2*width<=stage.length?
  new Float32Array(stage.buffer,stage.byteOffset+i*width*4,width):pool.take(Float32Array,width)
 let correction=fieldAt(0),tmp=fieldAt(1)
 // Store the welded triangle corners as compact row numbers. The
 // relaxation scratch can accumulate normals once the pose is done.
 // Larger custom garments continue to use their full JS indices.
 const packed=pool.ops&&rows.length<=65535?pool.take(Uint16Array,tri.length):null
 if(packed)for(let i=0;i<tri.length;i++)packed[i]=mapping[tri[i]/3]/3
 let normals
 let left,right,amount=0
 const solids=[],capsules=pool.take(Float64Array,27)
 // Keep the projected offsets and the support surface identical. A
 // resting leg pair does not need a second cloth solve for the shadow.
 const lastSolid=new Float64Array(27),arc={},glide={}
 const reference=pool.take(Float32Array,3*rows.length),posed=pool.take(Float32Array,reference.length)
 let fitted=false,cached=false,panels,enforce
 function solid(x,y,z,dx,dy,dz,r,rolloff){
  const s={x,y,z,dx,dy,dz,r,rolloff,inv:1/(dx*dx+dy*dy+dz*dz),gx:0,gy:0,gz:0}
  solids.push(s)
  return s
 }
 function prepare(L,R){
  if(!fitted)fit()
  left=L;right=R
  amount=clamp((Math.max(Math.abs(L.x),Math.abs(L.z),Math.abs(R.x),Math.abs(R.z))-3)/48,0,1)
  solids.length=0
  // The two hip anchors and the tapered thigh axes have a small allowance
  // for the inner lining and the width of a creased fold.
  solid(289,274,-2,50,0,0,26.55,0)
  for(const id of [5,6]){
   const {a,b}=rig[id].main.edges[0],z=nodeHeight(id,a)
   const base=pelvisShift()
   const origin=undoBody({},base,a.x,a.y,z)
   const axis=bodyVector({},base,b.x-a.x,b.y-a.y,nodeHeight(id,b)-z,true,278)
   const s=solid(origin.x,origin.y,origin.z,axis.x,axis.y,axis.z,26.9,3.45)
   // At deep flexion the patellar surface rolls away from the straight
   // thigh axis. Use the same tangency as the skin and contact pads.
   const shin=rig[id].main.edges[1]
   if(!shin||s.dz<.32/Math.sqrt(s.inv)||shin.a.by!==392)continue
   const end=shin.b
   const v=bodyVector({},base,end.x-b.x,end.y-b.y,nodeHeight(id,end)-nodeHeight(id,b),true,278)
   const inv=1/Math.max(1,Math.hypot(v.x,v.y,v.z))
   const dot=clamp((s.dx*v.x+s.dy*v.y+s.dz*v.z)*Math.sqrt(s.inv)*inv,-1,1)
   if(dot>-.08)continue
   kneeCurve(arc,hingeSpan(false,false,b.by-a.by,end.by-b.by),Math.acos(dot))
   kneeArc(glide,arc,-arc.edge)
   const w=glide.dist*inv*footSoft(-.08,-.77,dot)
   s.gx=v.x*w;s.gy=v.y*w;s.gz=v.z*w
  }
 }
 function push(x,y,z,i,scale){
  const k=3*i,lining=1.87*layer[rows[i]/3]
  let px=x,py=y,pz=z
  for(let i=0;i<solids.length;i++){
   const s=solids[i],u=px-s.x,v=py-s.y,h=pz-s.z
   const t=clamp((s.dx*u+s.dy*v+s.dz*h)*s.inv,0,1)
   const dx=u-t*s.dx,dy=v-t*s.dy,dz=h-t*s.dz
   const d2=dx*dx+dy*dy+dz*dz,r=s.r-s.rolloff*t*t+lining
   if(d2>=r*r||d2<.001)continue
   const shift=(r/Math.sqrt(d2)-1)*scale
   px+=dx*shift;py+=dy*shift;pz+=dz*shift
  }
  correction[k]=px-x;correction[k+1]=py-y;correction[k+2]=pz-z
 }
 function fair(passes){
  for(let pass=0;pass<passes;pass++){
   for(let i=0;i<rows.length;i++){
    const k=3*i,end=start[i+1]
    let x=0,y=0,z=0
    for(let a=start[i];a<end;a++){
     const h=neighbors[a];x+=correction[h];y+=correction[h+1];z+=correction[h+2]
    }
    const f=rate[i]
    tmp[k]=.39*correction[k]+f*x;tmp[k+1]=.39*correction[k+1]+f*y;tmp[k+2]=.39*correction[k+2]+f*z
   }
   const previous=correction
   correction=tmp;tmp=previous
  }
 }
 // Fit a neutral lining once, in the same ankle-independent hip frame
 // even when changing clothes while seated or holding a leg up.
 function fit(){
  solid(289,274,-2,50,0,0,26.55,0)
  for(const d of [-1,1])solid(314+26*d,278,-3,-3.3*d,113.75,-7.64,26.9,3.45)
  for(let i=0;i<rows.length;i++){
   const k=rows[i],j=3*i
   const x=reference[j]=314+.964*rest[k],y=reference[j+1]=bind[k+1]
   const z=reference[j+2]=.94*rest[k+2]+3
   push(x,y,z,i,w[i])
  }
  fair(3)
  for(let i=0;i<rows.length;i++){
   const j=3*i
   reference[j]+=correction[j];reference[j+1]+=correction[j+1];reference[j+2]+=correction[j+2]
   // Keep the unloaded lining: contact depends on the final world pose.
  }
  fitted=true
 }
 function project(target){
  const output=target||p
  // A resting, displaced body still has small contact corrections in
  // its legs. Measure against the last solved cloth, not the last tick.
  // A new pull on the cloth or a leg always gets the exact fit.
  const base=pelvisShift()
  const displaced=base.x||base.y||base.z
  const settled=displaced&&(grab?.c?.id<3||!grab&&restIsland.quiet>=5)&&!trunk.cuts.length&&
   !rig[5].mark&&!rig[6].mark&&s.far!==false
  const carried=displaced&&holdsBody(grab)&&s.far!==false&&!trunk.cuts.length&&
   !rig[5].mark&&!rig[6].mark
  // Tiny corrections in a resting knee can otherwise trigger the full
  // lining solve throughout an arm drag. Always recompute the
  // support map at its exact pose and compare against the last solve.
  const remote=!target&&!displaced&&grab?.c?.id<3&&!turned(base)&&!trunk.cuts.length&&
   !legReflex.level&&!rig[5].mark&&!rig[6].mark&&s.far!==false
  const distant=!target&&simulation.webBudget&&!dialog.open&&grab?.c?.id<3&&
   !trunk.parts.length&&!legReflex.level&&!rig[5].mark&&!rig[6].mark&&
   (simulation.controls?.state.distance||0)>425
  const tolerance=settled?1.16:carried?.62:remote?.095:distant?.079:1e-8
  let reuse=cached,j=0
  for(const s of solids){
   for(const value of [s.x,s.y,s.z,s.dx,s.dy,s.dz,s.gx,s.gy,s.gz]){
    if(Math.abs(lastSolid[j++]-value)>tolerance)reuse=false
   }
  }
  const motion=smooth(.02,.29,amount)
  if(motion&&!reuse){
   j=0
   for(const s of solids){
    lastSolid[j++]=s.x;lastSolid[j++]=s.y;lastSolid[j++]=s.z
    lastSolid[j++]=s.dx;lastSolid[j++]=s.dy;lastSolid[j++]=s.dz
    lastSolid[j++]=s.gx;lastSolid[j++]=s.gy;lastSolid[j++]=s.gz
   }
   let k=0
   for(const s of solids){
    capsules[k++]=s.x;capsules[k++]=s.y;capsules[k++]=s.z
    capsules[k++]=s.dx;capsules[k++]=s.dy;capsules[k++]=s.dz
    capsules[k++]=s.inv;capsules[k++]=s.r;capsules[k++]=s.rolloff
   }
   // Build both parts of the lining on the first moving frame. An
   // extreme pose should not allocate new kernel buffers in a drag.
   if(!panels){
    panels=skirtPanels(reference,pool,capsules)
    enforce=hemStrain(rows,tri,rest,bind,start,pool)
   }
   panels.solve(left,right,solids,motion)
   panels.apply(posed)
   if(pool.ops){
    pool.ops.relaxCloth(posed.byteOffset,reference.byteOffset,w.byteOffset,layer.byteOffset,
     rows.byteOffset,start.byteOffset,neighbors.byteOffset,rate.byteOffset,capsules.byteOffset,
     correction.byteOffset,tmp.byteOffset,rows.length,motion)
   }else{
    for(let i=0;i<rows.length;i++){
     const j=3*i
     if(reference[j+1]<237)correction[j]=correction[j+1]=correction[j+2]=0
     else push(posed[j],posed[j+1],posed[j+2],i,w[i]*motion*.48)
    }
    fair(2)
    for(let i=0;i<rows.length;i++){
     const j=3*i
     posed[j]+=correction[j];posed[j+1]+=correction[j+1];posed[j+2]+=correction[j+2]
    }
   }
   // A full turn can twist the hem even with both knees extended.
   // Limit edge strain on turns as well as in deep flexion.
   if(turned(base)||solids[1].dy<.8/Math.sqrt(solids[1].inv)||solids[2].dy<.8/Math.sqrt(solids[2].inv)){
    enforce(posed)
    // Bearing can pull two adjacent pleats in different directions
    // as a knee crosses the hem. Reconcile the welded edge lengths
    // after contact as well, including during a full turn.
    if(panels.bearing(posed,solids))enforce(posed)
   }
  }
  cached=!!motion
  const field=motion?posed:reference
  for(let i=0;i<rows.length;i++){
   const k=rows[i],j=i*3
   if(bind[k+1]>224){
    output[k]=field[j];output[k+1]=field[j+1];output[k+2]=field[j+2]
   }
  }
  if(target){
   for(let i=0;i<seams.length;i+=2){
    const a=seams[i],b=seams[i+1]
    target[b]=target[a];target[b+1]=target[a+1];target[b+2]=target[a+2]
   }
   return
  }
  if(amount>.005&&packed&&pool.ops){
   pool.ops.drapeNormals(p.byteOffset,N.byteOffset,rows.byteOffset,rows.length,
    packed.byteOffset,packed.length,w.byteOffset,tmp.byteOffset,amount)
  }else if(amount>.005){
   normals??=new Float32Array(rest.length)
   for(let i=0;i<rows.length;i++){
    const k=rows[i]
    normals[k]=normals[k+1]=normals[k+2]=0
   }
   for(let i=0;i<tri.length;i+=3){
    const a=tri[i],b=tri[i+1],c=tri[i+2]
    const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2]
    const dx=p[c]-p[a],dy=p[c+1]-p[a+1],dz=p[c+2]-p[a+2]
    const u=y*dz-z*dy,v=z*dx-x*dz,w=x*dy-y*dx
    for(let j=i;j<i+3;j++){
     const h=tri[j];normals[h]+=u;normals[h+1]+=v;normals[h+2]+=w
    }
   }
   for(let i=0;i<rows.length;i++){
    const k=rows[i],x=normals[k],y=normals[k+1],z=normals[k+2]
    const l=Math.sqrt(x*x+y*y+z*z)
    if(l<.00001)continue
    const f=1/l,t=amount*w[i]*.83
    N[k]=lerp(N[k],x*f,t);N[k+1]=lerp(N[k+1],y*f,t);N[k+2]=lerp(N[k+2],z*f,t)
   }
  }
  for(let i=0;i<seams.length;i+=2){
   const a=seams[i],b=seams[i+1]
   for(let j=0;j<3;j++){p[b+j]=p[a+j];N[b+j]=N[a+j]}
  }
 }
 return {project,prepare}
}

// Articulate an inextensible, periodic lining. Each pleat keeps its
// authored offset from that lining as the hem rides up over a thigh.
// The same solved field is sampled for visible geometry and for support.
function skirtPanels(reference,pool,capsules){
 const cols=36,bands=14,count=cols*(bands+1),stride=3*cols
 const pos=pool.take(Float32Array,3*count),home=new Float32Array(pos.length)
 const seed=pool.take(Float32Array,pos.length),inv=pool.take(Float32Array,count),across=new Float32Array(count)
 const smooth=footSoft
 const xR=[42,44,47,49.4,51.5,53.7,55.3,56.9,58.2,59.2,60,61,61.8,62.6,63]
 const zR=[23.9,26.1,28.1,29.8,31.2,32.4,33.2,34,34.6,35.2,35.8,36.2,36.6,37,37.4]
 const index=(i,j)=>stride*j+3*((cols+i)%cols)
 const dz=j=>3.3+2.5*smooth(3,16,j)
 const ring=2*Math.PI/cols
 for(let j=0;j<=bands;j++)for(let i=0;i<cols;i++){
  const k=index(i,j),x=Math.sin(i*ring),z=Math.cos(i*ring)
  home[k]=314+x*xR[j];home[k+1]=207+10*j;home[k+2]=Math.max(-29.6,dz(j)+z*zR[j])
  inv[k/3]=smooth(.7,4,j)
  across[k/3]=smooth(-.91,.91,x)
 }
 // Constants of the material grid, shared by every relaxation pass.
 const settle=pool.take(Float64Array,count),fronts=new Float64Array(count),falloff=new Float64Array(count)
 for(let k=0,v=0;k<home.length;k+=3,v++){
  settle[v]=.004*(1.2-inv[v])+.059*smooth(-14,-29.5,home[k+2])
  fronts[v]=smooth(-28,33,home[k+2])
  falloff[v]=clamp((home[k+1]-216)/131,0,1)**2.38*smooth(-34,2,home[k+2])
 }
 const neutral=pool.take(Float32Array,count*3)
 for(let k=0;k<home.length;k+=3)for(let i=0;i<3;i++){
  const d=i===1?-1:1
  const u=home[k]-(i?314+d*26:289),v=home[k+1]-(i?278:274),h=home[k+2]+(i?3:2)
  const dx=i?-d*3.3:50,dy=i?113.75:0,dz=i?-7.64:0
  const t=clamp((dx*u+dy*v+dz*h)/(dx*dx+dy*dy+dz*dz),0,1)
  neutral[k+i]=Math.hypot(u-t*dx,v-t*dy,h-t*dz)+(i?3.45*t*t:0)
 }
 const pairs=[]
 function link(a,b,power){
  const x=home[b]-home[a],y=home[b+1]-home[a+1],z=home[b+2]-home[a+2]
  const u=inv[a/3],v=inv[b/3]
  if(u+v>.0001)pairs.push(a,b,Math.sqrt(x*x+y*y+z*z),power*u/(u+v),power*v/(u+v))
 }
 for(let j=0;j<=bands;j++)for(let i=0;i<cols;i++){
  const p=index(i,j)
  link(p,index(i+1,j),.98)
  if(j) {
   link(p,index(i,j-1),.98)
   link(p,index(i-1,j-1),.68);link(p,index(i+1,j-1),.68)
  }
  // Longer tethers damp abrupt bends without ironing out the folds.
  if(j>=3)link(p,index(i,j-3),.72)
  link(p,index(i+3,j),.45)
 }
 const E=pool.take(Float32Array,pairs)
 const points=reference.length/3
 const anchors=pool.take(Float32Array,points*8),influence=pool.take(Float32Array,points),shell=[]
 for(let v=0;v<points;v++){
  const k=v*3,x=reference[k]-314,y=reference[k+1]
  const z=reference[k+2]
  const t=clamp((y-207)/10,0,bands-.0001),j=t|0,f=t-j
  const rx=lerp(xR[j],xR[j+1],f),rz=lerp(zR[j],zR[j+1],f)
  const angle=Math.atan2(x/rx,(z-dz(t))/rz)
  const s=(angle/ring+cols)%cols,i=s|0,u=s-i
  const a=index(i,j),b=index(i+1,j),m=8*v
  anchors[m]=a;anchors[m+1]=b
  anchors[m+2]=(1-u)*(1-f);anchors[m+3]=u*(1-f);anchors[m+4]=(1-u)*f;anchors[m+5]=u*f
  const radius=Math.hypot(x/rx,(z-dz(t))/rz)
  influence[v]=smooth(.19,.82,radius)*smooth(212,281,y)
  const outer=smooth(.57,.81,radius)*smooth(1,12,z)*smooth(223,242,y)
  if(outer>0)shell.push(k,outer)
  const follow=.96*smooth(.31,.66,radius)
  anchors[m+6]=(x-rx*Math.sin(angle))*follow;anchors[m+7]=(z-dz(t)-rz*Math.cos(angle))*follow
 }
 const basis=new Float32Array(9*count),rotation=pool.take(Float32Array,6*count)
 function frames(P,init){
  for(let j=0;j<=bands;j++)for(let i=0;i<cols;i++){
   const k=index(i,j),a=index(i-1,j),b=index(i+1,j)
   const c=j?k-stride:k,d=j===bands?k:k+stride
   let x=P[b]-P[a],y=P[b+1]-P[a+1],z=P[b+2]-P[a+2]
   const l=1/Math.max(.01,Math.sqrt(x*x+y*y+z*z))
   x*=l;y*=l;z*=l
   let u=P[d]-P[c],v=P[d+1]-P[c+1],w=P[d+2]-P[c+2]
   const dot=x*u+y*v+z*w
   u-=dot*x;v-=dot*y;w-=dot*z
   const h=1/Math.max(.01,Math.sqrt(u*u+v*v+w*w))
   u*=h;v*=h;w*=h
   const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u
   if(init){
    const q=3*k
    basis[q]=x;basis[q+1]=u;basis[q+2]=nx
    basis[q+3]=z;basis[q+4]=w;basis[q+5]=nz
   }else{
    for(let r=0;r<6;r+=3){
     const q=3*k+r,t=2*k+r
     const R=basis[q],S=basis[q+1],T=basis[q+2]
     rotation[t]=R*x+S*u+T*nx-(r===0)
     rotation[t+1]=R*y+S*v+T*ny
     rotation[t+2]=R*z+S*w+T*nz-(r===3)
    }
   }
  }
 }
 frames(home,true)
 function distance(pass){
  const dir=pass&1?-5:5
  for(let i=dir>0?0:E.length-5;i>=0&&i<E.length;i+=dir){
   const a=E[i]|0,b=E[i+1]|0,x=pos[b]-pos[a],y=pos[b+1]-pos[a+1],z=pos[b+2]-pos[a+2]
   const diff=1-E[i+2]/Math.sqrt(.000001+x*x+y*y+z*z)
   const u=E[i+3]*diff,v=E[i+4]*diff
   pos[a]+=x*u;pos[a+1]+=y*u;pos[a+2]+=z*u
   pos[b]-=x*v;pos[b+1]-=y*v;pos[b+2]-=z*v
  }
 }
 // Rotate each pleat's outward normal by the shortest swing of the
 // femur. A nearest-point test alone can change sign in one update
 // when a knee rises sharply or crosses the other leg.
 const planes=pool.take(Float32Array,8*count),active=pool.take(Uint8Array,3)
 function guide(solids){
  for(let i=1;i<=2;i++){
   const s=solids[i],len=Math.sqrt(s.inv),x=s.dx*len,y=s.dy*len,z=s.dz*len
   // At a reversed knee the shortest rotation is ambiguous. Fade
   // into radial contact there so the guide never inverts the lining.
   const lift=smooth(.77,.26,y)*smooth(-.87,-.19,y),div=1/Math.max(.025,1+y)
   active[i]=lift>0
   if(!lift)continue
   for(let k=2*stride;k<home.length;k+=3){
    const j=8*(k/3)+4*(i-1)
    const u=home[k]-s.x,w=home[k+2]-s.z,l=1/Math.max(1,Math.sqrt(u*u+w*w))
    const t=(u*x+w*z)*l
    // Only the pleats inside the swept band ride up. In a crossed
    // pose the far hem still hangs around the opposite leg.
    const reach=smooth(50,29,Math.abs(u*z-w*x)/Math.sqrt(.0001+x*x+z*z))
    planes[j]=u*l-t*x*div
    planes[j+1]=-t
    planes[j+2]=w*l-t*z*div
    planes[j+3]=lift*reach*smooth(-.06,.56,t)*smooth(239,283,home[k+1])
   }
  }
 }
 function contact(solids){
  for(let k=2*stride;k<pos.length;k+=3){
   const wt=inv[k/3],p=settle[k/3]
   let x=lerp(pos[k],seed[k],p),y=lerp(pos[k+1],seed[k+1],p),z=lerp(pos[k+2],seed[k+2],p)
   for(let i=0;i<solids.length;i++){
    const s=solids[i],u=x-s.x,v=y-s.y,h=z-s.z
    const t=clamp((s.dx*u+s.dy*v+s.dz*h)*s.inv,0,1)
    const r=Math.min(neutral[k+i],s.r+3.25)-s.rolloff*t*t
    let radial=1
    if(active[i]&&planes[8*(k/3)+4*(i-1)+3]>0){
     const j=8*(k/3)+4*(i-1)
     const d=r-(u*planes[j]+v*planes[j+1]+h*planes[j+2])
     if(d>0){
      const f=d*planes[j+3]*wt*.95
      x+=f*planes[j];y+=f*planes[j+1];z+=f*planes[j+2]
      radial=1-planes[j+3]
      if(!radial)continue
     }
    }
    const dx=u-t*s.dx,dy=v-t*s.dy,dz=h-t*s.dz
    const l=dx*dx+dy*dy+dz*dz
    if(l>=r*r||l<.0001)continue
    const e=(r/Math.sqrt(l)-1)*wt*.84*radial
    x+=dx*e;y+=dy*e;z+=dz*e
   }
   pos[k]=x;pos[k+1]=y;pos[k+2]=Math.max(z,-30.6)
  }
 }
 function solve(L,R,solids,motion){
  for(let k=0;k<pos.length;k+=3){
   const v=across[k/3],t=clamp((home[k+1]-216)/131,0,1)
   const front=fronts[k/3],amount=falloff[k/3]
   const dx=lerp(L.x,R.x,v),dy=lerp(L.y,R.y,v),dz=Math.max(0,lerp(L.z,R.z,v)-3.34)
   pos[k]=home[k]+dx*amount*.47
   pos[k+1]=home[k+1]+dy*amount*.51-front*.135*dz*t*t
   pos[k+2]=home[k+2]+dz*amount*(.4+.24*front)
  }
  guide(solids)
  seed.set(pos)
  // Extra relaxations progressively squeeze the material on the
  // raised side of a pleat. Stop after six bidirectional sweeps and
  // one forward contact pass, then enforce strain on the woven edges.
  const passes=13
  if(pool.ops){
   pool.ops.lining(pos.byteOffset,seed.byteOffset,inv.byteOffset,settle.byteOffset,neutral.byteOffset,
    planes.byteOffset,active.byteOffset,capsules.byteOffset,stride,pos.length,E.byteOffset,E.length,passes)
  }else{
   if(active[1]||active[2])contact(solids)
   for(let pass=0;pass<passes;pass++){
    distance(pass);contact(solids)
   }
  }
  const lift=smooth(.72,.31,Math.min(solids[1].dy*Math.sqrt(solids[1].inv),solids[2].dy*Math.sqrt(solids[2].inv)))
  if(lift>0){
   // Smooth only the displacement of the coarse lining. Interpolating
   // through an abrupt change in its tangent turns inside pleats
   // through the outer surface when the knee is almost vertical.
   seed.set(pos)
   for(let pass=0;pass<3;pass++){
    for(let j=2;j<=bands;j++)for(let i=0;i<cols;i++){
     const k=index(i,j),a=index(i-1,j),b=index(i+1,j)
     const c=k-stride,d=j===bands?k:k+stride
     const f=lift*inv[k/3]
     for(let h=0;h<3;h++){
      const q=pos[k+h]-home[k+h]
      const u=pos[a+h]-home[a+h]+pos[b+h]-home[b+h]-2*q
      const v=pos[c+h]-home[c+h]+pos[d+h]-home[d+h]-2*q
      seed[k+h]=pos[k+h]+f*(.22*u+.115*v)
     }
    }
    pos.set(seed)
   }
  }
  // A flexed thigh contacts the *outside* of the abdominal wall.
  // Its tangent plane can otherwise sweep the neighbouring pleats
  // straight through the waist when the femur points past vertical.
  // Keep the natural ease of the waist and let the excess length turn
  // outward over the leg. Resolve the lining before restoring pleats.
  if(lift>0){
   const A=solids[1],B=solids[2]
   const left=smooth(.26,.84,A.dz*Math.sqrt(A.inv))
   const right=smooth(.26,.84,B.dz*Math.sqrt(B.inv))
   for(let j=2;j<=bands;j++)for(let i=0;i<cols;i++){
    const k=index(i,j),u=k/3
    const front=smooth(9,29,home[k+2]),raised=lerp(left,right,across[u])
    const weight=front*raised*lift
    if(!weight)continue
    const length=home[k+1]-219
    const gather=clamp(home[k+1]-pos[k+1]-.14*length,0,length)
    const gap=home[k+2]-3.8+.82*gather-pos[k+2]
    pos[k+2]+=weight*.5*(gap+Math.sqrt(gap*gap+6))
   }
  }
  frames(pos,false)
  for(let i=0;i<pos.length;i++)pos[i]=(pos[i]-home[i])*motion
  for(let i=0;i<rotation.length;i++)rotation[i]*=motion
 }
 function apply(output){
  if(pool.ops){
   pool.ops.pleats(output.byteOffset,reference.byteOffset,anchors.byteOffset,influence.byteOffset,
    pos.byteOffset,rotation.byteOffset,stride,points)
   return
  }
  for(let v=0;v<points;v++){
   const k=v*3,m=v*8,dx=anchors[m+6],dz=anchors[m+7]
   let x=0,y=0,z=0
   for(let i=0;i<4;i++){
    const a=(anchors[m+(i&1)]|0)+(i>=2?stride:0),r=2*a,w=anchors[m+2+i]
    x+=w*(pos[a]+dx*rotation[r]+dz*rotation[r+3])
    y+=w*(pos[a+1]+dx*rotation[r+1]+dz*rotation[r+4])
    z+=w*(pos[a+2]+dx*rotation[r+2]+dz*rotation[r+5])
   }
   const power=influence[v]
   output[k]=reference[k]+x*power;output[k+1]=reference[k+1]+y*power;output[k+2]=reference[k+2]+z*power
   const sink=-33.15-output[k+2]
   if(sink>0)output[k+2]+=sink*.74
  }
 }
 // In deep flexion the cloth is draped over the loaded side of the
 // thigh, not the nearest side of its capsule. Protect the inner folds
 // as well as the outer crests after limiting hem extension.
 const facing=pool.take(Float32Array,shell)
 function bearing(P,solids){
  let shifted=false
  for(let i=1;i<=2;i++){
   const s=solids[i],inv=Math.sqrt(s.inv)
   const tx=s.dx*inv,ty=s.dy*inv,tz=s.dz*inv
   const flex=smooth(.32,.76,tz)*smooth(.82,.38,ty)
   if(!flex)continue
   const hyp=Math.hypot(ty,tz),ny=-tz/hyp,nz=ty/hyp
   const move=hyp*s.gx-tx*(s.gy*nz-s.gz*ny),rise=ny*s.gy+nz*s.gz
   if(pool.ops){
    if(pool.ops.hemContact(P.byteOffset,facing.byteOffset,facing.length,capsules.byteOffset+9*i*8,
      inv,flex,hyp,ny,nz,move,rise))shifted=true
    continue
   }
   for(let j=0;j<facing.length;j+=2){
    const k=facing[j],x=P[k]-s.x,y=P[k+1]-s.y,z=P[k+2]-s.z
    const t=(tx*x+ty*y+tz*z)*inv
    if(t<-.1||t>1.32)continue
    const glide=smooth(.14,.714,t)*smooth(1.13,.78,t)
    const lateral=Math.abs(hyp*x-tx*(y*nz-z*ny)-move*glide)
    if(lateral>41)continue
    // Let the pleat clear the loaded patellar rim as its lining
    // turns away under the hem. Taper again beyond the kneecap.
    const r=27.6-5.28*smooth(.45,.94,t)+1.75*smooth(.58,.86,t)*smooth(1.1,.88,t)
    const h=ny*y+nz*z-rise*glide
    const gap=r-.346*lateral*lateral/r-h
    if(gap< -6||h< -36)continue
    const w=flex*facing[j+1]*smooth(41,19,lateral)*smooth(-.1,.16,t)*smooth(1.32,1.018,t)*smooth(-19,2,ny*y+nz*z+16*smooth(.51,.88,t))
    const d=w*.5*(gap+Math.sqrt(gap*gap+4))*smooth(-6,-1,gap)
    P[k+1]+=ny*d;P[k+2]+=nz*d
    if(d>.04)shifted=true
   }
  }
  return shifted
 }
 return {solve,apply,bearing}
}

// The panel solver follows the larger folds. Limit only extension on
// the actual welded cloth triangles: tiny pleats may still compress and
// different texture islands keep their own normals. Shared by the native
// armholes and pleated lining. A relaxed garment takes a single scan.
function fabricStrain(pool){
 // The solver indexes xyz offsets in the full patient buffer. Only store
 // adjacency for the vertices this garment actually uses. A dense slot
 // per endpoint keeps lookups off the fast path for relaxed triangles.
 const table=[],seen=new Set(),slots=new Map()
 function slot(k){
  let id=slots.get(k)
  if(id===undefined)slots.set(k,id=slots.size)
  return id
 }
 function edge(a,b,d,u,v){
  if(a===b||u+v<.0001)return
  const key=Math.min(a,b)*1048576+Math.max(a,b)
  if(seen.has(key))return
  seen.add(key)
  const limit=1.31*d+.53
  table.push(a,b,limit*limit,u/(u+v))
 }
 function finish(){
  // Only edges sharing a moved vertex can become taut. Wake their
  // contiguous blocks, preserving the exact order of the two sweeps.
  const E=pool.take(Float32Array,table),count=E.length/4,block=16
  const live=pool.take(Uint8Array,Math.ceil(count/block))
  const ids=pool.take(Uint32Array,2*count)
  for(let j=0;j<count;j++){
   ids[2*j]=slot(E[4*j]);ids[2*j+1]=slot(E[4*j+1])
  }
  const n=slots.size,around=pool.take(Uint32Array,n+1)
  slots.clear();seen.clear();table.length=0
  for(let j=0;j<ids.length;j++)around[ids[j]+1]++
  for(let j=1;j<around.length;j++)around[j]+=around[j-1]
  const head=around.slice(),wake=new Uint32Array(count*2)
  for(let j=0;j<count;j++){
   const b=(j/block)|0
   wake[head[ids[2*j]]++]=b
   wake[head[ids[2*j+1]]++]=b
  }
  // Incident edges were inserted in block order. A moved seam vertex
  // only has to wake each block once, even across several shared faces.
  let used=0
  for(let v=0;v<n;v++){
   const first=around[v],end=around[v+1]
   around[v]=used
   for(let j=first;j<end;j++)if(j===first||wake[j]!==wake[j-1])wake[used++]=wake[j]
  }
  around[n]=used
  const blocks=pool.take(Uint32Array,wake.subarray(0,used))
  return function enforce(P){
   const passes=16
   if(pool.ops&&P.buffer===pool.ops.memory.buffer)
    return !!pool.ops.strain(P.byteOffset,E.byteOffset,E.length,ids.byteOffset,around.byteOffset,blocks.byteOffset,
     live.byteOffset,live.length,block,passes)
   let changed=false
   live.fill(1)
   for(let pass=0;pass<passes;pass++){
    const back=pass&1,step=back?-1:1
    let excess=0
    for(let group=back?live.length-1:0;group>=0&&group<live.length;group+=step){
     if(!live[group])continue
     live[group]=0
     const low=4*group*block,high=Math.min(E.length,low+4*block)
     for(let j=back?high-4:low;j>=low&&j<high;j+=4*step){
      const a=E[j]|0,b=E[j+1]|0
      const x=P[b]-P[a],y=P[b+1]-P[a+1],z=P[b+2]-P[a+2]
      const l=x*x+y*y+z*z
      if(l<=E[j+2])continue
      const k=1-Math.sqrt(E[j+2]/l)
      const u=E[j+3]*k,v=k-u
      P[a]+=x*u;P[a+1]+=y*u;P[a+2]+=z*u
      P[b]-=x*v;P[b+1]-=y*v;P[b+2]-=z*v
      const ia=ids[j>>1],ib=ids[(j>>1)+1]
      for(let t=around[ia];t<around[ia+1];t++)live[blocks[t]]=1
      for(let t=around[ib];t<around[ib+1];t++)live[blocks[t]]=1
      excess=Math.max(excess,k*k*l)
      changed=true
     }
    }
    if(excess<.0036)break
   }
   return changed
  }
 }
 return {edge,finish}
}
function hemStrain(rows,tri,rest,bind,start,pool){
 const data=fabricStrain(pool),index=new Int32Array(rest.length/3),m=new Float32Array(index.length)
 for(let i=0;i<rows.length;i++){
  const k=rows[i]
  index[k/3]=3*i
  // A regular lining vertex has six neighbours. Only the centres of
  // the closing fans have more than twice that many. Share their
  // mobility over the spokes so the last few constraints in a sweep
  // cannot pull the centre through the opposite pleats on a turn.
  const degree=start[i+1]-start[i]
  const mobility=k<3*patientAsset.scanN?1:degree>12?4*6/degree:4
  m[k/3]=footSoft(215,244,bind[k+1])*mobility
 }
 for(let i=0;i<tri.length;i+=3)for(let j=0;j<3;j++){
  const a=tri[i+j],b=tri[i+(j+1)%3]
  data.edge(index[a/3],index[b/3],Math.hypot(rest[a]-rest[b],rest[a+1]-rest[b+1],rest[a+2]-rest[b+2]),m[a/3],m[b/3])
 }
 return data.finish()
}
function sleeveStrain(rest,region,faces,patches,pool){
 const group=[null,fabricStrain(pool),fabricStrain(pool)],copy=[null,[],[]]
 const kmap=new Map(),index=new Int32Array(region.length),mobility=new Float32Array(region.length)
 index.fill(-1)
 for(let i=0;i<region.length;i++){
  if(!region[i]||region[i]>3)continue
  const k=3*i,x=rest[k],w=Math.abs(x),y=rest[k+1],z=rest[k+2]
  if(w<13||y<104||y>192)continue
  const h=x<0?1:2,key=x+'/'+y+'/'+z
  if(kmap.has(key)){
   index[i]=kmap.get(key)
   copy[h].push(index[i],k)
  }else{
   index[i]=k;kmap.set(key,k)
   mobility[i]=footSoft(18,33,w)*footSoft(107,123,y)*footSoft(187,158,y)
  }
 }
 // The original blouse has separate sleeve and bodice charts. Their
 // common boundary would stretch across the shoulder when the two
 // frames nearly oppose. Weld the copies, then distribute movement
 // along short material edges, tapering to zero at collar and cuff.
 const near=new Map()
 function join(a,b){
  if(a===b||!mobility[a/3]||rest[a+1]>=180)return
  if(!near.has(a))near.set(a,new Set())
  near.get(a).add(b)
 }
 for(const F of [faces,patches])for(let i=0;i<F.length;i+=3)for(let j=0;j<3;j++){
  const a=index[F[i+j]],b=index[F[i+(j+1)%3]]
  if(a<0||b<0||rest[a]*rest[b]<0)continue
  join(a,b);join(b,a)
  group[rest[a]<0?1:2].edge(a,b,Math.hypot(rest[a]-rest[b],rest[a+1]-rest[b+1],rest[a+2]-rest[b+2]),mobility[a/3],mobility[b/3])
 }
 const enforce=[null,group[1].finish(),group[2].finish()],seams=[null,Int32Array.from(copy[1]),Int32Array.from(copy[2])]
 const panels=[null,[],[]]
 for(const [k,around] of near){
  if(around.size<3)continue
  const rows=panels[rest[k]<0?1:2],i=rows.length
  rows.push(k,.72*mobility[k/3]*footSoft(180,159,rest[k+1]),0)
  let sum=0
  for(const b of around){
   const x=rest[k]-rest[b],y=rest[k+1]-rest[b+1],z=rest[k+2]-rest[b+2]
   const w=1/(.42+x*x+y*y+z*z)
   rows.push(b,w);sum+=w
  }
  rows[i+2]=rows.length
  for(let j=i+4;j<rows.length;j+=2)rows[j]/=sum
 }
 const panel=[null,Float32Array.from(panels[1]),Float32Array.from(panels[2])]
 function ease(P,rows,gain){
  for(let pass=0;pass<6;pass++){
   for(let i=0;i<rows.length;){
    const k=rows[i],amount=gain*rows[i+1],end=rows[i+2]
    let x=0,y=0,z=0
    for(i+=3;i<end;i+=2){
     const b=rows[i],w=rows[i+1]
     x+=w*(P[b]-P[k]);y+=w*(P[b+1]-P[k+1]);z+=w*(P[b+2]-P[k+2])
    }
    P[k]+=amount*x;P[k+1]+=amount*y;P[k+2]+=amount*z
   }
  }
 }
 return function fit(P,movingFrame,right,left){
  if(trunk.cuts[0]?.y<193)return
  for(let id=1;id<=2;id++){
   if(rig[id].mark?.y<193)continue
   const gain=id===1?right:left
   if(gain)ease(P,panel[id],gain)
   const strained=movingFrame&&enforce[id](P)
   if(!strained&&!gain)continue
   const list=seams[id]
   for(let j=0;j<list.length;j+=2){
    const a=list[j],b=list[j+1]
    P[b]=P[a];P[b+1]=P[a+1];P[b+2]=P[a+2]
   }
  }
 }
}
