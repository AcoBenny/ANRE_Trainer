# Neural variant overlay — source candidate, not an APK

The three files under this directory replace exactly the A0 application files
at the corresponding paths only in a future isolated scratch build. They share
A0's bank, scoring, progress and normalized narration. Do not copy into active
app/src or modify A0. Copy NeuralEntry.kt, ModelStore.java, PlaybackGate.java,
NeuralPlaybackWorker.kt and SupertonicProbe.kt into the separate variant's
source set only after applicable admission. Use separate package ID
ro.spark.memory.rc3.voicea3 and no Internet/RECORD_AUDIO permission. Model
files imported via SAF folder picker, kept in internal app files and verified
against the exact seven digests in A1_DATA_RECEIPT.json. Existing stored model
can be re-verified explicitly. Android fallback always requires manual selection.

NEURAL_ADMITTED is intentionally false pending exact runtime/license admission.
Do not flip it on because data-only evidence passed. Before building: obtain
actual AAR at pinned SHA256, verify class methods/signatures and Kotlin ABI,
complete required notices and source provenance; choose compatible Kotlin
Gradle plugin and check native packaging/16 KiB alignment. No new native
artifact or model distributed. Need Android compile, physical lifecycle/STOP,
actual offline audio and A0 regression tests. The 1000-character neural bound
may reject a long segment; no automatic split or replay yet. Model initialization
is cold per segment; warm lifetime/thermal measurement is a later required gate.

## A4 delta
WarmEngine.java is also required in scratch source set. Retain one native engine while foreground and up to 30 seconds idle; unload on background/close, memory headroom check, quarantine linkage failure. Compile-only recipe ../compile_variant.sh stages a separate scratch build and checks pinned AAR, original bank and disabled admission. No APK produced; Kotlin/Android compile remains NOT_RUN.
