"""Build stand-alone Android checks against the same cross-compiled objects as the APK.

Run tools/build.py android --arch <arch> first. Use --device SERIAL to push and
run the checks on a disposable test target. The default only builds the checks.
Use --qemu for the standalone ARM64 CPU tests on Linux, without an Android OS.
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

def probes(arch, device, qemu=None, gameplay=False):
    work=N/'build'/('android.'+arch)
    if not (work/'solver.o').is_file():
        raise SystemExit('Build the Android native library for '+arch+' first.')
    triple=('aarch64' if arch=='arm64' else arch)+'-linux-android24'
    sys.path.insert(0,str(N/'tools'))
    from setup import ndk_paths
    ndk=ndk_paths(X)[1]/'bin/clang++'
    flags=[ndk,'--target='+triple,'-O2','-static-libstdc++','-Wl,-z,max-page-size=16384',
           '-Wl,--gc-sections','-s','-std=c++17','-fno-rtti','-fno-fast-math','-ffp-contract=off']
    host=['-I'+str(X/'v8/include'),N/'core/tests/runner.cpp',work/'solver.o',
          X/'v8'/('android.'+arch+'.release')/'libv8_monolith.a','-ldl']
    unit=runpy.run_path(str(N/'core/tests/compare.py'))['script']('native','unit',{})
    (work/'unit.js').write_text(unit,'utf-8')
    scripts=[work/'unit.js']
    if gameplay:
        program=runpy.run_path(str(N/'gameplay/check.py'))['script']()
        (work/'gameplay-check.js').write_text(program,'utf-8')
        scripts.append(work/'gameplay-check.js')
    if qemu:
        # Android's liblog and EGL need the OS. Only redirect the test shell's
        # logging. The actual APK always links the Android versions.
        run(*flags,'-static',*host,N/'tests/android_test_log.cpp','-o',work/'solver-cpu')
        for script in scripts:
            run(qemu,'-cpu','cortex-a76',work/'solver-cpu',script)
        return
    run(*flags,N/'tests/egl_probe.cpp',work/'gpu_context.o','-lEGL','-ldl','-o',work/'egl-check')
    run(*flags,*host,'-llog','-landroid','-o',work/'solver-check')
    print('Built checks:',work,flush=True)
    if device:
        adb=['adb','-s',device]
        dst='/data/local/tmp/undying-tests'
        run(*adb,'shell','mkdir','-p',dst)
        run(*adb,'push',work/'egl-check',work/'solver-check',*scripts,dst+'/')
        run(*adb,'shell','chmod','700',dst+'/egl-check',dst+'/solver-check')
        run(*adb,'shell',dst+'/egl-check')
        for script in scripts:
            run(*adb,'shell',dst+'/solver-check',dst+'/'+script.name)

if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--arch',choices=['arm64','x86_64'],default='arm64')
    targets=cli.add_mutually_exclusive_group()
    targets.add_argument('--device',metavar='SERIAL')
    targets.add_argument('--qemu',metavar='QEMU_AARCH64',
                         help='Run ARM64 CPU tests under Linux user-mode QEMU. Skips EGL.')
    cli.add_argument('--gameplay',action='store_true',help='Include the headless gameplay integration tests')
    args=cli.parse_args()
    if args.qemu and args.arch!='arm64':
        cli.error('--qemu requires --arch arm64')
    probes(args.arch,args.device,args.qemu,args.gameplay)
