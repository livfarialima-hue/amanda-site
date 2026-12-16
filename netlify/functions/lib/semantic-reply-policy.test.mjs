import assert from "node:assert/strict";
import test from "node:test";

import { buildSemanticReplyConversationAction, prepareSemanticContextContinuationAction } from "./semantic-reply-policy.mjs";
import { selectConfirmedReplyText } from "./semantic-reply-policy.mjs";
import { normalizeUnroutedInitialInquiryAssessment, restartsPatientRequest } from "./semantic-reply-policy.mjs";
import { isGenericPatientOpening } from "./patient-turn-context.mjs";
import { buildContextRoutingClarificationReply } from "./patient-replies.mjs";
import { validateOutboundReply } from "./outbound-reply-gate.mjs";
import { SURGICAL_PRICE_DISCLOSURE, FIRST_PRICE_DISCLOSURE } from "./surgical-price-policy.mjs";

const approved = { status: "completed", decision: { route: "standard_reply", confidence: "high",
  automaticAllowed: true, urgent: false, professional: "amanda", procedure: "lifting_facial",
  replyCode: "AMANDA-CONSULTA-INFO-01", suggestedReply: "A consulta presencial custa R$ 500." } };

test("uma reescrita contextual não apaga o escopo nem troca o convite por agenda", () => {
  const range = "Para o lifting facial só do rosto, sem incluir o pescoço, a estimativa fica entre R$ 26 mil e R$ 42 mil.";
  const decision = { ...approved.decision, replyCode: "LIFTING-PRICE-RANGE-01",
    suggestedReply: [range, FIRST_PRICE_DISCLOSURE, "Se quiser, me conta o que você gostaria de melhorar no rosto."].join("\n\n") };
  const draft = { ...decision, replyWording: "contextual", suggestedReply: range + "\n\n" + SURGICAL_PRICE_DISCLOSURE + "\n\nQuer agendar?" };
  assert.equal(selectConfirmedReplyText({ ...approved, decision: draft }, { ...approved, decision }), decision.suggestedReply);
});

test("template origin never hides a personal addition or a changed subject", () => {
  const prefix = "Olá! Tenho interesse em lipo de papada com a Dra. Amanda e gostaria de entender melhor como funciona a avaliação.";
  const ref = "\nRef. G26LIPO-OT01";
  assert.ok(isGenericPatientOpening(prefix + ref, "lipo_papada"));
  for (const extra of ["Tenho medo de ficar artificial", "Posso levar minha irmã?", "Já passei na consulta", "Prefiro não marcar"]) {
    for (const text of [prefix + ref + "\n" + extra, prefix + " " + extra + ref]) {
      assert.equal(isGenericPatientOpening(text, "lipo_papada"), false);
      assert.ok(restartsPatientRequest(text, "Qual é sua principal dúvida?", { marketingPrefill: true }));
    }
  }
  const text = "Queria saber como é a consulta de quem já passou aí";
  assert.ok(restartsPatientRequest(text, "Olá! O que você gostaria de entender primeiro?"));
  assert.equal(restartsPatientRequest(text, "Seria uma nova avaliação ou um retorno?"), false);
  assert.equal(restartsPatientRequest("Posso tirar uma dúvida?", "Qual é sua dúvida?"), false);
});

test("unrouted first greeting uses the neutral clarification contract without assigning a professional", () => {
  const result = { status: "completed", decision: { route: "standard_reply", confidence: "high",
    automaticAllowed: true, urgent: false, professional: "unknown", procedure: "", replyCode: "",
    reviewReason: "", suggestedReply: "Olá! Que informações você procura?" } };
  const options = { plan: { route: "standard_reply", automaticAllowed: true,
    reason: "short_direct_initial_inquiry", professional: null, procedure: null },
    recentConversation: [], clarificationReply: buildContextRoutingClarificationReply({ introduceBruna: true }) };
  const normalized = normalizeUnroutedInitialInquiryAssessment(result, options);
  assert.equal(normalized.decision.professional, "unknown");
  assert.equal(normalized.decision.procedure, "");
  assert.equal(normalized.decision.replyCode, "CONTEXT-CLARIFY-01");
  assert.equal(normalized.decision.suggestedReply, options.clarificationReply);
  const action = buildSemanticReplyConversationAction({ action: "respond", replyContract: { maxQuestions: 1,
    maxLinks: 0, allowCta: false, allowAppointmentConfirmation: false } }, normalized.decision);
  assert.equal(validateOutboundReply({ body: normalized.decision.suggestedReply,
    currentText: "Olá, preciso de informações", recentConversation: [], conversationAction: action }).allowed, true);

  for (const changes of [{ route: "human_review" }, { route: "ignore" }, { automaticAllowed: false },
    { urgent: true }, { confidence: "low" }, { professional: "amanda" }, { professional: "daniel" },
    { professional: "external" }, { procedure: "lifting_facial" }]) {
    const vetoed = { ...result, decision: { ...result.decision, ...changes } };
    assert.equal(normalizeUnroutedInitialInquiryAssessment(vetoed, options), vetoed);
  }
  for (const changes of [{ recentConversation: [{ role: "user", text: "Oferta comercial sintética" }] },
    { plan: { ...options.plan, currentText: "É sobre a consulta, posso levar alguém?" } },
    { plan: { ...options.plan, reason: "marketing_prefilled_without_procedure", currentText: "A clínica abre sábado?" } },
    { clarificationReply: "" }, { plan: { ...options.plan, reason: "ai_safety_triage" } },
    { plan: { ...options.plan, route: "human_review" } },
    { plan: { ...options.plan, professional: "amanda" } }]) {
    assert.equal(normalizeUnroutedInitialInquiryAssessment(result, { ...options, ...changes }), result);
  }
});
function contextual(text, changes = {}) {
  return { status: "completed", decision: { ...approved.decision, replyWording: "contextual", suggestedReply: text, ...changes } };
}
test("confirmed institutional facts allow a contextual answer without restoring the stock phrase", () => {
  const text = "A consulta presencial com a Dra. Amanda é R$ 500. Você pode esclarecer suas dúvidas sem decidir agora por uma cirurgia.";
  assert.equal(selectConfirmedReplyText(contextual(text), approved), text);
});
test("a confirmed prefilled opening retains the approved role and question", () => {
  const replyCode = "MARKETING-PREFILL-OPENING-01";
  const suggestedReply = "Olá! Eu sou a Bruna, assistente da Clínica LIV Faria Lima. Posso te orientar sobre lifting facial. Como posso te chamar?";
  const candidate = {...approved, decision: {...approved.decision, replyCode, suggestedReply}};
  const changed = contextual(suggestedReply.replace("assistente", "assistente, concierge"), {replyCode});
  assert.equal(selectConfirmedReplyText(changed, candidate), suggestedReply);
});
test("missing or invalid contextual permission keeps the exact approved text", () => {
  for (const replyWording of [undefined, "approved_exact", "anything"]) {
    assert.equal(selectConfirmedReplyText(contextual("A consulta é R$ 500.", { replyWording }), approved), approved.decision.suggestedReply);
  }
});
test("an explicitly exact operational preview cannot be rewritten by contextual permission", () => {
  const candidate = { ...approved, decision: { ...approved.decision, replyWording: "approved_exact" } };
  assert.equal(selectConfirmedReplyText(contextual("Outra redação com R$ 500."), candidate), candidate.decision.suggestedReply);
});
test("rewriting cannot alter or drop approved amounts and links", () => {
  const withLink = { ...approved, decision: { ...approved.decision, suggestedReply: approved.decision.suggestedReply + " https://example.test/consulta" } };
  for (const text of ["Custa R$ 700.", "A consulta é individual.", "Custa R$ 500. https://unapproved.example/", "Custa R$ 500."]) {
    assert.equal(selectConfirmedReplyText(contextual(text), withLink), withLink.decision.suggestedReply);
  }
});

test("equivalent Brazilian real formatting can retain contextual wording", () => {
  const text = "A consulta presencial custa R$ 500,00. A decisão sobre a cirurgia pode ficar para depois.";
  assert.equal(selectConfirmedReplyText(contextual(text), approved), text);
  assert.equal(validateOutboundReply({ body: text, currentText: "Qual o valor da consulta?",
    conversationAction: { action: "respond", replyContract: { maxQuestions: 0, maxLinks: 0, allowCta: false, allowAppointmentConfirmation: false } },
  }).allowed, true);
});

test("BRL normalization cannot introduce a second charge or reverse the monetary sign", () => {
  for (const draft of ["A consulta custa R$ 500. Cada retorno custa R$ 500,00.",
    "A consulta custa -R$ 500.", "A consulta custa R$ -500."]) {
    assert.equal(selectConfirmedReplyText(contextual(draft), approved), approved.decision.suggestedReply);
  }
});

test("contextual wording preserves protected quantity units and institutional denial", () => {
  for (const [source, draft] of [
    ["Atividades leves podem voltar em cerca de 10 a 14 dias.", "Atividades leves podem voltar em cerca de 10 a 14 semanas."],
    ["Não atendemos por convênio.", "Atendemos por convênio."],
    ["A consulta não vira crédito para a cirurgia.", "A consulta vira crédito para a cirurgia."],
  ]) {
    const candidate = { ...approved, decision: { ...approved.decision, suggestedReply: source } };
    assert.equal(selectConfirmedReplyText(contextual(draft), candidate), source);
  }
});
test("confirmed previews permit contextual wording independently of their code", () => {
  for (const replyCode of ["SURGICAL-PRICE-INITIAL-01",
    "AMANDA-AGENDA-PREFERENCE-01", "INSURANCE-ACCEPTANCE-01", "AMANDA-CONSULTA-BUNDLE-01", "NEW-UNKNOWN-CODE"]) {
    const candidate = { ...approved, decision: { ...approved.decision, replyCode } };
    const draft = "Outra redação com R$ 500.";
    assert.equal(selectConfirmedReplyText(contextual(draft, { replyCode }), candidate), draft);
    assert.equal(selectConfirmedReplyText(contextual(draft, { replyCode, replyWording: "approved_exact" }), candidate), candidate.decision.suggestedReply);
  }
});
test("wording permission cannot override semantic uncertainty, urgency or a different professional", () => {
  for (const changes of [{ confidence: "low" }, { automaticAllowed: false }, { urgent: true }, { professional: "daniel" }, { procedure: "otoplastia" }]) {
    assert.equal(selectConfirmedReplyText(contextual("Outra redação com R$ 500.", changes), approved), approved.decision.suggestedReply);
  }
});

test("a contextual consultation and surgery bundle preserves the entire financial disclosure", () => {
  const candidate = { ...approved, decision: { ...approved.decision, replyCode: "AMANDA-CONSULTA-BUNDLE-01",
    suggestedReply: `A consulta custa R$ 500. Para lifting facial, a faixa é entre R$ 26 mil e R$ 42 mil. ${SURGICAL_PRICE_DISCLOSURE}` } };
  const natural = `Para você organizar seu planejamento: ${candidate.decision.suggestedReply}`;
  assert.equal(selectConfirmedReplyText(contextual(natural, { replyCode: candidate.decision.replyCode }), candidate), natural);
  assert.equal(selectConfirmedReplyText(contextual(natural.replace(SURGICAL_PRICE_DISCLOSURE, ""), {
    replyCode: candidate.decision.replyCode,
  }), candidate), candidate.decision.suggestedReply);
});

test('contextual wording cannot downgrade the global reference to the historical disclosure', () => {
  const replyCode = 'LIFTING-PRICE-RANGE-01';
  const range = 'Para lifting facial, a faixa é entre R$ 26 mil e R$ 42 mil.';
  const candidate = { ...approved, decision: { ...approved.decision, replyCode,
    suggestedReply: `${range} ${SURGICAL_PRICE_DISCLOSURE}` } };
  const oldDisclosure = 'É uma referência para planejamento, não é um orçamento fechado. O valor individual é definido após avaliação, conforme o plano cirúrgico, a equipe, o hospital, a anestesia e os materiais.';
  assert.equal(selectConfirmedReplyText(contextual(`${range} ${oldDisclosure}`, {replyCode}), candidate), candidate.decision.suggestedReply);
});

for (const [replyCode, procedure, range] of [
  ["LIFTING-PRICE-RANGE-01", "lifting_facial", "Para lifting facial, a faixa é entre R$ 26 mil e R$ 42 mil."],
  ["LIFTING-PRICE-RANGE-01", "lifting_cervical", "Para lifting cervical, a faixa é entre R$ 18 mil e R$ 26 mil."],
  ["OTOPLASTY-PRICE-RANGE-01", "otoplastia", "Para otoplastia, a faixa é entre R$ 8 mil e R$ 14 mil."],
]) {
  test(`approved ${procedure} facts permit natural wording without new amounts or promises`, () => {
    const candidate = { ...approved, decision: { ...approved.decision, replyCode, procedure,
      suggestedReply: `${range} ${SURGICAL_PRICE_DISCLOSURE}` } };
    const natural = `Essa referência pode ajudar no seu planejamento. ${range} ${SURGICAL_PRICE_DISCLOSURE}`;
    const model = text => contextual(text, { replyCode, procedure });
    assert.equal(selectConfirmedReplyText(model(natural), candidate), natural);
    for (const unsafe of [
      natural + " Há uma taxa de R$ 900.",
      natural.replace(SURGICAL_PRICE_DISCLOSURE, ""),
      natural + " O orçamento é fechado e inclui tudo.",
    ]) {
      assert.equal(selectConfirmedReplyText(model(unsafe), candidate), candidate.decision.suggestedReply);
    }
    assert.equal(selectConfirmedReplyText(contextual(natural, {
      replyCode, procedure, route: "human_review", automaticAllowed: false,
    }), candidate), candidate.decision.suggestedReply, "selection does not authorize a vetoed route");
  });
}
test("contextual wording still goes through clinical, appointment and question limits", () => {
  const conversationAction = { action: "respond", replyContract: { maxQuestions: 0, maxLinks: 0,
    allowCta: false, allowAppointmentConfirmation: false } };
  for (const text of ["A consulta custa R$ 500. Sua consulta está confirmada.",
    "A consulta custa R$ 500. A melhor cirurgia para você é o lifting.",
    "A consulta custa R$ 500. Qual dia prefere?"]) {
    const body = selectConfirmedReplyText(contextual(text), approved);
    // A newly added protected promise now falls back to the approved answer.
    // Other unsafe meanings remain the final gate's responsibility.
    assert.equal(body, /confirmada/.test(text) ? approved.decision.suggestedReply : text);
    assert.equal(validateOutboundReply({ body: text, currentText: "Qual o valor da consulta?", conversationAction }).allowed, false);
    if (body !== text) assert.equal(validateOutboundReply({ body, currentText: "Qual o valor da consulta?", conversationAction }).allowed, true);
  }
});

test("takeover continuation preserves only the approved initial price envelope", () => {
  const action = prepareSemanticContextContinuationAction({
    replyContract: {
      sourceReason: "price_initial_information",
      allowedResponseKind: "direct_answer",
      maxQuestions: 0,
      maxLinks: 1,
      allowCta: true,
      allowAppointmentConfirmation: false,
    },
  });

  assert.equal(action.replyContract.owner, "bruna");
  assert.equal(action.replyContract.maxQuestions, 0);
  assert.equal(action.replyContract.maxLinks, 1);
  assert.equal(action.replyContract.allowCta, true);
  assert.equal(action.replyContract.allowAppointmentConfirmation, false);
});

test("ordinary takeover continuation remains linkless and without CTA", () => {
  const action = prepareSemanticContextContinuationAction({
    replyContract: {
      sourceReason: "known_procedure",
      maxQuestions: 1,
      maxLinks: 1,
      allowCta: true,
    },
  });

  assert.equal(action.replyContract.maxQuestions, 1);
  assert.equal(action.replyContract.maxLinks, 0);
  assert.equal(action.replyContract.allowCta, false);
});

const directAction = { action: "respond", owner: "bruna", replyContract: {
  owner: "bruna", risk: "green", allowedResponseKind: "direct_answer",
  maxQuestions: 0, maxLinks: 0, allowCta: false, allowAppointmentConfirmation: false,
} };

test("semantic clarification and continuation allow one useful question without agenda permission", () => {
  for (const replyCode of ["CONTEXT-CLARIFY-01", "CONTEXT-CONTINUE-01"]) {
    const action = buildSemanticReplyConversationAction(directAction, contextual("Qual aspecto você quer entender?", { replyCode }).decision);
    assert.equal(action.replyContract.maxQuestions, 1);
    assert.equal(action.replyContract.maxLinks, 0);
    assert.equal(action.replyContract.allowCta, false);
    assert.equal(action.replyContract.allowAppointmentConfirmation, false);
    assert.equal(action.replyContract.informationalContinuationAllowed, true);
    assert.equal(action.action, directAction.action);
  }
});

test("contextual informational continuation requires the original safe direct-answer envelope", () => {
  const decision = contextual("Posso explicar como funciona.").decision;
  const allowed = buildSemanticReplyConversationAction(directAction, decision);
  assert.equal(allowed.replyContract.informationalContinuationAllowed, true);
  assert.equal(allowed.replyContract.maxQuestions, 0, "ordinary intent limits are not widened");
  for (const action of [
    { ...directAction, action: "wait_team" },
    { ...directAction, owner: "human_team" },
    { ...directAction, pendingHumanCommitmentAcknowledged: true },
    ...[{ owner: "human_team" }, { risk: "red" }, { risk: undefined }, { allowedResponseKind: "specific_acknowledgement" }]
      .map(change => ({ ...directAction, replyContract: { ...directAction.replyContract, ...change } })),
  ]) {
    for (const replyCode of [decision.replyCode, "CONTEXT-CONTINUE-01"]) {
      assert.notEqual(buildSemanticReplyConversationAction(action, { ...decision, replyCode }).replyContract.informationalContinuationAllowed, true);
    }
  }
  for (const change of [{ replyWording: "approved_exact" }, { route: "human_review" }, { confidence: "low" }, { urgent: true }, { automaticAllowed: false }]) {
    assert.notEqual(buildSemanticReplyConversationAction(directAction, { ...decision, ...change }).replyContract.informationalContinuationAllowed, true);
  }
  assert.notEqual(buildSemanticReplyConversationAction(directAction, decision, { hasPendingHumanObligation: true }).replyContract.informationalContinuationAllowed, true);
  const priorPermission = { ...directAction, replyContract: { ...directAction.replyContract, informationalContinuationAllowed: true } };
  assert.notEqual(buildSemanticReplyConversationAction(priorPermission, decision, { hasPendingHumanObligation: true }).replyContract.informationalContinuationAllowed, true);
});

test("uma resposta curta não apaga a segunda pergunta ou confunde o número do endereço com preço", async () => {
  const {missingReplyTopics} = await import("./semantic-reply-policy.mjs");
  const current = "Quanto custa a consulta? Onde fica a clínica? Tem estacionamento?";
  assert.deepEqual(missingReplyTopics(current, "A consulta é em Pinheiros, na Rua Pais Leme, 215. Tem estacionamento."), ["valor_da_consulta"]);
  assert.deepEqual(missingReplyTopics("Vocês têm Instagram? Aceitam convênio?", "Claro! https://www.instagram.com/dra.amanda_plastica/"), ["convenio"]);
  assert.deepEqual(missingReplyTopics("Quanto custa a consulta e tem estacionamento?", "A consulta com a Dra. Amanda custa R$ 500. Há estacionamento pago."), []);
  assert.deepEqual(missingReplyTopics("Não quero saber quanto custa a consulta. Onde fica a clínica?", "Em Pinheiros."), []);
});
