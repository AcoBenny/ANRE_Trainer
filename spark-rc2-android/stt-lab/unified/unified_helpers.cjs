"use strict";
function normalizeVoice(x){return typeof x==="string"&&x.length<=500&&!/[\u0400-\u052f]/u.test(x)?x.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim().replace(/[.!?]+$/,"").trim().replace(/\s+/g," "):"";}
function confirmationValue(values,expected){
  if(!Array.isArray(values)||!values.length||values.length>5||!["A","B","C"].includes(expected))return null;
  const parsed=values.map(x=>{const t=normalizeVoice(x),m=t.match(/^confirm(?: varianta)? ([abc])$/);return m?m[1].toUpperCase():null;});
  return parsed[0]===expected&&parsed.every(v=>v===expected)?expected:null;
}
function consensus(values,interpret,match){
  if(!Array.isArray(values)||!values.length||values.length>5)return {kind:"review"};
  const results=values.map(text=>interpret({...match,text,final:true}));
  const first=results[0];
  return ["answer-preview","command-preview"].includes(first.kind)&&results.every(x=>x.kind===first.kind&&x.value===first.value)?first:{kind:"review"};
}
function displayedAnswer(items,letter,order){
  if(!Array.isArray(items)||items.length!==3||!Array.isArray(order)||order.length!==3||order.slice().sort().join("")!=="ABC"||!["A","B","C"].includes(letter))return -1;
  if(!items.every((b,i)=>b.label==="ABC"[i]&&b.answer===order[i]&&b.disabled===false))return -1;
  return "ABC".indexOf(letter);
}
module.exports={normalizeVoice,confirmationValue,consensus,displayedAnswer};
