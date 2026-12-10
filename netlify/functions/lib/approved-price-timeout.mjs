import { createHash } from "node:crypto";
import { buildSurgicalPriceSuggestedReply } from "./surgical-price-review.mjs";

const approvedDigest = "ae4a8396a02e7795caae9ccf933eb1420382163f53089353d9f3f636a3ca891d";
const priceOnly = /^(?:olá[!,]?\s+)?(?:quanto custa o lifting facial|qual (?:é )?o (?:valor|preço) do lifting facial|gostaria de uma faixa geral de valores para o lifting facial(?: como ponto de partida)?|li sobre o valor do lifting facial e gostaria de conversar sobre uma faixa geral de valores como ponto de partida)[.?!]?(?:\s*\n\s*ref\. (?:SITE-lifting-facial-preco|G26LIFT(?:-SYNTHETIC|-[0-9]+-lifting-facial-preco)?))?$/iu;

export function selectTimeoutPriceReply({result, input, plan, action, candidate, contextConfirmed}) {
  if (result?.status !== "failed" || result.errorCode !== "timeout" || result.timeoutStage !== "initial" ||
      !result.firstContactVerified || input.firstContactEvidence !== true || !contextConfirmed || input.priorInteractionKnown !== false ||
      input.messageType !== "text" || !input.opportunityId || !input.eventId || input.routeStatus !== "resolved" ||
      input.professional !== "amanda" || input.procedure !== "lifting_facial" || !priceOnly.test(input.text.trim()) ||
      input.patientRelationship?.knownPatient !== false || input.patientRelationship.hasPendingHumanTask !== false ||
      !["unknown","new_lead"].includes(input.patientRelationship.state)) return null;
  const contract = action?.replyContract;
  const decision = candidate?.decision;
  if (plan?.reason !== "lifting_price_range_direct" || plan.professional !== input.professional ||
      plan.procedure !== input.procedure || plan.route !== "standard_reply" || !plan.automaticAllowed ||
      action?.action !== "respond" || !action.allowAutomaticReply || contract?.owner !== "bruna" ||
      contract.risk !== "yellow" || contract.allowedResponseKind !== "direct_answer" ||
      contract.unresolvedIntents?.length !== 1 || contract.unresolvedIntents[0] !== "price_surgery" ||
      candidate?.model !== "deterministic-approved-price" || decision?.replyCode !== "LIFTING-PRICE-RANGE-01" ||
      decision.professional !== input.professional || decision.procedure !== input.procedure ||
      decision.automaticAllowed !== true || decision.urgent !== false || decision.route !== "standard_reply") return null;
  const options = {currentText:input.text, procedure:input.procedure, directToPatient:true,
    recentConversation:input.recentConversation, sourceReference:input.sourceReference, referenceCategory:input.referenceCategory};
  const body = buildSurgicalPriceSuggestedReply(options);
  if (createHash("sha256").update(body).digest("hex") !== approvedDigest ||
      buildSurgicalPriceSuggestedReply({...options,patientName:input.patientProfileName}) !== decision.suggestedReply) return null;
  return {...candidate, decision:{...decision, suggestedReply:body, replyWording:"approved_exact"}};
}
