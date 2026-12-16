import { readBrunaUserInput } from "../../../scripts/bruna-test-input.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import {planAutomation,enrichAutomationPlanFromConversation} from "./whatsapp-automation.mjs";
import {decideConversationAction} from "./conversation-action-controller.mjs";
import {buildSemanticReplyConversationAction,selectConfirmedReplyText} from "./semantic-reply-policy.mjs";
import {paymentCandidate,PAYMENT_COPY} from "./consultation-payment.mjs";
import {validateOutboundReply} from "./outbound-reply-gate.mjs";
import {turnEntityFailure} from "./turn-entity-source.mjs";
import {isConsultationCostInquiry} from "./patient-turn-context.mjs";
const history=[{role:"assistant",source:"bruna",text:"A consulta presencial com a Dra. Amanda custa R$ 500. O pagamento pode ser feito por Pix, débito ou parcelamento, com emissão de nota fiscal."}];
const question="O valor da consulta parcelada e no Pix é o mesmo?";
function scenario(text=question,recentConversation=history,extra={}) {
  const input={text,recentConversation,messageType:"text"};
  const plan=enrichAutomationPlanFromConversation(planAutomation(input),recentConversation);
  const candidate=paymentCandidate({plan,...input,...extra});
  if(!candidate)return null;
  const action=decideConversationAction({...input,plan,conversionExperienceEnabled:true});
  const conversationAction=buildSemanticReplyConversationAction(action,candidate.decision,{deterministicReplyConfirmed:true});
  return {currentText:text,recentConversation,conversationAction,body:PAYMENT_COPY,
    professional:"amanda",procedure:"",selectedCopy:candidate.decision};
}
for (const text of [question,"Em quantas vezes posso parcelar a consulta presencial?",
    "Posso parcelar a consulta presencial?","Parcelam a consulta?","A consulta presencial com a Dra. Amanda pode ser parcelada?"]) {
  test("exact payment source for "+text,()=>{
    const args=scenario(text,text.includes("Amanda")?[]:history);
    assert.ok(args);
    const gate=validateOutboundReply(args);
    assert.equal(gate.allowed,true,gate.reason);
    assert.equal(turnEntityFailure(args),"");
    const preview={decision:args.selectedCopy,status:"completed"};
    assert.equal(selectConfirmedReplyText({...preview,decision:{...preview.decision,replyWording:"contextual",suggestedReply:"3x sem juros"}},preview),PAYMENT_COPY);
  });
}
test("no permission from generic or unrelated context",()=>{
  for(const text of ["E a cirurgia, tem o mesmo valor no Pix e no cartão?", "A teleconsulta pode ser parcelada?",
    "Posso parcelar a consulta do Dr. Daniel?", "A consulta presencial com a Dra. Amanda pode ser parcelada? E tem desconto?",
    "Parcelam a consulta? Quero marcar.", "Posso parcelar a consulta em 4x?", "Tem desconto no Pix?"])assert.equal(scenario(text),null);
  assert.equal(scenario(question,[]),null);
  for(const text of ["Agora quero online","E o Daniel?","E a cirurgia?"])assert.equal(scenario(question,[...history,{role:"user",text}]),null);
  assert.equal(scenario(question,history,{blocked:true}),null);
  assert.equal(scenario(question,history,{relationship:{hasPendingHumanTask:true}}),null);
});
test("deny altered, unconfirmed and cross-context copies",()=>{
  const a=scenario();
  for(const patch of [{body:PAYMENT_COPY.replace("250","240")},{body:PAYMENT_COPY+" Desconto de 10%."},
    {body:PAYMENT_COPY.replace("2x","3x")},{selectedCopy:null},{professional:"daniel"},{procedure:"lifting_facial"},
    {currentText:"E a cirurgia?"},{patientRelationship:{hasPendingHumanTask:true}},
    {conversationAction:{...a.conversationAction,semanticReplyAuthorized:false}}]){
    assert.equal(validateOutboundReply({...a,...patch}).allowed,false);
  }
});
test("distinguish stage of pricing from consultation cost",()=>{
  assert.equal(isConsultationCostInquiry("Só passando na consulta para saber a média de valor?"),false);
  assert.equal(isConsultationCostInquiry("Quero uma referência de valores antes de agendar a consulta."),false);
  assert.equal(isConsultationCostInquiry("Qual o valor da consulta e quanto custa a cirurgia?"),true);
  assert.equal(isConsultationCostInquiry("Quanto custa fazer uma consulta?"),true);
});

import { createHmac } from "node:crypto";
import { handleYCloudWebhook } from "../ycloud-webhook.mjs";
const WEBHOOK_SECRET = "price-holding-webhook-secret";
const SHEETS_URL = "https://sheets.example.test/webhook";
const YCLOUD_URL =
  "https://api.ycloud.com/v2/whatsapp/messages";
function requestFor(payload) {
  const rawBody = JSON.stringify(payload);
  const timestamp = "1721908800";
  const signature = createHmac("sha256", WEBHOOK_SECRET)
    .update(`${timestamp}.${rawBody}`)
    .digest("hex");

  return new Request("http://localhost/api/ycloud/webhook", {
    method: "POST",
    headers: {
      "YCloud-Signature": `t=${timestamp},s=${signature}`,
    },
    body: rawBody,
  });
}
for (const mode of ["approved","veto","human"]) test("payment webhook "+mode, async t=>{
  const settings={YCLOUD_WEBHOOK_SECRET:WEBHOOK_SECRET,YCLOUD_API_KEY:'synthetic',GOOGLE_SHEETS_WEBHOOK_URL:SHEETS_URL,
    GOOGLE_SHEETS_WEBHOOK_SECRET:'synthetic',WHATSAPP_AUTOMATION_MODE:'active',WHATSAPP_INBOUND_BACKGROUND_ENABLED:'true',
    WHATSAPP_HUMAN_REPLY_GUARD_MS:'0',WHATSAPP_REPLY_DEBOUNCE_DETERMINISTIC_MS:'0',WHATSAPP_REPLY_DEBOUNCE_AI_MS:'0',
    OPENAI_API_KEY:'synthetic',WHATSAPP_ALERT_NUMBER:'+5511900000002',YCLOUD_ALERT_TEMPLATE_NAME:'synthetic_review',YCLOUD_ALERT_TEMPLATE_LANGUAGE:'pt_BR'};
  const previous=Object.fromEntries(Object.keys(settings).map(k=>[k,process.env[k]]));Object.assign(process.env,settings);
  t.after(()=>{for(const[k,v]of Object.entries(previous)){if(v===undefined)delete process.env[k];else process.env[k]=v;}});
  t.mock.method(console,'log',()=>{});
  const sent=[], previews=[];
  const turns=[{...history[0],at:"2026-12-10T14:01:00Z",eventId:"prior-payment-"+mode}];
  t.mock.method(globalThis,"fetch",async(url,opts)=>{
    const data=JSON.parse(opts.body);
    if (url === SHEETS_URL && data.action === "get_patient_relationship")
      return Response.json({ ok: true, relationship: { contactPreferenceChecked: true, neverBotReply: false } });
    if(url===SHEETS_URL)return Response.json({ok:true,turns,updated:true,routed:true,routeStatus:"resolved",sent:true,
      professional:"amanda",opportunityId:"synthetic-payment-"+mode,humanTakeoverToday:mode==="human",patientRelationship:{found:false}});
    if(url==="https://api.openai.com/v1/responses"){
      const input=readBrunaUserInput(data.input), review=mode!=="approved";
      previews.push(input.policyHints?.deterministicReplyPreview);
      return Response.json({model:"synthetic",output_text:JSON.stringify({route:review?"human_review":"standard_reply",
        confidence:"high",automaticAllowed:!review,urgent:false,professional:"amanda",procedure:"",
        replyCode:review?"":input.policyHints.deterministicReplyCode,suggestedReply:review?"":PAYMENT_COPY,
        reviewReason:review?"payment_review":"",conversationState:{activeTopic:"pagamento da consulta",patientAct:"question",
          refersToEventId:"",lastClinicQuestion:"",lastClinicOffer:"",unresolvedQuestions:["pagamento"],factsAlreadyProvided:[],
          owner:review?"human_team":"bruna",nextExpectedAction:"conferir pagamento",ambiguity:"",contextConfidence:"high"}})});
    }
    assert.equal(url,YCLOUD_URL);
    if(data.to==="+5511900000000")sent.push(data.text.body);
    return Response.json({status:"accepted"});
  });
  const response=await handleYCloudWebhook(requestFor({id:"payment-"+mode,type:"whatsapp.inbound_message.received",
    createTime:"2026-12-10T14:02:00Z",whatsappInboundMessage:{id:"payment-message-"+mode,from:"+5511900000000",
    to:"+5511900000001",sendTime:"2026-12-10T14:02:00Z",type:"text",text:{body:question}}}),
    {livInboundBackground:true},{registerInboundRecoveryImpl:async()=>({status:"completed"})});
  const result=await response.json();
  if(mode==="approved"){
    assert.ok(previews.includes(PAYMENT_COPY),JSON.stringify({previews,result}));
    assert.deepEqual(sent,[PAYMENT_COPY],JSON.stringify(result));
  } else assert.ok(!sent.some(x=>x.includes("250")),JSON.stringify(result));
});
