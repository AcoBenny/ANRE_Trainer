#!/usr/bin/env python3
"""One-time USB export of verified v116/v117/v118/v119 voice models to Documents/SPARK/Models.
No root, uninstall, network, private key, license consent or progress database copying."""
import argparse, hashlib, json, pathlib, re, subprocess, tempfile, uuid
OLD_PACKAGES={116:"ro.spark.memory.rc3.voiceneural.sapphire.recovery",117:"ro.spark.memory.rc3.voiceneural.sapphire.v117",118:"ro.spark.memory.rc3.voiceneural.sapphire.v118",119:"ro.spark.memory.rc3.voiceneural.sapphire.v119"}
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
    parser.add_argument("--apply",action="store_true",help="Copy verified models to shared Documents/SPARK/Models")
    args=parser.parse_args()
    adb=[args.adb,"-s",args.serial]
    def command(*parts,check=True,**kw):
        return subprocess.run(adb+list(parts),check=check,**kw)
    available=[]
    for version,pkg in sorted(OLD_PACKAGES.items(),reverse=True):
        result=command("shell","dumpsys","package",pkg,capture_output=True,text=True,check=False)
        if result.returncode==0 and re.search(r"versionCode="+str(version)+r"\b",result.stdout):
            check=command("shell","run-as",pkg,"id",capture_output=True,check=False)
            if check.returncode==0:available.append(pkg)
    if not available:raise SystemExit("No readable v116/v117/v118/v119 debug installation. Do not uninstall old SPARK apps.")
    print("Readable source packages:",", ".join(available))
    if not args.apply:
        print("Preflight only. No files copied. Export progress separately from the app. Run again with --apply to seed the library.")
        return
    folder="/sdcard/Documents/SPARK/Models"
    command("shell","mkdir","-p",folder)
    def valid_remote(path,sha):
        r=command("shell","sha256sum",path,capture_output=True,text=True,check=False)
        return r.returncode==0 and r.stdout.split()[:1]==[sha]
    counts={"copied":0,"already_present":0,"missing":0}
    with tempfile.TemporaryDirectory(prefix="spark-library-") as tmp:
        local=pathlib.Path(tmp)/"model.bin"
        for pack in CATALOG["packs"]:
            for item in pack["files"]:
                name=item["name"]; sha=item["sha256"]
                assert re.fullmatch(r"[A-Za-z0-9._-]+",name) and name not in (".","..")
                dest=folder+"/"+pack["id"]+"-"+sha+"-"+name
                if valid_remote(dest,sha):counts["already_present"]+=1;continue
                paths=["files/"+pack["directory"]+"/"+REVISIONS[pack["id"]]+"/"+name,
                       "files/smart-model-cache/"+pack["id"]+"-"+pack["revision"]+"/"+name+".ok"]
                found=False
                for pkg in available:
                    for source in paths:
                        with local.open("wb") as stream:
                            r=command("exec-out","run-as",pkg,"cat",source,check=False,stdout=stream,stderr=subprocess.DEVNULL)
                        if r.returncode==0 and local.stat().st_size==item["bytes"] and digest(local)==sha:
                            found=True;break
                    if found:break
                if not found:counts["missing"]+=1;print("Missing or invalid:",name);continue
                stage=folder+"/.usb-"+uuid.uuid4().hex
                try:
                    command("push",str(local),stage)
                    if not valid_remote(stage,sha):raise RuntimeError("Transfer hash mismatch: "+name)
                    if not valid_remote(dest,sha):command("shell","mv","-f",stage,dest)
                    if not valid_remote(dest,sha):raise RuntimeError("Published hash mismatch: "+name)
                    counts["copied"]+=1;print("Verified:",name)
                finally:command("shell","rm","-f",stage,check=False)
    print(json.dumps(counts))
    print("In v120: Configurează vocea > Conectează folderul Documents/SPARK, then Sincronizează biblioteca offline. Keep old apps and import exported progress separately.")
    if counts["missing"]:raise SystemExit(2)
if __name__=="__main__":main()
