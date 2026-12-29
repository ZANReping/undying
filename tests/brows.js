// Validate the moving mesh and the legacy save fallback. Uses the same
// WebAssembly or scalar posing path as a real game frame.
{
 const {ears,brows,dyes,locks,skull}=a.patient
 s.motion=false;s.outfit='sailor';s.visage=null
 s.styleBook=[{hair:[{cut:'air'}],eyes:[{shape:'star'}]}]
 readSalon()
 assert.equal(s.styleBook[0].brows[1].shape,'scan')
 assert.equal(s.styleBook[0].eyes[0].shape,'star')
 const wrong=salonLook({brows:[{shape:'x',tint:'xxx',width:-22}],ears:[{size:450}]})
 assert.equal(wrong.brows[0].width,40);assert.equal(wrong.brows[0].tint,'')
 assert.equal(wrong.ears[0].size,116)
 let t=1721
 function frame(){
  a.render(t+=177)
  assert(position.array.slice(ears.start*3,3*ears.end).every(Number.isFinite))
 }
 frame()
 const P=position.array,F=g.index.array,R=rest.array,A=brows.mesh.geometry.attributes.position
 const base=P.slice(),origin=base.slice(ears.start*3,ears.end*3)
 const edges=[],triangles=[]
 let folded=0
 for(let i=0;i<g.drawRange.count;i+=3){
  const a=F[i],b=F[i+1],c=F[i+2],k=3*a,l=3*b,m=3*c
  if(a<ears.start&&R[k+1]>45&&R[k+1]<57&&R[k+2]>21&&locks.field[a]<0){
   const q=(R[l]-R[k])*(R[m+1]-R[k+1])-(R[m]-R[k])*(R[l+1]-R[k+1])
   if(q<-.000001)folded++
  }
  if(a>=ears.start&&a<ears.end){
   assert(locks.field[a]<0)
   triangles.push(k,l,m)
   edges.push(k,l,l,m,m,k)
  }
 }
 assert(!folded,'inverted forehead triangles '+folded)
 assert(triangles.length>15000)
 // Ray sections in material space separate the scalp, the reverse
 // cartilage and the helix. A painted indentation cannot pass this.
 function section(d,y,z){
  const hits=[]
  for(let i=0;i<triangles.length;i+=3){
   const j=triangles[i],k=triangles[i+1],l=triangles[i+2]
   if(R[j]*d<0)continue
   const x=y-R[j+1],w=z-R[j+2]
   const b=R[k+1]-R[j+1],c=R[k+2]-R[j+2],e=R[l+1]-R[j+1],f=R[l+2]-R[j+2]
   const det=b*f-e*c
   if(Math.abs(det)<1e-8)continue
   const u=(x*f-e*w)/det,v=(w*b-c*x)/det
   if(u<0||v<0||u+v>1)continue
   hits.push(d*(R[j]+u*(R[k]-R[j])+v*(R[l]-R[j])-.46))
  }
  return hits.sort((x,y)=>x-y)
 }
 for(const d of [-1,1]){
  const rim=section(d,56.02,-4.99),lobe=section(d,69.02,2.01)
  for(const arc of [rim,lobe]){
   assert(arc.length>=3,'no free margin '+arc)
   assert(arc[1]-arc[0]>1.2&&arc[2]-arc[1]>1.2,'thin or fused reverse surface '+arc)
  }
  const bowl=section(d,63.02,1.01),tragus=section(d,63.02,2.01)
  assert(bowl.length===1&&tragus.at(-1)-bowl[0]>1.14,'canal relief '+bowl+' / '+tragus)
 }
 assert.equal(brows.count,2180)
 const ref=Array.from(A.array)
 const pass=(shape,sign)=>{
  const p={shape,width:sign===1?175:40,length:130,rise:100*sign,spread:100,head:-100,tail:80,peak:-50,arch:100,density:111}
  const e={size:sign===1?116:82,lobe:sign===1?145:50,height:-100*sign,angle:100*sign,depth:100*sign}
  s.visage=salonLook({brows:[p,{...p,shape:'off'}],ears:[e]})
  frame()
  assert.equal(brows.mesh.visible,shape!=='off')
  if(shape!=='off')assert(brows.count>=1040,'missing follicle '+shape+' '+brows.count)
  const N=normal.array
  let lift=0
  for(let i=0;i<brows.count*3;i+=3){
   const a=brows.roots[i],b=brows.roots[i+1],c=brows.roots[i+2]
   const v=brows.bind[i],w=brows.bind[i+1]
   let d=0
   for(let j=0;j<3;j++){
    const dx=A.array[i+j]-(P[a+j]*(1-v-w)+P[b+j]*v+P[c+j]*w)
    d+=dx*dx
   }
   lift=Math.max(lift,Math.sqrt(d))
  }
  assert(lift<.14,'floating brow '+lift)
  let moved=0,other=0,peak=0,ratio=0
  for(let i=3*ears.start;i<3*ears.end;i+=3){
   const offset=Math.hypot(P[i]-base[i],P[i+1]-base[i+1],P[i+2]-base[i+2])
   if(R[i]<0)moved+=offset
   else other+=offset
   peak=Math.max(offset,peak)
   assert(Math.abs(Math.hypot(N[i],N[i+1],N[i+2])-1)<.02)
  }
  assert(moved>150&&other<.015&&peak<5,'ear fit '+[moved,other,peak])
  const dist=(o,k,l)=>Math.hypot(o[k]-o[l],o[k+1]-o[l+1],o[k+2]-o[l+2])
  for(let i=0;i<edges.length;i+=2){
   const k=edges[i],l=edges[i+1]
   ratio=Math.max(ratio,dist(P,k,l)/Math.max(.075,dist(base,k,l)))
  }
  assert(ratio<3,'ear seam stretch '+ratio)
  return ratio
 }
 const ratios=browShapes.map(([key],i)=>pass(key,i%2?1:-1))
 s.visage=salonLook({brows:[{match:true},{tint:'#a6734e'}],hair:[{dye:'#7462ae'}]})
 frame()
 assert.equal(chosenBrow(s.visage,0),'#7462ae')
 assert.equal(chosenBrow(s.visage,1),'#a6734e')
 assert(origin.every((x,i)=>Math.abs(x-P[i+3*ears.start])<.0002))
 assert(ref.every((x,i)=>Math.abs(x-A.array[i])<.0002))
 Object.assign(faceState,{biteForce:1,clench:1,biteAge:10,flinch:1})
 frame()
 assert(ref.some((x,i)=>Math.abs(x-A.array[i])>.3))
 console.log('OK',triangles.length/3,'ear faces, peak stretch',Math.max(...ratios).toFixed(2),
  browShapes.length,'brow styles,',brows.count/10,'tracked strands')
}
