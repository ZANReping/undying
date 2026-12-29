{
 const count=4096, n=count*3,wardFloorZ=-206
 const index=new Uint32Array(n),shape=new Float32Array(9*count)
 const center=new Float32Array(n),strength=new Float32Array(count)
 const ranges=Uint32Array.from([0,1,1,11,11,57,57,1024,1024,count])
 const m=new Float64Array([.9,.1,.35,0,-.25,.52,.8,0,-.1,-.7,.32,0,16,0,-11,1])
 const pos=new Float32Array(n),out=new Float32Array(shape.length),directions=new Float32Array(out.length)
 for(let i=0;i<count;i++){
  strength[i]=i%5===0?0:.82+Math.sin(.37*i)*.23
  for(let t=0;t<3;t++){
   const k=i*3+t
   index[k]=(i+17*t)%count*3
   pos[k]=Math.sin(i*.0078+t*.655)*23+((t===2&&i%5===0)?-240:0)
  }
 }
 for(let i=0;i<shape.length;i++)shape[i]=.32*Math.cos(i*.02)+.4
 // ORIGINAL_STRANDS
 const a=new Float32Array(n),b=new Float32Array(shape.length),c=new Float32Array(shape.length)
 __strandPose(pos,index,shape,a,strength,ranges,m,b,c,wardFloorZ)
 assert.deepEqual(a,center)
 assert.deepEqual(b,out)
 assert.deepEqual(c,directions)
 const near=new Uint32Array(count*4),P=pos,F=new Float32Array(count)
 for(let i=0;i<count;i++)near.set([i,...index.slice(3*i,3*i+3)],4*i)
 const actual=F.slice()
 for(const shown of [true,true,false,false]){
  // ORIGINAL_SHADE
  assert.equal(__scalpShade(P,actual,near,shown),dirty)
  assert.deepEqual(actual,F)
 }
 print('Strand positions, normals and occlusion passed: 4096 samples')
}
