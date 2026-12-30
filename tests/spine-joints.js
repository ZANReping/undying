// node tests/continuity.cjs --spine-joints
// A normal grab, external supports and inertia are the only inputs.
// Measure the live centreline and the skin chart through grip and release.
{
 const V=THREE.Vector3,d=trunk.upper
 Object.assign(s,{outfit:'gym',motion:true,pain:0,footwear:barePair(),physicsSleep:false})
 const point=(y,x=0,z=0)=>bodyPoint(new V(),d,314+x,y,z)
 let tick=1120,picks=0,stretch=0,error=0
 function check(){
  const h=spineCurve(d)
  assert(h&&h.turning)
  let length=0,last=null
  for(const r of h.rows){
   assert(Math.abs(Math.hypot(r.tx,r.c,r.tz)-1)<1e-9)
   if(last){
    length+=Math.hypot(r.x-last.x,r.v-last.v,r.z-last.z)
    assert(Math.hypot(r.tx-last.tx,r.c-last.c,r.tz-last.tz)<.024)
   }
   last=r
   for(const x of [-30,30])for(const z of [-26,31]){
    const y=r.y+.25,p=point(y,x,z)
    undoBody(p,d,p.x,p.y,p.z)
    error=Math.max(error,p.distanceTo(new V(x+314,y,z)))
    picks++
   }
  }
  stretch=Math.max(stretch,Math.abs(length-126))
  assert(stretch<.005&&error<1e-6,'length or inverse error '+[stretch,error])
  return h
 }
 function take(y,z=0,rotation=null){
  grab=null;resetCarrier();d.z=z
  if(rotation){d.frame.q.setFromEuler(rotation);refreshFrame(d)}
  const world=point(y)
  world.y*=-1
  grab={n:d,c:spine,world,x:0,y:0,spatial:true,startX:0,startY:0,height:z,zero:z,roll:0,
   pad:{x:314,y,rear:false}}
  startBodyTurn(grab,a.controls.camera)
  trackGrip(grab)
  assert(holdsBody(grab))
 }
 const step=n=>{while(n--)simulate()}
 function move(x,z){
  for(let i=1;i<=12;i++){grab.x=x*i/12;grab.height=z*i/12;simulate()}
  step(60)
  a.render(tick+=67)
  assert(position.array.every(Number.isFinite)&&normal.array.every(Number.isFinite))
 }
 // Drag the upper back sideways. The heavier end should lag, then
 // settle under the same grip once lateral acceleration has ceased.
 take(136)
 for(let i=1;i<=12;i++){grab.x=4*i;simulate()}
 const lateral=check().bend
 assert(lateral>.18&&lateral<.93&&point(132).x-point(258).x>12)
 assert(skullGap(headPose())> -1,'head penetrated the support')
 step(85)
 assert(Math.abs(point(132).x-point(258).x)<.05,'sustained bend after lateral stop')
 assert(Math.abs(d.x-48)<.1,'did not follow the drag')
 grab=null;step(78)
 // Holding still above the support should not straighten the body.
 take(145);move(0,95)
 const forward=check().bend
 const high=point(145),drop=high.z-point(258).z
 assert(forward>.34&&forward<.74&&drop>27&&drop<43)
 assert(Math.abs(high.z-95)<.04)
 step(30)
 assert(Math.abs(check().bend-forward)<.005,'gravity drift')
 grab=null
 let last=point(132),peak=0
 for(let i=0;i<100;i++){
  simulate()
  const p=point(132)
  peak=Math.max(peak,p.distanceTo(last));last=p
 }
 assert(peak<11&&!articulated(d),'release speed '+peak)
 take(132);move(0,-77)
 assert(point(132).z>-.65&&skullGap(headPose())> -1,'bent through mattress')
 // Lift the other end and the middle to the same height. Gravity
 // reverses which span hangs freely, with a continuous change of torque.
 take(241);move(0,95)
 const reverse=check().bend
 assert(reverse>.38&&point(241).z-point(132).z>30,'no shoulder drop')
 // Transfer the hold to an eccentric surface point without moving the
 // pointer. Changing which end carries the load must not lose that pick.
 const start=point(142,8,21),world=start.clone()
 world.y*=-1
 grab={n:d,c:spine,world,x:d.x,y:d.y,spatial:true,startX:d.x,startY:d.y,height:d.z,zero:d.z,roll:0,
  pad:{x:322,y:142,rear:false}}
 startBodyTurn(grab,a.controls.camera)
 trackGrip(grab)
 let drift=0,handOff=0,prior=point(258)
 for(let i=0;i<78;i++){
  simulate()
  const hip=point(258)
  handOff=Math.max(handOff,hip.distanceTo(prior));prior=hip
  drift=Math.max(drift,point(142,8,21).distanceTo(start))
 }
 assert(handOff<9&&drift<.25,'re-grip jump or slip '+[handOff,drift])
 assert(point(142).z>point(258).z+22,'free end did not swing down')
 take(195);move(0,95)
 const centre=check().bend
 assert(centre>.31&&point(195).z-Math.max(point(132).z,point(258).z)>8,'both ends must sag')
 // Clear of all reactions, a free-falling body cannot acquire the
 // deflection of a suspended one from gravity alone.
 take(195,180);grab=null;d.frame.grounded=false
 for(let i=0;i<15;i++){d.vz=fallSpeed(d.vz);d.z+=d.vz;advanceBow(d,false)}
 assert(!articulated(d),'unsupported flight acquired a bending moment')
 // Independent axes and repeatable rotations over arbitrary supports.
 let seq=0
 const random=()=>((seq=(seq*1664525+1013904223)>>>0)/4294967296)
 for(let i=0;i<42;i++){
  const r=i?new THREE.Euler((random()-.5)*3,(random()-.5)*6,random()-.5):new THREE.Euler(-Math.PI/2,0,0)
  take(i?132+random()*126:144,180,r)
  d.vx=i?22*(random()-.5):8
  d.vy=i?22*(random()-.5):10
  d.frame.grounded=false
  for(let k=0;k<33;k++)advanceBow(d,true)
  const h=check()
  if(!i){
   const end=h.rows[126]
   assert(Math.abs(end.tx)>.1&&Math.abs(end.tz)>.1,'vertical two-axis acceleration')
   // Samples at the exact thoracic and lumbar supports have no blending
   // or front pressure. At rest in free space they should both settle
   // vertically even when their material axes are no longer parallel.
   const back=new Float32Array([0,157,-18,0,203,-18])
   const skinBack=bodyTissue.mount(back,back,[3,3],0,2,null)
   const shifts=new Float64Array(back.length)
   s.motion=false
   bodyTissue.reset();bodyTissue.advance()
   skinBack(shifts,false,dressFit(s.outfit))
   for(const k of [0,3]){
    const v=bodyVector(new V(),d,shifts[k],shifts[k+1],shifts[k+2],false,back[k+1])
    assert(v.z<-.35&&Math.hypot(v.x,v.y)<1e-6,'back settled off vertical at '+[back[k+1],...v.toArray()])
   }
   s.motion=true
  }
 }
 const part=duplicateCarrier(d,{y:198})
 assert.notEqual(part.frame.bow.joints[0],d.frame.bow.joints[0])
 assert.notEqual(part.frame.bow.rows[0],d.frame.bow.rows[0])
 // Check the long front and back edges of a loose shirt as they
 // turn under at the waistband. A welded edge can still invert.
 let facets=0
 function checkHem(){
  const {regionAt}=a.patient.sections,F=g.index.array,P=position.array,N=normal.array,B=g.attributes.bindPoint.array
  const v=new V(),ab=new V(),ac=new V(),out=new V()
  const before=facets
  for(let i=0;i<g.drawRange.count;i+=3){
   const p=3*F[i],q=3*F[i+1],r=3*F[i+2]
   if(regionAt[F[i]]!==3||B[p+1]<214||B[p+1]>222)continue
   v.fromArray(P,p);ab.fromArray(P,q).sub(v);ac.fromArray(P,r).sub(v)
   out.set(N[p]+N[q]+N[r],N[p+1]+N[q+1]+N[r+1],N[p+2]+N[q+2]+N[r+2])
   assert(ab.cross(ac).dot(out)>0,'folded waist '+[s.outfit,B[p+1],F[i]])
   facets++
  }
  assert(facets>before+500)
 }
 for(const [top,bottom,cup] of [['tee','denim','A'],['storm','gym','E']]){
  grab=null;s.outfit=layerKey(top,bottom,'underwear','underwear');s.cup=cup
  markRevision++;rebuildRig();take(142)
  step(20);a.render(tick+=67);checkHem()
  move(-48,120)
  assert(check().bend>.34)
  checkHem()
 }
 console.log({picks,stretch,error,lateral,forward,reverse,centre,drop,peak,drift,handOff,facets})
}
