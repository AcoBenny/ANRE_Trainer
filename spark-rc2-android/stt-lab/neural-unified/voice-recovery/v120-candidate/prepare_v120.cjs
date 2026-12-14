"use strict";
// Apply ONLY after the v118 + library + v119 overlays in a disposable checkout.
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const {transformUi}=require("./instant_ui.cjs"),{transformNative,transformBuild}=require("./instant_native.cjs");
const root="spark-rc2-android/stt-lab/",lab=root+"neural-unified/",rec=lab+"voice-recovery/";
const checkout=process.argv[2];if(!checkout)throw Error("supply disposable checkout after v119 generators");
const read=p=>fs.readFileSync(path.join(checkout,p),"utf8"),write=(p,s)=>fs.writeFileSync(path.join(checkout,p),s);
const sha=s=>crypto.createHash("sha256").update(s).digest("hex");
const blob=s=>crypto.createHash("sha1").update("blob "+Buffer.byteLength(s)+"\0").update(s).digest("hex");
const pins={
 [rec+"v118-candidate/prepare_v118.cjs"]:"e6751f14f0390c0500fe1ceb0d0b9078c13a4dc0",
 [rec+"v118-candidate/prepare_build_v118.cjs"]:"e93740d64d880c44907abf36534fe4653aacfca4",
 [rec+"v118-candidate/prepare_library.cjs"]:"45be582b8f5d254b988ae7d665f0dcc636450699",
 [rec+"v119-candidate/prepare_v119.cjs"]:"5bd9ca2fc60fab0e6e428d0c807e015bce654048",
 [rec+"v120-candidate/instant_ui.cjs"]:"beab32c6178cfd1d3e8e8be85f85394ecbd3e1c4",
 [rec+"v120-candidate/instant_native.cjs"]:"4276867eac28a7053109e49a52803d4444ada6a4",
 [rec+"v120-candidate/VoicePcmCache.java"]:"ac24e69c193f5334838a78d111e9290f879ee0aa",
 [rec+"v120-candidate/VoicePcmCacheTest.java"]:"e3c5fa6e3d118f8ec657fd731fb03a9e9952b7aa",
 [rec+"NeuralPlaybackWorker.kt"]:"ce6ed43155ffcf56ced38f5b390397885b7fab65",
 [lab+"smart-setup/NeuralEntry.kt"]:"07937b615ec5f1889910f2c36fb775a8ce17d4e4",
 "spark-rc2-android/neural-lab/SupertonicProbe.kt":"1a1ae7af2128f65f104cb8261ec0725d66d36348"
};
for(const [p,h] of Object.entries(pins))if(blob(read(p))!==h)throw Error("Frozen source mismatch: "+p);
const b=read(rec+"build_v119.sh");if(sha(b)!=="7b7a528a9a112619e9caee7b740a62d5ecdd8fcb5dc7be980be6876cd1f16844")throw Error("v119 build recipe mismatch");
const f={};for(const p of [rec+"NaturalVoice.java",rec+"UnifiedSpeech.java",rec+"ParakeetCapture.java",rec+"NeuralPlaybackWorker.kt",lab+"smart-setup/NeuralEntry.kt"])f[p]=read(p);
const n=transformNative(f);
const names=["natural_voice.js","voice_host.js","zen.js","zen.css"];
const ui=transformUi(...names.map(p=>read(rec+p)));
const bundle="(function(){\n'use strict';\n"+[["HFCore",rec+"handsfree_session.cjs"],["STTPolicy",root+"stt_policy.cjs"],["UnifiedHelpers",root+"unified/unified_helpers.cjs"]].map(([name,p])=>"const "+name+"=(function(){const module={exports:{}};\n"+read(p)+"\nreturn module.exports;})();\n").join("")+ui.host+"\n})();\n";
const hashes={
 natural:"4a5993986ab3fb2f06d23fd2cae0182a018e220e8e3422f1286cd83dd9191486",
 bundle:"d196af24cbc9f1254716598ce359649749bd589c28205e0d7b1b4b8a5af4b4ef",
 zen:"63e7154c4352b66bddd0249cc64e02a3aa92acb4be8cdf5e9326376529da7c56",
 css:"1507b06a6b19bc97e41b18a266619c027bdf965e979ac8a9712af572001b84fe",
 index:"51dd79331226b4785c1337b038d3d30a869b03e1dc73b51dd2c88242e3051e4f"
};
for(const [k,v] of Object.entries({natural:ui.natural,bundle,zen:ui.zen,css:ui.css,index:read("spark-rc2-android/app/src/main/assets/index.html")}))if(sha(v)!==hashes[k])throw Error("Browser-tested bytes mismatch "+k);
const build=transformBuild(b);
if((build.match(/:app:assembleDebug/g)||[]).length!==1)throw Error("Expected single assembly");
for(const [p,s] of Object.entries(n))write(p,s);
for(const [k,i] of [["natural",0],["host",1],["zen",2],["css",3]])write(rec+names[i],ui[k]);
write(rec+"build_v120.sh",build);
console.log("V120_OVERLAY=GENERATED; EXACT_BROWSER_ASSETS=PASS; NATIVE_COMPILE_NOT_RUN");
