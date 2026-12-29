{
 const n=8192
 const rest=new Float32Array(n*3),src=new Float32Array(n*8),m=10
 const pos=new Float32Array(n*3),norm=pos.slice(),dst=pos.slice(),out=norm.slice()
 const trunkPadding={left:{d:new Float32Array(m+1)},right:{d:new Float32Array(m+1)}}
 const rows=[[],[]],lerp=(a,b,t)=>a+(b-a)*t
 for(let i=0;i<n;i++){
  const x=36*Math.sin(i),y=i%6===0?-6:i%245-130,u=(i%83)/83*m,h=Math.floor(u)
  rest[3*i+2]=24*Math.cos(.3*i)
  src[8*i+5]=Math.sin(i*.23)
  src[8*i+6]=Math.cos(i*.33)
  src[8*i+7]=i%5===0?-0:Math.cos(i*.24)
  rows[+(x>=0)].push(i,h,u-h,x*.964,Math.min(1,Math.abs(x)/27),y,(i%49)/49)
 }
 const cloth=rows.map(x=>Float64Array.from(x))
 // ORIGINAL
 const a=trunkPadding.left.d,b=trunkPadding.right.d
 for(let i=0;i<=m;i++){a[i]=Math.sin(i)*3;b[i]=Math.cos(i)*2}
 for(let j=0;j<4;j++){
  const tc=Math.cos(j*1.96),ts=Math.sin(j*1.96),breath=Math.sin(j*.52),drape=!!(j&1)
  pos.fill(-1);dst.fill(-1)
  poseCloth(tc,ts,breath,drape)
  __poseGarment(dst,out,rest,src,cloth[0],cloth[1],a,b,tc,ts,breath,drape)
  assert.deepEqual(dst,pos);assert.deepEqual(out,norm)
 }
 for(const invalid of [Infinity,NaN,-1,n,.5]){
  const malformed=cloth[0].slice(0,7)
  malformed[0]=invalid
  let caught=false
  try{__poseGarment(dst,out,rest,src,malformed,cloth[1],a,b,0,1,0,true)}catch{caught=true}
  assert(caught)
 }
 print('Garment positions, interpolated pressures and normals passed: 32768 points')
}
