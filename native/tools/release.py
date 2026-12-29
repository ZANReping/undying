"""Compile, export and verify Undying on an x86-64 Linux build host.

The only online step is fetching pinned dependencies. Use --offline after
the first build. SDKs, Godot export templates and signing keys stay local.
"""
import argparse
import os
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import tempfile

N = Path(__file__).resolve().parents[1]
OUT = N / 'out'
TARGETS = {
    'android': ('Android', 'Undying-unsigned.apk'),
    'windows': ('Windows', 'Windows/Undying.exe'),
    'linux': ('Linux', 'Linux/Undying.x86_64'),
    'macos': ('macOS', 'Undying-macOS.zip'),
}

def run_tool(name, *args):
    subprocess.run([sys.executable, str(N/'tools'/name), *map(str, args)], cwd=N, check=True)

def editor(godot, *args):
    # Do not let a headless editor session shut down the developer's running
    # Android debugger or enumerate connected phones on the normal ADB port.
    env = os.environ.copy()
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0))
        port = str(s.getsockname()[1])
    env.update(ADB_SERVER_SOCKET='tcp:127.0.0.1:'+port, ANDROID_ADB_SERVER_PORT=port)
    # Godot 4.7.2 can still be processing cached documentation when a
    # headless editor exits. Give each invocation a fresh help cache.
    # Project imports, export templates and the SDK stay in their usual paths.
    with tempfile.TemporaryDirectory(prefix='undying-editor-') as cache:
        env['XDG_CACHE_HOME'] = str(Path(cache).resolve())
        subprocess.run([godot, '--headless', '--path', str(N), *map(str, args)], env=env, cwd=N, check=True)

def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('targets', nargs='+', choices=[*TARGETS,'all'])
    ap.add_argument('-j', type=int, default=min(os.cpu_count() or 2,4))
    ap.add_argument('--offline', action='store_true')
    ap.add_argument('--cache', type=Path, help='Optional directory for checked dependency archives')
    ap.add_argument('--godot', default=os.environ.get('GODOT','godot'))
    ap.add_argument('--compile-only', action='store_true', help='Build the native libraries and data without starting Godot')
    ap.add_argument('--keystore', type=Path, help='Path to the Android key store outside the game repository')
    ap.add_argument('--password-file', type=Path, help='Local file containing the Android key store password')
    ap.add_argument('--alias', default='undying')
    opt = ap.parse_args()
    if not sys.platform.startswith('linux') or os.uname().machine not in ('x86_64','amd64'):
        ap.error('This release driver requires an x86-64 Linux host. See native/README.md for individual builds.')
    if opt.j < 1:
        ap.error('The number of build jobs must be positive')
    if bool(opt.keystore) != bool(opt.password_file):
        ap.error('Pass both --keystore and --password-file for Android signing')
    for file in (opt.keystore, opt.password_file):
        if file and (not file.is_file() or file.resolve().is_relative_to(N.parent)):
            ap.error('Signing input must be an existing file outside the game repository')
    if not opt.compile_only:
        exe = shutil.which(opt.godot)
        if not exe:
            ap.error('Install Godot 4.7.2 and its export templates or set --godot')
        exe = str(Path(exe).absolute())
        version = subprocess.check_output([exe,'--version'],text=True).strip()
        if not version.startswith('4.7.2.'):
            ap.error('Expected Godot 4.7.2, found '+version)
    targets = list(TARGETS) if 'all' in opt.targets else list(dict.fromkeys(opt.targets))
    # Godot needs the host extension even when only exporting for a phone.
    native = list(dict.fromkeys(['linux', *targets]))
    setup = [*native]
    if opt.offline:
        setup.append('--offline')
    if opt.cache:
        setup.extend(['--cache', opt.cache.resolve()])
    run_tool('setup.py', *setup)
    jobs = '-j'+str(opt.j)
    run_tool('build.py', 'linux', jobs)
    for target in native[1:]:
        if target == 'android':
            for arch in ('arm64','x86_64'):
                run_tool('build.py', target, jobs, '--no-pack', '--arch', arch)
        else:
            run_tool('build.py', target, jobs, '--no-pack')
    if opt.compile_only:
        return
    editor(exe, '--import')
    if not (N/'.godot/extension_list.cfg').exists():
        raise RuntimeError('Godot could not import the host extension')
    verified = []
    for target in targets:
        preset, filename = TARGETS[target]
        dest = OUT / filename
        dest.parent.mkdir(parents=True,exist_ok=True)
        editor(exe, '--export-release', preset, dest)
        if not dest.exists():
            raise FileNotFoundError(dest)
        if target == 'android':
            if not opt.keystore:
                print('Android export is unsigned. Sign',dest,'with tools/sign.py to install it.')
                continue
            run_tool('sign.py', dest, OUT/'Undying-Android.apk',
                     '--keystore', opt.keystore.resolve(), '--password-file', opt.password_file.resolve(),
                     '--alias', opt.alias)
        verified.append(preset)
    if verified:
        run_tool('distribute.py', *(['all'] if len(verified)==len(TARGETS) else verified))

if __name__ == '__main__':
    main()
