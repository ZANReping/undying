"""Capture a sequence of real game frames for the flexion viewer, without changing the save."""
from pathlib import Path
import argparse
import base64
import os
import sys

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests'))
from browser import launch_page


def capture(source, folder):
    folder.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.getenv('CHROMIUM'), headless=True,
            args=['--enable-unsafe-swiftshader', '--disable-dev-shm-usage'])
        page, errors = launch_page(browser, source.read_bytes())
        page.evaluate("""()=>{
          Object.assign(s,{outfit:'gym',marks:[],health:100,pain:0,loose:{},footwear:barePair(),motion:true,roomHidden:{monitor:true}})
          avatar.ward.syncEquipment()
          markRevision++
          for(const id of ids)delete rig[id]
          resetCarrier()
          rebuildRig(true)
          const a=avatar, c=a.controls, U=c.postures, m=c.state, V=THREE.Vector3
          let t=1700
          const one=()=>{
            simulate()
            a.patient.update(t+=1000/60,false)
            a.scene.updateMatrixWorld(true)
          }
          for(let i=0;i<6;i++)one()
          if(!U.start('kneel',false,true))throw Error('No support for knees')
          for(let i=0;i<U.active.steps+42;i++)one()
          const xyz=n=>new V(n.x,n.y,nodeHeight(6,n))
          const angle=()=>{
            const [a,m,b]=rig[6].main.nodes.map(xyz)
            return m.clone().sub(a).angleTo(b.sub(m))*180/Math.PI
          }
          const v=document.getElementById('wardView'),canvas=document.createElement('canvas')
          canvas.width=canvas.height=544
          const ctx=canvas.getContext('2d')
          let n=0
          window.captureBend=target=>{
            if(target>0){
              if(!n&&!U.start('seiza',false,true))throw Error('No heel sit')
              const count=U.active.steps+34
              while(n<count&&(target>175||angle()<target)){
                one();n++
              }
            }
            const knee=xyz(rig[6].main.nodes[1])
            Object.assign(m,{turn:1.54,tilt:1.345,distance:491,roll:0})
            m.center.set(knee.x,-knee.y+88,knee.z+34)
            c.place()
            a.renderer.shadowMap.needsUpdate=true
            a.render(t)
            const w=Math.round(v.width/parseFloat(v.style.transform.split('(')[1]))
            ctx.drawImage(v,0,v.height-w,w,w,0,0,canvas.width,canvas.height)
            return [n,angle(),canvas.toDataURL('image/webp',.9).split(',')[1]]
          }
        }""")
        last = 0
        for i, target in enumerate([0, 96, 104, 112, 120, 127, 133, 139, 144, 148, 151, 180]):
            frame, angle, data = page.evaluate('v=>captureBend(v)',target)
            print(i, frame, round(angle, 2), flush=True)
            assert angle > last and not errors, (last, angle, errors)
            last = angle
            (folder / f'flex-{i:02}.webp').write_bytes(base64.b64decode(data))
        assert 152 < last < 160, last
        browser.close()


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('game',type=Path,nargs='?',default=ROOT / 'dist/Undying.html')
    parser.add_argument('--out', type=Path, default=ROOT / 'assets/r30')
    options = parser.parse_args()
    capture(options.game,options.out)
