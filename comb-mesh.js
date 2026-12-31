// Build an indexed solid for each principal lock, smaller overlaid
// ridges and individual flyaways. Each ring shares one interpolated
// physical frame. No texture sprites and no per-strand draw calls.
function carveLocks(T,paths){
 const V=T.Vector3,faces=[],threads=[],positions=[],normals=[],coat=[],cuts=[],guides=[],rings=[]
 const tau=Math.PI*2,norm=new V(),across=new V(),axis=new V(),point=new V(),temp=new V(),normal=new V(),roll=new V()
 let fineCount=0
 for(const [id,g] of paths.entries()){
  const curve=new T.CatmullRomCurve3(g.points.map(a=>new V(...a)),false,'centripetal')
  const size=curve.getLength(),f=g.seed,w=g.width,b=g.depth
  const count=clamp(Math.ceil(size/(g.curl?6:11)),6,19)
  const pts=curve.getSpacedPoints(count),nodes=[]
  let arc=0
  for(let i=0;i<=count;i++){
   const d=i?pts[i].distanceTo(pts[i-1]):0
   arc+=d
   const u=i/count,mobility=i?footSoft(.018,.46,u)*(.18+.82*u):0
   nodes.push({r:pts[i],p:pts[i].clone(),v:new V(),prior:new V(),n:new V(),force:new V(),d,u,mobility,
    skin:new Float64Array(12),support:-1e3})
  }
  for(let i=0;i<=count;i++)nodes[i].n.subVectors(pts[Math.min(count,i+1)],pts[Math.max(0,i-1)]).normalize()
  const guide={...g,id,nodes,arc,count,from:coat.length/4,to:0,face:faces.length,bounds:new T.Box3()}
  guides.push(guide)
  const steps=clamp(Math.round(size/2.86),19,84)
  // A parallel-transport frame through the actual curve keeps the
  // section from flipping at inflections and through a curled end.
  function ribbon(layer,segments,columns,sign,phase){
   let old=0
   const head=layer===0,braid=layer===3,fine=layer===2
   const seed=Math.sin(f*3.74+phase+g.ordinal*5.6)
   if(fine)fineCount++
   for(let i=0;i<=segments;i++){
    const u=i/segments,along=u*count,j=Math.min(count-1,Math.floor(along))
    const loc=positions.length/3
    rings.push({loc,end:loc+columns,guide,i:j,t:along-j})
    curve.getPointAt(u,point);curve.getTangentAt(u,axis)
    if(i===0){
     const mid=curve.getPointAt(.48,temp)
     norm.set(mid.x*.8,-8,mid.z)
     if(g.zone===0)norm.set(mid.x*.88,-12,44)
     if(g.zone===3&&g.tail)norm.set(mid.x*.24,-8,-43)
     if(g.braid)norm.set(0,0,g.zone===3?-1:1)
    }
    if(g.cap)norm.set(point.x-.45,point.y+7.3,point.z-1.4)
    norm.addScaledVector(axis,-axis.dot(norm))
    if(norm.lengthSq()<.00001)norm.set(.3,.7,1).projectOnPlane(axis)
    norm.normalize()
    const tail=footSoft(g.cut??.54,1,u)
    const belly=Math.pow(Math.sin(Math.PI*(.098+.822*u)),.36)
    let shape=(.63+.37*belly)*(.55+.45*footSoft(0,.118,u))
    if(g.zone===0)shape*=.33+.67*footSoft(0,.205,u)
    if(g.cap)shape*=.081+.919*footSoft(.03,.306,u)
    shape*=Math.max(.003,Math.pow(Math.max(0,1-tail),g.blunt?.32:.57))
    const a=(g.tilt??0)+(.073+.14*u)*Math.sin(4.1*u+f)+(g.twist??.01)*u
    normal.copy(norm).applyAxisAngle(axis,a)
    across.crossVectors(axis,normal).normalize()
    let wide=w*shape,thick=b*shape,shade=1,up=0,shift=0
    if(braid){
     const v=(g.turns||4)*tau*u*sign+phase
     const tie=1-.56*Math.exp(-((u-.821)**2)/.00042)
     const tip=1-footSoft(.78,.876,u)
     shape=(.74+.26*belly)*tie*(.026+.974*(1-footSoft(.88,1,u)))
     wide=w*.62*shape;thick=b*.731*shape
     shift=w*(.68*tip*Math.sin(v)+.381*(1-tip)*Math.sin(phase))*shape
     up=b*.52*Math.cos(2*v+.4)*shape*tip
     shade=1.06+.111*Math.cos(2*v)
    }else if(!head){
     const drift=footSoft(.14,.8,u),sweep=Math.sin(phase+5.9*u)
     const offset=sign*(.54+.22*seed)+.21*sweep
     shift=w*(offset*shape+drift*(.48+.36*seed)*sign*sweep*(fine?1.3:.49))
     up=b*((.67+.17*seed)*shape+.19*Math.sin(phase+Math.PI*u))+
      Math.sin(Math.PI*u)*(.62+.27*seed)*(fine?2:1)
     if(fine){
      wide=(.47+.13*seed)*(.53+shape*.47);thick=0
      shade=1.18+.27*seed
     }else{
      wide*=.184+.09*seed;thick*=.28+.066*seed
      shade=1.03+.17*seed
     }
     if(g.zone===0){shift*=.75;wide*=.72;up*=.72}
     point.addScaledVector(axis,(fine?3.12:1.59)*seed*footSoft(.71,1,u))
    }
    const styleBase=sign*.7+(f+phase)*2.7
    for(let k=0;k<columns;k++){
     const a0=k*tau/columns,x=fine?k-1:Math.sin(a0),z=fine?1:Math.cos(a0)
     // Shallow flutes in the lenticular section catch the same narrow
     // light as the scan. Both silhouette edges meet at the real tip.
     const comb=head?.037*Math.cos(3*a0+f+u*2)+.033*Math.sin(a0*5-u*3+phase):0
     const du=x*wide+shift,dv=(z*(1+comb)+comb)*thick+up
     temp.copy(point).addScaledVector(across,du).addScaledVector(normal,dv)
     if(head&&g.blunt){
      const cut=footSoft(.87,.98,u)
      temp.addScaledVector(axis,cut*(.6*x*seed+.21*Math.sin(7*x+phase)))
     }
     positions.push(temp.x,temp.y,temp.z)
     const slope=clamp((tail-.22)*.47,0,.33)
     roll.copy(normal).multiplyScalar(z).addScaledVector(across,x*thick/Math.max(.001,wide))
      .addScaledVector(axis,slope).normalize()
     normals.push(roll.x,roll.y,roll.z)
     const relief=(.945+.055*z)*(.852+.184*Math.sqrt(Math.max(0,1-x*x)))
     coat.push(fine?x:styleBase+x*Math.min(1,w*.22),u,shade*relief*(.98+.118*f),g.zone)
     cuts.push(id,u)
     if(i){
      const m=(k+1)%columns
      if(!fine||m)(fine?threads:faces).push(old+k,old+m,loc+k,loc+k,old+m,loc+m)
     }
     if(!fine&&k>1&&(i===0||i===segments)){
      if(!i)faces.push(loc,loc+k,loc+k-1)
      else faces.push(loc,loc+k-1,loc+k)
     }
    }
    old=loc
   }
  }
  if(g.braid){
   const n=Math.max(95,steps*2)
   for(let i=0;i<3;i++)ribbon(3,n,12,g.twist,i*tau/3)
  }else{
   ribbon(0,steps,g.thin?10:g.cap?16:24,0,0)
  }
  for(let i=0;i<(g.cap||g.thin?1:g.braid?5:3);i++)ribbon(2,Math.max(13,Math.round(steps*.69)),3,i%2?-1:1,i*4.14+.47)
  guide.to=coat.length/4;guide.size=faces.length-guide.face
 }
 const geometry=new T.BufferGeometry()
 const positions0=Float32Array.from(positions),normals0=Float32Array.from(normals)
 const P=new T.BufferAttribute(positions0.slice(),3).setUsage(T.DynamicDrawUsage)
 const N=new T.BufferAttribute(normals0.slice(),3).setUsage(T.DynamicDrawUsage)
 geometry.setAttribute('position',P);geometry.setAttribute('normal',N)
 geometry.setAttribute('fibre',new T.Float32BufferAttribute(coat,4))
 geometry.setAttribute('trimState',new T.BufferAttribute(new Float32Array(cuts.length),2).setUsage(T.DynamicDrawUsage))
 geometry.setIndex(faces)
 // The translucent edges share the skin buffers, but don't write depth,
 // occlude a tool, or deposit pepper-sized shadow pixels on the fringe.
 const wisps=new T.BufferGeometry()
 for(const [key,value] of Object.entries(geometry.attributes))wisps.setAttribute(key,value)
 wisps.setIndex(threads)
 const ids=Float32Array.from(cuts)
 const affine=new Float64Array(12),a=new V(),b=new V(),q=new T.Quaternion(),rot=new T.Matrix3(),mat=new T.Matrix4()
 const turn=new T.Quaternion(),from=new V()
 // Transport the cross-section from the preceding knot. A strand can
 // turn completely over. Independently rotating each ring from its bind
 // tangent would flip the ribbon when that tangent points backwards.
 function frame(g,j){
  const {nodes,count}=g,o=nodes[j]
  a.subVectors(nodes[Math.min(count,j+1)].p,nodes[Math.max(j-1,0)].p)
  if(a.lengthSq()<1e-5)a.copy(o.n)
  a.normalize()
  if(!j||!g.swing)q.setFromUnitVectors(o.n,a)
  else{
   from.copy(o.n).applyQuaternion(q)
   q.premultiply(turn.setFromUnitVectors(from,a)).normalize()
  }
  return q
 }
 function transport(shield){
  for(const g of guides){
   const nodes=g.nodes
   for(let j=0;j<nodes.length;j++){
    const o=nodes[j],M=o.skin
    mat.makeRotationFromQuaternion(frame(g,j))
    rot.setFromMatrix4(mat)
    b.copy(o.r).applyMatrix3(rot)
    M.set(rot.elements);M[9]=o.p.x-b.x;M[10]=o.p.y-b.y;M[11]=o.p.z-b.z
   }
  }
  const out=P.array,normal=N.array
  for(const g of guides)g.bounds.makeEmpty()
  let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity
  for(const r of rings){
   const {min,max}=r.guide.bounds
   const u=r.guide.nodes[r.i].skin,v=r.guide.nodes[r.i+1].skin,m=affine,t=r.t
   for(let j=0;j<12;j++)m[j]=u[j]+(v[j]-u[j])*t
   for(let k=r.loc*3;k<r.end*3;k+=3){
    const i=positions0[k],j=positions0[k+1],l=positions0[k+2]
    let x=m[0]*i+m[3]*j+m[6]*l+m[9],y=m[1]*i+m[4]*j+m[7]*l+m[10],z=m[2]*i+m[5]*j+m[8]*l+m[11]
    // The guides resolve the bulk of the contact. A wide ribbon
    // can still overhang at its edges. Resolve it before bounds/picks.
    if(shield){
     const e=shield.plate.elements,d=e[1]*x+e[5]*y+e[9]*z+e[13]
     if(d<15){
      const travel=stockHairPush(e[0]*x+e[4]*y+e[8]*z+e[12],d,e[2]*x+e[6]*y+e[10]*z+e[14],shield.lift,1)
      x+=e[1]*travel;y+=e[5]*travel;z+=e[9]*travel
     }
    }
    out[k]=x;out[k+1]=y;out[k+2]=z
    min.x=Math.min(min.x,x);max.x=Math.max(max.x,x);min.y=Math.min(min.y,y);max.y=Math.max(max.y,y);min.z=Math.min(min.z,z);max.z=Math.max(max.z,z)
    const nx=normals0[k],ny=normals0[k+1],nz=normals0[k+2]
    normal[k]=m[0]*nx+m[3]*ny+m[6]*nz
    normal[k+1]=m[1]*nx+m[4]*ny+m[7]*nz
    normal[k+2]=m[2]*nx+m[5]*ny+m[8]*nz
   }
  }
  for(const {bounds:{min,max}} of guides){
   x0=Math.min(x0,min.x);x1=Math.max(x1,max.x);y0=Math.min(y0,min.y);y1=Math.max(y1,max.y);z0=Math.min(z0,min.z);z1=Math.max(z1,max.z)
  }
  const ball=geometry.boundingSphere??=new T.Sphere()
  wisps.boundingSphere=ball
  ball.center.set((x0+x1)*.5,(y0+y1)*.5,(z0+z1)*.5)
  ball.radius=Math.hypot(x1-x0,y1-y0,z1-z0)*.5+.2
  P.needsUpdate=N.needsUpdate=true
 }
 return {geometry,wisps,guides,ids,frame,transport,stats:{main:paths.length,fine:fineCount,vertices:P.count,triangles:(faces.length+threads.length)/3}}
}

function brushedLocks(T,dyes,plane){
 const mat=new T.MeshPhongMaterial({side:T.DoubleSide,shadowSide:T.BackSide,shininess:38,specular:0x08070c})
 mat.onBeforeCompile=h=>{
  Object.assign(h.uniforms,dyes.fibre,{opening:plane})
  const common='varying vec4 lockRow;varying vec2 trimRow;varying float crownRow;\n'
  h.vertexShader=common+'attribute vec4 fibre;attribute vec2 trimState;\n'+h.vertexShader.replace(
   '#include <begin_vertex>','#include <begin_vertex>\n lockRow=fibre;trimRow=trimState;crownRow=position.y/.955+52.;')
  h.fragmentShader=common+'uniform vec3 opening;vec4 effect=vec4(0.),weaveDamage=vec4(0.);float bell(float d){return exp(-d*d);}\n'+
   hairBaseShader+h.fragmentShader.replace('#include <color_fragment>',`
   if((opening.x>0.&&crownRow<opening.x)||trimRow.x>.55)discard;
   float flow=lockRow.x*12.82+.54*sin(6.28*lockRow.y+lockRow.x*3.63);
   float fall=lockRow.y;
   float span=max(.0001,fwidth(flow));
   float root=fibreNoise(flow*.11,span*.11);
   float body=fibreNoise(flow*.481+1.31*root+sin(fall*9.)*.42,span*.481);
   float fine=fibreNoise(flow*2.19+.77*body,span*2.19);
   float micro=fibreNoise(flow*5.8+1.1*fine,span*5.8);
   float k=.134*root+.195*body+.143*fine+.128*micro;
   float l=lockRow.z*(1.+k)*(.86+.14*smoothstep(.0,.26,fall))*(1.-.13*fall);
   vec3 tone=vec3(.568,.445,.567)*l;
   int zone=int(lockRow.w+.5);
   vec4 a=zone==0?dyeRoot[0]:zone==1?dyeRoot[1]:zone==2?dyeRoot[2]:dyeRoot[3];
   vec4 b=zone==0?dyeEnd[0]:zone==1?dyeEnd[1]:zone==2?dyeEnd[2]:dyeEnd[3];
   diffuseColor.rgb=fibreBase(tone,fall,a,b);
   totalEmissiveRadiance+=.056*diffuseColor.rgb;
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.041,.021,.025)*l,trimRow.y);
   vec2 d=vec2(dFdx(flow),dFdy(flow));
   vec3 v=dFdy(vViewPosition)*d.x-dFdx(vViewPosition)*d.y;
   fibreDirection=v*inversesqrt(max(dot(v,v),.00000001));
   fibreSheen=clamp(.83+k,.37,1.38);
   lockWeight=1.-trimRow.y;
   `).replace('#include <lights_phong_pars_fragment>',hairLights)
 }
 return mat
}

// Edge fibres are lit at the parent lock's surface normal. A continuous
// alpha profile stays stable at subpixel widths in the small face monitor.
function lockVeil(T,dyes,plane,depth=false){
 const mat=depth?new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking}):
  new T.MeshPhongMaterial({side:T.DoubleSide,shininess:28,specular:0x15131e,
   transparent:true,depthWrite:false,forceSinglePass:true})
 mat.customProgramCacheKey=()=>depth?'hair-trim':'hair-veil'
 mat.onBeforeCompile=h=>{
  Object.assign(h.uniforms,dyes.fibre,{opening:plane})
  const common='varying vec4 veil;varying vec2 burnt;varying float crown;\n'
  h.vertexShader=common+'attribute vec4 fibre;attribute vec2 trimState;\n'+h.vertexShader.replace(
   '#include <begin_vertex>','#include <begin_vertex>\n veil=fibre;burnt=trimState;crown=position.y/.955+52.;')
  h.fragmentShader=common+'uniform vec3 opening;\n'+(depth?'':fibreDyeGLSL)+h.fragmentShader.replace(
   'void main() {','void main() {\nif((opening.x>0.&&crown<opening.x)||burnt.x>.55)discard;')
  if(!depth)h.fragmentShader=h.fragmentShader.replace('#include <color_fragment>',`
   float x=abs(veil.x),u=veil.y;
   int zone=int(veil.w+.5);
   vec4 a=zone==0?dyeRoot[0]:zone==1?dyeRoot[1]:zone==2?dyeRoot[2]:dyeRoot[3];
   vec4 b=zone==0?dyeEnd[0]:zone==1?dyeEnd[1]:zone==2?dyeEnd[2]:dyeEnd[3];
   float k=.87+.1*(1.-x);
   vec3 tint=fibreBase(vec3(.602,.495,.635)*veil.z*k,u,a,b);
   diffuseColor.rgb=mix(tint,vec3(.041,.021,.025),burnt.y);
   float fade=smoothstep(.04,.23,u)*(1.-smoothstep(.83,1.,u));
   float alpha=(1.-smoothstep(.015,1.,x))*clamp(1.-.38*fwidth(veil.x),.24,1.);
   diffuseColor.a=.55*fade*alpha;
  `).replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal*=faceDirection;')
 }
 return mat
}
