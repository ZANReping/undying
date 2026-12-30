// node tests/continuity.cjs --inner-walls
{
 const V=THREE.Vector3,{interior:I,face,eyes,organs}=a.patient
 const neck={id:0,p:0,cut:true,i:7,neck:true,r:11.8,y:neckLine,x:314}
 const cut=y=>({...trunkSite({region:3,y}),p:y<174?3:4,i:7,cut:true})
 const mid=cut(191),upper=cut(156)
 function install(marks){
  s.marks=marks;markRevision++;rebuildRig()
  for(let i=0;i<4;i++)simulate()
  a.render(200);a.scene.updateMatrixWorld(true)
 }

 const at=(p,d,x=0,y=0,r=.31)=>{
  const v=p.o.clone().addScaledVector(p.n,-d).addScaledVector(p.x,x).addScaledVector(p.y,y)
  return I.sample(v.x,v.y,v.z,r,p.head,p.key)
 }
 s.motion=false;s.detail=true;s.loose={};s.outfit='gym'
 install([])
 assert(!I.find('leftEye')&&!I.find('rightEye')&&!I.find('vault'))
 // Independent scene-space rays verify both moving arches, local tongue
 // displacement, and the deeper palate on the same line through the lips.
 const jaw=a.patient.dentition,A0=new V(),B0=new V(),C0=new V(),out0=new V()
 const oral=new Set()
 for(const gap of [.28,.49,.77,.96]){
  face.inlet=gap
  a.render(330+1100*gap)
  const m=I.find('mouth')
  assert(m&&at(m,1).depth===0)
  const inv=a.patient.skull.matrix.clone().invert()
  const into=m.n.clone().transformDirection(inv).negate()
  for(const u of [-.42,0,.42])for(const v of [-.65,0,.65]){
   const x=u*m.rx,y=v*m.ry
   const q=m.o.clone().addScaledVector(m.x,x).addScaledVector(m.y,y).applyMatrix4(inv)
   const h=at(m,0,x,y,.2)
   let closest=m.limit,key=null
   for(const [obj,id] of [[jaw.mesh,'teeth'],[jaw.vestibule.cavity,null],[jaw.vestibule.tongue,'tongue']]){
    obj.updateMatrix()
    const from=id==='teeth'?4:0,ray=new THREE.Ray(q.clone().addScaledVector(into,-from),into)
    const g=obj.geometry,P=g.attributes.position,F=g.index.array
    for(let i=0;i<F.length;i+=3){
     const a=A0.fromBufferAttribute(P,F[i]).applyMatrix4(obj.matrix)
     const b=B0.fromBufferAttribute(P,F[i+1]).applyMatrix4(obj.matrix)
     const c=C0.fromBufferAttribute(P,F[i+2]).applyMatrix4(obj.matrix)
     if(ray.intersectTriangle(a,b,c,false,out0)){
      const d=out0.distanceTo(ray.origin)-from
      if(d<closest){closest=d;key=id}
     }
    }
   }
   assert(h&&Math.abs(h.limit-closest)<.001&&h.solid===key,'oral ray '+[gap,x,y,closest,key,h?.limit,h?.solid])
   oral.add(key)
  }
 }
 assert(oral.has(null)&&oral.has('tongue')&&oral.has('teeth'))
 face.inlet=0;face.open=0
 eyes.parts[0].held=true;I.refresh()
 const orbit=I.find(eyes.parts[0].key)
 assert(orbit&&at(orbit,3).layer==='interior')
 assert(!I.find(eyes.parts[1].key))
 assert(at(orbit,orbit.limit).depth>.23)
 const opening=at(orbit,0,0,.6,.32).clearance
 face.eyes[0]=.6;I.refresh()
 assert(at(orbit,0,0,1,.32).clearance<opening*.61)
 face.eyes[0]=1;I.refresh()
 assert(!at(orbit,0,0,0,.32)&&I.travel(orbit,orbit.o,orbit.n,.32,9)===0)
 assert(at(orbit,4).layer==='interior')
 face.eyes[0]=0;I.refresh()
 assert(Math.abs(at(orbit,0,0,.6,.32).clearance-opening)<.001)
 eyes.parts[0].held=false;I.refresh()
 assert(!I.find(eyes.parts[0].key))
 install([{p:0,id:0,y:vaultY,crown:true,cut:true}])
 const vault=I.find('vault')
 assert(at(vault,6,10).solid==='leftBrain'&&at(vault,6,-10).solid==='rightBrain')
 // Compare the two independent projected layers against real ray
 // intersections in skull space. Neither may use the cap's old height.
 for(const ux of [-10,10]){
  const x=Math.round((ux+vaultFit.x)*2)/2,z=Math.round(vaultFit.z*2)/2
  const ray=new THREE.Ray(new V(x,-60,z),new V(0,1,0))
  const key=ux<0?'rightBrain':'leftBrain',g=a.patient.cranial.fitted.layers[key].geometry
  const P=g.attributes.position,F=g.index.array,A=new V(),B=new V(),C=new V(),out=new V()
  let closest=Infinity
  for(let i=0;i<F.length;i+=3){
   if(ray.intersectTriangle(A.fromBufferAttribute(P,F[i]),B.fromBufferAttribute(P,F[i+1]),C.fromBufferAttribute(P,F[i+2]),false,out))
    closest=Math.min(closest,out.y-cranialLip)
  }
  const h=at(vault,0,ux)
  assert(Math.abs(h.limit-closest)<.01&&closest<0&&h.layer==='contents')
  assert(h.depth>0&&I.travel(vault,vault.o.clone().addScaledVector(vault.x,ux),vault.n,.5,17)===0)
 }
 s.sectionOrgans=false;a.render(330)
 const skullLayers=a.patient.cranial.fitted.layers
 assert(!skullLayers.leftBrain.visible&&!skullLayers.rightBrain.visible&&skullLayers.base.visible)
 assert(!a.patient.cranial.pick({cranial:'rightBrain'}))
 assert(at(vault,1,-10).depth>0)
 s.sectionOrgans=true;a.render(430)
 assert(skullLayers.rightBrain.visible)
 const lifted=a.patient.cranial.cerebrum('leftBrain')
 lifted.held=true;I.refresh()
 assert(at(vault,1,10).depth===0&&at(vault,1,-10).depth>0)
 lifted.held=false
 s.loose.leftBrain={gone:true};I.refresh()
 assert(at(vault,6,10).depth===0&&at(vault,6,-10).depth>0)
 delete s.loose.leftBrain
 console.log('OK mouth, separate orbits and independent vault contents')
 install([neck,mid,upper])
 assert.equal(I.ports.filter(p=>p.slice!=null).length,4)
 for(const k of [false,true]){
  const t=I.find('trachea'+k),e=I.find('oesophagus'+k)
  assert(t&&e&&e.r<t.r&&t.head===!k)
  // Read the midpoints directly from the posed geometry. The lower
  // courses bend away from the entry normal, even after a turnover.
  const surface=a.patient.throat.sockets[+k],skin=surface.geometry.attributes.position
  function center(p,row){
   const base=p===t?0:53*(31+7+5)+3*31*8
   const v=new V(),sample=new V()
   for(let j=0;j<52;j++)v.add(sample.fromBufferAttribute(skin,base+53*row+j))
   return v.divideScalar(52).applyMatrix4(surface.matrix)
  }
  function inside(p,point,r){return I.sample(point.x,point.y,point.z,r,p.head,p.key)}
  for(const p of [t,e]){
   for(let j=1;j<29;j++){
    const q=center(p,j),h=inside(p,q,.24)
    assert(h&&h.layer==='interior'&&h.clearance>p.r*.8,p.key+' row '+j)
   }
   assert.equal(inside(p,center(p,30),.26).layer,'base')
   const v=p.o.clone().sub(center(p,30)).normalize(),reach=I.travel(p,p.o,v,.28,14)
   assert(k?reach>I.travel(p,p.o,p.n,.28,14)+1:reach>10)
  }
  assert(at(t,0,0,0,t.r+1).layer==='rim')
  assert(inside(t,center(t,12),t.r+.3).layer==='rim','oversized sphere slipped through a narrow passage')
  const wall=inside(t,center(t,12).addScaledVector(t.x,t.rx*.89),.54)
  assert(wall&&wall.layer==='wall'&&wall.normal.dot(t.x)<-.89)
  const along=t.o.clone().sub(center(t,30)).normalize()
  const tilt=along.clone().addScaledVector(t.x,.8).normalize()
  assert(I.travel(t,t.o,tilt,.7,8)<I.travel(t,t.o,along,.7,8))
  assert(I.travel(t,t.o,t.n,t.rx*1.5,8)<1)
 }
 let freed=0
 for(const p of I.ports.filter(p=>p.slice!=null)){
  const a=at(p,0,0),solid=a?.solid,limit=a?.limit
  if(!solid||!Number.isFinite(limit)||limit>=p.depth-1)continue
  const part=organs.parts.find(q=>q.key===solid)
  assert(part)
  assert(at(p,limit).layer==='contents')
  part.held=true;I.refresh()
  const extra=at(p,0).limit
  if(extra>limit+.3)freed++
  part.held=false;I.refresh()
  assert.equal(at(p,0).limit,limit)
 }
 assert(freed>0,'removing internal support did not release a column')
 const aim=new V(1,.62,.37).normalize()
 for(const theta of [0,1.17,2.29,Math.PI]){
  trunk.upper.frame.q.setFromAxisAngle(aim,theta)
  trunk.upper.z=56;refreshFrame(trunk.upper)
  a.render(430+theta*320)
  const p=I.find('tracheatrue')
  const point=p.o.clone().addScaledVector(p.n,-.73)
  const r=I.sample(...point.toArray(),.23,false,p.key)
  assert(r&&r.clearance>.9)
 }
 s.detail=false
 a.render(1720)
 assert(!a.patient.throat.sockets[1].visible&&I.find('oesophagustrue'))
 s.detail=true
 trunk.upper.frame.q.identity();trunk.upper.z=0;refreshFrame(trunk.upper)
 console.log('OK bilateral cut passages, wall normals, oblique sweep and',freed,'released columns')
 install([])
 assert(!I.ports.some(p=>p.slice||p.kind==='vault'||p.kind==='airway'))
}
{
 const {tissue:t,organs}=a.patient,wall=organs.wall,c=a.controls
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
 for(const dress of ['gym']){
  s.outfit=dress
  for(const [x,y,rx,ry] of [[314,199,14,12]]){
   commit()
   const ring=track(x,y,rx,ry),mid=pick(x,y)

   commit(ring)
   for(let j=0;j<7;j++)simulate()
   a.render(1850)
   const I=a.patient.interior,props=a.ward.props,V=THREE.Vector3
   const q=I.ports.find(p=>p.kind==='window')
   const pt=q.o.clone()
   const h=I.sample(...pt.toArray(),1,false)

   assert(h&&h.clearance>5&&h.solid)
   const stop=h.limit,drop=new THREE.Group()
   drop.position.copy(pt).addScaledVector(q.n,10)
   const u=props.add('test','sphere',drop,{shapes:[{size:[2,2,2],capsule:true}],record:true})
   props.sync(u);props.wake(u)
   let min=Infinity,max=-Infinity
   for(let j=0;j<55;j++){
    props.tick()
    if(j<26)continue
    const inward=pt.clone().sub(u.pos).dot(q.n)
    min=Math.min(min,inward);max=Math.max(max,inward)
   }
   assert(Math.abs(max+1-stop)<.08&&max-min<.04,'free item unstable at internal contact')
   const data={}
   props.write(data)
   const seat=data.contents[u.key].bearing.seat
   assert(u.sleep&&seat.index===0&&seat.limit===stop)
   props.read(JSON.parse(JSON.stringify(data)))
   props.tick()
   assert(u.sleep&&u.seat.key===seat.key)
   const part=organs.parts.find(x=>x.key===I.sample(...pt.toArray(),1,false).solid)
   part.held=true;I.refresh()
   const next=I.sample(...pt.toArray(),1,false).limit
   props.tick()
   assert(!u.sleep&&next>stop+1,'lost support failed to wake the load')
   for(let j=0;j<39;j++)props.tick()
   assert(u.sleep&&Math.abs(pt.clone().sub(u.pos).dot(q.n)+1-next)<.08)
   part.held=false;I.refresh()
   for(let j=0;j<32;j++)props.tick()
   assert(u.sleep&&Math.abs(pt.clone().sub(u.pos).dot(q.n)+1-stop)<.08)
   // Move farther in one tick than the thickness of a side wall.
   // The load must stop and then return through the original opening.
   const seatPoint=u.pos.clone().addScaledVector(q.n,5)
   u.pos.copy(seatPoint);props.sync(u)
   props.begin(u,u.pos)
   const target=seatPoint.clone().addScaledVector(q.y,36)
   props.move(...target.toArray())
   for(let j=0;j<21;j++)props.tick()
   const side=I.sample(...u.pos.toArray(),1,false)
   assert(side&&side.clearance>=.97&&side.clearance<=1.06)
   assert(u.pos.distanceTo(seatPoint)>6&&u.pos.distanceTo(target)>10)
   props.move(...seatPoint.toArray())
   for(let j=0;j<21;j++)props.tick()
   assert(u.pos.distanceTo(seatPoint)<.6,'cannot slide back along a wall')
   target.copy(pt).addScaledVector(q.n,9)
   props.move(...target.toArray())
   for(let j=0;j<21;j++)props.tick()
   assert(u.pos.distanceTo(target)<.6,'rim captured an outgoing item')
   props.release(false);props.remove(u)
   console.log('OK fast lateral drag, wall contact, return and clear exit')
   // An already sleeping sphere must not remain parked in empty
   // space. Healing should release it on the side it entered from.
   commit()
   const ball=props.add('rested','sphere',drop,{shapes:[{size:[2,2,2],capsule:true}],record:true})
   ball.pos.copy(pt).addScaledVector(q.n,10)
   props.sync(ball);props.wake(ball)
   for(let j=0;j<75;j++)props.tick()
   const top=ball.pos.z
   assert(ball.sleep&&ball.support?.v.g.tag==='trunk')
   commit(ring);props.tick()
   assert(!ball.sleep&&ball.pos.z<top,'missed a new opening beneath a resting sphere')
   for(let j=0;j<55;j++)props.tick()
   assert(ball.sleep&&ball.pos.z<top-4&&ball.seat?.index>=0)
   const saved={}
   props.write(saved);props.read(JSON.parse(JSON.stringify(saved)))
   props.tick()
   assert(ball.sleep)
   commit()
   for(let j=0;j<55;j++)props.tick()
   assert(ball.sleep&&Math.abs(ball.pos.z-top)<.17,'closed wall displaced sphere through the opposite side')
   props.remove(ball)
   console.log('OK sleeping at surface, opening, reloading and closing on original side')
   console.log('OK reload / extraction / return, floor',stop.toFixed(2),next.toFixed(2),stop.toFixed(2))
   console.log('OK real moving sphere settled under gravity',max.toFixed(2),'inside surface')
  }
 }
}
{
 const I=a.patient.interior,t=a.patient.tissue,c=a.controls
 const touch=makeTouchPoints(THREE,a.model,a.patient,a.loose,a.ward)
 const probes=makeProbes(THREE,a.model,a.patient,a.ward.props,c,touch)
 s.outfit='gym';s.motion=false;s.detail=true;s.loose={}
 let time=2980,count=0
 function render(){a.render(time+=55);a.scene.updateMatrixWorld(true)}
 function install(...marks){s.marks=marks;markRevision++;render()}
 function pick(x,y){
  c.reset(true);c.state.distance=215;c.state.center.set(x,-y,31);c.place()
  return c.hit(313.5,313.5)
 }
 for(const [x,y] of [[314,198],[326,151]]){
  install()
  const q=pick(x,y),w=q.world.clone()
  const trace=Array.from({length:17},(_,i)=>pick(x,y+2*i-16)).map(p=>[p.x,p.y,p.depthZ,1])
  const m={i:0,p:q.p,region:3,x:q.x,y:q.y,spatial:true,trace,...surfaceLayer(q)}
  const at=r=>I.sample(w.x,-w.y,w.z,r,false)
  install({...m,trace:trace.map(p=>[...p.slice(0,3),.48]),spread:1})
  assert(!at(.3),'a shallow mark must retain the exterior support')
  install(m)
  function draw(width){t.openings.deform(m,width);render();return at(.2).clearance}
  const narrow=draw(.08)
  const wide=draw(.52)
  assert(wide>narrow+1.5,'width frozen at the first drag event')
  const point=pick(x,y)
  const cfg={...workDefaults[18],diameter:1.6,depth:99}
  const p=probes.place(0,0,point,cfg)
  assert(p.socket&&p.socket.key.startsWith('window-')&&p.depth>1)
  const widest=draw(.98)
  probes.follow()
  assert(widest>narrow+2.5&&p.socket&&p.depth>1&&p.depth<=at(.2).limit+.5,'inlet lost during widening')
  assert(I.ports.length>=14)
  for(let j=0;j<960;j++){
   const x=w.x+21*Math.cos(.7304*j),y=-w.y+16*Math.sin(.349*j),z=w.z+13*Math.cos(.331*j)
   const r=[0,.3,1.4,2.9,5.7,6.03][j%6]
   let best=-Infinity,target
   for(const p of I.ports){
    const h=I.sample(x,y,z,r,false,p.key)
    if(h&&h.clearance>best){best=h.clearance;target=p}
   }
   const h=I.sample(x,y,z,r,false)
   assert.strictEqual(h?.port?.key,target?.key)
   count++
  }
  const folded=draw(.12)
  assert(folded<wide-1&&folded>0)
  t.openings.end(true);render()
  install({...m,sutures:[{t:.5,span:.5}]})
  probes.follow()
  assert(!at(.3)&&!p.socket&&!p.fixed,'healed gap still took the load')
  probes.remove()
  console.log('OK live width, closure and probe',y,[narrow,wide,widest,folded].map(x=>+x.toFixed(1)))
 }
 install()
 assert(!I.stats.body)
 console.log('OK indexed vs full contact scan,',count,'queries')
}
