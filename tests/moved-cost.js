// node tests/continuity.cjs --moved-cost. Main thread CPU with a stub renderer.
{
 const cpu=process.threadCpuUsage?.bind(process)??process.cpuUsage.bind(process)
 const clock=()=>{const t=cpu();return .001*(t.user+t.system)}
 s.outfit=process.env.LOOK||'sailor';s.pain=0;s.motion=true;markRevision++;rebuildRig()
 for(let i=0;i<24;i++)simulate()
 a.render(1500)
 const d=trunk.upper
 const test=process.env.POSE||'shift'
 if(test!=='bed'){
   d.frame.released=true;d.x=test==='shift'?37:335;d.y=66;d.z=12
   if(test==='turn')d.frame.q.setFromAxisAngle(new THREE.Vector3(0,1,0),Math.PI)
   refreshFrame(d)
 }
 for(let i=0;i<104;i++)simulate()
 a.render(1600)
 const c=rig[1].main,edge=c.edges[1],n=edge.b
 grab={c,edge,k:.95,n,x:n.x,y:n.y,raise:35,roll:0,startX:n.x,startY:n.y}
 let physics=0,pose=0,queries=0
 const loops=Number(process.env.FRAMES||90)
 for(let i=-40;i<loops;i++){
  grab.x=grab.startX+69*Math.sin(i*.097);grab.y=grab.startY+74*Math.cos(i*.07);grab.raise=39+30*Math.sin(i*.156)
  const grid=d.frame.surface,version=grid?.version
  const t=clock();simulate(); const u=clock();a.render(2000+(i+41)*17);const v=clock()
  if(grid?.stride){
   assert.equal(grid.version,version,'arm contact invalidated the projected torso')
   queries++
  }
  if(i>=0){physics+=u-t;pose+=v-u}
 }
 assert(position.array.every(Number.isFinite)&&normal.array.every(Number.isFinite))
 if(test==='floor'&&s.outfit==='sailor'&&loops>=90)assert(queries,'floor drag must exercise projected contact')
 assert(!trunk.parts.length&&Math.abs(d.x)>20||test==='bed')
 console.log(test, [physics/loops,pose/loops,(pose+physics)/loops],d.x,d.y,d.z,d.frame.turned,hanging(d),d.frame.bow?.active)
}
