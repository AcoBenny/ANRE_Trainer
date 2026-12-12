"use strict";
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const source=fs.readFileSync(path.join(__dirname,"zen.js"),"utf8"),css=fs.readFileSync(path.join(__dirname,"zen.css"),"utf8"),host=fs.readFileSync(path.join(__dirname,"voice_host.js"),"utf8");
let n=0;function check(x){assert.ok(x);n++;}
new Function(source);new Function(host);
const start=source.indexOf("function resumeInfo(state)"),end=source.indexOf("const title=",start);
const info=new Function(source.slice(start,end)+";return resumeInfo")();
const base={settings:{grade:"IIA",category:"Legislație"},mission:{done:7,limit:25,mode:"quick"},current:{id:"q1",order:["B","A","C"]},feedback:null};
const before=JSON.stringify(base);
check(info(base).question===8);check(info(base).percent===28);check(info(base).grade==="IIA");check(info({...base,feedback:{answer:"A"}}).question===7);
check(info({...base,mission:{...base.mission,limit:null}}).percent===null);check(info({...base,current:null})===null);check(info({...base,mission:{...base.mission,ended:true}})===null);check(JSON.stringify(base)===before);
check(source.includes('["home","Acasă","home"]'));check(source.includes('["study","Învățare","book"]'));check(source.includes('["settings","Setări","settings"]'));
check(source.includes('g2.value=grade.value'));check(source.includes('grade.value=v;grade.dispatchEvent'));check(source.includes('mode.dispatchEvent(new Event("change"))'));
check(source.includes('back:()=>{if(page!=="home"){show("home");return true;}'));check(source.includes('Închei sesiunea salvată'));check(source.includes('window.AnreUnifiedVoice?.startHandsFree()'));check(host.includes('startHandsFree:()=>'));
check(source.includes('if(hands)hands.hidden=true'));check(source.includes('voiceState:value=>'));check(css.includes('[data-glass=emerald][data-theme=dark]'));check(css.includes('[data-glass=ruby][data-theme=dark]'));check(css.includes('[data-glass=amber][data-theme=dark]'));check(css.includes('#sapphire-mic[aria-pressed=true]'));check(css.includes('.sapphire[data-zen-page=home].mission-active #config{display:none!important}'));
check(source.includes("saveNotice.hidden=!saveFailed"));check(source.includes("răspuns în memorie"));
console.log("SAPPHIRE_CONTRACT="+n+"/"+n+" PASS; source and pure state projection, no browser or native execution");
