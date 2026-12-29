{
 // JS oracle and the native mask share exactly the same moving probes.
 // Compare the final byte stream, not just a count of touched texels.
 const T={DataTexture:class {
  constructor(data,w,h){this.data=data;this.w=w;this.h=h;this.revision=0}
  set needsUpdate(value){if(value)this.revision++}
 }}
 const pillow={depth:.22,mesh:{material:{}}}
 const fixtures={sheetHeight:(x,y)=>-24+Math.cos(.127*x)*Math.sin(.097*y)}
 // ORIGINAL
 // TRANSFORMED
 const a=mattressOcclusion(T,{},pillow,fixtures,true)
 const b=nativeOcclusion(T,{},pillow,fixtures,true)
 const n=2048,p=new Float32Array(n*3),index=new Uint32Array(n*67)
 for(let j=0;j<n;j++){
  index[j*67]=j
  p[j*3]=202+(j*27.5)%229
  p[j*3+1]=1+(j*3.25)%611
  p[j*3+2]=[5,4.9,-58,-58.01,-10,-24,-24.125,-42.5,-32.2][j%9]
 }
 const geo={index:{version:1,array:index,count:index.length},drawRange:{count:index.length},
            attributes:{position:{array:p}}}
 const mesh={visible:true,geometry:geo}
 const prop={group:{visible:true},x0:260,x1:280,z0:-32,z1:-5,samples:[{at:{x:270,y:130,z:-14},r:6}]}
 const loose={pieces:new Map([['a',{mesh:{visible:true},p:{x:390,y:330,z:-19},radius:4,worldBounds:[]}]])}
 for(let j=0;j<12;j++){
  if(j===2)p[0]=318
  if(j===3)prop.samples[0].at.y+=268
  if(j===4)pillow.depth=.94
  if(j===6){geo.drawRange.count=10240;geo.index.version++}
  if(j===8)mesh.visible=false
  if(j===9)prop.group.visible=false
  if(j===10)loose.pieces.clear()
  for(const test of [a,b])test.update(j*46,mesh,loose,{list:[prop]})
  assert.equal(a.map.revision,b.map.revision)
  assert.deepEqual(a.map.data,b.map.data)
 }
 assert(a.map.revision>4)
 const old=new Uint8Array(7*7)
 let caught=false
 try{__shadowPixels(old,old,old,old,8,7)}catch{caught=true}
 assert(caught)
 print('Contact shadows, pillow compression, moving props and unchanged frames passed: 408576 pixels')
}
