// node tests/continuity.cjs --waist-support
// SUPPORT_TRACE=/tmp/before.jsonl produces a full-precision trace for
// comparing two builds: every solver contact plus every chain, every tick.
{
 const trace=process.env.SUPPORT_TRACE,C=a.controls
 let time=5000,ticks=0,contacts=0,tests=0
 const records=[]
 const V=THREE.Vector3
 avatar=a
 function step(draw=false){
  const values=[]
  const skin=simulation.skin,resolve=skin.test
  skin.test=function(g,h,hit,stack,reverse){
   const depth=hit.depth
   resolve(g,h,hit,stack,reverse)
   tests++
   if(hit.depth===depth)return
   assert(Number.isFinite(hit.depth+hit.k+hit.h+hit.px+hit.py))
   contacts++
   if(trace)values.push(g.c.id,g.i,h.tag,hit.depth,hit.k,hit.h,hit.px,hit.py)
  }
  simulate()
  skin.test=resolve
  ticks++
  time+=1000/60
  updateExpression(time,1000/60)
  if(draw)a.render(time)
  for(const c of simulation.chains)for(const n of c.nodes){
   const z=nodeHeight(c.id,n)
   assert(Number.isFinite(n.x+n.y+z))
   if(trace)values.push(n.x,n.y,z)
  }
  for(const d of trunk.bands){
   const p=d.frame
   const h=skin.at(314+d.x,p.cy+d.y,d.z+120)
   assert(h===-Infinity||Number.isFinite(h))
   if(trace)values.push(d.x,d.y,d.z,...p.q.toArray(),h)
  }
  if(trace)records.push(JSON.stringify(values))
 }
 const run=(n,interval)=>{for(let j=0;j<n;j++)step(interval&&j%interval===0)}
 for(const outfit of (process.env.LOOK||'sailor gym').split(' ')){
  grab=null
  Object.assign(s,{outfit,marks:[],motion:true,health:100,mind:100,detail:false,pain:0,coma:false,loose:{}})
  for(const id of ids){delete rig[id];delete growing[id]}
  spine.head=vec(314,56);spine.neck=vec(314,111)
  Object.assign(faceState,{blink:0,next:Infinity,flinch:0,stress:0,jaw:0,hair:0,hairV:0,breath:0,breathPhase:0,orientation:0})
  markRevision++;rebuildRig();resetCarrier()
  C.reset(true);a.render(time);run(24)
  s.marks=[{...trunkSite({region:3,y:199}),p:4,cut:true,i:7}]
  markRevision++;rebuildRig()
  const d=pelvisShift()
  assert.notEqual(d,trunk.upper)
  run(32,6)
  // Press a hand across both the moving and stationary bands. This
  // exercises the successful contacts as well as empty sweeps.
  const c=rig[1].main,edge=c.edges[2],n=edge.a
  grab={c,edge,n,k:0,x:311,y:191,raise:83,roll:0,startX:n.x,startY:n.y}
  run(17,5)
  for(let j=0;j<35;j++){
   grab.raise=Math.max(5,83-5*j)
   grab.y=152+2.9*j;grab.roll=.65*Math.sin(j*.18)
   step(j%7===0)
  }
  grab=null
  run(10)
  Object.assign(d,{x:403,y:199,z:16})
  run(95,9)
  const world=bodyPoint(new V(),d,314,236,15);world.y=-world.y
  C.beginGrip({n:d,c:spine,world},313,313,2)
  const target=grab
  for(let j=0;j<38;j++){
   target.x=403-j*10
   target.y=199-j*3
   target.height=-115+j*5
   step(j%3===0)
  }
  for(const axis of [0,1]){
   assert(C.flip(axis))
   let i=0
   while(simulation.turnover.running){
    step(i%4===0)
    assert(++i<220)
   }
   run(12,4)
  }
  grab=null
  run(22,3)
  assert.equal(a.patient.sections.stats.boundaries,0)
  console.log(outfit,{ticks,tests,contacts})
 }
 assert(tests>0&&contacts>0)
 if(trace)fs.writeFileSync(trace,records.join('\n'))
}
