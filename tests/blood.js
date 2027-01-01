// node tests/continuity.cjs --blood
// Use actual animated material anchors, solution transport and eraser history.
{
 const T=THREE,V=T.Vector3,{model,patient,loose,ward,controls}=a
 avatar=a
 Object.assign(globalThis,{save(){},log(){}})
 Object.assign(s,{motion:true,detail:true,bloodFX:false,marks:[],footwear:barePair(),roomHidden:{}})
 for(let i=0;i<65;i++)simulate()
 let t=1800
 a.render(t);a.scene.updateMatrixWorld(true)
 const touch=makeTouchPoints(T,model,patient,loose,ward)
 const blood=makeBloodFX(T,model,patient,touch)
 const erase=makeEraser(T,patient.ink,{pins:[]},controls)
 a.workshop={blood,eraser:erase}
 a.field={live:new Map(),threads:new Map()}
 erase.set({layer:'all',size:15})
 function advance(steps,ms=1000/60){
  for(let i=0;i<steps;i++)blood.update(t+=ms,false)
 }
 function hit(x,y){
  const ray=new T.Raycaster(new V(x,-y,145),new V(0,0,-1)),hits=[]
  patient.mesh.raycast(ray,hits)
  assert(hits.length)
  return {...patient.mesh.userData.pick(hits[0]),world:hits[0].point}
 }
 const q=hit(296,453),sample=[q.x,q.y,q.depthZ,1]
 const wound={i:0,x:q.x,y:q.y,p:q.p,region:q.region,trace:[sample],spatial:true}
 s.marks.push({...wound});advance(2)
 assert(!blood.flow&&!blood.moving&&!blood.group.visible)
 s.bloodFX=true;advance(1)
 // Existing save, hair, shallow fabric, bruise, burn, electric and closed wounds.
 s.marks.push({...wound,hair:true},{...wound,cloth:true,trace:[[...sample.slice(0,3),.32]]},
  {...wound,i:2},{...wound,i:5},{...wound,i:3},{...wound,sutures:[{}]})
 advance(6);assert(!blood.flow&&!blood.moving)
 const start={...wound}
 s.marks.push(start)
 blood.record([start],q);advance(1)
 const flow=blood.flow,{sheet,active,drops}=flow
 assert(blood.group.visible&&blood.active===1&&drops.count>=3)
 assert(active.some(d=>d.site)&&active.some(d=>!d.site))
 assert(sheet.stains.length>0&&sheet.stains[0].pos.distanceTo(touch.contact(q).pos)<3)
 const cpu=process.threadCpuUsage?.bind(process)??process.cpuUsage.bind(process)
 const clock=()=>{const c=cpu();return (c.user+c.system)*.001}
 const begin=clock()
 advance(225)
 console.log('Transport CPU',((clock()-begin)/225).toFixed(3),'ms/frame, landings',flow.landings,'stains',sheet.stains.length)
 assert(!blood.active&&flow.landings>0)
 advance(170,48)
 assert(!active.length&&!blood.moving&&sheet.stains.length&&blood.group.visible)
 assert(sheet.stains.some(p=>p.site))
 assert(Number.isFinite(drops.instanceMatrix.array.reduce((a,b)=>a+b,0)))
 assert(drops.geometry.attributes.film.array.every(Number.isFinite))
 const before=sheet.stains.length
 assert(erase.clearBlood().includes('血污'))
 advance(3);assert(!blood.group.visible&&!sheet.stains.length)
 assert(erase.undo());advance(1)
 assert.equal(sheet.stains.length,before)
 assert(!blood.active&&blood.group.visible)
 assert(erase.clearAll().includes('血污'));advance(1);assert(!blood.group.visible)
 assert(erase.undo());advance(1);assert(blood.group.visible)
 const site=touch.contact(q)
 blood.rinse(site,22);advance(1)
 assert(sheet.stains.length<before)
 assert.equal(s.marks.at(-1),start)
 // No explicit pointer hint: bind projection must still acquire the chart.
 const next={...wound,i:6}
 s.marks.push(next);advance(1)
 assert.equal(blood.active,1)
 next.sutures=[{}];advance(1)
 assert.equal(blood.active,0)
 blood.clear();advance(1)
 // Simulate a falling bead outside the body on both supports.
 for(const bed of [true,false]){
  s.roomHidden.bed=!bed
  const d=flow.emit(site,{color:'#9e172a',mu:.6,opacity:100},.12,null,true)
  d.pos.set(238,467,45);d.v.set(.1,.2,-2)
  advance(38)
  assert.equal(d.surface,bed?1:2)
  assert(Math.abs(d.pos.z-(bed?footBed(d.pos.x,d.pos.y):wardFloorZ))<.1)
  assert(sheet.stains.some(b=>b.surface===d.surface))
  const wet=drops.geometry.attributes.film.getX(0)
  advance(500,60)
  assert(!active.length&&sheet.stains.length&&drops.geometry.attributes.film.getX(0)<wet)
  const version=drops.instanceMatrix.version
  advance(5)
  assert.equal(drops.instanceMatrix.version,version,'dry support re-uploaded')
  const pool=sheet.stains[0],size=pool.size,total=sheet.stains.length
  sheet.impact({pos:pool.pos.clone(),v:new V(),surface:pool.surface,mass:.04})
  advance(1)
  assert.equal(sheet.stains.length,total)
  assert(pool.size>size&&pool.spread===1380&&pool.age<20,'pool failed to re-wet')
  assert(drops.geometry.attributes.film.getX(0)>0)
  if(bed){
   s.roomHidden.bed=true;advance(1)
   assert(!sheet.stains.some(b=>b.surface===1),'floating bed stain')
  }
  blood.clear()
 }
 s.roomHidden.bed=false
 // Rotate an actual triangle in its tangent plane. The stain must
 // rotate with the fabric/skin even though the normal didn't move.
 const pos=patient.mesh.geometry.attributes.position,uv=site.anchor.slice(0,3)
 const basis=new V(1,0,0).projectOnPlane(site.normal).normalize()
 sheet.leave({site,pos:site.pos,n:site.normal,mass:.16,v:basis.clone()})
 advance(405,60)
 const stain=sheet.stains[0],angle=.9,offset=new V(.11,.12,.03)
 const rotation=new T.Quaternion().setFromAxisAngle(site.normal,angle)
 const center=site.pos.clone(),original=uv.map(i=>new V().fromBufferAttribute(pos,i))
 for(const [j,i] of uv.entries()){
  const v=original[j].clone().sub(center).applyQuaternion(rotation).add(center).add(offset)
  pos.setXYZ(i,v.x,v.y,v.z)
 }
 pos.needsUpdate=true;advance(1)
 assert(stain.pos.distanceTo(center.add(offset))<.001)
 assert(stain.dir.dot(basis.applyQuaternion(rotation))>.999)
 for(const [j,i] of uv.entries())pos.setXYZ(i,...original[j].toArray())
 pos.needsUpdate=true
 const stale=blood.clear()
 const room=s.locations?.active
 s.locations={...s.locations,active:'white'};advance(1)
 blood.restore(stale);advance(1)
 assert(!sheet.stains.length&&!blood.moving,'old room resurrected during undo')
 s.locations.active=room;advance(1)
 s.motion=false
 s.marks.push({...wound});advance(1)
 assert(active.length===1&&active[0].site,'particles disabled')
 blood.clear();s.motion=true
 for(let j=0;j<60;j++){
  s.marks.push({...wound,i:6})
  advance(1)
  assert(blood.active<=6&&active.length<=28&&sheet.stains.length<=128&&drops.count<=160)
 }
 const snap=JSON.stringify(s.marks)
 s.detail=false;advance(1)
 assert(!blood.moving&&!blood.group.visible&&!sheet.stains.length)
 s.detail=true;advance(2)
 assert(!blood.moving&&!blood.group.visible)
 assert.equal(JSON.stringify(s.marks),snap)
 s.marks.push({...wound});advance(1)
 blood.update(t+=100,true);assert(!blood.group.visible)
 blood.update(t+=10000,false);assert(blood.group.visible)
 s.bloodFX=false;advance(1);assert(!blood.group.visible&&!blood.moving)
 s.bloodFX=true;advance(1)
 for(const row of [{id:1,p:1,...cutSite(1,172)},{id:5,p:5,...cutSite(5,443)},
  {id:0,p:0,neck:true,y:neckLine,x:314},{...trunkSite({y:194,region:3}),p:4}]){
  s.marks=[{...row,i:7,cut:true}];markRevision++;rebuildRig()
  for(let j=0;j<4;j++)simulate()
  a.render(t+=66);a.scene.updateMatrixWorld(true)
  advance(2)
  assert.equal(blood.active,2)
  for(const free of [true,false])assert(sheet.stains.some(b=>b.site?.data.cap?.free===free))
  blood.clear()
 }
 console.log('OK opt-in, committed contact, drying, cleaning and undo, bed/ground, bounded work, no replay')
}
