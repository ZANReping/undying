// Full-resolution fitted meshes in metres. Each pair has its own origin
// for easy alignment in an editor. A second row uses the physical geometry
// of both shoes and stockings once removed and resting on a flat surface.
'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const THREE=require('../three.min.js')
const out=path.resolve(process.argv[2]||'dist/Undying-footwear-r29.glb')
const doc={asset:{version:'2.0',generator:'Undying R29 · Fitting room'},scene:0,
 scenes:[{name:'鞋袜 · 穿着与脱下',nodes:[]}],nodes:[],meshes:[],materials:[],buffers:[],bufferViews:[],accessors:[],
 images:[],textures:[],samplers:[{magFilter:9729,minFilter:9987,wrapS:10497,wrapT:33071}],
 extras:{units:'metres',pose:'Static, full detail',source:'footwear.js, hosiery.js, shoe-shapes.js, loose-wear.js'}}
const {add,blob,finish}=require('./glb/binary.cjs')(doc)
const scale=.002899628132581711
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x))
const materials=new Map()
function material(name,roughness,metallic=0,blend=false){
 if(!materials.has(name)){
  materials.set(name,doc.materials.length)
  doc.materials.push({name,doubleSided:true,alphaMode:blend?'BLEND':'OPAQUE',
   pbrMetallicRoughness:{metallicFactor:metallic,roughnessFactor:roughness}})
 }
 return materials.get(name)
}
// Use the same stitch chart and the actual fragment shader. A flat
// map survives roll-up because the courses belong to the moving yarn.
const yarnTextures=new Map()
function knit(item){
 const label=item.key+item.style.sockTone+(item.style.lace?'lace'+item.style.lace:'')
 if(yarnTextures.has(label))return yarnTextures.get(label)
 const file=path.join(__dirname,'glb/yarn',label+'.png')
 const bytes=fs.readFileSync(file)
 const view=blob(bytes),image=doc.images.push({name:label,mimeType:'image/png',bufferView:view})-1
 const index=doc.textures.push({name:label,source:image,sampler:0})-1
 const finish=material(item.mesh.name.slice(1)+' '+label,item.mesh.material.roughness,0,item.mesh.material.transparent)
 doc.materials[finish].pbrMetallicRoughness.baseColorTexture={index}
 yarnTextures.set(label,finish)
 return finish
}
function append(root,item){
 const {mesh,kind,key,id}=item,g=mesh.geometry,A=g.attributes
 const shoe=kind==='shoe',side=id===5?'R':'L'
 const released=root.extras.pose==='released'
 // Game +Z maps to vertical +Y for the second row. Geometry and
 // normals receive the same rotation, including the mirrored left sole.
 const m=released?new THREE.Matrix4().makeRotationX(-Math.PI/2).multiply(mesh.matrixWorld):mesh.matrixWorld
 const mirror=m.determinant()<0
 const offset=new THREE.Vector3(-314,518,0)
 if(released){
  const bounds=new THREE.Box3()
  for(let j=0;j<A.position.count;j++)bounds.expandByPoint(offset.fromBufferAttribute(A.position,j).applyMatrix4(m))
  bounds.getCenter(offset).negate()
  offset.y=-bounds.min.y
  // Leave space between the two cuffs and between a settled boot and
  // the full length of an unfolded stocking. Never scale the geometry.
  offset.x+=id===5?-28:28
  if(!shoe)offset.z+=172
 }
 const nmat=new THREE.Matrix3().getNormalMatrix(m)
 const V=new THREE.Vector3(),n=A.position.count
 const P=new Float32Array(n*3),N=new Float32Array(n*3),C=new Float32Array(n*(shoe?4:2))
 for(let i=0;i<n;i++){
  V.fromBufferAttribute(A.position,i).applyMatrix4(m)
  V.add(offset).multiplyScalar(scale).toArray(P,i*3)
  V.fromBufferAttribute(A.normal,i).applyMatrix3(nmat)
  if(V.lengthSq()<1e-10)V.set(0,1,0)
  V.normalize().toArray(N,i*3)
  if(shoe){
   for(let j=0;j<3;j++)C[4*i+j]=clamp(A.color.array[3*i+j])
   C[4*i+3]=1
  }else{
   C[2*i]=A.course.getX(i)/(2*Math.PI)
   C[2*i+1]=clamp((A.course.getY(i)-item.top)/(72-item.top))
  }
 }
 const groups=new Map(),fabric=shoe?null:knit(item)
 for(let j=g.drawRange.start;j<g.drawRange.start+g.drawRange.count;j+=3){
  const a=g.index.array[j],b=g.index.array[j+1],c=g.index.array[j+2]
  let coat
  if(shoe){
   const rough=A.finish.getX(a),metal=A.finish.getY(a)
   coat=metal>.1?material('五金',.31,.58):rough>.65?material('织物与橡胶',.78):
    rough<.39?material('抛光皮革',.33):material('皮革与缝线',.5)
  }else coat=fabric
  if(!groups.has(coat))groups.set(coat,[])
  groups.get(coat).push(a,mirror?c:b,mirror?b:c)
 }
 const attributes={POSITION:add(P,'VEC3',34962,true),NORMAL:add(N,'VEC3',34962)}
 if(shoe)attributes.COLOR_0=add(C,'VEC4',34962)
 else attributes.TEXCOORD_0=add(C,'VEC2',34962)
 const primitives=[]
 for(const [mat,list] of groups){
  const index=n>65535?Uint32Array.from(list):Uint16Array.from(list)
  primitives.push({attributes,indices:add(index,'SCALAR',34963),material:mat})
 }
 const tone=shoe?item.tone:item.style.sockTone
 const dye=root.extras.sockDye
 const name=(shoe?mesh.name:dye.startsWith(mesh.name.slice(1))?mesh.name[0]+dye:mesh.name+' · '+dye)+' · '+side+(released?' · 脱下':'')
 root.children.push(doc.nodes.length)
 doc.nodes.push({name,mesh:doc.meshes.length,extras:{kind,key,side,tone,lace:shoe?0:item.style.lace,pose:root.extras.pose}})
 doc.meshes.push({name,primitives})
}
// Load the normal game assembly in a CPU-only host. No GPU or browser
// is necessary and no model data is duplicated in the exporter.
const src=require('./glb/rig-source.cjs')
const context=new Proxy({canvas:{width:500,height:500}},{get:(o,k)=>o[k]||(()=>({addColorStop(){},data:[]}))})
const document={getElementById:()=>({getContext:()=>context}),createElement:()=>({getContext:()=>context})}
const Path2D=class{},el=()=>({}),cut=()=>null,dialog={},damage={},markRevision=0
const s={health:100,mind:100,pain:0,outfit:'sailor',marks:[],motion:true}
THREE.TextureLoader.prototype.load=()=>new THREE.Texture()
THREE.WebGLRenderer=class{
 constructor(){this.capabilities={};this.shadowMap={};this.domElement={}}
 getContext(){return {getExtension(){return null}}}
 setSize(){}setClearColor(){}setScissorTest(){}setScissor(){}setViewport(){}
 render(scene){scene.updateMatrixWorld(true)}
}
eval(src+'\n'+`
 rebuildRig()
 const ward=createAvatar()
 s.footwear=barePair()
 // Eight complete style rows, each followed by the same items released.
 const chart=[
  ...shoePairs.map(([shoe,sock])=>[shoe,0,sock,0]),
  ['loafers',1,'long',1],['sneakers',1,'short',1],['boots',1,'nude',0],['sandals',1,'slouch',0],
  ['loafers',2,'long',2],['sneakers',2,'short',2],['boots',2,'slouch',1],['sandals',2,'fishnet',0],
  ['loafers',3,'long',3],['sneakers',3,'slouch',2],['boots',3,'short',3],['sandals',3,'slouch',3],
  ...[0,1,2,3].map(i=>['slippers',i,'liner',i]),
  ...['maryjanes','heels','sandals'].flatMap((key,i)=>[0,1,2,3].map(j=>[key,j,['white','black','nude'][i],0,j+1]))
 ]
 for(const [i,[shoe,shoeTone,sock,sockTone,lace=0]] of chart.entries()){
  const shoeDye=shoeStyles[shoe][shoeTone][0],sockDye=sheerSock(sock)?sockNames[sock]+(lace?' · '+laceStyles[lace]:''):sockStyles[sock][sockTone][0]
  const name=(shoe==='slippers'?shoeDye:shoeDye+shoeNames[shoe])+' × '+sockDye+(sheerSock(sock)?'':sockNames[sock])
  const x=(i%4-1.5)*.4,z=Math.floor(i/4)*1.34
  for(const f of s.footwear)Object.assign(f,{shoe,sock,shoeTone,sockTone,lace})
  ward.render(1000+i*2200)
  for(let j=0;j<105;j++)simulate()
  ward.render(3020+i*2200)
  ward.scene.updateMatrixWorld(true)
  const pieces=ward.patient.footwear.sides.flatMap(slot=>[slot.shoe,slot.sock])
  const floor=Math.min(...pieces.map(p=>new THREE.Box3().setFromObject(p.mesh,true).min.y))
  const root={name,translation:[x,-(floor+518)*scale,z],children:[],extras:{pose:'fitted',pair:i,sockDye,shoeDye}}
  doc.scenes[0].nodes.push(doc.nodes.length);doc.nodes.push(root)
  for(const item of pieces)append(root,item)

  // Unfasten through the normal wardrobe path, then settle the props
  // away from the bed, letting the knit unfold under its own weight.
  const previous=s.footwear
  s.footwear=barePair()
  const {loose}=ward.patient.footwear,props=ward.ward.props
  loose.fromCloset(previous)
  const released=[...loose.live.values()]
  assert.equal(released.length,4)
  for(const {p,row} of released){
   p.pos.set(-190+side(row.id)*95,row.kind==='shoe'?330:610,wardFloorZ+145)
   p.q.identity();props.sync(p);props.wake(p)
  }
  for(let j=0;j<270&&released.some(({p})=>!p.sleep);j++)props.tick()
  ward.scene.updateMatrixWorld(true)
  const looseRoot={name:name+' · 脱下',translation:[x,0,z+.46],children:[],extras:{pose:'released',pair:i,sockDye,shoeDye}}
  doc.scenes[0].nodes.push(doc.nodes.length);doc.nodes.push(looseRoot)
  for(const {p,item} of released){
   assert(p.sleep,item.mesh.name+' did not settle')
   append(looseRoot,item)
  }
  loose.clear()
 }
`)
assert.equal(doc.meshes.length,256)
assert.equal(doc.images.length,32)
fs.mkdirSync(path.dirname(out),{recursive:true})
fs.writeFileSync(out,finish())
console.log(out,doc.nodes.length,'nodes,',doc.meshes.length,'full-resolution meshes')
