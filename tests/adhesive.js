// node tests/continuity.cjs --adhesive
{
 Object.assign(s,{motion:true,pain:0,detail:true,loose:{},bonds:[],footwear:barePair()})
 const V=THREE.Vector3,{props}=a.ward
 const points=makeTouchPoints(THREE,a.model,a.patient,a.loose,a.ward)
 const bonds=makeBonds(THREE,a.model,a.patient,a.loose,props,points)
 const pt=new V(),pos=new V(),v=new V(),origin=new V()
 for(let j=0;j<23;j++)simulate()
 a.render(1400)
 const patch=(row,site,offset=0)=>{
  const geometry=row.mesh.geometry,attr=geometry.attributes.position
  const tags=site.film.points
  assert.equal(tags.length,117)
  assert(attr.array.every(Number.isFinite)&&geometry.attributes.normal.array.every(Number.isFinite))
  let low=1,hi=0,curve=0
  for(let i=0;i<tags.length;i++){
   const p=tags[i]
   points.place(p,position.array,pos)
   pt.fromBufferAttribute(attr,offset+i)
   const dist=pt.distanceTo(pos)
   low=Math.min(low,dist);hi=Math.max(hi,dist)
   curve=Math.max(curve,Math.abs(pt.sub(site.pos).dot(site.normal)))
  }
  assert(low>.09&&hi<.10,'film gap '+low+'…'+hi)
  assert(curve>.16,'planar patch')
  return curve
 }
 function place(id,x,y,z){
  const q=points.closest(new V(x,y,z),21,r=>r===id,true)
  assert(q?.anchor,'surface not found '+id)
  bonds.put(14,q,{color:'#d61900',strength:65})
  const r=bonds.pins.at(-1)
  assert(r&&!r.tie)
  a.render(1432)
  assert(!r.b&&r.mesh.visible)
  assert(r.mesh.material.transparent&&r.mesh.material.opacity<.09&&!r.mesh.material.depthWrite)
  assert.equal(r.mesh.geometry.drawRange.count,576)
  const curve=patch(r,r.a)
  console.log('OK conforming',q.region, q.y.toFixed(1),'film inset below tangent',curve.toFixed(3))
  return r
 }
 const t=place(5,290,440,23)
 const object=props.items.get('vial0'),p=t.a.pos.clone(),material=t.a.film
 const at=(dz)=>{
  object.pos.set(p.x,p.y,p.z+(object.z1-object.z0)*.5+dz)
  object.dock=null;object.changed=true
  props.sync(object)
  a.render(1520+dz)
 }
 at(.78)
 assert.equal(t.b?.obj?.key,object.key,'no attachment')
 const film=t.mesh.geometry,attr=film.attributes.position
 function gapAt(j){
  const start=234+j*9
  return pt.fromBufferAttribute(attr,start).distanceTo(pos.fromBufferAttribute(attr,start+8))
 }
 at(6)
 const before=gapAt(10)
 at(40)
 const after=gapAt(10)
 const centre=new V().fromBufferAttribute(attr,175)
 assert(centre.distanceTo(t.b.pos)<1.25,'lagging prop patch')
 assert(t.a.pos.z>p.z+1.5&&t.stretch>26)
 assert(film.drawRange.count===film.index.count)
 assert(after<before*.8&&after>.1,'did not draw down under tension '+before+' / '+after)
 assert.equal(material,t.a.film)
 patch(t,t.a)
 for(const j of [0,20]){
  origin.fromBufferAttribute(attr,234+j*9+4)
  v.fromBufferAttribute(attr,58+(j?117:0))
  assert(v.distanceTo(origin)<.01,'open bridge')
 }
 console.log('OK stretched film',before.toFixed(2),'to',after.toFixed(2),'under load, both ends continuous')
 const stored=JSON.stringify(s.bonds)
 bonds.restore()
 s.bonds=JSON.parse(stored);a.render(1670)
 const saved=bonds.pins[0]
 assert(saved.active&&saved.b.obj===object)
 assert(Number.isFinite(saved.a.data.film))
 patch(saved,saved.a)
 assert(bonds.undo(14))
 for(let j=0;j<8;j++)simulate()
 a.render(1750)
 for(const id of [1,2]){
  const r=place(id,id===1?248:380,232,15)
  const c=rig[id].main,e=c.edges[2]
  grab={c,n:e.a,edge:e,k:0,x:e.a.bx+side(id)*54,y:e.a.by-54,startX:e.a.bx,startY:e.a.by,raise:35,roll:.6}
  for(let t=0;t<12;t++)simulate()
  a.render(2012)
  patch(r,r.a)
  grab=null
  assert(bonds.undo(14))
 }
 const finger=a.patient.sections.regionAt.findIndex((r,i)=>r===1&&a.patient.precision.digitAt(1,i)===1)
 assert(finger>0)
 const tip=points.closest(v.fromBufferAttribute(position,finger),2,
  (r,i,j,k)=>r===1&&[i,j,k].every(n=>a.patient.precision.digitAt(r,n)===1))
 assert(tip?.anchor)
 const target=place(6,341,433,21),initial=target.a.film
 target.b=points.contact(tip);target.data.b=target.b.data
 a.render(2052)
 assert(target.b.pin&&target.b.film.w<initial.w*.46)
 assert.equal(target.a.film,initial)
 assert(target.mesh.geometry.attributes.position.array.every(Number.isFinite))
 assert(bonds.undo(14))
 console.log('OK reload, articulated motion, removal and narrow finger to wide limb')
}
