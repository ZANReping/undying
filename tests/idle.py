"""Step the real animation loop with dialogs covering the room."""
import sys
import browser
from session import run

if '--meter' in sys.argv:
    browser.ENTRY += '?perf=1'


def check(page, phone):
    ev=page.evaluate
    page.set_default_timeout(65000)
    if '--meter' in sys.argv:
        stats=ev("""()=>{
          let t=performance.now()+70
          animate(t)
          animate(t+=810)
          animate(t+=810)
          const meter=el('frameMeter'),r=meter.getBoundingClientRect()
          const parent=el('bay').getBoundingClientRect()
          const bottom=el('camera').getBoundingClientRect().bottom
          return {ok:!meter.hidden&&r.width>0&&r.left>=parent.left&&r.right<=parent.right&&
                  r.top>=bottom-1&&r.bottom<parent.bottom&&getComputedStyle(meter).pointerEvents==='none',
                  text:meter.textContent,position:[r.left,r.top,r.width,r.height,bottom]}
        }""")
        print('Meter',stats,flush=True)
        assert stats['ok'] and 'P95 810 ms' in stats['text'] and 'NaN' not in stats['text'],stats
    else:
        assert not ev("!!el('frameMeter')")
    state=ev("""()=>{
      const frames=()=>avatar.renderer.info.render.frame
      let t=Math.max(performance.now(),lastFrame)+50
      const step=(count=1)=>{
       for(let i=0;i<count;i++)animate(t+=34)
      }
      const result={}
      step()
      openWardrobe({feet:true});el('pairOptions').children[0].click()
      step()
      const a=frames()
      step(24)
      result.idle=frames()-a
      el('pairOptions').children[2].click()
      step()
      result.changed=frames()>a&&avatar.patient.footwear.sides.every(v=>v.shoe?.key==='boots')
      const b=frames()
      el('dressView').pose.yaw+=.23;step()
      result.orbit=frames()>b
      el('finishFit').click()
      openCharacter('brows')
      step()
      const brow=frames(),browLag=simulation.lag
      step(9)
      result.studio=!!el('dressView').pose.macro&&frames()===brow&&
        simulation.last===t&&simulation.lag===browLag
      el('finishFit').click()
      step()
      result.resumed=frames()>b&&simulation.last===t&&!dialog.open
      settings()
      const c=frames(),lag=simulation.lag
      step(35)
      result.paused=frames()===c&&simulation.last===t&&simulation.lag===lag
      dialog.close();step()
      result.back=frames()>c&&simulation.lag<1000/60&&!avatar.renderer.domElement.hidden
      const shown=frames(),dropped=simulation.dropped
      Object.defineProperty(document,'hidden',{value:true,configurable:true})
      try{
       document.dispatchEvent(new Event('visibilitychange'))
       t+=12000
       step()
       result.hidden=frames()===shown&&simulation.last===0&&simulation.lag===0&&lastFrame===-1
      }finally{delete document.hidden}
      document.dispatchEvent(new Event('visibilitychange'))
      step()
      result.foreground=frames()>shown&&simulation.last===t&&simulation.steps===1&&simulation.dropped===dropped
      const camera=avatar.controls
      camera.state.distance=3380;camera.place()
      result.far=camera.camera.near
      camera.state.distance=132;camera.place()
      result.near=camera.camera.near
      return result
    }""")
    assert state=={'idle':0,'changed':True,'orbit':True,'studio':True,'resumed':True,'paused':True,
                   'back':True,'hidden':True,'foreground':True,'far':96,'near':1},state
    print('OK','phone' if phone else 'desktop','static wardrobe, redraw, pause, precision',state)


run(check)
