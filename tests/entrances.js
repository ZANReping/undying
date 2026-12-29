// node tests/continuity.cjs --entrances
{
 const V=THREE.Vector3,{interior:I,face,eyes,organs}=a.patient
 const neck={id:0,p:0,cut:true,i:7,neck:true,r:11.8,y:neckLine,x:314}
 const cut=y=>({...trunkSite({region:3,y}),p:y<174?3:4,i:7,cut:true})
 const mid=cut(191),upper=cut(156)
 function install(marks){
  s.marks=marks;markRevision++;rebuildRig()
  for(let i=0;i<4;i++)simulate()
  a.render(200);a.scene.updateMatrixWorld(true)
 }

 s.motion=false;s.detail=true;s.loose={};s.outfit='gym'
 install([])
 // Pull actual props from clear space through the rounded skeletal
 // proxies. A centre-only contact query would miss a blocked approach.
 const props=a.ward.props
 let entries=0
 function insert(p,r,dx=0){
  const n=new V(),o=p.o.clone().addScaledVector(p.x,dx)
  const room=I.guide(p,o,r,n)
  const depth=I.travel(p,o,n,r,Math.min(p.limit/n.dot(p.n),22))
  assert(room>r&&depth>6,p.key+' guide did not fit')
  const from=o.clone().addScaledVector(n,19)
  for(const length of [2*r,Math.max(21,14+depth)]){
   // Match the very same tip path, including when most of a long
   // capsule is still outside the inlet.
   const offset=length*.5-r,drop=new THREE.Group()
   drop.position.copy(from).addScaledVector(n,offset)
   drop.quaternion.setFromUnitVectors(new V(0,0,1),n)
   const item=props.add('test-inlet-'+(++entries),'sample',drop,{
    shapes:[{size:[2*r,2*r,length],capsule:true}],record:true})
   props.sync(item);props.begin(item,item.pos.clone())
   const end=o.clone().addScaledVector(n,r-depth+offset)
   props.move(...end.toArray())
   for(let i=0;i<22;i++)props.tick()
   assert(item.pos.distanceTo(end)<.57,p.key+' blocked, depth '+(o.clone().sub(item.pos).dot(n)+offset)+' / '+(depth-r))
   props.release(false);props.remove(item)
  }
  const far=o.clone().addScaledVector(n,-(p.limit/n.dot(p.n)+14))
  const stop=I.sweep(from,far,r,p.head)
  assert(stop&&stop.depth>8&&stop.normal.dot(n)>.1,p.key+' crossed the base in a single step')
 }
 face.inlet=1;eyes.parts[0].held=true
 a.render(780);I.refresh();contactBounds()
 insert(I.find(eyes.parts[0].key),1.8,1.1)
 insert(I.find('mouth'),1)
 eyes.parts[0].held=false;face.inlet=0
 install([{p:0,id:0,y:vaultY,crown:true,cut:true}])
 const half=a.patient.cranial.cerebrum('leftBrain')
 half.held=true;I.refresh();contactBounds()
 insert(I.find('vault'),2,10)
 half.held=false
 for(const level of [mid,upper]){
  install([neck,level])
  trunk.parts[0].y+=170;spine.head.y-=130;spine.head.z+=70
  for(const b of trunk.bands){b.z+=66;refreshFrame(b)}
  a.render(1620);a.scene.updateMatrixWorld(true)
  for(const part of organs.parts)s.loose[part.key]={gone:true}
  I.refresh();contactBounds()
  for(const p of I.ports){
   if(p.slice)insert(p,2)
   else if(level===mid&&p.kind!=='mouth'&&p.kind!=='orbit')insert(p,p.bend?.3:.52)
  }
  s.loose={}
 }
 assert.equal(entries,22)
 console.log('OK sphere and long capsule entry, travel, oblique and fast approaches',entries)
}
