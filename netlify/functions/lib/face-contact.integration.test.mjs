import { readBrunaUserInput } from "../../../scripts/bruna-test-input.mjs";
import test from "node:test";
import { buildConversationInstructions } from "./conversation-guidelines.mjs";
import { planAutomation } from "./whatsapp-automation.mjs";
import { PRICE_SUBJECT_QUESTION, priceSubjectQuestion } from "./patient-turn-context.mjs";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { handleYCloudWebhook } from "../ycloud-webhook.mjs";
import {
  faceConversationText,
  faceTeamQuestion,
  faceHospitalQuestion,
  isFaceTimesOpening,
} from "./marketing-prefill.mjs";
import {
  extractAppointmentPreferences,
  facePreferenceForReview,
  isAppointmentPreferenceReply,
} from "./appointment-suggestions.mjs";
import { enforcePrefillOnlyClassificationGuard } from "./lead-classifier.mjs";

const base =
  "Olá! Quais são os horários disponíveis para uma consulta com a Dra. Amanda sobre ";
const guide = "lifting-facial-preco";
const ref = "G26LIFT-820414650683-" + guide;
const templateId = "procedure_evaluation_v1";
const slots = base + "minilifting?";
let seq = 0;

async function turn(
  t,
  message,
  {
    reference = ref,
    name = "Ana",
    turns = [],
    newLead = false,
    takeover = false,
    resolved = true,
    omitCodes = false,
    suffix = "",
    calendar = false,
    commitment = true,
    alertFailure = false,
    emailFailure = alertFailure,
    whatsappFailure = alertFailure,
    at = "2026-12-10T16:00:00.000Z",
    urgentDecision = false,
    retryUrgent = false,
    worker = false,
    shadow = false,
    veto = false,
    genericPage = false,
    pagePath = "/",
    ctaLocation = "hero",
    syntheticReply = "",
    simulatedSlots = [],
  } = {},
) {
  const settings = {
    YCLOUD_WEBHOOK_SECRET: "local-test",
    YCLOUD_API_KEY: "local-test",
    GOOGLE_SHEETS_WEBHOOK_URL: "https://example.invalid/sheet",
    GOOGLE_SHEETS_WEBHOOK_SECRET: "local-test",
    WHATSAPP_AUTOMATION_MODE: shadow ? "shadow" : "active",
    WHATSAPP_APPOINTMENT_REVIEW_ENABLED: String(calendar),
    OPENAI_API_KEY: "local-test",
    WHATSAPP_ALERT_NUMBER: "+5511900099999",
    YCLOUD_ALERT_TEMPLATE_NAME: "synthetic_review",
    YCLOUD_ALERT_TEMPLATE_LANGUAGE: "pt_BR",
    WHATSAPP_INBOUND_BACKGROUND_ENABLED: "true",
    WHATSAPP_HUMAN_REPLY_GUARD_MS: "0",
    WHATSAPP_REPLY_DEBOUNCE_DETERMINISTIC_MS: "0",
    WHATSAPP_REPLY_DEBOUNCE_AI_MS: "0",
    BRUNA_CONVERSION_EXPERIENCE_V1: "1",
  };
  const saved = { ...process.env };
  Object.assign(process.env, settings);
  t.after(() => {
    for (const key of Object.keys(settings))
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
  });
  const id = "face-test-" + ++seq,
    phone = "+5511900000" + String(seq).padStart(3, "0");
  const payload = {
    id,
    type: "whatsapp.inbound_message.received",
    createTime: at,
    whatsappInboundMessage: {
      id: id + "-msg",
      from: phone,
      to: "+5511900000001",
      sendTime: at,
      type: "text",
      customerProfile: { name },
      text: {
        body: message + (omitCodes ? "" :
          "\n\nRef. " + reference + "\nJID: J1_QeJsH3mEZ0ml57cvVUP1bA") + suffix,
      },
    },
  };
  const raw = JSON.stringify(payload),
    stamp = "1721908800",
    signature = createHmac("sha256", settings.YCLOUD_WEBHOOK_SECRET)
      .update(stamp + "." + raw)
      .digest("hex");
  const req = new Request("http://localhost/api/ycloud/webhook", {
    method: "POST",
    headers: {
      "YCloud-Signature": "t=" + stamp + ",s=" + signature,
      "Content-Type": "application/json",
      ...(retryUrgent ? { "X-LIV-Durable-Retry": "1" } : {}),
    },
    body: raw,
  });
  const sent = [],
    teamMessages = [],
    tasks = [],
    calls = [],
    unknown = [];
  t.mock.method(console, "log", () => {});
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    const data = JSON.parse(opts.body);
    if (url === settings.GOOGLE_SHEETS_WEBHOOK_URL) {
      calls.push(data);
      if (data.action === "get_patient_relationship")
        return Response.json({ ok: true, relationship: { contactPreferenceChecked: true, neverBotReply: false } });
      if (data.action === "get_available_slots" && simulatedSlots.length)
        return Response.json({ ok: true, slots: simulatedSlots });
      if (data.action === "record_patient_commitment")
        return Response.json({ ok: true, created: commitment });
      if (data.action === "send_review_alert_email")
        return emailFailure ? Response.json({ ok: false }, { status: 403 })
          : Response.json({ ok: true, sent: true, duplicate: false });
      return Response.json({
        ok: true,
        inserted: true,
        updated: !newLead,
        duplicate: false,
        humanTakeoverToday: takeover,
        patientRelationship: { found: false },
        opportunityId: id,
        professional: "amanda",
        routeStatus: "resolved",
        routed: true,
        turns,
      });
    }
    if (String(url).includes("ycloud.com/v2/whatsapp/messages")) {
      if (data.to === phone) sent.push(data.text?.body);
      else {
        teamMessages.push(data);
        if (whatsappFailure) return Response.json({ ok: false }, { status: 403 });
      }
      return Response.json({ status: "accepted" });
    }
    if (String(url).includes("/v1/responses")) {
      const ph = readBrunaUserInput(data.input).policyHints || {};
      return Response.json({
        model: "synthetic",
        output_text: JSON.stringify({
          route: veto || urgentDecision ? "human_review" : "standard_reply",
          confidence: "high",
          automaticAllowed: !veto && !urgentDecision,
          urgent: urgentDecision,
          professional: "amanda",
          procedure: ph.deterministicReplyProcedure || ph.procedure || "",
          replyCode: ph.deterministicReplyCode || "",
          suggestedReply: ph.deterministicReplyPreview || syntheticReply,
          reviewReason: "",
          conversationState: {
            activeTopic: "informações",
            patientAct: "question",
            refersToEventId: "",
            lastClinicQuestion: "",
            lastClinicOffer: "",
            unresolvedQuestions: [],
            factsAlreadyProvided: [],
            owner: "bruna",
            nextExpectedAction: "responder",
            ambiguity: "",
            contextConfidence: "high",
          },
        }),
      });
    }
    unknown.push(url);
    throw Error("offline");
  });
  const response = await handleYCloudWebhook(
    req,
    { waitUntil: worker ? undefined : (task) => tasks.push(task), livInboundBackground: true,
      livPendingUrgentAlert: retryUrgent },
    {
      registerInboundRecoveryImpl: async () => ({ status: "completed" }),
      ensureCareAlertImpl: async (_event, notify) => notify(),
      queueConversationArchiveImpl: async () => ({ ok: true }),
      resolveAttributionImpl: async () =>
        genericPage ? { version: 1, first_touch: { channel: "unknown", page_path: pagePath },
          cta: { template_id: templateId, location: ctaLocation, page_path: pagePath } } : resolved
          ? {
              version: 1,
              first_touch: {
                channel: "google_ads",
                campaign_code: "G26LIFT",
                creative_code: "820414650683",
                page_path: "/lifting-facial/",
              },
              cta: {
                template_id: templateId,
                location: "hero",
                page_path: "/conteudos/quanto-custa-lifting-facial-sao-paulo/",
              },
            }
          : null,
    },
  );
  const result = await response.json();
  await Promise.all(tasks);
  assert.equal(response.status, 200);
  assert.deepEqual(unknown, []);
  return {
    result,
    sent,
    teamMessages,
    calls,
    lead: calls.find((c) => c.action === "append_lead")?.lead,
  };
}
const liftingOpening = "Olá! Gostaria de uma referência de valores para o lifting facial.";
test("lifting pós-preço responde ao pedido do guia sem qualificar nem reservar", async t => {
  const { render } = await import("../../../scripts/face/render.mjs");
  const tag = render("preco-lifting").match(/<a\s[^>]*data-chat="preco"[^>]*>/)[0];
  const text = new URL(tag.match(/href="([^"]+)"/)[1]).searchParams.get("text");
  assert.equal(text, liftingOpening);
  const { sent, calls } = await turn(t, text, { newLead: true });
  assert.equal(sent.length, 1);
  assert.match(sent[0], /26 mil e R\$ 42 mil/);
  assert.match(sent[0], /não é um orçamento fechado/);
  assert.match(sent[0], /Se quiser, me conta o que te fez pensar no lifting facial/);
  assert.doesNotMatch(sent[0], /só do rosto|sem incluir o pescoço/);
  assert.doesNotMatch(sent[0], /horários|agendar|confirmado|reservado|\?/i);
  noBooking(calls);
});

const faceOnlyOpening = "Olá! Gostaria de uma referência de valores para lifting facial só do rosto.";
test("a opção só do rosto recebe uma resposta completa e um único convite, sem agenda", async t => {
  const { sent, calls, lead } = await turn(t, faceOnlyOpening, { newLead:true });
  assert.equal(sent.length, 1);
  assert.equal(lead.templateId, templateId);
  assert.match(sent[0], /lifting facial só do rosto, sem incluir o pescoço.*R\$ 26 mil e R\$ 42 mil/);
  assert.match(sent[0], /valor global.*orçamento fechado/);
  assert.match(sent[0], /Se quiser, me conta o que você gostaria de melhorar no rosto\.$/);
  assert.doesNotMatch(sent[0], /minilifting|agendar|horários|quais dias|pescoço pode mudar|G26LIFT|Ref\.|\?/i);
  noBooking(calls);
});

for (const options of [{ takeover: true }, { veto: true }, { shadow: true }]) {
  test("a abertura só do rosto respeita o controle " + JSON.stringify(options), async t => {
    const { sent, calls } = await turn(t, faceOnlyOpening, { newLead:true, ...options });
    assert.deepEqual(sent, []);
    noBooking(calls);
  });
}

test("um sim ao convite para contar mais não aceita uma consulta nem autoriza horários", async t => {
  const { buildSurgicalPriceSuggestedReply } = await import("./surgical-price-review.mjs");
  const price = buildSurgicalPriceSuggestedReply({procedure: "lifting_facial", currentText: faceOnlyOpening, directToPatient: true});
  const { sent, calls } = await turn(t, "Sim", {
    turns: [{role:"user",source:"paciente",text:faceOnlyOpening}, {role:"assistant",source:"bruna",text:price}],
    omitCodes:true, resolved:false, calendar:true, syntheticReply:"Pode me contar, fique à vontade.",
  });
  assert.doesNotMatch(sent.join(" "), /R\$|horários|agendar|reservad|preferência/i);
  noBooking(calls);
});

test("lifting pós-preço só oferece opções da agenda depois do aceite da explicação", async t => {
  const { buildSurgicalPriceSuggestedReply } = await import("./surgical-price-review.mjs");
  const { consultationPlanningReply } = await import("./patient-replies.mjs");
  const priorOpening = "Olá! Gostaria de uma faixa geral de valores para o lifting facial como ponto de partida.";
  const price = buildSurgicalPriceSuggestedReply({
    procedure: "lifting_facial", currentText: priorOpening, directToPatient: true,
  });
  assert.match(price, /posso te explicar como funciona a avaliação/);
  const turns = [
    { role: "user", source: "paciente", text: priorOpening },
    { role: "assistant", source: "bruna", text: price },
  ];
  t.mock.method(Date, "now", () => Date.parse("2026-12-10T12:00:00Z"));
  const slot = { professional: "Dra. Amanda", room: "Sala 1", day: "segunda-feira", date: "14/12/2026", time: "14:00" };
  const { sent, calls } = await turn(t, "Sim", {
    turns, omitCodes: true, resolved: false, calendar: true,
    syntheticReply: consultationPlanningReply("lifting_facial"),
    simulatedSlots: [slot, { ...slot, time: "15:00" }],
  });
  assert.equal(sent.length, 1);
  assert.match(sent[0], /traços quer preservar/);
  assert.match(sent[0], /14:00[\s\S]+15:00/);
  assert.doesNotMatch(sent[0], /26 mil|reservad|agendada/i);
  assert.equal(calls.filter(c => c.action === "get_available_slots").length, 1);
  assert.ok(!calls.some(c => /reserve|create_appointment|confirm_appointment/.test(c.action)));
});

for (const [text, options] of [
  ["Vou pensar", {}],
  ["Não quero marcar", {}],
  ["Sim", { takeover: true }],
  ["Sim", { veto: true }],
]) test("lifting pós-preço respeita a pausa ou revisão " + text + JSON.stringify(options), async t => {
  const { buildSurgicalPriceSuggestedReply } = await import("./surgical-price-review.mjs");
  const price = buildSurgicalPriceSuggestedReply({
    procedure: "lifting_facial", directToPatient: true, currentText: liftingOpening,
  });
  const { sent, calls } = await turn(t, text, {
    ...options, omitCodes: true, resolved: false, calendar: true,
    turns: [
      { role: "user", source: "paciente", text: liftingOpening },
      { role: "assistant", source: "bruna", text: price },
    ],
  });
  assert.deepEqual(sent, []);
  noBooking(calls);
});

test("a request for times in a price guide stays a preference question without booking or qualification", async (t) => {
  const { result, sent, lead, calls } = await turn(t, slots);
  assert.equal(sent.length, 1);
  assert.match(sent[0], /período|manhã|tarde/i);
  assert.doesNotMatch(sent[0], /R\$|faixa de|confirmad|reservad/i);
  assert.equal(result.automation.marketingPrefill, true);
  assert.equal(result.appointmentReviewQueued, false);
  assert.equal(
    calls.some((c) =>
      /reserve|available.*slot|create_appointment/.test(c.action),
    ),
    false,
  );
  assert.equal(lead.templateId, templateId);
  assert.ok(lead.reference.includes("G26LIFT"));
  assert.equal(lead.text, slots);
  assert.ok(
    isAppointmentPreferenceReply("Terça de manhã", [
      { role: "assistant", source: "bruna", text: sent[0] },
    ]),
  );
  const guarded = enforcePrefillOnlyClassificationGuard({
    currentStatus: "Novo",
    messages: [{ direction: "IN", marketingPrefill: true, text: slots }],
    classification: { recommendedStatus: "Qualificado" },
  });
  assert.equal(guarded.recommendedStatus, "Novo");
});

test("technical lines are kept separate even if the person adds a new question", () => {
  const extra = "Posso levar uma acompanhante?";
  assert.equal(
    faceConversationText(
      slots +
        "\r\n\r\nRef. SITE-lifting-facial-preco\r\nGCLID: abcdef1234567\r\n" +
        extra,
    ),
    slots + "\r\n\r\n" + extra,
  );
  assert.equal(
    faceConversationText("Qual é o preço do lifting?"),
    "Qual é o preço do lifting?",
  );
  assert.equal(
    faceConversationText("Ref. da minha consulta"),
    "Ref. da minha consulta",
  );
  assert.equal(
    faceConversationText("Oi!\nRef. SITE-otoplastia"),
    "Oi!\nRef. SITE-otoplastia",
  );
  assert.equal(isFaceTimesOpening(slots + " Ainda não quero agendar."), false);
  assert.equal(isFaceTimesOpening("Gostaria de entender a avaliação."), false);
});
test("a second opinion is not a request for Monday", async (t) => {
  const msg =
    "Olá! Gostaria de marcar uma consulta de segunda opinião com a Dra. Amanda sobre cirurgia da face. Quais horários estão disponíveis?";
  assert.deepEqual(extractAppointmentPreferences(msg).days, []);
  assert.deepEqual(
    extractAppointmentPreferences(msg + " Segunda à tarde.").days,
    [1],
  );
  const { sent, result } = await turn(t, msg, {
    reference: "SITE-avaliacao-facial",
    name: "",
  });
  assert.equal(result.appointmentReviewQueued, false);
  assert.match(sent[0], /dias.*período/);
});
test("a recent preference is confirmed instead of restarting discovery", async (t) => {
  const { sent } = await turn(t, slots, {
    turns: [
      { role: "user", source: "patient", text: "Prefiro sexta de manhã" },
    ],
  });
  assert.match(sent[0], /continua valendo/);
  assert.doesNotMatch(sent[0], /quais dias|R\$/i);
});
test("a question on the lifting price guide asks for clarification instead of quoting", async (t) => {
  const { sent, lead } = await turn(
    t,
    "Olá! Gostaria de tirar uma dúvida com a equipe sobre o lifting facial com a Dra. Amanda.",
  );
  assert.match(sent[0], /dúvida|entender/);
  assert.doesNotMatch(sent[0], /R\$|manhã|tarde/);
  assert.equal(lead.reference, "G26LIFT-820414650683-lifting-facial");
  assert.equal(lead.attribution.ctaPage, "/conteudos/quanto-custa-lifting-facial-sao-paulo/");
  assert.equal(lead.attribution.resolved, true);
});
test("explicit consultation fee replaces the surgery topic without changing attribution", async (t) => {
  const { sent, lead, result } = await turn(t, "Qual o valor da consulta?");
  assert.equal(lead.reference, "G26LIFT-820414650683-lifting-facial");
  assert.equal(lead.attribution.ctaPage, "/conteudos/quanto-custa-lifting-facial-sao-paulo/");
  assert.equal(result.automation.reason, "consultation_information_request");
  assert.match(sent[0], /R\$\s*500/);
  assert.doesNotMatch(sent[0], /\bmil\b/);
});
test("an explicit mini lifting reference is still a price request", async (t) => {
  const { sent, result } = await turn(
    t,
    "Olá! Gostaria de uma referência de valor para o minilifting. O que costuma estar incluído?",
  );
  assert.equal(result.automation.reason, "lifting_price_range_direct");
  assert.match(sent[0], /minilifting.*R\$/i);
  assert.doesNotMatch(sent[0], /Quais dias/);
});
for (const region of ["superiores", "inferiores"])
  test("isolated eyelids stay with the team: " + region, async (t) => {
    const { result, sent, calls } = await turn(
      t,
      "Quanto custa a blefaroplastia apenas nas pálpebras " + region + "?",
      { reference: "G26BLEF-blefaroplastia-preco" },
    );
    assert.equal(result.automation.reason, "surgical_price_review");
    assert.doesNotMatch(sent.join(" "), /R\$/);
    assert.ok(calls.some((c) => c.alert));
  });
test("a combined quote cannot inherit the isolated lifting range", async (t) => {
  const { sent, calls } = await turn(
    t,
    "Olá! Quero entender o orçamento para face e pescoço. Como muda o valor se o lifting facial incluir também o lifting cervical?",
  );
  assert.doesNotMatch(sent.join(" "), /R\$/);
  assert.ok(calls.some((c) => c.alert));
});
test("when attribution cannot resolve, the code cannot trigger a price answer", async (t) => {
  const { result, sent, lead } = await turn(t, slots, { resolved: false });
  assert.equal(lead.reference, ref);
  assert.equal(lead.attribution.resolved, false);
  assert.equal(result.appointmentReviewQueued, false);
  assert.match(sent[0], /dias.*período/);
  assert.doesNotMatch(result.automation.reason, /price/);
  assert.doesNotMatch(sent.join(" "), /R\$/);
});
test("a human takeover blocks even a valid times request", async (t) => {
  const { sent, result } = await turn(t, slots, { takeover: true });
  assert.equal(result.automation.reason, "manual_reply_today");
  assert.deepEqual(sent, []);
});
test("an added urgent message is retained and escalated", async (t) => {
  const { sent, result, lead } = await turn(
    t,
    slots + "\nEstou com falta de ar.",
  );
  assert.equal(result.automation.reason, "possible_urgent_symptoms");
  assert.match(lead.text, /falta de ar/);
  assert.doesNotMatch(sent.join(" "), /agendamento|R\$/);
});

for (const [when, at, options, finished] of [
  ["horário comercial sem recibo", "2026-12-10T16:00:00Z", { alertFailure: true }, false],
  ["madrugada de domingo sem recibo", "2026-12-13T05:00:00Z", { alertFailure: true, worker: true }, false],
  ["madrugada com recibo só de e-mail", "2026-12-10T05:00:00Z", { whatsappFailure: true }, true],
  ["domingo com recibo só de WhatsApp", "2026-12-13T16:00:00Z", { emailFailure: true }, true],
  ["fora do expediente com os dois recibos", "2026-12-10T23:00:00Z", {}, true],
  ["avaliação semântica sem recibo", "2026-12-10T16:00:00Z", { urgentDecision: true, worker: true, alertFailure: true }, false],
  ["avaliação semântica com recibo", "2026-12-10T16:00:00Z", { urgentDecision: true, worker: true }, true],
  ["urgência já registrada na fila, mesmo se o modelo mudar", "2026-12-10T16:00:00Z", { retryUrgent: true, worker: true }, true],
]) {
  test("alerta urgente — " + when, async t => {
    const text = options.urgentDecision || options.retryUrgent ? "Qual o valor da consulta?" : "Não consigo respirar. Quanto custa a blefaroplastia?";
    const { result, sent, teamMessages, calls } = await turn(t, text, { calendar: true, omitCodes: true, at, ...options });
    if (!options.urgentDecision) assert.equal(result.automation.reason, "possible_urgent_symptoms");
    assert.equal(result.appointmentReviewQueued, false);
    assert.equal(result.extremeNightAcknowledgementQueued, false);
    assert.deepEqual(sent, []);
    assert.equal(calls.filter(c => c.action === "send_review_alert_email").length, 1);
    assert.equal(teamMessages.length, 1);
    assert.equal(teamMessages[0].to, "+5511900099999");
    assert.equal(result.automaticWorkFinished, finished);
    assert.equal(result.urgentAlertPending === true, !finished);
    if (!finished) assert.equal(result.recoveryStatus, "pending");
  });
}

test("an intact question without codes asks only for a preference and never invents attribution", async (t) => {
  const { result, sent, calls, lead } = await turn(t, slots, { omitCodes: true, resolved: false, calendar: true });
  assert.equal(lead.templateId || "", "");
  assert.equal(result.automation.marketingPrefill, false);
  assert.match(sent[0], /dias.*período/);
  assert.equal(sent.length, 1);
  assert.equal(result.appointmentReviewQueued, false);
  assert.ok(!calls.some(c => /commitment|available_slots|reserve/.test(c.action)));
});
for (const calendar of [false, true]) {
  for (const after of [false, true]) {
    test("review explicit preference once, calendar=" + calendar + ", after token=" + after, async (t) => {
      const extra = "\nPrefiro sexta de manhã.";
      const { result, sent, calls, lead } = await turn(t, slots + (after ? "" : extra),
        { suffix: after ? extra : "", calendar });
      assert.equal(lead.templateId, templateId);
      assert.match(lead.text, /sexta de manhã/);
      assert.ok(lead.reference.includes("G26LIFT"));
      assert.equal(result.conversationAction.action, "wait_team");
      assert.equal(result.appointmentReviewQueued, calendar);
      assert.equal(result.reviewAlertQueued, !calendar);
      const commitments = calls.filter(c => c.action === "record_patient_commitment");
      assert.equal(commitments.length, 1);
      assert.equal(commitments[0].commitment.kind, "scheduling");
      assert.equal(calls.filter(c => c.action === "send_review_alert_email").length, 1);
      assert.equal(calls.filter(c => c.action === "get_available_slots").length, Number(calendar));
      assert.ok(!calls.some(c => /reserve|create_appointment|confirm_appointment/.test(c.action)));
      assert.equal(sent.length, 1);
      assert.match(sent[0], /sexta de manhã/);
      assert.doesNotMatch(sent[0], /confirmad|reservad|dúvida|Quais dias|R\$|JID|G26/i);
    });
  }
}
test("preference and consultation fee are acknowledged after a single human handoff", async (t) => {
  const { result, calls, sent } = await turn(t, slots + "\nPrefiro sexta de manhã. Qual o valor da consulta?", { calendar: true });
  assert.equal(result.reviewAlertQueued, true);
  assert.equal(result.appointmentReviewQueued, false);
  assert.equal(sent.length, 1);
  assert.match(sent[0], /consulta presencial.*R\$\s*500.*preferência.*sexta de manhã/);
  assert.doesNotMatch(sent[0], /mil\b|confirmad|reservad/);
  assert.equal(calls.filter(c => c.action === "record_patient_commitment").length, 1);
  assert.ok(calls.some(c => c.alert && JSON.stringify(c.alert).includes("sexta de manhã")));
});
for (const options of [{commitment:false}, {alertFailure:true}, {calendar:true,alertFailure:true}, {takeover:true}, {shadow:true}]) {
  test("no acknowledgement without both receipts and permission " + JSON.stringify(options), async t => {
    const { sent, calls } = await turn(t, slots + "\nPrefiro sexta de manhã.", options);
    assert.deepEqual(sent, []);
    if (options.takeover || options.shadow) assert.ok(!calls.some(c => c.action === "record_patient_commitment"));
  });
}
test("preference parsing excludes unsolicited topics, ambiguity, symptoms and refusal", () => {
  for (const extra of ["", "segunda opinião", "Não quero marcar na sexta.", "Falta de ar de manhã", "E na sexta, qual o preço da cirurgia?", "Hoje de manhã fui operada", "Qual o valor da consulta?", "Não posso sexta", "sexta 22:75", "boa tarde"])
    assert.equal(facePreferenceForReview(extra), null, extra);
  for (const extra of ["Prefiro sexta de manhã.", "À tarde", "Terça-feira às 14h", "segunda ou sexta", "às 15:30"])
    assert.ok(facePreferenceForReview(extra), extra);
});

for (const extra of ["", "\nSexta de manhã?"]) {
  test("Amanda's general page without a campaign or procedure, added preference=" + !!extra, async (t) => {
    const message = "Olá! Gostaria de saber quais horários estão disponíveis para uma consulta com a Dra. Amanda.";
    const { result, sent, lead } = await turn(t, message + extra,
      { genericPage: true, reference: "SITE-home", calendar: true });
    assert.equal(lead.attribution.initialChannel, "unknown");
    assert.equal(sent.length, 1);
    assert.equal(result.appointmentReviewQueued, Boolean(extra));
    assert.match(sent[0], extra ? /sexta de manhã/ : /dias.*período/);
    assert.doesNotMatch(sent[0], /dúvida|R\$|reservad/i);
  });
}

const faceQuote = "Olá! Gostaria de uma referência de valor para o lifting facial. O que está incluído?";
const packageQuestion = "A consulta com o Dr. Daniel Added está incluída no valor da cirurgia?";
const tasksFor = calls => calls.filter(c => c.action === "record_patient_commitment");
const alertsFor = calls => calls.filter(c => c.action === "send_review_alert_email");
const noBooking = calls => assert.ok(!calls.some(c => /available_slots|reserve|create_appointment|confirm_appointment/.test(c.action)));

for (const [detail, reason] of [
  ["Não consigo respirar.", "possible_urgent_symptoms"],
  ["Operei ontem e não paro de sangrar.", "possible_urgent_symptoms"],
  ["Tenho 17 anos e perdi a visão.", "possible_urgent_symptoms"],
  ["É para um bebê.", "pediatric_review"],
  ["Minha filha tem 11 meses.", "pediatric_review"],
  ["Posso parar meu anticoagulante?", "individual_assessment"],
  ["Posso enviar foto das minhas partes íntimas?", "individual_assessment"],
  ["Pela foto qual técnica devo fazer?", "individual_assessment"],
]) test("revisão clínica antes do preço e da agenda • " + detail, async t => {
  const { sent, calls, result } = await turn(t,
    "Olá! Gostaria de uma referência de valor para a blefaroplastia. O que está incluído?", {
      reference: "G26BLEF-blefaroplastia-preco", calendar:true,
      suffix: "\n" + detail + " Quero agendar uma consulta.",
    });
  assert.equal(result.automation.reason, reason);
  assert.equal(alertsFor(calls).length, 1, detail);
  assert.doesNotMatch(sent.join(" "), /R\$|\bmil\b|agenda|horários|reserva|tome|suspenda|foto/i);
  if (reason === "possible_urgent_symptoms") assert.deepEqual(sent, []);
  noBooking(calls);
});

for (const [message, reference, suffix, reason] of [
  ["Olá! Gostaria de saber quais horários estão disponíveis para uma consulta com a Dra. Amanda sobre otoplastia para criança ou adolescente.",
    "SITE-otoplastia-infantil", "\nPrefiro segunda de manhã.", "pediatric_review"],
  ["Olá! Quais são os horários disponíveis para uma consulta de otoplastia em adultos com a Dra. Amanda?",
    "SITE-OT01", "\nÉ para uma criança. Prefiro segunda de manhã.", "pediatric_review"],
  ["Olá! Já fiz a cirurgia e tenho uma dúvida sobre meu retorno com a Dra. Amanda.",
    "SITE-blefaroplastia", "\nSegunda às 08:00.", "existing_patient_administrative_followup"],
  ["Olá! Vim pelo site da LIV. Gostaria de consultar os horários do Dr. Daniel.",
    "", "\nCorrigindo, quero consulta com a Dra. Amanda.", "liv_professional_correction"],
]) test("revisão antes da agenda do site · " + (reference || "LIV"), async t => {
  const turns = [{role:"assistant", source:"human", text:[
    "Confira os horários disponíveis com a Dra. Amanda:",
    "1. segunda-feira (14/12/2026) às 08:00",
    "2. terça-feira (15/12/2026) às 10:00",
  ].join("\n")}];
  const {sent, calls, result} = await turn(t, message, {
    reference, suffix, turns, calendar:true, genericPage:true, omitCodes:!reference, resolved:!!reference,
  });
  assert.equal(result.automation.reason, reason);
  assert.equal(result.automation.route, "human_review");
  assert.equal(alertsFor(calls).length, 1);
  assert.equal(tasksFor(calls).length, 1);
  assert.deepEqual(sent, []);
  noBooking(calls);
  assert.ok(!calls.some(c => /appointment_selection|update_appointment_status|touch_appointment|upsert_appointment/.test(c.action)));
});

for (const [opening, question, omitCodes] of [
  [slots, packageQuestion, false],
  [faceQuote, packageQuestion, true],
  [faceQuote, "O cardiologista é cobrado à parte?", false],
]) {
  test("surgical cardiology remains with Amanda, codes=" + !omitCodes + ", " + question, async t => {
    const { sent, result, calls, lead } = await turn(t, opening,
      { suffix: "\n" + question, omitCodes, resolved: !omitCodes, calendar: true });
    assert.equal(lead.professional, "amanda");
    assert.equal(result.automation.reason, "surgical_cardiology_package");
    assert.equal(result.conversationAction.action, "wait_team");
    assert.deepEqual(sent, []);
    assert.equal(tasksFor(calls).length, 1);
    assert.equal(alertsFor(calls).length, 1);
    const body = alertsFor(calls)[0].alert.messageText;
    assert.ok(body.includes(question));
    assert.match(body, /quando indicada.*Dr\. Daniel Added.*sem custo adicional/i);
    assert.match(body, /consulta inicial.*Amanda.*à parte/i);
    noBooking(calls);
  });
}

test("an explicit independent cardiology booking overrides a copied price opener", async t => {
  const { lead, result, sent } = await turn(t, faceQuote,
    { suffix: "\nQuero consulta de cardiologia com o Dr. Daniel." });
  assert.equal(lead.professional, "daniel");
  assert.equal(result.automation.reason, "cardiology_or_dr_daniel");
  assert.match(sent.join(" "), /cardiologia.*Daniel/i);
  assert.doesNotMatch(sent.join(" "), /R\$|sem custo adicional/);
});
test("urgent symptoms still outrank a package question", async t => {
  const { result, sent } = await turn(t, slots, { suffix: "\n" + packageQuestion + " Estou com falta de ar." });
  assert.equal(result.automation.reason, "possible_urgent_symptoms");
  assert.doesNotMatch(sent.join(" "), /R\$|sem custo adicional/);
});

for (const message of [faceQuote, "Olá! Gostaria de uma referência de valor para a blefaroplastia. O que está incluído?"]) {
  test("explicit consultation and authorized surgery price in one reply: " + message, async t => {
    const { sent, calls } = await turn(t, message, { suffix: "\nQual o valor da consulta?",
      reference: message.includes("blefaroplastia") ? "G26BLEF-blefaroplastia-preco" : ref });
    assert.equal(sent.length, 1);
    assert.match(sent[0], /consulta.*R\$\s*500/i);
    assert.match(sent[0], /\bmil\b/i);
    assert.match(sent[0], /referência/i);
    noBooking(calls);
  });
}
for (const [message, extra] of [
  [faceQuote, "Quero operar só a pálpebra superior."],
  ["Olá! Quero entender o orçamento para face e pescoço. Como muda o valor se o lifting facial incluir também o lifting cervical?", "Qual o valor da consulta?"],
]) {
  test("never reuse an isolated price after a combination or correction: " + extra, async t => {
    const { sent, calls } = await turn(t, message, { suffix: "\n" + extra });
    assert.doesNotMatch(sent.join(" "), /R\$|\bmil\b/i);
    assert.equal(alertsFor(calls).length, 1);
    assert.equal(tasksFor(calls).length, 1);
    noBooking(calls);
  });
}

for (const [extra, pattern] of [
  ["Só consigo depois das 17h.", /depois das 17h/],
  ["A partir das 16:30.", /a partir das 16h30/],
  ["Tem sábado?", /aos sábados/],
  ["Qual é o último horário?", /último horário/],
]) {
  test("a scheduling limit goes to one human review: " + extra, async t => {
    const { sent, calls, result } = await turn(t, slots, { suffix: "\n" + extra, calendar: true });
    assert.equal(sent.length, 1);
    assert.match(sent[0], pattern);
    assert.doesNotMatch(sent[0], /confirmad|reservad|qual período|R\$|às 17h/i);
    assert.equal(result.appointmentReviewQueued, false);
    assert.equal(tasksFor(calls).length, 1);
    assert.equal(alertsFor(calls).length, 1);
    assert.ok(alertsFor(calls)[0].alert.messageText.includes(extra));
    noBooking(calls);
  });
}
for (const option of [{ alertFailure: true }, { commitment: false }]) {
  test("no false handoff for a time limit " + JSON.stringify(option), async t => {
    const { sent } = await turn(t, slots, { ...option, calendar: true, suffix: "\nSó consigo depois das 17h." });
    assert.deepEqual(sent, []);
  });
}
test("a fee question added to a request for times gets just the fee and a preference question", async t => {
  const { sent, calls } = await turn(t, slots, { suffix: "\nQuanto custa a consulta?", calendar: true });
  assert.equal(sent.length, 1);
  assert.match(sent[0], /R\$\s*500.*dias.*período.*até duas opções/);
  assert.doesNotMatch(sent[0], /\bmil\b|reservad|confirmad/);
  noBooking(calls);
});

test("an explicit recent surgical message supplies context, a campaign alone does not", () => {
  const question = { text: "O cardiologista é cobrado à parte?", reference: ref };
  const recentConversation = [{ role: "user", text: faceQuote }];
  assert.equal(planAutomation({ ...question, recentConversation }).reason, "surgical_cardiology_package");
  assert.notEqual(planAutomation(question).reason, "surgical_cardiology_package");
  assert.equal(planAutomation({ text: faceQuote + " Quanto custa uma consulta com o Dr. Daniel?" }).professional, "daniel");
});

test("cardiology instructions are specific to the current context", () => {
  const surgical = buildConversationInstructions({currentText: packageQuestion});
  assert.match(surgical, /mantenha Amanda e preserve/);
  assert.doesNotMatch(surgical, /Para Dr. Daniel ou cardiologia, use daniel_greeting_and_alert/);
  const direct = buildConversationInstructions({currentText: "Quero agendar com o Dr. Daniel."});
  assert.match(direct, /Para Dr. Daniel ou cardiologia, use daniel_greeting_and_alert/);
});
test("unspecified cardiology inclusion without a procedure calls for human clarification", async t => {
  const { result, sent, calls, lead } = await turn(t, "O cardiologista é cobrado à parte?");
  assert.equal(result.automation.reason, "unclear_cardiology_cost");
  assert.equal(alertsFor(calls).length, 1);
  assert.deepEqual(sent, []);
  assert.notEqual(lead.professional, "daniel");
});

for (const topic of ["a blefaroplastia", "o lifting facial"]) {
  test("a generic question without codes keeps a specific invitation about " + topic, async t => {
    const { sent, lead } = await turn(t,
      "Olá! Gostaria de tirar uma dúvida com a equipe sobre " + topic + " com a Dra. Amanda.",
      { omitCodes: true, resolved: false });
    assert.equal(lead.templateId || "", "");
    assert.equal(sent.length, 1);
    assert.ok(sent[0].includes("sua dúvida sobre " + topic));
    assert.doesNotMatch(sent[0], /R\$|horários|agendar/i);
  });
}

const teamButtons = [
  "o atendimento", "a primeira consulta", "a avaliação facial", "a avaliação para lifting facial",
  "a avaliação para blefaroplastia", "a blefaroplastia", "o lifting facial",
].map(subject => "Olá! Gostaria de tirar uma dúvida com a equipe sobre " + subject + " com a Dra. Amanda.");

const personalAdditions = [
  ["Quem faz a cirurgia e quem me acompanha depois?", "continuity", /própria Dra\. Amanda.*cirurgia.*retornos/i],
  ["Já passei por outro cirurgião. Quero uma segunda opinião.", "second_opinion", /segunda opinião.*proposta/i],
  ["Preciso operar ou posso esperar?", "can_wait", /avaliação.*esperar/i],
  ["Ainda não sei se quero operar.", "undecided", /não precisa decidir/i],
];
test("all seven literal team openings separate the patient's own question", () => {
  for (const opening of teamButtons) {
    assert.equal(faceTeamQuestion(opening), "");
    for (const [extra, topic] of personalAdditions) {
      assert.equal(faceTeamQuestion(opening + "\n\n" + extra), topic);
      for (const rest of [" Não quero mais.", " Estou com dor.", " E o preço?", " E o Daniel?"])
        assert.equal(faceTeamQuestion(opening + "\n" + extra + rest), "");
    }
  }
  assert.equal(faceTeamQuestion("Quem faz a cirurgia e quem me acompanha depois?"), "");
});

for (const [i, [extra, topic, expected]] of personalAdditions.entries()) {
  test("answer the stated question, without asking for it again: " + topic, async t => {
    const { sent, calls, lead } = await turn(t, teamButtons[i], { suffix: "\n" + extra, calendar: true });
    assert.equal(sent.length, 1);
    assert.ok(lead.text.includes(extra));
    assert.match(sent[0], expected);
    assert.doesNotMatch(sent[0], /principal dúvida|entender primeiro|agendar|R\$|você deve operar|você pode esperar/i);
    noBooking(calls);
  });
}
const trustQuestions = [
  ["lifting-facial", "Quem me acompanha depois da alta?", "follow_up", /própria Dra\. Amanda.*retornos.*equipe da LIV/i],
  ["blefaroplastia", "Quem acompanha os retornos?", "follow_up", /própria Dra\. Amanda.*retornos/i],
  ["lifting-facial", "Gostaria de uma segunda opinião sobre o lifting.", "second_opinion", /segunda opinião.*proposta.*dúvidas/i],
  ["blefaroplastia", "Quero uma segunda opinião sobre a blefaroplastia.", "second_opinion", /segunda opinião.*proposta/i],
  ["lifting-facial", "Tenho medo de ficar artificial.", "natural_result", /expressão.*resultado natural.*limites/i],
  ["blefaroplastia", "Tenho receio de perder minha expressão.", "natural_result", /expressão.*resultado natural.*limites/i],
];

for (const [page, extra, topic, expected] of trustQuestions) {
  test("Do botão do site à resposta no WhatsApp • " + extra, async t => {
    const { render } = await import("../../../scripts/face/render.mjs");
    const button = render(page).match(/<a\s[^>]*data-chat="equipe"[^>]*>/)[0];
    const opening = new URL(button.match(/href="([^"]+)"/)[1]).searchParams.get("text");
    assert.equal(faceTeamQuestion(opening + "\n" + extra), topic);
    const { sent, calls, lead } = await turn(t, opening, { reference: "SITE-" + page,
      genericPage: true, pagePath: "/" + page + "/", suffix: "\n" + extra, calendar: true });
    assert.ok(lead.text.includes(extra));
    assert.equal(sent.length, 1);
    assert.match(sent[0], expected);
    assert.doesNotMatch(sent[0], /agenda|horário|R\$|garant|prometo|incluídos|foto|[?]/i);
    noBooking(calls);
  });
}

test("A resposta específica exige uma única dúvida e respeita o procedimento do botão", () => {
  for (const [page, extra] of trustQuestions) {
    const opening = page === "lifting-facial" ? teamButtons[3] : teamButtons[4];
    assert.equal(faceTeamQuestion(extra), "");
    for (const more of ["Quais retornos estão incluídos?", "E o preço?", "Já operei.", "Tenho dor.", "Não me chamem mais.", "Quero marcar."]) {
      assert.equal(faceTeamQuestion(opening + "\n" + extra + " " + more), "");
      assert.equal(faceTeamQuestion(opening + "\n" + more + " " + extra), "");
    }
  }
  assert.equal(faceTeamQuestion(teamButtons[3] + " Quero uma segunda opinião sobre a blefaroplastia."), "");
  assert.equal(faceTeamQuestion(teamButtons[4] + " Quero uma segunda opinião sobre o lifting."), "");
  assert.equal(faceTeamQuestion(teamButtons[0] + " Tenho medo de ficar artificial."), "");
});

for (const block of [{takeover: true}, {veto: true}]) {
  test("O receio de ficar artificial não supera bloqueios • " + JSON.stringify(block), async t => {
    const { sent, calls } = await turn(t, teamButtons[3], { suffix: "\nTenho medo de ficar artificial.", ...block });
    assert.deepEqual(sent, []);
    noBooking(calls);
  });
}

test("the symptom in a longer message keeps priority over an educational opening", async t => {
  const { result, sent } = await turn(t, teamButtons[4], {
    suffix: "\nPreciso operar ou posso esperar? Estou com falta de ar.",
  });
  assert.equal(result.automation.reason, "possible_urgent_symptoms");
  assert.doesNotMatch(sent.join(" "), /faz sentido esperar|não precisa decidir/);
});
test("team opening does not override human takeover", async t => {
  const { sent } = await turn(t, teamButtons[0], { suffix: "\n" + personalAdditions[0][0], takeover: true });
  assert.deepEqual(sent, []);
});
test("a semantic veto cannot release the consultation fee with a scheduling receipt", async t => {
  const { sent, calls } = await turn(t, slots, {
    suffix: "\nPrefiro sexta de manhã. Qual o valor da consulta?", calendar: true, veto: true,
  });
  assert.doesNotMatch(sent.join(" "), /R\$/);
  noBooking(calls);
});
for (const options of [{ alertFailure: true }, { commitment: false }, { takeover: true }, { shadow: true }]) {
  test("no fee or handoff without both receipts and authorization: " + JSON.stringify(options), async t => {
    const { sent, calls } = await turn(t, slots, {
      ...options, suffix: "\nPrefiro sexta de manhã. Qual o valor da consulta?", calendar: true,
    });
    assert.deepEqual(sent, []);
    noBooking(calls);
  });
}
test("an earlier remote consultation cannot inherit the first in-person fee", async t => {
  const { sent } = await turn(t, slots, {
    turns: [{ role: "user", text: "A consulta seria online porque moro fora do país." }],
    suffix: "\nPrefiro sexta de manhã. Qual o valor da consulta?",
  });
  assert.doesNotMatch(sent.join(" "), /R\$\s*500|presencial/);
});

const hospitalSuffix = "\nE o hospital já está incluído?";
for (const [opening, amount] of [
  [faceQuote, /lifting facial.*26 mil/],
  ["Olá! Gostaria de uma referência de valores para lifting facial só do rosto.", /lifting facial.*26 mil/],
  ["Olá! Gostaria de uma referência de valor para o minilifting. O que costuma estar incluído?", /minilifting.*18 mil/],
  ["Olá! Quero entender o que pode mudar o custo do lifting facial. Estou em dúvida sobre a extensão da cirurgia.", null],
]) {
  test("answer the hospital component first: " + opening, async t => {
    const { sent, calls } = await turn(t, opening, { suffix: hospitalSuffix });
    assert.equal(sent.length, 1);
    assert.match(sent[0], /referência global considera as despesas hospitalares/i);
    assert.doesNotMatch(sent[0], /parcel|pagamento|desconto|garantid|tudo incluído/i);
    if (amount) {
      assert.match(sent[0], amount);
      assert.match(sent[0], /não é um orçamento fechado/);
    } else assert.doesNotMatch(sent[0], /R\$/);
    noBooking(calls);
  });
}
for (const opening of [
  "Olá! Quero entender o orçamento para face e pescoço. Como muda o valor se o lifting facial incluir também o lifting cervical?",
  "Olá! Minha dúvida é sobre o custo da blefaroplastia só das pálpebras superiores. Como posso me planejar?",
]) test("hospital does not turn an unsupported scope into a quote: " + opening, async t => {
  const { sent, calls } = await turn(t, opening, { suffix: hospitalSuffix });
  assert.doesNotMatch(sent.join(" "), /R\$|já está incluído|desconto/);
  assert.equal(tasksFor(calls).length, 1);
  assert.equal(alertsFor(calls).length, 1);
  noBooking(calls);
});
test("the hospital scope helper cannot authorize an individual quote or a second question", () => {
  assert.equal(faceHospitalQuestion(faceQuote + hospitalSuffix), "reference");
  for(const other of [hospitalSuffix + " Estou com outra proposta.", " Esse valor inclui meus exames?", " O hospital está incluído no meu orçamento?", hospitalSuffix + " Posso parcelar?"]) {
    assert.equal(faceHospitalQuestion(faceQuote + other), "");
  }
});

// Teste o HTML que efetivamente chega ao navegador. A atribuição simulada
// identifica a origem, mas não substitui o pedido expresso pela pessoa.
test("contatos de mamas, corpo, guias e diretório conservam a intenção", async t => {
  const { areaRoutes } = await import("../../../scripts/face/areas.mjs");
  const { render } = await import("../../../scripts/face/render.mjs");
  for (const [name, path] of Object.entries(areaRoutes)) {
    const html = render(name);
    const seen = new Set();
    for (const [tag, kind] of html.matchAll(/<a\s[^>]*data-chat="([^"]+)"[^>]*>/g)) {
      const message = new URL(tag.match(/href="([^"]+)"/)[1]).searchParams.get("text");
      const location = tag.match(/data-cta-location="([^"]+)"/)[1];
      const reference = "SITE-" + tag.match(/data-procedure="([^"]+)"/)[1];
      if (seen.has(message)) continue;
      seen.add(message);
      const code = "\n\nRef. " + reference;
      assert.equal(faceConversationText(message + code + "\nPrefiro sexta."), message + "\n\nPrefiro sexta.");
      assert.equal(isFaceTimesOpening(message), kind === "agenda");
      assert.equal(isFaceTimesOpening(message + " Ainda não quero marcar."), false);

      for (const omitCodes of [false, true]) {
        await t.test(name + " / " + location + (omitCodes ? " sem código" : " com código"), async sub => {
          const { sent, calls, result } = await turn(sub, message, {
            genericPage: !omitCodes,
            pagePath: path,
            ctaLocation: location,
            resolved: !omitCodes,
            omitCodes,
            reference,
          });
          assert.equal(calls.filter(c => c.action === "append_lead").length, 1);
          noBooking(calls);
          assert.equal(sent.length + alertsFor(calls).length, 1);
          if (kind === "agenda") {
            assert.equal(sent.length, 1);
            assert.match(sent[0], /dias.*período/);
          } else if (kind === "preco" && /o que está incluído no orçamento/.test(message)) {
            assert.equal(result.automation.route, "standard_reply");
            assert.equal(alertsFor(calls).length, 0);
            assert.match(sent[0], /honorários.*anestesia.*hospital/);
            assert.doesNotMatch(sent[0], /\d|está tudo incluído|pacote fechado/i);
          } else if (kind === "preco") {
            assert.equal(result.automation.route, "human_review");
            assert.equal(alertsFor(calls).length, 1);
          }
          assert.doesNotMatch(sent.join(" "), /R\$|lifting|blefaroplastia|Dr\. Daniel|reservad|confirmado para/i);
        });
      }
    }
    assert.ok(seen.size >= 3);
  }
  const manual = "Quero saber sobre a recuperação.\nRef. SITE-mama";
  assert.equal(faceConversationText(manual), manual);
});

const schedulingCost = "Quanto é pra agendar?";
const feeQuestion = priceSubjectQuestion(schedulingCost);
const costTurn = (t, previous, message, options = {}) => turn(t, message, {
  turns: [
    { role:"user", source:"paciente", text:"Estou pesquisando otoplastia com a Dra. Amanda." },
    { role:"assistant", source:"bruna", text:previous },
  ], omitCodes:true, resolved:false, calendar:true, ...options,
});

for (const text of [
  "Qual é o valor do depósito?", "O Pix foi feito. Confere o valor?",
  "Meu marido pagou esse valor", "Eu já tinha pago esse valor", "Esse valor é pra marcar?",
  "Já foi pago o valor da consulta.", "Qual o valor da entrada para agendar a consulta?",
  "Precisa antecipar algum valor?", "A taxa de agendamento", "A reserva do horário",
  "Do agendamento", "Quero saber se o agendamento é pago.", "Paguei a consulta. Vou pensar.",
  "Tem que pagar antes de agendar?", "Precisa pagar adiantado pra agendar?",
  "Tem que pagar pra garantir o horário?", "Se precisar pagar, qual o valor?",
  "Já assinei o contrato. Vou tentar fazer o pagamento no valor total e, se não liberar, pago o restante quando voltar.",
  "Transferência feita. O valor está certo?", "Recebeu o valor da consulta?",
]) {
  test("conferência financeira sem faixa, convite ou agenda — " + text, async t => {
    const {sent, calls, result} = await costTurn(t, feeQuestion, text);
    assert.deepEqual(sent, []);
    noBooking(calls);
    assert.equal(tasksFor(calls).length, 1);
    assert.match(JSON.stringify(tasksFor(calls)[0]), /conferir internamente a dúvida de valor ou pagamento/i);
    assert.equal(alertsFor(calls).length, 1);
    assert.equal(result.automaticWorkFinished, true);
  });
}

for (const options of [{alertFailure:true}, {commitment:false}, {alertFailure:true,commitment:false}]) {
  test("conferência financeira sem recibos mantém a recuperação pendente " + JSON.stringify(options), async t => {
    const {sent, calls, result} = await costTurn(t, feeQuestion, "Já paguei. Receberam?", options);
    assert.deepEqual(sent, []);
    assert.equal(tasksFor(calls).length, 1);
    assert.equal(alertsFor(calls).length, 1);
    assert.equal(result.automaticWorkFinished, false);
    if (options.commitment === false) assert.equal(result.commitmentSyncStatus, "receipt_unconfirmed");
    noBooking(calls);
  });
}

for (const text of ["Não me manda valores", "Não quero saber quanto custa a cirurgia", "Não me passe o valor da otoplastia"]) {
  test("recusa coloquial preserva o silêncio — " + text, async t => {
    const {sent,calls} = await costTurn(t, PRICE_SUBJECT_QUESTION, text);
    assert.deepEqual(sent, []);
    assert.deepEqual(tasksFor(calls), []);
    noBooking(calls);
  });
}

for (const text of ["Qual o valor da consulta, não quero saber o valor da otoplastia",
  "Quero saber o preço da consulta, sem orçamento da otoplastia", "Qual é o preço da consulta, não o preço da otoplastia?"]) {
  test("recusa posterior preserva só o valor solicitado — " + text, async t => {
    const {sent,calls} = await costTurn(t, PRICE_SUBJECT_QUESTION, text);
    assert.equal(sent.length, 1);
    assert.match(sent[0], /consulta presencial.*R\$ 500/);
    assert.doesNotMatch(sent[0], /otoplastia|\bmil\b|agenda|horários/i);
    noBooking(calls);
  });
}

test("conferência financeira não interfere no atendimento humano em andamento", async t => {
  const {sent,calls} = await costTurn(t, feeQuestion, "Receberam o Pix?", {takeover:true,
    syntheticReply:"Sim, o pagamento foi confirmado."});
  assert.deepEqual(sent, []);
  assert.deepEqual(alertsFor(calls), []);
  noBooking(calls);
});

test("conferência financeira sem médico identificado preserva a pergunta dupla", async t => {
  const turns = [{role:"user",source:"paciente",text:schedulingCost},{role:"assistant",source:"bruna",text:feeQuestion}];
  const {sent,calls} = await costTurn(t, feeQuestion, "Os dois", {turns,syntheticReply:"Não cobramos sinal de reserva."});
  assert.deepEqual(sent, []);
  assert.equal(alertsFor(calls).length, 1);
  assert.equal(tasksFor(calls).length, 1);
  noBooking(calls);
});

test("custo para marcar gera uma pergunta específica mesmo diante de rascunho cirúrgico", async t => {
  const { sent, calls } = await costTurn(t, "Quais dias e períodos funcionam para você?", schedulingCost,
    {syntheticReply:"A faixa de valores da otoplastia é de R$ 8 mil a R$ 14 mil."});
  assert.deepEqual(sent, [feeQuestion]);
  assert.doesNotMatch(sent[0], /cirurgia|R\$|manhã|tarde/);
  noBooking(calls);
});

for (const [question, answer] of [[PRICE_SUBJECT_QUESTION, "Primeiro o da avaliação"],
  [PRICE_SUBJECT_QUESTION, "Só a avaliação, por favor"], [feeQuestion, "Da consulta, por favor"]]) {
  test("valor escolhido sem agenda, mesmo depois de uma cirurgia — " + answer, async t => {
    const { sent, calls } = await costTurn(t, question, answer);
    assert.equal(sent.length, 1);
    assert.match(sent[0], /consulta presencial.*R\$ 500/);
    assert.doesNotMatch(sent[0], /cirurgia|mil|horários|qual período/i);
    noBooking(calls);
  });
}

test("os dois após a pergunta de reserva combina a consulta com a pendência específica", async t => {
  const { sent, calls } = await costTurn(t, feeQuestion, "Os dois, por favor.");
  assert.equal(sent.length, 1);
  assert.match(sent[0], /consulta presencial.*R\$ 500/);
  assert.match(sent[0], /confirmar com a equipe se é preciso algum pagamento/);
  assert.doesNotMatch(sent[0], /mil|cirurgia/);
  assert.equal(alertsFor(calls).length, 1);
  noBooking(calls);
});

test("pesquisa sem convite não impede a resposta objetiva sobre a consulta", async t => {
  const { sent, calls } = await costTurn(t, "O que gostaria de entender?", "Quero apenas saber o valor da consulta.");
  assert.equal(sent.length, 1);
  assert.match(sent[0], /consulta presencial.*R\$ 500/);
  assert.doesNotMatch(sent[0], /horários?|agend|preferência|quais dias|\?/i);
  noBooking(calls);
});

test("recusa de valores encerra o assunto sem ativar cotação ou agendamento", async t => {
  const { sent, calls } = await costTurn(t, PRICE_SUBJECT_QUESTION, "Não me mandem valores.",
    {syntheticReply:"A consulta com a Dra. Amanda custa R$ 500."});
  assert.deepEqual(sent, []);
  assert.deepEqual(tasksFor(calls), []);
  noBooking(calls);
});

test("recusa de valores cirúrgicos permite responder apenas o preço da consulta", async t => {
  const { sent, calls } = await costTurn(t, PRICE_SUBJECT_QUESTION, "Não me mandem valores da cirurgia. Qual o preço da consulta?");
  assert.equal(sent.length, 1);
  assert.match(sent[0], /consulta presencial.*R\$ 500/);
  assert.doesNotMatch(sent[0], /\bmil\b|horários?|agend/i);
  noBooking(calls);
});

test("valor escolhido da consulta online não herda o pagamento presencial", async t => {
  const { sent, calls } = await costTurn(t, "", "O da consulta, por favor.", {
    turns: [
      {role:"user",source:"paciente",text:"Quero uma consulta online com a Dra. Amanda."},
      {role:"assistant",source:"bruna",text:PRICE_SUBJECT_QUESTION},
    ],
  });
  assert.equal(sent.length, 1);
  assert.match(sent[0], /consulta online.*R\$ 500/);
  assert.doesNotMatch(sent[0], /Pix|parcelamento|presencial|cirurgia|mil/);
  noBooking(calls);
});

for (const [answer, options] of [
  ["Os dois, por favor.", {alertFailure:true}], ["O da consulta", {veto:true}],
  ["O da consulta", {takeover:true}], ["Do sinal", {}],
  ["Já fiz o pagamento no valor combinado. Receberam?", {}],
  ["Quanto é pra agendar?\nPreciso pagar um sinal?", {}],
  ["Já paguei, pode verificar?", {syntheticReply:"O pagamento foi confirmado."}],
]) {
  test("nenhuma saída indevida sobre valores — " + answer + JSON.stringify(options), async t => {
    const {sent,calls} = await costTurn(t, feeQuestion, answer, options);
    assert.deepEqual(sent, []);
    if (!options.alertFailure && !options.veto && !options.takeover) assert.equal(alertsFor(calls).length, 1);
    noBooking(calls);
  });
}

for (const message of [
  "Estou comparando preços. Quanto custa a consulta com a Dra. Amanda?",
  "É só pra ter uma ideia. Qual o valor da consulta?",
  "Preciso conversar com meu marido. Quanto custa a consulta com a Dra. Amanda?",
]) test("resposta curta e sem consulta à agenda quando a pessoa pesquisa · " + message, async t => {
  const {sent, calls} = await costTurn(t, "Qual é a sua dúvida?", message);
  assert.equal(sent.length,1);
  assert.match(sent[0], /consulta presencial.*R\$ 500/);
  assert.doesNotMatch(sent[0], /pix|parcelamento|cirurgia|como posso|agenda|horários?|preferência|\?/i);
  noBooking(calls);
});

test("o guia de escolha do cirurgião abre uma dúvida sobre acompanhamento, sem agenda", async t => {
  const { readFileSync } = await import("node:fs");
  const pagePath = "/conteudos/como-escolher-cirurgiao-plastico/";
  const html = readFileSync(new URL("../../.." + pagePath + "index.html", import.meta.url), "utf8");
  const button = html.match(/<a [^>]*data-prefill-intent="aftercare_question"[^>]*>/)[0];
  const question = new URL(button.match(/href="([^"]+)"/)[1]).searchParams.get("text").split("\n")[0];
  assert.equal(faceTeamQuestion(question),"follow_up");
  assert.equal(faceTeamQuestion(question+" Já operei e estou com febre."),"");
  const {sent,calls,result} = await turn(t, question, {reference:"SITE-conteudos",pagePath,genericPage:true,calendar:true});
  assert.equal(sent.length,1,JSON.stringify([result.automation,result.aiActiveReason]));
  assert.match(sent[0],/própria Dra\. Amanda.*retornos.*depois da alta.*equipe/i);
  assert.doesNotMatch(sent[0],/agendar|horários?|R\$|urgência|garant/i);
  noBooking(calls);
});
