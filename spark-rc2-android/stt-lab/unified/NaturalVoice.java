package ro.spark.memory;

import android.app.Activity;
import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Set;

/** Only the trusted local RC3 WebView can request bounded, explicit read-aloud.
 * System voice metadata is an admission hint; airplane-mode physical QA is still required. */
final class NaturalVoice {
    private final Activity host;
    private final WebView web;
    private final String home;
    private final AudioManager audio;
    private TextToSpeech tts;
    private boolean ready, foreground, closed, focusHeld, inputActive;
    private String current;
    private final AudioManager.OnAudioFocusChangeListener focus = change -> {
        if (change < 0) hostCancel();
    };
    NaturalVoice(Activity activity, WebView view, String url) {
        host=activity; web=view; home=url;
        audio=(AudioManager)host.getSystemService(Context.AUDIO_SERVICE);
        web.addJavascriptInterface(new Bridge(), "SparkVoice");
        try {
            tts=new TextToSpeech(host, status -> web.post(() -> {
                if(closed || tts==null) return;
                ready=status==TextToSpeech.SUCCESS;
                if(ready) {
                    tts.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
                    tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                        @Override public void onStart(String id){web.post(()->event(id,"start",false));}
                        @Override public void onDone(String id){web.post(()->event(id,"done",true));}
                        @Override public void onError(String id){web.post(()->event(id,"error",true));}
                        @Override public void onError(String id,int code){web.post(()->event(id,"error",true));}
                        @Override public void onStop(String id,boolean interrupted){web.post(()->event(id,"cancelled",true));}
                    });
                }
                emitVoices();
            }));
        } catch(RuntimeException ignored){ready=false;}
    }
    private boolean local(){return !closed && home.equals(web.getUrl());}
    private boolean eligible(){return local() && foreground && !inputActive;}
    private void js(String value){if(local())web.evaluateJavascript(value,null);}
    private List<Voice> voices(){
        List<Voice> out=new ArrayList<>();
        if(!ready||tts==null)return out;
        try{
            Set<Voice> all=tts.getVoices();
            if(all!=null)for(Voice v:all){
                if(v.getLocale()!=null&&"ro".equals(v.getLocale().getLanguage())&&!v.isNetworkConnectionRequired()&&(v.getFeatures()==null||!v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)))out.add(v);
            }
            Collections.sort(out,(a,b)->a.getName().compareTo(b.getName()));
        }catch(RuntimeException ignored){}
        return out;
    }
    private void emitVoices(){
        JSONArray a=new JSONArray();for(Voice v:voices())a.put(v.getName());
        js("window.AnreNaturalVoice&&window.AnreNaturalVoice.voices("+a.toString()+")");
    }
    void inject(){
        if(!local())return;
        try(InputStream in=host.getAssets().open("natural_voice.js");ByteArrayOutputStream out=new ByteArrayOutputStream()){
            byte[] buf=new byte[4096];int n;while((n=in.read(buf))!=-1){if(out.size()+n>65536)return;out.write(buf,0,n);}
            js(out.toString(StandardCharsets.UTF_8.name()));
        }catch(Exception ignored){}
    }
    private void emit(String id,String kind){js("window.AnreNaturalVoice&&window.AnreNaturalVoice.event("+JSONObject.quote(id)+","+JSONObject.quote(kind)+")");}
    private void event(String id,String kind,boolean terminal){
        if(!id.equals(current))return;if(terminal){current=null;releaseFocus();}emit(id,kind);
    }
    private void releaseFocus(){if(focusHeld){focusHeld=false;if(audio!=null)audio.abandonAudioFocus(focus);}}
    private void cancelCurrent(){
        String old=current;current=null;
        if(tts!=null)try{tts.stop();}catch(RuntimeException ignored){}
        releaseFocus();if(old!=null)emit(old,"cancelled");
    }
    private void hostCancel(){host.runOnUiThread(this::cancelCurrent);}
    void foreground(boolean active){foreground=active;if(!active){cancelCurrent();js("window.AnreNaturalVoice&&window.AnreNaturalVoice.cancel()");}}
    void inputActive(boolean value){inputActive=value;if(value)cancelCurrent();}
    void close(){if(closed)return;foreground(false);closed=true;web.removeJavascriptInterface("SparkVoice");if(tts!=null){tts.shutdown();tts=null;}}
    private final class Bridge {
        @JavascriptInterface public void probe(){host.runOnUiThread(()->{if(eligible())emitVoices();});}
        @JavascriptInterface public void stop(String id){host.runOnUiThread(()->{if(local()&&id!=null&&id.equals(current))cancelCurrent();});}
        @JavascriptInterface public void speak(String id,String text,double rate,String name){
            host.runOnUiThread(()->{
                if(!eligible()||id==null||!id.matches("nv-[0-9]+-[0-9]+-[0-9]+")||id.length()>100)return;
                if(text==null||text.trim().isEmpty()||text.length()>3500||(Double.isNaN(rate)||Double.isInfinite(rate))||rate<0.7||rate>1.3||!ready||tts==null){emit(id,"error");return;}
                cancelCurrent();
                Voice selected=null;for(Voice v:voices()){if(name==null||name.isEmpty()||name.equals(v.getName())){selected=v;break;}}
                try{
                    if(selected==null||tts.setVoice(selected)!=TextToSpeech.SUCCESS||tts.getVoice()==null||!selected.getName().equals(tts.getVoice().getName())||tts.getVoice().isNetworkConnectionRequired()||tts.setSpeechRate((float)rate)!=TextToSpeech.SUCCESS){emit(id,"error");return;}
                    if(audio==null||audio.requestAudioFocus(focus,AudioManager.STREAM_MUSIC,AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)!=AudioManager.AUDIOFOCUS_REQUEST_GRANTED){emit(id,"error");return;}
                    focusHeld=true;current=id;
                    Bundle args=new Bundle();int result=tts.speak(text,TextToSpeech.QUEUE_FLUSH,args,id);
                    if(result!=TextToSpeech.SUCCESS)event(id,"error",true);
                }catch(RuntimeException e){if(id.equals(current)){current=null;releaseFocus();}emit(id,"error");}
            });
        }
    }
}
