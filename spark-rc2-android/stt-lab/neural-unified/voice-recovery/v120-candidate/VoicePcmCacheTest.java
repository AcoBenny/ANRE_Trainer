package ro.spark.memory.neural.lab;
import java.io.*;
import java.nio.file.*;
import java.util.*;
import java.util.concurrent.atomic.AtomicBoolean;
public final class VoicePcmCacheTest {
    static int n;static void check(boolean b){if(!b)throw new AssertionError("case "+(n+1));n++;}
    static String key(String t){return VoicePcmCache.key("model-a/ro/8steps",0,1f,t);}
    public static void main(String[] args)throws Exception{
        Path dir=Files.createTempDirectory("spark-audio-");AtomicBoolean c=new AtomicBoolean();
        try{
            File root=dir.resolve("cache").toFile();VoicePcmCache cache=new VoicePcmCache(root,1024);
            String a=key("Varianta A: unu"),b=key("Varianta B: unu"),d=key("Varianta C: unu");float[] pcm=new float[64];pcm[0]=0.32f;pcm[63]=-1f;
            check(!a.equals(b));check(a.equals(key("Varianta A: unu")));check(!a.equals(VoicePcmCache.key("model-b/ro/8steps",0,1f,"Varianta A: unu")));check(!a.equals(VoicePcmCache.key("model-a/ro/8steps",0,1.1f,"Varianta A: unu")));
            check(cache.get(a,c)==null);check(cache.put(a,24000,pcm,c));VoicePcmCache.Audio x=cache.get(a,c);check(x.rate==24000&&Arrays.equals(x.samples,pcm));
            check(new VoicePcmCache(root,1024).get(a,c)!=null);check(cache.get("../bad",c)==null);check(!cache.put(b,1,pcm,c));
            c.set(true);check(cache.get(a,c)==null);check(!cache.put(b,24000,pcm,c));c.set(false);check(cache.get(a,c)!=null);
            float[] invalid=pcm.clone();invalid[1]=Float.NaN;check(!cache.put(b,24000,invalid,c));check(cache.get(b,c)==null);
            File file=new File(root,a+".pcm");try(RandomAccessFile r=new RandomAccessFile(file,"rw")){r.seek(HEADER_FOR_TEST());r.writeInt(7);}check(cache.get(a,c)==null&&!file.exists());
            check(cache.put(a,24000,pcm,c));check(cache.put(b,24000,pcm,c));new File(root,a+".pcm").setLastModified(1);new File(root,b+".pcm").setLastModified(2);
            File unrelated=new File(root,"progress.json");Files.write(unrelated.toPath(),new byte[]{7});check(cache.put(d,24000,pcm,c));check(cache.get(a,c)==null&&cache.get(b,c)!=null&&cache.get(d,c)!=null);check(Files.readAllBytes(unrelated.toPath())[0]==7);
            File moved=new File(root,key("alt")+".pcm");Files.copy(new File(root,b+".pcm").toPath(),moved.toPath());check(cache.get(key("alt"),c)==null&&!moved.exists());
            try(RandomAccessFile r=new RandomAccessFile(new File(root,b+".pcm"),"rw")){r.setLength(80);}check(cache.get(b,c)==null);
            check(new VoicePcmCache(root,10).get(d,c)==null);check(!new VoicePcmCache(root,10).put(a,24000,pcm,c));
            File temp=new File(root,".part-12345678-1234-1234-1234-123456789012");Files.write(temp.toPath(),new byte[]{1});check(cache.put(a,24000,pcm,c)&&!temp.exists());
            check(Arrays.stream(root.list()).noneMatch(y->y.startsWith(".part-")));
            File aliased=new File(dir.toFile(),"alias");Files.createSymbolicLink(aliased.toPath(),root.toPath());VoicePcmCache aliasCache=new VoicePcmCache(aliased,1024);
            check(aliasCache.put(b,24000,pcm,c)&&aliasCache.put(d,24000,pcm,c)&&aliasCache.put(a,24000,pcm,c));
            check(Arrays.stream(root.listFiles()).filter(y->y.getName().endsWith(".pcm")).mapToLong(File::length).sum()<=1024);System.out.println("VOICE_PCM_CACHE="+n+"/"+n+" PASS");
        }finally{try(java.util.stream.Stream<Path> paths=Files.walk(dir)){for(Path p:(Iterable<Path>)paths.sorted(Comparator.reverseOrder())::iterator)Files.deleteIfExists(p);}}
    }
    static int HEADER_FOR_TEST(){return 76;}
}
