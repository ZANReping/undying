"""Inspect the seven tool palettes in portrait and landscape at both range ends."""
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
          const issues=[],box=el('workbench'),rect=e=>e.getBoundingClientRect()
          roomFrame.resize()
          for(const i of [13,14,15,16,17,18,24]){
            useTool(i)
            const row=rect(el('toolBar')),tog=el('workFold')
            if(!row.width||row.right>innerWidth+.5||row.left<-.5||row.bottom>innerHeight||!el('workOptions').hidden)
              issues.push([i,'bar',row.width,row.right,row.bottom])
            const aim=rect(renderArea)
            if(document.elementFromPoint(innerWidth/2,aim.y+aim.height/2)!==target)issues.push([i,'centre'])
            tog.click()
            const opt=el('workOptions'),r=rect(opt)
            if(r.x<-.1||r.right>innerWidth+.5||r.top<0||r.bottom>row.y||r.height<60)
              issues.push([i,'panel',r.x,r.right,r.y,r.bottom,row.y])
            if(opt.scrollWidth>opt.clientWidth+2)issues.push([i,'clipped',opt.scrollWidth,opt.clientWidth])
            for(const control of box.querySelectorAll('button,input[type="range"]')){
              const q=rect(control),bounds=opt.contains(control)?r:row
              if(q.width&&(q.x<bounds.left-1||q.right>bounds.right+1||q.width<17))
                issues.push([i,control.dataset.setting||control.innerText,q.x,q.width])
              if(control.type==='range'){
                const out=control.nextElementSibling
                for(const value of [control.min,control.max]){
                  control.value=value
                  control.dispatchEvent(new Event('input'))
                  if(out.clientWidth&&out.scrollWidth>out.clientWidth+2)issues.push([i,'out',out.textContent,out.scrollWidth,out.clientWidth])
                }
              }
            }
            const tones=Array.from(opt.querySelectorAll('[data-tone]'),rect)
            if(tones.length&&(!tones.every(b=>b.width>=20&&Math.abs(b.width-b.height)<1)||tones.length!==8))
              issues.push([i,'tones',tones.map(b=>b.width)])
            tog.click()
            if(!opt.hidden)issues.push([i,'fold'])
          }
          return issues
        }""")
        assert not report, (width,height,report[:8])
        if width in (320,844,740,568,1320):
            page.evaluate("useTool(17);el('workFold').click()")
            shot(page, 'palette-'+str(width))
            page.evaluate("el('workFold').click()")
    print('OK', 'touch' if phone else 'mouse', len(sizes), 'viewports, 7 palettes, both slider limits, fold and centre')


run(check)
