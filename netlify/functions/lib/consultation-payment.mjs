// Daniel, 12/12/2026. This exception is independent of the generic KB answer.
// Neither a guessed professional nor a payment keyword alone establishes scope.
export const PAYMENT_CODE = "AMANDA-CONSULTA-PRESENCIAL-PIX-01";
export const PAYMENT_REASON = "in_person_consultation_payment";
export const PAYMENT_COPY = "A consulta presencial com a Dra. Amanda custa R$ 500. No cartão, você pode dividir em 2x de R$ 250 sem juros. O total é o mesmo do Pix.";

function fold(text) {
  return String(text || "").normalize("NFD").replace(/\p{M}/gu,"")
    .toLowerCase().replace(/\bdra\./g,"dra").replace(/\s+/g," ").trim();
}

export function asksPaymentComparison(text) {
  const value = fold(text);
  return /\bpix\b/.test(value) && /\b(?:cartao|parcel\w*|credito)\b/.test(value) &&
    /\b(?:mesm[oa]|iguais|igual|diferenca|muda|diferente|acrescimo|juros)\b/.test(value);
}

export function inPersonPaymentQuestion(text, history = []) {
  const value = fold(text).replace(/^(?:oi|ola|bom dia|boa tarde|boa noite)[,! .]+/,"")
    .replace(/[?!.]+$/,"").trim();
  const question = value.replace(/\bconsulta(?: presencial)?(?: (?:com a|da) dra amanda)?\b/,"consulta");
  if (![
    /^(?:o )?(?:valor|preco) da consulta (?:parcelada e no pix|no pix e (?:parcelada|no cartao)|no cartao e no pix) e o mesmo$/,
    /^(?:(?:o )?(?:valor|preco) (?:da consulta )?e o mesmo |(?:a )?consulta tem o mesmo (?:valor|preco) )(?:no pix e (?:no cartao|parcelado)|no cartao e no pix)$/,
    /^(?:o )?valor (?:no pix e no cartao|no cartao e no pix) e o mesmo$/,
    /^(?:(?:em )?quantas vezes (?:posso )?|posso |da (?:pra|para) )?parcelar a consulta(?: (?:no cartao|em quantas vezes))?$/,
    /^(?:voces )?parcelam a consulta(?: em quantas vezes)?$/,
    /^(?:a )?consulta (?:pode ser parcelada|e parcelada)(?: em quantas vezes)?$/,
  ].some(pattern=>pattern.test(question))) return false;
  const recent = history.filter(t=>t?.text).slice(-8);
  if (recent.some(t=>/\b(?:daniel|cardiolog\w*|teleconsulta|online|on-line|remot[ao]|a distancia|videochamada|cirurgi[ao]|orcamento|desconto|reembolso)\b/.test(
      t.source === "bruna" ? fold(t.text).replace("sem obrigacao de decidir pela cirurgia","") : fold(t.text)) ||
      (t.professional && t.professional !== "amanda"))) return false;
  if (/\bconsulta presencial (?:com a|da) dra amanda\b/.test(value)) return true;
  // Inherit only the immediately preceding clinic explanation. A new question
  // about a different subject or an intervening patient turn ends the scope.
  if (fold(recent.at(-1)?.text) === fold(text)) recent.pop();
  const last = recent.at(-1);
  return last?.role === "assistant" && ["bruna","equipe_humana","human"].includes(last.source) &&
    /\bconsulta presencial (?:com a|da) dra amanda custa r\$\s*500(?:,00)?(?:[.! ]|$)/.test(fold(last.text));
}

export function paymentCandidate({plan,text,recentConversation,relationship,blocked}) {
  if (blocked || plan?.reason !== PAYMENT_REASON || plan.route !== "standard_reply" ||
      plan.professional !== "amanda" || !plan.automaticAllowed || plan.procedure ||
      relationship?.hasPendingHumanTask || relationship?.neverBotReply ||
      (relationship?.professional && relationship.professional !== "amanda") ||
      !inPersonPaymentQuestion(text,recentConversation)) return null;
  return {status:"completed",model:"deterministic-consultation-payment",decision:{
    route:"standard_reply",confidence:"high",automaticAllowed:true,urgent:false,
    professional:"amanda",procedure:"",replyCode:PAYMENT_CODE,replyWording:"approved_exact",
    suggestedReply:PAYMENT_COPY,reviewReason:"",
  }};
}
