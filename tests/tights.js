// node tests/continuity.cjs --tights
{
 const {tights,mesh:body,footwear}=a.patient
 const {stats,mesh}=tights,geo=mesh.geometry
 const render=()=>a.render(t+=17)
 let t=1500
 function compile(mat){
  const shader={...THREE.ShaderLib.phong,uniforms:{}}
  mat.onBeforeCompile(shader)
  assert(shader.fragmentShader.includes('uniform float tightsStyle;'))
  return shader
 }
 Object.assign(s,{footwear:barePair(),motion:true,detail:true,pain:0,training:{retain:{active:1}}})
 for(let i=0;i<35;i++)simulate()
 render()
 assert.equal(stats.builds,0)
 assert.equal(mesh.visible,false)
 const shader=compile(body.material),toe=compile(mesh.material)
 assert(shader.fragmentShader.includes('layTights(track'))
 assert.equal(shader.uniforms.tightsStyle,toe.uniforms.tightsStyle)
 const boots=Object.assign(s.footwear[0],{shoe:'boots',sock:'long'})
 const silk=Object.assign(s.footwear[1],{sock:'white',thickness:8})
 for(const [i,key] of ['sailor','classic',layerKey('tee','indigo'),layerKey('ribbon','denim')].entries()){
  Object.assign(s,{outfit:key,tights:i+1})
  render()
  assert(mesh.visible&&stats.feet===2&&stats.triangles>2000)
  assert.equal(shader.uniforms.tightsStyle.value,i+1)
  assert.equal(footwear.sides[0].shoe.key,boots.shoe)
  assert.equal(footwear.sides[1].sock.key,silk.sock)
  const version=geo.attributes.position.version
  tights.pose(dressFit(key))
  assert.equal(geo.attributes.position.version,version,'static stance uploaded again')
  const {position:p,normal:n}=geo.attributes
  for(const attr of [p,n])assert(attr.array.every(Number.isFinite))
  for(const id of [5,6]){
   const ix=tights.toeFaces(id),outer=footwear.sides[id-5].sock
   const col=sockColumns+1,first=ix[0],end=Math.max(ix.at(-1),ix.at(-2))
   // Identical topology in the toe box. The thinnest outer sock must
   // still cover the base layer and the back seam must remain welded.
   const courses=(end-first)/col,offset=outer.pos.length-3-3*courses*col
   assert(Number.isInteger(courses)&&courses>8)
   let outside=0
   for(let j=0;j<courses;j++){
    const a=3*(first+j*col),b=a+3*sockColumns
    for(let h=0;h<3;h++)assert.equal(p.array[a+h],p.array[b+h])
    for(let k=a;k<b;k+=3){
     const v=offset+k-3*first
     let gap=0
     for(let h=0;h<3;h++)gap+=(outer.pos[v+h]-p.array[k+h])*n.array[k+h]
     if(gap>.1)outside++
    }
   }
   assert.equal(outside,courses*sockColumns,'outer sock crossed the foot layer')
  }
 }
 const pair=s.footwear
 s.footwear=barePair();s.outfit='sailor';render()
 function ray(){
  const v=new THREE.Vector3(288,-437,0).project(a.controls.camera)
  return a.controls.hit((v.x+1)*313.5,(1-v.y)*313.5)
 }
 const hit=ray()
 assert.equal(hit.region,5)
 const mark={...surfaceLayer(hit),p:5,i:0,x:hit.x,y:hit.y,region:5,spatial:true,
  trace:[[hit.x,hit.y,hit.depthZ,.14]]}
 assert(mark.cloth&&mark.tights===4)
 assert(!surfaceLayer({x:291,y:290,p:5,region:5}).tights,'skirt lining lost its layer')
 s.marks=[mark];markRevision++;render()
 assert(a.patient.tissue.patch.visible)
 for(const style of [0,1,4]){
  s.tights=style;render()
  assert.equal(!!ray().fabric,!!style)
  assert.equal(retainsMark(mark),style===4)
  assert.equal(a.patient.tissue.patch.visible,style===4,'different knit inherited old mark')
 }
 s.marks=[];markRevision++;s.footwear=pair;render()
 const c=rig[5].main,edge=c.edges.at(-1),n=edge.b
 const prev=geo.attributes.position.array.slice()
 grab={c,edge,k:.95,n,x:n.x,y:n.y,raise:34,roll:0,startX:n.x,startY:n.y}
 for(let i=0;i<21;i++){
  grab.x=grab.startX-3*i;grab.raise=33+2*i
  simulate();render()
 }
 grab=null
 assert(geo.attributes.position.array.some((v,i)=>Math.abs(v-prev[i])>15))
 assert.equal(stats.builds,1)
 s.footwear=barePair()
 const archive=new Map()
 wardArchive.ok=()=>true
 wardArchive.put=async(key,data)=>{archive.set(key,structuredClone(data))}
 wardArchive.get=async key=>structuredClone(archive.get(key))
 wardArchive.forget=async()=>{}
 s.marks=[{id:5,p:5,i:7,cut:true,...cutSite(5,328)}]
 markRevision++;rebuildRig();simulate();render()
 assert.equal(a.remnants.capture(),1)
 s.tights=0;s.marks=[];markRevision++;rebuildRig();render()
 assert(!mesh.visible&&stats.feet===0)
 const part=[...a.remnants.items.values()][0]
 const pack=[...archive.values()][0]
 for(const type of ['skin','tights']){
  const j=pack.meshes.findIndex(m=>m.style.type===type)
  assert(j>=0)
  assert.equal(compile(part.group.children[j].material).uniforms.tightsStyle.value,4)
 }
 console.log('OK four knit styles, stacked shoe and thin sock, toe motion, retained material and pose cache')
}
