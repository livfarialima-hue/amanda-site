import { beginRegistration, continueRegistration, registrationAnchor, registrationCopy,
  registrationFields, maskRegistrationCpf } from "./lib/appointment-registration.mjs";
import { capabilityMode } from "./lib/automation-mode.mjs";
import { selectTimeoutPriceReply } from "./lib/approved-price-timeout.mjs";
import { BRUNA_RUNTIME_VERSION } from "./lib/bruna-runtime-version.mjs";
import { observeAcceptedReply } from "./lib/bruna-writer.mjs";
import { ACTIVE_GUIDELINES_MODE } from "./lib/conversation-guidelines.mjs";
import { archiveEnabled, archiveRecordFromEnvelope, queueConversationArchive } from "./lib/conversation-archive-outbox.mjs";
import { isReactionMessageType } from "./lib/inbound-message-kind.mjs";
import { extractInboundText } from "./lib/extract-inbound-text.mjs";
import { audioTranscriptionEnabled, transcribeYCloudAudio } from "./lib/audio-transcription.mjs";
import { PENDING_AUDIO_TEXT, liftingOpeningDetails, priceSubjectQuestion, latestConsultationModality, needsMinorReview, wantsInformationOnly } from "./lib/patient-turn-context.mjs";
export { extractInboundText } from "./lib/extract-inbound-text.mjs";
import { refreshInboundReplyContext } from "./lib/inbound-reply-context.mjs";
import { buildConsultationQuestionBundle } from './lib/consultation-question-bundle.mjs';
import { paymentCandidate } from "./lib/consultation-payment.mjs";
import {
  enrichAutomationPlanFromConversation,
  isAvailabilityRequest,
  isConsultationInformationRequest,
  isConsultationPriceRequest,
  explicitBookingAddition,
  asksAmandaConsultationHours,
  bookingAfterIntroduction,
  isSchedulingRequest,
  planAutomation,
} from "./lib/whatsapp-automation.mjs";
import { isAutomaticSurgicalPriceProcedure, resolveSurgicalPricePlan } from "./lib/surgical-price-policy.mjs";
import { hasSpecificPatientRequest, isGenericPatientOpening, UNAVAILABLE_PATIENT_TEXT } from "./lib/patient-turn-context.mjs";
import {
  normalizeYCloudMessageUpdated,
  hashYCloudIdentifier,
  normalizeYCloudTemplateEvent,
} from "./lib/ycloud-message-observability.mjs";
import { normalizeAutomationMode } from "./lib/automation-mode.mjs";
import {
  inboundReplyPriority,
  MARKETING_PREFILL_TEMPLATE_ID,
  openingContext,
  faceConversationText,
  faceQuestionTopic,
  faceTeamQuestion,
  siteQuestionAddition,
  faceTimesRequest,
  isFaceTimesOpening,
  normalizeMarketingPrefillTemplateId,
} from "./lib/marketing-prefill.mjs";
import {
  buildAppointmentPreferenceCollectionReply,
  requestedWindow,
  firstVisitPreferenceAnswer,
  facePreferenceForReview,
  buildFacePreferenceReceipt,
  buildAppointmentSuggestion,
  buildLiveConsultationOffer,
  hasAppointmentPreferenceInConversation,
  isAppointmentAlertEnabled,
  isAppointmentOfferAcceptance,
  isAppointmentPreferenceReply,
} from "./lib/appointment-suggestions.mjs";
import {
  buildAppearanceDistressReviewReply,
  buildCampaignReferenceExplanationReply,
  AMANDA_CONSULTATION_PRICE_REPLY,
  personalOpeningCandidate,
  nightConsultationDetails,
  buildConsultationInformationReply,
  consultationPlanningReply,
  buildContextRoutingClarificationReply,
  buildImageAcknowledgementReply,
  buildInsuranceAcceptanceReply,
  buildInsuranceCoverageReply,
  buildMarketingPrefilledOpeningReply,
  metaLiftingEntry,
  buildFaceQuestionReply,
  buildProcedureContinuationReply,
  buildMissingInboundTextClarificationReply,
  buildAdministrativeSideAnswer,
  openingAdministrativeAnswer,
  buildBeforeAfterReply,
  buildOfficialChannelsReply,
  buildPatientReply,
  buildDanielExamReturn,
  hasClinicLocationInConversation,
  hasConsultationExplanationInConversation,
  hasPendingReactivationHandoff,
  shouldSendAutomaticPatientReply,
  shouldSendOpenAIPatientReply,
} from "./lib/patient-replies.mjs";
import {
  buildLiftingFacialInformationReply,
  liftingFacialInformationReplyCode,
} from "./lib/lifting-information.mjs";
import {
  normalizeDuplicateReason,
} from "./lib/lead-deduplication.mjs";
import {
  appendConversationTurn,
  conversationTurnWithinMemoryWindow,
  hydrateConversationMemory,
  readConversationTurns,
  toOpenAIConversation,
  updateConversationSemanticState,
  shouldHydrateConversationHistory,
} from "./lib/conversation-memory.mjs";
import {
  getDurableConversationContext,
} from "./lib/conversation-ledger.mjs";
import {
  coalesceUnansweredPatientBlock,
} from "./lib/inbound-burst-context.mjs";
import {
  clearExternalProfessionalContext,
  detectExternalProfessionalAppointment,
  getExternalProfessionalContext,
  markExternalProfessionalContext,
  resolveExternalAppointment,
} from "./lib/external-professional-context.mjs";
import { runOpenAIShadow } from "./lib/openai-shadow.mjs";
import { proposeKnowledgeCandidate } from "./lib/knowledge-candidate.mjs";
import {
  normalizeKnowledgeContext,
  approvedPartialAnswer,
  buildPediatricReviewAcknowledgement,
  buildUnknownHoldingReply,
  buildSafeInternalReviewSuggestion,
  classifyLearningRisk,
  isKnowledgeDecision,
  isUnknownClarificationDecision,
  isUnknownReviewDecision,
  knowledgeRuleId,
  learningSubject,
  shouldDigestLearningDecision,
  HUMAN_LEARNING_PROTOCOL,
} from "./lib/knowledge-learning.mjs";
import {
  checkLatestInboundReply,
  getLatestInboundReplyMarker,
  markLatestInboundForReply,
  replyDebounceKindForInbound,
  shouldRecoverExactDuplicateRetry,
  waitForLatestInboundReply,
} from "./lib/reply-debounce.mjs";
import {
  claimPatientReplySlot,
  completePatientReplySlot,
  releasePatientReplySlot,
} from "./lib/patient-reply-throttle.mjs";
import {
  isReviewAlertConfigured,
  deliveryReviewInput,
  sendReviewAlertEmailCopy,
  sendYCloudReviewAlert,
} from "./lib/ycloud-review-alert.mjs";
import {
  getRecommendedSiteResource,
  isDirectSiteRequest,
} from "./lib/site-content.mjs";
import {
  buildPendingHospitalQuoteAlert,
  buildPriceReviewAlert,
  buildSurgicalInitialPriceReply,
  buildSurgicalPriceHoldingReply,
  buildSurgicalPriceSuggestedReply,
  globalCompositionReply,
  buildAcceptedProcedurePriceReply,
  isSurgicalPriceReview,
} from "./lib/surgical-price-review.mjs";
import {
  amandaReviewGuidance,
  BRUNA_CONVERSION_EXPERIENCE_VERSION,
  isBrunaConversionExperienceEnabled,
  hasKnownPriorClinicInteraction,
} from "./lib/bruna-conversion-experience.mjs";
import {
  cancelPendingHumanResume,
  confirmNoHumanControl,
  getHumanResumeControl,
  HUMAN_RESUME_DELAY_MS,
  markBrunaResumed,
  markHumanTakeover,
  scheduleHumanResume,
} from "./lib/human-resume-queue.mjs";
import {
  guardAutomaticReplyAgainstHumanRace,
} from "./lib/automatic-reply-guard.mjs";
import { rememberBusinessNumber } from "./lib/business-number-registry.mjs";
import {
  detectManualAppointment,
  detectPatientAppointmentSelection,
  detectPatientAppointmentReply,
} from "./lib/appointment-confirmation.mjs";
import {
  isAutomatedAppointmentProfessional,
  professionalByKey,
} from "./lib/professional-registry.mjs";
import { newPatientReview } from "./lib/new-patient-review.mjs";
import {
  buildHumanReviewEnvelope,
  formatHumanReviewEnvelope,
} from "./lib/human-review-envelope.mjs";
import {
  buildAppointmentReviewUrl,
  createAppointmentReview,
} from "./lib/appointment-review-store.mjs";
import {
  buildOvernightHandoffMessage,
  isHumanResumeServiceOpen,
  nextHumanResumeServiceTime,
  shouldSendOvernightHandoff,
} from "./lib/human-resume-policy.mjs";
import {
  decideConversationAction,
  hasUnresolvedPatientRequest,
  isExplicitNightPause,
  isPatientDecisionPause,
  isPendingHumanCommitmentAcknowledgement,
  isReplyToHumanContextWithoutStandaloneRequest,
  isShortAffirmativeReplyToHumanQuestion,
  isStandaloneRequestInvitedByHuman,
} from "./lib/conversation-action-controller.mjs";
import {
  buildExtremeNightAcknowledgement,
  buildExtremeNightEmailAlert,
  hasExtremeNightAcknowledgement,
  isExtremeNight,
} from "./lib/extreme-night-policy.mjs";
import {
  outboundDeliveryIssue,
  sendControlledPatientReply,
  readOutboundReplyStatus,
} from "./lib/outbound-reply-gate.mjs";
import {
  buildSemanticReplyConversationAction,
  CONTEXT_CLARIFICATION_CODE,
  CONTEXT_CONTINUATION_CODE,
  prepareSemanticContextContinuationAction,
  semanticDecisionConfirmsDeterministicReply,
  selectConfirmedReplyText,
  deterministicReplyCoversPatientQuestions,
  missingReplyTopics,
  normalizeUnroutedInitialInquiryAssessment,
} from "./lib/semantic-reply-policy.mjs";
export { semanticDecisionConfirmsDeterministicReply };
import {
  attributionClaimantId,
  writeOperationalLog,
} from "./lib/operational-log.mjs";
export { buildOperationalLogRecord } from "./lib/operational-log.mjs";
import {
  isTechnicalClickId,
  stripAttributionTransportToken,
  extractAttributionJourneyToken,
  resolveAttributionJourney,
} from "./lib/attribution-journey-store.mjs";

import {
  ensureCareAlert,
  completeInboundRecovery,
  registerInboundRecovery,
  humanEchoKey,
  settleDeferredInboundRecovery,
  shouldAwaitActiveReplyBeforeAcknowledgement,
  shouldCompleteInboundRecovery,
  shouldSuppressExactInboundDuplicate,
} from "./lib/inbound-recovery.mjs";
import {
  dispatchInboundRecovery,
  isInboundBackgroundEnabled,
} from "./lib/inbound-recovery-dispatch.mjs";
import {
  applyPatientRelationshipPolicy,
  blocksAutomatedPatientMessages,
  hasVerifiedContactPreference,
  isKnownPatientRelationship,
  buildPatientCommitment,
  reusablePriceCommitment,
  buildRelationshipAlertMessage,
  normalizePatientRelationship,
  patientRelationshipPromptContext,
  prependRelationshipAlertContext,
} from "./lib/patient-relationship.mjs";
import { verifyYCloudSignature } from "./lib/ycloud-webhook-security.mjs";
import {
  buildProfessionalFactPartialReview,
  buildProfessionalFactReviewAlert,
} from "./lib/professional-fact-review.mjs";
import {
  resolvePatientDisplayName,
  resolveContactIdentity,
  usableKnownPatientName,
  usableProfileFirstName,
  usableProfileName,
} from "./lib/profile-name.mjs";
import {
  hasConfiguredInternalTeamPhones,
  isInternalTeamPhone,
} from "./lib/internal-team-phones.mjs";

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

function overnightHandoffReason(
  plan,
  appointmentReviewCandidate,
) {
  if (appointmentReviewCandidate) {
    return "scheduling_or_confirmation";
  }

  const reason = String(plan?.reason || "");
  return shouldSendOvernightHandoff(reason) ? reason : "";
}

function isOutsideHumanServiceHours(value, env = process.env) {
  const timestamp = new Date(value || "").getTime();
  if (!Number.isFinite(timestamp)) return false;
  return !isHumanResumeServiceOpen(timestamp, env);
}

function normalizePhone(value) {
  const compact = String(value || "").replace(/[\s()-]/g, "");

  if (/^\+\d{8,15}$/.test(compact)) return compact;
  if (/^55\d{10,11}$/.test(compact)) return `+${compact}`;

  return null;
}

function normalizeComparableMessage(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .toLowerCase();
}

function isWhatsAppBusinessAutomaticGreeting(echo) {
  if (String(echo?.type || "").toLowerCase() !== "text") return false;

  const text = normalizeComparableMessage(echo?.text?.body);

  return new Set([
    "oi como podemos ajudar",
    "ola como podemos ajudar",
  ]).has(text);
}

function boundedReferralText(value, maximumLength = 300) {
  return Array.from(
    String(value || "")
      .replace(/[\u0000-\u001f\u007f]/g, " ")
      .replace(/\s+/g, " ")
      .trim(),
  )
    .slice(0, maximumLength)
    .join("");
}

function extractReferralContext(message) {
  const referral = message?.referral;

  if (!referral || typeof referral !== "object") return null;

  const sourceType = boundedReferralText(
    referral.source_type || referral.sourceType,
    40,
  ).toLowerCase();

  if (sourceType !== "ad") return null;

  const context = {
    sourceType: "ad",
    mediaType: boundedReferralText(
      referral.media_type || referral.mediaType,
      40,
    ),
    headline: boundedReferralText(referral.headline, 300),
    body: boundedReferralText(referral.body, 500),
  };

  return Object.fromEntries(
    Object.entries(context).filter(([, value]) => Boolean(value)),
  );
}

function matchMetaCode(value, anchored = false) {
  const boundary = anchored ? "^\\s*" : "\\b";
  const pattern = new RegExp(
    `${boundary}(M26[A-Z]\\d{2}[A-Z])` +
      `(?:\\s*(?:-|\\|)\\s*(C\\d{2}(?:H\\d{2})?))?` +
      `(?:\\s*(?:-|\\|)\\s*(AF\\d{2}))?` +
      `(?![A-Z0-9-])`,
    "i",
  );
  const match = String(value || "").match(pattern);

  if (!match) return null;

  return [match[1], match[2], match[3]]
    .filter(Boolean)
    .join("-")
    .toUpperCase();
}

function matchGoogleCode(value, anchored = false) {
  const boundary = anchored ? "^\\s*" : "\\b";
  const pattern = new RegExp(
    `${boundary}(G26[A-Z0-9]{2,16})` +
      `(?:\\s*-\\s*(AF\\d{2}))?` +
      `(?![A-Z0-9-])`,
    "i",
  );
  const match = String(value || "").match(pattern);

  if (!match) return null;

  return [match[1], match[2]].filter(Boolean).join("-").toUpperCase();
}

function matchLegacyGoogleCode(value, anchored = false) {
  const boundary = anchored ? "^\\s*" : "\\b";
  const pattern = new RegExp(
    `${boundary}((?:LC|LF|BF)\\d{2})(?![A-Z0-9])`,
    "i",
  );
  const match = String(value || "").match(pattern);

  return match ? match[1].toUpperCase() : null;
}

function matchSiteCta(value, anchored = false) {
  const boundary = anchored ? "^\\s*" : "\\b";
  const pattern = new RegExp(
    `${boundary}(AF\\d{2})(?![A-Z0-9])`,
    "i",
  );
  const match = String(value || "").match(pattern);

  return match ? match[1].toUpperCase() : null;
}

function matchStructuredSiteReference(value, anchored = false) {
  const boundary = anchored ? "^\\s*" : "\\b";
  const pattern = new RegExp(
    `${boundary}(` +
      `(?:SITE-[A-Z0-9_]+(?:-[A-Z0-9_]+)*)|` +
      `(?:G26[A-Z0-9]{2,16}(?:-[A-Z0-9_]+)*)|` +
      `(?:M26[A-Z]\\d{2}[A-Z](?:-[A-Z0-9_]+)*)` +
      `)(?![A-Z0-9_-])`,
    "i",
  );
  const match = String(value || "").match(pattern);
  if (!match) return null;

  const reference = match[1];
  if (/^SITE-/i.test(reference)) {
    return { value: reference, family: "site_page" };
  }
  if (/^G26/i.test(reference)) {
    return { value: reference, family: "google" };
  }
  return { value: reference, family: "meta" };
}

const SITE_PAGE_REFERENCES = [
  ["Lifting Facial", /^\s*lifting\s+facial\b/i],
  ["Lifting Cervical", /^\s*lifting\s+cervical\b/i],
  ["Blefaroplastia", /^\s*blefaroplastia\b/i],
  ["Otoplastia", /^\s*otoplastia\b/i],
  ["Avaliacao Facial", /^\s*avalia[cç][aã]o\s+facial\b/i],
  ["Lip Lifting", /^\s*(?:lip\s*lifting|lifting\s+labial)\b/i],
  ["Lipo de Papada", /^\s*lipo\s+de\s+papada\b/i],
  ["Lipoaspiracao", /^\s*lipoaspira[cç][aã]o\b/i],
  ["Abdominoplastia", /^\s*abdominoplastia\b/i],
  ["Mastopexia com Protese", /^\s*mastopexia\s+com\s+pr[oó]tese\b/i],
  ["Mastopexia", /^\s*mastopexia\b/i],
  ["Protese de Mama", /^\s*pr[oó]tese\s+de\s+mama\b/i],
  ["Mamoplastia Redutora", /^\s*mamoplastia\s+redutora\b/i],
  ["Braquioplastia", /^\s*braquioplastia\b/i],
  ["Ninfoplastia", /^\s*ninfoplastia\b/i],
  ["Contorno Corporal", /^\s*contorno\s+corporal\b/i],
  ["Pos-Bariatrica", /^\s*p[oó]s[- ]bari[aá]trica\b/i],
];

const META_AD_REFERENCES = Object.freeze({
  // M26F01W | C01H01 | Como funciona a avaliação | WA
  "120250469052940627": "M26F01W-C01H01",
  // M26F01W | C06H01 | Lifting
  "120250446134900627": "M26F01W-C06H01",
  // M26F01W | C06H01 | Lifting facial | novo ciclo 40+ | WA direto
  "120251254720680627": "M26F01W-C06H01",
  // M26C01W | C07H01 | Lifting cervical | WA direto
  "120251248762170627": "M26C01W-C07H01",
  // M26C02S | C07H01 | Lifting cervical | Site -> WhatsApp
  "120251249058760627": "M26C02S-C07H01",
});

const META_AD_PREFILL_TEMPLATES = Object.freeze(
  Object.fromEntries(
    Object.keys(META_AD_REFERENCES).map((sourceId) => [
      sourceId,
      MARKETING_PREFILL_TEMPLATE_ID,
    ]),
  ),
);

// Prepared H02 creatives have explicit text references only. Never invent
// a provider ID. Source-only attribution requires a verified mapping above.
const META_AD_PREFILL_REFERENCES = new Set([
  ...Object.values(META_AD_REFERENCES),
  "M26F01W-C06H02",
  "M26C01W-C07H02",
]);

export function extractPrefillTemplateId(message, journey, attribution) {
  const referral = message?.referral;
  const explicitTemplateId =
    message?.template_id ||
    message?.templateId ||
    message?.context?.template_id ||
    referral?.template_id ||
    referral?.templateId ||
    journey?.cta?.template_id ||
    "";
  const normalizedExplicit = normalizeMarketingPrefillTemplateId(
    explicitTemplateId,
  );
  if (normalizedExplicit) return normalizedExplicit;

  const sourceId = String(
    referral?.source_id || referral?.sourceId || "",
  ).trim();
  const mappedSourceTemplateId = normalizeMarketingPrefillTemplateId(
    META_AD_PREFILL_TEMPLATES[sourceId],
  );
  if (mappedSourceTemplateId) return mappedSourceTemplateId;

  // Alguns eventos click-to-WhatsApp chegam sem source_id, embora o código
  // canônico do CTA tenha sido resolvido. O código aprovado é um identificador
  // estruturado do template; palavras da mensagem nunca participam desta
  // decisão. Isso impede que um prefill isolado vire intenção pessoal apenas
  // porque o provedor omitiu o identificador do anúncio.
  const canonicalReference = String(attribution?.reference || "").trim();
  if (
    String(attribution?.platform || "") === "Meta" &&
    String(attribution?.referenceCategory || "") === "meta_coded" &&
    META_AD_PREFILL_REFERENCES.has(canonicalReference)
  ) {
    return MARKETING_PREFILL_TEMPLATE_ID;
  }

  return "";
}

function matchMetaAdReference(message) {
  const sourceId = String(
    message?.referral?.source_id ||
    message?.referral?.sourceId ||
    "",
  ).trim();

  if (!/^\d{5,30}$/.test(sourceId)) return null;

  return {
    value: META_AD_REFERENCES[sourceId] || `META-AD-${sourceId}`,
    family: META_AD_REFERENCES[sourceId] ? "meta_mapped" : "meta_ad_id",
  };
}

function matchSitePageReference(value) {
  for (const [canonical, pattern] of SITE_PAGE_REFERENCES) {
    if (pattern.test(String(value || ""))) return canonical;
  }

  return null;
}

function matchNeutralCode(value, anchored = false) {
  const structuredSiteReference = matchStructuredSiteReference(value, anchored);
  if (structuredSiteReference) return structuredSiteReference;

  const meta = matchMetaCode(value, anchored);
  if (meta) return { value: meta, family: "meta" };

  const google = matchGoogleCode(value, anchored);
  if (google) return { value: google, family: "google" };

  const legacyGoogle = matchLegacyGoogleCode(value, anchored);
  if (legacyGoogle) {
    return { value: legacyGoogle, family: "google_legacy" };
  }

  const siteCta = matchSiteCta(value, anchored);
  if (siteCta) return { value: siteCta, family: "site_cta" };

  if (anchored) {
    const sitePage = matchSitePageReference(value);
    if (sitePage) return { value: sitePage, family: "site_page" };
  }

  return null;
}

function extractExplicitReference(text) {
  const labelPattern = /\b(?:refer[eê]ncia|ref)\.?\s*:?\s*/giu;

  for (const label of String(text || "").matchAll(labelPattern)) {
    const remainder = text.slice(label.index + label[0].length);
    const reference = matchNeutralCode(remainder, true);
    if (reference) return reference;
  }

  return null;
}

function extractClickIds(text) {
  const clickIds = {};
  if (/\b(?:gclid|gbraid|wbraid)\s*[:=]\s*[\w~-]{7,}\r?\n(?:[_~-][\w~-]{5,}|[A-Za-z]{1,3}\d{4,}[\w~-]*)/i.test(text)) return {};
  const pattern =
    /\b(GCLID|GBRAID|WBRAID)[^\S\r\n]*[:=][^\S\r\n]*([A-Za-z0-9._~-]{10,300})(?![A-Za-z0-9._~-])/gi;

  for (const match of String(text || "").matchAll(pattern)) {
    const field = match[1].toLowerCase();
    match[2]=match[2].replace(/\.+$/,"");
    if (match[2].length<10) return {};
    if (!isTechnicalClickId(match[2]) || Object.keys(clickIds).some(key=>key!==field)) return {};
    if (clickIds[field] && clickIds[field]!==match[2]) return {};
    clickIds[field] = match[2];
  }

  return clickIds;
}

function hasSafeSiteEvidence(payload, message) {
  const candidates = [
    message.source,
    message.sourceType,
    message.origin?.type,
    message.context?.source,
    payload.source,
    payload.origin?.type,
  ];
  const safeSiteValues = new Set(["site", "web", "website"]);

  return candidates.some((value) =>
    safeSiteValues.has(String(value || "").trim().toLowerCase()),
  );
}

export function attributionFallbackReason(referenceCategory) {
  switch (String(referenceCategory || "")) {
    case "meta_uncoded":
      return "meta_referral_without_mapped_code";
    case "meta_ad_id":
      return "meta_ad_id_without_campaign_mapping";
    case "google_click_id":
      return "google_click_without_campaign_code";
    case "site_uncoded":
      return "site_source_without_campaign_code";
    case "whatsapp_uncoded":
      return "direct_or_unknown_without_code";
    default:
      return "";
  }
}

function platformFromJourneyChannel(channel) {
  switch (String(channel || "")) {
    case "meta_ads":
      return "Meta";
    case "google_ads":
      return "Google";
    case "organic_search":
    case "ai_referral":
    case "social_organic":
    case "referral":
      return "Orgânico/Conteúdo";
    case "direct":
      return "WhatsApp direto";
    default:
      return "Não identificada";
  }
}

function referenceCategoryFromJourney(journey, platform) {
  const campaignCode = String(
    journey?.first_touch?.campaign_code || "",
  );
  if (platform === "Meta") return campaignCode ? "meta_coded" : "meta_uncoded";
  if (platform === "Google") {
    return campaignCode ? "google_coded" : "google_click_id";
  }
  if (platform === "Orgânico/Conteúdo") return "site_page";
  return "whatsapp_uncoded";
}

export function normalizeResolvedJourneyAttribution(journey) {
  if (!journey || journey.version !== 1 || !journey.first_touch) return null;
  const first = journey.first_touch || {};
  const pageTouch = journey.last_touch || first;
  const current = (!pageTouch.channel || pageTouch.channel === "unknown") &&
    journey.last_non_direct_touch?.channel ? journey.last_non_direct_touch : pageTouch;
  const platform = platformFromJourneyChannel(first.channel);
  const referenceCategory = referenceCategoryFromJourney(journey, platform);
  const confidence = String(journey.confidence || "unknown");
  const fallbackReason = String(
    journey.fallback_reason || attributionFallbackReason(referenceCategory),
  );

  return {
    resolved: true,
    initialOrigin: String(first.origin || "Desconhecida"),
    initialChannel: String(first.channel || "unknown"),
    currentOrigin: String(current.origin || "Desconhecida"),
    currentChannel: String(current.channel || "unknown"),
    conversionPath: String(journey.conversion_path || "unknown"),
    // Backward-compatible aliases always describe the first touch. Never mix
    // a later paid touch into columns labelled as initial.
    campaignCode: String(first.campaign_code || ""),
    adgroupCode: String(first.adgroup_code || ""),
    creativeCode: String(first.creative_code || ""),
    metaCampaignId: String(first.meta_campaign_id || ""),
    metaAdsetId: String(first.meta_adset_id || ""),
    metaAdId: String(first.meta_ad_id || ""),
    initialCampaignCode: String(first.campaign_code || ""),
    initialAdgroupCode: String(first.adgroup_code || ""),
    initialCreativeCode: String(first.creative_code || ""),
    initialMetaCampaignId: String(first.meta_campaign_id || ""),
    initialMetaAdsetId: String(first.meta_adset_id || ""),
    initialMetaAdId: String(first.meta_ad_id || ""),
    currentCampaignCode: String(current.campaign_code || ""),
    currentAdgroupCode: String(current.adgroup_code || ""),
    currentCreativeCode: String(current.creative_code || ""),
    currentMetaCampaignId: String(current.meta_campaign_id || ""),
    currentMetaAdsetId: String(current.meta_adset_id || ""),
    currentMetaAdId: String(current.meta_ad_id || ""),
    landingPage: String(first.page_path || ""),
    ctaPage: String(journey.cta?.page_path || ""),
    ctaLocation: String(journey.cta?.location || ""),
    firstTouchAt: String(first.occurred_at || ""),
    lastTouchAt: String(pageTouch.occurred_at || ""),
    confidence,
    fallbackReason,
    platform,
    referenceCategory,
    clickIds: { ...(journey.click_ids || {}) },
  };
}

function canonicalReferenceFromJourney(attribution) {
  if (!attribution || !attribution.initialCampaignCode) return "";
  const landingSlug = String(attribution.landingPage || "")
    .split("/")
    .filter(Boolean)
    .pop() || "";
  return [
    attribution.initialCampaignCode,
    attribution.initialCreativeCode,
    landingSlug,
  ].filter(Boolean).join("-");
}

export async function resolveInboundAttributionJourney(
  text,
  {
    resolveImpl = resolveAttributionJourney,
    claimantId = "",
  } = {},
) {
  const token = extractAttributionJourneyToken(text);
  if (!token) return { status: "absent", journey: null };
  if (!claimantId) return { status: "unavailable", journey: null };
  try {
    const journey = await resolveImpl(token, { claimantId });
    return journey
      ? { status: "resolved", journey }
      : { status: "not_found", journey: null };
  } catch {
    return { status: "unavailable", journey: null };
  }
}

export { stripAttributionTransportToken };

export function classifyAttribution(payload, message, text, resolvedJourney) {
  const referralIsMeta =
    String(
      message.referral?.source_type ||
      message.referral?.sourceType ||
      "",
    ).trim().toLowerCase() ===
    "ad";
  const referralReference = referralIsMeta
    ? matchMetaAdReference(message)
    : null;
  const explicitReference = extractExplicitReference(text);
  const metaCode = matchMetaCode(text);
  const googleCode = matchGoogleCode(text);
  const legacyGoogleCode = matchLegacyGoogleCode(text);
  const siteCta = matchSiteCta(text);
  const journeyAttribution = normalizeResolvedJourneyAttribution(
    resolvedJourney,
  );
  // A cached page can send identifiers from two different campaigns.
  // Do not select a winner by key order when the envelope cannot bind them.
  const evidence = new Set([...Object.values(extractClickIds(text)),
    ...Object.values(journeyAttribution?.clickIds || {})].filter(Boolean));
  const conflictingClicks = journeyAttribution && (evidence.size > 1 ||
    (evidence.size && resolvedJourney?.click_binding !== "snapshot_v2" &&
     (journeyAttribution.initialCampaignCode !== journeyAttribution.currentCampaignCode ||
      journeyAttribution.initialCreativeCode !== journeyAttribution.currentCreativeCode)));
  const clickIds = conflictingClicks ? {} : {
    ...extractClickIds(text),
    ...(journeyAttribution?.clickIds || {}),
  };
  if (conflictingClicks) {
    journeyAttribution.clickIds = {};
    journeyAttribution.confidence = "partial";
    journeyAttribution.fallbackReason = "conflicting_click_ids";
  }

  const parsedReference =
    explicitReference ||
    (metaCode && { value: metaCode, family: "meta" }) ||
    (googleCode && { value: googleCode, family: "google" }) ||
    (legacyGoogleCode && {
      value: legacyGoogleCode,
      family: "google_legacy",
    }) ||
    (siteCta && { value: siteCta, family: "site_cta" });
  const parsedMetaReferenceIsIncomplete =
    parsedReference?.family === "meta" &&
    !/-C\d{2}H\d{2}\b/i.test(parsedReference.value);
  const reference =
    referralReference &&
    (!parsedReference || parsedMetaReferenceIsIncomplete)
      ? referralReference
      : parsedReference;

  let referenceValue;

  if (reference) {
    referenceValue = reference.value;
  } else if (referralIsMeta) {
    referenceValue = "META-DIRETO-SEM-CODIGO";
  } else if (hasSafeSiteEvidence(payload, message)) {
    referenceValue = "SITE-ORGANICO-SEM-CODIGO";
  } else {
    referenceValue = "WHATSAPP-DIRETO-SEM-CODIGO";
  }

  const hasMetaCode = reference?.family === "meta" || Boolean(metaCode);
  const hasGoogleCode =
    reference?.family === "google" ||
    reference?.family === "google_legacy" ||
    Boolean(googleCode) ||
    Boolean(legacyGoogleCode);
  const hasGoogleClickId = Object.keys(clickIds).length > 0;
  const hasSiteCtaCode =
    reference?.family === "site_cta" || Boolean(siteCta);
  const hasSitePageReference = reference?.family === "site_page";

  let platform;

  if (referralIsMeta || hasMetaCode) {
    platform = "Meta";
  } else if (hasGoogleCode || hasGoogleClickId) {
    platform = "Google";
  } else if (
    hasSiteCtaCode ||
    hasSitePageReference ||
    referenceValue === "SITE-ORGANICO-SEM-CODIGO"
  ) {
    platform = "Orgânico/Conteúdo";
  } else {
    platform = "WhatsApp direto";
  }

  let referenceCategory;

  if (platform === "Meta") {
    referenceCategory =
      reference?.family === "meta_mapped"
        ? "meta_coded"
        : reference?.family === "meta_ad_id"
          ? "meta_ad_id"
          : hasMetaCode
            ? "meta_coded"
            : "meta_uncoded";
  } else if (hasGoogleCode) {
    referenceCategory = "google_coded";
  } else if (hasGoogleClickId) {
    referenceCategory = "google_click_id";
  } else if (hasSitePageReference) {
    referenceCategory = "site_page";
  } else if (hasSiteCtaCode) {
    referenceCategory = "site_cta";
  } else if (referenceValue === "SITE-ORGANICO-SEM-CODIGO") {
    referenceCategory = "site_uncoded";
  } else {
    referenceCategory = "whatsapp_uncoded";
  }

  const legacyResult = {
    reference: referenceValue,
    platform,
    referenceCategory,
    fallbackReason: attributionFallbackReason(referenceCategory),
    clickIds,
  };

  if (!journeyAttribution) return legacyResult;
  return {
    ...legacyResult,
    reference: canonicalReferenceFromJourney(journeyAttribution) ||
      legacyResult.reference,
    platform: journeyAttribution.platform,
    referenceCategory: journeyAttribution.referenceCategory,
    fallbackReason: journeyAttribution.fallbackReason,
    clickIds,
    journey: journeyAttribution,
  };
}

function isDuplicateConfirmation(data) {
  if (!data || typeof data !== "object") return false;

  if (data.duplicate === true || data.idempotent === true) return true;

  const indicators = [data.status, data.code, data.result]
    .filter((value) => typeof value === "string")
    .map((value) => value.trim().toLowerCase());

  return indicators.some((value) =>
    [
      "duplicate",
      "duplicated",
      "already_processed",
      "already-processed",
      "idempotent",
    ].includes(value),
  );
}

const SAFE_DOWNSTREAM_ERROR_CODES = new Set([
  "unauthorized",
  "unsupported_action",
  "pending_appointment_receipt_conflict",
  "busy_retry",
  "internal_error",
  "internal_error_parse_body",
  "internal_error_normalize_takeover",
  "internal_error_normalize_lead",
  "internal_error_acquire_lock",
  "internal_error_open_spreadsheet",
  "internal_error_find_sheet",
  "internal_error_assert_headers",
  "internal_error_event_sheet",
  "internal_error_takeover_sheet",
  "internal_error_record_takeover",
  "internal_error_human_takeover_check",
  "internal_error_duplicate_check",
  "internal_error_phone_lookup",
  "internal_error_enrich_existing",
  "internal_error_find_row",
  "internal_error_prepare_row",
  "internal_error_write_row",
  "internal_error_write_formats",
  "internal_error_write_contact",
  "internal_error_write_status",
  "internal_error_write_primary_consent",
  "internal_error_write_click_id",
  "internal_error_write_identity",
  "internal_error_write_secondary_consent",
  "internal_error_write_origin",
  "internal_error_write_destination",
  "internal_error_flush",
  "internal_error_unknown",
]);

function deliveryResult(ok, httpStatus, errorCode, details = {}) {
  return { ok, httpStatus, errorCode, ...details };
}

function safeDownstreamErrorCode(data) {
  const candidates = [data?.error, data?.errorCode, data?.code];

  for (const candidate of candidates) {
    if (typeof candidate !== "string") continue;

    const normalized = candidate.trim().toLowerCase();
    if (SAFE_DOWNSTREAM_ERROR_CODES.has(normalized)) return normalized;
  }

  return null;
}

export function sheetsActionTimeoutMs(action, configuredValue) {
  const normalizedAction = String(action || "");
  const longRunningAction = [
    "append_lead",
    "reserve_appointment_slot",
    "upsert_appointment",
  ].includes(normalizedAction);
  if (!longRunningAction) return 8_000;
  const configured = Number.parseInt(String(configuredValue || ""), 10);
  if (!Number.isFinite(configured)) return 20_000;
  return Math.min(Math.max(configured, 8_000), 25_000);
}

const RETRYABLE_LEAD_DELIVERY_ERRORS = new Set([
  "busy_retry",
  "empty_response",
  "html_response",
  "invalid_json_response",
  "request_failed",
  "timeout",
]);

export function shouldRetryLeadDelivery(result) {
  return Boolean(
    result?.ok !== true &&
      RETRYABLE_LEAD_DELIVERY_ERRORS.has(
        String(result?.errorCode || ""),
      ),
  );
}

export function leadDeliveryRetryDelayMs(value) {
  const parsed = Number.parseInt(String(value ?? ""), 10);
  if (!Number.isFinite(parsed)) return 1_000;
  return Math.min(Math.max(parsed, 0), 5_000);
}

export function leadDeliveryRetryTimeoutMs(value) {
  const parsed = Number.parseInt(String(value ?? ""), 10);
  if (!Number.isFinite(parsed)) return 8_000;
  return Math.min(Math.max(parsed, 4_000), 10_000);
}

async function deliverSheetsAction(action, payload, options = {}) {
  const url = process.env.GOOGLE_SHEETS_WEBHOOK_URL;
  const secret = process.env.GOOGLE_SHEETS_WEBHOOK_SECRET;

  if (!url || !secret) {
    return deliveryResult(false, null, "configuration_missing");
  }

  const configuredTimeoutMs = Number(options.timeoutMs);
  const timeoutMs =
    Number.isFinite(configuredTimeoutMs) && configuredTimeoutMs > 0
      ? configuredTimeoutMs
      : sheetsActionTimeoutMs(
          action,
          ["reserve_appointment_slot", "upsert_appointment"].includes(
            String(action || ""),
          )
            ? process.env.GOOGLE_SHEETS_APPOINTMENT_TIMEOUT_MS
            : process.env.GOOGLE_SHEETS_APPEND_TIMEOUT_MS,
        );
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    timeoutMs,
  );

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json; charset=utf-8",
      },
      body: JSON.stringify({
        secret,
        action,
        ...payload,
      }),
      redirect: "follow",
      signal: controller.signal,
    });

    const httpStatus = response.status;
    const contentType = response.headers.get("content-type") || "";
    const responseText = await response.text();

    if (responseText.length > 100_000) {
      return deliveryResult(false, httpStatus, "response_too_large");
    }

    if (!responseText.trim()) {
      return deliveryResult(false, httpStatus, "empty_response");
    }

    let responseData;

    try {
      responseData = JSON.parse(responseText);
    } catch {
      const errorCode = contentType.toLowerCase().includes("text/html")
        ? "html_response"
        : "invalid_json_response";

      return deliveryResult(false, httpStatus, errorCode);
    }

    if (
      (response.ok && responseData?.ok === true) ||
      (httpStatus < 500 && isDuplicateConfirmation(responseData))
    ) {
      return deliveryResult(true, httpStatus, "none", {
        responseData,
      });
    }

    if (responseData?.ok === false) {
      const errorCode = safeDownstreamErrorCode(responseData);

      return deliveryResult(
        false,
        httpStatus,
        errorCode || "unconfirmed_response",
      );
    }

    return deliveryResult(false, httpStatus, "unconfirmed_response");
  } catch (error) {
    if (error?.name === "AbortError") {
      return deliveryResult(false, null, "timeout");
    }

    return deliveryResult(false, null, "request_failed");
  } finally {
    clearTimeout(timeout);
  }
}

function leadDeliveryResult(result, details = {}) {
  if (!result.ok) return { ...result, ...details };
  const responseData = result.responseData;

  return deliveryResult(true, result.httpStatus, "none", {
    duplicate:
      responseData?.duplicate === true ||
      isDuplicateConfirmation(responseData),
    duplicateReason: normalizeDuplicateReason(responseData),
    inserted: responseData?.inserted === true,
    updated: responseData?.updated === true,
    contentRecovered: responseData?.contentRecovered === true,
    messageEventId: String(responseData?.messageEventId || ""),
    routed: responseData?.routed !== false,
    opportunityId: String(responseData?.opportunityId || ""),
    professional: String(responseData?.professional || ""),
    routeStatus: String(responseData?.routeStatus || ""),
    humanTakeoverToday: responseData?.humanTakeoverToday === true,
    pendingCommitments: Array.isArray(responseData?.pendingCommitments)
      ? responseData.pendingCommitments.slice(0, 10)
      : [],
    firstContactEvidence: responseData?.humanTakeoverToday === false && Array.isArray(responseData?.pendingCommitments) &&
      responseData.pendingCommitments.length === 0 && (responseData?.patientRelationship?.found === false || responseData?.patientRelationship?.state === "new_lead"),
    patientRelationship:
      responseData?.patientRelationship || null,
    ...details,
  });
}

export async function deliverLead(
  lead,
  {
    deliverSheetsActionImpl = deliverSheetsAction,
    backgroundExecution = false,
    waitImpl = (milliseconds) =>
      new Promise((resolve) => setTimeout(resolve, milliseconds)),
  } = {},
) {
  const firstResult = await deliverSheetsActionImpl(
    "append_lead",
    { lead },
    backgroundExecution ? { timeoutMs: 45_000 } : undefined,
  );
  if (!shouldRetryLeadDelivery(firstResult)) {
    return leadDeliveryResult(firstResult, {
      deliveryAttempts: 1,
      recoveredAfterTransientFailure: false,
      initialDeliveryError: firstResult.ok
        ? "none"
        : firstResult.errorCode,
    });
  }

  const retryDelayMs = leadDeliveryRetryDelayMs(
    process.env.GOOGLE_SHEETS_APPEND_RETRY_DELAY_MS,
  );
  if (retryDelayMs > 0) await waitImpl(retryDelayMs);

  // The exact event and message IDs are replayed so Apps Script can return the
  // canonical route of a write that completed after the first request timed out.
  const retryResult = await deliverSheetsActionImpl(
    "append_lead",
    { lead },
    {
      timeoutMs: backgroundExecution ? 30_000 : leadDeliveryRetryTimeoutMs(
        process.env.GOOGLE_SHEETS_APPEND_RETRY_TIMEOUT_MS,
      ),
    },
  );
  return leadDeliveryResult(retryResult, {
    deliveryAttempts: 2,
    recoveredAfterTransientFailure: retryResult.ok === true,
    initialDeliveryError: firstResult.errorCode,
  });
}

async function recordHumanTakeover(takeover, background = false) {
  const result = await deliverSheetsAction(
    "mark_human_takeover",
    { takeover },
    background ? { timeoutMs: 45_000 } : undefined,
  );

  if (!result.ok) return result;
  if (background && result.responseData?.marked !== true) {
    return deliveryResult(false, result.httpStatus, "unconfirmed_response");
  }

  return deliveryResult(true, result.httpStatus, "none", {
    marked: result.responseData?.marked === true,
    created: result.responseData?.created === true,
  });
}

async function recordPatientCommitment(commitment) {
  if (!commitment) {
    return deliveryResult(true, null, "none", {
      skipped: true,
    });
  }

  return deliverSheetsAction(
    "record_patient_commitment",
    { commitment },
  );
}

async function getBotKnowledgeContext(knowledge) {
  const result = await deliverSheetsAction(
    "get_bot_knowledge_context",
    { knowledge },
  );
  return result.ok
    ? {
        candidates: result.responseData?.candidates || [],
        pendingQuestion: result.responseData?.pendingQuestion || null,
        learningCandidates: result.responseData?.learningCandidates || [],
        humanLearningProtocol: result.responseData?.humanLearningProtocol || "",
      }
    : { candidates: [], pendingQuestion: null };
}

async function recordBotUnknownQuestion(learning) {
  return deliverSheetsAction(
    "record_bot_unknown_question",
    { learning },
  );
}

export async function recordHumanLearningAnswer(answer, dependencies = {}) {
  const getContext = dependencies.getBotKnowledgeContextImpl || getBotKnowledgeContext;
  const deliver = dependencies.deliverSheetsActionImpl || deliverSheetsAction;
  const propose = dependencies.proposeKnowledgeCandidateImpl || proposeKnowledgeCandidate;
  const context = await getContext({ phone: answer.phone, eventId: answer.eventId,
    relatedMessageId: answer.relatedMessageId || "", sourceQuestionId: answer.sourceQuestionId || "",
    opportunityId: answer.opportunityId || "", professional: answer.professional || "",
    question: "", forLearning: true });
  if (context?.humanLearningProtocol !== HUMAN_LEARNING_PROTOCOL) {
    return deliveryResult(false, null, "none", { errorCode: "human_learning_protocol_unavailable",
      responseData: { captured: false, correction: false } });
  }
  const pendingQuestion = normalizeKnowledgeContext(context).pendingQuestion;
  let proposal = null;
  try {
    proposal = pendingQuestion ? await propose({ answer: answer.answer, pendingQuestion, existingCandidates: context.learningCandidates || [] }) : null;
  } catch { /* A failed inference cannot resolve a pending question. */ }
  const { answer: humanAnswer, ...identity } = answer;
  return deliver(
    "record_human_learning_answer",
    { learning: { ...identity, humanAnswer, humanLearningProtocol: HUMAN_LEARNING_PROTOCOL,
      ...(pendingQuestion ? { sourceQuestionId: pendingQuestion.id,
      questionRevision: pendingQuestion.questionRevision, conversationRevision: pendingQuestion.conversationRevision,
      opportunityId: pendingQuestion.opportunityId,
      professional: pendingQuestion.professional } : {}), ...(proposal ? { proposal } : {}) } },
  );
}

async function recordBotKnowledgeUsage(usage) {
  return deliverSheetsAction(
    "record_bot_knowledge_usage",
    { usage },
  );
}

async function recordOperationalEvent(event) {
  return deliverSheetsAction(
    "record_operational_event",
    { event },
  );
}

function operationalRelationshipState(relationship) {
  const state = typeof relationship === "object" && relationship
    ? relationship.state || relationship.relationshipState
    : relationship;
  return String(state || "unknown").trim().toLowerCase();
}

function operationalJourneyPhase(relationship) {
  const state = operationalRelationshipState(relationship);
  if (state === "new_lead") return "initial_contact";
  if (state === "engaged_lead") return "qualification";
  if (state === "appointment_scheduled") return "appointment";
  if (state === "consultation_completed") return "consultation";
  if (state === "surgical_planning") return "procedure";
  if (state === "active_postop") return "post_procedure";
  if (["known_patient", "former_patient"].includes(state)) {
    return "relationship";
  }
  return "unknown";
}

function operationalReviewOwner(professional) {
  const value = String(professional || "").toLowerCase();
  if (value.includes("amanda")) return "amanda_team";
  if (value.includes("daniel")) return "daniel_team";
  if (value && value !== "unknown") return "external_admin";
  return "clinic_team";
}

function operationalLatencyMs(receivedAt) {
  const started = new Date(receivedAt || "").getTime();
  if (!Number.isFinite(started)) return "";
  return Math.max(0, Date.now() - started);
}

function operationalDecisionMetadata({
  decision,
  plan,
  relationship,
  gateResult,
  gateReason,
  model,
  reviewSuggestionStatus,
  receivedAt,
} = {}) {
  const source = decision || plan || {};
  const route = String(source.route || plan?.route || "");
  const professional = source.professional || plan?.professional || "";
  const isReview = route === "human_review" || gateResult === "review";
  const hasSuggestion = Boolean(String(source.suggestedReply || "").trim());
  return {
    relationship: operationalRelationshipState(relationship),
    journeyPhase: operationalJourneyPhase(relationship),
    route,
    decisionReason:
      source.reviewReason || source.reason || plan?.reason || "",
    replyCode: source.replyCode || plan?.replyCode || "",
    risk: source.urgent === true
      ? "high"
      : isReview
        ? "medium"
        : "low",
    gateResult: gateResult || (isReview ? "review" : "passed"),
    gateReason: gateReason || "",
    policyVersion: BRUNA_RUNTIME_VERSION.policyVersion,
    promptVersion: BRUNA_RUNTIME_VERSION.promptVersion,
    knowledgeSnapshot: BRUNA_RUNTIME_VERSION.knowledgeSnapshot,
    model: model || "unversioned",
    latencyMs: operationalLatencyMs(receivedAt),
    reviewOwner: isReview
      ? operationalReviewOwner(professional)
      : "none",
    suggestionStatus: isReview
      ? reviewSuggestionStatus || (hasSuggestion
        ? "ready_for_human_review"
        : "none_safe")
      : "not_applicable",
  };
}

export async function recordAutomaticReplyOperationally({
  result,
  eventId,
  parentEventId,
  opportunityId,
  phone,
  professional,
  decisionTrace = {},
}, record = recordOperationalEvent) {
  const gateBlocked = result?.status === "blocked" && result.gateResult === "blocked";
  const sent = result?.status === "completed" ||
    (result?.status === "duplicate" && result.errorCode === "already_sent");
  if (!sent && !gateBlocked) return;
  try {
    const receipt = await record({
      eventId,
      parentEventId,
      opportunityId,
      phone: gateBlocked ? undefined : phone,
      professional,
      type: gateBlocked ? "outbound_reply_blocked" : "automatic_reply_sent",
      source: "bruna",
      at: new Date().toISOString(),
      outcome: result.status,
      policyVersion: BRUNA_RUNTIME_VERSION.policyVersion,
      ...(gateBlocked ? {
        journeyPhase: decisionTrace.journeyPhase,
        replyCode: decisionTrace.replyCode,
        route: decisionTrace.route,
        latencyMs: Number.isFinite(decisionTrace.latencyMs) ? decisionTrace.latencyMs : undefined,
      } : decisionTrace),
      gateResult: gateBlocked ? "blocked" : "passed",
      gateReason: gateBlocked ? result.errorCode : result.status,
    });
    if (!receipt?.ok) throw new Error("operational_event_unconfirmed");
  } catch (error) {
    writeOperationalLog({
      source: "operational_event_write_failed",
      category: "operational_event",
      reason: "request_failed",
      sourceId: eventId,
      fields: { errorCode: "request_failed" },
    }, "error");
  }
}

async function reconcileHumanCommitments(phone, at, eventId, text, messageType) {
  return deliverSheetsAction(
    "record_patient_commitment",
    {
      commitment: { phone, at, eventId, text, messageType, source: "human_echo" },
    },
  );
}

async function getAvailableAppointmentSlots(professional) {
  const result = await deliverSheetsAction("get_available_slots", {
    professional,
    limit: 50,
  });

  if (!result.ok || !Array.isArray(result.responseData?.slots)) {
    return {
      ok: false,
      httpStatus: result.httpStatus,
      errorCode: result.ok ? "missing_available_slots" : result.errorCode,
      slots: [],
    };
  }

  return {
    ok: true,
    httpStatus: result.httpStatus,
    errorCode: "none",
    slots: result.responseData.slots.slice(0, 50),
  };
}

function isExactMessageDuplicate(delivery) {
  return (
    delivery?.duplicate === true &&
    ["event_id", "message_id"].includes(delivery.duplicateReason)
  );
}

export function isSemanticTextAssessmentEligible({
  delivery,
  automationMode,
  messageType,
  text,
  exactDuplicate = false,
}) {
  return Boolean(
    delivery?.ok === true &&
      ["active", "shadow"].includes(String(automationMode || "")) &&
      String(messageType || "").toLowerCase() === "text" &&
      String(text || "").trim() &&
      exactDuplicate !== true,
  );
}

export function isAutomatedAppointmentMutationEnabled(automationMode) {
  return String(automationMode || "").trim().toLowerCase() === "active";
}

export function semanticDecisionCanRecoverPendingRoute(result) {
  const decision = result?.decision;
  return Boolean(
    result?.status === "completed" &&
      decision?.confidence === "high" &&
      decision?.conversationState?.contextConfidence !== "low" &&
      ["amanda", "daniel"].includes(decision?.professional) &&
      decision?.route !== "ignore",
  );
}

export function isSafeUnroutedSemanticClarification(result) {
  const decision = result?.decision;
  return Boolean(
    result?.status === "completed" &&
      decision?.route === "standard_reply" &&
      decision?.automaticAllowed === true &&
      decision?.urgent !== true &&
      decision?.replyCode === CONTEXT_CLARIFICATION_CODE &&
      String(decision?.reviewReason || "").startsWith(
        "context_clarification:",
      ) &&
      String(decision?.suggestedReply || "").trim(),
  );
}

function logOpenAIResult(eventId, result, executionMode = "shadow") {
  if (result.status === "completed") {
    writeOperationalLog({
      source: `openai_${executionMode}_completed`,
      category: "openai_decision",
      reason: "completed",
      sourceId: eventId,
      fields: {
        model: result.model,
        route: result.decision.route,
        confidence: result.decision.confidence,
        automaticAllowed: result.decision.automaticAllowed,
        suggestedReplyLength: String(
          result.decision.suggestedReply || "",
        ).length,
        policyVersion: BRUNA_RUNTIME_VERSION.policyVersion,
        promptVersion: BRUNA_RUNTIME_VERSION.promptVersion,
        knowledgeSnapshot:
          BRUNA_RUNTIME_VERSION.knowledgeSnapshot,
        conversionExperience:
          isBrunaConversionExperienceEnabled(process.env)
            ? BRUNA_CONVERSION_EXPERIENCE_VERSION
            : "off",
        schemaVersion: "bruna-decision-v2",
        recordKind: "decision",
      },
    });
    return;
  }

  writeOperationalLog({
    source: `openai_${executionMode}_failed`,
    category: "openai_decision",
    reason: "failed",
    sourceId: eventId,
    fields: {
      recordKind: "decision",
      httpStatus: result.httpStatus ?? null,
      errorCode: result.errorCode || "unknown_failure",
    },
  });
}

function shouldSendReviewAlertForPlan(plan) {
  return (
    plan?.route === "human_review" ||
    plan?.route === "daniel_greeting_and_alert" ||
    plan?.route === "reactivation_notice"
  );
}

function shouldSendReviewAlertForDecision(decision) {
  if (shouldDigestLearningDecision(decision)) return false;
  return (
    decision?.urgent === true ||
    decision?.route === "human_review" ||
    decision?.route === "daniel_greeting_and_alert"
  );
}

function logReviewAlertResult(eventId, phone, alertResult) {
  const completed = alertResult.status === "completed";
  writeOperationalLog({
    source: completed
      ? "ycloud_review_alert_completed"
      : "ycloud_review_alert_failed",
    category: "review_alert_delivery",
    reason: completed ? "completed" : "failed",
    sourceId: eventId,
    fields: {
      httpStatus: alertResult.httpStatus ?? null,
      errorCode: alertResult.errorCode || "none",
    },
  });
}

function logPatientReplyResult(eventId, phone, replyResult) {
  const completed = replyResult.status === "completed";
  writeOperationalLog({
    source: completed
      ? "ycloud_patient_reply_completed"
      : "ycloud_patient_reply_failed",
    category: "reply_delivery",
    reason: completed ? "completed" : "failed",
    sourceId: eventId,
    fields: {
      httpStatus: replyResult.httpStatus ?? null,
      errorCode: replyResult.errorCode || "none",
    },
  });
}

function prepareReviewAlertInput(input, { decision, plan, preference, pendingDetails, partialAnswer } = {}) {
  const planReason = decision?.route ? String(decision.reviewReason || '') : [plan?.reason, plan?.requestReason]
    .filter(Boolean)
    .join(" ");
  const reviewReason =
    decision?.reviewReason ||
    plan?.reason ||
    plan?.requestReason ||
    "human_review_required";
  const professional =
    (plan?.reason === "surgical_cardiology_package" && !decision?.urgent ? "amanda" : decision?.professional) ||
    plan?.professional ||
    input.professional ||
    "";
  const wrap = ({
    messageText,
    suggestedReply = "",
    suggestionAvailable = false,
    draftToComplete, alternateReply,
    actionRequired,
  }) => {
    const urgent = input.urgent === true || decision?.urgent === true || plan?.reason === "possible_urgent_symptoms";
    const envelope = buildHumanReviewEnvelope({
        reason: reviewReason,
        actionRequired,
        professional,
        relationship: input.relationship,
        contextSummary: messageText,
        suggestedReply,
        suggestionAvailable, draftToComplete, alternateReply,
        urgent,
    });
    return {...input, urgent, messageText:formatHumanReviewEnvelope(envelope),
      // An incomplete template is context for the team, never a send-ready reply.
      reviewSuggestionStatus:envelope.suggestionStatus === "needs_verified_details" ? "ready_in_context" : envelope.suggestionStatus};
  };
  const context = () => buildRelationshipAlertMessage({
    messageText:input.messageText, patientName:input.patientName, relationship:input.relationship,
  });
  if (input.urgent || decision?.urgent === true || plan?.reason === "possible_urgent_symptoms") {
    return wrap({actionRequired:"Priorizar imediatamente a revisão pela equipe assistencial. Não iniciar atendimento comercial.", messageText:context()});
  }
  if (plan?.reason === "contact_refused") {
    return wrap({actionRequired:"Não entrar em contato. Conferir o bloqueio de novas mensagens e retomadas.", messageText:context()});
  }
  if (plan?.reason === "surgical_price_review" && plan.priceScopeChanged) {
    return wrap({
      actionRequired:"Revisar o pedido completo. O preço do anúncio pode não se aplicar. Responder ao que a pessoa descreveu sem pedir que escolha uma cirurgia.",
      messageText:context(),
    });
  }
  if (partialAnswer) {
    return wrap({
      actionRequired: "Confirmar somente: " + partialAnswer.pendingQuestion,
      messageText: context() + "\nInformação aprovada disponível para envio após este alerta: " + partialAnswer.answer,
      suggestedReply: decision?.suggestedReply || "",
    });
  }
  if (input.newContact && decision?.route === "human_review" && decision.confidence === "high" &&
      decision.professional === "amanda" && plan?.professional === "amanda" &&
      plan.reason === "consultation_question_bundle" && plan.bundledPricePlan?.automaticAllowed &&
      decision.procedure === plan.bundledPricePlan.procedure && !input.relationship?.hasPendingHumanTask &&
      !decision.suggestedReply && !/risk|minor|urg|clinical|contradict|conflict|mismatch/i.test(reviewReason)) {
    const bundle = buildConsultationQuestionBundle({plan,text:input.messageText});
    if (bundle?.priceAllowed && !bundle.pendingDetails.length &&
        bundle.pricePlan?.procedure === decision.procedure && bundle.topics.includes("price_consultation") &&
        bundle.topics.includes("price_surgery")) {
      return wrap({messageText:context(), actionRequired:"Revisar a solicitação e conferir separadamente o valor da consulta e a faixa da cirurgia isolada antes de responder.",
        suggestedReply:bundle.body});
    }
  }
  const handoff = newPatientReview({
    reason:plan?.reason, professional:plan?.professional || professional, text:input.messageText,
    newContact:input.newContact, relationship:input.relationship, preference, pendingDetails,
  });
  if (handoff || pendingDetails?.length) return wrap({
    actionRequired: "Conferir o envio anterior e responder somente ao que falta. " + (pendingDetails || []).join(", "),
    ...handoff, messageText:context(),
  });
  if (plan?.reason === "surgical_cardiology_package") {
    return wrap({
      messageText: [
        "Preparo cirúrgico da Dra. Amanda. Conferir também os pedidos de valores ou horários na mensagem original.",
        input.messageText,
        "Após conferir o caso, explicar que, quando indicada, a consulta cardiológica pré-operatória com o Dr. Daniel Added na LIV está incluída no valor da cirurgia, sem custo adicional. A consulta inicial com a Dra. Amanda é cobrada à parte. Conferir exames no orçamento.",
      ].join("\n"),
    });
  }
  if (/\bintense_appearance_distress\b/.test(planReason)) {
    return wrap({
      messageText: [
        buildRelationshipAlertMessage({
          messageText: input.messageText,
          patientName: input.patientName,
          relationship: input.relationship,
        }),
        "Sugestão para copiar após conferir:",
        buildAppearanceDistressReviewReply({
          patientName: input.patientName,
        }),
      ].filter(Boolean).join("\n"),
      suggestionAvailable: true,
    });
  }

  if (/\bpending_hospital_quote_followup\b/.test(planReason)) {
    return wrap({
      messageText: prependRelationshipAlertContext({
        relationship: input.relationship,
        messageText: buildPendingHospitalQuoteAlert({
          patientName: input.patientName,
          patientMessage: input.messageText,
        }),
      }),
      suggestionAvailable: true,
    });
  }

  const priceReview =
    isSurgicalPriceReview(decision, decision?.route ? undefined : plan) ||
    (
      !decision?.route &&
      plan?.route === "human_review" &&
      /(?:price|preco|valor|orcamento)/i.test(planReason)
    );

  if (priceReview) {
    return wrap({
      messageText: prependRelationshipAlertContext({
        relationship: input.relationship,
        messageText: buildPriceReviewAlert({
          patientName: input.patientName,
          patientMessage: input.messageText,
          procedure:
            decision?.procedure ||
            plan?.procedure ||
            null,
          recentConversation: input.recentConversation,
          referenceCategory: input.referenceCategory,
          sourceReference: input.reference,
        }),
      }),
      suggestionAvailable: true,
    });
  }

  const suggestedReply = String(
    decision?.suggestedReply || "",
  ).trim();

  if (!suggestedReply) {
    return wrap({
      actionRequired: amandaReviewGuidance({
        professional, reason: reviewReason, relationship: input.relationship,
        urgent: input.urgent || decision?.urgent, text: input.messageText,
      }) || undefined,
      messageText: buildRelationshipAlertMessage({
        messageText: input.messageText,
        patientName: input.patientName,
        relationship: input.relationship,
      }),
    });
  }

  return wrap({
    messageText: prependRelationshipAlertContext({
      messageText: input.messageText,
      relationship: input.relationship,
    }),
    suggestedReply,
  });
}

async function completeReviewAlert(input) {
  try {
    const alertResult = await sendYCloudReviewAlert(input, {sendEmailCopy: input.sendEmailCopy !== false, emailAlreadyDelivered: input.sendEmailCopy === false});
    logReviewAlertResult(
      input.eventId,
      input.patientPhone,
      alertResult,
    );
    return alertResult;
  } catch {
    logReviewAlertResult(input.eventId, input.patientPhone, {
      status: "failed",
      httpStatus: null,
      errorCode: "request_failed",
    });
    return {status:'failed', errorCode:'request_failed'};
  }
}

async function completeExtremeNightEmail(input) {
  try {
    const result = await sendReviewAlertEmailCopy(input);
    writeOperationalLog({
      source: "extreme_night_email_copy",
      category: "review_alert_delivery",
      reason: result.status || "unknown",
      sourceId: input.eventId,
      fields: {
        status: result.status,
        httpStatus: result.httpStatus || null,
        errorCode: result.errorCode || null,
        duplicate: result.duplicate === true,
      },
    });
    return result;
  } catch {
    writeOperationalLog({
      source: "extreme_night_email_copy",
      category: "review_alert_delivery",
      reason: "failed",
      sourceId: input.eventId,
      fields: { errorCode: "request_failed" },
    });
    return { status: "failed", errorCode: "request_failed" };
  }
}

function isAppointmentReviewCandidate(
  plan,
  text,
  recentConversation = [],
) {
  if (plan?.marketingPrefill === true) return false;
  // The mixed reply hands the time request to the team with a receipt.
  // Do not also start a separate preference question or calendar review.
  if (plan?.reason === "consultation_question_bundle" && plan.questionTopics?.includes("scheduling")) return false;

  return Boolean(
    plan?.professional === "amanda" &&
      (
        isSchedulingRequest(text) ||
        isAppointmentOfferAcceptance(text, recentConversation) ||
        isAppointmentPreferenceReply(text, recentConversation)
      ),
  );
}

async function completeAppointmentReview(input) {
  const availability = await getAvailableAppointmentSlots(
    input.professional,
  );
  const suggestion = buildAppointmentSuggestion({
    patientName: input.patientName,
    professional: input.professional,
    procedure: input.procedure,
    slots: availability.slots,
    availabilityOk: availability.ok,
    preferenceText: input.preferenceText || input.messageText,
    recentConversation: input.recentConversation,
  });

  writeOperationalLog({
    source: "appointment_review_prepared",
    category: "appointment_review",
    reason: "prepared",
    sourceId: input.eventId,
    fields: {
      availabilityRead: availability.ok ? "success" : "failure",
      availableSlots: availability.slots.length,
      preferenceCaptured: Boolean(
        input.preferenceText || input.messageText,
      ),
      downstreamStatus: availability.httpStatus,
      downstreamError: availability.errorCode,
    },
  });

  return completeReviewAlert({
    ...input,
    messageText: suggestion,
  });
}

export async function completeSelectedAppointment(
  { from, eventId, patientName, patientPhone, opportunityId, professional, selection,
    text = "", at, anchor = eventId },
  { deliverSheetsActionImpl = deliverSheetsAction, completeReviewAlertImpl = completeReviewAlert,
    sendAppointmentEmailImpl = sendAppointmentEmailNotification, beginRegistrationImpl = beginRegistration } = {},
) {
  const { silentConfirmation, ...appointment } = selection || {};
  const selected = appointment.professional || professional || "";
  const key = professionalByKey(selected)?.key;
  if (!isAutomatedAppointmentProfessional(selected) ||
      (professional && key !== professionalByKey(professional)?.key)) {
    return { status: "review_required", reserved: false, confirmationSent: false,
      pendingRecorded: false, errorCode: "unsupported_professional" };
  }

  // A choice (even "confirmo") is never authorization to create a new reservation.
  // Never retry with the old action: an older Central can reopen a confirmed
  // appointment before reporting that the selection was a duplicate.
  const pending = await deliverSheetsActionImpl("record_checked_pending_appointment_selection", {
    appointment: { ...appointment, status: "selected_pending_human", eventId, opportunityId,
      phone: patientPhone, name: patientName, professional: selected },
  });
  const receipt = pending.responseData;
  const matchesSelection = pending.ok === true && receipt?.ok === true &&
    Boolean(eventId && receipt.selectionId === eventId && receipt.opportunityId &&
      (!opportunityId || receipt.opportunityId === opportunityId));
  const replay = matchesSelection && receipt.created === false && receipt.duplicate === true;
  if (replay && receipt.preservedClosed === true && receipt.state === "confirmed_human") {
    return { status: "preserved_closed", reserved: false, recorded: true, duplicate: true,
      confirmationSent: false, errorCode: "none" };
  }
  const created = matchesSelection && receipt.created === true && receipt.duplicate === false;
  const pendingRecorded = (created || replay) && receipt.state === "selected_pending_human" &&
    receipt.preservedClosed === undefined;
  const errorCode = pendingRecorded ? "none" : pending.ok ? "pending_receipt_mismatch" :
    pending.errorCode || "pending_record_failed";
  const fields = registrationFields(text);
  let requested = false;
  const canRequestRegistration = pendingRecorded && created && opportunityId && text && !silentConfirmation && !fields.pause;
  if (canRequestRegistration) {
    try {
      requested = await beginRegistrationImpl({ from, phone: patientPhone, professional: key,
        opportunityId, selectionId: eventId, text, at, anchor,
        scheduledDate: appointment.scheduledDate, scheduledTime: appointment.scheduledTime });
    } catch { /* The team receives the pending case even when automatic delivery fails. */ }
  }
  const canDraftRegistration = canRequestRegistration && !requested;
  const reviewAlert = {
    from, eventId: eventId + "-booking-human-confirmation", patientName, patientPhone,
    messageText: [
      "HORÁRIO ESCOLHIDO — AGUARDANDO CONFIRMAÇÃO HUMANA",
      "Data escolhida: " + (appointment.scheduledDate || "não informada"),
      "Horário escolhido: " + (appointment.scheduledTime || "não informado"),
      "Profissional: " + selected,
      pendingRecorded ? "Escolha registrada, sem reservar a agenda." : "Registro pendente: " + errorCode,
      pendingRecorded ? "Confira o nome completo e o CPF de quem vai se consultar, a agenda e o WhatsApp antes de confirmar." :
        "Confira a conversa, a agenda e a ficha antes de agir. Pode já haver uma confirmação. Não peça dados outra vez.",
      canDraftRegistration ? [
        fields.name && fields.cpf
          ? "Use somente se os dados foram recebidos e ainda não houve resposta."
          : "Confira se os dados ainda faltam e se ninguém os pediu na conversa.",
        "Sugestão para copiar após conferir:",
        registrationCopy(fields),
      ].join("\n") : requested
        ? "SEM SUGESTÃO PRONTA. A Bruna já respondeu sobre o cadastro. Não repita o pedido."
        : "SEM SUGESTÃO PRONTA. Revise a escolha e a última interação antes de agir. Não repita solicitações.",
    ].join("\n"),
  };
  let email;
  try {
    email = await sendAppointmentEmailImpl(reviewAlert, { deliverSheetsActionImpl });
  } catch { /* Keep the independent alert path available with the same event ID. */ }
  const emailDelivered = email?.ok === true &&
    (email.responseData?.sent === true || email.responseData?.duplicate === true);
  const alert = await completeReviewAlertImpl({ ...reviewAlert, sendEmailCopy: !emailDelivered });
  if (!pendingRecorded && !emailDelivered && alert?.status !== "completed" && alert?.emailStatus !== "completed") {
    return { status: "failed", reserved: false, confirmationSent: false, pendingRecorded: false,
      errorCode: "pending_selection_alert_failed" };
  }
  return { status: "pending_human_confirmation", reserved: false, confirmationSent: false,
    pendingRecorded, errorCode };
}

async function completeOpenAIShadow(
  input,
  alertInput,
  reviewAlertAlreadyQueued,
  plan,
  executionMode = "shadow",
) {
  try {
    const shadowResult = await runOpenAIShadow({
      ...input,
      policyHints: plan,
    });
    logOpenAIResult(input.eventId, shadowResult, executionMode);
    return {
      ...shadowResult,
      replySent: false,
      sideEffects: false,
    };
  } catch {
    writeOperationalLog({
      source: "openai_shadow_failed",
      category: "openai_execution",
      reason: "request_failed",
      sourceId: input.eventId,
      fields: {
        httpStatus: null,
        errorCode: "request_failed",
      },
    });
    return { status: "failed", replySent: false, sideEffects: false };
  }
}

async function persistSemanticAssessmentState({
  phone,
  eventId,
  result,
}) {
  if (
    result?.status !== "completed" ||
    !result?.decision?.conversationState
  ) {
    return { status: "skipped" };
  }
  const stateResult = await updateConversationSemanticState({
    phone,
    basedOnEventId: eventId,
    semanticState: result.decision.conversationState,
  });
  writeOperationalLog({
    source: "conversation_semantic_assessment_state",
    category: "conversation_memory",
    reason: "semantic_state_processed",
    sourceId: eventId,
    fields: { status: stateResult.status },
  });
  return stateResult;
}

export async function supersedePendingReplyForIgnoredInbound(
  {
    phone,
    eventId,
    messageType,
    text,
  },
  {
    markLatestInboundForReplyImpl =
      markLatestInboundForReply,
  } = {},
) {
  if (
    String(messageType || "").toLowerCase() !== "text" ||
    !String(text || "").trim() ||
    !phone ||
    !eventId
  ) {
    return { status: "skipped" };
  }

  return markLatestInboundForReplyImpl({
    phone,
    eventId: String(eventId),
  });
}

export function shouldLoadBotKnowledgeContext({
  patientAutomationReady,
  humanTakeoverActive,
  automationMode,
  messageType,
  automationPlan,
  appointmentReviewCandidate,
  appointmentNeedsPreference,
  professionalFactReview,
  approvedPriceReplyCandidate,
  deterministicMarketingOpeningCandidate,
}) {
  return Boolean(
    patientAutomationReady &&
      !humanTakeoverActive &&
      ["active", "shadow"].includes(automationMode) &&
      String(messageType || "").toLowerCase() === "text" &&
      automationPlan?.route === "standard_reply" &&
      !appointmentReviewCandidate &&
      !appointmentNeedsPreference &&
      !professionalFactReview &&
      !approvedPriceReplyCandidate &&
      !deterministicMarketingOpeningCandidate,
  );
}

export function isSemanticHumanContextContinuationCandidate({
  patientAutomationReady,
  humanTakeoverActive,
  professional,
  messageType,
  text,
  recentConversation,
  exactDuplicate,
  protectedAppointmentContinuation,
  professionalFactReview,
  patientRelationship,
}) {
  return Boolean(
    patientAutomationReady &&
      humanTakeoverActive &&
      professional === "amanda" &&
      String(messageType || "").toLowerCase() === "text" &&
      String(text || "").trim() &&
      !exactDuplicate &&
      !protectedAppointmentContinuation &&
      !professionalFactReview &&
      !blocksAutomatedPatientMessages(patientRelationship) &&
      (
        isReplyToHumanContextWithoutStandaloneRequest(
          text,
          recentConversation,
        ) ||
        isShortAffirmativeReplyToHumanQuestion(
          text,
          recentConversation,
        ) ||
        isStandaloneRequestInvitedByHuman(
          text,
          recentConversation,
        )
      ) &&
      hasUnresolvedPatientRequest(text, recentConversation),
  );
}

export function isImmediateHumanContextContinuationCandidate(
  input,
  { minimumDelayMs = HUMAN_RESUME_DELAY_MS } = {},
) {
  return Boolean(
    Number(minimumDelayMs) <= 0 &&
      isSemanticHumanContextContinuationCandidate(input),
  );
}

function approvedPriceReplyKindForPlan(plan) {
  if (plan?.reason === 'blefaroplastia_price_range_direct' && plan?.procedure === 'blefaroplastia') return 'blefaroplastia_range';
  if (plan?.reason === 'lipo_papada_price_range_direct' && plan?.procedure === 'lipo_papada') return 'lipo_papada_range';
  if (
    plan?.reason === "price_initial_information" &&
    ["lifting_facial", "lifting_cervical", "otoplastia"].includes(
      plan?.procedure,
    )
  ) {
    return "initial_information";
  }
  if (
    plan?.reason === "lifting_price_range_direct" &&
    ["lifting_facial", "lifting_cervical"].includes(plan?.procedure)
  ) {
    return "lifting_range";
  }
  if (
    plan?.reason === "otoplasty_price_range_direct" &&
    plan?.procedure === "otoplastia"
  ) {
    return "otoplasty_range";
  }
  return "";
}

export function isSchedulingRequestInPatientBlock(text) {
  return String(text || "")
    .split(/\n+/)
    .some((turnText) => isSchedulingRequest(turnText));
}

export function isRefreshedHumanContextProtected(plan, text) {
  return Boolean(
    plan?.route !== "standard_reply" ||
      plan?.automaticAllowed !== true ||
      plan?.professional === "daniel" ||
      isSchedulingRequestInPatientBlock(text),
  );
}

export async function refreshLatestHumanContextInput(
  input,
  {
    getDurableConversationContextImpl = getDurableConversationContext,
  } = {},
) {
  let recentConversation = Array.isArray(input?.recentConversation)
    ? input.recentConversation
    : [];
  let source = "volatile_cache";

  try {
    const durableContext = await getDurableConversationContextImpl({
      phone: input?.phone,
      opportunityId: input?.opportunityId,
      professional: input?.professional,
      limit: 32,
    });
    if (durableContext?.status === "completed" && durableContext.turns?.length) {
      recentConversation = toOpenAIConversation(durableContext.turns);
      source = "durable_ledger";
    } else if (durableContext?.status !== "completed") {
      source = "volatile_cache_fallback";
    }
  } catch {
    source = "volatile_cache_fallback";
  }

  const burst = coalesceUnansweredPatientBlock({
    recentConversation,
    professional:input.professional, opportunityId:input.opportunityId,
    currentText: input?.text,
    currentEventId: input?.eventId,
    currentAt: input?.receivedAt,
    currentTemplateId: input?.templateId,
  });
  return {
    input: {
      ...input,
      text: burst.text || input?.text || "",
      recentConversation: burst.recentConversation,
    },
    source,
    coalesced: burst.coalesced,
    burstTurnCount: burst.blockTurnCount,
    substantiveRequestCount: burst.substantiveRequestCount,
    substantiveTurnCount: burst.substantiveTurnCount,
    multipleRequests: burst.multipleRequests,
    requiresContextualReply: burst.requiresContextualReply,
  };
}

async function completeOpenAIActive({
  backgroundReplyEligible = false,
  writerRuntimeAvailable = false,
  input,
  alertInput,
  reviewAlertAlreadyQueued,
  deliverReviewAlert,
  plan,
  humanTakeoverToday,
  exactDuplicate,
  schedulingRequest,
  from,
  to,
  replyDebounceMarkerStatus,
  conversationAction,
  patientRelationship,
  appointmentNeedsPreference,
  firstVisit,
  approvedPriceReplyKind,
  refreshInboundReplyContextImpl = refreshInboundReplyContext,
  humanContextContinuationCandidate = false,
  humanResumeGeneration = "",
  precomputedSemanticResult = null,
}) {
  try {
    let aiSafetyTriage = plan?.reason === "ai_safety_triage";
    const queueAiSafetyFallback = async (forceReview = false) => {
      if (
        (!aiSafetyTriage && !forceReview) ||
        reviewAlertAlreadyQueued ||
        !isReviewAlertConfigured()
      ) {
        return false;
      }

      await completeReviewAlert(
        prepareReviewAlertInput(alertInput, {
          decision: {
            route: "human_review",
            suggestedReply: "",
          },
          plan,
        }),
      );
      return true;
    };

    const debounceResult = await waitForLatestInboundReply({
      phone: to,
      eventId: input.eventId,
      markerStatus: replyDebounceMarkerStatus,
      configuredDelayMs:
        process.env.WHATSAPP_REPLY_DEBOUNCE_AI_MS,
      replyKind: [
        "official_instagram_request",
        "campaign_reference_explanation",
        "insurance_acceptance_request",
        "consultation_information_request",
        "known_procedure",
      ].includes(plan?.reason)
        ? "deterministic"
        : "ai",
      messageText: input.text,
    });

    if (!debounceResult.shouldProcess) {
      writeOperationalLog({
        source: "openai_active_debounced",
        category: "reply_control",
        reason: "debounced",
        sourceId: input.eventId,
        fields: {
          delayMs: debounceResult.delayMs,
        },
      });
      return { status: "superseded", replySent: false };
    }

    let unansweredPatientBlock = {
      coalesced: false,
      blockTurnCount: 1,
      substantiveRequestCount: 0,
      substantiveTurnCount: 0,
      multipleRequests: false,
      requiresContextualReply: false,
    };
    let refreshedContextSource = "volatile_cache";
    if (humanContextContinuationCandidate) {
      const pendingContext = await refreshInboundReplyContextImpl(input);
      if (pendingContext.status === "pending_audio") {
        return { status: "failed", errorCode: "audio_transcription_pending", replySent: false };
      }
      const refreshed = await refreshLatestHumanContextInput(input);
      input = refreshed.input;
      refreshedContextSource = refreshed.source;
      unansweredPatientBlock = {
        coalesced: refreshed.coalesced,
        blockTurnCount: refreshed.burstTurnCount,
        substantiveRequestCount: refreshed.substantiveRequestCount,
        substantiveTurnCount: refreshed.substantiveTurnCount,
        multipleRequests: refreshed.multipleRequests,
        requiresContextualReply: refreshed.requiresContextualReply,
      };
    } else {
      const refreshed = await refreshInboundReplyContextImpl(input);
      if (refreshed.status !== "completed" && replyDebounceMarkerStatus === "completed") {
        // Retry the durable job; never treat an unreadable accepted context as complete.
        return { status: "failed", errorCode: "inbound_context_unavailable", replySent: false };
      }
      const pendingBlock = refreshed.block;
      refreshedContextSource = refreshed.source;
      unansweredPatientBlock = pendingBlock;
      if (pendingBlock.coalesced) {
        input = {
          ...input,
          text: pendingBlock.text,
          recentConversation: pendingBlock.recentConversation,
        };
      }
    }

    if (
      humanContextContinuationCandidate ||
      unansweredPatientBlock.coalesced
    ) {
      const refreshedBasePlan = planAutomation({
        text: input.text,
        messageType: "text",
        reference: input.sourceReference,
        platform: input.platform,
        referralContext: input.referralContext,
        templateId: input.templateId,
      });
      const refreshedPlan = enrichPricePlanFromPatientRelationship(
        enrichAutomationPlanFromConversation(
          refreshedBasePlan,
          input.recentConversation,
        ),
        patientRelationship,
        input.recentConversation,
      );
      if (
        humanContextContinuationCandidate &&
        isRefreshedHumanContextProtected(refreshedPlan, input.text)
      ) {
        writeOperationalLog({
          source: "human_context_burst_refresh",
          category: "reply_control",
          reason: "refreshed_context_protected",
          sourceId: input.eventId,
          fields: {
            source: refreshedContextSource,
            burstTurnCount: unansweredPatientBlock.blockTurnCount,
            planReason: refreshedPlan.reason,
            planRoute: refreshedPlan.route,
          },
        });
        return {
          status: "waiting_human_context_refresh",
          replySent: false,
        };
      }
      plan = humanContextContinuationCandidate
        ? {
            ...refreshedPlan,
            route: "standard_reply",
            replyCode: "",
            professional:
              refreshedPlan.professional ||
              plan?.professional ||
              input.professional,
            procedure:
              refreshedPlan.procedure || plan?.procedure || input.procedure,
            automaticAllowed: true,
            humanContextContinuationCandidate: true,
          }
        : refreshedPlan;
      // Facts and the semantic decision must use the same refreshed procedure.
      // An empty/ambiguous refreshed context must not inherit a stale procedure.
      input = { ...input, procedure: plan?.procedure || "" };
      // Re-evaluate the booking intent with the same block the reader will see.
      appointmentNeedsPreference = !humanContextContinuationCandidate && plan.route === "standard_reply" &&
        plan.automaticAllowed && plan.professional === "amanda" && input.professional === "amanda" &&
        !input.hasPendingHumanObligation && !input.pendingCommitments?.length &&
        (explicitBookingAddition(input.text) || asksAmandaConsultationHours(input.text)) &&
        !hasAppointmentPreferenceInConversation(input.text, input.recentConversation);
      schedulingRequest = !appointmentNeedsPreference && isSchedulingRequestInPatientBlock(input.text);
      const refreshedConversationAction = decideConversationAction({
        text: input.text,
        messageType: "text",
        plan,
        recentConversation: input.recentConversation,
        humanTakeoverActive: humanContextContinuationCandidate,
        exactDuplicate,
        schedulingRequest,
        conversionExperienceEnabled:
          isBrunaConversionExperienceEnabled(process.env),
      });
      conversationAction = humanContextContinuationCandidate
        ? prepareSemanticContextContinuationAction(
            refreshedConversationAction,
          )
        : refreshedConversationAction;
      approvedPriceReplyKind = approvedPriceReplyKindForPlan(plan);
      aiSafetyTriage = plan?.reason === "ai_safety_triage";
      if (unansweredPatientBlock.coalesced) {
        precomputedSemanticResult = null;
        input.learningContext = await getBotKnowledgeContext({
          phone: to,
          eventId: String(input.eventId),
          opportunityId: input.opportunityId || "",
          professional: input.professional || "",
          question: input.text,
          procedure: plan.procedure || "",
        });
      }
      writeOperationalLog({
        source: humanContextContinuationCandidate
          ? "human_context_burst_refresh"
          : "unanswered_patient_block_refresh",
        category: "conversation_memory",
        reason: unansweredPatientBlock.coalesced
          ? "unanswered_block_coalesced"
          : "context_refreshed",
        sourceId: input.eventId,
        fields: {
          source: refreshedContextSource,
          burstTurnCount: unansweredPatientBlock.blockTurnCount,
          substantiveRequestCount:
            unansweredPatientBlock.substantiveRequestCount,
          substantiveTurnCount:
            unansweredPatientBlock.substantiveTurnCount,
          multipleRequests: unansweredPatientBlock.multipleRequests,
          requiresContextualReply:
            unansweredPatientBlock.requiresContextualReply,
          planReason: plan.reason,
        },
      });
    }

    const introduceBruna = Boolean(
      input.priorInteractionKnown !== true &&
        !input.recentConversation.some(
          (turn) =>
            turn?.role === "assistant" ||
            ["bruna", "human", "equipe_humana"].includes(
              String(turn?.source || ""),
            ),
        ),
    );
    const insuranceCoverageReply = buildInsuranceCoverageReply({
      text: input.text,
      procedure: plan?.procedure || input.procedure || "",
    });
    const consultationBundle = buildConsultationQuestionBundle({plan, text:input.text,
      recentConversation:input.recentConversation, patientName:input.patientProfileName, introduceBruna});
    const acceptedProcedurePriceReply = buildAcceptedProcedurePriceReply({plan,currentText:input.text,recentConversation:input.recentConversation});
    const pendingDetails = consultationBundle?.pendingDetails ?? acceptedProcedurePriceReply?.pendingDetails ?? [];
    const hasPendingHumanObligation = Boolean(
      input.hasPendingHumanObligation || humanTakeoverToday ||
      patientRelationship?.hasPendingHumanTask || pendingDetails.length,
    );
    const insuranceAcceptanceReply = buildInsuranceAcceptanceReply({
      text: input.text,
      patientName: input.patientProfileName,
      professional: plan?.professional || "",
      introduceBruna,
    });
    const marketingEntry =
      plan?.route === "standard_reply" &&
      plan?.marketingPrefill === true;
    // A template ID is provenance, not permission to replace a question.
    const standaloneMarketingPrefilledMessage = marketingEntry && !input.recentConversation?.length &&
      !unansweredPatientBlock.requiresContextualReply && !hasPendingHumanObligation &&
      !input.patientRelationship?.knownPatient &&
      isGenericPatientOpening(input.text, plan.procedure || input.procedure);
    const officialInstagramRequest =
      plan?.reason === "official_instagram_request";
    const campaignReferenceQuestion =
      plan?.reason === "campaign_reference_explanation";
    const consultationInformationRequest =
      plan?.reason === "consultation_information_request" &&
      isConsultationInformationRequest(input.text);
    const locationPreviouslyShared =
      consultationInformationRequest &&
      hasClinicLocationInConversation(input.recentConversation);
    const consultationContextPreviouslyShared =
      consultationInformationRequest &&
      hasConsultationExplanationInConversation(
        input.recentConversation,
        plan?.procedure || input.procedure,
      );
    const availabilityRequested =
      consultationInformationRequest &&
      isAvailabilityRequest(input.text);
    const exampleQuestion = plan?.replyCode === "AMANDA-ANTES-DEPOIS-01" &&
      plan.route === "standard_reply" && plan.automaticAllowed && plan.professional === "amanda" &&
      (!input.professional || input.professional === "amanda") &&
      !hasPendingHumanObligation && !input.pendingCommitments?.length && !humanContextContinuationCandidate &&
      !unansweredPatientBlock.multipleRequests && conversationAction?.allowAutomaticReply &&
      conversationAction.replyContract?.owner === "bruna" &&
      !["active_care", "pause", "closed", "scheduling"].includes(conversationAction.replyContract.stage) &&
      conversationAction.replyContract.unresolvedIntents?.every(intent =>
        intent === "resource" || (intent === "clinical_or_general" && !isDirectSiteRequest(input.text)));
    const siteRequested =
      (consultationInformationRequest || exampleQuestion) &&
      isDirectSiteRequest(input.text);
    const siteResource =
      (consultationInformationRequest || exampleQuestion) &&
      !availabilityRequested &&
      siteRequested
      ? getRecommendedSiteResource({
          procedure: plan?.procedure || input.procedure,
          referenceCategory: input.referenceCategory,
          recentConversation: input.recentConversation,
          currentMessage: input.text,
          currentTemplateId: input.templateId,
        })
      : null;
    // A site question can ask about times. Keep the template guard on
    // qualification and booking. Only ask a preference if still unknown.
    const canUseFaceOpening = plan?.route === "standard_reply" &&
      input.professional === "amanda" && (!plan.professional || plan.professional === "amanda") &&
      !humanTakeoverToday && !humanContextContinuationCandidate &&
      !hasPendingHumanObligation && !input.pendingCommitments?.length &&
      !unansweredPatientBlock.requiresContextualReply;
    const teamQuestion = faceTeamQuestion(input.text);
    const siteQuestionEligible = canUseFaceOpening && plan.automaticAllowed &&
      (["known_procedure", "marketing_prefilled_without_procedure"].includes(plan.reason) ||
        (plan.reason === "open_question_for_ai" && teamQuestion === "follow_up")) &&
      !input.recentConversation?.length && !input.patientRelationship?.knownPatient;
    const specificAnswer = siteQuestionEligible
        ? buildFaceQuestionReply({ question: teamQuestion, patientName: input.patientProfileName, introduceBruna })
        : "";
    const addedQuestion = siteQuestionEligible && siteQuestionAddition(input.text);
    const siteAdministrativeAnswer = addedQuestion && openingAdministrativeAnswer({
      text: addedQuestion, procedure: plan.procedure || input.procedure || "",
      patientName: input.patientProfileName, introduceBruna,
    });
    const questionTopic = canUseFaceOpening && !marketingEntry &&
      plan.reason === "known_procedure" && !input.recentConversation?.length
      ? faceQuestionTopic(input.text) : "";
    const metaEntry = canUseFaceOpening && marketingEntry &&
      plan.automaticAllowed && plan.reason === "known_procedure" &&
      introduceBruna && !input.recentConversation?.length && !input.patientRelationship?.knownPatient &&
      input.platform === "Meta" && input.referenceCategory === "meta_coded" &&
      input.templateId === MARKETING_PREFILL_TEMPLATE_ID
        ? metaLiftingEntry({ procedure: plan.procedure, reference: input.sourceReference,
            text: input.text, patientName: input.patientProfileName })
        : null;
    const siteTimesQuestion = canUseFaceOpening && isFaceTimesOpening(input.text);
    const siteTimesWithFee = canUseFaceOpening && consultationInformationRequest &&
      /^(?:quanto custa a consulta|qual (?:é )?o valor da consulta)[?.!]*$/i.test(faceTimesRequest(input.text)?.addition || "");
    const feeAndBooking = consultationInformationRequest && isConsultationPriceRequest(input.text) &&
      /valor da consulta e (?:marcar|agendar) (?:uma )?(?:avaliação|consulta)[.!? ]*$/iu.test(input.text) &&
      !/\b(?:não|nao|sem|antes de|retorno|online|teleconsulta)\b/i.test(input.text) &&
      latestConsultationModality(input.text,input.recentConversation) !== "remote";
    const verifiedFirstVisit = firstVisit && canUseFaceOpening && plan.automaticAllowed &&
      !unansweredPatientBlock.coalesced && (!input.recentConversation?.length || firstVisit.continuation) &&
      !input.patientRelationship?.knownPatient && input.text === firstVisit.text ? firstVisit : null;
    const appointmentPreferenceBody = verifiedFirstVisit ? verifiedFirstVisit.body
      : (appointmentNeedsPreference || siteTimesQuestion || metaEntry?.times)
      ? buildAppointmentPreferenceCollectionReply({
          feeReply: feeAndBooking ? AMANDA_CONSULTATION_PRICE_REPLY : "",
          confirmPriorPreference: siteTimesQuestion &&
            hasAppointmentPreferenceInConversation("", input.recentConversation),
          patientName: input.patientProfileName,
          introduceBruna,
        })
      : "";
    const approvedPriceBody =
      approvedPriceReplyKind === "initial_information"
        ? buildSurgicalInitialPriceReply({
            patientName: input.patientProfileName,
            procedure: plan?.procedure || input.procedure,
            recentConversation: input.recentConversation,
            currentText: input.text,
            introduceBruna,
          })
        : ["lifting_range", "otoplasty_range", "lipo_papada_range", "blefaroplastia_range"].includes(
            approvedPriceReplyKind,
          )
          ? buildSurgicalPriceSuggestedReply({
              patientName: input.patientProfileName,
              procedure:
                plan?.procedure || input.procedure || "lifting_facial",
              recentConversation: input.recentConversation,
              referenceCategory: input.referenceCategory,
              sourceReference: input.sourceReference,
              directToPatient: true,
              currentText: input.text,
              introduceBruna,
            })
          : "";
    const liftingFacialInformationBody =
      buildLiftingFacialInformationReply({
        text: input.text,
        procedure: plan?.procedure || input.procedure || "",
        patientName: input.patientProfileName,
        introduceBruna,
      });
    const administrativeAnswer = plan?.route === "standard_reply"
      ? metaEntry?.administrative || siteAdministrativeAnswer || buildAdministrativeSideAnswer({ text: input.text,
          professional: plan.professional || input.professional,
          relationship: input.patientRelationship }) : null;
    const paymentAnswer = paymentCandidate({plan, text:input.text, recentConversation:input.recentConversation,
      relationship:patientRelationship, blocked:hasPendingHumanObligation || input.pendingCommitments?.length ||
        unansweredPatientBlock.requiresContextualReply || humanContextContinuationCandidate || input.procedure ||
        (input.professional && input.professional !== "amanda")});
    // A mapped H01 can lose its suffix and look exactly like the direct
    // cervical question. Only the validated, unedited ad has priority here.
    const personalOpening = !metaEntry?.opening && !hasPendingHumanObligation && !humanContextContinuationCandidate &&
      input.professional === "amanda" && plan?.automaticAllowed &&
      (plan.professional === "amanda" || (!plan.professional && plan.reason === "automation_identity")) &&
      personalOpeningCandidate(plan, input.text, introduceBruna, input.recentConversation,
        !patientRelationship?.knownPatient && !input.pendingCommitments?.length && !unansweredPatientBlock.multipleRequests);
    const clarifyPrice = !hasPendingHumanObligation && !humanContextContinuationCandidate &&
      input.professional === "amanda" && plan?.automaticAllowed && plan.reason === "price_subject_clarification" &&
      {status:"completed", model:"deterministic-price-subject", decision:{
        route:"standard_reply", confidence:"high", automaticAllowed:true, urgent:false, professional:"amanda",
        procedure:"", replyCode:CONTEXT_CLARIFICATION_CODE, replyWording:"approved_exact",
        reviewReason:"context_clarification:price_subject", suggestedReply:priceSubjectQuestion(input.text),
      }};
    const exampleReply = exampleQuestion && {
      status: "completed",
      model: "deterministic-before-after",
      decision: {
        route: "standard_reply", confidence: "high", automaticAllowed: true, urgent: false,
        professional: "amanda", procedure: plan.procedure || input.procedure || "",
        replyCode: plan.replyCode, replyWording: "approved_exact", reviewReason: "",
        suggestedReply: buildBeforeAfterReply({
          patientName: input.patientProfileName, introduceBruna, currentText: input.text,
          siteResource: conversationAction.replyContract.maxLinks > 0 ? siteResource : null,
        }),
      },
    };
    const deterministicReplyResult = exampleReply || clarifyPrice || paymentAnswer || administrativeAnswer || personalOpening || consultationBundle?.candidate || acceptedProcedurePriceReply || (appointmentPreferenceBody
      ? {
          status: "completed",
          model: "deterministic-appointment-preference",
          decision: {
            route: "standard_reply",
            confidence: "high",
            automaticAllowed: true,
            urgent: false,
            professional: "amanda",
            procedure: plan?.procedure || input.procedure || "",
            replyCode: "AMANDA-AGENDA-PREFERENCE-01",
            replyWording: "approved_exact",
            suggestedReply: appointmentPreferenceBody,
            reviewReason: "",
          },
        }
      : approvedPriceBody
      ? {
          status: "completed",
          model: "deterministic-approved-price",
          decision: {
            route: "standard_reply",
            confidence: "high",
            automaticAllowed: true,
            urgent: false,
            professional: "amanda",
            procedure: plan?.procedure || input.procedure || "",
            replyCode:
              approvedPriceReplyKind === "lifting_range"
                ? "LIFTING-PRICE-RANGE-01"
                : approvedPriceReplyKind === "otoplasty_range"
                  ? "OTOPLASTY-PRICE-RANGE-01"
                  : approvedPriceReplyKind === "lipo_papada_range"
                    ? "LIPO-PAPADA-PRICE-RANGE-01"
                    : approvedPriceReplyKind === "blefaroplastia_range"
                      ? "BLEFAROPLASTIA-PRICE-RANGE-01" : "SURGICAL-PRICE-INITIAL-01",
            suggestedReply: approvedPriceBody,
            reviewReason: "",
          },
        }
      : officialInstagramRequest
      ? {
          status: "completed",
          model: "deterministic-official-channels",
          decision: {
            route: "standard_reply",
            confidence: "high",
            automaticAllowed: true,
            urgent: false,
            professional: "amanda",
            procedure: plan?.procedure || input.procedure || "",
            replyCode: "AMANDA-OFFICIAL-LINKS-01",
            suggestedReply: buildOfficialChannelsReply({
              currentText: input.text,
              patientName: input.patientProfileName,
              procedure: plan?.procedure || input.procedure || "",
              introduceBruna,
            }),
            reviewReason: "",
          },
          usage: null,
        }
      : campaignReferenceQuestion
      ? {
          status: "completed",
          model: "deterministic-campaign-reference",
          decision: {
            route: "standard_reply",
            confidence: "high",
            automaticAllowed: true,
            urgent: false,
            professional: "amanda",
            procedure: plan?.procedure || input.procedure || "",
            replyCode: "CAMPAIGN-REFERENCE-01",
            suggestedReply: buildCampaignReferenceExplanationReply({
              patientName: input.patientProfileName,
              introduceBruna,
            }),
            reviewReason: "",
          },
          usage: null,
        }
      : insuranceAcceptanceReply
      ? {
          status: "completed",
          model: "deterministic-insurance-acceptance",
          decision: {
            route: "standard_reply",
            confidence: "high",
            automaticAllowed: true,
            urgent: false,
            professional: plan?.professional || null,
            procedure: plan?.procedure || input.procedure || "",
            replyCode: "INSURANCE-ACCEPTANCE-01",
            suggestedReply: insuranceAcceptanceReply,
            reviewReason: "",
          },
          usage: null,
        }
      : insuranceCoverageReply
      ? {
          status: "completed",
          model: "deterministic-insurance-coverage",
          decision: {
            route: "standard_reply",
            confidence: "high",
            automaticAllowed: true,
            urgent: false,
            professional: "amanda",
            procedure: plan?.procedure || input.procedure || "",
            replyCode: "BLEF-CONVENIO-01",
            suggestedReply: insuranceCoverageReply,
            reviewReason: "",
          },
          usage: null,
        }
      : liftingFacialInformationBody
      ? {
          status: "completed",
          model: "deterministic-lifting-facial-information",
          decision: {
            route: "standard_reply",
            confidence: "high",
            automaticAllowed: true,
            urgent: false,
            professional: "amanda",
            procedure:
              plan?.procedure || input.procedure || "lifting_facial",
            replyCode: liftingFacialInformationReplyCode({
              text: input.text,
              procedure: plan?.procedure || input.procedure || "",
            }),
            suggestedReply: liftingFacialInformationBody,
            reviewReason: "",
          },
          usage: null,
        }
      : buildProcedureContinuationReply({ currentText: input.text, procedure: plan?.procedure || input.procedure,
          recentConversation: input.recentConversation || [] })
      ? { status: "completed", model: "deterministic-procedure-continuation", decision: {
          route: "standard_reply", confidence: "high", automaticAllowed: true, urgent: false,
          professional: "amanda", procedure: plan?.procedure || input.procedure,
          replyCode: "CONTEXT-CONTINUE-01", reviewReason: "context_continue:procedure",
          suggestedReply: buildProcedureContinuationReply({ currentText: input.text,
            procedure: plan?.procedure || input.procedure, recentConversation: input.recentConversation || [] }),
        }, usage: null }
      : specificAnswer || questionTopic
      ? {
          status: "completed", model: "deterministic-procedure-question",
          decision: {
            route: "standard_reply", confidence: "high", automaticAllowed: true, urgent: false,
            professional: "amanda", procedure: plan.procedure || input.procedure || "",
            replyCode: plan.replyCode, reviewReason: "",
            suggestedReply: specificAnswer || "Olá! Pode me contar sua dúvida sobre " + questionTopic + " por aqui.",
          },
          usage: null,
        }
      : metaEntry?.answer
      ? { status: "completed", model: "deterministic-meta-consultation", decision: {
          route: "standard_reply", confidence: "high", automaticAllowed: true, urgent: false,
          professional: "amanda", procedure: plan.procedure, replyCode: "AMANDA-CONSULTA-INFO-01",
          replyWording: "approved_exact", suggestedReply: metaEntry.answer, reviewReason: "",
        }, usage: null }
      : (metaEntry?.opening || (standaloneMarketingPrefilledMessage && !metaEntry))
      ? {
          status: "completed",
          model: "deterministic-marketing-prefill-opening",
          decision: {
            route: "standard_reply",
            confidence: "high",
            automaticAllowed: true,
            urgent: false,
            professional: "amanda",
            procedure: plan?.procedure || input.procedure || "",
            replyCode: "MARKETING-PREFILL-OPENING-01",
            suggestedReply: metaEntry?.opening || buildMarketingPrefilledOpeningReply({
              currentText: input.text,
              patientName: input.patientProfileName,
              procedure: plan?.procedure || input.procedure || "",
              introduceBruna,
              conversionExperienceEnabled:
                isBrunaConversionExperienceEnabled(process.env),
            }),
            reviewReason: "",
          },
          usage: null,
        }
      : consultationInformationRequest
      ? {
          status: "completed",
          model: "deterministic-consultation-information",
          decision: {
            route: "standard_reply",
            confidence: "high",
            automaticAllowed: true,
            urgent: false,
            professional: "amanda",
            procedure:
              plan?.procedure ||
              input.procedure ||
              "",
            replyCode: "AMANDA-CONSULTA-INFO-01",
            suggestedReply: siteTimesWithFee || feeAndBooking
              ? buildAppointmentPreferenceCollectionReply({
                  patientName: input.patientProfileName,
                  introduceBruna,
                  feeReply: AMANDA_CONSULTATION_PRICE_REPLY,
                  confirmPriorPreference: hasAppointmentPreferenceInConversation("", input.recentConversation),
                })
              : buildConsultationInformationReply({
              patientName: input.patientProfileName,
              siteResource,
              procedure:
                plan?.procedure ||
                input.procedure ||
                "",
              availabilityRequested,
              currentText: input.text,
              consultationNextStep: conversationAction?.replyContract?.consultationNextStep,
              consultationContextPreviouslyShared,
              briefOpening: introduceBruna,
              conciseFee: Boolean(
                (!unansweredPatientBlock.multipleRequests &&
                  conversationAction?.replyContract?.unresolvedIntents?.length === 1 &&
                  conversationAction.replyContract.unresolvedIntents[0] === "price_consultation" &&
                  wantsInformationOnly(input.text)) ||
                openingContext(input.text).referrer || /\br\$\s*\d+\s+(?:a )?consulta\b/i.test(input.text)) &&
                !/como funciona|pagamento|parcel|endere[çc]o|nota fiscal|pix|hor[áa]rio/i.test(input.text),
              consultationPriceRequested:
                isConsultationPriceRequest(input.text),
              conversionExperienceEnabled:
                isBrunaConversionExperienceEnabled(process.env),
              locationRequested:
                conversationAction?.replyContract?.unresolvedIntents?.includes(
                  "location",
                ) === true,
              locationPreviouslyShared,
              siteRequested,
              introduceBruna,
            }),
            reviewReason: "",
          },
          usage: null,
        }
      : null);
    const mayReusePrecomputedSemanticResult = Boolean(
      precomputedSemanticResult?.status === "completed" &&
        !deterministicReplyResult,
    );
    const backgroundReply = Boolean(
      backgroundReplyEligible && !mayReusePrecomputedSemanticResult &&
      refreshedContextSource === "refreshed_inbound_cache" && replyDebounceMarkerStatus === "completed" &&
      input.opportunityId && input.professional === "amanda" && plan?.route === "standard_reply" &&
      plan.automaticAllowed && conversationAction?.action === "respond" && conversationAction.allowAutomaticReply &&
      !input.deterministicUrgent && !hasPendingHumanObligation && !humanContextContinuationCandidate &&
      !exactDuplicate && !schedulingRequest && !appointmentNeedsPreference,
    );
    let writerTask;
    const rawSemanticResult = mayReusePrecomputedSemanticResult
      ? precomputedSemanticResult
      : await runOpenAIShadow({
          ...input,
          policyHints: {
            ...plan,
            ...(administrativeAnswer?.decision.replyCode?.startsWith("ADMIN-SIDE-") ? { reason: "administrative_side_question" } : {}),
            unansweredPatientBlock:
              unansweredPatientBlock.coalesced,
            unansweredPatientRequestCount:
              unansweredPatientBlock.substantiveRequestCount,
            deterministicReplyCode:
              deterministicReplyResult?.decision?.replyCode || "",
            deterministicReplyPreview:
              deterministicReplyResult?.decision?.suggestedReply || "",
            deterministicReplyProfessional:
              deterministicReplyResult?.decision?.professional || "",
            deterministicReplyProcedure:
              deterministicReplyResult?.decision?.procedure || "",
          },
          replyContract: conversationAction?.replyContract,
          hasPendingHumanObligation,
        }, {
          backgroundReply,
          scheduleWriter: writerRuntimeAvailable ? task => { writerTask = task; } : undefined,
        });
    const semanticDecision = rawSemanticResult?.decision;
    // An affirmative booking after the generic site introduction needs only a preference.
    // Keep a semantic veto and any conflicting context authoritative.
    const useBookingPreference = deterministicReplyResult?.decision.replyCode === "AMANDA-AGENDA-PREFERENCE-01" &&
      explicitBookingAddition(input.text) &&
      !hasPendingHumanObligation && !humanContextContinuationCandidate &&
      rawSemanticResult?.status === "completed" && semanticDecision?.professional === "amanda" &&
      !semanticDecision.replyCode && semanticDecision.route === "standard_reply" &&
      semanticDecision.confidence === "high" && semanticDecision.automaticAllowed && !semanticDecision.urgent;
    // appointment_review normally consumes a preference already given.
    // The direct hours question has no preference to review. Ask for one.
    const askForHoursPreference = appointmentNeedsPreference && asksAmandaConsultationHours(input.text) &&
      deterministicReplyResult?.decision.replyCode === "AMANDA-AGENDA-PREFERENCE-01" &&
      input.professional === "amanda" && plan.professional === "amanda" &&
      conversationAction.allowAutomaticReply && conversationAction.replyContract?.owner === "bruna" &&
      !unansweredPatientBlock.multipleRequests && !hasPendingHumanObligation && !humanContextContinuationCandidate &&
      !input.deterministicUrgent && !humanTakeoverToday && !exactDuplicate &&
      rawSemanticResult?.status === "completed" && semanticDecision?.route === "appointment_review" &&
      semanticDecision.confidence === "high" && semanticDecision.professional === "amanda" &&
      !semanticDecision.urgent && !semanticDecision.replyCode && ["", "unknown"].includes(semanticDecision.procedure);
    // A recognized personal opening can use its approved copy if the model
    // agrees on the professional and procedure but omits the response code.
    const usePersonalOpening = personalOpening && deterministicReplyResult === personalOpening &&
      !unansweredPatientBlock.multipleRequests && !hasPendingHumanObligation &&
      !humanContextContinuationCandidate && conversationAction.allowAutomaticReply &&
      rawSemanticResult?.status === "completed" && semanticDecision?.route === "standard_reply" &&
      semanticDecision.confidence === "high" && semanticDecision.automaticAllowed && !semanticDecision.urgent &&
      !semanticDecision.replyCode && semanticDecision.professional === personalOpening.decision.professional &&
      semanticDecision.procedure === personalOpening.decision.procedure;
    const semanticResult = askForHoursPreference
      ? {...rawSemanticResult, decision:deterministicReplyResult.decision}
      : useBookingPreference || usePersonalOpening
      ? {...rawSemanticResult, decision:{...semanticDecision, replyCode:deterministicReplyResult.decision.replyCode, replyWording:"approved_exact"}}
      : rawSemanticResult;
    const semanticConfirmedDeterministicReply =
      semanticDecisionConfirmsDeterministicReply(
        semanticResult,
        deterministicReplyResult,
      );
    const timeoutCopy = process.env.WHATSAPP_APPROVED_PRICE_TIMEOUT_ENABLED === "true" && selectTimeoutPriceReply({
      result: semanticResult, input, plan, action: conversationAction, candidate: deterministicReplyResult,
      contextConfirmed: refreshedContextSource === "refreshed_inbound_cache" && replyDebounceMarkerStatus === "completed" &&
        !unansweredPatientBlock.coalesced && !unansweredPatientBlock.requiresContextualReply &&
        !hasPendingHumanObligation && !input.pendingCommitments?.length && !humanContextContinuationCandidate &&
        !humanTakeoverToday && !exactDuplicate && !schedulingRequest && !precomputedSemanticResult,
    });
    const selectedDeterministicReply = Boolean(timeoutCopy) || Boolean(
      semanticConfirmedDeterministicReply &&
        deterministicReplyCoversPatientQuestions(deterministicReplyResult, conversationAction) &&
        !missingReplyTopics(input.text, deterministicReplyResult.decision.suggestedReply).length &&
        (!unansweredPatientBlock.requiresContextualReply || Boolean(consultationBundle) || Boolean(personalOpening) ||
          ((officialInstagramRequest || exampleQuestion) && !unansweredPatientBlock.multipleRequests &&
            conversationAction.replyContract?.unresolvedIntents?.every(intent => intent === "resource")) ||
          deterministicReplyResult?.model === 'deterministic-photo-price'),
    );
    const deterministicReplyContextMismatch = Boolean(
      deterministicReplyResult &&
        semanticResult?.status === "completed" &&
        (semanticResult.decision?.replyCode === deterministicReplyResult.decision?.replyCode ||
          (consultationBundle && semanticResult.decision?.route === 'standard_reply')) &&
        !semanticConfirmedDeterministicReply,
    );
    const replyKind = selectedDeterministicReply
      ? appointmentPreferenceBody
        ? "appointment_preference"
        : approvedPriceBody
          ? approvedPriceReplyKind
          : "deterministic"
      : "ai";
    const activeResult = timeoutCopy || (
      selectedDeterministicReply
        ? {
            ...semanticResult,
            decision: {
              ...semanticResult.decision,
              professional:
                deterministicReplyResult.decision.professional,
              procedure:
                deterministicReplyResult.decision.procedure,
              replyCode:
                deterministicReplyResult.decision.replyCode,
              suggestedReply: consultationBundle?.pendingDetails.length
                ? consultationBundle.body
                : selectConfirmedReplyText(semanticResult, deterministicReplyResult),
            },
          }
        : semanticResult);
    logOpenAIResult(input.eventId, timeoutCopy ? semanticResult : activeResult, "active");
    if (semanticResult?.errorCode === "timeout") {
      writeOperationalLog({source:"approved_price_timeout",category:"reply_control",
        reason:timeoutCopy ? "selected" : "ineligible",sourceId:input.eventId});
    }

    // Refresh can reveal a changed price request after the initial alert decision.
    // Give the team the same block, including when the reader was unavailable.
    const newBlockForReview = unansweredPatientBlock.coalesced && !humanContextContinuationCandidate &&
      !reviewAlertAlreadyQueued && !humanTakeoverToday && !exactDuplicate && !hasPendingHumanObligation &&
      !input.deterministicUrgent && !activeResult.decision?.urgent;
    const changedPriceScope = newBlockForReview && plan?.reason === "surgical_price_review" && plan.priceScopeChanged;
    const referPendingBlock = async () => {
      const receipt = await deliverReviewAlert(prepareReviewAlertInput(
        {...alertInput, messageText:input.text}, {plan},
      ));
      return receipt.status === "completed" || receipt.emailStatus === "completed"
        ? {status:"reviewed", errorCode:changedPriceScope ? "surgical_price_review" : "patient_concern_review", replySent:false}
        : {status:"failed", errorCode:"pending_block_alert_failed", replySent:false};
    };
    if (activeResult.status !== "completed") {
      const details = newBlockForReview && plan?.reason === "known_procedure" &&
        liftingOpeningDetails(input.text, input.recentConversation);
      if (changedPriceScope || details?.region || details?.expression || details?.looseSkin) {
        return await referPendingBlock();
      }
      await queueAiSafetyFallback(Boolean(pendingDetails.length || personalOpening || appointmentPreferenceBody || clarifyPrice));
      return {
        status: "failed",
        errorCode: activeResult.errorCode || "openai_failed",
        // Carry only a review topic, never the private conversation or a send authorization.
        reviewTopic: backgroundReply && officialInstagramRequest && activeResult.errorCode === "timeout"
          ? "instagram_timeout" : undefined,
        replySent: false,
      };
    }

    // Another processing attempt may have completed while this model ran.
    // Do not turn its delivered answer into a new promise or human task.
    const previousStatus = await readOutboundReplyStatus({phone:to,eventId:input.eventId});
    if (outboundDeliveryIssue(previousStatus)) {
      return {status:"failed", replySent:false, deliveryIssue:previousStatus, errorCode:"prior_delivery_failure"};
    }
    if (previousStatus === "sending") return {status:"deferred",replySent:false,errorCode:"reply_receipt_pending"};
    if (previousStatus === "sent") {
      return {status:"completed_no_reply",replySent:false,errorCode:"request_already_answered"};
    }
    const semanticStateResult = timeoutCopy ? {status:"skipped"} : await updateConversationSemanticState({
      phone: to,
      basedOnEventId: input.eventId,
      semanticState: activeResult.decision.conversationState,
    });
    writeOperationalLog({
      source: "conversation_semantic_state",
      category: "conversation_memory",
      reason: "semantic_state_processed",
      sourceId: input.eventId,
      fields: { status: semanticStateResult.status },
    });

    const existingPriceTask = reusablePriceCommitment({
      text: input.text, procedure: activeResult.decision.procedure,
      professional: input.professional, opportunityId: input.opportunityId,
      pendingCommitments: input.pendingCommitments, recentConversation: input.recentConversation,
      decision: activeResult.decision,
    });
    if (existingPriceTask) {
      return { status: "completed_no_reply", replySent: false,
        errorCode:"existing_price_task", commitmentSyncStatus: "reused_pending", priceHoldingStatus: "existing_commitment_scope_clarification" };
    }

    if (deterministicReplyContextMismatch) {
      writeOperationalLog({
        source: "openai_active_deterministic_context_mismatch",
        category: "reply_control",
        reason: "deterministic_context_mismatch",
        sourceId: input.eventId,
        fields: {
          semanticProfessional:
            semanticResult.decision?.professional || "",
          semanticProcedure:
            semanticResult.decision?.procedure || "",
          candidateProfessional:
            deterministicReplyResult.decision?.professional || "",
          candidateProcedure:
            deterministicReplyResult.decision?.procedure || "",
          replyCode:
            deterministicReplyResult.decision?.replyCode || "",
        },
      });
      if (!reviewAlertAlreadyQueued && isReviewAlertConfigured()) {
        await deliverReviewAlert(
          prepareReviewAlertInput(alertInput, {
            decision: {
              ...semanticResult.decision,
              route: "human_review",
              automaticAllowed: false,
              suggestedReply: "",
              reviewReason: "deterministic_context_mismatch",
            },
            plan,
          }),
        );
      }
      return {
        status: "reviewed",
        errorCode: "deterministic_context_mismatch",
        replySent: false,
      };
    }

    const latestAfterGeneration = await checkLatestInboundReply({
      phone: to,
      eventId: input.eventId,
      markerStatus: replyDebounceMarkerStatus,
    });

    if (!latestAfterGeneration.shouldProcess) {
      writeOperationalLog({
        source: "openai_active_superseded_after_generation",
        category: "reply_control",
        reason: "superseded_after_generation",
        sourceId: input.eventId,
      });
      return { status: "superseded", replySent: false };
    }

    const finalHumanGuard =
      await guardAutomaticReplyAgainstHumanRace({
        phone: to,
        configuredDelayMs:
          process.env.WHATSAPP_HUMAN_REPLY_GUARD_MS,
      });

    if (!finalHumanGuard.shouldSend) {
      writeOperationalLog({
        source: "openai_active_cancelled_by_human_reply",
        category: "reply_control",
        reason: "cancelled_by_human_reply",
        sourceId: input.eventId,
        fields: {
          controlStatus: finalHumanGuard.controlStatus,
          delayMs: finalHumanGuard.delayMs,
        },
      });
      return { status: "superseded", replySent: false };
    }

    if (changedPriceScope) return await referPendingBlock();

    if (activeResult.decision.route === "appointment_review") {
      if (
        !reviewAlertAlreadyQueued &&
        isAppointmentAlertEnabled() && !activeResult.decision.urgent &&
        activeResult.decision.professional === "amanda" && input.professional === "amanda" &&
        isReviewAlertConfigured()
      ) {
        await completeAppointmentReview({
          ...alertInput,
          professional:
            activeResult.decision.professional || plan?.professional,
          procedure:
            activeResult.decision.procedure || plan?.procedure,
          preferenceText: input.text,
        });
      } else if (!reviewAlertAlreadyQueued && isReviewAlertConfigured()) {
        await deliverReviewAlert(prepareReviewAlertInput(alertInput, {decision:activeResult.decision, plan}));
      }
      return { status: "reviewed", replySent: false, errorCode:"appointment_review" };
    }

    const unknownClarification =
      isUnknownClarificationDecision(activeResult.decision);
    const unknownReview =
      isUnknownReviewDecision(activeResult.decision);
    const learningRisk = classifyLearningRisk({
      text: input.text,
      reviewReason: activeResult.decision.reviewReason,
      procedure: activeResult.decision.procedure || plan?.procedure,
    });
    const internalReviewSuggestion =
      buildSafeInternalReviewSuggestion({
        decision: activeResult.decision,
        risk: learningRisk,
      });
    const partialAnswer = approvedPartialAnswer(activeResult.decision, input.learningContext);
    if (unknownClarification || unknownReview) {
      await recordBotUnknownQuestion({
        eventId: String(input.eventId),
        opportunityId: input.opportunityId || "",
        professional: input.professional || "",
        sourceQuestionId: input.learningContext?.pendingQuestion?.eventId || input.learningContext?.pendingQuestion?.id || "",
        questionRevision: input.learningContext?.pendingQuestion?.questionRevision || "",
        conversationRevision: input.learningContext?.pendingQuestion?.conversationRevision || "",
        phone: to,
        patientName: input.patientProfileName,
        receivedAt: input.receivedAt || "",
        question: input.text,
        subject: learningSubject(activeResult.decision),
        context: (input.recentConversation || [])
          .slice(-4)
          .map((turn) => `${turn.source || turn.role}: ${turn.text || ""}`)
          .join("\n"),
        risk: learningRisk,
        clarificationCount: unknownClarification ? 1 : 0,
        status: unknownClarification
          ? "Aguardando esclarecimento"
          : "Aguardando resposta humana",
        priority:
          unknownReview || learningRisk === "Alto" ? "Imediata" : "Resumo diário",
        procedure:
          activeResult.decision.procedure || plan?.procedure || "",
        suggestedReply: internalReviewSuggestion,
        confidence: activeResult.decision.confidence || "low",
      });
    }

    const pediatricReviewAcknowledgement =
      activeResult.decision.route === "human_review" &&
      activeResult.decision.urgent !== true &&
      plan?.reason !== "possible_urgent_symptoms"
        ? buildPediatricReviewAcknowledgement({
            patientName: input.patientProfileName,
            introduceBruna,
            currentText: input.text,
            allowNameQuestion:
              Number(conversationAction?.replyContract?.maxQuestions) >= 1,
          })
        : "";

    if (unknownReview || pediatricReviewAcknowledgement) {
      // A learning record is not a delivered handoff. Retry the same event ID
      // even if an earlier caller queued an alert without retaining its receipt.
      // The alert transport deduplicates the email by event ID.
      let unknownReviewAlert = null;
      if (
        (unknownReview || !reviewAlertAlreadyQueued) &&
        isReviewAlertConfigured()
      ) {
        unknownReviewAlert = await deliverReviewAlert(
          prepareReviewAlertInput(alertInput, {
            decision: {
              ...activeResult.decision,
              suggestedReply: internalReviewSuggestion,
            },
            plan, partialAnswer,
          }),
        );
      }

      if (unknownReview) {
        if (unknownReviewAlert?.status !== "completed" && unknownReviewAlert?.emailStatus !== "completed") {
          return {status: "failed", errorCode: "unknown_review_alert_failed", replySent: false};
        }
        await recordOperationalEvent({
          eventId: `${input.eventId}-human-handoff`,
          parentEventId: input.eventId,
          opportunityId: input.opportunityId,
          phone: to,
          professional: input.professional,
          type: "human_handoff_queued",
          source: "bruna",
          at: new Date().toISOString(),
          outcome: "queued",
          ...operationalDecisionMetadata({
            decision: activeResult.decision, plan, relationship: patientRelationship,
            gateResult: "review", gateReason: "unknown_review_alert_delivered",
            model: activeResult.model, receivedAt: input.receivedAt,
          }),
        });
      }

      const pendingHoldingReply =
        pediatricReviewAcknowledgement ||
        buildUnknownHoldingReply({
          patientName: input.patientProfileName,
          introduceBruna,
          currentText: input.text,
          reviewReason: activeResult.decision.reviewReason,
          procedure:
            activeResult.decision.procedure || plan?.procedure || "",
          allowNameQuestion:
            Number(conversationAction?.replyContract?.maxQuestions) >= 1,
        });
      const holdingReply = partialAnswer
        ? `${partialAnswer.answer}${pendingHoldingReply ? `\n\n${pendingHoldingReply}` : ""}`
        : pendingHoldingReply;
      if (!holdingReply) {
        return {
          status: "awaiting_human_learning",
          errorCode: "no_contextual_holding_reply",
          replySent: false,
        };
      }
      const holdingResult = await sendInboundPatientReply({patientRelationship, replyDebounceMarkerStatus}, {
        from,
        to,
        eventId: `${input.eventId}-unknown-holding`,
        parentEventId: input.eventId,
        body: holdingReply,
        currentText: input.text,
        recentConversation: input.recentConversation,
        opportunityId: input.opportunityId,
        professional: input.professional,
        conversationAction,
      }, partialAnswer ? { beforeSendImpl: async () => {
        const current = await checkLatestInboundReply({ phone: to, eventId: input.eventId, markerStatus: replyDebounceMarkerStatus });
        if (!current.shouldProcess) return false;
        const human = await guardAutomaticReplyAgainstHumanRace({ phone: to, configuredDelayMs: 0 });
        if (!human.shouldSend) return false;
        const fresh = await getDurableConversationContext({ phone: to, opportunityId: input.opportunityId, professional: input.professional, limit: 20 });
        const receivedAt = new Date(input.receivedAt || "").getTime();
        if (fresh.status !== "completed" || !Number.isFinite(receivedAt)) return false;
        if ((fresh.turns || []).some(turn => {
          const at = new Date(turn.at || "").getTime();
          return at > receivedAt || (at === receivedAt && turn.role === "assistant");
        })) return false;
        return true;
      } } : {});
      if (["blocked_contact_preference", "deferred"].includes(holdingResult.status)) {
        return { status: holdingResult.status, errorCode: holdingResult.errorCode, replySent: false };
      }
      await recordAutomaticReplyOperationally({
        result: holdingResult,
        eventId: `${input.eventId}-unknown-holding`,
        parentEventId: input.eventId,
        opportunityId: input.opportunityId,
        phone: to,
        professional: input.professional,
        decisionTrace: operationalDecisionMetadata({
          decision: activeResult.decision,
          plan,
          relationship: patientRelationship,
          gateResult: holdingResult.status === "blocked" ? "blocked" : "passed",
          gateReason: holdingResult.errorCode || holdingResult.status,
          model: activeResult.model,
          receivedAt: input.receivedAt,
        }),
      });
      logPatientReplyResult(
        `${input.eventId}-unknown-holding`,
        to,
        holdingResult,
      );

      if (holdingResult.status === "completed") {
        for (const ruleId of partialAnswer?.knowledgeIds || []) {
          await recordBotKnowledgeUsage({ ruleId, eventId: `${input.eventId}-unknown-holding-kb-${ruleId}`,
            phone: to, question: input.text, answer: holdingResult.body || holdingReply, result: "Resposta parcial enviada" });
        }
        await appendConversationTurn({
          phone: to,
          role: "assistant",
          text: holdingReply,
          eventId: `${input.eventId}:unknown-holding`,
          source: "bruna",
        });
        return {
          status: unknownReview
            ? "awaiting_human_learning"
            : "awaiting_human_review",
          replySent: true,
        };
      }

      return {
        status: "completed_no_reply",
        errorCode: holdingResult.errorCode || holdingResult.status,
        deliveryIssue: holdingResult.deliveryIssue,
        replySent: false,
      };
    }

    if (
      !reviewAlertAlreadyQueued &&
      isReviewAlertConfigured() &&
      shouldSendReviewAlertForDecision(activeResult.decision)
    ) {
      await deliverReviewAlert(
        prepareReviewAlertInput(alertInput, {
          decision: activeResult.decision,
          plan,
        }),
      );
    }

    const semanticHumanContextContinuationApproved = Boolean(
      humanContextContinuationCandidate === true &&
        (
          (
            activeResult.decision.replyCode ===
              CONTEXT_CONTINUATION_CODE &&
            String(activeResult.decision.reviewReason || "").startsWith(
              "context_continue:",
            )
          ) ||
          (
            activeResult.decision.replyCode ===
              CONTEXT_CLARIFICATION_CODE &&
            String(activeResult.decision.reviewReason || "").startsWith(
              "context_clarification:",
            )
          )
        ),
    );
    const openAIReplyApproved =
      shouldSendOpenAIPatientReply({
        mode: "active",
        plan,
        decision: activeResult.decision,
        humanTakeoverToday,
        exactDuplicate,
        schedulingRequest,
        allowHumanContextContinuation:
          semanticHumanContextContinuationApproved,
      });

    if (!openAIReplyApproved) {
      if (activeResult.decision.route === "standard_reply") {
        await queueAiSafetyFallback(Boolean(deterministicReplyResult));
      }
      const d = activeResult.decision;
      const errorCode = d.urgent ? "urgent" : d.route !== "standard_reply" ? "route_review" :
        !d.automaticAllowed ? "automatic_veto" : d.confidence !== "high" ? "confidence_insufficient" :
        !d.suggestedReply ? "empty_draft" : schedulingRequest ? "scheduling_guard" : "approval_guard";
      return { status: "completed_no_reply", replySent: false, errorCode };
    }

    if (pendingDetails.length && !selectedDeterministicReply) {
      await queueAiSafetyFallback(true);
      return {status:"completed_no_reply",replySent:false,errorCode:"pending_details"};
    }
    if (pendingDetails.length && selectedDeterministicReply) {
      const pendingAlert = await completeReviewAlert(prepareReviewAlertInput(alertInput, {
        decision:{...activeResult.decision, route:'human_review', automaticAllowed:false,
          suggestedReply:"", reviewReason:"consultation_details_review"}, plan, pendingDetails,
      }));
      if (pendingAlert.emailStatus !== 'completed' && pendingAlert.status !== 'completed') {
        return {status:'failed', errorCode:'consultation_details_alert_failed', replySent:false};
      }
      await updateConversationSemanticState({phone:to, basedOnEventId:input.eventId,
        semanticState:{...activeResult.decision.conversationState, owner:'human_team',
          unresolvedQuestions:pendingDetails, nextExpectedAction:'Confirmar os detalhes de atendimento solicitados'}});
    }

    let patientBody = activeResult.decision.suggestedReply;
    let selectedCopy = timeoutCopy ? timeoutCopy.decision : semanticConfirmedDeterministicReply ? deterministicReplyResult.decision : undefined;
    const patientAction = buildSemanticReplyConversationAction(conversationAction, activeResult.decision, {
      deterministicReplyConfirmed: selectedDeterministicReply,
      hasPendingHumanObligation,
    });
    // Never send an unconfirmed schedule paraphrase or a stale date from
    // the pre-read. A changed calendar goes to the team, without a booking.
    if (verifiedFirstVisit) {
      const fresh = verifiedFirstVisit.offer && await getAvailableAppointmentSlots("amanda").catch(() => null);
      if (!selectedDeterministicReply || replyKind !== "appointment_preference" ||
          patientBody !== verifiedFirstVisit.body ||
          (verifiedFirstVisit.offer && (!fresh?.ok || buildLiveConsultationOffer(fresh.slots, verifiedFirstVisit.when) !== verifiedFirstVisit.offer))) {
        if (!reviewAlertAlreadyQueued && isReviewAlertConfigured()) {
          await completeReviewAlert(prepareReviewAlertInput(alertInput, {plan,
            preference:requestedWindow(input.text),decision:{route:"human_review", reviewReason:"verify_appointment_window"}}));
        }
        return {status:"reviewed",replySent:false,errorCode:"verify_appointment_window"};
      }
      if (verifiedFirstVisit.offer) {
        patientAction.replyContract = {...patientAction.replyContract, allowCta:true, maxQuestions:1};
        selectedCopy = {...selectedCopy, liveOffer:verifiedFirstVisit.offer};
      }
    }
    const directBookingOffer = !verifiedFirstVisit && selectedDeterministicReply && replyKind === "appointment_preference" &&
      (explicitBookingAddition(input.text) || asksAmandaConsultationHours(input.text) ||
        /^(?:(?:eu )?(?:quero|queria|gostaria de) (?:agendar|marcar))(?: (?:uma |a )?(?:consulta|avaliação))?[.?! ]*$/iu.test(input.text.trim())) &&
      !unansweredPatientBlock.multipleRequests &&
      !hasAppointmentPreferenceInConversation(input.text, input.recentConversation) &&
      latestConsultationModality(input.text, input.recentConversation) !== "remote";
    if (!verifiedFirstVisit && !timeoutCopy && input.professional === "amanda" &&
        (conversationAction?.replyContract?.offerLiveConsultationSlots || directBookingOffer) &&
        !hasPendingHumanObligation && !humanTakeoverToday && !humanContextContinuationCandidate &&
        activeResult.decision.route === "standard_reply" && !activeResult.decision.urgent &&
        !["appointment_scheduled", "consultation_completed", "surgical_planning", "active_postop"].includes(patientRelationship?.state)) {
      const explainingConsultation = conversationAction.replyContract.acceptedConsultationExplanation ||
        (consultationInformationRequest && /^(?:como (?:funciona|é) (?:a |uma )?(?:consulta|avaliação))[?!.\s]*$/i.test(input.text.trim()));
      const explanation = directBookingOffer ? patientBody.split("Quais dias da semana")[0].trim()
        : explainingConsultation ? consultationPlanningReply(plan.procedure) : patientBody.replace(/(?:^|(?<=[.!?])\s+|\n+)(?:se quiser,? posso|posso|quer que eu) (?:verificar|conferir|ver) [^.!?]*(?:horários|disponibilidade)[^.!?]*[.!?]?\s*$/i, "").trim();
      if (directBookingOffer || (explanation && !explanation.includes("?"))) {
        const availability = await getAvailableAppointmentSlots("amanda").catch(() => null);
        const preference = (input.recentConversation || []).filter(turn => turn.role === "user").slice(-4)
          .map(turn => turn.text).concat(input.text).join(" ");
        const offer = availability?.ok && buildLiveConsultationOffer(availability.slots, preference);
        if (offer) {
          patientAction.replyContract = {...patientAction.replyContract, allowCta: true, maxQuestions: 1};
          patientBody = [explanation, offer].filter(Boolean).join("\n\n");
          const sameScope = selectedCopy?.professional === "amanda" && (selectedCopy.procedure || "") === (input.procedure || "");
          selectedCopy = {professional:"amanda", procedure:input.procedure, liveOffer:offer,
            suggestedReply:directBookingOffer ? patientBody : explainingConsultation ? explanation : sameScope ? selectedCopy.suggestedReply : ""};
        } else if (explainingConsultation) {
          patientBody = explanation + " Posso verificar outras opções de horário com a equipe.";
          selectedCopy = {professional:"amanda", procedure:input.procedure, suggestedReply:patientBody};
        }
      }
    }
    const replyResult = await sendInboundPatientReply({patientRelationship, replyDebounceMarkerStatus}, {
      from, to, eventId: input.eventId, body: patientBody,
      currentText: input.text, recentConversation: input.recentConversation,
      opportunityId: input.opportunityId, professional: input.professional,
      conversationAction: patientAction,
      procedure: input.procedure, patientRelationship, selectedCopy, requireExactBody: Boolean(timeoutCopy),
      allowApprovedCopyFallback: selectedDeterministicReply && !hasPendingHumanObligation,
    }, (timeoutCopy || backgroundReply) ? {beforeSendImpl: async () => {
      const latest = await checkLatestInboundReply({phone:to,eventId:input.eventId,markerStatus:replyDebounceMarkerStatus});
      if (latest.status !== "completed") throw new Error("inbound_marker_unavailable");
      return latest.shouldProcess && await confirmNoHumanControl(to);
    }} : {});
    if (["blocked_contact_preference", "deferred"].includes(replyResult.status)) {
      return { status: replyResult.status, errorCode: replyResult.errorCode, replySent: false };
    }
    if (timeoutCopy) writeOperationalLog({source:"approved_price_timeout",category:"reply_control",
      reason:"delivery_result",sourceId:input.eventId,fields:{status:replyResult.status}});
    const observer = observeAcceptedReply(writerTask && !selectedDeterministicReply ? () => writerTask(input.eventId) : undefined,
      replyResult, semanticResult.decision?.suggestedReply, () => writeOperationalLog({
        source:"bruna_writer_shadow",category:"ai_usage",reason:"observer_failed",sourceId:input.eventId
      }));
    await Promise.all([observer, recordAutomaticReplyOperationally({
      result: replyResult,
      eventId: input.eventId,
      parentEventId: input.eventId,
      opportunityId: input.opportunityId,
      phone: to,
      professional: input.professional,
      decisionTrace: operationalDecisionMetadata({
        decision: activeResult.decision,
        plan,
        relationship: patientRelationship,
        gateResult: replyResult.status === "blocked" ? "blocked" : "passed",
        gateReason: replyResult.errorCode || replyResult.status,
        model: activeResult.model,
        receivedAt: input.receivedAt,
      }),
    })]);
    logPatientReplyResult(input.eventId, to, replyResult);

    if (
      replyResult.status === "blocked" &&
      !reviewAlertAlreadyQueued &&
      isReviewAlertConfigured()
    ) {
      await completeReviewAlert(
        prepareReviewAlertInput(alertInput, {
          decision: {
            route: "human_review",
            automaticAllowed: false,
            suggestedReply: "",
            reviewReason: `outbound_guard:${replyResult.errorCode || "blocked"}`,
          },
          plan,
        }),
      );
    }

    if (replyResult.status === "completed") {
      const deliveredReplyBody =
        String(replyResult.body || "").trim() || patientBody;
      if (isKnowledgeDecision(activeResult.decision)) {
        await recordBotKnowledgeUsage({ ruleId: knowledgeRuleId(activeResult.decision), eventId: `${input.eventId}-knowledge`,
          phone: to, question: input.text, answer: deliveredReplyBody, result: "Enviada" });
      }
      const memoryResult = await appendConversationTurn({
        phone: to,
        role: "assistant",
        text: deliveredReplyBody,
        eventId: `${input.eventId}:bruna`,
        source: "bruna",
      });

      writeOperationalLog({
        source: "conversation_memory_reply",
        category: "conversation_memory",
        reason: "reply_recorded",
        sourceId: input.eventId,
        fields: {
          status: memoryResult.status,
        },
      });

      if (semanticHumanContextContinuationApproved) {
        const resumeResult = await markBrunaResumed({
          phone: to,
          expectedHumanGeneration: humanResumeGeneration,
        });
        writeOperationalLog({
          source: "semantic_context_continuation_resume",
          category: "reply_control",
          reason:
            resumeResult.status === "completed"
              ? "bruna_resumed"
              : resumeResult.reason || resumeResult.status,
          sourceId: input.eventId,
          fields: {
            status: resumeResult.status,
          },
        });
      }
    }

    if (replyResult.status === "completed") {
      return {
        status: "completed",
        replySent: true,
        replyKind,
        deliveryStatus: replyResult.status,
      };
    }

    if (["duplicate", "blocked", "superseded"].includes(replyResult.status)) {
      return {
        status: "completed_no_reply",
        errorCode: replyResult.errorCode || replyResult.status,
        deliveryIssue: replyResult.deliveryIssue,
        replySent: false,
        replyKind,
        deliveryStatus: replyResult.status,
      };
    }

    return {
      status: "failed",
      deliveryIssue: replyResult.deliveryIssue,
      errorCode: replyResult.errorCode || "patient_reply_failed",
      replySent: false,
      replyKind,
      deliveryStatus: replyResult.status,
    };
  } catch {
    writeOperationalLog({
      source: "openai_active_failed",
      category: "openai_execution",
      reason: "request_failed",
      sourceId: input.eventId,
      fields: {
        httpStatus: null,
        errorCode: "request_failed",
      },
    });
    return {
      status: "failed",
      errorCode: "request_failed",
      replySent: false,
    };
  }
}

async function lookupPatientRelationship(
  phone,
  professional = "",
  includeIdentity = false,
) {
  if (!phone) {
    return deliveryResult(false, null, "missing_phone");
  }

  const result = await deliverSheetsAction(
    "get_patient_relationship",
    { patient: { phone, professional, includeIdentity } },
  );

  if (!result.ok) return result;

  return deliveryResult(true, result.httpStatus, "none", {
    relationship: result.responseData?.relationship || null,
  });
}

export async function guardAutomaticContactPreference(
  {
    phone,
    fallbackRelationship = null,
  },
  {
    lookupPatientRelationshipImpl = lookupPatientRelationship,
  } = {},
) {
  // A prior refusal is sufficient to stop. A prior permission can be revoked.
  if (blocksAutomatedPatientMessages(fallbackRelationship)) {
    return {
      shouldSend: false,
      status: "blocked_contact_preference",
      errorCode: "contact_preference_no_bot",
      relationship: fallbackRelationship,
      lookupStatus: "reused_append_lead",
    };
  }
  let lookup;
  try {
    lookup = await lookupPatientRelationshipImpl(phone);
  } catch {
    lookup = { ok: false, errorCode: "request_failed" };
  }
  const relationship = lookup?.relationship ?? null;
  // Honor an explicit refusal even when the rest of the preference record is incomplete.
  if (lookup?.ok === true && blocksAutomatedPatientMessages(relationship)) {
    return {
      shouldSend: false,
      status: "blocked_contact_preference",
      errorCode: "contact_preference_no_bot",
      relationship,
      lookupStatus: "completed",
    };
  }
  if (lookup?.ok !== true || !hasVerifiedContactPreference(relationship)) {
    return {
      shouldSend: false,
      status: "blocked",
      errorCode: "contact_preference_unavailable",
      relationship: null,
      lookupStatus: lookup?.errorCode && lookup.errorCode !== "none" ? lookup.errorCode : "unverified",
    };
  }
  return {
    shouldSend: true,
    status: "allowed",
    relationship,
    lookupStatus: "completed",
  };
}

function sendInboundPatientReply({patientRelationship, replyDebounceMarkerStatus}, args, deps = {}) {
  // A patient or the team can write during the Sheets read. Keep the stricter
  // checks already provided by the background and partial-answer paths.
  const stillCurrent = async () => {
    const latest = await checkLatestInboundReply({
      phone: args.to,
      eventId: args.parentEventId ?? args.eventId,
      markerStatus: replyDebounceMarkerStatus,
    });
    if (!latest.shouldProcess) return false;
    if (latest.status === "failed") throw new Error("inbound_marker_unavailable");
    if (latest.status === "completed") {
      if (await confirmNoHumanControl(args.to)) return true;
      return (await getHumanResumeControl(args.to))?.status === "bruna_resumed";
    }
    // Local development can operate without durable inbound markers.
    if (process.env.NETLIFY === "true" || process.env.CONTEXT) throw new Error("inbound_marker_unavailable");
    const control = await getHumanResumeControl(args.to);
    return !control || control.status === "bruna_resumed";
  };
  return sendControlledPatientReply(args, {
    beforeSendImpl: deps.beforeSendImpl ?? stillCurrent,
    checkContactPreferenceImpl: () => guardAutomaticContactPreference({
      phone: args.to, fallbackRelationship: patientRelationship,
    }),
  });
}

async function sendAppointmentEmailNotification(
  input,
  { deliverSheetsActionImpl = deliverSheetsAction } = {},
) {
  const result = await deliverSheetsActionImpl(
    "send_review_alert_email",
    {
      alert: {
        eventId: String(input.eventId || ""),
        patientName: String(input.patientName || ""),
        patientPhone: String(input.patientPhone || ""),
        messageText: String(input.messageText || ""),
      },
    },
  );

  writeOperationalLog({
    source: "appointment_email_notification",
    category: "appointment_notification",
    reason: result.ok ? "completed" : "failed",
    sourceId: input.eventId,
    fields: {
      status: result.ok ? "completed" : "failed",
      errorCode: result.errorCode,
    },
  });
  return result;
}

function appointmentEmailBody({
  heading,
  appointment,
  detail,
  reviewUrl,
}) {
  return [
    heading,
    `Data: ${appointment.scheduledDate || "não identificada — completar na planilha"}`,
    `Horário: ${appointment.scheduledTime || "não identificado — completar na planilha"}`,
    `Profissional: ${appointment.professional || "Dra. Amanda"}`,
    detail,
    reviewUrl
      ? [
          "",
          "Revise o caso e confirme com segurança neste link:",
          reviewUrl,
          "",
          "A agenda só será alterada depois de clicar em Confirmar agendamento.",
        ].join("\n")
      : "",
  ]
    .filter(Boolean)
    .join("\n");
}

function enrichPricePlanFromPatientRelationship(
  plan,
  relationship,
  recentConversation = [],
) {
  if (
    !plan ||
    plan.procedure ||
    ![
      "price_initial_information",
      "surgical_price_review",
      "price_without_confirmed_procedure",
      "price_range_without_confirmed_procedure",
    ].includes(plan.reason)
  ) {
    return plan;
  }

  const procedureTopic = String(
    relationship?.procedureTopic || "",
  ).trim();
  if (!procedureTopic) return plan;

  const contextPlan = planAutomation({
    text: procedureTopic,
    messageType: "text",
    reference: "",
    platform: "WhatsApp direto",
  });
  if (!contextPlan.procedure) return plan;

  if (
    [
      "price_initial_information",
      "surgical_price_review",
      "price_without_confirmed_procedure",
    ].includes(plan.reason)
  ) {
    const automaticPrice = isAutomaticSurgicalPriceProcedure(contextPlan.procedure);
    return resolveSurgicalPricePlan({
      ...plan,
      route: automaticPrice ? "standard_reply" : "human_review",
      reason: automaticPrice
        ? "price_initial_information"
        : "surgical_price_review",
      professional: plan.professional || "amanda",
      procedure: contextPlan.procedure,
      automaticAllowed: automaticPrice,
    }, recentConversation);
  }

  const directLiftingRange =
    ["lifting_facial", "lifting_cervical"].includes(
      contextPlan.procedure,
    );
  const directOtoplastyRange = contextPlan.procedure === "otoplastia";

  return {
    ...plan,
    route: directLiftingRange || directOtoplastyRange
      ? "standard_reply"
      : "human_review",
    reason: directLiftingRange
      ? "lifting_price_range_direct"
      : directOtoplastyRange
        ? "otoplasty_price_range_direct"
      : "surgical_price_range_review",
    professional: plan.professional || "amanda",
    procedure: contextPlan.procedure,
    automaticAllowed: directLiftingRange || directOtoplastyRange,
  };
}

export async function completeManualAppointmentDetection(
  {
    eventId,
    messageId,
    patientName,
    patientPhone,
    detection,
  },
  {
    deliverSheetsActionImpl = deliverSheetsAction,
    sendAppointmentEmailImpl = sendAppointmentEmailNotification,
    createAppointmentReviewImpl = createAppointmentReview,
    buildAppointmentReviewUrlImpl = buildAppointmentReviewUrl,
    lookupPatientRelationshipImpl = lookupPatientRelationship,
  } = {},
) {
  if (!detection) {
    return { status: "not_detected", reserved: false };
  }

  const {
    confidence,
    patientName: detectedPatientName,
    ...appointment
  } = detection;
  const explicitPatientName = usableKnownPatientName(
    detectedPatientName,
  );
  let knownPatientName = "";
  if (!explicitPatientName && patientPhone) {
    try {
      const lookup = await lookupPatientRelationshipImpl(
        patientPhone,
        /\bdaniel\b/i.test(String(appointment.professional || ""))
          ? "daniel"
          : /\bamanda\b/i.test(String(appointment.professional || ""))
            ? "amanda"
            : "",
        true,
      );
      knownPatientName = usableKnownPatientName(
        lookup?.relationship?.patientName,
      );
    } catch {
      knownPatientName = "";
    }
  }
  const resolvedPatientName = String(
    explicitPatientName ||
      knownPatientName ||
      usableKnownPatientName(usableProfileName(patientName)) ||
      "",
  ).trim();
  const appointmentId = `manual-${String(messageId || eventId)}`;
  const appointmentPayload = {
    ...appointment,
    appointmentId,
    eventId: String(eventId || ""),
    phone: patientPhone,
    name: resolvedPatientName,
  };

  if (confidence === "confirmed_partial") {
    const missingFields = Array.isArray(appointment.missingFields)
      ? appointment.missingFields
      : [];
    const missingLabel = missingFields.includes("scheduledTime")
      ? "horário"
      : "data";
    await sendAppointmentEmailImpl(
      {
        eventId: `${eventId}-manual-booking-incomplete-email`,
        patientName: resolvedPatientName,
        patientPhone,
        messageText: appointmentEmailBody({
          heading:
            "AGENDAMENTO MANUAL INCOMPLETO — AÇÃO HUMANA NECESSÁRIA",
          appointment: appointmentPayload,
          detail:
            `O ${missingLabel} não apareceu de forma inequívoca. ` +
            "Nenhuma linha foi criada em Consultas e nenhum evento foi adicionado à agenda. Confirme os dados completos com a paciente e envie a confirmação final.",
        }),
      },
      { deliverSheetsActionImpl },
    );

    return {
      status: "review_required",
      reserved: false,
      recorded: false,
      appointmentId,
      errorCode: "appointment_data_incomplete",
    };
  }

  if (confidence === "confirmed") {
    let reservation = await deliverSheetsActionImpl(
      "reserve_appointment_slot",
      {
        appointment: {
          ...appointmentPayload,
          humanConfirmed: true,
        },
      },
    );
    if (!reservation.ok && reservation.errorCode === "timeout") {
      const readback = await deliverSheetsActionImpl(
        "get_appointment",
        { appointment: { appointmentId } },
      );
      if (
        readback.ok &&
        readback.responseData?.found === true &&
        readback.responseData?.complete === true &&
        readback.responseData?.calendarSynced === true
      ) {
        reservation = {
          ok: true,
          errorCode: "none",
          responseData: {
            ok: true,
            reserved: true,
            duplicate: true,
            recoveredAfterTimeout: true,
            appointmentId,
            room: readback.responseData.room || "",
            roomConflict:
              readback.responseData.roomConflict === true,
          },
        };
      }
    }

    const duplicate = reservation.responseData?.duplicate === true;
    const roomConflict =
      reservation.responseData?.roomConflict === true;
    const blockingAmandaRoomConflict =
      roomConflict &&
      /\bamanda\b/i.test(String(appointmentPayload.professional || ""));
    const reserved =
      reservation.ok &&
      reservation.responseData?.reserved === true &&
      !blockingAmandaRoomConflict;

    if (roomConflict && !duplicate && !blockingAmandaRoomConflict) {
      await sendAppointmentEmailImpl(
        {
          eventId: `${eventId}-manual-booking-email`,
          patientName: resolvedPatientName,
          patientPhone,
          messageText: appointmentEmailBody({
            heading:
              "CONFLITO NA SALA 1 — AGENDAMENTO HUMANO REGISTRADO",
            appointment: appointmentPayload,
            detail:
              "A consulta humana foi registrada e adicionada à Sala 1, mas já havia outro compromisso no mesmo intervalo. Conferir a agenda para evitar atendimento simultâneo.",
          }),
        },
        { deliverSheetsActionImpl },
      );
    }

    if (!reserved) {
      await sendAppointmentEmailImpl(
        {
          eventId: `${eventId}-manual-booking-email`,
          patientName: resolvedPatientName,
          patientPhone,
          messageText: appointmentEmailBody({
            heading:
              "CONFIRMAÇÃO MANUAL DETECTADA — REVISÃO NECESSÁRIA",
            appointment: appointmentPayload,
            detail:
              blockingAmandaRoomConflict
                ? "Já existe outro compromisso na Sala 1 no mesmo intervalo. O novo agendamento não foi confirmado; ajuste o horário antes de concluir."
                : `O sistema não conseguiu concluir o registro operacional. Motivo: ${reservation.responseData?.calendarError || reservation.errorCode || "registration_failed"}.`,
          }),
        },
        { deliverSheetsActionImpl },
      );
    }

    return {
      status: reserved
        ? roomConflict
          ? "completed_with_room_conflict"
          : "completed"
        : "review_required",
      reserved,
      recorded:
        reserved || reservation.responseData?.recorded === true,
      duplicate,
      roomConflict,
      recoveredAfterTimeout:
        reservation.responseData?.recoveredAfterTimeout === true,
      appointmentId:
        reservation.responseData?.appointmentId ||
        appointmentId,
      errorCode: reserved
        ? "none"
        : blockingAmandaRoomConflict
          ? "room_not_available"
          : reservation.responseData?.calendarError ||
          reservation.errorCode ||
          "registration_failed",
    };
  }

  let review = null;
  try {
    review = await createAppointmentReviewImpl(appointmentPayload);
  } catch {
    review = { ok: false, errorCode: "review_store_failed" };
  }
  const reviewUrl = review?.ok
    ? buildAppointmentReviewUrlImpl(review)
    : "";
  await sendAppointmentEmailImpl(
    {
      eventId: `${eventId}-possible-booking-email`,
      patientName: resolvedPatientName,
      patientPhone,
      messageText: appointmentEmailBody({
        heading: "POSSÍVEL AGENDAMENTO MANUAL — CONFIRME",
        appointment: appointmentPayload,
        detail:
          "A conversa parece indicar um agendamento, mas não foi segura o bastante para alterar a agenda automaticamente.",
        reviewUrl,
      }),
    },
    { deliverSheetsActionImpl },
  );

  return {
    status: review?.ok ? "approval_requested" : "review_store_failed",
    reserved: false,
    reviewCreated: review?.ok === true,
    errorCode: review?.errorCode || "none",
  };
}

async function sendCurrentInboundReply({
  canonicalReply,
  clinicIdentity = false,
  from,
  to,
  eventId,
  revisionEventId = eventId,
  body,
  currentText,
  recentConversation,
  conversationAction,
  replyDebounceMarkerStatus,
  patientRelationship,
  opportunityId = "",
  professional = "",
  replyKind = "deterministic",
  replyFamily = "",
}) {
  const debounceResult = await waitForLatestInboundReply({
    phone: to,
    eventId: revisionEventId,
    markerStatus: replyDebounceMarkerStatus,
    configuredDelayMs:
      replyKind === "media"
        ? process.env.WHATSAPP_REPLY_DEBOUNCE_MEDIA_MS
        : process.env.WHATSAPP_REPLY_DEBOUNCE_DETERMINISTIC_MS,
    replyKind,
    messageText: currentText,
  });

  if (!debounceResult.shouldProcess) {
    return {
      status: "superseded",
      errorCode: "newer_patient_message",
    };
  }

  const finalHumanGuard =
    await guardAutomaticReplyAgainstHumanRace({
      phone: to,
      configuredDelayMs:
        process.env.WHATSAPP_HUMAN_REPLY_GUARD_MS,
    });
  if (!finalHumanGuard.shouldSend) {
    return {
      status: "superseded",
      errorCode: "human_reply_detected",
    };
  }

  let replyFamilyClaim = null;
  if (replyFamily) {
    replyFamilyClaim = await claimPatientReplySlot({
      phone: to,
      family: replyFamily,
      eventId,
    });
    if (replyFamilyClaim.status === "suppressed") {
      return {
        status: "duplicate",
        errorCode: replyFamilyClaim.reason,
      };
    }
    if (replyFamilyClaim.status !== "claimed") {
      return {
        status: "blocked",
        errorCode: "reply_family_claim_unavailable",
      };
    }
  }

  let result;
  try {
    result = await sendInboundPatientReply({patientRelationship, replyDebounceMarkerStatus}, {
      from,
      to,
      eventId,
      parentEventId: revisionEventId,
      selectedCopy: canonicalReply ? {suggestedReply:canonicalReply,professional,procedure:"",scope:clinicIdentity ? "clinic_identity" : undefined} : undefined,
      body,
      currentText,
      recentConversation,
      opportunityId,
      professional,
      conversationAction,
    });
  } catch (error) {
    if (replyFamilyClaim) {
      await releasePatientReplySlot(replyFamilyClaim);
    }
    throw error;
  }
  if (replyFamilyClaim) {
    if (["completed", "duplicate"].includes(result.status)) {
      await completePatientReplySlot(replyFamilyClaim);
    } else {
      await releasePatientReplySlot(replyFamilyClaim);
    }
  }
  await recordAutomaticReplyOperationally({
    result,
    eventId,
    parentEventId: revisionEventId,
    opportunityId,
    phone: to,
    professional,
  });
  return result;
}

export function humanControlActiveToday(control, now = new Date()) {
  if (!["human_active", "waiting_human"].includes(control?.status)) return false;
  const at = Date.parse(control.lastHumanAt);
  if (!Number.isFinite(at)) return false;
  const day = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo" });
  return day.format(at) === day.format(now);
}

export async function handleYCloudWebhook(
  request,
  context,
  {
    resolveAttributionImpl = resolveAttributionJourney,
    readConversationTurnsImpl = readConversationTurns,
    getExternalProfessionalContextImpl = getExternalProfessionalContext,
    readOutboundReplyStatusImpl = readOutboundReplyStatus,
    refreshInboundReplyContextImpl = refreshInboundReplyContext,
    registerInboundRecoveryImpl = registerInboundRecovery,
    ensureCareAlertImpl = ensureCareAlert,
    appendConversationTurnImpl = appendConversationTurn,
    markLatestInboundForReplyImpl = markLatestInboundForReply,
    dispatchInboundRecoveryImpl = dispatchInboundRecovery,
    transcribeYCloudAudioImpl = transcribeYCloudAudio,
    markHumanTakeoverImpl = markHumanTakeover,
    getHumanResumeControlImpl = getHumanResumeControl,
    scheduleMorningImpl = scheduleHumanResume,
    queueConversationArchiveImpl = queueConversationArchive,
  } = {},
) {
  const webhookSecret = process.env.YCLOUD_WEBHOOK_SECRET;
  const automationMode = normalizeAutomationMode(
    process.env.WHATSAPP_AUTOMATION_MODE,
  );
  const durableRetry =
    request.headers.get("X-LIV-Durable-Retry") === "1";
  const backgroundEnabled = isInboundBackgroundEnabled(process.env);
  // Only the in-process worker can select the extended Sheets budget. Provider
  // headers are not execution context and cannot bypass durable intake.
  const backgroundExecution = backgroundEnabled && context?.livInboundBackground === true;
  const backgroundIntake = backgroundEnabled && !backgroundExecution;

  if (request.method === "GET") {
    return json({
      ok: true,
      service: "ycloud-webhook",
      ...BRUNA_RUNTIME_VERSION,
      guidelinesMode: ACTIVE_GUIDELINES_MODE,
      factCatalogStage: capabilityMode("factCatalog", automationMode),
      writerStage: capabilityMode("writerStage", automationMode),
      claimVerifierStage: capabilityMode("claimVerifier", automationMode),
      apiKeyConfigured: Boolean(process.env.YCLOUD_API_KEY),
      signatureProtection: webhookSecret ? "active" : "setup_pending",
      sheetsWebhookConfigured: Boolean(
        process.env.GOOGLE_SHEETS_WEBHOOK_URL,
      ),
      sheetsSecretConfigured: Boolean(
        process.env.GOOGLE_SHEETS_WEBHOOK_SECRET,
      ),
      openAIConfigured: Boolean(process.env.OPENAI_API_KEY),
      audioTranscription: audioTranscriptionEnabled() ? "enabled" : "disabled",
      conversationArchive: process.env.WHATSAPP_CONVERSATION_ARCHIVE_ENABLED === "true" ? "enabled" : "disabled",
      reviewAlertConfigured: isReviewAlertConfigured(),
      appointmentReviewEnabled: isAppointmentAlertEnabled(),
      automationMode,
      conversionExperience:
        isBrunaConversionExperienceEnabled(process.env)
          ? BRUNA_CONVERSION_EXPERIENCE_VERSION
          : "off",
      processingMode: backgroundEnabled
        ? "durable_background_intake" : "direct_with_background_completion",
      humanTextEchoMode: backgroundEnabled ? "durable_after_pause" : "direct",
      contactPreferencesGuard: "active",
      internalPhoneExclusionConfigured:
        hasConfiguredInternalTeamPhones(),
      leadDeliveryRetry: "single_idempotent_transient",
      leadDeliveryFallback: "acquisition_only",
      leadFailureEmailAlert: "required_after_retries",
      messageCostObservability: "delivered_event_idempotent",
    });
  }

  if (request.method !== "POST") {
    return json({ ok: false, error: "method_not_allowed" }, 405);
  }

  if (!webhookSecret) {
    writeOperationalLog({
      source: "ycloud_webhook_intake",
      category: "webhook_intake",
      reason: "configuration_missing",
      fields: {
        method: request.method,
        deployMode: process.env.CONTEXT || null,
      },
    });
    return json(
      { received: false, error: "webhook_not_configured" },
      503,
    );
  }

  const rawBody = await request.text();

  if (
    !verifyYCloudSignature(
      rawBody,
      request.headers.get("YCloud-Signature"),
      webhookSecret,
    )
  ) {
    writeOperationalLog({
      source: "ycloud_webhook_intake",
      category: "webhook_intake",
      reason: "invalid_signature",
      fields: {
        method: request.method,
        deployMode: process.env.CONTEXT || null,
      },
    });
    return json({ ok: false, error: "invalid_signature" }, 401);
  }

  let payload;

  try {
    payload = JSON.parse(rawBody);
  } catch {
    writeOperationalLog({
      source: "ycloud_webhook_intake",
      category: "webhook_intake",
      reason: "invalid_json",
      fields: {
        method: request.method,
        deployMode: process.env.CONTEXT || null,
      },
    });
    return json({ ok: false, error: "invalid_json" }, 400);
  }

  // Only an authenticated, in-process job can skip the already committed
  // intake. Bind its frozen appointment decision to the signed message.
  const replayEcho = context?.livInboundBackground === true && context.livHumanEcho;
  if (replayEcho) {
    const echo = payload.whatsappMessage || {};
    if (payload.type !== "whatsapp.smb.message.echoes" || echo.type !== "text" ||
        context.livHumanEchoKey !== humanEchoKey(normalizePhone(echo.to), String(echo.wamid || echo.id || payload.id))) {
      return json({ received: false, error: "echo_identity_mismatch" }, 409);
    }
  }
  let archiveHumanControl = null;
  if (!replayEcho && archiveEnabled(process.env) && payload.type === "whatsapp.smb.message.echoes") {
    const echo = payload.whatsappMessage || {}, phone = normalizePhone(echo.to);
    if (phone && !isInternalTeamPhone(phone) && !isWhatsAppBusinessAutomaticGreeting(echo)) {
      archiveHumanControl = await markHumanTakeoverImpl({ phone, eventId: String(payload.id || echo.id || echo.wamid || ""),
        at: String(echo.sendTime || echo.createTime || payload.createTime || "") });
    }
  }
  const archiveCapture = replayEcho ? { status: "already_queued" }
    : await queueConversationArchiveImpl(archiveRecordFromEnvelope(payload));
  if (archiveCapture.status === "failed") return json({ received: false, error: archiveCapture.errorCode }, 503);

  if (payload.type === "whatsapp.message.updated") {
    const normalized = normalizeYCloudMessageUpdated(payload);
    if (!normalized.ok) {
      writeOperationalLog({
        source: "ycloud_message_status",
        category: "message_cost_observability",
        reason: normalized.error,
        fields: {
          eventType: payload.type,
          deployMode: process.env.CONTEXT || null,
        },
      });
      return json({
        received: true,
        ignored: true,
        ignoreReason: normalized.error,
      });
    }

    const statusSync = await deliverSheetsAction(
      "record_ycloud_message_status",
      { messageStatus: normalized.messageStatus },
    );

    writeOperationalLog({
      source: "ycloud_message_status",
      category: "message_cost_observability",
      reason: statusSync.ok ? "recorded" : "delivery_failed",
      sourceId: normalized.messageStatus.providerMessageKey,
      fields: {
        eventType: payload.type,
        status: normalized.messageStatus.status,
        pricingCategory: normalized.messageStatus.pricingCategory,
        finalPrice: normalized.messageStatus.finalPrice,
        purpose: normalized.messageStatus.purpose,
        downstreamStatus: statusSync.httpStatus,
        downstreamError: statusSync.errorCode,
      },
    });

    if (!statusSync.ok) {
      return json({
        received: false,
        error: "message_status_delivery_failed",
        downstreamStatus: statusSync.httpStatus,
        downstreamError: statusSync.errorCode,
      }, 502);
    }

    const status = normalized.messageStatus;
    if (status.status === "failed" && status.purpose === "patient_reply" &&
        !["read","delivered"].includes(statusSync.responseData?.effectiveStatus)) {
      // Replaying this callback retries the internal receipt, never the patient.
      const email = await sendReviewAlertEmailCopy(deliveryReviewInput({
        eventId: hashYCloudIdentifier(status.externalId.slice("liv-reply-".length), "delivery-review"),
        phone: normalizePhone(payload.whatsappMessage.to), issue:"provider_rejected",
      }));
      if (email.status !== "completed") return json({received:false, messageStatusRecorded:true,
        error:"late_delivery_review_unconfirmed"},502);
    }
    return json({
      received: true,
      messageStatusRecorded: true,
      inserted: statusSync.responseData?.inserted === true,
      updated: statusSync.responseData?.updated === true,
      duplicate: statusSync.responseData?.duplicate === true,
    });
  }

  if (
    [
      "whatsapp.template.category_updated",
      "whatsapp.template.quality_updated",
      "whatsapp.template.reviewed",
    ].includes(payload.type)
  ) {
    const normalized = normalizeYCloudTemplateEvent(payload);
    if (!normalized.ok) {
      writeOperationalLog({
        source: "ycloud_template_event",
        category: "template_governance",
        reason: normalized.error,
        fields: { eventType: payload.type },
      });
      return json({
        received: true,
        ignored: true,
        ignoreReason: normalized.error,
      });
    }

    const templateSync = await deliverSheetsAction(
      "record_ycloud_template_event",
      { templateEvent: normalized.templateEvent },
    );

    writeOperationalLog({
      source: "ycloud_template_event",
      category: "template_governance",
      reason: templateSync.ok ? "recorded" : "delivery_failed",
      sourceId: normalized.templateEvent.eventKey,
      fields: {
        eventType: payload.type,
        templateStatus: normalized.templateEvent.status,
        qualityRating: normalized.templateEvent.qualityRating,
        actionRequired: normalized.templateEvent.actionRequired,
        downstreamStatus: templateSync.httpStatus,
        downstreamError: templateSync.errorCode,
      },
    });

    if (!templateSync.ok) {
      return json({
        received: false,
        error: "template_event_delivery_failed",
        downstreamStatus: templateSync.httpStatus,
        downstreamError: templateSync.errorCode,
      }, 502);
    }

    return json({
      received: true,
      templateEventRecorded: true,
      inserted: templateSync.responseData?.inserted === true,
      duplicate: templateSync.responseData?.duplicate === true,
    });
  }

  if (payload.type === "whatsapp.smb.message.echoes") {
    const echo = payload.whatsappMessage || {};
    const patientPhone = normalizePhone(echo.to);
    const eventId = payload.id || echo.id || echo.wamid;
    const messageId = echo.wamid || echo.id || eventId;

    if (!patientPhone) {
      return json({ received: false, error: "invalid_phone" }, 400);
    }

    if (isInternalTeamPhone(patientPhone)) {
      return json({
        received: true,
        ignored: true,
        ignoreReason: "internal_team_phone",
        leadRecorded: false,
        appointmentReserved: false,
        aiShadowQueued: false,
        aiActiveQueued: false,
      });
    }

    if (!replayEcho) await rememberBusinessNumber(echo.from);

    if (!eventId || !messageId) {
      return json({ received: false, error: "missing_event_id" }, 400);
    }

    if (isWhatsAppBusinessAutomaticGreeting(echo)) {
      writeOperationalLog({
        source: "ycloud_automatic_greeting_ignored",
        category: "inbound_control",
        reason: "automatic_greeting_ignored",
        sourceId: eventId,
        fields: {
          eventType: payload.type,
        },
      });

      return json({
        received: true,
        ignored: true,
        ignoreReason: "whatsapp_business_automatic_greeting",
      });
    }

    let echoText = String(echo.text?.body || "");
    const echoAt = String(
      echo.sendTime || echo.createTime || payload.createTime || "",
    );
    const humanAudio = String(echo.type || "").toLowerCase() === "audio" && audioTranscriptionEnabled();
    let humanResumeControl = archiveHumanControl;
    if (humanAudio) {
      // Pause before the potentially slow transcription. Audio cannot create
      // appointments, learn clinic policy or change professional ownership.
      if (!humanResumeControl) humanResumeControl = await markHumanTakeoverImpl({ phone: patientPhone, eventId: String(eventId), at: echoAt });
      const transcript = await transcribeYCloudAudioImpl(echo, { eventId: String(eventId), phone: patientPhone });
      if (transcript.status === "retry") return json({ received: false, error: "human_audio_transcription_pending" }, 503);
      const archiveTranscript = await queueConversationArchiveImpl({ ...archiveRecordFromEnvelope(payload), text: transcript.text,
        transcription: transcript.autoReplyEligible ? "automatic" : transcript.status === "uncertain" ? "uncertain" : "unavailable" });
      if (archiveTranscript.status === "failed") return json({ received: false, error: archiveTranscript.errorCode }, 503);
      echoText = transcript.autoReplyEligible
        ? `[Transcrição automática de áudio] ${transcript.text}`
        : `[Transcrição incerta de áudio] ${transcript.text || "Conteúdo indisponível; conferir o áudio no WhatsApp."}`;
    }
    const echoExternalProfessional =
      !humanAudio && detectExternalProfessionalAppointment(echoText);
    if (echoExternalProfessional) {
      const externalContext = await markExternalProfessionalContext({
        phone: patientPhone,
        professional: echoExternalProfessional.key,
        displayName: echoExternalProfessional.displayName,
        at: String(
          echo.sendTime ||
            echo.createTime ||
            payload.createTime ||
            "",
        ),
      });
      const cleanup = await deliverSheetsAction(
        "record_external_professional_contact",
        {
          contact: {
            phone: patientPhone,
            professional: echoExternalProfessional.displayName,
            eventId: String(eventId),
            messageId: String(messageId),
            at: String(
              echo.sendTime || echo.createTime || payload.createTime || "",
            ),
          },
        },
      );

      return json({
        received: true,
        ignored: true,
        ignoreReason: "external_professional_appointment",
        externalContextStatus: externalContext.status,
        spreadsheetCleanupStatus: cleanup.ok
          ? "completed"
          : cleanup.errorCode,
      });
    }

    const standaloneAppointment = humanAudio || replayEcho ? null : detectManualAppointment({
      currentText: echoText,
      recentConversation: [],
      at: echoAt,
    });
    const structuredReceipt = replayEcho ? replayEcho.structured :
      standaloneAppointment?.source === "WhatsApp - comprovante estruturado de agendamento";
    let manualAppointmentResult = replayEcho?.result || null;
    let appointmentSyncStatus = manualAppointmentResult?.status || "not_detected";

    const syncManualAppointment = async (manualAppointment) => {
      manualAppointmentResult =
        await completeManualAppointmentDetection({
          eventId: String(eventId),
          messageId: String(messageId),
          patientName: String(
            echo.customerProfile?.name ||
              payload.customerProfile?.name ||
              "",
          ),
          patientPhone,
          detection: manualAppointment,
        });
      appointmentSyncStatus = manualAppointmentResult.status;
      if (replayEcho && !await context.checkpointAppointment(manualAppointmentResult)) {
        throw new Error("echo_appointment_checkpoint_failed");
      }

      writeOperationalLog({
        source: "appointment_confirmation_sync",
        category: "appointment_sync",
        reason: appointmentSyncStatus || "unknown",
        sourceId: eventId,
        fields: {
          status: appointmentSyncStatus,
          confidence: manualAppointment.confidence,
          structuredReceipt,
        },
      });
    };

    if (replayEcho) humanResumeControl = { status: "already_recorded" };
    if (!humanResumeControl) {
      humanResumeControl = await markHumanTakeoverImpl({ phone: patientPhone, eventId: String(eventId), at: echoAt });
    }
    const enqueueEcho = backgroundIntake && echo.type === "text" && Boolean(echoText.trim());
    if (enqueueEcho && humanResumeControl.status !== "completed" &&
        humanResumeControl.reason !== "newer_human_activity") {
      return json({ received: false, error: "human_control_pending" }, 503);
    }
    // Preserve the team's turn before slow secondary persistence. Otherwise a
    // Sheets timeout can hide an already-sent answer from the next patient turn.
    const memoryResult = replayEcho ? { status: "already_recorded" } : await appendConversationTurnImpl({
      phone: patientPhone,
      role: "assistant",
      text: echoText.startsWith("[Transcrição incerta de áudio]") ? "[Áudio da equipe com conteúdo não confirmado.]" : echoText,
      eventId: String(eventId),
      at: echoAt,
      source: "human",
      messageType: echo.type,
    });
    if (memoryResult.status === "failed" || (enqueueEcho && !["completed", "duplicate"].includes(memoryResult.status))) {
      return json({ received: false, error: "human_memory_pending" }, 503);
    }
    // Never re-interpret an old confirmation using a later conversation.
    // Preserve the original modality check, including structured receipts.
    const manualAppointment = replayEcho ? replayEcho.appointment : humanAudio ? null : detectManualAppointment({
      currentText: echoText,
      recentConversation: memoryResult.historyAfter?.filter(turn =>
        !(Date.parse(turn.at) > Date.parse(echoAt))),
      at: echoAt,
    });
    if (enqueueEcho) {
      const registration = await registerInboundRecoveryImpl({
        eventId: humanEchoKey(patientPhone, String(messageId)), phone: patientPhone,
        rawBody, signature: request.headers.get("YCloud-Signature"),
        contentType: request.headers.get("content-type"), origin: new URL(request.url).origin,
        primaryIntake: true, humanEcho: { appointment: manualAppointment || null, structured: structuredReceipt },
      }, { recoveryDelayMs: 0 });
      const duplicate = registration.status === "duplicate" &&
        ["already_pending", "already_completed"].includes(registration.reason);
      if (!duplicate && registration.status !== "completed") {
        return json({ received: false, error: "human_echo_storage_pending" }, 503);
      }
      // The five-minute scheduler also drains this queue if dispatch fails.
      if (!duplicate) {
        const dispatch = dispatchInboundRecoveryImpl();
        if (typeof context?.waitUntil === "function") context.waitUntil(dispatch);
        else await dispatch;
      }
      const done = duplicate && registration.reason === "already_completed";
      writeOperationalLog({ source: "ycloud_human_takeover", category: "human_takeover",
        reason: duplicate ? registration.reason : "human_echo_queued", sourceId: eventId,
        fields: { eventType: payload.type, recoveryStatus: done ? "completed" : "pending" } });
      return json({ received: true, processingMode: "durable_human_echo", duplicate,
        recoveryStatus: done ? "completed" : "pending", aiActiveQueued: false }, done ? 200 : 202);
    }
    // A mensagem estruturada é a confirmação final da equipe. A reserva
    // canônica precisa acontecer antes da persistência secundária da tomada
    // humana, que pode sofrer timeout sem invalidar o comprovante já enviado.
    if (structuredReceipt && manualAppointment && !manualAppointmentResult) {
      await syncManualAppointment(manualAppointment);
    }

    const takeoverDelivery = await recordHumanTakeover({
      eventId: String(eventId),
      messageId: String(messageId),
      phone: patientPhone,
      takenAt: echoAt,
      text: echoText,
      messageType: String(echo.type || ""),
      relatedMessageId: String(echo.context?.id || echo.reaction?.message_id || ""),
    }, Boolean(replayEcho));

    writeOperationalLog({
      source: "ycloud_human_takeover",
      category: "human_takeover",
      reason: takeoverDelivery.ok ? "completed" : "failed",
      sourceId: eventId,
      fields: {
        eventType: payload.type,
        takeoverDelivery: takeoverDelivery.ok ? "success" : "failure",
        takeoverCreated: takeoverDelivery.created === true,
        downstreamStatus: takeoverDelivery.httpStatus,
        downstreamError: takeoverDelivery.errorCode,
      },
    });

    if (!takeoverDelivery.ok) {
      return json(
        {
          received: false,
          error: "takeover_delivery_failed",
          downstreamStatus: takeoverDelivery.httpStatus,
          downstreamError: takeoverDelivery.errorCode,
          appointmentSyncStatus,
          appointmentId:
            manualAppointmentResult?.appointmentId || "",
        },
        502,
      );
    }

    const humanLearning = echoText.trim() && !humanAudio
      ? await recordHumanLearningAnswer({
          phone: patientPhone,
          answer: echoText,
          eventId: String(eventId),
          relatedMessageId: String(echo.context?.id || ""),
          at: echoAt,
        })
      : deliveryResult(true, null, "none", {
          responseData: { captured: false, correction: false },
        });
    if (manualAppointment && !manualAppointmentResult) {
      await syncManualAppointment(manualAppointment);
    }

    // A delayed retry must not move "Última interação humana" backwards
    // and accidentally re-enable an automatic post-consultation message.
    const latestHuman = replayEcho ? await getHumanResumeControlImpl(patientPhone) : null;
    const superseded = Date.parse(latestHuman?.lastHumanAt) > Date.parse(echoAt);
    const humanInteractionSync = superseded ? { ok: false, errorCode: "newer_human_activity" } : await deliverSheetsAction(
      "touch_appointment",
      {
        appointment: {
          appointmentId:
            manualAppointmentResult?.appointmentId || "",
          phone: patientPhone,
          at: echoAt,
        },
      },
    );
    const humanInteractionSyncStatus = humanInteractionSync.ok
      ? humanInteractionSync.updated
        ? "updated"
        : "not_found"
      : humanInteractionSync.errorCode;
    const commitmentResolution =
      await reconcileHumanCommitments(
        patientPhone,
        echoAt,
        String(eventId),
        echoText,
        echo.type || (echoText ? "text" : "unknown"),
      );

    return json({
      received: true,
      humanTakeoverRecorded: true,
      automaticWorkFinished: true,
      takeoverCreated: takeoverDelivery.created === true,
      conversationMemory: memoryResult.status,
      humanLearningStatus: humanLearning.ok
        ? humanLearning.responseData?.captured
          ? "candidate_captured"
          : humanLearning.responseData?.correction
            ? "possible_correction"
            : "nothing_pending"
        : humanLearning.errorCode,
      humanResumeControl: humanResumeControl.status,
      appointmentSyncStatus,
      humanInteractionSyncStatus,
      commitmentsResolved:
        commitmentResolution.ok === true,
    });
  }

  if (payload.type !== "whatsapp.inbound_message.received") {
    writeOperationalLog({
      source: "ycloud_webhook_intake",
      category: "webhook_intake",
      reason: "unsupported_event_type",
      sourceId: payload.id,
      fields: {
        eventType: payload.type || null,
        apiVersion: payload.apiVersion || null,
        deployMode: process.env.CONTEXT || null,
      },
    });
    return json({ received: true, ignored: true });
  }

  const message = payload.whatsappInboundMessage || {};
  const phone = normalizePhone(message.from);

  if (!phone) {
    writeOperationalLog({
      source: "ycloud_webhook_intake",
      category: "webhook_intake",
      reason: "invalid_inbound_phone",
      sourceId: payload.id,
      fields: {
        eventType: payload.type,
        messageType: message.type || null,
      },
    });
    return json({ received: false, error: "invalid_phone" }, 400);
  }

  if (isInternalTeamPhone(phone)) {
    return json({
      received: true,
      ignored: true,
      ignoreReason: "internal_team_phone",
      leadRecorded: false,
      appointmentReserved: false,
      aiShadowQueued: false,
      aiActiveQueued: false,
    });
  }

  const eventId = payload.id || message.id || message.wamid;

  if (!eventId) {
    writeOperationalLog({
      source: "ycloud_webhook_intake",
      category: "webhook_intake",
      reason: "missing_inbound_event_id",
      fields: {
        eventType: payload.type,
        messageType: message.type || null,
      },
    });
    return json({ received: false, error: "missing_event_id" }, 400);
  }

  const contactAt = message.sendTime || payload.createTime;
  const originalMessageType = String(message.type || "")
    .trim()
    .toLowerCase();
  let normalizedMessageType = originalMessageType;
  const audioEnabled = originalMessageType === "audio" && audioTranscriptionEnabled() && backgroundEnabled;
  const audioPending = audioEnabled && backgroundIntake;
  let audioTranscript = null;
  if (audioEnabled && backgroundExecution) {
    audioTranscript = await transcribeYCloudAudioImpl(message, { eventId: String(eventId), phone });
    if (audioTranscript.status !== "retry") {
      const archiveTranscript = await queueConversationArchiveImpl({ ...archiveRecordFromEnvelope(payload), text: audioTranscript.text,
        transcription: audioTranscript.autoReplyEligible ? "automatic" : audioTranscript.status === "uncertain" ? "uncertain" : "unavailable" });
      if (archiveTranscript.status === "failed") return json({ received: false, error: archiveTranscript.errorCode }, 503);
    }
    if (audioTranscript.status === "retry") return json({ received: false, error: "audio_transcription_pending",
      automaticWorkFinished: false, recoveryStatus: "pending" }, 503);
    // Only a result produced after authenticated intake can become text. The
    // signed provider envelope remains unchanged in durable recovery storage.
    if (audioTranscript.autoReplyEligible) {
      normalizedMessageType = "text";
      message.type = "text";
      message.text = { body: audioTranscript.text };
    }
  }
  // Signature, sender and event ID were validated above. A reaction is not a
  // new request: stop before recovery, memory, debounce, CRM or human queues.
  if (isReactionMessageType(normalizedMessageType)) {
    writeOperationalLog({ source: "ycloud_webhook_intake", category: "webhook_intake",
      reason: "reaction_event", fields: { eventType: payload.type, messageType: normalizedMessageType } });
    return json({ received: true, ignored: true, reason: "reaction_event" });
  }
  const rawInboundText = extractInboundText(message);
  const attributionText = stripAttributionTransportToken(rawInboundText);
  const originalText = normalizedMessageType === "text" ? faceConversationText(attributionText) : attributionText;
  const text = maskRegistrationCpf(originalText);
  // A question from the site, even with a day or hour, never selects a
  // previously offered appointment. Its attribution remains independent.
  const siteTimes = normalizedMessageType === "text" ? faceTimesRequest(text) : null;
  const missingInboundText = Boolean(
    normalizedMessageType === "text" && !text.trim(),
  );
  const unsupportedInboundContent = Boolean(
    normalizedMessageType === "unsupported" && !text.trim(),
  );
  const unavailableInboundContent = Boolean(
    missingInboundText || unsupportedInboundContent,
  );
  const unsupportedSubtype = unsupportedInboundContent
    ? String(message?.unsupported?.type || "unknown")
        .trim()
        .replace(/[^a-zA-Z0-9_.:-]+/g, "_")
        .slice(0, 120) || "unknown"
    : null;
  const unsupportedErrorCodes = unsupportedInboundContent
    ? (Array.isArray(message?.errors) ? message.errors : [])
        .map((error) =>
          String(error?.code || "")
            .trim()
            .replace(/[^a-zA-Z0-9_.:-]+/g, "_")
            .slice(0, 120),
        )
        .filter(Boolean)
        .slice(0, 5)
    : [];
  const recoverableInbound = Boolean(
    audioEnabled ||
    (normalizedMessageType === "text" && text.trim()) ||
    (backgroundEnabled && unavailableInboundContent),
  );
  const recoveryRegistration =
    recoverableInbound
      ? await registerInboundRecoveryImpl({
          rawBody,
          signature: request.headers.get("YCloud-Signature"),
          contentType:
            request.headers.get("content-type") || "application/json",
          origin: new URL(request.url).origin,
          eventId: String(eventId),
          phone,
          primaryIntake: backgroundIntake,
        }, backgroundIntake ? { recoveryDelayMs: 0 } : undefined)
      : { status: "skipped" };
  const enqueueInbound = backgroundIntake && recoverableInbound;
  if (enqueueInbound) {
    if (recoveryRegistration.status === "duplicate" && recoveryRegistration.reason === "already_completed") {
      return json({ received: true, ignored: true, ignoreReason: "already_completed",
        automaticWorkFinished: true, recoveryStatus: "already_completed" });
    }
    if (!(recoveryRegistration.status === "completed" ||
        (recoveryRegistration.status === "duplicate" && recoveryRegistration.reason === "already_pending"))) {
      writeOperationalLog({ source: "ycloud_webhook_intake", category: "webhook_intake",
        reason: "durable_intake_failed", sourceId: eventId,
        fields: { recoveryStatus: recoveryRegistration.status } });
      return json({ received: false, error: "durable_intake_failed", automaticWorkFinished: false }, 503);
    }
  }
  if (enqueueInbound) {
    // Store the accepted fragment before slow LEADS work or worker dispatch.
    // The signed durable job remains the recovery source; this is the existing cache.
    const intakeMemory = await appendConversationTurnImpl({
      phone, role: "user", source: "patient", eventId: String(eventId), at: contactAt,
      text: audioPending ? PENDING_AUDIO_TEXT : unavailableInboundContent ? UNAVAILABLE_PATIENT_TEXT : text,
      templateId: extractPrefillTemplateId(message, null, classifyAttribution(payload, message, attributionText, null)),
    });
    if (!["completed", "duplicate"].includes(intakeMemory.status)) {
      writeOperationalLog({source:"ycloud_webhook_intake", category:"webhook_intake",
        reason:"inbound_context_persistence_failed",sourceId:eventId,
        fields:{recoveryStatus:"pending",automaticWorkFinished:false}});
      return json({received:false,error:"inbound_context_persistence_failed",
        automaticWorkFinished:false,recoveryStatus:"pending"},503);
    }
  }
  let replyDebounceMarkerStatus = "skipped";
  const inboundReplyKind = replyDebounceKindForInbound({
    messageType: audioPending ? "text" : normalizedMessageType,
    unsupportedInboundContent,
  });
  if (inboundReplyKind) {
    const markerResult = await markLatestInboundForReplyImpl({
      phone,
      eventId: String(eventId),
      eventAt: contactAt,
      isReplay: durableRetry || recoveryRegistration.status === "duplicate",
      priority:
        normalizedMessageType === "image"
          ? inboundReplyPriority("A paciente enviou uma foto.")
          : unavailableInboundContent
            ? 0
            : inboundReplyPriority(text),
    });
    replyDebounceMarkerStatus = markerResult.status;
    if (markerResult.status === "failed" && markerResult.reason === "concurrent_update") {
      return json({received:false,error:"inbound_marker_conflict",
        automaticWorkFinished:false,recoveryStatus:"pending"},503);
    }
  }
  if (enqueueInbound) {
    const dispatch = replyDebounceMarkerStatus === "completed"
      ? await dispatchInboundRecoveryImpl()
      : { status: "dispatch_skipped", reason: "inbound_marker_failed" };
    const accepted = dispatch.status === "dispatched";
    writeOperationalLog({ source: "ycloud_webhook_intake", category: "webhook_intake",
      reason: accepted ? "durable_intake_accepted" : "durable_intake_dispatch_failed", sourceId: eventId,
      fields: { recoveryStatus: "pending", dispatchStatus: dispatch.status, automaticWorkFinished: false } });
    return json({ received: accepted, processingMode: "durable_background_intake",
      recoveryStatus: "pending", leadRecorded: false, aiActiveQueued: accepted,
      aiActiveStatus: "deferred", automaticWorkFinished: false }, accepted ? 202 : 503);
  }
  await rememberBusinessNumber(message.to);
  const finishEarlyRecovery = async (outcome) => {
    if (!["completed", "duplicate"].includes(recoveryRegistration.status)) {
      return recoveryRegistration.status;
    }
    const completion = await completeInboundRecovery(
      { eventId: String(eventId), rawBody },
      { outcome },
    );
    return completion.status;
  };
  const storedExternal = await getExternalProfessionalContextImpl(phone);
  const rememberedConversation = await readConversationTurnsImpl(phone);
  const incomingAt = Date.parse(contactAt);
  const external = resolveExternalAppointment({
    text, stored: storedExternal,
    turns: rememberedConversation.turns.filter(turn =>
      turn.eventId !== eventId && conversationTurnWithinMemoryWindow(turn, incomingAt)),
  });
  // Never let an older delivery rewrite a newer routing decision.
  const canUpdateRoute = !storedExternal || incomingAt >= Date.parse(storedExternal.updatedAt);
  if (storedExternal && !external && canUpdateRoute) {
    await clearExternalProfessionalContext(phone);
  }
  if (external && external.key !== storedExternal?.professional && canUpdateRoute) {
    await markExternalProfessionalContext({
      phone, at: contactAt, professional: external.key, displayName: external.displayName,
    });
    await deliverSheetsAction("record_external_professional_contact", {
      contact: {
        phone, professional: external.displayName, eventId: String(eventId),
        messageId: String(message.wamid || message.id || eventId), at: contactAt,
      },
    });
  }
  if (external) {
    if (isReviewAlertConfigured()) {
      await completeReviewAlert({
        from: String(message.to || ""),
        eventId: `${String(eventId)}-external-professional`,
        patientName: String(message.customerProfile?.name || ""),
        patientPhone: phone,
        messageText: [
          "OUTRO PROFISSIONAL — atendimento humano",
          "A conversa não foi incluída nos Leads da Amanda nem do Daniel.",
          "Encaminhar manualmente ao profissional solicitado. SEM SUGESTÃO PRONTA. Conferir a identidade e o histórico.",
          `Mensagem recebida: ${text}`,
        ].join("\n"),
      });
    }
    const recoveryStatus = await finishEarlyRecovery(
      "external_professional_handoff",
    );
    return json({
      received: true,
      ignored: true,
      ignoreReason: "external_professional_conversation",
      leadRecorded: false,
      appointmentReserved: false,
      aiShadowQueued: false,
      aiActiveQueued: false,
      recoveryStatus,
    });
  }
  const journeyResolution = await resolveInboundAttributionJourney(rawInboundText, {
    claimantId: attributionClaimantId(String(eventId)),
    resolveImpl: resolveAttributionImpl,
  });
  const attribution = classifyAttribution(
    payload,
    message,
    rawInboundText,
    journeyResolution.journey,
  );
  const referralContext = extractReferralContext(message);
  const prefillTemplateId = extractPrefillTemplateId(
    message,
    journeyResolution.journey,
    attribution,
  );
  const messageId = message.wamid || message.id || eventId;
  const lead = {
    eventId: String(eventId),
    messageId: String(messageId),
    phone,
    ...resolveContactIdentity({
      profileName: String(message.customerProfile?.name || ""),
      currentText: text,
      recentConversation: rememberedConversation?.turns || [],
    }),
    messageType: audioTranscript ? originalMessageType : normalizedMessageType,
    relatedMessageId: String(message.context?.id || message.reaction?.message_id || ""),
    text: audioTranscript ? audioTranscript.autoReplyEligible
      ? `[Transcrição automática de áudio] ${audioTranscript.text}`
      : `[Transcrição incerta de áudio] ${audioTranscript.text || "Conteúdo indisponível; conferir o áudio no WhatsApp."}` : text,
    reference: attribution.reference,
    platform: attribution.platform,
    referenceCategory: attribution.referenceCategory,
    attributionFallbackReason: attribution.fallbackReason,
    templateId: prefillTemplateId,
    ...attribution.clickIds,
  };
  if (attribution.journey) {
    lead.attribution = {
      ...attribution.journey,
      journeyStatus: journeyResolution.status,
    };
  } else if (journeyResolution.status !== "absent") {
    lead.attribution = {
      journeyStatus: journeyResolution.status,
      resolved: false,
      confidence: "unknown",
      fallbackReason: "journey_not_resolved",
    };
  }

  if (contactAt) lead.contactAt = String(contactAt);

  let preliminaryAutomationPlan = planAutomation({
    text,
    messageType: message.type,
    reference: attribution.reference,
    platform: attribution.platform,
    referralContext,
    templateId: prefillTemplateId,
    recentConversation:
      rememberedConversation?.turns ||
      (["image", "video", "document"].includes(normalizedMessageType)
        ? (await readConversationTurns(phone)).turns
        : []),
    contactAt,
  });
  // Only the recovery worker can pass this flag from a stored alert for the
  // same signed message. A second model assessment cannot undo that handoff.
  const retryUrgentAlert = context?.livPendingUrgentAlert === true && durableRetry;
  if (retryUrgentAlert && preliminaryAutomationPlan.reason !== "possible_urgent_symptoms") {
    preliminaryAutomationPlan = {
      route: "human_review", reason: "possible_urgent_symptoms", replyCode: "ALERT-URG-01",
      professional: null, procedure: preliminaryAutomationPlan.procedure || null, automaticAllowed: false,
    };
  }

  // Evaluate these requests before reading a prior offer or attempting an
  // attendance update. A time in the message need not refer to that offer.
  let reviewBeforeBooking = retryUrgentAlert || preliminaryAutomationPlan.route === "human_review" &&
    ["pediatric_review", "existing_patient_administrative_followup", "liv_professional_correction", "other_professional_fee", "human_requested", "contact_refused", "individual_assessment", "technique_question"]
      .includes(preliminaryAutomationPlan.reason);
  if (preliminaryAutomationPlan.route === "ignore") {
    let appointmentReplySyncStatus = "not_detected";
    const ignoredReplyMarker =
      await supersedePendingReplyForIgnoredInbound({
        phone,
        eventId: String(eventId),
        messageType: message.type,
        text,
      });

    if (
      String(message.type || "").toLowerCase() === "text" &&
      text.trim()
    ) {
      const ignoredMemory = await appendConversationTurnImpl({
        phone,
        role: "user",
        text,
        messageType: originalMessageType,
        eventId: String(eventId),
        at: contactAt,
        source: "patient",
        templateId: prefillTemplateId,
      });
      const appointmentSelection =
        siteTimes ? null : detectPatientAppointmentSelection({
          currentText: text,
          recentConversation:
            ignoredMemory.historyAfter,
          at: contactAt,
          professionalHint: preliminaryAutomationPlan.professional,
        });

      if (
        appointmentSelection &&
        !audioTranscript && isAutomatedAppointmentMutationEnabled(automationMode)
      ) {
        const bookingResult =
          await completeSelectedAppointment({
            from: String(message.to || ""),
            eventId: String(eventId),
            messageId: String(messageId),
            patientName: String(
              message.customerProfile?.name || "",
            ),
            patientPhone: phone,
            professional: appointmentSelection.professional,
            selection: appointmentSelection,
          });
        const recoveryStatus = bookingResult.status === "failed" ? recoveryRegistration.status :
          await finishEarlyRecovery("appointment_selection_processed");

        return json({
          received: true,
          ignored: false,
          leadRecorded: false,
          appointmentSelectionDetected: true,
          appointmentReserved: bookingResult.reserved,
          appointmentConfirmationSent:
            bookingResult.confirmationSent,
          appointmentSelectionStatus:
            bookingResult.status,
          appointmentSelectionError:
            bookingResult.errorCode,
          aiShadowQueued: false,
          aiActiveQueued: false,
          recoveryStatus,
        });
      }

      const appointmentReply = detectPatientAppointmentReply({
        currentText: text,
        recentConversation: ignoredMemory.historyAfter,
        at: contactAt,
      });

      if (
        appointmentReply &&
        !audioTranscript && isAutomatedAppointmentMutationEnabled(automationMode)
      ) {
        const statusSync = await deliverSheetsAction(
          "update_appointment_status",
          {
            appointment: {
              ...appointmentReply,
              phone,
              at: contactAt,
            },
          },
        );
        appointmentReplySyncStatus = statusSync.ok
          ? "completed"
          : statusSync.errorCode;
      }
    }

    writeOperationalLog({
      source: "ycloud",
      category: "inbound_processing",
      reason: "ignored",
      sourceId: eventId,
      fields: {
        eventType: payload.type,
        messageType: message.type || null,
        ignored: true,
        leadDelivery: "skipped",
        appointmentReplySyncStatus,
        replyDebounceMarkerStatus:
          ignoredReplyMarker.status,
        aiShadowQueued: false,
        aiActiveQueued: false,
      },
    });

    const recoveryStatus = await finishEarlyRecovery(
      "ignored_inbound_processed",
    );

    return json({
      received: true,
      ignored: true,
      ignoreReason: preliminaryAutomationPlan.reason,
      leadRecorded: false,
      appointmentReplySyncStatus,
      replyDebounceMarkerStatus:
        ignoredReplyMarker.status,
      aiShadowQueued: false,
      aiActiveQueued: false,
      recoveryStatus,
    });
  }

  // The spreadsheet uses this only to keep cardiology fully isolated from
  // the Amanda acquisition/conversion table. It never changes patient-facing
  // behavior.
  lead.professional = preliminaryAutomationPlan.professional;

  let delivery = await deliverLead(lead, { backgroundExecution });
  let patientRelationship = {
    ...(delivery.patientRelationship || {}),
    lookupStatus: delivery.patientRelationship
      ? "completed"
      : delivery.ok
        ? "not_returned"
        : delivery.errorCode,
  };
  let conversationHistory = [];
  let conversationHistoryWithCurrent = [];
  let conversationMemoryStatus = "skipped";
  let conversationHistorySource = "volatile_cache";
  let conversationSemanticState = null;
  let conversationExpired = false;
  let patientAppointmentSelection = null;
  let patientAppointmentReply = null;
  let patientAppointmentReplySyncStatus = "not_detected";
  const exactMessageDuplicate = isExactMessageDuplicate(delivery);
  let recoveredExactDuplicate = false;

  if (delivery.ok && exactMessageDuplicate) {
    const latestMarker = await getLatestInboundReplyMarker({ phone });
    recoveredExactDuplicate = shouldRecoverExactDuplicateRetry({
      marker: latestMarker,
      eventId: String(eventId),
      messageAt: contactAt,
    });
  }

  const inboundHistoryEventId = delivery.messageEventId || String(eventId);
  const priorOutboundStatus = delivery.ok
    ? await readOutboundReplyStatusImpl({phone, eventId:String(eventId)}) : "missing";
  const nightSuffix = "-extreme-night-acknowledgement";
  const receiptSuffixes = ["", "-missing-text-clarification", "-semantic-route-clarification",
    nightSuffix, "-overnight-handoff", "-image-acknowledgement", "-verified-partial", "-unknown-holding"];
  const originalReplyStatuses = delivery.contentRecovered || exactMessageDuplicate
    ? await Promise.all(receiptSuffixes.map(suffix =>
        !suffix && inboundHistoryEventId === String(eventId) ? priorOutboundStatus
          : readOutboundReplyStatusImpl({ phone, eventId: `${inboundHistoryEventId}${suffix}` })))
    : [];
  if (priorOutboundStatus === "unavailable" || originalReplyStatuses.includes("unavailable")) {
    return json({ received: false, leadRecorded: delivery.ok, automaticWorkFinished: false,
      recoveryStatus: "pending", error: "original_reply_receipt_unavailable" }, 503);
  }
  const deliveryReviewEventId = hashYCloudIdentifier(String(inboundHistoryEventId).replace(/[^A-Za-z0-9_-]/g,"-").slice(0,96), "delivery-review");
  const priorReceipts = [priorOutboundStatus, ...originalReplyStatuses];
  if (priorReceipts.includes("sending") && !priorReceipts.some(outboundDeliveryIssue)) {
    return json({ received:false, leadRecorded:delivery.ok, automaticWorkFinished:false,
      recoveryStatus:"pending", error:"original_reply_receipt_pending" },503);
  }
  let patientDeliveryIssue = priorReceipts.find(outboundDeliveryIssue);
  const suppressExactDuplicate = Boolean(patientDeliveryIssue) ||
    priorReceipts.includes("sent") || shouldSuppressExactInboundDuplicate({
    exactMessageDuplicate,
    recoveredExactDuplicate,
    durableRetry,
    recoveryRegistration,
  });

  const conversationInboundText = audioTranscript && !audioTranscript.autoReplyEligible
    ? "[Áudio de conteúdo não confirmado; aguardar atendimento humano.]"
    : unavailableInboundContent ? UNAVAILABLE_PATIENT_TEXT : text;
  if (
    (!suppressExactDuplicate || delivery.contentRecovered) &&
    ((normalizedMessageType === "text" && text.trim().length > 0) || unavailableInboundContent || audioTranscript)
  ) {
    let memoryResult = await appendConversationTurnImpl({
      phone,
      role: "user",
      text: conversationInboundText,
      messageType: originalMessageType,
      eventId: inboundHistoryEventId,
      at: contactAt,
      source: "patient",
      templateId: prefillTemplateId,
    });
    const volatileConversationExpired = memoryResult.expired === true;
    const shouldHydrateDurableHistory = shouldHydrateConversationHistory({ memoryResult, delivery });
    if (shouldHydrateDurableHistory) {
      const durableContext = await getDurableConversationContext({
        phone,
        opportunityId: delivery.opportunityId,
        professional: delivery.professional,
        limit: 32,
      });
      if (durableContext.status === "completed" && durableContext.turns.length) {
        const hydrated = await hydrateConversationMemory({
          phone,
          turns: durableContext.turns,
          semanticState: memoryResult.semanticState,
        });
        if (hydrated.status === "completed") {
          memoryResult = hydrated;
          conversationHistorySource = "durable_ledger";
        } else {
          const durableHistoryBefore = durableContext.turns
            .filter((turn) => turn.eventId !== inboundHistoryEventId)
            .slice(-31);
          memoryResult = {
            ...memoryResult,
            historyBefore: durableHistoryBefore,
            historyAfter: [
              ...durableHistoryBefore,
              {
                role: "user",
                text: conversationInboundText,
                eventId: inboundHistoryEventId,
                at: contactAt,
                source: "patient",
                templateId: prefillTemplateId,
              },
            ].slice(-32),
          };
          conversationHistorySource = "durable_ledger_fallback";
        }
      }
    }
    conversationMemoryStatus = memoryResult.status;
    conversationSemanticState = memoryResult.semanticState || null;
    conversationExpired = volatileConversationExpired;
    conversationHistory = toOpenAIConversation(
      memoryResult.historyAfter.filter(
        (turn) => turn.eventId !== inboundHistoryEventId,
      ),
    );
    conversationHistoryWithCurrent = toOpenAIConversation(
      memoryResult.historyAfter,
    );
    // A prior age declaration can arrive only with the persisted history.
    // Apply the guard before interpreting a short reply as a slot choice.
    if (!reviewBeforeBooking && normalizedMessageType === "text" && needsMinorReview("", conversationHistory)) {
      const contextualPlan = enrichAutomationPlanFromConversation(preliminaryAutomationPlan, conversationHistory);
      if (contextualPlan.reason === "pediatric_review") {
        preliminaryAutomationPlan = contextualPlan;
        reviewBeforeBooking = true;
      }
    }
    patientAppointmentSelection =
      reviewBeforeBooking || siteTimes ? null : detectPatientAppointmentSelection({
        currentText: text,
        recentConversation: memoryResult.historyAfter,
        at: contactAt,
        professionalHint: delivery.professional,
      });
    patientAppointmentReply = reviewBeforeBooking || siteTimes || patientAppointmentSelection
      ? null
      : detectPatientAppointmentReply({
          currentText: text,
          recentConversation: memoryResult.historyAfter,
          at: contactAt,
          appointmentScheduled:
            normalizePatientRelationship(patientRelationship).state ===
            "appointment_scheduled",
        });
  } else if (
    !suppressExactDuplicate &&
    normalizedMessageType === "image"
  ) {
    const memoryResult = await appendConversationTurn({
      phone,
      role: "user",
      text: "A paciente enviou uma foto.",
      eventId: String(eventId),
      at: contactAt,
      source: "patient",
    });
    conversationMemoryStatus = memoryResult.status;
    conversationSemanticState = memoryResult.semanticState || null;
    conversationExpired = memoryResult.expired === true;
    conversationHistory = toOpenAIConversation(
      memoryResult.historyBefore.filter(
        (turn) => turn.eventId !== String(eventId),
      ),
    );
    conversationHistoryWithCurrent = toOpenAIConversation(
      memoryResult.historyAfter,
    );
  }
  if (!conversationHistoryWithCurrent.length) {
    conversationHistoryWithCurrent = conversationHistory;
  }
  const priorInteractionKnown = hasKnownPriorClinicInteraction({
    recentConversation: conversationHistory, delivery,
  });

  if (automationMode === "off") {
    const recoveryStatus = delivery.ok
      ? await finishEarlyRecovery("automation_off")
      : recoveryRegistration.status;

    writeOperationalLog({
      source: "ycloud",
      category: "automation_control",
      reason: "automation_off",
      sourceId: eventId,
      fields: {
        messageType: normalizedMessageType || null,
        leadRecorded: delivery.ok,
        conversationMemoryStatus,
        patientMessageSuppressed: true,
        aiAssessmentSuppressed: true,
        appointmentMutationSuppressed: true,
      },
    });

    return json(
      {
        received: true,
        leadRecorded: delivery.ok,
        leadDuplicate: delivery.duplicate === true,
        leadUpdated: delivery.updated === true,
        leadRouteStatus: delivery.routeStatus || "unknown",
        automaticWorkFinished: delivery.ok,
        emergencyStop: true,
        automationMode,
        patientMessageSuppressed: true,
        appointmentReserved: false,
        appointmentMutationSuppressed: true,
        aiShadowQueued: false,
        aiActiveQueued: false,
        recoveryStatus,
      },
      delivery.ok ? 200 : 502,
    );
  }

  // Urgent or deferred requests must remain with the original controller.
  const skipRegistration = reviewBeforeBooking || ["possible_urgent_symptoms", "intense_appearance_distress",
    "pending_hospital_quote_followup", "existing_patient_administrative_followup"].includes(preliminaryAutomationPlan.reason) ||
    isExplicitNightPause(text) || isPatientDecisionPause(text, conversationHistory);
  if (skipRegistration) patientAppointmentSelection = null;

  // A reply to the registration request must not select the previous option a second time.
  const previous = conversationHistory.findLast(turn => turn.role === "assistant");
  const previousInboundId = conversationHistory.at(-1)?.role === "patient"
    ? conversationHistory.at(-1)?.eventId : undefined;
  if (!audioTranscript && normalizedMessageType === "text" && registrationAnchor(previous) &&
      automationMode === "active" && !suppressExactDuplicate) {
    patientAppointmentSelection = null;
    patientAppointmentReply = null;
    const fields = registrationFields(originalText, true);
    if (!skipRegistration && fields.onlyData && !fields.pause) {
      let result;
      try {
        if (delivery.ok && !delivery.humanTakeoverToday && delivery.routed !== false && !blocksAutomatedPatientMessages(patientRelationship)) {
          result = await continueRegistration({ previous, previousInboundId, text: originalText, phone, anchor: inboundHistoryEventId,
            opportunityId: delivery.opportunityId, professional: delivery.professional });
        }
      } catch { /* Fail closed and request human review below. */ }
      const status = result?.status || "review";
      if (status === "received" || status === "review") {
        await completeReviewAlert({
          from: String(message.to || ""), eventId: eventId + "-registration", patientPhone: phone,
          patientName: "", messageText: [
            "CADASTRO PARA CONSULTA — nenhuma reserva automática.",
            status === "received"
              ? "A Bruna já agradeceu o envio dos dados. Confira o nome completo e o CPF no WhatsApp e a disponibilidade do horário escolhido antes de confirmar."
              : "Confira a última resposta no WhatsApp, os dados e a escolha antes de prosseguir. Verifique se houve pedido de cadastro anterior.",
            "SEM SUGESTÃO PRONTA. Não repita o pedido de dados nem de horários.",
          ].join("\n"),
        });
      }
      const recoveryStatus = delivery.ok ? await finishEarlyRecovery("appointment_registration") : recoveryRegistration.status;
      return json({ received: true, leadRecorded: delivery.ok, automaticWorkFinished: delivery.ok,
        registrationStatus: status, appointmentReserved: false, appointmentConfirmationSent: false, recoveryStatus });
    }
  }

  const patientDisplayName = resolvePatientDisplayName({
    profileName: String(message.customerProfile?.name || ""),
    currentText: text,
    recentConversation: conversationHistoryWithCurrent,
  });
  const pendingHumanCommitmentAcknowledgement =
    isPendingHumanCommitmentAcknowledgement(
      text,
      delivery.pendingCommitments,
    );
  let semanticAssessmentAttempted = false;
  let semanticRouteAssessment = null;
  let semanticRouteRecoveryStatus = "not_needed";
  let semanticRouteRecovered = false;
  let semanticRouteClarificationQueued = false;
  let semanticRouteClarificationSent = false;
  let semanticRouteClarificationStatus = "not_queued";
  const pendingSemanticRoute = Boolean(
    delivery.ok &&
      delivery.routed === false &&
      ["pending", "unknown", ""].includes(
        String(delivery.routeStatus || ""),
      ),
  );
  const opening = openingContext(text);
  const {addition:ownText, refusesBot} = opening;
  const semanticRouteAssessmentEligible =
    !refusesBot && pendingSemanticRoute &&
    !["other_professional_fee","human_requested","contact_refused","individual_assessment","technique_question"].includes(preliminaryAutomationPlan.reason) &&
    !pendingHumanCommitmentAcknowledgement &&
    isSemanticTextAssessmentEligible({
      delivery,
      automationMode,
      messageType: normalizedMessageType,
      text,
      exactDuplicate: suppressExactDuplicate,
    });

  if (semanticRouteAssessmentEligible) {
    const semanticRoutePlan = enrichAutomationPlanFromConversation(
      preliminaryAutomationPlan,
      conversationHistory,
    );
    const semanticRouteConversationAction = decideConversationAction({
      text,
      messageType: message.type,
      plan: semanticRoutePlan,
      recentConversation: conversationHistory,
      humanTakeoverActive: false,
      exactDuplicate: suppressExactDuplicate,
      schedulingRequest: false,
      conversionExperienceEnabled:
        isBrunaConversionExperienceEnabled(process.env),
    });
    const semanticRouteLearningContext = await getBotKnowledgeContext({
      phone,
      eventId: String(eventId),
      opportunityId: delivery.opportunityId || "",
      professional: delivery.professional || "",
      question: text,
      procedure: semanticRoutePlan.procedure || "",
    });
    semanticAssessmentAttempted = true;
    semanticRouteRecoveryStatus = "assessing";
    semanticRouteAssessment = await completeOpenAIShadow(
      {
        eventId: String(eventId),
        opportunityId: delivery.opportunityId,
        professional: delivery.professional,
        receivedAt: String(
          message.sendTime || payload.createTime || "",
        ),
        phone,
        text,
        platform: attribution.platform,
        procedure: semanticRoutePlan.procedure,
        sourceReference: attribution.reference,
        referenceCategory: attribution.referenceCategory,
        patientProfileName: patientDisplayName,
        recentConversation: conversationHistory,
        previousConversationState: conversationSemanticState,
        priorInteractionKnown,
        referralContext,
        templateId: prefillTemplateId,
        patientRelationship:
          patientRelationshipPromptContext(patientRelationship),
        learningContext: semanticRouteLearningContext,
        replyContract: semanticRouteConversationAction.replyContract,
        deterministicUrgent:
          semanticRoutePlan.reason === "possible_urgent_symptoms",
      },
      null,
      false,
      {
        ...semanticRoutePlan,
        semanticRoutePending: true,
      },
      "route_recovery",
    );
    semanticRouteAssessment = normalizeUnroutedInitialInquiryAssessment(
      semanticRouteAssessment,
      {
        plan: semanticRoutePlan,
        recentConversation: conversationHistory,
        clarificationReply: buildContextRoutingClarificationReply({
          patientName: patientDisplayName,
          introduceBruna: !priorInteractionKnown,
        }),
        professionalClarificationReply: buildContextRoutingClarificationReply({
          patientName: patientDisplayName,
          introduceBruna: !priorInteractionKnown,
          askForProfessional: true,
        }),
      },
    );
    logOpenAIResult(String(eventId), semanticRouteAssessment, "route_recovery");
    if (automationMode === "active") {
      await persistSemanticAssessmentState({
        phone,
        eventId: String(eventId),
        result: semanticRouteAssessment,
      });
    }

    const semanticRouteRecoveryCandidate =
      semanticDecisionCanRecoverPendingRoute(semanticRouteAssessment);
    if (
      semanticRouteRecoveryCandidate &&
      automationMode === "active"
    ) {
      const semanticProfessional =
        semanticRouteAssessment.decision.professional;
      const recoveredDelivery = await deliverLead({
        ...lead,
        professional: semanticProfessional,
      }, { backgroundExecution });
      if (
        recoveredDelivery.ok &&
        recoveredDelivery.routed !== false &&
        ["amanda", "daniel"].includes(recoveredDelivery.professional)
      ) {
        delivery = recoveredDelivery;
        lead.professional = recoveredDelivery.professional;
        patientRelationship = {
          ...(recoveredDelivery.patientRelationship || {}),
          lookupStatus: recoveredDelivery.patientRelationship
            ? "completed"
            : "not_returned",
        };
        semanticRouteRecovered = true;
        semanticRouteRecoveryStatus = "completed";
      } else {
        semanticRouteRecoveryStatus =
          recoveredDelivery.errorCode || "route_still_pending";
      }
    } else if (semanticRouteRecoveryCandidate) {
      semanticRouteRecoveryStatus = "shadow_candidate";
    } else {
      semanticRouteRecoveryStatus =
        semanticRouteAssessment?.status === "completed"
          ? "context_uncertain"
          : semanticRouteAssessment?.errorCode || "assessment_failed";
    }
  }

  if (
    !audioTranscript && isAutomatedAppointmentMutationEnabled(automationMode) &&
    patientAppointmentSelection &&
    !blocksAutomatedPatientMessages(patientRelationship)
  ) {
    const bookingResult =
      await completeSelectedAppointment({
        from: String(message.to || ""),
        eventId: String(eventId),
        messageId: String(messageId),
        patientName: String(
          message.customerProfile?.name || "",
        ),
        patientPhone: phone,
        opportunityId: delivery.opportunityId,
        professional:
          delivery.professional || patientAppointmentSelection.professional,
        selection: patientAppointmentSelection,
        text: delivery.humanTakeoverToday ? "" : originalText, at: contactAt, anchor: inboundHistoryEventId,
      });

    const appointmentAutomaticWorkFinished =
      delivery.ok &&
      (
        delivery.routed !== false ||
        delivery.routeStatus === "nonlead"
      ) &&
      !["failed", "deferred"].includes(bookingResult.status);
    const recoveryStatus = appointmentAutomaticWorkFinished
      ? await finishEarlyRecovery("appointment_selection_processed")
      : recoveryRegistration.status;

    return json({
      received: true,
      leadRecorded: delivery.ok,
      leadInserted: delivery.inserted === true,
      leadUpdated: delivery.updated === true,
      leadRouted: delivery.routed !== false,
      leadRouteStatus: delivery.routeStatus || "unknown",
      automaticWorkFinished: appointmentAutomaticWorkFinished,
      duplicate: delivery.duplicate === true,
      duplicateReason: delivery.duplicateReason,
      conversationMemory: conversationMemoryStatus,
      appointmentSelectionDetected: true,
      appointmentReserved: bookingResult.reserved,
      appointmentConfirmationSent:
        bookingResult.confirmationSent,
      appointmentSelectionStatus:
        bookingResult.status,
      appointmentSelectionError:
        bookingResult.errorCode,
      aiShadowQueued: false,
      aiActiveQueued: false,
      recoveryStatus,
    });
  }

  if (
    !audioTranscript && isAutomatedAppointmentMutationEnabled(automationMode) &&
    patientAppointmentReply
  ) {
    const statusSync = await deliverSheetsAction(
      "update_appointment_status",
      {
        appointment: {
          ...patientAppointmentReply,
          phone,
          at: contactAt,
        },
      },
    );
    patientAppointmentReplySyncStatus = statusSync.ok
      ? "completed"
      : statusSync.errorCode;

    if (patientAppointmentReply.state === "confirmed") {
      const cancelResult = await cancelPendingHumanResume(phone);
      const automaticWorkFinished = delivery.ok && statusSync.ok;
      const recoveryStatus = automaticWorkFinished
        ? await finishEarlyRecovery("appointment_attendance_confirmed")
        : recoveryRegistration.status;

      return json({
        received: true,
        leadRecorded: delivery.ok,
        leadInserted: delivery.inserted === true,
        leadUpdated: delivery.updated === true,
        leadRouted: delivery.routed !== false,
        leadRouteStatus: delivery.routeStatus || "unknown",
        automaticWorkFinished,
        appointmentReplyDetected: true,
        appointmentReplyState: "confirmed",
        appointmentReplySyncStatus:
          patientAppointmentReplySyncStatus,
        humanResumeScheduleStatus:
          cancelResult.status === "completed"
            ? "cancelled_appointment_confirmed"
            : cancelResult.status,
        aiShadowQueued: false,
        aiActiveQueued: false,
        recoveryStatus,
      });
    }
  }

  const reactivationHandoffPending =
    hasPendingReactivationHandoff(conversationHistory);
  const humanResumeControl =
    delivery.humanTakeoverToday || backgroundEnabled
      ? await getHumanResumeControlImpl(phone)
      : null;
  const humanTakeoverActive =
    (delivery.humanTakeoverToday || humanControlActiveToday(humanResumeControl)) &&
    humanResumeControl?.status !== "bruna_resumed";

  let baseAutomationPlan = humanTakeoverActive
    ? {
        route: "human_takeover_active",
        reason: "manual_reply_today",
        replyCode: "HUMAN-DAY-01",
        professional: null,
        procedure: null,
        automaticAllowed: false,
      }
    : suppressExactDuplicate
    ? {
        route: "ignored_duplicate",
        reason: "message_already_processed",
        replyCode: null,
        professional: null,
        procedure: null,
        automaticAllowed: false,
      }
    : reviewBeforeBooking || preliminaryAutomationPlan.route === "ignore"
      ? preliminaryAutomationPlan
    : enrichAutomationPlanFromConversation(preliminaryAutomationPlan, conversationHistory).reason === "commercial_solicitation_or_partnership"
      ? enrichAutomationPlanFromConversation(preliminaryAutomationPlan, conversationHistory)
    : conversationExpired
      ? {
          route: "reactivation_notice",
          reason: "conversation_inactive_over_7_days",
          replyCode: "MANUAL-RETURN-7D-01",
          professional: enrichAutomationPlanFromConversation(
            preliminaryAutomationPlan,
            conversationHistory,
          ).professional,
          procedure: enrichAutomationPlanFromConversation(
            preliminaryAutomationPlan,
            conversationHistory,
          ).procedure,
          automaticAllowed: true,
        }
    : reactivationHandoffPending
      ? {
          route: "human_handoff_pending",
          reason: "reactivation_waiting_for_human",
          replyCode: null,
          professional: null,
          procedure: null,
          automaticAllowed: false,
        }
    : enrichAutomationPlanFromConversation(
        preliminaryAutomationPlan,
        conversationHistory,
      );
  if (semanticRouteRecovered) {
    const semanticProfessional =
      delivery.professional ||
      semanticRouteAssessment?.decision?.professional ||
      baseAutomationPlan.professional;
    baseAutomationPlan = {
      ...baseAutomationPlan,
      route:
        semanticProfessional === "daniel" &&
        baseAutomationPlan.route === "standard_reply"
          ? "daniel_greeting_and_alert"
          : baseAutomationPlan.route,
      reason:
        semanticProfessional === "daniel" &&
        baseAutomationPlan.route === "standard_reply"
          ? "cardiology_or_dr_daniel"
          : baseAutomationPlan.reason,
      replyCode:
        semanticProfessional === "daniel" &&
        baseAutomationPlan.route === "standard_reply"
          ? "DANIEL-ENC-01"
          : baseAutomationPlan.replyCode,
      professional: semanticProfessional,
      procedure:
        semanticRouteAssessment?.decision?.procedure ||
        baseAutomationPlan.procedure,
    };
  }
  if (delivery.routed && delivery.professional === "amanda" && !baseAutomationPlan.professional &&
      baseAutomationPlan.reason === "ai_safety_triage" && normalizedMessageType === "text" &&
      globalCompositionReply(text,conversationHistory)) {
    baseAutomationPlan = {...baseAutomationPlan,professional:"amanda",route:"standard_reply",
      automaticAllowed:true,reason:"global_composition",replyCode:null};
  }
  // Keep a direct reference to the consultation fee out of surgical estimates.
  // Neither the scope of a fee nor a possible credit is inferred from its amount.
  const lastFee = conversationHistory.at(-1);
  const feeAge = Date.parse(contactAt) - Date.parse(lastFee?.at);
  if (normalizedMessageType === "text" && delivery.professional === "amanda" && delivery.routed &&
      baseAutomationPlan.reason === "surgical_price_review" && !humanTakeoverActive && !suppressExactDuplicate &&
      lastFee?.role === "assistant" && lastFee.source === "bruna" && lastFee.messageType !== "audio" &&
      feeAge >= 0 && feeAge <= 86400000 &&
      String(lastFee.text || "").includes(AMANDA_CONSULTATION_PRICE_REPLY) &&
      (lastFee.text.match(/R\s*\$/gi) || []).length === 1 &&
      /^(?:o que (?:está|esta|fica) inclu[ií]do (?:nesse|neste) valor|(?:esse|este) valor [ée] (?:descontado|abatido) (?:da|na) cirurgia)[?.! ]*$/iu.test(text.trim())) {
    baseAutomationPlan = {...baseAutomationPlan,route:"human_review",professional:"amanda",
      reason:"existing_patient_administrative_followup",paymentReview:true,feeScopeReview:true,
      replyCode:null,procedure:null,automaticAllowed:false};
  }
  const visitContinuation = normalizedMessageType === "text" && !humanTakeoverActive &&
    !suppressExactDuplicate && !reviewBeforeBooking && !patientRelationship?.knownPatient &&
    delivery.routed && delivery.professional === "amanda" && !patientRelationship?.hasPendingHumanTask &&
    !delivery.pendingCommitments?.length && baseAutomationPlan.route === "standard_reply" &&
    baseAutomationPlan.automaticAllowed && (!baseAutomationPlan.professional || baseAutomationPlan.professional === "amanda") &&
    ["ai_safety_triage","open_question_for_ai","known_procedure"].includes(baseAutomationPlan.reason)
    ? firstVisitPreferenceAnswer(text,conversationHistory,contactAt,AMANDA_CONSULTATION_PRICE_REPLY) : null;
  const preferenceAnswer = baseAutomationPlan.reason !== "known_procedure" || visitContinuation?.afterFee
    ? visitContinuation : null;
  const windowRequest = preferenceAnswer || requestedWindow(ownText, { allowAlternatives:true });
  if (delivery.routed && delivery.professional === "amanda" && (!baseAutomationPlan.professional || preferenceAnswer) &&
      ["ai_safety_triage","open_question_for_ai"].includes(baseAutomationPlan.reason) &&
      (windowRequest || isSchedulingRequest(ownText)) && normalizedMessageType === "text" &&
      !patientRelationship?.knownPatient && (!priorInteractionKnown || preferenceAnswer)) {
    baseAutomationPlan = {...baseAutomationPlan,professional:"amanda",route:"standard_reply",
      automaticAllowed:true,reason:"amanda_scheduling_without_procedure",replyCode:null};
  }
  const relationshipAwarePlan =
    enrichPricePlanFromPatientRelationship(
      baseAutomationPlan,
      patientRelationship,
      conversationHistory,
    );
  const automationPlan = applyPatientRelationshipPolicy(
    relationshipAwarePlan,
    patientRelationship,
  );
  const examReturn = delivery.professional === "daniel" &&
    (relationshipAwarePlan.route === "daniel_greeting_and_alert" ||
      (relationshipAwarePlan.route === "standard_reply" && !relationshipAwarePlan.procedure &&
        relationshipAwarePlan.professional !== "amanda")) &&
    !/\b(?:amanda|cirurgia|pré-operatório)\b/iu.test(text)
    ? buildDanielExamReturn({ text, recentConversation: conversationHistory, receivedAt: contactAt }) : null;
  if (examReturn && automationPlan.route === "standard_reply") {
    Object.assign(automationPlan, {route: "daniel_greeting_and_alert", professional: "daniel", replyCode: "DANIEL-ENC-01"});
  }
  const leadDeliveryFallbackActive = false;
  const patientAutomationReady =
    delivery.ok &&
    delivery.routed !== false &&
    ["amanda", "daniel"].includes(delivery.professional);
  const alertInput = {
    newContact: (!priorInteractionKnown || Boolean(preferenceAnswer)) && !patientRelationship?.knownPatient && !delivery.pendingCommitments?.length && !refusesBot,
    from: String(message.to || ""),
    eventId: String(eventId),
    patientName: patientDisplayName,
    patientPhone: phone,
    messageText:
      text ||
      (normalizedMessageType === "image"
        ? "A paciente enviou uma foto no WhatsApp. Revise a imagem e dê continuidade com acolhimento, sem concluir diagnóstico ou indicação somente pela foto."
        : "Mensagem sem texto."),
    recentConversation: conversationHistoryWithCurrent,
    reference: attribution.reference,
    referenceCategory: attribution.referenceCategory,
    relationship: patientRelationship,
    urgent:
      automationPlan.reason === "possible_urgent_symptoms",
  };
  const professionalFactReview =
    buildProfessionalFactPartialReview({
      currentText: text,
      recentConversation: conversationHistory,
      patientName: patientDisplayName,
      procedure: automationPlan.procedure,
    });
  // Only an affirmative preference added by the patient can start a team
  // review. A missing transport ID cannot by itself select a slot or a price.
  const combinedVisit = !siteTimes && !priorInteractionKnown && !patientRelationship?.knownPatient &&
    normalizedMessageType === "text" && isConsultationPriceRequest(ownText)
    ? facePreferenceForReview(ownText) : null;
  const preferenceText = siteTimes?.addition ||
    (combinedVisit?.visitRequested && combinedVisit.feeQuestion && ownText) ||
    ((!priorInteractionKnown || preferenceAnswer) && !patientRelationship?.knownPatient &&
    !isConsultationPriceRequest(text) && (windowRequest ? ownText : bookingAfterIntroduction(text)));
  const facePreference = !reviewBeforeBooking && preferenceText &&
    automationMode === "active" && patientAutomationReady && delivery.professional === "amanda" &&
    (!automationPlan.professional || automationPlan.professional === "amanda") &&
    automationPlan.route === "standard_reply" &&
    automationPlan.automaticAllowed && !blocksAutomatedPatientMessages(patientRelationship) &&
    !patientRelationship?.hasPendingHumanTask && !delivery.pendingCommitments?.length &&
    !humanTakeoverActive && !suppressExactDuplicate
      ? windowRequest || combinedVisit || facePreferenceForReview(preferenceText)
      : null;
  const appointmentRequestCandidate = !reviewBeforeBooking && !automationPlan.paymentReview &&
    (siteTimes || facePreference ? Boolean(facePreference) : isAppointmentReviewCandidate(
      automationPlan,
      text,
      conversationHistory,
    )) &&
    ![
      "appointment_scheduled",
      "consultation_completed",
      "surgical_planning",
      "active_postop",
    ].includes(
      automationPlan.patientRelationship?.state,
    );
  const appointmentNeedsPreference =
    appointmentRequestCandidate &&
    !facePreference &&
    (!isAvailabilityRequest(text) || asksAmandaConsultationHours(text)) &&
    !isAppointmentOfferAcceptance(text, conversationHistory) &&
    !isAppointmentPreferenceReply(text, conversationHistory) &&
    !hasAppointmentPreferenceInConversation(
      text,
      conversationHistory,
    );
  // A single, bounded first-visit request can be resolved by a verified
  // offer or by asking for the missing month. An unverified slot is never
  // converted to an offer. Preserve the original team path on lookup failure.
  const extremeNightActive = isExtremeNight(contactAt);
  let firstVisit = null;
  if (appointmentRequestCandidate && facePreference && windowRequest && alertInput.newContact &&
      (!conversationHistory.length || preferenceAnswer) && !extremeNightActive && !reviewBeforeBooking &&
      !pendingHumanCommitmentAcknowledgement && !alertInput.urgent && !facePreference.feeQuestion &&
      !isConsultationPriceRequest(text) && !professionalFactReview &&
      automationPlan.reason === "amanda_scheduling_without_procedure" && automationPlan.professional === "amanda" &&
      normalizedMessageType === "text" && text.trim() === ownText.trim() &&
      latestConsultationModality(text, conversationHistory) !== "remote") {
    if (windowRequest.monthUnknown) {
      firstVisit = { text, continuation:Boolean(preferenceAnswer), body:buildFacePreferenceReceipt({patientName:patientDisplayName, ...windowRequest}) };
    } else if (!windowRequest.reviewOnly && windowRequest.when && !windowRequest.dated && !windowRequest.excluded && !/cedo|antes das|até as/i.test(windowRequest.when) &&
        (preferenceAnswer || /^(?:queria marcar|quero marcar|quero agendar|tem|pode ser|(?:eu )?(?:só|so|apenas|somente) (?:consigo|posso)) /iu.test(text.trim()))) {
      const calendar = await getAvailableAppointmentSlots("amanda").catch(() => null);
      const offer = calendar?.ok && buildLiveConsultationOffer(calendar.slots, windowRequest.when);
      if (offer) firstVisit = {text, offer, when:windowRequest.when, continuation:Boolean(preferenceAnswer),
        body: (preferenceAnswer ? "" : "Olá! Sou a Bruna, assistente da Clínica LIV.\n\n") + offer};
    }
  }
  const appointmentReviewCandidate =
    appointmentRequestCandidate && !appointmentNeedsPreference && !firstVisit;
  const conversationAction = decideConversationAction({
    text,
    messageType: message.type,
    plan: automationPlan,
    recentConversation: conversationHistory,
    humanTakeoverActive,
    exactDuplicate: suppressExactDuplicate,
    schedulingRequest: appointmentReviewCandidate,
    pendingCommitments: delivery.pendingCommitments,
    conversionExperienceEnabled:
      isBrunaConversionExperienceEnabled(process.env),
  });
  const humanContextPlan = enrichAutomationPlanFromConversation(
    preliminaryAutomationPlan,
    conversationHistory,
  );
  const latestHumanContextTurn = conversationHistory
    .slice()
    .reverse()
    .find(
      (turn) =>
        turn?.role === "assistant" &&
        ["human", "equipe_humana"].includes(
          String(turn?.source || ""),
        ),
    );
  const latestHumanContext = latestHumanContextTurn
    ? [latestHumanContextTurn]
    : [];
  const protectedAppointmentContinuation = Boolean(
    patientAppointmentReply ||
      isSchedulingRequest(text) ||
      isAppointmentOfferAcceptance(text, latestHumanContext) ||
      isAppointmentPreferenceReply(text, latestHumanContext),
  );
  const immediateHumanContextContinuationCandidate =
    !humanContextPlan.paymentReview && isImmediateHumanContextContinuationCandidate({
      patientAutomationReady,
      humanTakeoverActive,
      professional: delivery.professional,
      messageType: normalizedMessageType,
      text,
      recentConversation: conversationHistory,
      exactDuplicate: suppressExactDuplicate,
      protectedAppointmentContinuation,
      professionalFactReview,
      patientRelationship,
    });
  const openAIActivePlan = immediateHumanContextContinuationCandidate
    ? {
        ...humanContextPlan,
        route: "standard_reply",
        reason: "semantic_context_continuation_candidate",
        replyCode: "",
        professional:
          humanContextPlan.professional || delivery.professional,
        procedure:
          humanContextPlan.procedure || automationPlan.procedure,
        automaticAllowed: true,
        humanContextContinuationCandidate: true,
      }
    : automationPlan;
  const openAIConversationAction =
    immediateHumanContextContinuationCandidate
      ? prepareSemanticContextContinuationAction(
          conversationAction,
        )
      : conversationAction;
  const explicitNightPause = isExplicitNightPause(text);
  const extremeNightActionable =
    !pendingHumanCommitmentAcknowledgement &&
    (
      conversationAction.unresolvedRequest ||
      conversationAction.allowAutomaticReply ||
      conversationAction.allowHoldingReply ||
      explicitNightPause ||
      ["human_review", "appointment_review"].includes(
        automationPlan.route,
      )
    );
  const priorExtremeNightAcknowledgement =
    hasExtremeNightAcknowledgement(
      conversationHistory,
      contactAt,
    );
  const extremeNightDeferral =
    !["contact_refused","human_requested"].includes(automationPlan.reason) &&
    extremeNightActive &&
    alertInput.urgent !== true &&
    delivery.ok &&
    !suppressExactDuplicate &&
    automationMode === "active" &&
    automationPlan.professional !== "daniel" &&
    !blocksAutomatedPatientMessages(patientRelationship) &&
    extremeNightActionable;
  const shouldQueueExtremeNightAcknowledgement =
    extremeNightDeferral &&
    !humanTakeoverActive &&
    !explicitNightPause &&
    !priorExtremeNightAcknowledgement;
  const shouldQueueExtremeNightEmail =
    extremeNightDeferral &&
    !priorExtremeNightAcknowledgement;
  // A retry can see the commitment written just before an interrupted alert.
  // Reconcile only that event, never reopen another request or contact the patient.
  const retrySchedulingAlert = backgroundExecution && durableRetry && exactMessageDuplicate &&
    recoveryRegistration.status === "duplicate" && recoveryRegistration.reason === "already_pending" &&
    !suppressExactDuplicate && conversationAction.allowAlert && !pendingHumanCommitmentAcknowledgement &&
    patientAutomationReady && delivery.professional === "amanda" && automationMode === "active" &&
    normalizedMessageType === "text" && !humanTakeoverActive && !extremeNightDeferral &&
    !alertInput.urgent && !automationPlan.paymentReview && !opening.stop && !refusesBot &&
    !blocksAutomatedPatientMessages(patientRelationship) &&
    delivery.pendingCommitments?.some(task => task?.kind === "scheduling" && task.status === "pending" &&
      task.eventId === String(eventId) && task.requestId === String(eventId) &&
      (!task.professional || task.professional === "amanda") &&
      (!task.opportunityId || task.opportunityId === delivery.opportunityId));
  const shouldQueueAppointmentReview =
    !retrySchedulingAlert &&
    delivery.ok &&
    !pendingHumanCommitmentAcknowledgement &&
    !extremeNightDeferral &&
    !humanTakeoverActive &&
    !suppressExactDuplicate &&
    conversationAction.allowAlert &&
    appointmentReviewCandidate &&
    !facePreference?.feeQuestion && !facePreference?.manual &&
    isAppointmentAlertEnabled() &&
    isReviewAlertConfigured();
  const priceReviewCandidate = isSurgicalPriceReview(
    {
      route: automationPlan.route,
      reviewReason: automationPlan.reason,
    },
    automationPlan,
  );
  const approvedPriceReplyKind = approvedPriceReplyKindForPlan(
    relationshipAwarePlan,
  );
  const approvedPriceReplyCandidate =
    Boolean(approvedPriceReplyKind) &&
    automationPlan.route === "standard_reply" &&
    automationPlan.automaticAllowed === true;
  const unresolvedSemanticRoute = Boolean(
    semanticRouteAssessmentEligible && !semanticRouteRecovered,
  );
  const semanticRouteMayAskForContext = Boolean(
    isSafeUnroutedSemanticClarification(semanticRouteAssessment) ||
      (semanticRouteAssessment?.status !== "completed" && !hasSpecificPatientRequest(text, automationPlan)),
  );
  const shouldQueueSemanticRouteClarification = Boolean(
    unresolvedSemanticRoute &&
      !pendingHumanCommitmentAcknowledgement &&
      semanticRouteMayAskForContext &&
      automationMode === "active" &&
      !extremeNightDeferral &&
      !humanTakeoverActive &&
      !suppressExactDuplicate &&
      automationPlan.route === "standard_reply" &&
      conversationAction.allowAutomaticReply &&
      !blocksAutomatedPatientMessages(patientRelationship),
  );
  const unresolvedSemanticRouteNeedsReview = Boolean(
    unresolvedSemanticRoute &&
      !shouldQueueSemanticRouteClarification,
  );
  // A new request can require the team even if the calendar integration is
  // off and the window is too complex to repeat safely. Alert internally only.
  const reviewWithoutWindow = appointmentReviewCandidate && !facePreference &&
    !shouldQueueAppointmentReview && alertInput.newContact && patientAutomationReady &&
    delivery.professional === "amanda" && normalizedMessageType === "text" &&
    automationMode === "active" && automationPlan.route === "standard_reply" &&
    automationPlan.automaticAllowed && !blocksAutomatedPatientMessages(patientRelationship) &&
    !patientRelationship?.hasPendingHumanTask && !pendingHumanCommitmentAcknowledgement &&
    !opening.declined && !opening.stop && !opening.paused && !opening.interestEnded &&
    !humanTakeoverActive && !suppressExactDuplicate && !extremeNightDeferral &&
    conversationAction.allowAlert && isSchedulingRequest(ownText);
  let shouldQueueReviewAlert =
    (delivery.ok || alertInput.urgent) &&
    !pendingHumanCommitmentAcknowledgement &&
    !extremeNightDeferral &&
    !humanTakeoverActive &&
    !suppressExactDuplicate &&
    (conversationAction.allowAlert || unresolvedSemanticRouteNeedsReview) &&
    !shouldQueueAppointmentReview &&
    isReviewAlertConfigured() &&
    (
      // Use the ordinary team inbox when no calendar lookup is enabled,
      // or when a fee question needs to accompany the preference.
      (appointmentReviewCandidate && Boolean(facePreference)) ||
      reviewWithoutWindow || retrySchedulingAlert ||
      shouldSendReviewAlertForPlan(automationPlan) ||
      unresolvedSemanticRouteNeedsReview
    );
  const faceHandoff = Boolean(facePreference && appointmentReviewCandidate &&
    (shouldQueueAppointmentReview || shouldQueueReviewAlert));
  const schedulingReceiptRequired = faceHandoff || reviewWithoutWindow || retrySchedulingAlert;
  const shouldQueueImageAcknowledgement =
    delivery.ok &&
    !extremeNightDeferral &&
    !humanTakeoverActive &&
    !suppressExactDuplicate &&
    automationMode === "active" &&
    normalizedMessageType === "image" &&
    automationPlan.reason === "unsupported_or_empty_message" &&
    conversationAction.allowHoldingReply &&
    shouldQueueReviewAlert;
  const shouldQueueMissingTextClarification =
    delivery.ok &&
    !extremeNightDeferral &&
    !humanTakeoverActive &&
    !suppressExactDuplicate &&
    automationMode === "active" &&
    unavailableInboundContent &&
    automationPlan.reason === "unsupported_or_empty_message" &&
    conversationAction.allowHoldingReply;
  const outsideHumanServiceHours =
    isOutsideHumanServiceHours(contactAt);
  let shouldQueuePriceHolding =
    delivery.ok &&
    !extremeNightDeferral &&
    !humanTakeoverActive &&
    !suppressExactDuplicate &&
    conversationAction.allowHoldingReply &&
    automationMode === "active" &&
    priceReviewCandidate &&
    shouldQueueReviewAlert;
  const overnightReason = overnightHandoffReason(
    automationPlan,
    appointmentReviewCandidate,
  );
  const shouldQueueOvernightHandoff =
    delivery.ok &&
    !extremeNightDeferral &&
    !humanTakeoverActive &&
    !suppressExactDuplicate &&
    conversationAction.allowHoldingReply &&
    !priceReviewCandidate &&
    !schedulingReceiptRequired &&
    Boolean(overnightReason) &&
    outsideHumanServiceHours &&
    (
      shouldQueueReviewAlert ||
      shouldQueueAppointmentReview
    );
  let reviewAlertQueued = false;
  let appointmentReviewQueued = false;
  let patientReplyQueued = false;
  let patientReplySent = false;
  let overnightHandoffQueued = false;
  let overnightHandoffSent = false;
  let priceHoldingQueued = false;
  let priceHoldingSent = false;
  let priceHoldingStatus = "not_queued";
  let overnightHandoffStatus = "not_queued";
  let patientReplyStatus = "not_queued";
  let aiActiveQueued = false;
  let aiActiveStatus = "not_queued";
  let aiActiveReason = "";
  let aiReviewTopic;
  let aiActiveReplySent = false;
  let humanResumeScheduleStatus = "skipped";
  let commitmentSyncStatus = retrySchedulingAlert ? "duplicate" : "skipped";
  let professionalFactReplySent = false;
  let professionalFactReplyStatus = "not_queued";
  let approvedPriceReplyQueued = false;
  let approvedPriceReplySent = false;
  let approvedPriceReplyStatus = "not_queued";
  let appointmentPreferenceReplySent = false;
  let appointmentPreferenceReplyStatus = "not_queued";
  let imageAcknowledgementQueued = false;
  let imageAcknowledgementSent = false;
  let imageAcknowledgementStatus = "not_queued";
  let missingTextClarificationQueued = false;
  let missingTextClarificationSent = false;
  let missingTextClarificationStatus = "not_queued";
  let extremeNightAcknowledgementQueued = false;
  let extremeNightAcknowledgementSent = false;
  let extremeNightAcknowledgementStatus = "not_queued";
  let extremeNightMorningResumeStatus = "not_scheduled";
  let extremeNightEmailStatus = "not_queued";

  if (shouldQueueSemanticRouteClarification) {
    semanticRouteClarificationQueued = true;
    const semanticClarificationApproved =
      isSafeUnroutedSemanticClarification(semanticRouteAssessment);
    const clarificationDecision = semanticClarificationApproved
      ? semanticRouteAssessment.decision
      : {
          route: "standard_reply",
          confidence: "high",
          automaticAllowed: true,
          urgent: false,
          professional: "unknown",
          procedure: "",
          replyCode: CONTEXT_CLARIFICATION_CODE,
          suggestedReply: buildContextRoutingClarificationReply({
            patientName: patientDisplayName,
            introduceBruna: !conversationHistory.some(
              (turn) =>
                turn?.role === "assistant" ||
                ["bruna", "equipe_humana"].includes(turn?.source),
            ),
          }),
          reviewReason: "context_clarification:atendimento",
        };
    const clarificationResult = await sendCurrentInboundReply({
      from: String(message.to || ""),
      to: phone,
      eventId: `${String(eventId)}-semantic-route-clarification`,
      revisionEventId: String(eventId),
      body: clarificationDecision.suggestedReply,
      currentText: text,
      recentConversation: conversationHistory,
      conversationAction: buildSemanticReplyConversationAction(
        conversationAction,
        clarificationDecision,
        { hasPendingHumanObligation: Boolean(
          delivery.pendingCommitments?.length || humanTakeoverActive || patientRelationship?.hasPendingHumanTask,
        ) },
      ),
      replyDebounceMarkerStatus,
      patientRelationship,
      opportunityId: delivery.opportunityId,
      professional: delivery.professional,
    });
    semanticRouteClarificationSent =
      clarificationResult.status === "completed";
    patientDeliveryIssue ??= clarificationResult.deliveryIssue;
    semanticRouteClarificationStatus = clarificationResult.status;
    logPatientReplyResult(
      `${String(eventId)}-semantic-route-clarification`,
      phone,
      clarificationResult,
    );

    if (semanticRouteClarificationSent) {
      await appendConversationTurn({
        phone,
        role: "assistant",
        text: clarificationDecision.suggestedReply,
        eventId: `${String(eventId)}:semantic-route-clarification`,
        source: "bruna",
      });
    }
  }

  let semanticReviewAssessment = semanticRouteAssessment;
  if (
    shouldQueueReviewAlert &&
    !refusesBot && !semanticAssessmentAttempted &&
    isSemanticTextAssessmentEligible({
      delivery,
      automationMode,
      messageType: normalizedMessageType,
      text,
      exactDuplicate: suppressExactDuplicate,
    })
  ) {
    const reviewLearningContext = await getBotKnowledgeContext({
      phone,
      eventId: String(eventId),
      opportunityId: delivery.opportunityId || "",
      professional: delivery.professional || "",
      question: text,
      procedure: automationPlan.procedure || "",
    });
    semanticAssessmentAttempted = true;
    semanticReviewAssessment = await completeOpenAIShadow(
      {
        eventId: String(eventId),
        opportunityId: delivery.opportunityId,
        professional: delivery.professional,
        receivedAt: String(
          message.sendTime || payload.createTime || "",
        ),
        phone,
        text,
        platform: attribution.platform,
        procedure: automationPlan.procedure,
        sourceReference: attribution.reference,
        referenceCategory: attribution.referenceCategory,
        patientProfileName: patientDisplayName,
        recentConversation: conversationHistory,
        previousConversationState: conversationSemanticState,
        priorInteractionKnown,
        referralContext,
        templateId: prefillTemplateId,
        patientRelationship:
          patientRelationshipPromptContext(patientRelationship),
        learningContext: reviewLearningContext,
        replyContract: conversationAction.replyContract,
        deterministicUrgent:
          automationPlan.reason === "possible_urgent_symptoms",
      },
      alertInput,
      false,
      automationPlan,
      "review_assessment",
    );
    if (automationMode === "active") {
      await persistSemanticAssessmentState({
        phone,
        eventId: String(eventId),
        result: semanticReviewAssessment,
      });
    }
  }

  const reusedPriceCommitment = shouldQueuePriceHolding && semanticReviewAssessment?.status === "completed"
    ? reusablePriceCommitment({ text, procedure: automationPlan.procedure,
        professional: delivery.professional, opportunityId: delivery.opportunityId,
        pendingCommitments: delivery.pendingCommitments, recentConversation: conversationHistory,
        decision: semanticReviewAssessment.decision }) : null;
  if (reusedPriceCommitment) {
    shouldQueuePriceHolding = false;
    shouldQueueReviewAlert = false;
    commitmentSyncStatus = "reused_pending";
    priceHoldingStatus = "existing_commitment_scope_clarification";
  }

  // Keep the financial review pending until the team receives an alert.
  const receiptRequired = ["contact_refused","human_requested","technique_question","other_professional_fee"].includes(automationPlan.reason) ||
    /j[áa] (?:deixei|informei|passei) (?:o )?(?:meu )?hor[áa]rio/i.test(text);
  const paymentAlert = automationPlan.paymentReview === true && automationMode === "active" &&
    !humanTakeoverActive && !extremeNightDeferral && !suppressExactDuplicate &&
    !pendingHumanCommitmentAcknowledgement && conversationAction.allowAlert;
  const patientCommitment =
    !retrySchedulingAlert &&
    !reusedPriceCommitment &&
    delivery.ok &&
    !suppressExactDuplicate &&
    conversationAction.allowAlert
      ? buildPatientCommitment({
          eventId: String(eventId),
          phone,
          plan: automationPlan,
          appointmentReview:
            shouldQueueAppointmentReview || schedulingReceiptRequired,
          semanticDecision: semanticReviewAssessment?.status === 'completed' ? semanticReviewAssessment.decision : null,
          receivedAt: String(
            message.sendTime ||
              payload.createTime ||
              "",
          ),
          messageText: text,
        })
      : null;

  if (patientCommitment) {
    const commitmentResult =
      await recordPatientCommitment({ ...patientCommitment,
        ...(automationPlan.feeScopeReview && patientCommitment.kind === "human_review"
          ? {summary:"Conferir a dúvida sobre o valor da consulta. Não presumir inclusão ou abatimento na cirurgia."} : {}),
        ...(patientCommitment.kind === "scheduling" && faceHandoff && (facePreference?.when || (facePreference?.visitRequested && facePreference?.feeQuestion))
          ? {summary: "Conferir " + facePreference.detail + (facePreference.feeQuestion
              ? " e responder também sobre o valor da consulta." : " e responder com opções válidas.")} : {}),
        opportunityId: delivery.opportunityId && ["amanda", "daniel"].includes(delivery.professional) ? delivery.opportunityId : "",
        professional: delivery.opportunityId && ["amanda", "daniel"].includes(delivery.professional) ? delivery.professional : "",
        requestId: String(eventId) });
    commitmentSyncStatus = commitmentResult.ok
      ? (paymentAlert || schedulingReceiptRequired || (shouldQueuePriceHolding && automationPlan.procedure === 'lipo_papada')) &&
          commitmentResult.responseData?.created !== true && commitmentResult.responseData?.duplicate !== true
        ? "receipt_unconfirmed"
        : commitmentResult.responseData?.duplicate
          ? "duplicate"
          : "completed"
      : commitmentResult.errorCode;
  }

  if (extremeNightDeferral) {
    let morningConversation = conversationHistoryWithCurrent;
    let acknowledgementBody = "";

    if (shouldQueueExtremeNightAcknowledgement) {
      extremeNightAcknowledgementQueued = true;
      const initialConsultation = normalizedMessageType === "text" && patientAutomationReady &&
        delivery.professional === "amanda" && automationPlan.professional === "amanda" &&
        automationPlan.route === "standard_reply" && automationPlan.automaticAllowed &&
        !priorInteractionKnown && !patientRelationship?.knownPatient &&
        !patientRelationship?.hasPendingHumanTask && !delivery.pendingCommitments?.length &&
        !conversationHistory.some(turn => turn.role === "assistant");
      const block = initialConsultation && coalesceUnansweredPatientBlock({
        currentText: text, currentEventId: String(eventId), currentAt: contactAt,
        professional:delivery.professional, opportunityId:delivery.opportunityId,
        recentConversation: conversationHistory, currentTemplateId: prefillTemplateId,
      });
      const blockPlan = block?.coalesced ? planAutomation({text:block.text, messageType:"text"}) : automationPlan;
      const consultationDetails = block && blockPlan.route === "standard_reply" &&
        blockPlan.automaticAllowed && blockPlan.professional === "amanda" ? nightConsultationDetails(block.text) : "";
      acknowledgementBody = buildExtremeNightAcknowledgement({
        patientName: patientDisplayName, procedure: automationPlan.procedure,
        currentText: text, messageType: normalizedMessageType, consultationDetails,
      });
      const acknowledgementResult = await sendCurrentInboundReply({
        from: String(message.to || ""),
        to: phone,
        eventId: `${String(eventId)}-extreme-night-acknowledgement`,
        revisionEventId: String(eventId),
        body: acknowledgementBody,
        canonicalReply: consultationDetails ? acknowledgementBody : undefined,
        currentText: text || "A paciente enviou uma foto.",
        recentConversation: conversationHistory,
        conversationAction,
        replyDebounceMarkerStatus,
        patientRelationship,
        opportunityId: delivery.opportunityId,
        professional: delivery.professional,
      });
      patientDeliveryIssue ??= acknowledgementResult.deliveryIssue;
      extremeNightAcknowledgementSent =
        acknowledgementResult.status === "completed";
      extremeNightAcknowledgementStatus =
        acknowledgementResult.status;
      logPatientReplyResult(
        `${String(eventId)}-extreme-night-acknowledgement`,
        phone,
        acknowledgementResult,
      );

      if (extremeNightAcknowledgementSent) {
        const memoryResult = await appendConversationTurn({
          phone,
          role: "assistant",
          text: acknowledgementBody,
          eventId: `${String(eventId)}:extreme-night-acknowledgement`,
          source: "bruna",
        });
        morningConversation = toOpenAIConversation(
          memoryResult.historyAfter,
        );
      }
    }

    const receivedAtMs = new Date(contactAt || Date.now()).getTime();
    const scheduleBase = Number.isFinite(receivedAtMs)
      ? receivedAtMs
      : Date.now();
    const morningAt = nextHumanResumeServiceTime(
      scheduleBase,
      process.env,
    );
    const morningSchedule = await scheduleMorningImpl(
      {
        phone,
        from: String(message.to || ""),
        eventId: String(eventId),
        patientName: patientDisplayName,
        text: text || "A paciente enviou uma foto.",
        messageType: normalizedMessageType || "text",
        platform: attribution.platform,
        reference: attribution.reference,
        referenceCategory: attribution.referenceCategory,
        procedure: automationPlan.procedure,
        templateId: prefillTemplateId,
        referralContext,
        recentConversation: morningConversation,
        expectedHumanGeneration:
          humanResumeControl?.generation || "",
        receivedAt: new Date(scheduleBase).toISOString(),
        morningResume: true,
      },
      {
        now: scheduleBase,
        delayMs: Math.max(1, morningAt - scheduleBase),
      },
    );
    extremeNightMorningResumeStatus = morningSchedule.status;

    if (shouldQueueExtremeNightEmail) {
      const emailPromise = completeExtremeNightEmail({
        eventId: `${patientDeliveryIssue ? deliveryReviewEventId : String(eventId)}-extreme-night-morning`,
        requireReceipt: Boolean(patientDeliveryIssue),
        patientName: patientDisplayName,
        patientPhone: phone,
        messageText: (patientDeliveryIssue === "rejected_403" ? "A YCloud recusou a confirmação (HTTP 403).\n" : "") + buildExtremeNightEmailAlert({
          review: !explicitNightPause && !humanTakeoverActive && normalizedMessageType === "text" &&
            automationPlan.route === "standard_reply" && !siteTimes?.addition &&
            newPatientReview({night:true, newContact:alertInput.newContact, reason:automationPlan.reason,
              professional:automationPlan.professional, text, relationship:patientRelationship}),
          patientName: patientDisplayName,
          messageText:
            text || "A paciente enviou uma foto.",
          procedure: automationPlan.procedure,
          messageType: normalizedMessageType,
          recentConversation: extremeNightAcknowledgementSent
            ? [...conversationHistoryWithCurrent,{role:"assistant",source:"bruna",text:acknowledgementBody}]
            : conversationHistoryWithCurrent,
          acknowledgementSent: extremeNightAcknowledgementSent,
          scheduleStatus: morningSchedule.status,
          explicitPause: explicitNightPause,
          reviewOnly: automationPlan.reason === "surgical_cardiology_package" || Boolean(siteTimes?.addition),
        }),
      });
      extremeNightEmailStatus = "queued";
      if (!patientDeliveryIssue && typeof context?.waitUntil === "function") {
        try {
          context.waitUntil(emailPromise);
        } catch {
          const emailResult = await emailPromise;
          extremeNightEmailStatus = emailResult.status;
        }
      } else {
        const emailResult = await emailPromise;
        extremeNightEmailStatus = emailResult.status;
      }
    }
  }

  if (
    delivery.ok &&
    !extremeNightDeferral &&
    humanTakeoverActive &&
    automationMode === "active" &&
    !suppressExactDuplicate &&
    conversationAction.scheduleHumanResume
  ) {
    const scheduleResult = await scheduleHumanResume(
      {
        phone,
        from: String(message.to || ""),
        eventId: String(eventId),
        patientName: patientDisplayName,
        text,
        messageType: String(message.type || ""),
        platform: attribution.platform,
        reference: attribution.reference,
        referenceCategory: attribution.referenceCategory,
        procedure: humanContextPlan.procedure,
        professional: delivery.professional,
        opportunityId: delivery.opportunityId,
        patientRelationship,
        templateId: prefillTemplateId,
        referralContext,
        recentConversation: conversationHistoryWithCurrent,
        expectedHumanGeneration:
          humanResumeControl?.generation || "",
        receivedAt: String(
          message.sendTime || payload.createTime || "",
        ),
      },
      { delayMs: HUMAN_RESUME_DELAY_MS },
    );
    humanResumeScheduleStatus = scheduleResult.status;
  } else if (
    delivery.ok &&
    !extremeNightDeferral &&
    humanTakeoverActive &&
    automationMode === "active" &&
    !suppressExactDuplicate
  ) {
    const cancelResult =
      await cancelPendingHumanResume(phone, {
        eventId: String(eventId),
        receivedAt: String(message.sendTime || payload.createTime || ""),
      });
    humanResumeScheduleStatus =
      cancelResult.status === "completed"
        ? "cancelled_no_pending_request"
        : cancelResult.status;
  }

  if (
    professionalFactReview &&
    delivery.ok &&
    !extremeNightDeferral &&
    !humanTakeoverActive &&
    !suppressExactDuplicate &&
    automationMode === "active"
  ) {
    const partialReplyResult = await sendCurrentInboundReply({
      from: String(message.to || ""),
      to: phone,
      eventId: `${String(eventId)}-verified-partial`,
      revisionEventId: String(eventId),
      body: professionalFactReview.safeReply,
      currentText: text,
      recentConversation: conversationHistory,
      conversationAction,
      replyDebounceMarkerStatus,
      patientRelationship,
      opportunityId: delivery.opportunityId,
      professional: delivery.professional,
    });
    professionalFactReplySent =
      partialReplyResult.status === "completed";
    patientDeliveryIssue ??= partialReplyResult.deliveryIssue;
    professionalFactReplyStatus = partialReplyResult.status;
    logPatientReplyResult(
      `${String(eventId)}-verified-partial`,
      phone,
      partialReplyResult,
    );

    if (professionalFactReplySent) {
      await appendConversationTurn({
        phone,
        role: "assistant",
        text: professionalFactReview.safeReply,
        eventId: `${String(eventId)}:verified-partial`,
        source: "bruna",
      });
    }
  }

  let reviewAlertReceipt = null;
  let reviewSuggestionStatus;
  // A team alert can be marked urgent either by the original plan or by the
  // later review. Reuse the same durable receipt across worker retries.
  let urgentAlertPending = alertInput.urgent === true;
  const durableIntakeAvailable = recoverableInbound && (backgroundExecution ||
    recoveryRegistration.status === "completed" || (recoveryRegistration.status === "duplicate" &&
      recoveryRegistration.reason === "already_pending"));
  const deliverReviewAlert = async (reviewInput) => {
    const urgent = reviewInput.urgent === true;
    if (urgent) urgentAlertPending = true;
    const notifyTeam = () => completeReviewAlert(reviewInput);
    const durableReview = (paymentAlert || urgent || schedulingReceiptRequired) && durableIntakeAvailable;
    const receipt = durableReview
      ? await ensureCareAlertImpl({ eventId: String(eventId), rawBody, ...(urgent ? { urgent: true } : {}) }, notifyTeam)
      : await notifyTeam();
    if (urgent) urgentAlertPending = receipt?.status !== "completed" && receipt?.emailStatus !== "completed";
    return receipt;
  };
  if (shouldQueueReviewAlert) {
    const reviewInput = professionalFactReview
        ? {
            ...alertInput,
            messageText: buildProfessionalFactReviewAlert({
              review: professionalFactReview,
              patientMessage: text,
              safeReplySent: professionalFactReplySent,
            }),
          }
        : prepareReviewAlertInput(examReturn ? {
            ...alertInput, messageText: examReturn.teamRequest + "\n" + text,
          } : alertInput, {
            decision: semanticReviewAssessment?.decision,
            plan: automationPlan, preference: faceHandoff ? facePreference : null,
          });
    reviewSuggestionStatus = reviewInput.reviewSuggestionStatus || (professionalFactReview ? "ready_in_context" : undefined);
    const alertPromise = deliverReviewAlert(reviewInput);
    reviewAlertQueued = true;

    if (reviewInput.urgent || receiptRequired || paymentAlert || shouldQueuePriceHolding || examReturn || schedulingReceiptRequired) {
      // A queued promise is not a delivered alert. Do not promise a return
      // until the existing transport has an accepted WhatsApp or email receipt.
      reviewAlertReceipt = await alertPromise;
    } else if (typeof context?.waitUntil === "function") {
      try {
        context.waitUntil(alertPromise);
      } catch {
        await alertPromise;
      }
    } else {
      await alertPromise;
    }
  }

  if (shouldQueueAppointmentReview) {
    const appointmentPromise = completeAppointmentReview({
      ...alertInput,
      professional: automationPlan.professional,
      procedure: automationPlan.procedure,
      preferenceText: text,
    });
    appointmentReviewQueued = true;

    if (faceHandoff) {
      reviewAlertReceipt = await appointmentPromise;
    } else if (typeof context?.waitUntil === "function") {
      try {
        context.waitUntil(appointmentPromise);
      } catch {
        await appointmentPromise;
      }
    } else {
      await appointmentPromise;
    }
  }

  const semanticPriceHoldingAllowed = !semanticAssessmentAttempted ||
    // Preserve the existing neutral procedure clarification when AI is not
    // configured. It quotes no price and makes no promise of a team response.
    (semanticReviewAssessment?.status === 'skipped' &&
      semanticReviewAssessment.errorCode === 'configuration_missing' && !automationPlan.procedure) ||
    (semanticReviewAssessment?.status === 'completed' &&
      semanticReviewAssessment.decision?.urgent !== true &&
      isSurgicalPriceReview(semanticReviewAssessment.decision));
  const reviewAlertDelivered = reviewAlertReceipt?.status === 'completed' || reviewAlertReceipt?.emailStatus === 'completed';
  // The new lipo holding can promise a return only when its canonical human
  // obligation exists and the team has received the alert. A failed write is
  // retryable through inbound recovery; it is never replaced by a verbal promise.
  const priceCommitmentRecorded = automationPlan.procedure !== 'lipo_papada' ||
    ['completed','duplicate'].includes(commitmentSyncStatus);
  if (shouldQueuePriceHolding && (!semanticPriceHoldingAllowed || !reviewAlertDelivered || !priceCommitmentRecorded)) {
    priceHoldingStatus = !semanticPriceHoldingAllowed ? 'semantic_review_veto' :
      !reviewAlertDelivered ? 'review_alert_failed' : 'review_commitment_failed';
  }
  if (shouldQueuePriceHolding && semanticPriceHoldingAllowed && reviewAlertDelivered && priceCommitmentRecorded) {
    priceHoldingQueued = true;
    const priceHoldingBody = buildSurgicalPriceHoldingReply({
      patientName: patientDisplayName,
      procedure: automationPlan.procedure,
      overnight: outsideHumanServiceHours,
      currentText: text,
      recentConversation: conversationHistory,
      introduceBruna: !priorInteractionKnown,
    });
    const priceHoldingResult = await sendCurrentInboundReply({
      from: String(message.to || ""),
      to: phone,
      eventId: `${String(eventId)}-price-holding`,
      revisionEventId: String(eventId),
      canonicalReply: priceHoldingBody,
      body: priceHoldingBody,
      currentText: text,
      recentConversation: conversationHistory,
      conversationAction,
      replyDebounceMarkerStatus,
      patientRelationship,
      opportunityId: delivery.opportunityId,
      professional: delivery.professional,
    });
    priceHoldingSent =
      priceHoldingResult.status === "completed";
    patientDeliveryIssue ??= priceHoldingResult.deliveryIssue;
    priceHoldingStatus = priceHoldingResult.status;
    logPatientReplyResult(
      `${String(eventId)}-price-holding`,
      phone,
      priceHoldingResult,
    );

    if (priceHoldingSent) {
      await appendConversationTurn({
        phone,
        role: "assistant",
        text: priceHoldingBody,
        eventId: `${String(eventId)}:price-holding`,
        source: "bruna",
      });
    }
  }

  if (shouldQueueOvernightHandoff) {
    overnightHandoffQueued = true;
    const overnightBody = buildOvernightHandoffMessage(
      overnightReason,
      {
        text,
        procedure: automationPlan.procedure,
      },
    );
    const overnightResult = await sendCurrentInboundReply({
      from: String(message.to || ""),
      to: phone,
      eventId: `${String(eventId)}-overnight-handoff`,
      revisionEventId: String(eventId),
      body: overnightBody,
      currentText: text,
      recentConversation: conversationHistory,
      conversationAction,
      replyDebounceMarkerStatus,
      patientRelationship,
      opportunityId: delivery.opportunityId,
      professional: delivery.professional,
    });
    overnightHandoffSent =
      overnightResult.status === "completed";
    patientDeliveryIssue ??= overnightResult.deliveryIssue;
    overnightHandoffStatus = overnightResult.status;
    logPatientReplyResult(
      `${String(eventId)}-overnight-handoff`,
      phone,
      overnightResult,
    );

    if (overnightHandoffSent) {
      await appendConversationTurn({
        phone,
        role: "assistant",
        text: overnightBody,
        eventId: `${String(eventId)}:overnight-handoff`,
        source: "bruna",
      });
    }
  }

  const schedulingRecorded = reviewAlertDelivered &&
    ["completed", "duplicate"].includes(commitmentSyncStatus);
  const review = semanticReviewAssessment?.decision;
  const includeConsultationFee = facePreference?.feeQuestion &&
    semanticReviewAssessment?.status === "completed" && review?.route === "standard_reply" &&
    review.confidence === "high" && review.automaticAllowed === true &&
    !review.urgent && review.professional === "amanda" && delivery.professional === "amanda" &&
    !patientRelationship?.knownPatient && !patientRelationship?.hasPendingHumanTask &&
    !conversationHistory.length && latestConsultationModality(text, conversationHistory) !== "remote";
  const faceReceipt = faceHandoff && schedulingRecorded &&
    conversationAction.allowHoldingReply && automationMode === "active" &&
    !semanticReviewAssessment?.decision?.urgent && !extremeNightDeferral
      ? buildFacePreferenceReceipt({ patientName: patientDisplayName, ...facePreference,
          feeReply: includeConsultationFee ? AMANDA_CONSULTATION_PRICE_REPLY : "" })
      : "";
  const providerReceipt = !refusesBot && ["other_professional_fee","human_requested","technique_question"].includes(automationPlan.reason) &&
    reviewAlertDelivered && automationMode === "active" && !extremeNightDeferral &&
    !humanTakeoverActive && !suppressExactDuplicate && !alertInput.urgent &&
    !blocksAutomatedPatientMessages(patientRelationship) && !patientRelationship?.hasPendingHumanTask &&
    !priorInteractionKnown && !delivery.pendingCommitments?.length && !semanticReviewAssessment?.decision?.urgent
      ? automationPlan.reason === "technique_question" ? "Olá! Sou a Bruna, assistente virtual da Clínica LIV. Encaminhei sua dúvida sobre " +
        (/endosc[oó]pic/i.test(ownText) ? "a técnica endoscópica" : /seda[çc][ãa]o/i.test(ownText) ? "a sedação" : "a anestesia") + " à equipe da Dra. Amanda para confirmar com ela."
      : automationPlan.reason === "human_requested" ? "Olá! Sou a Bruna, assistente da Clínica LIV. Encaminhei seu pedido de atendimento à equipe."
      : "Olá! Eu sou a Bruna, assistente da Clínica LIV Faria Lima. Encaminhei sua pergunta à equipe para confirmar se o profissional indicado atende aqui e qual é o valor da consulta."
      : "";
  const patientReplyBody = providerReceipt || faceReceipt || examReturn?.patientReply || buildPatientReply({
    currentText: automationPlan.currentText,
    replyCode: automationPlan.replyCode,
    patientName: patientDisplayName,
    procedure: automationPlan.procedure,
  });
  const shouldQueuePatientReply = Boolean(providerReceipt || faceReceipt) || (
    [
      "daniel_greeting_and_alert",
      "reactivation_notice",
    ].includes(automationPlan.route) &&
    conversationAction.allowAutomaticReply &&
    Boolean(patientReplyBody) &&
    (!examReturn || reviewAlertDelivered) &&
    delivery.ok &&
    !extremeNightDeferral &&
    shouldSendAutomaticPatientReply({
      mode: automationMode,
      plan: automationPlan,
      humanTakeoverToday: humanTakeoverActive,
      exactDuplicate: suppressExactDuplicate,
      schedulingRequest: appointmentReviewCandidate,
      reviewAlertConfigured: isReviewAlertConfigured(),
    }));

  if (shouldQueuePatientReply) {
    patientReplyQueued = true;
    const replyResult = await sendCurrentInboundReply({
      from: String(message.to || ""),
      to: phone,
      eventId: String(eventId),
      canonicalReply: patientReplyBody,
      body: patientReplyBody,
      currentText: text,
      recentConversation: conversationHistory,
      conversationAction,
      replyDebounceMarkerStatus,
      patientRelationship,
      opportunityId: delivery.opportunityId,
      professional: delivery.professional,
    });
    patientReplySent = replyResult.status === "completed";
    patientDeliveryIssue ??= replyResult.deliveryIssue;
    patientReplyStatus = replyResult.status;
    logPatientReplyResult(String(eventId), phone, replyResult);

    if (patientReplySent) {
      const memoryResult = await appendConversationTurn({
        phone,
        role: "assistant",
        text: patientReplyBody,
        eventId: `${eventId}:bruna`,
        source: "bruna",
      });

      writeOperationalLog({
        source: "conversation_memory_reply",
        category: "conversation_memory",
        reason: "reply_recorded",
        sourceId: eventId,
        fields: {
          status: memoryResult.status,
        },
      });
    }
  }

  const deterministicMarketingOpeningCandidate =
    automationPlan.marketingPrefill === true;
  const semanticTextAssessmentEligible =
    !refusesBot && isSemanticTextAssessmentEligible({
      delivery,
      automationMode,
      messageType: normalizedMessageType,
      text,
      exactDuplicate: suppressExactDuplicate,
    });
  const learningContext =
    (
      !refusesBot && !pendingHumanCommitmentAcknowledgement &&
      (
        immediateHumanContextContinuationCandidate ||
        (semanticTextAssessmentEligible && !semanticAssessmentAttempted) ||
        shouldLoadBotKnowledgeContext({
      patientAutomationReady,
      humanTakeoverActive,
      automationMode,
      messageType: message.type,
      automationPlan,
      appointmentReviewCandidate,
      appointmentNeedsPreference,
      professionalFactReview,
      approvedPriceReplyCandidate,
      deterministicMarketingOpeningCandidate,
        })
      )
    )
      ? await getBotKnowledgeContext({
          phone,
          eventId: String(eventId),
          opportunityId: delivery.opportunityId || "",
          professional: delivery.professional || "",
          question: text,
          procedure: openAIActivePlan.procedure || "",
        })
      : { candidates: [], pendingQuestion: null };
  const shouldQueueOpenAIShadow =
    !pendingHumanCommitmentAcknowledgement &&
    semanticTextAssessmentEligible &&
    automationMode === "shadow" &&
    !semanticAssessmentAttempted;
  const commonOpenAIActiveEligibility =
    !refusesBot && !pendingHumanCommitmentAcknowledgement &&
    patientAutomationReady &&
    !extremeNightDeferral &&
    automationMode === "active" &&
    String(message.type || "").toLowerCase() === "text" &&
    text.trim().length > 0 &&
    !appointmentReviewCandidate &&
    !suppressExactDuplicate &&
    !professionalFactReview;
  const shouldQueueOpenAIActive =
    commonOpenAIActiveEligibility &&
    (
      (
        !humanTakeoverActive &&
        automationPlan.route === "standard_reply" &&
        conversationAction.allowAutomaticReply &&
        automationPlan.professional !== "daniel"
      ) ||
      immediateHumanContextContinuationCandidate
    );
  const shouldQueueOpenAIAssessmentOnly = Boolean(
    !pendingHumanCommitmentAcknowledgement &&
      semanticTextAssessmentEligible &&
      automationMode === "active" &&
      !semanticAssessmentAttempted &&
      !shouldQueueOpenAIActive
  );
  let aiShadowQueued = false;
  let aiAssessmentOnlyQueued = false;

  if (shouldQueueOpenAIShadow) {
    semanticAssessmentAttempted = true;
    const shadowPromise = completeOpenAIShadow(
      {
        eventId: String(eventId),
        opportunityId: delivery.opportunityId,
        professional: delivery.professional,
        receivedAt: String(
          message.sendTime || payload.createTime || "",
        ),
        phone,
        text,
        platform: attribution.platform,
        procedure: openAIActivePlan.procedure,
        sourceReference: attribution.reference,
        referenceCategory: attribution.referenceCategory,
        patientProfileName: patientDisplayName,
        recentConversation: conversationHistory,
        previousConversationState: conversationSemanticState,
        priorInteractionKnown,
        referralContext,
        templateId: prefillTemplateId,
        patientRelationship:
          patientRelationshipPromptContext(
            patientRelationship,
          ),
        learningContext,
        replyContract: conversationAction.replyContract,
        deterministicUrgent:
          openAIActivePlan.reason === "possible_urgent_symptoms",
      },
      alertInput,
      reviewAlertQueued,
      automationPlan,
    );

    aiShadowQueued = true;

    if (typeof context?.waitUntil === "function") {
      try {
        context.waitUntil(shadowPromise);
      } catch {
        await shadowPromise;
      }
    } else {
      await shadowPromise;
    }
  }

  if (shouldQueueOpenAIAssessmentOnly) {
    semanticAssessmentAttempted = true;
    const assessmentPromise = completeOpenAIShadow(
      {
        eventId: String(eventId),
        opportunityId: delivery.opportunityId,
        professional: delivery.professional,
        receivedAt: String(
          message.sendTime || payload.createTime || "",
        ),
        phone,
        text,
        platform: attribution.platform,
        procedure: openAIActivePlan.procedure,
        sourceReference: attribution.reference,
        referenceCategory: attribution.referenceCategory,
        patientProfileName: patientDisplayName,
        recentConversation: conversationHistory,
        previousConversationState: conversationSemanticState,
        priorInteractionKnown,
        referralContext,
        templateId: prefillTemplateId,
        patientRelationship:
          patientRelationshipPromptContext(patientRelationship),
        learningContext,
        replyContract: conversationAction.replyContract,
        deterministicUrgent:
          openAIActivePlan.reason === "possible_urgent_symptoms",
      },
      alertInput,
      reviewAlertQueued,
      openAIActivePlan,
      "assessment",
    ).then(async (assessmentResult) => {
      await persistSemanticAssessmentState({
        phone,
        eventId: String(eventId),
        result: assessmentResult,
      });
      return assessmentResult;
    });
    aiAssessmentOnlyQueued = true;

    if (typeof context?.waitUntil === "function") {
      try {
        context.waitUntil(assessmentPromise);
      } catch {
        await assessmentPromise;
      }
    } else {
      await assessmentPromise;
    }
  }

  if (shouldQueueOpenAIActive) {
    semanticAssessmentAttempted = true;
    const recoveredRelationshipState =
      normalizePatientRelationship(patientRelationship).state;
    const routeAssessmentCanBeReusedForReply = Boolean(
      semanticRouteRecovered &&
        ![
          "appointment_scheduled",
          "consultation_completed",
          "surgical_planning",
          "active_postop",
          "former_patient",
          "known_patient",
        ].includes(recoveredRelationshipState)
    );
    const activePromise = completeOpenAIActive({
      deliverReviewAlert,
      backgroundReplyEligible: backgroundExecution && !humanResumeControl,
      writerRuntimeAvailable: backgroundExecution || typeof context?.waitUntil === "function",
      refreshInboundReplyContextImpl,
      input: {
        messageType: originalMessageType,
        routeStatus: delivery.routeStatus,
        firstContactEvidence: delivery.firstContactEvidence,
        eventId: String(eventId),
        opportunityId: delivery.opportunityId,
        professional: delivery.professional,
        receivedAt: String(
          message.sendTime || payload.createTime || "",
        ),
        phone,
        text,
        platform: attribution.platform,
        procedure: automationPlan.procedure,
        sourceReference: attribution.reference,
        referenceCategory: attribution.referenceCategory,
        patientProfileName: patientDisplayName,
        recentConversation: conversationHistory,
        previousConversationState: conversationSemanticState,
        priorInteractionKnown,
        referralContext,
        templateId: prefillTemplateId,
        patientRelationship:
          patientRelationshipPromptContext(
            patientRelationship,
          ),
        learningContext,
        replyContract: openAIConversationAction.replyContract,
        pendingCommitments: delivery.pendingCommitments,
        hasPendingHumanObligation: Boolean(
          delivery.pendingCommitments?.length || humanTakeoverActive || patientRelationship?.hasPendingHumanTask,
        ),
        deterministicUrgent:
          automationPlan.reason === "possible_urgent_symptoms",
      },
      alertInput,
      reviewAlertAlreadyQueued: reviewAlertQueued,
      plan: openAIActivePlan,
      humanTakeoverToday: humanTakeoverActive,
      exactDuplicate: suppressExactDuplicate,
      schedulingRequest: appointmentReviewCandidate,
      from: String(message.to || ""),
      to: phone,
      replyDebounceMarkerStatus,
      conversationAction: openAIConversationAction,
      patientRelationship,
      appointmentNeedsPreference,
      firstVisit,
      approvedPriceReplyKind,
      humanContextContinuationCandidate:
        immediateHumanContextContinuationCandidate,
      humanResumeGeneration:
        humanResumeControl?.generation || "",
      precomputedSemanticResult: routeAssessmentCanBeReusedForReply
        ? semanticRouteAssessment
        : null,
    }).then(outcome => urgentAlertPending
      ? { status: "failed", errorCode: "urgent_alert_unconfirmed", replySent: false }
      : outcome);

    aiActiveQueued = true;

    const mustFinishBeforeAcknowledgement =
      shouldAwaitActiveReplyBeforeAcknowledgement({
        deterministicReply:
          deterministicMarketingOpeningCandidate ||
          isFaceTimesOpening(text) ||
          appointmentNeedsPreference ||
          approvedPriceReplyCandidate,
        recoveryRegistration,
      });
    const registerActiveOutcome = (outcome) => {
      patientDeliveryIssue ??= outcome?.deliveryIssue;
      aiActiveStatus = outcome?.status || "failed";
      const code = outcome?.errorCode || "";
      aiActiveReason = /^(?:[a-z][a-z0-9_]{0,63}|unapproved_entity:(?:money|duration|percentage|url|phone|hospital|professional))$/.test(code) ? code : "";
      if (aiActiveReason && !outcome.replySent) writeOperationalLog({
        source:"openai_active_no_reply", category:"reply_control", reason:aiActiveReason, sourceId:String(eventId),
      });
      aiReviewTopic = outcome?.reviewTopic;
      aiActiveReplySent = outcome?.replySent === true;
      if (outcome?.commitmentSyncStatus === "reused_pending") {
        commitmentSyncStatus = outcome.commitmentSyncStatus;
        priceHoldingStatus = outcome.priceHoldingStatus;
      }

      if (outcome?.replyKind === "appointment_preference") {
        appointmentPreferenceReplySent =
          outcome.replySent === true;
        appointmentPreferenceReplyStatus =
          outcome.deliveryStatus || outcome.status || "failed";
      }

      if (
        ["initial_information", "lifting_range", "otoplasty_range", "blefaroplastia_range"].includes(
          outcome?.replyKind,
        )
      ) {
        approvedPriceReplyQueued = true;
        approvedPriceReplySent = outcome.replySent === true;
        approvedPriceReplyStatus =
          outcome.deliveryStatus || outcome.status || "failed";
      }
    };

    if (
      typeof context?.waitUntil === "function" &&
      !mustFinishBeforeAcknowledgement
    ) {
      aiActiveStatus = "deferred";
      const trackedActivePromise = settleDeferredInboundRecovery(
        activePromise,
        {
          eventId: String(eventId),
          rawBody,
          outcome: immediateHumanContextContinuationCandidate
            ? "processed"
            : humanTakeoverActive
            ? "human_takeover"
            : "processed",
        },
      );
      try {
        context.waitUntil(trackedActivePromise);
      } catch {
        const outcome = await trackedActivePromise;
        registerActiveOutcome(outcome);
      }
    } else {
      const outcome = await activePromise;
      registerActiveOutcome(outcome);
    }
  }

  if (shouldQueueImageAcknowledgement) {
    imageAcknowledgementQueued = true;
    const hasPreviousClinicReply = conversationHistory.some(
      (turn) =>
        turn?.role === "assistant" ||
        ["bruna", "equipe_humana"].includes(turn?.source),
    );
    const imageAcknowledgementBody =
      buildImageAcknowledgementReply({
        patientName: patientDisplayName,
        greetPatient: !hasPreviousClinicReply,
        introduceBruna:
          !hasPreviousClinicReply &&
          patientRelationship?.knownPatient !== true,
      });
    const imageAcknowledgementResult =
      await sendCurrentInboundReply({
        from: String(message.to || ""),
        to: phone,
        eventId: `${String(eventId)}-image-acknowledgement`,
        revisionEventId: String(eventId),
        clinicIdentity: true,
        canonicalReply: imageAcknowledgementBody,
        body: imageAcknowledgementBody,
        currentText: text,
        recentConversation: conversationHistory,
        conversationAction,
        replyDebounceMarkerStatus,
        patientRelationship,
        opportunityId: delivery.opportunityId,
        professional: delivery.professional,
        replyKind: "media",
        replyFamily: "image_acknowledgement",
      });
    patientDeliveryIssue ??= imageAcknowledgementResult.deliveryIssue;
    imageAcknowledgementSent =
      imageAcknowledgementResult.status === "completed";
    imageAcknowledgementStatus =
      imageAcknowledgementResult.status;
    logPatientReplyResult(
      `${String(eventId)}-image-acknowledgement`,
      phone,
      imageAcknowledgementResult,
    );

    if (imageAcknowledgementSent) {
      await appendConversationTurn({
        phone,
        role: "assistant",
        text: imageAcknowledgementBody,
        eventId: `${String(eventId)}:image-acknowledgement`,
        source: "bruna",
      });
    }
  }

  if (shouldQueueMissingTextClarification) {
    missingTextClarificationQueued = true;
    const clarificationBody =
      buildMissingInboundTextClarificationReply({
        patientName: patientDisplayName,
        introduceBruna:
          !priorInteractionKnown && !isKnownPatientRelationship(patientRelationship),
        professional: delivery.professional || "unknown",
      });
    const clarificationResult = await sendCurrentInboundReply({
      from: String(message.to || ""),
      to: phone,
      eventId: `${String(eventId)}-missing-text-clarification`,
      revisionEventId: String(eventId),
      canonicalReply: clarificationBody,
      body: clarificationBody,
      currentText: "Mensagem recebida sem conteúdo textual disponível.",
      recentConversation: conversationHistory,
      conversationAction,
      replyDebounceMarkerStatus,
      patientRelationship,
      opportunityId: delivery.opportunityId,
      professional: delivery.professional,
    });
    missingTextClarificationSent =
      clarificationResult.status === "completed";
    patientDeliveryIssue ??= clarificationResult.deliveryIssue;
    missingTextClarificationStatus = clarificationResult.status;
    logPatientReplyResult(
      `${String(eventId)}-missing-text-clarification`,
      phone,
      clarificationResult,
    );

    if (missingTextClarificationSent) {
      await appendConversationTurn({
        phone,
        role: "assistant",
        text: clarificationBody,
        eventId: `${String(eventId)}:missing-text-clarification`,
        source: "bruna",
      });
    }
  }

  if ((reviewAlertQueued || appointmentReviewQueued) && delivery.ok) {
    await recordOperationalEvent({
      eventId: `${String(eventId)}-human-handoff`,
      parentEventId: String(eventId),
      opportunityId: delivery.opportunityId,
      phone,
      professional: delivery.professional,
      type: "human_handoff_queued",
      source: "bruna",
      at: new Date().toISOString(),
      outcome: "queued",
      ...operationalDecisionMetadata({
        decision: semanticReviewAssessment?.decision,
        plan: automationPlan,
        relationship: patientRelationship,
        gateResult: "review",
        reviewSuggestionStatus,
        gateReason: reviewAlertQueued
          ? "human_review_alert_queued"
          : "appointment_review_queued",
        model: semanticReviewAssessment?.model,
        receivedAt: contactAt,
      }),
    });
  }

  // The morning email already requests a manual check. Reuse its receipt and
  // event key even when the patient acknowledgement was refused.
  const deliveryNight = Boolean(patientDeliveryIssue) &&
    (extremeNightAcknowledgementQueued || Boolean(outboundDeliveryIssue(originalReplyStatuses[receiptSuffixes.indexOf(nightSuffix)])));
  // A hint for the local supervisor, never permission to send. Only the
  // operator can verify the live browser, current queue and conversation.
  const webFallback = patientDeliveryIssue === "rejected_403" &&
    automationMode === "active" && delivery.ok && delivery.routed === true && !deliveryNight && !extremeNightActive &&
    !explicitNightPause && !humanTakeoverActive && !patientRelationship?.hasPendingHumanTask &&
    !blocksAutomatedPatientMessages(patientRelationship) && !urgentAlertPending && !alertInput.urgent &&
    !priorReceipts.some(status => status === "sent" || status === "sending") &&
    !priorReceipts.includes("uncertain") && !aiActiveReplySent && !patientReplySent &&
    !["contact_refused","human_requested"].includes(automationPlan.reason)
    ? "review_in_chrome" : "manual_review";
  let deliveryEmailStatus = deliveryNight ? extremeNightEmailStatus : "not_queued";
  if (patientDeliveryIssue && !extremeNightAcknowledgementQueued && !urgentAlertPending && !humanTakeoverActive && delivery.ok) {
    const email = await sendReviewAlertEmailCopy(deliveryReviewInput({
      eventId: deliveryReviewEventId, phone, issue: patientDeliveryIssue, night: deliveryNight, webFallback,
    }));
    deliveryEmailStatus = email.status;
  }
  if (patientDeliveryIssue) {
    writeOperationalLog({
      source: "patient_delivery_review", category: "review_alert_delivery",
      reason: patientDeliveryIssue, sourceId: String(eventId),
      fields: {status: deliveryEmailStatus, humanTakeoverToday: humanTakeoverActive, webFallback},
    });
  }
  const terminalSendStatuses = new Set([
    "completed",
    "duplicate",
    "blocked",
    "blocked_contact_preference",
    "superseded",
  ]);
  const leadRoutingFinished =
    delivery.ok &&
    (
      delivery.routed !== false ||
      delivery.routeStatus === "nonlead" ||
      semanticRouteClarificationSent ||
      (["other_professional_fee","human_requested","technique_question"].includes(automationPlan.reason) && reviewAlertDelivered)
    );
  const automaticWorkFinished =
    (!patientDeliveryIssue || humanTakeoverActive) &&
    leadRoutingFinished &&
    !urgentAlertPending &&
    (!paymentAlert || (reviewAlertDelivered &&
      (!patientCommitment || ["completed", "duplicate"].includes(commitmentSyncStatus)))) &&
    (!receiptRequired || !shouldQueueReviewAlert || reviewAlertDelivered) &&
    (!examReturn || !shouldQueueReviewAlert || reviewAlertDelivered) &&
    (!schedulingReceiptRequired || schedulingRecorded) &&
    (!shouldQueuePriceHolding || (reviewAlertDelivered && priceCommitmentRecorded)) &&
    (!aiActiveQueued || !["failed", "deferred"].includes(aiActiveStatus)) &&
    (!priceHoldingQueued || terminalSendStatuses.has(priceHoldingStatus)) &&
    (!approvedPriceReplyQueued || terminalSendStatuses.has(approvedPriceReplyStatus)) &&
    (!overnightHandoffQueued || terminalSendStatuses.has(overnightHandoffStatus)) &&
    (!imageAcknowledgementQueued || terminalSendStatuses.has(imageAcknowledgementStatus)) &&
    (!missingTextClarificationQueued || terminalSendStatuses.has(missingTextClarificationStatus)) &&
    (!semanticRouteClarificationQueued || terminalSendStatuses.has(semanticRouteClarificationStatus)) &&
    (!extremeNightAcknowledgementQueued || terminalSendStatuses.has(extremeNightAcknowledgementStatus)) &&
    (!extremeNightDeferral || ["scheduled", "waiting_human"].includes(extremeNightMorningResumeStatus)) &&
    (!patientReplyQueued || terminalSendStatuses.has(patientReplyStatus));
  let recoveryStatus = urgentAlertPending && durableIntakeAvailable ? "pending" : recoveryRegistration.status;
  if (
    recoveryRegistration.status !== "skipped" &&
    shouldCompleteInboundRecovery({
      automaticWorkFinished,
      recoveryRegistration,
      suppressExactDuplicate,
    })
  ) {
    const recoveryCompletion = await completeInboundRecovery(
      { eventId: String(eventId), rawBody },
      {
        outcome: humanTakeoverActive
          ? "human_takeover"
          : "processed",
      },
    );
    recoveryStatus = recoveryCompletion.status;
  }

  writeOperationalLog({
    source: "ycloud",
    category: "inbound_processing",
    reason: delivery.ok ? "processed" : "delivery_failed",
    sourceId: eventId,
    fields: {
      eventType: payload.type,
      messageType: message.type || null,
      platform: attribution.platform,
      hasReferral: Boolean(message.referral),
      referenceCategory: attribution.referenceCategory,
      leadDelivery: delivery.ok ? "success" : "failure",
      leadDeliveryFallbackActive,
      leadDeliveryAttempts: delivery.deliveryAttempts || 1,
      leadDeliveryRecoveredAfterRetry:
        delivery.recoveredAfterTransientFailure === true,
      leadDeliveryInitialError:
        delivery.initialDeliveryError || "none",
      leadDuplicate: delivery.duplicate === true,
      leadDuplicateReason: delivery.duplicateReason,
      recoveredExactDuplicate,
      leadInserted: delivery.inserted === true,
      leadUpdated: delivery.updated === true,
      humanTakeoverToday: humanTakeoverActive,
      sheetsHumanTakeoverToday:
        delivery.humanTakeoverToday === true,
      humanResumeControl:
        humanResumeControl?.status || null,
      humanResumeScheduleStatus,
      commitmentSyncStatus,
      conversationMemoryStatus,
      conversationHistorySource,
      patientAppointmentReplySyncStatus,
      conversationExpired,
      reactivationHandoffPending,
      conversationHistoryTurns: conversationHistory.length,
      downstreamStatus: delivery.httpStatus,
      downstreamError: delivery.errorCode,
      automationMode,
      automationRoute: automationPlan.route,
      marketingPrefill: automationPlan.marketingPrefill === true,
      conversationAction: conversationAction.action,
      conversationState: conversationAction.state,
      conversationOwner: conversationAction.owner,
      conversationNextAction: conversationAction.nextAction,
      reviewAlertQueued,
      appointmentReviewQueued,
      appointmentNeedsPreference,
      appointmentPreferenceReplySent,
      appointmentPreferenceReplyStatus,
      imageAcknowledgementQueued,
      imageAcknowledgementSent,
      imageAcknowledgementStatus,
      missingInboundText,
      inboundAvailability: unavailableInboundContent
        ? unsupportedInboundContent
          ? "upstream_unsupported"
          : "text_body_missing"
        : "available_or_nontext",
      unsupportedSubtype,
      unsupportedErrorCodes,
      missingTextClarificationQueued,
      missingTextClarificationSent,
      missingTextClarificationStatus,
      semanticAssessmentAttempted,
      semanticRouteAssessmentEligible,
      semanticRouteRecovered,
      semanticRouteRecoveryStatus,
      semanticRouteClarificationQueued,
      semanticRouteClarificationSent,
      semanticRouteClarificationStatus,
      extremeNightActive,
      extremeNightDeferral,
      explicitNightPause,
      extremeNightAcknowledgementQueued,
      extremeNightAcknowledgementSent,
      extremeNightAcknowledgementStatus,
      extremeNightMorningResumeStatus,
      extremeNightEmailStatus,
      overnightHandoffQueued,
      overnightHandoffSent,
      priceHoldingQueued,
      priceHoldingSent,
      approvedPriceReplyQueued,
      approvedPriceReplySent,
      approvedPriceReplyStatus,
      aiShadowQueued,
      aiAssessmentOnlyQueued,
      aiActiveQueued,
      aiActiveStatus,
      aiActiveReplySent,
      replyDebounceMarkerStatus,
      recoveryStatus,
    },
  });

  if (!delivery.ok) {
    return json(
      {
        received: false,
        error: "lead_delivery_failed",
        ...(urgentAlertPending ? { urgentAlertPending: true } : {}),
        downstreamStatus: delivery.httpStatus,
        downstreamError: delivery.errorCode,
        leadDeliveryAttempts: delivery.deliveryAttempts || 1,
        leadDeliveryInitialError:
          delivery.initialDeliveryError || "none",
        automaticWorkFinished: false,
      },
      502,
    );
  }

  // A media caption or a failed inline registration has no worker to retry.
  // Ask for redelivery of the signed event instead of acknowledging lost work.
  if (patientDeliveryIssue && !durableIntakeAvailable && !humanTakeoverActive &&
      !urgentAlertPending && deliveryEmailStatus !== "completed") {
    return json({received:false, leadRecorded:true, automaticWorkFinished:false,
      error:"delivery_review_unconfirmed", patientDeliveryIssue, deliveryReviewEventId, deliveryEmailStatus, deliveryNight},503);
  }
  if (urgentAlertPending && !durableIntakeAvailable) {
    return json({ received: false, leadRecorded: true, automaticWorkFinished: false,
      urgentAlertPending: true, recoveryStatus, error: "urgent_alert_unconfirmed" }, 503);
  }
  if (schedulingReceiptRequired && !schedulingRecorded && !durableIntakeAvailable) {
    return json({ received:false, leadRecorded:true, automaticWorkFinished:false,
      recoveryStatus, commitmentSyncStatus, error:"scheduling_review_unconfirmed" }, 503);
  }

  return json({
    received: true,
    leadRecorded: true,
    leadDeliveryAttempts: delivery.deliveryAttempts || 1,
    leadDeliveryRecoveredAfterRetry:
      delivery.recoveredAfterTransientFailure === true,
    leadRouted: delivery.routed !== false,
    leadRouteStatus: delivery.routeStatus || "resolved",
    automaticWorkFinished,
    ...(patientDeliveryIssue ? { patientDeliveryIssue, deliveryReviewEventId, deliveryEmailStatus, deliveryNight, webFallback } : {}),
    ...(urgentAlertPending ? { urgentAlertPending: true } : {}),
    leadInserted: delivery.inserted === true,
    leadUpdated: delivery.updated === true,
    humanTakeoverToday: humanTakeoverActive,
    sheetsHumanTakeoverToday:
      delivery.humanTakeoverToday === true,
    humanResumeControl:
      humanResumeControl?.status || null,
    humanResumeScheduleStatus,
    commitmentSyncStatus,
    duplicate: delivery.duplicate === true,
    duplicateReason: delivery.duplicateReason,
    recoveredExactDuplicate,
    conversationMemory: conversationMemoryStatus,
    conversationHistorySource,
    patientAppointmentReplySyncStatus,
    conversationExpired,
    reactivationHandoffPending,
    automation: {
      mode: automationMode,
      route: automationPlan.route,
      reason: automationPlan.reason,
      replyCode: automationPlan.replyCode,
      marketingPrefill: automationPlan.marketingPrefill === true,
      prefillTemplateId: automationPlan.prefillTemplateId || "",
      patientRelationship:
        automationPlan.patientRelationship?.state || "unknown",
    },
    conversationAction: {
      action: conversationAction.action,
      reason: conversationAction.reason,
      unresolvedRequest:
        conversationAction.unresolvedRequest,
      followupPolicy:
        conversationAction.followupPolicy,
      minimumFollowupDelayHours:
        conversationAction.minimumFollowupDelayHours,
    },
    reviewAlertQueued,
    appointmentReviewQueued,
    appointmentNeedsPreference,
    appointmentPreferenceReplySent,
    appointmentPreferenceReplyStatus,
    imageAcknowledgementQueued,
    imageAcknowledgementSent,
    imageAcknowledgementStatus,
    missingInboundText,
    unsupportedInboundContent,
    unavailableInboundContent,
    missingTextClarificationQueued,
    missingTextClarificationSent,
    missingTextClarificationStatus,
    semanticAssessmentAttempted,
    semanticRouteAssessmentEligible,
    semanticRouteRecovered,
    semanticRouteRecoveryStatus,
    semanticRouteClarificationQueued,
    semanticRouteClarificationSent,
    semanticRouteClarificationStatus,
    extremeNightActive,
    extremeNightDeferral,
    explicitNightPause,
    extremeNightAcknowledgementQueued,
    extremeNightAcknowledgementSent,
    extremeNightAcknowledgementStatus,
    extremeNightMorningResumeStatus,
    extremeNightEmailStatus,
    patientReplyQueued,
    patientReplySent,
    overnightHandoffQueued,
    overnightHandoffSent,
    priceHoldingQueued,
    priceHoldingSent,
    approvedPriceReplyKind,
    approvedPriceReplyQueued,
    approvedPriceReplySent,
    approvedPriceReplyStatus,
    directLiftingPriceQueued:
      approvedPriceReplyKind === "lifting_range" &&
      approvedPriceReplyQueued,
    directLiftingPriceSent:
      approvedPriceReplyKind === "lifting_range" &&
      approvedPriceReplySent,
    directOtoplastyPriceQueued:
      approvedPriceReplyKind === "otoplasty_range" &&
      approvedPriceReplyQueued,
    directOtoplastyPriceSent:
      approvedPriceReplyKind === "otoplasty_range" &&
      approvedPriceReplySent,
    aiShadowQueued,
    aiAssessmentOnlyQueued,
    aiActiveQueued,
    aiActiveStatus,
    aiActiveReason,
    aiReviewTopic,
    aiActiveReplySent,
    professionalFactReplySent,
    professionalFactReplyStatus,
    recoveryStatus,
  });
}

export default handleYCloudWebhook;

export const config = {
  // With durable intake enabled, text work runs in the authenticated background
  // worker. The default-off path retains the previous direct processing flow.
  path: "/api/ycloud/webhook",
};
