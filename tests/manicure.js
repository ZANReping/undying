{
 const n=a.patient.nails,T=THREE,V=T.Vector3
 s.lacquer={1:{length:149,color:'xyz',finish:100},5:{finish:6,color:'#5b448d'}}
 s.nailLoss=[-1,3,14,12,14,24,null,7.5]
 readLacquer()
 assert.equal(s.lacquer[1].length,100)
 assert.equal(s.lacquer[5].color,'#5b448d')
 assert.deepEqual(s.nailLoss,[3,14,12])
 renewNails(7);assert.deepEqual(s.nailLoss,[3])
 renewNails(9);assert.deepEqual(s.nailLoss,[])
 assert.equal(n.rows.length,20)
 for(let j=0;j<12;j++)simulate()
 a.render(651)
 const results=[],block=n.batches[0].mesh.geometry.attributes.position.count/5
 for(const r of n.rows){
  assert.equal(r.error,0)
  const {mesh}=n.batches[Math.floor(r.key/5)],geometry=mesh.geometry
  assert(mesh.visible)
  const q=mesh.userData.pick({face:{a:r.f*block}})
  assert.equal(q.nail,r.key)
  assert.equal(q.region,r.id)
  assert.equal(n.find(q,true),r)
  delete q.nail
  assert.equal(n.find(q,true),r)
  const frame=nailPortrait(T,a.patient,{previewId:r.id,finger:r.f},1)
  const z=new V(0,0,1).applyQuaternion(frame.basis);z.y*=-1
  assert(r.normal.dot(z)>.9999)
  const point=new V().fromBufferAttribute(geometry.attributes.normal,r.f*block+6*13+6)
  assert(r.normal.dot(point)>.93)
 }
 const row=n.rows[1],attr=n.batches[0].mesh.geometry.attributes.position
 const tip=(index=1)=>new V().fromBufferAttribute(attr,block*(index+1)-block/2-7)
 for(let j=0;j<4;j++){
  const d=s.lacquer[1]
  d.shape=j;d.length=0;n.update()
  const p=tip()
  d.length=100;n.update()
  results.push(p.distanceTo(tip()))
  assert(p.distanceTo(tip())>2.6)
  const full=tip(),still=tip(2)
  n.tension(1,.85,row.normal);n.update()
  assert(full.distanceTo(tip())>.2)
  assert(still.distanceTo(tip(2))<.001)
  n.tension(1,null);n.update()
  assert(full.distanceTo(tip())<.001)
  s.nailLoss=[1];n.update()
  assert(p.distanceTo(tip())<.45)
  assert(n.find(n.batches[0].mesh.userData.pick({face:{a:block}}),true)==null)
  renewNails();n.update()
  assert(full.distanceTo(tip())<.001)
 }
 s.footwear=barePair();s.footwear[0].sock='short';n.update()
 assert(!n.batches[2].mesh.visible&&n.batches[3].mesh.visible)
 console.log('All 20 beds, four profiles, targeted regrowth, independent tension, footwear and macro frame OK',results)
}
