"""Synthetic USB transport test; no ADB/device needed. Run with Python 3."""
import importlib.util,sys,hashlib,subprocess,pathlib,io,contextlib,json
spec=importlib.util.spec_from_file_location('seed',pathlib.Path(__file__).with_name('seed_spark_library.py'));m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
original=m.CATALOG
assert sum(p['bytes'] for p in original['packs'])==original['total_bytes']==511826148
assert sum(len(p['files']) for p in original['packs'])==11
h=lambda b:hashlib.sha256(b).hexdigest()
files={n:b for n,b in [('valid.bin',b'good'),('cache.bin',b'cache'),('absent.bin',b'none')]}
m.CATALOG={'packs':[{'id':'parakeet','directory':'parakeet-models','revision':'rev','files':[{'name':n,'sha256':h(b),'bytes':len(b)} for n,b in files.items()]}]}
folder='/sdcard/Documents/SPARK/Models'; key=lambda n:folder+'/parakeet-'+h(files[n])+'-'+n
shared={}; commands=[]; fail_push=False
p117=m.OLD_PACKAGES[117];p116=m.OLD_PACKAGES[116]
def fake(args,check=True,**kw):
    p=args[3:]; commands.append(p); rc=0;out=''
    if p[:3]==['shell','dumpsys','package']:out='versionCode='+('117' if p[3]==p117 else '116')+' minSdk=28'
    elif p[:2]==['shell','run-as']:pass
    elif p[:2]==['shell','mkdir']:pass
    elif p[:2]==['shell','sha256sum']:
        if p[2] in shared:out=h(shared[p[2]])+'  '+p[2]
        else:rc=1
    elif p[:2]==['exec-out','run-as']:
        pkg,src=p[2],p[4]
        if pkg==p117 and src.endswith('/valid.bin'):kw['stdout'].write(b'bad!')
        elif pkg==p116 and src.endswith('/valid.bin'):kw['stdout'].write(files['valid.bin'])
        elif pkg==p117 and src.endswith('/cache.bin.ok'):kw['stdout'].write(files['cache.bin'])
        else:rc=1
    elif p[0]=='push':shared[p[2]]=b'wrong' if fail_push else pathlib.Path(p[1]).read_bytes()
    elif p[:2]==['shell','mv']:shared[p[4]]=shared.pop(p[3])
    elif p[:2]==['shell','rm']:shared.pop(p[3],None)
    else:raise AssertionError(p)
    if rc and check:raise subprocess.CalledProcessError(rc,args)
    return subprocess.CompletedProcess(args,rc,stdout=out)
m.subprocess.run=fake
def run(apply):
    sys.argv=['seed','--serial','TEST']+(['--apply'] if apply else [])
    stream=io.StringIO();code=0
    try:
        with contextlib.redirect_stdout(stream):m.main()
    except SystemExit as e:code=e.code
    return code,stream.getvalue()
checks=[]
def check(name,b):assert b,name;checks.append(name)
code,out=run(False);check('preflight no write',code==0 and not shared and all(c[1]!='mkdir' for c in commands))
commands.clear();code,out=run(True);check('fallback to older valid installed file',shared[key('valid.bin')]==files['valid.bin']);check('cache recovery',shared[key('cache.bin')]==files['cache.bin']);check('missing returns nonzero',code==2 and key('absent.bin') not in shared);check('staged files cleaned',not any('/.usb-' in x for x in shared))
commands.clear();code,out=run(True);check('repeat skips both valid files',not any(c[0]=='push' for c in commands) and '"already_present": 2' in out)
shared.clear();fail_push=True
try:run(True);raise AssertionError('expected failed transfer')
except RuntimeError:check('corrupt transfer rejected and cleaned',not shared)
check('no uninstall or clear',not any('uninstall' in c or 'clear' in c for c in commands))
print(json.dumps({'passed':len(checks),'checks':checks},indent=2))
