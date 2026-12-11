# A1 licensing disposition (source-only, not legal approval)

Decision: original model weights and derivatives remain OpenRAIL-M. Do not treat
the MIT notice inside the quantized tarball as a grant overriding the model terms.
Upstream license: https://huggingface.co/Supertone/supertonic-3/blob/main/LICENSE
Upstream model card: https://huggingface.co/Supertone/supertonic-3/blob/main/README.md
Downstream conversion commit cca5a0e6c96e1d2c720986bf7e75fcc81dee3ae4:
https://huggingface.co/csukuangfj2/sherpa-onnx-supertonic-3-tts-int8-2026-05-11/commit/cca5a0e6c96e1d2c720986bf7e75fcc81dee3ae4

OpenRAIL-M sections 2-5 allow use/evaluation and conditional redistribution;
carry original license, enforceable use restrictions, notices and modification
attribution. Attachment A includes disclosure of machine-generated content.
ANRE should label generated speech and preserve exact official source text.
The upstream code/materials and derivative model weights must not be conflated.

Distribution choice: keep model outside the default APK; future explicit local
import of a separately acquired, hash-verified model is preferable for the
first lab test. This is not a waiver of license obligations. Before enabling
the feature, present original license and applicable restrictions to the user.
No bundled model, AAR or unreviewed download/install path in this source lot.

Remaining gates: confirm conversion provenance of exact archive in packages.json;
prepare complete runtime and transitive notices from version-pinned build
sources and exact binary linkage/contents (AAR had no matching notice files).
Review full license and attribution chain, including voice style assets;
obtain independent review if required. Do not distribute neural APK until
license/runtime admission is documented. Data evidence from A1 remains valid.

## A4 provenance delta
Version-pinned Sherpa source at 38016c6e0622e90bf417c35e8b47e0eb805af417 explicitly pins ONNX Runtime Android 1.28.2 (ZIP SHA256 01518867f78241138b6aa25925802e843a4fa9085af8d303d49e35bbb52aff4d) in cmake/onnxruntime-android-aarch64.cmake and cmake/onnxruntime-android-arm.cmake. This is build-source evidence, not proof of actual AAR binary dependency closure. Remaining notices and actual DT_NEEDED closure require review; no redistribution admission. Compile-only use of exact AAR in ephemeral scratch environment may be evaluated separately, with admission false and no executable artifact delivered.

## A5 delta: separate completed and open obligations
Model file identity PASS: all seven A1 hashes matched converted revision cca5a0e6c96e1d2c720986bf7e75fcc81dee3ae4 (six LFS metadata plus downloaded tts.json). Upstream license actual bytes retrieved at 3cadd1ee6394adea1bd021217a0e650ede09a323; SHA256 0d944a9110fed9a9602d60e0423a272903e7bd21ab060490774efc77c2275e9f, title BigScience Open RAIL-M License. Collector false substring is spacing, not missing license. Source notice identity 16/16 PASS. Actual ORT Android ZIP hash and four corresponding .so identities PASS; DT_NEEDED static closure PASS, no matched ORT notice files. Binary redistribution still HOLD: obtain actual ORT and relevant static/transitive notices (including Kotlin runtime classpath and NDK attribution as applicable), complete model license review/acceptance. No model or executable distributed. A5_RECEIPT.json records exact evidence; do not repeat resolved identity checks without a changed input.

## A5B remaining exact binary obligations
The verified report already provides 16 source notice texts and authoritative original model license; preserve these with prepare_notice_bundle.py instead of re-fetching. ORT 1.28.2 archive lacks matching notices. Vendor tag source at 5cc3d2e84d9eade2562cf29a93fa3a520a75ca57 describes Microsoft tag checkout, build with API27, SONAME patch and Maven fallback, but no exact release build receipt; do not claim exact dependency/notice closure. Official v1.28.3 release notes identify memory-safety fixes; vendor replacement release lookup returned 404. Evaluate actual patched artifact and obligations separately; no substitution. Owner must review full Open RAIL-M license before activation. HOLD persists for runtime activation and distribution.

## A5B R3 actual patched runtime delta
See ../stt-lab/neural-unified/v111_r3_receipt.json and a5b_notice_sources.json. Exact ORT 1.28.3 and Sherpa 2.0.4 rebuilt in R2/R3; all four native hashes match, static APK packaging passed. ORT License and ThirdPartyNotices were copied from pinned source in runner and hashed. The old 1.28.2 binary substitution issue is resolved for the observed builds, not for unbuilt future binaries. The R3 Sherpa dependency versions differ from A5; do not reuse old notice coverage blindly. Source notice identities have been recovered, but exact packaged license coverage remains HOLD. No native device execution or distribution. Model owner acceptance remains required.
