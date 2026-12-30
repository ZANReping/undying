// node tests/continuity.cjs --pin-locks
{
 const {hair,precision:pin}=a.patient
 const extra=hair.extra,V=THREE.Vector3,ray=new THREE.Raycaster()
 const component=([f,r,l,b])=>salonLook({hair:[f,r,l,b].map(cut=>({cut}))})
 const U=a.anchors
 let t=1700
 avatar=a
 const frame=(gap=17)=>{simulate();a.render(t+=gap);a.scene.updateMatrixWorld(true)}
 s.motion=true;s.outfit='gym';readSalon()
 for(let i=0;i<35;i++)simulate()
 for(const style of ['twins','pony','wave']){
  s.visage=component(['air','veil','curl',style]);frame(975)
  const {sculpt,mesh}=extra
  const g=sculpt.guides.filter(g=>g.zone===3).sort((x,y)=>y.arc-x.arc)[0]
  const seed=g.nodes.at(-3).p.clone().applyMatrix4(mesh.matrixWorld)
  ray.set(seed.clone().add(new V(0,0,190)),new V(0,0,-1))
  const hit=ray.intersectObject(mesh,false)[0]
  assert(hit)
  const q={...mesh.userData.pick(hit),world:hit.point},op=pin.find(q)
  assert.equal(op.zone,'hair')
  pin.begin(op,q)
  for(let j=0;j<9;j++){
   pin.restore();pin.move(new V(29,-19,28),.16)
   frame()
  }
  const h={origin:q,op,closure:1}
  const data=U.capture(null,null,h)
  pin.release(false)
  assert(U.attach(data))
  const r=U.rows[0]
  const point=new V()
  const err=()=>{extra.anchor(q.tuft,point,new V());return point.distanceTo(r.target)}
  assert(err()<.01)
  for(let i=0;i<24;i++){
   frame()
   assert(err()<4,style+' drift '+err())
   const nodes=r.obj.nodes
   for(let j=1;j<nodes.length;j++)assert(nodes[j].p.distanceTo(nodes[j-1].p)<nodes[j].d*1.35)
  }
  assert(err()<.4)
  U.detach(r)
  assert(!r.obj.fixedPoint)
  for(let i=0;i<20;i++)frame()
  assert(err()>8)
  console.log('OK',style,'spatial hair pin, free length and release')
 }
}
