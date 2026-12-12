/* Unified voice host; bundled with exact reducer/policy/helpers by the scratch build. */
(function(core,policy,helper){
"use strict";
if(window.AnreUnifiedVoice||!window.SparkUnified||!window.AnreNaturalVoice)return;
const learn=document.getElementById("learn"),tools=document.querySelector(".tools");
if(!learn||!tools)return;
const bridge=window.SparkUnified,tts=window.AnreNaturalVoice;
let state=core.initialSession(),queue=[],processing=false,retryTimer=null,feedbackTimer=null,armed=false,armingQuestion=null,feedbackReady=false,committing=false,diagnostics=[],typedPending=null,listenStarted=0;
const node=(tag,text)=>{const x=document.createElement(tag);if(text)x.textContent=text;return x;};
const panel=tts.ui.panel,settings=tts.ui.settings;panel.setAttribute("aria-label","Control vocal");
const importParakeet=node("button","Importă model STT"),restoreParakeet=node("button","Verifică model STT"),parakeet=node("button","Parakeet offline (experimental)"),local=node("button","Hands-free local"),service=node("button","Hands-free Android"),stop=tts.ui.stop,retry=node("button","Reascultă comanda"),yes=node("button","Confirmă"),no=node("button","Respinge"),status=tts.ui.status,preview=node("span"),auto=node("input"),label=node("label"," Continuă automat după feedback"),diag=node("button","Diagnostic"),typed=node("input"),review=node("button","Verifică textul");
typed.type="text";typed.maxLength=500;typed.placeholder="Scrie / dictează cu tastatura";typed.autocomplete="off";typed.setAttribute("aria-label","Text manual sau dictare tastatură");typed.style.flexBasis="100%";
const ime=node("small","Tastatura poate procesa dictarea online; folosește microfonul ei doar dacă accepți.");
ime.style.flexBasis="100%";
const limits=node("small","Configurare neuronală din butonul «Configurează vocea». Motoare experimentale; microfonul pornește numai la cerere. Full-duplex indisponibil.");limits.style.flexBasis="100%";
auto.type="checkbox";auto.checked=true;label.prepend(auto);status.style.flexBasis=preview.style.flexBasis="100%";status.setAttribute("role","status");preview.setAttribute("aria-live","polite");
const hands=node("button","🎙 Hands-free");hands.style.cssText="min-height:48px;flex:1";panel.insertBefore(hands,tts.ui.read);
for(const x of [preview,yes,no,retry])panel.insertBefore(x,settings);
for(const x of [parakeet,local,service,importParakeet,restoreParakeet,label,diag,typed,review,ime,limits])settings.appendChild(x);
parakeet.textContent="Parakeet offline";local.textContent="Android strict local";service.textContent="Android (poate folosi internet)";
limits.textContent="Hands-free preferă motorul offline. Întreruperea vocală experimentală oprește citirea; răspunde când apare Te ascult.";
hands.onclick=()=>choose("auto");
function current(){
  try{if(!s.current||!s.mission||!Array.isArray(s.current.order))return null;
    const c=s.current,order=c.order.slice(),key=[s.session,c.id,s.feedback?s.seq-1:s.seq,order.join("")].join(":");
    if(key.length>200||!document.querySelector("#learn .question"))return null;
    return {key,order,submitted:!!s.feedback};
  }catch(_){return null;}
}
function match(){return {epoch:state.epoch,question:state.question,request:state.request};}
function still(q){const c=current();return !!c&&c.key===q;}
function log(kind,value){diagnostics.push({kind,value:String(value).slice(0,100),at:Date.now()});if(diagnostics.length>30)diagnostics.shift();}
function refresh(){const c=current();hands.disabled=parakeet.disabled=local.disabled=service.disabled=state.enabled||armed||!c||c.submitted;stop.disabled=false;retry.disabled=state.phase!=="manual";retry.hidden=retry.disabled;yes.disabled=no.disabled=state.phase!=="confirm"&&!typedPending;yes.hidden=no.hidden=yes.disabled;preview.hidden=!state.pending&&!typedPending;typed.disabled=review.disabled=!c||c.submitted;if(preview.hidden)preview.textContent="";window.SparkZen?.voiceState(state.enabled||armed);}
function cancelTimers(){if(retryTimer!==null)clearTimeout(retryTimer);if(feedbackTimer!==null)clearTimeout(feedbackTimer);retryTimer=feedbackTimer=null;}
function halt(reason,nativeAlreadyStopped=false){cancelTimers();feedbackReady=false;armed=false;armingQuestion=null;typedPending=null;queue=[];state=core.transition(state,{type:"stop"}).state;tts.cancel();if(!nativeAlreadyStopped)bridge.stop();status.textContent=reason;log("stop",reason);refresh();}
function dispatch(e){queue.push(e);if(processing)return;processing=true;try{while(queue.length){const out=core.transition(state,queue.shift());state=out.state;for(const f of out.effects)effect(f);refresh();}}catch(_){halt("Eroare sesiune · poți continua manual.");}finally{processing=false;}}
function finishFeedback(q,epoch){
  if(!state.enabled||state.epoch!==epoch||state.phase!=="await-host"||!still(q)||!current()?.submitted)return;
  feedbackReady=true;
  if(auto.checked){const next=document.getElementById("continue");if(next&&!next.disabled){next.click();onChange();return;}}
  status.textContent="Feedback terminat · spune următoarea întrebare sau apasă Continuă.";
  dispatch({type:"host-feedback-ready",epoch,question:q});
}
function commitDisplayed(q,letter){
  const c=current();
  if(!c||c.key!==q||c.submitted)return false;
  const buttons=Array.from(learn.querySelectorAll(".answers .answer"));
  const ix=helper.displayedAnswer(buttons.map(b=>({label:b.querySelector(".letter")?.textContent?.trim(),answer:b.dataset.answer,disabled:b.disabled})),letter,c.order);
  if(ix<0)return false;
  committing=true;try{buttons[ix].click();}finally{committing=false;}
  return still(q)&&!!current()?.submitted;
}
function effect(f){
  log(f.kind,f.reason||"");
  switch(f.kind){
    case "cancel-recognition":bridge.cancelAttempt();break;
    case "cancel-reading":tts.cancel();break;
    case "status":
      if(!state.enabled)halt("Hands-free oprit · "+f.reason);
      else status.textContent=f.reason==="confirm-manual"?"Confirmare vocală neclară · folosește butonul.":f.reason==="navigation-manual"?"Comandă neclară · apasă Continuă sau STOP.":f.reason;
      break;
    case "read-question":
      feedbackReady=false;if(!still(f.question)||current()?.submitted){halt("Întrebarea s-a schimbat.");break;}
      status.textContent="Citire întrebare";tts.sessionRead("question",ok=>{if(!state.enabled||state.phase!=="reading"||state.request!==f.request||state.epoch!==f.epoch||!still(f.question))return;if(!ok)log("tts-unavailable","continua STT");dispatch({type:"read-done",epoch:f.epoch,question:f.question,request:f.request});});break;
    case "listen-once":
      if(!still(f.question)||current()?.submitted){halt("Context schimbat.");break;}
      status.textContent="Ascultă răspunsul";listenStarted=Date.now();bridge.listen(f.request);break;
    case "listen-confirm":
      status.textContent="Spune: confirm varianta "+f.value;
      tts.sessionPrompt("Am înțeles varianta "+f.value+". Spune confirm varianta "+f.value+" sau confirmă manual.",ok=>{
        if(state.enabled&&state.phase==="confirm"&&state.request===f.request&&still(f.question)){
          if(ok){listenStarted=Date.now();bridge.listen(f.request);}else dispatch({type:"confirmation-failed",epoch:f.epoch,question:f.question,request:f.request});
        }
      });break;
    case "listen-navigation":
      if(!still(f.question)||!current()?.submitted){halt("Context schimbat.");break;}
      status.textContent="Ascultă comanda după feedback";listenStarted=Date.now();bridge.listen(f.request);break;
    case "advance-feedback":{
      if(!still(f.question)||!current()?.submitted||state.epoch!==f.epoch){halt("Context schimbat.");break;}
      if(f.auto)auto.checked=true;
      const next=document.getElementById("continue");if(next&&!next.disabled){next.click();onChange();}else halt("Continuarea nu este disponibilă.");break;}
    case "repeat-feedback":
      if(!still(f.question)||!current()?.submitted){halt("Context schimbat.");break;}
      feedbackReady=false;tts.sessionRead("feedback",ok=>{if(ok)finishFeedback(f.question,f.epoch);else if(state.enabled&&state.epoch===f.epoch){feedbackReady=true;status.textContent="Feedback vocal indisponibil. Apasă Continuă.";}});break;
    case "display-partial":status.textContent="Parțial: "+f.text;break;
    case "schedule-retry":
      status.textContent="Reascultare "+f.retry+"/2 · aceeași întrebare";
      if(retryTimer!==null)clearTimeout(retryTimer);
      retryTimer=setTimeout(()=>{retryTimer=null;dispatch({type:"retry",epoch:f.epoch,question:f.question,retry:f.retry});},f.delayMs);break;
    case "offer-manual":status.textContent="Nu am înțeles sigur. Reascultă sau alege manual.";break;
    case "show-preview":preview.textContent="Detectat: "+f.preview.value;break;
    case "confirmed-preview":{
      const c=current();
      if(!c||c.key!==f.question||c.submitted){halt("Confirmare expirată.");break;}
      if(f.preview.kind!=="answer"){if(f.preview.value==="resume")auto.checked=true;dispatch({type:"host-retry",epoch:f.epoch,question:f.question});break;}
      tts.cancel();
      if(!commitDisplayed(f.question,f.preview.value)){halt("Răspunsul nu a fost confirmat de aplicație.");break;}
      feedbackTimer=setTimeout(()=>{feedbackTimer=null;if(!state.enabled||state.epoch!==f.epoch||!still(f.question))return;
        if(!tts.sessionRead("feedback",ok=>{if(ok)finishFeedback(f.question,f.epoch);else if(state.enabled&&state.epoch===f.epoch){feedbackReady=true;status.textContent="Feedback vocal indisponibil. Apasă Continuă.";}})){feedbackReady=true;}
      },0);break;}
  }
}
function onChange(){
  const c=current();
  if(typedPending&&(!c||c.key!==typedPending.question||c.submitted))typedPending=null;
  if(!state.enabled){refresh();return;}
  if(!c){halt("Misiune terminată sau închisă.");return;}
  if(c.key!==state.question){
    if(state.phase==="await-host"&&feedbackReady&&!c.submitted){
      const old=state.question,epoch=state.epoch;feedbackReady=false;
      dispatch({type:"host-next",epoch,previousQuestion:old,question:c.key});
    }else halt("Întrebare schimbată manual · sesiune oprită.");
  }else if(c.submitted&&state.phase!=="await-host"&&!committing)halt("Răspuns manual · sesiune oprită.");
  refresh();
}
function choose(mode){const c=current();if(!c||c.submitted)return;typedPending=null;armingQuestion=c.key;tts.cancel();bridge.arm(mode);}
importParakeet.onclick=()=>{halt("Import model STT");bridge.importParakeet();};restoreParakeet.onclick=()=>{halt("Verific model STT");bridge.restoreParakeet();};
parakeet.onclick=()=>choose("parakeet");local.onclick=()=>choose("local");service.onclick=()=>choose("service");
stop.onclick=()=>halt("Hands-free oprit");
retry.onclick=()=>dispatch({type:"manual-retry",epoch:state.epoch,question:state.question,userGesture:true});
yes.onclick=()=>{if(typedPending){const p=typedPending;typedPending=null;preview.textContent="";status.textContent=commitDisplayed(p.question,p.value)?"Text confirmat.":"Context schimbat.";refresh();return;}if(state.pending){const p={...state.pending};tts.cancel();dispatch({type:"confirm",epoch:state.epoch,question:state.question,kind:p.kind,value:p.value,userGesture:true});}};
no.onclick=()=>{if(typedPending){typedPending=null;refresh();return;}tts.cancel();dispatch({type:"reject",epoch:state.epoch,question:state.question,userGesture:true});};
typed.onfocus=()=>{if(state.enabled||armed)halt("Dictare manuală · aceeași întrebare, sesiune vocală suspendată.");};
typed.oninput=()=>{typedPending=null;refresh();};
review.onclick=()=>{const c=current();if(!c||c.submitted)return;if(state.enabled||armed)halt("Mod text · aceeași întrebare.");const p=policy.interpretFinal({text:typed.value,requestId:"typed",currentRequestId:"typed",questionId:c.key,currentQuestionId:c.key,final:true});typedPending=p.kind==="answer-preview"?{question:c.key,value:p.value}:null;preview.textContent=typedPending?"Text detectat: "+p.value:"Text ambiguu. Scrie Varianta A, B sau C.";status.textContent="Confirmă explicit înainte de punctare.";refresh();};
diag.onclick=()=>{status.textContent="Diagnostic local (ultimele 8 evenimente): "+diagnostics.slice(-8).map(x=>x.kind+(x.value?":"+x.value:"")).join(" · ");};
window.AnreUnifiedVoice={startHandsFree:()=>{if(!state.enabled&&!armed)choose("auto");},stop:()=>halt("Hands-free oprit"),nativeEvent:(kind,id,value)=>{
  if(kind==="diagnostic"){window.SparkZen?.diagnosticStatus(String(value));return;}
  if(kind==="disarmed"){if(state.enabled||armed)halt("Sesiune închisă de Android.",true);return;}
  if(kind==="status"){status.textContent=String(value);window.SparkZen?.diagnosticStatus(String(value));return;}
  if(kind==="armed"){
    const c=current();if(!c||c.key!==armingQuestion||c.submitted||document.hidden){halt("Nicio întrebare eligibilă.");return;}
    armed=true;dispatch({type:"foreground",value:true});dispatch({type:"enable",userGesture:true,experimental:true,sessionConsent:true,engine:value==="parakeet"?"local-model":value==="local"?"android-local":"android-service",voiceConfirmation:true,question:c.key});
    if(!state.enabled)halt("Pornirea nu a fost acceptată.");return;
  }
  if(!state.enabled||id!==state.request||!still(state.question))return;
  if(kind==="state"){status.textContent=String(value);return;}
  if(kind==="error"){
    log("recognition-error",value);window.SparkZen?.diagnosticStatus("STT: "+String(value));
    if(state.phase==="confirm")dispatch({type:"confirmation-failed",...match()});
    else if(state.phase==="listening")dispatch({type:"recognition-error",...match(),recoverable:["RECOGNITION_ERROR_6","RECOGNITION_ERROR_7","RECOGNITION_ERROR_8","TIMEOUT","NO_MATCH","WINDOW_LIMIT"].includes(value)});
    else if(state.phase==="await-host")dispatch({type:"navigation-final",...match(),command:null});
    return;
  }
  if(kind==="partial"){if(state.phase==="listening")dispatch({type:"partial",...match(),text:value});return;}
  if(kind!=="final"||!Array.isArray(value))return;
  log("final-ms",Date.now()-listenStarted);
  const p=helper.consensus(value,policy.interpretFinal,{requestId:id,currentRequestId:state.request,questionId:state.question,currentQuestionId:current()?.key});
  if(state.phase==="confirm"){
    if(p.kind==="command-preview"&&p.value==="stop"){halt("Oprire vocală");return;}
    const v=helper.confirmationValue(value,state.pending?.value);
    dispatch(v?{type:"voice-confirm",...match(),value:v,explicit:true}:{type:"confirmation-failed",...match()});
  }else if(state.phase==="listening"){
    const safe=p.kind==="command-preview"&&p.value==="next"?{kind:"review"}:p;
    dispatch({type:"final",...match(),preview:safe});
  }else if(state.phase==="await-host")dispatch({type:"navigation-final",...match(),command:p.kind==="command-preview"?p.value:null});
}};
new MutationObserver(onChange).observe(learn,{childList:true,subtree:true,characterData:true});
document.addEventListener("visibilitychange",()=>{if(document.hidden)halt("Sesiune oprită la ieșirea din aplicație.");});
refresh();
})(HFCore,STTPolicy,UnifiedHelpers);
