import { BRUNA_INTRODUCTION } from "./patient-facing-identity.mjs";
import { usableProfileFirstName } from "./profile-name.mjs";
import { preservesKnowledgeLiterals } from "./knowledge-wording.mjs";
import { isPatientPhotoAssessmentRequest, consultationQuestionTopics } from "./patient-turn-context.mjs";

const KNOWLEDGE_PREFIX = "KB:";

export const UNKNOWN_CLARIFICATION_CODE = "UNKNOWN-CLARIFY-01";
export const UNKNOWN_REVIEW_CODE = "UNKNOWN-REVIEW-01";
export const HUMAN_LEARNING_PROTOCOL = "human-learning-v2";

const HIGH_RISK_PATTERNS = [
  /\b(?:urg[eê]ncia|emerg[eê]ncia|samu|pronto\s+socorro)\b/i,
  /\b(?:dor\s+forte|falta\s+de\s+ar|desmaio|hemorragia|sangramento\s+intenso)\b/i,
  /\b(?:foto|imagem|exame|laudo|diagn[oó]stico|prescri[cç][aã]o|receita|medicamento)\b/i,
  /\b(?:complica[cç][aã]o|infec[cç][aã]o|febre|secre[cç][aã]o|p[oó]s[- ]operat[oó]rio)\b/i,
  /\b(?:valor\s+exato|or[cç]amento\s+final|negociar|desconto|condi[cç][aã]o\s+especial)\b/i,
];

const MINOR_CONTEXT_PATTERNS = [
  /\b(?:crian[cç]a|beb[eê]|rec[eé]m[- ]nascid[oa]|menor(?:\s+de\s+idade)?|pedi[aá]tric[oa])\b/i,
  /\b(?:menino|menina|adolescente|paciente)\b[\s\S]{0,40}\b(?:[0-9]|1[0-7])\s*anos?\b/i,
  /\b(?:meu|minha|nosso|nossa)\s+(?:filh[oa]|net[oa]|sobrinh[oa])\b[\s\S]{0,40}\b(?:[0-9]|1[0-7])\s*(?:anos?|meses?)\b/i,
];

const MEDIUM_RISK_PATTERNS = [
  /\b(?:cirurgia|procedimento|t[eé]cnica|anestesia|hospital|interna[cç][aã]o)\b/i,
  /\b(?:recupera[cç][aã]o|cicatriz|resultado|risco|retorno|afastamento)\b/i,
  /\b(?:lifting|mini\s*lifting|blefaroplastia|rinoplastia|lipoaspira[cç][aã]o)\b/i,
];

function limitText(value, maximumLength = 1_200) {
  return Array.from(String(value || "").trim())
    .slice(0, maximumLength)
    .join("");
}

function normalizeMode(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim()
    .toLowerCase();
}

export function normalizeKnowledgeContext(value) {
  const candidates = Array.isArray(value?.candidates)
    ? value.candidates
        .slice(0, 40)
        .map((candidate) => ({
          id: limitText(candidate?.id, 80),
          subject: limitText(candidate?.subject, 160),
          answer: limitText(candidate?.answer, 1_200),
          mode: limitText(candidate?.mode, 80),
          risk: limitText(candidate?.risk, 40),
          boundaries: limitText(candidate?.boundaries, 500),
          procedure: limitText(candidate?.procedure, 120),
          source: limitText(candidate?.source, 200),
          version: limitText(candidate?.version, 80),
          snapshotVersion: limitText(candidate?.snapshotVersion, 80),
          validUntil: limitText(candidate?.validUntil, 40),
          keywords: limitText(
            candidate?.keywords || candidate?.examples,
            500,
          ),
        }))
        .filter((candidate) => candidate.id && candidate.answer)
    : [];
  const pending = value?.pendingQuestion;

  return {
    candidates,
    pendingQuestion:
      pending && typeof pending === "object"
        ? {
            id: limitText(pending.id || pending.eventId, 200),
            questionRevision: limitText(pending.questionRevision, 64),
            conversationRevision: limitText(pending.conversationRevision, 64),
            opportunityId: limitText(pending.opportunityId, 120),
            professional: limitText(pending.professional, 80),
            subject: limitText(pending.subject, 160),
            question: limitText(pending.question, 3_000),
            risk: limitText(pending.risk, 40),
            procedure: limitText(pending.procedure, 120),
            clarificationCount: Math.max(
              0,
              Number(pending.clarificationCount) || 0,
            ),
          }
        : null,
  };
}

export function knowledgeRuleId(decision) {
  const replyCode = String(decision?.replyCode || "").trim();
  return replyCode.startsWith(KNOWLEDGE_PREFIX)
    ? replyCode.slice(KNOWLEDGE_PREFIX.length).trim()
    : "";
}

export function isKnowledgeDecision(decision) {
  return Boolean(knowledgeRuleId(decision));
}

export function isUnknownClarificationDecision(decision) {
  return decision?.replyCode === UNKNOWN_CLARIFICATION_CODE;
}

export function isUnknownReviewDecision(decision) {
  return decision?.replyCode === UNKNOWN_REVIEW_CODE;
}

export function shouldDigestLearningDecision(decision) {
  return (
    isUnknownReviewDecision(decision) ||
    String(decision?.reviewReason || "").startsWith("unknown_digest:")
  );
}

export function learningSubject(decision, fallback = "Dúvida não mapeada") {
  const reviewReason = String(decision?.reviewReason || "");
  const separator = reviewReason.indexOf(":");
  const raw = separator >= 0 ? reviewReason.slice(separator + 1) : "";

  return (
    limitText(raw.replaceAll("_", " "), 160) ||
    limitText(decision?.procedure, 160) ||
    fallback
  );
}

export function classifyLearningRisk({ text, reviewReason, procedure } = {}) {
  const combined = [text, reviewReason, procedure].filter(Boolean).join(" ");
  if (
    isMinorContext(combined) ||
    HIGH_RISK_PATTERNS.some((pattern) => pattern.test(combined))
  ) {
    return "Alto";
  }
  if (MEDIUM_RISK_PATTERNS.some((pattern) => pattern.test(combined))) {
    return "Médio";
  }
  return "Baixo";
}

export function isMinorContext(value) {
  const text = String(value || "");
  return MINOR_CONTEXT_PATTERNS.some((pattern) => pattern.test(text));
}

function invalidKnowledgeDecision(
  decision,
  reason,
  internalSuggestion = "",
) {
  return {
    ...decision,
    route: "human_review",
    confidence: "low",
    automaticAllowed: false,
    replyCode: UNKNOWN_REVIEW_CODE,
    suggestedReply: limitText(internalSuggestion, 1_200),
    reviewReason: `unknown_digest:${reason}`,
  };
}

export function applyKnowledgeDecisionGuard(decision, rawContext) {
  const context = normalizeKnowledgeContext(rawContext);
  const ruleId = knowledgeRuleId(decision);

  // An approved fact is not permission to answer the whole current request.
  // Preserve the semantic route before resolving KB or clarification codes.
  if (ruleId || isUnknownClarificationDecision(decision)) {
    if (decision?.urgent === true) {
      return { ...decision, route: "human_review", automaticAllowed: false, suggestedReply: "" };
    }
    if (["ignore", "appointment_review", "daniel_greeting_and_alert"].includes(decision?.route)) {
      return { ...decision, automaticAllowed: false, suggestedReply: "" };
    }
    if (decision?.route !== "standard_reply" || decision?.automaticAllowed !== true || decision?.confidence !== "high") {
      const reason = String(decision?.reviewReason || "").startsWith("unknown_digest:")
        ? learningSubject(decision).replaceAll(" ", "_")
        : "conhecimento_aprovado_nao_cobre_pedido";
      return invalidKnowledgeDecision(decision, reason);
    }
  }

  if (ruleId) {
    const candidate = context.candidates.find(
      (item) => item.id.toLowerCase() === ruleId.toLowerCase(),
    );
    const automaticMode = normalizeMode(candidate?.mode) === "automatica";
    const lowRisk = normalizeMode(candidate?.risk) === "baixo";

    if (!candidate || !automaticMode || !lowRisk) {
      const candidateRisk = normalizeMode(candidate?.risk);
      const candidateMode = normalizeMode(candidate?.mode);
      const internalSuggestion =
        candidate &&
        candidateRisk !== "alto" &&
        candidateMode !== "nunca automatica"
          ? candidate.answer
          : "";
      return invalidKnowledgeDecision(
        decision,
        "resposta_aprovada_invalida",
        internalSuggestion,
      );
    }

    const replyWording = candidate.id.toUpperCase() === "KB-ADMIN-PARTICULAR" ? "approved_exact" : decision.replyWording;
    return {
      ...decision,
      route: "standard_reply",
      confidence: "high",
      automaticAllowed: true,
      replyWording,
      suggestedReply: replyWording === "contextual" &&
        String(decision.suggestedReply || "").trim() &&
        String(decision.suggestedReply).length <= 1200 &&
        preservesKnowledgeLiterals(decision.suggestedReply, candidate.answer)
          ? decision.suggestedReply.trim() : candidate.answer,
      reviewReason: `knowledge:${candidate.id}`,
    };
  }

  if (isUnknownClarificationDecision(decision)) {
    if ((context.pendingQuestion?.clarificationCount || 0) >= 1) {
      return invalidKnowledgeDecision(decision, "esclarecimento_ja_solicitado");
    }

    const question = limitText(decision?.suggestedReply, 300);
    if (!question || !question.includes("?")) {
      return invalidKnowledgeDecision(decision, "esclarecimento_invalido");
    }

    return {
      ...decision,
      route: "standard_reply",
      confidence: "high",
      automaticAllowed: true,
      suggestedReply: question,
      reviewReason:
        String(decision?.reviewReason || "").startsWith(
          "unknown_clarification:",
        )
          ? decision.reviewReason
          : "unknown_clarification:duvida_nao_mapeada",
    };
  }

  if (isUnknownReviewDecision(decision)) {
    const guarded = invalidKnowledgeDecision(
      decision,
      learningSubject(decision, "duvida_nao_mapeada").replaceAll(" ", "_"),
      decision?.suggestedReply,
    );
    return { ...guarded, ...(decision.partialAnswer ? {
      partialAnswer: decision.confidence === "high" && decision.automaticAllowed === false
        ? { ...decision.partialAnswer, semanticConfidence: "high" } : null,
    } : {}) };
  }

  return decision;
}

// A semantic veto still owns the unresolved request. Only explicitly cited,
// low-risk approved facts can be included in the acknowledgement to the patient.
export function approvedPartialAnswer(decision, rawContext) {
  if (decision?.route !== "human_review" || decision.automaticAllowed !== false ||
      (decision.confidence !== "high" && decision.partialAnswer?.semanticConfidence !== "high") || decision.urgent ||
      decision.replyCode !== UNKNOWN_REVIEW_CODE) return null;
  const ids = decision.partialAnswer?.knowledgeIds;
  const pending = String(decision.partialAnswer?.pendingQuestion || "").trim();
  if (!Array.isArray(ids) || !ids.length || ids.length > 2 || !pending || pending.length > 240) return null;
  const context = normalizeKnowledgeContext(rawContext);
  const candidates = [...new Set(ids)].map(id => context.candidates.find(c => c.id === id));
  if (candidates.some(c => !c || normalizeMode(c.mode) !== "automatica" || normalizeMode(c.risk) !== "baixo")) return null;
  const answer = candidates.map(c => c.answer).join(" ");
  if (answer.length > 850) return null;
  return { answer, pendingQuestion: pending, knowledgeIds: candidates.map(c => c.id) };
}

export function buildSafeInternalReviewSuggestion({
  decision,
  risk,
} = {}) {
  if (
    !isUnknownReviewDecision(decision) ||
    decision?.route !== "human_review" ||
    decision?.automaticAllowed !== false ||
    decision?.urgent === true ||
    normalizeMode(risk) === "alto"
  ) {
    return "";
  }

  return limitText(decision?.suggestedReply, 1_200);
}

export function buildUnknownHoldingReply({
  patientName,
  introduceBruna,
  currentText = "",
  reviewReason = "",
  procedure = "",
  allowNameQuestion = true,
} = {}) {
  const pediatricAcknowledgement =
    buildPediatricReviewAcknowledgement({
      patientName,
      introduceBruna,
      currentText,
      allowNameQuestion,
    });
  if (pediatricAcknowledgement) return pediatricAcknowledgement;

  const firstName = usableProfileFirstName(patientName);
  const greeting = firstName ? `Olá, ${firstName}!` : "Olá!";
  const introduction = introduceBruna
    ? ` ${BRUNA_INTRODUCTION}`
    : "";
  // This is only a handoff acknowledgement, never a way around a semantic
  // veto. Name an assessment only when it is the stated reason for review,
  // not just because photos appear beside another unresolved question.
  // The caller must retain the verified internal alert receipt.
  const individualAssessmentReview = /(?:avaliacao|indicacao|orcamento)[_ -]+individual|foto[_ -]+clinica/i.test(
    String(reviewReason || "").normalize("NFD").replace(/\p{M}/gu, ""),
  );
  if (individualAssessmentReview && isPatientPhotoAssessmentRequest(currentText)) {
    return `${greeting}${introduction} Vou encaminhar seu pedido de avaliação individual à equipe.`;
  }
  // The unresolved subject is the semantic result, not every earlier word in
  // the patient's request. Text-only callers keep their existing fallback.
  const combined = reviewReason ? String(reviewReason).replace(/[_-]/g, ' ') : currentText;
  const procedureLabel = /^(unknown|null|undefined|desconhecid[oa])$/i.test(String(procedure).trim()) ? "" : String(procedure || "")
    .replaceAll("_", " ")
    .trim();
  let pendingTopic = "";

  // A confirmed semantic subject owns the acknowledgement; broad words such
  // as "orçamento" or "agendar" must not replace the question being reviewed.
  const reviewSubject = String(reviewReason).normalize('NFD').replace(/\p{M}/gu, '').replace(/[_-]/g, ' ');
  if (consultationQuestionTopics(reviewSubject).includes('remote_consultation')) {
    pendingTopic = "como pode ser feita a avaliação online para orientar seu planejamento";
  } else if (/parcel|desconto|juros|condi[cç][aã]o\s+de\s+pagamento/i.test(combined)) {
    pendingTopic = "as condições de pagamento que você perguntou";
  } else if (/valor|pre[cç]o|or[cç]amento|faixa/i.test(combined)) {
    pendingTopic = procedureLabel
      ? `a informação de valor para ${procedureLabel}`
      : "a informação de valor do procedimento";
  } else if (/agenda|agendar|hor[aá]rio|disponibilidade|marcar/i.test(combined)) {
    pendingTopic = "a disponibilidade para a avaliação";
  } else if (/conv[eê]nio|plano\s+de\s+sa[uú]de|reembolso/i.test(combined)) {
    pendingTopic = "a regra do plano de saúde que você perguntou";
  } else if (/document|termo|exame|laudo|nota\s+fiscal/i.test(combined)) {
    pendingTopic = "o documento que você mencionou";
  } else if (/recuper|afastamento|cicatriz|anestesia|hospital/i.test(combined)) {
    pendingTopic = procedureLabel
      ? `sua dúvida sobre ${procedureLabel}`
      : "sua dúvida sobre o procedimento";
  }

  return pendingTopic
    ? `${greeting}${introduction} Vou confirmar ${pendingTopic} com a equipe antes de te responder por aqui.`
    : "";
}

export function buildPediatricReviewAcknowledgement({
  patientName,
  introduceBruna,
  currentText = "",
  allowNameQuestion = true,
} = {}) {
  if (!isMinorContext(currentText)) return "";

  const firstName = usableProfileFirstName(patientName);
  const greeting = firstName ? `Olá, ${firstName}!` : "Olá!";
  const introduction = introduceBruna
    ? ` ${BRUNA_INTRODUCTION}`
    : "";
  const nameQuestion =
    !firstName && introduceBruna && allowNameQuestion
      ? " Como posso te chamar?"
      : "";

  return `${greeting}${introduction} Obrigada por explicar. Como se trata de uma criança, vou encaminhar sua mensagem para a equipe responsável confirmar a orientação mais adequada para esse caso.${nameQuestion}`;
}
