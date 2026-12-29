// Compare projected finite capsules with actual mesh cross sections.
// Neutral and flexed poses, both sides, three planes and 16 normals per
// joint. Keep enough depth to support contact as well as limiting gaps.
{
 s.outfit='gym';s.motion=true;s.pain=0
 const {sections}=a.patient,P=position.array,R=sections.regionAt,B=g.attributes.bindPoint.array,V=THREE.Vector3
 const gaps=[]
 function measure(id,j,lift=false){
  const c=rig[id].main,n=c.nodes[j],by=n.by
  const O=v=>new V(v.x,v.y,nodeHeight(id,v)),o=O(n)
  const normal=O(c.nodes[j+1]).sub(o).normalize().add(o.clone().sub(O(c.nodes[j-1])).normalize()).normalize()
  const X=new V(1,0,0).projectOnPlane(normal).normalize(),Z=X.clone().cross(normal)
  for(const dist of [-5,0,5]){
   const vs=[],ws=[]
   const F=a.patient.surfaceIndex.triangles
   for(let l=0;l<F.length;l+=3){
    if(R[F[l]]!==id||Math.abs(B[F[l]*3+1]-by)>39)continue
    for(let i=0;i<3;i++){
     const u=F[l+i],w=F[l+(i+1)%3]
     if(R[u]!==id||R[w]!==id)continue
     const v=new V().fromArray(P,u*3).sub(o),h=new V().fromArray(P,w*3).sub(o)
     const a=v.dot(normal)-dist,b=h.dot(normal)-dist
     if(a>=0&&b<0)vs.push(v.lerp(h,a/(a-b)))
    }
   }
   for(const g of simulation.groups.filter(g=>g.c===c))for(const p of g.spans){
    for(let k=0;k<=28;k++){
     if(!p.r)continue
     const v=new V().lerpVectors(p.a,p.b,k/28).sub(o)
     const r=p.r**2-(v.dot(normal)-dist)**2
     if(r>0)ws.push({p:v,r:Math.sqrt(r)})
    }
   }
   assert(vs.length>=30&&ws.length)
   for(let i=0;i<16;i++){
    const phi=i*Math.PI/8
    const ax=X.clone().multiplyScalar(Math.cos(phi)).addScaledVector(Z,Math.sin(phi))
    const skin=Math.max(...vs.map(v=>v.dot(ax))),hull=Math.max(...ws.map(({p,r})=>p.dot(ax)+r))
    gaps.push({id,lift,by,dist,i,skin,hull,gap:hull-skin})
   }

  }
 }
 for(let j=0;j<48;j++)simulate()
 a.render(420);contactBounds()
 const check=()=>{a.render(440);contactBounds();for(const id of [1,2,5,6])for(let j=1;j<=2;j++)measure(id,j)}
 check()
 for(const id of [1,2,5,6]){
  const c=rig[id].main,edge=c.edges[2],{a:node}=edge
  grab={c,edge,k:.25,n:node,x:314+side(id)*(id>3?76:69),y:id>3?419:149,raise:id>3?110:79,roll:side(id)*.62,startX:node.bx,startY:node.by}
  for(let frame=0;frame<52;frame++)simulate()
  a.render(1723);contactBounds();for(let j=1;j<=2;j++)measure(id,j,true)
  grab=null
 }
 const val=x=>x.toFixed(2)
 for(const by of [193,263,392,518]){
  const a=gaps.filter(h=>h.by===by).sort((a,b)=>a.gap-b.gap)
  const span=a.filter(h=>h.dist===0)
  const peak=span.at(-1),worst=a.at(-1)
  const rms=Math.sqrt(a.reduce((s,v)=>s+v.gap*v.gap,0)/a.length)
  console.log(by,'centre min/max',val(span[0].gap),val(peak.gap),'outer planes max',val(worst.gap),'RMS',val(rms))
  assert.equal(a.length,2*2*16*3)
  assert(peak.gap<2.48&&worst.gap<2.68&&span[0].gap> -2.57&&a[0].gap> -3.85&&rms<1.29)
  assert(a.every(p=>Number.isFinite(p.gap)))

 }
}