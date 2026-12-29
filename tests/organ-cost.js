// node tests/continuity.cjs --organ-cost
// Measure just the organ and cavity update with the same animated
// breathing sequence. No GPU, solver, or machine-specific time limit.
{
 const cpu=process.threadCpuUsage?.bind(process)??process.cpuUsage.bind(process)
 const clock=()=>{const t=cpu();return .001*(t.user+t.system)}
 const O=a.patient.organs,c=a.controls,V=THREE.Vector3
 let time=5000
 Object.assign(s,{outfit:'gym',marks:[],motion:true,health:100,mind:100,detail:true,pain:0,coma:false,loose:{}})
 markRevision++;rebuildRig();resetCarrier()
 for(let i=0;i<30;i++)simulate()
 const frames=Number(process.env.FRAMES||84),warm=18
 // Leave an idle callback pending, then interrupt with a synchronous
 // query. A late callback may not publish duplicates or a partial set.
 const idle=[]
 globalThis.requestIdleCallback=cb=>idle.push(cb)
 s.selected=7;O.warm();O.warm()
 assert.equal(idle.length,1)
 for(let i=0;i<4;i++)idle.shift()()
 assert(!O.state.ready&&!O.parts.length)
 O.ensure()
 const parts=O.parts
 idle.shift()()
 delete globalThis.requestIdleCallback
 assert(O.state.ready&&parts===O.parts&&parts.length===20&&!idle.length)
 a.render(time)
 function check(mesh){
  const g=mesh.geometry,{position:p,normal:n}=g.attributes
  assert(p.array.every(Number.isFinite)&&n.array.every(Number.isFinite),mesh.name)
  const ref=g.clone();ref.computeVertexNormals()
  const other=ref.attributes.normal.array
  let worst=0
  for(let i=0;i<n.array.length;i++)worst=Math.max(worst,Math.abs(n.array[i]-other[i]))
  assert(worst<.001,mesh.name+' normal mismatch '+worst)
  ref.dispose()
 }
 function measure(kind,open,view=false){
  let total=0
  for(let i=-warm;i<frames;i++){
   time+=1000/60
   faceState.breath=.74*Math.sin(time*.003)
   const b=clock()
   O.update(time,0,view,open)
   const e=clock()
   if(i>=0)total+=e-b
  }
  assert.equal(O.group.visible,!!(view||open))
  if(trunk.cuts.length){
   assert(O.cavities.visible.filter(p=>p.mesh.visible).length>10)
   assert(O.wall.slices.length===8)
   for(const {mesh} of O.wall.slices)check(mesh)
   for(const {mesh} of O.cavities.visible)if(mesh.visible)check(mesh)
  }
  if(open){
   assert(O.linings.some(m=>m.visible))
   for(const mesh of O.linings)if(mesh.visible)check(mesh)
   a.scene.updateMatrixWorld(true)
   const ray=new THREE.Raycaster(new V(314,-148,90),new V(0,0,-1))
   assert(O.contact(ray),'organ contact missing')
  }
  console.log(kind,frames,'frames, mean CPU ms/update',+(total/frames).toFixed(3))
 }
 measure('study',false,{cage:1})
 c.reset(true);c.state.distance=217;c.state.center.set(329,-150,31);c.place()
 const hit=c.hit(313.5,313.5),trace=[]
 assert.equal(hit.region,3)
 for(let i=-12;i<=12;i+=2){
  c.state.center.set(329,-150-i,31);c.place()
  const p=c.hit(313.5,313.5)
  trace.push([p.x,p.y,p.depthZ,1])
 }
 s.marks=[{i:0,p:hit.p,region:3,x:hit.x,y:hit.y,spatial:true,trace,...surfaceLayer(hit),spread:.86}]
 markRevision++;rebuildRig();a.render(time+=17)
 measure('opening',true)
 s.marks.push(...[157,194,223].map(y=>({...trunkSite({region:3,y}),p:4,cut:true,i:7})))
 markRevision++;rebuildRig()
 for(let i=0;i<12;i++)simulate()
 a.render(time+=18)
 measure('sections',false)
 measure('combined',true)
}
