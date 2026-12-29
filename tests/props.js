{
 s.detail=true;s.motion=true;s.pain=0
 simulate();a.render(140)
 const {props:P,fixtures:F,pillow}=a.ward
 assert.equal(P.list.length,18)
 const tick=n=>{while(n--)P.tick()}
 const V=THREE.Vector3
 const p=P.items.get('vial0'),pt=p.pos.clone(),v=p.fluid
 // Compare the closed mesh volume as the neck crosses the horizon.
 for(const key of ['vial0','vial3','reservoir']){
  const bottle=P.items.get(key),{mesh,update}=bottle.fluid
  const geo=mesh.geometry,pts=geo.attributes.position
  const x=new V(),y=new V(),z=new V(),axis=new V(.61,.79,0).normalize()
  let baseline,drift=0
  for(let j=0;j<=80;j++){
   bottle.q.setFromAxisAngle(axis,Math.PI*j/80);update(bottle,0,0,true)
   let volume=0
   assert(geo.drawRange.count<=pts.count)
   for(let k=0;k<geo.drawRange.count;k+=3){
    x.fromBufferAttribute(pts,k);y.fromBufferAttribute(pts,k+1);z.fromBufferAttribute(pts,k+2)
    volume+=x.dot(y.cross(z))/6
   }
   if(!j)baseline=volume
   assert(volume>500&&Number.isFinite(volume))
   drift=Math.max(drift,Math.abs(1-volume/baseline))
  }
  assert(drift<.002,key+' volume drift '+drift)
  console.log(key,'meniscus + volume drift',drift.toFixed(5))
  bottle.q.copy(bottle.homeQ);update(bottle,0,0,true)
 }
 // Coincident boundary positions belong to different UV islands on
 // the pillowcase. A hard line in their normals looks like a tear.
 const seamPairs=()=>{
  const {position,normal,color}=pillow.mesh.geometry.attributes
  const seen=new Map()
  let pairs=0
  for(let i=0;i<position.count;i++){
   const key=new V().fromBufferAttribute(position,i).toArray().map(x=>Math.round(x*1000)).join('/')
   if(!seen.has(key)){seen.set(key,i);continue}
   const j=seen.get(key)
   for(const attr of [normal,color]){
    const u=new V().fromBufferAttribute(attr,i),v=new V().fromBufferAttribute(attr,j)
    assert(u.distanceTo(v)<.003,'pillow seam discontinuity '+key)
   }
   pairs++
  }
  assert(pairs>380,'pillow edge separated')
  return pairs
 }
 const pairs=seamPairs()
 const h=pillow.depth
 assert(h>.87&&pillow.shadow>.92)
 // Head translation keeps the cervical chain inextensible. Move its anchor too.
 const ox=trunk.upper.x;trunk.upper.x-=179
 for(let j=0;j<45;j++)pillow.update(200+j*17)
 assert(pillow.depth<.003&&pillow.shadow===0)
 assert.equal(seamPairs(),pairs)
 trunk.upper.x=ox
 for(let j=0;j<60;j++)pillow.update(1100+j*17)
 assert(Math.abs(pillow.depth-h)<.008)
 assert.equal(seamPairs(),pairs)
 console.log('OK pillow normal and colour continuity on',pairs,'UV seam pairs')
 const layout=F.layout()
 assert.deepEqual(layout,{})
 assert(F.move(F.byName.supply,72,365))
 tick(1)
 assert(Math.hypot(v.state.x,v.state.y)>.05)
 assert(Math.hypot(p.pos.x-81,p.pos.y-332)<1e-5)
 F.restore()
 assert(p.pos.equals(pt))
 for(const item of P.list){
  assert(F.owner(item.group)===item)
  P.begin(item,item.pos)
  P.move(item.x,item.y,item.pos.z+74)
  tick(31)
  assert(item.pos.toArray().every(Number.isFinite))
  if(item.key==='vial0'){
   P.turn(new V(0,1,0),Math.PI*.76)
   tick(52)
   assert(v.normal.clone().applyQuaternion(item.q).z>.995)
   assert(v.mesh.geometry.drawRange.count>90)
   const {position:A}=v.mesh.geometry.attributes
   for(let i=0;i<v.mesh.geometry.drawRange.count;i++)assert(new V().fromBufferAttribute(A,i).dot(v.normal)<=v.level+.001)
  }
  P.move(-187,688,105);tick(55)
  assert(item.pos.x< -174,item.key+' failed to leave its cart')
  P.release()
  tick(215)
  const on=item.z0-wardFloorZ
  assert(item.sleep&&Math.abs(on)<1.34,item.key+' hover '+on+' '+item.still+' '+item.spin.toArray())
  const saved=F.layout(),old=item.pos.clone()
  F.restore();assert.deepEqual(F.layout(),{})
  F.restore(JSON.parse(JSON.stringify(saved)))
  assert(item.pos.distanceTo(old)<1e-5)
  F.restore()
 }
 P.begin(p,p.pos);P.move(136,299,pt.z)
 tick(26)
 const q=P.items.get('vial1')
 assert(q.pos.x>135||!q.dock)
 assert(q.pos.distanceTo(p.pos)>10)
 P.release();tick(170)
 F.restore()
 // A vial balanced against gauze used to slide sideways on reload.
 P.begin(p,p.pos);P.turn(new V(.33,.12,.94).normalize(),.1)
 P.move(76,326,40);tick(49);P.release();tick(260)
 const high=p.pos.clone(),padded=F.layout()
 assert(p.sleep&&padded.contents.vial0.bearing.key.startsWith('gauze'))
 F.restore(JSON.parse(JSON.stringify(padded)))
 assert.deepEqual(F.layout().contents.vial0.bearing,padded.contents.vial0.bearing)
 assert(p.q.angleTo(new THREE.Quaternion().fromArray(padded.contents.vial0.q))<1e-6)
 tick(24)
 assert(p.sleep&&p.pos.distanceTo(high)<1e-6)
 F.restore()
 const block=new THREE.Group();block.position.set(-180,615,-16)
 const stand=P.add('under','承托',block,{kind:'rod',shapes:[{size:[90,90,10],round:1.6}],record:false})
 P.fixed(stand,true)
 P.wake(p);p.pos.set(-183,616,54);P.sync(p)
 tick(180)
 assert(p.sleep&&p.support.v.g===stand&&Math.abs(p.z0+11)<.04)
 const saved=F.layout()
 F.restore(saved);tick(200)
 assert(p.sleep&&p.support.v.g===stand&&Math.abs(p.z0+11)<.04)
 P.remove(stand);tick(4)
 assert(!p.sleep&&p.z0< -13)
 tick(220)
 assert(p.sleep&&Math.abs(p.z0-wardFloorZ)<1.35)
 a.ward.update(420,a.controls.camera,{},a.patient.mesh,a.loose)
 const {geometry:G}=a.ward.contacts
 // The floor and cart contacts still share one draw. Bed contacts are
 // sampled on the blanket itself, not submitted as floating quads.
 assert(G.drawRange.count/6>=8+P.list.filter(p=>p.shadow.visible).length)
 const positions=G.attributes.position
 for(let i=0;i<4*G.drawRange.count/6;i+=4){
  const x=(positions.getX(i)+positions.getX(i+3))*.5
  const y=(positions.getY(i)+positions.getY(i+3))*.5
  const z=positions.getZ(i)
  assert(!(x>210&&x<418&&y>5&&y<601&&z>=-32&&z<=-23),'flat shadow over quilt')
 }
 const bed=a.ward.bedShade,{data:m,width}=bed.map.image
 const uv=(x,y)=>Math.floor((y+1)/2)*width+Math.floor((x-202)/2)
 const sample=(x,y)=>m[uv(x,y)]
 const active=m.slice(80*width)
 assert(active.some(v=>v>75),'missing body contact')
 const blank={list:[]}
 bed.update(500,null,null,blank)
 assert(m.subarray(80*width).every(v=>v===0),'shadow left behind')
 assert(m.every(v=>v===0),'head left a static shadow on the pillow')
 const s1={at:new V(315,260,-22),r:7}
 const dummy={group:{visible:true},samples:[s1],z0:-29,z1:-15,x0:308,x1:322}
 const objects={list:[dummy]}
 bed.update(560,null,null,objects)
 const close=sample(315,260),rev=bed.map.version
 assert(close>sample(325,260)&&sample(325,260)>sample(331,260))
 bed.update(620,null,null,objects)
 assert.equal(bed.map.version,rev,'settled field uploaded twice')
 s1.at.z+=15
 bed.update(680,null,null,objects)
 const raised=sample(315,260)
 assert(raised>0&&raised<close*.7)
 s1.at.z+=40
 bed.update(740,null,null,objects)
 assert.equal(sample(315,260),0)
 const item={mesh:{visible:true},p:new V(285,286,-23),worldBounds:[],radius:6}
 bed.update(800,null,{pieces:new Map([['free',item]])},blank)
 assert(sample(285,286)>85&&sample(315,260)===0)
 console.log('OK blanket contact/hover/lift',close,raised,0,'and detached item contact',sample(285,286))
 assert.equal(G.attributes.color.itemSize,4)
 assert(G.attributes.position.array.every(Number.isFinite))
 console.log('OK preserved stack wake-up and',G.drawRange.count/6,'contact projections submitted as one mesh')
 console.log('OK pillow unloaded, 18 pieces lifted, thrown, slept, restored; tilt, collision and slosh')
}
