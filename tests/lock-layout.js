// node tests/continuity.cjs --lock-layout
// Roll out of the air onto the floor, wait for contact to settle, then
// pull and release a lock. Check the guides used by the dressed avatar.
{
 let tick=3300
 Object.assign(s,{outfit:'gym',roomHidden:{bed:true},pain:0,footwear:barePair(),motion:true})
 avatar=a;a.ward.syncEquipment()
 for(const id of ids)delete rig[id]
 resetCarrier();rebuildRig(true)
 for(let i=0;i<18;i++)simulate()
 s.visage=salonLook({});readSalon()
 for(const style of ['twins','pony','straight','wave']){
  s.visage=salonLook({hair:['off','off','off',style].map(cut=>({cut}))})
  a.render(tick+=60);a.scene.updateMatrixWorld(true)
  const {motion,sculpt}=a.patient.hair.extra
  const m=a.patient.skull.matrix.clone(),start=new THREE.Vector3().setFromMatrixPosition(m)
  const guides=sculpt.guides.filter(g=>g.swing)
  assert(guides.length>1)
  function step(x=0,y=0,z=0,turn=0,pitch=-.09,h=17){
   m.makeRotationFromEuler(new THREE.Euler(pitch,0,turn,'ZXY')).setPosition(start.x+x,start.y+y,start.z+z)
   motion.solve(tick+=h,m.elements)
  }
  let worst=1
  function check(){
   sculpt.transport()
   let sum=0
   for(const guide of guides){
    const {nodes,knot}=guide,end=nodes.at(-1).p
    assert(nodes[0].p.equals(nodes[0].r),'detached hair root')
    assert(end.y>-42,style+' tip above the head')
    if(style==='twins')assert(knot*end.x>0,'bunches crossed the midline')
    sum+=end.y
    for(let i=2;i<nodes.length;i++){
     const d=nodes[i].p.clone().sub(nodes[i-1].p),e=nodes[i-1].p.clone().sub(nodes[i-2].p)
     assert(d.length()<1.15*nodes[i].d&&d.length()>.7*nodes[i].d,style+' collapsed strand')
     worst=Math.min(worst,d.normalize().dot(e.normalize()))
    }
   }
   assert(sum/guides.length>90,style+' tips fanned out on the floor')
   assert(worst>0,style+' folded back on itself')
  }
  for(let n=0;n<24;n++)step()
  for(let n=0;n<15;n++)step(6*n,-n,9*n,.036*n,.084*n,26)
  for(let n=0;n<8;n++)step(84-6*n,-15+13*n,132-5*n,.54-.134*n,1.17-.067*n,32)
  for(let n=0;n<9;n++)step(36-4*n,89-10*n,92-10.2*n,-.53+.059*n,.63-.08*n,32)
  for(let n=0;n<48;n++)step()
  check()
  for(let n=0;n<320;n++)step()
  check()
  const grip=motion.grip({id:guides[0].id,u:.88})
  for(let n=0;n<11;n++){grip.deform(new THREE.Vector3(48,113,70),.2);step()}
  grip.revert()
  for(let n=0;n<168;n++)step()
  check()
  console.log(style,guides.length,'guides, max settled angle',Math.round(Math.acos(worst)*180/Math.PI))
 }
}
