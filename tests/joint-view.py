"""Verify the local gesture motors and the overlaid skeleton in the model viewer."""
import base64
import sys
from pathlib import Path
from session import run


def check(page, phone):
    ev = page.evaluate
    page.set_default_timeout(120000)
    tag = 'touch' if phone else 'mouse'
    ev("""()=>{
      s.footwear=barePair()
      Object.assign(s,{motion:true,detail:true,sound:false,pain:0})
      for(let j=0;j<42;j++)simulate()
      openModel()
      window.viewTick=2000
      window.motors=(steps=30)=>{
        for(let j=0;j<steps;j++)simulate()
        const id=inspector.mode>4?inspector.mode:inspector.mode-2
        const e=rig[id].parts.at(-1).edges.at(-1)
        const row=el(e.foot?'footPoses':'handPoses')
        avatar.render(viewTick+=1230)
        const view=el('modelView'),ctx=view.getContext('2d')
        const data=ctx.getImageData(0,0,view.width,view.height).data
        let dots=0
        for(let k=0;k<data.length;k+=4)
          if(data[k]===149&&data[k+1]===235&&data[k+2]===220)dots++
        return {id,pose:e.foot?e.foot.pose:e.handPose,guide:inspector.bones,dots,
          fan:e.digits.map(r=>r.splay),bend:e.digits.map(r=>r.reduce((s,j)=>s+j.bend,0)),
          palm:e.arch.ray.map(r=>r.flex),
          buttons:[...row.children].map(b=>[b.scrollWidth-b.clientWidth,b.getAttribute('aria-pressed')]),
          fit:dialog.scrollWidth<=dialog.clientWidth&&dialog.scrollHeight<=dialog.clientHeight}
      }
    }""")
    def tap(locator):
        if phone:
            locator.tap()
        else:
            locator.click()

    def save(name):
        if '--shots' in sys.argv:
            uri = ev("el('modelView').toDataURL('image/jpeg',.977)")
            dest = Path(sys.argv[1]).parent/(tag+'-'+name+'.jpg')
            dest.write_bytes(base64.b64decode(uri.split(',')[1]))

    for mode in (3, 4, 5, 6):
        tap(page.locator('.views button').nth(mode))
        buttons = page.locator(('#handPoses' if mode < 5 else '#footPoses')+' button')
        if mode in (4, 6):
            tap(buttons.nth(0))
            tap(buttons.nth(6 if mode == 4 else 5))
        initial = ev('motors()')
        print(tag, 'view', mode, 'layout', initial['fit'], 'base',
              [round(v, 2) for v in initial['bend']])
        assert initial['fit'] and all(z[0] <= 1 for z in initial['buttons']), initial
        save(str(mode)+'-rest')
        if not initial['guide']:
            tap(buttons.nth(7))
        samples = {}
        for i in ([1, 2, 3, 4] if mode == 3 else [2]):
            tap(buttons.nth(i))
            state = ev('motors()')
            print(tag, mode, i, 'bend', [round(z, 2) for z in state['bend']], 'dots', state['dots'])
            assert state['guide'] and state['dots'] > 120
            assert state['pose'] == i and state['buttons'][i][1]=='true'
            samples[i] = state
            save(str(mode)+'-'+str(i))
            if mode==3 and i==3 and '--shots' in sys.argv:
                page.screenshot(path=Path(sys.argv[1]).parent/(tag+'-panel.png'))
        if mode == 3:
            def spread(n):
                return abs(samples[n]['fan'][3] - samples[n]['fan'][0])
            assert spread(3)>spread(1)+.14
            assert max(samples[2]['bend'])>max(samples[1]['bend'])+.72
            assert abs(samples[2]['palm'][3])>abs(samples[2]['palm'][0])+.05
            assert samples[4]['bend'][0] > samples[4]['bend'][2]+.56
        tap(buttons.nth(7))
        assert not ev('inspector.bones')
        last = ev('motors(5)')
        assert last['dots']<30
        save(str(mode)+'-plain')
        if mode == 5:
            tap(buttons.nth(6))
            ev('motors(5)')
            save('medial')
    page.locator('#close').click()
    page.wait_for_function("!dialog.open && !inspector.bones && [1,2,5,6].every(id=>{const e=rig[id].main.edges.at(-1);return !e.handPose&&!e.foot?.pose})")
    print('OK', tag, 'guide, independent poses, layout and release')


if __name__ == '__main__':
    run(check)
