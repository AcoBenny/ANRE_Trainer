#!/usr/bin/env python3
"""Public license/provenance collection as data, no native execution."""
import hashlib,json,sys,urllib.request,urllib.parse,zipfile,concurrent.futures,re
from pathlib import Path
HERE=Path(__file__).resolve().parent
ledger=json.loads((HERE/"LICENSE_INVENTORY.json").read_text())
receipt=json.loads((HERE/"A1_DATA_RECEIPT.json").read_text())
out=Path(sys.argv[1]); ort=Path(sys.argv[2])
out.mkdir(parents=True,exist_ok=True)
def get(url,limit=524288):
    with urllib.request.urlopen(urllib.request.Request(url,headers={"User-Agent":"ANRE-A5-provenance-audit"}),timeout=15) as r:
        data=r.read(limit+1)
        if len(data)>limit: raise ValueError("response exceeds bound")
        return data
def sha(data): return hashlib.sha256(data).hexdigest()
def gitblob(data): return hashlib.sha1(("blob "+str(len(data))+"\0").encode()+data).hexdigest()
def notice(x):
    y={k:x[k] for k in ("name","repo","ref","path","blob")}
    try:
        data=get("https://raw.githubusercontent.com/"+x["repo"]+"/"+x["ref"]+"/"+x["path"])
        y["observed_blob"]=gitblob(data)
        y["match"]=y["observed_blob"]==x["blob"]
        if y["match"]: (out/("src-"+x["name"]+".txt")).write_bytes(data)
    except Exception as e: y["error"]=type(e).__name__+": "+str(e)[:200]
    return y
with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
    sources=list(pool.map(notice,ledger["notices"]))
result={"source_notices":sources,"model":{},"ort_notices":[],"admission":"HOLD"}
if ort.is_file() and sha(ort.read_bytes())==ledger["onnxruntime"]["sha256"]:
    with zipfile.ZipFile(ort) as z:
        count=0
        for n in z.namelist():
            if n.endswith("/") or not re.search(r"license|notice|copyright|copying",Path(n).name,re.I): continue
            info=z.getinfo(n)
            if info.file_size>524288 or count>=20: continue
            b=z.read(n);count+=1
            name="ort-"+str(count)+".txt"
            (out/name).write_bytes(b)
            result["ort_notices"].append({"path":n,"saved":name,"sha256":sha(b),"bytes":len(b)})
base="https://huggingface.co"
modelrepo="csukuangfj2/sherpa-onnx-supertonic-3-tts-int8-2026-05-11"
revision=ledger["model"]["converted_revision"]
expected=receipt["packages"]["model"]["files"]
try:
    tree=json.loads(get(base+"/api/models/"+modelrepo+"/tree/"+revision+"?recursive=true&expand=true",1048576))
    by={Path(x["path"]).name:x for x in tree if x.get("type")=="file" and "path" in x}
    for name,want in expected.items():
        row={"expected":want}
        try:
            x=by[name]; row["path"]=x["path"]; row["bytes"]=x.get("size")
            if x.get("lfs",{}).get("oid"):
                row["sha256"]=x["lfs"]["oid"];row["kind"]="LFS metadata"
            elif x.get("size",999999999)<=2097152:
                data=get(base+"/"+modelrepo+"/resolve/"+revision+"/"+urllib.parse.quote(x["path"],safe="/"),2097152)
                row["sha256"]=sha(data);row["kind"]="downloaded bytes"
            row["match"]=row.get("sha256")==want
        except Exception as e: row["error"]=type(e).__name__+": "+str(e)[:200]
        result["model"][name]=row
except Exception as e: result["model_error"]=type(e).__name__+": "+str(e)[:200]
try:
    info=json.loads(get(base+"/api/models/Supertone/supertonic-3",1048576))
    rev=info["sha"]
    data=get(base+"/Supertone/supertonic-3/resolve/"+rev+"/LICENSE")
    (out/"supertonic-upstream-LICENSE.txt").write_bytes(data)
    result["model_license"]={"revision":rev,"sha256":sha(data),"bytes":len(data),"contains_openrail":"openrail" in data.decode("utf-8","replace").lower()}
except Exception as e: result["model_license_error"]=type(e).__name__+": "+str(e)[:200]
(out/"provenance.json").write_text(json.dumps(result,indent=2,sort_keys=True))
print("A5_SOURCE_NOTICE_MATCHES",sum(bool(x.get("match")) for x in sources),"/",len(sources))
print("A5_MODEL_PROVENANCE_MATCHES",sum(bool(x.get("match")) for x in result["model"].values()),"/",len(expected))
print("A5_ORT_NOTICE_COUNT",len(result["ort_notices"]))
print("A5_MODEL_LICENSE",result.get("model_license",result.get("model_license_error","NOT_RUN")))
