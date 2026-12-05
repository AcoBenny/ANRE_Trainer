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
