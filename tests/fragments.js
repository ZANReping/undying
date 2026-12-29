// Local contours, detached props, adjacent digit ownership and mounted shoulders.
{
 s.motion=true;s.pain=0;s.detail=true;s.loose={};s.footwear=barePair()
 const F=a.patient.fragments,B=g.attributes.bindPoint.array
 const V=THREE.Vector3,A=g.attributes,attrs=[position,normal]
 const get=i=>new V().fromBufferAttribute(position,i)
 for(let i=0;i<27;i++)simulate()
 a.render(1200)
 const q={p:3,region:3,x:339,y:153,depthZ:32}
 assert(sawSite(q).torso)
 assert(sawSite({...q,approach:{x:-.79,z:-.57}}).lateral)
 assert(!sawSite({...q,approach:{x:.87,z:0}}).lateral)
 assert(sawSite({p:2,region:2,x:353,y:129}).rootJoint)
 assert(sawSite({p:3,region:3,x:280,y:121}).rootJoint)
 const tick=(steps=1)=>{
  markRevision++;rebuildRig()
  for(let n=0;n<steps;n++)simulate()
  a.render(1312)
  for(const m of attrs)assert(m.array.every(Number.isFinite),'bad '+m.name)
 }
 function inspect(){
  assert(F.groups.length===localCuts().length+2)
  const visible=new Set(g.index.array.subarray(0,g.drawRange.count))
  for(const p of F.groups){
   assert(p.inside.length>300,'empty cut')
   assert(p.holes.some(h=>h.nodes.length>15))
   for(const h of p.holes)for(const u of h.nodes){
    assert(get(u.v).distanceTo(get(u.rings[0].v))<.002,'open rim')
   }
   for(const j of p.duplicates.values())assert(visible.has(j))
   if(p.shoulder){
    const id=p.f.id,side=a.patient.sections.pieces.filter(t=>t.side.id===id)
    const mount=side.find(p=>!p.side.free&&p.loop.length>12)
    const free=side.find(p=>p.side.free&&p.loop.length>12)
    assert(mount&&free)
    let worst=0,count=0
    for(const u of mount.loop){
     const i=p.duplicates.get(u.skin[0].v)
     if(i===undefined)continue
     const mate=free.loop.find(q=>Math.hypot(q.x-u.x,q.z-u.z)<.001)
     if(!mate)continue
     worst=Math.max(worst,get(i).distanceTo(get(mate.skin[0].v)));count++
    }
    console.log('weld',id,count,worst.toFixed(5))
    assert(count>10&&worst<.08,'shoulder bridge')
   }
  }
  console.log(s.outfit,JSON.stringify(F.stats),'slots',a.patient.sections.stats.used)
 }
 for(const id of [1,2])s.marks.push({p:id,cut:true,i:7,...sawSite({region:id,x:314+42*side(id),y:123,p:id})})
 for(const id of [1,2,5,6])for(let f=0;f<5;f++){
  const part={id,digit:true,f,line:id<3?8:10,key:'digit'+id+'-'+f,label:'digit'}
  assert(addLocalCut(part));assert(!addLocalCut(part))
 }
 for(const dir of [1,-1])assert(addLocalCut({id:3,lateral:true,dir,key:'p'+dir,label:'side'}))
 for(const outfit of ['sailor','gym','classic','underwear']){
  s.outfit=outfit;tick(3);inspect()
  assert.equal(a.remnants.fragments.size,22)
 }
 const limb=rig[1].parts[1]
 for(const n of limb.nodes){n.px=n.x-=150;n.py=n.y+=23}
 tick(14);inspect()
 assert(a.ward.props.list.every(p=>Number.isFinite(p.pos.x+p.pos.y+p.pos.z)))
 assert(a.remnants.capture(9)===0)
 assert.equal(localCuts().length,17)
 assert.equal(a.remnants.fragments.size,17)
 s.training={retain:{active:1}}
 assert.equal(a.remnants.capture(3),2)
 assert.equal(a.remnants.items.size,2)
 s.training.retain.active=0
 a.remnants.capture()
 s.marks=[];tick()
 assert.equal(F.groups.length,0)
 assert.equal(a.remnants.fragments.size,0)
 assert.equal(a.ward.props.list.length,20)
 a.remnants.clear()
 console.log('OK 20 digits + 2 lateral contours, shoulder roots across four outfits, rejoin & retention')
 // Hit a real triangle on each oblique sleeve, then separate the
 // shoulder from the arm. Neither the stump nor the new distal
 // fragment may supply vertices to the hidden sleeve weld.
 for(const outfit of ['gym','sailor']){
  s.outfit=outfit
  s.marks=[1,2].map(id=>({p:id,cut:true,i:7,...sawSite({p:id,region:id,x:314+42*side(id),y:123})}))
  tick(3)
  a.scene.updateMatrixWorld(true)
  const {mesh,sections}=a.patient
  const marks=[]
  for(const id of [1,2]){
   const c=rig[id].parts[1]
   let q
   for(let i=0;i<g.drawRange.count;i+=3){
    const [a,b,d]=g.index.array.subarray(i,i+3)
    if(F.raised.get(a)!==id||F.capOwner.has(a))continue
    const face=new THREE.Triangle(get(a),get(b),get(d))
    if(face.getArea()<.1)continue
    q=mesh.userData.pick({face:{a,b,c:d},point:mesh.localToWorld(face.getMidpoint(new V()))})
    break
   }
   assert(q?.rootFace&&q.c===c&&c.free)
   const site=sawSite(q)
   assert(site?.armJoint&&site.id===id&&!site.joint&&site.y===149)
   assert(isolatedSite(q.p,q.y,q.c))
   assert.equal(sawSite({p:id,region:id,c,y:141,x:bindX(id,141)}).y,site.y)
   assert(!sawSite({...q,cap:{y:131}}))
   marks.push({...site,i:7,p:id,cut:true})
  }
  s.marks.push(...marks);tick(4)
  for(const id of [1,2]){
   const [,c,d]=rig[id].parts
   assert(c.free&&d.free&&c.end===d.start&&c.before.rootJoint&&c.after.armJoint)
   assert(!sawSite({p:id,region:id,c,y:138,x:bindX(id,138)}))
   for(const free of [false,true])
    assert(sections.pieces.some(p=>p.side.id===id&&p.side.y===149&&p.side.free===free&&p.loop.length>=10))
   for(const n of d.nodes){n.x+=180*side(id);n.px=n.x;n.py=n.y+=52}
  }
  a.render(2321)
  for(const p of F.groups){
   const id=p.f.id,n=rig[id].parts[1].nodes[0],v=new V(n.x,n.y,nodeHeight(id,n))
   assert(p.mounted.length>40&&p.bridge.length)
   for(let j=0;j<p.mounted.length;j+=2){
    const u=p.mounted[j]/3,w=p.mounted[j+1]/3
    assert(get(u).distanceTo(get(w))<.002&&get(u).distanceTo(v)<40)
    const normalAt=i=>new V().fromBufferAttribute(normal,i).normalize()
    assert(normalAt(u).dot(normalAt(w))>.999,'open lighting seam')
   }
  }
  s.marks=[];tick()
 }
 console.log('OK shoulder picks, secondary arm sections, independent motion and continuous shading')
}
