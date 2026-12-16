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
import { planAutomation, enrichAutomationPlanFromConversation, isSchedulingRequest, isAvailabilityRequest } from "./whatsapp-automation.mjs";
import { PRICE_SUBJECT_QUESTION, priceChoiceRequest, priceSubjectQuestion } from "./patient-turn-context.mjs";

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
  assert.deepEqual(turn.action.replyContract.unresolvedIntents, ["price_consultation"]);
});

const research = "Estou pesquisando otoplastia com a Dra. Amanda.";
for (const [answer, topics] of [
  ["Só da consulta, por favor.", ["price_consultation"]],
  ["Primeiro o da avaliação", ["price_consultation"]],
  ["O da consulta por enquanto", ["price_consultation"]],
  ["Apenas o da cirurgia, obrigada!", ["price_surgery"]],
  ["O da cirurgia primeiro", ["price_surgery"]],
  ["Os dois, por gentileza", ["price_consultation", "price_surgery"]],
  ["Quero saber os dois, por favor", ["price_consultation", "price_surgery"]],
  ["Da consulta e da cirurgia", ["price_consultation", "price_surgery"]],
]) {
  test("escolha contextual do assunto sem abrir agenda — " + answer, () => {
    const turn = conversionTurn(research, PRICE_SUBJECT_QUESTION, answer);
    const copy = buildConsultationQuestionBundle(turn);
    assert.deepEqual(copy?.topics, topics);
    assert.deepEqual(turn.action.replyContract.unresolvedIntents, topics);
    assert.equal(turn.action.replyContract.allowCta, false);
    assert.equal(copy.body.includes("R$ 500"), topics.includes("price_consultation"));
    assert.equal(copy.body.includes("14 mil"), topics.includes("price_surgery"));
    assert.equal(validateOutboundReply({body:copy.body, currentText:answer,
      recentConversation:turn.recentConversation, conversationAction:turn.action}).allowed, true);
  });
}

test("recusa posterior bloqueia também faixas sem símbolo monetário misturadas ao valor permitido", () => {
  const text = "Qual o valor da consulta, sem orçamento da otoplastia?";
  const turn = conversionTurn(research, PRICE_SUBJECT_QUESTION, text);
  assert.deepEqual(turn.action.replyContract.unresolvedIntents, ["price_consultation"]);
  for (const suffix of ["A cirurgia fica entre 8 mil e 14 mil.", "A cirurgia custa 10000.", "A cirurgia custa R$ 8 mil."]) {
    const gate = validateOutboundReply({body:"A consulta custa R$ 500. " + suffix, currentText:text, conversationAction:turn.action});
    assert.equal(gate.reason, "price_declined", suffix);
  }
});

test("a escolha curta não recupera a cirurgia anterior após mudança de assunto ou de pessoa", () => {
  for (const correction of ["Na verdade quero saber sobre lifting", "Agora é outra cirurgia", "Agora é para minha filha"]) {
    const recentConversation = [{role:"user",text:research}, {role:"user",text:correction},
      {role:"assistant",source:"bruna",text:PRICE_SUBJECT_QUESTION}];
    const text = "Só a cirurgia, por favor";
    const plan = enrichAutomationPlanFromConversation(planAutomation({text}),recentConversation);
    const bundle = buildConsultationQuestionBundle({plan,text,recentConversation});
    assert.equal(plan.procedure, null, correction);
    assert.equal(bundle?.needsPriceClarification, true, correction);
    assert.doesNotMatch(bundle.body, /R\$|otoplastia/i);
  }
});

test("a troca explícita de profissional bloqueia valores herdados da Amanda", () => {
  for (const correction of ["Agora é para o Dr. Daniel.", "Na verdade, é para cardiologia.", "É com o Dr. Daniel."]) {
    const history = [{role:"user",text:"Quero uma consulta com a Dra. Amanda."},{role:"user",text:correction}];
    const text = "Quanto é pra agendar?";
    const plan = enrichAutomationPlanFromConversation(planAutomation({text}), history);
    assert.equal(plan.professional, "daniel", correction);
    assert.equal(plan.automaticAllowed,false);
    const answer = "Só a consulta, por favor";
    const recentConversation = [...history,{role:"user",text},{role:"assistant",source:"bruna",text:priceSubjectQuestion(text)}];
    const next = enrichAutomationPlanFromConversation(planAutomation({text:answer}), recentConversation);
    assert.equal(buildConsultationQuestionBundle({plan:next,text:answer,recentConversation}),null);
    assert.equal(next.automaticAllowed,false);
  }
});

test("consulta e sinal sem profissional conhecido conservam a pendência com a equipe", () => {
  for (const answer of ["Os dois", "A consulta e o sinal","O sinal e a consulta"]) {
    const turn = conversionTurn("Quanto é pra agendar?",priceSubjectQuestion("Quanto é pra agendar?"),answer);
    assert.equal(turn.plan.paymentReview,true,answer);
    assert.equal(turn.action.action,"wait_team");
    assert.equal(turn.action.allowHoldingReply,false);
  }
});

test("a modalidade indicada antes do preço permanece na resposta curta", () => {
  for (const mode of ["por vídeo", "à distância", "on-line", "remota", "por videochamada"]) {
    const turn = conversionTurn(research, "A consulta com a Dra. Amanda é " + mode + ".", "E o valor?");
    assert.match(buildConsultationQuestionBundle(turn)?.body || "", /consulta online/, mode);
  }
  for (const text of ["Gostaria de marcar uma teleconsulta.", "Preciso agendar uma consulta online."]) {
    const turn = conversionTurn(text, priceSubjectQuestion("Quanto é pra agendar?"),"Só a consulta");
    assert.equal(priceChoiceRequest(turn.text,turn.recentConversation), "Qual o valor da consulta online?");
  }
});

test("o contexto de preço exige uma escolha explícita e a última pergunta da clínica intacta", () => {
  const clinic = text => ({role:"assistant",source:"bruna",text});
  const patient = text => ({role:"user",source:"paciente",text});
  const last = clinic(PRICE_SUBJECT_QUESTION);
  for (const text of ["Sim", "Pode ser", "O primeiro", "Só da consulta e qual hospital?",
    "Da consulta não", "Não quero os dois", "Os dois, menos a cirurgia", "Da cirurgia da minha filha",
    "Os dois e quero agendar", "Da consulta ou da cirurgia?", "Os dois, estou com falta de ar"]) {
    assert.equal(priceChoiceRequest(text, [last]), "", text);
  }
  for (const intervening of [patient("Mudei de assunto"), clinic("Qual horário prefere?"),
    clinic("Você quer saber sobre a recuperação ou sobre a cirurgia?"), patient(""), clinic("")]) {
    assert.equal(priceChoiceRequest("Os dois, por favor", [last,intervening]), "");
  }
  assert.equal(priceChoiceRequest("Da consulta", [patient(PRICE_SUBJECT_QUESTION)]), "");
  assert.equal(priceChoiceRequest("O da consulta", [clinic("Você quer saber o valor da consulta ou da cirurgia?"),
    patient("O da consulta")]), "Qual o valor da consulta?");
  assert.equal(priceChoiceRequest("Só da consulta", [last,patient("Só da consulta")]), "Qual o valor da consulta?");
});

test("uma recusa de valores não vira cotação e bloqueia inclusive uma resposta atrasada", () => {
  for (const text of ["Não me mandem valores", "Não me envie o preço da consulta", "Não quero saber o preço da avaliação",
    "Prefiro não receber faixas de valores", "Sem valores por enquanto", "Por favor, não quero valores."]) {
    const turn = conversionTurn(research, PRICE_SUBJECT_QUESTION, text);
    assert.equal(turn.plan.automaticAllowed, false, text);
    assert.equal(turn.action.action, "wait_patient", text);
    assert.equal(isSchedulingRequest(text), false);
    assert.equal(turn.action.replyContract.allowCta, false);
    for (const body of ["A consulta custa R$ 500.", "A faixa é de R$ 8 mil a R$ 14 mil."]) {
      assert.equal(validateOutboundReply({body, currentText:text, conversationAction:{action:"respond"}}).reason, "price_declined");
    }
  }
});

test("a recusa de um valor preserva uma pergunta independente e a modalidade solicitada", () => {
  const fee = "A consulta presencial com a Dra. Amanda custa R$ 500.";
  for (const text of ["Não me mandem valores da cirurgia. Qual o valor da consulta?",
    "Não quero o preço da cirurgia, só o da consulta.", "Não me enviem o valor da cirurgia, quanto custa a avaliação?"]) {
    const turn = conversionTurn(research, PRICE_SUBJECT_QUESTION, text);
    assert.equal(turn.action.action, "respond", text);
    assert.deepEqual(turn.action.replyContract.unresolvedIntents, ["price_consultation"]);
    const gate = body => validateOutboundReply({body,currentText:text,conversationAction:turn.action});
    assert.equal(gate(fee).allowed, true, text);
    assert.equal(gate(fee + " A cirurgia custa R$ 8 mil.").reason, "price_declined");
  }
  const surgery = "Não me passem o preço da consulta. Quanto custa a otoplastia?";
  const turn = conversionTurn(research, PRICE_SUBJECT_QUESTION, surgery);
  assert.deepEqual(turn.action.replyContract.unresolvedIntents, ["price_surgery"]);
  assert.equal(validateOutboundReply({body:fee, currentText:surgery, conversationAction:turn.action}).reason, "price_declined");
  assert.deepEqual(consultationQuestionTopics("Não me enviem valores. Qual o preço da consulta online?"), ["price_consultation","remote_consultation"]);
  assert.deepEqual(consultationQuestionTopics("A consulta é sem custo?"), ["price_consultation"]);
  assert.deepEqual(consultationQuestionTopics("Não quero preços. Como funciona a avaliação?"), []);
});

test("a pergunta sobre o custo de marcar não pede horários nem retoma uma faixa cirúrgica", () => {
  for (const text of ["Quanto é pra agendar?", "Qual o valor para marcar?", "E quanto custa pra agendar a avaliação?",
    "Quanto fica para marcar uma consulta, por favor?"]) {
    const turn = conversionTurn(research, "Quais dias da semana funcionam para você?", text);
    assert.equal(turn.plan.reason, "price_subject_clarification", text);
    assert.equal(turn.plan.procedure, null);
    assert.equal(isSchedulingRequest(text), false);
    assert.equal(isAvailabilityRequest(text), false);
    assert.equal(turn.action.replyContract.allowCta, false);
    assert.equal(turn.action.replyContract.maxQuestions, 1);
    assert.deepEqual(turn.action.replyContract.unresolvedIntents, ["payment_terms"]);
  }
  for (const text of ["Quero agendar", "Quero marcar uma consulta", "Quais horários tem amanhã?"]) {
    assert.equal(isSchedulingRequest(text), true);
  }
  assert.equal(isAvailabilityRequest("Quero agendar uma avaliação"), true);
  assert.equal(planAutomation({text:"Qual o valor da consulta?"}).reason, "consultation_information_request");
});

test("acerto de pagamento segue para a equipe mesmo com cirurgia no histórico", () => {
  for (const text of ["Já paguei esse valor, receberam?", "O valor que paguei está certo?",
    "Fiz o Pix da consulta. Vocês receberam?", "Paguei o sinal ontem, segue o comprovante.",
    "Vou fazer o pagamento no valor combinado. Preciso da nota fiscal.",
    "Já fiz o pagamento integral.\nQuanto falta?", "Transferi o valor ontem e não recebi o recibo."]) {
    const turn = conversionTurn(research, "Posso explicar os valores?", text);
    assert.equal(turn.plan.reason, "existing_patient_administrative_followup", text);
    assert.equal(turn.plan.automaticAllowed, false);
    assert.equal(turn.action.action, "wait_team");
    assert.equal(turn.action.replyContract.allowCta, false);
    assert.equal(turn.action.replyContract.unresolvedIntents.includes("price_surgery"), false);
    assert.equal(buildConsultationQuestionBundle(turn), null);
  }
  assert.equal(planAutomation({text:"Já paguei, mas estou com falta de ar"}).reason, "possible_urgent_symptoms");
  for (const text of ["Posso pagar no Pix?", "Qual é o valor da consulta no cartão?",
    "Como funciona o pagamento?", "Nunca paguei uma consulta particular, quanto custa?",
    "Se eu pagar o valor integral tem desconto?"]) {
    assert.notEqual(planAutomation({text}).reason, "existing_patient_administrative_followup", text);
  }
});

test("o pedido de informação de quem está pesquisando recebe resposta sem pressão para marcar", () => {
  for (const opening of ["Por enquanto, só quero saber", "Estou só pesquisando", "Ainda estou comparando",
    "Quero apenas uma informação", "Prefiro não agendar agora"]) {
    const text = opening + ". Qual o valor da consulta?";
    const turn = conversionTurn(research, "O que gostaria de saber?", text);
    assert.equal(turn.action.action, "respond", text);
    assert.deepEqual(turn.action.replyContract.unresolvedIntents, ["price_consultation"]);
    assert.equal(turn.action.replyContract.consultationNextStep, "answer_only", text);
    assert.equal(turn.action.replyContract.allowCta, false, text);
  }
  const next = conversionTurn("Estou só pesquisando.", "A consulta é presencial.", "Quero agendar. Tem horário de manhã?");
  assert.ok(next.action.replyContract.unresolvedIntents.includes("scheduling"));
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
