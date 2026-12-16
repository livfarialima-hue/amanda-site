import assert from "node:assert/strict";
import test from "node:test";
import { selectTimeoutPriceReply } from "./approved-price-timeout.mjs";
import { runOpenAIShadow } from "./openai-shadow.mjs";
import { planAutomation, enrichAutomationPlanFromConversation } from "./whatsapp-automation.mjs";
import { decideConversationAction } from "./conversation-action-controller.mjs";
import { buildSurgicalPriceSuggestedReply } from "./surgical-price-review.mjs";
import { sendControlledPatientReply } from "./outbound-reply-gate.mjs";
import { confirmNoHumanControl } from "./human-resume-queue.mjs";

const text = "Olá! Gostaria de uma faixa geral de valores para o lifting facial como ponto de partida.\nRef. G26LIFT-820414650683-lifting-facial-preco";
const input = {text,phone:"+5511900000000",routeStatus:"resolved",firstContactEvidence:true,messageType:"text",professional:"amanda",
  procedure:"lifting_facial",opportunityId:"synthetic-op",eventId:"synthetic-id",priorInteractionKnown:false,
  recentConversation:[],patientRelationship:{knownPatient:false,hasPendingHumanTask:false,state:"new_lead"}};
const body = buildSurgicalPriceSuggestedReply({procedure:input.procedure,directToPatient:true,currentText:text});
const plan = enrichAutomationPlanFromConversation(planAutomation({text,messageType:"text"}),[]);
const action = decideConversationAction({text,plan,messageType:"text",recentConversation:[],conversionExperienceEnabled:true});
const candidate = {model:"deterministic-approved-price",decision:{professional:"amanda",procedure:"lifting_facial",
  urgent:false,automaticAllowed:true,route:"standard_reply",replyCode:"LIFTING-PRICE-RANGE-01",suggestedReply:body}};
const initial = {status:"failed",errorCode:"timeout",timeoutStage:"initial",firstContactVerified:true};
const select = changes => selectTimeoutPriceReply({result:initial,input,plan,action,candidate,contextConfirmed:true,...changes});

const onlyFace = "Olá! Gostaria de uma referência de valores para lifting facial só do rosto.";
function priceCase(message, overrides = {}) {
  const current = {...input, text:message, patientProfileName:"Ana", ...overrides};
  const route = enrichAutomationPlanFromConversation(planAutomation({text:message,messageType:"text"}),[]);
  const currentAction = decideConversationAction({text:message,plan:route,messageType:"text",recentConversation:[],conversionExperienceEnabled:true});
  const copy = buildSurgicalPriceSuggestedReply({procedure:"lifting_facial",currentText:message,patientName:"Ana",directToPatient:true});
  return {input:current,plan:route,action:currentAction,candidate:{...candidate,decision:{...candidate.decision,suggestedReply:copy}}};
}
for (const message of [onlyFace, onlyFace + "\n\nRef. SITE-lifting-facial-preco",
  "Quanto custa o lifting facial?", "Qual é o valor do lifting facial?"]) {
  test("tempo excedido conserva o escopo e confere o texto sem nome: " + message, () => {
    const current = priceCase(message);
    const decision = select(current)?.decision;
    assert.equal(decision?.replyWording, "approved_exact");
    assert.equal(decision.suggestedReply,buildSurgicalPriceSuggestedReply({procedure:"lifting_facial",currentText:message,directToPatient:true}));
    assert.equal(decision.suggestedReply.includes("sem incluir o pescoço"), message.startsWith(onlyFace));
    assert.doesNotMatch(decision.suggestedReply,/Ana|Ref\.|horário|agendar/);
    assert.equal(select({...current,contextConfirmed:false}),null);
    assert.equal(select({...current,result:{...initial,firstContactVerified:false}}),null);
    assert.equal(select({...current,input:{...current.input,recentConversation:[{role:"assistant",text:"Olá!"}]}}),null);
    assert.equal(select({...current,candidate:{...current.candidate,decision:{...current.candidate.decision,suggestedReply:body}}}),null);
  });
}
test("a reserva não cobre texto adicional, variantes, veto da equipe nem nova pergunta", () => {
  const simple = priceCase(onlyFace);
  for (const suffix of [" E o pescoço?", " Qual o hospital?", " Vou pensar.", "\nQuero marcar.", "\nRef. SITE-lifting-facial-preco\nE a consulta?"]) {
    assert.equal(select({...simple,input:{...simple.input,text:onlyFace + suffix}}),null);
  }
  assert.equal(select(priceCase(onlyFace.replace("só", "apenas"))),null);
  assert.equal(select({...simple,action:{...simple.action,allowAutomaticReply:false}}),null);
  assert.equal(select({...simple,input:{...simple.input,patientRelationship:{...input.patientRelationship,hasPendingHumanTask:true}}}),null);
});
const durable = {status:"completed",historyMode:"full",professional:"amanda",opportunityId:input.opportunityId,
  turns:[],coverage:{returnedTurns:0,availableTurns:0,omittedTurns:0,excludedUnlinkedHumanTurns:0,excludedUnlinkedLedgerTurns:0}};
const deps = {env:{OPENAI_API_KEY:"synthetic",WHATSAPP_FULL_HISTORY_ENABLED:"true"},
  getDurableConversationContextImpl:async()=>durable,logImpl:()=>{}};

test("only a deadline during the initial request qualifies, with full verified history", async () => {
  let calls = 0;
  const fetchImpl = (_, {signal}) => new Promise((_,reject)=>{
    calls++;signal.addEventListener("abort",()=>reject(signal.reason),{once:true});
  });
  const [valid,partial] = await Promise.all([
    runOpenAIShadow(input,{...deps,fetchImpl}),
    runOpenAIShadow(input,{...deps,fetchImpl,getDurableConversationContextImpl:async()=>({...durable,coverage:{}})}),
  ]);
  assert.deepEqual(valid,initial);assert.equal(calls,2);
  assert.equal(select({result:valid}).decision.suggestedReply,body);
  assert.equal(select({result:partial}),null);
});
test("upstream abort, HTTP error and invalid JSON do not qualify",async()=>{
  for(const fetchImpl of [async()=>{throw new DOMException("upstream","AbortError");},
    async()=>new Response("",{status:503}),async()=>new Response("{")]){
    const result=await runOpenAIShadow(input,{...deps,fetchImpl});
    assert.equal(select({result}),null);
  }
});
for(const [label,changes] of Object.entries({
  photos:{input:{...input,text:"Quanto custa o lifting facial? Posso enviar fotos?"}},
  recovery:{input:{...input,text:"Quanto custa o lifting facial e qual a recuperação?"}},
  neck:{input:{...input,text:"E se fizer o pescoço junto?"}},
  individual:{input:{...input,text:"Quanto ficaria para mim?"}},
  audio:{input:{...input,messageType:"audio"}},route:{input:{...input,routeStatus:"unresolved"}},
  professional:{input:{...input,professional:"daniel"}},history:{input:{...input,priorInteractionKnown:true}},
  context:{contextConfirmed:false},source:{candidate:{...candidate,decision:{...candidate.decision,suggestedReply:body+"!"}}},
  private:{candidate:{...candidate,decision:{...candidate.decision,replyCode:"TEAM-ONLY"}}},
  review:{result:{...initial,timeoutStage:"revision"}},owner:{action:{...action,replyContract:{...action.replyContract,owner:"human_team"}}}
}))test("timeout price blocks "+label,()=>assert.equal(select(changes),null));

test("absence of human control requires a successful strong read",async()=>{
  for(const [value,expected] of [[null,true],[{},false],[{status:"human_active"},false]]){
    assert.equal(await confirmNoHumanControl(input.phone,{getStoreImpl:()=>({get:async(_,opts)=>{
      assert.equal(opts.consistency,"strong");return value;}})}),expected);
  }
  await assert.rejects(confirmNoHumanControl(input.phone,{getStoreImpl:()=>{throw Error("unavailable");}}));
});

test("deadline during the history read never starts a model request",async t=>{
  let now=Date.now(),calls=0;
  t.mock.method(Date,"now",()=>now);
  const result=await runOpenAIShadow(input,{...deps,getDurableConversationContextImpl:async()=>{
    now+=20_000;return durable;
  },fetchImpl:async()=>{calls++;throw Error("unexpected inference");}});
  assert.deepEqual(result,{status:"failed",errorCode:"timeout"});assert.equal(calls,0);
  assert.equal(select({result}),null);
});

test("a late successful payload cannot bypass missing or conflicting history",async t=>{
  let now=Date.now();
  t.mock.method(Date,"now",()=>now);
  const patient={eventId:input.eventId,role:"user",text:input.text,messageType:"text"};
  for(const [turns,overrides,eligible] of [
    [[patient],{},true],
    [[{...patient,eventId:"prior-event"}],{},false],
    [[{...patient,role:"assistant"}],{},false],
    [[patient],{excludedUnlinkedHumanTurns:1},false],
    [[patient],{omittedTurns:1},false],
    [[{...patient,textTruncated:true}],{},false],
  ]){
    const result=await runOpenAIShadow(input,{...deps,getDurableConversationContextImpl:async()=>({
      ...durable,turns,coverage:{...durable.coverage,availableTurns:turns.length,returnedTurns:turns.length,...overrides}
    }),fetchImpl:async()=>{now+=20_001;return Response.json({output_text:"late"});}});
    assert.equal(result.status,"failed");assert.equal(result.errorCode,"timeout");
    assert.equal(Boolean(select({result})),eligible);
  }
});
