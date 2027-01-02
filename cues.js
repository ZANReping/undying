'use strict'
// One mono sample bank shared by all voices. Decoding never needs a live output
// device. The live context is created/resumed on a user gesture (including iOS).
const actionCues=(()=>{
 let buffer,loading,offset=0,output,ctx,serial=0,fireLoop=null
 let lastHurt=-Infinity,lastSwipe=-Infinity,seed=0x1aff59c1
 const previous=Object.create(null),live=new Set()
 const limit=matchMedia('(pointer:coarse)').matches?8:12
 function random(){
  // Do not consume the random sequence used by the simulation.
  seed=(Math.imul(seed,1664525)+1013904223)>>>0
  return seed/4294967296
 }
 async function decode(){
  const Decoder=window.OfflineAudioContext||window.webkitOfflineAudioContext
  const decoder=Decoder?new Decoder(1,1,24000):audio
  if(!decoder)throw Error('No decoder')
  const url=actionBank.url
  let bytes
  if(url.startsWith('data:')){
   const text=url.slice(url.indexOf(',')+1)
   if(Uint8Array.fromBase64)bytes=Uint8Array.fromBase64(text).buffer
   else{
    const raw=atob(text),b=new Uint8Array(raw.length)
    for(let i=0;i<b.length;i++)b[i]=raw.charCodeAt(i)
    bytes=b.buffer
   }
  }else{
   const res=await fetch(url,{priority:'low'})
   if(!res.ok)throw Error('Audio '+res.status)
   bytes=await res.arrayBuffer()
  }
  const pcm=await new Promise((ok,fail)=>decoder.decodeAudioData(bytes,ok,fail)?.then(ok,fail))
  const padding=pcm.duration-actionBank.ms/1000
  if(Math.abs(padding)>.14)throw Error('Mismatched action bank')
  // Some browser MP3 decoders retain the LAME/Xing priming samples.
  offset=padding>.04?1105/24000:0
  buffer=pcm
  return true
 }
 function prepare(){
  if(!s.sound||!window.AudioContext&&!window.webkitAudioContext)return
  return loading??=decode().catch(()=>false)
 }
 function wake(){
  if(!s.sound||document.hidden)return
  try{
   if(!audio||audio.state==='closed'){
    const AC=window.AudioContext||window.webkitAudioContext
    if(!AC)return
    audio=new AC({latencyHint:'interactive'})
   }
   if(audio.state==='suspended'||audio.state==='interrupted')audio.resume()?.catch(()=>{})
   if(ctx!==audio){
    if(ctx)hush()
    ctx=audio
    output=ctx.createGain()
    output.gain.value=.93
    output.connect(ctx.destination)
   }
   prepare()
   return output
  }catch{return null}
 }
 function prime(){
  if(s.sound&&ready&&(!audio||audio.state!=='running'))wake()
 }
 for(const event of ['pointerdown','touchend','keydown'])window.addEventListener(event,prime,{capture:true,passive:true})
 function fade(v,d=.022){
  if(!v||!live.delete(v))return
  const now=v.node.context.currentTime
  v.vol.gain.cancelScheduledValues(now)
  v.vol.gain.setTargetAtTime(0,now,d/4)
  v.node.stop(now+d)
 }
 function hush(voiceOnly=false){
  if(!voiceOnly){serial++;lastSwipe=-Infinity;fireLoop=null}
  lastHurt=-Infinity
  for(const v of live)if(!voiceOnly||v.voice)fade(v)
 }
 function pause(){
  hush()
  if(audio?.state==='running')audio.suspend()?.catch(()=>{})
 }
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
 window.addEventListener('pagehide',pause)

 function sound(name,gain,rate=1,delay=0,priority=1,loop=false){
  if(!buffer||!s.sound||document.hidden||!ctx||ctx.state==='closed')return
  if(live.size>=limit){
   let first
   for(const v of live)if(!first||v.priority<first.priority)first=v
   if(first.priority>priority)return
   fade(first,.009)
  }
  const clips=actionBank.takes[name],n=clips.length,last=previous[name]
  let j=n===1?0:Math.floor(random()*(last==null?n:n-1))
  if(n>1&&j>=last)j++
  previous[name]=j
  const [at,ms]=clips[j],start=offset+at/1000
  const node=ctx.createBufferSource(),vol=ctx.createGain()
  const when=ctx.currentTime+delay,voice=priority===3
  const v={node,vol,priority,voice}
  const pitch=voice?1:rate*(1+(random()-.5)*(loop?.018:.072))
  node.buffer=buffer
  node.playbackRate.value=pitch
  node.connect(vol).connect(output)
  node.onended=()=>{live.delete(v);node.disconnect();vol.disconnect()}
  live.add(v)
  if(loop){
   node.loop=true;node.loopStart=start;node.loopEnd=start+ms/1000
   vol.gain.value=0
   vol.gain.setTargetAtTime(gain,when,.028)
   node.start(when,start)
  }else{
   const end=when+ms/(1000*pitch)
   vol.gain.value=gain
   vol.gain.setValueAtTime(gain,end-(voice?.0455:.014))
   vol.gain.linearRampToValueAtTime(0,end)
   node.start(when,start)
   node.stop(end)
  }
  return v
 }

 function reaction(force){
  if(!s.hurtVoice||isDown()||neckJoint.mark||missingHemispheres()===2)return
  const now=ctx.currentTime
  const weight=clamp(force,0,1)
  if(now-lastHurt<1.08-.28*weight)return
  // Suppress retriggers through the breath tail. Check consciousness
  // only on attack so a HUD refresh cannot truncate a playing reaction.
  for(const v of live)if(v.voice)return
  if(sound('hurt',.193+.109*weight,1,.016+random()*.011,3))lastHurt=now
 }
 function stroke(i,q){
  if(!s.sound||!buffer||!wake())return
  if(ctx.currentTime-lastSwipe<(i===0?.166:.182))return
  lastSwipe=ctx.currentTime
  if(i===0)sound(q?.hair?'hair':q?.cloth?'fabric':'slice',.19,1.18)
  if(i===15)sound('paint',.186,1.04)
  if(i===24)sound('erase',.19,1.13)
 }
 function tool(i,q,result={}){
  if(!buffer)return false
  const hair=q?.hair,cloth=q?.cloth||q?.fabric,covered=hair||cloth
  const cut=result.cut,remove=result.remove,hold=result.held
  const impact=covered?.61:1
  // Use material contact for the tip. A mechanical actuator can still be
  // heard through fabric. Its release is independent of a successful split.
  if(covered&&(i<12&&i>=0||i===19||i===20)){
   sound(hair?([0,1,7,19].includes(i)?'snip':'hair'):([0,1,7,19].includes(i)?'rip':'fabric'),hair?.39:.36)
  }
  switch(i){
   case -3:sound('grip',.35);break
   case 0:
    if(!covered){
     sound('blade',.18,1.13)
     if(ctx.currentTime-lastSwipe>.092)sound('slice',.39,1.03,.024)
    }
    break
   case 1:
    if(!covered&&!cut)sound('pull',.42,.93)
    sound('grip',.16,1.18,.059)
    break
   case 2:
    sound('mallet',.43*impact,.91)
    sound('weight',.39*impact,.9,.008)
    break
   case 3:sound('arcs',.32*impact);sound('coil',.23,1.14,.014);break
   case 4:
    sound('drillOff',.31*impact,hold?.92:1.06)
    if(!covered)sound('pull',.26,.97,.053)
    break
   case 5:sound(hold?'click':'valve',.29*impact,.88);break
   case 6:sound('shot',.48);sound('rack',.24,1.09,.062);break
   case 7:
    sound('coast',cut?.21:.32*impact,1.53)
    if(!cut&&!covered)sound('slice',.33,.78)
    break
   case 8:sound('wrap',.31*impact);sound('strip',.23*impact,1.03,.083);break
   case 9:sound('cool',.32*impact);break
   case 10:sound('pop',.38*impact,.89);break
   case 11:sound('jet',.22*impact);sound('pop',.36*impact,1.13,.117);break
   case 12:sound('tweezer',.35,1.09);break
   case 13:sound('band',result.first?.21:.36,result.first?1.32:.93);break
   case 14:sound(result.bond?'stick':'tape',.3);break
   case 15:case 24:stroke(i,q);break
   case 16:case 17:break // held sounds, started and stopped by the active stroke
   case 18:sound('rod',.32,.76);break
   case 25:sound('rod',.22,.92);break
   case 19:
    sound('swing',.29,1.38)
    sound(cut?'chop':'cleave',.4*impact,.89,.058)
    if(!cut&&!covered)sound('slice',.35,.89,.084)
    break
   case 20:sound('whip',.39);sound('smack',.24*impact,1.18,.018);break
   case 21:sound('cord',.25,remove?1.17:.92);if(!remove)sound('tug',.22,1.19,.064);break
   case 22:sound('thread',.29,remove?.83:1.13);if(!result.first&&!remove)sound('cord',.15,1.36,.066);break
   case 23:sound(remove?'unclip':'clamp',.4);break
  }
  if(cut)sound(cut,cut==='snap'?.43:.56,cut==='break'?.91:1,i===19?.067:.013,4)
  if(result.hurt)reaction(result.hurt)
  return true
 }

 const motors={
  4:['drill',.24,.92],5:['burn',.31,.99],7:['saw',.247,.99],
  16:['ink',.134,.96],17:['flow',.31,.96]
 }
 function hold(i,q){
  if(!motors[i]||!wake())return null
  const [name,gain,base]=motors[i],start=ctx.currentTime,session=serial
  let loop,intro,stopped=false,last=-Infinity
  function begin(){
   if(!buffer||session!==serial||stopped||!s.sound)return
   if(i===5)intro=sound('valve',.24)
   if(i===7)intro=sound('start',.19,1.15)
   if(i===17)intro=sound('tip',.19)
   loop=sound(name,gain,base,0,5,true)
   drive(0,q)
  }
  function drive(depth,hit){
   if(!loop||!live.has(loop))return
   const t=ctx.currentTime
   if(t-last<.04)return
   last=t
   const pressure=Math.min(1,Math.max(0,depth||0))
   const resistance=hit?.hair?.23:hit?.fabric||hit?.cloth?.54:1
   const load=pressure*resistance
   const pitch=i===7?1.1-.22*load:i===4?1.07-.11*load:i===17?.92+.18*pressure:.9+.17*pressure
   const level=hit?gain*(.79+.25*load):i===5?gain*.5:0
   loop.node.playbackRate.setTargetAtTime(base*pitch,t,.055)
   loop.vol.gain.setTargetAtTime(level,t,.036)
  }
  if(buffer)begin()
  else prepare()?.then(begin)
  return {drive,stop(finish=false){
   if(stopped)return
   stopped=true
   fade(loop,.064);fade(intro,.034)
   if(finish&&session===serial&&loop&&i===17&&ctx.currentTime-start>.11)sound('drop',.16,.91)
  }}
 }
 // Reuse the bank's crossfaded burner loop. Its lifetime follows the
 // fire switch, independent of the occupant, damage ticks or open HUD.
 function hearth(m){
  if(!m?.fire||m.key!=='spit'||!s.sound||document.hidden){
   if(fireLoop){fade(fireLoop,.14);fireLoop=null}
   return
  }
  if(!fireLoop||!live.has(fireLoop)||ctx!==audio||ctx.state==='closed'){
   if(!wake()||!buffer)return
   fireLoop=sound('burn',.01,.81,0,5,true)
   if(!fireLoop)return
   fireLoop.heat=-1
  }
  const heat=clamp(m.heat,0,1)
  if(heat===fireLoop.heat)return
  fireLoop.heat=heat
  fireLoop.vol.gain.setTargetAtTime(.012+.204*Math.sqrt(heat)*(.65+.35*heat),ctx.currentTime,.12)
  fireLoop.node.playbackRate.setTargetAtTime(.81+.084*heat,ctx.currentTime,.16)
 }
 return {prepare,wake,hush,hold,stroke,tool,hearth}
})()
function continuousSound(i,q){return actionCues.hold(i,q)}
