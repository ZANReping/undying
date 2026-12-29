// Export the game's actual outerwear, crown meshes and nail plates in metres.
// One selectable glTF mesh per piece, one primitive per surface finish.
'use strict'
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict')
const THREE=require('../three.min.js'),V=THREE.Vector3
const src=require('./glb/rig-source.cjs')
const out=path.resolve(process.argv[2]||'dist/Undying-atelier-r30.glb')
const doc={asset:{version:'2.0',generator:'Undying R30 · Atelier'},scene:0,
 scenes:[{name:'外套、头饰与美甲',nodes:[]}],nodes:[],meshes:[],materials:[],accessors:[],buffers:[],bufferViews:[],
 extras:{units:'metres',pose:'Separated by item, one pose per sleeve or front at a time',source:'millinery.js, craft.js, lacquer.js, coat.js, coat-pattern.js'}}
const {add,blob,finish}=require('./glb/binary.cjs')(doc)
const metre=.002899628132581711,clamp=(n,a=0,b=100)=>Math.min(b,Math.max(a,n))
function group(name,x,y){
 doc.scenes[0].nodes.push(doc.nodes.length)
 const obj={name,children:[],translation:[x,y,0]}
 doc.nodes.push(obj)
 return obj
}
const materials=new Map()
function material(name,opacity,texture=null){
 const key=texture===null?name:name+' · '+doc.images[texture].name
 if(!materials.has(key)){
  const roughness={cotton:.94,cloth:.84,twill:.89,leather:.48,satin:.47,metal:.24,pearl:.19,enamel:.28,shade:.18,glass:.08,polish:.21}
  const pbrMetallicRoughness={metallicFactor:name==='metal'?.78:0,roughnessFactor:roughness[name]??.68,
   baseColorFactor:[1,1,1,opacity]}
  if(texture!==null)pbrMetallicRoughness.baseColorTexture={index:texture}
  materials.set(key,doc.materials.length)
  doc.materials.push({name:key,pbrMetallicRoughness,alphaMode:opacity<1?'BLEND':'OPAQUE',doubleSided:true})
 }
 return materials.get(key)
}
// Store the nine colours as texels on a single row. Material variants
// only replace this row. The editable crown and seam vertices are shared.
const {deflateSync,crc32}=require('node:zlib')
function chunk(type,bytes){
 const out=Buffer.alloc(12+bytes.length)
 out.writeUInt32BE(bytes.length,0);out.write(type,4);bytes.copy(out,8)
 out.writeUInt32BE(crc32(out.subarray(4,-4)),8+bytes.length)
 return out
}
function swatches(styles){
 const extension='KHR_materials_variants'
 const order=[1,2,3,7,4,5,6,8,9] // band's inner edge blends into the lining
 const width=16
 doc.extensionsUsed=[extension]
 doc.extensions={[extension]:{variants:styles.map(([name])=>({name}))}}
 doc.samplers=[{magFilter:9729,minFilter:9729,wrapS:33071,wrapT:33071}]
 doc.images=styles.map(palette=>{
  const header=Buffer.alloc(13),row=Buffer.alloc(1+width*3)
  header.writeUInt32BE(width,0);header.writeUInt32BE(1,4)
  header[8]=8;header[9]=2
  order.forEach((key,i)=>row.writeUIntBE(palette[key],1+i*3,3))
  const png=Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),
   chunk('IDAT',deflateSync(row)),chunk('IEND',Buffer.alloc(0))])
  return {name:palette[0],bufferView:blob(png),mimeType:'image/png'}
 })
 doc.textures=styles.map((_,source)=>({sampler:0,source}))
 const tint=new THREE.Color()
 return (rgb,indices,name,alpha)=>{
  const uv=new Float32Array(2*rgb.length/3)
  for(let i=0;i<rgb.length/3;i++){
   const k=order.indexOf(styles[0].indexOf(tint.fromArray(rgb,i*3).getHex()))
   assert(k>=0)
   uv[i*2]=(k+.5)/width;uv[i*2+1]=.5
  }
  // A face spanning non-adjacent texels would interpolate unrelated colours.
  for(let i=0;i<indices.length;i+=3){
   const a=uv[2*indices[i]],b=uv[2*indices[i+1]],c=uv[2*indices[i+2]]
   assert((Math.max(a,b,c)-Math.min(a,b,c))*width<=1)
  }
  rgb.fill(1)
  const mappings=styles.map((_,i)=>({material:material(name,alpha,i),variants:[i]}))
  return {uv,material:mappings[0].material,extensions:{[extension]:{mappings}}}
 }
}
function primitive(geo,origin,local,name,alpha=1,piece=-1,finishes=null){
 const nail=piece>=0,reflect=local.determinant()<0
 const {position,normal,trim,color}=geo.attributes
 const n=position.count/(nail?5:1),nix=geo.index.count/(nail?5:1)
 const base=nail?n*piece:0,offset=nail?nix*piece:0
 const P=new Float32Array(3*n),N=new Float32Array(3*n),C=new Float32Array(3*n)
 const I=n>65535?new Uint32Array(nix):new Uint16Array(nix)
 const v=new V(),rose=new THREE.Color(0xe7aaa5),shell=new THREE.Color(0xffede4)
 for(let i=0;i<n;i++){
  const j=base+i
  v.fromBufferAttribute(position,j).sub(origin).applyMatrix3(local).multiplyScalar(metre).toArray(P,3*i)
  v.fromBufferAttribute(normal,j).applyMatrix3(local)
  if(v.lengthSq()<1e-10)v.set(0,0,1)
  v.normalize().toArray(N,3*i)
  if(nail){
   const u=trim.getX(j),t=trim.getY(j),edge=clamp((t-.8-.06*u*u)*35,0,1)
   rose.clone().lerp(shell,edge).toArray(C,3*i)
  }else{
   for(let c=0;c<3;c++)C[3*i+c]=clamp(color.array[3*j+c],0,1)
  }
 }
 for(let i=0;i<nix;i+=3)for(let c=0;c<3;c++){
  const k=geo.index.array[offset+i+(reflect&&c?3-c:c)]-base
  assert(k>=0&&k<n)
  I[i+c]=k
 }
 const look=finishes?.(C,I,name,alpha)
 const attributes={POSITION:add(P,'VEC3',34962,true),NORMAL:add(N,'VEC3',34962),COLOR_0:add(C,'VEC3',34962)}
 if(look)attributes.TEXCOORD_0=add(look.uv,'VEC2',34962)
 return {attributes,indices:add(I,'SCALAR',34963),material:look?.material??material(name,alpha),
  extensions:look?.extensions}
}
function place(parent,name,x,y,primitives,extras){
 assert(primitives.length)
 parent.children.push(doc.nodes.length)
 doc.nodes.push({name,mesh:doc.meshes.length,translation:[x,y,0],extras})
 doc.meshes.push({name,primitives})
}
function exportCloth(item,slot){
 const {mesh}=item.fabric,{width,height,data}=mesh.material.map.image
 const header=Buffer.alloc(13),pixels=Buffer.alloc(height*(width+1))
 header.writeUInt32BE(width,0);header.writeUInt32BE(height,4);header[8]=8
 for(let j=0;j<height;j++)for(let i=0;i<width;i++){
  const v=data[4*(j*width+i)]/255
  pixels[j*(width+1)+1+i]=Math.round(255*(v<=.0031308?v*12.92:1.055*v**(1/2.4)-.055))
 }
 const png=Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),
  chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))])
 const source=doc.images.push({name:item.label,bufferView:blob(png),mimeType:'image/png'})-1
 const texture=doc.textures.push({sampler:slot,source})-1
 const index=material(mesh.material.name,1,texture)
 doc.materials[index].pbrMetallicRoughness.roughnessFactor=mesh.material.roughness
 return {uv:mesh.geometry.attributes.uv.array,material:index}
}
function coats(avatar,styles,config){
 const mirror=new THREE.Matrix3().set(1,0,0,0,-1,0,0,0,1)
 const row=group('外套',0,-.91)
 const sampler=doc.samplers.push({magFilter:9729,minFilter:9987,wrapS:10497,wrapT:10497})-1
 for(const [j,style] of styles.entries()){
  s.coat=config({style})
  for(let i=0;i<36;i++)avatar.coats.update(602+i*17,null,null)
  const item=avatar.coats.item,{mesh}=item.fabric
  const origin=new THREE.Box3().setFromBufferAttribute(mesh.geometry.attributes.position).getCenter(new V())
  const shape=primitive(mesh.geometry,origin,mirror,mesh.material.name,1,-1,()=>exportCloth(item,sampler))
  place(row,item.label,.68*(j-1),0,[shape],{key:style,slot:'coat',price:0})
  // Sample poses from the same spring and contact solver as play.
  // Match the first two keys of earlier exports and use one independent
  // pose per side. A zip pose includes both tapes and the actual slider.
  const garment=doc.meshes.at(-1),samples=[]
  for(const [n,label] of [[100,'盖过指尖'],[-70,'手肘'],[-100,'上臂']]){
   for(const side of [0,1])samples.push({name:(side?'左袖':'右袖')+' · '+label,cuffs:side?[0,n]:[n,0]})
  }
  if(item.fabric.zip)for(const zip of [50,100])samples.push({name:zip===50?'拉链 · 半开':'拉链 · 敞开',zip})
  garment.weights=samples.map(()=>0)
  garment.extras={targetNames:samples.map(v=>v.name)}
  const {position,normal}=mesh.geometry.attributes
  const base=position.array.slice(),rest=normal.array.slice()
  shape.targets=[]
  let time=1197
  for(const {cuffs,zip} of samples){
   s.coat=config({style,cuffs,zip})
   for(let i=0;i<65;i++)avatar.coats.update(time+=17,null,null)
   assert.equal(avatar.coats.item,item)
   const d=new Float32Array(base.length),n=new Float32Array(base.length)
   for(let k=0;k<d.length;k+=3){
    const dx=position.array[k]-base[k],dy=position.array[k+1]-base[k+1],dz=position.array[k+2]-base[k+2]
    if(dx*dx+dy*dy+dz*dz<.26**2)continue
    d[k]=dx*metre;d[k+1]=-dy*metre;d[k+2]=dz*metre
    n[k]=normal.array[k]-rest[k];n[k+1]=rest[k+1]-normal.array[k+1];n[k+2]=normal.array[k+2]-rest[k+2]
   }
   shape.targets.push({POSITION:add(d,'VEC3',34962,true),NORMAL:add(n,'VEC3',34962)})
  }
 }
}
function atelier(avatar,items,catalog,styles){
 const finishes=swatches(styles)
 const rows={hat:group('帽子',0,.49),eyes:group('眼镜',0,.22),extra:group('饰品',0,.01)}
 const mirror=new THREE.Matrix3().set(1,0,0,0,-1,0,0,0,1)
 for(const id of items){
  const [title,price,slot]=catalog[id],{root}=avatar.headwear.get(id)
  const bbox=new THREE.Box3().setFromObject(root),origin=bbox.getCenter(new V())
  const list=[]
  root.traverse(o=>{
   if(o.isMesh)list.push(primitive(o.geometry,origin,mirror,o.material.name,o.material.opacity,-1,id==='cloud'?finishes:null))
  })
  const row=rows[slot],j=row.children.length
  const x=slot==='extra'?(j<2?-.69+.39*j:.016+.132*(j-2)):slot==='hat'?(j-1.5)*.385:(j-2)*.36
  place(row,title,x,0,list,{key:id,slot,price})
 }
 for(const [i,b] of avatar.patient.nails.batches.entries()){
  const parent=group(['右手','左手','右脚','左脚'][i],(i-1.5)*.204,-.21)
  assert(b.mesh.visible)
  for(const r of b.records){
   const z=r.normal.clone().normalize(),x=new V().crossVectors(r.axis,z).normalize(),y=new V().crossVectors(z,x)
   const frame=new THREE.Matrix3().set(x.x,x.y,x.z,y.x,y.y,y.z,z.x,z.y,z.z)
   assert(Math.abs(frame.determinant()-1)<1e-6)
   const shape=primitive(b.mesh.geometry,r.center,frame,'polish',1,r.f)
   place(parent,r.label,.031*(r.f-2),0,[shape],{key:r.key,limb:b.id,finger:r.f})
  }
 }
}
// Use the regular startup path so the exported plates are taken from
// the fitted avatar after skinning, including left / right orientation.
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
 ward.render(601)
 atelier(ward,headItems,headCatalog,bakerStyles)
 coats(ward,coatStyles,readCoat)
`)
assert.equal(doc.meshes.length,40)
const glb=finish()
fs.mkdirSync(path.dirname(out),{recursive:true})
fs.writeFileSync(out,glb)
console.log(out,doc.meshes.length,'items',glb.length,'bytes')
