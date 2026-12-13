"use strict";
const lab="spark-rc2-android/stt-lab/neural-unified/",rec="spark-rc2-android/stt-lab/neural-unified/voice-recovery/";
function extend(f){
 const rep=(p,a,b)=>{if(f[p].split(a).length!==2)throw Error("anchor "+p+" "+a.slice(0,100));f[p]=f[p].replace(a,b);};
 const j=rec+"UnifiedSpeech.java",n=rec+"NaturalVoice.java",v=rec+"voice_host.js",b=rec+"BargePort.java",w=rec+"NeuralPlaybackWorker.kt",e=lab+"smart-setup/NeuralEntry.kt";
 rep(j,"    // No physically qualified profile exists yet. Never admit one from WebView.\n    private BargePort.Profile verifiedBargeProfile(){return null;}",`    private final AecCalibration calibration;
    private BargePort.Profile verifiedBargeProfile(){return calibration.profile();}`);
 rep(j,"&&active==null&&!inputPreparing&&!parakeet.isBusy();}","&&active==null&&!inputPreparing&&!parakeet.isBusy()&&!calibration.busy();}");
 rep(j,"            public void sync(){syncInput();}",`            public void sync(){syncInput();}
            public int frameCondition(BargePort.Profile p){return tts.bargeFrameCondition(p);}
            public void invalidateProfile(){calibration.invalidate();}`);
 rep(j,"        tts.setFocusLossListener(()->{if(barge.busy())disarm();});",`        calibration=new AecCalibration(host,new AecCalibration.Host(){
            public boolean eligible(){return UnifiedSpeech.this.eligible()&&!armed&&consent==null&&active==null&&!inputPreparing&&!parakeet.isBusy()&&!barge.busy();}
            public boolean reserveVoice(){return tts.reserveCalibration();}
            public boolean play(java.util.function.Consumer<Boolean> done){return tts.playCalibration(done);}
            public void quiesce(java.util.function.Consumer<Boolean> done){tts.quiesceCalibration(done);}
            public void releaseVoice(){tts.releaseCalibration();syncInput();}
            public int speaker(){return tts.calibrationSpeaker();}
            public int volume(){return tts.mediaVolume();}
            public void status(String message){emit("status","",message);}
        });
        tts.setFocusLossListener(()->{if(barge.busy()||calibration.busy()){calibration.invalidate();disarm();}});`);
 rep(j,"if(!value)disarm();}","if(!value){calibration.invalidate();disarm();}}");
 rep(j,"if(b)disarm();}","if(b){calibration.invalidate();disarm();}}");
 rep(j,"return inputPreparing||parakeet.isBusy()||barge.busy();","return inputPreparing||parakeet.isBusy()||barge.busy()||calibration.busy();");
 rep(j,'barge.cancelAll();probe.cancel();parakeet.cancel();syncInput();emit("disarmed","","");','calibration.cancel();barge.cancelAll();probe.cancel();parakeet.cancel();syncInput();emit("disarmed","","");');
 rep(j,"closed=true;barge.close();probe.close();","closed=true;calibration.close();barge.close();probe.close();");
 rep(j,'        @JavascriptInterface public void beginBarge(String req)',`        @JavascriptInterface public void calibrateBarge(){host.runOnUiThread(calibration::offer);}
        @JavascriptInterface public void beginBarge(String req)`);
 rep(n,"    private boolean eligible(){return local() && foreground && !inputActive && !setupBlocked;}","    private boolean calibrationReserved;\n    private float activeRate;\n    private long calibrationSeq;\n    private boolean eligible(){return local() && foreground && !inputActive && !setupBlocked && !calibrationReserved;}");
 rep(n,"    private Runnable focusLossListener=()->{};",`    boolean reserveCalibration(){
        if(!eligible()||!neural.ready()||current!=null||audio==null)return false;
        calibrationReserved=true;return true;
    }
    boolean playCalibration(java.util.function.Consumer<Boolean> done){
        if(!calibrationReserved||!local()||!foreground||setupBlocked||!neural.ready())return false;
        String id="aec-cal-"+(++calibrationSeq);
        String text="Aceasta este o probă locală de voce. Verificăm dacă microfonul poate separa vocea utilizatorului de sunetul difuzorului. Aceasta este o probă locală de voce. Ascultăm cu atenție sunetul și continuăm testul. Aceasta este o probă locală de voce. Verificăm dacă întreruperea poate funcționa pe acest telefon.";
        return neural.speak(id,text,0.95f,(finished,outcome)->{if(id.equals(finished))done.accept(outcome==PlaybackGate.Outcome.DONE);return Unit.INSTANCE;});
    }
    void quiesceCalibration(java.util.function.Consumer<Boolean> done){neural.quiesce(ok->{done.accept(ok);return Unit.INSTANCE;});}
    void releaseCalibration(){calibrationReserved=false;}
    int calibrationSpeaker(){return neural.routedSpeakerId();}
    int mediaVolume(){return audio==null?-1:audio.getStreamVolume(AudioManager.STREAM_MUSIC);}
    int bargeFrameCondition(BargePort.Profile p){
        if(mediaVolume()!=p.volume)return -1;
        if(current==null)return 0;
        if(!neuralCurrent||Math.abs(activeRate-0.95f)>0.001f)return -1;
        int speaker=neural.routedSpeakerId();
        return speaker==-1?0:speaker==p.outputId?1:-1;
    }
    private Runnable focusLossListener=()->{};`);
 rep(n,"current=id;neuralCurrent=true;","current=id;neuralCurrent=true;activeRate=(float)rate;");
 rep(b,"        void sync();","        void sync();\n        int frameCondition(Profile p);\n        void invalidateProfile();");
 rep(b,"        final int deviceId; final String route,tts; final double echo,noise;\n        Profile(int id,String route,String tts,double echo,double noise){\n            this.deviceId=id;this.route=route;this.tts=tts;this.echo=echo;this.noise=noise;",`        final int deviceId,outputId,volume; final String route,tts; final double echo,noise;
        Profile(int id,int outputId,int volume,String route,String tts,double echo,double noise){
            this.deviceId=id;this.outputId=outputId;this.volume=volume;this.route=route;this.tts=tts;this.echo=echo;this.noise=noise;`);
 rep(b,'            emit("failed");emit("released");','            host.invalidateProfile();emit("failed");emit("released");');
 rep(b,"        if(id!=nativeId||cancelled||request==null)return;\n        try{host.event",`        if(id!=nativeId||cancelled||request==null)return;
        int condition=host.frameCondition(profile);
        if(condition<0){host.invalidateProfile();emit("failed");monitor.stop(nativeId);return;}
        if(condition==0)return;
        try{host.event`);
 rep(b,'if(id==nativeId&&!cancelled)emit("failed");','if(id==nativeId&&!cancelled){host.invalidateProfile();emit("failed");}');
 rep(w,"    private var foreground = false","    private var foreground = false\n    @Volatile private var routedSink: PcmSink? = null\n    fun routedSpeakerId(): Int = routedSink?.routedSpeakerId() ?: -1");
 rep(w,"Runnable { current.play() }","Runnable { routedSink=current; current.play() }");
 rep(w,"try { sink?.dispose() } finally {","try { sink?.dispose() } finally {\n                    routedSink=null");
 rep(w,"    @Synchronized private fun write(pcm:",`    @Synchronized fun routedSpeakerId(): Int {
        if(stopped || disposed || track.playState != AudioTrack.PLAYSTATE_PLAYING || track.playbackHeadPosition == 0)return -1
        val device=track.routedDevice ?: return -1
        return if(device.type == android.media.AudioDeviceInfo.TYPE_BUILTIN_SPEAKER) device.id else -2
    }
    @Synchronized private fun write(pcm:`);
 rep(e,"    fun stop() { worker?.stop() }","    fun routedSpeakerId(): Int = worker?.routedSpeakerId() ?: -1\n    fun stop() { worker?.stop() }");
 rep(v,'for(const x of [parakeet,local,service,importParakeet,restoreParakeet,label,diag,typed,review,ime,limits])settings.appendChild(x);',`const calibrate=node("button","Calibrează întreruperea");
calibrate.onclick=()=>{halt("Calibrare AEC locală");bridge.calibrateBarge();};
for(const x of [parakeet,local,service,importParakeet,restoreParakeet,label,calibrate,diag,typed,review,ime,limits])settings.appendChild(x);`);
 return f;
}
module.exports={extend};
if(require.main===module){
 const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
 const checkout=process.argv[2];if(!checkout)throw Error("supply disposable checkout");
 const dir=path.join(checkout,rec,"v117-candidate"),initial=require(path.join(dir,"prepare_overlay.cjs"));
 const blob=s=>crypto.createHash("sha1").update("blob "+Buffer.byteLength(s)+"\0").update(s).digest("hex");
 const f={};for(const [p,sha] of Object.entries(initial.pins)){const s=fs.readFileSync(path.join(checkout,p),"utf8");if(blob(s)!==sha)throw Error("Frozen source mismatch: "+p);f[p]=s;}
 const overlay=initial.transform(f);overlay[rec+"BargePort.java"]=initial.native;
 for(const [p,sha] of [[rec+"NeuralPlaybackWorker.kt","ce6ed43155ffcf56ced38f5b390397885b7fab65"],[lab+"smart-setup/NeuralEntry.kt","07937b615ec5f1889910f2c36fb775a8ce17d4e4"]]){
   const s=fs.readFileSync(path.join(checkout,p),"utf8");if(blob(s)!==sha)throw Error("Frozen source mismatch: "+p);overlay[p]=s;
 }
 const out=extend(overlay);
 for(const [p,s] of Object.entries(out)){if(/\.c?js$/.test(p))new Function(s);}
 for(const [p,s] of Object.entries(out))fs.writeFileSync(path.join(checkout,p),s);
 console.log("CALIBRATION_OVERLAY_GENERATED; NATIVE_NOT_COMPILED");
}
