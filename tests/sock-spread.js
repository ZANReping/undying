// node tests/continuity.cjs --sock-spread
// Measure the actual cuff, heel and toe vertices. A moving box alone
// cannot demonstrate that a free garment unfolds or follows a pull.
{
 const {loose}=a.patient.footwear,{props}=a.ward,V=THREE.Vector3
 const tick=n=>{while(n-->0)props.tick()}
 s.footwear=barePair()
 for(let i=0;i<6;i++)simulate()
 a.render(1100)
 const stride=3*(sockColumns+1)
 function chart(p){
  const {item}=loose.live.get(p.key),A=item.pos,L=A.length-3
  const span=item.end-item.top
  const world=k=>new V().fromArray(A,k).applyQuaternion(p.q).add(p.pos)
  function section(f){
   if(f===1)return world(L)
   const s=new V()
   let i=0
   while(i+stride<L&&item.field[i+1]<item.top+span*f)i+=stride
   for(let j=0;j<sockColumns;j++)s.add(world(i+3*j))
   return s.divideScalar(sockColumns)
  }
  const chord=()=>world(L).sub(section(0))
  const ratio=()=>chord().length()/span
  function probes(){
   assert(A.every(Number.isFinite)&&item.norm.every(Number.isFinite))
   for(const b of p.volumes){
    assert(Math.abs(b.q.length()-1)<.0001)
    assert([b.x0,b.x1,b.y0,b.y1,b.z0,b.z1].every(Number.isFinite))
   }
   for(const f of [0,.1,.24,.4,.5,.65,.79,.9,1]){
    const c=section(f)
    const err=Math.min(...p.samples.map(s=>s.at.distanceTo(c)-s.r))
    assert(err<7.5,'unsupported course '+[f,err])
   }
  }
  return {item,A,L,world,section,ratio,chord,probes}
 }
 function restore(p){
  const old=chart(p),copy=old.A.slice(),style=old.item.style
  const frays=old.item.mesh.children.length
  s.floorWear=JSON.parse(JSON.stringify(s.floorWear));loose.sync()
  const {p:other,item}=loose.live.get(p.key)
  let err=0
  for(let i=0;i<copy.length;i++)err=Math.max(err,Math.abs(copy[i]-item.pos[i]))
  assert(err<.003,'changed course on reload '+err)
  assert(Math.abs(other.pos.distanceTo(p.pos))<.001&&other.q.angleTo(p.q)<.001)
  assert.deepEqual(style,item.style)
  assert.equal(item.mesh.children.length,frays)
  return other
 }
 for(const [i,[key,top,thickness,sockTone]] of [
  ['long',343,40,2],['short',489,40,3],['black',343,8,0],['white',407,120,0],
  ['nude',498,53,0],['fishnet',358,28,0],['slouch',436,40,1]
 ].entries()){
  const style=footStyle({sock:key,top,thickness,sockTone})
  let p=loose.drop({kind:'sock',id:5+i%2,key,style,holes:i===0?[[-57,.11,11,-.12]]:[]})
  p.pos.set(-174,750,99);p.q.identity();props.sync(p);p.savePose()
  const {L,world,section,ratio,chord,probes}=chart(p)
  const initial=ratio()
  tick(17)
  const air=ratio()
  assert(!p.grounded&&air>.56&&air>initial+.095,'stayed bunched '+[key,air])
  const k=15,cuff=world(k)
  props.begin(p,cuff);props.move(cuff.x,cuff.y,195);tick(55)
  const hang=ratio(),drop=world(k).z-world(L).z
  assert(hang>.745&&hang<1.04&&drop>chord().length()*.88,key+' suspended span '+hang)
  assert(world(k).distanceTo(p.goal)<.1&&Math.abs(p.z0-world(L).z)<4)
  probes()
  // One end rests on the floor while the raised end remains mobile.
  props.move(cuff.x,cuff.y,wardFloorZ+36);tick(76)
  const bend=section(.38).distanceTo(section(0).lerp(world(L),.38))
  assert(bend>5&&world(k).distanceTo(p.goal)<1&&world(L).z<wardFloorZ+13,'bend '+[key,bend,world(L).z])
  const dir=new V(Math.cos(i*1.77),Math.sin(i*1.77),0)
  const goal=new V(cuff.x,cuff.y,wardFloorZ+7).addScaledVector(dir,145)
  props.move(goal.x,goal.y,goal.z);tick(66)
  const flat=ratio(),alignment=-chord().normalize().dot(dir)
  assert(flat>.65&&alignment>.92,'heading '+[key,flat,alignment])
  assert(world(k).distanceTo(goal)<.23)
  probes()
  props.release();tick(144)
  assert(p.sleep&&!props.active.has(p)&&ratio()>.582,'unsettled '+[key,p.still,ratio()])
  assert(-chord().normalize().dot(dir)>.88)
  const settled=ratio(),at=world(L)
  let min=Infinity,max=-Infinity
  for(let j=0;j<=L;j+=3){
   const z=world(j).z-wardFloorZ
   min=Math.min(min,z);max=Math.max(max,z)
  }
  assert(min>=0&&min<.5&&max>5&&max<22,'floor '+[key,min,max])
  tick(45)
  assert(at.distanceTo(world(L))<1e-6&&!p.velocity.length()&&!p.spin.length())
  console.log('OK',key,'span air / cuff / flat / settled',...[air,hang,flat,settled].map(x=>x.toFixed(3)),
   'turn cosine',alignment.toFixed(3),'bend',bend.toFixed(1))
  p=restore(p)
  assert(p.sleep&&loose.discard(p))
 }
 const style=footStyle({sock:'long',top:343})
 let p=loose.drop({kind:'sock',id:5,key:'long',style})
 p.pos.set(-172,718,158);p.q.setFromEuler(new THREE.Euler(-.48,.17,.64))
 props.sync(p);p.savePose()
 tick(8)
 assert(!p.grounded&&!p.sleep&&p.velocity.z<0)
 p=restore(p)
 tick(172)
 assert(p.sleep&&chart(p).ratio()>.58)
 assert(loose.discard(p))
 p=loose.drop({kind:'sock',id:5,key:'long',style})
 p.pos.set(377,575,61);p.q.identity();props.sync(p);p.savePose()
 tick(240)
 const {section}=chart(p),tail=section(1),mid=section(.5)
 assert(p.sleep&&overEdge(tail.x,tail.y)>5&&mid.z-tail.z>21,'unsupported toe over bed '+[mid.z,tail.z,p.still])
 console.log('OK overhang', (mid.z-tail.z).toFixed(2), 'units below centre')
 assert(loose.discard(restore(p)))
 // A previous twelve-course bundle must not stay asleep in its old pose.
 s.floorWear=[{kind:'sock',id:6,key:'white',sleep:true,p:[-188,721,wardFloorZ+7],q:[0,0,0,1],knit:Array(78).fill(0)}]
 loose.sync()
 p=Array.from(loose.live.values())[0].p
 tick(150)
 assert(p.sleep&&chart(p).ratio()>.6)
 assert(loose.discard(p)&&!s.floorWear&&!loose.live.size)
 console.log('OK material and pose reload, migrated bundled save and removal')
}
