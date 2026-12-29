// node tests/continuity.cjs --waste
{
 const {waste,ward,patient,loose,remnants}=a,{props,station,fixtures}=ward,V=THREE.Vector3
 Object.assign(s,{clinic:{recycler:true,rapid:true,shock:true},outfit:'gym',marks:[],loose:{},
  detail:true,motion:true,pain:0,footwear:barePair(),training:{retain:{active:1},fatal:{active:5}}})
 let t=500
 const wait=(n=1)=>{while(n-->0)waste.tick(t+=200)}
 const sync=()=>{markRevision++;rebuildRig();a.render(t+=17)}
 const physics=n=>{while(n--)simulate()}
 station.sync();physics(42);sync()
 const original=g.drawRange.count,n=props.list.length
 const bin=station.position
 const prop=props.items.get('vial0'),key=prop.key
 const center=()=>{prop.pos.set(bin.x,bin.y,25);props.sync(prop)}
 center();props.begin(prop,prop.pos)
 wait(64);assert(!waste.pending.size)
 props.release()
 for(let i=0;i<91;i++)props.tick()
 wait(23)
 console.log('dropped vial',prop.pos.toArray(),prop.z0,'clocks',waste.pending.size)
 assert(prop.z0>bin.z-6&&prop.z0<bin.z+.6&&waste.pending.size===1)
 const mat=waste.pending.get('p-'+key)
 assert(mat.time>3500&&mat.time<5200&&mat.meshes.length)
 const a0=mat.meshes[0]
 props.begin(prop,prop.pos)
 wait(7)
 assert.equal(a0.mesh.material,a0.m)
 assert(!waste.pending.size&&props.items.has(key))
 center();props.release();wait(65)
 assert(!waste.pending.size&&props.items.has(key))
 for(let i=0;i<91;i++)props.tick()
 wait(62)
 assert(!props.items.has(key)&&props.list.length===n-1&&!fixtures.parts.includes(prop))
 assert(s.recycled.includes(key)&&!prop.group.parent&&!prop.shadow.visible)
 fixtures.restore()
 assert(!props.items.has(key))
 console.log('OK physical receiver, safe pass overhead, take out, restart, remove and equipment reset')
 const eye='heart'
 s.loose={[eye]:{point:[bin.x-35,bin.y,-51],rotation:[0,0,0,1],scale:[1,1,1],region:3,rest:true}}
 loose.hydrate();sync()
 const part=loose.pieces.get(eye)
 assert(part?.mesh.visible)
 wait(61)
 assert(s.loose[eye].gone&&outsideBody(eye)&&!part.mesh.visible)
 s.loose=JSON.parse(JSON.stringify(s.loose));loose.hydrate()
 assert(outsideBody(eye)&&s.loose[eye].gone)
 assert.equal(remnants.capture(null,eye),0)
 assert(loose.restore(eye)&&!outsideBody(eye))
 console.log('OK dissolved organ remains missing on reload, no duplication on restoration')
 const cut=(id,y)=>({p:id,id,i:7,cut:true,...cutSite(id,y)})
 s.marks=[cut(1,214),cut(1,255)];sync()
 const detached=rig[1].parts[1],end=rig[1].parts[2]
 const lift=(c,x,y,z)=>{
  for(const n of c.nodes){n.x=n.px=x;n.y=n.py=y+n.by-c.start
   n.lift=(n.lift||0)+z-nodeHeight(c.id,n);n.liftV=0}
 }
 lift(detached,bin.x+12,bin.y,-58)
 lift(end,bin.x-251,bin.y,-58)
 contactBounds()
 const count=g.drawRange.count
 wait(30)
 assert(waste.pending.size===1&&g.attributes.melt.array.some(v=>v>=100&&v<=140))
 grab={n:detached.nodes[0],c:detached};wait(8)
 assert(!waste.pending.size&&!g.attributes.melt.array.some(Boolean))
 grab=null;wait(62)
 assert(detached.gone&&!end.gone)
 assert(g.drawRange.count<count&&g.drawRange.count>original*.8)
 assert(!simulation.dynamic.includes(detached)&&simulation.dynamic.includes(end))
 assert(simulation.groups.filter(x=>x.c===detached).every(g=>g.off))
 const remain=g.drawRange.count
 s.marks=JSON.parse(JSON.stringify(s.marks))
 sync()
 assert(rig[1].parts[1].gone&&g.drawRange.count===remain&&!rig[1].parts[2].gone)
 assert.equal(remnants.capture(1),1,'only one loose interval should survive')
 remnants.clear();s.marks=[];sync()
 assert.equal(g.drawRange.count,original)
 console.log('OK selected middle segment, readback and archive with the two neighbouring intervals intact')
 s.marks=[{...trunkSite({region:3,y:177}),p:3,i:7,cut:true}];sync()
 const d=trunk.parts[0];d.x=bin.x-314;d.y=bin.y-d.frame.cy;d.z=-48
 wait(63);sync()
 assert(d.gone&&rig[5].main.gone&&rig[6].main.gone&&!rig[1].main.gone)
 assert(!a.patient.organs.cavities.visible.some(p=>p.slice.lo>160&&p.mesh.visible))
 assert(simulation.skin.at(bin.x,bin.y)===-Infinity)
 s.marks=[];sync()
 assert(!simulation.gone&&g.drawRange.count===original)
 console.log('OK lower carrier, all connected leg segments and support filters')
 s.marks=[{p:0,id:0,cut:true,i:7,y:neckLine,neck:true}];sync()
 Object.assign(spine.head,{x:bin.x,px:bin.x,y:bin.y,py:bin.y,z:-27})
 wait(62);sync()
 assert(neckJoint.body.gone&&neckJoint.volume.off&&s.coma&&!s.health)
 assert(!patient.hair.strands.mesh.visible)
 s.marks=[];s.health=100;s.coma=false;spine.head=vec(314,56);sync()
 assert(!neckJoint.body.gone&&patient.hair.strands.mesh.visible)
 s.clinic={};station.sync();waste.reset();fixtures.restore()
 assert(!station.bin.visible&&props.items.has(key)&&props.list.length===n)
 console.log('OK core loss, recovery, clean new game')
}
