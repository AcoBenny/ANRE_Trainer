package ro.spark.memory.stt.lab;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.speech.SpeechRecognizer;
import android.speech.RecognizerIntent;
import android.speech.RecognitionSupport;
import android.speech.RecognitionSupportCallback;
import android.speech.RecognitionListener;
import android.content.Intent;
import android.media.AudioManager;
import android.media.AudioDeviceInfo;
import android.os.Handler;
import android.os.Looper;
import android.text.InputFilter;
import android.text.InputType;
import android.view.WindowInsets;
import android.view.inputmethod.InputMethodManager;
import android.widget.*;
import java.util.ArrayList;
import java.util.Locale;
import java.text.Normalizer;

/** Isolated foreground benchmark. No answer submission or access to exam state. */
public final class SpeechLabActivity extends Activity implements AndroidSpeechProbe.Sink {
    private static final int MIC=71;
    private static final String[] RO={"Varianta B","Răspunsul C","Următoarea întrebare","Repetă întrebarea","Oprește hands-free","Continuă automat","Nu B","A sau C","Tensiunea este de 230 de volți","Rezistența este de 4,7 kiloohmi"};
    private static final String[] EN={"Answer B","Answer C","Next question","Repeat the question","Stop hands-free","Continue automatically","Not B","A or C","Voltage is 230 volts","Resistance is 4.7 kiloohms"};
    private AndroidSpeechProbe probe;
    private TextView status,partial,comparison,capabilities;
    private EditText transcript;
    private Spinner language,sample,condition;
    private Button local,service,keyboard,confirm,stop,languageCheck;
    private SpeechRecognizer supportProbe;
    private long supportEpoch;
    private final Handler supportHandler=new Handler(Looper.getMainLooper());
    private Runnable supportTimeout;
    private String rawFinal,referenceAtStart;
    private TextView rawMetric;
    private boolean foreground,busy;
    private String active;
    private long sequence,started;
    private String[] phrases=RO;
    private String source="manual";
    private ArrayList<String> alternatives=new ArrayList<>();

    private TextView text(String value){TextView v=new TextView(this);v.setText(value);v.setTextSize(16);v.setPadding(0,8,0,8);return v;}
    private Button button(String value){Button b=new Button(this);b.setText(value);b.setAllCaps(false);b.setMinHeight(dp(48));return b;}
    private int dp(int value){return Math.round(value*getResources().getDisplayMetrics().density);}
    private Spinner spinner(String[] values){Spinner s=new Spinner(this);setItems(s,values);return s;}
    private void setItems(Spinner s,String[] values){ArrayAdapter<String> a=new ArrayAdapter<>(this,android.R.layout.simple_spinner_item,values);a.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);s.setAdapter(a);}
    @Override public void onCreate(Bundle saved){
        super.onCreate(saved);
        probe=new AndroidSpeechProbe(this,this);
        ScrollView scroll=new ScrollView(this);
        scroll.setFillViewport(true);
        LinearLayout content=new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);content.setPadding(dp(16),dp(12),dp(16),dp(16));
        scroll.addView(content);
        TextView title=text("Test voce · ANRE");title.setTextSize(24);content.addView(title);
        content.addView(text("Test independent. Nu trimite răspunsuri la examen și nu salvează înregistrări. Serviciul Android sau tastatura pot avea propriile politici de prelucrare."));
        capabilities=text("");content.addView(capabilities);
        languageCheck=button("Verifică limbile locale și intrările audio");content.addView(languageCheck);
        languageCheck.setOnClickListener(v->checkLanguages());
        content.addView(text("Limba"));
        language=spinner(new String[]{"Română (ro-RO)","English (en-US)"});content.addView(language);
        content.addView(text("Mediul de test (ales manual)"));
        condition=spinner(new String[]{"Liniște","Zgomot constant","Voci suprapuse","Mod avion"});content.addView(condition);
        content.addView(text("Fraza de referință"));
        sample=spinner(RO);content.addView(sample);
        local=button("Ascultă · Android offline");service=button("Ascultă · serviciu Android");
        keyboard=button("Tastatură / Gboard");stop=button("STOP microfon ANRE");
        content.addView(local);content.addView(service);content.addView(keyboard);content.addView(stop);
        status=text("Pregătit. Alege o metodă.");content.addView(status);
        partial=text("");content.addView(partial);
        transcript=new EditText(this);
        transcript.setHint("Transcriere / text introdus de tine");
        transcript.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_FLAG_MULTI_LINE);
        transcript.setFilters(new InputFilter[]{new InputFilter.LengthFilter(500)});
        transcript.setSaveEnabled(false);transcript.setFreezesText(false);transcript.setMinLines(2);content.addView(transcript);
        confirm=button("Compară cu fraza");content.addView(confirm);
        comparison=text("");content.addView(comparison);
        rawMetric=text("Măsurare brută STT: indisponibilă până la rezultat final.");content.addView(rawMetric);
        Button exit=button("Înapoi la ANRE");content.addView(exit);
        setContentView(scroll);
        if(Build.VERSION.SDK_INT>=35){
            scroll.setOnApplyWindowInsetsListener((v,insets)->{
                android.graphics.Insets bars=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());
                v.setPadding(bars.left,bars.top,bars.right,bars.bottom);return insets;
            });scroll.requestApplyInsets();
        }
        language.setOnItemSelectedListener(new android.widget.AdapterView.OnItemSelectedListener(){
            public void onItemSelected(AdapterView<?> p,android.view.View v,int pos,long id){
                phrases=pos==0?RO:EN;setItems(sample,phrases);clearText();
            }
            public void onNothingSelected(AdapterView<?> p){}
        });
        local.setOnClickListener(v->start(true,false));
        service.setOnClickListener(v->new AlertDialog.Builder(this).setTitle("Serviciu Android")
            .setMessage("Acest serviciu poate trimite vocea către servere externe. Ești de acord pentru această încercare?")
            .setNegativeButton("Nu",null).setPositiveButton("Da, o încercare",(d,w)->start(false,true)).show());
        keyboard.setOnClickListener(v->new AlertDialog.Builder(this).setTitle("Dictare din tastatură")
            .setMessage("Tastatura instalată poate procesa vocea online. ANRE nu controlează microfonul Gboard și nu poate confirma funcționarea offline. Apasă tu microfonul tastaturii, dacă există.")
            .setNegativeButton("Renunță",null).setPositiveButton("Deschide tastatura",(d,w)->{
                if(!foreground||busy)return;source="keyboard-or-typed";started=0;transcript.requestFocus();
                ((InputMethodManager)getSystemService(Context.INPUT_METHOD_SERVICE)).showSoftInput(transcript,InputMethodManager.SHOW_IMPLICIT);
                status.setText("Introdu textul sau folosește microfonul tastaturii.");
            }).show());
        stop.setOnClickListener(v->{probe.cancel();status.setText("Microfon ANRE oprit. Pentru dictarea tastaturii folosește STOP din tastatură.");});
        confirm.setOnClickListener(v->compare());
        exit.setOnClickListener(v->finish());
        availability();updateControls(false);
    }
    private void availability(){
        boolean onDevice=Build.VERSION.SDK_INT>=31&&SpeechRecognizer.isOnDeviceRecognitionAvailable(this);
        boolean system=SpeechRecognizer.isRecognitionAvailable(this);
        capabilities.setText("Android API "+Build.VERSION.SDK_INT+" · serviciu local: "+(onDevice?"disponibil":"indisponibil")+
            " · serviciu implicit: "+(system?"disponibil":"indisponibil")+
            "\nDisponibilitatea serviciului nu dovedește suportul limbii sau precizia.");
    }
    private void clearSupport(){
        ++supportEpoch;
        if(supportTimeout!=null){supportHandler.removeCallbacks(supportTimeout);supportTimeout=null;}
        if(supportProbe!=null){try{supportProbe.destroy();}catch(RuntimeException ignored){}supportProbe=null;}
    }
    private void checkLanguages(){
        if(!foreground||busy)return;
        clearSupport();availability();
        StringBuilder inputs=new StringBuilder("\nIntrări audio detectate (nu selecția serviciului STT):");
        AudioManager audio=(AudioManager)getSystemService(Context.AUDIO_SERVICE);
        if(audio!=null){AudioDeviceInfo[] devices=audio.getDevices(AudioManager.GET_DEVICES_INPUTS);int count=0;
            for(AudioDeviceInfo d:devices){if(count++>=12)break;inputs.append("\n• ").append(d.getProductName()).append(" · tip ").append(d.getType());}}
        capabilities.append(inputs.toString());
        if(Build.VERSION.SDK_INT<33||!SpeechRecognizer.isOnDeviceRecognitionAvailable(this)){capabilities.append("\nInventarul limbilor locale necesită API33 și serviciu on-device.");return;}
        final long ticket=++supportEpoch;
        try{
            supportProbe=SpeechRecognizer.createOnDeviceSpeechRecognizer(this);
            supportProbe.setRecognitionListener(new RecognitionListener(){public void onReadyForSpeech(Bundle p){}public void onBeginningOfSpeech(){}public void onRmsChanged(float v){}public void onBufferReceived(byte[] b){}public void onEndOfSpeech(){}public void onError(int e){}public void onResults(Bundle b){}public void onPartialResults(Bundle b){}public void onEvent(int t,Bundle b){}});
            Intent request=new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,RecognizerIntent.LANGUAGE_MODEL_FREE_FORM).putExtra(RecognizerIntent.EXTRA_LANGUAGE,language.getSelectedItemPosition()==0?"ro-RO":"en-US").putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE,true);
            supportTimeout=()->{if(ticket==supportEpoch){clearSupport();capabilities.append("\nVerificare limbi: timeout.");}};
            supportHandler.postDelayed(supportTimeout,5000);
            supportProbe.checkRecognitionSupport(request,getMainExecutor(),new RecognitionSupportCallback(){
                public void onSupportResult(RecognitionSupport result){if(ticket!=supportEpoch||!foreground)return;clearSupport();capabilities.append("\nLimbi locale raportate instalate: "+result.getInstalledOnDeviceLanguages());}
                public void onError(int error){if(ticket!=supportEpoch||!foreground)return;clearSupport();capabilities.append("\nInventar indisponibil: "+error);}
            });
        }catch(RuntimeException e){clearSupport();capabilities.append("\nVerificare limbi indisponibilă.");}
    }
    private void updateControls(boolean activeNow){
        busy=activeNow;local.setEnabled(!busy);service.setEnabled(!busy);keyboard.setEnabled(!busy);
        language.setEnabled(!busy);sample.setEnabled(!busy);condition.setEnabled(!busy);
        confirm.setEnabled(!busy);transcript.setEnabled(!busy);stop.setEnabled(busy);languageCheck.setEnabled(!busy);
    }
    private void clearText(){if(transcript!=null){transcript.setText("");partial.setText("");comparison.setText("");alternatives.clear();source="manual";started=0;rawFinal=null;referenceAtStart=null;if(rawMetric!=null)rawMetric.setText("Măsurare brută STT: indisponibilă.");}}
    private void start(boolean strict,boolean consent){
        if(!foreground||busy)return;
        clearSupport();
        if(strict&&(Build.VERSION.SDK_INT<31||!SpeechRecognizer.isOnDeviceRecognitionAvailable(this))){
            status.setText("Serviciul local nu este disponibil. Nu se trece automat online.");return;}
        if(checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED){
            status.setText("Acordă permisiunea microfonului, apoi apasă din nou Ascultă.");
            requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO},MIC);return;
        }
        ((InputMethodManager)getSystemService(Context.INPUT_METHOD_SERVICE)).hideSoftInputFromWindow(transcript.getWindowToken(),0);
        clearText();
        source=strict?"android-local":"android-service";
        referenceAtStart=phrases[sample.getSelectedItemPosition()];
        String id="stt-"+(++sequence);
        active=id;started=SystemClock.elapsedRealtime();updateControls(true);
        boolean accepted=probe.start(id,language.getSelectedItemPosition()==0?"ro-RO":"en-US",strict,consent);
        if(!accepted&&id.equals(active)){active=null;updateControls(false);status.setText("Pornirea nu a fost acceptată.");}
    }
    @Override public void state(String id,String state){
        if(!id.equals(active))return;
        status.setText(state);
        if(!"STARTING".equals(state)&&!"LISTENING".equals(state)&&!"PROCESSING".equals(state)){
            active=null;updateControls(false);partial.setText("");
        }
    }
    @Override public void partial(String id,String value){if(id.equals(active))partial.setText("Parțial: "+value);}
    @Override public void result(String id,ArrayList<String> values,float[] confidence){
        if(!id.equals(active)||!foreground)return;
        long ms=SystemClock.elapsedRealtime()-started;
        active=null;updateControls(false);alternatives=new ArrayList<>(values);
        partial.setText("Alternative finale: "+android.text.TextUtils.join(" | ",values));
        rawFinal=values.get(0);transcript.setText(rawFinal);status.setText("Rezultat final · "+ms+" ms. Verifică și compară manual.");
        rawMetric.setText("Rezultat brut (înainte de editare): "+rawFinal+"\nReferință: "+referenceAtStart+"\nWER normalizat: "+String.format(Locale.ROOT,"%.1f%%",100.0*SttMetrics.wer(normalize(referenceAtStart),normalize(rawFinal)))+" · latență totală "+ms+" ms");
    }
    private static String normalize(String s){return Normalizer.normalize(s,Normalizer.Form.NFD).replaceAll("\\p{M}+","")
        .toLowerCase(Locale.ROOT).replaceAll("[^\\p{L}\\p{N}]+"," ").trim().replaceAll("\\s+"," ");}
    private void compare(){
        String raw=transcript.getText().toString();
        if(raw.trim().isEmpty()){comparison.setText("Nu există text.");return;}
        String expected=phrases[sample.getSelectedItemPosition()];
        boolean cyrillic=raw.matches("(?s).*[\\u0400-\\u052f].*");
        comparison.setText((cyrillic?"ALERTĂ: alfabet chirilic":normalize(expected).equals(normalize(raw))?"Potrivire normalizată":"Diferență de transcriere")+
            "\nReferință: "+expected+"\nText verificat: "+raw+"\nMetodă selectată: "+source+
            "\nMediu declarat: "+condition.getSelectedItem()+"\nComparație manuală, textul poate fi editat. Nu este un rezultat WER automat și nu afectează examenul.");
    }
    @Override protected void onResume(){super.onResume();foreground=true;probe.foreground(true);availability();}
    @Override protected void onPause(){foreground=false;clearSupport();probe.foreground(false);active=null;updateControls(false);super.onPause();}
    @Override protected void onDestroy(){clearSupport();probe.close();super.onDestroy();}
}
