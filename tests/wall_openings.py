"""Draw a stroke on the anterior chest wall. Check the fitted layers in play."""
from session import run, shot


def check(page, phone):
    ev = page.evaluate
    label = 'phone' if phone else 'mouse'
    client = page.context.new_cdp_session(page)

    def pointer(cmd, p=None):
        if phone:
            client.send('Input.dispatchTouchEvent', dict(type='touch'+cmd,
                        touchPoints=[dict(x=p[0], y=p[1], id=1)] if p else []))
        elif cmd == 'Start':
            page.mouse.move(*p)
            page.mouse.down()
        elif cmd == 'Move':
            page.mouse.move(*p)
        else:
            page.mouse.up()

    ev("""()=>{
     s.outfit='sailor';s.marks=[];drawWounds();rebuildRig()
     place(298,150,186);useTool(0);bladeLevel(3)
     window.wallScene=avatar.patient.organs.wall
     window.drawQA=(tilt=0)=>{
      const c=avatar.controls
      c.state.turn=tilt?1.37:0;c.state.tilt=tilt;c.state.distance=156;c.state.center.z=30;c.place();avatar.render(1920);avatar.scene.updateMatrixWorld(true)
      const t=avatar.patient.tissue.stats
      return [t.portals,t.windows,wallScene.display.visible,wallScene.cutaway.visible,
       wallScene.wounds?.visible,wallScene.wounds?.children.filter(o=>o.visible).length,
       (s.marks[0]?.spread||0).toFixed(2),wallScene.field?.samples]
     }
     drawQA()
    }""")
    pts = ev('Array.from({length:9},(_,j)=>screenAt(298,134+j*4,34))')
    pointer('Start',pts[0])
    pointer('End')
    assert ev('!!actions.pending && !s.marks.length')
    pointer('Start',pts[0])
    for p in pts[1:]:
        pointer('Move',p)
    pointer('End')
    result = ev('drawQA()')
    print(label, 'line', result)
    assert ev("s.marks[0]?.trace.length>8 && s.marks[0].cloth")
    shot(page,label+'-wall-line')
    (page.tap if phone else page.click)('#drag')
    pointer('Start',pts[4])
    assert ev("actions.active?.op?.kind==='lip'"), ev("actions.active?.op?.kind")
    pointer('Move',ev("screenAt(267,150,34)"))
    pointer('End')
    result = ev('drawQA()')
    print(label, 'bank', result)
    shot(page,label+'-wall-open')
    ev('drawQA(-.57)')
    shot(page,label+'-wall-side')
    assert result[0]>0 and result[4] and result[5]==4, result
    intact = ev("""()=>{
      const w=wallScene,t=avatar.patient.tissue
      const revision=w.field.revision
      const r=drawQA(.55)
      if(revision!==w.field.revision)throw Error('camera rebuilt the field')
      return r[4]&&w.wounds.children.every(m=>m.material.stencilWrite&&m.renderOrder>7)
    }""")
    assert intact
    shot(page,label+'-wall-side2')
    ev("drawQA();useTool(8)")
    pointer('Start', pts[4])
    pointer('End')
    assert ev("!drawQA()[4] && !wallScene.lining.visible && !s.marks.length"), ev('drawQA()')

    # The medium preset must expose the outside compartment through
    # the garment without reaching the organs, also during a live drag.
    ev("useTool(0);bladeLevel(2)")
    pointer('Start', pts[0])
    pointer('End')
    assert ev("!!actions.pending && el('bladeRange').value==='65'")
    pointer('Start', pts[0])
    for p in pts[1:]:
        pointer('Move',p)
    page.wait_for_function("actions.active?.length>12", polling=15)
    assert ev("""()=>{
      actions.tick(actions.active.start+520)
      const d=drawQA()
      return d[4] && d[7]>0 && !s.marks.length && actions.earned>0
    }""")
    pointer('End')
    assert ev("""()=>{
      drawQA()
      return wallScene.wounds.visible && wallScene.lining.visible && s.marks.length===1 &&
        el('line').textContent.includes('胸壁') && !avatar.patient.organs.contacts(s.marks[0]).length
    }""")
    shot(page,label+'-wall-medium')
    (page.tap if phone else page.click)('#drag')
    pointer('Start', pts[4])
    pointer('Move',ev("screenAt(267,150,34)"))
    pointer('End')
    assert ev("""()=>{
      const d=drawQA()
      return d[0]>0 && d[4] && wallScene.lining.visible && s.marks[0].spread>.2 &&
        wallScene.field.read(298,150)<.25 && !avatar.patient.organs.contacts(s.marks[0]).length
    }"""), ev('drawQA()')
    shot(page,label+'-wall-medium-open')
    ev("useTool(11)")
    pointer('Start', pts[4])
    pointer('End')
    assert ev("!drawQA()[4] && !wallScene.lining.visible && !s.marks.length")
    print('OK', label, 'live, medium and deep wall layers, side views, bandage and repair')


if __name__ == '__main__':
    run(check)
