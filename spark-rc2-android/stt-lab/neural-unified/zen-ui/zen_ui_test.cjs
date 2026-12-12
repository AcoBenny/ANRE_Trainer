"use strict";
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const source=fs.readFileSync(path.join(__dirname,"zen.js"),"utf8"),css=fs.readFileSync(path.join(__dirname,"zen.css"),"utf8");
let n=0;function check(x){assert.ok(x);n++;}
new Function(source);
check(source.includes('["study","Învățare"'));check(source.includes('["progress","Progres"'));check(source.includes('["settings","Setări"'));
check(source.includes('grade.classList.remove("hide")'));check(source.includes('mode.classList.remove("hide")'));
check(source.includes('window.AnreUnifiedVoice?.stop()'));check(source.includes('confirm("Închei sesiunea?'));
check(source.includes('data.appendChild(get(id))'));check(source.includes('typed.stack.appendChild(child)'));
check(css.includes('.zen[data-zen-page=study].mission-active #zen-nav{display:none}'));
check(css.includes('.zen[data-zen-page=progress] .side{display:grid!important'));
check(css.includes('.zen [hidden]{display:none!important}'));
check(css.includes('min-height:48px'));check(!/linear-gradient|radial-gradient/i.test(css));
console.log("ZEN_SOURCE_CONTRACT="+n+"/"+n+" PASS; source assertions only, visual/device NOT_RUN");
