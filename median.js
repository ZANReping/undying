// Close solid cut surfaces with the actual intersection of the grid and
// the sagittal plane. This runs lazily, once per layer in the inspector.
// The cut is just inside the retained half, avoiding a whole ring of
// coincident vertices. Rotation and spacing are inherited from the layer.
function medianLayer(T,part,key){
 const geo=part.geometry,ix=geo.index.array
 const {position:P,color:C}=geo.attributes
 const blocks=geo.userData.blocks
 if(!blocks)return null
 const plane=-.00423
 const positions=[],colors=[],faces=[],lines=[],kind=[]
 const bone=key==='jaw'||key==='maxilla'
 let surfaces=0
 for(const block of blocks){
  const nodes=new Map()
  function cross(a,b){
   const x=P.getX(a),u=P.getX(b)
   if((x<plane)===(u<plane))return null
   const t=(plane-x)/(u-x)
   const y=lerp(P.getY(a),P.getY(b),t),z=lerp(P.getZ(a),P.getZ(b),t)
   const id=Math.round(y*1e5)*20000000+Math.round(z*1e5)
   if(!nodes.has(id)){
    // Triangulate the same floats the GPU will receive. Rounding a
    // very thin triangle afterwards could reverse its winding.
    const v=new T.Vector2(Math.fround(y),Math.fround(z))
    v.shade=[C.getX(a),C.getY(a),C.getZ(a)]
    v.near=[];nodes.set(id,v)
   }
   return nodes.get(id)
  }
  function join(a,b){
   if(!a||!b||a===b||a.near.includes(b))return
   a.near.push(b);b.near.push(a)
  }
  for(let i=block.first;i<block.end;i+=3){
   const a=ix[i],b=ix[i+1],c=ix[i+2],ab=cross(a,b),bc=cross(b,c)
   if(ab)join(ab,bc||cross(c,a))
   else if(bc)join(bc,cross(c,a))
  }
  if(!nodes.size)continue
  if(block.solid){
   // The capped ends of a solid sweep can be hidden in another mesh.
   // Never apply that shortcut to a tubular lumen.
   for(const j of [0,block.m]){
    const at=block.start+j*(block.n+1),ends=[]
    for(let i=0;i<block.n;i++){
     const p=cross(at+i,at+i+1)
     if(p&&!ends.includes(p))ends.push(p)
    }
    if(ends.length===2)join(ends[0],ends[1])
   }
  }
  for(const start of nodes.values()){
   if(start.used||start.near.length!==2)continue
   let p=start,prev=null
   const path=[]
   while(!p.used&&p.near.length===2){
    p.used=true;path.push(p)
    const next=p.near[0]===prev?p.near[1]:p.near[0]
    prev=p;p=next
   }
   if(p!==start||path.length<3)continue
   const area=Math.abs(T.ShapeUtils.area(path))
   if(area<.004)continue
   const tris=T.ShapeUtils.triangulateShape(path,[])
   if(!tris.length)continue
   surfaces++
   const at=positions.length/3
   const code=bone?1:(key==='oral'||key==='arches')&&area>39?2:0
   // Slightly separate intersecting solids in the submillimetre cut.
   const x=-.023+.00028*(surfaces%20)+(bone?0:key==='pharynx'?.003:.009)
   let red=0,green=0,blue=0
   for(const q of path){red+=q.shade[0];green+=q.shade[1];blue+=q.shade[2]}
   const gain=(bone?.94:1.15)/path.length
   for(let i=0;i<path.length;i++){
    const q=path[i],v=path[(i+1)%path.length]
    positions.push(x,q.x,q.y)
    colors.push(red*gain,green*gain,blue*gain)
    kind.push(code)
    lines.push(x+.003,q.x,q.y,x+.003,v.x,v.y)
   }
   for(const [a,b,c] of tris)faces.push(at+a,at+b,at+c)
  }
 }
 if(!faces.length)return null
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 g.setAttribute('tissue',new T.Float32BufferAttribute(kind,1))
 g.setIndex(faces);g.computeVertexNormals()
 const m=new T.MeshPhongMaterial({side:T.DoubleSide,vertexColors:true,specular:0x311f1c,shininess:29})
 m.onBeforeCompile=h=>{
  h.vertexShader='attribute float tissue; varying vec3 profile;\n'+h.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\nprofile=vec3(position.yz,tissue);')
  h.fragmentShader='varying vec3 profile;\n'+h.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   vec2 e=profile.xy;
   float grain=sin(71.*e.x+13.*sin(14.*e.y))*cos(56.*e.y+3.*sin(e.x*8.));
   float fade=1.-smoothstep(.04,.28,length(fwidth(e)));
   if(profile.z>1.5){
    vec2 d=e-vec2(35.,18.);
    float angle=atan(d.x,d.y);
    float fan=sin(75.*angle+3.*sin(.95*e.x)+.23*e.y);
    float crossing=sin(16.*length(d)+sin(21.*angle));
    diffuseColor.rgb*=1.16+fade*(.112*fan+.075*crossing+.067*grain);
   }else if(profile.z>.5){
    float trab=sin(9.*e.x+2.*sin(5.*e.y))*cos(13.*e.y+sin(4.*e.x));
    float pore=smoothstep(.33,.85,trab+.35*grain);
    diffuseColor.rgb*=mix(vec3(.96,.87,.81),vec3(.71,.42,.31),fade*pore);
   }else diffuseColor.rgb*=1.+.067*fade*grain;
  `).replace('#include <opaque_fragment>',`
   // Scatter light through the newly exposed tissue. The camera-facing
   // cross section receives very little light from the overhead lamp.
   outgoingLight=mix(outgoingLight,diffuseColor.rgb,.47);
   #include <opaque_fragment>
  `)
 }
 const face=new T.Mesh(g,m)
 face.name='正中矢状面 · '+part.name
 face.raycast=()=>{};face.userData.loops=surfaces
 const lineGeo=new T.BufferGeometry()
 lineGeo.setAttribute('position',new T.Float32BufferAttribute(lines,3))
 const lip=new T.LineSegments(lineGeo,new T.LineBasicMaterial({color:bone?0xffedcd:0xf6ad95,
  transparent:true,opacity:bone?.48:.31,depthWrite:false}))
 lip.raycast=()=>{};face.add(lip)
 part.add(face)
 return face
}
