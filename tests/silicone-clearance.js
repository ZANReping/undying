// node tests/continuity.cjs --silicone-clearance [--pads | --sweep]
// Test the final bent mesh independently of the runtime support code.
// Only inspect the selected limb or the pelvic ring and upper thighs.
{
 const T=THREE,V=T.Vector3,group=new T.Group(),patient=a.patient
 const points=makeTouchPoints(T,group,patient,a.loose,a.ward)
 const tool=makeSilicone(T,group,patient,points,a.loose)
 const cfg={...workDefaults[25],natural:true,depth:71,stroke:57,degree:87,auto:false}
 Object.assign(s,{outfit:'none',tights:0,footwear:barePair(),motion:true,loose:{},marks:[]})
 a.ward.syncEquipment();resetCarrier()
 let time=1000,poses=0,samples=0,faces=0,pairs=0
 function step(n){
  for(let i=0;i<n;i++){simulate();tool.prepare();a.render(time+=71);tool.follow(time)}
 }
 function apply(marks){s.marks=marks;markRevision++;rebuildRig();step(3)}
 apply([])
 const inv=new T.Quaternion(),r=new V(),bind=g.attributes.bindPoint
 const skin=patient.surfaceIndex
 // A round surface can pierce the middle of a flat triangle even
 // when all of its vertices are clear. Cast the finite edges of
 // both triangles, independently of the projected support solver.
 const ray=new T.Ray(),hit=new V(),body=[new V(),new V(),new V()],prop=body.map(()=>new V())
 const bounds=new T.Box3(),box=new T.Box3(),other=new T.Box3()
 function crosses(a,b,from){
  for(let i=0;i<3;i++){
   ray.origin.copy(a[i]);ray.direction.subVectors(a[(i+1)%3],a[i])
   if(ray.intersectTriangle(b[0],b[1],b[2],false,hit)&&hit.z>from&&
      hit.distanceToSquared(a[i])<ray.direction.lengthSq())return true
  }
  return false
 }
 function checkFaces(m,c,bins){
  const index=skin.triangles,P=m.geometry.attributes.position,I=m.geometry.index.array
  const from=c.id?-Infinity:c.amount+3
  bounds.setFromBufferAttribute(P)
  for(const bin of skin.bins()){
   if(c.id?bin.id!==c.id:![3,5,6].includes(bin.id)||bin.material.max.y<=260||bin.material.min.y>=356)continue
   for(const j of bin.list){
    const y=bind.getY(index[j])
    if(c.id?y<joints[c.id][2]:y<253||y>362)continue
    for(let u=0;u<3;u++)body[u].fromBufferAttribute(position,index[j+u]).sub(m.position).applyQuaternion(inv)
    box.setFromPoints(body)
    if(box.max.z<from||!bounds.intersectsBox(box))continue
    faces++
    const last=Math.floor(2*box.max.z)
    for(let k=Math.floor(2*box.min.z);k<=last;k++){
     const row=bins.get(k)
     if(!row)continue
     for(const i of row){
      for(let u=0;u<3;u++)prop[u].fromBufferAttribute(P,I[i+u])
      other.setFromPoints(prop)
      if(!box.intersectsBox(other)||Math.floor(2*Math.max(box.min.z,other.min.z))!==k)continue
      pairs++
      if(crosses(body,prop,from)||crosses(prop,body,from))
       assert.fail('triangle crossing '+[c.key,poses,index[j],cfg.degree,cfg.depth,cfg.stroke])
     }
    }
   }
  }
 }
 // Ray parity along local X. The renderer does not run. Use every
 // triangle including the flared base, the fillet and the return edge.
 function sample(){
  const m=tool.mesh,c=tool.current
  assert(c&&m.visible)
  poses++
  inv.copy(m.quaternion).invert()
  const P=m.geometry.attributes.position.array,I=m.geometry.index.array
  const bins=new Map()
  for(let j=0;j<I.length;j+=3){
   const a=P[I[j]*3+2],b=P[I[j+1]*3+2],d=P[I[j+2]*3+2]
   for(let i=Math.floor(2*Math.min(a,b,d));i<=2*Math.max(a,b,d);i++){
    if(!bins.has(i))bins.set(i,[])
    bins.get(i).push(j)
   }
  }
  checkFaces(m,c,bins)
  return v=>{
   r.fromBufferAttribute(position,v).sub(m.position).applyQuaternion(inv)
   // Treat the inserted length and the soft rim separately in live-canal.
   if(!c.id&&r.z<c.amount+3)return
   const row=bins.get(Math.floor(r.z*2))
   if(!row)return
   samples++
   let hits=0
   for(const j of row){
    const a=I[j]*3,b=I[j+1]*3,d=I[j+2]*3
    const A=P[a+1],B=P[b+1],C=P[d+1],Y=r.y
    if(A>Y&&B>Y&&C>Y||A<Y&&B<Y&&C<Y)continue
    const by=B-A,cy=C-A,dy=Y-A,dz=r.z-P[a+2]
    const bz=P[b+2]-P[a+2],cz=P[d+2]-P[a+2]
    const det=by*cz-cy*bz
    if(!det)continue
    const u=(dy*cz-dz*cy)/det,w=(by*dz-bz*dy)/det
    if(u<0||w<0||u+w>1)continue
    if(P[a]+u*(P[b]-P[a])+w*(P[d]-P[a])>r.x)hits++
   }
   if(hits%2)assert.fail('inside tool '+[c.key,poses,v,cfg.degree,cfg.depth,cfg.stroke])
  }
 }
 if(process.argv.includes('--pads')){
  const {handStart,handCount,footStart,footCount}=scanRefinement
  for(const id of [1,2,5,6]){
   const k=(id<3?'hand':'foot')+id
   const count=(id<3?handCount:footCount)/2
   const first=id<3?handStart+(id-1)*count:footStart+(id-5)*count
   for(cfg.natural of [false,true])for(const split of [false,true]){
    const mark={p:id,id,i:7,cut:true,...cutSite(id,joints[id][2])}
    apply(split?[mark]:[])
    assert(tool.attach(k,cfg));step(4)
    for(cfg.degree of [0,50,100])for(const value of [0,25,50,75,100]){
     tool.resize();tool.stroke(value)
     for(let i=0;i<12;i++){
      simulate()
      if(i%4===3){tool.prepare();a.render(time+=68);tool.follow(time)}
     }
     const check=sample()
     for(let i=first;i<first+count;i++)check(i)
    }
    tool.remove()
   }
  }
  assert.equal(poses,240)
 }else{
  const sweep=process.argv.includes('--sweep'),D=Math.PI/180,d=trunk.upper
  const set=(id,n,v)=>{
   n.px=n.x=v.x;n.py=n.y=v.y;n.lift=n.prevLift=v.z-bindHeight(id,n)
   n.z=n.liftV=n.vz=0
  }
  function leg(id,flex,spread){
   const c=rig[id].main,n=c.nodes[0],v=bodyPoint(new V(),d,n.bx,n.by,bindHeight(id,n))
   set(id,n,v)
   for(const [i,e] of c.edges.entries()){
    const pitch=D*(i?.3*flex:flex),yaw=D*spread*(i?.2:1)
    const axis=bodyVector(new V(),d,side(id)*Math.sin(yaw),Math.cos(yaw)*Math.cos(pitch),
     Math.cos(yaw)*Math.sin(pitch),false,278)
    set(id,e.b,v.addScaledVector(axis,e.len))
   }
  }
  function load(n){
   while(n--){bodyTissue.startLoads();bodyTissue.resolveLoads();bodyTissue.advance()}
  }
  function inspect(){
   const check=sample(),seen=new Set()
   for(const bin of skin.bins()){
    if(![3,5,6].includes(bin.id)||bin.material.max.y<=260||bin.material.min.y>=356)continue
    for(const k of bin.list){
     const i=skin.triangles[k]
     if(seen.has(i)||bind.getY(i)<253||bind.getY(i)>362)continue
     seen.add(i);check(i)
    }
   }
  }
  const tests=[[0,0,0,0],[0,-8,0,-8],[0,12,0,12],[20,0,14,0],[60,12,65,12],[70,0,86,0],
   [100,16,120,10],[0,30,0,15],[80,30,0,0],[36,10,0,0],[14,-22,0,-10]]
  Object.assign(s,{physicsSleep:false,roomHidden:{bed:true}})
  a.ward.syncEquipment();apply([])
  for(cfg.natural of [false,true]){
   cfg.degree=100;assert(tool.attach('vagina',cfg));step(3)
   for(const tilt of [0,90,180,-90]){
    let seed=53+47*(95+tilt)+827*cfg.natural
    const pick=span=>Math.round((seed=seed*48271%2147483647)/2147483647*span)
    function randomPose(i){
     const left=pick(i%2?65:138)-10,right=pick(i%3?85:138)-10
     return [left,pick(70)-20,right,pick(70)-20]
    }
    for(let i=0;i<(sweep?98:tests.length);i++){
     const [f1,a1,f2,a2]=sweep?randomPose(i):tests[i]
     if(sweep)cfg.degree=pick(100)
     d.frame.q.setFromAxisAngle(new V(0,1,0),tilt*D)
     d.z=245;refreshFrame(d)
     leg(5,f1,a1);leg(6,f2,a2)
     bodyTissue.reset();load(22);restIsland.epoch++
     for(const value of sweep?[pick(100)]:[5,45,75,100]){
      tool.stroke(value);tool.pose();load(4);a.render(time+=71);tool.follow(time)
      inspect()
     }
    }
   }
   tool.remove()
  }
  assert.equal(poses,sweep?784:352)
 }
 assert(samples>10000&&faces>1000&&pairs>1000)
 console.log('Mould clearance OK',{poses,samples,faces,pairs})
}
