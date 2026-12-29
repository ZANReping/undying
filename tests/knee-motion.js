// node tests/continuity.cjs --knee-motion
// Step a sequence, including transitions out of a deep bend. The two
// contacting surfaces must stay ordered even while the support changes.
{
 const V=THREE.Vector3,P=position.array,B=g.attributes.bindPoint.array
 const R=a.patient.sections.regionAt,N=normal.array
 const U=a.controls.postures
 Object.assign(s,{outfit:'gym',pain:0,motion:true})
 markRevision++;rebuildRig()
 let t=1700,frames=0,peak=0,closest=Infinity,widest=0
 for(let i=0;i<6;i++)simulate()
 a.render(t+=35)
 const F=g.index.array,faces=[[],[]]
 for(let j=0;j<g.drawRange.count;j+=3){
  const i=F[j],y=B[3*i+1]
  if((R[i]===5||R[i]===6)&&y>=335&&y<=477)
   faces[R[i]-5].push(3*i,3*F[j+1],3*F[j+2])
 }
 const p=new V(),q=new V(),r=new V(),u=new V(),v=new V(),w=new V(),n=new V()
 const ray=new THREE.Ray(),hit=new V(),inward=new V()
 function patch(I,angle){
  ray.direction.addVectors(u,w).normalize()
  inward.subVectors(w,u).normalize()
  ray.origin.copy(v).addScaledVector(inward,41).addScaledVector(ray.direction,-90)
  let thigh=-Infinity,calf=Infinity
  for(let j=0;j<I.length;j+=3){
   const by=B[I[j]+1]
   if(Math.abs(by-392)<20)continue
   p.fromArray(P,I[j]);q.fromArray(P,I[j+1]);r.fromArray(P,I[j+2])
   if(!ray.intersectTriangle(p,q,r,false,hit))continue
   const at=hit.sub(v).dot(ray.direction)
   if(by<392)thigh=Math.max(thigh,at)
   else calf=Math.min(calf,at)
  }
  const gap=calf-thigh
  const info='angle '+angle.toFixed(1)+' gap '+gap.toFixed(3)
  assert(Number.isFinite(gap)&&gap>0,'posterior contact inverted, '+info)
  if(angle>=153)assert(gap<2.5,'no contact under load, '+info)
  if(angle<=130)assert(gap>2,'premature contact, '+info)
  closest=Math.min(gap,closest);widest=Math.max(gap,widest)
 }
 const prev=[]
 for(const kind of ['kneel','seiza','duck','kneel','stand','duck','cross','seiza']){
  assert(U.start(kind,false,true))
  const h=U.active
  let min=1,delta=0,high=0,support=0
  for(let k=0;k<h.steps+12;k++){
   simulate();a.render(t+=17);frames++
   assert(U.active===h)
   for(const id of [5,6]){
    const I=faces[id-5],[A,M,C]=rig[id].main.nodes
    assert(I.length>10000)
    v.set(M.x,M.y,nodeHeight(id,M))
    u.set(A.x,A.y,nodeHeight(id,A)).sub(v).normalize().negate()
    w.set(C.x,C.y,nodeHeight(id,C)).sub(v).normalize()
    const bend=u.angleTo(w)*180/Math.PI
    if(prev[id]!==undefined)delta=Math.max(delta,Math.abs(bend-prev[id]))
    high=Math.max(high,bend);prev[id]=bend
    if(bend>123)patch(I,bend)
    let low=Infinity
    for(let j=0;j<I.length;j+=3){
     const i=I[j],b=I[j+1],c=I[j+2]
     if(h.kneeling&&B[i+1]>=365&&B[i+1]<=450){
      const x=P[i],y=P[i+1],z=P[i+2]
      low=Math.min(low,z-(belowBed(x,y,z)?wardFloorZ:footBed(x,y)))
     }
     p.fromArray(P,i);q.fromArray(P,b);r.fromArray(P,c)
     n.set(N[i]+N[b]+N[c],N[i+1]+N[b+1]+N[c+1],N[i+2]+N[b+2]+N[c+2])
     const dot=n.normalize().dot(q.sub(p).cross(r.sub(p)).normalize())
     if(!(dot>0))assert.fail([kind,k,id,bend,'inverted face',i/3,dot].join(' '))
     min=Math.min(min,dot)
    }
    if(h.kneeling){
     support=Math.max(support,Math.abs(low))
     assert(low> -3&&low<3.6,[kind,k,id,'lost knee support',low].join(' '))
    }
   }
  }
  peak=Math.max(peak,high)
  console.log(kind,h.steps+12,'frames, min dot',min.toFixed(3),'peak',high.toFixed(2),'step',delta.toFixed(1),'knee gap',support.toFixed(2))
  assert(high<161&&delta<10,'angular jump during '+kind)
 }
 assert(peak>155&&closest<1.3&&widest>5)
 console.log('OK',frames,'frames, centre clearance',closest.toFixed(2),'to',widest.toFixed(2))
}
