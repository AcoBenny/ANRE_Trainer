"use strict";
const assert=require("node:assert/strict");
const {initialSession,transition}=require("./handsfree_session.cjs");
let s=initialSession(),n=0;
function go(e){const r=transition(s,e);s=r.state;return r.effects;}
function check(x){assert.ok(x);n++;}
function match(){return {epoch:s.epoch,question:s.question,request:s.request};}
go({type:"foreground",value:true});
const start={type:"enable",userGesture:true,experimental:true,sessionConsent:true,engine:"android-service",voiceConfirmation:true,question:"q1"};
check(go({...start,sessionConsent:false}).length===0);
check(go(start)[0].kind==="read-question");
check(go({type:"read-done",...match()})[0].kind==="listen-once");
const req=match();const effects=go({type:"final",...req,preview:{kind:"answer-preview",value:"B"}});
check(effects[0].kind==="show-preview"&&effects[1].kind==="listen-confirm");
check(s.request!==req.request);
check(go({type:"voice-confirm",...req,value:"B",explicit:true}).length===0);
check(go({type:"voice-confirm",...match(),value:"C",explicit:true}).length===0);
check(go({type:"voice-confirm",...match(),value:"B",explicit:false}).length===0);
check(go({type:"voice-confirm",...match(),value:"B",explicit:true})[0].kind==="confirmed-preview");
check(s.phase==="await-host"&&s.pending===null);
check(go({type:"voice-confirm",...match(),value:"B",explicit:true}).length===0);
check(go({type:"host-next",epoch:s.epoch,previousQuestion:"q1",question:"q2"})[0].kind==="read-question");
go({type:"read-done",...match()});go({type:"final",...match(),preview:{kind:"answer-preview",value:"A"}});
check(go({type:"confirmation-failed",...match()})[0].reason==="confirm-manual");
check(s.pending.value==="A"&&s.request===null);
check(go({type:"confirm",epoch:s.epoch,question:s.question,kind:"answer",value:"A",userGesture:true})[0].kind==="confirmed-preview");
go({type:"host-next",epoch:s.epoch,previousQuestion:"q2",question:"q3"});go({type:"read-done",...match()});go({type:"final",...match(),preview:{kind:"answer-preview",value:"C"}});
const before=s.request;check(go({type:"reject",epoch:s.epoch,question:s.question,userGesture:true}).map(x=>x.kind).join(",")==="cancel-recognition,listen-once");check(s.request!==before);
check(go({type:"stop"}).some(x=>x.kind==="cancel-recognition"));check(!s.enabled);
go(start);go({type:"read-done",...match()});go({type:"final",...match(),preview:{kind:"answer-preview",value:"B"}});
go({type:"voice-confirm",...match(),value:"B",explicit:true});
check(go({type:"host-feedback-ready",epoch:s.epoch,question:s.question})[0].kind==="listen-navigation");
const nav=match();check(go({type:"navigation-final",...nav,request:"old",command:"next"}).length===0);
check(go({type:"navigation-final",...nav,command:"repeat"})[0].kind==="repeat-feedback");
check(go({type:"host-feedback-ready",epoch:s.epoch,question:s.question})[0].kind==="listen-navigation");
check(go({type:"navigation-final",...match(),command:"resume"})[0].kind==="advance-feedback");
check(go({type:"host-next",epoch:s.epoch,previousQuestion:"q1",question:"q2"})[0].kind==="read-question");
console.log("UNIFIED_SESSION="+n+"/"+n+" PASS");
