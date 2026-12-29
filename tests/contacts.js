// Run with node tests/continuity.cjs --contacts. This measures one fixed
// physics step plus one CPU pose per frame, with the WebGL calls stubbed.
// Capture elapsed CPU time over a whole block: on Linux per-call counters
// can be coarser than a short physics step. Never use timing as an assertion.
{
 const frames=Number(process.env.FRAMES||120),warmup=36
 assert(Number.isInteger(frames)&&frames>=12&&frames<=5000)
 const cpu=process.threadCpuUsage?.bind(process)??process.cpuUsage.bind(process)
 const clock=()=>{const c=cpu();return (c.user+c.system)*.001}
 let time=5000
 const carry=(id,x,y,raise,roll,k,ticks=46,wait=146)=>{
  const c=rig[id].main,edge=c.edges.at(-1),{a,b}=edge
  grab={c,n:k>.5?b:a,edge,k,x,y,raise,roll,startX:lerp(a.x,b.x,k),startY:lerp(a.y,b.y,k)}
  for(let i=0;i<ticks;i++)simulate()
  if(wait<0)return
  grab=null
  for(let i=0;i<wait;i++)simulate()
 }
 function profile(kind){
  let physics=0,pose=0
  faceState.started=time-1000
  for(let f=-warmup;f<frames;f++){
   if(kind==='move'){
    grab.x=315+Math.sin(f*.114)*21
    grab.y=185+Math.cos(f*.104)*28
    grab.roll=Math.sin(f*.1)*.52
   }
   if(f===24)faceState.started=time
   const start=clock()
   simulate()
   time+=1000/60
   updateExpression(time,1000/60)
   const middle=clock()
   a.render(time)
   const end=clock()
   if(f>=0){physics+=middle-start;pose+=end-middle}
  }
  const avg=v=>Number((v/frames).toFixed(3))
  const wrists=[1,2].map(id=>{
   const n=rig[id].main.nodes[2]
   const wrist=[n.x,n.y,nodeHeight(id,n)]
   assert(wrist.every(Number.isFinite))
   return wrist.map(x=>Number(x.toFixed(2)))
  })
  console.log(JSON.stringify({outfit:s.outfit,kind,frames,step:avg(physics),pose:avg(pose),total:avg(physics+pose),wrists}))
 }
 for(const outfit of ['sailor','gym']){
  grab=null
  Object.assign(s,{outfit,marks:[],loose:{},health:100,mind:100,motion:true,detail:false,coma:false,pain:0})
  for(const id of ids){delete rig[id];delete growing[id]}
  for(const p of [trunkPadding.left,trunkPadding.right]){p.d.fill(0);p.load.fill(0);p.v.fill(0)}
  spine.head=vec(314,56);spine.neck=vec(314,111)
  Object.assign(faceState,{blink:0,next:Infinity,started:-1200,flinch:0,stress:0,jaw:0,clench:0,biteAge:Infinity,
   biteForce:0,biteSide:1,hair:0,hairV:0,breath:0,breathPhase:0,orientation:0})
  gaze.x=gaze.y=gaze.tx=gaze.ty=reaction.pull=reaction.strength=0
  time=5000
  rebuildRig()
  a.render(time)
  for(let i=0;i<56;i++)simulate()
  profile('free')
  const sailor=outfit==='sailor'
  carry(1,314,sailor?183:193,50,sailor?0:.13,sailor?0:.15)
  profile('one')
  carry(2,sailor?317:310,sailor?218:165,sailor?58:60,0,sailor?.30:.27)
  profile('both')
  carry(1,314,178,42,0,.08,25,-1)
  profile('move')
 }
}
