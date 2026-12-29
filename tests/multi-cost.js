// FRAMES=120 node tests/continuity.cjs --multi-cost
// Optional MULTI_TRACE=path captures the solver state at full precision.
{
 const frames=Number(process.env.FRAMES||120),trace=process.env.MULTI_TRACE,log=[]
 const cpu=process.threadCpuUsage?.bind(process)??process.cpuUsage.bind(process)
 const clock=()=>{const t=cpu();return (t.user+t.system)/1000}
 s.outfit=process.env.LOOK||'sailor';s.motion=true;s.pain=0;markRevision++;rebuildRig()
 let t=1500
 const step=n=>{while(n-->0)simulate();a.render(t+=17)}
 const move=(id,x,y,raise)=>{
  const c=rig[id].parts.at(-1),edge=c.edges.at(-1),n=edge.a
  grab={c,edge,n,x,y,raise,k:0,roll:0,startX:n.x,startY:n.y}
 }
 step(32)
 move(1,312,180,38);step(54);grab=null;step(92)
 move(2,276,168,55);step(54);grab=null;step(92)
 const top=rig[2].main.nodes[2],height=nodeHeight(2,top)
 assert(height>20,'arms did not stack')
 if(process.env.DETACHED){
  s.marks=[1,2].map(id=>({p:id,cut:true,i:7,...sawSite({p:id,region:id,x:314+42*side(id),y:123})}))
  markRevision++;rebuildRig();step(8)
  assert(rig[1].parts[1].free&&rig[2].parts[1].free)
 }
 function measure(){
  let physics=0,pose=0,contacts=0,compression=0
  const split=Math.floor(.5*frames)
  move(5,350,476,45)
  for(let i=-30;i<frames;i++){
   if(i===split)move(1,312,180,26)
   if(i<split){
    grab.x=359+32*Math.sin(.117*i);grab.y=473+20*Math.cos(.087*i);grab.raise=29+24*Math.cos(.14*i)
   }else{
    const j=i-split
    grab.x=300+42*Math.sin(.106*j);grab.y=180+33*Math.sin(.063*j);grab.raise=18+13*Math.cos(.17*j)
   }
   grab.roll=.35*Math.sin(.111*i)
   const start=clock();simulate();const mid=clock();a.render(t+=17);const end=clock()
   if(i>=0){
    physics+=mid-start;pose+=end-mid;contacts+=simulation.contacts
    compression+=simulation.compressed
   }
   const row=[simulation.contacts,simulation.compressed]
   for(const c of simulation.chains)for(const n of c.nodes){
    assert(Number.isFinite(n.x+n.y+nodeHeight(c.id,n)))
    if(trace)row.push(n.x,n.y,nodeHeight(c.id,n),n.px,n.py,n.liftV,n.vz)
   }
   if(trace)log.push(JSON.stringify(row))
  }
  assert(contacts>frames&&position.array.every(Number.isFinite)&&normal.array.every(Number.isFinite))
  console.log('Stacked arms, ankle and wrist drag, CPU ms/frame',{frames,physics:physics/frames,pose:pose/frames,total:(physics+pose)/frames,contacts,compression,height})
 }
 measure()
 if(trace)fs.writeFileSync(trace,log.join('\n'))
 grab=null
}
