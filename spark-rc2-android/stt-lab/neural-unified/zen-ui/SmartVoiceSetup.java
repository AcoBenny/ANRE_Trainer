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
    private final Activity host;private final NaturalVoice tts;private final UnifiedSpeech speech;private final Button button;private final java.util.function.Consumer<String> statusSink;
    // Serialize setup across Activity recreation. Old jobs cancel before new jobs can write caches.
    private static final ExecutorService worker=Executors.newSingleThreadExecutor();
    private final Handler ui=new Handler(Looper.getMainLooper());
    private boolean foreground,closed,busy,restored;private AlertDialog dialog;
    private AtomicBoolean cancel=new AtomicBoolean();
    SmartVoiceSetup(Activity h,NaturalVoice t,UnifiedSpeech s,Button b,java.util.function.Consumer<String> status){host=h;tts=t;speech=s;button=b;statusSink=status;button.setOnClickListener(v->choose());}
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
    private void notice(String text){button.setText(text);statusSink.accept(text);if(foreground&&!closed)android.widget.Toast.makeText(host,text,android.widget.Toast.LENGTH_LONG).show();}
    private void choose(){
        if(closed||busy||!foreground||dialog!=null)return;
        if(!tts.canConfigure()||!speech.canConfigure()){notice("Oprește vocea și reîncearcă.");return;}
        String terms;
        try{terms=license();}catch(Exception e){notice("Licența modelului nu este disponibilă.");return;}
        if(accepted(host)){chooseNetwork(terms);return;}
        showLicense(terms);
    }
    private void showLicense(String terms){
        if(closed||busy||!foreground||dialog!=null)return;
        AlertDialog consent=new AlertDialog.Builder(host).setTitle("Licența vocii offline")
            .setMessage("Parakeet Redux: CC BY 4.0 (NVIDIA, Moondream, LiteRT Community). Supertonic 3: voce generată de AI. Citește termenii originali înainte de instalare.\n\n"+terms)
            .setNegativeButton("Renunță",null).setPositiveButton("Accept",(d,w)->{
                if(!foreground||closed||busy)return;
                if(!host.getSharedPreferences("spark-voice-setup",0).edit().putString("accepted-model-license",LICENSE_SHA).commit()){
                    notice("Acordul nu a putut fi salvat.");return;}
                ui.post(()->chooseNetwork(terms));
            }).create();
        dialog=consent;consent.setOnDismissListener(d->{if(dialog==consent)dialog=null;});consent.show();
    }
    private void chooseNetwork(String terms){
        if(closed||busy||!foreground||dialog!=null||!accepted(host))return;
        // Consent is per attempt, not a persisted permission to spend mobile data.
        final DownloadNetworkPolicy.Mode[] choice={DownloadNetworkPolicy.Mode.WIFI_ONLY};
        String[] options={"Doar Wi-Fi necontorizat","Wi-Fi sau date mobile (pot apărea costuri)"};
        AlertDialog select=new AlertDialog.Builder(host).setTitle("Descarcă vocea • max. 512 MB")
            .setSingleChoiceItems(options,0,(d,w)->choice[0]=w==1?DownloadNetworkPolicy.Mode.WIFI_OR_MOBILE:DownloadNetworkPolicy.Mode.WIFI_ONLY)
            .setNegativeButton("Renunță",null)
            .setNeutralButton("Licență",(d,w)->ui.post(()->showLicense(terms)))
            .setPositiveButton("Verifică și descarcă",(d,w)->{
                final DownloadNetworkPolicy.Mode approved=choice[0];
                if(foreground&&!closed&&!busy)ui.post(()->begin(approved));
            }).create();
        dialog=select;select.setOnDismissListener(d->{if(dialog==select)dialog=null;});select.show();
    }
    private void begin(DownloadNetworkPolicy.Mode mode){
        if(closed||busy||!foreground||!accepted(host)||!tts.canConfigure()||!speech.canConfigure())return;
        busy=true;restored=false;cancel=new AtomicBoolean();AtomicBoolean token=cancel;
        speech.blockSetup(true);tts.blockSetup(true);
        AlertDialog p=new AlertDialog.Builder(host).setTitle("Configurare voce")
            .setMessage("Verificăm ce ai deja instalat…").setNegativeButton("Anulează",(d,w)->token.set(true)).create();
        p.setOnCancelListener(d->token.set(true));p.setOnDismissListener(d->{if(dialog==p)dialog=null;});dialog=p;p.show();
        button.setText("Configurare în curs…");statusSink.accept("Configurare în curs…");button.setEnabled(false);
        tts.prepareInput(ok->{if(!ok){finish(token,"Motorul vocal nu s-a eliberat.");return;}drain(token,mode,0);});
    }
    private void drain(AtomicBoolean t,DownloadNetworkPolicy.Mode mode,int count){
        if(closed||t.get()||!foreground){finish(t,"Configurare întreruptă");return;}
        if(speech.setupDraining()){
            if(count>=150){finish(t,"Motor vocal ocupat");return;}
            ui.postDelayed(()->drain(t,mode,count+1),200);return;
        }
        worker.execute(()->run(t,mode));
    }
    // One bound Network per attempt. A route change aborts; next explicit retry reuses verified files.
    private final class Connection {
        final AtomicBoolean token;final DownloadNetworkPolicy.Mode mode;Network bound;
        Connection(AtomicBoolean t,DownloadNetworkPolicy.Mode m){token=t;mode=m;}
        Network checked()throws IOException{
            if(token.get())throw new IOException("Anulat");
            ConnectivityManager cm=(ConnectivityManager)host.getSystemService(Context.CONNECTIVITY_SERVICE);
            Network n=cm==null?null:cm.getActiveNetwork();NetworkCapabilities cap=n==null?null:cm.getNetworkCapabilities(n);
            if(cap==null||!DownloadNetworkPolicy.allowed(mode,
                cap.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED),
                cap.hasTransport(NetworkCapabilities.TRANSPORT_WIFI),
                cap.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR),
                cap.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED),
                cap.hasTransport(NetworkCapabilities.TRANSPORT_VPN)||!cap.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_VPN)))
                throw new IOException(mode==DownloadNetworkPolicy.Mode.WIFI_ONLY?"Conectează Wi-Fi sau alege și date mobile.":"Conectează Wi-Fi sau date mobile (fără VPN).");
            if(bound!=null&&!bound.equals(n))throw new IOException("Conexiunea s-a schimbat. Reia configurarea.");
            if(bound==null)bound=n;
            return bound;
        }
    }
    private void update(AtomicBoolean t,String value){ui.post(()->{if(!closed&&busy&&cancel==t){button.setText(value);if(dialog!=null)dialog.setMessage(value);}});}
    private void run(AtomicBoolean t,DownloadNetworkPolicy.Mode mode){
        String result="Modele verificate și instalate";
        try{
            File files=host.getFilesDir(),cache=new File(files,"smart-model-cache");
            Connection connection=new Connection(t,mode);long totalBytes=SmartModelDownload.totalBytes(),done=0;
            for(SmartModelDownload.Pack pack:SmartModelDownload.packs()){
                if(t.get())throw new IOException("Anulat");
                ModelStore store=pack.store(files);
                try{store.verified(t::get);done+=pack.bytes();update(t,"Pregătire voce · "+(100*done/totalBytes)+"%");continue;}catch(IOException missing){if(t.get())throw missing;}
                final long previous=done;
                final Map<String,Long> completed=new HashMap<>();
                SmartModelDownload source=SmartModelDownload.bound(cache,pack,store,()->{connection.checked();},
                    (name,n,total)->{
                        completed.put(name,Math.max(0L,Math.min(n,total)));long sum=previous;
                        for(long b:completed.values())sum+=b;
                        update(t,"Pregătire voce · "+Math.min(99,100*sum/totalBytes)+"% · "+(sum/1000000)+" / "+(totalBytes/1000000)+" MB");
                    },url->connection.checked().openConnection(url));
                if(files.getUsableSpace()<source.additionalBytes(t::get)+64L*1024*1024)
                    throw new IOException("Spațiu insuficient pentru "+pack.id());
                store.repair(source,t::get);store.verified(t::get);done+=pack.bytes();update(t,"Pregătire voce · "+(100*done/totalBytes)+"%");
                try{source.cleanup();}catch(IOException ignored){}
            }
        }catch(Exception e){result=t.get()?"Configurare întreruptă · reia când dorești":e instanceof IOException?e.getMessage():"Configurare nereușită";}
        final String status=result;ui.post(()->finish(t,status));
    }
    private void finish(AtomicBoolean t,String status){
        if(closed||cancel!=t||!busy)return;
        busy=false;if(dialog!=null){dialog.dismiss();dialog=null;}
        speech.blockSetup(false);tts.blockSetup(false);speech.syncSetupInput();
        button.setEnabled(true);button.setText(status==null?"Configurare nereușită":status);statusSink.accept(button.getText().toString());
        if(foreground&&!closed)android.widget.Toast.makeText(host,button.getText(),android.widget.Toast.LENGTH_LONG).show();
        restored=false;if(foreground)restoreLocal();
    }
    void close(){closed=true;cancel.set(true);if(dialog!=null)dialog.dismiss();ui.removeCallbacksAndMessages(null);}
}
