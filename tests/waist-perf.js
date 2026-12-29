// node tests/continuity.cjs --waist-perf. Use CPU time for comparisons
// rather than an absolute threshold on machines with a different GPU.
{
 const cpu=process.threadCpuUsage?.bind(process)??process.cpuUsage.bind(process)
 const clock=()=>{const t=cpu();return .001*(t.user+t.system)}
 const frames=Number(process.env.FRAMES||72),warm=26
 let time=5000
 const avg=n=>Number((n/frames).toFixed(3))
 function measure(kind){
  let physics=0,pose=0
  for(let i=-warm;i<frames;i++){
   if(grab){
    grab.x=30+Math.sin(i*.067)*39
    grab.y=124+Math.cos(i*.048)*54
    grab.height=48+Math.cos(i*.086)*37
   }
   const start=clock()
   simulate();time+=1000/60;updateExpression(time,1000/60)
   const mid=clock()
   a.render(time)
   const end=clock()
   if(i>=0){physics+=mid-start;pose+=end-mid}
  }
  assert(position.array.every(Number.isFinite))
  assert.equal(a.patient.sections.stats.boundaries,0)
  const d=pelvisShift()
  console.log(JSON.stringify({outfit:s.outfit,kind,frames,step:avg(physics),pose:avg(pose),total:avg(physics+pose),
   at:[d.x,d.y,d.z].map(v=>Number(v.toFixed(3)))}))
 }
 for(const outfit of (process.env.LOOK||'sailor gym').split(' ')){
  grab=null
  Object.assign(s,{outfit,marks:[],motion:true,health:100,mind:100,detail:false,pain:0,coma:false,loose:{}})
  for(const id of ids){delete rig[id];delete growing[id]}
  spine.head=vec(314,56);spine.neck=vec(314,111)
  Object.assign(faceState,{blink:0,next:Infinity,flinch:0,stress:0,jaw:0,hair:0,hairV:0,breath:0,breathPhase:0,orientation:0})
  markRevision++;rebuildRig();resetCarrier()
  a.render(time)
  for(let i=0;i<59;i++)simulate()
  if(!process.env.SPLIT_ONLY)measure('whole')
  s.marks=[{...trunkSite({region:3,y:199}),p:4,cut:true,i:7}]
  markRevision++;rebuildRig()
  const d=pelvisShift()
  assert.notEqual(d,trunk.upper)
  for(let i=0;i<48;i++)simulate()
  measure('split')
  Object.assign(d,{x:403,y:199,z:16})
  for(let i=0;i<145;i++)simulate()
  measure('floor')
  const world=bodyPoint(new THREE.Vector3(),d,314,236,15);world.y=-world.y
  grab={c:spine,n:d,spatial:true,x:d.x,y:d.y,startX:d.x,startY:d.y,height:d.z,world,roll:0,zero:d.z}
  measure('drag')
  grab=null
 }
}
