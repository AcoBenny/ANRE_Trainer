#!/usr/bin/env python3
"""Extract only exact v112 admitted test inputs; never execute or unpack arbitrary artifact paths."""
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
        raise SystemExit('usage: reuse_v112.py ARTIFACT_ZIP DELIVERY_RECEIPT NEW_DIR')
    archive, receipt, out=map(Path,sys.argv[1:])
    r=json.loads(receipt.read_text())
    assert r['run_id']==48808678298 and r['artifact']['id']==16537786798 and r['outcome']=='success'
    check_bytes(archive.read_bytes(),38604313,'9b71eab300438447d58d083956be0f671e04daa56150966b894f0bc49f93fa92')
    out.mkdir()
    with zipfile.ZipFile(archive) as z:
        assert set(z.namelist())=={'SPARK-Neural-v112-owner-test.apk','APK-SHA256.txt'} and len(z.namelist())==2
        assert z.testzip() is None
        apk=z.read('SPARK-Neural-v112-owner-test.apk')
        check_bytes(apk,38603916,'1b95bb6d35c0027ee42e32f35a8c6285536639678060260407da0dfed1fe0409')
        assert z.read('APK-SHA256.txt').decode().split()[0]==sha(apk)
    import io
    expected=r['native_sha256']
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
            print('REUSE_V112_NATIVE',name,digest,'PASS')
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
        # Source commit provenance belongs to prior v112; new build adds its own.
        (out/'notices'/'SHA256SUMS.txt').write_text('\n'.join(sums)+'\n')
    for folder in (out/'lite',out/'patched'):
        rows=[]
        for p in sorted(folder.rglob('*.so')):
            rows.append(sha(p.read_bytes())+'  '+p.relative_to(folder).as_posix())
        (folder/'SHA256SUMS.txt').write_text('\n'.join(rows)+'\n')
    print('REUSE_V112_ZIP_APK=PASS')
    print('REUSE_V112_NATIVE=4/4 PASS')
    print('REUSE_V112_NOTICES=42/42 PASS')
if __name__=='__main__':
    main()
