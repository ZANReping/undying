"""Run the original action tests with the shipped mesh binding or the web kernels.

Use the Node test module from core/README.md. The original suite simulates browser APIs and rendering.
Each case has a fresh process and leaves the sources and the player's saves intact.
"""
import argparse
import csv
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import time

from compare import ROOT, TESTS, FILES, SOURCE, build, transform


CASES = sorted({name for name in re.findall(r"process\.argv\.includes\('--([a-z0-9-]+)'\)", SOURCE)
                if not name.endswith(('-cost', '-perf'))})


def prepare(path, module):
    """Use the same JS transformations as the export, not a web fallback."""
    (path / 'tests').mkdir()
    for source in [TESTS / 'continuity.cjs', *TESTS.glob('*.js')]:
        shutil.copyfile(source, path / 'tests' / source.name)
    shutil.copyfile(ROOT / 'three.min.js', path / 'three.min.js')
    for name in FILES:
        src = ROOT / (name + '.js')
        script = build(ROOT) if name == 'kernels' else transform(src.name, src.read_text(encoding='utf-8'))
        (path / src.name).write_text(script, encoding='utf-8')
    (path / 'install.cjs').write_text(
        'require(' + json.dumps(str(module)) + ''').install()
const create = globalThis.__meshPool
if (typeof create !== 'function') throw Error('Missing native solver')
let calls = 0
globalThis.__meshPool = (...args) => { calls++; return create(...args) }
process.once('exit', () => {
  console.log('Native mesh pools', calls)
  if (!calls && !process.exitCode) process.exitCode = 2
})
''', encoding='utf-8')


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('module', nargs='?', type=Path, help='Compiled .node test module')
    cli.add_argument('--list', action='store_true', help='List supported functional tests')
    cli.add_argument('--case', action='append', choices=CASES, help='Repeat to select multiple cases')
    cli.add_argument('--pair', action='store_true', help='Also run each case on the unmodified web source')
    cli.add_argument('--output', type=Path, help='New directory for the CSV summary and per-case logs')
    args = cli.parse_args()
    if args.list:
        print('\n'.join(CASES))
        return 0
    if not args.module or not args.module.is_file():
        cli.error('Supply the path to the compiled .node module')
    node = shutil.which(os.environ.get('NODE', 'node'))
    if not node:
        cli.error('Set NODE to a Node binary matching the module headers')
    node = str(Path(node).resolve())
    cases = list(dict.fromkeys(args.case or CASES))
    if args.output:
        args.output.mkdir(parents=True, exist_ok=False)
    failures = 0
    with tempfile.TemporaryDirectory(prefix='undying-check-') as directory:
        work = Path(directory)
        prepare(work, args.module.resolve())
        log = args.output or work
        with (log / 'results.csv').open('w', encoding='utf-8', newline='') as stream:
            writer = csv.writer(stream)
            writer.writerow(['case', 'mode', 'exit_status', 'seconds'])
            for i, case in enumerate(cases, 1):
                for mode in (['native', 'web'] if args.pair else ['native']):
                    native = mode == 'native'
                    command = [node] + (['-r', './install.cjs'] if native else [])
                    command += ['tests/continuity.cjs', '--' + case]
                    start = time.monotonic()
                    result = subprocess.run(command, cwd=work if native else ROOT,
                                            stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
                    seconds = round(time.monotonic() - start, 2)
                    if args.output:
                        (log / f'{case}-{mode}.log').write_bytes(result.stdout)
                    writer.writerow([case, mode, result.returncode, seconds])
                    stream.flush()
                    status = 'PASS' if result.returncode == 0 else 'FAIL'
                    print(f'{i}/{len(cases)} {case} {mode} {status} {seconds}s', flush=True)
                    if result.returncode:
                        failures += 1
                        print(result.stdout[-2000:].decode('utf-8', errors='replace'), flush=True)
    return int(failures != 0)


if __name__ == '__main__':
    raise SystemExit(main())
