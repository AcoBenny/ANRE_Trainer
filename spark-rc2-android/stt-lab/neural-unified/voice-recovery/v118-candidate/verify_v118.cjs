"use strict";
function testHost(out,root,rec){
 const cases=[],test=(name,fn)=>{try{if(!fn())throw Error("assertion failed");cases.push({name,pass:true});}catch(e){cases.push({name,pass:false,error:String(e)});}};
 function load(s){const m={exports:{}};new Function("module","require",s)(m,{main:null});return m.exports;}
 const core=load(out[rec+"handsfree_session.cjs"]),policy=load(out[root+"stt_policy.cjs"]),helper=load(out[root+"unified/unified_helpers.cjs"]);
 function setup(saved=null,question=true){
  class E{
   constructor(tag,text=""){this.tagName=tag.toUpperCase();this.textContent=text;this.children=[];this.style={};this.dataset={};this.attrs={};this.disabled=false;this.hidden=false;this.value="";}
   appendChild(x){this.children.push(x);if(this.tagName==="SELECT"&&this.children.length===1)this.value=x.value;return x;}
   prepend(x){this.children.unshift(x);}
   insertBefore(x,y){const i=this.children.indexOf(y);if(i<0)throw Error("missing insert reference");this.children.splice(i,0,x);}
   setAttribute(k,v){this.attrs[k]=String(v);}
   get selectedOptions(){return this.children.filter(x=>x.value===this.value);}
   click(){if(!this.disabled)this.onclick?.();}
  }
  const s={session:"session",current:question?{id:"q1",order:["B","C","A"]}:null,mission:{},seq:0,feedback:false};
  const calls=[],observers=[],scheduled=[],storage={};
  if(saved)storage["spark-v118-stt-preference"]=saved;
  const panel=new E("section"),settings=new E("details"),read=new E("button"),stop=new E("button"),status=new E("span");[read,stop,status,settings].forEach(x=>panel.appendChild(x));
  const buttons=["A","B","C"].map((letter,i)=>{const b=new E("button");b.dataset.answer=["B","C","A"][i];b.querySelector=q=>q===".letter"?new E("span",letter):null;b.onclick=()=>{calls.push(["score",letter,b.dataset.answer]);s.feedback=true;s.seq++;};return b;});
  const learn=new E("div");learn.querySelectorAll=q=>q===".answers .answer"?buttons:[];
  const document={hidden:false,createElement:t=>new E(t),getElementById:id=>id==="learn"?learn:null,querySelector:q=>q===".tools"?panel:q==="#learn .question"&&s.current?new E("div","Question"):null,addEventListener:(k,fn)=>{if(k==="visibilitychange")document.visibility=fn;}};
  let voiceActive=false,readDone=null,promptDone=null;
  const tts={ui:{panel,settings,read,stop,status},cancel:()=>{calls.push(["cancel-tts"]);readDone=promptDone=null;},refreshRead:()=>{},sessionRead:(kind,cb)=>{calls.push(["read",kind]);readDone=cb;return true;},sessionPrompt:(text,cb)=>{calls.push(["prompt",text]);promptDone=cb;return true;}};
  const bridge={};for(const k of ["arm","listen","stop","cancelAttempt","importParakeet","restoreParakeet"])bridge[k]=(...a)=>calls.push([k,...a]);
  const window={SparkUnified:bridge,AnreNaturalVoice:tts,SparkZen:{voiceState:v=>voiceActive=v,diagnosticStatus:v=>calls.push(["diagnostic",v])}};
  const localStorage={getItem:k=>storage[k]??null,setItem:(k,v)=>storage[k]=v};
  const MutationObserver=class{constructor(fn){observers.push(fn);}observe(){}};
  new Function("window","document","MutationObserver","localStorage","s","HFCore","STTPolicy","UnifiedHelpers","setTimeout","clearTimeout",out[rec+"voice_host.js"])(window,document,MutationObserver,localStorage,s,core,policy,helper,fn=>{scheduled.push(fn);return scheduled.length},()=>{});
  const host=window.AnreUnifiedVoice,engine=settings.children.find(x=>x.id==="spark-stt-engine");
  const count=k=>calls.filter(c=>c[0]===k).length,last=k=>calls.filter(c=>c[0]===k).slice(-1)[0]?.[1];
  return {s,host,engine,settings,panel,calls,storage,status,document,count,last,voiceActive:()=>voiceActive,readDone:ok=>{const f=readDone;readDone=null;f?.(ok);},promptDone:ok=>{const f=promptDone;promptDone=null;f?.(ok);},change:()=>observers.forEach(fn=>fn()),start:()=>{host.startHandsFree();host.nativeEvent("armed","","parakeet");},final:values=>host.nativeEvent("final",last("listen"),values)};
 }
 test("selector enabled with no active question",()=>{const x=setup(null,false);return !x.engine.disabled&&x.engine.value==="auto"&&x.engine.children.length===3&&x.count("arm")===0});
 test("motor preference persists without starting session",()=>{const x=setup(null,false);x.engine.value="local";x.engine.onchange();return x.storage["spark-v118-stt-preference"]==="local"&&x.count("arm")===0&&!x.engine.disabled});
 test("invalid saved preference falls back offline auto",()=>setup("service",false).engine.value==="auto");
 test("valid saved preference restored",()=>setup("parakeet",false).engine.value==="parakeet");
 test("no direct motor start buttons in settings",()=>{const x=setup();return !x.settings.children.some(n=>["Parakeet offline","Android strict local","Android (poate folosi internet)"].includes(n.textContent))});
 test("no active question means no arming",()=>{const x=setup(null,false);x.host.startHandsFree();return !x.host.isActive()&&x.count("arm")===0});
 test("pending start is active and blocks duplicates",()=>{const x=setup("parakeet");x.host.startHandsFree();x.host.startHandsFree();return x.voiceActive()&&x.host.isActive()&&x.engine.disabled&&x.count("arm")===1&&x.last("arm")==="parakeet"});
 test("RAM rejection clears pending and retains question",()=>{const x=setup();x.host.startHandsFree();x.host.nativeEvent("arm-rejected","","Memorie insuficientă");return !x.host.isActive()&&!x.engine.disabled&&x.s.current.id==="q1"&&x.status.textContent==="Memorie insuficientă"});
 test("cancel during preparation rejects late native armed",()=>{const x=setup();x.host.startHandsFree();x.host.stop();x.host.nativeEvent("armed","","parakeet");return !x.host.isActive()&&x.count("listen")===0&&x.count("read")===0});
 test("question change during preparation rejects stale armed",()=>{const x=setup();x.host.startHandsFree();x.s.current.id="q2";x.change();x.host.nativeEvent("armed","","parakeet");return !x.host.isActive()&&x.count("read")===0});
 test("TTS precedes first listening",()=>{const x=setup();x.start();return x.count("read")===1&&x.count("listen")===0&&(x.readDone(true),x.count("listen")===1)});
 test("TTS unavailable does not block independent STT",()=>{const x=setup();x.start();x.readDone(false);return x.count("listen")===1&&x.count("score")===0});
 test("numeric answer remains unscored until yes",()=>{const x=setup();x.start();x.readDone(true);x.final(["2"]);return x.count("score")===0&&x.last("prompt").includes("Varianta B")&&(x.promptDone(true),x.final(["da"]),x.count("score")===1&&x.calls.find(c=>c[0]==="score")[2]==="C")});
 test("no rejects pending answer on same question",()=>{const x=setup();x.start();x.readDone(true);x.final(["unu"]);x.promptDone(true);x.final(["nu"]);return x.count("score")===0&&x.s.current.id==="q1"&&x.count("listen")===3});
 test("conflicting alternatives do not score",()=>{const x=setup();x.start();x.readDone(true);x.final(["unu","doi"]);return x.count("score")===0&&x.count("prompt")===0});
 test("late recognition after stop ignored",()=>{const x=setup();x.start();x.readDone(true);const id=x.last("listen");x.host.stop();x.host.nativeEvent("final",id,["1"]);return !x.host.isActive()&&x.count("score")===0&&x.count("prompt")===0});
 test("background stops pending",()=>{const x=setup();x.host.startHandsFree();x.document.hidden=true;x.document.visibility();return !x.host.isActive()&&x.count("stop")===1});
 const j=out[rec+"UnifiedSpeech.java"],e=out[rec+"ParakeetEntry.java"],z=out[rec+"zen.js"];
 test("native arm no RAM admission before TTS cleanup",()=>{const start=j.indexOf("private void prepareArm"),slice=j.slice(start,j.indexOf("private void listen",start));return slice.indexOf("tts.prepareInput(ok->")>=0&&slice.indexOf("parakeetEntry.admission(")>slice.indexOf("if(!ok)")});
 test("native callback checks generation before admission",()=>{const s=j.slice(j.indexOf("private void prepareArm"),j.indexOf("private void listen"));return s.indexOf("attempt!=generation")<s.indexOf("parakeetEntry.admission(")&&s.indexOf("attempt!=generation")>=0});
 test("recheck memory after TTS handoff",()=>{const s=j.slice(j.indexOf("private void listen"),j.indexOf("private void terminalError"));return s.indexOf("parakeet.available()")>s.indexOf("tts.prepareInput(ok->")});
 test("economy not granted by regular arm",()=>j.includes("admission(test||economyProbePassed)")&&j.includes("economyProbePassed=economyDiagnostic&&pass&&parakeetEntry.economyEnabled()"));
 test("watchdog and native cancellation token wired",()=>e.includes("scheduleAtFixedRate(sample,100,100")&&e.includes("nativeTokens(model.getCanonicalPath(),mono,child)")&&e.includes('throw new IOException("RAM_PRESSURE")'));
 test("no online recognizer or AEC admission",()=>j.includes('probe.start(id,"ro-RO",true,false)')&&!j.includes("BargePort")&&!j.includes("AecCalibration")&&!j.includes('!"service".equals(mode)'));
 test("single bottom navigation and separate read test",()=>!z.includes('id="sapphire-pause"')&&!z.includes('id="zen-study-settings"')&&z.includes('id="spark-test-tts"')&&z.includes('ui.read.id="sapphire-speaker"'));
 return cases;
}
module.exports={testHost};
if(require.main===module){
 const fs=require("node:fs"),path=require("node:path"),checkout=process.argv[2];if(!checkout)throw Error("supply checkout with generated v118 overlay");
 const rec="spark-rc2-android/stt-lab/neural-unified/voice-recovery/",root="spark-rc2-android/stt-lab/";
 const out={};for(const p of Object.keys(require("./prepare_v118.cjs").pins))out[p]=fs.readFileSync(path.join(checkout,p),"utf8");
 const cases=testHost(out,root,rec);console.log(JSON.stringify({total:cases.length,passed:cases.filter(c=>c.pass).length,cases},null,2));if(cases.some(c=>!c.pass))process.exitCode=1;
}
