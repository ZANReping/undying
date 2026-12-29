"""Real camera, touch targets and interrupted HUD transitions in the offline game."""
from session import run


def check(page, phone):
    page.set_default_timeout(65000)
    tap = page.tap if phone else page.click
    ev = page.evaluate
    name = 'phone' if phone else 'desktop'
    ev("""()=>{
      hud();place(286,316,885);useTool(0)
      window.rect=id=>el(id).getBoundingClientRect()
      window.frameStamp=()=>{
        roomFrame.resize()
        const cam=avatar.controls.camera,view=roomFrame.view(cam)
        return JSON.stringify([roomFrame.left,roomFrame.top,roomFrame.span,view.projectionMatrix.elements,
          ...point({clientX:innerWidth*.35,clientY:innerHeight*.71}),...screenAt(297,271,41)])
      }
      window.uncovered=id=>{
        const r=rect(id)
        return el(id).contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
      }
      window.atRest=async()=>{
        await new Promise(f=>requestAnimationFrame(()=>requestAnimationFrame(f)))
      }
    }""")
    before = ev("frameStamp()")
    tap('#foldSpeech')
    assert ev("s.speechFolded&&!s.faceFolded&&!el('line').offsetWidth")
    ev("say('最新消息')")
    tap('#foldFace')
    assert ev("""()=>{
      const old=JSON.parse(localStorage.getItem(key))
      return old.speechFolded&&old.faceFolded&&el('foldSpeech').getAttribute('aria-expanded')==='false'
    }""")
    tap('#toolFold')
    assert ev('s.folded&&el("quickTools").hidden') and ev("frameStamp()") == before
    page.keyboard.press('h')
    assert ev('!s.folded') and ev("frameStamp()") == before
    tap('#foldSpeech')
    assert ev("!s.speechFolded&&s.faceFolded&&el('line').textContent.includes('最新消息')")
    tap('#foldSpeech')
    sizes = [(320,568),(360,740),(390,844),(568,320),(844,390)] if phone else [(761,720),(900,512),(1440,900)]
    for w, h in sizes:
        page.set_viewport_size({'width': w, 'height': h})
        issues = ev("""async()=>{
          await atRest()
          const issues=[],stamp=frameStamp()
          if(rect('west').left!==0||rect('east').right!==innerWidth)issues.push('rail edge')
          for(const i of [0,12,16,17,5]){
            useTool(i)
            await atRest()
            for(const folded of [true,false]){
              toolbox.fold(folded)
              const title=rect('toolBar')
              const sameRow=innerWidth>=360||![16,17].includes(i)
              for(const key of ['foldFace','foldSpeech']){
                const a=rect(key)
                if(!uncovered(key))issues.push([i,key,'covered'])
                if(sameRow&&Math.abs(a.y-title.y)>.65)issues.push([i,key,'row'])
                if(a.bottom>title.top+.5&&a.right>title.left&&a.left<title.right)issues.push([i,key,'overlap'])
              }
              if(i===16||i===17){
                el('workFold').click()
                const opt=rect('workOptions')
                if(opt.top<0||opt.bottom>title.top||!uncovered('foldFace')||!uncovered('foldSpeech'))
                  issues.push([i,'palette'])
                el('workFold').click()
              }
              if(frameStamp()!==stamp)issues.push([i,'camera'])
            }
          }
          useTool(17)
          s.coma=true;s.health=0;hud()
          await atRest()
          for(const f of [false,true]){
            toolbox.fold(f)
            if(!uncovered('recover'))issues.push('recover')
            el('workFold').click()
            if(!uncovered('recover'))issues.push('recover with palette')
            el('workFold').click()
          }
          s.coma=false;s.health=100;hud();toolbox.fold(false);useTool(0)
          return issues
        }""")
        assert not issues, (w, h, issues)
    print('OK', name, 'independent folds, tool row, recovery, projection and picking', flush=True)

    # Sample the actual transition between endpoints without a wall-clock
    # assumption. Interrupt it while paused and verify continuity and cleanup.
    page.emulate_media(reduced_motion='no-preference')
    report = ev("""async()=>{
      s.motion=true;s.economy=false;hud()
      await atRest()
      const issues=[],stamp=frameStamp()
      for(const [selector,id,dim] of [['#toolFold','rack','width'],['#west .railToggle','west','height'],
        ['#east .railToggle','east','height'],['#foldFace','portraitDock','width'],['#foldSpeech','speech','width']]){
        const node=el(id),btn=document.querySelector(selector)
        const dimNow=()=>rect(id)[dim],start=dimNow()
        btn.click()
        const job=node.getAnimations().find(a=>a.effect.getKeyframes().some(k=>k[dim]!==undefined))
        if(!job){issues.push([id,'no motion']);btn.click();continue}
        job.pause();job.currentTime=job.effect.getTiming().duration*.31
        const mid=dimNow()
        if(Math.abs(mid-start)<2||frameStamp()!==stamp)issues.push([id,'midpoint',mid,start])
        btn.click()
        const reverse=dimNow()
        if(Math.abs(reverse-mid)>1)issues.push([id,'jump',mid,reverse])
        for(const job of document.getAnimations())if(isFinite(job.effect.getComputedTiming().endTime))job.finish()
        await atRest()
        if(Math.abs(dimNow()-start)>1||frameStamp()!==stamp||node.classList.contains('morphing'))issues.push([id,'stuck'])
      }
      for(const [trigger,id] of [['allTools','toolBoxPanel'],['clean','cleanPanel'],['toolName','toolDetails'],['help','dialog']]){
        for(const open of [true,false]){
          const panel=el(id)
          getComputedStyle(panel).display
          el(!open&&id==='dialog'?'close':trigger).click()
          getComputedStyle(panel).display
          const fade=panel.getAnimations().find(a=>a.transitionProperty==='opacity')
          if(!fade)issues.push([id,'missing fade',open])
          if(!open&&getComputedStyle(panel).pointerEvents!=='none')issues.push([id,'captures input on exit'])
          for(const job of document.getAnimations())if(isFinite(job.effect.getComputedTiming().endTime))job.finish()
          await atRest()
        }
      }
      return issues
    }""")
    assert not report, report
    for mode, economy in [('reduce', False), ('no-preference', True)]:
        page.emulate_media(reduced_motion=mode)
        assert ev("""eco=>{
          s.economy=eco;hud();toolbox.toggle()
          const ok=el('quickTools').hidden&&!el('rack').getAnimations().length&&
            !document.querySelector('.morphing')
          toolbox.toggle()
          return ok
        }""", economy)
    print('OK', name, 'interrupted transitions, panels, reduced motion and battery saver', flush=True)


if __name__ == '__main__':
    run(check)
