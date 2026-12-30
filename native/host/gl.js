// The game supplies its shader sources, vertex buffers and draw order. GLES
// commands go to the native context, never through an HTML surface.
(function(){
 const command=globalThis.__gfx
 if(!command)return
 const caps=command(0)
 const typeRGB=6407,typeRGBA=6408,ub=5121
 function copy(p,ArrayType){
  if(ArrayBuffer.isView(p))return p
  return new ArrayType(p)
 }
 class WebGL2RenderingContext{
  constructor(canvas,options){
   this.canvas=canvas
   this.attrs=Object.assign({},options,{alpha:true,stencil:true,depth:true,antialias:caps.samples>1,
     premultipliedAlpha:true,preserveDrawingBuffer:true})
   this.drawingBufferColorSpace='srgb'
   this.unpackColorSpace='srgb'
   this.extensions={}
   const add=(name,v={})=>this.extensions[name]=v
   add('WEBGL_debug_renderer_info',{UNMASKED_RENDERER_WEBGL:37446,UNMASKED_VENDOR_WEBGL:37445})
   if(caps.maxFilter>0)add('EXT_texture_filter_anisotropic',{MAX_TEXTURE_MAX_ANISOTROPY_EXT:34047,TEXTURE_MAX_ANISOTROPY_EXT:34046})
   if(caps.floatColor)add('EXT_color_buffer_float')
   if(caps.floatLinear)add('OES_texture_float_linear')
  }
  getContextAttributes(){return this.attrs}
  getExtension(n){return this.extensions[n]||null}
  getSupportedExtensions(){return Object.keys(this.extensions)}
  get drawingBufferWidth(){return this.canvas.width}
  get drawingBufferHeight(){return this.canvas.height}
  isContextLost(){return false}
  getShaderPrecisionFormat(){return {rangeMin:127,rangeMax:127,precision:23}}
  getParameter(k){
   if(k===this.VERSION)return 'WebGL 2.0 ('+caps.version+')'
   if(k===this.SHADING_LANGUAGE_VERSION)return caps.glsl
   if(k===37446||k===this.RENDERER)return caps.renderer
   if(k===37445||k===this.VENDOR)return caps.vendor
   if(k===34047)return caps.maxFilter
   if(k===this.CONTEXT_LOST_WEBGL)return false
   return command(1,k)
  }
  bindFramebuffer(target,o){command(2,target,o||0)}
  bindAttribLocation(p,a,n){command(3,p,a,n)}
  getActiveAttrib(p,i){return command(4,p,i)}
  getActiveUniform(p,i){return command(5,p,i)}
  getAttribLocation(p,n){return command(6,p,n)}
  getUniformLocation(p,n){const i=command(7,p,n);return i<0?null:i}
  getProgramParameter(p,n){return command(8,p,n)}
  getShaderParameter(p,n){return command(9,p,n)}
  shaderSource(o,s){
   if(!caps.es){
    s=s.replace(/^#version 300 es/m,'#version 330 core')
    .replace(/^\s*precision (?:highp|mediump|lowp) \w+\s*;/gm,'')
    .replace(/\b(highp|mediump|lowp)\b/g,'')
    .replace(/#extension GL_(?:OES_standard_derivatives|EXT_frag_depth|EXT_shader_texture_lod|EXT_draw_buffers) : enable/g,'')
   }
   command(10,o,s)
  }
  getProgramInfoLog(p){return command(11,p)}
  getShaderInfoLog(s){return command(12,s)}
  getShaderSource(s){return command(13,s)}
  getUniformBlockIndex(p,n){return command(14,p,n)}
  bufferData(t,b,usage,offset=0,len=0){command(15,t,b,usage,offset,len)}
  bufferSubData(t,off,b,offset=0,len=0){command(16,t,off,b,offset,len)}
  pixelStorei(k,v){command(17,k,v)}
  vertexAttribPointer(k,n,t,norm,stride,p){command(18,k,n,t,norm,stride,p)}
  vertexAttribIPointer(k,n,t,stride,p){command(19,k,n,t,false,stride,p)}
  drawElements(mode,n,type,off){command(20,mode,n,type,off)}
  drawElementsInstanced(mode,n,type,off,count){command(21,mode,n,type,off,count)}
  drawBuffers(b){command(22,copy(b,Uint32Array))}
  invalidateFramebuffer(t,b){command(23,t,copy(b,Uint32Array))}
  clearBufferiv(t,i,b){command(24,t,i,copy(b,Int32Array))}
  clearBufferuiv(t,i,b){command(25,t,i,copy(b,Uint32Array))}
  readPixels(x,y,w,h,f,t,b){command(26,x,y,w,h,f,t,b)}
  texImage2D(target,level,internal,w,h,border,format,type,pixels,offset){
   if(arguments.length===6){
    pixels=border;type=h;format=w;w=pixels.width;h=pixels.height
   }
   command(27,target,level,internal,0,0,w,h,format,type,tex(pixels),offset||0,typeof pixels?._pixels==='function')
  }
  texSubImage2D(target,level,x,y,w,h,format,type,pixels,offset){
   if(arguments.length===7){
    pixels=format;type=h;format=w;w=pixels.width;h=pixels.height
   }
   command(28,target,level,0,x,y,w,h,format,type,tex(pixels),offset||0,typeof pixels?._pixels==='function')
  }
  texImage3D(target,level,i,w,h,d,b,f,t,p){command(29,target,level,i,0,0,0,w,h,d,f,t,p)}
  texSubImage3D(target,level,x,y,z,w,h,d,f,t,p){command(30,target,level,0,x,y,z,w,h,d,f,t,p)}
  clearDepth(v){command(31,v)}
  texStorage2D(...a){command(32,...a)}
  texStorage3D(...a){command(33,...a)}
 }
 function tex(x){
  if(!x||x instanceof ArrayBuffer||ArrayBuffer.isView(x))return x
  if(typeof x._pixels==='function')return x._pixels()
  if(x.data)return x.data
  throw Error('Unrecognized image buffer '+String(x))
 }
 const p=WebGL2RenderingContext.prototype
 Object.assign(p,GLConstants)
 for(const name of GLSimple)if(!p[name])p[name]=globalThis.__glCalls[name]
 ;['Buffer','Texture','VertexArray','Framebuffer','Renderbuffer'].forEach((name,j)=>{
  // Three tracks framebuffer draw-buffer state by identity in a WeakMap.
  p['create'+name]=j===3?()=>Object(command(40+j)):()=>command(40+j)
  p['delete'+name]=o=>{if(o)command(50+j,o)}
 })
 for(let n=1;n<=4;n++){
  for(const [k,suffix,arr] of [[0,'f',Float32Array],[1,'i',Int32Array],[2,'ui',Uint32Array]]){
   p['uniform'+n+suffix+'v']=(i,b)=>{if(i!==null)command(60+k*4+n-1,i,copy(b,arr))}
  }
  if(n>=2)p['uniformMatrix'+n+'fv']=(i,transpose,b)=>{if(i!==null)command(72+n-2,i,copy(b,Float32Array))}
  p['vertexAttrib'+n+'fv']=(i,b)=>p['vertexAttrib'+n+'f'](i,...b)
 }
 globalThis.WebGL2RenderingContext=WebGL2RenderingContext
 globalThis.createNativeRenderer=function(options){
  let width=300,height=150
  const canvas={get width(){return width},get height(){return height},
   set width(n){width=n},set height(n){height=n},
   addEventListener(){},removeEventListener(){},setAttribute(){},style:{}}
  const context=new WebGL2RenderingContext(canvas,options)
  canvas.getContext=()=>context
  const {sampleBudget,...settings}=options
  const software=/swiftshader|llvmpipe|softpipe|software rasterizer/i.test(caps.renderer)
  function allocate(w,h){
   const count=software?1:sampleBudget?.()||4
   context.attrs.antialias=__resizeGL(w,h,count)>1
  }
  allocate(width,height)
  const renderer=new THREE.WebGLRenderer({...settings,canvas,context})
  renderer.softwareRaster=software
  renderer.refreshSamples=()=>allocate(width,height)
  const resize=renderer.setSize
  renderer.setSize=function(w,h,css){
   allocate(Math.floor(w*this.getPixelRatio()),Math.floor(h*this.getPixelRatio()))
   resize.call(this,w,h,css)
  }
  renderer.debug.onShaderError=(gl,program,v,f)=>{
   const err=gl.getProgramInfoLog(program)+gl.getShaderInfoLog(v)+gl.getShaderInfoLog(f)
   command(34,program,v,f)
   throw Error('Shader compilation failed\n'+err)
  }
  return renderer
 }
})()
