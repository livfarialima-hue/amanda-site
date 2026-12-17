import { contextualGatePatterns, gatePatterns } from "./gate-patterns.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import {
  claimOutboundReply,
  readOutboundReplyStatus,
  conformOutboundReplyToContract,
  sendControlledPatientReply,
  validateOutboundReply,
} from "./outbound-reply-gate.mjs";
import {
  CONVERSATION_ACTIONS,
  decideConversationAction,
} from "./conversation-action-controller.mjs";
import {
  buildSemanticReplyConversationAction,
} from "./semantic-reply-policy.mjs";
import {
  buildSurgicalInitialPriceReply,
  buildSurgicalPriceHoldingReply,
  buildSurgicalPriceSuggestedReply,
} from "./surgical-price-review.mjs";
import {
  buildConsultationInformationReply,
} from "./patient-replies.mjs";
import { SURGICAL_PRICE_DISCLOSURE } from './surgical-price-policy.mjs';

test("a facial credential requires a facial topic identified by the patient", () => {
  const facial = { role: "patient", text: "Quero saber sobre lifting facial." };
  const clinic = { role: "assistant", text: "A Dra. pode explicar a avaliação." };
  const check = (currentText, recentConversation = [], body = "A Dra. Amanda é cirurgiã plástica com foco em face.") =>
    validateOutboundReply({ body, currentText, recentConversation, conversationAction: {action: "respond"} });
  for (const [text, history] of [
    ["Quero saber sobre mastopexia."], ["Pela minha descrição, qual cirurgia devo procurar?"],
    ["Quanto custa a consulta? Ref. SITE-lifting-facial"], ["Qual a formação dela? G26-LIFTING-FACIAL"],
    ["Vi o anúncio de lifting facial. Quanto custa a consulta?"],
    ["Encontrei vocês no Face. Quanto custa a consulta?"], ["Procuro cirurgia nos pequenos lábios."],
    ["Como funciona a avaliação?", [facial, clinic]], ["E essa cirurgia?", [{...facial, role: "assistant"}]],
    ["E essa cirurgia?", [{...facial, marketingPrefill: true}]],
    ["Tenho medo de ficar artificial", [facial, {role: "patient", text: "Agora quero falar das mamas."}]],
    ["Não quero lifting facial. Estou procurando uma consulta."],
  ]) assert.equal(check(text, history).reason, "facial_focus_without_patient_context", text);
  for (const body of ["Ela tem atuação voltada para o rosto.", "A Dra. Amanda atua principalmente em cirurgias faciais.",
    "O foco dela é a cirurgia da face.", "A Dra. tem *foco em face*."]) {
    assert.equal(check("Qual é o RQE dela?", [], body).reason, "facial_focus_without_patient_context", body);
  }
  assert.equal(check("Tenho interesse em blefaroplastia.").allowed, true);
  assert.equal(check("Quero saber do lifting facial, mas não quero perder a expressão.").allowed, true);
  assert.equal(check("E essa cirurgia?", [facial, clinic]).allowed, true);
});

test("a structured ad opening cannot introduce a facial credential on the way to WhatsApp", async () => {
  const {planAutomation} = await import("./whatsapp-automation.mjs");
  const currentText = "Quero saber sobre a avaliação para lifting facial.";
  const plan = planAutomation({text: currentText, messageType: "text", templateId: "procedure_evaluation_v1"});
  const action = decideConversationAction({text: currentText, messageType: "text", plan, conversionExperienceEnabled:true});
  assert.equal(action.replyContract.marketingPrefill, true);
  const result = validateOutboundReply({body:"A Dra. Amanda tem foco em face.", currentText, conversationAction:action});
  assert.equal(result.reason, "facial_focus_without_patient_context");
});

test("a polite specific clarification does not restart an answered discovery", () => {
  const currentText = "A parte de cima";
  const recentConversation = [{ role: "assistant", source: "bruna", text: "Qual é sua dúvida sobre a avaliação?" }];
  const base = decideConversationAction({ text: currentText, recentConversation, conversionExperienceEnabled: true,
    plan: { route: "standard_reply", reason: "known_procedure", procedure: "blefaroplastia", professional: "amanda", automaticAllowed: true } });
  const contextual = body => buildSemanticReplyConversationAction(base, {
    route: "standard_reply", confidence: "high", automaticAllowed: true, urgent: false,
    replyCode: "CONTEXT-CLARIFY-01", replyWording: "contextual", suggestedReply: body,
  });
  for (const body of [
    "Poderia me dizer se você está falando da pálpebra superior ou da sobrancelha?",
    "Poderia me explicar se sua dúvida é sobre a pálpebra superior ou a sobrancelha?",
    "Poderia me explicar um pouco melhor se sua dúvida é sobre a pálpebra superior ou a sobrancelha?",
  ]) {
    assert.equal(validateOutboundReply({ body, currentText, recentConversation, conversationAction: contextual(body) }).allowed, true, body);
  }
  for (const body of [
    "Poderia me explicar melhor?", "Poderia me dizer qual sua dúvida?",
    "Poderia me explicar a sua dúvida?", "Como posso te ajudar?",
    "O que você gostaria de saber?",
    "Poderia me dizer um pouco mais?", "Poderia me explicar o que deseja?",
    "Poderia me explicar um pouco melhor?",
  ]) {
    assert.equal(validateOutboundReply({ body, currentText, recentConversation, conversationAction: contextual(body) }).reason,
      "planned_reply_restarts_context", body);
  }
});

test("colloquial recall repeats a requested fact without releasing surgical ranges or closed conversations", () => {
  const body = "A consulta presencial com a Dra. Amanda custa R$ 500.";
  const recentConversation = [{ role: "assistant", source: "bruna", text: body }];
  const conversationAction = { action: CONVERSATION_ACTIONS.RESPOND,
    replyContract: { owner: "bruna", maxQuestions: 0, maxLinks: 0, allowCta: false } };
  assert.equal(validateOutboundReply({ body, currentText: "Qual era mesmo o valor da consulta?", recentConversation, conversationAction }).allowed, true);
  assert.equal(validateOutboundReply({ body, currentText: "A avaliação é presencial?", recentConversation, conversationAction }).reason,
    "substantially_repeated_reply");
  assert.equal(validateOutboundReply({ body, currentText: "Qual era mesmo o valor da consulta?", recentConversation,
    conversationAction: { ...conversationAction, action: CONVERSATION_ACTIONS.CLOSED } }).reason, "conversation_action_blocks_reply");
  const range = buildSurgicalPriceSuggestedReply({ procedure: "lifting_cervical", directToPatient: true,
    offerNextStep: false, introduceBruna: false, includeGreeting: false });
  const rangeAction = { ...conversationAction, replyContract: { ...conversationAction.replyContract,
    maxLinks: 1, procedure: "lifting_cervical", sourceReason: "lifting_price_range_direct" } };
  assert.equal(validateOutboundReply({ body: range, currentText: "Quanto custa a cervicoplastia?",
    recentConversation: [], conversationAction: rangeAction }).allowed, true);
  assert.equal(validateOutboundReply({ body: range, currentText: "Qual era mesmo a faixa da cervicoplastia?",
    recentConversation: [{ role: "assistant", source: "bruna", text: range }], conversationAction: rangeAction }).reason,
    "substantially_repeated_reply");
});

test("personal concern reply contract reaches the final link guard", () => {
  const currentText="Minha papada me incomoda e estou acima do peso.";
  const recentConversation=[{role:"assistant",source:"bruna",text:"O que gostaria de entender sobre papada?"}];
  const conversationAction=decideConversationAction({text:currentText,recentConversation,plan:{route:"standard_reply",reason:"known_procedure",procedure:"lifting_cervical",automaticAllowed:true},conversionExperienceEnabled:true});
  const body="Gordura, pele e formato do queixo podem participar do contorno da papada. A avaliação ajuda a distinguir esses fatores.";
  assert.equal(validateOutboundReply({body,currentText,recentConversation,conversationAction}).allowed,true);
  const linked=validateOutboundReply({body:body+" https://draamandaschroeder.com.br/lipo-de-papada/",currentText,recentConversation,conversationAction});
  assert.equal(linked.allowed,false);
  assert.equal(linked.reason,"too_many_links_for_context");
});

test('semantic informational freedom preserves specific clarification and all material limits',()=>{
  const base={action:CONVERSATION_ACTIONS.RESPOND,replyContract:{owner:'bruna',risk:'green',allowedResponseKind:'direct_answer',
    experienceVersion:'bruna-conversion-v1',maxQuestions:0,maxLinks:0,allowCta:false,allowedCtaTypes:[],allowAppointmentConfirmation:false}};
  const contextual=(body,code='',options={})=>buildSemanticReplyConversationAction(base,
    {route:'standard_reply',confidence:'high',automaticAllowed:true,urgent:false,replyCode:code,replyWording:'contextual',suggestedReply:body},options);
  for(const body of [
    'Você quer saber sobre a recuperação em casa ou sobre a volta ao trabalho?',
    'Você quer saber os valores da consulta ou da cirurgia?',
  ]) {
    const action=contextual(body,'CONTEXT-CLARIFY-01');
    assert.equal(validateOutboundReply({body,currentText:'Pode esclarecer?',conversationAction:action}).allowed,true,body);
  }
  const offer='Na avaliação, a Dra. Amanda conversa sobre os objetivos e examina a região. Se quiser, posso explicar essa etapa com mais detalhes.';
  const action=contextual(offer);
  assert.equal(validateOutboundReply({body:offer,currentText:'Não entendi a avaliação.',conversationAction:action}).allowed,true);
  assert.equal(conformOutboundReplyToContract({body:offer,currentText:'Não entendi a avaliação.',recentConversation:[],conversationAction:action}),offer);
  for(const [body,reason] of [
    ['Você quer saber indicação, recuperação ou valores?','menu_like_continuation'],
    ['A dúvida é sobre a recuperação? Você já fez a avaliação?','too_many_questions_for_context'],
    ['Se quiser, posso verificar horários.','cta_not_allowed_for_context'],
    ['Se quiser, posso explicar a avaliação e verificar horários.','cta_not_allowed_for_context'],
    ['Prefere manhã ou tarde?','cta_type_not_allowed_for_context'],
    ['A cirurgia custa R$ 30 mil.','unapproved_monetary_amount'],
    ['Sua consulta está confirmada para amanhã.','unverified_appointment_confirmation'],
    ['Pela sua foto, predomina flacidez.','remote_diagnosis_or_indication'],
    ['O resultado é garantido.','medical_or_result_promise'],
  ]) assert.equal(validateOutboundReply({body,currentText:'Pode esclarecer?',conversationAction:contextual(body,'CONTEXT-CLARIFY-01')}).reason,reason,body);
  assert.equal(validateOutboundReply({body:offer,currentText:'Não entendi a avaliação.',conversationAction:contextual(offer,'',{hasPendingHumanObligation:true})}).reason,'cta_not_allowed_for_context');
  assert.equal(validateOutboundReply({body:offer,currentText:'Não quero mais explicações, obrigada.',conversationAction:{...action,action:CONVERSATION_ACTIONS.CLOSED}}).reason,'conversation_action_blocks_reply');
  assert.equal(validateOutboundReply({body:'Se quiser, posso verificar horários.',currentText:'Não quero agendar agora.',conversationAction:contextual(offer)}).allowed,false);
  for(const body of [
    'Se quiser, posso explicar a recuperação ou ajudar você a agendar uma consulta.',
    'Posso explicar a avaliação. Quer que eu marque uma consulta para você?',
    'Você quer saber valores ou agendar uma consulta?',
  ]) {
    const mixedAction=contextual(body,'CONTEXT-CLARIFY-01');
    assert.equal(validateOutboundReply({body,currentText:'Não quero marcar agora, apenas entender.',conversationAction:mixedAction}).allowed,false,body);
    const conformed=conformOutboundReplyToContract({body,currentText:'Não quero marcar agora, apenas entender.',recentConversation:[],conversationAction:mixedAction});
    assert.doesNotMatch(conformed,/ajudar você a agendar|que eu marque|ou agendar/);
  }
  const refusal='Não quero mais explicações, obrigada.';
  const declinedAction=decideConversationAction({text:'Não tenho interesse, obrigada.',
    recentConversation:[],plan:{route:'standard_reply',reason:'open_question_for_ai',automaticAllowed:true},conversionExperienceEnabled:true});
  const declinedSemantic=buildSemanticReplyConversationAction(declinedAction,{route:'standard_reply',confidence:'high',automaticAllowed:true,
    urgent:false,replyWording:'contextual',suggestedReply:offer});
  assert.equal(validateOutboundReply({body:offer,currentText:'Não tenho interesse, obrigada.',conversationAction:declinedSemantic}).reason,'conversation_action_blocks_reply');
  assert.equal(validateOutboundReply({body:offer,currentText:refusal,conversationAction:action}).reason,'cta_not_allowed_for_context');
  const refusalHistory=[{role:'user',source:'patient',text:refusal}];
  assert.equal(validateOutboundReply({body:offer,currentText:'Obrigada.',recentConversation:refusalHistory,conversationAction:action}).allowed,false);
  assert.equal(validateOutboundReply({body:offer,currentText:'Pode explicar a avaliação agora?',recentConversation:refusalHistory,conversationAction:action}).allowed,true);
  assert.equal(validateOutboundReply({body:'A clínica fica na Rua Pais Leme, 215, em Pinheiros.',currentText:'Qual é o endereço?',recentConversation:refusalHistory,conversationAction:action}).allowed,true);
  assert.doesNotMatch(conformOutboundReplyToContract({body:offer,currentText:refusal,recentConversation:[],conversationAction:action}),/Se quiser/);
});

function fakeBlobs() {
  const values = new Map();
  let version = 0;
  const store = {
    async getWithMetadata(key) {
      const entry = values.get(key);
      return entry
        ? {
            data: structuredClone(entry.data),
            etag: entry.etag,
          }
        : null;
    },
    async setJSON(key, data, options = {}) {
      const existing = values.get(key);
      if (options.onlyIfNew && existing) {
        return { modified: false };
      }
      if (
        options.onlyIfMatch &&
        existing?.etag !== options.onlyIfMatch
      ) {
        return { modified: false };
      }
      version += 1;
      values.set(key, {
        data: structuredClone(data),
        etag: `etag-${version}`,
      });
      return { modified: true, etag: `etag-${version}` };
    },
    async delete(key) { values.delete(key); },
    async list({ prefix }) { return { blobs: [...values.keys()].filter(key => key.startsWith(prefix)).map(key => ({ key })) }; },
  };
  return { getStoreImpl: () => store };
}

const respond = {
  action: CONVERSATION_ACTIONS.RESPOND,
  allowHoldingReply: false,
};

test("free-form replies cannot solicit Google reviews outside the approved care flow", () => {
  for (const body of ["Deixe uma avaliação no Google!", "Nos avalie no Google", "Dê 5 estrelas no Google", "Deixe sua opinião no Google", "Se quiser compartilhar sua experiência no Google, avalie por aqui.", "https://search.google.com/local/writereview?placeid=ChIJ7-dPJgtXzpQRMfKy91PM_qs"]) {
    assert.equal(validateOutboundReply({body,currentText:"Gostei muito",conversationAction:respond}).reason,"google_review_requires_approved_care");
  }
  assert.equal(validateOutboundReply({body:"A consulta de avaliação custa R$ 500.",currentText:"Qual o valor da consulta?",conversationAction:respond}).allowed,true);
});

test("a holding response shares the inbound lock with the answer already delivered", async () => {
  const deps = {...fakeBlobs(), sendYCloudPatientTextImpl:async()=>({status:"completed"}),
    appendConversationTurnImpl:async()=>({status:"completed"}), recordDurableConversationTurnImpl:async()=>({status:"completed"})};
  const input={from:"+5511900000001",to:"+5511900000000",eventId:"synthetic-price-root",body:"Posso ajudar com a consulta.",currentText:"Qual o valor da consulta?",recentConversation:[],conversationAction:respond};
  assert.equal((await sendControlledPatientReply(input,deps)).status,"completed");
  const holding=await sendControlledPatientReply({...input,eventId:"synthetic-price-root-price-holding",parentEventId:input.eventId,body:"Vou confirmar o valor da consulta com a equipe e retorno por aqui.",conversationAction:{action:CONVERSATION_ACTIONS.WAIT_TEAM,allowHoldingReply:true}},deps);
  assert.equal(holding.status,"duplicate");
  assert.equal(holding.errorCode,"already_sent");
});

test("cache stores the accepted body before a failed ledger and never stores an uncertain send", async () => {
  for (const delivered of ["completed", "failed"]) {
    const sequence = [];
    let cached;
    const result = await sendControlledPatientReply({ from: "+5511900000001", to: "+5511900000000",
      eventId: `synthetic-order-${delivered}`, body: "Posso ajudar com a consulta.",
      currentText: "Qual o valor da consulta?", recentConversation: [], conversationAction: respond }, {
      ...fakeBlobs(),
      sendYCloudPatientTextImpl: async () => { sequence.push("provider"); return { status: delivered }; },
      appendConversationTurnImpl: async turn => { cached = turn; sequence.push("memory"); return { status: "completed" }; },
      recordDurableConversationTurnImpl: async () => { sequence.push("ledger"); throw new Error("synthetic timeout"); },
    });
    assert.deepEqual(sequence, delivered === "completed" ? ["provider", "memory", "ledger"] : ["provider"]);
    if (delivered === "completed") {
      assert.equal(cached.text, result.body);
      assert.equal(cached.source, "bruna");
      assert.equal(cached.eventId, `synthetic-order-${delivered}:bruna`);
      assert.equal(result.conversationMemoryStatus, "completed");
      assert.equal(result.conversationLedgerRecovery, "pending");
    } else assert.equal(cached, undefined);
  }
});

test("continuity edits reach the provider and durable history once, preserving human recheck", async () => {
  const blobs = fakeBlobs(); let sent = "", saved = "", checks = 0, sends = 0;
  const input = { from: "+5511900000001", to: "+5511900000000", eventId: "synthetic-continuity-send",
    currentText: "Qual o valor da consulta?",
    recentConversation: [{ role: "assistant", source: "bruna", text: "Na consulta, a Dra. Amanda examina a região e explica possibilidades e limites." }],
    body: "Na avaliação, a Dra. Amanda observa a região e conversa sobre possibilidades e limites. Posso ajudar com a consulta.",
    conversationAction: respond };
  const dependencies = { ...blobs,
    beforeSendImpl: async () => { checks++; return { allowed: true }; },
    sendYCloudPatientTextImpl: async ({ body }) => { sent = body; sends++; return { status: "completed" }; },
    recordDurableConversationTurnImpl: async ({ text }) => { saved = text; return { status: "completed" }; } };
  const result = await sendControlledPatientReply(input, dependencies);
  assert.equal(result.status, "completed");
  assert.equal(sent, "Posso ajudar com a consulta.");
  assert.equal(saved, sent);
  assert.equal(result.body, sent);
  assert.equal(checks, 2);
  assert.equal((await sendControlledPatientReply(input, dependencies)).status, "duplicate");
  assert.equal(sends, 1);
});

test("an accepted reply with a failed ledger never sends a second WhatsApp message", async () => {
  const blobs = fakeBlobs(); let sends = 0;
  const input = { from: "+5511900000001", to: "+5511900000000", eventId: "synthetic-ledger-gap",
    body: "Posso ajudar com a consulta.", currentText: "Qual o valor da consulta?", recentConversation: [], conversationAction: respond };
  const dependencies = { ...blobs, sendYCloudPatientTextImpl: async () => { sends++; return { status: "completed" }; },
    recordDurableConversationTurnImpl: async () => ({ status: "failed" }) };
  const first = await sendControlledPatientReply(input, dependencies);
  assert.equal(first.status, "completed");
  assert.equal(first.conversationLedgerStatus, "failed");
  assert.equal(first.conversationLedgerRecovery, "pending");
  const second = await sendControlledPatientReply(input, dependencies);
  assert.equal(second.status, "duplicate");
  assert.equal(sends, 1);
});

test("provider timeout remains uncertain even after the old claim TTL", async () => {
  const blobs = fakeBlobs(); let sends = 0; const now = Date.now();
  const input = { from: "+5511900000001", to: "+5511900000000", eventId: "synthetic-uncertain",
    body: "Posso ajudar com a consulta.", currentText: "Qual o valor da consulta?", recentConversation: [], conversationAction: respond };
  const dependencies = { ...blobs, now, sendYCloudPatientTextImpl: async () => { sends++; return { status: "failed", errorCode: "timeout", httpStatus: null }; } };
  await sendControlledPatientReply(input, dependencies);
  const second = await sendControlledPatientReply(input, { ...dependencies, now: now + 600000 });
  assert.equal(second.status, "duplicate");
  assert.equal(sends, 1);
});

test("activity arriving while claiming the outbound slot prevents the provider call", async () => {
  const blobs = fakeBlobs();
  const store = blobs.getStoreImpl();
  const original = store.setJSON.bind(store);
  let humanReplied = false;
  let deliveries = 0;
  store.setJSON = async (...args) => {
    const result = await original(...args);
    if (args[1].status === "processing") humanReplied = true;
    return result;
  };
  const result = await sendControlledPatientReply({
    from: "+5511900000000", to: "+5511900000001", eventId: "mixed-race", body: "A consulta é individual.",
    currentText: "Como funciona a consulta?", conversationAction: respond,
  }, {
    ...blobs, beforeSendImpl: async () => !humanReplied,
    sendYCloudPatientTextImpl: async () => { deliveries++; return { status: "completed" }; },
  });
  assert.equal(result.status, "superseded");
  assert.equal(deliveries, 0);
});

test("final validation blocks replies after closing or deferral", () => {
  for (const currentText of [
    "Ok, obrigada",
    "Ainda estou pensando, qualquer coisa volto",
  ]) {
    const result = validateOutboundReply({
      body: "Posso te ajudar com mais alguma coisa?",
      currentText,
      conversationAction: respond,
    });
    assert.equal(result.allowed, false, currentText);
  }
});

test("final validation cannot reopen an acknowledged human commitment", () => {
  const result = validateOutboundReply({
    body:
      "Antes de te passar a informação, o que está te incomodando hoje?",
    currentText: "Tudo bem, aguardo o retorno",
    conversationAction: {
      ...respond,
      pendingHumanCommitmentAcknowledged: true,
    },
  });

  assert.deepEqual(result, {
    allowed: false,
    reason: "pending_human_commitment_acknowledged",
  });
});

test("an explicitly scheduled morning resume may continue a night deferral", () => {
  const result = validateOutboundReply({
    body:
      "Bom dia, Lia! Como combinamos, estou retomando nossa conversa sobre lifting cervical.",
    currentText: "Já está muito tarde. Amanhã a gente conversa, melhor né?",
    recentConversation: [
      {
        role: "assistant",
        source: "bruna",
        text:
          "Como já é madrugada, deixei seu atendimento organizado para retomarmos por aqui pela manhã.",
      },
    ],
    conversationAction: {
      action: CONVERSATION_ACTIONS.RESPOND,
      allowHoldingReply: false,
      followupPolicy: "morning_resume",
    },
  });

  assert.equal(result.allowed, true);
});

test("the approved first cervical price reply cannot require a second permission after the policy change", () => {
  const currentText = "E gostaria de saber os valores";
  const conversationAction = decideConversationAction({
    text: currentText,
    plan: {
      route: "standard_reply",
      reason: "price_initial_information",
      professional: "amanda",
      procedure: "lifting_cervical",
      automaticAllowed: true,
    },
  });
  const result = validateOutboundReply({
    body:
      "Claro, Adriana. Entendo — ter uma noção de valor ajuda bastante no planejamento. Na cervicoplastia, o orçamento pode variar porque o tratamento pode ser mais localizado ou envolver uma abordagem mais completa do pescoço e da face. A Dra. Amanda define isso após avaliar cada caso.\n\nEste conteúdo explica de forma simples o que costuma compor o valor de uma cirurgia facial: https://draamandaschroeder.com.br/conteudos/quanto-custa-cirurgia-plastica-facial-sao-paulo/\n\nSe, depois desse contexto, você quiser uma referência mais concreta, também posso te passar uma faixa geral de valores como ponto de partida.",
    currentText,
    conversationAction,
  });

  assert.equal(result.allowed, false);
});

test("the cervical price exception does not permit a scheduling CTA", () => {
  const currentText = "Gostaria de saber os valores da cervicoplastia";
  const conversationAction = decideConversationAction({
    text: currentText,
    plan: {
      route: "standard_reply",
      reason: "price_initial_information",
      professional: "amanda",
      procedure: "lifting_cervical",
      automaticAllowed: true,
    },
  });
  const result = validateOutboundReply({
    body:
      "Entendo. Se, depois desse contexto, você quiser uma referência mais concreta, também posso te passar uma faixa geral de valores como ponto de partida. Podemos agendar uma avaliação.",
    currentText,
    conversationAction,
  });

  assert.equal(result.allowed, false);
  assert.equal(result.reason, "cta_not_allowed_for_context");
});

test("final validation blocks a substantially repeated answer", () => {
  const result = validateOutboundReply({
    body:
      "Não temos vídeo disponível para envio por aqui. A página reúne casos reais para consulta.",
    currentText: "De alguns pacientes em quem foi feito",
    recentConversation: [
      {
        role: "assistant",
        text:
          "Não temos vídeo disponível para envio por aqui. A página reúne alguns casos reais para consulta.",
      },
    ],
    conversationAction: respond,
  });

  assert.equal(result.allowed, false);
  assert.equal(result.reason, "substantially_repeated_reply");
});

test("the protected lifting range omits a guide already shared", () => {
  const body = [
    "Como referência global para planejamento:",
    "• Minilifting: entre R$ 18 mil e R$ 25 mil",
    "• Lifting facial: entre R$ 26 mil e R$ 42 mil",
    SURGICAL_PRICE_DISCLOSURE,
  ].join("\n\n");
  const result = validateOutboundReply({
    body,
    currentText: "Mas qual é a faixa?",
    recentConversation: [
      {
        role: "assistant",
        source: "bruna",
        text: "Este conteúdo explica o valor: https://draamandaschroeder.com.br/conteudos/quanto-custa-cirurgia-plastica-facial-sao-paulo/",
      },
      {
        role: "patient",
        source: "paciente",
        text: "Mas qual é a faixa?",
      },
    ],
    conversationAction: respond,
  });

  assert.equal(result.allowed, true);
});

test("the lifting range without a current or prior guide is allowed with its protected caveats", () => {
  const body = [
    "Como referência global para planejamento:",
    "• Minilifting: entre R$ 18 mil e R$ 25 mil",
    "• Lifting facial: entre R$ 26 mil e R$ 42 mil",
    SURGICAL_PRICE_DISCLOSURE,
  ].join("\n\n");
  const result = validateOutboundReply({
    body,
    currentText: "Mas qual é a faixa?",
    recentConversation: [],
    conversationAction: respond,
  });

  assert.equal(result.allowed, true);
  assert.equal(result.reason, "allowed");
});

test("the protected otoplasty range passes with the facial price guide", () => {
  const body = buildSurgicalPriceSuggestedReply({
    patientName: "Maria",
    procedure: "otoplastia",
    directToPatient: true,
  });
  const result = validateOutboundReply({
    body,
    currentText: "Pode me passar a faixa?",
    conversationAction: respond,
  });

  assert.equal(result.allowed, true);
});

test("the protected cervical range passes without any facial lifting amount", () => {
  const body = buildSurgicalPriceSuggestedReply({
    patientName: "Maria",
    procedure: "lifting_cervical",
    directToPatient: true,
  });
  const result = validateOutboundReply({
    body,
    currentText: "Pode me passar a faixa da cervicoplastia?",
    conversationAction: respond,
  });

  assert.equal(result.allowed, true);
  assert.match(body, /R\$ 18 mil e R\$ 26 mil/);
  assert.doesNotMatch(body, /Minilifting|R\$ 25 mil|R\$ 42 mil/i);
  assert.doesNotMatch(body, /quanto-custa-lifting-facial-sao-paulo/);
});

test("a different cervical range remains blocked", () => {
  const body = buildSurgicalPriceSuggestedReply({
    patientName: "Maria",
    procedure: "lifting_cervical",
    directToPatient: true,
  }).replace("R$ 26 mil", "R$ 27 mil");
  const result = validateOutboundReply({
    body,
    currentText: "Pode me passar a faixa da cervicoplastia?",
    conversationAction: respond,
  });

  assert.equal(result.allowed, false);
  assert.equal(result.reason, "unapproved_monetary_amount");
});

test("internal human-confirmation language is blocked from patient replies", () => {
  const result = validateOutboundReply({
    body: "O pagamento pode ser parcelado. As condições exatas dependem da confirmação humana.",
    currentText: "Como funciona o pagamento?",
    conversationAction: respond,
  });

  assert.equal(result.allowed, false);
  assert.equal(result.reason, "internal_confirmation_language");
});

test("internal campaign references and operational identifiers are blocked globally", () => {
  const blockedBodies = [
    "A referência M26F01W-C06H01 mostra a campanha de origem.",
    "Essa referência é apenas um código interno para identificarmos o anúncio.",
    "O JID desta conversa é J1_QeJsH3mEZ0ml57cvVUP1bA.",
    "O Message ID é wamid.HBgNNTUxMTkxMjQ0DY4MRUCABIY.",
    "O Opportunity ID do seu atendimento já foi registrado.",
    "Essa atribuição serve para o rastreamento do anúncio.",
  ];

  for (const body of blockedBodies) {
    const result = validateOutboundReply({
      body,
      currentText: "O que significa essa referência?",
      conversationAction: respond,
    });

    assert.equal(result.allowed, false, body);
    assert.equal(result.reason, "internal_reference_exposure", body);
  }
});

test("a direct question about a reference receives only a neutral reassurance", () => {
  const body = "Pode desconsiderar essa referência. Ela não muda seu atendimento.";
  const result = validateOutboundReply({
    body,
    currentText: "O que significa essa referência?",
    conversationAction: respond,
  });

  assert.equal(result.allowed, true);
  assert.equal(result.reason, "allowed");
  assert.equal(result.body, body);
});

test("the protected otoplasty range omits a facial guide already shared", () => {
  const recentConversation = [
    {
      role: "assistant",
      source: "bruna",
      text: "Este guia explica o orçamento: https://draamandaschroeder.com.br/conteudos/quanto-custa-cirurgia-plastica-facial-sao-paulo/",
    },
    {
      role: "patient",
      source: "paciente",
      text: "Pode me passar a faixa?",
    },
  ];
  const body = buildSurgicalPriceSuggestedReply({
    patientName: "Maria",
    procedure: "otoplastia",
    directToPatient: true,
    recentConversation,
  });
  const result = validateOutboundReply({
    body,
    currentText: "Pode me passar a faixa?",
    recentConversation,
    conversationAction: respond,
  });

  assert.equal(result.allowed, true);
  assert.equal((body.match(/https?:\/\//g) || []).length, 0);
});

test("the otoplasty range without all approved caveats is blocked", () => {
  const body = buildSurgicalPriceSuggestedReply({
    patientName: "Maria",
    procedure: "otoplastia",
    directToPatient: true,
  }).replace("não é um orçamento fechado", "é um orçamento fechado");
  const result = validateOutboundReply({
    body,
    currentText: "Pode me passar a faixa?",
    conversationAction: respond,
  });

  assert.equal(result.allowed, false);
  assert.equal(result.reason, "unapproved_monetary_amount");
});

test("a different otoplasty range remains blocked", () => {
  const body = buildSurgicalPriceSuggestedReply({
    patientName: "Maria",
    procedure: "otoplastia",
    directToPatient: true,
  }).replace("R$ 14 mil", "R$ 15 mil");
  const result = validateOutboundReply({
    body,
    currentText: "Pode me passar a faixa?",
    conversationAction: respond,
  });

  assert.equal(result.allowed, false);
  assert.equal(result.reason, "unapproved_monetary_amount");
});

test("the full lifting range and its URL are blocked when already sent", () => {
  const range = [
    "Como referência global para planejamento:",
    "• Minilifting: entre R$ 18 mil e R$ 25 mil",
    "• Lifting facial: entre R$ 26 mil e R$ 42 mil",
    SURGICAL_PRICE_DISCLOSURE,
    "Veja o que compõe o valor: https://draamandaschroeder.com.br/conteudos/quanto-custa-lifting-facial-sao-paulo/",
  ].join("\n");
  const result = validateOutboundReply({
    body: range,
    currentText: "Pode repetir a faixa?",
    recentConversation: [
      { role: "assistant", source: "bruna", text: range },
      { role: "patient", source: "paciente", text: "Pode repetir?" },
    ],
    conversationAction: respond,
  });

  assert.equal(result.allowed, false);
  assert.equal(result.reason, "substantially_repeated_reply");
});

test("an unsolicited resource remains blocked when its URL was already shared", () => {
  const result = validateOutboundReply({
    body: "Veja novamente: https://draamandaschroeder.com.br/lifting-facial/",
    currentText: "O que me incomoda é a flacidez.",
    recentConversation: [
      {
        role: "assistant",
        source: "bruna",
        text: "Material: https://draamandaschroeder.com.br/lifting-facial/",
      },
    ],
    conversationAction: respond,
  });

  assert.equal(result.allowed, false);
  assert.equal(result.reason, "repeated_resource");
});

test("an explicitly requested clinic link passes conformance and final validation even when identical", () => {
  const body = "Claro: https://draamandaschroeder.com.br/lifting-facial/";
  const input = { body, currentText: "Pode mandar o link?",
    recentConversation: [{ role: "assistant", source: "bruna", text: body }],
    conversationAction: respond };
  const conformed = conformOutboundReplyToContract(input);
  assert.equal(conformed, body);
  assert.equal(validateOutboundReply({ ...input, body: conformed }).allowed, true);
});

test("a clinic-link request does not authorize repetition of a foreign resource", () => {
  const result = validateOutboundReply({
    body: "Veja novamente: https://example.org/material/",
    currentText: "Pode mandar o link?",
    recentConversation: [{ role: "assistant", source: "bruna", text: "Material: https://example.org/material/" }],
    conversationAction: respond,
  });
  assert.equal(result.allowed, false);
  assert.equal(result.reason, "repeated_resource");
});

test("final validation keeps the bot out of an answer to the human team", () => {
  const result = validateOutboundReply({
    body:
      "Recebi sua mensagem e vou confirmar essa informação com a equipe para te responder com segurança.",
    currentText: "Bom dia! Pode sim",
    recentConversation: [
      {
        role: "assistant",
        source: "equipe_humana",
        text:
          "Bom dia, tudo bem? Sua consulta está marcada para hoje às 15h. Posso confirmar sua presença?",
      },
    ],
    conversationAction: respond,
  });

  assert.equal(result.allowed, false);
  assert.equal(
    result.reason,
    "patient_answer_belongs_to_human_context",
  );
});

test("final validation blocks the reported post-quote intrusion even when history includes the patient turn", () => {
  const currentText =
    "Boa noite! Ok, vamos vê lá. Obg, ótimo descanso";
  const result = validateOutboundReply({
    body:
      "Recebi sua mensagem sobre o agendamento. Vou confirmar essa informação com a equipe e retornamos por aqui amanhã pela manhã.",
    currentText,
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
        text: currentText,
      },
    ],
    conversationAction: respond,
  });

  assert.equal(result.allowed, false);
  assert.equal(result.reason, "patient_closed_or_deferred");
});

test("final validation blocks a non-question answer owned by the human context", () => {
  const result = validateOutboundReply({
    body: "Obrigada pela confirmação. Vou dar continuidade por aqui.",
    currentText: "Pescoço",
    recentConversation: [
      {
        role: "assistant",
        source: "equipe_humana",
        text: "A queixa é maior no rosto ou no pescoço?",
      },
      {
        role: "patient",
        source: "paciente",
        text: "Pescoço",
      },
    ],
    conversationAction: respond,
  });

  assert.equal(result.allowed, false);
  assert.equal(
    result.reason,
    "patient_answer_belongs_to_human_context",
  );
});

test("a new standalone question can reopen a human exchange", () => {
  const result = validateOutboundReply({
    body: "Claro. A Clínica LIV fica na Rua Pais Leme, 215, em Pinheiros.",
    currentText: "Pode sim. Qual é o endereço?",
    recentConversation: [
      {
        role: "assistant",
        source: "equipe_humana",
        text: "Posso confirmar sua presença?",
      },
    ],
    conversationAction: respond,
  });

  assert.equal(result.allowed, true);
});

test("a broad semantic flag cannot bypass a human-owned context", () => {
  const result = validateOutboundReply({
    body:
      "Sim, fazemos cervicoplastia. É uma cirurgia realizada em hospital, com anestesista e equipe cirúrgica.",
    currentText: "Ai fazem cervicoplastia",
    recentConversation: [
      {
        role: "assistant",
        source: "equipe_humana",
        text: "A Clínica LIV fica em Pinheiros, São Paulo.",
      },
    ],
    conversationAction: {
      ...respond,
      semanticReplyAuthorized: true,
    },
  });

  assert.equal(result.allowed, false);
  assert.equal(result.reason, "patient_answer_belongs_to_human_context");
});

test("an explicit semantic reopen can answer a colloquial question without punctuation", () => {
  const decision = {
    route: "standard_reply",
    confidence: "high",
    automaticAllowed: true,
    urgent: false,
    replyCode: "CONTEXT-REOPEN-01",
    suggestedReply:
      "Sim, fazemos cervicoplastia. É uma cirurgia realizada em hospital, com anestesista e equipe cirúrgica.",
    reviewReason: "context_reopen:cervicoplastia",
  };
  const result = validateOutboundReply({
    body: decision.suggestedReply,
    currentText: "Ai fazem cervicoplastia",
    recentConversation: [
      {
        role: "assistant",
        source: "equipe_humana",
        text: "A Clínica LIV fica em Pinheiros, São Paulo.",
      },
    ],
    conversationAction: buildSemanticReplyConversationAction(
      respond,
      decision,
    ),
  });

  assert.equal(result.allowed, true);
});

test("an explicit semantic continuation can fulfill a human information offer", () => {
  const decision = {
    route: "standard_reply",
    confidence: "high",
    automaticAllowed: true,
    urgent: false,
    replyCode: "CONTEXT-CONTINUE-01",
    suggestedReply:
      "Na consulta, a Dra. Amanda entende seus objetivos, faz a avaliação presencial e explica possibilidades, limites e recuperação.",
    reviewReason: "context_continue:consulta",
  };
  const action = buildSemanticReplyConversationAction(
    respond,
    decision,
  );
  const context = [
    {
      role: "assistant",
      source: "equipe_humana",
      text: "Quer que eu te explique como funciona a consulta com ela?",
    },
  ];

  assert.equal(validateOutboundReply({
    body: decision.suggestedReply,
    currentText: "Sim",
    recentConversation: context,
    conversationAction: action,
  }).allowed, true);
  assert.equal(validateOutboundReply({
    body:
      `${decision.suggestedReply} Quer que eu veja horários?`,
    currentText: "Sim",
    recentConversation: context,
    conversationAction: action,
  }).reason, "cta_not_allowed_for_context");
});

test("a semantic reopen still cannot override a closing or deferral", () => {
  const decision = {
    route: "standard_reply",
    confidence: "high",
    automaticAllowed: true,
    urgent: false,
    replyCode: "CONTEXT-REOPEN-01",
    suggestedReply: "Claro, posso continuar te orientando.",
    reviewReason: "context_reopen:continuation",
  };
  const result = validateOutboundReply({
    body: decision.suggestedReply,
    currentText: "Obrigada, qualquer coisa volto depois",
    conversationAction: buildSemanticReplyConversationAction(
      respond,
      decision,
    ),
  });

  assert.equal(result.allowed, false);
  assert.equal(result.reason, "patient_decision_pause");
});

test("a validated context clarification gets one question but no link or CTA", () => {
  const decision = {
    route: "standard_reply",
    confidence: "high",
    automaticAllowed: true,
    urgent: false,
    replyCode: "CONTEXT-CLARIFY-01",
    suggestedReply:
      "Quando você diz esse valor, está falando da consulta ou da cirurgia?",
    reviewReason: "context_clarification:price_scope",
  };
  const action = buildSemanticReplyConversationAction(
    {
      ...respond,
      replyContract: {
        maxQuestions: 0,
        maxLinks: 1,
        allowCta: true,
        allowAppointmentConfirmation: false,
      },
    },
    decision,
  );

  assert.equal(validateOutboundReply({
    body: decision.suggestedReply,
    currentText: "E esse valor",
    conversationAction: action,
  }).allowed, true);
  assert.equal(validateOutboundReply({
    body:
      "É sobre a consulta? Você também quer saber o valor da cirurgia?",
    currentText: "E esse valor",
    conversationAction: action,
  }).reason, "too_many_questions_for_context");
  assert.equal(validateOutboundReply({
    body:
      "Você está falando da consulta ou da cirurgia? https://example.com",
    currentText: "E esse valor",
    conversationAction: action,
  }).reason, "too_many_links_for_context");
  assert.equal(validateOutboundReply({
    body: "Quer que eu agende para entender esse valor?",
    currentText: "E esse valor",
    conversationAction: action,
  }).reason, "cta_not_allowed_for_context");
});

test("final validation blocks a planned reply that restarts bot context", () => {
  const result = validateOutboundReply({
    body: "Entendi. Como posso te ajudar?",
    currentText: "Superior",
    recentConversation: [
      {
        role: "assistant",
        source: "bruna",
        text: "A queixa é maior na pálpebra superior ou inferior?",
      },
    ],
    conversationAction: respond,
  });

  assert.equal(result.allowed, false);
  assert.equal(result.reason, "planned_reply_restarts_context");
});

test("final validation permits a planned reply that uses the bot context", () => {
  const result = validateOutboundReply({
    body:
      "Entendi, a sua dúvida é sobre a pálpebra superior. Nessa região, a avaliação observa pele, bolsas e a posição das sobrancelhas.",
    currentText: "Superior",
    recentConversation: [
      {
        role: "assistant",
        source: "bruna",
        text: "A queixa é maior na pálpebra superior ou inferior?",
      },
    ],
    conversationAction: respond,
  });

  assert.equal(result.allowed, true);
});

test("final validation blocks unsafe or unfinished outbound content", () => {
  const cases = [
    ["BEGIN:VCARD\nVERSION:3.0\nTEL:+5511000000000\nEND:VCARD", "contact_card_content"],
    ["Olá, [nome]! Posso ajudar?", "unresolved_placeholder"],
    ["Veja https://draamandaschroeder/lifting-facial/", "malformed_clinic_url"],
    ["Confirmado para 12:00, 12:00.", "duplicated_time"],
    ["x".repeat(1501), "reply_too_long"],
  ];

  for (const [body, reason] of cases) {
    const result = validateOutboundReply({
      body,
      currentText: "Pode me confirmar?",
      conversationAction: respond,
    });
    assert.equal(result.allowed, false, reason);
    assert.equal(result.reason, reason);
  }
});

test("one conversation revision permits only one simultaneous claim", async () => {
  const blobs = fakeBlobs();
  const input = {
    phone: "+5511900000000",
    eventId: "event-1",
  };
  const [first, second] = await Promise.all([
    claimOutboundReply(input, blobs),
    claimOutboundReply(input, blobs),
  ]);

  assert.deepEqual(
    [first.status, second.status].sort(),
    ["completed", "duplicate"],
  );
});

test("controlled send delivers once and suppresses a retry", async () => {
  const blobs = fakeBlobs();
  let sends = 0;
  const input = {
    from: "+5511000000000",
    to: "+5511900000000",
    eventId: "event-2",
    body: "Claro. O endereço é Rua Pais Leme, 215.",
    currentText: "Qual é o endereço?",
    recentConversation: [],
    conversationAction: respond,
  };
  const options = {
    ...blobs,
    sendYCloudPatientTextImpl: async () => {
      sends += 1;
      return { status: "completed", errorCode: "none" };
    },
  };

  const first = await sendControlledPatientReply(input, options);
  const retry = await sendControlledPatientReply(input, options);

  assert.equal(first.status, "completed");
  assert.equal(retry.status, "duplicate");
  assert.equal(sends, 1);
});

test("an explicit denial reaches controlled delivery once but cannot bypass a new human action", async () => {
  for (const humanIntervened of [false, true]) {
    const bodies = [];
    let rechecks = 0;
    const input = { from: "+5511000000000", to: "+5511900000000", eventId: `synthetic-denial-${humanIntervened}`,
      body: "O valor da consulta não é descontado da cirurgia.", currentText: "O valor da consulta vira desconto?",
      recentConversation: [], conversationAction: respond };
    const options = { ...fakeBlobs(),
      beforeSendImpl: async () => ++rechecks < 2 || !humanIntervened,
      sendYCloudPatientTextImpl: async ({ body }) => { bodies.push(body); return { status: "completed" }; },
      appendConversationTurnImpl: async () => ({ status: "completed" }),
      recordDurableConversationTurnImpl: async () => ({ status: "completed" }),
    };
    const result = await sendControlledPatientReply(input, options);
    assert.equal(result.status, humanIntervened ? "superseded" : "completed");
    assert.deepEqual(bodies, humanIntervened ? [] : [input.body]);
    if (!humanIntervened) assert.equal((await sendControlledPatientReply(input, options)).status, "duplicate");
  }
});

test("controlled send uses the validated trimmed body", async () => {
  const blobs = fakeBlobs();
  let deliveredBody = "";
  let ledgerBody = "";
  const result = await sendControlledPatientReply(
    {
      from: "+5511000000000",
      to: "+5511900000000",
      eventId: "event-trimmed",
      body: "  Claro. Posso ajudar com essa informação.  ",
      currentText: "Pode me ajudar?",
      recentConversation: [],
      conversationAction: respond,
    },
    {
      ...blobs,
      sendYCloudPatientTextImpl: async ({ body }) => {
        deliveredBody = body;
        return { status: "completed", errorCode: "none" };
      },
      recordDurableConversationTurnImpl: async ({ text }) => {
        ledgerBody = text;
        return { status: "completed" };
      },
    },
  );

  assert.equal(result.status, "completed");
  assert.equal(deliveredBody, "Claro. Posso ajudar com essa informação.");
  assert.equal(ledgerBody, deliveredBody);
  assert.equal(result.conversationLedgerStatus, "completed");
});

test("a zero-link continuation removes the link sentence and sends the useful answer", async () => {
  const blobs = fakeBlobs();
  let deliveredBody = "";
  let ledgerBody = "";
  const conversationAction = {
    ...respond,
    semanticReplyAuthorized: true,
    semanticReplyCode: "CONTEXT-CONTINUE-01",
    replyContract: {
      maxQuestions: 0,
      maxLinks: 0,
      allowCta: false,
      allowAppointmentConfirmation: false,
    },
  };
  const generatedBody =
    "O lifting cervical trata a flacidez do pescoço e melhora seu contorno. " +
    "A indicação e o planejamento são individuais. " +
    "Você pode conhecer mais no site: https://draamandaschroeder.com.br/lifting-cervical";

  assert.equal(
    conformOutboundReplyToContract({
      body: generatedBody,
      conversationAction,
    }),
    "O lifting cervical trata a flacidez do pescoço e melhora seu contorno. A indicação e o planejamento são individuais.",
  );

  const result = await sendControlledPatientReply(
    {
      from: "+5511000000000",
      to: "+5511900000000",
      eventId: "event-zero-link-continuation",
      body: generatedBody,
      currentText: "Lifting cervical",
      recentConversation: [{
        role: "assistant",
        source: "bruna",
        text:
          "Posso te orientar sobre cervicoplastia (lifting cervical). O que você gostaria de entender primeiro?",
      }],
      conversationAction,
    },
    {
      ...blobs,
      sendYCloudPatientTextImpl: async ({ body }) => {
        deliveredBody = body;
        return { status: "completed", errorCode: "none" };
      },
      recordDurableConversationTurnImpl: async ({ text }) => {
        ledgerBody = text;
        return { status: "completed" };
      },
    },
  );

  assert.equal(result.status, "completed");
  assert.equal(result.body, deliveredBody);
  assert.equal(ledgerBody, deliveredBody);
  assert.doesNotMatch(deliveredBody, /https?:\/\//i);
});

test("a SITE origin link is removed before provider send and durable history, without replay", async () => {
  let deliveredBody = "", ledgerBody = "", sends = 0;
  const blobs = fakeBlobs();
  const input = {
    from: "+5511900000001", to: "+5511900000000", eventId: "synthetic-site-origin",
    currentText: "Como funciona a avaliação? Ref. SITE-lifting-facial",
    body: "A avaliação começa com uma conversa sobre seus objetivos.\n\nSe ajudar, veja https://draamandaschroeder.com.br/lifting-facial/\n\nO que gostaria de melhorar ou preservar no rosto?",
    recentConversation: [],
    conversationAction: { ...respond, replyContract: { maxLinks: 1, maxQuestions: 1, allowCta: false, allowAppointmentConfirmation: false } },
  };
  const dependencies = {
    ...blobs,
    sendYCloudPatientTextImpl: async ({ body }) => { sends++; deliveredBody = body; return { status: "completed" }; },
    recordDurableConversationTurnImpl: async ({ text }) => { ledgerBody = text; return { status: "completed" }; },
  };
  const result = await sendControlledPatientReply(input, dependencies);
  assert.equal(result.status, "completed");
  assert.equal(result.body, deliveredBody);
  assert.equal(ledgerBody, deliveredBody);
  assert.doesNotMatch(deliveredBody, /https?:|Se ajudar/);
  assert.match(deliveredBody, /preservar no rosto\?/);
  assert.equal((await sendControlledPatientReply(input, dependencies)).status, "duplicate");
  assert.equal(sends, 1);
});

test("removing a repeated origin page cannot send an empty answer", async () => {
  let sends = 0;
  const result = await sendControlledPatientReply({
    from: "+5511900000001", to: "+5511900000000", eventId: "synthetic-site-only",
    currentText: "Como funciona? Ref. SITE-lifting-facial",
    body: "Veja https://draamandaschroeder.com.br/lifting-facial/",
    conversationAction: { ...respond, replyContract: { maxLinks: 1 } },
  }, { sendYCloudPatientTextImpl: async () => { sends++; } });
  assert.equal(result.status, "blocked");
  assert.equal(sends, 0);
});

test("a zero-link contract still fails closed when the reply contains only a link", async () => {
  let sends = 0;
  const result = await sendControlledPatientReply(
    {
      from: "+5511000000000",
      to: "+5511900000000",
      eventId: "event-link-only",
      body: "Veja https://draamandaschroeder.com.br/lifting-cervical",
      currentText: "Lifting cervical",
      conversationAction: {
        ...respond,
        replyContract: {
          maxQuestions: 0,
          maxLinks: 0,
          allowCta: false,
          allowAppointmentConfirmation: false,
        },
      },
    },
    {
      ...fakeBlobs(),
      sendYCloudPatientTextImpl: async () => {
        sends += 1;
        return { status: "completed", errorCode: "none" };
      },
    },
  );

  assert.equal(result.status, "blocked");
  assert.equal(result.errorCode, "empty_reply");
  assert.equal(sends, 0);
});

test("storage failure blocks the send instead of risking a duplicate", async () => {
  let sends = 0;
  const result = await sendControlledPatientReply(
    {
      from: "+5511000000000",
      to: "+5511900000000",
      eventId: "event-storage-failure",
      body: "Claro. Posso ajudar com essa informação.",
      currentText: "Pode me ajudar?",
      recentConversation: [],
      conversationAction: respond,
    },
    {
      getStoreImpl: () => {
        throw new Error("storage unavailable");
      },
      sendYCloudPatientTextImpl: async () => {
        sends += 1;
        return { status: "completed" };
      },
    },
  );

  assert.equal(result.status, "blocked");
  assert.equal(result.errorCode, "reply_claim_unavailable");
  assert.equal(sends, 0);
});

test("a team holding reply requires a real pending request", () => {
  const result = validateOutboundReply({
    body: "Vou confirmar essa informação com a equipe.",
    currentText: "Obrigada, vou pensar",
    conversationAction: {
      action: CONVERSATION_ACTIONS.WAIT_PATIENT,
      allowHoldingReply: false,
    },
  });

  assert.equal(result.allowed, false);
  assert.equal(
    result.reason,
    "conversation_action_blocks_reply",
  );
});

test("semantic validation blocks unsafe medical, commercial and contextual claims", () => {
  const cases = [
    ["Sou uma pessoa de verdade.", "false_human_identity"],
    ["Vou confirmar essa informação com a equipe.", "generic_holding_reply"],
    ["O valor da consulta será abatido da cirurgia.", "consultation_credit_claim"],
    ["A nota permite abatimento no Imposto de Renda.", "tax_benefit_claim"],
    ["O reembolso integral é garantido pelo plano.", "reimbursement_promise"],
    ["Parcelamos em 10x sem juros.", "unapproved_payment_specifics"],
    ["A cirurgia custa R$ 30 mil.", "unapproved_monetary_amount"],
    ["Sua consulta está confirmada para amanhã.", "unverified_appointment_confirmation"],
    ["Pela sua foto, predomina flacidez e a melhor opção é o lifting.", "remote_diagnosis_or_indication"],
    ["O resultado é garantido e não deixa cicatriz.", "medical_or_result_promise"],
    ["Você quer saber indicação, recuperação ou valores?", "menu_like_continuation"],
  ];

  for (const [body, reason] of cases) {
    const result = validateOutboundReply({
      body,
      currentText: "Pode me orientar?",
      conversationAction: respond,
    });
    assert.equal(result.allowed, false, body);
    assert.equal(result.reason, reason, body);
  }
});

test("explicit denial of a protected promise is not the promise itself", () => {
  for (const body of [
    "O valor da consulta não é descontado da cirurgia.",
    "O valor da consulta não será abatido da cirurgia.",
    "A consulta não vira crédito para a cirurgia.",
    "A consulta ainda não está confirmada; a equipe vai conferir o horário com você.",
    "O horário não foi reservado.",
    "Não existe reembolso garantido; a cobertura depende do seu plano.",
    "O reembolso não é garantido pelo plano.",
    "Não há abatimento no Imposto de Renda confirmado pela clínica.",
    "Não podemos afirmar que será possível abater o valor no imposto de renda.",
  ]) {
    const result = validateOutboundReply({ body, currentText: "Como funciona?", conversationAction: respond });
    assert.equal(result.allowed, true, `${body}: ${result.reason}`);
  }
});

test("negation cannot hide another positive or ambiguous protected claim", () => {
  const cases = [
    ["Não há custo extra. O valor da consulta será descontado da cirurgia.", "consultation_credit_claim"],
    ["O valor da consulta não é descontado, mas será abatido da cirurgia.", "consultation_credit_claim"],
    ["O valor da consulta não é apenas descontado; ele vira crédito para a cirurgia.", "consultation_credit_claim"],
    ["Não se preocupe, a consulta está confirmada para amanhã.", "unverified_appointment_confirmation"],
    ["A consulta não está confirmada, mas o horário está reservado.", "unverified_appointment_confirmation"],
    ["A consulta não deixa de estar confirmada.", "unverified_appointment_confirmation"],
    ["A consulta não está não confirmada.", "unverified_appointment_confirmation"],
    ["Não existe reembolso garantido. O reembolso integral é garantido pelo plano.", "reimbursement_promise"],
    ["O reembolso não é apenas parcial: o reembolso total é garantido.", "reimbursement_promise"],
    ["Não podemos afirmar que não será possível abater o valor no imposto de renda.", "tax_benefit_claim"],
    ["Não há abatimento confirmado. A nota permite deduzir o valor no imposto de renda.", "tax_benefit_claim"],
    ["Não há abatimento no imposto de renda, mas é possível deduzir.", "tax_benefit_claim"],
    ["Não há abatimento no imposto de renda. Porém você pode deduzir.", "tax_benefit_claim"],
  ];
  for (const [body, reason] of cases) {
    const result = validateOutboundReply({ body, currentText: "Como funciona?", conversationAction: respond });
    assert.equal(result.allowed, false, body);
    assert.equal(result.reason, reason, body);
  }
});

test("a specific pending fact remains eligible for the human-review acknowledgement", () => {
  const result = validateOutboundReply({
    body:
      "Sobre o tempo exato de atuação da Dra. Amanda, vou confirmar essa informação com a equipe para te responder com precisão.",
    currentText: "Há quantos anos a Dra. Amanda atua?",
    conversationAction: {
      action: CONVERSATION_ACTIONS.WAIT_TEAM,
      allowHoldingReply: true,
      unresolvedRequest: true,
      replyContract: {
        maxQuestions: 0,
        maxLinks: 0,
        allowCta: false,
        allowAppointmentConfirmation: false,
      },
    },
  });

  assert.equal(result.allowed, true);
});

test("the reply contract enforces question, link and CTA limits", () => {
  const contractAction = {
    ...respond,
    replyContract: {
      maxQuestions: 0,
      maxLinks: 0,
      allowCta: false,
      allowAppointmentConfirmation: false,
    },
  };
  const cases = [
    ["O valor é definido após a avaliação. Qual cirurgia você pesquisa?", "too_many_questions_for_context"],
    ["Veja https://draamandaschroeder.com.br/lifting-facial/", "too_many_links_for_context"],
    ["A avaliação é individual. Se quiser, posso te ajudar.", "cta_not_allowed_for_context"],
  ];

  for (const [body, reason] of cases) {
    const result = validateOutboundReply({
      body,
      currentText: "Quanto custa o lifting?",
      conversationAction: contractAction,
    });
    assert.equal(result.allowed, false, body);
    assert.equal(result.reason, reason, body);
  }
});

test("the improved consultation price reply passes its bounded conversion contract", () => {
  const conversationAction = decideConversationAction({
    text: "Qual é o valor da consulta com a Dra. Amanda?",
    plan: {
      route: "standard_reply",
      reason: "consultation_information_request",
      replyCode: "AMANDA-CONSULTA-INFO-01",
      professional: "amanda",
      procedure: "avaliacao_facial",
      automaticAllowed: true,
    },
  });
  const body = buildConsultationInformationReply({
    patientName: "Renata",
    consultationPriceRequested: true,
    introduceBruna: true,
  });
  const result = validateOutboundReply({
    body,
    currentText: "Qual é o valor da consulta com a Dra. Amanda?",
    conversationAction,
  });

  assert.equal(conversationAction.replyContract.maxQuestions, 0);
  assert.equal(conversationAction.replyContract.maxLinks, 0);
  assert.equal(conversationAction.replyContract.allowCta, true);
  assert.equal(result.allowed, true);
});

test("the generic facial price clarification passes the final outbound contract", () => {
  const conversationAction = decideConversationAction({
    text: "Gostaria de saber o preço de cirurgia facial",
    plan: {
      route: "human_review",
      reason: "surgical_price_review",
      procedure: "avaliacao_facial",
      automaticAllowed: false,
    },
  });
  const body = buildSurgicalPriceHoldingReply({
    patientName: "Karina",
    procedure: "avaliacao_facial",
    currentText: "Gostaria de saber o preço de cirurgia facial",
    recentConversation: [],
  });
  const result = validateOutboundReply({
    body,
    currentText: "Gostaria de saber o preço de cirurgia facial",
    conversationAction,
  });

  assert.equal(conversationAction.replyContract.maxQuestions, 1);
  assert.equal(conversationAction.replyContract.maxLinks, 0);
  assert.equal(result.allowed, true);
});

test("generic facial price can answer a simultaneous address question before clarifying the procedure", () => {
  const currentText =
    "Qual é o endereço e o preço de uma cirurgia facial?";
  const conversationAction = decideConversationAction({
    text: currentText,
    plan: {
      route: "human_review",
      reason: "surgical_price_review",
      procedure: "avaliacao_facial",
      automaticAllowed: false,
    },
  });
  const body = buildSurgicalPriceHoldingReply({
    patientName: "Karina",
    procedure: "avaliacao_facial",
    currentText,
    recentConversation: [],
  });
  const result = validateOutboundReply({
    body,
    currentText,
    conversationAction,
  });

  assert.equal(conversationAction.replyContract.maxQuestions, 1);
  assert.equal(conversationAction.replyContract.maxLinks, 1);
  assert.match(body, /R\. Pais Leme, 215/i);
  assert.equal((body.match(/\?/g) || []).length, 1);
  assert.equal(result.allowed, true);
});

test("a photo reply acknowledges the patient and offers a human path without a mechanical disclaimer", () => {
  const photoAction = {
    ...respond,
    replyContract: {
      maxQuestions: 0,
      maxLinks: 0,
      allowCta: false,
      allowAppointmentConfirmation: false,
      requirePhotoDistanceLimit: true,
    },
  };
  const incomplete = validateOutboundReply({
    body: "Obrigada por enviar a foto. Há boas opções.",
    currentText: "Enviei uma foto.",
    conversationAction: photoAction,
  });
  const complete = validateOutboundReply({
    body: "Obrigada por compartilhar sua foto e confiar na equipe. A Dra. Amanda poderá avaliar pessoalmente os detalhes importantes e conversar com você sobre as possibilidades que façam sentido.",
    currentText: "Enviei uma foto.",
    conversationAction: photoAction,
  });
  const approved = validateOutboundReply({
    body: "Obrigada por compartilhar sua foto e confiar na gente. Entendo que você queira saber o que pode ser feito, e acredito que temos boas abordagens que podem ajudar a tratar esse tipo de queixa. Vou mostrar a foto à Dra. Amanda para que ela veja o que você gostaria de melhorar. Em uma avaliação, ela poderá observar todos os detalhes com cuidado e conversar com você sobre o caminho que faça mais sentido, sempre respeitando suas características.",
    currentText: "Enviei uma foto.",
    conversationAction: photoAction,
  });
  const mechanical = validateOutboundReply({
    body: "Obrigada por compartilhar sua foto. Vou encaminhá-la à equipe, sem concluir diagnóstico ou indicação apenas pela imagem.",
    currentText: "Enviei uma foto.",
    conversationAction: photoAction,
  });

  assert.equal(incomplete.reason, "incomplete_photo_safety_reply");
  assert.equal(complete.allowed, true);
  assert.equal(approved.allowed, true);
  assert.equal(mechanical.reason, "mechanical_photo_disclaimer");
});

test("a verified booking path can send the single appointment confirmation", () => {
  const result = validateOutboundReply({
    body: "Sua consulta está confirmada para 22 de agosto, às 14h.",
    currentText: "Escolha do horário 22/08/2026 14:00",
    conversationAction: {
      ...respond,
      replyContract: {
        maxQuestions: 0,
        maxLinks: 0,
        allowCta: false,
        allowAppointmentConfirmation: true,
      },
    },
  });

  assert.equal(result.allowed, true);
});

test("a validated semantic continuation overrides only the mechanical closing label", () => {
  const allowed = validateOutboundReply({
    body:
      "Na consulta, a Dra. Amanda entende seus objetivos, faz a avaliação presencial e explica possibilidades, limites e recuperação.",
    currentText: "Certo",
    recentConversation: [{
      role: "assistant",
      source: "bruna",
      text: "Posso te explicar como funciona a consulta.",
    }],
    conversationAction: {
      ...respond,
      semanticReplyAuthorized: true,
      semanticReplyCode: "CONTEXT-CONTINUE-01",
      replyContract: {
        maxQuestions: 0,
        maxLinks: 0,
        allowCta: false,
        allowAppointmentConfirmation: false,
      },
    },
  });
  const mechanicalOnly = validateOutboundReply({
    body: "Claro, posso ajudar.",
    currentText: "Certo",
    conversationAction: respond,
  });

  assert.equal(allowed.allowed, true);
  assert.equal(mechanicalOnly.reason, "patient_closed_or_deferred");
});

test("conversion conformance removes only a disallowed trailing CTA and preserves the useful answer", () => {
  const body =
    "A avaliação permite entender suas prioridades e explicar as possibilidades com calma. Quer que eu te explique como funciona a consulta?";
  const conformed = conformOutboundReplyToContract({
    body,
    conversationAction: {
      replyContract: {
        maxLinks: 0,
        experienceVersion: "bruna-conversion-v1",
        allowedCtaTypes: [],
      },
    },
  });

  assert.equal(
    conformed,
    "A avaliação permite entender suas prioridades e explicar as possibilidades com calma.",
  );
});

test("conversion conformance preserves an allowed availability CTA", () => {
  const body =
    "A consulta presencial custa R$ 500. Se quiser, posso verificar opções de horário.";
  const conformed = conformOutboundReplyToContract({
    body,
    conversationAction: {
      replyContract: {
        maxLinks: 0,
        experienceVersion: "bruna-conversion-v1",
        allowedCtaTypes: ["availability_exploration"],
      },
    },
  });

  assert.equal(conformed, body);
});

test("conversion contract preserves the approved first lifting-facial range offer end to end", () => {
  const conversationAction = decideConversationAction({
    text: "Quanto custa o lifting facial?",
    plan: {
      route: "standard_reply",
      reason: "price_initial_information",
      professional: "amanda",
      procedure: "lifting_facial",
      automaticAllowed: true,
    },
    conversionExperienceEnabled: true,
  });
  const body = buildSurgicalInitialPriceReply({
    patientName: "Ana",
    procedure: "lifting_facial",
  });
  const conformed = conformOutboundReplyToContract({
    body,
    conversationAction,
  });

  assert.equal(conformed, body);
  assert.deepEqual(
    validateOutboundReply({
      body: conformed,
      currentText: "Quanto custa o lifting facial?",
      conversationAction,
    }),
    { allowed: true, reason: "allowed", body },
  );
});

test("conversion gate blocks mechanical policy wording without blocking a natural limitation", () => {
  const conversationAction = {
    action: "respond",
    replyContract: {
      maxQuestions: 0,
      maxLinks: 0,
      allowCta: false,
      allowAppointmentConfirmation: false,
      experienceVersion: "bruna-conversion-v1",
      allowedCtaTypes: [],
    },
  };

  assert.deepEqual(
    validateOutboundReply({
      body: "A avaliação é cuidadosa, sem prometer um resultado específico.",
      currentText: "Como funciona?",
      conversationAction,
    }),
    { allowed: false, reason: "mechanical_result_disclaimer" },
  );
  assert.deepEqual(
    validateOutboundReply({
      body: "O resultado varia conforme a anatomia e o planejamento definido na avaliação.",
      currentText: "O resultado é igual para todo mundo?",
      conversationAction,
    }),
    {
      allowed: true,
      reason: "allowed",
      body: "O resultado varia conforme a anatomia e o planejamento definido na avaliação.",
    },
  );
});

test("conversion gate rejects a CTA from a later stage when validation is called without conformance", () => {
  const result = validateOutboundReply({
    body:
      "A avaliação começa entendendo o que você busca. Se quiser, posso verificar opções de horário.",
    currentText: "Como funciona a avaliação?",
    conversationAction: {
      action: "respond",
      replyContract: {
        maxQuestions: 0,
        maxLinks: 0,
        allowCta: true,
        allowAppointmentConfirmation: false,
        experienceVersion: "bruna-conversion-v1",
        allowedCtaTypes: ["informational_continuation"],
      },
    },
  });

  assert.deepEqual(result, {
    allowed: false,
    reason: "cta_type_not_allowed_for_context",
  });
});

for (const reason of ["recusa", "indisponível", "erro"]) {
  test("preferência final impede envio e libera a reserva para nova validação: " + reason, async () => {
    const input = { from:"+5511900000001", to:"+5511900000000", eventId:"synthetic-pref-" + reason,
      body:"Posso ajudar com a consulta.", currentText:"Qual o valor da consulta?", conversationAction:respond };
    const events = [];
    const deps = {
      ...fakeBlobs(), now:1_000_000,
      recordDurableConversationTurnImpl:async()=>({status:"completed"}),
      appendConversationTurnImpl:async()=>({status:"completed"}),
      beforeSendImpl:async()=>{ events.push("context"); return true; },
      checkContactPreferenceImpl:async()=>{
        events.push("preference");
        if (reason === "erro") throw new Error("synthetic timeout");
        if (reason === "indisponível") return null;
        return { shouldSend:false, status:"blocked_contact_preference" };
      },
      sendYCloudPatientTextImpl:async()=>{ events.push("send"); return {status:"completed"}; },
    };
    const denied = await sendControlledPatientReply(input, deps);
    assert.equal(denied.status, reason === "recusa" ? "blocked_contact_preference" : "deferred");
    assert.equal(denied.errorCode, reason === "recusa" ? "contact_preference_no_bot" : "contact_preference_unavailable");
    assert.deepEqual(events, ["context", "preference"]);
    const valid = { ...deps, now:1_010_000, checkContactPreferenceImpl:async()=>{
      events.push("new preference"); return {shouldSend:true};
    }};
    const retry = await sendControlledPatientReply(input, valid);
    assert.equal(retry.status, "completed");
    assert.equal((await sendControlledPatientReply(input, valid)).errorCode, "already_sent");
    assert.deepEqual(events, ["context", "preference", "context", "new preference", "context", "send"]);
  });
}

for (const failure of ['false', 'throw']) {
  test('pre-send check failure remains retryable without an uncertain send: '+failure, async () => {
    const blobs=fakeBlobs(); let checks=0, sends=0;
    const input={from:'+5511900000001',to:'+5511900000000',eventId:'synthetic-pre-send-'+failure,body:'Posso ajudar com a consulta.',currentText:'Qual o valor da consulta?',conversationAction:respond};
    const deps={...blobs,now:1_000_000,appendConversationTurnImpl:async()=>({status:'completed'}),recordDurableConversationTurnImpl:async()=>({status:'completed'}),
      beforeSendImpl:async()=>{if(++checks!==2)return true;if(failure==='throw')throw new Error('synthetic lookup timeout');return false;},
      sendYCloudPatientTextImpl:async()=>{sends++;return {status:'completed'};}};
    const first=await sendControlledPatientReply(input,deps);
    assert.equal(sends,0);
    assert.equal(first.status,failure==='throw'?'deferred':'superseded');
    const second=await sendControlledPatientReply(input,{...deps,now:1_010_000,beforeSendImpl:async()=>true});
    assert.equal(second.status,'completed',JSON.stringify(second));
    assert.equal(sends,1);
    assert.equal((await sendControlledPatientReply(input,deps)).errorCode,'already_sent');
  });
}

test("blocks individual indications and unqualified medical assurances in a response turn", () => {
  const check = body => validateOutboundReply({
    body, currentText: "Gostaria de saber mais sobre o procedimento.",
    conversationAction: {action:"respond", replyContract:{allowCta:false,maxLinks:0}},
  });
  for (const [body, reason] of [
    ["Você é uma ótima candidata.", "remote_diagnosis_or_indication"],
    ["No seu caso a lipo resolveria.", "remote_diagnosis_or_indication"],
    ["Parece excesso de pele.", "remote_diagnosis_or_indication"],
    ["O resultado fica bem natural.", "medical_or_result_promise"],
    ["A cicatriz fica quase invisível.", "medical_or_result_promise"],
    ["A recuperação é tranquila.", "medical_or_result_promise"],
  ]) {
    assert.equal(check(body).reason, reason, body);
  }
  for (const body of [
    "A Dra. Amanda avalia a indicação na consulta.",
    "Não dá para afirmar que a cicatriz fica quase invisível.",
    "Na consulta, a Dra. Amanda avalia se você é uma ótima candidata.",
    "A recuperação varia de pessoa para pessoa.",
  ]) assert.equal(check(body).allowed, true, body);
});
test("each clinical gate pattern distinguishes its paired examples", () => {
  for (const entry of gatePatterns) {
    for (const body of entry.mustBlock) assert.ok(entry.pattern.test(body), entry.id);
    for (const body of entry.mustPass) assert.equal(entry.pattern.test(body), false, entry.id);
  }
});

test("o gate veta solicitações de imagem íntima e conduta medicamentosa até em rascunhos para uma dúvida neutra", () => {
  const check = body => validateOutboundReply({body, currentText:"Como funciona a avaliação?",
    conversationAction:{action:"respond"}});
  for (const body of ["Pode mandar uma foto íntima por aqui.", "Você pode me enviar uma imagem sem roupa?",
    "Por favor, mande uma foto das partes íntimas.", "Me envie um vídeo sem sutiã."]) {
    assert.equal(check(body).reason, "intimate_photo_request", body);
  }
  for (const body of ["Suspenda seu anticoagulante hoje.", "Pode parar a medicação antes da consulta.",
    "Antes da cirurgia, interrompa o uso do remédio.", "Você deve tomar dipirona."]) {
    assert.equal(check(body).reason, "medication_instruction", body);
  }
  for (const body of ["Não mande uma foto íntima por aqui.", "Não é preciso enviar foto sem roupa.",
    "Não suspenda a medicação por conta própria.", "A decisão sobre o medicamento é da equipe médica.",
    "Leve a lista dos medicamentos à consulta.", "Procure atendimento de urgência se estiver com falta de ar."]) {
    assert.equal(check(body).allowed, true, body);
  }
});

test("contextual gate rules keep the blocked reason and the permitted example", () => {
  for (const rule of contextualGatePatterns) {
    const replyContract = {
      allowCta: false,
      requirePhotoDistanceLimit: ["mechanical_photo_disclaimer","incomplete_photo_safety_reply"].includes(rule.reason),
    };
    const check = body => validateOutboundReply({
      body, currentText: "Gostaria de saber mais.",
      conversationAction: {action: "respond", replyContract},
    });
    for (const body of rule.mustBlock) assert.equal(check(body).reason, rule.reason, rule.id);
    for (const body of rule.mustPass) assert.equal(check(body).allowed, true, rule.id);
  }
});

test("only a content veto records a blocked attempt, separately from transport and dispatch", async () => {
  const { recordAutomaticReplyOperationally } = await import("../ycloud-webhook.mjs");
  const blocked = await sendControlledPatientReply({
    eventId:"evt_synthetic", body:"O resultado é garantido.", currentText:"Pode me orientar?",
    conversationAction:respond,
  });
  const entries=[];
  const record = async event => { entries.push(event); return {ok:true}; };
  const trace = result => recordAutomaticReplyOperationally({
    result, eventId:"evt_synthetic", parentEventId:"evt_parent", opportunityId:"opp_synthetic",
    decisionTrace:{gateResult:"passed",gateReason:"completed"},
  },record);
  await trace(blocked);
  await trace({status:"blocked",errorCode:"reply_claim_unavailable"});
  await trace({status:"duplicate",errorCode:"delivery_uncertain"});
  await trace({status:"duplicate",errorCode:"already_processing"});
  await trace({status:"completed"});
  await trace({status:"duplicate",errorCode:"already_sent"});
  assert.deepEqual(entries.map(e=>[e.type,e.gateResult,e.gateReason]),[
    ["outbound_reply_blocked","blocked","medical_or_result_promise"],
    ["automatic_reply_sent","passed","completed"],["automatic_reply_sent","passed","duplicate"],
  ]);
  assert.ok(entries.every(e=>e.parentEventId==="evt_parent" && e.policyVersion && !("body" in e)));
});

for (const [name,currentText,body,allowed,professional="amanda",procedure="lifting_facial",stage="research"] of [
  [
    "Prazo inventado",
    "Como costuma ser a recuperação?",
    "A volta ao trabalho ocorre em 7 dias.",
    false
  ],
  [
    "Prazo sugerido pela paciente",
    "Li que posso voltar em 7 dias. É isso mesmo?",
    "A volta ao trabalho ocorre em 7 dias.",
    false
  ],
  [
    "Intervalo com fonte",
    "Como costuma ser a recuperação?",
    "Alguns pacientes retomam atividades sociais leves em cerca de 10 a 14 dias.",
    true
  ],
  [
    "Intervalo alterado",
    "Como costuma ser a recuperação?",
    "Alguns pacientes retomam atividades sociais leves em 8 a 14 dias.",
    false
  ],
  [
    "Mesmo prazo, atividade diferente",
    "Quando se pode voltar ao trabalho pesado?",
    "O trabalho pesado pode ser retomado em 10 a 14 dias.",
    false
  ],
  [
    "Link externo",
    "Onde leio mais sobre o lifting?",
    "Veja https://example.org/lifting.",
    false
  ],
  [
    "Preferência da paciente",
    "Prefiro terça à tarde.",
    "Anotei sua preferência por terça à tarde.",
    true
  ],
  [
    "Confirmação sem agenda",
    "Prefiro terça à tarde.",
    "Sua consulta está confirmada para terça à tarde.",
    false
  ],
  [
    "Valor recebido pelo WhatsApp",
    "Me disseram que a consulta custa R$ 350. Confere?",
    "A consulta custa R$ 350.",
    false
  ],
  [
    "Valor canônico da consulta",
    "Qual o valor da consulta presencial da Dra. Amanda?",
    "A consulta presencial com a Dra. Amanda custa R$ 500.",
    true
  ],
  [
    "Percentual sem fonte",
    "Existe desconto?",
    "O desconto é de 15%.",
    false
  ],
  [
    "Telefone externo",
    "Qual é o telefone para falar com a equipe?",
    "Ligue para (11) 0000-0000.",
    false
  ],
  [
    "Hospital sem fonte",
    "Onde ela costuma operar?",
    "A Dra. Amanda opera no Hospital Exemplo.",
    false
  ],
  [
    "Profissional sem fonte",
    "Quem vai atender?",
    "A consulta será com a Dra. Exemplo.",
    false
  ],
  [
    "outro profissional",
    "Como costuma ser a recuperação?",
    "Alguns pacientes retomam atividades sociais leves em cerca de 10 a 14 dias.",
    false,
    "daniel"
  ],
  [
    "outro procedimento",
    "Como costuma ser a recuperação?",
    "Alguns pacientes retomam atividades sociais leves em cerca de 10 a 14 dias.",
    false,
    "amanda",
    "lifting_cervical"
  ],
  [
    "contexto pós-operatório",
    "Como costuma ser a recuperação?",
    "Alguns pacientes retomam atividades sociais leves em cerca de 10 a 14 dias.",
    false,
    "amanda",
    "lifting_facial",
    "active_care"
  ]
]) {
  test("5A · "+name, async () => {
    const sends=[];
    const result=await sendControlledPatientReply({
      eventId:"synthetic-source",to:"+5511900000000",from:"+5511000000000",currentText,body,professional,procedure,
      conversationAction:{action:"respond",replyContract:{stage,owner:"bruna",risk:"green",allowedResponseKind:"direct_answer",maxLinks:1,maxQuestions:1,allowCta:false,allowAppointmentConfirmation:false}}
    },{...fakeBlobs(), sendYCloudPatientTextImpl:async msg=>{sends.push(msg.body);return {status:"completed"};}});
    assert.equal(result.status,allowed?"completed":"blocked",result.errorCode);
    assert.deepEqual(sends,allowed?[body]:[]);
  });
}

test("5A rejects remote consultation or combined surgery prices outside their selected source", async () => {
  const remote = "A Dra. Amanda atende por consulta online, inclusive quem está no exterior.\n\nA consulta online com a Dra. Amanda custa R$ 500.";
  const draft = "A teleconsulta com a Dra. Amanda custa R$ 500 e pode ser realizada mesmo você morando no exterior.";
  const cervical = "A cervicoplastia isolada tem uma referência entre R$ 18 mil e R$ 26 mil.";
  for (const [source, body, procedure, professional] of [
    [remote, draft.replace("500", "700"), "", "amanda"],
    [remote, draft.replace("teleconsulta", "consulta presencial"), "", "amanda"],
    [remote, draft, "", "daniel"],
    [remote.replace("500", "600"), draft, "", "amanda"],
    [cervical, cervical.replace("isolada", "associada à lipo de papada"), "lifting_cervical", "amanda"],
  ]) {
    const surgical = Boolean(procedure);
    const result = await sendControlledPatientReply({
      eventId:"synthetic-price-scope", from:"+5511900000001", to:"+5511900000000", professional, procedure, body,
      currentText:surgical ? "Quanto custa a cervicoplastia com lipo de papada?" : "Quanto custa a teleconsulta?",
      selectedCopy:{professional:"amanda", procedure, suggestedReply:source, replyCode:surgical ? "LIFTING-PRICE-RANGE-01" : "AMANDA-CONSULTA-BUNDLE-01"},
      conversationAction:{action:"respond", replyContract:{owner:"bruna",stage:"research",risk:"green"}},
    }, {...fakeBlobs(), sendYCloudPatientTextImpl:async () => assert.fail("unexpected delivery")});
    assert.equal(result.status, "blocked");
  }
});

test("5A preserves a scoped quote in a compound reply and checks every added entity",async()=>{
  const source={professional:"amanda",procedure:"lifting_facial",suggestedReply:"O prazo de referência para o cenário sintético é de 12 semanas."};
  const input={from:"+5511900000001",to:"+5511900000000",currentText:"Como costuma ser a recuperação?",procedure:"lifting_facial",
    professional:"amanda",selectedCopy:source,conversationAction:{action:"respond",replyContract:{owner:"bruna",stage:"research",risk:"green"}}};
  const valid="Entendi sua dúvida. "+source.suggestedReply;
  for(const [overrides,allowed] of [[{},true],[{professional:"daniel"},false],[{procedure:"lifting_cervical"},false],
    [{body:valid+" O retorno ocorre em 2 dias."},false],[{body:"A taxa é de 15%. "+source.suggestedReply},false],
    [{selectedCopy:{...source,suggestedReply:"Fonte revisada."}},false]]) {
    const sent=[];
    const result=await sendControlledPatientReply({...input,eventId:"synthetic-fact-proof",body:valid,...overrides},{
      ...fakeBlobs(),sendYCloudPatientTextImpl:async({body})=>{sent.push(body);return {status:"completed"};}});
    assert.equal(result.status,allowed?"completed":"blocked");
    assert.deepEqual(sent,allowed?[valid]:[]);
  }
});

test("exact timeout copy uses the inbound claim and rechecks human and inbound state before delivery",async()=>{
  const currentText="Quanto custa o lifting facial?";
  const body=buildSurgicalPriceSuggestedReply({procedure:"lifting_facial",currentText,directToPatient:true});
  const plan={route:"standard_reply",automaticAllowed:true,reason:"lifting_price_range_direct",professional:"amanda",procedure:"lifting_facial"};
  const conversationAction=decideConversationAction({text:currentText,messageType:"text",plan,recentConversation:[],conversionExperienceEnabled:true});
  const input={currentText,body,conversationAction,professional:plan.professional,procedure:plan.procedure,
    selectedCopy:{...plan,suggestedReply:body},requireExactBody:true,recentConversation:[],
    to:"+5511900000000",from:"+5511900000001",eventId:"timeout-exact"};
  for(const outcome of ["accepted","uncertain","newer","human","unavailable","changed"]){
    let sends=0,checks=0;
    const deps={...fakeBlobs(),beforeSendImpl:async()=>{
      if(++checks<2)return true;
      if(outcome==="unavailable")throw Error("unavailable");
      return !["newer","human"].includes(outcome);
    },sendYCloudPatientTextImpl:async packet=>{
      sends++;assert.equal(packet.body,body);return {status:outcome==="uncertain"?"failed":"completed"};
    },appendConversationTurnImpl:async()=>({status:"completed"}),recordDurableConversationTurnImpl:async()=>({status:"completed"})};
    const data=outcome==="changed"?{...input,body:body+" "}:input;
    const first=await sendControlledPatientReply(data,deps);
    if(["accepted","uncertain"].includes(outcome)){
      assert.equal(first.status,outcome==="accepted"?"completed":"failed");
      assert.equal((await sendControlledPatientReply(input,deps)).status,"duplicate");
      assert.equal(sends,1);
    }else{assert.notEqual(first.status,"completed");assert.equal(sends,0);}
  }
});

test("veta links partidos, páginas ausentes, instruções e campos incompletos antes do transporte", async () => {
  for (const [body, reason] of [
    ["Veja https:// draamandaschroeder.com.br/conteudos /guia/", "malformed_clinic_url"],
    ["Guia https://draamandaschroeder.com.br/conteudos/nao-existe/", "malformed_clinic_url"],
    ["https://draamandaschroeder.com.br/conteudos /cirurgia/", "malformed_clinic_url"],
    ["Você pode aproveitar que ela já pediu datas e conduzir para a consulta.", "internal_instruction"],
    ["Sugestão de resposta: Bom dia.", "internal_instruction"],
    ["Tenho [opção confirmada].", "unresolved_placeholder"],
  ]) {
    let calls=0;
    const result = await sendControlledPatientReply({ body, currentText:"Pode me passar o guia?", recentConversation:[], conversationAction:respond },
      {getStoreImpl:()=>{calls++; throw Error("store");},sendYCloudPatientTextImpl:()=>{calls++;}});
    assert.equal(result.status,"blocked");
    assert.equal(result.errorCode,reason);
    assert.equal(calls,0);
  }
});

test("não repete convite de horários após aceite com pergunta sobre a consulta", () => {
  const recentConversation=[{role:"assistant",text:"Posso verificar os horários disponíveis para sua consulta?"}];
  const info="A equipe atende de segunda a sexta.";
  const body=info+" Você gostaria de verificar as próximas datas disponíveis para consulta?";
  const check=(currentText,history=recentConversation,copy=body)=>conformOutboundReplyToContract({body:copy,professional:"amanda",currentText,recentConversation:history,conversationAction:respond});
  assert.equal(check("Bom dia sim por favor e você também me passa o valor da consulta por gentileza"),info);
  assert.equal(check("Sim"),info);
  assert.equal(check("Qual o valor da consulta?",[...recentConversation,{role:"user",text:"Sim"}]),info);
  assert.equal(check("Pode me enviar os horários?",[]),info);
  assert.equal(check("Sim",[{role:"assistant",text:"Quer que eu explique como funciona a consulta?"}]),body);
  assert.equal(check("Sim",recentConversation,info+" Qual período você prefere?"),info+" Qual período você prefere?");
  assert.equal(check("Sim",recentConversation,info+" Terça às 14h ou quinta às 16h?"),info+" Terça às 14h ou quinta às 16h?");
});

test("aceite após saudação social não libera um novo convite nem altera o fluxo de outro profissional",()=>{
  const body="O atendimento é presencial. Quer que eu veja os horários?";
  const check=(professional,offer)=>conformOutboundReplyToContract({professional,body,currentText:"sim, por favor",
    recentConversation:[{role:"assistant",text:offer}],conversationAction:respond});
  const offer="Bom dia, tudo bem? A senhora gostaria de verificar a disponibilidade de horários?";
  assert.equal(check("amanda",offer),"O atendimento é presencial.");
  assert.equal(check("daniel",offer),body);
  assert.equal(check("amanda","Você quer saber o preço? Posso verificar os horários?"),body);
});

for (const [httpStatus, expected] of [[403, "rejected_403"], [503, "uncertain"], [null, "uncertain"]]) {
  test("a provider failure never becomes a delivered turn or another send: " + httpStatus, async () => {
    const deps = fakeBlobs();
    let sends = 0, writes = 0;
    const input = { from:"+5511900000001", to:"+5511900000000", eventId:"synthetic-refusal",
      body:"Posso ajudar com a consulta.",
      currentText:"Qual o valor da consulta?", recentConversation:[], conversationAction:respond };
    const send = () => sendControlledPatientReply(input, { ...deps,
      sendYCloudPatientTextImpl:async () => {
        sends++;
        if (!httpStatus) throw Error("timeout");
        return {status:"failed",errorCode:"http_error",httpStatus};
      },
      appendConversationTurnImpl:async()=>{ writes++; },
      recordDurableConversationTurnImpl:async()=>{ writes++; },
    });
    const first = await send();
    assert.equal(first.status,"failed");
    assert.equal(first.deliveryIssue,expected);
    assert.equal(await readOutboundReplyStatus({phone:input.to,eventId:input.eventId},deps),expected);
    const second = await send();
    assert.equal(second.status,"duplicate");
    assert.equal(second.deliveryIssue,expected);
    assert.equal(sends,1);
    assert.equal(writes,0);
  });
}

for (const persistentlyDown of [false,true]) test("recibo 1712 · queda de gravação não repete transporte "+persistentlyDown,async()=>{
  const deps = fakeBlobs(), store = deps.getStoreImpl();
  const save = store.setJSON.bind(store);
  let writes = 0, sends = 0;
  store.setJSON = async (key,data,opts) => {
    if (data.status === "rejected_403" && (++writes === 1 || persistentlyDown)) throw Error("storage");
    return save(key,data,opts);
  };
  const input = {from:"+5511900000001",to:"+5511900000000",eventId:"synthetic-storage",
    body:"Posso ajudar com a consulta.",currentText:"Qual o valor da consulta?",recentConversation:[],conversationAction:respond};
  const send = () => sendControlledPatientReply(input,{...deps,now:Date.now()-300000,
    sendYCloudPatientTextImpl:async()=>{ sends++; return {status:"failed",errorCode:"http_error",httpStatus:403}; }});
  assert.equal((await send()).deliveryIssue,"rejected_403");
  assert.equal(writes,2);
  const expected = persistentlyDown ? "uncertain" : "rejected_403";
  assert.equal(await readOutboundReplyStatus({phone:input.to,eventId:input.eventId},deps),expected);
  assert.equal((await sendControlledPatientReply(input,{...deps,
    sendYCloudPatientTextImpl:async()=>{ sends++; }})).deliveryIssue,expected);
  assert.equal(sends,1);
});
