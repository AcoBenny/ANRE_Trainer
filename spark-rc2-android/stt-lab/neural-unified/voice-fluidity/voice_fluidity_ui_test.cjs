"use strict";
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const read=n=>fs.readFileSync(path.join(__dirname,n),"utf8");
const core=require("./handsfree_session.cjs");
const policy=require("../../stt_policy.cjs"),helper=require("../../unified/unified_helpers.cjs");
class N{
 constructor(tag){this.tagName=tag.toUpperCase();this.children=[];this.style={};this.hidden=false;this.disabled=false;this.value="";this.textContent="";this.attrs={};this.checked=false;}
 setAttribute(k,v){this.attrs[k]=v;}
 appendChild(x){this.children.push(x);return x;}
 prepend(x){this.children.unshift(x);}
 insertBefore(x,b){const ix=this.children.indexOf(b);assert.ok(ix>=0);this.children.splice(ix,0,x);}
 querySelector(){return null;}
 querySelectorAll(){return [];}
 get options(){return this.children;}
 remove(i){this.children.splice(i,1);}
}
const toolsNode=new N("div"),learn=new N("section");
const document={hidden:false,querySelector:q=>q===".tools"?toolsNode:null,getElementById:id=>id==="learn"?learn:null,createElement:t=>new N(t),addEventListener:()=>{}};
const calls=[];const window={SparkVoice:{probe:()=>calls.push("probe"),speak(){},stop(){}},SparkUnified:{stop:()=>calls.push("stop")},SparkAndroid:{}};
class MO{observe(){}}
new Function("window","document","MutationObserver","setTimeout","clearTimeout",read("natural_voice.js"))(window,document,MO,()=>0,()=>{});
new Function("HFCore","STTPolicy","UnifiedHelpers","window","document","s","MutationObserver","setTimeout","clearTimeout",read("voice_host.js"))(core,policy,helper,window,document,{current:null,mission:null},MO,()=>0,()=>{});
const {panel,settings}=window.AnreNaturalVoice.ui;
const visible=panel.children.filter(x=>x.tagName==="BUTTON"&&!x.hidden).map(x=>x.textContent);
assert.deepEqual(visible,["🎙 Hands-free","Repetă","STOP"]);
assert.equal(toolsNode.children.length,1);
assert.equal(panel.children.filter(x=>x.tagName==="DETAILS").length,1);
assert.equal(settings.children.filter(x=>x.textContent==="Configurează / repară vocea").length,1);
assert.equal(panel.children.filter(x=>x.tagName==="BUTTON"&&x.hidden).length,3);
assert.equal(panel.children.filter(x=>x.attrs.role==="status").length,1);
console.log("VOICE_FLUIDITY_DOM=6/6 PASS (simulated DOM, not physical render)");
