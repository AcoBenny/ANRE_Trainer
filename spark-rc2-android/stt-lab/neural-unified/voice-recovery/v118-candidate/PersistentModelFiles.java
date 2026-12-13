package ro.spark.memory.neural.lab;

import java.io.*;
import java.security.*;
import java.util.*;

/** One data file at a time; no native inference, network, or progress state. */
public final class PersistentModelFiles {
    public interface Cancel { boolean cancelled(); }
    public interface Open { InputStream open() throws IOException; }
    public interface Shared {
        InputStream read(String name) throws IOException; // null means absent
        OutputStream write(String name) throws IOException;
    }
    public enum Result { PRESENT, IMPORTED, EXPORTED, MISSING }
    public static String name(String pack,String hash,String file) {
        if(!pack.matches("[a-z0-9-]+")||!hash.matches("[a-f0-9]{64}")||!file.matches("[A-Za-z0-9._-]+")||file.equals(".")||file.equals(".."))throw new IllegalArgumentException();
        return pack+"-"+hash+"-"+file;
    }
    static void check(Cancel c)throws IOException{if(c.cancelled())throw new IOException("Anulat");}
    static boolean transfer(InputStream input,OutputStream output,long size,String hash,Cancel c)throws IOException{
        if(input==null)return false;
        try(InputStream in=input){
            MessageDigest md;
            try{md=MessageDigest.getInstance("SHA-256");}catch(NoSuchAlgorithmException e){throw new AssertionError(e);}
            byte[] buf=new byte[65536];long total=0;
            for(;;){check(c);int n=in.read(buf);if(n==-1)break;if(n<=0||n>size-total)return false;total+=n;md.update(buf,0,n);if(output!=null)output.write(buf,0,n);}
            StringBuilder hex=new StringBuilder();for(byte b:md.digest())hex.append(String.format(Locale.ROOT,"%02x",b&255));
            check(c);return total==size&&hash.equals(hex.toString());
        }
    }
    static boolean valid(File f,long size,String hash,Cancel c)throws IOException{
        check(c);return f.isFile()&&f.length()==size&&transfer(new FileInputStream(f),null,size,hash,c);
    }
    static File safe(File dir,String name)throws IOException{
        File f=new File(dir,name);
        if(!f.getCanonicalFile().equals(new File(dir.getCanonicalFile(),name)))throw new IOException("Cale nevalidă");
        return f;
    }
    /** A verified local file always wins. Invalid or interrupted shared files never enter the loader. */
    public static Result sync(File installed,File cache,String pack,String file,long size,String hash,Shared shared,Cancel c)throws IOException{
        String key=name(pack,hash,file);check(c);
        File dest=safe(cache,file+".ok");
        File local=installed==null?null:safe(installed,file);
        if(local==null||!valid(local,size,hash,c))local=valid(dest,size,hash,c)?dest:null;
        if(shared==null)return local==null?Result.MISSING:Result.PRESENT;
        if(local!=null){
            if(transfer(shared.read(key),null,size,hash,c))return Result.PRESENT;
            check(c);
            try(OutputStream out=shared.write(key)){
                if(out==null||!transfer(new FileInputStream(local),out,size,hash,c))throw new IOException("Export incomplet");
            }
            if(!transfer(shared.read(key),null,size,hash,c))throw new IOException("Verificarea exportului a eșuat");
            return Result.EXPORTED;
        }
        if(!cache.isDirectory()&&!cache.mkdirs())throw new IOException("Cache indisponibil");
        File stage=safe(cache,".library-"+UUID.randomUUID());
        try{
            InputStream in=shared.read(key);if(in==null)return Result.MISSING;
            boolean ok;
            try(InputStream owned=in;FileOutputStream out=new FileOutputStream(stage)){
                ok=transfer(owned,out,size,hash,c);if(ok)out.getFD().sync();
            }
            if(!ok)return Result.MISSING;
            check(c);
            if(valid(dest,size,hash,c))return Result.PRESENT;
            if(dest.exists()&&!dest.delete())throw new IOException("Cache invalid");
            if(!stage.renameTo(dest))throw new IOException("Import nereușit");
            return Result.IMPORTED;
        }finally{stage.delete();}
    }
}
