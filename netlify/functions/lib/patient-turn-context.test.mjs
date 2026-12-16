import assert from "node:assert/strict";
import test from "node:test";
import { wantsInformationOnly, withoutNegatedSchedulingMentions } from "./patient-turn-context.mjs";
import { enrichAutomationPlanFromConversation, isSchedulingRequest, planAutomation } from "./whatsapp-automation.mjs";
import { decideConversationAction } from "./conversation-action-controller.mjs";
import { buildSurgicalPriceSuggestedReply } from "./surgical-price-review.mjs";
import { validateOutboundReply } from "./outbound-reply-gate.mjs";

const patient = text => ({role: "user", source: "patient", text});
const clinic = text => ({role: "assistant", source: "bruna", text});
function actionFor(text, recentConversation = []) {
  const plan = enrichAutomationPlanFromConversation(planAutomation({text, messageType: "text"}), recentConversation);
  return decideConversationAction({
    text, plan, recentConversation, messageType: "text",
    schedulingRequest: isSchedulingRequest(text), conversionExperienceEnabled: true,
  });
}

test("uma negativa de agenda continua permitindo responder o valor da consulta", () => {
  for (const text of [
    "Não estou querendo marcar agora. Qual o valor da consulta?",
    "Ainda não penso em marcar. Qual o valor da consulta?",
    "Não tô pensando em agendar, quanto custa a consulta?",
    "Quero marcar uma consulta, mas antes preciso saber o valor da consulta.",
  ]) {
    assert.equal(isSchedulingRequest(text), false, text);
    const action = actionFor(text);
    assert.equal(action.action, "respond", text);
    assert.deepEqual(action.replyContract.unresolvedIntents, ["price_consultation"], text);
    assert.deepEqual(action.replyContract.allowedCtaTypes, [], text);
    const gate = body => validateOutboundReply({body, currentText: text, conversationAction: action});
    assert.ok(gate("A consulta presencial com a Dra. Amanda custa R$ 500.").allowed);
    assert.equal(gate("A consulta custa R$ 500. Não quer ver horários?").allowed, false);
  }
});

test("quem está decidindo ou planejando gastos recebe a informação sem convite", () => {
  for (const text of [
    "Estou só olhando. Quanto custa a consulta?",
    "Estou vendo com calma. Quanto custa a consulta?",
    "Estou juntando dinheiro. Quanto custa a consulta?",
    "Só pra eu me programar, quanto custa a consulta?",
    "Quanto custa a consulta? Vou conversar com a minha filha.",
    "Vou ver com meu esposo. Quanto custa a consulta?",
    "Ainda não sei se quero operar, como funciona a consulta?",
  ]) {
    assert.ok(wantsInformationOnly(text), text);
    const action = actionFor(text);
    assert.equal(action.action, "respond", text);
    assert.equal(action.replyContract.consultationNextStep, "answer_only", text);
    assert.deepEqual(action.replyContract.allowedCtaTypes, [], text);
  }
});

test("pedir só uma estimativa preserva a faixa autorizada e as ressalvas", () => {
  for (const currentText of [
    "Só quero uma noção de preço da otoplastia.",
    "Quanto custa a otoplastia? Quero só uma estimativa.",
  ]) {
    const conversationAction = actionFor(currentText);
    const body = buildSurgicalPriceSuggestedReply({procedure: "otoplastia", currentText, directToPatient: true});
    assert.match(body, /R\$ 8 mil e R\$ 14 mil/);
    assert.match(body, /não é um orçamento fechado/);
    assert.doesNotMatch(body, /se quiser|me conta|agendar|horários/i);
    assert.deepEqual(conversationAction.replyContract.allowedCtaTypes, []);
    assert.ok(validateOutboundReply({body, currentText, conversationAction}).allowed);
  }
});

test("uma fala da equipe ou uma menção incidental não sinaliza indecisão da paciente", () => {
  for (const text of [
    "Estou vendo com calma os horários que você mandou.",
    "Quero só uma estimativa de tempo de consulta.",
    "Não estou só olhando. Quero marcar.",
    "Não quero só uma estimativa, quero agendar.",
    "Conversei com a minha filha e quero agendar.",
  ]) assert.equal(wantsInformationOnly(text, [clinic("Estou só olhando.")]), false, text);
  assert.equal(withoutNegatedSchedulingMentions("Não quer ver horários?"), "Não quer ver horários?");
});

test("um pedido posterior de agenda preserva a preferência sem confirmar reserva", () => {
  for (const first of ["Estou só olhando.", "Vou conversar com a minha filha.", "Ainda não penso em marcar."]) {
    const history = [patient(first), clinic("A consulta custa R$ 500.")];
    const action = actionFor("Agora quero agendar uma consulta com a Dra. Amanda.", history);
    assert.deepEqual(action.replyContract.allowedCtaTypes, ["preference_capture"], first);
    assert.equal(action.replyContract.allowAppointmentConfirmation, false);
  }
  const change = "Não estou querendo marcar agora, mas quero ver horários para sexta.";
  assert.match(withoutNegatedSchedulingMentions(change), /quero ver horários para sexta/);
  assert.ok(actionFor(change).replyContract.unresolvedIntents.includes("scheduling"));
});

test("não confunde o preço de outra pergunta com o da consulta", async () => {
  const { consultationQuestionTopics, isConsultationCostInquiry } = await import("./patient-turn-context.mjs");
  for (const text of [
    "Quero agendar uma consulta. Quanto custa a blefaroplastia?",
    "Quanto custa a otoplastia? Queria agendar a consulta.",
    "Quero marcar uma avaliação e saber o valor do lifting facial",
    "Quanto custa a otoplastia e como faço para agendar uma consulta?",
  ]) {
    assert.equal(isConsultationCostInquiry(text),false, text);
    assert.deepEqual(consultationQuestionTopics(text),["price_surgery","scheduling"],text);
  }
  for (const text of [
    "Não quero agendar uma consulta, só quero o valor da otoplastia",
    "Quero saber o preço da blefaroplastia antes da consulta.",
    "Antes de marcar a consulta, quanto custa a lipo de papada?",
    "Quero agendar uma consulta, mas antes preciso saber o valor da blefaroplastia.",
    "Quero agendar uma consulta, só que preciso ver primeiro quanto custa a otoplastia.",
  ]) assert.deepEqual(consultationQuestionTopics(text),["price_surgery"],text);
  assert.deepEqual(consultationQuestionTopics("Quanto custa a consulta para otoplastia?"),["price_consultation"]);
  assert.deepEqual(consultationQuestionTopics("Quanto custa a otoplastia e a consulta?"),["price_consultation","price_surgery"]);
  assert.deepEqual(consultationQuestionTopics("Qual o valor da consulta e da blefaroplastia?"),["price_consultation","price_surgery"]);
});

test("uma restrição para conversar no áudio não é preferência de consulta", () => {
  for (const text of [
    "Não desejo agendar uma consulta agora. Só consigo conversar depois das 15 horas, porque trabalho pela manhã. Como funciona a avaliação presencial?",
    "Quero entender o que levar no dia em que decidir marcar. Por enquanto, não procure horários para mim.",
    "Por enquanto não me envie horários. À tarde eu posso conversar. Como é a consulta?",
    "Não quero agendar. Só posso conversar pela manhã. Quanto custa a consulta?",
  ]) {
    const action = actionFor(text);
    assert.equal(isSchedulingRequest(text), false, text);
    assert.ok(!action.replyContract.unresolvedIntents.includes("scheduling"), text);
    assert.deepEqual(action.replyContract.allowedCtaTypes, [], text);
    assert.equal(action.replyContract.offerLiveConsultationSlots, false, text);
  }
  for (const text of [
    "Não desejo agendar agora, mas quero ver horários para a próxima semana.",
    "Não procure horários para mim hoje, mas pode agendar uma consulta para amanhã.",
  ]) assert.ok(actionFor(text).replyContract.unresolvedIntents.includes("scheduling"),text);
});
