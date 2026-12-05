package ro.spark.memory.neural.lab;
import java.io.*;
import java.nio.file.*;
import java.security.*;
import java.util.*;
import java.util.concurrent.atomic.AtomicBoolean;
public final class ModelStoreTest {
    static int n;
    static void ok(boolean b){if(!b)throw new AssertionError(n);n++;}
    interface Action {void run() throws Exception;}
    static void deny(Action a) throws Exception {try{a.run();throw new AssertionError("accepted");}catch(IOException expected){n++;}}
    static String hash(byte[] b)throws Exception {StringBuilder s=new StringBuilder();for(byte x:MessageDigest.getInstance("SHA-256").digest(b))s.append(String.format("%02x",x&255));return s.toString();}
    static ModelStore store(File f,long limit)throws Exception {Map<String,String> m=new LinkedHashMap<>();m.put("one",hash(new byte[]{1,2}));m.put("two",hash(new byte[]{3,4}));return new ModelStore(f,m,limit);}
    static InputStream good(String name){return new ByteArrayInputStream(name.equals("one")?new byte[]{1,2}:new byte[]{3,4});}
    public static void main(String[] args)throws Exception {
        File base=Files.createTempDirectory("model-fixtures").toFile();
        ModelStore a=store(new File(base,"a"),4);
        deny(()->a.verified(()->false));ok(a.names().size()==2);
        File f=a.install(ModelStoreTest::good,()->false);
        ok(f.isDirectory());ok(a.verified(()->false).equals(f));ok(f.list().length==2);
        ok(a.install(x->{throw new AssertionError("overwrite");},()->false).equals(f));
        Files.write(new File(f,"one").toPath(),new byte[]{1,9});
        deny(()->a.verified(()->false));deny(()->a.install(ModelStoreTest::good,()->false));
        ModelStore b=store(new File(base,"b"),4);
        deny(()->b.install(x->new ByteArrayInputStream(new byte[]{9,9}),()->false));
        ok(new File(base,"b").list().length==0);
        deny(()->b.install(x->null,()->false));ok(new File(base,"b").list().length==0);
        ModelStore c=store(new File(base,"c"),3);
        deny(()->c.install(ModelStoreTest::good,()->false));ok(new File(base,"c").list().length==0);
        ModelStore d=store(new File(base,"d"),4);AtomicBoolean cancelled=new AtomicBoolean();
        deny(()->d.install(x->{cancelled.set(true);return good(x);},cancelled::get));
        ok(new File(base,"d").list().length==0);
        deny(()->d.install(ModelStoreTest::good,()->true));
        File g=d.install(ModelStoreTest::good,()->false);Files.write(new File(g,"extra").toPath(),new byte[]{0});
        deny(()->d.verified(()->false));
        ok(ModelStore.production(new File(base,"prod")).names().size()==7);
        System.out.println("MODEL_STORE="+n+"/"+n+" PASS");
    }
}
