"""R29 fitting guide. Record a shoe being pulled off in the live 3D renderer."""
import argparse
from base64 import b64decode
import os
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT/'tests'))
import browser as fixture


def capture(bundle, out, shoe='sneakers', view=''):
    out.mkdir(exist_ok=True, parents=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),
                                    args=['--enable-unsafe-swiftshader'])
        fixture.ENTRY += '?trial=29&focus=shoes&shoe='+shoe+'&shoeTone=3&sock=short&sockTone=1'
        page, errors = fixture.launch_page(browser, bundle.read_bytes())
        ev = page.evaluate
        assert ev('trial&&dragMode')
        values = ev("""opt=>{
          s.pixel=false
          const H=avatar.patient.footwear,C=avatar.controls,T=THREE,V=T.Vector3
          const slot=H.sides[0]
          let t=1800
          const update=()=>{
           simulate()
           avatar.patient.update(t+=1000/60,s.outfit==='sailor')
           avatar.scene.updateMatrixWorld(true)
          }
          for(let i=0;i<56;i++)simulate()
          const [x,y,z,distance,tilt,turn,roll]=opt.length?opt:[294,550,9,269,.72,-1.02,.85]
          C.state.center.set(x,-y,z)
          Object.assign(C.state,{distance,tilt,turn,roll})
          C.place();avatar.render(t)
          const item=slot.shoe
          const world=new V(-1,15,-18).applyMatrix4(item.mesh.matrix)
          world.y*=-1
          const origin={world,attire:item},op=H.find(origin,true)
          const c={op,origin,touch:true,scale:.29,roll:-.11,moved:true,closure:1}
          H.begin(c)
          let j=0,peak=0
          window.shoeStep=k=>{
           const target=[0,.125,.27,.42,.575,.72,.84,.97,1][k]
           while(slot.shoe&&j<126){
            const h=H.hold||slot.slip
            if(k<8&&h.peel>=target)break
            if(H.hold){
             const f=Math.min(1,(j+1)/25)*c.threshold
             c.progress=H.move(c,new V(-.72*f,-1.17*f,.39*f))[0]
             if(h.peel>.74&&c.progress>.95)H.finish(c,true)
            }
            update();j++
           }
           if(k===8){
            if(slot.shoe)throw Error('failed to leave shoe')
            for(let i=0;i<9;i++)update()
           }
           avatar.render(t)
           const v=avatar.renderer.domElement,res=avatar.renderer.getViewport(new T.Vector4()).z
           const canvas=surface2D(res)
           canvas.drawImage(v,0,v.height-res,res,res,0,0,res,res)
           return [canvas.canvas.toDataURL('image/webp',.965),j,(H.hold||slot.slip)?.peel??1]
          }
          return [item.key,c.threshold,C.state.center.toArray()]
        }""", [float(x) for x in view.split(',')] if view else [])
        print('view', values)
        for k in range(9):
            data,j,progress=ev('k=>shoeStep(k)', k)
            file=out/f'slide{k}.webp'
            file.write_bytes(b64decode(data.split(',',1)[1]))
            print(file.name,j,round(progress,3),file.stat().st_size)
        assert not errors,errors
        assert ev('!localStorage.length&&!avatar.patient.footwear.sides[0].shoe&&s.floorWear.length===1')
        browser.close()


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('bundle',nargs='?',type=Path,default=ROOT/'dist/Undying.html')
    parser.add_argument('--out',type=Path,default=ROOT/'assets/r29')
    parser.add_argument('--shoe',default='sneakers')
    parser.add_argument('--view',default='294,566,6,342,.72,-1.02,.85')
    args=parser.parse_args()
    capture(args.bundle,args.out,args.shoe,args.view)
