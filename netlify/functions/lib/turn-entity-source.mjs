import { reviewedProcedureAnswers } from "./procedure-answers.mjs";
import { approvedProcedureInformationFacts } from "./lifting-information.mjs";
import { AMANDA_CONSULTATION_PRICE_REPLY, AMANDA_REMOTE_CONSULTATION_PRICE_REPLY, AMANDA_REMOTE_CONSULTATION_REPLY, buildPatientReply, AMANDA_CONSULTATION_PAYMENT_REPLY, buildAdministrativeSideAnswer } from "./patient-replies.mjs";

const kinds = [
  ["money", /R\$\s*\d|\b(?:reais|centavos)\b/iu],
  ["duration", /\b(?:\d+(?:[.,]\d+)?|um|uma|dois|duas|três|quatro|cinco|seis|sete|oito|nove|dez|quinze|trinta)\s*(?:h\b|horas?|dias?|semanas?|meses|mês|minutos?|anos?)\b/iu],
  ["percentage", /%|\bpor cento\b/iu],
  ["url", /https?:\/\/|www\.|\b[\w-]+\.(?:com|org|net|br)\b/iu],
  ["phone", /(?:\d[\s()+.-]*){8,}/u],
  ["hospital", /\bhospita(?:l|is)\b|sírio-libanês|oswaldo cruz|nove de julho/iu],
  ["professional", /\b(?:dra?|doutora?)\.?\s+\p{L}|\b(?:amanda|daniel)\b/iu],
];
const clean = value => String(value ?? "").trim().replace(/\s+/gu," ").replace(/[.!?]$/u,"");

function assertions(text) {
  return clean(text).split(/(?<!\bDr\.)(?<!\bDra\.)(?<=[.!?])\s+(?=[\p{Lu}])/u);
}

export function turnEntityFailure({body,currentText,recentConversation,professional,procedure,contract={},selectedCopy,patientRelationship,conversationAction}) {
  const kind = kinds.find(([,pattern]) => pattern.test(body));
  if (!kind) return "";
  if (selectedCopy?.replyCode?.startsWith("ADMIN-SIDE-") && professional === selectedCopy.professional) {
    const fact = buildAdministrativeSideAnswer({text:currentText,professional});
    if (fact?.decision.replyCode === selectedCopy.replyCode && fact.decision.suggestedReply === body) return "";
  }
  // Only the server-selected deterministic candidate for this turn may take this path.
  const source = selectedCopy && (professional || selectedCopy.scope === "clinic_identity") && selectedCopy.professional === professional && (selectedCopy.procedure || "") === (procedure || "")
    ? selectedCopy.suggestedReply : "";
  // Live appointment slots are rendered by the server from Amanda's availability.
  // Validate the preceding explanation independently, including model-written text.
  if (selectedCopy?.liveOffer && professional === "amanda" && selectedCopy.professional === professional &&
      (selectedCopy.procedure || "") === (procedure || "") && body.endsWith("\n\n" + selectedCopy.liveOffer)) {
    const prefix = body.slice(0, -selectedCopy.liveOffer.length - 2);
    return turnEntityFailure({body:prefix,currentText,recentConversation,professional,procedure,contract,
      selectedCopy:{...selectedCopy,liveOffer:undefined},patientRelationship,conversationAction});
  }
  if (source && body === source) return "";
  // A scoped quote can survive the addition of a separate paragraph or a neutral introduction.
  // Keep the whole source block (including price caveats) indivisible.
  const quoted = clean(body).replace(/^(?:Para você que está no exterior|Para o planejamento de vocês|Sobre o que conversamos): /u, "");
  const copy = clean(source);
  if (copy && (quoted === copy || quoted.endsWith(". "+copy))) {
    const introduction = quoted.slice(0, quoted.length-copy.length).trim();
    return turnEntityFailure({body:introduction,currentText,recentConversation,professional,procedure,contract});
  }
  const reason = "unapproved_entity:" + kind[0];
  // Prior human conversation also produces stage active_care. Only the
  // verified educational reopening can use the following narrow sources.
  const reopened = conversationAction?.semanticHumanContextReplyAuthorized &&
    conversationAction.semanticReplyCode === "CONTEXT-REOPEN-01" &&
    patientRelationship && !patientRelationship.hasPendingHumanTask &&
    !patientRelationship.knownPatient && !["active_postop","known_patient"].includes(patientRelationship.state);
  if (professional !== "amanda" || contract.owner !== "bruna" ||
      contract.risk === "red" || (["pause","closed"].includes(contract.stage) || (contract.stage === "active_care" && !reopened))) return reason;
  const question = currentText || "";
  // This wording combines both facts. Require the complete two-topic bundle
  // so a missing qualification or additional question cannot inherit approval.
  if (selectedCopy?.replyCode === "AMANDA-CONSULTA-BUNDLE-01" &&
      copy === clean(AMANDA_REMOTE_CONSULTATION_REPLY + " " + AMANDA_REMOTE_CONSULTATION_PRICE_REPLY) &&
      AMANDA_REMOTE_CONSULTATION_REPLY === "A Dra. Amanda atende por consulta online, inclusive quem está no exterior.") {
    const match = /^A (?:teleconsulta|consulta online) (?:com a|da) Dra\. Amanda custa (R\$ [\d.,]+) e pode ser realizada mesmo você morando no exterior$/u.exec(clean(body));
    if (match && AMANDA_REMOTE_CONSULTATION_PRICE_REPLY ===
        `A consulta online com a Dra. Amanda custa ${match[1]}.`) return "";
  }
  if (/\b(?:pre[çc]o|valor|custa|quanto)\b/iu.test(question) && /\bconsulta\b/iu.test(question) &&
      !/\bdaniel\b/iu.test(question)) {
    const remote = /\bonline|teleconsulta|distância/iu.test(question);
    if (clean(body) === clean(remote ? AMANDA_REMOTE_CONSULTATION_PRICE_REPLY : AMANDA_CONSULTATION_PRICE_REPLY)) return "";
  }
  if (/online|teleconsulta|distância/iu.test(question) &&
      clean(body).replace(/^Sim, a /u,"A ") === clean(AMANDA_REMOTE_CONSULTATION_REPLY)) return "";
  const assertion = clean(body);
  if (source && clean(source).includes(clean(AMANDA_CONSULTATION_PRICE_REPLY)) &&
      source.includes(AMANDA_CONSULTATION_PAYMENT_REPLY) &&
      assertion === "A consulta presencial custa R$ 500, com pagamento por Pix, débito ou parcelamento e emissão de nota fiscal") return "";
  // Only the cervical hospital rule supports these variations. Keep its team and setting together.
  if (procedure === "lifting_cervical" && /cervicoplastia|lifting cervical|hospital/iu.test(question)) {
    const hospitalSource = buildPatientReply({replyCode:"AMANDA-HOSPITAL-01",procedure});
    if (hospitalSource.includes("em hospital, com anestesista e equipe cirúrgica") &&
        /^(?:Sim, (?:fazemos cervicoplastia|a Dra\. Amanda realiza cervicoplastia)|É uma cirurgia feita em ambiente hospitalar, com anestesista e equipe cirúrgica|É uma cirurgia realizada em hospital, com anestesista e equipe cirúrgica, e o planejamento é definido individualmente na consulta)$/u.test(assertion)) return "";
  }
  if (reopened && procedure === "lifting_facial" && /flacidez/iu.test(question) &&
      /rosto|face/iu.test(question) && reviewedProcedureAnswers({text:question,procedure,recentConversation,includeIds:true})
        .some(fact => fact.id === "lifting-facial-consulta" && fact.answer.includes("conversa sobre alternativas, riscos e recuperação")) &&
      assertion === "A avaliação com a Dra. Amanda ajuda a entender o que faz sentido tratar em conjunto e qual caminho preserva melhor suas características") return "";
  const facts = approvedProcedureInformationFacts({text:question,procedure,recentConversation})?.facts ?? [];
  // The neck assessment variant describes the same area, structures and assessment
  // as the reviewed source; a changed source must be reviewed again.
  if (facts.some(f => f.topic === "neck_contour" && f.statement === "A papada pode ter relação com gordura, flacidez da pele, músculos e formato do queixo, em combinações diferentes. Essas diferenças são consideradas no exame para discutir as possibilidades de tratamento.") &&
      assertion === "Sobre a flacidez da papada, a avaliação considera a pele, os volumes e o contorno do pescoço para a Dra. Amanda explicar quais possibilidades fazem sentido") return "";
  // Compare an entire assertion, retaining the subject, qualifications and units.
  for (const {statement} of facts) {
    for (const sentence of assertions(statement)) {
      const variants = [sentence, sentence.split(/ e a rotina,/u)[0]];
      if (variants.some(text => clean(text) === clean(body))) return "";
    }
  }
  if (source && facts.some(({statement}) => statement.startsWith(assertion+". ") &&
      source.includes(statement) && /quando há indicação$/u.test(assertion))) return "";
  const parts = assertions(body);
  if (parts.length > 1) return parts.map(part => turnEntityFailure({body:part,currentText,recentConversation,professional,procedure,contract,selectedCopy,patientRelationship,conversationAction})).find(Boolean) || "";
  return reason;
}
