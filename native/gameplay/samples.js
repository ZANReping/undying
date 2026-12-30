// Only adapt the automatic touch preset. Do not mistake a 30 Hz cap,
// a solver spike, idle pacing or a loading frame for sustained GPU load.
function sampleController(touch){
 let reduced=false,over=0,under=0
 return (settings,interval,active,gpu)=>{
  const fixed=settings.economy||settings.quality==='light'?1:
   settings.quality==='sharp'||!touch?4:settings.far===false?2:0
  if(fixed){over=under=0;reduced=false;return fixed}
  if(!reduced){
   over=active&&gpu&&interval>29?over+1:Math.max(0,over-2)
   if(over>=12){reduced=true;over=0}
  }else{
   under=active&&interval<21?under+1:0
   if(under>=90){reduced=false;under=0}
  }
  return reduced?1:2
 }
}
