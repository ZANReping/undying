"""Headless integration check using the V8 runner from native/core/tests.

    python3 native/gameplay/check.py /path/to/runner

Only drawing, audio output and disk adapters are replaced. The test loads
the production bundle, both mesh tables and the C++ solver unchanged.
"""
import argparse
import base64
import json
from pathlib import Path
import runpy
import subprocess
from tempfile import TemporaryDirectory

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
CORE = ROOT / "native/core"


def script(hud_only=False):
    prelude = (CORE / 'tests/prelude.js').read_text()
    prelude = prelude.replace('now:()=>cpu()/1000', 'now:()=>gameClock')
    data = {}
    for name in ['assets/scan/mesh.bin', 'assets/scan/motion.bin']:
        data[name] = base64.b64encode((ROOT / name).read_bytes()).decode('ascii')
    cases=(HERE / 'check.js').read_text()
    if hud_only:
        cases=cases[:cases.index("boot(JSON.stringify")] + """
boot(JSON.stringify({marks:[]}),true)
const snapshots=[state()]
for(const key of ['hideUI','showUI']){press(key,true);snapshots.push(state())}
print(JSON.stringify(snapshots))
"""
    bundle = runpy.run_path(str(HERE / 'bundle.py'))
    physics = bundle['adapt']('physics.js', (ROOT / 'physics.js').read_text())
    start = physics.index('function advance(t){')
    advance = physics[start:physics.index('\n}', start) + 2]
    clock_test = (HERE / 'clock-check.js').read_text().replace('// INSERT_ADVANCE', advance)
    return ';\n'.join([
        prelude, clock_test, (ROOT / 'three.min.js').read_text(),
        (HERE / 'samples.js').read_text(),
        runpy.run_path(str(CORE / 'bundle.py'))['build'](ROOT),
        bundle['build'](ROOT),
        'const assets=' + json.dumps(data),
        cases
    ])


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('runner', type=Path)
    cli.add_argument('--hud-fixture',type=Path,help='Write three current HUD states for native/tests/hud_input.gd')
    args = cli.parse_args()
    with TemporaryDirectory() as directory:
        src = Path(directory) / 'check.js'
        src.write_text(script(bool(args.hud_fixture)), encoding='utf-8')
        if args.hud_fixture:
            output=subprocess.check_output([args.runner.resolve(), src], text=True)
            data=json.loads(output.splitlines()[-1])
            assert len(data)==3 and len(data[0]['tools'])==25
            args.hud_fixture.write_text(json.dumps(data,ensure_ascii=False),encoding='utf-8')
        else:
            subprocess.run([args.runner.resolve(), src], check=True)
