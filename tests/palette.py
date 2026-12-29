"""Inspect the six tool palettes in portrait and landscape at both range ends."""
from session import run, shot


def check(page, phone):
    page.set_default_timeout(100000)
    sizes = [
        (390,844),(320,620),(360,768),(419,900),(844,390),(740,360),
        (768,1024),(1320,900),(375,667),(568,320),(640,360),(667,375),
        (812,375),(390,700),(320,550),(1024,768),(820,1180),(460,590)
    ]
    for width, height in sizes:
        page.set_viewport_size(dict(width=width, height=height))
        report = page.evaluate("""()=>{
          const issues=[],box=el('workbench'),bay=el('bay').getBoundingClientRect()
          const rect=e=>e.getBoundingClientRect()
          for(let i=13;i<=18;i++){
            useTool(i)
            const r=rect(box)
            if(!r.width||r.right>=bay.x+bay.width/2||r.bottom>bay.bottom)issues.push([i,'panel',r.right,r.bottom,bay])
            if(document.elementFromPoint(bay.x+bay.width/2,bay.y+bay.height/2)!==target)issues.push([i,'centre'])
            const portrait=rect(el('portrait'))
            if(portrait.height && r.bottom>portrait.top+1)issues.push([i,'portrait',portrait.top,r.bottom])
            const b=box.querySelector('b')
            if(b.scrollWidth>b.clientWidth+1)issues.push([i,'title',b.scrollWidth,b.clientWidth])
            for(const control of box.querySelectorAll('button,input[type="range"]')){
              const q=rect(control)
              if(q.width&&(q.x<r.left||q.right>r.right||q.width<12))issues.push([i,control.dataset.setting||control.textContent,Math.round(q.width)])
              if(control.type==='range'){
                const out=control.nextElementSibling
                for(const value of [control.min,control.max]){
                  control.value=value
                  control.dispatchEvent(new Event('input'))
                  if(out.clientWidth&&out.scrollWidth>out.clientWidth+2)issues.push([i,'out',out.textContent,out.scrollWidth,out.clientWidth])
                }
              }
            }
            if(el('workOptions').scrollHeight>el('workOptions').clientHeight+2)issues.push([i,'scroll',el('workOptions').scrollHeight,el('workOptions').clientHeight])
            // Use a two-digit pin count and a fully unlocked drawer.
            const title=document.querySelector('.section-title')
            el('pinCount').textContent='19'
            el('count').textContent='19 / 19'
            if(title.scrollWidth>title.clientWidth+1)issues.push([i,'title overflow',title.scrollWidth,title.clientWidth])
            if(box.scrollWidth>box.clientWidth+1)issues.push([i,'overflow',box.scrollWidth,box.clientWidth])
            el('workFold').click()
            if(!el('workOptions').hidden)issues.push([i,'fold'])
            el('workFold').click()
          }
          return issues
        }""")
        assert not report, (width, height, report)
        if width in (320,844,740,568,1320):
            shot(page, 'palette-'+str(width))
    print('OK', 'touch' if phone else 'mouse', len(sizes), 'viewports, 6 palettes, both slider limits, fold and centre')


run(check)
