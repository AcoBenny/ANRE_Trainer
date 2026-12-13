"use strict";
// Isolated experimental controller. No microphone, storage, inference or scoring side effects.
function createBargeGate(){
 const cfg=Object.freeze({frameMs:20,frames:5,settleMs:300,monitorMs:30000,ackMs:1500,maxGapMs:45,minRms:600});
 let seq=0,s={phase:"idle",id:0,last:0,released:true,quiet:true};
 function dispatch(e){
  const out=[],emit=(kind,extra={})=>out.push({kind,id:s.id,...extra});
  if(!Number.isFinite(e?.ms)||e.ms<s.last)return out;
  function finish(){
   if(s.phase!=="draining"||!s.released)return;
   if(!s.quiet&&!s.stopRequested){s.phase="reading";return;}
   if(!s.quiet)return;
   s.phase=s.wantListen&&!s.cancelled?"sequential":"idle";
   if(s.phase==="sequential")emit("listen-v116",{reason:s.reason});
  }
  function drain(reason,listen,stop){
   if(s.phase==="blocked"){if(!listen){s.cancelled=true;s.wantListen=false;}return;}
   if(s.phase!=="draining"){
    s.phase="draining";s.reason=reason;s.wantListen=listen;s.cancelled=!listen;s.stopRequested=false;s.deadline=e.ms+cfg.ackMs;s.run=0;
    if(!s.released)emit("release-monitor");
   }else if(!listen){s.wantListen=false;s.cancelled=true;}
   if(stop&&!s.quiet&&!s.stopRequested){s.stopRequested=true;s.deadline=e.ms+cfg.ackMs;emit("stop-tts");}
   finish();
  }
  if(e.type==="start"){
   if(s.phase!=="idle"||!s.released||!s.quiet||e.audioIdle!==true||e.consent!==true||e.foreground!==true||e.permission!==true||e.local!==true||typeof e.question!=="string"||!e.question||e.question.length>200)return out;
   s={phase:"reading",id:++seq,last:e.ms,quiet:false,released:true,deadline:e.ms+cfg.monitorMs,run:0,lastFrame:null,cancelled:false};
   const p=e.profile;
   const qualified=p?.qualified===true&&typeof e.route==="string"&&e.route.length>0&&p.route===e.route&&typeof e.tts==="string"&&e.tts.length>0&&p.tts===e.tts&&Number.isFinite(p.echoRms)&&p.echoRms>=0&&p.echoRms<=10000&&Number.isFinite(p.noiseRms)&&p.noiseRms>=0&&p.noiseRms<=10000;
   if(!qualified||e.aecAvailable!==true||e.experimental!==true){emit("sequential-only");return out;}
   s.threshold=Math.max(cfg.minRms,2.5*p.echoRms,3*p.noiseRms);s.phase="opening";s.released=false;emit("open-aec-monitor");return out;
  }
  if(e.id!==s.id||s.phase==="idle")return out;
  s.last=e.ms;
  if(["stop","background","focus-loss","permission-lost","question-change","close"].includes(e.type)){
   if(s.phase==="sequential"){s.phase="sequential-cancel";s.deadline=e.ms+cfg.ackMs;emit("cancel-v116");}
   else if(s.phase!=="sequential-cancel"&&s.phase!=="sequential-blocked")drain(e.type,false,true);
   return out;
  }
  if(e.type==="tick"&&e.ms>=s.deadline){
   if(["opening","monitoring"].includes(s.phase))drain("monitor-timeout",true,false);
   else if(s.phase==="draining"){s.phase="blocked";s.wantListen=false;s.cancelled=true;emit("blocked",{reason:"release-or-playback-ack-timeout"});}
   else if(s.phase==="sequential-cancel"){s.phase="sequential-blocked";emit("blocked",{reason:"v116-cancel-ack-timeout"});}
   return out;
  }
  if(["sequential","sequential-cancel","sequential-blocked"].includes(s.phase)){
   if(e.type==="sequential-done")s.phase="idle";
   return out;
  }
  if(s.phase==="blocked"){
   if(e.type==="released")s.released=true;
   if(e.type==="tts-quiet")s.quiet=true;
   if(s.released&&s.quiet)s.phase="idle";
   return out;
  }
  if(e.type==="monitor-ready"&&s.phase==="opening"){
   if(e.aecEnabled!==true||e.aecControl!==true||e.silenced!==false){drain("aec-not-operational",true,false);return out;}
   s.phase="monitoring";s.settleUntil=e.ms+cfg.settleMs;return out;
  }
  if(["monitor-error","aec-lost","route-change","silenced"].includes(e.type)&&["opening","monitoring"].includes(s.phase)){drain(e.type,true,false);return out;}
  if(e.type==="tts-quiet"){
   s.quiet=true;
   if(["reading","opening","monitoring"].includes(s.phase))drain("read-done",true,false);else finish();
   return out;
  }
  if(e.type==="released"){
   s.released=true;
   if(["opening","monitoring"].includes(s.phase))drain("unexpected-monitor-release",true,false);else finish();
   return out;
  }
  if(e.type==="frame"&&s.phase==="monitoring"){
   if(e.aecEnabled!==true||e.aecControl!==true||e.silenced!==false){drain("aec-health-lost",true,false);return out;}
   if(e.ms<s.settleUntil){s.run=0;return out;}
   const gap=s.lastFrame===null?20:e.ms-s.lastFrame;
   if(gap===0)return out;
   s.lastFrame=e.ms;if(gap>cfg.maxGapMs||gap<10)s.run=0;
   if(!Number.isFinite(e.rms)||e.rms<0||e.rms>32768||e.samples!==320){s.run=0;return out;}
   s.run=e.rms>=s.threshold?s.run+1:0;
   if(s.run>=cfg.frames){emit("speech-candidate",{frames:s.run});drain("barge-in",true,true);}
  }
  return out;
 }
 return {dispatch,state:()=>({...s}),cfg};
}
function runTests(factory){
 const cases=[],test=(name,fn)=>{try{if(!fn())throw Error("assertion");cases.push({name,pass:true});}catch(e){cases.push({name,pass:false,error:String(e)});}};
 const base={type:"start",ms:0,question:"Q1",consent:true,foreground:true,permission:true,local:true,audioIdle:true,experimental:true,aecAvailable:true,route:"speaker",tts:"supertonic",profile:{qualified:true,route:"speaker",tts:"supertonic",echoRms:250,noiseRms:100}};
 const setup=(o={})=>{const c=factory(),first=c.dispatch({...base,...o}),id=c.state().id;return {c,id,first,send:(type,ms,x={})=>c.dispatch({id,type,ms,...x})}};
 const has=(a,k)=>a.some(x=>x.kind===k),ready=x=>x.send("monitor-ready",20,{aecEnabled:true,aecControl:true,silenced:false});
 const frames=(x,rms=1200,count=5,start=340,step=20)=>Array.from({length:count},(_,i)=>x.send("frame",start+i*step,{rms,samples:320,aecEnabled:true,aecControl:true,silenced:false})).flat();
 test("qualified route opens monitor",()=>has(setup().first,"open-aec-monitor"));
 for(const f of ["consent","foreground","permission","local","audioIdle"])test("deny "+f,()=>setup({[f]:false}).first.length===0);
 for(const o of [{experimental:false},{aecAvailable:false},{route:"headset"},{tts:"android"},{profile:null},{profile:{...base.profile,qualified:false}},{profile:{...base.profile,echoRms:NaN}},{profile:{...base.profile,noiseRms:-1}}])test("fallback "+JSON.stringify(o),()=>has(setup(o).first,"sequential-only"));
 test("normal fallback listens on quiet only",()=>{const x=setup({aecAvailable:false});return has(x.send("tts-quiet",100),"listen-v116")});
 test("echo residual rejected",()=>{const x=setup();ready(x);return frames(x,250,100).length===0&&x.c.state().phase==="monitoring"});
 test("settle frames ignored",()=>{const x=setup();ready(x);return frames(x,2000,5,40).length===0});
 test("short impulse rejected",()=>{const x=setup();ready(x);frames(x,2000,4);return frames(x,0,1,420).length===0&&x.c.state().run===0});
 test("sustained speech candidate",()=>{const x=setup();ready(x);const o=frames(x);return has(o,"speech-candidate")&&has(o,"stop-tts")&&has(o,"release-monitor")&&!has(o,"listen-v116")});
 test("release then quiet",()=>{const x=setup();ready(x);frames(x);return !has(x.send("released",500),"listen-v116")&&has(x.send("tts-quiet",520),"listen-v116")});
 test("quiet then release",()=>{const x=setup();ready(x);frames(x);return !has(x.send("tts-quiet",500),"listen-v116")&&has(x.send("released",520),"listen-v116")});
 test("duplicate acknowledgement no duplicate listen",()=>{const x=setup();ready(x);frames(x);x.send("released",500);x.send("tts-quiet",520);return !has(x.send("tts-quiet",530),"listen-v116")&&!has(x.send("released",540),"listen-v116")});
 test("normal read end drains recorder",()=>{const x=setup();ready(x);return has(x.send("tts-quiet",500),"release-monitor")&&has(x.send("released",510),"listen-v116")});
 for(const e of ["stop","background","focus-loss","permission-lost","question-change","close"])test("cancel while draining "+e,()=>{const x=setup();ready(x);frames(x);x.send(e,500);x.send("released",510);return !has(x.send("tts-quiet",520),"listen-v116")&&x.c.state().phase==="idle"});
 for(const e of ["monitor-error","aec-lost","route-change","silenced"])test("failure falls back "+e,()=>{const x=setup();ready(x);const a=x.send(e,100);return has(a,"release-monitor")&&!has(a,"stop-tts")&&!has(x.send("released",120),"listen-v116")&&has(x.send("tts-quiet",5000),"listen-v116")});
 test("AEC not enabled",()=>{const x=setup();return has(x.send("monitor-ready",20,{aecEnabled:false,aecControl:true,silenced:false}),"release-monitor")});
 test("AEC control missing",()=>{const x=setup();return has(x.send("monitor-ready",20,{aecEnabled:true,aecControl:false,silenced:false}),"release-monitor")});
 test("AEC loss during frame",()=>{const x=setup();ready(x);return has(x.send("frame",340,{rms:1000,samples:320,aecEnabled:false,aecControl:true,silenced:false}),"release-monitor")});
 test("no double recorder",()=>{const x=setup();ready(x);return x.c.dispatch({...base,ms:100}).length===0});
 test("stale event ignored",()=>{const x=setup();ready(x);return x.c.dispatch({type:"tts-quiet",id:x.id+1,ms:100}).length===0});
 test("out of order time ignored",()=>{const x=setup();ready(x);frames(x,1000,1);return x.send("tts-quiet",50).length===0});
 test("duplicate frames cannot accumulate",()=>{const x=setup();ready(x);return frames(x,1000,15,340,0).length===0&&x.c.state().run===1});
 test("gapped frames cannot accumulate",()=>{const x=setup();ready(x);return frames(x,1000,8,340,100).length===0});
 test("malformed frames rejected",()=>{const x=setup();ready(x);return Array.from({length:6},(_,i)=>x.send("frame",340+20*i,{rms:Infinity,samples:320,aecEnabled:true,aecControl:true,silenced:false})).flat().length===0});
 test("release timeout blocks new recorder",()=>{const x=setup();ready(x);frames(x);return has(x.send("tick",2000),"blocked")&&x.c.dispatch({...base,ms:2001}).length===0});
 test("late release never restarts STT",()=>{const x=setup();ready(x);frames(x);x.send("tick",2000);x.send("released",2010);return !has(x.send("tts-quiet",2020),"listen-v116")&&x.c.state().phase==="idle"});
 test("monitor timeout falls back after quiet",()=>{const x=setup();ready(x);return has(x.send("tick",30000),"release-monitor")&&!has(x.send("released",30010),"listen-v116")&&has(x.send("tts-quiet",35000),"listen-v116")});
 test("unexpected release drains safely",()=>{const x=setup();ready(x);return !has(x.send("released",500),"listen-v116")&&has(x.send("tts-quiet",510),"listen-v116")});
 test("stop during sequential waits for actual ack",()=>{const x=setup({aecAvailable:false});x.send("tts-quiet",500);return has(x.send("stop",520),"cancel-v116")&&x.c.dispatch({...base,ms:530}).length===0&&(x.send("sequential-done",540),x.c.state().phase==="idle")});
 test("new session rejects old acknowledgements",()=>{const x=setup({aecAvailable:false});x.send("tts-quiet",500);x.send("sequential-done",510);x.c.dispatch({...base,ms:520});return x.send("released",530).length===0&&x.c.state().phase==="opening"&&x.c.state().id!==x.id});
 test("fallback while reading waits without short deadline",()=>{const x=setup();ready(x);x.send("aec-lost",100);x.send("released",120);return x.send("tick",5000).length===0&&has(x.send("tts-quiet",7000),"listen-v116")});
 test("cancel fallback before natural quiet",()=>{const x=setup();ready(x);x.send("aec-lost",100);x.send("released",120);return has(x.send("stop",150),"stop-tts")&&!has(x.send("tts-quiet",160),"listen-v116")});
 test("sequential timeout does not allow restart",()=>{const x=setup({aecAvailable:false});x.send("tts-quiet",500);x.send("stop",520);return has(x.send("tick",2020),"blocked")&&x.c.dispatch({...base,ms:2100}).length===0});
 test("blocked late ack after sequential cancels",()=>{const x=setup({aecAvailable:false});x.send("tts-quiet",500);x.send("stop",520);x.send("tick",2020);return x.send("sequential-done",2030).length===0&&x.c.state().phase==="idle"});
 test("stop while opening waits both",()=>{const x=setup();const a=x.send("stop",20);x.send("tts-quiet",30);return has(a,"release-monitor")&&has(a,"stop-tts")&&!has(x.send("released",40),"listen-v116")&&x.c.state().phase==="idle"});
 test("health loss before settle",()=>{const x=setup();ready(x);return has(x.send("frame",40,{aecEnabled:false}),"release-monitor")});
 return cases;
}
if(typeof module!=="undefined"){module.exports={createBargeGate,runTests};if(require.main===module){const cases=runTests(createBargeGate);console.log(JSON.stringify({total:cases.length,passed:cases.filter(c=>c.pass).length,cases},null,2));if(cases.some(c=>!c.pass))process.exitCode=1;}}
