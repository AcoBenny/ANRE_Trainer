#!/usr/bin/env python3
"""Retrieve exact public source notice bytes only. No installation, binary admission or upload."""
import hashlib
import json
from pathlib import Path
import sys
import urllib.request

def digest(data):
    return hashlib.sha256(data).hexdigest()

def download(url):
    if not url.startswith(('https://raw.githubusercontent.com/', 'https://huggingface.co/')):
        raise ValueError('unexpected source')
    request=urllib.request.Request(url,headers={'User-Agent':'SPARK-ANRE-notice-audit/1'})
    with urllib.request.urlopen(request,timeout=45) as r:
        if not r.url.startswith('https://'):
            raise ValueError('non-HTTPS redirect')
        b=r.read(2*1024*1024+1)
    if not b or len(b)>2*1024*1024:
        raise ValueError('notice size')
    return b

def collect(manifest, dest):
    m=json.loads(manifest.read_text())
    dest.mkdir(parents=True,exist_ok=False)
    rows=[]
    for n in m['notices']+[m['model_license']]:
        name=n['name']
        if not name.replace('-','').isalnum():
            raise ValueError('unsafe notice filename')
        row={'name':name,'url':n['url']}
        try:
            b=download(n['url'])
            sha=digest(b)
            if 'blob' in n:
                observed=hashlib.sha1(b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest()
                if observed!=n['blob']:
                    raise ValueError('git blob mismatch')
                row['blob']=observed
            elif sha!=n['sha256']:
                raise ValueError('sha256 mismatch')
            (dest/(name+'.txt')).write_bytes(b)
            row.update(status='PASS',sha256=sha,bytes=len(b))
        except Exception as e:
            row.update(status='HOLD',error=str(e))
        rows.append(row)
        print(json.dumps(row,ensure_ascii=False),flush=True)
    (dest/'receipt.json').write_text(json.dumps({'scope':'source text identity only','results':rows,'license_admission':'HOLD'},indent=2))
    print('SOURCE_NOTICE_IDENTITY='+str(sum(r['status']=='PASS' for r in rows))+'/'+str(len(rows)))
    return 0 if all(r['status']=='PASS' for r in rows) else 1

if __name__=='__main__':
    if len(sys.argv)!=3: raise SystemExit('usage: collect_a5b_notices.py manifest.json NEW_DIR')
    raise SystemExit(collect(Path(sys.argv[1]),Path(sys.argv[2])))
