package ro.spark.memory;

import android.app.*;
import android.content.*;
import android.net.*;
import android.os.*;
import android.widget.Button;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;
import ro.spark.memory.neural.lab.*;

/** Foreground setup coordinator. Only a native button/dialog can authorize a download.
 * No recording, inference, telemetry, account or WebView network access. */
final class SmartVoiceSetup {
    static final String LICENSE_SHA="0d944a9110fed9a9602d60e0423a272903e7bd21ab060490774efc77c2275e9f";
    private final Activity host;private final NaturalVoice tts;private final UnifiedSpeech speech;private final Button button;
    // Serialize setup across Activity recreation. Old jobs cancel before new jobs can write caches.
    private static final ExecutorService worker=Executors.newSingleThreadExecutor();
    private final Handler ui=new Handler(Looper.getMainLooper());
    private boolean foreground,closed,busy,restored;private AlertDialog dialog;
    private AtomicBoolean cancel=new AtomicBoolean();
    SmartVoiceSetup(Activity h,NaturalVoice t,UnifiedSpeech s,Button b){host=h;tts=t;speech=s;button=b;button.setOnClickListener(v->choose());}
    static boolean accepted(Context c){return LICENSE_SHA.equals(c.getSharedPreferences("spark-voice-setup",0).getString("accepted-model-license",""));}
    private String license()throws Exception{
        byte[] b;try(InputStream in=host.getAssets().open("neural-notices/supertonic-original.txt");ByteArrayOutputStream out=new ByteArrayOutputStream()){
            byte[] buf=new byte[4096];int n;while((n=in.read(buf))!=-1){if(n==0||out.size()+n>15007)throw new IOException("Licență nevalidă");out.write(buf,0,n);}b=out.toByteArray();}
        StringBuilder s=new StringBuilder();for(byte x:MessageDigest.getInstance("SHA-256").digest(b))s.append(String.format(Locale.ROOT,"%02x",x&255));
        if(b.length!=15007||!LICENSE_SHA.equals(s.toString()))throw new IOException("Licență nevalidă");
        return new String(b,StandardCharsets.UTF_8);
    }
    void foreground(boolean b){foreground=b;if(!b){cancel.set(true);if(dialog!=null)dialog.dismiss();}else restoreLocal();}
    void restoreLocal(){if(closed||busy||restored||!foreground||!accepted(host))return;
        if(!tts.canRestoreSetup()||!speech.canRestoreSetup())return;
        restored=true;tts.restoreSetup();speech.restoreSetup();
    }
    void open(){choose();}
    boolean canOpenDiagnostic(){return foreground&&!closed&&!busy&&dialog==null;}
    private void choose(){
        if(closed||busy||!foreground||dialog!=null)return;
        if(!tts.canConfigure()||!speech.canConfigure()){button.setText("Voce ocupată · reîncearcă");return;}
        String terms;
        try{terms=license();}catch(Exception e){button.setText("Licență model indisponibilă");return;}
        dialog=new AlertDialog.Builder(host).setTitle("Configurează vocea offline")
            .setMessage("Instalare automată a modelelor Parakeet Redux și Supertonic 3 INT8. Verifică mai întâi fișierele locale. Descarcă numai ce lipsește (maximum 511,83 MB), prin Wi-Fi necontorizat. Nu se trimit vocea, întrebările sau progresul. Modelul Parakeet este CC BY 4.0 (NVIDIA, Moondream, LiteRT Community). Supertonic generează voce AI și este supus licenței de mai jos.\n\n"+terms)
            .setNegativeButton("Renunță",null)
            .setPositiveButton("Accept și configurează",(d,w)->{
                if(!foreground||closed||busy)return;
                if(!host.getSharedPreferences("spark-voice-setup",0).edit().putString("accepted-model-license",LICENSE_SHA).commit()){
                    button.setText("Acordul nu a putut fi salvat");return;}
                // Post after the consent dialog has dismissed.
                ui.post(()->begin());
            }).create();
        AlertDialog consent=dialog;consent.setOnDismissListener(d->{if(dialog==consent)dialog=null;});consent.show();
    }
    private void begin(){
        if(closed||busy||!foreground||!tts.canConfigure()||!speech.canConfigure())return;
        busy=true;restored=false;cancel=new AtomicBoolean();AtomicBoolean token=cancel;
        speech.blockSetup(true);tts.blockSetup(true);
        AlertDialog p=new AlertDialog.Builder(host).setTitle("Configurare voce")
            .setMessage("Se verifică resursele locale…").setNegativeButton("Anulează",(d,w)->token.set(true)).create();
        p.setOnCancelListener(d->token.set(true));p.setOnDismissListener(d->{if(dialog==p)dialog=null;});dialog=p;p.show();
        button.setText("Configurare în curs…");button.setEnabled(false);
        // Wait for the serial playback worker to release native resources.
        tts.prepareInput(ok->{if(!ok){finish(token,"Motorul vocal nu s-a eliberat.");return;}drain(token,0);});
    }
    private void drain(AtomicBoolean t,int count){
        if(closed||t.get()||!foreground){finish(t,"Configurare întreruptă");return;}
        if(speech.setupDraining()){
            if(count>=150){finish(t,"Motor vocal ocupat");return;}
            ui.postDelayed(()->drain(t,count+1),200);return;
        }
        worker.execute(()->run(t));
    }
    private Network wifi(AtomicBoolean t)throws IOException{
        if(t.get())throw new IOException("Anulat");
        ConnectivityManager cm=(ConnectivityManager)host.getSystemService(Context.CONNECTIVITY_SERVICE);
        Network n=cm==null?null:cm.getActiveNetwork();NetworkCapabilities cap=n==null?null:cm.getNetworkCapabilities(n);
        if(cap==null||!cap.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)||!cap.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED)||!cap.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED))
            throw new IOException("Este necesar Wi-Fi necontorizat");
        return n;
    }
    private void update(AtomicBoolean t,String value){ui.post(()->{if(!closed&&busy&&cancel==t){button.setText(value);if(dialog!=null)dialog.setMessage(value);}});}
    private void run(AtomicBoolean t){
        String result="Modele verificate și instalate";
        try{
            File files=host.getFilesDir(),cache=new File(files,"smart-model-cache");
            for(SmartModelDownload.Pack pack:SmartModelDownload.packs()){
                if(t.get())throw new IOException("Anulat");
                ModelStore store=pack.store(files);
                try{store.verified(t::get);update(t,pack.id()+": deja instalat");continue;}catch(IOException missing){if(t.get())throw missing;}
                // Bind each HTTPS connection to validated unmetered Wi-Fi; never fall back to mobile.
                SmartModelDownload source=SmartModelDownload.bound(cache,pack,store,()->{wifi(t);},
                    (name,n,total)->update(t,pack.id()+" · "+name+" · "+(100*n/total)+"%"),
                    url->wifi(t).openConnection(url));
                if(files.getUsableSpace()<source.additionalBytes(t::get)+64L*1024*1024)
                    throw new IOException("Spațiu insuficient pentru "+pack.id());
                store.repair(source,t::get);store.verified(t::get);
                try{source.cleanup();}catch(IOException ignored){}
            }
        }catch(Exception e){result=t.get()?"Configurare întreruptă · reia când dorești":e instanceof IOException?e.getMessage():"Configurare nereușită";}
        final String status=result;ui.post(()->finish(t,status));
    }
    private void finish(AtomicBoolean t,String status){
        if(closed||cancel!=t||!busy)return;
        busy=false;if(dialog!=null){dialog.dismiss();dialog=null;}
        speech.blockSetup(false);tts.blockSetup(false);speech.syncSetupInput();
        button.setEnabled(true);button.setText(status==null?"Configurare nereușită":status);
        if(foreground&&!closed)android.widget.Toast.makeText(host,button.getText(),android.widget.Toast.LENGTH_LONG).show();
        restored=false;if(foreground)restoreLocal();
    }
    void close(){closed=true;cancel.set(true);if(dialog!=null)dialog.dismiss();ui.removeCallbacksAndMessages(null);}
}
