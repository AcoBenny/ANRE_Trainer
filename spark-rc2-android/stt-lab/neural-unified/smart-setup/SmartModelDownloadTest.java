package ro.spark.memory.neural.lab;
import java.io.*;
import java.net.*;
import java.nio.file.*;
import java.security.*;
import java.util.concurrent.atomic.*;
public final class SmartModelDownloadTest {
 static int count=0;
 static void ok(boolean b){if(!b)throw new AssertionError("fixture "+(count+1));count++;}
 static String sha(byte[] b)throws Exception{StringBuilder s=new StringBuilder();for(byte x:MessageDigest.getInstance("SHA-256").digest(b))s.append(String.format("%02x",x&255));return s.toString();}
 static void live()throws Exception{
  // Exercise the same pinned HTTPS client, redirect checks, size/hash and cache paths
  // with only the two smallest model metadata/tokenizer files, not 512 MB of weights.
  File root=Files.createTempDirectory("spark-live-probe").toFile();
  String[] wanted={"tts.json","tokenizer.json"};
  int passed=0;
  for(SmartModelDownload.Pack full:SmartModelDownload.packs()){
   for(SmartModelDownload.Item item:full.items){
    if(!java.util.Arrays.asList(wanted).contains(item.name))continue;
    SmartModelDownload.Pack small=new SmartModelDownload.Pack(full.id,full.repo,full.rev,full.dir,new SmartModelDownload.Item[]{item});
    AtomicInteger connections=new AtomicInteger();
    SmartModelDownload dl=new SmartModelDownload(root,small,()->{},(n,b,t)->{},(url,size)->SmartModelDownload.https(url,size,()->{},u->{connections.incrementAndGet();return u.openConnection();}));
    try(InputStream in=dl.open(item.name)){ok(in.read()!=-1);}
    ok(connections.get()>0);
    int prior=connections.get();
    // Open again from verified cache without network.
    try(InputStream in=dl.open(item.name)){ok(in.read()!=-1);}
    ok(connections.get()==prior);
    dl.cleanup();passed++;
    System.out.println("LIVE_PINNED_FILE="+item.name+" "+item.bytes+" bytes SHA256 PASS; cached reopen no request");
   }
  }
  ok(passed==2);
  System.out.println("SMART_LIVE_DOWNLOAD="+passed+"/2 PASS; JVM HTTPS, Android Network binding NOT_RUN");
 }
 static void reject(Runnable r){try{r.run();throw new AssertionError("expected rejection");}catch(IllegalArgumentException e){count++;}}
 public static void main(String[] args)throws Exception{
  if(args.length==1&&args[0].equals("--live")){live();return;}
  ok(SmartModelDownload.totalBytes()==511826148L);
  ok(SmartModelDownload.packs().size()==2);
  ok(SmartModelDownload.allowed(new URL("https://huggingface.co/file")));
  ok(SmartModelDownload.allowed(new URL("https://cas-bridge.xethub.hf.co/signed?x=1")));
  ok(!SmartModelDownload.allowed(new URL("http://huggingface.co/file")));
  ok(!SmartModelDownload.allowed(new URL("https://huggingface.co.evil.example/file")));
  ok(!SmartModelDownload.allowed(new URL("https://user@huggingface.co/file")));
  ok(!SmartModelDownload.allowed(new URL("https://huggingface.co:444/file")));
  ok(!SmartModelDownload.allowed(new URL("https://huggingface.co/file#x")));
  reject(()->new SmartModelDownload.Item("../bad",1,"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"));
  File dir=Files.createTempDirectory("spark-download-fixture").toFile();
  byte[] data=new byte[]{1,2,3,4};SmartModelDownload.Item item=new SmartModelDownload.Item("model.bin",4,sha(data));
  SmartModelDownload.Pack pack=new SmartModelDownload.Pack("test","owner/repo","rev","test",new SmartModelDownload.Item[]{item});
  AtomicInteger requests=new AtomicInteger();AtomicBoolean cancelled=new AtomicBoolean();
  SmartModelDownload d=new SmartModelDownload(dir,pack,()->{if(cancelled.get())throw new IOException("cancelled");},(n,b,t)->{},(url,size)->{requests.incrementAndGet();return new ByteArrayInputStream(data);});
  try(InputStream in=d.open("model.bin")){ok(in.read()==1);}
  ok(requests.get()==1);
  try(InputStream in=d.open("model.bin")){ok(in.read()==1);}
  ok(requests.get()==1);
  try{d.open("other");throw new AssertionError();}catch(IOException e){count++;}
  d.cleanup();cancelled.set(true);
  try{d.open("model.bin");throw new AssertionError();}catch(IOException e){count++;}
  ok(requests.get()==1);
  cancelled.set(false);
  SmartModelDownload bad=new SmartModelDownload(dir,pack,()->{},(n,b,t)->{},(url,size)->new ByteArrayInputStream(new byte[]{1,2,3,5}));
  try{bad.open("model.bin");throw new AssertionError();}catch(IOException e){count++;}
  SmartModelDownload oversized=new SmartModelDownload(dir,pack,()->{},(n,b,t)->{},(url,size)->new ByteArrayInputStream(new byte[]{1,2,3,4,5}));
  try{oversized.open("model.bin");throw new AssertionError();}catch(IOException e){count++;}
  try(InputStream in=d.open("model.bin")){ok(in.read()==1);}
  ok(requests.get()==2);d.cleanup();
  File existing=Files.createTempDirectory("spark-local-fixture").toFile();
  File installed=new File(existing,"model.bin");
  Files.write(installed.toPath(),data);
  SmartModelDownload reuse=new SmartModelDownload(dir,pack,()->{throw new IOException("network forbidden");},(n,b,z)->{},(url,size)->{throw new IOException("network forbidden");},existing);
  ok(reuse.additionalBytes(()->false)==4);
  try(InputStream in=reuse.open("model.bin")){ok(in.read()==1);}
  Files.write(installed.toPath(),new byte[]{9,9,9,9});
  ok(reuse.additionalBytes(()->false)==8);
  try{reuse.open("model.bin");throw new AssertionError();}catch(IOException e){count++;}
  // Existing store repair is explicitly gated and preserves corrupt destination on failed staging.
  java.util.Map<String,String> hashes=new java.util.LinkedHashMap<>();hashes.put("model.bin",sha(data));
  ModelStore store=new ModelStore(Files.createTempDirectory("spark-store-fixture").toFile(),hashes,4);
  File model=store.install(n->new ByteArrayInputStream(data),()->false);
  Files.write(new File(model,"model.bin").toPath(),new byte[]{9,9,9,9});
  try{store.install(n->new ByteArrayInputStream(data),()->false);throw new AssertionError();}catch(IOException e){count++;}
  try{store.repair(n->new ByteArrayInputStream(new byte[]{8,8,8,8}),()->false);throw new AssertionError();}catch(IOException e){count++;}
  ok(Files.readAllBytes(new File(model,"model.bin").toPath())[0]==9);
  store.repair(n->new ByteArrayInputStream(data),()->false);
  ok(store.verified(()->false).equals(model));
  ok(Files.readAllBytes(new File(model,"model.bin").toPath())[0]==1);
  System.out.println("SMART_MODEL_DOWNLOAD="+count+"/"+count+" PASS");
 }
}
