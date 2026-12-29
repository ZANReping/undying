// node tests/continuity.cjs --chain-rest
// Detached, supported segments can share the quiet island. An impulse,
// a missing contact or a new grip must wake it before integration.
{
 const sim=simulation,r=restIsland
 Object.assign(s,{outfit:'sailor',motion:true,far:true,pain:0})
 let t=1300
 faceState.next=Infinity
 const steps=n=>{for(let j=0;j<n;j++){simulate();if(!(j%8))a.render(t+=65)}}
 markRevision++;rebuildRig();steps(60)
 s.marks=[1,2].map(id=>({p:id,cut:true,i:7,...sawSite({p:id,region:id,x:314+42*side(id),y:123})}))
 markRevision++;rebuildRig()
 const c=rig[1].parts[1],edge=c.edges[1],n=edge.b
 assert(c.free)
 assert(!independentDrag(true),'slept on a new cut')
 steps(150)
 sim.idleBudget=true
 const before=r.steps,initial=new THREE.Vector3(n.x,n.y,n.lift)
 for(let i=0;i<152;i++){
  simulate(true)
  if(i%5===0)a.render(t+=83)
 }
 assert(r.steps-before>=90,'unstable supported limbs')
 assert(initial.distanceTo(new THREE.Vector3(n.x,n.y,n.lift))<1,'quiet drift')
 assert(independentDrag(true)&&!independentDrag(),'fixed-step API must stay live')
 const supported=c.nodes.map(v=>v.supported)
 for(const v of c.nodes)v.supported=false
 assert(!independentDrag(true),'cached an unsupported chain')
 c.nodes.forEach((v,i)=>{v.supported=supported[i]})
 const speed=n.liftV
 n.liftV=1.4
 assert(!independentDrag(true),'landing bypassed the solve')
 n.liftV=speed
 assert(independentDrag(true))
 const p=a.ward.props,v=p.items.get('vial0'),save=v.pos.clone()
 p.begin(v,save)
 v.pos.set(n.x,n.y,nodeHeight(c.id,n)+10);p.sync(v)
 assert(!independentDrag(true),'missed incoming prop')
 v.pos.copy(save);p.sync(v);p.release()
 grab={c,n,edge,k:1,x:n.x+20,y:n.y,raise:n.lift+20,startX:n.x,startY:n.y}
 simulate(true)
 assert(!r.asleep)
 for(let i=0;i<9;i++)simulate(true)
 assert(initial.distanceTo(new THREE.Vector3(n.x,n.y,n.lift))>4,'grip could not move the chain')
 grab=null
 console.log('OK supported chains, loss of support, landing, nearby prop and re-grab',r.steps-before)
}
