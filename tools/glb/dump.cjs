// Take the same neutral, uninjured pose used by the material bake.
// Geometry is sampled directly from the game's skinning and draping code.
const stage=process.env.RIG_STAGE
if(!stage)throw Error('Use tools/export_glb.py')
const fs=require('fs'),THREE=require('../../three.min.js')
const ctx=new Proxy({canvas:{width:500,height:500}}, {get:(o,k)=>o[k]||function(){return {data:[],addColorStop(){}}}})
global.Path2D=class{}
const document={getElementById:()=>({getContext:()=>ctx}),createElement:()=>({getContext:()=>ctx})}
const clamp=(n,a=0,b=100)=>Math.min(b,Math.max(a,n))
const bite=process.env.RIG_BITE==='1'
const outfit=process.env.RIG_OUTFIT||'sailor'
if(!['sailor','gym','classic','underwear'].includes(outfit))throw Error('Unknown outfit')
const el=()=>({}),s={outfit,marks:[],health:100,mind:100,motion:true}
const cut=p=>s.marks.find(m=>m.id==p)
const markRevision=0,damage={},dialog={},path=()=>{},oval=()=>{}
THREE.TextureLoader.prototype.load=()=>new THREE.Texture()
THREE.WebGLRenderer=class{constructor(){this.capabilities={};this.shadowMap={};this.domElement={}}getContext(){return {getExtension(){return null}}}setSize(){}setClearColor(){}setScissorTest(){}setScissor(){}setViewport(){}render(scene){scene.updateMatrixWorld()}}
eval('"use strict";\n'+require('./rig-source.cjs')+`
rebuildRig()
const a=createAvatar()

const g=a.patient.mesh.geometry

for(let i=0;i<64;i++)simulate()
Object.assign(faceState,{blink:Number(process.env.RIG_LIDS||0),flinch:0,stress:0,jaw:0,clench:bite?1:0,biteAge:Infinity,biteForce:0,biteSide:1,hair:0,breath:0,orientation:0})
gaze.x=gaze.y=reaction.pull=0
a.render(1650)
const tailored=s.outfit!=="sailor",pts=tailored?a.patient.vertexCount:a.patient.scanned,F=g.index.array.slice(0,g.drawRange.count)
const meta={name:process.env.RIG_NAME||"123-Rigged-r29.glb",closed:!!faceState.blink,n:pts,indices:F.length,handStart:scanRefinement.handStart,handCount:scanRefinement.handCount,bones:handBones,
 footStart:scanRefinement.footStart,footCount:scanRefinement.footCount,toeJoints:{}}
const dump=(name,data)=>fs.writeFileSync(stage+'/'+name,data)
meta.shellEnd=patientAsset.scanN
meta.outfit=s.outfit
if(bite){
 // Carry both dental arches as one independent mesh in the Head frame.
 // Its vertex colours already contain attenuation from the lip margins.
 const {mesh,crowns}=a.patient.dentition
 if(!mesh.visible||crowns.length!==16)throw Error('Expected a clenched jaw')
 mesh.updateWorldMatrix(true,false)
 const g=mesh.geometry.clone().applyMatrix4(mesh.matrixWorld)
 meta.enamel={color:mesh.material.color.toArray(),count:crowns.length}
 dump('teethPosition.bin',g.attributes.position.array)
 dump('teethNormal.bin',g.attributes.normal.array)
 dump('teethColor.bin',g.attributes.color.array)
 dump('teethIndex.bin',Uint32Array.from(g.index.array))
 g.dispose()
}
if(tailored){
 meta.garmentStart=a.patient.scanned
 const {weights,driver}=a.patient.tailor
 if(weights.length!==pts-meta.garmentStart)throw Error('Wrong garment vertex span')
 dump('garmentDriver.bin',driver)
 dump('garmentWeight.bin',weights)
}
meta.limbs={}
meta.metatarsals={}
meta.footContacts={}
// Three rows store a basis and the transported pivot. Recording
// translation as well as rotation preserves the moving parent under
// the MCP/MTP even when both midfoot columns are twisting.
function rayFrame(q,i){
 const p=q.pivots[i],k=i*12,M=q.mat,out=[]
 for(let j=0;j<3;j++){
  const h=k+4*j
  out.push(M[h]+(j===0),M[h+1]+(j===1),M[h+2]+(j===2),
   p[j]+M[h]*p[0]+M[h+1]*p[1]+M[h+2]*p[2]+M[h+3])
 }
 return out
}
function rayPoint(q,i,world){
 const m=rayFrame(q,i)
 return world(m[3],m[7],m[11])
}
const archMotion=[]
function appendRays(dest,q){
 for(let i=0;i<q.count;i++)dest.push(...rayFrame(q,i))
}
// The stand-alone model can play the three viewer gestures without
// running the full solver. Keep the heel fixed and record the same
// damped phalanx transforms about the actual neutral binding pose.
const clips=['Toes_Extend','Toes_Curl','Toes_Spread']
const motion=[]
meta.gestures={fps:30,count:61,clips,axes:{},posed:{}}
function samplePoses(id,world,bound){
 const info=meta.gestures
 const origin=world(0,0,0)
 info.axes[id]=[[1,0,0],[0,1,0],[0,0,1]].map(axis=>world(...axis).map((v,k)=>v-origin[k]))
 info.posed[id]=[]
 const clone=rows=>rows.map(row=>row.map(p=>({...p})))
 for(let pose=1;pose<=clips.length;pose++){
  const f=bound.foot
  // Each clip starts from the same neutral load and spring velocities.
  const arch=structuredClone({...bound.arch,shape:[],controls:null})
  const copy={...bound,arch,digits:clone(bound.digits),foot:{...f,arch,points:clone(f.points),
   loads:f.loads.slice(),gaps:f.gaps.slice(),contacts:clone(f.contacts),matrices:f.matrices.slice()}}
  for(let j=0;j<5;j++){
   const {splay,twistV,load}=bound.digits[j]
   Object.assign(copy.digits[j],{splay,twistV,load})
  }
  for(let frame=0;frame<info.count;frame++){
   copy.foot.pose=frame>3&&frame<=30?pose:0
   if(frame>3&&frame<info.count-1){
    for(let tick=0;tick<2;tick++)stepToes(rig[id].main,copy)
   }
   const row=frame===info.count-1?f.matrices:copy.foot.matrices
   motion.push(...row)
   appendRays(archMotion,frame===info.count-1?bound.arch:copy.arch)
   if(frame===24)info.posed[id].push(copy.foot.points.map(ray=>ray.map(p=>world(p.x,p.y,p.z))))
  }
 }
}
// Sample the very same centre lines used by the finger volumes. A
// rendered ring includes the thicker fingertip pad, and averaging its
// visible vertices would move the exported hinge away from the joint.
function handPose(e){
 const V=THREE.Vector3,row=[]
 for(let i=0;i<5;i++){
  const track=e.tracks[i]
  function read(distance,offset=0){
   const t=distance*2,k=Math.floor(t),m=digitStride*k+offset
   return new V().fromArray(track,m).lerp(new V().fromArray(track,m+digitStride),t-k)
  }
  function bone(a,b,axis){
   const y=b.clone().sub(a).normalize(),z=axis.cross(y).normalize(),x=y.clone().cross(z)
   row.push(x.x,y.x,z.x,a.x,x.y,y.y,z.y,a.y,x.z,y.z,z.z,a.z)
  }
  if(i<4)row.push(...rayFrame(e.arch,i))
  else bone(new V(-5.9,3.9,-.68),read(0),read(0,3))
  let x=0
  for(const length of handBones[i][5]){
   bone(read(x),read(x+length),read(x+.5*length,3))
   x+=length
  }
 }
 return row
}
function sampleHand(id,world,bound){
 const info=meta.grasp
 const o=world(0,0,0)
 info.axes[id]=[[1,0,0],[0,1,0],[0,0,1]].map(axis=>world(...axis).map((v,k)=>v-o[k]))
 // Isolate a contraction at fixed wrist height. Start each clip at
 // the actual bind pose. Never feed forces back into the ankle demo.
 const c={...rig[id].main,resting:null}
 const e={...bound,arch:structuredClone({...bound.arch,controls:null,shape:[]}),
  baseFrame:null,tracks:bound.tracks.map(r=>r.slice()),inertia:null,
  digits:structuredClone(bound.digits),fingers:bound.fingers.slice(),contacts:null,live:false}
 for(let i=0;i<info.count;i++){
  if(i>0)for(let j=0;j<2;j++){
   const t=i-.5+j*.5
   const drive=footSoft(2,23,t)*(1-footSoft(31,51,t))
   e.flex=lerp(bound.flex,.965,drive)
   for(let f=0;f<5;f++)e.fingers[f]+=(e.flex-e.fingers[f])*(.28+.04*f)
   stepDigits(c,e)
   handTracks(e)
  }
  const sample=handPose(e)
  if(!i||i===27){
   const pose=[]
   for(let k=0;k<sample.length;k+=12)pose.push(world(sample[k+3],sample[k+7],sample[k+11]))
   ;(i?info.posed:info.neutral)[id]=pose
  }
  handMotion.push(...sample)
 }
}
const handMotion=[]
meta.grasp={clip:'Hands_Cup',fps:30,count:76,fade:56,axes:{},neutral:{},posed:{}}
// Export actual collision spans for the independent head profile test.
// The render mesh and skeleton ignore these diagnostic coordinates.
contactBounds()
meta.head=neckJoint.volume.spans.map(({a,b,r})=>[a.x,a.y,a.z,b.x,b.y,b.z,r])
for(const id of ids){
 meta.limbs[id]=rig[id].main.nodes.map(v=>[v.x,v.y,nodeHeight(id,v)])
 const e=rig[id].main.edges[2],d=side(id)
 const {a,b}=e,z=nodeHeight(id,a)
 const yaw=downAngle(a,b),pitch=Math.atan2(nodeHeight(id,b)-z,dist(a,b))
 const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch)
 const cr=Math.cos(e.roll),sr=Math.sin(e.roll)
 const world=(x,y,h)=>{
  const u=x*d*cr-h*sr,v=x*d*sr+h*cr
  const forward=y*cp-v*sp
  return [a.x+u*cy-forward*sy,a.y+u*sy+forward*cy,z+y*sp+v*cp]
 }
 if(id>=5){
  const g=simulation.groups.find(q=>q.e===e)
  meta.footContacts[id]={roll:e.roll,spans:g.spans.map(s=>[s.a.x,s.a.y,s.a.z,s.b.x,s.b.y,s.b.z,s.r])}
  meta.metatarsals[id]=e.arch.pivots.map((p,i)=>rayPoint(e.arch,i,world))
  meta.toeJoints[id]=e.foot.points.map(row=>row.map(p=>world(p.x,p.y,p.z)))
  samplePoses(id,world,e)
  continue
 }
 sampleHand(id,world,e)
}
// Sample the actual grasp, suspension and release after dumping the
// neutral geometry. This extra pass is unnecessary for profile tests.
function ankleClip(){
 const c=rig[5].main,e=c.edges.at(-1),ankle=e.a
 const down={n:ankle,c,k:0,edge:e,x:ankle.x,y:ankle.y,startX:ankle.x,startY:ankle.y,roll:0,raise:0}
 const frames=[],toeMotion=[],arches=[],count=121
 for(let i=0;i<count;i++){
  if(i>0)for(let j=0;j<2;j++){
   const t=(2*i+j-1)/(2*(count-1))
   if(t<.68){
    // A restrained pull lets the ankle hang freely while the leg rises.
    const q=footSoft(.04,.418,t)*(1-.11*footSoft(.526,.668,t))
    grab=down;down.raise=67*q
    down.x=down.startX-16*q;down.y=down.startY-42*q;down.roll=-.17*q
   }else grab=null
   simulate()
  }
  const points=c.nodes.map(n=>[n.x,n.y,nodeHeight(5,n)])
  // Twist angle at the middle of each shaft. The end of the foot
  // follows the same basis used by the toe animation and skin.
  const rolls=c.edges.map(k=>k===e?e.roll:(c.roll||0)*footSoft(0,1,((k.a.by+k.b.by)*.5-c.nodes[0].by)/(ankle.by-c.nodes[0].by)))
  frames.push({points,rolls,tips:e.foot.points.map(row=>row.map(p=>[p.x,p.y,p.z]))})
  toeMotion.push(...e.foot.matrices)
  appendRays(arches,e.arch)
 }
 dump('ankleMotion.bin',Float64Array.from(toeMotion))
 dump('ankleRays.bin',Float64Array.from(arches))
 return {frames,fps:30,fade:105,clip:'Ankle_Release'}
}
dump('handMotion.bin',Float64Array.from(handMotion))
dump('toeMotion.bin',Float64Array.from(motion))
dump('toeRays.bin',Float64Array.from(archMotion))
// Blend the same two neighbouring rays as in the runtime. For toes
// the residual is already computed after the phalanx weights.
{
const rayWeights=new Float32Array(pts*3),bind=g.attributes.bindPoint.array
const regions=a.patient.sections.regionAt,footChart=a.patient.feet
for(let i=0;i<pts;i++){
 const id=regions[i],k=3*i,b=bind[k+1]
 if((id!==1&&id!==2&&id!==5&&id!==6)||b<=(id<3?264:537))continue
 if(i>=footChart.start&&i<footChart.end){
  const m=3*(i-footChart.start)
  rayWeights.set(footChart.parents.subarray(m,m+3),k)
  continue
 }
 const q=rig[id].main.edges.at(-1).arch
 const u=side(id)*(bind[k]-bindX(id,b)),v=b-(q.hand?263:518),w=bind[k+2]
 const f=articulation.weights(q,u),j=Math.min(q.count-2,Math.floor(f))
 rayWeights[k]=j;rayWeights[k+1]=f-j;rayWeights[k+2]=articulation.influence(q,u,v,w)
}
dump('rayWeights.bin',rayWeights)
}
dump('toeWeights.bin',a.patient.feet.weights)
dump('toeIndices.bin',a.patient.feet.joints)
for(const [key,attr] of Object.entries(g.attributes)){
 dump(key+'.bin',attr.array.subarray(0,pts*attr.itemSize))
}
// Scalp closures and the ear grafts are built after decoding the base scan.
const chart=a.patient.sections.regionAt.subarray(0,pts)
if(chart.length!==pts||F.some(i=>i>=pts))throw Error("Incomplete surface chart")
dump('region.bin',Uint8Array.from(chart))
dump('hair.bin',Uint8Array.from(a.patient.locks.field.subarray(0,pts),f=>f>0))
dump('meta.bin',Buffer.from(scanBuffer(scanRefinement.handData)))
dump('tri.bin',F)
if(tailored){
 // Sample both extremes from the living pose, with identical topology
 // and joints. Keep the return pose as the basis for the ankle clip.
 meta.breath={clip:'Torso_Breathe',targets:['Inhale','Exhale'],fps:24,cycles:4,count:361}
 for(const [i,label] of meta.breath.targets.entries()){
  faceState.breath=i?-1:1
  a.render(1650)
  for(const key of ['position','normal'])dump(key+label+'.bin',g.attributes[key].array.subarray(0,3*pts))
 }
 faceState.breath=0
 a.render(1650)
}
if(process.env.RIG_NAME)meta.lift=ankleClip()
dump('meta.json',JSON.stringify(meta))
console.log('Sampled',pts,'vertices,',F.length/3,'triangles')
`)
