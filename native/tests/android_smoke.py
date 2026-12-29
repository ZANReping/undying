"""Build stand-alone Android checks against the same cross-compiled objects as the APK.

Run tools/build.py android --arch <arch> first. Use --device SERIAL to push and
run the checks on a disposable test target. The default only builds the checks.
"""
import argparse
import os
from pathlib import Path
import runpy
import sys
import subprocess

N=Path(__file__).resolve().parents[1]
X=Path(os.environ.get("UNDYING_SDK",N/'build/sdk')).resolve()
def run(*args):
    subprocess.run(list(map(str,args)),check=True)

def probes(arch, device):
    work=N/'build'/('android.'+arch)
    if not (work/'solver.o').is_file():
        raise SystemExit('Build the Android native library for '+arch+' first.')
    triple=('aarch64' if arch=='arm64' else arch)+'-linux-android24'
    sys.path.insert(0,str(N/'tools'))
    from setup import ndk_paths
    ndk=ndk_paths(X)[1]/'bin/clang++'
    flags=[ndk,'--target='+triple,'-O2','-static-libstdc++','-Wl,-z,max-page-size=16384',
           '-Wl,--gc-sections','-s','-std=c++17','-fno-rtti','-fno-fast-math','-ffp-contract=off']
    run(*flags,N/'tests/egl_probe.cpp',work/'gpu_context.o','-lEGL','-ldl','-o',work/'egl-check')
    run(*flags,'-I'+str(X/'v8/include'),N/'core/tests/runner.cpp',work/'solver.o',
        X/'v8'/('android.'+arch+'.release')/'libv8_monolith.a','-ldl','-llog','-landroid',
        '-o',work/'solver-check')
    unit=runpy.run_path(str(N/'core/tests/compare.py'))['script']('native','unit',{})
    (work/'unit.js').write_text(unit,'utf-8')
    print('Built checks:',work,flush=True)
    if device:
        adb=['adb','-s',device]
        dst='/data/local/tmp/undying-tests'
        run(*adb,'shell','mkdir','-p',dst)
        run(*adb,'push',work/'egl-check',work/'solver-check',work/'unit.js',dst+'/')
        run(*adb,'shell','chmod','700',dst+'/egl-check',dst+'/solver-check')
        run(*adb,'shell',dst+'/egl-check')
        run(*adb,'shell',dst+'/solver-check',dst+'/unit.js')

if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--arch',choices=['arm64','x86_64'],default='arm64')
    cli.add_argument('--device')
    args=cli.parse_args()
    probes(args.arch,args.device)
