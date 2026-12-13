"use strict";
const root="spark-rc2-android/stt-lab/",rec="spark-rc2-android/stt-lab/neural-unified/voice-recovery/";
const pins={
  "spark-rc2-android/stt-lab/stt_policy.cjs": "0f32118eaddf54b2193a672a2f9e67ec15faac82",
  "spark-rc2-android/stt-lab/unified/unified_helpers.cjs": "8205bc3c0eedd287decb2ae1607c18e41a31e3cb",
  "spark-rc2-android/stt-lab/neural-unified/voice-recovery/handsfree_session.cjs": "06c4f9be44fdf1c332ae3aee1ed8ac563e120082",
  "spark-rc2-android/stt-lab/neural-unified/voice-recovery/voice_host.js": "9086316f24de05c576fcb4779fed429fb51b4c51",
  "spark-rc2-android/stt-lab/neural-unified/voice-recovery/UnifiedSpeech.java": "c5ba41b0375e3ded345a35650c8f68593544d2a4",
  "spark-rc2-android/stt-lab/neural-unified/voice-recovery/NaturalVoice.java": "bfe8e4de07ec44aa5a6086f74ace63bc63a5d41e"
};
const native="package ro.spark.memory;\nimport org.json.JSONObject;\nimport android.content.Context;\nimport ro.spark.memory.experimental.ExperimentalAecMonitor;\n\n/** Native lease owner. All methods/callbacks run on Android main thread.\n * Profile admission is deliberately external to the WebView; null is fallback. */\nfinal class BargePort implements ExperimentalAecMonitor.Sink {\n    interface Host {\n        boolean eligible();\n        void event(String request,String kind,JSONObject data);\n        void quiesce(java.util.function.Consumer<Boolean> done);\n        void sync();\n    }\n    static final class Profile {\n        final int deviceId; final String route,tts; final double echo,noise;\n        Profile(int id,String route,String tts,double echo,double noise){\n            this.deviceId=id;this.route=route;this.tts=tts;this.echo=echo;this.noise=noise;\n        }\n    }\n    private final Host host;\n    private final ExperimentalAecMonitor monitor;\n    private String request;\n    private Profile profile;\n    private long sequence, nativeId, gateId;\n    private boolean hold,quiet,quiescing,cancelled;\n    BargePort(Context c,Host h){host=h;monitor=new ExperimentalAecMonitor(c,this);}\n    boolean busy(){return request!=null||monitor.busy()||quiescing;}\n    boolean hold(){return hold||quiescing;}\n    private JSONObject data(long id){\n        JSONObject j=new JSONObject();try{j.put(\"id\",id);}catch(Exception e){throw new IllegalStateException(e);}return j;\n    }\n    private void emit(String kind){if(request!=null)host.event(request,kind,data(gateId));}\n    void begin(String req,Profile p){\n        if(!host.eligible()||busy()||req==null||!req.matches(\"read-[0-9]+-[0-9]+\")||req.length()>100||p==null){\n            host.event(req,\"unavailable\",new JSONObject());return;\n        }\n        // Only a native verified physical profile can reach this branch.\n        request=req;profile=p;gateId=0;nativeId=0;quiet=false;cancelled=false;\n        try{\n            JSONObject q=new JSONObject().put(\"qualified\",true).put(\"route\",p.route).put(\"tts\",p.tts).put(\"echoRms\",p.echo).put(\"noiseRms\",p.noise);\n            host.event(req,\"profile\",new JSONObject().put(\"route\",p.route).put(\"tts\",p.tts).put(\"profile\",q));\n        }catch(Exception e){cancel(req);}\n    }\n    private boolean matches(String req){return request!=null&&request.equals(req);}\n    void open(String req,long id){\n        if(!matches(req)||cancelled||nativeId!=0||id<=0)return;\n        gateId=id;nativeId=++sequence;\n        if(!host.eligible()||!monitor.start(nativeId,profile.deviceId,true,true,true,true)){\n            emit(\"failed\");emit(\"released\");\n        }\n    }\n    void release(String req,long id){if(matches(req)&&gateId==id&&nativeId!=0)monitor.stop(nativeId);}\n    void quiesce(String req){\n        if(!matches(req)||cancelled||quiescing||quiet)return;\n        hold=true;quiescing=true;host.sync();\n        final String expected=request;\n        host.quiesce(ok->{\n            quiescing=false;\n            if(!matches(expected)){host.sync();return;}\n            if(!ok){emit(\"fatal\");cancel(expected);return;}\n            quiet=true;\n            if(!cancelled)emit(\"quiet\");\n            cleanupCancelled();host.sync();\n        });\n    }\n    void finish(String req){\n        if(!matches(req))return; // ordinary v116 fallback had no lease\n        if(monitor.busy()||quiescing||(!quiet&&nativeId!=0)){emit(\"fatal\");cancel(req);return;}\n        clear();host.sync();\n    }\n    void cancel(String req){\n        if(!matches(req))return;\n        cancelled=true;if(nativeId!=0)monitor.stop(nativeId);\n        cleanupCancelled();host.sync();\n    }\n    void cancelAll(){if(request!=null)cancel(request);}\n    void close(){cancelAll();monitor.close();}\n    private void cleanupCancelled(){if(cancelled&&!monitor.busy()&&!quiescing)clear();}\n    private void clear(){request=null;profile=null;nativeId=gateId=0;hold=quiet=cancelled=false;}\n    @Override public void ready(long id,long ms){if(id==nativeId&&!cancelled)emit(\"ready\");}\n    @Override public void frame(long id,long ms,double rms,int samples){\n        if(id!=nativeId||cancelled||request==null)return;\n        try{host.event(request,\"frame\",data(gateId).put(\"rms\",rms).put(\"samples\",samples));}catch(Exception e){cancel(request);}\n    }\n    @Override public void failed(long id,long ms,String reason){if(id==nativeId&&!cancelled)emit(\"failed\");}\n    @Override public void released(long id,long ms){\n        if(id!=nativeId)return;\n        if(!cancelled)emit(\"released\");cleanupCancelled();host.sync();\n    }\n}\n";
function transform(files){
 const replace=(p,a,b)=>{if(files[p].split(a).length!==2)throw Error("anchor "+p+" "+a.slice(0,100));files[p]=files[p].replace(a,b);};
 // Reapply exact previously qualified lexical transformations.
 const p=root+"stt_policy.cjs",h=root+"unified/unified_helpers.cjs",s=rec+"handsfree_session.cjs",v=rec+"voice_host.js",j=rec+"UnifiedSpeech.java",n=rec+"NaturalVoice.java";
 replace(p,'if(a)return {kind:"answer-preview",value:a[1].toUpperCase()};',`if(a)return {kind:"answer-preview",value:a[1].toUpperCase()};
  const numeric=s.match(/^(?:(?:raspunsul|varianta|raspuns) )?(1|2|3|unu|unul|una|doi|doua|trei)$/);
  if(numeric)return {kind:"answer-preview",value:({"1":"A",unu:"A",unul:"A",una:"A","2":"B",doi:"B",doua:"B","3":"C",trei:"C"})[numeric[1]]};`);
 replace(p,'const commands={"urmatoarea intrebare":"next",','const commands={"urmatoarea":"next","urmatoarea intrebare":"next",');
 replace(h,'return m?m[1].toUpperCase():null;','return t==="da"?expected:m?m[1].toUpperCase():null;');
 replace(s,'    case "voice-confirm":',`    case "voice-reject":
      if(n.enabled&&n.voiceConfirmation&&n.phase==="confirm"&&exact()&&n.pending?.kind==="answer"&&e.explicit===true){n.retries=0;listen();}
      break;
    case "voice-confirm":`);
 replace(v,'status.textContent="Spune: confirm varianta "+f.value;','status.textContent="Confirmi varianta "+f.value+"? Spune da sau nu.";');
 replace(v,'"Am înțeles varianta "+f.value+". Spune confirm varianta "+f.value+" sau confirmă manual."','"Varianta "+f.value+"?"');
 replace(v,'    const v=helper.confirmationValue(value,state.pending?.value);',`    if(value.length>0&&value.length<=5&&value.every(x=>helper.normalizeVoice(x)==="nu")){
      dispatch({type:"voice-reject",...match(),explicit:true});return;
    }
    const v=helper.confirmationValue(value,state.pending?.value);`);
 replace(v,'Întreruperea vocală experimentală oprește citirea; răspunde când apare Te ascult.','Întreruperea vocală necesită calificare AEC pe telefon; răspunde când apare Te ascult.');
 replace(v,'function log(kind,value)',`let bargeTimer=null;
function clearBargeTimer(){if(bargeTimer!==null)clearInterval(bargeTimer);bargeTimer=null;}
const readIntegration=ReadIntegration.createReadIntegration(BargeGate.createBargeGate,{
  begin:req=>bridge.beginBarge(req),
  open:(req,id)=>bridge.openBarge(req,id),
  release:(req,id)=>bridge.releaseBarge(req,id),
  stopReading:()=>tts.cancel(),
  quiesce:req=>bridge.quiesceBarge(req),
  finish:req=>bridge.finishBarge(req),
  cancel:req=>bridge.cancelBarge(req),
  abort:reason=>halt("Audio oprit · "+reason),
  readDone:f=>{clearBargeTimer();if(state.enabled&&state.phase==="reading"&&state.request===f.request&&state.epoch===f.epoch&&still(f.question))dispatch({type:"read-done",epoch:f.epoch,question:f.question,request:f.request});}
},()=>performance.now());
function log(kind,value)`);
 replace(v,'function halt(reason,nativeAlreadyStopped=false){cancelTimers();','function halt(reason,nativeAlreadyStopped=false){clearBargeTimer();readIntegration.cancel();cancelTimers();');
 replace(v,'status.textContent="Citire întrebare";tts.sessionRead("question",ok=>{if(!state.enabled||state.phase!=="reading"||state.request!==f.request||state.epoch!==f.epoch||!still(f.question))return;if(!ok)log("tts-unavailable","continua STT");dispatch({type:"read-done",epoch:f.epoch,question:f.question,request:f.request});});break;',`status.textContent="Citire întrebare";readIntegration.begin(f);clearBargeTimer();bargeTimer=setInterval(()=>readIntegration.tick(),100);
      tts.sessionRead("question",ok=>{if(!state.enabled||state.phase!=="reading"||state.request!==f.request||state.epoch!==f.epoch||!still(f.question))return;if(!ok)log("tts-unavailable","continua STT dacă este secvențial");readIntegration.readEnded(f.request,ok);});break;`);
 replace(v,'  if(kind==="diagnostic")',`  if(kind.startsWith("barge-")){try{readIntegration.nativeEvent(id,kind.slice(6),JSON.parse(value));}catch(_){halt("Eroare protocol audio");}return;}
  if(kind==="diagnostic")`);
 replace(j,'    private final ParakeetEntry parakeetEntry;',`    private final ParakeetEntry parakeetEntry;
    private final BargePort barge;
    // No physically qualified profile exists yet. Never admit one from WebView.
    private BargePort.Profile verifiedBargeProfile(){return null;}`);
 replace(j,'        web.addJavascriptInterface(new Bridge(),"SparkUnified");',`        barge=new BargePort(host,new BargePort.Host(){
            public boolean eligible(){return UnifiedSpeech.this.eligible()&&armed&&strict&&useParakeet&&!diagnostic&&active==null&&!inputPreparing&&!parakeet.isBusy();}
            public void event(String request,String kind,JSONObject data){emit("barge-"+kind,request,data.toString());}
            public void quiesce(java.util.function.Consumer<Boolean> done){tts.prepareInput(done);}
            public void sync(){syncInput();}
        });
        tts.setFocusLossListener(()->{if(barge.busy())disarm();});
        web.addJavascriptInterface(new Bridge(),"SparkUnified");`);
 replace(j,'return inputPreparing||parakeet.isBusy();','return inputPreparing||parakeet.isBusy()||barge.busy();');
 replace(j,'tts.inputActive(active!=null||draining());','tts.inputActive(active!=null||inputPreparing||parakeet.isBusy()||barge.hold());');
 replace(j,'probe.cancel();parakeet.cancel();syncInput();emit("disarmed","","");','barge.cancelAll();probe.cancel();parakeet.cancel();syncInput();emit("disarmed","","");');
 replace(j,'void close(){disarm();closed=true;probe.close();','void close(){disarm();closed=true;barge.close();probe.close();');
 replace(j,'        @JavascriptInterface public void listen(String id)',`        @JavascriptInterface public void beginBarge(String req){host.runOnUiThread(()->barge.begin(req,verifiedBargeProfile()));}
        @JavascriptInterface public void openBarge(String req,long id){host.runOnUiThread(()->barge.open(req,id));}
        @JavascriptInterface public void releaseBarge(String req,long id){host.runOnUiThread(()->barge.release(req,id));}
        @JavascriptInterface public void quiesceBarge(String req){host.runOnUiThread(()->barge.quiesce(req));}
        @JavascriptInterface public void finishBarge(String req){host.runOnUiThread(()->barge.finish(req));}
        @JavascriptInterface public void cancelBarge(String req){host.runOnUiThread(()->barge.cancel(req));}
        @JavascriptInterface public void listen(String id)`);
 replace(j,'++generation;active=null;probe.cancel();parakeet.cancel();syncInput();','++generation;active=null;barge.cancelAll();probe.cancel();parakeet.cancel();syncInput();');
 replace(n,'    private void hostCancel(){host.runOnUiThread(this::cancelCurrent);}',`    private Runnable focusLossListener=()->{};
    void setFocusLossListener(Runnable callback){focusLossListener=callback;}
    private void hostCancel(){host.runOnUiThread(()->{cancelCurrent();focusLossListener.run();});}`);
 return files;
}
module.exports={transform,pins,native};
if(require.main===module){const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");const checkout=process.argv[2];if(!checkout)throw Error("supply disposable checkout path");const files={};for(const [p,sha] of Object.entries(pins)){const raw=fs.readFileSync(path.join(checkout,p));const digest=crypto.createHash("sha1").update("blob "+raw.length+"\0").update(raw).digest("hex");if(digest!==sha)throw Error("Frozen source mismatch: "+p);files[p]=raw.toString("utf8");}const out=transform(files);for(const [p,s] of Object.entries(out)){if(/\.c?js$/.test(p))new Function(s);}for(const [p,s] of Object.entries(out))fs.writeFileSync(path.join(checkout,p),s);fs.writeFileSync(path.join(checkout,rec,"BargePort.java"),native);console.log("OVERLAY_SOURCE_ANCHORS_AND_JS_SYNTAX=PASS; NATIVE_NOT_COMPILED");}
