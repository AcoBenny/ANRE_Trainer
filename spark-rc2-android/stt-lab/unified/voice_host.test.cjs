"use strict";
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const core=require("./handsfree_session.cjs"),policy=require("../stt_policy.cjs"),helper=require("./unified_helpers.cjs");
const hostFn=new Function("HFCore","STTPolicy","UnifiedHelpers","window","document","s","MutationObserver","setTimeout","clearTimeout",fs.readFileSync(path.join(__dirname,"voice_host.js"),"utf8"));
function hostFixtures(loadHost,core,policy,helper,assert){
  let count=0;const check=(x,m)=>{assert(x,m);count++;};
  const calls=[],timers=new Map();let seq=0,observer,readCallback=null;
  function element(tag,text=""){return {tag,textContent:text,children:[],style:{},disabled:false,value:"",appendChild(x){this.children.push(x);return x},prepend(x){this.children.unshift(x)},setAttribute(){}};}
  const tools=element("section"),learn=element("section"),q=element("h2"),cont=element("button");
  const s={session:1,seq:0,current:{id:"q1",order:["C","A","B"]},mission:{},feedback:null};
  const buttons="ABC".split("").map((label,i)=>({dataset:{answer:s.current.order[i]},disabled:false,querySelector:()=>({textContent:label}),click(){if(this.disabled)throw Error("disabled answer");calls.push(["score",this.dataset.answer]);s.seq++;s.feedback={};buttons.forEach(b=>b.disabled=true);}}));
  cont.click=()=>{calls.push(["advance"]);s.current={id:"q2",order:["C","A","B"]};s.feedback=null;buttons.forEach(b=>b.disabled=false);};
  learn.querySelectorAll=()=>buttons;
  const document={hidden:false,getElementById(id){return id==="learn"?learn:id==="continue"?s.feedback?cont:null:null},querySelector(sel){return sel===".tools"?tools:sel==="#learn .question"?q:null},createElement:element,addEventListener(){}};
  const window={SparkUnified:{arm(mode){calls.push(["arm",mode]);},listen(id){calls.push(["listen",id]);},stop(){calls.push(["stop"]);},cancelAttempt(){calls.push(["cancel"]);}},AnreNaturalVoice:{cancel(){readCallback=null;calls.push(["cancel-tts"]);},sessionRead(kind,cb){calls.push(["read",kind]);readCallback=cb;return true;},sessionPrompt(text,cb){calls.push(["prompt",text]);readCallback=cb;return true;}}};
  class MutationObserver{constructor(fn){observer=fn;}observe(){}}
  function schedule(fn,ms){timers.set(++seq,{fn,ms});return seq;}
  function tick(){const all=[...timers.values()];timers.clear();for(const t of all)t.fn();}
  function done(){const cb=readCallback;readCallback=null;if(!cb)throw Error("No pending read");cb(true);}
  loadHost(core,policy,helper,window,document,s,MutationObserver,schedule,id=>timers.delete(id));
  const controls=tools.children[0].children;
  const btn=t=>controls.find(x=>x.textContent===t);
  const event=(kind,id,value)=>window.AnreUnifiedVoice.nativeEvent(kind,id,value);
  const lastListen=()=>calls.filter(x=>x[0]==="listen").at(-1)?.[1];
  btn("Hands-free Android").onclick();
  check(calls.at(-1)[0]==="arm","explicit arm");
  event("armed","","service");
  check(calls.at(-1).join(",")==="read,question","read first");
  check(lastListen()===undefined,"no mic while reading");
  done();let id=lastListen();
  check(!!id,"listen after complete");
  event("partial",id,"B");
  check(!calls.some(x=>x[0]==="score"),"partial no score");
  event("error",id,"RECOGNITION_ERROR_7");tick();
  let nextId=lastListen();check(nextId!==id&&s.current.id==="q1","retry same question new token");
  event("final",id,["B"]);check(!calls.some(x=>x[0]==="prompt"),"late final ignored");
  event("final",nextId,["B","Varianta B"]);check(calls.at(-1)[0]==="prompt","prompt confirmation");
  check(!calls.some(x=>x[0]==="score"),"no score before confirm");
  done();let confirmId=lastListen();check(confirmId!==nextId,"confirmation token");
  event("final",confirmId,["confirm B","confirm C"]);check(!calls.some(x=>x[0]==="score"),"conflicting confirmation no score");
  btn("Confirmă").onclick();
  check(calls.filter(x=>x[0]==="score").length===1&&calls.find(x=>x[0]==="score")[1]==="A","display B maps original A");
  event("final",confirmId,["confirm B"]);check(calls.filter(x=>x[0]==="score").length===1,"duplicate final no score");
  observer();tick();check(calls.at(-1).join(",")==="read,feedback","read feedback");
  done();check(s.current.id==="q2"&&calls.some(x=>x[0]==="advance"),"advance after feedback");
  check(calls.at(-1).join(",")==="read,question","next read");
  done();id=lastListen();btn("STOP").onclick();event("final",id,["C"]);check(calls.filter(x=>x[0]==="score").length===1,"stop ignores late result");
  const input=controls.find(x=>x.placeholder==="Scrie / dictează cu tastatura");input.value="Varianta C";btn("Verifică textul").onclick();
  check(calls.filter(x=>x[0]==="score").length===1,"typed preview only");
  btn("Confirmă").onclick();check(calls.filter(x=>x[0]==="score").length===2&&calls.filter(x=>x[0]==="score").at(-1)[1]==="B","typed displayed C maps original B");
  return count;
}
console.log("UNIFIED_HOST="+hostFixtures(hostFn,core,policy,helper,assert.ok)+" PASS");
