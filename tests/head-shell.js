// node tests/continuity.cjs --head-shell
{
 const p=a.patient,V=THREE.Vector3,{cranial,throat,dentition}=p,skull=dentition.mesh.parent
 const neck={id:0,p:0,cut:true,i:7,neck:true,r:11.8,y:neckLine,x:314}
 const crown={p:0,id:0,y:vaultY,crown:true,cut:true}
 Object.assign(s,{motion:false,detail:true,loose:{},pain:0,marks:[crown,neck]})
 // The hair group can hide a poorly registered surface at the
 // temples and occiput. Measure the actual scalp independently.
 p.hair.setVisible(false)
 markRevision++;rebuildRig();a.render(1025);a.scene.updateMatrixWorld(true)
 const point=new V(),M=new THREE.Matrix4()
 let tested=0,nearest=Infinity
 // Exact intersections against the triangles used in the live draw call,
 // bucketed by their projections onto two orthogonal planes.
 function walls(frame){
  const inv=frame.clone().invert()
  M.multiplyMatrices(inv,p.mesh.matrixWorld)
  const F=g.index.array,S=g.attributes.section,region=p.sections.regionAt,maps=[]
  const project=(i,axis)=>{
   point.fromBufferAttribute(position,i).applyMatrix4(M)
   const {x,y,z}=point
   return axis?[z,y,x]:[x,y,z]
  }
  const key=(u,v)=>Math.floor(u/3)+512*Math.floor(v/3)
  for(const axis of [0,1]){
   const bins=new Map()
   for(let i=0;i<g.drawRange.count;i+=3){
    const j=F[i],l=F[i+1],k=F[i+2]
    if(region[j]!==0&&region[j]!==3||S.getW(j)>.5)continue
    const [u,v,h]=project(j,axis),[b,c,d]=project(l,axis),[e,f,z]=project(k,axis)
    if(Math.abs(v)>120||Math.abs(u)>100||Math.abs(h)>100)continue
    const A=b-u,B=c-v,C=e-u,D=f-v,T=A*D-B*C
    if(Math.abs(T)<1e-7)continue
    const triangle=[u,v,h,A,B,C,D,T,d-h,z-h]
    for(let x=Math.floor(Math.min(u,b,e)/3);x<=Math.floor(Math.max(u,b,e)/3);x++)
    for(let y=Math.floor(Math.min(v,c,f)/3);y<=Math.floor(Math.max(v,c,f)/3);y++){
     const n=x+512*y
     if(!bins.has(n))bins.set(n,[])
     bins.get(n).push(triangle)
    }
   }
   maps.push((x,y,z)=>{
    let low=Infinity,high=-Infinity
    for(const [u,v,h,A,B,C,D,T,a,b] of bins.get(key(x,y))||[]){
     const r=((x-u)*D-(y-v)*C)/T,t=(A*(y-v)-B*(x-u))/T
     if(r< -1e-6||t< -1e-6||r+t>1.000001)continue
     const q=h+r*a+t*b
     low=Math.min(low,q);high=Math.max(high,q)
    }
    return high>0&&low<0?Math.max(z-high,low-z):-999
   })
  }
  return (o,filter=()=>true)=>{
   const T=o.geometry.attributes.position
   M.multiplyMatrices(inv,o.matrixWorld)
   let peak=-Infinity,where,samples=0
   for(let i=0;i<T.count;i++){
    point.fromBufferAttribute(T,i).applyMatrix4(M)
    if(!filter(point))continue
    const {x,y,z}=point
    const loss=Math.max(maps[0](x,y,z),maps[1](z,y,x))
    if(loss===-999)continue
    if(loss>peak){peak=loss;where=point.clone()}
    samples++
   }
   assert(samples>400,o.name+' has no projected samples')
   assert(peak<0,o.name+' outside surface by '+peak+' at '+where?.toArray())
   tested+=samples
   nearest=Math.min(nearest,-peak)
  }
 }
 // Interpolate the actual inner table independently of the fitted
 // profile. Its grid follows the outer table and shares the lip plane.
 const base=cranial.fitted.layers.base.geometry.attributes.position
 const cols=113,rows=33,start=cols*rows
 function radius(column,y){
  const i=start+column,j=i+(rows-1)*cols
  const r=k=>Math.hypot(base.getX(k)-vaultFit.x,(base.getZ(k)-vaultFit.z)*30.7/33)
  if(y<base.getY(i)||y>base.getY(j))return null
  const h=(y-base.getY(i))/(base.getY(j)-base.getY(i))*(rows-1)
  const row=Math.min(rows-2,Math.floor(h)),k=i+row*cols
  return lerp(r(k),r(k+cols),h-row)
 }
 const check=walls(skull.matrixWorld)
 for(const [key,o] of Object.entries(cranial.fitted.layers)){
  if(!o.visible)continue
  check(o)
  if(['leftBrain','rightBrain','hind'].includes(key)){
   const P=o.geometry.attributes.position
   let peak=-Infinity,n=0
   for(let i=0;i<P.count;i++){
    point.fromBufferAttribute(P,i)
    const x=point.x-vaultFit.x,z=point.z-vaultFit.z,y=point.y
    const angle=Math.atan2(z/33,x/30.7)
    const u=(angle<0?angle+2*Math.PI:angle)/(2*Math.PI)*(cols-1)
    const j=Math.min(cols-2,Math.floor(u))
    const lo=radius(j,y),hi=radius(j+1,y)
    if(lo===null||hi===null)continue
    peak=Math.max(peak,Math.hypot(x,z*30.7/33)-lerp(lo,hi,u-j))
    n++
   }
   assert(n>750&&peak<-.12,key+' inside bone by '+peak+' for '+n+' samples')
   console.log(key,'bone clearance',(-peak).toFixed(3),n,'samples')
  }
 }
 assert.equal(throat.sockets.length,2)
 function testLining(o){
  assert(o.visible)
  const e=o.matrixWorld.elements,frame=new THREE.Matrix4().extractRotation(o.matrixWorld).setPosition(e[12],e[13],e[14])
  walls(frame)(o,v=>v.y<-.9)
 }
 throat.sockets.forEach(testLining)
 const {vestibule}=dentition
 for(const attached of [true,false]){
  s.marks=attached?[crown]:[neck,crown];markRevision++;rebuildRig()
  for(const jaw of [.17,.6,1]){
   Object.assign(faceState,{stress:0,flinch:0,blink:0,jaw,breath:0,clench:0})
   p.update(1150,true);a.scene.updateMatrixWorld(true)
   assert(vestibule.cavity.visible&&vestibule.tongue.visible)
   const check=walls(skull.matrixWorld)
   check(vestibule.cavity)
   check(vestibule.tongue)
  }
 }
 for(const name of ['gym','underwear','classic','sailor']){
  s.outfit=name;markRevision++
  p.update(1180,true);a.scene.updateMatrixWorld(true)
  testLining(throat.sockets[1])
 }
 // Separate the projections of the two sides and exercise the oblique
 // basis of a rolling head, independent of the rotated chest.
 Object.assign(spine.head,{x:722,y:778,px:716,py:776,z:42,vz:0,settle:0,spin:0,
  roll:0,tilt:0,turn:0,frame:null,supported:false})
 s.motion=true
 for(let j=0;j<24;j++)simulate()
 trunk.upper.frame.q.setFromAxisAngle(new V(0,1,0),1.76)
 trunk.upper.z=56;refreshFrame(trunk.upper)
 a.render(1630);a.scene.updateMatrixWorld(true)
 throat.sockets.forEach(testLining)
 const rotated=walls(skull.matrixWorld)
 for(const o of Object.values(cranial.fitted.layers))if(o.visible)rotated(o)
 console.log('OK head shell',tested,'projected samples, smallest margin',nearest.toFixed(3))
}
