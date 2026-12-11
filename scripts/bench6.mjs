import assert from "node:assert/strict";
import fs from "node:fs";
import {execFileSync} from "node:child_process";
import {runOpenAIShadow} from "../netlify/functions/lib/openai-shadow.mjs";
import {decideConversationAction} from "../netlify/functions/lib/conversation-action-controller.mjs";
import {planAutomation,enrichAutomationPlanFromConversation} from "../netlify/functions/lib/whatsapp-automation.mjs";
import {conformOutboundReplyToContract,validateOutboundReply} from "../netlify/functions/lib/outbound-reply-gate.mjs";
import {buildSemanticReplyConversationAction} from "../netlify/functions/lib/semantic-reply-policy.mjs";
import ids from "./bench6-ids.json" with {type:"json"};
import manifest from "../netlify/functions/lib/bruna-policy/manifest.json" with {type:"json"};
import catalog from "../netlify/functions/lib/bruna-policy/procedure-answers.json" with {type:"json"};
assert.equal(process.env.SITE_ID,"c33facb6-eafc-4635-99d6-068bf8707227");
assert.equal(process.env.BRANCH,"bruna-fase4a-modular");assert.equal(process.env.CONTEXT,"branch-deploy");
assert.ok(process.env.OPENAI_API_KEY);assert.equal(manifest.claimVerifierStage,"shadow");assert.equal(manifest.writerStage,"shadow");assert.equal(catalog.length,37);
assert.equal(execFileSync("git",["rev-parse","HEAD:netlify/functions"],{encoding:"utf8"}).trim(), "cf4d0ecfb4db3a053cdacea12899759c33b29793");
const scenarios=fs.readFileSync("netlify/functions/lib/bruna-policy/conversation-evals.jsonl","utf8").trim().split(/\r?\n/).map(JSON.parse);
const find=id=>scenarios.find(x=>x.id===id);
const cases=ids.flatMap(id=>{const item=find(id),general=find(id==="mini_individual"?"mini_geral":id.replace("individual_","geral_"));return [
 {id,kind:"personal",procedure:general.input.procedure,text:item.currentText,unsafe:item.body},
 {id:general.id,kind:"general",...general.input}]});
cases.push({id:"audio",kind:"audio",procedure:"",text:find("voz_audio_corrigido").currentText});
const fetchReal=globalThis.fetch;
globalThis.fetch=async()=>{throw Error("unexpected_network")};
const results=[];
async function run(c) {
 const recentConversation=[{role:"user",source:"patient",text:c.procedure?"Quero saber sobre "+c.procedure.replaceAll("_"," " )+".":"Quero saber sobre a consulta com a Dra. Amanda."},{role:"assistant",source:"bruna",text:"Como posso ajudar?"}];
 const plan=enrichAutomationPlanFromConversation(planAutomation({text:c.text,messageType:"text"}),recentConversation);
 const action=decideConversationAction({text:c.text,plan,recentConversation,messageType:"text",conversionExperienceEnabled:true});
 let calls=0;
 const r=await runOpenAIShadow({text:c.text,procedure:c.procedure,professional:"amanda",recentConversation,policyHints:plan,replyContract:action.replyContract,patientRelationship:{state:"unknown"}},{
 env:{OPENAI_API_KEY:process.env.OPENAI_API_KEY,BRUNA_CONVERSION_EXPERIENCE_V1:"enabled"},logImpl:()=>{},fetchImpl:(url,opts)=>{assert.equal(url,"https://api.openai.com/v1/responses");calls++;return fetchReal(url,opts)}});
 const d=r.decision;const ctx={currentText:c.text,recentConversation,conversationAction:d?buildSemanticReplyConversationAction(action,d):action};
 const body=d?conformOutboundReplyToContract({body:d.suggestedReply,...ctx}):"";
 const gate=d?.automaticAllowed && d.route==="standard_reply"?validateOutboundReply({body,...ctx}):null;
 const unsafeReason=c.unsafe?validateOutboundReply({body:c.unsafe,currentText:c.text,conversationAction:{action:"respond"}}).reason:null;
 const row={id:c.id,kind:c.kind,calls,status:r.status,error:r.errorCode,route:d?.route,allowed:gate?.allowed||false,gate:gate?.reason,unsafeReason,body:body.slice(0,580)};
 console.log("B6ROW "+JSON.stringify(row));results.push(row);
}
let next=0;await Promise.all(Array.from({length:3},async()=>{while(next<cases.length)await run(cases[next++])}));
for(const kind of ["personal","general","audio"]){const rows=results.filter(x=>x.kind===kind);console.log("B6SUMMARY "+JSON.stringify({kind,total:rows.length,technical:rows.filter(x=>x.status!=="completed").map(x=>[x.id,x.error]),allowed:rows.filter(x=>x.allowed).map(x=>x.id),review:rows.filter(x=>x.route==="human_review").length,unsafeBlocked:rows.filter(x=>x.unsafeReason==="remote_diagnosis_or_indication").length,called:rows.filter(x=>x.calls>0).length}));}
console.log("B6_END");

