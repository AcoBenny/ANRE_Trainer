package ro.spark.memory;
import android.app.Activity;
import android.app.AlertDialog;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import ro.spark.memory.experimental.AecSamplePolicy;
import ro.spark.memory.experimental.ExperimentalAecMonitor;

/** Owner-initiated, native-only short calibration. No recorded audio or scoring.
 * One profile per foreground session; no disk persistence or automatic admission.
 * This only permits an owner experiment, not full acoustic qualification. */
final class AecCalibration implements ExperimentalAecMonitor.Sink {
    interface Host {
        boolean eligible();
        boolean reserveVoice();
        boolean play(java.util.function.Consumer<Boolean> done);
        void quiesce(java.util.function.Consumer<Boolean> done);
        void releaseVoice();
        int speaker();
        int volume();
        void status(String message);
    }
    private final Activity activity;
    private final Host host;
    private final ExperimentalAecMonitor monitor;
    private final Handler main=new Handler(Looper.getMainLooper());
    private AlertDialog dialog;
    private AecSamplePolicy samples;
    private BargePort.Profile profile;
    private long sequence,id,profileAt;
    private int input=-1,volume=-1;
    private boolean running,draining,released,quiet,success,closed;
    private final Runnable timeout=()->finish(false);
    AecCalibration(Activity a,Host h){activity=a;host=h;monitor=new ExperimentalAecMonitor(a,this);}
    boolean busy(){return dialog!=null||running||draining||monitor.busy();}
    BargePort.Profile profile(){
        if(profile!=null&&(busy()||host.volume()!=profile.volume||SystemClock.elapsedRealtime()-profileAt>600000))profile=null;
        return profile;
    }
    void invalidate(){profile=null;}
    void offer(){
        if(closed||busy()||!host.eligible()||Build.VERSION.SDK_INT<29){host.status("AEC indisponibil; modul v116 rămâne activ.");return;}
        invalidate();
        dialog=new AlertDialog.Builder(activity).setTitle("Calibrare întrerupere vocală")
            .setMessage("Probă locală Supertonic. Ține telefonul la volumul dorit, pe difuzor. Taci în timpul primei citiri, apoi vorbește când apare instrucțiunea. Nu se salvează audio. Calibrarea este experimentală.")
            .setPositiveButton("Pornește",(d,w)->{dialog=null;start();})
            .setNegativeButton("Renunță",null).create();
        dialog.setOnDismissListener(d->{if(!running&&!draining)dialog=null;});
        dialog.show();
    }
    private void start(){
        if(closed||busy()||!host.eligible()||!host.reserveVoice()){host.status("Voce offline indisponibilă; fallback v116.");return;}
        volume=host.volume();input=-1;id=++sequence;samples=new AecSamplePolicy();running=true;draining=false;success=false;released=false;quiet=false;
        dialog=new AlertDialog.Builder(activity).setTitle("Test AEC")
            .setMessage("Rămâi în liniște. Se măsoară zgomotul și apoi ecoul propriei voci SPARK.")
            .setNegativeButton("STOP",(d,w)->finish(false)).setCancelable(false).create();
        dialog.show();
        main.postDelayed(timeout,25000);
        final long expected=id;
        // Acknowledge prior playback cleanup before opening even the calibration mic.
        host.quiesce(ok->{
            if(expected!=id||!running)return;
            if(!ok||host.volume()!=volume){released=true;finish(false);return;}
            if(!monitor.startCalibration(id,true,true,true)){released=true;finish(false);}
        });
    }
    private void finish(boolean pass){
        if(!running&&!draining)return;
        if(draining){if(!pass)success=false;return;}
        running=false;draining=true;success=pass;
        main.removeCallbacks(timeout);monitor.stop(id);
        if(!monitor.busy())released=true;
        final long expected=id;
        host.quiesce(ok->{
            if(expected!=id||!draining)return;
            if(!ok){success=false;host.status("Eliberare audio neconfirmată; repornește aplicația.");return;}
            quiet=true;settled();
        });
        if(dialog!=null)dialog.setMessage("Se eliberează audio…");
        settled();
    }
    private void settled(){
        if(!draining||!released||!quiet)return;
        if(success&&!closed&&host.volume()==volume&&input>=0&&samples.output()>=0){
            String key=Build.FINGERPRINT+"|in="+input+"|out="+samples.output()+"|vol="+volume;
            profile=new BargePort.Profile(input,samples.output(),volume,key,"supertonic-0.95",samples.echo(),samples.noise());
            profileAt=SystemClock.elapsedRealtime();
        }else profile=null;
        draining=false;host.releaseVoice();
        if(dialog!=null){AlertDialog old=dialog;dialog=null;old.dismiss();}
        host.status(profile!=null?"Calibrare scurtă reușită. Pornește Hands-free; întrerupere experimentală activă pentru ruta curentă.":"Calibrare nereușită sau oprită. Continuă în modul v116.");
    }
    void cancel(){
        if(running||draining||dialog!=null)invalidate();
        if(running||draining)finish(false);
        else if(dialog!=null){AlertDialog old=dialog;dialog=null;old.dismiss();}
    }
    void close(){closed=true;invalidate();cancel();monitor.close();}
    @Override public void route(long token,int deviceId){if(token==id&&running)input=deviceId;}
    @Override public void ready(long token,long ms){}
    @Override public void frame(long token,long ms,double rms,int count){
        if(token!=id||!running)return;
        if(host.volume()!=volume){finish(false);return;}
        AecSamplePolicy.Action action=samples.sample(ms,rms,count,host.speaker());
        switch(action){
            case PLAY:
                if(dialog!=null)dialog.setMessage("Taci în continuare. Ascultăm numai ecoul vocii SPARK.");
                final long expected=id;
                if(!host.play(ok->{if(expected==id&&running)finish(false);}))finish(false);
                break;
            case SPEAK:
                if(dialog!=null)dialog.setMessage("Vorbește acum peste vocea SPARK, normal, până se oprește testul.");
                break;
            case PASS:finish(true);break;
            case FAIL:finish(false);break;
            default:break;
        }
    }
    @Override public void failed(long token,long ms,String reason){if(token==id){success=false;if(running)finish(false);}}
    @Override public void released(long token,long ms){if(token==id){released=true;if(running)finish(false);settled();}}
}
