// node tests/continuity.cjs --chest-fit
// Sample the actual garment triangles in material coordinates. Carry
// the four limbs along with the body, so changing the orientation does
// not amount to pulling on all four sockets at once.
{
 const V=THREE.Vector3,d=trunk.upper,skin=simulation.skin
 const {sections,scanned,vertexCount}=a.patient,R=rest.array,B=g.attributes.bindPoint.array
 const P=position.array,N=normal.array,reg=sections.regionAt,tmp=new V()
 const u=new V(),v=new V(),w=new V(),expected=new V(),ref=new V()
 const apply=bodyTissue.mount(R,B,reg,scanned,vertexCount,null)
 let tick=900,poses=0,facets=0,peakError=0,volumeLoss=0
 Object.assign(s,{motion:true,pain:0,physicsSleep:false,softness:100})
 function check(outfit){
  s.outfit=outfit;s.cup='C';grab=null;resetCarrier();rebuildRig(true)
  for(let i=0;i<15;i++)simulate()
  a.render(tick+=66)
  const fit=dressFit(outfit),limbs=[],F=g.index.array,tri=[],points=new Set()
  for(const id of ids)for(const n of rig[id].main.nodes)
   limbs.push({n,id,x:n.x-d.x,y:n.y-d.y,z:nodeHeight(id,n)-d.z})
  for(let i=0;i<g.drawRange.count;i+=3){
   const x=F[i],y=F[i+1],z=F[i+2],k=3*x
   if(Math.max(x,y,z)>=vertexCount||reg[x]!==3||reg[y]!==3||reg[z]!==3||
    B[k+1]<113||B[k+1]>181||R[k+2]<-1)continue
   tri.push(k,3*y,3*z)
   for(const q of [k,3*y,3*z])if(R[q+2]>3&&Math.abs(R[q])<42)points.add(q)
  }
  assert(tri.length>3000)
  const model=B.slice(),Q=model.slice()
  function pose(rx,ry,height){
   d.frame.q.setFromEuler(new THREE.Euler(rx,ry,0));refreshFrame(d);d.z=height
   for(const {n,id,x,y,z} of limbs){
    bodyPoint(tmp,d,x,y,z)
    n.x=n.px=tmp.x;n.y=n.py=tmp.y;n.lift=tmp.z-bindHeight(id,n);n.z=0
   }
   for(let i=0;i<62;i++)bodyTissue.advance()
   skin.begin();a.render(tick+=66)
   poses++
   let x=0,z=0,left=0,count=0,other=0,gap=0,hits=0
   for(const k of points){
    undoBody(tmp,d,P[k],P[k+1],P[k+2]);tmp.x-=314
    if(Math.abs(R[k]-18)<2.6&&Math.abs(B[k+1]-150)<3.1){
     x+=tmp.x;z+=tmp.z;count++
    }
    if(Math.abs(R[k]+18)<2.6&&Math.abs(B[k+1]-150)<3.1){left+=tmp.x;other++}
    if(!rx&&!ry&&tmp.x>8&&tmp.x<25&&Math.abs(tmp.y-150)<7){
     gap+=Math.abs(skin.at(tmp.x+314,tmp.y)-tmp.z);hits++
    }
   }
   if(!rx&&!ry){
    assert(hits>30&&gap/hits<1.4,'stale contact surface '+[outfit,s.cup,hits,gap/hits])
    peakError=Math.max(peakError,gap/hits)
   }
   assert(count&&other)
   // Integrate signed volume over the same material boundary. This
   // excludes the rigid turn, breathing and the grip at the shoulder.
   Q.set(model)
   apply(Q,fit.blouse,fit,true)
   let volume=0
   for(let i=0;i<tri.length;i+=3){
    const a=tri[i],b=tri[i+1],c=tri[i+2]
    volume+=(Q[a+2]+Q[b+2]+Q[c+2])*((Q[b]-Q[a])*(Q[c+1]-Q[a+1])-(Q[b+1]-Q[a+1])*(Q[c]-Q[a]))/6
    if(fit.blouse)continue // The scan includes double-sided lapels.
    ref.fromArray(P,a);u.fromArray(P,b).sub(ref);v.fromArray(P,c).sub(ref)
    w.crossVectors(u,v)
    expected.set(N[a]+N[b]+N[c],N[a+1]+N[b+1]+N[c+1],N[a+2]+N[b+2]+N[c+2])
    assert(w.dot(expected)>0&&w.lengthSq()>1e-8,'reversed triangle '+[outfit,s.cup,rx,ry,a,b,c])
    facets++
   }
   for(const patch of bodyTissue.patches.slice(0,2)){
    const p=bodyTissue.sample(tmp,patch.sign*18.25,150.9,false)
    assert(p.distanceTo(patch.pad)<1e-8)
    const root=bodyTissue.sample(tmp,patch.sign*18.25,150.9,false,0)
    assert(Math.hypot(root.x-patch.ribPad.x,root.y-patch.ribPad.y)<1e-8)
    assert.equal(patch.pad.z,patch.ribPad.z)
   }
   return {x:x/count,left:left/other,z:z/count,volume}
  }
  let depth=0,deflection=0
  for(const size of cupSizes){
   s.cup=size;bodyTissue.resize()
   const flat=pose(0,0,0),stand=pose(-Math.PI/2,0,205)
   assert(flat.z>depth+1,'size did not change the fitted surface')
   depth=flat.z
   assert(stand.z-flat.z>.28&&flat.x>stand.x&&flat.left<stand.left,
    'missing lateral redistribution '+[outfit,size,stand.z-flat.z,flat.x-stand.x,stand.left-flat.left])
   if(size==='C')deflection=stand.z-flat.z
   if(!fit.blouse){
    const loss=Math.abs(flat.volume/stand.volume-1)
    volumeLoss=Math.max(volumeLoss,loss)
    assert(loss<.013,'unsupported volume change '+[outfit,size,loss])
   }
   const right=pose(0,Math.PI/2,70),left=pose(0,-Math.PI/2,70)
   assert(right.x>left.x+1&&right.left>left.left+1,'lateral gravity failed')
   // Put the uncovered skin on the bed at each size. A fixed carrier
   // height would leave the smallest size suspended in air.
   const height=fit.visibleTop==='none'?6+cupGrade()*2.55:6
   const load=pose(0,Math.PI,height),free=pose(0,Math.PI,96)
   assert(free.z>load.z+.4,'prone contact persisted after lift')
  }
  return deflection
 }
 const fitted=check('underwear'),sport=check('gym')
 assert(fitted>sport+.65,'garment support lost')
 for(const outfit of ['classic','sailor','tee.none.blush.petal'])check(outfit)
 const bare=check('none')
 assert(bare>fitted+.55,'missing unsupported supine response')
 // A steady pose must not retain permanent strain after resizing,
 // including in the static wardrobe with secondary motion disabled.
 s.motion=false;s.outfit='gym';resetCarrier()
 const read=size=>{
  s.cup=size
  for(let i=0;i<3;i++)bodyTissue.advance()
  return bodyTissue.patches.slice(0,2).flatMap(p=>Array.from(p.surface))
 }
 const baseline=read('C')
 for(let i=0;i<4;i++){read('A');read('E');assert.deepEqual(read('C'),baseline)}
 assert(position.array.every(Number.isFinite)&&normal.array.every(Number.isFinite))
 console.log({poses,facets,peakError,volumeLoss,fitted,sport,bare})
}
