import assert from "node:assert/strict";
import test from "node:test";

const comparison = "O valor da consulta parcelada e no Pix é o mesmo?";
function classifyPrice(question, answer, status = "Consulta agendada", overrides = {}) {
  return enforceCommercialEvidenceGuard({currentStatus:status,messages:[
    {direction:"IN",text:question}, {direction:"OUT",text:answer},
  ],classification:validClassification({recommendedStatus:status,nextAction:"Aguardar retorno",
    expectedParty:"patient",...overrides})});
}
test("a visit as a step to a procedure estimate is not a question about the visit fee",()=>{
  for(const text of ["Só passando na consulta para saber a média de valor?",
    "O orçamento definitivo depende da avaliação presencial, mas queria uma referência de valores antes de agendar a consulta.",
    "Quero uma referência de valores antes de agendar a consulta."]){
    assert.equal(classifyPrice(text,"Na consulta a médica avalia.", "Qualificado").nextAction,"Aguardar retorno");
  }
});
test("partial payment answer keeps the real question, not another invitation",()=>{
  for (const answer of ["Parcela em até 2x no cartão", "A consulta custa R$ 500.", "Sua consulta foi agendada."]) {
    const result=classifyPrice(comparison,answer);
    assert.equal(result.expectedParty,"clinic");
    assert.match(result.nextAction,/Pix e no cartão/);
    assert.doesNotMatch(result.nextAction,/agend|horário/);
    assert.equal(result.recommendedStatus,"Consulta agendada");
    assert.equal(result.procedureMilestone,"none");
  }
  assert.equal(classifyPrice(comparison,"O total é o mesmo no Pix e no cartão.").expectedParty,"patient");
  assert.equal(classifyPrice(comparison,"Parcela em 2x","Consulta realizada").nextAction,"Aguardar retorno");
  assert.equal(classifyPrice(comparison,"Parcela em 2x","Qualificado",{professional:"daniel"}).nextAction,"Aguardar retorno");
  assert.doesNotMatch(classifyPrice("Qual o valor da consulta?","Agendada!").nextAction,/propor/);
});

test("a contextual amount answers the price question and Amanda's price rule does not overwrite cardiology", () => {
  for (const [professional, amount] of [["amanda", "R$ 500"], ["daniel", "R$ 700"]]) {
    const result = enforceCommercialEvidenceGuard({ currentStatus: "Novo", messages: [
      { direction: "IN", text: "Qual o valor da consulta?", messageType: "text" },
      { direction: "OUT", text: amount, messageType: "text" },
    ], classification: { professional, recommendedStatus: "Novo", nextAction: "Aguardar paciente",
      expectedParty: "patient", commercialReason: "Em andamento", appointmentOutcome: "none", procedureMilestone: "none" } });
    assert.equal(result.expectedParty, "patient", professional);
    assert.equal(result.nextAction, "Aguardar paciente");
  }
});

test("a payment statement is not reopened as a consultation price question", () => {
  const result = enforceCommercialEvidenceGuard({ currentStatus: "Consulta realizada", messages: [
    { direction: "IN", text: "Já paguei o valor da consulta.", messageType: "text" },
  ], classification: { recommendedStatus: "Consulta realizada", nextAction: "Conferir recebimento", expectedParty: "clinic", commercialReason: "Em andamento", appointmentOutcome: "none", procedureMilestone: "none" } });
  assert.equal(result.nextAction, "Conferir recebimento");
});

test("a captioned receipt or shared-phone request cannot confirm an administrative milestone", () => {
  for (const message of [
    { direction: "IN", text: "Comprovante do Pix", messageType: "image" },
    { direction: "IN", text: "Eu e minha mãe queremos marcar as consultas.", messageType: "text" },
  ]) {
    const result = enforceCommercialEvidenceGuard({ currentStatus: "Qualificado", messages: [message],
      classification: { recommendedStatus: "Consulta agendada", nextAction: "Aguardar consulta", expectedParty: "patient", appointmentOutcome: "scheduled", procedureMilestone: "paid" } });
    assert.equal(result.recommendedStatus, "Qualificado");
    assert.equal(result.appointmentOutcome, "none");
    assert.equal(result.procedureMilestone, "none");
    assert.equal(result.expectedParty, "clinic");
  }
});
import {
  createClassifierSafetyIdentifier,
  isLikelyClassifierMarketingPrefill,
  parseLeadClassificationResponse,
  runLeadClassifier,
  enforceCommercialEvidenceGuard,
} from "./lead-classifier.mjs";

test("price inquiry is not a financial objection or consent to send dates", () => {
  const result = enforceCommercialEvidenceGuard({ currentStatus: "Novo", messages: [
    { direction: "IN", text: "Onde fica a clínica e qual o valor da consulta?" },
    { direction: "OUT", text: "A consulta custa R$ 500, em São Paulo.", source: "bruna" },
    { direction: "IN", text: "Tá certo" },
  ], classification: validClassification({ commercialReason: "Preço" }) });
  assert.equal(result.commercialReason, "Em andamento");
  assert.equal(result.recommendedStatus, "Novo");
  assert.equal(result.expectedParty, "patient");
  assert.doesNotMatch(result.nextAction, /Oferecer datas/);
});

test("farewell leaves an unanswered consultation price question with the clinic", () => {
  const result = enforceCommercialEvidenceGuard({ currentStatus: "Qualificado", messages: [
    { direction: "IN", text: "Vou conversar em casa. Qual o valor da consulta? Obrigada!" },
    { direction: "OUT", text: "Por nada! Boa semana!", source: "equipe_humana" },
  ], classification: validClassification({ expectedParty: "patient", nextAction: "Aguardar retorno" }) });
  assert.equal(result.expectedParty, "clinic");
  assert.match(result.nextAction, /valor da consulta/);
});

test("image after PIX is a document to review, not a confirmed surgical payment", () => {
  const result = enforceCommercialEvidenceGuard({ currentStatus: "Consulta realizada", messages: [
    { direction: "OUT", text: "Segue a chave PIX da consulta.", source: "equipe_humana" },
    { direction: "IN", text: "", messageType: "image", contentUnavailable: true },
  ], classification: validClassification({ recommendedStatus: "Paciente convertido", procedureMilestone: "payment_confirmed" }) });
  assert.equal(result.recommendedStatus, "Consulta realizada");
  assert.equal(result.procedureMilestone, "none");
  assert.equal(result.expectedParty, "clinic");
  assert.match(result.nextAction, /Conferir o material recebido/);
});

test("explicit request to schedule and explicit financial barriers remain distinguishable", () => {
  const ready = enforceCommercialEvidenceGuard({ currentStatus: "Novo", messages: [
    { direction: "IN", text: "Quero marcar uma consulta. Quais horários estão disponíveis?" },
  ], classification: validClassification() });
  assert.equal(ready.recommendedStatus, "Qualificado");
  const refused = enforceCommercialEvidenceGuard({ currentStatus: "Novo", messages: [
    { direction: "IN", text: "O investimento está fora do meu orçamento, não vou prosseguir." },
  ], classification: validClassification({ recommendedStatus: "Não qualificado", commercialReason: "Preço", expectedParty: "patient", nextAction: "Encerrar; sem nova ação comercial" }) });
  assert.equal(refused.commercialReason, "Preço");
  assert.equal(refused.recommendedStatus, "Não qualificado");
});

test("a short acceptance of the immediately preceding availability offer preserves the semantic result", () => {
  for (const source of ["bruna", "equipe_humana", "unknown"]) {
    for (const recommendedStatus of ["Novo", "Qualificado"]) {
      const classification = validClassification({ recommendedStatus, nextAction: "Verificar horários disponíveis." });
      const messages = [
        { direction: "OUT", source, text: "Você gostaria de verificar os próximos horários disponíveis?" },
        { direction: "IN", text: "Sim", messageType: "text" },
      ];
      assert.deepEqual(enforceCommercialEvidenceGuard({ currentStatus: "Novo", messages, classification }), classification);
      // The clinic's receipt does not change which offer the last patient answer accepted.
      messages.push({ direction: "OUT", source, text: "Vou conferir e retorno com as opções." });
      assert.deepEqual(enforceCommercialEvidenceGuard({ currentStatus: "Novo", messages, classification }), classification);
    }
  }
});

for (const [name, intervening, answer = { direction: "IN", text: "Sim" }] of [
  ["newer informational offer", [{ direction: "OUT", source: "bruna", text: "Posso explicar como funciona a avaliação?" }]],
  ["intervening patient question even with a misleading source", [{ direction: "IN", source: "equipe_humana", text: "Como funciona a avaliação?" }]],
  ["unavailable patient audio", [{ direction: "IN", messageType: "audio", contentUnavailable: true, text: "" }]],
  ["reaction instead of an answer", [], { direction: "IN", messageType: "reaction", text: "Sim" }],
  ["marketing prefill instead of an answer", [], { direction: "IN", marketingPrefill: true, text: "Sim" }],
]) {
  test(`an old availability offer cannot qualify through a ${name}`, () => {
    const result = enforceCommercialEvidenceGuard({ currentStatus: "Novo", messages: [
      { direction: "IN", text: "Como funciona a avaliação?" },
      { direction: "OUT", source: "equipe_humana", text: "Você gostaria de verificar os próximos horários disponíveis?" },
      ...intervening, answer,
    ], classification: validClassification() });
    assert.equal(result.recommendedStatus, "Novo");
    assert.doesNotMatch(result.nextAction, /Oferecer datas/);
    assert.equal(result.appointmentOutcome, "none");
    assert.equal(result.procedureMilestone, "none");
  });
}

test("later research or a pause still overrides an earlier contextual acceptance", () => {
  for (const text of ["Só estou pesquisando, não procuro tratamento.", "Eu volto quando puder."]) {
    const result = enforceCommercialEvidenceGuard({ currentStatus: "Novo", messages: [
      { direction: "OUT", source: "bruna", text: "Você gostaria de verificar os próximos horários disponíveis?" },
      { direction: "IN", text: "Sim" },
      { direction: "IN", text },
    ], classification: validClassification() });
    assert.equal(result.recommendedStatus, "Novo");
    assert.equal(result.expectedParty, "patient");
    assert.doesNotMatch(result.nextAction, /Oferecer datas/);
    assert.equal(result.appointmentOutcome, "none");
    assert.equal(result.procedureMilestone, "none");
  }
});

test("a new unambiguous acceptance can supersede earlier research without promoting the semantic classification", () => {
  for (const recommendedStatus of ["Novo", "Qualificado"]) {
    const classification = validClassification({ recommendedStatus, nextAction: "Verificar horários disponíveis." });
    const result = enforceCommercialEvidenceGuard({ currentStatus: "Novo", messages: [
      { direction: "IN", text: "Só estou pesquisando, não procuro tratamento." },
      { direction: "OUT", source: "equipe_humana", text: "Você gostaria de verificar os próximos horários disponíveis?" },
      { direction: "IN", text: "Sim" },
    ], classification });
    assert.deepEqual(result, classification);
  }
});

test("a short answer to compound offers cannot supersede research or become scheduling intent", () => {
  for (const offer of [
    "Posso explicar a consulta ou verificar horários?",
    "Posso verificar horários e explicar a consulta?",
    "Posso verificar horários? Posso explicar a consulta?",
    "Posso verificar horários ou enviar o endereço?",
  ]) {
    const result = enforceCommercialEvidenceGuard({ currentStatus: "Novo", messages: [
      { direction: "IN", text: "Só estou pesquisando, não procuro tratamento." },
      { direction: "OUT", source: "equipe_humana", text: offer },
      { direction: "IN", text: "Sim" },
    ], classification: validClassification() });
    assert.equal(result.recommendedStatus, "Novo", offer);
    assert.equal(result.expectedParty, "patient", offer);
    assert.doesNotMatch(result.nextAction, /Oferecer datas/, offer);
  }
});

test("personal treatment interest remains qualified when the same message asks about price", () => {
  for (const text of [
    "Tenho flacidez no pescoço e quero entender o tratamento. Qual o valor da consulta?",
    "Minha papada me incomoda. Como funciona a avaliação?",
    "Quero melhorar o contorno do rosto. Qual o valor do procedimento?",
    "Minha filha tem orelhas de abano e quer avaliar a otoplastia. Qual o valor?",
    "Procuro tratamento para minha mãe. Como funciona a avaliação?",
  ]) {
    const classification = validClassification({
      summary: "Interesse pessoal em avaliação; recebeu as informações solicitadas.",
      nextAction: "Aguardar retorno da pessoa.",
      expectedParty: "patient",
      evidence: "Manifestação pessoal de procura de tratamento, além da origem da conversa.",
    });
    const result = enforceCommercialEvidenceGuard({ currentStatus: "Novo", messages: [
      { direction: "IN", text, messageType: "text" },
      { direction: "OUT", text: "A consulta custa R$ 500. A indicação é definida na avaliação.", source: "equipe_humana" },
    ], classification });
    assert.equal(result.recommendedStatus, "Qualificado", text);
    assert.equal(result.nextAction, classification.nextAction, text);
    assert.equal(result.expectedParty, "patient", text);
    assert.equal(result.appointmentOutcome, "none", text);
    assert.equal(result.procedureMilestone, "none", text);
  }
});

test("a concern signal does not create qualification, scheduling or closure on its own", () => {
  const classification = validClassification({
    recommendedStatus: "Novo", confidence: "low", expectedParty: "clinic",
    nextAction: "Equipe deve esclarecer o contexto antes de classificar.",
  });
  const result = enforceCommercialEvidenceGuard({ currentStatus: "Novo", messages: [
    { direction: "IN", text: "Minha papada me incomoda.", messageType: "text" },
  ], classification });
  assert.deepEqual(result, classification);
});

for (const [name, texts, expectedStatus] of [
  ["explicit research overrides a personal appearance phrase", [
    "Minha pele me incomoda e quero avaliar o tratamento. Qual o valor?",
    "Qual o valor da consulta? Só estou pesquisando sobre minha pele, não procuro tratamento.",
  ], "Novo"],
  ["a negated beneficiary request is not treatment interest", [
    "Minha mãe não quer melhorar nada nem fazer avaliação. Qual o valor da consulta?",
  ], "Novo"],
  ["declining surgery does not veto a personal request for evaluation", [
    "Só estou pesquisando sobre minha pele, não procuro tratamento.",
    "Não quero operar agora, mas gostaria de avaliar as possibilidades para minha pele. Qual o valor da consulta?",
  ], "Qualificado"],
  ["declining surgery does not veto a beneficiary request for evaluation", [
    "Minha mãe não quer cirurgia agora, mas quer avaliar as possibilidades de tratamento. Qual o valor da consulta?",
  ], "Qualificado"],
]) {
  test(name, () => {
    const result = enforceCommercialEvidenceGuard({ currentStatus: "Novo", messages: [
      ...texts.map(text => ({ direction: "IN", text, messageType: "text" })),
      { direction: "OUT", text: "A consulta custa R$ 500.", source: "equipe_humana" },
    ], classification: validClassification() });
    assert.equal(result.recommendedStatus, expectedStatus);
    assert.equal(result.expectedParty, "patient");
    assert.doesNotMatch(result.nextAction, /Oferecer datas/);
    assert.equal(result.appointmentOutcome, "none");
    assert.equal(result.procedureMilestone, "none");
  });
}

test("preserving personal qualification does not relax the independent scheduling guard", () => {
  const result = enforceCommercialEvidenceGuard({ currentStatus: "Novo", messages: [
    { direction: "IN", text: "Minha papada me incomoda. Como funciona a avaliação?" },
    { direction: "OUT", text: "A médica avalia a região e explica as possibilidades." },
  ], classification: validClassification() });
  assert.equal(result.recommendedStatus, "Qualificado");
  assert.equal(result.expectedParty, "patient");
  assert.doesNotMatch(result.nextAction, /Oferecer datas/);
  assert.equal(result.appointmentOutcome, "none");
  assert.equal(result.procedureMilestone, "none");
});

test("generic treatment research and a personal-looking prefill still cannot qualify", () => {
  for (const messages of [
    [{ direction: "IN", text: "Como funciona o tratamento e qual o valor?" }],
    [{ direction: "IN", text: "Qual o valor da consulta para minha mãe?" }],
    [{ direction: "IN", text: "Minha filha perguntou quanto custa o tratamento." }],
    [{ direction: "IN", text: "Quero avaliar o custo antes de decidir. Qual o valor da consulta?" }],
    [{ direction: "IN", text: "Minha mãe quer avaliar o preço antes de decidir. Quanto custa a consulta?" }],
    [
      { direction: "IN", text: "Quero melhorar minha papada.", marketingPrefill: true },
      { direction: "IN", text: "Qual o valor?" },
    ],
    [
      { direction: "IN", text: "Minha papada", contentUnavailable: true, messageType: "image" },
    ],
  ]) {
    const result = enforceCommercialEvidenceGuard({ currentStatus: "Novo", messages,
      classification: validClassification({ expectedParty: "patient", nextAction: "Aguardar retorno" }) });
    assert.equal(result.recommendedStatus, "Novo");
    assert.equal(result.appointmentOutcome, "none");
    assert.equal(result.procedureMilestone, "none");
  }
});

const PHONE = "+5511967743374";

function validClassification(overrides = {}) {
  return {
    recommendedStatus: "Qualificado",
    confidence: "high",
    professional: "amanda",
    procedure: "blefaroplastia",
    summary: "Interessada em avaliação e perguntou sobre agenda.",
    nextAction: "Oferecer datas disponíveis para avaliação.",
    expectedParty: "clinic",
    commercialReason: "Em andamento",
    evidence: "Pediu datas para agendar uma avaliação.",
    appointmentOutcome: "none",
    procedureMilestone: "none",
    ...overrides,
  };
}

function validResponse(classification = validClassification()) {
  return {
    model: "test-classifier",
    output: [
      {
        type: "message",
        content: [
          {
            type: "output_text",
            text: JSON.stringify(classification),
          },
        ],
      },
    ],
    usage: {
      input_tokens: 100,
      output_tokens: 50,
      total_tokens: 150,
    },
  };
}

test("classifier safety identifier is stable and contains no phone", () => {
  const first = createClassifierSafetyIdentifier(PHONE);
  const second = createClassifierSafetyIdentifier(PHONE);

  assert.equal(first, second);
  assert.equal(first.includes(PHONE), false);
  assert.match(first, /^[a-f0-9]{64}$/);
});

test("valid strict classification is parsed", () => {
  const result = parseLeadClassificationResponse(
    validResponse(),
    "fallback",
  );

  assert.equal(result.status, "completed");
  assert.equal(result.model, "test-classifier");
  assert.deepEqual(result.classification, validClassification());
  assert.deepEqual(result.usage, {
    input_tokens: 100,
    output_tokens: 50,
    total_tokens: 150,
  });
});

test("external professionals and non-patient contacts are valid exclusion routes", () => {
  for (const professional of ["external", "nonpatient"]) {
    const result = parseLeadClassificationResponse(
      validResponse(validClassification({
        recommendedStatus: "Não qualificado",
        professional,
      })),
      "fallback",
    );
    assert.equal(result.status, "completed");
    assert.equal(result.classification.professional, professional);
  }
});

test("unexpected classification field is rejected", () => {
  const result = parseLeadClassificationResponse(
    validResponse(
      validClassification({ extra: "not allowed" }),
    ),
    "fallback",
  );

  assert.deepEqual(result, {
    status: "failed",
    httpStatus: 200,
    errorCode: "invalid_response",
  });
});

test("invalid administrative milestones are rejected", () => {
  const result = parseLeadClassificationResponse(
    validResponse(validClassification({ appointmentOutcome: "rescheduled" })),
    "fallback",
  );

  assert.deepEqual(result, {
    status: "failed",
    httpStatus: 200,
    errorCode: "invalid_response",
  });
});

test("only the structured template id marks marketing prefilled context", () => {
  assert.equal(
    isLikelyClassifierMarketingPrefill(
      "Gostaria de saber como funciona a consulta com a Dra. Amanda e consultar a disponibilidade.",
    ),
    false,
  );
  assert.equal(
    isLikelyClassifierMarketingPrefill(
      { templateId: "procedure_evaluation_v1" },
    ),
    true,
  );
});

test("an isolated structured prefill can never qualify the lead", async () => {
  const result = await runLeadClassifier(
    {
      phone: PHONE,
      currentStatus: "Novo",
      messages: [
        {
          direction: "IN",
          text: "Olá! Tenho interesse em otoplastia com a Dra. Amanda e gostaria de entender melhor como funciona a avaliação.",
          templateId: "procedure_evaluation_v1",
        },
      ],
    },
    {
      env: {
        OPENAI_API_KEY: "test-key",
        OPENAI_CLASSIFIER_MODEL: "test-model",
      },
      fetchImpl: async () => new Response(
        JSON.stringify(validResponse()),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    },
  );

  assert.equal(result.status, "completed");
  assert.equal(result.classification.recommendedStatus, "Novo");
  assert.equal(result.classification.appointmentOutcome, "none");
  assert.equal(result.classification.procedureMilestone, "none");
  assert.equal(result.classification.expectedParty, "clinic");
  assert.match(result.classification.evidence, /sem intenção pessoal posterior/i);
});

test("request is private, structured, bounded and excludes raw phone", async () => {
  let requestBody;

  const result = await runLeadClassifier(
    {
      phone: PHONE,
      currentStatus: "Novo",
      currentSummary: "",
      currentNextAction: "",
      currentProfessional: "amanda",
      patientRelationship: {
        found: true,
        relationshipState: "known_patient",
      },
      messages: Array.from({ length: 20 }, (_, index) => ({
        direction: index % 2 ? "OUT" : "IN",
        at: `2026-07-26T12:${String(index).padStart(2, "0")}:00.000Z`,
        text: `mensagem-${index} ${"x".repeat(1200)}`,
      })),
    },
    {
      env: {
        OPENAI_API_KEY: "test-key",
        OPENAI_CLASSIFIER_MODEL: "test-model",
      },
      fetchImpl: async (_url, options) => {
        requestBody = JSON.parse(options.body);
        return new Response(JSON.stringify(validResponse()), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      },
    },
  );

  assert.equal(result.status, "completed");
  assert.equal(requestBody.store, false);
  assert.equal(requestBody.reasoning.effort, "low");
  assert.equal(requestBody.model, "gpt-6.1-terra");
  assert.equal(
    requestBody.text.format.type,
    "json_schema",
  );
  assert.equal(requestBody.text.format.strict, true);
  assert.equal(JSON.stringify(requestBody).includes(PHONE), false);

  const input = JSON.parse(requestBody.input);
  assert.deepEqual(input.patientRelationship, {
    found: true,
    hasPendingHumanTask: false,
    relationshipState: "known_patient",
  });
  assert.equal(input.currentProfessional, "amanda");
  assert.equal(input.messages.length, 16);
  assert.ok(
    input.messages.every(
      (message) => Array.from(message.text).length <= 1000,
    ),
  );
  assert.ok(
    input.messages.reduce(
      (total, message) => total + message.text.length,
      0,
    ) <= 16000,
  );
  assert.match(requestBody.instructions, /marketingPrefill true/);
  assert.match(requestBody.instructions, /não congela a oportunidade atual/);
  assert.match(requestBody.instructions, /marcos administrativos/);
  assert.match(requestBody.instructions, /quote_sent isolado nunca é conversão/);
  assert.match(requestBody.instructions, /confirmação automática de recebimento[\s\S]*expectedParty continua clinic/);
  assert.match(requestBody.instructions, /respostas curtas da pessoa no contexto imediato/);
  assert.match(requestBody.instructions, /external/);
  assert.match(requestBody.instructions, /nonpatient/);
});

test("missing API configuration skips classification", async () => {
  const result = await runLeadClassifier(
    {
      phone: PHONE,
      messages: [],
    },
    { env: {} },
  );

  assert.deepEqual(result, {
    status: "skipped",
    errorCode: "configuration_missing",
  });
});


test("latest pause supersedes an old unanswered price question, including a courtesy afterwards", () => {
  for (const ending of [[], [{direction:"IN",text:"Obrigada!"}]]) {
    const c = enforceCommercialEvidenceGuard({currentStatus:"Qualificado",messages:[
      {direction:"IN",text:"Qual o valor da consulta?"},
      {direction:"OUT",text:"Posso explicar a avaliação."},
      {direction:"IN",text:"Prefiro pausar. Eu mesma volto quando quiser."}, ...ending,
    ], classification:validClassification()});
    assert.equal(c.expectedParty,"patient"); assert.match(c.nextAction,/pausa solicitada/);
    assert.equal(c.appointmentOutcome,"none");
  }
});

test("explicit new engagement after a pause restores the current request", () => {
  const c=enforceCommercialEvidenceGuard({currentStatus:"Qualificado",messages:[
    {direction:"IN",text:"Prefiro pausar"},{direction:"IN",text:"Agora quero agendar a consulta."},
  ],classification:validClassification()});
  assert.equal(c.expectedParty,"clinic"); assert.doesNotMatch(c.nextAction,/pausa/);
});

test("financial objection follows the latest explicit budget evidence", () => {
  for (const [text,reason] of [
    ["Já me organizei. Agora consigo pagar e quero marcar.","Em andamento"],
    ["Antes estava fora do meu orçamento, mas agora consigo pagar.","Em andamento"],
    ["Agora consigo pagar a consulta, mas não consigo pagar a cirurgia.","Preço"],
  ]) {
    const c=enforceCommercialEvidenceGuard({currentStatus:"Qualificado",messages:[
      {direction:"IN",text:"Está fora do meu orçamento"},{direction:"IN",text},
    ],classification:validClassification({commercialReason:"Preço"})});
    assert.equal(c.commercialReason,reason,text);
  }
});

test("an isolated installment query cannot become readiness for scheduling", () => {
  for(const text of ["Vocês parcelam?","Tem parcelamento?","Aceitam cartão?"]) {
    const c=enforceCommercialEvidenceGuard({currentStatus:"Novo",messages:[{direction:"IN",text}],classification:validClassification()});
    assert.equal(c.recommendedStatus,"Novo",text); assert.doesNotMatch(c.nextAction,/Oferecer datas/);
  }
});

test("personal request for a remote visit survives a price question in the same turn", () => {
  const result = enforceCommercialEvidenceGuard({ currentStatus: "Novo", messages: [
    {direction:"IN", text:"Qual o valor da consulta com a Dra. Amanda? Não moro em São Paulo, teria como ser consulta online?"}
  ], classification: validClassification({professional:"amanda", confidence:"high", recommendedStatus:"Novo", appointmentOutcome:"none", procedureMilestone:"none"}) });
  assert.equal(result.recommendedStatus, "Qualificado");
  assert.equal(result.professional, "amanda");
});

test("a personal contact refusal following an attributed template overrides commercial evidence",async()=>{
  let prompt;
  const result=await runLeadClassifier({phone:PHONE,currentStatus:"Novo",messages:[{
    direction:"IN",templateId:"procedure_evaluation_v1",text:"Olá! Tenho interesse em otoplastia com a Dra. Amanda e gostaria de entender melhor como funciona a avaliação. Ref. G26OTO\nNão me chamem mais por favor"
  }]},{env:{OPENAI_API_KEY:"test-key"},fetchImpl:async(_,options)=>{
    prompt=JSON.stringify(JSON.parse(options.body).input);
    return Response.json(validResponse());
  }});
  assert.match(prompt,/Não me chamem mais/);
  assert.match(prompt,/procedure_evaluation_v1/);
  assert.doesNotMatch(prompt,/G26OTO/);
  assert.match(result.classification.nextAction,/pausa solicitada/);
  assert.equal(result.classification.recommendedStatus,"Novo");
});

test("commercial milestones require a fresh explicit message from the right party",()=>{
  for(const [kind,direction,text,valid] of [
    ["accepted","IN","Confirmo a cirurgia.",true],
    ["accepted","IN","Não confirmo a cirurgia.",false],
    ["accepted","IN","Quero realizar a cirurgia.",false],
    ["accepted","IN","Vou fazer a cirurgia se conseguir parcelar",false],
    ["accepted","IN","Seguem os exames do pré-operatório",false],
    ["accepted","OUT","Aceito a cirurgia",false],
    ["quote_sent","OUT","Enviei o orçamento da cirurgia por e-mail.",true],
    ["quote_sent","OUT","Segue o guia de valores",false],
    ["quote_sent","OUT","Quando enviei o orçamento da cirurgia, você ainda tinha dúvidas.",false],
    ["quote_sent","OUT","Enviei o orçamento da cirurgia por engano, desconsidere.",false],
    ["quote_sent","OUT","Segue o orçamento para a sua cirurgia.",true],
    ["quote_sent","OUT","Te enviei por e-mail o orçamento da sua cirurgia.",true],
    ["quote_sent","IN","Enviei o orçamento da cirurgia",false],
    ["quote_sent","OUT","Enviei o orçamento da consulta.",false],
  ]) {
    const messages=[{direction,text,source:direction==="OUT"?"equipe_humana":"paciente"}];
    const classification=validClassification({procedureMilestone:kind,confidence:"high",recommendedStatus:"Paciente convertido"});
    const check=()=>enforceCommercialEvidenceGuard({messages,classification,currentStatus:"Consulta realizada"});
    const r=check();
    assert.equal(r.procedureMilestone,valid?kind:"none",text);
    if(!valid || kind==="quote_sent") assert.equal(r.recommendedStatus,"Consulta realizada");
    messages.push({direction:"IN",text:"Documento",messageType:"document"});
    assert.equal(check().procedureMilestone,"none");
  }
});

test("a repeated model milestone cannot turn a clinic reply or a reaction into acceptance", async()=>{
  const accepted={direction:"IN",source:"paciente",messageType:"text",text:"Confirmo a cirurgia."};
  for (const [messages,expected] of [
    [[accepted],"accepted"],
    [[{...accepted,source:"unknown"}],"none"],
    [[{...accepted,direction:"OUT",source:"equipe_humana"}],"none"],
    [[{...accepted,direction:"",source:"paciente"}],"none"],
    [[accepted,{direction:"IN",source:"paciente",messageType:"reaction",text:"👍"}],"none"],
    [[accepted,{direction:"OUT",source:"equipe_humana",text:"Nos vemos amanhã."}],"none"],
  ]) {
    const r=await runLeadClassifier({phone:PHONE,currentStatus:"Consulta realizada",messages},{
      env:{OPENAI_API_KEY:"synthetic"},
      fetchImpl:async(_url,opts)=>{
        assert.match(JSON.parse(opts.body).instructions,/última mensagem como prova de um fato novo/);
        return new Response(JSON.stringify(validResponse(validClassification({
          procedureMilestone:"accepted",recommendedStatus:"Paciente convertido",confidence:"high"}))),{status:200});
      },
    });
    assert.equal(r.classification.procedureMilestone,expected);
    if (expected==="none") assert.equal(r.classification.recommendedStatus,"Consulta realizada");
  }
});

test("final1712 · separa preferência de formato, encerramento e nova iniciativa",()=>{
  const classify=(...parts)=>enforceCommercialEvidenceGuard({
    messages:["Qual o valor da consulta?",...parts].map(text=>({direction:"IN",text})),
    classification:validClassification({expectedParty:"clinic",appointmentOutcome:"none",procedureMilestone:"none"}),
  });
  for (const text of ["Não me mande links.", "Prefiro não receber mais links", "Não me envie fotos"]) {
    const c=classify(text);
    assert.equal(c.expectedParty,"clinic",text);
    assert.doesNotMatch(c.nextAction,/pausa solicitada/);
  }
  for (const text of ["Não tenho mais interesse, obrigada.","Sem interesse","Quanto custa? Desisti."]) {
    const c=classify(text,"Obrigada.");
    assert.equal(c.expectedParty,"patient",text);
    assert.match(c.nextAction,/pausa solicitada/);
    assert.equal(classify(text,"Qual o valor da consulta online?").expectedParty,"clinic");
  }
});
