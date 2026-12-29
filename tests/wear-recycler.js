// node tests/continuity.cjs --wear-recycler
// A transfer batch is distinct from manual drops and the retention batch.
{
 avatar=a
 const {ward,patient,remnants}=a,{props,station,fixtures}=ward,{loose}=patient.footwear
 const bin=station.position
 Object.assign(s,{motion:true,pain:0,detail:true,marks:[],loose:{},clinic:{recycler:true},
  training:{retain:{active:1}},footwear:barePair(),outfit:layerKey('tee','denim')})
 const archive=new Map()
 wardArchive.ok=()=>true
 wardArchive.put=async(k,v)=>archive.set(k,structuredClone(v))
 wardArchive.get=async k=>structuredClone(archive.get(k))
 wardArchive.forget=async keys=>{for(const k of keys)archive.delete(k)}
 let t=2000,waste=a.waste
 function step(steps=1,dt=17){
  while(steps-->0){props.tick();waste.tick(t+=dt)}
 }
 function pose(marks){
  s.marks=marks;markRevision++;rebuildRig()
  for(let i=0;i<8;i++)simulate()
  a.render(t+=35)
 }
 station.sync()
 pose([{p:1,id:1,i:7,cut:true,...cutSite(1,175)}])
 assert.equal(remnants.capture(),1)
 pose([])
 const previous=barePair()
 Object.assign(previous[0],{shoe:'loafers',sock:'slouch'})
 Object.assign(previous[1],{shoe:'heels',sock:'short'})
 s.footwear=previous;pose([])
 s.footwear=barePair();loose.fromCloset(previous)
 Object.assign(s.footwear[0],{shoe:'slippers',sock:'liner'})
 pose([])
 const wardrobe=JSON.stringify([s.footwear,s.outfit])
 const kept=Array.from(remnants.items.values())[0]
 assert.equal(waste.numberReady(),1)
 assert.equal(waste.numberReady(true),4)
 const at=()=>Array.from(loose.live.values(),e=>e.p)
 const [shoe]=at()
 const start=at().map(p=>p.pos.clone())
 props.begin(shoe,shoe.pos)
 assert.equal(waste.numberReady(true),3)
 assert.equal(waste.sendAll(true),3)
 assert.equal(waste.sendAll(true),0)
 assert.equal(waste.takeBack(true),3)
 props.release()
 assert.equal(waste.sendAll(true),4)
 assert(!s.binLoads[kept.key])
 assert.equal(waste.sendAll(),1)
 assert.equal(waste.pending.size,5)
 step(55)
 assert.equal(waste.pending.size,5)
 const first=at().map(p=>p.pos.clone())
 const ox=bin.x,oy=bin.y
 assert(fixtures.move(station.cart,733,817))
 for(const [i,p] of at().entries()){
  const d=p.pos.clone().sub(first[i])
  assert(Math.hypot(d.x-bin.x+ox,d.y-bin.y+oy)<.01)
 }
 assert.equal(waste.takeBack(true),4)
 assert(s.binLoads[kept.key]&&waste.pending.size===1)
 for(const [i,p] of at().entries())assert(p.pos.distanceTo(start[i])<.01,p.key+' not restored '+p.pos.distanceTo(start[i]))
 assert.equal(waste.takeBack(),1)
 assert(!s.binLoads)
 assert.equal(waste.sendAll(true),4)
 step(96)
 assert.equal(waste.pending.size,4)
 assert.equal(waste.numberReady(),1)
 assert(!waste.takeBack())
 const elapsed=Array.from(waste.pending.values())[0].time
 dialog.open=true
 step(24,200);dialog.open=false
 assert.equal(Array.from(waste.pending.values())[0].time,elapsed)
 const records=JSON.parse(JSON.stringify({binLoads:s.binLoads,floorWear:s.floorWear,dissolving:s.dissolving}))
 waste.reset();Object.assign(s,records);loose.sync()
 waste=makeDisposal(THREE,ward,patient,a.loose,remnants,a.workshop,a.field)
 step(3)
 assert.equal(waste.pending.size,4)
 assert(Array.from(waste.pending.values()).every(r=>r.time>=elapsed))
 const [fresh]=at()
 props.begin(fresh,fresh.pos);step()
 assert(!s.binLoads[fresh.key]&&!waste.pending.has('p-'+fresh.key))
 props.move(872,511,71);step(49);props.release()
 step(68,200)
 assert(!s.binLoads&&!s.dissolving&&!waste.pending.size)
 assert.equal(loose.live.size,1)
 assert.equal(s.floorWear.length,1)
 assert.equal(at()[0],fresh)
 assert.equal(remnants.items.size,1)
 assert.equal(wardrobe,JSON.stringify([s.footwear,s.outfit]))
 assert(props.items.has('vial0'))
 assert.equal(waste.numberReady(true),1)
 assert.equal(waste.sendAll(true),1)
 step(66,210)
 assert.equal(loose.live.size,0)
 assert(!s.floorWear&&!s.binLoads&&!s.dissolving)
 console.log('OK shoes, socks, selective transfer, held exclusion, moving pool, independent undo, pause, reload and retrieval')
}
