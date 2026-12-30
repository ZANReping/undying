// A full cross-section can still have a locally inverted strip. Test the
// direction of each face against the axis of its deformed material ring.
{
 const V=THREE.Vector3,P=position.array,d=trunk.upper
 const tick=n=>{while(n--)simulate()}
 let t=900,checked=0,folds=0,sharp=0
 function inspect(id){
  const bands=a.patient.pattern.armholes.arms[id].bands
  const rings=bands.map(row=>Array.from(row,k=>new V().fromArray(P,3*k)))
  const centers=rings.map(row=>row.reduce((p,v)=>p.add(v),new V()).multiplyScalar(1/row.length))
  for(let i=1;i<rings.length;i++){
   const axis=centers[i].clone().sub(centers[i-1]).normalize(),prev=rings[i-1]
   for(let j=0;j<prev.length;j++){
    const v=prev[j],edge=rings[i][j].clone().sub(v)
    const radial=v.clone().sub(centers[i-1]).projectOnPlane(axis)
    const normal=prev[(j+1)%prev.length].clone().sub(v).cross(edge)
    if(normal.dot(radial)<=0)folds++
    if(i>1&&edge.angleTo(v.clone().sub(rings[i-2][j]))>1.05)sharp++
    assert(Number.isFinite(normal.lengthSq())&&normal.lengthSq()>1e-7)
    checked++
   }
  }
 }
 Object.assign(globalThis,{target:{style:{}},reticle:{style:{},classList:{toggle(){}}}})
 avatar=a
 Object.assign(s,{motion:true,pain:0,detail:true,marks:[],loose:{},footwear:barePair(),physicsSleep:false})
 for(const [bed,y] of [[false,211],[true,189],[false,247]]){
  grab=null;s.roomHidden={bed:!bed};a.ward.syncEquipment()
  resetCarrier()
  for(const id of ids){delete rig[id];delete growing[id]}
  spine.head=vec(314,56);spine.neck=vec(314,111)
  s.outfit='none.none.blush.petal';markRevision++;rebuildRig();tick(38);a.render(t+=73)
  const world=bodyPoint(new V(),d,314,y,0)
  world.y*=-1
  grab={c:spine,n:d,x:d.x,y:d.y,zero:d.z,height:d.z,world,spatial:true,startX:d.x,startY:d.y,roll:0,pad:{x:314,y,rear:false}}
  startBodyTurn(grab,a.controls.camera);trackGrip(grab)
  for(let i=1;i<=18;i++){grab.height=grab.zero+143*i/18;simulate()}
  tick(48)
  for(const outfit of [s.outfit,'none.none.tank.none']){
   s.outfit=outfit;markRevision++;a.render(t+=73)
   inspect(1);inspect(2)
  }
  assert(a.controls.pinDrag())
  for(let j=0;j<120;j++){
   simulate(true,!!(j%2))
   if(j%16===1){a.render(t+=73);inspect(1);inspect(2)}
  }
 }
 console.log({checked,folds,sharp})
 assert(!folds&&!sharp,'upper arm folded while the trunk was suspended')
}
