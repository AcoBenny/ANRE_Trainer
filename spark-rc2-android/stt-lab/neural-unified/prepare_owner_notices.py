#!/usr/bin/env python3
"""Assemble the owner-test notice bundle using exact R4 receipts; no model weights."""
import hashlib
import json
from pathlib import Path
import re
import shutil
import sys
import urllib.request
import zipfile
from collect_a5b_notices import collect

def sha(b):
    return hashlib.sha256(b).hexdigest()

def verify(p, expected):
    if sha(p.read_bytes()) != expected:
        raise ValueError(f'identity changed: {p.name}')

def copy_bytes(dst,b,expected=None):
    if expected and sha(b)!=expected:
        raise ValueError(f'notice hash changed: {dst.name}')
    if not b or len(b)>16*1024*1024:
        raise ValueError(f'notice size: {dst.name}')
    dst.write_bytes(b)

def get(url):
    with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'SPARK-ANRE-audit/1'}),timeout=45) as r:
        data=r.read(4*1024*1024+1)
    if not data or len(data)>4*1024*1024:
        raise ValueError('unexpected download size')
    return data

def attribution_headers(folder, dest, label):
    # Capture original notices from the exact unpacked build source, including header-only code.
    if not folder.is_dir():
        raise ValueError(f'missing build dependency {folder}')
    blocks=[]
    for p in sorted(folder.rglob('*')):
        if not p.is_file() or p.suffix not in ('.h','.hpp','.cpp','.cc','.c'):
            continue
        if any(s in ('test','tests','example','examples','doc','docs','benchmark') for s in p.relative_to(folder).parts):
            continue
        text=p.read_text(encoding='utf-8',errors='replace')[:16000]
        head=text.splitlines()[:100]
        hits=[line for line in head if re.search(r'copyright|distributed under|SPDX-License-Identifier',line,re.I)]
        if hits:
            blocks.append(str(p.relative_to(folder))+'\n'+'\n'.join(hits))
    if not blocks:
        raise ValueError(f'no source attribution {label}')
    copy_bytes(dest/(label+'-source-copyrights.txt'),('\n\n'.join(blocks)+'\n').encode())

def main():
    if len(sys.argv)!=7:
        raise SystemExit('usage: prepare_owner_notices.py MANIFEST R4_RECEIPT LITERT_AAR NDK ORT_BUILD NEW_DEST')
    manifest, receipt_path, aar, ndk, ort_build, out=map(Path,sys.argv[1:])
    receipt=json.loads(receipt_path.read_text())
    if receipt['run']!=48806869586 or receipt['outcome']!='success':
        raise ValueError('wrong R4 receipt')
    if collect(manifest,out)!=0:
        raise ValueError('source notices incomplete')
    for n in receipt['source_notices']:
        verify(out/(n['name']+'.txt'),n['sha256'])
    verify(aar,'9508c6e9142646f0f2bc1fe68b3925fb470ee7ddd29114540339a04a8ab189dc')
    with zipfile.ZipFile(aar) as z:
        for n in receipt['archive_notices']:
            if n['package']=='litert.aar':
                copy_bytes(out/('litert-aar-'+Path(n['entry']).name+'.txt'),z.read(n['entry']),n['sha256'])
            elif n['package']=='eigen.tar.gz':
                # R4 independently checked that both Eigen versions have identical license texts.
                names={'COPYING.APACHE':'apache','COPYING.BSD':'bsd','COPYING.MINPACK':'minpack','COPYING.MPL2':'mpl2','COPYING.README':'readme','LICENSE':'license'}
                file=out/('eigen-ort-'+names[Path(n['entry']).name]+'.txt')
                verify(file,n['sha256'])
    for n in receipt['ndk_notices']:
        copy_bytes(out/('ndk-'+n['name']+'.txt'),(ndk/n['name']).read_bytes(),n['sha256'])
    deps=ort_build/'Release'/'_deps'
    attribution_headers(deps/'date-src',out,'date')
    attribution_headers(deps/'mp11-src',out,'mp11')
    # The exact annotation runtime jar was observed in R4. Use the corresponding
    # published source artifact for copyright attribution and exact POM license metadata.
    central='https://maven-central.storage-download.googleapis.com/maven2/org/jetbrains/annotations/13.0/'
    pom=get(central+'annotations-13.0.pom')
    if b'Apache' not in pom or b'2.0' not in pom:
        raise ValueError('unexpected annotations license')
    copy_bytes(out/'annotations-13.0.pom.txt',pom)
    data=get(central+'annotations-13.0-sources.jar')
    expected=get(central+'annotations-13.0-sources.jar.sha1').decode().strip().split()[0]
    if hashlib.sha1(data).hexdigest()!=expected:
        raise ValueError('annotations sources checksum')
    import io
    found=[]
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        for name in sorted(z.namelist()):
            if name.endswith('.java'):
                head=z.read(name).decode('utf-8',errors='replace').splitlines()[:35]
                if any('Copyright' in line for line in head):
                    found.append(name+'\n'+'\n'.join(head))
    if not found:
        raise ValueError('annotations copyright absent')
    copy_bytes(out/'annotations-copyright.txt',('\n\n'.join(found)+'\n').encode())
    shutil.copyfile(out/'kotlin.txt',out/'annotations-apache-2.0.txt')
    # Preserve the source and build provenance. Eigen and other upstream components
    # remain unmodified by SPARK; corresponding source archives are publicly available.
    info="""SPARK v112 owner-test candidate; not a stable release.
No neural model weights included. User obtains exact model files independently.
Parakeet model: CC BY 4.0, NVIDIA parakeet-tdt-0.6b-v3, Moondream parakeet-redux, LiteRT Community (conversion and quantization).
https://creativecommons.org/licenses/by/4.0/
https://huggingface.co/litert-community/parakeet-redux/tree/5053f9f20c0d91ea98c6af4522db7c62830df776
Parakeet JNI/TDT is an adaptation of the upstream Apache-2.0 runner contract.
Supertonic 3 original license: OpenRAIL-M; converted model source:
https://huggingface.co/csukuangfj2/sherpa-onnx-supertonic-3-tts-int8-2026-05-11/tree/cca5a0e6c96e1d2c720986bf7e75fcc81dee3ae4
Original model source: https://huggingface.co/Supertone/supertonic-3/tree/3cadd1ee6394adea1bd021217a0e650ede09a323
Generated speech is AI-generated. Model license acceptance occurs on device.
Corresponding source/build recipe: https://github.com/AcoBenny/ANRE_Trainer/tree/feat/anre-natural-voice-a0-20261205/spark-rc2-android/stt-lab/neural-unified
ONNX Runtime: https://github.com/microsoft/onnxruntime/tree/0d68ff6b3b72b04aac578decd6c4c45d322bb962
Sherpa: https://github.com/k2-fsa/sherpa-onnx/tree/4d40f91e0ddedf4bc7937aee5a2ca5862785a745
Eigen (ORT): https://github.com/eigen-mirror/eigen/tree/1d8b82b0740839c0de7f1242a3585e3390ff5f33
Eigen (Sherpa): https://gitlab.com/libeigen/eigen/-/archive/5.0.1/eigen-5.0.1.tar.gz
Date: https://github.com/HowardHinnant/date/tree/v3.0.1
MP11: https://github.com/boostorg/mp11/tree/boost-1.82.0
JetBrains Annotations 13.0: Apache-2.0; source artifact at Maven Central.
Actual R4 source identities and R3 native binary identities are recorded in the repository.
This bundle includes upstream runtime notices, source-version notices, NDK notices and model terms. It is not independent legal certification.
"""
    copy_bytes(out/'README.txt',info.encode())
    shutil.copyfile(manifest,out/'source-inventory.json')
    shutil.copyfile(receipt_path,out/'R4-receipt.json')
    files=sorted(p for p in out.iterdir() if p.is_file())
    (out/'SHA256SUMS.txt').write_text(''.join(sha(p.read_bytes())+'  '+p.name+'\n' for p in files))
    print('OWNER_TEST_NOTICE_BUNDLE='+str(len(files))+' files; exact R4 identities matched')
if __name__=='__main__':
    main()
