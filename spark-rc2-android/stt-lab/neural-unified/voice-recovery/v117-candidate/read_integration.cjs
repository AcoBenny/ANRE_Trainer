"use strict";
function createReadIntegration(gateFactory,port,clock){
 let context=null;
 function stop(reason){const x=context;if(!x)return;context=null;port.cancel(x.request);port.abort(reason);}
 function begin(read){
  if(context){stop("overlapping-read");return;}
  context={...read,gate:gateFactory(),profile:false,ended:false,quietRequested:false,finished:false,created:clock()};
  port.begin(read.request);
 }
 function apply(x,events){
  for(const f of events){
   if(context!==x)break;
   switch(f.kind){
    case "open-aec-monitor":port.open(x.request,f.id);break;
    case "release-monitor":port.release(x.request,f.id);break;
    case "stop-tts":quiet(x,true);break;
    case "listen-v116":finish(x);break;
    case "blocked":stop(f.reason);break;
   }
  }
 }
 function dispatch(x,event){apply(x,x.gate.dispatch({...event,id:x.gate.state().id,ms:clock()}));}
 function quiet(x,interrupt){
  if(context!==x||x.quietRequested)return;
  x.quietRequested=true;
  if(interrupt)port.stopReading();
  if(context===x)port.quiesce(x.request);
 }
 function finish(x){
  if(context!==x||x.finished)return;
  x.finished=true;context=null;port.finish(x.request);port.readDone(x);
 }
 function readEnded(request,ok){
  const x=context;if(!x||x.request!==request)return;
  x.ended=true;x.readOk=ok;
  if(x.profile===true){
   if(!ok&&!x.quietRequested){stop("unexpected-tts-stop");return;}
   quiet(x,false);
  }else if(x.profile==="unavailable")finish(x);
 }
 function nativeEvent(request,kind,data){
  const x=context;if(!x||x.request!==request)return;
  if(kind==="unavailable"&&x.profile===false){x.profile="unavailable";if(x.ended)finish(x);return;}
  if(kind==="profile"&&x.profile===false){
   if(x.ended){x.profile="unavailable";finish(x);return;}
   x.profile=true;
   const events=x.gate.dispatch({type:"start",ms:clock(),question:x.question,consent:true,foreground:true,permission:true,local:true,audioIdle:true,experimental:true,aecAvailable:true,route:data.route,tts:data.tts,profile:data.profile});
   if(!events.some(f=>f.kind==="open-aec-monitor")){x.profile="unavailable";return;}
   apply(x,events);return;
  }
  if(x.profile!==true||data?.id!==x.gate.state().id)return;
  if(kind==="ready")dispatch(x,{type:"monitor-ready",aecEnabled:true,aecControl:true,silenced:false});
  else if(kind==="frame")dispatch(x,{type:"frame",rms:data.rms,samples:data.samples,aecEnabled:true,aecControl:true,silenced:false});
  else if(kind==="failed")dispatch(x,{type:"monitor-error"});
  else if(kind==="released")dispatch(x,{type:"released"});
  else if(kind==="quiet")dispatch(x,{type:"tts-quiet"});
  else if(kind==="fatal")stop("native-audio-failure");
 }
 function tick(){const x=context;if(!x)return;if(x.profile===false&&clock()-x.created>1500){stop("admission-timeout");return;}if(x.profile===true)dispatch(x,{type:"tick"});}
 function cancel(){const x=context;context=null;if(x)port.cancel(x.request);}
 return {begin,readEnded,nativeEvent,tick,cancel};
}
function testIntegration(factory,gateFactory){
 const cases=[],test=(name,fn)=>{try{if(!fn())throw Error("assertion");cases.push({name,pass:true});}catch(e){cases.push({name,pass:false,error:String(e)});}};
 const profile={route:"speaker",tts:"neural",profile:{qualified:true,route:"speaker",tts:"neural",echoRms:250,noiseRms:100}};
 const setup=()=>{let time=0;const calls=[];let bridge;const port={};for(const k of ["begin","open","release","stopReading","quiesce","finish","readDone","cancel","abort"])port[k]=(...a)=>{calls.push([k,...a]);if(k==="stopReading")bridge.readEnded("read-1-1",false);};bridge=factory(gateFactory,port,()=>time);bridge.begin({request:"read-1-1",question:"q",epoch:1});const ev=(k,d={},ms=time)=>{time=ms;bridge.nativeEvent("read-1-1",k,d)};const ready=()=>{ev("profile",profile,10);ev("ready",{id:1},20)};const burst=()=>{for(let i=0;i<5;i++)ev("frame",{id:1,rms:1200,samples:320},340+i*20)};return {bridge,calls,ev,ready,burst,at:t=>{time=t;bridge.tick()},count:k=>calls.filter(x=>x[0]===k).length}};
 test("baseline fallback once",()=>{const x=setup();x.ev("unavailable");x.bridge.readEnded("read-1-1",true);x.bridge.readEnded("read-1-1",true);return x.count("readDone")===1&&x.count("open")===0});
 test("read ends before admission",()=>{const x=setup();x.bridge.readEnded("read-1-1",true);x.ev("profile",profile);return x.count("open")===0&&x.count("readDone")===1});
 test("no input before release and quiescence",()=>{const x=setup();x.ready();x.burst();x.ev("released",{id:1},500);return x.count("stopReading")===1&&x.count("quiesce")===1&&x.count("readDone")===0});
 test("release then quiet continues same question",()=>{const x=setup();x.ready();x.burst();x.ev("released",{id:1},500);x.ev("quiet",{id:1},520);return x.count("readDone")===1&&x.calls.find(c=>c[0]==="readDone")[1].question==="q"});
 test("quiet then release",()=>{const x=setup();x.ready();x.burst();x.ev("quiet",{id:1},500);x.ev("released",{id:1},520);return x.count("readDone")===1});
 test("normal completion releases monitor",()=>{const x=setup();x.ready();x.bridge.readEnded("read-1-1",true);x.ev("quiet",{id:1},500);return x.count("release")===1&&x.count("readDone")===0&&(x.ev("released",{id:1},520),x.count("readDone")===1)});
 test("failure during reading falls back after both acks",()=>{const x=setup();x.ready();x.ev("failed",{id:1},100);x.ev("released",{id:1},120);x.bridge.readEnded("read-1-1",true);x.ev("quiet",{id:1},500);return x.count("readDone")===1&&x.count("stopReading")===0});
 test("stop during handoff never listens",()=>{const x=setup();x.ready();x.burst();x.bridge.cancel();x.ev("released",{id:1},500);x.ev("quiet",{id:1},520);return x.count("readDone")===0&&x.count("cancel")===1});
 test("stale request ignored",()=>{const x=setup();x.ready();x.bridge.nativeEvent("read-0-0","quiet",{id:1});return x.count("release")===0});
 test("stale monitor id ignored",()=>{const x=setup();x.ready();x.burst();x.ev("quiet",{id:9},500);x.ev("released",{id:1},520);return x.count("readDone")===0});
 test("unexpected tts failure disarms experimental path",()=>{const x=setup();x.ready();x.bridge.readEnded("read-1-1",false);return x.count("abort")===1&&x.count("readDone")===0});
 test("native ack timeout holds",()=>{const x=setup();x.ready();x.burst();x.at(2000);return x.count("abort")===1&&x.count("readDone")===0});
 test("missing admission response holds",()=>{const x=setup();x.at(1600);return x.count("abort")===1});
 test("native fatal disarms",()=>{const x=setup();x.ready();x.ev("fatal",{id:1},100);return x.count("abort")===1});
 test("overlapping read aborts without second lease",()=>{const x=setup();x.ready();x.bridge.begin({request:"read-2-1",question:"q2",epoch:2});return x.count("abort")===1&&x.count("cancel")===1&&x.count("begin")===1});
 return cases;
}
module.exports={createReadIntegration,testIntegration};
if(typeof require==="function"&&require.main===module){const cases=testIntegration(createReadIntegration,require("./barge_gate.cjs").createBargeGate);console.log(JSON.stringify({total:cases.length,passed:cases.filter(c=>c.pass).length,cases},null,2));if(cases.some(c=>!c.pass))process.exitCode=1;}
