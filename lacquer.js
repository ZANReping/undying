// The scan supplies one non-overlapping material chart per nail bed.
// Keep the two sides and all ten fingers and toes independently addressable.
const nailSides=[1,2,5,6]
const nailFinishes=['原甲','纯色','法式','渐变','珠光','星砂','猫眼']
const nailShapes=['圆润','方圆','杏仁','芭蕾']
const nailColors=['#bd4857','#f19298','#eab195','#f2ddcf','#e2a4cf','#ac89d8','#7156af','#4d749b','#266b68','#9bbbaa','#d3a152','#4b384a','#84263d','#202334','#efeeed']
function cleanLacquer(a={}){
 const num=(x,max,def=0)=>Number.isFinite(x)?clamp(Math.round(x),0,max):def
 return {finish:num(a?.finish,nailFinishes.length-1),shape:num(a?.shape,nailShapes.length-1),
  length:num(a?.length,100,9),color:typeof a?.color==='string'&&/^#[\da-f]{6}$/i.test(a.color)?a.color.toLowerCase():nailColors[0]}
}
function readLacquer(){
 const old=s.lacquer
 s.lacquer={}
 for(const id of nailSides)s.lacquer[id]=cleanLacquer(old?.[id])
 s.nailLoss=[...new Set(Array.isArray(s.nailLoss)?s.nailLoss:[])].filter(k=>Number.isInteger(k)&&k>=0&&k<20)
}
function renewNails(part){
 const id=part==null?null:root(part)
 s.nailLoss=id==null?[]:(s.nailLoss||[]).filter(k=>nailSides[Math.floor(k/5)]!==id)
}
function nailFinish(T){
 const mat=new T.MeshPhongMaterial({color:0xffffff,shininess:71,specular:0x817c85,side:T.DoubleSide})
 const color={value:new T.Color()},finish={value:0}
 mat.onBeforeCompile=shader=>{
  shader.uniforms.lacquer=color;shader.uniforms.coat=finish
  shader.vertexShader='attribute vec3 trim;varying vec3 glaze;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nglaze=trim;')
  shader.fragmentShader='uniform vec3 lacquer;uniform float coat;varying vec3 glaze;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    float x=glaze.x,v=glaze.y,bed=1.-step(-.5,glaze.z);
    float root=1.-smoothstep(.01,.16,v+.15*x*x);
    float tip=smoothstep(.783,.829,v-.079*x*x);
    float margin=.93+.07*(1.-x*x);
    vec3 base=mix(vec3(.793,.464,.467),vec3(.982,.795,.716),tip*.82+root*.43);
    vec3 enamel=lacquer;
    float layer=1.;
    if(coat<.5){enamel=base;layer=.49;}
    else if(coat>1.5&&coat<2.5){
     float line=smoothstep(.662,.684,v+.169*x*x);
     enamel=mix(mix(base,lacquer,.23),vec3(.99,.938,.871),line);
    }else if(coat>2.5&&coat<3.5){
     enamel=mix(mix(base,vec3(.965,.823,.827),.35),lacquer,smoothstep(.03,.97,v+.07*x*x));
    }else if(coat>3.5&&coat<4.5){
     float flare=.5+.5*cos(7.5*x-4.*v);
     enamel=mix(enamel,vec3(.95,.79,1.),.15+.31*flare);
    }else if(coat>4.5&&coat<5.5){
     vec2 g=vec2(x*4.5,v*12.);
     float seed=fract(sin(dot(floor(g),vec2(32.7,70.35)))*913.9);
     vec2 u=abs(fract(g)-.5);
     float light=(1.-smoothstep(.034,.19,dot(u,vec2(.69))))*step(.62,seed);
     light*=1.-smoothstep(.5,1.5,length(fwidth(g)));
     enamel=mix(lacquer,vec3(1.,.855,.564),light*.88+.055);
    }
    float lost=bed;
    diffuseColor.rgb=enamel*margin;
    float moisture=0.,filmLight=0.;
    if(lost>.5){
     // The UV chart follows the deformed pad. Streaks run with its
     // axis and the pooled film gathers in the two lateral grooves.
     float along=clamp(v/.82,0.,1.);
     float seed=-glaze.z*9.173;
     float side=abs(x);
     float ripple=sin(12.*x+seed+1.9*along);
     float grain=sin(47.*x+1.5*ripple+seed+3.6*along);
     float line=sin(119.*x+5.*along+ripple);
     float detail=1.-smoothstep(.024,.093,fwidth(x)+fwidth(along));
     float groove=1.-max(side,abs(2.*along-1.));
     float wet=1.-smoothstep(.04,.22,groove+detail*(.032*ripple+.013*grain));
     float cuticle=1.-smoothstep(.04,.31,along+.062*ripple);
     float film=along-.21+.069*ripple+.013*grain+.074*x*sin(seed);
     float pool=1.-smoothstep(-.016,.026,film);
     vec2 edge=vec2(x+.76*cos(seed),along-.38);
     pool=max(pool,1.-smoothstep(.69,1.1,dot(edge*edge,vec2(15.,51.))+.14*ripple));
     vec2 q=vec2(x-.69*sin(seed),along-.62-.15*cos(seed));
     float bead=1.-smoothstep(.74,1.,dot(q*q,vec2(22.,75.))+.09*grain);
     vec2 glint=q-vec2(-.066,.041);
     float reflected=exp(-dot(glint*glint,vec2(92.,1300.)));
     float band=exp(-1500.*film*film)*(.38+.62*max(0.,ripple));
     filmLight=(.61*reflected+.18*band+.18*exp(-740.*dot(glint,glint)))*detail;
     vec3 tissue=mix(vec3(.31,.015,.032),vec3(.67,.115,.115),
        clamp(.34+.49*along+.093*ripple+detail*(.058*grain+.034*line),0.,1.));
     vec3 fluid=mix(vec3(.46,.006,.015),vec3(.113,.001,.007),clamp(.83*wet+.34*cuticle+.32*pool+.21*bead+.121*ripple,0.,1.));
     moisture=clamp(.36+.42*wet+.37*pool+.46*bead+.1*grain*detail,0.,1.);
     diffuseColor.rgb=mix(tissue,fluid,clamp(.97*wet+.93*pool+.95*bead,0.,1.));
    }
    if(glaze.z>.5)diffuseColor.rgb*=.74;
    `).replace('#include <specularmap_fragment>',`
    #include <specularmap_fragment>
    specularStrength*=mix(layer,.25+.81*moisture,lost);
    `).replace('#include <opaque_fragment>',`
    float sheen=pow(1.-max(0.,dot(normal,normalize(vViewPosition))),2.);
    float streak=x*.74+v*.86-.422+.44*dot(normal,normalize(vec3(.64,.29,1.)));
    float flash=exp(-streak*streak*29.);
    if(lost>.5){
     vec3 light=reflectedLight.directDiffuse+reflectedLight.indirectDiffuse;
     float lit=smoothstep(.005,.34,light.r);
     outgoingLight+=vec3(1.,.78,.72)*(.07*moisture*(.58*sheen+flash)+filmLight)*(.4+.6*lit);
    }
    if(coat>5.5)outgoingLight+=.62*flash*(.42+.58*lacquer)*(1.-lost);
    if(coat>3.5&&coat<4.5)outgoingLight+=.27*sheen*vec3(.88,.95,1.)*(1.-lost);
    #include <opaque_fragment>`)
 }
 return {mat,set(v){color.value.set(v.color);finish.value=v.finish;mat.shininess=[49,92,100,76,107,123,120][v.finish]}}
}
// The geometry has separate top, free edge, and underside strips. Batch
// the five plates of one extremity into one draw, retaining per-plate
// pick IDs. Their attachments use original triangle barycentrics.
function makeLacquer(T,parent,skin,scan,hands,feet,fragments,pool){
 if(!s.lacquer)readLacquer()
 const A=skin.geometry.attributes,P=A.position.array,N=A.normal.array,R=scan.region
 const V=T.Vector3,meta=hands.metadata,field=feet.field
 const across=12,deep=11,lip=4,span=across+1,layers=deep+lip+1,total=span*layers,block=total*2
 const rows=[],batches=[],byVertex=new Int8Array(scan.n).fill(-1)
 const callouts=[['食指','中指','无名指','小指','拇指'],['拇趾','第二趾','第三趾','第四趾','小趾']]
 for(const id of nailSides)for(let f=0;f<5;f++){
  const hand=id<3,key=rows.length
  rows.push({id,f,key,hand,label:(id%2?'右':'左')+callouts[hand?0:1][f]+'甲',faces:[],error:0})
 }
 // Keep the coordinate map clear of the underside UV seam.
 const pg=A.finger.array
 for(let i=hands.start;i<hands.start+hands.count;i++){
  const j=(i-hands.start)*7
  if(meta[j]>=0&&meta[j]<5&&Math.abs(meta[j+5])<2.15)byVertex[i]=(R[i]-1)*5+meta[j]
 }
 for(let i=feet.start;i<feet.end;i++){
  const j=(i-feet.start)*6
  if(field[j+1]>.48&&field[j]>=0&&field[j]<5&&Math.abs(field[j+3])<2.19)
   byVertex[i]=(R[i]-3)*5+Math.round(field[j])
 }
 const tri=scan.tris
 for(let i=0;i<tri.length;i+=3){
  const a=tri[i],key=byVertex[a]
  if(key<0)continue
  const b=tri[i+1],c=tri[i+2]
  if(byVertex[b]!==key||byVertex[c]!==key)continue
  const row=rows[key],d=row.hand?-1:1
  const ax=pg[4*a+1],ay=d*pg[4*a+2],bx=pg[4*b+1]-ax,by=d*pg[4*b+2]-ay,cx=pg[4*c+1]-ax,cy=d*pg[4*c+2]-ay
  const det=bx*cy-cx*by
  if(Math.abs(det)<1e-7||Math.abs(bx)>1.9||Math.abs(cx)>1.9||Math.abs(by)>1.25||Math.abs(cy)>1.25)continue
  row.faces.push({a,b,c,ax,ay,bx,by,cx,cy,det})
 }
 function tap(row,x,y){
  let best=1e9,res
  for(const F of row.faces){
   const {a,b,c,ax,ay,bx,by,cx,cy,det}=F
   const u=((x-ax)*cy-(y-ay)*cx)/det,v=(bx*(y-ay)-by*(x-ax))/det,w=1-u-v
   const err=Math.max(-u,-v,-w,0)
   if(err>=best)continue
   const t=Math.max(0,w)+Math.max(0,u)+Math.max(0,v)
   best=err;res=[a,b,c,Math.max(0,w)/t,Math.max(0,u)/t,Math.max(0,v)/t]
   if(!err)break
  }
  row.error=Math.max(row.error,best)
  return res
 }
 function sample(out,p,buf=P){
  const [a,b,c,t,u,v]=p
  return out.set(buf[3*a]*t+buf[3*b]*u+buf[3*c]*v,
   buf[3*a+1]*t+buf[3*b+1]*u+buf[3*c+1]*v,
   buf[3*a+2]*t+buf[3*b+2]*u+buf[3*c+2]*v)
 }
 const array=()=>new Float32Array(block*5*3)
 const F=new V(),U=new V(),V0=new V(),W=new V(),G=new V(),v1=new V(),v2=new V()
 for(const row of rows){
  const m=row.mid=tap(row,0,0)
  if(!m)throw Error('missing nail chart '+row.key)
  row.back=tap(row,0,-.44);row.front=tap(row,0,.44)
  row.left=tap(row,-.66,0);row.right=tap(row,.66,0)
  row.center=new V();row.axis=new V();row.normal=new V();row.tangent=new V()
  row.samples=[]
  for(let j=0;j<=deep;j++)for(let i=0;i<=across;i++){
   const u=1.90*i/across-.95
   const base=-.948*Math.pow(1-Math.abs(u)**2.36,1/2.36)
   const top=.88*Math.pow(1-Math.abs(u)**(row.hand?2.56:3.36),.36)
   const v=base+(top-base)*j/deep
   row.samples.push(tap(row,u/(1+(row.hand?-.04:.061)*v),v))
  }
  row.faces=null
 }

 // Both faces share a sample, including its unrounded height. Write
 // them together without reading the first Float32 result back.
 function plate(pos,k,p,n,d){
  const back=k+3*total
  pos[k]=p.x;pos[k+1]=p.y;pos[k+2]=p.z
  pos[back]=p.x+n.x*d;pos[back+1]=p.y+n.y*d;pos[back+2]=p.z+n.z*d
 }
 const arched=Array.from({length:deep+1},(_,j)=>Math.sin(j/deep*1.61))
 const pinches=[.29,.076,.76,.45],outlines=[.14,.52,-.072,.47]
 function batch(id){
  const geo=new T.BufferGeometry(),polish=nailFinish(T),mesh=new T.Mesh(geo,polish.mat)
  const pos=array(),trim=array(),records=rows.filter(r=>r.id===id)
  geo.setAttribute('position',new T.BufferAttribute(pos,3).setUsage(T.DynamicDrawUsage))
  geo.setAttribute('trim',new T.BufferAttribute(trim,3).setUsage(T.DynamicDrawUsage))
  const indices=[]
  function quad(a,b,c,d,reverse){
   if(reverse)indices.push(a,d,b,d,c,b)
   else indices.push(a,b,d,d,b,c)
  }
  for(const r of records){
   const base=r.f*block
   for(let j=0;j<layers;j++)for(let i=0;i<span;i++){
    const p=base+j*span+i
    if(i<across&&j<layers-1){
     quad(p,p+1,p+1+span,p+span,false)
     quad(p+total,p+total+1,p+total+1+span,p+total+span,true)
    }
    if(i<across&&(j===0||j===layers-1))quad(p,p+1,p+total+1,p+total,j===0)
    if(j<layers-1&&(i===0||i===across))quad(p,p+span,p+total+span,p+total,i!==0)
   }
  }
  geo.setIndex(indices)
  const per=indices.length/5
  const index=geo.index.array,all=index.slice()
  // Borrow the existing scratch area synchronously. Permanent allocations
  // here would crowd out the garment tables on the largest outfits.
  const tmp=pool?.vector?.plateNormals&&pool.transfer
  const shared=tmp&&pool.vector&&index instanceof Uint16Array&&2*pos.byteLength+index.byteLength<=tmp.byteLength
  let points,normals,faces,blocks
  if(shared){
   geo.setAttribute('normal',new T.BufferAttribute(array(),3).setUsage(T.DynamicDrawUsage))
   points=new Float32Array(tmp.buffer,tmp.byteOffset,pos.length)
   normals=new Float32Array(tmp.buffer,tmp.byteOffset+pos.byteLength,pos.length)
   faces=new Uint16Array(tmp.buffer,tmp.byteOffset+2*pos.byteLength,index.length)
   blocks=records.map(r=>normals.subarray(3*r.f*block,3*(r.f+1)*block))
  }
  mesh.name=id<3?'独立指甲':'独立趾甲';mesh.receiveShadow=true
  mesh.frustumCulled=false;parent.add(mesh)
  mesh.userData.lacquer=true
  mesh.userData.pick=h=>{
   const r=records[Math.floor(h.face.a/block)],p=r.mid
   const pt=sample(new V(),p).applyMatrix4(skin.matrixWorld)
   const q=skin.userData.pick({face:{a:p[0],b:p[1],c:p[2]},point:pt})
   if(!r.lost)q.nail=r.key
   return q
  }
  let last='',mask=-1
  return {id,mesh,records,update(view){
   const design=s.lacquer[id]
   const stamp=design.length+'|'+design.shape+'|'+design.finish+'|'+design.color
   const change=last!==stamp
   if(change){polish.set(design);last=stamp}
   const covered=id>2&&coveredToes(id)&&!view
   const part=rig[id]?.parts.at(-1)
   const gone=covered||!part||part.gone||growing[id]&&growing[id].endY<(id>2?568:301)
   if(gone){mesh.visible=false;mask=-1;return}
   let present=0,changed=0,style=change
   for(const r of records){
    if(rig[id].limits?.[r.f])continue
    const bit=1<<r.f
    present|=bit
    const lost=s.nailLoss?.includes(r.key)??false
    const local=change||mask<0||!(mask&bit)||lost!==r.lost
    r.lost=lost
    const locked=drag?.key===r.key
    if(local)style=true
    sample(F,r.mid)
    U.copy(sample(v1,r.right)).sub(sample(v2,r.left))
    V0.copy(sample(v1,r.front)).sub(sample(v2,r.back))
    if(!local&&!locked&&!r.wasHeld&&F.distanceToSquared(r.center)<1e-8&&U.distanceToSquared(r.tangent)<1e-8&&V0.distanceToSquared(r.axis)<1e-8)continue
    r.wasHeld=locked;changed|=bit
    r.center.copy(F);r.tangent.copy(U);r.axis.copy(V0)
    const width=U.length()/1.32,len=V0.length()/.88
    U.normalize();V0.addScaledVector(U,-V0.dot(U)).normalize()
    W.crossVectors(U,V0).normalize()
    if(W.dot(sample(v1,r.mid,N))<0)W.negate()
    r.normal.copy(W)
    if(local){
     const start=r.f*block
     const sign=sample(v1,r.right).sub(sample(v2,r.left)).cross(V0).dot(W)
     if(r.winding!==Math.sign(sign)){
      r.winding=Math.sign(sign)
      for(let k=r.f*per;k<(r.f+1)*per;k+=3){
       index[k]=all[k];index[k+1]=all[k+(sign<0?2:1)];index[k+2]=all[k+(sign<0?1:2)]
      }
      geo.index.needsUpdate=true
     }
     for(let j=0;j<layers;j++)for(let i=0;i<span;i++){
      const k=3*(start+span*j+i)
      const v=j<=deep?.82*j/deep:.82+.18*(j-deep)/lip
      for(const h of [k,k+3*total]){
       trim[h]=2*i/across-1;trim[h+1]=v;trim[h+2]=lost?-1-r.key:h===k?0:1
      }
     }
    }
    // Normal displacement grows over the crown, leaving the cuticle
    // flush. The free edge continues the bed tangent beyond the pad.
    const l=lost?0:design.length*.01
    const shape=design.shape,ratio=r.hand?1.52:.79
    const length=len*(.094+ratio*l),thickness=Math.min(.156,len*.084)
    const pull=locked?drag.force:0
    const base=r.f*block
    for(let i=0;i<span;i++){
     const u=2*i/across-1,wall=Math.abs(u),taper=1-u*u
     const sinBed=lost?Math.sin(12*u+9.173*(1+r.key)):0
     for(let j=0;j<=deep;j++){
      const a=r.samples[j*span+i],k=3*(base+j*span+i)
      const v=j/deep
      sample(G,a)
      sample(v1,a,N).normalize()
      // Leave a shallow, soft margin on the bed, with no rigid free
      // edge. Keep the centre just outside the receiving skin.
      const fold=lost?1-taper*4*v*(1-v):0
      const h=lost?.022+thickness*(.27*fold*fold+.057*arched[j]*(1+sinBed)):
       .036+thickness*(.32+.58*taper)*arched[j]
      G.addScaledVector(v1,h)
      if(pull)lift(G,pull,v*.88,len)
      plate(pos,k,G,v1,lost?-h-.028:-thickness*.97)
     }
     const anchor=3*(base+deep*span+i)
     const pinch=pinches[shape]*l,extra=length+outlines[shape]*len*wall**2*(.23+.77*l)
     for(let j=1;j<=lip;j++){
      const k=anchor+j*span*3,v=j/lip,curve=v*v
      G.fromArray(pos,anchor)
      if(!lost){
       G.addScaledVector(V0,v*extra)
       G.addScaledVector(U,-width*u*pinch*v*(shape===2?.45+.55*v:1))
       G.addScaledVector(W,(.043*v-.059*curve)*len*l+.13*pinch*width*curve*u*u)
       if(pull)lift(G,pull,.12*v,len)
      }
      plate(pos,k,G,W,lost?-.035:-thickness*(.97-.23*v))
     }
    }
   }
   if(mask!==present){
    changed|=mask<0?31:mask^present
    mask=present
    // Suppress only the plate owned by a missing distal digit. Preserve
    // the other four index offsets for raycasting and partial restores.
    for(const r of records){
     const lo=r.f*per
     if(present&(1<<r.f)){
      if(index[lo]===index[lo+1]){
       for(let k=lo;k<lo+per;k+=3){
        index[k]=all[k];index[k+1]=all[k+(r.winding<0?2:1)];index[k+2]=all[k+(r.winding<0?1:2)]
       }
      }
     }else index.fill(r.f*block,lo,lo+per)
    }
    geo.index.needsUpdate=true
   }
   mesh.visible=!!present
   if(changed){
    geo.attributes.position.needsUpdate=true
    if(shared&&pool.vector){
     const normal=geo.attributes.normal
     points.set(pos);faces.set(index)
     pool.vector.plateNormals(points.byteOffset,normals.byteOffset,faces.byteOffset,per,3*block,changed)
     if(changed===31)normal.array.set(normals)
     else for(let f=0;f<5;f++)if(changed&(1<<f))normal.array.set(blocks[f],3*f*block)
     normal.needsUpdate=true
    }else updateSurfaceNormals(geo)
    geo.computeBoundingSphere()
   }
   if(style)geo.attributes.trim.needsUpdate=true
  }}
 }
 function coveredToes(id){
  const garment=s.footwear?.[id-5]
  if(!garment)return false
  if(garment.sock&&garment.sock!=='none'&&!garment.bands?.some(b=>b.cap&&b.gone))return true
  const shoe=garment.shoe
  return shoe&&shoe!=='none'&&shoe!=='sandals'&&!(shoe==='slippers'&&[0,3].includes(garment.shoeTone||0))
 }
 let drag=null
 function lift(p,force,q,len){
  p.addScaledVector(W,force*len*q*.67)
  p.addScaledVector(drag.axis,force*len*q*.56)
 }
 function find(q,touch){
  if(q.nail!=null)return rows[q.nail]
  const a=q.anchor
  if(!a||q.cap||q.attire||q.hair)return
  const i=a[a[3]>=a[4]&&a[3]>=a[5]?0:a[4]>=a[5]?1:2]
  const row=rows[byVertex[i]]
  if(!row||row.lost||row.id!==q.region||row.id>2&&coveredToes(row.id)||rig[row.id]?.limits?.[row.f])return
  let x=0,y=0
  for(let j=0;j<3;j++){
   x+=a[3+j]*pg[4*a[j]+1];y+=a[3+j]*pg[4*a[j]+2]
  }
  if(Math.hypot(x,y)<(touch?1.29:1.045))return row
 }
 function tension(key,u,axis){
  if(u==null){drag=null;return}
  drag={key,force:u,axis:new V(axis.x,-axis.y,axis.z).normalize()}
 }
 function update(){
  if(!s.lacquer)readLacquer()
  const pose=typeof dialog!=='undefined'&&dialog.open&&el('dressView')?.pose
  const view=pose?.macro==='nails'&&!pose.full
  for(const b of batches)b.update(view)
 }
 for(const id of nailSides)batches.push(batch(id))
 return {rows,batches,find,update,tension,get pulling(){return drag!=null}}
}
