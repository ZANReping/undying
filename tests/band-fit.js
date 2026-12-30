// node tests/continuity.cjs --band-fit [--folded | --mixed]
{
 const T=THREE,V=T.Vector3,{props}=a.ward,patient=a.patient,precision=patient.precision
 const points=makeTouchPoints(T,a.model,patient,a.loose,a.ward)
 const bonds=makeBonds(T,a.model,patient,a.loose,props,points)
 const A=g.attributes,P=position.array,N=normal.array,L=A.cinch.array
 Object.assign(s,{motion:true,detail:true,pain:0,loose:{},marks:[],bonds:[],fixings:[],outfit:'gym',footwear:barePair()})
 avatar=a
 let time=1700
 const draw=()=>{a.render(time+=16);a.scene.updateMatrixWorld(true)}
 const tick=n=>{while(n--)simulate()}
 tick(18);draw()
 const at=(id,y)=>points.closest(new V(bindX(id,y),y,19),26,r=>r===id,true)
 const neck=(y=106)=>{const c=a.controls;c.reset(true);c.state.distance=185;c.state.center.set(314,-y,18);c.place();return c.hit(313.5,313.5)}
 const digit=(id,f)=>{
  const c=rig[id].main
  let best=-1,err=Infinity
  for(let i=0;i<patient.vertexCount;i++){
   if(patient.sections.regionAt[i]!==id||precision.digitAt(id,i)!==f)continue
   const op=precision.digit({c,region:id,anchor:[i,i,i,1,0,0]})
   if(op?.f!==f)continue
   const d=Math.abs(.64-op.along)+.06*(1-normal.getZ(i))
   if(d<err){best=i;err=d}
  }
  return points.closest(new V().fromBufferAttribute(position,best),2,
    (r,i,j,k)=>r===id&&[i,j,k].every(n=>precision.digitAt(id,n)===f))
 }
 const fmt=x=>+x.toFixed(3)
 const config={strength:78,color:'#cd7011'}
 const ix=patient.surfaceIndex,ray=new T.Ray(),pt=new V(),tip=new V(),tri=new T.Triangle(),sweep=new T.Box3(),box=new T.Box3()
 const shell=new T.Ray(),end=new V()
 const before=P.slice(),n0=N.slice()
 const clean=()=>{
  bonds.restore()
  assert(!L.some(Boolean),'stale compression layer')
  assert(P.every((x,i)=>x===before[i])&&N.every((x,i)=>x===n0[i]),'restore left a dent')
 }
 // Do an independent segment/triangle test on the final deformed mesh.
 // Testing the ends alone misses a chord through a narrow curved surface.
 let edges=0,surfaces=0
 function clear(row,name,thickness=false){
  const F=ix.triangles,attr=row.mesh.geometry.attributes.position,ring=attr.count/row.cable.points.length
  ix.moved(false,false);ix.updateBounds()
  assert(row.mesh.visible&&attr.array.every(Number.isFinite))
  // The centre can be clear while the inner side is still buried.
  // Check the ring, longitudinal edge and diagonal of every drawn quad.
  function surfaceEdge(i,j,k,id){
   shell.origin.fromBufferAttribute(attr,i);end.fromBufferAttribute(attr,j)
   shell.direction.subVectors(end,shell.origin).normalize()
   surfaces++
   if(shell.intersectTriangle(tri.a,tri.b,tri.c,false,pt))
    assert(shell.origin.distanceToSquared(pt)>shell.origin.distanceToSquared(end),name+' band surface crossed '+id+' at '+k)
  }
  let nearest=Infinity
  for(const {a,b,k,r} of row.cable.spans){
   edges++
   sweep.makeEmpty().expandByPoint(a).expandByPoint(b).expandByScalar(1.3*r)
   ray.origin.copy(a);ray.direction.subVectors(b,a).normalize()
   for(const block of ix.bins()){
    if(!block.current.intersectsBox(sweep))continue
    for(const j of block.list){
     if(block.id===0&&patient.locks.field[F[j]]>0)continue
     tri.a.fromArray(P,3*F[j]);tri.b.fromArray(P,3*F[j+1]);tri.c.fromArray(P,3*F[j+2])
     box.makeEmpty().expandByPoint(tri.a).expandByPoint(tri.b).expandByPoint(tri.c)
     if(!box.intersectsBox(sweep))continue
     if(ray.intersectTriangle(tri.a,tri.b,tri.c,false,pt))
      assert(a.distanceToSquared(pt)>a.distanceToSquared(b),name+' crossed chart '+block.id+' at '+k)
     for(let i=0;i<ring;i++){
      const x=ring*k+i,y=ring*k+(i+1)%ring,z=(x+ring)%attr.count
      surfaceEdge(x,y,k,block.id);surfaceEdge(x,z,k,block.id);surfaceEdge(y,z,k,block.id)
     }
     if(thickness)for(let i=0;i<5;i++){
      pt.lerpVectors(a,b,i/5)
      tri.closestPointToPoint(pt,tip)
      nearest=Math.min(nearest,pt.distanceTo(tip)/r)
     }
    }
   }
  }
  if(thickness)assert(nearest>.83,name+' buried the tube '+nearest)
 }
 function pressure(){
  let push=0,lip=0,hot=0
  for(let i=1;i<L.length;i+=2){
   if(!L[i])continue
   const j=3*(i-1)/2
   const h=(before[j]-P[j])*n0[j]+(before[j+1]-P[j+1])*n0[j+1]+(before[j+2]-P[j+2])*n0[j+2]
   push=Math.max(push,h);lip=Math.max(lip,-h);hot=Math.max(hot,L[i])
  }
  return {push,lip,hot}
 }
 function postures(){
  const U=a.controls.postures
  for(const wear of ['gym','sailor']){
   U.release()
   for(const id of ids)delete rig[id]
   Object.assign(s,{outfit:wear,marks:[],health:100,pain:0,loose:{},footwear:barePair(),motion:true,roomHidden:{bed:false}})
   markRevision++;a.ward.syncEquipment();resetCarrier();rebuildRig(true);tick(12);draw()
   const q=neck(),links=[
    ['neck',q,q],['neck/arm',q,at(1,224)],['cross-arm',at(1,190),at(2,215)],
    ['legs',at(5,424),at(6,430)],['hand',digit(1,0),digit(1,3)]]
   for(const kind of ['rest','kneel','seiza','cross','stand']){
    if(kind!=='rest'){
     assert(U.start(kind,false,true))
     const duration=U.active.steps+58
     for(let j=0;j<duration;j++){simulate();if(j%18===0)draw()}
     draw()
    }
    for(const [name,u,v] of links){
     assert(u&&v)
     bonds.put(13,u,config);bonds.put(13,v,config);bonds.pose(false)
     const row=bonds.pins[0]
     assert(row?.data?.b||row?.data?.loop)
     clear(row,wear+' '+kind+' '+name)
     bonds.restore();assert(bonds.undo(13))
    }
   }
  }
  assert.equal(edges,2*5*5*72)
  console.log('OK',edges,'segments,',surfaces,'edge tests, five poses in both clothing meshes')
 }
 function sweepObjects(){
  s.selected=13
  function anchor(name,x,y,z){
   const group=new T.Group()
   group.position.set(x,y,z)
   const item=props.add(name,name,group,{kind:'rod',mass:.45,shapes:[{size:[6,6,6],capsule:true}]})
   props.fixed(item,true)
   return item
  }
  const pick=item=>({item,world:new V(item.pos.x,-item.pos.y,item.pos.z+3)})
  function move(item,x,y,z){
   item.pos.set(x,y,z)
   props.sync(item)
   item.group.updateMatrixWorld(true)
  }
  function link(one,two){
   for(const end of [one,two])bonds.put(13,end,config)
   bonds.pose(false)
   const row=bonds.pins[0]
   assert(row?.active&&row.data.b&&row.mesh.visible)
   return row
  }
  function release(){
   bonds.restore()
   assert(bonds.undo(13)&&!s.bonds.length)
   assert(!L.some(Boolean))
  }
  // The span can cross skin even when neither end is on the body.
  const left=anchor('band-left',146,144,49),right=anchor('band-right',475,144,49)
  const pair=link(pick(left),pick(right))
  for(const z of [-19,-6,8,19])for(let j=0;j<12;j++){
   move(left,146,55+45*j,z);move(right,475,55+45*j,z)
   bonds.restore();bonds.pose(false)
   clear(pair,'two props '+[j,z])
  }
  move(left,146,791,80);move(right,475,791,80)
  bonds.restore();bonds.pose(false)
  assert(!pair.cable.fitted,'distant props still requested skin fitting')
  release();props.remove(left);props.remove(right)
  const fixed=anchor('moving-pin',142,182,47)
  const sites=[neck(),at(1,232),at(5,414),digit(2,2),digit(1,1),digit(5,0),at(2,192),at(6,335)]
  for(const [i,site] of sites.entries()){
   const row=link(site,pick(fixed))
   for(let j=0;j<18;j++){
    const t=j*Math.PI/9
    move(fixed,306+197*Math.cos(t),265+246*Math.sin(t),12+81*(.55+.444*Math.sin(t*3)))
    bonds.restore();bonds.pose(false)
    clear(row,'orbit '+[i,j])
   }
   release()
  }
  // Repeat the same motion relative to a still and a responding
  // character, and with the skin as either end of the closed cord.
  for(const live of [false,true]){
   move(fixed,142,182,47)
   for(const [i,site] of sites.slice(0,4).entries())for(const back of [false,true]){
    const pin=pick(fixed),row=back?link(pin,site):link(site,pin)
    for(let j=0;j<24;j++){
     const t=back?1-j/23:j/23
     move(fixed,142+271*t,182+112*t,47+76*Math.sin(Math.PI*t))
     if(live){simulate();draw()}
     else{bonds.restore();bonds.pose(false)}
     assert(row.active&&Number.isFinite(row.cable.arc))
     clear(row,'sweep '+[live,i,back,j])
    }
    release()
   }
  }
  props.remove(fixed)
  assert.equal(edges,(4*12+8*18+2*4*2*24)*72)
  console.log('OK',edges,'segments,',surfaces,'edge tests, static and moving props')
 }
 function bend(row){
  // Apply loads at the forehead. Check the plateaus and the return to
  // rest against both sides of the same seam, including the moving jaw.
  const h=spine.head
  trunk.upper.z=130
  for(const [dx,dy] of [[0,-48],[0,54],[23,-30],[-22,29]]){
   const v=new V()
   placeHeadPoint(v,headPose(),0,0,32)
   grab={c:spine,n:h,spatial:true,world:new V(v.x,-v.y,v.z),x:h.x+dx,y:h.y+dy,
    startX:h.x,startY:h.y,height:0,zero:0,roll:0}
   for(let j=0;j<82;j++){
    if(j===35)grab=null
    integrateSpine()
    faceState.orientation=Math.atan2(h.x-spine.neck.x,spine.neck.y-h.y)
    if(j!==17&&j!==34&&j!==79)continue
    draw()
    if(j===34)assert(headPose(true).tilt*Math.sign(-dy)>.49,'head did not bend')
    clear(row,'neck bend '+[s.outfit,dx,dy,j])
   }
  }
 }
 assert.doesNotMatch(bonds.put(13,neck(91),config),/已套住|再次点颈部/,'wrongly accepted face')
 assert(!bonds.first)
 if(process.argv.includes('--folded'))postures()
 else if(process.argv.includes('--mixed'))sweepObjects()
 else exercise()
 function exercise(){
  const throat=neck()
  assert(throat?.anchor&&neckBandTarget(throat))
  // A second tap on the neck completes a standalone loop. A single
  // tap remains a temporary preview and never writes to a save.
  bonds.put(13,throat,config)
  assert(bonds.first?.a.neck&&!s.bonds.length)
  bonds.pose(false);clear(bonds.first,'preview',true);clean()
  bonds.put(13,throat,config)
  assert(!bonds.first&&s.bonds.length===1&&s.bonds[0].loop)
  let row=bonds.pins[0]
  bonds.adjust(13,{...config,strength:10});bonds.pose(false)
  const soft=pressure(),arc=row.cable.arc
  clean()
  bonds.adjust(13,{...config,strength:100});bonds.pose(false)
  const taut=pressure()
  clear(row,'neck',true)
  assert(taut.push>soft.push*1.3&&taut.hot>soft.hot&&taut.lip>.04&&row.cable.arc<arc)
  console.log('neck pressure',fmt(soft.push),fmt(taut.push),'raised rim',fmt(taut.lip))
  s.bonds=JSON.parse(JSON.stringify(s.bonds))
  clean();bonds.pose(false);row=bonds.pins[0]
  assert(row.a.neck&&row.data.loop&&row.mesh.visible)
  const edit=bonds.detach(row)
  clean();bonds.reattach(edit);bonds.pose(false);clear(bonds.pins[0],'reattach')
  assert(bonds.undo(13));clean()
  const pair=(q,r)=>{
   bonds.put(13,q,config);bonds.put(13,r,config)
   const row=bonds.pins.at(-1)
   bonds.pose(false)
   assert(row.active&&row.a.wrap&&row.b.wrap)
   return row
  }
  for(const [key,u,v] of [
   ['wrist',at(1,240),at(2,240)],['arm',at(1,166),at(2,166)],
   ['legs',at(5,421),at(6,421)],['thighs',at(5,326),at(6,326)],
   ['diagonal',at(1,201),at(6,408)],['neck to wrist',throat,at(1,251)],
   ['neck to ankle',throat,at(5,520)],
   ['fingers',digit(1,1),digit(1,3)],['thumb',digit(1,0),digit(1,4)],
   ['toes',digit(6,0),digit(6,2)]]){
   row=pair(u,v)
   clear(row,key,true)
   const imprint=pressure()
   assert(imprint.push>.1&&imprint.lip>.005)
   const first=row.mesh.geometry.attributes.position.array.slice()
   clean();bonds.pose(false)
   assert(first.every((v,i)=>Math.abs(v-row.mesh.geometry.attributes.position.array[i])<.0001),'idle drift '+key)
   clean();bonds.undo(13)
  }
  row=pair(throat,at(1,239))
  const held=row.tension
  clean();bonds.adjust(13,{...config,strength:15});bonds.pose(false)
  assert(row.tension<held&&held>.93)
  clean();bonds.adjust(13,config);bonds.pose(false)
  const origin=row.a.wrap.c.clone()
  for(let i=0;i<48;i++){
   simulate();draw()
   assert(row.active&&Number.isFinite(row.cable.arc))
   if(i%12===0)clear(row,'moving neck')
  }
  assert(row.a.wrap.c.distanceTo(origin)>.05)
  bonds.undo(13);draw()
  assert(!L.some(Boolean)&&!s.bonds.length)
  // The original sailor scan has a different collar and hair mask.
  for(const wear of ['gym','sailor']){
   for(const id of ids)delete rig[id]
   s.outfit=wear;markRevision++;a.ward.syncEquipment()
   resetCarrier();rebuildRig(true);tick(12);draw()
   const collar=neck()
   assert.equal(collar.region,wear==='sailor'?0:3)
   bonds.put(13,collar,config);bonds.put(13,collar,config);draw()
   clear(bonds.pins[0],wear+' collar',true)
   bend(bonds.pins[0])
   assert(bonds.undo(13));draw()
  }
  console.log('OK',edges,'segments,',surfaces,'edge tests, pressure, strength, restore and reload')
 }
}
