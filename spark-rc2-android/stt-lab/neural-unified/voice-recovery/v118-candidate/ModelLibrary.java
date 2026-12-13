package ro.spark.memory.neural.lab;

import android.content.ContentResolver;
import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import java.io.*;

/** SAF access to the owner-selected local Documents/SPARK directory only. */
public final class ModelLibrary implements PersistentModelFiles.Shared {
    private static final String AUTH="com.android.externalstorage.documents";
    private static final String ROOT="primary:Documents/SPARK";
    private final ContentResolver resolver;
    private final Uri tree,models;
    public static boolean allowed(Uri uri){
        try{return uri!=null&&"content".equals(uri.getScheme())&&AUTH.equals(uri.getAuthority())&&DocumentsContract.isTreeUri(uri)&&ROOT.equals(DocumentsContract.getTreeDocumentId(uri));}
        catch(RuntimeException e){return false;}
    }
    public ModelLibrary(Context c,Uri selected)throws IOException{
        if(!allowed(selected))throw new IOException("Alege memoria internă / Documents / SPARK.");
        resolver=c.getContentResolver();tree=selected;
        Uri root=DocumentsContract.buildDocumentUriUsingTree(tree,ROOT);
        Uri found=find(root,"Models",true);
        models=found!=null?found:create(root,"Models",DocumentsContract.Document.MIME_TYPE_DIR);
    }
    private Uri find(Uri parent,String name,boolean directory)throws IOException{
        Uri children=DocumentsContract.buildChildDocumentsUriUsingTree(tree,DocumentsContract.getDocumentId(parent));
        String[] columns={DocumentsContract.Document.COLUMN_DOCUMENT_ID,DocumentsContract.Document.COLUMN_DISPLAY_NAME,DocumentsContract.Document.COLUMN_MIME_TYPE};
        Uri found=null;
        try(Cursor c=resolver.query(children,columns,null,null,null)){
            if(c==null)throw new IOException("Biblioteca locală nu este accesibilă");
            while(c.moveToNext()){
                if(!name.equals(c.getString(1)))continue;
                if(found!=null||directory!=DocumentsContract.Document.MIME_TYPE_DIR.equals(c.getString(2)))throw new IOException("Fișier ambiguu în bibliotecă: "+name);
                found=DocumentsContract.buildDocumentUriUsingTree(tree,c.getString(0));
            }
        }catch(RuntimeException e){throw new IOException("Acces la bibliotecă refuzat",e);}
        return found;
    }
    private Uri create(Uri parent,String name,String mime)throws IOException{
        Uri result=DocumentsContract.createDocument(resolver,parent,mime,name);
        if(result==null)throw new IOException("Nu se poate crea: "+name);
        Uri exact=find(parent,name,DocumentsContract.Document.MIME_TYPE_DIR.equals(mime));
        if(exact==null||!DocumentsContract.getDocumentId(exact).equals(DocumentsContract.getDocumentId(result)))throw new IOException("Nume document modificat");
        return exact;
    }
    public InputStream read(String name)throws IOException{
        Uri f=find(models,name,false);return f==null?null:resolver.openInputStream(f);
    }
    public OutputStream write(String name)throws IOException{
        Uri f=find(models,name,false);if(f==null)f=create(models,name,"application/octet-stream");
        return resolver.openOutputStream(f,"wt");
    }
    /** Existing catalog is the only authority for file names, lengths and hashes. */
    public static long sync(File files,SmartModelDownload.Pack pack,ModelLibrary library,ModelStore.Cancel cancel)throws IOException{
        ModelStore store=pack.store(files);
        File cache=PersistentModelFiles.safe(new File(files,"smart-model-cache"),pack.id+"-"+pack.rev);
        long missing=0;
        for(SmartModelDownload.Item item:pack.items){
            PersistentModelFiles.Result result=PersistentModelFiles.sync(store.installedDirectory(),cache,pack.id,item.name,item.bytes,item.sha,library,cancel::cancelled);
            if(result==PersistentModelFiles.Result.MISSING)missing+=item.bytes;
        }
        return missing;
    }
}
