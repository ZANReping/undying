// node tests/continuity.cjs --containment
// Probe the actual skinned triangles directly. Do not call the envelope
// code being tested. A ray at the exact sample height traverses only the
// torso, without accepting the far arm, the end cap, or the other half.
{
 const V=THREE.Vector3,pat=a.patient,host=pat.mesh.parent,O=pat.organs
 const {position:P,bindPoint:B,section:C}=g.attributes
 let time=2120,attempts=0,checked=0,total=0,worst=-100,outer=-100
 const q=new V(),r=new V(),z=new V()
 function surface(){
  const S=pat.sections,I=pat.surfaceIndex.triangles,points=new Map(),rows=[]
  function point(i){
   if(points.has(i))return points.get(i)
   const v=new V().fromBufferAttribute(P,i)
   undoBody(v,bodyShift(B.getY(i)),v.x,v.y,v.z)
   v.x-=314
   points.set(i,v)
   return v
  }
  for(let j=0;j<I.length;j+=3){
   const i=I[j],k=I[j+1],l=I[j+2]
   if(S.regionAt[i]!==3||S.regionAt[k]!==3||S.regionAt[l]!==3||C.getW(i)>.5||C.getW(k)>.5||C.getW(l)>.5)continue
   const t=[point(i),point(k),point(l)].sort((u,v)=>u.y-v.y)
   for(let b=Math.max(104,Math.floor(t[0].y));b<=Math.min(pelvicEnd+1,t[2].y);b++)(rows[b]??=[]).push(t)
  }
  return function depth(p){
   const x=p.x-314,y=p.y,w=p.z
   let h=0
   for(const t of rows[Math.floor(y)]||[]){
    const a=t[0],c=t[2]
    if(y<a.y||y>=c.y)continue
    const l=t[1].y>y?0:1,u=t[l],v=t[l+1]
    const b=(y-a.y)/(c.y-a.y),k=(y-u.y)/(v.y-u.y)
    const ax=a.x+(c.x-a.x)*b,az=a.z+(c.z-a.z)*b
    const bx=u.x+(v.x-u.x)*k,bz=u.z+(v.z-u.z)*k
    const da=ax*w-az*x,db=bx*w-bz*x
    if(da*db>0||Math.abs(da-db)<1e-10)continue
    h=Math.max(h,(ax*x+az*w)+((bx-ax)*x+(bz-az)*w)*(da/(da-db)))
   }
   const length=Math.hypot(x,w)
   if(!h||length<.001)return
   return length-h/length
  }
 }
 function probe(label){
  a.scene.updateMatrixWorld(true)
  assert(O.group.visible,'Missing side opening')
  const depth=surface(),stats={},out=[]
  function check(v,d,name){
   undoBody(v,d,v.x,v.y,v.z)
   assert(Number.isFinite(v.x+v.y+v.z))
   if(v.y<107||v.y>pelvicEnd)return
   attempts++
   const h=depth(v)
   if(h===undefined)return
   checked++
   const data=stats[name]??={max:-100,n:0,count:0,host:-100}
   if(h>data.max){
    data.max=h
    data.at=v.toArray().map(a=>+a.toFixed(1)).join('/')
   }
   data.host=Math.max(data.host,d.frame.lo-v.y,v.y-d.frame.hi)
   if(h>0.02)data.n++
   data.count++
  }
  for(const obj of [...O.struts,...O.linings,...O.parts,...O.cavities.visible]){
   const m=obj.mesh||obj
   if(!m.visible)continue
   const d=obj.part?trunk.bands[obj.index]:obj.slice?bodyShift((obj.slice.lo+obj.slice.hi)*.5):
    obj.center?bodyShift(obj.center.y):bodyShift((m.userData.lo+m.userData.hi)*.5)
   const A=m.geometry.attributes.position,F=m.geometry.index?.array
   const M=host.matrixWorld.clone().invert().multiply(m.matrixWorld)
   const name=obj.key||m.name
   const step=process.env.DENSE?1:Math.max(1,Math.round(A.count/380))
   for(let i=0;i<A.count;i+=step)check(q.fromBufferAttribute(A,i).applyMatrix4(M),d,name)
   for(let j=0;j+2<(F?.length||A.count);j+=51){
    const k=i=>F?F[j+i]:j+i
    q.fromBufferAttribute(A,k(0)).add(r.fromBufferAttribute(A,k(1))).add(z.fromBufferAttribute(A,k(2)))
    check(q.multiplyScalar(1/3).applyMatrix4(M),d,name)
   }
   if(obj.portal?.visible){
    assert.equal(obj.portal.geometry,m.geometry)
    assert(obj.portal.matrixWorld.equals(m.matrixWorld))
   }
   total++
  }
  for(const piece of pat.sections.pieces){
   if(!piece.cavity)continue
   const d=trunk.bands[piece.side.index+Number(piece.side.free)]
   for(const p of piece.loop)for(const {v,t} of p.rings){
    if(t>.87)continue
    check(q.fromBufferAttribute(P,v),d,'cap')
   }
  }
  let max=-99
  for(const [key,data] of Object.entries(stats)){
   if(key==='cap')outer=Math.max(outer,data.max)
   else worst=Math.max(worst,data.max)
   if(data.n||data.host>.15&&key!=='cap')
    out.push(key+':'+data.max.toFixed(2)+'@'+data.at+'('+data.n+'/'+data.count+',ax'+data.host.toFixed(1)+')')
   max=Math.max(max,data.max)
  }
  console.log(label,'outer',max.toFixed(3),out.join(' '))
  assert(Object.keys(stats).length>10)
 }
 Object.assign(s,{motion:false,pain:0,detail:true,loose:{},marks:[]})
 markRevision++;rebuildRig();resetCarrier()
 for(let i=0;i<20;i++)simulate()
 O.ensure()
 const c=a.controls
 function rebuild(){
  markRevision++;rebuildRig()
  a.render(time+=53)
  a.scene.updateMatrixWorld(true)
 }
 function wound(){
  c.reset(true);c.state.distance=217;c.state.center.set(329,-150,31);c.place()
  const hit=c.hit(313.5,313.5),trace=[]
  assert.equal(hit.region,3)
  for(let i=-12;i<=12;i+=2){
   c.state.center.set(329,-150-i,31);c.place()
   const p=c.hit(313.5,313.5)
   trace.push([p.x,p.y,p.depthZ,1])
  }
  return {i:0,p:hit.p,region:3,x:hit.x,y:hit.y,spatial:true,trace,...surfaceLayer(hit),spread:.86}
 }
 for(const key of ['gym','sailor','classic','underwear','tunic.indigo.blush.petal']){
  s.outfit=key;s.marks=[];rebuild()
  const m=wound()
  s.marks=[m];rebuild()
  probe(key)
 }
 s.outfit='gym';s.marks=[];rebuild()
 const mark=wound()
 for(const y of [156,174,191,210,234]){
  s.marks=[mark,{...trunkSite({region:3,y}),p:4,cut:true,i:7}]
  markRevision++;rebuildRig();resetCarrier()
  const p=pelvisShift()
  Object.assign(p,{x:65,y:75,z:60})
  grab={n:p,c:spine,spatial:true,x:p.x,y:p.y,startX:0,startY:0,height:p.z,zero:p.z,roll:0}
  for(let i=0;i<32;i++)simulate()
  a.render(time+=63);probe('split '+y)
  p.frame.q.setFromEuler(new THREE.Euler(.74,1.84,.11));refreshFrame(p)
  for(let i=0;i<22;i++)simulate()
  a.render(time+=71);probe('turn '+y)
  grab=null;s.marks=[];rebuild()
 }
 console.log('samples',checked,attempts,total,'peak',worst,outer)
 assert(checked>100000&&total>210&&checked>attempts*.92)
 assert(worst<.02&&outer<.02)
}
