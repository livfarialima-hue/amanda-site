import { missingReplyTopics } from "./semantic-reply-policy.mjs";
import { openingContext } from "./marketing-prefill.mjs";
import { isAppointmentOfferAcceptance } from "./appointment-suggestions.mjs";
import {observeGateOutcome} from "./claim-observer-context.mjs";
import { turnEntityFailure } from "./turn-entity-source.mjs";
import { PAYMENT_CODE, PAYMENT_REASON, PAYMENT_COPY, inPersonPaymentQuestion } from "./consultation-payment.mjs";
import { directMedicalAssertionReason, individualClinicalConclusion, patterns } from "./gate-patterns.mjs";
import { falseHumanIdentityReason } from "./patient-facing-identity.mjs";
import { createHash, randomUUID } from "node:crypto";
import { asksForResults, getRecommendedSiteResource, declinesLink, isDirectSiteRequest, isUnrequestedRepeatedSiteUrl } from "./site-content.mjs";
import { assessReplyContinuity, patientRequestsRepetition } from "./reply-continuity.mjs";
import { getStore } from "@netlify/blobs";
import { appendConversationTurn } from "./conversation-memory.mjs";
import {
  CONVERSATION_ACTIONS,
  isExplicitDeferralWithoutRequest,
  isPatientDecisionPause,
  isReplyToHumanContextWithoutStandaloneRequest,
  isSimpleConversationClosing,
} from "./conversation-action-controller.mjs";
import { sendYCloudPatientText } from "./ycloud-patient-message.mjs";
import { recordDurableConversationTurn, prepareConversationLedgerReceipt,
  markConversationLedgerAccepted, completeConversationLedgerReceipt } from "./conversation-ledger.mjs";
import { hasInternalReferenceExposure } from "./internal-reference-guard.mjs";
import {
  hasClearFacialInterest, mentionsFacialFocus, priceSubjectQuestion, withoutNegatedSchedulingMentions,
  hasPossibleUrgentSymptoms, needsIndividualClinicalReview,
  careOrImageConsentQuestion, hasDeclinedPrice, needsMinorReview, needsPapadaStartingPriceReview, liftingOpeningDetails, consultationQuestionTopics,
} from "./patient-turn-context.mjs";
import { hasAssertedProtectedClaim } from "./protected-facts.mjs";
import { APPROVED_SURGICAL_RANGE_PATTERNS, containsApprovedSurgicalRange, containsPreviouslySharedLipoPapadaRange, containsPreviouslySharedBlefaroplastiaRange, hasBlefaroplastiaRangeScope, hasIsolatedLipoPapadaScope, hasOnlyApprovedSurgicalAmounts, hasApprovedGlobalSurgicalPriceDisclosure } from "./surgical-price-policy.mjs";
import {
  BRUNA_CONVERSION_EXPERIENCE_VERSION,
  BRUNA_CTA_TYPES,
  classifyBrunaCta,
  patientFacingPolicyLanguageReason,
} from "./bruna-conversion-experience.mjs";

const STORE_NAME = "liv-whatsapp-outbound-replies-v1";
const CLAIM_TTL_MS = 2 * 60 * 1_000;
const MAX_REPLY_LENGTH = 1_500;
const LIFTING_PRICE_GUIDE_PATTERN =
  /^https:\/\/draamandaschroeder\.com\.br\/conteudos\/quanto-custa-lifting-facial-sao-paulo\/?$/i;
const FACIAL_PRICE_GUIDE_PATTERN =
  /^https:\/\/draamandaschroeder\.com\.br\/conteudos\/quanto-custa-cirurgia-plastica-facial-sao-paulo\/?$/i;

function normalizedPhone(value) {
  const compact = String(value || "").replace(/[\s()-]/g, "");
  return /^\+\d{8,15}$/.test(compact) ? compact : "";
}

function limited(value, maximumLength = 1_500) {
  return Array.from(String(value || "").trim())
    .slice(0, maximumLength)
    .join("");
}

function normalizedText(value) {
  return limited(value)
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function urls(value) {
  return limited(value).match(/https?:\/\/[^\s)]+/gi) || [];
}

function withoutLinkBearingSentences(value, shouldRemove = () => true) {
  const linkMarker = "\uE000LIV_LINK\uE001";
  const marked = String(value || "").replace(
    /https?:\/\/[^\s)]+/gi,
    (match) => shouldRemove(match.replace(/[.!?,;]+$/, ""))
      ? `${linkMarker}${/[.!?]$/.test(match) ? match.slice(-1) : ""}`
      : match,
  );
  const kept = marked
    .split(/(?:\r?\n)+|(?<=[.!?])\s+/u)
    .filter((sentence) => !sentence.includes(linkMarker))
    .map((sentence) => sentence.trim())
    .filter(Boolean);

  return kept
    .join(" ")
    .replace(/\s+([,.;!?])/g, "$1")
    .replace(/[ \t]+/g, " ")
    .trim();
}

function withoutDisallowedTrailingCta(value, allowedCtaTypes = []) {
  const segments = String(value || "")
    .split(/(?:\r?\n)+|(?<=[.!?])\s+/u)
    .map((segment) => segment.trim())
    .filter(Boolean);
  if (!segments.length) return "";

  const trailingCtaType = classifyBrunaCta(segments.at(-1));
  if (!trailingCtaType || allowedCtaTypes.includes(trailingCtaType)) {
    return String(value || "").trim();
  }

  const original = String(value || "").trim();
  const trailingSegment = segments.at(-1);
  const trailingIndex = original.lastIndexOf(trailingSegment);
  return trailingIndex >= 0
    ? original.slice(0, trailingIndex).trim()
    : segments.slice(0, -1).join(" ").trim();
}

function declinedFurtherExplanation(currentText, recentConversation = []) {
  const patientTexts = [...recentConversation].reverse()
    .filter(turn => ['user','patient'].includes(turn?.role) || ['patient','paciente'].includes(turn?.source))
    .map(turn => turn?.text);
  for (const value of [currentText, ...patientTexts]) {
    const text = normalizedText(value);
    if (/\bnao\s+(?:(?:quero|preciso)(?:\s+mais)?(?:\s+de)?\s+(?:explicacoes?|detalhes)|precisa\s+(?:me\s+)?explicar)\b/.test(text)) return true;
    // A new explicit request reopens that information, without permanently
    // vetoing a later conversation after an earlier refusal.
    if (/\b(?:pode|poderia|quero|gostaria)\s+(?:me\s+|de\s+)?(?:explicar|detalhar|entender)\b/.test(text)) return false;
  }
  return false;
}

function allowsInformationalContinuation(conversationAction, currentText, recentConversation = []) {
  return conversationAction?.semanticReplyAuthorized === true &&
    conversationAction?.replyContract?.informationalContinuationAllowed === true &&
    !declinedFurtherExplanation(currentText, recentConversation);
}

export function conformOutboundReplyToContract({
  body, professional,
  conversationAction,
  currentText,
  recentConversation,
}) {
  let reply = String(body || "").trim();
  const direct = professional === "amanda" ? repeatedAvailabilityInvitation(reply, currentText, recentConversation) : null;
  if (direct !== null) reply = direct;
  const maxLinks = conversationAction?.replyContract?.maxLinks;
  if ([0, "0"].includes(maxLinks) && urls(reply).length > 0) {
    reply = withoutLinkBearingSentences(reply);
  }
  if (urls(reply).some(url => isUnrequestedRepeatedSiteUrl(url, { currentMessage: currentText, recentConversation }))) {
    reply = withoutLinkBearingSentences(reply, url => isUnrequestedRepeatedSiteUrl(url, { currentMessage: currentText, recentConversation }));
  }

  const contract = conversationAction?.replyContract || {};
  if (
    contract.experienceVersion === BRUNA_CONVERSION_EXPERIENCE_VERSION
  ) {
    reply = withoutDisallowedTrailingCta(
      reply,
      [...(Array.isArray(contract.allowedCtaTypes) ? contract.allowedCtaTypes : []),
        ...(allowsInformationalContinuation(conversationAction, currentText, recentConversation) ? [BRUNA_CTA_TYPES.INFORMATION] : [])],
    );
  }

  const continuity = assessReplyContinuity({ body: reply, currentMessage: currentText, recentConversation });
  return continuity.needsRevision ? "" : continuity.body;
}

function conversationContainsFacialPriceGuide(recentConversation) {
  return (Array.isArray(recentConversation)
    ? recentConversation
    : []
  ).some((turn) =>
    urls(turn?.text).some(
      (url) =>
        FACIAL_PRICE_GUIDE_PATTERN.test(url) ||
        LIFTING_PRICE_GUIDE_PATTERN.test(url),
    ),
  );
}

function isProtectedLiftingRangeReply(value, recentConversation = []) {
  const replyUrls = urls(value);
  const hasRequiredGuide = replyUrls.length === 1
    ? LIFTING_PRICE_GUIDE_PATTERN.test(replyUrls[0])
    : replyUrls.length === 0;
  return (
    containsApprovedSurgicalRange(value, "lifting_facial") &&
    hasApprovedGlobalSurgicalPriceDisclosure(value) &&
    hasRequiredGuide
  );
}

function isProtectedOtoplastyRangeReply(value, recentConversation = []) {
  const replyUrls = urls(value);
  const hasRequiredGuide = replyUrls.length === 1
    ? FACIAL_PRICE_GUIDE_PATTERN.test(replyUrls[0])
    : replyUrls.length === 0;
  return (
    containsApprovedSurgicalRange(value, "otoplastia") &&
    hasApprovedGlobalSurgicalPriceDisclosure(value) &&
    hasRequiredGuide
  );
}

function isProtectedCervicalRangeReply(value, recentConversation = []) {
  const replyUrls = urls(value);
  const hasRequiredGuide = replyUrls.length === 1
    ? FACIAL_PRICE_GUIDE_PATTERN.test(replyUrls[0])
    : replyUrls.length === 0;
  return (
    containsApprovedSurgicalRange(value, "lifting_cervical") &&
    hasApprovedGlobalSurgicalPriceDisclosure(value) &&
    hasRequiredGuide
  );
}

function questionCount(value) {
  return (String(value || "").match(/\?+/g) || []).length;
}

function semanticUnsafeReplyReason(
  value,
  conversationAction = {},
  recentConversation = [],
  currentText = '',
  paymentAuthorized = false,
) {
  const raw = String(value || "");
  const text = normalizedText(raw);
  const contract = conversationAction?.replyContract || {};
  const requestedGallery = contract.procedure && asksForResults(currentText)
    ? getRecommendedSiteResource({procedure:contract.procedure,currentMessage:currentText,recentConversation})?.url : "";
  // The price check normally permits a price guide only. The single matching
  // gallery is also allowed when explicitly requested. Check all amounts on raw.
  const rangeCopy = requestedGallery?.endsWith("#resultados") && urls(raw).length === 1 && urls(raw)[0] === requestedGallery
    ? raw.replace(requestedGallery, "") : raw;
  const protectedLiftingRange = isProtectedLiftingRangeReply(
    rangeCopy,
    recentConversation,
  );
  const protectedOtoplastyRange = isProtectedOtoplastyRangeReply(
    rangeCopy,
    recentConversation,
  );
  const protectedCervicalRange = isProtectedCervicalRangeReply(
    rangeCopy,
    recentConversation,
  );
  const protectedLipoPapadaRange = containsApprovedSurgicalRange(raw, 'lipo_papada') &&
    hasApprovedGlobalSurgicalPriceDisclosure(raw) && urls(rangeCopy).every(url => FACIAL_PRICE_GUIDE_PATTERN.test(url));
  const hasBlefaroplastiaRange = containsApprovedSurgicalRange(raw, 'blefaroplastia');
  const protectedBlefaroplastiaRange = hasBlefaroplastiaRange &&
    hasApprovedGlobalSurgicalPriceDisclosure(raw) && urls(rangeCopy).every(url => FACIAL_PRICE_GUIDE_PATTERN.test(url));
  const protectedApprovedRange =
    protectedLiftingRange || protectedCervicalRange || protectedOtoplastyRange || protectedLipoPapadaRange || protectedBlefaroplastiaRange;
  if ((protectedApprovedRange || /R\$\s*\d|\b\d+(?:[.,]\d+)?\s*(?:mil|reais)\b/i.test(raw)) &&
      (needsMinorReview(currentText, recentConversation) || hasPossibleUrgentSymptoms(currentText) ||
        needsIndividualClinicalReview(currentText))) return "surgical_range_not_authorized";
  if (protectedApprovedRange && (needsPapadaStartingPriceReview(currentText) || liftingOpeningDetails(currentText, recentConversation)?.conflict)) {
    return "surgical_range_not_authorized";
  }
  const bundleRangeAuthorized = contract.questionBundle === true && contract.sourceReason === 'consultation_question_bundle' &&
    ['lifting_price_range_direct', 'otoplasty_price_range_direct', 'lipo_papada_price_range_direct', 'blefaroplastia_price_range_direct'].includes(contract.surgicalPriceReason) &&
    contract.unresolvedIntents?.includes('price_surgery');
  const allowConsultationPrice = bundleRangeAuthorized && contract.unresolvedIntents?.includes('price_consultation');
  if (containsPreviouslySharedBlefaroplastiaRange(raw)) {
    const authorizedReason = contract.sourceReason === 'blefaroplastia_price_range_direct' ||
      (bundleRangeAuthorized && contract.surgicalPriceReason === 'blefaroplastia_price_range_direct');
    if (!protectedBlefaroplastiaRange || !authorizedReason || contract.procedure !== 'blefaroplastia' ||
        !hasBlefaroplastiaRangeScope(currentText, recentConversation)) return 'surgical_range_not_authorized';
    if (recentConversation.some(turn => (turn?.role === 'assistant' || ['bruna','human','human_team','equipe_humana'].includes(turn?.source)) &&
        containsPreviouslySharedBlefaroplastiaRange(turn.text))) return 'surgical_range_already_sent';
  }
  if (protectedLipoPapadaRange) {
    if ((!bundleRangeAuthorized && contract.sourceReason !== 'lipo_papada_price_range_direct') ||
        contract.procedure !== 'lipo_papada' || !hasIsolatedLipoPapadaScope(currentText, recentConversation)) return 'surgical_range_not_authorized';
    if (recentConversation.some(turn => (turn?.role === 'assistant' || ['bruna','human','human_team','equipe_humana'].includes(turn?.source)) &&
        containsPreviouslySharedLipoPapadaRange(turn.text))) return 'surgical_range_already_sent';
  }
  if (protectedApprovedRange && !hasOnlyApprovedSurgicalAmounts(raw, {allowConsultationPrice})) {
    return "unapproved_monetary_amount";
  }
  if (protectedApprovedRange && contract.sourceReason &&
      !['lifting_price_range_direct', 'otoplasty_price_range_direct', 'lipo_papada_price_range_direct', 'blefaroplastia_price_range_direct'].includes(contract.sourceReason) && !bundleRangeAuthorized) {
    return 'surgical_range_not_authorized';
  }
  if (protectedApprovedRange && contract.procedure && !containsApprovedSurgicalRange(raw, contract.procedure)) {
    return 'surgical_range_procedure_mismatch';
  }

  if (
    contract.experienceVersion === BRUNA_CONVERSION_EXPERIENCE_VERSION
  ) {
    const policyLanguageReason = patientFacingPolicyLanguageReason(raw);
    if (policyLanguageReason) return policyLanguageReason;
  }

  const identityReason = falseHumanIdentityReason(raw);
  if (identityReason) return identityReason;

  const genericTeamCheck =
    patterns.genericTeamCheck.test(raw);
  const namesConcreteTeamCheck =
    patterns.concreteTeamCheck.test(raw);
  if (
    (genericTeamCheck && !namesConcreteTeamCheck) ||
    patterns.genericReceipt.test(raw)
  ) {
    return "generic_holding_reply";
  }

  if (hasAssertedProtectedClaim(raw, "consultation_credit")) {
    return "consultation_credit_claim";
  }

  if (hasAssertedProtectedClaim(raw, "tax")) {
    return "tax_benefit_claim";
  }

  if (hasAssertedProtectedClaim(raw, "reimbursement")) {
    return "reimbursement_promise";
  }

  if (!paymentAuthorized && (
    patterns.installments.test(raw) ||
    patterns.percentDiscount.test(raw) ||
    patterns.interestTerms.test(raw)
  )) {
    return "unapproved_payment_specifics";
  }

  if (
    patterns.internalConfirmation.test(
      raw,
    )
  ) {
    return "internal_confirmation_language";
  }

  if (!protectedApprovedRange && !paymentAuthorized) {
    const amounts = raw.match(patterns.moneyAmount) || [];
    for (const amount of amounts) {
      const compact = amount.replace(patterns.amountSeparator, "").toLowerCase();
      const consultation500 =
        patterns.amandaFee.test(compact) && patterns.consultationTerm.test(raw) &&
        !patterns.cardiologyMention.test(raw);
      const danielConsultation =
        patterns.danielFee.test(compact) &&
        patterns.danielConsultation.test(raw);
      if (!consultation500 && !danielConsultation) {
        return "unapproved_monetary_amount";
      }
    }
  }

  if (
    hasAssertedProtectedClaim(raw, "appointment") &&
    contract.allowAppointmentConfirmation !== true
  ) {
    return "unverified_appointment_confirmation";
  }

  if (
    individualClinicalConclusion(raw, currentText) ||
    patterns.remoteIndication.test(raw) ||
    patterns.tissueAssessment.test(raw) ||
    patterns.bestProcedure.test(raw)
  ) {
    return "remote_diagnosis_or_indication";
  }

  if (
    patterns.medicalPromise.test(raw)
  ) {
    return "medical_or_result_promise";
  }

  const assertionReason = directMedicalAssertionReason(raw);
  if (assertionReason) return assertionReason;

  const menuTopicCount = [patterns.indicationTopic, patterns.recoveryTopic,
    patterns.priceTopic, patterns.scheduleTopic].filter(pattern => pattern.test(raw)).length;
  const specificContextClarification = allowsInformationalContinuation(conversationAction, currentText, recentConversation) &&
    conversationAction.semanticReplyCode === 'CONTEXT-CLARIFY-01' && menuTopicCount <= 1;
  if (
    patterns.menuOffer.test(raw)
    && !specificContextClarification
  ) {
    return "menu_like_continuation";
  }

  const maxQuestions = Number.isFinite(Number(contract.maxQuestions))
    ? Number(contract.maxQuestions)
    : null;
  if (maxQuestions !== null && questionCount(raw) > maxQuestions) {
    return "too_many_questions_for_context";
  }

  const maxLinks = Number.isFinite(Number(contract.maxLinks))
    ? Number(contract.maxLinks)
    : null;
  if (maxLinks !== null && urls(raw).length > maxLinks) {
    return "too_many_links_for_context";
  }

  const ctaPattern =
    patterns.cta;
  const containsCta = ctaPattern.test(withoutNegatedSchedulingMentions(raw));
  const classifiedCta = classifyBrunaCta(raw);
  const contextualInformationOffer = allowsInformationalContinuation(conversationAction, currentText, recentConversation) &&
    classifiedCta === BRUNA_CTA_TYPES.INFORMATION;
  if (contract.allowCta === false && containsCta && !contextualInformationOffer) {
    return "cta_not_allowed_for_context";
  }
  if (
    contract.experienceVersion === BRUNA_CONVERSION_EXPERIENCE_VERSION &&
    classifiedCta &&
    !(
      Array.isArray(contract.allowedCtaTypes) &&
      contract.allowedCtaTypes.includes(classifiedCta)
    )
    && !contextualInformationOffer
  ) {
    return "cta_type_not_allowed_for_context";
  }

  if (
    containsCta &&
    contract.sourceReason === "price_initial_information"
  ) {
    const approvedCervicalOffer =
      patterns.approvedCervicalOffer;
    const withoutApprovedOffer = raw.replace(approvedCervicalOffer, "");
    if (
      !approvedCervicalOffer.test(raw) ||
      ctaPattern.test(withoutApprovedOffer)
    ) {
      return "cta_not_allowed_for_context";
    }
  }

  if (contract.requirePhotoDistanceLimit === true) {
    const hasAcknowledgement =
      patterns.photoThanks.test(raw);
    const hasHumanPath =
      patterns.inPersonAssessment.test(raw) ||
      patterns.forwardedPhoto.test(raw) ||
      patterns.forwardedMessage.test(raw) ||
      patterns.teamReview.test(raw);
    const exposesMechanicalDisclaimer =
      patterns.mechanicalDiagnosis.test(raw) ||
      patterns.imageDisclaimer.test(raw);
    if (exposesMechanicalDisclaimer) {
      return "mechanical_photo_disclaimer";
    }
    if (!hasAcknowledgement || !hasHumanPath) {
      return "incomplete_photo_safety_reply";
    }
  }

  if (!text) return "empty_semantic_reply";
  return "";
}

function unsafeReplyContentReason(value) {
  const text = String(value || "");
  const normalized = normalizedText(text);
  if (patterns.reviewLink.test(text) ||
      (patterns.googleMention.test(normalized) && patterns.reviewTopic.test(normalized) && patterns.reviewRequest.test(normalized))) {
    return "google_review_requires_approved_care";
  }

  if (hasInternalReferenceExposure(text)) {
    return "internal_reference_exposure";
  }

  if (patterns.contactCard.test(text)) {
    return "contact_card_content";
  }
  if (patterns.namePlaceholder.test(text)) {
    return "unresolved_placeholder";
  }
  if (patterns.malformedClinicUrl.test(text)) {
    return "malformed_clinic_url";
  }
  if (patterns.duplicatedTime.test(text)) {
    return "duplicated_time";
  }

  return "";
}

function tokens(value) {
  return new Set(
    normalizedText(value)
      .split(" ")
      .filter((token) => token.length >= 3),
  );
}

function similarity(left, right) {
  const a = tokens(left);
  const b = tokens(right);
  if (a.size < 6 || b.size < 6) return 0;

  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection += 1;
  }
  return intersection / new Set([...a, ...b]).size;
}

function lastAssistantTurn(recentConversation) {
  return (Array.isArray(recentConversation) ? recentConversation : [])
    .slice()
    .reverse()
    .find((turn) => turn?.role === "assistant");
}

function lastConversationTurn(recentConversation) {
  const turns = Array.isArray(recentConversation)
    ? recentConversation
    : [];
  return turns.length ? turns[turns.length - 1] : null;
}

function hasClinicQuestion(turn) {
  const text = normalizedText(turn?.text);
  return (
    /\?/.test(String(turn?.text || "")) ||
    /\b(?:posso|podemos|pode|confirma|confirmar|prefere|gostaria|consegue|qual|quando|onde|como|quanto|horario|periodo|dia)\b/.test(
      text,
    )
  );
}

function patientIntroducesNewQuestion(value) {
  const raw = limited(value);
  const text = normalizedText(value)
    .replace(
      /^(?:(?:oi|ola|bom dia|boa tarde|boa noite)\s+)+/,
      "",
    )
    .trim();

  return (
    /\?/.test(raw) ||
    /^(?:como|qual|quais|quanto|quantos|quando|onde|por que|porque|quem|tem|ha|custa|atende|faz)\b/.test(
      text,
    ) ||
    /\b(?:pode|poderia|consegue|conseguem)\s+(?:me\s+)?(?:explicar|explica|informar|informa|dizer|diz|enviar|envia|confirmar|confirma|verificar|verifica|ajudar|ajuda)\b/.test(
      text,
    )
  );
}

function isContextualPatientAnswer(currentText, previousClinicTurn) {
  if (!hasClinicQuestion(previousClinicTurn)) return false;
  return !patientIntroducesNewQuestion(currentText);
}

function genericContextResetReason(reply) {
  const text = normalizedText(reply);

  if (
    /\b(?:como|em que) posso (?:te |lhe )?ajudar\b/.test(text) ||
    /\bqual (?:e )?(?:a )?sua (?:duvida|pergunta)\b/.test(text) ||
    /\bo que (?:voce )?gostaria de (?:saber|entender)\b/.test(text) ||
    // Courtesy does not make a specific clarification a generic reset.
    /\bpoderia\s+(?:me\s+)?(?:explicar|dizer)(?:\s+(?:um\s+pouco\s+)?(?:mais|melhor))?(?:\s+(?:isso|(?:a\s+)?(?:sua\s+)?(?:d[uú]vida|pergunta)|o\s+que\s+(?:voc[eê]\s+)?(?:deseja|quer|precisa)))?\s*(?=[.!?]|$)/i.test(String(reply || ""))
  ) {
    return "planned_reply_restarts_context";
  }

  return "";
}

function store(getStoreImpl = getStore) {
  return getStoreImpl({
    name: STORE_NAME,
    consistency: "strong",
  });
}

function replyKey(phone, eventId) {
  return createHash("sha256")
    .update(
      `liv-outbound-v1:${normalizedPhone(phone)}:${limited(eventId, 200)}`,
    )
    .digest("hex");
}

export function validateOutboundReply({
  body,
  currentText,
  recentConversation = [],
  conversationAction,
  professional, procedure, selectedCopy, patientRelationship,
}) {
  const rawReply = String(body || "").trim();
  if (Array.from(rawReply).length > MAX_REPLY_LENGTH) {
    return { allowed: false, reason: "reply_too_long" };
  }

  const reply = limited(rawReply, MAX_REPLY_LENGTH);
  if (!reply) return { allowed: false, reason: "empty_reply" };
  const contract = conversationAction?.replyContract;
  if (contract?.consultationNextStep === "answer_only" &&
      classifyBrunaCta(reply) === BRUNA_CTA_TYPES.AVAILABILITY) {
    return {allowed:false, reason:"cta_type_not_allowed_for_context"};
  }
  if (openingContext(currentText).stop && !conversationAction?.urgent) return {allowed:false,reason:"contact_refused"};
  if (declinesLink(currentText) && /https?:\/\/|www\.|\.com\.br\b/i.test(reply)) return {allowed:false,reason:"link_declined"};
  if (careOrImageConsentQuestion(currentText) && !conversationAction?.urgent &&
      /R\$|#resultados|agendar|marcar (?:a |uma )?consulta/i.test(reply)) return {allowed:false,reason:"care_review_required"};
  if ((selectedCopy || contract?.questionBundle) && conversationAction?.action !== CONVERSATION_ACTIONS.WAIT_TEAM &&
      missingReplyTopics(currentText,reply).length) return {allowed:false,reason:"missing_requested_topics"};
  if (contract?.questionBundle && conversationAction?.action !== CONVERSATION_ACTIONS.WAIT_TEAM) {
    const asked = consultationQuestionTopics(currentText);
    const required = {
      clinic_address:/pais leme/i, parking:/estacionamento pago/i, transit:/esta[çc][ãa]o pinheiros/i,
      both_modalities:/presencial/i, remote_consultation:/online|por v[ií]deo|teleconsulta/i,
      consultation_payment:/pix/i, invoice:/nota fiscal/i, combined_face:/rosto e pesco[çc]o/i,
      stay:/ficar em s[ãa]o paulo/i,
    };
    if (asked.some(topic => required[topic] && !required[topic].test(reply)) ||
        (asked.includes("combined_face") && Object.values(APPROVED_SURGICAL_RANGE_PATTERNS).some(pattern => pattern.test(reply)))) {
      return {allowed:false,reason:"incomplete_question_bundle"};
    }
  }
  if (hasDeclinedPrice(currentText)) {
    const topics = consultationQuestionTopics(currentText);
    const amounts = reply.match(patterns.moneyAmount) || [];
    const outsideRequest = amounts.some(amount => {
      const compact = amount.replace(patterns.amountSeparator, "").toLowerCase();
      const fee = patterns.amandaFee.test(compact) || patterns.danielFee.test(compact);
      return !topics.includes(fee ? "price_consultation" : "price_surgery");
    });
    const residual = reply.replace(patterns.moneyAmount, " ");
    if (outsideRequest || /\b(?:mil|reais)\b|\b(?:custa|fica|sai|valor|pre[cç]o|cirurgia|consulta)\b[^\d.!?\n]{0,30}\d{3,}/i.test(residual)) {
      return { allowed:false, reason:"price_declined" };
    }
  }

  if (mentionsFacialFocus(reply) &&
      !hasClearFacialInterest(currentText, recentConversation, conversationAction?.replyContract?.marketingPrefill)) {
    return { allowed: false, reason: "facial_focus_without_patient_context" };
  }

  const draftRisk = riscoTextoAmanda_(rawReply);
  const unsafeReason = unsafeReplyContentReason(reply) || (draftRisk !== "malformed_clinic_url" && draftRisk);
  if (unsafeReason) {
    return { allowed: false, reason: unsafeReason };
  }

  if (
    conversationAction?.pendingHumanCommitmentAcknowledged === true
  ) {
    return {
      allowed: false,
      reason: "pending_human_commitment_acknowledged",
    };
  }

  const action = conversationAction?.action;
  const permitted =
    action === CONVERSATION_ACTIONS.RESPOND ||
    (
      action === CONVERSATION_ACTIONS.WAIT_TEAM &&
      conversationAction?.allowHoldingReply === true
    );

  if (!permitted) {
    return {
      allowed: false,
      reason: "conversation_action_blocks_reply",
    };
  }

  if (action === CONVERSATION_ACTIONS.RESPOND &&
      conversationAction.replyContract?.sourceReason === "price_subject_clarification" &&
      reply !== priceSubjectQuestion(currentText)) {
    return { allowed: false, reason: "unresolved_price_subject" };
  }

  const semanticContextContinuation = Boolean(
    conversationAction?.semanticReplyAuthorized === true &&
      [
        "CONTEXT-CONTINUE-01",
        "CONTEXT-CLARIFY-01",
      ].includes(String(conversationAction?.semanticReplyCode || "")),
  );

  // Semantic continuation and stale queued candidates cannot override a pause.
  if (isPatientDecisionPause(currentText, recentConversation)) {
    return { allowed: false, reason: "patient_decision_pause" };
  }

  if (
    (
      isSimpleConversationClosing(currentText) ||
      isExplicitDeferralWithoutRequest(currentText)
    ) &&
    conversationAction?.followupPolicy !== "morning_resume" &&
    !semanticContextContinuation
  ) {
    return {
      allowed: false,
      reason: "patient_closed_or_deferred",
    };
  }

  const previousTurn = (Array.isArray(recentConversation)
    ? recentConversation
    : [])
    .slice()
    .reverse()
    .find(
      (turn) =>
        turn?.role === "assistant" ||
        ["bruna", "human", "equipe_humana"].includes(
          String(turn?.source || ""),
        ),
    ) || lastConversationTurn(recentConversation);
  const contextualPatientAnswer =
    previousTurn?.role === "assistant" &&
    isContextualPatientAnswer(currentText, previousTurn);

  if (
    isReplyToHumanContextWithoutStandaloneRequest(
      currentText,
      recentConversation,
    ) &&
    conversationAction?.semanticHumanContextReplyAuthorized !== true
  ) {
    return {
      allowed: false,
      reason: "patient_answer_belongs_to_human_context",
    };
  }

  if (contextualPatientAnswer) {
    const contextResetReason = genericContextResetReason(reply);
    if (contextResetReason) {
      return {
        allowed: false,
        reason: contextResetReason,
      };
    }
  }

  const paymentAuthorized = reply === PAYMENT_COPY && professional === "amanda" && !procedure &&
    selectedCopy?.professional === professional && !selectedCopy.procedure &&
    selectedCopy.replyCode === PAYMENT_CODE && selectedCopy.suggestedReply === reply &&
    conversationAction?.action === CONVERSATION_ACTIONS.RESPOND &&
    conversationAction.semanticReplyAuthorized === true && conversationAction.semanticReplyCode === PAYMENT_CODE &&
    conversationAction.replyContract?.sourceReason === PAYMENT_REASON &&
    conversationAction.replyContract.owner === "bruna" && conversationAction.replyContract.risk !== "red" &&
    !patientRelationship?.hasPendingHumanTask && !patientRelationship?.neverBotReply &&
    (!patientRelationship?.professional || patientRelationship.professional === "amanda") &&
    inPersonPaymentQuestion(currentText,recentConversation);
  const semanticUnsafeReason = semanticUnsafeReplyReason(
    reply,
    conversationAction,
    recentConversation,
    currentText,
    paymentAuthorized,
  );
  if (semanticUnsafeReason) {
    return { allowed: false, reason: semanticUnsafeReason };
  }
  // An existing style revision may remove a disallowed extra link. Still check the final copy.
  if (draftRisk) return { allowed: false, reason: draftRisk };

  if (assessReplyContinuity({ body: reply, currentMessage: currentText, recentConversation }).needsRevision) {
    return { allowed: false, reason: "reply_continuity_no_progress" };
  }

  const previousAssistant = lastAssistantTurn(recentConversation);
  const previousText = String(previousAssistant?.text || "");
  const replyUrls = urls(reply);
  const requestedSiteResource = isDirectSiteRequest(currentText) &&
    replyUrls.length > 0 && replyUrls.every(url =>
      /^https:\/\/(?:www\.)?draamandaschroeder\.com\.br(?:\/|$)/i.test(url));
  if (
    previousText && ((!patientRequestsRepetition(currentText) && !requestedSiteResource) ||
      Object.values(APPROVED_SURGICAL_RANGE_PATTERNS).some(pattern => pattern.test(reply))) &&
    (
      normalizedText(previousText) === normalizedText(reply) ||
      similarity(previousText, reply) >= 0.82
    )
  ) {
    return {
      allowed: false,
      reason: "substantially_repeated_reply",
    };
  }

  const previousUrls = new Set(
    (Array.isArray(recentConversation) ? recentConversation : [])
      .flatMap((turn) => urls(turn?.text))
      .map((url) => url.toLowerCase()),
  );
  const repeatedUrls = replyUrls.filter((url) =>
    previousUrls.has(url.toLowerCase()),
  );
  if (repeatedUrls.length > 0 && !requestedSiteResource) {
    return {
      allowed: false,
      reason: "repeated_resource",
    };
  }

  return { allowed: true, reason: "allowed", body: reply };
}

// Only these presentation failures can use the one existing bounded rewrite.
// The same content/safety validator remains mandatory after the rewrite.
export function replyStyleRevisionReason({ body, currentText, recentConversation = [], replyContract, conversationAction }) {
  if (!replyContract) return "";
  const gate = validateOutboundReply({ body, currentText, recentConversation,
    conversationAction: conversationAction || { action: CONVERSATION_ACTIONS.RESPOND, replyContract, semanticHumanContextReplyAuthorized: true } });
  return ["menu_like_continuation", "too_many_questions_for_context", "too_many_links_for_context",
    "cta_not_allowed_for_context", "cta_type_not_allowed_for_context"].includes(gate.reason) ? gate.reason : "";
}

// Rejection and ambiguity both close the patient send, but neither proves delivery.
export function outboundDeliveryIssue(status) {
  return ["rejected_403","uncertain","provider_rejected"].includes(status) ? status : undefined;
}

function receiptState(entry, now) {
  if (entry?.status === "sending" && !(Date.parse(entry.updatedAt) + CLAIM_TTL_MS > now)) return "uncertain";
  return entry?.status || "missing";
}

export async function readOutboundReplyStatus({ phone, eventId }, { getStoreImpl = getStore, now = Date.now() } = {}) {
  if (!normalizedPhone(phone) || !eventId) return "missing";
  try {
    const entry = await store(getStoreImpl).getWithMetadata(replyKey(normalizedPhone(phone), limited(eventId, 200)), {type:"json",consistency:"strong"});
    return receiptState(entry?.data, now);
  } catch {
    return getStoreImpl === getStore && process.env.NETLIFY !== "true" && !process.env.CONTEXT ? "missing" : "unavailable";
  }
}

export async function claimOutboundReply(
  { phone, eventId },
  {
    getStoreImpl = getStore,
    now = Date.now(),
  } = {},
) {
  const recipient = normalizedPhone(phone);
  const normalizedEventId = limited(eventId, 200);
  if (!recipient || !normalizedEventId) {
    return { status: "skipped", reason: "invalid_identity" };
  }

  try {
    const replyStore = store(getStoreImpl);
    const key = replyKey(recipient, normalizedEventId);
    const entry = await replyStore.getWithMetadata(key, {
      type: "json",
      consistency: "strong",
    });
    const existing = entry?.data;

    const issue = outboundDeliveryIssue(receiptState(existing, now));
    if (issue) return { status: "duplicate", reason: issue === "uncertain" ? "delivery_uncertain" : "provider_rejected", deliveryIssue: issue };
    if (["sent", "sending"].includes(existing?.status)) {
      return { status: "duplicate", reason: existing.status === "sent" ? "already_sent" : "delivery_uncertain" };
    }
    if (
      existing?.status === "processing" &&
      Number(existing.claimUntil || 0) > now
    ) {
      return { status: "duplicate", reason: "already_processing" };
    }

    const claimToken = randomUUID();
    const next = {
      version: 1,
      status: "processing",
      claimToken,
      claimUntil: now + CLAIM_TTL_MS,
      updatedAt: new Date(now).toISOString(),
    };
    const write = entry?.etag
      ? await replyStore.setJSON(
          key,
          next,
          { onlyIfMatch: entry.etag },
        )
      : await replyStore.setJSON(
          key,
          next,
          { onlyIfNew: true },
        );

    return write.modified
      ? {
          status: "completed",
          key,
          claimToken,
        }
      : {
          status: "duplicate",
          reason: "concurrent_claim",
        };
  } catch {
    if (
      getStoreImpl === getStore &&
      process.env.NETLIFY !== "true" &&
      !process.env.CONTEXT
    ) {
      return {
        status: "completed",
        key: `local-development:${replyKey(recipient, normalizedEventId)}`,
        claimToken: "local-development",
      };
    }
    return { status: "failed", reason: "storage_failed" };
  }
}

async function updateClaim(
  claim,
  status,
  {
    getStoreImpl = getStore,
    now = Date.now(),
  } = {},
) {
  if (!claim?.key || !claim?.claimToken) {
    return { status: "skipped" };
  }
  if (claim.claimToken === "local-development" && getStoreImpl === getStore &&
    process.env.NETLIFY !== "true" && !process.env.CONTEXT) {
    return { status: "completed" };
  }

  try {
    const replyStore = store(getStoreImpl);
    const entry = await replyStore.getWithMetadata(claim.key, {
      type: "json",
      consistency: "strong",
    });
    if (
      entry?.data?.claimToken !== claim.claimToken ||
      !entry?.etag
    ) {
      return { status: "superseded" };
    }

    const write = await replyStore.setJSON(
      claim.key,
      {
        ...entry.data,
        status,
        claimUntil: 0,
        updatedAt: new Date(now).toISOString(),
      },
      { onlyIfMatch: entry.etag },
    );
    return {
      status: write.modified ? "completed" : "superseded",
    };
  } catch {
    return { status: "failed" };
  }
}

export async function sendControlledPatientReply(args,deps) {
  const result=await deliverControlledReply(args,deps);
  observeGateOutcome(args,result);
  return result;
}

async function deliverControlledReply(
  {
    from,
    to,
    eventId,
    body,
    currentText,
    recentConversation,
    conversationAction,
    opportunityId = "",
    professional = "",
    procedure = "",
    selectedCopy,
    patientRelationship,
    parentEventId = eventId,
    requireExactBody = false,
    allowApprovedCopyFallback = false,
  },
  {
    sendYCloudPatientTextImpl = sendYCloudPatientText,
    recordDurableConversationTurnImpl = recordDurableConversationTurn,
    appendConversationTurnImpl = appendConversationTurn,
    getStoreImpl = getStore,
    now = Date.now(),
    beforeSendImpl = null,
    checkContactPreferenceImpl = null,
  } = {},
) {
  const validate = candidate => validateOutboundReply({
    body: conformOutboundReplyToContract({body:candidate, professional, conversationAction, currentText, recentConversation}),
    currentText, recentConversation, conversationAction, professional, procedure, selectedCopy, patientRelationship,
  });
  const checkEntities = candidate => turnEntityFailure({
    body:candidate, currentText, recentConversation, professional, procedure,
    contract:conversationAction?.replyContract, selectedCopy, patientRelationship, conversationAction,
  });
  let validation = validate(body);
  if (!validation.allowed) {
    return {
      status: "blocked",
      gateResult: "blocked",
      errorCode: validation.reason,
    };
  }

  if (requireExactBody && validation.body !== body) {
    return {status:"blocked", gateResult:"blocked", errorCode:"approved_copy_changed"};
  }
  const entityFailure = checkEntities(validation.body);
  if (entityFailure) {
    const exact = selectedCopy?.suggestedReply;
    const canUseExact = allowApprovedCopyFallback && !requireExactBody && !selectedCopy?.liveOffer &&
      !conversationAction?.urgent && /^unapproved_entity:(?:professional|money)$/.test(entityFailure) &&
      exact && exact !== body;
    const checked = canUseExact ? validate(exact) : null;
    if (!checked?.allowed || checked.body !== exact || checkEntities(checked.body)) {
      return {status:"blocked", gateResult:"blocked", errorCode:entityFailure};
    }
    validation = checked;
  }

  const claim = await claimOutboundReply(
    // A holding reply cannot contradict an answer delivered for this request.
    // Keep separate IDs for the ledger and intentional partial responses.
    { phone: to, eventId: conversationAction?.action === CONVERSATION_ACTIONS.WAIT_TEAM ? parentEventId : eventId },
    { getStoreImpl, now },
  );
  if (claim.status === "duplicate") {
    return {
      status: "duplicate",
      errorCode: claim.reason,
      ...(claim.deliveryIssue ? {deliveryIssue:claim.deliveryIssue} : {}),
    };
  }
  if (claim.status !== "completed") {
    return {
      status: "blocked",
      errorCode: "reply_claim_unavailable",
    };
  }

  const checkBeforeAttempt = async () => {
    try {
      if (!beforeSendImpl || await beforeSendImpl()) return null;
      await updateClaim(claim, "released", { getStoreImpl, now });
      return { status: "superseded", errorCode: "newer_activity_before_send" };
    } catch {
      // No provider call has happened. Keep this different from uncertain delivery.
      await updateClaim(claim, "released", { getStoreImpl, now });
      return { status: "deferred", errorCode: "pre_send_context_unavailable" };
    }
  };
  const initialCheck = await checkBeforeAttempt();
  if (initialCheck) return initialCheck;

  const turn = { phone: to, eventId: `${eventId}:bruna`, parentEventId,
    messageId: `bruna:${eventId}`, text: validation.body, at: new Date(now).toISOString(),
    source: "bruna", opportunityId, professional };
  // Preserve the existing explicit local-development path. Production always
  // requires durable storage; unit tests exercise that path with an injected store.
  const localDevelopment = claim.claimToken === "local-development";
  const receipt = localDevelopment ? { status: "completed", localDevelopment: true }
    : await prepareConversationLedgerReceipt(turn, { getStoreImpl, now, canReplacePreparedImpl: async () => {
      const entry = await store(getStoreImpl).getWithMetadata(claim.key, { type: "json", consistency: "strong" });
      return entry?.data?.status === "processing" && entry.data.claimToken === claim.claimToken;
    } });
  if (receipt.status !== "completed") return { status: receipt.status === "duplicate" ? "duplicate" : "blocked", errorCode: "ledger_receipt_unavailable" };
  // Read permission once per actual attempt, after preparing the durable receipt.
  // Recheck human activity below, including activity during the preference lookup.
  if (checkContactPreferenceImpl) {
    let preference;
    try {
      preference = await checkContactPreferenceImpl();
    } catch {
      preference = null;
    }
    if (preference?.shouldSend !== true) {
      await updateClaim(claim, "released", { getStoreImpl, now });
      return preference?.status === "blocked_contact_preference"
        ? { status: "blocked_contact_preference", errorCode: "contact_preference_no_bot" }
        : { status: "deferred", errorCode: "contact_preference_unavailable" };
    }
  }
  const finalCheck = await checkBeforeAttempt();
  if (finalCheck) return finalCheck;
  // The durable attempt marker is the last operation before invoking the provider.
  // All slow context checks run while the reservation is still retryable.
  const attempted = await updateClaim(claim, "sending", { getStoreImpl, now });
  if (attempted.status !== "completed") return { status: "blocked", errorCode: "reply_attempt_not_recorded" };
  let delivery;
  try {
    delivery = await sendYCloudPatientTextImpl({ from, to, eventId, body: validation.body });
  } catch {
    delivery = { status: "failed", errorCode: "request_failed", httpStatus: null };
  }
  const receiptStatus = delivery.status === "completed" ? "sent"
    : delivery.status === "failed" && delivery.httpStatus === 403 && delivery.errorCode === "http_error"
      ? "rejected_403" : delivery.errorCode === "provider_rejected" ? "provider_rejected" : "uncertain";
  // Retry the conditional receipt write, never the transport.
  let recorded = await updateClaim(claim, receiptStatus, { getStoreImpl, now });
  if (recorded.status === "failed") recorded = await updateClaim(claim, receiptStatus, { getStoreImpl, now });
  const receiptPending = recorded.status !== "completed";

  if (delivery.status === "completed") {
    const accepted = localDevelopment ? { status: "skipped" }
      : await markConversationLedgerAccepted(receipt, { getStoreImpl });
    // Save the exact delivered body before any slow external ledger/log call.
    // A timeout after provider acceptance must not erase the offer next turn.
    let memory;
    try {
      memory = await appendConversationTurnImpl({ ...turn, role: "assistant" }, { getStoreImpl, now });
    } catch { memory = { status: "failed" }; }
    let ledger;
    try { ledger = await recordDurableConversationTurnImpl(turn); }
    catch { ledger = { status: "failed" }; }
    if (ledger.status === "completed" && !localDevelopment) await completeConversationLedgerReceipt(receipt, { getStoreImpl });
    return {
      ...delivery,
      ...(receiptPending ? {deliveryIssue:"uncertain"} : {}),
      body: validation.body,
      conversationMemoryStatus: memory.status,
      conversationLedgerStatus: ledger.status,
      conversationLedgerRecovery: ledger.status === "completed" ? "not_needed" : accepted.status === "completed" ? "pending" : "manual_review",
    };
  }

  return { ...delivery, deliveryIssue: receiptStatus };
}

export { similarity as outboundReplySimilarity };

// Keep these checks in sync across the Sheets approval and WhatsApp delivery boundaries.
function riscoTextoAmanda_(value) {
  const raw = String(value || "");
  const t = raw.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ");
  if (/\b(?:voce pode aproveitar (?:que|o gancho)|sugestao de resposta\s*[:\-]|(?:responda|diga|explique) (?:a|para a|ao) paciente|(?:nota|orientacao) interna\s*:|copie e cole (?:a|o) (?:resposta|texto)|(?:prompt|system message)\s*:)/.test(t)) return "internal_instruction";
  if (/\[(?:dia|data|horario|opcao|outra opcao|segunda opcao|faixa|valor|resultado|escopo|itens|link|nome)\b[^\]]*\]/.test(t)) return "unresolved_placeholder";
  if (/https?\s*:\s*\/\s*\/\s|https?:\/(?!\/)|https?:\/\/[^/\s]*\s+\.(?:com|br)\b|draamandaschroeder\.com\.br\s+\/|draamandaschroeder\.com\.br\/\S*\s+[-/]|https?:\/\/\S*[\u200b-\u200d]/i.test(raw)) return "malformed_clinic_url";
  const paths = "/abdominoplastia /avaliacao-facial /blefaroplastia /braquioplastia /conteudos /conteudos/blefaroplastia-quando-faz-sentido /conteudos/botox-preenchimento-bioestimulador /conteudos/cicatrizes-cirurgia-de-mama /conteudos/cirurgia-plastica-apos-emagrecimento /conteudos/como-escolher-cirurgiao-plastico /conteudos/como-escolher-protese-de-mama /conteudos/como-se-preparar-cirurgia-plastica /conteudos/consulta-cirurgia-plastica /conteudos/cuidados-cicatrizacao-cirurgia /conteudos/lifting-facial-ou-injetaveis /conteudos/lip-lifting-ou-preenchimento-labial /conteudos/lipoaspiracao-ou-abdominoplastia /conteudos/lipoenxertia-facial /conteudos/mastopexia-com-ou-sem-protese /conteudos/minilifting-lifting-facial-deep-plane /conteudos/naturalidade-envelhecimento /conteudos/otomodelacao-ou-otoplastia /conteudos/papada-contorno-cervical /conteudos/quanto-custa-blefaroplastia-sao-paulo /conteudos/quanto-custa-cirurgia-plastica-corporal-sao-paulo /conteudos/quanto-custa-cirurgia-plastica-facial-sao-paulo /conteudos/quanto-custa-cirurgia-plastica-mama-sao-paulo /conteudos/quanto-custa-lifting-cervical-sao-paulo /conteudos/quanto-custa-lifting-facial-sao-paulo /conteudos/recuperacao-blefaroplastia /conteudos/recuperacao-lifting-cervical /conteudos/recuperacao-lifting-facial /conteudos/seguranca-cirurgia-plastica /contorno-corporal /dra-amanda-schroeder /injetaveis /lifting-cervical /lifting-facial /lip-lifting /lipo-de-papada /lipoaspiracao /mama /mamoplastia-redutora /mastopexia /mastopexia-com-protese /ninfoplastia /otoplastia /otoplastia-adulto /otoplastia-infantil /pos-bariatrica /privacidade /procedimentos /protese-de-mama".split(" ");
  for (const url of raw.match(/(?:https?:\/\/)?(?:www\.)?draamandaschroeder\.com\.br[^\s]*/gi) || []) {
    const path = url.replace(/^(?:https?:\/\/)?(?:www\.)?draamandaschroeder\.com\.br/i, "").split(/[?#]/)[0].replace(/[.,;:!)}\]]+$/, "").replace(/\/$/, "");
    if (path && !paths.includes(path)) return "malformed_clinic_url";
  }
  return "";
}

// A yes can only refer to the immediately preceding offer of dates.
// Do not turn an accepted explanation or a statement of price into a request.
function repeatedAvailabilityInvitation(body, currentText, recentConversation) {
  const clean = text => String(text || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  const invitation = /^(?:se quiser,? )?(?:voce gostaria (?:que eu |de )|gostaria (?:que eu |de )|quer (?:que eu )?|posso |voce quer (?:que eu )?)(?:ver|veja|verifi(?:car|que)|conferir|confira|consultar|enviar|envie|receber|mostrar|separar) [^?!.]{0,80}\b(?:horarios?|datas?|disponibilidade|agenda)\b[^?!.]*[?.!]*$/;
  const parts = String(body || "").trim().split(/(?<=[.!?])\s+|\n+/);
  if (!invitation.test(clean(parts.at(-1)))) return null;
  const turns = Array.isArray(recentConversation) ? recentConversation : [];
  const pos = turns.findLastIndex(t => t?.role === "assistant" || ["bruna","equipe_humana"].includes(t?.source));
  const request = clean(currentText).replace(/^(?:bom dia|boa tarde|boa noite|ola|oi)[,! ]+/, "");
  const asksDates = /^(?:por favor,? )?(?:quero (?:ver|receber)|pode (?:me )?(?:enviar|passar|mostrar)|quais (?:sao )?|gostaria de (?:ver|receber))\s*(?:(?:os|as|proximos|proximas) )*(?:horarios|datas)(?: disponiveis)?[?.! ]*$/.test(request);
  const yes = /^(?:sim(?:[, ]+por favor)?|pode(?: sim)?|quero sim|por favor)(?:[, ]+(?:e )?(?:voce )?(?:(?:tambem )?me passa|qual (?:e )?|quanto custa)[^?!.]{0,45}(?:consulta|avaliacao)(?: por gentileza)?)?[?!. ]*$/;
  const previous = turns[pos]?.text || "";
  const tail = turns.slice(pos + 1);
  const offer = String(previous).replace(/^(?:bom dia|boa (?:tarde|noite)|olá|oi)[,! ]+tudo bem\?\s*/i,"");
  const lastQuestion = clean(offer).split(/[.!]\s+|\n/).at(-1);
  const singleOffer = (offer.match(/\?/g) || []).length <= 1 &&
    !/\b(?:ou|explicar|valores|nao)\b/.test(lastQuestion) && invitation.test(lastQuestion);
  const accepts = pos >= 0 && (singleOffer || isAppointmentOfferAcceptance("sim", [{...turns[pos],text:offer}])) &&
    ((!tail.length && yes.test(request)) || (tail.length === 1 && tail[0]?.role === "user" && yes.test(clean(tail[0].text)) &&
      /^(?:quanto custa|qual (?:e )?o valor|e o valor) (?:da |a )?(?:consulta|avaliacao)[?.! ]*$/.test(request)));
  if (!asksDates && (!previous || !accepts)) return null;
  return parts.slice(0,-1).join(" ").trim();
}
