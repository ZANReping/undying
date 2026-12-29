"""Drag a loaded bin by its visible shell, invoke both transfer controls and reload."""
from session import run
from pathlib import Path
import sys


def check(page,phone):
    tag='touch' if phone else 'desktop'
    target=Path(sys.argv[1]).parent
    ev=page.evaluate
    page.set_default_timeout(155000)
    click=page.tap if phone else page.click
    tap=page.touchscreen.tap if phone else page.mouse.click
    def draw(name):
        ev("showBin()")
        if '--shots' in sys.argv:
            page.locator('#unit').screenshot(path=target/f'{tag}-bin-{name}.png')
    ev("""async()=>{
      s.clinic.recycler=true
      s.training.retain.bought=1;setTraining('retain',1)
      useTool(12);toggleDrag(true)
      window.cart=avatar.ward.station
      window.bin=cart.position
      window.dt=1180
      window.showBin=()=>{avatar.render(dt+=17);avatar.scene.updateMatrixWorld(true)}
      window.screenBin=(x,y,h=-24)=>screenAt(bin.x+x,bin.y+y,h)
      window.loadBin=()=>{for(let j=0;j<65;j++){avatar.ward.props.tick();avatar.waste.tick(dt+=17)}}
      cart.sync()
      cart.locate('recycler',avatar.controls)
      s.marks=[1,2].map(id=>({i:7,p:id,id,cut:true,...cutSite(id,231)}))
      markRevision++;rebuildRig();drawWounds();showBin()
      if(avatar.remnants.capture()!==2)throw Error('missing parts')
      s.marks=[];markRevision++;rebuildRig();drawWounds();showBin()
      await avatar.remnants.flush()
      save()
    }""")
    draw('ready')
    click('#deposit')
    assert ev("avatar.waste.numberReady()===2&&s.remnants.length===2&&!el('binAction').hidden")
    click('#deposit')
    old=ev("[bin.x,bin.y]")
    x,y=ev("screenBin(-60,-144,-15)")
    assert ev("([x,y])=>document.elementFromPoint(x,y)?.id",[x,y])=='target'
    tap(x,y)
    ev("loadBin()")
    draw('delivery')
    click('#deposit')
    assert ev("avatar.waste.pending.size===2&&el('binAction').textContent.includes('取回')"),ev('s.dissolving')
    click('#deposit')
    x,y=ev("screenBin(107,31,-25)")
    delta=41 if phone else 84
    if phone:
        c=page.context.new_cdp_session(page)
        def fire(k,p=None):
            c.send('Input.dispatchTouchEvent',dict(type='touch'+k,touchPoints=[dict(x=p[0],y=p[1],id=1)] if p else []))
        fire('Start',(x,y))
        for n in range(1,5):
            fire('Move',(x+delta*n/4,y+n*3))
        fire('End')
    else:
        page.mouse.move(x,y)
        page.mouse.down()
        page.mouse.move(x+delta,y+24,steps=5)
        page.mouse.up()
    ev("loadBin()")
    draw('moved')
    new=ev("[bin.x,bin.y]")
    assert new[0]>old[0]+27 and new[1]>old[1]+4,(old,new)
    assert ev("avatar.waste.pending.size===2&&Math.abs(s.layout.recycler[0]-bin.x)<.001")
    click('#deposit')
    click('#binAction')
    assert ev("!s.binLoads&&avatar.waste.pending.size===0&&s.remnants.length===2")
    click('#binAction')
    ev("loadBin();save()")
    assert ev("Object.keys(s.binLoads).length===2&&avatar.waste.pending.size===2")
    print("OK",tag,"batch controls, rollback and occupied drag",old,new)
    page.reload()
    page.wait_for_function('ready',polling=85)
    assert ev("""async([x,y])=>{
      await avatar.remnants.ready
      const w=avatar.waste,cart=avatar.ward.station
      w.tick(2250)
      return w.pending.size===2&&Math.abs(cart.position.x-x)+Math.abs(cart.position.y-y)<.001
    }""",new),ev('[avatar.ward.station.position,s.remnants.length,s.dissolving]')
    click('#layoutHome')
    assert ev("([x,y])=>Math.hypot(avatar.ward.station.position.x-x,avatar.ward.station.position.y-y)<.01",old)
    assert ev("""async()=>{
      for(let i=0;i<66;i++)avatar.waste.tick(2450+i*200)
      await avatar.remnants.flush()
      return !s.remnants.length&&!s.binLoads&&!s.dissolving&&
        avatar.ward.props.items.has('vial0')&&s.health===100
    }"""),ev('[s.remnants.length,s.dissolving,s.health]')
    print("OK",tag,"reloaded layout, contents, transfer timers, reset and final removal")
if __name__=='__main__':run(check)
