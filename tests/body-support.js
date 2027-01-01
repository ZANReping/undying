// node tests/continuity.cjs --body-support
// The support map must work away from the special case of a bed rail.
// Test material rows, their Jacobian and their inverse, not an image.
{
 const V=THREE.Vector3,d=trunk.upper,at=y=>bodyPoint(new V(),d,314,y,0)
 Object.assign(s,{motion:true,marks:[],outfit:'gym',pain:0,loose:{},footwear:barePair()})
 markRevision++;rebuildRig()
 function tick(n){while(n--)simulate()}
 const f=v=>Number(v.toFixed(3))
 let lengthError=0,drift=0,worst=0,clock=4000
 function check(){
  let p=at(132)
  for(let i=133;i<=258;i++){
   const q=at(i)
   lengthError=Math.max(lengthError,Math.abs(q.distanceTo(p)-1));p=q
   if(i%7===0){
    const inside=new V(333,i,-14),u=bodyPoint(new V(),d,...inside.toArray())
    drift=Math.max(drift,undoBody(u,d,u.x,u.y,u.z).distanceTo(inside))
   }
  }
  assert(lengthError<.00015&&drift<.000001,'spine stretch / inverse '+[lengthError,drift])
 }
 function place(x=0,y=0,z=0,roll=0){
  grab=null;resetCarrier()
  Object.assign(d,{x,y,z})
  d.frame.q.setFromAxisAngle(new V(0,1,0),roll);refreshFrame(d)
  for(const id of ids){
   const c=rig[id].main;c.resting=null
   for(const n of c.nodes){
    const v=bodyPoint(new V(),d,n.bx,n.by,bindHeight(id,n))
    n.x=n.px=v.x;n.y=n.py=v.y;n.lift=n.prevLift=v.z-bindHeight(id,n)
    n.liftV=n.z=n.vz=0
   }
  }
  contactBounds()
 }
 function pin(y,z,x=d.x){
  const world=at(y);world.y*=-1
  grab={n:d,c:spine,world,x,y:d.y,startX:d.x,startY:d.y,zero:d.z,height:z,roll:0,spatial:true}
  tick(58);check()
  assert(Math.abs(at(y).z-z)<.26,'off grip '+[y,z,at(y).z])
 }
 tick(25)
 for(const roll of [0,Math.PI/2,-Math.PI/2,Math.PI]){
  for(const y of [248,193,134]){
   place(0,0,12,roll);pin(y,135)
   const left=at(y).z-at(134).z,right=at(y).z-at(258).z
   if(y===248)assert(left>25&&left<44)
   if(y===193)assert(left>8&&right>8&&left<22&&right<22)
   if(y===134)assert(right>26&&right<44)
   console.log('suspended at',y,'roll',f(roll),'shoulder / hip sag',f(left),f(right))
  }
  // Move the intact figure away from every prop and out of the bed's
  // entire footprint. Dropping it there must not restore the bed frame.
  grab=null;place(478,78,24,roll);pin(240,122)
  grab=null
  for(let i=0;i<132;i++){
   simulate()
   if(i%6===0)check()
   if(d.frame.grounded&&i>95)worst=Math.max(worst,Math.abs(d.vz))
  }
  assert(d.frame.grounded&&d.z< -140)
  a.render(clock+=180)
  assert(position.array.every(Number.isFinite)&&normal.array.every(Number.isFinite))
  const gap=skullGap(headPose()),sag=(at(134).z+at(258).z)*.5-at(195).z
  assert(sag>1.6&&sag<22&&gap>=-1.5&&gap<7,'floor '+[gap,sag])
  console.log('off-bed',f(roll),'waist drop / head clearance',f(sag),f(gap))
  if(roll===Math.PI){
   // Both extended knees used to buckle under the pelvis and hold
   // the body high until it rolled all the way onto its back.
   assert(d.frame.m.elements[8]<-.8,'prone landing rolled off the folded knees')
   const height=d.z
   tick(42)
   assert(d.frame.grounded&&Math.abs(d.z-height)<1&&d.frame.m.elements[8]<-.8,
    'prone landing did not stay settled')
  }
 }
 place();pin(250,12)
 assert(at(134).z<3&&skullGap(headPose())<3,'mattress support did not engage')
 // This was limited to a small rectangle if no part had been separated.
 grab.height=172;tick(52);grab.x=458;tick(84);check()
 assert(d.x>445&&d.z>165&&d.frame.released)
 grab=null;tick(91);assert(d.z< -143)
 assert(worst<.36)
 console.log('OK axial unit error',lengthError,'inverse drift',drift,'floor velocity',f(worst))
}
