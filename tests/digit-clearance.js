// node tests/continuity.cjs --digit-clearance
// Switch the palm or foot through multiple orientations and drive each
// digit independently. The measured skin and triangle checks below
// are independent of the game's sparse contact strips.
{
 Object.assign(s,{motion:true,detail:true,pain:0,footwear:barePair()})
 for(let j=0;j<40;j++)simulate()
 a.render(1000)
 const meta=new Float32Array(scanBuffer(scanRefinement.handData))
 const rings=[[],[],[],[],[]]
 for(let i=0;i<scanRefinement.handCount;){
  const f=meta[i*7],along=meta[i*7+1]
  if(f<0){i++;continue}
  let end=i+1
  while(end<scanRefinement.handCount&&meta[end*7]===f&&meta[end*7+1]===along)end++
  const id=rest.getX(scanRefinement.handStart+i)<0?1:2
  let r=0
  for(let j=i;j<end;j++)r=Math.max(r,Math.hypot(meta[7*j+2],meta[7*j+3]))
  if(id===1)rings[f].push({h:along*2,r,pos:0,
   u:.5*(meta[7*i+2]+meta[7*(i+Math.floor((end-i)/2))+2]),w:.5*(meta[7*i+3]+meta[7*(i+Math.floor((end-i)/2))+3])})
  i=end
 }
 const round=v=>+v.toFixed(3)
 // At a tip-to-tip pinch the two spherical bounds can overlap while
 // the actual pads are separate. Require a strictly separating plane
 // for ALL vertices on both material patches, including nail vertices.
 // This proves separation of the triangles too. Use the real scan per
 // side and an independent angular search, never the physics solver.
 const pads={1:[[],[]],2:[[],[]]}
 for(let i=0;i<scanRefinement.handCount;i++){
  const f=meta[7*i],d=meta[7*i+1]
  if(f===0&&d>=17||f===4&&d>=7){
   const id=rest.getX(scanRefinement.handStart+i)<0?1:2
   pads[id][f===4?1:0].push({d,u:meta[7*i+2],v:meta[7*i+3],p:new THREE.Vector3()})
  }
 }
 let checked=0,minimum=Infinity
 function plane(e){
  const [A,B]=pads[e.id]
  const point=new THREE.Vector3(),U=point.clone(),W=point.clone(),dir=point.clone()
  for(const part of [A,B]){
   let last=-1
   const T=e.tracks[part===A?0:4]
   for(const v of part){
    if(last!==v.d){
     last=v.d
     const t=last*2,k=9*Math.floor(t)
     const axis=i=>new THREE.Vector3().fromArray(T,k+i).lerp(new THREE.Vector3().fromArray(T,k+i+9),t%1)
     point.copy(axis(0));U.copy(axis(3)).normalize()
     W.copy(axis(6));W.addScaledVector(U,-W.dot(U)).normalize()
    }
    v.p.copy(point).addScaledVector(U,v.u).addScaledVector(W,v.v)
   }
  }
  let best=Infinity
  for(const a of A)for(const b of B){
   const d=a.p.distanceToSquared(b.p)
   if(d<best){best=d;dir.subVectors(b.p,a.p)}
  }
  dir.normalize()
  const projected=n=>{
   let top=-Infinity,bottom=Infinity
   for(const a of A)top=Math.max(top,a.p.dot(n))
   for(const b of B)bottom=Math.min(bottom,b.p.dot(n))
   return bottom-top
  }
  let gap=projected(dir)
  const test=new THREE.Vector3()
  for(let step=.4;step>.000001&&gap<.075;step*=.5){
   for(let coord=0;coord<3;coord++)for(let sign of [-1,1]){
    test.copy(dir).setComponent(coord,dir.getComponent(coord)+sign*step).normalize()
    const g=projected(test)
    if(g>gap){gap=g;dir.copy(test)}
   }
  }
  assert(gap>0,'No separating plane between finger pads '+[e.id,e.handPose,gap])
  minimum=Math.min(minimum,gap);checked++
  return gap
 }
 function check(e){
  let worst=100,key='',certificate=null
  for(let j=0;j<5;j++){
   const T=e.tracks[j]
   for(let p of rings[j]){
    const h=p.h,k=9*Math.floor(h),u=h%1
    const center=v=>lerp(T[k+v],T[k+v+9],u)
    p.x=center(0)+p.u*center(3)+p.w*center(6);p.y=center(1)+p.u*center(4)+p.w*center(7);p.z=center(2)+p.u*center(5)+p.w*center(8)
   }
  }
  for(let j=1;j<5;j++)for(let i=0;i<j;i++){
   for(let p of rings[j])for(let b of rings[i]){
    const h=p.r+b.r,dis=(p.x-b.x)**2+(p.y-b.y)**2+(p.z-b.z)**2
    if(dis>(worst+h)**2)continue
    let gap=Math.sqrt(dis)-h
    if(i===0&&j===4&&gap<.12&&b.h>=38&&p.h>=17&&e.arch.pinch>0){
     certificate??=plane(e)
     gap=certificate
    }
    if(gap<worst){worst=gap;key=i+'-'+j+' '+round(b.h*.5)+'/'+round(p.h*.5)}
   }
  }
  return {worst,key}
 }
 let samples=0,worstGap=Infinity,peak=0
 for(let id of [1,2]){
  const c=rig[id].main,e=c.edges.at(-1)
  for(const n of [e.a,e.b]){
   n.x=314+side(id)*74;n.y=n.by
   n.z=0;n.lift=88-bindHeight(id,n)
  }
  const step=()=>{e.live=false;stepDigits(c,e)}
  for(const phase of [0,1,2,3,4,5]){
   let best={worst:Infinity},bad=0,count=0,jump=0
   e.roll=0
   e.mount=phase===1?Math.PI:phase===2?-Math.PI*.5:phase===4?.71:0
   e.fingers.fill(phase===3?.98:.09)
   for(let i=0;i<36;i++)step()
   for(let i=0;i<5;i++)for(let turn of [-1,1]){
    const op={e,f:i,along:1,length:handBones[i][5].reduce((v,l)=>v+l),chain:e.digits[i],zone:'finger'}
    const pr=a.patient.precision
    pr.begin(op,{})
    const d=side(id)
    const strength=phase===5?.56:1
    pr.move(new THREE.Vector3((phase===3?2:15)*turn*d,phase===4?-7:phase===3?-2:13,phase===1?16:phase===5?4:-12).multiplyScalar(strength),turn*.26)
    for(let k=0;k<34;k++){
     if(k===20)pr.release(false)
     const prev=e.tracks[4].slice(33*9,33*9+3)
     step()
     jump=Math.max(jump,Math.hypot(...prev.map((x,i)=>x-e.tracks[4][33*9+i])))
     const score=check(e);if(score.worst<0)bad++
     count++
     if(score.worst<best.worst)best={...score,f:i,t:turn,k}
    }
   }
   assert(!bad&&best.worst>0,'Interdigital overlap '+[id,phase,best.key,best.f,best.t,best.k])
   worstGap=Math.min(worstGap,best.worst)
   peak=Math.max(peak,jump)
   samples+=count
  }
 }
 assert.equal(samples,4080)
 assert(peak<4.5,'Thumb popped by '+peak)
 console.log('OK ',samples,'steps with asymmetric finger profiles, minimum clearance',round(worstGap),'peak thumb step',round(peak))
 // Viewer previews share both the physical support and the runtime
 // finger-to-finger contact solver. Sweep the transitions between
 // poses too, since the settled poses alone miss transient crossings.
 let count=0,minGap=Infinity,maxStep=0,bad=0,hit=''
 for(const id of [1,2]){
  const c=rig[id].main,e=c.edges.at(-1)
  for(const n of [e.a,e.b]){
   n.x=314+side(id)*74;n.y=n.by
   n.z=0;n.lift=88-bindHeight(id,n)
  }
  e.roll=0
  for(const t of [0,.5,1,1.5]){
   e.mount=t*Math.PI
   for(const mode of [0,1,2,4,3,2,1,4,0]){
    e.handPose=mode
    for(let k=0;k<35;k++){
     const start=e.tracks[4].slice(33*9,33*9+3)
     e.live=false;advanceDigits()
     if(k<5&&!mode)continue
     const jump=Math.hypot(...start.map((x,i)=>x-e.tracks[4][33*9+i]))
     const r=check(e)
     if(r.worst<minGap){minGap=r.worst;hit=[id,t,mode,k,r.key]}
     if(r.worst<0)bad++
     maxStep=Math.max(maxStep,jump)
     count++
    }
   }
  }
 }
 assert(count===2440&&!bad&&minGap>0,'Folded fingers crossed '+[minGap,hit])
 assert(maxStep<4.5,'Thumb jumped when switching gestures '+maxStep)
 assert(checked>0)
 console.log('OK ',checked,'opposed pad pairs separated by actual surface planes, min',round(minimum))
 console.log('OK ',count,'gesture transitions, minimum clearance',round(minGap),'peak thumb step',round(maxStep))
}
{
 const {feet:F,sections,precision:pr}=a.patient
 const {start,end,skin,field}=F, cases=[]
 const R=sections.regionAt,faces=[[],[]],V=new Float32Array(3*end),N=V.slice()
 const T=THREE
 Object.assign(s,{motion:true,footwear:barePair(),detail:true,pain:0})
 for(let i=0;i<40;i++)simulate()
 a.render(2050)
 const tri=g.index.array
 for(let k=0;k<g.drawRange.count;k+=3){
  const i=tri[k],j=tri[k+1],l=tri[k+2]
  if(i>=start&&i<end&&j>=start&&j<end&&l>=start&&l<end)
   faces[R[i]-5].push(i*3,j*3,l*3)
 }
 for(const id of [5,6]){
  const c=rig[id].main,e=c.edges.at(-1),foot=e.foot
  for(const n of [e.a,e.b]){
   n.x=314+side(id)*76;n.y=n.by-160;n.z=0;n.lift=94-bindHeight(id,n)
  }
  function tick(){contactBounds();stepDigits(c,e)}
  for(const t of [0,.5,1,-.5]){
   c.roll=e.roll=t*Math.PI;c.roll+=side(id)*.085;e.rollV=0
   for(let i=0;i<50;i++)tick()
   for(let f=0;f<5;f++)for(const k of [-1,1]){
    const p=footBones[id][f],q=p.at(-1),b=p[0],length=soleC*(q[1]-b[1])+soleD*(q[2]-b[2])
    const op={zone:'toe',e,f,length,along:.92,chain:e.digits[f]}
    pr.begin(op,{})
    pr.move(new T.Vector3(side(id)*8*k,-9*k,-7),k*.56)
    for(let i=0;i<32;i++){
     if(i===19)pr.release(false)
     tick()
     cases.push({id,key:[id,f,k,t,i],matrices:foot.matrices.slice(),arch:{mat:foot.arch.mat.slice()}})
    }
   }
  }
 }
 const point={}
 function assess(foot){
  const id=foot.id,t=faces[id-5]
  for(let i=start;i<end;i++){
   if(R[i]!==id)continue
   skin(point,i,foot)
   const k=i*3
   V[k]=point.x;V[k+1]=point.y;V[k+2]=point.z
   N[k]=N[k+1]=N[k+2]=0
  }
  let worst=1,bad=0,where=-1
  for(let pass=0;pass<2;pass++)for(let q=0;q<t.length;q+=3){
   const i=t[q],j=t[q+1],l=t[q+2]
   const x=V[j]-V[i],y=V[j+1]-V[i+1],z=V[j+2]-V[i+2],u=V[l]-V[i],v=V[l+1]-V[i+1],w=V[l+2]-V[i+2]
   const a=y*w-z*v,b=z*u-x*w,c=x*v-y*u
   if(!pass){
    N[i]+=a;N[j]+=a;N[l]+=a;N[i+1]+=b;N[j+1]+=b;N[l+1]+=b;N[i+2]+=c;N[j+2]+=c;N[l+2]+=c
   }else{
    const dot=a*(N[i]+N[j]+N[l])+b*(N[i+1]+N[j+1]+N[l+1])+c*(N[i+2]+N[j+2]+N[l+2])
    if(dot<=0){
     bad++
     if(dot<worst){worst=dot;where=i/3-start}
    }
   }
  }
  return {bad,where}
 }
 // Moller-Trumbore segment test, finite segment instead of infinite ray
 function pierce(i,j,a,b,c){
  const x=V[j]-V[i],y=V[j+1]-V[i+1],z=V[j+2]-V[i+2]
  const ax=V[b]-V[a],ay=V[b+1]-V[a+1],az=V[b+2]-V[a+2]
  const bx=V[c]-V[a],by=V[c+1]-V[a+1],bz=V[c+2]-V[a+2]
  const px=y*bz-z*by,py=z*bx-x*bz,pz=x*by-y*bx,det=px*ax+py*ay+pz*az
  if(Math.abs(det)<1e-8)return false
  const dx=V[i]-V[a],dy=V[i+1]-V[a+1],dz=V[i+2]-V[a+2]
  const u=(px*dx+py*dy+pz*dz)/det
  if(u<=0||u>=1)return false
  const qx=dy*az-dz*ay,qy=dz*ax-dx*az,qz=dx*ay-dy*ax
  const v=(x*qx+y*qy+z*qz)/det
  if(v<=0||u+v>=1)return false
  const t=(qx*bx+qy*by+qz*bz)/det
  return t>0&&t<1
 }
 const tables=faces.map(faces=>{
  const rows=[[],[],[],[],[]]
  for(let k=0;k<faces.length;k+=3){
   const [i,j,l]=faces.slice(k,k+3),m=(i/3-start)*6,h=(j/3-start)*6,n=(l/3-start)*6
   if(field[m+1]===0&&field[h+1]===0&&field[n+1]===0)continue
   const f=field[m]
   if(f!==field[h]||f!==field[n])continue
   rows[f].push({i,j,l,m,x:0,y:0,z:0,X:0,Y:0,Z:0})
  }
  return rows
 })
 function pairs(foot){
  const table=tables[foot.id-5]
  for(const row of table){
   let min=999
   for(const q of row){
    const {i,j,l}=q
    q.x=Math.min(V[i],V[j],V[l]);q.y=Math.min(V[i+1],V[j+1],V[l+1]);q.z=Math.min(V[i+2],V[j+2],V[l+2])
    q.X=Math.max(V[i],V[j],V[l]);q.Y=Math.max(V[i+1],V[j+1],V[l+1]);q.Z=Math.max(V[i+2],V[j+2],V[l+2])
    min=Math.min(q.x,min)
   }
   row.min=min
   row.sort((a,b)=>a.x-b.x)
  }
  const hits=[0,0,0,0],depth=[0,0,0,0]
  for(let f=0;f<4;f++){
   const r=table[f],t=table[f+1]
   for(const p of r){
    if(p.X<t.min)continue
    for(const h of t){
     if(h.x>p.X)break
     if(h.X<p.x||h.Y<p.y||h.Z<p.z||p.Y<h.y||p.Z<h.z)continue
     const {i,j,l}=p,a=h.i,b=h.j,c=h.l
     if(a===i||a===j||a===l||b===i||b===j||b===l||c===i||c===j||c===l)continue
     if(pierce(i,j,a,b,c)||pierce(j,l,a,b,c)||pierce(l,i,a,b,c)||pierce(a,b,i,j,l)||pierce(b,c,i,j,l)||pierce(c,a,i,j,l)){
      hits[f]++;depth[f]=Math.max(field[p.m+5],field[h.m+5],depth[f])
     }
    }
   }
  }
  if(hits.some(v=>v))console.log('cross',foot.key.join(','),hits.join('/'),depth.map(q=>q.toFixed(0)).join('/'))
  return hits.reduce((a,b)=>a+b)
 }
 assert.equal(cases.length,2560)
 for(const foot of cases){
  const res=assess(foot)
  assert.equal(res.bad,0,"Inverted toe web at "+res.where+" in "+foot.key)
  // right foot is mirrored
  if(foot.id===5)for(let i=3*start;i<V.length;i+=3)V[i]=-V[i]
  const n=pairs(foot)
  assert.equal(n,0,"Toe surfaces intersected in "+foot.key)
 }
 console.log('OK ',cases.length,'steps of opposing toe pulls, independent skin triangle intersection checks')
}
