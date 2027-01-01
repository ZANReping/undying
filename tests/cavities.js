{
 const {sections,organs}=a.patient
 const V=THREE.Vector3,steps=n=>{while(n--)simulate();a.render(1250);a.scene.updateMatrixWorld(true)}
 const move=(p,x,y,height)=>{
  grab={n:p,c:spine,x,y,height,startX:p.x,startY:p.y,spatial:true,zero:p.z}
  steps(48);grab=null
 }
 s.detail=true;s.motion=true;s.loose={};s.outfit='gym'
 for(const dress of ['gym','classic','sailor','sailor-gym','gym-sailor']){
  s.outfit=dress
  s.marks=[];rebuildRig()
  s.marks=[[272,125],[355,126],[291,272],[340,277]].map(([x,y])=>{
   const site=sawSite({region:3,p:y<160?3:4,x,y})
   assert(site?.joint)
   return {...site,p:site.id,i:7,cut:true}
  })
  rebuildRig();steps(12)
  assert.equal(sections.stats.boundaries,0)
  for(const id of ids)for(const free of [false,true])
   assert(sections.pieces.some(p=>p.side.id===id&&p.side.free===free&&p.r>4))
 }
 console.log('OK shoulder and hip planes on 5 outfit combinations')
 for(const id of ids)delete rig[id]
 s.marks=[157,194,223].map(y=>({...trunkSite({y,region:3}),p:4,i:7,cut:true}))
 markRevision++;rebuildRig();steps(12)
 const [one,two,last]=trunk.parts
 const visible=()=>organs.cavities.visible.filter(p=>p.mesh.visible)
 assert(visible().length>10)
 assert(visible().some(p=>p.index===0)&&visible().some(p=>p.index===15))
 move(trunk.upper,-71,21,57)
 assert(trunk.upper.z>51&&trunk.upper.x< -65)
 steps(52)
 assert.equal(trunk.upper.z,0);assert(trunk.upper.x< -65)
 move(one,82,43,63);assert(one.z>60)
 steps(60)
 // This band has no pelvis. Its narrower back puts the origin below
 // zero when its own contour is resting directly on the mattress.
 assert(Math.abs(one.z-carrierBounds(one))<.25&&Math.abs(one.vz)<.03,'suspended middle band')
 assert(one.z>mattressZ&&one.x>81&&one.y>40)
 move(two,-187,38,52);assert(two.x< -180&&two.z>48)
 steps(12);assert(two.z<25)
 steps(90);assert(two.z< -160&&two.z>=wardFloorZ)
 assert.equal(last.z,0)
 const F=g.index.array,P=position.array
 for(let j=0;j<g.drawRange.count;j++){
  const u=F[j]*3,v=F[j%3===2?j-2:j+1]*3
  assert(Math.hypot(P[u]-P[v],P[u+1]-P[v+1],P[u+2]-P[v+2])<42,'stretched edge '+[u,v])
 }
 console.log('OK gravity at mattress and floor, independent upper and middle carriers')
 const hit=visible().find(p=>p.index===1&&p.slice.lo===100)
 const mesh=hit.mesh
 const q={organ:hit,world:mesh.localToWorld(new V())}
 const site=organSawPlan(THREE,q)
 s.bloodFX=true
 const blood=makeBloodFX(THREE,a.model,a.patient,makeTouchPoints(THREE,a.model,a.patient,a.loose,a.ward))
 assert(site&&a.loose.splitOrgan(q,site))
 blood.splitPieces(site)
 steps(4)
 let time=5000
 for(let i=0;i<10;i++)blood.update(time+=45)
 assert.equal(site.pieces.length,2)
 assert.equal(blood.active,2)
 const keys=new Set(blood.flow.sheet.stains.flatMap(b=>b.site?.data.loose?[b.site.data.loose]:[]))
 assert.equal(keys.size,2)
 assert(!mesh.visible)
 assert.equal(Object.keys(s.loose).length,2)
 const child=[...a.loose.pieces.values()].find(p=>p.mesh.visible)
 const q2={loose:child,world:child.mesh.localToWorld(new V())}
 const plan2=organSawPlan(THREE,q2)
 assert(a.loose.splitOrgan(q2,plan2))
 blood.splitPieces(plan2)
 for(let i=0;i<15;i++)blood.update(time+=60)
 assert.equal(blood.active,3)
 const removed=plan2.pieces[0].key
 s.loose[removed].gone=true;blood.update(time+=50)
 assert.equal(blood.active,2)
 assert(!blood.flow.sheet.stains.some(b=>b.site?.data.loose===removed))
 delete s.loose[removed].gone
 s.bloodFX=false;blood.update(time+=50)
 console.log('OK active flows followed both cut faces, re-slicing and removal')
 steps(12)
 assert.equal(Object.keys(s.loose).length,3)
 s.loose=JSON.parse(JSON.stringify(s.loose));a.loose.hydrate()
 steps(12)
 for(const key of Object.keys(s.loose)){
  const obj=a.loose.pieces.get(key)
  assert(obj.mesh.visible)
  const g=obj.mesh.geometry
  assert(g.attributes.position.array.every(Number.isFinite))
  assert(g.index.array.every(i=>i<g.attributes.position.count))
 }
 assert(position.array.every(Number.isFinite))
 s.detail=false;steps(1);assert.equal(visible().length,0)
 s.detail=true;s.loose={};s.marks=[];markRevision++;resetCarrier();rebuildRig();steps(5)
 assert(!visible().length&&!trunk.parts.length)
 console.log('OK two organ cuts, independent objects, hydration, detail setting, recovery')
}
