#!/usr/bin/env python3
"""Data-only publisher archive verifier. Never installs/extracts or executes Rust."""
import argparse
import hashlib
import json
import re
import subprocess
import tarfile
import tempfile
from pathlib import Path, PurePosixPath

VERSION = '1.100.0'
TARGET = 'x86_64-pc-windows-msvc'
TOP = f'rust-{VERSION}-{TARGET}'
COMPONENTS = {'cargo', 'rustc', f'rust-std-{TARGET}'}
OBSERVED = {
    'cargo/bin/cargo.exe': 'f381bae27c59588eacf69208e115b2c001a2998afed83a2e9084ea93620737b1',
    'rustc/bin/rustc.exe': 'd4f8a0283de2dba0dc458cd13c333337d2b76c3649eb39e91c4acce618e661a1',
}


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def digest(path):
    with Path(path).open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()


def verify_status(status, fingerprint):
    lines = [x.split()[1:] for x in status.splitlines() if x.startswith('[GNUPG:] ')]
    denied = {'BADSIG', 'ERRSIG', 'NO_PUBKEY', 'EXPSIG', 'EXPKEYSIG', 'REVKEYSIG',
              'KEYEXPIRED', 'SIGEXPIRED', 'KEYREVOKED', 'FAILURE', 'NODATA', 'ERROR'}
    require(not any(x and x[0] in denied for x in lines), 'signature rejected')
    valid = [x for x in lines if x and x[0] == 'VALIDSIG']
    require(len(valid) == 1 and len(valid[0]) >= 10, 'exactly one valid signature required')
    v = valid[0]
    require((v[10] if len(v) > 10 else v[1]).upper() == fingerprint.upper(), 'wrong primary signer')
    require(v[8] in {'8', '9', '10'}, 'signature digest weaker than SHA-256 or unknown')
    return {'signing_fingerprint': v[1], 'primary_fingerprint': fingerprint.upper(), 'hash_algorithm': v[8]}


def verify_signature(archive, signature, keyring, expected_keyring_sha256, fingerprint, gpgv):
    require(re.fullmatch(r'[A-Fa-f0-9]{40}|[A-Fa-f0-9]{64}', fingerprint) is not None, 'full approved fingerprint required')
    require(re.fullmatch(r'[a-f0-9]{64}', expected_keyring_sha256) is not None, 'approved keyring SHA256 required')
    require(digest(keyring) == expected_keyring_sha256, 'keyring digest mismatch')
    require(Path(gpgv).is_absolute() and Path(gpgv).is_file(), 'pretrusted absolute gpgv path required')
    with tempfile.TemporaryDirectory() as home:
        result = subprocess.run([gpgv, '--homedir', home, '--keyring', str(Path(keyring).resolve()),
                                 '--status-fd', '1', str(Path(signature).resolve()), str(Path(archive).resolve())],
                                capture_output=True, text=True, timeout=180, check=False)
    require(result.returncode == 0, 'gpgv nonzero return')
    return verify_status(result.stdout, fingerprint)


def inspect_archive(archive):
    rows = {}
    seen = set()
    total = 0
    with tarfile.open(archive, 'r|xz') as tar:
        for member in tar:
            name = member.name.rstrip('/')
            parts = name.split('/')
            require(parts[0] == TOP and not PurePosixPath(name).is_absolute() and '\\' not in name
                    and all(p not in ('', '.', '..') and ':' not in p for p in parts), 'unsafe archive path')
            total += member.size
            require(total <= 8 * 1024**3, 'unpacked archive bound exceeded')
            if len(parts) < 3 or parts[1] not in COMPONENTS:
                continue
            key = '/'.join(parts[1:])
            require(key.casefold() not in seen, 'duplicate selected archive entry')
            seen.add(key.casefold())
            if member.isdir():
                continue
            require(member.isfile(), 'nonregular selected archive entry')
            with tar.extractfile(member) as f:
                rows[key] = {'sha256': hashlib.file_digest(f, 'sha256').hexdigest(), 'bytes': member.size}
    require(all(any(k.startswith(c + '/') for k in rows) for c in COMPONENTS), 'missing compiler component')
    require(set(OBSERVED) <= set(rows), 'missing native executable')
    return {'selected_files': rows, 'total_unpacked_bytes': total,
            'observed_matches': {p: rows[p]['sha256'] == h for p, h in OBSERVED.items()}}


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--archive', type=Path, required=True)
    p.add_argument('--signature', type=Path, required=True)
    p.add_argument('--keyring', type=Path, required=True)
    p.add_argument('--approved-keyring-sha256', required=True)
    p.add_argument('--approved-primary-fingerprint', required=True)
    p.add_argument('--trusted-gpgv', required=True)
    p.add_argument('--report', type=Path, required=True)
    a = p.parse_args()
    require(a.archive.name == TOP + '.tar.xz' and a.signature.name == a.archive.name + '.asc', 'wrong release name')
    require(a.archive.stat().st_size <= 2 * 1024**3, 'archive size bound exceeded')
    before = digest(a.archive)
    sig = verify_signature(a.archive, a.signature, a.keyring, a.approved_keyring_sha256,
                           a.approved_primary_fingerprint, a.trusted_gpgv)
    result = inspect_archive(a.archive)
    require(digest(a.archive) == before, 'archive changed during verification')
    report = {'status': 'SIGNED_ARCHIVE_CHECKED_ONLY', 'version': VERSION, 'target': TARGET,
              'archive_sha256': before, 'signature_sha256': digest(a.signature),
              'keyring_sha256': a.approved_keyring_sha256, 'signature': sig, **result,
              'independent_key_approval_required': True, 'installed_toolchain_admitted': False,
              'msvc_admitted': False, 'build': False, 'inference': False}
    with a.report.open('x', encoding='utf-8') as f:
        json.dump(report, f, indent=2)
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
