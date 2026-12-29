"""Regenerate the four shop-guide product views from the actual game meshes."""
import argparse
import base64
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
STUDIO = """
 const clamp=(x,a=0,b=100)=>Math.min(b,Math.max(a,x))
 const T=THREE,V=T.Vector3
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true})
 renderer.setSize(600,460)
 renderer.outputColorSpace=T.SRGBColorSpace
 const scene=new T.Scene(),assembly=tailorHeadwear(T,'cloud')
 const group=new T.Group()
 group.add(assembly.root)
 group.scale.y=-1
 scene.add(group)
 scene.add(new T.HemisphereLight(0xfff8f4,0xffdac3,.72))
 function light(col,a,b,c,p){
  const sun=new T.DirectionalLight(col,p)
  sun.position.set(a,b,c);scene.add(sun)
 }
 light(0xfff1dd,-4,6,5,1.28)
 light(0xd8e5ff,5,3,-3,.54)
 light(0xfff3e2,-2,5,-5,.74)
 const camera=new T.OrthographicCamera(-69,69,52.9,-52.9,.4,900)
 const board=document.createElement('canvas');board.width=1200;board.height=920
 const ctx=board.getContext('2d'); document.body.appendChild(board)
 function render(a,b,roll=0){
  camera.position.set(Math.sin(a)*Math.cos(b)*480,Math.sin(b)*480,Math.cos(a)*Math.cos(b)*480)
  camera.lookAt(0,0,0);camera.rotateZ(roll)
  const q=camera.quaternion.clone().invert()
  const frame=new T.Box3()
  const tmp=new V()
  group.updateWorldMatrix(true,true)
  assembly.root.traverse(o=>{
   if(!o.geometry)return
   const pos=o.geometry.attributes.position
   for(let i=0;i<pos.count;i++){
    tmp.fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld).applyQuaternion(q)
    frame.expandByPoint(tmp)
   }
  })
  camera.position.add(frame.getCenter(new V()).applyQuaternion(camera.quaternion))
  for(let j=0;j<4;j++){
   assembly.dye(j)
   renderer.render(scene,camera)
   ctx.clearRect(j%2*600,(j>>1)*460,600,460)
   ctx.drawImage(renderer.domElement,j%2*600,(j>>1)*460)
  }
  return [renderer.info.render.calls,renderer.info.render.triangles]
 }"""


def render(browser, output, sheet=None):
    output.mkdir(parents=True, exist_ok=True)
    page = browser.new_page(viewport={'width': 1200, 'height': 920})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('console', lambda msg: errors.append(msg.text[:640]) if msg.type == 'error' else None)
    page.set_content('<style>body{margin:0;background:#997d5a;overflow:hidden}canvas{display:block}</style>')
    for file in ('three.min.js', 'craft.js', 'millinery.js'):
        page.add_script_tag(content=(ROOT / file).read_text())
    page.add_script_tag(content=STUDIO)
    draws, faces = page.evaluate('render(.82,.26,.17)')
    assert 0 < draws <= 6 and faces > 0 and not errors, (draws, faces, errors)
    if sheet:
        page.screenshot(path=str(sheet))
    for index in range(4):
        raw = page.evaluate("""j=>{
           const c=document.createElement('canvas')
           c.width=600;c.height=460
           c.getContext('2d').drawImage(board,-(j%2)*600,-(j>>1)*460)
           return c.toDataURL('image/webp',.963)
        }""", index)
        (output / f'cap-{index}.webp').write_bytes(base64.b64decode(raw.split(',')[-1]))
    print('OK', draws, 'draws,', faces, 'triangles per cap')
    page.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', type=Path, default=ROOT/'assets/r30')
    parser.add_argument('--sheet', type=Path, help='Optional PNG comparison sheet')
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),
            args=['--enable-unsafe-swiftshader', '--disable-dev-shm-usage'])
        render(browser, args.out, args.sheet)
        browser.close()
