import { UNKNOWN_CLARIFICATION_CODE } from "./knowledge-learning.mjs";
import { FIRST_PRICE_DISCLOSURE, hasApprovedSurgicalPriceDisclosure, hasApprovedGlobalSurgicalPriceDisclosure } from "./surgical-price-policy.mjs";
import { addressConsultationPreview } from "./profile-name.mjs";
import { preservesProtectedFacts } from "./protected-facts.mjs";
import { hasSpecificPatientRequest, isGenericPatientOpening } from "./patient-turn-context.mjs";

export const CONTEXT_CLARIFICATION_CODE = "CONTEXT-CLARIFY-01";
export const CONTEXT_REOPEN_CODE = "CONTEXT-REOPEN-01";
export const CONTEXT_CONTINUATION_CODE = "CONTEXT-CONTINUE-01";
export const COORDINATION_ACKNOWLEDGEMENT_CODE = "COORDINATION-ACK-01";

// A safe first greeting may be approved without the model choosing the routing
// clarification code. Keep the professional unknown and use only the existing
// neutral copy; never promote a review, refusal, or a substantive answer.
export function normalizeUnroutedInitialInquiryAssessment(result, {
  plan,
  recentConversation = [],
  clarificationReply = "",
  professionalClarificationReply = "",
} = {}) {
  const decision = result?.decision;
  const unknown = (value) => ["", "unknown"].includes(String(value || "").trim().toLowerCase());
  const current = String(plan?.currentText || "").normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();
  const ambiguousBooking = plan?.reason === "open_question_for_ai" &&
    /^(?:oi[!. ,]+|ola[!. ,]+)?(?:quero|queria|gostaria de|posso) (?:marcar|agendar) (?:uma )?consulta[!,. ]+(?:voces (?:fazem|atendem) online|pode ser online)[?.! ]*$/u.test(current);
  if (result?.status !== "completed" ||
      decision?.route !== "standard_reply" ||
      decision?.automaticAllowed !== true || decision?.confidence !== "high" ||
      decision?.urgent === true || (!ambiguousBooking && !unknown(decision?.professional)) ||
      !unknown(decision?.procedure) || recentConversation.length !== 0 ||
      plan?.route !== "standard_reply" || plan?.automaticAllowed !== true ||
      !unknown(plan?.professional) || !unknown(plan?.procedure) ||
      (!ambiguousBooking && (
        (plan.currentText && !isGenericPatientOpening(plan.currentText)) ||
        !["simple_greeting", "short_direct_initial_inquiry", "marketing_prefilled_without_procedure"].includes(plan?.reason)
      )) ||
      !String(ambiguousBooking ? professionalClarificationReply : clarificationReply).trim()) return result;

  return { ...result, decision: { ...decision,
    professional: ambiguousBooking ? "unknown" : decision.professional,
    replyCode: CONTEXT_CLARIFICATION_CODE,
    reviewReason: ambiguousBooking ? "context_clarification:professional" : "context_clarification:initial_inquiry",
    suggestedReply: ambiguousBooking ? professionalClarificationReply : clarificationReply,
  } };
}

// This selects wording only. The confirmed route and the final outbound gate
// remain authoritative. Exact wording is explicit; codes do not impose style.
export function selectConfirmedReplyText(semanticResult, approvedResult) {
  const original = String(approvedResult?.decision?.suggestedReply || "");
  const approved = approvedResult?.decision?.replyCode === "AMANDA-CONSULTA-INFO-01" &&
    semanticDecisionConfirmsDeterministicReply(semanticResult, approvedResult)
    ? addressConsultationPreview(original, semanticResult.requestedConsultationName) : original;
  const draft = String(semanticResult?.decision?.suggestedReply || "").trim();
  if (!semanticDecisionConfirmsDeterministicReply(semanticResult, approvedResult) ||
      semanticResult.decision.replyWording !== "contextual" ||
      approvedResult.decision.replyWording === "approved_exact" ||
      approved.includes(FIRST_PRICE_DISCLOSURE) ||
      approvedResult.decision.replyCode === "MARKETING-PREFILL-OPENING-01" ||
      !draft || draft.length > 1200 || !preservesProtectedFacts(draft, approved)) {
    return approved;
  }
  // Wording is flexible, not the approved commercial facts. The outbound
  // gate still checks procedure-specific amounts, clinical claims and effects.
  if ((hasApprovedSurgicalPriceDisclosure(approved) ||
      ["LIFTING-PRICE-RANGE-01", "OTOPLASTY-PRICE-RANGE-01", "LIPO-PAPADA-PRICE-RANGE-01", "BLEFAROPLASTIA-PRICE-RANGE-01"].includes(approvedResult.decision.replyCode)) &&
      !hasApprovedSurgicalPriceDisclosure(draft)) return approved;
  if (hasApprovedGlobalSurgicalPriceDisclosure(approved) &&
      !hasApprovedGlobalSurgicalPriceDisclosure(draft)) return approved;
  return draft;
}

function normalizedDimension(value) {
  const normalized = String(value || "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");

  return [
    "",
    "unknown",
    "desconhecido",
    "nao_informado",
    "none",
    "null",
  ].includes(normalized)
    ? ""
    : normalized;
}

function normalizedProfessional(value) {
  const normalized = normalizedDimension(value);
  if (
    ["dra_amanda", "dra_amanda_schroeder", "amanda_schroeder"]
      .includes(normalized)
  ) {
    return "amanda";
  }
  if (
    ["dr_daniel", "dr_daniel_added", "daniel_added"]
      .includes(normalized)
  ) {
    return "daniel";
  }
  return normalized;
}

function normalizedProcedure(value) {
  const normalized = normalizedDimension(value);
  const aliases = {
    cervicoplastia: "lifting_cervical",
    lifting_de_pescoco: "lifting_cervical",
    lifting_do_pescoco: "lifting_cervical",
    lifting_pescoco: "lifting_cervical",
    ritidoplastia: "lifting_facial",
    lifting_da_face: "lifting_facial",
    lifting_de_face: "lifting_facial",
    mini_lifting: "minilifting",
    lipo_de_papada: "lipo_papada",
    lipoaspiracao_de_papada: "lipo_papada",
    cirurgia_da_palpebra: "blefaroplastia",
    cirurgia_das_palpebras: "blefaroplastia",
    cirurgia_de_palpebras: "blefaroplastia",
  };
  return aliases[normalized] || normalized;
}

function compatibleWhenKnown(left, right, normalizer) {
  const normalizedLeft = normalizer(left);
  const normalizedRight = normalizer(right);
  return !normalizedLeft || !normalizedRight || normalizedLeft === normalizedRight;
}

function validatedAutomaticDecision(decision) {
  return Boolean(
    decision?.route === "standard_reply" &&
      decision?.confidence === "high" &&
      decision?.automaticAllowed === true &&
      decision?.urgent !== true &&
      String(decision?.suggestedReply || "").trim(),
  );
}

function contextContinuationContract(replyContract) {
  return {
    ...(replyContract || {}),
    owner: "bruna",
    allowedResponseKind: "direct_answer",
    silenceReason: "",
    maxQuestions: 1,
    maxLinks: 0,
    allowCta: false,
    allowAppointmentConfirmation: false,
  };
}

export function prepareSemanticContextContinuationAction(
  conversationAction,
) {
  const currentContract = conversationAction?.replyContract || {};
  const approvedPricePath = Boolean(
    ["price_initial_information", "lifting_price_range_direct", "otoplasty_price_range_direct", "lipo_papada_price_range_direct", "blefaroplastia_price_range_direct"].includes(
      currentContract.sourceReason,
    ),
  );
  return {
    ...conversationAction,
    replyContract: {
      ...contextContinuationContract(
        currentContract,
      ),
      maxQuestions: approvedPricePath ? 0 : 1,
      maxLinks: approvedPricePath ? Number(currentContract.maxLinks) || 0 : 0,
      allowCta: approvedPricePath && currentContract.allowCta === true,
    },
  };
}

export function semanticDecisionConfirmsDeterministicReply(
  semanticResult,
  deterministicReplyResult,
) {
  const semanticDecision = semanticResult?.decision;
  const deterministicDecision = deterministicReplyResult?.decision;
  return Boolean(
    deterministicReplyResult &&
      semanticResult?.status === "completed" &&
      validatedAutomaticDecision(semanticDecision) &&
      (deterministicReplyResult.model !== 'deterministic-photo-price' ||
        preservesProtectedFacts(semanticDecision.suggestedReply, deterministicDecision.suggestedReply)) &&
      semanticDecision.replyCode === deterministicDecision?.replyCode &&
      compatibleWhenKnown(
        semanticDecision.professional,
        deterministicDecision?.professional,
        normalizedProfessional,
      ) &&
      compatibleWhenKnown(
        semanticDecision.procedure,
        deterministicDecision?.procedure,
        normalizedProcedure,
      ),
  );
}

// Semantic agreement with a price code does not mean a price-only template
// covers the whole turn. Keep the model's contextual answer for other topics;
// the existing outbound gate still checks its amounts, ownership and safety.
export function deterministicReplyCoversPatientQuestions(candidate, conversationAction) {
  const code = candidate?.decision?.replyCode;
  if (candidate?.model === "deterministic-photo-price") {
    const intents = conversationAction?.replyContract?.unresolvedIntents || [];
    return intents.includes("photo_assessment_request") && intents.every(intent => candidate.coveredIntents.includes(intent));
  }
  if (!["SURGICAL-PRICE-INITIAL-01", "LIFTING-PRICE-RANGE-01", "OTOPLASTY-PRICE-RANGE-01", "LIPO-PAPADA-PRICE-RANGE-01", "BLEFAROPLASTIA-PRICE-RANGE-01"].includes(code)) return true;
  return (conversationAction?.replyContract?.unresolvedIntents || []).every(
    intent => ["price_surgery", "price_consultation"].includes(intent) || candidate?.coveredIntents?.includes(intent),
  );
}

export function buildSemanticReplyConversationAction(
  conversationAction,
  decision,
  {
    deterministicReplyConfirmed = false,
    coordinationAcknowledgement = false,
    hasPendingHumanObligation = false,
  } = {},
) {
  const replyCode = String(decision?.replyCode || "").trim();
  const reviewReason = String(decision?.reviewReason || "").trim();
  const decisionValidated = validatedAutomaticDecision(decision);
  const contextClarification = decisionValidated && (
    replyCode === CONTEXT_CLARIFICATION_CODE ||
    reviewReason.startsWith("context_clarification:")
  );
  const unknownClarification = decisionValidated &&
    replyCode === UNKNOWN_CLARIFICATION_CODE;
  const contextReopen = decisionValidated && (
    replyCode === CONTEXT_REOPEN_CODE ||
    reviewReason.startsWith("context_reopen:")
  );
  const contextContinuation = decisionValidated && (
    replyCode === CONTEXT_CONTINUATION_CODE ||
    reviewReason.startsWith("context_continue:")
  );
  const coordinationConfirmed = decisionValidated &&
    coordinationAcknowledgement === true &&
    replyCode === COORDINATION_ACKNOWLEDGEMENT_CODE;
  const deterministicConfirmed = decisionValidated &&
    deterministicReplyConfirmed === true;
  const clarification = contextClarification || unknownClarification;
  const replyContract = conversationAction?.replyContract || null;
  // This only permits an informational continuation inside the original
  // response envelope; semantic continuation cannot acquire human ownership.
  const informationalContinuationAllowed = Boolean(
    decisionValidated &&
    (decision?.replyWording === "contextual" || contextClarification || contextContinuation) &&
    conversationAction?.action === "respond" &&
    (!conversationAction.owner || conversationAction.owner === "bruna") &&
    replyContract?.owner === "bruna" &&
    replyContract.allowedResponseKind === "direct_answer" &&
    ["green", "yellow"].includes(replyContract.risk) &&
    conversationAction.pendingHumanCommitmentAcknowledged !== true &&
    hasPendingHumanObligation !== true,
  );
  const effectiveContract = contextContinuation
    ? contextContinuationContract(replyContract)
    : clarification
    ? {
        ...(replyContract || {}),
        maxQuestions: 1,
        maxLinks: 0,
        allowCta: false,
        allowAppointmentConfirmation: false,
      }
    : replyContract;

  return {
    ...conversationAction,
    semanticReplyAuthorized: decisionValidated,
    semanticReplyCode: replyCode,
    semanticHumanContextReplyAuthorized:
      contextClarification ||
      unknownClarification ||
      contextReopen ||
      contextContinuation ||
      coordinationConfirmed ||
      deterministicConfirmed,
    replyContract: effectiveContract
      ? { ...effectiveContract, informationalContinuationAllowed }
      : effectiveContract,
  };
}

// Reuse the bounded revision when an opening asks the patient to repeat a
// request. A clarification about a missing detail is not a generic opening.
export function restartsPatientRequest(text, body, hints = {}) {
  if (!hasSpecificPatientRequest(text, hints)) return false;
  const reply = String(body || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/\s+/g, " ").trim();
  return /\b(?:como (?:eu )?posso (?:te |lhe )?ajudar|em que posso (?:te |lhe )?ajudar|qual (?:e )?(?:a )?sua (?:principal )?(?:duvida|pergunta)|o que (?:voce )?(?:gostaria de|quer) (?:entender|saber|esclarecer)(?: (?:melhor|primeiro))?)(?: sobre [^?!.]{1,90})?\s*\?/.test(reply) ||
    /\b(?:pode (?:me )?(?:contar|dizer)|me (?:conta|diga)) (?:qual (?:e )?)?(?:a )?sua duvida(?: por aqui)?[.!?]*$/.test(reply) ||
    reply.includes("qual atendimento ou duvida gostaria de tratar conosco") ||
    /^(?:ola(?:, [^!]+)?! )?(?:eu sou a bruna, assistente da clinica liv faria lima\. )?(?:posso te orientar[^.!?]*\. )?como posso te chamar\?$/.test(reply);
}

// In a mixed request, a high-confidence code for just one answer is insufficient.
// Check explicit questions only. This does not grant permission to send facts.
export function missingReplyTopics(text, body) {
  const fold = value => String(value || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const current = fold(text);
  const reply = fold(body).replace(/\b(dr|dra)\.(?=\s)/g, "$1");
  const questions = current.split(/[!?\n]+|\s+e\s+(?=(?:qual|onde|quanto|tem|aceita|voces|faz|atende|como)\b)/)
    .map(part => part.trim()).filter(part => part && !/\bnao (?:quero|preciso|me mande|me passe|gostaria)\b/.test(part));
  const checks = [
    ["endereco", /\b(?:onde (?:fica|e a clinica|voces atendem)|(?:queria |qual (?:e )?)?o endereco|passar o endereco|manda o endereco)\b/, /\b(?:pais leme|pinheiros|endereco (?:da clinica )?e|rua|avenida)\b/],
    ["estacionamento", /\b(?:tem|ha|possui|oferece[m]?) (?:um )?estacionamento\b/, /\bestacionamento\b/],
    ["metro", /\b(?:metro mais perto|qual (?:e )?a estacao(?: de metro)? mais proxima|(?:perto|proxim[oa]) (?:do metro|da estacao)|(?:tem|ha) (?:estacao de )?metro (?:perto|proxim[oa])|(?:chegar|ir) de metro)\b/, /\b(?:metro|estacao pinheiros)\b/],
    ["convenio", /\b(?:aceita[m]?|atende[m]?|trabalha[m]?) (?:com |por )?(?:o |meu )?(?:convenio|plano de saude)\b/, /\b(?:particular|convenio|plano de saude|reembolso)\b/],
    ["consulta_online", /\b(?:faz|tem|oferece|aceita|atende|fazem|e possivel|pode ser) (?:a |uma )?(?:consulta )?(?:online|por video|teleconsulta)\b/, /\b(?:online|vide[o0]|teleconsulta|a distancia)\b/],
    ["valor_da_consulta", /\b(?:quanto (?:custa|e|fica)|(?:qual )?(?:o )?(?:preco|valor) (?:da|de)) (?:a |uma )?(?:consulta|avaliacao)\b/, /\b(?:consulta|avaliacao)\b[^.!?\n]{0,95}(?:r\$\s*\d|\b\d{2,4}\s*reais\b)|(?:r\$\s*\d+)[^.!?\n]{0,85}(?:consulta|avaliacao)\b/],
    ["instagram", /\b(?:tem|qual|manda|qual e|passa|passar|enviar) (?:o )?(?:seu )?(?:instagram|insta)\b/, /instagram\.com\/dra\.amanda_plastica\b/],
  ];
  const asked = checks.filter(([, request]) => questions.some(part => request.test(part)));
  if (asked.length < 2) return [];
  return asked.filter(([, , answer]) => !answer.test(reply)).map(([topic]) => topic);
}
