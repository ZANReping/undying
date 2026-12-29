// node tests/continuity.cjs --sock-drape
{
 const {loose}=a.patient.footwear,{props}=a.ward,V=THREE.Vector3
 const tick=n=>{while(n--)props.tick()}
 s.footwear=barePair()
 for(let i=0;i<6;i++)simulate()
 a.render(1100)
 const u=new V(),v=new V()
 const span=[]
 // Keep the same grab point and load across fabrics, lengths and sides.
 for(const [j,[key,top,thickness,tone]] of [
  ['short',489,40,2],['slouch',436,40,0],['long',343,40,3],
  ['black',349,8,0],['black',349,120,0],['fishnet',343,30,0]
 ].entries()){
  const id=5+j%2,style=footStyle({sock:key,sockTone:tone,top,thickness})
  const holes=j===2?[[-57,.11,11,-.12]]:[]
  const p=loose.drop({kind:'sock',id,key,holes,style})
  const {item}=loose.live.get(p.key)
  const A=item.pos,L=A.length-3,col=3*(sockColumns+1)
  const world=k=>new V().fromArray(A,k).applyQuaternion(p.q).add(p.pos)
  p.pos.set(-160,758,85);p.q.identity();props.sync(p);p.savePose()
  const grip=3*5,rest=world(grip).distanceTo(world(L))
  const target=world(grip)
  props.begin(p,target.clone())
  props.move(target.x,target.y,target.z+43)
  tick(47)
  const pin=world(grip).distanceTo(p.goal)
  const length=world(grip).distanceTo(world(L))
  const drop=world(grip).z-world(L).z
  span.push(length/rest)
  console.log('hanging',key,top,thickness,'rest',rest.toFixed(1),'length',length.toFixed(1),'drop',drop.toFixed(1),'pin',pin.toFixed(3),'proxy', (p.z0-world(L).z).toFixed(2))
  assert(length>rest*1.28&&length<rest*2.2&&drop>length*.78)
  assert(pin<.1&&Math.abs(p.z0-world(L).z)<4,'cloth separated from contact proxy')
  assert(A.every(Number.isFinite)&&item.norm.every(Number.isFinite))
  assert(item.mesh.children.length===holes.length)
  const tip=world(L)
  props.move(p.goal.x+72,p.goal.y,p.goal.z)
  tick(3)
  const lag=world(grip).x-target.x-(world(L).x-tip.x)
  tick(36)
  assert(lag>3&&lag<31,'tail did not lag a horizontal flick')
  props.turn(new V(1,0,0),1.35);tick(24)
  assert(A.every(Number.isFinite)&&item.norm.every(Number.isFinite))
  for(let k=0;k<L;k+=col)assert(u.fromArray(A,k).distanceTo(v.fromArray(A,k+col-3))<.001)
  props.release();tick(19)
  const relaxed=world(grip).distanceTo(world(L))
  assert(relaxed<length*.84,'did not recoil after release')
  tick(125)
  let bottom=Infinity,high=-Infinity
  for(let k=0;k<=L;k+=3){
   const z=world(k).z-wardFloorZ
   bottom=Math.min(bottom,z);high=Math.max(high,z)
  }
  assert(p.sleep&&bottom>=0&&bottom<.4&&high-bottom>6&&high-bottom<23,'hover or collapse')
  const saved=A.slice()
  s.floorWear=JSON.parse(JSON.stringify(s.floorWear));loose.sync()
  const obj=loose.live.get(p.key)
  let diff=0
  for(let i=0;i<A.length;i++)diff=Math.max(diff,Math.abs(saved[i]-obj.item.pos[i]))
  assert(diff<.002,'lost the shape on reload')
  assert.equal(obj.item.mesh.children.length,holes.length)
  assert(loose.discard(obj.p))
 }
 assert(span[3]>span[4]+.09,'fabric thickness should affect stretch')
 for(const fraction of [.53,1]){
  const style=footStyle({sock:'white',top:346,thickness:20})
  const p=loose.drop({id:5,kind:'sock',key:'white',style})
  const {item}=loose.live.get(p.key)
  const A=item.pos,L=A.length-3,col=3*(sockColumns+1)
  p.pos.set(-160,758,55);p.q.identity();props.sync(p);p.savePose()
  const world=k=>new V().fromArray(A,k).applyQuaternion(p.q).add(p.pos)
  const k=fraction===1?L:3*7+Math.floor(fraction*L/col)*col
  const point=world(k)
  props.begin(p,point);props.move(point.x,point.y,110);tick(55)
  assert(world(k).distanceTo(p.goal)<.1,'pin loss')
  assert(world(k).z-world(0).z>18,'cuff did not swing down')
  if(k!==L)assert(world(k).z-world(L).z>13,'toe did not swing down')
  props.move(point.x,point.y,wardFloorZ+18);tick(65)
  assert(world(k).distanceTo(p.goal)<2,'extended tip locked the grab')
  for(let j=0;j<=L;j+=3)assert(world(j).z>=wardFloorZ)
  props.release();tick(114)
  assert(p.sleep&&loose.discard(p))
 }
 // Lower the middle of a doubled sock without combing it straight.
 // Friction must retain the gathering even after release and reload.
 const p=loose.drop({id:5,key:'long',kind:'sock',style:footStyle({sock:'long',top:399,thickness:40})})
 const {item}=loose.live.get(p.key),A=item.pos,stride=3*(sockColumns+1),L=A.length-3
 p.pos.set(-166,754,85);p.q.identity();props.sync(p);p.savePose()
 tick(132)
 const world=k=>new V().fromArray(A,k).applyQuaternion(p.q).add(p.pos)
 const center=offset=>{
  const c=new V()
  for(let j=0;j<sockColumns;j++)c.add(world(offset+j*3))
  return c.divideScalar(sockColumns)
 }
 const endDistance=()=>center(0).distanceTo(world(L))
 const straight=endDistance()
 let ring=0
 while(ring+stride<L&&item.field[ring+1]<(item.end+item.top)*.5)ring+=stride
 const edge=ring+3*Math.floor(sockColumns/4),point=world(edge)
 props.begin(p,point.clone())
 props.move(point.x,point.y,wardFloorZ+135)
 tick(56)
 const doubled=endDistance(),drop=world(edge).z-Math.max(world(L).z,center(0).z)
 const gap=world(edge).distanceTo(p.goal)
 assert(doubled<straight*.19&&doubled>5&&drop>straight*.55,'stiff or collapsed return')
 assert(gap<.1,'off-axis stitch drift')
 props.move(point.x,point.y,wardFloorZ+11)
 tick(50)
 const bunched=endDistance()
 props.release();tick(143)
 const folded=endDistance()
 assert(p.sleep&&bunched<straight*.78&&folded<straight*.8,'dropped fold sprang flat')
 for(let i=0;i<=L;i+=3)assert(world(i).z>=wardFloorZ-.001)
 const snapshot=A.slice()
 s.floorWear=JSON.parse(JSON.stringify(s.floorWear));loose.sync()
 const copy=loose.live.get(p.key)
 assert(copy.item.pos.every((x,i)=>Math.abs(x-snapshot[i])<.003),'fold changed on reload')
 assert(loose.discard(copy.p))
 console.log('OK off-axis fold: straight / suspended / lowered / resting',
  ...[straight,doubled,bunched,folded].map(x=>x.toFixed(2)))
 console.log('OK hanging, recoil, deformed contacts, folded grip and reload')
}
