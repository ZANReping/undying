// Optional developer tool. Run with Node 22 and meshoptimizer 1.3.0.
// The game itself needs neither Node nor the simplifier.
const fs=require('fs'),THREE=require('../../three.min.js')
const ctx=new Proxy({canvas:{width:500,height:500}}, {get:(o,k)=>o[k]||function(){return {data:[],addColorStop(){}}}})
global.Path2D=class{}
const document={getElementById:()=>({getContext:()=>ctx}),createElement:()=>({getContext:()=>ctx})}
const clamp=(n,a=0,b=100)=>Math.min(b,Math.max(a,n))
const el=()=>({}),s={outfit:'sailor',marks:[],health:100,mind:100,motion:true}
const cut=p=>s.marks.find(m=>m.id==p)
const markRevision=0,damage={},dialog={},path=()=>{},oval=()=>{}
THREE.TextureLoader.prototype.load=()=>new THREE.Texture()
THREE.WebGLRenderer=class{constructor(){this.capabilities={};this.shadowMap={};this.domElement={}}getContext(){return {getExtension(){return null}}}setSize(){}setClearColor(){}setScissorTest(){}setScissor(){}setViewport(){}render(scene){scene.updateMatrixWorld()}}
const data={}
eval('\x22use strict\x22;\n'+['post','kernels','portrait','refinements','physics','feet','articulation','collision','interior-contact','support','figure','segments','body-tissue','neck','fixtures','linen','props','liquid','archive','remnants','clinic','waste','ward','turnover','camera','rigdata','scan','sections','fragments','features','mouth','optical','eyes','airway','neuro-model','cranial','surface','distance','anatomy','hair-map','hair','strand-map','tresses','layers','blouses','bottoms','organ-model','viscera','intestinal','chest-wall','cavities','envelope','organs','loose','opening','tissue','precision','wardrobe','shoe-shapes','shoe-contact','hosiery','footwear','loose-wear','inks','tights','facings','fabric','trims','lacquer','craft','locations','interiors','woodland','millinery','atelier','patient','extremities','drape','patterns','cutwork','tailor','knit','instruments','instrument-fx','touchpoints','adhesive','elastic','bonds','runoff','solutions','probes','eraser','workshop','field-kit','model','actions','handles'].map(f=>fs.readFileSync(require('node:path').join(__dirname,'../..',f+'.js'),'utf8')).join('\n')+`
rebuildRig()

data.stamp=indexStamp
s.far=false
const a=createAvatar(),g=a.patient.mesh.geometry
const surf=a.patient,vert=g.attributes.position.array
const kind=surf.sections.regionAt
const Outfits=['sailor','classic','gym','underwear']
const step=count=>{for(let i=0;i<count;i++)simulate()}
const reset=(outfit='sailor',ticks=56)=>{
 grab=null;s.marks=[];s.loose={};s.outfit=outfit
 s.health=s.mind=100;s.pain=0;s.coma=false;s.motion=true;s.detail=false
 for(const id of ids){delete rig[id];delete growing[id]}
 spine.head=vec(314,56);spine.neck=vec(314,111)
 for(const p of [trunkPadding.left,trunkPadding.right]){p.d.fill(0);p.load.fill(0);p.v.fill(0)}
 Object.assign(faceState,{blink:0,flinch:0,stress:0,jaw:0,clench:0,biteAge:Infinity,biteForce:0,biteSide:1,hair:0,breath:0,orientation:0})
 gaze.x=gaze.y=reaction.pull=0
 rebuildRig();a.render(10);step(ticks);a.render(820)
}
for(const outfit of Outfits){
 reset(outfit,68)
 const n=surf.vertexCount,idx=g.index.array.slice(0,g.drawRange.count)
 const sample=(key,size)=>g.attributes[key].array.slice(0,n*size)
 data[outfit]={idx,pos:vert.slice(0,3*n),norm:sample('normal',3),
   uv:sample('uv',2),kind:kind.slice(0,n),features:sample('feature',1)}
}
`)

async function build(){
 const {pathToFileURL}=require('node:url')
 const {MeshoptSimplifier:opt}=await import(pathToFileURL(require.resolve('meshoptimizer')))
 await opt.ready
 const outfile=process.argv.slice(2).find(a=>!a.startsWith('--'))||require('node:path').resolve(__dirname,'../../loddata.js')
 function pack(arr){
  const bytes=[]
  let last=0
  for(let i=0;i<arr.length;i++){
   const next=arr[i],d=next-last
   last=next
   let n=(d<<1)^(d>>31)
   while(n>=128){bytes.push((n&127)|128);n>>>=7}
   bytes.push(n)
  }
  return Buffer.from(bytes).toString('base64')
 }
 // Keep the existing authored distance tier unless explicitly rebuilt.
 // A newer simplifier or solver can produce a different choice of
 // interior diagonals even with the exact same topology and settings.
 const existing=require('node:path').resolve(__dirname,'../../loddata.js')
 const keep=fs.existsSync(existing)&&!process.argv.includes('--rebuild-base')
 const result=keep?JSON.parse(fs.readFileSync(existing,'utf8').split(/const farIndices=/)[1]):{}
 for(const stack of [['sailor'],['classic','gym','underwear']]){
  const {idx,pos,norm,uv,kind,features}=data[stack[0]]
  for(const name of stack.slice(1))if(idx.length!==data[name].idx.length||idx.some((v,i)=>v!==data[name].idx[i]))
   throw Error('Different source topology in '+name)
  const n=kind.length
  const table=Array.from({length:8},()=>[])
  const lock=new Uint8Array(n)
  let lost=0
  for(let j=0;j<idx.length;j+=3){
   const a=idx[j],b=idx[j+1],c=idx[j+2]
   if(kind[a]===kind[b]&&kind[b]===kind[c])table[kind[a]].push(a,b,c)
   else{
    lock[a]=lock[b]=lock[c]=1
    lost++
   }
  }
  const stamps=table.map(list=>{
   let h=0
   for(let i=0;i<list.length;i+=3)h=data.stamp(h,list[i],list[i+1],list[i+2])
   return h
  })
  const w=[.433,.433,.433,21,21]
  for(let j=1;j<stack.length;j++)w.push(.88,.88,.88)
  const stride=w.length,attrs=new Float32Array(n*stride)
  for(let i=0;i<n;i++){
   if(kind[i]===0&&Math.abs(features[i])>.001)lock[i]=1
   const k=i*3,m=i*stride
   for(let j=0;j<3;j++)attrs[m+j]=norm[k+j]
   attrs[m+3]=uv[i*2];attrs[m+4]=uv[i*2+1]
   for(let q=1;q<stack.length;q++){
    for(let j=0;j<3;j++)attrs[m+2+q*3+j]=data[stack[q]].pos[k+j]-pos[k+j]
   }
  }
  // The second index is used only during sustained stalls at coarse
  // pixel scales. The head always keeps the first level's topology.
  for(const moving of [false,true]){
   if(!moving&&keep){
    const saved=result[stack[0]]
    if(!saved||saved.triangles!==idx.length||
       table.slice(0,7).some((list,i)=>list.length!==(saved.parts[i]?.[2]||0)||list.length&&stamps[i]!==saved.parts[i][3]))
     throw Error('Topology changed. Rebuild both distance levels with --rebuild-base')
    continue
   }
   const eps=moving?.87:.43
   let total=lost
   const all=[]
   for(let id=0;id<7;id++){
    if(moving&&id===0){
     total+=result[stack[0]].parts[0][0]/3;all.push(null);continue
    }
    if(!table[id].length){all.push(null);continue}
    const list=Uint32Array.from(table[id]),target=3*Math.floor(list.length/(moving?22:13))
    const [out,error]=opt.simplifyWithAttributes(list,pos,3,attrs,stride,w,lock,target,eps*(id===3?1.27:1),['LockBorder','RegularizeLight','ErrorAbsolute','PreserveFolds'])
    const enc=pack(out)
    console.log(stack[0],id,list.length/3,out.length/3,enc.length,error.toFixed(4))
    total+=out.length/3
    all.push([out.length,enc,list.length,stamps[id]])
   }
   console.log('total',total)
   result[stack[0]+(moving?"Moving":"")]={triangles:idx.length,parts:all}
  }
 }
 fs.writeFileSync(outfile,'// Generated by tools/lod. Delta-coded vertex indices for distant 3D views.\nconst farIndices='+JSON.stringify(result)+'\n')
 
}
build().catch(err=>{console.error(err);process.exitCode=1})
