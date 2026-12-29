{
 const n=8192,stride=93
 const P=new Float32Array(n*3),ids=new Uint32Array(n*3),base=new Float32Array(n*3)
 const factors=new Float32Array(n*4),nodes=new Float32Array(22*stride)
 const {min,max}=Math,wardFloorZ=-206,roomSpan=1000,bedPresent=()=>present
 let present=false,applied=false
 const p={bind:ids,factors,nodes,columns:stride/3,before:base}
 // ORIGINAL_FUNCTIONS
 for(let i=0;i<n;i++){
  const k=i*3,a=(i*17%620)*3
  ids[k]=k;ids[k+1]=a;ids[k+2]=a+3
  P[k]=i%10===0?212:314+112*Math.cos(i*.21)
  P[k+1]=i%9===0?599:303+298*Math.sin(i*.11)
  P[k+2]=[-36,-35.9,-29,-25.6,-22.01,-22,-205.5,-206.1,17][i%9]
  const u=i%25/25,v=i%61/61
  factors.set([(1-u)*(1-v),u*(1-v),(1-u)*v,u*v],i*4)
 }
 for(let i=0;i<nodes.length;i++)nodes[i]=Math.sin(i*.252)**3*3.7
 const rect=new Float64Array([314,102,303,296])
 const old=P.slice(),out=P.slice(),before=base.slice()
 for(present of [false,true]){
  P.set(old)
  apply(p)
  __fabricPanel(out,ids,before,factors,nodes,stride,rect,present,wardFloorZ)
  assert.deepEqual(out,P)
  assert.deepEqual(before,base)
  __fabricPanel(out,ids,before)
  assert.deepEqual(out,old)
 }
 let invalid=false
 try{__fabricPanel(out,new Uint32Array([0,4294967295,1]),new Float32Array(3),
    new Float32Array(4),nodes,stride,rect,false,wardFloorZ)}catch{invalid=true}
 assert(invalid)
 print('Cloth interpolation, support and restore passed: 16384 points')
}
