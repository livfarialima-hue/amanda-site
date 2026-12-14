import test from "node:test";
import assert from "node:assert/strict";

import {
  faceConversationText,
  faceQuestionTopic,
  faceTimesRequest,
  hasCampaignReferenceCode,
  inboundReplyPriority,
  isLikelyMarketingPrefilledMessage,
  isSiteServicePickerPrefill,
  MARKETING_PREFILL_TEMPLATE_ID,
  normalizeMarketingPrefillTemplateId,
} from "./marketing-prefill.mjs";
import {
  hasCampaignReferenceCode as legacyHasCampaignReferenceCode,
  inboundReplyPriority as legacyInboundReplyPriority,
} from "./whatsapp-automation.mjs";

const SITE_PICKER_MESSAGE = `Olá!
Origem do contato: Site LIV Faria Lima
Gostaria de agendar uma consulta
Cirurgia Plástica/Estética
Cardiologia`;

test("site service picker remains the highest-priority inbound prefill", () => {
  assert.equal(isSiteServicePickerPrefill(SITE_PICKER_MESSAGE), true);
  assert.equal(inboundReplyPriority(SITE_PICKER_MESSAGE), 10);
  assert.equal(inboundReplyPriority("Olá"), 30);
  assert.equal(inboundReplyPriority("Quero saber sobre a consulta"), 100);
});

test("marketing template ids fail closed to the known template", () => {
  assert.equal(
    normalizeMarketingPrefillTemplateId(" PROCEDURE_EVALUATION_V1 "),
    MARKETING_PREFILL_TEMPLATE_ID,
  );
  assert.equal(normalizeMarketingPrefillTemplateId("unknown"), "");
  assert.equal(
    isLikelyMarketingPrefilledMessage({
      templateId: MARKETING_PREFILL_TEMPLATE_ID,
    }),
    true,
  );
  assert.equal(isLikelyMarketingPrefilledMessage({ templateId: "unknown" }), false);
});

test("Google and Meta journey reference codes remain recognizable", () => {
  for (const value of ["Ref: G26CERV", "m26f01w", "campanha M26O01W-extra"]) {
    assert.equal(hasCampaignReferenceCode(value), true);
    assert.equal(
      legacyHasCampaignReferenceCode(value),
      hasCampaignReferenceCode(value),
    );
  }
  assert.equal(hasCampaignReferenceCode("X-FRONTO-01"), false);
});

test("legacy marketing exports remain compatible", () => {
  for (const text of [SITE_PICKER_MESSAGE, "Olá", "Quero uma avaliação"]) {
    assert.equal(legacyInboundReplyPriority(text), inboundReplyPriority(text));
  }
});

test("os botões de consulta e dúvida preservam texto da pessoa após a referência", () => {
  for (const [path, topic] of Object.entries({
    mastopexia:"mastopexia", "mastopexia-com-protese":"mastopexia com prótese",
    "mamoplastia-redutora":"mamoplastia redutora", "protese-de-mama":"prótese de mama",
    injetaveis:"procedimentos injetáveis", "lifting-cervical":"cervicoplastia (lifting cervical)",
    "lipo-de-papada":"lipo de papada", "lip-lifting":"lip lifting", otoplastia:"otoplastia",
    lipoaspiracao:"lipoaspiração", abdominoplastia:"abdominoplastia",
    "pos-bariatrica":"cirurgia pós-bariátrica", braquioplastia:"braquioplastia", ninfoplastia:"ninfoplastia",
  })) {
    const ref = "\n\nRef. SITE-" + path;
    const ask = "Olá! Gostaria de tirar uma dúvida com a equipe da Dra. Amanda sobre " + topic + ".";
    const times = "Olá! Gostaria de saber quais horários estão disponíveis para uma consulta com a Dra. Amanda sobre " + topic + ".";
    assert.equal(faceQuestionTopic(faceConversationText(ask + ref)), topic);
    assert.equal(faceQuestionTopic(faceConversationText(ask + ref + "\nTenho outra dúvida.")), "");
    assert.deepEqual(faceTimesRequest(faceConversationText(times + ref)), {addition:""});
    assert.deepEqual(faceTimesRequest(faceConversationText(times + ref + "\nNão quero contato.")), {addition:"Não quero contato."});
  }
});

test("a abertura de horários da otoplastia em adultos não se estende a crianças", () => {
  const adult = "Olá! Quais são os horários disponíveis para uma consulta de otoplastia em adultos com a Dra. Amanda?";
  for (const ref of [" Ref. OT01", "\nRef. SITE-OT01", ""]) {
    assert.deepEqual(faceTimesRequest(faceConversationText(adult + ref)), {addition:""});
    assert.deepEqual(faceTimesRequest(faceConversationText(adult + ref + "\nÉ para uma criança.")), {addition:"É para uma criança."});
  }
  assert.equal(faceTimesRequest("Olá! Gostaria de saber quais horários estão disponíveis para uma consulta com a Dra. Amanda sobre otoplastia para criança ou adolescente."), null);
  assert.equal(faceConversationText("Outra dúvida. Ref. OT01"), "Outra dúvida. Ref. OT01");
});
