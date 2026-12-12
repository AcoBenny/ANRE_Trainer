package ro.spark.memory.stt.lab;

import android.content.Context;
import android.media.*;
import android.media.audiofx.AcousticEchoCanceler;
import android.os.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;

/** Experimental interruption-only monitor. Never emits transcript or answer.
 * Audio over playback is discarded. Requires available, enabled AEC. */
public final class BargeMonitor {
    private final Context context;
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private final Handler ui=new Handler(Looper.getMainLooper());
    private AtomicBoolean token;private boolean closed;
    public BargeMonitor(Context c){context=c.getApplicationContext();}
    public void start(Runnable hit,Runnable unavailable){
        if(closed)return;stop(null);final AtomicBoolean t=new AtomicBoolean();token=t;
        worker.execute(()->{
            AudioRecord rec=null;AcousticEchoCanceler aec=null;short[] frame=new short[320];boolean detected=false,failed=false;
            try{
                if(t.get())return;
                if(!AcousticEchoCanceler.isAvailable()){failed=true;return;}
                int min=AudioRecord.getMinBufferSize(16000,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT);
                if(min<=0||min>320000){failed=true;return;}
                rec=new AudioRecord(MediaRecorder.AudioSource.VOICE_COMMUNICATION,16000,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT,Math.max(min,6400));
                if(rec.getState()!=AudioRecord.STATE_INITIALIZED){failed=true;return;}
                aec=AcousticEchoCanceler.create(rec.getAudioSessionId());
                if(aec==null||aec.setEnabled(true)!=0||!aec.getEnabled()){failed=true;return;}
                rec.startRecording();if(rec.getRecordingState()!=AudioRecord.RECORDSTATE_RECORDING){failed=true;return;}
                // Ignore initial route settling; require sustained residual energy. This is not a qualified VAD.
                int samples=0;long sum=0;double floor=350;int streak=0;long started=SystemClock.elapsedRealtime();
                while(!t.get()&&SystemClock.elapsedRealtime()-started<120000){
                    int n=rec.read(frame,0,frame.length,AudioRecord.READ_NON_BLOCKING);
                    if(n<0){failed=true;break;}if(n==0){Thread.sleep(8);continue;}
                    long energy=0;for(int i=0;i<n;i++)energy+=(long)frame[i]*frame[i];double rms=Math.sqrt((double)energy/n);
                    if(samples<4800){sum+=(long)rms*n;samples+=n;floor=Math.max(350,(double)sum/samples);continue;}
                    if(rms>Math.max(950,3.0*floor)){streak+=n;}else{streak=0;floor=0.98*floor+0.02*Math.min(1200,rms);}
                    if(streak>=2880){detected=true;break;}
                }
            }catch(Exception|LinkageError e){failed=true;}
            finally{
                if(rec!=null){try{rec.stop();}catch(RuntimeException ignored){}}
                if(aec!=null)try{aec.release();}catch(RuntimeException ignored){}
                if(rec!=null)try{rec.release();}catch(RuntimeException ignored){}
                java.util.Arrays.fill(frame,(short)0);
                final boolean yes=detected,no=failed;
                ui.post(()->{if(!closed&&token==t&&!t.get()){token=null;if(yes)hit.run();else if(no)unavailable.run();}});
            }
        });
    }
    public void stop(Runnable drained){
        if(token!=null){token.set(true);token=null;}
        if(!closed&&drained!=null)worker.execute(()->ui.post(drained));
    }
    public void close(){if(closed)return;stop(null);closed=true;worker.shutdown();}
}
