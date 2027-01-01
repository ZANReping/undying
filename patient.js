// The source is an unrigged, welded scan. The reduced surface carries the
// UVs, authored normals and a region per vertex. Y measures from the crown.
function* bindPatient(T,parent,skull){
 yield 'mesh'
 const scan=remodelEars(closeScalp(unpackScan()))
 yield 'patterns'
 const pattern=makePatterns(scan)
 const scanned=pattern.base
 const {n,tris,src,region}=scan,indices=Math.max(tris.length,pattern.keep.length+pattern.index.length)
 const capacity=n+sectionSlots
 const pool=makeMeshPool(footBed)
 const pos=pool.take(Float32Array,capacity*3),norm=pool.take(Float32Array,capacity*3),uv=new Float32Array(capacity*2)
 const coverage=new Float32Array(n),join=new Float32Array(n),bind=new Float32Array(capacity*3),rest=new Float32Array(capacity*3),local=new Float32Array(n*3)
 const geo=new T.BufferGeometry(),loader=new T.TextureLoader()
 function texture(key,normal=false){
  const map=typeof wardStream!=='undefined'&&wardStream?wardStream.load(key):loader.load('data:image/'+(key==='face'?'png':'jpeg')+';base64,'+patientAsset[key])
  if(!normal)map.colorSpace=T.SRGBColorSpace
  // Several procedural hand and foot triangles share a single UV. An
  // anisotropic footprint on that zero-area chart produces NaN samples
  // on some drivers. Keep trilinear mip filtering on both paired maps.
  map.flipY=false;map.anisotropy=1
  return map
 }
 const map=texture('color'),detail=texture('normal',true)
 const mat=new T.MeshPhongMaterial({color:0xf5eeee,map,normalMap:detail,normalScale:new T.Vector2(.42,-.42),side:T.DoubleSide,shadowSide:T.BackSide,shininess:23,specular:0x11111a})
 // Patched surfaces and original triangles share vertex normals, marks
 // and the same shader. Interior vertices carry no borrowed texture UVs.
 const mesh=new T.Mesh(geo,mat)
 mesh.name='123.glb';mesh.castShadow=true;mesh.receiveShadow=true;mesh.frustumCulled=false
 parent.add(mesh)
 const marks=typeof impactMap==='undefined'?surface2D(2):impactMap,stamp=new T.CanvasTexture(marks.canvas)
 stamp.flipY=false;stamp.colorSpace=T.SRGBColorSpace;stamp.generateMipmaps=false;stamp.minFilter=T.LinearFilter
 // Project onto the front facial surface in the original scan coordinates.
 // Keep the wound pass last so even a closed eyelid receives the same mark.
 const textile=textileUniforms(T)
 const garmentLayers={value:new T.Vector4(0,0,4,4)}
 const customDress={value:0},lowerDress={value:0},wardPalette={value:0},showDetail={value:1},recoveryTint={value:new T.Vector2()}
 yield 'rig'
 const hands=makeHandSkin(scan,bind,pool,capacity)
 combNormals(scan)
 const locks=makeHairField(scan,capacity)
 const face=makeFeatures(T,scan,texture('face'),stamp,locks.field)
 const dyes=makeDyes(T)
 Object.assign(face.uniforms,dyes.iris)
 const eyes=makeEyes(T,skull,face,showDetail),dentition=makeMouth(T,skull,face)
 const ink=makeInk(T)
 const hairFrame={value:new T.Matrix3()}
 const skinTint={value:new T.Vector4(1,1,1,0)}
 const lipPaint={value:new T.Vector4(0,0,0,0)},lipFinish={value:0},lipDye=new T.Color()
 const lipCurve={value:new T.Vector4()},lipEdge={value:new T.Vector4()}
 let lastSkin='',lastLip=null
 const fireDose={value:new Float32Array(36)},fireActive={value:0},heatedFabric={value:0},neckTrace={value:0}
 const footR={value:new T.Vector4()},footL={value:new T.Vector4()}
 const creaseR={value:new T.Vector4()},creaseL={value:new T.Vector4()}
 const deepR={value:new T.Vector4()},deepL={value:new T.Vector4()}
 const creaseLoad={value:new T.Vector2()}
 function foldShade(id,plane,depth){
  const k=segmentAt(id,392)?.edges[1]?.knee
  if(!k?.loaded)return 0
  const o=k.contact
  plane.value.set(o.xx,o.xy,o.xz,-o.x*o.xx-o.y*o.xy-o.z*o.xz)
  depth.value.set(o.yx,o.yy,o.yz,-o.x*o.yx-o.y*o.yy-o.z*o.yz)
  return footSoft(.85,1.28,k.halfAngle)*footSoft(42,85,k.lastSpan)
 }
 // Mobile GPUs pay for the register footprint of the whole program
 // even when a uniform switch disables most of the fabric functions.
 // Keep just three stable shader keys. Posing, lighting, wounds, tights
 // and changing a dye do not require a new program. Retained pieces
 // supply their own materials and always use the general shader.
 let wardrobeProgram='layers'
 mat.customProgramCacheKey=()=>'patient/'+wardrobeProgram
 mat.onBeforeCompile=(shader,renderer)=>{
  const program=renderer?wardrobeProgram:'layers'
  const scan=program==='scan',basic=program!=='layers'
  const prefix=(scan?'#define NATIVE_SCAN\n':'')+(basic?'#define BASIC_WEAVE\n':'')
  Object.assign(shader.uniforms,{...textile.uniforms,tightsStyle:tights?.style||{value:0},cranialPlane:cranial.plane,customDress,lowerDress,garmentLayers,wardPalette,showDetail,recoveryTint,hairFrame,footR,footL,creaseR,creaseL,deepR,deepL,creaseLoad,...face.uniforms,...dyes.fibre,...dyes.pigment,...ink.uniforms})
  Object.assign(shader.uniforms,{fireDose,fireActive,heatedFabric,neckTrace,skinTint,lipPaint,lipFinish,lipCurve,lipEdge})
  shader.vertexShader=`
   uniform vec3 fireDose[12];
   uniform float fireActive;
   varying float broil;
   uniform vec4 creaseR,creaseL,deepR,deepL;uniform vec2 creaseLoad;
   attribute float repair,fillWeight,feature;
   attribute vec2 hitPage,cinch;varying vec4 page;
   attribute vec4 lesion,trim;varying vec4 effect,weaveDamage;
   attribute vec2 warmth;
   attribute vec4 finger,section;varying vec4 hand,sectionPoint;
   attribute vec3 rest,bindPoint;
   varying float blend,cover,zone,armPage,earShade;
   varying vec3 scanNormal,raw,track;
  `+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   blend=repair;cover=min(1.,fillWeight);zone=feature;page=vec4(hitPage,cinch);hand=finger;sectionPoint=section;
   armPage=hitPage.x>.5&&hitPage.x<2.5?1.:0.;
   // Interpolate exposure across chart boundaries in material space.
   // The directional term follows a turn without camera-space bands.
   broil=0.;
   if(fireActive>.5&&section.w<.5){
    float y=bindPoint.y;
    vec3 flux=mix(fireDose[0],fireDose[1],smoothstep(78.,128.,y));
    flux=mix(flux,fireDose[2],smoothstep(143.,200.,y));
    flux=mix(flux,fireDose[3],smoothstep(204.,253.,y));
    float dx=bindPoint.x-314.;
    if(hitPage.x>.5){
     bool upper=hitPage.x<2.5;
     float handSign=(hitPage.x<1.5||(hitPage.x>2.5&&hitPage.x<3.5))?-1.:1.;
     vec3 run;
     if(upper){
      float elbow=smoothstep(166.,225.,y);
      run=handSign<0.?mix(fireDose[4],fireDose[5],elbow):mix(fireDose[6],fireDose[7],elbow);
     }else{
      float knee=smoothstep(358.,430.,y);
      run=handSign<0.?mix(fireDose[8],fireDose[9],knee):mix(fireDose[10],fireDose[11],knee);
     }
     float w=upper?smoothstep(121.,163.,y):smoothstep(272.,326.,y);
     flux=mix(flux,run,w);
     float shift=upper?mix(44.,73.,smoothstep(125.,266.,y)):mix(24.,31.,smoothstep(337.,542.,y));
     dx-=w*handSign*shift;
    }
    vec2 radial=vec2(dx,hitPage.y);
    float direction=dot(radial,flux.yz)/max(6.,length(radial));
    broil=clamp(flux.x+direction*(1.-smoothstep(.05,.44,flux.x)),0.,1.);
   }
   earShade=max(0.,fillWeight-1.);
   // Opposing surfaces occlude diffuse light only at the actual fold.
   // Share a varying with the ear relief on the disjoint head mesh.
   if(bindPoint.y>299.&&bindPoint.y<481.&&hitPage.x>2.5&&hitPage.x<4.5){
    bool right=hitPage.x<3.5;
    float load=right?creaseLoad.x:creaseLoad.y;
    if(load>.001){
     vec4 axis=right?creaseR:creaseL,back=right?deepR:deepL;
     float gap=abs(dot(vec4(position,1.),axis));
     float depth=dot(vec4(position,1.),back);
     float face=abs(dot(axis.xyz,normal));
     earShade=-load*(1.-smoothstep(.3,9.,gap))*smoothstep(13.,27.,depth)*
         (1.-smoothstep(58.,83.,depth))*(.26+.74*smoothstep(.18,.92,face));
    }
   }
   effect=lesion;weaveDamage=trim;
   // The held nozzle adds heat to existing marks without replacing
   // an incision, stencil id, or its edge. The signed second channel
   // distinguishes hair and fabric at the edge of a hot footprint.
   if(warmth.x>max(0.,effect.w)){
    effect.w=warmth.x;
    if(warmth.y<-.48*warmth.x){
     if(effect.x<=.001||abs(weaveDamage.z-7.)<.1){
      effect.x=smoothstep(0.,.28,warmth.x);
      weaveDamage=vec4(-1.,0.,7.,warmth.x);
     }
    }else if(effect.x<=.001){
     weaveDamage.x=step(.48*warmth.x,warmth.y);
    }
   }
   scanNormal=normalMatrix*normal;raw=rest;track=bindPoint;
  `)
  shader.fragmentShader=prefix+browGLSL+sectionShader+tissueShader+featureShader+knitShader+toeShader+hairShader+(basic?'':blouseShader+bottomShader)+(typeof tightsShader==='string'?tightsShader:'')+`
   varying vec4 hand;varying float blend,cover,armPage,earShade;varying vec4 page;
   varying vec3 scanNormal,raw,track;
   #ifdef NATIVE_SCAN
    const float customDress=0.,lowerDress=0.;
   #else
    uniform float customDress,lowerDress;
   #endif
   uniform vec4 garmentLayers;
   uniform float neckTrace;
   uniform vec4 skinTint;
   uniform float heatedFabric;
   varying float broil;
   uniform vec3 cranialPlane;
   uniform vec2 recoveryTint;
   uniform float openFringe;
   uniform sampler2D stamp,inkMap;
   uniform float hasInk;
   uniform vec4 inkBox;
  `+shader.fragmentShader.replace('#include <map_fragment>',`
   #include <map_fragment>
   if(cranialPlane.x>0.&&track.y<cranialPlane.x)discard;
   if(cranialPlane.y>0.&&abs(track.y-42.8)<1.1){
    float lead=track.x-314.;
    float sweep=smoothstep(-1.,1.,lead*cranialPlane.z-40.6*(1.14-2.38*cranialPlane.y));
    float ribbon=1.-smoothstep(.24,.94,abs(track.y-42.8));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.046,.02,.023),sweep*ribbon);
   }
   float wet=0.,microHeight=0.,stitchHeight=0.;
   // One UV island on the left fringe includes the shadow of a lash
   // baked across its tip. Borrow pigment along that same strand.
   vec2 atlas=vMapUv*2048.;
   bool fringe=raw.z>33.4&&raw.y>56.&&raw.y<65.&&abs(raw.x+9.)<4.6
    &&abs(atlas.x-1974.)<16.&&abs(atlas.y-912.)<18.;
   if(fringe){
    vec3 tip=texture2D(map,vec2(atlas.x,940.+(atlas.y-911.)*.15)/2048.).rgb;
    float strength=(1.-smoothstep(9.,15.9,abs(atlas.x-1974.)))*(1.-smoothstep(12.,17.,abs(atlas.y-912.)));
    diffuseColor.rgb=mix(diffuseColor.rgb,tip*diffuse,strength);
   }
   // The last few pixels of the painted lashes cross a second UV
   // island. Follow the moving lid there without recolouring the locks.
   float wing=0.;
   if(atlas.x<305.&&atlas.y>326.&&atlas.y<411.&&raw.y>59.&&raw.y<67.
     &&abs(raw.x-.46)>19.&&abs(raw.x-.46)<27.&&raw.z>21.&&raw.z<34.){
    float closed=raw.x<.46?lids.x:lids.y;
    wing=smoothstep(.13,.81,closed)*smoothstep(59.3,60.62,raw.y)*(1.-smoothstep(65.3,66.9,raw.y))
      *smoothstep(19.,20.66,abs(raw.x-.46));
   }
   if(blend< -1.5 && sectionPoint.w<.5){
    brushHair(raw,-vViewPosition,diffuseColor.rgb,wet,microHeight);
   }
   vec3 matched=mix(vec3(.60,.492,.53),scanSkin(track.y,abs(track.x-314.),smoothstep(-7.,9.,raw.z)),smoothstep(-.45,.45,blend));
   float browSkin=0.;
   if(raw.y<99.&&blend>1.001){
    // The brow relief, forehead and painted bangs share UV islands.
    // Restore their underlying complexion. Eyelids keep their own atlas.
    float side=abs(raw.x-.46);
    float shadow=clamp(blend-2.,0.,1.);
    float rim=step(57.6,raw.y)*step(17.,side)*step(21.,raw.z)*
      (1.-smoothstep(.023,.074,diffuseColor.g));
    browSkin=smoothstep(17.,23.,raw.z)*smoothstep(1.,5.,side)*(1.-smoothstep(23.4,27.,side))
      *smoothstep(42.,47.,raw.y)*(1.-smoothstep(56.66,58.45,raw.y))*(1.-abs(zone));
    float mask=max(browSkin,cover*(1.-max(rim,abs(zone))));
    float edge=1.-smoothstep(10.,38.,raw.z);
    vec3 tone=mix(vec3(.753,.524,.538),vec3(.697,.464,.463),edge);
    vec3 skin=mix(diffuseColor.rgb,tone,mask);
    diffuseColor.rgb=skin*(1.-vec3(.27,.321,.305)*shadow*max(mask,.32));
   }else diffuseColor.rgb=mix(diffuseColor.rgb,matched,cover);
   if(earShade>.001)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.568,.242,.205),earShade*.96);
   else if(earShade<0.)diffuseColor.rgb*=1.+vec3(.32,.39,.36)*earShade;
   // A triangular tint was painted directly below the centre lock of
   // the original scan. Restore the local complexion before lighting.
   // The moving brows, eyeliner, nose stroke, and real shadows stay lit.
   float noseBlend=0.;
   if(openFringe>.5&&blend> -1.45&&raw.y>47.&&raw.y<74.3&&raw.z>24.&&abs(raw.x-.46)<11.5){
    float sx=abs(raw.x-.46),y=raw.y;
    float taper=smoothstep(60.,72.,y);
    float span=mix(9.35,3.07,taper);
    float bridge=(1.-smoothstep(span*.42,span,sx))*smoothstep(51.,56.,y)*(1.-smoothstep(70.,74.,y));
    float fleck=(1.-smoothstep(8.55,11.,sx))*smoothstep(47.,49.,y)*(1.-smoothstep(52.71,54.5,y));
    float brow=smoothstep(4.1,7.,sx)*(1.-smoothstep(.03,.135,diffuseColor.g))*smoothstep(52.,54.,y);
    noseBlend=max(bridge,fleck)*(1.-max(brow,smoothstep(.03,.6,abs(zone))))*smoothstep(24.,31.,raw.z);
    vec3 pigment=mix(vec3(.746,.518,.535),vec3(.808,.546,.532),smoothstep(54.,71.,y));
    diffuseColor.rgb=mix(diffuseColor.rgb,pigment,noseBlend);
   }
   float browAA=min(.95,.51*fwidth(raw.y)+.12*fwidth(raw.x));
   // Keep the shoulder, sleeve and thigh in one surface. Dynamic
   // material attributes of the rows are interpolated at a cut as well.
   float clothMask=0.;
   float garment=raw.y<218.5?customDress:lowerDress;
   bool hybrid=(customDress<.5)!=(lowerDress<.5);
   // Page columns 1 and 2 continue all the way to the fingertips.
   // hand.w is also used for the nail bed. Classify at the vertex:
   // interpolation from page 0 to 3 across the waist is not a sleeve.
   bool armChart=armPage>.5&&sectionPoint.w<.5;
   bool bridge=hybrid&&!armChart&&track.y>=187.75&&track.y<198.5&&abs(track.x-314.)<38.&&raw.z<32.;
   if(customDress>.5&&raw.y>92. && raw.y<101.){
    float k=smoothstep(92.,97.7,raw.y)*(1.-smoothstep(18.,22.,abs(raw.x)))*step(raw.z,12.);
    diffuseColor.rgb=mix(diffuseColor.rgb,scanSkin(track.y,abs(track.x-314.),smoothstep(-7.,9.,raw.z)),k);
   }
   if(bridge){
    clothMask=1.;
    diffuseColor.rgb=joinedBelt(track,max(customDress,lowerDress),1.-step(.5,lowerDress),wet,stitchHeight);
   #ifndef NATIVE_SCAN
   }else if(sectionPoint.w<-.001){
    // At the bottom of a cropped scan blouse the first fitted rows
    // describe the uncovered waist, before the chosen lower piece begins.
    float kind=garment<.5?4.:garment;
    diffuseColor.rgb=tailored(raw,sectionPoint.xyz/max(.001,-sectionPoint.w),kind,wet,stitchHeight,clothMask);
    if(kind==4.)bareSkin(raw,garmentLayers,${typeof tightsShader==='string'?'tightsStyle':'0.'},diffuseColor.rgb,stitchHeight);
   #endif
   }else if(sectionPoint.x<-.001&&sectionPoint.w<.5){
    // Keep the cravat, skirt and lining dyeable, but exclude the small
    // patches of scanned skin at the armholes and under the collar.
    float collar=113.8+smoothstep(-.73,6.,raw.z)*max(0.,18.1-abs(raw.x)*1.73);
    float skin=smoothstep(.05,.174,diffuseColor.r-diffuseColor.b)*smoothstep(.1,.245,diffuseColor.g);
    clothMask=clamp(-sectionPoint.x,0.,1.)*(1.-cover)*(1.-skin)*(edgeAA(raw.y-collar));
    // The scan contains a folded double-sided bib above the clavicles.
    // Its inherited skin pigment made the bound edge look like a crack.
    if(raw.y>116.8&&raw.y<144.&&abs(raw.x)<17.&&raw.z>13.){
     float w=abs(raw.x);
     float insert=min(min(raw.y-117.5,143.-raw.y),min(15.6-w,raw.z-18.25-.365*(raw.y-118.)+.012*w*w));
     float facing=edgeAA(insert)*smoothstep(.03,.48,skin)*(1.-cover);
     float y=raw.y-118.54-.008*w*w;
     float piping=stripe(y-2.68,.205,.705);
     float rib=jersey(raw.x*1.57)+.54*jersey(raw.y*1.71);
     float hem=seamDash(raw.x,y-.81);
     vec3 cotton=mix(vec3(.708,.738,.813),vec3(.095,.134,.239),piping*.93);
     cotton*=.98+.036*rib-.094*hem-.12*bell(y/.57);
     diffuseColor.rgb=mix(diffuseColor.rgb,cotton,facing);
     stitchHeight+=facing*(.029*rib+.071*hem+.035*piping);
     clothMask=max(clothMask,facing);
    }
   }
   // Soften baked shadow strokes at the clavicles. Keep their
   // relief and moving light from the underlying geometry.
   float clavicleMix=0.;
   if(customDress<.5&&raw.y>99.&&raw.y<121.&&sectionPoint.w<.5&&lockWeight<.001){
    float w=abs(raw.x);
    float exposed=smoothstep(-4.,3.,raw.z)*(1.-smoothstep(15.,18.3,raw.z))*(1.-smoothstep(12.4,16.8,w));
    float blendY=smoothstep(99.,106.5,raw.y)*(1.-smoothstep(115.,120.,raw.y));
    float skinHue=smoothstep(.018,.126,diffuseColor.r-diffuseColor.b);
    clavicleMix=exposed*blendY*(1.-clothMask)*skinHue;
    float fossa=bell((raw.y-112.2+.28*w)*.41)*smoothstep(1.,6.,w);
    vec3 base=scanSkin(track.y,w,1.)-vec3(.033,.047,.053)*(.59+fossa);
    diffuseColor.rgb=mix(diffuseColor.rgb,base,.64*clavicleMix);
   }
   // Blend by shared material height across the original scan and
   // the garment's denser neckline. Their raw Y and UV charts differ.
   if(customDress>.5&&track.y>94.&&track.y<115.&&sectionPoint.w<.5&&lockWeight<.001){
    float w=abs(track.x-314.);
    float neckMix=smoothstep(94.,101.,track.y)*(1.-smoothstep(108.,115.,track.y));
    neckMix*=1.-smoothstep(14.,21.,w);
    vec3 base=scanSkin(track.y,w,smoothstep(-6.,13.,raw.z));
    base-=vec3(.033,.061,.057)*bell((track.y-110.)/8.)*(1.-smoothstep(11.,22.,w));
    diffuseColor.rgb=mix(diffuseColor.rgb,base,neckMix*(1.-clothMask));
   }
   // Samples under the old skirt contain a baked, stationary occlusion
   // band. Replace just those samples. A real shadow from the moving
   // fabric can now reach the thighs in all four outfits.
   float recoverSkin=0.;
   if(sectionPoint.w>-.001 && sectionPoint.w<.5 && hand.x<.0001){
    float front=smoothstep(-8.,11.,raw.z);
    float w=abs(track.x-314.);
    vec3 skin=scanSkin(track.y,w,front);
    if(hand.x < -1.5){
     recoverSkin=1.-smoothstep(350.,368.,track.y);
    }else if(hand.w<-.5){
     recoverSkin=customDress>.5?1.-smoothstep(171.,187.,track.y):.58*smoothstep(124.,137.,track.y)*(1.-smoothstep(155.,180.,track.y));
    }
    diffuseColor.rgb=mix(diffuseColor.rgb,skin,recoverSkin);
   }
   if(hand.x < -1.5 && lowerDress<.5){
    float length=track.y-311.;
    vec3 fabric=vec3(.041,.033,.081)*(.925+.075*sin(raw.x*1.65));
    fabric+=.061*tape(length+1.72,.34);
    clothMask=1.-edgeAA(length);
    diffuseColor.rgb=mix(diffuseColor.rgb,fabric,clothMask);
   }
   // The scanned skirt has separate inner and outer faces. The interior
   // is lit and visible from inside, never drawn through the outer folds.
   if(lowerDress<.5&&hand.x<-.5&&hand.x>-1.5){
    if(!gl_FrontFacing && hand.y<.0001)discard;
    vec3 c=diffuseColor.rgb;
    float stray=smoothstep(-.026,.055,c.r-c.b);
    float repair=max(stray,1.-smoothstep(.031,.145,c.r));
    float panel=smoothstep(261.,281.,raw.y)*(1.-smoothstep(326.,336.,raw.y))*(1.-smoothstep(-20.,-5.,raw.z));
    float sideRepair=smoothstep(.0,.14,hand.y);
    diffuseColor.rgb=mix(c,vec3(.491,.412,.534),max(.89*sideRepair,panel*repair));
   }
   // Material-space panels are shaded bottom first, so a long blouse
   // can overlap the waistband. Use the same mask for dye and wear.
   bool extendedCloth=false;
   #ifndef BASIC_WEAVE
   if(sectionPoint.w<.5&&raw.y>=97.&&track.y<380.&&lockWeight<.001){
    float materialId=sectionPoint.w<-.001?sectionPoint.x/(-sectionPoint.w):hand.x< -1.5?5.:hand.w<-.5?1.:3.;
    float part=bridge?3.:armChart?1.:materialId>4.?5.:3.;
    if(garmentLayers.y>4.5||garmentLayers.w>4.5||garmentLayers.z==9.){
     shadeBottom(raw,track,sectionPoint,part,garmentLayers,diffuseColor.rgb,wet,stitchHeight,clothMask);
    }
    if(garmentLayers.x>4.5||garmentLayers.z>4.5){
     shadeBlouse(raw,track,sectionPoint,part,garmentLayers,diffuseColor.rgb,wet,stitchHeight,clothMask);
    }
    extendedCloth=clothMask>.001&&((part==1.&&garmentLayers.x>4.5)||(garmentLayers.y==12.&&part>2.5));
   }
   #endif
   if(hand.x>.001){
    // A soft, low-gloss bed stays underneath the independent plate.
    vec2 nailPoint=hand.yz*vec2(1.+hand.z*.041,1.);
    float dist=pow(dot(pow(abs(nailPoint),vec2(2.44)),vec2(1.)),1./2.44);
    float nail=1.-smoothstep(.89,1.04,dist);
    float tip=1.-smoothstep(-.848,-.716,hand.z-.123*hand.y*hand.y);
    float heat=clamp(hand.w,0.,1.);
    float socket=bell((dist-1.057)/.124);
    vec3 tissue=mix(vec3(.795,.568,.575),vec3(.565,.266,.289),heat);
    // Cool the sides of the phalanges and the recesses between
    // adjacent metacarpal heads. Preserve the warmer joint colour.
    float web=bell((track.y-284.)/4.2)*smoothstep(.11,.57,heat);
    tissue*=1.-vec3(.145,.213,.226)*web;
    // Free edge and lunula are in nail coordinates. Only direct
    // illumination generates the narrow moving specular highlight.
    float lune=smoothstep(.65,.79,hand.z-.36*hand.y*hand.y);
    vec3 nailTint=mix(vec3(.752,.49,.499),vec3(.91,.735,.702),tip);
    nailTint+=vec3(.062,.082,.087)*lune;
    nailTint*=1.-.075*hand.y*hand.y;
    tissue*=1.-vec3(.095,.167,.177)*socket;
    tissue=mix(tissue,nailTint,nail*.19);
    float occlusion=max(0.,hand.x-1.);
    tissue*=1.-occlusion*vec3(.75,.85,.88);
    diffuseColor.rgb=mix(diffuseColor.rgb,tissue,min(1.,hand.x));
    wet=nail*.085;
   }
   if(hand.x < -1.5 && raw.y>536. && sectionPoint.w<.5){
    footFinish(raw,hand,vMapUv,diffuseColor.rgb,wet,microHeight);
   }
   // Keep the same skin albedo, nail gloss and detail on every limb.
   // Removing a garment only changes the textile mask, never the skin.
   #ifdef BASIC_WEAVE
   if(clothMask>.0&&wardPalette>.5)diffuseColor.rgb=dyedThread(diffuseColor.rgb,clothMask,wardPalette);
   #else
   if(clothMask>.0){
    bool armBand=armChart;
    float beltY=garmentLayers.y==12.?211.5:lowerDress<.5?193.55:218.5;
    bool outer=armBand||track.y<beltY||customDress<.5&&raw.z>32.&&track.y<211.
      ||garmentLayers.x==5.&&track.y<255.8-.0038*raw.x*raw.x-2.3*smoothstep(-3.,12.,raw.z)*bell(raw.x/2.83);
    float selected=outer?wardStyles.x:wardStyles.y;
    float dye=selected>3.5?selected-3.:wardPalette;
    if(selected>.5&&selected<3.5)diffuseColor.rgb=styleThread(diffuseColor.rgb,clothMask,outer,armBand,selected,raw,track,garmentLayers);
    else if(dye>.5)diffuseColor.rgb=dyedThread(diffuseColor.rgb,clothMask,dye);
   }
   #endif
   // The scalp, scanned nape and fitted collar have different raw UV
   // origins. Match their exposed skin in shared bind space instead of
   // inheriting a painted hair shadow at the bottom of the skull.
   float nape=0.;
   if(track.y<117.&&sectionPoint.w<.5&&lockWeight<.001&&blend> -1.45&&track.z<9.){
    float w=abs(track.x-314.);
    float neck=smoothstep(71.,99.,track.y);
    float inner=mix(20.,12.,neck);
    nape=(1.-smoothstep(inner,inner+8.,w))*(1.-smoothstep(-9.,8.,track.z));
    nape*=smoothstep(22.,50.,track.y)*(1.-smoothstep(103.,116.,track.y));
    nape*=(1.-clothMask)*(1.-smoothstep(.0,.06,abs(earShade)))*(1.-abs(zone));
    vec3 base=scanSkin(track.y,w,smoothstep(-7.,9.,track.z));
    diffuseColor.rgb=mix(diffuseColor.rgb,base,nape);
   }
   // Tint in linear albedo space after all scan repairs (including the
   // nape), before brows, sheer fabrics, section faces and surface ink.
   vec3 skinGain=vec3(1.);
   if(skinTint.w>.5&&sectionPoint.w<.5&&lockWeight<.01){
    float exposed=1.-clothMask;
    if(lowerDress<.5&&hand.x<-.5&&hand.x>-1.5)exposed=0.;
    skinGain=mix(vec3(1.),skinTint.rgb,clamp(exposed,0.,1.));
    diffuseColor.rgb*=skinGain;
   }
   // Zone is a blend between two skin charts, not an eye/mouth opening
   // mask. Both sides of the seam need the same gain, exactly once.
   if(abs(zone)>.001||wing>.001){
    vec3 albedo=diffuseColor.rgb/diffuse;
    vec3 colour;
    if(zone>=0.)colour=ocular(raw.xy,albedo,skinGain,wet);
    else colour=oralSurface(raw.xy,albedo,skinGain,wet);
    diffuseColor.rgb=mix(diffuseColor.rgb,colour*diffuse,max(wing,abs(zone)));
    wet*=abs(zone);
   }
   if(blend>1.001&&raw.y>40.&&raw.y<59.25&&raw.z>18.&&abs(raw.x-.46)<26.6)
    diffuseColor.rgb=tintBrow(diffuseColor.rgb,raw,browAA);
   ${typeof tightsShader==='string'?'layTights(track,hand,sectionPoint,diffuseColor.rgb,clothMask,wet,stitchHeight,extendedCloth);':''}
   if(sectionPoint.w>.5){
    diffuseColor.rgb=sectionColour(sectionPoint);wet=.51*showDetail;
   }
   // Separate charts prevent an impact on one free fragment from
   // projecting onto the facing cut or a different overlapping limb.
   vec2 hitUV;
   float tile=floor(page.x+.5);
   if(sectionPoint.w>.5){
    hitUV=vec2(32.,672.)+vec2(mod(tile,24.),floor(tile/24.))*64.+clamp(sectionPoint.xy,-1.,1.)*26.;
   }else{
    float center=tile<.5?314.:tile<1.5?250.:tile<2.5?378.:tile<3.5?288.:340.;
    float dx=clamp(track.x-center,-75.,75.);
    hitUV=vec2(152.*tile+76.+dx+(page.y<0.?760.:0.),clamp(track.y,0.,629.));
   }
   vec4 spot=texture2D(stamp,hitUV/vec2(1536.,896.));
   diffuseColor.rgb=mix(diffuseColor.rgb,spot.rgb,spot.a);
   lockWeight*=1.-spot.a;
   if((showDetail>.5||weaveDamage.z>11.) && ${apertureTest})discard;
   float tension=smoothstep(0.,.21,-weaveDamage.w);
   float tissueWeight=tension;
   // Combine thermal dose before shading. The torch and hearth share
   // albedo, fibres, relief, gloss and the reduced-detail palette.
   vec4 surfaceEffect=effect;
   float woven=weaveDamage.x;
   if(broil>.0001&&sectionPoint.w<.5&&woven>-.48){
    float heat=broil*(1.-lockWeight)*mix(1.,heatedFabric,clothMask);
    if(heat>max(0.,effect.w)){
     surfaceEffect.w=heat;
     if(effect.x<=.001)woven=clothMask;
    }
   }
   if(surfaceEffect.x>.001||abs(surfaceEffect.w)>.002){
    if(weaveDamage.x<-.48){
     tissueWeight=paintLocks(raw,effect,diffuseColor.rgb,wet,microHeight);
    }else{
     tissueWeight=paintTissue(track,surfaceEffect,diffuseColor.rgb,wet,microHeight,garment,woven);
     lockWeight*=1.-tissueWeight;
    }
   }
   // A signed distance in cord radii survives coarse limb triangles.
   // Preserve the two separate contact lines and the raised outer rim.
   if(page.w>.004&&sectionPoint.w<.5){
    float d=abs(page.z/page.w);
    float strand=abs(d-.95);
    float imprint=(1.-smoothstep(.42,1.37,strand));
    float welt=smoothstep(1.37,2.35,d)*(1.-smoothstep(2.35,4.82,d));
    float bite=page.w*(1.-.68*tissueWeight);
    vec3 contact=mix(vec3(.15,.50,.52),vec3(.37),clothMask);
    diffuseColor.rgb*=1.-(contact*imprint+vec3(-.048,.138,.126)*welt*(1.-clothMask))*bite;
    microHeight+=bite*(.12*welt-.21*imprint);
    tissueWeight=max(tissueWeight,bite*(1.-smoothstep(2.5,4.8,d)));
   }
   // The jaw and the front of the neck share rows in the head scan.
   // Apply the same depth gates as the physical loop in bind space.
   if(tile<.5&&sectionPoint.w<.5&&track.y<118.&&neckTrace>.001){
    float skin=(1.-clothMask)*(1.-lockWeight)*(1.-smoothstep(.02,.28,abs(zone)));
    if(track.y>94.&&track.z<16.&&track.z> -26.){
     float tube=(1.-smoothstep(12.,16.,track.z))*smoothstep(-26.,-18.,track.z);
     tube*=1.-smoothstep(13.5,17.,abs(track.x-314.));
     float d=abs(track.y-103.6+.046*track.z);
     float line=1.-smoothstep(1.65,4.15,d);
     float rim=(1.-smoothstep(2.8,8.6,d))*(.77+.15*sin(2.9*track.x+.7*track.z));
     float level=neckTrace*skin*tube;
     diffuseColor.rgb*=1.-level*(vec3(.19,.39,.32)*line+vec3(.029,.32,.21)*rim);
     microHeight+=level*(.06*rim-.175*line);
    }
   }
   if(hasInk>.5){
    vec2 paintUV=hitUV;
    if(lockWeight>.45&&track.y<118.&&tile<.5&&sectionPoint.w<.5)paintUV.y+=896.;
    vec2 cell=paintUV/64.;
    vec4 slot=texture2D(inkMap,(floor(cell)+.5)*inkBox.xy);
    if(slot.a>.5){
     vec2 texel=floor(slot.rg*255.+.5)*inkBox.w+vec2(1.,17.)+fract(cell)*inkBox.z;
     vec4 pigment=texture2D(inkMap,texel*inkBox.xy);
     diffuseColor.rgb=mix(diffuseColor.rgb,pow(pigment.rgb,vec3(2.2)),pigment.a);
     wet=mix(wet,.26,pigment.a);
    }
   }
  `).replace('#include <normal_fragment_maps>',`

   #include <normal_fragment_maps>
   if(abs(zone)>.001)normal=normalize(mix(normal,normalize(scanNormal),abs(zone)));
   // The corner of each painted lash crosses a second UV island
   // with hard, almost vertical normals. Continue the closed orbital
   // tangent across that seam in the current head/light frame.
   if(noseBlend>.001)normal=normalize(mix(normal,normalize(scanNormal),noseBlend));
   if(wing>.002){
    float dx=abs(raw.x-.46)-14.;
    vec2 axis=vec2(sign(raw.x-.46)*clamp(.414+.0213*dx+.00187*dx*dx,.245,.73),.014+.012*dx);
    vec3 hemi=vec3(axis,sqrt(max(.18,1.-dot(axis,axis))));
    vec3 guide=mat3(viewMatrix)*((hairFrame*hemi)*vec3(1.,-1.,1.));
    normal=normalize(mix(normal,guide,wing*(1.-smoothstep(.65,1.,zone))));
   }
   if(fringe||sectionPoint.w>.5)normal=normalize(scanNormal);
   else if(hand.x< -1.5 && raw.y>536.)normal=normalize(mix(normal,normalize(scanNormal),smoothstep(540.,574.,raw.y)));
   else if(hand.x<-.5 && hand.y>0.)normal=normalize(scanNormal);
   else if(bridge||extendedCloth||sectionPoint.w<-.001)normal=normalize(scanNormal);
   else if(hand.x < -1.5 && lowerDress<.5 && track.y<311.)normal=normalize(scanNormal);
   else if(max(max(cover,hand.x),recoverSkin)>.001)normal=normalize(mix(normal,normalize(scanNormal),min(1.,max(max(cover,hand.x),recoverSkin))));
   if(clavicleMix>.001)normal=normalize(mix(normal,normalize(scanNormal),.74*clavicleMix));
   if(nape>.001)normal=normalize(mix(normal,normalize(scanNormal),nape));
   if(customDress>.5&&track.y>93.&&track.y<110.&&sectionPoint.w<.5&&lockWeight<.001){
    float n=smoothstep(93.,100.,track.y)*(1.-smoothstep(15.,21.,abs(track.x-314.)));
    normal=normalize(mix(normal,normalize(scanNormal),n));
   }
   if((bridge||extendedCloth||sectionPoint.w<-.001))microHeight+=(1.-clamp(tissueWeight,0.,1.))*stitchHeight;
   vec2 slope=vec2(dFdx(microHeight),dFdy(microHeight));
   vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);
   if(tissueWeight>.001&&(showDetail>.5||tension>.01||weaveDamage.x<-.48)){
    vec3 g=cross(sx,sy);
    if(dot(g,g)>1e-13){
     vec3 facet=normalize(g);
     float edge=max(tension*.88,clamp(tissueWeight*(.42+abs(effect.y)*.21),0.,.86));
     normal=normalize(mix(normal,facet,edge));
    }
    vec3 a=cross(sy,normal),b=cross(normal,sx);
    float det=dot(sx,a);
    vec3 bump=sign(det)*(a*slope.x+b*slope.y)/max(.0000001,abs(det));
    normal=normalize(normal-tissueWeight*bump/max(1.,length(bump)*1.52));
   }else if((bridge||extendedCloth||sectionPoint.w<-.001)&&abs(stitchHeight)>.00001){
    vec3 a=cross(sy,normal),b=cross(normal,sx);
    float det=dot(sx,a);
    vec3 off=sign(det)*(a*slope.x+b*slope.y)/max(.0000001,abs(det));
    normal=normalize(normal-off/max(1.,length(off)*2.56));
   }else if(lockWeight>.001 || (hand.x < -1.5 && raw.y>536. && sectionPoint.w<.5)){
    float smoothWeight=lockWeight>.001?.84*lockWeight:min(1.,wet*1.64);
    vec3 n=normalize(mix(normal,normalize(scanNormal),smoothWeight));
    vec3 a=cross(sy,n),b=cross(n,sx);
    float det=dot(sx,a);
    vec3 gradient=sign(det)*(a*slope.x+b*slope.y)/max(.0000001,abs(det));
    normal=normalize(n-gradient/max(1.,length(gradient)*2.25));
   }
  `).replace('#include <lights_phong_pars_fragment>',hairLights).replace('#include <lights_phong_fragment>',`
   #include <lights_phong_fragment>
   if(showDetail>.5&&abs(weaveDamage.x)<.46&&effect.x>.01){
    // Warm bounce light from the two opposed walls of a narrow slit.
    float backscatter=smoothstep(.14,1.8,effect.y)*effect.x;
    totalEmissiveRadiance+=diffuseColor.rgb*vec3(.16,.095,.061)*backscatter;
   }
   // Soft bounced light on the side facing away from the strip light.
   // Let contact occlusion and the skin pigment tint this contribution.
   if(hand.x< -1.5&&raw.y>550.&&sectionPoint.w<.5){
    float base=smoothstep(550.,570.,raw.y)*(1.-smoothstep(9.,34.,raw.z));
    totalEmissiveRadiance+=diffuseColor.rgb*vec3(.074,.046,.036)*base*(1.-tissueWeight);
   }
   // Warm reflected light advances along the restored material in
   // body space and vanishes as colour returns. Leave the eye highlight
   // and the individual hair normals entirely under the scene lights.
   if(recoveryTint.y>0.&&abs(zone)<.02&&lockWeight<.02){
    float distanceFromChest=length(vec2((track.x-314.)*.79,track.y-156.));
    float pass=1.-smoothstep(0.,88.,abs(distanceFromChest-recoveryTint.x));
    totalEmissiveRadiance+=diffuseColor.rgb*vec3(.09,.116,.115)*recoveryTint.y*pass;
   }
   float cornea=zone>0.?wet:0.;
   material.specularColor=mix(material.specularColor,vec3(.081,.07,.085),wet)+cornea*vec3(.039,.044,.04);
   material.specularColor*=1.-.8*lockWeight;
   material.specularShininess=mix(material.specularShininess,121.,wet)+91.*cornea;
   // Soft fabric highlights are wide and dim. Preserve the separate
   // enamel, eye and wet overlay responses.
   float cotton=clothMask*(1.-smoothstep(.28,.69,wet))*(1.-clamp(tissueWeight,0.,1.));
   material.specularColor*=1.-.72*cotton;
   material.specularShininess=mix(material.specularShininess,9.,cotton);
  `)
  if(renderer)meltShader(shader,null,true)
 }
 const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)}
 const armX=[[109,46],[128,48],[165,49.6],[201,51.4],[232,57.3],[269,64.8],[294,68],[309,69],[328,70],[346,67]]
 const legX=[[278,24],[330,24],[371,21.3],[410,15.2],[445,18],[490,16],[540,14],[570,14],[596,15]]
 function interp(rows,v){
  for(let j=1;j<rows.length;j++)if(v<rows[j][0]){
   const [a,b]=rows[j-1],[c,d]=rows[j]
   return lerp(b,d,clamp((v-a)/(c-a),0,1))
  }
  return rows.at(-1)[1]
 }
 const armY=[[110,113],[128,128],[202,193],[294,263],[346,309]]
 const legY=[[278,278],[410,392],[540,518],[597,577]]
 const armZ=[[110,-3],[150,-3],[200,-5.5],[267,-2],[295,0],[340,1]]
 const legZ=[[280,-1],[340,0],[410,3],[455,-5],[540,-4],[558,-9],[597,-9]]
 for(let i=0;i<scanned;i++){
  const k=3*i,j=8*i,x=src[j],y=src[j+1],z=src[j+2],id=region[i],arm=id<=2
  if(i>=patientAsset.scanN&&i<patientAsset.n)join[i]=id===3?-1:1
  if(i>=scanRefinement.wallStart&&i<scanRefinement.wallEnd)join[i]=1
  if(id===3&&y>129&&y<182)join[i]=-smooth(32,38,Math.abs(x))*smooth(129,142,y)*smooth(182,174,y)
  uv[2*i]=src[j+3];uv[2*i+1]=src[j+4]
  rest[k]=x;rest[k+1]=y;rest[k+2]=z
  let bx=314+x,by=y+8,depth=z
  if(id===3&&y>130&&y<180&&Math.abs(x)>30){
   const t=smooth(130,144,y)*smooth(180,169,y)*smooth(30,38,Math.abs(x))
   src[j+5]=lerp(src[j+5],Math.sign(x)*.98,t)
   src[j+6]*=1-t;src[j+7]=lerp(src[j+7],z*.041,t)
  }
  if(id===3&&y>221){
   hands.pigment[i*4]=-1
   if(i>=patientAsset.scanN&&i<patientAsset.n&&Math.abs(x)>52)hands.pigment[i*4+1]=1
  }
  if(id>=5)hands.pigment[i*4]=-2
  if((id===1||id===2)&&y<303)hands.pigment[i*4+3]=-1
  if(id===3){
   by=interp([[97,105],[140,139],[220,199],[360,345]],y)
   if(by>157&&by<260){
    const belt=(by-190)/15.4,hip=(by-225)/15.1
    const fit=smooth(157,174,by)*smooth(260,244,by)*smooth(13,33,Math.abs(x))
    const a=Math.exp(-belt*belt),b=Math.exp(-hip*hip)
    bx=314+(rest[k]=x+Math.sign(x)*fit*(.64*b-.93*a))
    const tilt=fit*(.0848*hip*b-.121*belt*a)
    src[j+6]-=Math.sign(x)*tilt*src[j+5]
   }
  }
  if(id===0){
   by=60+(y-52)*.955
   local[k]=x*.956;local[k+2]=z*.935
  }
  if(id!==0&&id!==3){
   const d=side(id)
   by=interp(arm?armY:legY,y)
   const dx=x-d*interp(arm?armX:legX,y),dz=z-interp(arm?armZ:legZ,y)
   // Keep the scan's wrist in its original orientation at rest.
   // The finger frame is unrolled by the same angle in the generator.
   const turn=arm?d*(1.20*smooth(238,307,y)+(i<hands.start?.42*smooth(268,297,y):0)):0
   local[k]=(dx*Math.cos(turn)-dz*Math.sin(turn))*(arm?1:.97)
   local[k+1]=turn
   local[k+2]=(dz*Math.cos(turn)+dx*Math.sin(turn))*(arm?1:.94)
   if(id===1||id===2){
    const w=smooth(126,142,y)*smooth(192,174,y)*smooth(55,45,Math.abs(x))
    join[i]=Math.max(join[i],w)
   }
   // Round the formerly fused inner wall into the neighbouring scan.
   // Taper the correction away before reaching the outside of either leg.
   if(!arm&&y>303&&y<439){
    const t=smooth(303,329,y)*smooth(439,416,y)*smooth(17,6,Math.abs(x))
    join[i]=Math.max(join[i],t)
    const rx=interp([[310,24],[343,22.8],[370,19.9],[395,16],[418,14],[439,15]],y)
    const rz=interp([[310,26],[343,25.6],[370,22],[395,18.6],[418,17.2],[439,17.6]],y)
    // On the left condyle the high points of several adjacent courses
    // exceed the ellipse. Clamping depth alone collapses them onto the
    // same meridian and reverses the next strip. Preserve their order
    // using both local coordinates as the contour turns to the front.
    const fan=id===6?smooth(365,385,by)*smooth(418,402,by)*smooth(.48,.89,dz/rz):0
    const across=dx/rx,front=dz/rz
    const len=Math.max(.01,Math.hypot(across,front))
    const clamped=clamp(front,-.99,.99)
    const nx=lerp(-d*Math.sqrt(1-clamped*clamped),across/len,fan)
    const nz=lerp(clamped,front/len,fan)
    local[k]=lerp(local[k],rx*nx,t)
    src[j+5]=lerp(src[j+5],nx,t);src[j+6]*=1-.93*t;src[j+7]=lerp(src[j+7],nz,t)
   }
   // The scan contains a dark crease painted across an almost straight
   // arm. Soften it before adding the moving elbow shade from the rig.
   if(arm&&y>181&&y<223){
    const q=.63*smooth(181,198,y)*smooth(223,206,y)
    join[i]=Math.max(join[i],q)
   }
   if(arm&&y>133&&y<187){
    const t=smooth(133,148,y)*smooth(187,173,y)*smooth(47,41,Math.abs(x))
    const nz=clamp(dz/12,-.97,.97),nx=-d*Math.sqrt(1-nz*nz)
    local[k]=lerp(local[k],10.6*nx,t)
    src[j+5]=lerp(src[j+5],nx,t);src[j+6]*=1-.8*t;src[j+7]=lerp(src[j+7],nz,t)
   }
   if(arm&&y<166){
    const t=smooth(116,142,y)*smooth(166,155,y)
    const radius=Math.hypot(local[k]/11,local[k+2]/13.4)
    if(radius>.18){
     const ratio=lerp(1,1/radius,t*.87)
     local[k]*=ratio;local[k+2]*=ratio
    }
   }
   if(!arm&&by<432){
    // The scan was fused to a skirt. One lateral condyle is also
    // recessed relative to the other by almost five table units.
    // Balance just that outer contour before blending back to the
    // individual patellae and tendons. Leave both medial seams intact.
    const t=smooth(390,362,by),zt=smooth(382,347,by)
    const [rx,rz,ox,oz]=thighSection(by)
    const u=d*local[k],v=local[k+2]
    const outer=smooth(-15,13.4,u)
    const balance=smooth(348,381,by)*smooth(432,396,by)
    const patella=smooth(368,390,by)*smooth(409,396,by)
    const rim=(d>0?2.79:-1.72)+d*.29*patella
    const corrected=u+balance*lerp(-.37,rim,outer)
    const lateral=corrected/rx,front=v/rz,l=Math.hypot(lateral,front)
    if(l>.24){
     const nx=lateral/l,nz=front/l
     // The lateral belly sits higher. The inner head rounds toward
     // the front of the knee before the patellar tendon takes over.
     const outside=smooth(-.24,.95,nx)
     const medial=smooth(.02,-.82,nx)*smooth(-.27,.58,nz)
     const high=smooth(319,341,by)*smooth(367,341,by)
     const low=smooth(336,366,by)*smooth(388,367,by)
     const ridge=.31*high*outside+.57*low*medial
     local[k]=d*lerp(corrected,(rx+ridge)*nx+ox,t)
     local[k+2]=lerp(v,(rz+ridge)*nz+oz,zt)
     const depthSlope=lerp(.078,.112,smooth(326,360,by))
     const slope=lerp(.079,depthSlope,smooth(298,330,by))
     src[j+5]=lerp(src[j+5],d*nx,t)
     src[j+6]=lerp(src[j+6],-slope,t)
     src[j+7]=lerp(src[j+7],nz,t)
    }
   }
   bx=bindX(id,by)+local[k];depth=local[k+2]
  }
  coverage[i]=Math.abs(join[i])
  if(id===0){
   // Material ownership, including at duplicated UVs, travels with
   // the surface. The bald head cannot acquire highlights of a lock.
   if(locks.field[i]>0){join[i]=-2;coverage[i]=0}
   else{
    const width=Math.abs(x-.46)
    const skull=smooth(92,68,y)*smooth(29,9,z)
    const temple=smooth(19,29,width)*smooth(83,59,y)
    const bridge=smooth(10,4,width)*smooth(68,56,y)*smooth(23,30,z)
    const jaw=width>12&&y>45&&y<83&&Math.abs(z)<16?
     smooth(1.66,.96,((y-62)/15)**2+(z/11.7)**2)*smooth(12,15.8,width):0
    const mix=i>=scan.scalpStart?1:Math.max(smooth(60,51,y),skull,.83*temple,bridge,jaw)
    if(mix>0){join[i]=2;coverage[i]=mix+(i>=scan.pinna.start&&i<scan.pinna.end?scan.pinna.shadow[i-scan.pinna.start]:0)}
   }
  }
  bind[k]=bx;bind[k+1]=by;bind[k+2]=depth
 }
 regularizeKneeRings(tris,region,local,bind,rest,scanned)
 const feet=makeFootSkin(scan,local,hands.pigment,bind,pool)
 const hitPage=new Float32Array(2*capacity)
 geo.setAttribute('cinch',new T.BufferAttribute(new Float32Array(capacity*2),2).setUsage(T.DynamicDrawUsage))
 geo.setAttribute('melt',new T.BufferAttribute(new Uint8Array(capacity),1,true).setUsage(T.DynamicDrawUsage))
 for(const [key,arr,size] of [['hitPage',hitPage,2],['section',new Float32Array(4*capacity),4],['finger',hands.pigment,4],['feature',face.zone,1],['fillWeight',coverage,1],['repair',join,1],['position',pos,3],['normal',norm,3],['uv',uv,2],['rest',rest,3],['bindPoint',bind,3]]){
  const buffer=arr.length<capacity*size?new Float32Array(capacity*size):arr
  if(arr!==buffer)buffer.set(arr)
  const attr=new T.BufferAttribute(buffer,size)
  if(arr===pos||arr===norm||key==='finger')attr.setUsage(T.DynamicDrawUsage)
  geo.setAttribute(key,attr)
 }
 // Welding is by rest position, never by proximity in the current pose.
 // Keep all texture-island copies on the same displaced surface.
 yield 'cloth'
 const tailor=makeTailor(pattern,geo,bind,rest,local,pos,norm,region,pool)
 const seatContact=makePelvicContact(pos,norm,bind,region,scanned,n,rest,pool)
 const blouses=makeBlouses(scan,pattern,geo,bind,rest,local,pos,norm)
 const bottoms=makeBottoms(scan,pattern,geo,bind,rest,local,pos,norm)
 // The x field is free on uncut scan triangles. A negative value
 // denotes the scanned outfit, without another GPU attribute.
 for(let i=0;i<scanned;i++)if(region[i]===3)geo.attributes.section.array[4*i]=-1
 yield 'surface'
 const sections=makeSections(scan,geo,local,bind,pos,norm,locks.field,pattern)
 const fragments=makeFragments(T,geo,sections,hands,feet,n)
 const nails=typeof makeLacquer==='function'?makeLacquer(T,parent,mesh,scan,hands,feet,fragments,pool):null
 sections.fragments=fragments
 sections.windows=makeSectionWindows(T,parent,sections,mesh)
 const throat=makeAirwayRims(T,parent,sections,geo)
 const surfaceIndex=makeSurface(T,mesh,geo,sections,pool)
 const neckSurface=makeNeckSurface(surfaceIndex,pattern,rest,bind,pos,norm,region,locks.field)
 const segmentPose=makeSegmentPose(T,sections,bind,rest,pos,norm,n,surfaceIndex,skinRow,pool)
 const envelope=makeTorsoEnvelope(T,geo,sections,surfaceIndex,pool)
 yield 'interior'
 const organs=makeOrgans(T,parent,sections,pos,envelope)
 const tissue=makeTissue(T,mesh,geo,surfaceIndex,organs,locks,hairFrame)
 const cranial=makeCranial(T,skull,mesh,scan,bind,rest,map,locks.field,dyes)
 yield 'hair'
 const hair=makeTresses(T,parent,scan,locks,rest,bind,pos,norm,map,cranial.plane,pool,dyes,surfaceIndex),flow=hair.offset
 const brows=makeBrowGroom(T,parent,scan,locks,pos,norm,dyes)
 const shadeScalp=makeScalpShade(T,scan,locks,geo,scanned,pool)
 tissue.patch.customDepthMaterial=cranial.depth
 const precision=makePrecision(T,geo,surfaceIndex,hands,feet,locks,face,skull,sections.regionAt)
 const collarSurface={mesh,sections,surfaceIndex,precision,locks,skull}
 const jewels=typeof makeJewelry==='function'?makeJewelry(T,parent,collarSurface):null
 yield 'fitting'
 const footwear=typeof makeFootwear==='function'?makeFootwear(T,parent,scan,feet,bind,local,pos,sections.copies):null
 if(footwear)mesh.userData.cuff=footwear.cuff
 const tights=typeof makeTights==='function'?makeTights(T,parent,mesh,sections,surfaceIndex,footwear):null
 const trims=typeof makeTrims==='function'?makeTrims(T,parent,mesh,sections,surfaceIndex):null
 const fabric=makeFabric(geo,sections,surfaceIndex,pattern)
 const facings=makeFacings(T,parent,mesh,sections,surfaceIndex,pattern)
 function mapProjection(){
  for(let i=0;i<n;i++){
   const k=3*i,id=region[i],x=bind[k],y=bind[k+1]
   const part=id===3&&y>=221?(x<314?5:6):id
   hitPage[i*2]=patchColumn(part)
   hitPage[i*2+1]=(id===0||id===3)?bind[k+2]:local[k+2]
  }
  geo.attributes.hitPage.needsUpdate=true
 }
 const relax=makeTransitions(rest,region.subarray(0,scanned),tris,scan.patches,bind,pool)
 const skirt=makeDrape(rest,bind,region.subarray(0,scanned),tris,pos,norm,src,scan.patches,pool)
 // A fused seam across the legs or between the hand and pleats must not
 // become a long triangle during articulation. Keep the shoulder transition.
 let topology='',revision=-1,heatStamp=0
 let original,fitted,uncut,cutToken=''
 const joins=[]
 function nativeFaces(){
  const out=[],patch=scan.patches
  for(const F of [tris,patch]){
   for(let i=0;i<F.length;i+=3){
    const a=F[i],id=region[a]
    let b=F[i+2],c=F[i+1]
    // The small voids left by the original hands on the skirt have
    // independent fan windings. Orient these against the exterior.
    if(F===patch&&id===3&&Math.abs(rest[3*a])>51&&rest[3*a+1]>300){
     const x=rest[3*b]-rest[3*a],y=rest[3*b+1]-rest[3*a+1],z=rest[3*b+2]-rest[3*a+2]
     const u=rest[3*c]-rest[3*a],v=rest[3*c+1]-rest[3*a+1],w=rest[3*c+2]-rest[3*a+2]
     if((y*w-z*v)*rest[3*a]+(x*v-y*u)*rest[3*a+2]<0){const k=b;b=c;c=k}
    }
    if(F===patch&&(id===1||id===2)&&rest[a*3+1]>300)continue
    out.push(a,b,c)
   }
  }
  return Uint32Array.from(out)
 }
 function connect(full){
  const signature=fragments.signature()
  const key=[hair.visible,s.outfit,s.tights||0,patternTag(dressFit(s.outfit)),signature,simulation.gone,!!neckJoint.mark,trunk.cuts.map(m=>m.y).join("/"),...ids.map(id=>rig[id].cuts.map(m=>m.y).join('/'))].join(',')
  if(key===topology)return
  topology=key
  const clipping=sections.reset(),fit=dressFit(s.outfit),patch=scan.patches
  geo.clearGroups()
  full=fit.native
  // A first distal split uses the same bind coordinates and pattern
  // as the whole mesh. It only appends new rows past the base scan.
  const token=[s.outfit,s.tights||0,patternTag(fit),hair.visible].join('|')
  const preserve=clipping&&uncut&&cutToken===token&&!signature&&!simulation.gone&&
   !fragments.groups.length&&!trunk.cuts.length&&ids.every(id=>rig[id].cuts.every(p=>p.y>140))
  if(!preserve){
   if(!full)tailor.cut(fit)
   bottoms.cut(fit)
   blouses.cut(fit)
   mapProjection()
  }
  if(full||fit.hybrid)original??=nativeFaces()
  const join=fit.hybrid?(joins[+fit.blouse]??=sewWaist(pattern,original,fit,region,rest,bind)):null
  pattern.join=join
  // Keep canonical faces separate from the writable draw buffer.
  // Reuse them on ordinary changes instead of pushing ~650k indices
  // through a temporary JS array and duplicating the lot for picking.
  if(!full&&!join&&!fitted){
   fitted=new Uint32Array(pattern.keep.length+pattern.index.length)
   fitted.set(pattern.keep);fitted.set(pattern.index,pattern.keep.length)
  }
  let F=preserve?uncut:full?original:join?join.index:fitted
  if(!hair.visible&&!preserve)F=hair.withoutLocks(F)
  uncut=!clipping&&!signature&&!simulation.gone?F:null
  cutToken=token
  const direct=clipping&&geo.index&&!signature&&!fragments.groups.length&&!simulation.gone
  let out=direct?sections.stream(F,geo.index.array,token):clipping?[]:F
  if(clipping&&!direct){
   for(let i=0;i<F.length;i+=3){
    const a=F[i],b=F[i+1],c=F[i+2]
    if(!sections.clip(a,b,c,out))out.push(a,b,c)
   }
  }
  if(!direct)sections.finish(out)
  if(signature||fragments.groups.length)out=fragments.build(out,signature)
  if(simulation.gone)wasteFilter(out,sections.regionAt,bind,rest,n,fragments)
  // Pattern and cut changes also rewrite the copied finger attributes.
  // On other frames only the contiguous foot and hand ranges are sent to the GPU.
  geo.attributes.finger.clearUpdateRanges()
  geo.attributes.finger.addUpdateRange(0,(n+sections.stats.used)*4)
  // A second edit before the renderer consumes the first one must
  // include both. Non-partition changes may rewrite the base chart.
  for(const name of ['rest','uv','repair','fillWeight','bindPoint','section','hitPage']){
   const attr=geo.attributes[name]
   const start=preserve&&sections.stats.used&&!attr.updateRanges.length?n:0
   attr.clearUpdateRanges()
   attr.addUpdateRange(start*attr.itemSize,(n+sections.stats.used-start)*attr.itemSize)
  }
  if(!geo.index)geo.setIndex(new T.BufferAttribute(new Uint32Array(indices+patch.length+sectionSlots*7),1))
  if(!direct)geo.index.array.set(out)
  geo.index.clearUpdateRanges()
  if(out.length)geo.index.addUpdateRange(0,out.length)
  geo.index.needsUpdate=true;geo.setDrawRange(0,out.length)
  surfaceIndex.build(clipping||signature?null:F,direct&&preserve)
  if(direct&&preserve)neckSurface.partition()
 }
 function pick(h,anchor){
  const {a,b,c}=h.face
  const p=mesh.worldToLocal(h.point.clone()),v=new T.Vector3()
  const vert=i=>new T.Vector3().fromArray(pos,i*3)
  T.Triangle.getBarycoord(p,vert(a),vert(b),vert(c),v)
  const i=v.x>=v.y&&v.x>=v.z?a:v.y>=v.z?b:c,id=sections.regionAt[i]
  const sample=k=>v.x*bind[a*3+k]+v.y*bind[b*3+k]+v.z*bind[c*3+k]
  const x=sample(0),y=sample(1)
  anchor.push(a,b,c,v.x,v.y,v.z,surfaceIndex.version,sample(2),id)
  const back=hitPage[2*a+1]*v.x+hitPage[2*b+1]*v.y+hitPage[2*c+1]*v.z<0
  const map=geo.attributes.section.array
  if(fragments.raised.has(i)){
   const c=rig[id].parts[1],edge=c.edges[0]
   return {x,y:edge.a.by+.01,c,edge,n:edge.a,k:0,p:id,rootFace:true,back}
  }
  const localFace=fragments.capOwner.has(i)
  if(!id){
   const skinZ=sample(2)
   const lower=neckJoint.mark&&y>=neckLine&&skinZ>-26
   const n=lower?spine.neck:spine.head
   if(!localFace&&map[4*i+3]>.5){
    const param=q=>v.x*map[4*a+q]+v.y*map[4*b+q]+v.z*map[4*c+q]
    return {x,y,p:0,n,c:spine,cap:{u:param(0),v:param(1),free:!!lower,y:neckLine}}
   }
   return {x,y,skinZ,p:lower?3:0,n,c:spine,back}
  }
  if(id===3&&trunk.cuts.length){
   let cap
   if(!localFace&&map[4*i+3]>.5){
    const param=k=>v.x*map[4*a+k]+v.y*map[4*b+k]+v.z*map[4*c+k]
    const tile=hitPage[2*i],plane=trunk.cuts[Math.floor((tile-82)/2)]
    cap={u:param(0),v:param(1),free:tile%2===1,torso:true,y:plane.y}
   }
   const part=trunkPart(y,cap)
   if(cap||part)return {x,y,p:y<174?3:4,n:part||trunk.upper,c:spine,back:!cap&&back,cap}
  }
  // Keep the central pelvic chart on the carrier through the hip
  // crease. The outboard skirt and actual femur charts stay on legs.
  if(id===3&&(y<255||y<278&&Math.abs(x-314)<34))return {x,y,p:y<174?3:4,n:trunk.upper,c:spine,back}
  const limb=id===3?(x<314?5:6):id,r=rig[limb]
  let cap
  if(!localFace&&map[4*i+3]>.5){
   const param=q=>v.x*map[4*a+q]+v.y*map[4*b+q]+v.z*map[4*c+q]
   const tile=hitPage[2*i],free=tile%2===1
   const plane=r.cuts[tile>=88?10:Math.floor((tile%20)/2)]
   if(plane)cap={u:param(0),v:param(1),free,y:plane.y}
  }
  const chain=segmentAt(limb,y,cap)
  const edge=chain.edges.find(e=>y<=e.b.by)||chain.edges.at(-1)
  const k=clamp((y-edge.a.by)/(edge.b.by-edge.a.by),0,1)
  return {x,y,back:!cap&&back,cap,c:chain,edge,k,n:k<.5&&edge.a.invMass?edge.a:edge.b,p:limb<3?(y>265?limb+8:limb):(y>524?limb+2:limb)}
 }
 mesh.userData.pick=h=>{
  const anchor=[],q=pick(h,anchor)
  const sample=(array,n,k)=>anchor[3]*array[n*anchor[0]+k]+anchor[4]*array[n*anchor[1]+k]+anchor[5]*array[n*anchor[2]+k]
  const shift=sample(geo.attributes.section.array,4,1)
  const fabric=!q.cap&&anchor[8]!==0&&panelEdges(sample(rest,3,0),sample(rest,3,1),sample(rest,3,2),anchor[8],s.outfit,shift,q.y)>=0
  const hair=q.p===0&&!q.cap&&locks.weight(...anchor.slice(0,5))>0
  return {...q,anchor,tile:q.cap?Math.round(sample(hitPage,2,0)):null,fabric,hair,depthZ:anchor[7],region:anchor[8]}
 }
 // Smoothly transport cross sections through joints. Interpolating the
 // angles before reconstructing an orthogonal basis preserves their volume.
 const rows=Array.from({length:14},()=>[])
 // Support probes can request a fraction of the table between two
 // rendered poses. A partial write invalidates the previous full result.
 // The inputs include pressure samples, twist and the true endpoint Z.
 const rowStates=new WeakMap()
 // Keep all cross sections on the same numeric layout, including rows
 // outside a joint fillet. Incrementally adding these fields to {} can
 // move hot rows into dictionary storage on mobile JavaScript engines.
 function skinRow(){
  return {link:null,joint:null,previous:null,k:0,u:0,taper:0,proximal:0,distal:0,running:0,terminal:0,
   step:0,armPose:0,blend:0,fillet:0,prox:0,dist:0,w:0,x:0,y:0,z:0,yaw:0,pitch:0,c:0,s:0,cp:0,sp:0,twist:0,
   ct:0,st:0,angle:NaN,vol:0,left:0,right:0,squeeze:0,sag:0,foot:null,arch:null}
 }
 function cachedRows(c,from,through,softness){
  const part=through!==580||from!==0
  if(part||c.free||c.after||articulated(limbBase(c.id))||grab?.c===c){
   const state=rowStates.get(c)
   if(state)state.valid=false
   return false
  }
  let state=rowStates.get(c)
  if(!state){
   state={valid:false,values:[]}
   rowStates.set(c,state)
  }
  let same=state.valid,i=0
  const values=state.values
  const check=x=>{if(x!==values[i]){values[i]=x;same=false}i++}
  check(softness);check(c.roll);check(c.twistLag)
  for(const n of c.nodes){check(n.x);check(n.y);check(nodeHeight(c.id,n))}
  for(const e of c.edges){
   check(e.soft);check(e.roll);check(e.foot)
   const a=e.pad.left.d,b=e.pad.right.d
   for(let j=0;j<a.length;j++){check(a[j]);check(b[j])}
  }
  state.valid=true
  return same
 }
 // Head, garment and torso probes often request overlapping intervals
 // of the same arm in a single pass. Use an exact pose identity, scoped
 // to this chain and solver step. Per-row tags also cover sparse calls.
 // Grip/pressure are fixed for r.step. Fingers are sampled separately.
 const armStates=new WeakMap()
 let armRevision=0
 function armState(c,tick){
  let state=armStates.get(c)
  const edges=c.edges,end=edges[edges.length-1]
  if(!state){
   state={values:new Float64Array(5*edges.length)}
   armStates.set(c,state)
  }
  let same=state.tick===tick&&Object.is(state.roll,c.roll)&&Object.is(state.hand,end.roll)&&
   Object.is(state.lag,c.twistLag)&&state.weight===c.mountWeight
  const v=state.values
  for(let i=0,j=0;i<edges.length;i++,j+=5){
   const e=edges[i],{a,b}=e,m=c.mountWeight?e.mount:0
   if(!Object.is(v[j],a.x)||!Object.is(v[j+1],a.y)||!Object.is(v[j+2],b.x)||!Object.is(v[j+3],b.y)||
      !Object.is(v[j+4],m)||!Object.is(e.skinA,nodeHeight(c.id,a))||!Object.is(e.skinB,nodeHeight(c.id,b))){
    same=false
    v[j]=a.x;v[j+1]=a.y;v[j+2]=b.x;v[j+3]=b.y;v[j+4]=m
   }
  }
  if(!same){
   state.tick=tick;state.roll=c.roll;state.hand=end.roll;state.lag=c.twistLag
   state.weight=c.mountWeight;state.id=++armRevision
  }
  state.same=same
  return state
 }
 function prepare(c,from=0,through=580,active=null,solverStep=0){
  const id=c.id,arm=id<3
  const softness=clamp((s.softness??100)*.01,.45,1.55)
  const jointsY=joints[id],edges=c.edges
  const track=arm&&solverStep&&simulation.webBudget
  if(arm&&!track&&armStates.has(c))armStates.get(c).tick=0
  if(cachedRows(c,from,through,softness))return
  // Include the full cache and the torso reaching into both upper legs. Extra rows
  // for cut edges and regrowth are only needed on incomplete chains.
  if(!c.free&&!c.after&&!growing[id]){
   from=Math.max(from,arm?96:223)
   if(arm)through=Math.min(through,357)
  }
  // Pressure is centred on a material coordinate. In particular a
  // grip at the ankle belongs to the two adjacent sections of skin.
  const held=grab?.c===c?grab.edge:null
  const grip=held?lerp(held.a.by,held.b.by,grab.k):0
  const ankleGrip=!arm&&held&&Math.abs(grip-jointsY[2])<35
  mountRoll(c)
  const end=edges.at(-1),hanging=c.free,pose=track&&armState(c,solverStep)
  const repeat=pose&&pose.same,identity=pose?pose.id:0
  if(!repeat)for(const e of edges){
   e.yaw=downAngle(e.a,e.b)
   // Endpoint heights and hinge membership are shared by every row
   // sampled in this pass, including the sole and skin probes.
   e.skinA=nodeHeight(id,e.a);e.skinB=nodeHeight(id,e.b)
   const length=e.b.by-e.a.by,dz=e.skinB-e.skinA
   e.pitch=Math.atan2(dz,dist(e.a,e.b))
   e.cosYaw=Math.cos(e.yaw);e.sinYaw=Math.sin(e.yaw)
   e.cosPitch=Math.cos(e.pitch);e.sinPitch=Math.sin(e.pitch)
   e.slopeX=(e.b.x-e.a.x)/length;e.slopeY=(e.b.y-e.a.y)/length;e.slopeZ=dz/length
  }
  if(hanging&&!repeat){
   // Follow the orientation of the actual palm back to the free end.
   // Each joint contributes only the minimum rotation between bones.
   end.spin=end.roll??c.roll??0
   for(let i=edges.length-2;i>=0;i--){
    const e=edges[i],q=edges[i+1]
    e.spin=q.spin+carryArc(e.yaw-q.yaw,q.sinPitch,e.sinPitch,q.cosPitch,e.cosPitch)
   }
  }
  // Roll limits and adjacent edge angles are identical for every sample
  // in a section. Reuse them for both skinning and the contact probes.
  const elbow=clamp(c.roll||0,-1.41,1.41)*.37
  const wrist=arm&&!hanging&&end.roll!=null?wristAngle(c,Math.abs(end.roll)>Math.PI?wrap(end.roll):end.roll):0
  if(!repeat)for(let i=1;i<edges.length;i++){
   const p=edges[i-1],q=edges[i]
   const distal=q.a.by===jointsY[2]
   q.span=hingeSpan(arm,distal,q.a.by-p.a.by,q.b.by-q.a.by)
   q.jointAngle=Math.acos(clamp(p.sinPitch*q.sinPitch+p.cosPitch*q.cosPitch*Math.cos(p.yaw-q.yaw),-1,1))
   if(!hanging)q.carried=carryArc(q.yaw-p.yaw,p.sinPitch,q.sinPitch,p.cosPitch,q.cosPitch)
   if(!arm&&q.a.by===jointsY[1]){
    kneeCurve(q.knee??={},q.span,q.jointAngle)
    kneeLoad(q.knee,id,p.a,q.a,q.b,q.span)
   }
  }
  let j=0
  const table=rows[c.row]??=[]
  const upper=Math.min(through,c.after?(c.free?Math.ceil(c.end)+1:Math.max(345,Math.ceil(c.end)+1)):580)
  for(let i=Math.max(from,Math.floor(c.free?c.nodes[0].by:0));i<=upper;i++){
   if(active&&!active[i])continue
   while(j<edges.length-1&&i>edges[j].b.by)j++
   const e=edges[j],a=e.a,b=e.b,len=b.by-a.by
   const r=table[i]??=skinRow()
   if(repeat&&r.armPose===identity&&r.step===solverStep&&r.link===e){
    if(simulation.profile)simulation.profile.reusedArmRows++
    continue
   }
   r.armPose=identity
   // These weights depend only on the material row and the immutable
   // bone interval. A rebuilt chain automatically invalidates them.
   if(r.link!==e){
    r.link=e;r.k=(i-a.by)/len;r.u=clamp(r.k,0,1)
    r.taper=Math.sin(Math.PI*r.u)
    r.proximal=smooth(jointsY[0],jointsY[1],i)
    r.distal=smooth(jointsY[1]+2,jointsY[2]+6,i)
    r.running=smooth(jointsY[0],jointsY[2],i)
    r.terminal=smooth(jointsY[2]-(arm?56:19),jointsY[2]+7,i)
    r.step=0;r.joint=r.previous=null
    // A wrist fillet and elbow fillet never overlap. A section can
    // only shorten their spans. Rebuilding the chain replaces the link.
    for(let l=1;l<edges.length;l++){
     const q=edges[l],h=q.a.by,span=q.span
     if(Math.abs(i-h)>=span)continue
     r.joint=q;r.previous=edges[l-1]
     r.blend=smooth(h-span,h+span,i)
     r.fillet=hingeFillet(span,i-h,arm,h===jointsY[2])
     break
    }
   }
   const k=r.k,u=r.u
   r.x=lerp(a.x,b.x,k);r.y=lerp(a.y,b.y,k)
   r.z=lerp(e.skinA,e.skinB,k)
   r.yaw=e.yaw;r.pitch=e.pitch
   let bend=0,transport=0
   if(r.joint){
    const p=r.previous,q=r.joint,knee=!arm&&q.a.by===jointsY[1]
    if(knee)kneeArc(r,q.knee,i-q.a.by)
    const weight=knee?r.w:r.blend
    // Integrate the same smooth rotation used for the cross-section.
    // This rounds the far side of a flexed joint while preserving its
    // longitudinal tangents on both sides, even for short split bones.
    const left=knee?r.prox:r.fillet,right=knee?r.dist:r.fillet
    r.x+=q.slopeX*right-p.slopeX*left
    r.y+=q.slopeY*right-p.slopeY*left
    r.z+=q.slopeZ*right-p.slopeZ*left
    // Interpolate unit tangents, including when their projections
    // point in opposite directions but both bones are hanging down.
    const prev=(1-weight)*p.cosPitch,next=weight*q.cosPitch
    const dx=prev*p.sinYaw+next*q.sinYaw,dy=prev*p.cosYaw+next*q.cosYaw
    const sp=p.sinPitch,sq=q.sinPitch
    r.yaw=Math.atan2(dx,dy);r.pitch=Math.atan2(lerp(sp,sq,weight),Math.hypot(dx,dy))
    r.cp=Math.cos(r.pitch);r.sp=Math.sin(r.pitch)
    if(!hanging){
     // Move the normal frame along the bend before applying pronation.
     // Remove the net transport at the far end so both rigid sections
     // agree exactly with their respective collision frames.
     transport=carryArc(r.yaw-p.yaw,sp,r.sp,p.cosPitch,r.cp)-weight*q.carried
    }
    bend=(knee?footSoft(q.knee.edge+9,0,Math.abs(i-q.a.by))*.62:4*weight*(1-weight))*Math.min(1,q.jointAngle*.62)
   }
   if(r.yaw===e.yaw&&r.pitch===e.pitch){
    r.c=e.cosYaw;r.s=e.sinYaw;r.cp=e.cosPitch;r.sp=e.sinPitch
   }else{
    r.c=Math.cos(r.yaw);r.s=Math.sin(r.yaw)
   }
   if(!hanging&&(!arm||end.roll==null))r.twist=(c.roll||0)*r.running
   // Pronation is shared along the radius and ulna, not concentrated
   // at the narrow wrist seam.
   if(hanging||end.roll!=null){
    const w=hanging||!arm?r.terminal:0
    if(hanging)r.twist=e.spin+(r.joint?carryArc(r.yaw-e.yaw,e.sinPitch,r.sp,e.cosPitch,r.cp):0)+(c.twistLag||0)*(1-w)
    else if(arm){
     r.twist=elbow*r.proximal+
      (wrist-elbow)*r.distal+transport*(1-c.mountWeight)
    }else r.twist=lerp(r.twist,end.roll,w)
   }
   if(!arm&&!hanging&&r.joint)r.twist+=transport*(1-c.mountWeight)
   if(c.mountWeight)r.twist+=e.mount+(r.joint?c.mountWeight*carryArc(r.yaw-e.yaw,e.sinPitch,r.sp,e.cosPitch,r.cp):0)
   if(!arm&&c.axial)r.twist-=thighWind(c,i)
   if(r.twist!==r.angle){
    r.angle=r.twist;r.ct=Math.cos(r.twist);r.st=Math.sin(r.twist)
   }
   r.vol=1+.062*bend
   // Constraints change positions immediately but accumulate pressure in
   // load[], not d[]. Resample after the springs advance (or on render).
   if(solverStep&&r.step===solverStep)continue
   r.step=solverStep
   r.left=samplePad(e.pad,-1,u);r.right=samplePad(e.pad,1,u)
   const force=ankleGrip?Math.exp(-(((i-grip)/12)**2)):
    held===e?Math.exp(-(((u-grab.k)*e.len/10)**2)):0
   r.squeeze=(ankleGrip?.089:.13)*force*softness
   r.sag=(e.soft||0)*r.taper*softness
   r.foot=e.foot;r.arch=end.arch
  }
 }
 // Share exactly the same twist, soft displacement and finger frame
 // between the visible vertex and its physical material point.
 const point={},bendFrame=skinRow(),rayOffset={x:0,y:0,z:0}
 // A material point can be sampled on the body, sleeve, opposite
 // arm and for drawing, all with the same carpal/tarsal matrices.
 // Bind the two ray weights once. Cache only the local offset, never
 // the pressure or hinge transform which can change on each pass.
 const raySlot=new Uint32Array(scanned)
 const rayField=bindRays()
 function bindRays(){
  const charts=[],weights=[]
  for(const id of ids)charts[id]=articulation.layout(id)
  for(let i=0;i<scanned;i++){
   const id=region[i],q=charts[id]
   if(!q)continue
   const k=3*i,v=bind[k+1]-(q.hand?263:518)
   if(v<=(q.hand?1:19)||i>=feet.start&&i<feet.end)continue
   const u=side(id)*local[k],w=local[k+2],patch=q.hand&&i>=hands.start
   if(patch&&hands.metadata[7*(i-hands.start)]>=0)continue
   const amp=patch?1-footSoft(0,1,hands.metadata[7*(i-hands.start)+1]):1
   const weight=amp*articulation.influence(q,u,v,w)
   if(!weight)continue
   const f=articulation.weights(q,u),j=Math.min(q.count-2,Math.floor(f))
   raySlot[i]=weights.length+1
   weights.push(j,f-j,weight,u,v,w,-1,0,0,0)
  }
  return Float64Array.from(weights)
 }
 function rayShift(i,q){
  const h=raySlot[i]-1,F=rayField
  if(F[h+6]!==q.revision){
   const d=articulation.delta(rayOffset,q.mat,F[h],F[h+1],F[h+2],F[h+3],F[h+4],F[h+5])
   F[h+6]=q.revision;F[h+7]=d.x;F[h+8]=d.y;F[h+9]=d.z
  }
  return h+7
 }
 // The source skin has small triangles spanning fractional row numbers.
 // Sample the *same* continuous rotation and padding as the centreline.
 // Rounding to a single row can turn a triangle inside out at full flexion.
 function bendRow(a,b,t){
  const q=bendFrame
  // In the rotated body's local frame a knee can pass straight down.
  // Yaw and roll then both jump by pi. Use the equivalent orientation
  // across the pole before interpolating the fractional material row.
  const flip=a.cp<.2&&b.cp<.2&&a.sp*b.sp>0&&a.c*b.c+a.s*b.s<0
  const pitch=flip?Math.sign(b.sp)*Math.PI-b.pitch:b.pitch
  // Adjacent rows usually differ by less than a degree. Rotate the
  // existing unit vectors by that small fraction. Fifth-order sine and
  // fourth-order cosine keep the error below 4e-10 for |angle| <= .08.
  const dp=pitch-a.pitch,dy=b.yaw-a.yaw,dt=b.twist-a.twist
  if(!flip&&Math.abs(dp)<.08&&Math.abs(dy)<.08&&Math.abs(dt)<.08){
   const u=t*dp,v=t*dy,w=t*dt
   const su=u*(1+u*u*(u*u/120-1/6)),cu=1+u*u*(u*u/24-.5)
   const sv=v*(1+v*v*(v*v/120-1/6)),cv=1+v*v*(v*v/24-.5)
   const sw=w*(1+w*w*(w*w/120-1/6)),cw=1+w*w*(w*w/24-.5)
   q.pitch=a.pitch+u;q.sp=a.sp*cu+a.cp*su;q.cp=a.cp*cu-a.sp*su
   q.yaw=a.yaw+v;q.s=a.s*cv+a.c*sv;q.c=a.c*cv-a.s*sv
   q.twist=a.twist+w;q.st=a.st*cw+a.ct*sw;q.ct=a.ct*cw-a.st*sw
  }else{
   if(a.pitch===pitch){q.pitch=a.pitch;q.cp=a.cp;q.sp=a.sp}
   else{q.pitch=lerp(a.pitch,pitch,t);q.cp=Math.cos(q.pitch);q.sp=Math.sin(q.pitch)}
   if(!flip&&a.yaw===b.yaw){q.yaw=a.yaw;q.c=a.c;q.s=a.s}
   else{
    const delta=b.yaw-a.yaw+(flip?Math.PI:0)
    q.yaw=a.yaw+(Math.abs(delta)<Math.PI?delta:wrap(delta))*t
    q.c=Math.cos(q.yaw);q.s=Math.sin(q.yaw)
   }
   if(!flip&&a.twist===b.twist){q.twist=a.twist;q.ct=a.ct;q.st=a.st}
   else{
    const delta=b.twist-a.twist+(flip?Math.PI:0)
    q.twist=a.twist+(Math.abs(delta)<Math.PI?delta:wrap(delta))*t
    q.ct=Math.cos(q.twist);q.st=Math.sin(q.twist)
   }
  }
  q.vol=lerp(a.vol,b.vol,t);q.sag=lerp(a.sag,b.sag,t)
  q.left=lerp(a.left,b.left,t);q.right=lerp(a.right,b.right,t)
  q.squeeze=lerp(a.squeeze,b.squeeze,t);q.foot=a.foot;q.arch=a.arch
  return q
 }
 hands.contour=hands.contacts(local)
 function deform(out,i,id,by,table,full,profile=null){
  const k=i*3
  const arm=id<3,patch=arm&&i>=hands.start,digit=patch&&hands.metadata[7*(i-hands.start)]>=0
  if(digit){
   // Articulated tracks already include pad deformation in palm space.
   // Each track already carries its individual metacarpal transform.
   const j=(i-hands.start)*3,r=table[283],placed=hands.placed
   const lx=placed[j],lz=placed[j+2],dy=263+placed[j+1]-283
   const dx=lx*r.ct-lz*r.st,dz=lx*r.st+lz*r.ct,tilt=r.sp*dz-r.cp*dy
   out.x=r.x+r.c*dx+r.s*tilt
   out.y=r.y+r.s*dx-r.c*tilt
   out.z=r.z+r.cp*dz+r.sp*dy
   out.r=r
   return
  }
  const h=Math.floor(by),u=by-h
  const row=table[h],v=table[h+1]
  const toe=!arm&&i>=feet.start&&i<feet.end&&row.foot
  let keep=1
  if(toe){
   feet.skin(out,i,row.foot)
   keep=1-footSoft(4.29,8.71,(out.y-43)*soleC+(out.z-19)*soleD+.34*out.x*side(id)+1.38*(id-5))
  }
  // Beyond the flexible ball the articulated toe owns the entire
  // section. The centreline still interpolates at the true bind row.
  const curved=arm?h>=168&&h<=277:h>=494||h>=320&&h<464
  const straight=curved&&u&&row.pitch===v.pitch&&row.yaw===v.yaw&&row.twist===v.twist
  const r=curved&&u&&!straight?bendRow(row,v,u):row
  let lx,lz,dy=0
  if(!keep){
   lx=out.x;lz=out.z;dy=out.y+518-by
  }else{
   lx=profile?profile.x:local[k];lz=profile?profile.z:local[k+2]
   const radius=arm?10:17
   const pad=straight?(lx<0?lerp(row.left,v.left,u):lerp(row.right,v.right,u)):(lx<0?r.left:r.right)
   const vol=straight?lerp(row.vol,v.vol,u):r.vol
   const press=straight?lerp(row.squeeze,v.squeeze,u):r.squeeze
   const sag=straight?lerp(row.sag,v.sag,u):r.sag
   const squeeze=pad*Math.min(1,Math.abs(lx)/radius)
   lx=(lx*vol+Math.sign(lx)*squeeze)*(1+press*.38)
   lz=lz*(vol-press-.025*squeeze)+sag
   if(!arm){
    const tuck=full?.94+.06*smooth(297,327,by):1
    lx*=tuck;lz*=tuck
    if(r.foot&&by<551&&lz< -4){
     // Distribute a little displaced heel tissue sideways. The tether
     // at the Achilles and the entire instep retain their scan profile.
     const loads=r.foot.loads,outer=footSoft(-3,3,side(id)*lx)
     const weight=lerp(loads[0],loads[1],outer)
     const pad=smooth(522,534,by)*smooth(551,542,by)*smooth(-4,-11,lz)
     lx*=1+.021*weight*pad
    }
   }
   if(patch){
    const k=(i-hands.start)*3
    const t=smooth(269,278,by)
    lx=lerp(lx,hands.placed[k],t);lz=lerp(lz,hands.placed[k+2],t)
    dy=t*(263+hands.placed[k+1]-by)
   }else if(toe){
    lx=out.x+keep*(lx-local[k])
    lz=out.z+keep*(lz-local[k+2])
    dy=out.y+518-by
   }
  }
  if(raySlot[i]&&r.arch?.active){
   if(profile){
    const f=rayField,j=raySlot[i]-1,d=side(id)
    const q=articulation.delta(rayOffset,r.arch.mat,f[j],f[j+1],f[j+2],d*profile.x,by-263,profile.z)
    lx+=d*q.x;lz+=q.z;dy+=q.y
   }else{
    const h=rayShift(i,r.arch)
    lx+=side(id)*rayField[h];lz+=rayField[h+2];dy+=rayField[h+1]
   }
  }
  const ct=r.ct,st=r.st
  const dx=lx*ct-lz*st,dz=lx*st+lz*ct
  out.x=lerp(row.x,v.x,u)+r.c*dx+r.s*(r.sp*dz-r.cp*dy)
  out.y=lerp(row.y,v.y,u)+r.s*dx-r.c*(r.sp*dz-r.cp*dy)
  out.z=lerp(row.z,v.z,u)+r.cp*dz+r.sp*dy
  out.r=r
 }
 function headOffset(out,i,x,y,z,lag){
  const swing=sway[i]*lag,jaw=oral[i]*(face.jaw||0)
  const k=i*3
  out.x=(x+face.pull[2*i])*.956-swing*16+(flow[k]||0)
  out.y=(y-52+face.pull[2*i+1])*.955+swing*x*.16+jaw*1.88+(flow[k+1]||0)
  out.z=(z+face.relief[i])*.935-jaw*.86+(flow[k+2]||0)
 }
 // Render and collision passes are synchronous. Share one skin frame
 // table and one metacarpal matrix across both and all four chains.
 function skinBuffer(){
  const buffer=pool.take(Float64Array,581*19),matrix=pool.take(Float64Array,60)
  function pack(rows,lo,hi,activeRows){
   for(let k=lo*19,h=lo;h<=hi;h++){
    if(activeRows&&!activeRows[h]){k+=19;continue}
    const r=rows[h]
    buffer[k++]=r.x;buffer[k++]=r.y;buffer[k++]=r.z
    buffer[k++]=r.yaw;buffer[k++]=r.pitch;buffer[k++]=r.twist
    buffer[k++]=r.c;buffer[k++]=r.s;buffer[k++]=r.cp;buffer[k++]=r.sp
    buffer[k++]=r.ct;buffer[k++]=r.st;buffer[k++]=r.vol
    buffer[k++]=r.left;buffer[k++]=r.right;buffer[k++]=r.squeeze;buffer[k++]=r.sag
    buffer[k++]=r.foot?r.foot.loads[0]:NaN;buffer[k++]=r.foot?r.foot.loads[1]:0
   }
   const arch=rows[lo].arch,active=arch?.active
   if(active)matrix.set(arch.mat)
   return active?matrix.byteOffset:0
  }
  return {pack,buffer,slot:raySlot,field:rayField,rayShift,blouses}
 }
 // Transform exactly the skin rows owned by this joint. UV copies,
 // the two LOD paths and garment samples use the same material load.
 const folds=[[],[]],contactPoint={},contactNormal={}
 for(let i=0;i<scanned;i++){
  const id=region[i],k=i*3
  if((id===5||id===6)&&Math.abs(bind[k+1]-392)<96)folds[id-5].push(k)
 }
 for(let j=0;j<2;j++)folds[j]=Uint32Array.from(folds[j])
 function foldLeg(id,turned){
  const c=segmentAt(id,392),q=c?.edges[1]
  if(!q?.knee?.loaded||q.a.by!==392||c.gone)return
  const o=turned&&!c.free?kneeLocal(q.knee,pelvisShift()):q.knee.contact
  const p=contactPoint,n=contactNormal,a=folds[id-5]
  for(let t=0;t<a.length;t++){
   const k=a[t]
   if(Math.abs(bind[k+1]-392)>=q.span)continue
   p.x=pos[k];p.y=pos[k+1];p.z=pos[k+2]
   n.x=norm[k];n.y=norm[k+1];n.z=norm[k+2]
   kneePress(o,p,n)
   pos[k]=p.x;pos[k+1]=p.y;pos[k+2]=p.z
   norm[k]=n.x;norm[k+1]=n.y;norm[k+2]=n.z
  }
 }
 function contactSkin(out,i,id,by,table,full){
  deform(out,i,id,by,table,full,id<3?hands.contour.get(i):null)
  if(id>=5){
   const q=table[Math.floor(by)].joint
   if(q?.knee?.loaded)kneePress(q.knee.contact,out)
  }
 }
 const nativeRows=pool.ops&&skinBuffer()
 const interior=makeInteriorContacts(T,pos,norm,sections,skull,face,eyes,cranial,tissue,organs,throat,dentition)
 const oral=new Float32Array(scanned),sway=new Float32Array(scanned)
 simulation.skin=makeSupport(scan,pattern,bind,rest,local,hands,feet,connect,skirt,prepare,rows,contactSkin,face,headOffset,footwear,hair,pool,nativeRows,interior,oral,sway,tailor.contactFront)
 // Form one rounded tip in posed space. Collapsing only the radius
 // would leave a thin, pickable line along all hidden bones and fingers.
 // Use the very same chart as the surrounding skin. World-space
 // rows here would rotate the newly formed wrist tip a second time
 // when finish() moves the attached arm out of the torso chart.
 function regrow(id,front,full,frames){
  const span=id<3?8.6:13.8,tip=Math.min(579,front+span)
  const r=frames[id][Math.floor(tip)],v=frames[id][Math.floor(tip)+1],q=tip%1
  const x=lerp(r.x,v.x,q),y=lerp(r.y,v.y,q),z=lerp(r.z,v.z,q)
  const ax=-r.s*r.cp,ay=r.c*r.cp,az=r.sp
  for(let i=0;i<(full?scanned:n);i++){
   if(region[i]!==id)continue
   const k=i*3,h=bind[k+1]
   if(h<=front)continue
   const a=clamp((h-front)/span,0,1)*Math.PI*.5
   const t=h>=front+span?0:Math.cos(a),f=Math.sin(a)
   pos[k]=lerp(x,pos[k],t);pos[k+1]=lerp(y,pos[k+1],t);pos[k+2]=lerp(z,pos[k+2],t)
   norm[k]=norm[k]*t+ax*f;norm[k+1]=norm[k+1]*t+ay*f;norm[k+2]=norm[k+2]*t+az*f
  }
 }
 // Cache the posed limbs just before shoulder and garment seam fairing.
 // Compare against the *drawn* pose, so tiny movements accumulate. Each
 // cached pose includes both the full digit frames and the soft pad loads.
 function limbPoseCache(first){
  const arm=first<3,keys=[]
  // Capture a limb BEFORE the carrier transform. A turn writes world
  // positions over the scanned mesh, including the appended digits.
  // The feet have their own toe cache in makeFootSkin.normals.
  for(let i=0;i<feet.start;i++){
   const id=region[i]
   if(id===first&&(!arm||rest[3*i+1]>=165))keys.push(3*i)
  }
  const scannedKeys=keys.length
  if(arm)for(let i=hands.start;i<hands.start+hands.count;i++)if(region[i]===first)keys.push(3*i)
  const list=new Int32Array(keys),cached=new Float32Array(6*list.length)
  const from=arm?105:249,to=arm?357:580
  let current=new Float64Array(11*(to-from+1)+(arm?5*digitStride*trackSize:0))
  let saved=new Float64Array(current.length),chain=null
  let valid=false,last=''
  let projected=false
  function unchanged(still,frames,rotating){
   // Every socket moves during a lift. Avoid copying thousands of
   // phalanx vertices into a cache which cannot be used on that pass.
   if(!still||rig[first].mark||growing[first]||grab?.c?.id===first||rotating&&holdsBody(grab)){
    valid=false
    return false
   }
   let k=0
   const table=frames[first]
   for(let j=from;j<=to;j++){
    const r=table[j]
    current[k++]=r.x;current[k++]=r.y;current[k++]=r.z
    current[k++]=r.yaw;current[k++]=r.pitch;current[k++]=r.twist;current[k++]=r.vol
    current[k++]=r.sag;current[k++]=r.left;current[k++]=r.right;current[k++]=r.squeeze
   }
   if(arm){
    const tracks=rig[first].main.edges.at(-1).tracks
    if(!tracks){valid=false;return false}
    for(const track of tracks){current.set(track,k);k+=track.length}
   }
   if(valid&&last===topology&&chain===rig[first].main&&projected===rotating){
    let i=0
    // Float32 joint translations can jitter by several units in
    // the last place at rest. Never cache a grabbed or cut limb.
    const tolerance=remoteSkinTolerance(chain)
    if(tolerance){
     const start=11*(to-from+1)
     for(;i<k;i++){
      const a=i%11
      const weight=i>=start?((i-start)%digitStride<3?.62:.014):
       a<3?1:a<6?.018:a===6||a===10?.023:.33
      if(Math.abs(current[i]-saved[i])>=tolerance*weight)break
     }
    }else if((!arm||rotating)&&grab?.c?.id>0&&s.far!==false&&!legReflex.level&&!trunk.parts.length){
     // The leg cache is gated by the ankle cache. Keep angular and
     // pressure tolerances below the translation tolerance. Appended
     // finger rows use their own local tangent and offset layout.
     const start=11*(to-from+1)
     for(;i<k;i++){
      const eps=i>=start?((i-start)%digitStride<3?.008:.00015):
       i%11<3?.0152:i%11<6?.00048:.00018
      if(Math.abs(current[i]-saved[i])>=eps)break
     }
    }else while(i<k&&Math.abs(current[i]-saved[i])<.000035)i++
    if(i===k)return true
   }
   valid=true;last=topology;chain=rig[first].main;projected=rotating
   const tmp=saved;saved=current;current=tmp
   return false
  }
  function apply(reuse){
   if(!valid)return
   const end=projected?list.length:scannedKeys
   for(let i=0,j=0;i<end;i++,j+=6){
    const k=list[i]
    if(reuse){
     pos[k]=cached[j];pos[k+1]=cached[j+1];pos[k+2]=cached[j+2]
     norm[k]=cached[j+3];norm[k+1]=cached[j+4];norm[k+2]=cached[j+5]
    }else{
     cached[j]=pos[k];cached[j+1]=pos[k+1];cached[j+2]=pos[k+2]
     cached[j+3]=norm[k];cached[j+4]=norm[k+1];cached[j+5]=norm[k+2]
    }
   }
  }
  return {unchanged,apply}
 }
 // Pressing or rolling one wrist must not invalidate the other hand.
 const rightArm=limbPoseCache(1),leftArm=limbPoseCache(2),rightLeg=limbPoseCache(5),leftLeg=limbPoseCache(6)
 let sleeveLimit
 const yoke=scanShoulders()
 // The scanned blouse and the arm have separate source charts. Carry
 // both sides of the armhole in one shoulder frame, including the thin
 // triangles joining the two charts. Keep the authored position at rest.
 function scanShoulders(){
  const group=[null,[],[]]
  const angle=Math.atan2(7.2,65),pitch=Math.atan2(-14,Math.hypot(65,7.2))
  const cp=Math.cos(pitch),sp=Math.sin(pitch)
  for(let i=0;i<scanned;i++){
   const id=region[i],k=i*3,x=rest[k],y=rest[k+1],z=rest[k+2],w=Math.abs(x)
   if(id<1||id>3||w<21||y<104||y>=(id===3?165:173))continue
   const h=x<0?1:2,d=side(h),c=Math.cos(angle),s=-d*Math.sin(angle)
   const by=bind[k+1],a=by-128
   const shoulder=shoulderShare(w,y,id!==3)*smooth(107,124,y)*smooth(21,36,w)*(id===3?smooth(164,149,y):smooth(173,156,y))
   if(!shoulder)continue
   const fall=smooth(-28,-9,z)
   const hinge=smooth(20,60,w)*smooth(101,156,Math.min(y,144)+.42*(w-45))*(.68+.23*fall)
   const weight=id===3?hinge*smooth(166,132,y):lerp(hinge,1,
    .62*clamp((y-137.5)/32,0,1)+.38*smooth(137.5,169.5,y))
   const upper=smooth(21,51,w)*smooth(108,126,y)*smooth(164,128,y)*(.57+.43*fall)
   let X=x*.964-d*43.3,Y=a,Z=z*.94+6+2*smooth(228,110,by)
   if(id<3){
    const blend=smooth(116,147,y+clamp(w-45,-5,10)),u=local[k],v=local[k+2]
    X=lerp(X,d*7.2*a/65+c*u+s*sp*v,blend)
    Y=lerp(Y,a+s*u-c*sp*v,blend)
    Z=lerp(Z,-14*a/65+cp*v,blend)
   }
   // Invert the neutral rotation once. No lookup in the moving mesh
   // and no allocation per vertex during a gesture.
   const q=c*Y-s*X
   group[h].push(k,shoulder,weight,upper,c*X+s*Y,cp*q+sp*Z,cp*Z-sp*q,X,Y,Z)
  }
  group[1]=new Float32Array(group[1]);group[2]=new Float32Array(group[2])
  return (tc,ts,frames)=>{
   for(let h=1;h<=2;h++){
    const data=group[h],d=side(h),r=frames[h][128]
    const cy=Math.cos(r.yaw+d*angle),strength=smooth(.999,.978,cy*Math.cos(r.pitch-pitch))
    if(!strength)continue
    const up=smooth(.66,-.54,r.c*r.cp),cap=liftShoulderCap(r,d)
    const cut=rig[h].mark?.y??Infinity
    for(let i=0;i<data.length;i+=10){
     const k=data[i]
     if(bind[k+1]>=cut-13)continue
     const near=cut===Infinity?1:smooth(cut-13,cut-28,bind[k+1])
     const power=.798*strength*data[i+1]*near,rise=up*data[i+3],mass=data[i+2]
     const f=mass-.52*rise*mass*(1-mass)
     const x=data[i+4],y=data[i+5],z=data[i+6]
     const v=r.cp*y-r.sp*z
     const dx=r.c*x-r.s*v,dy=r.s*x+r.c*v,dz=r.sp*y+r.cp*z
     const u=data[i+7],b=data[i+8],a=data[i+9]
     const px=lerp(tc*u-ts*b,dx,f),py=lerp(ts*u+tc*b,dy,f),pz=lerp(a,dz,f)
     const scale=1+.30*clamp(Math.sqrt((u*u+b*b+a*a)/Math.max(.1,px*px+py*py+pz*pz))-1,0,.48)
     pos[k]=lerp(pos[k],r.x+px*scale+d*rise*2.15,power)
     pos[k+1]=lerp(pos[k+1],r.y+py*scale-rise*4.28,power)
     pos[k+2]=lerp(pos[k+2],r.z+pz*scale,power)
     if(cap)pos[k+1]-=.76*power*cap(pos[k],pos[k+1],pos[k+2])
     // Carry the original smooth normals with the same blended frame.
     // Recalculating across the inside and outside of the collar would
     // erase its piping. Texture seams keep their authored shading.
     const j=k/3*8,nx=src[j+5],ny=-src[j+6],nz=src[j+7]
     const axis=r.cp*ny-r.sp*nz
     const ex=lerp(tc*nx-ts*ny,r.c*nx-r.s*axis,f)
     const ey=lerp(ts*nx+tc*ny,r.s*nx+r.c*axis,f)
     const ez=lerp(nz,r.sp*ny+r.cp*nz,f)
     const m=1/Math.sqrt(Math.max(.04,ex*ex+ey*ey+ez*ez))
     norm[k]=lerp(norm[k],ex*m,power);norm[k+1]=lerp(norm[k+1],ey*m,power)
     norm[k+2]=lerp(norm[k+2],ez*m,power)
    }
   }
  }
 }
 // The rigid interior of the skull never needs the chest blend, and
 // rest-space coefficients for hair and jaw are independent of gaze.
 // Split consecutive scan runs once. Resting limbs, hidden clothing
 // and unchanged feet can then skip all vertex fetches. The rigid skull
 // has a separate inner loop, with no skeleton or garment conditionals.
 // The scanned cloth above the waist and the pleated skirt use the
 // same lateral pressure rows. Bind coordinates and the interpolation
 // weights are immutable. Keep collar vertices in the mobile neck pass.
 function garmentRows(){
  const parts=[[],[]]
  for(let i=0;i<scanned;i++){
   const k=3*i
   if(region[i]!==3||rest[k+1]<111)continue
   const x=rest[k],by=bind[k+1]
   const d=+(x>=0),v=clamp((by-109)/116,0,1)*samples,h=Math.min(samples-1,Math.floor(v))
   parts[d].push(i,h,v-h,x*.964,Math.min(1,Math.abs(x)/27),by-230,smooth(228,110,by))
  }
  return parts.map(rows=>Float64Array.from(rows))
 }
 const cloth=garmentRows(),trunkVertices=[]
 for(let i=0;i<scanned;i++)if(region[i]===3)trunkVertices.push(3*i)
 const trunkOffsets=Int32Array.from(trunkVertices)
 function poseCloth(tc,ts,breath,drape){
  for(let side=0;side<2;side++){
   const rows=cloth[side],pad=side?trunkPadding.right.d:trunkPadding.left.d,d=side?1:-1
   for(let j=0;j<rows.length;j+=7){
    const i=rows[j],k=i*3,u=i*8,h=rows[j+1],q=rows[j+6],y=rows[j+5]
    const a=src[u+5],b=-src[u+6]
    norm[k]=tc*a-ts*b;norm[k+1]=ts*a+tc*b;norm[k+2]=src[u+7]
    // The drape solver supplies positions below its waist constraint.
    if(drape&&y> -6)continue
    const pressure=lerp(pad[h],pad[h+1],rows[j+2])
    const w=rows[j+3]+d*pressure*rows[j+4]
    pos[k]=314+tc*w-ts*y*q
    pos[k+1]=230+y*tc+ts*w*q
    pos[k+2]=rest[k+2]*(.94+.024*breath*q)+3+q*(2+breath)
   }
  }
 }
 const cranium=[],ranges=[]
 // The scan's wrist untwist and leg taper are material constants.
 // Store rotated normals and linear blend weights once, without
 // changing the bind coordinates used by contact and picking.
 const shaft=new Float32Array(4*feet.start)
 for(let i=0,last=-1;i<scanned;i++){
  const k=3*i,id=region[i],x=Math.abs(rest[k]),y=rest[k+1],z=rest[k+2]
  const mobile=locks.field[i]>0,head=mobile||id===0&&y<93&&!neckSkinWeight(x,y,z)
  // Include neck-transition and fringe probes used by the contact map.
  if(id===0||y<111){
   sway[i]=mobile?smooth(40,98,y)*smooth(17,33,x):0
   oral[i]=mobile?0:smooth(16,24,z)*(1-smooth(16,27,x))*smooth(78,94,y)
  }
  if(id===3&&y>=111){last=-1;continue}
  const digit=i>=hands.start&&bind[k+1]>276&&hands.metadata[(i-hands.start)*7]>=0
  const type=head?5:digit?6+id:id===3?1:i>=feet.start&&i<feet.end?(id===5?4:9):id>=5?(id===5?3:10):id&&y>=165?(id===1?2:6):0
  if(i<feet.start&&(type===2||type===6||type===3||type===10)){
   const j=8*i,m=4*i,angle=local[k+1],c=Math.cos(angle),s=Math.sin(angle)
   shaft[m]=src[j+5]*c-src[j+7]*s
   shaft[m+1]=src[j+5]*s+src[j+7]*c
   shaft[m+2]=Math.min(1,Math.abs(local[k])/(id<3?10:17))
   shaft[m+3]=.94+.06*smooth(297,327,bind[k+1])
  }
  const list=head?cranium:ranges
  if(type!==last)list.push(type,i,i+1)
  else list[list.length-1]=i+1
  last=type
 }
 // Shaft runs are scattered across texture islands. Gather common
 // attributes once and submit each uncut limb in one batch. The row
 // matrix is scratch, shared by all four dynamic chains.
 const batch=pool.ops?shaftBatch():null
 function shaftBatch(){
  const limbs=[]
  for(const id of ids){
   let count=0,lo=580,hi=0,links=0
   const type=id===1?2:id===2?6:id===5?3:10
   for(let j=0;j<ranges.length;j+=3)if(ranges[j]===type){
    for(let i=ranges[j+1];i<Math.min(feet.start,ranges[j+2]);i++){
     if(raySlot[i])links++
     count++
    }
   }
   const data=pool.take(Float32Array,10*count),rays=pool.take(Float64Array,3*links)
   let at=0,h=0
   for(let j=0;j<ranges.length;j+=3)if(ranges[j]===type){
    for(let i=ranges[j+1];i<Math.min(feet.start,ranges[j+2]);i++){
     const k=i*3,m=i*4,by=bind[k+1],v=Math.floor(by)
     lo=Math.min(lo,v);hi=Math.max(hi,v+1)
     data[at++]=i;data[at++]=by;data[at++]=local[k];data[at++]=local[k+2]
     data[at++]=shaft[m];data[at++]=-src[i*8+6];data[at++]=shaft[m+1]
     data[at++]=shaft[m+2];data[at++]=shaft[m+3]
     const f=raySlot[i]-1
     data[at++]=f<0?-1:h/3
     if(f>=0){
      rays[h++]=12*rayField[f];rays[h++]=rayField[f+1];rays[h++]=rayField[f+2]
     }
    }
   }
   limbs[id]={count,lo,hi,data,rays,sleeve:blouses.sleeve}
  }
  return function projectShaft(id,rows,skirt,turned){
   const limb=limbs[id],{count,lo,hi,data,rays}=limb
   if(!count||lo<0||hi>580||!rows[lo]||!rows[hi])return false
   // A long sleeve changes local width and the axial normal. This
   // also has to run on removal, or when returning from a split arm.
   if(id<3&&limb.sleeve!==blouses.sleeve){
    for(let j=0;j<data.length;j+=10){
     const i=data[j],k=3*i
     data[j+2]=local[k];data[j+3]=local[k+2];data[j+5]=-src[8*i+6]
    }
    limb.sleeve=blouses.sleeve
   }
   const matrix=nativeRows.pack(rows,lo,hi,null)
   pool.ops.poseShaft(pos.byteOffset,norm.byteOffset,data.byteOffset,count,nativeRows.buffer.byteOffset,
    rays.byteOffset,matrix,+(id<3),side(id),+skirt,+turned,wardFloorZ,+bedPresent())
   return true
  }
 }
 // Continuous bone runs don't need the branchy digit, shoulder and
 // cut-cap paths. Keep the exact fractional hinge frame and heel loads.
 function poseShaft(start,end,table,arm,skirt,turned){
  for(let i=start;i<end;i++){
   const k=3*i,m=4*i,by=bind[k+1],h=Math.floor(by),u=by-h
   const row=table[h],v=table[h+1]
   const curved=arm?h>=168&&h<=277:h>=494||h>=320&&h<464
   // Away from a hinge the angle can be identical on consecutive
   // rows. Preserve the fractional pressure on that side of the pad
   // without interpolating the complete frame for every vertex.
   const x=local[k]
   let r=row,pad,vol,squeeze,sag
   if(curved&&u&&row.pitch===v.pitch&&row.yaw===v.yaw&&row.twist===v.twist){
    pad=x<0?lerp(row.left,v.left,u):lerp(row.right,v.right,u)
    vol=lerp(row.vol,v.vol,u);squeeze=lerp(row.squeeze,v.squeeze,u);sag=lerp(row.sag,v.sag,u)
   }else{
    if(curved&&u)r=bendRow(row,v,u)
    pad=x<0?r.left:r.right;vol=r.vol;squeeze=r.squeeze;sag=r.sag
   }
   const pressure=pad*shaft[m+2]
   let lx=(x*vol+Math.sign(x)*pressure)*(1+squeeze*.38)
   let lz=local[k+2]*(vol-squeeze-.025*pressure)+sag
   if(!arm){
    if(skirt){lx*=shaft[m+3];lz*=shaft[m+3]}
    if(r.foot&&by<551&&lz< -4){
     const w=lerp(r.foot.loads[0],r.foot.loads[1],footSoft(-3,3,side(region[i])*lx))
     lx*=1+.021*w*smooth(522,534,by)*smooth(551,542,by)*smooth(-4,-11,lz)
    }
   }
   let dy=0
   if(raySlot[i]&&r.arch?.active){
    const h=rayShift(i,r.arch)
    lx+=side(region[i])*rayField[h];lz+=rayField[h+2];dy=rayField[h+1]
   }
   const dx=lx*r.ct-lz*r.st,dz=lx*r.st+lz*r.ct,tilt=r.sp*dz-r.cp*dy
   const X=lerp(row.x,v.x,u)+r.c*dx+r.s*tilt
   const Y=lerp(row.y,v.y,u)+r.s*dx-r.c*tilt
   let Z=lerp(row.z,v.z,u)+r.cp*dz+r.sp*dy
   if(!turned){
    if(Z< -24&&Z> -91&&overEdge(X,Y)<0)
     Z=arm?armCushion(X,Y,Z):by>518?cushion(X,Y,Z,by):-24-5*Math.tanh((-24-Z)/5)
    if(!arm)Z=floorContactZ(Z)
   }
   pos[k]=X;pos[k+1]=Y;pos[k+2]=Z
   const a=shaft[m],b=-src[8*i+6],c=shaft[m+1]
   const nx=a*r.ct-c*r.st,nz=a*r.st+c*r.ct,t=r.sp*nz-r.cp*b
   norm[k]=nx*r.c+r.s*t;norm[k+1]=nx*r.s-r.c*t;norm[k+2]=r.sp*b+r.cp*nz
  }
 }
 // All phalanges distal to the last possible wrist section already
 // have their local pose. Transform a whole contiguous ring with one
 // frame lookup. The palm and the web still use the compliant skin.
 function poseDigits(start,end,r){
  const {ct,st,c,s,sp,cp,x,y,z}=r,placed=hands.placed
  for(let k=start*3,j=(start-hands.start)*3;k<end*3;k+=3,j+=3){
   const lx=placed[j],lz=placed[j+2],dy=263+placed[j+1]-283
   const dx=lx*ct-lz*st,dz=lx*st+lz*ct,tilt=sp*dz-cp*dy
   pos[k]=x+c*dx+s*tilt
   pos[k+1]=y+s*dx-c*tilt
   pos[k+2]=z+cp*dz+sp*dy
  }
 }
 // Local rigid runs are packed together once. Eyelid and lip changes
 // update only their own rows, including all copies of seam vertices.
 function skullBuffer(){
  let n=0
  for(let r=0;r<cranium.length;r+=3)n+=cranium[r+2]-cranium[r+1]
  const buffer=pool.take(Float32Array,9*n),sets=[[],[],[]]
  for(let r=0,slot=0;r<cranium.length;r+=3){
   const end=cranium[r+2]
   for(let i=cranium[r+1];i<end;i++,slot+=9){
    const k=3*i,j=8*i
    if(face.motion[i])sets[face.motion[i]].push(i,slot)
    buffer[slot]=rest[k]*.956;buffer[slot+1]=(rest[k+1]-52)*.955;buffer[slot+2]=rest[k+2]*.935
    buffer[slot+3]=src[j+5];buffer[slot+4]=-src[j+6];buffer[slot+5]=src[j+7]
    buffer[slot+6]=sway[i]*16;buffer[slot+7]=sway[i]*rest[k]*.16;buffer[slot+8]=oral[i]
   }
  }
  return {buffer,runs:pool.take(Uint32Array,cranium),matrix:pool.take(Float64Array,16),lid:Int32Array.from(sets[1]),lip:Int32Array.from(sets[2]),eyes:-1,mouth:-1}
 }
 const shell=skullBuffer(),ears=makeAuricleFit(scan,pos,norm)
 // Only rest-space hair is pressed under headwear. Keep the immutable
 // rest positions for removal, undo and switching between hats. The
 // jaw, eyelashes and free tips still use their own simulation.
 let capRows,wrapPress=null,visor=null,ribbon=null,silk=null,cutVersion=0
 function fitCrown(lining,wrap,band){
  dyes.refresh()
  visor=lining;ribbon=wrap;silk=band;cutVersion=dyes.cutVersion
  hair.cover(band)
  hair.extra.refresh(lining,band)
  const parts=s.visage?.hair
  hair.setBald(!!parts?.every(p=>p.cut==='off'))
  wrapPress=null
  shell.eyes=-1
  // Precompute the shell contact for the moving hair and eyelid rows.
  // This only changes on dressing and never feeds the next blink.
  if(wrap){
   wrapPress=new Float32Array(shell.lid.length)
   for(let j=0;j<shell.lid.length;j+=2){
    const i=shell.lid[j],k=i*3,lash=face.lashTips.has(i)
    const x=rest[k]*.956,h=(rest[k+1]-52)*.955,z=rest[k+2]*.935
    if(z<14||h< -12||h>27||!lash)continue
    const r=Math.hypot(x,z),radius=wrapRadius(z/r,h)
    wrapPress[j]=radius-1.08;wrapPress[j+1]=-1
   }
  }
  if(!capRows){
   const rows=[]
   for(let run=0,j=0;run<cranium.length;run+=3){
    for(let i=cranium[run+1];i<cranium[run+2];i++,j+=9){
     if(face.motion[i]||locks.field[i]<=0)continue
     rows.push(j,shell.buffer[j],shell.buffer[j+1],shell.buffer[j+2],
      shell.buffer[j+3],shell.buffer[j+4],shell.buffer[j+5],shell.buffer[j+6],shell.buffer[j+7])
    }
   }
   capRows=Float32Array.from(rows)
  }
  const v=new T.Vector3(),normal=new T.Vector3()
  const styled=parts?.some(p=>p.cut!=='scan'||p.length!==100||p.volume!==100||p.flow)
  for(let j=0;j<capRows.length;j+=9){
   v.fromArray(capRows,j+1);normal.fromArray(capRows,j+4)
   const k=capRows[j]
   if(styled)tailorCoif(v,normal,parts)
   const height=v.y/.955+52
   if(lining)lining.press(v,smooth(84,57,height))
   v.toArray(shell.buffer,k);normal.toArray(shell.buffer,k+3)
   const f=styled?smooth(11,61,height):1
   shell.buffer[k+6]=capRows[j+7]*f;shell.buffer[k+7]=capRows[j+8]*f
  }
  hair.refit()
 }
 function resample(rows){
  const B=shell.buffer,m=face.surfaceNormals
  for(let r=0;r<rows.length;r+=2){
   const i=rows[r],j=i*8,k=3*i,t=rows[r+1],w=Math.abs(face.zone[i])
   B[t]=(rest[k]+face.pull[2*i])*.956
   B[t+1]=(rest[k+1]-52+face.pull[2*i+1])*.955
   B[t+2]=(rest[k+2]+face.relief[i])*.935
   if(wrapPress&&rows===shell.lid&&wrapPress[r+1]){
    const x=B[t],z=B[t+2],rho=Math.sqrt(x*x+z*z)
    const gain=wrapPress[r+1],gap=wrapPress[r]-rho
    if(gain*gap>0){
     const f=1+Math.abs(gain)*clamp(gap,-3.38,4.8)/rho
     B[t]*=f;B[t+2]*=f
    }
   }
   B[t+3]=lerp(src[j+5],m[k],w)
   B[t+4]=lerp(-src[j+6],m[k+1],w)
   B[t+5]=lerp(src[j+7],m[k+2],w)
  }
 }
 function poseSkull(M,lag,loose){
  const cushion=bedPresent()&&!loose&&!articulated(trunk.upper)
  if(face.eyeRevision!==shell.eyes){resample(shell.lid);shell.eyes=face.eyeRevision}
  if(face.mouthRevision!==shell.mouth){resample(shell.lip);shell.mouth=face.mouthRevision}
  const B=shell.buffer,open=face.jaw
  if(pool.ops){
   shell.matrix.set(M)
   pool.ops.poseHead(pos.byteOffset,norm.byteOffset,B.byteOffset,flow.byteOffset,flow.length,shell.matrix.byteOffset,
    shell.runs.byteOffset,shell.runs.length,lag,open,+cushion)
   return
  }
  const xx=M[0],xy=M[4],xz=M[8],yx=M[1],yy=M[5],yz=M[9],zx=M[2],zy=M[6],zz=M[10]
  const ox=M[12],oy=M[13],oz=M[14]
  for(let run=0,u=0;run<cranium.length;run+=3){
   const end=cranium[run+2]*3
   for(let k=cranium[run+1]*3;k<end;k+=3,u+=9){
    const dx=B[u]-B[u+6]*lag+(flow[k]||0),jaw=B[u+8]*open
    const dy=B[u+1]+B[u+7]*lag+jaw*1.88+(flow[k+1]||0),dz=B[u+2]-jaw*.86+(flow[k+2]||0)
    const a=B[u+3],b=B[u+4],c=B[u+5]
    const X=xx*dx+xy*dy+xz*dz+ox,Y=yx*dx+yy*dy+yz*dz+oy
    let Z=zx*dx+zy*dy+zz*dz+oz
    norm[k]=xx*a+xy*b+xz*c;norm[k+1]=yx*a+yy*b+yz*c;norm[k+2]=zx*a+zy*b+zz*c
    if(cushion&&Z< -24&&Z> -91&&overEdge(X,Y)<0)Z=-24-5*Math.tanh((-24-Z)/5)
    pos[k]=X;pos[k+1]=Y;pos[k+2]=Z
   }
  }
 }

 // Round off the onset of compression at the pads and blend back to
 // the unmodified shin. The toe and heel runs share this contact law.
 function cushion(x,y,z,by){
  const floor=footBed(x,y),gap=z-floor
  const old=-24-5*Math.tanh((-24-z)/5)
  return lerp(old,floor+.5*(gap+Math.sqrt(gap*gap+.044)),smooth(518,528,by))
 }
 function update(t,full,lidPreview=null,inside=null,bitePreview=false){
  const profile=simulation.profile
  profile?.mark('otherPose')
  simulation.skin?.flush?.()
  dyes.refresh()
  if(cutVersion!==dyes.cutVersion)fitCrown(visor,ribbon,silk)
  footwear?.restore()
  const unadorned=jewels?.restore()
  const uncinched=simulation.machine?.restoreSkin?.()||unadorned
  const unbound=simulation.bonds?.restore()||uncinched
  const restored=precision.restore()||unbound
  fabric.restore()
  showDetail.value=s.detail?1:0
  recoveryTint.value.set(waking.elapsed*.49,waking.shade)
  const paint=s.lipstick||null
  if(lastSkin!==(s.skinTone||'')||paint!==lastLip){
   lastSkin=s.skinTone||''
   lastLip=paint
   const gain=complexionGain(T,lastSkin)
   skinTint.value.set(gain.r,gain.g,gain.b,+!!lastSkin)
   lipDye.set(paint?.color||0)
   lipPaint.value.set(lipDye.r,lipDye.g,lipDye.b,(paint?.amount||0)*.01)
   lipFinish.value=(paint?.gloss||0)*.01
   const profile=lipProfile(paint)
   lipCurve.value.fromArray(profile.curve);lipEdge.value.fromArray(profile.edge)
   dentition.lining.setSkin(gain,lipDye,lipPaint.value.w,profile.edge)
  }
  neckTrace.value=s.collarMark||0
  fireActive.value=s.radiant?1:0
  if(s.radiant)fireDose.value.set(s.radiant)
  heatedFabric.value=s.heatedOutfit===s.outfit?1:0
  const fit=dressFit(s.outfit)
  full=fit.native
  garmentLayers.value.fromArray(fit.layers)
  const design=patternTag(fit)
  textile.update(fit,design)
  const simple=!design&&fit.layers[0]<=4&&fit.layers[1]<=4&&fit.layers[2]<=4&&fit.layers[3]<=4
  const program=simple?(full?'scan':'pattern'):'layers'
  if(program!==wardrobeProgram){wardrobeProgram=program;mat.needsUpdate=true}
  customDress.value=fit.up;lowerDress.value=fit.down;wardPalette.value=s.palette||0
  connect(full)
  const sweep=simulation.machine?.current
  if(uncut&&sweep?.engaged&&sweep.candidates)sections.anticipate(uncut,sweep.candidates,cutToken)
  const hot=typeof heatRevision!=='undefined'?heatRevision:0
  const ink=typeof inkRevision!=='undefined'?inkRevision:markRevision
  if(ink!==revision||hot!==heatStamp){
   revision=ink;heatStamp=hot
   stamp.needsUpdate=true
  }
  profile?.mark('clothing')
  for(const c of simulation.chains)prepare(c)
  profile?.mark('limbs')
  const f=faceState
  precision.step(t)
  eyes.update(inside);cranial.update(inside)
  face.update(lidPreview,bitePreview);eyes.poseRim(inside);dentition.pose(inside)
  profile?.mark('face')
  const frames=segmentPose.frames(rows),turning=frames!==rows
  const turnedHips=turning&&articulated(pelvisShift())
  const still=feet.unchanged(frames,rows),rFoot=feet.still(5),lFoot=feet.still(6)
  const turnedArms=turning&&articulated(trunk.upper)
  const rLeg=rightLeg.unchanged(rFoot,frames,turnedHips),lLeg=leftLeg.unchanged(lFoot,frames,turnedHips)
  const rRest=rightArm.unchanged(true,frames,turnedArms),lRest=leftArm.unchanged(true,frames,turnedArms)
  if(profile)profile.reused=+rRest+ +lRest+ +rLeg+ +lLeg
  // Local geometry may be reusable while its world transform is moving.
  // In that case still update contacts, accessories, BVHs and GPU ranges.
  const legRest=rLeg&&lLeg&&!turnedHips,armRest=rRest&&lRest&&!turnedArms
  const fingersRest=rRest&&lRest,activeHand=rRest?2:lRest?1:0
  if(!fingersRest)hands.update(geo.attributes.finger,activeHand)
  else if(!still){
   const pigment=geo.attributes.finger
   if(!pigment.updateRanges.length)pigment.addUpdateRange(4*feet.start,4*(feet.end-feet.start))
   pigment.needsUpdate=true
  }
  skull.updateMatrix()
  hairFrame.value.setFromMatrix4(skull.matrix)
  const M=segmentPose.head(skull.matrix.elements)
  const tilt=Math.atan2(spine.neck.x-314,230-spine.neck.y)
  const tc=Math.cos(tilt),ts=Math.sin(tilt)
  const loose=!!neckJoint.mark
  let topFrame,baseFrame
  if(loose){
   const u=neckLine-60,h=spine.head
   topFrame={origin:{x:M[12]+u*M[4],y:M[13]+u*M[5],z:M[14]+u*M[6]},
    c:Math.cos(h.turn),s:Math.sin(h.turn),cp:Math.cos(h.tilt),sp:Math.sin(h.tilt),twist:-h.roll}
   baseFrame={origin:{x:314+trunk.upper.x+ts*(230-neckLine),
    y:230+trunk.upper.y-tc*(230-neckLine),z:19+trunk.upper.z},c:tc,s:ts,cp:1,sp:0,twist:0}
  }
  const skirtL=hipMotion(5),skirtR=hipMotion(6)
  // The neutral lining also separates the posterior pleats from the
  // thigh. Switching back to the raw scan near rest exposed skin and
  // made the hem jump on the first millimetre of a drag. The stationary
  // path in project() only copies the pre-fitted reference.
  const drape=fit.skirt
  if(drape)skirt.prepare(skirtL,skirtR)
  profile?.mark('limbs')
  const lag=clamp(f.hair-f.orientation,-.25,.25)
  hair.advance(t,skull.matrix.elements,loose)
  profile?.mark('hair')
  poseSkull(M,lag,loose)
  ears.pose(M)
  profile?.mark('face')
  if(full||fit.hybrid)poseCloth(tc,ts,f.breath,drape)
  profile?.mark('clothing')
  let batched=0
  for(let run=0;run<ranges.length;run+=3){
   const type=ranges[run],end=ranges[run+2]
   if(type===7||type===8){
    const id=type-6
    if(!(id===1?rRest:lRest)){
     const parts=rig[id].parts
     poseDigits(ranges[run+1],end,frames[parts[parts.length-1].row][283])
    }
    continue
   }
   if(type===1&&!full&&!fit.hybrid||type===2&&rRest||type===6&&lRest||
      type===3&&rLeg||type===10&&lLeg||type===4&&rFoot||type===9&&lFoot)continue
   if(type===4||type===9){
    // These welded toe normals are fully reconstructed from triangles
    // after contact. The original scan normals are never blended in.
    const id=type===4?5:6,mark=rig[id].mark,bed=!turning||!articulated(limbBase(id))
    if(!mark&&feet.project(pos,bind,ranges[run+1],end,id,frames[id],turnedHips,cushion))continue
    for(let i=ranges[run+1],k=i*3;i<end;i++,k+=3){
     const y=bind[k+1]
     deform(point,i,id,y,frames[mark?segmentAt(id,y).row:id],fit.skirt)
     let z=point.z
     if(bed&&z< -24&&z> -91&&overEdge(point.x,point.y)<0)z=cushion(point.x,point.y,z,y)
     if(!turnedHips||mark&&y>=mark.y)z=floorContactZ(z)
     pos[k]=point.x;pos[k+1]=point.y;pos[k+2]=z
    }
    continue
   }
   let start=ranges[run+1]
   if(start<feet.start&&(type===2||type===6||type===3||type===10)){
    const id=region[start]
    if(!rig[id].mark){
     const next=Math.min(end,feet.start)
     const turned=turning&&articulated(limbBase(id)),bit=1<<id
     if(!(batched&bit)){
      if(profile&&pool.ops)profile.mark('body')
      if(pool.ops&&batch(id,frames[id],fit.skirt,turned))batched|=bit
      else poseShaft(start,next,frames[id],id<3,fit.skirt,turned)
      if(profile&&pool.ops)profile.mark('limbs')
     }
     start=next
    }
   }
   for(let i=start;i<end;i++){
    const k=i*3,j=i*8,id=region[i],x=rest[k],y=rest[k+1],z=rest[k+2],by=bind[k+1]
    let a=src[j+5],b=-src[j+6],c=src[j+7]
    let X,Y,Z,A,B,C
    if(id===0||id===3||y<165){
     const q=smooth(228,110,by),d=x<0?-1:1
     const pressure=samplePad(trunkPadding,x,(by-109)/116)
     const width=x*.964+d*pressure*Math.min(1,Math.abs(x)/27)
     X=314+tc*width-ts*(by-230)*q
     Y=230+(by-230)*tc+ts*width*q
     Z=z*(.94+.024*f.breath*q)+3+q*(2+f.breath)
     A=tc*a-ts*b;B=ts*a+tc*b;C=c
     // The skull is already in world space. Keep the collar in local
     // space until the garment and trunk are translated together below.
     const offset=id===0?trunk.upper:fixedBase
     X+=offset.x;Y+=offset.y;Z+=offset.z
     if(loose&&y<111&&!(id===0&&(by<neckLine||z<-26))){
      const q=1-smooth(95.12,111,y)
      const u=(y-95.12)*.955
      X=lerp(X,spine.neck.x+offset.x+tc*x*.956+ts*(110.7-neckLine-u),q)
      Y=lerp(Y,spine.neck.y+offset.y+ts*x*.956-tc*(110.7-neckLine-u),q)
      Z=lerp(Z,19+offset.z+z*.935,q)
     }else if(y<111){
      const q=loose?1:1-smooth(93,111,y)
      const mask=Math.abs(face.zone[i])
      if(mask>0){
       const k=i*3,m=face.surfaceNormals
       a=lerp(a,m[k],mask);b=lerp(b,m[k+1],mask);c=lerp(c,m[k+2],mask)
      }
      headOffset(point,i,x,y,z,lag)
      const dx=point.x,dy=point.y,dz=point.z
      const local=id===0?fixedBase:trunk.upper
      let hx=M[0]*dx+M[4]*dy+M[8]*dz+M[12]-local.x
      let hy=M[1]*dx+M[5]*dy+M[9]*dz+M[13]-local.y
      let hz=M[2]*dx+M[6]*dy+M[10]*dz+M[14]-local.z
      // Share head motion over the full neck while retaining the
      // original rest contour. Don't bend the jaw or the hanging hair.
      let motion=q
      if(!loose&&y>82&&z> -26&&z<16&&Math.abs(x)<24){
       // Distribute relative rotation over the actual cervical span,
       // including the part formerly in the rigid skull batch.
       const mask=neckSkinWeight(Math.abs(x),y,z)
       const w=mask*smooth(86.4,113.5,by)
       const axis=dy+60.3-230
       hx=lerp(hx,314+offset.x+tc*dx-ts*axis,w)
       hy=lerp(hy,230+offset.y+ts*dx+tc*axis,w)
       hz=lerp(hz,19+offset.z+dz,w)
       motion*=1-w
      }
      X=lerp(X,hx,q);Y=lerp(Y,hy,q);Z=lerp(Z,hz,q)
      A=lerp(A,M[0]*a+M[4]*b+M[8]*c,motion);B=lerp(B,M[1]*a+M[5]*b+M[9]*c,motion);C=lerp(C,M[2]*a+M[6]*b+M[10]*c,motion)
     }
    }
    if(id!==0&&id!==3){
     if(id<3&&y<152){X+=trunk.upper.x;Y+=trunk.upper.y;Z+=trunk.upper.z}
     // Use a rigid local palm frame for ring offsets. Stretch in the
     // compliant wrist bone must not turn a curved finger into a cone.
     const arm=id<3
     deform(point,i,id,by,frames[rig[id].mark?segmentAt(id,by).row:id],fit.skirt)
     // The welded hand stencil rebuilds these normals from its triangles.
     if(i>=hands.start){
      pos[k]=point.x;pos[k+1]=point.y;pos[k+2]=point.z
      continue
     }
     const {x:tx,y:ty,z:tz,r}=point
     const offset=local[k+1],co=offset?Math.cos(offset+r.twist):r.ct,si=offset?Math.sin(offset+r.twist):r.st
     const nx=a*co-c*si,nz=a*si+c*co,cp=r.cp,sp=r.sp
     const ax=nx*r.c+r.s*(sp*nz-cp*b),ay=nx*r.s-r.c*(sp*nz-cp*b),az=sp*b+cp*nz
     const w=arm&&y<152?Math.max(smooth(116,147,y+clamp(Math.abs(x)-45,-5,10)),rig[id].mark?smooth(rig[id].mark.y-9,rig[id].mark.y,by):0):1
     if(w===1){X=tx;Y=ty;Z=tz;A=ax;B=ay;C=az}
     else{X=lerp(X,tx,w);Y=lerp(Y,ty,w);Z=lerp(Z,tz,w);A=lerp(A,ax,w);B=lerp(B,ay,w);C=lerp(C,az,w)}
    }
    if(id!==3&&Z< -24&&Z> -91&&(!turning||!articulated(limbBase(id)))&&i<hands.start&&!(loose&&id===0)&&overEdge(X,Y)<0){
     Z=id===1||id===2?armCushion(X,Y,Z):id>=5&&by>518?cushion(X,Y,Z,by):-24-5*Math.tanh((-24-Z)/5)
    }
    // Only the last few surface millimetres of a pad can flatten on
    // the floor. Its proxy and the sole probes carry the actual load.
    // Attached rows of a turning pelvis are still in the carrier's
    // frame. Their floor projection belongs after segmentPose.finish.
    // A separated limb, on the other hand, already uses world space.
    if(id>=5&&(!turnedHips||rig[id].mark&&by>=rig[id].mark.y))Z=floorContactZ(Z)
    pos[k]=X;pos[k+1]=Y;pos[k+2]=Z
    norm[k]=A;norm[k+1]=B;norm[k+2]=C
   }
  }
  creaseLoad.value.set(foldShade(5,creaseR,deepR),foldShade(6,creaseL,deepL))
  if(!rLeg)foldLeg(5,turnedHips)
  if(!lLeg)foldLeg(6,turnedHips)
  profile?.mark('body')
  if(drape){skirt.project();profile?.mark('clothing')}
  if(!fingersRest)hands.normals(pos,norm,activeHand)
  if(!legRest)feet.normals(pos,norm)
  rightArm.apply(rRest);leftArm.apply(lRest)
  profile?.mark('limbs')
  // Fair the uncut armhole in the shoulder frame. Offsets of bands
  // below it must not enter the neighbour average across an open edge.
  const carrier=trunk.upper
  if(carrier.x||carrier.y||carrier.z)for(let i=0;i<trunkOffsets.length;i++){
   const k=trunkOffsets[i]
   pos[k]+=carrier.x;pos[k+1]+=carrier.y;pos[k+2]+=carrier.z
  }
  if(fit.blouse||fit.skirt)tailor.tissueMotion(pos,true,fit)
  if(fit.blouse)yoke(tc,ts,frames)
  if(full)tailor.steady(frames,s.outfit)
  profile?.mark('clothing')
  // A leg's stencil reads only that side of the original scan. Cache
  // the finished knee and inner thigh, before join and garment loads.
  relax(pos,norm,fit.blouse,fit.skirt,rLeg,lLeg,surfaceIndex.version)
  if(fit.blouse){
   const right=frames[1][128],left=frames[2][128],movingFrame=articulated(carrier)
   const a=smooth(.32,-.66,right.c*right.cp)*shoulderPlane(right.sp)
   const b=smooth(.32,-.66,left.c*left.cp)*shoulderPlane(left.sp)
   if(movingFrame||a||b){
    sleeveLimit??=sleeveStrain(rest,region.subarray(0,scanned),tris,scan.patches,pool)
    sleeveLimit(pos,movingFrame,a,b)
   }
  }
  rightLeg.apply(rLeg);leftLeg.apply(lLeg)
  const separate=trunk.parts.length
  if((fit.blouse||fit.skirt)&&(separate||!articulated(carrier)))for(let i=0;i<trunkOffsets.length;i++){
   const k=trunkOffsets[i]
   if(!separate&&pos[k+2]>=-24)continue
   const d=separate?bodyShift(bind[k+1]):carrier
   if(d!==carrier){
    pos[k]+=d.x-carrier.x;pos[k+1]+=d.y-carrier.y;pos[k+2]+=d.z-carrier.z
   }
   const z=pos[k+2]
   if(z>=-24||articulated(d)||seatMaterial(region[k/3],bind[k+1]))continue
   if(z> -91&&overEdge(pos[k],pos[k+1])<0)pos[k+2]=-24-4.65*Math.tanh((-24-z)/4.65)
   else if(z<wardFloorZ+3)pos[k+2]=floorContactZ(z)
  }
  profile?.mark('body')
  if(!full)tailor.pose(frames,tc,ts,f.breath,legRest)
  bottoms.pose(fit,frames,tc,ts)
  profile?.mark('clothing')
  neckSurface(M,tc,ts)
  for(const id of ids)if(growing[id]&&!rig[id].mark)regrow(id,growing[id].endY,full,frames)
  profile?.mark('body')
  sections.pose(frames,topFrame,baseFrame)
  profile?.mark('sections')
  if(turning)segmentPose.finish()
  seatContact.settle(fit.skirt)
  if(!turning&&!fit.skirt&&seatContact.stats.points)tailor.releaseCuffs(fit)
  // The digit capsules are in world space, including during a turn.
  if(!still)feet.shade(pos,norm,geo.attributes.finger,footR.value,footL.value)
  profile?.mark('body')
  const flowMoved=fabric.pose(t,fit)
  const pulled=precision.apply()
  const bonded=simulation.bonds?.pose(inside)
  const field=simulation.field?.pose(inside)
  const cinched=simulation.machine?.fitCollar?.(collarSurface)
  const pinched=jewels?.pose(t,inside,rows)||cinched||field||bonded||pulled||restored
  const weltMoved=footwear?.pressCuffs(norm,rows)
  footwear?.pose(t,rows,legRest&&!pinched&&!weltMoved)
  profile?.mark('clothing')
  if(sections.pieces.length)sections.follow(pinched,typeof actions==='undefined'?null:actions.grip,!!precision.current?.q.cap)
  fragments.pose(rows)
  profile?.mark('sections')
  nails?.update()
  profile?.mark('limbs')
  hair.pose(skull.matrix.elements,inside||neckJoint.body.gone,pinched,lag)
  shadeScalp(hair,!!pinched)
  profile?.mark('hair')
  brows.pose(inside||neckJoint.body.gone)
  skull.visible=!neckJoint.body.gone||!!inside
  profile?.mark('face')
  if(turning||trunk.bands.some(simulation.skin.projected))simulation.skin.capture(geo,sections,surfaceIndex)
  profile?.mark('projection')
  sections.windows.pose(inside)
  throat.update(inside)
  surfaceIndex.moved(armRest&&!pinched&&!flowMoved,legRest&&!pinched&&!weltMoved&&!flowMoved)
  profile?.mark('body')
  trims?.pose(fit)
  facings.pose(fit)
  tights?.pose(fit)
  profile?.mark('clothing')
  tissue.update(rows,markRevision,t)
  if(trims)tissue.clipFittings(trims.mesh.geometry,trims.anchors)
  tissue.clipFittings(facings.mesh.geometry,facings.pins,true)
  profile?.mark('wounds')
  organs.update(t,tilt,inside,tissue.stats.windows,tissue.stats.portals)
  profile?.mark('organPose')
  if(!inside)interior.refresh()
  profile?.mark('cavityMap')
  // The reserve for new section caps and the unused dress should not
  // consume bus bandwidth until the first triangle starts using them.
  const used=sections.stats.used?n+sections.stats.used:full?scanned:n
  // The two digit blocks are contiguous. Leave settled blocks resident
  // on the GPU. A hidden body (for example in the anatomy inspector)
  // can have unconsumed ranges, so always catch up on its next draw.
  const from=pinched||weltMoved||fragments.stats.cuts?used:legRest?feet.start:armRest?hands.start:used
  const to=pinched||weltMoved||fragments.stats.cuts?used:armRest?(scan.scalpStart??scanned):legRest?feet.end:used
  for(const attr of [geo.attributes.position,geo.attributes.normal]){
   if(attr.updateRanges.length){
    attr.clearUpdateRanges();attr.addUpdateRange(0,3*used)
   }else{
    attr.addUpdateRange(0,3*from)
    if(to<used)attr.addUpdateRange(3*to,3*(used-to))
   }
   attr.needsUpdate=true
  }
  // The near-room bound keeps empty-space ray tests cheap. Once a
  // piece travels outside it, include the whole walkable floor.
  geo.boundingSphere??=new T.Sphere(new T.Vector3(314,308,0),520)
  geo.boundingSphere.radius=movableTorso()?Math.hypot(wardHalf,wardHalf,wardPoseZ):520
 }
 function cuttingFrame(id,y,site){
  if(site?.lateral||site?.rootJoint){
   const root=!!site.rootJoint
   const sign=root?side(id):site.dir
   const f=cuttingFrame(3,root?126:151),down=new T.Vector3().crossVectors(f.u,f.n)
   if(root){
    f.o.addScaledVector(f.u,sign*34)
    f.u.copy(down).addScaledVector(cuttingFrame(3,126).u,.24*sign).normalize()
   }else{
    f.o.addScaledVector(f.u,sign*19.4).addScaledVector(f.n,22.1)
    f.u.addScaledVector(f.n,-sign*.175).normalize()
    f.n.copy(down)
   }
   return f
  }
  if(id===3){
   const d=bodyShift(y)
   const angle=Math.atan2(spine.neck.x-314,230-spine.neck.y)*footSoft(232,112,y)
   const c=Math.cos(angle),sn=Math.sin(angle)
   const o=bodyPoint(new T.Vector3(),d,314-sn*(y-230),230+c*(y-230),4)
   const u=bodyVector(new T.Vector3(),d,c,sn,0,false,y),n=bodyVector(new T.Vector3(),d,0,0,1,false,y)
   o.y*=-1;u.y*=-1;n.y*=-1
   return {o,u,n}
  }
  if(!id){
   const offset=y===vaultY?cranialLip:41.6
   const f=headPose()
   const o=new T.Vector3(),u=new T.Vector3(),n=new T.Vector3()
   placeHeadPoint(o,f,0,offset,0);placeHeadPoint(u,f,1,offset,0);placeHeadPoint(n,f,0,offset,1)
   u.sub(o);n.sub(o);o.y*=-1;u.y*=-1;n.y*=-1
   return {o,u,n}
  }
  const c=segmentAt(id,y),r=rows[c.row][Math.floor(y)]
  if(!r)return null
  const u=new T.Vector3(r.c,-r.s,0),n=new T.Vector3(r.s*r.sp,r.c*r.sp,r.cp)
  return {o:new T.Vector3(r.x,-r.y,r.z),
   u:u.clone().multiplyScalar(r.ct).addScaledVector(n,r.st),
   n:n.multiplyScalar(r.ct).addScaledVector(u,-r.st)}
 }
 return {mesh,skull,dyes,jewels,ears,brows,get accelerated(){return !!pool.ops},get meshBytes(){return pool.used},nails,trims,facings,tights,fabric,update,fitCrown,map,ink,get lastRevision(){return revision},sections,fragments,throat,surfaceIndex,tissue,precision,footwear,locks,hair,eyes,face,dentition,cranial,organs,cuttingFrame,connect,feet,vertexCount:n,scanned,pattern,tailor,seatContact,interior}
}

// Only smooth the small zones where skin and cloth were welded. Rebuild
// from the skinned pose on each frame, avoiding cumulative shrinkage.
function makeTransitions(rest,region,triangles,patches,bind,pool){
 const map=new Map(),rows=[],index=new Int32Array(region.length).fill(-1)
 for(let i=0;i<region.length;i++){
  const k=3*i,x=rest[k],y=rest[k+1],z=rest[k+2],d=Math.abs(x)
  const shoulder=y>109&&y<188&&d>29&&d<65
  const leg=region[i]>=5
  const knee=leg?Math.max(0,1-Math.abs(y-410)/28):0
  const elbow=(region[i]===1||region[i]===2)?Math.max(0,1-Math.abs(y-202)/23):0
  const joint=Math.max(elbow,knee)
  const medial=y>310&&y<435&&d<15&&leg
  if(!joint&&!shoulder&&!medial)continue
  const key=x+'/'+y+'/'+z+'/'+region[i]
  if(!map.has(key)){
   const join=medial?.34*clamp((15-d)/7,0,1):shoulder?.6*clamp((d-29)/10,0,1)*clamp((188-y)/18,0,1):0
   const weight=Math.max(join,.42*joint)
   map.set(key,rows.length)
   rows.push({k,copies:[],around:new Set(),weight,medial:medial||joint>0})
  }
  index[i]=map.get(key);rows[index[i]].copies.push(k)
 }
 for(const faces of [triangles,patches]){
  for(let i=0;i<faces.length;i+=3)for(let j=0;j<3;j++){
   const a=faces[i+j],b=faces[i+(j+1)%3]
   if(index[a]<0||index[b]<0||index[a]===index[b]||region[a]!==region[b])continue
   rows[index[a]].around.add(rows[index[b]].k)
   rows[index[b]].around.add(rows[index[a]].k)
  }
 }
 // Store the sparse stencil in contiguous arrays. The neighbours and
 // duplicate sets are topological; neither changes during a gesture.
 // No stencil crosses a region. After building adjacency we can skip
 // the knee and inner-leg passes without changing the upper half.
 rows.sort((a,b)=>Math.max(4,region[a.k/3])-Math.max(4,region[b.k/3]))
 const count=rows.length,tmp=pool.take(Float32Array,3*count)
 const copy=[],neighbors=[],offset=pool.take(Uint32Array,count+1),end=pool.take(Uint32Array,count+1)
 const ids=new Uint8Array(count),alpha=new Float64Array(2*count),active=pool.take(Float64Array,count)
 for(let i=0;i<count;i++){
  const {k,copies,around,weight,medial}=rows[i],id=region[k/3]
  ids[i]=id
  copy.push(...copies);neighbors.push(...around)
  offset[i+1]=copy.length;end[i+1]=neighbors.length
  if(around.size>=2){
   if(id!==3)alpha[i]=weight
   alpha[count+i]=weight*(medial?1:.74)
  }
 }
 const to=pool.take(Uint32Array,copy),from=pool.take(Uint32Array,neighbors)
 // After sorting, remap the representative vertices to packed offsets.
 const mid=pool.take(Float32Array,tmp.length),shading=pool.take(Float32Array,tmp.length)
 const weight=pool.take(Float64Array,count),dense=pool.take(Uint32Array,from.length)
 for(let i=0;i<count;i++)index[to[offset[i]]/3]=3*i
 for(let i=0;i<from.length;i++)dense[i]=index[from[i]/3]
 const split=ids.findIndex(id=>id>=5),upper=split<0?count:split
 const left=ids.indexOf(6),middle=left<0?count:left
 // The three filter sweeps use the same coefficients until a garment
 // or a joint boundary changes. A cut can also occur on a cached leg,
 // so refresh both halves together when the topology changes.
 let revision=-1
 function coefficients(top,bottom,version){
  if(revision===version)return
  revision=version
  for(let i=0;i<count;i++){
   const base=(ids[i]<5?top:bottom)?count:0
   const chain=rig[ids[i]],k=to[offset[i]]
   const t=chain?.mark&&chain.cuts.some(m=>Math.abs(m.y-bind[k+1])<36)?0:alpha[base+i]
   weight[i]=t/Math.max(1,end[i+1]-end[i]);active[i]=1-t
  }
 }
 function relax(pos,norm,first,limit){
  if(pool.ops){
   pool.ops.fairSkin(pos.byteOffset,norm.byteOffset,first,limit,offset.byteOffset,to.byteOffset,
    end.byteOffset,from.byteOffset,dense.byteOffset,active.byteOffset,weight.byteOffset,
    tmp.byteOffset,mid.byteOffset,shading.byteOffset)
   return
  }
  // The first pass reads both position and normal at each neighbour.
  // Keep the two extra position passes in the compact welded layout.
  // No island copies have to be touched until all three are complete.
  for(let i=first,j=3*first;i<limit;i++,j+=3){
   const k=to[offset[i]],lo=end[i],hi=end[i+1]
   const h=weight[i],q=active[i]
   let x=0,y=0,z=0,nx=0,ny=0,nz=0
   for(let m=lo;m<hi;m++){
    const f=from[m]
    x+=pos[f];y+=pos[f+1];z+=pos[f+2]
    nx+=norm[f];ny+=norm[f+1];nz+=norm[f+2]
   }
   tmp[j]=q*pos[k]+h*x;tmp[j+1]=q*pos[k+1]+h*y;tmp[j+2]=q*pos[k+2]+h*z
   shading[j]=q*norm[k]+h*nx;shading[j+1]=q*norm[k+1]+h*ny;shading[j+2]=q*norm[k+2]+h*nz
  }
  for(let pass=0;pass<2;pass++){
   const src=pass?mid:tmp,dest=pass?tmp:mid
   for(let i=first,k=3*first;i<limit;i++,k+=3){
    let x=0,y=0,z=0
    for(let m=end[i];m<end[i+1];m++){
     const f=dense[m];x+=src[f];y+=src[f+1];z+=src[f+2]
    }
    const h=weight[i],q=active[i]
    dest[k]=q*src[k]+h*x;dest[k+1]=q*src[k+1]+h*y;dest[k+2]=q*src[k+2]+h*z
   }
  }
  for(let i=first,m=3*first;i<limit;i++,m+=3){
   for(let j=offset[i];j<offset[i+1];j++){
    const k=to[j]
    pos[k]=tmp[m];pos[k+1]=tmp[m+1];pos[k+2]=tmp[m+2]
    norm[k]=shading[m];norm[k+1]=shading[m+1];norm[k+2]=shading[m+2]
   }
  }
 }
 // Each leg is an independent island. A still leg will restore its
 // cached positions and normals immediately after this filter.
 return (pos,norm,top,bottom,rRest,lRest,version)=>{
  coefficients(top,bottom,version)
  relax(pos,norm,0,rRest?upper:lRest?middle:count)
  if(rRest&&!lRest)relax(pos,norm,middle,count)
 }
}

// Correct only narrow or folded triangles left by the fused scan.
// Work in the circumferential tangent at fixed material height, with
// the same correction for every UV copy. No per-frame mesh traversal.
function regularizeKneeRings(tris,region,L,B,R,count){
 const rows=[],index=new Int32Array(count).fill(-1),seam=new Map(),slivers=[]
 for(let i=0,k=0;i<count;i++,k+=3){
  if((region[i]!==5&&region[i]!==6)||B[k+1]<331||B[k+1]>492)continue
  const key=R[k]+'/'+R[k+1]+'/'+R[k+2]
  if(!seam.has(key)){
   seam.set(key,rows.length)
   rows.push({k,adj:new Set(),copies:[],amount:0})
  }
  rows[index[i]=seam.get(key)].copies.push(k)
 }
 for(let j=0;j<tris.length;j+=3){
  const i=index[tris[j]],a=index[tris[j+1]],b=index[tris[j+2]]
  if(!(i>=0&&a>=0&&b>=0))continue
  const u=rows[i],v=rows[a],w=rows[b]
  u.adj.add(v.k).add(w.k);v.adj.add(w.k).add(u.k);w.adj.add(u.k).add(v.k)
  const p=u.k,q=v.k,t=w.k
  const x=L[q]-L[p],y=B[q+1]-B[p+1],z=L[q+2]-L[p+2]
  const X=L[t]-L[p],Y=B[t+1]-B[p+1],Z=L[t+2]-L[p+2]
  const nx=y*Z-z*Y,ny=z*X-x*Z,nz=x*Y-y*X
  const sum=x*x+y*y+z*z+X*X+Y*Y+Z*Z-x*X-y*Y-z*Z
  // The scan is wound before the render chart reverses Y.
  const score=-1.73205*(nx*L[p]+nz*L[p+2])/(Math.max(.0001,sum)*Math.max(3,Math.hypot(L[p],L[p+2])))
  if(score<.58)slivers.push([u,v,w])
  const d=footSoft(.53,.09,score)
  if(d>0){
   u.amount=Math.max(u.amount,d);v.amount=Math.max(v.amount,d);w.amount=Math.max(w.amount,d)
  }
 }
 for(const r of rows){
  const {k,adj,amount}=r
  if(!amount||adj.size<4)continue
  let x=0,z=0
  for(const q of adj){x+=L[q]-L[k];z+=L[q+2]-L[k+2]}
  const h=Math.max(.01,Math.hypot(L[k],L[k+2])),u=L[k]/h,v=L[k+2]/h
  r.delta=clamp((z*u-x*v)/adj.size*.51,-.8,.8)*amount
  r.dx=-v*r.delta;r.dz=u*r.delta
 }
 // Narrow strips left by the stitched scan can flip under an
 // otherwise orientation-preserving strain. Bound their signed area
 // in the tangent plane. Only slide around the ring, never across it.
 for(let pass=0;pass<3;pass++)for(const [u,v,w] of slivers){
  const a=u.k,b=v.k,c=w.k
  const q=(L[a]+L[b]+L[c])/3,r=(L[a+2]+L[b+2]+L[c+2])/3
  const h=Math.max(.1,Math.sqrt(q*q+r*r)),nx=q/h,nz=r/h
  const x=(L[b+2]-L[a+2]+(v.dz||0)-(u.dz||0))*nx-(L[b]-L[a]+(v.dx||0)-(u.dx||0))*nz
  const z=(L[c+2]-L[a+2]+(w.dz||0)-(u.dz||0))*nx-(L[c]-L[a]+(w.dx||0)-(u.dx||0))*nz
  const y=B[b+1]-B[a+1],t=B[c+1]-B[a+1]
  const target=.218*(x*x+y*y+z*z+t*t-x*z-y*t)
  const amount=clamp((target+y*z-x*t)/(2*(y*y+t*t-y*t)+.001),0,.2)
  if(!amount)continue
  for(const [p,g] of [[u,t-y],[v,-t],[w,y]]){
   p.dx=(p.dx||0)+nz*g*amount;p.dz=(p.dz||0)-nx*g*amount
  }
 }
 for(const r of rows)if(r.dx||r.dz)for(const k of r.copies){
  L[k]+=r.dx;L[k+2]+=r.dz
  B[k]+=r.dx;B[k+2]+=r.dz
 }
}
