// node tests/continuity.cjs --bin-inventory
{
 avatar=a
 const {ward,patient,waste,loose,headwear}=a,{props,station,fixtures}=ward
 const V=THREE.Vector3,r=station.position
 const separately='organ',pose=(x,y,z)=>({point:[x,y,z],rotation:[0,0,0,1]})
 let t=2000
 Object.assign(s,{motion:true,pain:0,detail:true,marks:[],clinic:{recycler:true},
  training:{retain:{active:1}},footwear:barePair(),outfit:'gym',
  headwear:{owned:['round','beret','black','headphones'],worn:['black'],
   dropped:{round:[502,18,0,0,0,0,1],beret:[549,181,0,0,0,0,1]}},
  loose:{leftEye:pose(557,135,4),rightEye:pose(554,77,40),heart:pose(27,170,45),
   bowel:pose(315,239,5),leftBrain:pose(-147,370,1),liver:{gone:true}}})
 readHeadwear();rebuildRig()
 station.sync();a.render(t);a.scene.updateMatrixWorld(true)
 const looseKeys=['leftEye','rightEye','heart','bowel','leftBrain']
 const advance=(steps=1,ms=17)=>{
  while(steps-->0){
   t+=ms
   props.tick();loose.update(t,false);waste.tick(t)
  }
 }
 const hat=headwear.loose.get('beret')
 const old=hat.pos.clone()
 assert.equal(waste.numberReady(true),2)
 assert.equal(waste.numberReady(separately),looseKeys.length)
 props.begin(hat,hat.pos);assert.equal(waste.numberReady(true),1)
 assert.equal(waste.sendAll(true),1);props.release()
 assert.equal(waste.sendAll(true),1)
 assert.equal(waste.sendAll(true),0)
 assert(!waste.sendAll())
 assert(!waste.takeBack())
 assert.deepEqual(s.headwear.worn,['black'])
 const held=loose.pieces.get('leftEye')
 loose.begin({loose:held,part:held.part})
 assert.equal(waste.sendAll(separately),4)
 assert(!waste.pending.has('o-leftEye')&&!waste.pending.has('o-liver'))
 loose.release(false)
 const before=held.p.clone()
 assert.equal(waste.sendAll(separately),1)
 assert.equal(waste.sendAll(separately),0)
 assert.equal(waste.pending.size,7)
 advance(34)
 for(const key of looseKeys)assert(waste.pending.has('o-'+key),key+' left batch')
 const x=held.p.x-r.x,y=held.p.y-r.y
 assert(fixtures.move(station.cart,708,675))
 assert(Math.abs(held.p.x-r.x-x)<.001&&Math.abs(held.p.y-r.y-y)<.001)
 assert.equal(waste.takeBack(true),2)
 assert(old.distanceTo(hat.pos)<.001)
 assert(waste.pending.size===5&&Object.keys(s.binLoads).length===5)
 assert.equal(waste.takeBack(separately),5)
 assert(before.distanceTo(held.p)<.001)
 assert(!s.binLoads&&!waste.pending.size)
 assert.equal(waste.sendAll(separately),5)
 advance(8)
 // A single retrieval must not cancel other timers.
 loose.begin({loose:held,part:held.part});advance()
 assert(!waste.pending.has('o-leftEye')&&!s.binLoads['o-leftEye'])
 loose.move({loose:held,part:held.part},new V(-311,-75,44),20,1,1,new V())
 loose.release(true)
 advance()
 assert(!waste.pending.has('o-leftEye')&&waste.pending.size===4)
 assert.equal(waste.takeBack(separately),4)
 assert.equal(waste.sendAll(true),2)
 assert.equal(waste.sendAll(separately),5)
 advance(3)
 for(let k=0;k<52;k++)waste.tick(t+=250)
 assert(!s.binLoads&&!waste.pending.size)
 for(const key of looseKeys)assert(s.loose[key].gone,key+' resurrected after disposal')
 assert(!headwear.loose.size&&s.headwear.owned.includes('beret')&&s.headwear.worn.includes('black'))
 assert(waste.numberReady(true)===0&&waste.numberReady(separately)===0)
 console.log('OK headwear, both eyes, heart, bowel and brain. Held exclusion, cart transport, per-category undo and disposal.')
}
