package ro.spark.memory.experimental;

import android.Manifest;
import android.content.Context;
import android.content.pm.PackageManager;
import android.media.AudioDeviceInfo;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.AudioRecordingConfiguration;
import android.media.MediaRecorder;
import android.media.audiofx.AcousticEchoCanceler;
import android.media.audiofx.AudioEffect;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import java.util.Arrays;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Unintegrated owner-test candidate. No automatic admission, no PCM export,
 * no scoring, no speech recognizer. Main thread owns lifecycle; worker owns
 * recorder/effect. Host MUST own the shared exclusive capture lease, qualify
 * the actual playback/capture route and issue stop on lifecycle/focus changes.
 */
public final class ExperimentalAecMonitor {
    public interface Sink {
        default void route(long id, int deviceId) {}
        void ready(long id, long ms);
        void frame(long id, long ms, double rms, int samples);
        void failed(long id, long ms, String reason);
        // Only delivered after native recorder release returns successfully.
        void released(long id, long ms);
    }
    private final Context context;
    private final Sink sink;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final AtomicBoolean pendingFrame = new AtomicBoolean();
    private AtomicBoolean token;
    private long activeId, lastId;
    private boolean busy, closed;

    public ExperimentalAecMonitor(Context context, Sink sink) {
        this.context = context.getApplicationContext();
        this.sink = sink;
    }
    private void checkMain() {
        if (Looper.myLooper()!=Looper.getMainLooper()) throw new IllegalStateException("main required");
    }
    public boolean busy() { checkMain(); return busy; }
    // Consent, foreground, routeQualified and exclusiveLease are trusted native
    // host assertions, not WebView flags. No public JS interface is supplied.
    public boolean start(long id, int expectedDeviceId, boolean consent,
                         boolean foreground, boolean routeQualified, boolean exclusiveLease) {
        return startInternal(id,expectedDeviceId,consent,foreground,routeQualified,exclusiveLease,false);
    }
    // Only the native calibration controller may request discovery, never JS.
    public boolean startCalibration(long id, boolean consent, boolean foreground, boolean exclusiveLease) {
        return startInternal(id,-1,consent,foreground,true,exclusiveLease,true);
    }
    private boolean startInternal(long id,int expectedDeviceId,boolean consent,boolean foreground,
                                  boolean routeQualified,boolean exclusiveLease,boolean discover) {
        checkMain();
        if (closed || busy || id<=lastId || (!discover && expectedDeviceId<0) || !consent ||
            !foreground || !routeQualified || !exclusiveLease || Build.VERSION.SDK_INT<29 ||
            context.checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED)
            return false;
        try { if (!AcousticEchoCanceler.isAvailable()) return false; }
        catch (RuntimeException e) { return false; }
        AtomicBoolean t = new AtomicBoolean();
        token=t; activeId=id; lastId=id; busy=true;
        worker.execute(()->run(id,expectedDeviceId,t));
        return true;
    }
    public void stop(long id) { checkMain(); if (busy && activeId==id && token!=null) token.set(true); }
    public void close() {
        checkMain();
        if (closed) return;
        closed=true;
        if(token!=null) token.set(true);
        worker.shutdown();
    }
    private boolean live(long id,AtomicBoolean t) {
        return !closed && busy && activeId==id && token==t && !t.get();
    }
    private void run(long id,int deviceId,AtomicBoolean t) {
        AudioRecord rec=null;
        AcousticEchoCanceler aec=null;
        short[] frame=new short[320];
        String reason=null;
        boolean released=true;
        try {
            if(t.get()) return;
            int min=AudioRecord.getMinBufferSize(16000,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT);
            if(min<=0 || min>320000) throw new IllegalStateException("BUFFER");
            rec=new AudioRecord(MediaRecorder.AudioSource.VOICE_COMMUNICATION,16000,
                AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT,Math.max(min,6400));
            if(rec.getState()!=AudioRecord.STATE_INITIALIZED) throw new IllegalStateException("RECORD_INIT");
            aec=AcousticEchoCanceler.create(rec.getAudioSessionId());
            if(aec==null || !aec.hasControl() || aec.setEnabled(true)!=AudioEffect.SUCCESS || !aec.getEnabled())
                throw new IllegalStateException("AEC_ENABLE");
            if(t.get()) return;
            rec.startRecording();
            if(rec.getRecordingState()!=AudioRecord.RECORDSTATE_RECORDING) throw new IllegalStateException("RECORD_START");
            long started=SystemClock.elapsedRealtime(), deadline=started+30000;
            // Do not infer unsilenced from an absent recording configuration.
            while(!t.get() && rec.getActiveRecordingConfiguration()==null &&
                  SystemClock.elapsedRealtime()-started<500) Thread.sleep(10);
            if(t.get())return;
            final int boundDevice=verify(rec,aec,deviceId);
            main.post(()->{if(live(id,t)){sink.route(id,boundDevice);sink.ready(id,SystemClock.elapsedRealtime());}});
            int used=0;
            long lastData=SystemClock.elapsedRealtime();
            while(!t.get() && SystemClock.elapsedRealtime()<deadline) {
                if(context.checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED)
                    throw new IllegalStateException("PERMISSION_LOST");
                verify(rec,aec,boundDevice);
                int n=rec.read(frame,used,frame.length-used,AudioRecord.READ_NON_BLOCKING);
                if(n<0) throw new IllegalStateException("READ_ERROR");
                if(n==0){
                    if(SystemClock.elapsedRealtime()-lastData>500)throw new IllegalStateException("NO_AUDIO");
                    Thread.sleep(5);continue;
                }
                lastData=SystemClock.elapsedRealtime();used+=n;
                if(used<frame.length)continue;
                long energy=0;
                for(short sample:frame)energy+=(long)sample*sample;
                double rms=Math.sqrt((double)energy/frame.length);
                Arrays.fill(frame,(short)0);used=0;
                // Bound main queue: drops are visible to gate as timing gaps.
                if(pendingFrame.compareAndSet(false,true)){
                    main.post(()->{
                        try { if(live(id,t))sink.frame(id,SystemClock.elapsedRealtime(),rms,320); }
                        finally {pendingFrame.set(false);}
                    });
                }
            }
            if(!t.get())reason="MONITOR_TIMEOUT";
        }catch(InterruptedException e){Thread.currentThread().interrupt();reason="INTERRUPTED";}
        catch(RuntimeException | LinkageError e){reason="MONITOR_FAILURE:"+e.getClass().getSimpleName();}
        finally{
            Arrays.fill(frame,(short)0);
            if(rec!=null){try{rec.stop();}catch(RuntimeException ignored){}}
            if(aec!=null){try{aec.release();}catch(RuntimeException e){reason="AEC_RELEASE_FAILURE";released=false;}}
            if(rec!=null){try{rec.release();}catch(RuntimeException e){reason="RECORDER_RELEASE_FAILURE";released=false;}}
            final boolean ok=released;final String error=reason;
            main.post(()->{
                if(activeId!=id||token!=t)return;
                if(ok){busy=false;token=null;}
                // On uncertain release, retain busy and fail closed. No fake ack.
                try {if(error!=null)sink.failed(id,SystemClock.elapsedRealtime(),error);}
                finally{if(ok)sink.released(id,SystemClock.elapsedRealtime());}
            });
        }
    }
    private static int verify(AudioRecord rec,AcousticEchoCanceler aec,int expected) {
        if(rec.getRecordingState()!=AudioRecord.RECORDSTATE_RECORDING || !aec.hasControl() || !aec.getEnabled())
            throw new IllegalStateException("AEC_OR_RECORD_LOST");
        AudioRecordingConfiguration config=rec.getActiveRecordingConfiguration();
        if(config==null || config.isClientSilenced())throw new IllegalStateException("SILENCED_OR_UNKNOWN");
        AudioDeviceInfo route=rec.getRoutedDevice();
        if(route==null || (expected>=0 && route.getId()!=expected))throw new IllegalStateException("ROUTE_CHANGED");
        return route.getId();
    }
}
