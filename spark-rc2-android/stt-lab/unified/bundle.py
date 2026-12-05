#!/usr/bin/env python3
"""Deterministic browser bundle from reviewed CommonJS source; no downloads."""
import sys
from pathlib import Path
here=Path(__file__).resolve().parent
modules=[("HFCore",here/"handsfree_session.cjs"),("STTPolicy",here.parent/"stt_policy.cjs"),("UnifiedHelpers",here/"unified_helpers.cjs")]
parts=["(function(){\n'use strict';\n"]
for name,path in modules:
    text=path.read_text(encoding="utf-8")
    parts.append("const "+name+"=(function(){const module={exports:{}};\n"+text+"\nreturn module.exports;})();\n")
parts.append((here/"voice_host.js").read_text(encoding="utf-8"))
parts.append("\n})();\n")
data="".join(parts).encode("utf-8")
assert len(data)<=131072
Path(sys.argv[1]).write_bytes(data)
