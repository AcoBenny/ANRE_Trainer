#!/usr/bin/env python3
"""Copy reviewed A5 notice evidence into a scratch build; never grant admission."""
import hashlib
import json
from pathlib import Path
import sys
import zipfile

EXPECTED = 'b17590d5d1dac5d4ce3d94682f51d6bf5adc3ba2cfb0c9fff3f7367e730d931e'
MODEL_LICENSE = '0d944a9110fed9a9602d60e0423a272903e7bd21ab060490774efc77c2275e9f'

def sha(data):
    return hashlib.sha256(data).hexdigest()

def require(ok, message):
    if not ok:
        raise ValueError(message)

def prepare(report, dest):
    require(report.is_file() and report.stat().st_size == 51410, 'wrong A5 report size')
    require(sha(report.read_bytes()) == EXPECTED, 'wrong A5 report hash')
    require(not dest.exists(), 'destination must not exist')
    with zipfile.ZipFile(report) as z:
        require(z.testzip() is None, 'bad archive CRC')
        names=z.namelist()
        require(len(names)==21 and len(set(names))==21, 'unexpected archive entries')
        require(all('/' not in n and '\\' not in n and n.endswith(('.txt','.json')) for n in names), 'unexpected path')
        require(sum(x.file_size for x in z.infolist())<=2*1024*1024, 'expanded report too large')
        manifest={}
        for line in z.read('SHA256SUMS.txt').decode('utf-8').splitlines():
            digest,name=line.split('  ',1)
            if name.startswith('./'): name=name[2:]
            require(name not in manifest, 'duplicate manifest entry')
            manifest[name]=digest
        require(set(manifest)==set(names)-{'SHA256SUMS.txt'}, 'manifest coverage')
        require(all(sha(z.read(n))==h for n,h in manifest.items()), 'entry hash mismatch')
        p=json.loads(z.read('provenance.json'))
        notices=[x for x in p['source_notices'] if x.get('match')]
        require(len(notices)==16, 'source notice identity incomplete')
        selected=['src-'+x['name']+'.txt' for x in notices]+['supertonic-upstream-LICENSE.txt']
        require(len(set(selected))==17 and all(n in manifest for n in selected), 'missing notice text')
        require(sha(z.read(selected[-1]))==MODEL_LICENSE, 'model license mismatch')
        dest.mkdir(parents=True)
        for n in selected:
            (dest/n).write_bytes(z.read(n))
        (dest/'STATUS.txt').write_text('A5 source notice evidence only. ONNX Runtime and static transitive notice closure remains HOLD. No native activation or redistribution admission.\n',encoding='utf-8')
        (dest/'SHA256SUMS.txt').write_text(''.join(sha((dest/n).read_bytes())+'  '+n+'\n' for n in selected+['STATUS.txt']),encoding='utf-8')
    return len(selected)

if __name__=='__main__':
    require(len(sys.argv)==3,'usage: prepare_notice_bundle.py A5_REPORT.zip NEW_DIRECTORY')
    print('A5_NOTICE_FILES='+str(prepare(Path(sys.argv[1]),Path(sys.argv[2]))))
