import assert from "node:assert/strict";
import test from "node:test";
import {
  BRUNA_CTA_TYPES,
  assessBrunaReplyExperience,
  brunaConversionGuidelinesAppendix,
  classifyBrunaCta,
  isBrunaConversionExperienceEnabled,
  patientFacingPolicyLanguageReason,
  procedureOpeningMicrovalue,
} from "./bruna-conversion-experience.mjs";

test("conversion experience is default-off and requires an explicit value", () => {
  assert.equal(isBrunaConversionExperienceEnabled({}), false);
  assert.equal(
    isBrunaConversionExperienceEnabled({
      BRUNA_CONVERSION_EXPERIENCE_V1: "false",
    }),
    false,
  );
  assert.equal(
    isBrunaConversionExperienceEnabled({
      BRUNA_CONVERSION_EXPERIENCE_V1: "enabled",
    }),
    true,
  );
  assert.equal(
    isBrunaConversionExperienceEnabled({
      BRUNA_CONVERSION_EXPERIENCE_V1: "1",
    }),
    true,
  );
});

test("every supported acquisition procedure has a safe concrete opening microvalue", () => {
  const procedures = [
    "lifting_facial",
    "lifting_cervical",
    "blefaroplastia",
    "frontoplastia",
    "otoplastia",
    "avaliacao_facial",
    "lip_lifting",
    "lipo_papada",
    "rinoplastia",
    "lipoaspiracao",
    "abdominoplastia",
    "mastopexia",
    "protese_mama",
    "mamoplastia_redutora",
    "braquioplastia",
    "ninfoplastia",
    "contorno_corporal",
    "cirurgias_combinadas",
  ];

  for (const procedure of procedures) {
    const microvalue = procedureOpeningMicrovalue(procedure);
    assert.ok(microvalue.length >= 70, procedure);
    assert.ok(microvalue.length <= 165, procedure);
    assert.doesNotMatch(
      microvalue,
      /garant|certeza|sem risco|melhor (?:opção|procedimento) para você/i,
      procedure,
    );
  }
  assert.equal(procedureOpeningMicrovalue("unknown"), "");
});

test("CTA classifier distinguishes the gradual progression levels", () => {
  assert.equal(
    classifyBrunaCta("Se quiser, posso te explicar como funciona a avaliação."),
    BRUNA_CTA_TYPES.INFORMATION,
  );
  assert.equal(
    classifyBrunaCta("Também posso te passar uma faixa geral de valores como ponto de partida."),
    BRUNA_CTA_TYPES.PRICE_REFERENCE,
  );
  assert.equal(
    classifyBrunaCta("Se quiser, posso verificar opções de horário."),
    BRUNA_CTA_TYPES.AVAILABILITY,
  );
  assert.equal(
    classifyBrunaCta("Quais dias e qual período, manhã ou tarde, funcionam melhor?"),
    BRUNA_CTA_TYPES.PREFERENCE,
  );
});

test("a local scheduling refusal is not an offer but positive and interrogative offers remain CTAs", () => {
  for (const text of ["Seguimos sem ver horários agora.", "Não vou verificar horários agora.",
    "Você não precisa ver horários agora.", "Entendi que você não quer ver horários agora."]) {
    assert.equal(classifyBrunaCta(text), "", text);
  }
  for (const text of ["Não quer ver horários?", "Não só posso verificar horários como posso explicar a consulta.",
    "Sem problemas, posso verificar horários.", "Não vamos agendar agora, mas posso verificar horários.",
    "Sem ver horários agora. Se quiser, posso verificar horários depois."]) {
    assert.equal(classifyBrunaCta(text), BRUNA_CTA_TYPES.AVAILABILITY, text);
  }
});

test('an explanatory clause cannot conceal a booking invitation',()=>{
  for(const text of [
    'Se quiser, posso explicar a recuperação ou ajudar você a agendar uma consulta.',
    'Posso explicar a avaliação. Quer que eu marque uma consulta para você?',
    'Você quer saber valores ou agendar uma consulta?',
    'Posso explicar a avaliação e marcar uma consulta.',
  ]) assert.equal(classifyBrunaCta(text),BRUNA_CTA_TYPES.AVAILABILITY,text);
  for(const text of [
    'O agendamento depende da conferência de disponibilidade pela equipe.',
    'A equipe orienta como agendar ou remarcar uma consulta.',
    'Não vamos agendar agora. A equipe confere os pedidos de consulta.',
  ]) assert.equal(classifyBrunaCta(text),'',text);
  assert.equal(classifyBrunaCta('Se quiser, posso explicar como funciona o agendamento.'),BRUNA_CTA_TYPES.INFORMATION);
});

test("mechanical internal safeguards are detected but natural medical limits remain allowed", () => {
  assert.equal(
    patientFacingPolicyLanguageReason(
      "A avaliação é feita com cuidado, sem prometer um resultado específico.",
    ),
    "mechanical_result_disclaimer",
  );
  assert.equal(
    patientFacingPolicyLanguageReason(
      "Conforme nossas diretrizes, esta resposta precisa ser revisada.",
    ),
    "internal_policy_disclosure",
  );
  assert.equal(
    patientFacingPolicyLanguageReason(
      "O resultado varia conforme a anatomia e o planejamento definido na avaliação.",
    ),
    "",
  );
});

test("offline experience assessment exposes tone, specificity, length and progression", () => {
  const assessment = assessBrunaReplyExperience({
    body:
      "Claro. A consulta presencial com a Dra. Amanda custa R$ 500. O pagamento pode ser feito por Pix, débito ou parcelamento, com emissão de nota fiscal. Se quiser, posso verificar opções de horário.",
    procedure: "avaliacao_facial",
  });

  assert.equal(assessment.toneScore, 2);
  assert.equal(assessment.specificityScore, 2);
  assert.equal(
    assessment.conversionOutcome,
    BRUNA_CTA_TYPES.AVAILABILITY,
  );
  assert.equal(assessment.withinPreferredLength, true);
  assert.equal(assessment.policyLanguageReason, "");
});

test("conversion appendix keeps safeguards internal and defines a single-step ladder", () => {
  const appendix = brunaConversionGuidelinesAppendix();
  assert.match(appendix, /todas as mensagens recentes/i);
  assert.match(appendix, /no máximo um microvalor concreto/i);
  assert.match(appendix, /progressão é gradual/i);
  assert.match(appendix, /Salvaguardas clínicas e comerciais são internas/i);
  assert.match(appendix, /Só inclua o endereço quando a pessoa também perguntar/i);
});

test("orientações de objeção ficam na revisão da Amanda, com limites de contexto", async () => {
  const { amandaReviewGuidance } = await import("./bruna-conversion-experience.mjs");
  const input = { professional: "amanda", reason: "ai_safety_triage", relationship: {state:"unknown"} };
  for (const [text, expected] of [
    ["Estou pesquisando com outros cirurgiões.", /acompanhamento/],
    ["Achei caro.", /desconto/],
    ["Vou conversar com meu marido.", /tempo/],
    ["Tenho medo de ficar artificial.", /garantir/],
    ["Já fiz uma avaliação com outro médico.", /outra avaliação/],
    ["Preciso pensar melhor.", /tempo/],
  ]) {
    const get = extra => amandaReviewGuidance({ ...input, text, ...extra });
    assert.match(get({}), expected);
    for (const extra of [{urgent:true}, {professional:"daniel"}, {reason:"contact_preference_no_bot"},
      {relationship:{state:"active_postop"}}, {relationship:{hasPendingHumanTask:true}},
      {text:text+" Estou com falta de ar."}, {text:text+" Não me mande mais mensagens."}]) {
      assert.equal(get(extra), "");
    }
  }
});

test("previous and current explanations belong to the same procedure, never to the patient", async () => {
  const { hasConsultationExplanationInConversation } = await import("./patient-replies.mjs");
  for (const text of [
    "Na avaliação, a Dra. Amanda considera o rosto e o pescoço em conjunto para entender quais possibilidades fazem sentido para você.",
    procedureOpeningMicrovalue("lifting_facial"),
  ]) {
    const history = [{ role: "assistant", source: "bruna", text: "Olá! " + text }];
    assert.equal(hasConsultationExplanationInConversation(history, "lifting_facial"), true);
    assert.equal(hasConsultationExplanationInConversation(history, "lifting_cervical"), false);
    assert.equal(hasConsultationExplanationInConversation([{ role: "patient", text }], "lifting_facial"), false);
  }
  assert.match(procedureOpeningMicrovalue("lifting_facial"), /traços que quer preservar/);
  assert.match(procedureOpeningMicrovalue("protese_mama"), /sem ter escolhido o tamanho/);
  assert.doesNotMatch(procedureOpeningMicrovalue("ninfoplastia"), /foto|mostr|descrev/i);
});
