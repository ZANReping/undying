// Run with node tests/continuity.cjs --sections
{
 const {sections:sec,precision:pr,mesh}=a.patient
 const V=THREE.Vector3,P=position.array,B=g.attributes.bindPoint.array
 const get=i=>new V().fromBufferAttribute(position,i)
 function step(n=32){
  while(n-->0)simulate()
  a.render(750);a.scene.updateMatrixWorld(true)
 }
 function commit(marks){
  s.marks=marks;markRevision++;rebuildRig();step()
  assert.equal(sec.stats.boundaries,0)
  assert(sec.stats.used<sectionSlots)
  assert(P.every(Number.isFinite)&&normal.array.every(Number.isFinite))
 }
 function checkSeams(){
  for(const piece of sec.pieces)for(const p of piece.loop){
   for(const {v} of p.skin)assert(get(p.rings[0].v).equals(get(v)),'skin and cap differ')
  }
 }
 const plane=y=>({...trunkSite({region:3,y}),p:y<174?3:4,i:7,cut:true})
 const levels=[156,191,227].map(plane)
 const side=(id,y,free)=>sec.pieces.find(p=>p.side.id===id&&p.side.y===y&&p.side.free===free&&p.r>4)
 const coord=(id,y,free)=>{
  const piece=side(id,y,free)
  assert(piece,'missing part '+id+'/'+y)
  return piece.loop.reduce((u,v)=>B[3*u.skin[0].v+2]>B[3*v.skin[0].v+2]?u:v)
 }
 function pickAt(v,cap){
  const F=g.index.array
  for(let j=0;j<g.drawRange.count;j+=3){
   const a=F[j],b=F[j+1],c=F[j+2]
   if(a!==v&&b!==v&&c!==v)continue
   if((g.attributes.section.getW(a)>.5)!==cap)continue
   const point=get(v).multiplyScalar(.94).addScaledVector(get(a),.02).addScaledVector(get(b),.02).addScaledVector(get(c),.02)
   if(new THREE.Triangle(get(a),get(b),get(c)).getArea()<1e-6)continue
   return mesh.userData.pick({face:{a,b,c},point:mesh.localToWorld(point)})
  }
  assert.fail('not indexed '+v)
 }
 s.motion=false;s.detail=true
 for(const dress of ['sailor','classic','gym-sailor','sailor-classic','gym']){
  s.outfit=dress
  commit([levels[1],levels[2],levels[0]])
  checkSeams()
  for(const m of levels)for(const free of [false,true]){
   const v=side(3,m.y,free).centre,q=pickAt(v,true)
   assert(q.cap.torso&&q.cap.y===m.y&&q.cap.free===free)
   assert.equal(q.n,trunkPart(m.y,q.cap)||trunk.upper)
  }
  const part=trunk.parts[1]
  grab={n:part,c:spine,x:47,y:24,height:18,startX:part.x,startY:part.y,spatial:true,zero:part.z}
  step(40);checkSeams()
  assert(Math.abs(part.x-47)<.2&&part.z>17,'middle grip')
  assert(Math.abs(trunk.parts[0].x)<.1)
  const low=trunk.parts[2]
  grab={n:low,c:spine,x:-40,y:29,height:12,startX:low.x,startY:low.y,spatial:true,zero:low.z}
  step(38);checkSeams()
  for(const id of [5,6]){
   const root=rig[id].main.nodes[0]
   assert(Math.abs(root.x-root.bx-low.x)<.01,'pelvic joint mismatch')
  }
  grab=null;step(54);checkSeams()
  assert(low.z<.001&&part.z<.001)
  commit([])
 }
 console.log('OK  five outfits, three torso cuts, both cap picks, independent grip and pelvic attachment')
 const limbSites=[{id:1,y:276},{id:5,y:306},{id:6,y:544},{id:2,y:183}]
 commit([...levels,...limbSites.map(m=>({...m,p:m.id,cut:true,i:7}))])
 for(const {id,y} of [...levels,...limbSites])for(const free of [true,false]){
  const p=coord(id,y,free),u=coord(id,y,!free)
  const q=pickAt(p.skin[0].v,false)
  const op=pr.find(q)
  assert(op,'could not target rim')
  const v=p.rings[0].v,w=u.rings[0].v,inner=p.rings[1].v
  const start=get(v),other=get(w),core=get(inner)
  const mode=op.e?{zone:'skin'}:op
  pr.begin(mode,q);pr.move(new V(3,1,3),0);a.render(750)
  checkSeams()
  assert(start.distanceTo(get(v))>1,'no rim motion '+[id,y,free])
  assert(core.distanceTo(get(inner))>.1,'no inner motion')
  assert(other.distanceTo(get(w))<.01,'opposite rim moved')
  pr.release(false);a.render(750);checkSeams()
  assert(start.distanceTo(get(v))<.01,'release drift')
  sec.follow(false,{origin:q,reach:11,offset:{x:3,y:1,z:3}})
  checkSeams()
  assert(start.distanceTo(get(v))>1,'forceps missed')
  a.render(750)
  const cap=pickAt(v,true),select=pr.find(cap)
  assert.equal(select.zone,'section')
  pr.begin(select,cap);pr.move(new V(-2,3,1),0);a.render(750)
  assert(start.distanceTo(get(v))>1,'reverse coupling failed')
  checkSeams()
  pr.release(false);a.render(750);checkSeams()
 }
 console.log('OK  pinch, forceps, recoil, opposite-side isolation and exact seam match for 14 rims')
 commit([])
 assert.equal(sec.stats.used,0)
 // Maximal simultaneous partition, including the original neck pages.
 const marks=[...levels,{id:0,p:0,cut:true,neck:true,r:11.8,y:neckLine,x:314}]
 for(const id of ids){
  const set=id<3?[131,149,167,185,203,221,239,257,276]:[286,310,334,358,382,406,430,454,478,502,544]
  for(const y of set)marks.push({id,p:id,y,cut:true})
 }
 s.outfit='sailor'
 commit(marks);checkSeams()
 const atlas=new Set(sec.pieces.map(p=>g.attributes.hitPage.getX(p.centre)))
 assert.equal(atlas.size,marks.length*2)
 assert(Math.max(...atlas)<96)
 console.log('OK ',marks.length,'planes,',atlas.size,'separate section charts,',sec.stats.used,'extra vertices')
 commit([])
}
