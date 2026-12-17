import { PRICE_SUBJECT_QUESTION, consultationQuestionTopics, priceChoiceRequest } from './patient-turn-context.mjs';
import { resolveBundledSurgicalPricePlan } from './surgical-price-policy.mjs';
import { getRecommendedSiteResource } from './site-content.mjs';
import { buildBeforeAfterReply, CLINIC_ADDRESS, CLINIC_PARKING_REPLY, CLINIC_TRANSIT_REPLY, AMANDA_CONSULTATION_PRICE_REPLY, AMANDA_CONSULTATION_PAYMENT_REPLY, AMANDA_PRIVATE_REIMBURSEMENT_REPLY, AMANDA_REMOTE_CONSULTATION_REPLY, AMANDA_REMOTE_CONSULTATION_PRICE_REPLY } from './patient-replies.mjs';
import { buildSurgicalPriceSuggestedReply } from './surgical-price-review.mjs';
import { BRUNA_INTRODUCTION } from './patient-facing-identity.mjs';
import { usableProfileFirstName } from './profile-name.mjs';

export const CONSULTATION_BUNDLE_REASON = 'consultation_question_bundle';
export const CONSULTATION_BUNDLE_CODE = 'AMANDA-CONSULTA-BUNDLE-01';

// Shared pure composition for the webhook and delayed human-context processor.
// The caller still requires a matching high-confidence semantic decision and
// delivered human alert for pending details before making a patient promise.
export function buildConsultationQuestionBundle({plan, text = '', recentConversation = [], patientName = '', introduceBruna = false}) {
  if (plan?.reason !== CONSULTATION_BUNDLE_REASON) return null;
  if (plan.professional && plan.professional !== 'amanda') return null;
  const choice = priceChoiceRequest(text, recentConversation);
  const resolvedText = choice && choice !== PRICE_SUBJECT_QUESTION ? choice : text;
  const topics = consultationQuestionTopics(resolvedText);
  const saturday = plan.questionTopics?.includes("saturday") && plan.questionTopics.includes("case_gallery");
  if (saturday) topics.push("case_gallery", "saturday");
  if (!topics.length || (topics.length < 2 && resolvedText === text)) return null;
  const pricePlan = topics.includes("combined_face") ? null : resolveBundledSurgicalPricePlan(resolvedText, topics, recentConversation);
  const pendingDetails = [];
  if (saturday) pendingDetails.push('se há atendimento aos sábados');
  if (topics.includes('scheduling')) pendingDetails.push('quais horários estão disponíveis para a consulta');
  if (topics.includes("combined_face")) pendingDetails.push("a referência para rosto e pescoço juntos");
  const travelOption = !topics.includes("remote_consultation") && topics.includes("stay") &&
    /moramos longe/i.test(text) && !/presencial|não (?:quero|queremos|posso)|nao (?:quero|queremos|posso)/i.test(text);
  const remoteConsultation = topics.includes("remote_consultation") || travelOption;
  if (topics.includes('payment_terms')) pendingDetails.push('se é preciso algum pagamento para reservar o horário');
  if (topics.includes('reimbursement_document')) pendingDetails.push('a emissão do relatório para solicitar reembolso, além da nota fiscal');
  const needsPriceClarification = Boolean(pricePlan && !pricePlan.procedure);
  const priceAllowed = Boolean(pricePlan?.automaticAllowed && /price_range_direct$/.test(pricePlan.reason));
  if (pricePlan && !needsPriceClarification && !priceAllowed) pendingDetails.push('a estimativa de valor para a cirurgia');
  const name = usableProfileFirstName(patientName);
  const opening = introduceBruna ? `Olá${name ? ', ' + name : ''}! ${BRUNA_INTRODUCTION}` : '';
  const concern = /pesco[cç]o[\s\S]{0,100}(?:mais me incomoda|mais incomoda)|(?:mais me incomoda|maior inc[oô]modo)[\s\S]{0,60}pesco[cç]o/i.test(text)
    ? 'Entendi que o pescoço é o que mais incomoda neste momento.' : '';
  const priceBody = priceAllowed ? buildSurgicalPriceSuggestedReply({procedure:pricePlan.procedure, currentText:text,
    recentConversation, directToPatient:true, introduceBruna:false, offerNextStep:false, includeGreeting:false}) : '';
  const pendingBody = pendingDetails.length ? `Vou confirmar com a equipe ${pendingDetails.join(' e ')}.` : '';
  const clarification = needsPriceClarification
    ? /\blifting\b/i.test(text)
      ? /pesco[cç]o/i.test(text)
        ? 'Sobre o lifting: você quer uma referência para o pescoço apenas ou também para o rosto?'
        : 'Sobre o lifting: você se refere ao rosto, ao pescoço ou aos dois?'
      : 'Sobre o valor da cirurgia: qual procedimento você está pesquisando?'
    : '';
  // Payment terms for in-person visits do not apply to video visits.
  const asksPayment = topics.includes("consultation_payment");
  const insurance = topics.includes("insurance") || topics.includes("reimbursement_document");
  const invoiceOnly = topics.includes("invoice") && !insurance && !asksPayment;
  if (remoteConsultation && asksPayment) return null;
  const confirmsOnline = remoteConsultation && topics.includes("price_consultation") &&
    !travelOption && !topics.includes("both_modalities") &&
    /(?:pode ser|teria como(?: ser)?|dá (?:pra|para) ser|faz consulta)\s+(?:consulta\s+)?(?:online|on-line|por vídeo)\b/iu.test(text) &&
    !/exterior|fora do (?:país|brasil)|outro país/iu.test(text);
  const body = [opening, concern,
    (topics.includes("both_modalities") || (travelOption && topics.includes("price_consultation"))) && AMANDA_CONSULTATION_PRICE_REPLY,
    topics.includes("clinic_address") && "A clínica fica em " + CLINIC_ADDRESS + ".",
    topics.includes("parking") && CLINIC_PARKING_REPLY,
    topics.includes("transit") && CLINIC_TRANSIT_REPLY,
    topics.includes("stay") && "A Dra. Amanda poderá orientar quanto tempo você precisaria ficar em São Paulo após a cirurgia.",
    remoteConsultation && (!topics.includes('price_consultation') || /exterior|fora do (?:país|brasil)|outro país/iu.test(text)) && AMANDA_REMOTE_CONSULTATION_REPLY,
    confirmsOnline && "Sim, pode ser online.",
    topics.includes('price_consultation') && (remoteConsultation
      ? (travelOption ? "Se preferirem começar à distância, há também a opção online. " : "") + AMANDA_REMOTE_CONSULTATION_PRICE_REPLY
      : AMANDA_CONSULTATION_PRICE_REPLY),
    asksPayment && (topics.includes("price_consultation") ? AMANDA_CONSULTATION_PAYMENT_REPLY :
      "Para a consulta presencial, " + AMANDA_CONSULTATION_PAYMENT_REPLY.replace(/^O /, "o ")),
    invoiceOnly && "Emitimos nota fiscal da consulta.",
    insurance && AMANDA_PRIVATE_REIMBURSEMENT_REPLY,
    priceBody,
    saturday && buildBeforeAfterReply({siteResource:getRecommendedSiteResource({procedure:plan.procedure, currentMessage:text,recentConversation})}),
    pendingBody, clarification,
  ].filter(Boolean).join('\n\n');
  return {body, topics, pricePlan, priceAllowed, needsPriceClarification, pendingDetails,
    candidate:{status:'completed', model:'deterministic-consultation-bundle', decision:{route:'standard_reply',confidence:'high',
      automaticAllowed:true,urgent:false,professional:'amanda',procedure:pricePlan?.procedure || plan.procedure || '',
      replyCode:CONSULTATION_BUNDLE_CODE,suggestedReply:body,reviewReason:''}}};
}
