"""Exercise the compiled cues without speakers, network or user gestures."""
from pathlib import Path
import os
import sys
from playwright.sync_api import sync_playwright
from browser import launch_page

source = Path(sys.argv[1]).read_bytes()
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'), args=['--enable-unsafe-swiftshader'])
    p, errors = launch_page(b, source, touch_gl=True)
    info = p.evaluate("""async()=>{
      const fail=why=>{throw Error(why)}
      const rate=24000,skin={p:3},voices=[],tools=[],loops=[],splits=[],takes=[]
      if(!initial().sound||!s.hurtVoice)fail('missing enabled audio on new game')
      s.sound=true // launch_page mutes unrelated UI interactions
      if(!await actionCues.prepare())fail('sample decode')
      for(const [id,parts] of Object.entries(actionBank.takes)){
        for(const [start,length] of parts){
          if(length<=0||start+length>actionBank.ms)fail('clip bounds '+id)
          takes.push([id,start,length])
        }
      }
      const proto=AudioBufferSourceNode.prototype,begin=proto.start,stop=proto.stop
      let events=[]
      proto.start=function(when,offset,...args){
        events.push({node:this,when,offset,loop:this.loop})
        return begin.call(this,when,offset,...args)
      }
      proto.stop=function(when){
        const e=events.find(v=>v.node===this)
        if(e)e.end=when
        return stop.call(this,when)
      }
      function reset(){
        actionCues.hush()
        audio=new OfflineAudioContext(1,rate*2,rate)
        audio.resume=async()=>{}
        actionCues.wake()
        events=[]
      }
      async function render(motor=null){
        const hold=motor&&audio.suspend(.21)
        const done=audio.startRendering()
        if(hold){
          await hold
          motor.drive(.93,skin);motor.stop(true)
          await OfflineAudioContext.prototype.resume.call(audio)
        }
        const pcm=(await done).getChannelData(0)
        let late=0,peak=0,tail=0,last=0
        for(let j=0;j<pcm.length;j++){
          const v=Math.abs(pcm[j])
          if(!Number.isFinite(v))fail('bad audio')
          peak=Math.max(peak,v)
          if(v>.0001)last=j
          if(j>.25*rate)late=Math.max(late,v)
          if(j>1.96*rate)tail=Math.max(tail,v)
        }
        if(tail>1e-5||peak>1)fail('audio range '+[tail,peak])
        return {peak,late,last:last/rate}
      }
      for(let i=0;i<26;i++){
        reset()
        const motor=continuousSound(i,skin)
        if(motor)loops.push(i)
        sfx(i,skin,{held:!!motor})
        const {peak}=await render(motor)
        if(!(peak>.0005)||!events.length)fail('missing tool '+i)
        if(motor&&!events.some(e=>e.loop&&e.end>=.25))fail('early stop '+i)
        tools.push(peak)
      }
      for(const cut of ['snap','break','soft']){
        reset()
        sfx(17,skin,{cut})
        const {peak}=await render()
        if(!events.length||peak<.0005)fail('missing cut '+cut)
        splits.push(cut)
      }
      for(let k=0;k<6;k++){
        reset()
        const hit=()=>sfx(17,skin,{hurt:.63})
        hit();hit();hit()
        const v=events[0]
        if(events.length!==1||Math.abs(v.end-v.when-.55)>.00001||v.node.playbackRate.value!==1)fail('truncated or retriggered voice')
        if(k&&voices.at(-1).clip===v.offset)fail('repeat voice')
        const data=await render()
        if(data.peak<.005||data.last<.23)fail('missing tail '+JSON.stringify(data))
        voices.push({...data,clip:v.offset})
      }
      for(const mute of ['sound','hurtVoice','coma']){
        reset()
        const value=s[mute]
        s[mute]=mute==='coma'
        sfx(17,skin,{hurt:1})
        if(events.length||(await render()).peak)fail('mute '+mute)
        s[mute]=value
      }
      reset()
      const motor=continuousSound(7,skin)
      sfx(17,skin,{hurt:.7})
      actionCues.hush(true)
      if(!events.some(e=>e.loop&&!e.end))fail('voice switch stopped motor')
      actionCues.hush()
      if(events.some(e=>!e.end))fail('missed active sample')
      return {samples:takes.length,groups:Object.keys(actionBank.takes).length,tools:tools.length,loops,splits,voices:voices.map(v=>v.last.toFixed(3))}
    }""")
    assert not errors, errors
    assert info['tools'] == 26 and info['loops'] == [4,5,7,16,17], info
    print('OK offline bank, continuous, reactions and mute', info)
    b.close()
