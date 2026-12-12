package ro.spark.memory.neural.lab;
import android.app.Activity;
import android.app.ActivityManager;
import android.app.AlertDialog;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.DocumentsContract;
import org.json.JSONObject;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;
import ro.spark.memory.stt.lab.ParakeetCapture;

/** Explicit model import and actual JNI adapter; runtime gate held until qualification. */
public final class ParakeetEntry implements ParakeetCapture.Backend {
 public interface Status{void show(String text);}
 private static final int REQUEST=171;
 private static final boolean RUNTIME_ADMITTED=false;
 private final Activity host;private final Status status;private final ModelStore store;
 private final ExecutorService io=Executors.newSingleThreadExecutor();
 private final Handler ui=new Handler(Looper.getMainLooper());
 private final AtomicBoolean stopped=new AtomicBoolean();
 private volatile File verified;private volatile boolean quarantined,warm;private volatile String[] vocabulary;private boolean loaded;
 public void setWarm(boolean value){warm=value;}
 private boolean foreground,pending,selecting;private AlertDialog consent;
 public ParakeetEntry(Activity h,Status s){host=h;status=s;store=ModelStore.parakeet(new File(h.getFilesDir(),"parakeet-models"));}
 public void foreground(boolean b){foreground=b;if(!b&&consent!=null){consent.dismiss();consent=null;}}
 private boolean supported(){return RUNTIME_ADMITTED&&!stopped.get()&&Build.VERSION.SDK_INT>=28&&Arrays.asList(Build.SUPPORTED_ABIS).contains("arm64-v8a");}
 private boolean headroom(){ActivityManager m=(ActivityManager)host.getSystemService(Context.ACTIVITY_SERVICE);if(m==null)return false;ActivityManager.MemoryInfo info=new ActivityManager.MemoryInfo();m.getMemoryInfo(info);return !info.lowMemory&&info.availMem>=3L*1024*1024*1024;}
 @Override public boolean ready(){return supported()&&!quarantined&&verified!=null&&headroom();}
 private boolean allowed(){if(!foreground||pending||selecting||consent!=null||stopped.get())return false;if(!supported()||quarantined){status.show("Parakeet: runtime neadmis sau Android/ABI incompatibil.");return false;}return true;}
 public void choose(){if(!allowed())return;
  consent=new AlertDialog.Builder(host).setTitle("Import Parakeet Redux offline").setMessage("Alege folderul local cu cele patru fișiere ale modelului CPU. Test experimental. CC BY 4.0: NVIDIA, Moondream, LiteRT Community (conversie/quantizare). Licență: https://creativecommons.org/licenses/by/4.0/. Nu se descarcă automat nimic.").setNegativeButton("Renunță",null).setPositiveButton("Alege folder",(d,w)->{if(!foreground||stopped.get()||pending)return;selecting=true;try{host.startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE),REQUEST);}catch(RuntimeException e){selecting=false;status.show("Selector indisponibil.");}}).create();
  consent.setOnDismissListener(d->consent=null);consent.show();
 }
 public boolean canConfigure(){return !stopped.get()&&!pending&&!selecting&&consent==null;}
 public void restore(){if(allowed())prepare(null);}
 public boolean result(int request,int result,Intent data){if(request!=REQUEST)return false;if(!selecting||stopped.get())return true;selecting=false;if(result==Activity.RESULT_OK&&data!=null&&data.getData()!=null)prepare(data.getData());return true;}
 private void prepare(Uri uri){if(stopped.get()||pending||!supported())return;pending=true;verified=null;vocabulary=null;status.show("Verific modelul Parakeet (SHA-256)…");io.execute(()->{File good=null;String[] words=null;try{if(uri!=null)store.install(source(uri),stopped::get);good=store.verified(stopped::get);words=tokenizer(good);}catch(Exception e){good=null;words=null;}final File ready=good;final String[] parsed=words;ui.post(()->{if(stopped.get())return;pending=false;vocabulary=parsed;verified=ready;status.show(ready==null?"Model absent sau nevalid. Importă fișierele exacte.":"Model verificat. Alege Parakeet; memoria se verifică înainte de captură.");});});}
 private ModelStore.Source source(Uri uri)throws IOException{
  Uri children=DocumentsContract.buildChildDocumentsUriUsingTree(uri,DocumentsContract.getTreeDocumentId(uri));String[] cols={DocumentsContract.Document.COLUMN_DOCUMENT_ID,DocumentsContract.Document.COLUMN_DISPLAY_NAME,DocumentsContract.Document.COLUMN_MIME_TYPE};Map<String,Uri> found=new HashMap<>();
  try(Cursor c=host.getContentResolver().query(children,cols,null,null,null)){if(c==null)throw new IOException("unreadable");while(c.moveToNext()){String name=c.getString(1);if(!store.names().contains(name))continue;if(found.containsKey(name)||DocumentsContract.Document.MIME_TYPE_DIR.equals(c.getString(2)))throw new IOException("ambiguous");found.put(name,DocumentsContract.buildDocumentUriUsingTree(uri,c.getString(0)));}}
  if(!found.keySet().equals(store.names()))throw new IOException("missing");
  return name->{Uri u=found.get(name);if(u==null)throw new IOException("unknown");return host.getContentResolver().openInputStream(u);};
 }
 private static String[] tokenizer(File dir)throws Exception{
  File file=new File(dir,"tokenizer.json");if(file.length()!=1159960L)throw new IOException("tokenizer size");ByteArrayOutputStream data=new ByteArrayOutputStream();
  try(InputStream in=new FileInputStream(file)){byte[] b=new byte[8192];int n;while((n=in.read(b))!=-1){if(n==0||data.size()+n>1159960)throw new IOException("tokenizer bound");data.write(b,0,n);}}
  JSONObject t=new JSONObject(new String(data.toByteArray(),StandardCharsets.UTF_8));JSONObject decoder=t.getJSONObject("decoder"),model=t.getJSONObject("model"),vocab=model.getJSONObject("vocab");
  if(!"Metaspace".equals(decoder.getString("type"))||!"▁".equals(decoder.getString("replacement"))||!"always".equals(decoder.getString("prepend_scheme"))||!"BPE".equals(model.getString("type"))||vocab.length()!=8192)throw new IOException("tokenizer contract");
  String[] byId=new String[8192];Iterator<String> it=vocab.keys();while(it.hasNext()){String k=it.next();int id=vocab.getInt(k);if(id<0||id>=byId.length||byId[id]!=null)throw new IOException("vocab identity");byId[id]=k;}for(String word:byId)if(word==null)throw new IOException("vocab missing");return byId;
 }
 // Safe command subset, not full reference free-dictation parity. Reject byte fallback and controls.
 static String decode(String[] vocabulary,int[] tokens)throws IOException{
  if(tokens==null||tokens.length>1024)throw new IOException("token bounds");StringBuilder text=new StringBuilder();boolean first=true;
  for(int id:tokens){if(id<0||id>=vocabulary.length||id==0||id==2)throw new IOException("unknown/pad");String word=vocabulary[id];if(word==null||word.startsWith("<|")||word.matches("<0x[0-9A-Fa-f]{2}>"))throw new IOException("control/byte token");if(first&&word.startsWith("▁"))word=word.substring(1);first=false;text.append(word.replace('▁',' '));if(text.length()>500)throw new IOException("transcript bound");}
  String s=text.toString().trim();if(s.isEmpty()||s.matches("(?s).*\\p{IsCyrillic}.*"))throw new IOException("language or silence");return s;
 }
 private static native int[] nativeFluidTokens(String directory,short[] pcm,AtomicBoolean cancelled,boolean warm);
 private static native void nativeReleaseWarm();
 @Override public void evictWarm(){if(loaded)try{nativeReleaseWarm();}catch(LinkageError e){quarantined=true;}}
 @Override public String transcribe(short[] mono,String locale,AtomicBoolean cancelled)throws Exception{File model=verified;if(!ready()||model==null||cancelled.get()||mono.length<320||mono.length>160000||!("ro-RO".equals(locale)||"en-US".equals(locale)))return null;try{if(!loaded){System.loadLibrary("spark_parakeet");loaded=true;}String[] words=vocabulary;if(words==null)return null;long started=android.os.SystemClock.elapsedRealtime();int[] tokens=nativeFluidTokens(model.getCanonicalPath(),mono,cancelled,warm);android.util.Log.d("SparkVoicePerf","asrNativeMs="+(android.os.SystemClock.elapsedRealtime()-started)+" warmRequested="+warm);return cancelled.get()?null:decode(words,tokens);}catch(LinkageError e){quarantined=true;throw e;}}
 @Override public void close(){if(stopped.compareAndSet(false,true)){evictWarm();verified=null;vocabulary=null;io.shutdownNow();}}
}
