// node tests/continuity.cjs --cuffs
// Test the actual cuff rings in model space. No assumption about which
// way is down on the screen, the orientation of a hand, or a specific bed.
var el=()=>({setAttribute(){}}),save=()=>{}
{
 avatar=a
 const {coats}=a,V=THREE.Vector3
 let t=1270
 const pose=(n=1,reuse=false)=>{for(let i=0;i<n;i++)coats.update(t+=16.67,false,null,reuse)}
 const release=cancel=>{coats.finish(cancel);pose(45)}
 const center=(c,p,j=p.h)=>{
  const v=new V()
  for(let i=0;i<p.w;i++)v.add(c.grid[p.at(i,j)])
  return v.multiplyScalar(1/p.w)
 }
 function coverage(c,side){
  const arm=c.arms[side],end=center(c,arm),out=end.clone().sub(center(c,arm,arm.h-2)).normalize()
  const {handStart:first,handCount:count}=scanRefinement,ids=a.patient.sections.regionAt
  const q=new V(),pos=position.array
  let gap=Infinity
  for(let i=first;i<first+count;i++)if(ids[i]===side+1){
   const at=q.fromArray(pos,i*3).sub(end)
   gap=Math.min(gap,-at.dot(out))
  }
  assert(gap>3&&gap<27,'finger clearance '+gap)
  return +gap.toFixed(2)
 }
 Object.assign(s,{motion:true,marks:[],palette:0,outfit:'sailor',footwear:barePair(),loose:{}})
 markRevision++;rebuildRig()
 for(let i=0;i<23;i++)simulate()
 a.render(t+=34)
 const before=fitToken(),oracles=[]
 let budget
 for(const style of coatStyles){
  s.coat=readCoat({style});pose(54)
  const item=coats.item,c=item.cage,{arms,front,grid}=c
  // Three simultaneous cuts, one on the character, two as loose
  // objects. Their normal passes share staging space but never outputs.
  if(a.patient.accelerated){
   assert(coats.accelerated)
   budget??=a.patient.meshBytes
   assert.equal(a.patient.meshBytes,budget)
   const js=cutCoat(THREE,item.config,c)
   oracles.push(()=>{
    const free=coats.loose.get(style)
    // A resting coat skips uploads while small changes accumulate.
    // Compare both solvers from the same current axes and tension.
    item.fabric.pose(grid,free)
    js.pose(grid,free)
    const ref=js.mesh.geometry,mesh=item.fabric.mesh.geometry
    for(const key of ['position','normal']){
     const bytes=g=>{const v=g.attributes[key].array;return Buffer.from(v.buffer,v.byteOffset,v.byteLength)}
     assert(bytes(ref).equals(bytes(mesh)),style+' '+key+' mismatch')
    }
    assert(ref.boundingSphere.equals(mesh.boundingSphere))
   })
  }
  const original=arms.map(arm=>center(c,arm))
  const tag=fitToken()
  assert(pinValid(tag)&&!tag.includes('~'))
  const at=(i)=>grid[arms[i].at(0,arms[i].h)]
  const adjust=(i,length,cancel=false)=>{
   coats.begin(item,at(i).clone())
   assert(coats.held.slide?.side===i)
   const d=arms[i].direction.clone().multiplyScalar(length)
   d.y*=-1
   for(let j=1;j<=8;j++){
    assert(!coats.move(d.clone().multiplyScalar(j/8),0,0,false,.43*j/8))
    pose()
   }
   assert(coats.held.stress<.3,'excess load while sliding the cuff')
   release(cancel)
  }
  // The full 2D swipe can exceed the previous screen-space tear-off
  // threshold. A parallel pull still pays out only this cuff.
  adjust(0,64)
  assert.deepEqual(s.coat.cuffs,[100,0])
  const r=coverage(c,0)
  assert(center(c,arms[1]).distanceTo(original[1])<2)
  const pinned=fitToken()
  assert(pinValid(pinned)&&pinned!==tag)
  adjust(1,64,true)
  assert.deepEqual(s.coat.cuffs,[100,0])
  assert(center(c,arms[1]).distanceTo(original[1])<2)
  adjust(1,64)
  assert.deepEqual(s.coat.cuffs,[100,100])
  const l=coverage(c,1)
  assert.equal(coats.item,item)
  for(const side of [0,1])assert(center(c,arms[side]).distanceTo(original[side])>43)
  adjust(0,-64)
  assert.deepEqual(s.coat.cuffs,[0,100])
  assert(center(c,arms[0]).distanceTo(original[0])<2)
  applyPinnedLook(pinned);pose(49)
  assert.deepEqual(s.coat.cuffs,[100,0])
  assert.equal(fitToken(),pinned)
  assert.equal(coats.item,item)
  coverage(c,0)
  // A light tug takes wrinkles out locally. It must not pull the back
  // panel flat or remove a button. The relief relaxes again on release.
  const patch=grid[front.at(2,12)],back=grid[front.at(12,12)]
  coats.begin(item,patch.clone())
  coats.move(new V(0,-10,3),0)
  pose(6)
  assert(patch.taut>.91&&back.taut<.27)
  const load=patch.taut
  release()
  assert(patch.taut<load*.3)
  assert(coats.item===item&&fitToken()===pinned)
  for(let j=0;j<5;j++){
   a.ward.props.tick();pose()
   for(const compare of oracles)compare()
  }
  // No gesture can undress the wearer, even past full extension.
  coats.begin(item,at(0).clone())
  const delta=arms[0].direction.clone().multiplyScalar(155)
  delta.y*=-1
  assert(!coats.move(delta,0))
  pose(8)
  assert(coats.held&&s.coat&&coats.item===item)
  release()
  assert(coats.item===item&&s.coat)
  const prop=coats.drop()
  assert(!prop.held&&prop.kind==='coat'&&!s.coat)
  assert.deepEqual(s.floorCoats[style].cuffs,[100,0])
  a.ward.props.release(false);pose()
  for(const compare of oracles)compare()
  assert.equal(fitToken(),before)
  console.log('OK',style,'right/left finger clearance',r,l,'pull/return, pin, cancel, smoothing, detach')
 }
 assert.equal(coats.loose.size,coatStyles.length)
 coats.clear();pose()
 assert(!coats.loose.size&&!coats.accelerated)
}
