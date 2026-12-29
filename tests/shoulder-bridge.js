// A weld can be watertight while the two rows next to it have a step.
// Compare changes in radius across every original edge, in arm space.
// The graded sleeve's collar uses a synthetic bind row for clipping,
// so preserve its actual unloaded profile rather than imposing a tube.
{
 const V=THREE.Vector3,P=position.array,N=normal.array,F=a.patient.fragments
 const at=i=>new V().fromArray(P,i)
 let time=0,median=0,p95=0,motion=0
 s.motion=true;s.pain=0;s.detail=true;s.loose={};s.footwear=barePair()
 const tick=n=>{while(n-->0)simulate();a.render(time+=22)}
 tick(15)
 for(const [id,outfit] of [[1,'gym'],[2,'sailor']]){
  s.outfit=outfit;s.marks=[]
  markRevision++;rebuildRig();tick(10)
  s.marks=[{p:id,cut:true,i:7,...sawSite({region:id,x:314+44*side(id),y:123,p:id})}]
  markRevision++;rebuildRig();tick(4)
  const c=rig[id].parts[1],edge=c.edges[0],p=F.groups[0]
  assert(p.shoulder&&p.f.id===id&&p.bridge.length>=64)
  const pos=n=>new V(n.x,n.y,nodeHeight(id,n))
  for(const n of c.nodes){n.px=n.x+=140*side(id);n.py=n.y+=28;n.lift+=127}
  tick(0)
  const profile=()=>{
   const pivot=pos(edge.a),axis=pos(edge.b).sub(pivot).normalize()
   const radius=k=>at(k).sub(pivot).projectOnPlane(axis).length()
   const points=[]
   for(let i=0;i<p.bridge.length;i+=4){
    const u=p.bridge[i+1],v=p.bridge[i+2]
    points.push(radius(v)-radius(u))
   }
   for(let i=0;i<p.mounted.length;i+=2){
    const u=p.mounted[i],v=p.mounted[i+1]
    assert(at(u).distanceTo(at(v))<.002)
    assert(new V().fromArray(N,u).dot(new V().fromArray(N,v))>.999)
   }
   return points
  }
  const before=profile(),root=pos(edge.a)
  const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(.31,.07,.45))
  for(let i=0;i<5;i++){
   for(const n of c.nodes){
    const d=pos(n).sub(root).applyQuaternion(q).add(root)
    n.lift+=d.z-nodeHeight(id,n);n.px=n.x=d.x;n.py=n.y=d.y
   }
   tick(0)
   assert(profile().every((x,k)=>Math.abs(x-before[k])<.002),'turn changed shoulder profile')
  }
  const n=edge.a
  grab={c,edge,n,k:.03,x:n.x-12,y:n.y,startX:n.x,startY:n.y,height:140,roll:1.25,spatial:true}
  for(let j=0;j<4;j++){
   grab.x+=35;grab.y+=26;tick(8)
   const err=profile().map((x,k)=>Math.abs(x-before[k])).sort((a,b)=>a-b)
   median=Math.max(median,err[err.length>>1]);p95=Math.max(p95,err[Math.floor(err.length*.95)])
  }
  motion=pos(n).distanceTo(root)
  assert(motion>40,'free arm did not follow drag')
  grab=null;tick(1);profile()
 }
 console.log('Shoulder radial step change, worst median / p95:',median,p95)
 assert(median<.42&&p95<1.17,'pressure discontinuity between shoulder and arm')
}
