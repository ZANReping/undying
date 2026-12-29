"""Capture the outfit and knitwear examples from an offline build.

Works without network access. Always use the actual in-game camera and the
wardrobe renderer. The catalogue sheet is assembled from UI vectors.
"""
from __future__ import annotations

import argparse
import base64
import os
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests'))
import browser as fixture

LOOKS = (
    ('tunic', 'tunic.indigo.blush.petal', .115),
    ('storm', 'storm.indigo.tank.none', -.26),
    ('ribbon', 'ribbon.denim.blush.petal', .34),
    ('tee', 'tee.denim.sun.biker', -.33),
)

SETUP = """
() => {
 s.motion=false
 s.footwear=barePair()
 avatar.patient.footwear.loose.clear()
 avatar.controls.reset(true)
 openWardrobe({edit:'outerTop'})
 const v=el('dressView')
 v.style.cssText='width:630px;height:690px;max-height:none;max-width:none;flex:none'
 return [v.offsetWidth,v.offsetHeight]
}
"""

WARDROBE = """
([key,yaw])=>{
 const v=el('dressView')
 s.outfit=v.fitting=key
 drawWounds()
 Object.assign(v.pose,{yaw,pitch:.025,roll:0,full:false,feet:false,zoom:1.03})
 v.edit=(v.edit||0)+1
 avatar.render(performance.now()+732)
 return v.toDataURL('image/webp',.973)
}
"""

SYMBOLS = """
async () => {
 const cn=document.createElement('canvas')
 cn.width=912
 cn.height=758
 const g=cn.getContext('2d')
 const grad=g.createLinearGradient(0,0,912,758)
 grad.addColorStop(0,'#162237')
 grad.addColorStop(.55,'#0e1625')
 grad.addColorStop(1,'#1a2032')
 g.fillStyle=grad
 g.fillRect(0,0,912,758)
 const font='system-ui,"Noto Sans CJK SC",sans-serif'
 function label(text,x,y,size,ink,bold=600){
  g.textAlign='center'
  g.fillStyle=ink
  g.font=bold+' '+size+'px '+font
  g.fillText(text,x,y)
 }
 async function draw(slot,id,x,y,w,h){
  const [title,cost]=garmentCatalog[id]
  const icon=new Image()
  const xml=pieceIcon(slot,id).replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" width="840" height="760" ')
  icon.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(xml)
  await icon.decode()
  g.fillStyle='#e5effa0b'
  g.strokeStyle='#d9eaff31'
  g.lineWidth=1.5
  g.beginPath()
  g.roundRect(x,y,w,h,18)
  g.fill()
  g.stroke()
  const width=Math.min(w*.94,(h-96)*840/760),height=width*760/840
  g.drawImage(icon,x+(w-width)*.5,y+(h-height-83)*.5,width,height)
  const baseline=h>500?y+h*.775:y+h-60
  label(title,x+w*.5,baseline,26,'#f0f4ff')
  label(cost+' 金币',x+w*.5,baseline+34,21,'#ffce80',500)
 }
 await document.fonts.ready
 await Promise.all([
  draw('top','tank',20,20,304,718),
  draw('top','blush',340,20,268,351),
  draw('top','sun',624,20,268,351),
  draw('bottom','biker',340,387,268,351),
  draw('bottom','petal',624,387,268,351)
 ])
 return cn.toDataURL('image/webp',.976)
}
"""

KNIT = """
(stage)=>{
 const a=avatar,c=a.controls,props=a.ward.props,V=THREE.Vector3
 const {p,item}=Array.from(a.patient.footwear.loose.live.values())[0]
 const world=k=>new V().fromArray(item.pos,k).applyQuaternion(p.q).add(p.pos)
 const tick=n=>{for(let j=0;j<n;j++)props.tick()}
 if(stage===0)tick(212)
 else if(stage===1){
  const at=world(15)
  props.begin(p,at)
  props.move(at.x,at.y,wardFloorZ+201)
  tick(88)
 }else{
  props.move(-96,706,wardFloorZ+13)
  tick(55)
  props.release()
  tick(144)
 }
 const box=new THREE.Box3()
 for(let k=0;k<item.pos.length;k+=3)box.expandByPoint(world(k))
 const span=box.getSize(new V()),m=box.getCenter(new V())
 c.state.center.set(m.x,-m.y,m.z)
 Object.assign(c.state,{
  distance:Math.max(112,span.x,span.y,span.z)*2.28,
  tilt:stage===1?1.17:.40,turn:stage===1?.38:-.47,roll:0
 })
 c.place()
 a.render(performance.now()+105)
 const original=a.renderer.domElement,side=a.renderer.getViewport(new THREE.Vector4()).z
 const image=surface2D(side).canvas,ctx=image.getContext('2d')
 ctx.drawImage(original,0,original.height-side,side,side,0,0,side,side)
 return {data:image.toDataURL('image/webp',.974),span:span.toArray(),center:m.toArray(),side}
}
"""


def capture(out: Path, name: str, uri: str) -> None:
    assert uri.startswith('data:image/webp;base64,'), name
    data = base64.b64decode(uri.split(',', 1)[1], validate=True)
    assert data[:4] == b'RIFF' and data[8:12] == b'WEBP' and len(data) > 1600, (name, len(data))
    (out / (name + '.webp')).write_bytes(data)
    print(name, len(data), flush=True)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument('build', type=Path)
    parser.add_argument('destination', type=Path)
    args = parser.parse_args()
    args.destination.mkdir(parents=True, exist_ok=True)
    fixture.ENTRY='http://localhost:3000/offline?trial=29&focus=knit'
    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            headless=True,
            executable_path=os.environ.get('CHROMIUM'),
            args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
        )
        page, errors = fixture.launch_page(browser, args.build.read_bytes())
        try:
            page.set_viewport_size({'width':1366, 'height':1050})
            page.wait_for_function("typeof avatar !== 'undefined' && !!avatar?.patient?.footwear?.loose?.live?.size")
            for stage in range(3):
                info = page.evaluate(KNIT, stage)
                capture(args.destination, 'knit' + str(stage), info.pop('data'))
                print(info)
            print('studio', page.evaluate(SETUP))
            for name, key, yaw in LOOKS:
                capture(args.destination, name, page.evaluate(WARDROBE, [key, yaw]))
            capture(args.destination, 'inner', page.evaluate(SYMBOLS))
            assert not errors, errors
        finally:
            browser.close()


if __name__ == '__main__':
    main()

