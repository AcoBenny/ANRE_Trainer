package ro.spark.memory.neural.lab;

import java.io.*;
import java.security.*;
import java.util.*;

/** Transactional, data-only model installation. No native loader or network access. */
public final class ModelStore {
    public interface Source { InputStream open(String name) throws IOException; }
    public interface Cancel { boolean cancelled(); }
    private static final Object IO_LOCK=new Object();
    private final File root;
    private final Map<String,String> expected;
    private final long limit;
    private final String revision;
    public static final String REVISION = "supertonic-3-int8-20260511";
    public static ModelStore production(File root) {
        Map<String,String> files = new LinkedHashMap<>();
        files.put("duration_predictor.int8.onnx", "c3eb91414d5ff8a7a239b7fe9e34e7e2bf8a8140d8375ffb14718b1c639325db");
        files.put("text_encoder.int8.onnx", "c7befd5ea8c3119769e8a6c1486c4edc6a3bc8365c67621c881bbb774b9902ff");
        files.put("tts.json", "42078d3aef1cd43ab43021f3c54f47d2d75ceb4e75f627f118890128b06a0d09");
        files.put("unicode_indexer.bin", "8402ca48e5189a8950138580b0fff64db6f072f24ac07cd54ba8b2fbb9883b30");
        files.put("vector_estimator.int8.onnx", "20cd86fa5c6effedfda0e7cffe5b0569ca401c440a0c3a1d72bf39286c0db3fd");
        files.put("vocoder.int8.onnx", "e923d60f53f95eb1ce235f1dc33ec56d9c057823c96fa6f8acf98f32b0da6152");
        files.put("voice.bin", "67d5209b0ee8ce6c74105ffbe12fe6a7628aea3b4ba2fcb308a4a67938a93ce8");
        return new ModelStore(root, files, 200L * 1024L * 1024L);
    }
    public static ModelStore parakeet(File root) {
        Map<String,String> files=new LinkedHashMap<>();
        files.put("parakeet_redux_encoder_10s_i4.tflite","39717b883a0b3bb55b2316dac828306521b3a4337bf6ddcf264b334ca46fe3a8");
        files.put("parakeet_redux_mel_10s.tflite","89cdd51d80f1fb829584b6d8d24e188a8f0c880b1aefae070245b71dc8977ccd");
        files.put("parakeet_redux_decoder_i8.tflite","4af0dbd6d29420b59263f14f224ba249cb53b6fb81c0a56d6cd339e819c8b212");
        files.put("tokenizer.json","bd321b096832a3f270bd3b2a88823957920f1a5c5ada71114a26ea729d0cbe91");
        return new ModelStore(root,files,366530380L,"parakeet-redux-5053f9f2-cpu10");
    }
    ModelStore(File root, Map<String,String> expected, long limit) { this(root,expected,limit,REVISION); }
    private ModelStore(File root, Map<String,String> expected, long limit, String revision) {
        if (root == null || expected.isEmpty() || limit <= 0) throw new IllegalArgumentException();
        this.root = root;
        this.revision = revision;
        this.expected = Collections.unmodifiableMap(new LinkedHashMap<>(expected));
        this.limit = limit;
        for (Map.Entry<String,String> e : expected.entrySet())
            if (!e.getKey().matches("[A-Za-z0-9._-]+") || e.getKey().equals(".") || e.getKey().equals("..") ||
                !e.getValue().matches("[a-f0-9]{64}")) throw new IllegalArgumentException();
    }
    public Set<String> names() { return expected.keySet(); }
    File installedDirectory() throws IOException { return child(root,revision); }
    private File child(File dir, String name) throws IOException {
        File f = new File(dir, name);
        if (!f.getCanonicalFile().equals(new File(dir.getCanonicalFile(), name)))
            throw new IOException("Unexpected linked path");
        return f;
    }
    private static String hex(byte[] bytes) {
        StringBuilder s = new StringBuilder();
        for (byte b : bytes) s.append(String.format(Locale.ROOT, "%02x", b & 255));
        return s.toString();
    }
    private static MessageDigest digest() {
        try { return MessageDigest.getInstance("SHA-256"); }
        catch (NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
    }
    private static void ensure(boolean ok, String message) throws IOException {
        if (!ok) throw new IOException(message);
    }
    private static void check(Cancel cancel) throws IOException {
        ensure(!cancel.cancelled(), "Cancelled");
    }
    private void verifyFile(File file, String hash, long[] total, Cancel cancel) throws IOException {
        ensure(file.isFile() && file.length() > 0, "Missing model file");
        MessageDigest md = digest();
        try (InputStream in = new FileInputStream(file)) {
            transfer(in, null, md, total, cancel);
        }
        ensure(hex(md.digest()).equals(hash), "Model hash mismatch");
    }
    private void transfer(InputStream in, OutputStream out, MessageDigest md,
                          long[] total, Cancel cancel) throws IOException {
        byte[] buffer = new byte[65536];
        int n;
        while ((n = in.read(buffer)) != -1) {
            check(cancel);
            if (n == 0) throw new IOException("Empty read");
            ensure(total[0] <= limit - n, "Model exceeds size limit");
            total[0] += n;
            md.update(buffer, 0, n);
            if (out != null) out.write(buffer, 0, n);
        }
    }
    public File verified(Cancel cancel) throws IOException { synchronized(IO_LOCK){ return verifiedInternal(cancel); } }
    private File verifiedInternal(Cancel cancel) throws IOException {
        File dir = child(root, revision);
        ensure(dir.isDirectory(), "No verified model");
        String[] files = dir.list();
        ensure(files != null && new HashSet<>(Arrays.asList(files)).equals(expected.keySet()), "Unexpected files");
        long[] total = {0};
        for (Map.Entry<String,String> e : expected.entrySet()) {
            check(cancel);
            verifyFile(child(dir,e.getKey()),e.getValue(),total,cancel);
        }
        check(cancel);
        return dir;
    }
    public File install(Source source, Cancel cancel) throws IOException { synchronized(IO_LOCK){ return installInternal(source,cancel,false); } }
    public File repair(Source source, Cancel cancel) throws IOException { synchronized(IO_LOCK){ return installInternal(source,cancel,true); } }
    private File installInternal(Source source, Cancel cancel, boolean replaceInvalid) throws IOException {
        check(cancel);
        ensure(root.isDirectory() || root.mkdirs(), "Model directory unavailable");
        File destination = child(root, revision);
        boolean replacing=false;
        if (destination.exists()) {
            try{return verified(cancel);}catch(IOException invalid){check(cancel);if(!replaceInvalid)throw invalid;replacing=true;}
        }
        // Only a crashed process can leave an old stage while IO_LOCK is held.
        // Never follow symlinks or recursively delete unknown content.
        File[] abandoned=root.listFiles();
        if(abandoned!=null)for(File old:abandoned){
            if(!old.getName().matches("\\.stage-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}"))continue;
            try{
                File safe=child(root,old.getName());if(!safe.isDirectory())continue;
                for(String n:expected.keySet()){File part=child(safe,n);if(part.isFile())part.delete();}
                safe.delete();
            }catch(IOException ignored){}
        }
        File stage = child(root, ".stage-" + UUID.randomUUID().toString());
        ensure(stage.mkdir(), "Cannot stage model");
        boolean committed = false;
        try {
            long[] total = {0};
            for (Map.Entry<String,String> e : expected.entrySet()) {
                check(cancel);
                File f = child(stage,e.getKey());
                MessageDigest md = digest();
                try (InputStream in = source.open(e.getKey())) {
                    ensure(in != null, "Missing source file");
                    try (FileOutputStream out = new FileOutputStream(f)) {
                        transfer(in, out, md, total, cancel);
                        out.getFD().sync();
                    }
                }
                ensure(f.length() > 0 && hex(md.digest()).equals(e.getValue()), "Model hash mismatch");
            }
            check(cancel);
            File backup=null;
            if(replacing){
                // Only move the exact private model directory after complete stage verification.
                backup=child(root,".invalid-"+revision+"-"+UUID.randomUUID());
                ensure(destination.exists()&&destination.renameTo(backup),"Cannot quarantine invalid model");
            }
            if(destination.exists()||!stage.renameTo(destination)){
                if(backup!=null&&!destination.exists())backup.renameTo(destination);
                throw new IOException("Cannot commit model");
            }
            committed = true;
            if(backup!=null&&backup.isDirectory()){
                // Remove only recognized data files, never recursively delete unfamiliar content.
                for(String n:expected.keySet()){try{File old=child(backup,n);if(old.isFile())old.delete();}catch(IOException ignored){}}
                backup.delete();
            }
            return destination;
        } finally {
            if (!committed) {
                for (String n : expected.keySet()) child(stage,n).delete();
                stage.delete();
            }
        }
    }
}
