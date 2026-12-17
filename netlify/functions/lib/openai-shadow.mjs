import { capabilityMode } from "./automation-mode.mjs";
import { hasSpecificPatientRequest, priceSubjectQuestion } from "./patient-turn-context.mjs";
import { SURGICAL_PRICE_DISCLOSURE as literalPriceDisclosure, containsApprovedSurgicalRange,
  hasOnlyApprovedSurgicalAmounts } from './surgical-price-policy.mjs';
import { selectReviewedProcedureAnswers } from "./procedure-answers.mjs";
import manifest from "./bruna-policy/manifest.json" with { type: "json" };
import { writerSchema, writerFacts, shadowWriter, writerGuardChange, writerGuardsAllow } from "./bruna-writer.mjs";
import { validateOutboundReply } from "./outbound-reply-gate.mjs";
import { falseHumanIdentityReason, BRUNA_INTRODUCTION } from "./patient-facing-identity.mjs";
import { createHash, randomUUID } from "node:crypto";
import { normalizeAIUsage, summarizeAIExecution } from "./ai-usage.mjs";
import { sendBrunaResponse } from "./bruna-response-transport.mjs";
import { writeOperationalLog } from "./operational-log.mjs";
import { ACTIVE_GUIDELINES_MODE, buildConversationInstructions, priceReviewInstructions, needsPhotoPriceIntroduction } from "./conversation-guidelines.mjs";
import {
  BRUNA_CONVERSION_EXPERIENCE_VERSION,
  isBrunaConversionExperienceEnabled,
  procedureOpeningMicrovalue,
} from "./bruna-conversion-experience.mjs";
import { getRecommendedSiteResource, isDirectSiteRequest, websiteEntryContext } from "./site-content.mjs";
import { normalizeConversationSemanticState, toOpenAIConversation } from "./conversation-memory.mjs";
import { buildFullConversationContext, FULL_CONVERSATION_TURN_CHARACTERS } from "./conversation-history.mjs";
import { getDurableConversationContext } from "./conversation-ledger.mjs";
import { callClassificationSheets } from "./sheets-classification-client.mjs";
import {
  applyKnowledgeDecisionGuard,
  normalizeKnowledgeContext,
} from "./knowledge-learning.mjs";
import {
  usableProfileFirstName,
  usableProfileName,
  requestedConversationName,
  addressConsultationPreview,
} from "./profile-name.mjs";
import {
  CONTEXT_CLARIFICATION_CODE,
  CONTEXT_CONTINUATION_CODE,
  CONTEXT_REOPEN_CODE,
  buildSemanticReplyConversationAction,
  missingReplyTopics,
  restartsPatientRequest,
} from "./semantic-reply-policy.mjs";
import { CONVERSATION_ACTIONS } from './conversation-action-controller.mjs';
import { selectProcedureFacts, procedureReplyExample } from "./lifting-information.mjs";
import { assessReplyContinuity, buildReplyContinuityContext } from "./reply-continuity.mjs";
import { replyStyleRevisionReason } from "./outbound-reply-gate.mjs";

const OPENAI_RESPONSES_URL = "https://api.openai.com/v1/responses";
import {
  conversationModelFor, BRUNA_WRITER_MODEL, BRUNA_MAX_OUTPUT_TOKENS,
  BRUNA_TEXT_VERBOSITY, BRUNA_CONVERSATION_TIMEOUT_MS, BRUNA_REVISION_MIN_REMAINING_MS,
  BRUNA_BACKGROUND_DECISION_TIMEOUT_MS,
} from "./bruna-model-config.mjs";
const MAX_USER_TEXT_LENGTH = FULL_CONVERSATION_TURN_CHARACTERS;
const MAX_REFERRAL_FIELD_LENGTH = 300;
const PATIENT_RELATIONSHIP_STATES = new Set([
  "new_lead",
  "engaged_lead",
  "appointment_scheduled",
  "consultation_completed",
  "surgical_planning",
  "active_postop",
  "former_patient",
  "known_patient",
  "unknown",
]);

const ROUTES = [
  "standard_reply",
  "appointment_review",
  "human_review",
  "daniel_greeting_and_alert",
  "ignore",
];
const CONFIDENCES = ["low", "medium", "high"];
const PROFESSIONALS = ["amanda", "daniel", "unknown"];
const PATIENT_ACTS = [
  "question",
  "request",
  "answer",
  "acceptance",
  "acknowledgement",
  "deferral",
  "decline",
  "closing",
  "statement",
  "unknown",
];
const CONVERSATION_OWNERS = ["bruna", "human_team", "patient", "none"];
const CONVERSATION_STATE_REQUIRED = [
  "activeTopic",
  "patientAct",
  "refersToEventId",
  "lastClinicQuestion",
  "lastClinicOffer",
  "unresolvedQuestions",
  "factsAlreadyProvided",
  "owner",
  "nextExpectedAction",
  "ambiguity",
  "contextConfidence",
];

const SHADOW_DECISION_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "route",
    "confidence",
    "automaticAllowed",
    "urgent",
    "professional",
    "procedure",
    "replyCode",
    "replyWording",
    "suggestedReply",
    "reviewReason",
    "conversationState",
    "partialAnswer",
  ],
  properties: {
    route: { type: "string", enum: ROUTES },
    confidence: { type: "string", enum: CONFIDENCES },
    automaticAllowed: { type: "boolean" },
    urgent: { type: "boolean" },
    professional: { type: "string", enum: PROFESSIONALS },
    procedure: {
      type: "string",
      description: "Procedimento cirúrgico, estético ou área de avaliação identificado com segurança; não é a modalidade nem o assunto administrativo da consulta. Nunca use consulta_online, teleconsulta, consulta_presencial, online ou presencial: registre esses assuntos em conversationState.activeTopic. Sem procedimento confiável, use unknown. Preserve procedureContext quando válido; a correção explícita mais recente prevalece. Outros procedimentos legítimos continuam permitidos.",
    },
    replyCode: { type: "string" },
    replyWording: { type: "string", enum: ["approved_exact", "contextual"] },
    suggestedReply: { type: "string", maxLength: 1_200 },
    reviewReason: { type: "string", maxLength: 500 },
    partialAnswer: {
      type: "object", additionalProperties: false, required: ["knowledgeIds", "pendingQuestion"],
      properties: {
        knowledgeIds: { type: "array", maxItems: 2, items: { type: "string" } },
        pendingQuestion: { type: "string", maxLength: 240 },
      },
    },
    conversationState: {
      type: "object",
      additionalProperties: false,
      required: CONVERSATION_STATE_REQUIRED,
      properties: {
        activeTopic: { type: "string", maxLength: 160 },
        patientAct: { type: "string", enum: PATIENT_ACTS },
        refersToEventId: { type: "string", maxLength: 200 },
        lastClinicQuestion: { type: "string", maxLength: 300 },
        lastClinicOffer: { type: "string", maxLength: 300 },
        unresolvedQuestions: {
          type: "array",
          maxItems: 8,
          items: { type: "string", maxLength: 160 },
        },
        factsAlreadyProvided: {
          type: "array",
          maxItems: 12,
          items: { type: "string", maxLength: 160 },
        },
        owner: { type: "string", enum: CONVERSATION_OWNERS },
        nextExpectedAction: { type: "string", maxLength: 160 },
        ambiguity: { type: "string", maxLength: 200 },
        contextConfidence: { type: "string", enum: CONFIDENCES },
      },
    },
  },
};

function result(status, details = {}) {
  return { status, ...details };
}

function limitUserText(value) {
  const characters = Array.from(String(value || ""));
  if (characters.length <= MAX_USER_TEXT_LENGTH) return characters.join("");
  const marker = " … ";
  const head = Math.ceil((MAX_USER_TEXT_LENGTH - marker.length) * 0.6);
  const tail = MAX_USER_TEXT_LENGTH - marker.length - head;
  return characters.slice(0, head).join("") + marker + characters.slice(-tail).join("");
}

function limitText(value, maximumLength) {
  return Array.from(String(value || "").trim())
    .slice(0, maximumLength)
    .join("");
}

function normalizeRecentConversation(value) {
  return toOpenAIConversation(value);
}

function normalizeReplyContract(value) {
  if (!value || typeof value !== "object") return null;
  const allowedKinds = new Set([
    "none",
    "direct_answer",
    "specific_acknowledgement",
  ]);
  const allowedStages = new Set([
    "discovery",
    "research",
    "consideration",
    "scheduling",
    "pause",
    "active_care",
    "closed",
  ]);
  const allowedRisks = new Set(["green", "yellow", "red"]);
  const intents = Array.isArray(value.unresolvedIntents)
    ? value.unresolvedIntents
        .map((intent) => limitText(intent, 50))
        .filter(Boolean)
        .slice(0, 10)
    : [];

  const conversionExperienceEnabled =
    value.experienceVersion === BRUNA_CONVERSION_EXPERIENCE_VERSION;
  const allowedCtaTypes = conversionExperienceEnabled &&
    Array.isArray(value.allowedCtaTypes)
    ? value.allowedCtaTypes
        .map((ctaType) => limitText(ctaType, 50))
        .filter(Boolean)
        .slice(0, 4)
    : [];

  return {
    version: conversionExperienceEnabled
      ? "reply-contract-v2"
      : "reply-contract-v1",
    stage: allowedStages.has(value.stage) ? value.stage : "consideration",
    risk: allowedRisks.has(value.risk) ? value.risk : "red",
    owner: limitText(value.owner, 30),
    allowedResponseKind: allowedKinds.has(value.allowedResponseKind)
      ? value.allowedResponseKind
      : "none",
    unresolvedIntents: intents,
    silenceReason: limitText(value.silenceReason, 120),
    ...(value.marketingPrefill === true ? {marketingPrefill:true} : {}),
    maxQuestions: Math.max(0, Math.min(1, Number(value.maxQuestions) || 0)),
    maxLinks: Math.max(0, Math.min(1, Number(value.maxLinks) || 0)),
    allowCta: value.allowCta === true,
    allowAppointmentConfirmation:
      value.allowAppointmentConfirmation === true,
    requirePhotoDistanceLimit:
      value.requirePhotoDistanceLimit === true,
    ...(conversionExperienceEnabled
      ? {
          experienceVersion: BRUNA_CONVERSION_EXPERIENCE_VERSION,
          allowedCtaTypes,
          consultationNextStep: value.consultationNextStep === "offer_availability" &&
            value.allowCta === true && allowedCtaTypes.includes("availability_exploration")
              ? "offer_availability" : "answer_only",
          preferredMaxCharacters: Math.max(
            160,
            Math.min(700, Number(value.preferredMaxCharacters) || 420),
          ),
        }
      : {}),
  };
}

export function applyKnownProfileNameGuard(
  decision,
  patientProfileName = "",
  hasConversationHistory = false,
) {
  if (
    (!usableProfileFirstName(patientProfileName) &&
      !hasConversationHistory) ||
    decision?.route !== "standard_reply" ||
    !decision?.suggestedReply
  ) {
    return decision;
  }

  const suggestedReply = String(decision.suggestedReply)
    .replace(
      /\bComo\s+posso\s+(?:te|lhe)\s+chamar\s*\?/giu,
      "Como posso ajudar?",
    )
    .replace(
      /\b(?:Qual|Como)\s+(?:é|e)\s+(?:o\s+)?seu\s+nome\s*\?/giu,
      "Como posso ajudar?",
    );

  return {
    ...decision,
    suggestedReply,
  };
}

export function applyReturningPatientReplyGuard(
  decision,
  patientRelationship,
  { recentConversation = null, priorInteractionKnown = false } = {},
) {
  const hasPreviousClinicReply =
    Array.isArray(recentConversation) &&
    recentConversation.some(
      (turn) =>
        turn?.role === "assistant" ||
        ["bruna", "equipe_humana"].includes(turn?.source),
    );
  const knownPatient = patientRelationship?.knownPatient === true;
  const isOngoingConversation =
    knownPatient || priorInteractionKnown === true || hasPreviousClinicReply;

  if (
    !isOngoingConversation ||
    decision?.route !== "standard_reply" ||
    !decision?.suggestedReply
  ) {
    return decision;
  }

  const suggestedReply = String(decision.suggestedReply)
    .replace(
      /^((?:(?:ol[aá]|oi|bom\s+dia|boa\s+tarde|boa\s+noite)(?:,\s*[^!?.\n]+)?[!?.]?\s*)?)(?:Eu\s+sou|Aqui\s+[eé])\s+(?:a\s+)?Bruna,\s*(?:(?:(?:concierge|assistente(?:\s+virtual)?)\s+)?da\s+)?Cl[ií]nica\s+LIV\s+Faria\s+Lima[.!]?\s*/iu,
      (_match, greeting) =>
        knownPatient
          ? `${greeting || ""}Que bom falar com você novamente. `
          : `${greeting || ""}`,
    )
    .trim();

  return {
    ...decision,
    suggestedReply,
  };
}

export function applyRepeatedNameGuard(
  decision,
  {
    patientProfileName = "",
    recentConversation = null,
    conversionExperienceEnabled = false,
    now = Date.now(),
  } = {},
) {
  const firstName = usableProfileFirstName(patientProfileName);
  const latestClinicTurn = Array.isArray(recentConversation)
    ? recentConversation
        .slice()
        .reverse()
        .find(
          (turn) =>
            turn?.role === "assistant" ||
            ["bruna", "equipe_humana"].includes(turn?.source),
        )
    : null;
  if (
    !conversionExperienceEnabled ||
    !firstName ||
    !latestClinicTurn ||
    decision?.route !== "standard_reply" ||
    !decision?.suggestedReply
  ) {
    return decision;
  }

  const latestAt = new Date(latestClinicTurn?.at || "").getTime();
  const afterRelevantPause =
    Number.isFinite(latestAt) &&
    Number.isFinite(Number(now)) &&
    Number(now) - latestAt >= 12 * 60 * 60 * 1_000;
  if (afterRelevantPause) return decision;

  const escapedName = firstName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const suggestedReply = String(decision.suggestedReply)
    .replace(
      new RegExp(
        `^(?:(?:Olá|Oi),?\\s+${escapedName}[!.]?|(?:Claro|Entendo),\\s+${escapedName}[.!]?|${escapedName},)\\s*`,
        "iu",
      ),
      "",
    )
    .trim();

  return suggestedReply
    ? { ...decision, suggestedReply }
    : decision;
}

function hasConcreteCurrentMessage(currentMessage) {
  const normalized = String(currentMessage || "")
    .replace(/^(?:ol[aá]|oi|bom\s+dia|boa\s+tarde|boa\s+noite)[!,.]?\s*/iu, "")
    .trim();

  if (/^(?:(?:o|a|no|na)\s+)?(?:cervicoplastia|lifting(?:\s+(?:facial|cervical))?|pesco[cç]o|papada|rosto|p[aá]lpebras?|orelhas?|blefaroplastia|otoplastia|tudo(?:\s*[,!]?\s*por\s+favor)?)[.!\s]*$/iu.test(normalized)) return true;
  if (normalized.length < 10) return false;
  if (
    /^(?:sim|n[aã]o|ok|certo|entendi|combinado|perfeito|obrigad[oa])(?:\s+obrigad[oa])?[!.\s]*$/iu.test(
      normalized,
    )
  ) {
    return false;
  }

  return (normalized.match(/[\p{L}\p{N}]+/gu) || []).length >= 3;
}

export function applyAnsweredDiscoveryQuestionGuard(
  decision,
  {
    currentMessage = "",
    recentConversation = null,
    priorInteractionKnown = false,
  } = {},
) {
  const hasPreviousClinicReply =
    Array.isArray(recentConversation) &&
    recentConversation.some(
      (turn) =>
        turn?.role === "assistant" ||
        ["bruna", "equipe_humana"].includes(turn?.source),
    );

  if (
    decision?.route !== "standard_reply" ||
    !decision?.suggestedReply ||
    (!hasPreviousClinicReply && priorInteractionKnown !== true) ||
    !hasConcreteCurrentMessage(currentMessage)
  ) {
    return decision;
  }

  let suggestedReply = String(decision.suggestedReply)
    .replace(
      /(?:\s+|^)(?:Posso|Consigo)\s+(?:te|lhe)\s+orientar\s+sobre\s+[^.?!]{1,160}\s+e\s+tamb[eé]m\s+(?:te\s+)?(?:orientar|conversar)\s+sobre\s+[^.?!]{1,160}[.?!]\s*/giu,
      " ",
    )
    .replace(
      /(?:\s+|^)(?:O\s+que\s+(?:voc[eê]\s+)?(?:gostaria|quer)\s+de\s+(?:entender|saber|melhorar)(?:\s+primeiro)?(?:\s+sobre\s+[^?]+)?|O\s+que\s+mais\s+(?:te|lhe)\s+incomoda|Como\s+posso\s+(?:te|lhe)?\s*ajudar|Em\s+que\s+posso\s+(?:te|lhe)\s+ajudar)\s*\?\s*$/iu,
      "",
    )
    .replace(/\s{2,}/gu, " ")
    .trim();

  if (suggestedReply !== decision.suggestedReply && decision.professional === "amanda" &&
    decision.confidence === "high" && decision.automaticAllowed === true &&
    (!suggestedReply || /^(?:claro[,!.]?\s*)?(?:estamos falando(?:\s+de)?\s+[^.?!]{1,80}|entendi|certo)[.?!\s]*$/iu.test(suggestedReply))) {
    // A change of subject needs a fresh answer. Replacing a generic question
    // with the previous procedure's introduction would hide the omission.
    if (restartsPatientRequest(currentMessage, decision.suggestedReply, decision)) return decision;
    suggestedReply = procedureOpeningMicrovalue(decision.procedure) || suggestedReply;
  }
  if (!suggestedReply) return decision;

  return {
    ...decision,
    suggestedReply,
  };
}

export function applyFirstReplyGreetingGuard(
  decision,
  {
    currentMessage = "",
    patientProfileName = "",
    recentConversation = null,
    patientRelationship = null,
    priorInteractionKnown = false,
    replyContract = null,
  } = {},
) {
  if (
    decision?.route !== "standard_reply" ||
    !decision?.suggestedReply ||
    !Array.isArray(recentConversation)
  ) {
    return decision;
  }

  if (priorInteractionKnown === true) return decision;

  const hasPreviousClinicReply = recentConversation.some(
    (turn) =>
      turn?.role === "assistant" ||
      ["bruna", "equipe_humana"].includes(turn?.source),
  );
  if (hasPreviousClinicReply) return decision;

  const firstName = usableProfileFirstName(patientProfileName);
  const greeting = firstName ? `Olá, ${firstName}!` : "Olá!";
  const introduction =
    BRUNA_INTRODUCTION;
  const knownPatient = patientRelationship?.knownPatient === true;
  let body = String(decision.suggestedReply)
    .trim()
    .replace(
      /^(?:ol[áa]|oi|bom\s+dia|boa\s+tarde|boa\s+noite)(?:,\s*[^!?.\n]+)?[!?.]?\s*/iu,
      "",
    )
    .trim();

  if (
    !knownPatient &&
    !/\b(?:eu\s+sou|aqui\s+[ée])\s+(?:a\s+)?Bruna\b/iu.test(body)
  ) {
    body = `${introduction} ${body}`.trim();
  }

  body = body.replace(/Bruna, (?:assistente virtual|concierge)(?= da Cl[ií]nica)/iu, "Bruna, assistente");
  if (!knownPatient && !/\bassistente\b/iu.test(body)) {
    body = body.replace(/\b((?:eu\s+sou|aqui\s+[ée])\s+(?:a\s+)?Bruna)\b/iu, "$1, assistente");
  }

  const specificRequest = hasSpecificPatientRequest(currentMessage, {
    procedure: decision.procedure, marketingPrefill: replyContract?.marketingPrefill,
    conversationState: decision.conversationState,
  });
  if (!knownPatient && !firstName && !specificRequest && replyContract?.maxQuestions !== 0) {
    const patientNameQuestion = "Como posso te chamar?";
    const alreadyAsksPatientName =
      /\bComo\s+posso\s+(?:te|lhe)\s+chamar\s*\?/iu.test(body) ||
      /\b(?:Qual|Como)\s+(?:é|e)\s+(?:o\s+)?seu\s+nome\s*\?/iu.test(body);
    if (!alreadyAsksPatientName) {
      body = body
        .replace(
          /\s+(?:O\s+que\s+voc[eê]\s+gostaria\s+de\s+entender\s+primeiro(?:\s+sobre\s+[^?]+)?|Como\s+posso\s+(?:te|lhe)?\s*ajudar|Em\s+que\s+posso\s+(?:te|lhe)\s+ajudar)\s*\?\s*$/iu,
          "",
        )
        .trim();
      if (!body.includes("?")) {
        body = `${body} ${patientNameQuestion}`.trim();
      }
    }
  }

  return {
    ...decision,
    suggestedReply: `${greeting}${body ? ` ${body}` : ""}`,
  };
}

export function applyAutomationIdentityGuard(decision) {
  if (decision?.route !== "standard_reply" || !falseHumanIdentityReason(decision?.suggestedReply)) return decision;
  return { ...decision, route: "human_review", automaticAllowed: false, suggestedReply: "",
    replyCode: "IDENTITY-REVIEW-01", reviewReason: "false_human_identity" };
}

export function applyContextClarificationGuard(decision) {
  const contextualClarification =
    decision?.replyCode === CONTEXT_CLARIFICATION_CODE ||
    String(decision?.reviewReason || "").startsWith(
      "context_clarification:",
    );
  if (!contextualClarification) return decision;

  // A clarification is a linguistic fallback, never a way to downgrade a
  // clinical urgency. The later urgency guard must still receive the original
  // urgent decision and fail closed for human review.
  if (decision?.urgent === true) return decision;

  const question = limitText(decision?.suggestedReply, 300);
  if (
    decision?.route !== "standard_reply" ||
    !question ||
    !question.includes("?")
  ) {
    return {
      ...decision,
      route: "human_review",
      confidence: "low",
      automaticAllowed: false,
      replyCode: "CONTEXT-REVIEW-01",
      suggestedReply: "",
      reviewReason: "context_clarification:invalid_question",
    };
  }

  return {
    ...decision,
    route: "standard_reply",
    confidence: "high",
    automaticAllowed: true,
    urgent: false,
    replyCode: CONTEXT_CLARIFICATION_CODE,
    suggestedReply: question,
    reviewReason:
      String(decision?.reviewReason || "").startsWith(
        "context_clarification:",
      )
        ? decision.reviewReason
        : "context_clarification:meaning_unclear",
  };
}

export function applyContextReopenGuard(decision) {
  const contextReopen =
    decision?.replyCode === CONTEXT_REOPEN_CODE ||
    String(decision?.reviewReason || "").startsWith("context_reopen:");
  if (!contextReopen) return decision;

  if (decision?.urgent === true) return decision;

  const reply = limitText(decision?.suggestedReply, 1_200);
  if (decision?.route !== "standard_reply" || !reply) {
    return {
      ...decision,
      route: "human_review",
      confidence: "low",
      automaticAllowed: false,
      replyCode: "CONTEXT-REVIEW-01",
      suggestedReply: "",
      reviewReason: "context_reopen:invalid_reply",
    };
  }

  return {
    ...decision,
    route: "standard_reply",
    confidence: "high",
    automaticAllowed: true,
    urgent: false,
    replyCode: String(decision?.replyCode || "").trim() ||
      CONTEXT_REOPEN_CODE,
    suggestedReply: reply,
    reviewReason:
      String(decision?.reviewReason || "").startsWith("context_reopen:")
        ? decision.reviewReason
        : "context_reopen:new_patient_request",
  };
}

export function applyContextContinuationGuard(
  decision,
  { enabled = false } = {},
) {
  const contextContinuation =
    decision?.replyCode === CONTEXT_CONTINUATION_CODE ||
    String(decision?.reviewReason || "").startsWith(
      "context_continue:",
    );
  if (!contextContinuation) return decision;

  // A contextual continuation may only answer a bounded informational offer.
  // Urgency remains untouched so the final urgency guard can fail closed.
  if (decision?.urgent === true) return decision;

  const reply = limitText(decision?.suggestedReply, 1_200);
  if (
    enabled !== true ||
    decision?.route !== "standard_reply" ||
    !reply ||
    (reply.match(/\?+/g) || []).length > 1
  ) {
    return {
      ...decision,
      route: "human_review",
      confidence: "low",
      automaticAllowed: false,
      replyCode: "CONTEXT-REVIEW-01",
      suggestedReply: "",
      reviewReason: "context_continue:invalid_reply",
    };
  }

  return {
    ...decision,
    route: "standard_reply",
    confidence: "high",
    automaticAllowed: true,
    urgent: false,
    replyCode: CONTEXT_CONTINUATION_CODE,
    suggestedReply: reply,
    reviewReason:
      String(decision?.reviewReason || "").startsWith(
        "context_continue:",
      )
        ? decision.reviewReason
        : "context_continue:accepted_information_offer",
  };
}

function normalizeReferralContext(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;

  const normalized = {};

  for (const key of ["sourceType", "mediaType", "headline", "body"]) {
    const text = limitText(value[key], MAX_REFERRAL_FIELD_LENGTH);
    if (text) normalized[key] = text;
  }

  return Object.keys(normalized).length ? normalized : null;
}

function normalizePolicyHints(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  const normalized = { marketingPrefill: value.marketingPrefill === true };
  for (const key of [
    "route",
    "reason",
    "replyCode",
    "deterministicReplyCode",
    "professional",
    "procedure",
  ]) {
    const text = limitText(value[key], 120);
    if (text) normalized[key] = text;
  }
  for (const key of [
    "deterministicReplyProfessional",
    "deterministicReplyProcedure",
  ]) {
    const text = limitText(value[key], 120);
    if (text) normalized[key] = text;
  }
  const deterministicReplyPreview = limitText(
    value.deterministicReplyPreview,
    value.deterministicReplyCode === 'AMANDA-CONSULTA-BUNDLE-01' ? 1_500 : 1_200,
  );
  if (deterministicReplyPreview) {
    normalized.deterministicReplyPreview = deterministicReplyPreview;
  }
  if (typeof value.automaticAllowed === "boolean") {
    normalized.automaticAllowed = value.automaticAllowed;
  }
  // The bundle has its own outbound code. Show the reader the authorization
  // for its surgical component without forwarding the nested plan or raw text.
  const price = value.bundledPricePlan;
  if (normalized.deterministicReplyCode === "AMANDA-CONSULTA-BUNDLE-01" &&
      normalized.route === "standard_reply" && normalized.automaticAllowed &&
      price?.route === "standard_reply" && price.automaticAllowed === true &&
      price.professional === "amanda" && normalized.deterministicReplyProfessional === "amanda" &&
      price.procedure === normalized.deterministicReplyProcedure && price.procedure === normalized.procedure &&
      typeof price.replyCode === "string" && /^[A-Z-]+-PRICE-RANGE-01$/.test(price.replyCode) &&
      deterministicReplyPreview.includes(literalPriceDisclosure) &&
      containsApprovedSurgicalRange(deterministicReplyPreview, price.procedure) &&
      hasOnlyApprovedSurgicalAmounts(deterministicReplyPreview, {allowConsultationPrice:true})) {
    normalized.bundledPriceCode = price.replyCode;
  }
  if (typeof value.humanContextContinuationCandidate === "boolean") {
    normalized.humanContextContinuationCandidate =
      value.humanContextContinuationCandidate;
  }
  if (typeof value.semanticRoutePending === "boolean") {
    normalized.semanticRoutePending = value.semanticRoutePending;
  }
  if (typeof value.unansweredPatientBlock === "boolean") {
    normalized.unansweredPatientBlock = value.unansweredPatientBlock;
  }
  if (Number.isFinite(Number(value.unansweredPatientRequestCount))) {
    normalized.unansweredPatientRequestCount = Math.max(
      0,
      Math.min(8, Number(value.unansweredPatientRequestCount)),
    );
  }

  return Object.keys(normalized).length ? normalized : null;
}

function normalizePatientRelationshipContext(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {
      knownPatient: false,
      state: "unknown",
      label: "histórico não localizado",
      hasPendingHumanTask: false,
    };
  }

  const state = String(value.state || "unknown")
    .trim()
    .toLowerCase();

  return {
    knownPatient: value.knownPatient === true,
    state: PATIENT_RELATIONSHIP_STATES.has(state)
      ? state
      : "unknown",
    label: limitText(value.label, 80),
    hasPendingHumanTask:
      value.hasPendingHumanTask === true,
  };
}

function extractOutputText(response) {
  if (typeof response?.output_text === "string") return response.output_text;

  for (const item of response?.output || []) {
    for (const content of item?.content || []) {
      if (content?.type === "output_text" && typeof content.text === "string") {
        return content.text;
      }
    }
  }

  return null;
}

function isValidDecision(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }

  const keys = Object.keys(value);
  const requiredKeys = SHADOW_DECISION_SCHEMA.required.filter(key => key !== "partialAnswer" || "partialAnswer" in value);
  if (keys.length !== requiredKeys.length) return false;
  if (!requiredKeys.every((key) => key in value)) {
    return false;
  }
  if ("partialAnswer" in value && (!value.partialAnswer ||
      Object.keys(value.partialAnswer).sort().join(",") !== "knowledgeIds,pendingQuestion" ||
      !Array.isArray(value.partialAnswer.knowledgeIds) || value.partialAnswer.knowledgeIds.length > 2 ||
      !value.partialAnswer.knowledgeIds.every(id => typeof id === "string") ||
      typeof value.partialAnswer.pendingQuestion !== "string" || value.partialAnswer.pendingQuestion.length > 240)) return false;

  const state = value.conversationState;
  const validState = Boolean(
    state &&
      typeof state === "object" &&
      !Array.isArray(state) &&
      Object.keys(state).length === CONVERSATION_STATE_REQUIRED.length &&
      CONVERSATION_STATE_REQUIRED.every((key) => key in state) &&
      typeof state.activeTopic === "string" &&
      PATIENT_ACTS.includes(state.patientAct) &&
      typeof state.refersToEventId === "string" &&
      typeof state.lastClinicQuestion === "string" &&
      typeof state.lastClinicOffer === "string" &&
      Array.isArray(state.unresolvedQuestions) &&
      state.unresolvedQuestions.every((item) => typeof item === "string") &&
      Array.isArray(state.factsAlreadyProvided) &&
      state.factsAlreadyProvided.every((item) => typeof item === "string") &&
      CONVERSATION_OWNERS.includes(state.owner) &&
      typeof state.nextExpectedAction === "string" &&
      typeof state.ambiguity === "string" &&
      CONFIDENCES.includes(state.contextConfidence),
  );

  return (
    ROUTES.includes(value.route) &&
    CONFIDENCES.includes(value.confidence) &&
    typeof value.automaticAllowed === "boolean" &&
    typeof value.urgent === "boolean" &&
    PROFESSIONALS.includes(value.professional) &&
    typeof value.procedure === "string" &&
    typeof value.replyCode === "string" &&
    ["approved_exact", "contextual"].includes(value.replyWording) &&
    typeof value.suggestedReply === "string" &&
    typeof value.reviewReason === "string" &&
    validState
  );
}

function usageSummary(usage) {
  if (!usage || typeof usage !== "object") return null;

  const summary = {};

  for (const key of ["input_tokens", "output_tokens", "total_tokens"]) {
    if (Number.isFinite(usage[key])) summary[key] = usage[key];
  }

  return Object.keys(summary).length ? summary : null;
}

export function createSafetyIdentifier(phone) {
  return createHash("sha256")
    .update(`liv-openai-shadow-v1:${String(phone || "")}`)
    .digest("hex");
}

export function applyUrgencyGuard(decision, deterministicUrgent = false) {
  if (!deterministicUrgent && !decision.urgent) {
    if (decision.route !== "appointment_review") return decision;

    return {
      ...decision,
      automaticAllowed: false,
      suggestedReply: "",
      reviewReason:
        decision.reviewReason || "appointment_preference_captured",
    };
  }

  return {
    ...decision,
    route: "human_review",
    automaticAllowed: false,
    urgent: true,
    replyCode: "ALERT-URG-01",
    suggestedReply: "",
    reviewReason:
      decision.reviewReason || "possible_urgent_symptoms",
  };
}

export function parseOpenAIShadowResponse(response, fallbackModel, options = {}) {
  if (response?.status && response.status !== "completed") {
    return result("failed", { httpStatus: 200, errorCode: "incomplete_response" });
  }
  const outputText = extractOutputText(response);

  if (!outputText) {
    return result("failed", {
      httpStatus: 200,
      errorCode: "invalid_response",
    });
  }

  let decision;

  try {
    decision = JSON.parse(outputText);
  } catch {
    return result("failed", {
      httpStatus: 200,
      errorCode: "invalid_response",
    });
  }

  // Older persisted/synthetic decisions remain exact-copy only. Unknown fields
  // and malformed new values still fail the strict decision validation.
  if (decision && typeof decision === "object" && !Array.isArray(decision) && !("replyWording" in decision)) {
    decision.replyWording = "approved_exact";
  }
  if (options.writerPlan && decision && typeof decision === "object") {
    delete decision.answerPlan;
    delete decision.selectedFactIds;
  }
  if (!isValidDecision(decision)) {
    return result("failed", {
      httpStatus: 200,
      errorCode: "invalid_response",
    });
  }

  // Trace only rule names, never drafts or patient data.
  const observe = guard => options.onWriterGuard ? (before, ...args) => {
    const after = guard(before, ...args);
    if (after?.suggestedReply !== before?.suggestedReply || after?.route !== before?.route ||
        after?.automaticAllowed !== before?.automaticAllowed) options.onWriterGuard(guard.name, writerGuardChange(before,after));
    return after;
  } : guard;

  return result("completed", {
    model: String(response?.model || fallbackModel),
    decision: observe(applyUrgencyGuard)(
      observe(applyAutomationIdentityGuard)(
        observe(applyRepeatedNameGuard)(
          observe(applyFirstReplyGreetingGuard)(
          observe(applyAnsweredDiscoveryQuestionGuard)(
            observe(applyReturningPatientReplyGuard)(
              observe(applyKnownProfileNameGuard)(
                observe(applyContextContinuationGuard)(
                  observe(applyContextReopenGuard)(
                    observe(applyContextClarificationGuard)(
                      observe(applyKnowledgeDecisionGuard)(
                        decision,
                        options.learningContext,
                      ),
                    ),
                  ),
                  {
                    enabled:
                      options.humanContextContinuationCandidate === true,
                  },
                ),
                options.patientProfileName,
                options.hasConversationHistory,
              ),
              options.patientRelationship,
              {
                recentConversation: options.recentConversation,
                priorInteractionKnown:
                  options.priorInteractionKnown === true,
              },
            ),
            {
              currentMessage: options.currentMessage,
              recentConversation: options.recentConversation,
              priorInteractionKnown:
                options.priorInteractionKnown === true,
            },
          ),
          {
            currentMessage: options.currentMessage,
            patientProfileName: options.patientProfileName,
            recentConversation: options.recentConversation,
            patientRelationship: options.patientRelationship,
            replyContract: options.replyContract,
            priorInteractionKnown:
              options.priorInteractionKnown === true,
          },
          ),
          {
            patientProfileName: options.patientProfileName,
            recentConversation: options.recentConversation,
            conversionExperienceEnabled:
              options.conversionExperienceEnabled === true,
          },
        ),
      ),
      options.deterministicUrgent,
    ),
    usage: usageSummary(response?.usage),
  });
}

export async function runOpenAIShadow(
  {
    eventId,
    phone,
    opportunityId,
    professional,
    text,
    platform,
    procedure,
    referenceCategory,
    patientProfileName,
    recentConversation,
    previousConversationState,
    referralContext,
    templateId,
    policyHints,
    patientRelationship,
    learningContext,
    replyContract,
    hasPendingHumanObligation = false,
    priorInteractionKnown = false,
    deterministicUrgent = false,
  },
  { backgroundReply = false, writerStage: requestedWriterStage, scheduleWriter,
    guidelinesMode = ACTIVE_GUIDELINES_MODE, env = process.env, fetchImpl = sendBrunaResponse,
    getDurableConversationContextImpl = getDurableConversationContext, logImpl = writeOperationalLog } = {},
) {
  const apiKey = env.OPENAI_API_KEY;

  if (!apiKey) {
    return result("skipped", { errorCode: "configuration_missing" });
  }

  let {model, effort:reasoningEffort} = conversationModelFor({complex:true});
  const controller = new AbortController();
  const startedAt = Date.now();
  let decisionDeadline = startedAt + BRUNA_CONVERSATION_TIMEOUT_MS;
  let timeout = setTimeout(() => controller.abort(), BRUNA_CONVERSATION_TIMEOUT_MS);
  const attempts = [];
  let inferenceStarted = startedAt;
  // Emitted once per model, including calls made by human-resume. A consumer may
  // reuse the resulting decision without counting this inference a second time.
  const emitExecution = () => {
    try {
      const logging = logImpl({ source: "openai_inference", category: "ai_usage", reason: "execution_recorded",
        sourceId: randomUUID(),
        fields: { model, aiExecution: summarizeAIExecution(attempts, Math.max(0, Date.now() - inferenceStarted)) } });
      if (logging && typeof logging.catch === "function") logging.catch(() => {});
    } catch { /* Telemetry must never change a decision or retry an inference. */ }
  };
  const fetchAttempt = async (request, stage) => {
    const attempt = { stage, outcome: "request_failed", usage: null };
    attempts.push(attempt);
    const attemptStartedAt = Date.now();
    try {
      const response = await fetchImpl(OPENAI_RESPONSES_URL, request);
      attempt.httpStatus = response.status;
      if (!response.ok) {
        attempt.outcome = "http_error";
        return { response, attempt };
      }
      try {
        const data = await response.json();
        attempt.usage = normalizeAIUsage(data?.usage);
        return { response, data, attempt };
      } catch (error) {
        attempt.outcome = error?.name === "AbortError" ? "timeout" : "invalid_response";
        return { response, attempt, invalidJson: true };
      }
    } catch (error) {
      attempt.outcome = error?.name === "AbortError" ? "timeout" : "request_failed";
      throw error;
    } finally {
      attempt.durationMs = Math.max(0, Date.now() - attemptStartedAt);
    }
  };
  let continuityFallback = null;
  const normalizedConversation = normalizeRecentConversation(
    recentConversation,
  );
  const normalizedConversationState =
    normalizeConversationSemanticState(previousConversationState);
  const normalizedPatientRelationship =
    normalizePatientRelationshipContext(
      patientRelationship,
    );
  const normalizedLearningContext = normalizeKnowledgeContext(
    learningContext,
  );
  const normalizedReplyContract = normalizeReplyContract(replyContract);
  const conversionExperienceEnabled =
    isBrunaConversionExperienceEnabled(env);
  const normalizedPolicyHints = normalizePolicyHints(policyHints);
  const writerStage = capabilityMode("writerStage", env.WHATSAPP_AUTOMATION_MODE, requestedWriterStage === undefined ? manifest.capabilities : {writerStage: requestedWriterStage});
  const catalogMode = capabilityMode("factCatalog", env.WHATSAPP_AUTOMATION_MODE);
  const catalogShadow = manifest.capabilities.factCatalog === "shadow" && catalogMode !== "off";
  let approvedClinicalFacts = catalogMode === "off" ? null : selectProcedureFacts({
    text,
    procedure,
    recentConversation: normalizedConversation,
  });
  const explicitResourceRequest = isDirectSiteRequest(text);
  const canUseProcedureAnswers = professional === "amanda" && !deterministicUrgent &&
    !hasPendingHumanObligation && !normalizedPatientRelationship.hasPendingHumanTask &&
    normalizedPatientRelationship.state !== "active_postop" &&
    !["active_care", "pause", "closed"].includes(normalizedReplyContract?.stage);
  let procedureAnswers = catalogMode !== "off" && canUseProcedureAnswers
    ? selectReviewedProcedureAnswers({text, procedure, recentConversation: normalizedConversation,
      marketingPrefill: normalizedPolicyHints?.marketingPrefill || normalizedReplyContract?.marketingPrefill,
      includeIds: catalogShadow || writerStage === "shadow"})
    : [];
  const redRisk = normalizedReplyContract?.risk === "red";
  if (redRisk) {
    const generalTurn = normalizedReplyContract.owner === "bruna" &&
      normalizedReplyContract.allowedResponseKind === "direct_answer" &&
      ["discovery", "research", "consideration"].includes(normalizedReplyContract.stage) &&
      normalizedPolicyHints?.route === "standard_reply" &&
      ["open_question_for_ai", "ai_safety_triage", "known_procedure"].includes(normalizedPolicyHints.reason);
    const exactQuestion = value => String(value).trim().toLowerCase().replace(/\s+/gu, " ").replace(/[?.!]+$/u, "");
    procedureAnswers = generalTurn
      ? procedureAnswers.filter(item => exactQuestion(item.question) === exactQuestion(text))
      : [];
  }
  if (catalogShadow) {
    const fields = { answerIds: procedureAnswers.map(item => item.id), topics: approvedClinicalFacts?.topics || [] };
    approvedClinicalFacts = null;
    procedureAnswers = [];
    Promise.resolve().then(() => logImpl({source:"bruna_catalog_shadow", category:"catalog_selection", reason:"assessed", sourceId:eventId || randomUUID(), fields})).catch(() => {});
  }
  const siteResource =
    normalizedPatientRelationship.hasPendingHumanTask
      ? null
      : normalizedPatientRelationship.knownPatient &&
          !explicitResourceRequest
        ? null
        : getRecommendedSiteResource({
            procedure,
            referenceCategory,
            recentConversation: normalizedConversation,
            currentMessage: text,
            currentTemplateId: templateId,
          });

  try {
    let durable;
    try {
      durable = env.WHATSAPP_FULL_HISTORY_ENABLED === "true" && (!env.CONTEXT || env.CONTEXT === "production")
        ? await getDurableConversationContextImpl({ phone, opportunityId, professional, historyMode: "full" }, {
        callSheetsImpl: (action, payload, options) => callClassificationSheets(action, payload, { ...options, env }),
      }) : { status: "skipped", errorCode: "full_history_disabled" };
    } catch {
      durable = { status: "failed", errorCode: "full_history_unavailable" };
    }
    if (controller.signal.aborted || Date.now() - startedAt >= BRUNA_CONVERSATION_TIMEOUT_MS) {
      return result("failed", { errorCode: "timeout" });
    }
    const fullConversation = buildFullConversationContext(durable, recentConversation);
    const { coverage, turns } = fullConversation;
    // The operational window stays short. Only a requested form of address can
    // carry over here, never a prior decision, price, diagnosis or permission.
    const requestedName = !deterministicUrgent && !hasPendingHumanObligation &&
      !normalizedPatientRelationship.hasPendingHumanTask && professional === "amanda" &&
      normalizedReplyContract?.owner === "bruna" && normalizedReplyContract.allowedResponseKind === "direct_answer" &&
      normalizedReplyContract.risk !== "red" && opportunityId &&
      (!durable?.opportunityId || durable.opportunityId === opportunityId) &&
      (!durable?.professional || durable.professional === professional)
      ? requestedConversationName(text, fullConversation) : "";
    const namedConsultation = requestedName && normalizedPolicyHints?.deterministicReplyCode === "AMANDA-CONSULTA-INFO-01" &&
      normalizedPolicyHints.deterministicReplyPreview;
    if (namedConsultation) {
      normalizedPolicyHints.deterministicReplyPreview = addressConsultationPreview(namedConsultation, requestedName);
    }
    const reviewPhotoPrice = conversionExperienceEnabled && guidelinesMode === "modular" &&
      normalizedReplyContract?.unresolvedIntents?.includes("photo_assessment_request") &&
      Boolean(priceReviewInstructions({contract:normalizedReplyContract,hints:normalizedPolicyHints,
        relationship:normalizedPatientRelationship,urgent:deterministicUrgent,humanPending:hasPendingHumanObligation}));
    const firstContactVerified = Boolean(eventId && opportunityId && professional === "amanda" &&
      durable?.opportunityId === opportunityId && durable.professional === professional &&
      Array.isArray(durable.turns) && durable.coverage?.returnedTurns === durable.turns.length &&
      durable.coverage.availableTurns === durable.turns.length && durable.coverage.omittedTurns === 0 &&
      durable.coverage.excludedUnlinkedHumanTurns === 0 && durable.coverage.excludedUnlinkedLedgerTurns === 0 &&
      coverage.status === "all_available" && !coverage.excludedUnlinkedHumanTurns &&
      !coverage.excludedUnlinkedLedgerTurns && coverage.availableTurns === turns.length &&
      turns.length <= 1 && turns.every(turn => turn.role === "patient" && turn.eventId === eventId &&
        turn.text === text.trim() && ["unknown", "text"].includes(turn.messageType)));
    ({model, effort:reasoningEffort} = conversationModelFor({
      contract:normalizedReplyContract, hints:normalizedPolicyHints,
      complex: deterministicUrgent || hasPendingHumanObligation || priorInteractionKnown ||
        normalizedPatientRelationship.knownPatient || normalizedPatientRelationship.hasPendingHumanTask ||
        (!firstContactVerified && (durable.errorCode !== "full_history_disabled" || normalizedConversation.length > 0)) ||
        Boolean(normalizedConversationState?.ambiguity || normalizedLearningContext.pendingQuestion) ||
        professional !== "amanda" || /foto|imagem|operad[ao]|refazer|sintoma|dor\b|piorando|cirurgia anterior/i.test(text),
    }));
    const request = {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json; charset=utf-8",
      },
      body: JSON.stringify({
        model,
        reasoning: { effort: reasoningEffort },
        store: false,
        max_output_tokens: BRUNA_MAX_OUTPUT_TOKENS,
        safety_identifier: createSafetyIdentifier(phone),
        instructions: buildConversationInstructions({
          conversionExperienceEnabled, mode: guidelinesMode, contract: normalizedReplyContract,
          hints: normalizedPolicyHints, relationship: normalizedPatientRelationship, templateId,
          currentText:text, professional, procedure, siteResource, recentConversation:normalizedConversation,
          hasSite: Boolean(siteResource), hasKnowledge: Boolean(normalizedLearningContext.candidates.length || normalizedLearningContext.pendingQuestion),
          urgent: deterministicUrgent, humanPending: hasPendingHumanObligation,
        }) + (requestedName
          ? "\nA pessoa pediu para usar a forma de tratamento já indicada por ela. Use requestedName uma vez, sem pedir o nome de novo. É apenas uma forma de tratamento. Preserve o profissional, o código de resposta e o procedimento da prévia se ela responder ao pedido, inclusive unknown quando não há cirurgia definida."
          : "") + (!reviewPhotoPrice && !redRisk && !deterministicUrgent && !hasPendingHumanObligation && normalizedReplyContract?.owner === "bruna" &&
          normalizedReplyContract.allowedResponseKind === "direct_answer" && normalizedPolicyHints?.deterministicReplyPreview
          ? "\nPriorize o complemento escrito pelo paciente sobre o botão do site. Confira se a prévia cobre todas as perguntas, respeita o histórico, os limites clínicos e as regras de preço. Só em caso de plena segurança e correspondência integral, use standard_reply, confidence high, automaticAllowed true, replyWording approved_exact e copie de policyHints os campos deterministicReplyCode, deterministicReplyProcedure e deterministicReplyPreview para replyCode, procedure e suggestedReply. Pedir os dias e o período preferidos sem reservar horário (AMANDA-AGENDA-PREFERENCE-01) é coleta inicial. Use appointment_review quando a preferência já foi dada e precisa de conferência. Preserve pedidos de pausa e revisão humana."
          : "") + (!deterministicUrgent && !hasPendingHumanObligation &&
          normalizedPolicyHints?.deterministicReplyCode === "AMANDA-AGENDA-PREFERENCE-01" &&
          normalizedPolicyHints.deterministicReplyPreview
          ? "\nA prévia trata de coletar uma preferência, sem reservar vaga. Se a pessoa acrescentou que quer marcar, responda a esse pedido. Se a mensagem ainda não indica dia ou período, confirme a prévia pelo código AMANDA-AGENDA-PREFERENCE-01. Não substitua por explicação da avaliação. Preserve dúvidas adicionais e vetos de segurança."
          : "") + (normalizedPolicyHints?.semanticRoutePending && !deterministicUrgent &&
          !hasPendingHumanObligation && !procedure && !normalizedPolicyHints.professional
          ? "\nO profissional ainda está em aberto. Procure evidência na mensagem e no histórico. Pedir consulta ou perguntar se atende online não identifica a Dra. Amanda. Se também não houver especialidade ou procedimento que resolva o contexto, use professional unknown, procedure vazia, CONTEXT-CLARIFY-01 e reviewReason context_clarification:professional. Pergunte apenas qual profissional ou especialidade a pessoa procura, sem responder sobre modalidade ou preço antes disso."
          : "") + (redRisk && procedureAnswers.length
          ? "\nA pergunta atual corresponde integralmente a uma pergunta geral aprovada. Se o histórico e as regras do turno permitirem, responda com o texto de reviewedProcedureAnswers, mantendo todas as ressalvas. Indicação individual e cuidado ativo seguem para a equipe."
          : ""),
        input: JSON.stringify({
          source: String(platform || "WhatsApp direto"),
          procedureContext: limitText(procedure, 100),
          currentTemplateId: limitText(templateId, 80),
          cameFromWebsite: websiteEntryContext({ referenceCategory, currentMessage: text, recentConversation: normalizedConversation }).cameFromWebsite,
          siteResource,
          whatsappProfileName: requestedName ? "" : usableProfileName(patientProfileName),
          ...(requestedName ? {requestedName} : {}),
          metaAdContext: normalizeReferralContext(referralContext),
          policyHints: normalizedPolicyHints,
          patientRelationship:
            normalizedPatientRelationship,
          priorInteractionKnown:
            priorInteractionKnown === true,
          approvedKnowledge: normalizedLearningContext.candidates,
          reviewedProcedureAnswers: procedureAnswers,
          approvedClinicalFacts,
          procedureReplyExamples: approvedClinicalFacts?.facts.map(fact => procedureReplyExample(fact, procedure)).filter(Boolean) || [],
          pendingUnknownQuestion:
            normalizedLearningContext.pendingQuestion,
          replyContract: normalizedReplyContract,
          ...(conversionExperienceEnabled
            ? {
                conversionExperienceVersion:
                  BRUNA_CONVERSION_EXPERIENCE_VERSION,
              }
            : {}),
          previousConversationState: normalizedConversationState,
          contextLimitations: {
            currentMessageTruncated: Array.from(String(text || "")).length > MAX_USER_TEXT_LENGTH,
            historyMayBePartial: true,
            previousStateIsAdvisory: true,
          },
          fullConversation,
          recentConversation: normalizedConversation,
          replyContinuity: buildReplyContinuityContext({ currentMessage: text, recentConversation: normalizedConversation }),
          currentMessage: limitUserText(text),
        }),
        text: {
          verbosity: BRUNA_TEXT_VERBOSITY,
          format: {
            type: "json_schema",
            name: "liv_whatsapp_shadow_decision",
            strict: true,
            schema: SHADOW_DECISION_SCHEMA,
          },
        },
      }),
      signal: controller.signal,
    };
    const shadow = writerStage === "shadow" && typeof scheduleWriter === "function";
    let turn, facts;
    if (shadow) {
      const body = JSON.parse(request.body);
      turn = JSON.parse(body.input);
      facts = writerFacts(turn, professional);
      turn.writerFacts = facts;
      body.instructions += "\nEm selectedFactIds selecione somente IDs de writerFacts necessários neste turno. Em answerPlan liste os assuntos da resposta, sem criar fatos. Sem cobertura, devolva listas vazias.";
      body.text.format.schema = writerSchema(SHADOW_DECISION_SCHEMA);
      body.input = JSON.stringify(turn);
      request.body = JSON.stringify(body);
    }
    if (controller.signal.aborted || Date.now() - startedAt >= BRUNA_CONVERSATION_TIMEOUT_MS) {
      return result("failed", { errorCode: "timeout" });
    }
    const initialDeadline = () => {
      return result("failed", { errorCode: "timeout", timeoutStage: "initial", firstContactVerified });
    };
    // Reading the ledger can consume most of a synchronous invocation. Only
    // the durable worker gets a separate decision budget, once per attempt.
    if (backgroundReply === true) {
      clearTimeout(timeout);
      decisionDeadline = Date.now() + BRUNA_BACKGROUND_DECISION_TIMEOUT_MS;
      timeout = setTimeout(() => controller.abort(), BRUNA_BACKGROUND_DECISION_TIMEOUT_MS);
    }
    let initialAttempt;
    try {
      initialAttempt = await fetchAttempt(request, "initial");
    } catch (error) {
      if (controller.signal.aborted && error?.name === "AbortError") return initialDeadline();
      throw error;
    }
    if (controller.signal.aborted && initialAttempt.attempt.outcome === "timeout") return initialDeadline();
    const { response } = initialAttempt;
    let responseData = initialAttempt.data;

    if (!response.ok) {
      return result("failed", {
        httpStatus: response.status,
        errorCode: "http_error",
      });
    }

    if (initialAttempt.invalidJson) {
      return result("failed", {
        httpStatus: response.status,
        errorCode: "invalid_response",
      });
    }

    // The provider may finish parsing just as the local deadline expires.
    if (controller.signal.aborted || Date.now() >= decisionDeadline) {
      initialAttempt.attempt.outcome = "timeout";
      return initialDeadline();
    }
    const parseOptions = {
      writerPlan: shadow,
      deterministicUrgent,
      replyContract: normalizedReplyContract,
      currentMessage: text,
      patientProfileName,
      hasConversationHistory:
        normalizedConversation.length > 0 ||
        priorInteractionKnown === true,
      patientRelationship:
        normalizedPatientRelationship,
      recentConversation: normalizedConversation,
      priorInteractionKnown:
        priorInteractionKnown === true,
      learningContext: normalizedLearningContext,
      humanContextContinuationCandidate:
        normalizedPolicyHints?.humanContextContinuationCandidate === true,
      conversionExperienceEnabled,
    };
    let parsed = parseOpenAIShadowResponse(responseData, model, parseOptions);
    initialAttempt.attempt.outcome = parsed.status === "completed" ? "completed" : parsed.errorCode;
    // A second reader may resolve an uncertain approval, never override a veto.
    const first = parsed.decision;
    const baseline = conversationModelFor({complex:true});
    if (model !== baseline.model && parsed.status === "completed" && first?.route === "standard_reply" &&
        first.automaticAllowed && !first.urgent && first.professional === "amanda" &&
        (first.confidence !== "high" || first.replyCode !== normalizedPolicyHints.deterministicReplyCode) &&
        !controller.signal.aborted && decisionDeadline - Date.now() >= BRUNA_REVISION_MIN_REMAINING_MS) {
      emitExecution();
      attempts.length = 0;
      inferenceStarted = Date.now();
      model = baseline.model;
      request.body = JSON.stringify({...JSON.parse(request.body), model, reasoning:{effort:baseline.effort}});
      const retry = await fetchAttempt(request, "initial");
      if (controller.signal.aborted || Date.now() >= decisionDeadline) {
        retry.attempt.outcome = "timeout";
        return initialDeadline();
      }
      if (!retry.response.ok || retry.invalidJson) return result("failed", {httpStatus:retry.response.status,
        errorCode:retry.invalidJson ? "invalid_response" : "http_error"});
      responseData = retry.data;
      parsed = parseOpenAIShadowResponse(responseData, model, parseOptions);
      retry.attempt.outcome = parsed.status === "completed" ? "completed" : parsed.errorCode;
    }
    if (!conversionExperienceEnabled || parsed.status !== "completed" ||
        parsed.decision?.route !== "standard_reply" || parsed.decision.confidence !== "high" ||
        !parsed.decision.automaticAllowed || parsed.decision.urgent) return parsed;

    // Keep the original reading across the one revision, including when a
    // second, generic draft omits the previously identified question.
    const questionHints = { procedure, marketingPrefill: normalizedPolicyHints?.marketingPrefill,
      conversationState: parsed.decision.conversationState };

    if (normalizedPolicyHints?.reason === "price_subject_clarification" && !deterministicUrgent &&
        !hasPendingHumanObligation && normalizedReplyContract?.owner === "bruna" &&
        normalizedReplyContract?.allowedResponseKind === "direct_answer") {
      return { ...parsed, decision: { ...parsed.decision, replyCode: CONTEXT_CLARIFICATION_CODE,
        suggestedReply: priceSubjectQuestion(text), reviewReason: "context_clarification:price_subject" } };
    }
    if (reviewPhotoPrice && needsPhotoPriceIntroduction(normalizedReplyContract, normalizedPolicyHints)) {
      const decision = parsed.decision;
      const paragraphs = normalizedPolicyHints.deterministicReplyPreview.split(/\n\s*\n/);
      const index = paragraphs.indexOf(literalPriceDisclosure);
      if (decision.professional !== "amanda" || decision.procedure !== "lifting_facial" ||
          decision.replyCode !== "LIFTING-PRICE-RANGE-01" || index < 1 ||
          !paragraphs[index - 1].includes("R$") || !decision.suggestedReply ||
          /R\$|\d|\bmil\b/i.test(decision.suggestedReply)) return result("failed", { errorCode: "price_composition_invalid" });
      decision.suggestedReply = [decision.suggestedReply, paragraphs[index - 1], literalPriceDisclosure].join("\n\n");
    }

    function finishReply(response, body) {
      const decision = {...response.decision, suggestedReply:body};
      if (!namedConsultation || decision.replyCode !== "AMANDA-CONSULTA-INFO-01") return {...response,decision};
      const addressed = addressConsultationPreview(body, requestedName);
      const mentions = value => value.split(/[^\p{L}’'-]+/u).filter(word =>
        word.toLowerCase() === requestedName.toLowerCase()).length;
      const textWithName = mentions(body) ? body : addressed;
      const profile = usableProfileFirstName(patientProfileName);
      if (mentions(textWithName) !== 1 ||
          (profile && profile.toLowerCase() !== requestedName.toLowerCase() &&
          textWithName.split(/[^\p{L}’'-]+/u).some(word=>word.toLowerCase()===profile.toLowerCase()))) {
        return {...response,decision:{...decision,route:"human_review",automaticAllowed:false,
          suggestedReply:"",reviewReason:"requested_name_mismatch",conversationState:{
            ...decision.conversationState,owner:"human_team",nextExpectedAction:"conferir como a pessoa pediu para ser chamada"}}};
      }
      return {...response,requestedConsultationName:requestedName,decision:{...decision,suggestedReply:textWithName}};
    }

    const assess = value => assessReplyContinuity({ body: value, currentMessage: text, recentConversation: normalizedConversation });
    const continuity = assess(parsed.decision.suggestedReply);
    const effectiveAction = decision => buildSemanticReplyConversationAction({
      action: normalizedReplyContract?.owner === 'bruna' && normalizedReplyContract.allowedResponseKind === 'direct_answer'
        ? CONVERSATION_ACTIONS.RESPOND : CONVERSATION_ACTIONS.WAIT_TEAM,
      replyContract: normalizedReplyContract,
    }, decision, {hasPendingHumanObligation});
    const styleReason = (value, decision) => {
      if (!deterministicUrgent && !hasPendingHumanObligation && !normalizedPatientRelationship.hasPendingHumanTask &&
          normalizedReplyContract?.owner === "bruna" && normalizedReplyContract.allowedResponseKind === "direct_answer" &&
          !["active_care", "pause", "closed"].includes(normalizedReplyContract.stage) &&
          restartsPatientRequest(text, value, questionHints)) return "pergunta_ja_informada";
      if (!deterministicUrgent && !hasPendingHumanObligation && normalizedReplyContract?.owner === "bruna" &&
          normalizedReplyContract.allowedResponseKind === "direct_answer" && decision.professional === "amanda") {
        const missing = missingReplyTopics(text, value);
        if (missing.length) return "perguntas_sem_resposta_" + missing.join("_");
      }
      return replyStyleRevisionReason({ body: value, currentText: text,
      recentConversation: normalizedConversation, replyContract: normalizedReplyContract,
        conversationAction: effectiveAction(decision) });
    };
    const styleFailure = styleReason(continuity.body, parsed.decision);
    if (!continuity.needsRevision && !styleFailure) {
      if (shadow && !hasPendingHumanObligation && !deterministicUrgent) {
        const decision = parsed.decision;
        const validate = (draft,protectedText = "") => {
          const rules = [];
          const checked = parseOpenAIShadowResponse({status:"completed",output_text:JSON.stringify({...decision,suggestedReply:draft})},model,
            {...parseOptions,onWriterGuard:(rule,change)=>rules.push({rule,change})}).decision;
          if (!checked) return {allowed:false, rule:"invalid_decision_schema"};
          if (!writerGuardsAllow(draft,decision,checked,rules))
            return {allowed:false, rule:rules.map(item=>item.rule).join("+") || "decision_guard",guardChanges:rules};
          const body = checked.suggestedReply;
          if (!body.includes(protectedText)) return {allowed:false,rule:"protected_financial_copy",guardChanges:rules};
          const continuityCheck = assess(body);
          if (continuityCheck.needsRevision || continuityCheck.body !== body)
            return {allowed:false, rule:"continuity:"+(continuityCheck.removed.join("+") || "changed_body"),guardChanges:rules};
          const style = styleReason(body,checked);
          if (style) return {allowed:false, rule:"style:"+style,guardChanges:rules};
          const gate = validateOutboundReply({body,currentText:text,recentConversation:normalizedConversation,conversationAction:effectiveAction(checked)});
          return {allowed:gate.allowed,rule:gate.allowed ? undefined : "outbound:"+gate.reason,guardChanges:rules};
        };
        try {
          if (validate(continuity.body).allowed) scheduleWriter(async (eventId) => {
            const report = await shadowWriter({stage:writerStage,turn,facts,decision,plan:JSON.parse(extractOutputText(responseData)),
              reference:continuity.body,startedAt,fetchImpl,apiKey,model:BRUNA_WRITER_MODEL,validate});
            await logImpl({source:"bruna_writer_shadow",category:"ai_usage",reason:report.status,sourceId:eventId || randomUUID(),fields:report});
          });
        } catch { /* The original response is independent of shadow scheduling. */ }
      }
      return finishReply(parsed, continuity.body);
    }

    continuityFallback = { ...parsed, decision: { ...parsed.decision, route: "human_review", automaticAllowed: false,
      suggestedReply: "", reviewReason: styleFailure || "reply_continuity_no_progress",
      conversationState: { ...parsed.decision.conversationState, owner: "human_team",
        nextExpectedAction: "revisar a resposta repetitiva e responder ao assunto pendente" } } };
    // One revision shares the decision deadline. Never give a rewrite
    // another full window or replay an inbound event to fix style.
    const remainingMs = decisionDeadline - Date.now();
    if (controller.signal.aborted || remainingMs < BRUNA_REVISION_MIN_REMAINING_MS) return continuityFallback;
    const revisionRequest = JSON.parse(request.body);
    revisionRequest.input = JSON.stringify({ ...JSON.parse(revisionRequest.input), continuityRevision: {
      previousDraft: parsed.decision.suggestedReply,
      repeatedElements: continuity.removed,
      styleFailure,
      replyContract: effectiveAction(parsed.decision).replyContract,
      instruction: "Responda cada pergunta ainda em aberto, inclusive as de mensagens anteriores do bloco. Se faltar um dado autorizado, encaminhe para revisão sem inventar. Reescreva a resposta a partir da informação nova da paciente e dos approvedClinicalFacts disponíveis. Corrija styleFailure respeitando os limites de perguntas, links e CTA do replyContract; use uma conversa natural, sem menu. A descrição já recebida responde à descoberta: ofereça uma informação específica útil, sem repetir a explicação geral da consulta, presumir sofrimento ou pedir novamente região/objetivo. Não acrescente fatos, promessas, indicação ou agenda sem base. Encerre sem pergunta quando suficiente; se não houver resposta útil e segura, mantenha revisão humana.",
    } });
    const revisionAttempt = await fetchAttempt({ ...request, body: JSON.stringify(revisionRequest) }, "revision");
    const revisedResponse = revisionAttempt.response;
    if (controller.signal.aborted || Date.now() >= decisionDeadline || !revisedResponse.ok) return continuityFallback;
    if (revisionAttempt.invalidJson) return continuityFallback;
    const revised = parseOpenAIShadowResponse(revisionAttempt.data, model, parseOptions);
    revisionAttempt.attempt.outcome = revised.status === "completed" ? "completed" : revised.errorCode;
    if (revised.status !== "completed") return continuityFallback;
    if (revised.decision?.route !== "standard_reply" || !revised.decision.automaticAllowed || revised.decision.urgent) return revised;
    if (revised.decision.confidence !== "high") return continuityFallback;
    const revisedContinuity = assess(revised.decision.suggestedReply);
    if (revisedContinuity.needsRevision || !revisedContinuity.body || styleReason(revisedContinuity.body, revised.decision)) return continuityFallback;
    return finishReply(revised, revisedContinuity.body);
  } catch (error) {
    if (continuityFallback) return continuityFallback;
    return result("failed", {
      httpStatus: null,
      errorCode: error?.name === "AbortError" ? "timeout" : "request_failed",
    });
  } finally {
    clearTimeout(timeout);
    emitExecution();
  }
}
