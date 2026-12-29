// node tests/continuity.cjs --flex-load
// Compare the same material grip far from any support. The load should
// depend on acceleration and orientation, independent of XY translation.
{
 const d=trunk.upper,V=THREE.Vector3
 s.outfit='gym';s.motion=false;markRevision++;rebuildRig()
 for(let i=0;i<20;i++)simulate()
 const at=y=>bodyPoint(new V(),d,314,y,0)
 function reset(x,y,roll=0){
  resetCarrier()
  Object.assign(d,{x,y,z:177,vz:0})
  d.frame.grounded=false
  d.frame.q.setFromEuler(new THREE.Euler(0,roll,.71,'ZXY'))
  refreshFrame(d)
  grab={n:d,c:spine,axialY:194.2,spatial:true}
 }
 function sample(x,y,roll,accel=0){
  reset(x,y,roll)
  const p=at(194.2),series=[]
  for(let i=0;i<72;i++){
   if(i===4)d.vz+=accel
   advanceBow(d,true)
   assert(at(194.2).distanceTo(p)<.001,'moving pin')
   series.push(p.z-at(134).z,p.z-at(258).z)
  }
  return series
 }
 const ref=sample(0,0,0)
 assert(ref[0]>0&&ref[0]<1&&ref.at(-1)>8)
 for(const [x,y,roll] of [[87,-105,0],[510,150,1.4],[-418,-201,Math.PI]]){
  const r=sample(x,y,roll)
  assert(r.every((u,i)=>Math.abs(u-ref[i])<.001),'world coordinates changed the load')
 }
 const lifting=sample(0,0,0,.6),descending=sample(0,0,0,-.4)
 assert(lifting[10]>ref[10]&&ref[10]>descending[10])
 // A second support must not replace the first. The span between the
 // contacts carries its own load, and releasing them unloads the beam.
 reset(463,90);grab=null
 for(let i=0;i<85;i++){
  spineBearing(d,132);spineBearing(d,258)
  advanceBow(d,false)
 }
 const sag=at(132).z-at(195).z
 assert(sag>3&&Math.abs(at(132).z-at(258).z)<.03,'support reaction '+sag)
 for(let i=0;i<90;i++)advanceBow(d,false)
 const free=at(132).z-at(195).z
 assert(Math.abs(free)<.3,'unloaded curvature '+free)
 console.log('OK translation, roll, grip inertia, dual support, free fall',sag,free)
}
