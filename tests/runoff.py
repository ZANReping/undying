"""Trace a free pour with no surface pigment. Verify washing and undo."""
from session import run, shot


def check(page, phone):
    tag = 'phone' if phone else 'desktop'
    ev = page.evaluate
    client = page.context.new_cdp_session(page)
    press = page.tap if phone else page.click
    page.set_default_timeout(90000)

    def pour():
        if phone:
            client.send('Input.dispatchTouchEvent', dict(type='touchStart', touchPoints=[
                dict(x=point[0], y=point[1], id=1)]))
        else:
            page.mouse.move(*point)
            page.mouse.down()
        assert ev("bench.active?.i===17&&bench.active.hit.normal.x>.4")

    def stop():
        if phone:
            client.send('Input.dispatchTouchEvent', dict(type='touchEnd', touchPoints=[]))
        else:
            page.mouse.up()
        assert ev("!bench.active")

    point = ev("""()=>{
      useTool(17)
      window.bench=avatar.workshop
      window.bath=bench.bath
      window.fluid=bath.flow
      window.now=1400
      window.pourFrames=(n)=>{
       const op=bench.active
       for(let i=0;i<n;i++){
        bath.pour(op,bench.choice(17),op.lastPour+1000/60,true)
        bath.update(now+=1000/60,false)
       }
       avatar.render(now+=1000/60)
       return [fluid.merged,fluid.dripped,fluid.landings,fluid.active.length]
      }
      window.drain=(n)=>{
       for(let i=0;i<n;i++)bath.update(now+=1000/60,false)
       avatar.render(now+=1000/60)
      }
      for(const [k,v] of Object.entries({size:8,viscosity:12,opacity:88})){
       const input=document.querySelector('[data-setting='+k+']')
       input.value=v;input.dispatchEvent(new Event('input'))
      }
      place(296,453,172)
      avatar.render(now)
      return screenAt(296,453)
    }""")
    assert ev("el('workOptions').hidden")
    pour()
    result = ev("pourFrames(84)")
    assert min(result) > 0, result
    assert ev("bath.drops.count===fluid.active.length&&bath.tube.visible&&fluid.active.some(d=>d.site)")
    shot(page, tag+'-runoff')
    stop()
    assert ev("!s.inks?.length")
    ev("drain(148)")
    assert ev("""()=>{
       const cells=fluid.active
       return !bath.tube.visible&&cells.some(d=>d.surface===1)&&
        cells.every(d=>d.pos.z>=wardFloorZ-1)&&bath.drops.geometry.attributes.position.array.every(Number.isFinite)
    }""")
    shot(page, tag+'-coalesced')
    press('#workFold')
    press('#workWash')
    press('#workFold')
    pour()
    ev("pourFrames(33)")
    stop()
    assert ev("s.inks.length===1&&s.inks[0].wash")
    press('#workUndo')
    assert ev("s.inks.length===0&&!fluid.active.length")
    print("OK", tag, 'gravity, no surface dye, impact, resting liquid, wash and undo', result)


run(check)
