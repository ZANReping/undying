"""A real touchscreen and pointer paint, sample, wash and reload the same line."""
from session import run, shot
from interactions import setup


def check(page, phone):
    label = 'phone' if phone else 'desktop'
    ev = page.evaluate
    user = page.context.new_cdp_session(page)
    page.set_default_timeout(100000)
    tap = page.touchscreen.tap if phone else page.mouse.click
    press = page.tap if phone else page.click

    def gesture(cmd, pt=None):
        if phone:
            user.send('Input.dispatchTouchEvent',dict(type='touch'+cmd,touchPoints=[
                dict(x=pt[0], y=pt[1], id=1)] if pt else []))
        elif cmd=='Start':
            page.mouse.move(*pt)
            page.mouse.down()
        elif cmd=='End':
            page.mouse.up()
        else:
            page.mouse.move(*pt)

    def frame():
        return ev("""()=>{
          place(291,442,201)
          const q=avatar.controls.hit(313.5,313.5)
          if(!q?.anchor||q.fabric)throw Error('leg surface not found')
          window.focus=q;window.t=2130
          window.peek=()=>{
            avatar.render(t+=27)
            return avatar.patient.ink.read(focus)
          }
          return screenAt(291,442)
        }""")
    mid=frame()
    assert ev("tools.length===26&&el('tools').children.length===26")
    ev("useTool(16);avatar.render(2016)")
    press('#workFold')
    press('[data-tone="#282643"]')
    ev("""()=>{
      for(const [k,v] of [['size',4],['opacity',100]]){
       const x=document.querySelector('[data-setting="'+k+'"]');x.value=v;x.dispatchEvent(new Event('input'))
      }
    }""")
    shot(page,label+'-nib')
    press('#workFold')
    x,y=mid
    now=ev('screenAt(291,442)')
    assert max(abs(x-now[0]),abs(y-now[1]))<.5, (mid,now)
    assert ev("document.elementFromPoint(...screenAt(291,442)).id==='target'")
    gesture('Start',[x-21,y+18])
    page.wait_for_function("avatar.workshop.active?.i===16", timeout=4000)
    gesture('Move',[x,y])
    page.wait_for_function("avatar.workshop.active?.length>1",polling=20)
    ev('peek()')
    gesture('Move',[x+22,y-15])
    gesture('End')
    ink=ev("peek()")
    assert ink[3]>230 and ink[2]>42 and ev("s.pain>0"),(ink,ev("[s.pain,s.inks]"))
    assert ev("avatar.patient.ink.read({...focus,back:!focus.back})[3]===0")
    ev("useTool(15);peek()")
    press('#workFold')
    press('[data-tone="#ff8b45"]')
    press('#workFold')
    tap(*mid)
    color=ev('peek()')
    shot(page,label+'-tint')
    assert color[0]>181 and color[2]<116,(color,ev("[s.inks,focus.x,focus.y,document.elementFromPoint(...screenAt(291,442)).id]"))
    press('#workPick')
    tap(*mid)
    assert ev("s.inks.length===2&&el('workPick').getAttribute('aria-pressed')==='false'")
    ev("useTool(17);peek()")
    press('#workFold')
    press('#workWash')
    press('#workFold')
    ev("document.querySelector('[data-setting=opacity]').value=100;document.querySelector('[data-setting=opacity]').dispatchEvent(new Event('input'))")
    gesture('Start',mid)
    ev("for(let j=0;j<8;j++)avatar.workshop.tick(t+=90,false);peek()")
    shot(page,label+'-wash')
    gesture('End')
    clear=ev("peek()")
    assert abs(ink[0]-clear[0])<=4 and clear[3]>230,(ink,clear,ev('s.inks.map(o=>[o.tool,o.alpha,o.wash])'))
    press('#workUndo')
    assert ev('peek()[0]>175')
    tap(*mid)
    assert ev('peek()[0]<52')
    ev('save()')
    page.reload()
    page.wait_for_function('ready',polling=50)
    setup(page)
    frame()
    assert ev("peek()[0]<52&&peek()[3]>220&&s.inks.length===3")
    print("OK",label,"pressure line, brush cover, sample, washing and reload",ink,color,clear)


run(check)
