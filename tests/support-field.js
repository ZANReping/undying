// Same unsupported span on the room mattress and a translated solid.
// No bed geometry is moved. Test the actual public box support query.
{
 const V=THREE.Vector3,d=trunk.upper,fixtures=simulation.fixtures
 s.motion=false;s.outfit='gym'
 s.marks=[{id:0,p:0,neck:true,cut:true,y:neckLine,x:314}]
 markRevision++;rebuildRig()
 const samples=[128,149,178,199,228,258]
 function model(x,azimuth,height){
  grab=null;resetCarrier()
  Object.assign(d,{x,y:110,z:height,vz:0})
  d.frame.q.setFromAxisAngle(new V(0,0,1),azimuth);refreshFrame(d)
  d.frame.grounded=true
  const edge=d.frame.cy+24
  const states=[]
  for(let i=0;i<88;i++){
   advanceBow(d,false)
   if(i===0||i===5||i===17||i===87)
    states.push(samples.map(y=>bodyPoint(new V(),d,314,y,0).z-height))
  }
  const shape=states.at(-1)
  assert(shape.at(-1)-shape[0]>50,'free end did not bend '+shape)
  return {edge,states}
 }
 const baseline=model(126,Math.PI/2,0)
 // Translate outside the whole mattress, mirror horizontally and
 // change the deck height, keeping the same length of loaded trunk.
 for(const sign of [1,-1]){
  const x=sign*580,cx=314+x+sign*(d.frame.cy-baseline.edge-57)
  const block={cx,cy:320,cz:16,hx:57,hy:160,hz:4,x0:cx-57,x1:cx+57,
   y0:160,y1:480,z0:12,z1:20,axis:[1,0,0,0,1,0,0,0,1],type:'box'}
  const platform={...block,volumes:[block]}
  fixtures.items.push(platform)
  try{
   const actual=model(x,sign*Math.PI/2,48)
   let diff=0
   // A rigid platform has no bedding compression. Compare deflection
   // about the supported end and bound the absolute clearance separately.
   for(let i=0;i<actual.states.length;i++){
    const p=actual.states[i],q=baseline.states[i]
    assert(p.at(-1)>=0&&p.at(-1)<11,'unexpected seat clearance')
    for(let j=0;j<samples.length;j++)
     diff=Math.max(diff,Math.abs((p[j]-p.at(-1))-(q[j]-q.at(-1))))
   }
   console.log('translated support',sign,'relative drop error',diff,'seat',actual.states.at(-1).at(-1))
   assert(diff<.001)
  }finally{fixtures.items.pop()}
  d.frame.grounded=false
  for(let i=0;i<100;i++)advanceBow(d,false)
  assert(!d.frame.bow?.rotation,'stale reaction after removing platform')
 }
}
