import { readBrunaUserInput } from "../../../scripts/bruna-test-input.mjs";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { runOpenAIShadow } from "./openai-shadow.mjs";
import { runLeadClassifier } from "./lead-classifier.mjs";
import { reviewScheduledFollowupContext } from "./scheduled-followup-context-review.mjs";
import { handleYCloudWebhook } from "../ycloud-webhook.mjs";

// Synthetic fixtures only. Every network request is intercepted.
const env = {
  OPENAI_API_KEY: "synthetic",
  OPENAI_MODEL: "old-general-model", OPENAI_BRUNA_MODEL: "old-bruna-model",
  OPENAI_CLASSIFIER_MODEL: "old-classifier-model",
  OPENAI_REASONING_EFFORT: "low", OPENAI_BRUNA_REASONING_EFFORT: "high",
  OPENAI_CLASSIFIER_REASONING_EFFORT: "high",
};
const history = [
  { direction: "IN", role: "user", text: "Gostaria de entender a avaliação.", at: "2026-10-11T13:00:00Z" },
  { direction: "OUT", role: "assistant", source: "bruna", text: "A avaliação é individual.", at: "2026-10-11T13:01:00Z" },
];
for (const [name, model, effort, run] of [
  ["conversation and human-resume", "gpt-6.2-sol", "medium", options => runOpenAIShadow({ phone: "+5511900000000", text: "Como funciona?", recentConversation: history }, options)],
  ["lead classification", "gpt-6.1-terra", "low", options => runLeadClassifier({ phone: "+5511900000000", messages: history }, options)],
  ["scheduled follow-up review", "gpt-6.1-sol", "medium", options => reviewScheduledFollowupContext({ patientPhone: "+5511900000000", body: "Sobre a avaliação, ficou alguma dúvida?", recentConversation: history, humanApproved: true }, options)],
]) {
  test(`${name} always requests the versioned profile despite stale environment overrides`, async () => {
    const requests = [];
    await run({ env, fetchImpl: async (url, options) => {
      assert.equal(url, "https://api.openai.com/v1/responses");
      requests.push(JSON.parse(options.body));
      return new Response("{}", { status: 503 });
    } });
    assert.equal(requests.length, 1);
    assert.equal(requests[0].model, model);
    assert.equal(requests[0].reasoning.effort, effort);
    assert.equal(requests[0].store, false);
    assert.equal(requests[0].max_output_tokens, 4096);
  });
  test(`${name} fails closed on incomplete output without retrying a different model`, async () => {
    let calls = 0;
    const outcome = await run({ env, fetchImpl: async () => {
      calls++;
      return new Response(JSON.stringify({ status: "incomplete", incomplete_details: { reason: "max_output_tokens" }, output_text: "{}" }));
    } });
    assert.equal(calls, 1);
    assert.equal(outcome.status, "failed");
    assert.equal(outcome.errorCode, "incomplete_response");
    assert.notEqual(outcome.allowed, true);
  });
}

test("webhook keeps contextual consultation wording through the actual outbound gate", async t => {
  const secret = "synthetic-sol61-secret";
  const sheets = "https://sheets.example.test/webhook";
  const settings = { ...env, YCLOUD_WEBHOOK_SECRET: secret, YCLOUD_API_KEY: "synthetic",
    GOOGLE_SHEETS_WEBHOOK_URL: sheets, GOOGLE_SHEETS_WEBHOOK_SECRET: "synthetic",
    WHATSAPP_AUTOMATION_MODE: "active", WHATSAPP_INBOUND_BACKGROUND_ENABLED: "true",
    WHATSAPP_HUMAN_REPLY_GUARD_MS: "0", WHATSAPP_REPLY_DEBOUNCE_DETERMINISTIC_MS: "0",
    WHATSAPP_REPLY_DEBOUNCE_AI_MS: "0", BRUNA_CONVERSION_EXPERIENCE_V1: "enabled" };
  const previous = Object.fromEntries(Object.keys(settings).map(key => [key, process.env[key]]));
  Object.assign(process.env, settings);
  t.after(() => { for (const [key, value] of Object.entries(previous)) {
    if (value === undefined) delete process.env[key]; else process.env[key] = value;
  } });
  const logs = [];
  t.mock.method(console, "log", (...parts) => logs.push(parts));
  const draft = "A consulta presencial com a Dra. Amanda custa R$ 500. É o momento de conversar sobre o que você busca e esclarecer suas dúvidas, sem precisar decidir por uma cirurgia agora.";
  const sent = [];
  let modelCalls = 0;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const data = JSON.parse(options.body);
    if (url === sheets && data.action === "get_patient_relationship")
      return Response.json({ ok: true, relationship: { contactPreferenceChecked: true, neverBotReply: false } });
    if (url === sheets) return new Response(JSON.stringify(data.action === "get_conversation_context"
      ? { ok: true, turns: history, professional: "amanda", opportunityId: "synthetic-sol61" }
      : { ok: true, sent: true, updated: true, duplicate: false, routed: true, routeStatus: "resolved",
        professional: "amanda", opportunityId: "synthetic-sol61", humanTakeoverToday: false,
        patientRelationship: { found: false } }));
    if (url === "https://api.openai.com/v1/responses") {
      modelCalls++;
      const input = readBrunaUserInput(data.input);
      assert.equal(input.policyHints.deterministicReplyCode, "AMANDA-CONSULTA-INFO-01");
      assert.equal(data.model, "gpt-6.2-sol");
      return new Response(JSON.stringify({ model: "gpt-6.2-sol", output_text: JSON.stringify({
        route: "standard_reply", confidence: "high", automaticAllowed: true, urgent: false,
        professional: "amanda", procedure: input.procedureContext || "unknown", replyCode: "AMANDA-CONSULTA-INFO-01",
        replyWording: "contextual", suggestedReply: draft, reviewReason: "",
        conversationState: { activeTopic: "consulta", patientAct: "question", refersToEventId: "",
          lastClinicQuestion: "", lastClinicOffer: "", unresolvedQuestions: [], factsAlreadyProvided: ["consulta"],
          owner: "bruna", nextExpectedAction: "aguardar", ambiguity: "", contextConfidence: "high" },
      }) }));
    }
    assert.equal(url, "https://api.ycloud.com/v2/whatsapp/messages", "unexpected network destination");
    sent.push(data);
    return new Response('{"status":"accepted"}');
  });
  const payload = { id: "synthetic-sol61-event", type: "whatsapp.inbound_message.received", createTime: "2026-10-11T13:02:00Z",
    whatsappInboundMessage: { id: "synthetic-sol61-message", from: "+5511900000000", to: "+5511900000001",
      sendTime: "2026-10-11T13:02:00Z", type: "text", text: { body: "Qual o valor da consulta com a Dra. Amanda?" } } };
  const body = JSON.stringify(payload), timestamp = String(Math.floor(Date.now() / 1000));
  const signature = createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
  const response = await handleYCloudWebhook(new Request("https://example.test/api/ycloud/webhook", {
    method: "POST", headers: { "content-type": "application/json", "ycloud-signature": `t=${timestamp},s=${signature}` }, body,
  }), { livInboundBackground: true }, { registerInboundRecoveryImpl: async () => ({ status: "completed" }) });
  const outcome = await response.json();
  assert.ok(modelCalls > 0, JSON.stringify(outcome));
  const replies = sent.filter(message => message.to === "+5511900000000");
  assert.equal(replies.length, 1, JSON.stringify({ outcome, logs }));
  assert.equal(replies[0].text.body, draft);
});

async function simulateProfileRequest(t, scenario) {
  const { refreshInboundReplyContext } = await import("./inbound-reply-context.mjs");
  const { buildOfficialChannelsReply } = await import("./patient-replies.mjs");
  const secret = "profile-synthetic";
  const sheets = "https://sheets.example.test/webhook";
  const blobs = "https://blobs.example.test";
  const settings = {
    ...env, YCLOUD_WEBHOOK_SECRET: secret, YCLOUD_API_KEY: "synthetic",
    GOOGLE_SHEETS_WEBHOOK_URL: sheets, GOOGLE_SHEETS_WEBHOOK_SECRET: "synthetic",
    WHATSAPP_AUTOMATION_MODE: "active", WHATSAPP_INBOUND_BACKGROUND_ENABLED: "true",
    WHATSAPP_FULL_HISTORY_ENABLED: "true", WHATSAPP_HUMAN_REPLY_GUARD_MS: "500",
    WHATSAPP_REPLY_DEBOUNCE_AI_MS: "0", BRUNA_CONVERSION_EXPERIENCE_V1: "enabled",
    NETLIFY_BLOBS_CONTEXT: Buffer.from(JSON.stringify({
      siteID: "test", token: "synthetic", edgeURL: blobs, uncachedEdgeURL: blobs,
    })).toString("base64"),
  };
  for (const [key, value] of Object.entries(settings)) {
    const previous = process.env[key];
    process.env[key] = value;
    t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous; });
  }
  const phone = "+5511900000000";
  const at = "2026-10-13T14:03:50Z";
  const patient = (second, text) => ({role: "patient", source: "paciente", text,
    at: "2026-10-13T14:03:" + second + "Z", eventId: "profile-" + second});
  const gallery = scenario === "gallery";
  const turns = [
    {role: "assistant", source: "bruna", text: "Posso explicar como é a avaliação de lifting facial.",
      eventId: "prior-bot", at: "2026-10-13T14:02:18Z"},
    patient(10, "Vocês têm Instagram?"),
    patient(30, "Estou no exterior e volto ao Brasil em março."),
    patient(20, gallery ? "Queria acompanhar o antes e depois." : "Queria acompanhar o trabalho da Dra."),
  ];
  const current = patient(50, "Tenho 38 anos e quero um resultado natural, sem ficar artificial.");
  const profile = buildOfficialChannelsReply({ introduceBruna: false,
    currentText: [turns[1], turns[3], turns[2], current].map(t => t.text).join("\n") });
  assert.match(profile, /instagram\.com\/dra\.amanda_plastica/);
  assert.match(profile, /resultado natural/);
  assert.match(profile, /voltar em março/);
  assert.doesNotMatch(profile, /garant|promet|já reservei|antes e depois/i);
  const code = gallery ? "AMANDA-ANTES-DEPOIS-01" : "AMANDA-OFFICIAL-LINKS-01";
  let approved = profile;
  const store = new Map(), calls = [], sent = [], logs = [];
  let version = 0, claimed = false, preferenceReads = 0;
  const now = Date.now;
  let elapsed = 0;
  t.mock.method(Date, "now", () => now() + elapsed);
  t.mock.method(console, "log", line => logs.push(String(line)));
  t.mock.method(globalThis, "fetch", async (url, options = {}) => {
    if (String(url).startsWith(blobs + "/")) {
      const key = new URL(url).pathname, entry = store.get(key), headers = new Headers(options.headers);
      if (options.method.toUpperCase() === "PUT") {
        if ((headers.has("if-none-match") && entry) ||
            (headers.has("if-match") && headers.get("if-match") !== entry?.etag)) return new Response(null, {status: 412});
        const etag = String(++version);
        const value = await new Response(options.body).text();
        store.set(key, {body: value, etag});
        if (key.includes("liv-whatsapp-outbound-replies-v1") && JSON.parse(value).status === "processing") {
          claimed = true;
          if (scenario === "late-human") {
            const { markHumanTakeover } = await import("./human-resume-queue.mjs");
            await markHumanTakeover({phone, eventId: "synthetic-late", at: new Date().toISOString()});
          }
        }
        return new Response(null, {headers: {etag}});
      }
      if (options.method.toUpperCase() === "DELETE") { store.delete(key); return new Response(null, {status: 204}); }
      return entry ? new Response(entry.body, {headers: {etag: entry.etag}}) : new Response(null, {status: 404});
    }
    const data = JSON.parse(options.body);
    if (url === sheets) {
      if (data.action === "get_patient_relationship") {
        preferenceReads++;
        if (scenario === "human-during-check") {
          const { markHumanTakeover } = await import("./human-resume-queue.mjs");
          await markHumanTakeover({phone, eventId:"synthetic-check", at:new Date().toISOString()});
        }
        if (scenario === "newer-during-check") {
          const { markLatestInboundForReply } = await import("./reply-debounce.mjs");
          await markLatestInboundForReply({phone, eventId:"synthetic-update", eventAt:"2026-10-13T14:04:00Z"});
        }
        return Response.json({ ok: true, relationship: { contactPreferenceChecked: true, neverBotReply: false } });
      }
      const full = data.action === "get_conversation_context" && data.conversation?.historyMode === "full";
      if (full) elapsed += 5_900;
      return Response.json({ok: true, inserted: true, routed: true, routeStatus: "resolved_by_open_opportunity",
        professional: "amanda", opportunityId: "synthetic-op", humanTakeoverToday: false,
        patientRelationship: {found: false}, pendingCommitments: [], turns,
        ...(full ? {historyMode: "full", coverage: {availableTurns: turns.length, returnedTurns: turns.length,
          omittedTurns: 0, excludedUnlinkedHumanTurns: 0, excludedUnlinkedLedgerTurns: 0}} : {})});
    }
    if (url === "https://api.openai.com/v1/responses") {
      const input = readBrunaUserInput(data.input);
      calls.push(input);
      elapsed += scenario === "timeout" ? 36_000 : 25_000;
      if (scenario === "newer") {
        const { markLatestInboundForReply } = await import("./reply-debounce.mjs");
        await markLatestInboundForReply({phone, eventId: "synthetic-newer", eventAt: "2026-10-13T14:04:00Z"});
      }
      if (scenario === "human") {
        const { markHumanTakeover } = await import("./human-resume-queue.mjs");
        await markHumanTakeover({phone, eventId: "synthetic-human", at: new Date().toISOString()});
      }
      const veto = scenario === "veto";
      if (gallery) {
        approved = input.policyHints.deterministicReplyPreview;
      }
      return Response.json({model: "gpt-6.2-sol", output_text: JSON.stringify({
        route: veto ? "human_review" : "standard_reply", confidence: "high", automaticAllowed: !veto, urgent: false,
        professional: "amanda", procedure: input.procedureContext || "unknown",
        replyCode: veto ? "" : code, replyWording: "approved_exact",
        suggestedReply: veto ? "" : scenario === "link-only" ? buildOfficialChannelsReply({}) : approved, reviewReason: veto ? "clinical_review" : "",
        conversationState: {activeTopic: "perfil", patientAct: "question", refersToEventId: "",
          lastClinicQuestion: "", lastClinicOffer: "", unresolvedQuestions: [], factsAlreadyProvided: [],
          owner: veto ? "human_team" : "bruna", nextExpectedAction: "aguardar", ambiguity: "", contextConfidence: "high"},
      })});
    }
    assert.equal(url, "https://api.ycloud.com/v2/whatsapp/messages");
    if (data.to === phone) sent.push(data.text?.body);
    return Response.json({status: "accepted"});
  });
  const body = JSON.stringify({id: current.eventId, type: "whatsapp.inbound_message.received", createTime: at,
    whatsappInboundMessage: {id: "synthetic-profile-message", from: phone, to: "+5511900000001",
      sendTime: at, type: "text", text: {body: current.text}}});
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = createHmac("sha256", secret).update(timestamp + "." + body).digest("hex");
  const response = await handleYCloudWebhook(new Request("https://example.test/api/ycloud/webhook", {
    method: "POST", headers: {"content-type": "application/json", "ycloud-signature": "t=" + timestamp + ",s=" + signature}, body,
  }), {livInboundBackground: true}, {
    registerInboundRecoveryImpl: async () => ({status: "completed"}),
    refreshInboundReplyContextImpl: input => refreshInboundReplyContext(input, {
      readConversationTurnsImpl: async () => ({status: "completed", turns}),
    }),
  });
  const result = await response.json();
  const diagnostic = () => JSON.stringify({attempts: calls.map(x=>x.continuityRevision?.styleFailure), result, logs: logs.map(l => l.slice(0,240))});
  assert.equal(calls.length, 1, diagnostic());
  assert.equal(calls[0].policyHints.deterministicReplyCode, code, diagnostic());
  if (gallery) {
    assert.match(calls[0].siteResource?.url || "", /^https:\/\/draamandaschroeder\.com\.br\/[a-z-]+\/#resultados$/);
    assert.ok(approved.includes(calls[0].siteResource.url));
    assert.match(approved, /privacidade.*voltar em março.*outros casos na consulta.*resultado natural/);
    assert.doesNotMatch(approved, /instagram\.com/);
  }
  assert.equal(calls[0].policyHints.unansweredPatientBlock, true);
  assert.equal(calls[0].currentMessage, [turns[1], turns[3], turns[2], current].map(turn => turn.text).join("\n"));
  assert.ok(elapsed >= 30_900);
  if (scenario === "late-human") assert.ok(claimed, "inject takeover only after the send claim");
  if (scenario.endsWith("-during-check")) assert.equal(preferenceReads, 1);
  const normalized = value => value.replace(/\s+/g, " ").trim();
  assert.deepEqual(sent.map(normalized), ["approved","link-only","gallery"].includes(scenario) ? [normalized(approved)] : [], diagnostic());
  assert.equal(result.aiReviewTopic, scenario === "timeout" ? "instagram_timeout" : undefined);
  if (scenario === "approved") assert.equal(result.automaticWorkFinished, true);
  if (scenario === "timeout") assert.equal(result.automaticWorkFinished, false);
}
for (const scenario of ["approved", "gallery", "link-only", "newer", "human", "late-human", "human-during-check", "newer-during-check", "veto", "timeout"]) {
  test("four fragments and a slow Instagram decision: " + scenario, t => simulateProfileRequest(t, scenario));
}
