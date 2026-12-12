#!/usr/bin/env python3
"""Optional owner-operated USB migration. Copy ONLY pinned model files from v115 to v116 cache.
No root, uninstall, network, private key, license consent or progress database copying."""
import argparse, hashlib, json, pathlib, re, subprocess, tempfile, uuid
OLD="ro.spark.memory.rc3.voiceneural.sapphire"
NEW="ro.spark.memory.rc3.voiceneural.sapphire.recovery"
CATALOG={"schema":1,"total_bytes":511826148,"source_provenance":"Pinned HF tree metadata and existing ModelStore SHA256 identities (A5 model identity and v110 tokenizer), no new weight bytes downloaded","packs":[{"id":"supertonic","revision":"cca5a0e6c96e1d2c720986bf7e75fcc81dee3ae4","repository":"csukuangfj2/sherpa-onnx-supertonic-3-tts-int8-2026-05-11","directory":"neural-models","files":[{"name":"duration_predictor.int8.onnx","bytes":3700147,"sha256":"c3eb91414d5ff8a7a239b7fe9e34e7e2bf8a8140d8375ffb14718b1c639325db"},{"name":"text_encoder.int8.onnx","bytes":36416150,"sha256":"c7befd5ea8c3119769e8a6c1486c4edc6a3bc8365c67621c881bbb774b9902ff"},{"name":"tts.json","bytes":8253,"sha256":"42078d3aef1cd43ab43021f3c54f47d2d75ceb4e75f627f118890128b06a0d09"},{"name":"unicode_indexer.bin","bytes":262144,"sha256":"8402ca48e5189a8950138580b0fff64db6f072f24ac07cd54ba8b2fbb9883b30"},{"name":"vector_estimator.int8.onnx","bytes":78400833,"sha256":"20cd86fa5c6effedfda0e7cffe5b0569ca401c440a0c3a1d72bf39286c0db3fd"},{"name":"vocoder.int8.onnx","bytes":25991073,"sha256":"e923d60f53f95eb1ce235f1dc33ec56d9c057823c96fa6f8acf98f32b0da6152"},{"name":"voice.bin","bytes":517168,"sha256":"67d5209b0ee8ce6c74105ffbe12fe6a7628aea3b4ba2fcb308a4a67938a93ce8"}],"bytes":145295768},{"id":"parakeet","revision":"5053f9f20c0d91ea98c6af4522db7c62830df776","repository":"litert-community/parakeet-redux","directory":"parakeet-models","files":[{"name":"parakeet_redux_encoder_10s_i4.tflite","bytes":345895584,"sha256":"39717b883a0b3bb55b2316dac828306521b3a4337bf6ddcf264b334ca46fe3a8"},{"name":"parakeet_redux_mel_10s.tflite","bytes":1608068,"sha256":"89cdd51d80f1fb829584b6d8d24e188a8f0c880b1aefae070245b71dc8977ccd"},{"name":"parakeet_redux_decoder_i8.tflite","bytes":17866768,"sha256":"4af0dbd6d29420b59263f14f224ba249cb53b6fb81c0a56d6cd339e819c8b212"},{"name":"tokenizer.json","bytes":1159960,"sha256":"bd321b096832a3f270bd3b2a88823957920f1a5c5ada71114a26ea729d0cbe91"}],"bytes":366530380}]}
REVISIONS={"supertonic":"supertonic-3-int8-20260511","parakeet":"parakeet-redux-5053f9f2-cpu10"}
def digest(path):
    h=hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda:f.read(1024*1024),b""):h.update(chunk)
    return h.hexdigest()
def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--adb",default="adb")
    parser.add_argument("--serial",required=True,help="Exact USB device serial from adb devices")
    parser.add_argument("--apply",action="store_true",help="Explicitly authorize copying models to v116")
    args=parser.parse_args()
    adb=[args.adb,"-s",args.serial]
    def command(*parts,check=True,**kw):
        return subprocess.run(adb+list(parts),check=check,**kw)
    def remote(pkg,script,check=True,**kw):
        return command("shell","-T","run-as "+pkg+" sh -c '"+script+"'",check=check,**kw)
    def valid_remote(pkg,name,expected):
        result=remote(pkg,"sha256sum "+name,check=False,capture_output=True,text=True)
        return result.returncode==0 and result.stdout.split()[:1]==[expected]
    for pkg,version in [(OLD,115),(NEW,116)]:
        result=command("shell","dumpsys","package",pkg,capture_output=True,text=True)
        if not re.search(r"versionCode="+str(version)+r"\b",result.stdout):raise SystemExit("Package/version mismatch: "+pkg)
        remote(pkg,"id",capture_output=True)
    if not args.apply:
        print("Preflight PASS. No files copied. Export progress in v115 before applying.")
        return
    # Stop both only with explicit --apply, never uninstall or clear.
    for pkg in (OLD,NEW):command("shell","am","force-stop",pkg)
    copied=0;skipped=0;missing=0
    with tempfile.TemporaryDirectory(prefix="spark-model-transfer-") as tmp:
        local=pathlib.Path(tmp)/"model.bin"
        for pack in CATALOG["packs"]:
            source="files/"+pack["directory"]+"/"+REVISIONS[pack["id"]]
            cache="files/smart-model-cache/"+pack["id"]+"-"+pack["revision"]
            remote(NEW,"mkdir -p "+cache)
            for item in pack["files"]:
                name=item["name"];expected=item["sha256"]
                assert re.fullmatch(r"[A-Za-z0-9._-]+",name) and name not in (".","..")
                dest=cache+"/"+name+".ok";installed=source+"/"+name
                if valid_remote(NEW,installed,expected) or valid_remote(NEW,dest,expected):
                    skipped+=1;continue
                with local.open("wb") as stream:
                    result=command("exec-out","run-as",OLD,"cat",source+"/"+name,check=False,stdout=stream)
                if result.returncode!=0 or local.stat().st_size!=item["bytes"] or digest(local)!=expected:
                    print("Missing or invalid in v115:",name);missing+=1;local.unlink();continue
                stage=cache+"/.usb-"+uuid.uuid4().hex
                try:
                    with local.open("rb") as stream:remote(NEW,"cat > "+stage,stdin=stream)
                    if not valid_remote(NEW,stage,expected):raise RuntimeError("Transferred hash mismatch: "+name)
                    remote(NEW,"mv -f "+stage+" "+dest)
                    copied+=1;print("Verified:",name)
                finally:
                    remote(NEW,"rm -f "+stage,check=False);local.unlink(missing_ok=True)
    print("Copied:",copied,"already present:",skipped,"missing:",missing)
    print("Open v116, accept original model license and Configurează vocea. Verified local cache is reused. Import your exported progress in Settings. Keep v115 until confirmed.")
if __name__=="__main__":main()
