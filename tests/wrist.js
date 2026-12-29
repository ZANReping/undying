// node tests/continuity.cjs --wrist
{
 const {sections:sec}=a.patient,R=sec.regionAt,P=position.array,B=g.attributes.bindPoint.array
 const V=THREE.Vector3,attr=g.attributes.section
 const tick=n=>{while(n--)simulate()}
 let time=1156,maxLen=0,seen=0
 s.detail=true;s.motion=true;s.pain=0;s.footwear=barePair()
 const stats=(id,y,pose)=>{
  a.render(time+=87)
  assert.equal(sec.stats.boundaries,0)
  for(const piece of sec.pieces){
   const {id:r,free,index}=piece.side
   if(r!==id||piece.side.y<215)continue
   const c=rig[id].parts[index+Number(free)],n=free?c.nodes[0]:c.nodes.at(-1)
   const p=new V(n.x,n.y,nodeHeight(id,n))
   assert(p.distanceTo(new V().fromArray(P,3*piece.centre))<7,'rim left wrist '+pose)
   for(const point of piece.loop)for(const {v} of point.skin){
    const k=point.rings[0].v
    for(let j=0;j<3;j++)assert(Math.abs(P[v*3+j]-P[k*3+j])<.001,'open wrist '+pose)
   }
  }
  const I=g.index.array
  let peak=0,bad=0,max=[]
  for(let j=0;j<g.drawRange.count;j+=3){
   const u=I[j]
   if(R[u]!==id||B[3*u+1]<223)continue
   seen++
   for(let i=0;i<3;i++){
    const a=3*I[i+j],b=3*I[j+(i+1)%3]
    const q=(P[a]-P[b])**2+(P[a+1]-P[b+1])**2+(P[a+2]-P[b+2])**2
    if(!Number.isFinite(q))throw Error('invalid triangle '+pose)
    if(q>24**2)bad++
    if(q>peak){peak=q;max=[a/3,b/3]}
   }
  }
  peak=Math.sqrt(peak)
  if(bad||pose==='primary')console.log(s.outfit,id,y,pose,peak.toFixed(3),bad,max.join('/'))
  if(peak>24&&peak>maxLen){
   for(const i of max)console.log('  V',i,'id',R[i],'section',attr.getW(i),'bind',new V().fromBufferAttribute(g.attributes.bindPoint,i).toArray().map(t=>t.toFixed(2)).join(','),'position',new V().fromBufferAttribute(position,i).toArray().map(t=>t.toFixed(2)).join(','))
  }
  maxLen=Math.max(maxLen,peak)
 }
 const shot=(id,y,pose)=>{
  s.marks=[{...cutSite(id,y),p:id,id,i:7,cut:true,seed:38103}]
  markRevision++;rebuildRig();tick(2)
  const d=rig[id].detached,k=side(id)
  for(const n of d.nodes){
   n.x=n.px=n.bx+146*k;n.y=n.py=n.by+177
   n.z=n.vz=n.liftV=0;n.lift=54
  }
  d.roll=d.edges.at(-1).roll=1.13
  contactBounds()
  stats(id,y,pose)
 }
 for(const name of ['underwear','sailor','gym']){
  s.outfit=name
  s.marks=[];markRevision++;rebuildRig();tick(14)
  for(const id of [1,2]){
   shot(id,263,'primary')
   for(const y of [251,255,259,262.8,262.99999,263.00982666015625,263.00987,263.3,265,269,272,276])shot(id,y,'near')
  }
 }
 const T=trunk.upper
 for(const [id,x,y,z,az,roll,pitch] of [[1,0,0,98,0,Math.PI,0],[2,388,236,-137,1.58,1.25,-.22],[2,0,0,329,3.01,-1.29,.65]]){
  grab=null;s.fragments=[]
  s.marks=[{id:0,p:0,cut:true,neck:true,y:neckLine,r:11.8,x:314}]
  for(const i of ids)delete rig[i]
  resetCarrier();markRevision++;rebuildRig()
  Object.assign(T,{x,y,z});T.frame.q.setFromEuler(new THREE.Euler(pitch,roll,az,'ZXY'));refreshFrame(T)
  const p=bodyPoint(new V(),T,314,220,0)
  grab={c:spine,n:T,x,y,height:z,zero:z,spatial:true,startX:x,startY:y,roll:0,world:new V(p.x,-p.y,p.z)}
  tick(32);stats(id,z,'inverted')
  if(id===1)for(const f of [0,2,4])addLocalCut({id,digit:true,f,line:8,key:'digit'+id+'-'+f,label:'digit'})
  for(const y of [263.009831,228.55]){
   s.marks.unshift({...cutSite(id,y),p:id,id,i:7,cut:true,seed:38103})
   markRevision++;rebuildRig();stats(id,y,'cut')
   tick(1);stats(id,y,'release');tick(9);stats(id,y,'swing')
  }
  startRegrowth(id);s.fragments=[];s.marks=s.marks.filter(m=>m.id!==id);markRevision++;rebuildRig()
  const t=growing[id].start
  // Some refresh rates draw a new rig before its first fixed step.
  stats(id,z,'rebuilt')
  for(const e of rig[id].main.edges){
   const {a,b}=e
   assert(Math.hypot(a.x-b.x,a.y-b.y,nodeHeight(id,a)-nodeHeight(id,b))<1.18*e.len,'stretched new bone')
  }
  for(const step of [0,230,416,701,960,1140]){
   tick(3);updateRegrowth(t+step);stats(id,step,'growing')
  }
 }
 // The hand can swing underneath the bed. Neighbours crossing the
 // mattress outline or deep compression cutoff used to jump 65 units.
 grab=null
 s.marks=[{...cutSite(2,263),p:2,id:2,i:7,cut:true,seed:38103}]
 markRevision++;rebuildRig()
 for(const x of [417,324]){
  for(const c of rig[2].parts)for(const n of c.nodes){
   n.x=n.px=x+n.bx-385;n.y=n.py=n.by;n.lift=-89-bindHeight(2,n);n.z=0
  }
  stats(2,x,'below bed')
 }
 console.log('peak',maxLen,'triangles',seen)
 assert(maxLen<24&&seen>30000)
}
