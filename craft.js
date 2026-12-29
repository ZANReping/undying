// Small objects are modelled in local coordinates. Bake vertex colours,
// seams and bevels into one indexed draw per surface finish on completion.
// Every kit is independently disposable, including its one-off shaders.
function createCraft(T,seed=7329){
 const V=T.Vector3,axis=new V(0,1,0),temp=new V(),tint=new T.Color()
 const {cos,sin,PI}=Math,tau=PI*2
 const group=(p,x=0,y=0,z=0)=>{
  const g=new T.Group();g.position.set(x,y,z);p?.add(g);return g
 }
 const rng=()=>{seed=Math.imul(1664525,seed)+1013904223|0;return (seed>>>0)/4294967296}
 const materials=new Map()
 function surface(key){
  if(typeof key==='object')return key
  if(materials.has(key))return materials.get(key)
  const [n,p]=({matte:[9,0x181719],cloth:[8,0x12111a],cotton:[4,0x101011],twill:[7,0x171412],leather:[31,0x393531],satin:[36,0x53444d],wood:[32,0x372523],
   metal:[86,0x958a77],enamel:[59,0x6c6062],pearl:[109,0xaeaaa5],glass:[154,0x958f8d],
   shade:[126,0xa69da1],leaves:[14,0x19241a]})[key]||[17,0x272734]
  let mat=key==='lit'?new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}):
   new T.MeshPhongMaterial({vertexColors:true,shininess:n,specular:p,side:T.DoubleSide})
  mat.name=key
  if(key==='glass'||key==='shade'){
   mat.transparent=true;mat.depthWrite=false;mat.opacity=key==='glass'?.16:.88
   mat.forceSinglePass=true
   mat.onBeforeCompile=u=>{
    u.fragmentShader=u.fragmentShader.replace('#include <opaque_fragment>',`
     float t=dot(normal,normalize(vViewPosition));
     float edge=pow(clamp(1.-abs(t),0.,1.),2.5);
     float rim=smoothstep(.72,.985,sin(dot(vUv,vec2(3.5,1.6))+.74+normal.x*3.7));
     outgoingLight+=vec3(.66,.84,.96)*(.4*edge+.27*rim);
     diffuseColor.a+=.27*edge+.135*rim;
     #include <opaque_fragment>`)
   }
   mat.defines={USE_UV:''}
  }
  if(key==='cloth'||key==='wood'){
   mat.onBeforeCompile=u=>{
    const name='vCraftPoint'
    u.vertexShader='varying vec3 '+name+';\n'+u.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n'+name+'=position;')
    u.fragmentShader='varying vec3 '+name+';\n'+u.fragmentShader.replace('#include <color_fragment>',`
     #include <color_fragment>
     vec3 cloth=vCraftPoint;
     float d=length(fwidth(cloth));
     float n=fract(sin(dot(floor(cloth*4.),vec3(12.031,53.29,34.23)))*15783.46);
     ${key==='cloth'?`float fuzz=.26*(n-.53)+.086*sin((cloth.x+cloth.z)*10.+sin(cloth.y*16.));
     diffuseColor.rgb*=1.+fuzz*(1.-smoothstep(.17,.75,d));`:`float groove=cloth.x*.58+cloth.z*1.4+sin(cloth.y*.134+.53*sin(cloth.x*.2));
     diffuseColor.rgb*=.96+.105*sin(groove)+.065*sin(3.47*groove)+.09*n*(1.-smoothstep(.14,.8,d));`}`)
   }
  }
  if(key==='twill'||key==='leather'||key==='cotton'){
   // Woven ridges and leather grain are fixed to the local material.
   // Fade frequencies above the pixel footprint in the room view.
   mat.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 weave;\n'+shader.vertexShader.replace('#include <begin_vertex>',
     '#include <begin_vertex>\nweave=position;')
    shader.fragmentShader='varying vec3 weave;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
     #include <color_fragment>
     vec3 q=weave;
     float px=length(fwidth(q));
     vec3 cell=fract(floor(q*3.78)*vec3(.1031,.1030,.0973));
     cell+=dot(cell,cell.yxz+33.33);
     float speck=fract((cell.x+cell.y)*cell.z)-.5;
     ${key==='cotton'?`
     // Interlaced cotton. Filter both threads together before the
     // weave is smaller than a screen pixel, including grazing views.
     vec2 thread=vec2(q.x+.64*q.z+.08*q.y,q.y-.105*q.x+.016*q.z);
     vec2 phase=thread*vec2(12.6,15.2)+.14*sin(thread.yx*3.25);
     vec2 strand=smoothstep(vec2(-.86),vec2(.5),cos(phase));
     float twill=.5+.5*sin(.5*phase.x)*sin(.5*phase.y);
     float plies=mix(strand.x,strand.y,twill)-.52;
     float detail=1.-smoothstep(.26,1.02,max(fwidth(phase.x),fwidth(phase.y))*.24);
     diffuseColor.rgb*=1.+detail*(.113*plies+.084*speck+.026*sin(phase.x*.5)*sin(phase.y*.5));
     diffuseColor.rgb*=1.+.013*sin(2.12*thread.x+.77*cos(thread.y*1.04))*(1.-smoothstep(.4,1.4,px));
     `:key==='twill'?`
     vec2 yarn=vec2(dot(q,vec3(.69,.88,.63)),dot(q,vec3(-.72,.61,.86)));
     float lint=sin(8.3*yarn.x+1.1*sin(5.4*yarn.y))*.045+.18*speck;
     diffuseColor.rgb*=1.+lint*(1.-smoothstep(.14,.81,px));
     diffuseColor.rgb*=.986+.014*sin(1.29*yarn.y+.9*sin(.27*yarn.x));`:`
     diffuseColor.rgb*=1.+.094*speck*(1.-smoothstep(.17,.61,px));`}
    `)
   }
  }
  mat.customProgramCacheKey=()=> 'craft/'+key
  materials.set(key,mat);return mat
 }
 function put(p,geo,col,key,x=0,y=0,z=0){
  const mesh=new T.Mesh(geo,surface(key||'matte'))
  mesh.position.set(x,y,z);p.add(mesh)
  mesh.userData.tint=col
  mesh.receiveShadow=mesh.castShadow=!mesh.material.isMeshBasicMaterial&&!mesh.material.transparent
  return mesh
 }
 function oval(p,col,x,y,z,w,h,d,key,count=16,rings=Math.max(7,Math.ceil(count*.67))){
  const m=put(p,new T.SphereGeometry(1,count,rings),col,key,x,y,z)
  m.scale.set(w,h,d);return m
 }
 function box(p,col,x,y,z,w,h,d,key,r=0){
  const geo=new T.BoxGeometry(w,h,d,r?5:1,r?5:1,r?5:1)
  if(r){
   r=Math.min(w*.495,h*.495,d*.495,r)
   const {position:v,normal:n}=geo.attributes,core=new V(),sizes=[w/2,h/2,d/2]
   for(let i=0;i<v.count;i++){
    temp.fromBufferAttribute(v,i)
    for(let j=0;j<3;j++){
     const u=temp.getComponent(j)/sizes[j]
     const t=clamp(u*5,-1,1)
     core.setComponent(j,t*(sizes[j]-r))
     temp.setComponent(j,u*5-t)
    }
    temp.normalize()
    n.setXYZ(i,temp.x,temp.y,temp.z)
    core.addScaledVector(temp,r);v.setXYZ(i,core.x,core.y,core.z)
   }
  }
  return put(p,geo,col,key,x,y,z)
 }
 function rod(p,col,from,to,r,key,r1=r,n=12){
  const a=new V(...from),b=new V(...to),dir=b.clone().sub(a)
  const o=put(p,new T.CylinderGeometry(r1,r,dir.length(),n),col,key)
  o.position.lerpVectors(a,b,.5);o.quaternion.setFromUnitVectors(axis,dir.normalize());return o
 }
 function tube(p,col,path,r,key,closed=false,steps,edges=7){
  const curve=new T.CatmullRomCurve3(path.map(v=>new V(...v)),closed)
  const geo=new T.TubeGeometry(curve,steps||Math.max(12,path.length*2),r,edges,closed)
  return put(p,geo,col,key)
 }
 const ring=(p,col,x,y,z,rx,ry,r,key,n=32)=>{
  const geo=new T.TorusGeometry(1,1,7,n),pos=geo.attributes.position,nrm=geo.attributes.normal
  for(let i=0;i<pos.count;i++){
   temp.fromBufferAttribute(pos,i)
   const nx=nrm.getX(i),ny=nrm.getY(i),nz=nrm.getZ(i)
   pos.setXYZ(i,(temp.x-nx)*rx+r*nx,(temp.y-ny)*ry+r*ny,r*nz)
  }
  return put(p,geo,col,key,x,y,z)
 }
 // Parametric patches accept a colour as the optional 4th component.
 function patch(p,col,key,n,m,point,closed=false,reverse=false){
  const pos=[],uv=[],index=[],rgb=[],geo=new T.BufferGeometry(),w=closed?n:n+1
  for(let j=0;j<=m;j++)for(let i=0;i<w;i++){
   const [x,y,z,c]=point(i/n,j/m,i,j)
   pos.push(x,y,z);uv.push(i/n,j/m)
   if(c!=null){if(c.isColor)c.toArray(rgb,rgb.length);else tint.set(c).toArray(rgb,rgb.length)}
   if(j!==m&&i<n){
    const a=j*w+i,b=j*w+(i+1)%w
    if(reverse)index.push(a,a+w,b,b,a+w,b+w)
    else index.push(a,b,a+w,b,b+w,a+w)
   }
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  if(rgb.length===pos.length)geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  geo.setIndex(index);geo.computeVertexNormals()
  return put(p,geo,col,key)
 }
 const lathe=(p,col,profile,key,n=32)=>patch(p,col,key,n,profile.length-1,(u,v,i,j)=>{
  const [r,z,c]=profile[j];return [r*cos(u*tau),r*sin(u*tau),z,c]
 },true)
 function finish(root){
  const bins=new Map(),frame=new T.Matrix4(),nm=new T.Matrix3()
  root.updateWorldMatrix(true,true)
  const inv=root.matrixWorld.clone().invert()
  root.traverse(o=>{
   if(!o.isMesh||o.userData.tint==null)return
   const mat=o.material
   if(!bins.has(mat))bins.set(mat,{points:0,indices:0,items:[]})
   const bin=bins.get(mat),g=o.geometry
   bin.points+=g.attributes.position.count;bin.indices+=g.index?g.index.count:g.attributes.position.count
   bin.items.push(o)
  })
  for(const [mat,{points,indices,items}] of bins){
   const g=new T.BufferGeometry(),pos=new Float32Array(3*points),nor=new Float32Array(3*points)
   const uv=new Float32Array(2*points),rgb=new Float32Array(3*points)
   const map=points>65535?new Uint32Array(indices):new Uint16Array(indices)
   let offset=0,index=0
   for(const o of items){
    frame.multiplyMatrices(inv,o.matrixWorld);nm.getNormalMatrix(frame)
    const base=o.geometry,{position,normal,uv:tex,color}=base.attributes
    tint.set(o.userData.tint)
    for(let j=0;j<position.count;j++){
     const k=offset+j
     temp.fromBufferAttribute(position,j).applyMatrix4(frame).toArray(pos,k*3)
     temp.fromBufferAttribute(normal,j).applyNormalMatrix(nm).toArray(nor,k*3)
     if(tex){uv[k*2]=tex.getX(j);uv[k*2+1]=tex.getY(j)}
     if(color){rgb[3*k]=color.getX(j);rgb[3*k+1]=color.getY(j);rgb[3*k+2]=color.getZ(j)}
     else tint.toArray(rgb,k*3)
    }
    const ix=base.index
    for(let j=0;j<(ix?ix.count:position.count);j++)map[index++]=offset+(ix?ix.array[j]:j)
    offset+=position.count
    o.removeFromParent();base.dispose()
   }
   for(const [name,arr,k] of [['position',pos,3],['normal',nor,3],['color',rgb,3],['uv',uv,2]])g.setAttribute(name,new T.BufferAttribute(arr,k))
   g.setIndex(new T.BufferAttribute(map,1));g.computeBoundingSphere()
   const mesh=new T.Mesh(g,mat)
   mesh.castShadow=mesh.receiveShadow=!mat.isMeshBasicMaterial&&!mat.transparent
   root.add(mesh)
  }
  function trim(p){
   for(const c of [...p.children])if(c.isGroup){trim(c);if(!c.children.length)c.removeFromParent()}
  }
  trim(root);return root
 }
 function dispose(root,includeMaterials=true){
  root.traverse(o=>o.geometry?.dispose())
  root.removeFromParent()
  if(includeMaterials){for(const mat of materials.values())mat.dispose();materials.clear()}
 }
 return {V,tau,surface,rng,put,group,oval,box,rod,tube,ring,patch,lathe,finish,dispose}
}

