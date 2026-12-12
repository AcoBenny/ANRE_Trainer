"use strict";
const fs=require("node:fs"),path=require("node:path"),http=require("node:http"),assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_CORE);
const root=path.resolve(__dirname,"../.."),app=path.resolve(root,".."),fluid=path.resolve(__dirname,"../voice-fluidity"),out=process.argv[2];
const read=p=>fs.readFileSync(p,"utf8"),local=n=>read(path.join(__dirname,n));
const html=read(path.join(app,"app/src/main/assets/index.html"));
const bundle=[["HFCore",path.join(fluid,"handsfree_session.cjs")],["STTPolicy",path.join(root,"stt_policy.cjs")],["UnifiedHelpers",path.join(root,"unified/unified_helpers.cjs")]].map(([n,p])=>"const "+n+"=(function(){const module={exports:{}};\n"+read(p)+"\nreturn module.exports;})();\n").join("");
const voice="(function(){'use strict';\n"+bundle+local("voice_host.js")+"\n})();";
const server=http.createServer((req,res)=>{if(req.url!=="/"){res.writeHead(404);res.end();return;}res.writeHead(200,{"content-type":"text/html; charset=utf-8","cache-control":"no-store"});res.end(html);});
let n=0;function check(v,label){assert.ok(v,label);n++;}
(async()=>{
 await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));let browser;
 try{
  fs.mkdirSync(out,{recursive:true});
  browser=await chromium.launch({executablePath:process.env.CHROME_BIN||"/usr/bin/google-chrome",headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
  const context=await browser.newContext({viewport:{width:393,height:851},deviceScaleFactor:1,isMobile:true,hasTouch:true});
  const page=await context.newPage(),errors=[];
  page.on("pageerror",e=>errors.push(String(e)));
  const url="http://127.0.0.1:"+server.address().port+"/";
  await page.route("**/*",route=>route.request().url().startsWith(url)?route.continue():route.abort());
  await page.addInitScript(()=>{
   window.testCalls=[];
   window.SparkAndroid={zenTheme:(...a)=>testCalls.push(["theme",...a]),configureVoice:()=>testCalls.push(["setup"]),voiceDiagnostic:()=>{},saveProgress:()=>{}};
   window.SparkVoice={probe:()=>{},speak:(...a)=>testCalls.push(["speak",...a]),stop:()=>{},importNeural:()=>{},restoreNeural:()=>{}};
   window.SparkUnified={arm:(...a)=>testCalls.push(["arm",...a]),stop:()=>testCalls.push(["stop"]),cancelAttempt:()=>{},watchReading:id=>testCalls.push(["watch",id]),listen:id=>testCalls.push(["listen",id]),importParakeet:()=>{},restoreParakeet:()=>{}};
  });
  async function load(){
   await page.goto(url);await page.addScriptTag({content:read(path.join(fluid,"natural_voice.js"))});await page.addScriptTag({content:voice});
   await page.addStyleTag({content:local("zen.css")});await page.addScriptTag({content:local("zen.js")});
   await page.waitForFunction(()=>!!window.SparkZen);
   await page.evaluate(()=>window.AnreNaturalVoice.voices(["Mock RO offline"]));
  }
  async function nav(name){await page.locator("#zen-nav").getByRole("button",{name,exact:true}).click();}
  async function visible(selector){return page.locator(selector).isVisible();}
  async function noOverflow(){return page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1);}
  async function shot(name){await page.screenshot({path:path.join(out,name+".png"),fullPage:true,animations:"disabled"});}
  const colors=["sapphire","emerald","ruby","amber"];
  await load();
  check(await visible("#sapphire-mic"),"header mic");check(await visible("#category"),"visible subject");check(await visible("#mode"),"visible activity");check(!(await visible("#sapphire-resume")),"no phantom resume");
  await page.locator("#sapphire-grades button").filter({hasText:/^G2$/}).click();
  check(await visible("#sapphire-g2"),"G2 specialization");
  await page.locator("#sapphire-g2").selectOption("IIA");check(await page.locator("#grade").inputValue()==="IIA","G2 A selection");
  await page.locator("#sapphire-grades button").filter({hasText:/^G1$/}).click();check(await page.locator("#grade").inputValue()==="I","G1 selection");
  check(await page.locator("#sapphire-grades button[aria-pressed=true]").count()===1,"one selected grade");
  check(await page.evaluate(()=>{const selected=document.querySelector("#sapphire-grades button[aria-pressed=true]"),other=document.querySelector("#sapphire-grades button[aria-pressed=false]");return getComputedStyle(selected).backgroundColor!==getComputedStyle(other).backgroundColor;}),"selected grade visibly distinguished");
  check(await page.evaluate(()=>["#sapphire-grades","#sapphire-shortcuts"].every(id=>getComputedStyle(document.querySelector(id)).display==="grid")),"grade and shortcut grids");
  for(const color of colors){
   for(const dark of [true,false]){
    await nav("Setări");await page.locator('#sapphire-themes [data-swatch="'+color+'"]').click();
    await page.locator("#sapphire-mode button").nth(dark?0:1).click();
    check(await page.evaluate(()=>document.documentElement.dataset.glass)===color,"family selected");
    check(await page.evaluate(()=>document.documentElement.dataset.theme)===(dark?"dark":"light"),"mode selected");
    const ratios=await page.evaluate(()=>{
     const style=getComputedStyle(document.documentElement);
     const val=n=>style.getPropertyValue(n).trim();
     const lum=c=>{let hex=c.replace("#","");if(/^[0-9a-f]{3}$/i.test(hex))hex=hex.split("").map(x=>x+x).join("");if(!/^[0-9a-f]{6}$/i.test(hex))throw Error("Unexpected CSS color "+c);const a=hex.match(/../g).map(x=>parseInt(x,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return a[0]*.2126+a[1]*.7152+a[2]*.0722};
     const ratio=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
     return [ratio(val("--ink"),val("--bg")),ratio(val("--muted"),val("--surface")),ratio(val("--primary-ink"),val("--accent"))];
    });
    check(ratios.every(x=>Number.isFinite(x)&&x>=4.5),"sample contrast "+color+" "+ratios);
    check(await noOverflow(),"settings overflow");
    await shot(color+"-"+(dark?"dark":"light")+"-settings");
    await nav("Acasă");check(await noOverflow(),"home overflow");check(await visible("#category"),"subjects visible in theme");
    check(await page.evaluate(()=>{const rows=Array.from(document.querySelectorAll("#sapphire-shortcuts button")).map(b=>b.getBoundingClientRect());return rows.length===3&&rows.every(r=>Math.abs(r.top-rows[0].top)<1&&r.width>0);}),"three shortcuts aligned "+color+" "+dark);
    await shot(color+"-"+(dark?"dark":"light")+"-home");
   }
  }
  await nav("Setări");await page.locator('[data-swatch="sapphire"]').click();await page.locator("#sapphire-mode button").first().click();
  await page.getByRole("button",{name:"Configurează vocea",exact:true}).click();
  check(await page.evaluate(()=>testCalls.some(x=>x[0]==="setup")),"setup bridge");
  await nav("Acasă");
  for(const width of [320,360,393,480]){await page.setViewportSize({width,height:851});check(await noOverflow(),"width "+width);const box=await page.locator("#sapphire-mic").boundingBox();check(!!box&&box.width>=44&&box.x+box.width<=width,"mic touch target "+width);}
  await page.setViewportSize({width:393,height:851});
  await page.locator("#mode").selectOption("quick");await page.locator("#start").click();await page.waitForSelector("#learn .question",{state:"visible"});
  const question=await page.evaluate(()=>JSON.stringify(s.current));
  await page.locator("#sapphire-mic").click();
  check(await page.evaluate(()=>testCalls.filter(x=>x[0]==="arm").length)===1,"mic explicit arm");
  await page.evaluate(()=>window.AnreUnifiedVoice.nativeEvent("armed","","parakeet"));
  check(await page.locator("#sapphire-mic").getAttribute("aria-pressed")==="true","mic armed state");
  await page.locator("#sapphire-mic").click();check(await page.locator("#sapphire-mic").getAttribute("aria-pressed")==="false","mic STOP");
  check(await page.evaluate(()=>JSON.stringify(s.current))===question,"voice does not mutate question");
  await shot("sapphire-study");
  await page.locator("#sapphire-pause").click();check(await visible("#sapphire-resume"),"pause resume");
  await load();check(await visible("#sapphire-resume"),"reload resume");check(await page.evaluate(()=>JSON.stringify(s.current))===question,"reloaded exact question/order");
  await page.locator("#sapphire-resume").click();await page.locator("#learn .answer").first().click();
  const after=await page.evaluate(()=>JSON.stringify({current:s.current,feedback:s.feedback,seq:s.seq}));
  await page.locator("#sapphire-pause").click();await load();await page.locator("#sapphire-resume").click();
  check(await page.evaluate(()=>JSON.stringify({current:s.current,feedback:s.feedback,seq:s.seq}))===after,"feedback and score survive reload");
  await page.locator("#continue").click();check(await page.evaluate(()=>s.seq)===JSON.parse(after).seq,"no duplicate scoring");
  check(errors.length===0,"browser errors "+errors.join(";"));
  fs.writeFileSync(path.join(out,"browser-receipt.json"),JSON.stringify({checks:n,verdict:"PASS",scope:"Chromium rendered exact source, mocked Android bridges; not native device",families:colors,viewports:[320,360,393,480],screenshots:17},null,2));
  console.log("SAPPHIRE_BROWSER="+n+"/"+n+" PASS; 8 themes, exact original bank, localStorage reload, mocked hands-free bridge");
 }finally{if(browser)await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
