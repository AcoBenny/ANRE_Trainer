"use strict";
const root="spark-rc2-android/stt-lab/",rec="spark-rc2-android/stt-lab/neural-unified/voice-recovery/";
const pins={
  "spark-rc2-android/stt-lab/stt_policy.cjs": "0f32118eaddf54b2193a672a2f9e67ec15faac82",
  "spark-rc2-android/stt-lab/unified/unified_helpers.cjs": "8205bc3c0eedd287decb2ae1607c18e41a31e3cb",
  "spark-rc2-android/stt-lab/neural-unified/voice-recovery/handsfree_session.cjs": "06c4f9be44fdf1c332ae3aee1ed8ac563e120082",
  "spark-rc2-android/stt-lab/neural-unified/voice-recovery/voice_host.js": "9086316f24de05c576fcb4779fed429fb51b4c51",
  "spark-rc2-android/stt-lab/neural-unified/voice-recovery/UnifiedSpeech.java": "c5ba41b0375e3ded345a35650c8f68593544d2a4",
  "spark-rc2-android/stt-lab/neural-unified/voice-recovery/NaturalVoice.java": "bfe8e4de07ec44aa5a6086f74ace63bc63a5d41e",
  "spark-rc2-android/stt-lab/neural-unified/voice-recovery/ParakeetEntry.java": "1e20baf03bdfccdda7cc7ed224ef4ed0da92c5f5",
  "spark-rc2-android/stt-lab/neural-unified/voice-recovery/ParakeetCapture.java": "eea73e9ebc4b17a070737d2b9cab283780b99105",
  "spark-rc2-android/stt-lab/neural-unified/voice-recovery/natural_voice.js": "a2f9826d39a755a0d129652737e6e435a5a5afc8",
  "spark-rc2-android/stt-lab/neural-unified/voice-recovery/zen.js": "2c83f97f865310ebbde149e5f36e964f5eca18e7",
  "spark-rc2-android/stt-lab/neural-unified/voice-recovery/zen.css": "c1706defd7e7825b9bac2732225b6ad3e44d1ba4",
  "spark-rc2-android/stt-lab/neural-unified/voice-recovery/recovery_test.cjs": "47d18d47b6d00561daebdbd68eeda7287eee44b1",
  "spark-rc2-android/stt-lab/neural-unified/voice-recovery/build_recovery.sh": "8e117b5fb82fff05c127b049bbd4df8f397e4e7d"
};
function transform(f,prior){
 const r=(p,a,b)=>{if(f[p].split(a).length!==2)throw Error("anchor "+p+" "+a.slice(0,100));f[p]=f[p].replace(a,b);};
 const j=rec+"UnifiedSpeech.java",e=rec+"ParakeetEntry.java",c=rec+"ParakeetCapture.java",v=rec+"voice_host.js",n=rec+"natural_voice.js",z=rec+"zen.js",css=rec+"zen.css",test=rec+"recovery_test.cjs",nv=rec+"NaturalVoice.java";
 // Reuse only the three qualified lexical/reducer changes; no barge-in monitor in recovery.
 const old=prior.transform({...Object.fromEntries(Object.keys(prior.pins).map(p=>[p,f[p]]))});
 for(const p of [root+"stt_policy.cjs",root+"unified/unified_helpers.cjs",rec+"handsfree_session.cjs"])f[p]=old[p];
 r(e," private boolean foreground,pending,selecting;private AlertDialog consent;"," private volatile boolean pending,economyEnabled;\n private boolean foreground,selecting;private AlertDialog consent;\n private final ScheduledExecutorService memoryWatch=Executors.newSingleThreadScheduledExecutor();\n private volatile String lastMemory=\"Nicio inferență măsurată.\";");
 r(e,' private boolean headroom(){ActivityManager m=(ActivityManager)host.getSystemService(Context.ACTIVITY_SERVICE);if(m==null)return false;ActivityManager.MemoryInfo info=new ActivityManager.MemoryInfo();m.getMemoryInfo(info);return !info.lowMemory&&info.availMem>=3L*1024*1024*1024;}',
` private ActivityManager.MemoryInfo memory(){
  try{ActivityManager m=(ActivityManager)host.getSystemService(Context.ACTIVITY_SERVICE);if(m==null)return null;ActivityManager.MemoryInfo i=new ActivityManager.MemoryInfo();m.getMemoryInfo(i);return i;}catch(RuntimeException ex){return null;}
 }
 public boolean modelReady(){return supported()&&!quarantined&&!pending&&verified!=null;}
 public void setEconomy(boolean value){economyEnabled=value;}
 public boolean economyEnabled(){return economyEnabled;}
 public VoiceMemoryPolicy.Mode admission(boolean trial){
  ActivityManager.MemoryInfo i=memory();return i==null?VoiceMemoryPolicy.Mode.BLOCKED:VoiceMemoryPolicy.admit(i.availMem,i.threshold,i.totalMem,i.lowMemory,trial);
 }
 public String memoryReport(){return lastMemory;}
 private boolean headroom(){return admission(economyEnabled)!=VoiceMemoryPolicy.Mode.BLOCKED;}
 private int pss(){try{return (int)Math.min(Integer.MAX_VALUE,android.os.Debug.getPss()/1024);}catch(RuntimeException x){return -1;}}
 private String lifetimeHighWater(){
  try(BufferedReader in=new BufferedReader(new FileReader("/proc/self/status"))){
   String line;while((line=in.readLine())!=null)if(line.startsWith("VmHWM:"))return Long.toString(Long.parseLong(line.replaceAll("[^0-9]",""))/1024);
  }catch(Exception ignored){}
  return "?";
 }
 private int[] guardedTokens(File model,short[] mono,AtomicBoolean parent)throws Exception{
  lastMemory="Inferență în pregătire.";
  if(parent.get())return null;
  final AtomicBoolean child=new AtomicBoolean(),pressure=new AtomicBoolean();
  final java.util.concurrent.atomic.AtomicLong minAvail=new java.util.concurrent.atomic.AtomicLong(Long.MAX_VALUE);
  Runnable sample=()->{
   if(parent.get()||stopped.get()){child.set(true);return;}
   ActivityManager.MemoryInfo i=memory();
   if(i!=null)minAvail.accumulateAndGet(i.availMem,Math::min);
   if(i==null||VoiceMemoryPolicy.pressure(i.availMem,i.threshold,i.totalMem,i.lowMemory)){pressure.set(true);child.set(true);}
  };
  final int before=pss();final long started=android.os.SystemClock.elapsedRealtime();sample.run();
  if(pressure.get()){economyEnabled=false;throw new IOException("RAM_PRESSURE");}
  if(child.get())return null;
  ScheduledFuture<?> watch=memoryWatch.scheduleAtFixedRate(sample,100,100,TimeUnit.MILLISECONDS);
  int[] tokens=null;
  try{tokens=nativeTokens(model.getCanonicalPath(),mono,child);}
  catch(RuntimeException ex){if(!pressure.get())throw new IOException("INFERENCE_ERROR",ex);}
  finally{
   watch.cancel(false);sample.run();
   lastMemory="RAM minimă eșantionată: "+(minAvail.get()==Long.MAX_VALUE?"?":Long.toString(minAvail.get()/VoiceMemoryPolicy.MIB))+" MiB · PSS înainte/după: "+before+"/"+pss()+" MiB · RSS maxim de la pornire: "+lifetimeHighWater()+" MiB · inferență: "+(android.os.SystemClock.elapsedRealtime()-started)+" ms";
   if(pressure.get())economyEnabled=false;
  }
  if(pressure.get())throw new IOException("RAM_PRESSURE");
  return parent.get()||child.get()?null:tokens;
 }`);
 r(e,`  ActivityManager m=(ActivityManager)host.getSystemService(Context.ACTIVITY_SERVICE);
  if(m==null)return "MEMORY_INFO_UNAVAILABLE";
  ActivityManager.MemoryInfo info=new ActivityManager.MemoryInfo();m.getMemoryInfo(info);
  long mib=info.availMem/(1024L*1024L);
  if(info.lowMemory||info.availMem<3L*1024*1024*1024)return "MODEL_VERIFIED · RAM_BLOCKED "+mib+" MiB / 3072 MiB";
  return "MODEL_VERIFIED · RAM_OK "+mib+" MiB";`,
`  ActivityManager.MemoryInfo info=memory();
  if(info==null)return "Memoria disponibilă nu poate fi măsurată.";
  long mib=info.availMem/VoiceMemoryPolicy.MIB;
  VoiceMemoryPolicy.Mode mode=VoiceMemoryPolicy.admit(info.availMem,info.threshold,info.totalMem,info.lowMemory,economyEnabled);
  return "Model STT verificat · "+mib+" MiB disponibili · prag Android "+info.threshold/VoiceMemoryPolicy.MIB+" MiB · "+(mode==VoiceMemoryPolicy.Mode.BLOCKED?"memorie insuficientă":mode==VoiceMemoryPolicy.Mode.ECONOMY_TRIAL?"probă economică":"standard");`);
 r(e,"return supported()&&!quarantined&&verified!=null&&headroom();","return modelReady()&&headroom();");
 r(e,"Model verificat. Alege Parakeet; memoria se verifică înainte de captură.","Model STT verificat. Pornește microfonul sau testează vocea din Setări.");
 r(e,'int[] tokens;try{tokens=nativeTokens(model.getCanonicalPath(),mono,cancelled);}catch(RuntimeException e){throw new IOException("INFERENCE_ERROR",e);}',"int[] tokens=guardedTokens(model,mono,cancelled);");
 r(e,'verified=null;io.shutdownNow();','verified=null;economyEnabled=false;memoryWatch.shutdownNow();io.shutdownNow();');
 r(c,'"STT_NOT_READY","TOKENIZER_ERROR","INFERENCE_ERROR","DECODE_ERROR"','"STT_NOT_READY","TOKENIZER_ERROR","INFERENCE_ERROR","DECODE_ERROR","RAM_PRESSURE"');
 r(j,"    private boolean useParakeet,inputPreparing,diagnostic;","    private boolean economyProbePassed,economyDiagnostic;\n    private boolean useParakeet,inputPreparing,diagnostic;");
 r(j,"if(!value)disarm();}","if(!value){economyProbePassed=false;parakeetEntry.setEconomy(false);disarm();}}");
 r(j,"if(b)disarm();}","if(b){economyProbePassed=false;parakeetEntry.setEconomy(false);disarm();}}");
 r(j,"boolean wasDiagnostic=diagnostic;diagnostic=false;","boolean wasDiagnostic=diagnostic;diagnostic=false;economyDiagnostic=false;parakeetEntry.setEconomy(false);");
 const start=f[j].indexOf("    private void arm(String mode,boolean test){"),end=f[j].indexOf("    private void listen(String id){",start);if(start<0||end<=start)throw Error("arm bounds");
 f[j]=f[j].slice(0,start)+`    private boolean localAvailable(){return Build.VERSION.SDK_INT>=31&&SpeechRecognizer.isOnDeviceRecognitionAvailable(host);}
    private void notice(boolean test,String value){emit(test?"diagnostic":"status","",value);}
    private void rejectArm(boolean test,String value){emit(test?"diagnostic":"arm-rejected","",value);}
    private void arm(String mode,boolean test){
        if(!eligible()||armed||consent!=null||draining()){rejectArm(test,"Vocea este ocupată sau indisponibilă. Reîncearcă după oprire.");return;}
        if(!"auto".equals(mode)&&!"local".equals(mode)&&!"parakeet".equals(mode)){rejectArm(test,"Alege un motor offline.");return;}
        if(("parakeet".equals(mode)||test)&&!parakeetEntry.modelReady()){rejectArm(test,"Model STT indisponibil. Configurează vocea în Setări.");return;}
        if("local".equals(mode)&&!localAvailable()){rejectArm(test,"Recunoașterea strict locală Android nu este disponibilă pe acest dispozitiv.");return;}
        if("auto".equals(mode)&&!parakeetEntry.modelReady()&&!localAvailable()){rejectArm(test,"Configurează modelele offline în Setări.");return;}
        if(host.checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED){
            rejectArm(test,"Acordă accesul la microfon, apoi pornește din nou.");
            host.requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO},72);return;
        }
        final boolean[] accepted={false};
        consent=new AlertDialog.Builder(host).setTitle(test?"Test voce offline":"Hands-free offline")
            .setMessage(test?"Spune «Varianta A» când apare instrucțiunea. Dacă memoria este redusă, se poate încerca modul economic experimental; aplicația poate fi oprită de Android dacă memoria devine insuficientă. Progresul salvat rămâne pe disc.":"Vocea se procesează local. Microfonul pornește după eliberarea memoriei de redare. Apasă microfonul din nou pentru oprire.")
            .setNegativeButton("Renunță",null).setPositiveButton("Pornește",(d,w)->{
                accepted[0]=true;
                if(!eligible()||armed||draining()||host.checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED){rejectArm(test,"Pornirea a fost anulată.");return;}
                prepareArm(mode,test);
            }).create();
        consent.setOnDismissListener(d->{consent=null;if(!accepted[0])rejectArm(test,"Pornire anulată.");});
        consent.show();
    }
    private void prepareArm(String mode,boolean test){
        // No capture before both actual TTS worker cleanup and dynamic memory admission.
        inputPreparing=true;final long attempt=++generation;
        notice(test,"Eliberez memoria vocii și verific resursele telefonului…");
        tts.prepareInput(ok->{
            inputPreparing=false;syncInput();
            if(attempt!=generation||!eligible())return;
            if(!ok){rejectArm(test,"Redarea nu s-a eliberat. Oprește vocea și reîncearcă.");return;}
            if(host.checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED){rejectArm(test,"Permisiunea microfonului lipsește.");return;}
            boolean wantParakeet=!"local".equals(mode)&&parakeetEntry.modelReady();
            if((test||"parakeet".equals(mode))&&!wantParakeet){rejectArm(test,"Model STT indisponibil după pregătire.");return;}
            if(test)economyProbePassed=false;
            ro.spark.memory.neural.lab.VoiceMemoryPolicy.Mode admit=parakeetEntry.admission(test||economyProbePassed);
            if(wantParakeet&&admit==ro.spark.memory.neural.lab.VoiceMemoryPolicy.Mode.BLOCKED){
                if("auto".equals(mode)&&localAvailable())wantParakeet=false;
                else{rejectArm(test,parakeetEntry.readiness()+" · "+(test?"Închide alte aplicații și reia testul.":"Testează vocea în Setări pentru modul economic."));return;}
            }
            if(!wantParakeet&&!localAvailable()){rejectArm(test,"Motor offline indisponibil. Nu se trece online.");return;}
            parakeetEntry.setEconomy(wantParakeet&&admit==ro.spark.memory.neural.lab.VoiceMemoryPolicy.Mode.ECONOMY_TRIAL);
            economyDiagnostic=test&&parakeetEntry.economyEnabled();
            strict=true;useParakeet=wantParakeet;armed=true;diagnostic=test;
            if(test){notice(true,"Pregătire microfon · spune Varianta A.");listen("hf-"+(++diagnosticSeq)+"-0");}
            else emit("armed","",useParakeet?"parakeet":"local");
        });
    }
`+f[j].slice(end);
 r(j,'boolean accepted=useParakeet?parakeet.start(id,"ro-RO"):probe.start(id,"ro-RO",strict,!strict);',`if(useParakeet&&!parakeet.available()){active=null;++generation;syncInput();terminalError(id,"STT_NOT_READY");return;}
            boolean accepted=useParakeet?parakeet.start(id,"ro-RO"):probe.start(id,"ro-RO",true,false);`);
 r(j,'private void terminalError(String id,String reason){if(diagnostic){diagnostic=false;armed=false;emit("diagnostic","","STT: "+reason);}else emit("error",id,reason);}',`private void terminalError(String id,String reason){
        if("RAM_PRESSURE".equals(reason)||"STT_NOT_READY".equals(reason)){economyProbePassed=false;parakeetEntry.setEconomy(false);}
        if(diagnostic){diagnostic=false;economyDiagnostic=false;armed=false;parakeetEntry.setEconomy(false);emit("diagnostic","","STT: "+reason+" · "+parakeetEntry.readiness()+" · "+parakeetEntry.memoryReport());}
        else {emit("error",id,reason);if("RAM_PRESSURE".equals(reason)||"STT_NOT_READY".equals(reason)){disarm();emit("status","","Memorie insuficientă. Vocea s-a oprit; progresul rămâne salvat. Testează din Setări.");}}
    }`);
 r(j,'if(diagnostic){diagnostic=false;armed=false;emit("diagnostic","","STT_OK · "+(values.isEmpty()?"":values.get(0)));return;}',`if(diagnostic){
            diagnostic=false;armed=false;
            String value=values.isEmpty()?"":values.get(0);
            String command=java.text.Normalizer.normalize(value,java.text.Normalizer.Form.NFD).replaceAll("\\\\p{M}","").toLowerCase(java.util.Locale.ROOT).trim().replaceAll("[.!?]+$","").trim();
            boolean pass=command.equals("varianta a")||command.equals("a")||command.equals("unu")||command.equals("1")||command.equals("raspunsul a");
            economyProbePassed=economyDiagnostic&&pass&&parakeetEntry.economyEnabled();economyDiagnostic=false;parakeetEntry.setEconomy(false);
            emit("diagnostic","",(pass?"Test STT reușit":"Test STT neconfirmat")+" · "+value+" · "+parakeetEntry.memoryReport()+(economyProbePassed?" · Mod economic permis până la ieșirea din aplicație.":""));return;
        }`);
 // Natural command behavior unchanged from v117.
 r(v,'status.textContent="Spune: confirm varianta "+f.value;','status.textContent="Confirmi varianta "+f.value+"? Spune da sau nu.";');
 r(v,'"Am înțeles varianta "+f.value+". Spune confirm varianta "+f.value+" sau confirmă manual."','"Varianta "+f.value+"? Spune da sau nu."');
 r(v,'    const v=helper.confirmationValue(value,state.pending?.value);',`    if(value.length>0&&value.length<=5&&value.every(x=>helper.normalizeVoice(x)==="nu")){
      dispatch({type:"voice-reject",...match(),explicit:true});return;
    }
    const v=helper.confirmationValue(value,state.pending?.value);`);
 r(v,'for(const x of [parakeet,local,service,importParakeet,restoreParakeet,label,diag,typed,review,ime,limits])settings.appendChild(x);',`const engine=node("select");engine.id="spark-stt-engine";engine.setAttribute("aria-label","Motor de recunoaștere");
for(const [value,title] of [["auto","Automat offline"],["parakeet","Parakeet offline"],["local","Android local"]]){const opt=node("option",title);opt.value=value;engine.appendChild(opt);}
try{const stored=localStorage.getItem("spark-v118-stt-preference");if(["auto","parakeet","local"].includes(stored))engine.value=stored;}catch(_){}
engine.onchange=()=>{halt("Motor selectat · "+engine.selectedOptions[0].textContent);try{localStorage.setItem("spark-v118-stt-preference",engine.value);}catch(_){}};
for(const x of [engine,importParakeet,restoreParakeet,label,typed,review,ime,limits])settings.appendChild(x);`);
 r(v,'Întreruperea vocală experimentală oprește citirea; răspunde când apare Te ascult.','Citire și ascultare pe rând. Întreruperea automată este amânată până la validarea offline.');
 r(v,'hands.onclick=()=>choose("auto");','hands.onclick=()=>choose(engine.value);');
 r(v,'hands.disabled=parakeet.disabled=local.disabled=service.disabled=state.enabled||armed||!c||c.submitted;','hands.disabled=state.enabled||armed||armingQuestion!==null||!c||c.submitted;engine.disabled=state.enabled||armed||armingQuestion!==null;tts.refreshRead?.();');
 r(v,'window.AnreUnifiedVoice={startHandsFree:()=>{if(!state.enabled&&!armed)choose("auto");},','window.AnreUnifiedVoice={isActive:()=>state.enabled||armed||armingQuestion!==null,startHandsFree:()=>{if(!state.enabled&&!armed&&armingQuestion===null)choose(engine.value);},');
 r(v,'window.SparkZen?.voiceState(state.enabled||armed);','window.SparkZen?.voiceState(state.enabled||armed||armingQuestion!==null);');
 r(v,'typedPending=null;armingQuestion=c.key;tts.cancel();bridge.arm(mode);','typedPending=null;armingQuestion=c.key;tts.cancel();refresh();bridge.arm(mode);');
 r(v,'  if(kind==="disarmed"){if(state.enabled||armed)halt("Sesiune închisă de Android.",true);return;}','  if(kind==="arm-rejected"){if(armingQuestion!==null)halt(String(value),true);return;}\n  if(kind==="disarmed"){if(state.enabled||armed||armingQuestion!==null)halt("Sesiune închisă de Android.",true);return;}');
 r(v,'    armed=true;dispatch({type:"foreground",value:true});','    armed=true;armingQuestion=null;dispatch({type:"foreground",value:true});');
 r(v,'typed.onfocus=()=>{if(state.enabled||armed)halt(','typed.onfocus=()=>{if(state.enabled||armed||armingQuestion!==null)halt(');
 r(v,'if(!state.enabled){refresh();return;}','if(!state.enabled){if(armingQuestion!==null&&(!c||c.key!==armingQuestion||c.submitted)){halt("Întrebarea s-a schimbat înainte de pornire.");return;}refresh();return;}');
 // Explicit read rejection prevents a silent 120 s UI wait while another engine owns audio.
 r(nv,'if(!eligible()||id==null||!id.matches("nv-[0-9]+-[0-9]+-[0-9]+")||id.length()>100)return;','if(id==null||!id.matches("nv-[0-9]+-[0-9]+-[0-9]+")||id.length()>100)return;if(!eligible()){emit(id,"error");return;}');
 // Manual speaker button: start/stop, reads feedback if already submitted.
 r(n,'return {start,stop,event};','return {start,stop,event,isActive:()=>active!==null};');
 r(n,'function update(){const s=snapshot();read.disabled=!available||!s;feedback.disabled=!available||!s?.submitted;}','function update(){const s=snapshot();read.disabled=!available||!s||!!window.AnreUnifiedVoice?.isActive();feedback.disabled=!available||!s?.submitted;read.setAttribute("aria-pressed",String(c.isActive()));read.setAttribute("aria-label",c.isActive()?"Oprește citirea":s?.submitted?"Citește feedback":"Citește întrebarea");read.title=read.getAttribute("aria-label");}');
 r(n,'t=>{status.textContent=t;},undefined,undefined,ok=>','t=>{status.textContent=t;update();},undefined,undefined,ok=>');
 r(n,'window.AnreNaturalVoice={ui:{panel,settings:advanced,read,stop,status,voice},','window.AnreNaturalVoice={refreshRead:update,ui:{panel,settings:advanced,read,stop,status,voice},');
 r(n,'read.onclick=()=>{window.AnreUnifiedVoice?.stop();c.start(core.plan(snapshot()),Number(speed.value),voice.value);};','read.onclick=()=>{if(window.AnreUnifiedVoice?.isActive())return;if(c.isActive()){c.stop();return;}const q=snapshot();c.start(core.plan(q,q?.submitted?"feedback":"question"),Number(speed.value),voice.value);};');
 r(z,'const voice=section("Voce","Configurare automată. După instalare, vocea locală funcționează offline.");','const voice=section("Voce offline","Configurează modelele o dată, apoi testează recunoașterea.");');
 r(z,'const sound=advanced("Preferințe voce"),technical=advanced("Opțiuni tehnice");','const sound=advanced("Preferințe voce"),technical=advanced("Import manual și depanare");');
 r(z,'if(child.tagName==="SELECT"){const label=child===ui.voice?"Voce":"Viteză";sound.stack.appendChild(field(label,child));customPicker(child,label);continue;}','if(child.tagName==="SELECT"){const isEngine=child.id==="spark-stt-engine",label=isEngine?"Recunoaștere":child===ui.voice?"Voce":"Viteză";(isEngine?voice:sound.stack).appendChild(field(label,child));customPicker(child,label);continue;}');
 r(z,' technical.stack.appendChild(child);',' if(["Verifică vocea","Citește feedback","Verifică model TTS","Verifică model STT"].includes(child.textContent))continue;\n technical.stack.appendChild(child);');
 r(z,'ui.stop.textContent="STOP";','ui.stop.hidden=true;');
 r(z,'voice.appendChild(voiceDiagnostic);','voice.appendChild(voiceDiagnostic);\nconst testRead=makeButton("Testează citirea",()=>{window.AnreUnifiedVoice?.stop();window.AnreNaturalVoice?.cancel();voiceDiagnostic.textContent="Test TTS în curs…";window.AnreNaturalVoice?.sessionPrompt("Aceasta este o probă locală de voce SPARK.",ok=>{voiceDiagnostic.textContent=ok?"Citirea s-a terminat. Confirmă că ai auzit vocea.":"Citire indisponibilă. Verifică vocea offline și modelele.";});});testRead.id="spark-test-tts";voice.appendChild(testRead);');
 r(z," mic:'<rect"," speaker:'<path d=\"M3 9h4l5-4v14l-5-4H3zM16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12\"/>',\n mic:'<rect");
 r(z,'const back=decorate(makeButton("",()=>show("home")),"home","Acasă");back.id="sapphire-pause";wrap.querySelector(".header").insertBefore(back,tools);',`ui.read.id="sapphire-speaker";ui.read.style.cssText="";ui.read.textContent="";ui.read.appendChild(icon("speaker"));ui.read.setAttribute("aria-label","Citește întrebarea");wrap.querySelector(".header").insertBefore(ui.read,mic);`);
 r(z,' mic.hidden=page==="settings"||page==="progress";',' ui.read.hidden=page!=="study"||!active;\n mic.hidden=page==="settings"||page==="progress";');
 r(z,'const settingsShortcut=makeButton("⚙",()=>show("settings"));settingsShortcut.id="zen-study-settings";settingsShortcut.setAttribute("aria-label","Setări");wrap.querySelector(".header").insertBefore(settingsShortcut,tools);','// Bottom navigation is the only home/settings navigation.');
 f[css]+="\n.sapphire #sapphire-speaker{order:2;flex:0 0 46px;min-height:46px;width:46px;padding:8px;display:grid;place-items:center;color:var(--accent);background:var(--glass-solid)}\n.sapphire #sapphire-speaker[aria-pressed=true]{border:2px solid var(--good);color:var(--good)}\n";
 r(test,"check(s.includes('if(diagnostic){diagnostic=false;armed=false;emit(\"diagnostic\"'));","check(s.includes('if(diagnostic){\\n            diagnostic=false;armed=false;')&&s.includes('emit(\"diagnostic\",\"\",(pass?'));");
 r(test,"check(e.includes('3L*1024*1024*1024'));","check(e.includes('VoiceMemoryPolicy.admit'));");
 return f;
}
module.exports={transform,pins};
if(require.main===module){
 const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
 const checkout=process.argv[2];if(!checkout)throw Error("supply disposable checkout");
 const blob=s=>crypto.createHash("sha1").update("blob "+Buffer.byteLength(s)+"\0").update(s).digest("hex");
 const f={};for(const [p,sha] of Object.entries(pins)){const raw=fs.readFileSync(path.join(checkout,p),"utf8");if(blob(raw)!==sha)throw Error("Frozen source mismatch: "+p);f[p]=raw;}
 const priorPath=path.join(checkout,rec,"v117-candidate/prepare_overlay.cjs");
 if(blob(fs.readFileSync(priorPath,"utf8"))!=="6d12ec3a9accb4662d8868d90a28dc43a6f99778")throw Error("prior transform mismatch");
 const out=transform(f,require(priorPath));
 for(const [p,s] of Object.entries(out)){if(/\.c?js$/.test(p))new Function(s);}
 for(const [p,s] of Object.entries(out))fs.writeFileSync(path.join(checkout,p),s);
 console.log("V118_RECOVERY_OVERLAY=GENERATED; NATIVE_NOT_COMPILED");
}
