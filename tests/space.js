// Verify persistence and floor support outside the 627-unit input chart.
{
 s.motion=true;s.detail=true;s.pain=0
 a.render(100);a.scene.updateMatrixWorld(true)
 const f=a.ward.fixtures,{supply,chart}=f.byName
 assert(f.move(supply,-271,326))
 assert(f.move(supply,-271,829))
 assert(f.move(chart,893,412))
 assert(f.move(chart,893,-297))
 assert(supply.x<0&&supply.y>790&&chart.x>840&&chart.y<0)
 const layout=f.layout()
 f.restore();assert.deepEqual(f.layout(),{})
 assert(f.restore(layout));assert.deepEqual(f.layout(),layout)
 f.move(chart,2000,-189)
 assert(chart.x+chart.hx<=wardWalk.x1+.0001)
 f.restore()
 // Exercise both a newly added loose part and a pre-existing one.
 s.loose={brain:{point:[-290,790,56],rotation:[0,0,0,1]},
          heart:{point:[948,-213,20],rotation:[0,.6,0,.8]}}
 const loose=a.loose
 loose.hydrate()
 for(let j=1;j<235;j++)loose.update(100+17*j,false)
 for(const key of ['brain','heart']){
  const b=loose.pieces.get(key)
  assert(b&&b.rest&&b.mesh.visible)
  assert(b.p.z<wardFloorZ+50&&b.p.z>wardFloorZ)
  const q=s.loose[key]
  assert.equal(q.region,key==='brain'?0:3)
  assert(q.rest&&q.point[2]<-145&&(q.point[0]<0||q.point[0]>700))
  const saved=b.p.clone()
  s.loose=JSON.parse(JSON.stringify(s.loose));loose.hydrate()
  assert(b.p.distanceTo(saved)<.001)
 }
 // The previous longitudinal clamp stopped a piece at either end of
 // the bed. Both pieces must fall even if X stays exactly centred.
 s.loose={};s.marks=[{...trunkSite({region:3,y:191}),p:4,i:7,cut:true}]
 markRevision++;rebuildRig()
 const upper=trunk.upper,lower=trunk.parts[0]
 upper.y=-412;lower.y=651
 for(let n=0;n<114;n++)integrateTrunk()
 for(const p of [upper,lower]){
  assert(p.frame.grounded&&p.z<wardFloorZ+44&&p.z>wardFloorZ)
  assert(Math.abs(p.x)<1&&Math.abs(p.y+p.frame.cy-313)<carrierRange+.01)
 }
 console.log('OK room layout and saves, loose gravity, support at both bed ends')
}
