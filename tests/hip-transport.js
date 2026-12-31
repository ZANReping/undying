// Sweep through a vertical femur with both the anatomical front and
// back facing the bed. All measurements are on the final posed mesh.
{
 const V=THREE.Vector3,R=a.patient.sections.regionAt,B=g.attributes.bindPoint.array,P=position.array
 // --hip-transport --lateral also checks the exterior over a broad
 // sweep from a small abduction to a nearly horizontal split.
 const lateral=process.argv.includes('--lateral')
 let t=0
 // The same sweep runs on the underlying joint, with an elastic
 // binding, a folded hem, and a woven or stretch trouser panel.
 for(const outfit of ['none.none.sun.lemon','gym','tee.denim.none.biker','classic','tee.none.none.biker','none.none.blush.petal']){
  const inseam=!lateral&&outfit==='none.none.blush.petal'
  resetCarrier()
  Object.assign(s,{outfit,motion:true,pain:0,marks:[]})
  markRevision++;rebuildRig()
  for(let j=0;j<10;j++)simulate()
  const d=trunk.upper,deg=Math.PI/180
  d.z=249
  let peak=0,count=0,min=1
  function bend(id,angle,spread,roll){
   d.frame.q.setFromAxisAngle(new V(0,1,0),roll*deg);refreshFrame(d)
   for(const limb of [5,6]){
    const chain=rig[limb].main,z=bodyPoint(new V(),d,bindX(limb,278),278,-3)
    const q=id===limb?spread*deg:0,f=id===limb?angle*deg:0
    for(let j=0;j<chain.nodes.length;j++){
     const n=chain.nodes[j]
     if(j){
      const b=j===1?f:.3*f
      const axis=new V(Math.sin(q)*side(limb),Math.cos(q)*Math.cos(b),Math.cos(q)*Math.sin(b))
      z.addScaledVector(axis.applyQuaternion(d.frame.q),chain.edges[j-1].len)
     }
     n.x=z.x;n.y=z.y;n.lift=z.z-bindHeight(limb,n);n.z=0
    }
   }
   a.render(t+=32);contactBounds()
  }
  bend(6,0,0,0)
  const I=g.index.array,X=new V(),Y=new V(),Z=new V()
  for(const id of [5,6]){
   const ok=i=>B[i*3+1]>241&&B[i*3+1]<338&&(B[i*3]-314)*side(id)>0&&(R[i]===id||R[i]===3)&&
    (!inseam||B[i*3+1]<315&&Math.abs(rest.array[i*3])<22)
   const points=new Set(),edges=new Map(),adjacent=[],pairs=[]
   for(let j=0;j<g.drawRange.count;j+=3){
    if(!ok(I[j])||!ok(I[j+1])||!ok(I[j+2]))continue
    const n=new V()
    adjacent.push([I[j],I[j+1],I[j+2],n])
    for(let k=0;k<3;k++){
     const x=I[j+k],y=I[j+(k+1)%3],prev=edges.get(y*P.length+x)
     if(prev)pairs.push([prev,n])
     points.add(x)
     edges.set(x*P.length+y,n)
    }
   }
   assert(points.size>(inseam?1000:4000))
   const full=outfit==='none.none.sun.lemon'
   // A leg can lift across the body as well as away from it. The
   // narrow inner rows used to reverse around 75–85 degrees here.
   const angles=lateral||inseam?[0]:full?[0,6,56,180]:[0,180]
   const swings=lateral?[15,23,29,35,38,42,46,52,57,59,62,65,74,81]:
    inseam?[-17,-26,-30,-32,-34.25]:full?[.1,20]:[.1,26,42]
   const flex=lateral?[89.9,90,90.1,94,98,105,110,116,125,139,86,75,64,50,0]:
    inseam?[22,40,60,75,78,82,89.9,90,90.1,99,115,122,126,130,136]:
    full?[89.9,90,90.1,98,107,115,120,126]:[89.9,90,90.1,98,107]
   for(const roll of angles)for(const spread of swings){
    let prev=null;for(let i=0;i<6;i++)bend(id,89.9,spread,roll)
    for(const angle of flex){
     bend(id,angle,spread,roll)
     if(prev&&angle>=90&&angle<91)for(const i of points)peak=Math.max(peak,X.fromArray(P,3*i).distanceTo(Y.fromArray(prev,3*i)))
     prev=P.slice()
     for(const [i,j,k,n] of adjacent){
      X.fromArray(P,3*i)
      n.crossVectors(Y.fromArray(P,3*j).sub(X),Z.fromArray(P,3*k).sub(X)).normalize()
     }
     for(const [n,v] of pairs)min=Math.min(min,n.dot(v))
     count++
    }
   }
  }
  console.log(outfit,count,'hip poses. Peak displacement per 0.1 degree',peak.toFixed(3),'minimum adjacent face cosine',min.toFixed(3))
  assert(peak<.22,'unstable vertical hip direction')
  assert(min>0,'reversed fold at the hip')
 }
}
