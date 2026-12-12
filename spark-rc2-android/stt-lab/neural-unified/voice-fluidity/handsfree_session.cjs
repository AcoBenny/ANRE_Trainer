"use strict";
function initialSession() {
  return {enabled:false,foreground:false,epoch:0,seq:0,question:null,phase:"idle",request:null,pending:null,retries:0,engine:null,voiceConfirmation:false};
}
function transition(s,e) {
  const effects=[];
  let n={...s};
  function end(reason) {
    if(n.request)effects.push({kind:"cancel-recognition",request:n.request});
    if(n.phase==="reading")effects.push({kind:"cancel-reading",epoch:n.epoch});
    n={...n,enabled:false,phase:"idle",epoch:n.epoch+1,request:null,pending:null,retries:0,engine:null};
    effects.push({kind:"status",reason});
  }
  function listen() {
    if(!n.enabled||!n.foreground||!n.question||!n.engine)return;
    n.seq++;n.request=`hf-${n.epoch}-${n.seq}`;n.phase="listening";n.pending=null;
    effects.push({kind:"listen-once",request:n.request,question:n.question,engine:n.engine,epoch:n.epoch});
  }
  function read() {
    n.phase="reading";n.request=null;n.pending=null;
    n.seq++;n.request=`read-${n.epoch}-${n.seq}`;
    effects.push({kind:"read-question",question:n.question,request:n.request,epoch:n.epoch});
  }
  const exact=()=>e.epoch===n.epoch&&e.question===n.question&&e.request===n.request&&typeof n.request==="string";
  if(!e||typeof e.type!=="string")return {state:n,effects};
  switch(e.type){
    case "foreground":
      n.foreground=e.value===true;
      if(!n.foreground&&n.enabled)end("background");
      break;
    case "enable":
      if(n.enabled||!n.foreground||e.userGesture!==true||!(e.deviceQualified===true&&["android-local","local-model"].includes(e.engine)||e.experimental===true&&e.sessionConsent===true&&["android-local","android-service","local-model"].includes(e.engine))||typeof e.question!=="string"||!e.question||e.question.length>200)break;
      n={...n,enabled:true,epoch:n.epoch+1,question:e.question,engine:e.engine,retries:0,voiceConfirmation:e.voiceConfirmation===true};
      read();break;
    case "stop":
    case "focus-loss":
    case "permission-lost":
      if(n.enabled)end(e.type);break;
    case "question-changed":
      if(n.enabled&&e.question!==n.question)end("question-changed");break;
    case "read-done":
      if(n.enabled&&n.phase==="reading"&&exact())listen();break;
    case "user-repeat":
      if(n.enabled&&n.foreground&&e.userGesture===true&&e.epoch===n.epoch&&e.question===n.question&&n.phase==="reading"){if(n.request)effects.push({kind:"cancel-reading",epoch:n.epoch});read();}break;
    case "read-interrupted":
      if(n.enabled&&n.phase==="reading"&&exact())listen();break;
    case "read-error":
      if(n.enabled&&n.phase==="reading"&&exact())end("read-error");break;
    case "partial":
      if(n.enabled&&n.phase==="listening"&&exact()&&typeof e.text==="string"&&e.text.length<=500)effects.push({kind:"display-partial",text:e.text});
      break;
    case "recognition-error":
      if(!n.enabled||n.phase!=="listening"||!exact())break;
      n.request=null;
      if(e.recoverable===true&&n.retries<2){
        n.retries++;n.phase="retry-wait";
        effects.push({kind:"schedule-retry",epoch:n.epoch,question:n.question,retry:n.retries,delayMs:400*n.retries});
      }else{n.phase="manual";effects.push({kind:"offer-manual",question:n.question,reason:"recognition-error"});}
      break;
    case "retry":
      if(n.enabled&&n.phase==="retry-wait"&&e.epoch===n.epoch&&e.question===n.question&&e.retry===n.retries)listen();
      break;
    case "final":
      if(!n.enabled||n.phase!=="listening"||!exact())break;
      n.request=null;
      if(e.preview?.kind==="answer-preview"&&["A","B","C"].includes(e.preview.value)){
        n.phase="confirm";n.pending={kind:"answer",value:e.preview.value};
        effects.push({kind:"show-preview",question:n.question,preview:{...n.pending}});
        if(n.voiceConfirmation){n.seq++;n.request=`hf-${n.epoch}-${n.seq}`;effects.push({kind:"listen-confirm",question:n.question,request:n.request,epoch:n.epoch,value:n.pending.value});}
      }else if(e.preview?.kind==="command-preview"&&e.preview.value==="stop"){
        end("voice-stop");
      }else if(e.preview?.kind==="command-preview"&&e.preview.value==="repeat"){
        n.retries=0;read();
      }else if(e.preview?.kind==="command-preview"&&["next","resume"].includes(e.preview.value)){
        n.phase="confirm";n.pending={kind:"command",value:e.preview.value};
        effects.push({kind:"show-preview",question:n.question,preview:{...n.pending}});
      }else{n.phase="manual";effects.push({kind:"offer-manual",question:n.question,reason:"ambiguous"});}
      break;
    case "reject":
      if(n.enabled&&n.phase==="confirm"&&e.userGesture===true&&e.epoch===n.epoch&&e.question===n.question){
        if(n.request)effects.push({kind:"cancel-recognition",request:n.request});n.retries=0;listen();
      }break;
    case "manual-retry":
      if(n.enabled&&n.phase==="manual"&&e.userGesture===true&&e.epoch===n.epoch&&e.question===n.question){
        n.retries=0;listen();
      }break;
    case "confirm":
      if(n.enabled&&n.phase==="confirm"&&e.userGesture===true&&e.epoch===n.epoch&&e.question===n.question&&n.pending&&e.kind===n.pending.kind&&e.value===n.pending.value){
        const approved={...n.pending};if(n.request)effects.push({kind:"cancel-recognition",request:n.request});n.request=null;n.pending=null;n.phase="await-host";
        effects.push({kind:"confirmed-preview",question:n.question,epoch:n.epoch,preview:approved});
      }break;
    case "confirmation-failed":
      if(n.enabled&&n.phase==="confirm"&&exact()){n.request=null;effects.push({kind:"status",reason:"confirm-manual"});}break;
    case "voice-confirm":
      if(n.enabled&&n.voiceConfirmation&&n.phase==="confirm"&&exact()&&n.pending?.kind==="answer"&&e.value===n.pending.value&&e.explicit===true){
        const approved={...n.pending};n.request=null;n.pending=null;n.phase="await-host";effects.push({kind:"confirmed-preview",question:n.question,epoch:n.epoch,preview:approved});
      }break;
    case "host-retry":
      if(n.enabled&&n.phase==="await-host"&&e.epoch===n.epoch&&e.question===n.question){n.retries=0;listen();}break;
    case "host-feedback-ready":
      if(n.enabled&&n.phase==="await-host"&&!n.request&&e.epoch===n.epoch&&e.question===n.question){
        n.seq++;n.request=`hf-${n.epoch}-${n.seq}`;effects.push({kind:"listen-navigation",question:n.question,request:n.request,epoch:n.epoch});
      }break;
    case "navigation-final":
      if(n.enabled&&n.phase==="await-host"&&exact()){
        n.request=null;
        if(e.command==="stop")end("voice-stop");
        else if(e.command==="next"||e.command==="resume")effects.push({kind:"advance-feedback",question:n.question,epoch:n.epoch,auto:e.command==="resume"});
        else if(e.command==="repeat")effects.push({kind:"repeat-feedback",question:n.question,epoch:n.epoch});
        else effects.push({kind:"status",reason:"navigation-manual"});
      }break;
    case "host-next":
      if(n.enabled&&n.phase==="await-host"&&e.epoch===n.epoch&&e.previousQuestion===n.question&&typeof e.question==="string"&&e.question&&e.question.length<=200&&e.question!==n.question){
        if(n.request)effects.push({kind:"cancel-recognition",request:n.request});n.question=e.question;n.epoch++;n.retries=0;read();
      }break;
    default:break;
  }
  return {state:n,effects};
}
module.exports={initialSession,transition};
