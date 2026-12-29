// node tests/continuity.cjs --lid-tape
{
 const p=a.patient,{face,precision,eyes,skull}=p
 const V=THREE.Vector3,point=new V()
 Object.assign(s,{health:100,mind:100,pain:0,coma:false,marks:[],loose:{},motion:false,detail:true,bonds:[]})
 Object.assign(faceState,{stress:0,flinch:0,blink:0,jaw:0,breath:0,clench:0})
 reaction.strength=reaction.pull=0
 const t=makeTouchPoints(THREE,a.model,p,a.loose,a.ward)
 const bonds=makeBonds(THREE,a.model,p,a.loose,a.ward.props,t)
 function draw(){p.update(1134,true);a.scene.updateMatrixWorld(true)}
 function at(x){
  const b={}
  lidSection(b,x,face)
  return [b.upper,b.lower]
 }
 draw()
 const reach=[]
 function capture(i){
  const side=i>>1,upper=!(i&1),d=upper?-1:1,x=.46+(side?1:-1)*[12.2,18.3,16.42,13.91][i]
  const q={p:0,x:314+.956*x,y:60+.955*(at(x)[i&1]+d*.28-52),depthZ:29}
  const op=precision.facial(q,true)
  assert(op?.upper===upper&&op.side===side)
  precision.begin(op,q)
  const move=y=>{
   const v=new V(d*.47,y,1.26).applyQuaternion(skull.quaternion)
   v.y*=-1;precision.move(v,0);draw()
  }
  move(-d*2)
  assert(!precision.captureLid())
  move(d*(5.93+i*.65))
  const opened=at(x)
  const record=precision.captureLid()
  assert.equal(record.slot,i)
  precision.release(false)
  face.lidPreview=record
  draw()
  assert.deepEqual(at(x),opened)
  if(i===1)assert.match(bonds.put(14,q,{strength:83}),/已用透明胶带固定/)
  else assert.match(bonds.fixLid(),/透明胶带/)
  draw()
  assert(!face.lidPreview)
  assert.deepEqual(at(x),opened)
  const row=bonds.pins.at(-1)
  assert(row.mesh.visible&&!row.b)
  reach.push([x,i&1,opened[i&1]])
 }
 let count=0
 function check(){
  for(const [x,index,goal] of reach)assert(Math.abs(at(x)[index]-goal)<1e-6,'margin shifted')
  assert.equal(face.pinCount,bonds.pins.length)
  assert.equal(eyes.rims.filter(r=>r.mesh.visible).length,bonds.pins.length)
  for(const row of bonds.pins){
   assert(row.mesh.visible)
   const {position:P,normal:N}=row.mesh.geometry.attributes
   assert.equal(P.count,117)
   assert(P.array.every(Number.isFinite)&&N.array.every(Number.isFinite))
   for(let k=1;k<P.count;k++)if(k%9){
    const y=new V().fromBufferAttribute(P,k)
    assert(y.distanceTo(point.fromBufferAttribute(P,k-1))<2)
   }
   assert(row.a.pos.distanceTo(point.fromBufferAttribute(P,58))<1e-6)
   count++
  }
  bonds.step()
  assert.equal(simulation.bonds.mask,0)
 }
 capture(0);check()
 faceState.blink=1;draw();check()
 assert.equal(face.eyes[1],1)
 capture(3);check()
 faceState.blink=0;draw()
 capture(1);capture(2);check()
 for(const n of [1,0,.4,.56,.07,1,0]){
  faceState.blink=n;faceState.clench=1-n
  spine.head.twist=(n-.5)*.85
  draw();check()
 }
 const saved=JSON.stringify(s.bonds)
 s.bonds=JSON.parse(saved)
 draw();check()
 assert.equal(JSON.stringify(s.bonds),saved)
 const edit=bonds.detach(bonds.pins[1])
 draw();assert(!face.fixedLids[3]&&face.pinCount===3)
 bonds.reattach(edit);draw();check()
 assert(bonds.undo(14))
 draw();assert(!face.fixedLids[2]&&face.pinCount===3)
 bonds.removeLids();draw()
 assert(!s.bonds.length&&!face.pinCount&&!eyes.rims.some(r=>r.mesh.visible))
 console.log('OK independent eyelids, blink, head roll, adhesive, removal and reload',count,'strips')
}
