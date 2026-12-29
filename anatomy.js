// A schematic internal frame fitted to the Y stations and transverse
// profiles of this particular mesh. All distances are in table units.
// The sampling ray comes from a surface point in the same bind space as
// the skin. No anatomy assets or rest poses from other characters.
function cutAnatomy(id,x,y,z,axisX,axisZ){
 const smooth=(a,b,t)=>{t=clamp((t-a)/(b-a),0,1);return t*t*(3-2*t)}
 const bulge=(h,span)=>Math.exp(-((y-h)**2)/(span*span))
 let cortex=Infinity,thickness=9,incidence=1
 if(limbs[id]){
  const d=side(id),arm=id<3
  const [cx,width]=profile(id,y)
  const u=d*(x-cx),v=z
  const aim=d*(axisX-cx),lens=Math.max(.01,Math.hypot(aim,axisZ))
  const dx=aim/lens,dz=axisZ/lens
  // Test the exposed arc of each bone, retaining the nearest cortex.
  // Widen at articulations, taper down each shaft, separate paired bones.
  function shaft(ox,oz,rx,rz=rx){
   const a=(u-ox)/rx,b=(v-oz)/rz,m=dx/rx,n=dz/rz
   const q=m*m+n*n,p=a*m+b*n,h=p*p-q*(a*a+b*b-1)
   if(h<0||q<.00001)return
   const t=(p-Math.sqrt(h))/q
   if(t>.37){
    // At a grazing angle the shaft is a tangent, not a vertical drop
    // from one vertex to the next. Resolve a narrow transition there.
    const coverage=smooth(0,.18,h/q)
    const z=t+(1-coverage)*Math.max(0,thickness-t)
    if(z<cortex){cortex=z;incidence=coverage}
   }
  }
  if(arm){
   const elbow=bulge(192,10.7),wrist=bulge(262,8.4)
   thickness=clamp(Math.hypot(aim,axisZ)*.91,2,11.4)
   if(y<=196.5){
    shaft(-.32,1.04-.65*elbow,2.6+2.67*elbow,2.26+2.18*elbow)
   }
   if(y>191&&y<266){
    const f=smooth(191,262,y),turn=smooth(199,241,y)
    shaft(1.76+.46*turn,-1.1+.82*turn,1.38+.53*elbow+.79*wrist,1.46+.78*elbow)
    shaft(-1.21-1.06*turn,.58+.92*f,1.18+.6*turn+1.14*wrist,1.34+.51*wrist)
   }
   if(y>=263){
    thickness=clamp(2.6+2.5*bulge(274,14),1.3,5)
    const k=clamp((y-266)/32,0,1)
    for(let j=-2;j<=2;j++)shaft(j*(2.08+1.66*k),-.7+.13*j*j,1.03+.58*wrist,1.31)
   }
  }else{
   const knee=bulge(392,16.4),ankle=bulge(516,9)
   thickness=clamp(lens*.95,4.8,25)
   if(y<396){
    shaft(.58+1.58*bulge(339,37),.94,4.33+5.45*knee,4.62+3.6*knee)
    if(y>381)shaft(-.18,10.6,6.12*bulge(392,12.3)+.1,2.12*knee+.21)
   }
   if(y>=391&&y<524){
    // The tibial crest sits toward the front and medial side. The
    // slender fibula is lateral and recedes behind the crest.
    const k=smooth(393,518,y),r=Math.min(width,14)
    shaft(-.14*r,.27*r+.76*bulge(453,44),3.27+3.5*knee+1.16*ankle,3.85+2.9*knee+.89*ankle)
    shaft(.44*r+.52,-1.17-1.25*(1-k),1.42+.87*knee+.89*ankle,1.32+ankle)
   }
   if(y>=518){
    const t=clamp((y-537)/36,0,1)
    thickness=clamp(8.1-t*4.7,2.4,8.1)
    if(y<=546)shaft(0,.5,5.03,5.24)
    else for(let j=-2;j<=2;j++)shaft(j*(2.74+1.2*t),6+t*21,1.55,2)
   }
  }
 }else if(id===0){
  const w=Math.abs(x-314)
  // Forehead, cheek and jaw do not occupy the eye sockets.
  const cavity=Math.abs(w-14)<9&&y>52&&y<67
  const face=smooth(28,66,y)*(1-smooth(78,97,y))
  thickness=y>96?7.3:5.7
  if(!cavity&&y<96)cortex=2.45+face*1.72+.51*Math.sin(y*.24)
  if(y>=96&&w<4)cortex=6
 }else{
  const w=Math.abs(x-314)
  thickness=13.45
  if(y<=187&&y>114&&w<36){
   // Paired bowed ribs stop at the costal margin. The centre of the
   // abdomen below the rib cage contains no synthetic long bone.
   const offset=y-119-.163*w+.0048*w*w
   const rib=offset-7.35*Math.round(offset/7.35)
   const arc=1-(rib/2.14)**2
   if(w<4.5&&y<164)cortex=5.04+.069*w*w
   if(arc>0&&w>3&&y<166+w*.59)cortex=7.14-1.83*Math.sqrt(arc)+1.2*Math.sin(.12*w)
   const extra=wallExtra(x,y,z)
   cortex+=extra
   thickness+=extra*.79
  }else if(y>=221&&y<265&&w>15&&w<40){
   const wall=7.6+.29*Math.abs(y-236)+.07*Math.abs(w-23)
   cortex=wall
  }
  if(z<0&&w<4.1&&y>111)cortex=4.4+1.11*Math.sin(.75*y)
 }
 return {cortex,thickness,incidence}
}
