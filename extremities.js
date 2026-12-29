// Each new finger joins the scanned palm at a web loop. A single curved
// centreline per digit transports its sections at constant radius. In
// particular, no vertex on a finger can be weighted to its neighbour.
function makeHandSkin(scan,bind,pool,capacity){
 const {n,tris,src,raw,region}=scan
 const {handStart:start,handCount:count,handData}=scanRefinement
 const metadata=new Float32Array(raw(handData))
 articulation.handProfile(metadata)
 const pigment=pool.take(Float32Array,capacity*4),placed=pool.take(Float32Array,count*3)
 const handFaces=[]
 const co=new Int32Array(n),weld=new Map(),copies=[],pad=[]
 for(let i=0;i<n;i++){
  co[i]=i
  if((region[i]!==1&&region[i]!==2)||src[8*i+1]<277)continue
  const k=8*i,key=[src[k],src[k+1],src[k+2]].join('/')
  if(weld.has(key)){co[i]=weld.get(key);copies.push(i)}
  else weld.set(key,i)
 }
 const adj=new Map()
 function connect(a,b){
  if(!adj.has(a))adj.set(a,new Set())
  adj.get(a).add(b)
 }
 const stride=digitStride
 const bones=[null,[],[]]
 for(let j=0;j<tris.length;j+=3){
  const a=tris[j],b=tris[j+1],c=tris[j+2]
  if(region[a]!==1&&region[a]!==2||src[8*a+1]<282)continue
  const A=co[a],B=co[b],C=co[c]
  handFaces.push(A,C,B)
  connect(A,B);connect(B,C);connect(C,A);connect(A,C);connect(C,B);connect(B,A)
 }
 const edge=[]
 for(const [index,neighbours] of adj){
  const y=src[8*index+1],k=index*3
  if(y<286)continue
  const alpha=clamp((y-286)/12,0,1)
  if(index<start)edge.push({k,alpha})
  // A narrow fairing zone crosses the old scan boundary. Fixed guide
  // rings on the first phalanges preserve the knuckle-to-finger ratio.
  if((index<start||metadata[(index-start)*7]<0)&&y>289&&y<322){
   // A narrow moving fairing also rounds the finger webs. Only
   // palm vertices move; phalanx diameters stay rigid.
   // Ease the shared web more than either side, preserving the bevel.
   const band=index<start?-1:metadata[(index-start)*7]
   const strength=band===-2?.89:band===-3?.163:(.29+.22*clamp((312-y)/7,0,1))*clamp((y-289)/9,0,1)
   pad.push({k,strength,n:Array.from(neighbours,x=>3*x)})
  }
 }
 const scratch=pool.take(Float32Array,pad.length*3),blend=new Float32Array(edge.length*3)
 for(let i=0;i<count;i++){
  const p=4*(start+i),m=i*7
  pigment[p]=metadata[m]===-2?1.48:metadata[m]===-3?1.34:1
  pigment[p+1]=metadata[m]<0?3:metadata[m+4]
  pigment[p+2]=metadata[m]<0?3:metadata[m+5]
  pigment[p+3]=metadata[m+6]
 }
 for(let i=0;i<start;i++){
  if(region[i]===1||region[i]===2){
   pigment[4*i]=clamp((src[i*8+1]-288)/12,0,1)
   pigment[4*i+1]=pigment[4*i+2]=3
  }
 }
 function forward(id){
  const c=rig[id].detached||rig[id].main,e=c.edges.at(-1)
  bones[id]=e.tracks||handTracks(e)
 }
 // An individual material point can also be queried between render
 // frames. Contact sampling and drawing must agree at a rolled wrist.
 const axes=new Float64Array(9)
 // Interpolate a material frame without introducing scale or shear.
 // Gram–Schmidt keeps the ring normal to the phalanx under opposition.
 function basis(track,h){
  const i=Math.floor(h),k=stride*i,t=h-i
  for(let j=0;j<9;j++)axes[j]=lerp(track[k+j],track[k+j+stride],t)
  let d=1/Math.sqrt(axes[3]**2+axes[4]**2+axes[5]**2)
  axes[3]*=d;axes[4]*=d;axes[5]*=d
  const q=axes[3]*axes[6]+axes[4]*axes[7]+axes[5]*axes[8]
  axes[6]-=q*axes[3];axes[7]-=q*axes[4];axes[8]-=q*axes[5]
  d=1/Math.sqrt(axes[6]**2+axes[7]**2+axes[8]**2)
  axes[6]*=d;axes[7]*=d;axes[8]*=d
 }
 function place(i,d,x,z){
  placed[3*i]=d*(axes[0]+x*axes[3]+z*axes[6])
  placed[3*i+1]=axes[1]+x*axes[4]+z*axes[7]
  placed[3*i+2]=axes[2]+x*axes[5]+z*axes[8]
 }
 // A small cage links the first web and the thenar eminence to the
 // rotating thumb. Each guide ring blends both position and tangent,
 // approaching the first complete section in the moving frame.
 const [ox,oy,oz,,fan,,pitch]=handBones[4]
 const sa=Math.sin(fan),ca=Math.cos(fan),sp=Math.sin(pitch),cp=Math.cos(pitch)
 const first=metadata[metadata.findIndex((x,i)=>i%7===0&&x===4)+1]
 const bases=[null,new Float64Array(15),new Float64Array(15)]
 function cage(id){
  const table=bones[id][4],b=bases[id]
  basis(table,first*2)
  for(let j=0;j<9;j++)b[j]=axes[j]
  b[9]=b[7]*b[5]-b[8]*b[4]
  b[10]=b[8]*b[3]-b[6]*b[5]
  b[11]=b[6]*b[4]-b[7]*b[3]
  b[12]=table[0]-ox;b[13]=table[1]-oy;b[14]=table[2]-oz
 }
 function palm(i,id){
  const m=i*7,b=bases[id]
  const x=metadata[m+2],y=metadata[m+3],z=metadata[m+4]
  const w=metadata[m+5],q=metadata[m+1],t=q*q*(3-2*q)
  let X=x+w*b[12],Y=y+w*b[13],Z=z+w*b[14]
  if(t>0){
   const v=(x-ox)*sa+(y-oy)*ca
   const lateral=(x-ox)*ca-(y-oy)*sa,along=v*cp+(z-oz)*sp-first
   const depth=(z-oz)*cp-v*sp
   X=lerp(X,b[0]+lateral*b[3]+along*b[9]+depth*b[6],t)
   Y=lerp(Y,b[1]+lateral*b[4]+along*b[10]+depth*b[7],t)
   Z=lerp(Z,b[2]+lateral*b[5]+along*b[11]+depth*b[8],t)
  }
  placed[3*i]=side(id)*X;placed[3*i+1]=Y;placed[3*i+2]=Z
 }
 let lastTrack=null,lastHeight=-1
 function sampleStart(e){
  lastTrack=null
  bones[e.id]=e.tracks;cage(e.id)
 }
 function sample(i,e){
  const m=i*7,f=metadata[m]
  if(f<0){palm(i,e.id);return}
  const track=e.tracks[f],height=metadata[m+1]*2
  if(lastHeight!==height||lastTrack!==track){
   lastTrack=track;lastHeight=height;basis(track,height)
  }
  place(i,side(e.id),metadata[m+2],metadata[m+3])
 }
 // A short-range occlusion term for each moving phalanx. Look up the
 // closest centreline on either side once per ring. Project the direction
 // onto that ring's two axes, so only the facing half darkens as a gap
 // closes. The thumbnail, finger pads and creases keep their own pigment.
 const neighbours=[[1,4],[0,2],[1,3],[2],[0]]
 const shades=[{},{}]
 const limits=handBones.map(b=>Math.round(2*b[5].reduce((x,y)=>x+y)))
 function occlusion(id,f,at,h){
  const arc=limits[f],own=handBones[f][3]*(1-.19*h/arc)
  const track=bones[id][f]
  let count=0
  for(const other of neighbours[f]){
   const next=bones[id][other]
   // Use the closest point along the neighbouring phalanx. Snapping
   // to the nearest ring would leave moving stripes in the contact shade.
   const frac=h-at/stride
   const cx=lerp(track[at],track[at+stride],frac)
   const cy=lerp(track[at+1],track[at+stride+1],frac)
   const cz=lerp(track[at+2],track[at+stride+2],frac)
   let best=1e6,dx,dy,dz,t
   for(let j=0;j<limits[other];j+=3){
    const m=j*stride,end=Math.min(j+3,limits[other]),v=end*stride
    const x=next[m]-cx,y=next[m+1]-cy,z=next[m+2]-cz
    const px=next[v]-next[m],py=next[v+1]-next[m+1],pz=next[v+2]-next[m+2]
    const k=clamp(-(x*px+y*py+z*pz)/(.00001+px*px+py*py+pz*pz),0,1)
    const u=x+k*px,b=y+k*py,c=z+k*pz
    const d=u*u+b*b+c*c
    if(d<best){best=d;dx=u;dy=b;dz=c;t=lerp(j,end,k)}
   }
   const d=Math.max(.01,Math.sqrt(best))
   const gap=Math.max(0,d-own-handBones[other][3]*(1-.19*t/limits[other]))
   if(gap>7)continue
   const o=shades[count++]
   o.x=(dx*axes[3]+dy*axes[4]+dz*axes[5])/d
   o.z=(dx*axes[6]+dy*axes[7]+dz*axes[8])/d
   o.factor=(.66+.19*(1-h/arc))/(1+gap*.57+gap*gap*.035)
  }
  return count
 }
 // The two digit meshes are contiguous in the refinement. Keep separate
 // normal stencils so neither smoothing nor welded copies touch a cached hand.
 const middle=region.indexOf(2,start),all=[null]
 const contiguous=middle>start&&middle<start+count&&region.subarray(start,middle).every(id=>id===1)&&
    region.subarray(middle,start+count).every(id=>id===2)
 function stencil(id){
  const first=id===2?middle:start,last=id===1?middle:start+count
  const own=k=>!id||region[k/3]===id
  const triangles=[],writable=[]
  for(let j=0;j<handFaces.length;j+=3){
   if(own(3*handFaces[j]))triangles.push(3*handFaces[j],3*handFaces[j+1],3*handFaces[j+2])
  }
  // The raised palm border alone shares accumulated normals with
  // the scan. Precompute its write mask, including every welded copy.
  for(const k of triangles)writable.push(k>=3*start||src[8*(k/3)+1]>=286)
  const at=[],ends=[0],blend=[],neighbours=[]
  for(const row of pad)if(own(row.k)){
   at.push(row.k);neighbours.push(...row.n);ends.push(neighbours.length)
   blend.push(1-row.strength,row.strength/row.n.length)
  }
  return {first,last,skip:pool.take(Uint8Array,at.length),open:pool.take(Uint8Array,triangles.length/3),write:pool.take(Uint8Array,writable),at:pool.take(Uint32Array,at),ends:pool.take(Uint32Array,ends),
   kernel:pool.take(Float64Array,blend),neighbours:pool.take(Uint32Array,neighbours),
   edge:edge.filter(row=>own(row.k)),copies:copies.filter(i=>own(3*i)),faces:pool.take(Uint32Array,triangles)}
 }
 all[0]=stencil(0)
 const group=id=>all[id]??=stencil(id)
 function update(shading,which=0){
  if(!contiguous)which=0
  const {first,last}=group(which)
  if(which!==2){forward(1);cage(1)}
  if(which!==1){forward(2);cage(2)}
  let ring=-1,track=null,size=0
  for(let i=first-start;i<last-start;i++){
   const m=i*7,finger=metadata[m]
   const id=region[start+i]
   if(finger<0){palm(i,id);continue}
   const h=metadata[m+1]*2,x=metadata[m+2],z=metadata[m+3]
   if(ring!==h||track!==bones[id][finger]){
    ring=h;track=bones[id][finger];basis(track,h)
    size=occlusion(id,finger,stride*Math.floor(h),h)
   }
   let shade=0
   const den=1/Math.sqrt(x*x+z*z+.14)
   for(let j=0;j<size;j++){
    const o=shades[j],facing=(o.x*x+o.z*z)*den
    if(facing>0)shade+=facing*o.factor
   }
   const fade=finger===4?clamp((h-9.38)*.17,0,1):1
   shading.array[4*(start+i)]=1+Math.min(.8,shade)*fade
   place(i,side(id),x,z)
  }
  // A queued foot-only change must also include the fingers when a
  // hidden body changes pose twice before its next WebGL upload.
  if(shading.updateRanges[0]?.start!==0){
   shading.clearUpdateRanges()
   shading.addUpdateRange(4*scanRefinement.footStart,(count+scanRefinement.footCount)*4)
  }
  shading.needsUpdate=true
 }
 // The side of a wrist seam is a material property. Resolve it once
 // per cut layout, not in each of four smoothing sweeps and per face.
 function wristSeams(g){
  const a=rig[1].cuts,b=rig[2].cuts
  if(g.right===a&&g.left===b)return
  g.right=a;g.left=b
  const {at,faces,skip,open}=g
  skip.fill(0);open.fill(0)
  if(!a.length&&!b.length)return
  for(let i=0;i<at.length;i++){
   const k=at[i],cuts=region[k/3]===1?a:b
   for(let j=0;j<cuts.length;j++)if(Math.abs(cuts[j].y-bind[k+1])<11){skip[i]=1;break}
  }
  for(let i=0;i<faces.length;i+=3){
   const k=faces[i],cuts=region[k/3]===1?a:b
   if(!cuts.length)continue
   const x=bind[k+1],y=bind[faces[i+1]+1],z=bind[faces[i+2]+1]
   const lo=Math.min(x,y,z),hi=Math.max(x,y,z)
   for(let j=0;j<cuts.length;j++)if(lo<cuts[j].y&&hi>=cuts[j].y){open[i/3]=1;break}
  }
 }
 // Recover the actual normal at the moving knuckle and nail bed. Data
 // outside the palm, including all authored normal-map UVs, stays intact.
 function normals(p,N,which=0){
  const g=group(contiguous?which:0)
  wristSeams(g)
  const {first,last,edge,copies,faces,write,at,ends,kernel,neighbours,skip,open}=g
  for(let i=0;i<edge.length;i++){
   const k=edge[i].k
   for(let j=0;j<3;j++){blend[3*i+j]=N[k+j];N[k+j]=0}
  }
  if(pool.ops){
   pool.ops.palmNormals(p.byteOffset,N.byteOffset,scratch.byteOffset,first*3,last*3,at.byteOffset,
    ends.byteOffset,neighbours.byteOffset,kernel.byteOffset,skip.byteOffset,at.length,
    faces.byteOffset,open.byteOffset,write.byteOffset,faces.length)
  }else{
   for(let pass=0;pass<4;pass++){
    for(let i=0;i<at.length;i++){
     const k=at[i],end=ends[i+1]
     if(skip[i]){
      scratch[i*3]=p[k];scratch[i*3+1]=p[k+1];scratch[i*3+2]=p[k+2];continue
     }
     let x=0,y=0,z=0
     for(let j=ends[i];j<end;j++){
      const q=neighbours[j];x+=p[q];y+=p[q+1];z+=p[q+2]
     }
     const f=kernel[2*i],w=kernel[2*i+1]
     scratch[i*3]=p[k]*f+w*x
     scratch[i*3+1]=p[k+1]*f+w*y
     scratch[i*3+2]=p[k+2]*f+w*z
    }
    for(let i=0;i<at.length;i++){
     const k=at[i]
     p[k]=scratch[i*3];p[k+1]=scratch[i*3+1];p[k+2]=scratch[i*3+2]
    }
   }
   N.fill(0,first*3,last*3)
   for(let j=0;j<faces.length;j+=3){
    const a=faces[j],b=faces[j+1],c=faces[j+2]
    if(open[j/3])continue
    const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2]
    const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2]
    const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u
    if(write[j]){N[a]+=nx;N[a+1]+=ny;N[a+2]+=nz}
    if(write[j+1]){N[b]+=nx;N[b+1]+=ny;N[b+2]+=nz}
    if(write[j+2]){N[c]+=nx;N[c+1]+=ny;N[c+2]+=nz}
   }
  }
  for(let i=0;i<edge.length;i++){
   const {k,alpha}=edge[i]
   const len=Math.sqrt(N[k]**2+N[k+1]**2+N[k+2]**2)||1
   for(let j=0;j<3;j++)N[k+j]=lerp(blend[3*i+j],N[k+j]/len,alpha)
  }
  for(const q of copies){
   const k=co[q]
   if(src[8*q+1]<286)continue
   for(let j=0;j<3;j++){
    p[q*3+j]=p[k*3+j];N[q*3+j]=N[k*3+j]
   }
  }
  for(let k=first*3;k<3*last;k+=3){
   const len=Math.sqrt(N[k]**2+N[k+1]**2+N[k+2]**2)
   if(len<1e-7){N[k+2]=1;continue}
   N[k]/=len;N[k+1]/=len;N[k+2]/=len
  }
 }
 // Palm shade continuity is obtained with four surface fairing passes.
 // Give the solver the same transverse contour. Only the fixed scan
 // border participates here. Finger and thumb tracks stay fully live.
 function contacts(local){
  const ring=new Map()
  for(const [i] of adj){
   const k=i*3,by=bind[k+1],m=(i-start)*7
   let x=local[k],z=local[k+2]
   if(i>=start&&metadata[m]<0){
    const t=footSoft(269,278,by)
    x=lerp(x,side(region[i])*metadata[m+2],t)
    z=lerp(z,metadata[m+4],t)
   }
   ring.set(k,{x,z})
  }
  for(let pass=0;pass<4;pass++){
   for(const point of pad){
    let x=0,z=0
    for(const j of point.n){
     const q=ring.get(j)
     x+=q.x;z+=q.z
    }
    const p=ring.get(point.k)
    p.nextX=lerp(p.x,x/point.n.length,point.strength)
    p.nextZ=lerp(p.z,z/point.n.length,point.strength)
   }
   for(const {k} of pad){
    const p=ring.get(k)
    p.x=p.nextX;p.z=p.nextZ
   }
  }
  const result=new Map()
  for(const {k} of pad)if(k<3*start){
   const {x,z}=ring.get(k)
   result.set(k/3,{x,z})
  }
  for(const i of copies)if(i<start&&result.has(co[i]))result.set(i,result.get(co[i]))
  return result
 }
 return {contacts,start,count,metadata,pigment,placed,update,normals,sampleStart,sample}
}
