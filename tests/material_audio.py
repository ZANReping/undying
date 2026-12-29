"""Render the game's contact effects into memory. No output device required."""
import os
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright
from browser import launch_page

source = Path(sys.argv[1]).read_bytes()
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM"), args=["--enable-unsafe-swiftshader"])
    p, errors = launch_page(browser, source, touch_gl=True)
    result = p.evaluate("""async()=>{
      const rate=44100,table=[]
      function reset(){
        audio=new OfflineAudioContext(1,rate*.6,rate)
        // Offline rendering has one explicit start instead of autoplay.
        audio.resume=async()=>{}
      }
      async function render(){
        const a=(await audio.startRendering()).getChannelData(0)
        let power=0,diff=0,peak=0,tail=0
        for(let j=1;j<a.length;j++){
          power+=a[j]*a[j];diff+=(a[j]-a[j-1])**2
          peak=Math.max(peak,Math.abs(a[j]))
          if(j>rate*.575)tail=Math.max(tail,Math.abs(a[j]))
        }
        if(!Number.isFinite(power)||peak>1||tail>1e-5)throw Error([peak,power,tail])
        return {peak,rms:Math.sqrt(power/a.length),colour:diff/(power||1)}
      }
      const skin={p:3,cloth:false,fabric:false,hair:false},
            cloth={p:3,cloth:true,fabric:true,hair:false},
            hair={p:0,hair:true,cloth:false}
      reset();s.sound=false
      sfx(1,hair);sfx(7,cloth)
      if(continuousSound(5,hair)||(await render()).peak)throw Error('Mute failed')
      s.sound=true
      for(const layer of [skin,cloth,hair]){
        const row=[]
        for(let i=0;i<12;i++){
          reset();sfx(i,layer)
          row.push(await render())
        }
        table.push(row)
      }
      reset();sfx(-3)
      const grip=await render()
      // End two motorized tools during ramp-up, and drive each through
      // successive contact surfaces before shutting it down.
      for(const i of [5,7]){
        for(const hit of [skin,cloth,hair]){
          reset()
          const motor=continuousSound(i,hit)
          const suspended=audio.suspend(.18)
          const mixed=render()
          await suspended
          motor.drive(.57,hair);motor.drive(.63,cloth);motor.drive(.75,skin)
          motor.stop()
          await OfflineAudioContext.prototype.resume.call(audio)
          if((await mixed).rms<.001)throw Error('Motor was silent')
          reset()
          continuousSound(i,hit).stop()
          if((await render()).tail)throw Error('Unstopped oscillator')
        }
      }
      return {table,grip}
    }""")
    assert not errors, errors
    skin, cloth, hair = result['table']
    assert result['grip']['peak'] > 0
    for row in (skin, cloth, hair):
        assert all(a['rms'] > .0001 for a in row)
    for i in [0, 1, 5, 7, 8, 9, 10, 11]:
        assert hair[i]['colour'] > 1.4*cloth[i]['colour'], (i, hair[i], cloth[i])
    print('OK  36 contact effects and grip, sample peak',
          round(max(a['peak'] for row in result['table'] for a in row), 3))
    print('OK  fabric and hair spectral balance, mute, rapid and mid-loop cancellation')
    browser.close()
