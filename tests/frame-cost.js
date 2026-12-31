// Fixed trajectories, one full contact step and one pose per sample.
// node tests/continuity.cjs --frame-cost  (CASE=... FRAMES=... TRACE=...)
// Set STEP_MS for the display clock, including expression, cadence and
// catch-up. Leave it unset for exactly one fixed step per sample.
// WebGL is stubbed. No machine-specific timing threshold is asserted.
{
 const scenario=process.env.CASE||'stack'
 const frames=Number(process.env.FRAMES||180),trace=process.env.TRACE
 const cpu=process.threadCpuUsage?.bind(process)||process.cpuUsage.bind(process)
 const now=()=>{const c=cpu();return (c.user+c.system)*.001}
 assert(Number.isInteger(frames)&&frames>=24&&frames<=5000)
 const checksum=b=>require('node:crypto').createHash('sha256').update(b).digest('hex').slice(0,16)
 let t=1500
 Object.assign(s,{outfit:process.env.LOOK||'sailor',pain:0,motion:true})
 if(scenario==='flexcut')Object.assign(s,{detail:true,sectionOrgans:true,physicsSleep:false,loose:{},
  marks:[{...trunkSite({region:3,y:199}),p:4,i:7,cut:true}]})
 markRevision++;rebuildRig()
 const d=trunk.upper,V=THREE.Vector3,props=a.ward.props
 const settle=n=>{while(n-->0)simulate();a.render(t+=17)}
 function move(id,x,y,raise){
  const c=rig[id].parts.at(-1),edge=c.edges.at(-1),n=edge.a
  grab={c,edge,n,x,y,raise,k:0,roll:0,startX:n.x,startY:n.y}
 }
 let drag,pinch
 if(scenario==='stack'||scenario==='sleeves'||scenario==='split'||scenario==='ties'||scenario==='pinch'){
  settle(32)
  move(1,312,180,38);settle(54);grab=null;settle(92)
  move(2,276,168,55);settle(54);grab=null;settle(92)
  assert(nodeHeight(2,rig[2].main.nodes[2])>20)
  if(scenario==='split'){
   s.marks=[1,2].map(id=>({p:id,cut:true,i:7,...sawSite({p:id,region:id,x:314+42*side(id),y:123})}))
   markRevision++;rebuildRig();settle(8)
   assert(rig[1].parts[1].free&&rig[2].parts[1].free)
  }
  if(scenario==='ties'||scenario==='pinch'){
   // Two elastic loops crossing the folded arms, a third across the
   // lower legs and three surface films that can meet a second object.
   Object.assign(s,{bonds:[],loose:{}})
   const touch=makeTouchPoints(THREE,a.model,a.patient,a.loose,a.ward)
   if(scenario==='pinch'){
    const tip=touch.closest(new V(334,258,20),36,r=>r===3||r===4,true)
    const pr=a.patient.precision,op=pr.find(tip)
    assert.equal(op.zone,'cloth')
    const active=pr.begin(op,tip),offset=new V()
    assert(active.patch)
    pinch=i=>pr.move(offset.set(10*Math.sin(i*.10),4*Math.cos(i*.15),7+4*Math.cos(i*.16)),.42*Math.sin(i*.071))
   }
   const links=makeBonds(THREE,a.model,a.patient,a.loose,props,touch)
   const put=(type,id,y)=>{
    const x=bindX(id,y)
    const q=touch.closest(new V(x,y,15),41,r=>r===id,true)
    assert(q?.anchor,'missing surface for elastic constraint')
    links.put(type,q,{strength:70,color:'#904a2c'})
   }
   for(const y of [217,247])for(const id of [1,2])put(13,id,y)
   for(const id of [5,6])put(13,id,473)
   for(const [id,y] of [[5,446],[6,422],[1,186]])put(14,id,y)
   a.render(t+=17)
   assert(links.pins.filter(row=>row.tie&&row.active).length===3)
   assert(links.pins.filter(row=>!row.tie&&row.mesh.visible).length===3)
  }
  // The same forearm charts feed visual skinning and surface contacts.
  // Switch back and forth while the hands and forearms are under load.
  const tops=['storm','ribbon','tee','storm','tunic','ribbon']
  const half=frames>>1
  move(5,350,476,45)
  drag=i=>{
   if(scenario==='sleeves'&&i>=0&&i%10===0){
    s.outfit=layerKey(tops[(i/10)%tops.length],'gym','none','none')
    markRevision++
   }
   if(i===half)move(1,312,180,26)
   if(i<half){
    grab.x=359+32*Math.sin(.117*i);grab.y=473+20*Math.cos(.087*i);grab.raise=29+24*Math.cos(.14*i)
   }else{
    const j=i-half
    grab.x=300+42*Math.sin(.106*j);grab.y=180+33*Math.sin(.063*j);grab.raise=18+13*Math.cos(.17*j)
   }
   grab.roll=.35*Math.sin(.111*i)
   if(pinch)pinch(i)
  }
 }else if(scenario==='panels'){
  // Check split panels and their seams through a change of outfit,
  // a second cut on the same controller and a complete repair.
  Object.assign(s,{loose:{},detail:true,sectionOrgans:true})
  const piece=(id,y)=>({p:id,id,i:7,cut:true,...cutSite(id,y)})
  s.marks=[{...trunkSite({region:3,y:199}),p:4,i:7,cut:true},
   piece(1,137.5),piece(5,292.5),piece(6,333.4)]
  markRevision++;rebuildRig();settle(12)
  assert(rig[1].parts[1].free&&rig[5].parts[1].free&&trunk.parts.length)
  move(1,320,121,35)
  const original=s.outfit
  drag=i=>{
   if(i===0||i===(frames>>2)||i===(frames>>1)||i===Math.floor(.75*frames)){
    grab=null
    if(i===0)s.marks.push(piece(1,164.2))
    else if(i===(frames>>2))s.outfit=layerKey('tee','denim','none','none')
    else if(i===(frames>>1))s.outfit=original
    else s.marks=[]
    markRevision++;rebuildRig()
    move(1,320,121,35)
   }
   grab.x=315+31*Math.sin(i*.146);grab.y=124+37*Math.cos(i*.094)
   grab.raise=30+11*Math.cos(i*.132);grab.roll=.37*Math.sin(i*.109)
  }
 }else if(scenario==='flexcut'){
  // Two mobile chains, two torso bands. Re-grip while lifted and
  // turn across the body's long axis, including two free releases.
  settle(10)
  move(1,314,61,90);settle(35);grab=null;settle(12)
  move(2,314,163,70);settle(35);grab=null;settle(24)
  for(const id of [1,2])s.marks.push({p:id,cut:true,i:7,...sawSite({p:id,region:id,x:314+42*side(id),y:123})})
  markRevision++;rebuildRig();settle(12)
  assert(trunk.bands.length===2&&rig[1].parts.at(-1).free&&rig[2].parts.at(-1).free)
  const pick=()=>{
   const axialY=192,p=bodyPoint(new V(),d,314,axialY,0)
   grab={n:d,c:spine,spatial:true,x:d.x,y:d.y,startX:d.x,startY:d.y,zero:d.z,roll:0,
    height:97,axialY,world:new V(p.x,-p.y,p.z)}
   startBodyTurn(grab,new THREE.PerspectiveCamera())
  }
  pick()
  drag=i=>{
   if(i===31||i===82)grab=null
   if(i===53)pick()
   if(grab){
    grab.x=106*Math.sin(i*.069);grab.y=41*Math.cos(i*.12);grab.height=92+50*Math.sin(i*.052)
    turnBodyGrip(grab,.068,'across')
   }
  }
 }else if(scenario==='crown'){
  // Move each palm over the fringe, alternate pressure, then let the
  // fingers rest on the moving surface and test re-grip from both sides.
  settle(24)
  move(1,310,76,86);settle(45)
  const half=frames>>1
  drag=i=>{
   if(i===half)move(2,326,82,78)
   const j=i<half?i:i-half,dir=i<half?1:-1
   if(i>=0&&j===Math.floor(half*.75))grab=null
   if(grab){
    // Horizontal dragging also lifts the wrist. A fixed high target
    // can clear the whole crown without a single measured contact.
    const h=headPose()
    grab.x=h.x+dir*(25*Math.sin(j*.147)-3)
    grab.y=h.y+6+19*Math.cos(j*.087)
    grab.raise=18+13*Math.sin(j*.137)
    grab.roll=.56*Math.sin(j*.091)
   }
   gaze.x=.65*Math.sin(.064*i);gaze.y=.53*Math.cos(.075*i)
  }
 }else if(scenario==='crossing'){
  // Roll the contact from the inner edge onto the face of the thigh,
  // then lift it clear. Exercise both the sleeve of original triangles
  // and the fitted rows in the accelerated and plain paths.
  settle(30)
  const c=rig[6].main,edge=c.edges[0],n=edge.b
  grab={c,edge,n,k:1,x:n.x,y:n.y,startX:n.x,startY:n.y,spatial:true,
   height:n.lift||0,zero:n.lift||0,raise:0,roll:0}
  trackGrip(grab)
  drag=i=>{
   const t=(i+30)*2*Math.PI/(frames+30)
   grab.x=grab.startX-18+55*Math.cos(t)
   grab.y=grab.startY-12*(1-Math.cos(t))
   grab.height=grab.zero+21*(1-Math.cos(t-.5))
  }
 }else if(scenario==='lift'){
  settle(18)
  const p=bodyPoint(new V(),d,314,253,0)
  grab={n:d,c:spine,spatial:true,x:d.x,y:d.y,startX:d.x,startY:d.y,zero:d.z,roll:0,height:179,world:new V(p.x,-p.y,p.z)}
  drag=i=>{
   grab.x=88*Math.sin(i*.054);grab.y=65*Math.cos(i*.043);grab.height=179+48*Math.sin(i*.07)
  }
 }else if(scenario==='wrist'||scenario==='floor'||scenario==='vial'||scenario==='idle'){
  settle(24)
  d.frame.released=true;d.x=scenario==='wrist'?37:335;d.y=66;d.z=12
  refreshFrame(d)
  if(scenario==='wrist'||scenario==='floor'){
   settle(104)
   // Cover the flat bed chart and the reprojected floor chart separately.
   assert(scenario==='floor'?d.z< -120:Math.abs(d.z)<1,'unexpected carrier support')
   const c=rig[1].main,edge=c.edges[1],n=edge.b
   grab={c,edge,n,x:n.x,y:n.y,raise:35,k:.95,roll:0,startX:n.x,startY:n.y}
   drag=i=>{
    grab.x=grab.startX+69*Math.sin(i*.097);grab.y=grab.startY+74*Math.cos(i*.07);grab.raise=39+30*Math.sin(i*.156)
   }
  }else{
   for(let i=0;i<80;i++){simulate();simulate();a.render(t+=1000/30)}
   assert(d.z< -120)
   const vial=props.items.get('vial0'),p=vial.pos.clone()
   if(scenario==='vial')props.begin(vial,p)
   drag=i=>{
    if(scenario==='vial')props.move(p.x+54*Math.sin(i*.09),p.y+55*Math.cos(i*.063),p.z+56+23*Math.sin(i*.16))
    gaze.x=Math.sin((i+1)*.05)
   }
  }
 }else throw Error('Unknown CASE '+scenario)
 const steps=[],meshes=[],times=[],rows=[]
 const display=Number(process.env.STEP_MS||0)
 if(process.env.WEB_MS)simulation.webBudget=Number(process.env.WEB_MS)
 if(display){
  assert(display>=16&&display<=500)
  s.far=process.env.ADAPT!=='0'
  faceState.started=-1e4;faceState.next=Infinity
  simulation.lag=0;simulation.last=t
 }
 let contacts=0,draws=0,pressure=0,ticks=0,dropped=0,compact=0,headContacts=0
 let bentCount=0
 function measure(){
  for(let i=-30;i<frames;i++){
   drag(i)
   const version=position.version
   const before=simulation.dropped||0,lag=simulation.lag
   const start=now()
   if(display){
    a.cadence(display)
    advance(t+=display)
   }else{simulate();t+=17}
   const mid=now()
   a.render(t)
   const end=now()
   if(i>=0){
    steps.push(mid-start);meshes.push(end-mid);times.push(end-start)
    if(display){
     const missing=(simulation.dropped||0)-before
     const elapsed=Math.round(((simulation.webBudget?display:Math.min(display,100))+lag-simulation.lag)*.06)
     ticks+=elapsed-missing;dropped+=missing
     compact+=simulation.compactSteps||0
     if(simulation.steps!=null)assert.equal(simulation.steps,elapsed-missing)
    }
    contacts+=simulation.contacts;pressure+=simulation.compressed
    if(simulation.skullContact)headContacts++
    if(position.version!==version)draws++
   }
   if(trace){
    const row=[simulation.contacts,simulation.compressed,d.x,d.y,d.z]
    for(const c of simulation.chains)for(const n of c.nodes)row.push(n.x,n.y,nodeHeight(c.id,n),n.px,n.py,n.liftV,n.vz)
    const hashes=[i,checksum(JSON.stringify(row)),checksum(position.array),checksum(normal.array)]
    if(process.env.EXTRA_TRACE){
     const {attributes,index,drawRange}=a.patient.mesh.geometry
     hashes.push(checksum(attributes.finger.array),checksum(index.array.subarray(0,drawRange.count)))
     const locks=a.patient.hair.strands?.mesh.geometry.attributes
     hashes.push(checksum(attributes.repair.array))
     if(locks)hashes.push(checksum(locks.position.array),checksum(locks.normal.array))
     for(const c of simulation.chains)for(const {foot} of c.edges)if(foot)
      hashes.push(checksum(foot.gaps),checksum(foot.loads))
     const pillow=a.ward.pillow.mesh.geometry.attributes
     hashes.push(checksum(pillow.position.array),checksum(pillow.normal.array))
     for(const {mesh} of a.patient.nails.batches){
      const {position,normal}=mesh.geometry.attributes
      hashes.push(checksum(position.array),checksum(normal.array))
     }
     if(scenario==='flexcut')a.scene.traverseVisible(m=>{
      if(!m.isMesh||curvedInterior.get(m)?.shape!==m.geometry)return
      const g=m.geometry,{position,normal}=g.attributes
      if(!g.boundingSphere)g.computeBoundingSphere()
      hashes.push(checksum(position.array),normal?checksum(normal.array):'-',
       checksum(JSON.stringify(g.boundingSphere)))
      bentCount++
     })
    }
    rows.push(hashes.join(' '))
   }
  }
 }
 measure()
 if(trace&&process.env.EXTRA_TRACE&&scenario==='flexcut')assert(bentCount,'missing bent meshes')
 if(trace)fs.writeFileSync(trace,rows.join('\n')+'\n')
 assert(position.array.every(Number.isFinite)&&normal.array.every(Number.isFinite))
 if(grab)assert.equal(draws,frames,'skipped an interacting pose')
 if(scenario==='stack'||scenario==='sleeves'||scenario==='split'||scenario==='ties'||scenario==='pinch')assert(contacts>(display?0:frames)&&pressure>0)
 if(scenario==='crown'&&!display)assert(headContacts>0&&contacts>0&&pressure>0,'no contact with the head')
 if(process.env.CHECK_KERNELS)assert.equal(a.patient.accelerated,process.env.CHECK_KERNELS==='1')
 const round=x=>+x.toFixed(2)
 const avg=b=>round(b.reduce((x,y)=>x+y,0)/frames)
 times.sort((x,y)=>x-y)
 const pct=p=>round(times[Math.ceil(frames*p)-1])
 if(display)assert(ticks>0&&(!dropped||s.far||simulation.webBudget))
 const clock=display?{display,adaptive:s.far,ticks,dropped,compact}:{}
 console.log(JSON.stringify({scenario,outfit:s.outfit,frames,...clock,accelerated:a.patient.accelerated,buffer:a.patient.meshBytes,physics:avg(steps),mesh:avg(meshes),mean:avg(times),
  p50:pct(.5),p95:pct(.95),p99:pct(.99),over33:times.filter(n=>n>100/3).length,contacts,pressure:round(pressure),draws}))
 if(scenario==='vial')props.release()
 grab=null
}
