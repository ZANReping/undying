"""Independent 3D and HUD controls for dropped garments, on touch and mouse."""
from pathlib import Path
import sys
from session import run

def check(page, phone):
    mode = 'touch' if phone else 'desktop'
    ev = page.evaluate
    click = page.tap if phone else page.click
    tap = page.touchscreen.tap if phone else page.mouse.click
    page.set_default_timeout(135000)
    ev("""()=>{
        s.clinic.recycler=true
        s.training.retain.bought=1;setTraining('retain',1)
        useTool(12);toggleDrag(true)
        const station=avatar.ward.station
        window.clockBin=700
        window.redraw=()=>{avatar.render(clockBin+=17);avatar.scene.updateMatrixWorld(true)}
        window.advanceBin=n=>{for(let i=0;i<n;i++){avatar.ward.props.tick();avatar.waste.tick(clockBin+=32)}redraw()}
        station.sync();station.locate('recycler',avatar.controls)
        window.R=station.position
        window.W=avatar.waste
        window.L=avatar.patient.footwear.loose
        s.marks=[{id:1,p:1,i:7,cut:true,...cutSite(1,170)}];markRevision++;rebuildRig();redraw()
        avatar.remnants.capture()
        s.marks=[];markRevision++;rebuildRig()
        const old=barePair()
        Object.assign(old[0],{shoe:'maryjanes',sock:'short'})
        Object.assign(old[1],{shoe:'slippers',sock:'long'})
        s.footwear=old;redraw()
        s.footwear=barePair();L.fromCloset(old)
        advanceBin(5)
    }""")
    assert ev("W.numberReady()===1&&W.numberReady(true)===4")
    click('#deposit')
    assert ev("""()=>{
        const a=['binAction','binWearAction','layoutHome'].map(k=>el(k).getBoundingClientRect())
        return a.slice(0,2).every((r,i)=>r.height>16&&r.left>=0&&r.right<=innerWidth&&
           document.elementFromPoint(r.left+r.width*.5,r.top+r.height*.5)?.id===['binAction','binWearAction'][i])&&
           a[0].bottom<a[1].top&&(!a[2].width||a[1].right<a[2].left)
    }""")
    if '--shots' in sys.argv:
        page.locator('#bay').screenshot(path=Path(sys.argv[1]).parent/(mode+'-bin-wear.png'))
    click('#deposit')
    x,y=ev('screenAt(R.x+7,R.y-144,-15)')
    assert ev('([x,y])=>document.elementFromPoint(x,y)?.id',[x,y])=='target'
    tap(x,y)
    ev('advanceBin(10)')
    click('#deposit')
    assert ev("W.pending.size===4&&W.numberReady()===1&&el('binWearAction').textContent.includes('取回')")
    click('#binAction')
    ev('advanceBin(10)')
    assert ev('W.pending.size===5')
    click('#binWearAction')
    ev('advanceBin(2)')
    assert ev('W.pending.size===1&&W.numberReady(true)===4')
    click('#binAction')
    ev('advanceBin(2)')
    assert ev('!s.binLoads&&!W.pending.size')
    click('#binWearAction')
    ev('advanceBin(66)')
    assert ev('W.pending.size===4&&W.numberReady()===1')
    ev('for(let j=0;j<60;j++)W.tick(clockBin+=200)')
    assert ev("!W.pending.size&&!L.live.size&&!s.floorWear&&!s.binLoads&&W.numberReady()===1&&el('binWearAction').disabled")
    print('OK',mode,'pool and HUD, batch selection, retrieval, timed removal')

if __name__=='__main__':run(check)
