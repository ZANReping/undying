"""Render the R30 gallery and store cards with the game's real renderer."""
import argparse
import base64
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'tests'))
from browser import launch_page


def capture(page, errors, out, rooms):
    def ev(code):
        return page.evaluate("()=>{"+code+"}")

    def call(expr):
        return page.evaluate("()=>("+expr+")")

    def click(css):
        page.locator(css).evaluate('(button)=>button.click()')

    def show():
        ev("avatar.render((window._ts=(window._ts||150)+828))")

    out.mkdir(parents=True,exist_ok=True)
    def write(name,raw):
        dest=out/(name+'.webp')
        dest.write_bytes(base64.b64decode(raw.split(',')[-1]))
        print(dest.name,dest.stat().st_size)
    for i in rooms or ['ward','cellar','bedroom','dining','forest','whitebox']:
        ev(f"s.locations.owned=locationKeys.slice();enterLocation('{i}')")
        data=ev("""const rr=avatar.renderer
            avatar.render((window.sampleTime=(window.sampleTime||300)+1013))
            const c=rr.domElement,n=Math.round(c.width/(parseFloat((c.style.transform.match(/[0-9.]+/)||[1])[0])||1))
            const a=document.createElement('canvas'),ctx=a.getContext('2d')
            function image(k,q){
              a.width=a.height=k;ctx.imageSmoothingQuality='high'
              ctx.drawImage(c,0,c.height-n,n,n,0,0,k,k)
              return a.toDataURL('image/webp',q)
            }
            return [image(n,.923),image(288,.858),rr.info.memory.textures,rr.info.memory.geometries]""")
        write(i,data[0]);write('card-'+i,data[1])
        print('materials in view',data[2:],errors[:2])
    ev("enterLocation('ward')")
    if not rooms:
        ev("openWardrobe()")
        click("#useHead")
        for name,worn in [('head','beret round ribbon camellia'),('cat','ears butterfly crescent crosspin pearls'),('headphones','headphones round ribbon crosspin'),('naval','naval sun'),('soft','beanie black'),('cloud','cloud')]:
            ev(f"s.headwear.worn='{worn}'.split(' ');el('dressView').edit++")
            if name=='headphones':
                ev('Object.assign(el("dressView").pose,{yaw:-.67,pitch:.09})')
            if name=='cloud':
                ev('Object.assign(el("dressView").pose,{yaw:.71,pitch:.01})')
            show()
            write(name,call("el('dressView').toDataURL('image/webp',.929)"))
            if name in ('headphones','cloud'):
                ev('Object.assign(el("dressView").pose,{yaw:0,pitch:0})')
        for i,(yaw,pitch) in enumerate([(-.56,.03),(.59,-.03),(.64,-.11),(-.37,.19)]):
            ev(f"s.headwear.worn=['headphones','cloud'];s.headwear.cloudTone={i};el('dressView').edit++")
            ev(f"Object.assign(el('dressView').pose,{{yaw:{yaw},pitch:{pitch}}})")
            show()
            write(f'pair-{i}',call("el('dressView').toDataURL('image/webp',.947)"))
        ev("s.headwear.cloudTone=0;s.headwear.worn=[];Object.assign(el('dressView').pose,{yaw:0,pitch:0})")
        click("#finishFit")
        ev("openCharacter('nails')")
        for name,foot,style,shape,color,length in [('nails',0,6,0,'#bf5365',42),('french',1,2,0,'#efb8ac',19),('stars',0,5,2,'#5a477b',34)]:
            click(f'[data-field="part"][value="{foot}"]')
            click(f'[data-field="finish"][value="{style}"]')
            click(f'[data-field="shape"][value="{shape}"]')
            ev(f'el("polishColor").value="{color}";el("polishColor").oninput();el("nailLength").value={length};el("nailLength").oninput()')
            show()
            write(name,call("el('dressView').toDataURL('image/webp',.943)"))

    assert not errors,errors


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('bundle',type=Path,nargs='?',default=ROOT/'dist/Undying.html')
    parser.add_argument('--out',type=Path,default=ROOT/'assets/r30')
    parser.add_argument('--room',action='append',choices=['ward','cellar','bedroom','dining','forest','whitebox'])
    args=parser.parse_args()
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),
            args=['--enable-unsafe-swiftshader','--disable-dev-shm-usage'])
        page,errors=launch_page(browser,args.bundle.read_bytes(),touch_gl=True)
        capture(page,errors,args.out,args.room)
        browser.close()
