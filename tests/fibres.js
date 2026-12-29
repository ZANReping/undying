// node tests/continuity.cjs --fibres
{
 s.motion=false;s.detail=true;s.pain=0
 a.render(260)
 const pr=a.patient.precision,P=position.array,N=normal.array
 const setup=(x,y,z)=>{
  const cam=a.controls
  cam.reset(true);cam.state.distance=319;cam.state.center.set(x,-y,z);cam.place()
  a.scene.updateMatrixWorld(true)
  return cam.hit(313.5,313.5)
 }
 const V=THREE.Vector3,delta=new V(),old=new V(),tweak=new V()
 const previous=P.slice(),normals=N.slice(),B=g.attributes.bindPoint.array
 for(const [x,y,z,label] of [[311,36,44,'hair'],[314,203,27,'cloth'],[334,258,20,'cloth'],[274,64,23,'hair']]){
  const q=setup(x,y,z),op=pr.find(q)
  assert.equal(op.zone,label)
  const c=pr.begin(op,q)
  const values=[]
  for(const m of [1,0,-1]){
   pr.restore()
   pr.move(new V(22,3,6),m*.5)
   pr.step(20);pr.apply()
   let max=0,count=0,tip=0
   for(let i=0;i<a.patient.vertexCount;i++){
    const k=3*i
    if(P[k]===previous[k]&&P[k+1]===previous[k+1]&&P[k+2]===previous[k+2])continue
    const d=delta.fromArray(P,k).distanceTo(old.fromArray(previous,k))
    max=Math.max(max,d)
    if(d>1e-4){
     count++
     assert.equal(a.patient.sections.regionAt[i],q.region)
     if(label==='hair')assert(a.patient.locks.field[i]>0)
     else{
      const r=rest.array
      assert(panelEdges(r[k],r[k+1],r[k+2],q.region,s.outfit,g.attributes.section.array[4*i+1],B[k+1])>=0)
     }
     assert(Math.abs(tweak.fromArray(N,k).length()-1)<.005)
    }
    const j=q.anchor.indexOf(i)
    if(j>=0&&j<3)tip+=q.anchor[3+j]*d
   }
   assert(count>80&&max<25&&tip>7,[label,count,max,tip])
   values.push([count,max,tip])
  }
  pr.release(false);pr.restore()
  assert.deepEqual(P,previous)
  assert.deepEqual(N,normals)
  assert(Math.abs(values[0][1]-values[2][1])>1e-6)
  console.log('OK',label,'welded patch, vertices, maximum and tip travel',values[0].map(n=>+n.toFixed(2)))
 }
}
