"use strict";
const lab="spark-rc2-android/stt-lab/neural-unified/",rec="spark-rc2-android/stt-lab/neural-unified/voice-recovery/";
const pins={
  "spark-rc2-android/stt-lab/neural-unified/zen-ui/SmartVoiceSetup.java": "b569d58c113bee903c8124eb251b6a5dfe9243ca",
  "spark-rc2-android/stt-lab/neural-unified/zen-ui/MainActivity.java": "4e0d97ec2b6feebc6df1b84b7aaa3e8cf3566376"
};
function transform(f){
 const a=lab+"zen-ui/SmartVoiceSetup.java",m=lab+"zen-ui/MainActivity.java",b=rec+"build_v118.sh";
 function r(p,x,y){if(f[p].split(x).length!==2)throw Error("anchor "+p+" "+x.slice(0,100));f[p]=f[p].replace(x,y);}
 r(a,"private AtomicBoolean cancel=new AtomicBoolean();",`private AtomicBoolean cancel=new AtomicBoolean();
    private static final int LIBRARY_REQUEST=193;
    private boolean selectingLibrary;
    private Uri libraryUri(){
        String value=host.getSharedPreferences("spark-voice-library",0).getString("tree","");
        Uri uri=value.isEmpty()?null:Uri.parse(value);
        if(!ModelLibrary.allowed(uri))return null;
        for(UriPermission permission:host.getContentResolver().getPersistedUriPermissions())
            if(uri.equals(permission.getUri())&&permission.isReadPermission()&&permission.isWritePermission())return uri;
        return null;
    }
    private void selectLibrary(){
        if(closed||busy||!foreground||selectingLibrary)return;
        Intent picker=new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        picker.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION|Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION|Intent.FLAG_GRANT_PREFIX_URI_PERMISSION);
        picker.putExtra(android.provider.DocumentsContract.EXTRA_INITIAL_URI,Uri.parse("content://com.android.externalstorage.documents/document/primary%3ADocuments"));
        selectingLibrary=true;
        try{host.startActivityForResult(picker,LIBRARY_REQUEST);}
        catch(RuntimeException e){selectingLibrary=false;notice("Selectorul folderului nu este disponibil.");}
    }
    boolean libraryResult(int request,int result,Intent data){
        if(request!=LIBRARY_REQUEST)return false;
        selectingLibrary=false;
        if(closed||result!=Activity.RESULT_OK||data==null)return true;
        Uri uri=data.getData();
        if(!ModelLibrary.allowed(uri)){notice("Creează și alege Documents/SPARK din memoria internă.");return true;}
        int flags=data.getFlags()&(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
        if(flags!=(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION)){notice("Folderul necesită acces de citire și scriere.");return true;}
        try{
            host.getContentResolver().takePersistableUriPermission(uri,flags);
            if(!host.getSharedPreferences("spark-voice-library",0).edit().putString("tree",uri.toString()).commit())throw new IllegalStateException();
            notice("Biblioteca Documents/SPARK conectată. Apasă Configurează vocea pentru sincronizare.");
        }catch(RuntimeException e){notice("Accesul persistent nu a putut fi salvat.");}
        return true;
    }`);
 r(a,"if(closed||busy||!foreground||dialog!=null)return;\n        if(!tts.canConfigure()", "if(closed||busy||!foreground||dialog!=null||selectingLibrary)return;\n        if(!tts.canConfigure()");
 r(a,"if(accepted(host)){chooseNetwork(terms);return;}","if(accepted(host)){chooseLibraryAction(terms);return;}");
 r(a,"ui.post(()->chooseNetwork(terms));","ui.post(()->chooseLibraryAction(terms));");
 r(a,"    private void chooseNetwork(String terms){",`    private void chooseLibraryAction(String terms){
        if(closed||busy||!foreground||dialog!=null||selectingLibrary||!accepted(host))return;
        Uri saved=libraryUri();
        String[] actions=saved==null?
            new String[]{"Conectează folderul Documents/SPARK","Descarcă numai fișierele lipsă","Verifică modelele din aplicație"}:
            new String[]{"Sincronizează biblioteca offline","Descarcă numai fișierele lipsă","Schimbă folderul / acordă acces din nou","Deconectează biblioteca (păstrează fișierele)"};
        AlertDialog menu=new AlertDialog.Builder(host).setTitle("Modele vocale")
            .setItems(actions,(d,w)->ui.post(()->{
                if(w==0){if(saved==null)selectLibrary();else begin(null);}
                else if(w==1)chooseNetwork(terms);
                else if(w==2){if(saved==null)begin(null);else selectLibrary();}
                else if(w==3&&saved!=null){
                    if(!host.getSharedPreferences("spark-voice-library",0).edit().remove("tree").commit()){notice("Deconectarea nu a fost salvată.");return;}
                    try{host.getContentResolver().releasePersistableUriPermission(saved,Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION);}catch(RuntimeException ignored){}
                    notice("Biblioteca deconectată. Fișierele și progresul au rămas intacte.");
                }
            })).setNegativeButton("Renunță",null).create();
        dialog=menu;menu.setOnDismissListener(d->{if(dialog==menu)dialog=null;});menu.show();
    }
    private void chooseNetwork(String terms){`);
 r(a,'.setTitle("Descarcă vocea • max. 512 MB")','.setTitle("Descarcă doar modelele lipsă • max. 512 MB")');
 r(a,'worker.execute(()->run(t,mode));','final Uri selected=libraryUri();worker.execute(()->run(t,mode,selected));');
 r(a,'private void run(AtomicBoolean t,DownloadNetworkPolicy.Mode mode){','private void run(AtomicBoolean t,DownloadNetworkPolicy.Mode mode,Uri selected){');
 r(a,'Connection connection=new Connection(t,mode);long totalBytes=SmartModelDownload.totalBytes(),done=0;',`Connection connection=new Connection(t,mode);long totalBytes=SmartModelDownload.totalBytes(),done=0;
            ModelLibrary library=selected==null?null:new ModelLibrary(host,selected);
            long missingBytes=0;
            // Sync all packs before any network access. Existing private files and verified cache win.
            for(SmartModelDownload.Pack pack:SmartModelDownload.packs()){
                update(t,"Verificare bibliotecă · "+pack.id());
                missingBytes+=ModelLibrary.sync(files,pack,library,t::get);
            }
            update(t,"Lipsesc "+missingBytes+" bytes; restul se reutilizează.");
            boolean incomplete=false;`);
 r(a,'final long previous=done;',`final long localMissing=ModelLibrary.sync(files,pack,null,t::get);
                if(mode==null&&localMissing>0){incomplete=true;continue;}
                final long previous=done;`);
 r(a,'()->{connection.checked();},','()->{if(t.get()||mode==null)throw new IOException("Descărcare neautorizată");connection.checked();},');
 r(a,'url->connection.checked().openConnection(url)','url->{if(mode==null)throw new IOException("Offline");return connection.checked().openConnection(url);}');
 r(a,'store.repair(source,t::get);store.verified(t::get);done+=pack.bytes();','store.repair(source,t::get);store.verified(t::get);if(library!=null)ModelLibrary.sync(files,pack,library,t::get);done+=pack.bytes();');
 r(a,'try{source.cleanup();}catch(IOException ignored){}\n            }\n        }catch(Exception e)',`try{source.cleanup();}catch(IOException ignored){}
            }
            result=incomplete?"Bibliotecă parțială · lipsesc "+missingBytes+" bytes. Descarcă numai fișierele lipsă.":library==null?"Modele verificate local. Conectează Documents/SPARK pentru backup.":"Modele verificate · biblioteca Documents/SPARK sincronizată.";
        }catch(Exception e)`);
 r(m,'super.onActivityResult(requestCode,resultCode,data);','super.onActivityResult(requestCode,resultCode,data);\n        if(smartSetup!=null&&smartSetup.libraryResult(requestCode,resultCode,data))return;');
 r(b,'cp "$REC/v118-candidate/VoiceMemoryPolicy.java" "$tmp/app/src/main/java/ro/spark/memory/neural/lab/"','cp "$REC/v118-candidate/"{VoiceMemoryPolicy,PersistentModelFiles,ModelLibrary}.java "$tmp/app/src/main/java/ro/spark/memory/neural/lab/"');
 return f;
}
module.exports={transform,pins};
if(require.main===module){
 const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
 const checkout=process.argv[2];if(!checkout)throw Error("supply disposable checkout after v118 generators");
 const blob=s=>crypto.createHash("sha1").update("blob "+Buffer.byteLength(s)+"\0").update(s).digest("hex");
 const f={};for(const [p,sha] of Object.entries(pins)){const raw=fs.readFileSync(path.join(checkout,p),"utf8");if(blob(raw)!==sha)throw Error("Frozen source mismatch: "+p);f[p]=raw;}
 const build=rec+"build_v118.sh";
 f[build]=fs.readFileSync(path.join(checkout,build),"utf8");
 if(crypto.createHash("sha256").update(f[build]).digest("hex")!=="78fbf6a3f4c497626b2ae9642e06d846c5ef8ce699caaab3194a76790367c16a")throw Error("Unexpected v118 build recipe");
 const out=transform(f);for(const [p,s] of Object.entries(out))fs.writeFileSync(path.join(checkout,p),s);
 console.log("PERSISTENT_MODEL_LIBRARY_OVERLAY=GENERATED; ANDROID_NOT_COMPILED");
}
