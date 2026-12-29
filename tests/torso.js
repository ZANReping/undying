// Check the actual indexed surface in the tight parts of a gesture,
// including the approach to a pose while the other limb still moves.
{
 const r=rest.array,p=position.array,region=a.patient.sections.regionAt
 const n=a.patient.vertexCount,base=a.patient.scanned
 const point=i=>new THREE.Vector3().fromArray(p,3*i)
 function settle(outfit){
  grab=null
  Object.assign(s,{outfit,marks:[],loose:{},motion:false,detail:true,health:100,mind:100,pain:0,coma:false})
  for(const id of ids){delete rig[id];delete growing[id]}
  spine.head=vec(314,56);spine.neck=vec(314,111)
  for(const q of [trunkPadding.left,trunkPadding.right]){q.load.fill(0);q.d.fill(0);q.v.fill(0)}
  gaze.x=gaze.y=reaction.pull=0
  Object.assign(faceState,{blink:0,clench:0,jaw:0,flinch:0,stress:0,breath:0})
  rebuildRig();a.render(10)
  for(let j=0;j<56;j++)simulate()
  a.render(1950)
 }
 function fit(){
  const seam=[],series=[[],[]],F=g.index.array
  for(let i=base;i<n;i++){
   if(region[i]!==3)continue
   const k=i*3,x=r[k],y=r[k+1],z=r[k+2]
   if(Math.abs(x)<.001&&y>=269.61&&y<=281){
    assert(panelEdges(x,y,z,3,s.outfit)>2.3,'uncovered centre seam')
    seam.push(i)
   }
   if(z<0||y<130||y>185||Math.abs(Math.abs(p[k]-314)-18.2)>1.9)continue
   const line=series[+(x>0)],h=Math.round(y)
   line[h]=Math.max(line[h]||0,p[k+2])
  }
  // The fitted layer turns under at its band. The loose shirt and
  // tunic bridge the band and drape back in toward the waist later.
  const draped=['classic','gym'].includes(dressFit(s.outfit).top)
  for(const line of series){
   assert(line[150]>line[137]+5&&line[150]>line[draped?180:166]+8)
   assert(line[142]<line[150]&&line[153]>line[161]&&line[158]>line[164])
   if(draped)assert(line[166]>line[175]&&line[175]>line[180])
  }
  assert(Math.abs(series[0][150]-series[1][150])<1.2)
  assert.equal(seam.length,23)
  seam.sort((a,b)=>r[3*a+2]-r[3*b+2])
  const edges=new Map()
  for(let j=1;j<seam.length;j++){
   const a=seam[j-1],b=seam[j]
   edges.set(Math.min(a,b)*n+Math.max(a,b),[])
  }
  for(let j=0;j<g.drawRange.count;j+=3){
   if(F[j]<base||r[3*F[j]+1]<263||r[3*F[j]+1]>287)continue
   for(let t=0;t<3;t++){
    const a=F[j+t],b=F[j+(t+1)%3]
    const edge=edges.get(Math.min(a,b)*n+Math.max(a,b))
    if(!edge)continue
    const tri=new THREE.Triangle(point(a),point(b),point(F[j+(t+2)%3]))
    assert(tri.getArea()>.025,'collapsed inseam')
    edge.push(tri.getNormal(new THREE.Vector3()))
   }
  }
  for(const edge of edges.values()){
   assert.equal(edge.length,2,'open or non-manifold inseam')
   assert(edge[0].dot(edge[1])>.62,'folded centre seam')
  }
 }
 // A welded seam can still turn inside out. Compare its face winding
 // with the actual vertex normals independently of the material colour.
 function checkBreathing(look){
  const F=g.index.array,N=g.attributes.normal.array
  const a0=new THREE.Vector3(),b0=a0.clone(),c0=a0.clone(),normal=a0.clone(),expected=a0.clone()
  for(const breath of [0,1,-1]){
   faceState.breath=breath
   a.render(1950)
   let count=0
   for(let j=0;j<g.drawRange.count;j+=3){
    const i=F[j],k=F[j+1],l=F[j+2]
    if(Math.max(i,k,l)<base||Math.max(i,k,l)>=n)continue
    const x=3*i,y=3*k,z=3*l
    if(Math.min(r[x+1],r[y+1],r[z+1])<=109||Math.max(r[x+1],r[y+1],r[z+1])>=337)continue
    a0.fromArray(p,x);b0.fromArray(p,y).sub(a0);c0.fromArray(p,z).sub(a0)
    normal.crossVectors(b0,c0)
    expected.set(N[x]+N[y]+N[z],N[x+1]+N[y+1]+N[z+1],N[x+2]+N[y+2]+N[z+2])
    if(normal.lengthSq()<=.0025||normal.dot(expected)<=0)
     assert.fail(look+' collapsed or reversed triangle '+[i,k,l]+' at breath '+breath)
    count++
   }
   assert(count>80000)
  }
  faceState.breath=0
  a.render(1950)
 }
 const ray=new THREE.Ray(),hit=new THREE.Vector3()
 function pierces(A,B){
  for(let i=0;i<3;i++){
   ray.origin.copy(A[i]);ray.direction.subVectors(A[(i+1)%3],A[i])
   if(!ray.intersectTriangle(B[0],B[1],B[2],false,hit))continue
   const t=hit.sub(ray.origin).dot(ray.direction)/ray.direction.lengthSq()
   if(t>.00001&&t<.99999)return true
  }
  return false
 }
 // A short sweep over the two opposing panels. Compare by vertex
 // index so faces that share the yoke or saddle cannot hit themselves.
 function inspect(id,label){
  const arm=id<3,side=id===1?-1:1
  const A=[],B=[],F=g.index.array,V=[]
  for(let j=0;j<g.drawRange.count;j+=3){
   const i=F[j],t=region[i],y=r[3*i+1]
   if(arm?(t!==id&&t!==3||y<113||y>200||side*r[3*i]<3):(t!==5&&t!==6||y<263||y>367))continue
   const b=F[j+1],c=F[j+2]
   if(Math.max(i,b,c)>=n)continue
   const index=[i,b,c],v=index.map(k=>V[k]??=point(k))
   const bounds=new THREE.Box3().setFromPoints(v)
   if(!arm&&(bounds.max.x<284||bounds.min.x>344))continue
   const faces=t===(arm?id:5)?A:B
   faces.push({index,v,bounds})
  }
  assert(A.length>250&&B.length>250)
  const byHeight=(a,b)=>a.bounds.min.y-b.bounds.min.y
  A.sort(byHeight);B.sort(byHeight)
  let start=0
  for(const a of A){
   while(start<B.length&&B[start].bounds.max.y<a.bounds.min.y)start++
   for(let i=start;i<B.length&&B[i].bounds.min.y<=a.bounds.max.y;i++){
    const b=B[i]
    if(!a.bounds.intersectsBox(b.bounds)||a.index.some(k=>b.index.includes(k)))continue
    assert(!pierces(a.v,b.v)&&!pierces(b.v,a.v),label+' panel collision '+[a.index,b.index])
   }
  }
 }
 function path(id,x,y,z,rot,k,i,samples){
  const c=rig[id].main,edge=c.edges[i],{a:start,b:end}=edge
  const gx=lerp(start.bx,end.bx,k),gy=lerp(start.by,end.by,k)
  grab={c,edge,n:k>.5?end:start,k,startX:gx,startY:gy}
  for(let j=1;j<=samples.at(-1);j++){
   const q=.5-.5*Math.cos(Math.min(1,j/30)*Math.PI)
   Object.assign(grab,{x:lerp(gx,x,q),y:lerp(gy,y,q),raise:z*q,roll:rot*q})
   simulate()
   if(!samples.includes(j))continue
   a.render(2010+j*16.667)
   const name=s.outfit+' '+id+' tick '+j,style=dressFit(s.outfit)
   // Armhole and saddle assertions expect the graded topology.
   if(id<3?!style.blouse:!style.skirt)inspect(id,name)
   const join=a.patient.pattern.join
   if(join){
    const F=join.index
    for(let t=join.bridge;t<F.length;t+=3){
     const at=point(F[t]),norm=point(F[t+1]).sub(at).cross(point(F[t+2]).sub(at)).normalize()
     const radial=norm.dot(new THREE.Vector3((at.x-314.8)*.65,0,at.z-7).normalize())
     assert(radial>.02,'reversed waist at '+name+' '+F[t]+' '+radial)
     minRadial=Math.min(minRadial,radial)
    }
   }
   checks++
  }
  grab=null
 }
 let checks=0,minRadial=1
 const all=process.argv.includes('--mix-motion')
 const original=['underwear','gym','classic']
 for(const look of all?Object.keys(outfitFits):original){
  settle(look)
  if(original.includes(look)){fit();checkBreathing(look)}
  path(5,365,332,86,.28,.75,1,[18,21,26,29,30,46])
  settle(look)
  path(1,368,127,72,.31,.35,2,[6,7,24,27,30,35,42,48])
  // The scanned boundaries have different vertex counts on each side.
  // A mirrored input must be tested against its own mesh.
  settle(look)
  path(6,263,332,86,-.28,.75,1,[18,21,26,29,30,46])
  settle(look)
  path(2,260,127,72,-.31,.35,2,[6,7,24,27,30,35,42,48])
  console.log('OK ',look,'hip crossing and shoulder motion')
 }
 assert.equal(checks,28*(all?25:3))
 console.log('OK',checks,'poses'+(all?', minimum outward seam normal '+minRadial.toFixed(4):''))
}
