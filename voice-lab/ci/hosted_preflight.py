#!/usr/bin/env python3
"""MASTER-024 branch-only source/cache preflight; no build, no inference.
Port of MASTER-022/023 gates to an already materialized, public source tree.
Only sanitized evidence leaves the runner; tool approval cannot be self-generated.
"""
import hashlib, json, os, re, shutil, stat, subprocess, sys, tarfile, time, tomllib
from pathlib import Path, PurePosixPath

LAB = Path(__file__).resolve().parents[1]
SPEC = json.loads((LAB / "ci/source-manifest.json").read_text(encoding="utf-8"))
TARGET = "x86_64-pc-windows-msvc"
PTTS = SPEC["ptts_commit"]
REGISTRY = "registry+https://github.com/rust-lang/crates.io-index"
GIT_SOURCE = f"git+https://github.com/gabrieldemarmiesse/xn-ptts?rev={PTTS}#{PTTS}"
FORBIDDEN = {"axum","hf-hub","reqwest","tokio","tokio-stream","tower-http","rustls",
             "rustls-webpki","webpki-root-certs","hf-xet","hyper","quinn",
             "hyper-rustls","tokio-rustls"}
LIMIT = 512 * 1024 * 1024
DEADLINE = time.monotonic() + 390

class Hold(Exception):
    pass

def need(ok, msg):
    if not ok: raise Hold(msg)

def sha(b): return hashlib.sha256(b).hexdigest()

def blob(b): return hashlib.sha1(b"blob " + str(len(b)).encode() + b"\0" + b).hexdigest()

def filehash(p):
    h = hashlib.sha256()
    with p.open("rb") as f:
        for b in iter(lambda: f.read(1024*1024), b""): h.update(b)
    return h.hexdigest()

def regular(p):
    for q in (p, *p.parents):
        if q.exists() or q.is_symlink():
            s = q.lstat()
            need(not stat.S_ISLNK(s.st_mode) and not getattr(s,"st_file_attributes",0)&0x400,"reparse/symlink denied")
    need(p.is_file(), "missing regular file")
    return p

def safe_name(n):
    need(bool(n) and not PurePosixPath(n).is_absolute() and "\\" not in n and ":" not in n
         and all(p not in ("",".","..") for p in n.split("/")), "unsafe source path")
    return n

def write(p, obj):
    p.write_text(json.dumps(obj,indent=2,ensure_ascii=True)+"\n", encoding="utf-8")

def run(args, cwd, env, limit=90):
    left = int(DEADLINE - time.monotonic())
    need(left > 10, "preflight time reserve exhausted")
    cp = subprocess.run(args,cwd=cwd,env=env,stdout=subprocess.PIPE,stderr=subprocess.PIPE,
                        timeout=min(left-5,limit),check=False)
    need(cp.returncode == 0, "command failed: "+Path(args[0]).name+" "+args[1]+f" ({cp.returncode})")
    return cp.stdout

def bare_env():
    env={k:v for k,v in os.environ.items() if k.upper() in
         ("SYSTEMROOT","WINDIR","TEMP","TMP","SYSTEMDRIVE","COMSPEC","PATHEXT")}
    env.update({"GIT_CONFIG_NOSYSTEM":"1","GIT_CONFIG_GLOBAL":os.devnull,
                "GIT_TERMINAL_PROMPT":"0","GIT_NO_LAZY_FETCH":"1",
                "GIT_OPTIONAL_LOCKS":"0","GIT_NO_REPLACE_OBJECTS":"1"})
    return env

def reviewed_tool(name, row):
    need(isinstance(row,dict) and set(row)=={"path","sha256"}, "missing independent tool review: "+name)
    digest=row["sha256"]
    need(isinstance(digest,str) and re.fullmatch("[0-9a-f]{64}",digest),"invalid reviewed digest: "+name)
    p=Path(row["path"])
    need(p.is_absolute() and p.suffix.lower()==".exe","reviewed absolute executable required")
    regular(p)
    need(filehash(p)==digest,"reviewed tool hash mismatch: "+name)
    # A rustup proxy is not the selected native Cargo/Rustc executable.
    if name in ("cargo","rustc"):
        need("toolchains" in [x.lower() for x in p.parts] and p.name.lower()==name+".exe",
             "native pinned toolchain executable required")
    return str(p)

def verify_activation():
    need(os.name=="nt" and os.environ.get("RUNNER_ENVIRONMENT")=="github-hosted","Windows hosted runner required")
    need(os.environ.get("GITHUB_REPOSITORY")=="AcoBenny/ANRE_Trainer"
         and os.environ.get("GITHUB_REF")=="refs/heads/dev/voice-lab"
         and os.environ.get("GITHUB_EVENT_NAME")=="push"
         and os.environ.get("GITHUB_RUN_ATTEMPT")=="1","activation scope mismatch")
    marker=regular(LAB/"ci/ACTIVATE_MASTER_024.json")
    need(marker.stat().st_size<=16384,"activation size limit")
    a=json.loads(marker.read_text(encoding="utf-8"))
    need(set(a)=={"reviewed_parent","tools"} and re.fullmatch("[0-9a-f]{40}",a["reviewed_parent"]),
         "invalid activation record")
    need(set(a["tools"])=={"cargo","rustc","git"},"exact tool review set required")
    paths={n:reviewed_tool(n,a["tools"][n]) for n in ("cargo","rustc","git")}
    git=paths["git"]; env=bare_env()
    env["PATH"]=os.pathsep.join([str(Path(git).parent),str(Path(env.get("SYSTEMROOT",r"C:\Windows"))/"System32")])
    top=LAB.parent
    head=run([git,"rev-parse","HEAD"],top,env).decode().strip()
    need(head==os.environ.get("GITHUB_SHA"),"checkout SHA mismatch")
    parents=run([git,"rev-list","--parents","-n","1","HEAD"],top,env).decode().split()
    need(parents==[head,a["reviewed_parent"]],"activation parent not independently reviewed")
    delta=run([git,"diff-tree","--no-commit-id","--name-status","-r","HEAD"],top,env).decode().strip()
    need(delta=="A\tvoice-lab/ci/ACTIVATE_MASTER_024.json","activation must add exactly one new marker")
    return paths,a["tools"]

def materialize(root):
    out=root/"runtime"; out.mkdir()
    for n,r in SPEC["files"].items():
        safe_name(n)
        b=regular(LAB/n).read_bytes()
        need(len(b)==r["bytes"] and blob(b)==r["git_blob"],"pinned file mismatch: "+n)
        if n.startswith("runtime/"):
            p=out/n.removeprefix("runtime/");p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(b)
    lock=out/"rust/Cargo.lock"
    need(filehash(lock)==SPEC["candidate_lock_sha256"],"candidate SHA256 mismatch")
    need(filehash(LAB/"evidence/Cargo.lock.upstream")==SPEC["original_lock_sha256"],"upstream lock mismatch")
    return out/"rust"

def inventory(lock):
    rows=tomllib.loads(lock.read_text(encoding="utf-8"))["package"]
    need(len(rows)==235,"candidate count mismatch")
    reg={};git=[];root=[]
    for p in rows:
        n,v,s=p["name"],p["version"],p.get("source")
        need(re.fullmatch("[A-Za-z0-9_-]+",n) and re.fullmatch(r"[A-Za-z0-9_.+\-]+",v),"bad package identity")
        need(n not in FORBIDDEN,"network package present: "+n)
        if s==REGISTRY:
            need(re.fullmatch("[0-9a-f]{64}",p.get("checksum","")) and (n,v) not in reg,"bad registry checksum or duplicate")
            reg[n,v]=p["checksum"]
        elif s==GIT_SOURCE and n=="ptts" and v=="0.4.0-rc.3":git.append(p)
        elif s is None and n=="pocket-tts" and v=="3.3.0":root.append(p)
        else:raise Hold("unexpected lock source: "+n)
    need(len(reg)==233 and len(git)==1 and len(root)==1,"lock source count mismatch")
    return reg

def verify_cache(reg,home):
    archives={}; rows=[]
    for (n,v),digest in sorted(reg.items()):
        hits=list((home/"registry/cache").glob("*/"+n+"-"+v+".crate"))
        actual=[]
        for p in hits:
            regular(p);need(p.stat().st_size<=LIMIT,"crate size limit")
            actual.append(filehash(p))
        ok=bool(hits) and all(x==digest for x in actual)
        rows.append({"name":n,"version":v,"sha256":digest,"verified":ok})
        if ok:archives[n,v]=hits[0]
    return archives, rows

def under(p,base):
    need(p.resolve().is_relative_to(base.resolve()),"resolved source outside approved cache")

def check_extracted(crate,src,n,v):
    prefix=n+"-"+v+"/";want={};fold=set();total=0
    with tarfile.open(crate,"r:gz") as a:
        for e in a:
            if e.isdir():
                need(e.name.rstrip("/")==prefix.rstrip("/") or e.name.startswith(prefix),"unexpected archive directory")
                continue
            need(e.isfile() and e.name.startswith(prefix),"nonregular crate member")
            name=safe_name(e.name[len(prefix):])
            need(name.casefold() not in fold,"crate case collision");fold.add(name.casefold())
            total+=e.size;need(total<=LIMIT,"crate unpacked size limit")
            p=regular(src/name);need(p.stat().st_size==e.size,"unpacked file size mismatch")
            h=hashlib.sha256()
            with a.extractfile(e) as f:
                for chunk in iter(lambda:f.read(1024*1024),b""):h.update(chunk)
            digest=h.hexdigest()
            need(filehash(p)==digest,"unpacked source digest mismatch")
            want[name]=digest
    actual={}
    for folder,dirs,files in os.walk(src,followlinks=False):
        for d in dirs:
            q=Path(folder)/d;s=q.lstat()
            need(not stat.S_ISLNK(s.st_mode) and not getattr(s,"st_file_attributes",0)&0x400,"source reparse directory")
        for f in files:
            p=regular(Path(folder)/f);name=p.relative_to(src).as_posix()
            if name not in want and name in (".cargo-ok",".cargo-checksum.json"):continue
            actual[name]=filehash(p)
    need(actual==want,"missing/extra crate source")
    return {"files":len(want),"unpacked_bytes":total,"manifest_sha256":sha(json.dumps(want,sort_keys=True,separators=(",",":")).encode())}

def verify_ptts(path,home,git,env):
    under(path,home/"git/checkouts")
    def g(args):return run([git,*args],path.parent,env)
    top=Path(g(["rev-parse","--show-toplevel"]).decode().strip());under(top,home/"git/checkouts")
    need(g(["rev-parse","HEAD"]).decode().strip()==PTTS,"ptts HEAD mismatch")
    raw=g(["ls-tree","--full-tree","-r","-z",PTTS]);want={}
    for row in raw.split(b"\0"):
        if not row:continue
        hdr,n=row.split(b"\t",1);mode,kind,oid=hdr.decode().split();n=safe_name(n.decode("utf-8"))
        need(kind=="blob" and mode in ("100644","100755"),"unsupported git entry")
        p=regular(top/n);need(p.stat().st_size<=LIMIT,"git file size cap")
        b=p.read_bytes();need(blob(b)==oid,"modified git checkout file");want[n]=sha(b)
    for folder,dirs,files in os.walk(top,followlinks=False):
        if Path(folder)==top and ".git" in dirs:dirs.remove(".git")
        for d in dirs:
            s=(Path(folder)/d).lstat()
            need(not stat.S_ISLNK(s.st_mode) and not getattr(s,"st_file_attributes",0)&0x400,"git reparse directory")
        for f in files:
            p=Path(folder)/f
            if Path(folder)==top and f==".git":continue
            regular(p);need(p.relative_to(top).as_posix() in want,"extra git checkout file")
    return {"commit":PTTS,"tracked_files":len(want),"tree_sha256":sha(raw),
            "manifest_sha256":sha(json.dumps(want,sort_keys=True,separators=(",",":")).encode())}

def resolve(work,home,reg,archives,paths,env):
    cargo,rustc,git=(paths[n] for n in ("cargo","rustc","git"))
    env["CARGO_NET_OFFLINE"]="true"
    versions={n:run([paths[n],"-Vv"],work,env).decode("utf-8","replace")[:2000] for n in ("cargo","rustc")}
    raw=run([cargo,"metadata","--locked","--offline","--format-version","1","--filter-platform",TARGET],work,env)
    tree=run([cargo,"tree","--locked","--offline","--target",TARGET,"-e","normal,build"],work,env)
    features=run([cargo,"tree","--locked","--offline","--target",TARGET,"-e","features"],work,env)
    need(filehash(work/"Cargo.lock")==SPEC["candidate_lock_sha256"],"Cargo changed lock")
    m=json.loads(raw);need(m.get("resolve") is not None,"missing resolver output")
    pkgs={p["id"]:p for p in m["packages"]};nodes=m["resolve"]["nodes"];need(bool(nodes),"empty target resolution")
    active=[];roots=0;ptts=None
    for node in nodes:
        p=pkgs[node["id"]];n,v,s=p["name"],p["version"],p.get("source")
        f=node["features"];path=regular(Path(p["manifest_path"]))
        need(n not in FORBIDDEN,"forbidden active package: "+n)
        row={"name":n,"version":v,"source":s,"features":f,"license":p.get("license"),
             "native_links":p.get("links"),"custom_build":any("custom-build" in t["kind"] for t in p["targets"])}
        if s==REGISTRY:
            need((n,v) in reg and (n,v) in archives,"unbound registry source")
            under(path,home/"registry/src")
            row["source_proof"]=check_extracted(archives[n,v],path.parent,n,v)
        elif s==GIT_SOURCE and n=="ptts" and v=="0.4.0-rc.3":
            need(ptts is None and set(f)=={"hf","audio"},"ptts feature drift")
            ptts=verify_ptts(path,home,git,env);row["source_proof"]=ptts
        elif s is None and n=="pocket-tts" and v=="3.3.0":
            need(path.resolve()==(work/"Cargo.toml").resolve(),"root mismatch");roots+=1
        else:raise Hold("unexpected resolved package: "+n)
        active.append(row)
    need(roots==1 and ptts is not None,"root/ptts missing")
    # Cargo tree text includes machine paths: publish hashes and sanitized structured rows only.
    return {"status":"RESOLVED_SOURCE_BYTES_CHECKED_REVIEW_REQUIRED","target":TARGET,
            "active_count":len(active),"active":active,"ptts":ptts,"tree_sha256":sha(tree),
            "features_sha256":sha(features),"versions":versions,
            "lock_sha256":SPEC["candidate_lock_sha256"],"build_scripts_executed":False,
            "advisory_license_native_review":"PENDING","os_level_build_egress_isolation":"UNPROVEN"}

def main():
    root=Path(os.environ["RUNNER_TEMP"])/"anre-voice-024"
    report=root/"report";report.mkdir(parents=True,exist_ok=False)
    summary={"checkpoint":"MASTER-024","status":"HOLD","source_materialized":False,
             "cargo_resolved":False,"build":False,"inference":False,
             "job_attempt":os.environ.get("GITHUB_RUN_ATTEMPT")}
    try:
        # Verify the reviewed tools before running any Git or Cargo command.
        paths,review=verify_activation()
        work=materialize(root);summary["source_materialized"]=True
        reg=inventory(work/"Cargo.lock")
        home=root/"cargo-home";home.mkdir()
        for p in (work,*work.parents):
            need(not any((p/n).exists() or (p/n).is_symlink() for n in (".cargo/config",".cargo/config.toml")),"implicit ancestor Cargo config")
        env=bare_env()
        dirs=[str(Path(paths[n]).parent) for n in ("cargo","rustc","git")]
        dirs.append(str(Path(env.get("SYSTEMROOT",r"C:\Windows"))/"System32"))
        env.update({"PATH":os.pathsep.join(dict.fromkeys(dirs)),"CARGO_HOME":str(home),
                    "RUSTC":paths["rustc"],"CARGO_NET_OFFLINE":"false"})
        run([paths["cargo"],"fetch","--locked"],work,env,limit=120)
        need(filehash(work/"Cargo.lock")==SPEC["candidate_lock_sha256"],"fetch modified lock")
        need(not any((home/n).exists() or (home/n).is_symlink() for n in ("config","config.toml","credentials","credentials.toml")),"unexpected Cargo config or credentials")
        archives,rows=verify_cache(reg,home);write(report/"cache.json",rows)
        summary["cache_verified"]=len(archives);need(len(archives)==233,"cache incomplete or mismatched")
        result=resolve(work,home,reg,archives,paths,env)
        write(report/"resolution.json",result)
        summary.update({"cargo_resolved":True,"active_count":result["active_count"],
                        "status":"HOLD_BUILD_REVIEW_REQUIRED",
                        "blocker":"Independent target closure/advisory/license/native tool/build-script review and OS-level build isolation pending"})
    except Hold as exc:
        summary["blocker"]=str(exc)
    except subprocess.TimeoutExpired:
        summary["blocker"]="preflight command exceeded time budget"
    except Exception as exc:
        summary["blocker"]="preflight error: "+type(exc).__name__
    finally:
        write(report/"summary.json",summary)
        print(json.dumps(summary,ensure_ascii=True))
    # No compilation command: missing technical gates cannot be overridden by an input flag.
    return 0 if summary["cargo_resolved"] else 2

if __name__=="__main__":raise SystemExit(main())
