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
 assert(blood.active&&flow.landings>0)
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
 // The same sewn seam closes a long stroke immediately. A longer
 // stroke should still have several ports open well after a point hit.
 const long={...wound,trace:[-25,-12,0,12,25].map(d=>[q.x,q.y+d,q.depthZ,1])}
 s.marks.push(long);blood.record([long],q);advance(8)
 assert.equal(blood.active,1)
 assert(Math.max(...sheet.stains.map(b=>b.pos.y))-Math.min(...sheet.stains.map(b=>b.pos.y))>14)
 advance(248,50)
 assert(blood.active&&active.length&&sheet.stains.some(b=>b.surface))
 long.sutures=[{}];advance(2)
 assert(!blood.active)
 blood.clear()
 // A wet surface can print on contact and while sliding. No prints
 // suspended above the bed, no unbounded build-up while stationary.
 {
  const ink=makeBloodLayer(T,new T.Group(),{read:()=>true},24,{version:0})
  const bedZ=footBed(256,381)
  const row={ok:true,data:{},pos:new V(256,381,bedZ+4),normal:new V(0,0,-1)}
  ink.leave({site:row,pos:row.pos,n:row.normal,mass:.13,v:new V()})
  ink.draw([],50);assert.equal(ink.films,1)
  row.pos.z=bedZ+.12;ink.draw([],50)
  for(let i=0;i<26;i++)ink.draw([],50)
  assert.equal(ink.films,2)
  row.pos.x+=4;row.pos.z=footBed(row.pos.x,row.pos.y)
  ink.draw([],50);assert.equal(ink.films,3)
  assert(ink.stains.at(-1).aspect>1.1)
  const shader={...T.ShaderLib.phong,uniforms:{}}
  ink.mesh.material.onBeforeCompile(shader,{capabilities:{isWebGL2:true}})
  assert(shader.vertexShader.includes('stainHeight')&&shader.fragmentShader.includes('moisture'))
  const {stainHeight,stainBounds,stainBase}=shader.uniforms,map=stainHeight.value.image
  const [u,v,w,h]=stainBounds.value.toArray()
  let delta=0
  for(let y=0;y<map.height;y+=4)for(let x=0;x<map.width;x+=3){
   const a=map.data[y*map.width+x]/12+stainBase.value
   delta=Math.max(delta,Math.abs(a-footBed(u-w+x*2,v-h+y*2)))
  }
  assert(delta<.05)
  ink.mesh.material.dispose()
 }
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
  assert(blood.active<=8&&active.length<=32&&sheet.stains.length<=176&&drops.count<=208)
 }
 // A reversible cut can still spray at both budgets. Discarding it
 // must not evict a single earlier pool or exceed the GPU allocation.
 blood.clear()
 const drop={surface:2,v:new V(),pos:new V(),mass:.13}
 for(let i=0;i<176;i++){
  drop.pos.set(12*(i%16),13*Math.floor(i/16),wardFloorZ)
  sheet.impact(drop)
 }
 const existing=sheet.stains.slice()
 assert.equal(existing.length,176)
 const style={color:'#801423',mu:.54,opacity:100}
 for(let i=0;i<32;i++)flow.emit(site,style,.05,null,true)
 const preview={...style,draft:true}
 for(let i=0;i<40;i++){
  drop.pos.set(302+i*10,0,wardFloorZ)
  sheet.impact({...drop,feed:preview})
  flow.emit(site,preview,.05,null,true)
 }
 assert(active.some(d=>d.feed===preview))
 flow.update(1)
 assert.equal(sheet.films,200)
 assert.equal(drops.count,drops.instanceMatrix.count)
 sheet.finishTrial(false)
 assert.deepEqual(sheet.stains,existing)
 blood.clear()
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
  const landings=flow.landings
  advance(100,50)
  assert(blood.active===2&&flow.landings>landings)
  assert(sheet.stains.some(b=>b.surface))
  blood.clear()
 }
 s.marks=[];markRevision++;rebuildRig()
 for(let j=0;j<5;j++)simulate()
 a.render(t+=80);a.scene.updateMatrixWorld(true)
 // Run the contact controller and the actual tool transform together.
 // Stub just the HUD, audio and the economy side of the final commit.
 {
  Object.assign(globalThis,{say(){},unlocked:()=>true,cooldown:-1,reticle:{style:{}},dragMode:false,
   continuousSound:()=>null,paintHeatTiles:()=>true,drawWounds(){},renderArea:{clientWidth:627},
   apply(x,y,q,list){
    const cut=sawSite(q)
    const marks=cut?[{...cut,p:q.p,region:cut.id,i:7,cut:true}]:list
    s.marks.push(...marks);blood.record(marks,q);s.taps++;markRevision++
    rebuildRig()
   }})
  s.bloodFX=true;s.selected=7;s.taps=0;s.sound=false;advance(1)
  const fx=makeInstrumentFX(T,a.scene,patient,controls.camera)
  const acts=globalThis.actions=createActions()
  const q=hit(296,453)

  acts.hover(q.x,q.y,q);fx.update(t)
  blood.update(t+=48,false,acts.active)
  assert(!blood.flow?.active.length&&!blood.flow?.sheet.films&&!blood.barLoad)
  for(const cancel of [true,false]){
   acts.begin(q.x,q.y,q,{pointerType:'touch'})
   const c=acts.active
   assert(c.cut&&c.phase==='press')
   acts.end(q.x,q.y,()=>q)
   t=c.start
   let n=0
   for(let j=1;j<=31;j++){
    t=c.start+j/32*c.duration
    acts.tick(t)
    blood.update(t,false,acts.active);fx.update(t)
    if(c.bar)n++
   }
   const {sheet,active}=blood.flow
   const bar=fx.rack.getObjectByName('锯条 · 溅痕')
   assert(blood.barLoad>0&&bar.visible&&bar.count>=20)
   assert(!fx.kit.get(7).root.getObjectByName(bar.name))
   assert(n===31&&sheet.stains.length>5&&sheet.stains.every(b=>b.draft))
   assert(sheet.stains.some(b=>b.site)&&sheet.stains.some(b=>!b.site))
   if(cancel){
    acts.begin(q.x,q.y,q);advance(2)
    assert(!blood.moving&&!blood.group.visible&&!sheet.stains.length&&!blood.barLoad)
   }else{
    acts.tick(c.start+c.duration+2)
    for(let j=0;j<4;j++)simulate()
    a.render(t+=80);a.scene.updateMatrixWorld(true)
    advance(2)
    assert(sheet.stains.every(b=>!b.draft))
    assert(blood.active===2&&blood.barLoad>0)
    advance(240,50)
    assert(blood.active===2)
    const wash=blood.clear()
    assert.equal(blood.barLoad,0)
    blood.restore(wash);assert(blood.barLoad>0)
    blood.clear()
   }
  }
 }
 console.log('OK opt-in, duration, transfer, drying, cleanup/undo, bounded work, saw commit/cancel and 2 moving cut faces')
}
