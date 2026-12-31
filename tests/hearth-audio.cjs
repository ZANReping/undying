// Run the production sound scheduler and cue sheet against a virtual
// audio clock. No playback device, DOM or external fetch is needed.
const assert=require('node:assert/strict')
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path')
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8')
const events={},starts=[]
const listen=(name,fn)=>events[name]=fn
function parameter(){
 return {value:1,ramps:[],cancelScheduledValues(){},
  setTargetAtTime(level,t,k){
   assert([level,t,k].every(Number.isFinite)&&k>0)
   this.ramps.push([level,t,k]);this.value=level
  }}
}
const connector={connect(next){this.target=next;return next},disconnect(){this.target=null}}
class AudioContext{
 state='running'
 currentTime=0
 destination={}
 suspend(){this.state='suspended'}
 resume(){this.state='running'}
 createGain(){return {...connector,gain:parameter()}}
 decodeAudioData(bytes,ok){ok({duration:ctx.bank.ms/1e3})}
 createBufferSource(){
  return {...connector,context:this,playbackRate:parameter(),
   start(t,offset){this.startAt=t;this.offset=offset;starts.push(this)},
   stop(t){assert.equal(this.end,undefined);this.end=t}}
 }
}
const ctx=vm.createContext({
 window:{AudioContext,addEventListener:listen},document:{addEventListener:listen,hidden:false},
 matchMedia:()=>({matches:true}),s:{sound:true},audio:null,
 clamp:(v,lo,hi)=>Math.min(hi,Math.max(lo,v)),
 fetch:async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(0)})
})
vm.runInContext([read('cue-bank.js'),read('cues.js'),'this.cues=actionCues;this.bank=actionBank'].join('\n'),ctx)
async function test(){
 const cues=ctx.cues,m={key:'spit',fire:false,heat:0}
 cues.hearth(m)
 assert(!ctx.audio)
 m.fire=true
 cues.hearth(m)
 assert(await cues.prepare())
 const [[at,ms]]=ctx.bank.takes.burn
 for(let i=0;i<900;i++){
  ctx.audio.currentTime=i/60
  m.heat=Math.min(1,i/125)
  if(i===300)cues.hush(true)
  cues.hearth(m)
 }
 assert.equal(starts.length,1)
 const n=starts[0],power=n.target.gain
 assert(n.loop&&n.end==null&&n.offset===n.loopStart&&n.loopStart===at/1000)
 assert(Math.abs(n.loopEnd-n.loopStart-ms/1000)<1e-6)
 assert(power.value>.2&&n.playbackRate.value>.87)
 assert(power.ramps.length<=128,'steady fire rescheduled a gain ramp per frame')
 const full=power.value
 m.heat=.25;cues.hearth(m)
 const low=power.value
 m.heat=.6;cues.hearth(m)
 assert(0<low&&low<power.value&&power.value<full)
 m.heat=1;cues.hearth(m)
 assert.equal(power.value,full)
 assert.equal(starts.length,1,'live power change restarted the loop')
 m.fire=false;cues.hearth(m)
 assert(n.end>ctx.audio.currentTime&&power.value===0)
 m.fire=true;cues.hearth(m)
 assert.equal(starts.length,2)
 n.onended();cues.hearth(m)
 assert.equal(starts.length,2,'a previous loop stopped the new one')
 ctx.document.hidden=true;events.visibilitychange()
 cues.hearth(m)
 assert.equal(ctx.audio.state,'suspended')
 assert(starts[1].end&&starts.length===2)
 ctx.document.hidden=false;cues.hearth(m)
 assert(starts.length===3&&ctx.audio.state==='running')
 ctx.s.sound=false;cues.hush();cues.hearth(m)
 assert(starts[2].end&&starts.length===3)
 ctx.s.sound=true;cues.hearth(m)
 ctx.audio.state='closed';cues.hearth(m)
 assert(starts.length===5&&starts[3].end&&ctx.audio.state==='running')
 cues.hearth(null)
 assert(starts[4].end,'stowed furnace still audible')
 console.log('PASS hearth, single 15 s loop, ignition, fade, visibility, mute, audio replacement, storage')
}
test().catch(e=>{console.error(e);process.exitCode=1})
