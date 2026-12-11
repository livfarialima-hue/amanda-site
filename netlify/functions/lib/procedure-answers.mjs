import { catalogForDecision } from "./automation-mode.mjs";
import catalog from "./bruna-policy/procedure-answers.json" with { type: "json" };
import { isMinorContext } from "./knowledge-learning.mjs";
import { hasClearFacialInterest, mentionsFacialFocus } from "./patient-turn-context.mjs";

// Algumas páginas compartilham o mesmo procedimento no contexto do WhatsApp.
const aliases = {
  lipo_papada: ["lipo-de-papada"],
  protese_mama: ["protese-de-mama", "mama"],
  mamoplastia_redutora: ["mamoplastia-redutora", "mama"],
  mastopexia: ["mastopexia", "mastopexia-com-protese", "mama"],
  otoplastia: ["otoplastia", "otoplastia-adulto"],
  contorno_corporal: ["contorno-corporal", "pos-bariatrica"],
};

export function reviewedProcedureAnswers(options) {
  return catalogForDecision(process.env.WHATSAPP_AUTOMATION_MODE) ? selectReviewedProcedureAnswers(options) : [];
}

export function selectReviewedProcedureAnswers({ text, procedure, recentConversation = [], includeIds = false, marketingPrefill = false }) {
  const patientTurns = recentConversation.filter(turn => turn.role !== "assistant");
  const pediatricContext = [text, ...patientTurns.map(turn => turn.text)].some(value =>
    isMinorContext(value) || /\binfantil\b|\b(?:tenho|tem|de)\s+(?:[1-9]|1[0-7])\s+anos\b/i.test(value) ||
    (procedure === "otoplastia" && /\b(?:meu filho|minha filha|adolescente)\b/i.test(value)));
  if (pediatricContext) return [];
  let pages = aliases[procedure] || [String(procedure || "").replaceAll("_", "-")];
  if (!procedure || ["unknown", "geral", "desconhecido"].includes(procedure)) {
    const subject = [text, patientTurns.at(-1)?.text].filter(Boolean).join(" ");
    if (/toxina|botox|injetáveis/i.test(subject)) pages = ["injetaveis"];
    else if (/mamas?|seios/i.test(subject)) pages = ["mama"];
  }
  const facialInterest = hasClearFacialInterest(text, recentConversation, marketingPrefill);
  return catalog.filter(item => item.risk === "low" && pages.includes(item.procedure) &&
      (facialInterest || !mentionsFacialFocus(item.answer)))
    .map(({id, procedure, question, answer, boundaries}) => ({...(includeIds ? {id} : {}), procedure, question, answer, boundaries}));
}
