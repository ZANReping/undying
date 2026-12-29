"""Compare the native solver against scalar JS in V8 or web kernels in Node."""
import argparse
import ast
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(HERE.parent))
from bundle import build, transform

TESTS = ROOT / 'tests'
SOURCE = (TESTS / 'continuity.cjs').read_text()
FILES = ast.literal_eval(re.search(r"(\['post'.*?\])\.map", SOURCE)[1])
SCENES = ast.literal_eval(re.search(r"SCENES = (\[.*?\])", (TESTS/'mesh-equivalence.py').read_text(), re.S)[1])


def script(mode, test, options):
    prelude = (HERE / 'prelude.js').read_text()
    if test == 'unit':
        collision = (ROOT / 'collision.js').read_text()
        post = (ROOT / 'post.js').read_text()
        ward = (ROOT / 'ward.js').read_text()
        start = ward.index(' fixtures.sheetHeight=(x,y,unloaded=false)=>{')
        sampler = ward[start:ward.index('\n }', start)+3]
        patient = (ROOT / 'patient.js').read_text()
        articulation = (ROOT / 'articulation.js').read_text()
        def function(text, name):
            start = text.index(' function ' + name + '(')
            return text[start:text.index('\n }', start)+3]
        fabric = (ROOT/'fabric.js').read_text()
        physics = (ROOT/'physics.js').read_text()
        begin = physics.index('function overEdge(')
        panel = physics[begin:physics.index('\n}',begin)+2]+'\n'+function(fabric,'apply')
        strands = (ROOT/'tresses.js').read_text()
        hair = (ROOT/'hair.js').read_text()
        s0 = strands.index('  for(let k=0,j=0;k<index.length',strands.index(' function pose(m,inside,pinched,lag,revision)'))
        s1 = strands.index('  P.needsUpdate=N.needsUpdate=true',s0)
        h0 = hair.index('  let dirty=false', hair.index('function makeScalpShade('))
        h1 = hair.index('  if(!dirty)return',h0)
        hair_test = (HERE/'hair.js').read_text().replace('// ORIGINAL_STRANDS',strands[s0:s1])
        hand_code = '\n'.join([function(articulation,'delta'),
                               *(function(patient,name) for name in ('rayShift','bendRow','deform','poseDigits'))])
        def global_function(text,name):
            start=text.index('function '+name+'(')
            return text[start:text.index('\n}',start)+2]
        segments=(ROOT/'segments.js').read_text()
        shoulder='\n'.join([function(patient,'deform'),function(patient,'skinBuffer'),
                            global_function(physics,'surface'),global_function(physics,'overEdge'),
                            global_function(segments,'armCushion')])
        a=patient.index('   for(let i=start;i<end;i++){',patient.index('  let batched=0'))
        b=patient.index('\n   }\n  }\n  creaseLoad.value',a)+5
        shoulder_test=(HERE/'shoulders.js').read_text().replace('// ORIGINAL',shoulder)
        shoulder_test=shoulder_test.replace('// BIND',(HERE.parent/'shoulders.js').read_text())
        shoulder_test=shoulder_test.replace('// SCALAR',patient[a:b])
        shadow_test=(HERE/'shadow.js').read_text().replace('// ORIGINAL',global_function(ward,'mattressOcclusion'))
        shadow=global_function(transform('ward.js',ward),'mattressOcclusion')
        shadow_test=shadow_test.replace('// TRANSFORMED',shadow.replace('function mattressOcclusion','function nativeOcclusion'))
        return '\n'.join([prelude,build(ROOT),(HERE/'unit.js').read_text(),
                          'const simulation={},s={},dressFit=blouse=>({blouse})',
                          'const clamp=(x,l,h)=>Math.min(h,Math.max(l,x))',
                          'const side=id=>id%2?-1:1,lerp=(a,b,k)=>a+(b-a)*k',
                          'const footSoft=(a,b,x)=>{let f=clamp((x-a)/(b-a),0,1);return f*f*(3-2*f)}',
                          collision[collision.index('function closestContact('):collision.index('function contactMass(')],
                          collision[collision.index('function layerContact('):collision.index('function rimContact(')],
                          (HERE.parent/'contacts.js').read_text(),(HERE/'pairs.js').read_text(),
                          collision[collision.index('function kneePress('):collision.index('function hingeFillet(')],
                          post[post.index('function updateSurfaceNormals('):post.index('function makeMeshPool(')],
                          (HERE/'surfaces.js').read_text(),
                          (HERE/'fabric.js').read_text().replace('// ORIGINAL_FUNCTIONS', panel),
                          (HERE/'garment.js').read_text().replace('// ORIGINAL',function(patient,'poseCloth')),
                          shoulder_test, shadow_test,
                          hair_test.replace('// ORIGINAL_SHADE',hair[h0:h1]),
                          (HERE/'mattress.js').read_text().replace('// SAMPLER', sampler),
                          (HERE/'hands.js').read_text().replace('// ORIGINAL', hand_code)])
    files = []
    for name in FILES:
        file = ROOT / (name + '.js')
        if mode == 'native':
            source = build(ROOT) if name == 'kernels' else transform(file.name, file.read_text())
        else:
            source = file.read_text()
        files.append(source)
    prologue = SOURCE[SOURCE.index('const ctx='):SOURCE.index('eval(')]
    setup = SOURCE[SOURCE.index('rebuildRig()'):SOURCE.index('`+(process.argv')]
    body = (TESTS / f'{test}.js').read_text()
    body = re.sub(r" const checksum=b=>require.*", ' const checksum=checksumBytes', body)
    if mode == 'native':
        body = body.replace("typeof WebAssembly==='object'", "typeof __meshPool==='function'")
    if mode == 'js':
        prelude += '\nglobalThis.WebAssembly=undefined\n'
    elif mode == 'wasm':
        prelude += '\nassert(typeof WebAssembly==="object", "This host lacks WebAssembly. See core/README.md for the Node comparison build.")\n'
    return '\n'.join([prelude, 'process.env=' + json.dumps(options), (ROOT/'three.min.js').read_text(),
                       ';(function(){ "use strict";',prologue,*files,setup,body,'})()'])


def run(executable, mode, test, **options):
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / 'test.js'
        path.write_text(script(mode, test, options))
        command = [executable]
        if executable.suffix == '.node':
            command = [os.environ.get('NODE', 'node'), '-e',
                       'process.exitCode = require(process.argv[1]).run(process.argv[2]) ? 0 : 1',
                       executable]
        ret = subprocess.run([*command, str(path)], text=True, capture_output=True)
        if ret.returncode:
            raise RuntimeError(f'{mode} {test} {options} exit {ret.returncode}\n{ret.stderr[-2500:]}')
        lines = ret.stdout.strip().splitlines()
        print(mode, *lines if test == "unit" else [lines[-1]], flush=True)
        return [x for x in lines if re.match(r'^-?\d+ ', x)]


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('executable', type=Path)
    parser.add_argument('--case', choices=['unit','mesh-safety','all',*(c for c,_ in SCENES)], default='unit')
    parser.add_argument('--frames', type=int, default=60)
    parser.add_argument('--reference', choices=['js','wasm'], default='js')
    args = parser.parse_args()
    exe = args.executable.resolve()
    if args.case in ['unit','mesh-safety','all']:
        if args.case != 'mesh-safety':
            run(exe, 'native', 'unit')
        if args.case != 'unit':
            run(exe, 'native', 'mesh-safety')
    for scenario, look in SCENES:
        if args.case not in ['all', scenario]:
            continue
        traces = []
        for mode in [args.reference, 'native']:
            traces.append(run(exe, mode, 'frame-cost', CASE=scenario, LOOK=look, FRAMES=args.frames,
                              CHECK_KERNELS=str(int(mode != 'js')), TRACE='stdout', EXTRA_TRACE='1'))
        assert len(traces[0]) == len(traces[1]) == args.frames + 30
        for expected, actual in zip(*traces):
            if expected != actual:
                raise AssertionError(f'{scenario} {look}\nexpected {expected}\nactual   {actual}')
        print('OK', scenario, look, len(traces[0]), 'matching frames', flush=True)
