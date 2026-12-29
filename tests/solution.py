"""Live storefront, spray direction and persistent material contact."""
from session import run, shot

def check(page, phone):
    plate = 'phone' if phone else 'desktop'
    ev = page.evaluate
    press = page.tap if phone else page.click
    client = page.context.new_cdp_session(page)
    page.set_default_timeout(98000)
    page.on('console', lambda msg: print(msg.text[:240]) if msg.type == 'error' else None)
    ev('''()=>{
      window.lab=avatar.workshop
      window.bath=lab.bath
      window.clock=1400
      s.coins=679;s.solvent=false
      useTool(17)
      window.feed=(n)=>{
       const op=lab.active
       for(let i=0;i<n;i++){
        bath.pour(op,lab.choice(17),op.lastPour+1000/60,true)
        bath.update(clock+=1000/60,false)
       }
       avatar.render(clock+=1000/60)
       return [bath.flow.active.length,avatar.renderer.getContext().getError(),bath.optics.uniforms.waterArea.value.z]
      }
    }''')
    shot(page,plate+'-water')
    press('#workFold')
    press('#workAcid')
    assert ev('dialog.open && el("buySolvent").disabled&&!s.solvent')
    ev('s.coins=850;shop(17)')
    press('#buySolvent')
    assert ev('!dialog.open&&s.solvent&&s.coins===170&&s.selected===17&&!lab.choice(17).acid')
    if ev("el('workOptions').hidden"):
        press('#workFold')
    press('#workJet')
    press('#workAcid')
    shot(page,plate+'-water-acid')
    assert ev('lab.choice(17).jet&&lab.choice(17).acid&&!lab.choice(17).wash')
    assert ev('''()=>{const row=JSON.parse(localStorage.getItem(key))
      return row.solvent&&row.workshop[17].jet&&row.workshop[17].acid&&row.coins===170}''')
    press('#workFold')
    pt=ev("""()=>{
      place(296,453,204);avatar.render(clock)
      return screenAt(296,453)
    }""")
    def start():
        if phone:
            client.send('Input.dispatchTouchEvent', {'type':'touchStart','touchPoints':[{'x':pt[0],'y':pt[1],'id':1}]})
        else:
            page.mouse.move(*pt)
            page.mouse.down()
        assert ev('lab.active?.i===17&&lab.active.hit.normal.x>.4')
    def stop():
        if phone:
            client.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
        else:
            page.mouse.up()
        assert ev('!lab.active')
    start()
    count,error,scale=ev('feed(34)')
    shot(page,plate+'-jet')
    print('shot',plate,count,error,scale)
    assert count>0 and error==0 and scale>0
    assert ev('bath.tube.visible&&lab.active.jet&&s.marks.some(m=>m.etch&&m.trace[0][3]>0)')
    stop()
    press('#workFold')
    press('#workWash')
    assert ev('!lab.choice(17).acid&&lab.choice(17).jet&&lab.choice(17).wash')
    ev('''()=>{el('workColor').value='#8bc6e0'
      el('workColor').dispatchEvent(new Event('input',{bubbles:true}))}''')
    assert ev('lab.choice(17).jet&&!lab.choice(17).wash&&!lab.choice(17).acid')
    press('#workWater')
    press('#workPour')
    assert ev('!lab.choice(17).acid&&!lab.choice(17).jet&&!lab.choice(17).wash')
    press('#workFold')
    # Full-screen buffers are rectangular. Restoring normal mode must
    # recover both dimensions (including the short one on portrait).
    buffer='[avatar.renderer.domElement.width,avatar.renderer.domElement.height]'
    full=ev(buffer)
    ev('s.economy=true')
    start()
    count,error,scale=ev('feed(45)')
    shot(page,plate+'-column')
    assert count>0 and error==0 and scale==0
    assert ev('avatar.renderer.domElement.width===708&&avatar.renderer.domElement.height===708')
    stop()
    ev('s.economy=false;avatar.render(clock+=50)')
    assert ev(buffer)==full and full[0]*full[1]>708*708
    ev("recover('monitor');avatar.render(clock+=50)")
    assert ev("!s.marks.length&&s.solvent&&!bath.etch.active&&!bath.moving&&avatar.renderer.getContext().getError()===0")
    print('OK',plate,'shop, wallet, save, active jet and wash, power saver, repair')
run(check)
