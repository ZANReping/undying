{
 const pool=openAvatarSolver(()=>0,()=>0,()=>0),buf=pool.memory.buffer
 let offset=pool.__heap_base.value
 function alloc(Type,count){
  const p=new Type(buf,offset,count)
  offset=(offset+p.byteLength+7)&~7
  return p
 }
 const count=4096,packed=alloc(Float64Array,581*19),matrix=alloc(Float64Array,60)
 const placed=alloc(Float32Array,count*3),dst=alloc(Float32Array,count*3),points=alloc(Float64Array,count*8)
 const local=new Float32Array(count*3),pos=new Float32Array(count*3)
 const hands={placed,start:0,metadata:new Int8Array(count*7).fill(-1)}
 const bendFrame={},rayOffset={},rayField=new Float64Array(count*10),raySlot=new Uint32Array(count)
 const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x)),smooth=footSoft
 // ORIGINAL
 const articulation={delta}
 for(let j=0;j<matrix.length;j++)matrix[j]=.03*Math.sin(j*.131)
 const arch={active:true,revision:1,mat:matrix}
 const table=[]
 for(let i=269;i<=288;i++){
  const yaw=Math.sin(.35*i),pitch=Math.cos(.023*i),twist=Math.sin(.13*i)
  const c=Math.cos(yaw),s=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch)
  const ct=Math.cos(twist),st=Math.sin(twist)
  const x=i/7,y=300-i,z=30*i/279,vol=1.02,left=-.7,right=.36,squeeze=.14,sag=.11
  table[i]={x,y,z,yaw,pitch,twist,c,s,cp,sp,ct,st,vol,left,right,squeeze,sag,arch}
  packed.set([x,y,z,yaw,pitch,twist,c,s,cp,sp,ct,st,vol,left,right,squeeze,sag,0,0],19*i)
 }
 for(let i=0;i<local.length;i++){
  local[i]=Math.sin(i*.24)*13
  placed[i]=Math.cos(i*.12)*9
 }
 const out={}
 for(const id of [1,2]){
  for(let i=0;i<count;i++){
   const by=269+(i%183)*.1,base=i%4,t=(i%17)/17,amount=(i%15)/15,k=3*i
   points.set([by,local[k],local[k+2],k,0,base*12,t,amount],8*i)
   rayField.set([base,t,amount,side(id)*local[k],by-263,local[k+2],-1,0,0,0],10*i)
   raySlot[i]=10*i+1
   deform(out,i,id,by,table,false)
   pos.set([out.x,out.y,out.z],k)
  }
  pool.posePalm(dst.byteOffset,placed.byteOffset,packed.byteOffset,matrix.byteOffset,points.byteOffset,count,side(id))
  assert.deepEqual(dst,pos)
 }
 poseDigits(0,count,table[283])
 pool.poseDigits(dst.byteOffset,placed.byteOffset,packed.byteOffset,count)
 assert.deepEqual(dst,pos)
 print('OK 8192 palm samples and 4096 digit positions')
}
