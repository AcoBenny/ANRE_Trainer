import io
import pathlib
import tarfile
import tempfile
import unittest
import verify_rust_release as v

FP='A'*40
SIG=f'[GNUPG:] VALIDSIG {FP} 2026-11-12 1794441600 0 4 0 1 8 00 {FP}'

class Checks(unittest.TestCase):
    def test_signature_status(self):
        self.assertEqual(v.verify_status(SIG, FP)['primary_fingerprint'], FP)
    def test_wrong_signer(self):
        with self.assertRaises(ValueError): v.verify_status(SIG, 'B'*40)
    def test_weak_hash(self):
        with self.assertRaises(ValueError): v.verify_status(SIG.replace(' 1 8 00 ', ' 1 2 00 '), FP)
    def test_revoked(self):
        with self.assertRaises(ValueError): v.verify_status(SIG+'\n[GNUPG:] REVKEYSIG X', FP)
    def test_missing_signature(self):
        with self.assertRaises(ValueError): v.verify_status('', FP)
    def archive(self, directory, extra=None):
        p=pathlib.Path(directory)/'test.tar.xz'
        with tarfile.open(p,'w:xz') as t:
            items=['cargo/bin/cargo.exe','rustc/bin/rustc.exe',f'rust-std-{v.TARGET}/lib/std.rlib']
            if extra: items.append(extra)
            for k in items:
                name=v.TOP+'/'+k
                data=b'test'; m=tarfile.TarInfo(name);m.size=len(data);t.addfile(m,io.BytesIO(data))
        return p
    def test_archive_inventory(self):
        with tempfile.TemporaryDirectory() as d:
            r=v.inspect_archive(self.archive(d))
            self.assertEqual(len(r['selected_files']),3)
            self.assertFalse(any(r['observed_matches'].values()))
    def test_duplicate(self):
        with tempfile.TemporaryDirectory() as d:
            with self.assertRaises(ValueError): v.inspect_archive(self.archive(d,'cargo/bin/CARGO.exe'))
    def test_traversal(self):
        with tempfile.TemporaryDirectory() as d:
            with self.assertRaises(ValueError): v.inspect_archive(self.archive(d,'cargo/../bad'))

if __name__=='__main__': unittest.main()
