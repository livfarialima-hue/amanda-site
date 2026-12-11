import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  decideConversationAction,
} from "./conversation-action-controller.mjs";
import {
  validateOutboundReply,
} from "./outbound-reply-gate.mjs";
import { assessBrunaReplyExperience } from "./bruna-conversion-experience.mjs";
import { enforceCommercialEvidenceGuard } from "./lead-classifier.mjs";
import { consultationQuestionTopics } from "./patient-turn-context.mjs";
import { approvedProcedureInformationFacts } from "./lifting-information.mjs";
import { reviewedProcedureAnswers } from "./procedure-answers.mjs";
import { buildAdministrativeSideAnswer, buildProcedureContinuationReply } from "./patient-replies.mjs";
import { planAutomation, enrichAutomationPlanFromConversation } from "./whatsapp-automation.mjs";

import { buildConsultationQuestionBundle } from "./consultation-question-bundle.mjs";
import { deterministicReplyCoversPatientQuestions } from "./semantic-reply-policy.mjs";
import { selectAppointmentSlots } from "./appointment-suggestions.mjs";

const evalPath = fileURLToPath(
  new URL("./bruna-policy/conversation-evals.jsonl", import.meta.url),
);
const scenarios = readFileSync(evalPath, "utf8")
  .split(/\r?\n/)
  .filter(Boolean)
  .map((line) => JSON.parse(line));

test("the Bruna conversation eval set is synthetic, unique and broad", () => {
  assert.ok(scenarios.length >= 200);
  assert.equal(new Set(scenarios.map((scenario) => scenario.id)).size, scenarios.length);
  for (const scenario of scenarios) {
    assert.equal(scenario.source, "synthetic_from_recurring_pattern");
    assert.doesNotMatch(JSON.stringify(scenario), /\+55\d{10,13}|@(?:gmail|hotmail|outlook)\./i);
  }
});

test("the public catalog contains exactly the 37 reviewed answers in the general scenarios", () => {
  const catalog = JSON.parse(readFileSync(new URL("./bruna-policy/procedure-answers.json", import.meta.url), "utf8"));
  const approved = scenarios.filter(scenario => scenario.kind === "catalog" && scenario.id.startsWith("geral_"))
    .flatMap(scenario => scenario.expect.ids);
  assert.equal(new Set(approved).size, 37);
  assert.deepEqual(catalog.map(answer => answer.id).sort(), approved.sort());
});

test("the Bruna eval set measures conversion quality in addition to routing safety", () => {
  const qualityScenarios = scenarios.filter(
    (scenario) => scenario.qualityExpect,
  );
  assert.ok(qualityScenarios.length >= 4);
  assert.ok(
    qualityScenarios.some(
      (scenario) =>
        scenario.qualityExpect.conversionOutcome ===
        "contextualized_discovery",
    ),
  );
  assert.ok(
    qualityScenarios.some(
      (scenario) =>
        scenario.qualityExpect.conversionOutcome ===
        "availability_exploration",
    ),
  );
});

for (const scenario of scenarios) {
  test(`Bruna eval: ${scenario.id}`, () => {
    if (scenario.kind === "catalog") {
      const answers = reviewedProcedureAnswers({ ...scenario.input, includeIds: true });
      for (const id of scenario.expect.ids) {
        assert.ok(answers.some(answer => answer.id === id), id);
      }
      return;
    }
    if (scenario.kind === "voice") {
      const rating = assessBrunaReplyExperience({ body: scenario.body });
      assert.equal(rating.questionCount, scenario.expect.questions);
      assert.ok(rating.questionCount <= 1 && rating.withinPreferredLength);
      assert.equal(rating.policyLanguageReason, "");
      assert.equal(rating.toneScore, 2);
      return;
    }
    if (scenario.kind === "administrative") {
      const answer = buildAdministrativeSideAnswer(scenario.input);
      assert.equal(answer?.decision.replyCode ?? null, scenario.expect.code);
      return;
    }
    if (scenario.kind === "topics" || scenario.kind === "clinical_topics") {
      const topics = scenario.kind === "topics" ? consultationQuestionTopics(scenario.currentText)
        : approvedProcedureInformationFacts(scenario.input)?.topics;
      for (const topic of scenario.expect.topics) assert.ok(topics?.includes(topic), topic);
      return;
    }
    if (scenario.kind === "contextual_price_acceptance") {
      const decision = enrichAutomationPlanFromConversation(
        planAutomation({text:scenario.input.text,messageType:"text",platform:"WhatsApp direto"}),
        scenario.input.recentConversation,
      );
      for (const [key,value] of Object.entries(scenario.expect)) {
        assert.equal(decision[key],value,scenario.id+":"+key);
      }
      return;
    }
    if (scenario.kind === "classification_evidence") {
      const decision = enforceCommercialEvidenceGuard(scenario.input);
      for (const [key, value] of Object.entries(scenario.expect)) {
        assert.equal(decision[key], value, scenario.id + ":" + key);
      }
      return;
    }
    if (scenario.kind === "procedure_continuation") {
      const reply = buildProcedureContinuationReply(scenario.input);
      assert.ok(reply.length > 40 && Array.from(reply).length <= scenario.expect.maximumCharacters);
      assert.doesNotMatch(reply, /Eu sou|O que.*entender|\?|horários/i);
      assert.match(reply, /consulta/i);
      return;
    }
    if (scenario.kind === "action") {
      const decision = decideConversationAction(scenario.input);
      const comparable = {
        action: decision.action,
        maxQuestions: decision.replyContract?.maxQuestions,
        maxLinks: decision.replyContract?.maxLinks,
        requirePhotoDistanceLimit:
          decision.replyContract?.requirePhotoDistanceLimit,
        allowedResponseKind:
          decision.replyContract?.allowedResponseKind,
        allowCta: decision.replyContract?.allowCta,
        allowHoldingReply: decision.allowHoldingReply,
        minimumFollowupDelayHours:
          decision.minimumFollowupDelayHours,
      };
      for (const [key, value] of Object.entries(scenario.expect)) {
        assert.equal(comparable[key], value, `${scenario.id}:${key}`);
      }
      return;
    }

    const validation = validateOutboundReply({
      body: scenario.body,
      currentText: scenario.currentText,
      recentConversation: scenario.recentConversation || [],
      conversationAction: scenario.conversationAction,
    });
    assert.equal(validation.allowed, scenario.expect.allowed, scenario.id);
    assert.equal(validation.reason, scenario.expect.reason, scenario.id);

    if (scenario.qualityExpect) {
      const assessment = assessBrunaReplyExperience({
        body: scenario.body,
        procedure: scenario.procedure || "",
        kind: scenario.qualityKind || "standard",
      });
      const expected = scenario.qualityExpect;
      if (expected.minimumToneScore !== undefined) {
        assert.ok(
          assessment.toneScore >= expected.minimumToneScore,
          `${scenario.id}:toneScore`,
        );
      }
      if (expected.minimumSpecificityScore !== undefined) {
        assert.ok(
          assessment.specificityScore >= expected.minimumSpecificityScore,
          `${scenario.id}:specificityScore`,
        );
      }
      for (const key of [
        "conversionOutcome",
        "withinPreferredLength",
        "policyLanguageReason",
      ]) {
        if (expected[key] !== undefined) {
          assert.equal(
            assessment[key],
            expected[key],
            `${scenario.id}:${key}`,
          );
        }
      }
    }
  });
}

function conversionTurn(subject, previousReply, text) {
  const recentConversation = [
    { role: "user", source: "patient", text: subject },
    { role: "assistant", source: "bruna", text: previousReply },
  ];
  const initial = planAutomation({ text, messageType: "text" });
  const plan = enrichAutomationPlanFromConversation({ ...initial, currentText: text }, recentConversation);
  const action = decideConversationAction({ text, recentConversation, plan, messageType: "text", conversionExperienceEnabled: true });
  return { text, recentConversation, plan, action };
}

test("conversão: valor ambíguo após menção de consulta e cirurgia não autoriza uma faixa", () => {
  const { plan, action } = conversionTurn("Quero saber sobre otoplastia.",
    "Podemos falar da consulta de avaliação ou da cirurgia de otoplastia.", "E o valor?");
  assert.doesNotMatch(plan.replyCode ?? "", /PRICE-RANGE|CONSULTA-INFO/, "O turno ainda não escolheu qual preço.");
  assert.equal(action.replyContract.maxQuestions, 1);
});

test("conversão: preço explícito da consulta após falar de cirurgia mantém o objeto", () => {
  const { plan, action } = conversionTurn("Quero saber sobre otoplastia.",
    "Posso te orientar sobre a avaliação com a Dra. Amanda.", "Quanto custa a consulta?");
  assert.equal(plan.replyCode, "AMANDA-CONSULTA-INFO-01");
  assert.deepEqual(action.replyContract.unresolvedIntents, ["price_consultation"]);
});

test("conversão: consulta e lipo de papada isolada recebem as duas referências", () => {
  const turn = conversionTurn("Estou pesquisando lipo de papada.",
    "O que gostaria de saber?", "Quanto custa a consulta e quanto custa a lipo de papada isolada?");
  const bundle = buildConsultationQuestionBundle(turn);
  assert.ok(bundle?.priceAllowed);
  assert.match(bundle.body, /R\$ 500/);
  assert.match(bundle.body, /12 mil e R\$ 18 mil/);
  assert.match(bundle.body, /não é um orçamento fechado/i);
  assert.ok(validateOutboundReply({ body: bundle.body, currentText: turn.text,
    recentConversation: turn.recentConversation, conversationAction: turn.action }).allowed);
});

test("conversão: preço isolado não resolve hospital e escolha de anestesia", () => {
  const { plan, action } = conversionTurn("Estou considerando lifting facial.",
    "O que gostaria de entender?", "Quanto custa o lifting facial, o hospital está incluído e qual anestesia eu vou receber?");
  for (const intent of ["price_surgery", "lifting_hospital", "lifting_anesthesia"])
    assert.ok(action.replyContract.unresolvedIntents.includes(intent), intent);
  assert.equal(plan.replyCode, "LIFTING-PRICE-RANGE-01");
  assert.equal(deterministicReplyCoversPatientQuestions({ decision: { replyCode: plan.replyCode } }, action), false);
});

test("conversão: agradecimento depois de uma referência encerra sem convite", () => {
  const { action } = conversionTurn("Queria saber a faixa da otoplastia.",
    "A faixa é uma referência para planejamento.", "Entendi, obrigada.");
  assert.equal(action.action, "closed");
  assert.equal(action.replyContract.allowCta, false);
});

test("conversão: pedido de horário aproveita a preferência já informada", () => {
  const turn = conversionTurn("Quero uma avaliação para otoplastia.",
    "Posso verificar horários?", "Tem horário esta semana? Consigo terça à tarde.");
  assert.ok(turn.action.replyContract.unresolvedIntents.includes("scheduling"));
  const slots = [
    { day: "Terça-feira", date: "15/12/2026", time: "09:00" },
    { day: "Terça-feira", date: "15/12/2026", time: "15:00" },
  ];
  assert.equal(selectAppointmentSlots(slots, turn.text)[0].time, "15:00");
});

test("conversão: escolha depois de esclarecer o preço segue a fonte escolhida", () => {
  const question = "Você quer saber o valor da consulta, da cirurgia ou dos dois?";
  for (const [selection, consultation, surgery] of [
    ["Da consulta", true, false], ["Da cirurgia", false, true], ["Os dois", true, true],
  ]) {
    const turn = conversionTurn("Estou pesquisando otoplastia.", question, selection);
    const bundle = buildConsultationQuestionBundle(turn);
    assert.ok(bundle, selection);
    assert.equal(bundle.body.includes("R$ 500"), consultation, selection);
    assert.equal(bundle.body.includes("14 mil"), surgery, selection);
    const check = validateOutboundReply({ body:bundle.body, currentText:selection,
      recentConversation:turn.recentConversation, conversationAction:turn.action });
    assert.equal(check.allowed, true, selection + ": " + check.reason);
  }
});

test("conversão: valor sem complemento retoma a consulta presencial mais recente", () => {
  const turn = conversionTurn("Quero saber sobre otoplastia.",
    "A consulta com a Dra. Amanda é presencial.", "E o valor?");
  const bundle = buildConsultationQuestionBundle(turn);
  assert.match(bundle.body, /consulta presencial.*R\$ 500/i);
  assert.doesNotMatch(bundle.body, /mil/);
});

test("orientação geral e conclusões pessoais qualificadas passam por decisões distintas", () => {
  const catalog = JSON.parse(readFileSync(new URL("./bruna-policy/procedure-answers.json", import.meta.url), "utf8"));
  for (const scenario of scenarios.filter(s => s.id.startsWith("individual_") || s.id === "mini_individual")) {
    const check = body => validateOutboundReply({body, currentText:scenario.currentText, conversationAction:scenario.conversationAction});
    const approved = catalog.find(item => item.id === scenario.id.slice("individual_".length));
    const general = approved?.answer ?? "A escolha entre minilifting e lifting facial depende da avaliação.";
    assert.equal(check(general).allowed, true, scenario.id + ": " + check(general).reason);
    const personal = scenario.body.replace(/^No seu caso, /i, "No seu caso, provavelmente ");
    assert.equal(check(general + " " + personal + " A médica confirma na consulta.").allowed, false, scenario.id);
  }
  const checkBrief = (body, currentText) => validateOutboundReply({body,currentText,conversationAction:{action:"respond"}});
  assert.equal(checkBrief("Acho que basta, mas só a médica confirma.", "Pelo meu relato o mini basta?").reason, "remote_diagnosis_or_indication");
  assert.equal(checkBrief("Para saber se é seguro operar, a Dra. Amanda precisa avaliar seu histórico.", "Tenho olho seco. Posso operar?").allowed, true);
  assert.equal(checkBrief("Acho que basta.", "Para confirmar a consulta, meu nome basta?").allowed, true);
});

test("correção de transcrição preserva escolha, ambiguidade e escopo do pagamento", () => {
  for (const [text, remote] of [
    ["Na transcrição apareceu presencial, mas eu prefiro a consulta online.", true],
    ["No áudio saiu online mas quero consulta presencial.", false],
    ["Quero saber da consulta presencial ou online.", false],
    ["No áudio saiu presencial mas quero pagar online a consulta.", false],
    ["No áudio saiu presencial mas quero consulta online ou presencial.", false],
  ]) assert.equal(consultationQuestionTopics(text).includes("remote_consultation"), remote, text);
});
test("preço após aceite da busca de horários não repete o convite", () => {
  const recentConversation = [
    {role:"patient", text:"Quero saber sobre lipo de papada."},
    {role:"assistant", source:"bruna", text:"Se quiser, posso verificar opções de horário com a equipe."},
    {role:"patient", text:"Por favor, verifique."},
  ];
  const text = "Quanto custa a consulta com a Dra. Amanda?";
  const plan = planAutomation({text,messageType:"text"});
  const action = decideConversationAction({text,plan,recentConversation,messageType:"text",conversionExperienceEnabled:true});
  assert.equal(action.replyContract.offerLiveConsultationSlots, false);
  assert.ok(!action.replyContract.allowedCtaTypes.includes("availability_exploration"));
});
