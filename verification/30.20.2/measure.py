"""Isolated solver timings for the native-30.20.2 sources.

Use the release's native/core/README.md to build the comparison module, then
run with Python 3.11+ on Linux and NODE pointing to the same Node.js version.
One Node process per sample. CPU work only. No display, driver or input time.
"""
import argparse
import csv
import json
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

CASES = [('stack', 'sailor'), ('lift', 'gym'), ('wrist', 'tee.denim.none.none'),
         ('split', 'sailor'), ('sleeves', 'storm.gym.none.none'), ('floor', 'sailor')]
ORDER = ('wasm', 'native', 'native', 'wasm', 'native', 'wasm', 'wasm', 'native')


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('game', type=Path)
    cli.add_argument('module', type=Path)
    cli.add_argument('output', type=Path)
    args = cli.parse_args()
    module = args.module.resolve(strict=True)
    if not module.name.endswith('.node'):
        cli.error('Expected a .node module')
    sys.path.insert(0, str(args.game.resolve(strict=True) / 'native/core/tests'))
    from compare import script
    node = os.getenv('NODE', 'node')
    print(subprocess.check_output([node, '--version'], text=True).strip(), flush=True)
    command = [node, '-e', 'process.exitCode=require(process.argv[1]).run(process.argv[2])?0:1', module]
    writer = None
    with TemporaryDirectory() as tmp, args.output.open('x', encoding='utf-8', newline='') as out:
        program = Path(tmp) / 'step.js'
        for case, look in CASES:
            group = []
            for i, mode in enumerate(ORDER, 1):
                opts = dict(CASE=case, LOOK=look, FRAMES=120, CHECK_KERNELS='1')
                program.write_text(script(mode, 'frame-cost', opts), encoding='utf-8')
                result = subprocess.run([*command, program], capture_output=True, text=True)
                if result.returncode:
                    raise RuntimeError(result.stderr[-2000:])
                data = json.loads(result.stdout.strip().splitlines()[-1])
                if not data['accelerated'] or data['frames'] != 120 or data['scenario'] != case:
                    raise RuntimeError('Invalid test ' + str(data))
                row = dict(run=i, backend=mode, **data)
                group.append(row)
                if writer is None:
                    writer = csv.DictWriter(out, list(row), lineterminator='\n')
                    writer.writeheader()
                writer.writerow(row)
                out.flush()
                print(case, i, mode, data['mean'], data['p50'], data['p95'], flush=True)
            for field in ('contacts', 'pressure', 'draws', 'frames', 'outfit', 'scenario'):
                if len({r[field] for r in group}) != 1:
                    raise ValueError((case, field))
    print('All timing runs complete.')


if __name__ == '__main__':
    main()
