#!/usr/bin/env python3
"""Data-only package inventory; no native loading, execution or extraction."""
import hashlib
import io
import json
from pathlib import Path, PurePosixPath
import struct
import sys
import tarfile
import zipfile
import verify_packages as v

def digest(data):
    return hashlib.sha256(data).hexdigest()

def elf_loads(data):
    v.require(len(data) >= 64 and data[:4] == b"\x7fELF", "not ELF")
    cls, endian = data[4], data[5]
    v.require(cls in (1, 2) and endian in (1, 2), "bad ELF encoding")
    e = "<" if endian == 1 else ">"
    machine = struct.unpack_from(e+"H", data, 18)[0]
    if cls == 2:
        off = struct.unpack_from(e+"Q", data, 32)[0]
        size, count = struct.unpack_from(e+"HH", data, 54)
        minimum, fmt = 56, e+"IIQQQQQQ"
    else:
        off = struct.unpack_from(e+"I", data, 28)[0]
        size, count = struct.unpack_from(e+"HH", data, 42)
        minimum, fmt = 32, e+"IIIIIIII"
    v.require(0 < count <= 1024 and size >= minimum and off+size*count <= len(data), "bad program table")
    loads = []
    for i in range(count):
        fields = struct.unpack_from(fmt, data, off+size*i)
        if fields[0] != 1:
            continue
        if cls == 2:
            _, flags, fileoff, addr, phys, filesz, memsz, align = fields
        else:
            _, fileoff, addr, phys, filesz, memsz, flags, align = fields
        v.require(fileoff+filesz <= len(data) and filesz <= memsz, "invalid LOAD")
        loads.append({"alignment":align, "congruent_16k":(fileoff-addr)%16384==0})
    v.require(bool(loads), "ELF has no LOAD")
    return {"machine":machine, "class":cls, "load_segments":loads, "aligned_16k":all(x["alignment"] >= 16384 and x["congruent_16k"] for x in loads)}

def notice_name(name):
    p = PurePosixPath(name).name.lower()
    return any(s in p for s in ("license", "licence", "notice", "copying", "copyright"))

def inventory(directory):
    lock = json.loads((v.HERE/"packages.json").read_text())
    report = v.inspect(directory)
    runtime = directory/lock["runtime"]["file"]
    model = directory/lock["model"]["file"]
    report["input_identity"] = {key:{"bytes":spec["bytes"],"sha256":v.sha256(directory/spec["file"])} for key,spec in (("runtime",lock["runtime"]),("model",lock["model"]))}
    with zipfile.ZipFile(runtime) as z:
        report["elf"] = {n:elf_loads(z.read(n)) for n in report["aar"]["jni_entries"]}
        report["aar_notices"] = [{"path":n,"sha256":digest(z.read(n)),"bytes":z.getinfo(n).file_size} for n in z.namelist() if notice_name(n) and not n.endswith("/") and z.getinfo(n).file_size <= 262144]
        with zipfile.ZipFile(io.BytesIO(z.read("classes.jar"))) as jar:
            required = ["OfflineTts","OfflineTtsConfig","OfflineTtsModelConfig","OfflineTtsSupertonicModelConfig","GenerationConfig","GeneratedAudio"]
            names = set(jar.namelist())
            report["class_inventory"] = {n:("com/k2fsa/sherpa/onnx/"+n+".class") in names for n in required}
            report["jar_notices"] = [{"path":n,"sha256":digest(jar.read(n)),"bytes":jar.getinfo(n).file_size} for n in names if notice_name(n) and not n.endswith("/") and jar.getinfo(n).file_size <= 262144]
    with tarfile.open(model,"r:bz2") as z:
        report["model_notices"] = []
        for m in z:
            if m.isfile() and notice_name(m.name) and m.size <= 262144:
                with z.extractfile(m) as f:
                    data=f.read()
                report["model_notices"].append({"path":m.name,"sha256":digest(data),"bytes":len(data),"text":data.decode("utf-8","replace")[:24000]})
    report["abi_16k_static"] = {abi:all(e["aligned_16k"] for n,e in report["elf"].items() if n.startswith("jni/"+abi+"/")) for abi in report["aar"]["abis_observed"]}
    report["class_inventory_complete"] = all(report["class_inventory"].values())
    report["license_and_native_admission"] = "HOLD"
    return report

if __name__ == "__main__":
    print(json.dumps(inventory(Path(sys.argv[1])),indent=2,sort_keys=True))
