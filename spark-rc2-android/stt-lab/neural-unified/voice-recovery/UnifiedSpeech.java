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
    private boolean useParakeet,inputPreparing,diagnostic;private long diagnosticSeq;
    private long generation;
    private boolean foreground, closed, armed, strict, setupBlocked;
    private String active;
    private AlertDialog consent;
    UnifiedSpeech(Activity host,WebView web,String home,NaturalVoice tts) {
        this.host=host;this.web=web;this.home=home;this.tts=tts;
        probe=new AndroidSpeechProbe(host,this);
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
        ++generation;armed=false;active=null;boolean wasDiagnostic=diagnostic;diagnostic=false;if(wasDiagnostic)emit("diagnostic","","Test oprit.");
        if(consent!=null){consent.dismiss();consent=null;}
        probe.cancel();parakeet.cancel();syncInput();emit("disarmed","","");
    }
    void close(){disarm();closed=true;probe.close();parakeet.close();web.removeJavascriptInterface("SparkUnified");}
    boolean result(int request,int result,android.content.Intent data){return parakeetEntry.result(request,result,data);}
    private void arm(String mode){arm(mode,false);}
    private void arm(String mode,boolean test){
        if(!eligible()||armed||consent!=null){if(test)emit("diagnostic","","Test indisponibil: motor ocupat sau aplicație în fundal.");return;}
        if(draining()){emit("status","","Motorul vocal se eliberează. Reîncearcă după oprire.");return;}
        if("auto".equals(mode))mode=parakeet.available()?"parakeet":"local";
        if(test)emit("diagnostic","",parakeetEntry.readiness()+" · MIC_PERMISSION="+(host.checkSelfPermission(Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED));
        if(!"local".equals(mode)&&!"service".equals(mode)&&!"parakeet".equals(mode))return;
        boolean wantParakeet="parakeet".equals(mode);
        if(wantParakeet&&!parakeet.available()){emit("status","",parakeetEntry.readiness());return;}
        boolean wantLocal="local".equals(mode)||wantParakeet;
        if(wantLocal&&!wantParakeet&&(Build.VERSION.SDK_INT<31||!SpeechRecognizer.isOnDeviceRecognitionAvailable(host))){
            emit("status","",parakeetEntry.readiness()+" · Android strict local indisponibil; nu se trece online.");return;}
        if(!wantLocal&&!SpeechRecognizer.isRecognitionAvailable(host)){
            emit("status","","Serviciu Android indisponibil.");return;}
        if(host.checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED){
            emit("status","","Acordă permisiunea, apoi pornește din nou.");
            host.requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO},72);return;}
        consent=new AlertDialog.Builder(host).setTitle(test?"Test recunoaștere offline":"Hands-free experimental")
            .setMessage(wantLocal?"Pornește sesiuni locale succesive de recunoaștere vocală. Motorul și limba nu sunt încă validate fizic. STOP oprește sesiunea.":"Serviciul Android poate trimite vocea către servere externe. Ești de acord pentru această sesiune experimentală? STOP sau ieșirea din aplicație retrag acordul.")
            .setNegativeButton("Renunță",null).setPositiveButton("Pornește",(d,w)->{
                if(!eligible()||host.checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED)return;
                strict=wantLocal;useParakeet=wantParakeet;armed=true;diagnostic=test;if(test){emit("diagnostic","","Pregătire microfon · spune Varianta A.");listen("hf-"+(++diagnosticSeq)+"-0");}else emit("armed","",useParakeet?"parakeet":strict?"local":"service");
            }).create();
        consent.setOnDismissListener(d->consent=null);
        consent.show();
    }
    private void listen(String id){
        if(!eligible()||!armed||active!=null||draining()||id==null||!id.matches("hf-[0-9]+-[0-9]+")||id.length()>100){emit("error",id,"NOT_ARMED_OR_BUSY");return;}
        active=id;inputPreparing=true;final long attempt=++generation;
        tts.prepareInput(ok->{
            inputPreparing=false;
            if(attempt!=generation||!id.equals(active)||!eligible()||!armed){syncInput();return;}
            if(!ok){active=null;++generation;syncInput();terminalError(id,"TTS_RELEASE_FAILED");return;}
            boolean accepted=useParakeet?parakeet.start(id,"ro-RO"):probe.start(id,"ro-RO",strict,!strict);
            if(!accepted&&id.equals(active)){active=null;++generation;syncInput();terminalError(id,"START_REJECTED · "+parakeetEntry.readiness());}
        });
    }
    private void terminalError(String id,String reason){if(diagnostic){diagnostic=false;armed=false;emit("diagnostic","","STT: "+reason);}else emit("error",id,reason);}
    @Override public void state(String id,String state){
        if(!id.equals(active))return;
        if("STARTING".equals(state)||"LISTENING".equals(state)||"PROCESSING".equals(state)){if(diagnostic)emit("diagnostic","",state.equals("LISTENING")?"MIC_OPEN · vorbește acum":state.equals("PROCESSING")?"INFERENCE_RUNNING":"MIC_STARTING");else emit("state",id,state);return;}
        active=null;++generation;syncInput();terminalError(id,state);
    }
    @Override public void partial(String id,String text){if(id.equals(active))emit("partial",id,text);}
    @Override public void result(String id,ArrayList<String> values,float[] confidence){
        if(!id.equals(active))return;
        active=null;++generation;syncInput();
        if(diagnostic){diagnostic=false;armed=false;emit("diagnostic","","STT_OK · "+(values.isEmpty()?"":values.get(0)));return;}
        JSONArray a=new JSONArray();for(String v:values)a.put(v);emit("final",id,a);
    }
    private final class Bridge {
        @JavascriptInterface public void importParakeet(){host.runOnUiThread(()->{if(eligible()){disarm();if(draining())emit("status","","Așteaptă eliberarea motorului înainte de import.");else parakeetEntry.choose();}});}
        @JavascriptInterface public void restoreParakeet(){host.runOnUiThread(()->{if(eligible()){disarm();if(draining())emit("status","","Așteaptă eliberarea motorului înainte de verificare.");else parakeetEntry.restore();}});}
        @JavascriptInterface public void testLocal(){host.runOnUiThread(()->UnifiedSpeech.this.arm("parakeet",true));}
        @JavascriptInterface public void arm(String mode){host.runOnUiThread(()->UnifiedSpeech.this.arm(mode));}
        @JavascriptInterface public void listen(String id){host.runOnUiThread(()->UnifiedSpeech.this.listen(id));}
        @JavascriptInterface public void cancelAttempt(){host.runOnUiThread(()->{++generation;active=null;probe.cancel();parakeet.cancel();syncInput();});}
        @JavascriptInterface public void stop(){host.runOnUiThread(UnifiedSpeech.this::disarm);}
    }
}
