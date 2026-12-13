package ro.spark.memory.neural.lab;
import java.io.*;
import java.nio.file.*;
import java.security.*;
import java.util.*;

public final class PersistentModelFilesTest {
    private static int n;
    private static final byte[] GOOD={1,2,3,4}, BAD={1,2,3,5};
    private static final String HASH=hash(GOOD), KEY=PersistentModelFiles.name("tts",HASH,"voice.bin");
    static String hash(byte[] b){try{StringBuilder s=new StringBuilder();for(byte x:MessageDigest.getInstance("SHA-256").digest(b))s.append(String.format(Locale.ROOT,"%02x",x&255));return s.toString();}catch(Exception e){throw new AssertionError(e);}}
    static void check(boolean b){if(!b)throw new AssertionError("case "+(n+1));n++;}
    static class Library implements PersistentModelFiles.Shared {
        final Map<String,byte[]> data=new HashMap<>();int writes,reads;boolean corruptWrite;
        public InputStream read(String name){reads++;byte[] b=data.get(name);return b==null?null:new ByteArrayInputStream(b);}
        public OutputStream write(String name){writes++;return new ByteArrayOutputStream(){public void close()throws IOException{super.close();data.put(name,corruptWrite?BAD:toByteArray());}};}
    }
    static class Fixture {
        final File installed,cache;final Library lib=new Library();
        Fixture(Path root)throws IOException{Path d=Files.createTempDirectory(root,"case-");installed=Files.createDirectory(d.resolve("installed")).toFile();cache=Files.createDirectory(d.resolve("cache")).toFile();}
        File local(){return new File(installed,"voice.bin");}File dest(){return new File(cache,"voice.bin.ok");}
        PersistentModelFiles.Result sync(PersistentModelFiles.Shared s,PersistentModelFiles.Cancel c)throws IOException{return PersistentModelFiles.sync(installed,cache,"tts","voice.bin",GOOD.length,HASH,s,c);}
        boolean clean(){return Arrays.stream(cache.list()).noneMatch(x->x.startsWith(".library-"));}
    }
    public static void main(String[] args)throws Exception{
        Path root=Files.createTempDirectory("spark-library-test-");Fixture f;
        try{
            f=new Fixture(root);check(f.sync(null,()->false)==PersistentModelFiles.Result.MISSING);
            f=new Fixture(root);Files.write(f.local().toPath(),GOOD);check(f.sync(null,()->false)==PersistentModelFiles.Result.PRESENT);
            f=new Fixture(root);Files.write(f.local().toPath(),GOOD);check(f.sync(f.lib,()->false)==PersistentModelFiles.Result.EXPORTED&&Arrays.equals(f.lib.data.get(KEY),GOOD));
            check(f.sync(f.lib,()->false)==PersistentModelFiles.Result.PRESENT&&f.lib.writes==1);
            f=new Fixture(root);Files.write(f.dest().toPath(),GOOD);check(f.sync(f.lib,()->false)==PersistentModelFiles.Result.EXPORTED);
            f=new Fixture(root);f.lib.data.put(KEY,GOOD);check(f.sync(f.lib,()->false)==PersistentModelFiles.Result.IMPORTED&&Arrays.equals(Files.readAllBytes(f.dest().toPath()),GOOD)&&f.clean());
            f=new Fixture(root);f.lib.data.put(KEY,BAD);check(f.sync(f.lib,()->false)==PersistentModelFiles.Result.MISSING&&!f.dest().exists()&&f.clean());
            f=new Fixture(root);f.lib.data.put(KEY,new byte[]{1,2,3,4,5});check(f.sync(f.lib,()->false)==PersistentModelFiles.Result.MISSING&&f.clean());
            f=new Fixture(root);f.lib.data.put(KEY,new byte[]{1,2});check(f.sync(f.lib,()->false)==PersistentModelFiles.Result.MISSING&&f.clean());
            f=new Fixture(root);Files.write(f.local().toPath(),BAD);f.lib.data.put(KEY,GOOD);check(f.sync(f.lib,()->false)==PersistentModelFiles.Result.IMPORTED&&Arrays.equals(Files.readAllBytes(f.local().toPath()),BAD));
            f=new Fixture(root);Files.write(f.dest().toPath(),BAD);f.lib.data.put(KEY,GOOD);check(f.sync(f.lib,()->false)==PersistentModelFiles.Result.IMPORTED&&Arrays.equals(Files.readAllBytes(f.dest().toPath()),GOOD));
            f=new Fixture(root);Files.write(f.local().toPath(),GOOD);f.lib.data.put(KEY,BAD);check(f.sync(f.lib,()->false)==PersistentModelFiles.Result.EXPORTED&&Arrays.equals(f.lib.data.get(KEY),GOOD));
            f=new Fixture(root);Files.write(f.local().toPath(),GOOD);f.lib.corruptWrite=true;try{f.sync(f.lib,()->false);throw new AssertionError();}catch(IOException e){check(Arrays.equals(Files.readAllBytes(f.local().toPath()),GOOD));}
            f=new Fixture(root);f.lib.data.put(KEY,GOOD);try{f.sync(f.lib,()->true);throw new AssertionError();}catch(IOException e){check(!f.dest().exists()&&f.clean());}
            f=new Fixture(root);f.lib.data.put(KEY,GOOD);final int[] calls={0};try{f.sync(f.lib,()->++calls[0]>=6);throw new AssertionError();}catch(IOException e){check(!f.dest().exists()&&f.clean());}
            try{PersistentModelFiles.name("tts",HASH,"../bad");throw new AssertionError();}catch(IllegalArgumentException e){check(true);}
            try{PersistentModelFiles.name("tts","wrong","voice.bin");throw new AssertionError();}catch(IllegalArgumentException e){check(true);}
            f=new Fixture(root);Path outside=Files.write(root.resolve("outside"),GOOD);Files.createSymbolicLink(f.dest().toPath(),outside);try{f.sync(f.lib,()->false);throw new AssertionError();}catch(IOException e){check(Arrays.equals(Files.readAllBytes(outside),GOOD));}
            System.out.println("PERSISTENT_MODEL_FILES="+n+"/"+n+" PASS");
        }finally{try(java.util.stream.Stream<Path> paths=Files.walk(root)){for(Path p:(Iterable<Path>)paths.sorted(Comparator.reverseOrder())::iterator)Files.deleteIfExists(p);}}
    }
}
