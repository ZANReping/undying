"""Run the 30.20.0 solver regressions and the separate ABBA timing sample.

Requires the release sources, the official Linux Node 22.22.2 x64 archive
(including headers), GCC with C++17, and Python 3.11+. No package install.
"""
import argparse
import csv
import json
from pathlib import Path
import re
import shutil
import subprocess as sp
import sys
from tempfile import TemporaryDirectory

HERE = Path(__file__).resolve().parent
CASES = [('stack', 'sailor'), ('lift', 'gym'), ('wrist', 'tee.denim.none.none'),
         ('split', 'sailor'), ('sleeves', 'storm.gym.none.none'), ('floor', 'sailor')]


def compile_addons(root, node_root, tmp, features, timing):
    core = root / 'native/core'
    script = core / 'generate.py'
    sp.run([sys.executable, script], cwd=root, check=True)
    flags = ['g++', '-std=c++17', '-O3', '-fPIC', '-fexceptions', '-fno-rtti',
             '-fno-strict-aliasing', '-ffp-contract=off', '-fwrapv', '-fno-math-errno',
             '-I' + str(core), '-I' + str(node_root / 'include/node')]
    sp.run([*flags, '-c', core / 'solver.cpp', '-o', tmp / 'core.o'], check=True)
    if features:
        sp.run([*flags, '-shared', HERE / 'install.cpp', tmp / 'core.o',
                '-o', tmp / 'install.node'], check=True)
    if timing:
        sp.run([*flags, '-DUNDYING_NODE_TEST', '-shared', core / 'tests/runner.cpp',
                tmp / 'core.o', '-o', tmp / 'both.node'], check=True)


def stage(root, tmp, compare):
    (tmp / 'tests').mkdir()
    for script in (root / 'tests').glob('*.js'):
        shutil.copyfile(script, tmp / 'tests' / script.name)
    for name in ('tests/continuity.cjs', 'three.min.js'):
        shutil.copyfile(root / name, tmp / name)
    for source in compare.FILES:
        name = source + '.js'
        if source == 'kernels':
            contents = compare.build(root)
        else:
            contents = compare.transform(name, (root / name).read_text())
        (tmp / name).write_text(contents)
    (tmp / 'verify.cjs').write_text("""require('./install.node')
const create = globalThis.__meshPool
if (typeof create !== 'function') throw Error('Missing native binding')
let use = 0
globalThis.__meshPool = function(...args) {
    const pool = create(...args)
    use++
    return pool
}
process.once('exit', () => console.log('C++ calls to __meshPool', use))
""")


def features(root, node, tmp, keys, compare):
    stage(root, tmp, compare)
    failures = []
    for i, key in enumerate(keys, 1):
        print(f'[{i}/{len(keys)}] {key}', flush=True)
        result = sp.run([node, '-r', './verify.cjs', 'tests/continuity.cjs', '--' + key], cwd=tmp)
        if result.returncode:
            print('Rechecking in the original game', flush=True)
            baseline = sp.run([node, 'tests/continuity.cjs', '--' + key], cwd=root)
            failures.append((key, result.returncode, baseline.returncode))
    print('Cases', len(keys), 'failed (name, native, web)', failures)
    return bool(failures)


def timings(node, tmp, compare, output):
    writer = None
    with output.open('x', newline='', encoding='utf-8') as stream:
        for key, outfit in CASES:
            group = []
            for mode in ('wasm', 'native', 'native', 'wasm'):
                params = dict(CASE=key, LOOK=outfit, FRAMES=120, CHECK_KERNELS='1')
                program = tmp / 'frame.js'
                program.write_text(compare.script(mode, 'frame-cost', params))
                result = sp.run([node, '-e',
                                 'process.exitCode = require(process.argv[1]).run(process.argv[2]) ? 0 : 1',
                                 tmp / 'both.node', program], capture_output=True, text=True)
                if result.returncode:
                    raise RuntimeError(result.stderr[-1200:])
                row = {'backend': mode, **json.loads(result.stdout.strip().splitlines()[-1])}
                if not row['accelerated']:
                    raise RuntimeError('Inactive kernel')
                print(key, mode, row['mean'], row['p50'], row['p95'], flush=True)
                if writer is None:
                    writer = csv.DictWriter(stream, list(row), lineterminator='\n')
                    writer.writeheader()
                writer.writerow(row)
                stream.flush()
                group.append(row)
            for field in ('contacts', 'pressure', 'draws', 'frames', 'outfit', 'scenario'):
                if len({record[field] for record in group}) != 1:
                    raise ValueError((key, field))


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('source', type=Path)
    cli.add_argument('node_root', type=Path)
    mode = cli.add_mutually_exclusive_group(required=True)
    mode.add_argument('--list', action='store_true')
    mode.add_argument('--all', action='store_true')
    mode.add_argument('--cases', nargs='+')
    mode.add_argument('--timings', type=Path, metavar='NEW_CSV')
    opt = cli.parse_args()
    root, node_root = opt.source.resolve(), opt.node_root.resolve()
    sys.path.insert(0, str(root / 'native/core/tests'))
    import compare
    options = set(re.findall(r"process.argv.includes\('--([a-z0-9-]+)'\)", compare.SOURCE))
    names = sorted(k for k in options if not k.endswith(('-cost', '-perf')))
    if opt.list:
        print(*names, sep='\n')
        return 0
    if opt.cases and not set(opt.cases) <= set(names):
        cli.error('Unknown case. See --list.')
    node = node_root / 'bin/node'
    if sp.check_output([node, '-v'], text=True).strip() != 'v22.22.2':
        cli.error('Use Node.js v22.22.2 with the matching headers.')
    if opt.timings and opt.timings.exists():
        cli.error('Choose a new file for timings.')
    with TemporaryDirectory(prefix='undying-') as folder:
        tmp = Path(folder)
        compile_addons(root, node_root, tmp, not opt.timings, bool(opt.timings))
        if opt.timings:
            timings(node, tmp, compare, opt.timings)
            return 0
        return int(features(root, node, tmp, opt.cases or names, compare))


if __name__ == '__main__':
    raise SystemExit(main())
