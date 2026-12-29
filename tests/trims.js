// node tests/continuity.cjs --trims
// Exercise the rendered garment, including hidden layers, changes in dye,
// and the transformation of its material frame. No image comparison.
{
 const h=a.patient.trims, P=position.array,N=normal.array
 const V=THREE.Vector3, fit=()=>dressFit(s.outfit)
 const cases=[
  ['sailor','cravat'],
  ['classic','bow','stud','buckle','belt loops'],
  ['gym','patch piping','drawstring'],
  ['underwear','lozenge','strap'],
  ['ribbon.denim.sun.lemon','bow','pearl button','stud','belt loops'],
  ['tunic.indigo.none.none','bow','pearl button'],
  ['tunic.denim.blush.lemon','bow','pearl button'],
  ['storm.gym.none.none','scarf','scarf knot','drawstring'],
  ['none.none.blush.petal','bow','strap','rear strap'],
  ['none.none.sun.lemon','swim clasp','strap','rear strap','strap slide'],
  ['sailor.none.tank.petal','cravat'],
  ['ribbon.sailor.none.none','bow','pearl button','lozenge'],
  ['tee.none.tank.lemon'],
  ['classic.indigo.none.none','bow','stud'],
  ['ribbon.indigo.none.none','bow','pearl button'],
  ['none']
 ]
 let t=2000,peak=0,total=0
 function check([key,...expected]){
  s.outfit=key;s.motion=false;markRevision++;rebuildRig()
  for(let j=0;j<4;j++)simulate()
  a.render(t+=80)
  assert.equal(h.stats.missing,0,key)
  assert.deepEqual(h.parts,expected,key)
  assert.equal(h.mesh.visible,!!expected.length)
  if(!expected.length)return
  if(key==='classic.indigo.none.none'||key==='ribbon.indigo.none.none'){
   const buttons=h.anchors.filter(p=>p.name==='stud'||p.name==='pearl button')
   assert.equal(buttons.length,5)
   const {a,b,c,u,v,w}=buttons[4],B=g.attributes.bindPoint.array
   assert(Math.abs(B[a+1]*u+B[b+1]*v+B[c+1]*w-200.34)<.01)
  }
  const o=h.mesh.geometry
  assert(!Array.isArray(h.mesh.material)&&!o.groups.length)
  const {position:pos,normal:norm,color,lustre}=o.attributes
  if(key==='none.none.sun.lemon'){
   const yellow=new THREE.Color(0xfbdf2f)
   for(let i=0;i<color.count;i++){
    const scale=color.getX(i)/yellow.r
    assert(Math.abs(color.getY(i)-yellow.g*scale)<.001&&Math.abs(color.getZ(i)-yellow.b*scale)<.001,'mismatched trim')
   }
  }
  assert(pos.count&&pos.count===norm.count&&pos.count===color.count&&pos.count===lustre.count)
  assert(o.index.array.every(i=>i>=0&&i<pos.count))
  peak=Math.max(peak,h.stats.triangles)
  total+=h.stats.anchors
  for(const attr of Object.values(o.attributes))assert(attr.array.every(Number.isFinite))
  for(const {a,b,c,u,v,w,back,start,end} of h.anchors){
   const z=N[a+2]*u+N[b+2]*v+N[c+2]*w
   assert((back?-1:1)*z>.35,key+' seam mounted inside')
   assert(start<end&&end<=pos.array.length)
  }
  // Rotate and translate every seam vertex in place. A rigid translation
  // must not deform a ribbon, and the back strap must stay on the back.
  const before=pos.array.slice(),builds=h.stats.builds,at=new V()
  const q=new THREE.Quaternion().setFromAxisAngle(new V(.2,.8,.5).normalize(),2.89)
  const shift=new V(326,-24,-169)
  const moved=new Set(h.anchors.flatMap(({a,b,c})=>[a,b,c]))
  const saves=[]
  for(const k of moved){
   saves.push([k,P.slice(k,k+3),N.slice(k,k+3)])
   at.fromArray(P,k).applyQuaternion(q).add(shift).toArray(P,k)
   at.fromArray(N,k).applyQuaternion(q).toArray(N,k)
  }
  h.pose(fit())
  assert.equal(h.stats.builds,builds)
  const other=new V()
  for(let i=0;i<before.length;i+=3){
   at.fromArray(before,i).applyQuaternion(q).add(shift)
   assert(at.distanceTo(other.fromArray(pos.array,i))<.013,key+' lost material frame')
  }
  for(const [k,p,n] of saves){P.set(p,k);N.set(n,k)}
  h.pose(fit())
 }
 for(const sample of cases)check(sample)
 check(cases[4])
 const attrs=()=>h.mesh.geometry.attributes
 const original=attrs().position.array.slice(),colour=attrs().color.array.slice()
 s.palette=2
 h.pose(fit())
 assert.deepEqual(attrs().position.array,original)
 assert.notDeepEqual(attrs().color.array,colour)
 const start=performance.now()
 for(let i=0;i<300;i++)h.pose(fit())
 console.log('OK',cases.length,'layer combinations,',total,'anchors incl. repeat and roll,',peak,'peak triangles. Warm trim pose ms',((performance.now()-start)/300).toFixed(3))
 // Sweep the material charts independently of the simulation. The
 // earlier tests exercised posed vertices and normals in actual outfits.
 const tops=[...layerSlots.outerTop,...layerSlots.innerTop.filter(k=>k!=='none')]
 const bottoms=[...layerSlots.outerBottom,...layerSlots.innerBottom.filter(k=>k!=='none')]
 let count=0
 for(const top of tops)for(const bottom of bottoms){
  const outer=layerSlots.outerTop.includes(top),low=layerSlots.outerBottom.includes(bottom)
  s.outfit=layerKey(outer?top:'none',low?bottom:'none',outer?'none':top,low?'none':bottom)
  a.patient.connect(false)
  h.pose(fit())
  assert.equal(h.stats.missing,0,s.outfit)
  assert(attrs().position.array.every(Number.isFinite))
  peak=Math.max(peak,h.stats.triangles)
  count++
 }
 console.log('OK',count,'visible garment pairs,',peak,'peak triangles')
}
