let audio
 // Platform plays the bank, including overlapping and looped clips.
 let voiceId=0
 const sendSound=event=>globalThis.__audio?.(JSON.stringify(event))
 ctx={get currentTime(){return performance.now()*.001}}
 buffer=true
 function prepare(){}
 function wake(){return s.sound&&!document.hidden}
 function fade(v,d=.022){
  if(v&&live.delete(v))sendSound({type:'stop',id:v.id,fade:d})
 }
