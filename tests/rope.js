// node tests/continuity.cjs --rope
{
 const T=THREE,V=T.Vector3,{props}=a.ward,patient=a.patient,precision=patient.precision
 const points=makeTouchPoints(T,a.model,patient,a.loose,a.ward)
 const bonds=makeBonds(T,a.model,patient,a.loose,props,points)
 const field=makeFieldKit(T,a.model,patient,a.ward,a.controls,{points,bonds},new Map())
 const A=g.attributes,B=A.bindPoint,P=position.array,N=normal.array,L=A.cinch.array
 Object.assign(s,{motion:true,detail:true,pain:0,loose:{},marks:[],bonds:[],fixings:[],outfit:'gym',footwear:barePair()})
 avatar=a;a.field=field
 let time=1700
 const draw=()=>a.render(time+=16)
 const tick=n=>{while(n--)simulate()}
 tick(18);draw()
 const at=(id,y)=>points.closest(new V(bindX(id,y),y,19),26,r=>r===id,true)
 const digit=(id,f)=>{
  const c=rig[id].main
  let best=-1,err=Infinity
  for(let i=0;i<patient.vertexCount;i++){
   if(patient.sections.regionAt[i]!==id||precision.digitAt(id,i)!==f)continue
   const op=precision.digit({c,region:id,anchor:[i,i,i,1,0,0]})
   if(op?.f!==f)continue
   const d=Math.abs(.64-op.along)+.06*(1-normal.getZ(i))
   if(d<err){best=i;err=d}
  }
  return points.closest(new V().fromBufferAttribute(position,best),2,
    (r,i,j,k)=>r===id&&[i,j,k].every(n=>precision.digitAt(id,n)===f))
 }
 const initial=props.list.length
 for(const [n,q] of [at(1,240),at(2,187),at(5,421),at(6,500),digit(1,1),digit(6,0)].entries()){
  assert(q?.anchor,'anchor '+n)
  const a=points.descriptor(q),key='fix-rope'+n
  const data={key,a,kind:21}
  const V0=P.slice(),N0=N.slice()
  s.fixings=[data]
  field.pose(false)
  const row=field.live.get(data),c=row.contact
  assert(row.active&&c?.count>0,key+' did not compress')
  let rad=0,lip=0,hot=0
  const measure=()=>{
   let rad=0,lip=0,hot=0
   for(let i=0;i<L.length;i+=2){
    if(L[i+1]===0)continue
    const j=3*i/2
    const push=(V0[j]-P[j])*N0[j]+(V0[j+1]-P[j+1])*N0[j+1]+(V0[j+2]-P[j+2])*N0[j+2]
    rad=Math.max(rad,push);lip=Math.max(lip,-push);hot=Math.max(hot,L[i+1])
    assert.equal(patient.sections.regionAt[i/2],q.region)
   }
   return {rad,lip,hot}
  }
  const slack=measure()
  let gap=0,matches=0
  for(const x of row.tie.points){
   const h=points.closest(x,6,r=>r===q.region)
   if(h){gap=Math.max(gap,h.distance);matches++}
  }
  bonds.restore()
  assert(!L.some(Boolean)&&P.every((x,i)=>x===V0[i])&&N.every((x,i)=>x===N0[i]),'residual load')
  row.load=.94;row.direction.set(0,0,1)
  field.pose(false)
  const taut=measure()
  console.log(key,'vertices',c.count,'probes',c.hits,matches,'gap',gap.toFixed(2),
    'pressure',slack.rad.toFixed(3),taut.rad.toFixed(3),'bulge',taut.lip.toFixed(3),'contrast',taut.hot.toFixed(3))
  assert(c.hits>=49&&matches===51&&gap<1.25,'failed to wrap the whole posed surface')
  assert(taut.hot>slack.hot&&taut.rad>1.55*slack.rad,'no increase in pressure under load')
  assert(taut.lip>.045&&taut.rad<2.75,'unbounded fold or flat rim')
  assert(Number.isFinite(taut.rad+taut.lip+gap))
  bonds.restore()
  field.detach(row)
  field.pose(false)
  assert.equal(props.list.length,initial)
 }
}
