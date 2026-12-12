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
const title=wrap.querySelector(".brand h1"),sub=wrap.querySelector(".brand p");
if(title)title.textContent="SPARK";if(sub)sub.textContent="Pregătire ANRE";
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
const appearance=section("Aspect","Alege tema confortabilă pentru tine.");
appearance.appendChild(get("theme"));
const data=section("Progresul tău","Salvează o copie înainte de schimbarea telefonului sau versiunii.");
for(const id of ["export","import","file"])if(get(id))data.appendChild(get(id));
const reset=get("reset");
if(reset){const d=advanced("Administrare");d.stack.appendChild(reset);data.appendChild(d.d);}
const originalFocus=get("focus");if(originalFocus){originalFocus.hidden=true;data.appendChild(originalFocus);}
settings.appendChild(voice);settings.appendChild(appearance);settings.appendChild(data);wrap.insertBefore(settings,wrap.querySelector(".footer"));
const filters=config.querySelector(".filters"),grade=get("grade"),mode=get("mode"),category=get("category");
if(filters&&grade&&mode&&category){
 grade.classList.remove("hide");mode.classList.remove("hide");
 filters.appendChild(field("Grad",grade));filters.appendChild(field("Activitate",mode));
 const extra=advanced("Filtre opționale");extra.stack.appendChild(field("Categorie",category));filters.appendChild(extra.d);
 if(get("gradeNote"))filters.appendChild(get("gradeNote"));
}
const configTitle=config.querySelector(".eyebrow");if(configTitle)configTitle.textContent="Ce vrei să studiezi?";
const configTag=config.querySelector(".tag");if(configTag)configTag.textContent="Offline";
const nav=el("nav","","zen-nav");nav.setAttribute("aria-label","Navigare principală");
const buttons={};
let page="study",lastActive=document.body.classList.contains("mission-active");
function sync(){
 const active=document.body.classList.contains("mission-active");
 if(active&&!lastActive){page="study";window.scrollTo(0,0);}
 lastActive=active;
 document.body.dataset.zenPage=page;
 learn.classList.toggle("zen-intro",typeof s!=="undefined"&&!s.mission);
 
 // Never hide a pending confirmation or STOP in the study view.
 for(const [id,b] of Object.entries(buttons)){
  if(id===page)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current");
 }
 const color=document.documentElement.dataset.theme==="light"?"light":"dark";
 if(window.SparkAndroid?.zenTheme)window.SparkAndroid.zenTheme(color);
}
function show(next){
 if(!Object.prototype.hasOwnProperty.call(buttons,next))return;
 if(next!==page){window.AnreUnifiedVoice?.stop();window.AnreNaturalVoice?.cancel();page=next;window.scrollTo(0,0);}
 sync();
}
for(const [id,label,icon] of [["study","Învățare","▤"],["progress","Progres","▥"],["settings","Setări","⚙"]]){
 const b=makeButton("",()=>show(id));b.appendChild(el("b",icon));b.appendChild(el("span",label));nav.appendChild(b);buttons[id]=b;
}
document.body.appendChild(nav);
const settingsShortcut=makeButton("⚙ Setări",()=>show("settings"));settingsShortcut.id="zen-study-settings";wrap.querySelector(".header").insertBefore(settingsShortcut,tools);
document.body.classList.add("zen");
window.SparkZen={setupStatus:value=>{mirror.textContent=String(value).slice(0,300);},back:()=>{if(page!=="study"){show("study");return true;}if(document.body.classList.contains("mission-active")){window.AnreUnifiedVoice?.stop();window.AnreNaturalVoice?.cancel();const end=get("endMission");if(end&&confirm("Închei sesiunea? Progresul rămâne salvat."))end.click();return true;}return false;}};
new MutationObserver(sync).observe(document.body,{attributes:true,attributeFilter:["class"]});
new MutationObserver(sync).observe(document.documentElement,{attributes:true,attributeFilter:["data-theme"]});
new MutationObserver(()=>{const t=ui.status.textContent;if(t==="Întrebarea s-a schimbat."||t==="Oprit"){ui.status.textContent="Voce oprită";}}).observe(ui.status,{childList:true,characterData:true,subtree:true});
sync();
})();
