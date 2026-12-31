"""Exercise painted nails and precision carry through the real pointer path."""
from browser import launch_page
from interactions import setup


def check(page, touch):
    setup(page)
    page.set_default_timeout(90000)
    ev = page.evaluate
    dev = page.context.new_cdp_session(page)
    def point(act, x=0, y=0):
        if touch:
            pos = [] if act == 'End' else [dict(id=1, x=x, y=y)]
            dev.send('Input.dispatchTouchEvent', dict(type='touch'+act, touchPoints=pos))
        elif act == 'Start':
            page.mouse.move(x, y)
            page.mouse.down()
        elif act == 'End':
            page.mouse.up()
        else:
            page.mouse.move(x, y)
    def click(css):
        elt = page.locator(css)
        elt.tap() if touch else elt.click()

    click('#character')
    click('#useNails')
    click('[data-field=finish][value="3"]')
    click('[data-field=shape][value="2"]')
    click('[data-field=side][value="2"]')
    click('[data-field=color][aria-label="松石"]')
    ev('el("nailLength").value=44;el("nailLength").dispatchEvent(new Event("input"))')
    assert ev('s.lacquer[1].color!==s.lacquer[2].color&&s.lacquer[2].length===44')
    click('[data-field=part][value="1"]')
    click('[data-field=side][value="0"]')
    click('[data-field=finish][value="2"]')
    assert ev('s.lacquer[5].finish===2&&s.lacquer[6].finish===2')
    click('#finishFit')
    assert ev('!dialog.open&&JSON.parse(localStorage.getItem(key)).lacquer[1].shape===2')

    ev("""()=>{
      window.aimPlate=i=>{
        const r=avatar.patient.nails.rows[i]
        const state=avatar.controls.state
        const {x,y,z}=r.normal
        state.center.set(r.center.x,-r.center.y,r.center.z)
        Object.assign(state,{turn:Math.atan2(x,y),tilt:Math.acos(z),distance:93,roll:0})
        avatar.controls.place()
        avatar.scene.updateMatrixWorld(true)
        const q=avatar.controls.hit(313.5,313.5,true)
        return [q?.nail,...screenAt(...r.center.toArray())]
      }
      refresh();useTool(1)
    }""")
    for key in [10, 0]:
        hit,x,y = ev(f'aimPlate({key})')
        print('plate',key,'hit',hit,x,y)
        assert hit==key
        health=ev('s.health')
        point('Start',x,y)
        assert ev(f'actions.active?.nail?.key==={key}')
        ev('actions.active.start-=500;actions.tick(performance.now())')
        point('Move',x+11,y+2)
        page.wait_for_function('avatar.patient.nails.pulling', polling=35, timeout=3500)
        point('End')
        assert ev(f'!s.nailLoss.length&&!avatar.patient.nails.pulling&&s.health==={health}')
        point('Start',x,y)
        ev('actions.active.start-=500;actions.tick(performance.now())')
        point('Move',x+86,y+4)
        point('End')
        print('pull',ev('[s.nailLoss,s.health,s.pain,el("line").textContent]'))
        assert ev(f's.nailLoss.length===1&&s.nailLoss[0]==={key}&&s.health<{health}&&!avatar.patient.nails.pulling')
        ev('refresh();useTool(11)')
        ev(f'aimPlate({key})')
        point('Start',x,y)
        point('End')
        assert ev('!s.nailLoss.length')
        ev('useTool(1);refresh()')

    ev('useTool(12);place(260,205,226)')
    assert ev('!el("pinchFollow").checked')
    for follow in [False,True]:
        if follow:
            click('#pinchFollow')
        assert ev('JSON.parse(localStorage.getItem(key)).tweezerDrag')==follow
        x,y=ev('screenAt(255,209)')
        point('Start',x,y)
        print('tweezers',ev('[actions.active?.op?.kind,actions.active?.coupled,actions.active?.origin?.p]'))
        assert ev('!!actions.active?.coupled')==follow
        ev('actions.active.start-=100;actions.tick(performance.now())')
        point('Move',x+90,y+35)
        page.wait_for_function('Math.abs(actions.active.x-actions.active.fromX)>45', polling=20,timeout=3000)
        assert ev('!!grab')==follow
        ev('for(let i=0;i<6;i++)simulate()')
        point('End')
        assert ev('!grab&&!actions.active&&!avatar.patient.precision.current')
    print('Enamel, regrowth and precision carry OK', touch)

