import test from "node:test";
import assert from "node:assert/strict";
import {shadowWriter,writerGuardChange,writerGuardsAllow} from "./bruna-writer.mjs";
test("only spaces and line breaks pass the decision guards",()=>{
  const before={route:"standard_reply",automaticAllowed:true,suggestedReply:"Sem\n indicação."};
  const allow=(changes,extra=[])=>{
    const after={...before,...changes};
    return writerGuardsAllow(before.suggestedReply,before,after,[{change:writerGuardChange(before,after)},...extra]);
  };
  assert.equal(allow({suggestedReply:"Sem indicação."}),true);
  for(const changes of [{suggestedReply:"Com indicação."},{suggestedReply:"Sem\tindicação."},
    {suggestedReply:"Sem indicação.",route:"human_review"},{suggestedReply:"Sem indicação.",automaticAllowed:false}])
    assert.equal(allow(changes),false);
  assert.equal(allow({suggestedReply:"Sem indicação."},[{change:"content"}]),false);
});
test("guard classification preserves words, amounts, accents and punctuation",()=>{
  const classify=(a,b)=>writerGuardChange({suggestedReply:a},{suggestedReply:b});
  assert.equal(classify(" Olá!\n\n Tudo bem? ","Olá! Tudo bem?"),"formatting_only");
  for(const [a,b] of [["Tem indicação?","Tem indicação."],["Não pode","Pode"],["R$ 50","R$ 500"],["a gente","agente"]])
    assert.equal(classify(a,b),"content");
  assert.equal(classify("Olá","Olá"),"decision_only");
});
import manifest from "./bruna-policy/manifest.json" with {type:"json"};

const context = {
  stage:"shadow",decision:{professional:"amanda",route:"standard_reply",automaticAllowed:true,confidence:"high",replyWording:"contextual"},
  turn:{replyContract:{owner:"bruna",allowedResponseKind:"direct_answer",risk:"green"},currentMessage:"Como funciona?",recentConversation:[]},
  facts:[{id:"procedure:teste",answer:"Resposta de teste"}],plan:{selectedFactIds:["procedure:teste"],answerPlan:["Responder a dúvida"]},
  reference:"Resposta de teste",startedAt:0,now:()=>12000,validate:()=>({allowed:true}),
  fetchImpl:async()=>Response.json({status:"completed",output_text:"Resposta de teste"})
};
test("off, insufficient time, missing facts and exact copies skip the provider",async()=>{
  assert.equal(manifest.writerStage,"off");
  let calls=0;
  for(const [overrides,status] of [
    [{stage:manifest.writerStage},"off"],[{now:()=>12001},"insufficient_time"],
    [{plan:{...context.plan,selectedFactIds:["team:unknown"]}},"missing_facts"],
    ...["KB:KB-ADMIN-PARTICULAR","MARKETING-PREFILL-OPENING-01"].map(replyCode=>[{decision:{...context.decision,replyCode}},"exact_copy"]),
    [{decision:{...context.decision,replyWording:"approved_exact"}},"exact_copy"]
  ]) assert.equal((await shadowWriter({...context,...overrides,fetchImpl:async()=>{calls++;throw Error()}})).status,status);
  assert.equal(calls,0);
});
test("8000ms remaining permits one attempt; a response at 6000ms is too late",async()=>{
  assert.equal((await shadowWriter(context)).status,"passed");
  let clock=12000;
  const result=await shadowWriter({...context,now:()=>clock,fetchImpl:async()=>{clock+=6000;return context.fetchImpl()}});
  assert.equal(result.status,"timeout");
});
test("protected financial copy and outbound guard can independently veto the draft",async()=>{
  const protectedText="Referência aprovada de R$ 500.";
  assert.equal((await shadowWriter({...context,reference:protectedText,turn:{...context.turn,policyHints:{deterministicReplyPreview:protectedText}}})).status,"blocked");
  const blocked = await shadowWriter({...context,validate:()=>({allowed:false,rule:"style:too_many_questions_for_context"})});
  assert.equal(blocked.status,"blocked");
  assert.equal(blocked.blockedRule,"style:too_many_questions_for_context");
});

test("writer aborts a stalled provider after six seconds without a second request",async()=>{
  let calls=0;
  const start=Date.now();
  const result=await shadowWriter({...context,startedAt:start,now:Date.now,
    fetchImpl:(_url,{signal})=>new Promise((_,reject)=>{
      calls++;
      signal.addEventListener("abort",()=>reject(new Error("timeout")),{once:true});
    })});
  assert.equal(result.status,"timeout");
  assert.equal(calls,1);
  assert.ok(Date.now()-start >= 5900);
});
