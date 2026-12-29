{
 const count=8192, size=count*3
 const bind=new Float32Array(size),positions=new Float32Array(size),normals=new Float32Array(size)
 const ids=new Uint32Array(count)
 const weights=new Float64Array(194)
 const candidate=new Float64Array([3,5,7,.8,.6,0,-.6,.8,0,0,0,1,.148,68])
 const o={x:3,y:5,z:7,xx:.8,xy:.6,xz:0,yx:-.6,yy:.8,yz:0,zx:0,zy:0,zz:1,compact:.148,loads:weights}
 for(let i=0;i<weights.length;i++)weights[i]=Math.sin(i*.128)*(i%2?.08:3.4)
 for(let i=0;i<count;i++){
  const k=ids[i]=3*i
  bind[k+1]=392+85*Math.cos(.564*i)
  positions[k]=43*Math.sin(.4*i)
  positions[k+1]=100*Math.cos(.036*i)
  positions[k+2]=30*Math.sin(.165*i)
  normals[k]=Math.cos(i)
  normals[k+1]=Math.sin(i)
  normals[k+2]=.56
 }
 const p=positions.slice(),n=normals.slice()
 for(const k of ids){
  if(Math.abs(bind[k+1]-392)>=68)continue
  const x={x:p[k],y:p[k+1],z:p[k+2]},a={x:n[k],y:n[k+1],z:n[k+2]}
  kneePress(o,x,a)
  p[k]=x.x;p[k+1]=x.y;p[k+2]=x.z
  n[k]=a.x;n[k+1]=a.y;n[k+2]=a.z
 }
 __foldKnee(positions,normals,bind,ids,candidate,weights)
 assert.deepEqual(positions,p)
 assert.deepEqual(normals,n)
 for(const type of [Uint16Array,Uint32Array]){
  const faces=type.from({length:size},(_,i)=>i*i%count)
  updateSurfaceNormals({index:{array:faces},attributes:{
   position:{array:p,itemSize:3},normal:{array:n,itemSize:3}}})
  assert(__surfaceNormals(positions,normals,faces))
  assert.deepEqual(normals,n)
  faces[3]=count
  assert(!__surfaceNormals(positions,normals,faces))
 }
 print('OK loaded knee, transformed normals, 16/32-bit secondary geometry')
}
