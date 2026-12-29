// Retain the full-resolution character and only sample down on presentation.
// The zoom view renders independently at full resolution.
function surface2D(n){
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=n
 return canvas.getContext('2d')
}
// A fixed grain mask avoids crawling noise during motion. It is only
// applied to the output layer, never to the high-resolution artwork.
function grain(g){
 const tile=surface2D(128),data=tile.createImageData(128,128)
 let n=57291
 for(let j=0;j<data.data.length;j+=4){
  n=(Math.imul(n,1664525)+1013904223)>>>0
  const a=(n>>>24)-128
  data.data[j]=a>0?238:36;data.data[j+1]=a>0?228:21;data.data[j+2]=a>0?224:43
  data.data[j+3]=Math.abs(a)*.102
 }
 tile.putImageData(data,0,0)
 return g.createPattern(tile.canvas,'repeat')
}
function grad(g,x0,y0,x1,y1,...colors){
 const l=g.createLinearGradient(x0,y0,x1,y1)
 colors.forEach((c,i)=>l.addColorStop(i/(colors.length-1),c))
 return l
}
function outputLayer(id,n){
 const canvas=document.getElementById(id)
 let screen,small,texture
 return (source,x=0,y=0,w=source.width,h=w)=>{
  screen??=canvas.getContext('2d')
  const width=canvas.width,height=canvas.height
  if(s.pixel){
   if(!small){small=surface2D(n);texture=grain(small)}
   const u=Math.max(1,Math.round(n*Math.min(w/h,1))),v=Math.max(1,Math.round(n*Math.min(h/w,1)))
   small.drawImage(source,x,y,w,h,0,0,u,v)
   small.globalCompositeOperation='source-atop'
   small.fillStyle=texture;small.fillRect(0,0,u,v)
   small.globalCompositeOperation='source-over'
   screen.imageSmoothingEnabled=false
   screen.drawImage(small.canvas,0,0,u,v,0,0,width,height)
   screen.imageSmoothingEnabled=true
   screen.globalAlpha=.46
   screen.drawImage(small.canvas,0,0,u,v,0,0,width,height)
   screen.globalAlpha=1
  }else{
   screen.drawImage(source,x,y,w,h,0,0,width,height)
  }
 }
}
const showFace=outputLayer('face',175)
// The default view is the real WebGL drawing surface. Its bottom-left
// viewport is clipped by the bay. Copy a single frame before the shared
// renderer turns to a modal viewer, or when the pixel filter is enabled.
function makeWardDisplay(renderer,size){
 const live=renderer.domElement,post=document.getElementById('figure')
 const copy=outputLayer('figure',627)
 const supported=renderer.getContext().getContextAttributes?.()?.preserveDrawingBuffer
 let width=0,height=0
 function resize(next){size=next;width=height=0}
 function freeze(w,h=w){
  if(!w||!h)return
  if(post.width!==w||post.height!==h){post.width=w;post.height=h}
  copy(live,0,(live.height||size)-h,w,h)
 }
 if(!supported)return {show:freeze,hold(){},resize}
 live.style.removeProperty('display')
 live.id='wardView';live.hidden=true;live.setAttribute('aria-hidden','true')
 post.after(live)
 function toggle(on){
  if(on!==live.hidden)return
  live.hidden=!on;post.hidden=on
 }
 function show(w,h=w){
  if(s.pixel){
   freeze(w,h)
   toggle(false)
   return
  }
  if(width!==w||height!==h){
   // The active scissor may be smaller than the buffer. Only expose the
   // pixels drawn for this frame, including after an orientation change.
   live.style.transform='scale('+(live.width/w)+','+(live.height/h)+')'
   width=w;height=h
  }
  toggle(true)
 }
 function hold(){
  if(live.hidden)return
  freeze(width,height)
  toggle(false)
 }
 return {show,hold,resize}
}

// Moving secondary meshes (pillow, nails, seams and oral surfaces) all
// have indexed triangles and tightly packed xyz data. Accumulate in the
// same winding, order and Float32 storage as BufferGeometry, without
// repeatedly loading attributes through temporary Vector3s.
function updateSurfaceNormals(g){
 const {position,normal}=g.attributes
 if(!g.index||!normal||!position.array||!normal.array||
    position.itemSize!==3||normal.itemSize!==3||position.normalized||normal.normalized||
    position.isInterleavedBufferAttribute||normal.isInterleavedBufferAttribute){
  g.computeVertexNormals()
  return
 }
 const p=position.array,n=normal.array,index=g.index.array
 n.fill(0)
 for(let i=0;i<index.length;i+=3){
  const a=3*index[i],b=3*index[i+1],c=3*index[i+2]
  const x=p[c]-p[b],y=p[c+1]-p[b+1],z=p[c+2]-p[b+2]
  const u=p[a]-p[b],v=p[a+1]-p[b+1],w=p[a+2]-p[b+2]
  const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u
  n[a]+=nx;n[a+1]+=ny;n[a+2]+=nz
  n[b]+=nx;n[b+1]+=ny;n[b+2]+=nz
  n[c]+=nx;n[c+1]+=ny;n[c+2]+=nz
 }
 for(let k=0;k<n.length;k+=3){
  const x=n[k],y=n[k+1],z=n[k+2],f=1/(Math.sqrt(x*x+y*y+z*z)||1)
  n[k]=x*f;n[k+1]=y*f;n[k+2]=z*f
 }
 normal.needsUpdate=true
}

// Allocate once per avatar. Float32 views are shared with the renderer,
// never transferred or grown (either could detach a live WebGL buffer).
// Older WebViews, blocked Wasm, standalone exporters and oversized custom
// meshes can all keep using the same JS solvers without an external fetch.
// The fixed 38 MiB includes the garment fit tables. They replace their
// original JS stores, so there is only one live copy of each table.
function makeMeshPool(bed=()=>-30.5){
 let ops=null,vector=null,memory,used=0
 if(typeof meshKernelBinary==='function'&&typeof WebAssembly==='object'){
  try{
   const bytes=Uint8Array.from(atob(meshKernelBinary()),c=>c.charCodeAt(0))
   const rail=(x,y)=>simulation.fixtures?.railHeight?.(x,y,1.3)??-Infinity
   const sheet=(x,y)=>simulation.fixtures?.sheetHeight?.(x,y)??mattressZ
   ops=new WebAssembly.Instance(new WebAssembly.Module(bytes),{math:Math,surface:{bed,rail,sheet}}).exports
   memory=ops.memory.buffer;used=ops.__heap_base.value
  }catch{ops=null}
 }
 // iOS and older embedded views may implement scalar Wasm only.
 // A failed SIMD probe must not disable the rest of the fast paths.
 if(ops&&typeof meshVectorBinary==='function'){
  try{
   const src=Uint8Array.from(atob(meshVectorBinary()),c=>c.charCodeAt(0))
   vector=new WebAssembly.Instance(new WebAssembly.Module(src),{env:{memory:ops.memory}}).exports
  }catch{/* Keep the scalar module. */}
 }
 function take(Type,data){
  if(!ops)return new Type(data)
  const count=typeof data==='number'?data:data.length
  const offset=(used+7)&~7,end=offset+count*Type.BYTES_PER_ELEMENT
  if(end>memory.byteLength){ops=null;return new Type(data)}
  const v=new Type(memory,offset,count)
  used=end
  if(typeof data!=='number')v.set(data)
  return v
 }
 // Shared for one synchronous call at a time. Contact candidates, triangle
 // batches and pressure rows never survive their respective calls.
 let batch
 return {take,get transfer(){return batch??=take(Uint32Array,3*32768)},
  get ops(){return ops},get vector(){return ops&&vector},get used(){return used}}
}
