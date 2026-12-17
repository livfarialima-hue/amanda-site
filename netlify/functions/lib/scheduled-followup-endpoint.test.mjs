import assert from "node:assert/strict";
import test from "node:test";
import {
  canReuseFirstFollowupSemanticReview,
  getScheduledFollowupHealth,
  handleScheduledFollowup as endpoint,
  isAutomaticTemplateFollowupEligible,
  isSimpleUnansweredProcedureInterestFollowup,
  isScheduledFollowupWindow,
} from "../scheduled-followup.mjs";

const SECRET = "shared-secret";
const PAYLOAD = {
  planId: "2026-08-03|+5511999999999|out-1|1",
  patientPhone: "+5511999999999",
  body: "Olá! Fiquei à disposição para continuar sua pesquisa.",
  humanApproved: true,
  followupStage: 1,
  contextAnchorMessageId: "out-1",
  recentConversation: [
    {
      direction: "IN",
      at: "2026-08-02T11:00:00-03:00",
      messageId: "in-1",
      text: "Gostaria de entender melhor a avaliação.",
    },
    {
      direction: "OUT",
      at: "2026-08-02T11:02:00-03:00",
      messageId: "out-1",
      text: "Claro. Posso explicar como funciona.",
    },
  ],
};

const SIMPLE_INTEREST_PAYLOAD = {
  planId: "simple-interest-plan",
  sourceRevision: ["opp", "3", "ev"],
  patientPhone: "+5511999990002",
  body:
    "Olá! Queria retomar nossa conversa sobre cervicoplastia (lifting cervical). Ficou alguma dúvida que eu possa esclarecer para você? Se preferir, também posso explicar como funciona a avaliação com a Dra. Amanda, para você entender esse próximo passo com calma.",
  humanApproved: false,
  deliveryMode: "text",
  followupStage: 1,
  contextAnchorMessageId: "out-simple-1",
  recentConversation: [
    {
      direction: "IN",
      at: "2026-09-01T09:00:00-03:00",
      messageId: "in-simple-1",
      text:
        "Olá! Quero saber sobre lifting cervical com a Dra. Amanda. Ref. TESTE-CERVICAL",
    },
    {
      direction: "OUT",
      at: "2026-09-01T09:02:00-03:00",
      messageId: "out-simple-1",
      text:
        "Olá! Eu sou a Bruna, concierge da Clínica LIV. Posso te orientar sobre cervicoplastia (lifting cervical). O que você gostaria de entender primeiro?",
    },
  ],
};

const AUTOMATIC_TEMPLATE_PAYLOAD = {
  ...SIMPLE_INTEREST_PAYLOAD,
  planId: "automatic-template-plan",
  automaticTemplate: true,
  deliveryMode: "template",
};

function request(body = PAYLOAD, secret = SECRET) {
  return new Request(
    "https://example.test/.netlify/functions/scheduled-followup",
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-liv-secret": secret,
      },
      body: JSON.stringify(body),
    },
  );
}

function healthRequest(secret = SECRET) {
  return new Request(
    "https://example.test/.netlify/functions/scheduled-followup",
    {
      method: "GET",
      headers: { "x-liv-secret": secret },
    },
  );
}

const AUTOMATIC_TEMPLATE_ENV = {
  GOOGLE_SHEETS_WEBHOOK_SECRET: SECRET,
  YCLOUD_API_KEY: "key",
  YCLOUD_FOLLOWUP_TEMPLATE_NAME: "retomada_manual_bruna_v1",
  YCLOUD_FOLLOWUP_TEMPLATE_LANGUAGE: "pt_BR",
  WHATSAPP_SCHEDULED_FOLLOWUPS_ENABLED: "true",
  WHATSAPP_AUTOMATIC_FOLLOWUP_TEMPLATES_ENABLED: "true",
  WHATSAPP_AUTOMATION_MODE: "active",
};

test("authenticated health check reports only non-sensitive readiness flags", async () => {
  const legacyBirthdayFlags = getScheduledFollowupHealth({ ...AUTOMATIC_TEMPLATE_ENV, WHATSAPP_BIRTHDAY_CARE_ENABLED: "true", YCLOUD_BIRTHDAY_TEMPLATE_NAME: "synthetic_birthday" });
  assert.equal(legacyBirthdayFlags.birthdayEnabled, false);
  assert.equal(legacyBirthdayFlags.birthdayDeliveryMode, "manual_daily_reminder");
  const direct = getScheduledFollowupHealth(
    AUTOMATIC_TEMPLATE_ENV,
  );
  assert.equal(direct.automaticTemplateEnabled, true);
  assert.equal(direct.templateConfigured, true);
  assert.equal(direct.patientSideEffectsAllowed, true);

  const response = await handleScheduledFollowup(healthRequest(), {
    env: AUTOMATIC_TEMPLATE_ENV,
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(body, direct);
  assert.equal(body.YCLOUD_API_KEY, undefined);
  assert.equal(body.GOOGLE_SHEETS_WEBHOOK_SECRET, undefined);

  const unauthorized = await handleScheduledFollowup(
    healthRequest("wrong-secret"),
    { env: AUTOMATIC_TEMPLATE_ENV },
  );
  assert.equal(unauthorized.status, 401);
});

test("automatic template follow-up requires both switches and the exact safe corridor", async () => {
  const now = new Date("2026-09-02T10:30:00-03:00");
  assert.equal(
    isAutomaticTemplateFollowupEligible(
      AUTOMATIC_TEMPLATE_PAYLOAD,
      AUTOMATIC_TEMPLATE_ENV,
      now,
    ),
    true,
  );
  assert.equal(
    isAutomaticTemplateFollowupEligible(
      AUTOMATIC_TEMPLATE_PAYLOAD,
      {
        ...AUTOMATIC_TEMPLATE_ENV,
        WHATSAPP_AUTOMATIC_FOLLOWUP_TEMPLATES_ENABLED: "false",
      },
      now,
    ),
    false,
  );
  assert.equal(
    isAutomaticTemplateFollowupEligible(
      AUTOMATIC_TEMPLATE_PAYLOAD,
      AUTOMATIC_TEMPLATE_ENV,
      new Date("2026-09-02T09:01:59-03:00"),
    ),
    false,
  );
  assert.equal(
    isAutomaticTemplateFollowupEligible(
      AUTOMATIC_TEMPLATE_PAYLOAD,
      AUTOMATIC_TEMPLATE_ENV,
      new Date("2026-09-03T09:02:01-03:00"),
    ),
    false,
  );

  const unsafeVariants = [
    {
      ...AUTOMATIC_TEMPLATE_PAYLOAD,
      body: AUTOMATIC_TEMPLATE_PAYLOAD.body + " Posso te ligar?",
    },
    {
      ...AUTOMATIC_TEMPLATE_PAYLOAD,
      recentConversation: [
        ...AUTOMATIC_TEMPLATE_PAYLOAD.recentConversation,
        {
          direction: "IN",
          at: "2026-09-01T09:10:00-03:00",
          messageId: "new-inbound",
          text: "Tenho uma nova dúvida.",
        },
      ],
    },
    {
      ...AUTOMATIC_TEMPLATE_PAYLOAD,
      recentConversation:
        AUTOMATIC_TEMPLATE_PAYLOAD.recentConversation.map(
          (turn, index) => index === 0
            ? { ...turn, text: "Qual é o preço da cervicoplastia?" }
            : turn,
        ),
    },
  ];
  unsafeVariants.forEach((payload) => {
    assert.equal(
      isAutomaticTemplateFollowupEligible(
        payload,
        AUTOMATIC_TEMPLATE_ENV,
        now,
      ),
      false,
    );
  });
});

test("automatic template follow-up sends without human approval only after 24 hours", async () => {
  const templateSends = [];
  const turns = [];
  let semanticReviews = 0;
  const response = await handleScheduledFollowup(
    request(AUTOMATIC_TEMPLATE_PAYLOAD),
    {
      env: AUTOMATIC_TEMPLATE_ENV,
      now: new Date("2026-09-02T10:30:00-03:00"),
      getBusinessNumberImpl: async () => "+5511961957144",
      reviewScheduledFollowupContextImpl: async () => {
        semanticReviews += 1;
        return { status: "completed", allowed: false };
      },
      sendYCloudPatientTextImpl: async () => {
        assert.fail("automatic template must not use free-form text");
      },
      sendYCloudPatientFollowupTemplateImpl: async (message) => {
        templateSends.push(message);
        return { status: "completed", providerMessageKey: "hashed", httpStatus: 200 };
      },
      appendConversationTurnImpl: async (turn) => {
        turns.push(turn);
        return { status: "completed" };
      },
    },
  );
  const result = await response.json();

  assert.equal(response.status, 200);
  assert.equal(result.sent, true);
  assert.equal(
    result.semanticReview,
    "deterministic_simple_unanswered_interest",
  );
  assert.equal(semanticReviews, 0);
  assert.equal(templateSends.length, 1);
  assert.equal(templateSends[0].body, AUTOMATIC_TEMPLATE_PAYLOAD.body);
  assert.match(turns[0].text, /Retomando nosso contato/);
});

test("automatic template request fails closed when either authorization flag is absent", async () => {
  const now = new Date("2026-09-02T10:30:00-03:00");
  const disabled = await handleScheduledFollowup(
    request(AUTOMATIC_TEMPLATE_PAYLOAD),
    {
      env: {
        ...AUTOMATIC_TEMPLATE_ENV,
        WHATSAPP_AUTOMATIC_FOLLOWUP_TEMPLATES_ENABLED: "false",
      },
      now,
    },
  );
  assert.equal(disabled.status, 503);
  assert.equal(
    (await disabled.json()).error,
    "automatic_template_followups_disabled",
  );

  const unmarked = await handleScheduledFollowup(
    request({
      ...AUTOMATIC_TEMPLATE_PAYLOAD,
      automaticTemplate: false,
    }),
    { env: AUTOMATIC_TEMPLATE_ENV, now },
  );
  assert.equal(unmarked.status, 409);
  assert.equal(
    (await unmarked.json()).error,
    "template_requires_human_approval",
  );
});

test("scheduled follow-up stays disabled until explicitly enabled", async () => {
  const response = await handleScheduledFollowup(request(), {
    env: {
      GOOGLE_SHEETS_WEBHOOK_SECRET: SECRET,
      YCLOUD_API_KEY: "key",
    },
    now: new Date("2026-08-03T10:30:00-03:00"),
  });

  assert.equal(response.status, 503);
  assert.equal(
    (await response.json()).error,
    "scheduled_followups_disabled",
  );
});

test("scheduled follow-up sends and records the Bruna turn", async () => {
  const sent = [];
  const turns = [];
  let semanticReviews = 0;
  const response = await handleScheduledFollowup(request(), {
    env: {
      GOOGLE_SHEETS_WEBHOOK_SECRET: SECRET,
      YCLOUD_API_KEY: "key",
      WHATSAPP_SCHEDULED_FOLLOWUPS_ENABLED: "true",
      WHATSAPP_AUTOMATION_MODE: "active",
    },
    now: new Date("2026-08-03T10:30:00-03:00"),
    getBusinessNumberImpl: async () => "+5511961957144",
    reviewScheduledFollowupContextImpl: async (payload) => {
      semanticReviews += 1;
      assert.equal(payload.body, PAYLOAD.body);
      assert.equal(payload.recentConversation.length, 2);
      return {
        status: "completed",
        allowed: true,
        reasonCode: "context_aligned",
      };
    },
    sendYCloudPatientTextImpl: async (payload) => {
      sent.push(payload);
      return {
        status: "completed",
        providerMessageKey: "hashed", httpStatus: 200,
        errorCode: "none",
      };
    },
    appendConversationTurnImpl: async (turn) => {
      turns.push(turn);
      return { status: "completed" };
    },
  });

  assert.equal(response.status, 200);
  assert.equal((await response.json()).sent, true);
  assert.equal(semanticReviews, 1);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].body, PAYLOAD.body);
  assert.equal(turns.length, 1);
  assert.equal(turns[0].role, "assistant");
  assert.equal(turns[0].source, "bruna");
});

test("missing sender or YCloud key blocks before paid semantic review", async () => {
  for (const missing of ["sender", "api_key"]) {
    let semanticReviews = 0;
    let sends = 0;
    let recordedTurns = 0;
    const response = await handleScheduledFollowup(request(), {
      env: {
        GOOGLE_SHEETS_WEBHOOK_SECRET: SECRET,
        YCLOUD_API_KEY: missing === "api_key" ? "" : "synthetic-key",
        WHATSAPP_SCHEDULED_FOLLOWUPS_ENABLED: "true",
        WHATSAPP_AUTOMATION_MODE: "active",
      },
      now: new Date("2026-08-03T10:30:00-03:00"),
      getBusinessNumberImpl: async () => missing === "sender" ? "" : "+5511999990001",
      reviewScheduledFollowupContextImpl: async () => {
        semanticReviews += 1;
        return { status: "completed", allowed: true, reasonCode: "context_aligned" };
      },
      sendYCloudPatientTextImpl: async () => {
        sends += 1;
        return { status: "completed", providerMessageKey: "hashed" };
      },
      appendConversationTurnImpl: async () => { recordedTurns += 1; },
    });

    assert.equal(response.status, 503, missing);
    assert.deepEqual(await response.json(), { ok: false, sent: false, error: "configuration_missing" }, missing);
    assert.equal(semanticReviews, 0, missing);
    assert.equal(sends, 0, missing);
    assert.equal(recordedTurns, 0, missing);
  }
});

test("simple unanswered procedure interest has a deterministic low-risk path", async () => {
  assert.equal(
    isSimpleUnansweredProcedureInterestFollowup(
      SIMPLE_INTEREST_PAYLOAD,
    ),
    true,
  );
  assert.equal(
    isSimpleUnansweredProcedureInterestFollowup({
      ...SIMPLE_INTEREST_PAYLOAD,
      recentConversation: [
        ...SIMPLE_INTEREST_PAYLOAD.recentConversation,
        {
          direction: "IN",
          at: "2026-09-01T09:10:00-03:00",
          messageId: "in-clinical-2",
          text: "Estou com dor e queria saber se é urgente.",
        },
      ],
    }),
    false,
  );
  assert.equal(
    isSimpleUnansweredProcedureInterestFollowup({
      ...SIMPLE_INTEREST_PAYLOAD,
      recentConversation: [
        SIMPLE_INTEREST_PAYLOAD.recentConversation[0],
        {
          ...SIMPLE_INTEREST_PAYLOAD.recentConversation[1],
          text:
            "Olá! Eu sou a Bruna, concierge da Clínica LIV. " +
            "Posso te orientar sobre cervicoplastia (lifting cervical). " +
            "Também posso falar de outros assuntos. O que você gostaria de entender primeiro?",
        },
      ],
    }),
    false,
  );
  assert.equal(
    isSimpleUnansweredProcedureInterestFollowup({
      ...SIMPLE_INTEREST_PAYLOAD,
      recentConversation: [
        {
          ...SIMPLE_INTEREST_PAYLOAD.recentConversation[0],
          text:
            "Olá! Quero saber sobre lifting cervical com a Dra. Amanda porque notei um nódulo.",
        },
        SIMPLE_INTEREST_PAYLOAD.recentConversation[1],
      ],
    }),
    false,
  );
  assert.equal(
    isSimpleUnansweredProcedureInterestFollowup({
      ...SIMPLE_INTEREST_PAYLOAD,
      body:
        SIMPLE_INTEREST_PAYLOAD.body +
        " Pelo que você contou, parece simples.",
    }),
    false,
  );

  let semanticReviews = 0;
  let sends = 0;
  const response = await handleScheduledFollowup(
    request(SIMPLE_INTEREST_PAYLOAD),
    {
      env: {
        GOOGLE_SHEETS_WEBHOOK_SECRET: SECRET,
        YCLOUD_API_KEY: "key",
        WHATSAPP_SCHEDULED_FOLLOWUPS_ENABLED: "true",
        WHATSAPP_AUTOMATION_MODE: "active",
      },
      now: new Date("2026-09-01T10:30:00-03:00"),
      reviewScheduledFollowupContextImpl: async () => {
        semanticReviews += 1;
        return {
          status: "completed",
          allowed: false,
          reasonCode: "sensitive_or_clinical_context",
        };
      },
      getBusinessNumberImpl: async () => "+5511961957144",
      sendYCloudPatientTextImpl: async () => {
        sends += 1;
        return { status: "completed", providerMessageKey: "hashed" };
      },
      appendConversationTurnImpl: async () => ({
        status: "completed",
      }),
    },
  );
  const result = await response.json();

  assert.equal(response.status, 200);
  assert.equal(result.sent, true);
  assert.equal(
    result.semanticReview,
    "deterministic_simple_unanswered_interest",
  );
  assert.equal(semanticReviews, 0);
  assert.equal(sends, 1);
});

test("scheduled follow-up cancels before semantic review when the latest inbound is a sales pitch", async () => {
  let semanticReviews = 0;
  let businessNumberReads = 0;
  let sends = 0;
  const response = await handleScheduledFollowup(
    request({
      ...PAYLOAD,
      planId: "commercial-context-plan",
      recentConversation: [
        ...PAYLOAD.recentConversation,
        {
          direction: "IN",
          at: "2026-08-03T10:00:00-03:00",
          messageId: "commercial-inbound",
          text: [
            "Sou a Daniela, da The Baysse.",
            "Ajudamos clínicas a venderem mais usando os contatos do WhatsApp.",
            "Você teria 10 minutos para uma reunião com nosso analista?",
          ].join(" "),
        },
      ],
    }),
    {
      env: {
        GOOGLE_SHEETS_WEBHOOK_SECRET: SECRET,
        YCLOUD_API_KEY: "key",
        WHATSAPP_SCHEDULED_FOLLOWUPS_ENABLED: "true",
        WHATSAPP_AUTOMATION_MODE: "active",
      },
      now: new Date("2026-08-03T10:30:00-03:00"),
      reviewScheduledFollowupContextImpl: async () => {
        semanticReviews += 1;
        return {
          status: "completed",
          allowed: true,
          reasonCode: "context_aligned",
        };
      },
      getBusinessNumberImpl: async () => {
        businessNumberReads += 1;
        return "+5511961957144";
      },
      sendYCloudPatientTextImpl: async () => {
        sends += 1;
        return { status: "completed", providerMessageKey: "hashed" };
      },
    },
  );

  assert.equal(response.status, 409);
  assert.deepEqual(await response.json(), {
    ok: false,
    sent: false,
    error: "semantic_context_review_required",
    semanticReason: "conversation_changed",
    ignoreReason: "commercial_solicitation_or_partnership",
  });
  assert.equal(semanticReviews, 0);
  assert.equal(businessNumberReads, 0);
  assert.equal(sends, 0);
});

test("an old conversation approved by the team uses the configured WhatsApp template", async () => {
  const templateSends = [];
  const turns = [];
  const payload = {
    ...PAYLOAD,
    planId: "old-approved-plan",
    deliveryMode: "template",
    recentConversation: PAYLOAD.recentConversation.map((turn) => ({
      ...turn,
      at: turn.direction === "IN"
        ? "2026-07-30T11:00:00-03:00"
        : "2026-07-30T11:02:00-03:00",
    })),
  };
  const response = await handleScheduledFollowup(request(payload), {
    env: {
      GOOGLE_SHEETS_WEBHOOK_SECRET: SECRET,
      YCLOUD_API_KEY: "key",
      YCLOUD_FOLLOWUP_TEMPLATE_NAME: "retomada_manual_bruna_v1",
      YCLOUD_FOLLOWUP_TEMPLATE_LANGUAGE: "pt_BR",
      WHATSAPP_SCHEDULED_FOLLOWUPS_ENABLED: "true",
      WHATSAPP_AUTOMATION_MODE: "active",
    },
    now: new Date("2026-08-03T10:30:00-03:00"),
    getBusinessNumberImpl: async () => "+5511961957144",
    reviewScheduledFollowupContextImpl: async () => ({
      status: "completed",
      allowed: true,
      reasonCode: "context_aligned",
    }),
    sendYCloudPatientTextImpl: async () => {
      assert.fail("old conversations must not use free-form text");
    },
    sendYCloudPatientFollowupTemplateImpl: async (message) => {
      templateSends.push(message);
      return {
        status: "completed",
        providerMessageKey: "hashed", httpStatus: 200,
        errorCode: "none",
      };
    },
    appendConversationTurnImpl: async (turn) => {
      turns.push(turn);
      return { status: "completed" };
    },
  });

  assert.equal(response.status, 200);
  assert.equal(templateSends.length, 1);
  assert.equal(templateSends[0].body, PAYLOAD.body);
  assert.match(
    turns[0].text,
    /^Retomando nosso contato pela Clínica LIV:/,
  );
  assert.match(turns[0].text, /não receber novas mensagens/);
});

test("an old approval fails closed until the follow-up template is configured", async () => {
  let semanticReviews = 0;
  const payload = {
    ...PAYLOAD,
    planId: "old-plan-without-template",
    deliveryMode: "template",
    recentConversation: PAYLOAD.recentConversation.map((turn) => ({
      ...turn,
      at: "2026-07-30T11:00:00-03:00",
    })),
  };
  const response = await handleScheduledFollowup(request(payload), {
    env: {
      GOOGLE_SHEETS_WEBHOOK_SECRET: SECRET,
      YCLOUD_API_KEY: "key",
      WHATSAPP_SCHEDULED_FOLLOWUPS_ENABLED: "true",
      WHATSAPP_AUTOMATION_MODE: "active",
    },
    now: new Date("2026-08-03T10:30:00-03:00"),
    getBusinessNumberImpl: async () => "+5511961957144",
    reviewScheduledFollowupContextImpl: async () => {
      semanticReviews += 1;
      return { status: "completed", allowed: true, reasonCode: "context_aligned" };
    },
    sendYCloudPatientFollowupTemplateImpl: async () => assert.fail("missing template must not send"),
    appendConversationTurnImpl: async () => assert.fail("missing template must not record a sent turn"),
  });

  assert.equal(response.status, 503);
  assert.equal(
    (await response.json()).error,
    "followup_template_missing",
  );
  assert.equal(semanticReviews, 0);
});

test("approved second follow-up reuses the first review when nobody spoke later", async () => {
  const firstFollowupId = "scheduled-followup-first-plan";
  let semanticReviews = 0;
  let sends = 0;
  const payload = {
    ...PAYLOAD,
    planId: "second-plan",
    deliveryMode: "template",
    followupStage: 2,
    contextAnchorMessageId: firstFollowupId,
    recentConversation: [
      PAYLOAD.recentConversation[0],
      {
        direction: "OUT",
        at: "2026-08-24T10:00:00-03:00",
        messageId: firstFollowupId,
        text: "Oi! Queria retomar nossa conversa sobre a avaliação.",
      },
    ],
  };

  assert.equal(
    canReuseFirstFollowupSemanticReview(payload),
    true,
  );
  assert.equal(
    canReuseFirstFollowupSemanticReview({
      ...payload,
      recentConversation: payload.recentConversation.map(
        (turn, index) => index === 1
          ? { ...turn, at: "2026-08-23T14:00:00-03:00" }
          : turn,
      ),
    }),
    false,
  );

  const response = await handleScheduledFollowup(request(payload), {
    env: {
      GOOGLE_SHEETS_WEBHOOK_SECRET: SECRET,
      YCLOUD_API_KEY: "key",
      YCLOUD_FOLLOWUP_TEMPLATE_NAME: "retomada_manual_bruna_v1",
      WHATSAPP_SCHEDULED_FOLLOWUPS_ENABLED: "true",
      WHATSAPP_AUTOMATION_MODE: "active",
    },
    now: new Date("2026-08-27T10:30:00-03:00"),
    reviewScheduledFollowupContextImpl: async () => {
      semanticReviews += 1;
      return {
        status: "completed",
        allowed: false,
        reasonCode: "conversation_changed",
      };
    },
    getBusinessNumberImpl: async () => "+5511961957144",
    sendYCloudPatientFollowupTemplateImpl: async () => {
      sends += 1;
      return {
        status: "completed",
        providerMessageKey: "hashed", httpStatus: 200,
        errorCode: "none",
      };
    },
    appendConversationTurnImpl: async () => ({
      status: "completed",
    }),
  });

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    ok: true,
    sent: true,
    semanticReview: "reused_after_no_intervening_turn",
  });
  assert.equal(semanticReviews, 0);
  assert.equal(sends, 1);
});

test("patient pause stops follow-up locally; other activity requires a fresh review", async () => {
  const firstFollowupId = "scheduled-followup-first-plan";
  const laterTurns = [
    {
      direction: "IN",
      at: "2026-08-03T11:00:00-03:00",
      messageId: "patient-reply",
      text: "Vou pensar e depois retorno.",
    },
    {
      direction: "OUT",
      at: "2026-08-03T11:00:00-03:00",
      messageId: "human-reply",
      text: "Vou confirmar uma informação com a equipe.",
    },
  ];

  for (const laterTurn of laterTurns) {
    let semanticReviews = 0;
    let sends = 0;
    const payload = {
      ...PAYLOAD,
      planId: `second-plan-${laterTurn.direction}`,
      deliveryMode: "template",
      followupStage: 2,
      contextAnchorMessageId: firstFollowupId,
      recentConversation: [
        PAYLOAD.recentConversation[0],
        {
          direction: "OUT",
          at: "2026-08-24T10:00:00-03:00",
          messageId: firstFollowupId,
          text: "Oi! Queria retomar nossa conversa sobre a avaliação.",
        },
        laterTurn,
      ],
    };

    assert.equal(
      canReuseFirstFollowupSemanticReview(payload),
      false,
    );

    const response = await handleScheduledFollowup(request(payload), {
      env: {
        GOOGLE_SHEETS_WEBHOOK_SECRET: SECRET,
        YCLOUD_API_KEY: "key",
        YCLOUD_FOLLOWUP_TEMPLATE_NAME: "retomada_manual_bruna_v1",
        WHATSAPP_SCHEDULED_FOLLOWUPS_ENABLED: "true",
        WHATSAPP_AUTOMATION_MODE: "active",
      },
      now: new Date("2026-08-27T10:30:00-03:00"),
      getBusinessNumberImpl: async () => "+5511999990001",
      reviewScheduledFollowupContextImpl: async () => {
        semanticReviews += 1;
        return {
          status: "completed",
          allowed: false,
          reasonCode: "conversation_changed",
        };
      },
      sendYCloudPatientTextImpl: async () => {
        sends += 1;
        return { status: "completed", providerMessageKey: "hashed" };
      },
    });

    assert.equal(response.status, 409);
    assert.equal(semanticReviews, laterTurn.direction === "IN" ? 0 : 1);
    assert.equal(sends, 0);
  }
});

test("scheduled follow-up is blocked when semantic review finds changed context", async () => {
  let sends = 0;
  let businessNumberReads = 0;
  const response = await handleScheduledFollowup(request(), {
    env: {
      GOOGLE_SHEETS_WEBHOOK_SECRET: SECRET,
      YCLOUD_API_KEY: "key",
      OPENAI_API_KEY: "openai-key",
      WHATSAPP_SCHEDULED_FOLLOWUPS_ENABLED: "true",
      WHATSAPP_AUTOMATION_MODE: "active",
    },
    now: new Date("2026-08-03T10:30:00-03:00"),
    reviewScheduledFollowupContextImpl: async () => ({
      status: "completed",
      allowed: false,
      reasonCode: "patient_paused",
    }),
    getBusinessNumberImpl: async () => {
      businessNumberReads += 1;
      return "+5511961957144";
    },
    sendYCloudPatientTextImpl: async () => {
      sends += 1;
      return { status: "completed" };
    },
  });

  assert.equal(response.status, 409);
  assert.deepEqual(await response.json(), {
    ok: false,
    sent: false,
    error: "semantic_context_review_required",
    semanticReason: "patient_paused",
  });
  assert.equal(businessNumberReads, 1);
  assert.equal(sends, 0);
});

test("scheduled follow-up fails closed when semantic review is unavailable", async () => {
  let sends = 0;
  const response = await handleScheduledFollowup(request(), {
    env: {
      GOOGLE_SHEETS_WEBHOOK_SECRET: SECRET,
      YCLOUD_API_KEY: "key",
      WHATSAPP_SCHEDULED_FOLLOWUPS_ENABLED: "true",
      WHATSAPP_AUTOMATION_MODE: "active",
    },
    now: new Date("2026-08-03T10:30:00-03:00"),
    getBusinessNumberImpl: async () => "+5511999990001",
    reviewScheduledFollowupContextImpl: async () => ({
      status: "failed",
      allowed: false,
      errorCode: "timeout",
    }),
    sendYCloudPatientTextImpl: async () => {
      sends += 1;
      return { status: "completed" };
    },
  });

  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), {
    ok: false,
    sent: false,
    error: "semantic_context_review_unavailable",
    semanticReason: "timeout",
  });
  assert.equal(sends, 0);
});

test("scheduled follow-up rejects night sends and invalid secrets", async () => {
  const wrongSecret = await handleScheduledFollowup(
    request(PAYLOAD, "wrong"),
    {
      env: {
        GOOGLE_SHEETS_WEBHOOK_SECRET: SECRET,
        YCLOUD_API_KEY: "key",
        WHATSAPP_SCHEDULED_FOLLOWUPS_ENABLED: "true",
        WHATSAPP_AUTOMATION_MODE: "active",
      },
      now: new Date("2026-08-03T10:30:00-03:00"),
    },
  );
  const night = await handleScheduledFollowup(request(), {
    env: {
      GOOGLE_SHEETS_WEBHOOK_SECRET: SECRET,
      YCLOUD_API_KEY: "key",
      WHATSAPP_SCHEDULED_FOLLOWUPS_ENABLED: "true",
      WHATSAPP_AUTOMATION_MODE: "active",
    },
    now: new Date("2026-08-03T22:00:00-03:00"),
  });

  assert.equal(wrongSecret.status, 401);
  assert.equal(night.status, 409);
  assert.equal(
    isScheduledFollowupWindow(
      new Date("2026-08-03T18:59:00-03:00"),
    ),
    true,
  );
  assert.equal(
    isScheduledFollowupWindow(
      new Date("2026-08-03T19:00:00-03:00"),
    ),
    false,
  );
});

test("the global automation switch blocks a scheduled follow-up", async () => {
  let sends = 0;
  const response = await handleScheduledFollowup(request(), {
    env: {
      GOOGLE_SHEETS_WEBHOOK_SECRET: SECRET,
      YCLOUD_API_KEY: "key",
      WHATSAPP_SCHEDULED_FOLLOWUPS_ENABLED: "true",
      WHATSAPP_AUTOMATION_MODE: "off",
    },
    now: new Date("2026-08-03T10:30:00-03:00"),
    sendYCloudPatientTextImpl: async () => {
      sends += 1;
      return { status: "completed" };
    },
  });

  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), {
    ok: false,
    sent: false,
    error: "automation_inactive",
    automationMode: "off",
  });
  assert.equal(sends, 0);
});

function fixture() {
  const data = new Map();
  return {
    getStoreImpl: () => ({
      get: async key => data.get(key),
      async setJSON(key, value, options) {
        if (options.onlyIfNew && data.has(key)) return { modified: false };
        data.set(key, value);
        return { modified: true };
      },
    }),
    readMarker: async () => ({ status: "completed", found: true, eventId: "event", markedAt: "2026-07-30T11:00:00-03:00" }),
    noHuman: async () => true,
  };
}

function handleScheduledFollowup(req, options) {
  return endpoint(req, { ...fixture(), clock: () => options.now || new Date(),
    checkSheets: async (_, {followup}) => ({status:"completed",data:{
      ok:true,allowed:true,signature:followup.signature,checkedAt:options.now.toISOString(),
    }}), ...options });

}

function scenario(extra = {}) {
  return {
    ...fixture(), env: AUTOMATIC_TEMPLATE_ENV,
    clock: () => new Date("2026-08-03T10:30:00-03:00"),
    getBusinessNumberImpl: async () => "+5511999990001",
    appendConversationTurnImpl: async () => ({}),
    reviewScheduledFollowupContextImpl: async () => ({status:"completed", allowed:true}),
    ...extra,
  };
}

for (const mode of ["accepted","network","timeout","empty","lostReceipt"]) {
  test("marketing receipt protects concurrent requests and retries: " + mode, async () => {
    let sends = 0, reviews = 0;
    const opts = scenario({
      reviewScheduledFollowupContextImpl: async () => {
        reviews++;
        return {status:"completed", allowed:true};
      },
      sendYCloudPatientTextImpl: async () => {
        sends++;
        if (mode === "network") throw new Error("offline");
        if (mode === "timeout") return { status:"failed" };
        return {status:"completed", providerMessageKey:mode === "empty" ? "" : "hash"};
      },
    });
    if (mode === "lostReceipt") {
      const store = opts.getStoreImpl(), write = store.setJSON;
      opts.getStoreImpl = () => ({...store, setJSON: async (k,v,o) => {
        if (v.status === "accepted") throw new Error("offline");
        return write(k,v,o);
      }});
    }
    const status = async () => (await endpoint(request({...PAYLOAD,statusOnly:true}),opts)).json();
    assert.equal((await status()).status,"absent");
    assert.equal(sends,0);
    const responses = await Promise.all(Array.from({length:100},()=>endpoint(request(),opts)));
    assert.equal(responses.filter(r=>r.status===409).length,99);
    assert.equal((await endpoint(request({...PAYLOAD,planId:"changed",body:"changed"}),opts)).status,409);
    assert.equal((await status()).status,mode==="accepted"?"accepted":mode==="lostReceipt"?"attempting":"uncertain");
    assert.equal(sends,1);
    assert.equal(reviews,1);
  });
}

for (const mode of ["team","inbound","missing","offline","window","anchor","malformed"]) {
  test("no marketing send on " + mode, async () => {
    let sends=0, reviewed=false;
    const opts=scenario({
      reviewScheduledFollowupContextImpl:async()=>{
        reviewed=true;
        return {status:"completed",allowed:true};
      },
      sendYCloudPatientTextImpl:async()=>{sends++},
      noHuman:async()=>!(reviewed && mode==="team"),
    });
    const marker=opts.readMarker;
    opts.readMarker=async()=>{
      if (!reviewed) return marker();
      if (mode==="offline") throw new Error("offline");
      if (mode==="missing") return {status:"completed",found:false};
      if (mode==="inbound") return {...await marker(),eventId:"new"};
      return marker();
    };
    if(mode==="window") opts.clock=()=>new Date(reviewed?"2026-08-03T11:01:00-03:00":"2026-08-03T10:30:00-03:00");
    const response=await endpoint(request({...PAYLOAD,
      ...(mode==="anchor"?{contextAnchorMessageId:"changed"}:{}),
      ...(mode==="malformed"?{statusOnly:"true"}:{}),
    }),opts);
    assert.ok(response.status>=400);
    assert.equal(sends,0);
  });
}

test("manual inbound anchor requires the actual webhook event time", async () => {
  const inbound = PAYLOAD.recentConversation[0];
  const payload = {...PAYLOAD,contextAnchorMessageId:inbound.messageId,recentConversation:[inbound]};
  for (const eventAt of [null, "2026-08-02T11:00:01-03:00", inbound.at]) {
    let sends=0;
    const opts=scenario({
      readMarker:async()=>({ status:"completed",found:true,eventId:"event",eventAt }),
      sendYCloudPatientTextImpl:async()=>{
        sends++;
        return { status:"completed",providerMessageKey:"hash" };
      },
    });
    await endpoint(request(payload),opts);
    assert.equal(sends,eventAt===inbound.at?1:0);
  }
});

test("pilot requires an explicit reservation and returns only hashed receipt ids",async()=>{
  const {sendYCloudPatientText}=await import("./ycloud-patient-message.mjs");
  const planId="pilot-v1-"+"a".repeat(43);
  const payload={...SIMPLE_INTEREST_PAYLOAD,planId};
  for(const mode of ["reserved","missing","manual","wrongExternal","empty","ordinary"]){
    let sends=0;
    const opts=scenario({
      clock:()=>new Date("2026-09-01T10:30:00-03:00"),
      checkSheets:async(action,{followup})=>({status:"completed",data:{ok:true,allowed:true,
        pilotReserved:mode!=="missing",checkedAt:"2026-09-01T10:30:00-03:00",signature:followup.signature}}),
      sendYCloudPatientTextImpl:sendYCloudPatientText,
      fetchImpl:async(url,options)=>{
        const sent=JSON.parse(options.body); sends++;
        return new Response(JSON.stringify(mode==="empty"?{}:{
          id:"secret-provider-id",wamid:"secret-whatsapp-id",status:"accepted",
          externalId:mode==="wrongExternal"?"other":sent.externalId,
        }));
      },
    });
    const body=mode==="ordinary"?SIMPLE_INTEREST_PAYLOAD:{...payload,humanApproved:mode==="manual"};
    const result=await (await endpoint(request(body),opts)).json();
    assert.equal(sends,["missing","manual"].includes(mode)?0:1,mode);
    assert.equal(result.sent,["reserved","ordinary"].includes(mode),mode);
    if(mode==="reserved"){
      assert.equal(result.pilotReceipt.externalId,"liv-reply-scheduled-followup-"+planId);
      assert.match(result.pilotReceipt.ycloudIdKey,/^sha256:[a-f0-9]{64}$/);
      assert.equal(result.pilotReceipt.whatsappIdKey,result.pilotReceipt.providerMessageKey);
      assert.doesNotMatch(JSON.stringify(result),/secret-provider|secret-whatsapp/);
    }else assert.equal(result.pilotReceipt,undefined);
  }
});

test("a different plan or human approval cannot repeat sent copy, even on fast paths",async()=>{
  for (const humanApproved of [false,true]) {
    let calls = 0;
    const payload = {...PAYLOAD,humanApproved,body:"Ola, ficou com alguma duvida?",
      recentConversation:[PAYLOAD.recentConversation[0],{...PAYLOAD.recentConversation[1],text:"Olá! Ficou com alguma dúvida?"}]};
    const res = await endpoint(request(payload),scenario({
      reviewScheduledFollowupContextImpl:async()=>{calls++;return {allowed:true}},
      sendImpl:async()=>{calls++;return {status:"completed"}},
    }));
    assert.equal((await res.json()).semanticReason,"repeat_outbound");
    assert.equal(calls,0);
  }
});

test("final1712 · recusa de contato também veta retomada previamente aprovada",async()=>{
  for(const humanApproved of [true,false]){
    let calls=0;
    const payload={...PAYLOAD,humanApproved,recentConversation:[
      {...PAYLOAD.recentConversation[0],text:"Não me mande mais nada"},PAYLOAD.recentConversation[1],
    ]};
    const res=await endpoint(request(payload),scenario({
      reviewScheduledFollowupContextImpl:async()=>{calls++;return {status:"completed",allowed:true}},
      sendImpl:async()=>{calls++;return {status:"completed"}},
    }));
    assert.equal((await res.json()).semanticReason,"contact_refused");
    assert.equal(calls,0);
  }
});

test("final1712 · desistência mantém a retomada em pausa, inclusive com aprovação antiga",async()=>{
  for (const text of ["Sem interesse","Quanto custa? Desisti.","Não quero mais"]) {
    let calls=0;
    const payload={...PAYLOAD,humanApproved:true,recentConversation:[
      {...PAYLOAD.recentConversation[0],text},PAYLOAD.recentConversation[1],
    ]};
    const res=await endpoint(request(payload),scenario({
      reviewScheduledFollowupContextImpl:async()=>{calls++;return {status:"completed",allowed:true}},
      sendImpl:async()=>{calls++;return {status:"completed"}},
    }));
    assert.equal((await res.json()).ignoreReason,"patient_decision_pause",text);
    assert.equal(calls,0);
  }
});

test("retomadas · bloqueios anteriores ao recorte da IA também valem para aprovação manual",async()=>{
  for(const [direction,text,reason] of [
    ["IN","Não me mandem mais mensagens.","contact_refused"],
    ["IN","Texto inicial. ".repeat(100)+"Não me mandem mais mensagens.","contact_refused"],
    ["out",PAYLOAD.body,"repeat_outbound"],
    ["IN","Já agendei minha consulta.","patient_closed"],
    ["OUT","Pedi à equipe que confira a disponibilidade para segunda.","human_commitment_pending"],
    ["IN","Prefiro pausar.","conversation_changed"],
  ]) for(const humanApproved of [true,false]) {
    let calls=0;
    const recentConversation=[PAYLOAD.recentConversation[0],{direction,text},
      ...Array.from({length:21},()=>({...PAYLOAD.recentConversation[0],text:"Obrigada!"})),
      PAYLOAD.recentConversation[1]];
    const res=await endpoint(request({...PAYLOAD,humanApproved,recentConversation}),scenario({
      reviewScheduledFollowupContextImpl:async()=>{calls++;return {status:"completed",allowed:true}},
      sendImpl:async()=>{calls++;return {status:"completed"}},
    }));
    assert.equal((await res.json()).semanticReason,reason);
    assert.equal(calls,0);
  }
});
