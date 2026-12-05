package ro.spark.memory.stt.lab;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import java.util.ArrayList;

/** Foreground single-utterance lab adapter; no automatic restart or answer submission.
 * Host owns consent, runtime permission UI, exclusive TTS/STT turn and question identity.
 * All public methods run on the main thread. No audio or transcript persistence.
 */
public final class AndroidSpeechProbe {
    public interface Sink {
        void state(String requestId, String status);
        void partial(String requestId, String text);
        void result(String requestId, ArrayList<String> alternatives, float[] confidence);
    }
    private final Context context;
    private final Sink sink;
    private final Handler main = new Handler(Looper.getMainLooper());
    private SpeechRecognizer recognizer;
    private Runnable deadline;
    private long epoch;
    private boolean foreground, closed;
    private String active;
    public AndroidSpeechProbe(Context context, Sink sink) {
        this.context=context.getApplicationContext();
        this.sink=sink;
    }
    private void mainThread() {
        if (Looper.myLooper()!=Looper.getMainLooper()) throw new IllegalStateException("main thread required");
    }
    public void foreground(boolean value) {
        mainThread(); foreground=value;
        if(!value) cancel();
    }
    public boolean start(String id, String locale, boolean strictLocal, boolean explicitServiceConsent) {
        mainThread();
        if(closed||!foreground||active!=null||id==null||id.isEmpty()||id.length()>100) return false;
        if(!"ro-RO".equals(locale)&&!"en-US".equals(locale)) return false;
        if(!strictLocal&&!explicitServiceConsent) {sink.state(id,"CONSENT_REQUIRED");return false;}
        if(context.checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED) {
            sink.state(id,"MIC_PERMISSION_REQUIRED");return false;
        }
        try {
            if(strictLocal) {
                if(Build.VERSION.SDK_INT<31||!SpeechRecognizer.isOnDeviceRecognitionAvailable(context)) {
                    sink.state(id,"ON_DEVICE_UNAVAILABLE");return false;
                }
                recognizer=SpeechRecognizer.createOnDeviceSpeechRecognizer(context);
            } else {
                if(!SpeechRecognizer.isRecognitionAvailable(context)) {sink.state(id,"SERVICE_UNAVAILABLE");return false;}
                recognizer=SpeechRecognizer.createSpeechRecognizer(context);
            }
            final long ticket=++epoch;
            active=id;
            recognizer.setRecognitionListener(new RecognitionListener() {
                public void onReadyForSpeech(Bundle p){if(valid(ticket,id))sink.state(id,"LISTENING");}
                public void onBeginningOfSpeech(){}
                public void onRmsChanged(float rms){}
                public void onBufferReceived(byte[] buffer){}
                public void onEndOfSpeech(){if(valid(ticket,id))sink.state(id,"PROCESSING");}
                public void onError(int error){if(valid(ticket,id)){clear();sink.state(id,"RECOGNITION_ERROR_"+error);}}
                public void onResults(Bundle b){
                    if(!valid(ticket,id))return;
                    ArrayList<String> raw=b==null?null:b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                    float[] confidence=b==null?null:b.getFloatArray(SpeechRecognizer.CONFIDENCE_SCORES);
                    ArrayList<String> result=new ArrayList<>();
                    if(raw!=null)for(String text:raw){if(result.size()>=5)break;if(text!=null&&!text.trim().isEmpty()&&text.length()<=500)result.add(text);}
                    // Dropping/reordering any candidate invalidates positional scores.
                    if(raw==null||result.size()!=raw.size()||confidence==null||confidence.length!=result.size())confidence=null;
                    clear();
                    if(result.isEmpty())sink.state(id,"NO_MATCH");else sink.result(id,result,confidence);
                }
                public void onPartialResults(Bundle b){
                    if(!valid(ticket,id)||b==null)return;
                    ArrayList<String> p=b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                    if(p!=null&&!p.isEmpty()&&p.get(0)!=null&&p.get(0).length()<=500)sink.partial(id,p.get(0));
                }
                public void onEvent(int type,Bundle p){}
            });
            Intent intent=new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE,locale)
                .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS,5)
                .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS,true);
            if(strictLocal)intent.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE,true);
            deadline=()->{if(valid(ticket,id)){clear();sink.state(id,"TIMEOUT");}};
            main.postDelayed(deadline,20000);
            sink.state(id,"STARTING");
            if(!valid(ticket,id))return false;
            recognizer.startListening(intent);
            return true;
        }catch(RuntimeException e){clear();sink.state(id,"SERVICE_ERROR");return false;}
    }
    private boolean valid(long ticket,String id){return !closed&&foreground&&epoch==ticket&&id.equals(active);}
    private void clear(){
        ++epoch;active=null;
        if(deadline!=null){main.removeCallbacks(deadline);deadline=null;}
        SpeechRecognizer old=recognizer;recognizer=null;
        if(old!=null){try{old.cancel();}catch(RuntimeException ignored){}try{old.destroy();}catch(RuntimeException ignored){}}
    }
    public void cancel(){mainThread();String id=active;clear();if(id!=null)sink.state(id,"CANCELLED");}
    public void close(){mainThread();closed=true;foreground=false;cancel();}
}
