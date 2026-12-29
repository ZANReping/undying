"""Generate the 37 wardrobe thumbnails with the offline game's own WebGL renderer."""
import base64
import os
import sys
import tempfile
from pathlib import Path

from playwright.sync_api import sync_playwright
import build

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests'))
import browser

RENDER = r"""()=>{
 const b=avatar,c=document.createElement('canvas'),p=b.patient
 const width=128
 c.width=width*6;c.height=width*7
 const small=c.getContext('2d')
 const tile=document.createElement('canvas')
 tile.width=tile.height=width*1.5
 const g=tile.getContext('2d')
 faceState.next=1e12;s.motion=false;s.sound=false;s.detail=true
 b.roomLights(false);b.focusLight(null)
 let tm=1200
 const icons=[...coiffureLibrary.fringe,...coiffureLibrary.temple,...coiffureLibrary.nape,...pupilShapes,...irisTextures]
 window.iconFrame=i=>{
  const key=icons[i][0],v=salonLook()
  let pitch=.055,yaw=0,span=116,dx=0,dy=-3,dz=0
  if(i<7){
   v.hair[0].cut=key
  }else if(i<14){
   v.hair[0].cut='curtain';v.hair[1].cut=v.hair[2].cut=key
   yaw=-.48;span=['veil','plait','curl'].includes(key)?155:119;dy=(span-118)*.41
  }else if(i<23){
   v.hair[3].cut=key
   yaw=2.59;pitch=.11
   span=['scan','off','crop','chignon'].includes(key)?127:213
   dy=span>200?43:0
  }else{
   for(const eye of v.eyes){
    eye.shape=i<32?key:'disc'
    eye.texture=i<32?'scan':key
    eye.size=i===23?100:124
    if(i>=32)eye.tint='#5f8ac4'
   }
   v.hair[0].cut='off'
   dx=14.1;dy=10.5;dz=24;span=17;pitch=0;yaw=.02
  }
  s.visage=v
  tm+=770;b.update(tm)
  for(let k=0;k<2;k++)b.update(tm+=33.333)
  const r=p.skull.position
  b.renderer.shadowMap.needsUpdate=true
  b.shot(g,r.x+dx,r.y+dy,r.z+dz,span,yaw,pitch)
  small.drawImage(tile,i%6*width,Math.floor(i/6)*width,width,width)
  return key
 }
 window.iconFile=()=>c.toDataURL('image/webp',.92).split(',')[1]
 return icons.length
}"""

def main():
    with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
        path = Path(temp)
        build.bundle(path, game_only=True)
        html = (path / build.GAME).read_text()
        html = html.replace('return {render,cadence,model,renderer,controls,ward,scene,patient,headwear,',
                            'return {shot,roomLights,focusLight,update,render,cadence,model,renderer,controls,ward,scene,patient,headwear,')
        session = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),
                                     args=['--enable-unsafe-swiftshader', '--disable-dev-shm-usage'])
        page, errors = browser.launch_page(session, html)
        count = page.evaluate(RENDER)
        assert count == 37
        for i in range(count):
            key = page.evaluate('i=>iconFrame(i)', i)
            assert not errors, errors
            print(i, key, flush=True)
        data = base64.b64decode(page.evaluate("()=>iconFile()"))
        assert data[8:12] == b'WEBP'
        (ROOT/'assets'/'salon.webp').write_bytes(data)
        session.close()

if __name__ == '__main__':
    main()
