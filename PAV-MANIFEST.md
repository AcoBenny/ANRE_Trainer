# Permanent Artifact Vault (PAV)

Policy: GitHub only. Preserve selected irreplaceable artifacts and evidence on this dedicated archive branch. No external storage, no new services, no automatic release, no changes to main/dev/research. Deduplicate by SHA-256; verify uploaded bytes before marking ARCHIVED. No Actions or paid work without existing authorization. Preserve security holds. GitHub artifacts expire; this manifest is not a binary backup.

## Initial recovery (2026-12-02)

- Filename: `ANRE-voice-025-preflight.zip`
- Source workflow: https://github.com/AcoBenny/ANRE_Trainer/actions/runs/46707860723
- Artifact ID: 15519851567
- Source commit: `1bb759798154c6897929d1e96341b4cebf29b602`
- Size: 69319 bytes
- SHA-256: `08875cd3d1ad021bf60f4b2099011453a80f1f846dff8790af04a48970a6c1aa`
- Original expiration: 2026-12-02T17:51:15Z
- Recovery status: DOWNLOADED; local SHA-256 matches GitHub. **GitHub binary upload pending; not yet archived.**
- Security: Preflight evidence only; not a runtime admission.

## Admission rule

Store exact ZIP bytes on this branch, retain original source identifiers and digest, verify readback, then mark ARCHIVED. For oversized files use an explicitly approved private release or other GitHub-native mechanism. Do not merge this branch into development or deploy its contents. Keep only necessary artifacts. Before expiration check the PAV manifest and preserve missing critical evidence.
