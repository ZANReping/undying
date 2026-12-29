// Whole-body lift above the rails, measured without GPU rendering.
{
 s.outfit='sailor';s.pain=0;markRevision++;rebuildRig()
 for(let i=0;i<18;i++)simulate()
 a.render(1500)
 const V=THREE.Vector3,d=trunk.upper,p=bodyPoint(new V(),d,314,253,0)
 grab={n:d,c:spine,spatial:true,x:d.x,y:d.y,startX:d.x,startY:d.y,zero:d.z,roll:0,height:179,world:new V(p.x,-p.y,p.z)}
 const cpu=process.threadCpuUsage?.bind(process)||process.cpuUsage.bind(process)
 const clock=()=>{const t=cpu();return (t.user+t.system)/1000}
 let step=0,pose=0,highest=0,stretch=0
 for(let i=-38;i<100;i++){
  grab.x=88*Math.sin(i*.054);grab.y=65*Math.cos(i*.043);grab.height=179+48*Math.sin(i*.07)
  let t=clock(); simulate(); let u=clock()
  a.render(2000+(i+40)*17);let v=clock()
  if(i<0)continue
  step+=u-t;pose+=v-u
  highest=Math.max(highest,d.z)
  for(const id of [5,6]){
   const c=rig[id].main
   const pts=c.nodes.map(n=>new V(n.x,n.y,nodeHeight(id,n)))
   for(let j=0;j<2;j++){
    const length=pts[j].distanceTo(pts[j+1])
    stretch=Math.max(stretch,Math.abs(length/c.edges[j].len-1))
   }
  }
 }
 console.log('100 frames, CPU ms/frame',{simulation:step/100,pose:pose/100,total:(step+pose)/100,highest,stretch})
 assert(highest>200&&stretch<.035,'lift failed or limb overstretched')
 grab=null
 for(let i=0;i<12;i++)simulate()
 a.render(4600)
 assert(Number.isFinite(d.z)&&d.z<highest)
}
