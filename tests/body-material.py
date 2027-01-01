"""Compare the fitted skin shader with and without its two local pigment masks.

Keep automatic draws off. Both passes render the same indexed torso or
saddle triangles to an sRGB buffer. No screenshots or external requests.
"""
import argparse
import os
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright
from browser import launch_page


class BodyOnly:
    def __init__(self, client):
        self.client = client

    def new_page(self, **kwargs):
        page = self.client.new_page(**kwargs)
        page.add_init_script("""{
          for (let t of [WebGLRenderingContext,WebGL2RenderingContext]){
            for(let key of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced','drawRangeElements']){
              let op=t.prototype[key];if(!op)continue
              t.prototype[key]=function(...args){if(window.testTorso) return op.apply(this,args)}
            }
          }
        }""")
        return page


def launch_site(client, root, touch, fallback):
    """Exercise real low-resolution uploads before swapping the two maps."""
    origin = 'http://localhost:3000'
    files = {f.relative_to(root).as_posix(): f for f in root.rglob('*') if f.is_file()}
    errors = []
    high = {'assets/scan/color.jpg', 'assets/scan/normal.jpg'}
    requested = set()

    def serve(route):
        url = urlsplit(route.request.url)
        key = url.path[1:] or 'index.html'
        if url.scheme+'://'+url.netloc != origin or key not in files:
            errors.append('unexpected request '+key)
            return route.abort()
        if key in high:
            requested.add(key)
            if fallback:
                return route.fulfill(content_type='image/jpeg', body=b'')
        return route.fulfill(path=files[key])

    page = client.new_page(viewport={'width': 390, 'height': 844} if touch else {'width': 1280, 'height': 800},
                           is_mobile=touch, has_touch=touch, service_workers='block')
    page.set_default_timeout(160000)
    page.route('**/*', serve)
    page.on('pageerror', lambda err: errors.append(str(err)[:300]))
    page.on('console', lambda m: errors.append(m.text[:300]) if m.type == 'error' else None)
    page.add_init_script("""{
      const frame=requestAnimationFrame.bind(window)
      window.requestAnimationFrame=f=>f.name==='animate'?0:frame(f)
    }""")
    page.goto(origin+'/')
    page.wait_for_function("wardLoader.failed || (typeof ready !== 'undefined' && ready)")
    assert page.evaluate('ready && !wardLoader.failed'), errors
    ok, sizes, error = page.evaluate("""async()=>{
      s.sound=false
      const ok=await wardStream.refineMaps()
      renderFigure(100)
      const {renderer,patient}=avatar
      const maps=[patient.map,patient.mesh.material.normalMap]
      for(const texture of maps)renderer.initTexture(texture)
      return [ok,maps.map(t=>t.image.width),renderer.getContext().getError()]
    }""")
    assert requested == high and ok == (not fallback), (requested, ok, errors)
    assert sizes == [2048 if fallback else 4096]*2 and error == 0, (sizes, error, errors)
    return page, errors


TEST = r"""() => {
 const {patient,renderer:r,scene}=avatar, T=THREE,gl=r.getContext(),{mesh}=patient
 const src=mesh.geometry,raw=src.attributes.rest.array,reg=patient.sections.regionAt
 const mat=mesh.material,ref=mat.clone()
 ref.defines={...mat.defines}
 ref.customProgramCacheKey=()=>'test/untinted/'+mat.customProgramCacheKey()
 let replaced=0
 ref.onBeforeCompile=(shader,renderer)=>{
   mat.onBeforeCompile(shader,renderer)
   const prev=shader.fragmentShader
   shader.fragmentShader=prev.replace(/if\(kind==4\.\)bareSkin\([^;]+;/,'')
   if(shader.fragmentShader===prev)throw Error('missing skin material call')
   replaced++
 }
 const n=256,rt=new T.WebGLRenderTarget(n,n),actual=new Uint8Array(n*n*4),plain=actual.slice()
 rt.texture.colorSpace=T.SRGBColorSpace
 const W=new T.Scene(),V=T.Vector3
 W.add(new T.AmbientLight(0xffffff,.83))
 const light=new T.DirectionalLight(0xffffff,.63);light.position.set(-55,140,170);W.add(light)
 const rows=[],geo=new T.BufferGeometry()
 for(const [k,a]of Object.entries(src.attributes))geo.setAttribute(k,a)
 const body=new T.Mesh(geo,mat);body.matrixAutoUpdate=false;body.frustumCulled=false;W.add(body)
 const c=new T.OrthographicCamera(-34,34,34,-34,.1,500)
 const paint=(material,out)=>{
  body.material=material
  window.testTorso=true
  try{
    r.setRenderTarget(rt);r.clear();r.render(W,c)
    r.readRenderTargetPixels(rt,0,0,n,n,out)
    if(gl.getError()||gl.isContextLost())throw Error('WebGL error')
  }finally{window.testTorso=false;r.setRenderTarget(null)}
 }
 let time=1100
 const select=(upper,front=false)=>{
  const keep=i=>{
   if(i<patient.scanned||i>=patient.vertexCount)return false
   const id=reg[i]
   if(id!==3&&id!==5&&id!==6)return false
   const k=i*3,w=Math.abs(raw[k]),y=raw[k+1],z=raw[k+2]
   if(front)return w<9&&y>251&&y<274&&z>15
   return upper?(id===3&&w<31&&y>132&&y<169&&z>9):(w<10&&y>265&&y<295&&Math.abs(z+2.4)<22)
  }
  const f=[],I=src.index.array
  for(let j=0;j<src.drawRange.count;j+=3)
   if(keep(I[j])&&keep(I[j+1])&&keep(I[j+2]))f.push(I[j],I[j+1],I[j+2])
  if(f.length<200)throw Error('empty torso '+upper+' '+s.outfit)
  geo.setIndex(f)
  const centre=new V(314,upper?152:front?264:279,upper?32:front?21:-2.4).applyMatrix4(body.matrix)
  const frontal=upper||front
  const axis=new V(0,frontal?0:1,frontal?1:0).transformDirection(body.matrix)
  c.position.copy(centre).addScaledVector(axis,150)
  c.up.set(0,frontal?-1:0,frontal?0:1).transformDirection(body.matrix)
  c.zoom=upper?1:front?2.4:1.6;c.lookAt(centre);c.updateProjectionMatrix()
  paint(mat,actual);paint(ref,plain)
  let count=0,change=0,peak=0,total=0
  for(let j=0;j<actual.length;j+=4){
   if(actual[j+3]>4)count++
   const delta=Math.max(...[0,1,2].map(k=>Math.abs(actual[j+k]-plain[j+k])))
   total+=delta;if(delta>2)change++;peak=Math.max(peak,delta)
  }
  return {count,change,peak,total,tri:f.length/3}
 }
 r.setClearColor(0,0);r.shadowMap.needsUpdate=false
 function check(outfit,tights,tone,expectUpper,expectLower){
  Object.assign(s,{outfit,designs:{},tights,skinTone:tone,motion:false,marks:[],far:false,pain:0})
  markRevision++;rebuildRig()
  for(let j=0;j<8;j++)simulate()
  const draw=r.render
  r.render=()=>scene.updateMatrixWorld(true)
  try{avatar.render(time+=300)}finally{r.render=draw}
  body.matrix.copy(mesh.matrixWorld)
  // The fitted and layered programs have different cache keys.
  ref.needsUpdate=true
  const chest=select(true),saddle=select(false),front=select(false,true)
  const expect=(m,show)=>m.count>=1000&&(show?m.peak>=2&&m.total>=1200:m.change===0)
  rows.push({outfit,tights,tone,chest,saddle,front,
   pass:expect(chest,expectUpper)&&expect(saddle,expectLower)&&expect(front,expectLower)})
 }
 check('none',0,'',true,true)
 check('none',0,'#6d4533',true,true)
 check('none',1,'',true,false)
 check('none',2,'',true,false)
 check('none',3,'',true,false)
 check('none',4,'',true,false)
 check('gym-none',0,'',false,true)
 check('none-underwear',0,'',true,false)
 check('underwear',0,'',false,false)
 check('none.none.tank.none',0,'',false,false)
 check('none.none.blush.lemon',0,'',false,false)
 check('none.none.sun.none',0,'',false,true)
 check('none.none.none.petal',0,'',true,false)
 check('none',0,'',true,true)
 ref.dispose();rt.dispose()
 return {rows,replaced,version:document.documentElement.dataset.version}
}"""


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('game', type=Path)
    cli.add_argument('--touch', action='store_true')
    cli.add_argument('--fallback', action='store_true', help='Simulate failed decoding of both streamed 4K maps.')
    args = cli.parse_args()
    if args.fallback and not args.game.is_dir():
        cli.error('--fallback requires the hosted dist directory')
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'), headless=True,
                                     args=['--enable-unsafe-swiftshader'])
        try:
            if args.game.is_dir():
                page, errors = launch_site(BodyOnly(browser), args.game, args.touch, args.fallback)
            else:
                page, errors = launch_page(BodyOnly(browser), args.game.read_bytes(), args.touch)
            report = page.evaluate(TEST)
            assert not errors, errors
            assert report['replaced'] >= 2, 'missing layered material program'
            for row in report['rows']:
                assert row['pass'], row
            print('OK', report['version'], len(report['rows']), 'outfit and tint comparisons',
                  'touch' if args.touch else 'desktop')
        finally:
            browser.close()
