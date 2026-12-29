// Export the actual viewer meshes as individually selectable, named parts.
// All layers share one origin so that restoring a layer is lossless.
'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const T=require('../three.min.js')
const directory=path.resolve(process.argv[2]||'dist')
const source=['salon','features','airway','neuro-model'].map(file=>fs.readFileSync(path.join(__dirname,'..',file+'.js'),'utf8')).join('\n')
const lerp=(a,b,k)=>a+(b-a)*k
const soft=(a,b,x)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u)}
const {makeNeuroModel,makeOpticalSection}=Function('footSoft','lerp',
 '"use strict";\n'+source+'\nreturn {makeNeuroModel,makeOpticalSection}')(soft,lerp)
const scale=.002899628132581711
fs.mkdirSync(directory,{recursive:true})
function save(name,model,origin){
 const nodes=[],meshes=[],materials=[],title='Undying R29 · '+name
 const doc={
  asset:{version:'2.0',generator:title},scene:0,scenes:[{name:title,nodes:[]}],
  extras:{source:'neuro-model.js',units:'metres',study:'Stylised game models'},
  buffers:[],bufferViews:[],accessors:[],meshes,nodes,materials
 }
 const {add,finish}=require('./glb/binary.cjs')(doc)
 let count=0
 for(const [key,part] of Object.entries(model.layers)){
  const i=nodes.length,g=part.geometry,mat=part.material
  const {position:p,normal:n,color:c}=g.attributes
  const indices=g.index.array
  const P=[],N=[],C=[],F=[],ids=new Map()
  const a=new T.Vector3(),b=a.clone(),d=a.clone(),normal=a.clone()
  function vertex(k,face){
   if(ids.has(k))return ids.get(k)
   const j=ids.size
   ids.set(k,j)
   P.push(p.getX(k)*scale,-p.getY(k)*scale,p.getZ(k)*scale)
   normal.fromBufferAttribute(n,k)
   if(normal.lengthSq()<1e-10)normal.copy(face)
   normal.normalize()
   N.push(normal.x,-normal.y,normal.z)
   for(let h=0;h<3;h++)C.push(Math.min(1,Math.max(0,c.array[3*k+h])))
   return j
  }
  for(let j=0;j<indices.length;j+=3){
   const x=indices[j],y=indices[j+1],z=indices[j+2]
   a.fromBufferAttribute(p,x);b.fromBufferAttribute(p,y);d.fromBufferAttribute(p,z)
   const area=b.sub(a).cross(d.sub(a))
   if(area.lengthSq()<1e-14)continue
   // A Y reflection changes handedness.
   F.push(vertex(x,area),vertex(z,area),vertex(y,area))
  }
  assert(F.length&&N.length===C.length&&P.length===C.length)
  const attributes={POSITION:add(Float32Array.from(P),'VEC3',34962,true),
   NORMAL:add(Float32Array.from(N),'VEC3',34962),COLOR_0:add(Float32Array.from(C),'VEC3',34962)}
  const IndexType=ids.size<65535?Uint16Array:Uint32Array
  const prim={attributes,indices:add(IndexType.from(F),'SCALAR',34963),material:i}
  const label=String(i+1).padStart(2,'0')+' '+part.name+' · '+key
  const material={name:label,doubleSided:true,pbrMetallicRoughness:{
   baseColorFactor:[...mat.color.toArray(),mat.opacity],metallicFactor:0,
   roughnessFactor:Math.pow(2/(2+mat.shininess),.25)}}
  if(mat.transparent)material.alphaMode='BLEND'
  materials.push(material)
  nodes.push({name:label,mesh:i,translation:origin,extras:{key}})
  meshes.push({name:label,primitives:[prim]})
  doc.scenes[0].nodes.push(i);count+=F.length/3
 }
 const data=finish()
 fs.writeFileSync(path.join(directory,'Undying-'+name+'-r29.glb'),data)
 console.log(name,nodes.length,'layers,',count,'triangles,',data.length,'bytes')
}
// Use the same central axis, standing height and anterior direction as
// export-organs.cjs. The isolated globe is centred for inspection.
save('head',makeNeuroModel(T,true),[0,(576.2386-60)*scale,3*scale])
save('eye-section',makeOpticalSection(T),[0,0,0])
