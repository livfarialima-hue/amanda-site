// Internal handoff copy only. No patient send path consumes these drafts.
import { datedAlternatives, requestedWindow } from "./appointment-suggestions.mjs";
import { asksPostoperativeStay, consultationQuestionTopics } from "./patient-turn-context.mjs";

const combinedReply = "Para rosto e pescoço juntos, a Dra. Amanda precisa avaliar as duas regiões antes de definir o plano e o orçamento. Assim, você consegue se planejar sem usar como referência o valor de uma cirurgia isolada.";
const confirmCombined = "Conferir se há uma referência aprovada para o conjunto. Usar o texto abaixo apenas se depender de avaliação. Não somar faixas nem repetir o valor da consulta.";

function scheduleReview(when, strict = false, remote = false) {
  return {
    actionRequired: (remote ? "Conferir na agenda online da Dra. Amanda apenas " : "Conferir na agenda da Dra. Amanda e na Sala 1 apenas ") + when +
      ". Preencher a opção disponível. Se não houver vaga, " +
      (strict ? "respeitar a restrição e não propor outro período." : "pedir autorização antes de buscar outro período."),
    draftToComplete: "Olá! Para a consulta " + (remote ? "online" : "presencial") + " com a Dra. Amanda, encontrei uma opção dentro do que você pediu, [DIA E DATA] às [HORA] (horário de São Paulo). Esse horário funciona para você?",
    alternateReply: "Olá! Conferi a agenda da Dra. Amanda e não encontrei horário para " + when + ". " +
      (strict ? "Quer que eu confira outra semana nessa mesma faixa de horário?" : "Posso procurar outra data que funcione para você?"),
  };
}

export function newPatientReview({ reason, professional, text = "", pendingDetails, preference, relationship, urgent, newContact, night = false, remote = false }) {
  if (urgent || !newContact || relationship?.knownPatient || relationship?.neverBotReply ||
      ["appointment_scheduled","consultation_completed","surgical_planning","active_postop"].includes(relationship?.state || relationship?.relationshipState) ||
      relationship?.neverFollowUp || relationship?.hasPendingHumanTask ||
      /\b(?:não|nao) (?:quero mais|me chamem|me liguem|tenho interesse)|vou pensar|não agora|desisti|parem de|sem interesse|cancelar|remarcar|retorno\b/iu.test(text)) return null;

  if (reason === "human_requested") {
    return {
      actionRequired: "Assumir pessoalmente. Se a dúvida já estiver na conversa, responder diretamente. Usar a abertura apenas se faltar o pedido.",
      suggestedReply: "Olá! Aqui é da equipe da Clínica LIV. Estou com você por aqui. Como posso ajudar?",
    };
  }
  if (reason === "other_professional_fee") {
    return {
      actionRequired: "Conferir o profissional e o valor no cadastro. Se não localizar, pedir apenas a informação que falta. Não usar a tabela de outro profissional.",
      draftToComplete: "Olá! Confirmei que [PROFISSIONAL] atende aqui na LIV. O valor da consulta é [VALOR CONFIRMADO].",
      alternateReply: "Olá! Não consegui identificar com segurança o profissional que você procura. Você tem o nome completo ou a especialidade para eu conferir?",
    };
  }
  if (reason === "individual_assessment" && !night && !/pós[- ]?operat|dor\b|febre|sangramento|piorando|ferida|urgente|menor de|anos\b/iu.test(text)) {
    if (/voltar ao trabalho|retom[ao]r? (?:o )?trabalho|afastamento/iu.test(text)) return {
      actionRequired: "Conferir se é uma dúvida de planejamento. Se já operou ou relata sintomas, encaminhar ao profissional sem usar este texto.",
      suggestedReply: "Entendo que você precisa se organizar com o trabalho. O prazo para voltar depende da avaliação individual. Para levar sua dúvida à equipe, seu trabalho exige esforço físico?",
    };
    if (/refazer|reoperar|revisão da cirurgia/iu.test(text)) return {
      actionRequired: "Confirmar se é avaliação de uma nova cirurgia ou acompanhamento. Não cotar uma primeira cirurgia.",
      suggestedReply: "Entendo que você quer se planejar. Para estimar o valor de uma nova cirurgia, é preciso avaliar o que já foi feito e o que você gostaria de mudar. Qual região você quer reavaliar?",
    };
    if (/preciso operar|preciso de cirurgia/iu.test(text)) return {
      actionRequired: "Revisar a dúvida com o profissional. Não indicar cirurgia ou cotar pelo WhatsApp.",
      suggestedReply: "Para saber se uma cirurgia faz sentido para você e estimar o custo, é preciso uma avaliação individual. O que mais te incomoda hoje?",
    };
  }
  if (professional !== "amanda") return null;
  if (pendingDetails?.length) {
    const actionRequired = "Responder apenas ao que ficou pendente. Conferir o envio anterior e confirmar " + pendingDetails.join(" e ") + ".";
    if (pendingDetails.length !== 1) return { actionRequired };
    const topics = consultationQuestionTopics(text);
    if (topics.includes("combined_face")) return {actionRequired: confirmCombined, suggestedReply: combinedReply};
    if (topics.includes("payment_terms")) return {actionRequired,
      draftToComplete:"Sobre a reserva da consulta, confirmei com a equipe que [CONDIÇÃO DE PAGAMENTO PARA RESERVAR]."};
    if (topics.includes("reimbursement_document")) return {actionRequired,
      draftToComplete:"Sobre a documentação para pedir reembolso, além da nota fiscal, [INFORMAÇÃO CONFIRMADA SOBRE O RELATÓRIO]. A análise do pedido cabe ao seu plano."};
    return {actionRequired};
  }
  if (night) {
    const topics = consultationQuestionTopics(text);
    if (topics.includes("combined_face") && (topics.includes("stay") || asksPostoperativeStay(text)) && !/online|vídeo|presencial/iu.test(text)) return {
      actionRequired: confirmCombined + " Conferir também modalidade, agenda e orientação individual sobre a permanência em São Paulo.",
      suggestedReply: "Bom dia! Para planejar sua viagem a São Paulo, o primeiro passo é avaliar o rosto e o pescoço juntos. Assim, a Dra. Amanda pode definir um orçamento para o conjunto. Para eu conferir os horários, você prefere começar por vídeo ou presencialmente?",
    };
    const dates = datedAlternatives(text);
    if (dates && /horários?|disponibilidade/iu.test(text) && !/online|vídeo|remot|distância/iu.test(text)) return scheduleReview(dates,false,remote);
  }
  const window = preference || (night ? requestedWindow(text) : null);
  if (window?.monthUnknown && window.requestedTime) return {
    actionRequired: "Aguardar o mês se a Bruna já perguntou. Conferir a data antes de consultar a agenda.",
    suggestedReply: "Para eu conferir a disponibilidade, você pensou no dia " + window.requestedTime + " de qual mês?",
  };
  if (window?.when && !window.feeQuestion && !/online|vídeo|remot|distância/iu.test(text))
    return scheduleReview(window.when, window.strict, remote);
  return null;
}
