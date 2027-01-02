// An editable rack of the game's actual instrument meshes. Keep joint
// pivots and drive them through one forward-and-return demonstration.
// Instances of the chain share meshes but use standard animated glTF
// nodes, so importers need no GPU instancing extension.
'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const T=require('../three.min.js')
const out=path.resolve(process.argv[2]||'dist/Undying-instruments-r29.glb')
const read=name=>fs.readFileSync(path.join(__dirname,'..',name+'.js'),'utf8')
const catalog=read('game').match(/const tools=\[([\s\S]*?)\n\]/)[1]
const labels=Array.from(catalog.matchAll(/^\s*\['([^']+)'/gm),m=>m[1])
assert.equal(labels.length,26,'Expected the complete toolbox')
const columns=Math.ceil(Math.sqrt(labels.length)),rows=Math.ceil(labels.length/columns)
const kit=Function('T','"use strict";\n'+read('instruments')+'\nreturn makeInstruments(T)')(T)
const unit=.002899628132581711,steps=48,dt=1000/steps
const clip={name:'工具展示 · 展开与复位',samplers:[],channels:[]}
const doc={asset:{version:'2.0',generator:'Undying R29 · Instruments'},scene:0,
 scenes:[{name:'工具箱 · '+labels.length+' 件',nodes:[]}],nodes:[],meshes:[],materials:[],buffers:[],bufferViews:[],accessors:[],
 animations:[clip],extras:{source:'instruments.js',units:'metres',pose:'Articulated demonstration'}}
const {add,finish}=require('./glb/binary.cjs')(doc)
const time=add(Float32Array.from({length:2*steps+1},(_,i)=>i/steps),'SCALAR',undefined,true)
const materials=new Map(),meshes=new Map()
function finishIndex(mat){
 if(materials.has(mat))return materials.get(mat)
 const metal=mat.shininess>=52,glow=mat.isMeshBasicMaterial
 const label=glow?'发光':metal?'金属':mat.shininess>=40?'光面':'哑光'
 const item={name:label+' · '+mat.color.getHexString(),doubleSided:true,pbrMetallicRoughness:{
  baseColorFactor:[...mat.color.toArray(),1],metallicFactor:metal?.63:0,
  roughnessFactor:metal?.32:glow?.58:mat.shininess>=40?.43:.76}}
 const index=doc.materials.push(item)-1
 materials.set(mat,index)
 return index
}
function primitive(o,name,instrument){
 if(meshes.has(o))return meshes.get(o)
 const g=o.geometry,{position:p,normal:n,color:c}=g.attributes
 const v=new T.Vector3(),a=v.clone(),b=v.clone(),d=v.clone(),ix=g.index.array
 const ids=new Map(),P=[],N=[],C=[],F=[]
 function vertex(k,normal){
  if(ids.has(k))return ids.get(k)
  const j=ids.size
  ids.set(k,j)
  v.fromBufferAttribute(p,k).multiplyScalar(unit).toArray(P,3*j)
  v.fromBufferAttribute(n,k)
  if(v.lengthSq()<1e-10)v.copy(normal)
  v.normalize().toArray(N,3*j)
  if(c)v.fromBufferAttribute(c,k).clampScalar(0,1).toArray(C,3*j)
  return j
 }
 for(let j=0;j<ix.length;j+=3){
  const x=ix[j],y=ix[j+1],z=ix[j+2]
  a.fromBufferAttribute(p,x);b.fromBufferAttribute(p,y);d.fromBufferAttribute(p,z)
  const face=b.sub(a).cross(d.sub(a))
  if(face.lengthSq()<1e-13)continue
  F.push(vertex(x,face),vertex(y,face),vertex(z,face))
 }
 const attributes={POSITION:add(Float32Array.from(P),'VEC3',34962,true),
  NORMAL:add(Float32Array.from(N),'VEC3',34962)}
 if(c)attributes.COLOR_0=add(Float32Array.from(C),'VEC3',34962)
 const indices=add(ids.size<65535?Uint16Array.from(F):Uint32Array.from(F),'SCALAR',34963)
 const index=doc.meshes.push({name,primitives:[{attributes,indices,material:finishIndex(o.material)}]})-1
 if(o.userData.deforms){
  // Morph offsets use exactly the same vertex order as the indexed
  // base geometry. Sample the working mould, including its normals.
  const mesh=doc.meshes[index],targets=mesh.primitives[0].targets=[]
  mesh.extras={targetNames:[]}
  mesh.weights=[]
  for(let step=1;step<=4;step++){
   instrument.animate(0,step/4)
   const delta=new Float32Array(P.length),normals=new Float32Array(N.length)
   for(const [k,j] of ids){
    v.fromBufferAttribute(p,k).multiplyScalar(unit).sub(a.fromArray(P,3*j)).toArray(delta,3*j)
    v.fromBufferAttribute(n,k).normalize().sub(a.fromArray(N,3*j)).toArray(normals,3*j)
   }
   targets.push({POSITION:add(delta,'VEC3',34962,true),NORMAL:add(normals,'VEC3',34962)})
   mesh.extras.targetNames.push('弯曲 '+step*25+'%')
   mesh.weights.push(0)
  }
  instrument.animate(0,0)
 }
 meshes.set(o,index)
 return index
}
const matrix=new T.Matrix4(),offset=new T.Vector3(),scale=new T.Vector3(),rotation=new T.Quaternion()
function channel(node,key,frames){
 const first=frames[0]
 node[key]=first
 if(!frames.some(a=>a.some((v,j)=>Math.abs(v-first[j])>1e-7)))return
 const loop=frames.concat(frames.slice(0,-1).reverse())
 const output=add(Float32Array.from(loop.flat()),key==='weights'?'SCALAR':key==='rotation'?'VEC4':'VEC3')
 const sampler=clip.samplers.push({input:time,output,interpolation:'LINEAR'})-1
 clip.channels.push({sampler,target:{node:doc.nodes.indexOf(node),path:key}})
}
for(const [i,label] of labels.entries()){
 const instrument=kit.get(i),{root}=instrument
 const name=String(i+1).padStart(2,'0')+' · '+label
 root.updateMatrixWorld(true)
 const center=new T.Box3().setFromObject(root,true).getCenter(new T.Vector3()).multiplyScalar(unit)
 const base={name,children:[],extras:{toolId:i,label},translation:[
  (i%columns-(columns-1)/2)*.42-center.x,((rows-1)/2-Math.floor(i/columns))*.27-center.y,-center.z]}
 doc.scenes[0].nodes.push(doc.nodes.length);doc.nodes.push(base)
 const tracks=[]
 function addNode(o,parent,instance=-1){
  const suffix=instance<0?'部件':'链节'
  const node={name:name+' · '+suffix+' '+(tracks.length+1)}
  if(o.isMesh)node.mesh=primitive(o,node.name,instrument)
  if(instance>=0)node.extras={link:instance}
  ;(parent.children??=[]).push(doc.nodes.length);doc.nodes.push(node)
  tracks.push({o,instance,node,translation:[],rotation:[],scale:[]})
  for(const child of o.children){
   if(child.isInstancedMesh)for(let k=0;k<child.count;k++)addNode(child,node,k)
   else addNode(child,node)
  }
 }
 for(const o of root.children)addNode(o,base)
 for(let j=0;j<=steps;j++){
  const p=i===4||i===7?.86:.5-.5*Math.cos(Math.PI*j/steps)
  instrument.animate(j*dt,p,j?dt:0)
  for(const track of tracks){
   const {o,instance}=track
   if(o.userData.deforms){
    const weights=doc.meshes[track.node.mesh].weights
    ;(track.weights??=[]).push(weights.map((_,k)=>Math.max(0,1-Math.abs(p*weights.length-k-1))))
   }
   o.updateMatrix()
   if(instance>=0){o.getMatrixAt(instance,matrix);matrix.premultiply(o.matrix)}
   else matrix.copy(o.matrix)
   matrix.decompose(offset,rotation,scale)
   const q=rotation.normalize().toArray(),prev=track.rotation.at(-1)
   if(prev&&q.reduce((sum,x,k)=>sum+x*prev[k],0)<0)for(let k=0;k<4;k++)q[k]*=-1
   track.translation.push(offset.multiplyScalar(unit).toArray())
   track.rotation.push(q);track.scale.push(scale.toArray())
  }
 }
 for(const track of tracks)for(const k of ['translation','rotation','scale','weights']){
  if(track[k])channel(track.node,k,track[k])
 }
}
const data=finish()
fs.mkdirSync(path.dirname(out),{recursive:true})
fs.writeFileSync(out,data)
console.log(out,labels.length,'instruments,',meshes.size,'meshes,',clip.channels.length,'channels,',data.length,'bytes')
