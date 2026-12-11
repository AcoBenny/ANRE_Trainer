package ro.spark.memory.neural.lab;

import java.io.*;
import java.net.*;
import java.security.*;
import java.util.*;
import javax.net.ssl.HttpsURLConnection;

/** Data-only pinned downloader. No arbitrary URL or executable content from the WebView.
 * Complete verified files survive interrupted setup; an incomplete file is restarted.
 * The caller supplies foreground/cancellation and unmetered-network checks. */
public final class SmartModelDownload implements ModelStore.Source {
    public interface Policy { void check() throws IOException; }
    public interface Progress { void bytes(String name,long completed,long total); }
    interface Transport { InputStream open(URL url,long bytes) throws IOException; }
    public interface ConnectionFactory { URLConnection open(URL url) throws IOException; }
    public static final class Item {
        final String name,sha; final long bytes;
        Item(String n,long b,String s){
            if(!n.matches("[A-Za-z0-9._-]+")||n.equals(".")||n.equals("..")||b<=0||!s.matches("[a-f0-9]{64}"))throw new IllegalArgumentException();
            name=n;bytes=b;sha=s;
        }
    }
    public static final class Pack {
        final String id,repo,rev,dir; final List<Item> items; final long bytes;
        Pack(String i,String r,String v,String d,Item[] fs){
            id=i;repo=r;rev=v;dir=d;items=Collections.unmodifiableList(Arrays.asList(fs.clone()));
            long n=0;Set<String> seen=new HashSet<>();for(Item x:items){if(!seen.add(x.name))throw new IllegalArgumentException();n=Math.addExact(n,x.bytes);}bytes=n;
        }
        public long bytes(){return bytes;}
        public String id(){return id;}
        public ModelStore store(File files){return id.equals("supertonic")?ModelStore.production(new File(files,dir)):ModelStore.parakeet(new File(files,dir));}
    }
    static final Pack SUPERTONIC = new Pack("supertonic","csukuangfj2/sherpa-onnx-supertonic-3-tts-int8-2026-05-11","cca5a0e6c96e1d2c720986bf7e75fcc81dee3ae4","neural-models",new Item[]{
        new Item("duration_predictor.int8.onnx",3700147L,"c3eb91414d5ff8a7a239b7fe9e34e7e2bf8a8140d8375ffb14718b1c639325db"),
        new Item("text_encoder.int8.onnx",36416150L,"c7befd5ea8c3119769e8a6c1486c4edc6a3bc8365c67621c881bbb774b9902ff"),
        new Item("tts.json",8253L,"42078d3aef1cd43ab43021f3c54f47d2d75ceb4e75f627f118890128b06a0d09"),
        new Item("unicode_indexer.bin",262144L,"8402ca48e5189a8950138580b0fff64db6f072f24ac07cd54ba8b2fbb9883b30"),
        new Item("vector_estimator.int8.onnx",78400833L,"20cd86fa5c6effedfda0e7cffe5b0569ca401c440a0c3a1d72bf39286c0db3fd"),
        new Item("vocoder.int8.onnx",25991073L,"e923d60f53f95eb1ce235f1dc33ec56d9c057823c96fa6f8acf98f32b0da6152"),
        new Item("voice.bin",517168L,"67d5209b0ee8ce6c74105ffbe12fe6a7628aea3b4ba2fcb308a4a67938a93ce8")
    });
    static final Pack PARAKEET = new Pack("parakeet","litert-community/parakeet-redux","5053f9f20c0d91ea98c6af4522db7c62830df776","parakeet-models",new Item[]{
        new Item("parakeet_redux_encoder_10s_i4.tflite",345895584L,"39717b883a0b3bb55b2316dac828306521b3a4337bf6ddcf264b334ca46fe3a8"),
        new Item("parakeet_redux_mel_10s.tflite",1608068L,"89cdd51d80f1fb829584b6d8d24e188a8f0c880b1aefae070245b71dc8977ccd"),
        new Item("parakeet_redux_decoder_i8.tflite",17866768L,"4af0dbd6d29420b59263f14f224ba249cb53b6fb81c0a56d6cd339e819c8b212"),
        new Item("tokenizer.json",1159960L,"bd321b096832a3f270bd3b2a88823957920f1a5c5ada71114a26ea729d0cbe91")
    });
    public static List<Pack> packs(){return Arrays.asList(SUPERTONIC,PARAKEET);}
    public static long totalBytes(){return SUPERTONIC.bytes+PARAKEET.bytes;}
    private final Pack pack;private final File cache,installed;private final Policy policy;private final Progress progress;private final Transport transport;
    private static final Set<String> HOSTS=Collections.unmodifiableSet(new HashSet<>(Arrays.asList(
        "huggingface.co","cdn-lfs.huggingface.co","cdn-lfs.hf.co","cdn-lfs-us-1.hf.co","cdn-lfs-eu-1.hf.co",
        "cas-bridge.xethub.hf.co","cas-bridge.xethub-eu.hf.co","cas-server.xethub.hf.co","cas-server.xethub-eu.hf.co",
        "transfer.xethub.hf.co","transfer.xethub-eu.hf.co","us.aws.cdn.hf.co","us.gcp.cdn.hf.co")));
    /** Production transport must be bound to a caller-validated Android Network. */
    public static SmartModelDownload bound(File root,Pack p,ModelStore store,Policy guard,Progress events,ConnectionFactory factory)throws IOException{
        return new SmartModelDownload(root,p,guard,events,(u,n)->https(u,n,guard,factory),store.installedDirectory());
    }
    SmartModelDownload(File root,Pack p,Policy guard,Progress events,Transport t)throws IOException{this(root,p,guard,events,t,null);}
    SmartModelDownload(File root,Pack p,Policy guard,Progress events,Transport t,File existing)throws IOException{
        if(!root.isDirectory()&&!root.mkdirs())throw new IOException("Cache indisponibil");
        pack=p;cache=child(root,p.id+"-"+p.rev);policy=guard;progress=events;transport=t;installed=existing;
        if(!cache.isDirectory()&&!cache.mkdirs())throw new IOException("Cache indisponibil");
    }
    private static File child(File root,String name)throws IOException{
        File f=new File(root,name);if(!f.getCanonicalFile().equals(new File(root.getCanonicalFile(),name)))throw new IOException("Cale nevalidă");
        return f;
    }
    private static MessageDigest digest(){try{return MessageDigest.getInstance("SHA-256");}catch(NoSuchAlgorithmException e){throw new IllegalStateException(e);}}
    private static String hex(byte[] b){StringBuilder s=new StringBuilder();for(byte x:b)s.append(String.format(Locale.ROOT,"%02x",x&255));return s.toString();}
    static boolean allowed(URL u){return "https".equals(u.getProtocol())&&u.getUserInfo()==null&&u.getRef()==null&&(u.getPort()==-1||u.getPort()==443)&&HOSTS.contains(u.getHost().toLowerCase(Locale.ROOT));}
    static InputStream https(URL first,long bytes,Policy guard,ConnectionFactory factory)throws IOException{
        URL u=first;
        for(int hops=0;hops<=5;hops++){
            if(!allowed(u))throw new IOException("Sursă de descărcare neautorizată");
            guard.check();URLConnection connection=factory.open(u);
            if(!(connection instanceof HttpsURLConnection))throw new IOException("Conexiune nevalidă");
            HttpsURLConnection c=(HttpsURLConnection)connection;boolean handed=false;
            try{
                c.setConnectTimeout(15000);c.setReadTimeout(15000);c.setInstanceFollowRedirects(false);
                c.setUseCaches(false);c.setRequestMethod("GET");c.setRequestProperty("Accept-Encoding","identity");
                int code=c.getResponseCode();
                if(code==301||code==302||code==303||code==307||code==308){
                    String next=c.getHeaderField("Location");if(next==null||next.length()>16384)throw new IOException("Redirecționare nevalidă");
                    u=new URL(u,next);continue;
                }
                if(code!=200)throw new IOException("Server HTTP "+code);
                String encoding=c.getContentEncoding();if(encoding!=null&&!"identity".equalsIgnoreCase(encoding))throw new IOException("Codificare neașteptată");
                long size=c.getContentLengthLong();if(size>=0&&size!=bytes)throw new IOException("Dimensiune model nevalidă");
                InputStream in=c.getInputStream();handed=true;
                return new FilterInputStream(in){@Override public void close()throws IOException{try{super.close();}finally{c.disconnect();}}};
            }finally{if(!handed)c.disconnect();}
        }
        throw new IOException("Prea multe redirecționări");
    }
    private boolean verified(File f,Item item)throws IOException{
        if(!f.isFile()||f.length()!=item.bytes)return false;
        MessageDigest md=digest();byte[] b=new byte[65536];long n=0;
        try(InputStream in=new FileInputStream(f)){int k;while((k=in.read(b))!=-1){if(k<=0||n>item.bytes-k)return false;n+=k;md.update(b,0,k);}}
        return n==item.bytes&&hex(md.digest()).equals(item.sha);
    }
    private Item item(String n)throws IOException{for(Item x:pack.items)if(x.name.equals(n))return x;throw new IOException("Fișier neautorizat");}
    private File reusable(Item x)throws IOException{
        if(installed!=null&&installed.isDirectory()){
            File local=child(installed,x.name);
            if(verified(local,x))return local;
        }
        File cached=child(cache,x.name+".ok");
        return verified(cached,x)?cached:null;
    }
    /** Peak extra disk: complete transactional stage plus bytes not already reusable. */
    public long additionalBytes(ModelStore.Cancel cancel)throws IOException{
        long n=pack.bytes;
        for(Item x:pack.items){
            if(cancel.cancelled())throw new IOException("Anulat");
            File part=child(cache,x.name+".part");
            if(part.exists()&&!part.delete())throw new IOException("Cache temporar indisponibil");
            if(reusable(x)==null)n=Math.addExact(n,x.bytes);
        }
        return n;
    }
    @Override public InputStream open(String name)throws IOException{
        Item x=item(name);File reuse=reusable(x);
        if(reuse!=null){progress.bytes(name,x.bytes,x.bytes);return new FileInputStream(reuse);}
        File ok=child(cache,name+".ok"),part=child(cache,name+".part");
        if(ok.exists()&&!ok.delete())throw new IOException("Cache corupt");
        if(part.exists()&&!part.delete())throw new IOException("Descărcare întreruptă");
        URL url=new URL("https://huggingface.co/"+pack.repo+"/resolve/"+pack.rev+"/"+x.name);
        policy.check();MessageDigest md=digest();long n=0;boolean good=false;
        try{
            try(InputStream in=transport.open(url,x.bytes);FileOutputStream out=new FileOutputStream(part)){
                byte[] b=new byte[65536];int k;long last=0;
                for(;;){policy.check();k=in.read(b);if(k==-1)break;policy.check();if(k<=0||n>x.bytes-k)throw new IOException("Fișier prea mare");
                    out.write(b,0,k);md.update(b,0,k);n+=k;
                    if(n-last>=262144||n==x.bytes){progress.bytes(name,n,x.bytes);last=n;}
                }
                out.getFD().sync();
            }
            policy.check();if(n!=x.bytes||!hex(md.digest()).equals(x.sha))throw new IOException("SHA-256 / dimensiune model nevalidă");
            if(ok.exists()||!part.renameTo(ok))throw new IOException("Salvare cache nereușită");
            good=true;return new FileInputStream(ok);
        }finally{if(!good)part.delete();}
    }
    public void cleanup()throws IOException{
        for(Item x:pack.items){File f=child(cache,x.name+".ok");if(f.exists()&&!f.delete())throw new IOException("Curățare cache nereușită");File p=child(cache,x.name+".part");if(p.exists())p.delete();}
        cache.delete();
    }
}
