{
 const V=THREE.Vector3,R=a.patient.sections.regionAt,B=g.attributes.bindPoint.array,P=position.array,N=normal.array,F=a.patient.surfaceIndex
 let t=0
 // The same sweep runs on the underlying joint, with an elastic
 // binding, a folded hem, and a woven or stretch trouser panel.
 for(const outfit of ['none.none.sun.lemon','none']){
  resetCarrier()
  Object.assign(s,{outfit,motion:false,pain:0,marks:[]})
  markRevision++;rebuildRig()
  for(let j=0;j<10;j++)simulate()
  const d=trunk.upper,deg=Math.PI/180
  d.z=249
  let peak=0,count=0,min=1
  function bend(id,angle,spread,roll){
   d.frame.q.setFromAxisAngle(new V(0,1,0),roll*deg);refreshFrame(d)
   for(const limb of [5,6]){
    const chain=rig[limb].main,z=bodyPoint(new V(),d,bindX(limb,278),278,-3)
    const q=spread*deg,f=angle*deg
    for(let j=0;j<chain.nodes.length;j++){
     const n=chain.nodes[j]
     if(j){
      const b=j===1?f:0
      const axis=new V(Math.sin(q)*side(limb),Math.cos(q)*Math.cos(b),Math.cos(q)*Math.sin(b))
      z.addScaledVector(axis.applyQuaternion(d.frame.q),chain.edges[j-1].len)
     }
     n.x=z.x;n.y=z.y;n.lift=z.z-bindHeight(limb,n);n.z=0
    }
   }
   a.render(200);contactBounds()
  }
  const stats=a.patient.seatContact.stats
  for(const roll of [0,26,92,180])for(const angle of [0,90,125]){
   const base=[]
   let first,last=0
   for(const offset of [70,47,10,4,1,0,7,70]){
    d.z=offset
    for(let j=0;j<3;j++)bend(6,angle,5,roll)
    if(!first){
     first=true
     const seen=new Set()
     for(const i of F.triangles)if(B[i*3+1]>236&&B[i*3+1]<299&&(R[i]===3||R[i]===5||R[i]===6)&&!seen.has(i)){
      seen.add(i);base.push([i*3,P[3*i],P[3*i+1],P[3*i+2]-offset])
     }
    }
    let diff=0,lo=Infinity,free=0
    for(const [i,x,y,z] of base){
     const d=Math.hypot(x-P[i],y-P[i+1],z-P[i+2]+offset)
     if(d>diff)diff=d
     lo=Math.min(P[i+2],lo)
     if(z+offset> -26.5&&d>free)free=d
    }

    if(offset>=47){
     assert.equal(stats.points,0)
     assert(diff<.001,'unsupported tissue changed with height '+[roll,angle,offset,diff])
    }
    assert(free<.001,'flattened a non-contact point '+[roll,angle,offset,free])
    if(offset<=4)assert(stats.peak>=last-.03,'deeper contact did not increase load')
    if(roll===0&&offset===0){
     assert(diff>2&&stats.sideways>.01,'no yielding under load')
     assert(lo>=mattressZ-1.5,'pushed through the bedding')
    }
    last=stats.peak
   }
   console.log('OK pressure, release and untouched material',outfit,roll,angle)
  }
 }
}
// Slide one material point around a freestanding support. The underside
// and unsupported side of the edge cannot apply any upward pressure.
{
 const P=new Float32Array(3),N=new Float32Array(3),B=new Float32Array([314,247,-33])
 const seat=makePelvicContact(P,N,B,[3],1,1,B)
 const prev=simulation.fixtures,hidden=s.roomHidden
 const block={type:'box',x0:-30,y0:-30,x1:30,y1:30,hx:30,hy:30,z0:0,z1:26,
  cx:0,cy:0,axis:[1,0,0,0,1,0,0,0,1]}
 const at=(x,y,z)=>{
  P.set([x,y,z]);N.set([0,0,-1]);seat.settle(true)
  return seat.stats.peak
 }
 try{
  s.roomHidden={bed:true}
  simulation.fixtures={items:[{volumes:[block]}]}
  let last=0
  for(let i=0;i<=88;i++){
   const d=i*.125,x=at(6,0,26-d)
   assert(x>=last&&x<=d&&x>d-.1,'non-monotone load at depth '+d)
   last=x
  }
  assert.equal(at(0,0,-.1),0)
  assert.equal(at(30.1,0,21),0)
  assert(at(29.99,0,21)<.001&&at(29,0,21)<at(27,0,21))
  simulation.fixtures=prev
  assert.equal(at(314,250,mattressZ-7),0)
  s.roomHidden={bed:false}
  assert(at(314,250,mattressZ-7)>5)
  assert.equal(at(314,250,mattressZ-40),0)
  assert(at(415.99,250,mattressZ-20)<.001)
  console.log('OK progressive contact, continuous edge release and underside clearance')
 }finally{simulation.fixtures=prev;s.roomHidden=hidden}
}
