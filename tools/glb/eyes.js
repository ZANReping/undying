// Sample the neutral, uninjured game globes. Split only their UVs at
// the equator. Azimuthal charts avoid a seam through either iris.
function eyeAssets(){
 const T=THREE,a=avatar,r=a.renderer,patient=a.patient
 s.marks=[];s.loose={};s.detail=true;s.outfit='sailor'
 for(const id of ids){delete rig[id];delete growing[id]}
 spine.head=vec(314,56);spine.neck=vec(314,111)
 drawWounds();rebuildRig()
 for(let i=0;i<64;i++)simulate()
 Object.assign(faceState,{blink:0,flinch:0,stress:0,jaw:0,clench:0,biteAge:Infinity,biteForce:0,biteSide:1,hair:0,breath:0,orientation:0})
 gaze.x=gaze.y=reaction.pull=0
 a.render(1650)
 const ref=patient.mesh.geometry
 const pos=ref.attributes.position
 let min=Infinity,ground=-Infinity
 for(let j=0;j<ref.drawRange.count;j++){
  const y=pos.getY(ref.index.getX(j));min=Math.min(y,min);ground=Math.max(y,ground)
 }
 const scale=1.64/(ground-min)
 const w=1536,h=w/2
 const target=new T.WebGLRenderTarget(w,h,{depthBuffer:false})
 const camera=new T.OrthographicCamera(-1,1,1,-1,.1,5)
 function one(part){
  const render=patient.eyes.makeLoose(part),geo=render.geometry,attr=geo.attributes
  part.mesh.updateWorldMatrix(true,false)
  const basis=part.mesh.matrixWorld
  const center=new T.Vector3().setFromMatrixPosition(basis)
  const norm=new T.Matrix3().getNormalMatrix(basis)
  const translation=[(center.x-314)*scale,(center.y+ground)*scale,(center.z+3)*scale]
  const position=[],normal=[],map=[],polar=[],angle=[],faces=[]
  const sewn=new Map(),v=new T.Vector3()
  function add(i,back){
   const key=2*i+back
   if(sewn.has(key))return sewn.get(key)
   const j=position.length/3
   v.fromBufferAttribute(attr.position,i).applyMatrix4(basis)
   v.sub(center).multiplyScalar(scale).toArray(position,j*3)
   v.fromBufferAttribute(attr.normal,i).applyNormalMatrix(norm).toArray(normal,j*3)
   v.fromBufferAttribute(attr.polar,i).toArray(polar,j*3)
   const longitude=attr.uv.getX(i)*2*Math.PI
   const rho=1-Math.abs(2*attr.uv.getY(i)-1)
   map.push(.25+.5*back-.236*rho*Math.cos(longitude),.5-.472*rho*Math.sin(longitude))
   angle.push(longitude)
   sewn.set(key,j)
   return j
  }
  const F=geo.index.array,Z=i=>attr.polar.getZ(i)
  for(let i=0;i<F.length;i+=3){
   const x=F[i],y=F[i+1],z=F[i+2],back=+(Z(x)+Z(y)+Z(z)<0)
   faces.push(add(x,back),add(z,back),add(y,back))
  }
  const uv=new T.BufferGeometry()
  uv.setAttribute('position',new T.Float32BufferAttribute(position,3))
  uv.setAttribute('uv',new T.Float32BufferAttribute(map,2))
  uv.setAttribute('polar',new T.Float32BufferAttribute(polar,3))
  uv.setAttribute('longitude',new T.Float32BufferAttribute(angle,1))
  uv.setIndex(faces)
  const material=new T.ShaderMaterial({
   uniforms:{...render.material.userData.optics,tint:{value:render.material.color}},
   side:T.DoubleSide,depthTest:false,depthWrite:false,extensions:{derivatives:true},
   vertexShader:`attribute vec3 polar;attribute float longitude;
    varying vec3 eyeUV;varying float meridian;
    void main(){
     eyeUV=polar;meridian=longitude;gl_Position=vec4(2.*uv-1.,0.,1.);
    }`,
   fragmentShader:globeShader+`
    uniform vec3 tint;
    void main(){
     float glass=0.;
     vec3 surface=eyeShade(eyeUV,glass);
     gl_FragColor=sRGBTransferOETF(vec4(clamp(tint*surface,0.,1.),1.));
     gl_FragColor.a=mix(.39,.17,clamp(glass,0.,1.));
    }`
  })
  const scene=new T.Scene(),mesh=new T.Mesh(uv,material)
  mesh.frustumCulled=false;scene.add(mesh)
  r.setRenderTarget(target);r.setScissorTest(false);r.setClearColor(0,0)
  r.render(scene,camera)
  const buf=new Uint8Array(w*h*4)
  r.readRenderTargetPixels(target,0,0,w,h,buf);r.setRenderTarget(null)
  const canvas=document.createElement('canvas')
  canvas.width=w;canvas.height=h
  const ctx=canvas.getContext('2d'),data=ctx.createImageData(w,h)
  // The PNG origin and glTF UV origin both correspond to buffer row 0.
  // Carry roughness separately to avoid alpha-premultiplication loss.
  const rough=new Uint8Array(w*h)
  data.data.set(buf)
  for(let i=0;i<rough.length;i++){
   rough[i]=buf[4*i+3];data.data[4*i+3]=rough[i]?255:0
  }
  ctx.putImageData(data,0,0)
  const albedo=canvas.toDataURL().split(',')[1]
  for(let i=0;i<rough.length;i++){
   const k=4*i
   data.data[k]=255;data.data[k+1]=rough[i]
   data.data[k+2]=0;data.data[k+3]=255
  }
  ctx.putImageData(data,0,0)
  const orm=canvas.toDataURL().split(',')[1]
  material.dispose();uv.dispose();render.material.dispose()
  return {key:part.key,side:part.label,translation,position,normal,map,faces,albedo,orm}
 }
 const parts=patient.eyes.parts.map(one)
 target.dispose()
 return parts
}
