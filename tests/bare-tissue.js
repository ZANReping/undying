// node tests/continuity.cjs --bare-tissue [--sweep] [--settle] [--mobile-view]
// Measure only the fitted torso and saddle, independently of the camera.
{
 const V=THREE.Vector3,d=trunk.upper,R=rest.array,B=g.attributes.bindPoint.array
 const {scanned,vertexCount,sections}=a.patient,reg=sections.regionAt
 const wall=bodyTissue,[left,right]=wall.patches,sweep=process.argv.includes('--sweep')
 if(process.argv.includes('--mobile-view'))simulation.webBudget=18
 Object.assign(s,{outfit:'none',cup:'C',motion:true,softness:100,physicsSleep:false,
  marks:[],pain:0,loose:{},footwear:barePair(),tights:0})
 grab=null;resetCarrier();rebuildRig(true)
 for(let i=0;i<18;i++)simulate()
 a.render(2000)
 const apply=wall.mount(R,B,reg,scanned,vertexCount,null),P=B.slice(),fit=dressFit('none')
 const F=g.index.array,tri=[],tips=[0,0]
 let saddle=0
 for(let i=scanned;i<vertexCount;i++){
  if(reg[i]!==3)continue
  const k=i*3,x=R[k],y=R[k+1],z=R[k+2]
  if(z>12&&Math.abs(Math.abs(x)-16.78)<.1&&y===152)tips[+(x>0)]=k
  if(Math.abs(x)<.01&&y>274&&Math.abs(z+5.92)<.25)saddle=k
 }
 assert(saddle&&tips[0]&&tips[1])
 // The exact visible pieces decide whether relief is present. Several
 // tops, briefs and the one-piece share block number 4 with exposed skin.
 const offset=(key,tights=0)=>{
  s.tights=tights;P.set(B);apply(P,false,dressFit(key))
  return [P[tips[0]+2],P[tips[1]+2],P[saddle+1]]
 }
 const base=offset('underwear'),bare=offset('none')
 assert(bare[0]-base[0]>1&&bare[1]-base[1]>1&&bare[2]-base[2]>.6)
 for(const key of ['none.none.tank.none','none.none.blush.lemon','classic','gym'])
  assert.deepEqual(offset(key),base,'relief under '+key)
 assert.deepEqual(offset('none.none.sun.none'),[base[0],base[1],bare[2]])
 for(const hose of [1,2,3,4])assert.deepEqual(offset('none',hose),[bare[0],bare[1],base[2]])
 assert.deepEqual(offset('none-underwear'),[bare[0],bare[1],base[2]])
 assert.deepEqual(offset('none'),bare)
 const touch={},b={a:new V(),x:0,y:0,z:0,r:0},normalAt=new V()
 function step(n,force=0,x=18,y=151){
  while(n--){
   wall.startLoads()
   if(force){
    bodyPoint(b.a,d,314+x,y,35+cupGrade()*2.55)
    bodyVector(normalAt,d,0,0,1,false,y)
    wall.capture(touch,{b,basis:0,x:normalAt.x,y:normalAt.y,z:normalAt.z,depth:force})
   }
   wall.resolveLoads();wall.advance()
  }
 }
 function pose(rx,ry,height){
  d.frame.q.setFromEuler(new THREE.Euler(rx,ry,0))
  refreshFrame(d);d.z=height
 }
 // Compare the same surface vertex in the rib frame. A nearly rigid
 // dome can pass a volume test while scarcely settling under gravity.
 function gravityProfile(rx,height){
  pose(rx,0,height);wall.reset();step(72)
  P.set(B);apply(P,false,fit,true)
  return tips.map(k=>new V().fromArray(P,k))
 }
 const tall=gravityProfile(-Math.PI/2,160),flat=gravityProfile(0,1)
 for(let i=0;i<2;i++){
  const shift=flat[i].clone().sub(tall[i])
  assert((i?1:-1)*shift.x>2.7&&shift.y< -2.8&&shift.z< -4.45,
   'insufficient lateral spread, lower pole travel or settling '+shift.toArray())
 }
 // Match gravity in both side poses, but not the amount of travel:
 // on the dependent side the flank supports the soft tissue.
 pose(0,Math.PI/2,75);wall.reset();step(64)
 const lower=right.pad.x,upper=left.pad.x
 assert(lower>1&&upper>lower+.55&&left.pad.z>right.pad.z+.4)
 pose(0,-Math.PI/2,75);step(80)
 assert(Math.abs(upper+right.pad.x)<.01&&Math.abs(lower+left.pad.x)<.01)
 pose(0,0,0);wall.reset();step(72)
 const unloaded=new V().copy(right.pad),opposite=new V().copy(left.pad)
 const span=()=>wall.sample(new V(),27,151,false).x-wall.sample(new V(),9,151,false).x
 const width=span(),free=offset('none')[1]
 step(1,5)
 const first=right.pad.z
 step(32,5)
 const gain=span()-width,drop=unloaded.z-right.pad.z
 assert(gain>.25&&drop>.85&&right.squeeze>.5,'missing local displacement '+[gain,drop,right.squeeze])
 assert(first>right.pad.z&&offset('none')[1]<free-1)
 assert(left.pad.x<0&&opposite.distanceTo(left.pad)<.005,'opposite side carried the load')
 assert(new V().copy(right.ribPad).distanceTo(right.pad)>.1)
 step(1)
 assert(right.squeeze>0&&right.pad.z<unloaded.z-.2,'instant snap on release')
 step(85)
 const residual=unloaded.distanceTo(right.pad)
 assert(residual<.005&&right.squeeze===0,'permanent strain '+residual)
 grab={n:d,pad:{x:332,y:151,rear:false}}
 step(23)
 assert(right.load>.05&&left.load===0)
 grab=null;step(72)
 // Compare signed volume on the dense indexed triangles, not on the
 // sparse grid which enforces the constraint.
 const keep=k=>reg[k/3]===3&&R[k+2]>1&&R[k+1]>116&&R[k+1]<176&&R[k]>=-.01&&R[k]<37
 for(let i=0;i<g.drawRange.count;i+=3){
  const a=3*F[i],b=3*F[i+1],c=3*F[i+2]
  if(keep(a)&&keep(b)&&keep(c))tri.push(a,b,c)
 }
 assert(tri.length>12000)
 const ref=new V(),cur=new V(),u=new V(),v=new V(),o=new V()
 function normal(q,M,a,b,c){
  o.fromArray(M,a)
  return q.crossVectors(u.fromArray(M,b).sub(o),v.fromArray(M,c).sub(o))
 }
 let frames=0,loss=0,minArea=1,rolling=0,drift=0
 for(const motion of [false,true])for(const softness of [45,100,155])for(const cup of cupSizes){
  Object.assign(s,{motion,softness,cup})
  let min=Infinity,max=-Infinity
  function measure(rx,ry,z,force=0,x,y,continuous=false){
   pose(rx,ry,z)
   if(!continuous)wall.reset()
   step(motion&&!continuous?60:1,force,x,y)
   P.set(B);apply(P,false,fit,true)
   let vol=0
   for(let j=0;j<tri.length;j+=3){
    const a=tri[j],b=tri[j+1],c=tri[j+2]
    normal(cur,P,a,b,c);normal(ref,B,a,b,c)
    const ratio=cur.lengthSq()/ref.lengthSq()
    assert(cur.dot(ref)>0&&ratio>.0225,'folded or collapsed material')
    minArea=Math.min(minArea,ratio)
    vol+=(P[a+2]+P[b+2]+P[c+2])*cur.z/6
   }
   min=Math.min(min,vol);max=Math.max(max,vol)
   if(continuous)rolling++;else frames++
  }
  measure(-Math.PI/2,0,205);measure(Math.PI/2,0,205)
  const height=6+cupGrade()*2.5
  measure(0,Math.PI,height);measure(0,Math.PI,height-4)
  assert(left.load>.1&&right.load>.1&&left.squeeze>.4&&right.squeeze>.4,'missing mattress support')
  for(const [x,y] of [[18,151],[11,149],[25,154],[18,161]])measure(0,0,0,6,x,y)
  for(let deg=-180;deg<=180;deg+=sweep?10:90){
   measure(0,deg*Math.PI/180,78)
   assert(left.load===0&&right.load===0,'pressure persisted in air')
  }
  assert(min>0&&1-min/max<.005,'volume drift '+[motion,softness,cup,min,max])
  loss=Math.max(loss,1-min/max)
  if(sweep&&motion){
   // Keep velocities and pressure history through two complete rolls.
   // Vary the pitch and support height and release a one-sided load.
   min=Infinity;max=-Infinity
   pose(0,0,2);wall.reset();step(80)
   for(let j=0;j<=480;j++){
    const angle=j*Math.PI/120,tilt=Math.sin(3*angle)
    const lift=6+cupGrade()*2.55+42*Math.abs(Math.sin(angle))+8*tilt
    measure(.21*tilt,angle,lift,j>205&&j<=240?6:0,18,151,true)
   }
   assert(min>0&&1-min/max<.005,'roll drift '+[softness,cup,min,max])
   drift=Math.max(drift,1-min/max)
  }
 }
 console.log({frames,rolling,facets:(frames+rolling)*tri.length/3,minArea:Math.sqrt(minArea),loss,drift,gain,drop,residual})
 if(process.argv.includes('--settle')){
  // Turn the actual rig and let it land under gravity. A preset carrier
  // height cannot detect the chest holding the whole rib cage aloft or
  // sinking too far into the mattress at the highest compliance.
  const surface=[],axis=new V(0,1,0),live=position.array
  for(let i=scanned;i<vertexCount;i++){
   const k=3*i
   if(reg[i]===3&&R[k+2]>5&&Math.abs(R[k])>1&&R[k+1]>120&&R[k+1]<170)surface.push(k)
  }
  const tick=n=>{while(n-->0)simulate()}
  let time=2400
  for(const [cup,softness] of [['C',100],['A',45],['E',155]]){
   Object.assign(s,{cup,softness,motion:true})
   grab=null;resetCarrier();rebuildRig(true);tick(34);a.render(time+=100)
   grab={n:d,c:spine,x:0,y:0,height:135,startX:d.x,startY:d.y,zero:d.z,spatial:true,roll:0}
   startBodyTurn(grab,{quaternion:new THREE.Quaternion()})
   for(let j=1;j<=25;j++){
    grab.bodyTurn.goal.setFromAxisAngle(axis,j*Math.PI/25)
    tick(7)
   }
   tick(20);grab=null
   let gap=Infinity,contact=0
   for(const n of [120,150,100,80]){
    tick(n);a.render(time+=100)
    contact=0
    for(const k of surface){
     const delta=live[k+2]-footBed(live[k],live[k+1])
     gap=Math.min(gap,delta)
     if(delta<.8)contact++
    }
   }
   assert(d.frame.m.elements[8]<-.94&&gap>=0,'prone penetration '+[cup,gap])
   if(cup==='A')assert(!contact&&left.squeeze<.05&&right.squeeze<.05,'pressure in the air')
   else assert(contact>5&&left.squeeze>.05&&right.squeeze>.05,'rig did not settle '+[cup,contact])
   console.log('Prone landing',cup,softness,'clearance',gap.toFixed(3),'contact vertices',contact)
  }
 }
}
