#!/usr/bin/env python3
"""Extract only exact v114 admitted test inputs; never execute or unpack arbitrary artifact paths."""
import hashlib
import json
from pathlib import Path
import re
import sys
import zipfile

def sha(data):
    return hashlib.sha256(data).hexdigest()

def check_bytes(data, size, digest):
    if len(data)!=size or sha(data)!=digest:
        raise ValueError('input size/hash mismatch')

def main():
    if len(sys.argv)!=4:
        raise SystemExit('usage: reuse_v114.py ARTIFACT_ZIP DELIVERY_RECEIPT NEW_DIR')
    archive, receipt, out=map(Path,sys.argv[1:])
    r=json.loads(receipt.read_text())
    assert r['run_id']==48968647604 and r['artifact']['id']==16614317123 and r['outcome']=='success'
    check_bytes(archive.read_bytes(),38686905,'d1400f4b8cb8204736d66956fc5eda1b6bae7a577ad94b585070cc3b703378ef')
    out.mkdir()
    with zipfile.ZipFile(archive) as z:
        assert set(z.namelist())=={'SPARK-Neural-v114-voice-fluidity.apk','APK-SHA256.txt'} and len(z.namelist())==2
        assert z.testzip() is None
        apk=z.read('SPARK-Neural-v114-voice-fluidity.apk')
        check_bytes(apk,38686496,'a647f31ee8ddd048de8a05ffecc90adacdd1681060458e2e02fc22059fd241c1')
        assert z.read('APK-SHA256.txt').decode().split()[0]==sha(apk)
    import io
    assert r['build_commit']=='2eef0f0cceafaf29b4b89aa8f43ff59c7b207424'
    assert r['artifact']['sha256']==sha(archive.read_bytes()) and r['apk']['sha256']==sha(apk)
    expected={
      'libLiteRt.so':'e5b7e3413a8b428b1a1b669f368cf613058868bc7b63e10d0b9c2e6ba55c97d8',
      'libspark_parakeet.so':'69e1ecaecdcab88800a8079abeeb099c9df9931553657947226aebc12fdbaff3',
      'libonnxruntime.so':'b0e5854593c017f4539cf19f4764bf3f8853ab8c6099d12ab118b3c023d57bb7',
      'libsherpa-onnx-jni.so':'21b8c4ee9d63165f0e2f3727f12b4bb04b4d90c5bc35be697164b8ead6e6d73a'}
    assert expected==r['container_verification']['native_sha256']
    # Independently bind the protected education asset to the exact Git blob.
    with zipfile.ZipFile(io.BytesIO(apk)) as check:
        bank=check.read('assets/index.html')
        assert hashlib.sha1(b'blob '+str(len(bank)).encode()+b'\0'+bank).hexdigest()=='0a1c44bee45260b385e0a0f3825dd7492f3d982c'
    assert set(expected)=={'libLiteRt.so','libspark_parakeet.so','libonnxruntime.so','libsherpa-onnx-jni.so'}
    (out/'lite').mkdir()
    (out/'patched'/'arm64-v8a').mkdir(parents=True)
    (out/'notices').mkdir()
    with zipfile.ZipFile(io.BytesIO(apk)) as z:
        assert len(z.namelist())==len(set(z.namelist())) and z.testzip() is None
        libs={n for n in z.namelist() if n.startswith('lib/') and n.endswith('.so')}
        assert libs=={'lib/arm64-v8a/'+n for n in expected}
        for name,digest in sorted(expected.items()):
            b=z.read('lib/arm64-v8a/'+name)
            assert sha(b)==digest
            rel=Path('lite')/name if name in ('libLiteRt.so','libspark_parakeet.so') else Path('patched/arm64-v8a')/name
            (out/rel).write_bytes(b)
            print('REUSE_V114_NATIVE',name,digest,'PASS')
        prefix='assets/neural-notices/'
        names=[n[len(prefix):] for n in z.namelist() if n.startswith(prefix) and not n.endswith('/')]
        assert len(names)==44 and all(re.fullmatch(r'[A-Za-z0-9._-]+',n) and n not in ('.','..') for n in names)
        assert z.read(prefix+'SOURCE_COMMIT.txt').decode().strip()==r['build_commit']
        sums=z.read(prefix+'SHA256SUMS.txt').decode().splitlines()
        seen=set()
        for row in sums:
            digest,name=row.split('  ',1)
            assert name not in seen and name in names and re.fullmatch(r'[a-f0-9]{64}',digest)
            b=z.read(prefix+name)
            assert sha(b)==digest
            (out/'notices'/name).write_bytes(b)
            seen.add(name)
        assert len(seen)==42 and set(names)-seen=={'SHA256SUMS.txt','SOURCE_COMMIT.txt'}
        assert sha((out/'notices'/'supertonic-original.txt').read_bytes())=='0d944a9110fed9a9602d60e0423a272903e7bd21ab060490774efc77c2275e9f'
        # Source commit provenance belongs to prior v114; new build adds its own.
        (out/'notices'/'SHA256SUMS.txt').write_text('\n'.join(sums)+'\n')
    for folder in (out/'lite',out/'patched'):
        rows=[]
        for p in sorted(folder.rglob('*.so')):
            rows.append(sha(p.read_bytes())+'  '+p.relative_to(folder).as_posix())
        (folder/'SHA256SUMS.txt').write_text('\n'.join(rows)+'\n')
    print('REUSE_V114_ZIP_APK=PASS')
    print('REUSE_V114_NATIVE=4/4 PASS')
    print('REUSE_V114_NOTICES=42/42 PASS')
if __name__=='__main__':
    main()
