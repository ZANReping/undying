"""A positioned 3D scalpel, follow mode, cancellation and single taps."""
from session import run, shot


def check(page, phone):
    ev = page.evaluate
    label = 'phone' if phone else 'mouse'
    click = page.tap if phone else page.click
    tap = page.touchscreen.tap if phone else page.mouse.click
    client = page.context.new_cdp_session(page)

    def touch(kind, p=None):
        points = [dict(id=7, x=p[0], y=p[1])] if p else []
        client.send('Input.dispatchTouchEvent', dict(type='touch'+kind, touchPoints=points))

    ev("""()=>{
      place(291,433,284);avatar.render(900)
      window.bladeShot=(t)=>{
       actions.tick(t);avatar.render(t)
       const r=avatar.instruments,inst=r.kit.get(0).root
       const q=actions.pending?.q||actions.active?.q
       const p=avatar.patient.surfaceIndex.anchor(q,new THREE.Vector3())
       return [inst.position.x,inst.parent?.parent===r.rack,p.distanceTo(r.contact),
         !el('bladePin').hidden,el('bladePin').textContent,inst.parent.quaternion.length()]
      }
      window.bladeCost=()=>[s.power,s.total,s.marks.length,s.taps]
    }""")
    a, b, c, pad = ev("[screenAt(287,411),screenAt(287,430),screenAt(287,451),screenAt(319,405)]")

    def remote(p):
        return [pad[i] + p[i] - a[i] for i in range(2)]

    def choose(depth=74):
        ev("useTool(0)")
        tap(*a)
        assert ev("actions.pending?.phase==='depth'&&!actions.preview.length&&!actions.active")
        ev("""d=>{const r=el('bladeRange');r.value=d;r.dispatchEvent(new Event('input'))}""", depth)

    def start():
        before = ev("bladeCost()")
        click("#bladeStart")
        assert ev("""actions.pending?.phase==='ready'&&!actions.active&&!actions.preview.length&&
          !el('bladeSetup').hidden&&el('bladeHint').textContent.length>5""")
        assert ev("bladeCost()") == before

    def trace():
        before = ev("bladeCost()")
        if phone:
            touch('Start', pad)
            assert ev("actions.pending?.pad&&!actions.active&&!actions.preview.length")
            touch('Move', remote(b))
        else:
            # The button is on the opposite side of the leg. Its return
            # motion must not bridge the gap or create a preliminary cut.
            page.mouse.move(*c)
            page.mouse.move(*b)
            assert ev("actions.pending?.nearest==null&&!actions.active&&!actions.preview.length")
            page.mouse.move(*a)
            assert ev("actions.pending?.nearest!=null&&!actions.active&&!actions.preview.length")
            assert ev("bladeCost()") == before
            page.mouse.move(*b, steps=3)
        page.wait_for_function('actions.active?.guided&&actions.active.length>7', polling=20)
        ev("actions.tick(actions.active.start+160)")
        assert ev("s.power") > before[0] and ev("bladeCost().slice(2)") == before[2:]
        if phone:
            touch('Move', remote(c))
        else:
            page.mouse.move(*c, steps=3)
        page.wait_for_function('actions.active.length>25', polling=20)

    choose(16)
    shallow = ev('bladeShot(970)')
    assert shallow[1] and shallow[2] < .1 and shallow[3] and shallow[4] == '16%' and abs(shallow[5]-1)<1e-6, shallow
    ev("el('bladeRange').value=74;el('bladeRange').dispatchEvent(new Event('input'))")
    deep = ev('bladeShot(1020)')
    assert deep[0] < shallow[0]-9 and deep[2] < .1 and deep[4] == '74%', (shallow, deep)
    assert ev("!s.marks.length&&!s.power&&!s.taps&&!actions.preview.length")
    shot(page, label+'-blade-position')
    start()
    shot(page, label+'-blade-follow')
    trace()
    draw = ev('bladeShot(actions.active.start+220)')
    assert draw[4] == '74%' and draw[2] < .1 and abs(draw[0]-deep[0]) < 1e-5, draw
    shot(page, label+'-blade-path')
    if phone:
        touch('End')
    else:
        page.mouse.click(*c)
    assert ev("""!actions.active&&!actions.pending&&s.taps===1&&s.marks.length===1&&
      el('bladePin').hidden&&!actions.preview.length&&s.total===s.power&&s.power>0""")
    path = ev("s.marks[0].trace")
    assert len(path)>=9 and all(abs(p[3]-.74)<.001 for p in path), path
    assert 404<path[0][1]<417 and 444<path[-1][1]<457, path
    assert max(p[0] for p in path)-min(p[0] for p in path)<6, path
    print('OK', label, '3D depth, guided stroke, samples', len(path), flush=True)

    before = ev("bladeCost()")
    choose()
    start()
    trace()
    if phone:
        touch('Cancel')
    else:
        page.keyboard.press('Escape')
    assert ev("bladeCost()") == before
    assert ev("!actions.pending&&!actions.active&&!actions.preview.length&&el('bladePin').hidden")
    choose()
    start()
    ev("useTool(2)")
    assert ev("bladeCost()") == before
    assert ev("!actions.pending&&!actions.active&&el('bladePin').hidden")
    choose()
    start()
    # A fingertip covering the blade can land beside the exact pixel.
    # A stationary tap there must use the original short stroke.
    tap(a[0]+(10 if phone else 0),a[1])
    assert ev("s.taps===2&&s.marks.at(-1).trace.length===3&&!actions.pending&&!actions.active")
    print('OK', label, 'rollback, tool switch and short stroke', flush=True)


if __name__ == '__main__':
    run(check)
