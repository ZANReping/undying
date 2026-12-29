// node tests/continuity.cjs --landed-cost
// Keep the projected contact surface alive throughout the fall, as a
// 30 Hz client with two fixed physics steps per drawing pass would.
{
 const cpu=process.threadCpuUsage?.bind(process)??process.cpuUsage.bind(process)
 function now(){const t=cpu();return .001*(t.user+t.system)}
 const frames=Number(process.env.FRAMES||100)
 const props=a.ward.props,bottle=props.items.get('vial0'),d=trunk.upper
 Object.assign(s,{outfit:process.env.LOOK||'sailor',pain:0,motion:true})
 markRevision++;rebuildRig()
 for(let i=0;i<24;i++)simulate()
 let t=1500
 a.render(t)
 d.frame.released=true;d.x=335;d.y=66;d.z=12
 if(process.env.POSE==='turn')d.frame.q.setFromAxisAngle(new THREE.Vector3(0,1,0),Math.PI)
 refreshFrame(d)
 for(let i=0;i<80;i++){
  simulate();simulate()
  a.render(t+=1000/30)
 }
 assert(d.z< -120,'carrier must reach the room floor')
 const point=bottle.pos.clone()
 props.begin(bottle,point)
 const measure=(name,move)=>{
  let physics=0,mesh=0,draws=0,skipped=0,tracked=0
  const times=[]
  for(let i=0;i<frames;i++){
   move(i)
   const version=position.version
   const eye=a.patient.face.uniforms.eyeRotation.value
   const before=eye.elements[2]
   gaze.x=Math.sin((i+1)*.05)
   const b=now();simulate();const c=now()
   a.render(t+=1000/60)
   const e=now()
   if(version!==position.version)draws++
   else{
    skipped++
    if(before!==eye.elements[2])tracked++
   }
   physics+=c-b;mesh+=e-c
   times.push(e-b)
  }
  const ms=n=>Number((n/frames).toFixed(3))
  const p95=times.sort((a,b)=>a-b)[Math.ceil(frames*.95)-1]
  assert(position.array.every(Number.isFinite)&&normal.array.every(Number.isFinite))
  console.log(name,JSON.stringify({frames,physics:ms(physics),mesh:ms(mesh),cpu:ms(mesh+physics),
   p95:+p95.toFixed(3),draws,skipped,tracked}))
  return {draws,skipped,tracked}
 }
 let reach=0
 const prop=measure('remote vial',i=>{
  props.move(point.x+54*Math.sin(i*.09),point.y+55*Math.cos(i*.063),point.z+56+23*Math.sin(i*.16))
  reach=Math.max(reach,bottle.pos.distanceTo(point))
 })
 assert(reach>35,'vial did not move')
 if(frames>=80&&s.outfit==='sailor')assert(prop.skipped>frames/4,'a distant vial kept the landed mesh awake')
 if(prop.skipped)assert(prop.tracked===prop.skipped,'gaze paused during an independent drag')
 props.release()
 const c=rig[1].main,edge=c.edges[1],n=edge.b
 grab={c,edge,k:.95,n,x:n.x,y:n.y,raise:35,roll:0,startX:n.x,startY:n.y}
 const wrist=measure('wrist',i=>{
  grab.x=grab.startX+69*Math.sin(i*.097)
  grab.y=grab.startY+74*Math.cos(i*.07)
  grab.raise=39+30*Math.sin(i*.156)
 })
 assert.equal(wrist.draws,frames,'a wrist drag must wake the mesh immediately')
 grab=null
}
