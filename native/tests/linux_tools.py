"""Offline regression tests for the Linux packaging checks."""
import contextlib
import io
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import linux_abi
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools'))
import linux_toolchain


class LinuxPackaging(unittest.TestCase):
    def setUp(self):
        scratch = TemporaryDirectory()
        self.addCleanup(scratch.cleanup)
        self.root = Path(scratch.name)
        self.binary = self.root/'fixture.so'
        self.binary.write_bytes(b'\x7fELF\x02\x01'+bytes(12)+b'\x3e\x00')

    def verify(self, *versions):
        symbols = 'Version needs section\n' + '\n'.join('Name: '+v for v in versions)
        with patch('linux_abi.subprocess.check_output', return_value=symbols), \
                contextlib.redirect_stdout(io.StringIO()):
            return linux_abi.verify(self.binary)

    def test_version_order_is_numeric(self):
        values = self.verify('GLIBC_2.35', 'GLIBC_2.9', 'CXXABI_1.3.13', 'CXXABI_1.3.9')
        self.assertEqual(values['GLIBC'], (2, 35))
        self.assertEqual(values['CXXABI'], (1, 3, 13))

    def test_newer_runtime_is_rejected(self):
        for version in ('GLIBC_2.38', 'GLIBCXX_3.4.31', 'CXXABI_1.3.15', 'GCC_13.0.0'):
            with self.subTest(version=version), self.assertRaisesRegex(ValueError, version):
                self.verify('GLIBC_2.35', version)

    def test_missing_headers_and_versions_are_rejected(self):
        with self.assertRaises(ValueError):
            self.verify('CXXABI_1.3.9')
        self.binary.write_bytes(b'ELF')
        with self.assertRaises(ValueError):
            self.verify('GLIBC_2.35')

    def test_offline_install_does_not_fetch(self):
        with patch('urllib.request.urlopen') as request:
            with self.assertRaises(FileNotFoundError):
                linux_toolchain.prepare(self.root/'dest', self.root/'cache', True)
            request.assert_not_called()
        self.assertFalse((self.root/'dest').exists())

    def test_wrong_checksum_rejected_before_extraction(self):
        pins = json.loads(linux_toolchain.MANIFEST.read_bytes())
        (self.root/Path(next(iter(pins))).name).write_bytes(b'incomplete package')
        with patch('linux_toolchain.subprocess.run') as extract:
            with self.assertRaisesRegex(ValueError, 'checksum'):
                linux_toolchain.prepare(self.root/'dest', self.root, True)
            extract.assert_not_called()

    def test_preserve_other_installations(self):
        self.assertEqual(linux_toolchain.select(self.root), self.root)
        with self.assertRaises(FileExistsError):
            linux_toolchain.prepare(self.root, self.root, True)
        self.assertTrue(self.binary.exists())


if __name__ == '__main__':
    unittest.main()
