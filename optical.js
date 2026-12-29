// Impacts are directions on the globe, not screen-space decals. Unit
// directions remain stable through tumbling and the fitted/round swap.
const opticalChannels=8
const ocularEffects=['角膜划痕','夹痕','钝性压痕','电弧纹','旋转孔缘','热雾','放射裂纹','锯痕']
function globeTool(q,i=s.selected){
 return !!q?.loose?.part?.eye&&!dragMode&&[0,2,3,4,5,6,7,8,9].includes(i)
}
function globeContact(q,point){
 if(!globeTool(q))return q
 const a=q.loose,v=a.mesh.worldToLocal(point.clone()).normalize().multiplyScalar(a.radius)
 return {...q,globe:a.key,p:0,region:0,x:314+v.x,y:60+v.y,depthZ:v.z,back:false,
  skinZ:v.z,hair:false,fabric:false,eyeLocal:v}
}
function ocularChannels(T){
 return {location:Array.from({length:opticalChannels},()=>new T.Vector4()),
  effect:Array.from({length:opticalChannels},()=>new T.Vector4()),count:0,revision:0}
}
function ocularSamples(T,p,hits){
 const f=p.channels
 f.count=0;f.revision++
 // Allow different tools to overlap. Use the latest hit per tool first,
 // then fill any free slots with additional samples of long incisions.
 const ordered=[],seen=new Set(),others=[]
 for(let k=hits.length-1;k>=0;k--){
  const h=hits[k]
  if(seen.has(h.i))others.push(h)
  else{seen.add(h.i);ordered.push(h)}
 }
 for(const h of ordered.concat(others)){
  if(f.count===opticalChannels)break
  const n=h.normal||new T.Vector3(h.x*.956-p.center.x,(h.y-52)*.955-p.center.y,1)
  if(!h.normal){
   const y=h.y-60.5,x=Math.abs(h.x-.46)-8.4
   n.z=.935*(8.5+Math.sqrt(Math.max(8,22.6*22.6-x*x-y*y)))-p.center.z-.32
   n.normalize()
  }
  const j=f.count++
  f.location[j].set(n.x,n.y,n.z,h.amount)
  f.effect[j].set(h.i,Math.cos(h.angle),Math.sin(h.angle),h.span||1)
 }
}
// UV poles and longitudinal seams are split in SphereGeometry. Keep
// the same all-around lighting after changing the surface or healing.
function eyeNormals(T,g){
 g.computeVertexNormals()
 const {widthSegments:lon,heightSegments:lat}=g.parameters,stride=lon+1
 const normals=g.attributes.normal,n=new T.Vector3(),v=new T.Vector3()
 function weld(a,b,step){
  n.set(0,0,0)
  for(let i=a;i<=b;i+=step)n.add(v.fromBufferAttribute(normals,i))
  n.normalize()
  for(let i=a;i<=b;i+=step)normals.setXYZ(i,n.x,n.y,n.z)
 }
 for(let i=0;i<=lat;i++)weld(i*stride,i*stride+lon,i===0||i===lat?1:lon)
 normals.needsUpdate=true
}
// Only geometry actually owned by a loose or fitted globe is affected.
// Rebuild from immutable positions when damage changes, never accumulate.
function opticalRelief(T,mesh,p,detail){
 const g=mesh.geometry,m=g.userData,f=p.channels,stamp=f.revision+'/'+detail
 if(m.reliefStamp===stamp)return
 m.reliefStamp=stamp
 const pos=g.attributes.position,polar=g.attributes.poleDir
 if(!m.original&&!f.count)return
 if(!m.original){m.original=pos.array.slice();m.normal=g.attributes.normal.array.slice()}
 pos.array.set(m.original)
 if(detail&&f.count){
  const n=new T.Vector3()
  // Project the groove onto exactly the tangent basis used by the
  // material. An incision on the back or side keeps its direction.
  const frame=[]
  for(let j=0;j<f.count;j++){
   const q=f.location[j],a=new T.Vector3(q.x,q.y,q.z)
   const u=(Math.abs(q.y)<.93?new T.Vector3(0,1,0):new T.Vector3(0,0,1)).cross(a).normalize()
   frame.push([u,new T.Vector3().crossVectors(a,u)])
  }
  for(let i=0;i<pos.count;i++){
   n.fromBufferAttribute(polar,i)
   let offset=0
   for(let j=0;j<f.count;j++){
    const centre=f.location[j],hit=f.effect[j],a=centre.w
    const dist=n.x*centre.x+n.y*centre.y+n.z*centre.z
    if(dist<.49||a<=0||hit.x===3)continue
    const r2=2*(1-dist)*p.radius*p.radius
    const r=Math.sqrt(Math.max(0,r2))
    const k=hit.x
    let d=0
    if(k===2)d=-1.02*Math.exp(-r2/14)+.28*Math.exp(-(((r-4)/1.77)**2))
    else if(k===4||k===6)d=-(k===6?1.58:1.22)*Math.exp(-r2/1.48)+.28*Math.exp(-(((r-1.65)/.59)**2))
    else if(k===5)d=-.225*Math.exp(-r2/15)
    else{
     const u=n.dot(frame[j][0])*p.radius,v=n.dot(frame[j][1])*p.radius
     const length=Math.max(1.2,hit.w),along=(u*hit.y+v*hit.z)/length
     const cross=v*hit.y-u*hit.z
     const across=k===1?(Math.abs(cross)-.57)/.31:cross/(k===7?.84:.35)
     d=-(k===7?.76:.36)*Math.exp(-across*across)*(1-footSoft(.38,1.06,Math.abs(along)))
    }
    offset+=d*a
   }
   offset=clamp(offset,-1.6,.39)
   if(offset)pos.setXYZ(i,pos.getX(i)+n.x*offset,pos.getY(i)+n.y*offset,pos.getZ(i)+n.z*offset)
  }
 }
 pos.needsUpdate=true
 if(detail&&f.count)eyeNormals(T,g)
 else{g.attributes.normal.array.set(m.normal);g.attributes.normal.needsUpdate=true}
 g.computeBoundingBox();g.computeBoundingSphere()
}
const opticalShader=`
varying vec3 impactPole;
uniform vec4 hitPole[8],hitStyle[8];
uniform int hitCount;
float softBand(float x,float width){
 float aa=.038+.58*fwidth(x);
 return 1.-smoothstep(width-aa,width+aa,abs(x));
}
vec3 lensResponse(vec3 colour,inout float gloss){
 if(hitCount==0)return colour;
 vec3 n=normalize(impactPole);
 for(int j=0;j<8;j++){
  if(j>=hitCount)break;
  vec4 a=hitPole[j],info=hitStyle[j];
  if(dot(n,a.xyz)<.42)continue;
  vec3 u=normalize(cross(abs(a.y)<.93?vec3(0.,1.,0.):vec3(0.,0.,1.),a.xyz));
  vec3 v=cross(a.xyz,u);
  vec2 delta=9.22*vec2(dot(u,n),dot(v,n));
  vec2 d=vec2(dot(delta,info.yz),dot(delta,vec2(-info.z,info.y)));
  float radius=length(d),theta=atan(d.y,d.x+.00001);
  float r=max(.0001,radius),type=info.x;
  float grain=sin(5.31*d.x+1.88*sin(d.y*4.))*.46+sin(4.73*d.y-d.x*2.17)*.37+.17*sin(9.31*d.x);
  float mask=0.,wet=.32;
  vec3 tone=vec3(.125,.021,.047);
  if(type<.5||type>6.5){
   float saw=step(6.5,type);
   float x=abs(d.x)/max(1.2,info.w);
   float y=d.y+.082*sin(d.x*2.)+saw*.19*grain;
   float line=(.105+.15*a.w+saw*.46)*(1.-smoothstep(.32,1.,x));
   mask=softBand(y,line)*(1.-smoothstep(.83,1.04,x));
   float lip=softBand(abs(y)-line,.113)*(1.-smoothstep(.34,1.,x));
   tone=mix(vec3(.095,.014,.033),vec3(.038,.011,.02),saw);
   colour+=vec3(.39,.24,.17)*lip*a.w;
   wet=.13+.71*lip;
  }else if(type<1.5){
   mask=softBand(abs(d.y)-.57,.31)*(1.-smoothstep(.61,2.43,abs(d.x)));
   tone=vec3(.42,.075,.137);
  }else if(type<2.5){
   float r0=r*(1.+.034*grain);
   mask=(1.-smoothstep(1.35,5.37,r0))*.94;
   tone=mix(vec3(.149,.056,.179),vec3(.43,.042,.086),smoothstep(1.62,4.16,r0));
   mask+=.17*softBand(r0-3.7,.44);wet=.57;
  }else if(type<3.5){
   float arc=sin(theta*5.5+1.93*sin(.79*r)+.32*grain);
   float forks=sin(9.*theta-1.34*r+.5*grain);
   mask=(softBand(arc,.084)+.48*softBand(forks,.063))*(1.-smoothstep(1.4,6.27,r));
   tone=vec3(.92,.72,.51);wet=.19;
   colour=mix(colour,vec3(.59,.51,.64),.31*a.w*(1.-smoothstep(.28,4.9,r)));
  }else if(type<4.5){
   float rr=r*(1.+.08*sin(theta*8.));
   mask=1.-smoothstep(1.38,1.7,rr);
   tone=mix(vec3(.014,.008,.017),vec3(.45,.085,.069),smoothstep(.88,1.43,rr));
   colour+=vec3(.16,.075,.048)*softBand(rr-1.76,.13);
   wet=.12;
  }else if(type<5.5){
   mask=1.-smoothstep(1.07,5.28,r+.18*grain);
   tone=mix(vec3(.66,.63,.53),vec3(.139,.059,.053),smoothstep(.61,.96,a.w)*(.8+.17*grain));
   wet=.025;
  }else{
   float t=r+.12*grain+.16*sin(6.*theta);
   float rays=softBand(sin(theta*4.+.103*grain+.18*r),.088);
   mask=1.-smoothstep(1.36,1.78,t)+rays*(1.-smoothstep(1.37,4.52,t));
   tone=mix(vec3(.018,.009,.026),vec3(.358,.065,.108),smoothstep(.82,1.36,t));
   wet=.11;
  }
  float mixin=clamp(mask*a.w,0.,1.);
  colour=mix(colour,mix(vec3(.14,.17,.23),tone,showDetail),mixin);
  gloss=mix(gloss,wet,mixin);
 }
 return colour;
}
`
