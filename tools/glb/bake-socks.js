// These maps are for static glTF viewers. In the game, the normal
// derivative and viewing angle are evaluated on the animated surface.
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
const swatchBook={}
for(const sock of Object.keys(sockTop))for(let tone=0;tone<(sheerSock(sock)?1:4);tone++){
 swatchBook[sock+tone]={sock,sockTone:tone}
}
for(const sock of silkKinds.filter(k=>k!=='fishnet'))for(const lace of [1,2,3,4]){
 swatchBook[sock+'0lace'+lace]={sock,sockTone:0,lace}
}
const bakeSurface=document.createElement('canvas')
const bakeCtx=bakeSurface.getContext('webgl2',{antialias:false,preserveDrawingBuffer:true,premultipliedAlpha:false})
if(!bakeCtx)throw new Error('WebGL2 is unavailable')
const programs=new Map()
function yarnProgram(silk){
 if(programs.has(silk))return programs.get(silk)
 const g=bakeCtx,p=g.createProgram()
 function shader(type,text){
  const h=g.createShader(type)
  g.shaderSource(h,'#version 300 es\nprecision highp float;\n'+text)
  g.compileShader(h)
  if(!g.getShaderParameter(h,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(h))
  g.attachShader(p,h);g.deleteShader(h)
 }
 shader(g.VERTEX_SHADER,`
  out vec3 stitch;
  uniform vec4 hose;
  void main(){
   vec2 uv=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);
   stitch=vec3(uv.x*6.283185307,mix(hose.y,72.,1.-uv.y),0.);
   gl_Position=vec4(2.*uv-1.,0.,1.);
  }`)
 shader(g.FRAGMENT_SHADER,hosePrelude.replace('varying vec3 stitch;','in vec3 stitch;').replace('varying vec2 toeCap;','')+`
  out vec4 result;
  void main(){
   vec3 vNormal=vec3(0.,0.,1.),vViewPosition=vNormal;
   vec2 toeCap=vec2(3.65*sin(stitch.x),2.65*cos(stitch.x))*sqrt(max(0.,70.15-stitch.y));
   vec4 diffuseColor=vec4(1.);
   `+hoseBody+(silk?hoseSilk.replaceAll('texture2D(','texture('):hoseCotton)+hoseFinish+`
   vec3 c=clamp(diffuseColor.rgb,0.,1.);
   result=vec4(mix(1.055*pow(c,vec3(1./2.4))-.055,12.92*c,lessThan(c,vec3(.0031308))),diffuseColor.a);
  }`)
 g.linkProgram(p)
 if(!g.getProgramParameter(p,g.LINK_STATUS))throw Error(g.getProgramInfoLog(p))
 programs.set(silk,p)
 return p
}
function bakeYarn(name){
 const piece=swatchBook[name],style=footStyle(piece),g=bakeCtx,silk=sheerSock(piece.sock)
 const material=knitMaterial(THREE,piece.sock,style.top-518,style)
 const sh={vertexShader:'',fragmentShader:'',uniforms:{}}
 material.onBeforeCompile(sh)
 const p=yarnProgram(silk)
 const w=512,h=(style.top<=430?1024:512)
 bakeSurface.width=w;bakeSurface.height=h
 g.viewport(0,0,w,h);g.useProgram(p)
 let tile=null
 for(const [uniform,{value}] of Object.entries(sh.uniforms)){
  const u=g.getUniformLocation(p,uniform)
  if(u==null)continue
  if(uniform==='embroidery'){
   tile=g.createTexture()
   g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,tile)
   if(value?.isTexture)g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,value.image)
   else g.texImage2D(g.TEXTURE_2D,0,g.RGBA,1,1,0,g.RGBA,g.UNSIGNED_BYTE,new Uint8Array(4))
   g.generateMipmap(g.TEXTURE_2D)
   g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR)
   g.uniform1i(u,0)
  }else if(value.isColor)g.uniform3fv(u,value.toArray())
  else if(value.isVector4)g.uniform4fv(u,value.toArray())
  else g.uniform1f(u,value)
 }
 g.drawArrays(g.TRIANGLES,0,3)
 if(tile)g.deleteTexture(tile)
 material.dispose()
 if(g.getError()!==g.NO_ERROR)throw Error(name)
 return bakeSurface.toDataURL('image/png')
}
