"""R30 local integration. Supply a built Undying.html, no server required."""
import argparse
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
from browser import launch_page, ROOT
from interactions import setup
from enamel import check as nails


class Viewer:
    def __init__(self, page, touch):
        self.p, self.phone = page, touch
        self.dev = page.context.new_cdp_session(page) if touch else None
        self.p.set_default_timeout(110000)
        setup(page)

    def call(self, expr):
        return self.p.evaluate("() => (" + expr + ")")

    def ev(self, script):
        return self.p.evaluate("() => {" + script + "}")

    def tap(self, selector):
        button = self.p.locator(selector)
        button.tap() if self.phone else button.click()

    def point(self, event, x=0, y=0):
        if self.phone:
            pts = [] if event == 'End' else [dict(id=1, x=x, y=y)]
            self.dev.send('Input.dispatchTouchEvent', dict(type='touch'+event, touchPoints=pts))
        elif event == 'Start':
            self.p.mouse.move(x, y)
            self.p.mouse.down()
        elif event == 'End':
            self.p.mouse.up()
        else:
            self.p.mouse.move(x, y)

    def frame(self):
        self.ev("avatar.render((window._ts=(window._ts||150)+828))")

    def fit(self):
        size = self.ev("""const d=dialog,r=d.getBoundingClientRect(),o=el("finishFit").getBoundingClientRect()
          return [d.scrollWidth-d.clientWidth,Math.round(o.bottom-r.bottom),el("dressView").clientHeight]""")
        assert size[0] < 2 and size[1] < 2 and size[2] > 90, size

    def head(self, hat='beret'):
        p, tap, ev, call = self.p, self.tap, self.ev, self.call
        point = self.point
        def slot(name): tap('[data-hats='+name+']')
        def choose(name): tap('.headCards [value='+name+']')
        def buy(name):
            choose(name)
            tap('#buyHead')
        ev('s.coins=0;hud()')
        tap('#wardrobe')
        tap('#useHead')
        choose(hat)
        assert call("el('buyHead').disabled&&!s.headwear.worn.length")
        self.frame()
        tap('#cancelHead')
        ev('s.coins=5100')
        buy(hat)
        slot('eyes')
        buy('round')
        slot('extra')
        buy('headphones')
        ev('el("hat-y").value=6;el("hat-y").dispatchEvent(new Event("input"))')
        self.frame()
        assert call("s.headwear.mounts.headphones.y===6 && avatar.headwear.get('headphones').band.hat")==hat
        buy('ribbon')
        buy('camellia')
        self.frame()
        self.fit()
        x,y = ev("""const v=el("dressView"),b=v.getBoundingClientRect()
          const n=avatar.headwear.get("ribbon").root.localToWorld(new THREE.Vector3(0,0,3)).project(v.hatCamera)
          return [b.x+(1+n.x)*b.width/2,b.y+(1-n.y)*b.height/2]""")
        point('Start', x, y)
        point('Move', x-17, y+12)
        point('End')
        assert call("s.headwear.mounts.ribbon.x") != 44
        choose('camellia')
        ev('el("hat-x").value=-34;el("hat-x").oninput({target:el("hat-x")})')
        assert call("s.headwear.mounts.camellia.x") == -34
        assert call('s.coins') == 5100-(660 if hat=='cloud' else 460)-340-210-240-540
        tap('#finishFit')
        assert not call('dialog.open')
        assert call('JSON.parse(localStorage.getItem(key)).headwear.worn.length') == 5
        ev("""toggleDrag(true);place(314,50,231);avatar.render(3983);avatar.scene.updateMatrixWorld(true)
          window.centerHat=id=>{
            const r=avatar.headwear.get(id).root
            let v=r.localToWorld(new THREE.Vector3(id==='headphones'?48:0,id==='headphones'?9:id==='cloud'?15:0,id==='cloud'?60:id==='beret'?44:id==='round'?0:id==='headphones'?12:2))
            const g=el('unit').getBoundingClientRect(),k=v.clone().project(avatar.controls.camera)
            const u=(k.x+1)*313.5,w=(1-k.y)*313.5
            for(let d=0;d<60;d+=4)for(let a=0;a<6.28;a+=1.1){
              const x=u+Math.sin(a)*d,y=w+Math.cos(a)*d
              const h=avatar.controls.hit(x,y,true)
              if(h?.item?.id===id)return [g.left+x*g.width/627,g.top+y*g.height/627]
            }
          }""")
        items = ['camellia', 'ribbon', 'headphones', 'round']
        items.insert(1 if hat=='cloud' else len(items), hat)
        for name in items:
            x,y = call("centerHat('"+name+"')")
            point('Start',x,y)
            assert call("avatar.headwear.held?.item.id") == name
            if name in ('camellia','cloud'):
                point('Move',x-14,y+22)
                p.wait_for_function('avatar.headwear.held?.stress>0',polling=25)
                point('End')
                if name=='camellia':
                    assert call('s.headwear.mounts.camellia.x') != -34
                ev("avatar.scene.updateMatrixWorld(true)")
                if name=='cloud':
                    assert call("s.headwear.mounts.cloud.x!==0||s.headwear.mounts.cloud.y!==0")
                    assert call("avatar.headwear.get('headphones').band.hat==='cloud'")
                x,y = call("centerHat('"+name+"')")
                point('Start',x,y)
                assert call('avatar.headwear.held?.item.id') == name
            dx = (140 if self.phone else 231) * (1 if x < 200 else -1)
            point('Move',x+dx,y+(125 if self.phone else 205))
            p.wait_for_function('!!avatar.ward.props.held',polling=30,timeout=15000)
            point('End')
            assert call("!avatar.headwear.held&&!avatar.ward.props.held&&avatar.headwear.loose.has('"+name+"')")
            ev("for(let i=0;i<8;i++)simulate();avatar.scene.updateMatrixWorld(true)")
            if name=='cloud':
                assert call("s.headwear.worn.includes('headphones')&&!avatar.headwear.get('headphones').band.hat")
                assert call("s.headwear.dropped.cloud.length===7")
                print("OK brim, shift, release with ear cups still on",flush=True)
        ev('for(let i=0;i<100;i++)avatar.ward.props.tick()')
        tap('#wardrobe')
        tap('#useHead')
        choose(hat)
        assert call(f's.headwear.worn.length===1&&!avatar.headwear.loose.has("{hat}")')
        tap('#resetFit')
        assert call('s.headwear.worn.length===0&&avatar.headwear.loose.size===5')
        tap('#finishFit')
        print('OK  fittings, multi-select, sliders, physical release and rollback', self.phone)

    def scenes(self):
        p, tap, ev, call = self.p, self.tap, self.ev, self.call
        def shop():
            tap('#shop')
            tap('#shopScenes')
            assert call('dialog.scrollWidth<=dialog.clientWidth+1')
        ev("s.coins=5;hud()")
        shop()
        assert call("el('place-forest').querySelector('button').disabled")
        assert call("!enterLocation('forest')")
        assert call("s.locations.active==='ward'&&s.coins===5")
        tap('#close')
        ev("s.coins=8000;hud()")
        coins = 8000
        stored = None
        for name,cost in [('dining',1380),('bedroom',1080),('cellar',980),('forest',1580),('whitebox',0),('ward',0),('dining',0)]:
            shop()
            assert call('document.querySelectorAll(".placeCard[data-active=true]").length') == 1
            p.wait_for_function('Array.from(document.querySelectorAll(".placeArt img")).filter(i=>i.complete&&i.naturalWidth>100).length===6')
            tap('#place-'+name+' button')
            coins -= cost
            assert call("!dialog.open&&s.coins") == coins
            assert call('s.locations.active') == name
            assert call('JSON.parse(localStorage.getItem(key)).locations.active') == name
            assert call("avatar.ward.location.active?.id||'ward'") == name
            self.frame()
            if name == 'whitebox':
                tap('#lightToggle')
                assert call("document.querySelectorAll('#whiteLights input[type=range]').length===6")
                tap('#whitePresets button:nth-child(2)')
                assert call("s.whiteLight.kelvin===3800")
                tap('#lightDone')
                tap('#shop')
                tap('#shopRoom')
                tap('#roomOff')
                assert call("!avatar.ward.bed.visible && avatar.ward.fixtures.parts.length===0")
                tap('#roomOn')
                assert call("avatar.ward.bed.visible && avatar.ward.fixtures.parts.length>0")
                tap('#close')
            else:
                assert call("el('lightToggle').hidden")
            if name == 'dining' and cost:
                x,y = ev("""const c=avatar.controls;toggleDrag(true)
                  window.glass=avatar.ward.props.items.get('dining-glassa1')
                  const {x,y,z}=glass.pos
                  place(x,y,418);avatar.ward.room.updateMatrixWorld(true)
                  return screenAt(x,y,z)""")
                hit = call('avatar.controls.hit(313.5,313.5,true)?.item?.key')
                assert hit=='dining-glassa1', (x, y, hit)
                self.point('Start',x,y)
                assert call("avatar.ward.props.held?.key") == "dining-glassa1", call("[dragMode,document.elementFromPoint("+str(x)+","+str(y)+").id,avatar.ward.props.held?.key]")
                self.point('Move',x+69,y+38)
                p.wait_for_function("avatar.ward.props.held?.goal.distanceTo(glass.home)>8")
                ev('for(let i=0;i<16;i++)avatar.ward.props.tick()')
                self.point('End')
                ev('for(let i=0;i<180;i++)avatar.ward.props.tick();save()')
                assert call('glass.pos.distanceTo(glass.home) > 8')
                stored = call('s.locations.decor.dining.glassa1')
            elif name == 'dining':
                assert call("avatar.ward.props.items.get('dining-glassa1').pos.toArray()") == stored[:3]
            print('OK ',name,coins,call('[avatar.renderer.info.memory.geometries,avatar.renderer.info.memory.textures]'))
        shop()
        tap('#place-dining button')
        assert call("s.coins") == coins
        p.reload()
        p.wait_for_function('ready')
        assert call('s.locations.active') == 'dining'
        assert call('s.coins') == coins
        assert call('avatar.ward.location.active.bodies.length') == 16
        # Reapplying table contact on boot can round the final bit of z.
        # Check all coordinates and quaternion components in world units.
        loaded = call('s.locations.decor.dining.glassa1')
        assert len(loaded) == len(stored) == 7 and max(abs(a-b) for a,b in zip(loaded,stored)) < 1e-8, (stored,loaded)
        print('OK  scene purchases, prop grab and reload', self.phone)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('document',type=Path,nargs='?',default=ROOT/'dist'/'Undying.html')
    parser.add_argument('--desktop',action='store_true')
    parser.add_argument('--only',choices=['scenes','head','nails'])
    parser.add_argument('--hat',choices=['beret','cloud'],default='beret')
    args=parser.parse_args()
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),headless=True,
                             args=['--enable-unsafe-swiftshader','--disable-dev-shm-usage'])
        page,errors=launch_page(b,args.document.read_bytes(),touch_gl=not args.desktop)
        v=Viewer(page, not args.desktop)
        for item in ['nails','head','scenes']:
            if args.only and item!=args.only:
                continue
            if item=='nails':
                nails(page, not args.desktop)
            elif item=='head':
                v.head(args.hat)
            else:
                getattr(v,item)()
            assert not errors,errors
        b.close()


if __name__ == '__main__':
    main()
