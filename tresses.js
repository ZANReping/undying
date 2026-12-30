// A short bob moves in distinct masses. Material coordinates and UV seams
// stay welded. Guides advance in skull space using gravity, inertia and
// the head's actual orientation, including a completely free head.
function makeTresses(T,parent,scan,locks,rest,bind,pos,norm,map,plane,pool,dyes,surfaceIndex){
 const V=T.Vector3,tau=2*Math.PI,lobes=32
 // Only the authored hair range can have a guide displacement. The
 // remaining body and pattern vertices no longer need a zero buffer.
 const field=locks.field,offset=pool.take(Float32Array,3*hairSamples.end)
 const guides=[],ids=[],weights=[],sectors=[]
 const pull=new V(),velocity=new V(),delta=new V(),gravity=new V(),tip=new V(),q=new V()
 for(let i=0;i<lobes;i++){
  const t=i*tau/lobes,dx=Math.sin(t),dz=Math.cos(t)
  const fringe=footSoft(.71,.94,dz)
  guides.push({dx,dz,fringe,prev:new V(),p:new V(),v:new V(),shown:new V(),speed:new V(),
   rate:.094+.024*Math.cos(3.19*i)+fringe*.036,slip:1+.16*Math.sin(i*3.713)})
 }
 const slide=makeHairSlide(T,scan,locks,rest,pos,norm)
 locks.grip=slide.grip
 const extra=makeCoiffure(T,parent,dyes,locks,rest,bind,plane,surfaceIndex)
 const feather=scanBytes(strandMap.feather)
 for(let i=0,weight=0;i<hairSamples.end;i++){
  if(scan.region[i]||field[i]<=0)continue
  const fade=feather[weight++]/255
  const k=i*3,x=rest[k]-.46,y=rest[k+1],z=rest[k+2]-1
  const t=Math.atan2(x,z),fringe=footSoft(.71,.94,Math.cos(t))
  const arc=footSoft(35-7*fringe,94-30*fringe,y)
  const influence=.068*footSoft(7,23,y)+.932*fade*arc*arc*(1-.37*fringe)
  if(influence<.00001)continue
  const j=(t<0?t+tau:t)*lobes/tau,l=Math.floor(j)
  ids.push(k);weights.push(influence,j-l);sectors.push(l%lobes,(l+1)%lobes)
 }
 const index=Uint32Array.from(ids),factors=Float32Array.from(weights),sector=Uint8Array.from(sectors)
 let then=-Infinity,revision=0,strands,visible=true,bald=false
 function withoutLocks(tri){
  const dst=new Uint32Array(tri.length)
  let j=0
  for(let i=0;i<tri.length;i+=3){
   if(field[tri[i]]>0)continue
   dst[j++]=tri[i];dst[j++]=tri[i+1];dst[j++]=tri[i+2]
  }
  return dst.subarray(0,j)
 }
 // Inverse rotation of a vector. The simulation axes are +Y down the
 // mattress, +Z away from it. Translation is removed before projection.
 function local(m,v){
  const {x,y,z}=v
  return v.set(m[0]*x+m[1]*y+m[2]*z,m[4]*x+m[5]*y+m[6]*z,m[8]*x+m[9]*y+m[10]*z)
 }
 function advance(t,m,free){
  const dt=(t-then)*.06,reset=!Number.isFinite(dt)||dt<0||dt>18
  const step=reset?1:clamp(dt,.02,4),n=Math.ceil(step),h=step/n
  then=t
  gravity.set(-m[2],-m[6],-m[10]).normalize()
  let change=0
  const supported=bedPresent()&&(free?!!neckJoint.mark&&m[14]>mattressZ:!turned(trunk.upper))
  for(const guide of guides){
   const {dx,dz,fringe,p,v,prev,shown,speed,rate,slip}=guide
   const x=dx*37,y=37-fringe*23,z=dz*39
   tip.set(m[0]*x+m[4]*y+m[8]*z+m[12],m[1]*x+m[5]*y+m[9]*z+m[13],m[2]*x+m[6]*y+m[10]*z+m[14])
   const onBed=supported&&tip.z< -19&&overEdge(tip.x,tip.y)<0
   const contact=onBed?footSoft(-19,-33,tip.z):footSoft(wardFloorZ+8,wardFloorZ-1,tip.z)
   // The scalp blocks inward movement. The ends resting on a cushion
   // spread tangentially instead of following gravity through its cover.
   pull.copy(gravity).multiplyScalar((3.63+.73*(1-fringe))*slip*(1-contact))
   const inward=Math.min(0,pull.x*dx+pull.z*dz)
   pull.x-=inward*dx*.89;pull.z-=inward*dz*.89
   pull.x+=contact*dx*2.12;pull.y+=contact*.97
   if(reset||tip.distanceToSquared(prev)>92**2){
    p.copy(pull);v.setScalar(0);speed.setScalar(0)
   }else if(dt>0){
    velocity.subVectors(tip,prev).multiplyScalar(1/Math.max(.4,step)).clampLength(0,19)
    delta.subVectors(speed,velocity).clampLength(0,12)
    local(m,delta)
    const dot=Math.min(0,delta.x*dx+delta.z*dz)
    delta.x-=dx*dot*.86;delta.z-=dz*dot*.86
    v.addScaledVector(delta,.24*slip*(1-.65*contact))
    speed.lerp(velocity,Math.min(1,step*.82))
    const damp=Math.pow(.79-.129*contact,h)
    for(let j=0;j<n;j++){
     v.addScaledVector(q.subVectors(pull,p),rate*h).multiplyScalar(damp)
     p.addScaledVector(v,h).clampLength(0,8.6-fringe*3.1)
     const inside=p.x*dx+p.z*dz
     if(inside< -1.2){p.x-=dx*(inside+1.2);p.z-=dz*(inside+1.2)}
    }
    if(v.lengthSq()<1e-7&&p.distanceToSquared(pull)<1e-6){v.setScalar(0);p.copy(pull)}
   }
   prev.copy(tip)
   change=Math.max(change,p.distanceToSquared(shown))
  }
  // Compare against the last applied displacement, not a single time
  // step. Tiny movements eventually accumulate even under slow gravity.
  // The largest undrawn error at a hair tip is 0.003 bed units.
  if(!reset&&change<.000009)return
  for(const g of guides)g.shown.copy(g.p)
  for(let j=0,k=0;j<index.length;j++,k+=2){
   const i=index[j],a=guides[sector[k]].p,b=guides[sector[k+1]].p
   const w=factors[k],r=factors[k+1]
   const x=w*lerp(a.x,b.x,r),y=w*lerp(a.y,b.y,r),z=w*lerp(a.z,b.z,r)
   offset[i]=x;offset[i+1]=y;offset[i+2]=z
  }
  revision++
 }
 function pose(m,inside,pinched,lag){
  if(!visible||bald)inside=true
  extra.pose(then,m,inside)
  if(!inside){
   slide.constrain(m)
   if(neckJoint.mark)slide.yieldToContacts(m)
  }
  if(!inside&&!strands)strands=combStrands(T,parent,scan,locks,rest,bind,pos,norm,map,plane,dyes,pool)
  if(strands)strands.pose(m,inside,pinched,lag,revision)
 }
 return {offset,advance,pose,cover:slide.cover,guides,extra,withoutLocks,get visible(){return visible&&!bald},
  setBald(on){bald=on},
  setVisible(on){visible=!!on;if(strands&&!visible)strands.mesh.visible=false;revision++},
  refit(){revision++},get revision(){return revision},get strands(){return strands}}
}

// A single skinned draw, with tapered locks, split ends and flyaways.
// Contacts always hit the original moving surface. These fine fibres
// cannot intercept a gesture intended for an eye, eyelid or nearby tool.
function combStrands(T,parent,scan,locks,rest,bind,pos,norm,map,plane,dyes,pool){
 const {tris:F,src}=scan,A=new Uint16Array(scanBytes(strandMap.data).buffer)
 const B=new Uint16Array(scanBytes(strandMap.commands).buffer)
 const count=A.length/3,geometry=new T.BufferGeometry(),steps=3
 const indices=[],stroke=new Float32Array(count*steps*4),uv=new Float32Array(count*steps*2)
 const out=new Float32Array(count*steps*3),directions=new Float32Array(out.length)
 const chart=new Float32Array(count*steps*3)
 const index=new Int32Array(count*3),shape=new Float32Array(count*9),center=new Float32Array(count*3)
 const source=new Float32Array(count*3),strength=new Float32Array(count),ranges=[]
 let start=0
 for(let j=0;j<B.length;j+=6){
  const n=B[j],radius=B[j+1]*.01,rise=B[j+2]*.01,tail=B[j+3]*.01,tone=B[j+4]/255,layer=B[j+5]
  ranges.push(start,start+n)
  for(let s=0;s<n;s++){
   const i=start+s,k=3*i,d=i*9,t=s/(n-1)
   const handle=3*(A[k]+(A[k+1]&7)*65536)
   const a=F[handle],b=F[handle+1],c=F[handle+2]
   const u=(A[k+1]>>3&255)/255,v=((A[k+1]>>11)*8+(A[k+2]&7))/255,w=1-u-v
   const at=(F,j,s)=>F[a*s+j]*u+F[b*s+j]*v+F[c*s+j]*w
   const x=at(rest,0,3),y=at(rest,1,3),z=at(rest,2,3)
   const r=Math.max(1,Math.hypot(x,z)),h=clamp((y-44)*.016,-.89,.58)
   index[k]=3*a;index[k+1]=3*b;index[k+2]=3*c
   source[k]=314+x;source[k+1]=at(bind,1,3);source[k+2]=z
   const shapeT=Math.sin(Math.PI*(.036+t*.964))
   const curl=Math.sin(t*5.1+tone*3.7)
   shape[d]=u;shape[d+1]=v
   shape[d+2]=x/r;shape[d+3]=h;shape[d+4]=z/r
   shape[d+5]=radius*(.035+.965*Math.pow(Math.max(0,shapeT),layer?.55:.84))
   shape[d+6]=-.09+rise*(1-.61*footSoft(20,34,z)*footSoft(43,62,y))*(.91+.081*curl)*footSoft(0,.18,t)*(.36+.7*t)
   shape[d+7]=tail*footSoft(.72,1,t)*(y>79?1:layer===2?.58:.08)
   shape[d+8]=(.19+rise*.19)*curl*shapeT
   for(let b=0;b<steps;b++){
    const p=i*steps+b
    chart[p*3]=x;chart[p*3+1]=y;chart[p*3+2]=z
    stroke[p*4]=b-1;stroke[p*4+1]=t;stroke[p*4+2]=tone;stroke[p*4+3]=source[k+1]
    uv[p*2]=at(src,3,8);uv[p*2+1]=at(src,4,8)
    if(s&&b<2)indices.push(p-3,p,p+1,p-3,p+1,p-2)
   }
  }
  start+=n
 }
 const material=new T.MeshPhongMaterial({side:T.DoubleSide,transparent:true,depthWrite:false,
  shininess:37,specular:0x1a1622,forceSinglePass:true})
 material.onBeforeCompile=sh=>{
  const common='varying vec4 strand;varying vec3 strandColor;\n'
  Object.assign(sh.uniforms,dyes.fibre)
  sh.uniforms.coat={value:map};sh.uniforms.opening=plane
  sh.vertexShader=common+fibreDyeGLSL+'attribute vec3 strandChart;attribute vec4 strandPath;uniform sampler2D coat;\n'+sh.vertexShader.replace(
   '#include <begin_vertex>',`
   #include <begin_vertex>
   strand=strandPath;
   vec3 c=texture2D(coat,uv).rgb;
   strandColor=mix(clamp(c,vec3(.21,.183,.26),vec3(.764,.741,.892)),vec3(.607,.53,.67),.37);
   strandColor=dyeScan(strandChart,strandColor);
   `)
  sh.fragmentShader=common+'uniform vec3 opening;\n'+sh.fragmentShader.replace(
   '#include <color_fragment>',`
   if(strand.w<opening.x)discard;
   float x=strand.x,y=strand.y,k=strand.z;
   float dist=abs(x);
   float feather=max(.062,min(.39,fwidth(x)*.77));
   float fade=smoothstep(.0,.23,y)*(1.-smoothstep(.826,1.,y));
   float fibre=sin(17.72*x+1.2*sin(y*5.7+k*8.)+k*42.)*.5+.5;
   float fine=(fibre-.5)*(1.-smoothstep(.036,.49,fwidth(x)));
   float edge=1.-smoothstep(.59-feather,.96+feather,dist);
   diffuseColor.rgb=strandColor*(.624+.73*k+fine*.37+.104*(1.-dist));
   diffuseColor.a=fade*edge*(.58+fine*.22);
   `).replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal*=faceDirection;')
 }
 const P=new T.BufferAttribute(out,3).setUsage(T.DynamicDrawUsage)
 const N=new T.BufferAttribute(directions,3).setUsage(T.DynamicDrawUsage)
 geometry.setAttribute('position',P);geometry.setAttribute('normal',N)
 geometry.setAttribute('strandChart',new T.BufferAttribute(chart,3))
 geometry.setAttribute('strandPath',new T.BufferAttribute(stroke,4))
 geometry.setAttribute('uv',new T.BufferAttribute(uv,2));geometry.setIndex(indices)
 const mesh=new T.Mesh(geometry,material)
 mesh.name='发丝 · 分束与发梢';mesh.raycast=()=>{};mesh.userData.binding=true
 mesh.frustumCulled=false;mesh.receiveShadow=true;mesh.renderOrder=6
 parent.add(mesh)
 let lastMarks,damageVersion=-1,version=-1,wasPulled=false,before=0
 const matrix=new Float64Array(16),stats={count,curves:B.length/6,updates:0}
 function coverage(){
  if(lastMarks===s.marks&&damageVersion===markRevision)return false
  lastMarks=s.marks;damageVersion=markRevision;strength.fill(1)
  // Never cover a shorter or scorched tuft with its intact silhouette.
  // Mask only strands that touch the same side of the styled scan.
  for(const m of s.marks){
   if(!m.hair||!m.trace?.length||m.i===2)continue
   for(let v=0;v<ranges.length;v+=2){
    let show=1
    for(let i=ranges[v];i<ranges[v+1];i++){
     const k=3*i
     for(const p of m.trace){
      if(!p)continue
      const x=p[0]-source[k],y=p[1]-source[k+1],z=p[2]-source[k+2]
      const r=m.etch?m.reach:m.i===5?13:m.i===7?9:6
      const coverage=footSoft(r*r*.19,r*r,x*x+y*y+z*z)
      show=Math.min(show,m.etch?lerp(1,coverage,p[3]):coverage)
     }
     strength[i]=Math.min(strength[i],show)
    }
   }
  }
  return true
 }
 // Borrow the projection scratch only during this synchronous update.
 // The visible attributes remain independent of the next collision map.
 let batch
 function project(){
  if(!simulation.webBudget||!pool?.ops?.poseStrands)return false
  const buf=pool.borrowProjection?.()
  if(!buf||buf.buffer!==pos.buffer)return false
  if(!batch){
   const ids=32,sp=ids+index.length,load=sp+shape.length,run=load+strength.length
   const mid=run+ranges.length,points=mid+center.length,axes=points+out.length
   if(axes+directions.length>buf.length)return false
   const address=i=>buf.byteOffset+4*i
   const frame=new Float64Array(buf.buffer,buf.byteOffset,16)
   const rows=new Uint32Array(buf.buffer,buf.byteOffset,buf.length)
   const position=buf.subarray(points,axes),normal=buf.subarray(axes,axes+directions.length)
   batch=()=>{
    frame.set(matrix);rows.set(index,ids);buf.set(shape,sp);buf.set(strength,load);rows.set(ranges,run)
    pool.ops.poseStrands(pos.byteOffset,frame.byteOffset,address(ids),address(sp),address(load),
     address(run),ranges.length,count,address(mid),position.byteOffset,normal.byteOffset,wardFloorZ+.05)
    out.set(position);directions.set(normal)
   }
  }
  batch()
  return true
 }
 function pose(m,inside,pinched,lag,revision){
  mesh.visible=!inside
  if(inside)return
  let dirty=coverage()||pinched||wasPulled||version!==revision||Math.abs(before-lag)>.0003
  if(!dirty)for(let i=0;i<15;i++)if(Math.abs(matrix[i]-m[i])>(i<12?.00008:.003)){dirty=true;break}
  if(!dirty)return
  matrix.set(m);version=revision;wasPulled=pinched;before=lag;stats.updates++
  if(project()){
   P.needsUpdate=N.needsUpdate=true
   return
  }
  for(let k=0,j=0;k<index.length;k+=3,j+=9){
   const a=index[k],b=index[k+1],c=index[k+2],u=shape[j],v=shape[j+1],w=1-u-v
   center[k]=pos[a]*u+pos[b]*v+pos[c]*w
   center[k+1]=pos[a+1]*u+pos[b+1]*v+pos[c+1]*w
   center[k+2]=pos[a+2]*u+pos[b+2]*v+pos[c+2]*w
  }
  for(let r=0;r<ranges.length;r+=2){
   const start=ranges[r],end=ranges[r+1]
   for(let i=start;i<end;i++){
    const k=i*3,d=i*9,prev=i===start?k:k-3,next=i===end-1?k:k+3
    const a=shape[d+2],b=shape[d+3],c=shape[d+4]
    let nx=m[0]*a+m[4]*b+m[8]*c,ny=m[1]*a+m[5]*b+m[9]*c,nz=m[2]*a+m[6]*b+m[10]*c
    let tx=center[next]-center[prev],ty=center[next+1]-center[prev+1],tz=center[next+2]-center[prev+2]
    const inv=1/Math.max(.01,Math.sqrt(tx*tx+ty*ty+tz*tz))
    tx*=inv;ty*=inv;tz*=inv
    let bx=ty*nz-tz*ny,by=tz*nx-tx*nz,bz=tx*ny-ty*nx
    const size=1/Math.max(.08,Math.sqrt(bx*bx+by*by+bz*bz))
    bx*=size;by*=size;bz*=size
    nx=by*tz-bz*ty;ny=bz*tx-bx*tz;nz=bx*ty-by*tx
    const weight=strength[i],width=shape[d+5]*weight,rise=shape[d+6]*weight
    const drop=shape[d+7]*weight,bow=shape[d+8],drape=drop*(.14+.18*Math.max(0,-nz))
    // Follow a pulled patch without letting one sample span a torn gap.
    const smooth=i>start&&i<end-1?.18:0
    const x=center[k]+smooth*(center[prev]+center[next]-2*center[k])+tx*drop+bx*bow
    const y=center[k+1]+smooth*(center[prev+1]+center[next+1]-2*center[k+1])+ty*drop+by*bow
    const z=center[k+2]+smooth*(center[prev+2]+center[next+2]-2*center[k+2])+tz*drop+bz*bow-drape
    for(let j=-1;j<=1;j++){
     const p=d+3+j*3,h=rise+(j===0?.23:-.096)*width
     out[p]=x+nx*h+bx*j*width
     out[p+1]=y+ny*h+by*j*width
     out[p+2]=Math.max(wardFloorZ+.05,z+nz*h+bz*j*width)
     directions[p]=nx+.31*bx*j;directions[p+1]=ny+.31*by*j;directions[p+2]=nz+.31*bz*j
    }
   }
  }
  P.needsUpdate=N.needsUpdate=true
 }
 return {pose,stats,mesh,source,index,shape}
}

// One deforming hair surface, independently movable over the scalp.
// Keep the acquired material coordinates for the duration of a drag:
// sliding the picked point across a seam must never recruit face vertices.
function makeHairSlide(T,scan,locks,rest,P,N){
 const V=T.Vector3,ids=[]
 for(let i=0;i<hairSamples.end;i++)if(!scan.region[i]&&locks.field[i]>0)ids.push(3*i)
 const indices=Uint32Array.from(ids),count=indices.length
 let wrap=null,cache=null
 const c=new V(.46*.956,(44.3-52)*.955,2.75*.935)
 const rx=32.52*.956,ry=38.45*.955,rz=36.48*.935
 // Sample the actual temple and brow of the closed scan on a
 // normalized ellipsoid. The table only exists once a lock is pulled.
 const W=96,H=54,scale=W/(2*Math.PI)
 function scalp(){
  const r=new Float32Array(W*H)
  for(let i=0;i<scan.n;i++){
   if(scan.region[i]||locks.field[i]>=0)continue
   const j=3*i,x=(rest[j]-.46)/32.52,y=(rest[j+1]-44.3)/38.45,z=(rest[j+2]-2.75)/36.48
   const d=Math.sqrt(x*x+y*y+z*z)
   if(d<.94||d>1.26||y/d>.78)continue
   const u=Math.round(Math.atan2(x,z)*scale+W),v=Math.round((y/d+1)*28)
   for(let b=Math.max(0,v-2);b<=v+2;b++)for(let a=u-2;a<=u+2;a++){
    const k=b*W+a%W
    r[k]=Math.max(r[k],d-.004*((a-u)**2+(b-v)**2))
   }
  }
  for(let i=0;i<r.length;i++)r[i]=Math.max(.99,r[i])
  return r
 }
 function radius(table,x,y,z,h){
  const u=Math.atan2(x,z)*scale+W,v=clamp((1+y/h)*28,0,H-1.01)
  const k=u|0,j=v|0,a=j*W+k%W,b=j*W+(k+1)%W
  return lerp(lerp(table[a],table[b],u-k),lerp(table[a+W],table[b+W],u-k),v-j)
 }
 // The scan and the generated ribbons share these pressure-adjusted
 // positions. Like the independent strand guides, they yield against
 // the deck and the body without feeding a load back into the skull.
 const nearby=[]
 function yieldToContacts(m){
  const x=m[12],y=m[13],z=m[14]
  const sheet=bedPresent()&&z>mattressZ&&overEdge(x,y)<60
  const low=sheet?mattressZ:wardFloorZ
  nearby.length=0
  for(const g of simulation.groups){
   if(g.off||g.tag!=='trunk'&&(!g.e||g.i>1))continue
   if(g.x1<x-58||g.x0>x+58||g.y1<y-58||g.y0>y+58||g.z1<z-58||g.z0>z+58)continue
   for(const v of g.spans){
    if(!v.r)continue
    const dx=x-v.a.x,dy=y-v.a.y,dz=z-v.a.z
    const t=clamp((dx*v.x+dy*v.y+dz*v.z)/(v.l2||1),0,1)
    if((dx-v.x*t)**2+(dy-v.y*t)**2+(dz-v.z*t)**2<(v.r+56)**2)nearby.push(v)
   }
  }
  if(!nearby.length&&z>low+58)return
  for(let j=0;j<count;j++){
   const k=indices[j]
   let u=P[k],v=P[k+1],w=P[k+2]
   for(let i=0;i<nearby.length;i++){
    const b=nearby[i]
    if(u<b.x0-1||u>b.x1+1||v<b.y0-1||v>b.y1+1||w<b.z0-1||w>b.z1+1)continue
    let dx=u-b.a.x,dy=v-b.a.y,dz=w-b.a.z
    const t=clamp((dx*b.x+dy*b.y+dz*b.z)/(b.l2||1),0,1)
    dx-=t*b.x;dy-=t*b.y;dz-=t*b.z
    const r=Math.sqrt(dx*dx+dy*dy+dz*dz),d=b.r+1-r
    if(d<=0||r<.1)continue
    const f=d*d/((d+1.2)*r)
    u+=dx*f;v+=dy*f;w+=dz*f
   }
   if(w<low+1){
    const deck=sheet?Math.max(wardFloorZ,low-2.4*Math.max(0,overEdge(u,v))):low
    const d=deck+1-w
    if(d>0)w+=d*d/(1+d)
   }
   P[k]=u;P[k+1]=v;P[k+2]=w
  }
 }
 function constrain(m){
  if(!wrap)return
  // Roaming tips, pinches, and moving knots all use the final skull
  // pose. The distance table is authored by the actual worn band.
  for(let j=0;j<count;j++){
   const k=indices[j]
   const x=P[k]-m[12],y=P[k+1]-m[13],z=P[k+2]-m[14]
   const h=x*m[4]+y*m[5]+z*m[6]
   if(h< -19||h>53)continue
   const u=x*m[0]+y*m[1]+z*m[2],w=x*m[8]+y*m[9]+z*m[10]
   const r2=u*u+w*w
   if(r2>48*48||r2<1)continue
   const bound=wrap.radius(u,h,w)
   if(!bound||r2>=(bound+6)**2)continue
   // A hard maximum would place both sides of a thin lock at the
   // same radius. Keep a strictly increasing profile through the band,
   // so the back of the lock never flickers against its front.
   const r=Math.sqrt(r2),gap=r-bound
   const lift=gap< -6?-gap+.3*Math.exp((gap+6)*.2):
    .3*footSoft(6,-6,gap)+(6-gap)*(6-gap)/24
   const f=lift/r
   P[k]+=f*(u*m[0]+w*m[8])
   P[k+1]+=f*(u*m[1]+w*m[9])
   P[k+2]+=f*(u*m[2]+w*m[10])
  }
 }
 function grip(q,skull){
  const anchor=q.anchor,R=91
  if(!cache)cache={bound:scalp(),saved:new Float32Array(6*count),weight:new Float32Array(5*count)}
  const {bound,saved,weight}=cache
  const centre=new V(),delta=new V(),p=new V(),n=new V(),axis=new V()
  const contact=new V(),hub=new V(),rotation=new V(),guide=new V(),turn=new T.Quaternion()
  let applied=false
  function anchorAt(a){
   centre.setScalar(0)
   for(let j=0;j<3;j++)centre.addScaledVector(p.fromArray(a,3*anchor[j]),anchor[j+3])
  }
  // Two continuously blended radii. A small motion bends a local tuft.
  // Pull neighbouring locks along the scalp but transmit less tension
  // near the crown. The bind coordinates keep both sides of UV seams
  // attached to the same moving root, even with a hat or a rolled head.
  anchorAt(rest)
  for(let j=0,l=0;j<count;j++,l+=5){
   const k=indices[j],u=rest[k]-centre.x,v=rest[k+1]-centre.y,w=rest[k+2]-centre.z
   const d=u*u+.72*v*v+w*w
   const root=footSoft(7.2,37.4,rest[k+1])
   const a=root*Math.exp(-d/530),b=root*Math.exp(-d/2330),s=root*Math.exp(-d/4820)
   weight[l]=.73*a+.25*b+.02*s
   weight[l+1]=.72*b+.28*s
   weight[l+2]=-2*(.73/530*a+.25/2330*b+.02/4820*s)
   weight[l+3]=-2*(.72/2330*b+.28/4820*s)
   weight[l+4]=b
  }
  function revert(){
   if(!applied)return
   for(let j=0,r=0;j<count;j++,r+=6){
    const k=indices[j]
    P[k]=saved[r];P[k+1]=saved[r+1];P[k+2]=saved[r+2]
    N[k]=saved[r+3];N[k+1]=saved[r+4];N[k+2]=saved[r+5]
   }
   applied=false
  }
  function deform(vector,roll){
   if(applied)revert()
   anchorAt(P)
   const m=skull.matrix.elements
   hub.copy(c).applyMatrix4(skull.matrix)
   const base=axis.subVectors(centre,hub).length()
   axis.normalize()
   delta.set(vector.x,-vector.y,vector.z).clampLength(0,R*.537)
   // Carry coherent bundles along an arc. Only the remaining radial
   // distance stretches the lock. Translating the whole displacement
   // first would push the leading temple through the cheek.
   guide.subVectors(centre,hub).add(delta)
   const along=guide.dot(axis)
   if(along<base*.51)guide.addScaledVector(axis,base*.51-along)
   const stretch=Math.max(-.06*base,guide.length()-base)
   guide.normalize()
   rotation.crossVectors(axis,guide)
   const sweep=.968*Math.atan2(rotation.length(),guide.dot(axis))
   rotation.normalize()
   delta.copy(guide).multiplyScalar(stretch)
   const tension=vector.length()+Math.abs(roll||0)*12
   const broad=footSoft(4,34,vector.length()),twist=.475*Math.tanh(roll||0)
   for(let j=0,r=0,l=0;j<count;j++,r+=6,l+=5){
    const k=indices[j]
    const a=P[k],b=P[k+1],d=P[k+2],i=N[k],v=N[k+1],w=N[k+2]
    saved[r]=a;saved[r+1]=b;saved[r+2]=d
    saved[r+3]=i;saved[r+4]=v;saved[r+5]=w
    if(!weight[l])continue
    const weightAt=lerp(weight[l],weight[l+1],broad)
    const f=lerp(weight[l+2],weight[l+3],broad)
    const x=a-centre.x,y=b-centre.y,z=d-centre.z
    p.set(x,y,z)
    n.set(i,v,w)
    if(twist){
     const angle=twist*weight[l+4]
     p.applyAxisAngle(axis,angle)
     n.applyAxisAngle(axis,angle)
    }
    const q=n.dot(delta)*f/Math.max(.34,1+f*p.dot(delta))
    n.addScaledVector(p,-q).normalize()
    p.add(centre)
    if(sweep>.00001){
     turn.setFromAxisAngle(rotation,sweep*weightAt)
     p.sub(hub).applyQuaternion(turn).add(hub)
     n.applyQuaternion(turn)
    }
    p.addScaledVector(delta,weightAt)
    // Slide in normalized scalp space. Stop through-centre
    // travel before projection, but preserve the tangent. A soft
    // barrier keeps adjacent layers distinct instead of projecting
    // both sides of each lock onto the same surface.
    const dx=p.x-m[12],dy=p.y-m[13],dz=p.z-m[14]
    const X=(dx*m[0]+dy*m[1]+dz*m[2]-c.x)/rx
    const Y=(dx*m[4]+dy*m[5]+dz*m[6]-c.y)/ry
    const Z=(dx*m[8]+dy*m[9]+dz*m[10]-c.z)/rz
    if(X*X+Y*Y+Z*Z<1.77){
     const ox=a-m[12],oy=b-m[13],oz=d-m[14]
     const u=(ox*m[0]+oy*m[1]+oz*m[2]-c.x)/rx
     const h=(ox*m[4]+oy*m[5]+oz*m[6]-c.y)/ry
     const s=(ox*m[8]+oy*m[9]+oz*m[10]-c.z)/rz
     const l=Math.sqrt(u*u+h*h+s*s)
     const carry=Math.max(0,(.45*l-u*X-h*Y-s*Z)/(l*l))
     const U=X+carry*u,H=Y+carry*h,S=Z+carry*s
     const dist=Math.sqrt(U*U+H*H+S*S)
     const strength=footSoft(0,12,tension*weightAt)*footSoft(.79,.52,H/dist)
     const target=lerp(Math.min(.985,l)-.092,radius(bound,U,H,S,dist)+.03+.21*clamp(l-1,-.07,.11),strength)
     const gap=dist-target
     if(gap<.09||carry>0){
      const lift=gap<-.09?-gap+.009*Math.exp(6*(gap+.09)):
       gap<.09?(.09-gap)**2/.36+.009*footSoft(.09,-.09,gap):0
      const f=1+lift/dist,vx=(U*f-X)*rx,vy=(H*f-Y)*ry,vz=(S*f-Z)*rz
      p.x+=vx*m[0]+vy*m[4]+vz*m[8]
      p.y+=vx*m[1]+vy*m[5]+vz*m[9]
      p.z+=vx*m[2]+vy*m[6]+vz*m[10]
      const aa=U/rx,bb=H/ry,cc=S/rz
      contact.set(aa*m[0]+bb*m[4]+cc*m[8],aa*m[1]+bb*m[5]+cc*m[9],aa*m[2]+bb*m[6]+cc*m[10]).normalize()
      if(contact.dot(n)<0)contact.negate()
      n.lerp(contact,footSoft(.09,-.12,gap)*.86).normalize()
     }
    }
    p.toArray(P,k)
    if(n.lengthSq()<.001)n.copy(axis)
    n.toArray(N,k)
   }
   applied=true
  }
  return {deform,revert,R,count}
 }
 return {grip,constrain,yieldToContacts,cover(band){wrap=band}}
}
