package ro.spark.memory.neural.lab;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.security.*;
import java.util.*;
import java.util.concurrent.atomic.AtomicBoolean;

/** Private derived TTS audio only. No microphone data, model files or progress. */
public final class VoicePcmCache {
    private static final Object LOCK=new Object();
    private static final int MAGIC=0x53504331, HEADER=76, FOOTER=32;
    private static final long RESERVE=64L*1024*1024;
    public static final long DEFAULT_LIMIT=256L*1024*1024;
    private final File root;
    private final long limit;
    public static final class Audio {
        public final float[] samples; public final int rate;
        Audio(float[] samples,int rate){this.samples=samples;this.rate=rate;}
    }
    public VoicePcmCache(File dir,long bytes){root=dir;limit=Math.max(0,bytes);}
    private static MessageDigest md(){try{return MessageDigest.getInstance("SHA-256");}catch(NoSuchAlgorithmException e){throw new AssertionError(e);}}
    private static String hex(byte[] b){StringBuilder s=new StringBuilder();for(byte x:b)s.append(String.format(Locale.ROOT,"%02x",x&255));return s.toString();}
    public static String key(String identity,int speaker,float speed,String text){
        if(identity==null||identity.isEmpty()||text==null||text.isEmpty()||text.length()>1000||speaker<0||!Float.isFinite(speed)||speed<0.7f||speed>1.3f)throw new IllegalArgumentException();
        MessageDigest d=md();d.update(identity.getBytes(StandardCharsets.UTF_8));d.update((byte)0);
        d.update((speaker+":"+Float.floatToIntBits(speed)+":").getBytes(StandardCharsets.US_ASCII));
        return hex(d.digest(text.getBytes(StandardCharsets.UTF_8)));
    }
    private File safe(String name)throws IOException{
        File r=root.getCanonicalFile();File f=new File(r,name);
        if(!f.equals(f.getCanonicalFile()))throw new IOException("unsafe cache path");return f;
    }
    private static boolean validKey(String key){return key!=null&&key.matches("[a-f0-9]{64}");}
    private static boolean shape(int rate,int n){return rate>=8000&&rate<=48000&&n>0&&n<=rate*180L;}
    private static long size(int n){return HEADER+4L*n+FOOTER;}
    public Audio get(String key,AtomicBoolean cancel){synchronized(LOCK){
        if(!validKey(key)||cancel.get())return null;File f=null;
        try{
            f=safe(key+".pcm");if(!f.isFile())return null;
            if(f.length()<HEADER+FOOTER||f.length()>limit||f.length()>size(48000*180))throw new IOException("cache size");
            MessageDigest digest=md();
            try(DigestInputStream hash=new DigestInputStream(new BufferedInputStream(new FileInputStream(f)),digest);DataInputStream in=new DataInputStream(hash)){
                if(in.readInt()!=MAGIC)throw new IOException("cache magic");byte[] k=new byte[64];in.readFully(k);
                if(!key.equals(new String(k,StandardCharsets.US_ASCII)))throw new IOException("cache identity");
                int rate=in.readInt(),n=in.readInt();if(!shape(rate,n)||f.length()!=size(n))throw new IOException("cache shape");
                float[] pcm=new float[n];for(int i=0;i<n;i++){if((i&4095)==0&&cancel.get())return null;pcm[i]=in.readFloat();if(!Float.isFinite(pcm[i]))throw new IOException("cache sample");}
                hash.on(false);byte[] expected=new byte[FOOTER];in.readFully(expected);
                if(in.read()!=-1||!MessageDigest.isEqual(digest.digest(),expected))throw new IOException("cache digest");
                if(cancel.get())return null;f.setLastModified(System.currentTimeMillis());return new Audio(pcm,rate);
            }
        }catch(IOException|RuntimeException e){if(f!=null)f.delete();return null;}
    }}
    public boolean put(String key,int rate,float[] pcm,AtomicBoolean cancel){synchronized(LOCK){
        if(!validKey(key)||pcm==null||!shape(rate,pcm.length)||size(pcm.length)>limit||cancel.get())return false;
        File stage=null;
        try{
            if(!root.isDirectory()&&!root.mkdirs())return false;
            long need=size(pcm.length);File dest=safe(key+".pcm");
            if(!trim(need,dest)||root.getUsableSpace()<need+RESERVE)return false;
            stage=safe(".part-"+UUID.randomUUID());MessageDigest digest=md();
            try(FileOutputStream file=new FileOutputStream(stage);DigestOutputStream hash=new DigestOutputStream(new BufferedOutputStream(file),digest);DataOutputStream out=new DataOutputStream(hash)){
                out.writeInt(MAGIC);out.write(key.getBytes(StandardCharsets.US_ASCII));out.writeInt(rate);out.writeInt(pcm.length);
                for(int i=0;i<pcm.length;i++){if((i&4095)==0&&cancel.get())return false;if(!Float.isFinite(pcm[i]))return false;out.writeFloat(pcm[i]);}
                hash.on(false);out.write(digest.digest());out.flush();file.getFD().sync();
            }
            if(cancel.get()||stage.length()!=need)return false;
            Files.move(stage.toPath(),dest.toPath(),StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);
            return true;
        }catch(IOException|RuntimeException e){return false;}finally{if(stage!=null)stage.delete();}
    }}
    private boolean trim(long incoming,File dest)throws IOException{
        File[] entries=root.getCanonicalFile().listFiles();if(entries==null)return false;
        List<File> owned=new ArrayList<>();long bytes=0;
        for(File f:entries){if(f.getName().matches("\\.part-[a-f0-9-]{36}")&&f.equals(safe(f.getName()))){f.delete();continue;}
            if(!f.getName().matches("[a-f0-9]{64}\\.pcm")||!f.equals(safe(f.getName()))||!f.isFile())continue;
            bytes+=f.length();owned.add(f);
        }
        owned.sort(Comparator.comparingLong(File::lastModified));
        for(File f:owned){if(bytes+incoming<=limit)break;long n=f.length();if(f.delete())bytes-=n;}
        return bytes+incoming<=limit;
    }
}
