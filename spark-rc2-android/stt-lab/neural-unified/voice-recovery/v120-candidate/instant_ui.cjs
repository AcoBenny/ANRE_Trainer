"use strict";
function transformUi(natural,host,zen,css){
  const f={natural,host,zen,css};
  function r(p,a,b){if(f[p].split(a).length!==2)throw Error("anchor "+p+" "+a.slice(0,100));f[p]=f[p].replace(a,b);}
  r("natural",'  function controller(engine,notify,schedule=(fn,ms)=>setTimeout(fn,ms),unschedule=id=>clearTimeout(id),terminal=()=>{}){',`  // Preserve the exact normalized content and displayed option order.
  function fastPlan(items,voice){
    const short=items.map((item,i)=>({...item,pauseAfterMs:i===items.length-1?0:150}));
    if(short.length<2||String(voice).startsWith("Supertonic 3 RO"))return short;
    const joined=short.map(x=>/[.!?;:]$/.test(x.spoken)?x.spoken:x.spoken+".").join(" ");
    return joined.length<=3500?[{semanticKind:short[0].semanticKind,spoken:joined,pauseAfterMs:0}]:short;
  }
  function controller(engine,notify,schedule=(fn,ms)=>setTimeout(fn,ms),unschedule=id=>clearTimeout(id),terminal=()=>{},phase=()=>{}){`);
  r("natural",'notify(status);if(prior)terminal(false);','notify(status);phase("idle",status);if(prior)terminal(false);');
  r("natural",'active=null;notify("Citire terminată");terminal(true);','active=null;notify("Citire terminată");phase("idle","Citire terminată");terminal(true);');
  r("natural",'notify("Se citește: "+(item.semanticKind','phase("preparing","Pregătesc audio");notify("Pregătesc: "+(item.semanticKind');
  r("natural",'if(!active||active.id!==id)return false;if(kind==="start")return true;','if(!active||active.id!==id)return false;if(kind==="start"){phase("reading","Redare audio");notify("Citește acum");return true;}');
  r("natural",'active.id=null;active.index++;const epoch=active.epoch;timer=schedule','active.id=null;active.index++;phase("preparing","Următorul segment");const epoch=active.epoch;timer=schedule');
  r("natural",'return {normalize,plan,controller};','return {normalize,plan,fastPlan,controller};');
  r("natural",'const def=el("option","Voce automată");def.value="";voice.appendChild(def);','const def=el("option","Automat rapid · Android offline");def.value="";voice.appendChild(def);let preferredVoice=null;try{preferredVoice=localStorage.getItem("spark-v120-tts-preference");}catch(_){}');
  r("natural",'if(done)done(ok);});let available=false;','if(done)done(ok);},(phase,detail)=>window.SparkZen?.voicePhase?.("tts",phase,detail));let available=false;');
  r("natural",'spoken:text,pauseAfterMs:300','spoken:text,pauseAfterMs:0');
  r("natural",'c.start(core.plan(snapshot(),kind),Number(speed.value),voice.value)','c.start(core.fastPlan(core.plan(snapshot(),kind),voice.value),Number(speed.value),voice.value)');
  r("natural",'c.start(core.plan(q,q?.submitted?"feedback":"question"),Number(speed.value),voice.value)','c.start(core.fastPlan(core.plan(q,q?.submitted?"feedback":"question"),voice.value),Number(speed.value),voice.value)');
  r("natural",'c.start(core.plan(snapshot(),"feedback"),Number(speed.value),voice.value)','c.start(core.fastPlan(core.plan(snapshot(),"feedback"),voice.value),Number(speed.value),voice.value)');
  r("natural",'const previous=voice.value;available=Array.isArray(names)&&names.length>0;','available=Array.isArray(names)&&names.length>0;');
  r("natural",'if(available){const neural=names.find(n=>n.startsWith("Supertonic 3 RO"));if(previous&&names.includes(previous))voice.value=previous;else if(neural)voice.value=neural;else voice.value="";}status.textContent=available?"Voce pregătită":"Configurează vocea din Setări";',`if(available){const neural=names.find(n=>n.startsWith("Supertonic 3 RO")),android=names.some(n=>!n.startsWith("Supertonic 3 RO"));def.disabled=!android;if(preferredVoice&&names.includes(preferredVoice))voice.value=preferredVoice;else if(android)voice.value="";else if(neural)voice.value=neural;}status.textContent=available?(voice.value.startsWith("Supertonic 3 RO")?"Supertonic neural pregătit":"Android offline pregătit (mod rapid)"):"Configurează vocea din Setări";`);
  r("natural",'speed.onchange=voice.onchange=()=>{window.AnreUnifiedVoice?.stop();c.stop("Setări voce schimbate. Apasă Citește.");};','speed.onchange=()=>{window.AnreUnifiedVoice?.stop();c.stop("Setări voce schimbate. Apasă Citește.");};voice.onchange=()=>{preferredVoice=voice.value;try{localStorage.setItem("spark-v120-tts-preference",preferredVoice);}catch(_){}speed.onchange();};');
  r("host",'typedPending=null,listenStarted=0;','typedPending=null,listenStarted=0,actualListenRequest=null,actualMicStage="idle";\nfunction voiceNow(){return typeof performance==="object"&&typeof performance.now==="function"?performance.now():Date.now();}\nfunction micPhase(phase,detail){window.SparkZen?.voicePhase?.("mic",phase,detail);}\nfunction beginListening(request){actualListenRequest=request;actualMicStage="preparing";listenStarted=voiceNow();micPhase("preparing","Pregătesc microfonul");bridge.listen(request);}\nfunction stopListeningIndicator(detail="Nu te ascult"){actualListenRequest=null;actualMicStage="idle";micPhase("idle",detail);}');
  r("host",'tts.cancel();if(!nativeAlreadyStopped)bridge.stop();status.textContent=reason;','tts.cancel();stopListeningIndicator(reason);if(!nativeAlreadyStopped)bridge.stop();status.textContent=reason;');
  r("host",'case "cancel-recognition":bridge.cancelAttempt();break;','case "cancel-recognition":stopListeningIndicator();bridge.cancelAttempt();break;');
  r("host",'status.textContent="Citire întrebare";tts.sessionRead','stopListeningIndicator();status.textContent="Citire întrebare";tts.sessionRead');
  r("host",'status.textContent="Ascultă răspunsul";listenStarted=Date.now();bridge.listen(f.request);','status.textContent="Pregătesc microfonul";beginListening(f.request);');
  r("host",'status.textContent="Confirmi varianta "+f.value+"? Spune da sau nu.";','stopListeningIndicator();status.textContent="Confirmi varianta "+f.value+"? Spune da sau nu.";');
  r("host",'if(ok){listenStarted=Date.now();bridge.listen(f.request);}','if(ok){beginListening(f.request);}');
  r("host",'status.textContent="Ascultă comanda după feedback";listenStarted=Date.now();bridge.listen(f.request);','status.textContent="Pregătesc microfonul";beginListening(f.request);');
  r("host",'case "offer-manual":status.textContent="Nu am înțeles sigur. Reascultă sau alege manual.";break;','case "offer-manual":stopListeningIndicator("Alege manual sau reascultă");status.textContent="Nu am înțeles sigur. Reascultă sau alege manual.";break;');
  r("host",'armingQuestion=c.key;tts.cancel();refresh();bridge.arm(mode);','armingQuestion=c.key;tts.cancel();micPhase("preparing","Inițializez sesiunea vocală");refresh();bridge.arm(mode);');
  r("host",'armed=true;armingQuestion=null;dispatch','armed=true;armingQuestion=null;stopListeningIndicator();dispatch');
  r("host",'if(kind==="state"){status.textContent=String(value);return;}',`if(kind==="state"){
    if(id!==actualListenRequest)return;
    if(value==="STARTING"&&actualMicStage==="preparing"){micPhase("preparing","Pregătesc microfonul");status.textContent="Pregătesc microfonul";}
    else if(value==="LISTENING"&&actualMicStage==="preparing"){
      actualMicStage="listening";const prompt=state.phase==="confirm"?"Spune da sau nu":state.phase==="await-host"?"Spune următoarea sau repetă":"Spune A, B sau C";
      micPhase("listening",prompt);status.textContent="Te ascult · "+prompt;log("mic-ready-ms",Math.round(voiceNow()-listenStarted));
    }else if(value==="PROCESSING"&&actualMicStage!=="processing"){actualMicStage="processing";micPhase("processing","Analizez răspunsul");status.textContent="Procesez răspunsul";log("capture-end-ms",Math.round(voiceNow()-listenStarted));}
    return;
  }`);
  r("host",'if(kind==="error"){\n    log','if(kind==="error"){\n    if(id!==actualListenRequest)return;stopListeningIndicator("Microfon oprit · "+String(value));\n    log');
  r("host",'if(kind!=="final"||!Array.isArray(value))return;\n  log("final-ms",Date.now()-listenStarted);','if(kind!=="final"||!Array.isArray(value)||id!==actualListenRequest)return;\n  stopListeningIndicator("Răspuns primit");log("final-ms",Math.round(voiceNow()-listenStarted));');
  r("host",'if(!state.enabled||id!==state.request||!still(state.question))return;','if(!state.enabled||id!==state.request||!still(state.question))return;');
  r("zen",'wrap.querySelector(".header").insertBefore(ui.read,mic);',`wrap.querySelector(".header").insertBefore(ui.read,mic);
const voiceBar=el("div","","spark-voice-phase");voiceBar.setAttribute("role","status");voiceBar.setAttribute("aria-live","polite");
const phaseDot=el("span","","spark-voice-dot"),phaseText=el("span","Nu te ascult","spark-voice-message");phaseDot.setAttribute("aria-hidden","true");voiceBar.appendChild(phaseDot);voiceBar.appendChild(phaseText);wrap.querySelector(".header").after(voiceBar);
const voicePhases={tts:{phase:"idle",detail:""},mic:{phase:"idle",detail:""}};
function renderVoicePhase(){const m=voicePhases.mic,t=voicePhases.tts,x=m.phase!=="idle"?m:t.phase!=="idle"?t:m;
 const title={idle:"Nu te ascult",preparing:"Se pregătește",reading:"Citește",listening:"Te ascult",processing:"Procesează"}[x.phase]||"Nu te ascult";
 voiceBar.dataset.phase=x.phase;document.body.dataset.voicePhase=x.phase;mic.dataset.phase=m.phase;phaseText.textContent=title+(x.detail&&x.detail!==title?" · "+x.detail:"");
}
function setVoicePhase(source,phase,detail){if(!Object.prototype.hasOwnProperty.call(voicePhases,source)||!["idle","preparing","reading","listening","processing"].includes(phase))return;voicePhases[source]={phase,detail:String(detail||"").slice(0,100)};renderVoicePhase();}
renderVoicePhase();`);
  r("zen",'window.SparkZen={\n setupStatus:', 'window.SparkZen={\n voicePhase:setVoicePhase,\n setupStatus:');
  r("zen",'voiceState:value=>{voiceActive=!!value;mic.setAttribute','voiceState:value=>{voiceActive=!!value;if(!voiceActive)setVoicePhase("mic","idle",voicePhases.mic.detail);mic.setAttribute');
  f.css+=`\n.sapphire #spark-voice-phase{display:flex;align-items:center;gap:8px;position:sticky;top:0;z-index:3;min-height:30px;margin:0 0 8px;padding:5px 9px;border:1px solid var(--line);border-radius:10px;font-size:12px;line-height:1.35;color:var(--ink);background:var(--glass-solid)}\n.sapphire #spark-voice-dot{width:9px;height:9px;flex:0 0 9px;border-radius:50%;background:#8993a3}\n.sapphire #spark-voice-phase[data-phase=preparing] #spark-voice-dot{background:#e2af3f}\n.sapphire #spark-voice-phase[data-phase=reading] #spark-voice-dot{background:#4b9ef7}\n.sapphire #spark-voice-phase[data-phase=listening] #spark-voice-dot{background:#36bf84}\n.sapphire #spark-voice-phase[data-phase=processing] #spark-voice-dot{background:#ad83ee}\n.sapphire #sapphire-mic[aria-pressed=true]:not([data-phase=listening]){border-color:var(--accent);background:var(--glass-solid);color:var(--accent)}\n.sapphire #spark-voice-message{min-width:0;overflow-wrap:anywhere}\n.sapphire:not([data-voice-phase=idle]) #zen-voice > [role=status]{display:none!important}\n`;
  return f;
}
module.exports={transformUi};
