"""Check the x86-64 Linux export against Ubuntu 22.04 and Debian 12 symbol versions.

Use GNU readelf on the executable and the extension. This checks direct ELF
dependencies without loading the binaries. It complements a real launch test.
"""
import argparse
import os
from pathlib import Path
import re
import struct
import subprocess

# Jammy ships glibc 2.35. The GCC 12 runtimes in both platforms include
# GLIBCXX_3.4.30 and CXXABI_1.3.13. Test these independently of glibc.
LIMITS = {'GLIBC': (2, 35), 'GLIBCXX': (3, 4, 30), 'CXXABI': (1, 3, 13),
          'GCC': (12, 0, 0)}

def requirements(text):
    section = text.partition('Version needs section')[2]
    if not section:
        raise ValueError('No ELF version requirements found in readelf output')
    versions = {}
    for name, version in re.findall(r'\bName:\s+(GLIBC|GLIBCXX|CXXABI|GCC)_([0-9.]+)\b', section):
        numbers = tuple(int(n) for n in version.split('.'))
        versions[name] = max(versions.get(name, ()), numbers)
    if 'GLIBC' not in versions:
        raise ValueError('Could not determine the minimum glibc version')
    return versions

def label(name, version):
    return name + '_' + '.'.join(str(n) for n in version)

def verify(path):
    path = Path(path)
    with path.open('rb') as f:
        header = f.read(20)
    if (header[:6] != b'\x7fELF\x02\x01' or len(header) < 20 or
            struct.unpack_from('<H', header, 18)[0] != 62):
        raise ValueError(f'{path.name} is not an x86-64 Linux ELF')
    log = subprocess.check_output(
        ['readelf', '--wide', '--version-info', str(path.resolve())],
        env=dict(os.environ, LC_ALL='C'), text=True)
    versions = requirements(log)
    for key, version in versions.items():
        if version > LIMITS[key]:
            raise ValueError(f'{path.name} needs {label(key, version)}. '
                             f'The target runtime provides up to {label(key, LIMITS[key])}. '
                             'Build against a compatible Linux toolchain or sysroot.')
    print(path.name, 'minimum versions', *(label(k, ver) for k, ver in sorted(versions.items())))
    return versions

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('binaries', nargs='+', type=Path)
    for binary in parser.parse_args().binaries:
        verify(binary)
