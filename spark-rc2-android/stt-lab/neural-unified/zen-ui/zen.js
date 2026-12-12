(function(){
"use strict";
if(window.SparkZen)return;
const get=id=>document.getElementById(id);
const wrap=document.querySelector(".wrap"),tools=document.querySelector(".tools"),learn=get("learn"),config=get("config");
const ui=window.AnreNaturalVoice?.ui;
if(!wrap||!tools||!learn||!config||!ui||!ui.panel||!ui.settings)return;
const el=(tag,text,id)=>{const x=document.createElement(tag);if(text)x.textContent=text;if(id)x.id=id;return x;};
const makeButton=(text,action)=>{const x=el("button",text);x.type="button";x.onclick=action;return x;};
const field=(label,control)=>{const row=el("label",label);row.className="zen-field";row.appendChild(control);return row;};
const section=(title,desc)=>{const node=el("section");node.className="panel zen-stack";node.appendChild(el("h2",title));if(desc)node.appendChild(el("p",desc));return node;};
const advanced=(title)=>{const d=el("details");d.appendChild(el("summary",title));const stack=el("div");stack.className="zen-stack";d.appendChild(stack);return {d,stack};};
const icons={
 bolt:'<path d="M13 2 4 14h7l-1 8 10-13h-7z"/>',
 mic:'<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8"/>',
 home:'<path d="m3 10 9-7 9 7v11h-6v-7H9v7H3z"/>',
 book:'<path d="M12 5C8 2 5 3 2 4v15c4-2 7-1 10 1 3-2 6-3 10-1V4c-3-1-6-2-10 1zm0 0v15"/>',
 settings:'<circle cx="12" cy="12" r="3"/><path d="m10 2 4 0 1 3 3 1 3 0 2 4-2 2 1 3-2 4-3-1-2 2-1 2h-4l-1-3-3-1-3 0-2-4 2-2-1-3 2-4 3 1 2-2z"/>',
 play:'<path d="m8 4 13 8-13 8z"/>',
 repeat:'<path d="M20 11a8 8 0 1 0-2 6M20 4v7h-7"/>',
 errors:'<circle cx="12" cy="12" r="9"/><path d="m8 8 8 8m0-8-8 8"/>',
 progress:'<path d="M4 20v-6h3v6zm7 0V9h3v11zm7 0V4h3v16z"/>'
};
function icon(name){const x=el("span");x.className="sapphire-icon";x.setAttribute("aria-hidden","true");x.innerHTML='<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+icons[name]+'</svg>';return x;}
function decorate(b,name,label){b.textContent="";b.appendChild(icon(name));b.appendChild(el("span",label));return b;}
function resumeInfo(state){
 const m=state&&state.mission,c=state&&state.current;
 if(!m||m.ended||!c)return null;
 const done=m.done,limit=m.limit;
 return {question:done+(state.feedback?0:1),done,limit,grade:state.settings.grade,category:state.settings.category,mode:m.mode,answered:!!state.feedback,percent:limit===null?null:Math.min(100,Math.round(done*100/limit))};
}
const title=wrap.querySelector(".brand h1"),sub=wrap.querySelector(".brand p");
if(title)title.textContent="SPARK";if(sub)sub.textContent="Pregătire ANRE";
const logo=el("span","","sapphire-logo");logo.appendChild(icon("bolt"));wrap.querySelector(".brand").prepend(logo);
const settings=el("section","","zen-settings");settings.setAttribute("aria-label","Setări");
const voice=section("Voce","Configurare automată. După instalare, vocea locală funcționează offline.");
const old=ui.settings,children=Array.from(old.children).filter(x=>x.tagName!=="SUMMARY");
const setup=children.find(x=>x.textContent==="Configurează / repară vocea");
if(!setup)return;
setup.textContent="Configurează vocea";setup.classList.add("zen-primary");voice.appendChild(setup);
const mirror=el("p","Instalează sau verifică modelele existente.","zen-voice-status");mirror.setAttribute("role","status");voice.appendChild(mirror);
const sound=advanced("Preferințe voce"),technical=advanced("Opțiuni tehnice");
const typed=advanced("Scrie răspunsul");typed.d.id="zen-typed";
for(const child of children){
 if(child===setup)continue;
 if(child.tagName==="SELECT"){sound.stack.appendChild(field(child===ui.voice?"Voce":"Viteză",child));continue;}
 if(child.tagName==="LABEL"){sound.stack.appendChild(child);continue;}
 if(child.tagName==="INPUT"||child.textContent==="Verifică textul"||child.textContent.startsWith("Tastatura poate")){typed.stack.appendChild(child);continue;}
 technical.stack.appendChild(child);
}
old.remove();ui.panel.id="zen-voice";ui.panel.appendChild(typed.d);
const hands=Array.from(ui.panel.children).find(x=>x.tagName==="BUTTON"&&x.textContent.includes("Hands-free"));if(hands)hands.textContent="Pornește vocea";
ui.stop.textContent="STOP";
voice.appendChild(sound.d);voice.appendChild(technical.d);
const appearance=section("Temă aplicație","Alege culoarea sticlei și modul de afișare.");
const palette={sapphire:"Safir",emerald:"Smarald",ruby:"Rubin",amber:"Chihlimbar"};
const themeGrid=el("div","","sapphire-themes");themeGrid.setAttribute("role","group");themeGrid.setAttribute("aria-label","Culoare");
let family="sapphire",lastNativeTheme="";try{const v=localStorage.getItem("spark-sapphire-family");if(Object.prototype.hasOwnProperty.call(palette,v))family=v;}catch(_){}
const themeButtons={};
function updateNativeTheme(){const mode=document.documentElement.dataset.theme==="light"?"light":"dark",key=mode+":"+family;if(key!==lastNativeTheme){lastNativeTheme=key;window.SparkAndroid?.zenTheme?.(mode,family);}}
function chooseFamily(value){if(!Object.prototype.hasOwnProperty.call(palette,value))return;family=value;document.documentElement.dataset.glass=family;for(const [k,b] of Object.entries(themeButtons))b.setAttribute("aria-pressed",String(k===family));try{localStorage.setItem("spark-sapphire-family",family);}catch(_){}updateNativeTheme();}
for(const [key,label] of Object.entries(palette)){const b=makeButton(label,()=>chooseFamily(key));b.dataset.swatch=key;themeGrid.appendChild(b);themeButtons[key]=b;}
appearance.appendChild(themeGrid);
const modeRow=el("div","","sapphire-mode");modeRow.setAttribute("role","group");modeRow.setAttribute("aria-label","Luminozitate");
const dark=makeButton("☾ Întunecată",()=>{if(s.theme!=="dark")get("theme").click();});
const light=makeButton("☀ Luminoasă",()=>{if(s.theme!=="light")get("theme").click();});
modeRow.appendChild(dark);modeRow.appendChild(light);appearance.appendChild(modeRow);
get("theme").hidden=true;appearance.appendChild(get("theme"));chooseFamily(family);
const data=section("Progresul tău","Salvează o copie înainte de schimbarea telefonului sau versiunii.");
for(const id of ["export","import","file"])if(get(id))data.appendChild(get(id));
const reset=get("reset");
if(reset){const d=advanced("Administrare");d.stack.appendChild(reset);data.appendChild(d.d);}
const originalFocus=get("focus");if(originalFocus){originalFocus.hidden=true;data.appendChild(originalFocus);}
settings.appendChild(voice);settings.appendChild(appearance);settings.appendChild(data);wrap.insertBefore(settings,wrap.querySelector(".footer"));
const filters=config.querySelector(".filters"),grade=get("grade"),mode=get("mode"),category=get("category");
if(!filters||!grade||!mode||!category)return;
const gradeButtons=el("div","","sapphire-grades"),gButtons={};
for(const [v,label] of [["I","G1"],["II","G2"],["all","Toate"]]){
 const button=makeButton(label,()=>{if(s.current)return;grade.value=v;grade.dispatchEvent(new Event("change"));});gButtons[v]=button;gradeButtons.appendChild(button);
}
const g2=el("select","","sapphire-g2");g2.setAttribute("aria-label","Specializare Grad II");
for(const [v,label] of [["II","G2 A+B"],["IIA","G2 A"],["IIB","G2 B"]]){const o=el("option",label);o.value=v;g2.appendChild(o);}
g2.onchange=()=>{if(s.current)return;grade.value=g2.value;grade.dispatchEvent(new Event("change"));};
grade.hidden=true;filters.appendChild(gradeButtons);filters.appendChild(g2);
category.classList.remove("hide");mode.classList.remove("hide");
filters.appendChild(field("Subiecte",category));filters.appendChild(field("Mod",mode));
if(get("gradeNote"))filters.appendChild(get("gradeNote"));
const configTitle=config.querySelector(".eyebrow");if(configTitle)configTitle.textContent="Alege pregătirea";
const configTag=config.querySelector(".tag");if(configTag)configTag.textContent="Offline";
const home=el("section","","sapphire-home");
const saveNotice=el("p","","sapphire-save-notice");saveNotice.setAttribute("role","status");wrap.querySelector(".header").after(saveNotice);
const resume=makeButton("",()=>show("study"));resume.id="sapphire-resume";resume.className="panel sapphire-resume";resume.appendChild(icon("repeat"));
const resumeText=el("span");const resumeTitle=el("strong","Continuă sesiunea"),resumeDetail=el("small"),resumeProgress=el("span");resumeProgress.className="sapphire-resume-progress";resumeText.appendChild(resumeTitle);resumeText.appendChild(resumeDetail);resumeText.appendChild(resumeProgress);resume.appendChild(resumeText);home.appendChild(resume);
const newSession=makeButton("Sesiune nouă",()=>{if(s.current&&confirm("Închei sesiunea salvată pentru a începe alta? Răspunsurile rămân în progres.")){get("endMission")?.click();show("home");}});newSession.id="sapphire-new";home.appendChild(newSession);
const shortcuts=el("div","","sapphire-shortcuts");
const errors=decorate(makeButton("",()=>selectMode("mistakes")),"errors","Greșelile mele"),quick=decorate(makeButton("",()=>selectMode("quick")),"bolt","Test rapid"),progress=decorate(makeButton("",()=>show("progress")),"progress","Progres");
errors.className="sapphire-errors";quick.className="sapphire-quick";progress.className="sapphire-progress";
shortcuts.appendChild(errors);shortcuts.appendChild(quick);shortcuts.appendChild(progress);home.appendChild(shortcuts);
config.after(home);
const nav=el("nav","","zen-nav");nav.setAttribute("aria-label","Navigare principală");
const buttons={};let page="home",lastActive=!!s.current,voiceActive=false;
const mic=makeButton("",()=>{
 if(voiceActive){window.AnreUnifiedVoice?.stop();return;}
 if(!s.current){if(get("start").disabled)return;get("start").click();}
 if(s.current&&!s.feedback){show("study");window.AnreUnifiedVoice?.startHandsFree();}
 else if(s.feedback){show("study");ui.status.textContent="Apasă Continuă înainte de a porni vocea.";}
});mic.id="sapphire-mic";mic.appendChild(icon("mic"));mic.setAttribute("aria-label","Pornește hands-free");mic.setAttribute("aria-pressed","false");
wrap.querySelector(".header").insertBefore(mic,tools);
if(hands)hands.hidden=true;
const back=decorate(makeButton("",()=>show("home")),"home","Acasă");back.id="sapphire-pause";wrap.querySelector(".header").insertBefore(back,tools);
function sync(){
 const active=!!s.current;
 if(active&&!lastActive){page="study";window.scrollTo(0,0);}
 lastActive=active;
 document.body.dataset.zenPage=page;
 learn.classList.toggle("zen-intro",!s.mission);
 const end=get("endMission");if(end&&end.textContent!=="Încheie definitiv")end.textContent="Încheie definitiv";
 const saveFailed=typeof storageMsg==="string"&&storageMsg.length>0&&storageMsg!=="Progres salvat local.";
 saveNotice.hidden=!saveFailed;saveNotice.textContent=saveFailed?storageMsg:"";
 const info=resumeInfo(s);
 resume.hidden=!info;newSession.hidden=!info;
 if(info){
  const g={I:"G1",II:"G2",IIA:"G2 A",IIB:"G2 B",all:"Toate gradele"}[info.grade];
  resumeDetail.textContent=g+" · "+(info.category==="all"?"Toate subiectele":info.category)+" · Întrebarea "+info.question+(info.limit===null?"":"/"+info.limit)+(info.answered?(saveFailed?" · răspuns în memorie":" · răspuns salvat"):"");
  resumeProgress.textContent=info.percent===null?info.done+" răspunsuri în sesiune":info.percent+"% parcurs";
  resumeProgress.style.setProperty("--completion",(info.percent??0)+"%");
 }
 errors.disabled=quick.disabled=active;
 for(const [v,button] of Object.entries(gButtons)){const value=grade.value.startsWith("II")?"II":grade.value;button.disabled=active;button.setAttribute("aria-pressed",String(value===v));}
 g2.hidden=!grade.value.startsWith("II");g2.disabled=active;if(!g2.hidden)g2.value=grade.value;
 for(const [id,b] of Object.entries(buttons)){
  if(id===page)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current");
 }
 const color=document.documentElement.dataset.theme==="light"?"light":"dark";
 dark.setAttribute("aria-pressed",String(color==="dark"));light.setAttribute("aria-pressed",String(color==="light"));
 updateNativeTheme();
 mic.hidden=page==="settings"||page==="progress";mic.disabled=!voiceActive&&((!active&&get("start").disabled)||(active&&!!s.feedback));
 if(page==="home"&&!active&&mode.value==="learn")get("start").textContent="Începe sesiunea";
}
function show(next){
 if(!["home","study","progress","settings"].includes(next))return;
 if(next==="study"&&!s.current&&!s.mission)next="home";
 if(next!==page){window.AnreUnifiedVoice?.stop();window.AnreNaturalVoice?.cancel();page=next;window.scrollTo(0,0);}
 sync();
}
function selectMode(value){if(s.current)return;mode.value=value;mode.dispatchEvent(new Event("change"));show("home");if(value==="quick"&&!get("start").disabled)get("start").click();else if(value==="mistakes")get("mistakePanel").scrollIntoView({block:"start"});}
for(const [id,label,ico] of [["home","Acasă","home"],["study","Învățare","book"],["settings","Setări","settings"]]){
 const button=decorate(makeButton("",()=>show(id)),ico,label);nav.appendChild(button);buttons[id]=button;
}
document.body.appendChild(nav);
const settingsShortcut=makeButton("⚙",()=>show("settings"));settingsShortcut.id="zen-study-settings";settingsShortcut.setAttribute("aria-label","Setări");wrap.querySelector(".header").insertBefore(settingsShortcut,tools);
document.body.classList.add("zen","sapphire");
window.SparkZen={
 setupStatus:value=>{mirror.textContent=String(value).slice(0,300);},
 voiceState:value=>{voiceActive=!!value;mic.setAttribute("aria-pressed",String(voiceActive));mic.setAttribute("aria-label",voiceActive?"Oprește hands-free":"Pornește hands-free");sync();},
 back:()=>{if(page!=="home"){show("home");return true;}return false;}
};
new MutationObserver(sync).observe(document.body,{attributes:true,attributeFilter:["class"]});
new MutationObserver(sync).observe(document.documentElement,{attributes:true,attributeFilter:["data-theme"]});
new MutationObserver(sync).observe(learn,{childList:true});
new MutationObserver(sync).observe(get("pool"),{childList:true});
new MutationObserver(()=>{const t=ui.status.textContent;if(t==="Întrebarea s-a schimbat."||t==="Oprit"){ui.status.textContent="Voce oprită";}}).observe(ui.status,{childList:true,characterData:true,subtree:true});
sync();
})();
