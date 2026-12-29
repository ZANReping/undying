// node tests/continuity.cjs --shoe-styles
{
 const V=THREE.Vector3,wear=a.patient.footwear,{loose}=wear
 Object.assign(s,{detail:true,pain:0,motion:true,footwear:barePair(),marks:[],loose:{},training:{retain:{active:1}}})
 for(let i=0;i<42;i++)simulate()
 let time=1400
 const render=()=>a.render(time+=16)
 const finite=g=>{
  for(const attr of Object.values(g.attributes))assert(attr.array.every(Number.isFinite))
 }
 const colors=mesh=>{
  const color=new THREE.Color(),attr=mesh.geometry.attributes.color,choices=new Set()
  for(let i=0;i<attr.count;i++)choices.add('#'+color.fromBufferAttribute(attr,i).getHexString())
  return choices
 }
 const check=(item,tone,palette)=>{
  assert.equal(item.tone,tone)
  const m=item.mesh,g=m.geometry
  assert(m.visible&&m.material.vertexColors)
  finite(g)
  const choices=colors(m)
  for(const color of palette.slice(1,4))assert(choices.has(color),m.name+' lacks '+color)
  let n=0
  for(const far of [false,true]){
   item.distanceView(far)
   const {start,count}=g.drawRange
   assert(count>1500&&count%3===0&&start+count<=g.index.count)
   if(far)assert(count<n*.48&&start===n)
   else n=count
   for(let j=start;j<start+count;j++)assert(g.index.array[j]<g.attributes.position.count)
  }
  item.distanceView(false)
  return n
 }
 const names=['loafers','sneakers','boots','sandals']
 for(const key of names){
  const styles=shoeStyles[key],detail=new Set(),outline=new Set()
  assert.equal(styles.length,4)
  assert.equal(new Set(styles.map(p=>p[0])).size,4)
  let contact
  for(let tone=0;tone<4;tone++){
   for(const [i,piece] of s.footwear.entries()){
    Object.assign(piece,{shoe:key,shoeTone:i?3-tone:tone,sock:'short',sockTone:i})
   }
   render()
   const [r,l]=wear.sides
   const full=check(r.shoe,tone,styles[tone])
   check(l.shoe,3-tone,styles[3-tone])
   detail.add(full);outline.add(r.shoe.mesh.geometry.index.count-full)
   if(!tone)contact=r.shoe.pads
   else assert.deepEqual(r.shoe.pads,contact)
   const item=r.shoe,m=item.mesh,old=m.matrix.clone()
   const h={item,peel:.48,axis:new V(0,-1,.03),vector:new V(-3,7,6),roll:.21,tool:12}
   item.detach(h)
   assert(old.equals(m.matrix),'freeing leather must not move the shoe')
   h.peel=1;item.detach(h)
   assert.deepEqual(m.geometry.attributes.position.array,m.geometry.attributes.leather.array)
   s.footwear[0].shoe='none'
   const prop=loose.drop(item,h)
   const row=loose.live.get(prop.key)
   assert.equal(row.row.shoeTone,tone)
   assert.equal(row.item.tone,tone)
   assert.deepEqual(row.item.mesh.geometry.attributes.color.array,m.geometry.attributes.color.array)
   const M=new THREE.Matrix4().compose(prop.pos,prop.q,new V(1,1,1)).multiply(row.item.mesh.matrix)
   assert(M.elements.every((v,i)=>Math.abs(v-m.matrix.elements[i])<.00001))
   s.floorWear=structuredClone(s.floorWear)
   loose.sync()
   assert.equal(loose.live.get(prop.key).item.tone,tone)
   s.footwear[0].shoe=key
   loose.sync()
   assert.equal(loose.live.size,0)
  }
  assert.equal(detail.size,4);assert.equal(outline.size,4)
  console.log('OK',key,'four distinct styles, left/right colours, LOD, pads, release and reload')
 }
 // Restore a retained pair with two different knit uniforms. A fallback
 // to current wardrobe colours would silently override archived choices.
 const archive=new Map(),r=a.remnants
 wardArchive.ok=()=>true
 wardArchive.put=async(key,data)=>{archive.set(key,structuredClone(data))}
 wardArchive.get=async key=>structuredClone(archive.get(key))
 wardArchive.forget=async()=>{}
 Object.assign(s.footwear[0],{sock:'long',sockTone:2,top:379,tightness:83,shoe:'boots',shoeTone:3})
 Object.assign(s.footwear[1],{sock:'black',thickness:92,top:396,tightness:11,shoe:'loafers',shoeTone:2})
 s.marks=[5,6].map(id=>({id,p:id,i:7,cut:true,...cutSite(id,328)}))
 markRevision++;rebuildRig()
 for(let i=0;i<8;i++)simulate()
 render()
 const expected=s.footwear.map(piece=>({...footStyle(piece),shoe:piece.shoe}))
 assert.equal(r.capture(),2)
 const rows=structuredClone(s.remnants)
 r.clear();s.footwear=barePair();s.marks=[];markRevision++;rebuildRig();render()
 s.remnants=rows
 const restored=makeRemnants(THREE,a.model,a.patient,a.loose,a.ward.props)
 restored.ready.then(()=>{
  assert.equal(restored.items.size,2)
  for(const [key,part] of restored.items){
   const rows=archive.get(key).meshes,sock=rows.findIndex(o=>o.style.type==='sock')
   const shoe=rows.findIndex(o=>o.style.type==='shoe')
   assert(sock>=0&&shoe>=0)
   const {id,knit,top}=rows[sock].style
   const {shoe:style,...applied}=expected[id-5]
   assert.deepEqual(knit,applied)
   const mat=part.group.children[sock].material,uniforms={}
   mat.onBeforeCompile({uniforms,vertexShader:'',fragmentShader:''})
   assert(Math.abs(uniforms.hose.value.w-(applied.thickness-8)/112)<1e-5)
   assert.equal(uniforms.hose.value.z,applied.sockTone)
   assert.equal(uniforms.hose.value.y,top)
   assert(Math.abs(uniforms.stitchLoad.value-(applied.tightness/100-.5))<1e-5)
   const chips=colors(part.group.children[shoe])
   for(const color of shoeStyles[style][applied.shoeTone].slice(1,4))assert(chips.has(color))
  }
  restored.clear()
  console.log('OK retained shoe colours and custom knit uniforms after regrowth and reload')
 })
}
