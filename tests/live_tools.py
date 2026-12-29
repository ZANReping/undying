"""Staged picking, range/wheel depth control and incremental energy."""
from session import run, shot


def check(page, phone):
    ev = page.evaluate
    client = page.context.new_cdp_session(page)
    tap = page.touchscreen.tap if phone else page.mouse.click

    def touch(action, points):
        client.send('Input.dispatchTouchEvent', dict(type='touch'+action,
                    touchPoints=[dict(id=i+1, x=x, y=y) for i, (x, y) in enumerate(points)]))

    def down(p):
        if phone:
            touch('Start', [p])
        else:
            page.mouse.move(*p)
            page.mouse.down()

    def move(p):
        if phone:
            touch('Move', [p])
        else:
            page.mouse.move(*p)

    def up():
        if phone:
            touch('End', [])
        else:
            page.mouse.up()

    ev("place(291,433,284);avatar.render(970)")
    a, b, c = ev("[screenAt(287,408),screenAt(287,434),screenAt(287,455)]")
    tap(*a)
    assert ev("""!!actions.pending&&!actions.active&&!actions.preview.length&&!s.taps&&!s.power
       &&!s.marks.length&&!el('bladeSetup').hidden&&+el('bladeRange').value===32""")
    if phone:
        r = page.locator('#bladeRange').bounding_box()
        x, y = r['x'], r['y'] + r['height']/2
        down((x+r['width']*.32, y))
        move((x+r['width']*.78, y))
        up()
        assert ev('+el("bladeRange").value>68'), ev('el("bladeRange").value')
    else:
        page.mouse.move(*a)
        page.mouse.wheel(0, -100)
        page.wait_for_function('+el("bladeRange").value===37', polling=15)
    depth = ev('+el("bladeRange").value/100')
    assert ev("!s.power&&!(s.marks.length||s.taps)&&avatar.controls.state.distance===284")
    assert ev("""()=>{
      avatar.render(1030)
      const inst=avatar.instruments.kit.get(0).root
      return inst.parent?.parent===avatar.instruments.rack&&
        Math.abs(inst.position.x+1.1+18.4*actions.pending.progress)<1e-4&&
        el('bladePin').textContent===el('bladeValue').value&&!el('bladePin').hidden
    }""")
    shot(page, ('phone' if phone else 'mouse')+'-depth')
    down(a)
    move(b)
    page.wait_for_function('actions.active?.length>10', polling=20)
    first = ev("actions.tick(actions.active.start+250);s.power")
    assert first > 0 and ev("!s.taps&&!s.marks.length&&s.power===s.total")
    assert ev("actions.tick(actions.active.start+700);s.power") == first
    move(c)
    page.wait_for_function("n=>s.power>n", arg=first, polling=20)
    second = ev("actions.tick(actions.active.start+920);s.power")
    assert ev('el("toolProgress").textContent.includes("+"+s.power+" kWh")')
    assert ev("save();JSON.parse(localStorage.getItem(key)).power===0")
    up()
    assert ev("s.taps===1&&s.marks.length===1&&s.total===s.power&&!actions.pending&&!actions.active")
    assert ev("s.power") == second
    assert ev("x=>s.marks[0].trace.every(p=>Math.abs(x-p[3])<.00001)", depth)
    ev("cooldown=0")
    tap(*a)
    assert ev("!!actions.pending")
    if phone:
        page.tap('#bladeCancel')
    else:
        page.keyboard.press('Escape')
    assert ev("!actions.pending && s.taps===1 && el('bladePin').hidden")
    ev("useTool(5)")
    down(b)
    gains = []
    for delay in [100,480,1280,2230,3210]:
        gains.append(ev("t=>{actions.tick(actions.active.start+t);return s.power}", delay))
    assert gains[0]>second and all(x<y for x,y in zip(gains,gains[1:])), gains
    assert ev("s.taps===1&&s.marks.length===1")
    up()
    assert ev("s.power") == gains[-1]
    assert ev("s.taps===2&&s.marks.at(-1).i===5&&s.total===s.power")
    assert ev("""()=>{
      let payouts=[]
      const origin=s.power
      for(const count of [2,14,60,144]){
        useTool(5)
        const q=avatar.controls.hit(313.5,313.5)
        actions.begin(313.5,313.5,q)
        for(let i=1;i<=count;i++)actions.tick(actions.active.start+1850*i/count)
        payouts.push(s.power-origin)
        actions.cancel()
        if(s.total!==origin||s.power!==origin||s.taps!==2)return false
      }
      return payouts[0]>0&&new Set(payouts).size===1
    }""")
    print('OK', 'phone' if phone else 'desktop', 'depth', depth, 'blade', first, second,
          'heat', gains, 'rollback, hold after saturation, no release duplication')


if __name__ == '__main__':
    run(check)

