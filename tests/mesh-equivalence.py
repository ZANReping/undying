"""Check the optional Wasm path against JS on the same fixed trajectories.

python3 tests/mesh-equivalence.py --frames 80
python3 tests/mesh-equivalence.py --web --case panels
The comparison is bitwise on every simulated frame. These tests do not
interpret machine-specific performance as a pass/fail threshold.
"""
import argparse
from pathlib import Path
import os
import subprocess
import tempfile
import json

ROOT = Path(__file__).resolve().parents[1]
GAME = 'tests/continuity.cjs'
SCENES = [('stack', 'sailor'), ('split', 'sailor'), ('lift', 'sailor'), ('wrist', 'sailor'),
          ('stack', 'gym'), ('split', 'gym'), ('lift', 'classic'), ('stack', 'tee.denim.none.none'),
          ('ties', 'sailor'), ('pinch', 'sailor'), ('sleeves', 'storm.gym.none.none'),
          ('lift', 'gym'), ('wrist', 'tee.denim.none.none'), ('floor', 'sailor'),
          ('crown', 'sailor'), ('crown', 'gym'), ('panels', 'gym'), ('flexcut', 'gym'),
          ('crossing', 'none.none.blush.petal'), ('crossing', 'tee.denim.none.biker'),
          ('crossing', 'none')]


def run(native, task, **params):
    node = os.getenv('NODE', 'node')
    runner = [node, GAME] if native else [
        node, '-e', "globalThis.WebAssembly=undefined;require('./tests/continuity.cjs')", '--']
    env = dict(os.environ, CHECK_KERNELS=str(int(native)), STEP_MS='', TRACE='')
    env.update(params)
    result = subprocess.run(runner + [task], cwd=ROOT, env=env, text=True, capture_output=True)
    if result.returncode:
        raise RuntimeError(result.stderr[-2500:] + result.stdout[-1200:])
    return result.stdout.strip().splitlines()[-1]


def compare(directory, case, outfit, frames, web=False):
    seen = []
    for native in [True, False]:
        name = directory / ('fast' if native else 'plain')
        info = json.loads(run(native, '--frame-cost', TRACE=str(name), CASE=case,
                              LOOK=outfit, FRAMES=str(frames), EXTRA_TRACE='1',
                              WEB_MS='18' if web else ''))
        assert info['accelerated'] == native
        seen.append(name.read_text().splitlines())
    actual, expected = seen
    assert len(actual) == len(expected) == frames + 30
    for right, left in zip(actual, expected):
        if right != left:
            raise AssertionError(f'{case} {outfit} mismatch {right} != {left}')
    print('OK', case, outfit, len(actual), 'identical frames', flush=True)


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--frames', type=int, default=60)
    ap.add_argument('--case')
    ap.add_argument('--web', action='store_true',
                    help='Use web contact and deformation paths, one fixed simulation step per frame')
    args = ap.parse_args()
    if args.case and args.case not in {key for key, _ in SCENES}:
        ap.error('unknown trajectory')
    if not args.case:
        for enabled in [True, False]:
            print(run(enabled, '--mesh-safety'), flush=True)
    with tempfile.TemporaryDirectory() as tmp:
        for scenario, style in SCENES:
            if args.case and scenario != args.case:
                continue
            compare(Path(tmp), scenario, style, args.frames, args.web)
