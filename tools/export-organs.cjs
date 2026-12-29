// Node only. Reuse the live procedural meshes and their local animation,
// then pack one indexed, vertex-coloured glTF primitive per structure.
'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const T=require('../three.min.js')
// The scan has a folded collar. The other three clothes share a separate
// torso shell and use the unshifted fit, as in the live game.
const options=process.argv.slice(2)
const fitted=options.includes('--fitted'),withWall=options.includes('--wall')
const paths=options.filter(value=>value!=='--fitted'&&value!=='--wall')
if(paths.length>1||paths[0]?.startsWith('-'))throw Error('Usage: node tools/export-organs.cjs [file.glb] [--fitted] [--wall]')
const out=path.resolve(paths[0]||(withWall?'Undying-anatomy-r29'+(fitted?'':'-sailor')+'.glb':fitted?'Undying-organs-r19-fitted.glb':'Undying-organs-r19.glb'))
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
const footSoft=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)}
const faceState={breath:0}
const s={motion:true,detail:true,pain:0,mind:100,health:100,marks:[],outfit:fitted?'underwear':'sailor'}
const core=['segments.js','layers.js','surface.js','loose.js','organ-model.js','viscera.js','intestinal.js','cavities.js','chest-wall.js','organs.js'].map(file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8')).join('\n')
const {makeOrgans,organLibrary,fitToThorax,buildWallLayers,wallBed}=
 // This neutral rig uses the base 0–100 scale, without shop upgrades.
 Function('THREE','clamp','footSoft','s','faceState','isDown','vitalScale','markRevision','trunk','neckJoint',
  '"use strict";\n'+core+'\nreturn {makeOrgans,organLibrary,fitToThorax,buildWallLayers,wallBed}')(
  T,clamp,footSoft,s,faceState,()=>false,key=>s[key],0,{cuts:[],bands:[]},{mark:null})
const life=makeOrgans(T,new T.Group())
life.ensure()
const parts=life.parts.slice(),names=organLibrary.slice()
assert.equal(parts.length,26)
if(withWall){
 // Keep the existing twenty nodes and morph targets in the same order.
 // Each extra layer is centred for convenient isolation and editing.
 const layers=[
  ['pectoral','muscle','胸大肌，固定于胸廓',.04,.11],
  ['fascia','connective','深筋膜与悬韧带',.26,.19],
  ['lobules','gland','乳腺小叶、导管及其分支',.62,.23],
  ['subcutaneous','fat','浅层脂肪与分隔',.96,.28]
 ]
 for(const {name,geometry,i} of buildWallLayers(T)){
  const [key,finish,description,give,gloss]=layers[i],index=parts.length
  // Map all four layers through one continuous coordinate change. The
  // study is deliberately unconstrained, whereas the portable rig has
  // a fixed inner envelope, including its folded collar. Preserve layer
  // order with a positive sagittal scale at every material coordinate.
  const P=geometry.attributes.position
  const bell=x=>Math.exp(-x*x)
  for(let j=0;j<P.count;j++){
   const x=P.getX(j),w=Math.abs(x),y=P.getY(j),z=P.getZ(j)
   const bed=wallBed(w,y)
   if(fitted){
    const high=bell((y-131)/11.1),low=footSoft(152,166,y)
    const centre=bell(w/8.5),outside=footSoft(20,33,w)
    const depth=(.86-.31*high-.21*low-.18*centre)*(z-bed)
    P.setXYZ(j,x*(1-.074*outside),y+2.35*high,bed+depth-1.32-1.35*centre)
   }else P.setZ(j,bed+.84*(z-bed)-.47-.82*bell((w-10)/7)*bell((y-146)/10))
  }
  geometry.computeBoundingBox();geometry.computeVertexNormals()
  const center=geometry.boundingBox.getCenter(new T.Vector3())
  geometry.translate(-center.x,-center.y,-center.z)
  names.push([key,name,'chestWall',description])
  parts.push({key,index,center,geometry,mesh:new T.Object3D(),wall:true,
   response:{give,gloss,finish,grain:1,squash:give*.4,recoil:.44-.18*give}})
 }
}
const count=parts.length
// Same metric reference used by tools/glb/skin.py for the neutral R13
// rig, so both assets can be imported into the same scene at the origin.
const unit=.002899628132581711,baseY=576.2386
const fps=24,period=15,n=period*fps
const anim={name:'Heartbeat and breathing',channels:[],samplers:[]}
const indices=Array.from({length:count},(_,i)=>i)
const doc={
 asset:{version:'2.0',generator:'Undying R30 · thorax, abdomen and pelvis'},
 extras:{durationSeconds:period,beatsPerMinute:72,breathsPerMinute:16,source:'organ-model.js / organs.js / viscera.js',outfits:['sailor']},
 scene:0,scenes:[{name:'Thorax, abdomen and pelvis',nodes:indices}],
 buffers:[],bufferViews:[],accessors:[],meshes:[],nodes:[],animations:[anim],
 materials:parts.map(({key,index,response:r})=>({
  name:names[index][1]+' / '+r.finish,
  pbrMetallicRoughness:{baseColorFactor:[1,1,1,1],metallicFactor:0,roughnessFactor:+(.684-r.gloss*2.05).toFixed(4)},
  doubleSided:true,extras:{key,finish:r.finish,grain:r.grain}
 }))
}
if(fitted){
 doc.asset.generator='Undying R30 · fitted torso and pelvis'
 doc.extras.outfits=['classic','gym','underwear']
}
if(withWall){
 doc.asset.generator='Undying R30 · thorax, abdomen, pelvis and chest wall'
 doc.extras.source+=' / chest-wall.js'
 doc.extras.study='Schematic game meshes. Separate the last four layers for inspection.'
 const fascia=doc.materials.find(m=>m.extras.key==='fascia')
 fascia.alphaMode='BLEND'
 fascia.pbrMetallicRoughness.baseColorFactor[3]=.49
}
const {add,finish}=require('./glb/binary.cjs')(doc)
let total=0
const input=add(Float32Array.from({length:n+1},(_,i)=>i/fps),'SCALAR',undefined,true)
const tracks=parts.map(()=>({translation:[],rotation:[],scale:[]}))
for(let frame=0;frame<n;frame++){
 const time=frame/fps
 faceState.breath=Math.sin(2*Math.PI*4*time/period)
 life.update(1000+1000*time,0,{cage:2,pick:'',single:false},false)
 for(const {mesh,center,index,wave,wall,response} of parts){
  if(wall){
   const b=faceState.breath,d=response.give
   // A small differential excursion about the deep attachment.
   // fitToThorax supplies the shared rib excursion and garment fit.
   mesh.position.copy(center)
   mesh.position.y+=.24*b*d;mesh.position.z+=.42*b*d
   mesh.scale.set(1+.006*d*b,1,1+.017*b)
  }
  if(wave)(tracks[index].weights??=[]).push(wave.weights.slice())
  fitToThorax(mesh,center,faceState.breath,s.outfit)
  const {position:p,quaternion:q,scale}=mesh,a=tracks[index]
  a.translation.push([p.x*unit,(baseY-p.y)*unit,(p.z+3)*unit])
  a.rotation.push([-q.x,q.y,-q.z,q.w])
  a.scale.push(scale.toArray())
 }
}
for(const {index,key,geometry,wave,response} of parts){
 const [tag,name,family,description]=names[index]
 assert.equal(tag,key)
 const V=geometry.attributes.position.count
 assert(V<65535)
 const P=Float32Array.from(geometry.attributes.position.array,(v,i)=>v*unit*(i%3===1?-1:1))
 const N=Float32Array.from(geometry.attributes.normal.array,(v,i)=>i%3===1?-v:v)
 for(let j=0;j<N.length;j+=3)if(Math.hypot(N[j],N[j+1],N[j+2])<.0001)N[j+2]=1
 const C=Float32Array.from(geometry.attributes.color.array,x=>clamp(x,0,1))
 const F=Uint16Array.from(geometry.index.array)
 assert(F.every(x=>x<V))
 for(let j=0;j<F.length;j+=3)[F[j+1],F[j+2]]=[F[j+2],F[j+1]]
 total+=F.length/3
 const attributes={POSITION:add(P,'VEC3',34962,true),NORMAL:add(N,'VEC3',34962),COLOR_0:add(C,'VEC3',34962)}
 const title=String(index+1).padStart(2,'0')+' '+name+' · '+tag
 const prim={attributes,indices:add(F,'SCALAR',34963),material:index}
 const item={name:title,primitives:[prim]}
 const node={name:title,mesh:index,extras:{key,family,description,
  tissue:{finish:response.finish,yield:response.give,compression:response.squash,recoil:response.recoil}}}
 if(wave){
  const flip=(v,i)=>i%3===1?-v:v
  item.weights=tracks[index].weights[0]
  item.extras={targetNames:['Wall_0','Wall_90','Wall_180','Wall_270']}
  node.extras.contractions=wave.rate
  prim.targets=wave.targets.map(({dp,dn})=>({
   POSITION:add(Float32Array.from(dp,(v,i)=>unit*flip(v,i)),'VEC3',34962,true),
   NORMAL:add(Float32Array.from(dn,flip),'VEC3',34962)
  }))
 }
 doc.meshes.push(item)
 for(const [property,values] of Object.entries(tracks[index])){
  const first=node[property]=values[0]
  if(!values.some(v=>v.some((x,j)=>Math.abs(x-first[j])>1e-8)))continue
  values.push(first)
  const output=add(new Float32Array(values.flat()),property==='weights'?'SCALAR':first.length===4?'VEC4':'VEC3')
  const sampler=anim.samplers.push({input,output,interpolation:'LINEAR'})-1
  anim.channels.push({sampler,target:{node:index,path:property}})
 }
 doc.nodes.push(node)
}
const glb=finish()
fs.mkdirSync(path.dirname(out),{recursive:true})
fs.writeFileSync(out,glb)
console.log(count,'named meshes,',total,'triangles,',anim.channels.length,'channels,',period+'s',glb.length,'bytes')

