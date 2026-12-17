import { asksForResults } from "./site-content.mjs";
import { PAYMENT_CODE, PAYMENT_REASON, inPersonPaymentQuestion } from "./consultation-payment.mjs";
import { isReactionMessageType } from "./inbound-message-kind.mjs";
import { isProfessionalExperienceDetailRequest } from "./professional-fact-review.mjs";
import {
  PRICE_SUBJECT_QUESTION, BOOKING_PAYMENT_REQUEST, priceChoiceRequest, isClearInformationAcceptance,
  hasPossibleUrgentSymptoms, needsIndividualClinicalReview, careOrImageConsentQuestion,
  isAutomatedBusinessReply, isGenericPatientOpening, needsMinorReview, needsPapadaStartingPriceReview, liftingOpeningDetails, isPriceAmountInquiry, isConsultationCostInquiry, consultationQuestionTopics,
  latestConsultationModality, resolveOfferedInformationChoice, withoutNegatedSchedulingMentions,
  asksCostToBook, isEvaluationSelection, reportsPersonalPayment, followsPaymentAttempt, needsBookingPaymentReview, declinesPriceWithoutNewRequest,
} from "./patient-turn-context.mjs";
import { isAutomaticSurgicalPriceProcedure, containsApprovedSurgicalRange, resolveSurgicalPricePlan, resolveBundledSurgicalPricePlan, earPriceScope } from "./surgical-price-policy.mjs";
import {
  hasRecentCommercialSolicitationContext,
  isCommercialSolicitation,
  isCommercialProfileContinuation,
  latestInboundIsCommercialSolicitation,
} from "./commercial-contact.mjs";
import {
  openingContext, guideQuestionIntent,
  faceHospitalQuestion,
  foldMarketingText,
  isLikelyMarketingPrefilledMessage,
  isSiteServicePickerPrefill,
  MARKETING_PREFILL_TEMPLATE_ID,
  normalizeMarketingPrefillTemplateId,
} from "./marketing-prefill.mjs";
import {
  detectProcedure,
  detectRecentClinicProcedure,
  detectRecentPatientProcedure,
  hasUnresolvedNamedProcedure,
  resolvePatientProcedureContext,
} from "./procedure-context.mjs";

export { normalizeAutomationMode } from "./automation-mode.mjs";
export {
  hasCampaignReferenceCode,
  inboundReplyPriority,
  isLikelyMarketingPrefilledMessage,
  isSiteServicePickerPrefill,
  MARKETING_PREFILL_TEMPLATE_ID,
  normalizeMarketingPrefillTemplateId,
} from "./marketing-prefill.mjs";
export {
  detectCampaignProcedure,
  detectNamedProcedure,
  detectProcedure,
  detectRecentClinicProcedure,
  detectRecentPatientProcedure,
} from "./procedure-context.mjs";

const DANIEL_PATTERNS = [
  /(?:^|[,.!?]\s*)\s*(?:eu\s+)?(?:preciso|quero|gostaria de)\s+(?:fazer\s+)?(?:exames? cardiolog(?:istas?|icos?)|avaliação cardiológica)\s+pr[ée][- ]?operat[óo]ri[oa]\b/i,
  /\b(?:dr\.?|doutor)\s+daniel\b/i,
  /\bcardiolog(?:ia|ista)\b/i,
  /\bconsulta\s+(?:de\s+)?cardio\b/i,
  /\b(?:cora[cç][aã]o|card[ií]aco|card[ií]aca)\b/i,
];

// A question about the surgical package is not a second appointment.
// Use the person's words, never the campaign or a procedure inferred from a URL.
export function cardiologyPackageContext(text, recentConversation) {
  // A copied generic question about the quote does not describe cardiology.
  const value = foldMarketingText(text).replace(/\bo que (?:esta|costuma estar) incluido\??/g, " ");
  if (!/\b(?:dr\.? daniel|doutor daniel|daniel added|cardiolog(?:ia|ista|ica|ico))\b/.test(value)) return null;
  if (!/\b(?:inclu\w*|inclus\w*|cobrad\w*|a parte|sem custo|custo adicional|pago separad\w*|pagar separad\w*|faz parte|pacote)\b/.test(value)) return null;
  if (/\b(?:marcar|agendar|quero|preciso|gostaria de) (?:tambem )?(?:uma )?(?:consulta (?:de cardiologia|com (?:o )?(?:dr\.? |doutor )?daniel)|cardiologista|exames? cardiologicos?)\b/.test(value)) return null;
  if (/\b(?:cirurgia|cirurgic[oa]|pre[- ]?operatori[oa]|blefaroplastia|minilifting|lifting (?:facial|cervical|de face)|dra\.? amanda)\b/.test(value)) return "surgical";
  const lastPatientTurn = Array.isArray(recentConversation)
    ? recentConversation.slice(-3).reverse().find(turn => turn?.role === "user")
    : null;
  return /\b(?:blefaroplastia|minilifting|lifting (?:facial|cervical|de face)|cirurgia (?:com a |da )?(?:dra\.? )?amanda)\b/.test(foldMarketingText(lastPatientTurn?.text || ""))
    ? "surgical"
    : "unclear";
}

const AMANDA_PATTERNS = [
  /\b(?:dra\.?|doutora)\s+amanda\b/i,
  /\bcirurg(?:ia|i[aã])\s+pl[aá]stica\b/i,
  /\bprocedimento\s+est[eé]tico\b/i,
];

// Patient corrections own the subject; clinic wording is only a fallback.
// A heart condition is patient context, not a request to change professional.
function latestNamedConversationProfessional(recentConversation) {
  const isPatient = turn => turn?.role === 'user' || ['patient','paciente'].includes(turn?.source);
  const turns = [...recentConversation.filter(isPatient).reverse(), ...recentConversation.filter(turn => !isPatient(turn)).reverse()];
  for (const turn of turns) {
    const value = String(turn?.text || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\b(dr|dra)\./g, '$1');
    const requested = new Set();
    for (const clause of value.split(/[,.!?;\n]|\b(?:mas|porem)\b/)) {
      if (isPatient(turn)) {
        if (/\b(?:nao|nem|nunca)\s+(?:quero|queria|gostaria|preciso|prefiro|vou|desejo|busco)\b/.test(clause)) continue;
        const target = clause.match(/\b(?:(?:consulta|atendimento)(?:\s+(?:online|presencial|de avaliacao))?\s+(?:com|da|do)|consultar|prefiro|quero|falar com|conversar com)\s+(?:(?:a|o|com)\s+)?(?:(?:dra?|doutora?)\s+)?(amanda|daniel)\b/);
        if (target) requested.add(target[1]);
        const correction = clause.trim().match(/^(?:(?:agora|na verdade|corrigindo) )?(?:e|seria) (?:para|pra|com) (?:o |a )?(?:dra? |doutora? )?(amanda|daniel|cardiologia)\b/);
        if (correction) requested.add(correction[1] === "cardiologia" ? "daniel" : correction[1]);
        const availabilityQuestion = clause.match(/^\s*(?:(?:a|o|sera que a|sera que o)\s+)?(?:dra?|doutora?)\s+(amanda|daniel)\s+(?:atende|faz\s+(?:consulta|teleconsulta)|oferece\s+(?:consulta|teleconsulta))\b/);
        if (availabilityQuestion) requested.add(availabilityQuestion[1]);
        if (/\b(?:quero|queria|preciso|gostaria de)\s+(?:(?:uma?|agendar|marcar)\s+)*(?:consulta|atendimento)\s+(?:de|em)\s+cardiologia\b|^\s*cardiologia\s*$/.test(clause)) requested.add('daniel');
      } else {
        if (/\b(?:dra|doutora)\s+amanda\b/.test(clause)) requested.add('amanda');
        if (/\b(?:dr|doutor)\s+daniel\b/.test(clause)) requested.add('daniel');
      }
    }
    if (requested.size) return requested.size === 1 ? [...requested][0] : '';
  }
  return null;
}

const PRICE_TERMS_PATTERN =
  /\b(?:parcel(?:am|amento|ar)|quantas?\s+vezes|formas?\s+de\s+pagamento)\b|\b(?:inclu[ií](?:do|da|dos|das)?|inclus[oa]s?)\b.{0,55}\b(?:hospital|anestes(?:ia|ista))\b|\b(?:hospital|anestes(?:ia|ista))\b.{0,55}\b(?:inclu[ií](?:do|da|dos|das)?|inclus[oa]s?)\b/i;

const INITIAL_PRICE_REPLY_PATTERN =
  /quanto-custa-(?:cirurgia-plastica-(?:facial|mama|corporal)|lifting-facial)-sao-paulo|valores\s+cir[uú]rgicos\s+s[aã]o\s+definidos\s+individualmente|valor\s+exato\s+ap[oó]s\s+a\s+avalia[cç][aã]o|trabalhamos\s+com\s+valores\s+competitivos|posso\s+(?:te|lhe)\s+passar\s+uma\s+faixa\s+geral(?:\s+de\s+valores)?\s+(?:como\s+refer[eê]ncia\s+inicial|como\s+ponto\s+de\s+partida)/i;

const PRICE_RANGE_OFFER_PATTERN =
  /posso\s+(?:te|lhe)\s+passar\s+uma\s+faixa\s+geral(?:\s+de\s+valores)?\s+(?:como\s+refer[eê]ncia\s+inicial|como\s+ponto\s+de\s+partida)/i;

const PRICE_RANGE_OFFER_ACCEPTANCE_PATTERN =
  /^\s*(?:(?:sim|claro|pode(?:\s+sim)?|sim[,\s]+pode|gostaria|quero)(?:[,!\s]+(?:por\s+favor|pode\s+me\s+passar|me\s+passa|a\s+faixa|essa\s+faixa|os\s+valores|essa\s+refer[eê]ncia))*|(?:pode\s+)?me\s+passa(?:r)?(?:\s+(?:a\s+faixa|os\s+valores))?(?:[,\s]+sim)?)[.!\s]*$/i;

const DIRECT_LIFTING_PRICE_PROCEDURES = new Set([
  "lifting_facial",
  "lifting_cervical",
]);
const DIRECT_OTOPLASTY_PRICE_PROCEDURES = new Set(["otoplastia"]);

const OTOPLASTY_PRICE_RANGE_REPLY_PATTERN =
  /otoplastia[\s\S]{0,180}R\$\s*8\s*mil\s+e\s+R\$\s*14\s*mil/i;

function hasPreviousLiftingRangeReply(recentConversation, procedure) {
  if (!DIRECT_LIFTING_PRICE_PROCEDURES.has(procedure)) return false;
  return (Array.isArray(recentConversation) ? recentConversation : []).some(
    (turn) =>
      (
        turn?.role === "assistant" ||
        ["bruna", "equipe_humana"].includes(turn?.source)
      ) && containsApprovedSurgicalRange(String(turn?.text || ""), procedure),
  );
}

const SCHEDULING_PATTERN =
  /\b(?:agend(?:a|ar|amento)|marcar\s+(?:uma\s+)?consulta|hor[aá]rios?|disponibilidade|avalia[cç][aã]o|datas?)\b/i;

const CONSULTATION_INFORMATION_PATTERN =
  /\b(?:(?:[cs]omo|de\s+que\s+forma)\s+(?:funciona|[eé])|o\s+que\s+(?:acontece|[eé]\s+feito)|quer(?:o|ia)\s+entender\s+como\s+funciona).{0,50}\b(?:consulta|avalia[cç][aã]o)\b|\b(?:consulta|avalia[cç][aã]o)\b.{0,50}\b(?:como\s+funciona|passo\s+a\s+passo)\b/i;

const CONSULTATION_EXPLANATION_REQUEST_PATTERN =
  /\b(?:(?:me\s+)?(?:explica|explique|explicar|explicasse)|explique-me)\s+(?:como\s+(?:funciona|[eé])\s+)?(?:a\s+)?(?:consulta|avalia[cç][aã]o)\b/i;

const CONSULTATION_ACCESS_PATTERN =
  /\bcomo\s+(?:eu\s+)?fa[cç]o\s+para\s+(?:passar|marcar|agendar)\s+(?:em|uma)?\s*(?:consulta|avalia[cç][aã]o)\b/i;


const AVAILABILITY_REQUEST_PATTERN =
  /\b(?:consultar|conferir|ver|saber)\s+(?:a\s+)?disponibilidade\b|\b(?:quais?|ver|consultar|conferir|saber)\b.{0,35}\b(?:hor[aá]rios?|datas?)\b|\b(?:agendar|marcar)\s+(?:uma\s+)?(?:consulta|avalia[cç][aã]o)\b/i;

const STANDARD_PRICE_AVAILABILITY_TEMPLATE_PATTERN =
  /^ola,?\s+li sobre (?:os\s+)?(?:valor(?:es)?|precos?) (?:de|do|da) .{2,120}? e gostaria de (?:consultar|ver) (?:os\s+)?horarios para uma avaliacao com a dra\.? amanda\.?(?:\s+ref(?:erencia)?\.?\s*:?\s*[a-z0-9-]+)?(?:\s+jid\s*:\s*[a-z0-9_-]+)?$/i;

const SIMPLE_GREETING_PATTERN =
  /^\s*(?:oi+|ol[aá]|bom\s+dia|boa\s+tarde|boa\s+noite|tudo\s+bem)[!,.?\s]*$/i;

const OPEN_CLINIC_QUESTION_PATTERN =
  /\b(?:cl[ií]nica|consulta|avalia[cç][aã]o|cirurgia|procedimento|doutor[ae]?|dra\.?|dr\.?|paciente|acompanhante|endere[cç]o|estacionamento|acessibilidade|nota\s+fiscal|recibo|pagamento|pix|cart[aã]o|hor[aá]rio|atendimento|retorno)\b/i;

const OFFICIAL_INSTAGRAM_REQUEST_PATTERN =
  /\b(?:instagram|insta|perfil\s+(?:oficial|da\s+dra\.?\s+amanda)|rede(?:s)?\s+social(?:is)?|arroba\s+da\s+dra\.?\s+amanda)\b/i;

const CAMPAIGN_REFERENCE_QUESTION_PATTERN =
  /\b(?:n[aã]o\s+entendi|o\s+que\s+(?:[eé]|significa)|que\s+c[oó]digo\s+[eé]\s+esse|para\s+que\s+serve|pra\s+que\s+serve)\b.{0,55}\b(?:ref\.?|refer[eê]ncias?|c[oó]digo)\b|\b(?:ref\.?|refer[eê]ncias?|c[oó]digo)\b.{0,55}\b(?:n[aã]o\s+entendi|o\s+que\s+(?:[eé]|significa)|para\s+que\s+serve|pra\s+que\s+serve)\b/i;

const LEGACY_ADMINISTRATIVE_REQUEST_PATTERN =
  /\b(?:nota\s+fiscal|recibo|documento|cadastro)\b.{0,50}\b(?:antig[oa]|anterior|corrigir|alterar|segunda\s+via)\b|\b(?:antig[oa]|anterior)\b.{0,50}\b(?:nota\s+fiscal|recibo|documento|cadastro)\b/i;

const EXISTING_PATIENT_FOLLOW_UP_PATTERNS = [
  /\bj[aá]\s+fiz\s+(?:a|minha)\s+cirurgia\b[\s\S]{0,80}\b(?:retorno|revis[aã]o|acompanhamento)\b/i,
  /\b(?:segue|envio|encaminho|anexo).{0,60}\b(?:documentos?|exames?|termos?|contratos?)\b/i,
  /\b(?:documentos?|exames?|termos?|contratos?).{0,50}\bassinad[oa]s?\b/i,
  /\b(?:dar|dando|para\s+dar)\s+seguimento.{0,60}\b(?:cirurgia|procedimento|tr[âa]mite)\b/i,
  /\b(?:tr[âa]mite|andamento).{0,60}\b(?:cirurgia|procedimento)\b/i,
];

const PENDING_HOSPITAL_QUOTE_PATTERNS = [
  /\b(?:valor|pre[c\u00e7]o|custo|or[c\u00e7]amento).{0,45}\b(?:do|de|referente\s+ao)\s+hospital\b/i,
  /\bhospital.{0,45}\b(?:valor|pre[c\u00e7]o|custo|or[c\u00e7]amento)\b/i,
  /\b(?:quando|assim\s+que).{0,40}\b(?:tiver|souber|confirmar).{0,40}\b(?:valor|or[c\u00e7]amento).{0,40}\bhospital\b/i,
];

const HOSPITAL_SETTING_QUESTION_PATTERN =
  /\b(?:feito|feita|realizad[oa]|operad[oa]|acontece|ocorre)\b.{0,35}\b(?:em|no|num)\s+(?:um\s+)?(?:hospital|ambiente\s+hospitalar)\b|\b(?:[eé]|acontece|ocorre)\s+(?:em|no|num)\s+(?:um\s+)?(?:hospital|ambiente\s+hospitalar)\b/i;

const APPROVED_HOSPITAL_LIFTING_PROCEDURES = new Set([
  "lifting_facial",
  "lifting_cervical",
]);

const APPEARANCE_DISTRESS_PATTERNS = [
  /\b(?:minha\s+)?apar[eê]ncia.{0,45}\b(?:arruinou|acabou\s+com)\s+(?:a\s+)?minha\s+vida\b/i,
  /\b(?:meu\s+rosto|minha\s+face|meu\s+corpo).{0,45}\b(?:arruinou|acabou\s+com)\s+(?:a\s+)?minha\s+vida\b/i,
  /\b(?:odeio|detesto)\s+(?:o\s+)?(?:meu\s+rosto|minha\s+face|minha\s+apar[eê]ncia|meu\s+corpo)\b/i,
  /\bpreciso\s+(?:operar|fazer\s+(?:a\s+)?cirurgia).{0,60}\b(?:salvar|manter)\s+(?:meu|minha|o|a)\s+(?:casamento|relacionamento|emprego|trabalho)\b/i,
  /\b(?:preciso|quero|tenho\s+que)\s+ser\s+perfeit[oa]\b/i,
  /\bnunca\s+(?:vou|irei)\s+ficar\s+satisfeit[oa]\b/i,
];

const RECENT_GREETING_SUPPRESSION_MS = 3 * 60 * 1_000;

const IRRELEVANT_PERSONAL_PATTERNS = [
  /\b(?:vamos|quer|queria|gostaria|topa|aceita)\s+(?:ir\s+)?(?:almo[cç]ar|jantar|tomar\s+(?:um\s+)?caf[eé]|sair\s+comigo|dar\s+uma\s+volta)\b/i,
  /\b(?:posso|queria|gostaria)\s+(?:te|lhe|a\s+dra\.?\s+amanda)\s+convidar\s+para\b/i,
  /\b(?:dra\.?\s+amanda|voc[eê])\s+(?:est[aá]|[eé])\s+(?:solteira|casada|namorando)\b/i,
  /\b(?:achei|acho)\s+(?:voc[eê]|a\s+dra\.?\s+amanda)\s+(?:linda|gata|bonita)\b/i,
  /\bme\s+passa\s+(?:seu|o\s+seu)\s+(?:instagram|insta|telefone|whatsapp)\s+pessoal\b/i,
  /\b(?:manda|envia)\s+(?:uma\s+)?(?:foto\s+sua|selfie|nude)\b/i,
  /\b(?:o\s+que|onde)\s+(?:voc[eê]|a\s+dra\.?\s+amanda)\s+(?:vai\s+)?(?:almo[cç]ar|jantar)\b/i,
  /\b(?:vamos|bora)\s+(?:beber|tomar\s+uma|pro\s+bar|para\s+o\s+bar)\b/i,
  /\b(?:qual\s+(?:[eé]\s+)?(?:o\s+)?seu\s+signo|voc[eê]\s+acredita\s+em\s+astrologia)\b/i,
  /\b(?:como\s+est[aá]\s+o\s+tempo|vai\s+chover|qual\s+a\s+previs[aã]o\s+do\s+tempo)\b/i,
];

function matchesAny(text, patterns) {
  return patterns.some((pattern) => pattern.test(text));
}

// A booking request after a site introduction supersedes the generic invitation.
// Keep the full text for semantic review. Only the schedule parser may accept the suffix.
export function bookingAfterIntroduction(text) {
  const value = foldMarketingText(text);
  if (/\b(?:nao|sem interesse|desisti|cancelar|remarcar|retorno)\b/.test(value)) return null;
  const match = /\b(?:como funciona a avaliacao|entender melhor a avaliacao|interesse em [^?!.]{2,90})[.!]\s*(?:ref\.\s*\S+\s+)?(?:eu )?(?:gostaria de|quero|queria|preciso|poderia|posso|vamos) (?:agendar|marcar)\b(?: (?:uma |a )?(?:consulta|avaliacao))?(.*)$/.exec(value);
  if (!match) return null;
  return match[1].replace(/(?: por favor)?[.?! ]*$/, "").trim();
}

export function explicitBookingAddition(text) {
  return bookingAfterIntroduction(text) === "";
}

export function asksAmandaConsultationHours(text) {
  return /^(?:quais (?:sao )?os horarios|que horarios (?:tem|estao disponiveis)) (?:da|para a) consulta com a (?:(?:dra\.?|doutora) )?amanda[?.! ]*$/u.test(foldMarketingText(text));
}

export function isSchedulingRequest(text) {
  if (asksCostToBook(text) || isEvaluationSelection(text) || needsBookingPaymentReview(text) ||
      reportsPersonalPayment(text) || declinesPriceWithoutNewRequest(text)) return false;
  // A price requested before booking is not consent to start scheduling.
  const normalizedText = withoutNegatedSchedulingMentions(text)
    .replace(/\bdepende (?:da|de uma) avalia[çc][aã]o(?: presencial)?\b/gi, "")
    .replace(/\bantes de (?:eu )?(?:agendar|marcar)(?: (?:a |uma )?(?:consulta|avalia[çc][ãa]o))?\b/gi, "");
  if (explicitBookingAddition(normalizedText) || asksAmandaConsultationHours(normalizedText) ||
      /^queria marcar[?.! ]*$/i.test(foldMarketingText(normalizedText))) return true;
  return (
    !isConsultationInformationRequest(normalizedText) &&
    SCHEDULING_PATTERN.test(normalizedText)
  );
}

export function isConsultationInformationRequest(text) {
  const value = String(text || "");
  return (
    Boolean(guideQuestionIntent(value)) ||
    CONSULTATION_INFORMATION_PATTERN.test(value) ||
    CONSULTATION_EXPLANATION_REQUEST_PATTERN.test(value) ||
    CONSULTATION_ACCESS_PATTERN.test(value) ||
    isConsultationCostInquiry(value)
  );
}

export function isConsultationPriceRequest(text) {
  return isConsultationCostInquiry(String(text || ""));
}

export function isAvailabilityRequest(text) {
  if (asksCostToBook(text) || needsBookingPaymentReview(text) || reportsPersonalPayment(text)) return false;
  const value = withoutNegatedSchedulingMentions(text);
  return (
    AVAILABILITY_REQUEST_PATTERN.test(value) ||
    CONSULTATION_ACCESS_PATTERN.test(value)
  );
}

export function isInsuranceAcceptanceRequest(text) {
  const normalizedText = foldMarketingText(text);
  const mentionsInsurance =
    /\b(?:convenio|plano de saude|amil|unimed|bradesco saude|sulamerica|sul america|porto saude|omint|care plus|notredame|hapvida)\b/i.test(
      normalizedText,
    );
  const asksAcceptance =
    /\b(?:aceita|aceitam|atende|atendem|trabalha|trabalham|passa)\b/i.test(
      normalizedText,
    );
  return mentionsInsurance && asksAcceptance;
}

export function enrichAutomationPlanFromConversation(
  plan,
  recentConversation = [],
  now = Date.now(),
) {
  if (!plan || !Array.isArray(recentConversation) || !recentConversation.length ||
      ["possible_urgent_symptoms", "individual_assessment"].includes(plan.reason)) {
    return plan;
  }

  // An unavailable event adds no new intent. Keep the latest substantive
  // inbound context, including an older supplier offer; a later personal
  // request still replaces that context and is evaluated normally.
  if (plan.reason !== "possible_urgent_symptoms" && (
    isCommercialProfileContinuation(plan.currentText, recentConversation) ||
    (plan.reason === "unsupported_or_empty_message" &&
      !String(plan.currentText || "").trim() &&
      latestInboundIsCommercialSolicitation(recentConversation))
  )) {
    return {...plan,route:"ignore",reason:"commercial_solicitation_or_partnership",automaticAllowed:false,replyCode:null,professional:null,procedure:null};
  }

  if (plan.route !== "ignore" && plan.reason !== "possible_urgent_symptoms" &&
      (plan.automaticAllowed || ["surgical_price_review", "price_without_confirmed_procedure"].includes(plan.reason)) &&
      needsPediatricHold(plan.currentText, recentConversation)) {
    return minorReviewPlan(plan.procedure, plan.professional, plan.currentText);
  }
  // A previous ad or offer cannot resolve a combined or ambiguous new request.
  if (plan.reason === "surgical_price_review" && (needsPapadaStartingPriceReview(plan.currentText) ||
      liftingOpeningDetails(plan.currentText, recentConversation)?.conflict)) return plan;
  if (plan.priceDeclined || (!plan.paymentReview && plan.reason === "existing_patient_administrative_followup") ||
      ["surgical_cardiology_package", "unclear_cardiology_cost", "pediatric_review",
        "liv_professional_correction", "liv_clarification"].includes(plan.reason)) return plan;

  const hasClinicTurn = recentConversation.some(
    (turn) =>
      turn?.role === "assistant" ||
      ["bruna", "equipe_humana"].includes(turn?.source),
  );

  const contextText = recentConversation
    .filter(
      (turn) =>
        turn?.role !== "assistant" &&
        !["bruna", "human", "equipe_humana"].includes(
          String(turn?.source || ""),
        ),
    )
    .map((turn) => String(turn?.text || "").trim())
    .filter(Boolean)
    .join(" ");
  const context = planAutomation({
    text: contextText,
    messageType: "text",
    reference: "",
    platform: "WhatsApp direto",
  });
  const latestProfessional = latestNamedConversationProfessional(recentConversation);
  if (latestProfessional !== null) context.professional = latestProfessional || null;
  // Never attach a historical procedure or reply code to a payment report.
  if (plan.paymentReview === true || (plan.route !== "ignore" && followsPaymentAttempt(plan.currentText, recentConversation))) {
    return { ...plan, route:"human_review", reason:"existing_patient_administrative_followup",
      professional:plan.paymentReview ? plan.professional || context.professional || null : context.professional || null,
      procedure:null, replyCode:null, automaticAllowed:false, paymentReview:true };
  }
  if (plan.reason === "price_subject_clarification" && asksCostToBook(plan.currentText)) {
    if (context.professional === "daniel" || latestProfessional === "") {
      return {...plan, route:"human_review", reason:"existing_patient_administrative_followup",
        professional:context.professional, replyCode:null, automaticAllowed:false, paymentReview:true};
    }
    return {...plan, professional:context.professional || plan.professional};
  }
  const currentIdentifiesAmanda = matchesAny(plan.currentText || '', AMANDA_PATTERNS) || Boolean(detectProcedure(plan.currentText || ''));
  if (context.professional === 'daniel' && !currentIdentifiesAmanda &&
      ['consultation_question_bundle','consultation_information_request','price_without_confirmed_procedure','open_question_for_ai'].includes(plan.reason)) {
    return {...plan, route:'daniel_greeting_and_alert', reason:'cardiology_or_dr_daniel',
      replyCode:'DANIEL-ENC-01', professional:'daniel', procedure:null, automaticAllowed:true};
  }
  if (latestProfessional === '' && !currentIdentifiesAmanda &&
      ['consultation_question_bundle','consultation_information_request','price_without_confirmed_procedure'].includes(plan.reason)) {
    return {...plan, route:'standard_reply', reason:'open_question_for_ai', replyCode:null,
      professional:null, automaticAllowed:true};
  }
  if (["price_without_confirmed_procedure","consultation_information_request","open_question_for_ai"].includes(plan.reason) &&
      !plan.procedure && !plan.marketingPrefill && inPersonPaymentQuestion(plan.currentText,recentConversation)) {
    return {...plan, route:"standard_reply", reason:PAYMENT_REASON, replyCode:PAYMENT_CODE,
      professional:"amanda", procedure:null, automaticAllowed:true};
  }
  const priceContextEligible = ["price_without_confirmed_procedure", "price_initial_information", "ai_safety_triage", "short_direct_initial_inquiry",
    "open_question_for_ai", "outside_conservative_rules", "known_conversation_continuation"].includes(plan.reason) ||
    /price_range_direct$/.test(plan.reason);
  const choice = priceContextEligible && priceChoiceRequest(plan.currentText, recentConversation);
  const otherProfessional = context.professional === "daniel" || latestProfessional === "";
  if (choice && choice !== PRICE_SUBJECT_QUESTION && (otherProfessional ||
      choice === BOOKING_PAYMENT_REQUEST || (choice.endsWith(BOOKING_PAYMENT_REQUEST) && context.professional !== "amanda"))) {
    return {...plan, route:"human_review", reason:"existing_patient_administrative_followup",
      professional:context.professional || null, procedure:null, replyCode:null, automaticAllowed:false, paymentReview:true};
  }
  if (!otherProfessional && choice === PRICE_SUBJECT_QUESTION) {
    return {...plan, route:"standard_reply", reason:"price_subject_clarification", replyCode:"CONTEXT-CLARIFY-01",
      procedure:null, automaticAllowed:true, priceClarification:"ambiguous"};
  }
  if (choice && !otherProfessional && context.professional === "amanda") {
    const questionTopics = consultationQuestionTopics(choice);
    const bundledPricePlan = resolveBundledSurgicalPricePlan(choice, questionTopics, recentConversation);
    return {...plan, route:"standard_reply", reason:"consultation_question_bundle", replyCode:"AMANDA-CONSULTA-BUNDLE-01",
      automaticAllowed:true, professional:"amanda", procedure:bundledPricePlan?.procedure || null, questionTopics, bundledPricePlan};
  }
  if (plan.reason === 'consultation_question_bundle') {
    const bundledPricePlan = resolveBundledSurgicalPricePlan(plan.currentText, plan.questionTopics, recentConversation);
    return {...plan, bundledPricePlan, procedure:bundledPricePlan?.procedure || (plan.questionTopics?.includes("case_gallery") ? plan.procedure : null)};
  }
  if (['consultation_information_request','price_without_confirmed_procedure'].includes(plan.reason) &&
      latestConsultationModality(plan.currentText, recentConversation) === 'remote' && !detectProcedure(plan.currentText || '')) {
    // Let the semantic reader answer the current consultation continuation,
    // without injecting a presencial preview or an older surgical price.
    return {...plan, route:'standard_reply', reason:'open_question_for_ai', replyCode:null,
      professional:context.professional || plan.professional, automaticAllowed:true};
  }
  const recentPatientProcedure = detectRecentPatientProcedure(recentConversation);
  const recentClinicProcedure = detectRecentClinicProcedure(recentConversation);
  const lastClinicTurn = [...recentConversation]
    .reverse()
    .find(
      (turn) =>
        turn?.role === "assistant" ||
        ["bruna", "equipe_humana"].includes(turn?.source),
    );
  const latestPatientTurn = [...recentConversation]
    .reverse()
    .find(
      (turn) =>
        turn?.role === "user" ||
        ["patient", "paciente"].includes(String(turn?.source || "")),
    );
  const currentText = plan.currentText || latestPatientTurn?.text;
  const patientProcedure = resolvePatientProcedureContext({text: currentText, recentConversation});
  if (['current_patient', 'recent_patient'].includes(patientProcedure.source)) {
    // Acquisition metadata and a previously prepared route are only fallback
    // context. Re-evaluate price permission after the patient's clarification.
    const pricePlan = ['price_initial_information', 'surgical_price_review',
      'price_without_confirmed_procedure', 'lifting_price_range_direct',
      'otoplasty_price_range_direct', 'lipo_papada_price_range_direct', 'blefaroplastia_price_range_direct'].includes(plan.reason);
    if (patientProcedure.unresolved) {
      const hospitalPlan = ['hospital_setting_request','hospital_setting_context_required'].includes(plan.reason);
      // Surgical ambiguity may block its own reply, but cannot erase a clinical
      // alert, professional routing or other independently protected decision.
      if (plan.route !== 'standard_reply' && !pricePlan && !hospitalPlan) return plan;
      return {...plan, procedure:null, replyCode:null,
        ...(pricePlan ? {route:'human_review', reason:'price_without_confirmed_procedure', automaticAllowed:false}
          : hospitalPlan
            ? {route:'human_review',reason:'hospital_setting_context_required',automaticAllowed:false} : {})};
    }
    if (plan.procedure !== patientProcedure.procedure.key) {
      plan = {...plan, procedure:patientProcedure.procedure.key,
        ...(pricePlan ? {route:'human_review', reason:'surgical_price_review', replyCode:null, automaticAllowed:false}
          : plan.reason === 'known_procedure' ? {replyCode:patientProcedure.procedure.code} : {})};
    }
  }
  const acceptedTopics = resolveOfferedInformationChoice({text:currentText,recentConversation});
  if (acceptedTopics && ['ai_safety_triage','outside_conservative_rules','known_conversation_continuation'].includes(plan.reason)) {
    // Resolve the informational request before the existing price/procedure
    // gates. Preserve the original message and never widen protected routes.
    plan = {...plan, ...planAutomation({text:acceptedTopics.requestText,messageType:'text'}), currentText};
  }
  const acceptedPriceRangeOffer = Boolean(
    PRICE_RANGE_OFFER_PATTERN.test(String(lastClinicTurn?.text || "")) &&
      (PRICE_RANGE_OFFER_ACCEPTANCE_PATTERN.test(
        String(plan.currentText || latestPatientTurn?.text || ""),
      ) || isClearInformationAcceptance(plan.currentText || latestPatientTurn?.text)),
  );

  if (/price_range_direct$/.test(plan.reason)) return resolveSurgicalPricePlan(plan, recentConversation);
  if (acceptedPriceRangeOffer && earPriceScope(plan.currentText || latestPatientTurn?.text, recentConversation)) {
    return resolveSurgicalPricePlan({...plan, reason:'price_initial_information',
      currentText:plan.currentText || latestPatientTurn?.text, procedure:plan.procedure || recentPatientProcedure?.key}, recentConversation);
  }

  if (acceptedPriceRangeOffer) {
    const procedure =
      plan.procedure ||
      recentPatientProcedure?.key ||
      recentClinicProcedure?.key ||
      context.procedure;
    if (['lipo_papada','blefaroplastia'].includes(procedure)) return resolveSurgicalPricePlan({...plan,
      reason:'price_initial_information', procedure, professional:'amanda',
      currentText, priceRequestKind:'amount'}, recentConversation);
    const previousLiftingRangeReply = hasPreviousLiftingRangeReply(
      recentConversation,
      procedure,
    );
    const previousOtoplastyRangeReply = recentConversation.some(
      (turn) =>
        (
          turn?.role === "assistant" ||
          ["bruna", "equipe_humana"].includes(turn?.source)
        ) &&
        OTOPLASTY_PRICE_RANGE_REPLY_PATTERN.test(
          String(turn?.text || ""),
        ),
    );

    if (
      DIRECT_LIFTING_PRICE_PROCEDURES.has(procedure) &&
      !previousLiftingRangeReply
    ) {
      return {
        ...plan,
        route: "standard_reply",
        reason: "lifting_price_range_direct",
        replyCode: "LIFTING-PRICE-RANGE-01",
        professional: "amanda",
        procedure,
        automaticAllowed: true,
      };
    }

    if (
      DIRECT_OTOPLASTY_PRICE_PROCEDURES.has(procedure) &&
      !previousOtoplastyRangeReply
    ) {
      return {
        ...plan,
        route: "standard_reply",
        reason: "otoplasty_price_range_direct",
        replyCode: "OTOPLASTY-PRICE-RANGE-01",
        professional: "amanda",
        procedure,
        automaticAllowed: true,
      };
    }

    return {
      ...plan,
      route: "human_review",
      reason: previousLiftingRangeReply
        ? "lifting_price_range_already_sent_review"
        : previousOtoplastyRangeReply
          ? "otoplasty_price_range_already_sent_review"
          : "surgical_price_range_review",
      professional: plan.professional || context.professional || "amanda",
      procedure: procedure || null,
      automaticAllowed: false,
    };
  }

  if (
    [
      "surgical_price_review",
      "price_without_confirmed_procedure",
    ].includes(plan.reason)
  ) {
    const procedure =
      plan.procedure ||
      recentPatientProcedure?.key ||
      recentClinicProcedure?.key ||
      context.procedure;
    if (isAutomaticSurgicalPriceProcedure(procedure)) {
      plan = resolveSurgicalPricePlan({
        ...plan,
        route: "standard_reply",
        reason: "price_initial_information",
        professional: "amanda",
        procedure,
        automaticAllowed: true,
      }, recentConversation);
      if (plan.reason !== 'price_initial_information') return plan;
      // Continue through the prior-offer/range checks below. Returning here
      // used to restart price education whenever this turn omitted the name.
    } else return {
      ...plan,
      professional: plan.professional || context.professional || "amanda",
      procedure: procedure || null,
    };
  }

  if (["hospital_setting_request", "hospital_setting_context_required"].includes(plan.reason)) {
    const procedure = plan.procedure || recentPatientProcedure?.key || null;
    if (
      APPROVED_HOSPITAL_LIFTING_PROCEDURES.has(procedure)
    ) {
      return {
        ...plan,
        route: "standard_reply",
        reason: "hospital_setting_request",
        replyCode: "AMANDA-HOSPITAL-01",
        professional: "amanda",
        procedure,
        automaticAllowed: true,
      };
    }

    return {...plan,route:'human_review',reason:'hospital_setting_context_required',
      replyCode:null,procedure,automaticAllowed:false};
  }

  if (plan.reason === 'price_initial_information') {
    const resolved = resolveSurgicalPricePlan(plan, recentConversation);
    if (resolved.reason !== 'price_initial_information') return resolved;
  }
  if (!hasClinicTurn) return plan;

  if (plan.reason === "simple_greeting") {
    const lastClinicTurn = [...recentConversation]
      .reverse()
      .find(
        (turn) =>
          turn?.role === "assistant" ||
          ["bruna", "equipe_humana"].includes(turn?.source),
      );
    const lastClinicTurnAt = new Date(lastClinicTurn?.at || 0).getTime();

    if (
      Number.isFinite(lastClinicTurnAt) &&
      now - lastClinicTurnAt >= 0 &&
      now - lastClinicTurnAt <= RECENT_GREETING_SUPPRESSION_MS
    ) {
      return {
        ...plan,
        route: "ignore",
        reason: "repeated_greeting_after_recent_reply",
        automaticAllowed: false,
      };
    }
  }

  const priceRequest =
    plan.reason === "price_initial_information";

  if (priceRequest) {
    const procedure = plan.procedure || context.procedure;
    const previousInitialPriceReply = recentConversation.some(
      (turn) =>
        (
          turn?.role === "assistant" ||
          ["bruna", "equipe_humana"].includes(turn?.source)
        ) &&
        INITIAL_PRICE_REPLY_PATTERN.test(String(turn?.text || "")),
    );
    const previousLiftingRangeReply = hasPreviousLiftingRangeReply(
      recentConversation,
      procedure,
    );
    const previousOtoplastyRangeReply = recentConversation.some(
      (turn) =>
        (
          turn?.role === "assistant" ||
          ["bruna", "equipe_humana"].includes(turn?.source)
        ) &&
        OTOPLASTY_PRICE_RANGE_REPLY_PATTERN.test(
          String(turn?.text || ""),
        ),
    );

    if (!previousInitialPriceReply) {
      return {
        ...plan,
        professional: plan.professional || "amanda",
        procedure,
      };
    }

    const asksForAmount = plan.priceRequestKind === "amount";
    const directLiftingRange =
      asksForAmount && DIRECT_LIFTING_PRICE_PROCEDURES.has(procedure);
    const directOtoplastyRange =
      asksForAmount && DIRECT_OTOPLASTY_PRICE_PROCEDURES.has(procedure);
    if (directLiftingRange && previousLiftingRangeReply) {
      return {
        ...plan,
        route: "human_review",
        reason: "lifting_price_range_already_sent_review",
        professional:
          plan.professional || context.professional || "amanda",
        procedure,
        automaticAllowed: false,
      };
    }
    if (directOtoplastyRange && previousOtoplastyRangeReply) {
      return {
        ...plan,
        route: "human_review",
        reason: "otoplasty_price_range_already_sent_review",
        professional:
          plan.professional || context.professional || "amanda",
        procedure,
        automaticAllowed: false,
      };
    }
    return {
      ...plan,
      route: directLiftingRange || directOtoplastyRange
        ? "standard_reply"
        : "human_review",
      reason: directLiftingRange
        ? "lifting_price_range_direct"
        : directOtoplastyRange
          ? "otoplasty_price_range_direct"
        : asksForAmount
          ? procedure
            ? "surgical_price_range_review"
            : "price_range_without_confirmed_procedure"
          : "surgical_price_terms_review",
      replyCode: plan.replyCode || context.replyCode,
      professional:
        plan.professional || context.professional || "amanda",
      procedure,
      automaticAllowed: directLiftingRange || directOtoplastyRange,
    };
  }

  const mayContinueWithAI =
    plan.route === "human_review" &&
    plan.reason === "outside_conservative_rules";

  return {
    ...plan,
    route: mayContinueWithAI ? "standard_reply" : plan.route,
    reason: mayContinueWithAI
      ? "known_conversation_continuation"
      : plan.reason,
    replyCode: plan.replyCode || context.replyCode,
    professional: plan.professional || context.professional,
    procedure:
      plan.procedure ||
      context.procedure ||
      recentPatientProcedure?.key ||
      recentClinicProcedure?.key,
    automaticAllowed: mayContinueWithAI ? true : plan.automaticAllowed,
  };
}

export function planAutomation(input) {
  // Every route must carry the actual current turn. The caller may not have
  // appended it to history yet; a previous patient turn cannot stand in for it.
  return {...buildAutomationPlan(input), currentText:String(input.text || '').trim()};
}

// Leave purely informational questions about a child on the existing
// clinical handoff path. It can acknowledge receipt after a successful
// team alert. Price, slot and ad requests must stop before any preview.
function needsPediatricHold(text, history) {
  if (!needsMinorReview(text, history)) return false;
  return !(/\b(?:crian[cç]a|beb[eê])\b/i.test(text) &&
    !/\b(?:otoplastia|lifting|cervicoplastia|M26\w+|agendar|marcar|hor[aá]rios?)\b/i.test(text) &&
    isConsultationInformationRequest(text) && !isPriceAmountInquiry(text) &&
    !PRICE_TERMS_PATTERN.test(text) && !isSchedulingRequest(text));
}

function minorReviewPlan(procedure, professional, currentText) {
  return {route:"human_review", reason:"pediatric_review", replyCode:null, professional:professional || null,
    procedure:procedure || null, automaticAllowed:false, currentText};
}

function buildAutomationPlan({
  text,
  messageType,
  reference,
  platform,
  referralContext,
  templateId,
  recentConversation,
  contactAt,
}) {
  const normalizedText = String(text || "").trim();
  const normalizedType = String(messageType || "text").toLowerCase();
  if (isReactionMessageType(messageType)) {
    return { route: "ignore", reason: "reaction_event", replyCode: null,
      professional: null, procedure: null, automaticAllowed: false };
  }
  const procedure = detectProcedure(
    normalizedText,
    reference,
    referralContext,
  );
  const siteServicePickerPrefill =
    isSiteServicePickerPrefill(normalizedText);

  const mediaContinuesCommercialOutreach =
    ["image", "video", "document"].includes(normalizedType) &&
    hasRecentCommercialSolicitationContext(recentConversation, {
      at: contactAt,
    });

  if (
    isCommercialSolicitation(normalizedText) ||
    mediaContinuesCommercialOutreach
  ) {
    return {
      route: "ignore",
      reason: "commercial_solicitation_or_partnership",
      replyCode: null,
      professional: null,
      procedure: null,
      automaticAllowed: false,
    };
  }

  if (normalizedType === "text" && isAutomatedBusinessReply(normalizedText)) {
    return { route: "ignore", reason: "automated_business_reply", replyCode: null,
      professional: null, procedure: null, automaticAllowed: false };
  }

  if (normalizedType === "text" && matchesAny(normalizedText, IRRELEVANT_PERSONAL_PATTERNS)) {
    return {
      route: "ignore",
      reason: "irrelevant_or_personal_contact",
      replyCode: null,
      professional: null,
      procedure: null,
      automaticAllowed: false,
    };
  }

  // Do not downgrade a symptom in a caption to a routine attachment or
  // payment receipt. An urgent plan never authorizes automated advice.
  if (hasPossibleUrgentSymptoms(normalizedText)) {
    return {
      route: "human_review",
      reason: "possible_urgent_symptoms",
      replyCode: "ALERT-URG-01",
      professional: null,
      procedure: procedure?.key || null,
      automaticAllowed: false,
    };
  }
  if (["image", "document"].includes(normalizedType) && reportsPersonalPayment(normalizedText)) {
    return {route:"human_review", reason:"existing_patient_administrative_followup", paymentReview:true,
      professional:null, procedure:null, replyCode:null, automaticAllowed:false};
  }
  if (normalizedType !== "text" || !normalizedText) {
    return {
      route: "human_review",
      reason: "unsupported_or_empty_message",
      replyCode: null,
      professional: null,
      procedure: procedure?.key || null,
      automaticAllowed: false,
    };
  }

  const opening = openingContext(normalizedText);
  const own = foldMarketingText(opening.addition);
  if (opening.stop || opening.human) {
    return {route:"human_review", reason:opening.stop ? "contact_refused" : "human_requested",
      replyCode:null, professional:null, procedure:null, automaticAllowed:false};
  }
  // An age supplied after an ad must win over its prefilled adult procedure.
  // Preserve the original otoplasty protection for indirect age descriptions.
  const otoplasty = /\botoplastia\b/i.test(normalizedText);
  if (needsPediatricHold(normalizedText, recentConversation) ||
      (otoplasty && /\b(?:de|com)\s+(?:[1-9]|1[0-7]) anos?\b/i.test(normalizedText))) {
    const daniel = matchesAny(normalizedText, DANIEL_PATTERNS);
    const amanda = Boolean(otoplasty || procedure || matchesAny(normalizedText, AMANDA_PATTERNS));
    const professional = daniel === amanda ? null : daniel ? "daniel" : "amanda";
    return minorReviewPlan(otoplasty ? "otoplastia" : procedure?.key, professional, normalizedText);
  }

  if (careOrImageConsentQuestion(normalizedText)) {
    const administrative = /\b(?:retorno|consulta (?:de )?pos[ -]?operatori[oa])\b/.test(foldMarketingText(normalizedText)) &&
      !/\b(?:sintomas?|dor|sangramento|fotos?|imagens?|antes e depois)\b/.test(foldMarketingText(normalizedText));
    return {route:"human_review", reason:administrative ? "existing_patient_administrative_followup" : "individual_assessment", replyCode:null,
      professional:matchesAny(normalizedText, DANIEL_PATTERNS) ? "daniel" : "amanda",
      procedure:procedure?.key || null, automaticAllowed:false, currentText:normalizedText};
  }

  if (matchesAny(normalizedText, PENDING_HOSPITAL_QUOTE_PATTERNS)) {
    return {
      route: "human_review",
      reason: "pending_hospital_quote_followup",
      replyCode: null,
      professional: "amanda",
      procedure: procedure?.key || null,
      automaticAllowed: false,
    };
  }

  if (matchesAny(normalizedText, EXISTING_PATIENT_FOLLOW_UP_PATTERNS) && !reportsPersonalPayment(normalizedText)) {
    return {
      route: "human_review",
      reason: "existing_patient_administrative_followup",
      replyCode: null,
      professional: null,
      procedure: procedure?.key || null,
      automaticAllowed: false,
    };
  }

  if (matchesAny(normalizedText, APPEARANCE_DISTRESS_PATTERNS)) {
    return {
      route: "human_review",
      reason: "intense_appearance_distress",
      replyCode: null,
      professional: "amanda",
      procedure: procedure?.key || null,
      automaticAllowed: false,
    };
  }

  if (needsIndividualClinicalReview(normalizedText)) {
    const daniel = matchesAny(normalizedText, DANIEL_PATTERNS);
    const amanda = Boolean(procedure || matchesAny(normalizedText, AMANDA_PATTERNS));
    return {route:"human_review", reason:"individual_assessment", replyCode:null,
      professional:daniel === amanda ? null : daniel ? "daniel" : "amanda",
      procedure:null, automaticAllowed:false};
  }

  // A commercial withdrawal must never suppress clinical or payment review.
  if (opening.interestEnded && !reportsPersonalPayment(normalizedText) && !needsBookingPaymentReview(normalizedText)) {
    return {route:"ignore",reason:"patient_paused",replyCode:null,professional:null,procedure:null,automaticAllowed:false};
  }
  if (guideQuestionIntent(normalizedText)) {
    return {route:"standard_reply",reason:"consultation_information_request",replyCode:"AMANDA-CONSULTA-INFO-01",
      professional:"amanda",procedure:procedure?.key || null,currentText:normalizedText,automaticAllowed:true};
  }

  const packageContext = !siteServicePickerPrefill && cardiologyPackageContext(normalizedText, recentConversation);
  if (packageContext) {
    const surgical = packageContext === "surgical";
    return {
      route: "human_review",
      reason: surgical ? "surgical_cardiology_package" : "unclear_cardiology_cost",
      professional: surgical ? "amanda" : null,
      procedure: surgical ? procedure?.key || null : null,
      automaticAllowed: false, replyCode: null,
    };
  }

  // A shared clinic link must not inherit the last doctor's identity.
  const liv = foldMarketingText(normalizedText);
  if (/\bsite da liv\b/.test(liv)) {
    if (matchesAny(normalizedText, AMANDA_PATTERNS) && matchesAny(normalizedText, DANIEL_PATTERNS)) {
      const correction = liv.split(/\b(?:na verdade|corrigindo|quis dizer)\b/).slice(1).at(-1);
      const target = correction && !/[?？]|\b(?:nao|ou|nem|se|talvez)\b/.test(correction)
        ? latestNamedConversationProfessional([{role:"user",text:correction}]) : null;
      return {route:"human_review", reason:"liv_professional_correction", replyCode:null,
        professional:target || null, procedure:null, automaticAllowed:false};
    }
    if (/^ola[!. ]+vim pelo site da liv\. tenho uma duvida sobre o atendimento\.?$/.test(liv)) {
      return {route:"standard_reply", reason:"liv_clarification", replyCode:"ORG-DIR-01",
        professional:null, procedure:null, automaticAllowed:true};
    }
  }

  const mentionsAmanda = matchesAny(normalizedText, AMANDA_PATTERNS);
  const mentionsDaniel = !siteServicePickerPrefill && matchesAny(normalizedText, DANIEL_PATTERNS);
  if (declinesPriceWithoutNewRequest(normalizedText)) {
    return {route:"human_review", reason:"ai_safety_triage", priceDeclined:true, replyCode:null,
      professional:null, procedure:null, automaticAllowed:false};
  }
  if (reportsPersonalPayment(normalizedText) || needsBookingPaymentReview(normalizedText)) {
    return {route:"human_review", reason:"existing_patient_administrative_followup", paymentReview:true,
      replyCode:null, professional:mentionsDaniel === mentionsAmanda ? null : mentionsDaniel ? "daniel" : "amanda",
      procedure:null, automaticAllowed:false};
  }
  const namesAnotherDoctor = /\b(?:consulta|avaliacao)\s+(?:(?:com|do|da|de)\s+)?(?:a\s+|o\s+)?(?:dra?|doutora?)\.?\s+(?!(?:amanda|daniel|nao|tem|fica|custa|online|hoje|amanha|por|para|que|qual|quanto|atende|aceita)\b)[a-z]{3,}\b/.test(liv) ||
    /\b(?:Dr[a]?|Doutor[a]?)\.?\s+(?!Amanda\b|Daniel\b)\p{Lu}\p{Ll}{2,}\b/u.test(opening.referrer ? normalizedText.replace(/\bDr[a]?\.?\s+\p{L}+\s+me indicou a\s+/iu, "") : normalizedText);
  if (namesAnotherDoctor && /\b(?:consulta|avaliacao)\b/.test(liv) && isPriceAmountInquiry(normalizedText)) {
    return {route:"human_review", reason:"other_professional_fee", replyCode:null,
      professional:null, procedure:null, automaticAllowed:false};
  }
  if (mentionsDaniel) {
    return {
      route: "daniel_greeting_and_alert",
      reason: "cardiology_or_dr_daniel",
      replyCode: "DANIEL-ENC-01",
      professional: "daniel",
      procedure: null,
      automaticAllowed: true,
    };
  }

  // The approved facial mini range cannot be extrapolated to a neck-only request.
  if (/\bmini[ -]?lifting (?:cervical|(?:do |de )?pescoco)\b/.test(own) &&
      /\b(?:valor(?:es)?|precos?|faixa|custa|custo|orcamento|quanto)\b/.test(foldMarketingText(normalizedText))) {
    return {route:"human_review",reason:"individual_assessment",professional:"amanda",
      procedure:null,replyCode:null,automaticAllowed:false};
  }
  // A personal question about technique requires a clinician's input even on a price page.
  if (opening.origin && /\b(?:endoscopic[oa]|anestesia|anestesista|sedacao)\b/.test(own)) {
    return {route:"human_review",reason:"technique_question",professional:"amanda",
      procedure:procedure?.key || null,replyCode:null,automaticAllowed:false};
  }
  if (asksCostToBook(normalizedText)) {
    return {route:"standard_reply", reason:"price_subject_clarification", replyCode:"CONTEXT-CLARIFY-01",
      professional:null, procedure:null, automaticAllowed:true, priceClarification:"ambiguous"};
  }
  if (opening.paused) {
    return {route:"ignore",reason:"patient_paused",replyCode:null,professional:null,procedure:null,automaticAllowed:false};
  }
  if (/\b(?:ja operei|refazer a cirurgia|preciso operar|voltar ao trabalho|pela foto|pela imagem)\b/.test(own) &&
      /\b(?:refazer|preciso operar|quanto tempo|preciso de cirurgia|tenho indicacao|preciso fazer cirurgia)\b/.test(own) && !/preciso operar ou posso esperar\??$/.test(own)) {
    return {route:"human_review",reason:"individual_assessment",replyCode:null,professional:mentionsAmanda || procedure ? "amanda" : null,procedure:null,automaticAllowed:false};
  }
  if (/\bja (?:deixei|informei|passei|mandei|enviei) (?:o |a )?(?:meu |minha )?(?:horario|disponibilidade)\b/.test(own) ||
      /^e com el[ae]\?? quanto fica\?$/.test(own)) {
    return {route:"human_review",reason:"existing_patient_administrative_followup",
      professional:null,procedure:null,replyCode:null,automaticAllowed:false};
  }
  if (opening.correction && /\b(?:palpebras?|so a consulta|onde fica)\b/.test(own) &&
      !isPriceAmountInquiry(own) && !/\b(?:ou|talvez|nao quero)\b/.test(own)) {
    const eyelids = /\bpalpebras?\b/.test(own);
    return {route:"standard_reply",reason:"opening_correction",replyCode:null,automaticAllowed:true,
      professional:mentionsAmanda || procedure ? "amanda" : null,procedure:eyelids ? "blefaroplastia" : null};
  }
  const asksPriceAmount = isPriceAmountInquiry(normalizedText);
  const asksPriceTerms = PRICE_TERMS_PATTERN.test(normalizedText);
  const separateAmount = asksPriceTerms && liftingOpeningDetails(normalizedText) &&
    normalizedText.split(/\r?\n/).some(line => /^(?:(?:bom dia|boa tarde|boa noite|oi|ola)[,\s]+)?(?:valor(?:es)?|preco)[?!.\s]*$/.test(foldMarketingText(line)));
  const requestsAmountAlongsideTerms = separateAmount || /\bquanto\s+(?:custa|fica|sai|[eé])\b|\bqual\s+(?:[eé]\s+)?(?:o\s+)?(?:valor|pre[cç]o|custo)\b|\b(?:saber|passar|informe|informa|manda|mande)\b.{0,30}\b(?:valor|pre[cç]o|faixa|m[eé]dia)\b/i.test(normalizedText);
  const asksPrice = asksPriceAmount || asksPriceTerms;
  const asksScheduling = SCHEDULING_PATTERN.test(withoutNegatedSchedulingMentions(normalizedText));
  const marketingPrefilledMessage =
    isLikelyMarketingPrefilledMessage({
      templateId,
    }) && !(opening.origin && opening.addition) && !explicitBookingAddition(normalizedText);
  const prefillTemplateId = normalizeMarketingPrefillTemplateId(templateId);
  const priceMentionIsTemplateContext =
    marketingPrefilledMessage &&
    STANDARD_PRICE_AVAILABILITY_TEMPLATE_PATTERN.test(
      foldMarketingText(normalizedText),
    );
  const questionTopics = consultationQuestionTopics(normalizedText);
  if (asksForResults(normalizedText) && /\b(?:atendem?|tem atendimento|ha atendimento|tem consulta) (?:tambem )?(?:aos? |nos? |de )?sabados?\b/.test(foldMarketingText(normalizedText))) {
    questionTopics.push("case_gallery", "saturday");
  }
  if (opening.identityQuestion && !asksPrice && !mentionsDaniel) {
    return {route:"standard_reply",reason:"automation_identity",professional:mentionsAmanda ? "amanda" : null,
      procedure:null,replyCode:null,automaticAllowed:true};
  }
  if (opening.origin && opening.addition && !asksPrice && !opening.declined &&
      (opening.beneficiary || (opening.naturalResultConcern && ["lifting_facial","lifting_cervical","blefaroplastia"].includes(procedure?.key)) || /^(?:nao moro em (?:sp|sao paulo)[.! ]+)?quero online[!. ]*$/.test(own) ||
       /^a avaliacao e (?:atraves de uma consulta )?presencial[?.! ]*$/.test(own) ||
       /^(?:queria|quero|gostaria de) melhorar (?:a )?regiao dos olhos[!. ]*$/.test(own))) {
    return {route:"standard_reply",reason:"personal_addition",professional:"amanda",procedure:procedure?.key || null,
      replyCode:null,automaticAllowed:true};
  }
  // A specific consultation fee is not a surgical quote, even when the
  // person edits a site template from a procedure price guide.
  const onlyConsultationFee = questionTopics.includes("price_consultation") &&
    !questionTopics.includes("price_surgery") && !priceMentionIsTemplateContext;
  const asksConsultationInformation =
    (!marketingPrefilledMessage || onlyConsultationFee) &&
    isConsultationInformationRequest(normalizedText);
  const asksInsuranceAcceptance =
    isInsuranceAcceptanceRequest(normalizedText);

  if (!marketingPrefilledMessage && !procedure && inPersonPaymentQuestion(normalizedText, recentConversation)) {
    return {route:"standard_reply", reason:PAYMENT_REASON, replyCode:PAYMENT_CODE,
      professional:"amanda", procedure:null, automaticAllowed:true};
  }
  if (!marketingPrefilledMessage && !LEGACY_ADMINISTRATIVE_REQUEST_PATTERN.test(normalizedText) &&
      /\b(?:online|on-line|teleconsulta|videochamada|videoconsulta|remot[oa]|a distancia|por video)\b/i.test(normalizedText) &&
      !questionTopics.includes('remote_consultation')) {
    // Mentioning an online channel or declining a modality cannot select the
    // remote consultation preview. The AI still receives the complete request.
    return {route:'standard_reply', reason:'open_question_for_ai', replyCode:null,
      professional:mentionsAmanda || procedure ? 'amanda' : null, procedure:procedure?.key || null,
      automaticAllowed:true, currentText:normalizedText};
  }
  if (asksPrice && !onlyConsultationFee && liftingOpeningDetails(normalizedText)?.conflict) {
    return {route:"human_review", reason:"surgical_price_review", replyCode:null, priceScopeChanged:true,
      professional:"amanda", procedure:null, automaticAllowed:false, questionTopics};
  }
  if (needsPapadaStartingPriceReview(normalizedText)) {
    return {route:"human_review", reason:"surgical_price_review", replyCode:null,
      professional:procedure ? "amanda" : null, procedure:null, automaticAllowed:false, questionTopics};
  }
  // A copied quote for lifting can be followed by a correction to eyelids.
  // Neither range covers both regions or a change of procedure.
  if (asksPrice && /\b(?:minilifting|lifting)\b/i.test(normalizedText) &&
      /\b(?:blefaroplastia|p[aá]lpebras?)\b/i.test(normalizedText)) {
    return {route:"human_review", reason:"surgical_price_review", replyCode:null,
      professional:"amanda", procedure:null, automaticAllowed:false, questionTopics};
  }
  // An appended fee question is explicit even with the site's attribution.
  // Keep the bundle subject to the same scope, history and outbound checks.
  const combinedFaceRequest = !priceMentionIsTemplateContext &&
    /\b(?:blefaroplastia|minilifting|lifting facial|lifting cervical|cervicoplastia)\b/i.test(normalizedText) &&
    questionTopics.includes("price_consultation") && questionTopics.includes("price_surgery");
  if ((!marketingPrefilledMessage || combinedFaceRequest) &&
      !LEGACY_ADMINISTRATIVE_REQUEST_PATTERN.test(normalizedText) && questionTopics.length >= 2) {
    const bundledPricePlan = resolveBundledSurgicalPricePlan(normalizedText, questionTopics, recentConversation);
    if (marketingPrefilledMessage && combinedFaceRequest && !bundledPricePlan?.automaticAllowed) {
      return {route:"human_review", reason:"surgical_price_review", replyCode:null,
        professional:"amanda", procedure:bundledPricePlan?.procedure || null,
        automaticAllowed:false, questionTopics};
    }
    return {route:'standard_reply', reason:'consultation_question_bundle', replyCode:'AMANDA-CONSULTA-BUNDLE-01',
      professional:'amanda', procedure:bundledPricePlan?.procedure || (questionTopics.includes("case_gallery") ? procedure?.key : null), automaticAllowed:true,
      currentText:normalizedText, questionTopics, bundledPricePlan};
  }

  if (asksInsuranceAcceptance) {
    return {
      route: "standard_reply",
      reason: "insurance_acceptance_request",
      replyCode: "INSURANCE-ACCEPTANCE-01",
      professional: mentionsAmanda ? "amanda" : null,
      procedure: procedure?.key || null,
      automaticAllowed: true,
    };
  }

  if (CAMPAIGN_REFERENCE_QUESTION_PATTERN.test(normalizedText)) {
    return {
      route: "standard_reply",
      reason: "campaign_reference_explanation",
      replyCode: "CAMPAIGN-REFERENCE-01",
      professional: "amanda",
      procedure: procedure?.key || null,
      automaticAllowed: true,
    };
  }

  // Mentioning Instagram as the source is not a request for the profile.
  const wantsExamples = asksForResults(normalizedText);
  const channelRequest = normalizedText.replace(
    /\b(?:vim|vi|cheguei|encontrei|achei|conheci|conhe[cç]o)(?:\s+(?:voc[eê]s?|a dra\.? amanda|o an[uú]ncio|o perfil))?\s+(?:no|do|pelo)\s+(?:seu\s+)?(?:instagram|insta)\b/gi, "",
  );
  if (OFFICIAL_INSTAGRAM_REQUEST_PATTERN.test(channelRequest) && !wantsExamples && !asksConsultationInformation && !asksPrice && !asksScheduling) {
    return {
      route: "standard_reply",
      reason: "official_instagram_request",
      replyCode: "AMANDA-OFFICIAL-LINKS-01",
      professional: "amanda",
      procedure: procedure?.key || null,
      automaticAllowed: true,
    };
  }

  if (LEGACY_ADMINISTRATIVE_REQUEST_PATTERN.test(normalizedText)) {
    return {
      route: "human_review",
      reason: "existing_patient_administrative_followup",
      replyCode: null,
      professional: null,
      procedure: procedure?.key || null,
      automaticAllowed: false,
    };
  }

  if (HOSPITAL_SETTING_QUESTION_PATTERN.test(normalizedText)) {
    const approvedProcedure =
      APPROVED_HOSPITAL_LIFTING_PROCEDURES.has(procedure?.key);
    return {
      route: approvedProcedure ? "standard_reply" : "human_review",
      reason: approvedProcedure
        ? "hospital_setting_request"
        : "hospital_setting_context_required",
      replyCode: approvedProcedure ? "AMANDA-HOSPITAL-01" : null,
      professional: "amanda",
      procedure: procedure?.key || null,
      automaticAllowed: approvedProcedure,
    };
  }

  if (isProfessionalExperienceDetailRequest(normalizedText)) {
    return {
      route: "human_review",
      reason: "professional_experience_detail_review",
      replyCode: "AMANDA-EXPERIENCE-PARTIAL-01",
      professional: "amanda",
      procedure: procedure?.key || null,
      automaticAllowed: false,
    };
  }

  // A remote assessment is a modality question even beside "orçamento".
  // The AI can use the approved modality/fee; this signal never books a slot.
  if (!marketingPrefilledMessage && questionTopics.includes('remote_consultation')) {
    return {route:'standard_reply', reason:'open_question_for_ai', replyCode:null,
      professional:mentionsAmanda || procedure ? 'amanda' : null, procedure:procedure?.key || null, automaticAllowed:true, currentText:normalizedText};
  }

  if (asksConsultationInformation) {
    return {
      route: "standard_reply",
      reason: "consultation_information_request",
      currentText: normalizedText,
      replyCode: "AMANDA-CONSULTA-INFO-01",
      professional: "amanda",
      procedure: procedure?.key || null,
      automaticAllowed: true,
      consultationPriceRequested:
        isConsultationPriceRequest(normalizedText),
    };
  }

  // A mensagem automática é somente contexto de origem. Nenhuma palavra do
  // template conta como pergunta pessoal de preço ou intenção de agenda.
  if (asksPrice && !priceMentionIsTemplateContext) {
    const procedureKey = procedure?.key || null;
    const hospitalQuestion = procedureKey === "lifting_facial" ? faceHospitalQuestion(normalizedText) : "";
    const automaticPrice = isAutomaticSurgicalPriceProcedure(procedureKey);
    return resolveSurgicalPricePlan({
      route: automaticPrice ? "standard_reply" : "human_review",
      reason: automaticPrice
        ? "price_initial_information"
        : procedureKey
          ? "surgical_price_review"
          : "price_without_confirmed_procedure",
      replyCode: null,
      professional: "amanda",
      procedure: procedureKey,
      automaticAllowed: automaticPrice,
      priceRequestKind: asksPriceAmount && (!asksPriceTerms || requestsAmountAlongsideTerms || hospitalQuestion === "reference") ? "amount" : "terms",
      platform: platform || null,
      currentText: normalizedText,
    });
  }

  if (wantsExamples && !matchesAny(normalizedText, DANIEL_PATTERNS)) {
    return {
      route: "standard_reply", reason: "open_question_for_ai", professional: "amanda",
      procedure: procedure?.key || null, automaticAllowed: true, currentText: normalizedText,
      replyCode: "AMANDA-ANTES-DEPOIS-01", marketingPrefill: marketingPrefilledMessage, prefillTemplateId,
    };
  }

  if (marketingPrefilledMessage && !procedure) {
    return {
      route: "standard_reply",
      reason: "marketing_prefilled_without_procedure",
      replyCode: "ORG-DIR-01",
      professional: null,
      procedure: null,
      automaticAllowed: true,
      marketingPrefill: true,
      prefillTemplateId,
    };
  }

  if (procedure) {
    return {
      route: "standard_reply",
      reason: "known_procedure",
      replyCode: procedure.code,
      professional: "amanda",
      procedure: procedure.key,
      automaticAllowed: true,
      priceMentionIsTemplateContext,
      marketingPrefill: marketingPrefilledMessage,
      prefillTemplateId,
    };
  }

  if (asksScheduling && mentionsAmanda) {
    return {
      route: "standard_reply",
      reason: "amanda_scheduling_without_procedure",
      replyCode: "AMANDA-AGENDA-01",
      professional: "amanda",
      procedure: null,
      automaticAllowed: true,
    };
  }

  if (SIMPLE_GREETING_PATTERN.test(normalizedText)) {
    return {
      route: "standard_reply",
      reason: "simple_greeting",
      replyCode: "ORG-DIR-01",
      professional: null,
      procedure: null,
      automaticAllowed: true,
    };
  }

  if (
    String(platform || "").trim().toLowerCase() === "meta" &&
    referralContext &&
    typeof referralContext === "object"
  ) {
    return {
      route: "standard_reply",
      reason: "meta_referral_initial_inquiry",
      replyCode: procedure?.code || "META-DIR-01",
      professional: "amanda",
      procedure: procedure?.key || null,
      automaticAllowed: true,
    };
  }

  if (
    String(reference || "").startsWith("WHATSAPP-DIRETO") &&
    normalizedText.length <= 80 &&
    isGenericPatientOpening(normalizedText)
  ) {
    return {
      route: "standard_reply",
      reason: "short_direct_initial_inquiry",
      replyCode: "ORG-DIR-01",
      professional: null,
      procedure: null,
      automaticAllowed: true,
    };
  }

  const openClinicQuestion =
    OPEN_CLINIC_QUESTION_PATTERN.test(normalizedText) &&
    (/\?/.test(normalizedText) ||
      /\b(?:como|onde|qual|quais|quanto|tem|pode|aceita|funciona)\b/i.test(
        normalizedText,
      ));

  return {
    // Hard safety, care, scheduling, commercial and administrative cases were
    // already handled above. Everything else reaches the AI so it can decide
    // from meaning and context instead of treating missing punctuation or an
    // unexpected phrasing as an automatic human handoff.
    route: "standard_reply",
    reason: openClinicQuestion
      ? "open_question_for_ai"
      : "ai_safety_triage",
    replyCode: null,
    professional: mentionsAmanda ? "amanda" : null,
    procedure: null,
    automaticAllowed: true,
    platform: platform || null,
    currentText: normalizedText,
  };
}
