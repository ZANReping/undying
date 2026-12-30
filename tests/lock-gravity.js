// node tests/continuity.cjs --lock-gravity
// Test the physical guides, independently of projection or a wardrobe preview.
{
 const V=THREE.Vector3,down=new V(0,0,-1),rot=new THREE.Quaternion(),m=new THREE.Matrix4()
 for(const cut of ['pony','twins','weave','straight','wave']){
  const sections=salonLook({hair:['off','off','off',cut].map(cut=>({cut}))}).hair
  const sculpt=carveLocks(THREE,cutLibrary(sections)),hair=hangLocks(THREE,sculpt)
  const guides=sculpt.guides.filter(g=>!g.cap)
  let t=1000,worst=1,least=1
  assert(guides.length>0)
  // Keep the skull clear of the bed and shoulders. Rotate the skull
  // through a sideways and an inverted pose without resetting the solver.
  for(const f of [down,new V(-1,0,0),new V(0,-1,0),new V(0,1,0)]){
   m.makeRotationFromQuaternion(rot.setFromUnitVectors(f,down)).setPosition(314,60,372)
   let i=0
   while(i++<540&&hair.solve(t+=1000/60,m.elements)){}
   assert(hair.stats.relaxed,cut+' failed to settle '+f.toArray())
   let sum=0
   for(const g of guides){
    const a=g.nodes
    assert(a[0].p.equals(a[0].r),'root drift')
    sum+=a.at(-1).p.clone().sub(a[0].p).dot(f)/g.arc
    for(let i=1;i<a.length;i++)worst=Math.max(worst,a[i-1].p.distanceTo(a[i].p)/a[i].d)
   }
   least=Math.min(least,sum/guides.length)
   assert(least>.68,cut+' lengths did not settle below the roots')
   assert(worst<1.15,cut+' overstretched')
   sculpt.transport()
   assert(sculpt.geometry.attributes.position.array.every(Number.isFinite))
   assert(sculpt.geometry.attributes.normal.array.every(Number.isFinite))
   assert(!hair.solve(t+=900,m.elements),'idle guides restarted after a pause')
  }
  // Relaunch at low frame rate. The chosen point must start from
  // the hanging lock, not jump back to the authored tip on grab.
  const g=guides[0],o=g.nodes.at(-1),initial=o.p.clone(),held=hair.grip({id:g.id,u:1})
  held.deform(new V(),0)
  hair.solve(t+=17,m.elements)
  assert(o.p.distanceTo(initial)<1)
  held.deform(new V(76,0,0),.16)
  for(let j=0;j<6;j++)hair.solve(t+=67,m.elements)
  assert(o.p.distanceTo(initial)>10)
  held.revert()
  const before=hair.stats.steps
  hair.solve(t+=600,m.elements)
  assert(hair.stats.steps-before<=4)
  assert(o.p.distanceTo(initial)>2,'release snapped to rest')
  for(let j=0;j<220&&hair.solve(t+=34,m.elements);j++){}
  assert(g.nodes[0].p.equals(g.nodes[0].r)&&Number.isFinite(o.p.lengthSq()))
  console.log(cut,'minimum gravity projection',least.toFixed(3),'peak stretch',worst.toFixed(3))
 }
}
