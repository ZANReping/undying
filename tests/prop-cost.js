// node tests/continuity.cjs --prop-cost. Drag a vial independently of the patient.
{
 const cpu=process.threadCpuUsage?.bind(process)??process.cpuUsage.bind(process)
 function clock(){const t=cpu();return .001*(t.user+t.system)}
 s.outfit=process.env.LOOK||'sailor';s.pain=0;s.motion=true;markRevision++;rebuildRig()
 const p=a.ward.props,v=p.items.get('vial0'),pt=v.pos.clone(),d=trunk.upper
 const mode=process.env.POSE||'floor'
 for(let i=0;i<24;i++)simulate()
 a.render(1500)
 if(mode!=='bed'){
  d.frame.released=true;d.x=mode==='shift'?37:335;d.y=66;d.z=12
  refreshFrame(d)
 }
 for(let i=0;i<120;i++)simulate()
 a.render(3500)
 p.begin(v,pt)
 const timings=[]
 let reach=0
 for(let i=-30;i<Number(process.env.FRAMES||90);i++){
  p.move(pt.x+54*Math.sin(i*.09),pt.y+55*Math.cos(i*.063),pt.z+56+23*Math.sin(i*.16))
  const t=clock()
  simulate()
  const u=clock()
  a.render(3600+(i+31)*17)
  const end=clock()
  if(i>=0)timings.push([u-t,end-u,end-t])
  reach=Math.max(reach,v.pos.distanceTo(pt))
 }
 p.release()
 assert(reach>35&&position.array.every(Number.isFinite)&&normal.array.every(Number.isFinite))
 if(mode==='floor')assert(d.z< -120)
 const mean=[0,1,2].map(k=>timings.reduce((r,row)=>r+row[k],0)/timings.length)
 const p95=timings.sort((a,b)=>a[2]-b[2])[Math.floor(.95*timings.length)][2]
 console.log(mode,mean.map(v=>+v.toFixed(3)),p95.toFixed(3),reach.toFixed(2))
}
