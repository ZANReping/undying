from pathlib import Path
import base64,time,os
from contextlib import contextmanager
from playwright.sync_api import sync_playwright
source=Path(__file__).resolve().parent
game=source.parents[1]

@contextmanager
def isolated_game(d=None):
 """Run the bundled renderer from disk, rejecting external requests."""
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=['--enable-unsafe-swiftshader'])
  t=b.new_page(viewport=dict(width=1120,height=840))
  errors=[]
  t.set_default_timeout(210000)
  t.on('pageerror',lambda e:(print('JS error',e),errors.append(e)))
  t.on('console',lambda e:(print('GL error',e.text[:1200]),errors.append(e.text)) if e.type=='error' else None)
  def route(r):
   if not r.request.url.startswith('http://localhost:3000/'):return r.abort()
   name=r.request.url.split('3000/')[-1].split('?',1)[0] or 'index.html'
   if name=='map.bin' and d is not None:return r.fulfill(path=d/'atlas.bin')
   p=(game/name).resolve()
   if p.is_relative_to(game) and p.is_file():return r.fulfill(path=p)
   r.abort()
  t.route('**/*',route)
  t.add_init_script('{window.wardFullQuality=true;const frame=requestAnimationFrame.bind(window);window.requestAnimationFrame=f=>f.name==="animate"?0:frame(f)}')
  t.goto('http://localhost:3000/')
  t.wait_for_function('ready&&avatar?.patient?.map.image?.width',polling=100)
  try:
   yield t
   assert not errors,errors
  finally:
   b.close()

if __name__=='__main__':
 d=Path(os.environ['RIG_STAGE'])
 clock=time.monotonic()
 with isolated_game(d) as t:
  print('Game ready',time.monotonic()-clock)
  print('bake',t.evaluate('async ([blink,outfit,bite])=>{'+(source/'bake.js').read_text()+';return await bake(4096,blink,outfit,bite)}',[int(os.environ.get('RIG_LIDS',0)),os.environ.get('RIG_OUTFIT','sailor'),os.environ.get('RIG_BITE')=='1']))
  for i,name in enumerate(['color','orm','detail']):
   data=t.evaluate('n=>window.capture(n)',i)
   (d/(name+'.png')).write_bytes(base64.b64decode(data))
   print(name,len(data),round(time.monotonic()-clock,1))
