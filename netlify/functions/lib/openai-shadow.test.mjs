import { readBrunaUserInput } from "../../../scripts/bruna-test-input.mjs";
import policyManifest from "./bruna-policy/manifest.json" with {type:"json"};
import { PRICE_SUBJECT_QUESTION, priceChoiceRequest } from "./patient-turn-context.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import { createHmac } from "node:crypto";
import { enrichAutomationPlanFromConversation, planAutomation } from "./whatsapp-automation.mjs";
import { buildSurgicalPriceSuggestedReply } from "./surgical-price-review.mjs";
import { decideConversationAction } from "./conversation-action-controller.mjs";
import {
  applyAnsweredDiscoveryQuestionGuard,
  applyContextClarificationGuard,
  applyContextContinuationGuard,
  applyContextReopenGuard,
  applyFirstReplyGreetingGuard,
  applyReturningPatientReplyGuard,
  createSafetyIdentifier,
  parseOpenAIShadowResponse,
  runOpenAIShadow,
} from "./openai-shadow.mjs";
import webhook, {
  attributionFallbackReason,
  classifyAttribution,
  extractPrefillTemplateId,
  isAutomatedAppointmentMutationEnabled,
  normalizeResolvedJourneyAttribution,
  resolveInboundAttributionJourney,
  semanticDecisionConfirmsDeterministicReply,
  stripAttributionTransportToken,
} from "../ycloud-webhook.mjs";

import { validateOutboundReply } from "./outbound-reply-gate.mjs";

const PHONE = "+5511961957144";

test("red-risk catalog input is limited to an exact public question in an eligible turn", async () => {
  const question = "Preciso fazer algum exame antes da primeira consulta?";
  const base = {
    text: question, professional: "amanda", procedure: "avaliacao_facial",
    replyContract: {risk: "red", stage: "consideration", owner: "bruna", allowedResponseKind: "direct_answer"},
    policyHints: {route: "standard_reply", reason: "ai_safety_triage"},
  };
  for (const [overrides, matches] of [
    [{}, 1], [{text: question + " Tenho arritmia, posso operar?"}, 0],
    [{professional: "daniel"}, 0], [{procedure: "otoplastia"}, 0],
    [{hasPendingHumanObligation: true}, 0], [{deterministicUrgent: true}, 0],
    [{patientRelationship: {state: "active_postop"}}, 0],
    [{replyContract: {...base.replyContract, owner: "human_team"}}, 0],
  ]) {
    let answers;
    await runOpenAIShadow({...base, ...overrides}, {
      env: {OPENAI_API_KEY: "synthetic-test-key"}, logImpl: () => {},
      fetchImpl: async (_url, options) => {
        answers = readBrunaUserInput(JSON.parse(options.body).input).reviewedProcedureAnswers;
        return new Response(null, {status: 503});
      },
    });
    assert.equal(answers?.length, matches, JSON.stringify(overrides));
    if (matches) assert.equal(answers[0].question, question);
  }
});

test("the real adapter distinguishes a requested price from generic openings with the same template provenance", async () => {
  const templateId = "procedure_evaluation_v1";
  const scenarios = [
    { text: "Olá! Gostaria de uma faixa geral de valores para o lifting facial como ponto de partida.\nRef. G26LIFT-820414650683-lifting-facial-preco", generic: false },
    { text: "Olá, li sobre valores de lifting facial e gostaria de consultar os horários para uma avaliação com a Dra. Amanda.", generic: true },
    { text: "Olá! Tenho interesse em cervicoplastia (lifting cervical) e gostaria de entender a avaliação.", generic: true },
  ];
  for (const scenario of scenarios) {
    const plan = planAutomation({ text: scenario.text, messageType: "text", templateId });
    const action = decideConversationAction({ text: scenario.text, messageType: "text", plan,
      recentConversation: [], conversionExperienceEnabled: true });
    const preview = scenario.generic ? "Olá! Posso te orientar sobre esse procedimento. O que gostaria de entender primeiro?"
      : buildSurgicalPriceSuggestedReply({ procedure: plan.procedure, currentText: scenario.text, recentConversation: [], directToPatient: true });
    const code = scenario.generic ? "MARKETING-PREFILL-OPENING-01" : plan.replyCode;
    let request, calls = 0;
    const result = await runOpenAIShadow({ phone: PHONE, professional: "amanda", procedure: plan.procedure,
      text: scenario.text, templateId, patientProfileName: "", recentConversation: [], priorInteractionKnown: false,
      replyContract: action.replyContract,
      policyHints: { ...plan, deterministicReplyCode: code, deterministicReplyPreview: preview,
        deterministicReplyProfessional: "amanda", deterministicReplyProcedure: plan.procedure } }, {
      env: { OPENAI_API_KEY: "synthetic-test-key", BRUNA_CONVERSION_EXPERIENCE_V1: "enabled" }, logImpl: () => {},
      fetchImpl: async (_url, options) => {
        calls++;
        request = JSON.parse(options.body);
        return Response.json(validResponse(validDecision({ procedure: plan.procedure, replyCode: code, suggestedReply: preview })));
      },
    });
    const input = JSON.parse(request.input);
    assert.equal(input.currentTemplateId, templateId, "keep acquisition provenance in every case");
    assert.equal(input.policyHints.marketingPrefill, scenario.generic);
    assert.equal(input.policyHints.reason, plan.reason);
    assert.equal(input.policyHints.deterministicReplyCode, code);
    assert.equal(input.policyHints.deterministicReplyPreview, preview);
    assert.equal(input.priorInteractionKnown, false);
    assert.deepEqual(input.recentConversation, []);
    assert.equal(result.decision.route, "standard_reply");
    assert.equal(calls, 1, "the adapter must not add a question that forces a needless revision");
    assert.match(request.instructions, /Somente quando policyHints\.marketingPrefill for true/);
    assert.match(request.instructions, /pedido explícito de faixa tem prioridade sobre a abertura genérica/);
    assert.match(request.instructions, /mesmo com currentTemplateId procedure_evaluation_v1/);
    if (!scenario.generic) {
      assert.equal(plan.reason, "lifting_price_range_direct");
      assert.match(preview, /R\$ 26 mil e R\$ 42 mil/);
      assert.match(result.decision.suggestedReply, /Eu sou a Bruna/);
      assert.doesNotMatch(result.decision.suggestedReply, /Como posso te chamar|\?/);
    }
  }
});

test("the first-reply guard respects zero questions while leaving a model-authored question for the style gate", async () => {
  const text = "Gostaria de uma faixa geral de valores para o lifting facial como ponto de partida.";
  const plan = planAutomation({ text, messageType: "text", templateId: "procedure_evaluation_v1" });
  const action = decideConversationAction({ text, messageType: "text", plan, recentConversation: [], conversionExperienceEnabled: true });
  assert.equal(action.replyContract.maxQuestions, 0);
  const preview = buildSurgicalPriceSuggestedReply({ procedure: plan.procedure, currentText: text, recentConversation: [], directToPatient: true });
  let calls = 0;
  const result = await runOpenAIShadow({ phone: PHONE, professional: "amanda", procedure: plan.procedure,
    text, patientProfileName: "", recentConversation: [], replyContract: action.replyContract, policyHints: plan }, {
    env: { OPENAI_API_KEY: "synthetic-test-key", BRUNA_CONVERSION_EXPERIENCE_V1: "enabled" }, logImpl: () => {},
    fetchImpl: async () => {
      calls++;
      return Response.json(validResponse(validDecision({ procedure: plan.procedure, replyCode: plan.replyCode,
        suggestedReply: `${preview} Como posso te chamar?` })));
    },
  });
  assert.equal(calls, 2, "an actual model-authored excess question still receives only the existing bounded revision");
  assert.equal(result.decision.route, "human_review");
  assert.equal(result.decision.automaticAllowed, false);
  assert.equal(result.decision.reviewReason, "too_many_questions_for_context");
  assert.equal(result.decision.suggestedReply, "");
  for (const replyContract of [undefined, { maxQuestions: 1 }]) {
    const legacy = applyFirstReplyGreetingGuard(validDecision({ suggestedReply: "Posso explicar essa informação." }),
      { patientProfileName: "", recentConversation: [], replyContract });
    assert.match(legacy.suggestedReply, /Como posso te chamar\?/);
  }
});

test("the marketing hint is bounded and never rewrites the model's human-review veto", async () => {
  for (const marker of [undefined, false, true, "true", { enabled: true }]) {
    let input;
    const result = await runOpenAIShadow({ phone: PHONE, text: "Qual o valor do lifting facial?",
      templateId: "procedure_evaluation_v1", policyHints: { marketingPrefill: marker,
        reason: "lifting_price_range_direct", automaticAllowed: true, replyCode: "LIFTING-PRICE-RANGE-01" } }, {
      env: { OPENAI_API_KEY: "synthetic-test-key" }, logImpl: () => {},
      fetchImpl: async (_url, options) => {
        input = readBrunaUserInput(JSON.parse(options.body).input);
        return Response.json(validResponse(validDecision({ route: "human_review", automaticAllowed: false,
          procedure: "lifting_facial", replyCode: "LIFTING-PRICE-RANGE-01", suggestedReply: "", reviewReason: "synthetic_context_veto" })));
      },
    });
    assert.equal(input.policyHints.marketingPrefill, marker === true);
    assert.equal(result.decision.route, "human_review");
    assert.equal(result.decision.automaticAllowed, false);
    assert.equal(result.decision.reviewReason, "synthetic_context_veto");
    assert.equal(result.decision.suggestedReply, "");
  }
});

test("the real adapter sends the procedure versus consultation-topic contract without changing context or free procedure labels", async () => {
  const remoteHistory = [
    { role: "user", source: "patient", text: "A Dra. Amanda atende por teleconsulta? Moro no exterior." },
    { role: "assistant", source: "bruna", text: "Sim, a Dra. Amanda atende por consulta online, inclusive quem está no exterior." },
  ];
  for (const scenario of [
    { procedure: "unknown", expected: "unknown", text: "E qual o valor da consulta?", history: remoteHistory },
    { procedure: "lifting_facial", expected: "lifting_facial", text: "Quanto custa a consulta online?",
      history: [{ role: "user", source: "patient", text: "Estou pesquisando lifting facial." }, ...remoteHistory] },
    { procedure: "lifting_facial", expected: "blefaroplastia", text: "Na verdade quero blefaroplastia, não lifting facial. Qual o valor da consulta online?", history: remoteHistory },
    { procedure: "rinoplastia_secundaria", expected: "rinoplastia_secundaria", text: "Quanto custa a consulta online?",
      history: [{ role: "user", source: "patient", text: "Estou pesquisando rinoplastia secundária." }, ...remoteHistory] },
  ]) {
    let payload;
    const decision = validDecision({ procedure: scenario.expected, suggestedReply: "A consulta online com a Dra. Amanda custa R$ 500." });
    decision.conversationState.activeTopic = "consulta online";
    const result = await runOpenAIShadow({ phone: PHONE, professional: "amanda", procedure: scenario.procedure,
      text: scenario.text, recentConversation: scenario.history, priorInteractionKnown: true }, {
      env: { OPENAI_API_KEY: "synthetic-test-key" }, logImpl: () => {},
      fetchImpl: async (_url, options) => { payload = JSON.parse(options.body); return Response.json(validResponse(decision)); },
    });
    const field = payload.text.format.schema.properties.procedure;
    assert.equal(field.type, "string");
    assert.equal("enum" in field, false, "other legitimate procedure labels must remain available");
    assert.match(field.description, /não é a modalidade/i);
    assert.match(field.description, /conversationState\.activeTopic/);
    assert.match(field.description, /Sem procedimento confiável, use unknown/);
    assert.match(payload.instructions, /consulta_online, teleconsulta, consulta_presencial, online e presencial não são valores de procedure/);
    assert.match(payload.instructions, /correção explícita mais recente.*prevalece sobre procedureContext/);
    const input = JSON.parse(payload.input);
    assert.equal(input.procedureContext, scenario.procedure);
    assert.equal(input.currentMessage, scenario.text);
    assert.equal(input.recentConversation.at(-1).text, scenario.history.at(-1).text);
    assert.equal(result.status, "completed");
    assert.equal(result.decision.procedure, scenario.expected, "the adapter must not replace the model classification with a fallback");
    assert.equal(result.decision.conversationState.activeTopic, "consulta online");
    assert.match(result.decision.suggestedReply, /R\$ 500/);
  }
});

test("a question during scheduling is answered without resuming the offer or repeating the introduction", async () => {
  const requests = [];
  const reply = "A clínica fica próxima à estação Pinheiros do metrô.";
  const incoming = "Antes de escolher, qual é a estação de metrô mais próxima?";
  const result = await runOpenAIShadow({
    phone: PHONE, text: incoming, professional: "amanda", procedure: "lifting_facial",
    recentConversation: [{ role: "assistant", source: "bruna", text: "Quais dias e horários funcionam para você?" }],
    replyContract: { owner: "bruna", stage: "consideration", risk: "green", allowedResponseKind: "direct_answer",
      maxQuestions: 0, maxLinks: 0, allowCta: false, unresolvedIntents: ["location"] },
  }, {
    env: { OPENAI_API_KEY: "synthetic", BRUNA_CONVERSION_EXPERIENCE_V1: "1" }, logImpl: () => {},
    fetchImpl: async (_url, options) => {
      requests.push(readBrunaUserInput(JSON.parse(options.body).input));
      return Response.json(validResponse(validDecision({ procedure: "lifting_facial",
        suggestedReply: requests.length === 1 ? "Como posso te ajudar?" : reply })));
    },
  });
  assert.equal(requests.length, 2);
  assert.equal(requests[1].currentMessage, incoming);
  assert.equal(requests[1].continuityRevision.styleFailure, "pergunta_ja_informada");
  assert.equal(result.decision.suggestedReply, reply);
});

test("inference telemetry records all initial and revised usage once, including a rejected revision", async () => {
  for (const revisionOutcome of ["accepted", "invalid", "incomplete", "http", "timeout", "network", "json"]) {
    const logs = [];
    let calls = 0;
    const initial = validResponse(validDecision({ replyCode: "AMANDA-CONSULTA-INFO-01", replyWording: "contextual",
      procedure: "lifting_facial", suggestedReply: "A consulta presencial custa R$ 500. Posso verificar horários?" }));
    const revised = validResponse(validDecision({ replyCode: "AMANDA-CONSULTA-INFO-01", replyWording: "contextual",
      procedure: "lifting_facial", suggestedReply: "A consulta presencial custa R$ 500. Seguimos sem ver horários agora." }));
    revised.usage = { input_tokens: 100, output_tokens: 200, total_tokens: 300,
      input_tokens_details: { cached_tokens: 80 }, output_tokens_details: { reasoning_tokens: 150 } };
    if (revisionOutcome === "invalid") revised.output[0].content[0].text = "{}";
    if (revisionOutcome === "incomplete") revised.status = "incomplete";
    const result = await runOpenAIShadow({ phone: PHONE, text: "Pode sim. Não quero ver horários agora.",
      recentConversation: [{ role: "assistant", source: "bruna", text: "Posso te passar o valor da consulta presencial?" }],
      replyContract: { experienceVersion: "bruna-conversion-v1", allowedResponseKind: "direct_answer", allowedCtaTypes: [],
        allowCta: false, maxQuestions: 1, maxLinks: 0, owner: "bruna", risk: "green", unresolvedIntents: ["consultation_information"] } },
    { env: { OPENAI_API_KEY: "test-key", BRUNA_CONVERSION_EXPERIENCE_V1: "true" }, logImpl: value => logs.push(value),
      fetchImpl: async () => {
        calls++;
        if (calls === 1) return Response.json(initial);
        if (revisionOutcome === "http") return new Response("rejected", { status: 429 });
        if (["timeout", "network"].includes(revisionOutcome)) {
          const error = new Error("private failure detail");
          error.name = revisionOutcome === "timeout" ? "AbortError" : "Error";
          throw error;
        }
        if (revisionOutcome === "json") return new Response("invalid json", { status: 200 });
        return Response.json(revised);
      } });
    assert.equal(calls, 2, revisionOutcome);
    assert.equal(logs.length, 1, revisionOutcome);
    assert.equal(result.decision.route, revisionOutcome === "accepted" ? "standard_reply" : "human_review");
    const execution = logs[0].fields.aiExecution;
    assert.equal(execution.attemptCount, 2);
    const bothReported = ["accepted", "invalid", "incomplete"].includes(revisionOutcome);
    assert.equal(execution.usageCoverage, bothReported ? "complete" : "partial");
    assert.equal(execution.knownUsage.total_tokens, bothReported ? 330 : 30);
    assert.equal(execution.unknownAttempts, bothReported ? 0 : 1);
    assert.equal(execution.attempts[1].outcome, { accepted: "completed", invalid: "invalid_response", incomplete: "incomplete_response",
      http: "http_error", timeout: "timeout", network: "request_failed", json: "invalid_response" }[revisionOutcome]);
    assert.doesNotMatch(JSON.stringify(logs), /test-key|private failure|Posso verificar|5511961957144/);
  }
});

test("initial failures retain observed usage and distinguish unknown usage without retrying", async () => {
  for (const outcome of ["incomplete", "invalid", "timeout", "http", "json"]) {
    const logs = [];
    let calls = 0;
    const result = await runOpenAIShadow({ phone: PHONE, text: "Endereço?" }, {
      env: { OPENAI_API_KEY: "test-key" }, logImpl: value => logs.push(value),
      fetchImpl: async () => {
        calls++;
        if (outcome === "timeout") throw Object.assign(new Error("private"), { name: "AbortError" });
        if (outcome === "http") return new Response("private", { status: 503 });
        if (outcome === "json") return new Response("private", { status: 200 });
        const response = validResponse();
        if (outcome === "incomplete") response.status = "incomplete";
        else response.output[0].content[0].text = "{}";
        return Response.json(response);
      },
    });
    assert.equal(calls, 1);
    assert.equal(result.status, "failed");
    assert.equal(logs.length, 1);
    const execution = logs[0].fields.aiExecution;
    assert.equal(execution.usageCoverage, ["incomplete", "invalid"].includes(outcome) ? "complete" : "unknown");
    assert.equal(execution.knownUsage?.total_tokens ?? null, ["incomplete", "invalid"].includes(outcome) ? 30 : null);
  }
});

test("the shared inference adapter emits once without a webhook and telemetry failure has no behavioral effect", async () => {
  for (const failLogging of [false, true, "async"]) {
    let calls = 0, logs = 0;
    const result = await runOpenAIShadow({ phone: PHONE, text: "Endereço?" }, {
      env: { OPENAI_API_KEY: "test-key" }, fetchImpl: async () => { calls++; return Response.json(validResponse()); },
      logImpl: () => { logs++; if (failLogging === "async") return Promise.reject(new Error("logger failed")); if (failLogging) throw new Error("logger failed"); },
    });
    assert.equal(result.status, "completed");
    assert.equal(calls, 1);
    assert.equal(logs, 1);
  }
});

test("a safe acknowledgement of declined hours needs no revision even after twelve seconds", async () => {
  const realNow = Date.now;
  try {
    for (const safe of [true,false]) {
      let elapsed=0,calls=0;
      Date.now=()=>100000+elapsed;
      const body = safe ? "A consulta presencial custa R$ 500. Seguimos sem ver horários agora." : "A consulta presencial custa R$ 500. Posso verificar horários?";
      const result=await runOpenAIShadow({phone:PHONE,text:"Pode sim. Não quero ver horários agora.",
        recentConversation:[{role:"assistant",source:"bruna",text:"Posso te passar o valor da consulta presencial?"}],
        replyContract:{experienceVersion:"bruna-conversion-v1",allowedResponseKind:"direct_answer",allowedCtaTypes:[],allowCta:false,maxQuestions:1,maxLinks:0,owner:"bruna",risk:"green",unresolvedIntents:["consultation_information"]}},
        {env:{OPENAI_API_KEY:"test-key",BRUNA_CONVERSION_EXPERIENCE_V1:"true"},fetchImpl:async()=>{
          calls++;elapsed=12001;return Response.json(validResponse(validDecision({replyCode:"AMANDA-CONSULTA-INFO-01",replyWording:"contextual",procedure:"lifting_facial",suggestedReply:body})));
        }});
      assert.equal(calls,1);
      assert.equal(result.decision.route,safe?"standard_reply":"human_review",JSON.stringify(result));
      assert.equal(result.decision.suggestedReply,safe?body:"");
    }
  } finally {Date.now=realNow;}
});

test("every model reply loads the scoped full transcript without enlarging operational history", async () => {
  let payload, request;
  const turns = Array.from({ length: 80 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", source: i % 2 ? "human" : "patient",
    text: `Mensagem ${i}`, eventId: `history-${i}`, at: new Date(Date.UTC(2026, 8, 1, 0, i)).toISOString() }));
  turns[1].text = "Contexto anterior. ".repeat(130) + "CORREÇÃO IMPORTANTE NO MEIO" + " Continuação. ".repeat(130);
  await runOpenAIShadow({ phone: PHONE, opportunityId: "synthetic-opp", professional: "amanda", text: "Quanto custa a consulta?",
    recentConversation: turns.slice(-32) }, { env: { OPENAI_API_KEY: "test-key", WHATSAPP_FULL_HISTORY_ENABLED: "true" },
    getDurableConversationContextImpl: async identity => { request = identity; return { status: "completed", historyMode: "full", turns, coverage: { availableTurns: 80 } }; },
    fetchImpl: async (_url, options) => { payload = readBrunaUserInput(JSON.parse(options.body).input); return Response.json(validResponse()); } });
  assert.deepEqual(request, { phone: PHONE, opportunityId: "synthetic-opp", professional: "amanda", historyMode: "full" });
  assert.equal(payload.fullConversation.turns.length, 80);
  assert.equal(payload.fullConversation.turns[1].text, turns[1].text.trim());
  assert.equal(payload.fullConversation.coverage.status, "all_available");
  assert.equal(payload.recentConversation.length, 32);
  assert.equal(JSON.stringify(payload).includes(PHONE), false);
});

test("a missing full source is declared and does not erase the latest human correction", async () => {
  let payload;
  await runOpenAIShadow({ phone: PHONE, text: "Obrigada", recentConversation: [{ role: "assistant", source: "human", text: "Corrigido pela equipe", eventId: "fresh" }] },
    { env: { OPENAI_API_KEY: "test-key", WHATSAPP_FULL_HISTORY_ENABLED: "true" }, getDurableConversationContextImpl: async () => { throw new Error("Unavailable"); },
      fetchImpl: async (_url, options) => { payload = readBrunaUserInput(JSON.parse(options.body).input); return Response.json(validResponse()); } });
  assert.equal(payload.fullConversation.coverage.status, "partial");
  assert.equal(payload.fullConversation.turns.at(-1).text, "Corrigido pela equipe");
});

test("history retrieval consumes the existing model deadline instead of adding a second deadline", async () => {
  const realNow = Date.now;
  let elapsed = 0;
  const logs = [];
  try {
    Date.now = () => 100000 + elapsed;
    const result = await runOpenAIShadow({ phone: PHONE, text: "Endereço?" }, { env: { OPENAI_API_KEY: "test-key", WHATSAPP_FULL_HISTORY_ENABLED: "true" },
      getDurableConversationContextImpl: async () => { elapsed = 20001; return { status: "failed" }; },
      fetchImpl: () => { throw new Error("No model request after deadline"); }, logImpl: value => logs.push(value) });
    assert.equal(result.status, "failed");
    assert.equal(result.errorCode, "timeout");
    assert.equal(logs.length, 1);
    assert.equal(logs[0].fields.aiExecution.attemptCount, 0);
    assert.equal(logs[0].fields.aiExecution.usageCoverage, "not_requested");
    assert.equal(logs[0].fields.aiExecution.knownUsage, null);
  } finally { Date.now = realNow; }
});

test("full-history reads are default-off and never activated in deploy previews", async () => {
  for (const env of [{ OPENAI_API_KEY: "test" }, { OPENAI_API_KEY: "test", WHATSAPP_FULL_HISTORY_ENABLED: "true", CONTEXT: "deploy-preview" }]) {
    let payload;
    await runOpenAIShadow({ phone: PHONE, opportunityId: "synthetic", professional: "amanda", text: "Endereço?" }, { env,
      getDurableConversationContextImpl: () => { throw new Error("Should not read private ledger"); },
      fetchImpl: async (_url, options) => { payload = readBrunaUserInput(JSON.parse(options.body).input); return Response.json(validResponse()); } });
    assert.equal(payload.fullConversation.coverage.reason, "full_history_disabled");
  }
});

test("only active mode may mutate an appointment from an inbound reply", () => {
  assert.equal(isAutomatedAppointmentMutationEnabled("active"), true);
  assert.equal(isAutomatedAppointmentMutationEnabled("shadow"), false);
  assert.equal(isAutomatedAppointmentMutationEnabled("off"), false);
  assert.equal(isAutomatedAppointmentMutationEnabled("unexpected"), false);
});

function validDecision(overrides = {}) {
  return {
    route: "standard_reply",
    confidence: "high",
    automaticAllowed: true,
    urgent: false,
    professional: "amanda",
    procedure: "blefaroplastia",
    replyCode: "",
    suggestedReply: "Ola! Posso ajudar com sua avaliacao. Qual periodo prefere?",
    reviewReason: "",
    conversationState: {
      activeTopic: "blefaroplastia",
      patientAct: "question",
      refersToEventId: "",
      lastClinicQuestion: "",
      lastClinicOffer: "",
      unresolvedQuestions: [],
      factsAlreadyProvided: [],
      owner: "bruna",
      nextExpectedAction: "responder a paciente",
      ambiguity: "",
      contextConfidence: "high",
    },
    ...overrides,
  };
}

test("context clarification is normalized as a safe high-confidence question", () => {
  const guarded = applyContextClarificationGuard(
    validDecision({
      confidence: "low",
      automaticAllowed: false,
      replyCode: "CONTEXT-CLARIFY-01",
      suggestedReply:
        "Quando você diz que já fez, foi a lipo de papada ou a cervicoplastia?",
      reviewReason: "context_clarification:procedimento_anterior",
    }),
  );

  assert.equal(guarded.route, "standard_reply");
  assert.equal(guarded.confidence, "high");
  assert.equal(guarded.automaticAllowed, true);
  assert.equal(guarded.replyCode, "CONTEXT-CLARIFY-01");
});

test("invalid context clarification fails closed", () => {
  const guarded = applyContextClarificationGuard(
    validDecision({
      confidence: "low",
      automaticAllowed: false,
      replyCode: "CONTEXT-CLARIFY-01",
      suggestedReply: "Não entendi.",
      reviewReason: "context_clarification:sentido",
    }),
  );

  assert.equal(guarded.route, "human_review");
  assert.equal(guarded.automaticAllowed, false);
  assert.equal(guarded.suggestedReply, "");
});

test("context clarification never clears a clinical urgency", () => {
  const decision = validDecision({
    urgent: true,
    replyCode: "CONTEXT-CLARIFY-01",
    suggestedReply: "Você está com falta de ar agora?",
    reviewReason: "context_clarification:sintoma_atual",
  });

  assert.deepEqual(applyContextClarificationGuard(decision), decision);
});

test("context reopen is normalized only for a concrete automatic reply", () => {
  const guarded = applyContextReopenGuard(
    validDecision({
      confidence: "medium",
      automaticAllowed: false,
      replyCode: "CONTEXT-REOPEN-01",
      suggestedReply:
        "Sim, realizamos cervicoplastia em ambiente hospitalar, com anestesista e equipe cirúrgica.",
      reviewReason: "context_reopen:cervicoplastia",
    }),
  );

  assert.equal(guarded.route, "standard_reply");
  assert.equal(guarded.confidence, "high");
  assert.equal(guarded.automaticAllowed, true);
  assert.equal(guarded.replyCode, "CONTEXT-REOPEN-01");
});

test("invalid context reopen fails closed", () => {
  const guarded = applyContextReopenGuard(
    validDecision({
      route: "ignore",
      replyCode: "CONTEXT-REOPEN-01",
      suggestedReply: "",
      reviewReason: "context_reopen:missing_reply",
    }),
  );

  assert.equal(guarded.route, "human_review");
  assert.equal(guarded.automaticAllowed, false);
  assert.equal(guarded.suggestedReply, "");
});

test("context reopen never clears a clinical urgency", () => {
  const decision = validDecision({
    urgent: true,
    replyCode: "CONTEXT-REOPEN-01",
    reviewReason: "context_reopen:urgent_symptom",
  });

  assert.deepEqual(applyContextReopenGuard(decision), decision);
});

test("context continuation fulfills an accepted information offer without a new question", () => {
  const guarded = applyContextContinuationGuard(
    validDecision({
      confidence: "medium",
      automaticAllowed: false,
      replyCode: "CONTEXT-CONTINUE-01",
      suggestedReply:
        "Na consulta, a Dra. Amanda entende seus objetivos, avalia o rosto e o pescoço e explica possibilidades, limites e recuperação.",
      reviewReason: "context_continue:consulta",
    }),
    { enabled: true },
  );

  assert.equal(guarded.route, "standard_reply");
  assert.equal(guarded.confidence, "high");
  assert.equal(guarded.automaticAllowed, true);
  assert.equal(guarded.replyCode, "CONTEXT-CONTINUE-01");
});

test("context continuation permits one useful question inside its bounded candidate", () => {
  const decision = validDecision({replyCode:'CONTEXT-CONTINUE-01',
    suggestedReply:'Na avaliação, a Dra. Amanda entende seus objetivos. A dúvida de vocês é sobre a consulta presencial ou online?'});
  const guarded=applyContextContinuationGuard(decision,{enabled:true});
  assert.equal(guarded.route,'standard_reply');
  assert.equal(guarded.suggestedReply,decision.suggestedReply);
});

test("context continuation fails closed outside the bounded candidate or with multiple questions", () => {
  const decision = validDecision({
    replyCode: "CONTEXT-CONTINUE-01",
    suggestedReply:
      "Na consulta, a Dra. Amanda entende seus objetivos. Quer ver horários? Qual dia prefere?",
    reviewReason: "context_continue:consulta",
  });

  assert.equal(
    applyContextContinuationGuard(decision).route,
    "human_review",
  );
  assert.equal(
    applyContextContinuationGuard(decision, { enabled: true })
      .suggestedReply,
    "",
  );
});

test("context continuation never clears a clinical urgency", () => {
  const decision = validDecision({
    urgent: true,
    replyCode: "CONTEXT-CONTINUE-01",
    reviewReason: "context_continue:postop",
  });

  assert.deepEqual(
    applyContextContinuationGuard(decision, { enabled: true }),
    decision,
  );
});

test("returning-patient guard removes a repeated Bruna introduction", () => {
  const guarded = applyReturningPatientReplyGuard(
    validDecision({
      suggestedReply:
        "Olá, Ana! Eu sou a Bruna, assistente da Clínica LIV Faria Lima. Como posso ajudar?",
    }),
    {
      knownPatient: true,
      state: "former_patient",
    },
  );

  assert.match(
    guarded.suggestedReply,
    /Que bom falar com você novamente/i,
  );
  assert.doesNotMatch(
    guarded.suggestedReply,
    /Eu sou a Bruna/i,
  );
});

test("continuity guard removes a repeated Bruna introduction from an engaged lead", () => {
  const guarded = applyReturningPatientReplyGuard(
    validDecision({
      suggestedReply:
        "Boa noite, Vera! Eu sou a Bruna, assistente da Clínica LIV Faria Lima. Entendi que a flacidez aparece no pescoço e nos braços.",
    }),
    { knownPatient: false, state: "engaged_lead" },
    {
      recentConversation: [
        {
          role: "assistant",
          source: "bruna",
          text: "O que você gostaria de entender primeiro?",
        },
      ],
    },
  );

  assert.equal(
    guarded.suggestedReply,
    "Boa noite, Vera! Entendi que a flacidez aparece no pescoço e nos braços.",
  );
  assert.doesNotMatch(guarded.suggestedReply, /Eu sou a Bruna/i);
  assert.doesNotMatch(guarded.suggestedReply, /novamente/i);
});

test("conversion guard avoids repeating the patient name in an ongoing exchange but permits it after a long pause", () => {
  const recentConversation = [{
    role: "assistant",
    source: "bruna",
    text: "Olá, Vera! Posso te orientar sobre lifting cervical.",
  }];
  const response = validResponse(
    validDecision({
      suggestedReply:
        "Olá, Vera! Entendo que a flacidez no pescoço seja sua principal dúvida.",
    }),
  );
  const current = parseOpenAIShadowResponse(response, "fallback-model", {
    patientProfileName: "Vera",
    hasConversationHistory: true,
    recentConversation,
    conversionExperienceEnabled: true,
  });
  const disabled = parseOpenAIShadowResponse(response, "fallback-model", {
    patientProfileName: "Vera",
    hasConversationHistory: true,
    recentConversation,
    conversionExperienceEnabled: false,
  });
  const afterPause = parseOpenAIShadowResponse(response, "fallback-model", {
    patientProfileName: "Vera",
    hasConversationHistory: true,
    recentConversation: [{
      ...recentConversation[0],
      at: "2026-08-29T01:00:00-03:00",
    }],
    conversionExperienceEnabled: true,
  });

  assert.equal(
    current.decision.suggestedReply,
    "Entendo que a flacidez no pescoço seja sua principal dúvida.",
  );
  assert.match(disabled.decision.suggestedReply, /^Olá, Vera!/);
  assert.match(afterPause.decision.suggestedReply, /^Olá, Vera!/);
});

test("known prior interaction removes a repeated introduction without conversation memory", () => {
  const guarded = applyReturningPatientReplyGuard(
    validDecision({
      suggestedReply:
        "Olá, Isabel! Eu sou a Bruna, assistente da Clínica LIV Faria Lima. Claro, posso explicar melhor.",
    }),
    { knownPatient: false, state: "engaged_lead" },
    { priorInteractionKnown: true },
  );

  assert.equal(
    guarded.suggestedReply,
    "Olá, Isabel! Claro, posso explicar melhor.",
  );
});

test("answered discovery guard removes a generic question already answered by the patient", () => {
  const guarded = applyAnsweredDiscoveryQuestionGuard(
    validDecision({
      suggestedReply:
        "Entendo que essas mudanças no pescoço e nos braços possam incomodar. Posso te orientar sobre a cervicoplastia e também conversar sobre a região dos braços. A Dra. Amanda pode avaliar as duas regiões com cuidado. O que você gostaria de entender primeiro?",
    }),
    {
      currentMessage: "Boa noite! Tenho flacidez no pescoço e nos braços.",
      recentConversation: [
        {
          role: "assistant",
          source: "bruna",
          text: "O que você gostaria de entender primeiro sobre lifting cervical?",
        },
      ],
    },
  );

  assert.equal(
    guarded.suggestedReply,
    "Entendo que essas mudanças no pescoço e nos braços possam incomodar. A Dra. Amanda pode avaliar as duas regiões com cuidado.",
  );
});

test("response parser applies continuity protections together", () => {
  const parsed = parseOpenAIShadowResponse(
    validResponse(
      validDecision({
        suggestedReply:
          "Olá, Vera! Eu sou a Bruna, assistente da Clínica LIV Faria Lima. Entendo que essas mudanças no pescoço e nos braços possam incomodar. Posso te orientar sobre a cervicoplastia e também conversar sobre a região dos braços. A Dra. Amanda pode avaliar as duas regiões com cuidado. O que você gostaria de entender primeiro?",
      }),
    ),
    "fallback-model",
    {
      currentMessage: "Tenho flacidez no pescoço e nos braços.",
      recentConversation: [
        {
          role: "assistant",
          source: "bruna",
          text: "O que você gostaria de entender primeiro sobre lifting cervical?",
        },
      ],
      patientRelationship: {
        knownPatient: false,
        state: "engaged_lead",
      },
    },
  );

  assert.equal(parsed.status, "completed");
  assert.equal(
    parsed.decision.suggestedReply,
    "Olá, Vera! Entendo que essas mudanças no pescoço e nos braços possam incomodar. A Dra. Amanda pode avaliar as duas regiões com cuidado.",
  );
});

test("answered discovery guard preserves a specific advancing question", () => {
  const decision = validDecision({
    suggestedReply:
      "A Dra. Amanda pode avaliar as duas regiões no mesmo atendimento. Quer que eu explique como funciona essa avaliação?",
  });
  const guarded = applyAnsweredDiscoveryQuestionGuard(decision, {
    currentMessage: "Tenho flacidez no pescoço e nos braços.",
    priorInteractionKnown: true,
  });

  assert.deepEqual(guarded, decision);
});

test("first acquisition reply always starts with a human greeting and Bruna introduction", () => {
  const guarded = applyFirstReplyGreetingGuard(
    validDecision({
      suggestedReply:
        "Eu sou a Bruna, assistente da Clínica LIV Faria Lima. O lifting facial reposiciona tecidos da face e do pescoço.",
    }),
    {
      patientProfileName: "Rosana Macedo",
      recentConversation: [],
      patientRelationship: { knownPatient: false, state: "new_lead" },
    },
  );

  assert.equal(
    guarded.suggestedReply,
    "Olá, Rosana! Eu sou a Bruna, assistente da Clínica LIV Faria Lima. O lifting facial reposiciona tecidos da face e do pescoço.",
  );
});

test("first acquisition reply inserts the introduction when the model omits it", () => {
  const guarded = applyFirstReplyGreetingGuard(
    validDecision({
      suggestedReply: "Oi! Posso te orientar sobre o lifting facial.",
    }),
    {
      patientProfileName: "SVS",
      recentConversation: [],
      patientRelationship: { knownPatient: false, state: "new_lead" },
    },
  );

  assert.equal(
    guarded.suggestedReply,
    "Olá! Eu sou a Bruna, assistente da Clínica LIV Faria Lima. Posso te orientar sobre o lifting facial. Como posso te chamar?",
  );
  assert.doesNotMatch(guarded.suggestedReply, /Olá, SVS/i);
});

test("known patient receives a greeting without a new-lead introduction", () => {
  const guarded = applyFirstReplyGreetingGuard(
    validDecision({
      suggestedReply: "Claro, vou te ajudar com isso.",
    }),
    {
      patientProfileName: "Mônica Mussolino",
      recentConversation: [],
      patientRelationship: { knownPatient: true, state: "former_patient" },
    },
  );

  assert.equal(
    guarded.suggestedReply,
    "Olá, Mônica! Claro, vou te ajudar com isso.",
  );
  assert.doesNotMatch(guarded.suggestedReply, /Eu sou a Bruna/i);
});

test("greeting guard does not repeat the greeting in an ongoing conversation", () => {
  const decision = validDecision({
    suggestedReply: "Claro, posso explicar melhor.",
  });
  const guarded = applyFirstReplyGreetingGuard(decision, {
    patientProfileName: "Rosana",
    recentConversation: [
      { role: "assistant", source: "bruna", text: "Olá, Rosana!" },
    ],
    patientRelationship: { knownPatient: false, state: "engaged_lead" },
  });

  assert.deepEqual(guarded, decision);
});

test("known prior interaction prevents a repeated introduction when conversation memory is unavailable", () => {
  const decision = validDecision({
    suggestedReply:
      "Entendo. Posso te fazer uma pergunta para compreender melhor?",
  });
  const guarded = applyFirstReplyGreetingGuard(decision, {
    patientProfileName: "Isabel",
    recentConversation: [],
    patientRelationship: { knownPatient: false, state: "engaged_lead" },
    priorInteractionKnown: true,
  });

  assert.deepEqual(guarded, decision);
});

for (const scenario of [
  {id:'address_clarification',text:'Onde fica a clínica?',code:'CONTEXT-CLARIFY-01',maxQuestions:0,
    body:'A clínica fica na Rua Pais Leme, 215, em Pinheiros. Você vem de carro ou de transporte público?'},
  {id:'specific_recovery',text:'E a recuperação?',code:'CONTEXT-CLARIFY-01',maxQuestions:1,
    body:'Você quer saber sobre a recuperação em casa ou sobre a volta ao trabalho?'},
  {id:'accepted_information_question',text:'Sim, pode explicar.',code:'CONTEXT-CONTINUE-01',maxQuestions:0,
    body:'Na avaliação, a Dra. Amanda conversa sobre os objetivos e examina a região. A dúvida de vocês é sobre consulta presencial ou online?'},
  {id:'optional_explanation',text:'Não entendi a parte da avaliação.',code:'',maxQuestions:0,
    body:'Na avaliação, a Dra. Amanda conversa sobre o objetivo e examina a região. Se quiser, posso explicar essa etapa com mais detalhes.'},
]) {
  test(`effective semantic contract avoids a style-only inference: ${scenario.id}`,async()=>{
    let calls=0;
    const decision=validDecision({procedure:'lipo_papada',replyCode:scenario.code,replyWording:'contextual',suggestedReply:scenario.body});
    const result=await runOpenAIShadow({phone:PHONE,text:scenario.text,procedure:'lipo_papada',
      recentConversation:[{role:'assistant',source:'bruna',text:'Posso explicar como funciona a avaliação.'}],
      policyHints:{humanContextContinuationCandidate:scenario.code==='CONTEXT-CONTINUE-01'},
      replyContract:{experienceVersion:'bruna-conversion-v1',owner:'bruna',risk:'green',allowedResponseKind:'direct_answer',
        maxQuestions:scenario.maxQuestions,maxLinks:0,allowCta:false,allowedCtaTypes:[],allowAppointmentConfirmation:false},
    },{env:{OPENAI_API_KEY:'test-key',BRUNA_CONVERSION_EXPERIENCE_V1:'true'},logImpl:()=>{},
      fetchImpl:async()=>{calls++;return Response.json(validResponse(decision));}});
    assert.equal(calls,1,JSON.stringify(result));
    assert.equal(result.decision.route,'standard_reply');
    assert.equal(result.decision.suggestedReply,scenario.body);
  });
}

test('a necessary style revision receives the same effective clarification contract',async()=>{
  let calls=0;
  const body='A clínica fica na Rua Pais Leme, 215, em Pinheiros. Você vem de carro ou de transporte público?';
  const result=await runOpenAIShadow({phone:PHONE,text:'Onde fica a clínica?',
    recentConversation:[{role:'assistant',source:'bruna',text:'Como posso ajudar?'}],
    replyContract:{experienceVersion:'bruna-conversion-v1',owner:'bruna',risk:'green',allowedResponseKind:'direct_answer',
      maxQuestions:0,maxLinks:0,allowCta:false,allowedCtaTypes:[]}},
    {env:{OPENAI_API_KEY:'test-key',BRUNA_CONVERSION_EXPERIENCE_V1:'true'},logImpl:()=>{},
      fetchImpl:async(_url,options)=>{
        calls++;
        if(calls===2) {
          const revision=readBrunaUserInput(JSON.parse(options.body).input).continuityRevision;
          assert.equal(revision.styleFailure,'too_many_links_for_context');
          assert.equal(revision.replyContract.maxQuestions,1);
          assert.equal(revision.replyContract.maxLinks,0);
          assert.equal(revision.replyContract.informationalContinuationAllowed,true);
        }
        return Response.json(validResponse(validDecision({replyCode:'CONTEXT-CLARIFY-01',replyWording:'contextual',
          suggestedReply:body+(calls===1?' https://draamandaschroeder.com.br/contato/':'')})));
      }});
  assert.equal(calls,2);assert.equal(result.decision.route,'standard_reply');
  assert.equal(result.decision.suggestedReply,body);
});

test('semantic style review cannot grant an informational offer while a human obligation is pending',async()=>{
  let calls=0;
  const body='Na avaliação, a Dra. Amanda conversa sobre os objetivos. Se quiser, posso explicar essa etapa.';
  const result=await runOpenAIShadow({phone:PHONE,text:'Como funciona?',hasPendingHumanObligation:true,
    recentConversation:[{role:'assistant',source:'equipe_humana',text:'Estou conferindo a informação.'}],
    replyContract:{experienceVersion:'bruna-conversion-v1',owner:'bruna',risk:'green',allowedResponseKind:'direct_answer',
      maxQuestions:0,maxLinks:0,allowCta:false,allowedCtaTypes:[]}},
    {env:{OPENAI_API_KEY:'test-key',BRUNA_CONVERSION_EXPERIENCE_V1:'true'},logImpl:()=>{},
      fetchImpl:async()=>{calls++;return Response.json(validResponse(validDecision({replyWording:'contextual',suggestedReply:body})));}});
  assert.equal(calls,2);assert.equal(result.decision.route,'human_review');
  assert.equal(result.decision.suggestedReply,'');
  assert.equal(result.decision.reviewReason,'cta_not_allowed_for_context');
});

function validResponse(decision = validDecision()) {
  return {
    model: "test-model",
    output: [
      {
        type: "message",
        content: [
          {
            type: "output_text",
            text: JSON.stringify(decision),
          },
        ],
      },
    ],
    usage: {
      input_tokens: 10,
      output_tokens: 20,
      total_tokens: 30,
    },
  };
}

test("a deterministic copy remains only a guide until the semantic decision confirms its code", () => {
  const deterministic = {
    status: "completed",
    decision: validDecision({
      replyCode: "SURGICAL-PRICE-INITIAL-01",
      suggestedReply: "Texto institucional aprovado.",
    }),
  };
  const confirmed = {
    status: "completed",
    decision: validDecision({
      replyCode: "SURGICAL-PRICE-INITIAL-01",
      suggestedReply: "A pergunta é sobre valor cirúrgico.",
    }),
  };
  const disagreed = {
    status: "completed",
    decision: validDecision({
      replyCode: "CONTEXT-CLARIFY-01",
      suggestedReply: "Você quer saber o valor da consulta ou da cirurgia?",
    }),
  };

  assert.equal(
    semanticDecisionConfirmsDeterministicReply(confirmed, deterministic),
    true,
  );
  assert.equal(
    semanticDecisionConfirmsDeterministicReply(disagreed, deterministic),
    false,
  );
  assert.equal(
    semanticDecisionConfirmsDeterministicReply(
      {
        status: "completed",
        decision: validDecision({
          professional: "daniel",
          replyCode: "SURGICAL-PRICE-INITIAL-01",
        }),
      },
      deterministic,
    ),
    false,
  );
  assert.equal(
    semanticDecisionConfirmsDeterministicReply(
      {
        status: "completed",
        decision: validDecision({
          procedure: "lifting_facial",
          replyCode: "SURGICAL-PRICE-INITIAL-01",
        }),
      },
      deterministic,
    ),
    false,
  );
});

test("missing configuration is skipped without throwing", async () => {
  const result = await runOpenAIShadow(
    { phone: PHONE, text: "Ola", platform: "Google" },
    { env: {} },
  );

  assert.deepEqual(result, {
    status: "skipped",
    errorCode: "configuration_missing",
  });
});

test("recognizes the current site WhatsApp reference as a website visit", () => {
  const attribution = classifyAttribution(
    {},
    {},
    "Olá, vim pela página da Dra. Amanda.\n\nReferência: Blefaroplastia",
  );

  assert.equal(attribution.platform, "Orgânico/Conteúdo");
  assert.equal(attribution.referenceCategory, "site_page");
  assert.equal(attribution.reference, "Blefaroplastia");
});

test("recognizes the stable organic SITE reference created by every page", () => {
  const attribution = classifyAttribution(
    {},
    {},
    "Olá, vim pelo site.\n\nRef. SITE-lifting-facial",
  );

  assert.equal(attribution.platform, "Orgânico/Conteúdo");
  assert.equal(attribution.referenceCategory, "site_page");
  assert.equal(attribution.reference, "SITE-lifting-facial");
});

test("recognizes Google Ads without exposing a click ID before consent", () => {
  const attribution = classifyAttribution(
    {},
    {},
    "Olá, gostaria de uma avaliação.\n\nRef. G26ADS-lifting-facial",
  );

  assert.equal(attribution.platform, "Google");
  assert.equal(attribution.referenceCategory, "google_coded");
  assert.equal(attribution.reference, "G26ADS-lifting-facial");
  assert.deepEqual(attribution.clickIds, {});
});

test("recognizes a complete Meta site journey with creative and page codes", () => {
  const attribution = classifyAttribution(
    {},
    {},
    "Olá, gostaria de saber mais.\n\nRef. M26O01W-DbHKuWfGP_N-OT02",
  );

  assert.equal(attribution.platform, "Meta");
  assert.equal(attribution.referenceCategory, "meta_coded");
  assert.equal(attribution.reference, "M26O01W-DbHKuWfGP_N-OT02");
});

test("recognizes the exact M26F02S site journey used by the active campaign", () => {
  const attribution = classifyAttribution(
    {},
    {},
    "OlÃ¡, gostaria de saber mais.\n\nRef. M26F02S-avaliacao-facial",
  );

  assert.equal(attribution.platform, "Meta");
  assert.equal(attribution.referenceCategory, "meta_coded");
  assert.equal(attribution.reference, "M26F02S-avaliacao-facial");
  assert.equal(attribution.fallbackReason, "");
  assert.deepEqual(attribution.clickIds, {});
});

test("distinguishes the cervical direct and site references before persistence", () => {
  const direct = classifyAttribution(
    {},
    {},
    "Olá! Quero saber sobre lifting cervical. Ref. M26C01W-C07H01",
  );
  const site = classifyAttribution(
    {},
    {},
    "Olá! Vim pelo site. Ref. M26C02S-C07H01-lifting-cervical",
  );

  assert.equal(direct.platform, "Meta");
  assert.equal(direct.referenceCategory, "meta_coded");
  assert.equal(direct.reference, "M26C01W-C07H01");
  assert.equal(site.platform, "Meta");
  assert.equal(site.referenceCategory, "meta_coded");
  assert.equal(site.reference, "M26C02S-C07H01-lifting-cervical");
});

test("resolved journey enriches the lead contract without exposing its token", async () => {
  const claimantId = `C1_${"a".repeat(43)}`;
  const journey = {
    version: 1,
    first_touch: {
      occurred_at: "2026-08-15T10:00:00.000Z",
      origin: "Meta Ads",
      channel: "meta_ads",
      campaign_code: "M26F02S",
      creative_code: "C01H01",
      meta_campaign_id: "120000000000000000",
      meta_adset_id: "120000000000000001",
      meta_ad_id: "120000000000000002",
      page_path: "/avaliacao-facial/",
    },
    last_touch: {
      occurred_at: "2026-08-15T12:00:00.000Z",
      origin: "Acesso direto",
      channel: "direct",
      page_path: "/blefaroplastia/",
    },
    last_non_direct_touch: {
      occurred_at: "2026-08-15T10:00:00.000Z",
      origin: "Meta Ads",
      channel: "meta_ads",
      campaign_code: "M26F02S",
      creative_code: "C01H01",
      meta_campaign_id: "120000000000000000",
      meta_adset_id: "120000000000000001",
      meta_ad_id: "120000000000000002",
      page_path: "/avaliacao-facial/",
    },
    conversion_path: "meta_site_return_whatsapp",
    cta: { page_path: "/blefaroplastia/", location: "final" },
    click_ids: {},
    confidence: "observed",
    fallback_reason: "",
  };
  const resolution = await resolveInboundAttributionJourney(
    `Mensagem\nJID: J1_${"A".repeat(22)}`,
    {
      claimantId,
      resolveImpl: async (_token, options) => {
        assert.equal(options.claimantId, claimantId);
        return journey;
      },
    },
  );
  assert.equal(resolution.status, "resolved");
  const attribution = classifyAttribution(
    {},
    {},
    "Mensagem sem referência",
    resolution.journey,
  );

  assert.equal(attribution.platform, "Meta");
  assert.equal(attribution.referenceCategory, "meta_coded");
  assert.equal(attribution.journey.initialOrigin, "Meta Ads");
  assert.equal(attribution.journey.currentChannel, "direct");
  assert.equal(attribution.journey.initialCampaignCode, "M26F02S");
  assert.equal(attribution.journey.currentCampaignCode, "");
  assert.equal(
    attribution.journey.conversionPath,
    "meta_site_return_whatsapp",
  );
  assert.equal(attribution.journey.landingPage, "/avaliacao-facial/");
  assert.equal(attribution.journey.ctaPage, "/blefaroplastia/");
  assert.equal("token" in attribution.journey, false);
  assert.equal(
    "token" in normalizeResolvedJourneyAttribution(journey),
    false,
  );
});

test("first-touch dimensions never absorb a later paid campaign", () => {
  const journey = {
    version: 1,
    first_touch: {
      occurred_at: "2026-08-15T10:00:00.000Z",
      origin: "Google orgânico",
      channel: "organic_search",
      page_path: "/avaliacao-facial/",
    },
    last_touch: {
      occurred_at: "2026-08-15T12:00:00.000Z",
      origin: "Meta Ads",
      channel: "meta_ads",
      campaign_code: "M26F02S",
      adgroup_code: "ADSET01",
      creative_code: "C01H01",
      meta_campaign_id: "120000000000000000",
      meta_adset_id: "120000000000000001",
      meta_ad_id: "120000000000000002",
      page_path: "/blefaroplastia/",
    },
    last_non_direct_touch: {
      occurred_at: "2026-08-15T12:00:00.000Z",
      origin: "Meta Ads",
      channel: "meta_ads",
      campaign_code: "M26F02S",
      creative_code: "C01H01",
      page_path: "/blefaroplastia/",
    },
    conversion_path: "meta_site_return_whatsapp",
    cta: { page_path: "/blefaroplastia/", location: "hero" },
    confidence: "partial",
  };
  const normalized = normalizeResolvedJourneyAttribution(journey);
  assert.equal(normalized.initialOrigin, "Google orgânico");
  assert.equal(normalized.campaignCode, "");
  assert.equal(normalized.initialCampaignCode, "");
  assert.equal(normalized.initialMetaCampaignId, "");
  assert.equal(normalized.currentOrigin, "Meta Ads");
  assert.equal(normalized.currentCampaignCode, "M26F02S");
  assert.equal(normalized.currentCreativeCode, "C01H01");
  assert.equal(normalized.currentMetaAdsetId, "120000000000000001");
  assert.equal(normalized.currentMetaAdId, "120000000000000002");
  assert.equal(normalized.platform, "Orgânico/Conteúdo");
});

test("full webhook claims J1, strips it, and delivers resolved attribution to Sheets", async () => {
  const environmentKeys = [
    "YCLOUD_WEBHOOK_SECRET",
    "ATTRIBUTION_CLAIM_SECRET",
    "GOOGLE_SHEETS_WEBHOOK_URL",
    "GOOGLE_SHEETS_WEBHOOK_SECRET",
    "OPENAI_API_KEY",
    "WHATSAPP_AUTOMATION_MODE",
    "WHATSAPP_ALERT_NUMBER",
  ];
  const savedEnvironment = Object.fromEntries(
    environmentKeys.map((key) => [key, process.env[key]]),
  );
  const originalFetch = globalThis.fetch;
  const originalLog = console.log;
  const sheetsRequests = [];
  const token = `J1_${"D".repeat(22)}`;
  const eventId = "synthetic-meta-site-event";

  Object.assign(process.env, {
    YCLOUD_WEBHOOK_SECRET: "webhook-test-secret",
    ATTRIBUTION_CLAIM_SECRET:
      "dedicated-attribution-claim-secret-with-adequate-length",
    GOOGLE_SHEETS_WEBHOOK_URL: "https://sheets.example.test/webhook",
    GOOGLE_SHEETS_WEBHOOK_SECRET: "sheets-test-secret",
    WHATSAPP_AUTOMATION_MODE: "off",
  });
  delete process.env.OPENAI_API_KEY;
  delete process.env.WHATSAPP_ALERT_NUMBER;
  console.log = () => {};
  globalThis.fetch = async (url, options) => {
    if (url === process.env.GOOGLE_SHEETS_WEBHOOK_URL) {
      const request = JSON.parse(options.body);
      sheetsRequests.push(request);
      return new Response(JSON.stringify({
        ok: true,
        inserted: true,
        updated: false,
        duplicate: false,
        opportunityId: "opp_v2_amanda_synthetic",
        professional: "amanda",
        routeStatus: "resolved",
        routed: true,
      }), { status: 200 });
    }
    throw new Error(`unexpected destination: ${url}`);
  };

  const journey = {
    version: 1,
    first_touch: {
      occurred_at: "2026-08-15T10:00:00.000Z",
      origin: "Meta Ads",
      channel: "meta_ads",
      campaign_code: "M26F02S",
      adgroup_code: "ADSET01",
      creative_code: "C01H01",
      meta_campaign_id: "120000000000000000",
      meta_adset_id: "120000000000000001",
      meta_ad_id: "120000000000000002",
      page_path: "/avaliacao-facial/",
    },
    last_touch: {
      occurred_at: "2026-08-15T10:03:00.000Z",
      origin: "Meta Ads",
      channel: "meta_ads",
      campaign_code: "M26F02S",
      adgroup_code: "ADSET01",
      creative_code: "C01H01",
      meta_campaign_id: "120000000000000000",
      meta_adset_id: "120000000000000001",
      meta_ad_id: "120000000000000002",
      page_path: "/blefaroplastia/",
    },
    last_non_direct_touch: {
      occurred_at: "2026-08-15T10:03:00.000Z",
      origin: "Meta Ads",
      channel: "meta_ads",
      campaign_code: "M26F02S",
      creative_code: "C01H01",
      page_path: "/blefaroplastia/",
    },
    conversion_path: "meta_site_whatsapp",
    cta: { page_path: "/blefaroplastia/", location: "hero" },
    confidence: "observed",
    fallback_reason: "",
  };

  try {
    const rawBody = JSON.stringify({
      id: eventId,
      type: "whatsapp.inbound_message.received",
      whatsappInboundMessage: {
        id: "synthetic-meta-site-message",
        from: "+5511900000000",
        to: PHONE,
        type: "text",
        customerProfile: { name: "Paciente Teste" },
        text: { body: `Olá, quero uma avaliação.\nJID: ${token}` },
      },
    });
    const timestamp = "1721908800";
    const signature = createHmac(
      "sha256",
      process.env.YCLOUD_WEBHOOK_SECRET,
    ).update(`${timestamp}.${rawBody}`).digest("hex");
    const response = await webhook(
      new Request("http://localhost/api/ycloud/webhook", {
        method: "POST",
        headers: { "YCloud-Signature": `t=${timestamp},s=${signature}` },
        body: rawBody,
      }),
      undefined,
      {
        resolveAttributionImpl: async (receivedToken, options) => {
          assert.equal(receivedToken, token);
          assert.match(options.claimantId, /^C1_[A-Za-z0-9_-]{43}$/);
          assert.equal(options.claimantId.includes(eventId), false);
          return journey;
        },
      },
    );
    assert.equal(response.status, 200);
    const responseBody = await response.json();
    assert.equal(responseBody.emergencyStop, true);
    assert.equal(responseBody.automationMode, "off");
    assert.equal(responseBody.patientMessageSuppressed, true);
    assert.equal(responseBody.appointmentMutationSuppressed, true);
    assert.equal(responseBody.aiShadowQueued, false);
    assert.equal(responseBody.aiActiveQueued, false);
    const append = sheetsRequests.find((request) => request.action === "append_lead");
    assert.ok(append);
    assert.equal(append.lead.text, "Olá, quero uma avaliação.");
    assert.equal(append.lead.reference, "M26F02S-C01H01-avaliacao-facial");
    assert.equal(append.lead.attribution.initialOrigin, "Meta Ads");
    assert.equal(append.lead.attribution.initialCampaignCode, "M26F02S");
    assert.equal(append.lead.attribution.currentCampaignCode, "M26F02S");
    assert.equal(append.lead.attribution.journeyStatus, "resolved");
    assert.equal(JSON.stringify(append.lead).includes(token), false);
  } finally {
    globalThis.fetch = originalFetch;
    console.log = originalLog;
    for (const [key, value] of Object.entries(savedEnvironment)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("a missing journey fails open to the legacy attribution parser", async () => {
  const resolution = await resolveInboundAttributionJourney(
    `Mensagem\nJID: J1_${"B".repeat(22)}`,
    {
      claimantId: `C1_${"b".repeat(43)}`,
      resolveImpl: async () => null,
    },
  );
  assert.equal(resolution.status, "not_found");
  assert.equal(resolution.journey, null);
  const attribution = classifyAttribution(
    {},
    {},
    "Olá. Ref. M26F02S-C01H01",
    resolution.journey,
  );
  assert.equal(attribution.platform, "Meta");
  assert.equal(attribution.referenceCategory, "meta_coded");
});

test("a transport token without an opaque claimant fails closed", async () => {
  let called = false;
  const resolution = await resolveInboundAttributionJourney(
    `Mensagem\nJID: J1_${"C".repeat(22)}`,
    { resolveImpl: async () => { called = true; return {}; } },
  );
  assert.equal(resolution.status, "unavailable");
  assert.equal(resolution.journey, null);
  assert.equal(called, false);
});

test("the transport token is removed before message, bot or Sheets persistence", () => {
  const token = `J1_${"D".repeat(22)}`;
  assert.equal(
    stripAttributionTransportToken(`Quero saber mais.\nJID: ${token}`),
    "Quero saber mais.",
  );
  assert.equal(
    stripAttributionTransportToken(`JID: ${token}\nMensagem personalizada`),
    "Mensagem personalizada",
  );
});

test("uncoded acquisition sources carry an explicit bounded fallback reason", () => {
  assert.equal(
    attributionFallbackReason("meta_uncoded"),
    "meta_referral_without_mapped_code",
  );
  assert.equal(
    attributionFallbackReason("site_uncoded"),
    "site_source_without_campaign_code",
  );
  assert.equal(attributionFallbackReason("meta_coded"), "");
  assert.equal(attributionFallbackReason("unexpected"), "");
});

test("maps known Meta ad IDs to complete campaign references", () => {
  const historical = classifyAttribution(
    {},
    {
      referral: {
        source_type: "ad",
        source_id: "120250469052940627",
      },
    },
    "Olá! Gostaria de saber mais. Ref. M26F01W-C01",
  );
  const currentLifting = classifyAttribution(
    {},
    {
      referral: {
        source_type: "ad",
        source_id: "120251254720680627",
      },
    },
    "Quero saber sobre lifting facial",
  );

  assert.equal(historical.platform, "Meta");
  assert.equal(historical.referenceCategory, "meta_coded");
  assert.equal(historical.reference, "M26F01W-C01H01");
  assert.equal(currentLifting.platform, "Meta");
  assert.equal(currentLifting.referenceCategory, "meta_coded");
  assert.equal(currentLifting.reference, "M26F01W-C06H01");
});

test("maps the cervical WhatsApp and Site Meta ad IDs to distinct routes", () => {
  const direct = classifyAttribution(
    {},
    {
      referral: {
        source_type: "ad",
        source_id: "120251248762170627",
      },
    },
    "Quero entender o lifting cervical",
  );
  const site = classifyAttribution(
    {},
    {
      referral: {
        source_type: "ad",
        source_id: "120251249058760627",
      },
    },
    "Quero entender o lifting cervical",
  );

  assert.equal(direct.referenceCategory, "meta_coded");
  assert.equal(direct.reference, "M26C01W-C07H01");
  assert.equal(site.referenceCategory, "meta_coded");
  assert.equal(site.reference, "M26C02S-C07H01");
});

test("recovers the structured prefill id from a canonical Meta CTA reference", () => {
  assert.equal(
    extractPrefillTemplateId(
      {},
      null,
      {
        platform: "Meta",
        referenceCategory: "meta_coded",
        reference: "M26C01W-C07H01",
      },
    ),
    "procedure_evaluation_v1",
  );
});

test("does not infer a prefill id from an unknown or non-Meta reference", () => {
  assert.equal(
    extractPrefillTemplateId(
      {},
      null,
      {
        platform: "Meta",
        referenceCategory: "meta_coded",
        reference: "M26UNKNOWN-C99H99",
      },
    ),
    "",
  );
  assert.equal(
    extractPrefillTemplateId(
      {},
      null,
      {
        platform: "Google",
        referenceCategory: "google_coded",
        reference: "M26C01W-C07H01",
      },
    ),
    "",
  );
});

test("keeps an auditable Meta ad ID when the ad is not mapped yet", () => {
  const attribution = classifyAttribution(
    {},
    {
      referral: {
        source_type: "ad",
        source_id: "120999999999999999",
      },
    },
    "Quero saber mais",
  );

  assert.equal(attribution.platform, "Meta");
  assert.equal(attribution.referenceCategory, "meta_ad_id");
  assert.equal(
    attribution.reference,
    "META-AD-120999999999999999",
  );
});

test("safety identifier is stable and does not contain the phone", () => {
  const first = createSafetyIdentifier(PHONE);
  const second = createSafetyIdentifier(PHONE);

  assert.equal(first, second);
  assert.equal(first.includes(PHONE), false);
  assert.match(first, /^[a-f0-9]{64}$/);
});

test("valid structured response is parsed", () => {
  const result = parseOpenAIShadowResponse(validResponse(), "fallback-model");

  assert.equal(result.status, "completed");
  assert.equal(result.model, "test-model");
  assert.deepEqual(result.decision, { ...validDecision(), replyWording: "approved_exact" });
  assert.deepEqual(result.usage, {
    input_tokens: 10,
    output_tokens: 20,
    total_tokens: 30,
  });
});

test("a known WhatsApp profile name prevents asking the name again", () => {
  const result = parseOpenAIShadowResponse(
    validResponse(
      validDecision({
        suggestedReply:
          "Boa tarde! Eu sou a Bruna, assistente da Clínica LIV Faria Lima. Como posso te chamar?",
      }),
    ),
    "fallback-model",
    { patientProfileName: "Rosana Macedo" },
  );

  assert.equal(result.status, "completed");
  assert.equal(
    result.decision.suggestedReply,
    "Boa tarde! Eu sou a Bruna, assistente da Clínica LIV Faria Lima. Como posso ajudar?",
  );
});

test("a personal WhatsApp profile with a trailing emoji still supplies the name", () => {
  const result = parseOpenAIShadowResponse(
    validResponse(
      validDecision({
        suggestedReply:
          "Boa tarde! Eu sou a Bruna, assistente da Clínica LIV Faria Lima. Como posso te chamar?",
      }),
    ),
    "fallback-model",
    { patientProfileName: "Mariza Alves 🥰" },
  );

  assert.equal(result.status, "completed");
  assert.equal(
    result.decision.suggestedReply,
    "Boa tarde! Eu sou a Bruna, assistente da Clínica LIV Faria Lima. Como posso ajudar?",
  );
});

test("a generic WhatsApp profile does not suppress the name question", () => {
  for (const patientProfileName of [
    "Paciente",
    "Clínica Rosana",
    "Studio RM",
    "Rosana 2026",
    "Loja da Rô",
    "Dra. Amanda",
    "soniamariamontoromenezes",
    "SVS",
    "SVS :-",
  ]) {
    const decision = validDecision({
      suggestedReply: "Como posso te chamar?",
    });
    const result = parseOpenAIShadowResponse(
      validResponse(decision),
      "fallback-model",
      { patientProfileName },
    );

    assert.equal(result.status, "completed");
    assert.equal(
      result.decision.suggestedReply,
      "Como posso te chamar?",
    );
  }
});

test("existing conversation history prevents asking the name even without a profile name", () => {
  const result = parseOpenAIShadowResponse(
    validResponse(
      validDecision({
        suggestedReply: "Tudo bem! Como posso te chamar?",
      }),
    ),
    "fallback-model",
    {
      patientProfileName: "",
      hasConversationHistory: true,
    },
  );

  assert.equal(result.status, "completed");
  assert.equal(
    result.decision.suggestedReply,
    "Tudo bem! Como posso ajudar?",
  );
});

test("OpenAI HTTP error returns a controlled failure", async () => {
  const result = await runOpenAIShadow(
    { phone: PHONE, text: "Ola", platform: "Google" },
    {
      env: { OPENAI_API_KEY: "test-key" },
      fetchImpl: async () => new Response("ignored", { status: 429 }),
    },
  );

  assert.deepEqual(result, {
    status: "failed",
    httpStatus: 429,
    errorCode: "http_error",
  });
});

test("conversion instructions and version are sent only when the feature is explicitly enabled", async () => {
  const captureRequest = async (env) => {
    const calls = [];
    const result = await runOpenAIShadow(
      {
        phone: PHONE,
        text: "Quero entender a avaliação",
        platform: "Meta",
        procedure: "lifting_facial",
      },
      {
        env: { OPENAI_API_KEY: "test-key", ...env },
        fetchImpl: async (url, options) => {
          calls.push({ url, options });
          return new Response(JSON.stringify(validResponse()), {
            status: 200,
          });
        },
      },
    );
    assert.equal(result.status, "completed");
    return JSON.parse(calls[0].options.body);
  };

  const disabled = await captureRequest({});
  assert.doesNotMatch(
    disabled.instructions,
    /Experiência conversacional de conversão v1/,
  );
  assert.equal(
    "conversionExperienceVersion" in JSON.parse(disabled.input),
    false,
  );

  const enabled = await captureRequest({
    BRUNA_CONVERSION_EXPERIENCE_V1: "enabled",
  });
  assert.match(
    enabled.instructions,
    /Experiência conversacional de conversão v1/,
  );
  assert.equal(
    JSON.parse(enabled.input).conversionExperienceVersion,
    "bruna-conversion-v1",
  );
  assert.equal(
    JSON.parse(enabled.input).replyContract,
    null,
    "enabling the experience does not invent a reply contract",
  );
});

test("an enhanced reply contract remains v2 in the model input", async () => {
  const calls = [];
  const result = await runOpenAIShadow(
    {
      phone: PHONE,
      text: "Qual é o valor da consulta?",
      platform: "Meta",
      procedure: "avaliacao_facial",
      policyHints: {
        route: "standard_reply",
        reason: "consultation_information_request",
        unansweredPatientBlock: true,
        unansweredPatientRequestCount: 2,
      },
      replyContract: {
        version: "reply-contract-v2",
        stage: "consideration",
        risk: "yellow",
        owner: "bruna",
        allowedResponseKind: "direct_answer",
        unresolvedIntents: ["price_consultation"],
        maxQuestions: 0,
        maxLinks: 0,
        allowCta: true,
        allowAppointmentConfirmation: false,
        experienceVersion: "bruna-conversion-v1",
        allowedCtaTypes: ["availability_exploration"],
        preferredMaxCharacters: 650,
      },
    },
    {
      env: {
        OPENAI_API_KEY: "test-key",
        BRUNA_CONVERSION_EXPERIENCE_V1: "enabled",
      },
      fetchImpl: async (url, options) => {
        calls.push({ url, options });
        return new Response(JSON.stringify(validResponse()), { status: 200 });
      },
    },
  );

  assert.equal(result.status, "completed");
  const input = JSON.parse(JSON.parse(calls[0].options.body).input);
  assert.equal(input.replyContract.version, "reply-contract-v2");
  assert.deepEqual(
    input.replyContract.allowedCtaTypes,
    ["availability_exploration"],
  );
  assert.equal(input.policyHints.unansweredPatientBlock, true);
  assert.equal(input.policyHints.unansweredPatientRequestCount, 2);
});

test("OpenAI failure does not throw to the webhook caller", async () => {
  await assert.doesNotReject(() =>
    runOpenAIShadow(
      { phone: PHONE, text: "Ola", platform: "Google" },
      {
        env: { OPENAI_API_KEY: "test-key" },
        fetchImpl: async () => {
          throw new Error("network unavailable");
        },
      },
    ),
  );
});

test("urgency forces silent human review without a patient reply", () => {
  const result = parseOpenAIShadowResponse(
    validResponse(validDecision({ urgent: true })),
    "fallback-model",
  );

  assert.equal(result.status, "completed");
  assert.equal(result.decision.route, "human_review");
  assert.equal(result.decision.automaticAllowed, false);
  assert.equal(result.decision.replyCode, "ALERT-URG-01");
  assert.equal(result.decision.suggestedReply, "");
  assert.equal(
    result.decision.reviewReason,
    "possible_urgent_symptoms",
  );
});

test("only OpenAI is called and the request omits the raw phone", async () => {
  const calls = [];
  const longText = "a".repeat(34_000);
  const result = await runOpenAIShadow(
    { phone: PHONE, text: longText, platform: "Meta" },
    {
      env: {
        OPENAI_API_KEY: "test-key",
        OPENAI_MODEL: "test-model",
        OPENAI_REASONING_EFFORT: "low",
      },
      fetchImpl: async (url, options) => {
        calls.push({ url, options });
        return new Response(JSON.stringify(validResponse()), { status: 200 });
      },
    },
  );

  assert.equal(result.status, "completed");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.openai.com/v1/responses");

  const body = JSON.parse(calls[0].options.body);
  assert.equal(body.store, false);
  assert.equal(body.safety_identifier.includes(PHONE), false);
  assert.equal(calls[0].options.body.includes(PHONE), false);
  const input = readBrunaUserInput(body.input);
  assert.equal(input.currentMessage.length, 32_768);
  assert.equal(input.whatsappProfileName, "");
  assert.deepEqual(input.recentConversation, []);
  assert.equal(body.text.verbosity, "low");
  assert.equal(body.text.format.type, "json_schema");
  assert.equal(body.text.format.strict, true);
});

test("model context preserves the final correction, human authorship and prefill provenance", async () => {
  let payload;
  await runOpenAIShadow({ phone: PHONE,
    text: "Tenho uma dúvida. " + "Contexto anterior. ".repeat(2000) + "Na verdade prefiro pensar mais.",
    recentConversation: [
      { role: "assistant", source: "human", text: "Texto longo. ".repeat(120) + "Ainda vou conferir o horário.", eventId: "human-1" },
      { role: "patient", source: "patient", text: "Quero informações", templateId: "procedure_evaluation_v1" },
      { role: "assistant", text: "Mensagem com autoria não confirmada" },
    ],
  }, { env: { OPENAI_API_KEY: "test-key" }, fetchImpl: async (_url, options) => {
    payload = readBrunaUserInput(JSON.parse(options.body).input);
    return new Response(JSON.stringify(validResponse()), { status: 200 });
  } });
  assert.match(payload.currentMessage, /Na verdade prefiro pensar mais\.$/);
  assert.equal(payload.contextLimitations.currentMessageTruncated, true);
  assert.equal(payload.contextLimitations.previousStateIsAdvisory, true);
  assert.equal(payload.recentConversation[0].source, "equipe_humana");
  assert.match(payload.recentConversation[0].text, /Ainda vou conferir o horário\.$/);
  assert.equal(payload.recentConversation[1].templateId, "procedure_evaluation_v1");
  assert.equal(payload.recentConversation[2].source, "clinica_autoria_desconhecida");
});

test("current prefill provenance reaches the model without being inferred from a reference", async () => {
  for (const templateId of [undefined, "procedure_evaluation_v1"]) {
    let payload;
    await runOpenAIShadow({ phone: PHONE, text: "Qual o valor da consulta? Ref. G26LIFT", templateId },
      { env: { OPENAI_API_KEY: "test-key" }, fetchImpl: async (_url, options) => {
        payload = readBrunaUserInput(JSON.parse(options.body).input);
        return new Response(JSON.stringify(validResponse()), { status: 200 });
      } });
    assert.equal(payload.currentTemplateId, templateId || "");
    assert.match(payload.currentMessage, /Qual o valor da consulta/);
  }
});

test("appointment review is accepted as a strict structured route", () => {
  const result = parseOpenAIShadowResponse(
    validResponse(
      validDecision({
        route: "appointment_review",
        automaticAllowed: true,
        suggestedReply: "Mensagem que não pode ser enviada.",
        reviewReason: "",
      }),
    ),
    "fallback-model",
  );

  assert.equal(result.status, "completed");
  assert.equal(result.decision.route, "appointment_review");
  assert.equal(result.decision.automaticAllowed, false);
  assert.equal(result.decision.suggestedReply, "");
  assert.equal(
    result.decision.reviewReason,
    "appointment_preference_captured",
  );
});

test("short conversation history is sent in full without the phone", async () => {
  const calls = [];
  const result = await runOpenAIShadow(
    {
      phone: PHONE,
      text: "Superior",
      platform: "WhatsApp direto",
      patientProfileName: "Maria S.",
      recentConversation: [
        {
          role: "patient",
          source: "paciente",
          text: "Quero saber sobre blefaroplastia",
        },
        {
          role: "assistant",
          source: "bruna",
          text: "O que mais incomoda nas pálpebras?",
        },
      ],
    },
    {
      env: { OPENAI_API_KEY: "test-key" },
      fetchImpl: async (url, options) => {
        calls.push({ url, options });
        return new Response(JSON.stringify(validResponse()), {
          status: 200,
        });
      },
    },
  );

  assert.equal(result.status, "completed");
  const requestBody = JSON.parse(calls[0].options.body);
  const input = JSON.parse(requestBody.input);

  assert.equal(input.currentMessage, "Superior");
  assert.equal(input.whatsappProfileName, "Maria S.");
  assert.equal(input.recentConversation.length, 2);
  assert.equal(
    input.recentConversation[1].text,
    "O que mais incomoda nas pálpebras?",
  );
  assert.equal(calls[0].options.body.includes(PHONE), false);
});

test("the model receives the latest thirty-two turns with speaker sources", async () => {
  const calls = [];
  const recentConversation = Array.from(
    { length: 40 },
    (_value, index) => ({
      role: index % 2 === 0 ? "assistant" : "patient",
      source: index % 4 === 0 ? "equipe_humana" : index % 2 === 0 ? "bruna" : "paciente",
      text: `Mensagem ${index + 1}`,
    }),
  );

  await runOpenAIShadow(
    {
      phone: PHONE,
      text: "Pode sim",
      platform: "WhatsApp direto",
      recentConversation,
    },
    {
      env: { OPENAI_API_KEY: "test-key" },
      fetchImpl: async (url, options) => {
        calls.push({ url, options });
        return new Response(JSON.stringify(validResponse()), {
          status: 200,
        });
      },
    },
  );

  const input = JSON.parse(
    JSON.parse(calls[0].options.body).input,
  );

  assert.equal(input.recentConversation.length, 32);
  assert.equal(input.recentConversation[0].text, "Mensagem 9");
  assert.equal(input.recentConversation[0].source, "equipe_humana");
  assert.equal(input.recentConversation[31].text, "Mensagem 40");
  assert.equal(input.recentConversation[31].source, "paciente");
});

test("the model receives event-linked semantic state under a strict schema", async () => {
  const calls = [];
  await runOpenAIShadow(
    {
      phone: PHONE,
      text: "Certo",
      platform: "WhatsApp direto",
      recentConversation: [{
        role: "assistant",
        source: "bruna",
        eventId: "offer-1",
        text: "Posso te explicar como funciona a consulta.",
      }],
      previousConversationState: {
        activeTopic: "consulta",
        patientAct: "statement",
        refersToEventId: "",
        lastClinicQuestion: "",
        lastClinicOffer: "Posso te explicar como funciona a consulta.",
        unresolvedQuestions: ["como funciona a consulta"],
        factsAlreadyProvided: [],
        owner: "patient",
        nextExpectedAction: "responder a oferta",
        ambiguity: "",
        contextConfidence: "high",
      },
    },
    {
      env: { OPENAI_API_KEY: "test-key" },
      fetchImpl: async (url, options) => {
        calls.push({ url, options });
        return new Response(JSON.stringify(validResponse()), { status: 200 });
      },
    },
  );

  const request = JSON.parse(calls[0].options.body);
  const input = JSON.parse(request.input);
  assert.equal(input.recentConversation[0].eventId, "offer-1");
  assert.equal(input.previousConversationState.activeTopic, "consulta");
  assert.equal(
    request.text.format.schema.required.includes("conversationState"),
    true,
  );
  assert.equal(
    request.text.format.schema.properties.conversationState.additionalProperties,
    false,
  );
});

test("the model receives bounded mechanical hints as non-authoritative context", async () => {
  const calls = [];

  await runOpenAIShadow(
    {
      phone: PHONE,
      text: "Ai fazem cervicoplastia",
      platform: "WhatsApp direto",
      recentConversation: [
        {
          role: "assistant",
          source: "bruna",
          text: "A clínica fica em Pinheiros.",
        },
      ],
      policyHints: {
        route: "standard_reply",
        reason: "known_procedure",
        replyCode: "G-LIFT-CERV-01",
        deterministicReplyCode: "MARKETING-PREFILL-OPENING-01",
        deterministicReplyPreview:
          "Olá! Eu sou a Bruna, assistente da Clínica LIV Faria Lima.",
        deterministicReplyProfessional: "amanda",
        deterministicReplyProcedure: "lifting_cervical",
        professional: "amanda",
        procedure: "lifting_cervical",
        automaticAllowed: true,
        semanticRoutePending: true,
        ignoredField: "not-forwarded",
      },
    },
    {
      env: { OPENAI_API_KEY: "test-key" },
      fetchImpl: async (url, options) => {
        calls.push({ url, options });
        return new Response(JSON.stringify(validResponse()), {
          status: 200,
        });
      },
    },
  );

  const input = JSON.parse(
    JSON.parse(calls[0].options.body).input,
  );
  assert.deepEqual(input.policyHints, {
    marketingPrefill: false,
    route: "standard_reply",
    reason: "known_procedure",
    replyCode: "G-LIFT-CERV-01",
    deterministicReplyCode: "MARKETING-PREFILL-OPENING-01",
    deterministicReplyProfessional: "amanda",
    deterministicReplyProcedure: "lifting_cervical",
    professional: "amanda",
    procedure: "lifting_cervical",
    deterministicReplyPreview:
      "Olá! Eu sou a Bruna, assistente da Clínica LIV Faria Lima.",
    automaticAllowed: true,
    semanticRoutePending: true,
  });
});

test("passes bounded Meta ad context without referral URLs", async () => {
  const calls = [];

  await runOpenAIShadow(
    {
      phone: PHONE,
      text: "Olá, posso obter mais informações sobre isso?",
      platform: "Meta",
      procedure: "avaliacao_facial",
      referenceCategory: "meta_uncoded",
      referralContext: {
        sourceType: "ad",
        mediaType: "video",
        headline: "Como funciona a avaliação facial",
        body: "Conheça a consulta da Dra. Amanda.",
        sourceUrl: "https://facebook.example/private-tracking",
      },
      recentConversation: [],
    },
    {
      env: { OPENAI_API_KEY: "test-key" },
      fetchImpl: async (url, options) => {
        calls.push({ url, options });
        return new Response(JSON.stringify(validResponse()), {
          status: 200,
        });
      },
    },
  );

  const requestBody = JSON.parse(calls[0].options.body);
  const input = JSON.parse(requestBody.input);

  assert.deepEqual(input.metaAdContext, {
    sourceType: "ad",
    mediaType: "video",
    headline: "Como funciona a avaliação facial",
    body: "Conheça a consulta da Dra. Amanda.",
  });
  assert.equal(
    calls[0].options.body.includes("facebook.example"),
    false,
  );
});

test("passes one approved procedure page only to eligible non-site conversations", async () => {
  const calls = [];

  await runOpenAIShadow(
    {
      phone: PHONE,
      text: "Tenho receio da recuperação",
      platform: "Meta",
      procedure: "blefaroplastia",
      referenceCategory: "meta_uncoded",
      recentConversation: [
        {
          role: "assistant",
          text: "Você está começando a pesquisar?",
        },
        {
          role: "patient",
          text: "Sim, e tenho receio da recuperação.",
        },
      ],
    },
    {
      env: { OPENAI_API_KEY: "test-key" },
      fetchImpl: async (url, options) => {
        calls.push({ url, options });
        return new Response(JSON.stringify(validResponse()), {
          status: 200,
        });
      },
    },
  );

  const input = JSON.parse(
    JSON.parse(calls[0].options.body).input,
  );

  assert.equal(input.cameFromWebsite, false);
  assert.deepEqual(input.siteResource, {
    title: "Blefaroplastia",
    url: "https://draamandaschroeder.com.br/blefaroplastia/",
    context:
      "Página completa do procedimento, com explicações, consulta, recuperação, dúvidas e casos reais com antes e depois.",
  });
});

test("passes approved lifting facts for every safe part of the real multi-question message", async () => {
  const calls = [];

  await runOpenAIShadow(
    {
      phone: PHONE,
      text:
        "Boa tarde, Bruna, tudo bem? Quanto tempo leva a cirurgia, se tem um longo período de recuperação, indicações para realização (talvez eu ainda não precise)",
      platform: "Meta",
      procedure: "lifting_facial",
      referenceCategory: "meta_coded",
      recentConversation: [
        {
          role: "assistant",
          source: "bruna",
          text: "O que você gostaria de entender primeiro sobre o lifting facial?",
        },
      ],
    },
    {
      env: { OPENAI_API_KEY: "test-key" },
      fetchImpl: async (url, options) => {
        calls.push({ url, options });
        return new Response(JSON.stringify(validResponse()), { status: 200 });
      },
    },
  );

  const input = JSON.parse(JSON.parse(calls[0].options.body).input);
  assert.equal(input.approvedClinicalFacts.procedure, "lifting_facial");
  assert.deepEqual(input.approvedClinicalFacts.topics, [
    "duration",
    "recovery",
    "indication",
  ]);
  assert.deepEqual(
    input.approvedClinicalFacts.facts.map((fact) => fact.topic),
    input.approvedClinicalFacts.topics,
  );
  assert.match(
    input.approvedClinicalFacts.boundaries.join(" "),
    /não concluir indicação individual/i,
  );
});

test("does not pass a site page back to a person who came from the site", async () => {
  const calls = [];

  await runOpenAIShadow(
    {
      phone: PHONE,
      text: "Quero saber mais",
      platform: "Orgânico/Conteúdo",
      procedure: "blefaroplastia",
      referenceCategory: "site_page",
      recentConversation: [],
    },
    {
      env: { OPENAI_API_KEY: "test-key" },
      fetchImpl: async (url, options) => {
        calls.push({ url, options });
        return new Response(JSON.stringify(validResponse()), {
          status: 200,
        });
      },
    },
  );

  const input = JSON.parse(
    JSON.parse(calls[0].options.body).input,
  );

  assert.equal(input.cameFromWebsite, true);
  assert.equal(input.siteResource, null);
});

test("does not pass a site resource while a human task is pending", async () => {
  const calls = [];

  await runOpenAIShadow(
    {
      phone: PHONE,
      text: "Quero entender melhor a recuperação",
      platform: "Meta",
      procedure: "lifting_facial",
      referenceCategory: "meta_coded",
      patientRelationship: {
        knownPatient: false,
        state: "lead",
        hasPendingHumanTask: true,
      },
      recentConversation: [
        {
          role: "assistant",
          text: "O que você gostaria de entender primeiro?",
        },
        {
          role: "patient",
          text: "Quero conhecer melhor a recuperação.",
        },
      ],
    },
    {
      env: { OPENAI_API_KEY: "test-key" },
      fetchImpl: async (url, options) => {
        calls.push({ url, options });
        return new Response(JSON.stringify(validResponse()), {
          status: 200,
        });
      },
    },
  );

  const input = JSON.parse(
    JSON.parse(calls[0].options.body).input,
  );

  assert.equal(input.siteResource, null);
  assert.equal(input.patientRelationship.hasPendingHumanTask, true);
});

test("OpenAI failure keeps the webhook successful and never sends to YCloud", async () => {
  const savedEnvironment = {
    YCLOUD_WEBHOOK_SECRET: process.env.YCLOUD_WEBHOOK_SECRET,
    GOOGLE_SHEETS_WEBHOOK_URL: process.env.GOOGLE_SHEETS_WEBHOOK_URL,
    GOOGLE_SHEETS_WEBHOOK_SECRET: process.env.GOOGLE_SHEETS_WEBHOOK_SECRET,
    OPENAI_API_KEY: process.env.OPENAI_API_KEY,
    WHATSAPP_AUTOMATION_MODE: process.env.WHATSAPP_AUTOMATION_MODE,
    WHATSAPP_ALERT_NUMBER: process.env.WHATSAPP_ALERT_NUMBER,
  };
  const originalFetch = globalThis.fetch;
  const originalLog = console.log;
  const requests = [];

  process.env.YCLOUD_WEBHOOK_SECRET = "webhook-test-secret";
  process.env.GOOGLE_SHEETS_WEBHOOK_URL = "https://sheets.example.test/webhook";
  process.env.GOOGLE_SHEETS_WEBHOOK_SECRET = "sheets-test-secret";
  process.env.OPENAI_API_KEY = "openai-test-key";
  process.env.WHATSAPP_AUTOMATION_MODE = "shadow";
  delete process.env.WHATSAPP_ALERT_NUMBER;
  console.log = () => {};
  globalThis.fetch = async (url) => {
    requests.push(url);

    if (url === process.env.GOOGLE_SHEETS_WEBHOOK_URL) {
      return new Response('{"ok":true}', { status: 200 });
    }

    if (url === "https://api.openai.com/v1/responses") {
      throw new Error("OpenAI unavailable");
    }

    throw new Error("unexpected destination");
  };

  try {
    const payload = {
      id: "event-test",
      type: "whatsapp.inbound_message.received",
      whatsappInboundMessage: {
        id: "message-test",
        from: PHONE,
        type: "text",
        text: { body: "Ola, quero uma avaliacao" },
      },
    };
    const rawBody = JSON.stringify(payload);
    const timestamp = "1721908800";
    const signature = createHmac("sha256", process.env.YCLOUD_WEBHOOK_SECRET)
      .update(`${timestamp}.${rawBody}`)
      .digest("hex");
    const response = await webhook(
      new Request("http://localhost/api/ycloud/webhook", {
        method: "POST",
        headers: { "YCloud-Signature": `t=${timestamp},s=${signature}` },
        body: rawBody,
      }),
    );

    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.aiShadowQueued, true);
    assert.equal(body.semanticAssessmentAttempted, true);
    assert.equal(
      requests.filter(
        (url) => url === "https://api.openai.com/v1/responses",
      ).length,
      1,
    );
    assert.equal(
      requests.some(
        (url) => url === "https://api.ycloud.com/v2/whatsapp/messages",
      ),
      false,
    );
    assert.equal(
      requests.every((url) =>
        [
          process.env.GOOGLE_SHEETS_WEBHOOK_URL,
          "https://api.openai.com/v1/responses",
        ].includes(url),
      ),
      true,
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

test("commercial and clearly irrelevant contacts are ignored before downstream services", async () => {
  const savedSecret = process.env.YCLOUD_WEBHOOK_SECRET;
  const originalFetch = globalThis.fetch;
  const originalLog = console.log;
  let fetchCalls = 0;

  process.env.YCLOUD_WEBHOOK_SECRET = "webhook-test-secret";
  console.log = () => {};
  globalThis.fetch = async () => {
    fetchCalls += 1;
    throw new Error("ignored contact must not call downstream services");
  };

  try {
    const cases = [
      {
        id: "commercial",
        text:
          "Olá, somos uma agência de marketing digital e gostaríamos de apresentar nossos serviços",
        reason: "commercial_solicitation_or_partnership",
      },
      {
        id: "personal",
        text: "Dra Amanda, vamos almoçar amanhã?",
        reason: "irrelevant_or_personal_contact",
      },
    ];

    for (const testCase of cases) {
      const rawBody = JSON.stringify({
        id: `${testCase.id}-event`,
        type: "whatsapp.inbound_message.received",
        whatsappInboundMessage: {
          id: `${testCase.id}-message`,
          from: "+5511900000001",
          to: PHONE,
          type: "text",
          text: {
            body: testCase.text,
          },
        },
      });
      const timestamp = "1721908800";
      const signature = createHmac(
        "sha256",
        process.env.YCLOUD_WEBHOOK_SECRET,
      )
        .update(`${timestamp}.${rawBody}`)
        .digest("hex");
      const response = await webhook(
        new Request("http://localhost/api/ycloud/webhook", {
          method: "POST",
          headers: {
            "YCloud-Signature": `t=${timestamp},s=${signature}`,
          },
          body: rawBody,
        }),
      );
      const body = await response.json();

      assert.equal(response.status, 200);
      assert.equal(body.ignored, true);
      assert.equal(body.ignoreReason, testCase.reason);
      assert.equal(body.leadRecorded, false);
      assert.equal(body.aiActiveQueued, false);
    }

    assert.equal(fetchCalls, 0);
  } finally {
    globalThis.fetch = originalFetch;
    console.log = originalLog;

    if (savedSecret === undefined) {
      delete process.env.YCLOUD_WEBHOOK_SECRET;
    } else {
      process.env.YCLOUD_WEBHOOK_SECRET = savedSecret;
    }
  }
});

test("an exact event duplicate without durable completion remains recoverable", async () => {
  const savedEnvironment = {
    YCLOUD_WEBHOOK_SECRET: process.env.YCLOUD_WEBHOOK_SECRET,
    GOOGLE_SHEETS_WEBHOOK_URL: process.env.GOOGLE_SHEETS_WEBHOOK_URL,
    GOOGLE_SHEETS_WEBHOOK_SECRET: process.env.GOOGLE_SHEETS_WEBHOOK_SECRET,
    OPENAI_API_KEY: process.env.OPENAI_API_KEY,
    WHATSAPP_AUTOMATION_MODE: process.env.WHATSAPP_AUTOMATION_MODE,
    WHATSAPP_ALERT_NUMBER: process.env.WHATSAPP_ALERT_NUMBER,
  };
  const originalFetch = globalThis.fetch;
  const originalLog = console.log;
  let sheetsResponse = {
    ok: true,
    inserted: false,
    updated: true,
    duplicate: false,
    duplicateReason: null,
  };
  let openAiCalls = 0;

  process.env.YCLOUD_WEBHOOK_SECRET = "webhook-test-secret";
  process.env.GOOGLE_SHEETS_WEBHOOK_URL = "https://sheets.example.test/webhook";
  process.env.GOOGLE_SHEETS_WEBHOOK_SECRET = "sheets-test-secret";
  process.env.OPENAI_API_KEY = "openai-test-key";
  process.env.WHATSAPP_AUTOMATION_MODE = "shadow";
  delete process.env.WHATSAPP_ALERT_NUMBER;
  console.log = () => {};
  globalThis.fetch = async (url) => {
    if (url === process.env.GOOGLE_SHEETS_WEBHOOK_URL) {
      return new Response(
        JSON.stringify(sheetsResponse),
        { status: 200 },
      );
    }

    if (url === "https://api.openai.com/v1/responses") {
      openAiCalls += 1;
      return new Response(JSON.stringify(validResponse()), { status: 200 });
    }

    throw new Error("unexpected destination");
  };

  async function invoke(eventId) {
    const rawBody = JSON.stringify({
      id: eventId,
      type: "whatsapp.inbound_message.received",
      whatsappInboundMessage: {
        id: `${eventId}-message`,
        from: PHONE,
        type: "text",
        text: { body: "Ola, quero uma avaliacao" },
      },
    });
    const timestamp = "1721908800";
    const signature = createHmac("sha256", process.env.YCLOUD_WEBHOOK_SECRET)
      .update(`${timestamp}.${rawBody}`)
      .digest("hex");
    const response = await webhook(
      new Request("http://localhost/api/ycloud/webhook", {
        method: "POST",
        headers: { "YCloud-Signature": `t=${timestamp},s=${signature}` },
        body: rawBody,
      }),
    );

    return response.json();
  }

  try {
    const continuation = await invoke("existing-phone-event");
    assert.equal(continuation.leadInserted, false);
    assert.equal(continuation.leadUpdated, true);
    assert.equal(continuation.duplicate, false);
    assert.equal(continuation.aiShadowQueued, true);
    assert.equal(openAiCalls, 1);

    sheetsResponse = {
      ok: true,
      inserted: false,
      updated: false,
      duplicate: true,
      duplicateReason: "event_id",
    };
    const exactDuplicate = await invoke("event-id-duplicate");
    assert.equal(exactDuplicate.leadInserted, false);
    assert.equal(exactDuplicate.leadUpdated, false);
    assert.equal(exactDuplicate.duplicate, true);
    assert.equal(exactDuplicate.aiShadowQueued, true);
    assert.equal(openAiCalls, 2);
  } finally {
    globalThis.fetch = originalFetch;
    console.log = originalLog;

    for (const [key, value] of Object.entries(savedEnvironment)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

function permittedContact() {
  return Response.json({ ok: true, relationship: { contactPreferenceChecked: true, neverBotReply: false } });
}

test("active mode sends only the high-confidence OpenAI reply", async () => {
  const environmentKeys = [
    "YCLOUD_WEBHOOK_SECRET",
    "YCLOUD_API_KEY",
    "GOOGLE_SHEETS_WEBHOOK_URL",
    "GOOGLE_SHEETS_WEBHOOK_SECRET",
    "OPENAI_API_KEY",
    "WHATSAPP_AUTOMATION_MODE",
    "WHATSAPP_ALERT_NUMBER",
    "YCLOUD_ALERT_TEMPLATE_NAME",
  ];
  const savedEnvironment = Object.fromEntries(
    environmentKeys.map((key) => [key, process.env[key]]),
  );
  const originalFetch = globalThis.fetch;
  const originalLog = console.log;
  const requests = [];
  const pending = [];
  const operationalLogs = [];

  Object.assign(process.env, {
    YCLOUD_WEBHOOK_SECRET: "webhook-test-secret",
    YCLOUD_API_KEY: "ycloud-test-key",
    GOOGLE_SHEETS_WEBHOOK_URL: "https://sheets.example.test/webhook",
    GOOGLE_SHEETS_WEBHOOK_SECRET: "sheets-test-secret",
    OPENAI_API_KEY: "openai-test-key",
    WHATSAPP_AUTOMATION_MODE: "active",
  });
  delete process.env.WHATSAPP_ALERT_NUMBER;
  delete process.env.YCLOUD_ALERT_TEMPLATE_NAME;
  console.log = value => { try { operationalLogs.push(JSON.parse(value)); } catch {} };
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options });

    if (url === process.env.GOOGLE_SHEETS_WEBHOOK_URL) {
      if (JSON.parse(options.body).action === "get_patient_relationship") return permittedContact();
      return new Response(
        JSON.stringify({
          ok: true,
          inserted: true,
          updated: false,
          duplicate: false,
          humanTakeoverToday: false,
          opportunityId: "opp-active-standard",
          professional: "amanda",
          routeStatus: "resolved",
          routed: true,
        }),
        { status: 200 },
      );
    }

    if (url === "https://api.openai.com/v1/responses") {
      return new Response(
        JSON.stringify(
          validResponse(
            validDecision({
              suggestedReply:
                "Olá! A avaliação é individual. O que você deseja melhorar?",
            }),
          ),
        ),
        { status: 200 },
      );
    }

    if (url === "https://api.ycloud.com/v2/whatsapp/messages") {
      return new Response('{"status":"accepted"}', { status: 200 });
    }

    throw new Error("unexpected destination");
  };

  try {
    const rawBody = JSON.stringify({
      id: "active-standard-event",
      type: "whatsapp.inbound_message.received",
      whatsappInboundMessage: {
        id: "active-standard-message",
        from: "+5511900000000",
        to: PHONE,
        type: "text",
        customerProfile: { name: "Maria" },
        text: { body: "Quero saber sobre blefaroplastia" },
      },
    });
    const timestamp = "1721908800";
    const signature = createHmac(
      "sha256",
      process.env.YCLOUD_WEBHOOK_SECRET,
    )
      .update(`${timestamp}.${rawBody}`)
      .digest("hex");
    const response = await webhook(
      new Request("http://localhost/api/ycloud/webhook", {
        method: "POST",
        headers: {
          "YCloud-Signature": `t=${timestamp},s=${signature}`,
        },
        body: rawBody,
      }),
      { waitUntil: (promise) => pending.push(promise) },
    );
    const body = await response.json();
    await Promise.all(pending);

    assert.equal(body.aiShadowQueued, false);
    assert.equal(body.aiActiveQueued, true);
    assert.equal(body.patientReplyQueued, false);
    const inferenceLogs = operationalLogs.filter(record => record.category === "ai_usage");
    assert.equal(inferenceLogs.length, 1);
    assert.equal(inferenceLogs[0].aiExecution.attemptCount,
      requests.filter(request => request.url === "https://api.openai.com/v1/responses").length);
    const decisionLogs = operationalLogs.filter(record => record.category === "openai_decision");
    assert.ok(decisionLogs.length > 0);
    assert.ok(decisionLogs.every(record => record.recordKind === "decision" && !Object.hasOwn(record, "usage") && !Object.hasOwn(record, "aiExecution")));

    const patientRequests = requests.filter(
      (request) =>
        request.url ===
        "https://api.ycloud.com/v2/whatsapp/messages",
    );
    assert.equal(patientRequests.length, 1);
    const patientBody = JSON.parse(patientRequests[0].options.body);
    assert.equal(patientBody.type, "text");
    assert.equal(
      patientBody.text.body,
      "Olá, Maria! Eu sou a Bruna, assistente da Clínica LIV Faria Lima. A avaliação é individual. O que você deseja melhorar?",
    );
    const operationalRequest = requests.find((request) => {
      if (request.url !== process.env.GOOGLE_SHEETS_WEBHOOK_URL) return false;
      return JSON.parse(request.options.body).action ===
        "record_operational_event";
    });
    assert.ok(operationalRequest);
    const operationalEvent = JSON.parse(
      operationalRequest.options.body,
    ).event;
    assert.equal(operationalEvent.opportunityId, "opp-active-standard");
    assert.equal(operationalEvent.type, "automatic_reply_sent");
    assert.equal(Object.hasOwn(operationalEvent, "text"), false);
  } finally {
    globalThis.fetch = originalFetch;
    console.log = originalLog;

    for (const [key, value] of Object.entries(savedEnvironment)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("active mode answers every request in the recent unanswered patient block", async () => {
  const environmentKeys = [
    "YCLOUD_WEBHOOK_SECRET",
    "YCLOUD_API_KEY",
    "GOOGLE_SHEETS_WEBHOOK_URL",
    "GOOGLE_SHEETS_WEBHOOK_SECRET",
    "OPENAI_API_KEY",
    "WHATSAPP_AUTOMATION_MODE",
    "BRUNA_CONVERSION_EXPERIENCE_V1",
    "WHATSAPP_ALERT_NUMBER",
    "YCLOUD_ALERT_TEMPLATE_NAME",
  ];
  const savedEnvironment = Object.fromEntries(
    environmentKeys.map((key) => [key, process.env[key]]),
  );
  const originalFetch = globalThis.fetch;
  const originalLog = console.log;
  const requests = [];
  const pending = [];
  const from = "+5511900000088";
  const eventId = "unanswered-block-price-event";
  const semanticReply =
    "Sobre a flacidez da papada, a avaliação considera a pele, os volumes e o contorno do pescoço para a Dra. Amanda explicar quais possibilidades fazem sentido. A consulta presencial custa R$ 500, com pagamento por Pix, débito ou parcelamento e emissão de nota fiscal. Se quiser, posso verificar opções de horário.";

  Object.assign(process.env, {
    YCLOUD_WEBHOOK_SECRET: "webhook-test-secret",
    YCLOUD_API_KEY: "ycloud-test-key",
    GOOGLE_SHEETS_WEBHOOK_URL: "https://sheets.example.test/webhook",
    GOOGLE_SHEETS_WEBHOOK_SECRET: "sheets-test-secret",
    OPENAI_API_KEY: "openai-test-key",
    WHATSAPP_AUTOMATION_MODE: "active",
    BRUNA_CONVERSION_EXPERIENCE_V1: "enabled",
  });
  delete process.env.WHATSAPP_ALERT_NUMBER;
  delete process.env.YCLOUD_ALERT_TEMPLATE_NAME;
  console.log = () => {};
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options });

    if (url === process.env.GOOGLE_SHEETS_WEBHOOK_URL) {
      const sheetsRequest = JSON.parse(options.body);
      if (sheetsRequest.action === "get_patient_relationship") return permittedContact();
      if (sheetsRequest.action === "get_conversation_context") {
        return new Response(
          JSON.stringify({
            ok: true,
            opportunityId: "opp-unanswered-block",
            professional: "amanda",
            turns: [
              {
                role: "assistant",
                source: "bruna",
                text:
                  "Posso te orientar sobre cervicoplastia. O que você gostaria de entender primeiro?",
                eventId: "unanswered-block-opening",
                at: "2026-08-31T15:35:00.000Z",
              },
              {
                role: "user",
                source: "patient",
                text: "Boa tarde",
                eventId: "unanswered-block-greeting",
                at: "2026-08-31T15:40:00.000Z",
              },
              {
                role: "user",
                source: "patient",
                text: "Queria entender mais sobre flacidez de papada",
                eventId: "unanswered-block-flacidez",
                at: "2026-08-31T15:41:00.000Z",
              },
              {
                role: "user",
                source: "patient",
                text:
                  "Quero saber também se vocês cobram a consulta de avaliação",
                eventId,
                at: "2026-08-31T15:43:00.000Z",
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (sheetsRequest.action === "get_bot_knowledge_context") {
        return new Response(
          JSON.stringify({ ok: true, candidates: [], pendingQuestion: null }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({
          ok: true,
          inserted: false,
          updated: true,
          duplicate: false,
          humanTakeoverToday: false,
          patientRelationship: { found: false },
          opportunityId: "opp-unanswered-block",
          professional: "amanda",
          routeStatus: "resolved_by_open_opportunity",
          routed: true,
        }),
        { status: 200 },
      );
    }

    if (url === "https://api.openai.com/v1/responses") {
      const modelInput = readBrunaUserInput(JSON.parse(options.body).input);
      assert.equal(modelInput.policyHints.unansweredPatientBlock, true);
      assert.equal(modelInput.policyHints.unansweredPatientRequestCount, 2);
      assert.equal(
        modelInput.policyHints.deterministicReplyCode,
        "AMANDA-CONSULTA-INFO-01",
      );
      assert.deepEqual(modelInput.replyContract.unresolvedIntents, [
        "price_consultation",
        "procedure_information",
      ]);
      assert.equal(
        modelInput.currentMessage,
        [
          "Boa tarde",
          "Queria entender mais sobre flacidez de papada",
          "Quero saber também se vocês cobram a consulta de avaliação",
        ].join("\n"),
      );

      return new Response(
        JSON.stringify(
          validResponse(
            validDecision({
              procedure: "lifting_cervical",
              replyCode: "AMANDA-CONSULTA-INFO-01",
              suggestedReply: semanticReply,
              reviewReason: "complete_unanswered_patient_block",
              conversationState: {
                activeTopic: "flacidez de papada e consulta",
                patientAct: "question",
                refersToEventId: eventId,
                lastClinicQuestion:
                  "O que você gostaria de entender primeiro?",
                lastClinicOffer: "",
                unresolvedQuestions: [],
                factsAlreadyProvided: ["consulta presencial: R$ 500"],
                owner: "bruna",
                nextExpectedAction: "aguardar resposta da paciente",
                ambiguity: "",
                contextConfidence: "high",
              },
            }),
          ),
        ),
        { status: 200 },
      );
    }

    if (url === "https://api.ycloud.com/v2/whatsapp/messages") {
      return new Response('{"status":"accepted"}', { status: 200 });
    }

    throw new Error(`unexpected destination: ${url}`);
  };

  try {
    const rawBody = JSON.stringify({
      id: eventId,
      type: "whatsapp.inbound_message.received",
      createTime: "2026-08-31T15:43:00.000Z",
      whatsappInboundMessage: {
        id: "unanswered-block-price-message",
        from,
        to: PHONE,
        sendTime: "2026-08-31T15:43:00.000Z",
        type: "text",
        customerProfile: { name: "Eliane" },
        text: {
          body:
            "Quero saber também se vocês cobram a consulta de avaliação",
        },
      },
    });
    const timestamp = "1721908800";
    const signature = createHmac(
      "sha256",
      process.env.YCLOUD_WEBHOOK_SECRET,
    )
      .update(`${timestamp}.${rawBody}`)
      .digest("hex");
    const response = await webhook(
      new Request("http://localhost/api/ycloud/webhook", {
        method: "POST",
        headers: {
          "YCloud-Signature": `t=${timestamp},s=${signature}`,
        },
        body: rawBody,
      }),
      { waitUntil: (promise) => pending.push(promise) },
    );
    const body = await response.json();
    await Promise.all(pending);

    assert.equal(body.aiActiveQueued, true);
    assert.equal(body.reviewAlertQueued, false);
    assert.equal(
      body.conversationHistorySource,
      "durable_ledger_fallback",
    );

    const patientRequests = requests.filter(
      (request) =>
        request.url === "https://api.ycloud.com/v2/whatsapp/messages",
    );
    assert.equal(patientRequests.length, 1);
    assert.equal(
      JSON.parse(patientRequests[0].options.body).text.body,
      semanticReply,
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

test("the real multi-part lifting question uses the approved complete reply instead of unknown holding", async () => {
  const environmentKeys = [
    "YCLOUD_WEBHOOK_SECRET",
    "YCLOUD_API_KEY",
    "GOOGLE_SHEETS_WEBHOOK_URL",
    "GOOGLE_SHEETS_WEBHOOK_SECRET",
    "OPENAI_API_KEY",
    "WHATSAPP_AUTOMATION_MODE",
    "WHATSAPP_ALERT_NUMBER",
    "YCLOUD_ALERT_TEMPLATE_NAME",
  ];
  const savedEnvironment = Object.fromEntries(
    environmentKeys.map((key) => [key, process.env[key]]),
  );
  const originalFetch = globalThis.fetch;
  const originalLog = console.log;
  const requests = [];
  const pending = [];

  Object.assign(process.env, {
    YCLOUD_WEBHOOK_SECRET: "webhook-test-secret",
    YCLOUD_API_KEY: "ycloud-test-key",
    GOOGLE_SHEETS_WEBHOOK_URL: "https://sheets.example.test/webhook",
    GOOGLE_SHEETS_WEBHOOK_SECRET: "sheets-test-secret",
    OPENAI_API_KEY: "openai-test-key",
    WHATSAPP_AUTOMATION_MODE: "active",
  });
  delete process.env.WHATSAPP_ALERT_NUMBER;
  delete process.env.YCLOUD_ALERT_TEMPLATE_NAME;
  console.log = () => {};
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options });

    if (url === process.env.GOOGLE_SHEETS_WEBHOOK_URL) {
      const sheetsRequest = JSON.parse(options.body);
      if (sheetsRequest.action === "get_patient_relationship") return permittedContact();
      if (sheetsRequest.action === "get_conversation_context") {
        return new Response(
          JSON.stringify({
            ok: true,
            opportunityId: "opp-lifting-information-regression",
            professional: "amanda",
            turns: [
              {
                role: "user",
                source: "patient",
                text: "Olá! Quero saber sobre lifting facial com a Dra. Amanda.",
                eventId: "lifting-information-prefill",
                at: "2026-08-19T19:35:04.000Z",
              },
              {
                role: "assistant",
                source: "bruna",
                text: "Olá, Dani! Eu sou a Bruna, assistente da Clínica LIV Faria Lima. O que você gostaria de entender primeiro sobre o lifting facial?",
                eventId: "lifting-information-opening",
                at: "2026-08-19T19:35:42.000Z",
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (sheetsRequest.action === "get_bot_knowledge_context") {
        return new Response(
          JSON.stringify({ ok: true, candidates: [], pendingQuestion: null }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({
          ok: true,
          inserted: false,
          updated: true,
          duplicate: false,
          humanTakeoverToday: false,
          patientRelationship: { found: false },
          opportunityId: "opp-lifting-information-regression",
          professional: "amanda",
          routeStatus: "resolved_by_open_opportunity",
          routed: true,
        }),
        { status: 200 },
      );
    }

    if (url === "https://api.openai.com/v1/responses") {
      const input = readBrunaUserInput(JSON.parse(options.body).input);
      assert.equal(
        input.policyHints.deterministicReplyCode,
        "LIFTING-FACIAL-INFORMATION-01",
      );
      assert.match(
        input.policyHints.deterministicReplyPreview,
        /10 a 14 dias/i,
      );
      assert.deepEqual(input.approvedClinicalFacts.topics, [
        "duration",
        "recovery",
        "indication",
      ]);

      return new Response(
        JSON.stringify(
          validResponse(
            validDecision({
              procedure: "lifting_facial",
              replyCode: "LIFTING-FACIAL-INFORMATION-01",
              suggestedReply: "A prévia factual aprovada resolve a mensagem.",
              reviewReason: "approved_lifting_information",
              conversationState: {
                activeTopic: "duração, recuperação e indicação do lifting facial",
                patientAct: "question",
                refersToEventId: "",
                lastClinicQuestion: "",
                lastClinicOffer: "",
                unresolvedQuestions: [],
                factsAlreadyProvided: [],
                owner: "bruna",
                nextExpectedAction: "aguardar resposta da paciente",
                ambiguity: "",
                contextConfidence: "high",
              },
            }),
          ),
        ),
        { status: 200 },
      );
    }

    if (url === "https://api.ycloud.com/v2/whatsapp/messages") {
      return new Response('{"status":"accepted"}', { status: 200 });
    }

    throw new Error(`unexpected destination: ${url}`);
  };

  try {
    const rawBody = JSON.stringify({
      id: "lifting-information-regression-event",
      type: "whatsapp.inbound_message.received",
      createTime: "2026-08-19T19:37:15.000Z",
      whatsappInboundMessage: {
        id: "lifting-information-regression-message",
        from: "+5511900000077",
        to: PHONE,
        sendTime: "2026-08-19T19:37:15.000Z",
        type: "text",
        customerProfile: { name: "Dani" },
        text: {
          body:
            "Boa tarde, Bruna, tudo bem? Quanto tempo leva a cirurgia, se tem um longo período de recuperação, indicações para realização (talvez eu ainda não precise)",
        },
      },
    });
    const timestamp = "1721908800";
    const signature = createHmac(
      "sha256",
      process.env.YCLOUD_WEBHOOK_SECRET,
    )
      .update(`${timestamp}.${rawBody}`)
      .digest("hex");
    const response = await webhook(
      new Request("http://localhost/api/ycloud/webhook", {
        method: "POST",
        headers: {
          "YCloud-Signature": `t=${timestamp},s=${signature}`,
        },
        body: rawBody,
      }),
      { waitUntil: (promise) => pending.push(promise) },
    );
    const body = await response.json();
    await Promise.all(pending);

    assert.equal(body.aiActiveQueued, true);
    assert.equal(body.reviewAlertQueued, false);
    assert.equal(body.conversationHistorySource, "durable_ledger_fallback");

    const patientRequests = requests.filter(
      (request) =>
        request.url === "https://api.ycloud.com/v2/whatsapp/messages",
    );
    assert.equal(patientRequests.length, 1);
    const reply = JSON.parse(patientRequests[0].options.body).text.body;
    assert.match(reply, /duração da cirurgia varia conforme o planejamento/i);
    assert.match(reply, /10 a 14 dias/i);
    assert.match(reply, /3 e 4 semanas/i);
    assert.match(reply, /não existe uma idade única/i);
    assert.match(reply, /sem compromisso de operar/i);
    assert.doesNotMatch(reply, /vou confirmar|com a equipe/i);
  } finally {
    globalThis.fetch = originalFetch;
    console.log = originalLog;

    for (const [key, value] of Object.entries(savedEnvironment)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("active AI interprets a colloquial procedure question without punctuation", async () => {
  const environmentKeys = [
    "YCLOUD_WEBHOOK_SECRET",
    "YCLOUD_API_KEY",
    "GOOGLE_SHEETS_WEBHOOK_URL",
    "GOOGLE_SHEETS_WEBHOOK_SECRET",
    "OPENAI_API_KEY",
    "WHATSAPP_AUTOMATION_MODE",
    "WHATSAPP_ALERT_NUMBER",
    "YCLOUD_ALERT_TEMPLATE_NAME",
  ];
  const savedEnvironment = Object.fromEntries(
    environmentKeys.map((key) => [key, process.env[key]]),
  );
  const originalFetch = globalThis.fetch;
  const originalLog = console.log;
  const requests = [];
  const pending = [];

  Object.assign(process.env, {
    YCLOUD_WEBHOOK_SECRET: "webhook-test-secret",
    YCLOUD_API_KEY: "ycloud-test-key",
    GOOGLE_SHEETS_WEBHOOK_URL: "https://sheets.example.test/webhook",
    GOOGLE_SHEETS_WEBHOOK_SECRET: "sheets-test-secret",
    OPENAI_API_KEY: "openai-test-key",
    WHATSAPP_AUTOMATION_MODE: "active",
  });
  delete process.env.WHATSAPP_ALERT_NUMBER;
  delete process.env.YCLOUD_ALERT_TEMPLATE_NAME;
  console.log = () => {};
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options });

    if (url === process.env.GOOGLE_SHEETS_WEBHOOK_URL) {
      if (JSON.parse(options.body).action === "get_patient_relationship") return permittedContact();
      return new Response(
        JSON.stringify({
          ok: true,
          inserted: false,
          updated: true,
          duplicate: false,
          humanTakeoverToday: false,
          opportunityId: "opp-ai-triage-continuation",
          professional: "amanda",
          routeStatus: "resolved_by_open_opportunity",
          routed: true,
        }),
        { status: 200 },
      );
    }

    if (url === "https://api.openai.com/v1/responses") {
      return new Response(
        JSON.stringify(
          validResponse(
            validDecision({
              procedure: "lifting_cervical",
              suggestedReply:
                "Sim, fazemos cervicoplastia. É uma cirurgia realizada em hospital, com anestesista e equipe cirúrgica, e o planejamento é definido individualmente na consulta.",
            }),
          ),
        ),
        { status: 200 },
      );
    }

    if (url === "https://api.ycloud.com/v2/whatsapp/messages") {
      return new Response('{"status":"accepted"}', { status: 200 });
    }

    throw new Error(`unexpected destination: ${url}`);
  };

  try {
    const rawBody = JSON.stringify({
      id: "ai-triage-continuation-event",
      type: "whatsapp.inbound_message.received",
      whatsappInboundMessage: {
        id: "ai-triage-continuation-message",
        from: "+5511900000091",
        to: PHONE,
        type: "text",
        customerProfile: { name: "Isabel Ribeiro" },
        text: { body: "Ai fazem cervicoplastia" },
      },
    });
    const timestamp = "1721908800";
    const signature = createHmac(
      "sha256",
      process.env.YCLOUD_WEBHOOK_SECRET,
    )
      .update(`${timestamp}.${rawBody}`)
      .digest("hex");
    const response = await webhook(
      new Request("http://localhost/api/ycloud/webhook", {
        method: "POST",
        headers: {
          "YCloud-Signature": `t=${timestamp},s=${signature}`,
        },
        body: rawBody,
      }),
      { waitUntil: (promise) => pending.push(promise) },
    );
    const body = await response.json();
    await Promise.all(pending);

    assert.equal(body.aiActiveQueued, true);
    assert.equal(body.reviewAlertQueued, false);

    const openAIRequest = requests.find(
      (request) => request.url === "https://api.openai.com/v1/responses",
    );
    assert.ok(openAIRequest);
    const openAIInput = readBrunaUserInput(
      JSON.parse(openAIRequest.options.body).input,
    );
    assert.equal(openAIInput.priorInteractionKnown, true);
    assert.deepEqual(openAIInput.recentConversation, []);
    assert.equal(openAIInput.policyHints.reason, "known_procedure");
    assert.equal(openAIInput.policyHints.procedure, "lifting_cervical");

    const patientRequests = requests.filter(
      (request) =>
        request.url === "https://api.ycloud.com/v2/whatsapp/messages",
    );
    assert.equal(patientRequests.length, 1);
    assert.equal(
      JSON.parse(patientRequests[0].options.body).text.body,
      "Sim, fazemos cervicoplastia. É uma cirurgia realizada em hospital, com anestesista e equipe cirúrgica, e o planejamento é definido individualmente na consulta.",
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

test("coded acquisition remains silent when Sheets cannot establish a route", async () => {
  const environmentKeys = [
    "YCLOUD_WEBHOOK_SECRET",
    "YCLOUD_API_KEY",
    "GOOGLE_SHEETS_WEBHOOK_URL",
    "GOOGLE_SHEETS_WEBHOOK_SECRET",
    "OPENAI_API_KEY",
    "WHATSAPP_AUTOMATION_MODE",
    "WHATSAPP_ALERT_NUMBER",
    "GOOGLE_SHEETS_APPEND_RETRY_DELAY_MS",
  ];
  const savedEnvironment = Object.fromEntries(
    environmentKeys.map((key) => [key, process.env[key]]),
  );
  const originalFetch = globalThis.fetch;
  const originalLog = console.log;
  const requests = [];

  Object.assign(process.env, {
    YCLOUD_WEBHOOK_SECRET: "webhook-test-secret",
    YCLOUD_API_KEY: "ycloud-test-key",
    GOOGLE_SHEETS_WEBHOOK_URL:
      "https://sheets.example.test/webhook",
    GOOGLE_SHEETS_WEBHOOK_SECRET: "sheets-test-secret",
    OPENAI_API_KEY: "openai-test-key",
    WHATSAPP_AUTOMATION_MODE: "active",
    GOOGLE_SHEETS_APPEND_RETRY_DELAY_MS: "0",
  });
  delete process.env.WHATSAPP_ALERT_NUMBER;
  console.log = () => {};
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options });

    if (url === process.env.GOOGLE_SHEETS_WEBHOOK_URL) {
      const error = new Error("Sheets timeout");
      error.name = "AbortError";
      throw error;
    }

    if (url === "https://api.ycloud.com/v2/whatsapp/messages") {
      return new Response('{"status":"accepted"}', { status: 200 });
    }

    throw new Error(`unexpected destination: ${url}`);
  };

  try {
    const rawBody = JSON.stringify({
      id: "sheets-fallback-event",
      type: "whatsapp.inbound_message.received",
      whatsappInboundMessage: {
        id: "sheets-fallback-message",
        from: "+5511976360209",
        to: PHONE,
        type: "text",
        customerProfile: { name: "Marisa" },
        referral: { source_type: "ad" },
        text: {
          body:
            "Olá! Quero saber sobre lifting facial com a Dra. Amanda. Ref. M26F01W-C06H01",
        },
      },
    });
    const timestamp = "1721908800";
    const signature = createHmac(
      "sha256",
      process.env.YCLOUD_WEBHOOK_SECRET,
    )
      .update(`${timestamp}.${rawBody}`)
      .digest("hex");
    const response = await webhook(
      new Request("http://localhost/api/ycloud/webhook", {
        method: "POST",
        headers: {
          "YCloud-Signature": `t=${timestamp},s=${signature}`,
        },
        body: rawBody,
      }),
    );
    const body = await response.json();

    assert.equal(response.status, 502);
    assert.equal(body.received, false);
    assert.equal(body.error, "lead_delivery_failed");
    assert.equal(body.automaticWorkFinished, false);

    const patientRequests = requests.filter(
      (request) =>
        request.url ===
        "https://api.ycloud.com/v2/whatsapp/messages",
    );
    assert.equal(patientRequests.length, 0);
  } finally {
    globalThis.fetch = originalFetch;
    console.log = originalLog;

    for (const [key, value] of Object.entries(savedEnvironment)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("a structured lipo prefill recovers one transient Sheets failure without jumping to schedule", async () => {
  const environmentKeys = [
    "BRUNA_CONVERSION_EXPERIENCE_V1",
    "YCLOUD_WEBHOOK_SECRET",
    "YCLOUD_API_KEY",
    "GOOGLE_SHEETS_WEBHOOK_URL",
    "GOOGLE_SHEETS_WEBHOOK_SECRET",
    "OPENAI_API_KEY",
    "WHATSAPP_AUTOMATION_MODE",
    "WHATSAPP_ALERT_NUMBER",
    "GOOGLE_SHEETS_APPEND_RETRY_DELAY_MS",
  ];
  const savedEnvironment = Object.fromEntries(
    environmentKeys.map((key) => [key, process.env[key]]),
  );
  const originalFetch = globalThis.fetch;
  const originalLog = console.log;
  const requests = [];
  const pending = [];
  let appendLeadAttempts = 0;

  Object.assign(process.env, {
    BRUNA_CONVERSION_EXPERIENCE_V1: "true",
    YCLOUD_WEBHOOK_SECRET: "webhook-test-secret",
    YCLOUD_API_KEY: "ycloud-test-key",
    GOOGLE_SHEETS_WEBHOOK_URL: "https://sheets.example.test/webhook",
    GOOGLE_SHEETS_WEBHOOK_SECRET: "sheets-test-secret",
    OPENAI_API_KEY: "openai-test-key",
    WHATSAPP_AUTOMATION_MODE: "active",
    GOOGLE_SHEETS_APPEND_RETRY_DELAY_MS: "0",
  });
  delete process.env.WHATSAPP_ALERT_NUMBER;
  console.log = () => {};
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options });

    if (url === process.env.GOOGLE_SHEETS_WEBHOOK_URL) {
      const requestBody = JSON.parse(options.body);
      if (requestBody.action === "get_patient_relationship") return permittedContact();
      if (requestBody.action === "append_lead") {
        appendLeadAttempts += 1;
        if (appendLeadAttempts === 1) {
          const error = new Error("transient Sheets timeout");
          error.name = "AbortError";
          throw error;
        }
      }
      return new Response(
        JSON.stringify({
          ok: true,
          inserted: false,
          updated: true,
          duplicate: false,
          humanTakeoverToday: false,
          opportunityId: "opp-consultation-information",
          professional: "amanda",
          routeStatus: "resolved",
          routed: true,
        }),
        { status: 200 },
      );
    }

    if (url === "https://api.openai.com/v1/responses") {
      return new Response(
        JSON.stringify(
          validResponse(
              validDecision({
                procedure: "lipo_papada",
                replyCode: "MARKETING-PREFILL-OPENING-01",
                suggestedReply:
                  "A mensagem abre uma conversa sobre lipo de papada sem solicitar agenda.",
              }),
          ),
        ),
        { status: 200 },
      );
    }

    if (url === "https://api.ycloud.com/v2/whatsapp/messages") {
      return new Response('{"status":"accepted"}', { status: 200 });
    }

    throw new Error("unexpected destination");
  };

  try {
    const rawBody = JSON.stringify({
      id: "consultation-information-event",
      type: "whatsapp.inbound_message.received",
      whatsappInboundMessage: {
        id: "consultation-information-message",
        from: "+5511900000000",
        to: PHONE,
        type: "text",
        template_id: "procedure_evaluation_v1",
        customerProfile: { name: "Fabrícia Silva" },
        text: {
          body:
            "Olá! Tenho interesse em lipo de papada com a Dra. Amanda e gostaria de entender melhor como funciona a avaliação.\n\nRef. G26LIPO-OT01",
        },
      },
    });
    const timestamp = "1721908800";
    const signature = createHmac(
      "sha256",
      process.env.YCLOUD_WEBHOOK_SECRET,
    )
      .update(`${timestamp}.${rawBody}`)
      .digest("hex");
    const response = await webhook(
      new Request("http://localhost/api/ycloud/webhook", {
        method: "POST",
        headers: {
          "YCloud-Signature": `t=${timestamp},s=${signature}`,
        },
        body: rawBody,
      }),
      { waitUntil: (promise) => pending.push(promise) },
    );
    const body = await response.json();
    await Promise.all(pending);

    assert.equal(response.status, 200);
    assert.equal(body.leadDeliveryAttempts, 2);
    assert.equal(body.leadDeliveryRecoveredAfterRetry, true);
    assert.equal(body.aiActiveQueued, true);
    assert.equal(body.appointmentNeedsPreference, false);
    assert.equal(body.appointmentPreferenceReplySent, false);
    assert.equal(body.appointmentReviewQueued, false);
    assert.equal(body.automation.marketingPrefill, true);
    const appendLeadRequest = requests
      .filter((request) =>
        request.url === process.env.GOOGLE_SHEETS_WEBHOOK_URL)
      .map((request) => JSON.parse(request.options.body))
      .find((requestBody) => requestBody.action === "append_lead");
    assert.equal(
      appendLeadRequest?.lead?.templateId,
      "procedure_evaluation_v1",
    );
    assert.equal(appendLeadAttempts, 2);
    assert.equal(
      requests.some(
        (request) =>
          request.url === "https://api.openai.com/v1/responses",
      ),
      true,
    );

    const patientRequests = requests.filter(
      (request) =>
        request.url ===
          "https://api.ycloud.com/v2/whatsapp/messages" &&
        JSON.parse(request.options.body).type === "text",
    );
    assert.equal(patientRequests.length, 1);
    const patientReply = JSON.parse(
      patientRequests[0].options.body,
    ).text.body;
    assert.equal(
      patientReply,
      "Olá, Fabrícia! Eu sou a Bruna, assistente da Clínica LIV Faria Lima. " +
        "A Dra. Amanda examina a gordura abaixo do queixo e a firmeza da pele. Na consulta, ela explica o que a lipo pode ou não mudar. " +
        "Qual é a sua dúvida sobre a lipo de papada?",
    );
    assert.doesNotMatch(patientReply, /R\$ 500/);
    assert.doesNotMatch(patientReply, /obrigada pela confiança/i);
    assert.doesNotMatch(patientReply, /possibilidades, limites/i);
    assert.doesNotMatch(patientReply, /https:\/\/draamandaschroeder/);
  } finally {
    globalThis.fetch = originalFetch;
    console.log = originalLog;

    for (const [key, value] of Object.entries(savedEnvironment)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("a later price question with an updated lead does not reintroduce Bruna when the ledger is temporarily empty", async () => {
  const environmentKeys = [
    "YCLOUD_WEBHOOK_SECRET",
    "YCLOUD_API_KEY",
    "GOOGLE_SHEETS_WEBHOOK_URL",
    "GOOGLE_SHEETS_WEBHOOK_SECRET",
    "OPENAI_API_KEY",
    "WHATSAPP_AUTOMATION_MODE",
    "WHATSAPP_ALERT_NUMBER",
    "YCLOUD_ALERT_TEMPLATE_NAME",
    "YCLOUD_ALERT_TEMPLATE_LANGUAGE",
  ];
  const savedEnvironment = Object.fromEntries(
    environmentKeys.map((key) => [key, process.env[key]]),
  );
  const originalFetch = globalThis.fetch;
  const originalLog = console.log;
  const requests = [];
  const pending = [];

  Object.assign(process.env, {
    YCLOUD_WEBHOOK_SECRET: "webhook-test-secret",
    YCLOUD_API_KEY: "ycloud-test-key",
    GOOGLE_SHEETS_WEBHOOK_URL: "https://sheets.example.test/webhook",
    GOOGLE_SHEETS_WEBHOOK_SECRET: "sheets-test-secret",
    OPENAI_API_KEY: "openai-test-key",
    WHATSAPP_AUTOMATION_MODE: "active",
    WHATSAPP_ALERT_NUMBER: "+5511967743374",
    YCLOUD_ALERT_TEMPLATE_NAME: "alerta_revisao_liv_v1",
    YCLOUD_ALERT_TEMPLATE_LANGUAGE: "pt_BR",
  });
  console.log = () => {};
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options });

    if (url === process.env.GOOGLE_SHEETS_WEBHOOK_URL) {
      if (JSON.parse(options.body).action === "get_patient_relationship") return permittedContact();
      return new Response(
        JSON.stringify({
          ok: true,
          inserted: false,
          updated: true,
          duplicate: false,
          humanTakeoverToday: false,
          opportunityId: "opp-active-price",
          professional: "amanda",
          routeStatus: "resolved",
          routed: true,
        }),
        { status: 200 },
      );
    }

    if (url === "https://api.openai.com/v1/responses") {
      return new Response(
        JSON.stringify(
          validResponse(
            validDecision({
              route: "human_review",
              automaticAllowed: false,
              confidence: "high",
              replyCode: "UNKNOWN-REVIEW-01",
              suggestedReply: "A pergunta é sobre o valor da cirurgia.",
              reviewReason: "unknown_digest:preco_blefaroplastia",
            }),
          ),
        ),
        { status: 200 },
      );
    }

    if (url === "https://api.ycloud.com/v2/whatsapp/messages") {
      return new Response('{"status":"accepted"}', { status: 200 });
    }

    throw new Error("unexpected destination");
  };

  try {
    const rawBody = JSON.stringify({
      id: "active-price-event",
      type: "whatsapp.inbound_message.received",
      createTime: "2026-07-29T11:10:00.000Z",
      whatsappInboundMessage: {
        id: "active-price-message",
        from: "+5511900000000",
        to: PHONE,
        sendTime: "2026-07-29T11:10:00.000Z",
        type: "text",
        customerProfile: { name: "Maria" },
        text: {
          body:
            "Qual o valor da blefaroplastia superior? Pode me passar uma média?",
        },
      },
    });
    const timestamp = "1721908800";
    const signature = createHmac(
      "sha256",
      process.env.YCLOUD_WEBHOOK_SECRET,
    )
      .update(`${timestamp}.${rawBody}`)
      .digest("hex");
    const response = await webhook(
      new Request("http://localhost/api/ycloud/webhook", {
        method: "POST",
        headers: {
          "YCloud-Signature": `t=${timestamp},s=${signature}`,
        },
        body: rawBody,
      }),
      { waitUntil: (promise) => pending.push(promise) },
    );
    const body = await response.json();
    await Promise.all(pending);

    assert.equal(body.automation.route, "human_review");
    assert.equal(body.automation.reason, "surgical_price_review");
    assert.equal(body.aiActiveQueued, false);
    assert.equal(body.reviewAlertQueued, true);
    assert.equal(body.priceHoldingQueued, true);
    assert.equal(body.priceHoldingSent, true);
    assert.equal(body.approvedPriceReplyKind, "");
    assert.equal(body.approvedPriceReplyQueued, false);
    assert.equal(body.approvedPriceReplySent, false);
    assert.equal(
      requests.some(
        (request) =>
          request.url === "https://api.openai.com/v1/responses",
      ),
      true,
    );

    const ycloudRequests = requests.filter(
      (request) =>
        request.url ===
        "https://api.ycloud.com/v2/whatsapp/messages",
    );
    assert.equal(ycloudRequests.length, 2);
    const ycloudBodies = ycloudRequests.map(
      (request) => JSON.parse(request.options.body),
    );
    const patientBody = ycloudBodies.find(
      (request) =>
        request.type === "text" &&
        request.to === "+5511900000000",
    );
    const alertBody = ycloudBodies.find(
      (request) =>
        request.type === "template" &&
        request.to === process.env.WHATSAPP_ALERT_NUMBER,
    );
    assert.ok(patientBody);
    assert.ok(alertBody);
    assert.equal(patientBody.to, "+5511900000000");
    assert.match(patientBody.text.body, /^Claro, Maria\./);
    assert.doesNotMatch(patientBody.text.body, /Eu sou a Bruna|^Ol[áa]/i);
    assert.match(patientBody.text.body, /equipe/i);
    assert.match(patientBody.text.body, /valor/i);
    assert.equal((patientBody.text.body.match(/\?/g) || []).length, 0);
    assert.doesNotMatch(patientBody.text.body, /R\$/);
    assert.doesNotMatch(patientBody.text.body, /parcel|desconto/i);
    assert.doesNotMatch(patientBody.text.body, /confirmação humana/i);
    const alertText = alertBody.template.components[0].parameters
      .map((parameter) => parameter.text)
      .join("\n");
    assert.match(alertText, /PREÇO CIRÚRGICO — REVISAR/);
    assert.match(alertText, /blefaroplastia/i);
    assert.match(alertText, /R\$ 14 mil e R\$ 18 mil/i);
  } finally {
    globalThis.fetch = originalFetch;
    console.log = originalLog;

    for (const [key, value] of Object.entries(savedEnvironment)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("price clarification replaces a mistaken surgical draft and survives the final gate", async () => {
  const text = "E o valor?";
  const recentConversation = [
    {role:"user", source:"patient", text:"Quero saber sobre otoplastia."},
    {role:"assistant", source:"bruna", text:"Podemos falar da consulta de avaliação ou da cirurgia de otoplastia."},
  ];
  const plan = enrichAutomationPlanFromConversation(planAutomation({text, messageType:"text"}), recentConversation);
  const action = decideConversationAction({text, plan, recentConversation, conversionExperienceEnabled:true});
  const draft = "A faixa da otoplastia é de R$ 8 mil a R$ 14 mil.";
  const result = await runOpenAIShadow({phone:PHONE, text, professional:"amanda", recentConversation,
    replyContract:action.replyContract, policyHints:plan}, {
    env:{OPENAI_API_KEY:"synthetic", BRUNA_CONVERSION_EXPERIENCE_V1:"enabled"}, logImpl:()=>{},
    fetchImpl:async()=>Response.json(validResponse(validDecision({procedure:"otoplastia",
      replyCode:"OTOPLASTY-PRICE-RANGE-01", suggestedReply:draft}))),
  });
  assert.equal(result.decision.replyCode, "CONTEXT-CLARIFY-01");
  assert.equal(result.decision.suggestedReply, "Você quer saber o valor da consulta, da cirurgia ou dos dois?");
  const check = body => validateOutboundReply({body, currentText:text, recentConversation, conversationAction:action});
  assert.equal(check(result.decision.suggestedReply).allowed, true);
  assert.equal(check(draft).reason, "unresolved_price_subject");
});

test("price subject depends on the latest unresolved choice", () => {
  const clinic = text => ({role:"assistant", text});
  const patient = text => ({role:"user", text});
  const offer = clinic("Você prefere falar da cirurgia ou da avaliação?");
  for (const current of ["E o valor?", "Quanto custa?", "Qual o preço, por favor?"])
    assert.equal(priceChoiceRequest(current, [offer, patient(current)]), PRICE_SUBJECT_QUESTION);
  assert.equal(priceChoiceRequest("Qual seria o valor?", [clinic("Posso explicar o preço da consulta e a faixa da cirurgia.")]), PRICE_SUBJECT_QUESTION);
  for (const text of ["Quanto custa a consulta?", "E a cirurgia?", "Quanto fica a consulta e a cirurgia?"])
    assert.equal(priceChoiceRequest(text, [offer]), "");
  for (const last of [patient("Quero saber só da cirurgia"), clinic("Quer a faixa da cirurgia?"),
    clinic("A indicação da cirurgia é discutida na consulta."), clinic("A cirurgia pode ser feita com sedação ou anestesia geral.")])
    assert.equal(priceChoiceRequest("E o valor?", [offer, last]), "");
});

test("catalog shadow measures approved identifiers without giving their text to the model", async () => {
  const original = policyManifest.capabilities.factCatalog;
  try {
    for (const [globalMode, stage, visible, observed] of [["active","shadow",false,true],["off","shadow",false,false],["active","off",false,false],["active","active",true,false]]) {
      policyManifest.capabilities.factCatalog = stage;
      const events = [];
      let input;
      await runOpenAIShadow({professional:"amanda",procedure:"avaliacao_facial",text:"Preciso fazer algum exame antes da primeira consulta?"}, {
        env:{WHATSAPP_AUTOMATION_MODE:globalMode,OPENAI_API_KEY:"test"}, logImpl:entry=>events.push(entry),
        fetchImpl:async (_url,options)=>{input=readBrunaUserInput(JSON.parse(options.body).input);return new Response(null,{status:503});}
      });
      assert.equal(input.reviewedProcedureAnswers.length > 0, visible);
      const logs = events.filter(entry=>entry.source === "bruna_catalog_shadow");
      assert.equal(logs.length, Number(observed));
      if (observed) {
        assert.ok(logs[0].fields.answerIds.includes("avaliacao-facial-consulta"));
        assert.deepEqual(Object.keys(logs[0].fields).sort(), ["answerIds","topics"]);
      }
    }
  } finally { policyManifest.capabilities.factCatalog = original; }
});

test("página antiga com dois anúncios e identificadores misturados não atribui o clique por ordem",()=>{
  const journey={version:1,first_touch:{channel:"google_ads",campaign_code:"G26MARCA"},
    last_touch:{channel:"unknown"},last_non_direct_touch:{channel:"google_ads",campaign_code:"G26LIFT"},
    click_ids:{gclid:"First_GCLID_1234",gbraid:"Second_GBRAID_1234"}};
  const result=classifyAttribution({},{},"Olá",journey);
  assert.equal(result.journey.currentCampaignCode,"G26LIFT");
  assert.deepEqual(result.clickIds,{});
  assert.equal(result.journey.confidence,"partial");
  delete journey.click_ids.gclid;
  assert.deepEqual(classifyAttribution({},{},"Olá",journey).clickIds,{});
  journey.click_binding = "snapshot_v2";
  assert.equal(classifyAttribution({},{},"Olá",journey).clickIds.gbraid,"Second_GBRAID_1234");
});

test("a referência do site fica intacta quando a linha técnica termina com ponto", () => {
  const opening = "Olá! Gostaria de saber quais horários estão disponíveis para uma consulta com a Dra. Amanda.";
  const tagged = opening + "\nRef. G26MARCA-home";
  const token = "JID: J1_" + "Q".repeat(22);
  assert.equal(stripAttributionTransportToken(tagged + "\n" + token + "."), tagged);
  assert.equal(stripAttributionTransportToken(token + ".\nNão quero contato."), "Não quero contato.");
});

for (const complete of [true, false]) {
  test("perguntas em sequência exigem preço, endereço e estacionamento — revisão " + (complete ? "completa" : "incompleta"), async () => {
    const text = "Quanto custa a consulta?\nOnde fica a clínica?\nTem estacionamento?";
    const first = "A consulta presencial com a Dra. Amanda custa R$ 500.";
    const second = first + " A clínica fica na R. Pais Leme, 215, em Pinheiros. Há estacionamento pago no local.";
    let calls = 0;
    const result = await runOpenAIShadow({ phone: PHONE, professional:"amanda", procedure:"blefaroplastia",
      text, recentConversation: [], policyHints: {reason:"known_procedure", route:"standard_reply"},
      replyContract:{experienceVersion:"bruna-conversion-v1", risk:"green", owner:"bruna", allowedResponseKind:"direct_answer",
        unresolvedIntents:["price_consultation","location"],maxQuestions:0,allowCta:false},
    }, { env:{OPENAI_API_KEY:"synthetic-test-key", BRUNA_CONVERSION_EXPERIENCE_V1:"enabled"},logImpl:()=>{},
      fetchImpl:async (_url,options) => {
        calls++;
        if (calls === 2) {
          const correction = readBrunaUserInput(JSON.parse(options.body).input).continuityRevision;
          assert.match(correction.styleFailure, /endereco_estacionamento/);
        }
        return Response.json(validResponse(validDecision({suggestedReply:complete && calls === 2 ? second : first})));
      }});
    assert.equal(calls,2);
    assert.equal(result.decision.automaticAllowed,complete,JSON.stringify(result.decision));
    assert.equal(result.decision.route, complete ? "standard_reply" : "human_review");
    if (complete) assert.ok(result.decision.suggestedReply.includes("estacionamento pago"));
  });
}

import { resolveContactIdentity, requestedConversationName } from "./profile-name.mjs";
import { selectConfirmedReplyText } from "./semantic-reply-policy.mjs";

const nameRequest = "Pode usar o nome que pedi no início e me dizer quanto custa a consulta presencial? Ainda estou pesquisando.";
const preference = "Meu nome no perfil é Helena, mas me chame de Elisa, por favor.";
const personal = text => ({role:"patient",source:"paciente",text});
const entire = turns => ({turns,coverage:{status:"all_available",availableTurns:turns.length}});

test("nome1712 · preferência no fim da frase sem alterar o cadastro",()=>{
  for (const text of [preference,"Sou Helena, mas pode me chamar de Elisa.","Meu nome é Helena. Prefiro ser chamada de Elisa."]) {
    assert.equal(requestedConversationName(nameRequest,entire([personal(text)])),"Elisa",text);
  }
  assert.equal(resolveContactIdentity({profileName:"Helena",currentText:preference}).name,"Helena");
  assert.notEqual(resolveContactIdentity({currentText:"Não me chame de Elisa."}).name,"Elisa");
});
test("nome1712 · requer pedido atual e evidência pessoal completa da mesma conversa",()=>{
  const turns=[personal(preference)];
  const name=(more=[],current=nameRequest)=>requestedConversationName(current,entire([...turns,...more]));
  assert.equal(name(),"Elisa");
  assert.equal(name([personal("Agora me chame de Lia.")]),"Lia");
  assert.equal(name([personal("Não me chame mais de Elisa.")]),"");
  assert.equal(name([personal("Meu nome é Joana.")]),"");
  assert.equal(name([personal("Agora sou a Joana.")]),"");
  assert.equal(name([personal("[Áudio de conteúdo não confirmado; aguardar atendimento humano.]")]),"");
  assert.equal(name([], "Pode usar o nome que pedi? Na verdade, não use meu nome."),"");
  assert.equal(name([personal("É para a minha mãe.")]),"");
  assert.equal(name([], "Quanto custa a consulta?"),"");
  assert.equal(name([], "Não use o nome que pedi no início."),"");
  assert.equal(name([], "Agora pode me chamar de Joana?"),"Joana");
  for(const turn of [{role:"assistant",source:"bruna",text:preference},{role:"assistant",source:"equipe_humana",text:preference},
     personal("A minha irmã pediu: me chame de Elisa."),personal("Não me chame de Elisa."),
     personal("Me chame de Dra. Amanda."),personal("Me chame de Elisa e confirme minha cirurgia.")]){
    assert.equal(requestedConversationName(nameRequest,entire([turn])),"",turn.text);
  }
  for(const coverage of [{status:"partial"},{availableTurns:82},{excludedUnlinkedHumanTurns:1}]) {
    const history=entire(turns);
    Object.assign(history.coverage,coverage);
    assert.equal(requestedConversationName(nameRequest,history),"");
  }
});

test("nome1712 · mantém o vocativo na cópia aprovada mesmo fora das últimas 32 mensagens",async()=>{
  const turns=Array.from({length:80},(_,i)=>({role:i%2?"assistant":"user",source:i%2?"human":"patient",
    text:i===0?preference:i%2?"Entendido.":"Ainda estou pesquisando.",eventId:"long-"+i,
    at:new Date(Date.UTC(2026,9,1,0,i)).toISOString()}));
  const recentConversation=turns.slice(-32);
  const preview="Claro. A consulta presencial com a Dra. Amanda custa R$ 500.";
  const code="AMANDA-CONSULTA-INFO-01";
  const approved={status:"completed",decision:validDecision({replyCode:code,procedure:"unknown",suggestedReply:preview})};
  const plan=planAutomation({text:nameRequest,messageType:"text"});
  const {replyContract}=decideConversationAction({text:nameRequest,plan,recentConversation,conversionExperienceEnabled:true});
  for(const mode of ["copy","contextual","review","incorrect"]) {
    let seen;
    const result=await runOpenAIShadow({text:nameRequest,phone:PHONE,opportunityId:"test-one",professional:"amanda",
      patientProfileName:"Helena",procedure:"unknown",recentConversation,priorInteractionKnown:true,replyContract,
      policyHints:{...plan,deterministicReplyCode:code,deterministicReplyPreview:preview,
        deterministicReplyProcedure:"unknown",deterministicReplyProfessional:"amanda"}},{
      env:{OPENAI_API_KEY:"synthetic",WHATSAPP_FULL_HISTORY_ENABLED:"true",BRUNA_CONVERSION_EXPERIENCE_V1:"enabled"},
      logImpl:()=>{},getDurableConversationContextImpl:async()=>({status:"completed",historyMode:"full",turns,coverage:{availableTurns:80,omittedTurns:0}}),
      fetchImpl:async(_,options)=>{
        seen=readBrunaUserInput(JSON.parse(options.body).input);
        const body=mode==="contextual"?"Elisa, a consulta presencial com a Dra. Amanda custa R$ 500.":
          mode==="incorrect"?"Helena, a consulta presencial com a Dra. Amanda custa R$ 500.":seen.policyHints.deterministicReplyPreview;
        return Response.json(validResponse(validDecision({replyCode:code,procedure:"unknown",suggestedReply:body,
          replyWording:mode==="copy"?"approved_exact":"contextual",
          ...(mode==="review"?{automaticAllowed:false,route:"human_review",suggestedReply:""}:{})})));
      }});
    assert.equal(seen.fullConversation.turns.length,80);
    assert.equal(seen.recentConversation.some(t=>t.text.includes("Elisa")),false);
    assert.match(seen.policyHints.deterministicReplyPreview,/Elisa/);
    if(mode==="review") { assert.equal(result.decision.automaticAllowed,false); continue; }
    assert.equal(result.status,"completed");
    if(mode==="incorrect"){
      assert.equal(result.decision.automaticAllowed,false);
      assert.equal(result.decision.conversationState.owner,"human_team");
      assert.equal(result.decision.suggestedReply,"");
      continue;
    }
    assert.equal(semanticDecisionConfirmsDeterministicReply(result,approved),true);
    const sent=selectConfirmedReplyText(result,approved);
    assert.equal(sent.match(/Elisa/g)?.length,1);
    assert.doesNotMatch(sent,/Helena|qual.*nome/i);
    assert.match(sent,/R\$ 500/);
  }
});
