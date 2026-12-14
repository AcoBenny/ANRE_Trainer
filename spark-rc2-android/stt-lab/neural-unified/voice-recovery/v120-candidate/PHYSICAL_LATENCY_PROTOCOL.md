# v120 physical latency qualification (owner test, not yet run)
Target: the eventual exact signed v120 APK, separate Android package. Record APK SHA-256, device/Android version, free RAM, active TTS/STT, rate, output route, volume and model readiness. Keep v119 installed; export progress separately. Seed the shared model library from v119 if required; do not download known-valid model files. Verify app start, progress and current question before testing.
 
## Three runs, one condition per capture
1. Airplane mode after setup. Explicitly select a Romanian Android offline TTS voice if available. Read at least 10 questions of varying length (include formulas); verify displayed label and spoken text agree. No fallback to cloud. Note unavailable voice as NOT_AVAILABLE.
2. Select Supertonic. Read 10 previously uncached items (cold first item after app restart; warm subsequent). Repeat the same displayed order and speed for 10 cache-hit samples, then restart and repeat one item to verify persistence. Do not equate repeated shuffled labels with cache identity. Record cold and warm separately; do not clear app data.
3. With the faster qualified offline TTS, start hands-free; complete at least 10 answer/confirmation turns (A/B/C, 1/2/3, yes/no, repeat), plus stop during preparation, stop during capture, background, stale event and no speech. Test green state only after native ready, one cue per Parakeet attempt, no cue self-recognition, prompt states, no scoring until explicit confirmation, no wrong shuffled answer, and preserved progress. If model/RAM rejects, note actual reason and do not bypass admission.

## Capture
Use ADB only if USB debugging and an authorized device are already available. No root or app data access. Run in a Windows terminal before each condition:
    adb logcat -v threadtime -T 1 -s SPARKVoiceTiming:I "*:S" > spark-v120-android.txt
Stop capture with Ctrl+C, use separate filenames (android, supertonic-uncached, supertonic-cache, handsfree). If more than one device, add -s SERIAL before logcat. The -T 1 initial prior record may belong to another condition; discard it after checking timestamp. Do not clear the shared log buffer. The application timing tag contains request IDs and numeric stage fields, not speech/transcripts. No audio capture is required.
    python voice_timing_report.py spark-v120-android.txt > spark-v120-android-report.json
Use reports as diagnostic summaries, not automatic certification. The parser reports available stage samples with n, median, nearest-rank p95, max. Missing/failed/cancelled observations cannot be used to claim successful latency. Keep conditions separate. Verify exact engine in Settings. Report failures and n for each condition.

## Acceptance targets (unmeasured)
| Metric | Goal | Method |
|---|---:|---|
| Action to audible first word | <1000 ms | physical observation/recording or stopwatch; native start/first PCM are proxies only |
| Silence between spoken options | <300 ms | physical timing, excluding intended punctuation |
| Last spoken audio to green ready/cue end | <500 ms | physical observation plus native release/open/cue fields |
| End of speech to recognized preview | <1500 ms | physical observation; inference_ms alone excludes endpointing and UI |
| Correct shuffled answer/confirmation | zero unintended scoring | compare each turn to displayed variant |
| Offline, cancel, progress | PASS | airplane mode, manual checks |
Report p50/p95 when samples permit; 10 samples gives nearest-rank p95=max, not statistically robust. Targets are not current performance claims. Collect failures even if no timings emitted. No AEC, native streaming/prefetch or memory-threshold change until sequential voice evidence justifies it.
