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


def script():
    prelude = (CORE / 'tests/prelude.js').read_text()
    prelude = prelude.replace('now:()=>cpu()/1000', 'now:()=>gameClock')
    data = {}
    for name in ['assets/scan/mesh.bin', 'assets/scan/motion.bin']:
        data[name] = base64.b64encode((ROOT / name).read_bytes()).decode('ascii')
    return ';\n'.join([
        prelude, (ROOT / 'three.min.js').read_text(),
        runpy.run_path(str(CORE / 'bundle.py'))['build'](ROOT),
        runpy.run_path(str(HERE / 'bundle.py'))['build'](ROOT),
        'const assets=' + json.dumps(data),
        (HERE / 'check.js').read_text()
    ])


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('runner', type=Path)
    args = cli.parse_args()
    with TemporaryDirectory() as directory:
        src = Path(directory) / 'check.js'
        src.write_text(script(), encoding='utf-8')
        subprocess.run([args.runner.resolve(), src], check=True)
