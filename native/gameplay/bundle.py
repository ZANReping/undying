"""Compose one side-effect-free V8 boot function from the R30 release sources.

Run after Three's math/scene library, native adapters, and core/bundle.py.
No file loading, network access or source evaluation by the game scripts.
"""
from pathlib import Path
import json
import re
import runpy

HERE = Path(__file__).resolve().parent


def replace_block(text, begin, end, replacement):
    a = text.index(begin)
    b = text.index(end, a + len(begin))
    return text[:a] + replacement + text[b:]


def adapt(name, src):
    if name == 'physics.js':
        # Touch devices need a bounded physics backlog even with dynamic
        # resolution disabled. Keep the original 60 Hz integrator and
        # complete every started contact solve, including release sampling.
        src = replace_block(src, ' const adaptive=s.far!==false\n const catching=',
                            ' const start=catching?', ''' const adaptive=nativeTouch||s.far!==false
 const catching=adaptive&&sim.lag>=2*step
''')
        src = replace_block(src, '  if(spent>step||done>1&&spent*', '   const stale=',
                            '  if(spent>step||done>1&&spent*(1+.85/done)>(nativeTouch?18:22)){\n')
    if name == 'post.js':
        src = replace_block(src, 'function outputLayer(', 'function updateSurfaceNormals',
                            'function showFace(){}\nfunction makeWardDisplay(){return {show(){},hold(){},resize(){}}}\n')
    if name == 'model.js':
        # At low FPS a time-only throttle expires on every frame. Budget
        # secondary cameras by frame as well, with a wall-clock deadline.
        for marker, replacement in [
            ('const remote=touch&&s.far!==false&&restIsland.asleep',
             'const remote=touch&&restIsland.asleep'),
            (' function cadence(dt,pacer){', ''' let passFrame=0,portraitFrame=-10,shadowFrame=-10
 function cadence(dt,pacer){
  passFrame++'''),
            ('  configureTargets()\n  // Redistribute', '''  renderer.updateSamples?.(interval,samples>=6&&pressure>0&&!quietView&&!dialog.open,computeHeavy<.4)
  configureTargets()
  // Redistribute'''),
            ('  const mobile=touch&&s.far!==false\n  // Cap readbacks', '''  const mobile=touch&&s.far!==false
  if(loaded&&!quietView&&!change&&!express&&age>=0&&age<600&&
     passFrame-portraitFrame<(interval>42?3:2))return
  // Cap readbacks'''),
            ('  lastPortrait=t;portraits++', '  portraitFrame=passFrame;lastPortrait=t;portraits++'),
            ('   if(steady&&quietView', '''   if(steady&&slowScene&&!quietView&&s.far!==false&&t-lastShadow<400&&
      (passFrame-shadowFrame<2||portraitFrame===passFrame&&passFrame-shadowFrame<3))return
   if(steady&&quietView'''),
            ('  shadowLayout=ward.fixtures.revision;', '  shadowFrame=passFrame;shadowLayout=ward.fixtures.revision;')
        ]:
            assert src.count(marker)==1, marker
            src=src.replace(marker,replacement)
        src = replace_block(src, 'const renderer=new T.WebGLRenderer', 'const scene=new T.Scene()', 'const renderer=new SceneOutput()\n ')
        src = replace_block(src, 'const gl=renderer.getContext(),ext=', 'const scale=software?', 'const software=!!renderer.softwareRaster\n ')
        src = src.replace("const density=typeof devicePixelRatio==='number'?devicePixelRatio:1", "let density=0")
        src = src.replace('if(targets&&adaptive===s.far', 'if(targets&&density===devicePixelRatio&&adaptive===s.far')
        src = src.replace('targets=wardTargets(touch,software,density,', 'density=devicePixelRatio;targets=wardTargets(touch,software,density,')
        src = src.replace('renderer.render(scene,cam)', "renderer.render(scene,cam,g===closeup?'face':g.canvas.id)")
        src = replace_block(src, '  g.save();g.setTransform(1,0,0,1,0,0)', ' // Reuse the light-space map', ' }\n')
        src = src.replace('if(inspector.bones&&mode>=3)', 'viewer.guide=null\n    if(inspector.bones&&mode>=3)')
        src = replace_block(src, " g.save();g.setTransform(1,0,0,1,0,0)\n g.lineCap='round'", 'function openModel(', '''
 lines.sort((l,r)=>r.a[2]+r.b[2]-l.a[2]-l.b[2])
 joints.sort((l,r)=>r.p[2]-l.p[2])
 g.canvas.guide={width:W,height:H,lines,joints}
}
''')
    if name == 'instruments.js':
        src = replace_block(src, '   r.render(scene,cam)', '  }finally{', '   r.render(scene,cam,view.id)\n')
    if name == 'workshop.js':
        # Sample the last resolved world texture. The shared draw framebuffer
        # can be multisampled or already serving a portrait at this point.
        src = replace_block(src, '  const gl=renderer.getContext(),col=', '  const inked=ink.read(q)', '''
  const col=globalThis.__readPixel?.(roomFrame.fx(x),roomFrame.fy(y))||[0,0,0]
''')
    if name == 'wardrobe.js':
        src = src.replace('img=new Image()', "img=document.createElement('img')")
        # Racks are native scroll controls. Trigger the existing callback on
        # viewport resize and detach it with the dialog.
        src = src.replace("const reflow=new ResizeObserver(revealRacks)", "const reflow={observe:()=>window.addEventListener('resize',revealRacks),disconnect:()=>window.removeEventListener('resize',revealRacks)}")
    if name == 'hud.js':
        src = replace_block(src, 'const hudFold=', 'function makeQuickTools', 'const hudFold=(_,apply)=>apply()\n')
    if name == 'cues.js':
        # Keep original tool mappings, variation, material response and motor logic.
        src = replace_block(src, ' async function decode()', ' function hush(', (HERE/'audio.js').read_text())
        src = replace_block(src, '  const node=ctx.createBufferSource()', ' function reaction(', '''
  const voice=priority===3, pitch=voice?1:rate*(1+(random()-.5)*(loop?.018:.072))
  const v={id:++voiceId,priority,voice}
  live.add(v)
  sendSound({type:'play',id:v.id,name,at,ms,pitch,gain,delay,loop})
  if(!loop)setTimeout(()=>live.delete(v),1000*delay+ms/pitch)
  return v
 }
''')
        src = replace_block(src, '   loop.node.playbackRate.', '  }\n  if(buffer)begin()', """
   sendSound({type:'update',id:loop.id,pitch:base*pitch,gain:level})
""")
        src = src.replace('switch(i){', "switch(i){\n   case -1:sound('click',.14,1.42);break\n   case -2:sound('pop',.22,1.52);break")
    if name == 'game.js':
        # Report actual fixed steps separately from the number of contacts.
        # Counters span precisely the same sampling window as the timings.
        src = src.replace('peak=0,skipped=0', 'peak=0,skipped=0,ticks=0')
        src = src.replace('peak=skipped=0', 'peak=skipped=ticks=0')
        src = src.replace('  skipped+=(simulation.dropped||0)-clock.prior',
                          '  ticks+=simulation.steps||0\n  skipped+=(simulation.dropped||0)-clock.prior')
        src = src.replace("'　接触峰值 '+peak+", "'　接触峰值 '+peak+'　步/帧 '+(ticks/count).toFixed(1)+")
        src = replace_block(src, "const key='undying-v2'", ' if(data&&Array.isArray(data.marks)){', '''
const trial=false
let s=initial(),canSave=true
try{
 const data=readProgress()
''')
        src = replace_block(src, ' try{localStorage.setItem', 'const unlocked=', '''
 progress=JSON.stringify(delta?{...s,power:s.power-delta,total:s.total-delta}:s)
 globalThis.__platform?.('save')
}
''')
        src = replace_block(src, 'let audio\nfunction sfx(', 'const actions=createActions()', '''
function sfx(n,surface=null,event){
 if(s.sound)actionCues.tool(n,surface,event)
}
''')
        src = src.replace('return {pick,reveal,sort,fold,toggle,quick}', 'return {pick,reveal,sort,fold,toggle,quick,order,slots}')
        src = replace_block(src, ' scope.clearRect(', 'function makeFrameMeter()', '}\n')
        src = replace_block(src, 'let frameMeter=s.showPerf', 'const renderTiming=', 'let frameMeter=s.showPerf===true?makeFrameMeter():null\n')
        src = replace_block(src, " openPanel('实验设置'", ' displaySettings()', '''
 openPanel('实验设置','<p>原生版 30.20.5 · 网页存档兼容 '+document.documentElement.dataset.version+'　'+(canSave?'进度自动保存在本机。':'存档写入失败，请导出进度备份。')+'</p>')
 button('导出存档',()=>globalThis.__platform?.('export')).id='exportSave'
 button('导入存档',()=>globalThis.__platform?.('import')).id='importSave'
 button('开源许可与素材',()=>globalThis.__platform?.('licenses')).id='notices'
 button('退出游戏',()=>globalThis.__platform?.('quit')).id='quitGame'
''')
        src = replace_block(src, " if(trial){\n  button('重新试用'", " button('清除存档", '')
        src = src.replace('s=initial();frameMeter?.remove()', 'resetProgress();s=initial();frameMeter?.remove()')
        src = src.replace('当前浏览器无法完整读写保留模型。请保持页面开启。', '存档中的部分保留模型无法读取。')
        src = replace_block(src, "el('full').onclick=", 'dialog.onclick=', "el('full').onclick=()=>globalThis.__platform?.('fullscreen')\n")
        src = replace_block(src, ' // Reuse the unfiltered 3D portrait', ' view.onpointermove=', '')
        src = replace_block(src, '// Optional close-ups for the comparison page.', 'function burst(', '')
        src = src[:src.index("const scope=el('scope')")]
    return src


def build(root: Path) -> str:
    root = Path(root)
    index = (root/'index.html').read_text(encoding='utf-8')
    version = re.search(r'data-version="([^"]+)"', index)[1]
    # Only widget definitions. No style sheets, document shell, executable
    # markup, navigation, loading screen or graphical presentation.
    controls = index[index.index('<main '):index.index('</dialog>')+9]
    controls = controls.replace(' inert aria-busy="true"', '')
    transform = runpy.run_path(str(root/'native/core/bundle.py'))['transform']
    statements = ["'use strict'", 'globalThis.nativeBoot=function(nativeWidth,nativeHeight,nativeTouch,saveJson,nativeScale=1){',
                  (HERE/'widgets.js').read_text(),
                  f"document.documentElement.dataset.version={json.dumps(version)}",
                  f"document.innerHTML={json.dumps(controls, ensure_ascii=False)}"]
    for name in re.findall(r'<script src="([^"?]+)', index):
        if name in ('three.min.js', 'kernels.js'):
            continue
        source = transform(name, (root/name).read_text(encoding='utf-8'))
        if name in ('stream.js','archive.js','icons.js'):
            source = (HERE/name).read_text()
        statements.append(f'// {name}\n'+adapt(name, source))
    statements.append((HERE/'samples.js').read_text())
    statements.append((HERE/'bridge.js').read_text())
    return ';\n'.join(statements[:1]) + ';\n' + statements[1] + '\n' + ';\n'.join(statements[2:]) + '\n}\n'
