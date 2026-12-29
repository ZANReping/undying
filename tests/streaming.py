"""Exercise staged WebGL loading against local source files.

Run with Playwright for Chromium. No listening service or external network
is required. The loader receives deliberately delayed, missing, truncated
and full-quality assets over intercepted HTTP requests.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os,sys,time
root=Path(__file__).resolve().parents[1]
modes=['delay','no4k','nomip','noMesh','badMesh','fullFail','noMotion','shortMotion']
list_modes=sys.argv[1:] or modes
if not set(list_modes)<=set(modes):raise SystemExit('Unknown test, choose from '+', '.join(modes))
entry='http://localhost:3000/'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=['--enable-unsafe-swiftshader'])
 for mode in list_modes:
  print('begin',mode,flush=True)
  t=b.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,service_workers='block')
  t.set_default_timeout(150000)
  errors=[];requests=[];deferred=[]
  t.on('pageerror',lambda e:errors.append(str(e)))
  def route(r):
   assert r.request.url.startswith(entry)
   fname=r.request.url[len(entry):].split('?')[0] or 'index.html'
   p=(root/fname).resolve()
   assert p.is_relative_to(root.resolve())
   requests.append(fname)
   if p.suffix=='.jpg':
    if mode in ('no4k','fullFail'):return r.abort()
    if mode=='delay':
     deferred.append((r,p));return
   if p.name.endswith('mip.webp') and mode=='nomip':return r.abort()
   if p.name=='motion.bin':
    if mode=='noMotion':return r.abort()
    if mode=='shortMotion':return r.fulfill(body=p.read_bytes()[:777])
   if p.name=='mesh.bin':
    if mode=='noMesh':return r.abort()
    if mode=='badMesh':return r.fulfill(body=p.read_bytes()[:65536])
   assert p.is_file(),fname
   r.fulfill(path=p)
  t.route('**/*',route)
  t.add_init_script("""{
    window.steps=[]
    new MutationObserver(changes=>{
      const bar=document.getElementById('loadBar')
      if(!bar)return
      for(const event of changes)if(event.target===bar){
        steps.push([bar.value,document.getElementById('loadPhase').textContent,
          document.getElementById('loadDetail').textContent])
      }
    }).observe(document,{subtree:true,attributes:true,attributeFilter:['value']})
    const frame=window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame=f=>f.name==='animate'?0:frame(f)
    window.widths=()=>[avatar.patient.map.image.width,avatar.patient.mesh.material.normalMap.image.width]
   }""")
  t.goto(entry+('?trial=16&focus=bite' if mode=='fullFail' else ''),wait_until='domcontentloaded')
  t.wait_for_function("wardLoader.failed || (typeof ready!='undefined'&&ready)",polling=100)
  ev=t.evaluate
  if mode in ('noMesh','badMesh'):
   assert ev('wardLoader.failed && !ready && !el("retry").hidden && el("game").inert && !localStorage.length')
   print('OK',mode,ev("el('loadNote').textContent"))
  else:
   assert ev('!wardLoader.failed && ready && !el("game").inert && el("loading").hidden')
   steps=ev('steps')
   assert len({phase for _,phase,_ in steps})>=21,steps
   assert steps[-1][0]==100 and all(a[0]<=b[0] for a,b in zip(steps,steps[1:])),steps
   assert any("MiB" in item and '4 / 4' in item for _,_,item in steps),steps
   if mode=='delay':
    assert ev('widths()')==[2048,2048]
    ev('wardStream.refineMaps();void 0')
    end=time.monotonic()+10
    while len(deferred)<2 and time.monotonic()<end:t.wait_for_timeout(40)
    assert len(deferred)==2,requests[-5:]
    ev('avatar.render(1200)')
    assert ev("avatar.portraitFrames>0&&!el('portrait').classList.contains('awaiting')")
    r,p=deferred[1];r.fulfill(path=p)
    t.wait_for_function("widths().includes(4096)",polling=100)
    assert sorted(ev('widths()'))==[2048,4096]
    r,p=deferred[0];r.fulfill(path=p)
   full=ev('wardStream.refineMaps()')
   expect=mode not in ('no4k','fullFail')
   assert full==expect
   assert ev('widths()')==[4096 if expect else 2048]*2
   assert ev('ready&&!wardLoader.failed&&!el("game").inert')
   moving=mode not in ('noMotion','shortMotion')
   assert ev('wardStream.motionIndices()')==moving
   assert ev('!!farIndices.sailorMoving')==moving
   assert ev('(()=>{avatar.distanceView.select(1194,392,true);return avatar.distanceView.stats.moving})()')==moving
   if mode=='delay':
    # The plain inset is itself the current source for the inspector.
    # Pixel filtering uses a different surface and must not feed back.
    ev("""()=>{
     const face=el('face')
     for(const [pixel,t] of [[false,1760],[true,1850],[false,1930]]){
      s.pixel=pixel
      const n=avatar.portraitFrames
      avatar.render(t)
      const side=pixel?700:420
      if(avatar.portraitFrames!==n+1||face.width!==side||face.height!==side||
         (closeup.canvas===face)===pixel)throw Error('stale portrait source')
      const c=face.getContext('2d').getImageData(side/2-35,side/2-35,70,70).data
      let low=255,high=0
      for(let k=0;k<c.length;k+=4){
       if(!c[k+3])throw Error('unpainted portrait')
       low=Math.min(low,c[k]);high=Math.max(high,c[k])
      }
      if(high-low<5)throw Error('empty portrait')
     }
    }""")
   assert requests.count('assets/scan/motion.bin')==1
   assert requests.count('assets/scan/mesh.bin')==1
   assert all(requests.count('assets/scan/'+k+'.jpg')<=(2 if mode=='fullFail' else 1) for k in ('color','normal'))
   print('OK',mode,ev('widths()'),ev("!!localStorage.length"))
  assert not errors,errors
  t.close()
 b.close()

