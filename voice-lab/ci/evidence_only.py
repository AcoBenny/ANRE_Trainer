#!/usr/bin/env python3
"""One-shot data-only hosted evidence. No Cargo/Rustc/Git subprocess, build or inference."""
import concurrent.futures, hashlib, json, os, re, runpy, ssl, threading, time
import urllib.error, urllib.request
from pathlib import Path

HERE=Path(__file__).resolve().parent
P=runpy.run_path(str(HERE/'hosted_preflight.py'))
need,regular,materialize,inventory,filehash=(P[k] for k in ('need','regular','materialize','inventory','filehash'))
MARKER='EVIDENCE_MASTER_025.json'
MESSAGE='ci(voice-lab): activate MASTER-025 data-only evidence once'
MAX_TOTAL=256*1024*1024
MAX_FILE=32*1024*1024
DEADLINE=time.monotonic()+300
LOCK=threading.Lock()
received=0

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):
        raise urllib.error.HTTPError('',403,'redirect denied',{},None)

def valid_activation(a,event,env):
    need(os.name=='nt' and env.get('RUNNER_ENVIRONMENT')=='github-hosted','Windows hosted only')
    need(env.get('GITHUB_REPOSITORY')=='AcoBenny/ANRE_Trainer' and env.get('GITHUB_REF')=='refs/heads/dev/voice-lab' and env.get('GITHUB_EVENT_NAME')=='push' and env.get('GITHUB_RUN_ATTEMPT')=='1','scope mismatch')
    need(set(a)=={'mode','reviewed_parent'} and a['mode']=='DATA_ONLY' and re.fullmatch('[0-9a-f]{40}',a['reviewed_parent']),'activation record mismatch')
    h=event.get('head_commit') or {}
    need(event.get('before')==a['reviewed_parent'] and event.get('after')==env.get('GITHUB_SHA')==h.get('id') and h.get('message')==MESSAGE and not event.get('forced') and len(event.get('commits',[]))==1,'activation event mismatch')

def observe_tools():
    rows=[]
    def observe(label,p):
        if p.is_file():
            regular(p);need(p.stat().st_size<=512*1024*1024,'tool size cap')
            rows.append({'relative_role':label,'bytes':p.stat().st_size,'sha256':filehash(p)})
    roots=[]
    if os.environ.get('RUSTUP_HOME'):roots.append(Path(os.environ['RUSTUP_HOME']))
    if os.environ.get('USERPROFILE'):roots.append(Path(os.environ['USERPROFILE'])/'.rustup')
    for root in dict.fromkeys(roots):
        for d in sorted((root/'toolchains').glob('*-x86_64-pc-windows-msvc')):
            if not re.fullmatch('[A-Za-z0-9_.-]+',d.name):continue
            for n in ('cargo.exe','rustc.exe'):
                observe('rustup/'+d.name+'/bin/'+n,d/'bin'/n)
            observe('rustup/'+d.name+'/channel-manifest',d/'lib/rustlib/multirust-channel-manifest.toml')
    if os.environ.get('ProgramFiles'):
        git=Path(os.environ['ProgramFiles'])/'Git'
        for n in ('cmd/git.exe','bin/git.exe','mingw64/bin/git.exe'):observe('ProgramFiles/Git/'+n,git/n)
    return rows

def acquire(item,cache):
    global received
    (n,v),expected=item
    target=cache/(n+'-'+v+'.crate')
    row={'name':n,'version':v,'expected_sha256':expected,'verified':False,'bytes':0}
    try:
        need(time.monotonic()<DEADLINE,'deadline')
        need(re.fullmatch('[A-Za-z0-9_-]+',n) and re.fullmatch(r'[A-Za-z0-9_.+\-]+',v),'package identity')
        url=f'https://static.crates.io/crates/{n}/{n}-{v}.crate'
        opener=urllib.request.build_opener(urllib.request.ProxyHandler({}),NoRedirect(),urllib.request.HTTPSHandler(context=ssl.create_default_context()))
        h=hashlib.sha256()
        with opener.open(urllib.request.Request(url,headers={'User-Agent':'ANRE-Voice-Source-Evidence/1'}),timeout=10) as r,target.open('xb') as f:
            need(r.status==200 and r.geturl()==url,'HTTP identity')
            while True:
                need(time.monotonic()<DEADLINE,'deadline')
                b=r.read(65536)
                if not b:break
                with LOCK:
                    received+=len(b)
                    need(received<=MAX_TOTAL,'total byte cap')
                row['bytes']+=len(b);need(row['bytes']<=MAX_FILE,'file byte cap')
                h.update(b);f.write(b)
        row['actual_sha256']=h.hexdigest();need(row['actual_sha256']==expected,'digest mismatch')
        row['verified']=True
    except Exception as e:
        target.unlink(missing_ok=True)
        row['error']=type(e).__name__
        if isinstance(e,P['Hold']):row['reason']=str(e)
        if isinstance(e,urllib.error.HTTPError):row['http_status']=e.code
    return row

def write(path,obj):path.write_text(json.dumps(obj,indent=2,ensure_ascii=True)+'\n',encoding='utf-8')

def main():
    root=Path(os.environ['RUNNER_TEMP'])/'anre-voice-025'
    report=root/'report';report.mkdir(parents=True,exist_ok=False)
    summary={'checkpoint':'MASTER-025','mode':'DATA_ONLY','status':'HOLD','source_materialized':False,'verified_archives':0,'expected_archives':233,'cargo_resolved':False,'tool_admission':False,'build':False,'inference':False}
    try:
        a=json.loads(regular(HERE/MARKER).read_text(encoding='utf-8'))
        event=json.loads(Path(os.environ['GITHUB_EVENT_PATH']).read_text(encoding='utf-8'))
        valid_activation(a,event,os.environ)
        work=materialize(root);reg=inventory(work/'Cargo.lock');summary['source_materialized']=True
        image={k:os.environ[k] for k in ('ImageOS','ImageVersion') if re.fullmatch('[A-Za-z0-9_.-]{1,80}',os.environ.get(k,''))}
        tools=observe_tools();write(report/'tools.json',{'image':image,'observed_only':True,'tools':tools})
        summary['observed_tools']=len(tools)
        cache=root/'archives';cache.mkdir()
        with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
            rows=list(pool.map(lambda item:acquire(item,cache),sorted(reg.items())))
        write(report/'cache.json',rows)
        summary.update({'verified_archives':sum(r['verified'] for r in rows),'downloaded_bytes':received,'status':'EVIDENCE_COLLECTED_BUILD_HOLD','archives_persisted':False})
    except Exception as e:
        summary['blocker']=str(e) if isinstance(e,P['Hold']) else type(e).__name__
    finally:
        write(report/'summary.json',summary)
        print(json.dumps(summary,ensure_ascii=True))
    return 0 if summary['verified_archives']==233 else 2

if __name__=='__main__':raise SystemExit(main())
