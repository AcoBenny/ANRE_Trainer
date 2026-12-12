package ro.spark.memory.stt.lab;

import android.Manifest;
import android.content.Context;
import android.content.pm.PackageManager;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

/** Bounded local capture. Inject backend only after native runtime/model admission.
 * Null backend never opens microphone. No disk/network, automatic fallback or partial results.
 * Main thread owns lifecycle; worker owns AudioRecord and inference. */
public final class ParakeetCapture {
    public interface Backend {
        boolean ready();
        String transcribe(short[] mono16k, String locale, AtomicBoolean cancelled) throws Exception;
        default void evictWarm(){}
        void close();
    }
    private final Context context;
    private final AndroidSpeechProbe.Sink sink;
    private final Backend backend;
    private final Runnable onIdle;
    private final Handler main=new Handler(Looper.getMainLooper());
    private final ScheduledExecutorService worker=Executors.newSingleThreadScheduledExecutor();
    private ScheduledFuture<?> idle;private boolean releasing;
    private boolean foreground,closed,busy;
    private String active;
    private AtomicBoolean token;
    private Runnable deadline;
    public ParakeetCapture(Context c,AndroidSpeechProbe.Sink s,Backend b,Runnable idle){
        context=c.getApplicationContext();sink=s;backend=b;onIdle=idle;
    }
    public boolean isBusy(){checkMain();return busy||releasing;}
    private void checkMain(){if(Looper.myLooper()!=Looper.getMainLooper())throw new IllegalStateException("main required");}
    public boolean available(){checkMain();try{return !closed&&backend!=null&&backend.ready();}catch(RuntimeException|LinkageError e){return false;}}
    public void foreground(boolean value){checkMain();foreground=value;if(!value)cancel();}
    public boolean start(String id,String locale){
        checkMain();
        if(!foreground||busy||releasing||active!=null||!available()||id==null||!id.matches("hf-[0-9]+-[0-9]+")||id.length()>100||
           !("ro-RO".equals(locale)||"en-US".equals(locale))||
           context.checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED)return false;
        if(idle!=null){idle.cancel(false);idle=null;}
        final AtomicBoolean t=new AtomicBoolean(false);
        active=id;token=t;busy=true;
        deadline=()->{if(token==t&&active!=null){cancel();sink.state(id,"TIMEOUT");}};
        main.postDelayed(deadline,20000);
        worker.execute(()->run(id,locale,t));return true;
    }
    private boolean valid(String id,AtomicBoolean t){return !closed&&foreground&&t==token&&!t.get()&&id.equals(active);}
    private void state(String id,AtomicBoolean t,String value){main.post(()->{if(valid(id,t))sink.state(id,value);});}
    private void run(String id,String locale,AtomicBoolean t){
        short[] frame=new short[320],audio=new short[160000];int used=0,quiet=0;boolean voiced=false,ended=false;
        String result=null,error="CAPTURE_ERROR";AudioRecord rec=null;short[] input=null;
        try{
            if(t.get())return;
            int min=AudioRecord.getMinBufferSize(16000,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT);
            if(min<=0||min>320000)throw new IllegalStateException("buffer");
            rec=new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION,16000,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT,Math.max(min,6400));
            if(rec.getState()!=AudioRecord.STATE_INITIALIZED)throw new IllegalStateException("record");
            if(t.get())return;
            rec.startRecording();if(rec.getRecordingState()!=AudioRecord.RECORDSTATE_RECORDING)throw new IllegalStateException("not recording");
            state(id,t,"LISTENING");
            long started=SystemClock.elapsedRealtime();
            while(!t.get()&&used<audio.length&&SystemClock.elapsedRealtime()-started<10500){
                int n=rec.read(frame,0,Math.min(frame.length,audio.length-used),AudioRecord.READ_NON_BLOCKING);
                if(n<0)throw new IllegalStateException("read");
                if(n==0){Thread.sleep(10);continue;}
                System.arraycopy(frame,0,audio,used,n);used+=n;
                long energy=0;for(int i=0;i<n;i++)energy+=(long)frame[i]*frame[i];
                // Provisional RMS endpoint, not a qualified VAD. 600 ms silence.
                if(energy/n>=600L*600L){voiced=true;quiet=0;}else if(voiced)quiet+=n;
                if(voiced&&quiet>=9600){ended=true;break;}
                if(!voiced&&used>=64000){error="NO_MATCH";break;}
            }
            rec.stop();rec.release();rec=null;
            if(t.get())return;
            if(!voiced){error="NO_MATCH";return;}
            if(!ended){error="WINDOW_LIMIT";return;}
            input=Arrays.copyOf(audio,used);state(id,t,"PROCESSING");
            result=backend.transcribe(input,locale,t);
            if(result==null||result.trim().isEmpty()||result.length()>500){result=null;error="NO_MATCH";}
        }catch(Exception|LinkageError e){result=null;error="LOCAL_ENGINE_ERROR";}
        finally{
            if(rec!=null){try{rec.stop();}catch(RuntimeException ignored){}try{rec.release();}catch(RuntimeException ignored){}}
            Arrays.fill(frame,(short)0);Arrays.fill(audio,(short)0);if(input!=null)Arrays.fill(input,(short)0);
            final String value=result,reason=error;
            main.post(()->{busy=false;if(!closed&&!releasing){if(idle!=null)idle.cancel(false);idle=worker.schedule(()->{try{backend.evictWarm();}catch(RuntimeException|LinkageError ignored){}},15,TimeUnit.SECONDS);}try{
                if(!valid(id,t))return;clear();
                if(value==null)sink.state(id,reason);else{ArrayList<String> a=new ArrayList<>();a.add(value);sink.result(id,a,null);}
            }finally{onIdle.run();}});
        }
    }
    private void clear(){if(deadline!=null){main.removeCallbacks(deadline);deadline=null;}active=null;token=null;}
    public void cancel(){checkMain();if(token!=null)token.set(true);clear();}
    public void releaseWarm(){checkMain();if(closed||releasing)return;if(idle!=null){idle.cancel(false);idle=null;}releasing=true;worker.execute(()->{try{if(backend!=null)backend.evictWarm();}finally{main.post(()->{releasing=false;onIdle.run();});}});}
    public void close(){checkMain();if(closed)return;closed=true;if(idle!=null)idle.cancel(false);cancel();if(backend!=null)worker.execute(()->{try{backend.close();}catch(RuntimeException|LinkageError ignored){}});worker.shutdown();}
}
