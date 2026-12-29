"""Capture the R27 fitting and panorama directly in the offline renderer."""
from base64 import b64decode
from pathlib import Path
import argparse
import os
import sys
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT/'tests'))
import browser as fixture


def capture(bundle, out):
    out.mkdir(exist_ok=True, parents=True)
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),
                                   args=['--enable-unsafe-swiftshader'])
        fixture.ENTRY+='?trial=27&focus=footwear'
        page, errors=fixture.launch_page(browser, bundle.read_bytes())
        page.set_default_timeout(90000)
        ev=page.evaluate
        assert ev("trial && dialog.open && el('dressView').pose.feet")
        page.add_style_tag(content='#dressView{width:510px!important;height:580px!important}')
        ev("s.motion=false;s.pixel=false")
        def write(name, data):
            assert data.startswith('data:image/webp;base64,')
            f=out/(name+'.webp')
            f.write_bytes(b64decode(data.split(',', 1)[1]))
            print(f.name,f.stat().st_size)
        for i, (name, sock, label) in enumerate(ev('shoePairs')):
            data=ev("""i=>{
              el('pairOptions').children[i].click()
              const t=1200+2300*i,view=el('dressView')
              Object.assign(view.pose,{full:false,yaw:[-.72,-.74,-.59,-.72][i],
               pitch:[-.26,-.23,-.175,-.265][i],zoom:[.895,.965,.911,.933][i]})
              avatar.render(t)
              for(let j=0;j<97;j++)simulate()
              view.edit++;avatar.render(t+1900)
              return view.toDataURL('image/webp',.96)
            }""",i)
            write(name,data)
        data=ev("""()=>{
          dialog.close()
          s.footwear=barePair()
          for(const f of s.footwear)Object.assign(f,{shoe:'loafers',sock:'long'})
          avatar.controls.panorama();renderFigure(11200)
          return avatar.renderer.domElement.toDataURL('image/webp',.954)
        }""")
        write('ward',data)
        assert not errors,errors
        assert ev("!localStorage.length")
        browser.close()


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('bundle',nargs='?',type=Path,default=ROOT/'dist/Undying.html')
    parser.add_argument('--out',type=Path,default=ROOT/'assets/r27')
    args=parser.parse_args()
    capture(args.bundle,args.out)
