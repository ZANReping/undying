{
 const V=THREE.Vector3,Q=THREE.Quaternion
 const B=g.attributes.bindPoint.array,R=a.patient.sections.regionAt,F=a.patient.surfaceIndex,P=position.array,N=normal.array
 s.outfit='none.none.tank.biker';s.motion=false;s.detail=false;s.pain=0;s.loose={};avatar=a
 const round=x=>Number((x||0).toFixed(2)),vec=(A,k)=>new V().fromArray(A,3*k),trip=(A,k)=>vec(A,k).toArray().map(round)
 const line=(...args)=>console.log(...args.map(x=>typeof x=='number'?round(x):x))
 const tick=n=>{while(n--)simulate()}
 for(const id of [1,2]){
 markRevision++;resetCarrier();rebuildRig();tick(16)
 const c=rig[id].main,root=c.nodes[0]
 const as=n=>new V(n.x,n.y,nodeHeight(id,n))
 const start=as(root),pose=c.nodes.map(n=>as(n).sub(start))
 let time=3300
 const render=()=>{contactBounds();restIsland.asleep=false;a.render(time+=41)}
 render()
 const old=P.slice(),A=a.patient.pattern.armholes,sleeve=A.arms[id],ref=sleeve.bands
 // Inspect the actual faces on either side of the shared underarm
 // edge. A single sharp fold is invisible to the ring area test.
 const boundary=new Set([ref[0][0],...sleeve.bridge,ref[0][A.shoulderN]])
 const paired=new Map(),I=g.index.array
 for(let i=0;i<g.drawRange.count;i+=3)for(let j=0;j<3;j++){
  const u=I[i+j],v=I[i+(j+1)%3]
  if(!boundary.has(u)||!boundary.has(v))continue
  const key=Math.min(u,v)*R.length+Math.max(u,v)
  if(!paired.has(key))paired.set(key,[])
  paired.get(key).push([u,v,I[i+(j+2)%3]])
 }
 assert(paired.size===A.bridgeN&&[...paired.values()].every(q=>q.length===2))
 const face=([u,v,w])=>{
  const p=vec(P,u)
  return vec(P,v).sub(p).cross(vec(P,w).sub(p)).normalize()
 }
 let crease=1
 const d=trunk.upper,cy=d.frame.cy,angles=A.arms[id].theta
 d.z=180; const toBody=v=>v.sub(new V(314,cy,0)).applyQuaternion(d.frame.q.clone().invert()).add(new V(314,cy,0))
 const out=[]
 function sample(theta,z,roll,spin,lowered=false){
  d.frame.q.setFromEuler(new THREE.Euler(0,roll,.23*roll,'ZXY'));refreshFrame(d)
  const dest=new V(Math.sin(theta)*Math.cos(z),Math.cos(theta)*Math.cos(z),Math.sin(z))
  const q=new Q().setFromUnitVectors(pose[1].clone().normalize(),dest)
  c.nodes.forEach((n,i)=>{const v=pose[i].clone().applyQuaternion(q).add(start)
    const u=bodyPoint(new V(),d,v.x,v.y,v.z)
    n.lift+=u.z-nodeHeight(id,n);n.x=n.px=u.x;n.y=n.py=u.y})
  c.roll=spin
  render()
  if(lowered)for(const [first,second] of paired.values())crease=Math.min(crease,face(first).dot(face(second)))
  let minimum=1e5,worst=0,smallest=100,bottleneck=0
  const stats=[]
  for(let k=0;k<=36;k++){
   const coords=ref[k].map(i=>vec(P,i)),center=coords.reduce((p,v)=>p.add(v),new V()).multiplyScalar(1/coords.length)
   const normal=new V(),across=new V(),depth=new V()
   for(let j=0;j<coords.length;j++){
    const v=coords[j],m=coords[(j+1)%coords.length]
    normal.add(v.clone().sub(center).cross(m.clone().sub(center)))
    across.addScaledVector(v.clone().sub(center),Math.sin(angles[j]))
    depth.addScaledVector(v.clone().sub(center),Math.cos(angles[j]))
   }
   const u=normal.length()*.5,r=2*Math.min(depth.length(),across.length())/angles.length
   if(u<minimum){minimum=u;worst=k}
   if(r<smallest){smallest=r;bottleneck=k}
   if(k%4===0)stats.push(Math.round(u))
  }
  out.push([minimum,theta,z,roll,spin,worst,smallest,bottleneck,stats].map(v=>typeof v==='number'?round(v):v))
 }

 for(const roll of [0,Math.PI,1.62])
  for(const theta of [.64,1.47,1.78,2.42,2.91,3.11,3.62,-1.15])
   for(const z of [-1.02,-.26,.02,.89,1.35])
    for(const spin of [0,1.38])sample(theta*side(id),z,roll,spin)
 for(const roll of [0,Math.PI/2,Math.PI])
  for(const theta of [-.08,0,.12,.27,.44])
   for(const z of [-.19,0,.24])sample(theta*side(id),z,roll,0,true)
 console.log('Minimum underarm face cosine',id,crease.toFixed(3))
 assert(crease>0,'lowered arm folded at the rib seam')
 const min=Math.min(...out.map(q=>q[0]))
 assert(min>64,'pinched shoulder ring '+min)
 console.log('OK airborne shoulder',id,'sweeps',out.length,'minimum cross section',min)
 }
}
