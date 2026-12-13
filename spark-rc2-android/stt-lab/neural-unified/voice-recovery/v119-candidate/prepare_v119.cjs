"use strict";
const lab="spark-rc2-android/stt-lab/neural-unified/",rec="spark-rc2-android/stt-lab/neural-unified/voice-recovery/";
function transform(f){
 const a=lab+"zen-ui/SmartVoiceSetup.java",b=rec+"build_v118.sh";
 const original=f[a];
 function r(p,x,y){if(f[p].split(x).length!==2)throw Error("anchor "+p+" "+x.slice(0,120));f[p]=f[p].replace(x,y);}
 r(a,"private boolean foreground,closed,busy,restored;private AlertDialog dialog;",`private boolean foreground,closed,busy,restored;
    private final SetupDialogFlow<AlertDialog> dialogs=new SetupDialogFlow<>();
    // The click listener only records intent. OnDismiss is the sole handoff point.
    private void advance(DialogInterface owner,Runnable next){
        if(closed||busy||!foreground||!dialogs.queue(owner,next))return;
        owner.dismiss();
    }
    private boolean openDialog(AlertDialog d){
        dialogs.open(d);
        d.setOnDismissListener(owner->{
            Runnable next=dialogs.dismissed(owner);
            if(next!=null&&!closed&&!busy&&foreground){
                try{next.run();}catch(RuntimeException e){notice("Configurarea nu poate continua. Deschide din nou Setări voce.");}
            }
        });
        try{d.show();return true;}catch(RuntimeException e){dialogs.reset();notice("Fereastra de configurare nu poate fi deschisă.");return false;}
    }
    private void closeDialogs(){AlertDialog old=dialogs.reset();if(old!=null)old.dismiss();}
    private void requestCancel(AtomicBoolean token){
        if(closed||!busy||cancel!=token)return;
        token.set(true);notice("Anulare cerută. Aștept oprirea operației; fișierele verificate se păstrează.");
    }
    private boolean available(){
        if(closed||!foreground)return false;
        if(busy){notice("Configurare în curs. Verifică progresul sau anulează operația.");return false;}
        if(dialogs.current()!=null||selectingLibrary){notice("Finalizează fereastra deschisă.");return false;}
        return true;
    }`);
 r(a,"void foreground(boolean b){foreground=b;if(!b){cancel.set(true);if(dialog!=null)dialog.dismiss();}else restoreLocal();}","void foreground(boolean b){foreground=b;if(!b){cancel.set(true);closeDialogs();}else restoreLocal();}");
 r(a,"boolean canOpenDiagnostic(){return foreground&&!closed&&!busy&&dialog==null;}","boolean canOpenDiagnostic(){return foreground&&!closed&&!busy&&dialogs.current()==null&&!selectingLibrary;}");
 r(a,"if(closed||busy||!foreground||dialog!=null||selectingLibrary)return;","if(!available())return;");
 r(a,"if(closed||busy||!foreground||dialog!=null)return;","if(!available())return;");
 r(a,"if(closed||busy||!foreground||dialog!=null||selectingLibrary||!accepted(host))return;","if(!available())return;\n        if(!accepted(host)){notice(\"Acceptă licența înainte de configurare.\");return;}");
 r(a,"if(closed||busy||!foreground||dialog!=null||!accepted(host))return;","if(!available())return;\n        if(!accepted(host)){notice(\"Acceptă licența înainte de descărcare.\");return;}");
 r(a,"ui.post(()->chooseLibraryAction(terms));","advance(d,()->chooseLibraryAction(terms));");
 r(a,"dialog=consent;consent.setOnDismissListener(d->{if(dialog==consent)dialog=null;});consent.show();","openDialog(consent);");
 r(a,".setItems(actions,(d,w)->ui.post(()->{",".setItems(actions,(d,w)->advance(d,()->{");
 r(a,"dialog=menu;menu.setOnDismissListener(d->{if(dialog==menu)dialog=null;});menu.show();","openDialog(menu);");
 r(a,'.setNeutralButton("Licență",(d,w)->ui.post(()->showLicense(terms)))','.setNeutralButton("Licență",(d,w)->advance(d,()->showLicense(terms)))');
 r(a,"if(foreground&&!closed&&!busy)ui.post(()->begin(approved));","advance(d,()->begin(approved));");
 r(a,"dialog=select;select.setOnDismissListener(d->{if(dialog==select)dialog=null;});select.show();","openDialog(select);");
 r(a,"if(closed||busy||!foreground||!accepted(host)||!tts.canConfigure()||!speech.canConfigure())return;",`if(!available())return;
        if(!accepted(host)){notice("Acceptă licența înainte de configurare.");return;}
        if(!tts.canConfigure()||!speech.canConfigure()){notice("Motorul vocal este ocupat sau verifică modelele. Oprește vocea și reîncearcă.");return;}`);
 r(a,'.setNegativeButton("Anulează",(d,w)->token.set(true))','.setNegativeButton("Anulează",(d,w)->requestCancel(token))');
 r(a,'p.setOnCancelListener(d->token.set(true));p.setOnDismissListener(d->{if(dialog==p)dialog=null;});dialog=p;p.show();','p.setOnCancelListener(d->requestCancel(token));\n        if(!openDialog(p)){finish(token,"Fereastra de progres nu poate fi afișată. Nu am pornit descărcarea.");return;}');
 r(a,'tts.prepareInput(ok->{if(!ok){finish(token,"Motorul vocal nu s-a eliberat.");return;}drain(token,mode,0);});',`ui.postDelayed(()->{if(!closed&&busy&&cancel==token&&!token.get()&&waitingForTts)update(token,"Aștept eliberarea motorului de citire. Poți anula.");},10000);
        waitingForTts=true;
        try{tts.prepareInput(ok->{
            if(closed||!busy||cancel!=token||!waitingForTts)return;
            waitingForTts=false;
            if(token.get()||!foreground){finish(token,"Configurare întreruptă");return;}
            if(!ok){finish(token,"Motorul vocal nu s-a eliberat.");return;}
            drain(token,mode,0);
        });}catch(RuntimeException e){waitingForTts=false;finish(token,"Pregătirea motorului vocal a eșuat.");}`);
 r(a,"private AtomicBoolean cancel=new AtomicBoolean();","private AtomicBoolean cancel=new AtomicBoolean();\n    private boolean waitingForTts;");
 r(a,"if(closed||t.get()||!foreground){finish(t,\"Configurare întreruptă\");return;}","if(closed||!busy||cancel!=t)return;\n        if(t.get()||!foreground){finish(t,\"Configurare întreruptă\");return;}");
 r(a,"final Uri selected=libraryUri();worker.execute(()->run(t,mode,selected));",`final Uri selected=libraryUri();
        update(t,"Verific modele locale și biblioteca înainte de orice descărcare…");
        try{worker.execute(()->run(t,mode,selected));}catch(RuntimeException e){finish(t,"Workerul de configurare nu a pornit.");}`);
 r(a,"private void update(AtomicBoolean t,String value){ui.post(()->{if(!closed&&busy&&cancel==t){button.setText(value);if(dialog!=null)dialog.setMessage(value);}});}",`private void update(AtomicBoolean t,String value){ui.post(()->{
        if(!closed&&busy&&cancel==t&&!t.get()){
            button.setText(value);statusSink.accept(value);
            AlertDialog active=dialogs.current();if(active!=null)active.setMessage(value);
        }
    });}`);
 r(a,'String result="Modele verificate și instalate";','String result="Modele verificate și instalate";String stage="Bibliotecă locală";');
 r(a,'update(t,"Lipsesc "+missingBytes+" bytes; restul se reutilizează.");','update(t,"Lipsesc "+(missingBytes/1000000.0)+" MB; restul se reutilizează.");');
 r(a,'ModelStore store=pack.store(files);\n                try{','stage="Verificare "+pack.id();\n                ModelStore store=pack.store(files);\n                try{');
 r(a,'final long previous=done;\n                final Map<String,Long> completed=new HashMap<>();','final long previous=done;\n                stage="Pregătire "+pack.id();\n                final long[] lastUi={0};\n                final Map<String,Long> completed=new HashMap<>();');
 r(a,'update(t,"Pregătire voce · "+Math.min(99,100*sum/totalBytes)+"% · "+(sum/1000000)+" / "+(totalBytes/1000000)+" MB");',`long now=SystemClock.elapsedRealtime();
                        if(n==total||now-lastUi[0]>=250){
                            lastUi[0]=now;
                            update(t,pack.id()+" · "+name+" · "+Math.min(99,100*sum/totalBytes)+"% · "+(sum/1000000)+" / "+(totalBytes/1000000)+" MB verificate/pregătite");
                        }`);
 r(a,'store.repair(source,t::get);store.verified(t::get);if(library!=null)ModelLibrary.sync(files,pack,library,t::get);','store.repair(source,t::get);stage="Verificare finală "+pack.id();update(t,stage+" · SHA-256");store.verified(t::get);if(library!=null){stage="Backup "+pack.id();update(t,stage);ModelLibrary.sync(files,pack,library,t::get);}');
 r(a,'}catch(Exception e){result=t.get()?"Configurare întreruptă · reia când dorești":e instanceof IOException?e.getMessage():"Configurare nereușită";}','}catch(Exception e){result=t.get()?"Configurare întreruptă · reia când dorești":stage+" · "+(e instanceof IOException&&e.getMessage()!=null?e.getMessage():"Eroare de configurare ("+e.getClass().getSimpleName()+")");}');
 r(a,'busy=false;if(dialog!=null){dialog.dismiss();dialog=null;}','busy=false;waitingForTts=false;closeDialogs();');
 r(a,'void close(){closed=true;cancel.set(true);if(dialog!=null)dialog.dismiss();ui.removeCallbacksAndMessages(null);}','void close(){closed=true;cancel.set(true);closeDialogs();ui.removeCallbacksAndMessages(null);}');
 // Protect existing progress and TTS: no edits to NaturalVoice, UnifiedSpeech, catalog or WebView.
 r(b,'cp "$PREV/"{MainActivity,SmartVoiceSetup,DownloadNetworkPolicy}.java "$tmp/app/src/main/java/ro/spark/memory/"','cp "$PREV/"{MainActivity,SmartVoiceSetup,DownloadNetworkPolicy}.java "$tmp/app/src/main/java/ro/spark/memory/"\ncp "$REC/v119-candidate/SetupDialogFlow.java" "$tmp/app/src/main/java/ro/spark/memory/"');
 r(b,'java -cp "$tmp/fixtures" ro.spark.memory.neural.lab.VoiceMemoryPolicy','java -cp "$tmp/fixtures" ro.spark.memory.neural.lab.VoiceMemoryPolicy\njavac --release 8 -d "$tmp/fixtures" "$REC/v119-candidate/"{SetupDialogFlow,SetupDialogFlowTest}.java\njava -cp "$tmp/fixtures" ro.spark.memory.SetupDialogFlowTest');
 f[b]=f[b].replaceAll("ro.spark.memory.rc3.voiceneural.sapphire.v118","ro.spark.memory.rc3.voiceneural.sapphire.v119").replaceAll("versionCode 118","versionCode 119").replaceAll("versionCode='118'","versionCode='119'").replaceAll("1.0-rc3-adaptive-voice-v118","1.0-rc3-voice-setup-v119").replaceAll("SPARK-v118-adaptive-voice.apk","SPARK-v119-voice-setup.apk");
 if(f[a]===original)throw Error("no setup delta");
 return f;
}
module.exports={transform};
if(require.main===module){
 const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
 const checkout=process.argv[2];if(!checkout)throw Error("supply disposable checkout after v118 generators and library overlay");
 const blob=s=>crypto.createHash("sha1").update("blob "+Buffer.byteLength(s)+"\0").update(s).digest("hex");
 const pins={"prepare_v118.cjs":"e6751f14f0390c0500fe1ceb0d0b9078c13a4dc0","prepare_build_v118.cjs":"e93740d64d880c44907abf36534fe4653aacfca4","prepare_library.cjs":"45be582b8f5d254b988ae7d665f0dcc636450699"};
 for(const [p,sha] of Object.entries(pins)){const raw=fs.readFileSync(path.join(checkout,rec,"v118-candidate",p),"utf8");if(blob(raw)!==sha)throw Error("unexpected v118 generator "+p);}
 const paths=[lab+"zen-ui/SmartVoiceSetup.java",rec+"build_v118.sh"];
 const f={};for(const p of paths)f[p]=fs.readFileSync(path.join(checkout,p),"utf8");
 const out=transform(f);
 fs.writeFileSync(path.join(checkout,paths[0]),out[paths[0]]);
 fs.writeFileSync(path.join(checkout,rec,"build_v119.sh"),out[paths[1]]);
 console.log("V119_VOICE_SETUP_OVERLAY=GENERATED; ANDROID_NOT_COMPILED");
}
