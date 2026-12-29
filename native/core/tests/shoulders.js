{
 // Sample both sides of an upper-arm seam. Include the changing sleeve
 // envelope, fully rotated carriers, deep support and missing bed.
 const scanned=4096,start=0,end=scanned,samples=10
 const rest=new Float32Array(scanned*3),bind=rest.slice(),local=rest.slice()
 const src=new Float32Array(scanned*8),region=new Uint8Array(scanned)
 const pos=rest.slice(),norm=rest.slice(),raySlot=new Uint32Array(scanned)
 const ranges=[0,0,scanned],hands={start:scanned},smooth=footSoft
 const rig=[{}, {}, {}],frames=[null,[],[]],fit={skirt:true}
 const rayField=new Float64Array(0),rayShift=()=>{},blouses={}
 const pool={take:(Type,n)=>new Type(n)}
 const f={breath:.42},trunk={upper:{x:0,y:0,z:0}},fixedBase={x:0,y:0,z:0}
 const trunkPadding={left:{d:new Float32Array(samples+1)},right:{d:new Float32Array(samples+1)}}
 const point={},loose=false,turnedHips=false,limbBase=id=>id,articulated=id=>id===1
 const roomSpan=1e3,bedPresent=()=>bed
 let bed=true,turning=false,tc=1,ts=0
 // ORIGINAL
 const samplePad=surface,nativeRows=skinBuffer()
 overEdge.panelRect=new Float64Array([314,102,303,296])
 for(let i=0;i<scanned;i++){
  const k=i*3,id=region[i]=1+(i%2)
  rest[k]=side(id)*(36+21*Math.cos(i*.13));rest[k+1]=112+(i%52);rest[k+2]=Math.sin(i)*18
  bind[k+1]=rest[k+1]-2+i%16/16
  local[k]=Math.sin(.6*i)*14;local[k+1]=i%3?.31*Math.sin(.34*i):0;local[k+2]=Math.cos(.21*i)*14
  src[i*8+5]=Math.sin(.3*i);src[i*8+6]=Math.cos(.4*i);src[i*8+7]=Math.cos(i)
 }
 // BIND
 for(let h=0;h<=samples;h++){
  trunkPadding.left.d[h]=Math.sin(h)*3.5
  trunkPadding.right.d[h]=-Math.cos(h)*2
 }
 for(let j=0;j<6;j++){
  tc=Math.cos(j*1.41);ts=Math.sin(j*1.41)
  turning=!!(j%2);bed=!!(j%3)
  trunk.upper.x=j*2.1;trunk.upper.z=j*5;trunk.upper.y=-j*3.3
  for(const id of [1,2])for(let h=96;h<=168;h++){
   const yaw=id*j+.03*h,pitch=.021*h-j,twist=.18*h
   const c=Math.cos(yaw),s=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch)
   const ct=Math.cos(twist),st=Math.sin(twist),x=314+side(id)*(j*11+55),y=h-3*j,z=4-11*j
   frames[id][h]={x,y,z,yaw,pitch,twist,c,s,cp,sp,ct,st,vol:1.13,left:1.6,right:.4,squeeze:.13,sag:.2}
  }
  local[6]+=1.2
  // SCALAR
  const expected=pos.slice(),expectedNormals=norm.slice()
  pos.fill(NaN);norm.fill(NaN)
  assert.equal(poseShoulders(frames,tc,ts,f.breath,turning),6)
  assert.deepEqual(pos,expected)
  assert.deepEqual(norm,expectedNormals)
 }
 rig[1].mark={y:120}
 assert.equal(poseShoulders(frames,tc,ts,f.breath,turning),4)
 const bad=shoulderRows[2].data
 let caught=false
 bad[1]=580
 try{poseShoulders(frames,tc,ts,f.breath,turning)}catch{caught=true}
 assert(caught)
 print('Shoulder carrier, sleeve, support, mark and bounds passed: 24576 points')
}
