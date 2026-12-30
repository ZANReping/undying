// Reproduce cuts through the live chest wall from the same original
// triangle picks as the player. The study remains an independent pose.
{
 const {tissue,organs}=a.patient,wall=organs.wall,c=a.controls
 s.motion=false;s.detail=true;s.pain=0
 function pick(x,y){
  c.reset(true);c.state.distance=215;c.state.center.set(x,-y,31);c.place()
  return c.hit(313.5,313.5)
 }
 function track(i,w,side=1){
  const mid=pick(314+16*side,150)
  assert.equal(mid.region,3)
  const trace=[]
  const reach=i===0?12:i===7?8:0
  for(let j=-reach;j<=reach;j+=2){
   const q=pick(314+16*side,150+j)
   trace.push([q.x,q.y,q.depthZ,w])
  }
  return {i,p:mid.p,region:3,x:mid.x,y:mid.y,spatial:true,trace,...surfaceLayer(mid)}
 }
 function commit(...marks){
  s.marks=marks;markRevision++
  a.render(1840);a.scene.updateMatrixWorld(true)
 }
 function sample(m){
  const pt=m.trace[m.trace.length>>1]
  return wall.field.read(pt[0],pt[1])
 }
 function support(m){
  const w=pick(m.x,m.y).world
  const hit=a.patient.interior.sample(w.x,-w.y,w.z,.1,false)
  assert(hit&&hit.port.cell,'no live opening for '+s.outfit)
  return {id:hit.solid,depth:hit.limit}
 }
 function blocked(mark,off=0,fromBack=false){
  const mesh=wall.wounds.children[0]
  const local=(x,z)=>mesh.localToWorld(new THREE.Vector3(mark.x-314+x,mark.y,z))
  const origin=local(off,fromBack?-45:60),target=local(0,5)
  return wall.occludes(new THREE.Raycaster(origin,target.clone().sub(origin).normalize()),target)
 }
 for(const dress of ['sailor','classic','gym','underwear']){
  s.outfit=dress
  commit()
  assert(!wall.wounds.visible&&!wall.cutaway.visible&&!wall.display.visible)
  commit(track(0,.37))
  assert(!wall.wounds.visible,'surface should still occlude deep structures')
  const medium=track(0,.65)
  commit(medium)
  assert(touchesWall(medium)&&wall.wounds.visible&&sample(medium)>.08,'medium preset '+dress)
  assert(support(medium).id?.startsWith('wall-'),'narrow slit skipped the wall '+dress)
  const surfaceDepth=sample(medium)
  medium.spread=.85
  commit(medium)
  assert(sample(medium)>.08&&blocked(medium),'medium opening should preserve wall '+dress)
  const partial=support(medium)
  assert(partial.id?.startsWith('wall-'),'spread should preserve wall '+dress)
  const mid=track(0,.79)
  commit(mid)
  assert(wall.wounds.visible&&wall.field.samples>0,'missing middle layers on '+dress)
  const shallow=sample(mid)
  assert(shallow>surfaceDepth&&shallow<.59,'mid depth '+shallow)
  assert(blocked(mid),'occluded tissue selected through '+dress)
  assert(!blocked(mid,0,true),'back-side contact occluded by foreground')
  assert(wall.lining?.visible&&wall.lining.geometry.drawRange.count>0)
  assert(wall.lining.geometry.attributes.normal.array.every(Number.isFinite))
  assert(!organs.contacts(mid).length)
  const long=track(0,1)
  commit(long)
  const line=wall.field.samples
  assert(wall.wounds.visible&&line>0&&sample(long)>shallow)
  assert(wall.wounds.children.every((o,i)=>o.visible&&o.geometry===wall.layers[i].geometry&&
      o.material.stencilWrite&&o.material.stencilFunc===THREE.EqualStencilFunc))
  long.spread=.95
  commit(long)
  const wide=wall.field.samples
  const deep=sample(long)
  assert(wide>1.5*line&&deep>.9,'opening width or depth '+[line,wide,deep])
  const through=support(long)
  assert(through.id==='ribs'&&through.depth>partial.depth+5,'through opening retained wall '+dress)
  assert(!blocked(long),'occluded centre on '+dress)
  const soft=()=>organs.parts.filter(o=>!organBone(o.index)&&o.mesh.visible)
  const seen=soft().length
  assert(seen>0)
  function show(value){
   s.sectionOrgans=value
   a.render(1841);a.scene.updateMatrixWorld(true)
  }
  show(false)
  assert(!soft().length&&wall.wounds.visible&&organs.linings.some(m=>m.visible))
  assert.deepEqual(support(long),through,'visibility switch changed the collision surface')
  organs.update(1842,0,{cage:1},true)
  assert(soft().length>0,'independent inspection hidden')
  show(false);assert(!soft().length)
  show(true);assert.equal(soft().length,seen)
  assert(!blocked(long,8)&&!blocked(long,-8),'narrow central view on '+dress)
  assert(blocked(long,40)&&blocked(long,-40),'side wall not intersected on '+dress)
  const before=wall.field.revision
  a.render(1960)
  assert.equal(wall.field.revision,before,'idle field unexpectedly rebuilt')
  assert(!blocked(long,0,true))
  assert.equal(organs.linings.filter(m=>m.visible).length,1)
  const cover=organs.linings[0]
  const sideRay=new THREE.Raycaster(new THREE.Vector3(0,0,55),new THREE.Vector3(0,0,-1))
  for(const dir of [-1,1]){
   // A fitted panel can narrow the lining at the ribs. Test close
   // to its real edge on each side and require ample lateral coverage.
   const grid=cover.geometry.attributes.position
   let extent=0
   for(let j=0;j<grid.count;j++)if(Math.abs(grid.getY(j)-150)<3)extent=Math.max(extent,dir*grid.getX(j))
   assert(extent>32,dress+' lining too narrow')
   sideRay.ray.origin.copy(cover.localToWorld(new THREE.Vector3((extent-1.3)*dir,150,55)))
   const intersections=[]
   THREE.Mesh.prototype.raycast.call(cover,sideRay,intersections)
   assert(intersections.length,'side background visible on '+dress)
  }
  // Reduced detail keeps the silhouettes and uses the study palette.
  s.detail=false;commit(long)
  assert(wall.wounds.visible&&wall.lining.visible)
  assert(wall.wounds.children.every(m=>!m.material.userData.wallDetail.value))
  assert(!wall.lining.material.userData.wallDetail.value)
  s.detail=true
  const copy=JSON.parse(JSON.stringify(long))
  commit(copy)
  assert.equal(wall.field.samples,wide)
  const right=track(4,1,-1)
  commit(right,long)
  assert(wall.wounds.visible&&sample(right)>.4&&sample(long)>.8)
  commit(right)
  assert.equal(sample(long),0)
  for(const i of [4,6,7]){
   const m=track(i,1,-1)
   commit(m)
   assert(wall.wounds.visible&&wall.field.samples>0&&sample(m)>.42,'missing tool '+i)
  }
  const back=track(4,1,-1)
  back.trace[0][2]=-20;back.back=true
  commit(back)
  assert(!wall.wounds.visible,'posterior path projected to front')
  commit()
  assert(!wall.wounds.visible&&!wall.lining.visible&&!organs.group.visible)
  console.log('OK',dress,'wall contacts, narrow / wide samples',line,wide,
    'mid / deep',shallow.toFixed(2),deep.toFixed(2))
 }

 s.outfit='gym';commit()
 const initial=track(0,1)
 initial.spread=.84
 const split={...trunkSite({region:3,y:155}),p:3,cut:true,i:7}
 s.marks=[initial,split];markRevision++;rebuildRig()
 const carrier=trunk.parts[0]
 Object.assign(trunk.upper,{x:-19,y:-26,z:5})
 Object.assign(carrier,{x:19,y:8,z:54})
 carrier.frame.q.setFromAxisAngle(new THREE.Vector3(0,1,0),.56);refreshFrame(carrier)
 commit(initial,split)
 const portals=()=>organs.cavities.visible.filter(v=>v.portal?.visible)
 const old=portals().length
 assert(old>0)
 s.sectionOrgans=false;a.render(1845)
 assert(!portals().length&&!organs.cavities.visible.some(v=>v.mesh.visible))
 assert(!organs.parts.some(o=>!organBone(o.index)&&o.mesh.visible))
 s.sectionOrgans=true;a.render(1846);a.scene.updateMatrixWorld(true)
 assert.equal(portals().length,old)
 const parts=organs.linings.filter(m=>m.visible)
 assert.equal(parts.length,2)
 assert.equal(wall.wounds.children.filter(m=>m.visible).length,8)
 for(const [j,part] of parts.entries()){
  const d=trunk.bands[j]
  assert(part.quaternion.angleTo(d.frame.q)<.0001)
  assert(part.geometry.attributes.normal.array.every(Number.isFinite))
  const reference=bodyPoint(new THREE.Vector3(),d,314,d.frame.cy,0)
  const at=new THREE.Vector3(0,d.frame.cy,0).applyMatrix4(part.matrix)
  at.x+=314
  assert(at.distanceTo(reference)<.001,'lining did not follow carrier')
 }
 s.marks=[];markRevision++;rebuildRig();commit()
 assert(!organs.linings.some(m=>m.visible)&&!wall.wounds.visible&&!wall.lining.visible)
 console.log('OK chest backing follows independent rotated bands and clears on repair')
}
