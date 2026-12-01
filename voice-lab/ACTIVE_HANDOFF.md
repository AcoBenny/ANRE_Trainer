# RO-VOICE-LAB-001 — MASTER-024

Branch: dev/voice-lab. Stable main untouched. Public source-only development; no host reports, account data, models, tokenizer bytes, voice embeddings or executables in this repository.

## Materialized source
- runtime/rust: upstream Pocket TTS at a922b912dfa366975294afb568d815b305acde5d, with the four exact MASTER-021 overlays.
- runtime/LICENSE and runtime/ATTRIBUTION.txt: upstream MIT and attribution.
- runtime/pocket-local.yaml: unchanged fixed-voice local configuration. Model/tokenizer/Alba data stay outside this public branch.
- runtime/rust/Cargo.lock: actual candidate bytes, projected 235 nodes (233 registry + ptts git + root); not resolved by Cargo. Original lock in evidence/Cargo.lock.upstream.
- ci/source-manifest.json: pinned Git blob identities and sizes. The previous AppContainer broker and local receipts remain in conversation artifacts; not admitted or executed here.

## Hosted preflight
.github/workflows/anre-voice-preflight.yml: one standard Windows job, 8-minute timeout, no secrets, read-only checkout, no inference, no build until mandatory review. Public-safe evidence only. No routine push trigger: the path filter is an intentionally absent activation marker. GitHub workflow_dispatch requires the workflow on the default branch; use the explicit branch-local activation commit instead, without changing main. Activation must add only voice-lab/ci/ACTIVATE_MASTER_024.json, parent reviewed exact commit, exact message ci(voice-lab): activate MASTER-024 preflight once. Do not create the marker before the independently reviewed tool paths/hashes, runner cost and time feasibility are available. No rerun or second marker. Existing authorization: maximum one job, 8 min / USD 0.10, unused. An 8-min timeout is not a hard billing cap. The preflight can fetch locked public dependencies and verify source archives/target resolution only. No compilation command is enabled; independent closure/advisory/license/native toolchain review and OS-level build egress isolation are still required. No runtime execution or old binary admission.

## Next milestone
Obtain independently reviewed preinstalled Windows toolchain paths/hashes (native cargo/rustc, git) and resolve remaining admission gates before spending. Do not repeat R1 or earlier static checks. No change to main, APK, answer bank, merge or release.

## Publication validation
Initial publication commit f31ad8723be3c033720b520349cbaa2d60ff833c generated workflow validation failure [run 46706166194](https://github.com/AcoBenny/ANRE_Trainer/actions/runs/46706166194), completed with zero jobs. Reproduced exact original YAML parser failure (colon-space inside plain job if scalar); corrected to a folded scalar, parsed complete corrected YAML locally and bound corrected blob 3aed8cab3bbe3fd459e0a40caa19fe905b6743d3. No Windows runner or Cargo build ran. No activation marker, no rerun. Authorization remains unused; no native preflight claimed.

## MASTER-025 — one-shot data-only evidence
The previous compiler activation gate cannot be fulfilled from a mutable hosted image version list: actual native executable bytes and independently reviewed hashes are unavailable before provisioning. Preserve the original compiler gate in hosted_preflight.py and ACTIVATION_SCHEMA.md; its trigger is disabled for this attempt. Only the data-only path is eligible for the already authorized single Windows job: observe preinstalled tool digests (not admission), verify materialized sources and download 233 pinned public .crate archives as data with bounded time/bytes, no extraction or toolchain subprocesses, Cargo resolution, build, inference or credentials. The runner is standard windows-2022 in a public repo; standard compute is free per GitHub docs. Only small sanitized reports, retention one day, no archive payloads. Storage charges not independently verified. Activate with exactly one new EVIDENCE_MASTER_025.json, mode DATA_ONLY and reviewed immediate parent; exact commit message ci(voice-lab): activate MASTER-025 data-only evidence once. No second job or rerun under this authorization. Independent tool admission and build isolation remain HOLD. Eight targeted synthetic tests and Python syntax check of the evidence script passed locally (no native execution). Evidence script Git blob fe0b6093cb4d330f6671957acee31f952001837d.
