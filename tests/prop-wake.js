// Exercise sleeping through a real drag, and wake before the next contact.
{
 const p=a.ward.props,v=p.items.get('vial0'),pt=v.pos.clone()
 const d=trunk.upper
 s.outfit='sailor';s.motion=true;s.pain=0;markRevision++;rebuildRig()
 for(let i=0;i<24;i++)simulate()
 a.render(1500)
 d.frame.released=true;d.x=335;d.y=66;d.z=12;refreshFrame(d)
 p.begin(v,pt);p.move(pt.x,pt.y,pt.z+55)
 let moving=false
 for(let i=0;i<185;i++){
  simulate()
  if(d.z>-120){assert(!restIsland.asleep);moving=true}
  if(i%9===0)a.render(1550+i*17)
 }
 assert(moving&&d.z< -120)
 function settle(){
  for(let i=0;i<140;i++){
   simulate()
   if(restIsland.asleep&&restIsland.age===1)return
  }
  assert.fail('distant item prevents rest')
 }
 settle()
 const before=v.pos.clone(),T=7100
 a.render(T)
 const rev=position.version
 p.move(pt.x+42,pt.y+26,pt.z+68);simulate();a.render(T+17)
 assert.equal(rev,position.version)
 assert(v.pos.distanceTo(before)>.01)
 faceState.blink=1
 simulate();a.render(T+33)
 assert(position.version>rev,'blink must bypass reuse')
 const save=v.pos.clone()
 const center=simulation.groups.find(g=>g.tag==='trunk')
 v.pos.set((center.x0+center.x1)*.5,(center.y0+center.y1)*.5,center.z1+9)
 p.sync(v)
 assert.equal(independentDrag(),false,'wake before item crosses surface')
 simulate()
 assert(!restIsland.asleep)
 v.pos.copy(save);p.sync(v);settle()
 markRevision++;simulate();assert(!restIsland.asleep)
 settle()
 const c=rig[1].main,e=c.edges[1],n=e.b
 grab={c,n,edge:e,k:1,x:n.x+25,y:n.y,raise:23,startX:n.x,startY:n.y}
 simulate()
 assert(!restIsland.asleep)
 grab=null;p.release()
 console.log('OK falling, distant prop motion, blink, approach, mark revision and re-grab')
}
