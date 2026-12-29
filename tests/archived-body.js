// node tests/continuity.cjs --archived-body
{
 const V=THREE.Vector3,P=a.ward.props,r=a.remnants
 const move=n=>{while(n--)P.tick()}
 s.motion=true;s.detail=true;s.outfit='gym';s.pain=0
 s.training={retain:{active:1}};s.footwear=barePair()
 for(let k=0;k<24;k++)simulate()
 s.marks=[{id:0,p:0,i:7,neck:true,cut:true,y:neckLine,x:314}]
 markRevision++;rebuildRig()
 for(let k=0;k<8;k++)simulate()
 a.render(1210)
 assert.equal(r.capture(),1)
 const body=[...r.items.values()][0],art=body.articulation
 const {bodies}=art,[chest,waist,hips]=bodies
 assert.equal(bodies.length,15)
 const normals=body.group.children[0].geometry.attributes.normal
 const origin=bodies.map(p=>p.pos.clone().sub(chest.pos))
 const live=simulation.groups
 simulation.groups=[] // keep the furniture and rails, clear the live patient
 function place(x,y,z){
  P.wake(body)
  for(const [i,b] of bodies.entries()){
   b.pos.set(x,y,z).add(origin[i])
   b.q.identity();b.spin.setScalar(0);b.velocity.setScalar(0)
   P.sync(b)
  }
  art.pose()
 }
 const delta=()=>+(hips.pos.z-chest.pos.z).toFixed(2)
 const heights=()=>[chest,waist,hips].map(p=>+p.pos.z.toFixed(1)).join('/')
 const axis=new V(0,0,1)
 for(const y of [-108,-94,-79]){
  place(314,y,49)
  let best=0
  for(let j=0;j<16;j++){
   move(4)
   best=Math.max(best,delta())
   if(j===7||j===15)console.log('ledge',y,j*4+4,heights(),delta())
  }
  assert(normals.array.every(Number.isFinite))
  // At rest on the tube the shoulder has fallen far below the hips.
  // Its two waist joints must carry the change with finite rotations.
  assert(best>54&&delta()>44&&chest.pos.z<waist.pos.z&&waist.pos.z<hips.pos.z)
  assert(hips.pos.z>0&&hips.pos.z<47)
  for(const {parent:{p:a},child:{p:b},a:av,b:bv} of art.links){
   const u=av.clone().applyQuaternion(a.q).add(a.pos)
   const v=bv.clone().applyQuaternion(b.q).add(b.pos)
   assert(u.distanceTo(v)<2.4,'detached joint '+u.distanceTo(v))
  }
  console.log('OK retained peak',best)
 }
 place(710,663,168)
 P.begin(body,hips.pos)
 assert.equal(P.held,hips)
 P.turn(axis,.2)
 move(100)
 console.log('support at hip',heights(),delta())
 assert(delta()>36)
 P.release()
 move(400)
 console.log('floor',heights(),bodies.filter(b=>b.sleep).length)
 assert(bodies.every(b=>b.sleep&&b.z0>=wardFloorZ-.2))
 r.clear();simulation.groups=live
}
