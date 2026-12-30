// node tests/continuity.cjs --spine-joints
// Exercise the same brace as the touch/keyboard UI, including the
// near-vertical orientation where gravity has no transverse component.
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
   pad:{x:314,y,rear:false},axialY:y}
  startBodyTurn(grab,a.controls.camera)
  trackGrip(grab)
  assert(canBendTrunk(grab))
 }
 const step=n=>{while(n--)simulate()}
 function move(x,z){
  for(let i=1;i<=12;i++){grab.x=x*i/12;grab.height=z*i/12;simulate()}
  step(40)
  a.render(tick+=67)
  assert(position.array.every(Number.isFinite)&&normal.array.every(Number.isFinite))
 }
 take(136);toggleTrunkBrace(grab)
 move(78,0)
 const lateral=check().bend
 assert(lateral>.46&&lateral<.92&&point(132).x-point(258).x>30)
 assert(skullGap(headPose())> -1,'head penetrated the support')
 const x=d.x
 toggleTrunkBrace(grab);step(5)
 assert(!grab.brace&&Math.abs(d.x-x)<1,'whole-body translation jumped')
 grab=null;step(78)
 assert(!articulated(d))
 take(145);toggleTrunkBrace(grab);move(0,95)
 const forward=check().bend
 assert(forward>.8&&forward<1.28&&point(132).z>point(258).z+34)
 grab=null
 let last=point(132),peak=0
 for(let i=0;i<84;i++){
  simulate()
  const p=point(132)
  peak=Math.max(peak,p.distanceTo(last));last=p
 }
 assert(peak<11&&!articulated(d),'release speed '+peak)
 take(132);toggleTrunkBrace(grab);move(0,-77)
 assert(point(132).z>-.65&&skullGap(headPose())> -1,'bent through mattress')
 take(146)
 for(let i=1;i<=12;i++){grab.x=i*6;simulate()}
 assert(check().bend>.16,'no inertial response')
 step(60)
 assert(!articulated(d),'constant translation retained a bend')
 // Toggling a bending moment must not instantaneously re-pin an
 // airborne spine to the far end of its own deflected curve.
 take(135);d.frame.released=true
 for(let i=1;i<=22;i++){grab.height=99*i/22;simulate()}
 step(51)
 const row=[132,198,258],before=row.map(y=>point(y))
 toggleTrunkBrace(grab);step(1)
 const engage=Math.max(...row.map((y,i)=>point(y).distanceTo(before[i])))
 assert(engage<.1,'brace recentered the load '+engage)
 for(let i=1;i<=38;i++){grab.x=Math.min(74,i*5);grab.height=99+Math.min(54,i*4);simulate()}
 toggleTrunkBrace(grab)
 let prior=row.map(y=>point(y)),exit=0
 for(let i=0;i<40;i++){
  step(1)
  const next=row.map(y=>point(y))
  exit=Math.max(exit,...next.map((p,k)=>p.distanceTo(prior[k])))
  prior=next
 }
 assert(exit<8,'brace release jumped '+exit)
 // Independent axes and repeatable rotations over arbitrary supports.
 let seq=0
 const random=()=>((seq=(seq*1664525+1013904223)>>>0)/4294967296)
 for(let i=0;i<42;i++){
  const r=i?new THREE.Euler((random()-.5)*3,(random()-.5)*6,random()-.5):new THREE.Euler(-Math.PI/2,0,0)
  take(i?132+random()*126:144,180,r)
  toggleTrunkBrace(grab)
  grab.x=i?220*(random()-.5):50;grab.y=i?240*(random()-.5):80
  grab.height=180+(i?330*(random()-.5):0)
  for(let k=0;k<33;k++)advanceBow(d,true)
  const h=check()
  if(!i){
   const top=h.rows[0]
   assert(Math.abs(top.tx)>.2&&Math.abs(top.tz)>.35,'vertical two-axis grip')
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
  toggleTrunkBrace(grab);move(-63,120)
  assert(check().bend>.7)
  checkHem()
 }
 console.log({picks,stretch,error,lateral,forward,peak,engage,exit,facets})
}
