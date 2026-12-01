# RO-VOICE-LAB-001 — CPU Offline-Only

Status: MASTER-023, hosted preflight prepared; no build or inference performed. Branch dedicated to voice R&D, separate from the stable ANRE app.

## Objective
Standalone modular CPU-first offline TTS, ultimately Romanian. The first demonstration is English fixed-voice Pocket TTS 6.9M only; it is not Romanian qualification.

## Fixed source and evidence
- Pocket TTS: https://github.com/kyutai-labs/pocket-tts/tree/a922b912dfa366975294afb568d815b305acde5d
- ptts dependency: https://github.com/gabrieldemarmiesse/xn-ptts/tree/7efa26973f81bba42cf2ace8da2c1eb9b605d54d
- Original lock SHA256: 3f2c5396eaaad4c64258ae724e012fdaa0c7b3e71165bcf0ef2c6b0641d18d27
- Candidate lock SHA256: fe0866ead8575f348cf8f26099a02127c68a54ec3c74936c38fdbe7a818df27a (projected, not Cargo-resolved).
- Remove direct axum, hf-hub, reqwest, tokio, tokio-stream, tower-http dependencies. Projected graph: 460 -> 235 nodes (233 registry, one git, one root); retain model, tokenizer, voice and existing isolated launcher.
- MASTER-023 checkpoint SHA256: 65334cc73df7b14ef38a5a19c92ee39efcffa3c8f0201592947eaab8e8aa7d31
- RO-VOICE-LAB-001_P1_HOSTED_PREFLIGHT_023.zip SHA256: ab3ea162192c172b2a2e9fe914a18e033d1b717bea03abdc9df7deea0acb45fc
- Full checkpoint and source package remain in the conversation artifacts; hashes are references, not claims that those bytes are hosted in this repository.

## Next milestone
One Windows GitHub-hosted preflight: verify pinned source, cache checksums, resolved target feature graph, advisories/licenses/toolchain and build isolation. Conditional compile only after all technical gates; no inference. Workflow dispatch capability is still unavailable in the current connector. No automatic triggers, merge, release or change to the stable APK. The old upstream executable remains on SECURITY HOLD. Do not copy private host reports or binaries to this public branch. No repeated static audits unless new evidence changes scope.
