#!/usr/bin/env python3
"""Read-only admission inspection. Never extracts or executes native code."""
import hashlib
import json
from pathlib import Path, PurePosixPath
import sys
import tarfile
import zipfile

HERE = Path(__file__).resolve().parent
LIMIT = 1024 * 1024 * 1024
MAX_MEMBERS = 4096

def require(ok, message):
    if not ok:
        raise ValueError(message)

def sha256(path):
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()

def verify_identity(path, spec):
    require(path.is_file() and not path.is_symlink(), "missing or linked input")
    require(path.stat().st_size == spec["bytes"], "size mismatch")
    require(sha256(path) == spec["sha256"], "SHA-256 mismatch")

def safe_name(name):
    p = PurePosixPath(name)
    return bool(name) and not p.is_absolute() and ".." not in p.parts and "\\" not in name and ":" not in name

def model_inventory(path, required):
    found, seen, total, count = {}, set(), 0, 0
    with tarfile.open(path, "r:bz2") as z:
        for m in z:
            count += 1
            require(count <= MAX_MEMBERS, "too many model members")
            require(safe_name(m.name) and m.name not in seen, "unsafe/duplicate tar path")
            seen.add(m.name)
            require(m.isdir() or m.isfile(), "unsupported tar member")
            if m.isdir():
                continue
            total += m.size
            require(0 <= total <= LIMIT, "expanded model too large")
            basename = PurePosixPath(m.name).name
            if basename in required:
                require(basename not in found and m.size > 0, "missing/ambiguous model file")
                f = z.extractfile(m)
                require(f is not None, "unreadable model file")
                h = hashlib.sha256()
                with f:
                    for data in iter(lambda: f.read(1024 * 1024), b""):
                        h.update(data)
                found[basename] = {"path": m.name, "bytes": m.size, "sha256": h.hexdigest()}
    require(set(found) == set(required), "incomplete model")
    require(len({str(PurePosixPath(x["path"]).parent) for x in found.values()}) == 1, "model paths split")
    return {"files": found, "expanded_bytes": total}

def aar_inventory(path):
    with zipfile.ZipFile(path) as z:
        members = z.infolist()
        require(len(members) <= MAX_MEMBERS, "too many AAR entries")
        names = [m.filename for m in members]
        require(len(names) == len(set(names)) and all(safe_name(n) for n in names), "unsafe/duplicate AAR entry")
        require(all(((m.external_attr >> 16) & 0o170000) != 0o120000 for m in members), "AAR symlink")
        require(sum(m.file_size for m in members) <= LIMIT, "expanded AAR too large")
        require({"classes.jar", "AndroidManifest.xml"} <= set(names), "incomplete AAR")
        require(z.testzip() is None, "AAR CRC error")
        abi = sorted({n.split("/")[1] for n in names if n.startswith("jni/") and n.endswith(".so") and len(n.split("/")) == 3})
        require(bool(abi), "no JNI libraries")
        return {"abis_observed": abi, "jni_entries": [n for n in names if n.startswith("jni/") and n.endswith(".so")]}

def inspect(directory):
    lock = json.loads((HERE / "packages.json").read_text(encoding="utf-8"))
    runtime, model = lock["runtime"], lock["model"]
    a, m = directory / runtime["file"], directory / model["file"]
    verify_identity(a, runtime)
    verify_identity(m, model)
    return {"status": "DATA_ONLY_PASS", "aar": aar_inventory(a),
            "model": model_inventory(m, model["required"]),
            "license_and_native_admission": "HOLD",
            "physical_audio": "NOT_RUN"}

if __name__ == "__main__":
    try:
        require(len(sys.argv) == 2, "usage: python verify_packages.py DIRECTORY")
        print(json.dumps(inspect(Path(sys.argv[1])), indent=2))
    except (ValueError, OSError, tarfile.TarError, zipfile.BadZipFile) as e:
        print(json.dumps({"status": "HOLD", "reason": str(e)}))
        sys.exit(1)
