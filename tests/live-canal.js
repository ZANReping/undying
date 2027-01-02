// node tests/continuity.cjs --live-canal
// The longitudinal section and the full shell must agree on the load.
// Test quick reversals, changes of diameter, both moulds and release.
{
 const T=THREE,V=T.Vector3
 const part=a.patient.organs.part('uterus'),base=part.geometry
 const {first,count,rings,sides,inside,fornix,mouth}=part.canal
 const home=base.attributes.position.array.slice(first*3,(first+count)*3)
 const src=home.slice(),at=(i,j)=>3*(1+(i-1)*sides+j)
 const faces=Array.from(base.index.array).filter(i=>i>=first&&i<first+count).map(i=>i-first)
 const x=new V(),y=new V(),z=new V(),n=new V(),ref=new V()
 const dx=Array.from({length:sides},(_,j)=>Math.cos(j*2*Math.PI/sides))
 const dz=Array.from({length:sides},(_,j)=>Math.sin(j*2*Math.PI/sides))
 const section=makeCanalSection(T,part),live=makeCanalLoad(part)
 const shapes=[false,true].map(n=>makeSiliconeMesh(T,n))
 const upper=rings.findIndex(r=>r.y===249),end=mouth-1
 const spacing=rings[inside].y-rings[inside+1].y
 let angle=1,ratio=1,margin=Infinity,clearance=Infinity,samples=0,frames=0
 function area(pos,indices,h,v){
  x.fromArray(pos,indices[h]*3)
  y.fromArray(pos,indices[h+1]*3).sub(x)
  z.fromArray(pos,indices[h+2]*3).sub(x)
  return v.crossVectors(y,z).length()
 }
 function check(){
  src.set(home)
  distendCanal(part,src,live.depth,live.radius,first*3,live)
  const cut=section({live}),version=cut.attributes.position.version
  assert.equal(section({live}).attributes.position.version,version)
  const I=cut.index.array,P=cut.attributes.position.array
  for(let h=I.length-6*(rings.length-2);h<I.length;h+=3){
   const size=area(P,I,h,n)
   assert(size>.001&&n.z>0,'inverted section at '+frames)
  }
  for(let h=0;h<faces.length;h+=3){
   const before=area(home,faces,h,ref),after=area(src,faces,h,n)
   ratio=Math.min(ratio,after/before)
   angle=Math.min(angle,n.dot(ref)/(before*after))
  }
  for(let i=inside;i<fornix;i++){
   const f=upper+(end-upper)*(rings[i].y-rings[upper].y)/(rings[end].y-rings[upper].y),k=Math.floor(f)
   for(let j=0;j<sides;j++){
    x.fromArray(src,at(k,j)).lerp(y.fromArray(src,at(k+1,j)),f-k).sub(z.fromArray(src,at(i,j)))
    margin=Math.min(margin,x.x*dx[j]+x.z*dz[j])
   }
  }
  // Compare the actual instrument vertices with the opposing wall
  // interpolated at the same depth, including the folded entrance.
  const g=section.tool.mesh.geometry,Q=g.attributes.position.array
  assert(Q.every(Number.isFinite)&&g.attributes.normal.array.every(Number.isFinite))
  assert(Math.abs(Q[1]+part.center.y-live.tip)<.00001)
  for(let v=3;v<Q.length-3;v+=3*sides){
   const f=(264.22-Q[v+1]-part.center.y)/spacing
   if(f<0)break
   const k=inside+Math.floor(f)
   for(let j=0;j<sides;j++){
    x.fromArray(src,at(k,j)).lerp(y.fromArray(src,at(k+1,j)),f%1).sub(z.fromArray(Q,v+3*j))
    clearance=Math.min(clearance,x.x*dx[j]+x.z*dz[j])
    samples++
   }
  }
  const film=section.tool.fluid
  assert.equal(film.visible,live.liquid>0)
  if(film.visible){
   const F=film.geometry.attributes.position
   for(let j=0;j<F.count;j++){
    const y=F.getY(j)+part.center.y
    assert(y>=252.2999&&y<=live.tip+.0001)
   }
  }
  frames++
 }
 for(let i=0;i<850;i++){
  const pct=i<606?i%101:Math.floor((i*13.7121)%101)
  const radius=i<606?[2.13,2.49,2.88][Math.floor(i/101)%3]:2.13+.75*(.5+.5*Math.cos(i))
  const mould=shapes[+(i<606?i>=303:i%2)]
  const span=i<606?24.8:9.15+18*(.5+.5*Math.cos(i*.64))
  const length=32+14*(radius-2.13)/.75
  live.drive({length,radius,travel:span*pct/100},span,mould)
  live.fluid(i>630?.76:0,.5+.5*Math.cos(i))
  live.step(i*26)
  check()
 }
 assert(angle>.25&&ratio>.48&&margin>.3&&clearance>.02,
  JSON.stringify({angle,ratio,margin,clearance}))
 live.drive({length:46,radius:2.88,travel:26},26,shapes[1])
 live.fluid(0,0)
 const station=inside+35
 assert.equal(live.pressure[station],1)
 live.drive({length:46,radius:2.88,travel:0},26,shapes[1])
 assert.equal(live.depth,0)
 let previous=1,t=849*26
 for(let j=0;j<80;j++){
  live.step(t+=17)
  const p=live.pressure[station]
  assert(p<=previous&&p>=0)
  if(j===0)assert(p>.6&&p<1)
  previous=p
 }
 assert.equal(previous,0)
 assert(!live.moving)
 src.set(home)
 distendCanal(part,src,0,0,first*3,live)
 assert.deepEqual(src,home)
 assert.deepEqual(base.attributes.position.array.slice(first*3,(first+count)*3),home)
 console.log('OK live section, independent radial loads, fluid and recovery',{frames,samples,angle,ratio,margin,clearance})
}
