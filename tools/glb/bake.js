async function bake(size,blink,outfit='sailor',bite=false){
 const T=THREE, a=avatar, mesh=a.patient.mesh, mat=mesh.material, r=a.renderer
 window.requestAnimationFrame=()=>{}
 grab=null;s.marks=[];s.outfit=outfit;s.pain=0;s.coma=false;s.health=s.mind=100
 for(const id of ids){delete rig[id];delete growing[id]}
 spine.head=vec(314,56);spine.neck=vec(314,111);drawWounds()
 rebuildRig()
 for(let j=0;j<64;j++)simulate()
 Object.assign(faceState,{blink,flinch:0,stress:0,jaw:0,clench:bite?1:0,biteAge:Infinity,biteForce:0,biteSide:1,hair:0,breath:0,orientation:0})
 gaze.x=gaze.y=reaction.pull=0
 a.render(1650)
 const shader={vertexShader:'#include <begin_vertex>',fragmentShader:'#include <map_fragment>\n#include <normal_fragment_maps>',uniforms:{}}
 mat.onBeforeCompile(shader)
 const atlas=new Float32Array(await (await fetch('/map.bin')).arrayBuffer())
 const source=mesh.geometry,g=new T.BufferGeometry()
 if(atlas.length!==2*source.drawRange.count)throw Error('Atlas size mismatch')
 const order=source.index.array.subarray(0,source.drawRange.count)
 for(const [key,attr] of Object.entries(source.attributes)){
  const n=attr.itemSize,arr=new Float32Array(order.length*n)
  for(let i=0;i<order.length;i++)for(let j=0;j<n;j++)arr[i*n+j]=attr.array[order[i]*n+j]
  g.setAttribute(key,new T.BufferAttribute(arr,n))
 }
 g.setAttribute('unwrapped',new T.BufferAttribute(atlas,2))
 const vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`
   attribute vec2 unwrapped;
   varying vec2 vMapUv;
   varying vec3 world;
   void main(){
    world=position*vec3(1.,-1.,1.);
    vMapUv=uv;gl_Position=vec4(unwrapped*2.-1.,0.,1.);
 `).replace('normalMatrix*normal','normal*vec3(1.,-1.,1.)')+'\n}'
 let fragmentShader=shader.fragmentShader.replace('discard;',';').replace('#include <map_fragment>',`
  varying vec2 vMapUv;
  varying vec3 world;
  uniform int outputMode;
  uniform vec3 diffuse;
  uniform sampler2D map,normalMap;
  void main(){
    vec3 N=normalize(scanNormal),vViewPosition=-world;
    vec3 dx=dFdx(world),dy=dFdy(world);
    vec2 ux=dFdx(vMapUv),uy=dFdy(vMapUv);
    vec3 t=cross(dy,N)*ux.x+cross(N,dx)*uy.x;
    vec3 b=cross(dy,N)*ux.y+cross(N,dx)*uy.y;
    float signN=sign(dot(cross(dx,dy),N));
    float scale=signN*inversesqrt(max(.000000001,max(dot(t,t),dot(b,b))));
    vec3 tint=texture2D(normalMap,vMapUv).xyz*2.-1.;
    vec3 normal=normalize(N*tint.z+.42*scale*(t*tint.x-b*tint.y));
    vec4 diffuseColor=vec4(texture2D(map,vMapUv).rgb*diffuse,1.);
 `).replace('#include <normal_fragment_maps>','')+`
    if(outputMode==0){
     gl_FragColor=sRGBTransferOETF(vec4(clamp(diffuseColor.rgb,0.,1.),1.));
     gl_FragColor.a=.2+.8*clamp(wet,0.,1.);
    }else{
     vec3 tangent=normalize(dx-dot(dx,N)*N);
     vec3 bitangent=signN*cross(N,tangent);
     vec3 d=vec3(dot(normal,tangent),dot(normal,bitangent),dot(normal,N));
     gl_FragColor=vec4(.5+.5*normalize(d),1.);
    }
   }
 `
 const mode={value:0}
 const material=new T.ShaderMaterial({vertexShader,fragmentShader,
  uniforms:{...shader.uniforms,outputMode:mode,diffuse:{value:mat.color},map:{value:mat.map},normalMap:{value:mat.normalMap}},
  side:T.DoubleSide,depthTest:false,depthWrite:false,extensions:{derivatives:true}})
 const m=new T.Mesh(g,material);m.frustumCulled=false
 const scene=new T.Scene();scene.add(m)
 const cam=new T.OrthographicCamera(-1,1,1,-1,.1,5)
 const target=new T.WebGLRenderTarget(size,size,{depthBuffer:false})
 const pixels=new Uint8Array(size*size*4)
 const out=document.createElement('canvas');out.width=out.height=size
 const ctx=out.getContext('2d'),picture=ctx.createImageData(size,size)
 window.capture=(pass)=>{
  if(pass!==1){
   mode.value=pass
   r.setRenderTarget(target);r.setScissorTest(false)
   r.setClearColor(0,0);r.render(scene,cam)
   r.readRenderTargetPixels(target,0,0,size,size,pixels)
   r.setRenderTarget(null)
  }
  for(let i=0;i<pixels.length;i+=4){
   if(pass===1){
    const rough=pixels[i+3]>0?Math.round(211-155*(pixels[i+3]-51)/204):0
    picture.data[i]=255;picture.data[i+1]=rough;picture.data[i+2]=0
   }else{
    picture.data[i]=pixels[i];picture.data[i+1]=pixels[i+1];picture.data[i+2]=pixels[i+2]
   }
   picture.data[i+3]=pixels[i+3]>0?255:0
  }
  ctx.putImageData(picture,0,0)
  return out.toDataURL().split(',')[1]
 }
 return [g.attributes.position.count,r.capabilities.maxTextureSize]
}
