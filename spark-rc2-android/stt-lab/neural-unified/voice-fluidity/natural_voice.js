/* ANRE Natural Voice A0; original deterministic speech core. */
(function(){
const makeCore=function makeCore(){
  const digits=["zero","unu","doi","trei","patru","cinci","șase","șapte","opt","nouă"],teens=["zece","unsprezece","doisprezece","treisprezece","paisprezece","cincisprezece","șaisprezece","șaptesprezece","optsprezece","nouăsprezece"],tens=["","","douăzeci","treizeci","patruzeci","cincizeci","șaizeci","șaptezeci","optzeci","nouăzeci"];
  function cardinal(n,f=false){
    if(n===1)return f?"una":"unu";if(n===2)return f?"două":"doi";if(n<10)return digits[n];if(n<20)return n===12&&f?"douăsprezece":teens[n-10];
    if(n<100)return tens[Math.floor(n/10)]+(n%10?" și "+cardinal(n%10,f):"");
    if(n<1000){const h=Math.floor(n/100),r=n%100;return(h===1?"o sută":cardinal(h,true)+" sute")+(r?" "+cardinal(r,f):"");}
    if(n<1000000){const k=Math.floor(n/1000),r=n%1000;return(k===1?"o mie":cardinal(k,true)+(k>=20?" de":"")+" mii")+(r?" "+cardinal(r,f):"");}return String(n);
  }
  function num(s,beforeUnit=false){
    let prefix="";if(/^[+\-−]/.test(s)){prefix=s[0]==="+"?"plus ":"minus ";s=s.slice(1);}
    const p=s.split(",");if(p.length>2||!p.every(x=>/^\d+$/.test(x)))return prefix+s;
    const i=p[0];let spoken=(i.length>1&&i[0]==="0"||i.length>6)?i.split("").map(d=>digits[+d]).join(" "):cardinal(+i);
    if(beforeUnit&&p.length===1&&i==="1")spoken="un";
    if(p.length===2)spoken+=" virgulă "+p[1].split("").map(d=>digits[+d]).join(" ");
    return prefix+spoken;
  }
  const units={"mm²":["milimetru pătrat","milimetri pătrați"],"cm²":["centimetru pătrat","centimetri pătrați"],"m²":["metru pătrat","metri pătrați"],"mm":["milimetru","milimetri"],"cm":["centimetru","centimetri"],"m":["metru","metri"],"km":["kilometru","kilometri"],"kVAr":["kilovar","kilovari"],"kvar":["kilovar","kilovari"],"kVA":["kilovoltamper","kilovoltamperi"],"VA":["voltamper","voltamperi"],"MW":["megawatt","megawați"],"kW":["kilowatt","kilowați"],"W":["watt","wați"],"kWh":["kilowatt-oră","kilowați-oră"],"Wh":["watt-oră","wați-oră"],"mV":["milivolt","milivolți"],"kV":["kilovolt","kilovolți"],"V":["volt","volți"],"mA":["miliamper","miliamperi"],"µA":["microamper","microamperi"],"μA":["microamper","microamperi"],"kA":["kiloamper","kiloamperi"],"A":["amper","amperi"],"MΩ":["megaohm","megaohmi"],"kΩ":["kiloohm","kiloohmi"],"Ω":["ohm","ohmi"],"MHz":["megahertz","megaherți"],"kHz":["kilohertz","kiloherți"],"Hz":["hertz","herți"],"μF":["microfarad","microfarazi"],"µF":["microfarad","microfarazi"],"nF":["nanofarad","nanofarazi"],"pF":["picofarad","picofarazi"],"F":["farad","farazi"],"mH":["milihenry","milihenry"],"H":["henry","henry"],"°C":["grad Celsius","grade Celsius"],"°":["grad","grade"],"%":["procent","procente"]};
  const ops={"=":" egal cu ","≤":" mai mic sau egal cu ","<=":" mai mic sau egal cu ","≥":" mai mare sau egal cu ",">=":" mai mare sau egal cu ","<":" mai mic decât ",">":" mai mare decât ","≠":" diferit de ","!=":" diferit de ","×":" înmulțit cu ","·":" înmulțit cu ","∝":" proporțional cu ","≈":" aproximativ egal cu "};
  const ukeys=Object.keys(units).sort((a,b)=>b.length-a.length).map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")).join("|");
  const unitRE=new RegExp("(^|[^\\p{L}\\p{N}.,])([+\\-−]?\\d+(?:,\\d+)?)[ \\u00a0]*("+ukeys+")(?=$|[^\\p{L}\\p{N}²³])","gu");
  function normalize(original){
    let out=String(original??"");const trace=[];function change(from,to){if(from!==to)trace.push({from,to});return to;}
    out=out.replace(/\bart\.\s*(\d{1,6})\s+alin\.\s*\((\d{1,6})\)/gi,(all,a,b)=>change(all,"articolul "+num(a)+", alineatul "+num(b)));
    out=out.replace(/\bcos\s*φ/g,a=>change(a,"cosinus de fi"));
    out=out.replace(unitRE,(all,pre,n,u)=>{const a=n.replace(/^[+\-−]/,""),join=/^\d+$/.test(a)&&+a>=20?" de ":" ";return pre+change(all.slice(pre.length),num(n,true)+join+units[u][a==="1"?0:1]);});
    out=out.replace(/(^|[^0-9.,])([+\-−]?\d+,\d+)(?=$|[^0-9.,])/g,(all,pre,n)=>pre+change(n,num(n)));
    out=out.replace(/<=|>=|!=|[=≤≥<>≠×·∝≈]/g,a=>change(a,ops[a]));
    // PE/PEN are spelled only when explicitly uppercase standalone; ambiguous N is left alone.
    out=out.replace(/\b(?:PEN|PE)\b/g,a=>change(a,a==="PEN"?"pe, e, en":"pe, e"));
    return {text:out.replace(/[ \t]+/g," ").trim(),trace};
  }
  function plan(snapshot,kind="question"){
    if(!snapshot||typeof snapshot.key!=="string"||!snapshot.key)return [];
    const make=(semanticKind,original,pause)=>({semanticKind,original,spoken:normalize(original).text,pauseAfterMs:pause});
    if(kind==="feedback")return snapshot.submitted&&Array.isArray(snapshot.feedback)?snapshot.feedback.filter(x=>typeof x==="string"&&x.trim()).map(x=>make("feedback",x,400)):[];
    if(typeof snapshot.question!=="string"||!snapshot.question.trim()||!Array.isArray(snapshot.options)||snapshot.options.length!==3||!snapshot.options.every((o,i)=>o.label==="ABC"[i]&&typeof o.text==="string"))return [];
    if(snapshot.options.some(o=>!o.text.trim()))return snapshot.hasMedia?[make("question",snapshot.question,650),make("notice","Variantele includ elemente fără text. Consultă imaginile și variantele din aplicație; nu pot identifica vocal schema corectă.",400)]:[];
    return [make("question",snapshot.question,650),...snapshot.options.map(o=>make("option","Varianta "+o.label+": "+o.text,450))];
  }
  function fluidPlan(snapshot,kind="question"){
    const items=plan(snapshot,kind),out=[];let text="";
    for(const item of items){
      const spoken=item.spoken.trim();if(!spoken)continue;
      // Preserve exact normalized words and order. Punctuation between semantic units is a boundary only.
      const unit=spoken+(/[.!?;:]$/.test(spoken)?"":".");
      if(text&&text.length+1+unit.length>1000){out.push({semanticKind:"batch",spoken:text,pauseAfterMs:0});text="";}
      if(unit.length>1000){
        if(text){out.push({semanticKind:"batch",spoken:text,pauseAfterMs:0});text="";}
        let part="";for(const word of unit.split(/\s+/)){
          if(word.length>1000)return []; // fail to displayed text, never truncate a technical token
          if(part&&part.length+1+word.length>1000){out.push({semanticKind:"batch",spoken:part,pauseAfterMs:0});part="";}
          part+=(part?" ":"")+word;
        }
        if(part)text=part;
      }
      else text+=(text?" ":"")+unit;
    }
    if(text)out.push({semanticKind:"batch",spoken:text,pauseAfterMs:0});
    return out;
  }
  function controller(engine,notify,schedule=(fn,ms)=>setTimeout(fn,ms),unschedule=id=>clearTimeout(id),terminal=()=>{}){
    let generation=0,active=null,timer=null;
    function clear(){if(timer!==null){unschedule(timer);timer=null;}}
    function stop(status="Oprit"){generation++;clear();const prior=active;active=null;if(prior&&prior.id)try{engine.stop(prior.id);}catch(_){}notify(status);if(prior)terminal(false); }
    function next(){
      if(!active)return;const item=active.items[active.index];if(!item){active=null;notify("Citire terminată");terminal(true);return;}
      active.id="nv-"+active.epoch+"-"+active.index+"-"+active.nonce;const id=active.id;
      notify("Se citește: "+(item.semanticKind==="option"?"variantă":item.semanticKind==="question"?"întrebare":item.semanticKind==="notice"?"notă":"feedback"));
      timer=schedule(()=>{timer=null;if(active&&active.id===id)stop("Motorul vocal nu a confirmat finalizarea. Reîncearcă.");},120000);
      try{engine.speak(id,item.spoken,active.rate,active.voice);}catch(e){stop("Motor vocal indisponibil");}
    }
    function start(items,rate,voice){stop("");if(!Array.isArray(items)||!items.length){notify("Nimic de citit");return false;}if(items.some(x=>!x.spoken||x.spoken.length>3500)){notify("Segment prea lung; folosește textul afișat");return false;}active={items,index:0,epoch:generation,nonce:Date.now(),id:null,rate,voice};next();return true;}
    function event(id,kind){
      if(!active||active.id!==id)return false;if(kind==="start")return true;
      if(kind==="done"){clear();const item=active.items[active.index];active.id=null;active.index++;const epoch=active.epoch;timer=schedule(()=>{timer=null;if(active&&active.epoch===epoch)next();},item.pauseAfterMs);return true;}
      if(kind==="error"||kind==="cancelled"){stop(kind==="error"?"Citire indisponibilă. Verifică vocea românească offline.":"Citire oprită");return true;}return false;
    }
    return {start,stop,event};
  }
  return {normalize,plan,fluidPlan,controller};
};
const installUi=function installUi(core){
  if(window.AnreNaturalVoice)return;const header=document.querySelector(".tools"),learn=document.getElementById("learn");if(!header||!learn||!window.SparkVoice)return;
  const bridge=window.SparkVoice,el=(tag,text)=>{const e=document.createElement(tag);if(text)e.textContent=text;return e;};
  const panel=el("section");panel.setAttribute("aria-label","Citire vocală");panel.style.cssText="flex-basis:100%;display:flex;gap:6px;flex-wrap:wrap;align-items:center";
  const read=el("button","🔊 Citește / repetă"),feedback=el("button","Citește feedback"),stop=el("button","Oprește vocea"),probe=el("button","Verifică vocea"),speed=el("select"),voice=el("select"),status=el("span","Verifică o voce românească instalată.");
  speed.setAttribute("aria-label","Viteză citire");voice.setAttribute("aria-label","Voce românească offline");status.setAttribute("role","status");status.className="muted";status.style.flexBasis="100%";
  for(const [v,t] of [["0.85","Lent"],["0.95","Natural"],["1.1","Rapid"]]){const o=el("option",t);o.value=v;speed.appendChild(o);}speed.value="0.95";
  const def=el("option","Voce automată");def.value="";voice.appendChild(def);
  const importModel=el("button","Importă model TTS"),restoreModel=el("button","Verifică model TTS");
  const advanced=el("details"),summary=el("summary","⚙ Setări voce");advanced.appendChild(summary);
  const setup=el("button","Configurează / repară vocea"),diagnostic=el("button","Diagnostic audio");
  setup.onclick=()=>window.SparkAndroid?.configureVoice();diagnostic.onclick=()=>window.SparkAndroid?.voiceDiagnostic();
  advanced.style.cssText="flex-basis:100%";[setup,diagnostic,voice,speed,probe,importModel,restoreModel,feedback].forEach(e=>advanced.appendChild(e));
  read.textContent="Repetă";stop.textContent="STOP";
  for(const x of [read,stop])x.style.cssText="min-height:48px;flex:1";
  [read,stop,status,advanced].forEach(e=>panel.appendChild(e));header.appendChild(panel);
  let sessionDone=null;const c=core.controller({speak:(id,t,r,v)=>bridge.speak(id,t,r,v),stop:id=>bridge.stop(id)},t=>{status.textContent=t;},undefined,undefined,ok=>{const done=sessionDone;sessionDone=null;if(done)done(ok);});let available=false;
  function snapshot(){const question=learn.querySelector(".question");if(!question)return null;const opts=Array.from(learn.querySelectorAll(".answers .answer")).map(b=>({label:b.querySelector(".letter")?.textContent?.trim(),text:b.querySelector("span:nth-child(2)")?.textContent?.trim()}));const f=learn.querySelector(".feedback");const parts=f?Array.from(f.children).filter(e=>e.tagName==="STRONG"||e.tagName==="P").map(e=>e.textContent.trim()).filter(Boolean):[];return {key:question.textContent+"|"+opts.map(x=>x.label+":"+x.text).join("|"),question:question.textContent.trim(),options:opts,submitted:!!f,feedback:parts,hasMedia:!!learn.querySelector(".imgwrap img")};}
  function update(){const s=snapshot();read.disabled=!available||!s;feedback.disabled=!available||!s?.submitted;}
  window.AnreNaturalVoice={ui:{panel,settings:advanced,read,stop,status,voice},neuralStatus:t=>{status.textContent=t;},sessionPrompt:(text,done)=>{c.stop();if(!available){done(false);return false;}sessionDone=done;const ok=c.start([{semanticKind:"notice",spoken:text,pauseAfterMs:0}],Number(speed.value),voice.value);if(!ok&&sessionDone){sessionDone=null;done(false);}return ok;},sessionRead:(kind,done)=>{c.stop();if(!available){done(false);return false;}sessionDone=done;const ok=c.start(core.fluidPlan(snapshot(),kind),Number(speed.value),voice.value);if(!ok&&sessionDone){sessionDone=null;done(false);}return ok;},event:(id,kind)=>c.event(id,kind),cancel:()=>c.stop(),voices:names=>{const previous=voice.value;available=Array.isArray(names)&&names.length>0;while(voice.options.length>1)voice.remove(1);if(available)for(const name of names){const o=el("option",name);o.value=name;voice.appendChild(o);}if(available){const neural=names.find(n=>n.startsWith("Supertonic 3 RO"));const fast=names.find(n=>!n.startsWith("Supertonic 3 RO"));if(previous&&names.includes(previous))voice.value=previous;else if(!fast&&neural)voice.value=neural;else voice.value="";}status.textContent=available?"Voce pregătită":"Configurează vocea din Setări";update();}};
  importModel.onclick=()=>{window.AnreUnifiedVoice?.stop();c.stop();bridge.importNeural();};restoreModel.onclick=()=>{window.AnreUnifiedVoice?.stop();c.stop();bridge.restoreNeural();};
  read.onclick=()=>{window.AnreUnifiedVoice?.stop();c.start(core.fluidPlan(snapshot()),Number(speed.value),voice.value);};feedback.onclick=()=>{window.AnreUnifiedVoice?.stop();c.start(core.fluidPlan(snapshot(),"feedback"),Number(speed.value),voice.value);};stop.onclick=()=>{window.AnreUnifiedVoice?.stop();c.stop();};probe.onclick=()=>{c.stop();bridge.probe();};
  speed.onchange=voice.onchange=()=>{window.AnreUnifiedVoice?.stop();c.stop("Setări voce schimbate. Apasă Citește.");};
  const observer=new MutationObserver(()=>{c.stop("Întrebarea s-a schimbat.");update();});observer.observe(learn,{childList:true,subtree:true,characterData:true});
  document.addEventListener("visibilitychange",()=>{if(document.hidden)c.stop();});
  const tag=document.querySelector("#config .tag");if(tag&&tag.textContent.includes("fără voce"))tag.textContent="Offline · citire vocală opțională";
  update();bridge.probe();
};
if(typeof module==="object"&&module.exports){module.exports=makeCore();}else{installUi(makeCore());}
})();
