// Run with node tests/continuity.cjs --fitmotion. These checks use the
// posed, indexed mesh and include the original and tailored clothes.
{
 const P=position.array,R=rest.array,B=g.attributes.bindPoint.array,region=a.patient.sections.regionAt
 const V=THREE.Vector3
 function init(outfit){
  grab=null;resetCarrier()
  Object.assign(s,{outfit,marks:[],motion:false,loose:{},health:100,mind:100,pain:0,coma:false})
  for(const id of ids){delete rig[id];delete growing[id]}
  spine.head=vec(314,56);spine.neck=vec(314,111)
  gaze.x=gaze.y=reaction.pull=0
  Object.assign(faceState,{blink:0,clench:0,jaw:0,flinch:0,stress:0,breath:0})
  markRevision++;rebuildRig();a.render(10)
  for(let i=0;i<46;i++)simulate()
 }
 function pose(id,x,y,raise){
  const c=rig[id].main,edge=c.edges[0],n=edge.b
  grab={c,edge,n,x,y,raise,k:1,roll:0,startX:n.x,startY:n.y}
  for(let i=0;i<68;i++)simulate()
  a.render(1950)
 }
 // Vertical sections of the silhouette through the deltoid. A missing
 // cap gives a notch above the joint. A ballooned axilla widens the arm.
 function contour(d){
  const top=new Float32Array(76).fill(Infinity),low=new Float32Array(76).fill(-Infinity)
  const F=g.index.array
  for(let j=0;j<g.drawRange.count;j+=3){
   const i=F[j]
   if(region[i]!==3&&region[i]!==1&&region[i]!==2||R[3*i+1]>176||R[3*i+1]<106||d*R[3*i]<13)continue
   for(let h=0;h<3;h++){
    const l=3*F[j+h],r=3*F[j+(h+1)%3]
    const x=d*(P[l]-314),y=d*(P[r]-314)
    if(x===y)continue
    for(let u=Math.max(32,Math.ceil(Math.min(x,y)));u<=Math.min(64,Math.max(x,y));u++){
     const q=lerp(P[l+1],P[r+1],(u-x)/(y-x))
     top[u]=Math.min(top[u],q);low[u]=Math.max(low[u],q)
    }
   }
  }
  let notch=0
  for(let i=38;i<=49;i++)notch=Math.max(notch,top[i]-Math.min(...top.slice(32,i)))
  console.log('arm',s.outfit,d,'notch',notch.toFixed(2),'width',Math.round(low[45]-top[45]),'axilla',Math.max(...low.slice(50,60)).toFixed(2))
  assert(notch<1.4&&low[45]-top[45]>20&&Math.max(...low.slice(50,60))<134)
 }
 const ray=new THREE.Ray(),hit=new V(),offset=new V()
 function pierces(A,B){
  for(let j=0;j<3;j++){
   ray.origin.copy(A[j]);ray.direction.subVectors(A[(j+1)%3],A[j])
   if(!ray.intersectTriangle(B[0],B[1],B[2],false,hit))continue
   const k=offset.subVectors(hit,ray.origin).dot(ray.direction)/ray.direction.lengthSq()
   if(k>.0001&&k<.9999)return true
  }
  return false
 }
 // Ignore the joined inner lining. A crossed knee used to visibly pierce
 // the front pleats above the hem when the closest side switched.
 // The back of the neutral sailor skirt rests between the mattress
 // and the thigh. Include the posterior pleats even at zero hip motion.
 function throughSkirt(neutral=false){
  const F=g.index.array,legs=[],sheet=[],vertices=[]
  for(let j=0;j<g.drawRange.count;j+=3){
   const i=F[j],b=F[j+1],c=F[j+2],id=region[i]
   if(id!==3&&id!==5&&id!==6||region[b]!==id||region[c]!==id)continue
   if(neutral){
    if(id===3){
     if(Math.max(i,b,c)>=patientAsset.scanN||Math.min(B[3*i+1],B[3*b+1],B[3*c+1])<=229)continue
    }else if(Math.max(B[3*i+1],B[3*b+1],B[3*c+1])>=400)continue
   }else if(id===3){
    const x=(R[3*i]+R[3*b]+R[3*c])/3
    const y=(B[3*i+1]+B[3*b+1]+B[3*c+1])/3
    const z=(R[3*i+2]+R[3*b+2]+R[3*c+2])/3
    if(y<242||z<2||Math.hypot(x/(60+.11*(y-291)),(z-3)/(35+.055*(y-291)))<.89)continue
   }else if(B[3*i+1]<314||B[3*i+1]>384)continue
   const v=[i,b,c].map(k=>vertices[k]??=new V().fromArray(P,3*k))
   ;(id===3?sheet:legs).push({v,h:new THREE.Box3().setFromPoints(v)})
  }
  assert(legs.length>300&&sheet.length>300)
  let count=0
  sheet.sort((a,b)=>a.h.min.x-b.h.min.x)
  for(const m of legs)for(const q of sheet){
   if(q.h.min.x>m.h.max.x)break
   if(q.h.intersectsBox(m.h)&&(pierces(m.v,q.v)||pierces(q.v,m.v)))count++
  }
  console.log('skirt',s.outfit,count,'intersecting faces')
  assert.equal(count,0)
 }
 for(const d of [1,-1]){
  init('underwear');pose(d===1?2:1,314+81*d,98,9)
  contour(d)
 }
 init('sailor')
 a.render(1500);throughSkirt(true)
 pose(5,292,337,96);throughSkirt()
 pose(5,293,237,134);throughSkirt()
 pose(5,225,316,99);throughSkirt()
 init(dressKey('gym','sailor'));pose(6,335,237,134);throughSkirt()
 // Take a reference in the identical rigid pose. Only integration of
 // soft tissue may change the measured drop, even after a half turn.
 const frames=n=>{for(let j=0;j<n;j++)bodyTissue.advance();a.render(1400)}
 function measure(part,y){
  const F=g.index.array,probe=new Set()
  for(let j=0;j<g.drawRange.count;j++){
   const i=F[j],k=3*i
   if(region[i]===3&&Math.abs(B[k+1]-y)<5&&R[k+2]<-8&&Math.abs(R[k])<24)probe.add(k)
  }
  assert(probe.size>6)
  return ()=>{let h=0;for(const k of probe)h+=P[k+2];return h/probe.size-part.z}
 }
 for(const outfit of ['sailor','classic',dressKey('sailor','gym'),dressKey('gym','sailor')]){
  init(outfit)
  const d=trunk.upper
  d.z=57;s.motion=true;bodyTissue.reset();a.render(1400)
  const depth=measure(d,202),before=depth()
  frames(1);const start=before-depth()
  frames(47);const drop=before-depth()
  d.z=0;frames(56);const after=depth()
  console.log('back',outfit,start.toFixed(2),drop.toFixed(2),(after-before).toFixed(3))
  assert(start>0&&start<drop*.33&&drop>1.25&&drop<2.35&&Math.abs(after-before)<.06)
 }
 init('gym')
 s.marks=[{...trunkSite({y:185,region:3}),p:3,i:7,cut:true}]
 markRevision++;rebuildRig()
 const below=trunk.parts[0]
 below.z=82;below.frame.q.setFromAxisAngle(new V(0,1,0),Math.PI)
 refreshFrame(below);s.motion=true;bodyTissue.reset();a.render(1400)
 const lumbar=measure(below,200),back=measure(trunk.upper,167)
 const h=lumbar(),b=back()
 frames(53)
 console.log('turned section settles independently',h-lumbar(),b-back())
 assert(h-lumbar()>1.4&&h-lumbar()<2.35&&Math.abs(b-back())<.04)
}

