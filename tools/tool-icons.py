"""Render isolated 3D tools. Use --web-only to retain the native atlas."""
from pathlib import Path
import sys
import os
import base64
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parents[1]

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=['--enable-unsafe-swiftshader'])
    page=browser.new_page()
    page.add_script_tag(path=ROOT/'three.min.js')
    page.add_script_tag(path=ROOT/'instruments.js')
    render="""web=>{
      const T=THREE,kit=makeInstruments(T),scene=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,.1,1500)
      const r=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true,alpha:true})
      r.setSize(410,410,false);r.setClearColor(0,0)
      const atlas=document.createElement('canvas').getContext('2d')
      atlas.canvas.width=164*(web?1:3);atlas.canvas.height=164*(web?1:4)
      atlas.imageSmoothingQuality='high'
      scene.add(new T.HemisphereLight(0xf2f9ff,0xc0acb0,1.55))
      cam.position.set(0,0,500)
      for(const [x,y,z,color,power] of [[-250,490,320,0xffebcf,3.14],[-70,-140,440,0xd1e4ff,1.45],[450,-200,-121,0x94d6ff,2.05]]){
        const l=new T.DirectionalLight(color,power);l.position.set(x,y,z);scene.add(l)
      }
      for(let i=web?12:0;i<(web?13:12);i++){
        const model=kit.get(i+13),obj=model.root
        scene.add(obj)
        obj.rotation.set([.61,.78,.39,.35,.32,.5,.19,.23,.54,.28,.31,.48,.21][i],web?.38:.12,[.69,.68,.81,.78,.82,.84,.58,.68,.95,.74,.66,.71,3.92][i],'ZXY')
        if(web)model.animate(0,.42)
        const box=new T.Box3().setFromObject(obj,true),center=box.getCenter(new T.Vector3())
        const size=box.getSize(new T.Vector3()),k=Math.max(size.x,size.y)*.568
        if(!(k>8&&k<99))throw Error("invalid icon proportions "+i)
        obj.position.sub(center)
        cam.left=cam.bottom=-k;cam.right=cam.top=k;cam.updateProjectionMatrix()
        r.render(scene,cam)
        const x=(i%3)*164,y=web?0:(i/3|0)*164
        atlas.shadowColor='rgba(7,9,18,.9)';atlas.shadowBlur=7;atlas.shadowOffsetY=6
        atlas.drawImage(r.domElement,x,y,164,164)
        scene.remove(obj)
      }
      r.dispose()
      return atlas.canvas.toDataURL('image/webp',.95)
    }"""
    extra=page.evaluate(render,True)
    if '--web-only' in sys.argv:
        src='data:image/webp;base64,'+base64.b64encode((ROOT/'native/ui/art/extra.webp').read_bytes()).decode('ascii')
    else:
        src=page.evaluate(render,False)
    browser.close()
    start='const toolSheets=['
    p=ROOT/'icons.js'
    body,marker,_=p.read_text().partition(start)
    if not marker:
        raise ValueError('Missing tool sheet table')
    def webp(name):
        data=(ROOT/'assets'/name).read_bytes()
        return 'data:image/webp;base64,'+base64.b64encode(data).decode('ascii')
    sheets=[(0,4,3,webp('instruments.webp')),(12,1,1,webp('tweezers.webp')),(13,3,4,src),(25,1,1,extra)]
    rows=[f" {{first:{first},cols:{w},rows:{h},src:'{url}'}}" for first,w,h,url in sheets]
    p.write_text(body+start+'\n'+',\n'.join(rows)+'\n]\n')
    Path(sys.argv[1]).with_name('new-tools.webp').write_bytes(base64.b64decode(src.split(',')[1]))
    Path(sys.argv[1]).with_name('web-tool.webp').write_bytes(base64.b64decode(extra.split(',')[1]))
    print('Bundled in-game tools 14–26',len(src),len(extra))
