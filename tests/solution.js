// node tests/continuity.cjs --solution
{
 const V=THREE.Vector3
 const {model,patient,loose,ward,controls}=a
 s.motion=false;s.detail=true;s.outfit='sailor';s.footwear=barePair();readSalon()
 const touch=makeTouchPoints(THREE,model,patient,loose,ward)
 const bath=makeSolutions(THREE,model,patient,loose,controls,touch)
 let t=200
 function frame(){
  a.render(t+=16.67);a.scene.updateMatrixWorld(true)
 }
 for(let i=0;i<18;i++)simulate()
 frame()
 function hit(x,y){
  const ray=new THREE.Raycaster(new V(x,-y,140),new V(0,0,-1)),hits=[]
  patient.mesh.raycast(ray,hits)
  assert(hits.length)
  return {...patient.mesh.userData.pick(hits[0]),world:hits[0].point}
 }
 function stream(q,mode,n){
  const cfg={...workDefaults[17],...mode}
  const op={q,ink:patient.ink.begin(17,cfg)}
  bath.update(t,false)
  for(let j=0;j<n;j++){
   t+=1000/60
   bath.pour(op,cfg,t,true);bath.update(t,false);op.last=q
   assert(bath.flow.active.length<=48)
   if(j%23===22)frame()
  }
  assert(op.total>0&&bath.tube.visible)
  const leg=bath.jet.flight
  const pos=bath.tube.geometry.attributes.position
  assert(pos.array.every(Number.isFinite))
  const middle=pos.count/2-6
  const at=i=>{
   const v=new V()
   for(let j=i;j<i+12;j++)v.add(new V().fromBufferAttribute(pos,j))
   return v.multiplyScalar(1/12)
  }
  const src=at(0),end=at(pos.count-12)
  assert(src.distanceTo(op.pourTip.clone().multiply(new V(1,-1,1)))<.001)
  const v=src.clone().sub(at(12)).normalize()
  assert(v.dot(op.nozzleAxis.clone().multiply(new V(1,-1,1)))>.97)
  assert(end.distanceTo(op.hit.pos)<.002)
  const curvature=at(middle).distanceTo(src.clone().lerp(end,.5))/src.distanceTo(end)
  bath.end(true,op);patient.ink.end(true)
  return {leg,curvature}
 }
 // Sweep the spray past the old tangent switch at |dx|=.9.
 // Track the same point on the first ring, even across a stalled frame.
 {
  const camera=new THREE.PerspectiveCamera(),group=new THREE.Group()
  camera.position.z=365
  const test=makeLiquidColumn(THREE,group,camera,makeWaterOptics(THREE,camera))
  const op={q:{world:new V()},hit:{pos:new V(),normal:new V(1,0,0)},
   jet:true,mu:.18,flow:3,pourTip:new V()}
  const pos=test.tube.geometry.attributes.position,prev=new V(),point=new V()
  let time=0,dot=1
  for(let j=0;j<=95;j++){
   camera.rotation.z=.014*j
   const dt=j===44?68:16.67
   test.update(op,time+=dt,dt)
   point.fromBufferAttribute(pos,0)
   point.y*=-1
   point.sub(op.pourTip).normalize()
   if(j>0)dot=Math.min(dot,point.dot(prev))
   prev.copy(point)
  }
  assert(dot>.95,'liquid frame rolled while aiming '+dot)
  const f=test.flight
  test.update(null,time+=f*.56,f*.56)
  assert(test.tube.visible&&test.tube.geometry.drawRange.start>0)
  test.update(null,time+=f*.56,f*.56)
  assert(!test.tube.visible)
  console.log('OK moving nozzle and release, minimum axis dot',dot)
 }
 const bare=hit(296,453)
 assert(!contactFabric(bare)&&!contactHair(bare))
 const slow=stream(bare,{},23)
 const fast=stream(bare,{jet:true,acid:true},24)
 assert(fast.curvature<slow.curvature*.7&&s.marks.length===0)
 console.log('OK locked solution, muzzle and contact, curvature',slow,fast)
 bath.clearSurface();s.solvent=true
 const get=(q)=>s.marks.find(m=>m.etch&&m.region===q.region&&
  Math.hypot(q.x-m.x,q.y-m.y,q.depthZ-m.trace[0][2])<4)
 stream(bare,{jet:true,acid:true},25)
 frame()
 const m=get(bare),first=m?.trace[0][3]
 assert(first>0&&first<.25&&!m.cloth&&!m.hair)
 const depth=patient.tissue.stats.depth
 stream(bare,{jet:true,acid:true},70)
 frame()
 assert(m.trace[0][3]>first&&patient.tissue.stats.depth>depth)
 const before=m.trace[0][3]
 stream(bare,{wash:true},36)
 for(let j=0;j<125;j++)bath.update(t+=16.67,false)
 assert.equal(m.trace[0][3],before,'local rinse failed to stop the reaction')
 assert(s.inks.length===1&&s.inks[0].wash)
 bath.clearSurface()
 assert(!bath.moving)
 console.log('OK skin, timed exposure, rinse, no pigment',first,before,depth,patient.tissue.stats.depth)
 const shirt=hit(304,194)
 assert(contactFabric(shirt))
 stream(shirt,{acid:true},60)
 frame()
 const worn=get(shirt)
 assert(worn?.cloth&&worn.trace[0][3]>0&&patient.tissue.stats.cloth>0)
 const clean=worn.trace[0][3]
 s.outfit='gym';bath.clearSurface();frame()
 assert.equal(worn.trace[0][3],clean)
 s.outfit='sailor';frame()
 const natural=hit(314,29)
 assert(contactHair(natural))
 stream(natural,{acid:true},44)
 frame()
 assert(get(natural)?.hair&&patient.tissue.stats.hair>0)
 console.log('OK fabric and hair layers',clean,patient.tissue.stats.hair)
 bath.clearSurface()
 s.visage=salonLook({hair:['air','veil','hime','straight'].map(cut=>({cut}))})
 frame()
 const {mesh,sculpt}=patient.hair.extra
 const guide=sculpt.guides.find(g=>g.zone===0&&g.ordinal===1)
 const center=guide.nodes[Math.floor(guide.nodes.length*.44)].p.clone().applyMatrix4(mesh.matrixWorld)
 const ray=new THREE.Raycaster(center.add(new V(0,0,140)),new V(0,0,-1))
 const top=ray.intersectObject(mesh,false)[0]
 const q={...mesh.userData.pick(top),world:top.point}
 const site=touch.contact(q),v=top.point.clone();v.y*=-1
 assert(site&&site.pos.distanceTo(v)<.007,'solution missed styled hair')
 stream(q,{acid:true},46)
 frame()
 const strand=sculpt.guides[q.tuft.id]
 assert(strand.snip<1&&strand.snip>.08)
 assert(s.marks.some(m=>m.etch&&m.tuft?.id===q.tuft.id))
 console.log('OK styled strand contact and trimming',strand.snip)
 // Exhaust the dry patch budget with light residue. A new direct hit
 // must still work, preserve stronger marks and leave other tools alone.
 bath.clearSurface()
 const keep={cut:true},deep={...m,x:88,trace:[[88,190,0,1]]}
 s.marks=[keep,deep,...Array.from({length:47},(_,i)=>({...m,x:i,trace:[[i,100,0,.05]]}))]
 const fresh=touch.contact(bare)
 assert(fresh)
 bath.etch.wet(fresh,.29,4,true);bath.etch.update(485)
 assert.equal(s.marks.length,49)
 assert(s.marks.includes(keep)&&s.marks.includes(deep)&&get(bare)?.trace[0][3]>.06)
 const old=markRevision
 bath.etch.clear()
 s.marks=Array.from({length:96},()=>({cut:true}))
 bath.etch.wet(fresh,.29,4,true);bath.etch.update(485)
 assert.equal(markRevision,old)
 assert(s.marks.every(m=>m.cut))
 console.log('OK saturated layers, protected cuts, no redundant mesh invalidation')
 s.marks=[];markRevision++
 bath.clearSurface()
 for(let j=0;j<25;j++)bath.update(t+=16.67,false)
 assert(!s.marks.length)
 // A sock has a separate triangle chart even with no painted skin under it.
 Object.assign(s.footwear[0],{sock:'long',top:374})
 frame()
 const knit=patient.footwear.sides[0].sock,kg=knit.mesh.geometry,ix=kg.index.array
 const knitCount=kg.drawRange.count
 let swatch
 for(let j=0;j<Math.min(knitCount,ix.length);j+=3){
  const ia=ix[j],ib=ix[j+1],ic=ix[j+2]
  if(Math.abs(knit.field[3*ia+1]+38)>9||knit.norm[3*ia+2]<.83)continue
  const point=new V()
  for(const v of [ia,ib,ic])point.add(new V().fromArray(knit.pos,3*v))
  knit.mesh.localToWorld(point.multiplyScalar(1/3))
  const q={...knit.mesh.userData.pick({point,face:{a:ia,b:ib,c:ic}}),world:point}
  if(q.needle.weights.length()<.7){swatch=q;break}
 }
 assert(swatch&&bath.accept(swatch))
 const stitch=touch.contact(swatch)
 assert(stitch?.knit===knit)
 assert(touch.followKnit(stitch,stitch.pos),'drop lost material coordinates')
 stream(swatch,{acid:true},86);frame()
 const tears=s.footwear[0].wear.long
 assert(tears?.length&&tears.some(row=>row[2]>2),'missing textile damage')
 assert(readPair(s.footwear)[0].wear.long?.length===tears.length,'lost opening on load')
 assert(kg.drawRange.count<knitCount&&!s.marks.some(m=>m.region===swatch.region&&
    new V(m.x,m.y,m.trace[0][2]).distanceTo(stitch.pos)<1),'sock projected onto underlying skin')
 const count=tears.length
 s.footwear=barePair();frame()
 assert(!touch.read(stitch))
 bath.clearSurface()
 console.log('OK knitted layers and separate wear records',count)
}
