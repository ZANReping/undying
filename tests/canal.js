// node tests/continuity.cjs --canal
// Exercise the full shell and the independent longitudinal section.
{
 const O=a.patient.organs,V=THREE.Vector3
 Object.assign(s,{outfit:'none',detail:true,sectionOrgans:true,motion:false,tights:0,loose:{}})
 resetCarrier();rebuildRig(true)
 for(let n=0;n<20;n++)simulate()
 a.render(2200);O.ensure()
 const part=O.part('uterus'),base=part.geometry
 const {first,count,rings,sides,mouth,inside,fornix}=part.canal
 const source=base.attributes.position.array
 const offset=3*first,home=source.slice(offset,offset+3*count),live=home.slice()
 const faces=Array.from(base.index.array).filter(i=>i>=first&&i<first+count).map(i=>i-first)
 assert.equal(faces.length,6*(count-2))
 const x=new V(),y=new V(),z=new V(),n=new V(),ref=new V()
 function area(src,indices,h,v){
  x.fromArray(src,indices[h]*3)
  y.fromArray(src,indices[h+1]*3).sub(x)
  z.fromArray(src,indices[h+2]*3).sub(x)
  return v.crossVectors(y,z).length()
 }
 const at=(i,j=0)=>3*(1+(i-1)*sides+j)
 const section=makeCanalSection(THREE,part)
 let angle=1,ratio=1,margin=Infinity,samples=0,cutArea=1
 const upper=rings.findIndex(r=>r.y===249),end=mouth-1
 assert(upper>0&&end>upper&&fornix-inside>=64)
 for(const radius of [2.13,2.49,2.88])for(let step=0;step<=100;step++){
  const depth=step/100
  live.set(home)
  distendCanal(part,live,depth,radius,offset)
  for(let h=0;h<faces.length;h+=3){
   const before=area(home,faces,h,ref),after=area(live,faces,h,n)
   ratio=Math.min(ratio,after/before)
   angle=Math.min(angle,n.dot(ref)/(before*after))
  }
  // Resample the outer wall at each opposing inner station. Check
  // all material angles, including the lateral recesses and midline.
  for(let row=inside;row<fornix;row++){
   const f=upper+(end-upper)*(rings[row].y-rings[upper].y)/(rings[end].y-rings[upper].y)
   const k=Math.floor(f)
   for(let j=0;j<sides;j++){
    const t=j*2*Math.PI/sides
    x.fromArray(live,at(k,j)).lerp(y.fromArray(live,at(k+1,j)),f-k).sub(z.fromArray(live,at(row,j)))
    margin=Math.min(margin,x.x*Math.cos(t)+x.z*Math.sin(t))
    samples++
   }
  }
  // The end of the canal and the cervix stay fixed at full depth.
  assert.equal(live[at(fornix)],home[at(fornix)])
  assert.equal(live[at(fornix-9,sides/4)+2],home[at(fornix-9,sides/4)+2])
  if(step===50||step===100){
   assert(live[at(inside)]-home[at(inside)]>.85)
   const mid=at(inside+36,sides/4)+2
   if(step===50)assert(Math.abs(live[mid]-home[mid])<.41)
   else assert(live[mid]-home[mid]>1.1)
  }
  const cut=section({depth,radius}),I=cut.index.array,P=cut.attributes.position.array
  const version=cut.attributes.position.version
  assert.equal(section({depth,radius}).attributes.position.version,version)
  assert.equal(I.length,faces.length/2+6*(rings.length-2))
  for(let h=I.length-6*(rings.length-2);h<I.length;h+=3){
   cutArea=Math.min(cutArea,area(P,I,h,n))
   assert(n.z>0,'inverted section at '+step)
  }
 }
 assert(angle>.3&&ratio>.5&&margin>.3&&cutArea>.001,{angle,ratio,margin,cutArea})
 // A live change must invalidate a cached pressure pose. A diagram
 // gesture must not write through to the live mesh or the rest mesh.
 O.attach(a.patient.mesh,false)
 let t=2500
 function pose(depth){
  bodyTissue.setInlet(depth ? .92 : 0,depth ? .92 : 0,depth)
  O.update(t+=40,0,null,true)
  return part.outlet.attributes.position.array.slice(offset,offset+home.length)
 }
 const initial=pose(0),loaded=pose(1)
 assert(loaded[at(inside)]-initial[at(inside)]>1.5)
 const focus={pick:'uterus',single:true,cage:0,canal:{depth:0,radius:2.7}}
 O.update(t+=40,0,focus,false)
 assert.equal(part.mesh.geometry,part.section(focus.canal))
 assert.equal(bodyTissue.canalDepth,1)
 assert.deepEqual(pose(1),loaded)
 assert.deepEqual(pose(0),initial)
 delete focus.canal
 O.update(t+=40,0,focus,false)
 assert.equal(part.mesh.geometry,base)
 assert.deepEqual(source.slice(offset,offset+home.length),home)
 console.log('OK canal wall, section, isolation and release',{vertices:count,triangles:faces.length/3,samples,angle,ratio,margin,cutArea})
}
