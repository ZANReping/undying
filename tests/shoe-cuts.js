// node tests/continuity.cjs --shoe-cuts
// Exercise worn, removed and reloaded shoes and the independently
// adjustable cuff charts through the game's normal assembly.
{
 const wear=a.patient.footwear,{loose}=wear,{props}=a.ward,V=THREE.Vector3
 Object.assign(s,{footwear:barePair(),motion:true,detail:true,pain:0})
 const check=(pair)=>{
  const data=readPair(pair)
  assert.deepEqual(pairFromToken(pairCode(data).slice(1)),data)
  assert(!pairLabel(data,true).includes('undefined'))
 }
 check([{shoe:'slippers',sock:'liner',sockTone:3},{shoe:'maryjanes',shoeTone:3,sock:'slouch',folds:9,stack:9,top:391}])
 for(const lace of [0,1,2,3,4])for(const sock of silkKinds)check([{shoe:'heels',sock,thickness:91,lace}])
 assert.equal(footStyle({sock:'black',lace:99}).lace,4)
 assert.equal(footStyle({sock:'long',lace:4}).lace,0)
 const prior='sandals.white.boots.long~1_0_9z_1g_k~'
 assert.equal(pairCode(pairFromToken(prior)),':'+prior)
 let frame=1100
 const pose=()=>a.render(frame+=17)
 const vertex=new V(),normal=new V()
 const finite=item=>{
  const g=item.mesh.geometry
  for(const stream of Object.values(g.attributes))assert(stream.array.every(Number.isFinite))
  const full=g.drawRange.count
  item.distanceView(true)
  const {start,count}=g.drawRange
  assert(count>1000&&count<full*.62&&start+count<=g.index.count)
  item.distanceView(false)
  return full
 }
 for(let i=0;i<60;i++)simulate()
 for(const key of ['sandals','slippers','maryjanes','heels']){
  const cuts=new Set()
  for(let k=0;k<4;k++){
   for(const [j,data] of s.footwear.entries()){
    Object.assign(data,{shoe:key,shoeTone:k,sock:'liner',sockTone:(k+j)%4})
   }
   pose()
   const inv=new THREE.Matrix4()
   for(const [j,slot] of wear.sides.entries()){
    const {shoe,sock}=slot,m=shoe.mesh
    assert.equal(shoe.tone,k)
    cuts.add(finite(shoe));finite(sock)
    const colors=new Set(),attr=m.geometry.attributes.color
    for(let i=0;i<attr.count;i++)colors.add('#'+new THREE.Color().fromBufferAttribute(attr,i).getHexString())
    for(const color of shoeStyles[key][k].slice(1))assert(colors.has(color),[key,k,color])
    inv.copy(m.matrix).invert()
    const toe=vertex.fromArray(sock.pos,0).applyMatrix4(inv)
    const heel=normal.fromArray(sock.pos,3*sockColumns/2).applyMatrix4(inv)
    assert(toe.distanceTo(heel)>27,'liner opening too low')
    if(key==='sandals'){
     const ends=shoe.pads.map(([,y,z])=>(y+34)*soleC+z*soleD)
     assert(Math.min(...ends)>-8&&Math.max(...ends)<65)
    }
    if(key==='heels'){
     const posts=shoe.pads.slice(40)
     assert.equal(posts.length,8)
     // Post tips and the ball of the foot must meet the same floor.
     const skin=m.geometry.attributes.leather.array
     let fore=-Infinity,rear=-Infinity
     for(let i=1;i<skin.length;i+=3){
      const t=skin[i]*soleC+skin[i+1]*soleD,h=skin[i]*soleD-skin[i+1]*soleC
      if(t>39)fore=Math.max(fore,h)
      if(t<12)rear=Math.max(rear,h)
     }
     assert(Math.abs(fore-rear)<.05,[k,fore,rear])
     for(const [x,y,z] of posts)assert(Math.abs((y+34)*soleD-z*soleC-fore)<.25)
    }
    if(j===0&&key!=='sandals')assert(shoe.travel>10&&shoe.travel<35)
   }
   const previous=s.footwear
   s.footwear=barePair()
   loose.fromCloset(previous)
   assert.equal(loose.live.size,4)
   // Drop both liners on the same patch to exercise stacked supports.
   let i=0
   for(const {p,row} of loose.live.values()){
    p.pos.set(-310+120*(i++%2),row.kind==='shoe'?330:610,wardFloorZ+110)
    p.q.identity();props.sync(p);props.wake(p)
   }
   for(let i=0;i<270&&[...loose.live.values()].some(({p})=>!p.sleep);i++)props.tick()
   for(const {p,item} of loose.live.values()){
    assert(p.sleep,item.mesh.name+' did not settle')
    assert(item.mesh.geometry.attributes.position.array.every(Number.isFinite))
   }
   s.floorWear=structuredClone(s.floorWear);loose.sync()
   assert.equal(loose.live.size,4)
   loose.clear()
  }
  assert.equal(cuts.size,4,key+' repeated a cut')
  console.log('OK',key,'both feet and all cuts, low openings, support, drop, reload')
 }
 pose()
 const raw=position.array.slice()
 for(const piece of s.footwear)Object.assign(piece,{shoe:'heels'})
 pose()
 const posed=position.array.slice()
 pose()
 const repeated=position.array.slice()
 s.footwear=barePair()
 pose()
 let motion=0,drift=0,reset=0
 for(let i=0;i<position.count;i++)if(a.patient.sections.regionAt[i]===5&&g.attributes.bindPoint.getY(i)>518){
  for(let j=3*i;j<3*i+3;j++){
   motion=Math.max(motion,Math.abs(raw[j]-posed[j]))
   drift=Math.max(drift,Math.abs(repeated[j]-posed[j]))
   reset=Math.max(reset,Math.abs(raw[j]-position.array[j]))
  }
 }
 assert(motion>7&&drift<.001&&reset<.001,[motion,drift,reset])
 console.log('OK high heel posture, support plane, repeated pose and removal')
 const p=s.footwear[0]
 for(const sock of silkKinds)for(const lace of [0,1,2,3,4]){
  Object.assign(p,{sock,lace})
  pose()
  const item=wear.sides[0].sock,sh={uniforms:{},vertexShader:'',fragmentShader:''}
  item.mesh.material.onBeforeCompile(sh)
  assert.equal(sh.uniforms.laceMode.value,sock==='fishnet'?0:lace)
  assert(item.pos.every(Number.isFinite))
 }
 const slot=wear.sides[0]
 for(const top of [343,436,463])for(const folds of [2,5,9]){
  const center=[]
  for(const stack of [0,100]){
   Object.assign(p,{sock:'long',top,tightness:50})
   pose()
   const regular=slot.sock.pos.slice()
   Object.assign(p,{sock:'slouch',folds,stack})
   pose()
   const item=slot.sock
   assert(item.pos.every(Number.isFinite))
   assert.equal(item.pos.length,regular.length)
   const sh={uniforms:{},vertexShader:'',fragmentShader:''}
   item.mesh.material.onBeforeCompile(sh)
   assert.equal(sh.uniforms.puffs.value.z,folds)
   let d=0,mass=0
   for(let i=0;i<regular.length&&item.field[i+1]<-5;i+=3){
    const delta=vertex.fromArray(regular,i).distanceTo(normal.fromArray(item.pos,i))
    d+=Math.max(0,delta-2)*item.field[i+1];mass+=Math.max(0,delta-2)
   }
   assert(mass>20);center.push(d/mass)
  }
  assert(center[1]-center[0]>1,'stack position '+[top,folds,center])
 }
 console.log('OK lace and cuff settings, loaded pins, fold position and density')
}
