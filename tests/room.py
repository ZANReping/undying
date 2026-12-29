"""Move equipment into the new area and recover the saved layout."""
from session import run, shot
from interactions import setup


def check(page, phone):
    ev = page.evaluate
    page.set_default_timeout(60000)
    label = 'phone' if phone else 'desktop'
    user = page.context.new_cdp_session(page)

    def tap(key):
        if phone:
            page.tap('#' + key)
        else:
            page.click('#' + key)

    def pointer(cmd, p=None):
        if phone:
            user.send('Input.dispatchTouchEvent', dict(type='touch'+cmd, touchPoints=[
                dict(x=p[0], y=p[1], id=1)] if p else []))
        elif cmd == 'Start':
            page.mouse.move(*p)
            page.mouse.down()
        elif cmd == 'End':
            page.mouse.up()
        else:
            page.mouse.move(*p)

    tap('roomView')
    assert ev("""()=>{
     renderFigure(1600)
     window.tray=avatar.ward.fixtures.byName.supply
     return avatar.controls.state.distance>3000&&el('bay').classList.contains('roomMap')
    }""")
    shot(page,label+'-ward')
    start=ev('screenAt(tray.x,tray.y,0)')
    pointer('Start',start)
    assert ev('avatar.controls.carrying===tray'),ev('avatar.controls.carrying?.label')
    for xy in [[-100,332],[-256,330],[-256,593],[-256,824]]:
        pointer('Move',ev('p=>screenAt(...p)',xy))
    page.wait_for_function('tray.y>690',polling=35)
    pointer('End')
    assert ev('tray.x<-147&&!el("layoutHome").hidden&&s.layout.supply.length===2')
    origin=ev("s.layout.supply")
    assert ev("""()=>{
     renderFigure(1640)
     const ids=['drag','orbit','camera','roomView','layoutHome','homeView','log']
     const boxes=ids.map(el).filter(n=>n?.offsetWidth).map(n=>n.getBoundingClientRect())
     return boxes.every((a,i)=>boxes.slice(i+1).every(b=>a.right<=b.left+.5||b.right<=a.left+.5||
      a.bottom<=b.top+.5||b.bottom<=a.top+.5))
    }""")
    shot(page,label+'-new-parking')
    tap('homeView')
    assert ev("renderFigure(1692);avatar.controls.state.distance<2000&&!el('bay').classList.contains('roomMap')")
    page.reload()
    page.wait_for_function("ready", polling=100, timeout=100000)
    setup(page)
    assert ev('s.layout.supply')==origin
    assert ev('avatar.ward.fixtures.layout().supply')==origin
    if phone:
        tap('roomView')
        tap('layoutHome')
    else:
        page.keyboard.press('m')
        assert ev('avatar.controls.state.distance>3000')
        page.keyboard.press('Shift+r')
        page.keyboard.press('r')
        assert ev('avatar.controls.state.distance<2000')
    assert ev("!el('layoutHome').classList.contains('moved')&&!Object.keys(s.layout).length")
    print('OK',label,'panorama, cart, reload, home',origin)


run(check)
