{
 const V=THREE.Vector3
 s.motion=true;s.detail=true;s.pain=0;s.footwear=barePair();s.outfit='gym'
 for(let i=0;i<64;i++)simulate()
 s.marks=[{p:4,cut:true,i:7,...trunkSite({region:3,y:189})}];markRevision++;rebuildRig()
 const probe=a.ward.props.add("sphere","floor",new THREE.Group(),{shapes:[{size:[7,7,7],capsule:true}]})
 const part=trunk.parts[0],S=simulation.skin,P=a.ward.props
 Object.assign(part,{x:-490,y:225,z:wardFloorZ+32})
 for(const alpha of [0,.42,1.37,2.62,Math.PI]){
  part.frame.q.setFromAxisAngle(new V(0,1,0),alpha);refreshFrame(part)
  S.begin();contactBounds();a.render(1030);contactBounds();a.scene.updateMatrixWorld(true)
  const x=314+part.x,y=235+part.y
  const ray=new THREE.Raycaster(new V(x,-y,220),new V(0,0,-1)),hit=ray.intersectObject(a.patient.mesh,false)[0]
  const z=hit?.point.z
  const ball=digitSupport({free:true,id:4,fitted:true},x,y,z+2,3)
  assert(Math.abs(S.at(x,y)-z)<.14)
  assert(ball>=z+2.94)
  assert(!Number.isFinite(S.at(x+200,y)))
  probe.pos.set(x,y,39);probe.velocity.setScalar(0);P.sync(probe);P.wake(probe)
  for(let j=0;j<100;j++)P.tick()
  console.log('supported',probe.pos.toArray(),probe.sleep,probe.supportShape?.g.tag)
  assert(Math.abs(probe.pos.z-S.pad(x,y,z+2,3.5))<.03)
  assert(probe.sleep&&probe.supportShape.g.tag==='trunk')
  console.log(alpha.toFixed(2),'mesh',z?.toFixed(3),'map',S.at(x,y).toFixed(3),'pad',S.pad(x,y,z+2,3).toFixed(3),'loose',ball.toFixed(3))
 }
 part.x-=150;contactBounds()
 for(let j=0;j<120;j++)P.tick()
 assert(Math.abs(probe.z0-wardFloorZ)<.05,'removed support did not release load')
 assert(probe.sleep)
 const before=probe.pos.clone()
 part.x+=110;contactBounds()
 for(let i=0;i<45;i++){
  part.x+=2;simulation.fixtures.carriers();P.tick()
  assert(probe.z0>=wardFloorZ-.004,'load through ground')
  assert(probe.z1<=S.underside(probe.x,probe.y,probe.pos.z,3.5)+.06,'sleeping item inside lower envelope')
 }
 assert(before.distanceTo(probe.pos)>4,'sleeping load inside moving body')
 console.log('OK floor, fitted support, stacked rest, moving support, wake on overlap')
}
