import { readBrunaUserInput } from "../../../scripts/bruna-test-input.mjs";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { handleYCloudWebhook } from "../ycloud-webhook.mjs";
import { scheduleHumanResume } from "./human-resume-queue.mjs";
import { refreshInboundReplyContext } from "./inbound-reply-context.mjs";
import { extractInboundText } from "./extract-inbound-text.mjs";
import { planAutomation } from "./whatsapp-automation.mjs";
import { metaLiftingEntry } from "./patient-replies.mjs";

// Signed synthetic inbound -> real webhook/policy/send boundary; no network or patient data.
async function exercise(t, { retryAlert, commitmentReceipt, resolveJourney, modelUnavailable = false, mode = "active", delivery = {}, providerStatus = 200, expectedStatus = 200, priorReceipt, message = {}, confirmCandidate = false, draft, alertTeam = false, previousText = "", failAlert = false, slots = [], history, preference, audioResult } = {}) {
  const env = {
    WHATSAPP_AUDIO_TRANSCRIPTION_ENABLED: audioResult ? "true" : undefined,
    YCLOUD_WEBHOOK_SECRET: "synthetic-welcome-secret", YCLOUD_API_KEY: "synthetic-key",
    GOOGLE_SHEETS_WEBHOOK_URL: "https://sheets.example.test/webhook", GOOGLE_SHEETS_WEBHOOK_SECRET: "synthetic-secret",
    WHATSAPP_AUTOMATION_MODE: mode, WHATSAPP_HUMAN_REPLY_GUARD_MS: "0",
    WHATSAPP_REPLY_DEBOUNCE_DETERMINISTIC_MS: "0", WHATSAPP_REPLY_DEBOUNCE_AI_MS: "0",
    WHATSAPP_INBOUND_BACKGROUND_ENABLED: audioResult || retryAlert ? "true" : "false", BRUNA_CONVERSION_EXPERIENCE_V1: draft ? "1" : undefined,
    WHATSAPP_ALERT_NUMBER: alertTeam ? "+5511900000099" : undefined, OPENAI_API_KEY: confirmCandidate ? "synthetic" : undefined,
  };
  const previous = Object.fromEntries(Object.keys(env).map(key => [key, process.env[key]]));
  for (const [key, value] of Object.entries(env)) {
    if (value === undefined) delete process.env[key]; else process.env[key] = value;
  }
  t.after(() => { for (const [key, value] of Object.entries(previous)) {
    if (value === undefined) delete process.env[key]; else process.env[key] = value;
  } });
  t.mock.method(console, "log", () => {});
  const models = [], patientMessages = [], leads = [], previews = [], alerts = [], commitments = [], appointmentChanges = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const body = JSON.parse(options.body);
    if (url === env.GOOGLE_SHEETS_WEBHOOK_URL) {
      if (body.action === "update_appointment_status") {
        appointmentChanges.push(body.appointment.state);
        return Response.json({ ok:true, updated:true });
      }
      if (body.action === "get_patient_relationship") {
        return preference ? preference(body) : Response.json({ok:true, relationship:{contactPreferenceChecked:true, neverBotReply:false}});
      }
      if (body.action === "send_review_alert_email") {
        if (failAlert) return Response.json({ ok: false }, {status:400});
        alerts.push(body);
        return Response.json({ ok: true, sent: true });
      }
      if (body.action === "append_lead") {
        leads.push(body);
        return Response.json({ ok: true, inserted: false, updated: false, routed: false, routeStatus: "pending",
          professional: "unknown", patientRelationship: { found: false, relationshipState: "unknown" }, ...delivery });
      }
      if (body.action === "get_available_slots") return Response.json({ok:true, slots:typeof slots === "function" ? slots() : slots});
      if (body.action === "record_patient_commitment") {
        commitments.push(body);
        return Response.json(commitmentReceipt ?? {ok:true, created:true});
      }
      return Response.json({ ok: true });
    }
    if (url === "https://api.openai.com/v1/responses") {
      models.push([body.model,body.reasoning.effort]);
      if (modelUnavailable) return Response.json({}, {status:503});
      const input = readBrunaUserInput(body.input);
      const h = input.policyHints;
      previews.push(h);
      if (!draft && !h?.deterministicReplyPreview) return Response.json({}, { status: 503 });
      const decision = {
        route: "standard_reply", confidence: "high", automaticAllowed: true, urgent: false,
        professional: "amanda", procedure: h.deterministicReplyProcedure || "",
        replyCode: h.deterministicReplyCode,
        suggestedReply: h.deterministicReplyPreview,
        reviewReason: "",
        conversationState: { activeTopic: "avaliação", patientAct: "statement", refersToEventId: "",
          lastClinicQuestion: "", lastClinicOffer: "", unresolvedQuestions: [], factsAlreadyProvided: [],
          owner: "bruna", nextExpectedAction: "aguardar", ambiguity: "", contextConfidence: "high" },
        ...draft?.(input, previews.length, body.instructions ?? body.input[0].content[0].text),
      };
      return Response.json({ model: "synthetic", output: [{ type: "message", content: [
        { type: "output_text", text: JSON.stringify(decision) },
      ] }] });
    }
    assert.equal(url, "https://api.ycloud.com/v2/whatsapp/messages");
    if (alertTeam && body.to === env.WHATSAPP_ALERT_NUMBER) return failAlert ? Response.json({}, {status:400}) : Response.json({ status: "accepted" });
    assert.equal(body.to, "+5511900000097");
    patientMessages.push(body.text.body);
    if (providerStatus !== 200) return Response.json({}, {status:providerStatus});
    return Response.json({ status: "accepted" });
  });
  const rawBody = JSON.stringify({ id: "synthetic-welcome", type: "whatsapp.inbound_message.received",
    createTime: "2026-10-04T16:05:00Z", whatsappInboundMessage: {
      id: "synthetic-welcome-message", wamid: "synthetic-welcome-wamid", from: "+5511900000097", to: "+5511900000001",
      sendTime: "2026-10-04T16:05:00Z", type: "unsupported", customerProfile: { name: "Rosana" },
      errors: [{ code: 131060, message: "Synthetic provider detail" }], ...message,
    } });
  const timestamp = "1721908800";
  const signature = createHmac("sha256", env.YCLOUD_WEBHOOK_SECRET).update(`${timestamp}.${rawBody}`).digest("hex");
  const response = await handleYCloudWebhook(new Request("http://localhost/api/ycloud/webhook", {
    method: "POST", body: rawBody, headers: { ...(retryAlert ? {"X-LIV-Durable-Retry":"1"} : {}), "YCloud-Signature": `t=${timestamp},s=${signature}` },
  }), audioResult || retryAlert ? {livInboundBackground:true} : {}, {
    ...(retryAlert ? {registerInboundRecoveryImpl:async()=>({status:"duplicate",reason:"already_pending"}),
      ensureCareAlertImpl:retryAlert, queueConversationArchiveImpl:async()=>({status:"completed"})} : {}),
    ...(resolveJourney ? {resolveAttributionImpl:resolveJourney} : {}),
    ...(audioResult ? {
      transcribeYCloudAudioImpl:async()=>audioResult,
      registerInboundRecoveryImpl:async()=>({status:"completed"}),
      queueConversationArchiveImpl:async()=>({status:"completed"}),
    } : {}),
    ...(history ? {appendConversationTurnImpl:async turn=>({
      status:"completed",historyBefore:history,historyAfter:[...history,turn],
    })} : {}),
    ...(delivery.duplicate || priorReceipt ? {readOutboundReplyStatusImpl:async()=>priorReceipt || "sent"} : {}),
    scheduleMorningImpl: (input, options) => scheduleHumanResume(input, {...options, getStoreImpl: () => ({
      getWithMetadata: async () => null, get: async () => null, setJSON: async () => ({modified:true}),
    })}),
    ...(previousText ? {
    refreshInboundReplyContextImpl: input => refreshInboundReplyContext(input, {
      readConversationTurnsImpl: async () => ({status:"completed", turns:[{
        role:"user", source:"patient", text:previousText, eventId:"synthetic-first",
        at:new Date(Date.parse(input.receivedAt)-13000).toISOString(),
      }]}),
    }),
  } : {}) });
  assert.equal(response.status, expectedStatus);
  return { models, result: await response.json(), patientMessages, leads, previews, alerts, commitments, appointmentChanges };
}

for (const [text, changes] of [
  ["Vou trocar o dia da viagem.", []],
  ["Preciso remarcar o exame, a consulta está confirmada.", []],
  ["Qual o prazo para trocar o dia da consulta?", []],
  ["Não posso ir ao trabalho amanhã, mas a consulta está mantida.", []],
  ["Não tenho interesse em cancelar.", []],
  ["Confirmo minha presença, não vou remarcar.", []],
  ["Quero remarcar minha consulta.", ["reschedule_requested"]],
  ["Oi, tudo bem? Preciso remarcar minha consulta.", ["reschedule_requested"]],
  ["Pode confirmar minha presença.", ["confirmed"]],
]) {
  test("a Central recebe apenas a intenção de agenda declarada: " + text, async t => {
    const { appointmentChanges } = await exercise(t, {
      delivery: {professional:"amanda", routed:true, routeStatus:"resolved",
        patientRelationship:{found:true, relationshipState:"appointment_scheduled"}},
      history: [],
      message: {type:"text", text:{body:text}},
    });
    assert.deepEqual(appointmentChanges, changes);
  });
}

for (const [name, response, expected] of [
  ["recusa posterior", () => Response.json({ok:true, relationship:{contactPreferenceChecked:true, neverBotReply:true}}), 0],
  ["falha da Central", () => Response.json({ok:false}, {status:503}), 0],
  ["checagem incompleta", () => Response.json({ok:true, relationship:{neverBotReply:false}}), 0],
  ["preferência verificada", () => Response.json({ok:true, relationship:{contactPreferenceChecked:true, neverBotReply:false}}), 1],
]) {
  test("primeiro contato após append_lead respeita " + name, async t => {
    const lookups = [];
    const { patientMessages } = await exercise(t, {
      delivery: {patientRelationship:{found:false, relationshipState:"unknown", contactPreferenceChecked:true, neverBotReply:false}},
      preference: body => { lookups.push(body.patient.phone); return response(); },
    });
    assert.deepEqual(lookups, ["+5511900000097"]);
    assert.equal(patientMessages.length, expected);
  });
}

test("unavailable first contact welcomes once without inventing interest or routing", async t => {
  const { result, patientMessages, leads } = await exercise(t);
  assert.equal(patientMessages.length, 1);
  assert.match(patientMessages[0], /^Olá, Rosana! Eu sou a Bruna/);
  assert.match(patientMessages[0], /A Dra\. Amanda Schroeder é cirurgiã plástica/);
  assert.match(patientMessages[0], /o que você gostaria de avaliar ou melhorar\?/);
  assert.equal((patientMessages[0].match(/\?/g) || []).length, 1);
  assert.doesNotMatch(patientMessages[0], /incomplet|reenvi|falha|131060|lifting|material|equipe foi avisada|garant/i);
  assert.equal(result.leadRouted, false);
  assert.equal(leads[0].lead.professional, null);
});

test("unavailable first contact never uses a commercial profile as a personal name", async t => {
  const { patientMessages } = await exercise(t, { message: { customerProfile: { name: "Imoveis" } } });
  assert.match(patientMessages[0], /^Olá! Eu sou a Bruna/);
  assert.doesNotMatch(patientMessages[0], /Imoveis/i);
});

for (const [label, delivery] of [
  ["prior clinic interaction", { updated: true }],
  ["known former patient", { patientRelationship: { found: true, relationshipState: "former_patient" } }],
]) test(`unavailable content preserves ${label} instead of restarting acquisition`, async t => {
  const { patientMessages } = await exercise(t, { delivery });
  assert.deepEqual(patientMessages, ["Como posso ajudar você agora?"]);
});

test("a known Daniel contact is not presented as an Amanda acquisition", async t => {
  const { patientMessages } = await exercise(t, { delivery: { professional: "daniel", routed: true } });
  assert.equal(patientMessages.length, 1);
  assert.doesNotMatch(patientMessages[0], /Amanda|cirurgiã/);
});

for (const [label, options] of [
  ["off", { mode: "off" }],
  ["shadow", { mode: "shadow" }],
  ["human takeover", { delivery: { humanTakeoverToday: true } }],
  ["opt out", { delivery: { patientRelationship: { neverBotReply: true } } }],
  ["active care", { delivery: { patientRelationship: { found: true, relationshipState: "active_postop" } } }],
]) test(`missing-content welcome respects ${label}`, async t => {
  const { patientMessages } = await exercise(t, options);
  assert.deepEqual(patientMessages, []);
});

test("available nested text follows its actual cervical interest, never the missing-content welcome", async t => {
  const body = "Olá! Quero saber sobre lifting cervical com a Dra. Amanda. Ref. M26C01W-C07H01";
  const message = { type: "text", text: {}, content: { text: { body } } };
  assert.equal(extractInboundText(message), body);
  assert.equal(planAutomation({ messageType: "text", text: extractInboundText(message) }).procedure, "lifting_cervical");
  const { result, patientMessages, leads } = await exercise(t, { message, delivery: { professional: "amanda", routed: true } });
  assert.equal(result.missingInboundText, false);
  assert.equal(result.missingTextClarificationQueued, false);
  assert.equal(leads[0].lead.text, body);
  assert.notEqual(result.automation.reason, "unsupported_or_empty_message");
  assert.doesNotMatch(patientMessages.join(" "), /incomplet|reenvi|o que você gostaria de avaliar ou melhorar/i);
});

test("provider errors, referral copy and quoted context cannot become patient text", () => {
  assert.equal(extractInboundText({ type: "unsupported", errors: [{ message: "Quero lifting" }],
    referral: { headline: "Lifting facial", body: "Quero saber valores" }, context: { text: { body: "Preço" } } }), "");
  assert.equal(extractInboundText({ text: { body: "Pergunta atual" }, content: { text: { body: "Outro conteúdo" } } }), "Pergunta atual");
});

const facial = "Olá! Quero saber sobre lifting facial com a Dra. Amanda. Ref. M26F01W-C06H01";
const cervical = "Olá! Quero saber sobre lifting cervical com a Dra. Amanda. Ref. M26C01W-C07H01";
const h02 = body => body.replace(/H01$/, "H02");

async function fromAd(t, body, options = {}) {
  const { delivery, message, ...other } = options;
  return exercise(t, { confirmCandidate: true, ...other,
    message: { type: "text", text: { body }, ...message },
    delivery: { professional: "amanda", routeStatus: "resolved", routed: true, ...delivery } });
}

// Use only the current, complete ad + concern. A past greeting is not a new question.
for (const [label, origin, options] of [
  ["abertura", cervical, {}],
  ["retorno", h02(cervical), {returning:true}],
  ["redação livre", cervical, {returning:true, draft:()=>({replyCode:"",procedure:"lifting_cervical",
    suggestedReply:"A Dra. Amanda pode conversar sobre o contorno do queixo."})}],
  ["equipe ativa", cervical, {delivery:{humanTakeoverToday:true},blocked:true}],
  ["recusa", cervical, {preference:()=>Response.json({ok:true,relationship:{contactPreferenceChecked:true,neverBotReply:true}}),blocked:true}],
  ["paciente em acompanhamento", cervical, {delivery:{patientRelationship:{found:true,relationshipState:"known_patient",knownPatient:true}},blocked:true}],
]) {
  test("contorno1712 · "+label,async t=>{
    const history=[{role:"user",source:"patient",text:origin,eventId:"synthetic-opening",at:"2026-10-04T16:04:55Z"}];
    if (options.returning) history.unshift({role:"assistant",source:"bruna",text:"Olá! Eu sou a Bruna. Qual é a sua dúvida?",eventId:"synthetic-old",at:"2026-08-01T12:00:00Z"});
    const r = await fromAd(t,"Papada",{history,...options});
    if (options.blocked) return assert.deepEqual(r.patientMessages,[]);
    assert.equal(r.patientMessages.length,1);
    const [body]=r.patientMessages;
    assert.match(body,/papada.*Dra\. Amanda.*cervicoplastia/iu);
    assert.doesNotMatch(body,/R\$|lipo|precisa de|horário|garant/i);
    if (options.returning) assert.doesNotMatch(body,/sou a Bruna/i);
    assert.equal(r.alerts.length,0);
  });
}
for (const [origin,detail] of [[facial,"Papada"],[cervical,"Só papada"],[cervical,"Papada. E quanto custa?"],[cervical,"Papada. Não quero cirurgia"],[cervical,"Papada. Não me mandem mais mensagens."]]) {
  test("contorno1712 · preserva outra intenção · "+detail,async t=>{
    const r=await fragmentedOpening(t,origin,detail);
    for (const body of [...r.patientMessages,...r.previews.map(p=>p.deterministicReplyPreview||"")])
      assert.doesNotMatch(body,/O contorno da papada pode ter relação/i);
  });
}

test("a cervical ad with rejected delivery stays open across the Sheets duplicate", async t => {
  const first = await fromAd(t, cervical, {providerStatus:403});
  assert.equal(first.patientMessages.length,1);
  assert.equal(first.result.aiActiveReplySent,false);
  assert.equal(first.result.patientDeliveryIssue,"rejected_403");
  assert.equal(first.alerts.length,1);
  assert.match(first.alerts[0].alert.messageText,/403/);
  assert.equal(first.result.webFallback,"review_in_chrome");
  assert.match(first.alerts[0].alert.messageText,/WhatsApp Web/);
  assert.equal(first.result.deliveryEmailStatus,"completed");
  assert.equal(first.result.automaticWorkFinished,false);
  const replay = await fromAd(t,cervical,{delivery:{duplicate:true},priorReceipt:"rejected_403"});
  assert.equal(replay.patientMessages.length,0);
  assert.equal(replay.result.patientDeliveryIssue,"rejected_403");
  assert.equal(replay.alerts[0].alert.eventId,first.alerts[0].alert.eventId);
  assert.equal(replay.result.automaticWorkFinished,false);
});

const siteIntro = "Olá! Gostaria de tirar uma dúvida com a equipe sobre o lifting facial com a Dra. Amanda.";
const siteMessage = { template_id: "procedure_evaluation_v1" };
const reset = "Posso te orientar sobre o lifting facial. Qual é a sua principal dúvida?";

test("a real question after the site button reaches the approved answer in the first turn", async t => {
  const full = siteIntro + "\nQual é a estação de metrô mais próxima?";
  const { previews, leads, patientMessages, result } = await fromAd(t, full, { message: siteMessage });
  assert.equal(leads[0].lead.text, full);
  assert.equal(leads[0].lead.templateId, siteMessage.template_id);
  assert.equal(previews.length, 1);
  assert.equal(previews[0].deterministicReplyCode, "ADMIN-SIDE-TRANSIT-01");
  assert.equal(patientMessages.length, 1);
  assert.match(patientMessages[0], /Bruna.*estação Pinheiros do metrô/s);
  assert.doesNotMatch(patientMessages[0], /dúvida|\?|horário|agend|R\$/i);
  assert.equal(result.appointmentReviewQueued, false);
});

test("an indirect question after a site button takes precedence over a generic draft", async t => {
  const full = siteIntro + " Moro bem longe, dá pra fazer a primeira por vídeo";
  const inputs = [];
  const { previews, patientMessages, result } = await fromAd(t, full, {
    message: { ...siteMessage, customerProfile: { name: "Imoveis" } },
    draft: (input, n, instructions) => {
      inputs.push({ input, instructions });
      return { procedure: "lifting_facial", replyCode: n === 1 ? "MARKETING-PREFILL-OPENING-01" : input.policyHints.deterministicReplyCode,
        suggestedReply: n === 1 ? reset : input.policyHints.deterministicReplyPreview };
    },
  });
  assert.equal(previews.length, 2, JSON.stringify(result));
  assert.equal(previews[0].deterministicReplyCode, "AMANDA-CONSULTA-INFO-01");
  assert.equal(inputs[0].input.currentMessage, full);
  assert.match(inputs[0].instructions, /o que a pessoa quer resolver agora/);
  assert.equal(inputs[1].input.continuityRevision.styleFailure, "pergunta_ja_informada");
  assert.equal(patientMessages.length, 1, JSON.stringify(result));
  assert.match(patientMessages[0], /Bruna.*consulta online/s);
  assert.doesNotMatch(patientMessages[0], /Imoveis|chamar|dúvida|agendar|\?/i);
  assert.equal(result.appointmentReviewQueued, false);
});

test("a second generic draft stays with the team and never produces a third attempt", async t => {
  const { previews, patientMessages, alerts } = await fromAd(t, siteIntro + " E se eu já tiver feito outra avaliação?", {
    alertTeam: true, message: siteMessage, draft: () => ({ procedure: "lifting_facial", replyCode: "", suggestedReply: reset }),
  });
  assert.equal(previews.length, 2);
  assert.equal(alerts.length, 1);
  assert.match(JSON.stringify(alerts[0]), /outra avaliação/);
  assert.deepEqual(patientMessages, []);
});

test("an unlisted question gets the contextual answer without a stock opening or a name request", async t => {
  const text = siteIntro + " Eu desço em Pinheiros? Vou de metrô, não de carro.";
  const { patientMessages, previews, leads } = await fromAd(t, text, {
    message: { ...siteMessage, customerProfile: { name: "Imoveis" } },
    draft: () => ({ procedure: "lifting_facial", replyCode: "", replyWording: "contextual",
      suggestedReply: "A clínica fica próxima à estação Pinheiros do metrô." }),
  });
  assert.equal(leads[0].lead.text, text);
  assert.equal(previews.length, 1);
  assert.equal(previews[0].deterministicReplyCode, undefined);
  assert.equal(patientMessages.length, 1);
  assert.match(patientMessages[0], /Bruna.*estação Pinheiros do metrô/s);
  assert.doesNotMatch(patientMessages[0], /chamar|Imoveis|dúvida|horário|\?/i);
});

test("an indirect request identified by the reader does not need a matching FAQ or punctuation", async t => {
  const { previews, patientMessages } = await fromAd(t, "Pra estacionar por aí é tranquilo", {
    message: { customerProfile: { name: "Imoveis" } },
    draft: (_input, n) => ({
      procedure: "", replyCode: "", replyWording: "contextual",
      suggestedReply: n === 1 ? "Em que posso te ajudar?" : "Há estacionamento pago no local.",
      conversationState: { activeTopic: "acesso de carro", patientAct: "question", refersToEventId: "",
        lastClinicQuestion: "", lastClinicOffer: "", unresolvedQuestions: ["Onde posso estacionar?"],
        factsAlreadyProvided: [], owner: "bruna", nextExpectedAction: "explicar o acesso", ambiguity: "",
        contextConfidence: "high" },
    }),
  });
  assert.equal(previews.length, 2);
  assert.equal(patientMessages.length, 1);
  assert.match(patientMessages[0], /Bruna.*estacionamento pago/s);
  assert.doesNotMatch(patientMessages[0], /chamar|ajudar|tranquilo|\?/i);
});

test("a site question plus a second request never gets just the parking answer", async t => {
  const text = siteIntro + " Tem estacionamento? E qual a estação de metrô mais próxima?";
  const { patientMessages, previews } = await fromAd(t, text, {
    message: siteMessage, draft: (_input, n) => ({ procedure: "lifting_facial", replyCode: "",
      suggestedReply: n === 1 ? "Há estacionamento pago no local."
        : "Há estacionamento pago no local. A clínica fica próxima à estação Pinheiros do metrô." }),
  });
  assert.equal(previews.length, 2);
  assert.equal(previews[0].deterministicReplyCode, undefined);
  assert.equal(patientMessages.length, 1);
  assert.match(patientMessages[0], /estacionamento pago.*estação Pinheiros/s);
});

test("an unavailable assessment does not ask a person with a clear question to start over", async t => {
  const { result, patientMessages, alerts } = await exercise(t, {
    alertTeam: true,
    message: { type: "text", text: { body: "Dá pra levar acompanhante na primeira consulta?" } },
  });
  assert.equal(result.semanticRouteAssessmentEligible, true);
  assert.equal(result.semanticRouteClarificationSent, false);
  assert.equal(alerts.length, 1);
  assert.match(JSON.stringify(alerts[0]), /acompanhante/);
  assert.deepEqual(patientMessages, []);
});

test("a targeted first clarification is preserved when the professional is unknown", async t => {
  const question = "Você quer saber sobre uma primeira consulta ou sobre um retorno?";
  const { previews, result, patientMessages } = await exercise(t, {
    confirmCandidate: true, message: { type: "text", text: { body: "Como é a consulta pra quem já foi aí uma vez?" } },
    draft: () => ({ professional: "unknown", procedure: "", replyCode: "CONTEXT-CLARIFY-01",
      reviewReason: "context_clarification:tipo_consulta", suggestedReply: question }),
  });
  assert.equal(previews.length, 1);
  assert.equal(result.leadRouted, false);
  assert.equal(patientMessages.length, 1, JSON.stringify(result));
  assert.ok(patientMessages[0].endsWith(question), patientMessages[0]);
});

for (const [body, source, detail] of [
  [facial, "120251254720680627", /traços quer preservar/],
  [cervical, "120251248762170627", /contorno do pescoço e da mandíbula/],
]) {
  const [plain, reference] = body.split(" Ref. ");
  const message = { referral: { source_type: "ad", source_id: source, body: "Preço e agendamento" } };
  test("Meta keeps the opening when only the suffix is deleted: " + reference, async t => {
    const { result, patientMessages, leads, previews } = await fromAd(t, plain, { message });
    assert.equal(leads.length, 1);
    assert.equal(leads[0].lead.text, plain);
    assert.equal(leads[0].lead.reference, reference);
    assert.equal(leads[0].lead.platform, "Meta");
    assert.equal(leads[0].lead.referenceCategory, "meta_coded");
    assert.equal(result.automation.marketingPrefill, true);
    assert.equal(result.conversationAction.followupPolicy, "none");
    assert.equal(result.appointmentReviewQueued, false);
    assert.equal(result.appointmentNeedsPreference, false);
    assert.equal(previews[0].deterministicReplyCode, "MARKETING-PREFILL-OPENING-01");
    assert.equal(patientMessages.length, 1);
    assert.match(patientMessages[0], detail);
    assert.doesNotMatch(patientMessages[0], /R\$|horários?|agendar|Ref\.|M26|preço/i);
  });
  for (const [question, expected] of [
    ["Quais são os horários?", /Quais dias da semana e qual período/],
    ["Onde fica a clínica?", /Pais Leme, 215.*Pinheiros/],
  ]) test("Meta with mapped ID and deleted suffix answers only the appended FAQ: " + reference + " " + question, async t => {
    const { result, leads, patientMessages } = await fromAd(t, plain + "\n" + question, { message });
    assert.equal(leads[0].lead.reference, reference);
    assert.equal(patientMessages.length, 1);
    assert.match(patientMessages[0], expected);
    assert.doesNotMatch(patientMessages[0], /agendad[ao]|confirmad[ao]|R\$|Ref\.|M26|vagas/i);
    assert.equal(result.appointmentReviewQueued, false);
  });
  for (const opening of [plain, body]) {
    const label = reference + (opening === plain ? " by ad ID" : " with suffix");
    test("Meta price request from a minor is withheld for the team: " + label, async t => {
      const { result, patientMessages, leads, previews } = await fromAd(t,
        opening + "\nTenho 15 anos. Quanto custa a cirurgia?", { message });
      assert.equal(leads[0].lead.reference, reference);
      assert.equal(result.automation.reason, "pediatric_review");
      assert.equal(result.appointmentReviewQueued, false);
      assert.equal(result.appointmentNeedsPreference, false);
      assert.equal(result.conversationAction.followupPolicy, "none");
      assert.ok(!previews.some(p => /PRICE-RANGE/.test(p.deterministicReplyCode || "")));
      assert.deepEqual(patientMessages, []);
    });
    test("Meta answers both requested amounts for an adult: " + label, async t => {
      const { result, patientMessages } = await fromAd(t,
        opening + "\nTem como me passar o valor da consulta e da cirurgia?", { message });
      assert.equal(result.automation.reason, "consultation_question_bundle");
      assert.equal(patientMessages.length, 1);
      assert.match(patientMessages[0], /R\$ 500/);
      assert.match(patientMessages[0], body === facial ? /R\$ 42 mil/ : /R\$ 26 mil/);
      assert.equal(result.appointmentReviewQueued, false);
    });
  }
  test("A complete written variant wins over the original mapped ID: " + reference, async t => {
    const { leads } = await fromAd(t, h02(body), { message });
    assert.equal(leads[0].lead.reference, h02(reference));
  });
  test("Meta respeita idade em linguagem natural na mensagem ou no histórico • " + reference, async t => {
    const sameTurn = body === cervical;
    const { result, leads, patientMessages, previews } = await fromAd(t, sameTurn
      ? plain + "\nTenho só 15 anos. Quanto custa o lifting cervical?"
      : body + "\nQuero agendar uma consulta com a Dra. Amanda.", {
      message,
      history: sameTurn ? [] : [
        {role:"user", source:"patient", eventId:"synthetic-age", text:"Minha filha está com 16 anos."},
        {role:"assistant", source:"bruna", eventId:"synthetic-clinic", text:"Obrigada por explicar."},
      ],
    });
    assert.equal(leads[0].lead.reference, reference);
    assert.equal(result.automation.reason, "pediatric_review");
    assert.equal(result.appointmentReviewQueued, false);
    assert.equal(result.appointmentNeedsPreference, false);
    assert.equal(result.conversationAction.followupPolicy, "none");
    assert.ok(!previews.some(p => /PRICE-RANGE/.test(p.deterministicReplyCode || "")));
    assert.deepEqual(patientMessages, []);
  });
}

for (const [source, platform, category, reference] of [
  ["120000000000000013", "Meta", "meta_ad_id", "META-AD-120000000000000013"],
  ["", "WhatsApp direto", "whatsapp_uncoded", "WHATSAPP-DIRETO-SEM-CODIGO"],
]) test("A phrase alone never creates campaign credit: " + category, async t => {
  const { leads, result, previews } = await fromAd(t, facial.split(" Ref. ")[0], {
    message: source ? { referral: { source_type: "ad", source_id: source } } : {},
  });
  assert.equal(leads[0].lead.referenceCategory, category);
  assert.equal(leads[0].lead.reference, reference);
  assert.equal(leads[0].lead.platform, platform);
  assert.equal(result.automation.marketingPrefill, false);
  assert.notEqual(previews[0]?.deterministicReplyCode, "MARKETING-PREFILL-OPENING-01");
});

// The test model confirms the actual server preview. It cannot manufacture
// a passing message if the candidate is absent or vetoed at the send gate.
for (const [body, detail, source] of [
  [facial, /traços quer preservar/, "120251254720680627"],
  [cervical, /contorno do pescoço e da mandíbula/, "120251248762170627"],
  [h02(facial), /traços quer preservar/],
  [h02(cervical), /contorno do pescoço e da mandíbula/],
]) test("Meta first contact recognizes only the approved " + body.split("Ref. ")[1], async t => {
  const { result, patientMessages, leads, previews } = await fromAd(t, body, { message: source
    ? { referral: { source_type: "ad", source_id: source, body: "Preço e agendamento" } }
    : { customerProfile: { name: "Imoveis" } } });
  assert.equal(result.automation.marketingPrefill, true);
  assert.equal(result.appointmentReviewQueued, false);
  assert.equal(result.appointmentNeedsPreference, false);
  assert.equal(result.conversationAction.followupPolicy, "none");
  assert.equal(leads[0].lead.text, body);
  assert.equal(leads[0].lead.reference, body.split("Ref. ")[1]);
  assert.equal(previews[0].deterministicReplyCode, "MARKETING-PREFILL-OPENING-01");
  assert.equal(patientMessages.length, 1);
  assert.match(patientMessages[0], detail);
  assert.match(patientMessages[0], source ? /^Olá, Rosana! Eu sou a Bruna/ : /^Olá! Eu sou a Bruna/);
  assert.equal(patientMessages[0].match(/\?/g)?.length, 1);
  assert.doesNotMatch(patientMessages[0], /como posso te chamar|R\$|agendar|ref\.|M26|Imoveis|vagas|preço|promoção/i);
});

for (const [body, addition, expected, excluded] of [
  [facial, "Onde fica a clínica?", /Pais Leme, 215.*Pinheiros/, /horário|R\$/],
  [h02(cervical), "Qual o endereço?", /Pais Leme, 215.*Pinheiros/, /horário|R\$/],
  [h02(facial), "Faz consulta online?", /consulta online/i, /R\$|presencial/i],
  [cervical, "Tem estacionamento?", /estacionamento pago/, /gratuito/],
  [facial, "Quais os horários?", /Quais dias da semana e qual período/, /agendad[oa]|reserva|confirmado/i],
  [h02(cervical), "Quero agendar uma consulta", /Quais dias da semana e qual período/, /agendad[oa]|reserva|confirmado/i],
  [cervical, "Preciso me planejar financeiramente.", /valor da consulta ou sobre uma faixa/, /R\$|horário/],
  [h02(facial), "Quanto custa a consulta?", /consulta presencial.*R\$/, /mil|faixa/],
  [facial, "Quanto custa a cirurgia?", /lifting facial.*R\$/, /cervicoplastia/],
  [h02(cervical), "Quanto custa a cirurgia?", /cervicoplastia.*R\$/, /lifting facial/],
  [facial, "Aceita convênio?", /particular/i, /garantido/],
]) test("Meta uses the actual addition for " + body.slice(-13) + " " + addition, async t => {
  const full = body + "\n" + addition;
  const { result, patientMessages, leads, previews } = await fromAd(t, full);
  assert.equal(leads[0].lead.text, full);
  assert.equal(leads[0].lead.reference, body.split("Ref. ")[1]);
  assert.equal(result.appointmentReviewQueued, false);
  assert.notEqual(previews[0].deterministicReplyCode, "MARKETING-PREFILL-OPENING-01");
  assert.equal(patientMessages.length, 1);
  assert.match(patientMessages[0], expected);
  assert.doesNotMatch(patientMessages[0], excluded);
  assert.doesNotMatch(patientMessages[0], /M26|traços quer preservar|entender melhor sobre essa região/);
});

for (const addition of ["Onde fica? E qual o tempo de recuperação?", "Quero agendar na terça à tarde", "Não quero agendar."]) {
  test("Meta never substitutes a generic reply or new preference for " + addition, async t => {
    const { previews, patientMessages, result } = await fromAd(t, facial + " " + addition);
    assert.ok(previews.length);
    assert.notEqual(previews[0].deterministicReplyCode, "MARKETING-PREFILL-OPENING-01");
    assert.notEqual(previews[0].deterministicReplyCode, "AMANDA-AGENDA-PREFERENCE-01");
    assert.equal(result.appointmentReviewQueued, false);
    assert.deepEqual(patientMessages, []);
  });
}

for (const [condition, options] of [
  ["human", { delivery: { humanTakeoverToday: true } }],
  ["opt out", { delivery: { patientRelationship: { neverBotReply: true } } }],
  ["off", { mode: "off" }], ["shadow", { mode: "shadow" }],
  ["unavailable semantic review", { confirmCandidate: false }],
]) test("Meta first contact respects " + condition, async t => {
  const { patientMessages } = await fromAd(t, h02(cervical), options);
  assert.deepEqual(patientMessages, []);
});

test("known relationship does not receive the new acquisition message", async t => {
  const { patientMessages } = await fromAd(t, facial, {
    delivery: { patientRelationship: { found: true, relationshipState: "former_patient" } },
  });
  assert.doesNotMatch(patientMessages.join(" "), /traços quer preservar/);
});

test("Meta code, procedure, template and literal introduction must agree", () => {
  const input = { text: facial, procedure: "lifting_facial", reference: "M26F01W-C06H01" };
  for (const patch of [{ procedure: "lifting_cervical" }, { reference: "M26F01W-C01H01" },
    { reference: "M26F02S-C06H01" }, { reference: "M26F01W-C06H03" }, { reference: "G26LIFT" }]) {
    assert.equal(metaLiftingEntry({ ...input, ...patch }), null);
  }
  const plain = facial.split(" Ref. ")[0];
  assert.deepEqual(metaLiftingEntry({ ...input, text: plain, reference: h02(input.reference) }), {});
  for (const text of [plain + " Não quero agendar.", plain + " Estou com dor.", plain + " Onde fica a clínica? Não quero agendar.",
    plain + " Ref. M26F01W-C06H01X Onde fica a clínica?", cervical.split(" Ref. ")[0],
    facial + "X", "Ref. M26F01W-C06H01", facial.replace("saber", "perguntar"),
    facial + " Não quero agendar.", facial + " Quais os horários? Tenho 14 anos.", facial + " Onde fica? Estou com dor."]) {
    assert.deepEqual(metaLiftingEntry({ ...input, text }), {});
  }
});

for (const [text, expected] of [
  ["Boa noite! As lipo de papada são a partir de quanto?", true],
  ["Lipo de papada a partir de qto?", true],
  ["Qto custa a lipo de papada?", true],
  ["A partir de quanto tempo depois da lipo de papada posso trabalhar?", false],
  ["A partir de quanto tempo posso fazer uma consulta?", false],
]) test("informal amount or duration " + text, () => {
  assert.equal(planAutomation({text, messageType:"text"}).reason === "lipo_papada_price_range_direct", expected);
});

test("first night reply keeps travel questions and an independently verified fee", async t => {
  const {patientMessages, result} = await fromAd(t,
    "Moro em outro estado e vou viajar. Qual o valor da consulta e quais datas? Qual a faixa para rosto e pescoço juntos? Quantos dias preciso ficar em SP após a cirurgia?",
    {message:{sendTime:"2026-10-04T05:20:00Z"}});
  assert.equal(patientMessages.length,1);
  assert.match(patientMessages[0], /online.*500.*São Paulo.*agenda.*rosto e pescoço.*madrugada/s);
  assert.doesNotMatch(patientMessages[0], /mil\b|\d+ dias/);
  assert.equal(result.extremeNightMorningResumeStatus,"scheduled");
});

test("night price confirmation preserves the preference without reserving", async t => {
  const {patientMessages, result} = await fromAd(t,
    "Dra. Amanda, como funciona a avaliação para redução com mastopexia sem implantes? Tenho disponibilidade na quinta. A consulta é R$ 500, certo?",
    {message:{sendTime:"2026-10-04T04:20:00Z"}});
  assert.match(patientMessages[0], /500.*datas que você indicou.*mastopexia sem implantes/s);
  assert.equal(result.appointmentReviewQueued,false);
});

test("booking added in a separate turn takes priority over the site introduction", async t => {
  const {patientMessages} = await fromAd(t, "Gostaria de agendar", {
    previousText:"Olá! Tenho interesse em lifting facial com a Dra. Amanda e gostaria de entender melhor como funciona a avaliação."
  });
  assert.equal(patientMessages.length,1);
  assert.match(patientMessages[0], /dias.*período/);
  assert.doesNotMatch(patientMessages[0], /entender agora|reservad/);
});

test("the appended preference is recorded only after the alert and commitment", async t => {
  const {patientMessages,result} = await fromAd(t,
    "Olá! Tenho interesse em lifting facial com a Dra. Amanda e gostaria de entender melhor como funciona a avaliação. Gostaria de agendar na quinta de manhã.",
    {alertTeam:true});
  assert.equal(result.commitmentSyncStatus,"completed");
  assert.equal(patientMessages.length,1);
  assert.match(patientMessages[0], /quinta de manhã.*conferir a agenda/);
  assert.doesNotMatch(patientMessages[0], /quais dias|reservad|confirmado/i);
});

test("informal amount after site interest survives the outbound checks", async t => {
  const {patientMessages} = await fromAd(t, "As lipo de papada são a partir de quanto?", {
    previousText:"Olá! Gostaria de tirar uma dúvida com a equipe da Dra. Amanda sobre lipo de papada."
  });
  assert.match(patientMessages[0], /isolada.*12 mil.*18 mil.*hospital/s);
});

for (const failAlert of [false,true]) test("another provider requires a confirmed handoff, failed=" + failAlert, async t => {
  const {patientMessages} = await exercise(t,{alertTeam:true,failAlert,confirmCandidate:true,
    message:{type:"text",text:{body:"Boa tarde, gostaria de saber o valor da consulta do Dr. Eduardo. Foi uma indicação."}}});
  assert.equal(patientMessages.length,failAlert ? 0 : 1);
  if (!failAlert) assert.match(patientMessages[0], /Encaminhei.*profissional indicado/);
  assert.doesNotMatch(patientMessages.join(" "), /unknown|Amanda|500/);
});

import { readFileSync } from "node:fs";
import { openingContext } from "./marketing-prefill.mjs";
import { buildMorningResumeOpening } from "./extreme-night-policy.mjs";
import { SURGICAL_PRICE_DISCLOSURE } from "./surgical-price-policy.mjs";
import { globalCompositionReply } from "./surgical-price-review.mjs";
import { coalesceUnansweredPatientBlock } from "./inbound-burst-context.mjs";
import { validateOutboundReply } from "./outbound-reply-gate.mjs";
import { classifyHumanResume } from "./human-resume-policy.mjs";

const bank = JSON.parse(readFileSync(new URL("./bruna-48.json", import.meta.url),"utf8").replace(/^\uFEFF/,"")).casos;
const ad = "Olá! Tenho interesse em lifting facial com a Dra. Amanda e gostaria de entender melhor como funciona a avaliação.";
const priceAd = "Olá! Gostaria de uma faixa geral de valores para o lifting facial como ponto de partida.";
const routed = {professional:"amanda",routed:true,routeStatus:"routed",inserted:true};
const amounts = /R\$|mil\b/;
const checks = {
  1:[/encaminhei/i,/equipe/i],2:[/pálpebras/],3:[/sua mãe/,/avaliação/],4:[/sexta/,/confi/,/manhã ou à tarde/],
  5:[/consulta online/],6:[/dias/,/período/],7:[/lifting cervical/,/pescoço/],8:[/Pais Leme/],
  9:[/12 mil e R\$ 18 mil/,/global/,/avaliação/],13:[/500/,/12 mil e R\$ 18 mil/,/global/],
  14:[/500/,/rosto e pescoço juntos/,/equipe/],17:[/500/,/Pais Leme/,/estacionamento pago/],
  18:[/presencial.*500/,/online.*500/],19:[/online/,/exterior/,/particular/,/reembolso/,/depende/],
  20:[/Pix/,/nota fiscal/],21:[/Pais Leme/,/710/,/estação Pinheiros/],22:[/500/],
  23:[/online.*500/,/Pais Leme/],24:[/online.*500/,/rosto e pescoço juntos/,/quanto tempo/],
  25:[/dias/,/período/],26:[/quinta cedo/],27:[/sexta depois das 17h/],
  28:[/sexta de manhã/],29:[/mês/,/17 às 16h/],30:[/500/,/sexta à tarde/],
  33:[/500/,/Amanda/],34:[/equipe/,/profissional/],35:[/profissional|especialidade/],36:[/online.*500/],
  44:[/consulta/],
};
assert.equal(new Set(bank.map(c=>c.id)).size,48);
for (const [index,c] of bank.entries()) test(c.id+" "+c.contexto+" → "+c.esperado.rota, async t=>{
  const n=index+1;
  assert.equal(c.id,"B"+String(n).padStart(2,"0"));
  const prefix = n<=5 ? (n===3 ? ad.replace("facial","cervical") : ad) : n===8 ? priceAd : "";
  const own=c.entrada.join("\n");
  const body=[prefix,own].filter(Boolean).join("\n");
  if (prefix) {
    assert.equal(openingContext(body).addition,own);
    const block=coalesceUnansweredPatientBlock({currentText:own,currentAt:"2026-12-09T15:00:05Z",currentEventId:"b",
      recentConversation:[{role:"user",source:"paciente",eventId:"a",at:"2026-12-09T15:00:00Z",text:prefix}]});
    assert.equal(openingContext(block.text).addition,own);
    assert.ok(openingContext(block.text).origin);
  }
  if (n===16) {
    const history=[{role:"assistant",source:"bruna",text:SURGICAL_PRICE_DISCLOSURE}];
    assert.match(globalCompositionReply(body,history),/global considera as despesas hospitalares/);
    assert.equal(globalCompositionReply(body,[]),"");
    return;
  }
  if ([31,32].includes(n)) {
    const history=[{role:"assistant",source:"bruna",text:"A consulta online custa R$ 500."}];
    if(n===32) history.push({role:"assistant",source:"equipe_humana",text:"Consulta confirmada."});
    const response=buildMorningResumeOpening({currentText:"sexta",recentConversation:history});
    if(n===32) assert.equal(response,"");
    else {assert.match(response,/online.*sexta/); assert.doesNotMatch(response,/500|presencial/);}
    return;
  }
  const plan=planAutomation({text:body,messageType:n===48?"audio":"text"});
  const delivery=n===34||n===35||n===43?{}:{...routed};
  if(n===41) delivery.humanTakeoverToday=true;
  if(n===45) Object.assign(delivery,{inserted:false,duplicate:true,duplicateReason:"message_id"});
  if(n===33) assert.equal(openingContext(body).referrer,"other");
  if(n===35) assert.equal(plan.professional,null);
  const {models,result,patientMessages,alerts,previews}=await exercise(t,{delivery,alertTeam:true,confirmCandidate:n!==43,
    failAlert:n===42, previousText:n===44?priceAd:"",
    draft:n===35?()=>({professional:"unknown",procedure:"",replyCode:"CONTEXT-CLARIFY-01",
      reviewReason:"context_clarification:professional",suggestedReply:"Qual profissional ou especialidade você procura?"}):undefined,
    message:n===48?{type:"audio",audio:{id:"unavailable"},errors:[]}:{type:"text",text:{body},errors:[],
      ...(n===30?{sendTime:"2026-12-09T01:05:00-03:00"}:{})}});
  const response=patientMessages.join("\n");
  assert.ok(patientMessages.length<=1);
  assert.doesNotMatch(response,/unknown|consulta (?:está )?confirmada|horário reservado|agendei/i);
  if ([6,9,10,11,13,17,18,19,20,21,22,23,25,33,36].includes(n))
    assert.deepEqual(models[0],["gpt-6.1-terra","low"]);
  if ([1,14,15,24,27,42,46,47].includes(n))
    assert.deepEqual(models[0],["gpt-6.2-sol","medium"]);
  if (n===27) assert.match(response,/somente sexta depois das 17h/);
  const required = checks[n===10||n===11 ? 9:n];
  if(required) for(const re of required) assert.match(response,re,JSON.stringify([result.automation,result.aiActiveStatus,response]));
  else {
    assert.ok([12,15,37,38,39,40,41,42,43,45,46,47,48].includes(n));
    assert.equal(response,"");
  }
  if([1,2,3,4,5,8,44].includes(n)) assert.doesNotMatch(response,/lifting|mil\b/i);
  if([14,18,19,20,22,24,34,35,36].includes(n)) assert.doesNotMatch(response,/mil\b|700|cirurgia isolada/);
  if(n===34||n===35) assert.doesNotMatch(response,amounts);
  if(n===22||n===33) assert.ok(response.length<250);
  if(n===17) assert.equal(validateOutboundReply({body:response.replace(/Sim, há estacionamento pago no local\./,""),
    currentText:body,selectedCopy:{},conversationAction:{action:"respond"}}).allowed,false);
  if(n===28) assert.doesNotMatch(response,/quinta/);
  if(n===30) assert.equal(result.extremeNightMorningResumeStatus,"scheduled");
  if(n===36) assert.doesNotMatch(response,/agendar|horário|período|\?/);
  if(n===38) assert.equal(plan.reason,"commercial_solicitation_or_partnership");
  if(n===39) assert.equal(classifyHumanResume({text:body,preliminaryPlan:plan}).action,"no_action");
  if(n===41) assert.equal(result.humanTakeoverToday,true);
  if(n===42||n===43) {assert.equal(result.reviewAlertQueued,true);assert.equal(alerts.length,n===42?0:1);}
  if(n===45) {assert.equal(result.duplicate,true);assert.equal(alerts.length,0);}
  if(n===47) assert.equal(plan.reason,"possible_urgent_symptoms");
  if(n===48) assert.equal(previews.length,0);
  if([12,15,46,47].includes(n)) assert.ok(result.reviewAlertQueued||alerts.length);
});


import { evidenceTopics, observeReading, measureOpportunities } from "./bruna-observation.mjs";
test("48 blind reader inputs, consistent, missing and contradictory evidence without outbound authority", async()=>{
  for(const {entrada} of bank) {
    const text=entrada.join("\n");
    const pedidos=evidenceTopics(text).map(tema=>({tema,evidencia:text}));
    for(const kind of ["consistent","review","contradiction"]) {
      const result=await observeReading(entrada,async request=>{
        assert.deepEqual(request.input,entrada);
        assert.ok(!("esperado" in request));
        return {pedidos:kind==="consistent"?pedidos:kind==="review"?pedidos.slice(1):[{tema:"appointment",evidencia:"horário fictício 99h"}],
          ambiguidades:kind==="review"&&!pedidos.length?["unsure"]:[]};
      });
      assert.equal(result.status,kind);
      assert.equal(result.automaticAllowed,false);
      assert.ok(!JSON.stringify(result).includes(text));
    }
  }
});
test("only verified patient outcomes count, with mature windows, rescheduling and failed call cost",()=>{
  const row={id:"one",eligible:true,delivered:true,identityVerified:true,visitsComplete:true,openedAt:0,isNew:true,
    compatibleOffer:true,readyToSchedule:true,visits:[{id:"1",seriesId:"a",start:1,updatedAt:1,rescheduled:true},
      {id:"2",seriesId:"a",start:2,updatedAt:2,first:true,attended:true},{id:"3",cancelled:true,start:3}],
    calls:[{eventId:"a",version:"a",attempt:1,cost:1,failed:true},{eventId:"a",version:"a",attempt:2,cost:2}]};
  const report=measureOpportunities([row,row,{...row,id:"two",identityVerified:false,delivered:false}],31*86400000);
  assert.equal(report.opportunities,2);
  assert.equal(report.costPerOpportunity,3);
  assert.deepEqual(report.rates.visit30d,{eligible:2,yes:1,unknown:1});
  assert.deepEqual(report.rates.attendance,{eligible:2,yes:1,unknown:1});
  assert.deepEqual(report.rates.continued24h,{eligible:1,yes:0,unknown:1});
  assert.equal(measureOpportunities([row],500).rates.visit30d.eligible,0);
});
test("different opportunity, different professional or intervening human ends the unanswered block",()=>{
  for (const prior of [{opportunityId:"2"},{professional:"daniel"},{role:"assistant",source:"equipe_humana"}]) {
    const block=coalesceUnansweredPatientBlock({currentText:"e a consulta?",currentEventId:"b",currentAt:"2026-12-09T15:00:05Z",
      opportunityId:"1",professional:"amanda",recentConversation:[{role:"user",text:"quanto custa o lifting?",at:"2026-12-09T15:00:00Z",...prior}]});
    assert.equal(block.coalesced,false);
  }
});
test("answer only wins over an inconsistent CTA permission",()=>{
  const result=validateOutboundReply({body:"Posso verificar horários?",currentText:"Quanto custa?",conversationAction:{
    action:"respond",replyContract:{consultationNextStep:"answer_only",allowedCtaTypes:["availability_exploration"],allowCta:true}}});
  assert.equal(result.allowed,false);
});
test("a failed request for a human never claims team receipt",async t=>{
  const {patientMessages,result}=await exercise(t,{delivery:routed,alertTeam:true,failAlert:true,message:{type:"text",text:{body:ad+"\nQuero falar com uma pessoa"}}});
  assert.equal(result.reviewAlertQueued,true);
  assert.deepEqual(patientMessages,[]);
});


import {reviewScheduledFollowupContext} from "./scheduled-followup-context-review.mjs";
test("a night opt-out also vetoes future follow-up before inference",async t=>{
  const text=bank[38].entrada[0];
  const {result,patientMessages}=await exercise(t,{delivery:routed,alertTeam:true,confirmCandidate:true,
    message:{type:"text",text:{body:text},sendTime:"2026-12-09T01:05:00-03:00"}});
  assert.deepEqual(patientMessages,[]);
  assert.equal(result.extremeNightMorningResumeStatus,"not_scheduled");
  const review=await reviewScheduledFollowupContext({body:"Olá!",recentConversation:[{direction:"IN",text}]},
    {env:{OPENAI_API_KEY:"synthetic"},fetchImpl:()=>assert.fail()});
  assert.equal(review.allowed,false);
  assert.equal(review.reasonCode,"contact_refused");
});
test("a revised draft missing parking never reaches the transport incomplete",async t=>{
  const {patientMessages}=await exercise(t,{delivery:routed,alertTeam:true,confirmCandidate:true,
    message:{type:"text",text:{body:bank[16].entrada[0]}},
    draft:input=>({suggestedReply:input.policyHints.deterministicReplyPreview.replace(/Sim, há estacionamento pago no local\./,"")})});
  for(const reply of patientMessages) assert.match(reply,/estacionamento pago/);
});

test("night preserves both date and period alternatives and never accepts either", async t=>{
  const text="Quanto custa a consulta? Tenho disponibilidade na terça, 5 de janeiro, pela manhã, e na quarta, 6 de janeiro, o dia todo. Vocês têm horário?";
  const {patientMessages,result}=await exercise(t,{delivery:routed,alertTeam:true,confirmCandidate:true,
    message:{type:"text",text:{body:text},sendTime:"2026-12-09T01:05:00-03:00"}});
  assert.match(patientMessages[0],/terça, 5 de janeiro, pela manhã ou quarta, 6 de janeiro, o dia todo.*conferir a agenda/s);
  assert.equal(result.extremeNightMorningResumeStatus,"scheduled");
  assert.doesNotMatch(patientMessages[0],/reservado|confirmad[oa]/);
});
for(const n of [1,2,3,4,5,8,23,33,34,35]) test("separate opening turns "+n,async t=>{
  const previousText=n<=5?(n===3?ad.replace("facial","cervical"):ad):n===8?priceAd:n===23?bank[22].entrada.slice(0,-1).join("\n"):"Boa tarde";
  const {patientMessages}=await exercise(t,{delivery:n===34||n===35?{}:routed,alertTeam:true,confirmCandidate:true,
    previousText,message:{type:"text",text:{body:bank[n-1].entrada.at(-1)}},
    draft:n===35?()=>({professional:"unknown",procedure:"",replyCode:"CONTEXT-CLARIFY-01",
      reviewReason:"context_clarification:professional",suggestedReply:"Qual profissional ou especialidade você procura?"}):undefined});
  assert.equal(patientMessages.length,1);
  for(const re of checks[n]) assert.match(patientMessages[0],re);
  if(n<=5||n===8) assert.doesNotMatch(patientMessages[0],/lifting|mil\b/i);
});

import { requestedWindow } from "./appointment-suggestions.mjs";
test("hard time limits, previous information and individual evaluation",()=>{
  for(const text of ["Só posso sexta até as 16h","Somente consigo sexta a partir das 17h","Apenas posso sexta de manhã"]) {
    assert.equal(requestedWindow(text)?.strict,true);
    assert.match(requestedWindow(text).detail,/somente sexta/);
  }
  assert.equal(planAutomation({messageType:"text",text:"Já enviei minha disponibilidade, pode verificar?"}).reason,"existing_patient_administrative_followup");
  assert.equal(planAutomation({messageType:"text",text:"Pela foto tenho indicação de cirurgia?"}).reason,"individual_assessment");
});
test("latest inbound pause prevents even approved automated follow-up",async()=>{
  for(const text of ["Vou pensar e te aviso","Ficou fora do meu orçamento","Achei acima do orçamento, vou pensar","Vou deixar pra depois","Preciso pensar melhor"]) {
    assert.equal(planAutomation({messageType:"text",text}).reason,"patient_paused");
    const review=await reviewScheduledFollowupContext({body:"Olá!",humanApproved:true,
      recentConversation:[{direction:"IN",text},{direction:"OUT",text:"Tudo bem."}]},
      {env:{OPENAI_API_KEY:"synthetic"},fetchImpl:()=>assert.fail("no inference on pause")});
    assert.equal(review.reasonCode,"patient_paused");
    assert.equal(review.allowed,false);
  }
  assert.equal(openingContext("Vou pensar. Quanto custa a consulta?").paused,false);
});

const directCase = (t, body, options={}) => exercise(t,{delivery:routed, alertTeam:true, confirmCandidate:true,
  message:{type:"text",text:{body},errors:[]}, ...options});
for (const [suffix, expected] of [
  ["",/ouve.*examina.*limites/i],
  ["Queria melhorar região dos olhos",/região dos olhos/],
  ["A avaliação é através de uma consulta presencial?",/Sim,.*presencial/],
  ["Gostaria de agendar",/dias.*período/],
]) test("site reference keeps the patient's own request "+suffix, async t=>{
  const r=await directCase(t,ad+"\nRef. SITE-lifting-facial-preco\n"+suffix);
  assert.equal(r.patientMessages.length,1,JSON.stringify([r.result.aiActiveReason,r.previews[0]?.reason]));
  assert.match(r.patientMessages[0],expected);
  assert.ok(r.patientMessages[0].length<300);
});
for (const q of ["É endoscópico?","Que tipo de anestesia costuma ser utilizada?"])
for (const failAlert of [false,true]) test("technique before price, receipt "+q+failAlert,async t=>{
  const r=await directCase(t,priceAd+"\n"+q,{failAlert});
  assert.equal(r.patientMessages.length,failAlert?0:1);
  if(!failAlert){
    assert.match(r.patientMessages[0],q.startsWith("É")?/endoscópica/:/anestesia/);
    assert.doesNotMatch(r.patientMessages[0],amounts);
  }
});
for(const veto of [false,true]) test("second reader respects veto "+veto,async t=>{
  const r=await directCase(t,"Quanto custa a consulta com a Dra. Amanda?",{draft:(_,n)=>n>1?{}:
    veto?{route:"human_review",automaticAllowed:false,suggestedReply:""}:{confidence:"medium"}});
  assert.deepEqual(r.models.map(m=>m[0]),veto?["gpt-6.1-terra"]:["gpt-6.1-terra","gpt-6.2-sol"]);
  assert.equal(r.patientMessages.length,veto?0:1);
});
for (const [question, code, range] of [
  ["Valor da lipo de papada? E a consulta?", "LIPO-PAPADA-PRICE-RANGE-01", /12 mil e R\$ 18 mil/],
  ["Qual o valor da lipo de papada? E o da avaliação?", "LIPO-PAPADA-PRICE-RANGE-01", /12 mil e R\$ 18 mil/],
  ["Quanto custa a consulta? E a lipo de papada?", "LIPO-PAPADA-PRICE-RANGE-01", /12 mil e R\$ 18 mil/],
  ["Quanto custa a consulta online? E a lipo de papada?", "LIPO-PAPADA-PRICE-RANGE-01", /12 mil e R\$ 18 mil/],
  ["Quanto custa a consulta? E a blefaroplastia?", "BLEFAROPLASTIA-PRICE-RANGE-01", /10 mil e R\$ 18 mil/],
  ["Qual o valor da consulta e da lipo de papada?", "LIPO-PAPADA-PRICE-RANGE-01", /12 mil e R\$ 18 mil/],
  ["Quanto custa a consulta e o lifting facial?", "LIFTING-PRICE-RANGE-01", /26 mil e R\$ 42 mil/],
]) test("bundled price exposes the approved component and keeps one reply • "+question, async t=>{
  let instructions;
  const r=await directCase(t,question,{draft:(_input,_n,text)=>{ instructions=text; return {}; }});
  assert.equal(r.previews.length,1);
  assert.equal(r.previews[0].deterministicReplyCode,"AMANDA-CONSULTA-BUNDLE-01");
  assert.equal(r.previews[0].bundledPriceCode,code);
  assert.ok(!Object.hasOwn(r.previews[0],"bundledPricePlan"));
  assert.match(instructions,/policyHints\.bundledPriceCode.*sem somar.*replyCode AMANDA-CONSULTA-BUNDLE-01/);
  assert.equal(r.alerts.length,0);
  assert.equal(r.patientMessages.length,1);
  assert.match(r.patientMessages[0],question.includes("online") ? /consulta online.*R\$ 500/ : /consulta presencial.*R\$ 500/);
  assert.match(r.patientMessages[0],range);
  assert.match(r.patientMessages[0],/não é um orçamento fechado/);
  assert.equal((r.patientMessages[0].match(/R\$/g)||[]).length,3);
});
test("bundled price never overrides the reader's veto", async t=>{
  const r=await directCase(t,"Valor da lipo de papada? E a consulta?",{draft:()=>({
    route:"human_review",automaticAllowed:false,replyCode:"",suggestedReply:""})});
  assert.equal(r.previews[0].bundledPriceCode,"LIPO-PAPADA-PRICE-RANGE-01");
  assert.equal(r.models.length,1);
  assert.equal(r.patientMessages.length,0);
  assert.equal(r.alerts.length,1);
  const alert = r.alerts[0].alert.messageText;
  assert.match(alert,/Sugestão para copiar após conferir:[\s\S]+500[\s\S]+12 mil[\s\S]+18 mil[\s\S]+não é um orçamento fechado/iu);
});
test("a combined procedure cannot borrow the isolated range inside a bundle", async t=>{
  const r=await directCase(t,"Quanto custa a lipo de papada com platisma? E a consulta?");
  assert.equal(r.previews[0].deterministicReplyCode,"AMANDA-CONSULTA-BUNDLE-01");
  assert.ok(!Object.hasOwn(r.previews[0],"bundledPriceCode"));
  assert.doesNotMatch(r.patientMessages.join(" "),/mil\b/);
  assert.equal(r.alerts.length,1);
});
test("a second question inherits the fee only for a clear, adjacent subject",async()=>{
  const {consultationQuestionTopics}=await import("./patient-turn-context.mjs");
  const {hasIsolatedLipoPapadaScope}=await import("./surgical-price-policy.mjs");
  for(const text of [
    "Quanto custa a consulta? E a lipo de papada é segura?",
    "Quanto custa a consulta? E o lifting cervical é indicado para mim?",
    "Quanto custa a consulta? E a lipo de papada não quero!",
    "Quanto custa a consulta? Não quero saber o preço da cirurgia. E a lipo de papada?",
    "Quanto custa a consulta? Vocês enviam fotos? E a lipo de papada?",
  ]) assert.ok(!consultationQuestionTopics(text).includes("price_surgery"),text);
  for(const text of [
    "Quanto custa a consulta online? E a lipo de papada com platisma?",
    "Quanto custa a consulta? E a lipo de papada com retirada de pele?",
    "Quanto custa o preenchimento? E a lipo de papada?",
    "Quanto custa a consulta? E a lipo de papada junto com fios?",
  ]) assert.equal(hasIsolatedLipoPapadaScope(text),false,text);
});
test("agenda review has a trace and reaches the team",async t=>{
  const r=await directCase(t,"Queria marcar",{draft:()=>({route:"appointment_review",automaticAllowed:false,replyCode:"",suggestedReply:""})});
  assert.equal(r.result.aiActiveReason,"appointment_review");
  assert.equal(r.alerts.length,1);
  assert.equal(r.patientMessages.length,0);
});

test("price before booking never starts a preference interview",async t=>{
  const r=await directCase(t,"Quero saber o valor do lifting facial antes de agendar a consulta.");
  assert.ok(!r.previews.some(p=>p.deterministicReplyCode==="AMANDA-AGENDA-PREFERENCE-01"));
  assert.doesNotMatch(r.patientMessages.join(" "),/quais dias|qual período/i);
});
test("a brief evaluation can be followed by a bare price question", async ()=>{
  const {priceChoiceRequest,PRICE_SUBJECT_QUESTION}=await import("./patient-turn-context.mjs");
  const last={role:"assistant",source:"bruna",text:"Na avaliação de otoplastia, a Dra. Amanda ouve o que você gostaria de melhorar, examina as orelhas e explica as opções e os limites. O que gostaria de esclarecer?"};
  assert.equal(priceChoiceRequest("Valor",[last]),PRICE_SUBJECT_QUESTION);
});

for(const text of ["Somo é a avaliação?", "Sei que depende da avaliação presencial. Gostaria de saber o valor do lifting facial antes de agendar a consulta.",
  "Obrigada! Assim que puder vou agendar a consulta (minha mãe é a interessada)",
  "Gostaria de verificar os horários, mas também preciso falar com algum funcionário. Em que número posso ligar?"]) {
  test("no premature scheduling for "+text, async t=>{
    const r=await directCase(t,text);
    assert.ok(!r.previews.some(p=>p.deterministicReplyCode==="AMANDA-AGENDA-PREFERENCE-01"));
    if (text.includes("funcionário")) assert.equal(r.alerts.length,1);
    if (text.includes("puder")) assert.equal(r.patientMessages.length,0);
  });
}
test("fee and requested booking share a single answer",async t=>{
  const r=await directCase(t,"Gostaria de saber o valor da consulta e marcar uma avaliação");
  assert.match(r.patientMessages.join(" "),/500.*dias.*período/i,JSON.stringify([r.previews[0]?.reason,r.previews[0]?.deterministicReplyCode,r.result.aiActiveReason]));
});

test("a cervical mini request cannot inherit the facial mini price",async t=>{
  const r=await directCase(t,"Tenho interesse apenas no minilifting cervical isolado. Quero uma faixa de valores antes de agendar a consulta.",{
    draft:()=>({replyCode:"LIFTING-PRICE-RANGE-01",procedure:"lifting_facial",suggestedReply:"O minilifting custa R$ 18 mil."})});
  assert.doesNotMatch(r.patientMessages.join(" "),amounts);
  assert.equal(r.alerts.length,1);
  assert.equal(r.result.automation.reason,"individual_assessment");
});

// Outcomes at the simulated transport boundary. Warmth must not introduce claims or a second sales question.
for (const [request, expected, forbidden] of [
  ["Queria marcar", /agenda.*Amanda|Amanda.*agenda/i, /reservad|agendad/i],
  ["Dia 17 às 16h dá?", /17 às 16h.*mês\?/i, /confirmado|reservado|agendado|confira o mês/i],
  ["Valor da lipo de papada? E a consulta?", /500.*12 mil.*18 mil/s, /Pix|parcelamento|débito/i],
  ["Qual o valor da consulta online? Tem nota?", /online.*500.*nota fiscal/is, /presencial|Pix|parcelamento/i],
  ["Qual o valor da consulta? Vocês emitem nota fiscal?", /500.*nota fiscal/is, /Pix|parcelamento/i],
  [ad+"\nNão moro em SP. Quero online", /consulta online/i, /exterior|horário|agendar/i],
  [ad+"\nTenho medo de ficar artificial", /natural|características/i, /garant|vai ficar|indicado|agendar|foto|R\$/i],
  [ad+"\nNão quero perder minha expressão", /expressão/i, /garant|vai ficar|indicado|agendar|foto|R\$/i],
  ["Você é um robô?", /assistente virtual|atendimento automatizado/i, /agendar|valor|cirurgia/i],
]) test("audit 15 • "+request.slice(-50),async t=>{
  const r=await directCase(t,request);
  assert.equal(r.patientMessages.length,1,JSON.stringify([r.result.automation?.reason,r.result.aiActiveReason,r.previews[0]?.deterministicReplyCode]));
  const msg=r.patientMessages[0];
  assert.match(msg,expected);
  assert.doesNotMatch(msg,forbidden);
  assert.ok((msg.match(/\?/g)||[]).length<=1);
});
for(const text of ["Não quero falar com robô", "Prefiro falar com uma pessoa", "Tem como falar com alguém da equipe?"]) {
  test("audit 15 • "+text,async t=>{
    const r=await directCase(t,ad+"\n"+text);
    assert.equal(r.result.automation.reason,"human_requested");
    assert.equal(r.alerts.length,1);
    if (text.includes("robô")) {
      assert.equal(r.models.length,0);
      assert.equal(r.patientMessages.length,0);
    }
    assert.doesNotMatch(r.patientMessages.join(" "),/consulta|agendar|valor|R\$|cirurgia|horários|não.*contato/i);
  });
}
test("audit 15 • no false handoff or invented clinical answer",async t=>{
  const r=await directCase(t,"Prefiro falar com um atendente",{failAlert:true});
  assert.equal(r.patientMessages.length,0);
  for(const x of ["Não quero falar com a equipe","Não preciso de um atendente","Prefiro não falar com uma pessoa"])
    assert.equal(openingContext(x).human,false);
  assert.equal(openingContext("Não quero falar com robô e não me chamem mais").stop,true);
});

test("audit 15 • preserve travel choice, without assuming the patient selected video", async t=>{
  const r=await directCase(t,bank[23].entrada.join("\n"));
  assert.match(r.patientMessages.join(" "),/presencial.*500.*opção online.*500/is);
  assert.equal(r.alerts.length,1);
});
test("audit 15 • a refusal to speak with automation is distinct from a refusal of contact",async t=>{
  const r=await directCase(t,"Não quero falar com robô e não me chamem mais.");
  assert.equal(r.result.automation.reason,"contact_refused");
  assert.equal(r.patientMessages.length,0);
});
test("audit 15 • never route a neutral identity question to a physician by inference",()=>{
  assert.equal(planAutomation({text:"Você é um robô?"}).professional,null);
});
test("audit 15 • separate concern supersedes the site invitation",async t=>{
  const r=await directCase(t,"Tenho receio de perder minha expressão.",{previousText:ad});
  assert.match(r.patientMessages.join(" "),/expressão.*limites/s);
  assert.doesNotMatch(r.patientMessages.join(" "),/foto|R\$|horários|[?]/i);
});
test("audit 15 • a mixed clinical question cannot use the simple reassurance",async t=>{
  const r=await directCase(t,ad+"\nTenho medo de ficar artificial. Já operei. Quanto fica refazer a cirurgia?");
  assert.equal(r.patientMessages.length,0);
  assert.equal(r.alerts.length,1);
});
test("audit 15 • no in-person payment terms on a video visit",async()=>{
  const {buildConsultationQuestionBundle} = await import("./consultation-question-bundle.mjs");
  const text="Qual o valor da consulta online? Quais as formas de pagar a consulta?";
  const bundle=buildConsultationQuestionBundle({text,plan:planAutomation({text})});
  assert.doesNotMatch(bundle?.body || "",/Pix|parcelamento|débito/i);
});

test("confirmed consultation fee falls back to the approved source before delivery",async t=>{
  const r=await directCase(t,"É R$ 700 a consulta, né?",{draft:()=>({
    replyWording:"contextual",
    suggestedReply:"Olá, Rosana! Eu sou a Bruna, assistente da Clínica LIV Faria Lima. A consulta presencial com a Dra. Amanda custa R$ 500. Na avaliação, ela ouve o que você busca.",
  })});
  assert.equal(r.patientMessages.length,1,r.result.aiActiveReason);
  assert.match(r.patientMessages[0],/R\$ 500/);
  assert.doesNotMatch(r.patientMessages[0],/700|Na avaliação/);
});
test("a simple unrouted online booking asks for the professional despite an overly specific draft",async t=>{
  const r=await directCase(t,"Quero marcar consulta, vocês fazem online?",{delivery:{},
    draft:()=>({professional:"amanda",procedure:"",replyCode:"",
      suggestedReply:"Olá! A Dra. Amanda atende por consulta online."})});
  assert.equal(r.patientMessages.length,1);
  assert.match(r.patientMessages[0],/profissional|especialidade/);
  assert.doesNotMatch(r.patientMessages[0],/Amanda|R\$|confirmei/);
});

test("an explicit booking after a generic site introduction collects preferences despite an informational draft",async t=>{
  const r=await directCase(t,ad+"\nGostaria de agendar",{draft:()=>({replyCode:"",
    suggestedReply:"Olá! Na avaliação, a Dra. Amanda explica as opções e os limites."})});
  assert.match(r.patientMessages.join(" "),/quais dias.*qual período/i,r.result.aiActiveReason);
  assert.doesNotMatch(r.patientMessages.join(" "),/na avaliação|reservei|agendei/i);
});

test("the explicit booking path preserves a review veto",async t=>{
  const r=await directCase(t,ad+"\nGostaria de agendar",{draft:()=>({
    route:"human_review",automaticAllowed:false,replyCode:"",suggestedReply:"",
  })});
  assert.equal(r.patientMessages.length,0);
  assert.equal(r.alerts.length,1);
});

test("B06 asks for a preference when the model sends a bare hours question to appointment review", async t => {
  const r = await directCase(t, "Quais os horários da consulta com a Amanda?", {
    draft: () => ({route:"appointment_review", automaticAllowed:false, procedure:"unknown", replyCode:"", suggestedReply:""}),
  });
  assert.equal(r.patientMessages.length, 1, r.result.aiActiveReason);
  assert.match(r.patientMessages[0], /quais dias.*qual período/i);
  assert.doesNotMatch(r.patientMessages[0], /confirmad|reservad/i);
  assert.equal(r.alerts.length, 0);
});

test("B06 preserves human review when the model flags it explicitly", async t => {
  const r = await directCase(t, "Quais os horários da consulta com a Dra. Amanda?", {
    draft: () => ({route:"human_review", automaticAllowed:false, replyCode:"", suggestedReply:""}),
  });
  assert.equal(r.patientMessages.length, 0);
  assert.equal(r.alerts.length, 1);
});

test("a personal opening with matching procedure can use approved wording when the model omits its code", async t => {
  const r = await directCase(t, ad + "\nNa verdade são as pálpebras", {
    draft: () => ({professional:"amanda", procedure:"blefaroplastia", replyCode:"",
      suggestedReply:"A Dra. Amanda pode avaliar suas pálpebras.", replyWording:"contextual"}),
  });
  assert.equal(r.patientMessages.length, 1, r.result.aiActiveReason);
  assert.match(r.patientMessages[0], /pálpebras/i);
});

test("explicit site booking presents verified slots before asking for preferences", async t => {
  t.mock.method(Date, "now", () => Date.parse("2026-12-10T12:00:00Z"));
  const slot = {professional:"Dra. Amanda", room:"Sala 1", day:"segunda-feira", date:"14/12/2026", time:"14:00"};
  const r = await directCase(t, ad + "\nGostaria de agendar", {slots:[slot]});
  assert.equal(r.patientMessages.length, 1, r.result.aiActiveReason);
  assert.match(r.patientMessages[0], /14\/12.*14:00.*Esse horário funciona/s);
  assert.doesNotMatch(r.patientMessages[0], /quais dias|confirmada|reservado/i);
});

test("explicit online question confirms the modality before giving the fee", async t => {
  const r = await directCase(t, "Qual o valor da consulta com a Dra. Amanda? Teria como ser consulta online?");
  assert.match(r.patientMessages.join(" "), /Sim, pode ser online.*consulta online.*R\$ 500/s);
});

test("another provider's fee creates a task with an explicit response even when the clinic cannot help", async () => {
  const {buildPatientCommitment} = await import("./patient-relationship.mjs");
  const messageText = "Gostaria de saber o valor da consulta do Dr. Paulo.";
  const task = buildPatientCommitment({eventId:"synthetic-provider", phone:"+5511900000001",
    plan:planAutomation({text:messageText}), messageText,
    semanticDecision:{route:"human_review", reviewReason:"surgical_price_review"}});
  assert.equal(task.kind, "human_review");
  assert.match(task.summary, /profissional indicado.*preço|profissional indicado.*valor/);
  assert.match(task.summary, /Responder pelo WhatsApp mesmo se/);
});

const matchingSlot = {professional:"Dra. Amanda", room:"Sala 1", day:"quarta-feira", date:"16/12/2026", time:"14:00", durationMinutes:90};
for (const request of ["Quais os horários da consulta com a Amanda?", "Queria marcar", "Quero marcar na quarta à tarde"]) {
  test("verified first visit suggests a real option without involving staff: "+request, async t=>{
    t.mock.method(Date,"now",()=>Date.parse("2026-12-10T12:00:00Z"));
    const r = await directCase(t,request,{slots:[matchingSlot]});
    assert.match(r.patientMessages.join(" "),/16\/12\/2026.*14:00.*funciona/s,JSON.stringify([r.result.automation,r.result.aiActiveReason,r.alerts[0]?.alert.messageText]));
    assert.equal(r.alerts.length,0);
    assert.equal(r.patientMessages.length,1);
    assert.doesNotMatch(r.patientMessages[0],/reservad|confirmad|quais dias/i);
  });
}
test("a missing month is a single clarification before calling the team", async t=>{
  const r=await directCase(t,"Dia 17 às 16h dá?");
  assert.match(r.patientMessages.join(" "),/17 às 16h de qual mês/);
  assert.equal(r.alerts.length,0,JSON.stringify([r.result.automation,r.result.aiActiveReason,r.alerts[0]?.alert.messageText]));
});
test("a matching first visit lost at recheck never sends a stale time", async t=>{
  t.mock.method(Date,"now",()=>Date.parse("2026-12-10T12:00:00Z"));
  let reads=0;
  const r=await directCase(t,"Quero marcar na quarta à tarde",{slots:()=>++reads===1?[matchingSlot]:[]});
  assert.equal(reads,2);
  assert.equal(r.patientMessages.length,0);
  assert.equal(r.alerts.length,1);
  assert.match(r.alerts[0].alert.messageText,/quarta à tarde/);
  assert.doesNotMatch(r.alerts[0].alert.messageText,/14:00/);
});
test("a blocked appointment or a different day cannot replace the requested window", async t=>{
  t.mock.method(Date,"now",()=>Date.parse("2026-12-10T12:00:00Z"));
  const r=await directCase(t,"Quero marcar na quarta à tarde",{slots:[{...matchingSlot,blocked:true},
    {...matchingSlot,day:"quinta-feira",date:"17/12/2026"}]});
  assert.doesNotMatch(r.patientMessages.join(" "),/14:00|17\/12/);
  assert.equal(r.alerts.length,1);
  assert.match(r.alerts[0].alert.messageText,/Rascunho para completar/);
});

test("staff receives a complement instead of the fee already in the patient's message", async t=>{
  const r=await directCase(t,"Qual é a média para rosto e pescoço juntos? E quanto é a consulta?");
  assert.equal(r.alerts.length,1);
  const staff=r.alerts[0].alert.messageText;
  assert.match(staff,/Sugestão para copiar após conferir:\nPara rosto e pescoço juntos/);
  assert.doesNotMatch(staff,/R\$|Eu sou a Bruna|mil\b/);
  assert.match(r.patientMessages[0],/500/);
  assert.doesNotMatch(r.patientMessages[0],/copiar|preencher|Sugestão|Conferir se/);
});
test("a third-party fee is a draft to verify, never the clinic default fee",async t=>{
  const r=await directCase(t,"Qual o preço da consulta do Dr. Paulo?");
  assert.equal(r.alerts.length,1);
  const staff=r.alerts[0].alert.messageText;
  assert.match(staff,/Rascunho para completar.*\n.*\[PROFISSIONAL\].*\[VALOR CONFIRMADO\]/);
  assert.match(staff,/Se não localizar/);
  assert.doesNotMatch(staff,/R\$|500|Amanda|Sugestão para copiar/);
  assert.doesNotMatch(r.patientMessages[0],/\[|R\$|500/);
});
test("the overnight team draft handles travel and the combined scope without repeating the fee",async t=>{
  const r=await exercise(t,{delivery:routed,alertTeam:true,confirmCandidate:true,
    message:{type:"text",errors:[],sendTime:"2026-12-09T01:05:00-03:00",text:{
      body:"Moro em outro estado. Qual o valor da consulta, disponibilidade de data e faixa para face + pescoço? Quantos dias preciso ficar em São Paulo depois da cirurgia?"}}});
  assert.equal(r.alerts.length,1);
  const draft=r.alerts[0].alert.messageText.split("Sugestão contextual para copiar após revisar:\n")[1];
  assert.match(draft,/São Paulo.*rosto e o pescoço juntos.*vídeo ou presencialmente/);
  assert.doesNotMatch(draft,/R\$|\d+ dias|mil\b/);
});
test("no handoff text may offer a reviewed slot against an explicit veto",async t=>{
  t.mock.method(Date,"now",()=>Date.parse("2026-12-10T12:00:00Z"));
  const r=await directCase(t,"Quero marcar na quarta à tarde",{slots:[matchingSlot],draft:()=>({
    route:"human_review",automaticAllowed:false,replyCode:"",suggestedReply:""})});
  assert.equal(r.alerts.length,1);
  assert.doesNotMatch(r.alerts[0].alert.messageText,/14:00/);
  assert.equal(r.patientMessages.length,0);
});

function firstVisitHistory(ask, question) {
  return [{role:"user",source:"patient",eventId:"first-request",at:"2026-10-04T15:58:00Z",text:ask},
    {role:"assistant",source:"bruna",eventId:"first-reply",at:"2026-10-04T15:59:00Z",text:question}];
}
const preferenceHistory = firstVisitHistory("Quais os horários da consulta com a Amanda?",
  "Olá! Eu sou a Bruna, assistente da Clínica LIV Faria Lima. Quais dias da semana e qual período você prefere para a equipe conferir a agenda da Dra. Amanda?");
for(const [body,offer] of [["Quarta à tarde",true],["Quarta de manhã",false],["Prefiro quarta à tarde",true],
  ["Na quarta à tarde",true],["Quinta não, quarta à tarde",false],["À tarde",true]]) {
  test("a short answer to Bruna's first preference question leads to one next step: "+body,async t=>{
    t.mock.method(Date,"now",()=>Date.parse("2026-12-10T12:00:00Z"));
    const r=await directCase(t,body,{history:preferenceHistory,slots:[matchingSlot],delivery:{...routed,updated:true,inserted:false}});
    assert.equal(r.patientMessages.length,1,JSON.stringify([r.result.automation,r.result.aiActiveReason]));
    assert.equal(r.alerts.length,offer?0:1);
    assert.doesNotMatch(r.patientMessages[0],/Quais dias|confirmada|reservado|quinta/i);
    if (offer) assert.match(r.patientMessages[0],/16\/12\/2026.*14:00.*funciona/s);
    else {
      assert.match(r.alerts[0].alert.messageText,/Rascunho para completar/);
      assert.match(r.patientMessages[0],/quarta/);
    }
  });
}
test("a single month resolves the previous day and time without guessing a year or a slot",async t=>{
  const history = firstVisitHistory("Dia 17 às 16h dá?",
    "Olá! Você pensou no dia 17 às 16h de qual mês? A equipe ainda precisa conferir a agenda da Dra. Amanda.");
  const r=await directCase(t,"Janeiro",{history,slots:[matchingSlot]});
  assert.equal(r.alerts.length,1,JSON.stringify(r.result.automation));
  assert.match(r.alerts[0].alert.messageText,/17 de janeiro às 16h/);
  assert.match(r.patientMessages.join(" "),/17 de janeiro às 16h/);
  assert.doesNotMatch(r.patientMessages.join(" "),/14:00|202[67]|confirmada|reservado|de qual mês/);
});
test("a preference cannot take over after a human response or without a matching question",async()=>{
  const {firstVisitPreferenceAnswer}=await import("./appointment-suggestions.mjs");
  for(const change of [{source:"equipe_humana"},{text:"Posso explicar a avaliação?"},{at:"2026-09-10T15:59:00Z"}]) {
    const history=[preferenceHistory[0],{...preferenceHistory[1],...change}];
    assert.equal(firstVisitPreferenceAnswer("Quarta à tarde",history,"2026-10-04T16:05:00Z"),null);
  }
});

for (const [text, range] of [
  ["Quero agendar uma consulta. Quanto custa a blefaroplastia?", /10 mil e R\$ 18 mil/],
  ["Quanto custa a otoplastia? Queria agendar a consulta.", /8 mil e R\$ 14 mil/],
  ["Quero marcar uma avaliação e saber o valor do lifting facial", /26 mil e R\$ 42 mil/],
]) test("preço cirúrgico e agenda na mesma conversa · " + text, async t => {
  const r = await directCase(t, text, {slots:()=>assert.fail("agenda deve ficar com a equipe")});
  assert.equal(r.patientMessages.length, 1, JSON.stringify([r.result.automation, r.result.aiActiveReason,r.previews[0]?.deterministicReplyCode]));
  assert.match(r.patientMessages[0], range);
  assert.match(r.patientMessages[0], /não é um orçamento fechado/);
  assert.match(r.patientMessages[0], /equipe.*horários.*consulta/);
  assert.doesNotMatch(r.patientMessages[0], /R\$\s*500|reservad|confirmad[oa]|quais dias|me conta/i);
  assert.equal(r.alerts.length, 1);
  assert.match(JSON.stringify(r.alerts[0].alert), /horários.*consulta/);
  assert.equal(r.appointmentChanges.length, 0);
});
test("preço cirúrgico e agenda não prometem retorno sem recibo da equipe", async t => {
  const r = await directCase(t,"Quero agendar uma consulta. Quanto custa a blefaroplastia?", {failAlert:true});
  assert.deepEqual(r.patientMessages,[]);
  assert.equal(r.appointmentChanges.length, 0);
});

for (const [label, body, options] of [
  ["menor de idade", "Tenho 16 anos. Quero agendar uma consulta. Quanto custa a blefaroplastia?", {}],
  ["procedimento combinado", "Quanto custa a lipo de papada com platisma? Quero marcar uma consulta.", {}],
  ["faixa já informada", "Quero marcar uma consulta. Quanto custa a otoplastia?", {
    history: firstVisitHistory("Quanto custa a otoplastia?", "A otoplastia costuma ficar entre R$ 8 mil e R$ 14 mil. Essa faixa não é um orçamento fechado."),
  }],
  ["veto à resposta automática", "Quero marcar uma consulta. Quanto custa o lifting facial?", {
    draft: () => ({route:"human_review",automaticAllowed:false,replyCode:"",suggestedReply:""}),
  }],
]) test("preço cirúrgico e agenda respeitam a revisão humana · " + label, async t => {
  const r = await directCase(t, body, options);
  assert.doesNotMatch(r.patientMessages.join(" "), /R\$|\bmil\b|reservad|confirmad[oa]/i);
  if (options.draft) assert.deepEqual(r.patientMessages, []);
  assert.equal(r.alerts.length, 1);
  assert.equal(r.appointmentChanges.length, 0);
});

for (const body of [
  "Quero marcar uma consulta, mas antes preciso saber o valor da otoplastia.",
  "Queria marcar a consulta, só que primeiro quero saber quanto custa a blefaroplastia.",
  "Antes de agendar uma consulta queria saber o valor da blefaroplastia.",
]) test("primeiro o preço, sem adiantar a agenda · " + body, async t => {
  const r = await directCase(t, body, {slots:()=>assert.fail("não deve consultar a agenda")});
  assert.equal(r.patientMessages.length, 1, JSON.stringify([r.result.automation,r.result.aiActiveReason]));
  assert.match(r.patientMessages[0], body.includes("otoplastia") ? /8 mil e R\$ 14 mil/ : /10 mil e R\$ 18 mil/);
  assert.doesNotMatch(r.patientMessages[0], /R\$\s*500|horários|agendar|quais dias|me conta/i);
  assert.equal(r.alerts.length, 0);
  assert.equal(r.appointmentChanges.length, 0);
});

for (const status of ["transcribed","uncertain"]) test("a recusa de agenda no áudio resiste à menção de turno de trabalho · "+status, async t => {
  const text = "Olá. Quero deixar claro que não desejo agendar uma consulta agora. Estou apenas organizando as minhas dúvidas para uma conversa futura. Durante a semana, só consigo conversar depois das 15 horas, porque trabalho pela manhã. Meu nome é Elisa, e prefiro ser chamada assim. A equipe já confirmou que o documento foi enviado, então essa parte está resolvida. Ainda quero entender como funciona a avaliação presencial e o que devo levar no dia em que pedir marcar. Por enquanto, não procure horários para mim. Vou ler as informações com calma e depois entrar em contato novamente. Obrigada por guardar esse contexto e respeitar o meu tempo.";
  let reads = 0;
  const contracts = [];
  const r = await exercise(t,{delivery:routed,alertTeam:true,confirmCandidate:true,
    message:{type:"audio",errors:[],audio:{id:"synthetic-voice"}},
    audioResult:{text,status,autoReplyEligible:status==="transcribed"},
    slots:()=>{ reads++;return [matchingSlot]; },
    draft: input => {
      contracts.push(input.replyContract);
      return {};
    },
  });
  assert.equal(reads,0);
  assert.equal(r.appointmentChanges.length,0);
  assert.doesNotMatch(r.patientMessages.join(" "),/horários|quais dias|reservad|agendad|confirmad[ao]/i);
  if (status === "uncertain") {
    assert.equal(r.alerts.length,1);
    assert.equal(r.models.length,0);
    assert.equal(r.result.automation.reason,"unsupported_or_empty_message");
  } else {
    assert.ok(contracts.length>0);
    assert.ok(contracts.every(c=>!c.unresolvedIntents.includes("scheduling")));
    assert.equal(r.patientMessages.length,1);
  }
});

for (const [body, destination, source] of [
  ["Tem antes e depois?", "procedimentos"],
  ["Vi o Instagram de vocês. Posso ver alguns resultados?", "procedimentos"],
  ["Vi no Instagram, tem antes e depois de blefaroplastia?", "blefaroplastia"],
  ["Tem fotos dos resultados do lifting facial?", "lifting-facial", "120251254720680627"],
  ["Antes e depois do lifting cervical?", "lifting-cervical", "120251248762170627"],
  ["Tem antes e depois da abdominoplastia?", "mama"],
  [facial + "\nTem antes e depois?", "lifting-facial", "120251254720680627"],
  [cervical + "\nPosso ver o antes e depois?", "lifting-cervical", "120251248762170627"],
  ["Tem antes e depois?", "lifting-facial", "120251254720680627"],
]) test("galeria no WhatsApp · " + body, async t => {
  const {patientMessages, previews, leads, result} = await fromAd(t, body, {
    message: source ? {referral: {source_type:"ad", source_id:source}} : {},
  });
  const info = JSON.stringify({reasons:previews.map(h=>[h.reason,h.deterministicReplyCode]),action:result.conversationAction?.action, route:result.automation?.reason});
  assert.equal(previews[0]?.deterministicReplyCode, "AMANDA-ANTES-DEPOIS-01", info);
  assert.equal(patientMessages.length, 1, info);
  const [reply] = patientMessages;
  assert.equal(reply.match(/https?:\/\/\S+/g)?.length, 1);
  assert.ok(reply.includes("https://draamandaschroeder.com.br/" + destination + "/#resultados"), reply);
  assert.match(reply, /antes e depois.*site|site.*antes e depois/i);
  assert.match(reply, /privacidade.*paciente/i);
  assert.match(reply, /consulta.*mostrar outros casos/i);
  if (destination === "mama") assert.match(reply, /combinada.*18 anos/);
  assert.doesNotMatch(reply, /instagram\.com|anúncio|\.jpg|\.webp|agendar|garant|M26|JID|Ref\./i);
  assert.equal(leads[0].lead.text, body);
});

test("galeria no WhatsApp · explica sem URL se a pessoa recusar o link", async t => {
  const {patientMessages, previews} = await fromAd(t, "Tem antes e depois? Sem link, por favor.");
  assert.equal(patientMessages.length, 1, JSON.stringify(previews.map(h=>[h.reason,h.deterministicReplyCode])));
  assert.match(patientMessages[0], /antes e depois.*site[\s\S]*privacidade.*consulta.*outros casos/);
  assert.doesNotMatch(patientMessages[0], /https?:|\.com\.br/);
});

test("galeria no WhatsApp · responde também ao valor da consulta", async t => {
  const {patientMessages, previews} = await fromAd(t, "Quanto custa a consulta? Tem antes e depois?");
  assert.equal(patientMessages.length, 1, JSON.stringify(previews.map(h=>[h.reason,h.deterministicReplyCode])));
  assert.match(patientMessages[0], /R\$/);
  assert.match(patientMessages[0], /antes e depois.*site[\s\S]*#resultados[\s\S]*privacidade.*consulta.*outros casos/);
});

test("galeria no WhatsApp · o veto do modelo ainda bloqueia envio", async t => {
  const {patientMessages, previews} = await fromAd(t, "Vi no Instagram, tem antes e depois?", {
    draft:()=>({route:"human_review",automaticAllowed:false, replyCode:"", suggestedReply:"", reviewReason:"clinical_review"}),
  });
  assert.ok(previews.length);
  assert.deepEqual(patientMessages, []);
});

test("galeria no WhatsApp · a origem e uma pergunta de cuidados não pedem fotos nem perfil", () => {
  for (const text of ["Vi no Instagram, quais cuidados eu preciso ter antes e depois da cirurgia?", "Vim pelo Instagram", "Posso te mandar as minhas fotos de antes e depois?"]) {
    assert.ok(!["AMANDA-OFFICIAL-LINKS-01", "AMANDA-ANTES-DEPOIS-01"].includes(planAutomation({text, messageType:"text"}).replyCode), text);
  }
  assert.equal(planAutomation({text:"Vocês têm Instagram?",messageType:"text"}).replyCode, "AMANDA-OFFICIAL-LINKS-01");
});

test("galeria no WhatsApp · sem profissional confirmado, preserva a análise de contexto", async t => {
  const inputs = [];
  const {patientMessages} = await exercise(t, {
    confirmCandidate: true,
    message: {type:"text", text:{body:"Vi no Instagram, tem antes e depois?"}},
    draft: (input, i, instructions) => {
      inputs.push({input,instructions});
      return {route:"human_review", automaticAllowed:false, replyCode:"", suggestedReply:"", reviewReason:"clinical_review"};
    },
  });
  assert.equal(inputs[0]?.input.siteResource?.url, "https://draamandaschroeder.com.br/procedimentos/#resultados");
  assert.match(inputs[0].instructions, /privacidade de cada paciente/);
  assert.deepEqual(patientMessages, []);
});

test("uncertain delivery never suggests switching to the Chrome tab",async t=>{
  const attempt=await fromAd(t,cervical,{providerStatus:503});
  assert.equal(attempt.result.patientDeliveryIssue,"uncertain");
  assert.equal(attempt.result.webFallback,"manual_review");
  assert.equal(attempt.alerts.length,1);
  assert.doesNotMatch(attempt.alerts[0].alert.messageText,/WhatsApp Web/);
});

// Exercise the whole outgoing path even when the semantic review accepts the candidate.
for (const text of [
  "Quanto custa a consulta? Desisti. Não me mandem mais mensagens.",
  "Queria ver antes e depois, mas desisti. Não me envie mais mensagens.",
  "Fiz mastopexia ontem. Posso viajar antes e depois do procedimento?",
  "Tenho cirurgia marcada, devo parar de fumar antes e depois da cirurgia?",
  "Quanto custa a consulta de retorno? Já fiz a cirurgia com a Dra. Amanda.",
  "Quanto custa a consulta pós-operatória? Já fiz a cirurgia com a Dra. Amanda.",
  "Sou obrigada a mostrar antes e depois?",
]) test("integração 1712 · sem oferta nem fotos · " + text, async t => {
  const r = await fromAd(t,text);
  assert.deepEqual(r.patientMessages, []);
  assert.ok(r.previews.every(p=>!p.deterministicReplyPreview));
  assert.deepEqual(r.appointmentChanges, []);
});

for (const [text, yes, no] of [
  ["Tem antes e depois? Prefiro não receber links.", /privacidade/, /https:/],
  ["Tem antes e depois? Pode não mandar o link por favor?", /privacidade/, /https:/],
  ["Vi um anúncio no Instagram, qual o valor da consulta?", /R\$\s*500/, /instagram.com/],
  ["Acompanho a doutora no Instagram, quanto custa a consulta?", /R\$\s*500/, /instagram.com/],
  ["Aceita plano? Quanto é a consulta?", /(?=.*500)(?=.*particular)/is, /instagram.com/],
  ["Quanto custa o lifting facial? Tem antes e depois?", /(?=.*26 mil)(?=.*#resultados)(?=.*privacidade)/is, /quanto-custa/],
  ["Quero ver antes e depois de blefaroplastia. Vocês atendem aos sábados?", /(?=.*blefaroplastia\/#resultados)(?=.*sábados)/is, /confirmado|reservado/],
  ["Olá! Gostaria de tirar uma dúvida com a equipe sobre a primeira consulta com a Dra. Amanda.\nQuanto custa?", /R\$\s*500/, /R\$\s*26/],
  ["Antes e depois de injetáveis?", /injetaveis\/#resultados/, /procedimentos\/#resultados/],
]) test("integração 1712 · responde por inteiro · "+text, async t=>{
  const {patientMessages, result,previews}=await fromAd(t,text);
  const diagnostic = JSON.stringify([result.automation?.reason,previews[0]?.deterministicReplyCode,result.aiActiveStatus,previews[0]?.deterministicReplyPreview]);
  assert.equal(patientMessages.length,1,diagnostic);
  assert.match(patientMessages[0],yes);
  assert.doesNotMatch(patientMessages[0],no);
  assert.ok((patientMessages[0].match(/https:\/\//g)||[]).length<=1);
});

for (const [question,ref,topic] of [
  [
    "Olá! Qual é a diferença entre lifting facial e tratamentos injetáveis?",
    "lifting-facial",
    "injetáveis"
  ],
  [
    "Olá! Qual é a diferença entre lip lifting e preenchimento labial?",
    "lip-lifting",
    "preenchimento"
  ],
  [
    "Olá! Qual é a diferença entre otomodelação e otoplastia?",
    "otoplastia",
    "otoplastia"
  ],
  [
    "Olá! Gostaria de entender o que entra no orçamento de uma cirurgia plástica facial.",
    "cirurgia-facial-preco",
    "hospital"
  ],
  [
    "Olá! Como funciona o preparo para a ninfoplastia?",
    "ninfoplastia",
    "preparo"
  ],
  [
    "Olá! Como a Dra. Amanda avalia se a mastopexia pode ser feita com ou sem prótese?",
    "mama",
    "volume"
  ],
  [
    "Olá! Gostaria de falar com a equipe da Dra. Amanda sobre cuidados com a cicatriz.",
    "conteudos",
    "cicatriz"
  ],
  [
    "Olá! Gostaria de saber como funciona o preparo para a cirurgia e o que levar à consulta.",
    "seguranca",
    "medicamentos"
  ]
]) test("1712 · pergunta do guia sem agendamento presumido · "+ref, async t=>{
  const {patientMessages,appointmentChanges,result,previews}=await fromAd(t,question+"\n\nRef. SITE-"+ref);
  assert.deepEqual(appointmentChanges,[]);
  assert.equal(patientMessages.length,1,JSON.stringify([result.automation?.reason,previews[0]?.deterministicReplyPreview]));
  assert.ok(patientMessages[0].toLowerCase().includes(topic),patientMessages[0]);
  assert.doesNotMatch(patientMessages[0],/agendad|horário|reservad[oa] para|R\$\s*\d|que dúvida você tem/i);
});

test("1712 · reprocessamento espera o recibo e mantém a chave da mensagem original",async t=>{
  const pending=await fromAd(t,cervical,{delivery:{duplicate:true},priorReceipt:"sending",expectedStatus:503});
  assert.equal(pending.result.automaticWorkFinished,false);
  assert.equal(pending.result.error,"original_reply_receipt_pending");
  assert.deepEqual(pending.patientMessages,[]);
  const initial=await fromAd(t,cervical,{delivery:{messageEventId:"original-a"},providerStatus:403});
  const duplicate=await fromAd(t,cervical,{delivery:{duplicate:true,messageEventId:"original-a"},priorReceipt:"uncertain"});
  assert.equal(duplicate.alerts[0].alert.eventId,initial.alerts[0].alert.eventId);
  assert.equal(duplicate.alerts[0].alert.eventId,"delivery-"+initial.result.deliveryReviewEventId);
  assert.deepEqual(duplicate.patientMessages,[]);
});

for (const [first,second] of [["Bom dia valor","Papada flacida"],["Flacidez na papada","Qual o valor?"],["Valor","Papada flácida"]]) {
  test("papada1712 · responde ao preço do anúncio sem pedir escolha de cirurgia · "+first,async t=>{
    const history=[facial,first].map((text,j)=>({role:"user",source:"patient",text,eventId:"first-"+j,at:"2026-10-04T16:0"+(3+j)+":53Z"}));
    const {patientMessages,appointmentChanges}=await fromAd(t,second,{history});
    assert.equal(patientMessages.length,1);
    const [answer]=patientMessages;
    assert.match(answer,/flacidez.*papada/i);
    assert.match(answer,/lifting facial do anúncio.*26 mil.*42 mil/i);
    assert.match(answer,/Dra\. Amanda.*avalia/i);
    assert.doesNotMatch(answer,/\?|lipo de papada|cervicoplastia|R\$ 12|horários|você precisa|assistente virtual/i);
    assert.deepEqual(appointmentChanges,[]);
  });
}

for (const detail of ["Papada flácida", "Papada flácida. Quanto custa a consulta?", "Papada flácida. Não quero saber o preço.", "Bom dia valor. Papada flácida. Não me mandem mais mensagens."]) {
  test("papada1712 · a referência do anúncio não autoriza preço por si só · "+detail,async t=>{
    const {patientMessages,previews}=await fromAd(t,detail,{previousText:facial});
    for(const body of [...patientMessages,...previews.map(p=>p.deterministicReplyPreview||"")]) {
      assert.doesNotMatch(body,/26 mil|42 mil|12 mil|18 mil/);
    }
    if(detail.includes("Não me mandem")) assert.deepEqual(patientMessages,[]);
  });
}

// One pending block, in chronological order. The ad is not an answer from the patient.
function fragmentedOpening(t, ...turns) {
  const last = turns.pop();
  const history = turns.map((turn, i) => ({
    ...(typeof turn === "string" ? {role:"user",source:"patient",text:turn} : turn),
    eventId:"synthetic-frag-" + i,
    at:new Date(Date.parse("2026-10-04T16:05:00Z") - (turns.length-i)*17000).toISOString(),
  }));
  return fromAd(t, last, {history});
}

for (const [origin, first, last, region] of [
  [facial,"Oi, gostaria de saber o valor","Tenho flacidez na papada",/flacidez na papada/i],
  [facial,"Qual o preço?","Minha papada está flácida",/flacidez na papada/i],
  [facial,"Oi, quanto custa?","Pele solta embaixo do queixo",/queixo/i],
  [facial,"Bom dia, valor?","Flacidez no pescoço",/flacidez no pescoço/i],
  [facial,"Papada flácida","Queria saber quanto fica",/flacidez na papada/i],
  [cervical,"Bom dia valor","Papada flacida",/flacidez na papada/i],
  [facial,"O valor por favor","Papada flacida",/flacidez na papada/i],
  [facial,"Valor","Minha preocupação é ficar artificial",/expressão|natural/i],
  [facial,"Valor","Flacidez facial",/avalia a flacidez/i],
  [facial,"Preço","Tenho papada flácida. Vocês parcelam?",/parcelado/i],
  [facial,"Quanto fica?","Tenho papada flácida. Onde vocês ficam?",/Pais Leme/i],
  [facial,"Valor da consulta e da cirurgia","Tenho papada flácida",/500/],
  [facial,"Bom dia valor","Papada flacida. Tem antes e depois?",/flacidez na papada/i],
]) {
  test("contexto1712 · preço e detalhe · "+first+" / "+last, async t => {
    const {patientMessages,appointmentChanges} = await fragmentedOpening(t, origin, first, last);
    assert.equal(patientMessages.length,1);
    const [answer] = patientMessages;
    assert.match(answer,origin===facial ? /lifting facial do anúncio.*26 mil.*42 mil/i : /lifting cervical.*18 mil.*26 mil/i);
    assert.match(answer,region);
    if (last.includes("papada")) assert.match(answer,/flacidez na papada/i);
    assert.match(answer,/não é um orçamento fechado/);
    assert.doesNotMatch(answer,/lipo de papada|12 mil|qual (?:cirurgia|procedimento)|horários|você precisa/i);
    if (last.includes("antes e depois")) {
      assert.match(answer,/#resultados/);
      assert.match(answer,/privacidade/i);
    }
    assert.deepEqual(appointmentChanges,[]);
  });
}

for (const last of ["Só a papada","Não quero lifting, só a papada","Quero fazer só o pescoço",
    "Bolsas nos olhos","Flacidez no rosto e no pescoço","Pálpebras caídas","É só embaixo do queixo",
    "Tenho flacidez na papada e não quero cirurgia","Não tenho papada, é flacidez no pescoço","É para papada."]) {
  test("contexto1712 · não herda preço quando o pedido muda · "+last, async t => {
    const {patientMessages,previews,alerts,appointmentChanges} = await fragmentedOpening(t, facial, "Quanto custa?", last);
    assert.equal(alerts.length,1);
    assert.match(alerts[0].alert.messageText,/Quanto custa/i);
    assert.ok(alerts[0].alert.messageText.includes(last));
    assert.match(alerts[0].alert.messageText,/sem pedir que escolha/);
    for (const body of [...patientMessages,...previews.map(p=>p.deterministicReplyPreview||"")]) {
      assert.doesNotMatch(body,/R\$|mil\b|qual procedimento|qual cirurgia|você quer saber o valor de/i);
    }
    assert.deepEqual(appointmentChanges,[]);
  });
}

for (const last of ["Não quero receber mensagem","Não me mande mensagem","Pare de mandar mensagem","Não envie mais mensagens"]) {
  test("contexto1712 · recusa prevalece · "+last, async t => {
    const {patientMessages,appointmentChanges,previews} = await fragmentedOpening(t,facial,"Quanto custa?",last);
    assert.deepEqual(patientMessages,[]);
    assert.deepEqual(appointmentChanges,[]);
    assert.ok(previews.every(p=>p.reason==="contact_refused" && !p.automaticAllowed && !p.deterministicReplyPreview));
  });
}

test("contexto1712 · consulta e queixa sem pedir preço de cirurgia", async t => {
  const {patientMessages} = await fragmentedOpening(t,facial,"Quanto custa a consulta?","Só a papada");
  assert.match(patientMessages[0],/500/);
  assert.doesNotMatch(patientMessages[0],/mil\b/);
});

test("contexto1712 · só quero saber o valor não restringe a região nem autoriza agendar", async t => {
  const {patientMessages,appointmentChanges} = await fragmentedOpening(t,facial,"Não quero agendar","Só quero saber o valor");
  assert.match(patientMessages[0],/26 mil.*42 mil/);
  assert.doesNotMatch(patientMessages[0],/horários/);
  assert.deepEqual(appointmentChanges,[]);
});

test("contexto1712 · falha no aviso não equivale a encaminhamento concluído", async t => {
  const r = await fromAd(t,"Só a papada",{previousText:facial+" Quanto custa?",failAlert:true});
  assert.equal(r.result.aiActiveStatus,"failed");
  assert.equal(r.result.aiActiveReason,"pending_block_alert_failed");
  assert.deepEqual(r.patientMessages,[]);
});

test("contexto1712 · sugestão de preço do modelo não supera a correção da pessoa", async t => {
  const r = await fromAd(t,"Só a papada",{
    previousText:facial+" Quanto custa?",
    draft:()=>({procedure:"lifting_facial",replyCode:"LIFTING-PRICE-RANGE-01",suggestedReply:"O lifting facial fica entre R$ 26 mil e R$ 42 mil."}),
  });
  assert.equal(r.alerts.length,1);
  assert.doesNotMatch(r.alerts[0].alert.messageText,/26 mil|42 mil/);
  assert.deepEqual(r.patientMessages,[]);
});

const acknowledgedLifting = {role:"assistant",source:"bruna",text:"Olá, sou a Bruna da Clínica LIV. O que você gostaria de saber sobre o lifting facial?"};
test("contexto1712 · saudação intermediária preserva pergunta e queixa", async t => {
  const r = await fragmentedOpening(t,facial,acknowledgedLifting,"Bom dia valor","Papada flácida");
  assert.match(r.patientMessages[0],/lifting facial do anúncio.*26 mil.*42 mil.*flacidez na papada/is);
  assert.doesNotMatch(r.patientMessages[0],/sou a Bruna|horários/i);
});

test("contexto1712 · saudação intermediária não anula a restrição", async t => {
  const r = await fragmentedOpening(t,facial,acknowledgedLifting,"Quanto custa?","Só a papada");
  assert.equal(r.alerts.length,1);
  assert.deepEqual(r.patientMessages,[]);
});

test("contexto1712 · assunto antigo, mudança de profissional e mensagem da equipe não reabrem anúncio", async () => {
  const {liftingOpeningDetails} = await import("./patient-turn-context.mjs");
  const patient = {role:"patient",source:"paciente",text:facial};
  for (const history of [[patient,{...acknowledgedLifting,source:"equipe_humana"}],
    [patient,{...acknowledgedLifting,text:"A consulta com o Dr. Daniel é presencial."}],
    [patient,acknowledgedLifting,{...patient,text:"Queria uma consulta."}]]) {
    assert.equal(liftingOpeningDetails("Preço. Papada flácida",history),null);
  }
});

for (const detail of ["Tenho 16 anos","Operei ontem, estou com falta de ar"]) {
  test("contexto1712 · protege caso de risco após preço · "+detail, async t => {
    const r = await fragmentedOpening(t,facial,"Bom dia valor","Papada flácida",detail);
    assert.ok(r.alerts.length>0);
    assert.doesNotMatch(r.patientMessages.join(" "),/R\$|mil\b|horários/);
    assert.deepEqual(r.appointmentChanges,[]);
  });
}

test("contexto1712 · se restringiu à consulta, o convite não bloqueia a resposta", async t => {
  const r = await fragmentedOpening(t,facial,"Quanto custa?","Quero saber só o preço da consulta");
  assert.equal(r.patientMessages.length,1);
  assert.match(r.patientMessages[0],/500/);
  assert.doesNotMatch(r.patientMessages[0],/horário|mil\b|consulta presencial acontece/);
  assert.equal(r.alerts.length,0);
});

test("contexto1712 · taxa da consulta e incômodo são preservados juntos", async t => {
  const r = await fragmentedOpening(t,facial,"Qual o valor da consulta?","Papada flácida");
  assert.match(r.patientMessages[0],/500.*flacidez na papada/is);
  assert.doesNotMatch(r.patientMessages[0],/26 mil|42 mil/);
});

test("contexto1712 · sem pergunta de preço, a falha do modelo mantém a queixa para a equipe", async t => {
  const r = await fragmentedOpening(t,facial,"Bom dia","Papada flácida");
  assert.deepEqual(r.patientMessages,[]);
  assert.equal(r.alerts.length,1);
  assert.match(r.alerts[0].alert.messageText,/Bom dia.*Papada flácida/is);
  assert.doesNotMatch(r.alerts[0].alert.messageText,/26 mil|42 mil/);
});

for(const offer of ["Caso.precise foto disponibilizo","Caso.precise de uma foto, disponibilizo","Se precisar posso enviar uma foto","Se.precisar de foto posso disponibilizar"]) test("cervical1712 · "+offer, async t => {
  const r = await fragmentedOpening(t, cervical, "Olá, boa tarde", "Assisti ao vídeo sobre cervicoplastia",
    "Poderiam informar o valor aproximado desse procedimento?", "Tenho 49 anos", offer);
  assert.equal(r.patientMessages.length,1);
  assert.match(r.patientMessages[0],/cervicoplastia.*18 mil.*26 mil/is);
  assert.doesNotMatch(r.patientMessages[0],/não (?:precisa|é preciso|é necessário)|recebi a foto/i);
  assert.match(r.patientMessages[0],/Obrigada pela confiança! Se você se sentir à vontade, pode enviar a foto por aqui/i);
  assert.match(r.patientMessages[0],/valor global.*hospital.*anestesia.*materiais/is);
  assert.deepEqual(r.alerts,[]);
  assert.deepEqual(r.appointmentChanges,[]);
});

function syntheticCervicalHistory() {
  return [cervical,"Boa tarde", "Vi o vídeo da cervicoplastia", "Qual o preço aproximado da cirurgia?", "Estou com 48 anos"].map((text,i)=>({
    role:"user",source:"patient",text,eventId:"synthetic-offer-"+i,
    at:new Date(Date.parse("2026-10-04T16:05:00Z") - (5-i)*17000).toISOString(),
  }));
}

test("cervical1712 · modelo reformula a estimativa com oferta opcional", async t => {
  const r=await fromAd(t,"Se precisar de foto eu envio",{history:syntheticCervicalHistory(),draft:input=>({
    suggestedReply:input.policyHints.deterministicReplyPreview+"\n\nNão é necessário enviar sua foto para ter uma ideia de valor."
  })});
  assert.equal(r.patientMessages.length,1);
  assert.match(r.patientMessages[0],/valor global.*hospital.*anestesia.*materiais/is);
  assert.match(r.patientMessages[0],/Obrigada pela confiança! Se você se sentir à vontade, pode enviar a foto por aqui/i);
  assert.doesNotMatch(r.patientMessages[0],/não é necessário enviar/i);
  assert.equal(r.patientMessages[0].match(/sou a Bruna/ig)?.length,1, r.patientMessages[0]);
  assert.deepEqual(r.alerts,[]);
});

test("cervical1712 · oferta de foto não libera valor alterado pelo modelo", async t => {
  const r = await fromAd(t,"Se precisar de foto eu envio",{
    history:syntheticCervicalHistory(),
    draft:input=>({suggestedReply:input.policyHints.deterministicReplyPreview.replace("18 mil","17 mil")})
  });
  assert.doesNotMatch(r.patientMessages.join(" "),/17 mil/i);
  assert.deepEqual(r.appointmentChanges,[]);
});

for (const detail of ["Tenho 16 anos", "Não me mandem mais mensagens"]) test("cervical1712 · preserva proteção para "+detail, async t => {
  const r = await fragmentedOpening(t, cervical, "Quanto custa a cervicoplastia?", detail, "Se precisar de uma foto, envio");
  assert.doesNotMatch(r.patientMessages.join(" "),/R\$|18 mil|26 mil/i);
  assert.deepEqual(r.appointmentChanges,[]);
});

for (const stop of [
  "Não me mande mais nada", "Não quero que me chamem mais",
  "Não quero receber mais nenhuma mensagem", "Não me envie mais msgs",
  "Não entrem mais em contato comigo", "Prefiro não receber mais mensagens",
]) test("final1712 · interrompe o contato mesmo após pedido de valor · " + stop,async t=>{
  const r=await fragmentedOpening(t,facial,"Valor",stop);
  assert.deepEqual(r.patientMessages,[]);
  assert.deepEqual(r.appointmentChanges,[]);
  assert.ok(r.previews.every(p=>p.reason==="contact_refused" && !p.automaticAllowed && !p.deterministicReplyPreview));
});

for (const parts of [["Não tenho mais interesse"],["Não tenho mais interesse","Obrigada"],
  ["Não tenho mais interesse, obrigada."],["Desisti, obrigada"]])
  test("final1712 · encerra o interesse sem forçar uma oferta · "+parts.join(" / "),async t=>{
    const r=await fragmentedOpening(t,facial,"Valor",...parts);
    assert.deepEqual(r.patientMessages,[]);
    assert.deepEqual(r.appointmentChanges,[]);
  });

for (const [ad,fee,name] of [[facial,/26 mil.*42 mil/,"facial"],[cervical,/18 mil.*26 mil/,"cervical"]]) {
  for (const parts of [
    ["Valor","Prefiro não receber links","Tem antes e depois?"],
    ["Não quero links","Quanto custa?","Tem antes e depois?"],
    ["Tem antes e depois?","Prefiro não receber links","Valor"],
  ]) test("final1712 · preserva preço e privacidade sem URL · "+name+" "+parts.join(" / "),async t=>{
    const r=await fragmentedOpening(t,ad,...parts);
    assert.equal(r.patientMessages.length,1);
    const [text]=r.patientMessages;
    assert.match(text,fee);
    assert.match(text,/privacidade/);
    assert.match(text,/consulta/);
    assert.doesNotMatch(text,/https?:|www\.|\.com\.br/);
    assert.deepEqual(r.appointmentChanges,[]);
  });
}

for (const offer of ["Se precisar posso enviar uma foto","Caso precise de foto eu envio","Se precisar de foto posso disponibilizar"])
  test("final1712 · galeria e preço cervical com foto opcional · "+offer,async t=>{
    const r=await fragmentedOpening(t,cervical,"Valor","Tem antes e depois?",offer);
    assert.equal(r.patientMessages.length,1);
    const [text]=r.patientMessages;
    assert.match(text,/18 mil.*26 mil/);
    assert.match(text,/valor global.*hospital.*anestesia.*materiais/is);
    assert.match(text,/Obrigada pela confiança! Se você se sentir à vontade, pode enviar a foto por aqui/i);
    assert.match(text,/privacidade/);
    assert.match(text,/\/lifting-cervical\/#resultados/);
    assert.equal(text.match(/https:\/\//g)?.length,1);
    assert.deepEqual(r.alerts,[]);
    assert.deepEqual(r.appointmentChanges,[]);
  });

for(const parts of [["Sem interesse","Obrigada"],["Quanto custa? Não tenho mais interesse, obrigada."]])
  test("final1712 · desistência no fim da pergunta · "+parts.join(" / "),async t=>{
    const r=await fragmentedOpening(t,facial,...parts);
    assert.deepEqual(r.patientMessages,[]);
    assert.deepEqual(r.appointmentChanges,[]);
  });

for(const [ad,detail] of [[facial,"Não quero nada invasivo"],[cervical,"Prefiro algo não invasivo"]])
  test("final1712 · não presume cirurgia pelo anúncio · "+detail,async t=>{
    const r=await fragmentedOpening(t,ad,"Valor",detail);
    assert.deepEqual(r.patientMessages,[]);
    assert.equal(r.alerts.length,1);
    assert.equal(r.previews.at(-1).reason,"surgical_price_review");
    assert.deepEqual(r.appointmentChanges,[]);
  });

for (const [withLink,parts] of [[true,["Se precisar posso enviar uma foto","Tem antes e depois?"]],
    [false,["Não quero links","Tem antes e depois?","Se precisar posso enviar uma foto"]]])
  test("final1712 · respeita a preferência ao combinar três pedidos · "+parts.join(" / "),async t=>{
    const r=await fragmentedOpening(t,cervical,"Valor",...parts);
    assert.equal(r.patientMessages.length,1);
    const [text]=r.patientMessages;
    assert.match(text,/18 mil.*26 mil/);
    assert.match(text,/privacidade/);
    assert.match(text,/Obrigada pela confiança! Se você se sentir à vontade, pode enviar a foto por aqui/i);
    assert.equal(/https?:|www\.|\.com\.br/.test(text),withLink);
    assert.deepEqual(r.alerts,[]);
  });

test("final1712 · desistência comercial preserva a revisão de situações sensíveis",()=>{
  for (const [message,reason] of [["Tenho 16 anos, quanto é o lifting facial?","pediatric_review"],
      ["Pela foto tenho indicação de cirurgia?","individual_assessment"],["Estou com falta de ar.","possible_urgent_symptoms"]]){
    const plan=planAutomation({messageType:"text",text:message+" Desisti."});
    assert.equal(plan.reason,reason,message);
    assert.equal(plan.automaticAllowed,false);
  }
});

import { buildFullConversationContext as fullJourney } from "./conversation-history.mjs";
import { requestedWindow as bookingWindow } from "./appointment-suggestions.mjs";

for (const length of [80,81,150]) test("jornada local · histórico e mudança de assunto em "+length+" turnos",async t=>{
  const turns=Array.from({length},(_,i)=>({
    role:i%2?"assistant":"user", source:i%2?"human":"patient", text:"Interação "+i,
    at:new Date(Date.parse("2026-10-04T15:55:00Z")-(length-i)*60000).toISOString(),eventId:"local-"+i,
  }));
  turns[0].text="Queria saber sobre mastopexia.";
  turns[40].text="Meu nome é Ana, não Bia.";
  const result=fullJourney({status:"completed",historyMode:"full",turns,
    coverage:{availableTurns:length,omittedTurns:0}}, turns.slice(-8));
  assert.equal(result.turns.length,length);
  assert.equal(result.turns[40].text,turns[40].text);
  const v=await fromAd(t,"Na verdade prefiro abdominoplastia. Quanto custa a consulta?",{
    history:result.turns,previousText:"Queria avaliar a mastopexia.",
  });
  assert.equal(v.patientMessages.length,1);
  assert.match(v.patientMessages[0],/500/);
  assert.doesNotMatch(v.patientMessages[0],/mastopexia|Bia/i);
});

for (const [slug,subject] of [["home",""],["mama","cirurgia de mama"],["contorno-corporal","cirurgia de contorno corporal"],
    ["mastopexia","mastopexia"],["protese-de-mama","prótese de mama"],["abdominoplastia","abdominoplastia"]]) {
  test("jornada local · anúncio, horário e referência de "+slug, async t=>{
    const page=slug==="home"?"/":"/"+slug+"/";
    const token="J1_abcdefghijklmnopqrstuv";
    const body="Olá! Gostaria de saber quais horários estão disponíveis para uma consulta com a Dra. Amanda"+
      (subject?" sobre "+subject:"")+".\n\nRef. teste_local-"+slug+"\nJID: "+token+".";
    const v=await fromAd(t,body,{resolveJourney:async key=>key===token?{
      version:1,first_touch:{channel:"google_ads",campaign_code:"G26TEST",page_path:page},
      cta:{location:"hero",page_path:page},
    }:null});
    const lead=v.leads[0].lead;
    assert.equal(lead.attribution?.landingPage,page);
    assert.equal(lead.attribution?.platform,"Google");
    assert.equal(lead.attribution?.campaignCode,"G26TEST");
    assert.equal(lead.attribution?.ctaPage,page);
    assert.ok(lead.text.includes(subject));
    assert.equal(v.patientMessages.length,1);
    assert.match(v.patientMessages[0],/dias.*período/i);
    assert.doesNotMatch(v.patientMessages[0],/JID|teste_local|confirmad|reservad/i);
  });
}

for(const [procedure,day] of [["mastopexia","segunda de manhã"],["prótese de mama","quarta à tarde"],["abdominoplastia","quinta à tarde"]]){
  test("jornada local · preferência na primeira pergunta de "+procedure,async t=>{
    const body="Quero marcar uma avaliação para "+procedure+". Posso ir "+day+"?";
    const v=await fromAd(t,body);
    assert.equal(v.alerts.length,1);
    assert.equal(v.patientMessages.length,1);
    assert.ok(v.patientMessages[0].includes(day));
    assert.doesNotMatch(v.patientMessages[0],/confirmad|reservad|quais dias/i);
    assert.deepEqual(v.appointmentChanges,[]);
  });
}

test("jornada local · recusas, alternativas e outros atendimentos não são preferência simples",()=>{
  for (const text of ["Não quero marcar uma avaliação para mastopexia. Posso ir segunda de manhã?",
    "Quero marcar uma avaliação para mastopexia. Posso ir segunda de manhã ou quinta à tarde?",
    "Quero marcar uma avaliação para mastopexia. Posso ir segunda de manhã? Não me responda.",
    "Quero marcar um retorno para mastopexia. Posso ir segunda de manhã?",
    "Quero marcar uma avaliação para mastopexia. Posso ir segunda de manhã? Estou com febre."])
    assert.equal(bookingWindow(text),null);
});

test("jornada local · sem confirmação de alerta não afirmar que a equipe recebeu",async t=>{
  const v=await fromAd(t,"Quero marcar uma avaliação para mastopexia. Posso ir segunda de manhã?",{failAlert:true,expectedStatus:503});
  assert.doesNotMatch(v.patientMessages.join(" "),/pedi à equipe|avisei|confirmad|reservad/i);
  assert.deepEqual(v.appointmentChanges,[]);
});

test("jornada local · preferência não toma o lugar da equipe em atendimento",async t=>{
  const v=await fromAd(t,"Quero marcar uma avaliação para mastopexia. Posso ir segunda de manhã?",{delivery:{humanTakeoverToday:true}});
  assert.equal(v.patientMessages.length,0);
  assert.deepEqual(v.appointmentChanges,[]);
});

test("jornada local · indisponibilidade de IA não confirma agendamento",async t=>{
  const v=await fromAd(t,"Queria falar sobre a avaliação da mastopexia. Quanto custa a consulta?",{modelUnavailable:true});
  assert.ok(v.models.length>0);
  assert.equal(v.leads.length,1);
  assert.ok(v.patientMessages.length<=1);
  assert.doesNotMatch(v.patientMessages.join(" "),/consulta (confirmada|marcada)|reservad/i);
  assert.deepEqual(v.appointmentChanges,[]);
});

import { guideQuestionIntent } from "./marketing-prefill.mjs";

const guideEntryCases = [
  ["Olá! Gostaria de saber como funciona o orçamento de uma cirurgia com a Dra. Amanda.\n\nRef. guia-home","honorários"],
  ["Olá! Gostaria de tirar uma dúvida com a equipe sobre a avaliação facial com a Dra. Amanda.\n\nRef. guia-avaliacao-facial","avaliação facial"],
  ["Olá! Gostaria de entender como funciona a avaliação facial com a Dra. Amanda.\n\nRef. guia-avaliacao-facial","rosto"],
  ["Olá! Gostaria de entender o que está incluído no orçamento de uma cirurgia de mama com a Dra. Amanda.\n\nRef. guia-mama","honorários"],
  ["Olá! Tenho interesse em otoplastia em adultos com a Dra. Amanda e gostaria de entender melhor como funciona a avaliação.\n\nRef. guia-OT01","orelhas"],
  ["Olá! Gostaria de entender o que está incluído no orçamento de uma cirurgia de contorno corporal com a Dra. Amanda.\n\nRef. guia-contorno-corporal","honorários"],
  ["Olá! Tenho interesse em cervicoplastia (lifting cervical) com a Dra. Amanda e gostaria de entender melhor como funciona a avaliação.\n\nRef. guia-lifting-cervical-preco","pescoço"],
  ["Olá! Estou pensando em fazer lifting facial e quero conversar sobre a volta ao trabalho na consulta com a Dra. Amanda.\n\nRef. guia-lifting-facial","rotina"],
  ["Olá! Gostaria de saber quais horários estão disponíveis para uma primeira consulta com a Dra. Amanda.\n\nRef. guia-consulta","período"],
  ["Olá! Gostaria de saber como funciona a primeira consulta com a Dra. Amanda.\n\nRef. guia-consulta","exames"],
  ["Olá! Tenho uma dúvida sobre a diferença entre lipo de papada e lifting cervical. Como isso é avaliado?\n\nRef. guia-conteudos","gordura localizada"],
  ["Olá! Quem me acompanha depois de uma cirurgia com a Dra. Amanda?\n\nRef. guia-conteudos","retornos"],
  ["Olá! Estou pensando em fazer blefaroplastia e quero conversar sobre a volta ao trabalho na consulta com a Dra. Amanda.\n\nRef. guia-blefaroplastia","rotina"],
  ["Olá! Estou pensando em fazer cervicoplastia (lifting cervical) e quero conversar sobre a volta ao trabalho na consulta com a Dra. Amanda.\n\nRef. guia-lifting-cervical","rotina"],
];
for (const [opening, expected] of guideEntryCases) {
  test("guia integrado · " + opening.split("\n")[0], async t => {
    const v = await fromAd(t, opening + "\nJID: J1_abcdefghijklmnopqrstuv.", {
      resolveJourney:async () => ({version:1, first_touch:{channel:"google_ads",campaign_code:"G26TEST"},
        cta:{location:"hero",template_id:"procedure_evaluation_v1"}}),
    });
    assert.equal(v.patientMessages.length,1);
    assert.ok(v.patientMessages[0].includes(expected),v.patientMessages[0]);
    assert.doesNotMatch(v.patientMessages[0],/JID|guia-|R\$|reservad|confirmad/i);
    assert.equal(v.alerts.length,0);
    assert.equal(v.leads[0].lead.attribution.campaignCode,"G26TEST");
    assert.deepEqual(v.appointmentChanges,[]);
  });
}

test("guia integrado · texto extra exige nova avaliação, inclusive antes da referência",()=>{
  for (const [opening] of guideEntryCases) {
    for (const extra of ["Já operei ontem.", "Não quero mensagens.", "É para meu filho.", "Quanto custa?"]) {
      assert.equal(guideQuestionIntent(opening+" "+extra),undefined);
      assert.equal(guideQuestionIntent(opening.replace("\n", " "+extra+"\n")),undefined);
    }
  }
});

const agendaOpening = "Olá! Gostaria de saber quais horários estão disponíveis para uma consulta com a Dra. Amanda sobre mastopexia.";
const agendaSuffix = "\n\nRef. teste_local-mastopexia\nJID: J1_abcdefghijklmnopqrstuv.";
const agendaExact = "Queria marcar uma avaliação para mastopexia, posso ir segunda às 10h30?";
const agendaJourney = async () => ({
  version:1, first_touch:{channel:"google_ads",campaign_code:"G26TEST",page_path:"/mastopexia/"},
  cta:{location:"hero",page_path:"/mastopexia/"},
});
for (const [body, when] of [
  [agendaExact, "segunda às 10h30"],
  [agendaExact + agendaSuffix, "segunda às 10h30"],
  [agendaOpening + " " + agendaExact + agendaSuffix, "segunda às 10h30"],
  [agendaOpening + " Segunda ou quinta, depois das 15h." + agendaSuffix, "segunda ou quinta depois das 15h"],
  ["Queria agendar uma consulta para abdominoplastia na segunda de manhã.", "segunda de manhã"],
  ["Quero marcar uma avaliação para prótese de mama. Posso ir segunda de manhã ou quinta à tarde?", "segunda de manhã ou quinta à tarde"],
  ["Quero marcar uma consulta para mastopexia na sexta às 20h.", "sexta às 20h"],
]) test("agenda livre · " + body.split("\n")[0] + (body.includes("Ref.") ? " com referência" : ""), async t => {
  let reads = 0;
  const v = await fromAd(t, body, {resolveJourney:agendaJourney, slots:()=>{ reads++; return []; }});
  assert.equal(v.result.automaticWorkFinished, true);
  assert.equal(v.alerts.length, 1);
  assert.equal(v.commitments.length, 1);
  assert.ok(JSON.stringify(v.commitments[0]).includes(when));
  assert.ok(JSON.stringify(v.alerts[0]).includes(when));
  assert.equal(v.patientMessages.length, 1);
  assert.ok(v.patientMessages[0].includes(when), v.patientMessages[0]);
  assert.doesNotMatch(v.patientMessages[0], /reservad|confirmad|marcad|quais dias|Ref\.|teste_local|JID/i);
  if (body.includes("Ref.")) assert.equal(v.leads[0].lead.attribution.campaignCode,"G26TEST");
  assert.equal(reads, 0);
  assert.deepEqual(v.appointmentChanges, []);
});

for (const [label,options] of [
  ["alerta recusado", {failAlert:true}],
  ["registro sem recibo", {commitmentReceipt:{ok:true}}],
  ["falha no registro", {commitmentReceipt:{ok:false}}],
]) test("agenda livre · manter pendente diante de " + label, async t=>{
  const v = await fromAd(t, agendaExact, {...options, expectedStatus:503});
  assert.equal(v.result.error,"scheduling_review_unconfirmed");
  assert.equal(v.result.automaticWorkFinished, false);
  assert.equal(v.patientMessages.length, 0);
  assert.deepEqual(v.appointmentChanges, []);
});

for (const [label,delivery] of [
  ["atendimento humano", {humanTakeoverToday:true}],
  ["mensagem já respondida", {duplicate:true,duplicateReason:"message_id"}],
  ["recusa de robô", {patientRelationship:{found:true, neverBotReply:true, contactPreferenceChecked:true}}],
]) test("agenda livre · não responder durante " + label, async t=>{
  const v = await fromAd(t, agendaExact, {delivery});
  assert.equal(v.patientMessages.length, 0);
  assert.deepEqual(v.appointmentChanges, []);
});

test("agenda livre · um pedido com janela não interpretada chega à equipe sem propor vaga", async t=>{
  const v = await fromAd(t, "Queria marcar uma avaliação para mastopexia. Posso ir segunda depois do almoço?");
  assert.equal(v.alerts.length, 1);
  assert.equal(v.commitments.length, 1);
  assert.doesNotMatch(v.patientMessages.join(" "), /reservad|confirmad|\d+h/i);
  assert.deepEqual(v.appointmentChanges, []);
});

test("agenda livre · falha de agenda não gera oferta sem disponibilidade verificada", async t=>{
  let reads = 0;
  const v = await fromAd(t, "Quero marcar segunda de manhã.", {
    slots:()=>{ reads++; throw new Error("agenda simulada indisponível"); },
  });
  assert.ok(reads > 0);
  assert.equal(v.alerts.length, 1);
  assert.equal(v.commitments.length, 1);
  assert.doesNotMatch(v.patientMessages.join(" "), /reservad|confirmad|\d+h|disponível/i);
  assert.deepEqual(v.appointmentChanges, []);
});

test("agenda livre · expressão imprecisa e falha de alerta não encerram o pedido", async t=>{
  const v = await fromAd(t, "Queria marcar uma avaliação para mastopexia. Posso ir segunda depois do almoço?", {failAlert:true,expectedStatus:503});
  assert.equal(v.result.automaticWorkFinished, false);
  assert.equal(v.patientMessages.length, 0);
  assert.equal(v.commitments.length, 1);
});

test("agenda livre · modelo indisponível não apaga a preferência nem confirma vaga", async t=>{
  const v = await fromAd(t, agendaExact, {modelUnavailable:true});
  assert.equal(v.alerts.length, 1);
  assert.equal(v.commitments.length, 1);
  assert.doesNotMatch(v.patientMessages.join(" "), /reservad|confirmad/i);
  assert.deepEqual(v.appointmentChanges, []);
});

for (const [label,receipt] of [
  ["alerta já aceito", {status:"completed"}],
  ["entrega incerta", {status:"unconfirmed"}],
]) test("agenda livre · recuperação do mesmo compromisso com " + label, async t=>{
  let checks = 0;
  const v = await fromAd(t, agendaExact, {
    priorReceipt:"missing",
    retryAlert:async input=>{ checks++; assert.equal(input.eventId,"synthetic-welcome"); return receipt; },
    delivery:{duplicate:true,duplicateReason:"event_id", opportunityId:"opp-1", pendingCommitments:[
      {eventId:"synthetic-welcome",requestId:"synthetic-welcome", status:"pending",kind:"scheduling",
        professional:"amanda", opportunityId:"opp-1",owner:"Amanda/equipe"},
    ]},
  });
  assert.equal(checks, 1);
  assert.equal(v.result.automaticWorkFinished, receipt.status === "completed");
  assert.equal(v.commitments.length, 0);
  assert.equal(v.alerts.length, 0);
  assert.equal(v.patientMessages.length, 0);
  assert.deepEqual(v.appointmentChanges, []);
});

for (const [label,opportunityId] of [["mesma oportunidade","opp-1"],["outra oportunidade","opp-2"]]) {
  test("agenda livre · repetir somente alerta recusado da " + label, async t=>{
    let attempts = 0;
    const v = await fromAd(t, agendaExact, {
      priorReceipt:"missing",
      retryAlert:async (input, notify)=>{ attempts++; return notify(); },
      delivery:{duplicate:true,duplicateReason:"event_id", opportunityId:"opp-1", pendingCommitments:[
        {eventId:"synthetic-welcome",requestId:"synthetic-welcome", status:"pending",kind:"scheduling",
          professional:"amanda", opportunityId, owner:"Amanda/equipe"},
      ]},
    });
    assert.equal(attempts, opportunityId === "opp-1" ? 1 : 0);
    assert.equal(v.alerts.length, attempts);
    assert.equal(v.commitments.length, 0);
    assert.equal(v.patientMessages.length, 0);
    assert.deepEqual(v.appointmentChanges, []);
  });
}

test("agenda livre · recusa depois da preferência interrompe a abordagem", async t=>{
  const v = await fromAd(t, agendaExact + " Não me mandem mais mensagens.");
  assert.equal(v.patientMessages.length, 0);
  assert.ok(!v.commitments.some(item=>item.commitment.kind === "scheduling"));
  assert.deepEqual(v.appointmentChanges, []);
});

const visitWithFee = "Queria agendar uma consulta para mastopexia na segunda às 10h. Quanto custa a consulta?";
for (const [label,options] of [
  ["sucesso",{}], ["alerta recusado",{failAlert:true,expectedStatus:503}],
  ["registro incerto",{commitmentReceipt:{ok:true},expectedStatus:503}],
]) test("agenda e valor · " + label, async t=>{
  const v = await fromAd(t,visitWithFee,options);
  assert.equal(v.commitments.length,1);
  assert.equal(v.commitments[0].commitment.kind,"scheduling");
  assert.match(v.commitments[0].commitment.summary,/segunda às 10h.*valor da consulta/);
  assert.equal(v.alerts.length,options.failAlert ? 0 : 1);
  assert.equal(v.result.automaticWorkFinished,label === "sucesso");
  assert.equal(v.patientMessages.length,label === "sucesso" ? 1 : 0);
  if (v.patientMessages.length) {
    assert.match(v.patientMessages[0],/segunda às 10h/);
    assert.match(v.patientMessages[0],/valor da consulta|R\$\s*500/);
    assert.doesNotMatch(v.patientMessages[0],/reservad|confirmad|marcad/i);
  }
  assert.deepEqual(v.appointmentChanges,[]);
});

for (const text of [
  "Antes de marcar uma consulta para mastopexia na segunda às 10h. Quanto custa a consulta?",
  "Não quero agendar uma consulta para mastopexia na segunda às 10h. Quanto custa a consulta?",
  "Segunda às 10h. Quanto custa a consulta?",
]) test("agenda e valor · sem autorização explícita · " + text,async t=>{
  const v = await fromAd(t,text);
  assert.ok(!v.commitments.some(item=>item.commitment.kind === "scheduling"));
  assert.deepEqual(v.appointmentChanges,[]);
});

const feeHistory = [
  {role:"patient",source:"paciente",text:"Quanto custa a consulta para mastopexia?",at:"2026-10-04T16:01:00Z",eventId:"in1"},
  {role:"assistant",source:"bruna",text:"A consulta presencial com a Dra. Amanda custa R$ 500.",at:"2026-10-04T16:02:00Z",eventId:"out1"},
];
for(const [text,expected] of [
  ["Quero marcar segunda de manhã.","segunda de manhã"],
  ["Tem horário na quinta à tarde?","quinta à tarde"],
  ["Queria agendar uma consulta para mastopexia na segunda às 10h.","segunda às 10h"],
  ["Quanto custa a consulta e quais os horários disponíveis?","valor da consulta"],
]) test("continuidade local · "+text,async t=>{
  const v=await fromAd(t,text,{history:text.startsWith("Quanto")?[]:feeHistory});
  assert.equal(v.result.automaticWorkFinished,true);
  assert.equal(v.patientMessages.length,1);
  assert.ok(v.patientMessages[0].includes(expected),v.patientMessages[0]);
  if(!text.startsWith("Quanto")) assert.doesNotMatch(v.patientMessages[0],/^Olá|R\$ 500/);
  else assert.match(v.commitments[0].commitment.summary,/horários disponíveis.*valor da consulta/);
  assert.doesNotMatch(v.patientMessages[0],/confirmad|reservad|quais dias/);
  assert.equal(v.alerts.length,1);
  assert.equal(v.commitments.length,1);
  assert.equal(v.commitments[0].commitment.kind,"scheduling");
  assert.deepEqual(v.appointmentChanges,[]);
});

test("continuidade local · falha de alerta após preço não conclui nem promete retorno",async t=>{
  const v=await fromAd(t,"Quero marcar segunda de manhã.",{history:feeHistory,failAlert:true,expectedStatus:503});
  assert.equal(v.result.automaticWorkFinished,false);
  assert.deepEqual(v.patientMessages,[]);
  assert.deepEqual(v.appointmentChanges,[]);
});

import {firstVisitPreferenceAnswer as afterVisitFee} from "./appointment-suggestions.mjs";
test("continuidade local · só vincula pedido explícito ao valor presencial recente",()=>{
  const read=(body,h=feeHistory)=>afterVisitFee(body,h,"2026-10-04T16:05:00Z",feeHistory[1].text);
  const booking="Quero marcar segunda de manhã.";
  assert.ok(read(booking).reviewOnly);
  for(const body of ["Segunda de manhã.","Não quero agendar.","Quero marcar segunda de manhã. Não me enviem mensagens.","Quero marcar um retorno."])assert.equal(read(body),null);
  for(const patch of [{source:"human"},{messageType:"audio"},{at:"2026-10-01T14:00:00Z"},{text:"Vou ver com a equipe."}])
    assert.equal(read(booking,[feeHistory[0],{...feeHistory[1],...patch}]),null);
  for(const text of ["Quanto custa a consulta online?","Quanto custa a consulta para minha filha?","Quanto custa o retorno?"])
    assert.equal(read(booking,[{...feeHistory[0],text},feeHistory[1]]),null);
});

for(const body of ["O que está incluído nesse valor?","Esse valor é descontado da cirurgia?"]){
  test("continuidade local · esclarecer a consulta sem cotar cirurgia · "+body,async t=>{
    const history=body.startsWith("Esse") ? [feeHistory[0],{...feeHistory[1],
      text:feeHistory[1].text+"\n\nSe quiser, posso verificar opções de horário."}] : feeHistory;
    const v=await fromAd(t,body,{history});
    assert.equal(v.alerts.length,1);
    assert.equal(v.commitments.length,1);
    assert.match(v.commitments[0].commitment.summary,/valor da consulta/);
    assert.doesNotMatch(JSON.stringify(v.alerts),/PREÇO CIRÚRGICO|faixa atual/);
    assert.deepEqual(v.patientMessages,[]);
    assert.deepEqual(v.appointmentChanges,[]);
  });
}
