"""Check all seven bodice patterns in the real WebGL renderer."""
import argparse
import base64
import os
from pathlib import Path

from playwright.sync_api import sync_playwright
from browser import launch_page

CASES = ['storm', 'tunic', 'tee', 'ribbon', 'tank', 'blush', 'sun']
POSE = """([item,photo])=>{
 const inner=['tank','blush','sun'].includes(item)
 const key=layerKey(inner?'none':item,item==='tank'?'none':'gym',inner?item:'tank','none')
 Object.assign(s,{outfit:key,motion:false,detail:true,pixel:false,marks:[],palette:0})
 markRevision++;rebuildRig()
 for(let j=0;j<40;j++)simulate()
 const a=avatar,c=a.controls
 c.reset(true);c.state.center.set(314,inner?-171:-195,2)
 Object.assign(c.state,{distance:inner?267:348,turn:0,tilt:0,roll:0})
 c.place();a.render(2860)
 const canvas=a.renderer.domElement,res=a.renderer.getViewport(new THREE.Vector4()).z
 const g=surface2D(res)
 g.drawImage(canvas,0,canvas.height-res,res,res,0,0,res,res)
 const data=g.getImageData(0,0,res,res).data
 let count=0
 for(let j=0;j<data.length;j+=96)if(data[j]+data[j+1]+data[j+2]>230)count++
 if(count<res*res/1000)throw Error('empty viewport '+item)
 if(dressFit(s.outfit).visibleTop!==item)throw Error('wrong pattern '+item)
 return photo?g.canvas.toDataURL('image/webp',.97).split(',')[1]:null
}"""


def check(bundle, shots, garments):
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),
                                   args=['--enable-unsafe-swiftshader'])
        page,errors=launch_page(browser,bundle.read_bytes())
        for key in garments or CASES:
            data=page.evaluate(POSE,[key,shots])
            assert not errors, errors
            if shots:
                (bundle.parent/(key+'.webp')).write_bytes(base64.b64decode(data))
            print(key,'OK')
        browser.close()


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('bundle',type=Path)
    parser.add_argument('--shots',action='store_true')
    parser.add_argument('--styles',nargs='+',choices=CASES)
    args=parser.parse_args()
    check(args.bundle,args.shots,args.styles)
