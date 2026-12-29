// Verify the real sagittal intersections without a GPU.
'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const T=require('../three.min.js')
const source=['salon','features','airway','neuro-model','median'].map(file=>fs.readFileSync(path.join(__dirname,'..',file+'.js'),'utf8')).join('\n')
const lerp=(a,b,t)=>a+(b-a)*t
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)}
const {makeNeuroModel,medianLayer}=Function('footSoft','lerp','"use strict";\n'+source+'\nreturn {makeNeuroModel,medianLayer}')(smooth,lerp)
const {layers}=makeNeuroModel(T,true)
let total=0
for(const key of ['oral','upper','lower','jaw','maxilla','arches','pharynx','epiglottis','larynx','trachea','cervicalEsophagus']){
 const layer=medianLayer(T,layers[key],key)
 assert(layer&&layers[key]===layer.parent,key+' cap unattached')
 const g=layer.geometry,p=g.attributes.position,ix=g.index.array
 const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3()
 let area=0
 for(let j=0;j<ix.length;j+=3){
  a.fromBufferAttribute(p,ix[j]);b.fromBufferAttribute(p,ix[j+1]);c.fromBufferAttribute(p,ix[j+2])
  const m=b.sub(a).cross(c.sub(a)).x*.5
  assert(m>0,key+' inverted face')
  area+=m
 }
 // A ray down the transverse midline crosses both walls of each
 // channel, but not its air space. The tongue is solid at its centre.
 const test=new T.Raycaster(),v=new T.Vector3()
 function tissue(y,z){
  test.set(v.set(35,y,z),new T.Vector3(-1,0,0))
  const hits=[]
  T.Mesh.prototype.raycast.call(layer,test,hits)
  return hits.length>0
 }
 if(key==='oral')assert(tissue(30,10)&&!tissue(24,10)&&area>135)
 if(key==='jaw')assert(tissue(35,20))
 if(key==='maxilla')assert(tissue(19.5,16))
 if(key==='pharynx')assert(!tissue(26,-1))
 if(key==='trachea'||key==='cervicalEsophagus'){
  const centre=key==='trachea'?-9.15:-15.4
  let above=0,below=0
  for(let j=-86;j<=86;j++){
   const m=tissue(55,centre+j*.05)
   if(j<0)below+=m
   if(j>0)above+=m
  }
  assert(!tissue(55,centre)&&above>4&&below>4,[key,above,below])
 }
 total+=area
 console.log(key,layer.userData.loops,ix.length/3,area.toFixed(2))
}
console.log('Total',total.toFixed(3))
