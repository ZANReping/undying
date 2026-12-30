"""Optional Debian 12 GCC and Linux headers for the x86-64 release build.

Extract verified packages to a private directory. Does not call apt, install
packages on the host, run maintainer scripts or change global compiler paths.
See native/README.md for the build command and cache handling.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import platform
import shutil
import subprocess
import tempfile

from setup import SDK, SOURCES, fetch

MANIFEST = Path(__file__).with_name('debian12-gcc.json')
ROOT = 'https://deb.debian.org/debian/'
BINARIES = ('gcc', 'g++')


def smoke(prefix):
    with tempfile.TemporaryDirectory() as tmp:
        exe = Path(tmp) / 'probe'
        subprocess.run([prefix/'bin/g++', '-std=c++17', '-x', 'c++', '-', '-o', exe],
                       input=b'#include <iostream>\nint main(){std::cout << __GNUC__;}\n', check=True)
        if subprocess.check_output([exe]) != b'12':
            raise RuntimeError('Expected GCC 12')


def prepare(prefix, cache, offline):
    pins = MANIFEST.read_bytes()
    stamp = hashlib.sha256(pins).hexdigest()
    marker = prefix / 'manifest.sha256'
    if prefix.exists():
        if not marker.is_file() or marker.read_text().strip() != stamp:
            raise FileExistsError(f'Choose a new directory for the compiler: {prefix}')
        smoke(prefix)
        return
    if not shutil.which('dpkg-deb'):
        raise RuntimeError('dpkg-deb is needed to extract the GNU development packages')
    packages = [fetch(Path(rel).name, ROOT+rel, sha, cache, offline)
                for rel, sha in json.loads(pins).items()]
    prefix.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=prefix.parent) as stage:
        ready = Path(stage) / 'gcc12'
        tree = ready / 'sysroot'
        tree.mkdir(parents=True)
        for path in packages:
            subprocess.run(['dpkg-deb', '--extract', path, tree], check=True)
        # The original absolute link is for a system installation. Keep the
        # linker on the same glibc and dynamic loader when using --sysroot.
        loader = tree / 'lib64/ld-linux-x86-64.so.2'
        link = Path('lib/x86_64-linux-gnu/ld-linux-x86-64.so.2')
        if loader.readlink() != Path('/') / link or not (tree/link).is_file():
            raise RuntimeError('Unexpected Debian loader layout')
        loader.unlink()
        loader.symlink_to(Path('..') / link)
        (ready/'bin').mkdir()
        for name in BINARIES:
            wrapper = ready / 'bin' / name
            wrapper.write_text(
                '#!/bin/sh\nset -eu\n'
                'root="$(dirname "$(realpath "$0")")/../sysroot"\n'
                f'exec "$root/usr/bin/{name}-12" "--sysroot=$root" "$@"\n')
            wrapper.chmod(0o755)
        smoke(ready)
        (ready/marker.name).write_text(stamp+'\n')
        ready.rename(prefix)


def select(sdk):
    """Select an explicitly prepared compiler in this build process only."""
    prefix = sdk / 'gcc12'
    marker = prefix / 'manifest.sha256'
    if not marker.is_file():
        return sdk
    if marker.read_text().strip() != hashlib.sha256(MANIFEST.read_bytes()).hexdigest():
        raise RuntimeError('The GCC 12 manifest changed. Prepare a fresh SDK directory.')
    for name in BINARIES:
        if not os.access(prefix/'bin'/name, os.X_OK):
            raise FileNotFoundError(prefix/'bin'/name)
    os.environ['PATH'] = str(prefix/'bin') + os.pathsep + os.environ['PATH']
    # A previously built godot-cpp archive can itself import newer ABI symbols.
    # Give this compiler its own SCons tree and leave all other targets alone.
    sdk12 = prefix / ('godot-' + SOURCES['cpp'][2][:12])
    if not (sdk12/'cpp').is_dir():
        with tempfile.TemporaryDirectory(dir=prefix) as stage:
            work = Path(stage) / 'bindings'
            shutil.copytree(sdk/'cpp', work/'cpp', ignore=shutil.ignore_patterns(
                '.git', 'bin', 'gen', '.sconsign*', '__pycache__', '*.o', '*.obj', '*.os'))
            work.rename(sdk12)
    print('Using the local Debian 12 compiler for Linux', flush=True)
    return sdk12


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cache', type=Path, default=SDK/'cache')
    parser.add_argument('--offline', action='store_true')
    options = parser.parse_args()
    if platform.system() != 'Linux' or platform.machine() != 'x86_64':
        parser.error('This compiler targets x86-64 Linux build hosts')
    path = SDK/'gcc12'
    prepare(path, options.cache.resolve(), options.offline)
    print('GCC 12 ready in', path/'bin')
