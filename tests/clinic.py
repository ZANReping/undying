"""Real room purchases, picking both ECG controls on desktop and mobile."""
from pathlib import Path
import sys
from session import run

def check(page,phone):
    ev=page.evaluate
    out=Path(sys.argv[1]).parent
    device='touch' if phone else 'desktop'
    page.set_default_timeout(96000)
    click=page.tap if phone else page.click
    tap=page.touchscreen.tap if phone else page.mouse.click
    def shot(name,selector='#unit'):
        if '--shots' in sys.argv:
            page.locator(selector).screenshot(path=out/(device+'-'+name+'.png'))
    assert ev('!avatar.ward.station.bin&&!s.clinic.shock')
    ev("s.coins=2899;hud()")
    click('#shop');click('#shopRoom')
    assert ev("!avatar.ward.station.buttons.rapid && dialog.scrollWidth===dialog.clientWidth")
    shot('clinic','#panel')
    for k in ['rapid','recycler']:
        click('#room-'+k+' button')
    assert ev("el('room-shock').querySelector('button').disabled&&s.coins===1279")
    ev("s.coins++;shop('room')")
    click('#room-shock button')
    assert ev("s.coins===0&&Object.values(s.clinic).length===3&&avatar.ward.station.bin.visible")
    click('#room-shock button')
    ev("""()=>{
      window.panelXY=k=>{
        const b=avatar.ward.station.buttons[k]
        const v=b.plate.getWorldPosition(new THREE.Vector3())
        const point=screenAt(v.x,-v.y,v.z)
        const r=v.clone().project(avatar.controls.camera)
        const q=avatar.controls.hit(313.5*(1+r.x),313.5*(1-r.y),true)
        return [point,q?.station,q?.item?.key,document.elementFromPoint(...point)?.id]
      }
      avatar.render(2456);avatar.scene.updateMatrixWorld(true)
    }""")
    print('installed',device,ev('[s.clinic,dragMode,panelXY("rapid"),panelXY("shock")]'))
    shot('monitor')
    def press(k):
        pt,station,owner,element=ev('k=>panelXY(k)',k)
        assert station==k and owner=='monitor',(pt,station,owner,element)
        tap(*pt)
    assert ev('dragMode&&patientOnBed()')
    ev('toggleDrag(false)')
    press('shock')
    assert ev('s.health===100&&!s.coma')
    ev('toggleDrag(true);s.power=325')
    press('shock')
    assert ev("s.health===0&&s.coma&&!el('recover').hidden&&s.power===325"),ev("[s.health,el('line').textContent]")
    ev('avatar.ward.station.buttons.rapid.time=-1000')
    press('rapid')
    assert ev('s.health===100&&!s.coma')
    ev('s.health=62;s.pain=13;avatar.ward.station.buttons.rapid.time=-1000;window.preCycles=s.cycles')
    press('rapid')
    assert ev('s.health===100&&!s.pain&&s.cycles===preCycles+1')
    ev('trunk.upper.x=-420;avatar.ward.station.buttons.shock.time=-1000')
    assert ev('!patientOnBed()')
    press('shock')
    assert ev('s.health===100&&!s.coma')
    print('OK',device,'live monitor, independent pulse, empty bed and rapid recovery')
    ev('resetCarrier();avatar.ward.station.locate("recycler",avatar.controls);avatar.render(4401)')
    shot('recycler')
    assert ev('Object.keys(JSON.parse(localStorage.getItem(key)).clinic).length===3')
    page.reload()
    page.wait_for_function('ready',polling=76)
    assert ev("installed('rapid')&&installed('shock')&&avatar.ward.station.bin.visible&&s.coins===0")
    print('OK',device,'installed devices survive a reload')

run(check)
