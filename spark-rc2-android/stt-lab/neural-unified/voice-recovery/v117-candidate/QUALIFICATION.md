# v117 Natural Hands-Free — logic candidate
Base v116 delivery: 59710200c562b2b678d98ccc6ca5f6b769317e85
APK SHA256 verified locally: 8aac5bc1f160f36048de14767863ba00921ebe807740e83b117a4e5997418a5c
Candidate script blob: 4268769313528326190a6528177a705ee4c7a7aa (GitHub readback equals local git hash-object).
Candidate transformed APK JS asset SHA256: 1ad492c30471558d56272ecd2d55fc649ae553bc0aa26219e9b35ba5a52827a2
Node v22.16.0 syntax PASS; baseline 19/19, supplemental 47/47 (reducer, parser, consensus, static host anchors). These are local logical checks, not independent review or actual Android voice.
Raw regression JSON SHA256 6fbc1ca32c6496c95695c1e12e425f43e124e9aff0db3ff1b41fc649bfaf8c1f; additional JSON SHA256 bb1e5ad0c6df23e3e71c21e8161015b44468fad3840f9abd3ac5d96563cfc3d2. Tests and candidate bundle supplied in conversation ZIP.
No baseline source file edited, APK rebuilt or workflow explicitly invoked.
Candidate: exact numeric alternatives, yes/no gated confirmation, short next after feedback, shorter confirmation TTS. Reject ambiguity, stale callbacks, unconfirmed scoring. No new native libraries, model changes, storage or UI changes.
Barge-in HOLD: UnifiedSpeech.prepareInput waits for TTS quiesce, NaturalVoice.inputActive cancels playback, ParakeetCapture uses VOICE_RECOGNITION and provisional RMS endpoint. Do not remove gate or restore v114 monitor wholesale. Separate opt-in experiment with measured AEC availability/enablement, echo-only false interrupts, single recorder, sustained speech, cancel acknowledgement, retain command pre-roll if possible, epoch/request binding and STOP/background cleanup. Fallback sequential, no scoring from interruption, no automatic cloud fallback. Android docs https://developer.android.com/reference/android/media/audiofx/AcousticEchoCanceler and https://developer.android.com/media/platform/sharing-audio-input.
Next: physical offline v116 STT on owner device, export/import progress, retain v115 and use verified optional USB migration. Then integrate candidate into isolated checkout and authorize one build only when necessary; native acceptance and signature/update compatibility HOLD. No stable promotion.
