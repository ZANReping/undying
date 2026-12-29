// Three independent media on the deforming rest-space charts. A
// variable-width stroke builds a mask; opacity applies once to the
// whole gesture. Only the touched blocks are uploaded to the GPU.
function makeInk(T,copy=false){
 // Store samples in half-unit coordinates for replay compatibility.
 // 24 x 16 virtual tiles cover all the front, back, rim and hair charts.
 // One 24 x 16 lookup in the atlas itself maps a chart tile to its
 // physical slot. No extra sampler or full-body texture on the first dot.
 const side=128,N=24,rows=16
 const atlas={value:null},painted={value:0},box={value:new T.Vector4()}
 const uniforms={inkMap:atlas,hasInk:painted,inkBox:box}
 const blocks=new Map(),edited=new Set(),dirty=new Set()
 let stroke=null,texture=null,paper=null,chunk=null,picture=null,pen=null,hist=null,lastPoint=null
 let scale=2,pitch=side*scale+2,cols=0,capacity=0,mapped=0,header=null,lookup=null
 function uv(q){
  if(!q?.anchor)return null
  const col=patchColumn(q.region),tile=q.cap&&q.tile
  if(q.cap){
   if(tile==null)return null
   return {u:32+64*(tile%24)+clamp(q.cap.u,-1,1)*26,v:672+64*Math.floor(tile/24)+clamp(q.cap.v,-1,1)*26,chart:100+tile,depth:0}
  }
  const x0=[314,250,378,288,340][col],lock=q.hair&&q.region===0&&q.y<118
  return {u:76+152*col+clamp(q.x-x0,-75,75)+(q.back?760:0),v:clamp(q.y,0,629)+(lock?896:0),
   chart:col+(q.back?5:0)+(lock?10:0),depth:q.depthZ||0}
 }
 function canvasMap(ctx){
  const tex=new T.CanvasTexture(ctx.canvas)
  tex.generateMipmaps=tex.flipY=false;tex.minFilter=tex.magFilter=T.LinearFilter
  return tex
 }
 function dispose(){
  texture?.dispose();picture?.dispose();lookup?.dispose()
  picture=chunk=header=lookup=paper=atlas.value=texture=null
  capacity=cols=mapped=0
 }
 function allocate(){
  dispose()
  // Grow in small powers of two. A frozen copy never needs spare slots.
  const n=blocks.size
  if(copy)cols=Math.ceil(Math.sqrt(n))
  else cols=n<=4?2:n<=16?4:n<=32?6:n<=64?8:n<=80?9:Math.min(20,Math.ceil(Math.sqrt(n)/2)*2)
  capacity=cols*(copy?Math.ceil(n/cols):cols)
  const w=cols*pitch,h=rows+capacity/cols*pitch
  paper=surface2D(w);paper.canvas.height=h
  box.value.set(1/w,1/h,side*scale,pitch)
  atlas.value=texture=canvasMap(paper)
  chunk=surface2D(pitch);picture=canvasMap(chunk)
  header=surface2D(N);header.canvas.height=rows;lookup=canvasMap(header)
  for(const k of blocks.keys())dirty.add(k)
 }
 function ensureTile(k){
  if(blocks.has(k))return blocks.get(k)
  // Up to 80 local patches use four texels per unit for handwriting.
  // If a drawing covers much of the body, halve the density once. The
  // vector history stays intact. The one-pixel gutters shrink with it.
  if(scale===2&&blocks.size===80){
   scale=1;pitch=side+2
   dispose()
   for(const tile of blocks.values()){
    for(const layer of ['brush','tattoo','mask']){
     const src=tile[layer]
     if(!src)continue
     const out=surface2D(pitch)
     out.drawImage(src.canvas,.5,.5,pitch-1,pitch-1)
     tile[layer]=out
    }
   }
  }
  const tile={slot:blocks.size}
  blocks.set(k,tile)
  return tile
 }
 function stamp(p,q){
  const [x,y,r]=p,[x1,y1,r1]=q
  const sz=Math.max(r,r1)+2
  // Do not spill across UV neighbours. Opposing caps and adjacent
  // forearms can sit in consecutive columns while metres apart in 3D.
  const cap=y>=1280&&y<1792,cw=cap?128:304,ch=cap?128:1280
  const cx=Math.floor(x/cw)*cw,cy=cap?Math.floor(y/128)*128:y>=1792?1792:0
  const clip=Math.min(x,x1)-sz<cx||Math.max(x,x1)+sz>cx+cw||
    Math.min(y,y1)-sz<cy||Math.max(y,y1)+sz>cy+ch
  const len=Math.hypot(x1-x,y1-y),taper=len>Math.abs(r-r1)&&r!==r1
  let ux,uy,vx,vy
  if(taper){
   const a=Math.atan2(y1-y,x1-x),b=Math.acos((r-r1)/len)
   ux=Math.cos(a+b);uy=Math.sin(a+b);vx=Math.cos(a-b);vy=Math.sin(a-b)
  }
  const l=Math.max(0,Math.floor((Math.min(x,x1)-sz)/side)),h=Math.min(N-1,Math.floor((Math.max(x,x1)+sz)/side))
  const b=Math.max(0,Math.floor((Math.min(y,y1)-sz)/side)),t=Math.min(rows-1,Math.floor((Math.max(y,y1)+sz)/side))
  for(let j=b;j<=t;j++)for(let i=l;i<=h;i++){
   if((i+1)*side<=cx||i*side>=cx+cw||(j+1)*side<=cy||j*side>=cy+ch)continue
   const k=i+N*j
   if(stroke.wash){
    const tile=blocks.get(k)
    if(!tile||!(stroke.erase==='all'&&(tile.brush||tile.tattoo)||tile[pen]))continue
   }
   const tile=ensureTile(k),g=tile.mask??=surface2D(pitch)
   g.setTransform(scale,0,0,scale,1-scale*i*side,1-scale*j*side)
   edited.add(k);dirty.add(k)
   if(clip){g.save();g.beginPath();g.rect(cx,cy,cw,ch);g.clip()}
   g.fillStyle=stroke.color
   if(taper){
    // External tangents maintain a continuous width even when the next
    // pressure sample is several pixels away from the previous one.
    g.beginPath()
    g.moveTo(x+ux*r,y+uy*r);g.lineTo(x1+ux*r1,y1+uy*r1)
    g.lineTo(x1+vx*r1,y1+vy*r1);g.lineTo(x+vx*r,y+vy*r);g.fill()
   }else if(len&&r===r1){
    g.strokeStyle=stroke.color;g.lineCap='round';g.lineWidth=2*r
    g.beginPath();g.moveTo(x,y);g.lineTo(x1,y1);g.stroke()
   }
   if(!len||r!==r1){
    g.beginPath();g.arc(x1,y1,r1,0,Math.PI*2);g.fill()
   }
   if(clip)g.restore()
  }
 }
 function applyMask(tile,ctx){
  ctx.globalAlpha=stroke.alpha
  if(stroke.wash)ctx.globalCompositeOperation='destination-out'
  ctx.drawImage(tile.mask.canvas,0,0)
  ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over'
 }
 function commit(){
  for(const k of edited){
   const tile=blocks.get(k)
   if(!stroke.wash||tile[pen])applyMask(tile,tile[pen]??=surface2D(pitch))
   if(stroke.erase==='all'&&tile.tattoo)applyMask(tile,tile.tattoo)
   tile.mask=null;dirty.add(k)
  }
  edited.clear()
 }
 function flush(renderer){
  if(!dirty.size||!blocks.size)return
  const full=blocks.size>capacity
  if(full)allocate()
  const upload=!!renderer?.initTexture&&!full
  const offset=new T.Vector2()
  if(mapped!==blocks.size){
   const pixels=header.createImageData(N,rows)
   for(const [k,{slot}] of blocks){
    pixels.data[k*4]=slot%cols;pixels.data[k*4+1]=Math.floor(slot/cols)
    pixels.data[k*4+3]=255
   }
   header.putImageData(pixels,0,0);paper.putImageData(pixels,0,0)
   if(upload)renderer.copyTextureToTexture(offset,lookup,texture)
   mapped=blocks.size
  }
  for(const k of dirty){
   const tile=blocks.get(k)
   chunk.clearRect(0,0,pitch,pitch)
   // Composite the edited layer in isolation, so a tattoo eraser
   // cannot punch a hole in paint covering it (and vice versa).
   if(tile.mask&&stroke.erase){
    const first=pen==='tattoo'?'tattoo':'brush',last=first==='brush'?'tattoo':'brush'
    if(tile[first])chunk.drawImage(tile[first].canvas,0,0)
    if(stroke.erase!=='all')applyMask(tile,chunk)
    if(first==='brush')chunk.globalCompositeOperation='destination-over'
    if(tile[last])chunk.drawImage(tile[last].canvas,0,0)
    chunk.globalCompositeOperation='source-over'
    if(stroke.erase==='all')applyMask(tile,chunk)
   }else{
    if(tile.brush)chunk.drawImage(tile.brush.canvas,0,0)
    if(tile.mask&&pen==='brush')applyMask(tile,chunk)
    chunk.globalCompositeOperation='destination-over'
    if(tile.mask&&pen==='tattoo'){
     chunk.globalAlpha=stroke.alpha
     chunk.drawImage(tile.mask.canvas,0,0)
     chunk.globalAlpha=1
    }
    if(tile.tattoo)chunk.drawImage(tile.tattoo.canvas,0,0)
    chunk.globalCompositeOperation='source-over'
   }
   const x=(tile.slot%cols)*pitch,y=rows+Math.floor(tile.slot/cols)*pitch
   paper.clearRect(x,y,pitch,pitch);paper.drawImage(chunk.canvas,x,y)
   if(upload)renderer.copyTextureToTexture(offset.set(x,y),picture,texture)
  }
  if(!upload)texture.needsUpdate=true
  // Three will upload the first complete sheet before the next partial
  // update, even when rendering is paused on an inspection dialog.
  if(full&&renderer?.initTexture)renderer.initTexture(texture)
  dirty.clear()
 }
 function start(data){
  stroke=data;pen=data.tool===16||data.erase==='tattoo'?'tattoo':'brush';lastPoint=null
 }
 // Regrowth is a permanent edit below subsequent drawings. A stroke can
 // straddle a section, so deleting it or filtering its control points
 // would also destroy pigment on the attached side. Replay the same
 // material-space clipping after an undo, reload or frozen snapshot.
 // Rectangles use quarter-unit chart coordinates (the dense atlas pitch).
 function clipRegions(rects){
  const factor=scale*.5
  for(let k=0;k<rects.length;k+=4){
   const x=rects[k]*factor,y=rects[k+1]*factor
   const w=(rects[k+2]-rects[k])*factor,h=(rects[k+3]-rects[k+1])*factor
   const size=pitch-2
   for(let j=Math.floor((y-1)/size);j<=Math.floor((y+h)/size);j++){
    for(let i=Math.floor((x-1)/size);i<=Math.floor((x+w)/size);i++){
     if(i<0||j<0||i>=N||j>=rows)continue
     const key=j*N+i,tile=blocks.get(key)
     if(!tile)continue
     const u=x+1-i*size,v=y+1-j*size
     tile.brush?.clearRect(u,v,w,h);tile.tattoo?.clearRect(u,v,w,h)
     dirty.add(key)
    }
   }
  }
 }
 function clearRegions(rects){
  if(!rects.length)return
  hydrate()
  if(stroke)end(true)
  if(!hist.length||!blocks.size)return
  // Consecutive restorations without a new visible mark are idempotent.
  const previous=hist.at(-1)?.regrown
  const selected=[],affected=new Set()
  for(let i=0;i<rects.length;i+=4){
   const x=rects[i],y=rects[i+1],x1=rects[i+2],y1=rects[i+3]
   if(x1<=x||y1<=y)continue
   let used=false
   for(let j=Math.floor(y/256);j<=Math.floor(y1/256);j++){
    for(let u=Math.floor(x/256);u<=Math.floor(x1/256);u++){
     const key=j*N+u
     if(u>=N||!blocks.has(key))continue
     affected.add(key);used=true
    }
   }
   if(used)selected.push(x,y,x1,y1)
  }
  if(!selected.length)return
  if(previous&&previous.length===selected.length&&selected.every((v,i)=>v===previous[i]))return
  clipRegions(selected)
  // Empty layers should not keep an otherwise unused high-resolution
  // sheet alive. Only inspect the handful of touched blocks on recovery.
  let compact=false
  for(const k of affected){
   const tile=blocks.get(k)
   let occupied=false
   for(const layer of [tile.brush,tile.tattoo]){
    if(!layer)continue
    const pixels=layer.getImageData(1,1,pitch-2,pitch-2).data
    for(let i=3;i<pixels.length;i+=4)if(pixels[i]){occupied=true;break}
    if(occupied)break
   }
   if(!occupied){blocks.delete(k);dirty.delete(k);compact=true}
  }
  if(compact){
   dispose()
   let next=0
   for(const tile of blocks.values())tile.slot=next++
   for(const k of blocks.keys())dirty.add(k)
  }
  if(!blocks.size){
   hist=s.inks=hist.filter(item=>item.pools?.length).map(item=>({...item,path:[]}))
   painted.value=0
  }else hist.push({regrown:selected})
 }
 function wipeLayers(layer){
  let changed=false
  for(const [k,tile] of blocks){
   for(const key of ['brush','tattoo'])if((key===layer||layer==='all')&&tile[key]){
    tile[key]=null;changed=true;dirty.add(k)
   }
  }
  return changed
 }
 function wipe(layer){
  hydrate()
  if(stroke)end(false)
  if(!wipeLayers(layer))return null
  const data={tool:24,erase:layer,clear:true,path:[]}
  hist.push(data);return data
 }
 function replay(list){
  dispose();scale=2;pitch=side*scale+2
  blocks.clear();edited.clear();dirty.clear()
  for(const data of list){
   // Archived surfaces may still contain R28 pour paths. Pool metadata
   // belongs to the fluid simulation and never contributes pigment here.
   if(data.tool===17&&!data.wash)continue
   if(data.regrown){clipRegions(data.regrown);continue}
   if(data.clear&&data.erase){wipeLayers(data.erase);continue}
   start(data)
   const a=data.path
   let p
   for(let j=0;j<a.length;j+=4){
    const b=[a[j]/8,a[j+1]/8,a[j+2]/8]
    stamp(a[j+3]&&p?p:b,b);p=b
   }
   commit();stroke=null
  }
  painted.value=Number(blocks.size>0)
 }
 function hydrate(){
  if(hist&&hist===s.inks)return
  hist=s.inks=Array.isArray(s.inks)?s.inks:[]
  // Migrate in place to keep the stable history reference held by the
  // liquid and undo systems. Only erase the former surface dye.
  for(let i=hist.length-1;i>=0;i--){
   const data=hist[i]
   if(data.tool!==17||data.wash)continue
   if(data.pools?.length)data.path=[]
   else hist.splice(i,1)
  }
  replay(hist)
 }
 function begin(tool,cfg){
  hydrate()
  if(stroke)end(true)
  if(tool===24)start({tool,erase:cfg.layer,alpha:1,color:'#ffffff',wash:true,path:[]})
  else start({tool,color:cfg.color,alpha:cfg.opacity*.01,wash:tool===17&&cfg.wash,path:[]})
  return stroke
 }
 function strokeAt(q,radius,link=true,isolated=false){
  const p=uv(q)
  if(!stroke||stroke.tool===17&&!stroke.wash||!p){if(!isolated)lastPoint=null;return false}
  const a=lastPoint
  const continuous=link&&a&&a.chart===p.chart&&Math.abs(a.depth-p.depth)<22&&Math.hypot(a.u-p.u,a.v-p.v)<48
  const point=[Math.round(p.u*16),Math.round(p.v*16),Math.max(5,Math.round(radius*16))]
  // Detached drops use the same gesture mask, without stealing the
  // nozzle's previous endpoint. Commit their dabs after the polyline
  // so replay also cannot join the next pour to a remote runnel.
  if(isolated){
   const dots=stroke.dots??=[]
   dots.push(...point,0)
   const b=point.map(n=>n/8)
   stamp(b,b);return true
  }
  if(continuous&&point.every((x,i)=>Math.abs(x-a.data[i])<=1))return false
  stroke.path.push(...point,continuous?1:0)
  p.data=point;p.mark=point.map(n=>n/8)
  stamp(continuous?a.mark:p.mark,p.mark)
  // Keep the front and reverse charts continuous across shallow edges.
  if(!q.cap&&Math.abs(p.depth)<radius*.85){
   const mirror=[point[0]+(q.back?-1:1)*760*16,point[1],Math.max(4,Math.round(point[2]*Math.sqrt(1-(p.depth/radius)**2)))]
   stroke.path.push(...mirror,0)
   const v=mirror.map(n=>n/8)
   stamp(v,v)
   // An isolated mirrored sample cannot become the next stroke origin.
   stroke.path.push(...point,0)
  }
  lastPoint=p;painted.value=Number(blocks.size>0)
  return true
 }
 function end(ok){
  if(!stroke)return false
  if(ok&&stroke.dots){
   for(const v of stroke.dots)stroke.path.push(v)
   delete stroke.dots
  }
  const record=ok&&(!stroke.erase||edited.size>0)&&(stroke.path.length!==0||stroke.pools?.length>0)
  if(record){commit();hist.push(stroke)}
  else{
   for(const k of edited){blocks.get(k).mask=null;dirty.add(k)}
   edited.clear()
  }
  lastPoint=stroke=null
  painted.value=Number(blocks.size>0&&!!hist.length)
  return record
 }
 function undo(tool,exact=null){
  if(stroke)end(false)
  hydrate()
  const k=exact?hist.indexOf(exact):hist.findLastIndex(d=>d.tool===tool)
  if(k<0)return false
  hist.splice(k,1);replay(hist);return true
 }
 function snapshot(){return hist?.length?hist.slice():null}
 // A restored piece shares a tightly packed, read-only atlas with its
 // batch. Only the texture survives. No per-stroke canvases are retained.
 function cropped(clean){
  if(!blocks.size){painted.value=0;return uniforms}
  flush()
  clean.push(texture)
  return uniforms
 }
 function freeze(data,clean){
  const clone=makeInk(T,true)
  if(data?.length)clone.replay(data)
  return clone.cropped(clean)
 }
 function read(q){
  const p=uv(q)
  if(!p||!paper)return [0,0,0,0]
  const u=p.u*2,v=p.v*2,i=Math.floor(u/side),j=Math.floor(v/side)
  const tile=blocks.get(i+N*j)
  if(!tile||tile.slot>=mapped)return [0,0,0,0]
  const x=(tile.slot%cols)*pitch+1+Math.floor((u-i*side)*scale)
  const y=rows+Math.floor(tile.slot/cols)*pitch+1+Math.floor((v-j*side)*scale)
  return Array.from(paper.getImageData(x,y,1,1).data)
 }
 if(!copy)hydrate()
 return {begin,strokeAt,end,undo,wipe,uv,read,uniforms,hydrate,flush,freeze,snapshot,replay,cropped,clearRegions,
  get stats(){return {blocks:blocks.size,texels:paper?paper.canvas.width*paper.canvas.height:0,density:scale*2,dirty:dirty.size,total:hist?.length||0,active:!!stroke}}}
}
