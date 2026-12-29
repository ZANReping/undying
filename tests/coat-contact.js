// node tests/continuity.cjs --coat-contact
// Look for tunnelling where neither end of a drag is inside the rail.
{
 avatar=a
 const V=THREE.Vector3,fc=simulation.fixtures,props=a.ward.props
 const x=-245,y=778,z=wardFloorZ+70
 const p=new V()
 p.prev=new V();p.part=1
 const world=coatWorld([p],'knit')
 const bar=fc.rails[0].volumes.filter(v=>v.type==='tube'&&v.l2>2&&Math.abs(v.z)<.4)
  .sort((a,b)=>b.a.z-a.a.z||b.l2-a.l2)[0]
 assert(bar&&fc.parts.includes(bar.g))
 const mid=bar.a.clone().lerp(bar.b,.5),d=new V(bar.x,bar.y,0).normalize()
 const side=new V(d.y,-d.x,0)
 const grip=bar.g.volumes.find(v=>v.type==='box')
 // Aim through the grip's centre. A glancing impact above its axis
 // should slide around the rounded edge instead.
 mid.z=grip.cz
 for(const sign of [1,-1]){
  const r=grip.hx+grip.r+1.3
  p.prev.copy(mid).addScaledVector(side,-sign*25)
  p.copy(mid).addScaledVector(side,sign*25).addScaledVector(d,.51)
  world.solve(true,null)
  const away=p.clone().sub(mid)
  assert(world.stats.sweeps&&sign*side.dot(away)<-r+.1,'rail crossed '+JSON.stringify(world.stats))
  assert(Math.abs(d.dot(away)-.51)<.3,'lost tangential motion')
  p.prev.copy(mid);p.prev.z-=r+7
  p.copy(mid);p.z+=17
  world.solve(true,null)
  assert(p.z<=mid.z-r+.08,'pulled through underside')
  p.prev.copy(mid).addScaledVector(side,-25);p.prev.z-=r+7
  p.copy(mid).addScaledVector(side,25);p.z-=r+7
  world.solve(true,null)
  assert(p.z<mid.z-r,'sliding underneath snapped above')
 }
 console.log('OK swept rail, underside, both directions and sliding')
 // Falling also tests rails as solids, never as an infinite height field.
 p.set(mid.x,mid.y,mid.z-10);p.prev.copy(p)
 const below=coatMotion(THREE,{style:'knit'},{grid:[p],springs:[]})
 below.falling(null,null,0,new V())
 assert(p.z<mid.z-5,'fold under grip teleported to its top')
 const obj=new THREE.Group()
 obj.position.set(x,y,z)
 const box=props.add('cloth-check','test',obj,{shapes:[{size:[42,36,8],round:1.1}],record:false})
 try{
  p.prev.set(x,y,z+30);p.set(x,y,z-27)
  world.solve(true,null)
  assert(p.z>z+5.2&&world.stats.sweeps,'fell through thin shelf')
  p.prev.set(x,y,z+24);p.copy(p.prev)
  const patch=coatMotion(THREE,{style:'knit'},{grid:[p],springs:[]}),still=new V()
  function settle(){
   for(let i=0;i<138&&patch.moving;i++)patch.falling(null,null,0,still)
   assert(!patch.moving,'cloth stuck in feedback')
  }
  settle()
  assert(!patch.unsupported&&p.z>z+5.2&&p.z<z+5.4)
  const vial=props.items.get('vial0')
  props.begin(vial,vial.pos.clone())
  props.move(vial.pos.x-5,vial.pos.y+20,vial.pos.z+38)
  for(let i=0;i<4;i++)props.tick()
  assert(!patch.unsupported,'remote prop woke fabric')
  props.release()
  props.remove(box)
  assert(patch.unsupported)
  patch.wake();settle()
  assert(p.z<wardFloorZ+2,'no wake on loss of contact')
 }finally{if(props.items.has(box.key))props.remove(box)}
 console.log('OK loose fabric rests on prop, ignores distant prop and wakes on removal')
}
