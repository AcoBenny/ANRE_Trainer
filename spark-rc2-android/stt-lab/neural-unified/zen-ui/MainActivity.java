package ro.spark.memory;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import android.view.View;
import android.view.WindowInsets;
import android.os.Build;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

public final class MainActivity extends Activity {
    private static final String HOME = "file:///android_asset/index.html";
    private static final int OPEN = 10, SAVE = 11;
    private WebView web;
    private NaturalVoice naturalVoice;
    private UnifiedSpeech unifiedSpeech;
    private SmartVoiceSetup smartSetup;
    private ValueCallback<Uri[]> picker;
    private String pendingExport;
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(Color.rgb(14,21,29));
        getWindow().setNavigationBarColor(Color.rgb(14,21,29));
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(14,21,29));
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setBlockNetworkLoads(true);
        if (Build.VERSION.SDK_INT >= 24) android.webkit.ServiceWorkerController.getInstance().getServiceWorkerWebSettings().setBlockNetworkLoads(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.addJavascriptInterface(new ExportBridge(), "SparkAndroid");
        naturalVoice = new NaturalVoice(this,web,HOME);
        unifiedSpeech = new UnifiedSpeech(this,web,HOME,naturalVoice);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !HOME.equals(request.getUrl().toString());
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, String url) { return !HOME.equals(url); }
            @Override public void onPageFinished(WebView view, String url) {
                if (!HOME.equals(url)) return;
                // The approved bank and HTML stay unchanged. Native adapters attach to this local page.
                if(naturalVoice!=null)naturalVoice.inject();
                if(unifiedSpeech!=null)unifiedSpeech.inject();
                injectZen(view);
                if(smartSetup!=null)smartSetup.restoreLocal();
                view.evaluateJavascript("(function(){const b=document.getElementById('export');if(b)b.onclick=function(){SparkAndroid.saveProgress(JSON.stringify({lab:'SPARK-Memory-Edition',state:s,metrics:metric(s)},null,2));};})()", null);
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (picker != null) picker.onReceiveValue(null);
                picker = callback;
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
                try { startActivityForResult(i, OPEN); } catch (RuntimeException e) { picker.onReceiveValue(null); picker=null; message("Nu se poate deschide selectorul de fișiere."); }
                return true;
            }
        });
        android.widget.LinearLayout shell=new android.widget.LinearLayout(this);
        shell.setOrientation(android.widget.LinearLayout.VERTICAL);
        android.widget.Button testVoice=new android.widget.Button(this);
        testVoice.setText("Test voce · Diagnostic STT");
        testVoice.setAllCaps(false);
        testVoice.setOnClickListener(v -> { if(unifiedSpeech!=null)unifiedSpeech.disarm(); if(naturalVoice!=null)naturalVoice.foreground(false); startActivity(new Intent(this,ro.spark.memory.stt.lab.SpeechLabActivity.class)); });
        android.widget.LinearLayout voiceRow=new android.widget.LinearLayout(this);
        android.widget.Button setupVoice=new android.widget.Button(this);setupVoice.setAllCaps(false);setupVoice.setText("Configurează vocea");
        smartSetup=new SmartVoiceSetup(this,naturalVoice,unifiedSpeech,setupVoice,this::publishSetupStatus);
        testVoice.setText("Diagnostic");
        // No persistent native setup/diagnostic row. Advanced actions live in the WebView settings.
        shell.addView(web,new android.widget.LinearLayout.LayoutParams(-1,0,1f));
        setContentView(shell);
        if (Build.VERSION.SDK_INT >= 35) {
            shell.setOnApplyWindowInsetsListener((v, insets) -> {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                v.setPadding(bars.left,bars.top,bars.right,bars.bottom);
                return insets;
            });
            shell.requestApplyInsets();
        }
        web.loadUrl(HOME);
    }
    private void publishSetupStatus(String text){if(web!=null&&HOME.equals(web.getUrl()))web.evaluateJavascript("window.SparkZen&&window.SparkZen.setupStatus("+org.json.JSONObject.quote(text)+")",null);}
    private String zenAsset(String name)throws java.io.IOException {
        try(java.io.InputStream in=getAssets().open(name);java.io.ByteArrayOutputStream out=new java.io.ByteArrayOutputStream()){
            byte[] buf=new byte[4096];int n;while((n=in.read(buf))!=-1){if(out.size()+n>65536)throw new java.io.IOException("UI asset bound");out.write(buf,0,n);}
            return out.toString("UTF-8");
        }
    }
    private void injectZen(WebView view){
        try{
            String css=zenAsset("zen.css"),script=zenAsset("zen.js");
            view.evaluateJavascript("(function(){if(document.getElementById('zen-style'))return;const x=document.createElement('style');x.id='zen-style';x.textContent="+org.json.JSONObject.quote(css)+";document.head.appendChild(x);})()",null);
            view.evaluateJavascript(script,null);
        }catch(java.io.IOException e){message("Interfața Zen nu a putut fi încărcată.");}
    }
    @Override public void onBackPressed(){
        if(web==null||!HOME.equals(web.getUrl())){super.onBackPressed();return;}
        web.evaluateJavascript("window.SparkZen&&window.SparkZen.back()? 'handled':'exit'",v->{if(!"\"handled\"".equals(v))super.onBackPressed();});
    }
    private void message(String text) { Toast.makeText(this,text,Toast.LENGTH_LONG).show(); }
    private final class ExportBridge {
        @JavascriptInterface public void zenTheme(String theme,String family){runOnUiThread(()->{
            if(web==null||!HOME.equals(web.getUrl())||(!"dark".equals(theme)&&!"light".equals(theme)))return;
            boolean light="light".equals(theme);int color;
            switch(family==null?"":family){
                case "emerald":color=light?0xffeef8f1:0xff061812;break;
                case "ruby":color=light?0xfffbf0f3:0xff1b0c14;break;
                case "amber":color=light?0xfffaf6e9:0xff19150b;break;
                case "sapphire":color=light?0xffedf5fc:0xff061420;break;
                default:return;
            }
            getWindow().setStatusBarColor(color);getWindow().setNavigationBarColor(color);web.setBackgroundColor(color);
            View decor=getWindow().getDecorView();int flags=decor.getSystemUiVisibility();
            int mask=View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            decor.setSystemUiVisibility(light?flags|mask:flags&~mask);
        });}
        @JavascriptInterface public void configureVoice(){runOnUiThread(()->{if(web!=null&&HOME.equals(web.getUrl())&&smartSetup!=null)smartSetup.open();});}
        @JavascriptInterface public void voiceDiagnostic(){runOnUiThread(()->{if(web==null||!HOME.equals(web.getUrl())||smartSetup==null||!smartSetup.canOpenDiagnostic())return;unifiedSpeech.disarm();naturalVoice.foreground(false);startActivity(new Intent(MainActivity.this,ro.spark.memory.stt.lab.SpeechLabActivity.class));});}
        @JavascriptInterface public void saveProgress(String json) {
            runOnUiThread(() -> {
                if (web == null || !HOME.equals(web.getUrl()) || json == null || json.length() > 20*1024*1024 || pendingExport != null) return;
                pendingExport = json;
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/json");
                intent.putExtra(Intent.EXTRA_TITLE,"SPARK_Memory_Progress.json");
                try { startActivityForResult(intent,SAVE); } catch(RuntimeException e) { pendingExport=null; message("Exportul nu a putut fi deschis."); }
            });
        }
    }
    @Override protected void onActivityResult(int requestCode,int resultCode,Intent data) {
        super.onActivityResult(requestCode,resultCode,data);
        if(unifiedSpeech!=null&&unifiedSpeech.result(requestCode,resultCode,data))return;
        if(naturalVoice!=null&&naturalVoice.result(requestCode,resultCode,data))return;
        Uri uri = resultCode == RESULT_OK && data != null ? data.getData() : null;
        if (requestCode == OPEN && picker != null) {
            ValueCallback<Uri[]> cb=picker; picker=null; cb.onReceiveValue(uri==null?null:new Uri[]{uri});
        } else if (requestCode == SAVE) {
            String json=pendingExport; pendingExport=null;
            if (uri == null || json == null) return;
            try (OutputStream out=getContentResolver().openOutputStream(uri,"wt")) {
                if(out==null) throw new java.io.IOException("No output stream");
                out.write(json.getBytes(StandardCharsets.UTF_8)); message("Progres exportat.");
            } catch(Exception e) { message("Export nereușit. Încearcă din nou."); }
        }
    }
    @Override protected void onResume() { super.onResume(); if(naturalVoice!=null)naturalVoice.foreground(true); if(unifiedSpeech!=null)unifiedSpeech.foreground(true); if(smartSetup!=null)smartSetup.foreground(true); }
    @Override protected void onPause() { if(smartSetup!=null)smartSetup.foreground(false); if(unifiedSpeech!=null)unifiedSpeech.foreground(false); if(naturalVoice!=null)naturalVoice.foreground(false); super.onPause(); }
    @Override protected void onDestroy() {
        if(smartSetup!=null){smartSetup.close();smartSetup=null;}
        if(unifiedSpeech!=null){unifiedSpeech.close();unifiedSpeech=null;}
        if(naturalVoice!=null){naturalVoice.close();naturalVoice=null;}
        if(picker!=null){picker.onReceiveValue(null);picker=null;}
        if(web!=null){web.removeJavascriptInterface("SparkAndroid");web.destroy();web=null;}
        super.onDestroy();
    }
}
