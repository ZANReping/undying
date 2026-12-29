// Exercise all 32 guides, the welded scan and the visible ribbons. No
// generated reference frame or sprite is involved in this comparison.
{
 const {hair,locks}=a.patient,V=THREE.Vector3,mat=new THREE.Matrix4(),M=mat.elements
 s.outfit='gym';s.motion=true;s.detail=true
 a.render(200)
 const {guides,offset,strands}=hair,{stats,mesh}=strands
 assert(guides.length>=24&&stats.count>=4500&&stats.curves>=240)
 const G=mesh.geometry,attr=G.attributes.position,R=rest.array
 assert.equal(attr.count,stats.count*3)
 assert(attr.array.every(Number.isFinite)&&G.attributes.normal.array.every(Number.isFinite))
 let t=250,max=0,moved=0,root=0,rebound=0
 function calc(free=true){
  hair.advance(t+=1000/60,M,free)
  for(const p of guides){
   const l=p.p.length()
   max=Math.max(l,max)
   assert(Number.isFinite(l)&&l<=8.601)
   assert(p.p.x*p.dx+p.p.z*p.dz> -1.22)
  }
 }
 // Fully compress the rear guide into the pillow at z = 6 − 39.
 mat.setPosition(314,60,6)
 t+=950;calc(false)
 const back=guides[guides.length/2]
 const supported=back.p.clone()
 t+=950;calc()
 assert(back.p.z<supported.z-2.25)
 for(let i=0;i<offset.length;i+=3){
  const d=Math.hypot(offset[i],offset[i+1],offset[i+2])
  if(!d)continue
  assert(locks.field[i/3]>0)
  if(R[i+1]<28){root++;assert(d<.61,'crown drift')}
  if(d>.35)moved++
 }
 assert(root>1200,'pinned hair roots');assert(moved>650)
 mat.makeRotationX(Math.PI/2);mat.setPosition(314,60,103)
 t+=900;calc()
 const mean=guides.reduce((n,g)=>n+g.p.y/guides.length,0)
 assert(mean< -2.5,'free ends did not follow gravity')
 const initial=offset.slice()
 for(let j=0;j<14;j++){
  mat.setPosition(314+9*Math.min(5,j),60,103)
  calc()
  for(const g of guides)rebound=Math.max(rebound,Math.abs(g.p.x))
 }
 assert(rebound>1)
 for(let i=0;i<176;i++)calc()
 let drift=0
 for(let i=0;i<initial.length;i++)drift=Math.max(drift,Math.abs(initial[i]-offset[i]))
 assert(drift<.006,'did not resettle '+drift)
 const revision=hair.revision
 for(let i=0;i<16;i++)calc()
 assert.equal(hair.revision,revision)
 // Returning without physics or a new expression must leave the draw
 // buffers untouched, including after toggling the organ inspector.
 hair.pose(M,false,false,0)
 const count=stats.updates
 hair.pose(M,false,false,0);assert.equal(count,stats.updates)
 hair.pose(M,true,false,0);assert(!mesh.visible)
 hair.pose(M,false,false,0);assert(mesh.visible)
 console.log('OK gravity, support, inertia, sliding roots, settled cache',stats.curves,stats.count,moved,max,drift)
}
