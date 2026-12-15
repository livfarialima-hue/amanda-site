import { createHash } from "node:crypto";
import { buildSurgicalPriceSuggestedReply } from "./surgical-price-review.mjs";

// Bind each closed request to its own name-free copy. A new website message
// never inherits permission from a partial match or a campaign identifier.
function expectedPriceDigest(text) {
  const request = text.trim().replace(/\s*\n\s*ref\. (?:SITE-lifting-facial-preco|G26LIFT(?:-SYNTHETIC|-[0-9]+-lifting-facial-preco)?)$/iu, "");
  if (request === "Olá! Gostaria de uma referência de valores para lifting facial só do rosto.") {
    return "bfde60d7fbfe31436f098847f5d7264ac5432c8086415be50769c8fc849e63bb";
  }
  if (/^(?:olá[!,]?\s+)?(?:quanto custa o lifting facial|qual (?:é )?o (?:valor|preço) do lifting facial)[.?!]?$/iu.test(request)) {
    return "669e67be24b998a56774701962a4e0907108d27f8595d5a15b8dc307d13017c5";
  }
  if (/^(?:olá[!,]?\s+)?(?:gostaria de uma faixa geral de valores para o lifting facial(?: como ponto de partida)?|li sobre o valor do lifting facial e gostaria de conversar sobre uma faixa geral de valores como ponto de partida)[.?!]?$/iu.test(request)) {
    return "ad17495a718fac1353f23898c3d57cdbdc8b566cdcce03f34cb5fd4706d94586";
  }
  return null;
}

export function selectTimeoutPriceReply({result, input, plan, action, candidate, contextConfirmed}) {
  if (result?.status !== "failed" || result.errorCode !== "timeout" || result.timeoutStage !== "initial" ||
      !result.firstContactVerified || input.firstContactEvidence !== true || !contextConfirmed || input.priorInteractionKnown !== false ||
      input.messageType !== "text" || !input.opportunityId || !input.eventId || input.routeStatus !== "resolved" ||
      input.professional !== "amanda" || input.procedure !== "lifting_facial" || typeof input.text !== "string" ||
      input.patientRelationship?.knownPatient !== false || input.patientRelationship.hasPendingHumanTask !== false ||
      !["unknown","new_lead"].includes(input.patientRelationship.state)) return null;
  const approvedDigest = expectedPriceDigest(input.text);
  if (!approvedDigest || input.recentConversation?.length) return null;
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
