import { usableProfileFirstName } from "./profile-name.mjs";
import { hasClearFacialInterest } from "./patient-turn-context.mjs";

const EXPERIENCE_DETAIL_PATTERN =
  /\b(?:h[aá]\s+quanto\s+tempo|quanto\s+tempo|quantos?\s+anos?|desde\s+quando|em\s+que\s+ano|quando)\b[\s\S]{0,120}\b(?:atua|atende|trabalha|formou|formada|concluiu|terminou|resid[eê]ncia|cirurgia\s+pl[aá]stica|experi[eê]ncia)\b|\b(?:tempo|anos?)\s+(?:de\s+)?(?:atua[cç][aã]o|experi[eê]ncia)\b/i;

const LIFTING_PATTERN = /\blifting\s+(?:facial|da\s+face)|\britidoplastia\b/i;

function firstName(value) {
  return usableProfileFirstName(value);
}

function greeting(value) {
  const name = firstName(value);
  return name ? `Olá, ${name}!` : "Olá!";
}

export function isProfessionalExperienceDetailRequest(value) {
  return EXPERIENCE_DETAIL_PATTERN.test(String(value || ""));
}

function unresolvedExperienceQuestion(currentText, recentConversation = []) {
  if (isProfessionalExperienceDetailRequest(currentText)) {
    return String(currentText || "").trim();
  }

  const turns = Array.isArray(recentConversation)
    ? recentConversation
    : [];

  for (let index = turns.length - 1; index >= 0; index -= 1) {
    const turn = turns[index];
    if (turn?.role === "assistant") return "";
    if (
      turn?.role === "patient" &&
      isProfessionalExperienceDetailRequest(turn.text)
    ) {
      return String(turn.text || "").trim();
    }
  }

  return "";
}

export function buildProfessionalFactPartialReview({
  currentText,
  recentConversation = [],
  patientName,
}) {
  const pendingQuestion = unresolvedExperienceQuestion(
    currentText,
    recentConversation,
  );

  if (!pendingQuestion) return null;

  const facialInterest = hasClearFacialInterest(currentText, recentConversation);
  const hasPreviousClinicReply = (
    Array.isArray(recentConversation) ? recentConversation : []
  ).some((turn) => turn?.role === "assistant");
  const name = firstName(patientName);
  const opening = hasPreviousClinicReply
    ? name
      ? `${name},`
      : ""
    : greeting(patientName);
  const subject = facialInterest && LIFTING_PATTERN.test(currentText)
    ? "Sim, a Dra. Amanda realiza lifting facial. Ela" : "A Dra. Amanda";
  const verifiedFact = `${subject} é médica desde 2017, fez residência médica em Cirurgia Plástica pela Unicamp (RQE 110472) e é membro da Sociedade Brasileira de Cirurgia Plástica (SBCP).`;
  const safeReply = [
    opening,
    verifiedFact,
    facialInterest && "Sua atuação tem foco em cirurgias da face.",
    "Sobre o tempo exato de atuação, vou confirmar essa informação com a equipe para te responder com precisão.",
  ].filter(Boolean).join(" ");

  return {
    safeReply,
    pendingQuestion,
    pendingDetail:
      "Confirmar o ano de conclusão da formação em Cirurgia Plástica e o tempo exato de atuação.",
    suggestedCompletion: name
      ? `${name}, confirmei com a equipe: a Dra. Amanda atua em Cirurgia Plástica desde [ANO CONFIRMADO], o que corresponde a [TEMPO CONFIRMADO].`
      : "Confirmei com a equipe: a Dra. Amanda atua em Cirurgia Plástica desde [ANO CONFIRMADO], o que corresponde a [TEMPO CONFIRMADO].",
  };
}

export function buildProfessionalFactReviewAlert({
  review,
  patientMessage,
  safeReplySent,
}) {
  if (!review) return String(patientMessage || "").trim();

  return [
    "PERGUNTA PARCIALMENTE RESPONDÍVEL",
    `Pergunta recebida: ${String(patientMessage || review.pendingQuestion).trim()}`,
    safeReplySent
      ? "Resposta segura já enviada automaticamente:"
      : "Resposta segura preparada; o envio automático não foi confirmado:",
    review.safeReply,
    `Pendente para a equipe: ${review.pendingDetail}`,
    "Sugestão de complemento após confirmar:",
    review.suggestedCompletion,
  ].join("\n");
}
