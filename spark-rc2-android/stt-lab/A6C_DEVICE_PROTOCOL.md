# A6C — physical STT comparison on delivered v107

Artifact: SPARK_STT_Lab.apk, SHA256 41b74b225227ae96069d220c5cc274ca1527b644fd4b635c2001497e74afce0b. Use existing build, no rebuild required. Record Android API, phone model, service and IME version if visible; never infer Google engine identity from Android service availability.

## Quick screening (3 minutes, not qualification)
Open Test voce · STT. Select Romanian. Test “Varianta B”, “Următoarea întrebare”, “Tensiunea este de 230 de volți” with Android offline (if supported), consented Android service and keyboard microphone. Note exact unedited final text, errors, time if shown, whether actual airplane mode was active. Try stop and return to question. If API<31 strict on-device unavailable, record unavailable, not failed recognition. Do not silently use online in airplane-mode test. Gboard remains manual and IME network behavior is independent.

## Qualification
For each candidate, repeat all ten existing reference phrases in quiet, steady noise, overlapping voices, airplane mode where applicable. Record one row per attempt; compare before editing; no personal utterances. No audio storage or upload. User-declared environment is not instrumented measurement. For precise command qualification expand to at least 20 command/answer trials per condition; quiet >=95%, noise >=90% proposed, no false accepts on negative/ambiguous phrases. Record unedited text, exact action match (including correct rejection), Cyrillic, final latency, timeout/cancel and service mode. WER uses word-level edit distance on frozen unedited reference and hypothesis, separately disclose normalized spelling/punctuation; v107 UI only shows normalized equality, not WER. Do not present edited results as WER evidence.

Check mic permission denied, retry after error on same question, background stop, TTS not overlapping recognition, original navigation/progress on return. Real hands-free wiring is not present in v107; test only isolated probe, not question submission. A6D source controller must be validated in host later. A5B TTS admission remains separate.

Status: NOT_RUN until actual observations received. A small successful screen does not prove offline, noise robustness or continuous use. Owner need not run full matrix before reporting initial feedback.
