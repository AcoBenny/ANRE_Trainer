package ro.spark.memory;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.pm.PackageManager;
import android.os.Build;
import android.speech.SpeechRecognizer;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import ro.spark.memory.stt.lab.AndroidSpeechProbe;
import ro.spark.memory.stt.lab.ParakeetCapture;
import ro.spark.memory.stt.lab.BargeMonitor;
import ro.spark.memory.neural.lab.ParakeetEntry;

/** Native foreground interlock; only explicit native consent arms a session.
 * The WebView owns neither microphone permission nor online consent.
 */
final class UnifiedSpeech implements AndroidSpeechProbe.Sink {
    private final Activity host;
    private final WebView web;
    private final String home;
    private final NaturalVoice tts;
    private final AndroidSpeechProbe probe;
    private final ParakeetCapture parakeet;
    private final ParakeetEntry parakeetEntry;
    private final BargeMonitor barge;
    private String readingId;private boolean keepWarm;
    private boolean useParakeet,inputPreparing;
    private long generation;
    private boolean foreground, closed, armed, strict, setupBlocked;
    private String active;
    private AlertDialog consent;
    UnifiedSpeech(Activity host,WebView web,String home,NaturalVoice tts) {
        this.host=host;this.web=web;this.home=home;this.tts=tts;
        probe=new AndroidSpeechProbe(host,this);barge=new BargeMonitor(host);
        parakeetEntry=new ParakeetEntry(host,message->emit("status","",message));
        parakeet=new ParakeetCapture(host,this,parakeetEntry,this::syncInput);
        web.addJavascriptInterface(new Bridge(),"SparkUnified");
    }
    private boolean local(){return !closed&&home.equals(web.getUrl());}
    private boolean eligible(){return local()&&foreground&&!setupBlocked;}
    boolean canConfigure(){return local()&&foreground&&!setupBlocked&&parakeetEntry.canConfigure();}
    boolean canRestoreSetup(){return eligible()&&!draining()&&!armed&&parakeetEntry.canConfigure();}
    void restoreSetup(){if(canRestoreSetup())parakeetEntry.restore();}
    boolean setupDraining(){return draining();}
    void syncSetupInput(){syncInput();}
    void blockSetup(boolean b){setupBlocked=b;if(b)disarm();}
    private void emit(String event,String id,Object value){
        if(!local())return;
        String payload=value instanceof JSONArray?value.toString():JSONObject.quote(String.valueOf(value));
        web.evaluateJavascript("window.AnreUnifiedVoice&&window.AnreUnifiedVoice.nativeEvent("+JSONObject.quote(event)+","+JSONObject.quote(id==null?"":id)+","+payload+")",null);
    }
    void inject(){
        if(!local())return;
        try(InputStream in=host.getAssets().open("voice_unified.js");ByteArrayOutputStream out=new ByteArrayOutputStream()){
            byte[] buf=new byte[4096];int n;while((n=in.read(buf))!=-1){if(out.size()+n>131072)return;out.write(buf,0,n);}
            web.evaluateJavascript(out.toString(StandardCharsets.UTF_8.name()),null);
        }catch(Exception ignored){}
    }
    void foreground(boolean value){foreground=value;probe.foreground(value);parakeet.foreground(value);parakeetEntry.foreground(value);if(!value)disarm();}
    private boolean draining(){return inputPreparing||parakeet.isBusy();}
    private void syncInput(){tts.inputActive(active!=null||draining());}
    void disarm(){
        ++generation;armed=false;active=null;readingId=null;barge.stop(null);
        if(keepWarm){parakeet.cancel();parakeet.releaseWarm();keepWarm=false;parakeetEntry.setWarm(false);}tts.sessionFast(false);
        if(consent!=null){consent.dismiss();consent=null;}
        probe.cancel();parakeet.cancel();syncInput();emit("disarmed","","");
    }
    void close(){disarm();closed=true;probe.close();barge.close();parakeet.close();web.removeJavascriptInterface("SparkUnified");}
    boolean result(int request,int result,android.content.Intent data){return parakeetEntry.result(request,result,data);}
    private void arm(String mode,String voice){
        if(!eligible()||armed||consent!=null)return;
        if(draining()){emit("status","","Motorul vocal se eliberează. Reîncearcă după oprire.");return;}
        if("auto".equals(mode)){arm(parakeet.available()?"parakeet":"local",voice);return;}
        if(!"local".equals(mode)&&!"service".equals(mode)&&!"parakeet".equals(mode))return;
        boolean wantParakeet="parakeet".equals(mode);
        if(wantParakeet&&!parakeet.available()){emit("status","","Parakeet: runtime, model sau memorie indisponibile; microfonul rămâne oprit.");return;}
        boolean wantLocal="local".equals(mode)||wantParakeet;
        if(wantLocal&&!wantParakeet&&(Build.VERSION.SDK_INT<31||!SpeechRecognizer.isOnDeviceRecognitionAvailable(host))){
            emit("status","","Motor local indisponibil. Configurează Parakeet din Setări; nu se trece online automat.");return;}
        if(!wantLocal&&!SpeechRecognizer.isRecognitionAvailable(host)){
            emit("status","","Serviciu Android indisponibil.");return;}
        if(host.checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED){
            emit("status","","Acordă permisiunea, apoi pornește din nou.");
            host.requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO},72);return;}
        consent=new AlertDialog.Builder(host).setTitle("Hands-free experimental")
            .setMessage(wantLocal?"Pornește sesiuni locale succesive de recunoaștere vocală. Motorul și limba nu sunt încă validate fizic. STOP oprește sesiunea.":"Serviciul Android poate trimite vocea către servere externe. Ești de acord pentru această sesiune experimentală? STOP sau ieșirea din aplicație retrag acordul.")
            .setNegativeButton("Renunță",null).setPositiveButton("Pornește",(d,w)->{
                if(!eligible()||host.checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED)return;
                strict=wantLocal;useParakeet=wantParakeet;armed=true;boolean fast=tts.hasFastVoice()&&!tts.prefersNeural(voice);tts.sessionFast(fast);keepWarm=wantParakeet&&fast;parakeetEntry.setWarm(keepWarm);emit("armed","",useParakeet?"parakeet":strict?"local":"service");
            }).create();
        consent.setOnDismissListener(d->consent=null);
        consent.show();
    }
    private void watchReading(String id){
        if(!eligible()||!armed||!useParakeet||active!=null||id==null||!id.matches("read-[0-9]+-[0-9]+"))return;
        readingId=id;final long epoch=generation;
        barge.start(()->{
            if(!eligible()||!armed||epoch!=generation||!id.equals(readingId)||!tts.reading())return;
            readingId=null;
            // Publish identity before cancellation callback; detector samples are never recognized.
            emit("barge",id,"Răspunde când apare Te ascult");tts.interruptReading();
        },()->{if(id.equals(readingId))emit("status","","Întrerupere vocală indisponibilă · STOP rămâne activ.");});
    }
    private void listen(String id){
        if(!eligible()||!armed||active!=null||draining()||id==null||!id.matches("hf-[0-9]+-[0-9]+")||id.length()>100){emit("error",id,"NOT_ARMED_OR_BUSY");return;}
        active=id;inputPreparing=true;final long attempt=++generation;readingId=null;
        barge.stop(()->{
        if(attempt!=generation||!id.equals(active)||!eligible()||!armed){inputPreparing=false;syncInput();return;}
        tts.prepareInput(ok->{
            inputPreparing=false;
            if(attempt!=generation||!id.equals(active)||!eligible()||!armed){syncInput();return;}
            if(!ok){active=null;++generation;syncInput();emit("error",id,"TTS_RELEASE_FAILED");return;}
            boolean accepted=useParakeet?parakeet.start(id,"ro-RO"):probe.start(id,"ro-RO",strict,!strict);
            if(!accepted&&id.equals(active)){active=null;++generation;syncInput();emit("error",id,"START_REJECTED");}
        });
        });
    }
    @Override public void state(String id,String state){
        if(!id.equals(active))return;
        if("STARTING".equals(state)||"LISTENING".equals(state)||"PROCESSING".equals(state)){emit("state",id,state);return;}
        active=null;++generation;syncInput();emit("error",id,state);
    }
    @Override public void partial(String id,String text){if(id.equals(active))emit("partial",id,text);}
    @Override public void result(String id,ArrayList<String> values,float[] confidence){
        if(!id.equals(active))return;
        active=null;++generation;syncInput();
        JSONArray a=new JSONArray();for(String v:values)a.put(v);emit("final",id,a);
    }
    private final class Bridge {
        @JavascriptInterface public void importParakeet(){host.runOnUiThread(()->{if(eligible()){disarm();if(draining())emit("status","","Așteaptă eliberarea motorului înainte de import.");else parakeetEntry.choose();}});}
        @JavascriptInterface public void restoreParakeet(){host.runOnUiThread(()->{if(eligible()){disarm();if(draining())emit("status","","Așteaptă eliberarea motorului înainte de verificare.");else parakeetEntry.restore();}});}
        @JavascriptInterface public void arm(String mode,String voice){host.runOnUiThread(()->UnifiedSpeech.this.arm(mode,voice));}
        @JavascriptInterface public void watchReading(String id){host.runOnUiThread(()->UnifiedSpeech.this.watchReading(id));}
        @JavascriptInterface public void listen(String id){host.runOnUiThread(()->UnifiedSpeech.this.listen(id));}
        @JavascriptInterface public void cancelAttempt(){host.runOnUiThread(()->{++generation;active=null;readingId=null;barge.stop(null);probe.cancel();parakeet.cancel();syncInput();});}
        @JavascriptInterface public void stop(){host.runOnUiThread(UnifiedSpeech.this::disarm);}
    }
}
