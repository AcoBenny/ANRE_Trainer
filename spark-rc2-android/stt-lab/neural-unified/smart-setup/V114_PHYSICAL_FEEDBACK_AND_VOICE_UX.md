# SPARK v114 — physical feedback / voice-first convergence contract

Base: 43840ff21efca3a9e24714e69f72a199f3985d9b. Owner-tested v113, APK delivery receipt v113_delivery_receipt.json. Preserve historical build/static PASS evidence; do not extend it to device UX/runtime success.

## Actual owner observation (2026-12-11)
- Too many buttons, unclear functions, overwhelming.
- Voice starts slowly, prolonged delays between question and answer options.
- Speech does not interrupt narration.
- Owner reports a painful experience. No measured latency, RAM, thermal or accuracy data supplied. Model identity/selected voice at test time not independently observed.

Disposition: UX FAIL by owner report; barge-in absent by design; latency unacceptable by owner report. Setup/download/restore specifics on device not reported, NOT_CONFIRMED. No stable promotion.

## Source-confirmed causes
At exact base:
- smart-setup/natural_voice.js and voice_host.js append overlapping sets of voice controls, import, diagnostic, recognition-engine, confirmation and text controls. MainActivity also exposes native setup and diagnostic controls.
- natural_voice.js plan emits question + each of three answer options separately, 650 ms + 3x450 ms explicit waits (2 seconds including final wait); next synthesis only after preceding playback and wait.
- ../../../../neural-lab/SupertonicProbe.kt uses CPU 2 threads, eight generation steps, maxNumSentences=1. generateWithConfigAndCallback records callback timing but discards audio chunks for playback; full result is returned first. ../NeuralPlaybackWorker.kt creates AudioTrack only after full result and drains it before success.
- ../NeuralPlaybackWorker.kt quiesce() evicts TTS engine before input. ../ParakeetNative.cpp infer() creates Environment and loads/compiles encoder, mel and decoder every utterance. smart-setup/ParakeetEntry.java reparses tokenizer per utterance. These are real code paths; their individual latency contribution on device is NOT_MEASURED.
- ../handsfree_session.cjs and smart-setup/voice_host.js issue listen only after read-done; UnifiedSpeech.prepareInput interlocks playback and input. No concurrent interruption detector. Do not label the current architecture full duplex.

## Proposed consolidated v114 (implementation not yet started)
B1 — Simplify: main study screen only Hands-free, Repetă, STOP, one dynamic status. Confirmation controls appear only for pending candidate; advanced configuration/model repair/diagnostics and engine/voice selection in one Settings surface. Keep existing educational controls, bank bytes, scoring, progress/export, manual touch/text fallback. No duplicate voice controls. One Click One Function. No automatic microphone start without explicit consent.
B2 — Latency: measure cold/warm first audible sample, inter-option gap, RTF, endpoint-to-command latency and peak process PSS/thermal state on target Android. Compare existing Supertonic with shorter streaming-capable segmentation, callback-first audio where supported, bounded lookahead and cache by exact normalized text/voice/speed/model revision, and faster verified Romanian offline fallback. Do not promise word-by-word streaming from a sentence-level engine. Keep model warm only within measured headroom; avoid overlap/OOM; no unbounded pre-generation. Cache tokenizer and native ASR graphs under a single serial lifecycle where memory permits, invalidate on revision/cancel/background/trim; measure reload vs eviction tradeoff. Reduce silence gaps without changing technical meaning or option order. Faster path is selected by measured suitability, not neural branding.
B3 — Barge-in: local lightweight interruption detector while an explicitly armed narration is playing, with pre-roll, echo-cancellation qualification and real-device speaker/earphone tests. Stop/flush playback, preserve immutable question/session identity, then route captured utterance to ASR after safe handoff. No answer submission from playback echo, partial speech or ambiguous detection; retain explicit confirmation. Do not run two full native engines concurrently until memory safety proven. If AEC/echo discrimination cannot be qualified, retain clearly labeled tap-to-interrupt fallback; voice interruption remains HOLD, not silently certified.
B4 — One integrated experimental APK only after source/build checks; physical campaign covers one-screen UX, interruption, fast reading, offline operation, question continuity and memory. No repeated intermediate APKs. CI requires scoped authorization, no paid resources, merge or release.

## Proposed qualification targets (not observed, adjust based on measured hardware)
Warm first audible p95 <= 1 second; inter-option gap p95 <= 300 ms excluding deliberate intelligibility pauses; RTF <= 1 for selected fast route; audible stop p95 <= 300 ms after accepted interruption; endpoint-to-command p95 <= 1.5 s; report cold load separately. Zero self-echo answer commits, stale/duplicate scoring, changed correct answers, lost progress, or OOM in qualification corpus. Compare actual quiet/noisy RO command exactness against prior acceptance thresholds, technical narration semantic fidelity. No claim these targets are met until measured on device. Maintain safe STOP independent of inference cancellation.
 
No code, binaries, CI or production changes in this feedback-only checkpoint.
