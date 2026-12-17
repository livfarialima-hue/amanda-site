import assert from "node:assert/strict";
import test from "node:test";
import { createHmac } from "node:crypto";
import {
  ensureReviewAlertSuggestion,
  isReviewAlertConfigured,
  deliveryReviewInput,
  sendReviewAlertEmailCopy,
  sendYCloudReviewAlert,
} from "./ycloud-review-alert.mjs";
import webhook from "../ycloud-webhook.mjs";

const INPUT = {
  from: "+5511961957144",
  eventId: "evt_test_01",
  patientName: "Maria Silva",
  patientPhone: "+5511900000000",
  messageText: "Preciso de orientação sobre meu atendimento.",
};

test("missing configuration skips the review alert", async () => {
  const result = await sendYCloudReviewAlert(INPUT, { env: {} });

  assert.deepEqual(result, {
    status: "skipped",
    errorCode: "configuration_missing",
  });
  assert.equal(isReviewAlertConfigured({}), false);
});

for (const [name, email, whatsapp, emailStatus, status] of [
  ["empty 2xx", { ok: true }, {}, "failed", "failed"],
  ["unconfirmed duplicate", { ok: true, duplicate: true }, { duplicate: true }, "failed", "failed"],
  ["negative receipt", { ok: true, sent: false }, { status: "failed" }, "failed", "failed"],
  ["contradictory receipt", { ok: true, duplicate: true, sent: true }, { ok: false, status: "accepted" }, "failed", "failed"],
  ["wrong message", { ok: false }, { status: "accepted", externalId: "other" }, "failed", "failed"],
  ["wrong recipient", { ok: false }, { status: "accepted", to: INPUT.patientPhone }, "failed", "failed"],
  ["malformed response", null, null, "failed", "failed"],
  ["email accepted", { ok: true, sent: true }, { status: "failed" }, "completed", "failed"],
  ["recorded email", { ok: true, sent: false, duplicate: true }, { status: "failed" }, "completed", "failed"],
  ["WhatsApp accepted", { ok: false }, { status: "accepted" }, "failed", "completed"],
  ["WhatsApp sent", { ok: false }, { data: { status: "sent" } }, "failed", "completed"],
  ["both confirmed", { ok: true, sent: true, duplicate: false }, { whatsappMessage: { status: "delivered",
    externalId: "liv-review-evt_test_01", to: "+5511900099999" } }, "completed", "completed"],
]) {
  test("urgent team alert requires an explicit provider receipt — " + name, async () => {
    const env = { YCLOUD_API_KEY: "synthetic", WHATSAPP_ALERT_NUMBER: "+5511900099999",
      GOOGLE_SHEETS_WEBHOOK_URL: "https://sheets.test/", GOOGLE_SHEETS_WEBHOOK_SECRET: "synthetic" };
    const receipt = await sendYCloudReviewAlert({ ...INPUT, urgent: true }, {
      env, getHumanResumeControlImpl: async () => null,
      fetchImpl: async url => {
        const data = url === env.GOOGLE_SHEETS_WEBHOOK_URL ? email : whatsapp;
        return data ? Response.json(data) : new Response("invalid");
      },
    });
    assert.equal(receipt.emailStatus, emailStatus);
    assert.equal(receipt.status, status);
  });
}

test("ordinary review waits for positive confirmation on either channel", async () => {
  const receipt = await sendYCloudReviewAlert(INPUT, {
    env: { YCLOUD_API_KEY: "synthetic", WHATSAPP_ALERT_NUMBER: "+5511900099999",
      GOOGLE_SHEETS_WEBHOOK_URL: "https://sheets.test/", GOOGLE_SHEETS_WEBHOOK_SECRET: "synthetic" },
    getHumanResumeControlImpl: async () => null,
    claimReviewAlertSlotImpl: async () => ({ status: "claimed" }),
    completeReviewAlertSlotImpl: async () => {},
    fetchImpl: async () => Response.json({ ok: true }),
  });
  assert.equal(receipt.emailStatus, "failed");
  assert.equal(receipt.status, "failed");
  assert.equal(receipt.errorCode, "receipt_unconfirmed");
});

test("review alert uses the approved template shape", async () => {
  const calls = [];
  const env = {
    YCLOUD_API_KEY: "test-key",
    WHATSAPP_ALERT_NUMBER: "+5511967743374",
    YCLOUD_ALERT_TEMPLATE_NAME: "alerta_revisao_liv_v1",
    YCLOUD_ALERT_TEMPLATE_LANGUAGE: "pt_BR",
  };

  const result = await sendYCloudReviewAlert(INPUT, {
    env,
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return new Response('{"status":"accepted"}', { status: 200 });
    },
  });

  assert.equal(result.status, "completed");
  assert.equal(isReviewAlertConfigured(env), true);
  assert.equal(calls.length, 1);
  assert.equal(
    calls[0].url,
    "https://api.ycloud.com/v2/whatsapp/messages",
  );
  assert.equal(calls[0].options.headers["X-API-Key"], "test-key");

  const body = JSON.parse(calls[0].options.body);
  assert.equal(body.from, INPUT.from);
  assert.equal(body.to, env.WHATSAPP_ALERT_NUMBER);
  assert.equal(body.type, "template");
  assert.equal(body.externalId, "liv-review-evt_test_01");
  assert.equal(body.template.name, "alerta_revisao_liv_v1");
  assert.equal(body.template.language.code, "pt_BR");
  assert.deepEqual(
    body.template.components[0].parameters.map(
      (parameter) => parameter.text,
    ),
    [
      INPUT.patientName,
      INPUT.patientPhone,
      ensureReviewAlertSuggestion(INPUT).replace(/\s+/gu, " "),
    ],
  );
  assert.equal(calls[0].options.body.includes("test-key"), false);
});

test("review alert console log contains only the safe operational envelope", async () => {
  const sensitiveInput = {
    from: "+5511961957144",
    eventId: "evt_provider_sensitive_987",
    patientName: "Sensitive Patient Name",
    patientPhone: "+5511900000000",
    messageText: "Sensitive clinical message content",
    urgent: true,
  };
  const env = {
    YCLOUD_API_KEY: "test-key",
    WHATSAPP_ALERT_NUMBER: "+5511967743374",
    GOOGLE_SHEETS_WEBHOOK_URL: "https://sheets.example.test/webhook",
    GOOGLE_SHEETS_WEBHOOK_SECRET: "sheets-secret",
    LOG_CORRELATION_SECRET: "test-only-correlation-secret",
    LOG_CORRELATION_KEY_VERSION: "k9",
  };
  const logged = [];
  const originalLog = console.log;
  console.log = (value) => logged.push(String(value));

  try {
    const result = await sendYCloudReviewAlert(sensitiveInput, {
      env,
      getHumanResumeControlImpl: async () => null,
      fetchImpl: async (url) => (
        url === env.GOOGLE_SHEETS_WEBHOOK_URL
          ? new Response('{"ok":true,"sent":true}', { status: 200 })
          : new Response('{"status":"accepted"}', { status: 200 })
      ),
    });

    assert.equal(result.status, "completed");
  } finally {
    console.log = originalLog;
  }

  assert.equal(logged.length, 1);
  const record = JSON.parse(logged[0]);
  assert.equal(record.source, "review_alert_email_copy");
  assert.equal(record.category, "review_alert_delivery");
  assert.equal(record.reason, "completed");
  assert.equal(record.status, "completed");
  assert.match(record.loggedAt, /^\d{4}-\d{2}-\d{2}T/);
  assert.match(record.correlationId, /^lc1-k9-[a-f0-9]{24}$/);

  const serialized = JSON.stringify(record);
  for (const forbidden of [
    sensitiveInput.eventId,
    sensitiveInput.from,
    sensitiveInput.patientName,
    sensitiveInput.patientPhone,
    sensitiveInput.messageText,
  ]) {
    assert.doesNotMatch(
      serialized,
      new RegExp(forbidden.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
    );
  }
});

test("review alert stays silent after a human takes over", async () => {
  const calls = [];
  const result = await sendYCloudReviewAlert(INPUT, {
    env: {
      YCLOUD_API_KEY: "test-key",
      WHATSAPP_ALERT_NUMBER: "+5511967743374",
    },
    getHumanResumeControlImpl: async () => ({
      status: "human_active",
    }),
    fetchImpl: async (...args) => {
      calls.push(args);
      return new Response('{"status":"accepted"}', {
        status: 200,
      });
    },
  });

  assert.deepEqual(result, {
    status: "skipped",
    errorCode: "human_takeover_active",
  });
  assert.equal(calls.length, 0);
});

test("a current human-resume claim may raise its fail-closed review alert", async () => {
  const calls = [];
  const result = await sendYCloudReviewAlert(
    {
      ...INPUT,
      expectedHumanResumeGeneration: "human-1",
    },
    {
      env: {
        YCLOUD_API_KEY: "test-key",
        WHATSAPP_ALERT_NUMBER: "+5511967743374",
      },
      getHumanResumeControlImpl: async () => ({
        status: "human_active",
        generation: "human-1",
      }),
      claimReviewAlertSlotImpl: async () => ({
        status: "claimed",
      }),
      completeReviewAlertSlotImpl: async () => ({
        status: "completed",
      }),
      releaseReviewAlertSlotImpl: async () => ({
        status: "released",
      }),
      sendEmailCopy: false,
      fetchImpl: async (...args) => {
        calls.push(args);
        return new Response('{"status":"accepted"}', {
          status: 200,
        });
      },
    },
  );

  assert.equal(result.status, "completed");
  assert.equal(calls.length, 1);
});

test("review alert suppresses repeated alerts in the same patient window", async () => {
  const calls = [];
  const result = await sendYCloudReviewAlert(INPUT, {
    env: {
      YCLOUD_API_KEY: "test-key",
      WHATSAPP_ALERT_NUMBER: "+5511967743374",
    },
    getHumanResumeControlImpl: async () => null,
    claimReviewAlertSlotImpl: async () => ({
      status: "suppressed",
      reason: "same_patient_cooldown",
    }),
    fetchImpl: async (...args) => {
      calls.push(args);
      return new Response('{"status":"accepted"}', {
        status: 200,
      });
    },
  });

  assert.deepEqual(result, {
    status: "skipped",
    errorCode: "same_patient_cooldown",
  });
  assert.equal(calls.length, 0);
});

test("email copy still arrives when WhatsApp alert is on cooldown", async () => {
  const calls = [];
  const env = {
    YCLOUD_API_KEY: "test-key",
    WHATSAPP_ALERT_NUMBER: "+5511967743374",
    GOOGLE_SHEETS_WEBHOOK_URL:
      "https://sheets.example.test/webhook",
    GOOGLE_SHEETS_WEBHOOK_SECRET: "sheets-secret",
  };
  const result = await sendYCloudReviewAlert(INPUT, {
    env,
    getHumanResumeControlImpl: async () => null,
    claimReviewAlertSlotImpl: async () => ({
      status: "suppressed",
      reason: "same_patient_cooldown",
    }),
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return new Response('{"ok":true,"sent":true}', {
        status: 200,
      });
    },
  });

  assert.deepEqual(result, {
    emailStatus: "completed",
    status: "skipped",
    errorCode: "email_only",
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, env.GOOGLE_SHEETS_WEBHOOK_URL);
  assert.equal(
    JSON.parse(calls[0].options.body).action,
    "send_review_alert_email",
  );
});

test("urgent review alert bypasses the same-patient cooldown", async () => {
  const calls = [];
  const result = await sendYCloudReviewAlert(
    {
      ...INPUT,
      urgent: true,
    },
    {
      env: {
        YCLOUD_API_KEY: "test-key",
        WHATSAPP_ALERT_NUMBER: "+5511967743374",
      },
      getHumanResumeControlImpl: async () => null,
      claimReviewAlertSlotImpl: async () => {
        throw new Error("urgent alert must not claim a cooldown slot");
      },
      fetchImpl: async (...args) => {
        calls.push(args);
        return new Response('{"status":"accepted"}', {
          status: 200,
        });
      },
    },
  );

  assert.equal(result.status, "completed");
  assert.equal(calls.length, 1);
});

test("confirmed email handles a routine review without a paid template", async () => {
  const calls = [];
  const env = {
    YCLOUD_API_KEY: "test-key",
    WHATSAPP_ALERT_NUMBER: "+5511967743374",
    GOOGLE_SHEETS_WEBHOOK_URL:
      "https://sheets.example.test/webhook",
    GOOGLE_SHEETS_WEBHOOK_SECRET: "sheets-secret",
  };

  const result = await sendYCloudReviewAlert(INPUT, {
    env,
    fetchImpl: async (url, options) => {
      calls.push({ url, options });

      if (url === env.GOOGLE_SHEETS_WEBHOOK_URL) {
        return new Response(
          '{"ok":true,"sent":true,"duplicate":false}',
          { status: 200 },
        );
      }

      return new Response('{"status":"accepted"}', {
        status: 200,
      });
    },
  });

  assert.equal(result.status, "skipped");
  assert.equal(result.emailStatus, "completed");
  assert.equal(calls.length, 1);

  const emailRequest = calls.find(
    (call) => call.url === env.GOOGLE_SHEETS_WEBHOOK_URL,
  );
  const body = JSON.parse(emailRequest.options.body);

  assert.equal(body.action, "send_review_alert_email");
  assert.equal(body.secret, "sheets-secret");
  assert.equal(body.alert.eventId, INPUT.eventId);
  assert.equal(body.alert.patientName, INPUT.patientName);
  assert.equal(body.alert.patientPhone, INPUT.patientPhone);
  assert.equal(
    body.alert.messageText,
    ensureReviewAlertSuggestion(INPUT),
  );
});

test("an unclear review alert explicitly requires a human-specific draft", () => {
  const enriched = ensureReviewAlertSuggestion(INPUT);

  assert.match(enriched, /SEM SUGESTÃO PRONTA/i);
  assert.match(enriched, /redija uma resposta específica/i);
  assert.doesNotMatch(enriched, /Vou conferir essa informação com a equipe/);

  const alreadyPrepared = ensureReviewAlertSuggestion({
    ...INPUT,
    messageText:
      "Horários encontrados.\nSugestão para copiar ao paciente:\nOlá, Maria!",
  });

  assert.equal(
    alreadyPrepared.match(/Sugestão para copiar/g)?.length,
    1,
  );
});

test("a papada and value alert suggests a precise human continuation", () => {
  const enriched = ensureReviewAlertSuggestion({
    ...INPUT,
    patientName: "Lia Teste",
    messageText: "Papada, valor?",
  });

  assert.match(enriched, /valor de tratamento da papada/i);
  assert.doesNotMatch(enriched, /predomina|consulta ou da cirurgia/i);
  assert.doesNotMatch(enriched, /retorno por aqui assim que possível/i);
});

test("urgent alerts receive a safety-aware suggested reply", () => {
  const enriched = ensureReviewAlertSuggestion({
    ...INPUT,
    urgent: true,
  });

  assert.match(enriched, /revisada pela equipe/);
  assert.match(enriched, /atendimento médico de urgência/);
});

test("YCloud failure is controlled and does not throw", async () => {
  const result = await sendYCloudReviewAlert(INPUT, {
    env: {
      YCLOUD_API_KEY: "test-key",
      WHATSAPP_ALERT_NUMBER: "+5511967743374",
    },
    fetchImpl: async () => new Response("rejected", { status: 400 }),
  });

  assert.deepEqual(result, {
    status: "failed",
    httpStatus: 400,
    errorCode: "http_error",
  });
});

test("YCloud failure does not suppress the email copy", async () => {
  const calls = [];
  const env = {
    YCLOUD_API_KEY: "test-key",
    WHATSAPP_ALERT_NUMBER: "+5511967743374",
    GOOGLE_SHEETS_WEBHOOK_URL:
      "https://sheets.example.test/webhook",
    GOOGLE_SHEETS_WEBHOOK_SECRET: "sheets-secret",
  };
  const result = await sendYCloudReviewAlert({...INPUT,urgent:true}, {
    env,
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      if (url === env.GOOGLE_SHEETS_WEBHOOK_URL) {
        return new Response('{"ok":true,"sent":true}', {
          status: 200,
        });
      }
      return new Response("rejected", { status: 400 });
    },
  });

  assert.deepEqual(result, {
    emailStatus: "completed",
    status: "failed",
    httpStatus: 400,
    errorCode: "http_error",
  });
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, env.GOOGLE_SHEETS_WEBHOOK_URL);
  assert.equal(
    JSON.parse(calls[0].options.body).action,
    "send_review_alert_email",
  );
});

test("health endpoint reports the final automation switches", async () => {
  const environmentKeys = [
    "YCLOUD_API_KEY",
    "YCLOUD_WEBHOOK_SECRET",
    "GOOGLE_SHEETS_WEBHOOK_URL",
    "GOOGLE_SHEETS_WEBHOOK_SECRET",
    "OPENAI_API_KEY",
    "WHATSAPP_ALERT_NUMBER",
    "WHATSAPP_APPOINTMENT_REVIEW_ENABLED",
    "WHATSAPP_AUTOMATION_MODE",
  ];
  const savedEnvironment = Object.fromEntries(
    environmentKeys.map((key) => [key, process.env[key]]),
  );

  Object.assign(process.env, {
    YCLOUD_API_KEY: "ycloud-key",
    YCLOUD_WEBHOOK_SECRET: "webhook-secret",
    GOOGLE_SHEETS_WEBHOOK_URL:
      "https://sheets.example.test/webhook",
    GOOGLE_SHEETS_WEBHOOK_SECRET: "sheets-secret",
    OPENAI_API_KEY: "openai-key",
    WHATSAPP_ALERT_NUMBER: "+5511967743374",
    WHATSAPP_APPOINTMENT_REVIEW_ENABLED: "true",
    WHATSAPP_AUTOMATION_MODE: "active",
  });

  try {
    const response = await webhook(
      new Request("https://example.test/webhook"),
      {},
    );
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.equal(body.openAIConfigured, true);
    assert.equal(body.reviewAlertConfigured, true);
    assert.equal(body.appointmentReviewEnabled, true);
    assert.equal(body.automationMode, "active");
    assert.equal(body.contactPreferencesGuard, "active");
    assert.equal(
      body.leadDeliveryRetry,
      "single_idempotent_transient",
    );
    assert.equal(body.leadDeliveryFallback, "acquisition_only");
    assert.equal(
      body.leadFailureEmailAlert,
      "required_after_retries",
    );
  } finally {
    for (const [key, value] of Object.entries(savedEnvironment)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  }
});

test("urgent webhook alerts Daniel and never sends to the patient", async () => {
  const environmentKeys = [
    "YCLOUD_WEBHOOK_SECRET",
    "YCLOUD_API_KEY",
    "GOOGLE_SHEETS_WEBHOOK_URL",
    "GOOGLE_SHEETS_WEBHOOK_SECRET",
    "WHATSAPP_ALERT_NUMBER",
    "YCLOUD_ALERT_TEMPLATE_NAME",
    "YCLOUD_ALERT_TEMPLATE_LANGUAGE",
    "OPENAI_API_KEY",
    "WHATSAPP_AUTOMATION_MODE",
  ];
  const savedEnvironment = Object.fromEntries(
    environmentKeys.map((key) => [key, process.env[key]]),
  );
  const originalFetch = globalThis.fetch;
  const originalLog = console.log;
  const requests = [];

  process.env.YCLOUD_WEBHOOK_SECRET = "webhook-secret";
  process.env.YCLOUD_API_KEY = "ycloud-key";
  process.env.GOOGLE_SHEETS_WEBHOOK_URL =
    "https://sheets.example.test/webhook";
  process.env.GOOGLE_SHEETS_WEBHOOK_SECRET = "sheets-secret";
  process.env.WHATSAPP_ALERT_NUMBER = "+5511967743374";
  process.env.YCLOUD_ALERT_TEMPLATE_NAME =
    "alerta_revisao_liv_v1";
  process.env.YCLOUD_ALERT_TEMPLATE_LANGUAGE = "pt_BR";
  process.env.WHATSAPP_AUTOMATION_MODE = "shadow";
  delete process.env.OPENAI_API_KEY;
  console.log = () => {};
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options });

    if (url === process.env.GOOGLE_SHEETS_WEBHOOK_URL) {
      return new Response('{"ok":true}', { status: 200 });
    }

    if (url === "https://api.ycloud.com/v2/whatsapp/messages") {
      return new Response('{"status":"accepted"}', { status: 200 });
    }

    throw new Error("unexpected destination");
  };

  try {
    const payload = {
      id: "urgent-event",
      type: "whatsapp.inbound_message.received",
      whatsappInboundMessage: {
        id: "urgent-message",
        from: "+5511900000000",
        to: "+5511961957144",
        type: "text",
        customerProfile: { name: "Maria Silva" },
        text: { body: "Estou com falta de ar e dor no peito" },
      },
    };
    const rawBody = JSON.stringify(payload);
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
    const responseBody = await response.json();

    assert.equal(response.status, 200);
    assert.equal(responseBody.automation.route, "human_review");
    assert.equal(responseBody.automation.replyCode, "ALERT-URG-01");
    assert.equal(responseBody.reviewAlertQueued, true);
    assert.equal(requests.length, 7);
    assert.equal(
      requests[0].url,
      process.env.GOOGLE_SHEETS_WEBHOOK_URL,
    );
    assert.equal(
      requests[1].url,
      process.env.GOOGLE_SHEETS_WEBHOOK_URL,
    );
    assert.equal(
      JSON.parse(requests[1].options.body).action,
      "get_conversation_context",
    );
    assert.equal(
      requests[2].url,
      process.env.GOOGLE_SHEETS_WEBHOOK_URL,
    );
    assert.equal(
      JSON.parse(requests[2].options.body).action,
      "get_bot_knowledge_context",
    );
    assert.equal(
      requests[3].url,
      process.env.GOOGLE_SHEETS_WEBHOOK_URL,
    );
    assert.equal(
      JSON.parse(requests[3].options.body).action,
      "record_patient_commitment",
    );
    assert.equal(
      requests[4].url,
      process.env.GOOGLE_SHEETS_WEBHOOK_URL,
    );
    assert.equal(
      JSON.parse(requests[4].options.body).action,
      "send_review_alert_email",
    );
    assert.equal(
      requests[5].url,
      "https://api.ycloud.com/v2/whatsapp/messages",
    );

    const alertBody = JSON.parse(requests[5].options.body);
    assert.equal(alertBody.from, "+5511961957144");
    assert.equal(alertBody.to, process.env.WHATSAPP_ALERT_NUMBER);
    assert.notEqual(alertBody.to, payload.whatsappInboundMessage.from);
    assert.equal(
      JSON.parse(requests[6].options.body).action,
      "record_operational_event",
    );
    assert.equal(
      JSON.parse(requests[6].options.body).event.type,
      "human_handoff_queued",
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

test("image webhook acknowledges the photo as Bruna and keeps human review", async () => {
  const environmentKeys = [
    "YCLOUD_WEBHOOK_SECRET",
    "YCLOUD_API_KEY",
    "GOOGLE_SHEETS_WEBHOOK_URL",
    "GOOGLE_SHEETS_WEBHOOK_SECRET",
    "WHATSAPP_ALERT_NUMBER",
    "YCLOUD_ALERT_TEMPLATE_NAME",
    "YCLOUD_ALERT_TEMPLATE_LANGUAGE",
    "OPENAI_API_KEY",
    "WHATSAPP_AUTOMATION_MODE",
    "WHATSAPP_HUMAN_REPLY_GUARD_MS",
  ];
  const savedEnvironment = Object.fromEntries(
    environmentKeys.map((key) => [key, process.env[key]]),
  );
  const originalFetch = globalThis.fetch;
  const originalLog = console.log;
  const requests = [];

  process.env.YCLOUD_WEBHOOK_SECRET = "webhook-secret";
  process.env.YCLOUD_API_KEY = "ycloud-key";
  process.env.GOOGLE_SHEETS_WEBHOOK_URL =
    "https://sheets.example.test/webhook";
  process.env.GOOGLE_SHEETS_WEBHOOK_SECRET = "sheets-secret";
  process.env.WHATSAPP_ALERT_NUMBER = "+5511967743374";
  process.env.YCLOUD_ALERT_TEMPLATE_NAME =
    "alerta_revisao_liv_v1";
  process.env.YCLOUD_ALERT_TEMPLATE_LANGUAGE = "pt_BR";
  process.env.WHATSAPP_AUTOMATION_MODE = "active";
  process.env.WHATSAPP_HUMAN_REPLY_GUARD_MS = "500";
  delete process.env.OPENAI_API_KEY;
  console.log = () => {};
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options });

    if (url === process.env.GOOGLE_SHEETS_WEBHOOK_URL) {
      if (JSON.parse(options.body).action === "get_patient_relationship") {
        return Response.json({ ok: true, relationship: { contactPreferenceChecked: true, neverBotReply: false } });
      }
      return new Response('{"ok":true}', { status: 200 });
    }

    if (url === "https://api.ycloud.com/v2/whatsapp/messages") {
      return new Response('{"status":"accepted"}', { status: 200 });
    }

    throw new Error("unexpected destination");
  };

  try {
    const payload = {
      id: "patient-image-event",
      type: "whatsapp.inbound_message.received",
      whatsappInboundMessage: {
        id: "patient-image-message",
        from: "+5511900000001",
        to: "+5511961957144",
        type: "image",
        customerProfile: { name: "Mariana Silva" },
        image: { id: "image-01", mimeType: "image/jpeg" },
      },
    };
    const rawBody = JSON.stringify(payload);
    const timestamp = "1721908801";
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
    const responseBody = await response.json();
    const ycloudBodies = requests
      .filter(
        (request) =>
          request.url ===
          "https://api.ycloud.com/v2/whatsapp/messages",
      )
      .map((request) => JSON.parse(request.options.body));
    const patientReply = ycloudBodies.find(
      (body) =>
        body.type === "text" &&
        body.to === payload.whatsappInboundMessage.from,
    );

    assert.equal(response.status, 200);
    assert.equal(responseBody.automation.route, "human_review");
    assert.equal(responseBody.reviewAlertQueued, true);
    assert.equal(responseBody.imageAcknowledgementQueued, true);
    assert.equal(
      responseBody.imageAcknowledgementSent,
      true,
      JSON.stringify(responseBody),
    );
    assert.ok(patientReply);
    assert.match(
      patientReply.text.body,
      /Eu sou a Bruna, assistente da Clínica LIV Faria Lima/,
    );
    assert.match(
      patientReply.text.body,
      /Obrigada por compartilhar sua foto e confiar na gente/i,
    );
    assert.doesNotMatch(
      patientReply.text.body,
      /boas abordagens que podem ajudar a tratar/i,
    );
    assert.match(
      patientReply.text.body,
      /Vou mostrar a foto à Dra\. Amanda/i,
    );
    assert.match(patientReply.text.body, /respeitando suas características/i);
    assert.doesNotMatch(
      patientReply.text.body,
      /momento pessoal|sem concluir diagnóstico|apenas pela imagem/i,
    );
    assert.ok(
      ycloudBodies.some(
        (body) =>
          body.type === "template" &&
          body.to === process.env.WHATSAPP_ALERT_NUMBER,
      ),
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

test("delivery review must have a sent or previously accepted email receipt", async()=>{
  for(const [payload,status] of [
    [{ok:true},"failed"],[{ok:true,sent:false},"failed"],[{ok:true,sent:true},"completed"],
    [{ok:true,sent:false,duplicate:true},"completed"],[{ok:true,sent:true,duplicate:true},"failed"],
  ]){
    const result=await sendReviewAlertEmailCopy({...INPUT,requireReceipt:true},{
      env:{GOOGLE_SHEETS_WEBHOOK_URL:"https://example.test",GOOGLE_SHEETS_WEBHOOK_SECRET:"synthetic"},
      fetchImpl:async()=>Response.json(payload),
    });
    assert.equal(result.status,status);
  }
});

test("Chrome review is opt-in, never an instruction to resend ambiguous deliveries", () => {
  for (const [issue, night, webFallback, allowed] of [
    ["rejected_403",false,"review_in_chrome",true],
    ["rejected_403",true,"review_in_chrome",false],
    ["uncertain",false,"review_in_chrome",false],
    ["rejected_403",false,"manual_review",false],
    ["rejected_403",false,undefined,false],
  ]) {
    const alert = deliveryReviewInput({eventId:"synthetic",phone:INPUT.patientPhone,issue,night,webFallback});
    assert.equal(alert.messageText.includes("WhatsApp Web"),allowed);
    assert.equal(alert.requireReceipt,true);
    assert.equal(alert.eventId,night?"synthetic-extreme-night-morning":"delivery-synthetic");
    if (allowed) assert.match(alert.messageText,/Chrome.*fila.*conversa/);
  }
});

test("recibo 1712 · rotina com recibo de e-mail não gasta saldo da YCloud", async () => {
  const seen = [];
  const env = {YCLOUD_API_KEY:"synthetic",WHATSAPP_ALERT_NUMBER:"+5511900000033",GOOGLE_SHEETS_WEBHOOK_URL:"https://example.test/sheets",GOOGLE_SHEETS_WEBHOOK_SECRET:"synthetic"};
  const result = await sendYCloudReviewAlert(INPUT,{env,fetchImpl:async url=>{
    seen.push(url);
    return Response.json({ok:true,sent:true});
  }});
  assert.deepEqual(seen,[env.GOOGLE_SHEETS_WEBHOOK_URL]);
  assert.equal(result.emailStatus,"completed");
});
