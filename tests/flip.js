// node tests/continuity.cjs --flip
{
 const T=THREE,V=T.Vector3,Q=T.Quaternion,C=a.controls,{camera:cam}=C,{props}=a.ward
 const axis=i=>{const d=new V(+!!i,+!i,0).applyQuaternion(cam.quaternion);d.y*=-1;return d}
 const expected=(q,i)=>q.clone().premultiply(new Q().setFromAxisAngle(axis(i),Math.PI))
 let time=100
 const run=(extra=()=>{},n=0)=>{
  let steps=0
  while(simulation.turnover.running||steps<n){
   simulate();extra()
   assert(++steps<225,'turn did not finish')
  }
 }
 const settle=(n=25)=>run(()=>{},n)
 const reset=marks=>{s.marks=marks;markRevision++;rebuildRig();settle(7);a.render(time+=140)}
 Object.assign(s,{motion:true,detail:true,pain:0,loose:{},footwear:barePair(),training:{retain:{active:1}}})
 avatar=a
 C.reset(true)
 reset([])
 assert(!C.canFlip()&&!C.flip())
 const p=props.items.get('vial0')
 const at=pt=>pt.clone().applyQuaternion(p.q).add(p.pos)
 props.wake(p)
 p.pos.set(-333,716,54)
 props.sync(p)
 const pick=at(new V(1.7,.92,6))
 props.begin(p,pick)
 assert(C.canFlip())
 for(const i of [0,1]){
  const start=p.q.clone()
  const goal=expected(start,i)
  const previous=start.clone()
  let biggest=0,error=0
  assert(C.flip(i))
  run(()=>{
   biggest=Math.max(biggest,previous.angleTo(p.q));previous.copy(p.q)
   error=Math.max(error,pick.distanceTo(at(p.grasp)))
  },45)
  console.log('prop',i,biggest,error,p.q.angleTo(goal))
  assert(biggest>.068&&biggest<.25&&error<.022&&p.q.angleTo(goal)<.003)
  Object.assign(C.state,{turn:.74,tilt:-.66,roll:1.43})
  C.place()
 }
 assert(C.flip()&&C.flip(1))
 const goal=expected(expected(p.q,0),1)
 run();settle(15)
 assert(p.q.angleTo(goal)<.002)
 assert(C.flip());settleAfterRelease()
 function settleAfterRelease(){
  for(let t=0;t<6;t++)simulate()
  props.release()
  assert(!C.canFlip())
  simulate();assert(!simulation.turnover.running)
 }
 props.read({});C.reset(true)
 grab={c:rig[1].main,edge:rig[1].main.edges[0]}
 assert(!C.canFlip()&&!C.flip())
 grab=null
 reset([{id:0,p:0,neck:true,cut:true,y:neckLine,x:314},{id:2,p:2,i:7,cut:true,...cutSite(2,263)}])
 const h=spine.head
 Object.assign(h,{x:824,y:710,px:824,py:710,z:12,vz:0,settle:0,spin:0,frame:null})
 contactBounds()
 const pos=new V(h.x+17,-h.y+8,h.z+23)
 C.beginGrip({n:h,c:spine,world:pos},313,313,1)
 const q=expected(h.frame.q,1)
 assert(C.flip(1));run();settle(38)
 const anchor=grab.bodyTurn.local.clone().applyQuaternion(h.frame.q).add(new V().copy(headPose()))
 console.log('head',h.frame.q.angleTo(q),anchor.distanceTo(new V(pos.x,-pos.y,pos.z)))
 assert(h.frame.q.angleTo(q)<.002&&anchor.distanceTo(new V(pos.x,-pos.y,pos.z))<.57)
 grab=null
 const b=trunk.upper
 b.x=-480;b.y=490;b.z=77
 contactBounds()
 const hold=new V(314+b.x+9,-b.frame.cy-b.y+12,b.z+11)
 C.beginGrip({n:b,c:spine,world:hold},313,313,2)
 const final=expected(b.frame.q,0)
 assert(C.flip());run();settle(37)
 console.log('body',b.frame.q.angleTo(final))
 assert(b.frame.q.angleTo(final)<.003)
 grab=null
 const c=rig[2].parts.at(-1),edge=c.edges.at(-1),n=edge.b
 for(const v of c.nodes){v.px=v.x+=435;v.py=v.y+=222;v.lift=126;v.liftV=v.vz=0}
 const link=()=>new V(n.x-edge.a.x,n.y-edge.a.y,nodeHeight(c.id,n)-nodeHeight(c.id,edge.a)).normalize()
 const width=()=>{const z=link();return new V(z.y,-z.x,0).normalize().applyAxisAngle(z,-edge.volume.spin)}
 const midpoint=()=>new V((edge.a.x+n.x)/2,(edge.a.y+n.y)/2,(nodeHeight(c.id,n)+nodeHeight(c.id,edge.a))/2)
 const pt=midpoint();pt.y*=-1
 C.beginGrip({edge,c,n,k:.5,world:pt},313,313,3)
 settle(10)
 for(const i of [0,1]){
  const t=link().applyAxisAngle(axis(i),Math.PI)
  const before=midpoint(),w=width().applyAxisAngle(axis(i),Math.PI)
  assert(C.flip(i));run();settle(32)
  console.log('limb',i,t.dot(link()),before.distanceTo(midpoint()),w.dot(width()))
  assert(w.dot(width())>.96&&t.dot(link())>.975&&before.distanceTo(midpoint())<3.9)
 }
 grab=null

 const original=props.list.length
 assert.equal(a.remnants.capture(10),1)
 const old=[...a.remnants.items.values()][0]
 assert(old?.articulation,'expected articulated retained part')
 props.begin(old,old.pos.clone())
 const held=props.held,restored=expected(held.q,0)
 assert(C.flip())
 run();settle(23)
 assert(held.q.angleTo(restored)<.005)
 props.release();a.remnants.clear()
 reset([{id:5,p:5,i:7,cut:true,...cutSite(5,518)}])
 {
  const c=rig[5].parts.at(-1),edge=c.edges.at(-1),n=edge.b
  for(const v of c.nodes){v.px=v.x-=41;v.py=v.y-=4;v.lift=0;v.liftV=v.vz=0}
  settle(48)
  C.beginGrip({edge,c,n,k:.5,world:new V((n.x+edge.a.x)/2,-(n.y+edge.a.y)/2,(nodeHeight(5,n)+nodeHeight(5,edge.a))/2)},313,313,4)
  settle(8)
  const width=()=>{
   const z=new V(n.x-edge.a.x,n.y-edge.a.y,nodeHeight(c.id,n)-nodeHeight(c.id,edge.a)).normalize()
   return new V(z.y,-z.x,0).normalize().applyAxisAngle(z,-edge.volume.spin)
  }
  for(const i of [0,0]){
   const w=width().applyAxisAngle(axis(i),Math.PI)
   assert(C.flip(i));run();settle(42)
   console.log('ankle',i,w.dot(width()),edge.roll,c.roll)
   assert(w.dot(width())>.97)
  }
  grab=null
 }
 s.marks=[];markRevision++;rebuildRig();settle(15)
 const wear=a.patient.footwear
 Object.assign(s.footwear[0],{shoe:'loafers',sock:'white'})
 a.render(time+=600)
 const prev=readPair(s.footwear)
 Object.assign(s.footwear[0],{shoe:'none',sock:'none'})
 wear.loose.fromCloset(prev)
 assert.equal(wear.loose.live.size,2)
 for(const {p:o} of wear.loose.live.values()){
  props.begin(o,o.pos.clone())
  props.move(-327,788,98);settle(90)
  const q=expected(o.q,1)
  assert(C.flip(1));run();settle(14)
  assert(o.q.angleTo(q)<.004)
  props.release()
 }
 wear.loose.clear()
 assert.equal(props.list.length,original)
 console.log('OK actual retained link, released shoe and stocking')
 const sample=new V()
 {
  const kind='supply'
  const group=new T.Group();group.position.set(379,465,mattressZ+6)
  const item=props.add('flip-test',kind,group,{kind,mass:1,shapes:[{size:[18,65,10],round:3}]})
  props.begin(item,item.pos.clone().add(new V(0,18,3)))
  const before=item.q.clone(),after=expected(before,1)
  let low=1e3
  assert(C.flip(1))
  run(()=>{low=Math.min(low,item.z0)})
  settle(20)
  console.log(kind,'clearance',low-mattressZ,'angle error',item.q.angleTo(after))
  assert(item.q.angleTo(after)<.003&&low>mattressZ-1)
  props.release();props.remove(item)
 }
 assert.equal(props.list.length,original)
 a.patient.organs.ensure()
 C.reset(true);Object.assign(C.state,{turn:.34,tilt:.64,roll:-.52});C.place()
 for(const key of ['heart','colon','leftEye']){
  s.loose={[key]:{point:[-228,750,105],rotation:[0,0,0,1]}}
  looseTest(key)
 }
 function looseTest(key){
  const loose=a.loose
  loose.hydrate()
  const part=loose.pieces.get(key)
  assert(part,'missing '+key)
  const m=part.mesh,idx=m.geometry.index.array
  const j=Math.floor(idx.length*.43/3)*3
  const face={a:idx[j],b:idx[j+1],c:idx[j+2]}
  const at=sampleVisceralContact(m.geometry.attributes.position.array,{...face,w:new V(.2,.38,.42)},new V())
  m.updateWorldMatrix(true,false)
  const point=at.applyMatrix4(m.matrixWorld)
  const op={kind:'part',part:part.part,loose:part,face}
  loose.begin({...op,fine:true},point)
  assert(!C.canFlip())
  loose.release(false)
  loose.begin(op,point)
  assert(C.canFlip())
  const target=expected(m.quaternion,0),h=loose.held
  const pin=()=>h.pin?.target||h.sling?.target||h.contact
  const fixed=pin().clone()
  assert(C.flip())
  run(()=>{loose.update(time+=16.6667,false)})
  const error=pin().distanceTo(fixed)
  const angle=m.quaternion.angleTo(target)
  console.log(key,'pivot delta',error,h.pin?'distributed curve':'angle error '+angle)
  assert(error<.04)
  if(!h.pin)assert(angle<.01)
  else assert(part.cord.coords.every(x=>Number.isFinite(x.length())))
  loose.move(op,new V(7,-9,19),0,1,1,sample)
  assert(pin().distanceTo(fixed)>12)
  loose.release(true)
  assert(!C.canFlip())
 }
 console.log('OK camera-oriented half turns, queue, grip and support clearance')
}
