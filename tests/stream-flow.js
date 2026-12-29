// node tests/continuity.cjs --stream-flow
{
 const T=THREE,V=T.Vector3
 const {model,patient,loose,ward,controls}=a
 Object.assign(s,{motion:false,detail:true,footwear:barePair(),pain:0})
 for(let k=0;k<75;k++)simulate()
 a.render(1100);a.scene.updateMatrixWorld(true)
 const touch=makeTouchPoints(T,model,patient,loose,ward)
 const bath=makeSolutions(T,model,patient,loose,controls,touch),{flow,tube,drops}=bath
 let t=1311
 bath.update(t,false)
 const tick=(n=1)=>{while(n--)bath.update(t+=1000/60,false)}
 function hit(x,y){
  const ray=new T.Raycaster(new V(x,-y,140),new V(0,0,-1)),hits=[]
  patient.mesh.raycast(ray,hits)
  assert(hits.length)
  return {...patient.mesh.userData.pick(hits[0]),world:hits[0].point}
 }
 const cfg={opacity:77,size:11,viscosity:14,color:'#20b9db',wash:false}
 const q=hit(296,453),ink=patient.ink
 // Distinguish surface paint from the transient colour carried by the flow.
 const tattoo=ink.begin(16,cfg)
 ink.strokeAt(q,1.4);ink.end(true)
 const paint=ink.begin(15,cfg)
 ink.strokeAt(q,3);ink.end(true)
 const before=JSON.stringify(s.inks),stroke=ink.strokeAt
 let calls=0
 ink.strokeAt=(...args)=>{calls++;return stroke(...args)}
 const op={q,ink:ink.begin(17,cfg)}
 const g=drops.geometry,{position:P,normal:N,color:C}=g.attributes
 const F=g.index,storage=P.array
 assert(!drops.isInstancedMesh&&C.itemSize===4&&drops.material.transparent)
 // Check the largest connected liquid patch, ignoring isolated wet
 // rims. A collection of closed droplet primitives cannot pass this.
 function connected(){
  const owner=Int32Array.from({length:flow.sheet.vertices},(_,i)=>i)
  const find=i=>{while(owner[i]!==i)i=owner[i];return i}
  const ix=F.array
  for(let j=0;j<g.drawRange.count;j+=3){
   const k=find(ix[j])
   owner[find(ix[j+1])]=k;owner[find(ix[j+2])]=k
  }
  const groups=new Map()
  for(let i=0;i<owner.length;i++)if(C.getW(i)>.06){
   const k=find(i),box=groups.get(k)||new T.Box3()
   box.expandByPoint(new V().fromBufferAttribute(P,i))
   groups.set(k,box)
  }
  return Math.max(0,...[...groups.values()].map(b=>b.getSize(new V()).length()))
 }
 const jet=tube.geometry.attributes.position,pt=new V()
 // The first axial edge gives the actual ring stride. Measure two
 // orthogonal diameters to cancel the rippling elliptical cross-section.
 const stride=tube.geometry.index.getX(1),end=jet.count/stride-1
 assert(Number.isInteger(end)&&end>=32&&stride>=8&&stride%4===0)
 const opposite=new V()
 const diameter=i=>pt.fromBufferAttribute(jet,i).distanceTo(opposite.fromBufferAttribute(jet,i+stride/2))
 const width=j=>(diameter(j*stride)+diameter(j*stride+stride/4))*.5
 let longest=0,air=0,peak=0
 for(let i=0;i<139;i++){
  bath.pour(op,cfg,t,true);tick()
  op.last=q
  assert(tube.visible&&drops.visible&&g.drawRange.count>0&&g.drawRange.count<=F.count)
  assert(P.array===storage&&flow.active.length<=48&&flow.sheet.films<=84)
  const n=flow.sheet.vertices
  assert(n<=P.count)
  peak=Math.max(peak,n)
  air+=Number(flow.sheet.filaments>0)
  if(i%4)continue
  longest=Math.max(longest,connected())
  const source=width(0),neck=width(Math.round(end*.76)),splash=width(end)
  assert(neck<.9*source&&splash>neck,'jet should narrow then flare: '+[source,neck,splash])
  for(let j=0;j<g.drawRange.count;j+=17){
   const k=F.array[j]
   assert(k<n&&Number.isFinite(pt.fromBufferAttribute(P,k).lengthSq()))
   assert(Math.abs(pt.fromBufferAttribute(N,k).length()-1)<.002)
   assert(C.getW(k)>=0&&C.getW(k)<1)
  }
 }
 assert(longest>13&&air>30&&flow.landings>4,[longest,air,flow.landings])
 bath.end(true,op);assert.equal(ink.end(true),false)
 tick(102)
 assert(!calls&&!op.ink.path.length&&!op.ink.dots&&JSON.stringify(s.inks)===before)
 assert(flow.active.some(d=>d.surface)&&drops.visible)
 tick(1024)
 assert(!drops.visible&&!flow.active.length&&!flow.sheet.films&&!g.drawRange.count)
 console.log('OK connected extent',longest.toFixed(1),'airflow frames',air,'peak vertices',peak,'no pigment')
 cfg.wash=true
 const wash={q,ink:ink.begin(17,cfg)}
 for(let i=0;i<34;i++){
  bath.pour(wash,cfg,t,true);tick()
  wash.last=q
 }
 bath.end(true,wash);assert(ink.end(true))
 assert(calls>0&&wash.ink.path.length>4&&s.inks.length===3&&s.inks.at(-1).wash)
 assert(s.inks[0]===tattoo&&s.inks[1]===paint)
 assert(ink.undo(17));bath.undo()
 ink.strokeAt=stroke
 assert(JSON.stringify(s.inks)===before&&!drops.visible)
 console.log('OK separate wash and tattoo history, undo')
 // A directed flow off the bed must shed its film, fall and spread
 // across the floor. A stationary thin bath grows from one footprint.
 const input={...cfg,wash:false,mu:.14}
 flow.emit({pos:new V(99,655,41),normal:new V(0,0,1)},input,.62,null,true)
 tick(46)
 const cell=flow.active[0]
 assert(cell.surface===2&&cell.pos.z===wardFloorZ)
 const narrow=connected()
 tick(52)
 assert(connected()>narrow*1.08&&flow.sheet.charts===1)
 console.log('OK spreading footprint',narrow.toFixed(2),'to',connected().toFixed(2))
 flow.clear()
}
