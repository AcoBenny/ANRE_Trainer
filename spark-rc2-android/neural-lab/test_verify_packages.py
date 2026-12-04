import hashlib
import io
from pathlib import Path
import tarfile
import tempfile
import unittest
import zipfile
import verify_packages as v

class Verify(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.p = Path(self.tmp.name)
        self.addCleanup(self.tmp.cleanup)

    def tar(self, names, symlink=False):
        p = self.p / 'model.tar.bz2'
        with tarfile.open(p, 'w:bz2') as z:
            for name in names:
                m = tarfile.TarInfo(name)
                data = b'data'
                m.size = len(data)
                z.addfile(m, io.BytesIO(data))
            if symlink:
                m = tarfile.TarInfo('model/linked')
                m.type = tarfile.SYMTYPE
                m.linkname = 'outside'
                z.addfile(m)
        return p

    def aar(self, entries):
        p = self.p / 'runtime.aar'
        with zipfile.ZipFile(p, 'w') as z:
            for name in entries:
                z.writestr(name, b'data')
        return p

    def test_exact_identity(self):
        p = self.p / 'input'
        p.write_bytes(b'data')
        v.verify_identity(p, {'bytes':4,'sha256':hashlib.sha256(b'data').hexdigest()})

    def test_wrong_size(self):
        p = self.p / 'input'
        p.write_bytes(b'data')
        with self.assertRaisesRegex(ValueError, 'size mismatch'):
            v.verify_identity(p, {'bytes':5,'sha256':'0'*64})

    def test_wrong_hash(self):
        p = self.p / 'input'
        p.write_bytes(b'data')
        with self.assertRaisesRegex(ValueError, 'SHA-256 mismatch'):
            v.verify_identity(p, {'bytes':4,'sha256':'0'*64})

    def test_safe_paths(self):
        for name in ('../escape', '/absolute', 'x/../../escape', 'C:/escape', 'x\\escape'):
            self.assertFalse(v.safe_name(name), name)
        self.assertTrue(v.safe_name('model/voice.bin'))

    def test_model_complete(self):
        r = v.model_inventory(self.tar(['model/a','model/b']), ['a','b'])
        self.assertEqual(set(r['files']), {'a','b'})
        self.assertEqual(r['expanded_bytes'], 8)
        self.assertEqual(r['files']['a']['sha256'], hashlib.sha256(b'data').hexdigest())

    def test_model_missing(self):
        with self.assertRaisesRegex(ValueError, 'incomplete model'):
            v.model_inventory(self.tar(['model/a']), ['a','b'])

    def test_model_traversal(self):
        with self.assertRaisesRegex(ValueError, 'unsafe/duplicate tar path'):
            v.model_inventory(self.tar(['../a']), ['a'])

    def test_model_symlink(self):
        with self.assertRaisesRegex(ValueError, 'unsupported tar member'):
            v.model_inventory(self.tar(['model/a'], True), ['a'])

    def test_model_ambiguous(self):
        with self.assertRaisesRegex(ValueError, 'missing/ambiguous model file'):
            v.model_inventory(self.tar(['model/a','other/a']), ['a'])

    def test_model_split(self):
        with self.assertRaisesRegex(ValueError, 'model paths split'):
            v.model_inventory(self.tar(['model/a','other/b']), ['a','b'])

    def test_aar_inventory(self):
        r = v.aar_inventory(self.aar(['classes.jar','AndroidManifest.xml','jni/arm64-v8a/libtest.so']))
        self.assertEqual(r['abis_observed'], ['arm64-v8a'])

    def test_aar_no_jni(self):
        with self.assertRaisesRegex(ValueError, 'no JNI libraries'):
            v.aar_inventory(self.aar(['classes.jar','AndroidManifest.xml']))

    def test_aar_traversal(self):
        with self.assertRaisesRegex(ValueError, 'unsafe/duplicate AAR entry'):
            v.aar_inventory(self.aar(['classes.jar','AndroidManifest.xml','../escape']))

if __name__ == '__main__':
    unittest.main()
