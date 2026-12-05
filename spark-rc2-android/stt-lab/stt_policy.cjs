"use strict";
function chooseStt({offline=true,cloudConsent=false,onDeviceQualified=false,localQualified=false,systemQualified=false,preferred="auto"}={}){
  const valid=["auto","android-local","local-model","android-service","keyboard-dictation","manual"];
  if(!valid.includes(preferred))return "manual";
  const allowed={
    "android-local":onDeviceQualified===true,
    "local-model":localQualified===true,
    "android-service":offline===false&&cloudConsent===true&&systemQualified===true,
    "keyboard-dictation":offline===false&&cloudConsent===true,
    "manual":true
  };
  if(preferred!=="auto")return allowed[preferred]===true?preferred:"manual";
  for(const name of ["android-local","local-model","android-service"])if(allowed[name])return name;
  return "manual";
}
function interpretFinal({text,requestId,currentRequestId,questionId,currentQuestionId,final=false}={}){
  if(!final||typeof requestId!=="string"||!requestId||requestId!==currentRequestId||typeof questionId!=="string"||!questionId||questionId!==currentQuestionId)return {kind:"ignore"};
  if(typeof text!=="string"||text.length>500||/[\u0400-\u052f]/u.test(text))return {kind:"review",reason:"language-or-input"};
  const s=text.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim().replace(/[.!?]+$/,"").trim().replace(/\s+/g," ");
  const a=s.match(/^(?:(?:raspunsul|varianta|raspuns) )?([abc])$/);
  if(a)return {kind:"answer-preview",value:a[1].toUpperCase()};
  const commands={"urmatoarea intrebare":"next","repeta":"repeat","repeta intrebarea":"repeat","opreste hands-free":"stop","opreste hands free":"stop","opreste":"stop","continua automat":"resume"};
  if(Object.prototype.hasOwnProperty.call(commands,s))return {kind:"command-preview",value:commands[s]};
  return {kind:"review",reason:"ambiguous",text:text.slice(0,500)};
}
module.exports={chooseStt,interpretFinal};
