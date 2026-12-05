#!/usr/bin/env python3
"""A5 static data-only binary provenance audit. Never load a native library."""
import hashlib
import json
import re
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path
import verify_packages as v

HERE = Path(__file__).resolve().parent
LIMIT = 1024 * 1024 * 1024
SYSTEM = {"libc.so","libm.so","libdl.so","liblog.so","libandroid.so",
          "libz.so","libjnigraphics.so","libOpenSLES.so","libatomic.so"}
ABI_MACHINE = {"arm64-v8a":183,"armeabi-v7a":40,"x86":3,"x86_64":62}

def require(ok, message):
    if not ok:
        raise ValueError(message)

def sha(data):
    return hashlib.sha256(data).hexdigest()

def validate_zip(z):
    members=z.infolist()
    require(len(members)<=8192,"too many entries")
    names=[m.filename for m in members]
    require(len(names)==len(set(names)),"duplicate ZIP paths")
    require(all(v.safe_name(n) for n in names),"unsafe ZIP path")
    require(all(((m.external_attr>>16)&0o170000)!=0o120000 for m in members),"ZIP symlink")
    require(sum(m.file_size for m in members)<=LIMIT,"oversize ZIP")
    require(z.testzip() is None,"ZIP CRC mismatch")

def parse_needed(text):
    return sorted(set(re.findall(r"\(NEEDED\).*?\[([^\]]+)\]",text)))

def closure(libs, dependencies):
    return {lib:sorted(set(names)-set(libs)-SYSTEM) for lib,names in dependencies.items()}

def inspect(aar,ort):
    ledger=json.loads((HERE/"LICENSE_INVENTORY.json").read_text())
    lock=json.loads((HERE/"packages.json").read_text())
    v.verify_identity(aar,lock["runtime"])
    require(ort.is_file() and ort.stat().st_size<=200*1024*1024,"ORT archive size")
    require(v.sha256(ort)==ledger["onnxruntime"]["sha256"],"ORT SHA mismatch")
    report={"scope":"data-only candidate; not admission","native_execution":"NOT_RUN",
            "dependencies":{},"onnxruntime_matches":{},"notices":[],"unresolved":{}}
    with zipfile.ZipFile(aar) as a, zipfile.ZipFile(ort) as o, tempfile.TemporaryDirectory() as tmp:
        validate_zip(a);validate_zip(o)
        for abi,machine in ABI_MACHINE.items():
            prefix="jni/"+abi+"/"
            names=sorted(n for n in a.namelist() if n.startswith(prefix) and n.endswith(".so"))
            require(len(names)==4,"unexpected JNI layout: "+abi)
            deps={}
            for i,n in enumerate(names):
                data=a.read(n)
                require(len(data)>20 and data[:4]==b"\x7fELF","not ELF")
                require(data[5]==1 and int.from_bytes(data[18:20],"little")==machine,"ABI machine mismatch")
                dest=Path(tmp)/("lib-"+str(i)+".so")
                dest.write_bytes(data)
                result=subprocess.run(["readelf","-dW",str(dest)],check=True,text=True,
                    stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=30)
                deps[Path(n).name]=parse_needed(result.stdout)
                dest.unlink()
            report["dependencies"][abi]=deps
            report["unresolved"][abi]=closure(deps.keys(),deps)
            name=prefix+"libonnxruntime.so"
            matches=[n for n in o.namelist() if n==name or n.endswith("/"+name)]
            require(len(matches)==1,"ORT entry ambiguous or missing: "+abi)
            report["onnxruntime_matches"][abi]=sha(a.read(name))==sha(o.read(matches[0]))
        for n in o.namelist():
            if not n.endswith("/") and re.search(r"license|notice|copyright|copying",Path(n).name,re.I):
                info=o.getinfo(n)
                require(info.file_size<=2*1024*1024,"oversize notice")
                report["notices"].append({"path":n,"sha256":sha(o.read(n)),"bytes":info.file_size})
    report["dynamic_closure_candidate"]=all(not missing for row in report["unresolved"].values() for missing in row.values())
    report["ort_parity"]=all(report["onnxruntime_matches"].values())
    report["license_gate"]="HOLD"
    return report

def self_test():
    assert parse_needed(" 0x1 (NEEDED) Shared library: [liba.so]\n 0x2 (SONAME) Library soname: [x.so]")==["liba.so"]
    assert closure(["a.so","b.so"],{"a.so":["b.so","libc.so","libmissing.so"]})=={"a.so":["libmissing.so"]}
    assert closure(["a.so"],{"a.so":["libm.so"]})=={"a.so":[]}
    print("A5_AUDIT_FIXTURES=3/3 PASS")

if __name__=="__main__":
    if sys.argv[1:]==["--self-test"]: self_test()
    else:
        require(len(sys.argv)==3,"usage: audit_a5.py SHERPA_AAR ORT_ZIP")
        print(json.dumps(inspect(Path(sys.argv[1]),Path(sys.argv[2])),indent=2,sort_keys=True))
