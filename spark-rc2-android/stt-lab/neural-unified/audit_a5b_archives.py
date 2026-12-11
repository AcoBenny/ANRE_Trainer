#!/usr/bin/env python3
"""Read pinned public package notice entries without extracting or executing binaries."""
import hashlib
import json
from pathlib import Path
import re
import sys
import tarfile
import zipfile

def sha(b):
    return hashlib.sha256(b).hexdigest()

def verified(p, expected):
    h=hashlib.sha256()
    with p.open('rb') as f:
        for b in iter(lambda: f.read(1024*1024),b''):
            h.update(b)
    if h.hexdigest()!=expected:
        raise ValueError(f'wrong package SHA256: {p.name}')
    print(f'PACKAGE_IDENTITY {p.name} {h.hexdigest()} PASS')

def row(label,name,b):
    if not b or len(b)>2*1024*1024:
        raise ValueError('notice bound')
    print(json.dumps({'package':label,'entry':name,'sha256':sha(b),'bytes':len(b)}))

def inspect_zip(path,expected):
    verified(path,expected)
    with zipfile.ZipFile(path) as z:
        if len(set(z.namelist()))!=len(z.namelist()):
            raise ValueError('duplicate entries')
        selected=[x for x in z.infolist() if not x.is_dir() and re.search(r'license|notice|copying|copyright',x.filename,re.I)]
        for x in selected:
            if x.file_size>2*1024*1024:
                raise ValueError('notice too large')
            row(path.name,x.filename,z.read(x))
        print(f'ARCHIVE_NOTICE_COUNT {path.name} {len(selected)}')
        if not selected:
            print('NOTICE COVERAGE NOT ESTABLISHED: archive contains no matching notice entries')

def inspect_eigen(path,expected):
    verified(path,expected)
    with tarfile.open(path,'r:gz') as t:
        n=0
        for x in t:
            parts=x.name.split('/')
            if x.isfile() and len(parts)==2 and re.match(r'^(COPYING|LICENSE|NOTICE)',parts[-1],re.I):
                if x.size>2*1024*1024:
                    raise ValueError('notice too large')
                with t.extractfile(x) as f:
                    row(path.name,x.name,f.read())
                n+=1
        if not n:
            raise ValueError('no Eigen root notices')
        print(f'ARCHIVE_NOTICE_COUNT {path.name} {n}')

if __name__=='__main__':
    if len(sys.argv)!=4:
        raise SystemExit('usage: audit_a5b_archives.py SHERPA_AAR LITERT_AAR EIGEN_TGZ')
    inspect_zip(Path(sys.argv[1]),'1a0408dd0b315e20c2f7a340476c56e5581e923f44e0dc38e9f7750640905efc')
    inspect_zip(Path(sys.argv[2]),'9508c6e9142646f0f2bc1fe68b3925fb470ee7ddd29114540339a04a8ab189dc')
    inspect_eigen(Path(sys.argv[3]),'e9c326dc8c05cd1e044c71f30f1b2e34a6161a3b6ecf445d56b53ff1669e3dec')
    print('ARCHIVE_NOTICE_INSPECTION=PASS; coverage and admission remain HOLD')
