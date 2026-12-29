"""Use the Linux objects built by native/tools/build.py to test V8 + PlutoVG.

    UNDYING_SDK=/path/to/sdk python3 native/host/canvas_tests/check.py [--game]
"""
import argparse
import os
from pathlib import Path
import runpy
import subprocess
from tempfile import TemporaryDirectory

HERE = Path(__file__).resolve().parent
HOST = HERE.parent
NATIVE = HOST.parent
ROOT = NATIVE.parent
CORE = NATIVE / 'core'
GAME = NATIVE / 'gameplay'
SDK = Path(os.environ.get('UNDYING_SDK', NATIVE/'build/sdk')).resolve()


def compile_runner(work):
    objects = NATIVE/'build/linux.x86_64'
    fixture = (HERE/'fixture.inc').read_text()
    code = (CORE/'tests/runner.cpp').read_text()
    code = code.replace('using namespace v8;', fixture+'\nusing namespace v8;')
    code = code.replace('install_solver(iso,context);', 'install_solver(iso,context); TestCanvasScope canvas(iso);')
    (work/'runner.cpp').write_text(code)
    runner = work/'check'
    subprocess.run([
        'g++', '-std=c++17', '-O2', '-fno-rtti', '-DV8_COMPRESS_POINTERS',
        '-DPLUTOVG_BUILD_STATIC', '-DUNDY_CANVAS_STANDALONE',
        '-I'+str(SDK/'v8/include'), '-I'+str(SDK/'vg/include'),
        '-I'+str(HOST), '-I'+str(CORE/'tests'), work/'runner.cpp', HOST/'canvas.cpp',
        objects/'solver.o', *sorted(objects.glob('plutovg-*.o')),
        SDK/'v8/linux.x86_64.release/libv8_monolith.a', '-ldl', '-pthread', '-o', runner
    ], check=True)
    return runner


def check(game):
    with TemporaryDirectory() as directory:
        work = Path(directory)
        runner = compile_runner(work)
        js = work/'check.js'
        prelude = (CORE/'tests/prelude.js').read_text().replace('now:()=>cpu()/1000','now:()=>gameClock')
        source = [prelude, (HOST/'canvas.js').read_text(), (HERE/'check.js').read_text()]
        if game:
            source.extend([(ROOT/'three.min.js').read_text(),
                           runpy.run_path(str(CORE/'bundle.py'))['build'](ROOT),
                           runpy.run_path(str(GAME/'bundle.py'))['build'](ROOT),
                           (GAME/'check.js').read_text()])
        js.write_text(';\n'.join(source), encoding='utf-8')
        subprocess.run([runner, js], cwd=ROOT, check=True)


if __name__=='__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--game', action='store_true', help='also run the complete gameplay checks')
    check(cli.parse_args().game)
