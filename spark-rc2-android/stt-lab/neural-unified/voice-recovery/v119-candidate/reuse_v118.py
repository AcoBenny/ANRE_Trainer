#!/usr/bin/env python3
"""Extract exact v118 native inputs and notices; verify protected UI assets."""
import hashlib,sys,zipfile,re
from pathlib import Path

def sha(data):return hashlib.sha256(data).hexdigest()
def main():
    if len(sys.argv)!=3:raise SystemExit("usage: reuse_v118.py V118_APK NEW_DIR")
    apk,out=map(Path,sys.argv[1:])
    assert apk.stat().st_size==38686027 and sha(apk.read_bytes())=="aecb0a48c71aaf676a9c03425f2f68fa38b7df0e352187c10f2985bfe1248139"
    native={"libLiteRt.so":"e5b7e3413a8b428b1a1b669f368cf613058868bc7b63e10d0b9c2e6ba55c97d8","libspark_parakeet.so":"9718c4e369fdaaa448e5dcae12c55aa292d243d8ac7131259c4947e365bb72c9","libonnxruntime.so":"b0e5854593c017f4539cf19f4764bf3f8853ab8c6099d12ab118b3c023d57bb7","libsherpa-onnx-jni.so":"21b8c4ee9d63165f0e2f3727f12b4bb04b4d90c5bc35be697164b8ead6e6d73a"}
    ui={"index.html":"51dd79331226b4785c1337b038d3d30a869b03e1dc73b51dd2c88242e3051e4f","voice_unified.js":"817d7cc6d9eeedf67e201a10956619c2efc07868fc1dacde591d9777cf65e4ce","natural_voice.js":"2a06cf494681cac41bebcad34477d4bb58aef549fd3ff034d2d909014d35dff3","zen.js":"f7621824a17544fd9bceb9d4448d406d3085e8cd0b3d7adc5347effe87c607c4","zen.css":"ca81889a1d74fe160b8058d50913b23cb7c271effbd8f36665717f74fc2fd98e"}
    files={}
    with zipfile.ZipFile(apk) as z:
        names=z.namelist();assert len(names)==len(set(names)) and z.testzip() is None
        assert {n for n in names if n.startswith("lib/") and n.endswith(".so")}=={"lib/arm64-v8a/"+n for n in native}
        for name,digest in native.items():
            data=z.read("lib/arm64-v8a/"+name);assert sha(data)==digest
            rel=("lite/" if name in ("libLiteRt.so","libspark_parakeet.so") else "patched/arm64-v8a/")+name
            files[rel]=data
        prefix="assets/neural-notices/"
        assert z.read(prefix+"SOURCE_COMMIT.txt").decode().strip()=="6e2e4cfd94668d94d0b2b4ba149e99dac50cf684"
        sums=z.read(prefix+"SHA256SUMS.txt");seen=set()
        for row in sums.decode().splitlines():
            digest,name=row.split("  ",1)
            assert name not in seen and re.fullmatch(r"[A-Za-z0-9._-]+",name) and name not in (".","..") and re.fullmatch(r"[a-f0-9]{64}",digest)
            data=z.read(prefix+name);assert sha(data)==digest
            files["notices/"+name]=data;seen.add(name)
        assert len(seen)==42 and {n[len(prefix):] for n in names if n.startswith(prefix) and not n.endswith("/")}==seen|{"SOURCE_COMMIT.txt","SHA256SUMS.txt"}
        files["notices/SHA256SUMS.txt"]=sums
        for name,digest in ui.items():assert sha(z.read("assets/"+name))==digest,name
    out.mkdir()
    for rel,data in files.items():
        p=out/rel;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(data)
    for folder in ("lite","patched"):
        p=out/folder
        (p/"SHA256SUMS.txt").write_text("".join(sha(f.read_bytes())+"  "+f.relative_to(p).as_posix()+"\n" for f in sorted(p.rglob("*.so"))))
    print("REUSE_V118_NATIVE=4/4 PASS; NOTICES=42/42 PASS; UI=5/5 PASS")
if __name__=="__main__":main()
