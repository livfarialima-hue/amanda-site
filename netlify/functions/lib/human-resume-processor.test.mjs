import assert from "node:assert/strict";
import test from "node:test";
import { processHumanResumeJob } from "../human-resume.mjs";
import { HUMAN_RESUME_HOLDING_MESSAGE } from "./human-resume-policy.mjs";
import { priceSubjectQuestion } from "./patient-turn-context.mjs";

const NOW = Date.parse("2026-07-28T15:30:00.000Z");
const NIGHT_NOW = Date.parse("2026-07-29T00:31:00.000Z");
const EXTREME_NIGHT_NOW = Date.parse("2026-07-29T04:31:00.000Z");
const ACTIVE_ENV = {
  WHATSAPP_AUTOMATION_MODE: "active",
  HUMAN_RESUME_TIME_ZONE: "America/Sao_Paulo",
  HUMAN_RESUME_START_HOUR: "8",
  HUMAN_RESUME_END_HOUR: "20",
  OPENAI_API_KEY: "test-key",
};
const INITIAL_PRICE_REPLY =
  "Os valores cirúrgicos são definidos individualmente após a avaliação e o planejamento. Veja o que compõe o valor: https://draamandaschroeder.com.br/conteudos/quanto-custa-lifting-facial-sao-paulo/";

for (const text of ["Ainda não", "Estou precisando um pouco mais", "Também"]) {
  test(`queued resumption respects patient decision pause without a model, receipt or alert: ${text}`, async () => {
    const deps = dependencies();
    deps.runOpenAIShadowImpl = async () => assert.fail("pause must not request another reply");
    const history = [{ role: "assistant", source: "equipe_humana", text: "Gostaria de verificar datas para agendamento?" }];
    if (text !== "Ainda não") history.push({ role: "user", text: "Ainda não" });
    if (text === "Também") history.push({ role: "assistant", source: "bruna", text: "Quer mais tempo para decidir ou mais informações?" });
    const result = await processHumanResumeJob(job({ text, recentConversation: history }), { env: ACTIVE_ENV, now: NOW, ...deps });
    assert.equal(result.status, "no_action");
    assert.equal(deps.patientMessages.length, 0);
    assert.equal(deps.alerts.length, 0);
    assert.equal(deps.completions.length, 1);
  });
}

for (const messageType of ["unsupported", "audio", "image"]) {
  test(`known supplier with unavailable ${messageType} has no receipt, alert or model call`, async () => {
    const deps = dependencies();
    deps.runOpenAIShadowImpl = async () => { assert.fail("known commercial context needs no model or response"); };
    const result = await processHumanResumeJob(job({text:"", messageType, recentConversation:[
      {role:"user",source:"paciente",text:"Sou Ana, da Empresa Exemplo. Ajudamos clínicas a vender mais e gostaria de apresentar nossos serviços.",at:"2026-07-01T12:00:00Z"},
    ]}),{env:ACTIVE_ENV,now:NOW,...deps});
    assert.equal(deps.patientMessages.length,0,JSON.stringify(result));
    assert.equal(deps.alerts.length,0,JSON.stringify(result));
  });
}

for (const scenario of ['approved', 'invalid_amount', 'semantic_veto', 'new_human']) {
  test(`consultation price after human outreach uses the canonical preview: ${scenario}`, async () => {
    const deps = dependencies();
    let preview = '';
    deps.runOpenAIShadowImpl = async input => {
      preview = input.policyHints.deterministicReplyPreview;
      assert.equal(input.policyHints.deterministicReplyCode, 'AMANDA-CONSULTA-INFO-01');
      assert.match(preview, /A consulta presencial com a Dra\. Amanda custa R\$ 500\./);
      assert.doesNotMatch(preview, /Quais dias|Sou a Bruna|Na avaliação/);
      return {status:'completed', decision:{route:scenario === 'semantic_veto' ? 'human_review' : 'standard_reply',
        confidence:'high', automaticAllowed:scenario !== 'semantic_veto', urgent:false, professional:'amanda',
        procedure:'lifting_facial', replyCode:'AMANDA-CONSULTA-INFO-01', replyWording:'contextual',
        suggestedReply:scenario === 'invalid_amount' ? 'A avaliação custa R$ 700.' : preview,
        reviewReason:scenario === 'semantic_veto' ? 'needs_human_review' : ''}};
    };
    if (scenario === 'new_human') deps.readConversationTurnsImpl = async () => ({status:'completed', turns:[
      {role:'assistant', source:'equipe_humana', text:'Já respondi à dúvida.', at:'2026-07-28T15:20:00Z'},
    ]});
    const result = await processHumanResumeJob(job({text:'Quanto custa a avaliação de vocês?', recentConversation:[
      {role:'assistant', source:'equipe_humana', text:'Na consulta, a Dra. Amanda avalia o rosto e explica as possibilidades. Ficou alguma dúvida sobre a avaliação?', at:'2026-07-28T14:50:00Z'},
    ]}), {env:ACTIVE_ENV, now:NOW, ...deps});
    if (scenario === 'semantic_veto') {
      assert.equal(result.status, 'waiting_human');
      assert.ok(deps.alerts.length > 0);
      assert.ok(deps.patientMessages.every(message => !/R\$/.test(message.body)));
      return;
    }
    if (scenario === 'new_human') {
      assert.equal(deps.patientMessages.length, 0, JSON.stringify(result));
      return;
    }
    assert.equal(deps.patientMessages.length, 1, JSON.stringify(result));
    assert.equal(deps.patientMessages[0].body, preview);
    assert.doesNotMatch(deps.patientMessages[0].body, /R\$ 700/);
    assert.equal(deps.alerts.length, 0);
    assert.equal(result.status, 'bruna_resumed');
  });
}

test('resumed teleconsultation price uses the approved bundle without creating human pending work',async()=>{
  const deps=dependencies();
  deps.runOpenAIShadowImpl=async payload=>({status:'completed',decision:{route:'standard_reply',confidence:'high',automaticAllowed:true,urgent:false,
    professional:'amanda',procedure:'',replyCode:'AMANDA-CONSULTA-BUNDLE-01',suggestedReply:payload.policyHints.deterministicReplyPreview,reviewReason:''}});
  const result=await processHumanResumeJob(job({text:'Quanto custa a teleconsulta da Dra. Amanda? Moro no exterior.',procedure:'',recentConversation:[{role:'assistant',source:'bruna',text:'Como posso ajudar?'}]}),{env:ACTIVE_ENV,now:NOW,...deps});
  assert.equal(deps.patientMessages.length,1,JSON.stringify(result));
  assert.match(deps.patientMessages[0].body,/consulta online.*R\$ 500/);
  assert.match(deps.patientMessages[0].body,/exterior/);
  assert.equal(deps.alerts.length,0);
});

for (const scenario of ['contextual', 'hosted_paraphrase', 'unverified_paraphrase', 'approved_exact', 'invalid_literal']) {
  test(`resumed consultation bundle preserves confirmed contextual wording and facts: ${scenario}`, async () => {
    const deps = dependencies(); let preview; let draft;
    deps.runOpenAIShadowImpl = async payload => {
      assert.equal(payload.hasPendingHumanObligation, false);
      preview = payload.policyHints.deterministicReplyPreview;
      draft = `Para você que está no exterior: ${preview}`;
      if (scenario === 'hosted_paraphrase') draft = 'A teleconsulta com a Dra. Amanda custa R$ 500 e pode ser realizada mesmo você morando no exterior.';
      if (scenario === 'unverified_paraphrase') draft = 'Você pode consultar a Dra. Amanda do exterior e investir R$ 500 na chamada.';
      if (scenario === 'invalid_literal') draft = draft.replace('R$ 500', 'R$ 700');
      return { status: 'completed', decision: { route: 'standard_reply', confidence: 'high', automaticAllowed: true,
        urgent: false, professional: 'amanda', procedure: '', replyCode: 'AMANDA-CONSULTA-BUNDLE-01',
        replyWording: scenario === 'approved_exact' ? 'approved_exact' : 'contextual', suggestedReply: draft, reviewReason: '' } };
    };
    const result = await processHumanResumeJob(job({text:'Quanto custa a teleconsulta da Dra. Amanda? Moro no exterior.',procedure:'',
      recentConversation:[{role:'assistant',source:'bruna',text:'Como posso ajudar?'}]}), { env: ACTIVE_ENV, now: NOW, ...deps });
    assert.equal(deps.patientMessages.length, 1, JSON.stringify(result));
    const expected = ['contextual', 'hosted_paraphrase'].includes(scenario) ? draft : preview;
    assert.equal(deps.patientMessages[0].body, expected);
    assert.ok(deps.memory.some(turn => turn.text === expected));
    assert.equal(deps.alerts.length, 0);
  });
}

test('resumed remote assessment uses semantics without repeating a surgical price holding', async () => {
  const deps=dependencies(); let calls=0;
  deps.runOpenAIShadowImpl=async()=>{calls++;return {status:'completed',decision:{route:'human_review',confidence:'high',automaticAllowed:false,urgent:false,
    professional:'amanda',procedure:'lifting_facial',replyCode:'UNKNOWN-REVIEW-01',reviewReason:'unknown_digest:consulta_online',suggestedReply:'Confirmar possibilidade de avaliação online.'}};};
  await processHumanResumeJob(job({text:'Moro no exterior. Consigo fazer um orçamento online para planejar minha viagem?',
    recentConversation:[{role:'user',text:'Gostaria de informações de lifting facial.'},
      {role:'assistant',source:'bruna',text:'O lifting facial tem uma referência entre R$ 26 mil e R$ 42 mil.'}]}),{env:ACTIVE_ENV,now:NOW,...deps});
  assert.equal(calls,1);
  assert.equal(deps.patientMessages.length,1);
  assert.match(deps.patientMessages[0].body,/avaliação online/);
  assert.doesNotMatch(deps.patientMessages[0].body,/faixa|R\$|confirmada|agendad/);
  assert.equal(deps.alerts.length,1);
});

for (const scenario of ['complete','invalid_amount','veto','new_human']) {
  test(`resumed photos and price preserve context and all guards: ${scenario}`,async()=>{
    const deps=dependencies();
    const text='Sou Helena. Tenho flacidez nas bochechas e linhas perto da boca. Posso mandar fotos minhas para avaliar e saber o preço do lifting facial? Estou planejando os gastos.';
    deps.runOpenAIShadowImpl=async payload=>{
      assert.ok(payload.replyContract.unresolvedIntents.includes('photo_assessment_request'));
      assert.ok(payload.replyContract.unresolvedIntents.includes('appearance_concerns'));
      assert.match(payload.policyHints.deterministicReplyPreview,/não é um orçamento fechado/);
      const preview=payload.policyHints.deterministicReplyPreview;
      const body=`Helena, entendi suas dúvidas sobre as bochechas e as linhas perto da boca. O orçamento do seu caso depende da avaliação com a médica; fotos, sozinhas, não permitem fechar esse plano.\n\n${preview}` + (scenario==='invalid_amount' ? ' Há uma taxa adicional de R$ 900.' : '');
      return {status:'completed',decision:{route:scenario==='veto'?'human_review':'standard_reply',confidence:'high',automaticAllowed:scenario!=='veto',urgent:false,
        professional:'amanda',procedure:'lifting_facial',replyCode:'LIFTING-PRICE-RANGE-01',suggestedReply:body,reviewReason:scenario==='veto'?'synthetic_review':''}};
    };
    if(scenario==='new_human')deps.readConversationTurnsImpl=async()=>({status:'completed',turns:[{role:'assistant',source:'equipe_humana',text:'Já estou atendendo.',at:'2026-07-28T15:20:00Z',eventId:'synthetic-photo-human'}]});
    const result=await processHumanResumeJob(job({text,patientName:'Helena',recentConversation:[
      {role:'user',source:'patient',text:'Gostaria de informações de lifting facial.'},
      {role:'assistant',source:'bruna',text:'Sou a Bruna. Qual a sua dúvida?'},
    ]}),{env:ACTIVE_ENV,now:NOW,...deps});
    if(scenario!=='complete'){assert.equal(deps.patientMessages.length,0,JSON.stringify(result));return;}
    assert.equal(deps.patientMessages.length,1,JSON.stringify(result));
    const body=deps.patientMessages[0].body;
    assert.match(body,/Helena.*bochechas.*boca/s);
    assert.match(body,/R\$ 26 mil e R\$ 42 mil/);
    assert.match(body,/fotos.*indicação e o orçamento individual dependem da consulta/s);
    assert.doesNotMatch(body,/sou a Bruna|recebi|confirmar.*valor|R\$ 500/);
    assert.equal(deps.alerts.length,0);
  });
}

for (const scenario of ['both_topics','both_topics_veto','both_topics_new_human']) {
  test(`resumption shares the complete informational answer and human guard: ${scenario}`,async()=>{
    const deps=dependencies();
    const turns=[{role:'user',source:'patient',text:'Quero saber sobre lifting facial.'},
      {role:'assistant',source:'bruna',text:'Sobre lifting facial, você prefere entender como funciona o procedimento ou como são definidos os valores?'}];
    deps.runOpenAIShadowImpl=async payload=>{
      assert.match(payload.policyHints.deterministicReplyPreview,/reposiciona os tecidos/);
      assert.ok(payload.replyContract.unresolvedIntents.includes('procedure_information'));
      const veto=scenario.endsWith('veto');
      return {status:'completed',decision:{route:veto?'human_review':'standard_reply',confidence:'high',automaticAllowed:!veto,urgent:false,
        professional:'amanda',procedure:'lifting_facial',replyCode:'LIFTING-PRICE-RANGE-01',suggestedReply:'A faixa de referência é R$ 26 mil a R$ 42 mil.',reviewReason:veto?'synthetic_review':''}};
    };
    if(scenario.endsWith('new_human'))deps.readConversationTurnsImpl=async()=>({status:'completed',turns:[{role:'assistant',source:'equipe_humana',text:'Já estou atendendo.',at:'2026-07-28T15:20:00Z',eventId:'synthetic-new-human'}]});
    const result=await processHumanResumeJob(job({text:'Os dois',procedure:'lifting_facial',recentConversation:turns}),{env:ACTIVE_ENV,now:NOW,...deps});
    if(scenario!=='both_topics'){assert.equal(deps.patientMessages.length,0,JSON.stringify(result));return;}
    assert.equal(deps.patientMessages.length,1,JSON.stringify(result));
    const body=deps.patientMessages[0].body;
    assert.match(body,/reposiciona os tecidos/);assert.match(body,/R\$ 26 mil e R\$ 42 mil/);
    assert.match(body,/não é um orçamento fechado/);assert.doesNotMatch(body,/Olá|sou a Bruna/);assert.equal(deps.alerts.length,0);
  });
}

for (const scenario of ['explanation', 'recovery', 'invalid_amount']) {
  test(`a resumed price answer preserves other questions and price safety: ${scenario}`, async () => {
    const deps = dependencies();
    const text = scenario === 'recovery'
      ? 'Qual o custo da cervicoplastia e como é a recuperação?'
      : 'Como é feita a lipo de papada com cervicoplastia e o custo?';
    const explanation = scenario === 'recovery'
      ? 'Nos primeiros dias, pode haver inchaço e roxos; o retorno às atividades leves depende da evolução e da avaliação da equipe.'
      : 'A lipo de papada trata a gordura. A cervicoplastia pode tratar também pele e platisma; a associação depende da avaliação.';
    deps.runOpenAIShadowImpl = async payload => {
      assert.equal(payload.policyHints.deterministicReplyCode, 'LIFTING-PRICE-RANGE-01');
      assert.ok(payload.replyContract.unresolvedIntents.includes(scenario === 'recovery' ? 'recovery' : 'procedure_information'));
      const reply = `${explanation}\n\n${payload.policyHints.deterministicReplyPreview}` + (scenario === 'invalid_amount' ? ' Há um custo adicional de R$ 900.' : '');
      return {status:'completed', decision:{route:'standard_reply',confidence:'high',automaticAllowed:true,urgent:false,
        professional:'amanda',procedure:'lifting_cervical',replyCode:'LIFTING-PRICE-RANGE-01',suggestedReply:reply,reviewReason:''}};
    };
    const result = await processHumanResumeJob(job({text, procedure:'lifting_cervical', recentConversation:[
      {role:'user',source:'patient',text:'Quero informações de lifting cervical.'},
      {role:'assistant',source:'bruna',text:'Olá! Sou a Bruna. Qual a sua dúvida?'},
    ]}), {env:ACTIVE_ENV,now:NOW,...deps});
    assert.equal(deps.patientMessages.length, 1, JSON.stringify(result));
    const body = deps.patientMessages[0].body;
    assert.match(body, scenario === 'recovery' ? /inchaço e os roxos/ : /pele e o músculo platisma/);
    assert.match(body, /cervicoplastia isolada:[\s\S]+R\$ 18 mil e R\$ 26 mil/);
    assert.match(body, /não é um orçamento fechado/);
    assert.doesNotMatch(body, /900/);
    if (scenario !== 'recovery') assert.match(body, /procedimentos associados precisa ser confirmado pela equipe/);
    assert.equal(deps.alerts.length, scenario === 'recovery' ? 0 : 1, JSON.stringify(result));
  });
}

for (const scenario of ['complete', 'contextual_pending', 'alert_failed', 'semantic_veto', 'newer_activity', 'combined_price']) {
  test(`multiple pending questions after human contact: ${scenario}`, async()=>{
    const deps=dependencies(); const order=[]; let approvedPendingReply;
    const texts=scenario==='combined_price' ? ['Quanto custa a consulta e o lifting cervical?'] : [
      'O pescoço é o que mais me incomoda.', 'Qual o preço da consulta? Pode ser online?',
      'Tenho Unimed e preciso de relatório para reembolso.', 'Qual a média de valores para lifting?'];
    const turns=[{role:'assistant',source:'equipe_humana',text:'Sou da equipe da Dra. Amanda. Como posso ajudar?',at:'2026-07-28T14:30:00Z',eventId:'bundle-human'},
      ...texts.slice(0,-1).map((text,i)=>({role:'patient',source:'paciente',text,at:new Date(Date.parse('2026-07-28T14:50:00Z')+i*45000).toISOString(),eventId:`bundle-${i}`}))];
    const input=job({text:texts.at(-1),recentConversation:turns,procedure:'',eventId:'bundle-final'});
    deps.sendYCloudReviewAlertImpl=async payload=>{deps.alerts.push(payload);order.push('alert');return scenario==='alert_failed'?{status:'failed',emailStatus:'failed'}:{status:'skipped',emailStatus:'completed'};};
    deps.rescheduleHumanResumeImpl=async()=>({status:'rescheduled'});
    deps.sendYCloudPatientTextImpl=async payload=>{deps.patientMessages.push(payload);order.push('patient');return {status:'completed'};};
    deps.runOpenAIShadowImpl=async payload=>{
      assert.equal(payload.policyHints.deterministicReplyCode,'AMANDA-CONSULTA-BUNDLE-01');
      assert.match(payload.policyHints.deterministicReplyPreview,/R\$ 500/);
      assert.equal(payload.hasPendingHumanObligation, scenario !== 'combined_price');
      approvedPendingReply = payload.policyHints.deterministicReplyPreview;
      return {status:'completed',decision:{route:'standard_reply',confidence:'high',automaticAllowed:true,urgent:false,
        professional:'amanda',procedure:scenario==='combined_price'?'lifting_cervical':'',replyCode:scenario==='semantic_veto'?'INSURANCE-ACCEPTANCE-01':'AMANDA-CONSULTA-BUNDLE-01',
        replyWording:scenario==='contextual_pending'?'contextual':'approved_exact',
        suggestedReply:scenario==='semantic_veto'?'Atendimento particular.':scenario==='contextual_pending'?`Sobre o que conversamos: ${approvedPendingReply}`:approvedPendingReply,reviewReason:''}};
    };
    if(scenario==='newer_activity') deps.readConversationTurnsImpl=async()=>({status:'completed',turns:[{role:'assistant',source:'equipe_humana',text:'Já respondi.',at:'2026-07-28T15:20:00Z',eventId:'new-human'}]});
    const result=await processHumanResumeJob(input,{env:ACTIVE_ENV,now:NOW,...deps});
    if(['alert_failed','semantic_veto','newer_activity'].includes(scenario)) {
      assert.equal(deps.patientMessages.length,0,JSON.stringify(result));
      assert.equal(result.status,scenario==='alert_failed'?'alert_retry_pending':scenario==='newer_activity'?'superseded':'waiting_human');
      return;
    }
    assert.equal(deps.patientMessages.length,1,JSON.stringify(result));
    const body=deps.patientMessages[0].body;
    if (scenario==='contextual_pending') assert.equal(body, approvedPendingReply);
    assert.match(body,/R\$ 500/);
    if(scenario==='combined_price') assert.match(body,/18 mil e R\$ 26 mil/);
    else {
      assert.deepEqual(order,['alert','patient']);
      assert.match(body,/consulta online/);assert.match(body,/emissão do relatório/);
      assert.match(body,/pescoço apenas ou também para o rosto/);
      assert.equal(result.status,'waiting_human');
      assert.match(deps.alerts[0].messageText,/emissão do relatório/);
    }
  });
}

for (const scenario of ["fee","both","no_alert","payment","deposit","receipt","newer_activity","human_fee","human_both"]) {
  test("retomada de pergunta de reserva — " + scenario, async () => {
    const deps = dependencies();
    const order = [];
    const payments = {payment:"Já fiz o Pix no valor combinado.", deposit:"Qual o valor do depósito?", receipt:"Meu marido pagou esse valor."};
    const payment = Boolean(payments[scenario]);
    const pending = ["both","no_alert","human_both"].includes(scenario);
    const human = scenario.startsWith("human_");
    const recentConversation = [
      {role:"assistant", source:"equipe_humana", text:"Como posso ajudar?", at:"2026-07-28T14:20:00Z"},
      {role:"user", source:"paciente", text:"Quero uma consulta com a Dra. Amanda.", at:"2026-07-28T14:30:00Z"},
      {role:"assistant", source:human ? "equipe_humana" : "bruna", text:priceSubjectQuestion("Quanto é pra agendar?"), at:"2026-07-28T14:50:00Z"},
    ];
    const text = payment ? payments[scenario] : pending ? "Os dois, por favor" : "Só da consulta, obrigada.";
    deps.runOpenAIShadowImpl = async payload => {
      assert.equal(payment, false);
      assert.equal(Boolean(payload.policyHints.humanContextContinuationCandidate), human);
      assert.equal(payload.hasPendingHumanObligation, pending);
      assert.equal(payload.policyHints.deterministicReplyCode, "AMANDA-CONSULTA-BUNDLE-01");
      return {status:"completed",decision:{route:"standard_reply",confidence:"high",automaticAllowed:true,urgent:false,
        professional:"amanda",procedure:"",replyCode:"AMANDA-CONSULTA-BUNDLE-01",replyWording:"approved_exact",
        suggestedReply:payload.policyHints.deterministicReplyPreview,reviewReason:""}};
    };
    deps.sendYCloudReviewAlertImpl = async () => {
      order.push("alert");
      return scenario === "no_alert" ? {status:"failed",emailStatus:"failed"} : {status:"completed"};
    };
    deps.rescheduleHumanResumeImpl = async () => ({status:"rescheduled"});
    deps.sendYCloudPatientTextImpl = async input => {
      order.push("patient");
      assert.match(input.body, /consulta presencial.*R\$ 500/);
      assert.equal(input.body.includes("confirmar com a equipe"), pending);
      assert.doesNotMatch(input.body, /cirurgia|mil|agendar|período/i);
      return {status:"completed"};
    };
    if (scenario === "newer_activity") deps.readConversationTurnsImpl = async () => ({status:"completed",
      turns:[{role:"assistant",source:"equipe_humana",text:"Já respondi.",at:"2026-07-28T15:20:00Z",eventId:"new-answer"}]});
    const result = await processHumanResumeJob(job({text, recentConversation, procedure:""}), {env:ACTIVE_ENV, now:NOW, ...deps});
    // A short reply to a human is still human-owned. A standard answer with
    // a matching bundle code cannot transfer ownership to the bot.
    const expected = {fee:["patient"], both:["alert","patient"], no_alert:["alert"], payment:["alert"], newer_activity:[],
      deposit:["alert"], receipt:["alert"], human_fee:["alert"], human_both:["alert"]};
    assert.deepEqual(order, expected[scenario], JSON.stringify(result));
    if (scenario === "no_alert") assert.equal(result.status, "alert_retry_pending");
    if (scenario === "newer_activity") assert.equal(result.status, "superseded");
    if (human) assert.equal(result.status, "waiting_human");
  });
}

function job(overrides = {}) {
  return {
    queueKey: "pending/test",
    claimToken: "claim-1",
    generation: "human-1",
    phone: "+5511900000000",
    from: "+5511961957144",
    eventId: "patient-1",
    patientName: "Maria",
    text: "Como funciona a consulta?",
    messageType: "text",
    platform: "WhatsApp direto",
    reference: "WHATSAPP-DIRETO-SEM-CODIGO",
    referenceCategory: "direct",
    procedure: "lifting_facial",
    receivedAt: "2026-07-28T15:00:00.000Z",
    referralContext: null,
    recentConversation: [
      {
        role: "assistant",
        source: "equipe_humana",
        text: "Claro, Maria. Fique à vontade.",
      },
      {
        role: "patient",
        source: "paciente",
        text: "Como funciona a consulta?",
      },
    ],
    ...overrides,
  };
}

function dependencies() {
  const patientMessages = [];
  const alerts = [];
  const completions = [];
  const memory = [];

  return {
    patientMessages,
    alerts,
    completions,
    memory,
    readConversationTurnsImpl: async () => ({
      status: "completed",
      turns: [],
    }),
    isHumanResumeClaimCurrentImpl: async () => true,
    updateHumanResumeDeliveryStateImpl: async () => ({ status: "completed" }),
    callClassificationSheetsImpl: async () => ({ status: "completed", data: { relationship: { state: "unknown", contactPreferenceChecked: true, neverBotReply: false } } }),
    getDurableConversationContextImpl: async () => ({ status: "completed", turns: [], pendingCommitments: [] }),
    sendYCloudPatientTextImpl: async (input) => {
      patientMessages.push(input);
      return { status: "completed" };
    },
    sendYCloudReviewAlertImpl: async (input) => {
      alerts.push(input);
      return { status: "completed" };
    },
    appendConversationTurnImpl: async (input) => {
      memory.push(input);
      return { status: "completed" };
    },
    completeHumanResumeImpl: async (input, options) => {
      completions.push({ input, options });
      return { status: "completed" };
    },
  };
}

for (const scenario of ['complete','contextual','price_only','semantic_veto','new_human','wrong_procedure']) {
  test(`isolated lipo resumption preserves the whole request and ownership: ${scenario}`,async()=>{
    const deps=dependencies(); let contextualReply;
    const text=scenario==='price_only' ? 'Qual o valor da lipo de papada?' : 'Gostaria de saber sobre o procedimento, valor e recuperação';
    const turns=[{role:'user',source:'patient',text:'Estou pesquisando lipo de papada para minha esposa.'},
      {role:'assistant',source:'bruna',text:'Qual é a dúvida de vocês?'}];
    deps.runOpenAIShadowImpl=async payload=>{
      assert.equal(payload.policyHints.deterministicReplyCode,'LIPO-PAPADA-PRICE-RANGE-01');
      if(scenario!=='price_only') {
        assert.match(payload.policyHints.deterministicReplyPreview,/remove gordura.*inchaço.*R\$ 12 mil e R\$ 18 mil/s);
        assert.ok(payload.replyContract.unresolvedIntents.includes('procedure_information'));
        assert.ok(payload.replyContract.unresolvedIntents.includes('recovery'));
      }
      const veto=scenario==='semantic_veto';
      contextualReply = `Para o planejamento de vocês: ${payload.policyHints.deterministicReplyPreview}`;
      return {status:'completed',decision:{route:veto?'human_review':'standard_reply',confidence:'high',automaticAllowed:!veto,urgent:false,
        professional:'amanda',procedure:scenario==='wrong_procedure'?'lifting_cervical':'lipo_papada',replyCode:'LIPO-PAPADA-PRICE-RANGE-01',
        replyWording: scenario==='contextual' ? 'contextual' : 'approved_exact',
        suggestedReply:scenario==='contextual' ? contextualReply : payload.policyHints.deterministicReplyPreview,reviewReason:veto?'clinical_detail_review':''}};
    };
    if(scenario==='new_human')deps.readConversationTurnsImpl=async()=>({status:'completed',turns:[{role:'assistant',source:'equipe_humana',text:'Já estou atendendo.',at:'2026-07-28T15:20:00Z',eventId:'synthetic-lipo-human'}]});
    const result=await processHumanResumeJob(job({text,procedure:'lipo_papada',recentConversation:turns}),{env:ACTIVE_ENV,now:NOW,...deps});
    if(!['complete','contextual','price_only'].includes(scenario)){assert.equal(deps.patientMessages.length,0,JSON.stringify(result));return;}
    assert.equal(deps.patientMessages.length,1,JSON.stringify(result));
    const body=deps.patientMessages[0].body;
    if (scenario==='contextual') {
      assert.equal(body, contextualReply);
      assert.ok(deps.memory.some(turn => turn.text === contextualReply));
    }
    assert.match(body,/lipo de papada isolada.*R\$ 12 mil e R\$ 18 mil/);assert.match(body,/não é um orçamento fechado/);
    if(scenario==='complete')assert.match(body,/gordura.*flacidez.*Dra\. Amanda.*inchaço.*sensibilidade.*roxos/s);
    assert.doesNotMatch(body,/26 mil|42 mil|Olá|sou a Bruna|confirmar.*equipe/);assert.equal(deps.alerts.length,0);
  });
}

for (const scenario of ['stored_cervical','site_cervical','latest_cervical']) {
  test(`resumption uses the latest patient procedure throughout: ${scenario}`,async()=>{
    const deps=dependencies();
    const cervical=scenario==='latest_cervical';
    const expected=cervical?'lifting_cervical':'lipo_papada';
    const text=cervical?'Qual o valor da cirurgia?':'Gostaria de saber sobre o procedimento, valor e recuperação. É para minha esposa.';
    const turns=[
      {role:'user',source:'patient',text:cervical?'Quero informações de lipo de papada.':'Gostaria de informações de cervicoplastia. Ref: SITE-lifting-cervical'},
      {role:'assistant',source:'bruna',text:'Qual procedimento vocês procuram?'},
      {role:'user',source:'patient',text:cervical?'Cervicoplastia':'Lipoaspiração de papada'},
      {role:'assistant',source:'equipe_humana',text:'Qual é a dúvida de vocês?'},
      {role:'user',source:'patient',text},
    ];
    let knowledgeCalls=0,modelCalls=0;
    deps.callClassificationSheetsImpl=async(action,payload)=>{
      if(action==='get_bot_knowledge_context') {
        knowledgeCalls++;
        assert.equal(payload.knowledge.procedure,expected);
        return {status:'completed',data:{candidates:[]}};
      }
      return {status:'completed',data:{relationship:{state:'unknown',contactPreferenceChecked:true,neverBotReply:false}}};
    };
    deps.runOpenAIShadowImpl=async payload=>{
      modelCalls++;
      assert.equal(payload.procedure,expected);
      assert.equal(payload.policyHints.procedure,expected);
      assert.equal(payload.policyHints.reason,cervical?'lifting_price_range_direct':'lipo_papada_price_range_direct');
      assert.equal(payload.policyHints.deterministicReplyProcedure,expected);
      assert.equal(payload.policyHints.deterministicReplyCode,cervical?'LIFTING-PRICE-RANGE-01':'LIPO-PAPADA-PRICE-RANGE-01');
      assert.match(payload.policyHints.deterministicReplyPreview,cervical?/18 mil e R\$ 26 mil/:/12 mil e R\$ 18 mil/);
      if(!cervical)assert.match(payload.policyHints.deterministicReplyPreview,/gordura.*inchaço/s);
      return {status:'completed',decision:{route:'standard_reply',confidence:'high',automaticAllowed:true,urgent:false,
        professional:'amanda',procedure:expected,replyCode:payload.policyHints.deterministicReplyCode,
        suggestedReply:payload.policyHints.deterministicReplyPreview,reviewReason:''}};
    };
    const result=await processHumanResumeJob(job({text,procedure:cervical?'lipo_papada':'lifting_cervical',
      reference:scenario==='site_cervical'?'SITE-lifting-cervical':'WHATSAPP-DIRETO-SEM-CODIGO',recentConversation:turns}),{env:ACTIVE_ENV,now:NOW,...deps});
    assert.equal(knowledgeCalls,1);assert.equal(modelCalls,1);
    assert.equal(deps.completions[0].input.procedure,expected);
    assert.equal(deps.patientMessages.length,1,JSON.stringify(result));
    if(!cervical) {
      assert.match(deps.patientMessages[0].body,/lipo de papada isolada.*R\$ 12 mil e R\$ 18 mil/);
      assert.doesNotMatch(deps.patientMessages[0].body,/cervicoplastia|lifting cervical|26 mil|42 mil/);
    } else assert.match(deps.patientMessages[0].body,/cervicoplastia.*18 mil e R\$ 26 mil/);
  });
}

test('a stale cervical source cannot disclose the lipo range again during resumption',async()=>{
  const deps=dependencies();
  deps.runOpenAIShadowImpl=async()=>{assert.fail('A previously disclosed range must remain under human review');};
  const result=await processHumanResumeJob(job({text:'Qual é o valor?',procedure:'lifting_cervical',reference:'SITE-lifting-cervical',recentConversation:[
    {role:'user',source:'patient',text:'Gostaria de informações de cervicoplastia. Ref: SITE-lifting-cervical'},
    {role:'user',source:'patient',text:'Lipoaspiração de papada'},
    {role:'assistant',source:'equipe_humana',text:'Fica de 12 a 18 mil.'},
  ]}),{env:ACTIVE_ENV,now:NOW,...deps});
  assert.equal(result.status,'waiting_human',JSON.stringify(result));
  assert.equal(deps.completions[0].input.procedure,'lipo_papada');
  assert.equal(deps.alerts.length,1);
  for(const message of deps.patientMessages)assert.doesNotMatch(message.body,/R\$|\b\d+\s*mil\b/);
});

for (const placement of ['current','history','without_history']) {
  test(`resumption never revives a stored procedure after ${placement} ambiguity`,async()=>{
    const deps=dependencies();
    const ambiguous='Ainda não sei se é lipo de papada ou cervicoplastia.';
    const text=placement!=='history'?`${ambiguous} Gostaria de saber o valor.`:'Gostaria de saber o valor.';
    const input=job({text,procedure:'lifting_cervical',reference:'SITE-lifting-cervical',recentConversation:placement==='without_history'?[]:[
      {role:'user',source:'patient',text:'Gostaria de informações de cervicoplastia.'},
      {role:'assistant',source:'equipe_humana',text:'Como posso ajudar?'},
      {role:'user',source:'patient',text:placement==='history'?ambiguous:text},
    ]});
    deps.runOpenAIShadowImpl=async()=>{assert.fail('Ambiguous surgical price must require human review before semantic drafting');};
    const result=await processHumanResumeJob(input,{env:ACTIVE_ENV,now:NOW,...deps});
    assert.equal(result.status,'waiting_human',JSON.stringify(result));
    assert.equal(deps.completions[0].input.procedure,null);
    assert.equal(deps.alerts.length,1);
    for(const message of deps.patientMessages)assert.doesNotMatch(message.body,/R\$|\b\d+\s*mil\b/);
  });
}

for (const alertFailure of [false,true]) {
  test(`unapproved lipo association keeps facts and requires a delivered human alert: ${alertFailure}`,async()=>{
    const deps=dependencies(),order=[];
    deps.rescheduleHumanResumeImpl=async()=>({status:'rescheduled'});
    deps.sendYCloudReviewAlertImpl=async input=>{deps.alerts.push(input);order.push('alert');return {status:alertFailure?'failed':'completed'};};
    deps.sendYCloudPatientTextImpl=async input=>{deps.patientMessages.push(input);order.push('patient');return {status:'completed'};};
    const text='Quero lipo de papada com tratamento muscular. Gostaria de saber sobre o procedimento, valor e recuperação';
    const result=await processHumanResumeJob(job({text,procedure:'lipo_papada',recentConversation:[{role:'user',source:'patient',text:'Quero lipo de papada com tratamento muscular.'},{role:'assistant',source:'bruna',text:'Qual é sua dúvida?'}]}),{env:ACTIVE_ENV,now:NOW,...deps});
    if(alertFailure){assert.equal(deps.patientMessages.length,0);assert.equal(result.status,'alert_retry_pending');return;}
    assert.deepEqual(order,['alert','patient']);assert.equal(result.status,'waiting_human');
    assert.match(deps.patientMessages[0].body,/gordura.*inchaço.*confirmar.*valor/s);assert.doesNotMatch(deps.patientMessages[0].body,/R\$/);
  });
}

for (const scenario of ["address", "invoice", "parking", "transit", "semantic_veto", "new_human", "new_patient", "opt_out", "too_early", "clinical", "unknown_professional"] ) {
  test(`administrative side question preserves clinical ownership and send guards: ${scenario}`, async () => {
    const deps = dependencies();
    const relationship = { state: "active_postop", professional: scenario === "unknown_professional" ? "" : "amanda", hasPendingHumanTask: true };
    deps.rescheduleHumanResumeImpl = async () => ({ status: "rescheduled" });
    let relationshipReads = 0, historyReads = 0;
    deps.callClassificationSheetsImpl = async (action, payload) => {
      if (action === "get_bot_knowledge_context") {
        assert.equal(payload.knowledge.eventId, "patient-1");
        assert.equal(payload.knowledge.opportunityId, "synthetic-opportunity");
        assert.equal(payload.knowledge.professional, scenario === "unknown_professional" ? "" : "amanda");
        return { status: "completed", data: { candidates: [] } };
      }
      return { status: "completed", data: { relationship: { ...relationship, contactPreferenceChecked: true, neverBotReply: scenario === "opt_out" && ++relationshipReads > 1 } } };
    };
    deps.getDurableConversationContextImpl = async () => ({ status: "completed", turns: [], pendingCommitments: [{ eventId: "synthetic-clinical-task", kind: "care", status: "pending", owner: "human_team" }] });
    deps.readConversationTurnsImpl = async () => ({ status: "completed", turns: ++historyReads > 1 && ["new_human", "new_patient"].includes(scenario)
      ? [{ role: scenario === "new_human" ? "assistant" : "user", source: scenario === "new_human" ? "human" : "patient", text: "Outra mensagem", at: "2026-07-28T15:29:00Z" }] : [] });
    deps.runOpenAIShadowImpl = async input => {
      assert.equal(input.patientRelationship.hasPendingHumanTask, true);
      assert.equal(input.hasPendingHumanObligation, true);
      if (scenario === "unknown_professional") assert.doesNotMatch(input.policyHints.deterministicReplyCode || "", /^ADMIN-SIDE/);
      const veto = scenario === "semantic_veto";
      return { status: "completed", decision: { route: veto ? "human_review" : "standard_reply", confidence: "high", automaticAllowed: !veto,
        urgent: false, professional: "amanda", procedure: "", replyCode: input.policyHints.deterministicReplyCode,
        suggestedReply: input.policyHints.deterministicReplyPreview || "A equipe vai conferir.", reviewReason: veto ? "wait_for_team" : "" } };
    };
    const result = await processHumanResumeJob(job({ opportunityId: "synthetic-opportunity", professional: scenario === "unknown_professional" ? "" : "amanda", text: scenario === "clinical" ? "Posso tomar remédio?" : scenario === "invoice" ? "Vocês emitem nota fiscal?" : scenario === "parking" ? "Tem estacionamento ai" : scenario === "transit" ? "Tem metrô perto?" : "Pode me passar o endereço?",
      receivedAt: scenario === "too_early" ? "2026-07-28T15:25:00Z" : "2026-07-28T15:00:00Z" }), { env: ACTIVE_ENV, now: NOW, ...deps });
    if (["address", "invoice", "parking", "transit"].includes(scenario)) {
      assert.equal(deps.patientMessages.length, 1, JSON.stringify(result));
      assert.match(deps.patientMessages[0].body, scenario === "address" ? /Pais Leme, 215/ : scenario === "parking" ? /estacionamento pago/ : scenario === "transit" ? /estação Pinheiros/ : /nota fiscal/);
      assert.doesNotMatch(deps.patientMessages[0].body, /Recebi|retorno por aqui|equipe foi avisada/);
      assert.equal(result.status, "waiting_human");
      assert.equal(deps.completions[0].options.controlStatus, "waiting_human");
      assert.equal(deps.alerts.length, 0);
    } else if (["clinical", "unknown_professional"].includes(scenario)) {
      assert.equal(result.status, "waiting_human");
      assert.equal(deps.alerts.length, 1);
      for (const message of deps.patientMessages) assert.doesNotMatch(message.body, /Pais Leme|nota fiscal|tome|dose/i);
    } else {
      assert.equal(deps.patientMessages.length, 0, JSON.stringify(result));
    }
  });
}

test("unavailable current history postpones any patient reply", async () => {
  const deps = dependencies();
  deps.readConversationTurnsImpl = async () => ({ status: "failed", turns: [] });
  deps.rescheduleHumanResumeImpl = async () => ({ status: "rescheduled" });
  deps.runOpenAIShadowImpl = async () => { throw new Error("must not reason on stale history"); };
  const result = await processHumanResumeJob(job(), { env: ACTIVE_ENV, now: NOW, ...deps });
  assert.equal(result.status, "context_unavailable");
  assert.equal(deps.patientMessages.length, 0);
});

test("failed alert remains queued and cannot support a receipt promise", async () => {
  const deps = dependencies();
  deps.sendYCloudReviewAlertImpl = async () => ({ status: "failed", emailStatus: "failed" });
  const retry = [];
  deps.rescheduleHumanResumeImpl = async (...args) => { retry.push(args); return { status: "rescheduled" }; };
  const result = await processHumanResumeJob(job({ text: "Quero agendar a consulta" }), { env: ACTIVE_ENV, now: NOW, ...deps });
  assert.equal(result.status, "alert_retry_pending");
  assert.equal(retry.length, 1);
  assert.equal(deps.completions.length, 0);
  assert.equal(deps.patientMessages.length, 0);
});

test("a delayed pending request gets one receipt after the email is delivered", async () => {
  const deps = dependencies();
  const events = [];
  deps.updateHumanResumeDeliveryStateImpl = async () => ({ status: "completed" });
  deps.sendYCloudReviewAlertImpl = async (input) => { deps.alerts.push(input); events.push("email"); return { status: "skipped", emailStatus: "completed" }; };
  deps.sendYCloudPatientTextImpl = async (input) => { deps.patientMessages.push(input); events.push("receipt"); return { status: "completed" }; };
  const result = await processHumanResumeJob(job({ text: "Quero agendar a consulta" }), { env: ACTIVE_ENV, now: NOW, ...deps });
  assert.equal(result.holdingSent, true);
  assert.deepEqual(events, ["email", "receipt"]);
  assert.match(deps.patientMessages[0].body, /recebi|recebemos/i);
  assert.doesNotMatch(deps.patientMessages[0].body, /amanhã|amanha|confirmad[oa]|às\s+\d/i);
  assert.match(deps.alerts[0].messageText, /Responsável:|Responsavel:/);
});

test("patient deferral does not create an alert for the human to do nothing", async () => {
  const deps = dependencies();
  const result = await processHumanResumeJob(job({ text: "Entendi, vou pensar com calma" }), { env: ACTIVE_ENV, now: NOW, ...deps });
  assert.equal(result.status, "no_action");
  assert.equal(deps.alerts.length, 0);
});

test("a second pending question cannot produce another receipt in the same human generation", async () => {
  const deps = dependencies();
  const result = await processHumanResumeJob(job({ text: "Quero agendar a consulta", receiptAttemptedAt: "2026-07-28T15:10:00Z", holdingSent: true }), { env: ACTIVE_ENV, now: NOW, ...deps });
  assert.equal(result.status, "waiting_human");
  assert.equal(deps.patientMessages.length, 0);
  assert.equal(deps.alerts.length, 1);
});

test("new nonurgent messages consolidate the review alert for thirty minutes", async () => {
  const deps = dependencies();
  const due = [];
  deps.rescheduleHumanResumeImpl = async (_, at) => { due.push(at); return { status: "rescheduled" }; };
  const result = await processHumanResumeJob(job({ text: "Quero agendar a consulta", alertDeliveredAt: "2026-07-28T15:20:00Z", alertEventId: "earlier-alert" }), { env: ACTIVE_ENV, now: NOW, ...deps });
  assert.equal(result.status, "alert_retry_pending");
  assert.equal(deps.alerts.length, 0);
  assert.equal(deps.patientMessages.length, 0);
  assert.equal(due[0], Date.parse("2026-07-28T15:50:00Z"));
});

test("simple information can be answered while the previous human task stays owned by the team", async () => {
  const deps = dependencies();
  deps.runOpenAIShadowImpl = async () => ({ status: "completed", decision: {
    route: "standard_reply", automaticAllowed: true, confidence: "high", urgent: false,
    suggestedReply: "A consulta é individual e serve para entender seus objetivos.", reviewReason: "",
  } });
  await processHumanResumeJob(job({ preserveHumanOwnership: true }), { env: ACTIVE_ENV, now: NOW, ...deps });
  assert.equal(deps.patientMessages.length, 1);
  assert.equal(deps.completions[0].options.controlStatus, "waiting_human");
});

test("a verified opt-out at intake leaves the conversation with the team", async () => {
  const deps = dependencies();
  deps.callClassificationSheetsImpl = async () => ({
    status: "completed",
    data: { relationship: { contactPreferenceChecked: true, neverBotReply: true } },
  });
  const result = await processHumanResumeJob(job(), { env: ACTIVE_ENV, now: NOW, ...deps });
  assert.equal(result.status, "waiting_human");
  assert.equal(result.reason, "contact_preference_no_bot");
  assert.equal(deps.patientMessages.length, 0);
  assert.equal(deps.completions[0].options.controlStatus, "waiting_human");
});

test("an opt-out recorded during response generation cancels the send", async () => {
  const deps = dependencies();
  let reads = 0;
  deps.callClassificationSheetsImpl = async () => ({ status: "completed", data: { relationship: { state: "new_lead", contactPreferenceChecked: true, neverBotReply: ++reads > 1 } } });
  deps.runOpenAIShadowImpl = async () => ({ status: "completed", decision: {
    route: "standard_reply", automaticAllowed: true, confidence: "high", urgent: false,
    suggestedReply: "A consulta é individual e serve para entender seus objetivos.", reviewReason: "",
  } });
  const result = await processHumanResumeJob(job(), { env: ACTIVE_ENV, now: NOW, ...deps });
  assert.equal(result.status, "superseded");
  assert.equal(deps.patientMessages.length, 0);
});

test("unverified preferences defer a resume both at intake and immediately before dispatch", async () => {
  for (const stage of [1, 4]) {
    for (const raw of [
      { neverBotReply: false },
      { contactPreferenceChecked: false, neverBotReply: false },
      { contactPreferenceChecked: true },
      { contactPreferenceChecked: true, neverBotReply: "false" },
      null,
      new Error("lookup unavailable"),
    ]) {
      const deps = dependencies();
      const verified = deps.callClassificationSheetsImpl;
      let reads = 0, retries = 0;
      deps.callClassificationSheetsImpl = async () => {
        if (++reads !== stage) return verified();
        if (raw instanceof Error) throw raw;
        return { status: "completed", data: { relationship: raw } };
      };
      deps.rescheduleHumanResumeImpl = async () => {
        retries++;
        return { status: "completed" };
      };
      deps.runOpenAIShadowImpl = async () => ({ status: "completed", decision: {
        route: "standard_reply", automaticAllowed: true, confidence: "high", urgent: false,
        suggestedReply: "A consulta é individual e serve para entender seus objetivos.", reviewReason: "",
      } });
      const result = await processHumanResumeJob(job(), { env: ACTIVE_ENV, now: NOW, ...deps });
      assert.equal(result.status, "contact_context_unavailable");
      assert.equal(reads, stage);
      assert.equal(retries, 1);
      assert.equal(deps.patientMessages.length, 0);
      assert.equal(deps.completions.length, 0);
    }
  }
});

test("a newer patient message arriving during reasoning invalidates the older answer", async () => {
  const deps = dependencies();
  let reads = 0;
  deps.readConversationTurnsImpl = async () => ({ status: "completed", turns: ++reads === 1 ? [] : [{ role: "user", source: "patient", text: "Na verdade, preciso cancelar", at: "2026-07-28T15:29:00Z" }] });
  deps.runOpenAIShadowImpl = async () => ({ status: "completed", decision: {
    route: "standard_reply", automaticAllowed: true, confidence: "high", urgent: false,
    suggestedReply: "A consulta é individual e serve para entender seus objetivos.", reviewReason: "",
  } });
  const result = await processHumanResumeJob(job(), { env: ACTIVE_ENV, now: NOW, ...deps });
  assert.equal(result.status, "superseded");
  assert.equal(deps.patientMessages.length, 0);
});

test("an expired WhatsApp window creates only a human review", async () => {
  const deps = dependencies();
  const result = await processHumanResumeJob(job({ receivedAt: "2026-07-27T15:00:00Z" }), { env: ACTIVE_ENV, now: NOW, ...deps });
  assert.equal(result.reason, "patient_window_expired");
  assert.equal(deps.patientMessages.length, 0);
  assert.equal(deps.alerts.length, 1);
});

test("postoperative urgency alerts without a waiting promise even at night", async () => {
  const deps = dependencies();
  deps.callClassificationSheetsImpl = async () => ({ status: "completed", data: { relationship: { state: "active_postop", contactPreferenceChecked: true, neverBotReply: false } } });
  const result = await processHumanResumeJob(job({ text: "Estou com falta de ar e dor no peito", receivedAt: "2026-07-29T04:00:00Z" }), { env: ACTIVE_ENV, now: EXTREME_NIGHT_NOW, ...deps });
  assert.equal(result.reason, "possible_urgent_symptoms");
  assert.equal(deps.alerts[0].urgent, true);
  assert.equal(deps.patientMessages.length, 0);
});

test("acknowledging a durable human commitment does not duplicate a reply or alert", async () => {
  const deps = dependencies();
  deps.getDurableConversationContextImpl = async () => ({ status: "completed", turns: [], pendingCommitments: [{ eventId: "human-task", kind: "document", owner: "human_team", status: "pending" }] });
  const result = await processHumanResumeJob(job({ text: "Obrigada, fico no aguardo" }), { env: ACTIVE_ENV, now: NOW, ...deps });
  assert.equal(result.status, "no_action");
  assert.equal(deps.patientMessages.length, 0);
  assert.equal(deps.alerts.length, 0);
  assert.equal(deps.completions[0].options.controlStatus, "waiting_human");
});

test("urgency recognized by semantic review cannot become a waiting receipt", async () => {
  const deps = dependencies();
  deps.runOpenAIShadowImpl = async () => ({ status: "completed", decision: { route: "human_review", urgent: true, automaticAllowed: false, confidence: "high", reviewReason: "clinical_risk", suggestedReply: "" } });
  const result = await processHumanResumeJob(job(), { env: ACTIVE_ENV, now: NOW, ...deps });
  assert.equal(result.reason, "possible_urgent_symptoms");
  assert.equal(deps.patientMessages.length, 0);
  assert.equal(deps.alerts[0].urgent, true);
});

test("inactive automation reschedules the job without attempting a reply", async () => {
  const deps = dependencies();
  const reschedules = [];
  deps.rescheduleHumanResumeImpl = async (input, dueAt) => {
    reschedules.push({ input, dueAt });
    return { status: "rescheduled" };
  };

  const result = await processHumanResumeJob(job(), {
    env: {
      ...ACTIVE_ENV,
      WHATSAPP_AUTOMATION_MODE: "shadow",
    },
    now: NOW,
    ...deps,
  });

  assert.equal(result.status, "automation_inactive");
  assert.equal(reschedules.length, 1);
  assert.equal(deps.patientMessages.length, 0);
});

test("a delayed clinic sales pitch is ignored without AI, alert, or patient reply", async () => {
  const deps = dependencies();
  let aiCalls = 0;
  deps.runOpenAIShadowImpl = async () => {
    aiCalls += 1;
    throw new Error("commercial outreach must stop before AI");
  };
  const salesPitch = [
    "Sou a Daniela, da The Baysse.",
    "Ajudamos clínicas a venderem mais usando os contatos que já têm no WhatsApp.",
    "Geramos R$ 200 mil em vendas e você teria 10 minutos para uma reunião com nosso analista?",
  ].join(" ");

  const result = await processHumanResumeJob(
    job({
      eventId: "commercial-sales-pitch",
      text: salesPitch,
      recentConversation: [
        {
          role: "assistant",
          source: "equipe_humana",
          text: "Mensagem humana anterior.",
        },
        {
          role: "patient",
          source: "paciente",
          text: salesPitch,
        },
      ],
    }),
    {
      env: ACTIVE_ENV,
      now: NOW,
      ...deps,
    },
  );

  assert.deepEqual(result, {
    status: "no_action",
    reason: "conversation_closing_or_ignored",
  });
  assert.equal(aiCalls, 0);
  assert.equal(deps.patientMessages.length, 0);
  assert.equal(deps.alerts.length, 0);
  assert.equal(deps.completions.length, 1);
  assert.equal(
    deps.completions[0].options.controlStatus,
    "human_active",
  );
});

test("a safe high-confidence answer resumes Bruna without an alert", async () => {
  const deps = dependencies();
  deps.runOpenAIShadowImpl = async () => ({
    status: "completed",
    decision: {
      route: "standard_reply",
      confidence: "high",
      automaticAllowed: true,
      urgent: false,
      suggestedReply:
        "A consulta é individual e serve para entender seus objetivos.",
      reviewReason: "",
    },
  });

  const result = await processHumanResumeJob(job(), {
    env: ACTIVE_ENV,
    now: NOW,
    ...deps,
  });

  assert.equal(result.status, "bruna_resumed");
  assert.equal(deps.patientMessages.length, 1);
  assert.equal(deps.alerts.length, 0);
  assert.equal(
    deps.completions[0].options.controlStatus,
    "bruna_resumed",
  );
});

test("a delayed short acceptance fulfills the prior human information offer", async () => {
  const deps = dependencies();
  let modelInput = null;
  deps.runOpenAIShadowImpl = async (input) => {
    modelInput = input;
    return {
      status: "completed",
      decision: {
        route: "standard_reply",
        confidence: "high",
        automaticAllowed: true,
        urgent: false,
        professional: "amanda",
        procedure: "lifting_cervical",
        replyCode: "CONTEXT-CONTINUE-01",
        suggestedReply:
          "Na consulta, a Dra. Amanda entende seus objetivos, avalia o rosto e o pescoço e explica possibilidades, limites e recuperação.",
        reviewReason: "context_continue:consulta",
      },
    };
  };

  const result = await processHumanResumeJob(
    job({
      text: "Sim",
      procedure: "lifting_cervical",
      recentConversation: [
        {
          role: "assistant",
          source: "equipe_humana",
          text:
            "Quer que eu te explique como funciona a consulta com ela?",
        },
        {
          role: "patient",
          source: "paciente",
          text: "Sim",
        },
      ],
    }),
    {
      env: ACTIVE_ENV,
      now: NOW,
      ...deps,
    },
  );

  assert.equal(result.status, "bruna_resumed");
  assert.equal(deps.patientMessages.length, 1);
  assert.equal(deps.alerts.length, 0);
  assert.equal(
    modelInput.policyHints.humanContextContinuationCandidate,
    true,
  );
  assert.equal(modelInput.replyContract.maxQuestions, 1);
  assert.match(deps.patientMessages[0].body, /Na consulta/);
});

test("a known patient coordination receives a short contextual acknowledgment", async () => {
  const deps = dependencies();
  deps.runOpenAIShadowImpl = async () => ({
    status: "completed",
    decision: {
      route: "standard_reply",
      confidence: "high",
      automaticAllowed: true,
      urgent: false,
      replyCode: "COORDINATION-ACK-01",
      suggestedReply:
        "Perfeito, Geraldo. Pode nos enviar os exames quando conseguir.",
      reviewReason: "semantic_coordination_candidate",
    },
  });
  const result = await processHumanResumeJob(
    job({
      patientName: "Geraldo",
      text:
        "Tudo bem? Eu acho que pode emitir sim. Vou tentar acessar os exames, se conseguir te passo, OK?",
      recentConversation: [
        {
          role: "assistant",
          source: "equipe_humana",
          text: "Estou te devendo uma NF também. Posso emitir?",
        },
        {
          role: "patient",
          source: "paciente",
          text:
            "Tudo bem? Eu acho que pode emitir sim. Vou tentar acessar os exames, se conseguir te passo, OK?",
        },
      ],
    }),
    {
      env: ACTIVE_ENV,
      now: NOW,
      ...deps,
    },
  );

  assert.equal(result.status, "bruna_resumed");
  assert.equal(deps.alerts.length, 0);
  assert.equal(deps.patientMessages.length, 1);
  assert.equal(
    deps.patientMessages[0].body,
    "Perfeito, Geraldo. Pode nos enviar os exames quando conseguir.",
  );
  assert.equal(deps.memory.length, 1);
});

test("a safe semantic ambiguity asks the patient one specific clarification", async () => {
  const deps = dependencies();
  deps.runOpenAIShadowImpl = async () => ({
    status: "completed",
    decision: {
      route: "standard_reply",
      confidence: "high",
      automaticAllowed: true,
      urgent: false,
      replyCode: "CONTEXT-CLARIFY-01",
      suggestedReply:
        "Quando você diz o outro, está falando do lifting facial ou da cervicoplastia?",
      reviewReason: "context_clarification:procedimento",
    },
  });

  const result = await processHumanResumeJob(
    job({
      text: "E o outro",
      recentConversation: [
        {
          role: "assistant",
          source: "equipe_humana",
          text:
            "A Dra. Amanda realiza lifting facial e cervicoplastia.",
        },
        {
          role: "patient",
          source: "paciente",
          text: "E o outro",
        },
      ],
    }),
    {
      env: ACTIVE_ENV,
      now: NOW,
      ...deps,
    },
  );

  assert.equal(result.status, "bruna_resumed");
  assert.equal(deps.alerts.length, 0);
  assert.equal(deps.patientMessages.length, 1);
  assert.equal(
    deps.patientMessages[0].body,
    "Quando você diz o outro, está falando do lifting facial ou da cervicoplastia?",
  );
});

test("a semantic reopen answers a new colloquial question after a human turn", async () => {
  const deps = dependencies();
  deps.runOpenAIShadowImpl = async () => ({
    status: "completed",
    decision: {
      route: "standard_reply",
      confidence: "high",
      automaticAllowed: true,
      urgent: false,
      professional: "amanda",
      procedure: "lifting_cervical",
      replyCode: "CONTEXT-REOPEN-01",
      suggestedReply:
        "Sim, a Dra. Amanda realiza cervicoplastia. É uma cirurgia feita em ambiente hospitalar, com anestesista e equipe cirúrgica.",
      reviewReason: "context_reopen:cervicoplastia",
    },
  });

  const result = await processHumanResumeJob(
    job({
      text: "Ai fazem cervicoplastia",
      procedure: "lifting_cervical",
      recentConversation: [
        {
          role: "assistant",
          source: "equipe_humana",
          text: "A Clínica LIV fica em Pinheiros, São Paulo.",
        },
        {
          role: "patient",
          source: "paciente",
          text: "Ai fazem cervicoplastia",
        },
      ],
    }),
    {
      env: ACTIVE_ENV,
      now: NOW,
      ...deps,
    },
  );

  assert.equal(result.status, "bruna_resumed");
  assert.equal(deps.alerts.length, 0);
  assert.equal(deps.patientMessages.length, 1);
  assert.match(deps.patientMessages[0].body, /realiza cervicoplastia/i);
});

test("a safe active conversation continues at night", async () => {
  const deps = dependencies();
  deps.runOpenAIShadowImpl = async () => ({
    status: "completed",
    decision: {
      route: "standard_reply",
      confidence: "high",
      automaticAllowed: true,
      urgent: false,
      suggestedReply:
        "Claro. A consulta serve para entender seus objetivos e esclarecer as possibilidades com calma.",
      reviewReason: "",
    },
  });

  const result = await processHumanResumeJob(job(), {
    env: ACTIVE_ENV,
    now: NIGHT_NOW,
    ...deps,
  });

  assert.equal(result.status, "bruna_resumed");
  assert.equal(deps.patientMessages.length, 1);
  assert.equal(deps.alerts.length, 0);
  assert.match(
    deps.patientMessages[0].body,
    /consulta serve para entender/,
  );
});

test("a due reply between midnight and 6am is deferred to morning", async () => {
  const deps = dependencies();
  const reschedules = [];
  deps.rescheduleHumanResumeImpl = async (input, dueAt) => {
    reschedules.push({ input, dueAt });
    return { status: "rescheduled" };
  };
  deps.runOpenAIShadowImpl = async () => {
    throw new Error("AI must not run in the extreme-night window");
  };

  const result = await processHumanResumeJob(job(), {
    env: ACTIVE_ENV,
    now: EXTREME_NIGHT_NOW,
    ...deps,
  });

  assert.equal(result.status, "deferred_to_morning");
  assert.equal(reschedules.length, 1);
  assert.equal(
    new Date(reschedules[0].dueAt).toISOString(),
    "2026-07-29T11:00:00.000Z",
  );
  assert.equal(deps.patientMessages.length, 0);
  assert.equal(deps.alerts.length, 0);
});

test("a requested next-morning continuation resumes with the actual context", async () => {
  const deps = dependencies();
  deps.runOpenAIShadowImpl = async () => {
    throw new Error("the scheduled morning opening is deterministic");
  };
  const result = await processHumanResumeJob(
    job({
      morningResume: true,
      patientName: "Lia Teste",
      procedure: "lifting_cervical",
      text: "Já está muito tarde. Amanhã a gente conversa, melhor né?",
      recentConversation: [
        { role: "patient", source: "paciente", text: "Papada, valor?" },
        {
          role: "assistant",
          source: "bruna",
          text:
            "Olá, Lia! Anotei sua mensagem sobre valores de lifting cervical. Como já é madrugada, retomaremos por aqui pela manhã.",
        },
        {
          role: "patient",
          source: "paciente",
          text: "Já está muito tarde. Amanhã a gente conversa, melhor né?",
        },
      ],
    }),
    {
      env: ACTIVE_ENV,
      now: NOW,
      ...deps,
    },
  );

  assert.equal(result.status, "bruna_resumed");
  assert.equal(result.reason, "scheduled_morning_resume");
  assert.equal(deps.patientMessages.length, 1);
  assert.match(deps.patientMessages[0].body, /^Bom dia, Lia!/);
  assert.match(deps.patientMessages[0].body, /valor de lifting cervical/i);
  assert.doesNotMatch(deps.patientMessages[0].body, /predomina|menu/i);
  assert.equal(deps.alerts.length, 0);
});

test("a generic procedure lead promised a morning return receives the contextual continuation without AI", async () => {
  const deps = dependencies();
  deps.runOpenAIShadowImpl = async () => {
    throw new Error("the generic morning continuation must be deterministic");
  };
  const result = await processHumanResumeJob(
    job({
      morningResume: true,
      patientName: "Marisa Barbosa MOTORISTA",
      procedure: "lifting_facial",
      text:
        "Olá! Quero saber sobre lifting facial com a Dra. Amanda. Ref. M26F01W-C06H01",
      receivedAt: "2026-08-27T08:49:00.000Z",
      recentConversation: [
        {
          role: "patient",
          source: "paciente",
          text:
            "Olá! Quero saber sobre lifting facial com a Dra. Amanda. Ref. M26F01W-C06H01",
        },
        {
          role: "assistant",
          source: "bruna",
          text:
            "Olá, Marisa! Anotei sua mensagem sobre lifting facial. Como já é madrugada, retomaremos por aqui pela manhã.",
        },
      ],
    }),
    {
      env: ACTIVE_ENV,
      now: NOW,
      ...deps,
    },
  );

  assert.equal(result.status, "bruna_resumed");
  assert.equal(result.reason, "scheduled_morning_resume");
  assert.equal(deps.patientMessages.length, 1);
  assert.match(deps.patientMessages[0].body, /^Bom dia, Marisa!/);
  assert.match(
    deps.patientMessages[0].body,
    /retomando sua mensagem sobre lifting facial/i,
  );
  assert.match(deps.patientMessages[0].body, /avaliação com a Dra\. Amanda/i);
  assert.doesNotMatch(
    deps.patientMessages[0].body,
    /M26F01W|Ref\.|o que você gostaria de entender/i,
  );
  assert.equal(deps.alerts.length, 0);
  assert.equal(deps.memory.length, 1);
  assert.equal(
    deps.completions[0].options.controlStatus,
    "bruna_resumed",
  );
});

test("a courtesy after the night receipt preserves the promised morning response", async () => {
  const deps = dependencies();
  const receivedAt = new Date(NOW - 5 * 3600000).toISOString();
  const turns = [
    {role:"user", source:"patient", text:"Quero saber sobre lifting facial", at:receivedAt},
    {role:"assistant", source:"bruna", text:"Como já é madrugada, retomaremos por aqui pela manhã.", at:new Date(NOW - 5 * 3600000 + 30000).toISOString()},
    {role:"user", source:"patient", text:"Ok, obrigada!", at:new Date(NOW - 5 * 3600000 + 60000).toISOString()},
  ];
  deps.readConversationTurnsImpl = async () => ({status:"completed",turns});
  deps.getDurableConversationContextImpl = async () => ({status:"completed",turns,pendingCommitments:[]});
  deps.runOpenAIShadowImpl = async () => { throw new Error("known promise needs no model"); };
  const result = await processHumanResumeJob(job({morningResume:true,text:turns[0].text,receivedAt,recentConversation:turns}),{env:ACTIVE_ENV,now:NOW,...deps});
  assert.equal(result.reason,"scheduled_morning_resume");
  assert.equal(deps.patientMessages.length,1);
  for (const text of ["Não quero mais", "Pode deixar que eu retorno", "Agora quero falar sobre outra cirurgia", "Ok, mas onde fica?"]) {
    turns[2].text=text; deps.patientMessages.length=0;
    const stopped = await processHumanResumeJob(job({morningResume:true,text:turns[0].text,receivedAt,recentConversation:turns}),{env:ACTIVE_ENV,now:NOW,...deps});
    assert.equal(stopped.status,"superseded",text);
    assert.equal(deps.patientMessages.length,0);
  }
});

test("a blocked morning continuation becomes a visible human fallback with the ready reply", async () => {
  const deps = dependencies();
  deps.runOpenAIShadowImpl = async () => {
    throw new Error("the generic morning continuation must be deterministic");
  };
  deps.sendControlledPatientReplyImpl = async () => ({
    status: "blocked",
    errorCode: "planned_reply_restarts_context",
  });

  const result = await processHumanResumeJob(
    job({
      morningResume: true,
      patientName: "Marisa",
      procedure: "lifting_facial",
      text: "Quero saber sobre lifting facial com a Dra. Amanda.",
      recentConversation: [
        {
          role: "assistant",
          source: "bruna",
          text:
            "Olá, Marisa! Anotei sua mensagem sobre lifting facial. Como já é madrugada, retomaremos por aqui pela manhã.",
        },
      ],
    }),
    {
      env: ACTIVE_ENV,
      now: NOW,
      ...deps,
    },
  );

  assert.equal(result.status, "delivery_failed");
  assert.equal(result.reason, "planned_reply_restarts_context");
  assert.equal(deps.patientMessages.length, 0);
  assert.equal(deps.alerts.length, 1);
  assert.equal(
    deps.alerts[0].expectedHumanResumeGeneration,
    "human-1",
  );
  assert.match(
    deps.alerts[0].messageText,
    /Sugestão para copiar após conferir:\s+Bom dia, Marisa!/i,
  );
  assert.equal(
    deps.completions[0].options.controlStatus,
    "waiting_human",
  );
});

test("the approved price range is sent after the human-resume window without an alert", async () => {
  const deps = dependencies();
  deps.runOpenAIShadowImpl = async () => ({
    status: "completed",
    decision: {
      route: "standard_reply",
      confidence: "high",
      automaticAllowed: true,
      urgent: false,
      replyCode: "LIFTING-PRICE-RANGE-01",
      suggestedReply: "Resposta semântica validada.",
      reviewReason: "lifting_price_range_direct",
    },
  });
  const result = await processHumanResumeJob(
    job({
      text: "Quanto custa o lifting facial?",
      recentConversation: [
        {
          role: "assistant",
          source: "equipe_humana",
          text: "O lifting é avaliado individualmente.",
        },
        {
          role: "patient",
          source: "paciente",
          text: "Quanto custa o lifting facial?",
        },
      ],
    }),
    {
      env: ACTIVE_ENV,
      now: NOW,
      ...deps,
    },
  );

  assert.equal(result.status, "bruna_resumed");
  assert.equal(result.reason, "lifting_price_range_direct");
  assert.equal(deps.patientMessages.length, 1);
  assert.match(deps.patientMessages[0].body, /R\$ 26 mil e R\$ 42 mil/);
  assert.match(deps.patientMessages[0].body, /referência para planejamento/i);
  assert.match(deps.patientMessages[0].body, /valor individual é definido após avaliação/i);
  assert.doesNotMatch(deps.patientMessages[0].body, /Eu sou a Bruna|^Ol[áa]/i);
  assert.equal((deps.patientMessages[0].body.match(/\?/g) || []).length, 0);
  assert.doesNotMatch(deps.patientMessages[0].body, /o que mais te incomoda/i);
  assert.match(deps.patientMessages[0].body, /plano cirúrgico.*hospital.*anestesia.*materiais/i);
  assert.doesNotMatch(deps.patientMessages[0].body, /https?:/);
  assert.equal(deps.alerts.length, 0);
  assert.equal(
    deps.completions[0].options.controlStatus,
    "bruna_resumed",
  );
});

test("a standalone safe question resumes from refreshed context without depending on the human wording", async () => {
  const deps = dependencies();
  const recentConversation = [
    {
      role: "assistant",
      source: "human",
      text:
        "Caso queira saber mais sobre o trabalho da Dra.: https://draamandaschroeder.com.br/lifting-cervical",
      at: "2026-08-26T21:58:31.000Z",
    },
    {
      role: "patient",
      source: "paciente",
      text:
        "Você poderia passar o valor aproximado dessa cirurgia? Obrigada",
      at: "2026-08-26T22:41:02.000Z",
    },
  ];
  deps.readConversationTurnsImpl = async () => ({
    status: "completed",
    turns: recentConversation,
  });
  let semanticInput = null;
  deps.runOpenAIShadowImpl = async (input) => {
    semanticInput = input;
    return {
      status: "completed",
      decision: {
        route: "standard_reply",
        confidence: "high",
        automaticAllowed: true,
        urgent: false,
        professional: "amanda",
        procedure: "lifting_cervical",
        replyCode: "LIFTING-PRICE-RANGE-01",
        suggestedReply: "Resposta semântica validada.",
        reviewReason: "lifting_price_range_direct",
      },
    };
  };

  const result = await processHumanResumeJob(
    job({
      patientName: "Leila",
      procedure: "lifting_cervical",
      text:
        "Você poderia passar o valor aproximado dessa cirurgia? Obrigada",
      receivedAt: "2026-08-26T22:41:02.000Z",
      recentConversation: [recentConversation[1]],
    }),
    {
      env: ACTIVE_ENV,
      now: Date.parse("2026-08-26T22:51:02.000Z"),
      ...deps,
    },
  );

  assert.equal(result.status, "bruna_resumed");
  assert.equal(result.reason, "lifting_price_range_direct");
  assert.equal(deps.patientMessages.length, 1);
  assert.equal(deps.alerts.length, 0);
  assert.equal(semanticInput.recentConversation.length, 2);
  assert.match(
    semanticInput.recentConversation[0].text,
    /Caso queira saber mais/,
  );
  assert.match(deps.patientMessages[0].body, /R\$ 18 mil e R\$ 26 mil/);
});

for (const conflictingCode of ["LIFTING-PRICE-RANGE-01", "SURGICAL-PRICE-INITIAL-01"]) {
test(`a deterministic code with a conflicting procedure fails closed: ${conflictingCode}`, async () => {
  const deps = dependencies();
  deps.runOpenAIShadowImpl = async () => ({
    status: "completed",
    decision: {
      route: "standard_reply",
      confidence: "high",
      automaticAllowed: true,
      urgent: false,
      professional: "amanda",
      procedure: "blefaroplastia",
      replyCode: conflictingCode,
      suggestedReply: "A pergunta é sobre o valor da blefaroplastia.",
      reviewReason: "lifting_price_range_direct",
    },
  });

  const result = await processHumanResumeJob(
    job({
      text: "Quanto custa o lifting facial?",
      procedure: "lifting_facial",
    }),
    {
      env: ACTIVE_ENV,
      now: NOW,
      ...deps,
    },
  );

  assert.equal(result.status, "waiting_human");
  assert.equal(result.reason, "deterministic_context_mismatch");
  assert.equal(deps.patientMessages.length, 0);
  assert.equal(deps.alerts.length, 1);
});

}

test("another surgical price still waits for human review with a complete suggestion", async () => {
  const deps = dependencies();
  deps.sendControlledPatientReplyImpl = async (input) => {
    deps.patientMessages.push(input);
    return { status: "completed" };
  };
  const result = await processHumanResumeJob(
    job({
      eventId: "patient-price-blefaroplasty",
      procedure: "blefaroplastia",
      text: "Quanto custa a blefaroplastia superior?",
      recentConversation: [
        {
          role: "assistant",
          source: "bruna",
          text: INITIAL_PRICE_REPLY,
        },
        {
          role: "patient",
          source: "paciente",
          text: "Quanto custa a blefaroplastia superior?",
        },
      ],
    }),
    {
      env: ACTIVE_ENV,
      now: NOW,
      ...deps,
    },
  );

  assert.equal(result.status, "waiting_human");
  assert.equal(result.holdingSent, true);
  assert.equal(deps.patientMessages.length, 1);
  assert.doesNotMatch(deps.patientMessages[0].body, /R\$/);
  assert.doesNotMatch(deps.patientMessages[0].body, /Eu sou a Bruna|^Ol[áa]/i);
  assert.equal(deps.alerts.length, 1);
  assert.match(deps.alerts[0].messageText, /entre R\$ 14 mil e R\$ 18 mil/);
  assert.match(deps.alerts[0].messageText, /não é um orçamento fechado/);
  assert.match(deps.alerts[0].messageText, /Base histórica interna/);
  assert.match(deps.alerts[0].messageText, /confirmar valores atuais/);
  assert.doesNotMatch(deps.alerts[0].messageText, /Prefere manhã ou tarde/);
});

test('blefaroplastia resumption honors the approved scope and semantic veto', async () => {
  for (const veto of [false,true]) {
    const deps = dependencies();
    deps.runOpenAIShadowImpl = async input => {
      assert.equal(input.policyHints.deterministicReplyCode,'BLEFAROPLASTIA-PRICE-RANGE-01');
      return {status:'completed',decision:{route:veto?'human_review':'standard_reply',confidence:'high',
        automaticAllowed:!veto,urgent:false,professional:'amanda',procedure:'blefaroplastia',
        replyCode:'BLEFAROPLASTIA-PRICE-RANGE-01',suggestedReply:input.policyHints.deterministicReplyPreview}};
    };
    const result = await processHumanResumeJob(job({text:'Qual o valor da blefaroplastia superior e inferior?',
      procedure:'blefaroplastia'}), {env:ACTIVE_ENV,now:NOW,...deps});
    if (veto) {
      assert.ok(deps.patientMessages.every(m=>!/R\$/.test(m.body)),JSON.stringify(result));
    } else {
      assert.equal(deps.patientMessages.length,1,JSON.stringify(result));
      assert.match(deps.patientMessages[0].body,/superior e inferior.*R\$ 10 mil e R\$ 18 mil/);
      assert.equal(deps.alerts.length,0);
    }
  }
});

test("direct lifting price resume does not repeat the composition guide", async () => {
  const deps = dependencies();
  deps.runOpenAIShadowImpl = async () => ({
    status: "completed",
    decision: {
      route: "standard_reply",
      confidence: "high",
      automaticAllowed: true,
      urgent: false,
      replyCode: "LIFTING-PRICE-RANGE-01",
      suggestedReply: "Resposta semântica validada.",
      reviewReason: "lifting_price_range_direct",
    },
  });
  const result = await processHumanResumeJob(
    job({
      text: "Quanto custa o lifting facial?",
      recentConversation: [
        {
          role: "assistant",
          source: "equipe_humana",
          text:
            "Guia: https://draamandaschroeder.com.br/conteudos/quanto-custa-cirurgia-plastica-facial-sao-paulo/",
        },
        {
          role: "patient",
          source: "paciente",
          text: "Quanto custa o lifting facial?",
        },
      ],
    }),
    {
      env: ACTIVE_ENV,
      now: NOW,
      ...deps,
    },
  );

  assert.equal(result.status, "bruna_resumed");
  assert.match(
    deps.patientMessages[0].body,
    /entre R\$ 26 mil e R\$ 42 mil/,
  );
  assert.doesNotMatch(
    deps.patientMessages[0].body,
    /quanto-custa-cirurgia-plastica-facial-sao-paulo/,
  );
  assert.doesNotMatch(deps.patientMessages[0].body, /https?:\/\//);
  assert.match(deps.patientMessages[0].body, /não é um orçamento fechado/i);
  assert.match(deps.patientMessages[0].body, /valor individual é definido após avaliação/i);
  assert.equal(deps.alerts.length, 0);
});

test("a cervical price resume keeps the cervical procedure and its own range", async () => {
  const deps = dependencies();
  deps.runOpenAIShadowImpl = async () => ({
    status: "completed",
    decision: {
      route: "standard_reply",
      confidence: "high",
      automaticAllowed: true,
      urgent: false,
      professional: "amanda",
      procedure: "lifting_cervical",
      replyCode: "LIFTING-PRICE-RANGE-01",
      suggestedReply: "Resposta semântica validada.",
      reviewReason: "lifting_price_range_direct",
    },
  });
  const result = await processHumanResumeJob(
    job({
      procedure: "lifting_cervical",
      text: "Sim, pode me passar",
      recentConversation: [
        {
          role: "assistant",
          source: "bruna",
          text: "Este guia explica o orçamento: https://draamandaschroeder.com.br/conteudos/quanto-custa-cirurgia-plastica-facial-sao-paulo/ Se você quiser, posso te passar uma faixa geral como referência inicial.",
        },
        {
          role: "patient",
          source: "paciente",
          text: "Sim, pode me passar",
        },
      ],
    }),
    {
      env: ACTIVE_ENV,
      now: NOW,
      ...deps,
    },
  );

  assert.equal(result.status, "bruna_resumed");
  assert.equal(deps.patientMessages.length, 1);
  assert.match(
    deps.patientMessages[0].body,
    /cervicoplastia \(lifting cervical\) tem uma referência entre R\$ 18 mil e R\$ 26 mil/i,
  );
  assert.doesNotMatch(
    deps.patientMessages[0].body,
    /Minilifting|R\$ 25 mil|R\$ 42 mil/i,
  );
  assert.doesNotMatch(deps.patientMessages[0].body, /https?:\/\//);
  assert.equal(deps.alerts.length, 0);
});

test("an accepted otoplasty range offer resumes with the approved range once", async () => {
  const deps = dependencies();
  deps.runOpenAIShadowImpl = async () => ({
    status: "completed",
    decision: {
      route: "standard_reply",
      confidence: "high",
      automaticAllowed: true,
      urgent: false,
      professional: "amanda",
      procedure: "otoplastia",
      replyCode: "OTOPLASTY-PRICE-RANGE-01",
      suggestedReply: "Resposta semântica validada.",
      reviewReason: "otoplasty_price_range_direct",
    },
  });
  const result = await processHumanResumeJob(
    job({
      procedure: "otoplastia",
      text: "Pode me passar a faixa, sim",
      recentConversation: [
        {
          role: "assistant",
          source: "bruna",
          text:
            "Este guia explica o orçamento: https://draamandaschroeder.com.br/conteudos/quanto-custa-cirurgia-plastica-facial-sao-paulo/ Se você quiser, posso te passar uma faixa geral como referência inicial.",
        },
        {
          role: "patient",
          source: "paciente",
          text: "Pode me passar a faixa, sim",
        },
      ],
    }),
    {
      env: ACTIVE_ENV,
      now: NOW,
      ...deps,
    },
  );

  assert.equal(result.status, "bruna_resumed");
  assert.equal(deps.patientMessages.length, 1);
  assert.match(
    deps.patientMessages[0].body,
    /otoplastia tem uma referência entre R\$ 8 mil e R\$ 14 mil/i,
  );
  assert.match(deps.patientMessages[0].body, /valor individual é definido após avaliação/i);
  assert.match(deps.patientMessages[0].body, /plano cirúrgico, a equipe, o hospital, a anestesia e os materiais/i);
  assert.doesNotMatch(deps.patientMessages[0].body, /https?:\/\//);
  assert.equal(deps.alerts.length, 0);
});

test("the approved lifting price may continue directly at night", async () => {
  const deps = dependencies();
  deps.runOpenAIShadowImpl = async () => ({
    status: "completed",
    decision: {
      route: "standard_reply",
      confidence: "high",
      automaticAllowed: true,
      urgent: false,
      replyCode: "LIFTING-PRICE-RANGE-01",
      suggestedReply: "Resposta semântica validada.",
      reviewReason: "lifting_price_range_direct",
    },
  });
  const result = await processHumanResumeJob(
    job({
      text: "Quanto custa o lifting facial?",
      recentConversation: [
        {
          role: "assistant",
          source: "equipe_humana",
          text: INITIAL_PRICE_REPLY,
        },
        {
          role: "patient",
          source: "paciente",
          text: "Quanto custa o lifting facial?",
        },
      ],
    }),
    {
      env: ACTIVE_ENV,
      now: NIGHT_NOW,
      ...deps,
    },
  );

  assert.equal(result.status, "bruna_resumed");
  assert.equal(deps.patientMessages.length, 1);
  assert.match(
    deps.patientMessages[0].body,
    /[Ll]ifting facial(?:\:| tem uma referência) entre R\$ 26 mil e R\$ 42 mil/,
  );
  assert.doesNotMatch(deps.patientMessages[0].body, /https?:\/\//);
  assert.match(deps.patientMessages[0].body, /valor individual é definido após avaliação/i);
  assert.doesNotMatch(deps.patientMessages[0].body, /retorno pela manhã/);
  assert.equal(deps.alerts.length, 0);
});

test("low confidence receives a delayed receipt after the review alert", async () => {
  const deps = dependencies();
  deps.runOpenAIShadowImpl = async () => ({
    status: "completed",
    decision: {
      route: "human_review",
      confidence: "medium",
      automaticAllowed: false,
      urgent: false,
      suggestedReply: "",
      reviewReason: "needs_confirmation",
    },
  });

  const result = await processHumanResumeJob(job(), {
    env: ACTIVE_ENV,
    now: NOW,
    ...deps,
  });

  assert.equal(result.status, "waiting_human");
  assert.equal(result.holdingSent, true);
  assert.equal(deps.patientMessages.length, 1);
  assert.equal(HUMAN_RESUME_HOLDING_MESSAGE, "");
  assert.equal(deps.alerts.length, 1);
  assert.equal(
    deps.completions[0].options.controlStatus,
    "waiting_human",
  );
});

test("an explicit deferral stays silent without creating a human task", async () => {
  const deps = dependencies();
  const result = await processHumanResumeJob(
    job({
      text: "Entendi, vou pensar com calma",
      recentConversation: [
        {
          role: "assistant",
          source: "equipe_humana",
          text: "Aqui estão as informações sobre a consulta.",
        },
        {
          role: "patient",
          source: "paciente",
          text: "Entendi, vou pensar com calma",
        },
      ],
    }),
    {
      env: ACTIVE_ENV,
      now: NOW,
      ...deps,
    },
  );

  assert.equal(result.status, "no_action");
  assert.equal(deps.patientMessages.length, 0);
  assert.equal(deps.alerts.length, 0);
});

test("new human activity cancels the automatic send and alert", async () => {
  const deps = dependencies();
  deps.isHumanResumeClaimCurrentImpl = async () => false;
  deps.runOpenAIShadowImpl = async () => ({
    status: "completed",
    decision: {
      route: "standard_reply",
      confidence: "high",
      automaticAllowed: true,
      urgent: false,
      suggestedReply: "Resposta que não deve ser enviada.",
      reviewReason: "",
    },
  });

  const result = await processHumanResumeJob(job(), {
    env: ACTIVE_ENV,
    now: NOW,
    ...deps,
  });

  assert.equal(result.status, "superseded");
  assert.equal(deps.patientMessages.length, 0);
  assert.equal(deps.alerts.length, 0);
  assert.equal(deps.completions.length, 0);
});

test("a reply sent after the patient message cancels a stale resume job", async () => {
  const deps = dependencies();
  deps.readConversationTurnsImpl = async () => ({
    status: "completed",
    turns: [
      {
        role: "user",
        source: "patient",
        text: "Pode ser realizado pelo convênio?",
        at: "2026-07-28T15:00:00.000Z",
      },
      {
        role: "assistant",
        source: "human",
        text: "Pode ser avaliado durante a consulta.",
        at: "2026-07-28T15:01:00.000Z",
      },
    ],
  });
  deps.runOpenAIShadowImpl = async () => {
    throw new Error("AI must not run after the question was answered");
  };

  const result = await processHumanResumeJob(job(), {
    env: ACTIVE_ENV,
    now: NOW,
    ...deps,
  });

  assert.equal(result.status, "superseded");
  assert.equal(result.reason, "newer_outbound_reply");
  assert.equal(deps.patientMessages.length, 0);
  assert.equal(deps.alerts.length, 0);
  assert.equal(
    deps.completions[0].options.controlStatus,
    "human_active",
  );
});

test("an acknowledgment after a human booking confirmation stays silent", async () => {
  const deps = dependencies();
  const result = await processHumanResumeJob(
    job({
      text: "Ok obrigada",
      recentConversation: [
        {
          role: "assistant",
          source: "equipe_humana",
          text: "Pode sim! Remanejamos e dá pra te receber às 11h.",
        },
        {
          role: "patient",
          source: "paciente",
          text: "Ok obrigada",
        },
      ],
    }),
    {
      env: ACTIVE_ENV,
      now: NOW,
      ...deps,
    },
  );

  assert.equal(result.status, "no_action");
  assert.equal(deps.patientMessages.length, 0);
  assert.equal(deps.alerts.length, 0);
  assert.equal(
    deps.completions[0].options.controlStatus,
    "human_active",
  );
});

test("a post-quote farewell never becomes an appointment message", async () => {
  const deps = dependencies();
  deps.runOpenAIShadowImpl = async () => {
    throw new Error("AI must not run for a post-quote farewell");
  };
  const text = "Boa noite! Ok, vamos vê lá. Obg, ótimo descanso";
  const result = await processHumanResumeJob(
    job({
      text,
      recentConversation: [
        {
          role: "assistant",
          source: "equipe_humana",
          text:
            "Boa noite, tudo bem? O orçamento cirúrgico foi enviado por e-mail. Se tiver alguma dúvida, pode nos enviar por aqui. Uma boa noite!",
        },
        {
          role: "patient",
          source: "paciente",
          text,
        },
      ],
    }),
    {
      env: ACTIVE_ENV,
      now: NIGHT_NOW,
      ...deps,
    },
  );

  assert.equal(result.status, "no_action");
  assert.equal(deps.patientMessages.length, 0);
  assert.equal(deps.alerts.length, 0);
  assert.equal(
    deps.completions[0].options.controlStatus,
    "human_active",
  );
});

test("an attendance confirmation after a human reminder stays silent", async () => {
  const deps = dependencies();
  const result = await processHumanResumeJob(
    job({
      text: "Bom dia! Pode sim",
      recentConversation: [
        {
          role: "assistant",
          source: "equipe_humana",
          text:
            "Você tem um horário agendado com a Dra. Amanda hoje às 15:00. Posso confirmar sua presença?",
        },
        {
          role: "patient",
          source: "paciente",
          text: "Bom dia! Pode sim",
        },
      ],
    }),
    {
      env: ACTIVE_ENV,
      now: NOW,
      ...deps,
    },
  );

  assert.equal(result.status, "no_action");
  assert.equal(result.reason, "appointment_attendance_confirmed");
  assert.equal(deps.patientMessages.length, 0);
  assert.equal(deps.alerts.length, 0);
  assert.equal(
    deps.completions[0].options.controlStatus,
    "human_active",
  );
});

test("thinking and promising to return later stays silent even after a clinic question", async () => {
  const deps = dependencies();
  const result = await processHumanResumeJob(
    job({
      text:
        "Legal, obrigada. Ainda estou pensando mas qlqr coisa volto com vc",
      recentConversation: [
        {
          role: "assistant",
          source: "equipe_humana",
          text: "Você gostaria que eu verificasse mais alguma informação?",
        },
        {
          role: "patient",
          source: "paciente",
          text:
            "Legal, obrigada. Ainda estou pensando mas qlqr coisa volto com vc",
        },
      ],
    }),
    {
      env: ACTIVE_ENV,
      now: NOW,
      ...deps,
    },
  );

  assert.equal(result.status, "no_action");
  assert.equal(deps.patientMessages.length, 0);
  assert.equal(deps.alerts.length, 0);
  assert.equal(
    deps.completions[0].options.controlStatus,
    "human_active",
  );
});

for (const stage of [1, 2, 3, 4]) {
  test('morning context failure at lookup '+stage+' stays queued without becoming human takeover', async()=>{
    const deps=dependencies(); let calls=0; const retries=[]; const emails=[];
    const input=job({morningResume:true,attempts:3,receivedAt:new Date(NOW-4*3600000).toISOString(),text:'Quero saber sobre lifting facial com a Dra. Amanda.',recentConversation:[{role:'assistant',source:'bruna',text:'Como já é madrugada, retomaremos por aqui pela manhã.'}]});
    deps.callClassificationSheetsImpl=async(action,payload,options)=>{assert.equal(options.timeoutMs,20000);return ++calls===stage?{status:'failed',errorCode:'timeout'}:{status:'completed',data:{relationship:{state:'unknown',contactPreferenceChecked:true,neverBotReply:false}}};};
    deps.rescheduleHumanResumeImpl=async(_job,dueAt)=>{retries.push(dueAt);return {status:'completed'};};
    deps.sendReviewAlertEmailCopyImpl=async payload=>{emails.push(payload);return {status:'completed'};};
    const result=await processHumanResumeJob(input,{env:{...ACTIVE_ENV,WHATSAPP_HUMAN_RESUME_BACKGROUND_ENABLED:'true'},now:NOW,...deps});
    assert.equal(result.status,'contact_context_unavailable',JSON.stringify(result));
    assert.equal(deps.patientMessages.length,0);
    assert.equal(deps.completions.length,0);
    assert.deepEqual(retries,[NOW+5*60000]);
    assert.equal(emails.length,1);
    assert.equal(emails[0].eventId,input.eventId+'-morning-delay-alert');
    assert.match(emails[0].messageText,/RETORNO PROMETIDO/);
  });
}

test('morning delay alert reuses its ID and a failed email never removes the pending job', async()=>{
  const deps=dependencies(), retries=[], ids=[];
  deps.readConversationTurnsImpl=async()=>({status:'failed',turns:[]});
  deps.rescheduleHumanResumeImpl=async(_job,dueAt)=>{retries.push(dueAt);return {status:'completed'};};
  deps.sendReviewAlertEmailCopyImpl=async payload=>{ids.push(payload.eventId);return {status:'failed'};};
  for(const attempts of [3,4]) await processHumanResumeJob(job({morningResume:true,attempts}),{env:ACTIVE_ENV,now:NOW,...deps});
  assert.equal(retries.length,2);assert.equal(ids[0],ids[1]);assert.equal(deps.patientMessages.length,0);assert.equal(deps.completions.length,0);
});

for (const intervened of [false,true]) test("morning preserves Friday after a night fee receipt, human="+intervened,async()=>{
  const deps=dependencies();
  const text="Quanto custa a avaliação e tem sexta à tarde?";
  const receipt={role:"assistant",source:"bruna",eventId:"patient-1:extreme-night-acknowledgement",at:"2026-07-28T15:00:05Z",
    text:"A consulta online custa R$ 500. A equipe precisa conferir a disponibilidade para sexta à tarde. Como já é madrugada, podemos continuar por aqui no horário de atendimento."};
  const turns=[{role:"patient",source:"paciente",text,at:"2026-07-28T15:00:00Z"},receipt];
  if(intervened) turns.push({role:"assistant",source:"equipe_humana",text:"Confirmado",at:"2026-07-28T15:02:00Z"});
  deps.getDurableConversationContextImpl=async()=>({status:"completed",turns,pendingCommitments:[]});
  deps.runOpenAIShadowImpl=async()=>assert.fail("do not rewrite a resolved question");
  const result=await processHumanResumeJob(job({morningResume:true,professional:"amanda",procedure:null,text,recentConversation:turns.slice(0,2)}),
    {env:ACTIVE_ENV,now:NOW,...deps});
  assert.equal(deps.patientMessages.length,0);
  assert.equal(result.status,intervened?"superseded":"waiting_human");
  assert.equal(deps.alerts.length,intervened?0:1);
  if(!intervened) {
    const alert=deps.alerts[0].messageText;
    assert.match(alert,/sexta à tarde/);
    assert.match(alert,/Rascunho para completar[\s\S]*consulta online com a Dra\. Amanda/);
    assert.doesNotMatch(alert,/Sala 1|consulta presencial/);
  }
});
