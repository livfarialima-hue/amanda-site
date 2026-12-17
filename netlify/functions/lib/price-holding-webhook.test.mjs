import { readBrunaUserInput } from "../../../scripts/bruna-test-input.mjs";
import {withClaimObserver} from "./claim-observer-context.mjs";
import { refreshInboundReplyContext } from "./inbound-reply-context.mjs";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import webhook, { handleYCloudWebhook } from "../ycloud-webhook.mjs";

const WEBHOOK_SECRET = "price-holding-webhook-secret";
const SHEETS_URL = "https://sheets.example.test/webhook";
const YCLOUD_URL =
  "https://api.ycloud.com/v2/whatsapp/messages";

function permittedContact() {
  return Response.json({ ok: true, relationship: { contactPreferenceChecked: true, neverBotReply: false } });
}

test('fragmented price scope keeps one obligation and emits no second holding or alert', async t => {
  const settings={YCLOUD_WEBHOOK_SECRET:WEBHOOK_SECRET,YCLOUD_API_KEY:'synthetic',GOOGLE_SHEETS_WEBHOOK_URL:SHEETS_URL,
    GOOGLE_SHEETS_WEBHOOK_SECRET:'synthetic',WHATSAPP_AUTOMATION_MODE:'active',WHATSAPP_INBOUND_BACKGROUND_ENABLED:'true',
    WHATSAPP_HUMAN_REPLY_GUARD_MS:'0',WHATSAPP_REPLY_DEBOUNCE_DETERMINISTIC_MS:'0',WHATSAPP_REPLY_DEBOUNCE_AI_MS:'0',
    OPENAI_API_KEY:'synthetic',WHATSAPP_ALERT_NUMBER:'+5511900000002',YCLOUD_ALERT_TEMPLATE_NAME:'synthetic_review',YCLOUD_ALERT_TEMPLATE_LANGUAGE:'pt_BR'};
  const previous=Object.fromEntries(Object.keys(settings).map(k=>[k,process.env[k]]));Object.assign(process.env,settings);
  t.after(()=>{for(const[k,v]of Object.entries(previous)){if(v===undefined)delete process.env[k];else process.env[k]=v;}});
  t.mock.method(console,'log',()=>{});
  const turns=[{role:'user',source:'patient',eventId:'synthetic-origin',at:'2026-11-10T16:00:00Z',text:'Qual o valor da blefaroplastia?'},
    {role:'assistant',source:'bruna',eventId:'synthetic-origin:price-holding',at:'2026-11-10T16:01:00Z',text:'Vou confirmar o valor da blefaroplastia com a equipe e retorno por aqui.'}];
  const task={eventId:'synthetic-origin',requestId:'synthetic-origin',kind:'procedure_price',status:'pending',opportunityId:'synthetic-op',professional:'amanda',dueAt:'2026-11-10T20:00:00Z'};
  const actions=[],sends=[];
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    const data=JSON.parse(options.body);
    if(url===SHEETS_URL){actions.push(data);return Response.json({ok:true,updated:true,routed:true,routeStatus:'resolved',professional:'amanda',opportunityId:'synthetic-op',humanTakeoverToday:false,patientRelationship:{found:false},turns,pendingCommitments:[task]});}
    if(url==='https://api.openai.com/v1/responses')return Response.json({model:'synthetic',output_text:JSON.stringify({route:'human_review',confidence:'high',automaticAllowed:false,urgent:false,professional:'amanda',procedure:'blefaroplastia',replyCode:'',suggestedReply:'',reviewReason:'surgical_price_review',conversationState:{activeTopic:'blefaroplastia',patientAct:'question',refersToEventId:'synthetic-origin',lastClinicQuestion:'',lastClinicOffer:'',unresolvedQuestions:['valor para inferior e superior'],factsAlreadyProvided:[],owner:'human_team',nextExpectedAction:'responder escopo do valor',ambiguity:'',contextConfidence:'high'}})});
    assert.equal(url,YCLOUD_URL);sends.push(data);return Response.json({status:'accepted'});
  });
  const result=await (await handleYCloudWebhook(requestFor({id:'synthetic-fragment',type:'whatsapp.inbound_message.received',createTime:'2026-11-10T16:02:00Z',whatsappInboundMessage:{id:'synthetic-fragment-message',from:'+5511900000000',to:'+5511900000001',sendTime:'2026-11-10T16:02:00Z',type:'text',text:{body:'Inferior e superior?'}}}),{livInboundBackground:true},{registerInboundRecoveryImpl:async()=>({status:'completed'}),refreshInboundReplyContextImpl:input=>refreshInboundReplyContext(input,{readConversationTurnsImpl:async()=>({status:'completed',turns})})})).json();
  assert.equal(result.commitmentSyncStatus,'reused_pending',JSON.stringify(result));
  assert.equal(result.priceHoldingSent,false);assert.equal(result.reviewAlertQueued,false);
  assert.equal(actions.filter(x=>x.action==='record_patient_commitment').length,0);
  assert.equal(sends.length,0);assert.equal(task.dueAt,'2026-11-10T20:00:00Z');
});

for(const scenario of ['complete','price_only','blefaroplastia_price','semantic_veto','minor_veto','association','association_duplicate_commitment','association_alert_failed','association_commitment_failed','association_commitment_unconfirmed','association_commitment_ignored','association_commitment_string']) {
  test(`surgical price webhook answers the requested topics and preserves human review: ${scenario}`,async t=>{
    const settings={YCLOUD_WEBHOOK_SECRET:WEBHOOK_SECRET,YCLOUD_API_KEY:'synthetic',GOOGLE_SHEETS_WEBHOOK_URL:SHEETS_URL,
      GOOGLE_SHEETS_WEBHOOK_SECRET:'synthetic',WHATSAPP_AUTOMATION_MODE:'active',WHATSAPP_INBOUND_BACKGROUND_ENABLED:'true',
      WHATSAPP_HUMAN_REPLY_GUARD_MS:'0',WHATSAPP_REPLY_DEBOUNCE_DETERMINISTIC_MS:'0',WHATSAPP_REPLY_DEBOUNCE_AI_MS:'0',
      OPENAI_API_KEY:'synthetic',WHATSAPP_ALERT_NUMBER:'+5511900000002',YCLOUD_ALERT_TEMPLATE_NAME:'synthetic_review',YCLOUD_ALERT_TEMPLATE_LANGUAGE:'pt_BR'};
    const previous=Object.fromEntries(Object.keys(settings).map(k=>[k,process.env[k]]));Object.assign(process.env,settings);
    t.after(()=>{for(const[k,v]of Object.entries(previous)){if(v===undefined)delete process.env[k];else process.env[k]=v;}});
    t.mock.method(console,'log',()=>{});
    const association=scenario.startsWith('association'),failed=scenario.endsWith('alert_failed'),commitmentFailure=scenario.endsWith('commitment_failed'),veto=scenario.endsWith('veto');
    const unconfirmed=scenario.endsWith('commitment_unconfirmed')||scenario.endsWith('commitment_ignored')||scenario.endsWith('commitment_string');
    const blefaroplastia=scenario==='blefaroplastia_price';
    const procedure=blefaroplastia?'blefaroplastia':'lipo_papada';
    const code=blefaroplastia?'BLEFAROPLASTIA-PRICE-RANGE-01':'LIPO-PAPADA-PRICE-RANGE-01';
    const scope=blefaroplastia?'blefaroplastia superior e inferior':association?'lipo de papada com tratamento muscular':'lipo de papada';
    const origin=scenario==='minor_veto'?`Estou pesquisando ${scope} para minha filha de 13 anos.`:`Estou pesquisando ${scope} para minha esposa.`;
    const text=blefaroplastia?'Qual o valor da blefaroplastia superior e inferior?':scenario==='price_only'?'Qual o valor da lipo de papada?':'Gostaria de saber sobre o procedimento, valor e recuperação';
    const turns=[{role:'user',source:'patient',text:origin,at:'2026-10-14T14:00:00Z',eventId:`lipo-${scenario}-origin`},
      {role:'assistant',source:'bruna',text:'Qual é a dúvida de vocês?',at:'2026-10-14T14:01:00Z',eventId:`lipo-${scenario}-intro`}];
    const sent=[],actions=[],order=[];
    t.mock.method(globalThis,'fetch',async(url,options)=>{
      const data=JSON.parse(options.body);
      if(url===SHEETS_URL){
        if (data.action === "get_patient_relationship") return permittedContact();
        actions.push(data);
        if(data.action==='record_patient_commitment'){
          order.push('commitment');return Response.json(scenario.endsWith('commitment_unconfirmed')?{ok:true}:
            scenario.endsWith('commitment_ignored')?{ok:true,created:false,ignored:true}:
            scenario.endsWith('commitment_string')?{ok:true,created:'true',duplicate:'false'}:
            scenario.includes('duplicate_commitment')?{ok:true,duplicate:true}:
            {ok:!commitmentFailure,created:!commitmentFailure},{status:commitmentFailure?500:200});
        }
        if(data.action==='send_review_alert_email'){order.push('alert');return Response.json({ok:!failed,sent:!failed},{status:failed?500:200});}
        return Response.json(data.action==='get_conversation_context'?{ok:true,turns,professional:'amanda',opportunityId:`lipo-${scenario}`}:
          {ok:true,sent:true,updated:true,duplicate:false,routed:true,routeStatus:'resolved',professional:'amanda',opportunityId:`lipo-${scenario}`,humanTakeoverToday:false,patientRelationship:{found:false}});
      }
      if(url==='https://api.openai.com/v1/responses'){
        const input=readBrunaUserInput(data.input),review=association||veto;
        if(!review){assert.equal(input.policyHints.deterministicReplyCode,code);
          if(scenario==='complete')assert.match(input.policyHints.deterministicReplyPreview,/gordura.*inchaço.*R\$ 12 mil e R\$ 18 mil/s);}
        return Response.json({model:'synthetic',output_text:JSON.stringify({route:review?'human_review':'standard_reply',confidence:'high',automaticAllowed:!review,urgent:false,
          professional:'amanda',procedure,replyCode:association?'UNKNOWN-REVIEW-01':veto?'':code,
          suggestedReply:review?'A equipe precisa conferir o escopo solicitado.':input.policyHints.deterministicReplyPreview,
          reviewReason:association?'unknown_digest:preco_associacao':veto?'clinical_detail_review':'',
          conversationState:{activeTopic:'procedimento, valor e recuperação',patientAct:'question',refersToEventId:'',lastClinicQuestion:'',lastClinicOffer:'',unresolvedQuestions:['procedimento','valor','recuperação'],factsAlreadyProvided:[],owner:review?'human_team':'bruna',nextExpectedAction:review?'revisar escopo':'responder os três assuntos',ambiguity:'',contextConfidence:'high'}})});
      }
      assert.equal(url,YCLOUD_URL,'all effects mocked');
      if(data.to==='+5511900000002'){order.push('alert');return Response.json({status:failed?'failed':'accepted'},{status:failed?500:200});}
      order.push('patient');sent.push(data);return Response.json({status:'accepted'});
    });
    const response=await handleYCloudWebhook(requestFor({id:`lipo-${scenario}-final`,type:'whatsapp.inbound_message.received',createTime:'2026-10-14T14:02:00Z',
      whatsappInboundMessage:{id:`lipo-${scenario}-message`,from:'+5511900000000',to:'+5511900000001',sendTime:'2026-10-14T14:02:00Z',type:'text',text:{body:text}}}),
      {livInboundBackground:true},{registerInboundRecoveryImpl:async()=>({status:'completed'})});
    const result=await response.json();
    if(veto||failed||commitmentFailure||unconfirmed){assert.equal(sent.length,0,JSON.stringify(result));
      if(failed||commitmentFailure||unconfirmed)assert.equal(result.automaticWorkFinished,false,'missing handoff receipt remains retryable');
      if(commitmentFailure||unconfirmed){assert.ok(order.includes('alert'));assert.equal(result.priceHoldingQueued,false);assert.notEqual(result.commitmentSyncStatus,'completed');}
      if(unconfirmed)assert.equal(result.commitmentSyncStatus,'receipt_unconfirmed');
      return;}
    assert.equal(sent.length,1,JSON.stringify(result));const body=sent[0].text.body;
    if(association){
      assert.ok(order.indexOf('alert')<order.indexOf('patient'));assert.match(body,/gordura.*inchaço.*confirmar.*valor/s);assert.doesNotMatch(body,/R\$/);
      assert.ok(order.indexOf('commitment')<order.indexOf('patient'));
      assert.ok(actions.some(action=>action.action==='record_patient_commitment'&&['procedure_price','human_review'].includes(action.commitment?.kind)));
    }else{
      assert.match(body,blefaroplastia?/superior e inferior.*R\$ 10 mil e R\$ 18 mil/:/lipo de papada isolada.*R\$ 12 mil e R\$ 18 mil/);assert.match(body,/não é um orçamento fechado/);
      if(scenario==='complete')assert.match(body,/gordura.*flacidez.*Dra\. Amanda.*inchaço.*sensibilidade.*roxos/s);
      assert.doesNotMatch(body,/cervicoplastia|Olá|sou a Bruna|confirmar.*equipe/);assert.equal(order.includes('alert'),false);
    }
  });
}

for (const scenario of ['remote_approved_text', 'remote_approved_audio', 'remote_text', 'remote_audio', 'remote_alert_failure', 'price_semantic_veto', 'price_semantic_without_code', 'price_ai_failure', 'price_alert_failure']) {
  test(`current question owns the holding reply: ${scenario}`, async t => {
    const settings = { YCLOUD_WEBHOOK_SECRET: WEBHOOK_SECRET, YCLOUD_API_KEY: 'synthetic', BRUNA_CONVERSION_EXPERIENCE_V1: 'enabled',
      GOOGLE_SHEETS_WEBHOOK_URL: SHEETS_URL, GOOGLE_SHEETS_WEBHOOK_SECRET: 'synthetic',
      WHATSAPP_AUTOMATION_MODE: 'active', WHATSAPP_INBOUND_BACKGROUND_ENABLED: 'true',
      WHATSAPP_AUDIO_TRANSCRIPTION_ENABLED: 'true', OPENAI_API_KEY: 'synthetic',
      WHATSAPP_HUMAN_REPLY_GUARD_MS: '0', WHATSAPP_REPLY_DEBOUNCE_DETERMINISTIC_MS: '0', WHATSAPP_REPLY_DEBOUNCE_AI_MS: '0',
      WHATSAPP_ALERT_NUMBER: '+5511900000002', YCLOUD_ALERT_TEMPLATE_NAME: 'synthetic_review', YCLOUD_ALERT_TEMPLATE_LANGUAGE: 'pt_BR' };
    const previous = Object.fromEntries(Object.keys(settings).map(k => [k, process.env[k]])); Object.assign(process.env, settings);
    t.after(() => { for (const [k,v] of Object.entries(previous)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } });
    t.mock.method(console, 'log', () => {});
    const sent = [], actions = [], order = [], alerts = [];
    const remote = scenario.startsWith('remote_'), alertFailure = scenario.endsWith('alert_failure');
    const text = remote ? 'Moro no exterior e quero agendar online. Consigo fazer um orçamento online para planejar minha viagem e operar?' : 'E o orçamento do lifting facial?';
    const turns = [
      { role:'user', source:'patient', eventId:`${scenario}-origin`, at:'2026-10-14T12:00:00Z', text:'Gostaria de informações de lifting facial.' },
      { role:'assistant', source:'bruna', eventId:`${scenario}-range`, at:'2026-10-14T12:01:00Z', text:'O lifting facial tem uma referência entre R$ 26 mil e R$ 42 mil. É uma referência para planejamento, não é um orçamento fechado.' },
      { role:'user', source:'patient', eventId:`${scenario}-online`, at:'2026-10-14T12:02:00Z', text:'Posso agendar online?' },
      { role:'assistant', source:'bruna', eventId:`${scenario}-clarify`, at:'2026-10-14T12:03:00Z', text:'Você quer agendar pelo WhatsApp ou saber se a consulta pode ser online?' },
    ];
    t.mock.method(globalThis, 'fetch', async (url, options) => {
      const data = JSON.parse(options.body);
      if (url === SHEETS_URL) {
        if (data.action === "get_patient_relationship") return permittedContact();
        actions.push(data);
        if (data.action === 'send_review_alert_email') { order.push('alert'); return Response.json({ok:!alertFailure,sent:!alertFailure},{status:alertFailure?500:200}); }
        return Response.json(data.action === 'get_conversation_context' ? {ok:true,turns,professional:'amanda',opportunityId:scenario} :
          {ok:true,updated:true,sent:true,routed:true,routeStatus:'resolved',professional:'amanda',opportunityId:scenario,humanTakeoverToday:false,patientRelationship:{found:false}});
      }
      if (url === 'https://api.openai.com/v1/responses') {
        if (scenario.startsWith('remote_approved')) return Response.json({model:'synthetic',output_text:JSON.stringify({route:'standard_reply',confidence:'high',automaticAllowed:true,urgent:false,
          professional:'amanda',procedure:'lifting_facial',replyCode:'',suggestedReply:'Sim, a Dra. Amanda atende por consulta online, inclusive quem está no exterior. O orçamento individual depende da avaliação.',reviewReason:'',
          conversationState:{activeTopic:'consulta online',patientAct:'question',refersToEventId:'',lastClinicQuestion:'',lastClinicOffer:'',unresolvedQuestions:['avaliação online'],factsAlreadyProvided:['faixa cirúrgica'],owner:'bruna',nextExpectedAction:'responder à modalidade',ambiguity:'',contextConfidence:'high'}})});
        if (scenario === 'price_ai_failure') return Response.json({error:{code:'synthetic_unavailable'}},{status:503});
        const topic = scenario === 'price_alert_failure' ? 'preco_cirurgia' : 'consulta_online';
        return Response.json({model:'synthetic', output_text:JSON.stringify({route:'human_review',confidence:'high',automaticAllowed:false,
          urgent:false, professional:'amanda',procedure:'lifting_facial',replyCode:scenario==='price_semantic_without_code'?'':'UNKNOWN-REVIEW-01',reviewReason:`unknown_digest:${topic}`,suggestedReply:'Confirmar a possibilidade de avaliação à distância com a equipe.',
          conversationState:{activeTopic:topic,patientAct:'question',refersToEventId:'',lastClinicQuestion:'',lastClinicOffer:'',unresolvedQuestions:[topic],factsAlreadyProvided:['faixa cirúrgica'],owner:'human_team',nextExpectedAction:'conferir modalidade de avaliação',ambiguity:'',contextConfidence:'high'}})});
      }
      assert.equal(url, YCLOUD_URL, 'all external effects mocked');
      if (data.to === '+5511900000002') {alerts.push(data);order.push('alert'); return Response.json({status:alertFailure?'failed':'accepted'},{status:alertFailure?500:200});}
      order.push('patient'); sent.push(data); return Response.json({status:'accepted'});
    });
    const response = await handleYCloudWebhook(requestFor({id:`${scenario}-final`,type:'whatsapp.inbound_message.received',createTime:'2026-10-14T12:04:00Z',
      whatsappInboundMessage:{id:`${scenario}-message`,from:'+5511900000000',to:'+5511900000001',sendTime:'2026-10-14T12:04:00Z',type:scenario.endsWith('_audio')?'audio':'text',text:{body:text}}}),
      {livInboundBackground:true},{registerInboundRecoveryImpl:async()=>({status:'completed'}),transcribeYCloudAudioImpl:async()=>({status:'transcribed',autoReplyEligible:true,text})});
    const result = await response.json();
    const replies = sent.filter(x=>x.to === '+5511900000000');
    if (scenario.startsWith('remote_approved')) {
      assert.equal(replies.length,1,JSON.stringify(result));
      assert.match(replies[0].text.body,/consulta online.*exterior/);
      assert.doesNotMatch(replies[0].text.body,/confirmar.*valor|faixa|R\$|agendada/);
      assert.equal(alerts.length,0);
      assert.ok(actions.some(x=>x.action==='append_lead'),'canonical intake preserved');
      assert.equal(actions.some(x=>x.action==='send_review_alert_email'),false);
      assert.equal(actions.some(x=>x.action==='record_patient_commitment' && x.commitment?.kind==='price_review'),false);
      return;
    }
    if (scenario==='price_semantic_veto' || scenario==='price_semantic_without_code') {
      assert.match(JSON.stringify([...alerts,...actions.filter(x=>x.action==='send_review_alert_email')]),/avaliação à distância/);
      const commitment = actions.find(x=>x.action==='record_patient_commitment')?.commitment;
      assert.equal(commitment?.kind,'human_review','LEADS commitment must follow the same semantic subject');
      assert.match(commitment.summary,/avaliação online/);
      assert.equal(commitment.opportunityId,scenario);assert.equal(commitment.professional,'amanda');
      assert.equal(commitment.requestId,`${scenario}-final`);
    }
    if (scenario==='price_alert_failure') assert.equal(result.automaticWorkFinished,false,'failed alert remains recoverable');
    if (!remote || alertFailure) {assert.equal(replies.length,0,JSON.stringify(result)); return;}
    assert.equal(replies.length,1,JSON.stringify(result));
    assert.match(replies[0].text.body,/avaliação online/);
    assert.doesNotMatch(replies[0].text.body,/faixa|R\$|consulta confirmada|agendad|já está marcado/i);
    assert.ok(order.indexOf('alert') < order.indexOf('patient'));
    const inbound = actions.find(x=>x.action==='append_lead');
    assert.ok(inbound,'canonical lead intake preserved');
    if (scenario === 'remote_audio') assert.ok(actions.some(x=>JSON.stringify(x).includes('Transcrição automática de áudio')),'transcription provenance preserved');
  });
}

for (const scenario of ['photo_price_complete','composed_photo_price_complete','whole_photo_price_complete','hosted_photo_price_complete','photo_price_invalid_amount','photo_price_veto','audio_photo_price_complete']) {
  test(`webhook preserves the whole text/photo/price turn: ${scenario}`, async t => {
    const settings={YCLOUD_WEBHOOK_SECRET:WEBHOOK_SECRET,YCLOUD_API_KEY:'synthetic',GOOGLE_SHEETS_WEBHOOK_URL:SHEETS_URL,
      GOOGLE_SHEETS_WEBHOOK_SECRET:'synthetic',WHATSAPP_AUTOMATION_MODE:'active',WHATSAPP_INBOUND_BACKGROUND_ENABLED:'true',
      BRUNA_CONVERSION_EXPERIENCE_V1:['composed_photo_price_complete','whole_photo_price_complete'].includes(scenario)?'enabled':'disabled',
      WHATSAPP_AUDIO_TRANSCRIPTION_ENABLED:scenario.startsWith('audio_')?'true':'false',
      WHATSAPP_HUMAN_REPLY_GUARD_MS:'0',WHATSAPP_REPLY_DEBOUNCE_DETERMINISTIC_MS:'0',WHATSAPP_REPLY_DEBOUNCE_AI_MS:'0',
      OPENAI_API_KEY:'synthetic',WHATSAPP_ALERT_NUMBER:'+5511900000002',YCLOUD_ALERT_TEMPLATE_NAME:'synthetic_review',YCLOUD_ALERT_TEMPLATE_LANGUAGE:'pt_BR'};
    const previous=Object.fromEntries(Object.keys(settings).map(k=>[k,process.env[k]]));Object.assign(process.env,settings);
    t.after(()=>{for(const[k,v]of Object.entries(previous)){if(v===undefined)delete process.env[k];else process.env[k]=v;}});
    t.mock.method(console,'log',()=>{});
    const sent=[];let modelCalls=0;
    const turns=[
      {role:'user',source:'patient',text:'Gostaria de informações de lifting facial.',at:'2026-10-11T15:00:00Z',eventId:`${scenario}-origin`},
      {role:'assistant',source:'bruna',text:'Sou a Bruna. Qual a sua dúvida?',at:'2026-10-11T15:01:00Z',eventId:`${scenario}-intro`},
      {role:'user',source:'patient',text:'Sou Helena, tenho flacidez nas bochechas e linhas perto da boca.',at:'2026-10-11T15:02:00Z',eventId:`${scenario}-concerns`},
    ];
    const whole=scenario==='whole_photo_price_complete';
    if(whole) turns.pop();
    t.mock.method(globalThis,'fetch',async(url,options)=>{
      const data=JSON.parse(options.body);
      if (url === SHEETS_URL && data.action === "get_patient_relationship") return permittedContact();
      if(url===SHEETS_URL)return new Response(JSON.stringify(data.action==='get_conversation_context'?{ok:true,turns,professional:'amanda',opportunityId:scenario}:
        {ok:true,sent:true,updated:true,duplicate:false,routed:true,routeStatus:'resolved',professional:'amanda',opportunityId:scenario,humanTakeoverToday:false,patientRelationship:{found:false}}),{status:200});
      if(url==='https://api.openai.com/v1/responses'){
        modelCalls++;const input=readBrunaUserInput(data.input);
        assert.match(input.currentMessage,/Helena/);
        assert.match(input.currentMessage,/bochechas/);
        assert.ok(input.replyContract.unresolvedIntents.includes('photo_assessment_request'));
        assert.ok(input.replyContract.unresolvedIntents.includes('appearance_concerns'));
        assert.match(input.policyHints.deterministicReplyPreview,/não é um orçamento fechado/);
        assert.doesNotMatch(data.instructions ?? data.input[0].content[0].text,/serão anexados literalmente/);
        if(['composed_photo_price_complete','whole_photo_price_complete'].includes(scenario)) {
          assert.match(input.policyHints.deterministicReplyPreview,/Se você se sentir à vontade, pode enviar as fotos/);
          assert.match(data.instructions ?? data.input[0].content[0].text,/Copie a prévia integral/);
        }
        const veto=scenario.endsWith('veto'), invalidAmount=scenario.endsWith('invalid_amount');
        const preview=input.policyHints.deterministicReplyPreview;
        const body=['composed_photo_price_complete','whole_photo_price_complete'].includes(scenario) ? preview : scenario==='hosted_photo_price_complete'
          ? 'Helena, para você ter uma noção de valores, o lifting facial tem uma referência entre R$ 26 mil e R$ 42 mil.\n\nÉ uma referência para planejamento do valor global, não é um orçamento fechado. O valor individual é definido após avaliação, conforme o plano cirúrgico, a equipe, o hospital, a anestesia e os materiais. A escolha do hospital pode alterar o valor. O orçamento discrimina esses componentes.\n\nAs fotos podem ajudar a contextualizar sua dúvida sobre as bochechas e as linhas perto da boca, mas não substituem a consulta para definir a indicação e o orçamento individual. Se quiser, posso te explicar como funciona a avaliação com a Dra. Amanda.'
          : `Helena, entendi o que você quer avaliar nas bochechas e perto da boca. As fotos podem contextualizar seu pedido; a indicação e o orçamento individual dependem da consulta.\n\n${preview}` + (invalidAmount ? ' Há uma taxa adicional de R$ 900.' : '');
        return new Response(JSON.stringify({model:'synthetic',output_text:JSON.stringify({route:veto?'human_review':'standard_reply',confidence:'high',automaticAllowed:!veto,urgent:false,
          professional:'amanda',procedure:'lifting_facial',replyCode:'LIFTING-PRICE-RANGE-01',suggestedReply:body,reviewReason:veto?'synthetic_review':'',
          conversationState:{activeTopic:'queixas, fotos e referência para planejamento',patientAct:'question',refersToEventId:'',lastClinicQuestion:'',lastClinicOffer:'',unresolvedQuestions:['queixas','fotos','valores'],factsAlreadyProvided:[],owner:veto?'human_team':'bruna',nextExpectedAction:'responder ao conjunto sem avaliação individual',ambiguity:'',contextConfidence:'high'}})}),{status:200});
      }
      assert.equal(url,YCLOUD_URL,'all external effects mocked');sent.push(data);return new Response('{"status":"accepted"}',{status:200});
    });
    const response=await handleYCloudWebhook(requestFor({id:`${scenario}-final`,type:'whatsapp.inbound_message.received',createTime:'2026-10-11T15:03:00Z',
      whatsappInboundMessage:{id:`${scenario}-message`,from:'+5511900000000',to:'+5511900000001',sendTime:'2026-10-11T15:03:00Z',type:scenario.startsWith('audio_')?'audio':'text',text:{body:whole?'Sou Helena. Gostaria de informações de lifting facial; tenho flacidez nas bochechas e linhas perto da boca. Vou mandar fotos minhas para avaliar e ter um orçamento. Estou planejando os gastos.':scenario.startsWith('audio_')?'':'Vou mandar fotos minhas para avaliar e ter um orçamento. Estou planejando os gastos.'}}}),
      {livInboundBackground:true},{registerInboundRecoveryImpl:async()=>({status:'completed'}),
        transcribeYCloudAudioImpl:async()=>({status:'transcribed',autoReplyEligible:true,text:'Vou mandar fotos minhas para avaliar e ter um orçamento. Estou planejando os gastos.'})});
    const result=await response.json(), replies=sent.filter(m=>m.to==='+5511900000000');
    assert.ok(modelCalls>0,JSON.stringify(result));
    if(!scenario.endsWith('price_complete')){assert.equal(replies.length,0,JSON.stringify(result));return;}
    assert.equal(replies.length,1,JSON.stringify(result));
    const body=replies[0].text.body;
    assert.match(body,/Helena.*bochechas.*boca/s);
    if(whole){
      assert.match(body,/reposiciona tecidos/i);
      assert.match(body,/Se você se sentir à vontade, pode enviar as fotos/);
      assert.equal(body.match(/R\$ 26 mil e R\$ 42 mil/g)?.length,1);
      assert.equal(body.match(/não é um orçamento fechado/g)?.length,1);
    }
    assert.match(body,/R\$ 26 mil e R\$ 42 mil/);
    assert.match(body,/fotos.*orçamento individual dependem da consulta/s);
    assert.doesNotMatch(body,/Eu sou a Bruna|recebi|confirmar.*valor|R\$ 500/);
  });
}

for (const scenario of ['both_topics','both_topics_semantic_veto']) {
  test(`webhook follows the actual offered pair without dropping the explanation: ${scenario}`,async t=>{
    const settings={YCLOUD_WEBHOOK_SECRET:WEBHOOK_SECRET,YCLOUD_API_KEY:'synthetic',GOOGLE_SHEETS_WEBHOOK_URL:SHEETS_URL,
      GOOGLE_SHEETS_WEBHOOK_SECRET:'synthetic',WHATSAPP_AUTOMATION_MODE:'active',WHATSAPP_INBOUND_BACKGROUND_ENABLED:'true',
      WHATSAPP_HUMAN_REPLY_GUARD_MS:'0',WHATSAPP_REPLY_DEBOUNCE_DETERMINISTIC_MS:'0',WHATSAPP_REPLY_DEBOUNCE_AI_MS:'0',
      OPENAI_API_KEY:'synthetic',WHATSAPP_ALERT_NUMBER:'+5511900000002',YCLOUD_ALERT_TEMPLATE_NAME:'synthetic_review',YCLOUD_ALERT_TEMPLATE_LANGUAGE:'pt_BR'};
    const previous=Object.fromEntries(Object.keys(settings).map(k=>[k,process.env[k]]));Object.assign(process.env,settings);
    t.after(()=>{for(const[k,v]of Object.entries(previous)){if(v===undefined)delete process.env[k];else process.env[k]=v;}});
    t.mock.method(console,'log',()=>{});
    const sent=[];let modelCalls=0;
    const turns=[{role:'user',source:'patient',text:'Quero saber sobre lifting facial.',at:'2026-10-03T19:52:00Z',eventId:'synthetic-prefill'},
      {role:'assistant',source:'bruna',text:'Olá! Sou a Bruna. Qual a sua dúvida?',at:'2026-10-03T19:53:00Z',eventId:'synthetic-intro'},
      {role:'assistant',source:'bruna',text:'Sobre lifting facial, você prefere entender como funciona o procedimento ou como são definidos os valores?',at:'2026-10-04T13:34:00Z',eventId:'synthetic-followup'}];
    t.mock.method(globalThis,'fetch',async(url,options)=>{
      const data=JSON.parse(options.body);
      if (url === SHEETS_URL && data.action === "get_patient_relationship") return permittedContact();
      if(url===SHEETS_URL)return new Response(JSON.stringify(data.action==='get_conversation_context'?{ok:true,turns,professional:'amanda',opportunityId:scenario}:
        {ok:true,sent:true,updated:true,duplicate:false,routed:true,routeStatus:'resolved',professional:'amanda',opportunityId:scenario,humanTakeoverToday:false,patientRelationship:{found:false}}),{status:200});
      if(url==='https://api.openai.com/v1/responses'){
        modelCalls++;const input=readBrunaUserInput(data.input);
        assert.equal(input.policyHints.deterministicReplyCode,'LIFTING-PRICE-RANGE-01');
        assert.ok(input.approvedClinicalFacts.topics.includes('procedure_explanation'));
        assert.ok(input.replyContract.unresolvedIntents.includes('procedure_information'));
        assert.match(input.policyHints.deterministicReplyPreview,/reposiciona os tecidos/);
        const veto=scenario.endsWith('veto');
        return new Response(JSON.stringify({model:'synthetic',output_text:JSON.stringify({route:veto?'human_review':'standard_reply',confidence:'high',automaticAllowed:!veto,urgent:false,
          professional:'amanda',procedure:'lifting_facial',replyCode:'LIFTING-PRICE-RANGE-01',suggestedReply:'A faixa de referência é R$ 26 mil a R$ 42 mil.',reviewReason:veto?'synthetic_review':'',
          conversationState:{activeTopic:'procedimento e valores',patientAct:'question',refersToEventId:'synthetic-followup',lastClinicQuestion:'',lastClinicOffer:'',unresolvedQuestions:['procedimento','valores'],factsAlreadyProvided:[],owner:'bruna',nextExpectedAction:'responder ambos',ambiguity:'',contextConfidence:'high'}})}),{status:200});
      }
      assert.equal(url,YCLOUD_URL,'all external effects mocked');sent.push(data);return new Response('{"status":"accepted"}',{status:200});
    });
    const response=await handleYCloudWebhook(requestFor({id:`${scenario}-final`,type:'whatsapp.inbound_message.received',createTime:'2026-10-04T13:58:00Z',
      whatsappInboundMessage:{id:`${scenario}-message`,from:'+5511900000000',to:'+5511900000001',sendTime:'2026-10-04T13:58:00Z',type:'text',text:{body:'Os dois'}}}),
      {livInboundBackground:true},{registerInboundRecoveryImpl:async()=>({status:'completed'})});
    const result=await response.json(),replies=sent.filter(m=>m.to==='+5511900000000');
    assert.ok(modelCalls>0,JSON.stringify(result));
    if(scenario.endsWith('veto')){assert.equal(replies.length,0,JSON.stringify(result));return;}
    assert.equal(replies.length,1,JSON.stringify(result));const body=replies[0].text.body;
    assert.match(body,/reposiciona os tecidos/);assert.match(body,/R\$ 26 mil e R\$ 42 mil/);
    assert.match(body,/não é um orçamento fechado/);assert.doesNotMatch(body,/Olá|sou a Bruna|confirmar.*equipe/);
  });
}

test('webhook keeps technique explanation beside an approved price in the actual outbound body', async t => {
  const settings = {YCLOUD_WEBHOOK_SECRET:WEBHOOK_SECRET,YCLOUD_API_KEY:'synthetic',
    GOOGLE_SHEETS_WEBHOOK_URL:SHEETS_URL,GOOGLE_SHEETS_WEBHOOK_SECRET:'synthetic',
    WHATSAPP_AUTOMATION_MODE:'active',WHATSAPP_INBOUND_BACKGROUND_ENABLED:'true',
    WHATSAPP_HUMAN_REPLY_GUARD_MS:'0',WHATSAPP_REPLY_DEBOUNCE_DETERMINISTIC_MS:'0',WHATSAPP_REPLY_DEBOUNCE_AI_MS:'0',
    OPENAI_API_KEY:'synthetic',WHATSAPP_ALERT_NUMBER:'+5511900000002',YCLOUD_ALERT_TEMPLATE_NAME:'synthetic_review',YCLOUD_ALERT_TEMPLATE_LANGUAGE:'pt_BR'};
  const previous = Object.fromEntries(Object.keys(settings).map(k=>[k,process.env[k]]));
  Object.assign(process.env,settings);
  t.after(()=>{for(const [k,v] of Object.entries(previous)){if(v===undefined)delete process.env[k];else process.env[k]=v;}});
  t.mock.method(console,'log',()=>{});
  const sent = [];
  const turns = [
    {role:'user',source:'patient',eventId:'education-origin',at:'2026-09-26T17:20:00Z',text:'Quero informações de lifting cervical.',messageType:'text'},
    {role:'assistant',source:'bruna',eventId:'education-opening',at:'2026-09-26T17:21:00Z',text:'Olá! Sou a Bruna. Qual a sua dúvida?',messageType:'text'},
  ];
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    const data = JSON.parse(options.body);
    if (url === SHEETS_URL && data.action === "get_patient_relationship") return permittedContact();
    if (url === SHEETS_URL) return new Response(JSON.stringify(data.action==='get_conversation_context'
      ? {ok:true,turns,professional:'amanda',opportunityId:'synthetic-education'}
      : {ok:true,updated:true,duplicate:false,routed:true,routeStatus:'resolved',professional:'amanda',opportunityId:'synthetic-education',humanTakeoverToday:false,patientRelationship:{found:false}}),{status:200});
    if (url === 'https://api.openai.com/v1/responses') {
      const input = readBrunaUserInput(data.input);
      assert.equal(input.policyHints.deterministicReplyCode,'LIFTING-PRICE-RANGE-01');
      assert.ok(input.approvedClinicalFacts.topics.includes('neck_procedure_explanation'));
      assert.ok(input.replyContract.unresolvedIntents.includes('procedure_information'));
      return new Response(JSON.stringify({model:'synthetic',output_text:JSON.stringify({route:'standard_reply',confidence:'high',automaticAllowed:true,urgent:false,
        professional:'amanda',procedure:'lifting_cervical',replyCode:'LIFTING-PRICE-RANGE-01',
        suggestedReply:'A lipo de papada trata a gordura. A cervicoplastia pode tratar também pele e platisma; a associação depende da avaliação.\n\n'+input.policyHints.deterministicReplyPreview,reviewReason:'',
        conversationState:{activeTopic:'explicação e preço cervical',patientAct:'question',refersToEventId:'',lastClinicQuestion:'',lastClinicOffer:'',unresolvedQuestions:['como é feita','custo'],factsAlreadyProvided:[],owner:'bruna',nextExpectedAction:'responder ambas as perguntas',ambiguity:'',contextConfidence:'high'}})}),{status:200});
    }
    assert.equal(url,YCLOUD_URL,'all external calls mocked');
    sent.push(data); return new Response('{"status":"accepted"}',{status:200});
  });
  const response = await handleYCloudWebhook(requestFor({id:'education-cost-final',type:'whatsapp.inbound_message.received',createTime:'2026-09-26T17:23:00Z',
    whatsappInboundMessage:{id:'education-cost-message',from:'+5511900000000',to:'+5511900000001',sendTime:'2026-09-26T17:23:00Z',type:'text',text:{body:'Como é feita a lipo de papada com cervicoplastia e o custo?'}}}),
    {livInboundBackground:true},{registerInboundRecoveryImpl:async()=>({status:'completed'})});
  const result = await response.json();
  const replies = sent.filter(m=>m.to==='+5511900000000');
  assert.equal(replies.length,1,JSON.stringify(result));
  assert.match(replies[0].text.body,/pele e o músculo platisma/);
  assert.match(replies[0].text.body,/cervicoplastia isolada:/);
  assert.match(replies[0].text.body,/não é um orçamento fechado/);
  assert.match(replies[0].text.body,/procedimentos associados precisa ser confirmado pela equipe/);
  assert.ok(sent.some(m=>m.to === '+5511900000002'));
  assert.match(replies[0].text.body,/R\$ 18 mil e R\$ 26 mil/);
});

for (const scenario of ['bundle', 'bundle_combined_price', 'bundle_alert_failure', 'bundle_semantic_veto', 'bundle_late_cache', 'bundle_cache_failure']) {
  test(`webhook answers a complete pending question block: ${scenario}`, async t => {
    const settings={YCLOUD_WEBHOOK_SECRET:WEBHOOK_SECRET,YCLOUD_API_KEY:'synthetic',
      GOOGLE_SHEETS_WEBHOOK_URL:SHEETS_URL,GOOGLE_SHEETS_WEBHOOK_SECRET:'synthetic',
      WHATSAPP_AUTOMATION_MODE:'active',WHATSAPP_INBOUND_BACKGROUND_ENABLED:'true',
      WHATSAPP_HUMAN_REPLY_GUARD_MS:'0',WHATSAPP_REPLY_DEBOUNCE_DETERMINISTIC_MS:'0',WHATSAPP_REPLY_DEBOUNCE_AI_MS:'0',
      OPENAI_API_KEY:'synthetic',WHATSAPP_ALERT_NUMBER:'+5511900000002',YCLOUD_ALERT_TEMPLATE_NAME:'synthetic_review',YCLOUD_ALERT_TEMPLATE_LANGUAGE:'pt_BR'};
    const previous=Object.fromEntries(Object.keys(settings).map(k=>[k,process.env[k]])); Object.assign(process.env,settings);
    t.after(()=>{for(const [k,v] of Object.entries(previous)){if(v===undefined)delete process.env[k];else process.env[k]=v;}});
    t.mock.method(console,'log',()=>{});
    const sent=[],order=[];let modelCalls=0;
    const texts=scenario==='bundle_combined_price' ? ['Quanto custa a consulta e o lifting cervical?'] : [
      'O pescoço é o que mais me incomoda.', 'Gostaria de saber valores de consulta. E se é possível online.',
      'Tenho convênio Unimed.', 'Preciso de relatório para reembolso.', 'E qual a média de valores para lifting?'];
    const turns=[{role:'assistant',source:'bruna',eventId:`${scenario}-opening`,at:'2026-09-26T11:20:00Z',text:'Olá! Sou a Bruna, da equipe da Dra. Amanda. Como posso ajudar?'},
      ...texts.slice(0,-1).map((text,i)=>({role:'user',source:'patient',eventId:`${scenario}-${i}`,at:new Date(Date.parse('2026-09-26T11:30:00Z')+i*45000).toISOString(),text,messageType:'text'}))];
    t.mock.method(globalThis,'fetch',async(url,options)=>{
      const data=JSON.parse(options.body);
      if(url===SHEETS_URL) {
        if (data.action === "get_patient_relationship") return permittedContact();
        if(data.action==='send_review_alert_email') {order.push('email');return new Response(JSON.stringify(scenario==='bundle_alert_failure'?{ok:false}:{ok:true,sent:true}),{status:scenario==='bundle_alert_failure'?500:200});}
        return new Response(JSON.stringify(data.action==='get_conversation_context'
          ? {ok:true,turns:scenario==='bundle_late_cache'?[]:turns,professional:'amanda',opportunityId:scenario}
          : {ok:true,updated:true,duplicate:false,routed:true,routeStatus:'resolved',professional:'amanda',opportunityId:scenario,humanTakeoverToday:false,patientRelationship:{found:false}}),{status:200});
      }
      if(url==='https://api.openai.com/v1/responses') {
        modelCalls++;const input=readBrunaUserInput(data.input);
        assert.equal(input.policyHints.deterministicReplyCode,'AMANDA-CONSULTA-BUNDLE-01');
        assert.match(input.policyHints.deterministicReplyPreview,/R\$ 500/);
        return new Response(JSON.stringify({model:'synthetic',output_text:JSON.stringify({route:'standard_reply',confidence:'high',automaticAllowed:true,urgent:false,
          professional:'amanda',procedure:scenario==='bundle_combined_price'?'lifting_cervical':'',
          replyCode:scenario==='bundle_semantic_veto'?'INSURANCE-ACCEPTANCE-01':'AMANDA-CONSULTA-BUNDLE-01',
          suggestedReply:scenario==='bundle_semantic_veto'?'O atendimento é particular.':input.policyHints.deterministicReplyPreview,reviewReason:'',
          conversationState:{activeTopic:'perguntas sobre atendimento',patientAct:'question',refersToEventId:'',lastClinicQuestion:'',lastClinicOffer:'',unresolvedQuestions:['consulta','cirurgia'],factsAlreadyProvided:[],owner:'bruna',nextExpectedAction:'responder perguntas',ambiguity:'',contextConfidence:'high'}})}),{status:200});
      }
      assert.equal(url,YCLOUD_URL,'all external calls mocked');sent.push(data);
      if(data.to==='+5511900000000')order.push('patient');
      return new Response('{"status":"accepted"}',{status:scenario==='bundle_alert_failure'?500:200});
    });
    const response=await handleYCloudWebhook(requestFor({id:`${scenario}-final`,type:'whatsapp.inbound_message.received',createTime:'2026-09-26T11:33:00Z',
      whatsappInboundMessage:{id:`${scenario}-message`,from:'+5511900000000',to:'+5511900000001',sendTime:'2026-09-26T11:33:00Z',type:'text',text:{body:texts.at(-1)}}}),{livInboundBackground:true},{registerInboundRecoveryImpl:async()=>({status:'completed'}),
      ...(scenario==='bundle_late_cache'?{refreshInboundReplyContextImpl:input=>refreshInboundReplyContext(input,{readConversationTurnsImpl:async()=>({status:'completed',turns})})}:{}),
      ...(scenario==='bundle_cache_failure'?{markLatestInboundForReplyImpl:async()=>({status:'completed'}),refreshInboundReplyContextImpl:async()=>({status:'failed'})}:{}),
    });
    const result=await response.json(); const replies=sent.filter(m=>m.to==='+5511900000000');
    if(scenario==='bundle_cache_failure'){assert.equal(modelCalls,0);assert.equal(replies.length,0);assert.equal(result.aiActiveStatus,'failed');assert.equal(result.automaticWorkFinished,false);return;}
    assert.ok(modelCalls>0,JSON.stringify(result));
    if(['bundle_alert_failure','bundle_semantic_veto'].includes(scenario)) {assert.equal(replies.length,0,JSON.stringify(result));return;}
    assert.equal(replies.length,1,JSON.stringify(result));const body=replies[0].text.body;
    assert.match(body,/R\$ 500/);
    if(scenario==='bundle_combined_price') assert.match(body,/18 mil e R\$ 26 mil/);
    else {assert.match(body,/online.*emissão do relatório/s);assert.match(body,/pescoço apenas ou também para o rosto/);assert.ok(order.indexOf('email')<order.indexOf('patient'));}
  });
}

test("a polite range acceptance supplies the approved draft and sends exactly that continuation", async (t) => {
  const settings={YCLOUD_WEBHOOK_SECRET:WEBHOOK_SECRET,YCLOUD_API_KEY:"synthetic",
    GOOGLE_SHEETS_WEBHOOK_URL:SHEETS_URL,GOOGLE_SHEETS_WEBHOOK_SECRET:"synthetic",
    WHATSAPP_AUTOMATION_MODE:"active",WHATSAPP_INBOUND_BACKGROUND_ENABLED:"true",
    WHATSAPP_HUMAN_REPLY_GUARD_MS:"0",WHATSAPP_REPLY_DEBOUNCE_DETERMINISTIC_MS:"0",
    OPENAI_API_KEY:"synthetic",WHATSAPP_ALERT_NUMBER:"+5511900000002",
    YCLOUD_ALERT_TEMPLATE_NAME:"synthetic_review",YCLOUD_ALERT_TEMPLATE_LANGUAGE:"pt_BR"};
  const previous=Object.fromEntries(Object.keys(settings).map(k=>[k,process.env[k]]));
  Object.assign(process.env,settings);
  t.after(()=>{for(const [k,v] of Object.entries(previous)){if(v===undefined)delete process.env[k];else process.env[k]=v;}});
  t.mock.method(console,"log",()=>{});
  const sent=[];
  const turns=[
    {role:"user",source:"patient",eventId:"synthetic-courtesy-origin",at:"2026-09-25T18:51:00Z",text:"Quero saber o valor do lifting facial.",messageType:"text"},
    {role:"assistant",source:"bruna",eventId:"synthetic-courtesy-offer",at:"2026-09-25T18:53:00Z",text:"Este material explica a composicao: https://draamandaschroeder.com.br/conteudos/quanto-custa-cirurgia-plastica-facial-sao-paulo/\nSe você quiser, posso te passar uma faixa geral de valores como ponto de partida.",messageType:"text"},
  ];
  t.mock.method(globalThis,"fetch",async(url,options)=>{
    const data=JSON.parse(options.body);
    if (url === SHEETS_URL && data.action === "get_patient_relationship") return permittedContact();
    if(url===SHEETS_URL)return new Response(JSON.stringify(data.action==="get_conversation_context"
      ? {ok:true,turns,professional:"amanda",opportunityId:"synthetic-courtesy"}
      : {ok:true,updated:true,duplicate:false,routed:true,routeStatus:"resolved",professional:"amanda",opportunityId:"synthetic-courtesy",humanTakeoverToday:false,patientRelationship:{found:false}}),{status:200});
    if(url==="https://api.openai.com/v1/responses"){
      const input=readBrunaUserInput(data.input);
      assert.equal(input.policyHints.deterministicReplyCode,"LIFTING-PRICE-RANGE-01","the model must receive the approved range, not generic triage");
      assert.match(input.policyHints.deterministicReplyPreview,/R\$ 26 mil.*R\$ 42 mil/);
      return new Response(JSON.stringify({model:"synthetic",output_text:JSON.stringify({route:"standard_reply",confidence:"high",automaticAllowed:true,urgent:false,professional:"amanda",procedure:"lifting_facial",replyCode:"LIFTING-PRICE-RANGE-01",suggestedReply:input.policyHints.deterministicReplyPreview,reviewReason:"lifting_price_range_direct",conversationState:{activeTopic:"faixa de lifting facial",patientAct:"answer",refersToEventId:"synthetic-courtesy-offer",lastClinicQuestion:"",lastClinicOffer:"faixa geral",unresolvedQuestions:["faixa geral"],factsAlreadyProvided:["guia de composicao"],owner:"bruna",nextExpectedAction:"responder faixa aprovada",ambiguity:"",contextConfidence:"high"}})}),{status:200});
    }
    assert.equal(url,YCLOUD_URL,"all external destinations are mocked");
    sent.push(data);return new Response('{"status":"accepted"}',{status:200});
  });
  const response=await handleYCloudWebhook(requestFor({id:"synthetic-courtesy-inbound",type:"whatsapp.inbound_message.received",createTime:"2026-09-25T18:57:00Z",whatsappInboundMessage:{id:"synthetic-courtesy-message",from:"+5511900000000",to:"+5511900000001",sendTime:"2026-09-25T18:57:00Z",type:"text",text:{body:"Por favor"}}}),{livInboundBackground:true},{registerInboundRecoveryImpl:async()=>({status:"completed"})});
  const result=await response.json();
  assert.equal(response.status,200);
  const replies=sent.filter(m=>m.to==="+5511900000000");
  assert.equal(replies.length,1,JSON.stringify(result));
  assert.match(replies[0].text.body,/R\$ 26 mil.*R\$ 42 mil/);
  assert.doesNotMatch(replies[0].text.body,/https:|qual procedimento|posso te passar|\?/i);
  assert.equal(result.approvedPriceReplySent,true);
  assert.equal(result.approvedPriceReplyKind,"lifting_range");
});

for (const scenario of ["unavailable", "cervical", "human_takeover"]) {
  test(`background price continuation preserves ${scenario} context`, async (t) => {
    const settings = {
      YCLOUD_WEBHOOK_SECRET: WEBHOOK_SECRET, YCLOUD_API_KEY: "synthetic",
      GOOGLE_SHEETS_WEBHOOK_URL: SHEETS_URL, GOOGLE_SHEETS_WEBHOOK_SECRET: "synthetic",
      WHATSAPP_AUTOMATION_MODE: "active", WHATSAPP_INBOUND_BACKGROUND_ENABLED: "true",
      WHATSAPP_HUMAN_REPLY_GUARD_MS: "0", WHATSAPP_REPLY_DEBOUNCE_DETERMINISTIC_MS: "0",
      OPENAI_API_KEY: scenario === "cervical" ? "synthetic" : "", WHATSAPP_ALERT_NUMBER: "+5511900000002",
      YCLOUD_ALERT_TEMPLATE_NAME: "synthetic_review", YCLOUD_ALERT_TEMPLATE_LANGUAGE: "pt_BR",
    };
    const previous = Object.fromEntries(Object.keys(settings).map(key => [key, process.env[key]]));
    Object.assign(process.env, settings);
    t.after(() => {
      for (const [key, value] of Object.entries(previous)) {
        if (value === undefined) delete process.env[key]; else process.env[key] = value;
      }
    });
    t.mock.method(console, "log", () => {});
    const sent = [];
    const priorTurn = {
      role: "user", source: "patient", eventId: `synthetic-${scenario}-prior`,
      at: scenario === "cervical" ? "2026-09-25T16:30:00.000Z" : "2026-09-25T17:00:00.000Z",
      text: scenario === "cervical" ? "Quero saber sobre lifting cervical com a Dra. Amanda." : "",
      messageType: scenario === "cervical" ? "text" : "unsupported",
    };
    t.mock.method(globalThis, "fetch", async (url, options) => {
      const input = JSON.parse(options.body);
      if (url === SHEETS_URL) {
        if (input.action === "get_patient_relationship") return permittedContact();
        const body = input.action === "get_conversation_context"
          ? { ok: true, turns: [priorTurn], professional: "amanda", opportunityId: `synthetic-${scenario}` }
          : { ok: true, updated: true, duplicate: false, routed: true, routeStatus: "resolved",
            professional: "amanda", opportunityId: `synthetic-${scenario}`,
            humanTakeoverToday: scenario === "human_takeover", patientRelationship: { found: false } };
        return new Response(JSON.stringify(body), { status: 200 });
      }
      if (url === "https://api.openai.com/v1/responses") {
        assert.equal(scenario, "cervical");
        return new Response(JSON.stringify({model: "synthetic", output: [{type: "message", content: [{
          type: "output_text", text: JSON.stringify({
            route: "standard_reply", confidence: "high", automaticAllowed: true, urgent: false,
            professional: "amanda", procedure: "lifting_cervical", replyCode: "LIFTING-PRICE-RANGE-01",
            suggestedReply: readBrunaUserInput(input.input).policyHints.deterministicReplyPreview, reviewReason: "lifting_price_range_direct",
            conversationState: {activeTopic: "preco do lifting cervical", patientAct: "question",
              refersToEventId: priorTurn.eventId, lastClinicQuestion: "", lastClinicOffer: "",
              unresolvedQuestions: ["valor da cirurgia"], factsAlreadyProvided: ["lifting cervical"],
              owner: "bruna", nextExpectedAction: "responder preco inicial", ambiguity: "", contextConfidence: "high"},
          }),
        }]}]}), {status: 200});
      }
      assert.equal(url, YCLOUD_URL, "all external destinations must be mocked");
      sent.push(input);
      return new Response('{"status":"accepted"}', { status: 200 });
    });
    const response = await handleYCloudWebhook(requestFor({
      id: `synthetic-${scenario}-price`, type: "whatsapp.inbound_message.received",
      createTime: "2026-09-25T17:00:06.000Z",
      whatsappInboundMessage: {
        id: `synthetic-${scenario}-message`, from: "+5511900000000", to: "+5511900000001",
        sendTime: "2026-09-25T17:00:06.000Z", type: "text", text: { body: "E o preço" },
      },
    }), { livInboundBackground: true }, {
      registerInboundRecoveryImpl: async () => ({ status: "completed" }),
    });
    const result = await response.json();
    assert.equal(response.status, 200);
    const replies = sent.filter(message => message.to === "+5511900000000");
    if (scenario === "human_takeover") {
      assert.equal(replies.length, 0);
      assert.equal(result.priceHoldingSent, false);
      return;
    }
    assert.equal(replies.length, 1, JSON.stringify(result));
    const reply = replies[0].text.body;
    assert.doesNotMatch(reply, /qual região|pálpebras, rosto/);
    if (scenario === "unavailable") {
      assert.doesNotMatch(reply, /R\$\s*\d/);
      assert.match(reply, /qual procedimento/);
      assert.doesNotMatch(reply, /cirurgia facial|papada|mensagem anterior|incomplet|reenvi/);
      assert.equal((reply.match(/\?/g) || []).length, 1);
      assert.equal(result.priceHoldingSent, true);
    } else {
      assert.equal(result.approvedPriceReplyKind, "lifting_range");
      assert.equal(result.approvedPriceReplySent, true);
      assert.match(reply, /R\$ 18 mil e R\$ 26 mil/);
      assert.doesNotMatch(reply, /qual procedimento|nome do procedimento|mensagem anterior/);
    }
  });
}

test("reprocessing an answered inbound cannot create a contradictory holding or commitment", async () => {
  const settings={YCLOUD_WEBHOOK_SECRET:WEBHOOK_SECRET,YCLOUD_API_KEY:"synthetic",GOOGLE_SHEETS_WEBHOOK_URL:SHEETS_URL,GOOGLE_SHEETS_WEBHOOK_SECRET:"synthetic",WHATSAPP_AUTOMATION_MODE:"active",OPENAI_API_KEY:"synthetic"};
  const saved=Object.fromEntries(Object.keys(settings).map(k=>[k,process.env[k]]));
  const originalFetch=globalThis.fetch, originalLog=console.log, actions=[];
  Object.assign(process.env,settings);console.log=()=>{};
  globalThis.fetch=async (url,options)=>{
    assert.equal(String(url),SHEETS_URL,"no provider or model side effect after a delivered answer");
    const data=JSON.parse(options.body);actions.push(data.action);
    return new Response(JSON.stringify({ok:true,duplicate:true,updated:true,humanTakeoverToday:false,patientRelationship:{found:false},opportunityId:"synthetic-answered",professional:"amanda",routeStatus:"resolved",routed:true}),{status:200});
  };
  try {
    const response=await handleYCloudWebhook(requestFor({id:"synthetic-answered-root",type:"whatsapp.inbound_message.received",createTime:"2026-09-20T15:00:00Z",whatsappInboundMessage:{id:"synthetic-answered-message",from:"+5511900000000",to:"+5511900000001",sendTime:"2026-09-20T15:00:00Z",type:"text",text:{body:"Pode me passar a faixa de valor do lifting facial"}}}),{}, {readOutboundReplyStatusImpl:async()=>"sent"});
    const body=await response.json();
    assert.equal(response.status,200);
    assert.equal(body.priceHoldingQueued,false);
    assert.equal(body.commitmentSyncStatus,"skipped");
    assert.equal(body.aiActiveQueued,false);
    assert.ok(!actions.includes("record_patient_commitment"));
  } finally {
    globalThis.fetch=originalFetch;console.log=originalLog;
    for(const [k,v] of Object.entries(saved)) {if(v===undefined) delete process.env[k];else process.env[k]=v;}
  }
});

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

test("a first lifting price question receives the approved range without an alert", async () => {
  const environmentKeys = [
    "YCLOUD_WEBHOOK_SECRET",
    "YCLOUD_API_KEY",
    "GOOGLE_SHEETS_WEBHOOK_URL",
    "GOOGLE_SHEETS_WEBHOOK_SECRET",
    "OPENAI_API_KEY",
    "WHATSAPP_ALERT_NUMBER",
    "YCLOUD_ALERT_TEMPLATE_NAME",
    "YCLOUD_ALERT_TEMPLATE_LANGUAGE",
    "WHATSAPP_AUTOMATION_MODE",
    "HUMAN_RESUME_TIME_ZONE",
    "HUMAN_RESUME_START_HOUR",
    "HUMAN_RESUME_END_HOUR",
  ];
  const savedEnvironment = Object.fromEntries(
    environmentKeys.map((key) => [key, process.env[key]]),
  );
  const originalFetch = globalThis.fetch;
  const originalLog = console.log;
  const requests = [];
  const pending = [];
  const observations = [];

  Object.assign(process.env, {
    YCLOUD_WEBHOOK_SECRET: WEBHOOK_SECRET,
    YCLOUD_API_KEY: "ycloud-test-key",
    GOOGLE_SHEETS_WEBHOOK_URL: SHEETS_URL,
    GOOGLE_SHEETS_WEBHOOK_SECRET: "sheets-test-secret",
    OPENAI_API_KEY: "openai-test-key",
    WHATSAPP_ALERT_NUMBER: "+5511967743374",
    YCLOUD_ALERT_TEMPLATE_NAME: "alerta_revisao_liv_v1",
    YCLOUD_ALERT_TEMPLATE_LANGUAGE: "pt_BR",
    WHATSAPP_AUTOMATION_MODE: "active",
    HUMAN_RESUME_TIME_ZONE: "America/Sao_Paulo",
    HUMAN_RESUME_START_HOUR: "8",
    HUMAN_RESUME_END_HOUR: "20",
  });
  console.log = () => {};
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options });

    if (url === SHEETS_URL) {
      if (JSON.parse(options.body).action === "get_patient_relationship") return permittedContact();
      return new Response(
        JSON.stringify({
          ok: true,
          inserted: true,
          updated: false,
          duplicate: false,
          humanTakeoverToday: false,
          patientRelationship: { found: false },
          opportunityId: "opp-daytime-price",
          professional: "amanda",
          routeStatus: "resolved",
          routed: true,
        }),
        { status: 200 },
      );
    }

    if (url === "https://api.openai.com/v1/responses") {
      return new Response(
        JSON.stringify({
          model: "test-model",
          output: [
            {
              type: "message",
              content: [
                {
                  type: "output_text",
                  text: JSON.stringify({
                    route: "standard_reply",
                    confidence: "high",
                    automaticAllowed: true,
                    urgent: false,
                    professional: "amanda",
                    procedure: "lifting_facial",
                    replyCode: "LIFTING-PRICE-RANGE-01",
                    suggestedReply: readBrunaUserInput(JSON.parse(options.body).input).policyHints.deterministicReplyPreview,
                    reviewReason: "lifting_price_range_direct",
                    conversationState: {
                      activeTopic: "preço do lifting facial",
                      patientAct: "question",
                      refersToEventId: "",
                      lastClinicQuestion: "",
                      lastClinicOffer: "",
                      unresolvedQuestions: ["valor da cirurgia"],
                      factsAlreadyProvided: [],
                      owner: "bruna",
                      nextExpectedAction: "responder preço inicial",
                      ambiguity: "",
                      contextConfidence: "high",
                    },
                  }),
                },
              ],
            },
          ],
        }),
        { status: 200 },
      );
    }

    if (url === YCLOUD_URL) {
      return new Response('{"status":"accepted"}', {
        status: 200,
      });
    }

    throw new Error(`unexpected destination: ${url}`);
  };

  try {
    const response = await withClaimObserver((args,result)=>{
      assert.equal(result.status,"completed");assert.ok(requests.some(r=>r.url===YCLOUD_URL));observations.push(result.body);
    },()=>webhook(
      requestFor({
        id: "daytime-price-event",
        type: "whatsapp.inbound_message.received",
        createTime: "2026-07-29T11:10:00.000Z",
        whatsappInboundMessage: {
          id: "daytime-price-message",
          from: "+5511900000000",
          to: "+5511961957144",
          sendTime: "2026-07-29T11:10:00.000Z",
          type: "text",
          customerProfile: { name: "Van" },
          text: {
            body: "Quanto custa o lifting facial?",
          },
        },
      }),
      { waitUntil: (promise) => pending.push(promise) },
    ));
    const body = await response.json();
    await Promise.all(pending);
    assert.equal(observations.length,1,"Send path finished before running verifier");

    assert.equal(response.status, 200);
    assert.equal(body.reviewAlertQueued, false);
    assert.equal(body.priceHoldingQueued, false);
    assert.equal(body.priceHoldingSent, false);
    assert.equal(body.approvedPriceReplyKind, "lifting_range");
    assert.equal(body.approvedPriceReplyQueued, true);
    assert.equal(body.approvedPriceReplySent, true);
    assert.equal(body.aiActiveQueued, true);
    assert.equal(body.directLiftingPriceQueued, true);
    assert.equal(body.directLiftingPriceSent, true);
    assert.equal(body.overnightHandoffQueued, false);

    const ycloudRequests = requests.filter(
      (request) => request.url === YCLOUD_URL,
    );
    assert.equal(ycloudRequests.length, 1);

    const messages = ycloudRequests.map(
      (request) => JSON.parse(request.options.body),
    );
    const patientRequest = messages.find(
      (request) => request.to === "+5511900000000",
    );
    assert.equal(patientRequest.type, "text");
    assert.match(patientRequest.text.body, /R\$ 26 mil e R\$ 42 mil/);
    assert.equal(
      (patientRequest.text.body.match(/https?:\/\//g) || []).length,
      0,
    );
    assert.match(patientRequest.text.body, /Eu sou a Bruna/);
    assert.doesNotMatch(
      patientRequest.text.body,
      /[\u200B-\u200D\u2060\uFEFF]/,
    );
    assert.match(patientRequest.text.body, /estimativa fica entre R\$ 26 mil e R\$ 42 mil/);
    assert.match(patientRequest.text.body, /referência do valor global, não é um orçamento fechado/);
    assert.match(patientRequest.text.body, /total depende do plano cirúrgico e do hospital escolhido/);
    assert.match(patientRequest.text.body, /Após a avaliação com a Dra\. Amanda, o orçamento detalha os custos/);
    assert.match(patientRequest.text.body, /Se quiser, me conta o que te fez pensar no lifting facial\.$/);
    assert.doesNotMatch(patientRequest.text.body, /agend|horário|quais dias|só do rosto/i);
    assert.equal((patientRequest.text.body.match(/\?/g) || []).length, 0);
    assert.doesNotMatch(patientRequest.text.body, /o que mais te incomoda/i);
    assert.match(patientRequest.text.body, /plano cirúrgico.*hospital.*anestesia.*materiais/i);
    assert.doesNotMatch(patientRequest.text.body, /posso te passar uma faixa/is);
    assert.ok(Array.from(patientRequest.text.body).length <= 650);
    assert.doesNotMatch(
      patientRequest.text.body,
      /Se quiser, posso te explicar o que costuma aproximar/,
    );
  } finally {
    globalThis.fetch = originalFetch;
    console.log = originalLog;

    for (const [key, value] of Object.entries(savedEnvironment)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("an accepted otoplasty range offer is delivered once through the full webhook", async () => {
  const environmentKeys = [
    "YCLOUD_WEBHOOK_SECRET",
    "YCLOUD_API_KEY",
    "GOOGLE_SHEETS_WEBHOOK_URL",
    "GOOGLE_SHEETS_WEBHOOK_SECRET",
    "OPENAI_API_KEY",
    "WHATSAPP_ALERT_NUMBER",
    "YCLOUD_ALERT_TEMPLATE_NAME",
    "YCLOUD_ALERT_TEMPLATE_LANGUAGE",
    "WHATSAPP_AUTOMATION_MODE",
    "HUMAN_RESUME_TIME_ZONE",
    "HUMAN_RESUME_START_HOUR",
    "HUMAN_RESUME_END_HOUR",
  ];
  const savedEnvironment = Object.fromEntries(
    environmentKeys.map((key) => [key, process.env[key]]),
  );
  const originalFetch = globalThis.fetch;
  const originalLog = console.log;
  const requests = [];
  const pending = [];

  Object.assign(process.env, {
    YCLOUD_WEBHOOK_SECRET: WEBHOOK_SECRET,
    YCLOUD_API_KEY: "ycloud-test-key",
    GOOGLE_SHEETS_WEBHOOK_URL: SHEETS_URL,
    GOOGLE_SHEETS_WEBHOOK_SECRET: "sheets-test-secret",
    OPENAI_API_KEY: "openai-test-key",
    WHATSAPP_ALERT_NUMBER: "+5511967743374",
    YCLOUD_ALERT_TEMPLATE_NAME: "alerta_revisao_liv_v1",
    YCLOUD_ALERT_TEMPLATE_LANGUAGE: "pt_BR",
    WHATSAPP_AUTOMATION_MODE: "active",
    HUMAN_RESUME_TIME_ZONE: "America/Sao_Paulo",
    HUMAN_RESUME_START_HOUR: "8",
    HUMAN_RESUME_END_HOUR: "20",
  });
  console.log = () => {};
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options });

    if (url === SHEETS_URL) {
      const input = JSON.parse(options.body);
      if (input.action === "get_patient_relationship") return permittedContact();
      if (input.action === "get_conversation_context") {
        return new Response(
          JSON.stringify({
            ok: true,
            opportunityId: "opp-otoplasty-price",
            professional: "amanda",
            turns: [
              {
                role: "user",
                source: "patient",
                text: "Tenho interesse em otoplastia em adultos.",
                eventId: "otoplasty-prefill",
                at: "2026-08-19T19:53:00.000Z",
              },
              {
                role: "assistant",
                source: "bruna",
                text: "Entendo — é natural querer saber o valor antes de decidir. Como cada cirurgia é planejada de forma individual, a Dra. Amanda confirma o valor exato após a avaliação. Este conteúdo explica o orçamento: https://draamandaschroeder.com.br/conteudos/quanto-custa-cirurgia-plastica-facial-sao-paulo/ Se você quiser, posso te passar uma faixa geral como referência inicial.",
                eventId: "otoplasty-initial-price",
                at: "2026-08-19T19:59:00.000Z",
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (input.action === "append_lead") {
        return new Response(
          JSON.stringify({
            ok: true,
            inserted: false,
            updated: true,
            duplicate: false,
            humanTakeoverToday: false,
            patientRelationship: {
              found: true,
              state: "engaged_lead",
              procedureTopic: "otoplastia",
            },
            opportunityId: "opp-otoplasty-price",
            professional: "amanda",
            routeStatus: "resolved",
            routed: true,
          }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({ ok: true, duplicate: false }),
        { status: 200 },
      );
    }

    if (url === "https://api.openai.com/v1/responses") {
      return new Response(
        JSON.stringify({
          model: "test-model",
          output: [
            {
              type: "message",
              content: [
                {
                  type: "output_text",
                  text: JSON.stringify({
                    route: "standard_reply",
                    confidence: "high",
                    automaticAllowed: true,
                    urgent: false,
                    professional: "amanda",
                    procedure: "otoplastia",
                    replyCode: "OTOPLASTY-PRICE-RANGE-01",
                    suggestedReply: "A paciente aceitou a faixa oferecida.",
                    reviewReason: "otoplasty_price_range_direct",
                    conversationState: {
                      activeTopic: "preço da otoplastia",
                      patientAct: "acceptance",
                      refersToEventId: "otoplasty-initial-price",
                      lastClinicQuestion: "",
                      lastClinicOffer: "faixa geral como referência inicial",
                      unresolvedQuestions: ["faixa da otoplastia"],
                      factsAlreadyProvided: ["guia de composição do orçamento"],
                      owner: "bruna",
                      nextExpectedAction: "informar faixa aprovada",
                      ambiguity: "",
                      contextConfidence: "high",
                    },
                  }),
                },
              ],
            },
          ],
        }),
        { status: 200 },
      );
    }

    if (url === YCLOUD_URL) {
      return new Response('{"status":"accepted"}', { status: 200 });
    }

    throw new Error(`unexpected destination: ${url}`);
  };

  try {
    const response = await webhook(
      requestFor({
        id: "otoplasty-range-event",
        type: "whatsapp.inbound_message.received",
        createTime: "2026-08-19T20:00:00.000Z",
        whatsappInboundMessage: {
          id: "otoplasty-range-message",
          from: "+5511900000001",
          to: "+5511961957144",
          sendTime: "2026-08-19T20:00:00.000Z",
          type: "text",
          customerProfile: { name: "Maria" },
          text: { body: "Pode me passar a faixa, sim" },
        },
      }),
      { waitUntil: (promise) => pending.push(promise) },
    );
    const body = await response.json();
    await Promise.all(pending);

    assert.equal(response.status, 200);
    assert.equal(body.approvedPriceReplyKind, "otoplasty_range");
    assert.equal(body.approvedPriceReplyQueued, true);
    assert.equal(body.approvedPriceReplySent, true);
    assert.equal(body.directOtoplastyPriceQueued, true);
    assert.equal(body.directOtoplastyPriceSent, true);
    assert.equal(body.directLiftingPriceSent, false);
    assert.equal(body.reviewAlertQueued, false);

    const patientRequests = requests
      .filter((request) => request.url === YCLOUD_URL)
      .map((request) => JSON.parse(request.options.body))
      .filter((request) => request.to === "+5511900000001");
    assert.equal(patientRequests.length, 1);
    assert.match(
      patientRequests[0].text.body,
      /otoplastia tem uma referência entre R\$ 8 mil e R\$ 14 mil/i,
    );
    assert.match(patientRequests[0].text.body, /valor individual é definido após avaliação/i);
    assert.match(patientRequests[0].text.body, /plano cirúrgico, a equipe, o hospital, a anestesia e os materiais/i);
    assert.equal((patientRequests[0].text.body.match(/https?:\/\//g) || []).length, 0);
    assert.equal((patientRequests[0].text.body.match(/\?/g) || []).length, 0);
  } finally {
    globalThis.fetch = originalFetch;
    console.log = originalLog;

    for (const [key, value] of Object.entries(savedEnvironment)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("an acknowledgement of a pending human price return stays silent without AI or a duplicate alert", async () => {
  const environmentKeys = [
    "YCLOUD_WEBHOOK_SECRET",
    "YCLOUD_API_KEY",
    "GOOGLE_SHEETS_WEBHOOK_URL",
    "GOOGLE_SHEETS_WEBHOOK_SECRET",
    "OPENAI_API_KEY",
    "WHATSAPP_ALERT_NUMBER",
    "YCLOUD_ALERT_TEMPLATE_NAME",
    "YCLOUD_ALERT_TEMPLATE_LANGUAGE",
    "WHATSAPP_AUTOMATION_MODE",
  ];
  const savedEnvironment = Object.fromEntries(
    environmentKeys.map((key) => [key, process.env[key]]),
  );
  const originalFetch = globalThis.fetch;
  const originalLog = console.log;
  const requests = [];
  const pending = [];

  Object.assign(process.env, {
    YCLOUD_WEBHOOK_SECRET: WEBHOOK_SECRET,
    YCLOUD_API_KEY: "ycloud-test-key",
    GOOGLE_SHEETS_WEBHOOK_URL: SHEETS_URL,
    GOOGLE_SHEETS_WEBHOOK_SECRET: "sheets-test-secret",
    OPENAI_API_KEY: "openai-test-key",
    WHATSAPP_ALERT_NUMBER: "+5511967743374",
    YCLOUD_ALERT_TEMPLATE_NAME: "alerta_revisao_liv_v1",
    YCLOUD_ALERT_TEMPLATE_LANGUAGE: "pt_BR",
    WHATSAPP_AUTOMATION_MODE: "active",
  });
  console.log = () => {};
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options });

    if (url === SHEETS_URL) {
      const input = JSON.parse(options.body);
      if (input.action === "append_lead") {
        return new Response(JSON.stringify({
          ok: true,
          inserted: false,
          updated: true,
          duplicate: false,
          humanTakeoverToday: false,
          pendingCommitments: [{
            eventId: "original-price-review",
            kind: "procedure_price",
            summary: "Conferir a faixa atual e responder manualmente.",
            owner: "Amanda/equipe",
            dueAt: "2026-08-29T18:00:00.000Z",
            status: "pending",
          }],
          patientRelationship: {
            found: false,
            state: "engaged_lead",
          },
          opportunityId: "opp-pending-price",
          professional: "amanda",
          routeStatus: "resolved",
          routed: true,
        }), { status: 200 });
      }
      if (input.action === "get_conversation_context") {
        return new Response(JSON.stringify({
          ok: true,
          opportunityId: "opp-pending-price",
          professional: "amanda",
          turns: [{
            role: "assistant",
            source: "bruna",
            text: "Vou confirmar a faixa atual com a equipe e te retorno por aqui.",
            eventId: "original-price-holding",
            at: "2026-08-29T13:58:00.000Z",
          }],
          pendingCommitments: [{
            eventId: "original-price-review",
            kind: "procedure_price",
            summary: "Conferir a faixa atual e responder manualmente.",
            status: "pending",
          }],
        }), { status: 200 });
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }

    if (
      url === "https://api.openai.com/v1/responses" ||
      url === YCLOUD_URL
    ) {
      throw new Error(`unexpected patient-side request: ${url}`);
    }

    throw new Error(`unexpected destination: ${url}`);
  };

  try {
    const response = await webhook(
      requestFor({
        id: "pending-price-ack-event",
        type: "whatsapp.inbound_message.received",
        createTime: "2026-08-29T14:00:00.000Z",
        whatsappInboundMessage: {
          id: "pending-price-ack-message",
          from: "+5511900000099",
          to: "+5511961957144",
          sendTime: "2026-08-29T14:00:00.000Z",
          type: "text",
          customerProfile: { name: "Karina" },
          text: { body: "Tudo bem, aguardo o retorno" },
        },
      }),
      { waitUntil: (promise) => pending.push(promise) },
    );
    const body = await response.json();
    await Promise.all(pending);

    assert.equal(response.status, 200);
    assert.equal(body.conversationAction.action, "wait_team");
    assert.equal(
      body.conversationAction.reason,
      "pending_human_commitment_acknowledged",
    );
    assert.equal(body.conversationAction.unresolvedRequest, false);
    assert.equal(body.reviewAlertQueued, false);
    assert.equal(body.priceHoldingQueued, false);
    assert.equal(body.patientReplyQueued, false);
    assert.equal(body.aiActiveQueued, false);
    assert.equal(body.aiAssessmentOnlyQueued, false);
    assert.equal(body.semanticAssessmentAttempted, false);
    assert.equal(body.commitmentSyncStatus, "skipped");
    assert.equal(
      requests.some((request) => request.url === YCLOUD_URL),
      false,
    );
    assert.equal(
      requests.some(
        (request) => request.url === "https://api.openai.com/v1/responses",
      ),
      false,
    );
  } finally {
    globalThis.fetch = originalFetch;
    console.log = originalLog;

    for (const [key, value] of Object.entries(savedEnvironment)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("first-contact price deadline reaches the WhatsApp adapter exactly once through the signed webhook",async t=>{
  const settings={YCLOUD_WEBHOOK_SECRET:WEBHOOK_SECRET,YCLOUD_API_KEY:"synthetic",GOOGLE_SHEETS_WEBHOOK_SECRET:"synthetic",
    GOOGLE_SHEETS_WEBHOOK_URL:SHEETS_URL,OPENAI_API_KEY:"synthetic",WHATSAPP_FULL_HISTORY_ENABLED:"true",
    WHATSAPP_APPROVED_PRICE_TIMEOUT_ENABLED:"true",WHATSAPP_AUTOMATION_MODE:"active",WHATSAPP_REPLY_DEBOUNCE_AI_MS:"0",
    WHATSAPP_HUMAN_REPLY_GUARD_MS:"500",NETLIFY_BLOBS_CONTEXT:Buffer.from(JSON.stringify({siteID:"test",token:"synthetic",
      edgeURL:"https://blobs.example.test",uncachedEdgeURL:"https://blobs.example.test"})).toString("base64")};
  const previous=Object.fromEntries(Object.keys(settings).map(key=>[key,process.env[key]]));Object.assign(process.env,settings);
  t.after(()=>{for(const [key,value] of Object.entries(previous)){if(value===undefined)delete process.env[key];else process.env[key]=value;}});
  const logs=[],sent=[],pending=[],entries=new Map();let version=0,calls=0;
  t.mock.method(console,"log",line=>logs.push(String(line)));
  t.mock.method(globalThis,"fetch",async(url,options={})=>{
    if(String(url).startsWith("https://blobs.example.test/")){
      const key=new URL(url).pathname,entry=entries.get(key),headers=new Headers(options.headers);
      if(options.method.toUpperCase()==="PUT"){
        if((headers.has("if-none-match")&&entry)||(headers.has("if-match")&&headers.get("if-match")!==entry?.etag))return new Response(null,{status:412});
        const etag=String(++version);entries.set(key,{body:await new Response(options.body).text(),etag});
        return new Response(null,{headers:{etag}});
      }
      if(options.method.toUpperCase()==="DELETE"){entries.delete(key);return new Response(null,{status:204});}
      return entry?new Response(entry.body,{headers:{etag:entry.etag}}):new Response(null,{status:404});
    }
    if(url===SHEETS_URL){
      const data=JSON.parse(options.body);
      if (data.action === "get_patient_relationship") return permittedContact();
      return Response.json({ok:true,inserted:true,updated:false,routed:true,routeStatus:"resolved",professional:"amanda",
        opportunityId:"synthetic-op",humanTakeoverToday:false,pendingCommitments:[],patientRelationship:{found:false},
        ...(data.action==="get_conversation_context"?{historyMode:"full",turns:[],coverage:{availableTurns:0,
          returnedTurns:0,omittedTurns:0,excludedUnlinkedHumanTurns:0,excludedUnlinkedLedgerTurns:0}}:{})});
    }
    if(url==="https://api.openai.com/v1/responses"){
      calls++;return new Promise((_,reject)=>options.signal.addEventListener("abort",()=>reject(options.signal.reason),{once:true}));
    }
    assert.equal(url,YCLOUD_URL);sent.push(JSON.parse(options.body));return Response.json({status:"accepted"});
  });
  const at="2026-07-29T14:10:00Z",text="Quanto custa o lifting facial?";
  await webhook(requestFor({id:"timeout-first",type:"whatsapp.inbound_message.received",createTime:at,
    whatsappInboundMessage:{id:"timeout-message",from:"+5511900000000",to:"+5511961957144",sendTime:at,
      type:"text",text:{body:text}}}),{waitUntil:job=>pending.push(job)});
  await Promise.all(pending);
  assert.equal(calls,1,logs.join("\n"));
  assert.equal(sent.length,1,logs.join("\n"));
  const {buildSurgicalPriceSuggestedReply}=await import("./surgical-price-review.mjs");
  assert.equal(sent[0].text.body,buildSurgicalPriceSuggestedReply({procedure:"lifting_facial",currentText:text,directToPatient:true}));
  assert.ok(logs.some(line=>line.includes("approved_price_timeout")&&line.includes("selected")));
  assert.ok(logs.some(line=>line.includes("approved_price_timeout")&&line.includes("delivery_result")));
  assert.ok(logs.some(line=>line.includes("openai_active_failed")&&line.includes("timeout")));
  assert.ok(!logs.some(line=>line.includes("openai_active_completed")||line.includes(text)||line.includes(sent[0].text.body)));
});

const danielReturnQuestion = "Preciso repetir meus exames antes do retorno com o Dr. Daniel?";
const returnDayQuestion = "Qual dia costuma funcionar melhor para o seu retorno?";
for (const scenario of [
  {name:"sem dia", text:danielReturnQuestion, expected:returnDayQuestion},
  {name:"retorno já marcado", text:danielReturnQuestion + " Meu retorno já está marcado para terça.", scheduled:true},
  {name:"retorno marcado no histórico", earlier:"Agendei meu retorno com o Dr. Daniel para terça.", text:danielReturnQuestion, scheduled:true},
  {name:"retorno ainda não marcado", text:danielReturnQuestion + " Meu retorno ainda não está marcado.", expected:returnDayQuestion},
  {name:"dia no pedido", text:danielReturnQuestion + " Consigo terça à tarde.", expected:"terça à tarde"},
  {name:"dia no histórico", earlier:"Para o retorno com o Dr. Daniel, consigo quinta pela manhã.", text:danielReturnQuestion, expected:"quinta pela manhã"},
  {name:"dia do exame", text:"Fiz exames na terça. Preciso repetir antes do retorno com o Dr. Daniel?", expected:returnDayQuestion},
  {name:"data numérica", text:danielReturnQuestion + " Posso dia 15/12.", expected:"dia 15/12"},
  {name:"preferência atual substitui anterior", earlier:"Consigo segunda.", text:danielReturnQuestion + " Prefiro sexta à tarde.", expected:"sexta à tarde"},
  {name:"horário da outra profissional", earlier:"Para a consulta com a Dra. Amanda, consigo quinta pela manhã.", text:danielReturnQuestion, expected:returnDayQuestion},
  {name:"dia em resposta à agenda da outra profissional", previousTopic:"Quer consultar os horários da Dra. Amanda?", earlier:"Consigo terça à tarde.", text:danielReturnQuestion, expected:returnDayQuestion},
  {name:"resposta à pergunta de dia", previousReply:"Encaminhei à equipe sua dúvida sobre os exames para o Dr. Daniel confirmar. " + returnDayQuestion, text:"Terça à tarde.", expected:"terça à tarde"},
  {name:"falha no encaminhamento", text:danielReturnQuestion, fail:true},
  {name:"cuidado em curso", text:danielReturnQuestion, protected:true},
  {name:"primeira consulta", text:"Quero uma primeira consulta com o Dr. Daniel.", firstVisit:true},
]) {
  test("retorno Daniel no webhook: " + scenario.name, async t => {
    const settings = {
      YCLOUD_WEBHOOK_SECRET:WEBHOOK_SECRET, YCLOUD_API_KEY:"synthetic",
      GOOGLE_SHEETS_WEBHOOK_URL:SHEETS_URL, GOOGLE_SHEETS_WEBHOOK_SECRET:"synthetic",
      WHATSAPP_AUTOMATION_MODE:"active", WHATSAPP_INBOUND_BACKGROUND_ENABLED:"true",
      WHATSAPP_HUMAN_REPLY_GUARD_MS:"0", WHATSAPP_REPLY_DEBOUNCE_DETERMINISTIC_MS:"0",
      WHATSAPP_ALERT_NUMBER:"+5511900000002", YCLOUD_ALERT_TEMPLATE_NAME:"synthetic_review",
      YCLOUD_ALERT_TEMPLATE_LANGUAGE:"pt_BR", OPENAI_API_KEY:"",
    };
    const saved = Object.fromEntries(Object.keys(settings).map(key => [key, process.env[key]]));
    Object.assign(process.env,settings);
    t.after(() => {for (const [key,value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }});
    t.mock.method(console,"log",()=>{});
    const turns = [];
    if (scenario.previousTopic) turns.push({role:"assistant",source:"bruna",text:scenario.previousTopic,eventId:"amanda",at:"2026-12-10T15:59:00Z"});
    if (scenario.earlier) turns.push({role:"user",source:"patient",text:scenario.earlier,eventId:"day",at:"2026-12-10T16:00:00Z"});
    if (scenario.previousReply) turns.push({role:"assistant",source:"bruna",text:scenario.previousReply,eventId:"previous:bruna",at:"2026-12-10T16:00:00Z"});
    const order = [], replies = [], alerts = [];
    t.mock.method(globalThis,"fetch",async (url,options) => {
      const data = JSON.parse(options.body);
      if (url === SHEETS_URL) {
        if (data.action === "get_patient_relationship") return permittedContact();
        if (data.action === "send_review_alert_email") {
          if (!scenario.fail) { order.push("alert"); alerts.push(data.alert.messageText); }
          return Response.json({ok:!scenario.fail,sent:!scenario.fail},{status:scenario.fail?503:200});
        }
        return Response.json({ok:true,updated:true,routed:true,routeStatus:"resolved",professional:"daniel",
          opportunityId:"test-daniel",humanTakeoverToday:false, turns,
          patientRelationship:scenario.protected?{state:"consultation_completed",found:true}:{found:false}});
      }
      assert.equal(url,YCLOUD_URL);
      if (data.to === settings.WHATSAPP_ALERT_NUMBER) {
        assert.ok(scenario.fail, "WhatsApp somente se faltar o e-mail de rotina");
        order.push("alert"); alerts.push(JSON.stringify(data));
        return Response.json({status:scenario.fail?"failed":"accepted"},{status:scenario.fail?503:200});
      }
      order.push("patient"); replies.push(data.text.body);
      return Response.json({status:"accepted"});
    });
    const at = "2026-12-10T16:02:00Z";
    const response = await handleYCloudWebhook(requestFor({id:"test-return",type:"whatsapp.inbound_message.received",createTime:at,
      whatsappInboundMessage:{id:"test-return-message",from:"+5511900000000",to:"+5511900000001",sendTime:at,type:"text",text:{body:scenario.text}}}),
      {livInboundBackground:true},{registerInboundRecoveryImpl:async()=>({status:"completed"})});
    const result = await response.json();
    assert.equal(alerts.length,1,JSON.stringify(result));
    if (scenario.firstVisit) {
      assert.doesNotMatch(alerts[0],/necessidade de exames/);
      assert.equal(replies.length,1);
      assert.match(replies[0],/procura pela cardiologia/);
      return;
    }
    assert.match(alerts[0],/Confirmar com o Dr. Daniel a necessidade de exames/);
    if (scenario.scheduled) {
      assert.deepEqual(order, ["alert", "patient"]);
      assert.match(alerts[0], /já marcou o retorno.*terça/);
      assert.match(replies[0], /confirmar com o Dr. Daniel/);
      assert.doesNotMatch(replies[0], /\?|opções|agendado|confirmado/);
      return;
    }
    if (scenario.fail || scenario.protected) {
      assert.equal(replies.length,0);
      if (scenario.fail) assert.equal(result.automaticWorkFinished,false);
    } else {
      assert.deepEqual(order,["alert","patient"],JSON.stringify(result));
      assert.ok(replies[0].includes(scenario.expected),replies[0]);
      assert.equal(replies[0].includes("?"),scenario.expected === returnDayQuestion);
      if (scenario.expected !== returnDayQuestion) assert.ok(alerts[0].toLowerCase().includes(scenario.expected));
    }
  });
}
