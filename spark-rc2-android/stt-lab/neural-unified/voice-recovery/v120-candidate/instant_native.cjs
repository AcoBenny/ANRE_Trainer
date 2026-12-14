"use strict";
const lab="spark-rc2-android/stt-lab/neural-unified/",rec="spark-rc2-android/stt-lab/neural-unified/voice-recovery/";
function transformNative(f){
  const w=rec+"NeuralPlaybackWorker.kt",e=lab+"smart-setup/NeuralEntry.kt",n=rec+"NaturalVoice.java",c=rec+"ParakeetCapture.java",s=rec+"UnifiedSpeech.java";
  function r(p,a,v){if(f[p].split(a).length!==2)throw Error("anchor "+p+" "+a.slice(0,100));f[p]=f[p].replace(a,v);}
  r(w,"    private val gate = PlaybackGate()",`    private val gate = PlaybackGate()
    // ModelStore verifies the pinned catalog before this worker can be created.
    private val pcmCache = VoicePcmCache(java.io.File(context.filesDir, "spark-tts-pcm-v1"), VoicePcmCache.DEFAULT_LIMIT)
    private val modelIdentity = "supertonic-3:cca5a0e6c96e1d2c720986bf7e75fcc81dee3ae4:sherpa-2.0.4:ro:steps8:pcm-f32-v1"
    private fun timing(id: String, stage: String, detail: String) {
        android.util.Log.i("SPARKVoiceTiming", "tts id=$id stage=$stage $detail")
    }`);
  r(w,"                             onResult: (String, PlaybackGate.Outcome) -> Unit): Boolean {","                             onStart: (String) -> Unit,\n                             onResult: (String, PlaybackGate.Outcome) -> Unit): Boolean {");
  r(w,"        cancelIdle()\n        executor.execute {\n            var sink: PcmSink? = null","        cancelIdle()\n        val queuedAt = SystemClock.elapsedRealtime()\n        executor.execute {\n            var sink: PcmSink? = null");
  r(w,`                val result = if (linkageFailed || !hasHeadroom()) {
                    runCatching { probe.evict() }
                    null
                } else probe.synthesize(text, speaker, speed, ticket.token())
                if (result != null && !ticket.token().get()) {
                    val current = PcmSink(result.sampleRate)`,`                val permitted = !linkageFailed && hasHeadroom()
                val cacheKey = VoicePcmCache.key(modelIdentity, speaker, speed, text)
                val cacheAt = SystemClock.elapsedRealtime()
                val cached = if (permitted) pcmCache.get(cacheKey, ticket.token()) else null
                val cacheMs = SystemClock.elapsedRealtime() - cacheAt
                val result = if (!permitted) {
                    runCatching { probe.evict() }
                    null
                } else if (cached == null && !ticket.token().get()) probe.synthesize(text, speaker, speed, ticket.token()) else null
                val samples = cached?.samples ?: result?.samples
                val sampleRate = cached?.rate ?: result?.sampleRate
                timing(id, "audio-ready", "queue_ms=\${cacheAt-queuedAt} cache_hit=\${cached!=null} cache_read_ms=$cacheMs load_ms=\${result?.loadMs ?: 0} synth_ms=\${result?.synthesisMs ?: 0} first_callback_ms=\${result?.firstCallbackMs ?: -1} cold=\${result?.cold ?: false}")
                if (samples != null && sampleRate != null && !ticket.token().get()) {
                    val current = PcmSink(sampleRate)`);
  r(w,"                            drained = current.writeAndDrain(result.samples, ticket.token())",`                            drained = current.writeAndDrain(samples, ticket.token()) {
                                timing(id, "first-pcm-queued", "elapsed_ms=\${SystemClock.elapsedRealtime()-queuedAt}")
                                main.post { onStart(id) }
                            }`);
  r(w,`                    }
                }
            } catch (_: RuntimeException) {`,`                    }
                    if (drained && result != null && !ticket.token().get()) {
                        val saveAt = SystemClock.elapsedRealtime()
                        val saved = pcmCache.put(cacheKey, result.sampleRate, result.samples, ticket.token())
                        timing(id, "cache-save", "saved=$saved elapsed_ms=\${SystemClock.elapsedRealtime()-saveAt}")
                    }
                }
            } catch (_: RuntimeException) {`);
  r(w,"                    main.post { onResult(id, result) }","                    timing(id, \"terminal\", \"outcome=$result elapsed_ms=\${SystemClock.elapsedRealtime()-queuedAt}\")\n                    main.post { onResult(id, result) }");
  r(w,"fun writeAndDrain(samples: FloatArray, cancel: AtomicBoolean): Boolean {","fun writeAndDrain(samples: FloatArray, cancel: AtomicBoolean, firstWrite: () -> Unit): Boolean {");
  r(w,"            if (n == 0) Thread.sleep(5) else offset += n","            if (n == 0) Thread.sleep(5) else { if (offset == 0) firstWrite(); offset += n }");
  r(e,"fun speak(id: String, text: String, rate: Float, callback: (String,PlaybackGate.Outcome)->Unit): Boolean {","fun speak(id: String, text: String, rate: Float, onStart: (String)->Unit, callback: (String,PlaybackGate.Outcome)->Unit): Boolean {");
  r(e,"worker?.submit(id,text,0,rate,callback)","worker?.submit(id,text,0,rate,onStart,callback)");
  r(n,"private String current;","private String current;\n    private long voiceRequestAt;");
  r(n,"if(!id.equals(current))return;if(terminal){current=null;neuralCurrent=false;releaseFocus();}emit(id,kind);","if(!id.equals(current))return;\n        android.util.Log.i(\"SPARKVoiceTiming\",\"tts id=\"+id+\" event=\"+kind+\" elapsed_ms=\"+(android.os.SystemClock.elapsedRealtime()-voiceRequestAt));\n        if(terminal){current=null;neuralCurrent=false;releaseFocus();}emit(id,kind);");
  r(n,"current=id;neuralCurrent=true;","current=id;neuralCurrent=true;voiceRequestAt=android.os.SystemClock.elapsedRealtime();");
  r(n,"boolean accepted=neural.speak(id,text,(float)rate,(finished,outcome)->{","boolean accepted=neural.speak(id,text,(float)rate,started->{if(started.equals(current)&&neuralCurrent)event(started,\"start\",false);return Unit.INSTANCE;},(finished,outcome)->{");
  r(n,"focusHeld=true;current=id;","focusHeld=true;current=id;voiceRequestAt=android.os.SystemClock.elapsedRealtime();");
  r(c,"import android.media.AudioRecord;","import android.media.AudioRecord;\nimport android.media.AudioManager;\nimport android.media.ToneGenerator;");
  r(c,"    private void run(String id,String locale,AtomicBoolean t){",`    // Cue after AudioRecord reports RECORDING; discard cue-window samples before
    // accepting speech. A muted/unavailable tone must never fake microphone readiness.
    private boolean readyCue(AudioRecord rec,short[] frame,AtomicBoolean t)throws InterruptedException{
        ToneGenerator tone=null;boolean played=false;
        try{
            try{tone=new ToneGenerator(AudioManager.STREAM_MUSIC,60);played=tone.startTone(ToneGenerator.TONE_PROP_BEEP,90);}
            catch(RuntimeException ignored){}
            if(!played)return false;
            long until=SystemClock.elapsedRealtime()+220;
            while(!t.get()&&SystemClock.elapsedRealtime()<until){
                int n=rec.read(frame,0,frame.length,AudioRecord.READ_NON_BLOCKING);
                if(n<0)throw new IllegalStateException("cue capture");
                if(n==0)Thread.sleep(5);
            }
            // Clear remaining queued cue frames (bounded, never a blocking read).
            for(int i=0;i<10&&!t.get();i++){int n=rec.read(frame,0,frame.length,AudioRecord.READ_NON_BLOCKING);if(n<0)throw new IllegalStateException("cue drain");if(n==0)break;}
            return true;
        }finally{
            if(tone!=null){try{tone.stopTone();}catch(RuntimeException ignored){}try{tone.release();}catch(RuntimeException ignored){}}
            Arrays.fill(frame,(short)0);
        }
    }
    private void run(String id,String locale,AtomicBoolean t){`);
  r(c,"        String result=null,error=\"MIC_ERROR\";boolean inference=false;AudioRecord rec=null;short[] input=null;","        String result=null,error=\"MIC_ERROR\";boolean inference=false;AudioRecord rec=null;short[] input=null;\n        long micAt=SystemClock.elapsedRealtime(),inferAt=0;");
  r(c,`            state(id,t,"LISTENING");
            long started=SystemClock.elapsedRealtime();`,`            long opened=SystemClock.elapsedRealtime();
            boolean cue=readyCue(rec,frame,t);
            if(t.get())return;
            if(rec.getRecordingState()!=AudioRecord.RECORDSTATE_RECORDING)throw new IllegalStateException("record stopped");
            android.util.Log.i("SPARKVoiceTiming","stt id="+id+" mic_open_ms="+(opened-micAt)+" cue_guard_ms="+(SystemClock.elapsedRealtime()-opened)+" cue_started="+cue);
            state(id,t,"LISTENING");
            long started=SystemClock.elapsedRealtime();`);
  r(c,`            input=Arrays.copyOf(audio,used);inference=true;state(id,t,"PROCESSING");
            result=backend.transcribe(input,locale,t);`,`            input=Arrays.copyOf(audio,used);inference=true;inferAt=SystemClock.elapsedRealtime();state(id,t,"PROCESSING");
            android.util.Log.i("SPARKVoiceTiming","stt id="+id+" capture_ms="+(inferAt-started)+" samples="+used);
            result=backend.transcribe(input,locale,t);`);
  r(c,`            final String value=result,reason=error;`,`            if(inference)android.util.Log.i("SPARKVoiceTiming","stt id="+id+" inference_ms="+(SystemClock.elapsedRealtime()-inferAt)+" cancelled="+t.get());
            final String value=result,reason=error;`);
  r(s,"        active=id;inputPreparing=true;final long attempt=++generation;\n        tts.prepareInput(ok->{","        active=id;inputPreparing=true;final long attempt=++generation;final long prepareAt=android.os.SystemClock.elapsedRealtime();\n        state(id,\"STARTING\");\n        tts.prepareInput(ok->{\n            android.util.Log.i(\"SPARKVoiceTiming\",\"stt id=\"+id+\" tts_release_ms=\"+(android.os.SystemClock.elapsedRealtime()-prepareAt)+\" released=\"+ok);");
  return f;
}
function transformBuild(s){
  const anchor='cp "$REC/v118-candidate/"{VoiceMemoryPolicy,PersistentModelFiles,ModelLibrary}.java "$tmp/app/src/main/java/ro/spark/memory/neural/lab/"';
  if(s.split(anchor).length!==2)throw Error("cache copy anchor");
  s=s.replace(anchor,anchor+'\ncp "$REC/v120-candidate/VoicePcmCache.java" "$tmp/app/src/main/java/ro/spark/memory/neural/lab/"\njavac --release 8 -d "$tmp/fixtures" "$REC/v120-candidate/"{VoicePcmCache,VoicePcmCacheTest}.java\njava -cp "$tmp/fixtures" ro.spark.memory.neural.lab.VoicePcmCacheTest');
  return s.replaceAll("ro.spark.memory.rc3.voiceneural.sapphire.v119","ro.spark.memory.rc3.voiceneural.sapphire.v120").replaceAll("versionCode 119","versionCode 120").replaceAll("versionCode='119'","versionCode='120'").replaceAll("1.0-rc3-voice-setup-v119","1.0-rc3-instant-voice-v120").replaceAll("SPARK-v119-voice-setup.apk","SPARK-v120-instant-voice.apk");
}
module.exports={transformNative,transformBuild};
