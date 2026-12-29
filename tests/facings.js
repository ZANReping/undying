// node tests/continuity.cjs --facings
// The same sleeve, edge and pocket detail must be present in the
// skinned draw, after a preset switch and after a material partition.
{
 const h=a.patient.facings,t=a.patient.trims
 avatar=a
 Object.assign(s,{marks:[],loose:{},motion:false,detail:true,pain:0,footwear:barePair(),palette:0})
 for(let j=0;j<9;j++)simulate()
 let time=1200,checks=0,missed=0,peak=0,total=0
 function measure(key,cap=18){
  const mesh=h.mesh,geo=mesh.geometry,ix=geo.index.array,p=geo.attributes.position,st=h.stats
  assert.equal(st.triangles*3,ix.length)
  assert.equal(st.vertices,p.count)
  assert.equal(mesh.visible,ix.length>0)
  if(st.misses)console.log('no mount',key,st.misses,st.parts)
  missed+=st.misses;total+=st.triangles;checks++
  assert.equal(t.stats.missing,0,'finding off fabric '+key)
  if(!mesh.visible)return
  for(const attr of Object.values(geo.attributes))assert(attr.array.every(Number.isFinite),key)
  let longest=0
  const v=new THREE.Vector3(),w=v.clone()
  for(let k=0;k<ix.length;k++){
   const i=ix[k],j=ix[k%3===2?k-2:k+1]
   assert(i<p.count&&j<p.count)
   const len=v.fromBufferAttribute(p,i).distanceTo(w.fromBufferAttribute(p,j))
   if(len>longest)longest=len
  }
  peak=Math.max(peak,longest)
  assert(longest<cap,'loose strip or bridge '+key+' '+longest)
  const before=p.version
  h.pose(dressFit(s.outfit))
  assert.equal(before,p.version,'static facing re-uploaded')
 }
 function choose(top,bottom,n,m){
  s.outfit=layerKey(top,bottom)
  const fit=dressFit(s.outfit)
  s.designs={}
  selectDesigns(fit,[n,m,0,0],s.designs)
  a.render(time+=70)
  const {rings,parts}=h.stats
  if(top!=='sailor')assert(rings>=2&&parts.includes('turned cuffs'))
  if(top==='tunic')assert(parts.includes('shirttail'))
  if(top==='ribbon'||top==='tunic'||top==='classic')assert(parts.includes('collar')&&parts.includes('button stand'))
  if(top==='storm')assert(parts.includes('folded sailor bib'))
  if(!fit.skirt)assert(parts.includes('leg turn-ups'))
  if(top!=='tunic'&&bottom==='classic'&&m===3)assert(parts.includes('storm flap'))
  measure([top,bottom,n,m])
 }
 const bottoms=['classic','gym','indigo','denim','sailor']
 for(const [i,name] of ['classic','gym','ribbon','storm','tunic','tee','sailor'].entries()){
  for(let n=0;n<4;n++)choose(name,bottoms[(n+i)%5],n,(n+2*i)%4)
 }
 choose('storm','classic',1,3)
 choose('tee','denim',1,1)
 s.motion=true
 const cut=(id,y)=>({id,p:id,i:7,cut:true,...cutSite(id,y)})
 s.marks=[cut(1,153),cut(5,293)]
 markRevision++;rebuildRig()
 for(const id of [1,5]){
  for(const n of rig[id].parts.at(-1).nodes){n.px=n.x-=106;n.py=n.y+=16}
 }
 a.render(time+=70)
 measure('after separation',24)
 assert.equal(missed,0)
 console.log('OK',checks,'fitted views',total,'triangles; maximum edge',peak.toFixed(2))
}
