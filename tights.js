// The stocking body is the last knitted layer under the outerwear. Use
// the actual material coordinates of the fitted legs, through every bend,
// cut and change of pose. Only the bridge across the toes needs a shell.
const tightsShader=`
uniform float tightsStyle;
float wale(float phase){
 float span=fwidth(phase);
 return cos(6.2831853*phase)*(1.-smoothstep(.24,.65,span));
}
float knitEdge(float d,float width){
 float aa=max(.04,.57*fwidth(d));
 return 1.-smoothstep(width-aa,width+aa,abs(d));
}
// A reinforced stocking sole and toe. This yarn is shared between
// the welded ankle and the moving fabric across the individual toes.
vec3 tightsYarn(){
 if(tightsStyle<1.5)return vec3(.0331,.0356,.0529);
 if(tightsStyle<2.5)return vec3(.8469,.7231,.5647);
 if(tightsStyle<3.5)return vec3(.0222,.0343,.0976);
 return vec3(.1248,.0252,.0452);
}
vec3 footYarn(vec2 st){
 float yarn=wale(st.x*1.49+.16*cos(8.042*st.y));
 return tightsYarn()*(.91+.042*yarn+.019*wale(st.y*2.46));
}
void layTights(vec3 b,vec4 hand,vec4 chart,
 inout vec3 pigment,inout float fabric,inout float gloss,inout float relief,inout bool cloth){
 if(tightsStyle<.5||b.y<218.5||chart.w>.001)return;
 // Leg, hip, hand and skirt charts overlap in height. Match the
 // knitted panel, not the arm or a fold crossing the same row.
 bool sewn=chart.w<-.001;
 if(sewn?chart.x< -2.5*chart.w:hand.x>=-1.5)return;
 float x=abs(b.x-314.),y=b.y,z=b.z;
 float band=y-226.3-1.7*cos(.062*x)*smoothstep(-11.,8.,z);
 float amount=smoothstep(-.32,.32,band)*(1.-fabric);
 if(amount<=.0001)return;
 // Use an integer repeat count around every course. This joins the
 // back seam exactly when atan wraps by one turn.
 float axis=26.-4.*smoothstep(275.,378.,y)+8.*smoothstep(390.,505.,y);
 float ang=atan(x-axis,z+.0001)*.159154943;
 float leg=smoothstep(272.,307.,y);
 float ankle=smoothstep(497.,533.,y);
 float turn=ang*36.;
 float warp=mix(x*.26,turn,leg);
 float wale1=wale(warp);
 float loops=3.*warp;
 float thread=abs(fract(loops)-.5);
 float yarn=wale(loops+.16*cos(y*6.91))+.68*wale(y*1.16+.86*thread);
 float rib=0.,loft=0.;
 vec3 base=tightsYarn(),tone=base;
 if(tightsStyle<1.5){
  // Heathered stockinette, narrow back seam, alternating two-colour yarn.
  float dart=knitEdge((.5-abs(ang))*96.,.37)*leg;
  rib=.26*wale(2.*warp)+.21*yarn+.44*dart;
  tone+=vec3(.021,.022,.031)*dart;
  loft=.052;
 }else if(tightsStyle<2.5){
  // Paired knit columns separated by a recessed purl channel.
  rib=.71*wale1-.27*wale(2.*warp);
  loft=.119;
 }else if(tightsStyle<3.5){
  // Six closed argyle diamonds per turn, with diagonal overcheck.
  vec2 cell=vec2(ang*6.,(y-311.)/21.5);
  vec2 q=abs(fract(cell)-.5);
  float edge=q.x+q.y-.5;
  float soft=max(.021,.55*fwidth(edge));
  float field=1.-smoothstep(-soft,soft,edge);
  float crossYarn=knitEdge(edge,.019)*(1.-smoothstep(.11,.34,soft));
  float across=step(.5,fract(floor(cell.y)*.5));
  vec3 dye=mix(vec3(.058,.098,.193),vec3(.1274,.1946,.3813),across);
  tone=mix(base,mix(dye,base,field)+crossYarn*vec3(.291,.323,.452),leg);
  rib=.29*wale1+.46*crossYarn*leg;
  loft=.064;
 }else{
  // The two courses exchange which one passes over the other at
  // each half turn. Purl columns keep the cables distinct.
  float u=fract(6.*ang+.5)-.5;
  float wave=(y-286.)*.289;
  float bias=.123*sin(wave);
  float left=knitEdge(u-bias,.078),right=knitEdge(u+bias,.078);
  float over=mix(left,right,smoothstep(-.23,.23,cos(wave)));
  float cable=.56*max(left,right)+.51*over;
  rib=mix(.46*wale1,cable-.46+.22*wale1,leg);
  loft=.18;
 }
 float welt=1.-smoothstep(6.7,7.55,band);
 float line=knitEdge(band-1.,.51)+knitEdge(band-6.5,.34);
 tone=mix(tone,base*(.82+.078*wale(x*.74)),welt);
 tone*=1.+.129*rib+.051*yarn+.027*wale(y*1.69)+.18*line;
 // Keep the fold shadow subtle across the front knee and behind the ankle.
 float gather=exp(-.009801*(y-393.)*(y-393.))*smoothstep(-2.,12.,-z);
 gather+=.48*exp(-.009025*(y-504.)*(y-504.))*smoothstep(1.,9.,z);
 float fold=gather*wale(.234*y+.216*sin(6.2831853*ang));
 tone*=1.+.086*fold;
 tone=mix(tone,footYarn(vec2(x+.23*z,y)),ankle);
 float rise=(loft*rib+.011*yarn+.057*fold)*(1.-ankle)+.082*line+.09*welt;
 relief=mix(relief,rise,amount);
 pigment=mix(pigment,tone,amount);
 gloss=mix(gloss,.054,amount);
 fabric=min(1.,fabric+amount);
 cloth=true;
}
`
function tightsFootMaterial(T,style){
 const mat=new T.MeshPhongMaterial({
  side:T.DoubleSide,shadowSide:T.BackSide,specular:0x11111a,shininess:10
 })
 mat.onBeforeCompile=shader=>{
  shader.uniforms.tightsStyle=style
  shader.vertexShader='attribute vec2 knitLoop;varying vec2 seamCoord;\n'+shader.vertexShader
   .replace('#include <begin_vertex>','#include <begin_vertex>\n seamCoord=knitLoop;')
  shader.fragmentShader=tightsShader+'\nvarying vec2 seamCoord;\n'+shader.fragmentShader
   .replace('#include <map_fragment>',`
    float seam=knitEdge(seamCoord.y-58.5,.54);
    diffuseColor.rgb=footYarn(seamCoord)*(.975+.083*seam);
   `)
 }
 return mat
}
function makeTights(T,parent,patient,sections,surface,footwear){
 const source=patient.geometry.attributes.position.array
 const style={value:0},stats={builds:0,updates:0,cached:0,triangles:0,feet:0}
 const geo=new T.BufferGeometry(),mat=tightsFootMaterial(T,style)
 // Pass through to the original foot for picking and for the outer sock.
 const mesh=new T.Mesh(geo,mat)
 mesh.name='Knitted tights';mesh.visible=false
 mesh.raycast=()=>{};mesh.frustumCulled=false
 mesh.castShadow=mesh.receiveShadow=true
 parent.add(mesh)
 const sides=[]
 const m=sockColumns,col=m+1,stride=3*col
 let pos,norm
 function build(){
  const indices=[],uv=[]
  for(const id of [5,6]){
   const pattern=footwear.pattern(id)
   if(!pattern)continue
   const {lines,refs,w}=pattern
   const start=lines.findIndex(r=>r.d>=34)
   if(start<0)continue
   const rings=lines.length-start,base=uv.length/2,first=indices.length
   const offset=base*3,length=stride*rings+3
   const unique=new Set(refs.subarray(4*m*start))
   const inputs=Uint32Array.from(unique),snapshot=new Float32Array(3*unique.size).fill(NaN)
   let minY=Infinity
   for(const k of inputs)minY=Math.min(minY,pattern.bind[k+1])
   const tip=base+col*rings,sign=side(id)
   function face(a,b,c){
    indices.push(a,sign<0?c:b,sign<0?b:c)
   }
   const height=new Float32Array(rings),relax=new Float64Array(rings)
   for(let j=0;j<rings;j++){
    const d=lines[j+start].d
    // The first course merges into the instep. Reserve clearance for
    // the thinnest outer silk and let the knitted toe round its end.
    relax[j]=.042+.196*footSoft(33,55,d)
    height[j]=footSoft(34,41,d)*(.28+.74*footSoft(44,62,d))
    for(let k=0;k<=m;k++){
     const i=base+j*col+k
     uv.push(46*k/m,d)
     if(k===m)continue
     if(j===rings-1)face(i,i+1,tip)
     else{face(i,i+1,i+col);face(i+1,i+1+col,i+col)}
    }
   }
   uv.push(23,pattern.end+.3)
   sides.push({id,sign,rings,offset,length,first,count:indices.length-first,start,
    minY,refs,w,inputs,snapshot,height,relax,work:new Float32Array(length)})
  }
  pos=new Float32Array(uv.length*1.5)
  norm=new Float32Array(pos.length)
  geo.setAttribute('knitLoop',new T.Float32BufferAttribute(uv,2))
  geo.setAttribute('position',new T.BufferAttribute(pos,3).setUsage(T.DynamicDrawUsage))
  geo.setAttribute('normal',new T.BufferAttribute(norm,3).setUsage(T.DynamicDrawUsage))
  geo.setIndex(indices)
  stats.builds++
 }
 function project(piece){
  const {sign,rings,offset,length,start,refs,w,inputs,snapshot,height,work}=piece
  // A motion of the other limb, a colour change or a camera turn alone
  // cannot invalidate these material points.
  let changed=false
  for(let i=0,k=0;i<inputs.length;i++){
   const p=inputs[i]
   for(let a=p;a<p+3;a++,k++)if(snapshot[k]!==source[a]){
    snapshot[k]=source[a];changed=true
   }
  }
  if(!changed){stats.cached++;return false}
  stats.updates++
  const tip=length-3
  for(let j=0;j<rings;j++){
   for(let k=0;k<m;k++){
    const i=((start+j)*m+k)*4,p=j*stride+3*k
    const a=refs[i],b=refs[i+1],c=refs[i+2],d=refs[i+3]
    for(let h=0;h<3;h++)work[p+h]=source[a+h]*w[i]+source[b+h]*w[i+1]+source[c+h]*w[i+2]+source[d+h]*w[i+3]
   }
   for(let h=j*stride;h<j*stride+3;h++)work[h+3*m]=work[h]
  }
  // Relax neighbouring material courses, but keep the instep and the
  // closed toe fixed to the foot. Reuse the output buffer as scratch.
  for(let pass=0;pass<4;pass++){
   const src=pass%2?pos:work,dst=pass%2?work:pos
   const a=pass%2?offset:0,b=pass%2?0:offset
   for(let j=0;j<rings;j++){
    const mix=piece.relax[j]
    for(let k=0;k<m;k++){
     const q=j*stride+3*k,left=k?-3:3*(m-1)
     for(let l=q;l<q+3;l++){
      const i=a+l
      dst[b+l]=j&&j<rings-1?src[i]+mix*(src[i+stride]+src[i-stride]+.62*(src[i+left]+src[i+3])-3.24*src[i]):src[i]
     }
    }
    for(let h=b+j*stride;h<b+j*stride+3;h++)dst[h+3*m]=dst[h]
   }
  }
  for(let h=0;h<3;h++){
   let sum=0
   for(let k=0;k<m;k++)sum+=work[tip-stride+3*k+h]
   work[tip+h]=sum/m
  }
  let tx=0,ty=0,tz=0
  for(let j=0;j<rings;j++){
   const lift=height[j]
   for(let k=0;k<m;k++){
    const i=j*stride+3*k,q=i+offset
    const left=k?i-3:i+stride-6,right=i+3
    const front=j?i-stride:i,back=j<rings-1?i+stride:tip
    const ax=work[right]-work[left],ay=work[right+1]-work[left+1],az=work[right+2]-work[left+2]
    const bx=work[back]-work[front],by=work[back+1]-work[front+1],bz=work[back+2]-work[front+2]
    const x=ay*bz-az*by,y=az*bx-ax*bz,z=ax*by-ay*bx
    const scale=sign/(Math.sqrt(x*x+y*y+z*z)||1)
    const nx=norm[q]=x*scale,ny=norm[q+1]=y*scale,nz=norm[q+2]=z*scale
    pos[q]=work[i]+nx*lift
    pos[q+1]=work[i+1]+ny*lift
    pos[q+2]=offsetFloorContact(work[i+2],nz*lift)
    if(j===rings-1){tx+=nx;ty+=ny;tz+=nz}
   }
   for(let k=offset+j*stride;k<offset+j*stride+3;k++){
    pos[k+m*3]=pos[k];norm[k+m*3]=norm[k]
   }
  }
  const inv=1/(Math.sqrt(tx*tx+ty*ty+tz*tz)||1)
  const k=offset+tip
  norm[k]=tx*inv;norm[k+1]=ty*inv;norm[k+2]=tz*inv
  pos[k]=work[tip]+.83*norm[k]
  pos[k+1]=work[tip+1]+.83*norm[k+1]
  pos[k+2]=offsetFloorContact(work[tip+2],.83*norm[k+2])
  return true
 }
 function pose(fit){
  style.value=Number.isInteger(s.tights)&&s.tights>=1&&s.tights<=4?s.tights:0
  mesh.visible=false
  stats.feet=stats.triangles=0
  if(!style.value||!footwear)return
  if(!stats.builds)build()
  let begin=0,total=0,changed=false
  for(const piece of sides){
   const {id,first,count}=piece,leg=rig[id]
   // A single raised toe stays on its own welded chart if the fabric
   // no longer has a continuous support. Never bridge two free pieces.
   if(leg.parts.at(-1).gone||leg.limits||leg.cuts.some(q=>q.y>=piece.minY))continue
   if(project(piece))changed=true
   if(!total)begin=first
   total+=count
   stats.feet++
  }
  if(changed)geo.attributes.position.needsUpdate=geo.attributes.normal.needsUpdate=true
  geo.setDrawRange(begin,total)
  mesh.visible=!!total
  stats.triangles=total/3
 }
 function toeFaces(id){
  if(!mesh.visible)return
  const side=sides.find(p=>p.id===id)
  const {start,count}=geo.drawRange
  if(!side||side.first<start||side.first>=start+count)return
  return geo.index.array.subarray(side.first,side.first+side.count)
 }
 return {mesh,pose,stats,style,toeFaces}
}
