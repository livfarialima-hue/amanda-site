import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { metaLiftingEntry } from "./patient-replies.mjs";
import webhook from "../ycloud-webhook.mjs";

const WEBHOOK_SECRET = "appointment-webhook-secret";
const SHEETS_URL = "https://sheets.example.test/webhook";

function requestFor(payload, extraHeaders = {}) {
  const rawBody = JSON.stringify(payload);
  const timestamp = "1721908800";
  const signature = createHmac("sha256", WEBHOOK_SECRET)
    .update(`${timestamp}.${rawBody}`)
    .digest("hex");

  return new Request("http://localhost/api/ycloud/webhook", {
    method: "POST",
    headers: {
      "YCloud-Signature": `t=${timestamp},s=${signature}`,
      ...extraHeaders,
    },
    body: rawBody,
  });
}

for (const [topic, reference] of [
  ["blefaroplastia", ""],
  ["lifting facial", "M26F01W-C06H01"],
  ["lifting cervical", "M26C01W-C07H01"],
]) test("explicit availability request prepares two slots for review: " + topic, async t => {
  t.mock.method(Date, "now", () => Date.parse("2026-07-20T12:00:00Z"));
  const environmentKeys = [
    "YCLOUD_WEBHOOK_SECRET",
    "YCLOUD_API_KEY",
    "GOOGLE_SHEETS_WEBHOOK_URL",
    "GOOGLE_SHEETS_WEBHOOK_SECRET",
    "WHATSAPP_ALERT_NUMBER",
    "WHATSAPP_APPOINTMENT_REVIEW_ENABLED",
    "YCLOUD_ALERT_TEMPLATE_NAME",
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
    WHATSAPP_ALERT_NUMBER: "+5511967743374",
    WHATSAPP_APPOINTMENT_REVIEW_ENABLED: "true",
    YCLOUD_ALERT_TEMPLATE_NAME: "alerta_revisao_liv_v1",
    WHATSAPP_AUTOMATION_MODE: "active",
  });
  console.log = () => {};
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options });

    if (url === SHEETS_URL) {
      const body = JSON.parse(options.body);
      if (body.action === "get_patient_relationship")
        return Response.json({ ok: true, relationship: { contactPreferenceChecked: true, neverBotReply: false } });

      if (body.action === "append_lead") {
        return new Response(
          JSON.stringify({
            ok: true,
            inserted: !reference,
            updated: Boolean(reference),
            duplicate: false,
            humanTakeoverToday: false,
            opportunityId: "opp-appointment-review",
            professional: "amanda",
            routeStatus: "resolved",
            routed: true,
          }),
          { status: 200 },
        );
      }

      if (reference && body.action === "get_conversation_context") {
        const text = "Olá! Quero saber sobre " + topic + " com a Dra. Amanda. Ref. " + reference;
        const { opening } = metaLiftingEntry({ text, reference, procedure: topic.replace(" ", "_") });
        return Response.json({ ok: true, professional: "amanda", opportunityId: "opp-appointment-review",
          turns: [
            { role: "user", source: "patient", text, eventId: "entry", at: "2026-07-20T11:58:00Z" },
            { role: "assistant", source: "bruna", text: opening, eventId: "intro", at: "2026-07-20T11:59:00Z" },
          ] });
      }

      if (body.action === "get_available_slots") {
        return new Response(
          JSON.stringify({
            ok: true,
            slots: [
              { professional: "Dra. Amanda", room: "Sala 1", day: "Segunda-feira", date: "27/07/2026", time: "09:00" },
              { professional: "Dra. Amanda", room: "Sala 1", day: "Segunda-feira", date: "27/07/2026", time: "10:00" },
              { professional: "Dra. Amanda", room: "Sala 1", day: "Quarta-feira", date: "29/07/2026", time: "13:00" },
            ],
          }),
          { status: 200 },
        );
      }
    }

    if (url === "https://api.ycloud.com/v2/whatsapp/messages") {
      return new Response('{"status":"accepted"}', { status: 200 });
    }

    throw new Error("unexpected destination");
  };

  try {
    const response = await webhook(
      requestFor({
        id: "appointment-event",
        type: "whatsapp.inbound_message.received",
        whatsappInboundMessage: {
          id: "appointment-message",
          from: "+5511900000000",
          to: "+5511961957144",
          type: "text",
          customerProfile: { name: "Maria Silva" },
          text: {
            body: "Quais datas estão disponíveis para " + topic + " com a Dra Amanda?",
          },
        },
      }),
      { waitUntil: (promise) => pending.push(promise) },
    );
    const body = await response.json();
    await Promise.all(pending);

    assert.equal(response.status, 200);
    assert.equal(body.appointmentReviewQueued, true);
    assert.equal(body.appointmentNeedsPreference, false);
    assert.equal(body.appointmentPreferenceReplySent, false);
    assert.equal(body.reviewAlertQueued, false);
    assert.deepEqual(
      requests.filter((request) => request.url === SHEETS_URL).map(
        (request) => JSON.parse(request.options.body).action,
      ),
      [
        "append_lead",
        "get_conversation_context",
        "record_patient_commitment",
        "get_available_slots",
        "get_bot_knowledge_context",
        "record_operational_event",
        "send_review_alert_email",
      ],
    );
    assert.equal(requests.filter(r => r.url === "https://api.ycloud.com/v2/whatsapp/messages").length, 1);
    const reviewRequest = requests.find(
      (request) => request.url === "https://api.ycloud.com/v2/whatsapp/messages",
    );
    const reviewBody = JSON.parse(reviewRequest.options.body);
    const serializedReview = JSON.stringify(reviewBody);
    assert.equal(reviewBody.to, "+5511967743374");
    assert.match(serializedReview, /duas opções reais na agenda/i);
    assert.match(serializedReview, /09:00/);
    assert.match(serializedReview, /10:00/);
    assert.doesNotMatch(serializedReview, /13:00/);
  } finally {
    globalThis.fetch = originalFetch;
    console.log = originalLog;

    for (const [key, value] of Object.entries(savedEnvironment)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("a structured lifting prefill never asks for schedule preference", async () => {
  const environmentKeys = [
    "YCLOUD_WEBHOOK_SECRET",
    "YCLOUD_API_KEY",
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
  const requests = [];
  const pending = [];

  Object.assign(process.env, {
    YCLOUD_WEBHOOK_SECRET: WEBHOOK_SECRET,
    YCLOUD_API_KEY: "ycloud-test-key",
    GOOGLE_SHEETS_WEBHOOK_URL: SHEETS_URL,
    GOOGLE_SHEETS_WEBHOOK_SECRET: "sheets-test-secret",
    OPENAI_API_KEY: "openai-test-key",
    WHATSAPP_AUTOMATION_MODE: "active",
  });
  delete process.env.WHATSAPP_ALERT_NUMBER;
  console.log = () => {};
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options });

    if (url === SHEETS_URL) {
      const body = JSON.parse(options.body);

      if (body.action === "get_patient_relationship")
        return Response.json({ ok: true, relationship: { contactPreferenceChecked: true, neverBotReply: false } });

      if (body.action === "append_lead") {
        return new Response(
          JSON.stringify({
            ok: true,
            inserted: false,
            updated: false,
            duplicate: true,
            duplicateReason: "message_id",
            humanTakeoverToday: false,
            opportunityId: "opp-standard-availability-retry",
            professional: "amanda",
            routeStatus: "resolved",
            routed: true,
          }),
          { status: 200 },
        );
      }

      return new Response(JSON.stringify({ ok: true, duplicate: false }), {
        status: 200,
      });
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
                    replyCode: "MARKETING-PREFILL-OPENING-01",
                    suggestedReply:
                      "A mensagem automática abre uma conversa sobre lifting facial, sem comprovar intenção de agendamento.",
                    reviewReason: "",
                    conversationState: {
                      activeTopic: "lifting facial",
                      patientAct: "statement",
                      refersToEventId: "",
                      lastClinicQuestion: "",
                      lastClinicOffer: "",
                      unresolvedQuestions: [],
                      factsAlreadyProvided: [],
                      owner: "bruna",
                      nextExpectedAction: "entender a primeira dúvida real",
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

    if (url === "https://api.ycloud.com/v2/whatsapp/messages") {
      return new Response('{"status":"accepted"}', { status: 200 });
    }

    throw new Error("unexpected destination");
  };

  try {
    const response = await webhook(
      requestFor(
        {
          id: "standard-availability-retry-event",
          type: "whatsapp.inbound_message.received",
          whatsappInboundMessage: {
            id: "standard-availability-retry-message",
            from: "+5511980891082",
            to: "+5511961957144",
            type: "text",
            template_id: "procedure_evaluation_v1",
            customerProfile: { name: "Arlete Aparecida" },
            text: {
              body:
                "Olá, li sobre valores de lifting facial e gostaria de consultar os horários para uma avaliação com a Dra. Amanda.\n\n" +
                "Ref.\ng26f01-820414650683-lifting-facial-preco\n" +
                "JID: J1_QeJsH3mEZ0ml57cvVUP1bA",
            },
          },
        },
        { "X-LIV-Durable-Retry": "1" },
      ),
      { waitUntil: (promise) => pending.push(promise) },
    );
    const body = await response.json();
    await Promise.all(pending);

    assert.equal(response.status, 200);
    assert.equal(body.duplicate, true);
    assert.equal(body.aiActiveQueued, true);
    assert.equal(body.appointmentNeedsPreference, false);
    assert.equal(body.appointmentPreferenceReplySent, false);
    assert.equal(body.appointmentReviewQueued, false);
    assert.equal(body.automation.marketingPrefill, true);
    const appendLeadRequest = requests
      .filter((request) => request.url === SHEETS_URL)
      .map((request) => JSON.parse(request.options.body))
      .find((requestBody) => requestBody.action === "append_lead");
    assert.equal(
      appendLeadRequest?.lead?.templateId,
      "procedure_evaluation_v1",
    );

    const patientRequests = requests.filter(
      (request) =>
        request.url === "https://api.ycloud.com/v2/whatsapp/messages" &&
        JSON.parse(request.options.body).type === "text",
    );
    assert.equal(patientRequests.length, 1);
    assert.equal(
      JSON.parse(patientRequests[0].options.body).text.body,
      "Olá, Arlete! Eu sou a Bruna, assistente da Clínica LIV Faria Lima. " +
        "Posso te orientar sobre lifting facial. " +
        "O que você gostaria de entender primeiro?",
    );
    assert.equal(
      requests.some((request) =>
        request.url === "https://api.openai.com/v1/responses"),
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
