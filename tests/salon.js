// Test live geometry, picking, contact and the save schema independently
// of the comparison thumbnails. Run with node tests/continuity.cjs --salon.
{
 const {hair,precision:pin,skull,dyes,locks}=a.patient
 const extra=hair.extra,V=THREE.Vector3,ray=new THREE.Raycaster()
 const component=([f,r,l,b])=>salonLook({hair:[f,r,l,b].map(cut=>({cut}))})
 const profile=salonLook({hair:[{cut:'bad',length:999,dye:'url(#bad)'},null],eyes:[{shape:'star',size:5},false]})
 assert.equal(profile.hair[0].length,135);assert.equal(profile.hair[0].cut,'scan')
 assert.equal(profile.hair[0].dye,'');assert.equal(profile.eyes[0].size,50)
 assert.deepEqual(salonLook(profile),profile)
 let t=1700
 const frame=(gap=17)=>{a.render(t+=gap);a.scene.updateMatrixWorld(true)}
 s.motion=false;s.outfit='sailor';readSalon()
 frame()
 const original=position.array.slice(),skin=[]
 for(let j=0;j<locks.field.length;j++)if(locks.field[j]>0)skin.push(j)
 const styles=[
  ['air','veil','hime','straight'],['curtain','wisp','plait','weave'],['sweep','curl','curl','twins'],
  ['line','hime','veil','crop'],['petal','plait','wisp','wave'],['off','off','off','chignon'],
  ['air','scan','scan','pony']
 ]
 let peak=0,steps=0
 for(const [j,row] of styles.entries()){
  s.visage=component(row);frame(975)
  const {sculpt,motion,mesh}=extra
  assert(mesh.visible&&sculpt.stats.vertices>17000)
  assert(sculpt.stats.main>=21)
  assert(sculpt.geometry.attributes.position.array.every(Number.isFinite))
  assert(sculpt.geometry.attributes.normal.array.every(Number.isFinite))
  const top=mesh.geometry.boundingSphere
  assert(top.radius<280)
  const M=skull.matrix.elements
  for(let n=0;n<95;n++)motion.solve(t+=1000/60,M)
  for(const g of sculpt.guides){
   let arc=0
   for(let k=1;k<g.nodes.length;k++){
    const o=g.nodes[k]
    const stretch=o.p.distanceTo(g.nodes[k-1].p)
    peak=Math.max(peak,stretch/o.d)
    arc+=stretch
    steps++
    assert(o.p.clone().applyMatrix4(skull.matrix).z>=o.support-.65)
   }
   assert(arc<g.arc*1.05)
  }
 }
 assert(peak<1.15)
 const current=component(['curtain','curl','veil','wave'])
 s.visage=current;frame(975)
 const {sculpt,motion,mesh}=extra,g=sculpt.guides.find(g=>g.zone===2&&g.ordinal===1)
 const M=skull.matrix.elements
 const tip=g.nodes.at(-1),root=g.nodes[0]
 const from=tip.p.clone().applyMatrix4(mesh.matrixWorld)
 ray.set(from.clone().add(new V(0,0,140)),new V(0,0,-1))
 const hits=ray.intersectObject(mesh,false)
 assert(hits.length)
 const q=mesh.userData.pick(hits[0]),op=pin.find(q)
 assert.equal(op.zone,'hair')
 const at=sculpt.guides[q.tuft.id].nodes.at(-1)
 const p0=at.p.clone()
 pin.begin(op,q)
 for(let i=0;i<8;i++){
  pin.restore();pin.move(new V(104,-23,36),.22)
  frame()
 }
 assert(at.p.distanceTo(p0)>4,'moving the picked lock')
 assert(root.p.distanceTo(root.r)<1e-6)
 pin.release(false);frame()
 const mark={...surfaceLayer(q),trace:[[q.x,q.y,q.depthZ]],i:0}
 assert.equal(mark.tuft.id,q.tuft.id)
 // Test the cut on the separate hair batch. Don't feed a mock cut to
 // unrelated patient, accounting and clinical systems.
 s.marks.push(mark);markRevision++;extra.pose(t+=20,M,false)
 const trimmed=extra.sculpt.guides[q.tuft.id]
 assert.equal(trimmed.snip,q.tuft.u)
 const shorter=ray.intersectObject(mesh,false)
 for(const h of shorter){
  const b=mesh.userData.pick(h).tuft
  if(b.id===q.tuft.id)assert(b.u<q.tuft.u+.06)
 }
 s.marks.pop();markRevision++;extra.pose(t+=17,M,false)
 assert.equal(trimmed.snip,2)
 // Recolouring or changing a pupil leaves the mesh and gravity state intact.
 s.visage=salonLook(current)
 s.visage.hair[2].dye='#2587cc'
 s.visage.eyes[1].shape='star';s.visage.eyes[0].tint='#a74846'
 frame()
 assert.equal(extra.mesh,mesh);assert.equal(extra.motion,motion)
 assert.equal(dyes.iris.irisSpec.value[1].x,5)
 assert.equal(dyes.iris.irisSpec.value[0].x,0)
 assert.equal(dyes.fibre.dyeRoot.value[2].w,1)
 assert.equal(dyes.fibre.dyeRoot.value[1].w,0)
 const mat=new THREE.Matrix4().makeRotationX(-Math.PI*.5).setPosition(314,75,160)
 const start=tip.p.clone()
 for(let i=0;i<41;i++)motion.solve(t+=1000/60,mat.elements)
 const settle=tip.p.distanceTo(start)
 assert(settle>2)
 assert(root.p.distanceTo(root.r)<1e-6)
 s.visage=component(['off','off','off','off']);frame(812)
 assert(!hair.visible&&!extra.mesh)
 s.visage=salonLook();frame(400)
 assert(hair.visible&&!extra.mesh)
 let diff=0
 for(const i of skin)for(let k=0;k<3;k++)diff=Math.max(diff,Math.abs(position.array[i*3+k]-original[i*3+k]))
 assert(diff<.04,'failed to restore native hair '+diff)
 console.log('OK hair layers',steps,'segments, max stretch',peak.toFixed(3),'released motion',settle.toFixed(1),'native error',diff.toFixed(3))
}
