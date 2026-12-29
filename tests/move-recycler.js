// node tests/continuity.cjs --move-recycler
{
 const {ward,waste,remnants}=a,{fixtures,props,station}=ward
 let t=2012
 Object.assign(s,{clinic:{recycler:true},outfit:'gym',training:{retain:{active:1}},detail:true,
  motion:true,marks:[],loose:{},pain:0,footwear:barePair()})
 const archive=new Map()
 wardArchive.ok=()=>true
 wardArchive.put=async(k,v)=>{archive.set(k,structuredClone(v))}
 wardArchive.get=async k=>structuredClone(archive.get(k))
 wardArchive.forget=async keys=>{for(const k of keys)archive.delete(k)}
 const sync=marks=>{s.marks=marks;markRevision++;rebuildRig();for(let j=0;j<6;j++)simulate();a.render(t+=30)}
 const wait=n=>{while(n-->0)waste.tick(t+=100)}
 const frame=n=>{while(n-->0){props.tick();waste.tick(t+=17)}}
 const near=(a,b)=>assert(Math.abs(a-b)<.005,a+' vs '+b)
 const cut=(id,y)=>({p:id,id,i:7,cut:true,...cutSite(id,y)})
 station.sync();sync([])
 const cart=station.cart,r=station.position
 const move=(x,y)=>{
  const old=cart.x0,v=cart.x
  assert(fixtures.move(cart,x,y))
  near(cart.x,x);near(cart.y,y);near(r.x,x);near(r.y,y)
  near(station.bin.position.x,x);near(station.bin.position.y,y)
  near(cart.x0-old,x-v)
  assert(fixtures.owner(station.bin)===cart)
 }
 assert.equal(fixtures.items.length,5)
 assert(cart===fixtures.byName.recycler&&cart.volumes.length===6)
 const orig=[r.x,r.y]
 move(731,819)
 const spot=fixtures.layout()
 assert(spot.recycler)
 fixtures.restore()
 near(r.x,orig[0]);near(r.y,orig[1])
 assert(!fixtures.layout().recycler)
 assert(fixtures.restore(spot))
 near(r.x,731);near(r.y,819)
 fixtures.move(cart,314,309)
 assert(cart.x>420||cart.y>600)
 move(781,739)
 const vial=props.items.get('vial0')
 vial.pos.set(r.x-46,r.y-65,11)
 props.sync(vial);props.wake(vial)
 frame(125)
 const hold=waste.pending.get('p-vial0')
 assert(hold)
 const rel=vial.pos.clone().sub(station.bin.position)
 move(708,675)
 near(vial.pos.x-r.x,rel.x);near(vial.pos.y-r.y,rel.y)
 frame(80)
 assert(waste.pending.get('p-vial0')===hold&&hold.time>2000)
 assert(!waste.sendAll())
 assert(!waste.takeBack())
 assert(props.items.has('vial0'))
 console.log('OK tray dynamics, no clipping the bed, save and restore, liquid and moving timer')
 // Relocate a retained multi-body component and an ordinary floating
 // object in the same frame. They must not share transfer ownership.
 sync([cut(1,150),cut(2,246),cut(5,324),cut(6,508)])
 assert.equal(remnants.capture(),4)
 sync([])
 const parts=[...remnants.items.values()]
 const start=parts.map(p=>(p.articulation?.bodies||[p]).map(b=>b.pos.clone()))
 assert.equal(waste.numberReady(),4)
 assert.equal(waste.sendAll(),4)
 assert.equal(waste.pending.size,5)
 assert.equal(waste.sendAll(),0)
 for(const p of parts)assert(s.binLoads[p.key]&&waste.pending.get('p-'+p.key))
 for(let i=0;i<parts.length;i++){
  const group=parts[i].articulation?.bodies||[parts[i]]
  for(let j=1;j<group.length;j++)near(group[0].pos.distanceTo(group[j].pos),start[i][0].distanceTo(start[i][j]))
 }
 frame(70)
 console.log('in bin',waste.pending.size,parts.map(p=>[p.pos.x-r.x,p.pos.y-r.y,p.z0].map(Math.round)))
 assert.equal(waste.pending.size,5)
 const [x,y]=[r.x,r.y],before=parts[0].pos.clone()
 move(812,755)
 near(parts[0].pos.x-before.x,r.x-x);near(parts[0].pos.y-before.y,r.y-y)
 wait(7)
 assert.equal(waste.takeBack(),4)
 assert(!s.binLoads&&waste.pending.size===1&&waste.pending.has('p-vial0'))
 for(let i=0;i<parts.length;i++)near(start[i][0].distanceTo(parts[i].pos),0)
 assert.equal(waste.sendAll(),4)
 frame(65)
 const p=parts[0]
 props.begin(p,p.pos)
 wait(3)
 assert(!s.binLoads[p.key]&&!waste.pending.has('p-'+p.key))
 props.move(957,590,133)
 frame(76)
 props.release()
 frame(84)
 wait(116)
 assert(!s.binLoads&&waste.pending.size===0)
 assert(!props.items.has('vial0'))
 assert(remnants.items.size===1&&remnants.items.has(p.key))
 assert(!s.dissolving&&s.remnants.length===1)
 assert(!parts.slice(1).some(v=>archive.has(v.key)))
 console.log('OK reversible bulk feed, stable lengths, individual retrieval, independent dissolution')
 s.clinic={};station.sync();assert(!fixtures.byName.recycler&&fixtures.items.length===4)
 fixtures.restore()
 s.layout={};s.clinic={recycler:true};station.sync()
 assert.equal(fixtures.items.length,5)
 near(r.x,orig[0]);near(r.y,orig[1])
 assert(cart.volumes.length===6&&fixtures.parts.filter(p=>p===cart).length===1)
}
