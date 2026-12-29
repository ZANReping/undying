// Texture painting for the native renderer. The backing buffers, path
// rasterizer and image decoders are owned by CanvasLibrary.
;(()=>{
'use strict'
const vg=globalThis.__canvas
// R30 procedural tiles use the space-separated CSS color syntax as well
// as comma-separated components. PlutoVG expects explicit separators.
function colorToken(value){
 if(typeof value!=='string'||value[0]==='#'||!value.includes('(')||value.includes(','))return value
 return value.trim().replace(/\s*\/\s*|\s+/g,',')
}
function identity(owner){
 Object.defineProperty(owner,'_handle',{value:vg(owner,'new')})
}
class ImageData{
 constructor(data,width,height){
  if(typeof data==='number'){
   height=width;width=data;data=new Uint8ClampedArray(width*height*4)
  }
  this.data=data;this.width=width;this.height=height??data.length/(4*width)
 }
}
class Image {
 constructor(){
  identity(this)
  this.width=this.height=this.naturalWidth=this.naturalHeight=0
  this.complete=false;this._src='';this.events=new Map()
 }
 addEventListener(name,fn,o={}){this.events.set(fn,{name,once:o.once})}
 removeEventListener(name,fn){this.events.delete(fn)}
 emit(type){
  const event={type,target:this}
  this['on'+type]?.(event)
  for(const [fn,info] of this.events)if(info.name===type){
   if(info.once)this.events.delete(fn)
   fn.call(this,event)
  }
 }
 get src(){return this._src}
 set src(url){
  this._src=String(url);this.complete=false
  this._load()
  this.complete=true
  this.emit(this.naturalWidth?'load':'error')
 }
 _load(){
  let bytes
  if(this._src.startsWith('data:')){
   const data=atob(this._src.slice(this._src.indexOf(',')+1))
   bytes=new Uint8Array(data.length)
   for(let j=0;j<data.length;j++)bytes[j]=data.charCodeAt(j)
  }else bytes=globalThis.__readFile(this._src.split(/[?#]/,1)[0])
  const size=vg(this,'decode',bytes)
  this.width=this.naturalWidth=size>>>15
  this.height=this.naturalHeight=size&32767
  this._resident=!!size
 }
 _allocate(){if(!this._resident&&this._src)this._load()}
 decode(){return this.naturalWidth?Promise.resolve():Promise.reject(Error('Image decode failed'))}
 _pixels(){
  this._allocate()
  if(!this._resident)throw Error('Image decode failed')
  const rgba=vg(this,'read',0,0,this.naturalWidth,this.naturalHeight)
  // Static scan maps are uploaded once per graphics context. Keep only the
  // source path after the first upload, re-decoding on an explicit reupload.
  if(this.releaseAfterUpload){vg(this,'release');this._resident=false}
  return rgba
 }
}
class NativeCanvas{
 constructor(w=300,h=150){
  identity(this)
  this._width=w;this._height=h
  this._allocated=false;this.style={}
 }
 get width(){return this._width}
 get height(){return this._height}
 set width(value){this._width=Math.trunc(value);this._reset()}
 set height(value){this._height=Math.trunc(value);this._reset()}
 _reset(){
  if(!this._allocated)return
  vg(this,'size',Math.max(1,this.width),Math.max(1,this.height))
  this._ctx?.resetState()
 }
 _allocate(){
  if(!this._allocated){this._allocated=true;this._reset()}
 }
 getContext(kind){
  if(kind!=='2d')return null
  this._allocate()
  return this._ctx??=new Context2D(this)
 }
 _pixels(){this._allocate();return vg(this,'read',0,0,this.width,this.height)}
}
class Path2D{
 constructor(path){
  identity(this)
  if(typeof path==='string')vg(this,'svg',path)
  else if(path)this.addPath(path)
 }
 addPath(path){vg(this,'add',path)}
}
const pathMethods={
 beginPath(){vg(this.canvas||this,'begin')},
 closePath(){vg(this.canvas||this,'close')},
 moveTo(x,y){vg(this.canvas||this,'move',x,y)},
 lineTo(x,y){vg(this.canvas||this,'line',x,y)},
 quadraticCurveTo(x1,y1,x,y){vg(this.canvas||this,'quad',x1,y1,x,y)},
 bezierCurveTo(x1,y1,x2,y2,x,y){vg(this.canvas||this,'cubic',x1,y1,x2,y2,x,y)},
 arc(x,y,r,a,b,ccw=false){vg(this.canvas||this,'ellipse',x,y,r,r,0,a,b,!!ccw)},
 ellipse(x,y,rx,ry,rotation,a,b,ccw=false){vg(this.canvas||this,'ellipse',x,y,rx,ry,rotation,a,b,!!ccw)},
 rect(x,y,w,h){vg(this.canvas||this,'rect',x,y,w,h)}
}
class Gradient{
 constructor(coords){this.coords=coords;this.stops=[]}
 addColorStop(at,color){this.stops.push(at,colorToken(color))}
}
const defaults={
 fillStyle:'#000',strokeStyle:'#000',lineWidth:1,lineJoin:'miter',lineCap:'butt',miterLimit:10,
 lineDashOffset:0,dash:[],globalAlpha:1,globalCompositeOperation:'source-over',shadowBlur:0,
 shadowColor:'transparent',shadowOffsetX:0,shadowOffsetY:0,font:'10px sans-serif',
 textAlign:'start',textBaseline:'alphabetic',imageSmoothingEnabled:true
}
const operators=['clear','copy','destination','source-over','destination-over','source-in','destination-in',
 'source-out','destination-out','source-atop','destination-atop','xor']
const modes={
 globalCompositeOperation:['composite',operators],lineCap:['cap',['butt','round','square']],
 lineJoin:['join',['miter','round','bevel']],globalAlpha:['alpha'],lineWidth:['width'],miterLimit:['miter']
}
let fontLoaded=false
class Context2D{
 constructor(canvas){this.canvas=canvas;this.resetState()}
 resetState(){this.state={...defaults};this.stack=[];this.paint=null}
 save(){vg(this.canvas,'save');this.stack.push({...this.state})}
 restore(){
  if(!this.stack.length)return
  vg(this.canvas,'restore');this.state=this.stack.pop();this.paint=null
 }
 _paint(style){
  if(this.paint===style&&typeof style==='string')return
  vg(this.canvas,'style',colorToken(style));this.paint=style
 }
 translate(x,y){vg(this.canvas,'translate',x,y)}
 rotate(r){vg(this.canvas,'rotate',r)}
 scale(x,y){vg(this.canvas,'scale',x,y)}
 transform(a,b,c,d,e,f){vg(this.canvas,'transform',a,b,c,d,e,f)}
 setTransform(a=1,b=0,c=0,d=1,e=0,f=0){
  if(typeof a==='object')({a,b,c,d,e,f}=a)
  vg(this.canvas,'set',a,b,c,d,e,f)
 }
 resetTransform(){this.setTransform()}
 createLinearGradient(...coords){return new Gradient(coords)}
 createRadialGradient(...coords){return new Gradient(coords)}
 createPattern(image,mode){image._allocate?.();return {image,repeat:!mode||mode==='repeat'}}
 setLineDash(data){
  this.state.dash=data.length%2?data.concat(data):[...data]
  vg(this.canvas,'dash',this.lineDashOffset,...this.state.dash)
 }
 getLineDash(){return this.state.dash.slice()}
 clearRect(x,y,w,h){vg(this.canvas,'clear',x,y,w,h)}
 fillRect(x,y,w,h){this._paint(this.fillStyle);vg(this.canvas,'box',x,y,w,h)}
 strokeRect(x,y,w,h){this._paint(this.strokeStyle);vg(this.canvas,'border',x,y,w,h)}
 fill(path,rule){
  this._paint(this.fillStyle)
  vg(this.canvas,'fill',path,rule==='evenodd'||path==='evenodd')
 }
 stroke(path){
  if(this.shadowBlur>0&&this.shadowColor!=='transparent'){
   // The ECG trace glows. Approximate a Gaussian falloff with concentric
   // strokes to avoid copying the entire monitor on every waveform tick.
   const w=this.lineWidth,b=this.shadowBlur,alpha=this.globalAlpha
   this.save()
   this._paint(colorToken(this.shadowColor))
   this.lineJoin=this.lineCap='round'
   for(let j=6;j>0;j--){
    this.lineWidth=w+j*b*.42
    this.globalAlpha=alpha*.095*Math.exp(-j*j*.091)
    vg(this.canvas,'stroke',path)
   }
   this.restore()
  }
  this._paint(this.strokeStyle)
  vg(this.canvas,'stroke',path)
 }
 clip(path,rule){vg(this.canvas,'clip',path,rule==='evenodd'||path==='evenodd')}
 drawImage(image,...rect){
  image._allocate?.()
  const w=image.naturalWidth??image.width,h=image.naturalHeight??image.height
  if(!w||!h)return
  if(rect.length===2)rect.push(w,h)
  if(rect.length===4)rect.unshift(0,0,w,h)
  if(rect.length===8)vg(this.canvas,'blit',image,...rect)
 }
 createImageData(w,h){return typeof w==='object'?new ImageData(w.width,w.height):new ImageData(w,h)}
 getImageData(x,y,w,h){
  const rgba=vg(this.canvas,'read',x,y,w,h)
  return new ImageData(new Uint8ClampedArray(rgba.buffer),w,h)
 }
 putImageData(data,x,y){vg(this.canvas,'write',x,y,data.width,data.height,data.data)}
 _text(value,mode,x,y,max){
  if(!fontLoaded)fontLoaded=vg(null,'font',globalThis.__readFile('font.ttf'))
  if(mode)this._paint(mode===1?this.fillStyle:this.strokeStyle)
  const size=parseFloat(this.font.match(/[\d.]+px/)?.[0]||'10')
  return vg(this.canvas,'text',String(value),mode,x,y,size,max,this.textAlign,this.textBaseline,
   /\b(bold|[6-9]00)\b/.test(this.font))
 }
 fillText(value,x,y,max){this._text(value,1,x,y,max)}
 strokeText(value,x,y,max){this._text(value,2,x,y,max)}
 measureText(value){return {width:this._text(value,0,0,0)}}
}
Object.assign(Context2D.prototype,pathMethods)
Object.assign(Path2D.prototype,pathMethods)
for(const key of Object.keys(defaults)){
 if(key==='dash')continue
 const mode=modes[key]
 Object.defineProperty(Context2D.prototype,key,{
  get(){return this.state[key]},
  set(value){
   if(value===this.state[key]||value==null)return
   if(mode){
    const n=mode[1]?mode[1].indexOf(value):+value
    if(!Number.isFinite(n)||n<0||key==='globalAlpha'&&n>1||key==='lineWidth'&&!n)return
    vg(this.canvas,mode[0],n)
   }
   this.state[key]=value
   if(key==='lineDashOffset')this.setLineDash(this.state.dash)
  }
 })
}
Object.assign(globalThis,{Image,ImageData,NativeCanvas,Path2D,CanvasRenderingContext2D:Context2D,
 HTMLImageElement:Image,HTMLCanvasElement:NativeCanvas,OffscreenCanvas:NativeCanvas})
})()
