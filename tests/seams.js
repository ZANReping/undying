// Exercise real ray hits at different distances from mixed material
// triangles. All three corners of each such triangle must stay in place.
{
 s.motion=false;s.detail=true;s.pain=0
 const pr=a.patient.precision,P=position.array,N=normal.array,r=rest.array
 const B=g.attributes.bindPoint.array,R=a.patient.sections.regionAt,S=g.attributes.section.array
 const point=(i,f=P)=>new THREE.Vector3().fromArray(f,i*3)
 let tests=0
 for(const look of ['sailor','classic','gym','underwear']){
  s.outfit=look;a.render(700);a.scene.updateMatrixWorld(true)
  const before=P.slice(),shading=N.slice(),F=a.patient.surfaceIndex.triangles
  const edge=i=>panelEdges(...r.subarray(3*i,3*i+3),R[i],look,S[4*i+1],B[3*i+1])
  const bank=new Set()
  for(let j=0;j<F.length;j+=3){
   const tri=F.subarray(j,j+3)
   if(!R[tri[0]]||!tri.every(i=>R[i]===R[tri[0]]))continue
   const m=Array.from(tri,edge)
   if(Math.max(...m)>0&&Math.min(...m)<0)for(const i of tri)bank.add(i)
  }
  assert(bank.size>0)
  let count=0,tug=0
  const cam=a.controls
  for(const [x,y] of [[304,119],[294,118],[280,121],[266,146],[268,148],[266,150],[274,144],
   [308,154],[283,155],[304,177],[304,217],[296,235],[312,243],[300,254],[283,269],[286,294],[277,301],[287,303]]){
   cam.reset(true);cam.state.distance=250;cam.state.center.set(x,-y,3);cam.place()
   const q=cam.hit(313.5,313.5)
   if(!q?.fabric||!q.anchor)continue
   const op=pr.find(q)
   if(op?.zone!=='cloth')continue
   pr.begin(op,q);count++
   for(const d of [[0,18,11],[18,1,-7],[0,-19,4],[-20,-2,-11]]){
    pr.restore();pr.move(new THREE.Vector3(...d),.62);pr.step(11);pr.apply()
    for(const i of bank){
     assert(point(i).distanceToSquared(point(i,before))<1e-9,look+' seam vertex moved '+i)
     assert(point(i,N).distanceToSquared(point(i,shading))<1e-9,look+' fabric changed seam shading '+i)
    }
    let tip=0
    for(let i=0;i<3;i++){
     const k=q.anchor[i]
     tip+=q.anchor[i+3]*point(k).distanceTo(point(k,before))
    }
    tug=Math.max(tug,tip)
   }
   pr.release(false);pr.restore()
  }
  console.log(look,count,'hits',bank.size,'shared corners',tug.toFixed(2),'max pull')
  assert(count>=3&&tug>.25)
  tests+=count
  // Repeat from exposed skin. The same triangles carry both colours,
  // so a moving skin corner would also stretch the neighbouring hem.
  const bare=[[310,115],[314,120],[302,114],[302,117],[292,116],[269,151],
   [267,156],[265,162],[266,165],[309,177],[294,174],[305,225],[284,275],[282,313],[287,321]]
  let pinches=0,maximum=0
  for(const [x,y] of bare){
   cam.reset(true);cam.state.distance=250;cam.state.center.set(x,-y,3);cam.place()
   const q=cam.hit(313.5,313.5)
   if(!q?.anchor||!q.region||q.fabric)continue
   const op=pr.find(q)
   if(op?.zone!=='skin')continue
   pr.begin(op,q);pinches++
   for(const d of [[7,18,11],[-18,-3,-8]]){
    pr.restore();pr.move(new THREE.Vector3(...d),-.68);pr.step(11);pr.apply()
    for(const i of bank){
     assert(point(i).distanceToSquared(point(i,before))<1e-9,look+' skin moved sewn triangle '+[i,x,y])
     assert(point(i,N).distanceToSquared(point(i,shading))<1e-9,look+' skin changed seam shading '+i)
    }
    for(let j=0;j<3;j++){
     const k=q.anchor[j]
     maximum=Math.max(maximum,point(k).distanceTo(point(k,before)))
     assert(Number.isFinite(point(k,N).lengthSq()))
    }
   }
   pr.release(false);pr.restore()
  }
  console.log(look,pinches,'reverse grips, peak free displacement',maximum.toFixed(2))
  assert(pinches>=3&&maximum>1,'skin was immobile')
 }
 assert(tests>=45)
}
