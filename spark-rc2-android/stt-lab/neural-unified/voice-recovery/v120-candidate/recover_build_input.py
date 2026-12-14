#!/usr/bin/env python3
"""Recover the exact signed v119 APK from the compressed transport, without network."""
import hashlib
import sys
import zipfile
from pathlib import Path

ARCHIVE_SIZE = 14876414
ARCHIVE_SHA = '51288dad6a6774dfaf5d979c0b083e0d518eb2ac098edff1abc067611849bf63'
APK_SIZE = 38702411
APK_SHA = 'e1d7d7739479d53754858a5ac2770be4943658de410aa4e4f9e47f67e6d44dad'
APK_NAME = 'SPARK-v119-voice-setup.apk'


def require(ok, message):
    if not ok:
        raise ValueError(message)


def recover(source, output):
    source, output = Path(source), Path(output)
    require(source.stat().st_size == ARCHIVE_SIZE, 'archive length mismatch')
    archive = source.read_bytes()
    require(hashlib.sha256(archive).hexdigest() == ARCHIVE_SHA, 'archive SHA-256 mismatch')
    import io
    with zipfile.ZipFile(io.BytesIO(archive)) as z:
        require(z.namelist() == [APK_NAME], 'unexpected archive members')
        require(z.getinfo(APK_NAME).file_size == APK_SIZE, 'APK length mismatch')
        data = z.read(APK_NAME)
    require(len(data) == APK_SIZE and hashlib.sha256(data).hexdigest() == APK_SHA, 'APK identity mismatch')
    with output.open('xb') as f:
        f.write(data)
    print('V119_BUILD_INPUT=PASS; APK_SHA256=' + APK_SHA)


if __name__ == '__main__':
    if len(sys.argv) != 3:
        raise SystemExit('usage: recover_build_input.py ARCHIVE.zip NEW_APK')
    recover(sys.argv[1], sys.argv[2])
