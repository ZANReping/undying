// node tests/continuity.cjs --yarn-motion
// Test the transfer itself before gravity has a chance to hide a jump.
// No screenshots or GPU are needed for these material-space checks.
var renderArea={clientWidth:396},say=()=>{},log=()=>{},save=()=>{},sfx=()=>{}
{
 const {footwear:wear}=a.patient,{loose}=wear,{props}=a.ward,V=THREE.Vector3
 Object.assign(s,{footwear:barePair(),motion:true})
 for(let i=0;i<45;i++)simulate()
 function error(P,Q){
  assert.equal(P.length,Q.length)
  let peak=0
  for(let i=0;i<P.length;i+=3){
   const x=P[i]-Q[i],y=P[i+1]-Q[i+1],z=P[i+2]-Q[i+2]
   peak=Math.max(peak,x*x+y*y+z*z)
  }
  return Math.sqrt(peak)
 }
 let time=300
 for(const [i,key] of ['long','black','slouch','short'].entries()){
  const data=s.footwear[i%2]
  Object.assign(data,{sock:key,top:343,thickness:18})
  a.render(time+=100)
  const sock=wear.sides[i%2].sock
  const h={item:sock,peel:1,axis:new V(0,-1,.18).normalize(),vector:new V(-7,-54,5),
    roll:.17,tool:12,needle:{d:sock.top,angle:0,ids:[0]}}
  sock.update(h,null,false)
  const raw=sock.pos.slice()
  data.sock='none'
  let p=loose.drop(sock,h)
  function world(){
   const out=loose.live.get(p.key).item.pos.slice(),v=new V()
   for(let k=0;k<out.length;k+=3)v.fromArray(out,k).applyQuaternion(p.q).add(p.pos).toArray(out,k)
   return out
  }
  const pose=world(),jump=error(raw,pose)
  assert(jump<.001,key+' changed pose at release '+jump)
  const copy=JSON.parse(JSON.stringify(s.floorWear))
  assert(copy[0].fold.length<75000)
  s.floorWear=copy;loose.sync()
  p=loose.live.get(p.key).p
  const reload=error(pose,world())
  assert(reload<.003,key+' lost the rolled cuff on immediate reload '+reload)
  props.tick()
  const velocity=error(world(),pose)
  assert(velocity>0&&velocity<10)
  for(let k=0;k<215;k++)props.tick()
  const end=world(),span=new V().fromArray(end,0).distanceTo(new V().fromArray(end,end.length-3))
  assert(span>(sock.end-sock.top)*.55)
  assert(!s.floorWear[0].fold&&!s.floorWear[0].roll)
  assert(p.sleep&&!props.active.has(p),key+' did not settle')
  assert(p.z0<wardFloorZ+1)
  console.log(key,'jump',jump,'reload',reload.toFixed(4),'resting span',span.toFixed(2))
  assert(loose.discard(p))
 }
 const data=s.footwear[0]
 const peak=[]
 for(const thickness of [8,120]){
  Object.assign(data,{sock:'white',thickness,top:356,tightness:50})
  a.render(time+=100)
  const item=wear.sides[0].sock,rest=item.pos.slice()
  item.update({peel:0,tool:12,needle:{d:-61,angle:0},roll:.1,vector:new V(21,3,4)},null,false)
  peak.push(error(item.pos,rest))
  item.update(null,null,false)
  assert(error(item.pos,rest)<.0001)
 }
 assert(peak[0]>peak[1]*1.18,'thickness did not affect compliance')
 console.log('local extension at 8 and 120 denier',peak.map(v=>v.toFixed(3)))
 // A partially removed, resting sock should not upload a fresh buffer
 // while the other leg is moving. Significant changes remain cumulative.
 data.peel=.41
 a.render(time+=100)
 const item=wear.sides[0].sock,P=item.mesh.geometry.attributes.position
 const version=P.version,ref=wear.pattern(5).refs.at(-5)
 const old=position.array[ref]
 trunk.upper.x=27
 for(let j=0;j<15;j++){
  position.array[ref]=old+j*.00045
  item.update(item.resting,null,true)
 }
 assert.equal(version,P.version)
 position.array[ref]=old+.014
 item.update(item.resting,null,true)
 assert(P.version>version,'missed cumulative movement')
 position.array[ref]=old
 trunk.upper.x=0
 delete data.peel
 s.footwear[1].sock='slouch'
 a.render(time+=100)
 const now=performance.now.bind(performance)
 let clock=5000
 performance.now=()=>clock
 try{
  for(const slot of wear.sides){
   const item=slot.sock
   const c={op:{item,blocked:true},origin:{needle:{d:-59,angle:0}},moved:true,i:12,scale:.31,roll:.1,closure:1}
   wear.begin(c)
   c.progress=wear.move(c,new V(16,-2,2))[0]
   wear.finish(c,true)
  }
  assert(wear.sides.every(x=>x.release),'opposite cuff snap')
  clock+=80;a.render(time+=80)
  const [thin,loose]=wear.sides.map(x=>x.release.vector.length())
  assert(loose>thin)
  clock+=500;a.render(time+=500)
  assert(!wear.moving)
  console.log('independent motion and paused cuff cache OK')
 }finally{performance.now=now}
}
