"""Play the frame-cost trajectories in a network-isolated mobile browser.

By default, measure the game with live WebGL and force completion of one
pixel per displayed frame. This deliberately includes GPU waits. --cpu
omits the rasterizer during the sampled interval for CPU comparisons.
Initial and final frames in both modes are real WebGL draws. The
fixed-work run advances the display clock by --interval ms per draw.
Use --clock instead to include adaptive solver catch-up.
"""
import argparse
import json
import os
from pathlib import Path

from browser import launch_page
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
PREFIX = """opts=>{
 const a=avatar,{position,normal}=a.patient.mesh.geometry.attributes
 const r=a.renderer,draw=r.render,gl=r.getContext(),sample=new Uint8Array(4)
 const assert=(v,msg)=>{if(!v)throw Error(msg||'frame assertion')}
 assert.equal=(a,b,msg)=>assert(a===b,msg)
 const process={env:opts,threadCpuUsage(){return {user:performance.now()*1000,system:0}}}
 let report,shadowCalls=0,nDraws=0,index=-1000,portraits=0
 const console={log:line=>report=JSON.parse(line)}
 Object.assign(faceState,{started:-1000,next:Infinity})
 r.render=function(scene,camera){
  if(index>=0){nDraws++;if(this.shadowMap.needsUpdate)shadowCalls++}
  if(opts.cpu||index< -4){
   this.shadowMap.needsUpdate=false
   scene.updateMatrixWorld()
  }else return draw.call(this,scene,camera)
 }
 function sync(){gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,sample)}
 sync()
 try{
"""
SUFFIX = """
 }finally{r.render=draw}
 const more={shadowCalls,nDraws,adaptiveView:a.distanceView?.stats?.moving,bodyTriangles:a.distanceView?.stats?.triangles,portraits:a.portraitFrames-portraits,viewport:r.getViewport(new THREE.Vector4()).z}
 r.shadowMap.needsUpdate=true
 a.render(performance.now())
 sync()
 return {...report,...more,calls:r.info.render.calls,triangles:r.info.render.triangles,error:gl.getError(),lost:gl.isContextLost()}
}"""


def measure(browser, file, opts):
    bench = (HERE / 'frame-cost.js').read_text()
    bench = bench.replace('drag(i)\n', '''drag(i)
   index=i
   if(i===-4)r.shadowMap.needsUpdate=true
   if(i===0)portraits=a.portraitFrames
''')
    bench = bench.replace('simulate();t+=17', 'simulate();t+=opts.interval;updateExpression(t,opts.interval);a.cadence(opts.interval)')
    bench = bench.replace('const end=now()', 'if(!opts.cpu&&i>=-4)sync();const end=now()')
    page, errors = launch_page(browser, file.read_bytes(), True)
    try:
        result = page.evaluate(PREFIX + bench + SUFFIX, opts)
        assert not errors and not result['lost'] and not result['error'], (errors, result)
        return result
    finally:
        page.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('bundles', type=Path, nargs='+')
    parser.add_argument('--cpu', action='store_true')
    parser.add_argument('--case', default='stack')
    parser.add_argument('--outfit', default='sailor')
    parser.add_argument('--frames', type=int)
    parser.add_argument('--clock', type=float, default=0)
    parser.add_argument('--interval', type=float, default=40)
    parser.add_argument('--no-adapt', action='store_true')
    args = parser.parse_args()
    config = dict(CASE=args.case, STEP_MS=args.clock, LOOK=args.outfit, cpu=args.cpu, interval=args.interval,
                  ADAPT='0' if args.no_adapt else '1', FRAMES=args.frames or (180 if args.cpu else 30))
    with sync_playwright() as playwright:
        client = playwright.chromium.launch(executable_path=os.getenv('CHROMIUM'),
                                            args=['--enable-unsafe-swiftshader'])
        print('Chromium', client.version, 'CPU only' if args.cpu else 'WebGL + readback', flush=True)
        for file in args.bundles:
            print(file, json.dumps(measure(client, file, config)), flush=True)
        client.close()
