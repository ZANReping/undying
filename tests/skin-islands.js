{
 const {tissue:t,interior:I}=a.patient,c=a.controls
 const touch=makeTouchPoints(THREE,a.model,a.patient,a.loose,a.ward)
 s.motion=false;s.detail=true;s.pain=0
 function pick(x,y){
  c.reset(true);c.state.distance=215;c.state.center.set(x,-y,31);c.place()
  return c.hit(313.5,313.5)
 }
 function track(x,y,rx,ry,pow=1,n=42,length=n){
  const pts=[]
  for(let k=0;k<=length;k++){
   const angle=Math.PI*2*k/n
   const q=pick(x+Math.cos(angle)*rx,y+Math.sin(angle)*ry)
   assert.equal(q.region,3)
   pts.push(q)
  }
  const mid=pts[0]
  return {i:0,p:mid.p,region:3,x:mid.x,y:mid.y,spatial:true,trace:pts.map(p=>[p.x,p.y,p.depthZ,pow]),...surfaceLayer(mid)}
 }
 function commit(...marks){
  s.marks=marks;markRevision++
  a.render(1840);a.scene.updateMatrixWorld(true)
 }
 for(const dress of ['underwear','gym','sailor']){
  s.outfit=dress
  for(const [x,y,rx,ry] of [[314,199,14,12],[329,148,11,11],[314,174,16,34]]){
   commit()
   const ring=track(x,y,rx,ry)

   const open={...ring,trace:ring.trace.slice(0,-4)}
   const shallow={...ring,trace:ring.trace.map(p=>[...p.slice(0,3),.65])}
   const visible=()=>{
    const q=pick(x,y)
    return t.through(q,c.camera)
   }
   commit(open);assert(!t.stats.loops&&!visible(),'open path')
   commit(shallow);assert(!t.stats.loops&&!visible(),'above lining')
   commit(ring);assert.equal(t.stats.loops,1)
   const excised=t.stats.excised
   assert(excised>0&&visible(),'deep closed stroke '+dress)
   const q=pick(x,y),w=q.world
   const h=I.sample(w.x,-w.y,w.z,.8,false)
   assert(h&&h.port.kind==='window'&&h.clearance>1&&h.limit>0,'moving window')
   const ch=touch.passage(q)
   assert(ch&&touch.exists(ch.key))
   assert.equal(ch.key,h.port.key)
   s.sectionOrgans=false;a.render(1850)
   const concealed=visible()
   assert(!concealed||concealed.rigid,'picked a hidden organ')
   assert(t.stats.excised===excised&&touch.passage(q))
   s.sectionOrgans=true;a.render(1860);assert(visible())
   if(h.inward<=-2.4){
    assert(t.insideIsland(q.x,q.y,q.depthZ))
    // Projecting a nearby intact patch onto the same inlet must not
    // make it a valid entry just because the cloth stands off the skin.
    assert(!touch.passage({...q,y:101}))
   }
   commit(ring);assert.equal(t.stats.excised,excised)
   assert(visible())
   commit(open);assert(!t.stats.excised&&!visible(),'opening undone')
   commit();assert(!touch.exists(ch.key)&&!I.stats.windows)
   if(y===199&&dress==='underwear'){
    const u=ring.trace,part=trace=>({...ring,x:trace[0][0],y:trace[0][1],trace})
    commit(part(u.slice(0,22)),part(u.slice(21)))
    assert.equal(t.stats.loops,1);assert(visible())
    commit()
    const other=track(329,148,11,11)
    commit(other,ring)
    assert.equal(t.stats.loops,2)
    assert(visible()&&t.through(pick(329,148),c.camera))
    commit()
   }
   console.log('OK',dress,y,'island samples',excised,'clearance',ch.r.toFixed(2))
  }
 }
}
